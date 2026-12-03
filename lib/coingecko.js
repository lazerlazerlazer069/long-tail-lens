'use strict';
/**
 * CoinGecko data layer.
 *
 * The Analyst API key is read ONLY from the COINGECKO_API_KEY environment
 * variable and is injected server-side (local Node server or Vercel
 * serverless function). It is never sent to the browser.
 *
 * When no key is configured — or the upstream request fails — the layer
 * returns clearly-labelled demo data so the dashboard (and its screenshots /
 * demo video) still works end to end.
 */

const BASE = 'https://pro-api.coingecko.com/api/v3';
const CACHE_TTL_MS = 60_000;
const cache = new Map();

const ENDPOINTS = {
  markets:
    '/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc' +
    '&per_page=50&page=1&sparkline=true&price_change_percentage=24h,7d',
  trending: '/search/trending',
  global: '/global',
  'sol-chart': '/coins/solana/market_chart?vs_currency=usd&days=30&interval=daily',
  categories: '/coins/categories?order=market_cap_desc',
};

async function fetchLive(path) {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return null;
  const res = await fetch(BASE + path, {
    headers: { 'x-cg-pro-api-key': key, accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`CoinGecko ${res.status}`);
  return res.json();
}

/** Returns { source: 'live' | 'demo', data } for a named endpoint. */
async function getData(name) {
  const path = ENDPOINTS[name];
  if (!path) throw new Error(`Unknown endpoint: ${name}`);

  const hit = cache.get(name);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  let value;
  try {
    const live = await fetchLive(path);
    value = live
      ? { source: 'live', data: live }
      : { source: 'demo', data: demoData(name) };
  } catch {
    value = { source: 'demo', data: demoData(name) };
  }
  cache.set(name, { at: Date.now(), value });
  return value;
}

/* ------------------------------------------------------------------ */
/* Demo data — deterministic, realistic shape, labelled as demo in UI  */
/* ------------------------------------------------------------------ */

// [id, symbol, name, price, marketCap, volume24h, change24h, change7d]
const DEMO_COINS = [
  ['solana', 'sol', 'Solana', 214.62, 1.16e11, 4.82e9, 3.84, 9.21],
  ['jupiter-exchange-solana', 'jup', 'Jupiter', 0.812, 2.61e9, 1.94e8, 5.12, 12.44],
  ['bonk', 'bonk', 'Bonk', 0.0000312, 2.38e9, 3.41e8, -2.87, 6.03],
  ['pyth-network', 'pyth', 'Pyth Network', 0.286, 1.62e9, 9.6e7, 1.94, -3.18],
  ['raydium', 'ray', 'Raydium', 2.94, 1.18e9, 1.12e8, 7.63, 18.92],
  ['dogwifcoin', 'wif', 'dogwifhat', 1.12, 1.11e9, 2.05e8, -4.21, -9.64],
  ['jito-governance-token', 'jto', 'Jito', 2.41, 8.9e8, 6.4e7, 2.36, 4.87],
  ['helium', 'hnt', 'Helium', 4.86, 8.4e8, 2.8e7, 0.92, 2.15],
  ['orca', 'orca', 'Orca', 3.18, 5.6e8, 3.1e7, 6.48, 11.26],
  ['drift-protocol', 'drift', 'Drift', 0.642, 4.7e8, 4.9e7, 9.84, 22.31],
  ['kamino', 'kmno', 'Kamino', 0.118, 4.1e8, 3.6e7, 4.02, 8.74],
  ['magic-eden', 'me', 'Magic Eden', 3.92, 3.8e8, 5.2e7, -1.63, 3.42],
  ['helium-mobile', 'mobile', 'Helium Mobile', 0.000912, 3.1e8, 8.4e6, 1.21, -2.06],
  ['tensor', 'tnsr', 'Tensor', 0.286, 2.4e8, 1.9e7, 11.47, 26.18],
  ['sanctum-2', 'cloud', 'Sanctum', 0.214, 1.9e8, 1.4e7, 3.28, 5.91],
  ['zbcn', 'zbcn', 'Zebec Network', 0.00412, 1.7e8, 2.6e7, -3.94, -7.52],
  ['parcl', 'prcl', 'Parcl', 0.142, 1.3e8, 9.8e6, 8.16, 14.63],
  ['marginfi', 'mrgn', 'marginfi', 0.096, 9.6e7, 6.2e6, 2.74, 1.38],
  ['solayer', 'layer', 'Solayer', 0.512, 8.8e7, 1.7e7, 13.92, 31.47],
  ['grass', 'grass', 'Grass', 1.84, 7.9e7, 2.3e7, -5.68, -11.24],
  ['debridge', 'dbr', 'deBridge', 0.0312, 6.4e7, 8.9e6, 4.57, 9.83],
  ['step-finance', 'step', 'Step Finance', 0.0486, 5.1e7, 3.4e6, 1.86, -1.92],
  ['saber', 'sbr', 'Saber', 0.0124, 3.8e7, 1.8e6, -0.74, 2.64],
  ['cope', 'cope', 'Cope', 0.286, 2.9e7, 9.6e5, 6.21, 10.47],
  ['samoyedcoin', 'samo', 'Samoyedcoin', 0.00486, 2.2e7, 1.5e6, -2.14, -4.38],
];

// Small deterministic PRNG so demo sparklines/charts are stable between runs.
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function sparkline(seed, endPrice, drift7d) {
  const rnd = seeded(seed);
  const points = [];
  let v = endPrice / (1 + drift7d / 100);
  for (let i = 0; i < 42; i++) {
    v *= 1 + (rnd() - 0.48) * 0.018 + drift7d / 100 / 42;
    points.push(v);
  }
  points.push(endPrice);
  return points;
}

function demoData(name) {
  switch (name) {
    case 'markets':
      return DEMO_COINS.map(([id, symbol, coinName, price, mcap, vol, c24, c7], i) => ({
        id,
        symbol,
        name: coinName,
        image: '',
        current_price: price,
        market_cap: mcap,
        market_cap_rank: i + 1,
        total_volume: vol,
        price_change_percentage_24h_in_currency: c24,
        price_change_percentage_7d_in_currency: c7,
        sparkline_in_7d: { price: sparkline(1000 + i * 77, price, c7) },
        last_updated: new Date().toISOString(),
      }));
    case 'trending':
      return {
        coins: DEMO_COINS.slice(9, 16).map(([id, symbol, coinName], i) => ({
          item: {
            id,
            symbol: symbol.toUpperCase(),
            name: coinName,
            market_cap_rank: 40 + i * 13,
            data: { price_change_percentage_24h: { usd: DEMO_COINS[9 + i][6] } },
          },
        })),
      };
    case 'global':
      return {
        data: {
          total_market_cap: { usd: 3.42e12 },
          total_volume: { usd: 1.86e11 },
          market_cap_percentage: { btc: 54.8, eth: 12.6 },
          market_cap_change_percentage_24h_usd: 2.14,
          active_cryptocurrencies: 17482,
        },
      };
    case 'sol-chart': {
      const rnd = seeded(4242);
      const prices = [];
      let v = 186;
      const now = Date.now();
      for (let d = 30; d >= 0; d--) {
        v *= 1 + (rnd() - 0.44) * 0.035;
        prices.push([now - d * 86400000, Math.round(v * 100) / 100]);
      }
      const scale = DEMO_COINS[0][3] / prices[prices.length - 1][1];
      prices.forEach((p) => { p[1] = Math.round(p[1] * scale * 100) / 100; });
      return { prices };
    }
    case 'categories':
      return [
        { id: 'solana-ecosystem', name: 'Solana Ecosystem', market_cap: 1.38e11, volume_24h: 6.9e9, market_cap_change_24h: 3.42 },
        { id: 'decentralized-finance-defi', name: 'DeFi', market_cap: 1.24e11, volume_24h: 9.8e9, market_cap_change_24h: 1.86 },
        { id: 'meme-token', name: 'Meme', market_cap: 8.6e10, volume_24h: 7.4e9, market_cap_change_24h: -1.24 },
        { id: 'artificial-intelligence', name: 'AI', market_cap: 4.9e10, volume_24h: 3.2e9, market_cap_change_24h: 4.68 },
        { id: 'depin', name: 'DePIN', market_cap: 3.1e10, volume_24h: 1.6e9, market_cap_change_24h: 2.03 },
        { id: 'gaming', name: 'Gaming', market_cap: 2.4e10, volume_24h: 1.1e9, market_cap_change_24h: 0.74 },
      ];
    default:
      return {};
  }
}

module.exports = { getData, ENDPOINTS };
