import React, { useEffect, useState } from 'react';
import { CalendarClock, ExternalLink, FileText, Info, X } from 'lucide-react';
import Layout from '../../components/Layout';
import EmptyState from '../../components/EmptyState';
import LoadingSpinner from '../../components/LoadingSpinner';
import { useToast } from '../../context/ToastContext';
import { documentsApi, extractErrorMessage, feesApi } from '../../services/api';

export default function StudentFeesPage() {
  const [deadlines, setDeadlines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedFee, setSelectedFee] = useState(null);
  const toast = useToast();

  useEffect(() => {
    feesApi
      .listDeadlines()
      .then((res) => setDeadlines(res.data || []))
      .catch((err) => toast.error(extractErrorMessage(err, 'Failed to load fee deadlines.')))
      .finally(() => setLoading(false));
  }, []);

  const downloadNoticePdf = async (docId, title) => {
    try {
      const res = await documentsApi.downloadBlob(docId);
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${title || 'fee-notice'}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not download notice PDF.'));
    }
  };

  return (
    <Layout title="Official Fee Deadlines & Instructions">
      <div className="space-y-5">
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex items-start gap-3 text-sm text-blue-900">
          <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
          <p>
            This portal provides official college fee deadlines, reminders, and payment instruction links only. Please use the official college payment portal or bank challan specified in the notice to make payments.
          </p>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading fee deadlines..." />
        ) : deadlines.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="No active fee deadlines"
            description="Official fee deadlines and reminders relevant to your student group will appear here."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {deadlines.map((d) => {
              const urgent = d.days_remaining >= 0 && d.days_remaining <= 3;
              const overdue = d.days_remaining < 0;
              return (
                <div
                  key={d.id}
                  className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-xs font-semibold text-blue-600 uppercase tracking-wider">
                          {d.fee_category}
                        </span>
                        <h3 className="text-lg font-bold text-slate-900 mt-1">{d.notice_title}</h3>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 ${
                          overdue
                            ? 'bg-red-100 text-red-700'
                            : urgent
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {overdue
                          ? `${Math.abs(d.days_remaining)}d overdue`
                          : d.days_remaining === 0
                          ? 'Due Today'
                          : `${d.days_remaining}d left`}
                      </span>
                    </div>

                    {d.description && (
                      <p className="text-sm text-slate-600 mt-2">{d.description}</p>
                    )}

                    <div className="mt-4 bg-slate-50 rounded-xl p-3.5 text-xs space-y-1.5 text-slate-600">
                      <p>
                        <span className="font-semibold text-slate-800">Due Date:</span>{' '}
                        {new Date(d.due_date).toLocaleDateString(undefined, {
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric',
                        })}
                      </p>
                      {d.amount_display && (
                        <p>
                          <span className="font-semibold text-slate-800">Fee Amount:</span> {d.amount_display}
                        </p>
                      )}
                      {d.academic_term && (
                        <p>
                          <span className="font-semibold text-slate-800">Academic Term:</span> {d.academic_term}
                        </p>
                      )}
                      <p>
                        <span className="font-semibold text-slate-800">Applicable Group:</span>{' '}
                        {d.student_group_name}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedFee(d)}
                      className="px-4 py-2 text-xs font-semibold rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition"
                    >
                      Payment Instructions
                    </button>
                    {d.document_id && (
                      <button
                        type="button"
                        onClick={() => downloadNoticePdf(d.document_id, d.document_title)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 transition"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Official PDF Notice
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Official Payment Instructions Modal */}
      {selectedFee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-xl border border-slate-200">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-blue-600 uppercase">{selectedFee.fee_category}</p>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">{selectedFee.notice_title}</h3>
              </div>
              <button
                onClick={() => setSelectedFee(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm text-slate-700">
              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 whitespace-pre-wrap">
                {selectedFee.payment_instructions_text ||
                  'Refer to the official attached fee notice PDF or visit the college accounts office for payment instructions.'}
              </div>

              {selectedFee.payment_instructions_url && (
                <a
                  href={selectedFee.payment_instructions_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition"
                >
                  Open Official Payment Portal
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
