import admin from 'firebase-admin';
import axios from 'axios';

// 初始化 Firebase Admin (防止重複初始化)
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      // Vercel 環境變數會把換行符號轉譯，這裡需將其還原
      privateKey: process.env.FIREBASE_PRIVATE_KEY ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n') : undefined,
    })
  });
}

const db = admin.firestore();

export default async function handler(req, res) {
  // 1. 安全機制：驗證是否為 Vercel Cron 發送的請求
  if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    // 2. 取得最新匯率
    let rate = 32.5;
    try {
      const fallbackRes = await axios.get(`https://open.er-api.com/v6/latest/USD`);
      if (fallbackRes?.data?.rates?.TWD) rate = Number(fallbackRes.data.rates.TWD);
    } catch (e) {
      console.log('匯率獲取失敗，使用預設值');
    }

    // 3. 取得當前台灣時間的 YYYY-MM-DD
    const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Taipei" }));
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    // 4. 抓取所有使用者的雲端資產
    const snapshot = await db.collection("userAssets").get();
    if (snapshot.empty) return res.status(200).json({ message: "No users found." });

    const batch = db.batch();

    snapshot.forEach((doc) => {
      const data = doc.data();
      const assets = data.assets || [];
      let history = data.history || [];
      if (assets.length === 0) return;

      // 5. 計算總淨資產
      let totalTWD = 0;
      assets.forEach((item) => {
        const amt = Number(item.amount) || 0;
        const price = Number(item.price) || 0;
        const isUsd = item.currency === "USD" || item.type === "US" || item.type === "CRYPTO";
        const sign = item.type === "LIABILITY" ? -1 : 1;
        let twdValue = ["CASH", "LIABILITY"].includes(item.type) ? (isUsd ? amt * rate : amt) : (isUsd ? amt * price * rate : amt * price);
        totalTWD += twdValue * sign;
      });

      // 6. 寫入今天的歷史紀錄
      const existingIdx = history.findIndex((h) => h.date === todayStr);
      if (existingIdx !== -1) history[existingIdx].netWorth = totalTWD;
      else history.push({ date: todayStr, netWorth: totalTWD });
      batch.update(doc.ref, { history });
    });

    await batch.commit();
    res.status(200).json({ message: `Successfully recorded net worth for ${todayStr}` });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
}