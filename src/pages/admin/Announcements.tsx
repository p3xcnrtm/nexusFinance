import React, { useState, useEffect } from 'react';
import { Send, Bell, CheckCircle, Trash2 } from 'lucide-react';
import { Alert, PageHeader } from '../../components/ui';

export default function Announcements() {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [target, setTarget] = useState('all');
  const [isSent, setIsSent] = useState('');
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    fetchAnnouncements();
  }, []);

  const fetchAnnouncements = async () => {
    try {
      const res = await fetch('/api/admin/announcements');
      if (res.ok) {
        const data = await res.json();
        setAnnouncements(data);
      }
    } catch (err) {
      console.error('Failed to fetch announcements:', err);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    try {
      const res = await fetch('/api/admin/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, message, target })
      });

      if (res.ok) {
        const data = await res.json();
        setIsSent(`Sent to ${data.recipients} accounts. ${data.notified} emails were delivered.`);
        setTitle('');
        setMessage('');
        setTarget('all');
        fetchAnnouncements();
      } else {
        const errData = await res.json();
        setError(errData.error || 'Failed to send announcement');
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDelete = async (id: number, announcementTitle: string) => {
    if (!window.confirm(`Delete “${announcementTitle}”? It will no longer appear for clients.`)) return;
    setError('');
    setDeletingId(id);
    try {
      const res = await fetch(`/api/admin/announcements/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setAnnouncements((rows) => rows.filter((row) => row.id !== id));
        setIsSent('Announcement deleted.');
      } else {
        const errData = await res.json().catch(() => ({}));
        setError(errData.error || 'Failed to delete announcement');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to delete announcement');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Announcements"
        description="Send a message to accounts from this panel. Open this page from Announcements in the navigation."
      />

      {error && <Alert tone="error">{error}</Alert>}
      {isSent && (
        <Alert tone="success">
          <CheckCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {isSent}
        </Alert>
      )}

      <form onSubmit={handleSend} className="panel space-y-5 p-5">
        <div>
          <label className="field-label" htmlFor="announcement-title">Title</label>
          <input
            id="announcement-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="field"
            placeholder="e.g., Scheduled maintenance"
            required
          />
        </div>

        <div>
          <label className="field-label" htmlFor="announcement-target">Audience</label>
          <select
            id="announcement-target"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="field"
          >
            <option value="all">All accounts</option>
            <option value="active">Accounts with an active investment</option>
            <option value="recent">Accounts opened in the last 7 days</option>
          </select>
        </div>

        <div>
          <label className="field-label" htmlFor="announcement-message">Message</label>
          <textarea
            id="announcement-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={6}
            className="field"
            placeholder="Write the announcement"
            required
          />
        </div>

        <div className="flex justify-end border-t border-nexus-line pt-4">
          <button type="submit" className="btn btn-primary">
            <Send className="h-4 w-4" /> Send announcement
          </button>
        </div>
      </form>

      <section className="panel p-5">
        <h2 className="mb-4 flex items-center gap-2 text-lg">
          <Bell className="h-5 w-5 text-slate-400" /> Recent history
        </h2>
        <div className="space-y-3">
          {announcements.length === 0 ? (
            <p className="text-sm text-slate-400">No announcements sent yet.</p>
          ) : announcements.map((item) => (
            <div key={item.id} className="flex items-start justify-between gap-4 border-b border-white/5 py-3 last:border-0">
              <div className="min-w-0">
                <p className="font-medium text-white">{item.title}</p>
                <p className="mt-1 text-sm text-slate-300">{item.message}</p>
                <p className="mt-1 text-xs text-slate-400">
                  Sent to {item.recipients ?? 0} accounts · {item.target} · {new Date(item.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="rounded bg-emerald-500/10 px-2 py-1 text-xs font-bold uppercase tracking-wider text-emerald-400">
                  {item.status}
                </span>
                <button
                  type="button"
                  title={`Delete ${item.title}`}
                  disabled={deletingId === item.id}
                  onClick={() => handleDelete(item.id, item.title)}
                  className="rounded-lg border border-red-500/30 p-2 text-red-400 transition-colors hover:bg-red-500/10 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
