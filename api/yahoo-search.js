import axios from 'axios';

export default async function handler(req, res) {
  const query = req.query.q;

  if (!query) {
    return res.status(400).json({ error: 'Missing query parameter "q"' });
  }

  try {
    // 透過我們的後端代理去打 Yahoo 的 API，避開瀏覽器的 CORS 限制
    const response = await axios.get(`https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=8&newsCount=0`);
    
    res.status(200).json(response.data);
  } catch (error) {
    console.error('Yahoo Search API Error:', error.message);
    res.status(500).json({ error: 'Failed to fetch data from Yahoo Finance' });
  }
}