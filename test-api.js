import handler from './api/get-price.js';

// 模擬 API 請求 (req) 與回應 (res) 格式
const req = {
  query: { symbol: 'USDTWD=X' } // 可以在這裡更換要測試的股票，例如: '2330.TW', 'NVDA', 'BTC-USD'
};

const res = {
  status(code) {
    console.log(`[Response Status]: ${code}`);
    return this;
  },
  json(data) {
    console.log(`[Response Data]:`, data);
    console.log(`-----------------------------------`);
    console.log(`🎯 測試結果：原始請求 "${req.query.symbol}" -> 回傳代號: "${data.symbol}"，名稱: "${data.name}"，價格: ${data.price}`);
  }
};

console.log(`開始測試 API (目標: ${req.query.symbol})...`);
handler(req, res);