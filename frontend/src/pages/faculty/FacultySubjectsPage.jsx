import React, { useEffect, useState } from 'react';
import { BookOpen, Plus, Trash2 } from 'lucide-react';
import Layout from '../../components/Layout';
import LoadingSpinner from '../../components/LoadingSpinner';
import { useToast } from '../../context/ToastContext';
import { academicsApi, extractErrorMessage } from '../../services/api';

export default function FacultySubjectsPage() {
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [subjForm, setSubjForm] = useState({ code: '', name: '', department: 'Computer Science', semester: 5 });
  const [topicForm, setTopicForm] = useState({ subject_id: '', name: '', unit_number: 1, description: '' });
  const toast = useToast();

  const loadSubjects = () => {
    setLoading(true);
    academicsApi
      .listSubjects()
      .then((res) => {
        setSubjects(res.data || []);
        if (res.data?.length && !topicForm.subject_id) {
          setTopicForm((p) => ({ ...p, subject_id: String(res.data[0].id) }));
        }
      })
      .catch((err) => toast.error(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadSubjects();
  }, []);

  const handleCreateSubject = async (e) => {
    e.preventDefault();
    try {
      await academicsApi.createSubject({
        ...subjForm,
        semester: Number(subjForm.semester) || null,
      });
      toast.success('Subject created.');
      setSubjForm({ code: '', name: '', department: 'Computer Science', semester: 5 });
      loadSubjects();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleCreateTopic = async (e) => {
    e.preventDefault();
    try {
      await academicsApi.createTopic({
        ...topicForm,
        subject_id: Number(topicForm.subject_id),
        unit_number: Number(topicForm.unit_number) || null,
      });
      toast.success('Topic added.');
      setTopicForm((p) => ({ ...p, name: '', description: '' }));
      loadSubjects();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleDeleteSubject = async (id) => {
    try {
      await academicsApi.deleteSubject(id);
      toast.success('Subject removed.');
      loadSubjects();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <Layout title="Subjects & Topics">
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleCreateSubject} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">Add New Subject</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Code (e.g. CS503)"
                value={subjForm.code}
                onChange={(e) => setSubjForm({ ...subjForm, code: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
              />
              <input
                type="text"
                required
                placeholder="Subject Name"
                value={subjForm.name}
                onChange={(e) => setSubjForm({ ...subjForm, name: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
              />
              <input
                type="text"
                placeholder="Department"
                value={subjForm.department}
                onChange={(e) => setSubjForm({ ...subjForm, department: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
              />
              <input
                type="number"
                min={1}
                max={12}
                placeholder="Semester"
                value={subjForm.semester}
                onChange={(e) => setSubjForm({ ...subjForm, semester: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" /> Create Subject
            </button>
          </form>

          <form onSubmit={handleCreateTopic} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">Add Topic to Subject</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                required
                value={topicForm.subject_id}
                onChange={(e) => setTopicForm({ ...topicForm, subject_id: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white outline-none focus:border-blue-500"
              >
                <option value="">Select Subject</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} - {s.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={20}
                placeholder="Unit Number"
                value={topicForm.unit_number}
                onChange={(e) => setTopicForm({ ...topicForm, unit_number: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
              />
              <input
                type="text"
                required
                placeholder="Topic Name"
                value={topicForm.name}
                onChange={(e) => setTopicForm({ ...topicForm, name: e.target.value })}
                className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-blue-600 text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" /> Add Topic
            </button>
          </form>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading subjects..." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {subjects.map((subj) => (
              <div key={subj.id} className="bg-white rounded-2xl border border-slate-200 p-5">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        {subj.code} - {subj.name}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {subj.department || 'General'} {subj.semester ? `· Sem ${subj.semester}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleDeleteSubject(subj.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                    title="Delete subject"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="mt-4 space-y-1.5">
                  {subj.topics?.length ? (
                    subj.topics.map((t) => (
                      <div key={t.id} className="px-3 py-2 rounded-xl bg-slate-50 text-xs flex justify-between">
                        <span className="font-medium text-slate-800">{t.name}</span>
                        {t.unit_number && <span className="text-slate-500">Unit {t.unit_number}</span>}
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400">No topics added yet.</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
