import { Router } from 'express';
import db from '../db.ts';

const router = Router();

const MARKET = [
  { id: 'bitcoin', paprika: 'btc-bitcoin', symbol: 'BTC', name: 'Bitcoin' },
  { id: 'ethereum', paprika: 'eth-ethereum', symbol: 'ETH', name: 'Ethereum' },
  { id: 'solana', paprika: 'sol-solana', symbol: 'SOL', name: 'Solana' },
];

let priceCache: { at: number; quotes: { symbol: string; name: string; price: number; change: number }[] } | null = null;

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

router.get('/prices', async (_req, res) => {
  if (priceCache && Date.now() - priceCache.at < 10000) {
    return res.json(priceCache.quotes);
  }

  try {
    let quotes;
    try {
      quotes = await loadCoinGecko();
    } catch (error) {
      console.error('CoinGecko price feed failed:', error instanceof Error ? error.message : error);
      quotes = await loadCoinPaprika();
    }
    priceCache = { at: Date.now(), quotes };
    res.set('Cache-Control', 'no-store');
    res.json(quotes);
  } catch (error) {
    console.error('Live price feed failed:', error instanceof Error ? error.message : error);
    if (priceCache) return res.json(priceCache.quotes);
    res.status(502).json({ error: 'Live prices are unavailable' });
  }
});

const CANDLE_PRODUCTS: Record<string, string> = {
  BTC: 'BTC-USD',
  ETH: 'ETH-USD',
  SOL: 'SOL-USD',
};
const CANDLE_GRANULARITY = new Set([60, 900, 3600, 86400]);
const candleCache = new Map<string, { at: number; candles: { time: number; open: number; high: number; low: number; close: number; volume: number }[] }>();

router.get('/candles', async (req, res) => {
  const symbol = String(req.query.symbol || 'BTC').toUpperCase();
  const granularity = Number(req.query.granularity) || 3600;
  const product = CANDLE_PRODUCTS[symbol];
  if (!product || !CANDLE_GRANULARITY.has(granularity)) {
    return res.status(400).json({ error: 'Unknown market' });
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
  if (!product) return res.status(400).json({ error: 'Unknown market' });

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
router.post('/contact', (req, res) => {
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
