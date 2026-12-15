import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, AlertCircle, CheckCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Alert, PageHeader, money } from '../../components/ui';

const withdrawalCharge = (raw: number) => {
  const grossCents = Math.round(raw * 100);
  if (!Number.isFinite(grossCents) || grossCents <= 0) return null;
  const feeCents = Math.round(grossCents * 10 / 100);
  return { gross: grossCents / 100, fee: feeCents / 100, net: (grossCents - feeCents) / 100 };
};

export default function Withdraw() {
  const [amount, setAmount] = useState('');
  const [address, setAddress] = useState('');
  const [selectedAsset, setSelectedAsset] = useState('BTC');
  const [balance, setBalance] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const fetchBalance = async () => {
      try {
        const res = await fetch('/api/user/dashboard');
        if (res.ok) {
          const data = await res.json();
          setBalance(data.balance);
        }
      } catch (error) {
        console.error('Failed to fetch balance:', error);
      }
    };
    fetchBalance();
  }, []);

  const handleWithdraw = async () => {
    setError('');
    setSuccess('');

    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      setError('Please enter a valid amount.');
      return;
    }

    if (!address) {
      setError('Please enter a valid wallet address.');
      return;
    }

    if (Number(amount) > balance) {
      setError('Insufficient balance.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch('/api/user/withdraw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: Number(amount), asset: selectedAsset, address })
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Withdrawal request failed');
      }

      setSuccess(data.noticeSent
        ? `Withdrawal request ${data.txId} is pending. A 10% fee of $${money(data.fee)} is kept, and $${money(data.payout)} is the amount to be sent. A notice has been sent to your email.`
        : `Withdrawal request ${data.txId} is pending. A 10% fee of $${money(data.fee)} is kept, and $${money(data.payout)} is the amount to be sent. The notice email could not be sent.`);
      setAmount('');
      setAddress('');
      setBalance(prev => prev - Number(amount));
      setTimeout(() => {
        navigate('/dashboard/history');
      }, 3000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Request a withdrawal" description="Requests are reviewed before funds leave the account. The address cannot be corrected after approval." />

      {error && <Alert tone="error"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</Alert>}
      {success && <Alert tone="success"><CheckCircle className="mt-0.5 h-4 w-4 shrink-0" />{success}</Alert>}

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-nexus-navy/50 backdrop-blur-md border border-white/5 p-4 sm:p-8 rounded-xl space-y-6"
      >
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-xl font-bold text-white">Withdrawal Details</h3>
          <div className="text-right">
            <p className="text-xs text-slate-400 uppercase tracking-wider">Available Balance</p>
            <p className="num text-lg text-nexus-gold">${money(balance)}</p>
          </div>
        </div>

        <div>
          <label className="block text-xs uppercase tracking-wider text-blue-300 mb-2">Select Asset</label>
          <select 
            value={selectedAsset}
            onChange={(e) => setSelectedAsset(e.target.value)}
            className="w-full bg-nexus-dark border border-white/10 rounded-lg p-3 text-white focus:border-nexus-gold outline-none transition-colors"
          >
            <option value="BTC">Bitcoin (BTC)</option>
            <option value="ETH">Ethereum (ETH)</option>
            <option value="USDT">Tether (USDT - TRC20)</option>
            <option value="SOL">Solana (SOL)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs uppercase tracking-wider text-blue-300 mb-2">Withdrawal Amount (USD)</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">$</span>
            <input 
              type="number" 
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full bg-nexus-dark border border-white/10 rounded-lg pl-8 p-3 text-white focus:border-nexus-gold outline-none transition-colors"
              placeholder="0.00"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs uppercase tracking-wider text-blue-300 mb-2">Wallet Address</label>
          <input 
            type="text" 
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full bg-nexus-dark border border-white/10 rounded-lg p-3 text-white focus:border-nexus-gold outline-none transition-colors font-mono text-sm"
            placeholder={`Enter your ${selectedAsset} address`}
          />
        </div>

        <div className="p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-lg flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-yellow-500 shrink-0 mt-0.5" />
          <div className="space-y-3 text-sm text-yellow-200">
            <p><strong>Withdrawal notice.</strong> All withdrawal requests are processed exclusively after the trading session has officially ended.</p>
            <p><strong>Withdrawal fee.</strong> A 10% fee is taken from the requested amount. The remainder is what is sent after the request is approved.</p>
            {(() => {
              const charge = withdrawalCharge(Number(amount));
              if (!charge) return null;
              return <p>This request holds ${money(charge.gross)}. The fee is ${money(charge.fee)}. The amount to be sent is ${money(charge.net)}.</p>;
            })()}
            <p>Ensure the wallet address is correct. A sent transaction cannot be reversed.</p>
          </div>
        </div>

        <button 
          onClick={handleWithdraw}
          disabled={isLoading}
          className="btn btn-primary w-full"
        >
          {isLoading ? 'Processing...' : 'Request Withdrawal'} <ArrowUpRight className="w-4 h-4" />
        </button>
      </motion.div>
    </div>
  );
}
