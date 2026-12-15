import { useEffect, useState } from 'react';
import { Alert, Empty, PageHeader, money, statusBadge } from '../../components/ui';

type Transaction = {
  id: string;
  userName: string;
  userEmail: string;
  userBalance: number;
  amount: number;
  fee?: number;
  asset: string;
  status: string;
  createdAt: string;
  type: string;
};

type Decision = {
  id: string;
  action: 'approve' | 'reject';
};

export default function TransactionReview({
  type,
  title,
  description,
}: {
  type: 'deposit' | 'withdrawal';
  title: string;
  description: string;
}) {
  const [rows, setRows] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [decision, setDecision] = useState<Decision | null>(null);
  const [busyId, setBusyId] = useState('');

  const load = async (showLoading: boolean) => {
    if (showLoading) setLoading(true);
    try {
      const res = await fetch('/api/admin/transactions', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Requests could not be loaded.');
      setRows(data.filter((row: Transaction) => row.type === type));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Requests could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(true);
    const timer = window.setInterval(() => load(false), 8000);
    return () => window.clearInterval(timer);
  }, [type]);

  const pending = rows.filter((row) => row.status === 'Pending');
  const decided = rows.filter((row) => row.status !== 'Pending');

  const submit = async (row: Transaction, action: 'approve' | 'reject') => {
    setBusyId(row.id);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/transactions/${encodeURIComponent(row.id)}/${action}`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'The decision could not be saved.');
      const verb = action === 'approve' ? 'Approved' : 'Rejected';
      setNotice(`${verb}. ${data.userName}'s available balance is now $${money(data.balance)}.`);
      setDecision(null);
      await load(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The decision could not be saved.');
    } finally {
      setBusyId('');
    }
  };

  const effect = (row: Transaction, action: 'approve' | 'reject') => {
    const amount = Number(row.amount) || 0;
    const balance = Number(row.userBalance) || 0;
    if (type === 'deposit' && action === 'approve') {
      return `This adds $${money(amount)} to ${row.userName}'s available balance, which becomes $${money(balance + amount)}.`;
    }
    if (type === 'deposit') {
      return `This leaves ${row.userName}'s available balance at $${money(balance)}.`;
    }
    if (action === 'approve') {
      const fee = Number(row.fee) || 0;
      const payout = Math.max(0, amount - fee);
      return fee > 0
        ? `This confirms a payout of $${money(payout)}. The 10% fee of $${money(fee)} stays out of the $${money(amount)} already held, so the available balance stays $${money(balance)}.`
        : `This confirms the payout. $${money(amount)} is already held, so the available balance stays $${money(balance)}.`;
    }
    return `This returns $${money(amount)} to ${row.userName}. The available balance becomes $${money(balance + amount)}.`;
  };

  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} />
      {error && <Alert tone="error">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      <section className="space-y-3">
        <h2 className="text-lg">Waiting for a decision</h2>
        {loading ? (
          <p className="text-sm text-slate-400">Loading requests…</p>
        ) : pending.length === 0 ? (
          <div className="panel"><Empty>No {type}s are waiting for review.</Empty></div>
        ) : pending.map((row) => {
          const chosen = decision?.id === row.id ? decision.action : null;
          const busy = busyId === row.id;
          return (
            <article key={row.id} className="panel p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-base text-white">{row.userName}</h3>
                  <p className="mt-1 text-sm text-slate-400">{row.userEmail}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    {row.id} · {row.asset || 'USD'} · {new Date(row.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="text-right">
                  <p className="num text-2xl text-white">${money(type === 'withdrawal' ? Math.max(0, Number(row.amount) - (Number(row.fee) || 0)) : row.amount)}</p>
                  {type === 'withdrawal' && Number(row.fee) > 0 && (
                    <p className="mt-1 text-xs text-slate-400">Payout after a 10% fee of ${money(row.fee)}. ${money(row.amount)} is held.</p>
                  )}
                </div>
              </div>
              <p className="mt-4 text-sm text-slate-400">
                Current available balance ${money(row.userBalance)}.
              </p>
              {chosen ? (
                <div className="mt-4 border-t border-nexus-line pt-4">
                  <p className="text-sm text-slate-300">{effect(row, chosen)}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className="btn btn-primary" disabled={busy} onClick={() => submit(row, chosen)}>
                      {busy ? 'Saving…' : chosen === 'approve' ? 'Confirm approval' : 'Confirm rejection'}
                    </button>
                    <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setDecision(null)}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" className="btn btn-primary" onClick={() => setDecision({ id: row.id, action: 'approve' })}>
                    Approve
                  </button>
                  <button type="button" className="btn btn-danger" onClick={() => setDecision({ id: row.id, action: 'reject' })}>
                    Reject
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </section>

      <section className="panel overflow-hidden">
        <div className="px-4 py-4">
          <h2 className="text-lg">Decided</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Client</th>
                <th>Reference</th>
                <th>Amount</th>
                <th>When</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {decided.length > 0 ? decided.map((row) => (
                <tr key={row.id}>
                  <td data-label="Client">
                    <div className="text-white">{row.userName}</div>
                    <div className="text-xs text-slate-500">{row.userEmail}</div>
                  </td>
                  <td className="num text-slate-400" data-label="Reference">{row.id}</td>
                  <td className="num text-white" data-label="Amount">
                    ${money(type === 'withdrawal' ? Math.max(0, Number(row.amount) - (Number(row.fee) || 0)) : row.amount)}
                    {type === 'withdrawal' && Number(row.fee) > 0 && <span className="mt-1 block text-xs font-normal text-slate-400">Fee ${money(row.fee)}</span>}
                  </td>
                  <td className="text-slate-400" data-label="When">{new Date(row.createdAt).toLocaleDateString()}</td>
                  <td data-label="Status"><span className={statusBadge(row.status)}>{row.status}</span></td>
                </tr>
              )) : (
                <tr><td colSpan={5}><Empty>Decisions appear here after you approve or reject a request.</Empty></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
