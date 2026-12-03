# LongTail Lens — Solana Ecosystem Analytics

Analytics dashboard for the **long tail of the Solana ecosystem**, built for the
CoinGecko *Long Tail: Analytics, Data & Media* hackathon track on Superteam Earn.

Most dashboards stop at SOL and the top 10. LongTail Lens tracks 50
Solana-ecosystem tokens and surfaces the smaller, actively-traded ones with a
transparent **long-tail score**, ecosystem-breadth insights, and a read-only
Phantom wallet view valued with CoinGecko prices.

## Features

- **KPI strip** — SOL price, tracked ecosystem market cap & 24h volume,
  global crypto market cap, BTC dominance.
- **SOL 30-day chart** and **top-movers (24h)** chart (hand-rolled canvas, no
  chart library, no CDN).
- **Ecosystem breadth** — auto-generated insights: advancing/declining split,
  median 24h move, strongest mover, market-cap concentration.
- **The long tail table** — search / filter (gainers, losers, rank > 10) /
  sort, with 7-day sparklines, turnover, and the long-tail score:
  - turnover = 24h volume ÷ market cap (45 pts, capped)
  - 7-day momentum mapped to 0–1 (35 pts)
  - liquidity = log₁₀(24h volume) mapped (20 pts)
- **Trending on CoinGecko** and **category context** panels.
- **Solana wallet (read-only)** — connect Phantom (public address only) or
  paste any address; balance is read from the public Solana JSON-RPC
  (`getBalance`) and valued with the CoinGecko SOL price. The app never asks
  for a seed phrase and cannot move funds.
- **Demo fallback** — with no API key configured, the server returns
  clearly-labelled demo data so the UI, screenshots and demo video work
  anywhere. A badge in the header always shows Live vs Demo.

## CoinGecko API usage

All calls go through a server-side proxy (`/api/<name>`); the browser never
sees the API key. Base URL `https://pro-api.coingecko.com/api/v3`, header
`x-cg-pro-api-key`, key read from the `COINGECKO_API_KEY` environment variable.

| Proxy route | CoinGecko endpoint | Used for |
|---|---|---|
| `/api/markets` | `GET /coins/markets?category=solana-ecosystem&sparkline=true&price_change_percentage=24h,7d` | Token table, KPIs, movers, breadth |
| `/api/sol-chart` | `GET /coins/solana/market_chart?days=30` | SOL 30-day chart |
| `/api/global` | `GET /global` | Global mcap, BTC dominance |
| `/api/trending` | `GET /search/trending` | Trending panel |
| `/api/categories` | `GET /coins/categories` | Category context |

Responses are cached for 60 seconds server-side to respect rate limits.

## Solana integration

- **Phantom connect** via `window.phantom.solana.connect()` — public key only.
- **On-chain balance** via Solana mainnet JSON-RPC `getBalance`
  (`https://api.mainnet-beta.solana.com`), converted from lamports and valued
  in USD with the CoinGecko SOL price.
- Address lookup for any public Solana address, no wallet required.

## Run locally

Requires Node.js 18+ (uses built-in `fetch`). No dependencies to install.

```bash
# Demo mode (no key needed)
npm start
# → http://localhost:4173

# Live mode
COINGECKO_API_KEY=your_key_here npm start
```

## Deploy (Vercel)

The repo is Vercel-ready: static files at the root plus a serverless proxy in
`api/[name].js` sharing the same data layer (`lib/coingecko.js`).

1. Import the GitHub repo into Vercel (framework preset: Other).
2. Add environment variable `COINGECKO_API_KEY` in Project Settings →
   Environment Variables. **Never commit the key.**
3. Deploy. The header badge should switch to “Live · CoinGecko Analyst API”.

## Project structure

```
index.html / styles.css / app.js   Dashboard UI (no build step, no CDN)
server.js                          Zero-dependency local server + proxy
api/[name].js                      Vercel serverless proxy (same routes)
lib/coingecko.js                   CoinGecko client, cache, demo fallback
```

## Notes

- Built after 1 December 2026 for the Long Tail hackathon (deadline
  15 December 2026, 23:59 UTC).
- Market data by [CoinGecko](https://www.coingecko.com). Not financial advice.
