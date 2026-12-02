import React, { useState, useEffect } from 'react';
import { ArrowUpRight, ArrowDownLeft, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Metric, PageHeader, money } from '../../components/ui';

export default function AdminDashboard() {
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalDeposits: 0,
    pendingWithdrawals: 0,
    pendingDeposits: 0,
    pendingKyc: 0
  });
  const [recentActivity, setRecentActivity] = useState<any[]>([]);

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        const [usersRes, txRes, kycRes] = await Promise.all([
          fetch('/api/admin/users'),
          fetch('/api/admin/transactions'),
          fetch('/api/admin/kyc')
        ]);

        if (usersRes.ok && txRes.ok && kycRes.ok) {
          const users = await usersRes.json();
          const transactions = await txRes.json();
          const kycDocs = await kycRes.json();

          const totalDeposits = transactions
            .filter((t: any) => t.type === 'deposit' && t.status === 'Completed')
            .reduce((sum: number, t: any) => sum + t.amount, 0);

          const pendingWithdrawals = transactions.filter((t: any) => t.type === 'withdrawal' && t.status === 'Pending').length;
          const pendingDeposits = transactions.filter((t: any) => t.type === 'deposit' && t.status === 'Pending').length;
          const pendingKyc = kycDocs.filter((k: any) => k.status === 'Pending').length;

          setStats({
            totalUsers: users.filter((user: { role: string }) => user.role === 'user').length,
            totalDeposits,
            pendingWithdrawals,
            pendingDeposits,
            pendingKyc
          });

          // Format recent activity
          const activity = transactions.slice(0, 5).map((t: any) => ({
            action: t.type === 'deposit' ? 'Deposit Request' : 'Withdrawal Request',
            detail: `$${t.amount.toLocaleString()} ${t.asset} - Status: ${t.status}`,
            time: new Date(t.createdAt).toLocaleString(),
            type: t.status === 'Completed' ? 'success' : t.status === 'Pending' ? 'warning' : 'error'
          }));
          setRecentActivity(activity);
        }
      } catch (error) {
        console.error('Failed to fetch admin dashboard data:', error);
      }
    };

    fetchDashboardData();
  }, []);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Operations"
        description="Counts and volumes from live accounts, transactions, and verification records."
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Clients" value={stats.totalUsers.toString()} hint="Registered accounts" />
        <Metric label="Approved deposits" value={`$${money(stats.totalDeposits)}`} hint="Completed volume" />
        <Metric label="Pending withdrawals" value={stats.pendingWithdrawals.toString()} hint="Waiting for review" />
        <Metric label="Pending verification" value={stats.pendingKyc.toString()} hint={`${stats.pendingDeposits} deposits also waiting`} />
      </div>

      <div className="grid lg:grid-cols-2 gap-8">
        {/* Recent Activity */}
        <div className="panel p-5">
          <h2 className="mb-4 text-lg">Recent activity</h2>
          <div className="space-y-4">
            {recentActivity.length > 0 ? recentActivity.map((item, i) => (
              <div key={i} className="flex items-start gap-4 p-3 hover:bg-white/5 rounded-lg transition-colors border-b border-white/5 last:border-0">
                <div className={`w-2 h-2 mt-2 rounded-full shrink-0 ${
                  item.type === 'success' ? 'bg-emerald-500' : 
                  item.type === 'warning' ? 'bg-yellow-500' : 
                  item.type === 'error' ? 'bg-red-500' : 'bg-blue-500'
                }`}></div>
                <div>
                  <p className="text-white font-medium text-sm">{item.action}</p>
                  <p className="text-slate-400 text-xs">{item.detail}</p>
                </div>
                <span className="ml-auto text-xs text-slate-500 whitespace-nowrap">{item.time}</span>
              </div>
            )) : (
              <p className="text-slate-400 text-sm">No recent activity.</p>
            )}
          </div>
        </div>

        <div className="panel p-5">
          <h2 className="mb-4 text-lg">Needs review</h2>
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-white/5 rounded-lg border border-white/5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-yellow-500/20 rounded-full flex items-center justify-center text-yellow-500">
                  <ArrowUpRight className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-white font-bold">Withdrawals</p>
                  <p className="text-xs text-slate-400">{stats.pendingWithdrawals} pending requests</p>
                </div>
              </div>
              <Link to="/admin/withdrawals" className="btn btn-secondary px-3 py-1.5 text-xs">Review</Link>
            </div>

            <div className="flex items-center justify-between p-4 bg-white/5 rounded-lg border border-white/5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-emerald-500/20 rounded-full flex items-center justify-center text-emerald-500">
                  <ArrowDownLeft className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-white font-bold">Deposits</p>
                  <p className="text-xs text-slate-400">{stats.pendingDeposits} pending requests</p>
                </div>
              </div>
              <Link to="/admin/deposits" className="btn btn-secondary px-3 py-1.5 text-xs">Review</Link>
            </div>

            <div className="flex items-center justify-between p-4 bg-white/5 rounded-lg border border-white/5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-purple-500/20 rounded-full flex items-center justify-center text-purple-500">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-white font-bold">KYC Verification</p>
                  <p className="text-xs text-slate-400">{stats.pendingKyc} pending requests</p>
                </div>
              </div>
              <Link to="/admin/kyc" className="btn btn-secondary px-3 py-1.5 text-xs">Review</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
