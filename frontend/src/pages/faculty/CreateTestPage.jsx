import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, Save, Trash2 } from 'lucide-react';
import Layout from '../../components/Layout';
import LoadingSpinner from '../../components/LoadingSpinner';
import { useToast } from '../../context/ToastContext';
import { academicsApi, authApi, extractErrorMessage, testsApi } from '../../services/api';

const emptyQuestion = () => ({
  question_text: '',
  marks: 1,
  explanation: '',
  correctLabel: 'A',
  options: { A: '', B: '', C: '', D: '' },
});

const toLocalDatetimeInput = (isoString) => {
  if (!isoString) return '';
  const d = new Date(isoString);
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 16);
};

export default function CreateTestPage() {
  const { testId } = useParams();
  const isEdit = Boolean(testId);
  const navigate = useNavigate();
  const toast = useToast();

  const [subjects, setSubjects] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const defaultStart = toLocalDatetimeInput(new Date(Date.now() + 5 * 60000).toISOString());
  const defaultEnd = toLocalDatetimeInput(new Date(Date.now() + 7 * 24 * 3600000).toISOString());

  const [form, setForm] = useState({
    title: '',
    description: '',
    subject_id: '',
    topic_id: '',
    target_group_id: '',
    start_time: defaultStart,
    end_time: defaultEnd,
    duration_minutes: 30,
    allow_retakes: false,
    show_answers_after: 'immediate',
    is_published: true,
  });

  // Used during create mode
  const [draftQuestions, setDraftQuestions] = useState([emptyQuestion()]);
  // Used during edit mode
  const [existingQuestions, setExistingQuestions] = useState([]);
  const [newQuestion, setNewQuestion] = useState(emptyQuestion());

  useEffect(() => {
    const reqs = [academicsApi.listSubjects(), authApi.listGroups()];
    if (isEdit) reqs.push(testsApi.manage(testId));

    Promise.all(reqs)
      .then(([sRes, gRes, tRes]) => {
        const subjList = sRes.data || [];
        setSubjects(subjList);
        setGroups(gRes.data || []);

        if (tRes?.data) {
          const s = tRes.data.summary;
          setForm({
            title: s.title,
            description: s.description || '',
            subject_id: String(s.subject_id),
            topic_id: s.topic_id ? String(s.topic_id) : '',
            target_group_id: s.target_group_id ? String(s.target_group_id) : '',
            start_time: toLocalDatetimeInput(s.start_time),
            end_time: toLocalDatetimeInput(s.end_time),
            duration_minutes: s.duration_minutes,
            allow_retakes: s.allow_retakes,
            show_answers_after: s.show_answers_after,
            is_published: s.is_published,
          });
          setExistingQuestions(tRes.data.questions || []);
        } else if (subjList.length > 0) {
          setForm((prev) => ({ ...prev, subject_id: String(subjList[0].id) }));
        }
      })
      .catch((err) => toast.error(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [testId]);

  const selectedSubject = subjects.find((s) => String(s.id) === String(form.subject_id));
  const topics = selectedSubject?.topics || [];

  const toQuestionPayload = (q) => ({
    question_text: q.question_text,
    marks: Number(q.marks) || 1,
    explanation: q.explanation || null,
    topic_id: form.topic_id ? Number(form.topic_id) : null,
    options: ['A', 'B', 'C', 'D'].map((lbl) => ({
      option_label: lbl,
      option_text: q.options[lbl],
      is_correct: q.correctLabel === lbl,
    })),
  });

  const handleCreateOrUpdateTest = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (isEdit) {
        await testsApi.update(testId, {
          title: form.title,
          description: form.description || null,
          subject_id: Number(form.subject_id),
          topic_id: form.topic_id ? Number(form.topic_id) : null,
          target_group_id: form.target_group_id ? Number(form.target_group_id) : null,
          start_time: new Date(form.start_time).toISOString(),
          end_time: form.end_time ? new Date(form.end_time).toISOString() : null,
          duration_minutes: Number(form.duration_minutes),
          allow_retakes: form.allow_retakes,
          show_answers_after: form.show_answers_after,
          is_published: form.is_published,
        });
        toast.success('Test updated!');
        navigate('/faculty/tests');
      } else {
        await testsApi.create({
          title: form.title,
          description: form.description || null,
          subject_id: Number(form.subject_id),
          topic_id: form.topic_id ? Number(form.topic_id) : null,
          target_group_id: form.target_group_id ? Number(form.target_group_id) : null,
          start_time: new Date(form.start_time).toISOString(),
          end_time: form.end_time ? new Date(form.end_time).toISOString() : null,
          duration_minutes: Number(form.duration_minutes),
          allow_retakes: form.allow_retakes,
          show_answers_after: form.show_answers_after,
          is_published: form.is_published,
          questions: draftQuestions.map(toQuestionPayload),
        });
        toast.success('MCQ Test created and scheduled!');
        navigate('/faculty/tests');
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not save test.'));
    } finally {
      setSaving(false);
    }
  };

  const handleAddQuestionInEdit = async () => {
    try {
      const res = await testsApi.addQuestion(testId, toQuestionPayload(newQuestion));
      setExistingQuestions((prev) => [...prev, res.data]);
      setNewQuestion(emptyQuestion());
      toast.success('Question added to test.');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleDeleteExistingQuestion = async (qid) => {
    try {
      await testsApi.deleteQuestion(testId, qid);
      setExistingQuestions((prev) => prev.filter((q) => q.id !== qid));
      toast.success('Question deleted.');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  if (loading) {
    return (
      <Layout title={isEdit ? 'Edit Test' : 'Create MCQ Test'}>
        <LoadingSpinner label="Loading test builder..." />
      </Layout>
    );
  }

  return (
    <Layout title={isEdit ? 'Edit Scheduled Test' : 'Create Topic-Based MCQ Test'}>
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => navigate('/faculty/tests')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Tests
        </button>

        <form onSubmit={handleCreateOrUpdateTest} className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">Test Details &amp; Schedule</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Test Title *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Unit 2 Assessment - Database Normalization"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Duration (minutes) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={300}
                  value={form.duration_minutes}
                  onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Subject *</label>
                <select
                  required
                  value={form.subject_id}
                  onChange={(e) => setForm({ ...form, subject_id: e.target.value, topic_id: '' })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white outline-none focus:border-blue-500"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} - {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Topic</label>
                <select
                  value={form.topic_id}
                  onChange={(e) => setForm({ ...form, topic_id: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white outline-none focus:border-blue-500"
                >
                  <option value="">General / All Topics</option>
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.unit_number ? `Unit ${t.unit_number}: ` : ''}
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Student Group</label>
                <select
                  value={form.target_group_id}
                  onChange={(e) => setForm({ ...form, target_group_id: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white outline-none focus:border-blue-500"
                >
                  <option value="">All Students</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Start Date &amp; Time *</label>
                <input
                  type="datetime-local"
                  required
                  value={form.start_time}
                  onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">End Date &amp; Time</label>
                <input
                  type="datetime-local"
                  value={form.end_time}
                  onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Answer Key Visibility</label>
                <select
                  value={form.show_answers_after}
                  onChange={(e) => setForm({ ...form, show_answers_after: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white outline-none focus:border-blue-500"
                >
                  <option value="immediate">Immediate after submission</option>
                  <option value="after_end_time">After test window closes</option>
                  <option value="manual">Manual faculty release</option>
                </select>
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Instructions or syllabus coverage for students"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-6 pt-2">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.is_published}
                  onChange={(e) => setForm({ ...form, is_published: e.target.checked })}
                  className="rounded border-slate-300 text-blue-600"
                />
                Publish immediately
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.allow_retakes}
                  onChange={(e) => setForm({ ...form, allow_retakes: e.target.checked })}
                  className="rounded border-slate-300 text-blue-600"
                />
                Allow multiple attempts / retakes
              </label>
            </div>
          </div>

          {/* Draft Questions Builder (Create Mode) */}
          {!isEdit && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  MCQ Questions ({draftQuestions.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setDraftQuestions((prev) => [...prev, emptyQuestion()])}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-blue-600"
                >
                  <Plus className="w-4 h-4" />
                  Add Question
                </button>
              </div>

              {draftQuestions.map((q, idx) => (
                <div key={idx} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-blue-600">Question {idx + 1}</span>
                    {draftQuestions.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraftQuestions((prev) => prev.filter((_, qIdx) => qIdx !== idx))
                        }
                        className="text-red-500 hover:text-red-700 text-xs font-semibold flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="md:col-span-3">
                      <input
                        type="text"
                        required
                        value={q.question_text}
                        onChange={(e) => {
                          const updated = [...draftQuestions];
                          updated[idx].question_text = e.target.value;
                          setDraftQuestions(updated);
                        }}
                        placeholder="Enter question text"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <input
                        type="number"
                        required
                        min={0.5}
                        step={0.5}
                        value={q.marks}
                        onChange={(e) => {
                          const updated = [...draftQuestions];
                          updated[idx].marks = e.target.value;
                          setDraftQuestions(updated);
                        }}
                        placeholder="Marks"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {['A', 'B', 'C', 'D'].map((lbl) => (
                      <div key={lbl} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`correct_${idx}`}
                          checked={q.correctLabel === lbl}
                          onChange={() => {
                            const updated = [...draftQuestions];
                            updated[idx].correctLabel = lbl;
                            setDraftQuestions(updated);
                          }}
                          title={`Mark ${lbl} as correct`}
                        />
                        <span className="text-xs font-bold text-slate-600 w-4">{lbl}.</span>
                        <input
                          type="text"
                          required
                          value={q.options[lbl]}
                          onChange={(e) => {
                            const updated = [...draftQuestions];
                            updated[idx].options[lbl] = e.target.value;
                            setDraftQuestions(updated);
                          }}
                          placeholder={`Option ${lbl}`}
                          className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
                        />
                      </div>
                    ))}
                  </div>

                  <input
                    type="text"
                    value={q.explanation}
                    onChange={(e) => {
                      const updated = [...draftQuestions];
                      updated[idx].explanation = e.target.value;
                      setDraftQuestions(updated);
                    }}
                    placeholder="Optional explanation shown after answer release"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs outline-none focus:border-blue-500"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : isEdit ? 'Update Test Settings' : 'Save & Schedule Test'}
            </button>
          </div>
        </form>

        {/* Edit Mode Existing Questions Manager */}
        {isEdit && (
          <div className="space-y-4 pt-4 border-t border-slate-200">
            <h2 className="text-base font-bold text-slate-900">
              Existing Questions ({existingQuestions.length})
            </h2>
            {existingQuestions.map((q, idx) => (
              <div key={q.id} className="bg-white rounded-2xl border border-slate-200 p-5">
                <div className="flex justify-between items-start gap-3">
                  <p className="text-sm font-semibold text-slate-900">
                    {idx + 1}. {q.question_text} ({q.marks} marks)
                  </p>
                  <button
                    type="button"
                    onClick={() => handleDeleteExistingQuestion(q.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
                  {q.options.map((opt) => (
                    <div
                      key={opt.id}
                      className={`px-3 py-2 rounded-xl text-xs border ${
                        opt.is_correct
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      {opt.option_label}. {opt.option_text}
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {/* Add Another Question */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">Add Another Question</h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <input
                  type="text"
                  value={newQuestion.question_text}
                  onChange={(e) => setNewQuestion({ ...newQuestion, question_text: e.target.value })}
                  placeholder="Question text"
                  className="md:col-span-3 px-3.5 py-2 rounded-xl border border-slate-300 text-sm outline-none"
                />
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={newQuestion.marks}
                  onChange={(e) => setNewQuestion({ ...newQuestion, marks: e.target.value })}
                  placeholder="Marks"
                  className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {['A', 'B', 'C', 'D'].map((lbl) => (
                  <div key={lbl} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="new_correct"
                      checked={newQuestion.correctLabel === lbl}
                      onChange={() => setNewQuestion({ ...newQuestion, correctLabel: lbl })}
                    />
                    <span className="text-xs font-bold">{lbl}.</span>
                    <input
                      type="text"
                      value={newQuestion.options[lbl]}
                      onChange={(e) =>
                        setNewQuestion({
                          ...newQuestion,
                          options: { ...newQuestion.options, [lbl]: e.target.value },
                        })
                      }
                      placeholder={`Option ${lbl}`}
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm outline-none"
                    />
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={handleAddQuestionInEdit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-blue-600 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" /> Add Question
              </button>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
