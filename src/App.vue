<script setup>
import { ref, onMounted, computed, watch, nextTick } from 'vue';
import Dexie from 'dexie';
import { 
  Plus, RefreshCw, X, Languages, Eye, EyeOff, Clock, Calendar, Search,
  Loader2, Eraser, TrendingUp, Settings, LayoutDashboard, PieChart, Download, Upload,
  LogOut, Trash2, ChevronLeft, ChevronRight, Layers, GripVertical, ChevronDown
} from 'lucide-vue-next';
import axios from 'axios';
import Sortable from 'sortablejs'; 
import { 
  auth, googleProvider, db as fdb, signInWithPopup, 
  onAuthStateChanged, signOut, doc, setDoc, getDoc, deleteDoc
} from './firebase';
import { presets } from './presets.js';

// ==========================================
// 1. 應用狀態與全域變數 (State & Global Vars)
// ==========================================
const version = "V1.2.0"; 
const lang = ref(localStorage.getItem('lang') || 'zh'); 
const user = ref(null);
const assets = ref([]);
const lastFetchTime = ref(Number(localStorage.getItem('lastFetchTime')) || 0);
const usdToTwd = ref(Number(localStorage.getItem('lastExRate')) || 32.5); 

// 自動雲端備份狀態記憶 (預設開啟)
const autoSync = ref(localStorage.getItem('autoSync') === null ? true : localStorage.getItem('autoSync') === 'true');
watch(autoSync, (newVal) => {
  localStorage.setItem('autoSync', newVal.toString());
  if (newVal) syncToCloud(); // 重新開啟時立刻備份
});

// 報酬率模式記憶 (預設關閉)
const showReturnRate = ref(localStorage.getItem('showReturnRate') === 'true');
watch(showReturnRate, (newVal) => localStorage.setItem('showReturnRate', newVal.toString()));

const returnColorMode = ref(localStorage.getItem('returnColorMode') || 'tw');
watch(returnColorMode, (newVal) => localStorage.setItem('returnColorMode', newVal));

// ==========================================
// 2. UI 顯示狀態 (UI States)
// ==========================================
const viewMode = ref('list'); // 'list' | 'charts' | 'settings'
const displayCurr = ref('TWD'); // 當前顯示幣別
const totalDisplayMode = ref(localStorage.getItem('totalDisplayMode') || 'net'); // 'net' | 'assets' | 'liabilities'
watch(totalDisplayMode, (newVal) => localStorage.setItem('totalDisplayMode', newVal));
const showAmount = ref(true);   // 是否顯示金額 (隱私模式)
const isRefreshing = ref(false);// 重新整理狀態
const isFetchingPrices = ref(false);
const isDragging = ref(false);  // 是否正在拖曳
const lastUpdateDate = ref(localStorage.getItem('lastUpdateDate') || '--/--');
const lastUpdateTime = ref(localStorage.getItem('lastUpdateTime') || '--:--');

// 手勢與互動狀態
const pullDistance = ref(0);
const touchX = ref(0);
const startY = ref(0); 
const swipedId = ref(null);

// 彈窗與選單狀態
const showModal = ref(false);
const editingId = ref(null);
const showLogoutConfirm = ref(false);
const showPresetMenu = ref(false);
const authReady = ref(false);
const expandedGroups = ref(['TW', 'US', 'CRYPTO', 'CASH', 'LIABILITY']);
const tooltip = ref(null);
const mainScrollArea = ref(null);
const fileInput = ref(null);
const showClearModal = ref(false);
const showReturnColorModal = ref(false);
const customStartDate = ref(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10));
const customEndDate = ref(new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10));

// 圖表分頁與歷史紀錄狀態
const currentChartTab = ref('cat'); // 'cat' | 'holdings' | 'trend'
const trendView = ref('line'); // 'line' | 'calendar'
const historyRange = ref('30d'); // '7d' | '30d' | '1y' | 'all'
const historyData = ref([]);
const chartHoverIdx = ref(null);
const calendarMonth = ref(new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 7));
const showCalendarPicker = ref(false);
const calendarPickerYear = ref(Number(calendarMonth.value.slice(0, 4)));
const selectedCalendarRecord = ref(null);

// 表單狀態
const form = ref({ name: '', symbol: '', type: 'TW', amount: null, price: null, cost: null, currency: 'TWD' });
const isFetchingPrice = ref(false);
const currentPriceHint = ref(0);
const presetSearchQuery = ref(''); 
const selectedPresetLabel = ref('');

// ==========================================
// 3. 資料庫初始化 (Local DB)
// ==========================================
const db = new Dexie('StockzDB');
db.version(1010).stores({ assets: '++id, name, symbol, type, amount, price, currency, order' });
db.version(1011).stores({ 
  assets: '++id, name, symbol, type, amount, price, currency, order',
  history: '++id, date, netWorth'
});

// ==========================================
// 4. 多國語系 (i18n)
// ==========================================
const t = computed(() => ({
  zh: { 
    total: '淨資產', totalNet: '淨資產', totalAssets: '資產', totalLiabilities: '負債', login: '登入', logout: '登出', save: '儲存', clear: '清除',
    lastUpdate: '更新於', selectPreset: '搜尋熱門標的或股票代號...', modalAdd: '新增資產', modalEdit: '編輯資產',
    catTitle: '資產比例', holdTitle: '持倉明細', trendTitle: '淨資產變化', chartTotal: '總額', rateLabel: '即時匯率',
    expandAll: '全部展開', collapseAll: '全部收起', livePriceLabel: '當前市價參考', applyPrice: '套用價格',
    labelName: '名稱', labelSymbol: '股票代號', labelAmount: '股數', labelQty: '數量', labelPrice: '金額',
    settings: '設定', autoSyncTitle: '自動雲端備份', language: '顯示語言', appVer: '軟體版本', cancel: '取消', confirm: '確定',
    clearLocal: '清除 APP 資料', clearCloud: '清除 Google 雲端資料',
    exportData: '匯出資料', importData: '匯入資料',
    dataManagement: '資料管理 (匯入/匯出)', clearManagement: '清除資料',
    cloudCleared: '已成功清除雲端資料，並為您關閉「自動雲端備份」以防資料再次上傳。', cloudClearFailed: '清除雲端資料失敗，請檢查網路連線或權限。',
    importSuccess: '資料匯入成功！', importFailed: '匯入失敗，請確認檔案格式', invalidFile: '無效的備份檔案',
    confirmClearLocal: '確定要清除 APP 內的所有資產與歷史資料嗎？此動作無法復原。', confirmClearCloud: '確定要清除所有雲端與本地資料，並登出帳號嗎？此動作無法復原。',
    curPrice: '市價', avgPrice: '均價', unitShares: '股', unitQty: '個', unitCash: '金額',
    syncOn: '已開啟', syncOff: '已關閉',
    range7d: '7天', range30d: '30天', range90d: '90天', range1y: '1年', rangeall: '全部', rangecustom: '自訂',
    lineView: '折線', calendarView: '日曆', weekdaySun: '日', weekdayMon: '一', weekdayTue: '二', weekdayWed: '三', weekdayThu: '四', weekdayFri: '五', weekdaySat: '六',
    noDailyRecord: '無紀錄', monthChange: '本月變化', pickMonth: '選擇月份', unitLabel: '單位',
    grossAssets: '總資產', grossLiabilities: '總負債', netAssetRatio: '淨資產', debtRatio: '負債比',
    returnRateMode: '報酬率模式', returnColorTitle: '漲跌顏色設定', returnColorTW: '紅漲綠跌', returnColorUS: '綠漲紅跌', costLabel: '總成本', returnRate: '報酬率',
    currentValue: '投資現值', totalCost: '總成本', estROI: '預估報酬',
    types: { TW: '台股', US: '美股', CRYPTO: '加密貨幣', CASH: '流動現金', LIABILITY: '負債' } 
  },
  en: { 
    total: 'Net Worth', totalNet: 'Net Worth', totalAssets: 'Assets', totalLiabilities: 'Debt', login: 'Login', logout: 'Logout', save: 'Save', clear: 'Clear',
    lastUpdate: 'Updated', selectPreset: 'Search assets or ticker...', modalAdd: 'New Asset', modalEdit: 'Edit Asset',
    catTitle: 'Categories', holdTitle: 'Holdings', trendTitle: 'Net Worth Trend', chartTotal: 'Total', rateLabel: 'Rate',
    expandAll: 'Expand All', collapseAll: 'Collapse All', livePriceLabel: 'Live Price Hint', applyPrice: 'Apply',
    labelName: 'Name', labelSymbol: 'Ticker', labelAmount: 'Shares', labelPrice: 'Price',
    settings: 'Settings', autoSyncTitle: 'Auto Cloud Backup', language: 'Language', appVer: 'Version', cancel: 'Cancel', confirm: 'Confirm',
    clearLocal: 'Clear APP Data', clearCloud: 'Clear Google Cloud Data',
    exportData: 'Export Data', importData: 'Import Data',
    dataManagement: 'Data Management (Import/Export)', clearManagement: 'Clear Data',
    cloudCleared: 'Cloud data cleared successfully. Auto-sync is disabled to prevent re-uploading.', cloudClearFailed: 'Failed to clear cloud data. Please check your connection.',
    importSuccess: 'Data imported successfully!', importFailed: 'Failed to import data', invalidFile: 'Invalid backup file format',
    confirmClearLocal: 'Are you sure you want to clear all local app data? This cannot be undone.', confirmClearCloud: 'Are you sure you want to clear all cloud and local data, and log out? This cannot be undone.',
    curPrice: 'Market', avgPrice: 'Avg', unitShares: 'Shares', unitQty: 'Units', unitCash: 'Amt',
    syncOn: 'Enabled', syncOff: 'Disabled',
    range7d: '7D', range30d: '30D', range90d: '90D', range1y: '1Y', rangeall: 'All', rangecustom: 'Custom',
    lineView: 'Line', calendarView: 'Calendar', weekdaySun: 'Sun', weekdayMon: 'Mon', weekdayTue: 'Tue', weekdayWed: 'Wed', weekdayThu: 'Thu', weekdayFri: 'Fri', weekdaySat: 'Sat',
    noDailyRecord: 'No record', monthChange: 'Month change', pickMonth: 'Pick month', unitLabel: 'Unit',
    grossAssets: 'Total Assets', grossLiabilities: 'Total Debt', netAssetRatio: 'Net Worth', debtRatio: 'Debt Ratio',
    returnRateMode: 'ROI Mode', returnColorTitle: 'Gain/Loss Color', returnColorTW: 'Red Up', returnColorUS: 'Green Up', costLabel: 'Total Cost', returnRate: 'ROI',
    currentValue: 'Current Value', totalCost: 'Total Cost', estROI: 'Est. ROI',
    types: { TW: 'TW Stocks', US: 'US Stocks', CRYPTO: 'Crypto', CASH: 'Cash', LIABILITY: 'Debt' } 
  }
}[lang.value]));

// ==========================================
// 5. 熱門標的 (Presets)
// ==========================================

const filteredPresets = computed(() => {
  const list = presets[form.value.type] || [];
  if (!presetSearchQuery.value) return list;
  const q = presetSearchQuery.value.toLowerCase().trim();
  
  return list.filter(p => p.n.toLowerCase().includes(q) || p.s.toLowerCase().includes(q));
});

// ==========================================
// 6. 核心 API 與資料處理 (Data Fetching & CRUD)
// ==========================================

const getLocalDateString = () => {
  const today = new Date();
  const tzOffset = today.getTimezoneOffset() * 60000;
  return new Date(Date.now() - tzOffset).toISOString().slice(0, 10);
};

const shortenName = (name, type) => {
  if (!name) return name;
  let n = name;
  
  if (type === 'US') {
    n = n.replace(/(?:\s+Inc\.?|\s+Corporation|\s+Corp\.?|\s+Company\s+Limited|\s+Company|\s+Co\.?|\s+Plc|\s+Ltd\.?|\s+Limited|\s+Group|,\s*Inc\.?|,\s*LLC|\s+Holdings|\s+Holding|The\s+)/gi, '').trim();
  } else if (type === 'TW') {
    n = n.replace(/(?:\s+Inc\.?|\s+Corporation|\s+Corp\.?|\s+Company\s+Limited|\s+Company|\s+Co\.?|\s+Plc|\s+Ltd\.?|\s+Limited|\s+Group|,\s*Inc\.?|,\s*LLC|\s+Holdings|\s+Holding|The\s+)/gi, '').trim();
    n = n.replace(/\s*\([0-9A-Za-z]+\).*$/, '').trim(); 
    n = n.replace(/\s*-.*$/, '').trim(); 
  } else if (type === 'CRYPTO') {
    n = n.replace(/\s+USD$/i, '').trim();
  }
  
  return n;
};

const getLivePrice = async (keepName = false) => {
  const symbol = form.value.symbol.toUpperCase().trim();
  const type = form.value.type;
  if (!symbol || !['TW', 'US', 'CRYPTO'].includes(type)) return;

  isFetchingPrice.value = true;
  currentPriceHint.value = 0; 
  
  try {
    let finalPrice = 0;
    let finalName = '';

    if (type === 'TW') {
      const pureCode = symbol.split('.')[0];
      
      let res = await axios.get(`/api/get-price?symbol=${pureCode}.TW`).catch(() => null);
      if (res?.data?.price > 0) {
        finalPrice = res.data.price;
        finalName = res.data.name;
      } else {
        res = await axios.get(`/api/get-price?symbol=${pureCode}.TWO`).catch(() => null);
        if (res?.data?.price > 0) {
          finalPrice = res.data.price;
          finalName = res.data.name;
        }
      }
    } else {
      let ticker = symbol;
      if (type === 'CRYPTO' && !ticker.includes('-USD')) ticker += '-USD';
      const res = await axios.get(`/api/get-price?symbol=${ticker}`).catch(() => null);
      if (res?.data?.price > 0) {
        finalPrice = res.data.price;
        finalName = res.data.name;
      }
    }

    if (finalPrice > 0) {
      currentPriceHint.value = Number(finalPrice);
      form.value.price = Number(finalPrice);
      
      // 除非明確要求保留名稱 (keepName)，否則套用字典與簡寫邏輯
      if (keepName !== true) {
        const pureCode = type === 'TW' ? symbol.split('.')[0] : symbol;
        const presetMatch = presets[type]?.find(p => p.s === pureCode || p.s === symbol);
        
        if (presetMatch) {
          form.value.name = presetMatch.n; // 優先使用本地字典的漂亮中文名
        } else if (finalName) {
          form.value.name = shortenName(finalName, type); // 字典沒有才使用 Yahoo API 抓回的名字
        }
      }
    }
  } catch (e) {
    console.error("Failed to fetch live price:", e);
  } finally {
    isFetchingPrice.value = false;
  }
};

const applyPreset = async (p) => {
  form.value.name = p.n; 
  form.value.symbol = p.s;
  showPresetMenu.value = false; 
  presetSearchQuery.value = '';
  selectedPresetLabel.value = `${p.n} · ${p.s}`;
  await getLivePrice(false); // 改為 false，讓它統一套用完善後的簡寫與字典替換邏輯
};

const openEditModal = (item) => {
  editingId.value = item.id;
  form.value = { ...item, amount: item.type === 'LIABILITY' ? Math.abs(Number(item.amount) || 0) : item.amount };
  showModal.value = true;
  if (item.symbol) getLivePrice(true); // 編輯舊資產時，保護使用者已經存好的名稱
};

const closeModal = () => {
  showModal.value = false; 
  editingId.value = null; 
  swipedId.value = null;
  currentPriceHint.value = 0; 
  presetSearchQuery.value = '';
  selectedPresetLabel.value = '';
  form.value = { name: '', symbol: '', type: 'TW', amount: null, price: null, cost: null, currency: 'TWD' };
};

const saveAsset = async () => {
  if (!form.value.name) return;
  const rawAmount = Number(form.value.amount) || 0;
  const cleanAmount = form.value.type === 'LIABILITY' ? -Math.abs(rawAmount) : rawAmount;
  const cleanPrice = ['CASH','LIABILITY'].includes(form.value.type) ? 1 : (Number(form.value.price) || 0);
  const cleanCost = Number(form.value.cost) || 0;
  
  if (editingId.value) {
    await db.assets.update(editingId.value, normalizeAssetForStorage({ ...form.value, amount: cleanAmount, price: cleanPrice, cost: cleanCost }));
  } else {
    const existing = await db.assets.where({ 
      name: form.value.name, 
      type: form.value.type,
      symbol: form.value.symbol
    }).first();

    if (existing) {
      await db.assets.update(existing.id, { 
        amount: form.value.type === 'LIABILITY' ? -Math.abs(Number(existing.amount) || 0) + cleanAmount : Number(existing.amount) + cleanAmount,
        price: cleanPrice,
        cost: cleanCost || existing.cost
      });
    } else {
      const maxOrder = assets.value.length > 0 ? Math.max(...assets.value.map(a => a.order || 0)) : 0;
      await db.assets.add(normalizeAssetForStorage({ ...form.value, amount: cleanAmount, price: cleanPrice, cost: cleanCost, order: maxOrder + 1 }));
    }
  }
  
  assets.value = await db.assets.toArray();
  await syncTodayHistoryRecord();
  closeModal();
};

const deleteAsset = async (id) => {
  await db.assets.delete(id);
  assets.value = assets.value.filter(a => a.id !== id);
  await syncTodayHistoryRecord();
};

// ==========================================
// 7. 計算與圖表邏輯 (Computed & Charts)
// ==========================================

const normalizeAssetForStorage = (item) => {
  const amount = Number(item?.amount) || 0;
  return {
    ...item,
    amount: item?.type === 'LIABILITY' ? -Math.abs(amount) : amount,
    price: ['CASH', 'LIABILITY'].includes(item?.type) ? 1 : (Number(item?.price) || 0),
    cost: Number(item?.cost) || 0
  };
};

const normalizeAssetsForStorage = (list) => (Array.isArray(list) ? list.map(normalizeAssetForStorage) : []);

const persistNormalizedAssets = async (list) => {
  const normalized = normalizeAssetsForStorage(list);
  await db.assets.clear();
  if (normalized.length) await db.assets.bulkAdd(normalized);
  assets.value = await db.assets.toArray();
};

const displayAssetAmount = (item) => item?.type === 'LIABILITY' ? Math.abs(Number(item.amount) || 0) : item.amount;

const getAssetValues = (item) => {
  const amt = Number(item.amount) || 0;
  const price = Number(item.price) || 0;
  const rate = Number(usdToTwd.value) || 32.5;
  const isUsd = item.currency === 'USD' || item.type === 'US' || item.type === 'CRYPTO';
  const amountForValue = item.type === 'LIABILITY' ? Math.abs(amt) : amt;
  
  let twdValue = (['CASH', 'LIABILITY'].includes(item.type)) 
    ? (isUsd ? (amountForValue * rate) : amountForValue) 
    : (isUsd ? (amountForValue * price * rate) : (amountForValue * price));
    
  if (item.type === 'LIABILITY') twdValue = -Math.abs(twdValue);
  return { twd: twdValue, usd: twdValue / rate };
};

const formatValue = (val, decimals = null) => {
  if (!showAmount.value) return '********';
  const v = isNaN(val) ? 0 : Number(val);
  const d = decimals !== null ? decimals : (displayCurr.value === 'TWD' ? 0 : 2);
  return v.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
};

const getHistoryNetWorth = (item) => Number(item?.netWorth ?? item?.networth ?? 0);
const getHistoryAssetTotal = (item) => Number(item?.assets ?? item?.assetTotal ?? item?.totalAssets ?? 0);
const getHistoryLiabilityTotal = (item) => Math.abs(Number(item?.liabilities ?? item?.liabilityTotal ?? item?.totalLiabilities ?? 0));

const normalizeHistoryDate = (dateValue) => {
  if (!dateValue) return '';
  if (typeof dateValue === 'string') {
    const trimmed = dateValue.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    if (/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(trimmed)) {
      const [year, month, day] = trimmed.split('/');
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      const tzOffset = parsed.getTimezoneOffset() * 60000;
      return new Date(parsed.getTime() - tzOffset).toISOString().slice(0, 10);
    }
    return trimmed.slice(0, 10);
  }
  if (typeof dateValue.toDate === 'function') {
    const d = dateValue.toDate();
    const tzOffset = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - tzOffset).toISOString().slice(0, 10);
  }
  if (typeof dateValue.seconds === 'number') {
    const d = new Date(dateValue.seconds * 1000);
    const tzOffset = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - tzOffset).toISOString().slice(0, 10);
  }
  return '';
};

const formatSignedValue = (val, decimals = null) => {
  if (!showAmount.value) return '********';
  const v = Number(val) || 0;
  if (v === 0) return formatValue(0, decimals);
  return `${v > 0 ? '+' : '-'}${formatValue(Math.abs(v), decimals)}`;
};

const formatCompactValue = (val) => {
  if (!showAmount.value) return '***';
  const v = Number(val) || 0;
  const abs = Math.abs(v);
  if (abs >= 1000000000) return `${(v / 1000000000).toFixed(abs >= 10000000000 ? 0 : 1)}B`;
  if (abs >= 1000000) return `${(v / 1000000).toFixed(abs >= 10000000 ? 0 : 1)}M`;
  if (abs >= 1000) return `${(v / 1000).toFixed(abs >= 10000 ? 0 : 1)}K`;
  return v.toFixed(0);
};

const formatCompactSignedValue = (val) => {
  if (!showAmount.value) return '***';
  const v = Number(val) || 0;
  if (v === 0) return '0';
  return `${v > 0 ? '+' : '-'}${formatCompactValue(Math.abs(v))}`;
};

const formatPercent = (val) => {
  if (val === null || val === undefined || isNaN(val)) return '';
  const v = Number(val);
  const sign = v > 0 ? '+' : '';
  return `${sign}${v.toFixed(Math.abs(v) >= 10 ? 1 : 2)}%`;
};

const formatCalendarCellValue = (val) => {
  if (!showAmount.value) return '***';
  if (val === null || val === undefined || isNaN(val)) return '';
  const v = Number(val);
  const abs = Math.abs(v);
  const formatted = abs >= 1000
    ? `${(abs / 1000).toFixed(abs < 10000 ? 1 : 0)}K`
    : abs.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `${v > 0 ? '+' : v < 0 ? '-' : ''}${formatted}`;
};

const getCalendarCellRawValue = (record) => {
  if (!record) return null;
  const rate = displayCurr.value === 'TWD' ? 1 : (usdToTwd.value || 32.5);
  const raw = record.change === null ? record.netWorth : record.change;
  return raw / rate;
};

const calendarCellValueClass = (record) => {
  const text = formatCalendarCellValue(getCalendarCellRawValue(record));
  if (text.length >= 7) return 'text-[8px]';
  if (text.length >= 5) return 'text-[9px]';
  return 'text-[10px]';
};

const getAveragePrice = (item) => {
  const amount = Number(item?.amount) || 0;
  const cost = Number(item?.cost) || 0;
  if (amount <= 0 || cost <= 0) return null;
  return cost / amount;
};

// 總資產 / 負債 / 淨資產 (台幣)
const totalAssetsTWD = computed(() => assets.value
  .filter(i => i.type !== 'LIABILITY')
  .reduce((s, i) => s + Math.max(getAssetValues(i).twd, 0), 0));
const totalLiabilitiesTWD = computed(() => assets.value
  .filter(i => i.type === 'LIABILITY')
  .reduce((s, i) => s + Math.abs(getAssetValues(i).twd), 0));
const totalNetWorthTWD = computed(() => totalAssetsTWD.value - totalLiabilitiesTWD.value);

const totalDisplayOptions = ['net', 'assets', 'liabilities'];
const currentTotalLabel = computed(() => ({
  net: t.value.totalNet,
  assets: t.value.totalAssets,
  liabilities: t.value.totalLiabilities
}[totalDisplayMode.value] || t.value.totalNet));
const currentTotalTWD = computed(() => ({
  net: totalNetWorthTWD.value,
  assets: totalAssetsTWD.value,
  liabilities: totalLiabilitiesTWD.value
}[totalDisplayMode.value] ?? totalNetWorthTWD.value));
const cycleTotalDisplayMode = () => {
  const idx = totalDisplayOptions.indexOf(totalDisplayMode.value);
  totalDisplayMode.value = totalDisplayOptions[(idx + 1) % totalDisplayOptions.length];
};

const gainTextClass = computed(() => returnColorMode.value === 'us' ? 'text-green-500' : 'text-red-500');
const lossTextClass = computed(() => returnColorMode.value === 'us' ? 'text-red-500' : 'text-green-500');
const gainSoftBgClass = computed(() => returnColorMode.value === 'us' ? 'bg-emerald-500/[0.08] border-emerald-400/20' : 'bg-rose-500/[0.08] border-rose-400/20');
const lossSoftBgClass = computed(() => returnColorMode.value === 'us' ? 'bg-rose-500/[0.08] border-rose-400/20' : 'bg-emerald-500/[0.08] border-emerald-400/20');
const returnToneClass = (value) => Number(value) >= 0 ? gainTextClass.value : lossTextClass.value;
const liabilityTextClass = 'text-red-500';

// 總報酬率
const totalROI = computed(() => {
  let totalCost = 0;
  let totalValue = 0;
  const rate = Number(usdToTwd.value) || 32.5;
  
  assets.value.forEach(item => {
    if (['CASH', 'LIABILITY'].includes(item.type)) return;
    if (!item.cost || item.cost <= 0) return;
    
    const amt = Number(item.amount) || 0;
    const cost = Number(item.cost) || 0;
    const price = Number(item.price) || 0;
    const isUsd = item.currency === 'USD' || item.type === 'US' || item.type === 'CRYPTO';
    
    const itemCostTwd = isUsd ? (cost * rate) : cost;
    const itemValueTwd = isUsd ? (amt * price * rate) : (amt * price);
    
    totalCost += itemCostTwd;
    totalValue += itemValueTwd;
  });
  
  if (totalCost === 0) return null;
  return ((totalValue - totalCost) / totalCost) * 100;
});

const getROI = (item) => (!item.cost || item.cost <= 0) ? 0 : (((item.amount * item.price) - item.cost) / item.cost) * 100;

// 將目前主畫面的數字寫入今日歷史，讓主畫面、日曆與雲端保持一致
const syncTodayHistoryRecord = async ({ syncCloud = true } = {}) => {
  if (!assets.value.length) return;
  const nw = totalNetWorthTWD.value;
  if (nw === undefined || isNaN(nw)) return; 
  const localDate = getLocalDateString();
  const recordPayload = {
    netWorth: nw,
    assets: totalAssetsTWD.value,
    liabilities: totalLiabilitiesTWD.value
  };
  
  const existing = await db.history.where({ date: localDate }).first();
  if (existing) {
    await db.history.update(existing.id, recordPayload);
  } else {
    await db.history.add({ date: localDate, ...recordPayload });
  }
  historyData.value = await db.history.toArray();
  if (syncCloud) await syncToCloud(); 
};

let midnightTimer = null;
const scheduleMidnightRecord = () => {
  const now = new Date();
  const msUntilMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0).getTime() - now.getTime();
  clearTimeout(midnightTimer);
  midnightTimer = setTimeout(async () => {
    await syncTodayHistoryRecord();
    scheduleMidnightRecord(); // 安排次日 00:00
  }, msUntilMidnight);
};

// 分組後的資產列表
const groupedAssets = computed(() => {
  const sorted = [...assets.value].sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
  return ['TW', 'US', 'CRYPTO', 'CASH', 'LIABILITY'].map(type => {
    const list = sorted.filter(a => a.type === type);
    const sumTWD = list.reduce((s, i) => s + getAssetValues(i).twd, 0);
    return { 
      type, 
      label: t.value.types[type], 
      list, 
      sum: displayCurr.value === 'TWD' ? sumTWD : sumTWD / usdToTwd.value 
    };
  }).filter(g => g.list.length > 0);
});

// 圖表輔助函數
const getCoord = (p) => [Math.cos(2 * Math.PI * (p - 0.25)), Math.sin(2 * Math.PI * (p - 0.25))];
const getSlices = (data) => {
  if (!data || data.length === 0) return [];
  const sorted = [...data].sort((a, b) => Math.abs(b.val) - Math.abs(a.val));
  const validData = sorted.filter(d => Math.abs(d.val) > 0);
  const total = validData.reduce((s, i) => s + Math.abs(i.val), 0) || 1;
  let curr = 0;
  const defaultColors = ['#06B6D4', '#6366F1', '#F59E0B', '#F43F5E', '#10B981', '#EC4899'];
  return validData.map((item, idx) => {
    let p = Math.abs(item.val) / total;
    if (p >= 1) p = 0.9999; // 解決 SVG A 參數起終點重合導致 100% 圓餅消失的問題
    const s = { ...item, p, start: curr, color: item.color || defaultColors[idx % defaultColors.length] };
    curr += p; 
    return s;
  });
};

// 圓餅圖資料
const typeColors = {
  TW: '#34D399',      // emerald-400
  US: '#60A5FA',      // blue-400
  CRYPTO: '#FB923C',  // orange-400
  CASH: '#22D3EE'     // cyan-400
};

const assetOnlyList = computed(() => assets.value.filter(i => i.type !== 'LIABILITY'));

const chartData1 = computed(() => {
  const g = assetOnlyList.value.reduce((acc, i) => { 
    acc[i.type] = (acc[i.type] || 0) + Math.abs(getAssetValues(i).twd); 
    return acc; 
  }, {});
  return getSlices(Object.keys(g).map(k => ({ label: t.value.types[k], val: g[k], color: typeColors[k] })));
});
const chartData2 = computed(() => getSlices(assetOnlyList.value.map(i => ({ label: i.name, val: Math.abs(getAssetValues(i).twd) }))));
const currentPieData = computed(() => currentChartTab.value === 'cat' ? chartData1.value : chartData2.value);

const liabilityRatioSummary = computed(() => {
  const grossAssets = totalAssetsTWD.value;
  const liabilities = totalLiabilitiesTWD.value;
  const netWorth = totalNetWorthTWD.value;
  const netPart = Math.max(netWorth, 0);
  const ratioBase = netPart + liabilities;

  return {
    grossAssets,
    liabilities,
    netWorth,
    netPct: ratioBase > 0 ? (netPart / ratioBase) * 100 : 0,
    debtPct: ratioBase > 0 ? (liabilities / ratioBase) * 100 : 0
  };
});

// 折線圖資料
const filteredHistory = computed(() => {
  if (!historyData.value || historyData.value.length === 0) return [];
  const sorted = [...historyData.value].sort((a, b) => a.date.localeCompare(b.date));
  const now = new Date();
  let cutoff = new Date(0); // 預設全部
  if (historyRange.value === '7d') cutoff = new Date(now.setDate(now.getDate() - 7));
  else if (historyRange.value === '30d') cutoff = new Date(now.setDate(now.getDate() - 30));
  else if (historyRange.value === '90d') cutoff = new Date(now.setDate(now.getDate() - 90));
  else if (historyRange.value === '1y') cutoff = new Date(now.setFullYear(now.getFullYear() - 1));
  
  if (historyRange.value === 'custom') {
    return sorted.filter(h => h.date >= customStartDate.value && h.date <= customEndDate.value);
  }
  const tzOffset = new Date().getTimezoneOffset() * 60000;
  const cutoffStr = new Date(cutoff.getTime() - tzOffset).toISOString().slice(0, 10);
  return sorted.filter(h => h.date >= cutoffStr);
});

const trendChartData = computed(() => {
  const data = filteredHistory.value;
  if (data.length === 0) return null;
  
  const isTwd = displayCurr.value === 'TWD';
  const rate = usdToTwd.value || 32.5;

  const points = data.map(d => ({
    date: d.date,
    val: isTwd ? getHistoryNetWorth(d) : getHistoryNetWorth(d) / rate,
  }));

  if (points.length === 1) {
    // 只有單點時，複製一份來畫出直線
    points.unshift({ date: points[0].date, val: points[0].val });
  }

  const maxVal = Math.max(...points.map(p => p.val));
  const minVal = Math.min(...points.map(p => p.val));
  const padding = (maxVal - minVal) * 0.1 || (maxVal * 0.1) || 1;
  const yMax = maxVal + padding;
  const yMin = Math.max(0, minVal - padding);
  const yRange = yMax - yMin || 1;

  const width = 100;
  const height = 40; 
  
  const mapped = points.map((p, i) => {
    const x = (i / (points.length - 1)) * width;
    const y = height - ((p.val - yMin) / yRange) * height;
    return { ...p, x, y };
  });

  const pathD = `M ${mapped.map(p => `${p.x},${p.y}`).join(' L ')}`;
  const areaD = `${pathD} L ${width},${height} L 0,${height} Z`;

  return { points: mapped, pathD, areaD, yMax, yMin };
});

const calendarWeekdays = computed(() => [
  t.value.weekdaySun,
  t.value.weekdayMon,
  t.value.weekdayTue,
  t.value.weekdayWed,
  t.value.weekdayThu,
  t.value.weekdayFri,
  t.value.weekdaySat
]);

const calendarMonthLabel = computed(() => {
  const [year, month] = calendarMonth.value.split('-').map(Number);
  if (!year || !month) return calendarMonth.value;
  return lang.value === 'zh' ? `${year} 年 ${month} 月` : new Date(year, month - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
});

const historyChangeMap = computed(() => {
  const map = new Map();
  const sorted = [...historyData.value]
    .map(h => ({ ...h, date: normalizeHistoryDate(h?.date) }))
    .filter(h => h.date)
    .sort((a, b) => a.date.localeCompare(b.date));

  sorted.forEach((item, idx) => {
    const netWorth = getHistoryNetWorth(item);
    const prev = idx > 0 ? getHistoryNetWorth(sorted[idx - 1]) : null;
    const change = prev === null ? null : netWorth - prev;
    map.set(item.date, {
      date: item.date,
      netWorth,
      assets: getHistoryAssetTotal(item),
      liabilities: getHistoryLiabilityTotal(item),
      change,
      changePct: prev ? (change / Math.abs(prev)) * 100 : null
    });
  });

  return map;
});

const calendarCells = computed(() => {
  const [year, month] = calendarMonth.value.split('-').map(Number);
  if (!year || !month) return [];

  const firstDay = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells = Array.from({ length: firstDay.getDay() }, (_, idx) => ({ key: `blank-start-${idx}`, blank: true }));
  const todayStr = getLocalDateString();

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const record = historyChangeMap.value.get(date) || null;
    cells.push({
      key: date,
      date,
      day,
      record,
      isToday: date === todayStr
    });
  }

  while (cells.length % 7 !== 0) {
    cells.push({ key: `blank-end-${cells.length}`, blank: true });
  }

  return cells;
});

const calendarMonthChange = computed(() => {
  const records = calendarCells.value
    .filter(cell => cell.record)
    .map(cell => cell.record);
  if (records.length < 2) return null;
  const first = records[0].netWorth;
  const last = records[records.length - 1].netWorth;
  return last - first;
});

const calendarMonthSummary = computed(() => {
  const records = calendarCells.value
    .filter(cell => cell.record)
    .map(cell => cell.record);
  if (records.length < 2) return null;
  const first = records[0].netWorth;
  const last = records[records.length - 1].netWorth;
  const change = last - first;
  return {
    change,
    changePct: first ? (change / Math.abs(first)) * 100 : null
  };
});

const calendarMonthOptions = computed(() => {
  const dataMonths = new Set(historyData.value
    .map(h => normalizeHistoryDate(h?.date).slice(0, 7))
    .filter(Boolean));
  return Array.from({ length: 12 }, (_, idx) => {
    const month = idx + 1;
    const value = `${calendarPickerYear.value}-${String(month).padStart(2, '0')}`;
    return {
      value,
      hasData: dataMonths.has(value),
      label: lang.value === 'zh' ? `${month}月` : new Date(calendarPickerYear.value, idx, 1).toLocaleDateString('en-US', { month: 'short' })
    };
  });
});

const changeToneClass = (change) => {
  if (change === null || change === undefined) return 'text-gray-600';
  if (change > 0) return returnColorMode.value === 'us' ? 'text-emerald-400' : 'text-rose-400';
  if (change < 0) return returnColorMode.value === 'us' ? 'text-rose-400' : 'text-emerald-400';
  return 'text-gray-500';
};

const changeBgClass = (change) => {
  if (change === null || change === undefined) return 'bg-white/[0.02] border-white/[0.05]';
  if (change > 0) return gainSoftBgClass.value;
  if (change < 0) return lossSoftBgClass.value;
  return 'bg-white/[0.03] border-white/[0.06]';
};

const changeDisplayValue = (change) => {
  if (change === null || change === undefined) return '';
  const rate = displayCurr.value === 'TWD' ? 1 : (usdToTwd.value || 32.5);
  return formatSignedValue(change / rate);
};

const compactChangeDisplayValue = (change) => {
  if (change === null || change === undefined) return '';
  const rate = displayCurr.value === 'TWD' ? 1 : (usdToTwd.value || 32.5);
  return formatCompactSignedValue(change / rate);
};

const compactNetWorthDisplayValue = (netWorth) => {
  const rate = displayCurr.value === 'TWD' ? 1 : (usdToTwd.value || 32.5);
  return formatCompactValue(netWorth / rate);
};

const shiftCalendarMonth = (delta) => {
  const [year, month] = calendarMonth.value.split('-').map(Number);
  const next = new Date(year, month - 1 + delta, 1);
  calendarMonth.value = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
  calendarPickerYear.value = next.getFullYear();
  selectedCalendarRecord.value = null;
  showCalendarPicker.value = false;
};

const selectCalendarMonth = (monthValue) => {
  calendarMonth.value = monthValue;
  calendarPickerYear.value = Number(monthValue.slice(0, 4));
  selectedCalendarRecord.value = null;
  showCalendarPicker.value = false;
};

const toggleCalendarPicker = () => {
  calendarPickerYear.value = Number(calendarMonth.value.slice(0, 4));
  showCalendarPicker.value = !showCalendarPicker.value;
};

const selectCalendarCell = (cell) => {
  if (!cell?.record) return;
  selectedCalendarRecord.value = cell.record;
};

const handleTrendTouch = (e) => {
  if (!trendChartData.value || !trendChartData.value.points) return;
  const svg = e.currentTarget.querySelector('svg') || e.currentTarget;
  const rect = svg.getBoundingClientRect();
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  
  let touchX = clientX - rect.left;
  if (touchX < 0) touchX = 0;
  if (touchX > rect.width) touchX = rect.width;
  
  const svgX = (touchX / rect.width) * 100;
  
  const points = trendChartData.value.points;
  let closest = 0;
  let minDist = Math.abs(points[0].x - svgX);
  for (let i = 1; i < points.length; i++) {
    const dist = Math.abs(points[i].x - svgX);
    if (dist < minDist) {
      minDist = dist;
      closest = i;
    }
  }
  chartHoverIdx.value = closest;
};

// ==========================================
// 8. 全域資料同步與初始化 (Sync & Init)
// ==========================================

const initSortable = () => {
  nextTick(() => {
    const containers = document.querySelectorAll('.group-draggable-list');
    containers.forEach(el => {
      if (el._stockzSortable) el._stockzSortable.destroy();
      el._stockzSortable = Sortable.create(el, {
        group: el.dataset.type, 
        animation: 300, 
        handle: '.drag-handle', 
        delay: 150, 
        delayOnTouchOnly: true,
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

watch([lang, viewMode, expandedGroups], () => { if (viewMode.value === 'list') initSortable(); }, { deep: true });

const fetchAllPrices = async (isSilent = false, force = false) => {
  const now = Date.now();
  const cooldown = 5 * 60 * 1000;
  if (!force && now - lastFetchTime.value < cooldown) {
    pullDistance.value = 0;
    return;
  }
  if (isFetchingPrices.value) {
    pullDistance.value = 0;
    return;
  }
  isFetchingPrices.value = true;
  if (!isSilent) isRefreshing.value = true;
  
  lastFetchTime.value = now;
  localStorage.setItem('lastFetchTime', String(now));

  try {
    let rate = 32.5;
    const rateRes = await axios.get(`/api/get-price?symbol=${encodeURIComponent('USDTWD=X')}`).catch(() => null);
    if (rateRes?.data?.price) { 
      rate = Number(rateRes.data.price); 
    } else {
      const fallbackRes = await axios.get(`https://open.er-api.com/v6/latest/USD`).catch(() => null);
      if (fallbackRes?.data?.rates?.TWD) { rate = Number(fallbackRes.data.rates.TWD); }
    }
    if (rate !== 32.5 || rateRes?.data?.price) {
      usdToTwd.value = rate;
      localStorage.setItem('lastExRate', usdToTwd.value);
    }
    
    const currentAssets = await db.assets.toArray();
    for (const i of currentAssets) {
      if (['TW','US','CRYPTO'].includes(i.type) && i.symbol) {
        let ticker = i.symbol.toUpperCase().trim();
        let updatedPrice = 0;
        let updatedName = '';

        if (i.type === 'TW') {
          const pure = ticker.split('.')[0];
          let res = await axios.get(`/api/get-price?symbol=${pure}.TW`).catch(() => null);
          if (!res?.data?.price) {
            res = await axios.get(`/api/get-price?symbol=${pure}.TWO`).catch(() => null);
          }
          if (res?.data?.price > 0) {
            updatedPrice = Number(res.data.price);
            updatedName = res.data.name;
          }
        } else {
          const q = (i.type === 'CRYPTO' && !ticker.includes('-USD')) ? ticker + '-USD' : ticker;
          const res = await axios.get(`/api/get-price?symbol=${q}`).catch(() => null);
          if (res?.data?.price > 0) {
            updatedPrice = Number(res.data.price);
            updatedName = res.data.name;
          }
        }

        if (updatedPrice > 0) {
          const updateData = { price: updatedPrice };
          if (updatedName && !i.name) updateData.name = shortenName(updatedName, i.type);
          await db.assets.update(i.id, updateData);
        }
      }
    }
    
    await persistNormalizedAssets(await db.assets.toArray());
    const d = new Date();
    lastUpdateDate.value = `${(d.getMonth()+1).toString().padStart(2,'0')}/${d.getDate().toString().padStart(2,'0')}`;
    lastUpdateTime.value = `${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`;
    localStorage.setItem('lastUpdateDate', lastUpdateDate.value);
    localStorage.setItem('lastUpdateTime', lastUpdateTime.value);
    
    await syncTodayHistoryRecord();
  } finally { 
    isFetchingPrices.value = false;
    isRefreshing.value = false; 
    pullDistance.value = 0; 
  }
};

async function syncToCloud() { 
  if (user.value && autoSync.value) { 
    await setDoc(doc(fdb, "userAssets", user.value.uid), { 
      assets: JSON.parse(JSON.stringify(normalizeAssetsForStorage(assets.value))),
      history: JSON.parse(JSON.stringify(historyData.value))
    }); 
  } 
};

const clearLocalData = async () => {
  await db.assets.clear();
  await db.history.clear();
  assets.value = [];
  historyData.value = [];
  
  if (user.value && autoSync.value) {
    await syncToCloud();
  }
  showClearModal.value = false;
};

const clearCloudData = async () => {
  if (user.value) {
    try {
      await deleteDoc(doc(fdb, "userAssets", user.value.uid));
      autoSync.value = false;
      
      // 同時清空本地 IndexedDB 與畫面上的資料，讓主畫面變為空狀態
      await db.assets.clear();
      await db.history.clear();
      assets.value = [];
      historyData.value = [];
      
      // 強制登出帳號
      await signOut(auth);
      user.value = null;
      
      alert(t.value.cloudCleared);
    } catch (err) {
      console.error(err);
      alert(t.value.cloudClearFailed);
    }
  }
  showClearModal.value = false;
};

const exportData = async () => {
  const exportObj = {
    assets: normalizeAssetsForStorage(await db.assets.toArray()),
    history: await db.history.toArray()
  };
  const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `StockZ_Backup_${getLocalDateString().replace(/-/g, '')}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

const handleImport = (event) => {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (data.assets || data.history) {
        if (data.assets) {
          await persistNormalizedAssets(data.assets);
        }
        if (data.history) {
          await db.history.clear();
          await db.history.bulkAdd(data.history);
          historyData.value = await db.history.toArray();
        }
        initSortable();
        await syncToCloud();
        alert(t.value.importSuccess);
      } else { alert(t.value.invalidFile); }
    } catch (err) { console.error(err); alert(t.value.importFailed); }
    event.target.value = '';
  };
  reader.readAsText(file);
};

onMounted(async () => {
  await persistNormalizedAssets(await db.assets.toArray());
  historyData.value = await db.history.toArray();
  initSortable();
  scheduleMidnightRecord();
  
  onAuthStateChanged(auth, async (u) => { 
    const isInitialAuthCheck = !authReady.value;
    try {
      user.value = u; 
      if (u) {
        const snap = await getDoc(doc(fdb, "userAssets", u.uid)).catch(() => null);
        if (snap?.exists()) { 
          const data = snap.data();
          if (data.assets) {
            await persistNormalizedAssets(data.assets);
          }
          if (data.history) {
            await db.history.clear();
            await db.history.bulkAdd(data.history);
            historyData.value = await db.history.toArray();
          }
          initSortable(); 
          await syncTodayHistoryRecord();
        } else {
          // 如果雲端尚未有資料，登入後立刻將本地資料備份上去
          await syncTodayHistoryRecord();
        }
        refreshPricesInBackground();
      } else if (isInitialAuthCheck) {
        refreshPricesInBackground();
      }
    } finally {
      authReady.value = true;
    }
  });
});

const toggleAllGroups = () => { 
  expandedGroups.value = expandedGroups.value.length > 0 ? [] : ['TW', 'US', 'CRYPTO', 'CASH', 'LIABILITY']; 
  initSortable();
};

const refreshPricesInBackground = () => {
  fetchAllPrices(true).catch((error) => console.error("Background price refresh failed:", error));
};
</script>

<template>
  <div class="max-w-sm mx-auto h-screen bg-[#050505] text-white flex flex-col font-sans select-none overflow-hidden relative"
       @touchstart="startY = $event.touches[0].clientY" 
       @touchmove="pullDistance = (mainScrollArea?.scrollTop <= 0 && !isDragging && !isRefreshing) ? Math.min(($event.touches[0].clientY - startY) * 0.4, 120) : 0" 
       @touchend="pullDistance >= 80 ? fetchAllPrices() : (pullDistance = 0)">
    
    <div v-show="pullDistance > 5 || isRefreshing" class="fixed left-0 right-0 top-[calc(env(safe-area-inset-top)+0.5rem)] flex justify-center z-[999]" :style="{ transform: `translateY(${isRefreshing ? 0 : Math.max(pullDistance - 48, 0)}px)` }">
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
            <div v-else-if="!authReady" class="inline-flex items-center gap-2 bg-white/5 px-2 py-1.5 rounded-xl border border-white/10">
              <Loader2 :size="13" class="text-cyan-400 animate-spin" />
              <span class="text-[9px] text-gray-600 font-black uppercase">...</span>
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
          <div @click="cycleTotalDisplayMode" class="cursor-pointer active:scale-[0.99] transition-transform">
            <div class="flex items-center gap-2 mb-1">
              <p class="text-[10px] font-black uppercase text-gray-600 tracking-widest">{{ currentTotalLabel }}</p>
              <button @click.stop="showAmount = !showAmount" class="text-gray-700 p-1"><component :is="showAmount ? Eye : EyeOff" :size="12" /></button>
            </div>
            <div class="flex items-baseline gap-3">
              <h1 class="text-4xl font-black tracking-tighter" :class="totalDisplayMode === 'liabilities' ? liabilityTextClass : 'text-white'">{{ formatValue(currentTotalTWD / (displayCurr === 'TWD' ? 1 : usdToTwd)) }}</h1>
              <span v-if="totalDisplayMode === 'net' && showReturnRate && showAmount && totalROI !== null" class="text-[14px] font-black tracking-widest" :class="returnToneClass(totalROI)">{{ totalROI >= 0 ? '+' : '' }}{{ totalROI.toFixed(2) }}%</span>
            </div>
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
                          <span class="text-gray-600">{{ displayAssetAmount(item) }} {{ (['TW','US'].includes(item.type)) ? t.unitShares : (item.type==='CRYPTO' ? t.unitQty : t.unitCash) }}</span>
                        </div>
                        <div v-if="!['CASH','LIABILITY'].includes(item.type)" class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 mt-1 max-w-[220px] items-end">
                          <div class="min-w-0">
                            <p class="text-[8px] text-gray-700 font-black uppercase leading-none">{{ t.curPrice }}</p>
                            <p class="text-[10px] text-cyan-400/90 font-mono font-black truncate">{{ formatValue(item.price, 2, true) }}</p>
                          </div>
                          <div v-if="getAveragePrice(item)" class="min-w-0">
                            <p class="text-[8px] text-gray-700 font-black uppercase leading-none">{{ t.avgPrice }}</p>
                            <p class="text-[10px] text-gray-400 font-mono font-black truncate">{{ formatValue(getAveragePrice(item), 2, true) }}</p>
                          </div>
                          <p v-if="showReturnRate && !['CASH','LIABILITY'].includes(item.type) && item.cost > 0" class="col-start-3 text-[10px] font-black leading-tight whitespace-nowrap text-right pb-px" :class="returnToneClass(getROI(item))">
                            ({{ getROI(item) >= 0 ? '+' : '' }}{{ getROI(item).toFixed(2) }}%)
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div class="text-right">
                    <p class="font-black text-[18px]" :class="item.type==='LIABILITY'?liabilityTextClass:'text-white'">{{ formatValue(Math.abs(displayCurr === 'TWD' ? getAssetValues(item).twd : getAssetValues(item).usd)) }}</p>
                  </div>
                </div>
                <div v-if="swipedId === item.id" @click="deleteAsset(item.id)" class="absolute inset-y-0 right-0 w-20 z-20 cursor-pointer"></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div v-else-if="viewMode === 'charts'" class="px-5 py-8 animate-in fade-in flex flex-col items-center" @click.self="tooltip = null">
        <!-- 分頁切換器 -->
        <div class="flex bg-[#0e0e0e] p-1.5 rounded-2xl gap-1.5 border border-white/5 w-full mb-10">
          <button @click="currentChartTab='cat'; tooltip=null;" :class="currentChartTab==='cat' ? 'bg-white/10 text-white' : 'text-gray-500'" class="flex-1 py-3 rounded-[10px] font-black text-[10px] transition-all tracking-widest">{{ t.catTitle }}</button>
          <button @click="currentChartTab='holdings'; tooltip=null;" :class="currentChartTab==='holdings' ? 'bg-white/10 text-white' : 'text-gray-500'" class="flex-1 py-3 rounded-[10px] font-black text-[10px] transition-all tracking-widest">{{ t.holdTitle }}</button>
          <button @click="currentChartTab='trend'; chartHoverIdx=null;" :class="currentChartTab==='trend' ? 'bg-white/10 text-white' : 'text-gray-500'" class="flex-1 py-3 rounded-[10px] font-black text-[10px] transition-all tracking-widest">{{ t.trendTitle }}</button>
        </div>

        <!-- 圓餅圖區塊 (資產比例 / 持倉明細) -->
        <div v-if="['cat', 'holdings'].includes(currentChartTab)" class="flex flex-col items-center w-full animate-in zoom-in duration-200" :key="currentChartTab">
          <div class="relative w-56 h-56 mb-12 flex items-center justify-center">
            <svg viewBox="-1.1 -1.1 2.2 2.2" class="w-full h-full rotate-[-90deg] absolute drop-shadow-2xl" @click.self="tooltip = null">
              <path v-for="s in currentPieData" :key="s.label" :fill="s.color" :d="`M 0 0 L ${getCoord(s.start)[0]} ${getCoord(s.start)[1]} A 1 1 0 ${s.p > 0.5 ? 1 : 0} 1 ${getCoord(s.start + s.p)[0]} ${getCoord(s.start + s.p)[1]} Z`" class="transition-all hover:opacity-80" @click.stop="tooltip = { ...s }" />
              <circle cx="0" cy="0" r="0.8" fill="#050505" @click.stop="tooltip = null" style="cursor:pointer" />
            </svg>
            <div class="z-10 pointer-events-none text-center flex flex-col items-center">
                <div v-if="tooltip" class="animate-in zoom-in duration-200">
                    <p class="text-[9px] font-black text-cyan-400 uppercase tracking-widest mb-1">{{ tooltip.label }}</p>
                    <p class="text-lg font-black text-white">{{ formatValue(tooltip.val) }}</p>
                </div>
                <div v-else class="flex flex-col items-center">
                    <span class="text-[9px] font-black text-gray-700 uppercase mb-1">{{ t.grossAssets }} · {{ displayCurr }}</span>
                    <span class="text-xl font-black text-white tracking-tighter">{{ formatValue(totalAssetsTWD / (displayCurr === 'TWD' ? 1 : usdToTwd)) }}</span>
                </div>
            </div>
          </div>
          <div class="w-full space-y-2.5 bg-white/[0.02] p-5 rounded-[2rem] border border-white/[0.05] shadow-2xl mb-8">
            <div v-for="s in currentPieData" :key="s.label" class="grid grid-cols-[1fr_auto_45px] items-center gap-4 text-[12px]">
              <div class="flex items-center gap-3 min-w-0"><div class="w-1.5 h-1.5 rounded-full shrink-0 shadow-[0_0_8px_currentColor]" :style="{ backgroundColor: s.color, color: s.color }"></div><span class="font-bold text-gray-400 truncate">{{ s.label }}</span></div>
              <span class="font-mono font-black text-white text-right">{{ formatValue(s.val) }}</span>
              <span class="font-mono text-[10px] font-bold text-gray-700 text-right">{{ (s.p * 100).toFixed(1) }}%</span>
            </div>
          </div>
          <div v-if="liabilityRatioSummary" class="w-full bg-[#0d0d0d] border border-white/[0.06] rounded-[2rem] p-5 shadow-2xl mb-8">
            <div class="grid grid-cols-3 gap-2 mb-5">
              <div class="bg-white/[0.03] rounded-2xl p-3 border border-white/[0.04]">
                <p class="text-[8px] text-gray-600 font-black uppercase tracking-widest mb-1">{{ t.grossAssets }}</p>
                <p class="text-[12px] text-white font-mono font-black truncate">{{ formatValue(liabilityRatioSummary.grossAssets / (displayCurr === 'TWD' ? 1 : usdToTwd), 0) }}</p>
              </div>
              <div class="bg-red-500/[0.06] rounded-2xl p-3 border border-red-400/10">
                <p class="text-[8px] text-red-400/70 font-black uppercase tracking-widest mb-1">{{ t.grossLiabilities }}</p>
                <p class="text-[12px] text-red-400 font-mono font-black truncate">{{ formatValue(liabilityRatioSummary.liabilities / (displayCurr === 'TWD' ? 1 : usdToTwd), 0) }}</p>
              </div>
              <div class="bg-cyan-500/[0.06] rounded-2xl p-3 border border-cyan-400/10">
                <p class="text-[8px] text-cyan-400/70 font-black uppercase tracking-widest mb-1">{{ t.totalNet }}</p>
                <p class="text-[12px] text-cyan-300 font-mono font-black truncate">{{ formatValue(liabilityRatioSummary.netWorth / (displayCurr === 'TWD' ? 1 : usdToTwd), 0) }}</p>
              </div>
            </div>
            <div class="h-4 w-full rounded-full overflow-hidden bg-white/[0.05] border border-white/[0.06] flex shadow-inner">
              <div class="h-full bg-gradient-to-r from-cyan-500 to-emerald-400" :style="{ width: `${liabilityRatioSummary.netPct}%` }"></div>
              <div class="h-full bg-gradient-to-r from-red-500 to-rose-400" :style="{ width: `${liabilityRatioSummary.debtPct}%` }"></div>
            </div>
            <div class="mt-3 flex items-start justify-between gap-4 text-[10px] font-black">
              <div class="min-w-0 text-cyan-300">
                <p>{{ t.netAssetRatio }} {{ liabilityRatioSummary.netPct.toFixed(1) }}%</p>
                <p class="text-[9px] text-gray-600 font-mono truncate">{{ formatCompactValue(liabilityRatioSummary.netWorth / (displayCurr === 'TWD' ? 1 : usdToTwd)) }} {{ displayCurr }}</p>
              </div>
              <div class="min-w-0 text-right text-red-400">
                <p>{{ t.debtRatio }} {{ liabilityRatioSummary.debtPct.toFixed(1) }}%</p>
                <p class="text-[9px] text-gray-600 font-mono truncate">{{ formatCompactValue(liabilityRatioSummary.liabilities / (displayCurr === 'TWD' ? 1 : usdToTwd)) }} {{ displayCurr }}</p>
              </div>
            </div>
          </div>
        </div>

        <!-- 淨資產折線圖區塊 -->
        <div v-if="currentChartTab === 'trend'" class="flex flex-col items-center w-full animate-in zoom-in duration-200" :key="'trend'">
          <div class="flex bg-[#0e0e0e] p-1 rounded-full gap-1 border border-white/5 mb-6">
            <button @click.stop="trendView = 'line'; chartHoverIdx = null"
                    :class="trendView === 'line' ? 'bg-white/10 text-white' : 'text-gray-600'"
                    class="h-9 px-4 rounded-full flex items-center gap-2 text-[10px] font-black uppercase tracking-widest transition-all">
              <TrendingUp :size="14" />{{ t.lineView }}
            </button>
            <button @click.stop="trendView = 'calendar'; chartHoverIdx = null;"
                    :class="trendView === 'calendar' ? 'bg-white/10 text-white' : 'text-gray-600'"
                    class="h-9 px-4 rounded-full flex items-center gap-2 text-[10px] font-black uppercase tracking-widest transition-all">
              <Calendar :size="14" />{{ t.calendarView }}
            </button>
          </div>

          <!-- 區間切換 -->
          <div v-if="trendView === 'line'" class="flex gap-4 mb-8">
            <button v-for="r in ['7d', '30d', '90d', '1y', 'all', 'custom']" :key="r" @click.stop="historyRange = r; chartHoverIdx = null" 
                    :class="historyRange === r ? 'text-cyan-400 border-cyan-400' : 'text-gray-600 border-transparent'"
                    class="text-[10px] font-black uppercase tracking-widest border-b-2 pb-1 px-1 transition-all">
              {{ t['range' + r] }}
            </button>
          </div>

          <!-- 自訂時間區間選擇 -->
          <div v-if="trendView === 'line' && historyRange === 'custom'" class="flex gap-3 mb-8 w-full px-2 justify-center items-center animate-in zoom-in duration-200">
            <input type="date" v-model="customStartDate" class="bg-[#111] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyan-500 w-full font-mono">
            <span class="text-gray-500 font-black">-</span>
            <input type="date" v-model="customEndDate" class="bg-[#111] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyan-500 w-full font-mono">
          </div>

          <div v-if="trendView === 'line' && trendChartData" class="w-full relative px-2">
            <!-- 數值與日期顯示區塊 -->
            <div class="h-16 flex flex-col items-center justify-center mb-6 transition-all">
              <template v-if="chartHoverIdx !== null">
                <span class="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1">{{ trendChartData.points[chartHoverIdx].date }}</span>
                <span class="text-3xl font-black text-white tracking-tighter">{{ formatValue(trendChartData.points[chartHoverIdx].val) }}</span>
              </template>
              <template v-else>
                <span class="text-[10px] font-black text-cyan-400 uppercase tracking-widest mb-1">{{ t.trendTitle }} ({{ displayCurr }})</span>
                <span class="text-3xl font-black text-white tracking-tighter">{{ formatValue(trendChartData.points[trendChartData.points.length-1].val) }}</span>
              </template>
            </div>

            <!-- SVG 繪製折線與互動 -->
            <div class="relative w-full h-52 bg-white/[0.02] pt-5 pr-4 pb-7 pl-14 rounded-[2rem] border border-white/[0.05] shadow-2xl flex items-center justify-center cursor-crosshair touch-none"
                 @touchstart="handleTrendTouch" @touchmove="handleTrendTouch" @mousemove="handleTrendTouch" @mouseleave="chartHoverIdx = null" @touchend="chartHoverIdx = null">
              
              <!-- Y 軸 (金額) -->
              <div class="absolute left-1 top-5 bottom-7 w-11 pointer-events-none">
                <span class="absolute top-0 left-0 w-full text-right text-[9px] text-gray-500 font-mono tracking-tighter leading-none -translate-y-1/2">{{ formatValue(trendChartData.yMax, 0) }}</span>
                <span class="absolute top-[50%] left-0 w-full text-right text-[9px] text-gray-500 font-mono tracking-tighter leading-none -translate-y-1/2">{{ formatValue((trendChartData.yMax + trendChartData.yMin) / 2, 0) }}</span>
                <span class="absolute top-[100%] left-0 w-full text-right text-[9px] text-gray-500 font-mono tracking-tighter leading-none -translate-y-1/2">{{ formatValue(trendChartData.yMin, 0) }}</span>
              </div>

              <!-- X 軸 (日期) -->
              <div class="absolute left-14 right-4 bottom-2 h-4 pointer-events-none">
                <span class="absolute top-0 left-0 text-[9px] text-gray-500 font-mono tracking-tighter">{{ trendChartData.points[0].date.replace(/-/g, '/') }}</span>
                <span v-if="trendChartData.points.length > 2" class="absolute top-0 left-[50%] text-[9px] text-gray-500 font-mono tracking-tighter -translate-x-1/2">{{ trendChartData.points[Math.floor((trendChartData.points.length - 1) / 2)].date.replace(/-/g, '/') }}</span>
                <span class="absolute top-0 right-0 text-[9px] text-gray-500 font-mono tracking-tighter">{{ trendChartData.points[trendChartData.points.length - 1].date.replace(/-/g, '/') }}</span>
              </div>

              <svg viewBox="0 0 100 40" preserveAspectRatio="none" class="w-full h-full overflow-visible">
                <!-- 輔助網格線 -->
                <line x1="0" y1="0" x2="100" y2="0" stroke="rgba(255,255,255,0.05)" stroke-width="0.5" stroke-dasharray="2,2"/>
                <line x1="0" y1="20" x2="100" y2="20" stroke="rgba(255,255,255,0.05)" stroke-width="0.5" stroke-dasharray="2,2"/>
                <line x1="0" y1="40" x2="100" y2="40" stroke="rgba(255,255,255,0.05)" stroke-width="0.5" stroke-dasharray="2,2"/>

                <defs>
                  <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#06B6D4" stop-opacity="0.3"/>
                    <stop offset="100%" stop-color="#06B6D4" stop-opacity="0"/>
                  </linearGradient>
                </defs>

                <!-- 折線與漸層面積 -->
                <path :d="trendChartData.areaD" fill="url(#areaGradient)" />
                <path :d="trendChartData.pathD" fill="none" stroke="#06B6D4" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />

                <!-- 互動準星與懸停點 -->
                <template v-if="chartHoverIdx !== null">
                  <line :x1="trendChartData.points[chartHoverIdx].x" y1="0" :x2="trendChartData.points[chartHoverIdx].x" y2="40" stroke="rgba(255,255,255,0.2)" stroke-width="1" vector-effect="non-scaling-stroke" />
                  <circle :cx="trendChartData.points[chartHoverIdx].x" :cy="trendChartData.points[chartHoverIdx].y" r="1.5" fill="#050505" stroke="#06B6D4" stroke-width="2" vector-effect="non-scaling-stroke" />
                </template>
                <!-- 預設顯示最後一個點 -->
                <template v-else>
                  <circle :cx="trendChartData.points[trendChartData.points.length-1].x" :cy="trendChartData.points[trendChartData.points.length-1].y" r="1.5" fill="#050505" stroke="#06B6D4" stroke-width="2" vector-effect="non-scaling-stroke" />
                </template>
              </svg>
            </div>
          </div>

          <div v-else-if="trendView === 'calendar'" class="w-full px-1 animate-in zoom-in duration-200">
            <div class="flex items-center justify-between mb-5 px-1 relative">
              <button @click.stop="shiftCalendarMonth(-1)" class="w-10 h-10 rounded-full bg-white/[0.04] border border-white/[0.06] flex items-center justify-center text-gray-400 active:scale-95 transition-all">
                <ChevronLeft :size="18" />
              </button>
              <button @click.stop="toggleCalendarPicker" class="text-center min-w-0 px-3 active:scale-95 transition-all">
                <p class="text-[10px] font-black text-cyan-400 uppercase tracking-widest">{{ t.calendarView }}</p>
                <p class="text-2xl font-black text-white tracking-tighter flex items-center justify-center gap-1">
                  {{ calendarMonthLabel }} <ChevronDown :size="16" :class="{ 'rotate-180': showCalendarPicker }" />
                </p>
                <div v-if="calendarMonthSummary" class="mt-1 flex flex-col items-center leading-tight">
                  <p class="text-[9px] font-black text-gray-600 uppercase tracking-widest">{{ t.monthChange }}</p>
                  <p class="text-[13px] font-black font-mono" :class="changeToneClass(calendarMonthSummary.change)">{{ changeDisplayValue(calendarMonthSummary.change) }}</p>
                  <p class="text-[11px] font-black" :class="changeToneClass(calendarMonthSummary.change)">{{ formatPercent(calendarMonthSummary.changePct) }}</p>
                </div>
                <p class="text-[9px] font-black text-cyan-400 mt-1 uppercase">{{ t.unitLabel }} {{ displayCurr }}</p>
              </button>
              <button @click.stop="shiftCalendarMonth(1)" class="w-10 h-10 rounded-full bg-white/[0.04] border border-white/[0.06] flex items-center justify-center text-gray-400 active:scale-95 transition-all">
                <ChevronRight :size="18" />
              </button>

              <div v-if="showCalendarPicker" class="absolute top-full left-2 right-2 z-20 mt-3 bg-[#141414] border border-white/10 rounded-2xl shadow-2xl p-4 max-h-80 overflow-y-auto">
                <p class="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-3">{{ t.pickMonth }}</p>
                <div class="flex items-center justify-between mb-4">
                  <button @click.stop="calendarPickerYear--" class="w-9 h-9 rounded-full bg-white/[0.04] border border-white/[0.06] flex items-center justify-center text-gray-400"><ChevronLeft :size="16" /></button>
                  <input v-model.number="calendarPickerYear" type="number" class="w-24 text-center bg-black/40 border border-white/10 rounded-xl py-2 text-white font-black outline-none focus:border-cyan-400">
                  <button @click.stop="calendarPickerYear++" class="w-9 h-9 rounded-full bg-white/[0.04] border border-white/[0.06] flex items-center justify-center text-gray-400"><ChevronRight :size="16" /></button>
                </div>
                <div class="grid grid-cols-4 gap-2">
                  <button v-for="month in calendarMonthOptions" :key="month.value"
                          @click.stop="selectCalendarMonth(month.value)"
                          :class="calendarMonth === month.value ? 'bg-cyan-500 text-black' : 'bg-white/[0.04] text-gray-400 border border-white/[0.06]'"
                          class="h-10 rounded-xl text-[11px] font-black transition-all relative">
                    {{ month.label }}
                    <span v-if="month.hasData" class="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full" :class="calendarMonth === month.value ? 'bg-black/60' : 'bg-cyan-400'"></span>
                  </button>
                </div>
              </div>
            </div>

            <div class="w-full pb-2">
              <div class="w-full">
                <div class="grid grid-cols-7 gap-1 mb-2 px-0.5">
                  <div v-for="dayName in calendarWeekdays" :key="dayName" class="h-5 flex items-center justify-center text-[9px] font-black text-gray-600 uppercase">
                    {{ dayName }}
                  </div>
                </div>

                <div class="grid grid-cols-7 gap-1">
                  <button v-for="cell in calendarCells" :key="cell.key"
                          @click.stop="selectCalendarCell(cell)"
                          class="aspect-[1/1.28] rounded-lg border px-1.5 py-1.5 overflow-hidden flex flex-col justify-between text-left transition-all min-w-0"
                          :class="[cell.blank ? 'invisible pointer-events-none border-transparent bg-transparent' : changeBgClass(cell.record?.change), selectedCalendarRecord?.date === cell.date ? 'ring-2 ring-cyan-400/70' : '', cell.record ? 'active:scale-95 cursor-pointer' : 'cursor-default']">
                    <template v-if="!cell.blank">
                      <div class="flex items-center justify-between min-w-0">
                        <span class="text-[10px] font-black leading-none" :class="cell.isToday ? 'text-cyan-300' : 'text-gray-500'">{{ cell.day }}</span>
                        <span v-if="cell.isToday" class="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]"></span>
                      </div>
                      <div v-if="cell.record" class="min-w-0">
                        <p class="font-black leading-tight truncate max-w-full" :class="[changeToneClass(cell.record.change), calendarCellValueClass(cell.record)]">
                          {{ formatCalendarCellValue(getCalendarCellRawValue(cell.record)) }}
                        </p>
                        <p class="text-[8px] font-mono leading-tight truncate" :class="changeToneClass(cell.record.change)">
                          {{ formatPercent(cell.record.changePct) || displayCurr }}
                        </p>
                      </div>
                      <div v-else class="text-[8px] font-bold text-gray-800 leading-tight truncate">&nbsp;</div>
                    </template>
                  </button>
                </div>
              </div>
            </div>

            <div v-if="selectedCalendarRecord" class="mt-4 bg-white/[0.03] border border-white/[0.07] rounded-2xl p-4">
              <div class="flex justify-between items-start gap-4">
                <div>
                  <p class="text-[10px] font-black text-gray-500 uppercase tracking-widest">{{ selectedCalendarRecord.date }} · {{ displayCurr }}</p>
                  <p class="text-2xl font-black mt-1" :class="changeToneClass(selectedCalendarRecord.change)">
                    {{ selectedCalendarRecord.change === null ? formatValue(selectedCalendarRecord.netWorth / (displayCurr === 'TWD' ? 1 : usdToTwd), 0) : changeDisplayValue(selectedCalendarRecord.change) }}
                  </p>
                </div>
                <div class="text-right">
                  <p class="text-[10px] font-black text-gray-500 uppercase tracking-widest">%</p>
                  <p class="text-lg font-black" :class="changeToneClass(selectedCalendarRecord.change)">{{ formatPercent(selectedCalendarRecord.changePct) || '-' }}</p>
                </div>
              </div>
              <div class="mt-3 pt-3 border-t border-white/[0.06] flex justify-between text-[11px] font-bold text-gray-500">
                <span>{{ t.total }}</span>
                <span class="font-mono text-gray-300">{{ formatValue(selectedCalendarRecord.netWorth / (displayCurr === 'TWD' ? 1 : usdToTwd), 0) }} {{ displayCurr }}</span>
              </div>
            </div>
          </div>
          <div v-else class="text-gray-600 text-sm font-bold mt-10 py-10">尚無歷史資料</div>
        </div>
      </div>

      <div v-else-if="viewMode === 'settings'" class="px-5 py-8 space-y-6 text-left animate-in fade-in">
        <h2 class="text-2xl font-black uppercase tracking-tighter px-2">{{ t.settings }}</h2>
        <div class="bg-[#0e0e0e] rounded-[2rem] border border-white/5 overflow-hidden shadow-2xl">
          <div @click="autoSync = !autoSync" class="p-6 flex justify-between items-center border-b border-white/5 cursor-pointer active:bg-white/5 transition-all">
            <div class="flex flex-col"><span class="text-[14px] font-bold">{{ t.autoSyncTitle }}</span><span class="text-[10px] text-gray-500 uppercase font-black">{{ autoSync ? t.syncOn : t.syncOff }}</span></div>
            <div class="w-10 h-5 rounded-full relative transition-all" :class="autoSync ? 'bg-cyan-500' : 'bg-gray-800'"><div class="absolute top-1 w-3 h-3 bg-white rounded-full transition-all" :style="{ left: autoSync ? '24px' : '4px' }"></div></div>
          </div>
          <div @click="showReturnRate = !showReturnRate" class="p-6 flex justify-between items-center border-b border-white/5 cursor-pointer active:bg-white/5 transition-all">
            <div class="flex flex-col"><span class="text-[14px] font-bold">{{ t.returnRateMode }}</span><span class="text-[10px] text-gray-500 uppercase font-black">{{ showReturnRate ? t.syncOn : t.syncOff }}</span></div>
            <div class="w-10 h-5 rounded-full relative transition-all" :class="showReturnRate ? 'bg-cyan-500' : 'bg-gray-800'"><div class="absolute top-1 w-3 h-3 bg-white rounded-full transition-all" :style="{ left: showReturnRate ? '24px' : '4px' }"></div></div>
          </div>
          <div @click="showReturnColorModal = true" class="p-6 flex justify-between items-center border-b border-white/5 cursor-pointer active:bg-white/5 transition-all">
            <div class="flex justify-between items-center gap-4">
              <div class="flex flex-col">
                <span class="text-[14px] font-bold">{{ t.returnColorTitle }}</span>
                <span class="text-[10px] text-gray-500 uppercase font-black">{{ returnColorMode === 'tw' ? t.returnColorTW : t.returnColorUS }}</span>
              </div>
            </div>
            <ChevronRight :size="18" class="text-gray-600" />
          </div>
          <div @click="lang = lang==='zh'?'en':'zh'; localStorage.setItem('lang', lang)" class="p-6 flex justify-between items-center border-b border-white/5 cursor-pointer active:bg-white/5 transition-all">
            <div class="flex flex-col"><span class="text-[14px] font-bold">{{ t.language }}</span><span class="text-[10px] text-gray-500 uppercase font-black">{{ lang==='zh'?'繁體中文':'English' }}</span></div>
            <Languages :size="18" class="text-gray-600" />
          </div>
          
          <!-- 暫時關閉匯入/匯出功能 -->
          <!-- <div @click="showDataModal = true" class="p-6 flex justify-between items-center border-b border-white/5 cursor-pointer active:bg-white/5 transition-all">
            <div class="flex flex-col"><span class="text-[14px] font-bold">{{ t.dataManagement }}</span><span class="text-[10px] text-gray-500 uppercase font-black">JSON</span></div>
            <Layers :size="18" class="text-gray-600" />
          </div>
          <input type="file" accept=".json" ref="fileInput" class="hidden" @change="handleImport" @click.stop> -->
          
          <div @click="showClearModal = true" class="p-6 flex justify-between items-center border-b border-white/5 cursor-pointer active:bg-white/5 transition-all">
            <div class="flex flex-col"><span class="text-[14px] font-bold text-white">{{ t.clearManagement }}</span></div>
            <ChevronRight :size="18" class="text-gray-600" />
          </div>
          <div class="p-6 flex justify-between items-center px-6"><span class="text-[14px] font-bold text-gray-400">{{ t.appVer }}</span><span class="text-[10px] font-mono text-cyan-500 font-black bg-cyan-500/10 px-2 py-1 rounded-lg">{{ version }}</span></div>
        </div>
      </div>
    </main>

    <nav class="fixed bottom-0 left-0 right-0 pb-10 pt-4 px-10 flex justify-center z-[100] pointer-events-auto">
      <div class="bg-[#121212]/95 backdrop-blur-3xl px-10 py-3 rounded-full border border-white/10 shadow-2xl flex items-center gap-16">
        <button @click="viewMode='list'; tooltip=null;" :class="viewMode === 'list' ? 'text-cyan-400' : 'text-gray-700'"><LayoutDashboard :size="22" /></button>
        <button @click="editingId=null; form={name:'', symbol:'', type:'TW', amount:0, price:null, cost:null, currency:'TWD'}; showModal=true" class="bg-cyan-500 text-black w-12 h-12 rounded-full flex items-center justify-center -mt-12 border-[5px] border-[#050505] active:scale-90 shadow-xl transition-all shadow-cyan-500/20"><Plus :size="24" stroke-width="3.5" /></button>
        <button @click="viewMode='charts'; tooltip=null;" :class="viewMode === 'charts' ? 'text-cyan-400' : 'text-gray-700'"><PieChart :size="22" /></button>
      </div>
    </nav>

    <div v-if="showModal" class="fixed inset-0 bg-black/95 z-[2000] flex items-end">
      <div class="bg-gradient-to-b from-[#1b1b1b] to-[#101010] w-full p-5 pb-10 rounded-t-[2rem] border-t border-white/10 animate-in slide-in-from-bottom-full max-h-[90vh] overflow-y-auto shadow-2xl">
        <div class="flex justify-between items-start mb-5">
          <div>
            <p class="text-[9px] font-black uppercase text-cyan-400 tracking-widest mb-1">{{ t.types[form.type] }}</p>
            <h2 class="text-2xl font-black text-white tracking-tight">{{ editingId ? t.modalEdit : t.modalAdd }}</h2>
          </div>
          <button @click="closeModal" class="p-2.5 bg-white/5 border border-white/10 rounded-full active:scale-90"><X :size="16" /></button>
        </div>
        <div class="space-y-5 text-left">
          <div class="grid grid-cols-5 gap-1.5 bg-black/40 p-1.5 rounded-2xl border border-white/5">
            <button v-for="tp in ['TW','US','CRYPTO','CASH','LIABILITY']" :key="tp" @click="form.type=tp; form.currency=['US','CRYPTO'].includes(tp) ? 'USD' : 'TWD'; form.symbol=''; presetSearchQuery=''; currentPriceHint=0;" :class="form.type===tp ? 'bg-cyan-400 text-black shadow-lg shadow-cyan-500/10' : 'text-gray-600 bg-white/[0.03]'" class="min-h-12 px-1 rounded-xl font-black text-[8px] uppercase transition-all active:scale-95">{{ t.types[tp] }}</button>
          </div>
          
          <div v-if="presets[form.type]" class="relative z-[2002]">
            <p class="text-[9px] font-black text-gray-600 ml-2 mb-1 uppercase tracking-widest">{{ t.selectPreset }}</p>
            <div class="relative">
              <input v-model="presetSearchQuery" @focus="showPresetMenu = true" :placeholder="t.selectPreset" class="w-full bg-black/35 p-4 pl-11 pr-11 rounded-2xl border border-white/10 outline-none text-sm font-bold text-white focus:border-cyan-500/50">
              <Search :size="16" class="absolute left-4 top-4 text-cyan-500/80" />
              <button @click="showPresetMenu = !showPresetMenu" class="absolute right-4 top-4 text-gray-500"><ChevronDown :size="17" :class="{ 'rotate-180': showPresetMenu }" /></button>
            </div>
            <div v-if="showPresetMenu" class="absolute top-full left-0 right-0 z-[2003] mt-2 bg-[#1b1b1b] border border-white/10 rounded-2xl shadow-2xl max-h-64 overflow-y-auto">
              <div v-for="p in filteredPresets" :key="p.s" @click="applyPreset(p)" class="p-4 border-b border-white/5 active:bg-cyan-500/20 flex justify-between items-center gap-3 cursor-pointer">
                <div class="flex flex-col text-left min-w-0">
                  <span class="font-bold text-sm text-white truncate">{{ p.n }}</span>
                  <span class="text-[8px] text-gray-600 font-black uppercase tracking-widest">{{ t.labelSymbol }}</span>
                </div>
                <span class="text-[11px] text-cyan-300 bg-cyan-500/10 border border-cyan-400/10 rounded-lg px-2 py-1 font-mono font-black">{{ p.s }}</span>
              </div>
            </div>
          </div>

          <div class="space-y-4 bg-black/20 border border-white/[0.06] rounded-[1.5rem] p-4">
            <div v-if="!['CASH','LIABILITY'].includes(form.type)">
                <p class="text-[9px] font-black text-gray-600 ml-2 uppercase tracking-widest">{{ t.labelSymbol }}</p>
                <input v-model="form.symbol" @blur="getLivePrice(false)" :placeholder="t.labelSymbol" class="w-full bg-white/5 p-4 rounded-2xl border border-white/10 outline-none uppercase font-mono text-sm focus:border-cyan-500/50">
            </div>
            <div><p class="text-[9px] font-black text-gray-600 ml-2 mb-1 uppercase">{{ t.labelName }}</p><input v-model="form.name" class="w-full bg-white/5 p-4 rounded-2xl border border-white/10 outline-none text-sm font-bold focus:border-cyan-500/30"></div>
            <div v-if="['CASH','LIABILITY'].includes(form.type)" class="flex bg-black p-1 rounded-2xl gap-1 border border-white/5">
              <button v-for="curr in ['TWD','USD']" :key="curr" @click="form.currency=curr" :class="form.currency===curr ? 'bg-gray-700 text-white' : 'text-gray-500'" class="flex-1 py-2.5 rounded-xl font-black text-[10px] transition-all">{{ curr }}</button>
            </div>
            <div class="grid grid-cols-2 gap-4">
                <div :class="['CASH','LIABILITY'].includes(form.type)?'col-span-2':''">
                  <p class="text-[9px] font-black text-gray-600 ml-2 mb-1 uppercase">{{ (['TW','US'].includes(form.type)) ? t.labelAmount : (form.type==='CRYPTO' ? t.labelQty : t.unitCash) }}</p>
                  <input v-model.number="form.amount" type="number" step="any" class="w-full bg-white/5 p-4 rounded-2xl border border-white/10 outline-none text-sm font-bold focus:border-cyan-500/50">
                </div>
                <div v-if="!['CASH','LIABILITY'].includes(form.type)">
                  <p class="text-[9px] font-black text-gray-600 ml-2 mb-1 uppercase">{{ t.curPrice }}</p>
                  <div class="relative"><input v-model.number="form.price" type="number" step="any" class="w-full bg-white/5 p-4 rounded-2xl border border-white/10 outline-none text-sm font-mono focus:border-cyan-400">
                  <div v-if="isFetchingPrice" class="absolute right-3 top-4 text-cyan-500 animate-spin"><Loader2 :size="14" /></div></div>
                </div>
                <div v-if="showReturnRate && !['CASH','LIABILITY'].includes(form.type)" class="col-span-2">
                  <p class="text-[9px] font-black text-gray-600 ml-2 mb-1 uppercase">{{ t.costLabel }}</p>
                  <input v-model.number="form.cost" type="number" step="any" class="w-full bg-white/5 p-4 rounded-2xl border border-white/10 outline-none text-sm font-mono focus:border-cyan-400">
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
            <div v-if="!['CASH','LIABILITY'].includes(form.type) && form.amount > 0 && form.price > 0" class="bg-cyan-950/20 p-4 rounded-2xl border border-cyan-500/20 flex flex-col gap-2 mt-2 animate-in zoom-in duration-300">
               <div class="flex justify-between items-center text-[11px] font-bold text-gray-400">
                 <span>{{ t.currentValue }}</span>
                 <span class="text-white font-mono text-[14px]">
                   {{ formatValue(form.amount * form.price, 2) }}
                   <span class="text-[10px] text-gray-400 ml-0.5">{{ form.type === 'TW' ? 'TWD' : form.type === 'US' ? 'USD' : form.type === 'CRYPTO' ? 'U' : '' }}</span>
                 </span>
               </div>
               <template v-if="showReturnRate && form.cost > 0">
                 <div class="flex justify-between items-center text-[11px] font-bold text-gray-400">
                   <span>{{ t.totalCost }}</span>
                   <span class="text-white font-mono text-[14px]">
                     {{ formatValue(form.cost, 2) }}
                     <span class="text-[10px] text-gray-400 ml-0.5">{{ form.type === 'TW' ? 'TWD' : form.type === 'US' ? 'USD' : form.type === 'CRYPTO' ? 'U' : '' }}</span>
                   </span>
                 </div>
                 <div class="flex justify-between items-center text-[11px] font-bold text-gray-400 pt-2 border-t border-white/10 mt-1">
                   <span>{{ t.estROI }}</span>
                   <span class="font-mono text-[14px] font-black" :class="returnToneClass((form.amount * form.price) - form.cost)">
                     {{ (form.amount * form.price) >= form.cost ? '+' : '' }}{{ ((((form.amount * form.price) - form.cost) / form.cost) * 100).toFixed(2) }}%
                   </span>
                 </div>
               </template>
            </div>
          </div>
          <div class="flex gap-3 pt-1">
              <button @click="form = { name: '', symbol: '', type: form.type, amount: 0, price: null, cost: null, currency: ['US','CRYPTO'].includes(form.type) ? 'USD' : 'TWD' }; presetSearchQuery=''; currentPriceHint=0;" class="w-14 h-14 bg-white/5 text-gray-500 rounded-2xl font-black border border-white/10 uppercase transition-all flex items-center justify-center active:bg-white/10 active:scale-95"><Eraser :size="18" /></button>
              <button @click="saveAsset" class="flex-1 h-14 bg-cyan-400 text-black rounded-2xl font-black uppercase shadow-xl active:scale-95 transition-all shadow-cyan-500/20">{{ t.save }}</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Data Management Modal (Disabled)
    <div v-if="showDataModal" class="fixed inset-0 bg-black/80 z-[3000] flex items-center justify-center px-6 animate-in fade-in">
      <div class="bg-[#1a1a1a] border border-white/10 p-6 rounded-[2rem] shadow-2xl w-full max-w-xs text-center animate-in zoom-in duration-200">
        <h3 class="text-lg font-black text-white mb-6">{{ t.dataManagement }}</h3>
        <div class="flex flex-col gap-3">
          <button @click="exportData(); showDataModal = false;" class="w-full py-4 bg-white/5 text-white rounded-xl font-black text-sm active:scale-95 transition-all flex items-center justify-center gap-2">
            <Download :size="18" /> {{ t.exportData }}
          </button>
          <button @click="fileInput.click(); showDataModal = false;" class="w-full py-4 bg-white/5 text-white rounded-xl font-black text-sm active:scale-95 transition-all flex items-center justify-center gap-2">
            <Upload :size="18" /> {{ t.importData }}
          </button>
        </div>
        <button @click="showDataModal = false" class="mt-6 text-gray-500 text-sm font-bold active:scale-95">{{ t.cancel }}</button>
      </div>
    </div>
    -->

    <div v-if="showReturnColorModal" class="fixed inset-0 bg-black/80 z-[3000] flex items-center justify-center px-6 animate-in fade-in">
      <div class="bg-[#1a1a1a] border border-white/10 p-6 rounded-[2rem] shadow-2xl w-full max-w-xs text-left animate-in zoom-in duration-200">
        <h3 class="text-lg font-black text-white mb-5">{{ t.returnColorTitle }}</h3>
        <div class="space-y-3">
          <button @click="returnColorMode = 'tw'; showReturnColorModal = false" class="w-full p-4 rounded-2xl border flex items-center justify-between transition-all active:scale-95" :class="returnColorMode === 'tw' ? 'bg-white text-black border-white' : 'bg-white/5 text-white border-white/10'">
            <span class="text-sm font-black">{{ t.returnColorTW }}</span>
            <span class="text-[10px] font-black" :class="returnColorMode === 'tw' ? 'text-black/60' : 'text-gray-500'">TW</span>
          </button>
          <button @click="returnColorMode = 'us'; showReturnColorModal = false" class="w-full p-4 rounded-2xl border flex items-center justify-between transition-all active:scale-95" :class="returnColorMode === 'us' ? 'bg-white text-black border-white' : 'bg-white/5 text-white border-white/10'">
            <span class="text-sm font-black">{{ t.returnColorUS }}</span>
            <span class="text-[10px] font-black" :class="returnColorMode === 'us' ? 'text-black/60' : 'text-gray-500'">US</span>
          </button>
        </div>
        <button @click="showReturnColorModal = false" class="mt-5 w-full py-3 bg-white/5 text-white rounded-xl font-black text-sm active:scale-95 transition-all">{{ t.cancel }}</button>
      </div>
    </div>

    <!-- Unified Clear Data Modal -->
    <div v-if="showClearModal" class="fixed inset-0 bg-black/80 z-[3000] flex items-center justify-center px-6 animate-in fade-in">
      <div class="bg-[#1a1a1a] border border-white/10 p-6 rounded-[2rem] shadow-2xl w-full max-w-xs text-center animate-in zoom-in duration-200">
        <Trash2 :size="32" class="text-red-500 mx-auto mb-4" />
        <h3 class="text-lg font-black text-red-500 mb-2">{{ user ? t.clearCloud : t.clearLocal }}</h3>
        <p class="text-[12px] text-gray-400 mb-6 font-bold">{{ user ? t.confirmClearCloud : t.confirmClearLocal }}</p>
        <div class="flex gap-3">
          <button @click="showClearModal = false" class="flex-1 py-3 bg-white/5 text-white rounded-xl font-black text-sm active:scale-95 transition-all">{{ t.cancel }}</button>
          <button @click="user ? clearCloudData() : clearLocalData()" class="flex-1 py-3 bg-red-500/20 text-red-500 border border-red-500/20 rounded-xl font-black text-sm active:scale-95 transition-all">{{ t.confirm }}</button>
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
