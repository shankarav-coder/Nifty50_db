import axios from 'axios';

const NSE_PROXY_API_URL = 'http://localhost:5000/api/options';
const LOT_SIZE_API_URL = 'http://localhost:5000/api/lot-size';

export async function fetchOptionChainData() {
  const res = await axios.get(NSE_PROXY_API_URL);
  return res.data;
}

export async function fetchLotSize(symbol = 'NIFTY') {
  try {
    const res = await axios.get(`${LOT_SIZE_API_URL}?symbol=${symbol}`);
    return res.data?.lotSize || 75;
  } catch (err) {
    console.error('Error fetching lot size:', err);
    return 75;  // fallback default
  }
}
