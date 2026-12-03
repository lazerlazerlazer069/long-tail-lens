'use strict';
/**
 * Zero-dependency local server.
 * Serves the static dashboard and proxies /api/<name> to CoinGecko,
 * injecting COINGECKO_API_KEY server-side. Without a key it serves
 * clearly-labelled demo data (see lib/coingecko.js).
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { getData, ENDPOINTS } = require('./lib/coingecko');

const PORT = process.env.PORT || 4173;
const ROOT = __dirname;
const STATIC = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname.startsWith('/api/')) {
    const name = url.pathname.slice(5);
    if (!ENDPOINTS[name]) {
      res.writeHead(404, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ error: 'unknown endpoint' }));
    }
    try {
      const { source, data } = await getData(name);
      res.writeHead(200, {
        'content-type': 'application/json',
        'x-data-source': source,
        'cache-control': 'public, max-age=60',
      });
      return res.end(JSON.stringify({ source, data }));
    } catch (err) {
      res.writeHead(502, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ error: String(err.message || err) }));
    }
  }

  const file = STATIC[url.pathname];
  if (file) {
    res.writeHead(200, { 'content-type': file[1] });
    return res.end(fs.readFileSync(path.join(ROOT, file[0])));
  }

  res.writeHead(404, { 'content-type': 'text/plain' });
  res.end('Not found');
});

server.listen(PORT, () => {
  const mode = process.env.COINGECKO_API_KEY ? 'LIVE (CoinGecko Analyst)' : 'DEMO data (no COINGECKO_API_KEY set)';
  console.log(`LongTail Lens → http://localhost:${PORT}  [${mode}]`);
});
