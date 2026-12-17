import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Lock, Trophy, XCircle } from 'lucide-react';
import Layout from '../../components/Layout';
import LoadingSpinner from '../../components/LoadingSpinner';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage, testsApi } from '../../services/api';

export default function TestResultPage() {
  const { testId } = useParams();
  const toast = useToast();
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    testsApi
      .result(testId)
      .then((res) => setResult(res.data))
      .catch((err) => toast.error(extractErrorMessage(err, 'Could not load test result.')))
      .finally(() => setLoading(false));
  }, [testId]);

  if (loading) {
    return (
      <Layout title="Test Result">
        <LoadingSpinner label="Loading evaluation..." />
      </Layout>
    );
  }

  if (!result) {
    return (
      <Layout title="Test Result">
        <Link to="/student/tests" className="text-blue-600 font-semibold hover:underline">
          Back to Tests
        </Link>
      </Layout>
    );
  }

  return (
    <Layout title={`Result: ${result.test_title}`}>
      <div className="space-y-6">
        <Link
          to="/student/tests"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Online Tests
        </Link>

        {/* Score Summary Card */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Trophy className="w-8 h-8" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">{result.test_title}</h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Attempt #{result.attempt_number} &middot; Submitted{' '}
                {result.submitted_at ? new Date(result.submitted_at).toLocaleString() : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <div className="text-center">
              <p className="text-xs font-semibold uppercase text-slate-400">Score</p>
              <p className="text-2xl font-bold text-slate-900">
                {result.score} / {result.total_marks}
              </p>
            </div>
            <div className="text-center px-5 py-2.5 rounded-2xl bg-blue-50 border border-blue-100">
              <p className="text-xs font-semibold uppercase text-blue-600">Percentage</p>
              <p className="text-2xl font-bold text-blue-700">{result.percentage}%</p>
            </div>
          </div>
        </div>

        {/* Answer Key Review */}
        {!result.answers_visible ? (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 flex items-center gap-4 text-amber-900">
            <Lock className="w-6 h-6 shrink-0" />
            <div>
              <p className="font-semibold">Answer key is currently restricted</p>
              <p className="text-sm text-amber-800 mt-0.5">
                Faculty has configured answer keys and explanations to be released later.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-slate-900">Question-by-Question Review</h3>
            {result.answers.map((item, idx) => (
              <div key={item.question_id} className="bg-white rounded-2xl border border-slate-200 p-6">
                <div className="flex items-start justify-between gap-4">
                  <h4 className="text-sm font-semibold text-slate-900">
                    {idx + 1}. {item.question_text}
                  </h4>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 ${
                      item.is_correct
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {item.is_correct ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> +{item.marks_awarded} / {item.marks}
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5" /> 0 / {item.marks}
                      </>
                    )}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {item.options.map((opt) => {
                    const isSelected = opt.id === item.selected_option_id;
                    const isCorrect = opt.is_correct;
                    let cls = 'bg-slate-50 border-slate-200 text-slate-700';
                    if (isCorrect) cls = 'bg-emerald-50 border-emerald-300 text-emerald-900';
                    else if (isSelected && !isCorrect) cls = 'bg-red-50 border-red-300 text-red-900';
                    return (
                      <div key={opt.id} className={`p-3 rounded-xl border text-xs font-medium ${cls}`}>
                        <span className="font-bold mr-2">{opt.option_label}.</span>
                        {opt.option_text}
                        {isSelected && <span className="ml-2 font-semibold">(Your answer)</span>}
                        {isCorrect && <span className="ml-2 font-semibold">(Correct)</span>}
                      </div>
                    );
                  })}
                </div>

                {item.explanation && (
                  <p className="mt-3 text-xs text-slate-600 bg-blue-50/60 border border-blue-100 rounded-xl p-3">
                    <span className="font-semibold text-blue-800">Explanation:</span> {item.explanation}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
