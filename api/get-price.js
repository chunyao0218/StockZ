import axios from 'axios';

export default async function handler(req, res) {
  const { symbol } = req.query;
  if (!symbol) return res.status(400).json({ error: 'Missing symbol' });
  
  // 移除 .TW 或 .TWO（不分大小寫），取得乾淨的代號
  const cleanSymbol = symbol.toUpperCase().replace(/\.(TW|TWO)$/i, '');
  console.log(`[API] 收到請求，準備抓取資料: ${symbol}`);

  try {
    // 放棄 v11 quoteSummary 作為主力的原因：部分台股 ETF (如 00929) 仍會回傳英文註冊名
    // 並且 v1 search API 會因為伺服器/本機 IP 不在台灣而強制回傳英文。
    // 終極解法：v8 chart (抓價格) + 爬取 Yahoo 奇摩股市「台灣專屬網頁」的標題 (保證 100% 繁體中文) + v1 search (備案)
    const [chartRes, htmlRes, searchRes] = await Promise.all([
      axios.get(`https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?region=TW&lang=zh-Hant-TW`, { 
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' } 
      }).catch(() => null),
      axios.get(`https://tw.stock.yahoo.com/quote/${symbol}`, { 
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' } 
      }).catch(() => null),
      axios.get(`https://query2.finance.yahoo.com/v1/finance/search?q=${symbol}&lang=zh-Hant-TW&region=TW`, { 
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' } 
      }).catch(() => null)
    ]);

    const price = chartRes?.data?.chart?.result?.[0]?.meta?.regularMarketPrice;

    let name = '';
    
    // 優先：從 Yahoo 台灣專屬網頁 (tw.stock.yahoo.com) 爬取 HTML <title>，無懼 IP 限制，保證中文
    if (htmlRes && htmlRes.data) {
      const match = htmlRes.data.match(/<title>\s*([^<(]+)/);
      if (match && match[1]) {
        let scrapedName = match[1].trim().replace(/&amp;/g, '&').replace(/&#39;/g, "'");
        if (scrapedName && !scrapedName.includes('Yahoo')) name = scrapedName;
      }
    }

    // 備案：如果網頁爬取失敗，再退回使用 search API
    if (!name && searchRes?.data?.quotes?.length > 0) {
      const quote = searchRes.data.quotes.find(q => q.symbol.toUpperCase() === symbol.toUpperCase()) || searchRes.data.quotes[0];
      name = quote.shortname || quote.longname || '';
    }

    if (price !== undefined) {
      console.log(`[API] (組合技成功) ${symbol} - 價格: ${price}, 名稱: ${name}`);
      return res.status(200).json({ symbol: cleanSymbol, price, name });
    }

    // 最後備案：退回使用 v11 quoteSummary
    console.log(`[API] 組合技查無資料，改用 v11 quoteSummary 備案...`);
    const v11Res = await axios.get(`https://query1.finance.yahoo.com/v11/finance/quoteSummary/${symbol}?modules=price&lang=zh-Hant-TW&region=TW`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' }
    }).catch(() => null);

    const result = v11Res?.data?.quoteSummary?.result?.[0]?.price;
    
    if (result && result.regularMarketPrice?.raw !== undefined) {
      const fallbackPrice = result.regularMarketPrice.raw;
      const fallbackName = result.shortName || result.longName || '';
      console.log(`[API] (v11 備案成功) ${symbol} - 價格: ${fallbackPrice}, 名稱: ${fallbackName}`);
      return res.status(200).json({ symbol: cleanSymbol, price: fallbackPrice, name: name || fallbackName });
    }

    throw new Error('所有策略皆無法抓到價格');
  } catch (error) {
    console.error(`API Error for ${symbol}:`, error.message);
    res.status(500).json({ error: 'Fetch price failed' });
  }
}