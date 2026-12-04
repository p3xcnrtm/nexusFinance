import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Search, Ban, DollarSign, CheckCircle, Trash2, TrendingUp } from 'lucide-react';

export default function UserManagement() {
  const [users, setUsers] = useState<any[]>([]);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editBalance, setEditBalance] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState<any>(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [profitUser, setProfitUser] = useState<any>(null);
  const [editProfit, setEditProfit] = useState('');
  const [profitError, setProfitError] = useState('');
  const [savingProfit, setSavingProfit] = useState(false);

  useEffect(() => {
    fetchUsers(true);
    const timer = window.setInterval(() => fetchUsers(false), 5000);
    return () => window.clearInterval(timer);
  }, []);

  const fetchUsers = async (showLoading: boolean) => {
    if (showLoading) setIsLoading(true);
    try {
      const res = await fetch('/api/admin/users', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setUsers(data);
      } else {
        const errData = await res.json();
        setError(errData.error || 'Failed to fetch users');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleEditBalance = (user: any) => {
    setSelectedUser(user);
    setEditBalance(user.balance.toString());
    setIsModalOpen(true);
  };

  const openProfit = (user: any) => {
    setProfitError('');
    setProfitUser(user);
    setEditProfit(Number(user.profit || 0).toFixed(2));
  };

  const saveProfit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!profitUser || savingProfit) return;
    const next = Number(editProfit);
    if (!Number.isFinite(next)) {
      setProfitError('Enter the profit amount.');
      return;
    }
    setSavingProfit(true);
    setProfitError('');
    try {
      const res = await fetch(`/api/admin/users/${profitUser.id}/profit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profit: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setProfitError(data.error || 'The profit could not be saved.');
        return;
      }
      setUsers((current) => current.map((user) => (
        user.id === profitUser.id ? { ...user, profit: data.profit, balance: data.balance } : user
      )));
      setProfitUser(null);
    } catch {
      setProfitError('The profit could not be saved.');
    } finally {
      setSavingProfit(false);
    }
  };

  const saveBalance = async () => {
    try {
      const diff = Number(editBalance) - selectedUser.balance;
      const res = await fetch(`/api/admin/users/${selectedUser.id}/balance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: Math.abs(diff), action: diff >= 0 ? 'add' : 'subtract' })
      });

      if (res.ok) {
        const updatedUsers = users.map(u => 
          u.id === selectedUser.id ? { ...u, balance: Number(editBalance) } : u
        );
        setUsers(updatedUsers);
        setIsModalOpen(false);
      } else {
        const errData = await res.json();
        alert(errData.error || 'Failed to update balance');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const toggleStatus = async (id: number, currentStatus: string) => {
    const newStatus = currentStatus === 'Active' ? 'Suspended' : 'Active';
    try {
      const res = await fetch(`/api/admin/users/${id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });

      if (res.ok) {
        const updatedUsers = users.map(u => 
          u.id === id ? { ...u, status: newStatus } : u
        );
        setUsers(updatedUsers);
      } else {
        const errData = await res.json();
        alert(errData.error || 'Failed to update status');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      const res = await fetch(`/api/admin/users/${pendingDelete.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeleteError(data.error || 'The account could not be deleted.');
        return;
      }
      setUsers((current) => current.filter((user) => user.id !== pendingDelete.id));
      if (selectedUser?.id === pendingDelete.id) setIsModalOpen(false);
      setPendingDelete(null);
    } catch {
      setDeleteError('The account could not be deleted.');
    } finally {
      setDeleting(false);
    }
  };

  const visibleUsers = users.filter((user) => {
    const haystack = `${user.fullName} ${user.email} ${user.country || ''}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl text-white sm:text-3xl">Clients</h1>
          <p className="mt-1 text-sm text-slate-400">Search, adjust balances and realized profit, suspend accounts, or remove a client.</p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name or email"
            aria-label="Search clients"
            className="field pl-9"
          />
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400">
          {error}
        </div>
      )}

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-nexus-navy/50 backdrop-blur-md border border-white/5 rounded-xl overflow-hidden"
      >
        <table className="data-table w-full text-left border-collapse">
          <thead>
            <tr className="bg-nexus-dark/50 text-slate-400 text-xs uppercase tracking-wider border-b border-white/10">
              <th className="px-6 py-4 font-medium">User</th>
              <th className="px-6 py-4 font-medium">Email</th>
              <th className="px-6 py-4 font-medium">Balance</th>
              <th className="px-6 py-4 font-medium">Profit</th>
              <th className="px-6 py-4 font-medium">Role</th>
              <th className="px-6 py-4 font-medium">Account Status</th>
              <th className="px-6 py-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="text-sm divide-y divide-white/5">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="px-6 py-8 text-center text-slate-400">Loading users...</td>
              </tr>
            ) : visibleUsers.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-8 text-center text-slate-400">No clients match this search.</td>
              </tr>
            ) : visibleUsers.map((user) => (
              <tr key={user.id} className="hover:bg-white/5 transition-colors group">
                <td className="px-6 py-4 font-medium text-white" data-label="User">{user.fullName}</td>
                <td className="px-6 py-4 text-slate-400" data-label="Email">{user.email}</td>
                <td className="px-6 py-4 font-mono text-emerald-400 font-bold" data-label="Balance">${user.balance?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0.00'}</td>
                <td className="px-6 py-4 font-mono text-white" data-label="Profit">${Number(user.profit || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td className="px-6 py-4" data-label="Role">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                    user.role === 'admin' ? 'bg-red-500/10 text-red-400' : 'bg-blue-500/10 text-blue-400'
                  }`}>
                    {user.role}
                  </span>
                </td>
                <td className="px-6 py-4" data-label="Status">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                    user.status !== 'Suspended' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'
                  }`}>
                    {user.status || 'Active'}
                  </span>
                </td>
                <td className="px-6 py-4 text-right" data-label="Actions">
                  <div className="flex justify-end gap-2">
                    <button 
                      onClick={() => handleEditBalance(user)}
                      className="p-1.5 bg-emerald-500/10 text-emerald-400 rounded hover:bg-emerald-500/20 transition-colors" 
                      title="Edit Balance"
                    >
                      <DollarSign className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openProfit(user)}
                      className="p-1.5 bg-amber-500/10 text-amber-300 rounded hover:bg-amber-500/20 transition-colors"
                      title={`Edit profit for ${user.fullName}`}
                    >
                      <TrendingUp className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => toggleStatus(user.id, user.status || 'Active')}
                      className={`p-1.5 rounded transition-colors ${
                        user.status !== 'Suspended' ? 'bg-red-500/10 text-red-400 hover:bg-red-500/20' : 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                      }`} 
                      title={user.status !== 'Suspended' ? 'Suspend' : 'Activate'}
                    >
                      {user.status !== 'Suspended' ? <Ban className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
                    </button>
                    {user.role !== 'admin' && (
                      <button
                        type="button"
                        onClick={() => { setDeleteError(''); setPendingDelete(user); }}
                        className="p-1.5 bg-red-500/10 text-red-400 rounded hover:bg-red-500/20 transition-colors"
                        title={`Delete ${user.fullName}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </motion.div>

      {/* Edit Balance Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-nexus-navy border border-white/10 rounded-xl p-6 w-full max-w-md"
          >
            <h3 className="text-xl font-bold text-white mb-4">Adjust User Balance</h3>
            <p className="text-sm text-slate-400 mb-6">Modifying balance for <span className="text-white font-bold">{selectedUser?.fullName}</span></p>
            
            <div className="mb-6">
              <label className="block text-xs uppercase tracking-wider text-slate-500 mb-2">New Balance (USD)</label>
              <input 
                type="number" 
                value={editBalance}
                onChange={(e) => setEditBalance(e.target.value)}
                className="w-full bg-nexus-dark border border-white/10 rounded-lg p-3 text-white focus:border-emerald-500 outline-none"
              />
            </div>

            <div className="flex justify-end gap-3">
              <button 
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 bg-white/5 text-slate-300 rounded-lg hover:bg-white/10 transition-colors"
              >
                Cancel
              </button>
              <button 
                onClick={saveBalance}
                className="px-4 py-2 bg-emerald-600 text-white font-bold rounded-lg hover:bg-emerald-700 transition-colors"
              >
                Save Changes
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {profitUser && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={saveProfit}
            className="bg-nexus-navy border border-white/10 rounded-xl p-6 w-full max-w-md"
            role="dialog"
            aria-labelledby="edit-profit-title"
          >
            <h3 id="edit-profit-title" className="text-xl font-bold text-white">Adjust profit</h3>
            <p className="mt-3 text-sm text-slate-300">
              Set the realized profit for <span className="text-white font-bold">{profitUser.fullName}</span>. The difference is added to or taken from available capital and recorded in their history.
            </p>
            <label className="mt-6 block text-xs uppercase tracking-wider text-slate-500" htmlFor="profit-amount">Realized profit (USD)</label>
            <input
              id="profit-amount"
              type="number"
              step="0.01"
              inputMode="decimal"
              value={editProfit}
              onChange={(event) => setEditProfit(event.target.value)}
              className="mt-2 w-full bg-nexus-dark border border-white/10 rounded-lg p-3 text-white focus:border-emerald-500 outline-none"
              autoFocus
            />
            {profitError && <p className="mt-3 text-sm text-red-400" role="alert">{profitError}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setProfitUser(null)}
                disabled={savingProfit}
                className="px-4 py-2 bg-white/5 text-slate-300 rounded-lg hover:bg-white/10 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProfit}
                className="px-4 py-2 bg-emerald-600 text-white font-bold rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50"
              >
                {savingProfit ? 'Saving…' : 'Save profit'}
              </button>
            </div>
          </form>
        </div>
      )}

      {pendingDelete && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-nexus-navy border border-white/10 rounded-xl p-6 w-full max-w-md" role="dialog" aria-labelledby="delete-account-title">
            <h3 id="delete-account-title" className="text-xl font-bold text-white">Delete this account?</h3>
            <p className="mt-3 text-sm text-slate-300">
              {pendingDelete.fullName} ({pendingDelete.email}) will be removed, along with the balance, transactions, investments, and support messages. This cannot be undone.
            </p>
            {deleteError && <p className="mt-3 text-sm text-red-400" role="alert">{deleteError}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                disabled={deleting}
                className="px-4 py-2 bg-white/5 text-slate-300 rounded-lg hover:bg-white/10 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={deleting}
                className="px-4 py-2 bg-red-600 text-white font-bold rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {deleting ? 'Deleting…' : 'Delete account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
