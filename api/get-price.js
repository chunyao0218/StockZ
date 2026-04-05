import axios from 'axios';

export default async function handler(req, res) {
  const { symbol } = req.query;
  try {
    // 模擬瀏覽器標頭，避免被 Yahoo 封鎖
    const response = await axios.get(`https://query1.finance.yahoo.com/v8/finance/chart/${symbol}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
      }
    });
    const price = response.data.chart.result[0].meta.regularMarketPrice;
    res.status(200).json({ price });
  } catch (error) {
    res.status(500).json({ error: 'Fetch price failed' });
  }
}