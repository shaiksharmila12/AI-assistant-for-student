import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckCircle, ChevronLeft, ChevronRight, Clock, Send } from 'lucide-react';
import Layout from '../../components/Layout';
import ConfirmDialog from '../../components/ConfirmDialog';
import LoadingSpinner from '../../components/LoadingSpinner';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage, testsApi } from '../../services/api';

export default function TakeTestPage() {
  const { testId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    testsApi
      .start(testId)
      .then((res) => {
        setSession(res.data);
        const startedMs = new Date(res.data.started_at).getTime();
        const deadlineMs = startedMs + res.data.duration_minutes * 60 * 1000;
        const remaining = Math.max(0, Math.floor((deadlineMs - Date.now()) / 1000));
        setSecondsLeft(remaining);
      })
      .catch((err) => {
        toast.error(extractErrorMessage(err, 'Could not start test.'));
        navigate('/student/tests');
      })
      .finally(() => setLoading(false));
  }, [testId]);

  useEffect(() => {
    if (secondsLeft === null || submitting) return;
    if (secondsLeft <= 0 && !autoSubmittedRef.current && session) {
      autoSubmittedRef.current = true;
      toast.info('Time expired. Submitting your answers automatically...');
      handleSubmit();
      return;
    }
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft, session, submitting]);

  const handleSelectOption = (questionId, optionId) => {
    setAnswers((prev) => ({ ...prev, [questionId]: optionId }));
  };

  const handleSubmit = async () => {
    if (!session || submitting) return;
    setSubmitting(true);
    try {
      const payload = {
        submission_id: session.submission_id,
        answers: session.questions.map((q) => ({
          question_id: q.id,
          selected_option_id: answers[q.id] || null,
        })),
      };
      await testsApi.submit(testId, payload);
      toast.success('Test submitted and evaluated!');
      navigate(`/student/tests/${testId}/result`, { replace: true });
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to submit test.'));
      setSubmitting(false);
      setConfirmOpen(false);
    }
  };

  if (loading || !session) {
    return (
      <Layout title="Taking Test">
        <LoadingSpinner fullHeight label="Preparing your test session..." />
      </Layout>
    );
  }

  const questions = session.questions || [];
  const currentQ = questions[currentIdx];
  const answeredCount = Object.keys(answers).length;

  const mins = Math.floor((secondsLeft || 0) / 60);
  const secs = (secondsLeft || 0) % 60;

  return (
    <Layout title={session.title}>
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Question Area */}
        <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between min-h-[440px]">
          {currentQ ? (
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                  Question {currentIdx + 1} of {questions.length}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700">
                  {currentQ.marks} {currentQ.marks === 1 ? 'mark' : 'marks'}
                </span>
              </div>

              <h2 className="text-lg font-semibold text-slate-900 mt-5 leading-relaxed">
                {currentQ.question_text}
              </h2>

              <div className="mt-6 space-y-3">
                {currentQ.options.map((opt) => {
                  const selected = answers[currentQ.id] === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectOption(currentQ.id, opt.id)}
                      className={`w-full text-left p-4 rounded-xl border transition flex items-center gap-3 ${
                        selected
                          ? 'bg-blue-50 border-blue-500 text-blue-900 ring-2 ring-blue-100'
                          : 'bg-white border-slate-200 hover:border-blue-300 text-slate-700'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                          selected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {opt.option_label}
                      </span>
                      <span className="text-sm font-medium">{opt.option_text}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-slate-500">This test has no questions.</p>
          )}

          <div className="mt-8 pt-4 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </button>

            <div className="flex gap-2">
              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
                >
                  <Send className="w-4 h-4" />
                  Submit Test
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Sidebar Timer & Question Palette */}
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Clock className="w-4 h-4 text-blue-600" />
              Time Remaining
            </div>
            <p
              className={`text-3xl font-bold mt-2 tabular-nums ${
                (secondsLeft || 0) < 120 ? 'text-red-600' : 'text-slate-900'
              }`}
            >
              {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Answered {answeredCount} of {questions.length} questions
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
              Question Navigator
            </h3>
            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isAnswered = Boolean(answers[q.id]);
                const isCurrent = idx === currentIdx;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-9 rounded-lg text-xs font-bold transition ${
                      isCurrent
                        ? 'bg-blue-600 text-white ring-2 ring-blue-200'
                        : isAnswered
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="w-full mt-5 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition"
            >
              <CheckCircle className="w-4 h-4" />
              Finish &amp; Submit
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        variant="primary"
        title="Submit Test Answers?"
        message={`You have answered ${answeredCount} out of ${questions.length} questions. Once submitted, your score will be calculated automatically.`}
        confirmLabel="Submit Now"
        loading={submitting}
        onConfirm={handleSubmit}
        onCancel={() => setConfirmOpen(false)}
      />
    </Layout>
  );
}
