import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Bot,
  CalendarClock,
  ClipboardCheck,
  Sparkles,
  Trophy,
} from 'lucide-react';
import Layout from '../../components/Layout';
import LoadingSpinner from '../../components/LoadingSpinner';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { dashboardApi, extractErrorMessage } from '../../services/api';

export default function StudentDashboard() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [quickQuestion, setQuickQuestion] = useState('');

  useEffect(() => {
    dashboardApi
      .student()
      .then((res) => setData(res.data))
      .catch((err) => toast.error(extractErrorMessage(err, 'Failed to load dashboard')))
      .finally(() => setLoading(false));
  }, []);

  const handleQuickAsk = (e) => {
    e.preventDefault();
    if (!quickQuestion.trim()) return;
    navigate('/student/chat', { state: { initialQuestion: quickQuestion.trim() } });
  };

  if (loading) {
    return (
      <Layout title="Student Dashboard">
        <LoadingSpinner fullHeight label="Loading your academic dashboard..." />
      </Layout>
    );
  }

  return (
    <Layout title="Student Dashboard">
      <div className="space-y-6">
        {/* Welcome + AI Quick Access Hero */}
        <div className="bg-gradient-to-r from-blue-600 to-blue-700 rounded-3xl p-6 sm:p-8 text-white shadow-md">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold mb-3">
                <Sparkles className="w-3.5 h-3.5" />
                AI Document Intelligence
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold">
                Welcome back, {user?.full_name}
              </h2>
              <p className="text-blue-100 text-sm mt-1.5 max-w-xl">
                Ask questions directly from lecture notes, syllabi, exam timetables, and official college circulars with verified page citations.
              </p>
            </div>

            <form onSubmit={handleQuickAsk} className="w-full lg:w-96 flex gap-2">
              <input
                type="text"
                value={quickQuestion}
                onChange={(e) => setQuickQuestion(e.target.value)}
                placeholder="Ask e.g. What is the last date for fee payment?"
                className="flex-1 px-4 py-3 rounded-xl bg-white text-slate-900 placeholder-slate-400 text-sm outline-none shadow-sm"
              />
              <button
                type="submit"
                className="px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center gap-1.5 shrink-0 transition"
              >
                <Bot className="w-4 h-4" />
                Ask AI
              </button>
            </form>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            to="/student/materials"
            className="bg-white rounded-2xl p-5 border border-slate-200 hover:border-blue-300 transition shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">Study Materials</span>
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <BookOpen className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-3">{data?.study_materials_count || 0}</p>
            <p className="text-xs text-slate-500 mt-1">Indexed PDFs &amp; circulars</p>
          </Link>

          <Link
            to="/student/tests"
            className="bg-white rounded-2xl p-5 border border-slate-200 hover:border-blue-300 transition shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">Upcoming Tests</span>
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <ClipboardCheck className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-3">{data?.upcoming_tests?.length || 0}</p>
            <p className="text-xs text-slate-500 mt-1">Scheduled &amp; active assessments</p>
          </Link>

          <Link
            to="/student/fees"
            className="bg-white rounded-2xl p-5 border border-slate-200 hover:border-blue-300 transition shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">Fee Deadlines</span>
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <CalendarClock className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-3">{data?.upcoming_fee_deadlines?.length || 0}</p>
            <p className="text-xs text-slate-500 mt-1">Upcoming due dates</p>
          </Link>

          <Link
            to="/student/notifications"
            className="bg-white rounded-2xl p-5 border border-slate-200 hover:border-blue-300 transition shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">Unread Alerts</span>
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Bell className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-3">{data?.unread_notifications_count || 0}</p>
            <p className="text-xs text-slate-500 mt-1">Fee &amp; test reminders</p>
          </Link>
        </div>

        {/* Two-column widgets */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Upcoming Tests */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Upcoming &amp; Active Tests</h3>
              <Link to="/student/tests" className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1">
                View all <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            {data?.upcoming_tests?.length ? (
              <div className="space-y-3">
                {data.upcoming_tests.map((t) => (
                  <div key={t.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{t.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {t.subject_name} &middot; {t.duration_minutes} mins &middot; {t.total_marks} marks
                      </p>
                    </div>
                    <Link
                      to="/student/tests"
                      className="px-3 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 shrink-0"
                    >
                      Open
                    </Link>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 py-6 text-center">No upcoming scheduled tests right now.</p>
            )}
          </div>

          {/* Recent Test Results */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                Recent Test Results
              </h3>
              <Link to="/student/tests" className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1">
                All tests <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            {data?.recent_results?.length ? (
              <div className="space-y-3">
                {data.recent_results.map((r) => (
                  <Link
                    key={r.submission_id}
                    to={`/student/tests/${r.test_id}/result`}
                    className="p-3.5 rounded-xl bg-slate-50 hover:bg-blue-50/50 border border-slate-200/80 flex items-center justify-between transition"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{r.test_title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Submitted {new Date(r.submitted_at).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-blue-700">
                        {r.score} / {r.total_marks}
                      </p>
                      <p className="text-xs text-slate-500">{r.percentage}%</p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 py-6 text-center">You haven&apos;t completed any tests yet.</p>
            )}
          </div>

          {/* Upcoming Fee Deadlines */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Upcoming Fee Deadlines</h3>
              <Link to="/student/fees" className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1">
                View instructions <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            {data?.upcoming_fee_deadlines?.length ? (
              <div className="space-y-3">
                {data.upcoming_fee_deadlines.map((f) => (
                  <div key={f.id} className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200/80 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{f.title}</p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Category: {f.fee_category} {f.amount_display ? `· ${f.amount_display}` : ''}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-amber-100 text-amber-800 shrink-0">
                      Due {new Date(f.due_date).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 py-6 text-center">No upcoming fee deadlines.</p>
            )}
          </div>

          {/* Recent Study Materials & Notifications */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Recent Study Materials</h3>
              <Link to="/student/materials" className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1">
                Browse all <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            {data?.recent_materials?.length ? (
              <div className="space-y-2.5">
                {data.recent_materials.map((m) => (
                  <div key={m.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-slate-900">{m.title}</p>
                      <p className="text-xs text-slate-500 capitalize">
                        {m.doc_type.replace('_', ' ')} &middot; {m.domain_category}
                      </p>
                    </div>
                    <span className="text-xs text-slate-400">
                      {new Date(m.created_at).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 py-6 text-center">No uploaded materials yet.</p>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
