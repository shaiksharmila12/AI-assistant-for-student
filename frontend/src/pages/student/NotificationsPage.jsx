import React, { useEffect, useState } from 'react';
import { Bell, CalendarClock, CheckCheck, ClipboardCheck } from 'lucide-react';
import Layout from '../../components/Layout';
import EmptyState from '../../components/EmptyState';
import LoadingSpinner from '../../components/LoadingSpinner';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage, notificationsApi } from '../../services/api';

export default function NotificationsPage() {
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  const fetchNotifications = () => {
    setLoading(true);
    notificationsApi
      .list(unreadOnly)
      .then((res) => {
        setItems(res.data.items || []);
        setUnreadCount(res.data.unread_count || 0);
      })
      .catch((err) => toast.error(extractErrorMessage(err, 'Failed to load notifications.')))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchNotifications();
  }, [unreadOnly]);

  const markRead = async (id) => {
    try {
      await notificationsApi.markRead(id);
      fetchNotifications();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const markAllRead = async () => {
    try {
      await notificationsApi.markAllRead();
      toast.success('All notifications marked as read.');
      fetchNotifications();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <Layout title="Notifications & Reminder History">
      <div className="space-y-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setUnreadOnly(false)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold ${
                !unreadOnly ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              All Notifications
            </button>
            <button
              onClick={() => setUnreadOnly(true)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold ${
                unreadOnly ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              onClick={markAllRead}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 transition"
            >
              <CheckCheck className="w-4 h-4" />
              Mark All Read
            </button>
          )}
        </div>

        {loading ? (
          <LoadingSpinner label="Loading notifications..." />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="No notifications"
            description="Fee deadline reminders and upcoming test notifications will appear here."
          />
        ) : (
          <div className="space-y-3">
            {items.map((n) => {
              const Icon = n.notification_type === 'fee_reminder' ? CalendarClock : ClipboardCheck;
              return (
                <div
                  key={n.id}
                  className={`rounded-2xl border p-5 flex items-start justify-between gap-4 transition ${
                    n.is_read
                      ? 'bg-white border-slate-200'
                      : 'bg-blue-50/50 border-blue-200 shadow-sm'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        n.notification_type === 'fee_reminder'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900">{n.title}</h3>
                        {!n.is_read && (
                          <span className="w-2 h-2 rounded-full bg-blue-600" />
                        )}
                      </div>
                      <p className="text-sm text-slate-600 mt-1">{n.message}</p>
                      <p className="text-xs text-slate-400 mt-2">
                        {new Date(n.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {!n.is_read && (
                    <button
                      onClick={() => markRead(n.id)}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 shrink-0"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Layout>
  );
}
