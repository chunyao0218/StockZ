<script setup>
import { ref, onMounted, computed, watch, nextTick } from 'vue';
import Dexie from 'dexie';
import { 
  Plus, RefreshCw, X, Languages, Eye, EyeOff, Clock, Calendar, Search,
  Loader2, Eraser, TrendingUp, Settings, LayoutDashboard, PieChart, 
  LogOut, Trash2, ChevronRight, Layers, GripVertical, ChevronDown
} from 'lucide-vue-next';
import axios from 'axios';
import Sortable from 'sortablejs'; 
import { 
  auth, googleProvider, db as fdb, signInWithPopup, 
  onAuthStateChanged, signOut, doc, setDoc, getDoc 
} from './firebase';

// --- 1. 狀態與資料庫 ---
const version = "V1.0.3"; 
const lang = ref(localStorage.getItem('lang') || 'zh'); 
const user = ref(null);
const assets = ref([]);
const viewMode = ref('list'); 
const displayCurr = ref('TWD'); 
const showAmount = ref(true); 
const pullDistance = ref(0);
const isRefreshing = ref(false);
const isDragging = ref(false); 
const lastUpdateDate = ref('--/--');
const lastUpdateTime = ref('--:--');
const usdToTwd = ref(Number(localStorage.getItem('lastExRate')) || 32.5); 

const showModal = ref(false);
const editingId = ref(null);
const swipedId = ref(null);
const touchX = ref(0);
const startY = ref(0); 
const isFetchingPrice = ref(false);
const currentPriceHint = ref(0);
const showLogoutConfirm = ref(false);
const showPresetMenu = ref(false);
const presetSearchQuery = ref(''); 
const expandedGroups = ref(['TW', 'US', 'CRYPTO', 'CASH', 'LIABILITY']);
const tooltip = ref(null);
const mainScrollArea = ref(null);

// 自動雲端備份狀態記憶 (預設開啟)
const autoSync = ref(localStorage.getItem('autoSync') === null ? true : localStorage.getItem('autoSync') === 'true');
watch(autoSync, (newVal) => localStorage.setItem('autoSync', newVal.toString()));

const db = new Dexie('StockzDB');
db.version(1010).stores({ assets: '++id, name, symbol, type, amount, price, currency, order' });

const form = ref({ name: '', symbol: '', type: 'TW', amount: null, price: null, currency: 'TWD' });

const t = computed(() => ({
  zh: { 
    total: '淨資產', login: '登入', logout: '登出', save: '儲存', clear: '清除',
    lastUpdate: '更新於', selectPreset: '搜尋熱門標的...', modalAdd: '新增資產', modalEdit: '編輯資產',
    catTitle: '資產比例', holdTitle: '持倉明細', chartTotal: '總額', rateLabel: '即時匯率',
    expandAll: '全部展開', collapseAll: '全部收起', livePriceLabel: '當前市價參考', applyPrice: '套用價格',
    labelName: '名稱', labelSymbol: '股票代碼', labelAmount: '股數', labelQty: '數量', labelPrice: '金額',
    settings: '設定', autoSyncTitle: '自動雲端備份', language: '顯示語言', appVer: '軟體版本',
    curPrice: '價格', unitShares: '股', unitQty: '個', unitCash: '金額',
    syncOn: '已開啟', syncOff: '已關閉',
    types: { TW: '台股', US: '美股', CRYPTO: '加密貨幣', CASH: '流動現金', LIABILITY: '負債' } 
  },
  en: { 
    total: 'Net Worth', login: 'Login', logout: 'Logout', save: 'Save', clear: 'Clear',
    lastUpdate: 'Updated', selectPreset: 'Search Assets...', modalAdd: 'New Asset', modalEdit: 'Edit Asset',
    catTitle: 'Categories', holdTitle: 'Holdings', chartTotal: 'Total', rateLabel: 'Rate',
    expandAll: 'Expand All', collapseAll: 'Collapse All', livePriceLabel: 'Live Price Hint', applyPrice: 'Apply',
    labelName: 'Name', labelSymbol: 'Symbol', labelAmount: 'Shares', labelPrice: 'Price',
    settings: 'Settings', autoSyncTitle: 'Auto Cloud Backup', language: 'Language', appVer: 'Version',
    curPrice: 'Price', unitShares: 'Shares', unitQty: 'Units', unitCash: 'Amt',
    syncOn: 'Enabled', syncOff: 'Disabled',
    types: { TW: 'TW Stocks', US: 'US Stocks', CRYPTO: 'Crypto', CASH: 'Cash', LIABILITY: 'Debt' } 
  }
}[lang.value]));

// --- 2. 豐富的熱門標的 ---
const presets = {
  TW: [
    { n: '台積電', s: '2330' }, { n: '鴻海', s: '2317' }, { n: '聯發科', s: '2454' }, { n: '廣達', s: '2382' }, { n: '元大台灣50', s: '0050' },
    { n: '富邦台50', s: '006208' }, { n: '元大高股息', s: '0056' }, { n: '國泰永續高股息', s: '00878' }, { n: '群益台灣精選高息', s: '00919' }, { n: '復華台灣科技優息', s: '00929' },
    { n: '台達電', s: '2308' }, { n: '日月光', s: '3711' }, { n: '中信金', s: '2891' }, { n: '兆豐金', s: '2886' }, { n: '玉山金', s: '2884' },
    { n: '第一金', s: '2892' }, { n: '合庫金', s: '5880' }, { n: '富邦金', s: '2881' }, { n: '國泰金', s: '2882' }, { n: '台新金', s: '2887' },
    { n: '中華電', s: '2412' }, { n: '台灣大', s: '3045' }, { n: '遠傳', s: '4904' }, { n: '聯電', s: '2303' }, { n: '長榮', s: '2603' },
    { n: '陽明', s: '2609' }, { n: '萬海', s: '2615' }, { n: '中鋼', s: '2002' }, { n: '統一', s: '1216' }, { n: '和泰車', s: '2207' },
    { n: '技嘉', s: '2376' }, { n: '緯創', s: '3231' }, { n: '英業達', s: '2356' }, { n: '仁寶', s: '2324' }, { n: '宏碁', s: '2353' },
    { n: '華碩', s: '2357' }, { n: '南亞', s: '1303' }, { n: '台塑', s: '1301' }, { n: '台化', s: '1326' }, { n: '台塑化', s: '6505' },
    { n: '復華富時不動產', s: '00712' }, { n: '元大美債20年', s: '00679B' }, { n: '國泰20年美債', s: '00687B' }, { n: '元大S&P500', s: '00646' }, { n: '富邦NASDAQ', s: '00662' },
    { n: '世芯-KY', s: '3661' }, { n: '創意', s: '3443' }, { n: '智邦', s: '2345' }, { n: '奇鋐', s: '3017' }, { n: '雙鴻', s: '3324' }
  ],
  US: [
    { n: 'Apple', s: 'AAPL' }, { n: 'Microsoft', s: 'MSFT' }, { n: 'Google', s: 'GOOGL' }, { n: 'Amazon', s: 'AMZN' }, { n: 'NVIDIA', s: 'NVDA' },
    { n: 'Tesla', s: 'TSLA' }, { n: 'Meta', s: 'META' }, { n: 'Berkshire Hathaway', s: 'BRK-B' }, { n: 'Eli Lilly', s: 'LLY' }, { n: 'Broadcom', s: 'AVGO' },
    { n: 'Visa', s: 'V' }, { n: 'JPMorgan', s: 'JPM' }, { n: 'Mastercard', s: 'MA' }, { n: 'Costco', s: 'COST' }, { n: 'Netflix', s: 'NFLX' },
    { n: 'AMD', s: 'AMD' }, { n: 'Intel', s: 'INTC' }, { n: 'TSMC ADR', s: 'TSM' }, { n: 'ASML', s: 'ASML' }, { n: 'Adobe', s: 'ADBE' },
    { n: 'Disney', s: 'DIS' }, { n: 'Nike', s: 'NKE' }, { n: 'Coca-Cola', s: 'KO' }, { n: 'PepsiCo', s: 'PEP' }, { n: 'McDonalds', s: 'MCD' },
    { n: 'Uber', s: 'UBER' }, { n: 'Airbnb', s: 'ABNB' }, { n: 'Coinbase', s: 'COIN' }, { n: 'Palantir', s: 'PLTR' }, { n: 'Snowflake', s: 'SNOW' },
    { n: 'S&P 500 ETF', s: 'VOO' }, { n: 'S&P 500 ETF', s: 'SPY' }, { n: 'Nasdaq 100 ETF', s: 'QQQ' }, { n: 'Nasdaq 100 3X', s: 'TQQQ' }, { n: 'Nasdaq 100 Inv 3X', s: 'SQQQ' },
    { n: 'Total Stock Market', s: 'VTI' }, { n: 'Dividend Appreciation', s: 'VIG' }, { n: 'High Dividend Yield', s: 'VYM' }, { n: 'Schwab Dividend', s: 'SCHD' }, { n: 'Innovation ETF', s: 'ARKK' },
    { n: 'Semiconductor ETF', s: 'SOXX' }, { n: 'Semiconductor 3X', s: 'SOXL' }, { n: 'Global X Lith & Bat', s: 'LIT' }, { n: '20Y Treasury Bond', s: 'TLT' }, { n: 'Gold Trust', s: 'GLD' },
    { n: 'Salesforce', s: 'CRM' }, { n: 'Oracle', s: 'ORCL' }, { n: 'Qualcomm', s: 'QCOM' }, { n: 'Micron', s: 'MU' }, { n: 'Arm Holdings', s: 'ARM' }
  ],
  CRYPTO: [
    { n: 'Bitcoin', s: 'BTC' }, { n: 'Ethereum', s: 'ETH' }, { n: 'Solana', s: 'SOL' }, { n: 'BNB', s: 'BNB' }, { n: 'XRP', s: 'XRP' },
    { n: 'Cardano', s: 'ADA' }, { n: 'Avalanche', s: 'AVAX' }, { n: 'Dogecoin', s: 'DOGE' }, { n: 'Polkadot', s: 'DOT' }, { n: 'Chainlink', s: 'LINK' },
    { n: 'Polygon', s: 'MATIC' }, { n: 'TRON', s: 'TRX' }, { n: 'Shiba Inu', s: 'SHIB' }, { n: 'Litecoin', s: 'LTC' }, { n: 'Bitcoin Cash', s: 'BCH' },
    { n: 'NEAR Protocol', s: 'NEAR' }, { n: 'Uniswap', s: 'UNI' }, { n: 'Pepe', s: 'PEPE' }, { n: 'Kaspa', s: 'KAS' }, { n: 'Optimism', s: 'OP' },
    { n: 'Arbitrum', s: 'ARB' }, { n: 'Sui', s: 'SUI' }, { n: 'Aptos', s: 'APT' }, { n: 'Render', s: 'RNDR' }, { n: 'Fetch.ai', s: 'FET' },
    { n: 'USDT', s: 'USDT' }, { n: 'USDC', s: 'USDC' }, { n: 'Dai', s: 'DAI' }, { n: 'Stacks', s: 'STX' }, { n: 'Cosmos', s: 'ATOM' }
  ]
};

const filteredPresets = computed(() => {
  const list = presets[form.value.type] || [];
  if (!presetSearchQuery.value) return list;
  const q = presetSearchQuery.value.toLowerCase();
  return list.filter(p => p.n.toLowerCase().includes(q) || p.s.toLowerCase().includes(q));
});

// --- 2. 核心 API 抓取邏輯 (徹底解決上櫃失敗問題) ---
const getLivePrice = async () => {
  const symbol = form.value.symbol.toUpperCase().trim();
  const type = form.value.type;
  if (!symbol || !['TW', 'US', 'CRYPTO'].includes(type)) return;

  isFetchingPrice.value = true;
  currentPriceHint.value = 0; 
  
  try {
    if (type === 'TW') {
      const pureCode = symbol.split('.')[0];
      let finalPrice = 0;

      // 序列嘗試 1: 上市 (.TW)
      const resTW = await axios.get(`/api/get-price?symbol=${pureCode}.TW`).catch(() => null);
      if (resTW?.data?.price > 0) {
        finalPrice = resTW.data.price;
      } else {
        // 序列嘗試 2: 上櫃 (.TWO)
        const resTWO = await axios.get(`/api/get-price?symbol=${pureCode}.TWO`).catch(() => null);
        if (resTWO?.data?.price > 0) finalPrice = resTWO.data.price;
      }

      if (finalPrice > 0) {
        currentPriceHint.value = Number(finalPrice);
        form.value.price = Number(finalPrice);
      }
    } else {
      // 美股或加密
      let ticker = symbol;
      if (type === 'CRYPTO' && !ticker.includes('-USD')) ticker += '-USD';
      const res = await axios.get(`/api/get-price?symbol=${ticker}`).catch(() => null);
      if (res?.data?.price > 0) {
        currentPriceHint.value = Number(res.data.price);
        form.value.price = Number(res.data.price);
      }
    }
  } catch (e) {
    console.error("Fetch API error quieted");
  } finally {
    isFetchingPrice.value = false;
  }
};

const applyPreset = async (p) => {
  form.value.name = p.n; form.value.symbol = p.s;
  showPresetMenu.value = false; presetSearchQuery.value = '';
  await getLivePrice(); 
};

const openEditModal = (item) => {
  editingId.value = item.id;
  form.value = { ...item };
  showModal.value = true;
  if (item.symbol) getLivePrice(); // 編輯模式直接刷價格
};

// --- 3. 儲存與累加 ---
const saveAsset = async () => {
  if (!form.value.name) return;
  const cleanAmount = Number(form.value.amount) || 0;
  const cleanPrice = ['CASH','LIABILITY'].includes(form.value.type) ? 1 : (Number(form.value.price) || 0);
  
  if (editingId.value) {
    await db.assets.update(editingId.value, { ...form.value, amount: cleanAmount, price: cleanPrice });
  } else {
    // 累加邏輯：名稱+類型+代號完全一致
    const existing = await db.assets.where({ 
      name: form.value.name, 
      type: form.value.type,
      symbol: form.value.symbol
    }).first();

    if (existing) {
      await db.assets.update(existing.id, { 
        amount: Number(existing.amount) + cleanAmount,
        price: cleanPrice
      });
    } else {
      const maxOrder = assets.value.length > 0 ? Math.max(...assets.value.map(a => a.order || 0)) : 0;
      await db.assets.add({ ...form.value, amount: cleanAmount, price: cleanPrice, order: maxOrder + 1 });
    }
  }
  assets.value = await db.assets.toArray();
  await syncToCloud();
  closeModal();
};

const closeModal = () => {
  showModal.value = false; editingId.value = null; swipedId.value = null;
  currentPriceHint.value = 0; presetSearchQuery.value = '';
  form.value = { name: '', symbol: '', type: 'TW', amount: null, price: null, currency: 'TWD' };
};

// --- 4. 計算與圖表邏輯 (完整保留) ---
const getAssetValues = (item) => {
  const amt = Number(item.amount) || 0;
  const price = Number(item.price) || 0;
  const rate = Number(usdToTwd.value) || 32.5;
  const isUsd = item.currency === 'USD' || item.type === 'US' || item.type === 'CRYPTO';
  const sign = item.type === 'LIABILITY' ? -1 : 1;
  let twdValue = (['CASH', 'LIABILITY'].includes(item.type)) ? (isUsd ? (amt * rate) : amt) : (isUsd ? (amt * price * rate) : (amt * price));
  return { twd: twdValue * sign, usd: (twdValue / rate) * sign };
};

const formatValue = (val, decimals = null) => {
  if (!showAmount.value) return '********';
  const v = isNaN(val) ? 0 : Number(val);
  const d = decimals !== null ? decimals : (displayCurr.value === 'TWD' ? 0 : 2);
  return v.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
};

const totalNetWorthTWD = computed(() => assets.value.reduce((s, i) => s + getAssetValues(i).twd, 0));

const groupedAssets = computed(() => {
  const sorted = [...assets.value].sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
  return ['TW', 'US', 'CRYPTO', 'CASH', 'LIABILITY'].map(type => {
    const list = sorted.filter(a => a.type === type);
    const sumTWD = list.reduce((s, i) => s + getAssetValues(i).twd, 0);
    return { type, label: t.value.types[type], list, sum: displayCurr.value === 'TWD' ? sumTWD : sumTWD / usdToTwd.value };
  }).filter(g => g.list.length > 0);
});

const getCoord = (p) => [Math.cos(2 * Math.PI * (p - 0.25)), Math.sin(2 * Math.PI * (p - 0.25))];
const getSlices = (data) => {
  if (!data || data.length === 0) return [];
  const sorted = [...data].sort((a, b) => Math.abs(b.val) - Math.abs(a.val));
  const validData = sorted.filter(d => Math.abs(d.val) > 0);
  const total = validData.reduce((s, i) => s + Math.abs(i.val), 0) || 1;
  let curr = 0;
  const colors = ['#06B6D4', '#6366F1', '#F59E0B', '#F43F5E', '#10B981', '#EC4899'];
  return validData.map((item, idx) => {
    const p = Math.abs(item.val) / total;
    const s = { ...item, p, start: curr, color: colors[idx % colors.length] };
    curr += p; return s;
  });
};

const chartData1 = computed(() => {
  const g = assets.value.reduce((acc, i) => { acc[i.type] = (acc[i.type] || 0) + Math.abs(getAssetValues(i).twd); return acc; }, {});
  return getSlices(Object.keys(g).map(k => ({ label: t.value.types[k], val: g[k] })));
});
const chartData2 = computed(() => getSlices(assets.value.map(i => ({ label: i.name, val: Math.abs(getAssetValues(i).twd) }))));

// --- 5. 初始化工具與同步 ---
const initSortable = () => {
  nextTick(() => {
    const containers = document.querySelectorAll('.group-draggable-list');
    containers.forEach(el => {
      Sortable.create(el, {
        group: el.dataset.type, animation: 300, handle: '.drag-handle', delay: 150, delayOnTouchOnly: true,
        onEnd: async () => {
          const allRows = Array.from(document.querySelectorAll('.asset-item-row'));
          for (let i = 0; i < allRows.length; i++) {
            const id = Number(allRows[i].dataset.id);
            if (id) await db.assets.update(id, { order: i });
          }
          assets.value = await db.assets.toArray();
          await syncToCloud();
        }
      });
    });
  });
};
watch([lang, viewMode], () => { if (viewMode.value === 'list') initSortable(); });

const fetchAllPrices = async (isSilent = false) => {
  if (isRefreshing.value) return;
  if (!isSilent) isRefreshing.value = true;
  try {
    const rateRes = await axios.get(`/api/get-price?symbol=USDTWD=X`).catch(() => null);
    if (rateRes?.data?.price) { usdToTwd.value = Number(rateRes.data.price); localStorage.setItem('lastExRate', usdToTwd.value); }
    
    const currentAssets = await db.assets.toArray();
    for (const i of currentAssets) {
      if (['TW','US','CRYPTO'].includes(i.type) && i.symbol) {
        let ticker = i.symbol.toUpperCase().trim();
        // 初始化時也要序列接力
        if (i.type === 'TW') {
          const pure = ticker.split('.')[0];
          let res = await axios.get(`/api/get-price?symbol=${pure}.TW`).catch(() => null);
          if (!res?.data?.price) res = await axios.get(`/api/get-price?symbol=${pure}.TWO`).catch(() => null);
          if (res?.data?.price) await db.assets.update(i.id, { price: Number(res.data.price) });
        } else {
          const q = (i.type === 'CRYPTO' && !ticker.includes('-USD')) ? ticker + '-USD' : ticker;
          const res = await axios.get(`/api/get-price?symbol=${q}`).catch(() => null);
          if (res?.data?.price) await db.assets.update(i.id, { price: Number(res.data.price) });
        }
      }
    }
    assets.value = await db.assets.toArray();
    const d = new Date();
    lastUpdateDate.value = `${(d.getMonth()+1).toString().padStart(2,'0')}/${d.getDate().toString().padStart(2,'0')}`;
    lastUpdateTime.value = `${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`;
    await syncToCloud();
  } finally { isRefreshing.value = false; pullDistance.value = 0; }
};

const syncToCloud = async () => { if (user.value && autoSync.value) { await setDoc(doc(fdb, "userAssets", user.value.uid), { assets: JSON.parse(JSON.stringify(assets.value)) }); } };

onMounted(async () => {
  assets.value = await db.assets.toArray();
  initSortable();
  onAuthStateChanged(auth, async (u) => { 
    user.value = u; 
    if (u) {
      const snap = await getDoc(doc(fdb, "userAssets", u.uid)).catch(() => null);
      if (snap?.exists()) { await db.assets.clear(); await db.assets.bulkAdd(snap.data().assets); assets.value = await db.assets.toArray(); initSortable(); }
    } 
  });
  fetchAllPrices(true);
});

const toggleAllGroups = () => { expandedGroups.value = expandedGroups.value.length > 0 ? [] : ['TW', 'US', 'CRYPTO', 'CASH', 'LIABILITY']; };
</script>

<template>
  <div class="max-w-sm mx-auto h-screen bg-[#050505] text-white flex flex-col font-sans select-none overflow-hidden relative"
       @touchstart="startY = $event.touches[0].clientY" 
       @touchmove="pullDistance = (mainScrollArea?.scrollTop <= 0 && !isDragging && !isRefreshing) ? Math.min(($event.touches[0].clientY - startY) * 0.4, 120) : 0" 
       @touchend="pullDistance >= 80 ? fetchAllPrices() : (pullDistance = 0)">
    
    <div v-show="pullDistance > 5 || isRefreshing" class="fixed left-0 right-0 flex justify-center z-[999]" :style="{ transform: `translateY(${isRefreshing ? 80 : pullDistance}px)` }">
      <div class="bg-[#111] p-2.5 rounded-full border border-white/10 shadow-2xl"><RefreshCw :size="18" :class="{'animate-spin':isRefreshing}" class="text-cyan-400"/></div>
    </div>

    <header class="pt-[env(safe-area-inset-top)] bg-[#050505] border-b border-white/5 z-[60]">
      <div class="px-5 py-3 flex justify-between items-center h-14">
        <div class="flex-1 text-left flex items-center gap-2">
            <div v-if="user" @click="showLogoutConfirm = !showLogoutConfirm" class="inline-flex items-center gap-2 bg-white/5 px-2 py-1 rounded-xl border border-white/10 relative cursor-pointer active:scale-95 transition-transform">
              <img :src="user.photoURL" class="w-5 h-5 rounded-full border border-white/20">
              <span class="text-[9px] text-gray-400 font-black uppercase truncate max-w-[65px] tracking-tighter">{{ user.displayName }}</span>
              <div v-if="showLogoutConfirm" class="absolute top-full left-0 mt-2 bg-[#1a1a1a] border border-white/10 rounded-xl p-1 z-[110] min-w-[90px] shadow-2xl animate-in zoom-in duration-150">
                <button @click.stop="signOut(auth); user=null; showLogoutConfirm=false;" class="text-red-500 text-[10px] font-black p-2 w-full active:bg-white/5 rounded-lg flex items-center gap-2 justify-center"><LogOut :size="12" /> {{ t.logout }}</button>
              </div>
            </div>
            <button v-else @click="signInWithPopup(auth, googleProvider)" class="bg-white/5 border border-white/10 text-white px-3 py-1.5 rounded-xl font-black text-[10px] uppercase flex items-center gap-2 active:scale-95 transition-all">
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.66l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 6.31l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
              {{ t.login }}
            </button>
        </div>
        <button @click="viewMode = viewMode === 'settings' ? 'list' : 'settings'" :class="viewMode === 'settings' ? 'text-cyan-400' : 'text-gray-400'" class="p-2 active:scale-90 transition-all"><Settings :size="18" /></button>
      </div>
    </header>

    <main ref="mainScrollArea" class="flex-1 overflow-y-auto pb-44 touch-pan-y relative" >
      <div v-if="viewMode !== 'settings'" class="px-5 py-2 bg-[#0a0a0a] border-b border-white/5 flex justify-between items-center text-[9px] font-mono text-gray-500 tracking-tighter">
        <div class="flex gap-4"><span>{{ t.rateLabel }}</span><span class="text-cyan-500 font-bold">1 USD = {{ usdToTwd.toFixed(2) }} TWD</span></div>
        <div class="flex items-center gap-2 opacity-50"><Calendar :size="10" /><span>{{ lastUpdateDate }}</span><Clock :size="10" /><span>{{ lastUpdateTime }}</span></div>
      </div>

      <div v-if="viewMode === 'list'" class="py-6 animate-in fade-in px-5 text-left">
        <section class="mb-8 flex justify-between items-end">
          <div>
            <div class="flex items-center gap-2 mb-1">
              <p class="text-[10px] font-black uppercase text-gray-600 tracking-widest">{{ t.total }}</p>
              <button @click="showAmount = !showAmount" class="text-gray-700 p-1"><component :is="showAmount ? Eye : EyeOff" :size="12" /></button>
            </div>
            <h1 class="text-4xl font-black tracking-tighter">{{ formatValue(totalNetWorthTWD / (displayCurr === 'TWD' ? 1 : usdToTwd)) }}</h1>
          </div>
          <button @click="displayCurr = displayCurr==='TWD'?'USD':'TWD'" :class="displayCurr==='TWD' ? 'bg-cyan-500/10 border-cyan-500/20 text-cyan-400' : 'bg-white/5 border-white/10 text-white'" class="px-3 py-1.5 border rounded-xl text-[8px] font-black uppercase active:scale-90 transition-all">{{ displayCurr }}</button>
        </section>

        <div class="flex justify-end mb-4">
          <button @click="toggleAllGroups()" class="flex items-center gap-1.5 px-3 py-1.5 bg-white/5 border border-white/10 rounded-full text-[8px] font-black uppercase text-gray-500 active:bg-white/10 transition-all">
            <Layers :size="10" />{{ expandedGroups.length > 0 ? t.collapseAll : t.expandAll }}
          </button>
        </div>

        <div class="space-y-6">
          <div v-for="group in groupedAssets" :key="group.type">
            <div @click="expandedGroups.includes(group.type) ? expandedGroups = expandedGroups.filter(g => g !== group.type) : expandedGroups.push(group.type)" class="flex justify-between items-center py-1 cursor-pointer">
              <div class="flex items-center gap-2.5">
                <div class="w-1 h-5 rounded-full" :class="group.type==='TW'?'bg-emerald-400':group.type==='US'?'bg-blue-400':group.type==='CRYPTO'?'bg-orange-400':group.type==='CASH'?'bg-cyan-400':'bg-red-400'"></div>
                <span class="text-[14px] font-bold text-gray-400 uppercase tracking-widest">{{ group.label }}</span>
              </div>
              <ChevronRight :size="14" class="text-gray-800 transition-transform" :class="{ 'rotate-90': expandedGroups.includes(group.type) }" />
            </div>
            
            <div v-if="expandedGroups.includes(group.type)" :data-type="group.type" class="group-draggable-list mt-3 space-y-3 min-h-[5px]">
              <div v-for="item in group.list" :key="item.id" :data-id="item.id" class="asset-item-row relative group">
                <div v-if="swipedId === item.id" class="absolute inset-0 flex justify-end items-center px-8 z-0"><Trash2 :size="18" class="text-red-600" /></div>
                
                <div @click="openEditModal(item)"
                     @touchstart="touchX = $event.touches[0].clientX" 
                     @touchmove="swipedId = (touchX - $event.touches[0].clientX > 60) ? item.id : (touchX - $event.touches[0].clientX < -30 ? null : swipedId)"
                     class="relative z-10 px-5 py-4 bg-[#0e0e0e] border border-white/[0.04] rounded-[1.2rem] flex justify-between items-center transition-all active:bg-cyan-500/5"
                     :style="{ transform: swipedId === item.id ? 'translateX(-80px)' : 'translateX(0)' }">
                  <div class="flex items-center gap-3">
                    <div class="drag-handle text-gray-800 p-2 active:text-cyan-500 cursor-grab"><GripVertical :size="14" /></div>
                    <div class="text-left flex flex-col">
                      <h3 class="font-bold text-[15px] text-gray-100">{{ item.name }}</h3>
                      <div class="flex flex-col">
                        <div class="flex items-center gap-2 text-[10px] font-bold uppercase">
                          <span class="bg-cyan-900/20 text-cyan-400/80 px-1.5 py-0.5 rounded font-mono tracking-tighter">{{ item.symbol || item.currency || 'TWD' }}</span>
                          <span class="text-gray-600">{{ item.amount }} {{ (['TW','US'].includes(item.type)) ? t.unitShares : (item.type==='CRYPTO' ? t.unitQty : t.unitCash) }}</span>
                        </div>
                        <p v-if="!['CASH','LIABILITY'].includes(item.type)" class="text-[9px] text-cyan-400/80 font-bold mt-0.5">{{ t.curPrice }}：{{ formatValue(item.price, 2, true) }}</p>
                      </div>
                    </div>
                  </div>
                  <div class="text-right">
                    <p class="font-black text-[18px]" :class="item.type==='LIABILITY'?'text-red-500':'text-white'">{{ formatValue(Math.abs(displayCurr === 'TWD' ? getAssetValues(item).twd : getAssetValues(item).usd)) }}</p>
                  </div>
                </div>
                <div v-if="swipedId === item.id" @click="db.assets.delete(item.id); assets = assets.filter(a => a.id !== item.id); syncToCloud();" class="absolute inset-y-0 right-0 w-20 z-20 cursor-pointer"></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div v-else-if="viewMode === 'charts'" class="px-5 py-8 animate-in fade-in flex flex-col items-center" @click.self="tooltip = null">
        <div v-for="(data, idx) in [chartData1, chartData2]" :key="idx" class="flex flex-col items-center w-full mb-16 last:mb-0">
          <h2 class="text-gray-600 font-black uppercase text-[10px] tracking-[0.4em] mb-10">{{ idx === 0 ? t.catTitle : t.holdTitle }}</h2>
          <div class="relative w-56 h-56 mb-12 flex items-center justify-center">
            <svg viewBox="-1.1 -1.1 2.2 2.2" class="w-full h-full rotate-[-90deg] absolute drop-shadow-2xl" @click.self="tooltip = null">
              <path v-for="s in data" :key="s.label" :fill="s.color" :d="`M 0 0 L ${getCoord(s.start)[0]} ${getCoord(s.start)[1]} A 1 1 0 ${s.p > 0.5 ? 1 : 0} 1 ${getCoord(s.start + s.p)[0]} ${getCoord(s.start + s.p)[1]} Z`" class="transition-all hover:opacity-80" @click.stop="tooltip = { ...s, idx }" />
              <circle cx="0" cy="0" r="0.8" fill="#050505" @click.stop="tooltip = null" style="cursor:pointer" />
            </svg>
            <div class="z-10 pointer-events-none text-center flex flex-col items-center">
                <div v-if="tooltip && tooltip.idx === idx" class="animate-in zoom-in duration-200">
                    <p class="text-[9px] font-black text-cyan-400 uppercase tracking-widest mb-1">{{ tooltip.label }}</p>
                    <p class="text-lg font-black text-white">{{ formatValue(tooltip.val) }}</p>
                </div>
                <div v-else class="flex flex-col items-center">
                    <span class="text-[9px] font-black text-gray-700 uppercase mb-1">{{ displayCurr }}</span>
                    <span class="text-xl font-black text-white tracking-tighter">{{ formatValue(totalNetWorthTWD / (displayCurr === 'TWD' ? 1 : usdToTwd)) }}</span>
                </div>
            </div>
          </div>
          <div class="w-full space-y-2.5 bg-white/[0.02] p-5 rounded-[2rem] border border-white/[0.05] shadow-2xl">
            <div v-for="s in data" :key="s.label" class="grid grid-cols-[1fr_auto_45px] items-center gap-4 text-[12px]">
              <div class="flex items-center gap-3 min-w-0"><div class="w-1.5 h-1.5 rounded-full shrink-0 shadow-[0_0_8px_currentColor]" :style="{ backgroundColor: s.color, color: s.color }"></div><span class="font-bold text-gray-400 truncate">{{ s.label }}</span></div>
              <span class="font-mono font-black text-white text-right">{{ formatValue(s.val) }}</span>
              <span class="font-mono text-[10px] font-bold text-gray-700 text-right">{{ (s.p * 100).toFixed(1) }}%</span>
            </div>
          </div>
        </div>
      </div>

      <div v-else-if="viewMode === 'settings'" class="px-5 py-8 space-y-6 text-left animate-in fade-in">
        <h2 class="text-2xl font-black uppercase tracking-tighter px-2">{{ t.settings }}</h2>
        <div class="bg-[#0e0e0e] rounded-[2rem] border border-white/5 overflow-hidden shadow-2xl">
          <div @click="autoSync = !autoSync" class="p-6 flex justify-between items-center border-b border-white/5 cursor-pointer active:bg-white/5 transition-all">
            <div class="flex flex-col"><span class="text-[14px] font-bold">{{ t.autoSyncTitle }}</span><span class="text-[10px] text-gray-500 uppercase font-black">{{ autoSync ? t.syncOn : t.syncOff }}</span></div>
            <div class="w-10 h-5 rounded-full relative transition-all" :class="autoSync ? 'bg-cyan-500' : 'bg-gray-800'"><div class="absolute top-1 w-3 h-3 bg-white rounded-full transition-all" :style="{ left: autoSync ? '24px' : '4px' }"></div></div>
          </div>
          <div @click="lang = lang==='zh'?'en':'zh'; localStorage.setItem('lang', lang)" class="p-6 flex justify-between items-center border-b border-white/5 cursor-pointer active:bg-white/5 transition-all">
            <div class="flex flex-col"><span class="text-[14px] font-bold">{{ t.language }}</span><span class="text-[10px] text-gray-500 uppercase font-black">{{ lang==='zh'?'繁體中文':'English' }}</span></div>
            <Languages :size="18" class="text-gray-600" />
          </div>
          <div class="p-6 flex justify-between items-center px-6"><span class="text-[14px] font-bold text-gray-400">{{ t.appVer }}</span><span class="text-[10px] font-mono text-cyan-500 font-black bg-cyan-500/10 px-2 py-1 rounded-lg">{{ version }}</span></div>
        </div>
      </div>
    </main>

    <nav class="fixed bottom-0 left-0 right-0 pb-10 pt-4 px-10 flex justify-center z-[100] pointer-events-auto">
      <div class="bg-[#121212]/95 backdrop-blur-3xl px-10 py-3 rounded-full border border-white/10 shadow-2xl flex items-center gap-16">
        <button @click="viewMode='list'; tooltip=null;" :class="viewMode === 'list' ? 'text-cyan-400' : 'text-gray-700'"><LayoutDashboard :size="22" /></button>
        <button @click="editingId=null; form={name:'', symbol:'', type:'TW', amount:0, price:null, currency:'TWD'}; showModal=true" class="bg-cyan-500 text-black w-12 h-12 rounded-full flex items-center justify-center -mt-12 border-[5px] border-[#050505] active:scale-90 shadow-xl transition-all shadow-cyan-500/20"><Plus :size="24" stroke-width="3.5" /></button>
        <button @click="viewMode='charts'; tooltip=null;" :class="viewMode === 'charts' ? 'text-cyan-400' : 'text-gray-700'"><PieChart :size="22" /></button>
      </div>
    </nav>

    <div v-if="showModal" class="fixed inset-0 bg-black/95 z-[2000] flex items-end">
      <div class="bg-[#161616] w-full p-6 pb-12 rounded-t-[2.5rem] border-t border-white/10 animate-in slide-in-from-bottom-full max-h-[90vh] overflow-y-auto shadow-2xl">
        <div class="flex justify-between items-center mb-6">
          <h2 class="text-[10px] font-black uppercase text-gray-500 tracking-widest">{{ editingId ? t.modalEdit : t.modalAdd }}</h2>
          <button @click="closeModal" class="p-2 bg-white/5 rounded-full active:scale-90"><X :size="16" /></button>
        </div>
        <div class="space-y-5 text-left">
          <div class="flex bg-black p-1 rounded-2xl gap-1 border border-white/5 overflow-x-auto">
            <button v-for="tp in ['TW','US','CRYPTO','CASH','LIABILITY']" :key="tp" @click="form.type=tp; form.currency='TWD'; form.symbol='';" :class="form.type===tp ? 'bg-white text-black' : 'text-gray-700'" class="flex-1 py-3 px-2 rounded-xl font-black text-[9px] uppercase transition-all shrink-0">{{ t.types[tp] }}</button>
          </div>
          
          <div v-if="presets[form.type]" class="relative z-[2002]">
            <div class="relative">
              <input v-model="presetSearchQuery" @focus="showPresetMenu = true" :placeholder="t.selectPreset" class="w-full bg-white/5 p-4 pl-11 rounded-2xl border border-white/10 outline-none text-sm font-bold text-white focus:border-cyan-500/40">
              <Search :size="16" class="absolute left-4 top-4 text-gray-500" />
              <button @click="showPresetMenu = !showPresetMenu" class="absolute right-4 top-4 text-gray-500"><ChevronDown :size="17" :class="{ 'rotate-180': showPresetMenu }" /></button>
            </div>
            <div v-if="showPresetMenu" class="absolute top-full left-0 right-0 z-[2003] mt-2 bg-[#222] border border-white/10 rounded-2xl shadow-2xl max-h-56 overflow-y-auto">
              <div v-for="p in filteredPresets" :key="p.s" @click="applyPreset(p)" class="p-4 border-b border-white/5 active:bg-cyan-500/20 flex justify-between items-center">
                <span class="font-bold text-sm text-white">{{ p.n }}</span><span class="text-[10px] text-gray-500 font-mono">{{ p.s }}</span>
              </div>
            </div>
          </div>

          <div class="space-y-4">
            <div v-if="!['CASH','LIABILITY'].includes(form.type)">
                <p class="text-[9px] font-black text-gray-600 ml-2 uppercase tracking-widest">{{ t.labelSymbol }}</p>
                <input v-model="form.symbol" @blur="getLivePrice" placeholder="代號" class="w-full bg-white/5 p-4 rounded-2xl border border-white/10 outline-none uppercase font-mono text-sm focus:border-cyan-500/50">
            </div>
            <div><p class="text-[9px] font-black text-gray-600 ml-2 mb-1 uppercase">{{ t.labelName }}</p><input v-model="form.name" class="w-full bg-white/5 p-4 rounded-2xl border border-white/10 outline-none text-sm font-bold focus:border-cyan-500/30"></div>
            <div v-if="['CASH','LIABILITY'].includes(form.type)" class="flex bg-black p-1 rounded-2xl gap-1 border border-white/5">
              <button v-for="curr in ['TWD','USD']" :key="curr" @click="form.currency=curr" :class="form.currency===curr ? 'bg-gray-700 text-white' : 'text-gray-500'" class="flex-1 py-2.5 rounded-xl font-black text-[10px] transition-all">{{ curr }}</button>
            </div>
            <div class="grid grid-cols-2 gap-4">
                <div :class="['CASH','LIABILITY'].includes(form.type)?'col-span-2':''">
                  <p class="text-[9px] font-black text-gray-600 ml-2 mb-1 uppercase">{{ (['TW','US'].includes(form.type)) ? t.labelAmount : (form.type==='CRYPTO' ? t.labelQty : t.unitCash) }}</p>
                  <input v-model.number="form.amount" type="number" class="w-full bg-white/5 p-4 rounded-2xl border border-white/10 outline-none text-sm font-bold focus:border-cyan-500/50">
                </div>
                <div v-if="!['CASH','LIABILITY'].includes(form.type)">
                  <p class="text-[9px] font-black text-gray-600 ml-2 mb-1 uppercase">{{ t.curPrice }}</p>
                  <div class="relative"><input v-model.number="form.price" type="number" step="any" class="w-full bg-white/5 p-4 rounded-2xl border border-white/10 outline-none text-sm font-mono focus:border-cyan-400">
                  <div v-if="isFetchingPrice" class="absolute right-3 top-4 text-cyan-500 animate-spin"><Loader2 :size="14" /></div></div>
                </div>
            </div>
            <div v-if="!['CASH','LIABILITY'].includes(form.type)" class="bg-black/40 p-4 rounded-2xl border border-white/5 flex items-center justify-between animate-in zoom-in duration-300">
               <div class="flex flex-col gap-1 text-left">
                 <p class="text-[8px] font-black text-gray-600 uppercase">{{ t.livePriceLabel }}</p>
                 <div v-if="isFetchingPrice" class="flex items-center gap-2 text-cyan-500 animate-pulse"><Loader2 :size="14" class="animate-spin" /></div>
                 <div v-else-if="currentPriceHint > 0" class="flex items-center gap-2 text-cyan-400"><TrendingUp :size="16" /><span class="text-lg font-black font-mono">{{ currentPriceHint }}</span></div>
                 <div v-else class="text-gray-700 text-[10px] font-bold tracking-widest">---</div>
               </div>
               <button @click="form.price = currentPriceHint" v-if="currentPriceHint > 0" class="bg-cyan-500/10 text-cyan-400 px-3 py-1.5 rounded-lg text-[9px] font-black uppercase border border-cyan-500/20 active:scale-95 transition-all">{{ t.applyPrice }}</button>
            </div>
          </div>
          <div class="flex gap-4 pt-4">
              <button @click="form = { name: '', symbol: '', type: form.type, amount: 0, price: null, currency: 'TWD' }; presetSearchQuery='';" class="w-1/3 py-5 bg-white/5 text-gray-500 rounded-2xl font-black border border-white/10 uppercase transition-all flex items-center justify-center gap-2 active:bg-white/10"><Eraser :size="16" /><span>{{ t.clear }}</span></button>
              <button @click="saveAsset" class="flex-1 py-5 bg-cyan-500 text-black rounded-2xl font-black uppercase shadow-xl active:scale-95 transition-all shadow-cyan-500/20">{{ t.save }}</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
* { -webkit-tap-highlight-color: transparent; }
.sortable-ghost { opacity: 0.15; background: #22d3ee !important; border-radius: 1.2rem; }
.sortable-chosen { background: rgba(34, 211, 238, 0.05) !important; transform: scale(1.02); z-index: 100; }
.animate-in { animation: fadeIn 0.3s ease-out; }
@keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
html, body { background: #050505; overscroll-behavior-y: none; }
input::-webkit-outer-spin-button, input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
.drag-handle { cursor: grab; padding: 10px; margin: -10px; }
.drag-handle:active { cursor: grabbing; }
</style>