import admin from 'firebase-admin';
import axios from 'axios';

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n') : undefined,
    })
  });
}

const db = admin.firestore();
const YAHOO_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
};

const getTaipeiDateString = () => {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Taipei' }));
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const getUsdToTwdRate = async () => {
  try {
    const yahooRes = await axios.get('https://query1.finance.yahoo.com/v8/finance/chart/USDTWD=X', { headers: YAHOO_HEADERS });
    const yahooRate = yahooRes?.data?.chart?.result?.[0]?.meta?.regularMarketPrice;
    if (yahooRate > 0) return Number(yahooRate);
  } catch (error) {
    console.log('Yahoo FX fetch failed:', error.message);
  }

  try {
    const fallbackRes = await axios.get('https://open.er-api.com/v6/latest/USD');
    const fallbackRate = fallbackRes?.data?.rates?.TWD;
    if (fallbackRate > 0) return Number(fallbackRate);
  } catch (error) {
    console.log('Fallback FX fetch failed:', error.message);
  }

  return 32.5;
};

const fetchYahooPrice = async (symbol) => {
  const res = await axios.get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}`, {
    headers: YAHOO_HEADERS
  }).catch(() => null);

  const price = res?.data?.chart?.result?.[0]?.meta?.regularMarketPrice;
  return price > 0 ? Number(price) : null;
};

const getLatestAssetPrice = async (asset) => {
  if (!['TW', 'US', 'CRYPTO'].includes(asset.type) || !asset.symbol) return null;

  const rawSymbol = String(asset.symbol).toUpperCase().trim();
  if (!rawSymbol) return null;

  if (asset.type === 'TW') {
    const pureCode = rawSymbol.split('.')[0];
    return await fetchYahooPrice(`${pureCode}.TW`) || await fetchYahooPrice(`${pureCode}.TWO`);
  }

  if (asset.type === 'CRYPTO') {
    return fetchYahooPrice(rawSymbol.includes('-USD') ? rawSymbol : `${rawSymbol}-USD`);
  }

  return fetchYahooPrice(rawSymbol);
};

const refreshAssetPrices = async (assets) => {
  const refreshed = [];

  for (const asset of assets) {
    const latestPrice = await getLatestAssetPrice(asset);
    refreshed.push(latestPrice ? { ...asset, price: latestPrice } : asset);
  }

  return refreshed;
};

const normalizeAssetForStorage = (item) => {
  const amount = Number(item?.amount) || 0;
  return {
    ...item,
    amount: item?.type === 'LIABILITY' ? -Math.abs(amount) : amount,
    price: ['CASH', 'LIABILITY'].includes(item?.type) ? 1 : (Number(item?.price) || 0)
  };
};

const calculateAssetValueTwd = (item, usdToTwd) => {
  const amount = Number(item.amount) || 0;
  const price = Number(item.price) || 0;
  const isUsd = item.currency === 'USD' || item.type === 'US' || item.type === 'CRYPTO';
  const amountForValue = item.type === 'LIABILITY' ? Math.abs(amount) : amount;

  const value = ['CASH', 'LIABILITY'].includes(item.type)
    ? (isUsd ? amountForValue * usdToTwd : amountForValue)
    : (isUsd ? amountForValue * price * usdToTwd : amountForValue * price);

  return item.type === 'LIABILITY' ? -Math.abs(value) : value;
};

const calculateTotalsTwd = (assets, usdToTwd) => {
  return assets.reduce((totals, item) => {
    const value = calculateAssetValueTwd(item, usdToTwd);
    if (item.type === 'LIABILITY') {
      totals.liabilities += Math.abs(value);
    } else {
      totals.assets += Math.max(value, 0);
    }
    totals.netWorth = totals.assets - totals.liabilities;
    return totals;
  }, { assets: 0, liabilities: 0, netWorth: 0 });
};

const upsertHistory = (history, date, totals) => {
  const safeHistory = Array.isArray(history) ? [...history] : [];
  const existingIdx = safeHistory.findIndex((item) => item.date === date);
  const payload = {
    netWorth: totals.netWorth,
    assets: totals.assets,
    liabilities: totals.liabilities
  };

  if (existingIdx !== -1) {
    safeHistory[existingIdx] = { ...safeHistory[existingIdx], ...payload };
    return safeHistory;
  }

  const maxId = safeHistory.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0);
  safeHistory.push({ id: maxId + 1, date, ...payload });
  return safeHistory;
};

export default async function handler(req, res) {
  if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const todayStr = getTaipeiDateString();
    const usdToTwd = await getUsdToTwdRate();
    const snapshot = await db.collection('userAssets').get();

    if (snapshot.empty) {
      return res.status(200).json({ message: 'No users found.' });
    }

    const batch = db.batch();
    let updatedUsers = 0;

    for (const userDoc of snapshot.docs) {
      const data = userDoc.data();
      const assets = Array.isArray(data.assets) ? data.assets : [];
      if (assets.length === 0) continue;

      const refreshedAssets = (await refreshAssetPrices(assets)).map(normalizeAssetForStorage);
      const totals = calculateTotalsTwd(refreshedAssets, usdToTwd);
      const history = upsertHistory(data.history, todayStr, totals);

      batch.update(userDoc.ref, {
        assets: refreshedAssets,
        history
      });
      updatedUsers += 1;
    }

    if (updatedUsers > 0) {
      await batch.commit();
    }

    return res.status(200).json({
      message: `Successfully recorded net worth for ${todayStr}`,
      updatedUsers,
      usdToTwd
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: error.message });
  }
}
