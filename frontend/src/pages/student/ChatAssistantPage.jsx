import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Bot, BookOpen, FileText, Send, Sparkles, User as UserIcon } from 'lucide-react';
import Layout from '../../components/Layout';
import { useToast } from '../../context/ToastContext';
import { academicsApi, chatApi, documentsApi, extractErrorMessage } from '../../services/api';

const SUGGESTED_PROMPTS = [
  'What are the important topics in Unit 2?',
  'What is the last date for fee payment?',
  'When is the internal examination?',
  'Explain the concept of database normalization.',
  'What documents are required for college admission?',
];

export default function ChatAssistantPage() {
  const location = useLocation();
  const toast = useToast();
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content:
        'Hello! I am your College AI Assistant. Ask me questions about your lecture notes, syllabus, exam schedules, or official college circulars. Every answer is grounded strictly in uploaded college documents with page and section citations.',
      sources: [],
    },
  ]);
  const [input, setInput] = useState('');
  const [domainFilter, setDomainFilter] = useState('all');
  const [subjectId, setSubjectId] = useState('');
  const [subjects, setSubjects] = useState([]);
  const [sending, setSending] = useState(false);
  const endRef = useRef(null);
  const initialTriggered = useRef(false);

  useEffect(() => {
    academicsApi
      .listSubjects()
      .then((res) => setSubjects(res.data || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    const initialQ = location.state?.initialQuestion;
    if (initialQ && !initialTriggered.current) {
      initialTriggered.current = true;
      sendMessage(initialQ);
    }
  }, [location.state]);

  const sendMessage = async (questionText) => {
    const q = (questionText ?? input).trim();
    if (!q || sending) return;

    const historyForApi = messages
      .slice(1)
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, { role: 'user', content: q }]);
    if (!questionText) setInput('');
    setSending(true);

    try {
      const res = await chatApi.ask({
        question: q,
        domain_filter: domainFilter,
        subject_id: subjectId ? Number(subjectId) : null,
        history: historyForApi,
      });

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.data.answer,
          sources: res.data.sources || [],
          grounded: res.data.grounded,
        },
      ]);
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to get AI response.');
      toast.error(msg);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `Unable to process request: ${msg}`,
          sources: [],
          isError: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleDownloadSource = async (docId, filename) => {
    try {
      const res = await documentsApi.downloadBlob(docId);
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename || 'document.pdf');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not open document.'));
    }
  };

  return (
    <Layout title="AI Document Assistant">
      <div className="flex flex-col h-[calc(100vh-8.5rem)] bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Top Filter Bar */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-600" />
            <span className="text-sm font-semibold text-slate-800">RAG Document Scope:</span>
            <div className="inline-flex rounded-xl bg-slate-200/70 p-0.5">
              {[
                { id: 'all', label: 'All Docs' },
                { id: 'academic', label: 'Academic' },
                { id: 'administrative', label: 'Circulars & Fees' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDomainFilter(tab.id)}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition ${
                    domainFilter === tab.id
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-slate-400" />
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="text-xs font-medium bg-white border border-slate-300 rounded-xl px-3 py-1.5 outline-none focus:border-blue-500"
            >
              <option value="">All Subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} - {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'assistant' && (
                <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 mt-1">
                  <Bot className="w-4 h-4" />
                </div>
              )}

              <div
                className={`max-w-3xl rounded-2xl px-4 py-3.5 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-blue-600 text-white rounded-br-sm'
                    : msg.isError
                    ? 'bg-red-50 border border-red-200 text-red-800 rounded-bl-sm'
                    : 'bg-slate-100 text-slate-800 rounded-bl-sm'
                }`}
              >
                <div className="whitespace-pre-wrap">{msg.content}</div>

                {/* Source References */}
                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-slate-200/90 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Source References
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {msg.sources.map((src, sIdx) => (
                        <div
                          key={sIdx}
                          className="bg-white rounded-xl p-2.5 border border-slate-200 text-xs shadow-sm"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleDownloadSource(src.document_id, src.filename)}
                              className="font-semibold text-blue-700 hover:underline text-left flex items-center gap-1"
                            >
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{src.document_title}</span>
                            </button>
                            <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 shrink-0">
                              {src.page_number ? `Page ${src.page_number}` : 'Doc'}
                            </span>
                          </div>
                          {src.section_title && (
                            <p className="text-[11px] font-medium text-slate-600 mt-1 truncate">
                              Section: {src.section_title}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                            {src.snippet}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {msg.role === 'user' && (
                <div className="w-8 h-8 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-1">
                  <UserIcon className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}

          {sending && (
            <div className="flex gap-3">
              <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 animate-pulse" />
              </div>
              <div className="bg-slate-100 rounded-2xl px-4 py-3 text-sm text-slate-500">
                Searching college documents and generating grounded answer...
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Suggested Prompts */}
        {messages.length <= 2 && (
          <div className="px-5 pb-2 flex flex-wrap gap-2">
            {SUGGESTED_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => sendMessage(prompt)}
                className="text-xs px-3 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 font-medium border border-blue-100 transition"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-4 border-t border-slate-200 bg-white flex gap-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question or follow-up about your notes, exams, or fee notices..."
            className="flex-1 px-4 py-3 rounded-2xl border border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none text-sm"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="px-5 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm flex items-center gap-2 disabled:opacity-50 transition"
          >
            <Send className="w-4 h-4" />
            Send
          </button>
        </form>
      </div>
    </Layout>
  );
}
