'use strict';
/**
 * Vercel serverless proxy: GET /api/<name>
 * Set COINGECKO_API_KEY in the Vercel project's Environment Variables.
 * The key stays server-side; the browser only ever sees JSON data.
 */
const { getData, ENDPOINTS } = require('../lib/coingecko');

module.exports = async (req, res) => {
  const name = req.query.name;
  if (!ENDPOINTS[name]) {
    return res.status(404).json({ error: 'unknown endpoint' });
  }
  try {
    const { source, data } = await getData(name);
    res.setHeader('x-data-source', source);
    res.setHeader('cache-control', 'public, s-maxage=60, stale-while-revalidate=120');
    return res.status(200).json({ source, data });
  } catch (err) {
    return res.status(502).json({ error: String(err.message || err) });
  }
};
