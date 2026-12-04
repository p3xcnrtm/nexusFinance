import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Copy, CheckCircle, AlertCircle, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/ui';
import { formatQuote, useLivePrices } from '../../lib/prices';

export default function Deposit() {
  const [selectedAsset, setSelectedAsset] = useState('BTC');
  const [amount, setAmount] = useState('');
  const [copied, setCopied] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const navigate = useNavigate();

  const ethereumAddress = '0x6581F5e97D86Dd34d03F4283599b23912db5650d';

  const walletAddresses: Record<string, string> = {
    BTC: 'bc1qxjqtesuemp9tnz878h6504rsceel4nep50cjfr',
    ETH: ethereumAddress,
    SOL: 'DD2qENQ1GmgX7nfWeegS7cCESgYVe2WU7usmDwbsYSZh',
    USDT_ERC20: ethereumAddress,
    USDT_TRC20: 'TD6LvKfWT4pV9YoLdx3oZjFuXHRDYTi8WH',
  };

  const assetLabels: Record<string, string> = {
    BTC: 'BTC',
    ETH: 'ETH',
    SOL: 'SOL',
    USDT_ERC20: 'USDT ERC20',
    USDT_TRC20: 'USDT TRC20',
  };

  const networks: Record<string, string> = {
    BTC: 'Bitcoin',
    ETH: 'Ethereum',
    SOL: 'Solana',
    USDT_ERC20: 'Ethereum',
    USDT_TRC20: 'Tron',
  };

  const [paymentDetails, setPaymentDetails] = useState<any>(null);
  const { bySymbol } = useLivePrices();

  const priceSymbolFor = (asset: string) => (asset.startsWith('USDT') ? 'USDT' : asset);

  const getCryptoPrice = (asset: string) => {
    const symbol = priceSymbolFor(asset);
    if (symbol === 'USDT') return 1;
    const price = bySymbol[symbol]?.price;
    return price && price > 0 ? price : null;
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDeposit = async () => {
    setError('');
    setSuccess('');

    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      setError('Please enter a valid amount.');
      return;
    }

    setIsLoading(true);
    try {
      const asset = assetLabels[selectedAsset] || selectedAsset;
      const price = getCryptoPrice(selectedAsset);
      if (!price) {
        throw new Error('The live price could not be loaded, so the crypto amount was not calculated.');
      }
      const cryptoAmount = (Number(amount) / price).toFixed(8);

      const res = await fetch('/api/user/deposit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ amount: Number(amount), asset })
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Deposit request failed');
      }

      setSuccess(`Deposit request submitted successfully! Transaction ID: ${data.txId}`);
      setPaymentDetails({
        type: 'crypto',
        address: walletAddresses[selectedAsset] || walletAddresses['BTC'],
        amount: cryptoAmount,
        currency: assetLabels[selectedAsset] || selectedAsset,
        network: networks[selectedAsset] || ''
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Deposit request failed');
    } finally {
      setIsLoading(false);
    }
  };

  const priceSymbol = priceSymbolFor(selectedAsset);
  const selectedQuote = bySymbol[priceSymbol];
  const usdAmount = Number(amount);
  const priceNote = !selectedQuote || selectedQuote.price <= 0
    ? 'Waiting for the live price…'
    : `1 ${priceSymbol} = $${formatQuote(selectedQuote.price)}${Number.isFinite(usdAmount) && usdAmount > 0 ? ` · ${(usdAmount / selectedQuote.price).toFixed(8)} ${priceSymbol}` : ''}`;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Fund your account" description="Cryptocurrency is the funding method. Choose a coin and network, enter the amount, and review the instructions. The request stays pending until it is confirmed." />

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-lg flex items-center gap-3 text-red-400">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {success && (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-lg flex items-center gap-3 text-emerald-400">
          <CheckCircle className="w-5 h-5 shrink-0" />
          <p>{success}</p>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-8">
        {/* Deposit Form */}
        <motion.div 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="bg-nexus-navy/50 backdrop-blur-md border border-white/5 p-4 sm:p-8 rounded-xl space-y-6"
        >
          <h3 className="text-xl font-bold text-white mb-4">Cryptocurrency</h3>

          <div className="space-y-4">
              <div>
                <label className="block text-xs uppercase tracking-wider text-blue-300 mb-2">Select Asset</label>
                <select 
                  value={selectedAsset}
                  onChange={(e) => setSelectedAsset(e.target.value)}
                  className="w-full bg-nexus-dark border border-white/10 rounded-lg p-3 text-white focus:border-nexus-gold outline-none transition-colors"
                >
                  <option value="BTC">Bitcoin (BTC)</option>
                  <option value="ETH">Ethereum (ETH)</option>
                  <option value="USDT_ERC20">Tether (USDT - Ethereum ERC20)</option>
                  <option value="USDT_TRC20">Tether (USDT - Tron TRC20)</option>
                  <option value="SOL">Solana (SOL)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider text-blue-300 mb-2">Amount (USD)</label>
                <input 
                  type="number" 
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full bg-nexus-dark border border-white/10 rounded-lg p-3 text-white focus:border-nexus-gold outline-none transition-colors"
                  placeholder="Enter amount"
                />
                {!selectedAsset.startsWith('USDT') && (
                  <p className="mt-2 text-sm text-nexus-blue">{priceNote}</p>
                )}
              </div>

              <div className="p-4 bg-nexus-blue/10 border border-nexus-blue/20 rounded-lg flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-nexus-blue shrink-0 mt-0.5" />
                <p className="text-sm text-blue-200">
                  {selectedAsset === 'ETH' || selectedAsset === 'USDT_ERC20'
                    ? 'ETH and USDT ERC20 use the Ethereum network and the same receiving address. Send only the asset you selected.'
                    : 'Send this asset on the network named below. Deposits are credited after 3 network confirmations.'}
                </p>
              </div>
          </div>
        </motion.div>

        {/* Payment Details */}
        <motion.div 
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="bg-nexus-navy/50 backdrop-blur-md border border-white/5 p-4 sm:p-8 rounded-xl flex flex-col justify-between"
        >
          {paymentDetails ? (
              <div className="space-y-6">
                <h3 className="text-xl font-bold text-white mb-6">Complete Your Payment</h3>
                
                <div className="p-4 bg-nexus-blue/10 border border-nexus-blue/20 rounded-lg">
                  <p className="text-sm text-blue-200 mb-1">Send exactly:</p>
                  <div className="flex items-center justify-between">
                    <p className="text-2xl font-bold text-white">{paymentDetails.amount} {paymentDetails.currency.toUpperCase()}</p>
                    <button onClick={() => handleCopy(paymentDetails.amount.toString())} className="text-nexus-gold hover:text-white">
                      <Copy className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {paymentDetails.network && (
                  <p className="text-sm text-blue-200">Network: {paymentDetails.network}</p>
                )}

                <div>
                  <label className="block text-xs uppercase tracking-wider text-blue-300 mb-2">To Address</label>
                  <div className="flex items-center bg-nexus-dark border border-white/10 rounded-lg p-3 pr-12 text-slate-300 font-mono text-sm break-all relative">
                    {paymentDetails.address}
                    <button 
                      onClick={() => handleCopy(paymentDetails.address)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-nexus-gold hover:text-white transition-colors"
                    >
                      {copied ? <CheckCircle className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                <div className="flex justify-center py-4">
                  <div className="bg-white p-4 rounded-xl">
                    <img 
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${paymentDetails.currency}:${paymentDetails.address}?amount=${paymentDetails.amount}`} 
                      alt="QR Code" 
                      className="w-32 h-32"
                    />
                  </div>
                </div>

                <button 
                  onClick={() => navigate('/dashboard/history')}
                  className="w-full py-4 bg-nexus-gold text-nexus-dark font-bold rounded-lg hover:bg-white transition-colors flex justify-center items-center gap-2"
                >
                  Transaction Complete <ArrowRight className="w-4 h-4" />
                </button>
              </div>
          ) : (
            <>
              <div className="text-center py-12">
                <div className="w-16 h-16 bg-nexus-blue/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <ArrowRight className="w-8 h-8 text-nexus-blue" />
                </div>
                <h3 className="text-xl font-bold text-white mb-2">Ready to Deposit</h3>
                <p className="text-slate-400">Enter the amount and choose the cryptocurrency to generate payment details.</p>
              </div>

              <div className="mt-8 pt-8 border-t border-white/10">
                <button 
                  onClick={handleDeposit}
                  disabled={isLoading || !amount}
                  className="w-full py-4 bg-nexus-gold text-nexus-dark font-bold rounded-lg hover:bg-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex justify-center items-center gap-2"
                >
                  {isLoading ? 'Processing...' : 'Generate Payment Details'} <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </motion.div>
      </div>
    </div>
  );
}
