const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
app.use(cors());

const NSE_OPTION_CHAIN_URL = 'https://www.nseindia.com/api/option-chain-indices?symbol=NIFTY';
const NSE_LOT_SIZE_URL = 'https://www.nseindia.com/api/option-chain-contract-info?symbol=NIFTY';

let cachedOptionChain = null;
let optionChainCacheTime = 0;
const CACHE_TTL = 60000; // Cache NSE data for 60 seconds

let cachedLotSize = null;
let lotSizeCacheTime = 0;
const LOT_SIZE_CACHE_TTL = 3600000; // Cache lot size for 1 hour

async function fetchWithRetry(url, options, retries = 3, delay = 1500) {
  for (let i = 0; i <= retries; i++) {
    try {
      return await axios.get(url, options);
    } catch (error) {
      if (i === retries) throw error;
      console.warn(`Fetch failed, retrying (${i + 1}/${retries})...`);
      await new Promise(r => setTimeout(r, delay));
    }
  }
}

async function getLotSize() {
  const now = Date.now();
  if (cachedLotSize && (now - lotSizeCacheTime < LOT_SIZE_CACHE_TTL)) {
    return cachedLotSize;
  }
  try {
    const response = await fetchWithRetry(NSE_LOT_SIZE_URL, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
        Accept: 'application/json',
        Referer: 'https://www.nseindia.com/option-chain',
        Origin: 'https://www.nseindia.com',
      },
      timeout: 5000,
    });

    const lotSize =
      response.data?.records?.data?.[0]?.lotsize ||
      response.data?.records?.lotSize ||
      75;
    cachedLotSize = lotSize;
    lotSizeCacheTime = now;
    return lotSize;
  } catch (error) {
    console.error('Failed fetching lot size:', error.message);
    return 75; // fallback default
  }
}

app.get('/api/options', async (req, res) => {
  const now = Date.now();
  if (cachedOptionChain && now - optionChainCacheTime < CACHE_TTL) {
    return res.json(cachedOptionChain);
  }
  try {
    const response = await fetchWithRetry(NSE_OPTION_CHAIN_URL, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
        Accept: 'application/json',
        Referer: 'https://www.nseindia.com/option-chain',
        Origin: 'https://www.nseindia.com',
      },
      timeout: 5000,
    });

    cachedOptionChain = response.data;
    optionChainCacheTime = now;
    res.json(cachedOptionChain);
  } catch (error) {
    console.error('Failed to fetch NSE option chain:', error.message);
    res.status(500).json({ error: 'Failed to fetch option chain data' });
  }
});

app.get('/api/lot-size', async (req, res) => {
  try {
    const symbol = req.query.symbol || 'NIFTY';
    const lotSize = await getLotSize(symbol);
    res.json({ symbol, lotSize });
  } catch (error) {
    console.error('Error /api/lot-size:', error.message);
    res.status(500).json({ error: 'Failed to fetch lot size' });
  }
});

// Optional health check endpoint
app.get('/', (req, res) => res.send('Backend proxy server running'));

const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Backend running on port ${PORT}`);
});
