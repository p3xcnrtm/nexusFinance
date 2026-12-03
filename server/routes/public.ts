import { Router } from 'express';
import db from '../db.ts';
import { sendEmail } from '../utils/email.ts';

const router = Router();

const MARKET = [
  { id: 'bitcoin', paprika: 'btc-bitcoin', symbol: 'BTC', name: 'Bitcoin' },
  { id: 'ethereum', paprika: 'eth-ethereum', symbol: 'ETH', name: 'Ethereum' },
  { id: 'solana', paprika: 'sol-solana', symbol: 'SOL', name: 'Solana' },
];

type SpotQuote = { symbol: string; name: string; price: number; change: number };

let priceCache: { at: number; quotes: SpotQuote[] } | null = null;
let fxCache: { at: number; quotes: SpotQuote[] } | null = null;

async function loadCoinGecko() {
  const ids = MARKET.map((coin) => coin.id).join(',');
  const response = await fetch(
    `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`,
    { headers: { accept: 'application/json' } }
  );
  if (!response.ok) throw new Error(`CoinGecko returned ${response.status}`);
  const data = await response.json() as Record<string, { usd?: number; usd_24h_change?: number }>;
  return MARKET.map((coin) => {
    const quote = data[coin.id];
    const price = Number(quote?.usd);
    const change = Number(quote?.usd_24h_change);
    if (!Number.isFinite(price) || price <= 0) throw new Error(`Missing ${coin.symbol} price`);
    return { symbol: coin.symbol, name: coin.name, price, change: Number.isFinite(change) ? change : 0 };
  });
}

async function loadCoinPaprika() {
  const quotes = await Promise.all(MARKET.map(async (coin) => {
    const response = await fetch(`https://api.coinpaprika.com/v1/tickers/${coin.paprika}`, {
      headers: { accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`CoinPaprika returned ${response.status}`);
    const data = await response.json() as { quotes?: { USD?: { price?: number; percent_change_24h?: number } } };
    const price = Number(data.quotes?.USD?.price);
    const change = Number(data.quotes?.USD?.percent_change_24h);
    if (!Number.isFinite(price) || price <= 0) throw new Error(`Missing ${coin.symbol} price`);
    return { symbol: coin.symbol, name: coin.name, price, change: Number.isFinite(change) ? change : 0 };
  }));
  return quotes;
}

async function loadFxSpots() {
  const spots = await Promise.all(Object.entries(FX_PAIRS).map(async ([symbol, pair]) => {
    try {
      const response = await fetch(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(pair.yahoo)}?interval=1d&range=5d`,
        { headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0' } }
      );
      if (!response.ok) throw new Error(`FX spot returned ${response.status}`);
      const payload = await response.json() as {
        chart?: { result?: Array<{ meta?: { regularMarketPrice?: number; chartPreviousClose?: number; previousClose?: number } }> | null };
      };
      const meta = payload.chart?.result?.[0]?.meta;
      const raw = Number(meta?.regularMarketPrice);
      const previousRaw = Number(meta?.chartPreviousClose ?? meta?.previousClose);
      if (!Number.isFinite(raw) || raw <= 0) throw new Error(`Missing ${symbol} spot`);
      const price = quotePrice(raw, pair.invert);
      const previous = Number.isFinite(previousRaw) && previousRaw > 0 ? quotePrice(previousRaw, pair.invert) : 0;
      const change = previous > 0 ? ((price - previous) / previous) * 100 : 0;
      return { symbol, name: pair.name, price, change };
    } catch (error) {
      console.error(`FX spot ${symbol} failed:`, error instanceof Error ? error.message : error);
      return null;
    }
  }));
  return spots.filter((spot): spot is SpotQuote => spot !== null);
}

router.get('/prices', async (_req, res) => {
  const cryptoFresh = priceCache && Date.now() - priceCache.at < 10000;
  const fxFresh = fxCache && Date.now() - fxCache.at < 20000;

  try {
    if (!cryptoFresh) {
      let quotes;
      try {
        quotes = await loadCoinGecko();
      } catch (error) {
        console.error('CoinGecko price feed failed:', error instanceof Error ? error.message : error);
        quotes = await loadCoinPaprika();
      }
      priceCache = { at: Date.now(), quotes };
    }
    if (!fxFresh) {
      fxCache = { at: Date.now(), quotes: await loadFxSpots() };
    }
    res.set('Cache-Control', 'no-store');
    res.json([...(priceCache?.quotes || []), ...(fxCache?.quotes || [])]);
  } catch (error) {
    console.error('Live price feed failed:', error instanceof Error ? error.message : error);
    const quotes = [...(priceCache?.quotes || []), ...(fxCache?.quotes || [])];
    if (quotes.length) return res.json(quotes);
    res.status(502).json({ error: 'Live prices are unavailable' });
  }
});

const CANDLE_PRODUCTS: Record<string, string> = {
  BTC: 'BTC-USD',
  ETH: 'ETH-USD',
  SOL: 'SOL-USD',
};

const FX_PAIRS: Record<string, { yahoo: string; invert: boolean; name: string }> = {
  XAU: { yahoo: 'GC=F', invert: false, name: 'XAU/USD' },
  GBP: { yahoo: 'GBPUSD=X', invert: false, name: 'GBP/USD' },
  JPY: { yahoo: 'JPY=X', invert: true, name: 'JPY/USD' },
};

const FX_WINDOWS: Record<number, { interval: string; range: string }> = {
  60: { interval: '1m', range: '1d' },
  900: { interval: '15m', range: '5d' },
  3600: { interval: '1h', range: '1mo' },
  86400: { interval: '1d', range: '6mo' },
};

type FxCandle = { time: number; open: number; high: number; low: number; close: number; volume: number };

function quotePrice(price: number, invert: boolean) {
  return invert ? 1 / price : price;
}

async function loadFxChart(symbol: string, granularity: number) {
  const pair = FX_PAIRS[symbol];
  const window = FX_WINDOWS[granularity];
  const response = await fetch(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(pair.yahoo)}?interval=${window.interval}&range=${window.range}`,
    { headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0' } }
  );
  if (!response.ok) throw new Error(`FX feed returned ${response.status}`);
  const payload = await response.json() as {
    chart?: {
      result?: Array<{
        timestamp?: number[];
        meta?: { regularMarketPrice?: number; regularMarketTime?: number };
        indicators?: { quote?: Array<{ open?: Array<number | null>; high?: Array<number | null>; low?: Array<number | null>; close?: Array<number | null> }> };
      }> | null;
    };
  };
  const result = payload.chart?.result?.[0];
  const quote = result?.indicators?.quote?.[0];
  if (!result?.timestamp || !quote) throw new Error(`Missing ${symbol} candles`);
  const candles: FxCandle[] = [];
  for (let i = 0; i < result.timestamp.length; i += 1) {
    const open = quote.open?.[i];
    const high = quote.high?.[i];
    const low = quote.low?.[i];
    const close = quote.close?.[i];
    if (open == null || high == null || low == null || close == null) continue;
    if (![open, high, low, close].every((value) => Number.isFinite(value) && value > 0)) continue;
    candles.push(pair.invert
      ? { time: result.timestamp[i], open: 1 / open, high: 1 / Math.min(low, high), low: 1 / Math.max(low, high), close: 1 / close, volume: 0 }
      : { time: result.timestamp[i], open, high, low, close, volume: 0 });
  }
  const printed = candles.slice(-96);
  const spot = Number(result.meta?.regularMarketPrice);
  const spotTime = Number(result.meta?.regularMarketTime);
  return {
    candles: printed,
    price: Number.isFinite(spot) && spot > 0 ? quotePrice(spot, pair.invert) : printed.at(-1)?.close,
    time: Number.isFinite(spotTime) && spotTime > 0 ? new Date(spotTime * 1000).toISOString() : null,
  };
}
const CANDLE_GRANULARITY = new Set([60, 900, 3600, 86400]);
const candleCache = new Map<string, { at: number; candles: { time: number; open: number; high: number; low: number; close: number; volume: number }[] }>();

router.get('/candles', async (req, res) => {
  const symbol = String(req.query.symbol || 'BTC').toUpperCase();
  const granularity = Number(req.query.granularity) || 3600;
  const product = CANDLE_PRODUCTS[symbol];
  const fx = FX_PAIRS[symbol];
  if ((!product && !fx) || !CANDLE_GRANULARITY.has(granularity)) {
    return res.status(400).json({ error: 'Unknown market' });
  }

  if (fx) {
    const key = `${symbol}:${granularity}`;
    const cached = candleCache.get(key);
    if (cached && Date.now() - cached.at < 20000) {
      res.set('Cache-Control', 'no-store');
      return res.json({ symbol, granularity, candles: cached.candles });
    }
    try {
      const chart = await loadFxChart(symbol, granularity);
      if (!chart.candles.length) throw new Error(`Missing ${symbol} candles`);
      candleCache.set(key, { at: Date.now(), candles: chart.candles });
      res.set('Cache-Control', 'no-store');
      return res.json({ symbol, granularity, candles: chart.candles });
    } catch (error) {
      console.error('FX candle feed failed:', error instanceof Error ? error.message : error);
      if (cached) {
        res.set('Cache-Control', 'no-store');
        return res.json({ symbol, granularity, candles: cached.candles });
      }
      return res.status(502).json({ error: 'Live candles are unavailable' });
    }
  }

  const key = `${symbol}:${granularity}`;
  const cached = candleCache.get(key);
  if (cached && Date.now() - cached.at < 15000) {
    res.set('Cache-Control', 'no-store');
    return res.json({ symbol, granularity, candles: cached.candles });
  }

  try {
    const response = await fetch(`https://api.exchange.coinbase.com/products/${product}/candles?granularity=${granularity}`, {
      headers: { accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`Candle feed returned ${response.status}`);
    const rows = await response.json() as number[][];
    const candles = rows
      .filter((row) => row.length >= 5)
      .map(([time, low, high, open, close, volume]) => ({ time, open, high, low, close, volume: volume || 0 }))
      .sort((a, b) => a.time - b.time)
      .slice(-96);
    candleCache.set(key, { at: Date.now(), candles });
    res.set('Cache-Control', 'no-store');
    res.json({ symbol, granularity, candles });
  } catch (error) {
    console.error('Live candle feed failed:', error instanceof Error ? error.message : error);
    if (cached) {
      res.set('Cache-Control', 'no-store');
      return res.json({ symbol, granularity, candles: cached.candles });
    }
    res.status(502).json({ error: 'Live candles are unavailable' });
  }
});

const tickerCache = new Map<string, { at: number; price: number; time: string; tradeId: number }>();

router.get('/ticker', async (req, res) => {
  const symbol = String(req.query.symbol || 'BTC').toUpperCase();
  const product = CANDLE_PRODUCTS[symbol];
  const fx = FX_PAIRS[symbol];
  if (!product && !fx) return res.status(400).json({ error: 'Unknown market' });

  if (fx) {
    const cached = tickerCache.get(symbol);
    if (cached && Date.now() - cached.at < 8000) {
      res.set('Cache-Control', 'no-store');
      return res.json({ symbol, price: cached.price, time: cached.time, tradeId: cached.tradeId });
    }
    try {
      const chart = await loadFxChart(symbol, 60);
      if (!chart.price || !chart.time) throw new Error(`Missing ${symbol} quote`);
      const quote = { at: Date.now(), price: chart.price, time: chart.time, tradeId: 0 };
      tickerCache.set(symbol, quote);
      res.set('Cache-Control', 'no-store');
      return res.json({ symbol, price: quote.price, time: quote.time, tradeId: quote.tradeId });
    } catch (error) {
      console.error('FX ticker failed:', error instanceof Error ? error.message : error);
      if (cached) {
        res.set('Cache-Control', 'no-store');
        return res.json({ symbol, price: cached.price, time: cached.time, tradeId: cached.tradeId });
      }
      return res.status(502).json({ error: 'Live price is unavailable' });
    }
  }

  const cached = tickerCache.get(symbol);
  if (cached && Date.now() - cached.at < 1000) {
    res.set('Cache-Control', 'no-store');
    return res.json({ symbol, price: cached.price, time: cached.time, tradeId: cached.tradeId });
  }

  try {
    const response = await fetch(`https://api.exchange.coinbase.com/products/${product}/ticker`, {
      headers: { accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`Ticker returned ${response.status}`);
    const data = await response.json() as { price?: string; time?: string; trade_id?: number };
    const price = Number(data.price);
    if (!Number.isFinite(price) || price <= 0 || !data.time) throw new Error(`Missing ${symbol} trade`);
    const quote = { at: Date.now(), price, time: data.time, tradeId: Number(data.trade_id) || 0 };
    tickerCache.set(symbol, quote);
    res.set('Cache-Control', 'no-store');
    res.json({ symbol, price: quote.price, time: quote.time, tradeId: quote.tradeId });
  } catch (error) {
    console.error('Live ticker failed:', error instanceof Error ? error.message : error);
    if (cached) {
      res.set('Cache-Control', 'no-store');
      return res.json({ symbol, price: cached.price, time: cached.time, tradeId: cached.tradeId });
    }
    res.status(502).json({ error: 'Live price is unavailable' });
  }
});

// Submit Enquiry
const escapeHtml = (value: unknown) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

router.post('/contact', async (req, res) => {
  const { firstName, lastName, email, interest, message } = req.body;

  if (!firstName || !lastName || !email || !interest || !message) {
    return res.status(400).json({ error: 'All fields are required' });
  }

  try {
    const stmt = db.prepare(`
      INSERT INTO enquiries (firstName, lastName, email, interest, message)
      VALUES (?, ?, ?, ?, ?)
    `);
    
    stmt.run(firstName, lastName, email, interest, message);
    const inbox = process.env.ENQUIRY_INBOX || 'info@NexusEdgeFinance.com';
    const delivered = await sendEmail(
      inbox,
      `Enquiry from ${firstName} ${lastName}`,
      `<p><strong>From:</strong> ${escapeHtml(firstName)} ${escapeHtml(lastName)} &lt;${escapeHtml(email)}&gt;</p>
       <p><strong>Interest:</strong> ${escapeHtml(interest)}</p>
       <p>${escapeHtml(message)}</p>`
    );
    if (!delivered) {
      console.error(`Enquiry from ${email} was saved, but the notification to ${inbox} was not sent.`);
    }

    res.status(201).json({ message: 'Enquiry submitted successfully' });
  } catch (error) {
    console.error('Contact error:', error);
    res.status(500).json({ error: 'Failed to submit enquiry' });
  }
});

// Subscribe to Newsletter
router.post('/newsletter', (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }

  try {
    const existing = db.prepare('SELECT * FROM newsletter_subscribers WHERE email = ?').get(email);
    if (existing) {
      return res.status(400).json({ error: 'Email is already subscribed' });
    }

    const stmt = db.prepare(`
      INSERT INTO newsletter_subscribers (email)
      VALUES (?)
    `);
    
    stmt.run(email);
    
    res.status(201).json({ message: 'Subscribed successfully' });
  } catch (error) {
    console.error('Newsletter error:', error);
    res.status(500).json({ error: 'Failed to subscribe' });
  }
});

export default router;
