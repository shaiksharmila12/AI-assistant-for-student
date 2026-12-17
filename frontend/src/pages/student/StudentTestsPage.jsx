import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, CheckCircle2, ClipboardCheck, Clock, Play } from 'lucide-react';
import Layout from '../../components/Layout';
import EmptyState from '../../components/EmptyState';
import LoadingSpinner from '../../components/LoadingSpinner';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage, testsApi } from '../../services/api';

export default function StudentTestsPage() {
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  useEffect(() => {
    testsApi
      .list()
      .then((res) => setTests(res.data || []))
      .catch((err) => toast.error(extractErrorMessage(err, 'Failed to load tests.')))
      .finally(() => setLoading(false));
  }, []);

  const badgeForStatus = (status) => {
    if (status === 'active') return 'bg-emerald-100 text-emerald-800';
    if (status === 'upcoming') return 'bg-blue-100 text-blue-800';
    return 'bg-slate-100 text-slate-600';
  };

  return (
    <Layout title="Online Topic-Based Tests">
      {loading ? (
        <LoadingSpinner label="Loading scheduled tests..." />
      ) : tests.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No tests scheduled yet"
          description="Published MCQ tests for your subjects and group will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {tests.map((test) => (
            <div
              key={test.id}
              className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between shadow-sm"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold text-blue-600">{test.subject_name}</span>
                    <h3 className="text-lg font-bold text-slate-900 mt-1">{test.title}</h3>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${badgeForStatus(
                      test.availability_status
                    )}`}
                  >
                    {test.availability_status}
                  </span>
                </div>

                {test.topic_name && (
                  <p className="text-xs font-medium text-slate-500 mt-1">Topic: {test.topic_name}</p>
                )}
                {test.description && (
                  <p className="text-sm text-slate-600 mt-3 line-clamp-2">{test.description}</p>
                )}

                <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-slate-600 bg-slate-50 rounded-xl p-3">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>Starts: {new Date(test.start_time).toLocaleString()}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      {test.duration_minutes} mins &middot; {test.question_count} Qs ({test.total_marks} marks)
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                {test.my_submission_status === 'submitted' ? (
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      Score: {test.my_score} / {test.total_marks} ({test.my_percentage}%)
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-slate-500">
                    {test.availability_status === 'upcoming'
                      ? 'Not open yet'
                      : test.availability_status === 'ended'
                      ? 'Test window closed'
                      : 'Ready to attempt'}
                  </span>
                )}

                <div className="flex items-center gap-2">
                  {test.my_submission_status === 'submitted' && (
                    <Link
                      to={`/student/tests/${test.id}/result`}
                      className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 transition"
                    >
                      View Result
                    </Link>
                  )}
                  {test.can_take && (
                    <Link
                      to={`/student/tests/${test.id}/take`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {test.my_submission_status === 'in_progress'
                        ? 'Resume Test'
                        : test.my_submission_status === 'submitted'
                        ? 'Retake'
                        : 'Start Test'}
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Layout>
  );
}
