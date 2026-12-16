import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Send, Bell, CheckCircle, Trash2 } from 'lucide-react';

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
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-white mb-2">System Announcements</h1>
        <p className="text-slate-400">Broadcast messages to all users or specific groups.</p>
      </div>

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400">
          {error}
        </div>
      )}

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-nexus-navy/50 backdrop-blur-md border border-white/5 p-4 sm:p-8 rounded-xl relative overflow-hidden"
      >
        {isSent && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-4 bg-emerald-500/20 border border-emerald-500/50 text-emerald-400 px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-bold"
          >
            <CheckCircle className="w-4 h-4 shrink-0" /> {isSent}
          </motion.div>
        )}

        <form onSubmit={handleSend} className="space-y-6">
          <div>
            <label className="block text-xs uppercase tracking-wider text-slate-500 mb-2">Announcement Title</label>
            <input 
              type="text" 
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-nexus-dark border border-white/10 rounded-lg p-3 text-white focus:border-red-500 outline-none transition-colors"
              placeholder="e.g., Scheduled Maintenance Update"
              required
            />
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-slate-500 mb-2">Target Audience</label>
            <select 
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="w-full bg-nexus-dark border border-white/10 rounded-lg p-3 text-white focus:border-red-500 outline-none transition-colors"
            >
              <option value="all">All accounts</option>
              <option value="active">Accounts with an active investment</option>
              <option value="recent">Accounts opened in the last 7 days</option>
            </select>
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-slate-500 mb-2">Message Content</label>
            <textarea 
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={6}
              className="w-full bg-nexus-dark border border-white/10 rounded-lg p-3 text-white focus:border-red-500 outline-none transition-colors"
              placeholder="Type your announcement here..."
              required
            ></textarea>
          </div>

          <div className="flex justify-end pt-4 border-t border-white/5">
            <button 
              type="submit" 
              className="px-6 py-3 bg-red-600 text-white font-bold rounded-lg hover:bg-red-700 transition-colors flex items-center gap-2 shadow-lg shadow-red-900/20"
            >
              <Send className="w-4 h-4" /> Broadcast Announcement
            </button>
          </div>
        </form>
      </motion.div>

      <div className="bg-nexus-navy/30 border border-white/5 rounded-xl p-6">
        <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
          <Bell className="w-5 h-5 text-slate-400" /> Recent History
        </h3>
        <div className="space-y-4">
          {announcements.length === 0 ? (
            <p className="text-slate-400 text-sm">No announcements sent yet.</p>
          ) : announcements.map((item) => (
            <div key={item.id} className="flex items-start justify-between gap-4 p-4 bg-white/5 rounded-lg border border-white/5 hover:bg-white/10 transition-colors">
              <div className="min-w-0">
                <p className="text-white font-medium">{item.title}</p>
                <p className="mt-1 text-sm text-slate-300">{item.message}</p>
                <p className="text-xs text-slate-400">Sent to {item.recipients ?? 0} accounts · {item.target} · {new Date(item.createdAt).toLocaleString()}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded uppercase tracking-wider">{item.status}</span>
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
      </div>
    </div>
  );
}
