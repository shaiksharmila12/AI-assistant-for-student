import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BarChart,
  Bar,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, CheckCircle2, HelpCircle, Users } from 'lucide-react';
import Layout from '../../components/Layout';
import EmptyState from '../../components/EmptyState';
import LoadingSpinner from '../../components/LoadingSpinner';
import { useToast } from '../../context/ToastContext';
import { analyticsApi, extractErrorMessage, testsApi } from '../../services/api';

export default function FacultyAnalyticsPage() {
  const [searchParams] = useSearchParams();
  const [tests, setTests] = useState([]);
  const [selectedTestId, setSelectedTestId] = useState(searchParams.get('testId') || '');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  useEffect(() => {
    testsApi
      .list()
      .then((res) => {
        const list = res.data || [];
        setTests(list);
        if (!selectedTestId && list.length > 0) {
          setSelectedTestId(String(list[0].id));
        } else if (list.length === 0) {
          setLoading(false);
        }
      })
      .catch((err) => {
        toast.error(extractErrorMessage(err));
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!selectedTestId) return;
    setLoading(true);
    analyticsApi
      .testAnalytics(selectedTestId)
      .then((res) => setReport(res.data))
      .catch((err) => toast.error(extractErrorMessage(err, 'Failed to load analytics.')))
      .finally(() => setLoading(false));
  }, [selectedTestId]);

  return (
    <Layout title="Test Performance Analytics">
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-semibold text-slate-700">Select Assessment:</span>
          <select
            value={selectedTestId}
            onChange={(e) => setSelectedTestId(e.target.value)}
            className="w-full sm:w-96 px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white outline-none focus:border-blue-500"
          >
            {tests.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} ({t.subject_name})
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <LoadingSpinner label="Calculating analytics..." />
        ) : !report ? (
          <EmptyState
            icon={BarChart3}
            title="No test analytics available"
            description="Create a test and collect student submissions to inspect score distributions and question difficulty."
          />
        ) : (
          <>
            {/* KPI Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs font-medium text-slate-500">Enrolled Students</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{report.total_enrolled_students}</p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs font-medium text-slate-500">Submitted</p>
                <p className="text-2xl font-bold text-emerald-600 mt-1">{report.submitted_count}</p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs font-medium text-slate-500">Not Submitted</p>
                <p className="text-2xl font-bold text-amber-600 mt-1">{report.not_submitted_count}</p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs font-medium text-slate-500">Average Score</p>
                <p className="text-2xl font-bold text-blue-600 mt-1">
                  {report.average_score} / {report.total_marks}
                </p>
                <p className="text-xs text-slate-400">{report.average_percentage}%</p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs font-medium text-slate-500">High / Low Score</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">
                  {report.highest_score} / {report.lowest_score}
                </p>
              </div>
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-6">
                <h3 className="text-base font-bold text-slate-900 mb-4">Score Distribution</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={report.score_distribution}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="range" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="students" name="Students" fill="#2563eb" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-6">
                <h3 className="text-base font-bold text-slate-900 mb-4">Topic-wise Performance (%)</h3>
                {report.topic_performance?.length ? (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={report.topic_performance}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="topic_name" tick={{ fontSize: 11 }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="accuracy_percentage" name="Accuracy %" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500 py-10 text-center">No topic breakdown yet.</p>
                )}
              </div>
            </div>

            {/* Question Difficulty & Wrong Option Analysis */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-blue-600" />
                Question-by-Question Analysis &amp; Common Misconceptions
              </h3>
              <div className="space-y-4">
                {report.question_analytics.map((q) => (
                  <div key={q.question_id} className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          Q{q.order_index + 1}. {q.question_text}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Topic: {q.topic_name} &middot; {q.correct_count} correct / {q.incorrect_count} incorrect
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                          q.accuracy_percentage < 50
                            ? 'bg-red-100 text-red-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {q.accuracy_percentage}% Accuracy
                      </span>
                    </div>

                    {q.most_selected_incorrect_option && (
                      <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5 mt-2 inline-block">
                        Most common wrong answer: Option {q.most_selected_incorrect_option.option_label} (
                        {q.most_selected_incorrect_option.option_text}) — selected{' '}
                        {q.most_selected_incorrect_option.count} time(s)
                      </p>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 mt-3">
                      {q.options_breakdown.map((opt) => (
                        <div
                          key={opt.option_id}
                          className={`p-2.5 rounded-lg border text-xs flex items-center justify-between ${
                            opt.is_correct
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          <span className="truncate mr-2">
                            {opt.option_label}. {opt.option_text}
                          </span>
                          <span className="font-bold shrink-0">{opt.selected_count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Students Who Have Not Submitted */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-3">
                <Users className="w-4 h-4 text-amber-500" />
                Students Pending Submission ({report.not_submitted_count})
              </h3>
              {report.not_submitted_students.length === 0 ? (
                <div className="flex items-center gap-2 text-sm text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  All enrolled students have submitted this test.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {report.not_submitted_students.map((s) => (
                    <div key={s.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                      <p className="font-semibold text-slate-900">{s.full_name}</p>
                      <p className="text-slate-500">
                        {s.roll_number ? `${s.roll_number} · ` : ''}
                        {s.email}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </Layout>
  );
}
