import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CalendarClock, CheckCircle2, FileText, MailCheck } from 'lucide-react';
import Layout from '../../components/Layout';
import LoadingSpinner from '../../components/LoadingSpinner';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage, feesApi } from '../../services/api';

export default function StaffDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  useEffect(() => {
    feesApi
      .staffOverview()
      .then((res) => setData(res.data))
      .catch((err) => toast.error(extractErrorMessage(err, 'Failed to load staff overview.')))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <Layout title="College Staff Dashboard">
        <LoadingSpinner fullHeight label="Loading administrative dashboard..." />
      </Layout>
    );
  }

  const notifStats = data?.notification_stats || {};

  return (
    <Layout title="College Staff Dashboard">
      <div className="space-y-6">
        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link to="/staff/documents" className="bg-white rounded-2xl p-5 border border-slate-200 hover:border-blue-300 transition">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">Uploaded Circulars</span>
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <FileText className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-3">{data?.total_uploaded_circulars || 0}</p>
            <p className="text-xs text-slate-500 mt-1">Circulars, exam &amp; fee notices</p>
          </Link>

          <Link to="/staff/fees" className="bg-white rounded-2xl p-5 border border-slate-200 hover:border-blue-300 transition">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">Active Fee Reminders</span>
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Bell className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-3">{data?.active_fee_reminders || 0}</p>
            <p className="text-xs text-slate-500 mt-1">{data?.sent_reminder_schedules || 0} schedules delivered</p>
          </Link>

          <Link to="/staff/fees" className="bg-white rounded-2xl p-5 border border-slate-200 hover:border-blue-300 transition">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">Upcoming Deadlines</span>
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <CalendarClock className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-3">{data?.upcoming_deadlines_count || 0}</p>
            <p className="text-xs text-slate-500 mt-1">Active student fee schedules</p>
          </Link>

          <div className="bg-white rounded-2xl p-5 border border-slate-200">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">Student Notifications</span>
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <MailCheck className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-3">{notifStats.total_sent || 0}</p>
            <p className="text-xs text-slate-500 mt-1">
              {notifStats.read_count || 0} read &middot; {notifStats.unread_count || 0} unread
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Upcoming Fee Deadlines */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Upcoming Fee Deadlines</h3>
              <Link to="/staff/fees" className="text-xs font-semibold text-blue-600 hover:underline">
                Manage Deadlines
              </Link>
            </div>
            {data?.upcoming_deadlines?.length ? (
              <div className="space-y-3">
                {data.upcoming_deadlines.map((d) => (
                  <div key={d.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{d.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {d.fee_category} &middot; {d.student_group_name}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 text-xs font-semibold">
                      {new Date(d.due_date).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 py-8 text-center">No upcoming fee deadlines.</p>
            )}
          </div>

          {/* Recent Administrative Activity */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Recent Administrative Activities</h3>
              <Link to="/staff/documents" className="text-xs font-semibold text-blue-600 hover:underline">
                Upload Circular
              </Link>
            </div>
            {data?.recent_administrative_activities?.length ? (
              <div className="space-y-3">
                {data.recent_administrative_activities.map((act) => (
                  <div key={act.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{act.title}</p>
                      <p className="text-xs text-slate-500 capitalize mt-0.5">
                        {act.doc_type.replace('_', ' ')} &middot; {new Date(act.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {act.processing_status}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 py-8 text-center">No circulars uploaded yet.</p>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
