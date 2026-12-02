import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../../context/AuthContext';
import MarketChart from '../../components/MarketChart';
import { Alert, Empty, Metric, PageHeader, money, statusBadge } from '../../components/ui';

export default function Overview() {
  const { user } = useAuth();
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [portfolio, setPortfolio] = useState<any>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const [dashRes, portfolioRes, txRes] = await Promise.all([
          fetch('/api/user/dashboard', { cache: 'no-store' }),
          fetch('/api/user/portfolio', { cache: 'no-store' }),
          fetch('/api/user/transactions', { cache: 'no-store' }),
        ]);
        if (cancelled) return;
        if (dashRes.ok) setDashboardData(await dashRes.json());
        else setError('Account figures could not be loaded.');
        if (portfolioRes.ok) setPortfolio(await portfolioRes.json());
        if (txRes.ok) setTransactions(await txRes.json());
      } catch (err) {
        console.error('Failed to fetch dashboard data:', err);
        if (!cancelled) setError('Account figures could not be loaded.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible') load();
    };

    load();
    const timer = window.setInterval(refreshIfVisible, 5000);
    window.addEventListener('focus', load);
    document.addEventListener('visibilitychange', refreshIfVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', load);
      document.removeEventListener('visibilitychange', refreshIfVisible);
    };
  }, []);

  const activity = useMemo(() => {
    const buckets = new Map<string, number>();
    transactions.filter((tx) => tx.status === 'Completed').forEach((tx) => {
      const day = new Date(tx.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      const signed = tx.type === 'withdrawal' ? -Number(tx.amount || 0) : Number(tx.amount || 0);
      buckets.set(day, (buckets.get(day) || 0) + signed);
    });
    return Array.from(buckets.entries()).slice(-8).map(([name, value]) => ({ name, value }));
  }, [transactions]);

  const allocation = (portfolio?.assetAllocation || []).filter((item: any) => Number(item.value) > 0);
  const funded = Number(dashboardData?.balance) > 0 || Number(dashboardData?.totalDeposits) > 0 || Number(portfolio?.totalValue) > 0;

  if (loading) {
    return <p className="text-sm text-slate-400">Loading account…</p>;
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Overview"
        description={`Signed in as ${user?.fullName || 'your account'}. Figures below come from your ledger.`}
        actions={
          <>
            <Link to="/dashboard/deposit" className="btn btn-primary"><ArrowDownLeft className="h-4 w-4" /> Deposit</Link>
            <Link to="/dashboard/withdraw" className="btn btn-secondary"><ArrowUpRight className="h-4 w-4" /> Withdraw</Link>
          </>
        }
      />

      {error && <Alert tone="error">{error}</Alert>}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Available balance" value={`$${money(dashboardData?.balance)}`} hint="Spendable cash" />
        <Metric label="Invested capital" value={`$${money(portfolio?.totalValue)}`} hint={`${portfolio?.activePlans?.length || 0} active plans`} />
        <Metric label="Deposits" value={`$${money(dashboardData?.totalDeposits)}`} hint="Completed" />
        <Metric label="Withdrawals" value={`$${money(dashboardData?.totalWithdrawals)}`} hint="Completed" />
      </section>

      {funded ? (
        <MarketChart />
      ) : (
        <section className="panel px-5 py-8 text-center">
          <h2 className="text-lg">Nothing funded yet</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-slate-400">
            Available balance, invested capital, and activity stay at $0.00 until a deposit is approved. The market chart appears after the account is funded.
          </p>
          <Link to="/dashboard/deposit" className="btn btn-primary mt-5">Deposit</Link>
        </section>
      )}

      <section className="grid gap-4 lg:grid-cols-5">
        <div className="panel p-5 lg:col-span-3">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 className="text-lg">Account activity</h2>
            <p className="text-xs text-slate-500">From recorded transactions</p>
          </div>
          {activity.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activity}>
                  <CartesianGrid stroke="#e3d3b4" vertical={false} />
                  <XAxis dataKey="name" stroke="#7a6a52" tick={{ fill: '#7a6a52', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis stroke="#7a6a52" tick={{ fill: '#7a6a52', fontSize: 12 }} axisLine={false} tickLine={false} width={72} tickFormatter={(value) => `$${Number(value).toLocaleString()}`} />
                  <Tooltip
                    cursor={{ fill: 'rgba(176,138,62,0.08)' }}
                    contentStyle={{ background: '#fffaf2', border: '1px solid #e3d3b4', borderRadius: 6, color: '#2c2416' }}
                    formatter={(value: number) => [`$${money(value)}`, 'Net']}
                  />
                  <Bar dataKey="value" fill="#b08a3e" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty>Activity appears here after your first deposit, investment, or withdrawal.</Empty>
          )}
        </div>

        <div className="panel p-5 lg:col-span-2">
          <h2 className="text-lg">Allocation</h2>
          <p className="mt-1 text-xs text-slate-500">Share of invested capital</p>
          {allocation.length > 0 ? (
            <ul className="mt-5 space-y-3">
              {allocation.map((item: any) => {
                const share = portfolio.totalValue ? Math.round((item.value / portfolio.totalValue) * 100) : 0;
                return (
                  <li key={item.name}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span className="text-slate-300">{item.name}</span>
                      <span className="num text-white">${money(item.value)}</span>
                    </div>
                    <div className="h-1.5 bg-white/5">
                      <div className="h-full bg-nexus-gold" style={{ width: `${share}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty>No invested capital yet. Open a plan when you are ready.</Empty>
          )}
          <Link to="/dashboard/portfolio" className="mt-5 inline-block text-sm text-nexus-gold">View investments</Link>
        </div>
      </section>

      <section className="panel overflow-hidden">
        <div className="flex items-center justify-between px-4 py-4">
          <h2 className="text-lg">Recent transactions</h2>
          <Link to="/dashboard/history" className="text-sm text-nexus-gold">Full history</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Type</th>
                <th>Date</th>
                <th>Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {dashboardData?.recentTransactions?.length > 0 ? dashboardData.recentTransactions.map((tx: any) => (
                <tr key={tx.id}>
                  <td className="num text-slate-400">{tx.id}</td>
                  <td className="capitalize text-white">{tx.type}</td>
                  <td className="text-slate-400">{new Date(tx.createdAt).toLocaleDateString()}</td>
                  <td className="num text-white">{tx.type === 'withdrawal' ? '−' : '+'}${money(tx.amount)}</td>
                  <td><span className={statusBadge(tx.status)}>{tx.status}</span></td>
                </tr>
              )) : (
                <tr><td colSpan={5}><Empty>No transactions yet.</Empty></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
