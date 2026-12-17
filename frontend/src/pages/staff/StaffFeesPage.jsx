import React, { useEffect, useState } from 'react';
import { Bell, CalendarClock, Plus, Send, Trash2, XCircle } from 'lucide-react';
import Layout from '../../components/Layout';
import ConfirmDialog from '../../components/ConfirmDialog';
import EmptyState from '../../components/EmptyState';
import LoadingSpinner from '../../components/LoadingSpinner';
import { useToast } from '../../context/ToastContext';
import { authApi, documentsApi, extractErrorMessage, feesApi } from '../../services/api';

const REMINDER_OFFSETS = [
  { days: 7, label: '7 days before' },
  { days: 3, label: '3 days before' },
  { days: 1, label: '1 day before' },
  { days: 0, label: 'On due date' },
];

export default function StaffFeesPage() {
  const [deadlines, setDeadlines] = useState([]);
  const [groups, setGroups] = useState([]);
  const [feeDocs, setFeeDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [form, setForm] = useState({
    title: '',
    fee_category: 'Tuition Fee',
    description: '',
    document_id: '',
    payment_instructions_url: '',
    payment_instructions_text: '',
    student_group_id: '',
    due_date: '',
    amount_display: '',
    academic_term: 'Fall 2026',
    reminder_days: [7, 3, 1, 0],
  });

  const toast = useToast();

  const loadData = () => {
    setLoading(true);
    Promise.all([
      feesApi.listDeadlines(true),
      authApi.listGroups(),
      documentsApi.list({ domain_category: 'administrative' }),
    ])
      .then(([dRes, gRes, docRes]) => {
        setDeadlines(dRes.data || []);
        setGroups(gRes.data || []);
        setFeeDocs(docRes.data || []);
      })
      .catch((err) => toast.error(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const toggleReminderDay = (day) => {
    setForm((prev) => {
      const exists = prev.reminder_days.includes(day);
      return {
        ...prev,
        reminder_days: exists
          ? prev.reminder_days.filter((d) => d !== day)
          : [...prev.reminder_days, day],
      };
    });
  };

  const handleCreateFeeNotice = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await feesApi.createNotice({
        title: form.title,
        fee_category: form.fee_category,
        description: form.description || null,
        document_id: form.document_id ? Number(form.document_id) : null,
        payment_instructions_url: form.payment_instructions_url || null,
        payment_instructions_text: form.payment_instructions_text || null,
        due_date: new Date(form.due_date).toISOString(),
        student_group_id: form.student_group_id ? Number(form.student_group_id) : null,
        amount_display: form.amount_display || null,
        academic_term: form.academic_term || null,
        reminder_days: form.reminder_days,
      });
      toast.success('Fee deadline and reminder schedules created!');
      setForm({
        title: '',
        fee_category: 'Tuition Fee',
        description: '',
        document_id: '',
        payment_instructions_url: '',
        payment_instructions_text: '',
        student_group_id: '',
        due_date: '',
        amount_display: '',
        academic_term: 'Fall 2026',
        reminder_days: [7, 3, 1, 0],
      });
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not create fee deadline.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelReminder = async (remId) => {
    try {
      await feesApi.updateReminder(remId, { status: 'cancelled' });
      toast.success('Reminder cancelled.');
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleDispatchNow = async () => {
    try {
      const res = await feesApi.dispatchReminders();
      toast.success(`Dispatched ${res.data.notifications_created} new due notification(s).`);
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await feesApi.deleteDeadline(deleteTarget.id);
      toast.success('Fee deadline deleted.');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <Layout title="Fee Deadlines & Reminder Scheduling">
      <div className="space-y-6">
        {/* Create Fee Deadline Form */}
        <form onSubmit={handleCreateFeeNotice} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Plus className="w-5 h-5 text-blue-600" />
              <h2 className="text-base font-bold text-slate-900">Create Fee Notice, Deadline &amp; Reminders</h2>
            </div>
            <button
              type="button"
              onClick={handleDispatchNow}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-blue-600 text-white text-xs font-semibold transition"
            >
              <Send className="w-3.5 h-3.5" />
              Dispatch Due Reminders Now
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Fee Notice Title *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Odd Semester Tuition Fee 2026"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Fee Category *</label>
              <input
                type="text"
                required
                value={form.fee_category}
                onChange={(e) => setForm({ ...form, fee_category: e.target.value })}
                placeholder="Tuition / Exam / Hostel"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Due Date *</label>
              <input
                type="datetime-local"
                required
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Student Group</label>
              <select
                value={form.student_group_id}
                onChange={(e) => setForm({ ...form, student_group_id: e.target.value })}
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
              <label className="block text-xs font-semibold text-slate-600 mb-1">Fee Amount (Informational)</label>
              <input
                type="text"
                value={form.amount_display}
                onChange={(e) => setForm({ ...form, amount_display: e.target.value })}
                placeholder="e.g. INR 45,000"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Linked Official PDF Notice</label>
              <select
                value={form.document_id}
                onChange={(e) => setForm({ ...form, document_id: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white outline-none focus:border-blue-500"
              >
                <option value="">-- Optional PDF Notice --</option>
                {feeDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Official Payment Instructions (Text)
              </label>
              <input
                type="text"
                value={form.payment_instructions_text}
                onChange={(e) => setForm({ ...form, payment_instructions_text: e.target.value })}
                placeholder="Pay via college ERP portal or accounts counter challan."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Official Payment Portal URL</label>
              <input
                type="url"
                value={form.payment_instructions_url}
                onChange={(e) => setForm({ ...form, payment_instructions_url: e.target.value })}
                placeholder="https://portal.college.edu/fees"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="pt-2">
            <p className="text-xs font-semibold text-slate-600 mb-2">Reminder Schedule Offsets:</p>
            <div className="flex flex-wrap gap-4">
              {REMINDER_OFFSETS.map((item) => (
                <label key={item.days} className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.reminder_days.includes(item.days)}
                    onChange={() => toggleReminderDay(item.days)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  {item.label}
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60"
            >
              {submitting ? 'Scheduling...' : 'Create Deadline & Schedule Reminders'}
            </button>
          </div>
        </form>

        {/* Deadlines & Reminder Delivery Table */}
        {loading ? (
          <LoadingSpinner label="Loading fee deadlines..." />
        ) : deadlines.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="No fee deadlines configured"
            description="Create a fee notice and deadline above to automatically schedule student reminders."
          />
        ) : (
          <div className="space-y-4">
            {deadlines.map((d) => (
              <div key={d.id} className="bg-white rounded-2xl border border-slate-200 p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700">
                        {d.fee_category}
                      </span>
                      <span className="text-xs text-slate-500">{d.student_group_name}</span>
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 mt-1">{d.notice_title}</h3>
                    <p className="text-xs text-slate-600 mt-1">
                      Due: {new Date(d.due_date).toLocaleString()}
                      {d.amount_display ? ` · ${d.amount_display}` : ''}
                    </p>
                  </div>
                  <button
                    onClick={() => setDeleteTarget(d)}
                    className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50"
                    title="Delete deadline"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Reminder Schedule Pills */}
                <div className="mt-4 pt-4 border-t border-slate-100">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5" />
                    Reminder Schedule &amp; Delivery Status
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {d.reminder_schedules.map((rem) => (
                      <div
                        key={rem.id}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-semibold text-slate-800">
                            {rem.remind_days_before === 0
                              ? 'On due date'
                              : `${rem.remind_days_before}d before`}
                          </p>
                          <p className="text-slate-500 mt-0.5">
                            {new Date(rem.scheduled_for).toLocaleDateString()}
                          </p>
                          <span
                            className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                              rem.status === 'sent'
                                ? 'bg-emerald-100 text-emerald-800'
                                : rem.status === 'cancelled'
                                ? 'bg-slate-200 text-slate-600'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {rem.status}
                            {rem.status === 'sent' ? ` (${rem.notifications_delivered} sent)` : ''}
                          </span>
                        </div>
                        {rem.status === 'scheduled' && (
                          <button
                            type="button"
                            onClick={() => handleCancelReminder(rem.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                            title="Cancel reminder"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Fee Deadline?"
        message={`Delete "${deleteTarget?.notice_title}" and its pending reminders?`}
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </Layout>
  );
}
