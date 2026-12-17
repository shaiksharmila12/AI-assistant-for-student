import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, CheckCircle, ClipboardCheck, Eye, Globe, Plus, Trash2, Users, X } from 'lucide-react';
import Layout from '../../components/Layout';
import ConfirmDialog from '../../components/ConfirmDialog';
import EmptyState from '../../components/EmptyState';
import LoadingSpinner from '../../components/LoadingSpinner';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage, testsApi } from '../../services/api';

export default function FacultyTestsPage() {
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [submissionsModal, setSubmissionsModal] = useState(null);
  const [submissionsList, setSubmissionsList] = useState([]);
  const toast = useToast();

  const loadTests = () => {
    setLoading(true);
    testsApi
      .list()
      .then((res) => setTests(res.data || []))
      .catch((err) => toast.error(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadTests();
  }, []);

  const togglePublish = async (test) => {
    try {
      await testsApi.publish(test.id, !test.is_published);
      toast.success(test.is_published ? 'Test moved to draft.' : 'Test published and scheduled!');
      loadTests();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const releaseAnswers = async (test) => {
    try {
      await testsApi.releaseAnswers(test.id);
      toast.success('Answer key released to students.');
      loadTests();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const openSubmissions = async (test) => {
    try {
      const res = await testsApi.submissions(test.id);
      setSubmissionsList(res.data || []);
      setSubmissionsModal(test);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await testsApi.delete(deleteTarget.id);
      toast.success('Test deleted.');
      setDeleteTarget(null);
      loadTests();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <Layout title="Manage MCQ Tests">
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <p className="text-sm text-slate-600">Create, schedule, publish, and evaluate topic-based MCQ tests.</p>
          <Link
            to="/faculty/tests/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            Create New Test
          </Link>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading tests..." />
        ) : tests.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="No tests created yet"
            description="Create a topic-based MCQ test with four options per question and schedule it for students."
            action={
              <Link
                to="/faculty/tests/new"
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold"
              >
                Create First Test
              </Link>
            }
          />
        ) : (
          <div className="space-y-3">
            {tests.map((test) => (
              <div
                key={test.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">{test.title}</h3>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                        test.availability_status === 'active'
                          ? 'bg-emerald-100 text-emerald-800'
                          : test.availability_status === 'upcoming'
                          ? 'bg-blue-100 text-blue-800'
                          : test.availability_status === 'draft'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {test.availability_status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {test.subject_name} {test.topic_name ? `· ${test.topic_name}` : ''} &middot;{' '}
                    {test.question_count} Questions ({test.total_marks} marks) &middot; {test.duration_minutes} mins
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Start: {new Date(test.start_time).toLocaleString()} &middot; Group: {test.target_group_name}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => togglePublish(test)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                      test.is_published
                        ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    {test.is_published ? 'Unpublish' : 'Publish'}
                  </button>

                  {!test.answers_released && (
                    <button
                      onClick={() => releaseAnswers(test)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      Release Answers
                    </button>
                  )}

                  <button
                    onClick={() => openSubmissions(test)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50"
                  >
                    <Users className="w-3.5 h-3.5" />
                    Submissions
                  </button>

                  <Link
                    to={`/faculty/analytics?testId=${test.id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    Analytics
                  </Link>

                  <Link
                    to={`/faculty/tests/${test.id}/edit`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Edit
                  </Link>

                  <button
                    onClick={() => setDeleteTarget(test)}
                    className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50"
                    title="Delete test"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Submissions Modal */}
      {submissionsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-xl border border-slate-200 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Student Submissions</h3>
                <p className="text-xs text-slate-500">{submissionsModal.title}</p>
              </div>
              <button
                onClick={() => setSubmissionsModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto mt-4 flex-1">
              {submissionsList.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">No submissions yet.</p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2.5 px-3">Student</th>
                      <th className="py-2.5 px-3">Roll No</th>
                      <th className="py-2.5 px-3">Score</th>
                      <th className="py-2.5 px-3">Submitted At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {submissionsList.map((s) => (
                      <tr key={s.submission_id}>
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-slate-900">{s.student_name}</p>
                          <p className="text-xs text-slate-500">{s.student_email}</p>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-600">{s.roll_number || '—'}</td>
                        <td className="py-2.5 px-3 font-semibold text-blue-700">
                          {s.score} / {s.total_marks} ({s.percentage}%)
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-500">
                          {s.submitted_at ? new Date(s.submitted_at).toLocaleString() : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Test?"
        message={`Delete "${deleteTarget?.title}" and all associated student submissions?`}
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </Layout>
  );
}
