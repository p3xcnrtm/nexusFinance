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
  const [announcements, setAnnouncements] = useState<Array<{ id: number; title: string; message: string; createdAt: string }>>([]);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const [dashRes, portfolioRes, txRes, noteRes] = await Promise.all([
          fetch('/api/user/dashboard', { cache: 'no-store' }),
          fetch('/api/user/portfolio', { cache: 'no-store' }),
          fetch('/api/user/transactions', { cache: 'no-store' }),
          fetch('/api/user/announcements', { cache: 'no-store' }),
        ]);
        if (cancelled) return;
        if (dashRes.ok) setDashboardData(await dashRes.json());
        else setError('Account figures could not be loaded.');
        if (portfolioRes.ok) setPortfolio(await portfolioRes.json());
        if (txRes.ok) setTransactions(await txRes.json());
        if (noteRes.ok) setAnnouncements(await noteRes.json());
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
    return <p className="text-sm text-slate-400">Preparing your portfolio overview...</p>;
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Welcome back to Nexus Edge."
        description={`Your financial overview, in perspective${user?.fullName ? ` — ${user.fullName}` : ''}. Figures below come from your investment account.`}
        actions={
          <>
            <Link to="/dashboard/deposit" className="btn btn-primary"><ArrowDownLeft className="h-4 w-4" /> Fund your account</Link>
            <Link to="/dashboard/withdraw" className="btn btn-secondary"><ArrowUpRight className="h-4 w-4" /> Request a withdrawal</Link>
          </>
        }
      />

      {error && <Alert tone="error">{error}</Alert>}

      {announcements.length > 0 && (
        <section className="panel space-y-4 p-5">
          <h2 className="text-lg">Announcements</h2>
          {announcements.map((item) => (
            <article key={item.id}>
              <h3 className="font-medium text-white">{item.title}</h3>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-400">{item.message}</p>
              <p className="mt-1 text-xs text-slate-500">{new Date(item.createdAt).toLocaleString()}</p>
            </article>
          ))}
        </section>
      )}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Available capital" value={`$${money(dashboardData?.balance)}`} hint="Confirmed and available" />
        <Metric label="Profit" value={`$${money(dashboardData?.profit)}`} hint="Credited by the firm" />
        <Metric label="Portfolio" value={`$${money(portfolio?.totalValue)}`} hint={`${portfolio?.activePlans?.length || 0} active opportunities`} />
        <Metric label="Deposits" value={`$${money(dashboardData?.totalDeposits)}`} hint="Completed" />
        <Metric label="Withdrawals" value={`$${money(dashboardData?.totalWithdrawals)}`} hint="Completed" />
      </section>

      {!funded && (
        <section className="panel px-5 py-8 text-center">
          <h2 className="text-lg">Your investment journey begins here</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-slate-400">
            Available capital stays at $0.00 until a funding request is confirmed. The chart below is a market view and does not change this account.
          </p>
          <Link to="/dashboard/deposit" className="btn btn-primary mt-5">Fund your account</Link>
        </section>
      )}

      <MarketChart />

      <section className="grid gap-4 lg:grid-cols-5">
        <div className="panel p-5 lg:col-span-3">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 className="text-lg">Recent account activity</h2>
            <p className="text-xs text-slate-500">From recorded transactions</p>
          </div>
          {activity.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activity}>
                  <CartesianGrid stroke="#e1e5eb" vertical={false} />
                  <XAxis dataKey="name" stroke="#5c6b7c" tick={{ fill: '#5c6b7c', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis stroke="#5c6b7c" tick={{ fill: '#5c6b7c', fontSize: 12 }} axisLine={false} tickLine={false} width={72} tickFormatter={(value) => `$${Number(value).toLocaleString()}`} />
                  <Tooltip
                    cursor={{ fill: 'rgba(16,28,48,0.04)' }}
                    contentStyle={{ background: '#ffffff', border: '1px solid #e1e5eb', borderRadius: 8, color: '#101c30' }}
                    formatter={(value: number) => [`$${money(value)}`, 'Net']}
                  />
                  <Bar dataKey="value" fill="#101c30" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty>Your recent financial activity will appear here when available.</Empty>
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
            <Empty>Your investment journey begins with understanding the opportunities available to you.</Empty>
          )}
          <Link to="/dashboard/plans" className="mt-5 inline-block text-sm text-nexus-gold">Explore opportunities</Link>
        </div>
      </section>

      <section className="panel overflow-hidden">
        <div className="flex items-center justify-between px-4 py-4">
          <h2 className="text-lg">Your financial activity</h2>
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
                  <td className="num text-slate-400" data-label="Reference">{tx.id}</td>
                  <td className="capitalize text-white" data-label="Type">{tx.type}</td>
                  <td className="text-slate-400" data-label="Date">{new Date(tx.createdAt).toLocaleDateString()}</td>
                  <td className="num text-white" data-label="Amount">
                    {tx.type === 'withdrawal' ? '−' : '+'}${money(tx.amount)}
                    {tx.type === 'withdrawal' && Number(tx.fee) > 0 && <span className="mt-1 block text-xs font-normal text-slate-400">10% fee ${money(tx.fee)}</span>}
                  </td>
                  <td data-label="Status"><span className={statusBadge(tx.status)}>{tx.status}</span></td>
                </tr>
              )) : (
                <tr><td colSpan={5}><Empty>Your recent financial activity will appear here when available.</Empty></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
