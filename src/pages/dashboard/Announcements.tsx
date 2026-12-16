import React, { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { Alert, Empty, PageHeader } from '../../components/ui';

type Note = {
  id: number;
  title: string;
  message: string;
  createdAt: string;
};

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

function isFresh(createdAt: string) {
  const created = new Date(createdAt.includes('T') ? createdAt : `${createdAt.replace(' ', 'T')}Z`).getTime();
  if (!Number.isFinite(created)) return false;
  return Date.now() - created < THREE_DAYS_MS;
}

export default function Announcements() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/user/announcements', { cache: 'no-store' });
        if (!res.ok) throw new Error('Announcements could not be loaded.');
        const data = await res.json();
        if (!cancelled) setNotes(Array.isArray(data) ? data : []);
      } catch (err: any) {
        if (!cancelled) setError(err.message || 'Announcements could not be loaded.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return <p className="text-sm text-slate-400">Loading announcements…</p>;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Announcements"
        description="Messages from Nexus Edge. New notices also appear as a banner for three days."
      />

      {error && <Alert tone="error">{error}</Alert>}

      {notes.length === 0 ? (
        <Empty>No announcements for this account yet.</Empty>
      ) : (
        <div className="space-y-3">
          {notes.map((note) => (
            <article key={note.id} className="panel p-5">
              <div className="flex items-start gap-3">
                <Bell className="mt-0.5 h-4 w-4 shrink-0 text-nexus-gold" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-medium text-white">{note.title}</h2>
                    {isFresh(note.createdAt) && (
                      <span className="rounded bg-nexus-gold/15 px-2 py-0.5 text-[0.65rem] uppercase tracking-wider text-nexus-gold">
                        New
                      </span>
                    )}
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-300">{note.message}</p>
                  <p className="mt-2 text-xs text-slate-500">{new Date(note.createdAt).toLocaleString()}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
