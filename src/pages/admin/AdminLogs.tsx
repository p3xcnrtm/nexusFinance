import { useEffect, useState } from 'react';
import { Empty, PageHeader } from '../../components/ui';

type LogRow = {
  id: number;
  actorName: string;
  action: string;
  detail: string;
  createdAt: string;
};

export default function AdminLogs() {
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch('/api/admin/logs');
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || 'Logs could not be loaded.');
        }
        setLogs(await res.json());
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Logs could not be loaded.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const visible = logs.filter((row) => {
    const haystack = `${row.actorName} ${row.action} ${row.detail || ''}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Logs"
        description="Account creation, sign-ins, deposits, withdrawals, and administrator actions."
        actions={
          <input
            className="field w-full sm:w-64"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name or action"
            aria-label="Search logs"
          />
        }
      />
      {error && <p className="text-sm text-red-300">{error}</p>}
      {loading ? (
        <p className="text-sm text-slate-400">Loading logs…</p>
      ) : (
        <div className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Who</th>
                  <th>Action</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {visible.length > 0 ? visible.map((row) => (
                  <tr key={row.id}>
                    <td className="text-slate-400 md:whitespace-nowrap" data-label="When">{new Date(row.createdAt).toLocaleString()}</td>
                    <td className="text-white" data-label="Who">{row.actorName}</td>
                    <td className="text-white" data-label="Action">{row.action}</td>
                    <td className="text-slate-300" data-label="Detail">{row.detail}</td>
                  </tr>
                )) : (
                  <tr><td colSpan={4}><Empty>No log entries match this search.</Empty></td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
