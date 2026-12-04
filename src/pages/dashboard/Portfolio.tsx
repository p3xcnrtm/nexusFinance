import { useState, useEffect } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend, type TooltipProps } from 'recharts';
import { motion } from 'motion/react';
import { ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatChange, formatQuote, useLivePrices } from '../../lib/prices';

const COLORS = ['#101C30', '#C5A66A', '#263A50', '#E8D7B0'];

const formatAllocation: TooltipProps<number, string>['formatter'] = (value) => {
  const raw = Array.isArray(value) ? value[0] : value;
  const amount = Number(raw);
  return Number.isFinite(amount) ? `$${amount.toLocaleString()}` : '—';
};

export default function Portfolio() {
  const [portfolioData, setPortfolioData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { quotes, bySymbol } = useLivePrices();

  useEffect(() => {
    fetchPortfolio();
  }, []);

  const fetchPortfolio = async () => {
    try {
      const res = await fetch('/api/user/portfolio');
      if (res.ok) setPortfolioData(await res.json());
    } catch (error) {
      console.error('Failed to fetch portfolio', error);
    } finally {
      setIsLoading(false);
    }
  };

  const symbolFor = (name: string) => {
    const known: Record<string, string> = { Bitcoin: 'BTC', Ethereum: 'ETH', Tether: 'USDT', Solana: 'SOL' };
    return known[name] || name.slice(0, 4).toUpperCase();
  };

  const liveAssets = (portfolioData?.assetAllocation || []).map((item: any) => {
    const symbol = symbolFor(item.name);
    const liveData = symbol === 'USDT' ? { price: 1, change: 0 } : bySymbol[symbol];
    const value = Number(item.value) || 0;
    const balance = liveData ? value / liveData.price : null;
    return {
      name: item.name,
      symbol,
      balance: balance === null ? '—' : balance.toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 4 }),
      value: `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      change: liveData ? formatChange(liveData.change) : '—',
    };
  });

  if (isLoading) {
    return <div className="py-12 text-center text-sm text-slate-400">Retrieving investment information...</div>;
  }

  const { totalValue = 0, activePlans = [], assetAllocation = [] } = portfolioData || {};

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold text-white mb-6">Your portfolio at a glance</h1>

      {totalValue > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          {(quotes.length ? quotes.filter((quote) => ['BTC', 'ETH', 'SOL'].includes(quote.symbol)) : []).map((quote) => (
            <div key={quote.symbol} className="bg-white border border-[#e1e5eb] rounded-xl p-4">
              <p className="text-xs uppercase tracking-wider text-[#5c6b7c]">{quote.name}</p>
              <p className="mt-1 text-2xl font-bold text-[#101c30]">{quote.price ? `$${formatQuote(quote.price)}` : '—'}</p>
              <p className={`text-sm ${quote.change > 0 ? 'text-emerald-400' : quote.change < 0 ? 'text-red-400' : 'text-[#5c6b7c]'}`}>
                {quote.price ? formatChange(quote.change) : 'Live price loading'}
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-8">
        {/* Portfolio Distribution */}
        <motion.div 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="bg-nexus-navy/50 backdrop-blur-md border border-white/5 p-6 rounded-xl"
        >
          <h3 className="text-xl font-bold text-white mb-6">Asset Allocation</h3>
          <div className="h-80 w-full">
            {assetAllocation.length > 0 && totalValue > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={assetAllocation}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    fill="#8884d8"
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {assetAllocation.map((_entry: { name?: string }, index: number) => (
                      <Cell key={`${_entry.name ?? 'allocation'}-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e1e5eb', borderRadius: '8px' }}
                    itemStyle={{ color: '#101c30' }}
                    formatter={formatAllocation}
                  />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-400">
                No active investments to display allocation.
              </div>
            )}
          </div>
        </motion.div>

        {/* Investment Stats */}
        <motion.div 
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="space-y-6"
        >
          <div className="bg-nexus-navy/50 backdrop-blur-md border border-white/5 p-6 rounded-xl">
            <h3 className="text-xl font-bold text-white mb-4">Total Value</h3>
            <p className="text-4xl font-bold text-white mb-2">${totalValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
            <p className="text-sm text-slate-400">Sum of capital currently allocated to active plans.</p>
          </div>

          <div className="bg-nexus-navy/50 backdrop-blur-md border border-white/5 p-6 rounded-xl">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-bold text-white">Active Plans</h3>
              <Link to="/dashboard/plans" className="text-sm text-nexus-gold hover:underline">View All Plans</Link>
            </div>
            <div className="space-y-4">
              {activePlans.length > 0 ? (
                activePlans.map((plan: any) => {
                  const daysLeft = Math.ceil((new Date(plan.expiresAt).getTime() - new Date().getTime()) / (1000 * 3600 * 24));
                  const estimatedProfit = plan.amount * (plan.roi / 100);
                  return (
                    <div key={plan.id} className="flex justify-between items-center p-4 bg-white/5 rounded-lg border border-white/5">
                      <div>
                        <p className="text-white font-bold">{plan.planName}</p>
                        <p className="text-xs text-slate-400">Ends in {daysLeft > 0 ? daysLeft : 0} days</p>
                      </div>
                      <div className="text-right">
                        <p className="text-emerald-400 font-bold">+{plan.roi}%</p>
                        <p className="text-xs text-slate-400">${estimatedProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Est. Profit</p>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="text-center py-4 text-slate-400">
                  You have no active investment plans.
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </div>

      {/* Detailed Asset List */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="bg-nexus-navy/50 backdrop-blur-md border border-white/5 p-6 rounded-xl"
      >
        <h3 className="text-xl font-bold text-white mb-6">Your Assets</h3>
        <div className="overflow-x-auto">
          <table className="data-table w-full text-left border-collapse">
            <thead>
              <tr className="text-slate-400 text-xs uppercase tracking-wider border-b border-white/10">
                <th className="pb-3 font-medium">Asset</th>
                <th className="pb-3 font-medium">Balance</th>
                <th className="pb-3 font-medium">Value (USD)</th>
                <th className="pb-3 font-medium">24h Change</th>
                <th className="pb-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {liveAssets.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">No active investments yet.</td>
                </tr>
              )}
              {liveAssets.map((asset, i) => (
                <tr key={i} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                  <td className="py-4" data-label="Asset">
                    <div className="flex items-center justify-end gap-3 md:justify-start">
                      <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center font-bold text-xs text-white">
                        {asset.symbol[0]}
                      </div>
                      <div>
                        <p className="text-white font-bold">{asset.name}</p>
                        <p className="text-xs text-slate-400">{asset.symbol}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-4 text-slate-300 font-mono" data-label="Balance">{asset.balance}</td>
                  <td className="py-4 text-white font-bold" data-label="Value">{asset.value}</td>
                  <td className={`py-4 font-bold ${asset.change.startsWith('+') ? 'text-emerald-400' : asset.change.startsWith('-') ? 'text-red-400' : 'text-slate-400'}`} data-label="24h">{asset.change}</td>
                  <td className="py-4 text-right" data-label="Action">
                    <div className="flex justify-end gap-2">
                      <Link to="/dashboard/deposit" className="p-2 bg-nexus-blue/20 text-nexus-blue rounded-lg hover:bg-nexus-blue/30 transition-colors" title="Deposit">
                        <ArrowDownLeft className="w-4 h-4" />
                      </Link>
                      <Link to="/dashboard/withdraw" className="p-2 bg-red-500/20 text-red-400 rounded-lg hover:bg-red-500/30 transition-colors" title="Withdraw">
                        <ArrowUpRight className="w-4 h-4" />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </motion.div>
    </div>
  );
}
