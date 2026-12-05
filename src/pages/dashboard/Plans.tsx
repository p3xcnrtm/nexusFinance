import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, ShieldCheck, TrendingUp, Wallet, AlertCircle, CheckCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Alert, PageHeader } from '../../components/ui';

type Term = { days: number; roi: number };
type Opportunity = {
  name: string;
  min: number;
  max: number | null;
  above: boolean;
  custom: boolean;
  days: number | null;
  roi: number | null;
};

const dollars = (value: number) => `$${value.toLocaleString('en-US')}`;

const amountLabel = (plan: Opportunity) =>
  plan.above || plan.max == null ? `Above ${dollars(plan.min)}` : `${dollars(plan.min)} – ${dollars(plan.max)}`;

const amountProblem = (plan: Opportunity, value: number) => {
  if (!Number.isFinite(value)) return 'Enter an amount.';
  if (plan.above || plan.max == null) {
    if (value <= plan.min) return `Enter an amount above ${dollars(plan.min)}.`;
    return '';
  }
  if (value < plan.min || value > plan.max) {
    return `Enter an amount from ${dollars(plan.min)} to ${dollars(plan.max)}.`;
  }
  return '';
};

export default function Plans() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState('');
  const [selectedPlan, setSelectedPlan] = useState<Opportunity | null>(null);
  const [selectedTerm, setSelectedTerm] = useState<Term | null>(null);
  const [amount, setAmount] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch('/api/user/opportunities', { cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'The opportunities could not be loaded.');
        if (cancelled) return;
        setOpportunities(data.opportunities || []);
        setTerms(data.terms || []);
      } catch (err: any) {
        if (!cancelled) setListError(err.message);
      } finally {
        if (!cancelled) setLoadingList(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const openPlan = (plan: Opportunity) => {
    const term = plan.custom ? terms[0] : terms.find((item) => item.days === plan.days) || null;
    setSelectedPlan(plan);
    setSelectedTerm(term);
    setAmount(plan.above ? '' : String(plan.min));
    setError('');
    setSuccess('');
  };

  const handleConfirmInvestment = async () => {
    if (!selectedPlan || !selectedTerm) return;
    setError('');
    setSuccess('');

    const problem = amountProblem(selectedPlan, Number(amount));
    if (problem) {
      setError(problem);
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch('/api/user/invest', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          planName: selectedPlan.name,
          amount: Number(amount),
          roi: selectedTerm.roi,
          duration: selectedTerm.days
        })
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Investment failed');
      }

      setSuccess('Investment successful! Your plan is now active.');
      setTimeout(() => {
        navigate('/dashboard/portfolio');
      }, 2000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Investment opportunities"
        description="Named opportunities run from $300 to $1,000,000. Custom is only for an amount above $1,000,000, with one of the terms below. The rate and term shown are what the request records. Returns are not guaranteed."
      />

      {selectedPlan && (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-nexus-navy/80 backdrop-blur-md border border-nexus-gold p-4 sm:p-8 rounded-2xl max-w-2xl mx-auto"
        >
          <div className="flex justify-between items-start mb-6">
            <div>
              <h3 className="text-2xl font-bold text-white mb-2">Confirm investment</h3>
              <p className="text-slate-300">You are opening <span className="font-bold text-white">{selectedPlan.name}</span>.</p>
            </div>
            <button type="button" onClick={() => setSelectedPlan(null)} className="btn btn-secondary" aria-label="Close">Close</button>
          </div>

          {error && (
            <div className="p-4 mb-6 bg-red-500/10 border border-red-500/20 rounded-lg flex items-center gap-3 text-red-400">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <p>{error}</p>
            </div>
          )}

          {success && (
            <div className="p-4 mb-6 bg-emerald-500/10 border border-emerald-500/20 rounded-lg flex items-center gap-3 text-emerald-400">
              <CheckCircle className="w-5 h-5 shrink-0" />
              <p>{success}</p>
            </div>
          )}

          <div className="space-y-6">
            <div>
              <label className="field-label" htmlFor="investment-amount">Amount (USD)</label>
              <input 
                id="investment-amount"
                type="number" 
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                min={selectedPlan.above ? undefined : selectedPlan.min}
                max={selectedPlan.above ? undefined : selectedPlan.max ?? undefined}
                step="0.01"
                placeholder={selectedPlan.above ? `Above ${dollars(selectedPlan.min)}` : undefined}
                className="field text-xl font-bold"
              />
              <p className="text-xs text-slate-400 mt-2">{amountLabel(selectedPlan)}</p>
            </div>

            {selectedPlan.custom ? (
              <div>
                <label className="field-label" htmlFor="custom-term">Term</label>
                <select
                  id="custom-term"
                  className="field"
                  value={selectedTerm?.days || ''}
                  onChange={(event) => setSelectedTerm(terms.find((term) => term.days === Number(event.target.value)) || null)}
                >
                  {terms.map((term) => (
                    <option key={term.days} value={term.days}>{term.days} days · {term.roi}% recorded rate</option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="bg-white/5 rounded-lg p-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-slate-400">Recorded rate</span>
                <span className="text-white font-bold">{selectedTerm ? `${selectedTerm.roi}%` : '—'}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-400">Duration</span>
                <span className="text-white">{selectedTerm ? `${selectedTerm.days} days` : '—'}</span>
              </div>
              <div className="flex justify-between text-sm pt-2 border-t border-white/10">
                <span className="text-slate-400">Capital plus the stated rate</span>
                <span className="text-white font-bold">
                  {selectedTerm && Number.isFinite(Number(amount))
                    ? `$${(Number(amount) * (1 + selectedTerm.roi / 100)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                    : '—'}
                </span>
              </div>
              <p className="text-xs text-slate-400">This applies the recorded rate to the amount. It is not a guarantee.</p>
            </div>

            <button 
              onClick={handleConfirmInvestment}
              disabled={isLoading}
              className="w-full py-4 bg-nexus-gold text-nexus-dark font-bold rounded-lg hover:bg-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex justify-center items-center gap-2"
            >
              {isLoading ? 'Processing...' : 'Confirm & Invest'} <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
      )}

      {listError && <Alert tone="error">{listError}</Alert>}

      <div className="panel overflow-hidden">
        <table className="data-table w-full text-left">
          <thead>
            <tr>
              <th>Opportunity</th>
              <th>Amount</th>
              <th>Term</th>
              <th>Recorded rate</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {loadingList ? (
              <tr><td colSpan={5} className="px-4 py-8 text-sm text-slate-400">Loading opportunities...</td></tr>
            ) : opportunities.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-sm text-slate-400">No opportunities are available.</td></tr>
            ) : opportunities.map((plan) => (
              <tr key={plan.name}>
                <td className="font-medium text-white" data-label="Opportunity">{plan.name}</td>
                <td data-label="Amount">{amountLabel(plan)}</td>
                <td data-label="Term">{plan.custom ? '30, 90, or 180 days' : `${plan.days} days`}</td>
                <td data-label="Recorded rate">{plan.custom ? 'Chosen with the term' : `${plan.roi}%`}</td>
                <td data-label="Action">
                  <button type="button" className="btn btn-primary" onClick={() => openPlan(plan)}>
                    {plan.custom ? 'Choose amount' : 'Invest'} <ArrowRight className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Why Choose Us Section */}
      <div className="grid md:grid-cols-3 gap-8 mt-16">
        <div className="bg-nexus-navy/30 p-6 rounded-xl border border-white/5">
          <div className="w-12 h-12 bg-nexus-gold/10 rounded-lg flex items-center justify-center text-nexus-gold mb-4">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-white mb-2">Secure Custody</h3>
          <p className="text-sm text-slate-400">
            Assets are held in segregated, multi-signature cold wallets with institutional-grade security protocols.
          </p>
        </div>
        <div className="bg-nexus-navy/30 p-6 rounded-xl border border-white/5">
          <div className="w-12 h-12 bg-nexus-gold/10 rounded-lg flex items-center justify-center text-nexus-gold mb-4">
            <TrendingUp className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-white mb-2">Proven Performance</h3>
          <p className="text-sm text-slate-400">
            Our strategies have consistently outperformed the market benchmark, delivering superior risk-adjusted returns.
          </p>
        </div>
        <div className="bg-nexus-navy/30 p-6 rounded-xl border border-white/5">
          <div className="w-12 h-12 bg-nexus-gold/10 rounded-lg flex items-center justify-center text-nexus-gold mb-4">
            <Wallet className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-white mb-2">Flexible Liquidity</h3>
          <p className="text-sm text-slate-400">
            While plans have fixed terms, we offer emergency liquidity options for qualifying accounts.
          </p>
        </div>
      </div>
    </div>
  );
}
