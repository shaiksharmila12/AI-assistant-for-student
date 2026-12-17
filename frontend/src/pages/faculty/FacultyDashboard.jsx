import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart,
  Bar,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, BookOpen, Calendar, ClipboardCheck, FileText, Users } from 'lucide-react';
import Layout from '../../components/Layout';
import LoadingSpinner from '../../components/LoadingSpinner';
import { useToast } from '../../context/ToastContext';
import { analyticsApi, extractErrorMessage } from '../../services/api';

export default function FacultyDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  useEffect(() => {
    analyticsApi
      .facultyOverview()
      .then((res) => setData(res.data))
      .catch((err) => toast.error(extractErrorMessage(err, 'Failed to load faculty overview.')))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <Layout title="Faculty Dashboard">
        <LoadingSpinner fullHeight label="Loading faculty analytics..." />
      </Layout>
    );
  }

  return (
    <Layout title="Faculty Dashboard">
      <div className="space-y-6">
        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link to="/faculty/documents" className="bg-white rounded-2xl p-5 border border-slate-200 hover:border-blue-300 transition">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">Uploaded Academic PDFs</span>
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <FileText className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-3">{data?.total_uploaded_documents || 0}</p>
            <p className="text-xs text-slate-500 mt-1">Indexed in ChromaDB for RAG</p>
          </Link>

          <Link to="/faculty/tests" className="bg-white rounded-2xl p-5 border border-slate-200 hover:border-blue-300 transition">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">Total Tests Created</span>
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <ClipboardCheck className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-3">{data?.total_tests_created || 0}</p>
            <p className="text-xs text-slate-500 mt-1">{data?.upcoming_tests_count || 0} upcoming scheduled</p>
          </Link>

          <div className="bg-white rounded-2xl p-5 border border-slate-200">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">Student Participation</span>
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-3">{data?.participation_rate || 0}%</p>
            <p className="text-xs text-slate-500 mt-1">
              {data?.participating_students || 0} of {data?.total_students || 0} students active
            </p>
          </div>

          <Link to="/faculty/tests/new" className="bg-blue-600 hover:bg-blue-700 text-white rounded-2xl p-5 flex flex-col justify-between transition shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-blue-100">Quick Action</span>
              <BookOpen className="w-5 h-5 text-blue-100" />
            </div>
            <div className="mt-3">
              <p className="text-lg font-bold">+ Create MCQ Test</p>
              <p className="text-xs text-blue-100 mt-0.5">Schedule topic-based assessment</p>
            </div>
          </Link>
        </div>

        {/* Charts & Difficult Topics */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Average Test Performance (%)</h3>
                <p className="text-xs text-slate-500">Average student percentage across recent assessments</p>
              </div>
              <Link to="/faculty/analytics" className="text-xs font-semibold text-blue-600 hover:underline">
                Detailed Analytics
              </Link>
            </div>
            {data?.test_performance_chart?.length ? (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.test_performance_chart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="test_title" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="average_percentage" name="Avg Score %" fill="#2563eb" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-64 flex items-center justify-center text-sm text-slate-500">
                No test submissions recorded yet.
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-4">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Most Difficult Topics
            </h3>
            {data?.difficult_topics?.length ? (
              <div className="space-y-3">
                {data.difficult_topics.map((t) => (
                  <div key={t.topic_id} className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                    <div className="flex items-center justify-between text-sm font-semibold text-slate-900">
                      <span className="truncate">{t.topic_name}</span>
                      <span className="text-red-600 shrink-0">{t.accuracy_percentage}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-200 rounded-full mt-2 overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full"
                        style={{ width: `${t.accuracy_percentage}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">{t.total_attempts} question attempts</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 py-8 text-center">
                Topic accuracy insights appear after students complete tests.
              </p>
            )}
          </div>
        </div>

        {/* Upcoming Scheduled Tests */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-4">
            <Calendar className="w-4 h-4 text-blue-600" />
            Upcoming Scheduled Tests
          </h3>
          {data?.upcoming_scheduled_tests?.length ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {data.upcoming_scheduled_tests.map((t) => (
                <div key={t.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-sm font-bold text-slate-900">{t.title}</p>
                  <p className="text-xs text-blue-600 font-medium mt-0.5">{t.subject}</p>
                  <p className="text-xs text-slate-500 mt-2">
                    {new Date(t.start_time).toLocaleString()} &middot; {t.duration_minutes} mins
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No upcoming scheduled tests.</p>
          )}
        </div>
      </div>
    </Layout>
  );
}
