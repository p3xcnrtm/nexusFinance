import { useEffect, useRef, useState } from 'react';

type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
};

type Trade = {
  price: number;
  time: number;
};

const MARKETS = [
  { symbol: 'BTC', label: 'Bitcoin', pair: 'BTC/USD' },
  { symbol: 'ETH', label: 'Ethereum', pair: 'ETH/USD' },
  { symbol: 'SOL', label: 'Solana', pair: 'SOL/USD' },
  { symbol: 'XAU', label: 'XAU/USD', pair: 'XAU/USD' },
  { symbol: 'GBP', label: 'GBP/USD', pair: 'GBP/USD' },
  { symbol: 'JPY', label: 'JPY/USD', pair: 'JPY/USD' },
];

const RANGES = [
  { label: '1m', granularity: 60 },
  { label: '15m', granularity: 900 },
  { label: '1h', granularity: 3600 },
  { label: '1d', granularity: 86400 },
];

function money(price: number) {
  const digits = price >= 100 ? 2 : price >= 1 ? 4 : 6;
  return price.toLocaleString(undefined, {
    minimumFractionDigits: Math.min(2, digits),
    maximumFractionDigits: digits,
  });
}

function applyTrade(candles: Candle[], trade: Trade | null, granularity: number) {
  if (!trade || candles.length === 0) return candles;
  const bucket = Math.floor(trade.time / granularity) * granularity;
  const next = candles.slice();
  const last = next[next.length - 1];
  if (bucket < last.time) return candles;
  if (bucket === last.time) {
    next[next.length - 1] = {
      ...last,
      close: trade.price,
      high: Math.max(last.high, trade.price),
      low: Math.min(last.low, trade.price),
    };
    return next;
  }
  next.push({ time: bucket, open: trade.price, high: trade.price, low: trade.price, close: trade.price });
  return next.slice(-96);
}

function clock(time: number, granularity: number) {
  const date = new Date(time * 1000);
  if (granularity >= 86400) return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function CandleChart({ candles, granularity }: { candles: Candle[]; granularity: number }) {
  const width = 860;
  const height = 380;
  const pad = { left: 12, right: 96, top: 16, bottom: 28 };
  const plotWidth = width - pad.left - pad.right;
  const plotHeight = height - pad.top - pad.bottom;
  const max = Math.max(...candles.map((candle) => candle.high));
  const min = Math.min(...candles.map((candle) => candle.low));
  const span = max - min || 1;
  const y = (price: number) => pad.top + ((max - price) / span) * plotHeight;
  const slot = plotWidth / candles.length;
  const bodyWidth = Math.max(3, slot * 0.62);
  const last = candles[candles.length - 1];
  const guides = [0, 0.25, 0.5, 0.75, 1];
  const stamps = [0, Math.floor(candles.length / 2), candles.length - 1];

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-72 w-full sm:h-[28rem]" role="img" aria-label="Live candlestick chart">
      {guides.map((step) => {
        const price = max - span * step;
        const line = y(price);
        return (
          <g key={step}>
            <line x1={pad.left} x2={width - pad.right} y1={line} y2={line} stroke="#e1e5eb" />
            <text x={width - pad.right + 8} y={line + 4} fill="#5c6b7c" fontSize="12">
              {money(price)}
            </text>
          </g>
        );
      })}
      <line x1={pad.left} x2={width - pad.right} y1={y(last.close)} y2={y(last.close)} stroke="#101c30" strokeDasharray="4 4" />
      <rect x={width - pad.right + 4} y={y(last.close) - 9} width={88} height={18} fill="#101c30" />
      <text x={width - pad.right + 8} y={y(last.close) + 4} fill="#ffffff" fontSize="11">
        {money(last.close)}
      </text>
      {candles.map((candle, index) => {
        const center = pad.left + index * slot + slot / 2;
        const rising = candle.close >= candle.open;
        const color = rising ? '#2f6b45' : '#9a4036';
        const top = y(Math.max(candle.open, candle.close));
        const bottom = y(Math.min(candle.open, candle.close));
        return (
          <g key={candle.time}>
            <line x1={center} x2={center} y1={y(candle.high)} y2={y(candle.low)} stroke={color} strokeWidth="1.4" />
            <rect x={center - bodyWidth / 2} y={top} width={bodyWidth} height={Math.max(1.5, bottom - top)} fill={color} />
          </g>
        );
      })}
      {stamps.map((index) => (
        <text key={index} x={pad.left + index * slot} y={height - 8} fill="#5c6b7c" fontSize="11">
          {clock(candles[index].time, granularity)}
        </text>
      ))}
    </svg>
  );
}

export default function MarketChart() {
  const [symbol, setSymbol] = useState('BTC');
  const [granularity, setGranularity] = useState(60);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [error, setError] = useState('');
  const [tradeAt, setTradeAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const tradeRef = useRef<Trade | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    tradeRef.current = null;
    setCandles([]);
    setTradeAt(null);

    const load = async () => {
      try {
        const res = await fetch(`/api/public/candles?symbol=${symbol}&granularity=${granularity}`, { cache: 'no-store' });
        if (!res.ok) throw new Error('unavailable');
        const data = await res.json();
        if (cancelled || !Array.isArray(data.candles)) return;
        setCandles(applyTrade(data.candles, tradeRef.current, granularity));
        setError('');
      } catch {
        if (!cancelled) setError('The live chart could not be loaded.');
      }
    };

    load();
    const timer = window.setInterval(load, 20000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [symbol, granularity]);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetch(`/api/public/ticker?symbol=${symbol}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const price = Number(data.price);
        const time = Math.floor(new Date(data.time).getTime() / 1000);
        if (cancelled || data.symbol !== symbol || !Number.isFinite(price) || !Number.isFinite(time)) return;
        tradeRef.current = { price, time };
        setTradeAt(Date.now());
        setCandles((current) => applyTrade(current, tradeRef.current, granularity));
      } catch {
        // Keep the last printed trade on screen.
      }
    };

    load();
    const timer = window.setInterval(load, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [symbol, granularity]);

  const market = MARKETS.find((item) => item.symbol === symbol) ?? MARKETS[0];
  const last = candles[candles.length - 1];
  const first = candles[0];
  const change = last && first ? ((last.close - first.open) / first.open) * 100 : 0;
  const age = tradeAt ? Math.max(0, Math.round((now - tradeAt) / 1000)) : null;

  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
        <div>
          <h2 className="text-lg">Market</h2>
          <p className="mt-1 text-xs text-slate-500">
            {last
              ? `${market.pair} $${money(last.close)} ${change >= 0 ? '+' : ''}${change.toFixed(2)}% on this window. ${age === null ? 'Waiting for the latest trade.' : `Live, last trade ${age}s ago.`} This chart does not place orders.`
              : 'Loading the latest trades. This chart does not place orders or change your balance.'}
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto">
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0" role="group" aria-label="Market">
            {MARKETS.map((market) => {
              const selected = symbol === market.symbol;
              return (
                <button
                  key={market.symbol}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setSymbol(market.symbol)}
                  className={`shrink-0 ${selected ? 'btn btn-primary px-3 py-2' : 'btn btn-secondary px-3 py-2'}`}
                >
                  {market.label}
                </button>
              );
            })}
          </div>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:overflow-visible sm:px-0" role="group" aria-label="Candle size">
            {RANGES.map((range) => {
              const selected = granularity === range.granularity;
              return (
                <button
                  key={range.granularity}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setGranularity(range.granularity)}
                  className={`shrink-0 ${selected ? 'btn btn-primary px-3 py-2' : 'btn btn-secondary px-3 py-2'}`}
                >
                  {range.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      {error && candles.length === 0 ? (
        <p className="px-4 pb-6 text-sm text-slate-500">{error}</p>
      ) : candles.length > 0 ? (
        <CandleChart candles={candles} granularity={granularity} />
      ) : (
        <p className="px-4 pb-6 text-sm text-slate-500">Loading the live chart…</p>
      )}
    </section>
  );
}
