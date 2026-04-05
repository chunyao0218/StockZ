<script setup>
import { ref, onMounted, computed, watch } from 'vue';
import Dexie from 'dexie';
import { 
  Plus, RefreshCw, Wallet, X, Languages, Search, Check, Trash2, LogOut, 
  ChevronRight, Eye, EyeOff, Clock, ChevronDown, Calendar, Loader2, Eraser, TrendingUp, Layers, Settings
} from 'lucide-vue-next';
import axios from 'axios';
import { 
  auth, googleProvider, db as fdb, signInWithPopup, 
  onAuthStateChanged, signOut, doc, setDoc, getDoc 
} from './firebase';

// --- 1. 狀態定義 ---
const version = "V1.0.1"; 
const lang = ref('zh'); 
const user = ref(null);
const assets = ref([]);
const viewMode = ref('list'); 
const displayCurr = ref('TWD'); 
const showAmount = ref(true); 
const pullDistance = ref(0); 
const isRefreshing = ref(false);
const lastUpdateDate = ref('--/--');
const lastUpdateTime = ref('--:--');
const usdToTwd = ref(0); 
const showModal = ref(false);
const editingId = ref(null);
const swipedId = ref(null);
const touchX = ref(0);
const startY = ref(0); 
const mainScrollArea = ref(null); 
const tooltip = ref(null);

const autoSync = ref(false); 
const showLogoutConfirm = ref(false);
const expandedGroups = ref(['TW', 'US', 'CRYPTO', 'CASH', 'LIABILITY']);
const isFetchingPrice = ref(false);
const currentPriceHint = ref(0);
const showPresetMenu = ref(false);

// --- 2. 海量熱門標的數據 (各100+ & 20+) ---
const presets = {
  TW: [
    { n: '台積電', s: '2330' }, { n: '鴻海', s: '2317' }, { n: '聯發科', s: '2454' }, { n: '廣達', s: '2382' }, { n: '台達電', s: '2308' },
    { n: '元大台灣50', s: '0050' }, { n: '元大高股息', s: '0056' }, { n: '國泰永續高股息', s: '00878' }, { n: '復華台灣科技優息', s: '00929' }, { n: '群益台灣精選高息', s: '00919' },
    { n: '富邦台50', s: '006208' }, { n: '緯創', s: '3231' }, { n: '技嘉', s: '2376' }, { n: '世芯-KY', s: '3661' }, { n: '創意', s: '3443' },
    { n: '奇鋐', s: '3017' }, { n: '雙鴻', s: '3324' }, { n: '日月光投控', s: '3711' }, { n: '聯電', s: '2303' }, { n: '中信金', s: '2891' },
    { n: '兆豐金', s: '2886' }, { n: '玉山金', s: '2884' }, { n: '富邦金', s: '2881' }, { n: '國泰金', s: '2882' }, { n: '第一金', s: '2892' },
    { n: '合庫金', s: '5880' }, { n: '華南金', s: '2880' }, { n: '台新金', s: '2887' }, { n: '永豐金', s: '2890' }, { n: '開發金', s: '2883' },
    { n: '長榮', s: '2603' }, { n: '陽明', s: '2609' }, { n: '萬海', s: '2615' }, { n: '中華電', s: '2412' }, { n: '台灣大', s: '3045' },
    { n: '遠傳', s: '4904' }, { n: '南亞', s: '1303' }, { n: '台塑', s: '1301' }, { n: '台化', s: '1326' }, { n: '台塑化', s: '6505' },
    { n: '中鋼', s: '2002' }, { n: '和泰車', s: '2207' }, { n: '研華', s: '2395' }, { n: '大立光', s: '3008' }, { n: '南亞科', s: '2408' },
    { n: '力積電', s: '6770' }, { n: '旺宏', s: '2337' }, { n: '華邦電', s: '2344' }, { n: '友達', s: '2409' }, { n: '群創', s: '3481' },
    { n: '國泰台灣5G+', s: '00881' }, { n: '中信關鍵半導體', s: '00891' }, { n: '富邦特選高股息30', s: '00900' }, { n: '元大台灣高息低波', s: '00713' },
    { n: '宏碁', s: '2353' }, { n: '華碩', s: '2357' }, { n: '仁寶', s: '2324' }, { n: '英業達', s: '2356' }, { n: '微星', s: '2377' },
    { n: '光寶科', s: '2301' }, { n: '金像電', s: '2368' }, { n: '健鼎', s: '3044' }, { n: '台光電', s: '2383' }, { n: '欣興', s: '3037' },
    { n: '南電', s: '8046' }, { n: '景碩', s: '3189' }, { n: '矽力*-KY', s: '6415' }, { n: '信驊', s: '5274' }, { n: '譜瑞-KY', s: '4966' },
    { n: '祥碩', s: '5269' }, { n: '群聯', s: '8299' }, { n: '瑞昱', s: '2379' }, { n: '聯詠', s: '3034' }, { n: '力旺', s: '3529' },
    { n: '智邦', s: '2345' }, { n: '中磊', s: '5388' }, { n: '啟碁', s: '6285' }, { n: '神基', s: '3005' }, { n: '新唐', s: '4919' },
    { n: '彰金', s: '2801' }, { n: '京城銀', s: '2809' }, { n: '臺企銀', s: '2834' }, { n: '遠東銀', s: '2845' }, { n: '聯邦銀', s: '2838' },
    { n: '上海商銀', s: '5876' }, { n: '統一', s: '1216' }, { n: '大成', s: '1210' }, { n: '卜蜂', s: '1215' }, { n: '正新', s: '2105' },
    { n: '裕隆', s: '2201' }, { n: '三陽工業', s: '2206' }, { n: '巨大', s: '9921' }, { n: '美利達', s: '9914' }, { n: '寶成', s: '9904' },
    { n: '儒鴻', s: '1476' }, { n: '聚陽', s: '1477' }, { n: '藥華藥', s: '6446' }, { n: '美時', s: '1795' }, { n: '北極星藥業-KY', s: '6550' }
  ],
  US: [
    { n: 'Apple', s: 'AAPL' }, { n: 'Microsoft', s: 'MSFT' }, { n: 'Google', s: 'GOOGL' }, { n: 'Amazon', s: 'AMZN' }, { n: 'NVIDIA', s: 'NVDA' },
    { n: 'Tesla', s: 'TSLA' }, { n: 'Meta', s: 'META' }, { n: 'Berkshire Hathaway', s: 'BRK-B' }, { n: 'Eli Lilly', s: 'LLY' }, { n: 'Broadcom', s: 'AVGO' },
    { n: 'JPMorgan Chase', s: 'JPM' }, { n: 'Visa', s: 'V' }, { n: 'UnitedHealth', s: 'UNH' }, { n: 'Mastercard', s: 'MA' }, { n: 'Exxon Mobil', s: 'XOM' },
    { n: 'Johnson & Johnson', s: 'JNJ' }, { n: 'Procter & Gamble', s: 'PG' }, { n: 'Costco', s: 'COST' }, { n: 'Home Depot', s: 'HD' }, { n: 'Chevron', s: 'CVX' },
    { n: 'AMD', s: 'AMD' }, { n: 'Netflix', s: 'NFLX' }, { n: 'Adobe', s: 'ADBE' }, { n: 'Salesforce', s: 'CRM' }, { n: 'Oracle', s: 'ORCL' },
    { n: 'Intel', s: 'INTC' }, { n: 'Cisco', s: 'CSCO' }, { n: 'Qualcomm', s: 'QCOM' }, { n: 'Texas Instruments', s: 'TXN' }, { n: 'Micron', s: 'MU' },
    { n: 'TSMC ADR', s: 'TSM' }, { n: 'ASML ADR', s: 'ASML' }, { n: 'Arm Holdings', s: 'ARM' }, { n: 'Palo Alto Networks', s: 'PANW' }, { n: 'Snowflake', s: 'SNOW' },
    { n: 'Palantir', s: 'PLTR' }, { n: 'Coinbase', s: 'COIN' }, { n: 'Uber', s: 'UBER' }, { n: 'Airbnb', s: 'ABNB' }, { n: 'Disney', s: 'DIS' },
    { n: 'Walmart', s: 'WMT' }, { n: 'Coca-Cola', s: 'KO' }, { n: 'PepsiCo', s: 'PEP' }, { n: 'McDonalds', s: 'MCD' }, { n: 'Starbucks', s: 'SBUX' },
    { n: 'Nike', s: 'NKE' }, { n: 'Pfizer', s: 'PFE' }, { n: 'Moderna', s: 'MRNA' }, { n: 'Boeing', s: 'BA' }, { n: 'Caterpillar', s: 'CAT' },
    { n: 'SPY (S&P 500)', s: 'SPY' }, { n: 'VOO (S&P 500)', s: 'VOO' }, { n: 'IVV (S&P 500)', s: 'IVV' }, { n: 'QQQ (Nasdaq 100)', s: 'QQQ' }, { n: 'VTI (Total Market)', s: 'VTI' },
    { n: 'VT (World Stock)', s: 'VT' }, { n: 'VEA (Developed)', s: 'VEA' }, { n: 'VWO (Emerging)', s: 'VWO' }, { n: 'VNQ (Real Estate)', s: 'VNQ' }, { n: 'GLD (Gold)', s: 'GLD' },
    { n: 'TLT (20Y+ Treasury)', s: 'TLT' }, { n: 'BND (Total Bond)', s: 'BND' }, { n: 'AGG (Total Bond)', s: 'AGG' }, { n: 'SOXX (Semi)', s: 'SOXX' }, { n: 'SMH (Semi)', s: 'SMH' },
    { n: 'XLK (Technology)', s: 'XLK' }, { n: 'XLV (Health Care)', s: 'XLV' }, { n: 'XLF (Financials)', s: 'XLF' }, { n: 'XLY (Cons Disc)', s: 'XLY' }, { n: 'XLP (Cons Staples)', s: 'XLP' },
    { n: 'ARKK (Innovation)', s: 'ARKK' }, { n: 'SCHD (Dividend)', s: 'SCHD' }, { n: 'VIG (Div Apprec)', s: 'VIG' }, { n: 'VYM (High Div)', s: 'VYM' }, { n: 'JEPI (Premium Inc)', s: 'JEPI' },
    { n: 'TSLQ (Tesla Bear)', s: 'TSLQ' }, { n: 'TQQQ (3X Nasdaq)', s: 'TQQQ' }, { n: 'SQQQ (Inv 3X Nas)', s: 'SQQQ' }, { n: 'SOXL (3X Semi)', s: 'SOXL' }, { n: 'SOXS (Inv 3X Semi)', s: 'SOXS' },
    { n: 'Ford', s: 'F' }, { n: 'GM', s: 'GM' }, { n: 'Rivian', s: 'RIVN' }, { n: 'Lucid', s: 'LCID' }, { n: 'Unity', s: 'U' },
    { n: 'Roblox', s: 'RBLX' }, { n: 'Sea Ltd (Shopee)', s: 'SE' }, { n: 'Grab', s: 'GRAB' }, { n: 'Shopify', s: 'SHOP' }, { n: 'Square', s: 'SQ' },
    { n: 'PayPal', s: 'PYPL' }, { n: 'Robinhood', s: 'HOOD' }, { n: 'Visa', s: 'V' }, { n: 'Bank of America', s: 'BAC' }, { n: 'Morgan Stanley', s: 'MS' }
  ],
  CRYPTO: [
    { n: 'Bitcoin', s: 'BTC' }, { n: 'Ethereum', s: 'ETH' }, { n: 'Solana', s: 'SOL' }, { n: 'Tether', s: 'USDT' }, { n: 'BNB', s: 'BNB' },
    { n: 'XRP', s: 'XRP' }, { n: 'USDC', s: 'USDC' }, { n: 'Cardano', s: 'ADA' }, { n: 'Avalanche', s: 'AVAX' }, { n: 'Dogecoin', s: 'DOGE' },
    { n: 'TRON', s: 'TRX' }, { n: 'Polkadot', s: 'DOT' }, { n: 'Chainlink', s: 'LINK' }, { n: 'Polygon', s: 'MATIC' }, { n: 'NEAR', s: 'NEAR' },
    { n: 'Litecoin', s: 'LTC' }, { n: 'Shiba Inu', s: 'SHIB' }, { n: 'Bitcoin Cash', s: 'BCH' }, { n: 'Uniswap', s: 'UNI' }, { n: 'Pepe', s: 'PEPE' }
  ]
};

const db = new Dexie('StockzDB');
db.version(750).stores({ assets: '++id, name, symbol, type, amount, price, currency' });
const form = ref({ name: '', symbol: '', type: 'TW', amount: null, price: 1, currency: 'TWD' });

const t = computed(() => ({
  zh: { 
    total: '淨資產', login: '登入', logout: '登出', save: '儲存', clear: '清除',
    lastUpdate: '更新於', selectPreset: '熱門標的', modalAdd: '新增資產', modalEdit: '編輯資產',
    catTitle: '資產類別比例', holdTitle: '持倉明細比例', chartTotal: '總額', rateLabel: '即時匯率',
    expandAll: '全部展開', collapseAll: '全部收起', livePriceLabel: '即時市價',
    labelName: '名稱', labelSymbol: '股票代號', labelAmount: '股數', labelQty: '數量', labelPrice: '金額',
    settings: '設定', autoSyncTitle: '自動雲端備份', language: '顯示語言', appVer: '軟體版本',
    curPrice: '單價', unitShares: '股', unitQty: '個', unitCash: '金額',
    types: { TW: '台股', US: '美股', CRYPTO: '加密貨幣', CASH: '流動現金', LIABILITY: '負債' } 
  },
  en: { 
    total: 'Net Worth', login: 'Login', logout: 'Logout', save: 'Save', clear: 'Clear',
    lastUpdate: 'Updated', selectPreset: 'Hot Assets', modalAdd: 'New Asset', modalEdit: 'Edit Asset',
    catTitle: 'Categories', holdTitle: 'Holdings Detail', chartTotal: 'Total', rateLabel: 'Rate',
    expandAll: 'Expand All', collapseAll: 'Collapse All', livePriceLabel: 'Live Price',
    labelName: 'Name', labelSymbol: 'Symbol', labelAmount: 'Shares', labelQty: 'Qty', labelPrice: 'Price',
    settings: 'Settings', autoSyncTitle: 'Auto Cloud Backup', language: 'Language', appVer: 'Version',
    curPrice: 'Price', unitShares: 'Shares', unitQty: 'Qty', unitCash: 'Amt',
    types: { TW: 'TW Stocks', US: 'US Stocks', CRYPTO: 'Crypto', CASH: 'Cash', LIABILITY: 'Debt' } 
  }
}[lang.value]));

// --- 3. 核心邏輯 ---
const formatValue = (val, decimals = null) => {
  if (!showAmount.value) return '********';
  const d = decimals !== null ? decimals : (displayCurr.value === 'USD' ? 2 : 0);
  return Number(val).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
};

const getDisplayVal = (i) => {
  const amt = Number(i.amount) || 0;
  const price = Number(i.price) || 0;
  const rate = Number(usdToTwd.value) || 32.5;
  const isUsd = i.currency === 'USD' || i.type === 'US' || i.type === 'CRYPTO';
  const sign = i.type === 'LIABILITY' ? -1 : 1;
  let baseTwd = amt * price * (isUsd ? rate : 1);
  return (displayCurr.value === 'TWD' ? baseTwd : baseTwd / rate) * sign;
};

const totalNetWorth = computed(() => assets.value.reduce((s, i) => s + getDisplayVal(i), 0));

const groupedAssets = computed(() => {
  const types = ['TW', 'US', 'CRYPTO', 'CASH', 'LIABILITY'];
  return types.map(type => {
    const list = assets.value.filter(a => a.type === type);
    const sum = list.reduce((s, i) => s + getDisplayVal(i), 0);
    return { type, list, sum };
  }).filter(g => g.list.length > 0);
});

const isAnyExpanded = computed(() => expandedGroups.value.length > 0);
const toggleAllGroups = () => {
  if (isAnyExpanded.value) expandedGroups.value = [];
  else expandedGroups.value = ['TW', 'US', 'CRYPTO', 'CASH', 'LIABILITY'];
};

const syncToCloud = async () => { 
  if (user.value && autoSync.value) {
    try {
      await setDoc(doc(fdb, "userAssets", user.value.uid), { assets: JSON.parse(JSON.stringify(assets.value)) });
    } catch (e) { console.error("Sync error"); }
  }
};

const toggleAutoSync = () => {
  autoSync.value = !autoSync.value;
  if (autoSync.value) syncToCloud(); 
};

// --- 4. 手勢與 API ---
const handleTouchStart = (e) => { startY.value = e.touches[0].clientY; };
const handleTouchMove = (e) => {
  const diff = e.touches[0].clientY - startY.value;
  if (mainScrollArea.value && mainScrollArea.value.scrollTop <= 0 && diff > 0) {
    pullDistance.value = Math.min(diff * 0.45, 140); 
    if (pullDistance.value > 10) e.preventDefault(); 
  }
};
const handleTouchEnd = () => {
  if (pullDistance.value >= 85) fetchAllPrices();
  else pullDistance.value = 0;
};

const fetchAllPrices = async (isSilent = false) => {
  if (isRefreshing.value) return;
  if (!isSilent) isRefreshing.value = true;
  try {
    const rateRes = await axios.get(`/api/get-price?symbol=USDTWD=X`);
    if (rateRes.data?.price) usdToTwd.value = Number(rateRes.data.price);
    const currentAssets = await db.assets.toArray();
    for (const i of currentAssets) {
      if (['TW','US','CRYPTO'].includes(i.type) && i.symbol) {
        let q = i.symbol.toUpperCase().trim();
        if (i.type==='TW' && !q.includes('.TW')) q += '.TW';
        if (i.type==='CRYPTO' && !q.includes('-USD')) q += '-USD';
        try {
          const res = await axios.get(`/api/get-price?symbol=${q}`);
          if (res.data.price) await db.assets.update(i.id, { price: Number(res.data.price) });
        } catch (e) {}
      }
    }
    const d = new Date();
    lastUpdateDate.value = `${(d.getMonth()+1).toString().padStart(2,'0')}/${d.getDate().toString().padStart(2,'0')}`;
    lastUpdateTime.value = `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
    assets.value = await db.assets.toArray();
    await syncToCloud();
  } finally { setTimeout(() => { isRefreshing.value = false; pullDistance.value = 0; }, 600); }
};

const saveAsset = async () => {
  if (!form.value.name || !form.value.amount) return;
  const cleanAmount = Number(form.value.amount);
  const cleanPrice = Number(form.value.price);
  if (editingId.value) {
    await db.assets.update(editingId.value, { ...form.value, amount: cleanAmount, price: cleanPrice });
  } else {
    const existing = await db.assets.where({ name: form.value.name, type: form.value.type }).first();
    if (existing) {
      await db.assets.update(existing.id, { amount: Number(existing.amount) + cleanAmount, price: cleanPrice });
    } else {
      await db.assets.add({ ...form.value, amount: cleanAmount, price: cleanPrice });
    }
  }
  assets.value = await db.assets.toArray();
  await syncToCloud();
  showModal.value = false;
};

const getLivePrice = async (symbol, type) => {
  if (!symbol || !['TW', 'US', 'CRYPTO'].includes(type)) return;
  isFetchingPrice.value = true;
  let q = symbol.toUpperCase().trim();
  if (type === 'TW' && !q.includes('.TW')) q += '.TW';
  if (type === 'CRYPTO' && !q.includes('-USD')) q += '-USD';
  try {
    const res = await axios.get(`/api/get-price?symbol=${q}`);
    if (res.data.price) {
      currentPriceHint.value = Number(res.data.price);
      form.value.price = Number(res.data.price);
    }
  } catch (e) {} finally { isFetchingPrice.value = false; }
};

watch(() => form.value.symbol, (newS) => {
  if (newS && newS.length >= 2 && ['TW','US','CRYPTO'].includes(form.value.type)) {
    const timer = setTimeout(() => getLivePrice(newS, form.value.type), 1000);
    return () => clearTimeout(timer);
  }
});

const applyPreset = async (p) => {
  form.value.name = p.n; form.value.symbol = p.s;
  showPresetMenu.value = false;
  await getLivePrice(p.s, form.value.type);
};

// --- 5. 圖表邏輯 ---
const getCoord = (p) => [Math.cos(2 * Math.PI * (p - 0.25)), Math.sin(2 * Math.PI * (p - 0.25))];
const getSlices = (data) => {
  if (!data || data.length === 0) return [];
  const valid = data.filter(d => Math.abs(d.val) > 0);
  const total = valid.reduce((s, i) => s + Math.abs(i.val), 0) || 1;
  let curr = 0;
  const colors = ['#22D3EE', '#818CF8', '#F59E0B', '#F43F5E', '#10B981', '#6366F1', '#EC4899'];
  return valid.map((item, idx) => {
    const p = Math.abs(item.val) / total;
    const s = { ...item, p, start: curr, color: colors[idx % 7] };
    curr += p; return s;
  });
};
const chartData1 = computed(() => {
  const g = assets.value.reduce((acc, i) => { acc[i.type] = (acc[i.type] || 0) + Math.abs(getDisplayVal(i)); return acc; }, {});
  return getSlices(Object.keys(g).map(k => ({ label: t.value.types[k], val: g[k] })));
});
const chartData2 = computed(() => getSlices(assets.value.map(i => ({ label: i.name, val: Math.abs(getDisplayVal(i)) })).sort((a,b)=>b.val-a.val)));

onMounted(async () => {
  assets.value = await db.assets.toArray();
  onAuthStateChanged(auth, async (u) => { 
    user.value = u; 
    if (u) {
      googleProvider.setCustomParameters({ prompt: 'select_account' });
      const snap = await getDoc(doc(fdb, "userAssets", u.uid));
      if (snap.exists()) { 
        await db.assets.clear(); 
        await db.assets.bulkAdd(snap.data().assets); 
        assets.value = await db.assets.toArray(); 
      }
    } 
  });
  fetchAllPrices(true);
});
</script>

<template>
  <div class="max-w-md mx-auto h-screen bg-[#050505] text-white flex flex-col font-sans select-none overflow-hidden relative"
       @touchstart="handleTouchStart" @touchmove="handleTouchMove" @touchend="handleTouchEnd">
    
    <div v-show="pullDistance > 2 || isRefreshing" 
         class="fixed left-0 right-0 flex justify-center z-[999999] pointer-events-none" 
         :style="{ top: `-20px`, transform: `translateY(${isRefreshing ? 85 : pullDistance}px)`, opacity: isRefreshing ? 1 : pullDistance / 70 }">
      <div class="bg-[#111] backdrop-blur-3xl p-3 rounded-full border border-cyan-500/40 shadow-2xl">
        <RefreshCw :size="22" :class="{ 'animate-spin': isRefreshing }" class="text-cyan-400" />
      </div>
    </div>

    <header class="pt-[env(safe-area-inset-top)] bg-[#050505] border-b border-white/5 z-[60]">
      <div class="px-6 py-4 flex justify-between items-center h-16">
        <div class="flex-1 text-left">
          <button v-if="!user" @click="googleProvider.setCustomParameters({ prompt: 'select_account' }); signInWithPopup(auth, googleProvider)" class="bg-white text-black px-4 py-1.5 rounded-xl font-black text-[10px] uppercase shadow-lg flex items-center gap-2">
             <svg class="w-3.5 h-3.5" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.66l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 6.31l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
            {{ t.login }}
          </button>
          <div v-else @click="showLogoutConfirm = !showLogoutConfirm" class="inline-flex items-center gap-2 bg-white/5 px-2 py-1 rounded-xl border border-white/10 active:scale-95 cursor-pointer relative">
            <img :src="user.photoURL" class="w-6 h-6 rounded-full border border-white/10">
            <span class="text-[9px] text-gray-400 font-bold uppercase truncate max-w-[80px]">{{ user.displayName }}</span>
            <div v-if="showLogoutConfirm" class="absolute top-full left-0 mt-2 bg-[#1a1a1a] border border-white/10 rounded-xl shadow-2xl p-1 z-[110] min-w-[100px]">
              <button @click.stop="signOut(auth); user=null; showLogoutConfirm=false;" class="flex items-center gap-2 px-4 py-3 text-red-500 text-[10px] font-black uppercase w-full rounded-lg active:bg-white/5"><LogOut :size="14" /> {{ t.logout }}</button>
            </div>
          </div>
        </div>
        <button @click="viewMode = viewMode === 'settings' ? 'list' : 'settings'; tooltip=null;" :class="viewMode === 'settings' ? 'text-cyan-400' : 'text-gray-400'" class="p-2 active:scale-90"><Settings :size="20" /></button>
      </div>
    </header>

    <main ref="mainScrollArea" class="flex-1 overflow-y-auto pb-44 touch-pan-y relative" >
      <div v-if="viewMode !== 'settings'" class="px-6 py-2 bg-[#0a0a0a] border-b border-white/5 flex justify-between items-center text-[10px] font-mono text-gray-600 shrink-0">
        <div class="flex gap-4"><span class="tracking-widest uppercase opacity-70">{{ t.rateLabel }}</span><span class="text-cyan-500 font-bold">1 USD = {{ usdToTwd.toFixed(2) }} TWD</span></div>
        <div class="flex items-center gap-2 opacity-50"><Calendar :size="11" /><span>{{ lastUpdateDate }}</span><Clock :size="11" /><span>{{ lastUpdateTime }}</span></div>
      </div>

      <div v-if="viewMode === 'list'" class="py-8 animate-in fade-in px-6 text-left">
        <section class="mb-6 flex justify-between items-start">
          <div>
            <div class="flex items-center gap-2 mb-1">
              <p class="text-[11px] font-black uppercase text-gray-500 tracking-widest">{{ t.total }}</p>
              <button @click="showAmount = !showAmount" class="text-gray-700 p-1"><component :is="showAmount ? Eye : EyeOff" :size="14" /></button>
            </div>
            <h1 class="text-5xl font-black tracking-tighter text-white">{{ formatValue(totalNetWorth) }}</h1>
          </div>
          <button @click="displayCurr = displayCurr==='TWD'?'USD':'TWD'" :class="displayCurr==='TWD' ? 'bg-cyan-500/10 border-cyan-500/20 text-cyan-400' : 'bg-white/5 border-white/10 text-white'" class="px-3 py-1.5 border rounded-xl text-[10px] font-black uppercase active:scale-90 transition-all">{{ displayCurr }}</button>
        </section>

        <div class="flex justify-end mb-6">
          <button @click="toggleAllGroups" class="flex items-center gap-1.5 px-3.5 py-1.5 bg-white/5 border border-white/10 rounded-full text-[9px] font-black uppercase text-gray-400 active:bg-white/10 transition-all">
            <Layers :size="12" />{{ isAnyExpanded ? t.collapseAll : t.expandAll }}
          </button>
        </div>

        <div class="space-y-6">
          <div v-for="group in groupedAssets" :key="group.type">
            <div @click="expandedGroups.includes(group.type) ? expandedGroups = expandedGroups.filter(g => g !== group.type) : expandedGroups.push(group.type)" class="flex justify-between items-center py-2 cursor-pointer active:opacity-60 transition-all">
              <div class="flex items-center gap-3">
                <div class="w-1 h-4 rounded-full" :class="group.type==='TW'?'bg-emerald-400':group.type==='US'?'bg-blue-400':group.type==='CRYPTO'?'bg-orange-400':group.type==='CASH'?'bg-cyan-400':'bg-red-400'"></div>
                <span class="text-[14px] font-black uppercase text-gray-400 tracking-widest">{{ t.types[group.type] }}</span>
              </div>
              <div class="flex items-center gap-4">
                <span class="text-[14px] font-bold text-gray-200">{{ formatValue(Math.abs(group.sum)) }}</span>
                <ChevronRight :size="16" class="text-gray-700 transition-transform" :class="{ 'rotate-90': expandedGroups.includes(group.type) }" />
              </div>
            </div>
            <div v-if="expandedGroups.includes(group.type)" class="mt-3 space-y-2.5">
              <div v-for="item in group.list" :key="item.id" class="relative group">
                <div @click="db.assets.delete(item.id); assets = assets.filter(a => a.id !== item.id); syncToCloud();" class="absolute inset-0 bg-red-600 rounded-2xl flex justify-end items-center px-8 text-white"><Trash2 :size="18" /></div>
                <div class="relative px-5 py-4 bg-[#0e0e0e] border border-white/[0.05] rounded-2xl flex justify-between items-center transition-transform" :style="{ transform: swipedId === item.id ? 'translateX(-80px)' : 'translateX(0)' }"
                     @touchstart="touchX = $event.touches[0].clientX" 
                     @touchmove="swipedId = (touchX - $event.touches[0].clientX > 60) ? item.id : (touchX - $event.touches[0].clientX < -60 ? null : swipedId)"
                     @click="editingId=item.id; form={...item}; showModal=true">
                  <div class="flex flex-col gap-1">
                    <h3 class="font-bold text-[14px] text-gray-100">{{ item.name }}</h3>
                    <div class="flex items-center gap-2">
                      <span v-if="item.symbol" class="bg-white/5 px-1.5 py-0.5 rounded text-[9px] font-mono text-gray-500 uppercase">{{ item.symbol }}</span>
                      <span class="text-[10px] text-gray-600 font-bold uppercase">
                        {{ item.amount }} {{ (['TW','US'].includes(item.type)) ? t.unitShares : (item.type==='CRYPTO' ? t.unitQty : t.unitCash) }}
                      </span>
                    </div>
                    <p v-if="!['CASH','LIABILITY'].includes(item.type)" class="text-[10px] text-cyan-500/70 font-mono font-bold">{{ t.curPrice }}: {{ formatValue(item.price, 2) }}</p>
                  </div>
                  <p class="font-black text-[15px]" :class="item.type==='LIABILITY'?'text-red-500':'text-white'">{{ formatValue(Math.abs(getDisplayVal(item))) }}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div v-else-if="viewMode === 'charts'" class="space-y-12 px-6 py-12 animate-in fade-in">
        <div v-for="(data, idx) in [chartData1, chartData2]" :key="idx" class="flex flex-col items-center">
          <h2 class="text-[11px] font-black text-gray-500 uppercase tracking-[0.4em] mb-12">{{ idx === 0 ? t.catTitle : t.holdTitle }}</h2>
          <div class="relative w-64 h-64 mb-10">
            <svg viewBox="-1.1 -1.1 2.2 2.2" class="w-full h-full rotate-[-90deg]">
              <path v-for="s in data" :key="s.label" :fill="s.color" :d="`M 0 0 L ${getCoord(s.start)[0]} ${getCoord(s.start)[1]} A 1 1 0 ${s.p > 0.5 ? 1 : 0} 1 ${getCoord(s.start + s.p)[0]} ${getCoord(s.start + s.p)[1]} Z`" @click="tooltip = { ...s, idx }" />
              <circle cx="0" cy="0" r="0.75" fill="#050505" @click="tooltip = null" />
            </svg>
            <div class="absolute inset-0 flex flex-col items-center justify-center text-center px-4 pointer-events-none">
               <div v-if="tooltip && tooltip.idx === idx" class="animate-in zoom-in duration-200">
                  <p class="text-[10px] font-black text-cyan-400 uppercase tracking-widest mb-1">{{ tooltip.label }}</p>
                  <p class="text-lg font-black text-white">{{ formatValue(tooltip.val) }}</p>
               </div>
               <div v-else class="flex flex-col items-center">
                  <span class="text-[10px] font-black text-gray-600 uppercase tracking-widest mb-0.5">{{ displayCurr }}</span>
                  <span class="text-xl font-black text-white w-full truncate">{{ formatValue(totalNetWorth) }}</span>
               </div>
            </div>
          </div>
          <div class="w-full space-y-3 bg-[#0a0a0a] p-5 rounded-3xl border border-white/5">
            <div v-for="s in data" :key="s.label" class="grid grid-cols-[1fr_auto_auto] items-center gap-3 text-[12px]">
              <div class="flex items-center gap-2.5 min-w-0"><div class="w-2 h-2 rounded-full shrink-0" :style="{ backgroundColor: s.color }"></div><span class="font-bold text-gray-300 truncate">{{ s.label }}</span></div>
              <span class="font-black text-white text-right">{{ formatValue(s.val) }}</span>
              <span class="text-[10px] font-black text-gray-600 text-right w-10">{{ (s.p * 100).toFixed(1) }}%</span>
            </div>
          </div>
        </div>
      </div>

      <div v-else-if="viewMode === 'settings'" class="px-6 py-12 animate-in fade-in space-y-8 text-left">
        <h2 class="text-2xl font-black uppercase tracking-tighter">{{ t.settings }}</h2>
        <div class="bg-[#0e0e0e] rounded-3xl border border-white/5 overflow-hidden">
          <div @click="toggleAutoSync" class="p-6 flex justify-between items-center border-b border-white/5 cursor-pointer active:bg-white/5 transition-all">
            <div class="flex flex-col"><span class="text-sm font-bold">{{ t.autoSyncTitle }}</span><span class="text-[10px] text-gray-500">Firebase Cloud Sync</span></div>
            <div class="w-10 h-5 rounded-full relative transition-all" :class="autoSync ? 'bg-cyan-500' : 'bg-gray-800'"><div class="absolute top-1 w-3 h-3 bg-white rounded-full transition-all" :style="{ left: autoSync ? '24px' : '4px' }"></div></div>
          </div>
          <div @click="lang = lang==='zh'?'en':'zh'" class="p-6 flex justify-between items-center border-b border-white/5 cursor-pointer active:bg-white/5 transition-all">
            <div class="flex flex-col"><span class="text-sm font-bold">{{ t.language }}</span><span class="text-[10px] text-gray-500">{{ lang==='zh'?'繁體中文':'English' }}</span></div>
            <Languages :size="20" class="text-gray-500" />
          </div>
          <div class="p-6 flex justify-between items-center">
            <div class="flex flex-col"><span class="text-sm font-bold">App Version</span><span class="text-[10px] text-gray-500">System Stability</span></div>
            <span class="text-xs font-mono text-cyan-400 font-bold">{{ version }}</span>
          </div>
        </div>
      </div>
    </main>

    <nav class="fixed bottom-0 left-0 right-0 pb-10 pt-4 px-10 flex justify-center z-[100] pointer-events-auto">
      <div class="bg-[#121212]/95 backdrop-blur-3xl px-10 py-4 rounded-full border border-white/10 shadow-2xl flex items-center gap-16">
        <button @click="viewMode='list'; tooltip=null;" :class="viewMode === 'list' ? 'text-cyan-400' : 'text-gray-700'"><Search :size="24" /></button>
        <button @click="editingId=null; form={name:'', symbol:'', type:'TW', amount:null, price:1, currency:'TWD'}; currentPriceHint=0; showModal=true" class="bg-cyan-500 text-black w-14 h-14 rounded-full flex items-center justify-center -mt-14 border-[6px] border-[#050505] active:scale-90 shadow-xl"><Plus :size="28" stroke-width="3.5" /></button>
        <button @click="viewMode = viewMode === 'charts' ? 'list' : 'charts'; tooltip=null;" :class="viewMode === 'charts' ? 'text-cyan-400' : 'text-gray-700'"><Wallet :size="24" /></button>
      </div>
    </nav>

    <div v-if="showModal" class="fixed inset-0 bg-black/95 z-[2000] flex items-end">
      <div class="bg-[#161616] w-full p-8 pb-12 rounded-t-[2.5rem] border-t border-white/10 animate-in slide-in-from-bottom-full max-h-[90vh] overflow-y-auto shadow-2xl">
        <div class="flex justify-between items-center mb-8">
          <h2 class="text-xs font-black uppercase text-gray-400 tracking-widest">{{ editingId ? t.modalEdit : t.modalAdd }}</h2>
          <button @click="showModal=false" class="p-2.5 bg-white/5 rounded-full border border-white/10"><X :size="18" /></button>
        </div>
        <div class="space-y-6 text-left">
          <div class="flex bg-black p-1 rounded-2xl gap-1 overflow-x-auto border border-white/5">
            <button v-for="tp in ['TW','US','CRYPTO','CASH','LIABILITY']" :key="tp" @click="form.type=tp; currentPriceHint=0; form.symbol=''; form.currency='TWD';" :class="form.type===tp ? 'bg-white text-black' : 'text-gray-700'" class="flex-1 py-3 px-3 rounded-xl font-black text-[9px] uppercase transition-all">{{ t.types[tp] }}</button>
          </div>
          
          <div v-if="presets[form.type]" class="relative">
            <button @click="showPresetMenu = !showPresetMenu" class="w-full bg-white/5 p-4 rounded-2xl border border-white/10 flex justify-between items-center text-sm font-bold text-gray-400">
              <span>{{ t.selectPreset }}</span><ChevronDown :size="17" :class="{ 'rotate-180': showPresetMenu }" />
            </button>
            <div v-if="showPresetMenu" class="absolute top-full left-0 right-0 z-[2001] mt-2 bg-[#222] border border-white/10 rounded-2xl shadow-2xl max-h-56 overflow-y-auto pointer-events-auto w-full">
              <div v-for="p in presets[form.type]" :key="p.s" @mousedown.prevent="applyPreset(p)" class="p-5 border-b border-white/5 active:bg-cyan-500/20 flex justify-between items-center cursor-pointer">
                <span class="font-bold">{{ p.n }}</span><span class="text-[10px] text-gray-500 font-mono">{{ p.s }}</span>
              </div>
            </div>
          </div>

          <div class="space-y-5">
            <div><p class="text-[10px] font-black text-gray-600 ml-2 mb-1 uppercase tracking-widest">{{ t.labelName }}</p><input v-model="form.name" class="w-full bg-white/5 p-4 rounded-2xl border border-white/10 outline-none text-sm font-bold focus:border-cyan-500/50"></div>
            
            <div v-if="['CASH','LIABILITY'].includes(form.type)" class="flex bg-black p-1 rounded-2xl gap-1 border border-white/5">
              <button v-for="curr in ['TWD','USD']" :key="curr" @click="form.currency=curr" :class="form.currency===curr ? 'bg-gray-700 text-white' : 'text-gray-500'" class="flex-1 py-2.5 rounded-xl font-black text-[10px] transition-all">{{ curr }}</button>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div v-if="!['CASH','LIABILITY'].includes(form.type)">
                <p class="text-[10px] font-black text-gray-600 ml-2 mb-1 uppercase">{{ t.labelSymbol }}</p>
                <input v-model="form.symbol" placeholder="e.g. 2330" class="w-full bg-white/5 p-4 rounded-2xl border border-white/10 outline-none uppercase font-mono text-xs">
              </div>
              <div :class="['CASH','LIABILITY'].includes(form.type)?'col-span-2':''">
                <p class="text-[10px] font-black text-gray-600 ml-2 mb-1 uppercase">
                  {{ form.type === 'CRYPTO' ? t.labelQty : (['CASH','LIABILITY'].includes(form.type) ? t.labelPrice : t.labelAmount) }}
                </p>
                <input v-model.number="form.amount" type="number" class="w-full bg-white/5 p-4 rounded-2xl border border-white/10 outline-none text-sm font-bold">
              </div>
            </div>
            
            <div v-if="!['CASH','LIABILITY'].includes(form.type)" class="bg-black/40 p-5 rounded-3xl border border-white/5 flex items-center justify-between">
               <div class="flex flex-col gap-1">
                 <p class="text-[10px] font-black text-gray-600 uppercase">{{ t.livePriceLabel }}</p>
                 <div v-if="isFetchingPrice" class="flex items-center gap-2 text-cyan-500 animate-pulse"><Loader2 :size="14" class="animate-spin" /><span class="text-xs font-bold">Loading...</span></div>
                 <div v-else-if="currentPriceHint > 0" class="flex items-center gap-2 text-cyan-400"><TrendingUp :size="16" /><span class="text-xl font-black font-mono">{{ currentPriceHint }}</span></div>
                 <div v-else class="text-gray-700 text-xs italic">Enter symbol...</div>
               </div>
               <div class="text-right">
                 <p class="text-[10px] font-black text-gray-600 uppercase mb-1">{{ t.labelPrice }}</p>
                 <input v-model.number="form.price" type="number" step="any" class="w-24 bg-white/5 border border-white/10 rounded-lg p-2 text-right text-sm font-mono text-white outline-none focus:border-cyan-400">
               </div>
            </div>
          </div>

          <div class="flex gap-4">
              <button @click="form = { name: '', symbol: '', type: form.type, amount: null, price: 1, currency: 'TWD' }; currentPriceHint=0" class="w-1/3 py-5 bg-white/5 text-gray-500 rounded-2xl font-black uppercase border border-white/10 flex items-center justify-center gap-2 transition-all"><Eraser :size="16" /><span>{{ t.clear }}</span></button>
              <button @click="saveAsset" class="flex-1 py-5 bg-cyan-500 text-black rounded-2xl font-black active:scale-95 transition-all shadow-[0_5px_20px_rgba(34,211,238,0.3)]">{{ t.save }}</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
* { -webkit-tap-highlight-color: transparent; outline: none; }
.animate-in { animation: fadeIn 0.4s ease-out; }
@keyframes fadeIn { from { opacity: 0; transform: translateY(15px); } to { opacity: 1; transform: translateY(0); } }
html, body { background: #050505; overscroll-behavior-y: none; }
input::-webkit-outer-spin-button, input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
</style>