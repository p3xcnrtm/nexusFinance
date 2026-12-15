import React, { useEffect, useState } from 'react';
import { ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import { Empty, PageHeader, money, statusBadge } from '../../components/ui';

export default function History() {
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Pagination and Filtering state
  const [currentPage, setCurrentPage] = useState(1);
  const [filterType, setFilterType] = useState('All Transactions');
  const [query, setQuery] = useState('');
  const itemsPerPage = 10;

  useEffect(() => {
    const fetchTransactions = async () => {
      try {
        const res = await fetch('/api/user/transactions');
        if (res.ok) {
          const data = await res.json();
          setTransactions(data);
        }
      } catch (error) {
        console.error('Failed to fetch transactions:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchTransactions();
  }, []);

  if (loading) {
    return <div className="text-sm text-slate-400">Synchronizing your financial activity...</div>;
  }

  // Filter transactions
  const filteredTransactions = transactions.filter(tx => {
    const matchesType = filterType === 'All Transactions'
      || (filterType === 'Deposits' && tx.type === 'deposit')
      || (filterType === 'Withdrawals' && tx.type === 'withdrawal')
      || (filterType === 'Investments' && tx.type === 'investment')
      || (filterType === 'Profits' && tx.type === 'profit');
    const haystack = `${tx.id} ${tx.type} ${tx.asset || ''} ${tx.status || ''}`.toLowerCase();
    return matchesType && haystack.includes(query.trim().toLowerCase());
  });

  // Pagination logic
  const totalPages = Math.ceil(filteredTransactions.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const currentTransactions = filteredTransactions.slice(startIndex, startIndex + itemsPerPage);

  const handlePrevPage = () => {
    if (currentPage > 1) setCurrentPage(prev => prev - 1);
  };

  const handleNextPage = () => {
    if (currentPage < totalPages) setCurrentPage(prev => prev + 1);
  };

  const handleFilterChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setFilterType(e.target.value);
    setCurrentPage(1); // Reset to first page on filter change
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Your financial activity"
        description="Funding, withdrawals, investments, and recorded results on this investment account."
        actions={
          <>
            <label className="sr-only" htmlFor="tx-search">Search transactions</label>
            <input id="tx-search" className="field w-full sm:w-56" value={query} onChange={(e) => { setQuery(e.target.value); setCurrentPage(1); }} placeholder="Search reference or asset" />
            <select value={filterType} onChange={handleFilterChange} className="field w-full sm:w-auto" aria-label="Filter by type">
              <option>All Transactions</option>
              <option>Deposits</option>
              <option>Withdrawals</option>
              <option>Investments</option>
              <option>Profits</option>
            </select>
          </>
        }
      />

      <div className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Type</th>
                <th>Date</th>
                <th>Asset</th>
                <th>Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {currentTransactions.length > 0 ? (
                currentTransactions.map((tx: any) => (
                  <tr key={tx.id}>
                    <td className="num text-slate-400" data-label="Reference">{tx.id}</td>
                    <td data-label="Type">
                      <span className="flex items-center justify-end gap-2 capitalize text-white md:justify-start">
                        {tx.type === 'deposit' || (tx.type === 'profit' && Number(tx.amount) >= 0) ? <ArrowDownLeft className="h-4 w-4 text-emerald-400" /> : <ArrowUpRight className="h-4 w-4" />}
                        {tx.type}
                      </span>
                    </td>
                    <td className="text-slate-400" data-label="Date">{new Date(tx.createdAt).toLocaleDateString()}</td>
                    <td className="text-slate-300" data-label="Asset">{tx.asset || 'USD'}</td>
                    <td className="num text-white" data-label="Amount">
                      {tx.type === 'deposit' || (tx.type === 'profit' && Number(tx.amount) >= 0) ? '+' : '−'}${money(Math.abs(Number(tx.amount) || 0))}
                      {tx.type === 'withdrawal' && Number(tx.fee) > 0 && <span className="mt-1 block text-xs font-normal text-slate-400">10% fee ${money(tx.fee)} · sent ${money(Math.max(0, Number(tx.amount) - Number(tx.fee)))}</span>}
                    </td>
                    <td data-label="Status"><span className={statusBadge(tx.status)}>{tx.status}</span></td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6}><Empty>Your recent financial activity will appear here when available.</Empty></td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        
        {/* Pagination */}
        {filteredTransactions.length > 0 && (
          <div className="px-6 py-4 border-t border-white/5 flex items-center justify-between">
            <p className="text-xs text-slate-500">
              Showing {startIndex + 1} to {Math.min(startIndex + itemsPerPage, filteredTransactions.length)} of {filteredTransactions.length} entries
            </p>
            <div className="flex gap-2">
              <button onClick={handlePrevPage} disabled={currentPage === 1} className="btn btn-secondary px-3 py-1 text-xs">Previous</button>
              <button onClick={handleNextPage} disabled={currentPage === totalPages || totalPages === 0} className="btn btn-secondary px-3 py-1 text-xs">Next</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
