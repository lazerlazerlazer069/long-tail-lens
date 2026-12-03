'use strict';
/* LongTail Lens frontend.
   Data comes from /api/<name> (server-side CoinGecko proxy — the API key
   never reaches the browser). Wallet balance is read from the public
   Solana JSON-RPC using only a public address. */

const $ = (sel) => document.querySelector(sel);
const state = { coins: [], solPrice: null, source: 'demo' };

const fmtUSD = (v, digits = 2) =>
  v == null || Number.isNaN(v)
    ? '—'
    : '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const fmtCompact = (v) =>
  v == null ? '—' : '$' + Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(v);
const fmtPct = (v) => (v == null ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`);
const pctClass = (v) => (v >= 0 ? 'up' : 'down');
const fmtPrice = (v) => (v >= 1 ? fmtUSD(v) : '$' + Number(v).toPrecision(3));

async function api(name) {
  const res = await fetch(`/api/${name}`);
  if (!res.ok) throw new Error(`API ${name}: ${res.status}`);
  return res.json(); // { source, data }
}

/**
 * Long-tail score (0–100): rewards tokens that are actively traded relative
 * to their size, with positive 7d momentum and enough absolute liquidity.
 *   turnover  = 24h volume / market cap        (capped, 45 pts)
 *   momentum  = 7d % change mapped to 0..1     (35 pts)
 *   liquidity = log10(24h volume) mapped       (20 pts)
 */
function longTailScore(coin) {
  const turnover = coin.market_cap ? coin.total_volume / coin.market_cap : 0;
  const turnoverPts = Math.min(turnover / 0.35, 1) * 45;
  const momentumPts = Math.max(0, Math.min((coin.price_change_percentage_7d_in_currency + 15) / 45, 1)) * 35;
  const liquidityPts = Math.max(0, Math.min((Math.log10(coin.total_volume || 1) - 5) / 4, 1)) * 20;
  return Math.round(turnoverPts + momentumPts + liquidityPts);
}

function renderBadge(source) {
  const badge = $('#source-badge');
  state.source = source;
  if (source === 'live') {
    badge.textContent = '● Live · CoinGecko Analyst API';
    badge.className = 'badge badge-live';
  } else {
    badge.textContent = '● Demo data · set COINGECKO_API_KEY for live';
    badge.className = 'badge badge-demo';
  }
}

function renderKpis(coins, global) {
  const sol = coins.find((c) => c.id === 'solana') || coins[0];
  state.solPrice = sol.current_price;
  const ecoMcap = coins.reduce((s, c) => s + (c.market_cap || 0), 0);
  const ecoVol = coins.reduce((s, c) => s + (c.total_volume || 0), 0);
  const g = global.data || {};
  const cards = [
    ['SOL price', fmtUSD(sol.current_price),
      `<span class="${pctClass(sol.price_change_percentage_24h_in_currency)}">${fmtPct(sol.price_change_percentage_24h_in_currency)} (24h)</span>`],
    ['Solana eco market cap', fmtCompact(ecoMcap), `${coins.length} tracked tokens`],
    ['Eco volume (24h)', fmtCompact(ecoVol), `turnover ${(100 * ecoVol / ecoMcap).toFixed(1)}%`],
    ['Global crypto mcap', fmtCompact(g.total_market_cap?.usd),
      `<span class="${pctClass(g.market_cap_change_percentage_24h_usd || 0)}">${fmtPct(g.market_cap_change_percentage_24h_usd)} (24h)</span>`],
    ['BTC dominance', g.market_cap_percentage ? g.market_cap_percentage.btc.toFixed(1) + '%' : '—',
      `${(g.active_cryptocurrencies || 0).toLocaleString()} active coins`],
  ];
  $('#kpis').innerHTML = cards
    .map(([label, value, sub]) =>
      `<div class="kpi"><div class="label">${label}</div><div class="value">${value}</div><div class="sub muted">${sub}</div></div>`)
    .join('');
}

function drawLineChart(canvas, points, color = '#14f195') {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.height;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const values = points.map((p) => p[1]);
  const min = Math.min(...values), max = Math.max(...values);
  const pad = (max - min) * 0.12 || 1;
  const x = (i) => 44 + (i / (points.length - 1)) * (w - 58);
  const y = (v) => 14 + (1 - (v - min + pad) / (max - min + 2 * pad)) * (h - 44);

  ctx.strokeStyle = 'rgba(152,162,199,.25)'; ctx.fillStyle = '#98a2c7';
  ctx.font = '11px system-ui'; ctx.lineWidth = 1;
  for (let i = 0; i <= 3; i++) {
    const v = min + ((max - min) * i) / 3, yy = y(v);
    ctx.beginPath(); ctx.moveTo(44, yy); ctx.lineTo(w - 14, yy); ctx.stroke();
    ctx.fillText('$' + Math.round(v), 4, yy + 4);
  }
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(20,241,149,.35)');
  grad.addColorStop(1, 'rgba(20,241,149,0)');
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(x(i), y(p[1])) : ctx.moveTo(x(i), y(p[1]))));
  ctx.strokeStyle = color; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.lineTo(x(points.length - 1), h - 30); ctx.lineTo(x(0), h - 30); ctx.closePath();
  ctx.fillStyle = grad; ctx.fill();

  const fmtDate = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  ctx.fillStyle = '#98a2c7';
  ctx.fillText(fmtDate(points[0][0]), 44, h - 10);
  const last = fmtDate(points[points.length - 1][0]);
  ctx.fillText(last, w - 14 - ctx.measureText(last).width, h - 10);
}

function drawMovers(canvas, coins) {
  const movers = [...coins]
    .sort((a, b) => Math.abs(b.price_change_percentage_24h_in_currency) - Math.abs(a.price_change_percentage_24h_in_currency))
    .slice(0, 8)
    .sort((a, b) => b.price_change_percentage_24h_in_currency - a.price_change_percentage_24h_in_currency);
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.height;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const max = Math.max(...movers.map((c) => Math.abs(c.price_change_percentage_24h_in_currency)), 1);
  const midX = 92 + (w - 170) / 2, scale = (w - 170) / 2 / max;
  const rowH = (h - 16) / movers.length;
  ctx.font = '12.5px system-ui';
  movers.forEach((c, i) => {
    const v = c.price_change_percentage_24h_in_currency;
    const yy = 8 + i * rowH;
    ctx.fillStyle = '#eef1ff';
    ctx.fillText(c.symbol.toUpperCase(), 4, yy + rowH / 2 + 4);
    ctx.fillStyle = v >= 0 ? '#14f195' : '#ff5c7a';
    const bw = Math.abs(v) * scale;
    ctx.fillRect(v >= 0 ? midX : midX - bw, yy + 3, bw, rowH - 8);
    ctx.fillStyle = '#98a2c7';
    ctx.fillText(fmtPct(v), v >= 0 ? midX + bw + 7 : midX - bw - 52, yy + rowH / 2 + 4);
  });
  ctx.strokeStyle = 'rgba(152,162,199,.4)';
  ctx.beginPath(); ctx.moveTo(midX, 4); ctx.lineTo(midX, h - 8); ctx.stroke();
}

function sparklineSVG(prices, up) {
  if (!prices || prices.length < 2) return '';
  const w = 96, h = 28;
  const min = Math.min(...prices), max = Math.max(...prices), range = max - min || 1;
  const pts = prices
    .map((v, i) => `${((i / (prices.length - 1)) * w).toFixed(1)},${(h - 3 - ((v - min) / range) * (h - 6)).toFixed(1)}`)
    .join(' ');
  return `<svg width="${w}" height="${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${up ? '#14f195' : '#ff5c7a'}" stroke-width="1.6"/></svg>`;
}

function renderTable() {
  const query = $('#search').value.trim().toLowerCase();
  const filter = $('#filter').value;
  const sort = $('#sort').value;
  let rows = state.coins.map((c, i) => ({ ...c, rank: i + 1, score: longTailScore(c) }));
  if (query) rows = rows.filter((c) => c.name.toLowerCase().includes(query) || c.symbol.includes(query));
  if (filter === 'gainers') rows = rows.filter((c) => c.price_change_percentage_24h_in_currency > 0);
  if (filter === 'losers') rows = rows.filter((c) => c.price_change_percentage_24h_in_currency < 0);
  if (filter === 'longtail') rows = rows.filter((c) => c.rank > 10);
  const key = { market_cap: 'market_cap', score: 'score', change24: 'price_change_percentage_24h_in_currency', volume: 'total_volume' }[sort];
  rows.sort((a, b) => b[key] - a[key]);

  $('#tokens tbody').innerHTML = rows.map((c) => {
    const turnover = c.market_cap ? (100 * c.total_volume / c.market_cap) : 0;
    const scoreCls = c.score >= 60 ? 'score' : c.score >= 40 ? 'score mid' : 'score low';
    return `<tr>
      <td class="muted">${c.rank}</td>
      <td><span class="token-name">${c.name}</span><span class="token-sym">${c.symbol}</span></td>
      <td class="num">${fmtPrice(c.current_price)}</td>
      <td class="num ${pctClass(c.price_change_percentage_24h_in_currency)}">${fmtPct(c.price_change_percentage_24h_in_currency)}</td>
      <td class="num ${pctClass(c.price_change_percentage_7d_in_currency)}">${fmtPct(c.price_change_percentage_7d_in_currency)}</td>
      <td class="num">${fmtCompact(c.market_cap)}</td>
      <td class="num">${fmtCompact(c.total_volume)}</td>
      <td class="num">${turnover.toFixed(1)}%</td>
      <td class="num"><span class="${scoreCls}">${c.score}</span></td>
      <td>${sparklineSVG(c.sparkline_in_7d?.price, c.price_change_percentage_7d_in_currency >= 0)}</td>
    </tr>`;
  }).join('') || '<tr><td colspan="10" class="muted">No tokens match.</td></tr>';
}

function renderInsights(coins) {
  const up = coins.filter((c) => c.price_change_percentage_24h_in_currency > 0);
  const sorted = [...coins].sort((a, b) => a.price_change_percentage_24h_in_currency - b.price_change_percentage_24h_in_currency);
  const median = sorted[Math.floor(sorted.length / 2)].price_change_percentage_24h_in_currency;
  const topGainer = sorted[sorted.length - 1];
  const topScore = [...coins].sort((a, b) => longTailScore(b) - longTailScore(a))[0];
  const ecoMcap = coins.reduce((s, c) => s + c.market_cap, 0);
  const top5Share = (100 * coins.slice(0, 5).reduce((s, c) => s + c.market_cap, 0) / ecoMcap).toFixed(1);

  $('#insights').innerHTML = [
    `<strong>${up.length} of ${coins.length}</strong> tracked Solana-ecosystem tokens are green in the last 24h; the median move is <strong class="${pctClass(median)}">${fmtPct(median)}</strong>.`,
    `Strongest mover: <strong>${topGainer.name} (${topGainer.symbol.toUpperCase()})</strong> at <strong class="up">${fmtPct(topGainer.price_change_percentage_24h_in_currency)}</strong> in 24h.`,
    `Highest long-tail score: <strong>${topScore.name}</strong> (${longTailScore(topScore)}/100) — high turnover and momentum relative to its size.`,
    `Concentration check: the top 5 tokens hold <strong>${top5Share}%</strong> of tracked ecosystem market cap — the rest is the long tail this dashboard watches.`,
  ].map((t) => `<li>${t}</li>`).join('');

  const upPct = (100 * up.length / coins.length).toFixed(0);
  $('#breadth-up').style.width = upPct + '%';
  $('#breadth-down').style.width = 100 - upPct + '%';
  $('#breadth-label').textContent = `Breadth: ${upPct}% advancing · ${100 - upPct}% declining (24h)`;
}

function renderTrending(trending) {
  $('#trending').innerHTML = (trending.coins || []).slice(0, 7).map(({ item }, i) => {
    const change = item.data?.price_change_percentage_24h?.usd;
    return `<li><span class="rank">${i + 1}</span>
      <span class="name">${item.name}<span class="sym">${item.symbol}</span></span>
      <span class="muted">#${item.market_cap_rank ?? '—'}</span>
      <span class="${pctClass(change || 0)}">${fmtPct(change)}</span></li>`;
  }).join('');
}

function renderCategories(categories) {
  const rows = categories.slice(0, 6);
  const max = Math.max(...rows.map((c) => c.market_cap));
  $('#categories').innerHTML = rows.map((c) => `
    <div class="cat-row">
      <div class="cat-top"><span>${c.name}</span>
        <span>${fmtCompact(c.market_cap)} <span class="${pctClass(c.market_cap_change_24h)}">${fmtPct(c.market_cap_change_24h)}</span></span></div>
      <div class="cat-bar"><div style="width:${Math.max(3, 100 * c.market_cap / max)}%"></div></div>
    </div>`).join('');
}

/* ---------------- Solana wallet (read-only) ---------------- */

async function fetchSolBalance(address) {
  const res = await fetch('https://api.mainnet-beta.solana.com', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getBalance', params: [address] }),
  });
  const json = await res.json();
  if (json.error) throw new Error(json.error.message || 'RPC error');
  return json.result.value / 1e9; // lamports → SOL
}

async function showWallet(address) {
  $('#wallet-error').textContent = '';
  const sol = await fetchSolBalance(address);
  $('#wallet-empty').hidden = true;
  $('#wallet-result').hidden = false;
  $('#wallet-address').textContent = address;
  $('#wallet-sol').textContent = sol.toLocaleString('en-US', { maximumFractionDigits: 4 }) + ' SOL';
  $('#wallet-usd').textContent = state.solPrice ? fmtUSD(sol * state.solPrice) : '—';
  $('#connect-btn').textContent = 'Connected';
}

async function connectPhantom() {
  const provider = window.phantom?.solana || window.solana;
  if (!provider?.isPhantom) {
    $('#wallet-error').textContent = 'Phantom not detected — install the Phantom extension, or paste an address below.';
    document.querySelector('#wallet-card').scrollIntoView({ behavior: 'smooth' });
    return;
  }
  try {
    const { publicKey } = await provider.connect(); // public address only
    await showWallet(publicKey.toString());
  } catch (err) {
    $('#wallet-error').textContent = 'Connection declined or failed: ' + (err.message || err);
  }
}

function wireWallet() {
  $('#connect-btn').addEventListener('click', connectPhantom);
  $('#lookup-btn').addEventListener('click', async () => {
    const address = $('#address-input').value.trim();
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
      $('#wallet-error').textContent = 'That does not look like a Solana address.';
      return;
    }
    try { await showWallet(address); }
    catch (err) { $('#wallet-error').textContent = 'Lookup failed: ' + (err.message || err); }
  });
  $('#disconnect-btn').addEventListener('click', async () => {
    try { await (window.phantom?.solana || window.solana)?.disconnect(); } catch { /* already disconnected */ }
    $('#wallet-result').hidden = true;
    $('#wallet-empty').hidden = false;
    $('#connect-btn').textContent = 'Connect Phantom';
  });
}

/* ---------------- Boot ---------------- */

async function main() {
  wireWallet();
  ['search', 'filter', 'sort'].forEach((id) =>
    document.getElementById(id).addEventListener('input', renderTable));

  const [markets, global, chart, trending, categories] = await Promise.all([
    api('markets'), api('global'), api('sol-chart'), api('trending'), api('categories'),
  ]);
  renderBadge(markets.source);
  state.coins = markets.data;
  renderKpis(state.coins, global.data);
  drawLineChart($('#sol-chart'), chart.data.prices);
  drawMovers($('#movers-chart'), state.coins);
  renderInsights(state.coins);
  renderTrending(trending.data);
  renderCategories(categories.data);
  renderTable();
}

main().catch((err) => {
  $('#source-badge').textContent = 'Failed to load data';
  console.error(err);
});
