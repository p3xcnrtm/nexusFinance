import { useEffect, useState } from 'react';

export type LiveQuote = {
  symbol: string;
  name: string;
  price: number;
  change: number;
};

export function formatQuote(price: number) {
  return price.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: price >= 1 ? 2 : 4,
  });
}

export function formatChange(change: number) {
  return `${change > 0 ? '+' : ''}${change.toFixed(2)}%`;
}

export function useLivePrices() {
  const [quotes, setQuotes] = useState<LiveQuote[]>([]);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetch('/api/public/prices');
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !Array.isArray(data)) return;
        setQuotes(data.filter((quote) => Number.isFinite(quote.price) && quote.price > 0));
        setUpdatedAt(Date.now());
      } catch (error) {
        console.error('Failed to load market prices', error);
      }
    };

    load();
    const timer = window.setInterval(load, 10000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const bySymbol = Object.fromEntries(quotes.map((quote) => [quote.symbol, quote]));
  return { quotes, bySymbol, updatedAt };
}
