/**
 * TradeMatrix — Trung Tâm Phân Tích Tín Hiệu Chuyên Sâu V2 PRO (100% Tiếng Việt)
 * - Thiết kế buồng lái 3 tầng chuẩn TradingView + Coinglass + Bookmap
 * - Biểu đồ Nến trực tiếp 60fps (.update từng tick), múi giờ Việt Nam (UTC+7), độ chính xác thập phân động theo từng coin
 * - Đồng bộ 100% trục thời gian & mép phải giữa Biểu đồ Nến (trên) và Biểu đồ Cột Delta + Đường CVD (dưới)
 * - Nạp sẵn lịch sử aggTrades 60 giây khi mở mã -> không bao giờ bị +0 $ hay 50/50 ảo
 * - Đồng hồ kim 2 phe (Speedometer) + 4 Cột Dòng Tiền & Nhiên Liệu có Vạch Vàng Mốc Chuẩn + Thang Sổ Lệnh 5 Cấp Bookmap
 * - Tách luồng 100% trên trình duyệt (0% tải PC2, 0% nguy cơ IP Ban cho máy treo Bot) & cách ly theo đúng Gmail đang đăng nhập
 */
(function () {
  "use strict";

  const FAPI_BASE = "https://fapi.binance.com";
  // [V4.1.4 PRO / BOM #225 P1-4 FIX]: Tách 2 luồng WS chuẩn Binance Futures 2026 (/market/stream cho aggTrade/kline/markPrice & /public/stream cho bookTicker/depth20)!
  const WS_MARKET_BASE = "wss://fstream.binance.com/market/stream?streams=";
  const WS_PUBLIC_BASE = "wss://fstream.binance.com/public/stream?streams=";
  const DERIBIT_BASE = "https://www.deribit.com/api/v2/public";
  const VN_TZ_OFFSET_SEC = 7 * 3600; // Giờ Việt Nam (UTC+7) khớp 100% app Binance VN

  // ====== 1. PHÂN LỚP TÀI SẢN ĐỒNG BỘ 100% VỚI core/scanner.py & risk/risk_manager.py ======
  const MAJOR_BASES = new Set(["BTC", "ETH", "SOL", "BNB", "XRP"]);
  const CRYPTO_EXCLUSIONS = new Set(["ON", "BOT", "PENG", "ALU", "ALI"]);
  const ETF_3X_BASES = new Set([
    "SOXL", "SOXS", "TQQQ", "SQQQ", "UPRO", "SPXU", "SPCX",
    "UDOW", "SDOW", "TNA", "TZA", "YINN", "YANG", "TECL", "TECS",
    "LABU", "LABD", "FAS", "FAZ", "KORU", "TMF"
  ]);
  const ETF_2X_BASES = new Set([
    "NVDL", "NVDD", "TSLL", "TSLS", "MSTU", "MSTX", "MSTZ", "CONL",
    "MUU", "MVLL", "SNXX", "SKUU", "SKDD", "UVXY", "BOIL", "KOLD",
    "NUGT", "DUST", "TBT", "CSOPSAMSUNG2L", "CSOPSKHYNIX2L"
  ]);
  const TRADFI_1X_BASES = new Set([
    // SEMICONDUCTOR
    "NVDA", "AMD", "AVGO", "ASML", "AMAT", "MU", "INTC", "MRVL", "TSM", "QCOM", "LRCX", "ARM", "SMCI",
    "STM", "TER", "TXN", "WDC", "KLAC", "ALAB", "APLD", "AXTI", "COHR", "CRDO", "GIGADEV", "MP", "ONDS",
    "SNDK", "SNPS", "SKHYNIX", "SKHY", "SAMSUNG", "SAMSUNGEM", "HANMI", "DRAM", "CXMT", "SECZ", "AAOI",
    "ZHONGJI", "GLW", "CIEN", "FLEX", "AGPU", "SMH",
    // NASDAQ_TECH & ASIAN_TECH
    "QQQ", "AAPL", "MSFT", "AMZN", "GOOGL", "META", "NFLX", "PLTR", "CRM", "ORCL", "ADBE", "PANW", "CRWD",
    "SNOW", "DDOG", "CSCO", "IBM", "NOW", "TEAM", "PATH", "MDB", "NET", "ZS", "ZM", "SHOP", "UBER", "RDDT",
    "OPENAI", "ANTHROPIC", "MINIMAX", "MOONSHOT", "ZHIPU", "ANET", "AKAM", "GTLB", "TTWO", "CYPH", "APP",
    "MELI", "EBAY", "PYPL", "PAYP", "TWST", "CRWV", "CRML", "RAM", "SHAZ", "ACN", "INTW", "TEM", "IONQ", "RUM",
    "BABA", "PDD", "MEITUAN", "TENCENT", "KUAISHOU", "HK0700", "HK1810", "HK0992", "HK0625", "NAVER", "LGELECTRONICS", "SONY", "KSTR",
    // AI_INFRA_ENERGY & CRYPTO_PROXY & EV_AEROSPACE
    "VST", "CEG", "OKLO", "SMR", "VRT", "BE", "FLNC", "URNM",
    "MSTR", "COIN", "BITO", "MARA", "IREN", "HUT", "BMNR", "CBRS", "CRCL",
    "TSLA", "RIVN", "BYD", "NIO", "HYUNDAI", "UNITREE", "RKLB", "ASTS", "RDW",
    // BROAD_INDEX & TRADITIONAL_VALUE
    "SPY", "IWM", "USDEX", "USDBRL", "EWJ", "EWT", "EWY", "EWZ", "EWZS", "EIDO", "KODEX200", "STXX",
    "LLY", "NVO", "PFE", "ABBV", "AMGN", "MRNA", "VKTX", "HIMS", "MDT", "XBI", "UNH", "MRK",
    "JPM", "GS", "BAC", "V", "HOOD", "IBKR", "BX", "BRKB", "SOFI", "CAT", "GEV", "DELL", "HPE",
    "WMT", "COST", "KO", "MCD", "DIS", "NKE", "LITE", "POPMART", "DJT", "AMC", "GME", "WEN",
    "HD", "CVNA", "DKNG", "GPRO", "NOK", "ALL", "PREDICT", "BBX", "BNC", "BSP", "BWET", "FWDI", "LYTE", "NBIS", "OURA", "QNTX", "STRC", "USAR", "ZCSH",
    // COMMODITY_METALS & COMMODITY_ENERGY
    "XAU", "GOLD", "PAXG", "XAG", "SILVER", "XPT", "PLAT", "PLATINUM", "XPD", "PALL", "PALLADIUM",
    "COPPER", "CPR", "HG", "GDX", "GLD", "SLV", "ALUMINIUM", "NICKEL", "NI", "ZINC", "ZN", "LEAD", "PB", "TIN", "SN", "URANIUM", "URA",
    "CL", "CRUDE", "OIL", "WTI", "USO", "BZ", "BRENT", "NATGAS", "NG", "GAS_US", "XOM", "OXY", "XLE", "EQT",
    "WHEAT", "CORN", "SOYBEAN", "SOY", "SUGAR", "COFFEE", "COTTON", "COCOA"
  ]);

  function normalizePair(raw) {
    if (!raw) return "BTCUSDT";
    const s = String(raw).split(":")[0].replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    if (!s) return "BTCUSDT";
    if (s.endsWith("USDT") || s.endsWith("USDC")) return s;
    return s + "USDT";
  }

  function extractBase(pair) {
    const p = normalizePair(pair);
    for (const q of ["USDT", "USDC", "BUSD"]) {
      if (p.endsWith(q) && p.length > q.length) return p.slice(0, -q.length);
    }
    return p;
  }

  function formatDisplayPair(pair) {
    const base = extractBase(pair);
    const p = normalizePair(pair);
    const quote = p.slice(base.length) || "USDT";
    return `${base}/${quote}`;
  }

  function classifyAsset(pair) {
    const base = extractBase(pair);
    if (!CRYPTO_EXCLUSIONS.has(base)) {
      const canonical = (!TRADFI_1X_BASES.has(base) && !ETF_3X_BASES.has(base) && !ETF_2X_BASES.has(base) && base.endsWith("B") &&
        (TRADFI_1X_BASES.has(base.slice(0, -1)) || ETF_3X_BASES.has(base.slice(0, -1)) || ETF_2X_BASES.has(base.slice(0, -1))))
        ? base.slice(0, -1) : base;
      if (ETF_3X_BASES.has(canonical) || ETF_2X_BASES.has(canonical)) return "TRADFI_ETF_3X";
      if (TRADFI_1X_BASES.has(canonical)) return "TRADFI_1X";
    }
    if (MAJOR_BASES.has(base)) return "MAJOR";
    return "ALTCOIN";
  }

  function getPricePrecision(price) {
    const p = Math.abs(Number(price) || 0);
    if (p === 0) return 4;
    if (p >= 1000) return 2;
    if (p >= 10) return 3;
    if (p >= 1) return 4;
    if (p >= 0.05) return 5;
    if (p >= 0.001) return 6;
    return 7;
  }

  function fmtPrice(p) {
    const n = Number(p);
    if (!Number.isFinite(n) || n <= 0) return "--";
    return n.toFixed(getPricePrecision(n));
  }

  function fmtCompactUsd(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return "--";
    const abs = Math.abs(n);
    const sign = n < 0 ? "-" : "";
    if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)}B $`;
    if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)}M $`;
    if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)}K $`;
    return `${sign}${abs.toFixed(0)} $`;
  }

  function fmtAxisCompact(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return "0";
    const abs = Math.abs(n);
    const sign = n < 0 ? "-" : "";
    if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(1)}B`;
    if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(1)}M`;
    if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(0)}K`;
    return `${sign}${abs.toFixed(0)}`;
  }

  // ====== 2. BẢNG MỐC VÀNG THỰC NGHIỆM (ĐỒNG BỘ 1-1 VỚI config/position_tuning.json & core/manual_trade_journal.py) ======
  const ASSET_PROFILES = {
    ALTCOIN: {
      key: "ALTCOIN",
      label: "ALTCOIN · Coin Biến Động Mạnh",
      shortBadge: "ALTCOIN",
      badgeClass: "bg-purple-500/15 text-purple-300 border-purple-500/35",
      note: "Chuẩn quỹ: SL 1.5%–3.5% (1.5×ATR), TP1 1.35% (Soft 50%), Hòa vốn +0.85%, trần Auto 5x. Tránh khi sóng hẹp (<1.6%) hoặc ngược bão BTC.",
      slMin: 1.50, slMax: 3.50, slPct: 2.20, slAtrMult: 1.50, scalpPct: 0.65, bePct: 0.85, tp1Min: 1.35, tp1Max: 2.40, tp1Pct: 1.35, tpAtrMult: 1.30, autoMaxLev: 5, maxChasePct: 0.45, maxSpreadPct: 0.08,
      LONG: { minAtrPct: 1.58, sweetAtrPct: 2.19, minRvol: 1.35, sweetRvol: 2.03, minAdx: 20, rsiMin: 38, rsiMax: 68, z15Min: -1.60, z15Max: 1.45, maxUpperWick: 35, minTakerPct: 58, hint: "Sóng ≥1.6%, dòng tiền ≥1.35x, nến xanh gọn không râu xả đỉnh." },
      SHORT: { minAtrPct: 1.70, sweetAtrPct: 2.44, minRvol: 1.25, sweetRvol: 1.74, minAdx: 22, rsiMin: 35, rsiMax: 72, z15Min: -1.30, z15Max: 1.35, maxLowerWick: 30, minTakerPct: 58, hint: "Sóng ≥1.7%, lực bán ép mạnh, râu dưới <30% chưa có lực đỡ đáy." }
    },
    MAJOR: {
      key: "MAJOR",
      label: "COIN LỚN · BTC / ETH / SOL / BNB / XRP",
      shortBadge: "COIN LỚN",
      badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/35",
      note: "Chuẩn quỹ Coin lớn: SL 1.0%–2.2% (1.25×ATR), TP1 1.05% (Auto 35/65↔50/50), Hòa vốn +0.85%, trần Auto 5x. BÁN chỉ thắng nhanh dưới VWAP & RSI ≤ 52.",
      slMin: 1.00, slMax: 2.20, slPct: 1.70, slAtrMult: 1.25, scalpPct: 0.50, bePct: 0.85, tp1Min: 1.05, tp1Max: 1.80, tp1Pct: 1.05, tpAtrMult: 1.20, autoMaxLev: 5, maxChasePct: 0.35, maxSpreadPct: 0.04,
      LONG: { minAtrPct: 0.75, sweetAtrPct: 1.12, minRvol: 1.15, sweetRvol: 1.46, minAdx: 24, rsiMin: 28, rsiMax: 62, z15Min: -1.65, z15Max: 0.45, maxUpperWick: 32, minTakerPct: 57, hint: "Hồi về gần VWAP rồi bật lên kèm xu hướng ADX rõ nét." },
      SHORT: { minAtrPct: 0.85, sweetAtrPct: 1.03, minRvol: 1.20, sweetRvol: 1.60, minAdx: 24, rsiMin: 22, rsiMax: 52, z15Min: -2.20, z15Max: -0.15, maxUpperWick: 35, maxLowerWick: 38, minTakerPct: 57, hint: "Thuận đà gãy DƯỚI VWAP, RSI ≤ 52, không bắt đỉnh cản tàu." }
    },
    TRADFI_1X: {
      key: "TRADFI_1X",
      label: "CỔ PHIẾU / HÀNG HÓA MỸ 1x (TradFi)",
      shortBadge: "TRADFI 1x",
      badgeClass: "bg-cyan-500/15 text-cyan-300 border-cyan-500/35",
      note: "Chuẩn quỹ TradFi 1x (BOM #251 SSOT): SL 1.00%–1.60% (1.20×ATR), TP1 0.95% (AUTO 35/65↔50/50), Hòa vốn +0.85%, chặn nhiễu AC1 < 0, trần 4x!",
      slMin: 1.00, slMax: 1.60, slPct: 1.20, slAtrMult: 1.20, scalpPct: 0.55, bePct: 0.85, tp1Min: 0.95, tp1Max: 1.60, tp1Pct: 0.95, tpAtrMult: 1.20, autoMaxLev: 4, maxChasePct: 0.40, maxSpreadPct: 0.06,
      LONG: { minAtrPct: 0.55, sweetAtrPct: 1.33, minRvol: 1.00, sweetRvol: 1.66, minAdx: 17, rsiMin: 45, rsiMax: 68, z15Min: 0.00, z15Max: 1.85, maxUpperWick: 33, minTakerPct: 56, hint: "Bắt buộc giá nằm TRÊN VWAP + biên độ sóng ≥ 0.55% + AC1 ≥ 0." },
      SHORT: { minAtrPct: 0.94, sweetAtrPct: 1.64, minRvol: 1.35, sweetRvol: 1.76, minAdx: 18, rsiMin: 32, rsiMax: 68, z15Min: -1.80, z15Max: 0.10, maxLowerWick: 32, minTakerPct: 56, hint: "Giá dưới VWAP, khối lượng ≥ 1.35x, sóng ≥ 0.94% + AC1 ≥ 0." }
    },
    TRADFI_ETF_3X: {
      key: "TRADFI_ETF_3X",
      label: "ETF ĐÒN BẨY 2x–3x (Biến Động Siêu Mạnh)",
      shortBadge: "ETF 2x–3x",
      badgeClass: "bg-orange-500/15 text-orange-300 border-orange-500/35",
      note: "Chuẩn quỹ ETF 2x–3x: SL 1.8%–3.5% (1.3×ATR), TP1 2.00% (AUTO 35/65↔50/50), Hòa vốn +2.00%, trần cứng 2x!",
      slMin: 1.80, slMax: 3.50, slPct: 2.75, slAtrMult: 1.30, scalpPct: 0.90, bePct: 2.00, tp1Min: 2.00, tp1Max: 4.50, tp1Pct: 2.00, tpAtrMult: 1.30, autoMaxLev: 2, maxChasePct: 0.55, maxSpreadPct: 0.10,
      LONG: { minAtrPct: 1.85, sweetAtrPct: 1.95, minRvol: 1.20, sweetRvol: 2.28, minAdx: 17, rsiMin: 40, rsiMax: 64, z15Min: -0.60, z15Max: 1.80, maxUpperWick: 30, minTakerPct: 57, hint: "Nến xanh thân sạch (râu trên ≤ 30%) + tiền vào mạnh." },
      SHORT: { minAtrPct: 2.10, sweetAtrPct: 2.30, minRvol: 1.10, sweetRvol: 1.45, minAdx: 18, rsiMin: 35, rsiMax: 58, z15Min: -1.80, z15Max: 0.30, maxLowerWick: 35, minTakerPct: 57, hint: "Nến đỏ thân sạch (râu dưới ≤ 35%), tránh bán khi có đỡ đáy." }
    }
  };

  // ====== 3. TRẠNG THÁI RUNTIME ======
  const state = {
    initialized: false,
    activeTab: false,
    symbol: "BTCUSDT",
    timeframe: "1m",
    soundEnabled: true,
    autoWatchEnabled: true,
    autoEnterEnabled: false,
    pc2NativeAuto: { enabled: false, min_score: 6, min_power: 75, side_filter: "BOTH", leverage: 5, margin_pct: 3.0, skip_exhaustion_8: true, last_status: "", last_symbol: "" },
    liquidityShield: { mode: "smart", in_weekend_window: false, ready: false, locked: false, breakout_unlocked: false, pct: 100.0, unlock_pct: 115, status_text: "" },
    autoSideFilter: "BOTH", // BOTH | LONG | SHORT
    minScoreThreshold: 6,
    minPowerThreshold: 75,
    lastAutoAckText: "",
    lastGlobalAutoEnterTs: 0, // [V4.0.4 PRO FIX]: Giãn cách toàn cục 4s giữa 2 lệnh Auto-Entry chống ghi đè nhau trên bot_commands/{uid}!
    lastHtmlCache: new Map(),
    watchK5mCache: new Map(),
    watchK1hCache: new Map(),
    watchK4hCache: new Map(),
    watchFundingCache: new Map(),
    isScanningWatchlist: false,
    pendingOpenSymbol: "",
    lastK1hRefreshTs: 0,
    lastChartBarTime: 0,
    logFilter: "ALL",
    auditWindow: "2h", // [V3.0 PRO]: Mặc định cửa sổ trượt 2 Giờ (+23.8% Edge thực nghiệm!)
    lastWarnSig: "",
    lastWarnSoundTs: 0,
    lastCompass2hSide: "",
    compassFlipNotice: null,
    showVwap: true,
    showVwap3tf: false, // [V4.1.2 PRO]: Mặc định TẮT — chỉ hiện đúng 1 VWAP của khung đang xem (1p/5p/15p), bấm VWAP 3K mới hiện cả 3!
    showDailyLevels: false, // [V4.1.2 PRO]: Mốc Ngày (PDH / PDL / Mở ngày 07:00 VN) — mặc định TẮT cho gọn
    showOteFvg: false, // [V4.1.5 PRO]: Đường ICT OTE (0.62 · 0.705 · 0.79) & tâm CE FVG (M5/M15) — mặc định TẮT cho gọn chart
    showIctGuide: false, // [V4.1.6 PRO]: Hộp hướng dẫn nhanh cách phối hợp Đồng Hồ + VWAP + ICT (mặc định đóng)
    showCopyRuler: true, // [V4.1.7 PRO]: Cho phép thu gọn nhanh dải Copy mốc giá để mở rộng chart tối đa
    copyDecimalComma: true, // [V4.1.2 PRO]: Mặc định dấu phẩy VN (0,01759) khớp 100% Binance Tiếng Việt (/vi/futures/)
    showEma: true,
    showSuperTrend: true,
    showVolumeProfile: true,
    showWalls: true,
    subpaneMode: "cvd", // "cvd" | "rs"
    pinnedSymbols: [],
    radarCandidates: [],
    openPositions: [],
    prevOpenPosKeys: new Set(),
    pc2Audit: null,
    autoAdoptEnabled: false,
    manualTamTangEnabled: false,
    cppiBoostEnabled: false,
    botRunning: false,
    verificationLog: [],
    lastAutoEnterTs: new Map(),
    lastKlineMsgTs: 0,
    lastAggTradeTs: 0,
    lastFastTickTs: 0,
    lastLiveResyncTs: 0,
    _pendingFastTick: null,
    _fastRafId: 0,
    _lastFastPrice: 0,
    _lastHeavyRenderTs: 0,
    _closedCvdBase: { key: "", sum: 0 },
    _watchScanCursor: 0,

    klines1m: [],
    klines5m: [],
    klines15m: [],
    klines1h: [],
    klines4h: [],
    trades60s: [],
    cvdSeries1m: new Map(), // vnTimeSec -> deltaQuote (chỉ dùng riêng cho state.cvdSeries1mSymbol)
    cvdSeries1mSymbol: "",
    orderbook: { bids: [], asks: [], bestBid: 0, bestAsk: 0, prevTopBidWall: null, prevTopAskWall: null, wallEvent: "", wallEventTs: 0 },
    fundingRate: 0,
    nextFundingTime: 0,
    markPrice: 0,
    oiCurrent: 0,
    oiChange5mPct: 0,
    oiPrice5mPct: 0,
    oiChange15mPct: 0,
    oiChange1hPct: 0,
    oiPrice15mPct: 0,
    oiPrice1hPct: 0,
    dailyLevels: { pdh: 0, pdl: 0, dayOpen: 0 },
    dailyPriceLines: [],
    lastDailyLineKey: "",
    oteFvgPriceLines: [],
    lastOteFvgLineKey: "",
    priceAlerts: new Map(), // key `${symbol}:${levelId}` -> { symbol, levelId, label, targetPrice, sideNeeded, armedAt }
    alertPriceLines: [],
    lastAlertLineKey: "",
    optionsLevels: null,
    streamStatus: "⏳ Đang kết nối Binance...",
    unsupportedSymbol: false,
    chartDataVersion: "",
    syncingTimeScale: false,
    lastPriceLineKey: "",
    loadSeq: 0,
    abortCtrl: null,
    isLoadingSymbol: false,
    loadedSymbol: "",

    btc: { price: 0, chg1m: 0, chg3m: 0, chg5m: 0, chg15m: 0, klines1m: [], klines5m: [], klines15m: [], klines1h: [] },
    watchScores: new Map(),
    lastAlertTs: new Map(),
    activeAlertChips: new Map(),
    ackedAlerts: new Map(), // [V4.1.5 PRO]: pair -> { side, ts } — xác nhận người dùng đã bấm/đang xem mã này để không spam banner "Bấm xem ngay"
    latestAlertBanner: null,
    hasSyncedPositionsOnce: false,
    lastFillSoundByKey: new Map(),
    quickLeverage: 5,
    quickMarginPct: 3,
    accountEquity: 0,
    availableBalance: 0,
    usedMargin: 0,
    pc2MaxLeverage: 5,
    pc2MaxOpenTrades: 3,
    pc2AtRiskCount: -1,
    pc2FreeRollCount: 0,
    pc2FreeRollRecycling: true,
    userUid: "",
    fapiBackoffUntil: 0, // [V4.1.19 PRO]: Cầu dao 418/429 bảo vệ IP chung khi treo Web + Bot cùng máy PC2!
    userEmail: "",
    manualJournal: null,
    journalFilter: "ALL",
    bellHistoryByPair: new Map(), // pair -> [{ts, side, score, powerPct, price, timeStr}]
    lastSnapshotSyncTs: new Map(),
    layoutPrefs: { leftPct: 67, mainH: 335, cvdH: 125 },
    splittersBound: false,

    mainWs: null,
    publicWs: null,
    btcWs: null,
    pollTimer: null,
    uiTimer: null,
    watchPollTimer: null,

    chart: null,
    candleSeries: null,
    vwapSeries: null,
    vwapUpperSeries: null,
    vwapLowerSeries: null,
    vwapUpper2Series: null,
    vwapLower2Series: null,
    ema20Series: null,
    ema50Series: null,
    stBullSeries: null,
    stBearSeries: null,
    priceLines: [],
    vpPriceLines: [],
    lastVpLineKey: "",
    vwap3tfPriceLines: [],
    lastVwap3tfLineKey: "",
    cvdChart: null,
    deltaHistSeries: null,
    cvdLineSeries: null,
    rsLineSeries: null,
    rsZeroSeries: null,
    resizeObserver: null
  };

  // ====== 4. CHỈ BÁO TOÁN HỌC ======
  function toVnSec(ms) {
    return Math.floor(Number(ms) / 1000) + VN_TZ_OFFSET_SEC;
  }

  function calcEMA(closes, period) {
    const out = [];
    if (!closes.length) return out;
    const k = 2 / (period + 1);
    let ema = closes[0];
    for (let i = 0; i < closes.length; i++) {
      ema = i === 0 ? closes[0] : closes[i] * k + ema * (1 - k);
      out.push(ema);
    }
    return out;
  }

  function calcRSI(closes, period = 14) {
    if (closes.length <= period) return 50;
    let gains = 0, losses = 0;
    for (let i = 1; i <= period; i++) {
      const diff = closes[i] - closes[i - 1];
      if (diff >= 0) gains += diff;
      else losses -= diff;
    }
    let avgGain = gains / period;
    let avgLoss = losses / period;
    for (let i = period + 1; i < closes.length; i++) {
      const diff = closes[i] - closes[i - 1];
      avgGain = (avgGain * (period - 1) + (diff > 0 ? diff : 0)) / period;
      avgLoss = (avgLoss * (period - 1) + (diff < 0 ? -diff : 0)) / period;
    }
    if (avgLoss === 0) return 100;
    return 100 - 100 / (1 + avgGain / avgLoss);
  }

  function calcATRPct(klines, period = 14) {
    if (klines.length < period + 2) return 0;
    const trs = [];
    for (let i = 1; i < klines.length; i++) {
      const h = klines[i].high, l = klines[i].low, pc = klines[i - 1].close;
      trs.push(Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)));
    }
    const slice = trs.slice(-period);
    const atr = slice.reduce((a, b) => a + b, 0) / slice.length;
    return (atr / Math.max(klines[klines.length - 1].close || 1, 1e-12)) * 100;
  }

  function calcADXFull(klines, period = 14) {
    if (!Array.isArray(klines) || klines.length < period * 2 + 2) return { adx: 20, diPlus: 20, diMinus: 20 };
    const tr = [], plusDM = [], minusDM = [];
    for (let i = 1; i < klines.length; i++) {
      const cur = klines[i], prev = klines[i - 1];
      const up = cur.high - prev.high, down = prev.low - cur.low;
      plusDM.push(up > down && up > 0 ? up : 0);
      minusDM.push(down > up && down > 0 ? down : 0);
      tr.push(Math.max(cur.high - cur.low, Math.abs(cur.high - prev.close), Math.abs(cur.low - prev.close)));
    }
    let smTR = tr.slice(0, period).reduce((a, b) => a + b, 0);
    let smP = plusDM.slice(0, period).reduce((a, b) => a + b, 0);
    let smM = minusDM.slice(0, period).reduce((a, b) => a + b, 0);
    let lastPdi = 20, lastMdi = 20;
    const dxs = [];
    for (let i = period; i < tr.length; i++) {
      smTR = smTR - smTR / period + tr[i];
      smP = smP - smP / period + plusDM[i];
      smM = smM - smM / period + minusDM[i];
      lastPdi = smTR > 0 ? (100 * smP) / smTR : 0;
      lastMdi = smTR > 0 ? (100 * smM) / smTR : 0;
      const sum = lastPdi + lastMdi;
      dxs.push(sum > 0 ? (100 * Math.abs(lastPdi - lastMdi)) / sum : 0);
    }
    if (!dxs.length) return { adx: 20, diPlus: lastPdi, diMinus: lastMdi };
    const recent = dxs.slice(-period);
    return {
      adx: recent.reduce((a, b) => a + b, 0) / recent.length,
      diPlus: lastPdi,
      diMinus: lastMdi
    };
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function upsertSortedCandle(arr, candle, maxLen = 180) {
    if (!Array.isArray(arr) || !candle || !Number.isFinite(candle.time)) return;
    if (!arr.length) {
      arr.push(candle);
      return;
    }
    const lastIdx = arr.length - 1;
    const lastTime = arr[lastIdx].time;
    if (candle.time === lastTime) {
      arr[lastIdx] = candle;
      return;
    }
    if (candle.time > lastTime) {
      arr.push(candle);
      if (arr.length > maxLen) arr.shift();
      return;
    }
    // [V4.1.1 PRO P0-2 FIX]: Nến đóng phút trước về sau tick phút mới -> cập nhật đúng vị trí, CẤM push() gây đảo thứ tự!
    for (let i = lastIdx - 1; i >= Math.max(0, lastIdx - 5); i--) {
      if (arr[i].time === candle.time) {
        arr[i] = candle;
        return;
      }
      if (arr[i].time < candle.time) {
        arr.splice(i + 1, 0, candle);
        if (arr.length > maxLen) arr.shift();
        return;
      }
    }
  }

  function calcRollingVWAP(klines, windowSize = 48) {
    const result = [];
    for (let i = 0; i < klines.length; i++) {
      const start = Math.max(0, i - windowSize + 1);
      let sumPV = 0, sumV = 0;
      for (let j = start; j <= i; j++) {
        const tp = (klines[j].high + klines[j].low + klines[j].close) / 3;
        const v = Math.max(klines[j].volume || 0, 1e-9);
        sumPV += tp * v;
        sumV += v;
      }
      const vwap = sumV > 0 ? sumPV / sumV : klines[i].close;
      let sumVar = 0;
      for (let j = start; j <= i; j++) {
        const tp = (klines[j].high + klines[j].low + klines[j].close) / 3;
        const v = Math.max(klines[j].volume || 0, 1e-9);
        sumVar += v * Math.pow(tp - vwap, 2);
      }
      const std = Math.sqrt(sumVar / Math.max(sumV, 1e-9));
      const z = std > 1e-12 ? (klines[i].close - vwap) / std : 0;
      result.push({
        time: klines[i].time,
        vwap,
        std,
        upper: vwap + 1.0 * std,
        lower: vwap - 1.0 * std,
        upper2: vwap + 2.0 * std,
        lower2: vwap - 2.0 * std,
        z
      });
    }
    return result;
  }

  // [V4.0 INSTITUTIONAL]: SuperTrend (ATR 10, mult 3.0)
  function calcSuperTrend(klines, period = 10, mult = 3.0) {
    if (!Array.isArray(klines) || klines.length < period + 2) return [];
    const n = klines.length;
    const tr = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      const cur = klines[i];
      const prevC = i > 0 ? klines[i - 1].close : cur.close;
      tr[i] = Math.max(cur.high - cur.low, Math.abs(cur.high - prevC), Math.abs(cur.low - prevC));
    }
    const atr = new Array(n).fill(0);
    const alpha = 1 / period;
    atr[0] = tr[0];
    for (let i = 1; i < n; i++) atr[i] = atr[i - 1] * (1 - alpha) + tr[i] * alpha;

    const ub = new Array(n).fill(0);
    const lb = new Array(n).fill(0);
    const dir = new Array(n).fill(1);
    const out = [];
    for (let i = 0; i < n; i++) {
      const hl2 = (klines[i].high + klines[i].low) / 2;
      const ubBasic = hl2 + mult * atr[i];
      const lbBasic = hl2 - mult * atr[i];
      if (i === 0) {
        ub[i] = ubBasic; lb[i] = lbBasic; dir[i] = 1;
      } else {
        ub[i] = (ubBasic < ub[i - 1] || klines[i - 1].close > ub[i - 1]) ? ubBasic : ub[i - 1];
        lb[i] = (lbBasic > lb[i - 1] || klines[i - 1].close < lb[i - 1]) ? lbBasic : lb[i - 1];
        if (dir[i - 1] === 1) dir[i] = klines[i].close < lb[i] ? -1 : 1;
        else dir[i] = klines[i].close > ub[i] ? 1 : -1;
      }
      out.push({ time: klines[i].time, value: dir[i] === 1 ? lb[i] : ub[i], dir: dir[i] });
    }
    return out;
  }

  // [V4.0 INSTITUTIONAL + BOM #240B VP06]: Rolling 24h Volume Profile (96 x 15m CLOSED bars -> POC / VAH / VAL, Zero-Lookahead parity 1-1 PC2)
  function calcVolumeProfile24h(klines15m) {
    if (!Array.isArray(klines15m) || klines15m.length < 12) return null;
    const closedSrc = klines15m.length >= 13 ? klines15m.slice(0, -1) : klines15m;
    const win = closedSrc.slice(-96);
    let pMin = Infinity, pMax = -Infinity;
    for (const c of win) {
      if (c.low < pMin) pMin = c.low;
      if (c.high > pMax) pMax = c.high;
    }
    if (!Number.isFinite(pMin) || !Number.isFinite(pMax) || pMax <= pMin * 1.0001) {
      const lc = win[win.length - 1].close;
      return { poc: lc, vah: lc, val: lc };
    }
    const nBins = 20;
    const step = (pMax - pMin) / nBins;
    const bins = new Array(nBins).fill(0);
    let totalV = 0;
    for (const c of win) {
      const tp = (c.high + c.low + c.close) / 3;
      const idx = Math.max(0, Math.min(nBins - 1, Math.floor((tp - pMin) / step)));
      const v = Math.max(c.quoteVol || (c.volume * c.close) || 0, 0);
      bins[idx] += v;
      totalV += v;
    }
    let pocI = 0;
    for (let i = 1; i < nBins; i++) if (bins[i] > bins[pocI]) pocI = i;
    const poc = pMin + (pocI + 0.5) * step;
    if (totalV <= 0) return { poc, vah: pMax, val: pMin };
    let acc = bins[pocI], loI = pocI, hiI = pocI;
    while (acc < 0.70 * totalV && (loI > 0 || hiI < nBins - 1)) {
      const lv = loI > 0 ? bins[loI - 1] : -1;
      const rv = hiI < nBins - 1 ? bins[hiI + 1] : -1;
      if (rv >= lv && hiI < nBins - 1) { hiI += 1; acc += bins[hiI]; }
      else if (loI > 0) { loI -= 1; acc += bins[loI]; }
      else break;
    }
    return { poc, vah: pMin + (hiI + 1) * step, val: pMin + loI * step };
  }

  // [BOM #241 — OPP_FVG_1H WALL (ZERO-LOOKAHEAD PARITY 1-1 PC2)]:
  // Quét tối đa 36 nến 1H ĐÃ ĐÓNG (loại nến cuối đang chạy) tìm FVG đối kháng chưa lấp chắn trong [0.10%, 0.95*tp1Pct].
  function hasOppFvg1hWall(klines1h, side, price, tp1PctRatio = 0.0135) {
    if (!Array.isArray(klines1h) || klines1h.length < 5 || !Number.isFinite(price) || price <= 0) {
      return { hit: false, distPct: 0 };
    }
    const closed1h = klines1h.slice(0, -1);
    const win = closed1h.slice(-36);
    const n = win.length;
    if (n < 4) return { hit: false, distPct: 0 };
    const isLong = String(side || "").toUpperCase() !== "SHORT";
    const minGap = 0.0008;
    const maxAhead = Math.max(0.0020, Number(tp1PctRatio || 0.0135) * 0.95);
    let nearest = null;
    for (let k = 2; k < n; k++) {
      if (isLong) {
        if (win[k].high < win[k - 2].low * (1 - minGap)) {
          const loG = win[k].high, hiG = win[k - 2].low;
          let filled = false;
          for (let j = k + 1; j < n; j++) { if (win[j].close > hiG) { filled = true; break; } }
          if (!filled) {
            const dist = (loG - price) / price;
            if (dist >= 0.0010 && dist <= maxAhead && (nearest === null || dist < nearest)) nearest = dist;
          }
        }
      } else {
        if (win[k].low > win[k - 2].high * (1 + minGap)) {
          const loG = win[k - 2].high, hiG = win[k].low;
          let filled = false;
          for (let j = k + 1; j < n; j++) { if (win[j].close < loG) { filled = true; break; } }
          if (!filled) {
            const dist = (price - hiG) / price;
            if (dist >= 0.0010 && dist <= maxAhead && (nearest === null || dist < nearest)) nearest = dist;
          }
        }
      }
    }
    return nearest === null ? { hit: false, distPct: 0 } : { hit: true, distPct: Math.round(nearest * 100000) / 1000 };
  }

  // [BOM #248C + BOM #267D P1-10 + BOM #267E C2 FIX — SMT vs BTC + TIMESTAMP ALIGNMENT (1800s 15m / 7200s 1h, PARITY 1-1 PC2)]:
  function detectSmtVsBtcClosed(kSym, kBtc, side, halfWin = 8, maxLagSec = 1800) {
    const out = { available: false, bullSmt: false, bearSmt: false, adverseSmt: false, proSmt: false };
    if (!Array.isArray(kSym) || !Array.isArray(kBtc) || kSym.length < (2 * halfWin + 2) || kBtc.length < (2 * halfWin + 2)) {
      return out;
    }
    const sc = kSym.slice(0, -1);
    const bc = kBtc.slice(0, -1);
    const toSec = (bar) => {
      const raw = Number(bar?.time || bar?.openTime || 0);
      if (!Number.isFinite(raw) || raw <= 0) return 0;
      return raw > 1e11 ? Math.floor(raw / 1000) : Math.floor(raw);
    };
    let sAligned = sc;
    let bAligned = bc;
    const sLastTs = toSec(sc[sc.length - 1]);
    const bLastTs = toSec(bc[bc.length - 1]);
    if (sLastTs > 0 && bLastTs > 0) {
      if (Math.abs(sLastTs - bLastTs) > maxLagSec) return out;
      const bMap = new Map();
      for (const bar of bc) {
        const ts = toSec(bar);
        if (ts > 0) bMap.set(Math.floor(ts / 60), bar);
      }
      const sPairs = [];
      const bPairs = [];
      for (const bar of sc) {
        const ts = toSec(bar);
        if (ts <= 0) continue;
        const match = bMap.get(Math.floor(ts / 60));
        if (match) {
          sPairs.push(bar);
          bPairs.push(match);
        }
      }
      if (sPairs.length < 2 * halfWin) return out;
      sAligned = sPairs;
      bAligned = bPairs;
    }
    const s1 = sAligned.slice(-2 * halfWin, -halfWin);
    const s2 = sAligned.slice(-halfWin);
    const b1 = bAligned.slice(-2 * halfWin, -halfWin);
    const b2 = bAligned.slice(-halfWin);
    const sHi1 = Math.max(...s1.map(x => Number(x.high || 0)));
    const sHi2 = Math.max(...s2.map(x => Number(x.high || 0)));
    const sLo1 = Math.min(...s1.map(x => Number(x.low || 0)));
    const sLo2 = Math.min(...s2.map(x => Number(x.low || 0)));
    const bHi1 = Math.max(...b1.map(x => Number(x.high || 0)));
    const bHi2 = Math.max(...b2.map(x => Number(x.high || 0)));
    const bLo1 = Math.min(...b1.map(x => Number(x.low || 0)));
    const bLo2 = Math.min(...b2.map(x => Number(x.low || 0)));
    if (![sHi1, sHi2, sLo1, sLo2, bHi1, bHi2, bLo1, bLo2].every(v => Number.isFinite(v) && v > 0)) return out;
    const bullSmt = (bLo2 < bLo1 && sLo2 > sLo1) || (sHi2 > sHi1 && bHi2 < bHi1);
    const bearSmt = (bHi2 > bHi1 && sHi2 < sHi1) || (sLo2 < sLo1 && bLo2 > bLo1);
    const isShort = String(side || "").toUpperCase() === "SHORT";
    return {
      available: true,
      bullSmt,
      bearSmt,
      adverseSmt: isShort ? bullSmt : bearSmt,
      proSmt: isShort ? bearSmt : bullSmt,
    };
  }

  function computeEmaSeriesJs(closes, span) {
    const n = closes.length;
    const out = new Array(n);
    if (!n) return out;
    const alpha = 2 / (span + 1);
    const oneM = 1 - alpha;
    let val = Number(closes[0] || 0);
    out[0] = val;
    for (let i = 1; i < n; i++) {
      val = Number(closes[i] || 0) * alpha + val * oneM;
      out[i] = val;
    }
    return out;
  }

  function evaluateBom248Closed(k15m, k5m, k1h, btcK15m, btcK1h, side, price, rvol15, atr15Pct, isTradfi, isBtc, assetKey = "", h4Trend = "NEUTRAL", k4h = null) {
    const out = {
      passed: true, code: "PASS", reason: "",
      rvol15: Number(rvol15 || 1), climaxRvol: false,
      barExtAtr: 0, barExtHit: false,
      closedVwap5Ok: true,
      adverseSmt15m: false, adverseSmt1h: false, adverseSmt: false, proSmt: false,
      drPos: 0.5, inIctOte: false,
      qualClosed8: 0, waveExhausted8b: false,
      engLqOk: false, ema200_1hOk: true,
      c17Passed: true, c17BodyDir: 0, c17Move3b: 0, c17Cvd3: 0, c17Cmf20: 0,
      tradfiAc1: 0, tradfiAc1Ok: true,
      btc1hChg: 0, btc15mChg: 0, cvd3hRatio: 0, cvd6bRatio: 0, whaleFlowAligned: false,
      sizeMult: 1.0,
    };
    if (!Array.isArray(k15m) || k15m.length < 18 || !Number.isFinite(price) || price <= 0) return out;
    const isLong = String(side || "").toUpperCase() !== "SHORT";
    const closed15 = k15m.slice(0, -1);
    const lastC15 = closed15[closed15.length - 1];
    const atrSafe = Math.max(0.15, Number(atr15Pct || 1.2));
    const rngPct = lastC15 && lastC15.close > 0 ? ((lastC15.high - lastC15.low) / lastC15.close) * 100 : 0;
    const barExtAtr = rngPct / atrSafe;
    out.barExtAtr = Math.round(barExtAtr * 100) / 100;
    // [BOM #248E P1-1]: Đồng nhất 1-1 PC2 — tính max(rvol_closed, rvol_live) không giảm 0.92 trên nến đóng
    const baseV = closed15.length >= 21 ? closed15.slice(-21, -1) : closed15.slice(0, -1);
    const avgV = baseV.length > 0 ? (baseV.reduce((s, b) => s + Number(b.volume || 0), 0) / baseV.length) : 1;
    const rvClosed = avgV > 1e-9 ? (Number(lastC15?.volume || 0) / avgV) : 1;
    const rvLive = avgV > 1e-9 ? (Number(k15m[k15m.length - 1]?.volume || 0) / avgV) : 1;
    out.rvol15 = Math.round(Math.max(Number(rvol15 || 1), rvClosed, rvLive) * 100) / 100;
    // [BOM #252 S20]: Hạ trần Climax RVol 15M từ 2.80x -> 2.20x (đồng bộ 1-1 Python)
    out.climaxRvol = out.rvol15 >= 2.20;
    out.barExtHit = barExtAtr > 1.80;

    // Closed 5M VWAP 2-bar anti-flicker confirmation
    if (Array.isArray(k5m) && k5m.length >= 15) {
      const closed5 = k5m.slice(0, -1);
      const w5 = closed5.slice(-48);
      let sPv = 0, sV = 0;
      for (const bar of w5) {
        const tp = (Number(bar.high) + Number(bar.low) + Number(bar.close)) / 3;
        const v = Math.max(Number(bar.volume || 0), 1e-9);
        sPv += tp * v;
        sV += v;
      }
      if (sV > 0) {
        const vw5 = sPv / sV;
        const c1 = Number(closed5[closed5.length - 1].close || 0);
        const c2 = Number(closed5[closed5.length - 2].close || 0);
        out.closedVwap5Ok = isLong
          ? (c1 >= vw5 * 0.9999 && c2 >= vw5 * 0.9999)
          : (c1 <= vw5 * 1.0001 && c2 <= vw5 * 1.0001);
      }
    }

    // Anti-Adverse-SMT & Pro-SMT vs BTC (exempt TradFi & BTC; 1H dùng maxLagSec=7200 khớp 1-1 PC2)
    if (!isTradfi && !isBtc) {
      const s15 = detectSmtVsBtcClosed(k15m, btcK15m, side, 8, 1800);
      const s1h = detectSmtVsBtcClosed(k1h, btcK1h, side, 8, 7200);
      out.adverseSmt15m = Boolean(s15.adverseSmt);
      out.adverseSmt1h = Boolean(s1h.adverseSmt);
      out.adverseSmt = out.adverseSmt15m || out.adverseSmt1h;
      out.proSmt = Boolean(s15.proSmt || s1h.proSmt);
    }

    // [BOM #249A — ZERO-TIMER WAVE EXHAUSTION (QualLast8Bars <= 3, 0 đồng hồ, bất tử cúp điện)]
    const n15 = closed15.length;
    if (n15 >= 55) {
      const c15Arr = closed15.map(b => Number(b.close || 0));
      const o15Arr = closed15.map(b => Number(b.open || 0));
      const h15Arr = closed15.map(b => Number(b.high || 0));
      const l15Arr = closed15.map(b => Number(b.low || 0));
      const v15Arr = closed15.map(b => Number(b.volume || 0));
      const e9 = computeEmaSeriesJs(c15Arr, 9);
      const e21 = computeEmaSeriesJs(c15Arr, 21);
      const e50 = computeEmaSeriesJs(c15Arr, 50);
      let qCnt = 0;
      const stI = Math.max(20, n15 - 8);
      for (let k = stI; k < n15; k++) {
        let vSum = 0, vCnt = 0;
        for (let j = Math.max(0, k - 19); j <= k; j++) { vSum += v15Arr[j]; vCnt++; }
        const rvK = (vCnt > 0 && vSum > 1e-12) ? (v15Arr[k] / (vSum / vCnt)) : 1.0;
        if (!(rvK >= 1.0 && rvK < 2.80)) continue;
        let sdv = 0, sv = 0;
        for (let j = Math.max(0, k - 5); j <= k; j++) {
          const rng = h15Arr[j] - l15Arr[j];
          const vj = v15Arr[j];
          sv += vj;
          if (rng > 1e-12) sdv += ((c15Arr[j] - o15Arr[j]) / rng) * vj;
        }
        const cvd6K = sv > 1e-12 ? (sdv / sv) : 0;
        const ok = isLong
          ? (c15Arr[k] > e21[k] && e9[k] > e21[k] && e21[k] > e50[k] && cvd6K > 0.05)
          : (c15Arr[k] < e21[k] && e9[k] < e21[k] && e21[k] < e50[k] && cvd6K < -0.05);
        if (ok) qCnt++;
      }
      out.qualClosed8 = qCnt;
      out.waveExhausted8b = qCnt > 3;
    }

    // [BOM #249C — ENG LQ + POI Pattern (12-bar sweep + 24-bar POI) & EMA 200 (1H) Soft Sizing]
    if (n15 >= 26) {
      let hasSw = false;
      const swStart = Math.max(10, n15 - 12);
      for (let k = swStart; k < n15; k++) {
        if (isLong) {
          let prevLo = Infinity;
          for (let j = k - 10; j < k; j++) prevLo = Math.min(prevLo, Number(closed15[j].low || Infinity));
          if (Number(closed15[k].low) < prevLo && Number(closed15[k].close) > prevLo) { hasSw = true; break; }
        } else {
          let prevHi = -Infinity;
          for (let j = k - 10; j < k; j++) prevHi = Math.max(prevHi, Number(closed15[j].high || -Infinity));
          if (Number(closed15[k].high) > prevHi && Number(closed15[k].close) < prevHi) { hasSw = true; break; }
        }
      }
      if (hasSw) {
        const rbWin = closed15.slice(-24);
        const rHi = Math.max(...rbWin.map(b => Number(b.high || 0)));
        const rLo = Math.min(...rbWin.map(b => Number(b.low || 0)));
        const rRng = rHi - rLo;
        if (Number.isFinite(rRng) && rRng > 1e-12) {
          const pRng = (Number(lastC15.close || 0) - rLo) / rRng;
          out.engLqOk = isLong ? (pRng >= 0.15 && pRng <= 0.62) : (pRng >= 0.38 && pRng <= 0.85);
        }
      }
    }
    if (Array.isArray(k1h) && k1h.length >= 51) {
      const closed1h = k1h.slice(0, -1);
      const c1hArr = closed1h.map(b => Number(b.close || 0));
      const e200_1h = computeEmaSeriesJs(c1hArr, 200);
      const last1hC = c1hArr[c1hArr.length - 1];
      const last1hE = e200_1h[e200_1h.length - 1];
      if (Number.isFinite(last1hC) && Number.isFinite(last1hE) && last1hE > 0) {
        out.ema200_1hOk = isLong ? (last1hC > last1hE) : (last1hC < last1hE);
      }
    }

    // [BOM #250 — ALTCOIN C17 (body>=0.15 & move3>=0.35 HOẶC cvd3>0 & cmf20>0.05) + TRADFI_1X K08 (AC1>=0)]
    const acKey250 = String(assetKey || "").toUpperCase();
    const sgn250 = isLong ? 1.0 : -1.0;
    if (acKey250 === "ALTCOIN" && n15 >= 22) {
      let trSum = 0, trCnt = 0;
      for (let k = Math.max(1, n15 - 14); k < n15; k++) {
        const hk = Number(closed15[k].high || 0), lk = Number(closed15[k].low || 0), pc = Number(closed15[k - 1].close || 0);
        trSum += Math.max(hk - lk, Math.abs(hk - pc), Math.abs(lk - pc));
        trCnt++;
      }
      const atrV250 = Math.max(trCnt > 0 ? (trSum / trCnt) : 0, 1e-12);
      const lastO = Number(lastC15.open || 0), lastH = Number(lastC15.high || 0), lastL = Number(lastC15.low || 0), lastC = Number(lastC15.close || 0);
      const rng250 = Math.max(lastH - lastL, 1e-12);
      const bodyDir = ((lastC - lastO) / rng250) * sgn250;
      const move3b = ((lastC - Number(closed15[n15 - 4].close || lastC)) * sgn250) / atrV250;
      let sMfv20 = 0, sV20 = 0, sMfv3 = 0, sV3 = 0;
      for (let k = n15 - 20; k < n15; k++) {
        const bk = closed15[k];
        const hk = Number(bk.high || 0), lk = Number(bk.low || 0), ck = Number(bk.close || 0), vk = Math.max(Number(bk.volume || 0), 0);
        const rk = Math.max(hk - lk, 1e-12);
        const mfv = (((ck - lk) - (hk - ck)) / rk) * vk;
        sMfv20 += mfv; sV20 += vk;
        if (k >= n15 - 3) { sMfv3 += mfv; sV3 += vk; }
      }
      const cmf20 = (sMfv20 / (sV20 + 1e-12)) * sgn250;
      const cvd3 = (sMfv3 / (sV3 + 1e-12)) * sgn250;
      const b17Ok = bodyDir >= 0.15 && move3b >= 0.35;
      const rescueOk = cvd3 > 0.0 && cmf20 > 0.05;
      out.c17BodyDir = Math.round(bodyDir * 1000) / 1000;
      out.c17Move3b = Math.round(move3b * 1000) / 1000;
      out.c17Cvd3 = Math.round(cvd3 * 1000) / 1000;
      out.c17Cmf20 = Math.round(cmf20 * 1000) / 1000;
      out.c17Passed = Boolean(b17Ok || rescueOk);
    } else if (acKey250 === "TRADFI_1X" && n15 >= 34) {
      const c33 = closed15.slice(-33).map(b => Math.max(Number(b.close || 0), 1e-12));
      const rets = [];
      for (let k = 1; k < c33.length; k++) rets.push(Math.log(c33[k] / c33[k - 1]));
      const m = rets.length - 1;
      let mu0 = 0, mu1 = 0;
      for (let k = 0; k < m; k++) { mu0 += rets[k]; mu1 += rets[k + 1]; }
      mu0 /= m; mu1 /= m;
      let cov = 0, v0 = 0, v1 = 0;
      for (let k = 0; k < m; k++) {
        const d0 = rets[k] - mu0, d1 = rets[k + 1] - mu1;
        cov += d0 * d1; v0 += d0 * d0; v1 += d1 * d1;
      }
      const denom = Math.sqrt(v0 * v1);
      const ac1 = denom > 1e-18 ? (cov / denom) : 0;
      out.tradfiAc1 = Math.round((Number.isFinite(ac1) ? ac1 : 0) * 10000) / 10000;
      out.tradfiAc1Ok = out.tradfiAc1 >= 0.0;
    }

    // ICT Dealing Range (24 closed 15m bars) & Sizing Boost [0.80x..1.25x] (BOM #248 + #249C + #250 + #250E K05)
    const drWin = closed15.slice(-24);
    const drHi = Math.max(...drWin.map(x => Number(x.high || 0)));
    const drLo = Math.min(...drWin.map(x => Number(x.low || 0)));
    const drRng = drHi - drLo;
    let mult = 1.0;
    let drAvail = false;
    let drPosVal = 0.5;
    if (Number.isFinite(drRng) && drRng > 1e-12) {
      const rawPos = isLong ? ((price - drLo) / drRng) : ((drHi - price) / drRng);
      drPosVal = Math.max(0, Math.min(1, rawPos));
      drAvail = true;
      out.drPos = Math.round(drPosVal * 1000) / 1000;
      out.inIctOte = drPosVal <= 0.62;
      if (drPosVal <= 0.62) mult = 1.20;
    }
    // [BOM #251 V7.3]: Gỡ bỏ khóa K05 (`drPosVal < 0.85` từng bóp nghẹt 50% sóng Breakout mạnh nhất!)
    // + Tính BTC Tide 1H (4 nến 15M đóng) & CVD 3h (12 nến 15M đóng) khớp 1-1 Python signal_pro_logger.py!
    if (out.proSmt) mult += 0.10;
    if (out.engLqOk) mult += 0.15;
    if (!out.ema200_1hOk) mult -= 0.15;

    let cvd3hRatio = 0;
    if (n15 >= 12) {
      let svPos = 0, svTot = 0;
      for (let k = n15 - 12; k < n15; k++) {
        const b = closed15[k];
        const vk = Math.max(Number(b?.volume || 0), 0);
        svTot += vk;
        svPos += (Number(b?.close || 0) >= Number(b?.open || 0)) ? vk : -vk;
      }
      if (svTot > 1e-12) cvd3hRatio = svPos / svTot;
    }
    out.cvd3hRatio = Math.round(cvd3hRatio * 10000) / 10000;

    // [BOM #254 V7.4]: Tính CVD 6 nến 15M đóng (90p) khớp 1-1 Python signal_pro_logger.py!
    let cvd6bRatio = 0;
    if (n15 >= 6) {
      let sv6Pos = 0, sv6Tot = 0;
      for (let k = n15 - 6; k < n15; k++) {
        const b = closed15[k];
        const vk = Math.max(Number(b?.volume || 0), 0);
        sv6Tot += vk;
        sv6Pos += (Number(b?.close || 0) >= Number(b?.open || 0)) ? vk : -vk;
      }
      if (sv6Tot > 1e-12) cvd6bRatio = sv6Pos / sv6Tot;
    }
    out.cvd6bRatio = Math.round(cvd6bRatio * 10000) / 10000;

    let btc1hChg = 0;
    let btc15mChg = 0;
    let btcFresh252 = false;
    if (Array.isArray(btcK15m) && btcK15m.length >= 6) {
      const bcClosed = btcK15m.slice(0, -1);
      if (bcClosed.length >= 5) {
        const rawBT = Number(btcK15m[btcK15m.length - 1]?.time || btcK15m[btcK15m.length - 1]?.openTime || 0);
        const rawST = Number(k15m[k15m.length - 1]?.time || k15m[k15m.length - 1]?.openTime || 0);
        const bSec = rawBT > 1e11 ? rawBT / 1000 : rawBT;
        const sSec = rawST > 1e11 ? rawST / 1000 : rawST;
        const btcFresh = (bSec > 0 && sSec > 0) ? (Math.abs(bSec - sSec) <= 1800) : true;
        if (btcFresh) {
          const bNow = Number(bcClosed[bcClosed.length - 1]?.close || 0);
          const bPrev = Number(bcClosed[bcClosed.length - 5]?.close || 0);
          const bPrev1 = Number(bcClosed[bcClosed.length - 2]?.close || 0);
          if (bPrev > 0) {
            btc1hChg = ((bNow - bPrev) / bPrev) * 100;
            btcFresh252 = true;
          }
          if (bPrev1 > 0) btc15mChg = ((bNow - bPrev1) / bPrev1) * 100;
        }
      }
    }
    out.btc1hChg = Math.round(btc1hChg * 1000) / 1000;
    out.btc15mChg = Math.round(btc15mChg * 1000) / 1000;

    // [BOM #251C + #252 S20 + #254 + #267F P1-7 FIX]: Tính EMA200 4H & EMA20/50 4H THẬT khi có k4h >= 51 nến (khớp 1-1 PC2 n >= 50)!
    let ema200_4hOk = null;
    let h4Ema20_50Ok = null;
    if (Array.isArray(k4h) && k4h.length >= 51) {
      const c4Closed = k4h.slice(0, -1).map(b => Number(b.close || 0)).filter(v => Number.isFinite(v) && v > 0);
      if (c4Closed.length >= 50) {
        const lastC4 = c4Closed[c4Closed.length - 1];
        const e200_4hArr = computeEmaSeriesJs(c4Closed, 200);
        const lastE200_4h = e200_4hArr[e200_4hArr.length - 1];
        if (Number.isFinite(lastE200_4h) && lastE200_4h > 0) {
          ema200_4hOk = isLong ? (lastC4 >= lastE200_4h) : (lastC4 <= lastE200_4h);
        }
        const e20_4hArr = computeEmaSeriesJs(c4Closed, 20);
        const e50_4hArr = computeEmaSeriesJs(c4Closed, 50);
        const lastE20_4h = e20_4hArr[e20_4hArr.length - 1];
        const lastE50_4h = e50_4hArr[e50_4hArr.length - 1];
        if (Number.isFinite(lastE20_4h) && Number.isFinite(lastE50_4h) && lastE50_4h > 0) {
          h4Ema20_50Ok = isLong ? (lastE20_4h >= lastE50_4h) : (lastE20_4h <= lastE50_4h);
        }
      }
    }
    const h4Up = String(h4Trend || "NEUTRAL").toUpperCase();
    const h4ExplicitOpposite = (h4Up === "BEAR" && isLong) || (h4Up === "BULL" && (!isLong));
    const h4Aligned = (ema200_4hOk !== null) ? ema200_4hOk : ((h4Up === "BULL") ? isLong : ((h4Up === "BEAR") ? (!isLong) : out.ema200_1hOk));
    const cvd3Avail = n15 >= 12;
    const cvd3Aligned = isLong ? (cvd3hRatio > 0.05) : (cvd3hRatio < -0.05);
    const cvd6Avail = n15 >= 6;
    const cvd6Aligned = isLong ? (cvd6bRatio > 0.0) : (cvd6bRatio < 0.0);
    // [BOM #267T P1-8 FIX]: Đồng bộ 1-1 PC2 (signal_pro_logger.py:1324) — whaleFlowAligned & boost 1.25x bắt buộc ema200_4hOk === true nghiêm ngặt (không fallback 1H trên coin mới < 51 nến 4H)!
    const strictH4Ema200Ok = (ema200_4hOk === true);
    out.whaleFlowAligned = Boolean(strictH4Ema200Ok && cvd3Avail && cvd3Aligned && ((!cvd6Avail) || cvd6Aligned));
    if ((cvd3Avail && !cvd3Aligned) || (cvd6Avail && !cvd6Aligned)) mult = Math.min(mult, 0.50);
    else if (strictH4Ema200Ok && cvd3Avail && cvd3Aligned && ((!cvd6Avail) || cvd6Aligned)) mult = Math.max(mult, 1.25);
    else if (!h4Aligned) mult = Math.min(mult, 0.75);
    // [BOM #255 MASTER BOOST LOCK]: Đồng bộ 1-1 PC2 — khi cppiBoostEnabled đang TẮT (mặc định false), khóa trần sizeMult <= 1.00x!
    const maxBoostCap255 = Boolean(typeof state !== "undefined" && state && state.cppiBoostEnabled === true) ? 1.25 : 1.00;
    out.sizeMult = Math.round(Math.min(maxBoostCap255, Math.max(0.50, mult)) * 100) / 100;

    const acKey251 = String(assetKey || (isTradfi ? "TRADFI_1X" : "ALTCOIN")).toUpperCase();
    const btcTideHit = (acKey251 === "ALTCOIN" || acKey251 === "MAJOR") && (!isBtc) && (
      (isLong && btc1hChg <= -0.45) || ((!isLong) && btc1hChg >= 0.45)
    );
    const btcVbottomShortHit = (acKey251 === "ALTCOIN") && (!isLong) && (!isBtc) && btcFresh252 && (btc1hChg <= -0.50) && (btc15mChg >= -0.05);
    const altHighAtrHit = (acKey251 === "ALTCOIN") && (Number(atr15Pct || 0) > 2.50);
    const etf3xCounterCvdHit = (acKey251 === "TRADFI_ETF_3X") && cvd3Avail && (!cvd3Aligned);
    const cryptoCvd6OppHit = (acKey251 === "ALTCOIN" || acKey251 === "MAJOR") && cvd6Avail && (!cvd6Aligned);
    const cryptoCvd3hOppHit = (acKey251 === "ALTCOIN" || acKey251 === "MAJOR") && cvd3Avail && (!cvd3Aligned);
    const h4SmartTarget256 = (acKey251 === "TRADFI_1X" || acKey251 === "TRADFI_ETF_3X" || ((acKey251 === "ALTCOIN" || acKey251 === "MAJOR") && isLong));
    const h4SmartOppHit256 = h4SmartTarget256 && ((h4Ema20_50Ok === false) || (h4Ema20_50Ok === null && h4ExplicitOpposite));

    if (out.climaxRvol) {
      out.passed = false;
      out.code = "WARN_CLIMAX_RVOL";
      out.reason = `RVol 15p bùng nổ cuối sóng ${out.rvol15.toFixed(2)}x ≥ 2.20x (BOM #252 S20)`;
    } else if (out.barExtHit) {
      out.passed = false;
      out.code = "WARN_BAR_EXT";
      out.reason = `Nến 15p đóng kéo dài ${out.barExtAtr.toFixed(2)}×ATR > 1.80×ATR (BOM #248)`;
    } else if (!out.closedVwap5Ok) {
      out.passed = false;
      out.code = "WARN_VWAP5_CLOSED";
      out.reason = `Chưa giữ vững 2 nến 5p đóng cùng chiều VWAP 5p (BOM #248)`;
    } else if (out.adverseSmt) {
      out.passed = false;
      out.code = "WARN_ADVERSE_SMT";
      const tf = (out.adverseSmt15m && out.adverseSmt1h) ? "15M & 1H" : (out.adverseSmt15m ? "15M" : "1H");
      out.reason = `Phân kỳ SMT ${tf} đối kháng so với BTC (BOM #248)`;
    } else if (out.waveExhausted8b) {
      out.passed = false;
      out.code = "WARN_WAVE_EXHAUSTED_8B";
      out.reason = `Sóng 15p đã cạn lực (${out.qualClosed8}/8 nến đóng đạt ngưỡng — BOM #249A Zero-Timer)`;
    } else if (!out.c17Passed) {
      out.passed = false;
      out.code = "WARN_ALT_C17_WEAK";
      out.reason = `Altcoin Tầng 3 yếu/thiếu dòng tiền (body=${out.c17BodyDir.toFixed(2)}, move3=${out.c17Move3b.toFixed(2)}ATR, cvd3=${out.c17Cvd3.toFixed(2)}, cmf20=${out.c17Cmf20.toFixed(2)} — BOM #250 C17)`;
    } else if (!out.tradfiAc1Ok) {
      out.passed = false;
      out.code = "WARN_TRADFI_AC1_CHOP";
      out.reason = `TradFi 1x sóng nhiễu ping-pong (AC1=${out.tradfiAc1.toFixed(3)} < 0.00 — BOM #250 K08)`;
    } else if (btcTideHit) {
      out.passed = false;
      out.code = "WARN_BTC_TIDE_1H";
      out.reason = `Ngược sóng BTC 1H (${btc1hChg >= 0 ? "+" : ""}${btc1hChg.toFixed(2)}%) — cấm ${isLong ? "LONG" : "SHORT"} ngược dòng tiền BTC (BOM #251)`;
    } else if (btcVbottomShortHit) {
      out.passed = false;
      out.code = "WARN_BTC_VBOTTOM_SHORT";
      out.reason = `Bẫy giật đáy chữ V: BTC 1H đã xả ${btc1hChg.toFixed(2)}% & nến 15M ngừng rơi (${btc15mChg >= 0 ? "+" : ""}${btc15mChg.toFixed(2)}%) — cấm đuổi SHORT Altcoin (BOM #252 S20)`;
    } else if (altHighAtrHit) {
      out.passed = false;
      out.code = "WARN_ALT_HIGH_ATR";
      out.reason = `Altcoin biến động quá nóng ATR15=${Number(atr15Pct || 0).toFixed(2)}% > 2.50% — tránh quét râu 2 đầu (BOM #251)`;
    } else if (ema200_4hOk === false) {
      out.passed = false;
      out.code = "WARN_COUNTER_EMA200_4H";
      out.reason = `Ngược xu hướng EMA200 khung 4H thật — khớp 1-1 PC2 S20 (BOM #252/#267E)`;
    } else if (h4SmartOppHit256) {
      out.passed = false;
      out.code = "WARN_COUNTER_H4_EMA20_50";
      out.reason = `Ngược xu hướng sóng lớn 4H (${h4Up}) trên ${acKey251} ${isLong ? "LONG" : "SHORT"} — PC2 thẩm định EMA20/50 & EMA200 4H thật (BOM #256 Smart H4)`;
    } else if (etf3xCounterCvdHit) {
      out.passed = false;
      out.code = "WARN_ETF3X_COUNTER_CVD";
      out.reason = `ETF 3x ngược dòng tiền CVD 3h (${out.cvd3hRatio >= 0 ? "+" : ""}${out.cvd3hRatio.toFixed(2)}) — tránh quét SL (BOM #252 S20)`;
    } else if (cryptoCvd6OppHit) {
      out.passed = false;
      out.code = "WARN_CVD6_OPPOSITE";
      out.reason = `Dòng tiền CVD 90p (6 nến 15M) đã đảo ngược chiều (${out.cvd6bRatio >= 0 ? "+" : ""}${out.cvd6bRatio.toFixed(2)}) — cấm vào lệnh ngược dòng tiền gần (BOM #254)`;
    } else if (cryptoCvd3hOppHit) {
      out.passed = false;
      out.code = "WARN_CVD3H_OPPOSITE";
      out.reason = `Dòng tiền CVD 3h (12 nến 15M) ngược chiều (${out.cvd3hRatio >= 0 ? "+" : ""}${out.cvd3hRatio.toFixed(2)}) — tránh hố lỗ PF 0.67 (BOM #254)`;
    }
    return out;
  }

  // [V4.0 INSTITUTIONAL]: Multi-Bar Rolling CVD (6-bar 1.5h / 12-bar 3h) + CMF20 + OBV
  function calcMultiBarFlow(klines15m, klines1m, allowLiveCvdMap = false) {
    if (!Array.isArray(klines15m) || klines15m.length < 12) {
      return { cvdR6: 0, cvdR12: 0, cvdR2: 0, cmf20: 0, obvAbove: true, totalCvd1m: 0 };
    }
    const barSignedVol = (c) => {
      const qv = Math.max(c.quoteVol || (c.volume * c.close) || 0, 0);
      if (Number.isFinite(c.takerBuyQuote) && Number.isFinite(c.quoteVol) && c.quoteVol > 0) {
        return { dv: 2 * c.takerBuyQuote - c.quoteVol, tot: c.quoteVol };
      }
      const rng = Math.max(c.high - c.low, 1e-12);
      const clv = ((c.close - c.low) - (c.high - c.close)) / rng;
      return { dv: clv * qv, tot: qv };
    };
    const ratioWin = (arr) => {
      let sDv = 0, sTot = 0;
      for (const c of arr) { const x = barSignedVol(c); sDv += x.dv; sTot += x.tot; }
      return sTot > 0 ? sDv / sTot : 0;
    };
    const cvdR2 = ratioWin(klines15m.slice(-2));
    const cvdR6 = ratioWin(klines15m.slice(-6));
    const cvdR12 = ratioWin(klines15m.slice(-12));
    const cmf20 = ratioWin(klines15m.slice(-20));
    let obv = 0;
    const obvArr = [];
    for (let i = 0; i < klines15m.length; i++) {
      if (i > 0) {
        if (klines15m[i].close > klines15m[i - 1].close) obv += (klines15m[i].volume || 0);
        else if (klines15m[i].close < klines15m[i - 1].close) obv -= (klines15m[i].volume || 0);
      }
      obvArr.push(obv);
    }
    const obvEma = calcEMA(obvArr, 20);
    const obvAbove = obvArr[obvArr.length - 1] >= (obvEma[obvEma.length - 1] || 0);
    let totalCvd1m = 0;
    if (Array.isArray(klines1m) && klines1m.length) {
      for (const c of klines1m.slice(-60)) totalCvd1m += candleRealDelta(c, true, allowLiveCvdMap);
    }
    return { cvdR6, cvdR12, cvdR2, cmf20, obvAbove, totalCvd1m };
  }

  // [V4.0 INSTITUTIONAL]: Relative Strength vs BTC (RS 45m = 3x15m & RS 3h = 12x15m)
  function calcRelativeStrengthVsBtc(klines15m, btcK15m) {
    if (!Array.isArray(klines15m) || klines15m.length < 14 || !Array.isArray(btcK15m) || btcK15m.length < 14) {
      return { rs3: 0, rs12: 0, coinRet3: 0, btcRet3: 0 };
    }
    const retN = (arr, n) => {
      const cNow = arr[arr.length - 1].close;
      const cRef = arr[Math.max(0, arr.length - 1 - n)].close;
      return cRef > 0 ? ((cNow - cRef) / cRef) * 100 : 0;
    };
    const coinRet3 = retN(klines15m, 3);
    const coinRet12 = retN(klines15m, 12);
    const btcRet3 = retN(btcK15m, 3);
    const btcRet12 = retN(btcK15m, 12);
    return { rs3: coinRet3 - btcRet3, rs12: coinRet12 - btcRet12, coinRet3, btcRet3 };
  }

  // [V4.0 INSTITUTIONAL]: Đánh giá nhanh 1 khung thời gian cho Dải Hợp Lưu MTF (1p · 5p · 15p · 1H)
  function evalTimeframeBias(klines) {
    if (!Array.isArray(klines) || klines.length < 22) return { code: "NEUTRAL", txt: "ĐI NGANG", cls: "bg-white/5 text-gray-400 border-white/10" };
    const closes = klines.map(c => c.close);
    const e20 = calcEMA(closes, 20);
    const e50 = calcEMA(closes, Math.min(50, closes.length));
    const vw = calcRollingVWAP(klines, Math.min(48, klines.length));
    const st = calcSuperTrend(klines, 10, 3.0);
    const px = closes[closes.length - 1];
    const le20 = e20[e20.length - 1] || px;
    const le50 = e50[e50.length - 1] || px;
    const lvw = vw[vw.length - 1]?.vwap || px;
    const stDir = st.length ? st[st.length - 1].dir : 0;
    const bullPts = (px >= lvw ? 1 : 0) + (px >= le20 ? 1 : 0) + (le20 >= le50 * 0.999 ? 1 : 0) + (stDir === 1 ? 1 : 0);
    const bearPts = (px <= lvw ? 1 : 0) + (px <= le20 ? 1 : 0) + (le20 <= le50 * 1.001 ? 1 : 0) + (stDir === -1 ? 1 : 0);
    if (bullPts >= 3) return { code: "BULL", txt: "TĂNG 🟢", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-400/40" };
    if (bearPts >= 3) return { code: "BEAR", txt: "GIẢM 🔴", cls: "bg-rose-500/15 text-rose-300 border-rose-400/40" };
    return { code: "NEUTRAL", txt: "GIẰNG CO ⚪", cls: "bg-amber-500/10 text-amber-200 border-amber-400/30" };
  }

  // [V4.0 INSTITUTIONAL]: Đánh dấu BOS (Phá cấu trúc) & SWEEP (Quét thanh khoản rút chân đóng nến) trên chart
  function detectStructureMarkers(klines) {
    if (!Array.isArray(klines) || klines.length < 15) return [];
    const markers = [];
    let lastSigIdx = -4;
    for (let i = 10; i < klines.length - 1; i++) {
      if (i - lastSigIdx < 4) continue;
      const cur = klines[i];
      let hi6 = -Infinity, lo6 = Infinity, hi10 = -Infinity, lo10 = Infinity;
      for (let j = i - 6; j < i; j++) {
        if (klines[j].high > hi6) hi6 = klines[j].high;
        if (klines[j].low < lo6) lo6 = klines[j].low;
      }
      for (let j = i - 10; j < i; j++) {
        if (klines[j].high > hi10) hi10 = klines[j].high;
        if (klines[j].low < lo10) lo10 = klines[j].low;
      }
      if (cur.low < lo6 && cur.close > lo6 && cur.close >= cur.open) {
        markers.push({ time: cur.time, position: "belowBar", color: "#34d399", shape: "arrowUp", text: "SWEEP↑" });
        lastSigIdx = i;
      } else if (cur.high > hi6 && cur.close < hi6 && cur.close <= cur.open) {
        markers.push({ time: cur.time, position: "aboveBar", color: "#fb7185", shape: "arrowDown", text: "SWEEP↓" });
        lastSigIdx = i;
      } else if (cur.close > hi10 && cur.close > cur.open && klines[i - 1].close <= hi10) {
        markers.push({ time: cur.time, position: "belowBar", color: "#22d3ee", shape: "circle", text: "BOS↑" });
        lastSigIdx = i;
      } else if (cur.close < lo10 && cur.close < cur.open && klines[i - 1].close >= lo10) {
        markers.push({ time: cur.time, position: "aboveBar", color: "#f59e0b", shape: "circle", text: "BOS↓" });
        lastSigIdx = i;
      }
    }
    return markers.slice(-14);
  }

  function calcRVol(klines, lookback = 20) {
    if (klines.length < lookback + 2) return 1.0;
    const last = klines[klines.length - 1];
    const prevClosed = klines[klines.length - 2];
    const prevSlice = klines.slice(-lookback - 1, -1);
    const avgVol = prevSlice.reduce((s, c) => s + (c.volume || 0), 0) / prevSlice.length;
    if (avgVol <= 0) return 1.0;
    return Math.max((last.volume || 0) / avgVol, ((prevClosed.volume || 0) / avgVol) * 0.92);
  }

  function calcWicks(candle) {
    if (!candle) return { uw: 0, lw: 0, bodyPct: 0, isGreen: true };
    const rng = Math.max(candle.high - candle.low, 1e-12);
    const topBody = Math.max(candle.open, candle.close);
    const botBody = Math.min(candle.open, candle.close);
    return {
      uw: ((candle.high - topBody) / rng) * 100,
      lw: ((botBody - candle.low) / rng) * 100,
      bodyPct: ((topBody - botBody) / rng) * 100,
      isGreen: candle.close >= candle.open
    };
  }

  function candleRealDelta(c, is1m, allowLiveCvdMap = true) {
    // [V4.1.1 PRO P0-1 FIX]: Ưu tiên takerBuyQuote thật từ Binance kline (đủ cả phút, không bị ghi đè giữa phút hay nhiễm chéo từ mã khác!).
    if (Number.isFinite(c.takerBuyQuote) && Number.isFinite(c.quoteVol) && c.quoteVol > 0) {
      return 2 * c.takerBuyQuote - c.quoteVol;
    }
    if (is1m && allowLiveCvdMap && state.cvdSeries1mSymbol === state.symbol && state.cvdSeries1m.has(c.time)) {
      return state.cvdSeries1m.get(c.time);
    }
    return ((c.close - c.open) / Math.max(c.high - c.low, 1e-12)) * (c.quoteVol || c.volume * c.close);
  }

  // ====== ÂM THANH CHUẨN TRADINGVIEW & SÀN GIAO DỊCH (STUDIO WEB AUDIO SYNTHESIS) ======
  let _sharedAudioCtx = null;
  function getAudioCtx() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!_sharedAudioCtx || _sharedAudioCtx.state === "closed") _sharedAudioCtx = new AudioCtx();
    if (_sharedAudioCtx.state === "suspended") { try { _sharedAudioCtx.resume(); } catch (_) {} }
    return _sharedAudioCtx;
  }

  function setHtmlIfChanged(id, html) {
    if (state.lastHtmlCache.get(id) === html) return;
    const el = document.getElementById(id);
    if (!el) return;
    state.lastHtmlCache.set(id, html);
    el.innerHTML = html;
  }

  // 1. Tiếng Chuông Báo Tín Hiệu Chuẩn TradingView — PHÁT 3 HỒI LIÊN TIẾP ("Ding-Dong × 3") để nghe cực rõ!
  function playSignalAlertSound(side) {
    if (!state.soundEnabled) return;
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const pairNotes = side === "LONG"
        ? [{ f: 987.77, dt: 0, d: 0.18 }, { f: 1318.51, dt: 0.12, d: 0.30 }]
        : [{ f: 783.99, dt: 0, d: 0.18 }, { f: 523.25, dt: 0.12, d: 0.30 }];

      // Lặp 3 hồi chuông cách nhau 0.50s (t = 0s, 0.50s, 1.00s)
      [0, 0.50, 1.00].forEach(ringOffset => {
        pairNotes.forEach(n => {
          const t0 = now + ringOffset + n.dt;
          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          const g2 = ctx.createGain();
          osc1.type = "sine";
          osc2.type = "sine";
          osc1.frequency.setValueAtTime(n.f, t0);
          osc2.frequency.setValueAtTime(n.f * 2.0, t0);
          filter.type = "lowpass";
          filter.frequency.setValueAtTime(4200, t0);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.24, t0 + 0.004);
          gain.gain.exponentialRampToValueAtTime(0.0008, t0 + n.d);
          g2.gain.setValueAtTime(0.30, t0);
          osc1.connect(filter);
          osc2.connect(g2);
          g2.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);
          osc1.start(t0);
          osc2.start(t0);
          osc1.stop(t0 + n.d + 0.03);
          osc2.stop(t0 + n.d + 0.03);
        });
      });
    } catch (_) {}
  }

  // 2. Âm thanh Khớp Lệnh Order Filled — File phòng thu chuẩn Mẫu #10 (Ting-Ting + Giọng Nam Anh UK Ryan 0.9x "Order filled")
  const ORDER_FILL_AUDIO_SRC = "assets/audio/order_filled.mp3?v=20261207_ryan09";
  let _orderFillAudio = null;
  function getOrderFillAudio() {
    if (!_orderFillAudio && typeof Audio !== "undefined") {
      try {
        _orderFillAudio = new Audio(ORDER_FILL_AUDIO_SRC);
        _orderFillAudio.preload = "auto";
        _orderFillAudio.volume = 1.0;
      } catch (_) {}
    }
    return _orderFillAudio;
  }

  function _playOrderFillFallback() {
    try {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance("Order filled");
        utter.lang = "en-GB";
        utter.rate = 0.9;
        utter.pitch = 1.0;
        utter.volume = 1.0;
        window.speechSynthesis.speak(utter);
      }
    } catch (_) {}
  }

  // Tải sẵn file MP3 33KB vào RAM ngay khi người dùng chạm màn hình lần đầu -> phát tức thì 0ms kể cả khi tab đang chạy nền
  if (typeof window !== "undefined") {
    const _unlockOrderAudio = () => {
      try {
        const a = getOrderFillAudio();
        if (a && a.readyState < 2) a.load();
      } catch (_) {}
      window.removeEventListener("pointerdown", _unlockOrderAudio);
    };
    window.addEventListener("pointerdown", _unlockOrderAudio, { passive: true });
  }

  function playOrderFillSound() {
    if (!state.soundEnabled) return;
    try {
      const audio = getOrderFillAudio();
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
        audio.volume = 1.0;
        const p = audio.play();
        if (p && typeof p.catch === "function") {
          p.catch(() => _playOrderFillFallback());
        }
        return;
      }
    } catch (_) {}
    _playOrderFillFallback();
  }

  // ====== 5. BỘ MÁY CHẤM ĐIỂM CHUYÊN SÂU 2 PHE ĐỘC LẬP (LONG vs SHORT — DÙNG CHUNG 100% CHO MÃ CHÍNH & CHIP CANH NGẦM) ======
  function evaluateSixPointCore(params) {
    const cleanTarget = normalizePair(params.symbol);
    const k1m = params.k1m || [];
    const k15m = params.k15m || [];
    const assetKey = classifyAsset(cleanTarget);
    const profile = ASSET_PROFILES[assetKey] || ASSET_PROFILES.ALTCOIN;
    if (!k1m.length || !k15m.length) return null;

    const last1m = k1m[k1m.length - 1];
    const prev1m = k1m[k1m.length - 2] || last1m;
    const last15m = k15m[k15m.length - 1];
    const prev15m = k15m[k15m.length - 2] || last15m;
    const ob = params.orderbook || { bids: [], asks: [], bestBid: 0, bestAsk: 0, wallEvent: null };
    const obMid = (ob.bestBid > 0 && ob.bestAsk > 0) ? (ob.bestBid + ob.bestAsk) / 2 : 0;
    const price = last1m.close || obMid || Number(params.markPrice || 0);
    if (!Number.isFinite(price) || price <= 0) return null;
    const isMainSym = (cleanTarget === state.symbol && state.cvdSeries1mSymbol === cleanTarget);

    const closes15 = k15m.map(c => c.close);
    const ema20_15 = calcEMA(closes15, 20);
    const ema50_15 = calcEMA(closes15, 50);
    const vwap15Arr = calcRollingVWAP(k15m, 48);
    const vwap15Raw = vwap15Arr[vwap15Arr.length - 1] || { vwap: price, std: 0, z: 0 };
    const vwap15Cur = {
      ...vwap15Raw,
      z: (vwap15Raw.std > 1e-12 && price > 0) ? (price - vwap15Raw.vwap) / vwap15Raw.std : (vwap15Raw.z || 0)
    };
    // [V4.1.0 PRO]: Tính đồng thời VWAP 3 khung (1p=48p · 5p=4h · 15p=12h) để dựng Đèn Hội Tụ Entry + Thước Copy giá Binance
    const k5mArr = Array.isArray(params.k5m) ? params.k5m : [];
    const vwap1mArr = calcRollingVWAP(k1m, 48);
    const vwap1mVal = (vwap1mArr.length && vwap1mArr[vwap1mArr.length - 1].vwap > 0) ? vwap1mArr[vwap1mArr.length - 1].vwap : price;
    const vwap5mArr = k5mArr.length ? calcRollingVWAP(k5mArr, 48) : [];
    const vwap5mVal = (vwap5mArr.length && vwap5mArr[vwap5mArr.length - 1].vwap > 0) ? vwap5mArr[vwap5mArr.length - 1].vwap : vwap15Cur.vwap;
    const vwap15Val = vwap15Cur.vwap > 0 ? vwap15Cur.vwap : price;
    const aboveVwap1m = price >= vwap1mVal;
    const aboveVwap5m = price >= vwap5mVal;
    const aboveVwap15m = price >= vwap15Val;
    const vwap3Pat = `${aboveVwap1m ? "+" : "-"}${aboveVwap5m ? "+" : "-"}${aboveVwap15m ? "+" : "-"}`;
    const distVwap1mPct = vwap1mVal > 1e-12 ? ((price - vwap1mVal) / vwap1mVal) * 100 : 0;
    const distVwap5mPct = vwap5mVal > 1e-12 ? ((price - vwap5mVal) / vwap5mVal) * 100 : 0;
    const distVwap15mPct = vwap15Val > 1e-12 ? ((price - vwap15Val) / vwap15Val) * 100 : 0;
    const belowAll3Vwap = !aboveVwap1m && !aboveVwap5m && !aboveVwap15m;
    const aboveAll3Vwap = aboveVwap1m && aboveVwap5m && aboveVwap15m;

    const closes1m = k1m.map(c => c.close);
    const ema20_1m = calcEMA(closes1m, 20);
    const lastEma20_1m = ema20_1m[ema20_1m.length - 1] || price;
    const lastEma20_15 = ema20_15[ema20_15.length - 1] || price;
    const lastEma50_15 = ema50_15[ema50_15.length - 1] || price;

    const atr15 = calcATRPct(k15m, 14);
    const rvol15 = calcRVol(k15m, 20);
    const rvol1m = calcRVol(k1m, 20);
    const adxObj = calcADXFull(k15m, 14);
    const adx15 = adxObj.adx;
    const diPlus15 = adxObj.diPlus;
    const diMinus15 = adxObj.diMinus;
    const rsi15 = calcRSI(closes15, 14);

    // [V4.0 INSTITUTIONAL PRO]: SuperTrend (10,3), Volume Profile 24h, Multi-Bar CVD/CMF, Relative Strength vs BTC
    const st15Arr = calcSuperTrend(k15m, 10, 3.0);
    const st15Dir = st15Arr.length ? st15Arr[st15Arr.length - 1].dir : 0;
    const vp24h = calcVolumeProfile24h(k15m) || { poc: price, vah: price, val: price };
    const flow = calcMultiBarFlow(k15m, k1m, isMainSym);
    const rsBtc = calcRelativeStrengthVsBtc(k15m, state.btc.klines15m);
    const mtf1m = evalTimeframeBias(k1m);
    const mtf5m = evalTimeframeBias(params.k5m || []);
    const mtf15m = evalTimeframeBias(k15m);

    // Strictly closed 15m bar (-2) for Zero-Lookahead Anti-Waterfall & Confirmed Sweep Reclaim (C04 + C15)
    const prev2_15m = k15m[k15m.length - 3] || prev15m;
    const w15 = calcWicks(prev15m);
    const w1m = calcWicks(prev1m);
    const isTwinWick = (w15.uw >= 28 && w15.lw >= 28);
    const look6_15 = k15m.slice(-8, -2);
    const prev6High15 = look6_15.length ? Math.max(...look6_15.map(c => c.high)) : prev15m.high;
    const prev6Low15 = look6_15.length ? Math.min(...look6_15.map(c => c.low)) : prev15m.low;
    const isPrev15Red = prev15m.close < prev15m.open;
    const isPrev15Green = prev15m.close > prev15m.open;
    const isPrev2_15Red = prev2_15m.close < prev2_15m.open;
    const isPrev2_15Green = prev2_15m.close > prev2_15m.open;
    const sweepBull15 = prev15m.low < prev6Low15 && prev15m.close > prev6Low15 && prev15m.close >= prev15m.open;
    const sweepBear15 = prev15m.high > prev6High15 && prev15m.close < prev6High15 && prev15m.close <= prev15m.open;
    const waterfallLongBlock = (isPrev15Red && isPrev2_15Red && price < lastEma20_15) || (isPrev15Red && w15.bodyPct >= 55 && price < vwap15Cur.vwap);
    const squeezeShortBlock = (isPrev15Green && isPrev2_15Green && price > lastEma20_15) || (isPrev15Green && w15.bodyPct >= 55 && price > vwap15Cur.vwap);

    // Dòng tiền chủ động 60 giây: ưu tiên aggTrades trực tiếp, dự phòng cửa sổ trượt 60s chuẩn từ takerBuyQuote của 2 nến 1m gần nhất
    const nowMs = Date.now();
    let buyQuote = 0, sellQuote = 0;
    const tradesList = Array.isArray(params.trades60s) ? params.trades60s : [];
    for (const tr of tradesList) {
      if (nowMs - tr.t > 60000) continue;
      if (tr.isBuyerMaker) sellQuote += tr.quoteQty;
      else buyQuote += tr.quoteQty;
    }
    if (buyQuote + sellQuote <= 0) {
      const secIntoMin = Math.max(5, Math.min(60, Math.floor((nowMs % 60000) / 1000)));
      const prevWeight = Math.max(0.05, (60 - secIntoMin) / 60);
      const b1 = Number(last1m.takerBuyQuote || 0) + Number(prev1m.takerBuyQuote || 0) * prevWeight;
      const tot1 = Number(last1m.quoteVol || 0) + Number(prev1m.quoteVol || 0) * prevWeight;
      buyQuote = b1;
      sellQuote = Math.max(0, tot1 - b1);
    }
    const totalFlow = buyQuote + sellQuote;
    const takerBuyPct = totalFlow > 0 ? (buyQuote / totalFlow) * 100 : 50;
    const takerSellPct = 100 - takerBuyPct;
    const netDelta60s = buyQuote - sellQuote;

    // Phân kỳ Giá vs Dòng Tiền Cá Mập (CVD thật trên 12 nến 1m gần nhất)
    let bullAbsorption = false;
    let bearAbsorption = false;
    let absorptionLabel = "Bình thường · Chưa có phân kỳ";
    let absorptionPillClass = "bg-white/5 text-gray-300 border-white/10";
    if (k1m.length >= 14) {
      const recent12 = k1m.slice(-12);
      const halfA = recent12.slice(0, 6);
      const halfB = recent12.slice(6);
      const lowA = Math.min(...halfA.map(c => c.low));
      const lowB = Math.min(...halfB.map(c => c.low));
      const highA = Math.max(...halfA.map(c => c.high));
      const highB = Math.max(...halfB.map(c => c.high));
      const cvdA = halfA.reduce((s, c) => s + candleRealDelta(c, true, isMainSym), 0);
      const cvdB = halfB.reduce((s, c) => s + candleRealDelta(c, true, isMainSym), 0);
      if (lowB < lowA && cvdB > cvdA && cvdB > 0) {
        bullAbsorption = true;
        absorptionLabel = "🟢 PHÂN KỲ CÁ MẬP GOM ĐÁY";
        absorptionPillClass = "bg-emerald-500/20 text-emerald-300 border-emerald-400/50";
      } else if (highB > highA && cvdB < cvdA && cvdB < 0) {
        bearAbsorption = true;
        absorptionLabel = "🔴 PHÂN KỲ CÁ MẬP XẢ ĐỈNH";
        absorptionPillClass = "bg-rose-500/20 text-rose-300 border-rose-400/50";
      }
    }

    // Quét thanh khoản SFP & Phá vỡ 10 nến M1
    const look20 = k1m.slice(-22, -2);
    const swingHigh20 = look20.length ? Math.max(...look20.map(c => c.high)) : last1m.high;
    const swingLow20 = look20.length ? Math.min(...look20.map(c => c.low)) : last1m.low;
    const look10 = k1m.slice(-11, -1);
    const high10 = look10.length ? Math.max(...look10.map(c => c.high)) : last1m.high;
    const low10 = look10.length ? Math.min(...look10.map(c => c.low)) : last1m.low;
    const sfpBull = (prev1m.low < swingLow20 && prev1m.close > swingLow20) || (last1m.low < swingLow20 && last1m.close > swingLow20);
    const sfpBear = (prev1m.high > swingHigh20 && prev1m.close < swingHigh20) || (last1m.high > swingHigh20 && last1m.close < swingHigh20);
    const brk10Long = last1m.close >= high10 * 0.9992 && last1m.close > last1m.open;
    const brk10Short = last1m.close <= low10 * 1.0008 && last1m.close < last1m.open;

    const k1hList = Array.isArray(params.k1h) ? params.k1h : [];
    const look1h = k1hList.slice(-24);
    const pdh = look1h.length ? Math.max(...look1h.map(c => c.high)) : swingHigh20;
    const pdl = look1h.length ? Math.min(...look1h.map(c => c.low)) : swingLow20;
    // [V3.0 PRO]: Chấm xu hướng khung lớn 1H (EMA20/EMA50 + VWAP 1H) chống vào ngược sóng chính kiểu ca AAVE!
    let h1Trend = "NEUTRAL";
    let h1Label = "1H: ĐI NGANG";
    let h1Class = "bg-white/5 text-gray-300 border-white/15";
    if (k1hList.length >= 25) {
      const c1h = k1hList.map(c => c.close);
      const e20_1h = calcEMA(c1h, 20);
      const e50_1h = calcEMA(c1h, Math.min(50, c1h.length));
      const le20 = e20_1h[e20_1h.length - 1] || price;
      const le50 = e50_1h[e50_1h.length - 1] || price;
      if (price > le20 && le20 >= le50 * 0.999) {
        h1Trend = "BULL";
        h1Label = "1H TĂNG 🟢";
        h1Class = "bg-emerald-500/15 text-emerald-300 border-emerald-400/40";
      } else if (price < le20 && le20 <= le50 * 1.001) {
        h1Trend = "BEAR";
        h1Label = "1H GIẢM 🔴";
        h1Class = "bg-rose-500/15 text-rose-300 border-rose-400/40";
      }
    }
    // [V4.2.0 PRO — 0-REST 4H TREND]: Tính chuẩn xu hướng khung 4H ngay từ 120 nến 1H (EMA80 ≈ 4H EMA20, EMA120 ≈ 4H EMA30) — đã kiểm chứng trên 13,276 mẫu IS/OOS!
    let h4Trend = "NEUTRAL";
    let h4Label = "4H: ĐI NGANG";
    let h4Class = "bg-white/5 text-gray-300 border-white/15";
    if (k1hList.length >= 60) {
      const c1hAll = k1hList.map(c => c.close);
      const e80_1h = calcEMA(c1hAll, Math.min(80, c1hAll.length));
      const e120_1h = calcEMA(c1hAll, Math.min(120, c1hAll.length));
      const le80 = e80_1h[e80_1h.length - 1] || price;
      const le120 = e120_1h[e120_1h.length - 1] || price;
      if (price > le80 && le80 >= le120 * 0.9985) {
        h4Trend = "BULL";
        h4Label = "4H TĂNG 🟢";
        h4Class = "bg-emerald-500/15 text-emerald-300 border-emerald-400/40";
      } else if (price < le80 && le80 <= le120 * 1.0015) {
        h4Trend = "BEAR";
        h4Label = "4H GIẢM 🔴";
        h4Class = "bg-rose-500/15 text-rose-300 border-rose-400/40";
      }
    }

    // Orderbook L20 (lọc chuẩn: Tường Bán >= giá hiện tại, Tường Mua <= giá hiện tại -> không bao giờ lệch!)
    const bidSum = (ob.bids || []).reduce((s, x) => s + x[0] * x[1], 0);
    const askSum = (ob.asks || []).reduce((s, x) => s + x[0] * x[1], 0);
    const obTotal = bidSum + askSum;
    const obBidPct = obTotal > 0 ? (bidSum / obTotal) * 100 : 50;
    const obAskPct = 100 - obBidPct;
    const spreadPct = (ob.bestBid > 0 && ob.bestAsk > 0) ? ((ob.bestAsk - ob.bestBid) / ob.bestBid) * 100 : 0;
    const validBids = (ob.bids || []).filter(x => x[0] <= price * 1.003);
    const validAsks = (ob.asks || []).filter(x => x[0] >= price * 0.997);
    const topBidWall = validBids.length ? validBids.reduce((m, x) => (x[0] * x[1] > m.usd ? { price: x[0], usd: x[0] * x[1] } : m), { price: 0, usd: 0 }) : { price: 0, usd: 0 };
    const topAskWall = validAsks.length ? validAsks.reduce((m, x) => (x[0] * x[1] > m.usd ? { price: x[0], usd: x[0] * x[1] } : m), { price: 0, usd: 0 }) : { price: 0, usd: 0 };

    // OI x Giá 4 Góc Phần Tư
    const oiChg = Number(params.oiChange5mPct || 0);
    const p5Chg = Number(params.oiPrice5mPct || 0);
    let oiQuadrant = { code: "NEUTRAL", label: "Ổn định", tone: "text-gray-300", detail: `Giá 5p ${p5Chg >= 0 ? "+" : ""}${p5Chg.toFixed(2)}% · OI ${oiChg >= 0 ? "+" : ""}${oiChg.toFixed(2)}%` };
    if (p5Chg >= 0.08 && oiChg >= 0.12) {
      oiQuadrant = { code: "NEW_LONG", label: "🟢 Tiền Mới Mua Thật", tone: "text-emerald-300", detail: `Giá +${p5Chg.toFixed(2)}% & OI +${oiChg.toFixed(2)}% (đà bền)` };
    } else if (p5Chg >= 0.08 && oiChg <= -0.12) {
      oiQuadrant = { code: "SHORT_COVER", label: "⚠️ Kéo Rỗng Đóng Bán", tone: "text-amber-300", detail: `Giá +${p5Chg.toFixed(2)}% nhưng OI ${oiChg.toFixed(2)}% (dễ hụt hơi)` };
    } else if (p5Chg <= -0.08 && oiChg >= 0.12) {
      oiQuadrant = { code: "NEW_SHORT", label: "🔴 Tiền Mới Bán Đè Thật", tone: "text-rose-300", detail: `Giá ${p5Chg.toFixed(2)}% & OI +${oiChg.toFixed(2)}% (thác đổ bền)` };
    } else if (p5Chg <= -0.08 && oiChg <= -0.12) {
      oiQuadrant = { code: "LONG_FLUSH", label: "⚡ Quét Sạch Cắt Lỗ Mua", tone: "text-cyan-300", detail: `Giá ${p5Chg.toFixed(2)}% & OI ${oiChg.toFixed(2)}% (dễ bật hồi)` };
    }

    const symChg15m = k15m.length >= 2 ? ((price - prev15m.open) / Math.max(prev15m.open, 1e-12)) * 100 : 0;
    const btc1m = Number(state.btc.chg1m || 0);
    const btc3m = Number(state.btc.chg3m || 0);
    const btc5m = Number(state.btc.chg5m || 0);
    const btc15m = Number(state.btc.chg15m || 0);
    const isBtcPair = extractBase(cleanTarget) === "BTC";
    const isTradfiAsset = assetKey === "TRADFI_1X" || assetKey === "TRADFI_ETF_3X";
    // [V3.0 PRO]: Vá mù BTC 3p/5p (chặn ca AAVE khi BTC 15p vẫn âm nhưng 3p/5p đã quay đầu dựng cột xanh!)
    const btcDumpDanger = !isBtcPair && !isTradfiAsset && (btc1m <= -0.25 || btc3m <= -0.28 || btc5m <= -0.40 || btc15m <= -0.95);
    const btcPumpDanger = !isBtcPair && !isTradfiAsset && (btc1m >= 0.25 || btc3m >= 0.28 || btc5m >= 0.40 || btc15m >= 0.95);

    const chaseLongPct = ((price - Math.min(lastEma20_1m, vwap15Cur.vwap)) / Math.max(price, 1e-12)) * 100;
    const chaseShortPct = ((Math.max(lastEma20_1m, vwap15Cur.vwap) - price) / Math.max(price, 1e-12)) * 100;
    // [V4.0 FIX]: Chặn lỗi chaseLongPct < 0 tự động ăn điểm xanh khi giá đang rơi tự do dưới VWAP/EMA!
    const chaseLongSafe = chaseLongPct >= -0.60 && chaseLongPct <= profile.maxChasePct * 1.45;
    const chaseShortSafe = chaseShortPct >= -0.60 && chaseShortPct <= profile.maxChasePct * 1.45;

    const nextFundingTime = Number(params.nextFundingTime || 0);
    const msToFunding = nextFundingTime > 0 ? Math.max(0, nextFundingTime - nowMs) : 99999999;
    const fundingWindowDanger = msToFunding <= 10 * 60 * 1000;
    const fundingPct = Number(params.fundingRate || 0) * 100;
    const fundingTooHotLong = fundingPct >= 0.05;
    const fundingTooHotShort = fundingPct <= -0.05;

    const botRadar = (state.radarCandidates || []).find(c => normalizePair(c.symbol) === cleanTarget) || null;
    const botPos = (state.openPositions || []).find(p => normalizePair(p.symbol) === cleanTarget) || null;

    // ====== [V4.0.6 PRO — BOM #210]: SL/TP THÍCH ỨNG 4 PHÂN LỚP + ATR 15M + ĐÒN BẨY THỰC TẾ ======
    const atrBombCap = assetKey === "ALTCOIN" ? 5.0 : (assetKey === "MAJOR" ? 2.5 : (assetKey === "TRADFI_ETF_3X" ? 5.5 : 2.8));
    const isAtrBomb = atr15 >= atrBombCap;
    const qpCur = getEffectiveQuickOrderParams(assetKey, cleanTarget, profile.slPct, false);
    const slMinC = Number(profile.slMin || 1.0);
    const slMaxC = Number(profile.slMax || 3.5);
    const levSlCapC = qpCur.effLev >= 10 ? Math.max(slMinC, Math.min(slMaxC, Math.round((30 / qpCur.effLev) * 100) / 100)) : slMaxC;
    const atrRawSl = atr15 > 0.05 ? (atr15 * Number(profile.slAtrMult || 1.35)) : profile.slPct;
    const dynSlPct = Math.round(Math.max(slMinC, Math.min(levSlCapC, atrRawSl)) * 100) / 100;
    const effSlPct = dynSlPct;
    // [V4.0.8 PRO — BOM #211 P1-2 FIX]: Tính riêng SL cho chế độ Auto-Entry (5x/4x/2x) để đòn bẩy đánh tay 10x–20x không làm co oan SL của lệnh Auto!
    const qpAuto = getEffectiveQuickOrderParams(assetKey, cleanTarget, profile.slPct, true);
    const levSlCapAuto = qpAuto.effLev >= 10 ? Math.max(slMinC, Math.min(slMaxC, Math.round((30 / qpAuto.effLev) * 100) / 100)) : slMaxC;
    const autoSlPct = Math.round(Math.max(slMinC, Math.min(levSlCapAuto, atrRawSl)) * 100) / 100;
    const slAtrRatio = atr15 > 0.01 ? (effSlPct / atr15) : 9.9;
    const atrRawTp = atr15 > 0.05 ? (atr15 * Number(profile.tpAtrMult || 1.25)) : profile.tp1Pct;
    const effTp1Pct = Math.round(Math.max(Number(profile.tp1Min || profile.tp1Pct), Math.min(Number(profile.tp1Max || 4.5), atrRawTp)) * 100) / 100;

    // La Bàn 2 Giờ PC2 (C12)
    const w2c = state.pc2Audit && state.pc2Audit.windows ? state.pc2Audit.windows["2h"] : null;
    const compass2hDom = (!isTradfiAsset && w2c && (w2c.dominant_side === "LONG" || w2c.dominant_side === "SHORT")) ? w2c.dominant_side : "NEUTRAL";
    const compass2hGap = w2c ? Math.abs(Number(w2c.gap_pct || 0)) : 0;
    const vetoCompassLong = compass2hDom === "SHORT" && compass2hGap >= 15.0;
    const vetoCompassShort = compass2hDom === "LONG" && compass2hGap >= 15.0;

    // Veto 1 — Cấu trúc dao rơi / cản tàu (C01: Giá nằm dưới/trên ĐỒNG THỜI cả 3 trục VWAP + EMA20 + EMA50)
    const belowAll3 = price < vwap15Cur.vwap && price < lastEma20_15 && price < lastEma50_15;
    const aboveAll3 = price > vwap15Cur.vwap && price > lastEma20_15 && price > lastEma50_15;
    const vetoStructLong = belowAll3 && (!sweepBull15) && (isPrev15Red || flow.cvdR6 < -0.05 || last1m.close < last1m.open);
    const vetoStructShort = aboveAll3 && (!sweepBear15) && (isPrev15Green || flow.cvdR6 > 0.05 || last1m.close > last1m.open);

    // Veto 2 — Dòng tiền đa nến CVD 1.5h/3h đối kháng (C02: Diệt triệt để ca hồi 60s trong sóng xả -785K!)
    const vetoCvdLong = (flow.cvdR6 <= -0.14 && flow.cvdR12 <= -0.07) || (flow.cvdR6 <= -0.18);
    const vetoCvdShort = (flow.cvdR6 >= 0.14 && flow.cvdR12 >= 0.07) || (flow.cvdR6 >= 0.18);
    const conflict60sLong = takerBuyPct >= 56 && (flow.cvdR6 <= -0.10 || flow.totalCvd1m < -25000);
    const conflict60sShort = takerSellPct >= 56 && (flow.cvdR6 >= 0.10 || flow.totalCvd1m > 25000);

    // Relative Strength vs BTC (C03)
    const rsWeakVsBtc = !isBtcPair && !isTradfiAsset && (rsBtc.rs3 <= -0.45 || (rsBtc.rs3 < -0.25 && rsBtc.rs12 < -0.60));
    const rsStrongVsBtc = !isBtcPair && !isTradfiAsset && (rsBtc.rs3 >= 0.45 || (rsBtc.rs3 > 0.25 && rsBtc.rs12 > 0.60));

    // ====== 8 TRỤ CỘT CHUẨN QUỸ CHO PHE MUA (LONG — HỢP NHẤT C19 + C18 + 4 VETO + V4.1 3-TF VWAP) ======
    const pL = profile.LONG;
    const longVwapEmaOk = (price >= vwap15Cur.vwap * 0.9985 || price >= lastEma20_15) && !belowAll3 && !belowAll3Vwap && (h1Trend !== "BEAR" || price >= vwap15Cur.vwap);
    const longFlowOk = !vetoCvdLong && flow.cvdR6 >= -0.04 && flow.cmf20 >= -0.04 && (rvol15 >= pL.minRvol || takerBuyPct >= pL.minTakerPct || bullAbsorption);
    const longRsOk = (isBtcPair || isTradfiAsset) ? (h1Trend !== "BEAR" || price >= vwap15Cur.vwap) : (!btcDumpDanger && rsBtc.rs3 >= -0.40);
    const longStAdxOk = (st15Dir === 1 || price > prev6High15) && !(adx15 >= 20 && diMinus15 > diPlus15 * 1.10);
    const longVpZoneOk = !(price < vp24h.val * 0.998 && isPrev15Red) && !(price < vp24h.poc && ((vp24h.poc - price) / Math.max(price, 1e-12)) < 0.004 && isPrev15Red) && ((vwap15Cur.z >= -1.20 && vwap15Cur.z <= 2.10) || (vwap15Cur.z < -1.20 && sweepBull15));
    const longReclaimOk = !waterfallLongBlock && !isTwinWick && spreadPct <= profile.maxSpreadPct && (sweepBull15 || (sfpBull && last1m.close > last1m.open && price >= lastEma20_1m) || (brk10Long && chaseLongSafe) || (isPrev15Green && price >= lastEma20_15 && w1m.uw <= pL.maxUpperWick && chaseLongSafe));
    // Sửa tận gốc LONG_FLUSH: đang quét cắt lỗ Long dưới VWAP thì CHỈ cho LONG qua nếu ĐÃ có nến Sweep xanh xác nhận!
    const longOiCompassOk = !btcDumpDanger && !fundingTooHotLong && !vetoCompassLong && oiQuadrant.code !== "SHORT_COVER" && !(oiQuadrant.code === "LONG_FLUSH" && !sweepBull15 && price < vwap15Cur.vwap);

    const longChecks = [
      {
        title: "1. Sóng & Rào Bom Râu (ATR)",
        pass: atr15 >= pL.minAtrPct && !isAtrBomb,
        pct: isAtrBomb ? 15 : Math.min(100, Math.round((atr15 / pL.minAtrPct) * 100)),
        curText: `${atr15.toFixed(2)}% (SL=${slAtrRatio.toFixed(2)}×ATR)`,
        reqText: `${pL.minAtrPct.toFixed(1)}%–${atrBombCap.toFixed(1)}%`,
        explain: isAtrBomb ? `💣 BOM RÂU ATR ${atr15.toFixed(2)}% ≥ ${atrBombCap}% — SL ${profile.slPct}% quá ngắn (cần SL động ${dynSlPct}% hoặc bỏ qua)!` : (atr15 >= pL.minAtrPct ? "Biên độ sóng đẹp, tỷ lệ SL/ATR an toàn." : "Sóng quá hẹp, dễ đi ngang dính cắt lỗ.")
      },
      {
        title: "2. Cấu Trúc MTF & VWAP (C01)",
        pass: longVwapEmaOk,
        pct: longVwapEmaOk ? 100 : (belowAll3 ? 10 : 45),
        curText: `${price >= vwap15Cur.vwap ? "Trên" : "Dưới"} VWAP (${vwap15Cur.z >= 0 ? "+" : ""}${vwap15Cur.z.toFixed(1)}σ) · ${h1Label}`,
        reqText: "Trên VWAP/EMA · 1H êm",
        explain: belowAll3
          ? "⛔ Giá sập dưới ĐỒNG THỜI VWAP + EMA20 + EMA50 — Cấm bắt dao rơi LONG!"
          : (belowAll3Vwap
            ? "⛔ Giá nằm DƯỚI đồng thời cả 3 khung VWAP (1p/5p/15p) — Cấm bắt LONG ngược dòng!"
            : (longVwapEmaOk ? "Cấu trúc giá thuận phe Mua (giá vốn cá mập ủng hộ)." : "Đang dưới đường vàng VWAP hoặc ngược 1H."))
      },
      {
        title: "3. Dòng Tiền Đa Nến CVD/CMF (C02)",
        pass: longFlowOk,
        pct: vetoCvdLong ? 12 : Math.min(100, Math.round(50 + flow.cvdR6 * 180)),
        curText: `CVD6:${(flow.cvdR6 * 100).toFixed(0)}% · CMF:${(flow.cmf20 * 100).toFixed(0)}% · RVol:${rvol15.toFixed(1)}x`,
        reqText: "CVD6 & CMF ≥ -4%",
        explain: vetoCvdLong ? `⛔ Cá mập đang xả đa nến (CVD6=${(flow.cvdR6 * 100).toFixed(0)}%) — KHÔNG bị hồi 60s hay tường Limit lừa!` : (longFlowOk ? "Dòng tiền đa nến 1.5h–3h & CMF ủng hộ phe Mua." : "Dòng tiền đa nến chưa đồng thuận Mua.")
      },
      {
        title: "4. Sức Mạnh vs BTC (RS · C03)",
        pass: longRsOk,
        pct: longRsOk ? 100 : 25,
        curText: (isBtcPair || isTradfiAsset) ? `${h1Label} · RSI ${rsi15.toFixed(0)}` : `RS 45p: ${rsBtc.rs3 >= 0 ? "+" : ""}${rsBtc.rs3.toFixed(2)}% · 3h: ${rsBtc.rs12 >= 0 ? "+" : ""}${rsBtc.rs12.toFixed(2)}%`,
        reqText: (isBtcPair || isTradfiAsset) ? "1H thuận" : "RS ≥ -0.40%",
        explain: rsWeakVsBtc ? `⚠️ Coin yếu hơn BTC (${rsBtc.rs3.toFixed(2)}%) — bị xả riêng, cấm bắt LONG!` : "Sức mạnh tương đối so với BTC tích cực."
      },
      {
        title: "5. SuperTrend & ADX/DI (C05+C08)",
        pass: longStAdxOk,
        pct: longStAdxOk ? 100 : 30,
        curText: `ST:${st15Dir === 1 ? "XANH 🟢" : "ĐỎ 🔴"} · DI+:${diPlus15.toFixed(0)} / DI-:${diMinus15.toFixed(0)}`,
        reqText: "ST Xanh · DI+ kiểm soát",
        explain: longStAdxOk ? "Xu hướng SuperTrend & lực định hướng DI+ ủng hộ Tăng." : "Đang chống lại SuperTrend Đỏ hoặc phe Bán DI- đang áp đảo."
      },
      {
        title: "6. Volume Profile & VWAP ±2σ (C07)",
        pass: longVpZoneOk,
        pct: longVpZoneOk ? 100 : 35,
        curText: `POC:${fmtPrice(vp24h.poc)} · VAL:${fmtPrice(vp24h.val)}`,
        reqText: "Không thủng VAL / sát trần POC",
        explain: longVpZoneOk ? "Đường chạy thoáng, không đâm đầu vào trần thanh khoản POC." : "Đang thủng sàn giá trị VAL hoặc sát ngay dưới trần POC."
      },
      {
        title: "7. Đóng Nến / Sweep & Chống Dao Rơi",
        pass: longReclaimOk,
        pct: longReclaimOk ? 100 : (waterfallLongBlock ? 10 : 40),
        curText: sweepBull15 ? "SWEEP ĐÁY XANH ✓" : (brk10Long ? "Phá đỉnh 10p ✓" : `Râu trên ${w1m.uw.toFixed(0)}%`),
        reqText: "Không thác đỏ · Đóng xác nhận",
        explain: waterfallLongBlock ? "⛔ Đang là chuỗi nến đỏ xả thác dưới EMA/VWAP — chờ đóng nến xanh rút chân!" : (longReclaimOk ? "Đã có xác nhận nến đóng sạch, không đuổi xa." : "Chưa có nến đóng xác nhận Mua hoặc giá đuổi xa.")
      },
      {
        title: "8. OI 4 Góc & La Bàn 2 Giờ (C12)",
        pass: longOiCompassOk,
        pct: longOiCompassOk ? 100 : 20,
        curText: `${oiQuadrant.label.slice(0, 18)} · 2H:${compass2hDom}`,
        reqText: "Không ngược 2H / LONG_FLUSH",
        explain: vetoCompassLong ? `⛔ La Bàn 2 Giờ PC2 đang BÁN áp đảo (+${compass2hGap.toFixed(1)}%) — trừ lực phe Mua!` : (oiQuadrant.code === "LONG_FLUSH" && !sweepBull15 ? "Đang quét cắt lỗ Long — cấm bắt đáy trước khi đóng nến Sweep xanh!" : "Bối cảnh OI, Funding & La Bàn 2H ủng hộ.")
      }
    ];

    // ====== 8 TRỤ CỘT CHUẨN QUỸ CHO PHE BÁN (SHORT — HỢP NHẤT C19 + C18 + 4 VETO + V4.1 3-TF VWAP) ======
    const pS = profile.SHORT;
    const shortVwapEmaOk = (price <= vwap15Cur.vwap * 1.0015 || price <= lastEma20_15) && !aboveAll3 && !aboveAll3Vwap && (h1Trend !== "BULL" || price <= vwap15Cur.vwap);
    const shortFlowOk = !vetoCvdShort && flow.cvdR6 <= 0.04 && flow.cmf20 <= 0.04 && (rvol15 >= pS.minRvol || takerSellPct >= pS.minTakerPct || bearAbsorption);
    const shortRsOk = (isBtcPair || isTradfiAsset) ? (h1Trend !== "BULL" || price <= vwap15Cur.vwap) : (!btcPumpDanger && rsBtc.rs3 <= 0.40);
    const shortStAdxOk = (st15Dir === -1 || price < prev6Low15) && !(adx15 >= 20 && diPlus15 > diMinus15 * 1.10);
    const shortVpZoneOk = !(price > vp24h.vah * 1.002 && isPrev15Green) && !(price > vp24h.poc && ((price - vp24h.poc) / Math.max(price, 1e-12)) < 0.004 && isPrev15Green) && ((vwap15Cur.z >= -2.10 && vwap15Cur.z <= 1.20) || (vwap15Cur.z > 1.20 && sweepBear15));
    const shortReclaimOk = !squeezeShortBlock && !isTwinWick && spreadPct <= profile.maxSpreadPct && (sweepBear15 || (sfpBear && last1m.close < last1m.open && price <= lastEma20_1m) || (brk10Short && chaseShortSafe) || (isPrev15Red && price <= lastEma20_15 && w1m.lw <= (pS.maxLowerWick || 32) && chaseShortSafe));
    // Sửa tận gốc LONG_FLUSH: khi đang xả cắt lỗ Long DƯỚI VWAP -> KHÔNG phạt SHORT (đó là thác đổ thuận sóng)!
    const shortOiCompassOk = !btcPumpDanger && !fundingTooHotShort && !vetoCompassShort && !(oiQuadrant.code === "NEW_LONG" && price > vwap15Cur.vwap);

    const shortChecks = [
      {
        title: "1. Sóng & Rào Bom Râu (ATR)",
        pass: atr15 >= pS.minAtrPct && !isAtrBomb,
        pct: isAtrBomb ? 15 : Math.min(100, Math.round((atr15 / pS.minAtrPct) * 100)),
        curText: `${atr15.toFixed(2)}% (SL=${slAtrRatio.toFixed(2)}×ATR)`,
        reqText: `${pS.minAtrPct.toFixed(1)}%–${atrBombCap.toFixed(1)}%`,
        explain: isAtrBomb ? `💣 BOM RÂU ATR ${atr15.toFixed(2)}% ≥ ${atrBombCap}% — cần SL động ${dynSlPct}% hoặc đứng ngoài tránh quét râu!` : (atr15 >= pS.minAtrPct ? "Đủ biên độ chạy TP1 nhanh, SL an toàn." : "Sóng hẹp, dễ giật lên cắt lỗ.")
      },
      {
        title: "2. Cấu Trúc MTF & VWAP (C01)",
        pass: shortVwapEmaOk,
        pct: shortVwapEmaOk ? 100 : (aboveAll3 ? 10 : 45),
        curText: `${price <= vwap15Cur.vwap ? "Dưới" : "Trên"} VWAP (${vwap15Cur.z >= 0 ? "+" : ""}${vwap15Cur.z.toFixed(1)}σ) · ${h1Label}`,
        reqText: "Dưới VWAP/EMA · 1H êm",
        explain: aboveAll3
          ? "⛔ Giá nằm trên ĐỒNG THỜI VWAP + EMA20 + EMA50 — Cấm SHORT cản tàu!"
          : (aboveAll3Vwap
            ? "⛔ Giá nằm TRÊN đồng thời cả 3 khung VWAP (1p/5p/15p) — Cấm SHORT cản tàu!"
            : (shortVwapEmaOk ? "Giá dưới vùng giá vốn VWAP — phe Mua đang kẹp lỗ, thuận SHORT." : "Đang trên đường vàng VWAP hoặc ngược 1H."))
      },
      {
        title: "3. Dòng Tiền Đa Nến CVD/CMF (C02)",
        pass: shortFlowOk,
        pct: vetoCvdShort ? 12 : Math.min(100, Math.round(50 - flow.cvdR6 * 180)),
        curText: `CVD6:${(flow.cvdR6 * 100).toFixed(0)}% · CMF:${(flow.cmf20 * 100).toFixed(0)}% · RVol:${rvol15.toFixed(1)}x`,
        reqText: "CVD6 & CMF ≤ +4%",
        explain: vetoCvdShort ? `⛔ Dòng tiền đa nến đang gom mạnh (CVD6=+${(flow.cvdR6 * 100).toFixed(0)}%) — cấm bán cản tàu!` : (shortFlowOk ? "Dòng tiền đa nến 1.5h–3h & CMF xả ròng xác nhận Bán." : "Áp lực xả đa nến chưa rõ ràng.")
      },
      {
        title: "4. Sức Mạnh vs BTC (RS · C03)",
        pass: shortRsOk,
        pct: shortRsOk ? 100 : 25,
        curText: (isBtcPair || isTradfiAsset) ? `${h1Label} · RSI ${rsi15.toFixed(0)}` : `RS 45p: ${rsBtc.rs3 >= 0 ? "+" : ""}${rsBtc.rs3.toFixed(2)}% · 3h: ${rsBtc.rs12 >= 0 ? "+" : ""}${rsBtc.rs12.toFixed(2)}%`,
        reqText: (isBtcPair || isTradfiAsset) ? "1H thuận" : "RS ≤ +0.40%",
        explain: rsStrongVsBtc ? `⚠️ Coin đang bơm mạnh hơn BTC (+${rsBtc.rs3.toFixed(2)}%) — cấm SHORT cản tàu!` : "Coin yếu hơn hoặc đồng pha giảm với BTC."
      },
      {
        title: "5. SuperTrend & ADX/DI (C05+C08)",
        pass: shortStAdxOk,
        pct: shortStAdxOk ? 100 : 30,
        curText: `ST:${st15Dir === -1 ? "ĐỎ 🔴" : "XANH 🟢"} · DI-:${diMinus15.toFixed(0)} / DI+:${diPlus15.toFixed(0)}`,
        reqText: "ST Đỏ · DI- kiểm soát",
        explain: shortStAdxOk ? "Xu hướng SuperTrend Đỏ & lực DI- đang áp đảo." : "Đang chống lại SuperTrend Xanh hoặc phe Mua DI+ áp đảo."
      },
      {
        title: "6. Volume Profile & VWAP ±2σ (C07)",
        pass: shortVpZoneOk,
        pct: shortVpZoneOk ? 100 : 35,
        curText: `POC:${fmtPrice(vp24h.poc)} · VAH:${fmtPrice(vp24h.vah)}`,
        reqText: "Không vượt VAH / sát sàn POC",
        explain: shortVpZoneOk ? "Dưới kháng cự thanh khoản, còn dư địa rơi sâu." : "Giá đang phá trên VAH hoặc sát ngay sàn đỡ POC."
      },
      {
        title: "7. Đóng Nến / Sweep & Chống Bắt Đỉnh",
        pass: shortReclaimOk,
        pct: shortReclaimOk ? 100 : (squeezeShortBlock ? 10 : 40),
        curText: sweepBear15 ? "SWEEP ĐỈNH ĐỎ ✓" : (brk10Short ? "Thủng đáy 10p ✓" : `Râu dưới ${w1m.lw.toFixed(0)}%`),
        reqText: "Không bão xanh · Đóng xác nhận",
        explain: squeezeShortBlock ? "⛔ Nến xanh đặc đang ép cháy Short trên VWAP/EMA — cấm cản tàu!" : (shortReclaimOk ? "Đã có xác nhận nến đóng giảm sạch, không đuổi đáy." : "Chưa có nến đóng xác nhận Bán hoặc đã rớt quá xa.")
      },
      {
        title: "8. OI 4 Góc & La Bàn 2 Giờ (C12)",
        pass: shortOiCompassOk,
        pct: shortOiCompassOk ? 100 : 20,
        curText: `${oiQuadrant.label.slice(0, 18)} · 2H:${compass2hDom}`,
        reqText: "Không ngược 2H / Tiền mới Mua",
        explain: vetoCompassShort ? `⛔ La Bàn 2 Giờ PC2 đang MUA áp đảo (+${compass2hGap.toFixed(1)}%) — trừ lực phe Bán!` : (oiQuadrant.code === "LONG_FLUSH" ? "⚡ Quét cắt lỗ Long dưới VWAP — xác nhận thác đổ thuận SHORT!" : "Bối cảnh OI, Funding & La Bàn 2H ủng hộ Bán.")
      }
    ];

    const longScore = longChecks.filter(x => x.pass).length;
    const shortScore = shortChecks.filter(x => x.pass).length;

    // ====== [V4.0.2 INSTITUTIONAL PRO — BOM #205 P1-1]: CÔNG THỨC ĐỒNG HỒ HIỆU CHUẨN CHỐNG BÃO HÒA 95% + TRẦN BẬC TRỤ ======
    // 1. Trục chính: Điểm 8 trụ + Cấu trúc MTF/VWAP + CVD Đa Nến 1.5h/3h + RS vs BTC (khớp 1-1 Python signal_pro_logger.py)
    const cvdBias = Math.max(-8, Math.min(8, flow.cvdR6 * 32 + flow.cmf20 * 18));
    const rsBias = (isBtcPair || isTradfiAsset) ? 0 : Math.max(-6, Math.min(6, rsBtc.rs3 * 2.5));
    // Tường sổ lệnh bị động: hạ trọng số (0.06) và BẰNG 0 khi đối nghịch CVD đa nến (chống bẫy Liquidity Magnet!)
    const obContrib = ((obBidPct > 52 && flow.cvdR6 < -0.08) || (obAskPct > 52 && flow.cvdR6 > 0.08))
      ? 0
      : (obBidPct - 50) * 0.06;
    const takerContrib = (takerBuyPct - 50) * 0.18;

    let bullPower = 50 + (longScore - shortScore) * 3.6 + cvdBias + rsBias + takerContrib + obContrib;
    if (aboveAll3) bullPower += 5;
    else if (belowAll3) bullPower -= 5;
    if (st15Dir === 1) bullPower += 3;
    else if (st15Dir === -1) bullPower -= 3;
    if (bullAbsorption) bullPower += 4;
    if (bearAbsorption) bullPower -= 4;
    // Clamp base score trước khi áp dụng 4 Khiên Veto Cứng & Trần bậc Trụ (1-1 Python BOM #205 P1-1!)
    bullPower = Math.max(5, Math.min(95, bullPower));

    // ÁP DỤNG 4 KHIÊN VETO CỨNG TRỰC TIẾP LÊN KIM ĐỒNG HỒ!
    const activeVetos = [];
    if (vetoStructLong) {
      bullPower = Math.min(bullPower, 35);
      activeVetos.push({ code: "STRUCT_L", side: "LONG", label: "⛔ KHÓA LONG (Dưới VWAP+EMA20+50)" });
    }
    if (vetoStructShort) {
      bullPower = Math.max(bullPower, 65);
      activeVetos.push({ code: "STRUCT_S", side: "SHORT", label: "⛔ KHÓA SHORT (Trên VWAP+EMA20+50)" });
    }
    if (vetoCvdLong) {
      bullPower = Math.min(bullPower, 40);
      activeVetos.push({ code: "CVD_L", side: "LONG", label: `⛔ CVD XẢ MẠNH (${(flow.cvdR6 * 100).toFixed(0)}%)` });
    }
    if (vetoCvdShort) {
      bullPower = Math.max(bullPower, 60);
      activeVetos.push({ code: "CVD_S", side: "SHORT", label: `⛔ CVD GOM MẠNH (+${(flow.cvdR6 * 100).toFixed(0)}%)` });
    }

    // Trần trung thực theo số Trụ đạt (5/8 <= 76%, 6/8 <= 84%, 7/8 <= 91%, 8/8 <= 95%) áp sau Veto cấu trúc/CVD và TRƯỚC La Bàn 2H
    const tierCaps = { 5: 76, 6: 84, 7: 91, 8: 95 };
    if (bullPower > 50) {
      const maxBullCap = tierCaps[longScore] || (longScore <= 4 ? 68 : 95);
      bullPower = Math.min(bullPower, maxBullCap);
    } else if (bullPower < 50) {
      const maxBearCap = tierCaps[shortScore] || (shortScore <= 4 ? 68 : 95);
      bullPower = Math.max(bullPower, 100 - maxBearCap);
    }

    if (vetoCompassLong) {
      bullPower -= Math.min(20, Math.round(compass2hGap * 0.65));
      activeVetos.push({ code: "COMPASS_L", side: "LONG", label: `🧭 2H BÁN ÁP ĐẢO (-${Math.min(20, Math.round(compass2hGap * 0.65))}%)` });
    }
    if (vetoCompassShort) {
      bullPower += Math.min(20, Math.round(compass2hGap * 0.65));
      activeVetos.push({ code: "COMPASS_S", side: "SHORT", label: `🧭 2H MUA ÁP ĐẢO (+${Math.min(20, Math.round(compass2hGap * 0.65))}%)` });
    }
    if (isAtrBomb) {
      activeVetos.push({ code: "ATR_BOMB", side: "BOTH", label: `💣 BOM RÂU ATR ${atr15.toFixed(1)}% (SL Động ${dynSlPct}%)` });
    }
    // [V4.1.1 PRO P1-2 FIX]: Đồng bộ khiên Ngược 3 VWAP vào activeVetos & tradeMode để hết mâu thuẫn Đèn Đỏ vs Đồng Hồ Xanh!
    const veto3VwapLong = belowAll3Vwap && !vetoStructLong;
    const veto3VwapShort = aboveAll3Vwap && !vetoStructShort;
    if (veto3VwapLong && longScore >= shortScore) {
      activeVetos.push({ code: "VWAP3_L", side: "LONG", label: "⛔ NGƯỢC 3 VWAP [---]" });
    }
    if (veto3VwapShort && shortScore >= longScore) {
      activeVetos.push({ code: "VWAP3_S", side: "SHORT", label: "⛔ NGƯỢC 3 VWAP [+++]" });
    }

    bullPower = Math.max(5, Math.min(95, Math.round(bullPower)));
    const bearPower = 100 - bullPower;

    // Chế độ Giao dịch Thích Ứng (Adaptive Dual-Mode C20)
    let tradeMode = { code: "WAIT", label: "⏸️ NHIỄU / ĐỨNG NGOÀI CHỜ", cls: "bg-white/10 text-gray-300 border-white/15" };
    if (isAtrBomb) {
      tradeMode = { code: "ATR_BOMB", label: `💣 BOM RÂU ATR (${atr15.toFixed(1)}%) — HẠ SIZE / SL ĐỘNG`, cls: "bg-rose-500/20 text-rose-200 border-rose-400/60" };
    } else if (longScore >= 6 && bullPower >= 65 && !vetoStructLong && !vetoCvdLong && !belowAll3Vwap) {
      tradeMode = sweepBull15
        ? { code: "REV_LONG", label: "⚡ ĐẢO CHIỀU MUA ĐÃ XÁC NHẬN (SWEEP)", cls: "bg-cyan-500/20 text-cyan-200 border-cyan-400/50" }
        : { code: "TREND_LONG", label: "🚀 THUẬN SÓNG MUA (TREND RIDE)", cls: "bg-emerald-500/20 text-emerald-200 border-emerald-400/50" };
    } else if (shortScore >= 6 && bearPower >= 65 && !vetoStructShort && !vetoCvdShort && !aboveAll3Vwap) {
      tradeMode = sweepBear15
        ? { code: "REV_SHORT", label: "⚡ ĐẢO CHIỀU BÁN ĐÃ XÁC NHẬN (SWEEP)", cls: "bg-amber-500/20 text-amber-200 border-amber-400/50" }
        : { code: "TREND_SHORT", label: "🌊 THUẬN SÓNG BÁN (WATERFALL RIDE)", cls: "bg-rose-500/20 text-rose-200 border-rose-400/50" };
    } else if (vetoStructLong || vetoCvdLong || (belowAll3Vwap && longScore >= shortScore)) {
      tradeMode = { code: "NO_KNIFE", label: "⛔ DAO RƠI / NGƯỢC 3 VWAP — CẤM BẮT ĐÁY LONG", cls: "bg-rose-500/15 text-rose-300 border-rose-400/45" };
    } else if (vetoStructShort || vetoCvdShort || (aboveAll3Vwap && shortScore > longScore)) {
      tradeMode = { code: "NO_FADE", label: "⛔ SÓNG BƠM MẠNH / NGƯỢC 3 VWAP — CẤM SHORT CẢN TÀU", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-400/45" };
    }

    // [V4.0.3 PRO — BOM #206 P0-1 FIX]: Dùng đúng khóa `minAtrPct` của ASSET_PROFILES (khắc phục lỗi NaN trước đây khiến LOW_ATR_CHOP bị vô hiệu!)
    const isLowAtrChopLong = atr15 < (Number(profile.LONG.minAtrPct || 0.55) * 0.60);
    const isLowAtrChopShort = atr15 < (Number(profile.SHORT.minAtrPct || 0.70) * 0.60);
    const redTraps = [];
    if (isAtrBomb) redTraps.push({ icon: "💣", severity: "danger", side: "BOTH", title: `Bom Râu ATR 15p (${atr15.toFixed(2)}% ≥ ${atrBombCap}%)`, desc: `SL cố định ${profile.slPct}% chỉ bằng ${slAtrRatio.toFixed(2)}×ATR (rất dễ quét râu MFE=0%). Khuyến nghị SL động ${dynSlPct}% & giảm đòn bẩy hoặc bỏ qua!` });
    if (vetoStructLong) redTraps.push({ icon: "⛔", severity: "danger", side: "LONG", title: "Khóa Dao Rơi (Dưới VWAP + EMA20 + EMA50)", desc: `Giá dưới cả 3 trục xu hướng — Đồng hồ đã khóa trần phe MUA ≤ 35%!` });
    if (vetoStructShort) redTraps.push({ icon: "⛔", severity: "danger", side: "SHORT", title: "Khóa Cản Tàu (Trên VWAP + EMA20 + EMA50)", desc: `Giá trên cả 3 trục xu hướng — Đồng hồ đã khóa trần phe BÁN ≤ 35%!` });
    if (conflict60sLong) redTraps.push({ icon: "⚠️", severity: "danger", side: "LONG", title: "Bẫy Hồi 60s Ngược CVD Đa Nến", desc: `60s mua ${takerBuyPct.toFixed(0)}% nhưng CVD đa nến đang xả ${(flow.cvdR6 * 100).toFixed(0)}% (tường đỡ Mua có thể là mồi thanh khoản!).` });
    if (conflict60sShort) redTraps.push({ icon: "⚠️", severity: "danger", side: "SHORT", title: "Bẫy Xả 60s Ngược CVD Đa Nến", desc: `60s bán ${takerSellPct.toFixed(0)}% nhưng CVD đa nến đang gom +${(flow.cvdR6 * 100).toFixed(0)}% — tránh Short cản tàu!` });
    if (isTwinWick) redTraps.push({ icon: "⚠️", severity: "danger", side: "BOTH", title: "Bẫy Quét Râu 2 Đầu (15p)", desc: `Râu trên ${w15.uw.toFixed(0)}% & râu dưới ${w15.lw.toFixed(0)}% — nên đứng ngoài.` });
    if (btcDumpDanger) redTraps.push({ icon: "🔻", severity: "danger", side: "LONG", title: "BTC Đang Xả Mạnh (Cấm LONG)", desc: `1p: ${btc1m.toFixed(2)}% · 3p: ${btc3m.toFixed(2)}% · 5p: ${btc5m.toFixed(2)}% · 15p: ${btc15m.toFixed(2)}%.` });
    if (btcPumpDanger) redTraps.push({ icon: "🚀", severity: "danger", side: "SHORT", title: "BTC Đang Bơm Mạnh (Cấm SHORT)", desc: `1p: +${btc1m.toFixed(2)}% · 3p: +${btc3m.toFixed(2)}% · 5p: +${btc5m.toFixed(2)}% · 15p: ${btc15m >= 0 ? "+" : ""}${btc15m.toFixed(2)}%.` });
    if (h1Trend === "BULL" && shortScore >= 5 && shortScore >= longScore) {
      redTraps.push({ icon: "🧭", severity: "amber", side: "SHORT", title: "Ngược Xu Hướng 1H TĂNG", desc: "Khung 1H đang tăng (giá > EMA20 ≥ EMA50) — SHORT dễ bị giật hồi!" });
    } else if (h1Trend === "BEAR" && longScore >= 5 && longScore >= shortScore) {
      redTraps.push({ icon: "🧭", severity: "amber", side: "LONG", title: "Ngược Xu Hướng 1H GIẢM", desc: "Khung 1H đang giảm (giá < EMA20 ≤ EMA50) — LONG ngược sóng chính dễ bị xả tiếp!" });
    }
    if (shortScore >= 5 && rsi15 <= 34) {
      redTraps.push({ icon: "🔥", severity: "amber", side: "SHORT", title: "Quá Bán / Đu Đáy 15M", desc: `RSI 15p = ${rsi15.toFixed(0)} ≤ 34 — dễ dính sóng bật hồi ngắn hạn!` });
    } else if (longScore >= 5 && rsi15 >= 74) {
      redTraps.push({ icon: "🔥", severity: "amber", side: "LONG", title: "Quá Mua / Đu Đỉnh 15M", desc: `RSI 15p = ${rsi15.toFixed(0)} ≥ 74 — tránh đuổi đỉnh cuối sóng!` });
    }
    if (!isTradfiAsset && qpCur.effLev >= 8 && atr15 >= 3.0) {
      redTraps.push({ icon: "🎚️", severity: "amber", side: "BOTH", title: `Cảnh Báo Đòn Bẩy ${qpCur.effLev}x`, desc: `Biến động ATR=${atr15.toFixed(2)}% ≥ 3.0% — đi ${qpCur.effLev}x rất dễ lỗ sâu khi quét râu.` });
    }
    if (isTradfiAsset) {
      const vnHr = (new Date().getUTCHours() + 7) % 24;
      const vnMin = new Date().getUTCMinutes();
      const vnTotalM = vnHr * 60 + vnMin;
      if (vnTotalM >= 20 * 60 + 25 && vnTotalM <= 22 * 60 + 30) {
        redTraps.push({ icon: "🏛️", severity: "amber", side: "BOTH", title: "Khung Mở Phiên Mỹ (20:30–22:30 VN)", desc: "Cổ phiếu/ETF Mỹ hay quét Gap 2 đầu mạnh — hạn chế cản tàu đầu phiên!" });
      }
    }
    if (vetoCompassLong) {
      redTraps.push({ icon: "🧭", severity: "danger", side: "LONG", title: `La Bàn 2 Giờ Khóa Lực MUA (BÁN ${w2c.short_wr}% vs MUA ${w2c.long_wr}%)`, desc: `2h qua phe BÁN áp đảo +${compass2hGap.toFixed(1)}% (${w2c.decided} mẫu) — đã trừ lực phe MUA trên đồng hồ!` });
    } else if (vetoCompassShort) {
      redTraps.push({ icon: "🧭", severity: "danger", side: "SHORT", title: `La Bàn 2 Giờ Khóa Lực BÁN (MUA ${w2c.long_wr}% vs BÁN ${w2c.short_wr}%)`, desc: `2h qua phe MUA áp đảo +${compass2hGap.toFixed(1)}% (${w2c.decided} mẫu) — đã trừ lực phe BÁN trên đồng hồ!` });
    }
    if (fundingWindowDanger) redTraps.push({ icon: "⏰", severity: "amber", side: "BOTH", title: "Sát Giờ Funding (<10p)", desc: "Hay quét râu mạnh 2 đầu quanh giờ quyết toán." });
    if (fundingTooHotLong) redTraps.push({ icon: "🔥", severity: "amber", side: "LONG", title: "Funding Dương Quá Cao", desc: `+${fundingPct.toFixed(3)}% — rủi ro quét mạnh phe Mua.` });
    else if (fundingTooHotShort) redTraps.push({ icon: "🔥", severity: "amber", side: "SHORT", title: "Funding Âm Sâu", desc: `${fundingPct.toFixed(3)}% — rủi ro kéo giật phe Bán.` });
    if (spreadPct > profile.maxSpreadPct) redTraps.push({ icon: "📏", severity: "danger", side: "BOTH", title: "Spread Quá Rộng", desc: `${spreadPct.toFixed(3)}% (ngưỡng ≤ ${profile.maxSpreadPct}%) — dễ trượt giá Market.` });
    if (belowAll3Vwap && longScore >= 5) {
      redTraps.push({ icon: "⛔", severity: "danger", side: "LONG", title: "Ngược Cả 3 Khung VWAP [---]", desc: `Giá nằm DƯỚI đồng thời VWAP 1p (${distVwap1mPct.toFixed(2)}%), 5p (${distVwap5mPct.toFixed(2)}%) & 15p (${distVwap15mPct.toFixed(2)}%) — cấm bắt LONG kẻo bị xả Short mạnh!` });
    } else if (aboveAll3Vwap && shortScore >= 5) {
      redTraps.push({ icon: "⛔", severity: "danger", side: "SHORT", title: "Ngược Cả 3 Khung VWAP [+++]", desc: `Giá nằm TRÊN đồng thời VWAP 1p (+${distVwap1mPct.toFixed(2)}%), 5p (+${distVwap5mPct.toFixed(2)}%) & 15p (+${distVwap15mPct.toFixed(2)}%) — cấm SHORT cản tàu!` });
    }
    const wallFresh = Boolean(ob.wallEvent && (!ob.wallEventTs || (Date.now() - ob.wallEventTs) <= 90000));
    if (wallFresh) redTraps.push({ icon: "🧱", severity: "amber", side: "BOTH", title: "Biến Động Tường Lớn", desc: ob.wallEvent });

    // [V4.1.1 PRO]: ĐÈN HỘI TỤ ENTRY 3 KHUNG VWAP + POC 24H — Phân biệt rõ CẤM CỨNG (BLOCK) vs CẨN TRỌNG ENTRY (WARN), đối xứng price === pocPrice!
    const pocPrice = Number(vp24h.poc || price);
    const distPocPct = pocPrice > 1e-12 ? ((price - pocPrice) / pocPrice) * 100 : 0;
    const atPoc = Math.abs(distPocPct) < 0.005;
    const abovePoc = !atPoc && price > pocPrice;
    const belowPoc = !atPoc && price < pocPrice;
    const tp1Ratio241 = Number(profile.tp1Pct || 1.35) / 100;
    const oppFvg1hLong = hasOppFvg1hWall(k1hList, "LONG", price, tp1Ratio241);
    const oppFvg1hShort = hasOppFvg1hWall(k1hList, "SHORT", price, tp1Ratio241);
    const isBtcSym248 = cleanTarget === "BTCUSDT" || cleanTarget === "BTCUSDC" || cleanTarget === "BTC";
    const k4hList = Array.isArray(params.k4h) ? params.k4h : [];
    const bom248Long = evaluateBom248Closed(k15m, k5mArr, k1hList, state.btc?.klines15m, state.btc?.klines1h, "LONG", price, rvol15, atr15, isTradfiAsset, isBtcSym248, assetKey, h4Trend, k4hList);
    const bom248Short = evaluateBom248Closed(k15m, k5mArr, k1hList, state.btc?.klines15m, state.btc?.klines1h, "SHORT", price, rvol15, atr15, isTradfiAsset, isBtcSym248, assetKey, h4Trend, k4hList);
    let entryLight;
    if (isTwinWick || isAtrBomb) {
      entryLight = {
        code: "BLOCK",
        label: "⛔ CẤM VÀO (Bẫy Râu 2 Đầu / Bom ATR)",
        shortReason: isTwinWick ? "Chop quét râu 2 đầu 15p" : "Bom râu ATR quá lớn",
        actionHint: "Đứng ngoài bảo toàn vốn (0$ rủi ro) đến khi nến 15p hết quét râu 2 đầu.",
        cls: "bg-rose-500/20 text-rose-200 border-rose-400/60"
      };
    } else if (vwap3Pat === "+++" && abovePoc) {
      if (vetoCompassLong || vetoCvdLong || btcDumpDanger || hasBlockingTrapForSide(redTraps, "LONG")) {
        const blkTrap = redTraps.find(t => t && t.severity === "danger" && (!t.side || t.side === "BOTH" || t.side === "LONG"));
        const blkTitle = blkTrap ? blkTrap.title : "Ngược La Bàn 2h / CVD Xả";
        entryLight = {
          code: "BLOCK",
          label: `⛔ KHÓA LONG — ${blkTitle.toUpperCase()}`,
          shortReason: `Bẫy Đỏ nghiêm trọng: ${blkTitle}`,
          actionHint: `🚫 ĐANG KHÓA ĐỒNG BỘ (HUD + Đồng Hồ + Nút MUA)! Phát hiện Bẫy Đỏ: ${blkTitle} — đứng ngoài bảo toàn vốn hoặc chờ hết bẫy!`,
          cls: "bg-rose-500/25 text-rose-100 border-rose-400/75"
        };
      } else if (h1Trend === "BEAR" || h4Trend === "BEAR") {
        const tfHit = (h1Trend === "BEAR" && h4Trend === "BEAR") ? "1H & 4H" : (h1Trend === "BEAR" ? "1H" : "4H");
        entryLight = {
          code: "BLOCK",
          label: `⛔ KHÓA LONG — NGƯỢC XU HƯỚNG ${tfHit} GIẢM`,
          shortReason: `Ngược sóng lớn ${tfHit} (lỗ -247R / PF 0.79 trên 2,767 mẫu lịch sử!)`,
          actionHint: `🚫 CẤM MUA NGƯỢC SÓNG LỚN! Khung ${tfHit} đang GIẢM — xác suất bị úp bô rất cao, đứng ngoài chờ ${tfHit} đảo chiều!`,
          cls: "bg-rose-500/25 text-rose-100 border-rose-400/75"
        };
      } else if (distVwap1mPct >= 0.85 || distVwap5mPct >= 3.5) {
        entryLight = {
          code: "WARN_FOMO",
          label: `⚠️ XA VWAP 1p (+${distVwap1mPct.toFixed(2)}%) — CẤM ĐU MARKET`,
          shortReason: `Cách VWAP 1p +${distVwap1mPct.toFixed(2)}% (tỷ lệ gồng lỗ 15p tăng gấp 2.5× nếu đu Market)`,
          actionHint: `🚫 CẤM BẤM MARKET! Giá đã vượt xa VWAP 1p (+${distVwap1mPct.toFixed(2)}%) / 5p (+${distVwap5mPct.toFixed(2)}%) — bấm Copy VWAP 1p (${fmtPrice(vwap1mVal)}) hoặc ★ Tâm FVG đặt Limit đón hồi!`,
          cls: "bg-amber-400/25 text-amber-100 border-amber-400/75"
        };
      } else if (w15.uw >= 40) {
        entryLight = {
          code: "WARN_WICK",
          label: `⚠️ RÂU XẢ ĐỈNH ${w15.uw.toFixed(0)}% (≥40%) — CHỈ LIMIT`,
          shortReason: `Nến 15p có râu xả đỉnh ${w15.uw.toFixed(0)}% (PF tụt về 0.63 trên 829 mẫu!)`,
          actionHint: `Nến 15p vừa bị xả râu trên ${w15.uw.toFixed(0)}% — không bấm Market, chỉ đặt Limit sát VWAP 1p (${fmtPrice(vwap1mVal)}) hoặc chờ nến sau hấp thụ!`,
          cls: "bg-amber-400/25 text-amber-100 border-amber-400/75"
        };
      } else if (h1Trend !== "BULL") {
        entryLight = {
          code: "WARN_H1_NEUTRAL",
          label: "⚠️ 1H ĐANG ĐI NGANG — ƯU TIÊN LIMIT NHỎ",
          shortReason: "1H chưa xác nhận TĂNG hẳn (chỉ khi 1H THUẬN mới đạt PF 1.20 IS / 1.05 OOS)",
          actionHint: `3 khung VWAP thuận Mua nhưng 1H đang đi ngang — ưu tiên đặt Limit sát VWAP 1p (${fmtPrice(vwap1mVal)}) hoặc đợi 1H bật TĂNG 🟢!`,
          cls: "bg-amber-400/25 text-amber-100 border-amber-400/75"
        };
      } else if (oppFvg1hLong.hit) {
        entryLight = {
          code: "WARN_FVG_1H",
          label: `⚠️ TƯỜNG FVG 1H ĐỐI KHÁNG (+${oppFvg1hLong.distPct.toFixed(2)}%) — TRÁNH ĐÂM TƯỜNG`,
          shortReason: `Có Bearish FVG 1H chưa lấp cách +${oppFvg1hLong.distPct.toFixed(2)}% chắn trước TP1 (BOM #241)`,
          actionHint: `🛡️ Tạm giữ Auto: phía trước mặt có tường FVG 1H đối kháng cách +${oppFvg1hLong.distPct.toFixed(2)}% chắn trước TP1 — chờ giá đóng xuyên tường hãy vào!`,
          cls: "bg-amber-400/25 text-amber-100 border-amber-400/75"
        };
      } else if (!bom248Long.passed) {
        entryLight = {
          code: bom248Long.code,
          label: `⚠️ ${bom248Long.code === "WARN_CLIMAX_RVOL" ? "🔥 CLIMAX RVol≥2.2x" : bom248Long.code === "WARN_ADVERSE_SMT" ? "🔴 ADV-SMT vs BTC" : bom248Long.code === "WARN_BAR_EXT" ? "⚡ NẾN DÀI >1.8×ATR" : bom248Long.code === "WARN_WAVE_EXHAUSTED_8B" ? `🌊 SÓNG CẠN (${bom248Long.qualClosed8}/8 NẾN)` : bom248Long.code === "WARN_ALT_C17_WEAK" ? "🛡️ ALT C17 THIẾU DÒNG TIỀN" : bom248Long.code === "WARN_TRADFI_AC1_CHOP" ? `📉 TRADFI NHIỄU (AC1 ${bom248Long.tradfiAc1.toFixed(2)})` : bom248Long.code === "WARN_BTC_TIDE_1H" ? `🌊 NGƯỢC BTC 1H (${bom248Long.btc1hChg.toFixed(2)}%)` : bom248Long.code === "WARN_ALT_HIGH_ATR" ? "🔥 ALT ATR > 2.50%" : bom248Long.code === "WARN_COUNTER_EMA200_4H" ? "🧭 NGƯỢC EMA200 4H" : bom248Long.code === "WARN_COUNTER_H4_EMA20_50" ? "🧭 NGƯỢC 4H EMA20/50" : bom248Long.code === "WARN_ETF3X_COUNTER_CVD" ? "🌊 ETF 3X NGƯỢC CVD 3H" : bom248Long.code === "WARN_CVD6_OPPOSITE" ? "🌊 NGƯỢC CVD 90P" : bom248Long.code === "WARN_CVD3H_OPPOSITE" ? "🌊 NGƯỢC CVD 3H" : "⏳ CHỜ 2 NẾN 5M VWAP"} — TẠM GIỮ AUTO`,
          shortReason: bom248Long.reason,
          actionHint: `🛡️ BOM #248/#249 giữ Auto tránh bẫy đu đỉnh: ${bom248Long.reason}`,
          cls: "bg-amber-400/25 text-amber-100 border-amber-400/75"
        };
      } else {
        entryLight = {
          code: "LONG_READY",
          label: `🟢 LONG CHUẨN (+++ · >POC) · 1H TĂNG ✓${bom248Long.inIctOte ? " · 💎OTE" : ""}${bom248Long.proSmt ? " · 🟢PRO-SMT" : ""}${bom248Long.engLqOk ? " · 🎯ENG-LQ" : ""}`,
          shortReason: `Thuận 1H + 4H sạch + Sát VWAP 1p (+${distVwap1mPct.toFixed(2)}%) · Nhịp ${bom248Long.qualClosed8}/8${Math.abs(bom248Long.sizeMult - 1.0) >= 0.02 ? ` · Size ×${bom248Long.sizeMult.toFixed(2)}` : ""}`,
          actionHint: `✅ ĐẠT CHUẨN QUỸ OOS (1H TĂNG · 4H sạch · 3 VWAP · >POC · Sát VWAP 1p ${fmtPrice(vwap1mVal)}) — ĐÃ MỞ KHÓA MUA!`,
          cls: "bg-emerald-500/20 text-emerald-200 border-emerald-400/60"
        };
      }
    } else if (vwap3Pat === "-++" && abovePoc) {
      if (h1Trend === "BEAR" || h4Trend === "BEAR") {
        const tfHit = (h1Trend === "BEAR" && h4Trend === "BEAR") ? "1H & 4H" : (h1Trend === "BEAR" ? "1H" : "4H");
        entryLight = {
          code: "BLOCK",
          label: `⛔ KHÓA MUA — NGƯỢC XU HƯỚNG ${tfHit} GIẢM`,
          shortReason: `Ngược sóng lớn ${tfHit} GIẢM`,
          actionHint: `🚫 CẤM ĐẶT LIMIT MUA NGƯỢC SÓNG LỚN! Khung ${tfHit} đang GIẢM — đứng ngoài chờ ${tfHit} đảo chiều!`,
          cls: "bg-rose-500/25 text-rose-100 border-rose-400/75"
        };
      } else {
        entryLight = {
          code: "WAIT_LONG_1M",
          label: "🟡 CHỜ 1P VƯỢT VWAP 1p (-++ · >POC)",
          shortReason: `Cần tăng +${Math.abs(distVwap1mPct).toFixed(2)}% vượt ${fmtPrice(vwap1mVal)}`,
          actionHint: `5p & 15p đã thuận Mua + Trên POC! Copy mốc VWAP 1p (${fmtPrice(vwap1mVal)}) chờ 1p đóng vượt lên hãy vào (15p không vượt → HỦY).`,
          cls: "bg-amber-400/20 text-amber-200 border-amber-400/60"
        };
      }
    } else if (vwap3Pat === "---" && belowPoc) {
      if (vetoCompassShort || vetoCvdShort || btcPumpDanger || hasBlockingTrapForSide(redTraps, "SHORT")) {
        const blkTrap = redTraps.find(t => t && t.severity === "danger" && (!t.side || t.side === "BOTH" || t.side === "SHORT"));
        const blkTitle = blkTrap ? blkTrap.title : "Ngược La Bàn 2h / CVD Gom";
        entryLight = {
          code: "BLOCK",
          label: `⛔ KHÓA SHORT — ${blkTitle.toUpperCase()}`,
          shortReason: `Bẫy Đỏ nghiêm trọng: ${blkTitle}`,
          actionHint: `🚫 ĐANG KHÓA ĐỒNG BỘ (HUD + Đồng Hồ + Nút BÁN)! Phát hiện Bẫy Đỏ: ${blkTitle} — đứng ngoài bảo toàn vốn hoặc chờ hết bẫy!`,
          cls: "bg-rose-500/25 text-rose-100 border-rose-400/75"
        };
      } else if (h1Trend === "BULL" || (h4Trend === "BULL" && assetKey !== "ALTCOIN" && assetKey !== "MAJOR")) {
        // [BOM #263 P0-2 + BOM #267E C4 FIX]: Đồng bộ 1-1 BOM #256 Smart H4 — ALTCOIN & MAJOR SHORT khi H1!=BULL được đi xuống bom248Short kiểm EMA200/Dual-CVD thay vì chặn sớm!
        const tfHit = (h1Trend === "BULL" && h4Trend === "BULL") ? "1H & 4H" : (h1Trend === "BULL" ? "1H" : "4H");
        entryLight = {
          code: "BLOCK",
          label: `⛔ KHÓA SHORT — NGƯỢC XU HƯỚNG ${tfHit} TĂNG`,
          shortReason: `Ngược sóng lớn ${tfHit} (lỗ -247R / PF 0.79 trên 2,767 mẫu lịch sử!)`,
          actionHint: `🚫 CẤM SHORT CẢN TÀU SÓNG LỚN! Khung ${tfHit} đang TĂNG — xác suất bị kéo giật SL rất cao, đứng ngoài chờ ${tfHit} đảo chiều!`,
          cls: "bg-rose-500/25 text-rose-100 border-rose-400/75"
        };
      } else if (distVwap1mPct <= -0.85 || distVwap5mPct <= -3.5) {
        entryLight = {
          code: "WARN_FOMO",
          label: `⚠️ XA VWAP 1p (${distVwap1mPct.toFixed(2)}%) — CẤM ĐU MARKET`,
          shortReason: `Cách VWAP 1p ${distVwap1mPct.toFixed(2)}% (tỷ lệ gồng lỗ 15p tăng gấp 2.5× nếu đu Market)`,
          actionHint: `🚫 CẤM BẤM MARKET! Giá đã rơi xa VWAP 1p (${distVwap1mPct.toFixed(2)}%) / 5p (${distVwap5mPct.toFixed(2)}%) — bấm Copy VWAP 1p (${fmtPrice(vwap1mVal)}) hoặc ★ Tâm FVG đặt Limit đón hồi!`,
          cls: "bg-amber-400/25 text-amber-100 border-amber-400/75"
        };
      } else if (w15.lw >= 40) {
        entryLight = {
          code: "WARN_WICK",
          label: `⚠️ RÂU RÚT CHÂN ${w15.lw.toFixed(0)}% (≥40%) — CHỈ LIMIT`,
          shortReason: `Nến 15p có râu rút chân đáy ${w15.lw.toFixed(0)}% (PF tụt về 0.63 trên 829 mẫu!)`,
          actionHint: `Nến 15p vừa rút chân đỡ đáy ${w15.lw.toFixed(0)}% — không bấm Market, chỉ đặt Limit sát VWAP 1p (${fmtPrice(vwap1mVal)}) hoặc chờ nến sau phá đáy!`,
          cls: "bg-amber-400/25 text-amber-100 border-amber-400/75"
        };
      } else if (h1Trend !== "BEAR") {
        entryLight = {
          code: "WARN_H1_NEUTRAL",
          label: "⚠️ 1H ĐANG ĐI NGANG — ƯU TIÊN LIMIT NHỎ",
          shortReason: "1H chưa xác nhận GIẢM hẳn (chỉ khi 1H THUẬN mới đạt PF 1.20 IS / 1.05 OOS)",
          actionHint: `3 khung VWAP thuận Bán nhưng 1H đang đi ngang — ưu tiên đặt Limit sát VWAP 1p (${fmtPrice(vwap1mVal)}) hoặc đợi 1H bật GIẢM 🔴!`,
          cls: "bg-amber-400/25 text-amber-100 border-amber-400/75"
        };
      } else if (oppFvg1hShort.hit) {
        entryLight = {
          code: "WARN_FVG_1H",
          label: `⚠️ TƯỜNG FVG 1H ĐỐI KHÁNG (+${oppFvg1hShort.distPct.toFixed(2)}%) — TRÁNH ĐÂM TƯỜNG`,
          shortReason: `Có Bullish FVG 1H chưa lấp cách +${oppFvg1hShort.distPct.toFixed(2)}% chắn trước TP1 (BOM #241)`,
          actionHint: `🛡️ Tạm giữ Auto: phía trước mặt có tường FVG 1H đối kháng cách +${oppFvg1hShort.distPct.toFixed(2)}% chắn trước TP1 — chờ giá đóng xuyên tường hãy vào!`,
          cls: "bg-amber-400/25 text-amber-100 border-amber-400/75"
        };
      } else if (!bom248Short.passed) {
        entryLight = {
          code: bom248Short.code,
          label: `⚠️ ${bom248Short.code === "WARN_CLIMAX_RVOL" ? "🔥 CLIMAX RVol≥2.2x" : bom248Short.code === "WARN_ADVERSE_SMT" ? "🔴 ADV-SMT vs BTC" : bom248Short.code === "WARN_BAR_EXT" ? "⚡ NẾN DÀI >1.8×ATR" : bom248Short.code === "WARN_WAVE_EXHAUSTED_8B" ? `🌊 SÓNG CẠN (${bom248Short.qualClosed8}/8 NẾN)` : bom248Short.code === "WARN_ALT_C17_WEAK" ? "🛡️ ALT C17 THIẾU DÒNG TIỀN" : bom248Short.code === "WARN_TRADFI_AC1_CHOP" ? `📉 TRADFI NHIỄU (AC1 ${bom248Short.tradfiAc1.toFixed(2)})` : bom248Short.code === "WARN_BTC_TIDE_1H" ? `🌊 NGƯỢC BTC 1H (+${bom248Short.btc1hChg.toFixed(2)}%)` : bom248Short.code === "WARN_BTC_VBOTTOM_SHORT" ? `⚡ BẪY GIẬT ĐÁY BTC (${bom248Short.btc1hChg.toFixed(2)}%)` : bom248Short.code === "WARN_ALT_HIGH_ATR" ? "🔥 ALT ATR > 2.50%" : bom248Short.code === "WARN_COUNTER_EMA200_4H" ? "🧭 NGƯỢC EMA200 4H" : bom248Short.code === "WARN_COUNTER_H4_EMA20_50" ? "🧭 NGƯỢC 4H EMA20/50" : bom248Short.code === "WARN_ETF3X_COUNTER_CVD" ? "🌊 ETF 3X NGƯỢC CVD 3H" : bom248Short.code === "WARN_CVD6_OPPOSITE" ? "🌊 NGƯỢC CVD 90P" : bom248Short.code === "WARN_CVD3H_OPPOSITE" ? "🌊 NGƯỢC CVD 3H" : "⏳ CHỜ 2 NẾN 5M VWAP"} — TẠM GIỮ AUTO`,
          shortReason: bom248Short.reason,
          actionHint: `🛡️ BOM #248/#249 giữ Auto tránh bẫy đu đáy: ${bom248Short.reason}`,
          cls: "bg-amber-400/25 text-amber-100 border-amber-400/75"
        };
      } else {
        entryLight = {
          code: "SHORT_READY",
          label: `🔴 SHORT CHUẨN (--- · <POC) · 1H GIẢM ✓${bom248Short.inIctOte ? " · 💎OTE" : ""}${bom248Short.proSmt ? " · 🟢PRO-SMT" : ""}${bom248Short.engLqOk ? " · 🎯ENG-LQ" : ""}`,
          shortReason: `Thuận 1H + 4H sạch + Sát VWAP 1p (${distVwap1mPct.toFixed(2)}%) · Nhịp ${bom248Short.qualClosed8}/8${Math.abs(bom248Short.sizeMult - 1.0) >= 0.02 ? ` · Size ×${bom248Short.sizeMult.toFixed(2)}` : ""}`,
          actionHint: `✅ ĐẠT CHUẨN QUỸ OOS (1H GIẢM · 4H sạch · 3 VWAP · <POC · Sát VWAP 1p ${fmtPrice(vwap1mVal)}) — ĐÃ MỞ KHÓA BÁN!`,
          cls: "bg-rose-500/25 text-rose-100 border-rose-400/70"
        };
      }
    } else if (vwap3Pat === "+--" && belowPoc) {
      if (h1Trend === "BULL" || (h4Trend === "BULL" && assetKey !== "ALTCOIN" && assetKey !== "MAJOR")) {
        const tfHit = (h1Trend === "BULL" && h4Trend === "BULL") ? "1H & 4H" : (h1Trend === "BULL" ? "1H" : "4H");
        entryLight = {
          code: "BLOCK",
          label: `⛔ KHÓA SHORT — NGƯỢC XU HƯỚNG ${tfHit} TĂNG`,
          shortReason: `Ngược sóng lớn ${tfHit} TĂNG`,
          actionHint: `🚫 CẤM ĐẶT LIMIT SHORT NGƯỢC SÓNG LỚN! Khung ${tfHit} đang TĂNG — đứng ngoài chờ ${tfHit} đảo chiều!`,
          cls: "bg-rose-500/25 text-rose-100 border-rose-400/75"
        };
      } else {
        entryLight = {
          code: "WAIT_SHORT_1M",
          label: "🟡 CHỜ 1P THỦNG VWAP 1p (+-- · <POC)",
          shortReason: `Cần giảm -${Math.abs(distVwap1mPct).toFixed(2)}% thủng ${fmtPrice(vwap1mVal)}`,
          actionHint: `5p & 15p đã thuận Bán + Dưới POC! Copy mốc VWAP 1p (${fmtPrice(vwap1mVal)}) chờ 1p đóng thủng xuống hãy vào (15p không thủng → HỦY).`,
          cls: "bg-amber-400/20 text-amber-200 border-amber-400/60"
        };
      }
    } else if ((belowAll3Vwap && longScore >= shortScore) || (aboveAll3Vwap && shortScore > longScore)) {
      const reasonTag = belowAll3Vwap ? "Ngược 3 VWAP [---]" : "Ngược 3 VWAP [+++]";
      entryLight = {
        code: "BLOCK",
        label: `⛔ CẤM VÀO (${reasonTag})`,
        shortReason: reasonTag,
        actionHint: `Giá đang đi ngược hoàn toàn cả 3 khung VWAP (1p/5p/15p) — đứng ngoài tuyệt đối!`,
        cls: "bg-rose-500/20 text-rose-200 border-rose-400/60"
      };
    } else if (((vwap3Pat === "+++" || vwap3Pat === "-++") && !abovePoc) || ((vwap3Pat === "---" || vwap3Pat === "+--") && !belowPoc)) {
      const isLongSidePoc = (vwap3Pat === "+++" || vwap3Pat === "-++");
      const counterHtfPoc = isLongSidePoc
        ? (h1Trend === "BEAR" || h4Trend === "BEAR")
        : (h1Trend === "BULL" || (h4Trend === "BULL" && assetKey !== "ALTCOIN" && assetKey !== "MAJOR"));
      if (counterHtfPoc) {
        const tfHit = isLongSidePoc
          ? ((h1Trend === "BEAR" && h4Trend === "BEAR") ? "1H & 4H" : (h1Trend === "BEAR" ? "1H" : "4H"))
          : ((h1Trend === "BULL" && h4Trend === "BULL") ? "1H & 4H" : (h1Trend === "BULL" ? "1H" : "4H"));
        entryLight = {
          code: "BLOCK",
          label: isLongSidePoc ? `⛔ KHÓA MUA — NGƯỢC XU HƯỚNG ${tfHit} GIẢM` : `⛔ KHÓA SHORT — NGƯỢC XU HƯỚNG ${tfHit} TĂNG`,
          shortReason: `Ngược sóng lớn ${tfHit} (${isLongSidePoc ? "GIẢM" : "TĂNG"})`,
          actionHint: `🚫 ĐANG KHÓA ĐỒNG BỘ (Chip + HUD + Đồng Hồ + Nút)! Khung ${tfHit} đang ${isLongSidePoc ? "GIẢM" : "TĂNG"} — đứng ngoài bảo toàn vốn!`,
          cls: "bg-rose-500/25 text-rose-100 border-rose-400/75"
        };
      } else {
        const isAll3Aligned = (vwap3Pat === "+++" || vwap3Pat === "---");
        const sidePocTxt = isLongSidePoc ? (atPoc ? "Sát POC" : "<POC") : (atPoc ? "Sát POC" : ">POC");
        const reasonTag = `Trái POC 24h [${vwap3Pat} · ${sidePocTxt}]`;
        const actionTxt = isAll3Aligned
          ? `3 khung VWAP đang thuận nhưng giá chưa qua POC 24h (${fmtPrice(pocPrice)}) — chờ phá rõ POC để tăng tỷ lệ thắng!`
          : (isLongSidePoc
              ? `5p & 15p đã thuận TĂNG nhưng 1p vẫn đỏ và chưa vượt POC 24h (${fmtPrice(pocPrice)}) — chờ 1p vượt VWAP 1p + POC!`
              : `5p & 15p đã thuận GIẢM nhưng 1p vẫn xanh và chưa thủng POC 24h (${fmtPrice(pocPrice)}) — chờ 1p thủng VWAP 1p + POC!`);
        entryLight = {
          code: "WARN_POC",
          label: `⚠️ CHỜ VƯỢT POC 24h (${reasonTag})`,
          shortReason: reasonTag,
          actionHint: actionTxt,
          cls: "bg-amber-400/20 text-amber-200 border-amber-400/60"
        };
      }
    } else {
      const reasonTag = `Lệch khung / Chop [${vwap3Pat}]`;
      entryLight = {
        code: "BLOCK",
        label: `⛔ ĐỨNG NGOÀI (${reasonTag})`,
        shortReason: reasonTag,
        actionHint: `Chưa hội tụ đồng thời 3 khung VWAP (1p/5p/15p) và POC 24h (${fmtPrice(pocPrice)}) — đứng ngoài chờ phá vỡ rõ ràng.`,
        cls: "bg-rose-500/20 text-rose-200 border-rose-400/60"
      };
    }
    const vwap3tf = {
      vwap1m: vwap1mVal,
      vwap5m: vwap5mVal,
      vwap15m: vwap15Val,
      poc24h: pocPrice,
      vah24h: Number(vp24h.vah || pocPrice),
      val24h: Number(vp24h.val || pocPrice),
      above1m: aboveVwap1m,
      above5m: aboveVwap5m,
      above15m: aboveVwap15m,
      abovePoc,
      pat: vwap3Pat,
      dist1mPct: distVwap1mPct,
      dist5mPct: distVwap5mPct,
      dist15mPct: distVwap15mPct,
      distPocPct,
      entryLight
    };

    // [V4.1.5/V4.1.6 PRO]: ICT OTE (0.62 · 0.705 · 0.79) + FVG (M5/M15) + Smart Limit (100% nến đã đóng, khớp TP1 4 lớp tài sản)
    const ictSide = (shortScore > longScore || (shortScore === longScore && bearPower > bullPower)) ? "SHORT" : "LONG";
    const ict = computeIctOteFvg(k5mArr, k15m, price, ictSide, atr15, effTp1Pct);
    const bom248 = ictSide === "SHORT" ? bom248Short : bom248Long;

    const longPlan = {
      entry: price,
      sl: price * (1 - effSlPct / 100),
      scalp: price * (1 + profile.scalpPct / 100),
      be: price * (1 + profile.bePct / 100),
      tp1: price * (1 + effTp1Pct / 100),
      slPct: effSlPct,
      tp1Pct: effTp1Pct
    };
    const shortPlan = {
      entry: price,
      sl: price * (1 + effSlPct / 100),
      scalp: price * (1 - profile.scalpPct / 100),
      be: price * (1 - profile.bePct / 100),
      tp1: price * (1 - effTp1Pct / 100),
      slPct: effSlPct,
      tp1Pct: effTp1Pct
    };

    return {
      symbol: cleanTarget, displaySymbol: formatDisplayPair(cleanTarget), assetKey, profile, price, symChg15m,
      atr15, atrBombCap, isAtrBomb, isLowAtrChopLong, isLowAtrChopShort, dynSlPct, slAtrRatio, effSlPct, autoSlPct, effTp1Pct,
      rvol15, rvol1m, adx15, diPlus15, diMinus15, rsi15,
      vwap15: vwap15Cur.vwap, vwapZ: vwap15Cur.z, vwap3tf, ict, bom248, bom248Long, bom248Short,
      st15Dir, vp24h, flow, rsBtc,
      mtf: {
        m1: mtf1m,
        m5: mtf5m,
        m15: mtf15m,
        h1: { code: h1Trend, txt: h1Label.replace("1H: ", "").replace("1H ", ""), cls: h1Class },
        h4: { code: h4Trend, txt: h4Label.replace("4H: ", "").replace("4H ", ""), cls: h4Class }
      },
      conflict60sLong, conflict60sShort,
      activeVetos, vetoStructLong, vetoStructShort, vetoCvdLong, vetoCvdShort, vetoCompassLong, vetoCompassShort,
      belowAll3Vwap, aboveAll3Vwap,
      tradeMode,
      pdh, pdl, topBidWall, topAskWall, spreadPct, isTwinWick,
      takerBuyPct, takerSellPct, netDelta60s, obBidPct, obAskPct,
      bullAbsorption, bearAbsorption, absorptionLabel, absorptionPillClass,
      oiQuadrant, fundingPct, msToFunding, btc1m, btc3m, btc5m, btc15m, btcDumpDanger, btcPumpDanger, isTradfiAsset,
      h1Trend, h1Label, h1Class, h4Trend, h4Label, h4Class, w15,
      longChecks, shortChecks, longScore, shortScore, bullPower, bearPower,
      redTraps, longPlan, shortPlan, botRadar, botPos
    };
  }

  // [V4.0.2 PRO — BOM #205 P0-1]: Chỉ chặn Auto-Entry khi có Bẫy Đỏ mức `danger` nhắm vào ĐÚNG chiều vào lệnh (hoặc `BOTH`)!
  function hasBlockingTrapForSide(redTraps, side) {
    if (!Array.isArray(redTraps) || !redTraps.length) return false;
    const s = String(side || "BOTH").toUpperCase();
    return redTraps.some(t => t && t.severity === "danger" && (!t.side || t.side === "BOTH" || t.side === s));
  }

  function computeFullAnalysis() {
    if (state.isLoadingSymbol || state.loadedSymbol !== state.symbol) return null;
    const nowMs = Date.now();
    state.trades60s = state.trades60s.filter(t => nowMs - t.t <= 60000);
    const a = evaluateSixPointCore({
      symbol: state.symbol,
      k1m: state.klines1m,
      k5m: state.klines5m,
      k15m: state.klines15m,
      k1h: state.klines1h,
      k4h: state.klines4h,
      orderbook: state.orderbook,
      trades60s: state.trades60s,
      markPrice: state.markPrice,
      oiChange5mPct: state.oiChange5mPct,
      oiPrice5mPct: state.oiPrice5mPct,
      fundingRate: state.fundingRate,
      nextFundingTime: state.nextFundingTime
    });
    if (!a) return null;
    state.lastAnalysis = a;

    // [V4.0.2 PRO + BOM #267D P2 FIX]: Không ghi log & không báo chuông khi dính Khiên Veto cứng / 3-VWAP ngược / Bom Râu ATR / Sóng chết LOW_ATR_CHOP / Ngược BTC!
    if (!a.isTwinWick && !a.isAtrBomb) {
      if (a.longScore >= 5 && a.bullPower >= 62 && a.longScore > a.shortScore && !a.isLowAtrChopLong && !a.vetoStructLong && !a.vetoCvdLong && !a.belowAll3Vwap && !isCounterBtcFlashBlocked(a.symbol, "LONG")) {
        recordVerificationSignal(a.symbol, "LONG", { price: a.price, assetBadge: a.profile.shortBadge, score: a.longScore, powerPct: a.bullPower, plan: a.longPlan, profile: a.profile }, false);
      } else if (a.shortScore >= 5 && a.bearPower >= 62 && a.shortScore > a.longScore && !a.isLowAtrChopShort && !a.vetoStructShort && !a.vetoCvdShort && !a.aboveAll3Vwap && !isCounterBtcFlashBlocked(a.symbol, "SHORT")) {
        recordVerificationSignal(a.symbol, "SHORT", { price: a.price, assetBadge: a.profile.shortBadge, score: a.shortScore, powerPct: a.bearPower, plan: a.shortPlan, profile: a.profile }, false);
      }

      const needS = state.minScoreThreshold;
      const needP = state.minPowerThreshold;
      const allowLong = state.autoSideFilter === "BOTH" || state.autoSideFilter === "LONG";
      const allowShort = state.autoSideFilter === "BOTH" || state.autoSideFilter === "SHORT";
      if (allowLong && a.longScore >= needS && a.bullPower >= needP && a.shortScore <= 4 && !a.isLowAtrChopLong && !a.vetoStructLong && !a.vetoCvdLong && !a.belowAll3Vwap && !isCounterBtcFlashBlocked(a.symbol, "LONG")) {
        triggerAlertAndAutoEntry(a.symbol, "LONG", { price: a.price, assetBadge: a.profile.shortBadge, score: a.longScore, powerPct: a.bullPower, plan: a.longPlan, autoSlPct: a.autoSlPct, profile: a.profile, analysis: a, hasRedTrap: hasBlockingTrapForSide(a.redTraps, "LONG") });
      } else if (allowShort && a.shortScore >= needS && a.bearPower >= needP && a.longScore <= 4 && !a.isLowAtrChopShort && !a.vetoStructShort && !a.vetoCvdShort && !a.aboveAll3Vwap && !isCounterBtcFlashBlocked(a.symbol, "SHORT")) {
        triggerAlertAndAutoEntry(a.symbol, "SHORT", { price: a.price, assetBadge: a.profile.shortBadge, score: a.shortScore, powerPct: a.bearPower, plan: a.shortPlan, autoSlPct: a.autoSlPct, profile: a.profile, analysis: a, hasRedTrap: hasBlockingTrapForSide(a.redTraps, "SHORT") });
      }
    }
    return a;
  }

  // [V4.1.19 PRO]: Khóa phân tách localStorage theo từng Gmail UID (tránh lẫn cài đặt/nhật ký giữa các tài khoản trên cùng trình duyệt)
  function uidScopedKey(baseKey) {
    return state.userUid ? `${baseKey}_${state.userUid}` : baseKey;
  }

  function readUidScopedJson(baseKey, legacyFallbacks = []) {
    try {
      const scoped = localStorage.getItem(uidScopedKey(baseKey));
      if (scoped !== null) return JSON.parse(scoped);
      for (const fk of legacyFallbacks) {
        const raw = localStorage.getItem(fk);
        if (raw !== null) return JSON.parse(raw);
      }
    } catch (_) {}
    return null;
  }

  function getSharedFapiBackoffUntil() {
    return Math.max(Number(state.fapiBackoffUntil || 0), Number(window._tmFapiBackoffUntil || 0));
  }

  function markFapiRateLimit(status) {
    if (status === 418 || status === 429) {
      const until = Date.now() + 120000;
      state.fapiBackoffUntil = Math.max(Number(state.fapiBackoffUntil || 0), until);
      window._tmFapiBackoffUntil = Math.max(Number(window._tmFapiBackoffUntil || 0), until);
      state.lastAutoAckText = "⏸️ Tạm giãn quét Web 120s bảo vệ IP Binance PC2 (HTTP " + status + ")";
      updateAutoStatusPill();
    }
  }

  // ====== LƯU TRỮ BỀN VỮNG MÃ GHIM & NHẬT KÝ KIỂM CHỨNG 6/6 ======
  function loadPersistedUserPrefs() {
    try {
      const savedPins = readUidScopedJson("tm_sp_pinned_symbols_v2", ["tm_sp_pinned_symbols_v2"]);
      if (Array.isArray(savedPins) && savedPins.length) {
        state.pinnedSymbols = savedPins.map(normalizePair).filter(Boolean).slice(0, 10);
      } else {
        state.pinnedSymbols = ["BTCUSDT", "ETHUSDT"];
      }
    } catch (_) {
      state.pinnedSymbols = ["BTCUSDT", "ETHUSDT"];
    }
    try {
      const savedLog = readUidScopedJson("tm_sp_verify_log_v2", state.userUid ? [] : ["tm_sp_verify_log_v2"]) || [];
      // Tự lọc bỏ bản ghi lỗi giá chéo bất thường (> 45% nhảy trong 1 lần) nếu có từ bản cũ
      if (Array.isArray(savedLog)) {
        state.verificationLog = savedLog
          .filter(r => r && Math.abs(Number(r.pnlPct || 0)) < 45 && Number(r.entryPrice) > 0)
          .slice(0, 60);
      }
    } catch (_) {
      state.verificationLog = [];
    }
    try {
      const savedV5 = readUidScopedJson("tm_sp_threshold_cfg_v5", ["tm_sp_threshold_cfg_v5"]);
      if (savedV5 && typeof savedV5 === "object") {
        const ms = Number(savedV5.minScore);
        if ([5, 6, 7, 8].includes(ms)) state.minScoreThreshold = ms;
        else if (ms === 4) state.minScoreThreshold = 5;
        if ([60, 65, 70, 75, 80].includes(Number(savedV5.minPower))) state.minPowerThreshold = Number(savedV5.minPower);
        if (["BOTH", "LONG", "SHORT"].includes(String(savedV5.autoSide || ""))) state.autoSideFilter = String(savedV5.autoSide);
      } else {
        state.minScoreThreshold = 6;
        state.minPowerThreshold = 75;
        // [V4.1.18b PRO]: Lần đầu lên bản mới -> tự áp mặc định chuẩn kiểm chứng (6–7/8 · ≥75% Lực), giữ nguyên chiều autoSide nếu đã chọn trước đó.
        const savedOld = readUidScopedJson("tm_sp_threshold_cfg_v4", ["tm_sp_threshold_cfg_v4", "tm_sp_threshold_cfg_v2"]);
        if (savedOld && ["BOTH", "LONG", "SHORT"].includes(String(savedOld.autoSide || ""))) {
          state.autoSideFilter = String(savedOld.autoSide);
        }
      }
    } catch (_) {}
    try {
      const savedQ = readUidScopedJson("tm_sp_quick_order_v1", ["tm_sp_quick_order_v1"]);
      if (savedQ && typeof savedQ === "object") {
        if (Number(savedQ.lev) >= 1 && Number(savedQ.lev) <= 20) state.quickLeverage = Number(savedQ.lev);
        if (Number(savedQ.marginPct) >= 1 && Number(savedQ.marginPct) <= 25) state.quickMarginPct = Number(savedQ.marginPct);
      }
    } catch (_) {}
    try {
      const savedL = JSON.parse(localStorage.getItem("tm_sp_layout_v1") || "null");
      if (savedL && typeof savedL === "object") {
        state.layoutPrefs = {
          leftPct: Math.max(45, Math.min(80, Number(savedL.leftPct) || 67)),
          mainH: Math.max(180, Math.min(680, Number(savedL.mainH) || 335)),
          cvdH: Math.max(90, Math.min(360, Number(savedL.cvdH) || 125))
        };
      }
    } catch (_) {}
    try {
      const savedComma = localStorage.getItem("tm_sp_copy_comma_v1");
      if (savedComma === "0" || savedComma === "false") state.copyDecimalComma = false;
      else if (savedComma === "1" || savedComma === "true") state.copyDecimalComma = true;
    } catch (_) {}
    try {
      const savedDl = localStorage.getItem("tm_sp_daily_levels_v1");
      if (savedDl === "1" || savedDl === "true") state.showDailyLevels = true;
    } catch (_) {}
    try {
      const savedOte = localStorage.getItem("tm_sp_ote_fvg_v1");
      if (savedOte === "1" || savedOte === "true") state.showOteFvg = true;
    } catch (_) {}
  }

  // [V4.1.5/V4.1.6 PRO]: Tính ICT OTE (0.50 / 0.62 / 0.705 / 0.79) + FVG chưa lấp (M5 ưu tiên, fallback M15) + Smart Limit (CE FVG -> OTE 0.62)
  // Dùng thuần nến ĐÃ ĐÓNG (slice 0..-1) để chống nhấp nháy repaint từng giây; hỗ trợ TP1 theo đúng 4 lớp tài sản.
  function computeIctOteFvg(k5m, k15m, price, side, atr15Pct, tp1Pct) {
    const px = Number(price || 0);
    const s = String(side || "LONG").toUpperCase();
    const atrFrac = Math.max(0.003, Number(atr15Pct || 1.2) / 100);
    const oppTp1Cap = Math.max(0.005, (Number(tp1Pct || 1.35) / 100) * 0.90);
    const empty = {
      side: s, hasDr: false, fibPos: 0.5, ote50: 0, ote62: 0, ote705: 0, ote79: 0, slSwing: 0, tpSwing: 0,
      fvgEdge: 0, fvgCe: 0, fvgFar: 0, fvgTf: "", hasFvg: false, hasOppFvg: false,
      smartLimit: 0, smartLabel: "", smartDistPct: 0, isFarLimit: false, zoneCode: "NONE", zoneLabel: "", zoneCls: ""
    };
    if (!(px > 0)) return empty;

    const findDR = (bars, lb) => {
      if (!Array.isArray(bars) || bars.length < 10) return null;
      const closed = bars.slice(0, -1); // chỉ lấy nến đã đóng
      if (closed.length < 8) return null;
      const slice = closed.slice(-lb);
      let hSw = -Infinity, lSw = Infinity, hiIdx = 0, loIdx = 0;
      for (let i = 0; i < slice.length; i++) {
        if (slice[i].high > hSw) { hSw = slice[i].high; hiIdx = i; }
        if (slice[i].low < lSw) { lSw = slice[i].low; loIdx = i; }
      }
      if (s === "SHORT") {
        let lowAfter = Infinity;
        for (let i = hiIdx; i < slice.length; i++) {
          if (slice[i].low < lowAfter) lowAfter = slice[i].low;
        }
        lSw = (hiIdx < slice.length - 1 && Number.isFinite(lowAfter)) ? lowAfter : lSw;
      } else {
        let hiAfter = -Infinity;
        for (let i = loIdx; i < slice.length; i++) {
          if (slice[i].high > hiAfter) hiAfter = slice[i].high;
        }
        hSw = (loIdx < slice.length - 1 && Number.isFinite(hiAfter)) ? hiAfter : hSw;
      }
      const rng = hSw - lSw;
      if (!(rng > 0) || (rng / px) < Math.max(0.004, 0.70 * atrFrac)) return null;
      return { hSw, lSw, rng };
    };

    const dr = findDR(k15m, 16) || findDR(k5m, 24);
    let hasDr = false, fibPos = 0.5, ote50 = 0, ote62 = 0, ote705 = 0, ote79 = 0, slSwing = 0, tpSwing = 0;
    if (dr) {
      hasDr = true;
      const { hSw, lSw, rng } = dr;
      if (s === "SHORT") {
        fibPos = (px - lSw) / rng;
        ote50 = lSw + 0.50 * rng;
        ote62 = lSw + 0.62 * rng;
        ote705 = lSw + 0.705 * rng;
        ote79 = lSw + 0.79 * rng;
        slSwing = hSw * 1.001;
        tpSwing = lSw;
      } else {
        fibPos = (hSw - px) / rng;
        ote50 = hSw - 0.50 * rng;
        ote62 = hSw - 0.62 * rng;
        ote705 = hSw - 0.705 * rng;
        ote79 = hSw - 0.79 * rng;
        slSwing = lSw * 0.999;
        tpSwing = hSw;
      }
    }

    const scanFvg = (bars, lb, tfLabel) => {
      if (!Array.isArray(bars) || bars.length < 6) return { aligned: null, hasOpp: false };
      const closed = bars.slice(0, -1);
      const start = Math.max(2, closed.length - lb);
      const alignedList = [];
      let hasOpp = false;
      for (let k = start; k < closed.length; k++) {
        const b0 = closed[k - 2], b2 = closed[k];
        // Bearish FVG: low[k-2] > high[k]
        if (b0.low > b2.high && ((b0.low - b2.high) / Math.max(b2.close, 1e-12)) >= 0.0005) {
          let mitigated = false;
          for (let m = k + 1; m < closed.length; m++) {
            if (closed[m].close > b0.low) { mitigated = true; break; }
          }
          if (!mitigated) {
            const lo = b2.high, hi = b0.low, ce = 0.5 * (lo + hi);
            if (s === "SHORT" && lo >= px * 0.997) {
              alignedList.push({ edge: lo, ce, far: hi, tf: tfLabel, dist: Math.abs(lo - px) });
            } else if (s === "LONG" && lo > px * 1.001) {
              const d = (lo - px) / px;
              if (d >= 0.001 && d <= oppTp1Cap) hasOpp = true;
            }
          }
        }
        // Bullish FVG: high[k-2] < low[k]
        if (b0.high < b2.low && ((b2.low - b0.high) / Math.max(b2.close, 1e-12)) >= 0.0005) {
          let mitigated = false;
          for (let m = k + 1; m < closed.length; m++) {
            if (closed[m].close < b0.high) { mitigated = true; break; }
          }
          if (!mitigated) {
            const lo = b0.high, hi = b2.low, ce = 0.5 * (lo + hi);
            if (s === "LONG" && hi <= px * 1.003) {
              alignedList.push({ edge: hi, ce, far: lo, tf: tfLabel, dist: Math.abs(hi - px) });
            } else if (s === "SHORT" && hi < px * 0.999) {
              const d = (px - hi) / px;
              if (d >= 0.001 && d <= oppTp1Cap) hasOpp = true;
            }
          }
        }
      }
      alignedList.sort((a, b) => a.dist - b.dist);
      return { aligned: alignedList[0] || null, hasOpp };
    };

    const f5 = scanFvg(k5m, 18, "5p");
    const f15 = scanFvg(k15m, 12, "15p");
    const bestFvg = f5.aligned || f15.aligned || null;
    const hasOppFvg = Boolean(f5.hasOpp || f15.hasOpp);

    // Smart Limit chuẩn thực nghiệm (#7 trên Web: Fill 49%, WR 65.3%, PF 1.13, +20.97%): ưu tiên CE FVG nếu trong <= 2.2 ATR, fallback OTE 0.62
    let smartLimit = 0, smartLabel = "";
    if (bestFvg && (Math.abs(bestFvg.ce - px) / px) <= Math.max(0.025, 2.2 * atrFrac)) {
      smartLimit = bestFvg.ce;
      smartLabel = `★ Tâm FVG ${bestFvg.tf} (CE)`;
    } else if (hasDr && ote62 > 0) {
      smartLimit = ote62;
      smartLabel = "★ Smart OTE 0.62";
    } else if (bestFvg) {
      smartLimit = bestFvg.ce;
      smartLabel = `★ Tâm FVG ${bestFvg.tf} (CE)`;
    }

    let zoneCode = "NONE", zoneLabel = "", zoneCls = "bg-white/5 text-gray-300 border-white/15";
    if (hasDr) {
      const fpTxt = Math.max(0, Math.min(1.5, fibPos)).toFixed(2);
      if (fibPos >= 0.62 && fibPos <= 0.79) {
        zoneCode = "SWEET_OTE";
        zoneLabel = `🔥 VÙNG VÀNG OTE (${fpTxt})`;
        zoneCls = "bg-emerald-500/20 text-emerald-200 border-emerald-400/60";
      } else if (fibPos >= 0.50 && fibPos < 0.62) {
        zoneCode = "DISCOUNT_50";
        zoneLabel = `🟢 CHIẾT KHẤU ≥0.50 (${fpTxt})`;
        zoneCls = "bg-teal-500/20 text-teal-200 border-teal-400/50";
      } else if (fibPos >= 0.20 && fibPos < 0.50) {
        zoneCode = "MID_CHASE";
        zoneLabel = `⚠️ LƯNG CHỪNG (${fpTxt}) · Chờ Limit`;
        zoneCls = "bg-amber-400/20 text-amber-200 border-amber-400/50";
      } else if (fibPos < 0.20) {
        zoneCode = "CHASING_LOW";
        zoneLabel = `⚡ CĂNG SÓNG (${fpTxt}) · Ưu tiên hồi Limit`;
        zoneCls = "bg-fuchsia-500/15 text-fuchsia-200 border-fuchsia-400/45";
      } else {
        zoneCode = "DEEP_SL";
        zoneLabel = `🛡️ SÁT ĐỈNH/ĐÁY SL (${fpTxt})`;
        zoneCls = "bg-rose-500/15 text-rose-200 border-rose-400/45";
      }
    }

    const smartDistPct = (smartLimit > 0 && px > 0) ? (Math.abs(smartLimit - px) / px * 100) : 0;
    const isFarLimit = smartDistPct > 1.20;
    return {
      side: s, hasDr, fibPos, ote50, ote62, ote705, ote79, slSwing, tpSwing,
      fvgEdge: bestFvg ? bestFvg.edge : 0,
      fvgCe: bestFvg ? bestFvg.ce : 0,
      fvgFar: bestFvg ? bestFvg.far : 0,
      fvgTf: bestFvg ? bestFvg.tf : "",
      hasFvg: Boolean(bestFvg),
      hasOppFvg,
      smartLimit,
      smartLabel,
      smartDistPct,
      isFarLimit,
      zoneCode,
      zoneLabel,
      zoneCls
    };
  }

  // [V4.1.2 PRO]: Định dạng giá Copy cho Binance Tiếng Việt (dấu phẩy 0,01759) hoặc Quốc tế (dấu chấm 0.01759)
  function fmtCopyPrice(rawPriceStr) {
    const s = String(rawPriceStr ?? "").trim();
    if (!s || s === "--") return s;
    return state.copyDecimalComma ? s.replace(/\./g, ",") : s.replace(/,/g, ".");
  }

  // [V4.1.2 PRO]: Kiểm tra & phát chuông cảnh báo chạm mốc giá (VWAP 1p/5p/15p · POC 24h · PDH/PDL/Mở ngày)
  function checkPriceAlerts(symbol, currentPrice) {
    const px = Number(currentPrice || 0);
    if (!symbol || !Number.isFinite(px) || px <= 0 || !state.priceAlerts || !state.priceAlerts.size) return;
    const clean = normalizePair(symbol);
    let triggeredAny = false;
    for (const [k, al] of Array.from(state.priceAlerts.entries())) {
      if (!al || al.symbol !== clean) continue;
      const hit = (al.sideNeeded === "BELOW" && px <= al.targetPrice) || (al.sideNeeded === "ABOVE" && px >= al.targetPrice);
      if (hit) {
        state.priceAlerts.delete(k);
        triggeredAny = true;
        const dispPx = fmtCopyPrice(fmtPrice(al.targetPrice));
        const pairTxt = formatDisplayPair(clean);
        const dirHint = al.sideNeeded === "BELOW" ? "LONG" : "SHORT";
        try { if (state.soundEnabled) playSignalAlertSound(dirHint); } catch (_) {}
        showPinToast(`🔔 CHẠM MỐC ${al.label} (${dispPx}) — ${pairTxt}! Kiểm tra nến 1p & CVD ngay!`);
        state.latestAlertBanner = {
          pair: clean,
          side: dirHint,
          score: 0,
          powerPct: 0,
          price: px,
          ts: Date.now(),
          isPriceAlert: true,
          alertLabel: al.label,
          alertPriceDisp: dispPx
        };
        renderAlertBanner();
      }
    }
    if (triggeredAny) {
      state.lastAlertLineKey = "";
    }
  }

  function saveThresholdPrefs() {
    try {
      localStorage.setItem(uidScopedKey("tm_sp_threshold_cfg_v5"), JSON.stringify({
        minScore: state.minScoreThreshold,
        minPower: state.minPowerThreshold,
        autoSide: state.autoSideFilter
      }));
    } catch (_) {}
  }

  function updateAutoStatusPill() {
    const pill = document.getElementById("spAutoEntryStatusPill");
    if (!pill) return;
    const nat = state.pc2NativeAuto || {};
    if (nat.enabled) {
      const nSide = nat.side_filter === "LONG" ? "Chỉ MUA" : (nat.side_filter === "SHORT" ? "Chỉ BÁN" : "Cả 2 chiều");
      const nMin = Number(nat.min_score || 6);
      const nPw = Number(nat.min_power || 75);
      const nRange = (nat.skip_exhaustion_8 !== false && nMin <= 7)
        ? (nMin === 7 ? "7/8 (bỏ 8/8)" : `${nMin}–7/8 (bỏ 8/8)`)
        : `${nMin}/8`;
      const nStat = nat.last_status ? ` · ${nat.last_status}` : "";
      const jMap = { off: "TẮT", shadow: "Shadow 0$", v31_live: "V3.1 LIVE", s51_live: "V3.1 LIVE", s67_live: "V3.1 LIVE" };
      const j5Map = { off: "TẮT", shadow: "Shadow", live: "LIVE" };
      // [BOM #267Q P1-9 FIX]: Tôn trọng công tắc tổng ts_jepa.enabled === false (khớp 1-1 Dashboard Local)
      const jEnabled = state.pc2TsJepa?.enabled !== false;
      const jModeRaw = state.pc2TsJepa ? (jEnabled ? String(state.pc2TsJepa?.signal_pro_mode || "").toLowerCase() : "off") : "";
      const j5ModeRaw = state.pc2TsJepa ? (jEnabled ? String(state.pc2TsJepa?.layer6_j5_mode || "").toLowerCase() : "off") : "";
      const m07ModeRaw = state.pc2TsJepa ? (jEnabled ? String(state.pc2TsJepa?.layer6b_m07_mode || "").toLowerCase() : "off") : "";
      const j5Part = j5ModeRaw ? ` · J5: ${j5Map[j5ModeRaw] || j5ModeRaw}` : "";
      const m07Part = m07ModeRaw ? ` · M07: ${j5Map[m07ModeRaw] || m07ModeRaw}` : "";
      const p3 = state.pc2TsJepa?.post_bom248_3tier || state.pc2Audit?.jepa_3tier_shadow || null;
      const p3Part = (jModeRaw === "shadow" && p3)
        ? ` [3-Tầng B248-RED ${Number(p3.post_bom248_red_decided || 0)}/${Number(p3.target_samples || 15)}]`
        : "";
      const jPart = jModeRaw ? ` · 🧠 JEPA: ${jMap[jModeRaw] || jModeRaw}${p3Part}${j5Part}${m07Part}` : "";
      const _lsObj = state.liquidityShield || null;
      const _lsMode = String(_lsObj?.mode || "smart").toLowerCase();
      const _lsPlus = Math.max(0, Math.round(Number(_lsObj?.pct || 100) - 100));
      const lsLockTag = (_lsObj && _lsObj.locked && _lsMode !== "off")
        ? (_lsMode === "strict"
          ? " · 🔒 Khóa Cứng Cuối Tuần"
          : (_lsObj.ready
            ? ` · 🟠 Tạm Khóa Cuối Tuần (Chợ vắng: ${Math.round(Number(_lsObj.pct || 0))}% TB 7 ngày)`
            : " · 🟠 Tạm Khóa Cuối Tuần"))
        : ((_lsObj && _lsObj.breakout_unlocked) ? ` · 🚀 Cuối Tuần Tự Mở (+${_lsPlus}% ngày thường)` : "");
      pill.textContent = `🟢 PC2 ĐANG TỰ TREO 24/7 [RISK PARITY ĐỒNG BỘ TOOL + CPPI K20] (Đóng Web thoải mái · ${nSide} · ${nRange} & ≥${nPw}%${jPart}${lsLockTag})${nStat}`;
      pill.className = "text-[10.5px] font-black text-emerald-300";
      return;
    }
    const sideTxt = state.autoSideFilter === "LONG" ? "Chỉ MUA" : (state.autoSideFilter === "SHORT" ? "Chỉ BÁN" : "Cả 2 chiều");
    const scoreRangeTxt = state.minScoreThreshold <= 7
      ? (state.minScoreThreshold === 7 ? "7/8 (bỏ 8/8)" : `${state.minScoreThreshold}–7/8 (bỏ 8/8)`)
      : "8/8";
    const _lsObjW = state.liquidityShield || null;
    const _lsModeW = String(_lsObjW?.mode || "smart").toLowerCase();
    const _lsPlusW = Math.max(0, Math.round(Number(_lsObjW?.pct || 100) - 100));
    const lsLockTagW = (_lsObjW && _lsObjW.locked && _lsModeW !== "off")
      ? (_lsModeW === "strict"
        ? " · 🔒 Khóa Cứng Cuối Tuần"
        : (_lsObjW.ready
          ? ` · 🟠 Tạm Khóa Cuối Tuần (Chợ vắng: ${Math.round(Number(_lsObjW.pct || 0))}% TB 7 ngày)`
          : " · 🟠 Tạm Khóa Cuối Tuần"))
      : ((_lsObjW && _lsObjW.breakout_unlocked) ? ` · 🚀 Cuối Tuần Tự Mở (+${_lsPlusW}% ngày thường)` : "");
    if (state.autoEnterEnabled) {
      const scanCount = getAllScanPairs().length;
      const ackPart = state.lastAutoAckText ? ` · ${state.lastAutoAckText}` : "";
      pill.textContent = `🤖 TỰ VÀO PC2 [CHUẨN OOS + TAM TẦNG V4.1] (${sideTxt} · ${scoreRangeTxt} & ≥${state.minPowerThreshold}% · ${scanCount} mã${lsLockTagW})${ackPart}`;
      pill.className = "text-[10.5px] font-black text-amber-300";
    } else {
      pill.textContent = `V4.2 PRO (Native PC2 24/7 + OOS + Tam Tầng V4.1): Đang TẮT Auto (${sideTxt} · ${scoreRangeTxt} & ≥${state.minPowerThreshold}%${lsLockTagW})`;
      pill.className = "text-[10.5px] font-bold text-gray-400";
    }
  }

  function savePinnedSymbols() {
    try { localStorage.setItem(uidScopedKey("tm_sp_pinned_symbols_v2"), JSON.stringify(state.pinnedSymbols)); } catch (_) {}
  }

  function saveVerificationLog() {
    try { localStorage.setItem(uidScopedKey("tm_sp_verify_log_v2"), JSON.stringify(state.verificationLog.slice(0, 50))); } catch (_) {}
  }

  function showPinToast(msg) {
    const el = document.getElementById("spPinToast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add("hidden"), 3200);
  }

  function recordVerificationSignal(pair, side, meta, isManual = false) {
    if (!meta || !meta.price) return;
    const now = Date.now();
    // Chống ghi lặp cùng 1 cặp + cùng chiều trong 5 phút (trừ khi bấm ghi thủ công)
    if (!isManual) {
      const dup = state.verificationLog.find(r => r.symbol === pair && r.side === side && (now - r.ts) < 300000);
      if (dup) return;
    }
    const d = new Date(now);
    const timeStr = d.toLocaleTimeString("vi-VN", { hour12: false }) + " " + String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0");
    const entry = {
      id: `${pair}_${side}_${now}`,
      ts: now,
      timeStr,
      symbol: pair,
      displaySymbol: formatDisplayPair(pair),
      assetBadge: meta.assetBadge || "ALTCOIN",
      source: "Trình duyệt",
      side,
      score: meta.score || 5,
      scoreScale: 8,
      score_scale: 8,
      powerPct: Math.round(meta.powerPct || 65),
      isManual,
      entryPrice: meta.price,
      lastPrice: meta.price,
      slPct: meta.profile?.slPct || 2.0,
      scalpPct: meta.profile?.scalpPct || 0.6,
      bePct: meta.profile?.bePct || 0.85,
      tp1Pct: meta.profile?.tp1Pct || 2.0,
      pnlPct: 0,
      mfePct: 0,
      maePct: 0,
      outcome: "TRACKING" // TRACKING | SCALP | BE | TP1 | SL
    };
    state.verificationLog.unshift(entry);
    if (state.verificationLog.length > 50) state.verificationLog.pop();
    saveVerificationLog();
    renderVerificationLog();
  }

  function updateVerificationOutcomesForSymbol(pair, livePrice) {
    if (!livePrice || !state.verificationLog.length) return;
    let dirty = false;
    const nowMs = Date.now();
    for (const row of state.verificationLog) {
      if (row.symbol !== pair) continue;
      if (row.finalized || row.outcome === "TP1" || row.outcome === "SL" || row.outcome === "EXPIRED") continue;
      if (row.ts && (nowMs - Number(row.ts)) > 60 * 60 * 1000) {
        // [BOM #267I P2-2 FIX]: Đồng bộ 1-1 với core/signal_pro_logger.py — quá 60 phút luôn khóa finalized=true cho cả TRACKING/SCALP/BE!
        if (row.outcome === "TRACKING") {
          row.outcome = "EXPIRED";
        }
        row.finalized = true;
        dirty = true;
        continue;
      }
      const movePct = row.side === "LONG"
        ? ((livePrice - row.entryPrice) / row.entryPrice) * 100
        : ((row.entryPrice - livePrice) / row.entryPrice) * 100;
      row.lastPrice = livePrice;
      row.pnlPct = movePct;
      if (movePct > row.mfePct) row.mfePct = movePct;
      if (movePct < row.maePct) row.maePct = movePct;
      // [BOM #267H P2-WEB-4 FIX]: Đồng bộ 1-1 với core/signal_pro_logger.py (BOM #215 P0-3) — đã chạm BE thì khóa cứng BE khi giá giật về sàn BE (+0.22% / ETF3x +0.40%)!
      if (row.outcome === "BE") {
        const beLockPct = (String(row.assetBadge || "").toUpperCase().includes("ETF") || Number(row.bePct || 0) >= 1.8) ? 0.40 : 0.22;
        if (movePct <= beLockPct) {
          row.outcome = "BE";
          row.finalized = true;
        } else if (row.mfePct >= row.tp1Pct) {
          row.outcome = "TP1";
          row.finalized = true;
        }
      } else if (row.mfePct >= row.tp1Pct) {
        row.outcome = "TP1";
        row.finalized = true;
      } else if (row.maePct <= -row.slPct) {
        row.outcome = "SL";
        row.finalized = true;
      } else if (row.mfePct >= row.bePct) {
        row.outcome = "BE";
      } else if (row.mfePct >= row.scalpPct) {
        row.outcome = "SCALP";
      }
      dirty = true;
    }
    if (dirty) {
      saveVerificationLog();
      renderVerificationLog();
    }
  }

  function playWarningAlertSound() {
    if (!state.soundEnabled) return;
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      [[660, 0.00, 0.11], [520, 0.14, 0.14]].forEach(([freq, offset, dur]) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + offset);
        gain.gain.setValueAtTime(0.001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.14, now + offset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + dur + 0.02);
      });
    } catch (_) {}
  }

  function renderVerificationLog() {
    const tbody = document.getElementById("spVerificationLogBody");
    const badge = document.getElementById("spLogSummaryBadge");
    const matrixEl = document.getElementById("spProbMatrixGrid");
    const compassEl = document.getElementById("spCompassBanner");
    if (!tbody) return;

    const winKey = state.auditWindow || "2h";
    const winSecMap = { "2h": 2 * 3600, "4h": 4 * 3600, "6h": 6 * 3600, "24h": 24 * 3600, "ALL": 0 };
    const winLabelMap = { "2h": "2 Giờ qua", "4h": "4 Giờ qua", "6h": "6 Giờ qua", "24h": "24 Giờ qua", "ALL": "Toàn bộ phiên" };
    const winSec = winSecMap[winKey] || 0;
    const nowMs = Date.now();

    // 1. Gộp danh sách tín hiệu từ PC2 24/7 + Trình duyệt (ưu tiên PC2 24/7 vì chạy liên tục)
    const pc2Recent = (state.pc2Audit && Array.isArray(state.pc2Audit.recent))
      ? state.pc2Audit.recent.map(r => ({
          id: r.id,
          ts: Number(r.ts || 0) * 1000,
          timeStr: r.time_str || "--",
          symbol: normalizePair(r.symbol),
          displaySymbol: formatDisplayPair(r.symbol),
          assetBadge: r.asset_badge || "ALTCOIN",
          source: "PC2 24/7",
          side: r.side || "LONG",
          score: Number(r.score || 4),
          scoreScale: Number(r.score_scale || (Number(r.score || 0) > 6 ? 8 : 6)),
          powerPct: Number(r.power_pct || 60),
          entryPrice: Number(r.entry_price || 0),
          lastPrice: Number(r.last_price || r.entry_price || 0),
          pnlPct: Number(r.pnl_pct || 0),
          mfePct: Number(r.mfe_pct || 0),
          maePct: Number(r.mae_pct || 0),
          outcome: r.outcome || "TRACKING",
          jepaReady: Boolean(r.jepa_ready),
          jepaZone: String(r.jepa_zone || ""),
          jepaTier: String(r.jepa_tier || ""),
          jepaCohTrap: Boolean(r.jepa_coh_trap || (Number(r.jepa_coh || 0) >= 0.30)),
          jepaAssetClass: String(r.asset_class || ""),
          jepaAl1h: Number(r.jepa_al_v2 || 0),
          jepaAl2h: (r.jepa_al8_v2 !== undefined && r.jepa_al8_v2 !== null) ? Number(r.jepa_al8_v2) : null,
          jepaCoh: Number(r.jepa_coh || 0),
          jepaZSurp: Number(r.jepa_z_surp || 0),
          jepaOod: Number(r.jepa_ood || 0),
          jepaReason: String(r.jepa_reason || ""),
          isManual: false
        }))
      : [];

    const webRecent = (state.verificationLog || []).map(r => ({ ...r, source: r.source || "Trình duyệt", powerPct: Number(r.powerPct || 65) }));
    const combinedAll = [...pc2Recent, ...webRecent].sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const combinedWin = winSec > 0
      ? combinedAll.filter(r => r.ts > 0 && (nowMs - r.ts) <= winSec * 1000)
      : combinedAll;

    // [V3.0 PRO]: Ưu tiên dùng windows[winKey] tính trực tiếp trên toàn bộ 500 mẫu PC2; tự fallback sang lọc client nếu PC2 chưa restart
    const pc2WinStats = (state.pc2Audit && state.pc2Audit.windows && state.pc2Audit.windows[winKey])
      ? state.pc2Audit.windows[winKey]
      : null;

    // Tính La Bàn Phe Thắng cho cửa sổ đang chọn (và theo dõi đổi chiều trên cửa sổ 2h!)
    const hasV4Client = combinedAll.some(r => Number(r.scoreScale || r.score_scale || 0) >= 8);
    const evalWinClient = hasV4Client
      ? combinedWin.filter(r => Number(r.scoreScale || r.score_scale || 0) >= 8)
      : combinedWin;
    let compassStats = pc2WinStats;
    if (!compassStats) {
      // [BOM #203 P1-6 + BOM #205 P0-5]: Chỉ đếm BE/TP1/SL (không phồng ảo SCALP) và cô lập V4.0 (8 trụ)!
      const decRows = evalWinClient.filter(r => ["BE", "TP1", "SL"].includes(r.outcome));
      const lRows = decRows.filter(r => r.side === "LONG");
      const sRows = decRows.filter(r => r.side === "SHORT");
      const lWins = lRows.filter(r => r.outcome === "BE" || r.outcome === "TP1").length;
      const sWins = sRows.filter(r => r.outcome === "BE" || r.outcome === "TP1").length;
      const lWr = lRows.length ? Math.round((lWins / lRows.length) * 1000) / 10 : 0;
      const sWr = sRows.length ? Math.round((sWins / sRows.length) * 1000) / 10 : 0;
      const gap = Math.round((lWr - sWr) * 10) / 10;
      const dom = (decRows.length < 15 || lRows.length < 4 || sRows.length < 4)
        ? "INSUFFICIENT"
        : (gap >= 12 ? "LONG" : (gap <= -12 ? "SHORT" : "NEUTRAL"));
      compassStats = {
        total: evalWinClient.length, decided: decRows.length,
        wins: lWins + sWins, sl: decRows.length - (lWins + sWins),
        win_rate: decRows.length ? Math.round(((lWins + sWins) / decRows.length) * 1000) / 10 : 0,
        long_n: lRows.length, long_wr: lWr, short_n: sRows.length, short_wr: sWr,
        gap_pct: gap, dominant_side: dom
      };
    }

    // Theo dõi đảo pha của cửa sổ 2h để báo hiệu ứng ngay trên dải đầu chart!
    const w2Live = (state.pc2Audit && state.pc2Audit.windows && state.pc2Audit.windows["2h"]) || (winKey === "2h" ? compassStats : null);
    if (w2Live && w2Live.dominant_side && w2Live.dominant_side !== "INSUFFICIENT") {
      if (state.lastCompass2hSide && state.lastCompass2hSide !== w2Live.dominant_side) {
        state.compassFlipNotice = {
          ts: Date.now(),
          from: state.lastCompass2hSide,
          to: w2Live.dominant_side,
          long_wr: w2Live.long_wr,
          short_wr: w2Live.short_wr,
          gap_pct: w2Live.gap_pct
        };
      }
      state.lastCompass2hSide = w2Live.dominant_side;
    }

    if (compassEl) {
      const c = compassStats;
      const _rawGap267s = Number(c.gap_pct);
      const gapPct = Number.isFinite(_rawGap267s) ? _rawGap267s : 0;
      const lbl = winLabelMap[winKey] || winKey;
      let pillHtml = "";
      let boxCls = "px-3 py-2 rounded-xl border text-[11px] flex flex-wrap items-center justify-between gap-2 ";
      if (c.dominant_side === "LONG") {
        boxCls += "bg-emerald-500/[0.09] border-emerald-400/45 text-emerald-200";
        pillHtml = `<span class="px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 font-black">🟢 PHE MUA ĐANG ÁP ĐẢO (+${Math.abs(gapPct).toFixed(1)}% Edge · Ưu tiên LONG)</span>`;
      } else if (c.dominant_side === "SHORT") {
        boxCls += "bg-rose-500/[0.09] border-rose-400/45 text-rose-200";
        pillHtml = `<span class="px-2 py-0.5 rounded-full bg-rose-500/25 text-rose-300 font-black">🔴 PHE BÁN ĐANG ÁP ĐẢO (+${Math.abs(gapPct).toFixed(1)}% Edge · Ưu tiên SHORT)</span>`;
      } else if (c.dominant_side === "NEUTRAL") {
        boxCls += "bg-amber-500/[0.08] border-amber-400/35 text-amber-200";
        pillHtml = `<span class="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-black">⚖️ 2 PHE CÂN BẰNG / ĐANG XOAY PHA (Chênh ${gapPct >= 0 ? "+" : ""}${gapPct.toFixed(1)}%)</span>`;
      } else {
        boxCls += "bg-white/[0.04] border-white/15 text-gray-300";
        pillHtml = `<span class="px-2 py-0.5 rounded-full bg-white/10 text-gray-200 font-bold">⏳ Đang gom mẫu (${c.decided}/15 mẫu phân định để khóa La Bàn)</span>`;
      }
      compassEl.className = boxCls;
      compassEl.innerHTML = `
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-black text-white">🧭 LA BÀN ${lbl.toUpperCase()}:</span>
          ${pillHtml}
        </div>
        <div class="mono-font text-[11px] flex flex-wrap items-center gap-3">
          <span>🟢 LONG: <strong class="text-emerald-300">${Number(c.long_wr || 0)}%</strong> <span class="text-gray-400">(${Number(c.long_n || 0)} mẫu)</span></span>
          <span>🔴 SHORT: <strong class="text-rose-300">${Number(c.short_wr || 0)}%</strong> <span class="text-gray-400">(${Number(c.short_n || 0)} mẫu)</span></span>
          <span class="text-cyan-300">Tổng: <strong>${Number(c.total || 0)}</strong> mẫu (${Number(c.decided || 0)} đã phân định)</span>
        </div>
      `;
    }

    // 2. Render Ma Trận Xác Suất Theo Từng Ngưỡng (đúng theo cửa sổ đang chọn!)
    if (matrixEl) {
      let matrix = (pc2WinStats && Array.isArray(pc2WinStats.matrix)) ? pc2WinStats.matrix : null;
      if (!matrix && winKey === "ALL" && state.pc2Audit && Array.isArray(state.pc2Audit.matrix) && state.pc2Audit.total_logged > 0) {
        matrix = state.pc2Audit.matrix;
      }
      if (!matrix) {
        const specs = [
          ["5/8 · ≥62%", r => r.score === 5 && r.powerPct >= 62],
          ["6/8 · ≥65%", r => r.score === 6 && r.powerPct >= 65],
          ["6/8 · ≥70%", r => r.score === 6 && r.powerPct >= 70],
          ["7/8 · ≥68%", r => r.score === 7 && r.powerPct >= 68],
          ["7/8 · ≥75%", r => r.score === 7 && r.powerPct >= 75],
          ["8/8 · ≥72%", r => r.score >= 8 && r.powerPct >= 72]
        ];
        matrix = specs.map(([label, pred]) => {
          const rows = evalWinClient.filter(pred);
          const n = rows.length;
          const scalpPlus = rows.filter(r => ["SCALP", "BE", "TP1"].includes(r.outcome)).length;
          const slN = rows.filter(r => r.outcome === "SL").length;
          const decided = scalpPlus + slN;
          const winRate = decided > 0 ? Math.round((scalpPlus / decided) * 1000) / 10 : 0;
          const avgMfe = n > 0 ? Math.round((rows.reduce((s, r) => s + (r.mfePct || 0), 0) / n) * 100) / 100 : 0;
          return { label, total: n, scalp_plus: scalpPlus, sl: slN, win_rate: winRate, avg_mfe: avgMfe };
        });
      }

      matrixEl.innerHTML = matrix.map(m => {
        const hi = Number(m.win_rate || 0) >= 70 && Number(m.total || 0) >= 3;
        return `
          <div class="p-2.5 rounded-xl border ${hi ? "border-emerald-400/50 bg-emerald-500/[0.08]" : "border-white/10 bg-black/40"} text-center space-y-0.5">
            <div class="text-[11px] font-black text-amber-300 mono-font">${escapeHtml(m.label)}</div>
            <div class="text-base font-black mono-font ${Number(m.total || 0) > 0 ? (Number(m.win_rate || 0) >= 65 ? "text-emerald-400" : (Number(m.win_rate || 0) >= 50 ? "text-amber-300" : "text-rose-400")) : "text-gray-500"}">
              ${Number(m.total || 0) > 0 ? `${Number(m.win_rate || 0)}%` : "--"}
            </div>
            <div class="text-[10px] text-gray-300 mono-font">Mẫu: <strong>${Number(m.total || 0)}</strong> · Thắng: <strong class="text-emerald-400">${Number(m.scalp_plus || 0)}</strong> · SL: <strong class="text-rose-400">${Number(m.sl || 0)}</strong></div>
            <div class="text-[9px] text-cyan-300 mono-font">Đỉnh lãi TB: +${Number(m.avg_mfe || 0).toFixed(2)}%</div>
          </div>
        `;
      }).join("");
    }

    // Lọc hiển thị bảng chi tiết theo cửa sổ + nút Mọi trụ | >=6/8 | >=7/8
    const filtered = combinedWin.filter(r => {
      if (state.logFilter === "6") return r.score >= 6;
      if (state.logFilter === "7") return r.score >= 7;
      return true;
    });

    if (badge) {
      const pc2Count = Number(state.pc2Audit?.total_logged || 0);
      const wr = compassStats.decided > 0 ? ` · Đúng ${compassStats.wins}/${compassStats.decided} (${Math.round(compassStats.win_rate)}%)` : "";
      badge.textContent = `Cửa sổ ${winLabelMap[winKey] || winKey} · PC2: ${pc2Count} mẫu · Web: ${webRecent.length}${wr}`;
    }

    renderJepa3TierSummaryBar();

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center py-5 text-gray-500 text-xs">Hệ thống đang tự ghi các tín hiệu ≥ 5/8 Trụ &amp; ≥ 62% Lực trên PC2 24/7 và trình duyệt.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.slice(0, 30).map(r => {
      const isLong = r.side === "LONG";
      const outMap = {
        TP1: { txt: "🎯 CHẠM TP1", cls: "bg-emerald-500/20 text-emerald-300 border-emerald-400/40" },
        BE: { txt: "🛡️ HÒA VỐN +0.85%", cls: "bg-amber-500/20 text-amber-300 border-amber-400/40" },
        SCALP: { txt: "⚡ CHỐT NHANH", cls: "bg-cyan-500/20 text-cyan-300 border-cyan-400/40" },
        SL: { txt: "❌ CẮT LỖ", cls: "bg-rose-500/20 text-rose-300 border-rose-400/40" },
        EXPIRED: { txt: "⏱ HẾT 60 PHÚT", cls: "bg-white/5 text-gray-400 border-white/10" },
        TRACKING: { txt: "⏳ ĐANG CHẤM", cls: "bg-white/10 text-gray-200 border-white/15" }
      };
      const o = outMap[r.outcome] || outMap.TRACKING;
      let jepaPillHtml = "";
      if (r.jepaReady && r.jepaZone && r.jepaZone !== "BYPASS") {
        // [BOM #267B + BOM #267D P2 FIX]: Phân tầng 3-Cấp Shadow (STRONG 1.0x / MILD 0.6x / RED 0x) — legacy YELLOW đối chiếu cả 2 chân trời al1h & al2h + miễn OOD TRADFI_1X!
        const acUpper = String(r.jepaAssetClass || "").toUpperCase();
        const isTf = acUpper.includes("TRADFI");
        const isTf1x = acUpper === "TRADFI_1X" || (isTf && !acUpper.includes("ETF") && !acUpper.includes("3X"));
        const al1v = Number(r.jepaAl1h || 0);
        const hasAl2 = r.jepaAl2h !== null && r.jepaAl2h !== undefined && Number.isFinite(Number(r.jepaAl2h));
        const al2v = hasAl2 ? Number(r.jepaAl2h) : al1v;
        const jZone = (r.jepaZone === "YELLOW")
          ? (isTf1x ? "GREEN" : ((al1v < 0 && al2v < 0) ? "RED" : "GREEN"))
          : r.jepaZone;
        let jTier = String(r.jepaTier || "").toUpperCase();
        if (jTier !== "STRONG" && jTier !== "MILD" && jTier !== "RED") {
          if (isTf1x && jZone !== "RED") jTier = "STRONG";
          else if (jZone === "RED") jTier = "RED";
          else if (isTf || (al1v >= 0.03 && (!hasAl2 || al2v >= 0.03))) jTier = "STRONG";
          else jTier = "MILD";
        }
        const cohVal = Number(r.jepaCoh || 0);
        const isCohTrap = Boolean(r.jepaCohTrap || (Number.isFinite(cohVal) && cohVal >= 0.30));
        const al2Txt = (r.jepaAl2h !== null && Number.isFinite(r.jepaAl2h)) ? ` · al2h=${r.jepaAl2h >= 0 ? "+" : ""}${r.jepaAl2h.toFixed(3)}` : "";
        const tierMultTxt = jTier === "STRONG" ? "STRONG 1.0x" : (jTier === "MILD" ? "MILD 0.6x" : "RED 0x");
        const cohTipTxt = isCohTrap ? ` · ⚠️COH≥0.30 (${cohVal.toFixed(2)}, Shadow)` : ` · coh=${cohVal.toFixed(2)}`;
        const jTipRaw = `TS-JEPA V3.1-A · 3-Tầng Shadow [${tierMultTxt}] (${r.jepaReason || jZone}) · al1h=${Number(r.jepaAl1h || 0) >= 0 ? "+" : ""}${Number(r.jepaAl1h || 0).toFixed(3)}${al2Txt}${cohTipTxt} · OOD=${Number(r.jepaOod || 0).toFixed(2)}`;
        const jTip = escapeHtml(jTipRaw);
        if (jTier === "STRONG") {
          jepaPillHtml = `<span class="ml-1 px-1.5 py-0.5 rounded text-[9px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-400/35" title="${jTip}">🟢 JEPA MẠNH</span>`;
        } else if (jTier === "MILD") {
          jepaPillHtml = `<span class="ml-1 px-1.5 py-0.5 rounded text-[9px] font-black bg-amber-500/20 text-amber-300 border border-amber-400/35" title="${jTip}">🟡 JEPA NHẸ</span>`;
        } else if (jTier === "RED") {
          jepaPillHtml = `<span class="ml-1 px-1.5 py-0.5 rounded text-[9px] font-black bg-rose-500/20 text-rose-300 border border-rose-400/35" title="${jTip}">🔴 JEPA ĐỎ</span>`;
        }
        if (isCohTrap) {
          jepaPillHtml += `<span class="ml-1 px-1 py-0.5 rounded text-[8.5px] font-black bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-400/35" title="${jTip}">⚠️COH</span>`;
        }
      }
      const safeSymAttr = String(r.symbol || "").replace(/[^A-Z0-9_/:.-]/gi, "");
      const safeTimeStr = escapeHtml(r.timeStr || "");
      const safeSource = escapeHtml(r.source || "");
      const safeDisplaySym = escapeHtml(r.displaySymbol || "");
      const safeAssetBadge = escapeHtml(r.assetBadge || "");
      return `
        <tr class="hover:bg-white/[0.02]">
          <td class="mono-font text-[11px] text-gray-300 whitespace-nowrap">${safeTimeStr}</td>
          <td class="whitespace-nowrap"><span class="px-1.5 py-0.5 rounded text-[9px] font-black whitespace-nowrap ${r.source === "PC2 24/7" ? "bg-cyan-500/20 text-cyan-300" : "bg-purple-500/20 text-purple-300"}">${safeSource}</span></td>
          <td class="whitespace-nowrap">
            <button onclick="window.SignalProTerminal && window.SignalProTerminal.openSymbol('${safeSymAttr}')" class="font-black text-white hover:text-amber-300 mono-font">${safeDisplaySym}</button>
            <span class="ml-1 text-[9px] px-1.5 py-0.5 rounded bg-white/10 text-gray-300">${safeAssetBadge}</span>
          </td>
          <td class="whitespace-nowrap">
            <span class="px-2 py-0.5 rounded text-[10px] font-black mono-font whitespace-nowrap ${isLong ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300"}">
              ${isLong ? "MUA" : "BÁN"} ${r.score}/${Number(r.scoreScale || r.score_scale || (r.score > 6 ? 8 : 6))} · ${r.powerPct}%${r.isManual ? " (Tay)" : ""}
            </span>${jepaPillHtml}
          </td>
          <td class="mono-font text-gray-200">${fmtPrice(r.entryPrice)}</td>
          <td class="mono-font text-white font-bold">${fmtPrice(r.lastPrice)}</td>
          <td class="mono-font text-[11px] whitespace-nowrap">
            <span class="${r.pnlPct >= 0 ? "text-emerald-400" : "text-rose-400"} font-bold">${r.pnlPct >= 0 ? "+" : ""}${r.pnlPct.toFixed(2)}%</span>
            <span class="text-gray-500 ml-1">(+${r.mfePct.toFixed(2)}% / ${r.maePct.toFixed(2)}%)</span>
          </td>
          <td class="whitespace-nowrap"><span class="px-2 py-0.5 rounded-full text-[10px] font-black border whitespace-nowrap ${o.cls}">${o.txt}</span></td>
        </tr>
      `;
    }).join("");
  }

  // [V4.1.5 PRO]: Thông Báo Thông Minh — Xác nhận đã xem mã (ẩn banner "Bấm xem ngay" của chính mã đó, tự đẩy mã KHÁC chưa xem lên banner, và giữ nháy chip + huy hiệu CÒN LỰC!)
  function promoteNextUnackedBanner(excludePair) {
    const now = Date.now();
    const excl = normalizePair(excludePair || "");
    let best = null;
    for (const [pair, chip] of (state.activeAlertChips || new Map()).entries()) {
      if (!chip || (now - chip.ts) > 120000) continue;
      if (pair === excl || pair === state.symbol) continue;
      const ack = state.ackedAlerts && state.ackedAlerts.get(pair);
      const isAckedSame = Boolean(ack && ack.side === chip.side && ack.ts >= chip.ts);
      if (isAckedSame) continue;
      if (!best || chip.ts > best.ts) {
        best = {
          pair,
          side: chip.side,
          score: chip.score || 0,
          powerPct: chip.powerPct || 0,
          price: chip.price || 0,
          count15m: chip.count15m || 1,
          count60m: chip.count60m || 1,
          ts: chip.ts
        };
      }
    }
    state.latestAlertBanner = best;
  }

  function ackAlertForPair(rawPair, sideHint) {
    const clean = normalizePair(rawPair);
    if (!clean) return;
    const now = Date.now();
    const chip = state.activeAlertChips && state.activeAlertChips.get(clean);
    const curBanner = state.latestAlertBanner;
    const effSide = sideHint
      || (curBanner && curBanner.pair === clean ? curBanner.side : "")
      || (chip ? chip.side : "")
      || (state.watchScores && state.watchScores.get(clean)?.readySide)
      || "";
    if (!state.ackedAlerts) state.ackedAlerts = new Map();
    state.ackedAlerts.set(clean, { side: effSide, ts: now });
    // Giữ nguyên chip phát sáng trong activeAlertChips (đánh dấu acked=true) để anh thấy tín hiệu vẫn còn lực trên hàng TOP BOT PC2!
    if (chip) {
      chip.acked = true;
    }
    if (curBanner && curBanner.pair === clean) {
      promoteNextUnackedBanner(clean);
      renderAlertBanner();
    }
    renderLiveSignalPulseBadge();
    renderWatchlistBar();
  }

  function _classifyJepaRecordTier(rec) {
    if (!rec || !rec.jepa_ready || !rec.jepa_zone || rec.jepa_zone === "BYPASS") return null;
    const jAcUpper = String(rec.asset_class || "").toUpperCase();
    const isTf = jAcUpper.includes("TRADFI");
    const isTf1x = jAcUpper === "TRADFI_1X" || (isTf && !jAcUpper.includes("ETF") && !jAcUpper.includes("3X"));
    const al1v = Number(rec.jepa_al_v2 || 0);
    const hasAl2 = Boolean(rec.jepa_al8_v2 !== undefined && rec.jepa_al8_v2 !== null && Number.isFinite(Number(rec.jepa_al8_v2)));
    const al2v = hasAl2 ? Number(rec.jepa_al8_v2) : al1v;
    const normZone = (rec.jepa_zone === "YELLOW")
      ? (isTf1x ? "GREEN" : ((al1v < 0 && al2v < 0) ? "RED" : "GREEN"))
      : rec.jepa_zone;
    let tier = String(rec.jepa_tier || "").toUpperCase();
    if (tier !== "STRONG" && tier !== "MILD" && tier !== "RED") {
      if (isTf1x && normZone !== "RED") tier = "STRONG";
      else if (normZone === "RED") tier = "RED";
      else if (isTf || (al1v >= 0.03 && (!hasAl2 || al2v >= 0.03))) tier = "STRONG";
      else tier = "MILD";
    }
    const cohVal = Number(rec.jepa_coh || 0);
    const cohTrap = Boolean(rec.jepa_coh_trap || (Number.isFinite(cohVal) && cohVal >= 0.30));
    return { tier, normZone, al1v, al2v, hasAl2, cohVal, cohTrap, ood: Number(rec.jepa_ood || 0), reason: String(rec.jepa_reason || normZone) };
  }

  // [BOM #267P]: Huy hiệu TS-JEPA 3-Tầng ĐỘC LẬP ngay cạnh xu hướng 1H (tách hoàn toàn khỏi 🔔 CÒN LỰC MUA/BÁN)
  function renderJepa3TierBadge() {
    const el = document.getElementById("spJepa3TierBadge");
    if (!el) return;
    const now = Date.now();
    const chip = state.activeAlertChips && state.activeAlertChips.get(state.symbol);
    const prefSide = (chip && (now - chip.ts) <= 300000) ? String(chip.side || "").toUpperCase() : "";
    const recentList = (state.pc2Audit && Array.isArray(state.pc2Audit.recent)) ? state.pc2Audit.recent : [];
    const candidates = recentList.filter(r =>
      r && r.jepa_ready && r.jepa_zone && r.jepa_zone !== "BYPASS"
      && normalizePair(r.symbol) === state.symbol
      && (now - Number(r.ts || 0) * 1000) <= 3600000
    );
    const jepaRec = (prefSide && candidates.find(r => String(r.side || "").toUpperCase() === prefSide)) || candidates[0] || null;
    if (!jepaRec) {
      if (!el.classList.contains("hidden")) {
        el.className = "hidden px-2.5 py-0.5 rounded-full text-[11px] font-black border";
        el.textContent = "";
      }
      return;
    }
    const info = _classifyJepaRecordTier(jepaRec);
    if (!info) return;
    const jEnabledBadge = state.pc2TsJepa?.enabled !== false;
    const modeRaw = jEnabledBadge ? String(state.pc2TsJepa?.signal_pro_mode || "shadow").toLowerCase() : "off";
    const modeLbl = (modeRaw === "v31_live" || modeRaw === "s51_live" || modeRaw === "s67_live") ? "LIVE" : (modeRaw === "off" ? "TẮT" : "Shadow 0$");
    const recSide = String(jepaRec.side || "").toUpperCase();
    const sideVi = recSide === "LONG" ? "MUA" : (recSide === "SHORT" ? "BÁN" : "");
    const ageMin = Math.max(0, Math.round((now - Number(jepaRec.ts || 0) * 1000) / 60000));
    const ageTxt = ageMin <= 0 ? "vừa xong" : `${ageMin}p trước`;
    const al2Txt = info.hasAl2 ? ` · al2h=${info.al2v >= 0 ? "+" : ""}${info.al2v.toFixed(3)}` : "";
    const tierCfg = info.tier === "STRONG"
      ? { lbl: "🟢 JEPA MẠNH (1.0x)", cls: "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black border bg-emerald-500/15 text-emerald-300 border-emerald-400/45" }
      : (info.tier === "MILD"
        ? { lbl: "🟡 JEPA NHẸ (0.6x)", cls: "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black border bg-amber-500/15 text-amber-300 border-amber-400/45" }
        : { lbl: "🔴 JEPA ĐỎ (0x)", cls: "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black border bg-rose-500/20 text-rose-300 border-rose-400/50" });
    const cohTxt = info.cohTrap ? " · ⚠️COH" : "";
    const txt = `🧠 ${tierCfg.lbl}${sideVi ? ` · ${sideVi}` : ""}${cohTxt} · ${modeLbl}`;
    const tip = `TS-JEPA V3.1-A 3-Tầng [${modeLbl}] (${ageTxt} · ${sideVi}) — ${info.reason} | al1h=${info.al1v >= 0 ? "+" : ""}${info.al1v.toFixed(3)}${al2Txt} · coh=${info.cohVal.toFixed(2)} · OOD=${info.ood.toFixed(2)}`;
    if (el.className !== tierCfg.cls) el.className = tierCfg.cls;
    if (el.textContent !== txt) el.textContent = txt;
    if (el.title !== tip) el.title = tip;
  }

  // [BOM #267P]: Dải tóm tắt toàn cảnh TS-JEPA 3-Tầng (Post-BOM248 Auto OOS) trong khu Kiểm Định
  function renderJepa3TierSummaryBar() {
    const bar = document.getElementById("spJepa3TierSummaryBar");
    if (!bar) return;
    const p3 = state.pc2TsJepa?.post_bom248_3tier || state.pc2Audit?.jepa_3tier_shadow || null;
    const jEnabledBar = state.pc2TsJepa?.enabled !== false;
    const modeRaw = state.pc2TsJepa ? (jEnabledBar ? String(state.pc2TsJepa?.signal_pro_mode || "").toLowerCase() : "off") : "";
    if (!p3 && !modeRaw) {
      bar.classList.add("hidden");
      return;
    }
    const modeMap = { off: "TẮT", shadow: "👁️ SHADOW 0$", v31_live: "🛡️ LIVE", s51_live: "🛡️ LIVE", s67_live: "🛡️ LIVE" };
    const modeBadgeCls = (modeRaw === "v31_live" || modeRaw === "s51_live" || modeRaw === "s67_live")
      ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/40"
      : (modeRaw === "off"
        ? "bg-white/10 text-gray-400 border-white/20"
        : "bg-indigo-500/20 text-indigo-200 border-indigo-400/40");
    const tiers = (p3 && p3.post_bom248 && p3.post_bom248.tiers) ? p3.post_bom248.tiers : {};
    const fmtTier = (tObj, label, cls) => {
      const n = Number(tObj?.n || 0);
      const dec = Number(tObj?.decided || 0);
      // [BOM #267Q P0-1 FIX]: Backend trả tp1 + be (và mới thêm wins); ưu tiên wins ?? (tp1 + be) để không bao giờ hiện sai (0/N)!
      const wins = Number(tObj?.wins ?? (Number(tObj?.tp1 || 0) + Number(tObj?.be || 0)));
      const wr = dec > 0 ? ` · WR ${Math.round(Number(tObj?.wr_pct || 0))}% (${wins}/${dec})` : "";
      return `<span class="px-2 py-0.5 rounded-md border font-black mono-font text-[10.5px] ${cls}">${label}: ${n} sóng${wr}</span>`;
    };
    const tgt = Number(p3?.target_samples || 15);
    const rdDec = Number(p3?.post_bom248_red_decided || 0);
    const cohDec = Number(p3?.post_bom248_coh_decided || 0);
    const readyTxt = p3?.ready_for_live
      ? `<span class="text-emerald-300 font-black">✅ ĐỦ MẪU DUYỆT LIVE</span>`
      : `<span class="text-gray-400">Chờ đủ ${tgt} mẫu Đỏ quyết định (${rdDec}/${tgt})</span>`;
    bar.classList.remove("hidden");
    bar.innerHTML = `
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="font-black text-indigo-200">🧠 TS-JEPA 3-TẦNG (Auto OOS):</span>
        <span class="px-1.5 py-0.5 rounded border text-[10px] font-black ${modeBadgeCls}">${escapeHtml(modeMap[modeRaw] || "👁️ SHADOW 0$")}</span>
        ${fmtTier(tiers.STRONG, "🟢 MẠNH (1.0x)", "bg-emerald-500/15 text-emerald-300 border-emerald-400/35")}
        ${fmtTier(tiers.MILD, "🟡 NHẸ (0.6x)", "bg-amber-500/15 text-amber-300 border-amber-400/35")}
        ${fmtTier(tiers.RED, "🔴 ĐỎ (0x)", "bg-rose-500/15 text-rose-300 border-rose-400/35")}
        ${cohDec > 0 ? `<span class="px-1.5 py-0.5 rounded-md border text-[10px] font-black bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-400/35">⚠️ COH: ${cohDec}/${tgt}</span>` : ""}
      </div>
      <div class="text-[10.5px] mono-font">${readyTxt}</div>
    `;
  }

  function renderLiveSignalPulseBadge() {
    renderJepa3TierBadge();
    const el = document.getElementById("spLiveSignalPulseBadge");
    if (!el) return;
    const now = Date.now();
    const chip = state.activeAlertChips && state.activeAlertChips.get(state.symbol);
    const isFresh = Boolean(chip && (now - chip.ts) <= 120000);
    if (!isFresh) {
      if (!el.classList.contains("hidden")) {
        el.className = "hidden px-2 py-0.5 rounded-full text-[10px] font-black border";
        el.textContent = "";
      }
      return;
    }
    const isLong = chip.side === "LONG";
    const tStr = new Date(chip.ts).toLocaleTimeString("vi-VN", { hour12: false, hour: "2-digit", minute: "2-digit" });
    const nextCls = `inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border ${
      isLong
        ? "sp-chip-alert-long text-emerald-200 border-emerald-400/70"
        : "sp-chip-alert-short text-rose-200 border-rose-400/70"
    }`;
    const txt = `🔔 CÒN LỰC ${isLong ? "MUA" : "BÁN"} (${tStr} · ${chip.score}/8 ${chip.powerPct}%)`;
    if (el.className !== nextCls) el.className = nextCls;
    if (el.textContent !== txt) el.textContent = txt;
  }

  function renderAlertBanner() {
    const el = document.getElementById("spAlertBanner");
    if (!el) return;
    const b = state.latestAlertBanner;
    // [V4.1.5 PRO]: Tự ẩn nếu đang xem ĐÚNG mã đó cùng chiều (không phải đảo chiều hay chuông chạm giá)
    if (b && !b.isPriceAlert && !b.isReversal && b.pair === state.symbol) {
      promoteNextUnackedBanner(b.pair);
      if (!state.latestAlertBanner) {
        if (!el.classList.contains("hidden")) {
          el.className = "hidden";
          el.innerHTML = "";
          state.lastHtmlCache.delete("spAlertBanner");
        }
        return;
      }
    }
    const cur = state.latestAlertBanner;
    if (!cur || (Date.now() - cur.ts) > 120000) {
      if (!el.classList.contains("hidden")) {
        el.className = "hidden";
        el.innerHTML = "";
        state.lastHtmlCache.delete("spAlertBanner");
      }
      return;
    }
    const isLong = cur.side === "LONG";
    const timeStr = new Date(cur.ts).toLocaleTimeString("vi-VN", { hour12: false });
    const cntTag = cur.count60m > 1 ? ` · Lần #${cur.count60m}/60p` : "";
    const isFomoBell = !cur.isPriceAlert && !cur.isReversal && String(cur.entryLightCode || "").startsWith("WARN_");
    const isBlockedBell = !cur.isPriceAlert && !cur.isReversal && cur.entryLightCode === "BLOCK";
    const isUnlockedBell = !cur.isPriceAlert && !cur.isReversal && (cur.entryLightCode === (isLong ? "LONG_READY" : "SHORT_READY"));
    const fomoBadgeHtml = isBlockedBell
      ? `<span class="px-2 py-0.5 rounded-md bg-rose-500/35 border border-rose-300/85 text-rose-50 font-black sp-beacon-danger">⛔ ĐANG KHÓA (Bẫy Đỏ / Ngược 1H-4H)</span>`
      : (isFomoBell
          ? `<span class="px-2 py-0.5 rounded-md bg-amber-400/30 border border-amber-300/80 text-amber-50 font-black sp-beacon-amber">${cur.entryLightCode === "WARN_FOMO" ? `⚠️ XA VWAP (${Number(cur.dist1mPct || 0) >= 0 ? "+" : ""}${Number(cur.dist1mPct || 0).toFixed(1)}%) · CHỈ ĐẶT LIMIT!` : (cur.entryLightCode === "WARN_FVG_1H" ? "⚠️ TƯỜNG FVG 1H — TRÁNH ĐÂM TƯỜNG!" : "⚠️ CHỈ ĐẶT LIMIT (1H Ngang / Râu / POC)")}</span>`
          : (isUnlockedBell ? `<span class="px-2 py-0.5 rounded-md bg-emerald-400/25 border border-emerald-300/80 text-emerald-50 font-black">✅ ĐÃ MỞ KHÓA OOS</span>` : ""));
    const nextCls = `flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border-2 text-[12.5px] sm:text-[13px] font-black transition ${
      cur.isPriceAlert
        ? "border-sky-400/70 bg-sky-500/20 text-sky-100"
        : (isBlockedBell
            ? "border-rose-400/85 bg-rose-500/20 text-rose-100 sp-warn-pulse-danger"
            : (isFomoBell
                ? "border-amber-400/85 bg-amber-500/25 text-amber-100 sp-warn-pulse-amber"
                : (isLong ? "sp-chip-alert-long text-emerald-100" : "sp-chip-alert-short text-rose-100")))
    }`;
    if (el.className !== nextCls) el.className = nextCls;
    const html = cur.isPriceAlert
      ? `
      <button onclick="window.SignalProTerminal && window.SignalProTerminal.openSymbol('${escapeHtml(cur.pair)}')" class="flex flex-wrap items-center gap-2 text-left hover:underline">
        <span class="animate-bounce inline-block text-base">🔔</span>
        <span>CHẠM MỐC CANH GIÁ (${timeStr}):</span>
        <span class="px-2 py-0.5 rounded bg-black/50 text-white mono-font">${formatDisplayPair(cur.pair)}</span>
        <span class="text-amber-200">${escapeHtml(cur.alertLabel || "Mốc giá")}: ${escapeHtml(cur.alertPriceDisp || "")}</span>
        <span class="text-[11.5px] font-bold opacity-95">→ Soi nến 1p &amp; CVD ngay ↗</span>
      </button>
      <button onclick="window.SignalProTerminal && window.SignalProTerminal.dismissAlertBanner()" title="Xác nhận đã xem &amp; ẩn thông báo" class="px-2 py-0.5 rounded hover:bg-white/15 text-sm">✕</button>
    `
      : (cur.isReversal
        ? `
      <button onclick="window.SignalProTerminal && window.SignalProTerminal.dismissAlertBanner()" class="flex flex-wrap items-center gap-2 text-left hover:underline">
        <span class="animate-bounce inline-block text-base">⚠️</span>
        <span>ĐẢO CHIỀU SÓNG NGAY (${timeStr}):</span>
        <span class="px-2 py-0.5 rounded bg-black/50 text-white mono-font">${formatDisplayPair(cur.pair)}</span>
        <span>${isLong ? "🟢 CHUYỂN MUA (LONG)" : "🔴 CHUYỂN BÁN (SHORT)"} ${cur.score}/8 · ${cur.powerPct}%</span>
        <span class="text-[11.5px] font-bold opacity-95">→ Bấm xác nhận đã biết ✓</span>
      </button>
      <button onclick="window.SignalProTerminal && window.SignalProTerminal.dismissAlertBanner()" title="Xác nhận đã xem" class="px-2 py-0.5 rounded hover:bg-white/15 text-sm">✕</button>
    `
        : `
      <button onclick="window.SignalProTerminal && window.SignalProTerminal.openSymbol('${escapeHtml(cur.pair)}')" class="flex flex-wrap items-center gap-2 text-left hover:underline">
        <span class="animate-bounce inline-block text-base">🔔</span>
        <span>VỪA BÁO CHUÔNG (${timeStr}${cntTag}):</span>
        <span class="px-2 py-0.5 rounded bg-black/50 text-white mono-font">${formatDisplayPair(cur.pair)}</span>
        <span>${isLong ? "🟢 MUA (LONG)" : "🔴 BÁN (SHORT)"} ${cur.score}/8 · ${cur.powerPct}%</span>
        ${fomoBadgeHtml}
        <span class="text-[11.5px] font-bold opacity-95">→ Bấm xem ngay ↗</span>
      </button>
      <button onclick="window.SignalProTerminal && window.SignalProTerminal.dismissAlertBanner()" title="Xác nhận đã xem &amp; ẩn thông báo" class="px-2 py-0.5 rounded hover:bg-white/15 text-sm">✕</button>
    `);
    setHtmlIfChanged("spAlertBanner", html);
  }

  function isCounterBtcFlashBlocked(pair, side) {
    const clean = normalizePair(pair);
    if (!clean || extractBase(clean) === "BTC") return false;
    const ac = classifyAsset(clean);
    if (ac === "TRADFI_1X" || ac === "TRADFI_ETF_3X") return false;
    if (side === "SHORT") {
      return state.btc.chg1m >= 0.25 || state.btc.chg3m >= 0.28 || state.btc.chg5m >= 0.40 || state.btc.chg15m >= 0.95;
    }
    if (side === "LONG") {
      return state.btc.chg1m <= -0.25 || state.btc.chg3m <= -0.28 || state.btc.chg5m <= -0.40 || state.btc.chg15m <= -0.95;
    }
    return false;
  }

  function triggerAlertAndAutoEntry(pair, side, meta) {
    const clean = normalizePair(pair);
    const key = `${clean}:${side}`;
    const now = Date.now();
    // [V3.0.2 PRO]: Chặn TUYỆT ĐỐI kèo ngược bão BTC 1p/3p/5p/15p TRƯỚC KHI nhấp nháy chip, hiện banner chuông, phát âm thanh hay gửi lệnh Auto!
    if (isCounterBtcFlashBlocked(clean, side)) return;

    // 0. [V4.0.8 PRO — BOM #211 P0-2 FIX]: Đếm chuông theo NHỊP SÓNG 5 PHÚT (hoặc đổi phe / tăng bậc Trụ 6/8->7/8),
    // chấm dứt spam `Lần #22/60p` khi 1 đồng giữ ngưỡng liên tục + không ghi đè timestamp banner mỗi 1s + không gọi lồng computeFullAnalysis()!
    const bellList = (state.bellHistoryByPair.get(clean) || []).filter(x => (now - x.ts) <= 3600000);
    const lastBell = bellList.length ? bellList[bellList.length - 1] : null;
    const scoreUpgraded = !!(lastBell && lastBell.side === side && Number(meta?.score || 0) > Number(lastBell.score || 0) && (now - lastBell.ts) >= 45000);
    const shouldCountBell = !lastBell || (now - lastBell.ts) >= 300000 || lastBell.side !== side || scoreUpgraded;
    if (shouldCountBell) {
      bellList.push({
        ts: now,
        timeStr: new Date(now).toLocaleTimeString("vi-VN", { hour12: false }),
        side,
        score: meta?.score || 0,
        powerPct: meta?.powerPct || 0,
        price: meta?.price || 0
      });
      state.bellHistoryByPair.set(clean, bellList.slice(-25));
      persistBellHistoryByUid();
    }
    const bellCnt15m = bellList.filter(x => (now - x.ts) <= 900000).length;
    const bellCnt60m = bellList.length;

    const isViewingCur = clean === state.symbol;
    const ackRec = state.ackedAlerts && state.ackedAlerts.get(clean);
    const isDirectionFlip = Boolean(ackRec && ackRec.side && ackRec.side !== side);
    // Nếu đang mở xem đúng mã này và cùng chiều -> tự xem là đã xác nhận xem (chỉ nháy chip + huy hiệu CÒN LỰC + giữ chuông âm thanh, KHÔNG hiện banner "Bấm xem ngay")
    const isSameSideAcked = Boolean((isViewingCur && !isDirectionFlip) || (ackRec && ackRec.side === side && (now - ackRec.ts) < 180000));

    const prevChip = state.activeAlertChips.get(clean);
    const chipNeedsRefresh = shouldCountBell || !prevChip || prevChip.side !== side || prevChip.score !== (meta?.score || 0) || (now - prevChip.ts) >= 45000;
    if (chipNeedsRefresh) {
      state.activeAlertChips.set(clean, {
        side,
        score: meta?.score || 0,
        powerPct: meta?.powerPct || 0,
        price: meta?.price || 0,
        count15m: bellCnt15m,
        count60m: bellCnt60m,
        acked: isSameSideAcked,
        ts: now
      });
      renderWatchlistBar();
      renderLiveSignalPulseBadge();
    }
    const prevBanner = state.latestAlertBanner;
    if (isViewingCur && !isDirectionFlip) {
      // Đang xem đúng mã này cùng chiều -> cập nhật ackedAlerts và ẩn banner cũ của chính mã này (nhường chỗ cho mã khác nếu có)
      if (!state.ackedAlerts) state.ackedAlerts = new Map();
      state.ackedAlerts.set(clean, { side, ts: now });
      if (prevBanner && !prevBanner.isPriceAlert && prevBanner.pair === clean) {
        promoteNextUnackedBanner(clean);
        renderAlertBanner();
      }
    } else if (!isSameSideAcked || isDirectionFlip) {
      const bannerNeedsRefresh = isDirectionFlip || shouldCountBell || !prevBanner || prevBanner.pair !== clean || prevBanner.side !== side || Number(prevBanner.score || 0) < Number(meta?.score || 0);
      if (bannerNeedsRefresh) {
        const _aBell = meta?.analysis || (clean === state.symbol ? state.lastAnalysis : null);
        state.latestAlertBanner = {
          pair: clean,
          side,
          score: meta?.score || 0,
          powerPct: meta?.powerPct || 0,
          price: meta?.price || 0,
          entryLightCode: _aBell?.vwap3tf?.entryLight?.code || "",
          dist1mPct: Number(_aBell?.vwap3tf?.dist1mPct || 0),
          count15m: bellCnt15m,
          count60m: bellCnt60m,
          isReversal: isViewingCur && isDirectionFlip,
          ts: now
        };
        renderAlertBanner();
      }
    }

    const analysisForSnap = meta?.analysis || (clean === state.symbol ? state.lastAnalysis : null);
    // 1. Âm thanh Chuông TradingView (giãn cách theo nhịp chuông mới hoặc tối thiểu 120s/cặp/chiều) + đồng bộ ngầm snapshot sang PC2!
    if (shouldCountBell || (now - (state.lastAlertTs.get(key) || 0) >= 120000)) {
      if (now - (state.lastAlertTs.get(key) || 0) >= 45000) {
        state.lastAlertTs.set(key, now);
        playSignalAlertSound(side);
      }
      const lastSnapTs = state.lastSnapshotSyncTs.get(clean) || 0;
      if ((now - lastSnapTs) >= 60000 && typeof window.sendSilentSignalProSnapshot === "function") {
        state.lastSnapshotSyncTs.set(clean, now);
        window.sendSilentSignalProSnapshot(clean, buildDecisionSnapshot(analysisForSnap, clean, side, meta));
      }
    }

    // 2. [V4.1.20 PRO — BOM #235 SINGLE-BRAIN LOCK]: Khi PC2 đang bật Native Auto 24/7,
    // trình duyệt Web TUYỆT ĐỐI KHÔNG gửi thêm lệnh tự động `signal_pro_entry` (0% rủi ro bắn lệnh đôi)!
    if (state.pc2NativeAuto && state.pc2NativeAuto.enabled) return;
    // [V4.1.18 PRO — OOS UNLOCK GATE + CAP 6–7/8 (BỎ 8/8 CUỐI SÓNG) + TAM TẦNG V4.1]: Tự Động Gửi Lệnh Sang PC2!
    // (1H THUẬN + 4H KHÔNG NGƯỢC + 3 VWAP + POC 24H + Sát VWAP 1p <0.85% + Râu ngược <40% + 0 Bẫy Đỏ -> PC2 tự quản bằng FULL Tam Tầng V4.1!)
    if (!state.autoEnterEnabled || !meta || meta.hasRedTrap) return;
    if (state.autoSideFilter !== "BOTH" && state.autoSideFilter !== side) return;
    const _autoScoreVal = Number(meta.score || 0);
    // [V4.1.18 PRO EXHAUSTION CAP]: Thực nghiệm 3 tập dữ liệu (45d 65c, 45d 529c, 500 log thật) chứng minh 8/8 là vùng kéo căng cực đại cuối sóng (SL 40–51%, PF 0.62–0.80, Gồng 46–67%).
    // Khi ngưỡng canh ≤ 7/8 (mặc định 6–7/8), Auto chỉ vào 6/8 & 7/8 và TỰ ĐỘNG bỏ qua 8/8 (chuông vẫn báo để anh xem tay nếu muốn).
    if (state.minScoreThreshold <= 7 && _autoScoreVal >= 8) {
      const nextMsg = `⏭️ Bỏ qua ${extractBase(clean)} (${side} 8/8 cực đại cuối sóng · chỉ Auto ${state.minScoreThreshold === 7 ? "7/8" : `${state.minScoreThreshold}–7/8`})`;
      if (state.lastAutoAckText !== nextMsg) {
        state.lastAutoAckText = nextMsg;
        updateAutoStatusPill();
      }
      return;
    }
    const _reqAutoElg = side === "LONG" ? "LONG_READY" : "SHORT_READY";
    const _curAutoElg = analysisForSnap?.vwap3tf?.entryLight?.code || "";
    if (_curAutoElg !== _reqAutoElg) return;
    if (!state.botRunning) {
      state.lastAutoAckText = "⚠️ Bot PC2 đang tạm dừng";
      updateAutoStatusPill();
      return;
    }
    // [BOM #269 + #269B P2-1]: Khiên Cuối Tuần Chuẩn Quỹ (Cách 3) — chặn ngay tại client Auto Web để không tốn quota Firestore (miễn 100% T2–T6 & TradFi)!
    const _acKeyLiq269 = String(
      meta?.profile?.key || meta?.assetClass || (typeof classifyAsset === "function" ? classifyAsset(clean) : "") || ""
    ).toUpperCase();
    const _isTradfiLiq269 = _acKeyLiq269.includes("TRADFI") || _acKeyLiq269.includes("ETF");
    if (!_isTradfiLiq269 && state.liquidityShield && state.liquidityShield.locked && state.liquidityShield.mode !== "off") {
      const nextMsg = state.liquidityShield.mode === "strict"
        ? "🔒 Bảo Vệ Cuối Tuần đang khóa cứng mở mới Crypto (20h tối T7 → 12h trưa T2)"
        : (state.liquidityShield.ready
          ? `🟠 Bảo Vệ Cuối Tuần đang tạm khóa Crypto (Chợ vắng: ${Math.round(Number(state.liquidityShield.pct || 0))}% TB 7 ngày, cần ≥ +15% ngày thường mới mở)`
          : "🟠 Bảo Vệ Cuối Tuần đang tạm khóa mở mới Crypto (20h tối T7 → 12h trưa T2)");
      if (state.lastAutoAckText !== nextMsg) {
        state.lastAutoAckText = nextMsg;
        updateAutoStatusPill();
      }
      return;
    }
    const alreadyOpen = (state.openPositions || []).some(p => normalizePair(p.symbol) === clean);
    if (alreadyOpen) return;
    // [V4.1.17 + BOM #267M P2-2 PRO FIX]: Pre-check đồng bộ 1-1 với PC2 (BOM #267I Altcoin cap 1/2 theo cfgMaxOpen, TradFi cap, maxAtRisk, English+VN isPosRiskFree)!
    const isPosRiskFree = (p) => {
      if (p?._sl_needs_qty_resize) return false;
      const protSt = String(p?.protection_status || "").toLowerCase();
      if (protSt && protSt !== "exchange_stop" && protSt !== "exchange_stop_verified") return false;
      const pSide = String(p?.side || p?.direction || "").toUpperCase();
      const normPSide = (pSide === "BUY" || pSide === "LONG") ? "LONG" : ((pSide === "SELL" || pSide === "SHORT") ? "SHORT" : pSide);
      const pEntry = Number(p?.entry_price || 0);
      const pSl = Number(p?.stop_loss || 0);
      const tsTxt = String(p?.trailing_status || "");
      const slLocksBe = (pEntry > 0 && pSl > 0 && ((normPSide === "LONG" && pSl >= pEntry * 1.0005) || (normPSide === "SHORT" && pSl <= pEntry * 0.9995)));
      if (slLocksBe) return true;
      return /(?:^(?:active|profit_locked|breakeven_locked|mfe_ratchet|ewick_choke)$)|Hòa Vốn|khóa lãi|Khóa Lãi|chốt TP1|Sau BE/i.test(tsTxt) && slLocksBe;
    };
    const openPosList = Array.isArray(state.openPositions) ? state.openPositions : [];
    const cfgMaxOpen = Math.max(1, Number(state.pc2MaxOpenTrades || 3));
    const localFrCnt = openPosList.filter(isPosRiskFree).length;
    const frCnt = Math.max(localFrCnt, Number(state.pc2FreeRollCount || 0));
    const effMaxOpen = (state.pc2FreeRollRecycling && frCnt > 0) ? Math.min(cfgMaxOpen + frCnt, cfgMaxOpen + 2) : cfgMaxOpen;
    if (openPosList.length >= effMaxOpen) {
      const nextMsg = `🛡️ Đầy trần vị thế (${openPosList.length}/${effMaxOpen}, Free-Roll=${frCnt}) — chờ đóng/kéo BE trước khi mở ${extractBase(clean)}`;
      if (state.lastAutoAckText !== nextMsg) {
        state.lastAutoAckText = nextMsg;
        updateAutoStatusPill();
      }
      return;
    }
    const localRisky = openPosList.filter(p => !isPosRiskFree(p));
    const effAtRisk = (state.pc2AtRiskCount >= 0) ? Math.max(state.pc2AtRiskCount, 0) : localRisky.length;
    const maxAtRisk = Math.max(1, Number(state.pc2MaxAtRisk || Math.min(2, cfgMaxOpen)));
    if (effAtRisk >= maxAtRisk) {
      const riskyNames = localRisky.map(p => extractBase(normalizePair(p.symbol))).slice(0, 3).join("+") || `${effAtRisk} lệnh`;
      const nextMsg = `🛡️ Vòi rủi ro đầy ${effAtRisk}/${maxAtRisk} (${riskyNames} chưa BE) — chờ 1 lệnh kéo BE mới mở ${extractBase(clean)}`;
      if (state.lastAutoAckText !== nextMsg) {
        state.lastAutoAckText = nextMsg;
        updateAutoStatusPill();
      }
      return;
    }
    const autoAc = classifyAsset(clean);
    // [BOM #249H + BOM #267M P2-2 FIX]: Đồng bộ trần TradFi động (mặc định 1) thay vì hardcode .find()
    if (autoAc === "TRADFI_1X" || autoAc === "TRADFI_ETF_3X") {
      const maxTrfCap = Math.max(1, Number(state.pc2TradfiMaxOpen || 1));
      const existingTrfList = openPosList.filter(p => {
        const kAc = classifyAsset(normalizePair(p.symbol));
        return kAc === "TRADFI_1X" || kAc === "TRADFI_ETF_3X";
      });
      if (existingTrfList.length >= maxTrfCap) {
        const trfBase = extractBase(normalizePair(existingTrfList[0].symbol));
        const nextMsg = `🛡️ Đủ trần ${existingTrfList.length}/${maxTrfCap} TradFi (đang mở ${trfBase}) — chưa mở thêm ${extractBase(clean)}`;
        if (state.lastAutoAckText !== nextMsg) {
          state.lastAutoAckText = nextMsg;
          updateAutoStatusPill();
        }
        return;
      }
    }
    // [V4.1.15 + BOM #249H + BOM #267M P2-2 FIX — BOM #185/#267I ALT CORR CAP PRE-CHECK]: 1 Altcoin cùng chiều khi cfgMaxOpen <= 4, 2 khi >= 5!
    if (autoAc === "ALTCOIN") {
      const altCorrCap = (cfgMaxOpen <= 4) ? 1 : 2;
      const blockingAlts = openPosList.filter(p => {
        const pSym = normalizePair(p.symbol);
        const pSide = String(p.side || p.direction || "").toUpperCase();
        const normPSide = (pSide === "BUY" || pSide === "LONG") ? "LONG" : ((pSide === "SELL" || pSide === "SHORT") ? "SHORT" : pSide);
        if (normPSide !== side) return false;
        if (classifyAsset(pSym) !== "ALTCOIN") return false;
        return !isPosRiskFree(p);
      });
      if (blockingAlts.length >= altCorrCap) {
        const blkBase = extractBase(normalizePair(blockingAlts[0].symbol));
        const nextMsg = `🛡️ Giữ trần ${altCorrCap} Altcoin ${side} (BOM #185): Đang mở ${blkBase} chưa hòa vốn — chưa vào thêm ${extractBase(clean)}`;
        if (state.lastAutoAckText !== nextMsg) {
          state.lastAutoAckText = nextMsg;
          updateAutoStatusPill();
        }
        return;
      }
    }
    if (now - (state.lastAutoEnterTs.get(key) || 0) < 180000) return; // Giãn cách 3 phút chống bắn lặp
    if (now - (state.lastGlobalAutoEnterTs || 0) < 4000) return; // [V4.0.4 PRO FIX]: Chờ PC2 (poller 3s) nuốt lệnh trước khi gửi mã kế tiếp!
    if (typeof window.sendBotCommand !== "function") return;

    const autoSlSafe = Number(meta.autoSlPct || meta.profile?.slPct || 2.0);
    const autoParams = getEffectiveQuickOrderParams(autoAc, clean, autoSlSafe, true);
    state.lastAutoEnterTs.set(key, now);
    state.lastGlobalAutoEnterTs = now;
    state.lastAutoAckText = `⏳ Đã gửi ${side} ${extractBase(clean)} (${autoParams.effLev}x) sang PC2...`;
    updateAutoStatusPill();
    showPinToast(`🤖 Đã gửi lệnh TỰ ĐỘNG ${side} ${formatDisplayPair(clean)} (${autoParams.effLev}x · ${meta.score}/8 · ${meta.powerPct}%) sang PC2!`);
    window.sendBotCommand("signal_pro_entry", {
      symbol: clean,
      direction: side,
      score: meta.score,
      score_scale: 8,
      power_pct: meta.powerPct,
      sl_pct: 0, // [BOM #264C PARITY]: Để PC2 tự tính SL từ ATR 14 nến 15m ĐÃ ĐÓNG (đồng nhất 100% với PC2 Native Auto)
      tp_pct: meta.plan?.tp1Pct || meta.profile?.tp1Pct || 1.35,
      leverage: autoParams.effLev,
      margin_pct: autoParams.effMarginPct,
      manual_protect: false,
      decision_snapshot: buildDecisionSnapshot(analysisForSnap, clean, side, meta)
    });
  }

  // ====== 6. TẢI DỮ LIỆU CÔNG KHAI TRÊN TRÌNH DUYỆT (0% TẢI PC2 · CÓ ABORT & SEQ GUARD CHỐNG GHI ĐÈ KHI ĐỔI MÃ NHANH) ======
  async function fetchKlines(symbol, interval, limit = 150, signal = undefined) {
    // [BOM #267I P1-6 FIX]: Tuân thủ cầu dao 418/429 dùng chung trên toàn bộ cuộc gọi fetchKlines (chặn loadSymbol bắn 6 REST vào cửa sổ backoff)!
    if (Date.now() < getSharedFapiBackoffUntil()) {
      throw new Error("FAPI_BACKOFF_ACTIVE");
    }
    const url = `${FAPI_BASE}/fapi/v1/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=${limit}`;
    const res = await fetch(url, signal ? { signal } : undefined);
    if (!res.ok) {
      markFapiRateLimit(res.status);
      throw new Error(`HTTP ${res.status}`);
    }
    const raw = await res.json();
    if (!Array.isArray(raw)) throw new Error("Invalid klines");
    return raw.map(k => ({
      time: toVnSec(k[0]),
      open: Number(k[1]),
      high: Number(k[2]),
      low: Number(k[3]),
      close: Number(k[4]),
      volume: Number(k[5]),
      quoteVol: Number(k[7]),
      takerBuyQuote: Number(k[10])
    }));
  }

  async function fetchRecentAggTrades(symbol, mySeq, signal) {
    if (Date.now() < getSharedFapiBackoffUntil()) return;
    try {
      const res = await fetch(`${FAPI_BASE}/fapi/v1/aggTrades?symbol=${encodeURIComponent(symbol)}&limit=500`, signal ? { signal } : undefined);
      if (!res.ok) { markFapiRateLimit(res.status); return; }
      if (mySeq !== state.loadSeq) return;
      const arr = await res.json();
      if (!Array.isArray(arr) || mySeq !== state.loadSeq) return;
      const nowMs = Date.now();
      const seeded = [];
      for (const d of arr) {
        const t = Number(d.T || 0);
        if (nowMs - t > 60000) continue;
        const price = Number(d.p);
        const qty = Number(d.q);
        seeded.push({ t, qty, quoteQty: price * qty, isBuyerMaker: Boolean(d.m), price });
      }
      if (seeded.length && mySeq === state.loadSeq) {
        state.trades60s = seeded;
      }
    } catch (_) {}
  }

  async function fetchOrderbookSnapshot(symbol, mySeq, signal) {
    if (Date.now() < getSharedFapiBackoffUntil()) return;
    try {
      const res = await fetch(`${FAPI_BASE}/fapi/v1/depth?symbol=${encodeURIComponent(symbol)}&limit=20`, signal ? { signal } : undefined);
      if (!res.ok) { markFapiRateLimit(res.status); return; }
      if (mySeq !== state.loadSeq) return;
      const d = await res.json();
      if (!d || mySeq !== state.loadSeq) return;
      const bids = (d.bids || []).map(x => [Number(x[0]), Number(x[1])]);
      const asks = (d.asks || []).map(x => [Number(x[0]), Number(x[1])]);
      if (bids.length && asks.length && mySeq === state.loadSeq) {
        state.orderbook.bids = bids;
        state.orderbook.asks = asks;
        state.orderbook.bestBid = bids[0][0];
        state.orderbook.bestAsk = asks[0][0];
      }
    } catch (_) {}
  }

  async function fetchOpenInterestAndFunding(symbol, mySeq = state.loadSeq, signal = undefined) {
    if (Date.now() < getSharedFapiBackoffUntil()) return;
    try {
      const opts = signal ? { signal } : undefined;
      const [oiHistRes, premRes] = await Promise.all([
        fetch(`${FAPI_BASE}/futures/data/openInterestHist?symbol=${encodeURIComponent(symbol)}&period=5m&limit=13`, opts),
        fetch(`${FAPI_BASE}/fapi/v1/premiumIndex?symbol=${encodeURIComponent(symbol)}`, opts)
      ]);
      if (!oiHistRes.ok) markFapiRateLimit(oiHistRes.status);
      if (!premRes.ok) markFapiRateLimit(premRes.status);
      if (mySeq !== state.loadSeq || normalizePair(symbol) !== state.symbol) return;
      if (oiHistRes.ok) {
        const arr = await oiHistRes.json();
        if (Array.isArray(arr) && arr.length >= 2 && mySeq === state.loadSeq) {
          const prev = Number(arr[arr.length - 2].sumOpenInterestValue || 0);
          const cur = Number(arr[arr.length - 1].sumOpenInterestValue || 0);
          state.oiCurrent = cur;
          state.oiChange5mPct = prev > 0 ? ((cur - prev) / prev) * 100 : 0;
          // [V4.1.2 PRO]: Tính thêm ΔOI 15p (3 nến 5m) & ΔOI 1H (12 nến 5m) từ cùng 1 gói API (0 thêm weight!)
          const idx15 = Math.max(0, arr.length - 4);
          const prev15 = Number(arr[idx15]?.sumOpenInterestValue || 0);
          const prev1h = Number(arr[0]?.sumOpenInterestValue || 0);
          state.oiChange15mPct = prev15 > 0 ? ((cur - prev15) / prev15) * 100 : 0;
          state.oiChange1hPct = (arr.length >= 8 && prev1h > 0) ? ((cur - prev1h) / prev1h) * 100 : 0;
          if (state.klines5m.length >= 2) {
            const cPrev = state.klines5m[state.klines5m.length - 2].close;
            const cCur = state.klines5m[state.klines5m.length - 1].close;
            state.oiPrice5mPct = cPrev > 0 ? ((cCur - cPrev) / cPrev) * 100 : 0;
            const c15Prev = state.klines5m[Math.max(0, state.klines5m.length - 4)].close;
            const c1hPrev = state.klines5m[Math.max(0, state.klines5m.length - 13)].close;
            state.oiPrice15mPct = c15Prev > 0 ? ((cCur - c15Prev) / c15Prev) * 100 : 0;
            state.oiPrice1hPct = c1hPrev > 0 ? ((cCur - c1hPrev) / c1hPrev) * 100 : 0;
          }
        }
      }
      if (premRes.ok) {
        const p = await premRes.json();
        if (p && mySeq === state.loadSeq) {
          state.fundingRate = Number(p.lastFundingRate || 0);
          state.nextFundingTime = Number(p.nextFundingTime || 0);
          if (Number(p.markPrice) > 0 && !state.markPrice) state.markPrice = Number(p.markPrice);
        }
      }
    } catch (_) {}
  }

  // Kéo tường Options thật từ Deribit (CHỈ BTC/ETH — Call Wall bắt buộc >= giá hiện tại, Put Wall bắt buộc <= giá hiện tại!)
  async function fetchDeribitOptions(symbol, mySeq = state.loadSeq, signal = undefined) {
    const base = extractBase(symbol);
    if (base !== "BTC" && base !== "ETH") {
      if (mySeq === state.loadSeq) state.optionsLevels = null;
      return;
    }
    try {
      const res = await fetch(`${DERIBIT_BASE}/get_book_summary_by_currency?currency=${base}&kind=option`, signal ? { signal } : undefined);
      if (!res.ok || mySeq !== state.loadSeq) return;
      const json = await res.json();
      if (mySeq !== state.loadSeq) return;
      const rows = json?.result || [];
      const spot = state.klines1m.length ? state.klines1m[state.klines1m.length - 1].close : state.markPrice;
      if (!rows.length || !spot) return;

      const callByStrike = new Map();
      const putByStrike = new Map();
      for (const r of rows) {
        const parts = String(r.instrument_name || "").split("-");
        if (parts.length < 4) continue;
        const strike = Number(parts[2]);
        const optType = parts[3];
        const oi = Number(r.open_interest || 0);
        if (!Number.isFinite(strike) || oi <= 0) continue;
        if (Math.abs(strike - spot) / spot > 0.15) continue;
        if (optType === "C" && strike >= spot * 0.998) {
          callByStrike.set(strike, (callByStrike.get(strike) || 0) + oi);
        } else if (optType === "P" && strike <= spot * 1.002) {
          putByStrike.set(strike, (putByStrike.get(strike) || 0) + oi);
        }
      }
      let callWall = { strike: 0, oi: 0 };
      let putWall = { strike: 0, oi: 0 };
      callByStrike.forEach((oi, strike) => { if (oi > callWall.oi) callWall = { strike, oi }; });
      putByStrike.forEach((oi, strike) => { if (oi > putWall.oi) putWall = { strike, oi }; });
      if (mySeq === state.loadSeq) {
        state.optionsLevels = (callWall.strike > 0 || putWall.strike > 0)
          ? { currency: base, callWall, putWall, updatedAt: Date.now() }
          : null;
      }
    } catch (_) {
      if (mySeq === state.loadSeq) state.optionsLevels = null;
    }
  }

  // ====== 7. WEBSOCKET REAL-TIME 60FPS (CẬP NHẬT TỪNG TICK NGAY LẬP TỨC NHƯ APP BINANCE) ======
  function closeMainWs() {
    // [BOM #267J P1-6 FIX]: Hủy sạch timer reconnect mồ côi của mainWs/publicWs để không bao giờ ngắt nhầm socket mới khỏe!
    if (state.mainWsReconnectTimer) {
      clearTimeout(state.mainWsReconnectTimer);
      state.mainWsReconnectTimer = null;
    }
    if (state.publicWsReconnectTimer) {
      clearTimeout(state.publicWsReconnectTimer);
      state.publicWsReconnectTimer = null;
    }
    if (state.loadRetryTimer) {
      clearTimeout(state.loadRetryTimer);
      state.loadRetryTimer = null;
    }
    if (state._fastRafId) {
      try {
        if (typeof window.cancelAnimationFrame === "function") window.cancelAnimationFrame(state._fastRafId);
        else clearTimeout(state._fastRafId);
      } catch (_) {}
      state._fastRafId = 0;
    }
    state._pendingFastTick = null;
    if (state.mainWs) {
      try { state.mainWs.onclose = null; state.mainWs.onerror = null; state.mainWs.close(); } catch (_) {}
      state.mainWs = null;
    }
    if (state.publicWs) {
      try { state.publicWs.onclose = null; state.publicWs.onerror = null; state.publicWs.close(); } catch (_) {}
      state.publicWs = null;
    }
  }

  // [V4.1.3 PRO — 60FPS ZERO-LAG FAST-PATH]: Gom luồng @aggTrade/@bookTicker/@kline vào 1 khung hình requestAnimationFrame (~16ms),
  // tách riêng DOM giá (#spCurrentPrice) khỏi canvas nến & deltaHistSeries (chặn đứng lỗi try/catch nuốt giá & bão vẽ 300x/s!).
  function flushFastTickPaint() {
    state._fastRafId = 0;
    const tick = state._pendingFastTick;
    state._pendingFastTick = null;
    if (!tick || !state.activeTab) return;
    const px = Number(tick.price || 0);
    if (Number.isFinite(px) && px > 0) {
      const prevPx = Number(state._lastFastPrice || 0);
      state._lastFastPrice = px;
      state.lastFastTickTs = Date.now();
      try {
        const pxText = fmtPrice(px);
        const elP = document.getElementById("spCurrentPrice");
        if (elP && elP.textContent !== pxText) {
          elP.textContent = pxText;
          if (prevPx > 0 && px !== prevPx) {
            elP.style.color = px > prevPx ? "#34d399" : "#fb7185";
          }
        }
        const elObPx = document.getElementById("spOrderbookLivePx");
        if (elObPx) {
          const obTxt = `Giá khớp hiện tại: ${pxText}`;
          if (elObPx.textContent !== obTxt) elObPx.textContent = obTxt;
        }
      } catch (_) {}
      try { checkPriceAlerts(state.symbol, px); } catch (_) {}
    }
    const candle = tick.candle;
    if (candle && state.chart && state.candleSeries && state.timeframe === tick.tfKey) {
      try {
        state.candleSeries.update({
          time: candle.time,
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close
        });
      } catch (_) {}
      if (state.subpaneMode === "cvd" && state.deltaHistSeries) {
        try {
          const dVal = candleRealDelta(candle, tick.tfKey === "1m");
          state.deltaHistSeries.update({
            time: candle.time,
            value: dVal,
            color: dVal >= 0 ? "rgba(16,185,129,0.72)" : "rgba(244,63,94,0.72)"
          });
        } catch (_) {}
      }
    }
  }

  function pushLiveCandleToChart(tfKey, candle, overridePrice = 0) {
    const px = Number(overridePrice || (candle && candle.close) || 0);
    const keepCandle = (candle && state.timeframe === tfKey)
      ? candle
      : (state._pendingFastTick && state._pendingFastTick.tfKey === state.timeframe ? state._pendingFastTick.candle : null);
    state._pendingFastTick = {
      tfKey: keepCandle ? state.timeframe : tfKey,
      candle: keepCandle,
      price: px > 0 ? px : (state._pendingFastTick?.price || 0)
    };
    if (!state._fastRafId) {
      if (typeof window.requestAnimationFrame === "function") {
        state._fastRafId = window.requestAnimationFrame(flushFastTickPaint);
      } else {
        state._fastRafId = setTimeout(flushFastTickPaint, 16);
      }
    }
  }

  function connectMainWs(symbol, mySeq) {
    closeMainWs();
    const lower = normalizePair(symbol).toLowerCase();
    const marketStreams = [
      `${lower}@aggTrade`,
      `${lower}@kline_1m`,
      `${lower}@kline_5m`,
      `${lower}@kline_15m`,
      `${lower}@markPrice@1s`
    ].join("/");
    const publicStreams = [
      `${lower}@bookTicker`,
      `${lower}@depth20@100ms`
    ].join("/");

    const handleWsMessage = (ev, wsRef) => {
      if (mySeq !== state.loadSeq || normalizePair(symbol) !== state.symbol) {
        try { wsRef.close(); } catch (_) {}
        return;
      }
      try {
        if (state.streamStatus !== "🟢 Trực tiếp Binance 60fps") {
          state.streamStatus = "🟢 Trực tiếp Binance 60fps";
        }
        const msg = JSON.parse(ev.data);
        const stream = msg.stream || "";
        const d = msg.data;
        if (!d) return;

        if (stream.endsWith("@aggTrade")) {
          const nowMs = Date.now();
          state.lastKlineMsgTs = nowMs;
          state.lastAggTradeTs = nowMs;
          const price = Number(d.p);
          const qty = Number(d.q);
          const quoteQty = price * qty;
          const t = Number(d.T || nowMs);
          const isBuyerMaker = Boolean(d.m);
          state.trades60s.push({ t, qty, quoteQty, isBuyerMaker, price });
          if (state.trades60s.length > 2500) state.trades60s.splice(0, state.trades60s.length - 2000);
          const vnSec = toVnSec(t);
          const minBucket = Math.floor(vnSec / 60) * 60;
          state.cvdSeries1mSymbol = state.symbol;
          state.cvdSeries1m.set(minBucket, (state.cvdSeries1m.get(minBucket) || 0) + (isBuyerMaker ? -quoteQty : quoteQty));
          if (state.cvdSeries1m.size > 240) {
            const oldestKey = state.cvdSeries1m.keys().next().value;
            if (oldestKey !== undefined) state.cvdSeries1m.delete(oldestKey);
          }
          // [V4.1.1 PRO P0-2 + V4.1.3 FAST-PATH]: Cập nhật nến 1m/5m/15m & đẩy rAF 60fps tách riêng DOM giá!
          const updateTfLive = (arr, tfKey, tfSec) => {
            if (!arr.length) return;
            const bTime = Math.floor(vnSec / tfSec) * tfSec;
            const cur = arr[arr.length - 1];
            if (bTime < cur.time) return;
            if (bTime > cur.time) {
              arr.push({ time: bTime, open: price, high: price, low: price, close: price, volume: qty, quoteVol: quoteQty, takerBuyQuote: isBuyerMaker ? 0 : quoteQty });
              if (arr.length > 180) arr.shift();
            } else {
              cur.close = price;
              if (price > cur.high) cur.high = price;
              if (price < cur.low) cur.low = price;
            }
            if (state.timeframe === tfKey) pushLiveCandleToChart(tfKey, arr[arr.length - 1], price);
          };
          state.markPrice = price;
          updateTfLive(state.klines1m, "1m", 60);
          updateTfLive(state.klines5m, "5m", 300);
          updateTfLive(state.klines15m, "15m", 900);
          // Đảm bảo giá header luôn cập nhật tức thì kể cả khi klines đang nạp hoặc bTime nhỏ hơn cur.time
          pushLiveCandleToChart(state.timeframe, null, price);
        } else if (stream.endsWith("@bookTicker")) {
          const bidPx = Number(d.b || 0);
          const askPx = Number(d.a || 0);
          if (bidPx > 0 && askPx > 0) {
            state.orderbook.bestBid = bidPx;
            state.orderbook.bestAsk = askPx;
            // Với coin ít giao dịch (>600ms chưa có @aggTrade), giữ nhịp giá tươi theo mid Best Bid/Ask
            if ((Date.now() - (state.lastAggTradeTs || 0)) > 600) {
              const midPx = (bidPx + askPx) * 0.5;
              state.markPrice = midPx;
              pushLiveCandleToChart(state.timeframe, null, midPx);
            }
          }
        } else if (stream.includes("@kline_")) {
          state.lastKlineMsgTs = Date.now();
          const k = d.k;
          if (!k) return;
          const candle = {
            time: toVnSec(k.t),
            open: Number(k.o),
            high: Number(k.h),
            low: Number(k.l),
            close: Number(k.c),
            volume: Number(k.v),
            quoteVol: Number(k.q),
            takerBuyQuote: Number(k.Q)
          };
          const tfKey = stream.endsWith("@kline_1m") ? "1m" : (stream.endsWith("@kline_5m") ? "5m" : "15m");
          const targetArr = tfKey === "1m" ? state.klines1m : (tfKey === "5m" ? state.klines5m : state.klines15m);
          upsertSortedCandle(targetArr, candle, 180);
          const newest = targetArr.length ? targetArr[targetArr.length - 1] : candle;
          // [V4.1.3 PRO AUDIT FIX]: Không để gói @kline_* trễ 100-250ms giật lùi giá mới hơn vừa nhận từ @aggTrade!
          const aggFresh = (Date.now() - (state.lastAggTradeTs || 0)) < 1200 && state._lastFastPrice > 0;
          if (aggFresh && candle.time >= newest.time) {
            newest.close = state._lastFastPrice;
            if (state._lastFastPrice > newest.high) newest.high = state._lastFastPrice;
            if (state._lastFastPrice < newest.low) newest.low = state._lastFastPrice;
          }
          if (tfKey === "1m" && !aggFresh) state.markPrice = newest.close;
          if (candle.time >= newest.time) pushLiveCandleToChart(tfKey, newest, aggFresh ? state._lastFastPrice : newest.close);
        } else if (stream.includes("@depth20")) {
          const bids = (d.b || []).map(x => [Number(x[0]), Number(x[1])]);
          const asks = (d.a || []).map(x => [Number(x[0]), Number(x[1])]);
          if (bids.length && asks.length) {
            const newTopBid = bids.reduce((m, x) => (x[0] * x[1] > m.usd ? { price: x[0], usd: x[0] * x[1] } : m), { price: 0, usd: 0 });
            const newTopAsk = asks.reduce((m, x) => (x[0] * x[1] > m.usd ? { price: x[0], usd: x[0] * x[1] } : m), { price: 0, usd: 0 });
            const prevBid = state.orderbook.prevTopBidWall;
            const prevAsk = state.orderbook.prevTopAskWall;
            if (prevBid && prevBid.usd > 150000 && newTopBid.usd < prevBid.usd * 0.40) {
              state.orderbook.wallEvent = `Tường Mua lớn (${fmtCompactUsd(prevBid.usd)} tại ${fmtPrice(prevBid.price)}) vừa bị rút!`;
              state.orderbook.wallEventTs = Date.now();
            } else if (prevAsk && prevAsk.usd > 150000 && newTopAsk.usd < prevAsk.usd * 0.40) {
              state.orderbook.wallEvent = `Tường Bán lớn (${fmtCompactUsd(prevAsk.usd)} tại ${fmtPrice(prevAsk.price)}) vừa bị rút!`;
              state.orderbook.wallEventTs = Date.now();
            }
            state.orderbook.prevTopBidWall = newTopBid;
            state.orderbook.prevTopAskWall = newTopAsk;
            state.orderbook.bids = bids;
            state.orderbook.asks = asks;
            state.orderbook.bestBid = bids[0][0];
            state.orderbook.bestAsk = asks[0][0];
          }
        } else if (stream.includes("@markPrice")) {
          if (d.r !== undefined) state.fundingRate = Number(d.r);
          if (d.T !== undefined) state.nextFundingTime = Number(d.T);
        }
      } catch (_) {}
    };

    const openPublicWs = () => {
      if (state.publicWsReconnectTimer) {
        clearTimeout(state.publicWsReconnectTimer);
        state.publicWsReconnectTimer = null;
      }
      if (state.publicWs) {
        try { state.publicWs.onclose = null; state.publicWs.onerror = null; state.publicWs.close(); } catch (_) {}
        state.publicWs = null;
      }
      try {
        // [BOM #267I P1-7 + BOM #267J P1-6 FIX]: Ghi mốc bắt tay CONNECTING + lưu timer handle + exponential backoff (2.5s -> 20s)!
        state.publicWsConnectStartTs = Date.now();
        const pws = new WebSocket(WS_PUBLIC_BASE + publicStreams);
        state.publicWs = pws;
        pws.onopen = () => {
          if (mySeq !== state.loadSeq) { try { pws.close(); } catch (_) {} return; }
          state.publicWsReconnectDelayMs = 2500;
        };
        pws.onmessage = (ev) => handleWsMessage(ev, pws);
        pws.onclose = () => {
          if (state.publicWs !== pws) return;
          state.publicWs = null;
          if (state.activeTab && !state.unsupportedSymbol && mySeq === state.loadSeq && state.symbol === normalizePair(symbol)) {
            const pDelay = Math.min(20000, Number(state.publicWsReconnectDelayMs || 2500));
            state.publicWsReconnectDelayMs = Math.min(20000, Math.round(pDelay * 1.6));
            const waitMs = Math.max(pDelay, Math.max(0, getSharedFapiBackoffUntil() - Date.now()));
            if (state.publicWsReconnectTimer) clearTimeout(state.publicWsReconnectTimer);
            state.publicWsReconnectTimer = setTimeout(() => {
              state.publicWsReconnectTimer = null;
              if (state.activeTab && mySeq === state.loadSeq && state.symbol === normalizePair(symbol)) openPublicWs();
            }, Math.min(waitMs, 30000));
          }
        };
      } catch (_) {}
    };

    try {
      if (state.mainWsReconnectTimer) {
        clearTimeout(state.mainWsReconnectTimer);
        state.mainWsReconnectTimer = null;
      }
      state.mainWsConnectStartTs = Date.now();
      state.lastMainWsEnsureTs = Date.now();
      const ws = new WebSocket(WS_MARKET_BASE + marketStreams);
      state.mainWs = ws;
      ws.onopen = () => {
        if (mySeq !== state.loadSeq) { try { ws.close(); } catch (_) {} return; }
        state.mainWsReconnectDelayMs = 2500;
        state.streamStatus = "🟢 Trực tiếp Binance 60fps";
      };
      ws.onmessage = (ev) => handleWsMessage(ev, ws);
      ws.onerror = () => {
        if (mySeq === state.loadSeq) state.streamStatus = "🟡 Đang tự nối lại luồng trực tiếp...";
      };
      ws.onclose = () => {
        if (state.mainWs !== ws) return;
        state.mainWs = null;
        if (state.activeTab && !state.unsupportedSymbol && mySeq === state.loadSeq) {
          state.streamStatus = "🟡 Đang tự nối lại luồng trực tiếp...";
          const mDelay = Math.min(20000, Number(state.mainWsReconnectDelayMs || 2500));
          state.mainWsReconnectDelayMs = Math.min(20000, Math.round(mDelay * 1.6));
          const waitMs = Math.max(mDelay, Math.max(0, getSharedFapiBackoffUntil() - Date.now()));
          if (state.mainWsReconnectTimer) clearTimeout(state.mainWsReconnectTimer);
          state.mainWsReconnectTimer = setTimeout(() => {
            state.mainWsReconnectTimer = null;
            if (state.activeTab && mySeq === state.loadSeq && state.symbol === normalizePair(symbol)) connectMainWs(symbol, mySeq);
          }, Math.min(waitMs, 30000));
        }
      };
    } catch (_) {}
    openPublicWs();
  }

  function ensureBtcLeaderStream(forceReconnect = false) {
    const now = Date.now();
    // [BOM #267H P1-WEB + BOM #267J P1-5 FIX]: Không giết socket đang CONNECTING (readyState === 0 < 10s), chống bão reconnect & tuân thủ cầu dao 418/429 dùng chung!
    if (!forceReconnect && state.btcWs && state.btcWs.readyState <= 1) return;
    if (forceReconnect && state.btcWs && state.btcWs.readyState === 0 && (now - Number(state.btcConnectStartTs || 0)) < 10000) return;
    if (state.btcReconnectTimer) {
      clearTimeout(state.btcReconnectTimer);
      state.btcReconnectTimer = null;
    }
    if (state.btcWs) {
      try { state.btcWs.onclose = null; state.btcWs.onerror = null; state.btcWs.close(); } catch (_) {}
      state.btcWs = null;
    }
    state.lastBtcEnsureTs = now;
    state.btcConnectStartTs = now;
    if (now >= getSharedFapiBackoffUntil() && (now - Number(state.lastBtcRestSeedTs || 0)) >= 15000) {
      state.lastBtcRestSeedTs = now;
      Promise.all([
        fetchKlines("BTCUSDT", "1m", 150),
        fetchKlines("BTCUSDT", "5m", 120),
        fetchKlines("BTCUSDT", "15m", 120),
        fetchKlines("BTCUSDT", "1h", 120)
      ]).then(([k1, k5, k15, k1h]) => {
        if (Array.isArray(k1) && k1.length) state.btc.klines1m = k1;
        if (Array.isArray(k5) && k5.length) state.btc.klines5m = k5;
        if (Array.isArray(k15) && k15.length) state.btc.klines15m = k15;
        if (Array.isArray(k1h) && k1h.length) state.btc.klines1h = k1h;
        state.btc.lastMsgTs = Date.now();
        updateBtcStats();
      }).catch(() => {});
    }
    try {
      const ws = new WebSocket(`${WS_MARKET_BASE}btcusdt@kline_1m/btcusdt@kline_5m/btcusdt@kline_15m/btcusdt@kline_1h`);
      state.btcWs = ws;
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          const stream = msg?.stream || "";
          const k = msg?.data?.k;
          if (!k) return;
          const candle = { time: toVnSec(k.t), open: Number(k.o), high: Number(k.h), low: Number(k.l), close: Number(k.c), volume: Number(k.v) };
          const targetArr = stream.endsWith("@kline_1h")
            ? state.btc.klines1h
            : (stream.endsWith("@kline_15m")
              ? state.btc.klines15m
              : (stream.endsWith("@kline_5m") ? state.btc.klines5m : state.btc.klines1m));
          upsertSortedCandle(targetArr, candle, 160);
          if (stream.endsWith("@kline_1m")) {
            state.btc.lastMsgTs = Date.now();
            state.btcReconnectDelayMs = 2500;
            updateBtcStats();
          }
        } catch (_) {}
      };
      const scheduleBtcReconnect = () => {
        if (state.btcWs !== ws) return;
        state.btcWs = null;
        const _boWait = Math.max(0, getSharedFapiBackoffUntil() - Date.now());
        const delay = Math.max(_boWait, Math.min(20000, Number(state.btcReconnectDelayMs || 2500)));
        state.btcReconnectDelayMs = Math.min(20000, Math.round(Math.min(20000, Number(state.btcReconnectDelayMs || 2500)) * 1.6));
        if (state.btcReconnectTimer) clearTimeout(state.btcReconnectTimer);
        state.btcReconnectTimer = setTimeout(() => {
          state.btcReconnectTimer = null;
          if (state.activeTab && !(typeof document !== "undefined" && document.hidden)) {
            ensureBtcLeaderStream(true);
          }
        }, delay);
      };
      ws.onerror = () => { try { ws.close(); } catch (_) {} };
      ws.onclose = scheduleBtcReconnect;
    } catch (_) {}
  }

  function updateBtcStats() {
    const arr = state.btc.klines1m;
    if (!arr.length) return;
    const cur = arr[arr.length - 1];
    state.btc.price = cur.close;
    state.btc.chg1m = cur.open > 0 ? ((cur.close - cur.open) / cur.open) * 100 : 0;
    const ref3 = arr[Math.max(0, arr.length - 4)];
    state.btc.chg3m = ref3.open > 0 ? ((cur.close - ref3.open) / ref3.open) * 100 : 0;
    const ref5 = arr[Math.max(0, arr.length - 6)];
    state.btc.chg5m = ref5.open > 0 ? ((cur.close - ref5.open) / ref5.open) * 100 : 0;
    const ref15 = arr[Math.max(0, arr.length - 16)];
    state.btc.chg15m = ref15.open > 0 ? ((cur.close - ref15.open) / ref15.open) * 100 : 0;
  }

  // ====== 8. KHAY CANH NHANH: TÁCH RIÊNG TOP BOT PC2 VÀ DANH SÁCH MÃ ĐÃ GHIM ======
  function getAllScanPairs() {
    const out = [];
    const seen = new Set();
    const pushPair = (raw) => {
      const p = normalizePair(raw);
      if (p && !seen.has(p)) { seen.add(p); out.push(p); }
    };
    (state.radarCandidates || []).slice(0, 4).forEach(c => pushPair(c.symbol));
    (state.pinnedSymbols || []).forEach(pushPair);
    (state.openPositions || []).forEach(p => pushPair(p.symbol));
    return out.slice(0, 12);
  }

  async function fetchOrderbookRaw(symbol) {
    if (Date.now() < getSharedFapiBackoffUntil()) {
      return { bids: [], asks: [], bestBid: 0, bestAsk: 0, wallEvent: null };
    }
    try {
      const res = await fetch(`${FAPI_BASE}/fapi/v1/depth?symbol=${encodeURIComponent(symbol)}&limit=20`);
      if (!res.ok) {
        markFapiRateLimit(res.status);
        return { bids: [], asks: [], bestBid: 0, bestAsk: 0, wallEvent: null };
      }
      const d = await res.json();
      const bids = (d?.bids || []).map(x => [Number(x[0]), Number(x[1])]);
      const asks = (d?.asks || []).map(x => [Number(x[0]), Number(x[1])]);
      return {
        bids,
        asks,
        bestBid: bids.length ? bids[0][0] : 0,
        bestAsk: asks.length ? asks[0][0] : 0,
        wallEvent: null
      };
    } catch (_) {
      return { bids: [], asks: [], bestBid: 0, bestAsk: 0, wallEvent: null };
    }
  }

  // [BOM #267H P2-WEB-3 FIX]: Đồng bộ cache hit length > 0 cho coin mới niêm yết, fail-open try/catch & chặn phình Map <= 64!
  async function fetchCached5mKlines(pair) {
    const now = Date.now();
    const cached = state.watchK5mCache.get(pair);
    if (cached && (now - cached.ts) < 60000 && Array.isArray(cached.data) && cached.data.length > 0) {
      return cached.data;
    }
    try {
      const k5m = await fetchKlines(pair, "5m", 60);
      if (Array.isArray(k5m) && k5m.length) {
        state.watchK5mCache.set(pair, { ts: now, data: k5m });
        if (state.watchK5mCache.size > 64) {
          for (const [kOld, vOld] of state.watchK5mCache.entries()) {
            if (state.watchK5mCache.size <= 64) break;
            if (!vOld || (now - vOld.ts) >= 60000 || state.watchK5mCache.size > 64) {
              state.watchK5mCache.delete(kOld);
            }
          }
        }
        return k5m;
      }
      return cached?.data || [];
    } catch (_) {
      return cached?.data || [];
    }
  }

  async function fetchCached1hKlines(pair) {
    const now = Date.now();
    const cached = state.watchK1hCache.get(pair);
    if (cached && (now - cached.ts) < 300000 && Array.isArray(cached.data) && cached.data.length > 0) {
      return cached.data;
    }
    try {
      const k1h = await fetchKlines(pair, "1h", 220);
      if (Array.isArray(k1h) && k1h.length) {
        state.watchK1hCache.set(pair, { ts: now, data: k1h });
        if (state.watchK1hCache.size > 64) {
          for (const [kOld, vOld] of state.watchK1hCache.entries()) {
            if (state.watchK1hCache.size <= 64) break;
            if (!vOld || (now - vOld.ts) >= 300000 || state.watchK1hCache.size > 64) {
              state.watchK1hCache.delete(kOld);
            }
          }
        }
        return k1h;
      }
      return cached?.data || [];
    } catch (_) {
      return cached?.data || [];
    }
  }

  // [BOM #267F P1-7 + BOM #267G P2-4/P2-5 FIX]: Chấp nhận cache hit cho coin mới (<51 nến 4H), fail-open try/catch riêng & chặn phình Map <= 64!
  async function fetchCached4hKlines(pair) {
    const now = Date.now();
    const cached = state.watchK4hCache.get(pair);
    if (cached && (now - cached.ts) < 900000 && Array.isArray(cached.data) && cached.data.length > 0) {
      return cached.data;
    }
    try {
      const k4h = await fetchKlines(pair, "4h", 220);
      if (Array.isArray(k4h) && k4h.length) {
        state.watchK4hCache.set(pair, { ts: now, data: k4h });
        if (state.watchK4hCache.size > 64) {
          for (const [kOld, vOld] of state.watchK4hCache.entries()) {
            if (state.watchK4hCache.size <= 64) break;
            if (!vOld || (now - vOld.ts) >= 900000 || state.watchK4hCache.size > 64) {
              state.watchK4hCache.delete(kOld);
            }
          }
        }
        return k4h;
      }
      return cached?.data || [];
    } catch (_) {
      return cached?.data || [];
    }
  }

  async function fetchCachedFunding(pair) {
    const now = Date.now();
    const cached = state.watchFundingCache.get(pair);
    if (cached && (now - cached.ts) < 60000) {
      return cached;
    }
    if (now < getSharedFapiBackoffUntil()) {
      return cached || { fundingRate: 0, nextFundingTime: 0 };
    }
    try {
      const res = await fetch(`${FAPI_BASE}/fapi/v1/premiumIndex?symbol=${encodeURIComponent(pair)}`);
      if (!res.ok) {
        markFapiRateLimit(res.status);
        return cached || { fundingRate: 0, nextFundingTime: 0 };
      }
      const d = await res.json();
      const item = {
        ts: now,
        fundingRate: Number(d?.lastFundingRate || 0),
        nextFundingTime: Number(d?.nextFundingTime || 0)
      };
      state.watchFundingCache.set(pair, item);
      // [BOM #267I P2-2 FIX]: Chặn phình watchFundingCache <= 64 đồng bộ với watchK5m/1h/4hCache!
      if (state.watchFundingCache.size > 64) {
        for (const [kOld, vOld] of state.watchFundingCache.entries()) {
          if (state.watchFundingCache.size <= 64) break;
          if (!vOld || (now - vOld.ts) >= 60000 || state.watchFundingCache.size > 64) {
            state.watchFundingCache.delete(kOld);
          }
        }
      }
      return item;
    } catch (_) {
      return cached || { fundingRate: 0, nextFundingTime: 0 };
    }
  }

  // [V4.1.3 PRO + V4.1.19 PRO 418/429 GUARD + BOM #267Y P1-4 FIX]: Quét Watchlist xoay vòng giãn nhịp (1 mã/3s), tự tạm nghỉ khi tab Chrome bị ẩn (document.hidden) & tự dừng 120s nếu Binance báo 418/429!
  async function scanWatchlistOnce() {
    if (!state.activeTab || !state.autoWatchEnabled || state.isScanningWatchlist) return;
    if (typeof document !== "undefined" && document.hidden) return;
    if (Date.now() < getSharedFapiBackoffUntil()) return;
    const allPairs = getAllScanPairs().filter(p => p && p !== state.symbol);
    if (!allPairs.length) return;
    state.isScanningWatchlist = true;
    try {
      const idx = state._watchScanCursor % allPairs.length;
      state._watchScanCursor = (idx + 1) % allPairs.length;
      const batch = [allPairs[idx]];
      for (const pair of batch) {
      try {
        // [V4.1.1 PRO + BOM #267F P1-7 FIX]: Quét ngầm lấy ĐỦ 1m + 5m + 15m + 1h + 4h (cache 15p) + Funding + Depth20 để WARN_COUNTER_EMA200_4H & Smart H4 khớp 1-1 PC2!
        const [k15, k5, k1, obSnap, k1h, k4h, fundSnap] = await Promise.all([
          fetchKlines(pair, "15m", 120),
          fetchCached5mKlines(pair),
          fetchKlines(pair, "1m", 60),
          fetchOrderbookRaw(pair),
          fetchCached1hKlines(pair),
          fetchCached4hKlines(pair),
          fetchCachedFunding(pair)
        ]);
        if (!k15.length || !k1.length) continue;
        const a = evaluateSixPointCore({
          symbol: pair,
          k1m: k1,
          k5m: k5,
          k15m: k15,
          k1h: k1h,
          k4h: k4h,
          orderbook: obSnap,
          trades60s: [],
          markPrice: k1[k1.length - 1].close,
          oiChange5mPct: 0,
          oiPrice5mPct: 0,
          fundingRate: fundSnap?.fundingRate || 0,
          nextFundingTime: fundSnap?.nextFundingTime || 0
        });
        if (!a) continue;

        const readySide = (a.longScore >= state.minScoreThreshold && a.bullPower >= state.minPowerThreshold && a.shortScore <= 4 && !a.isLowAtrChopLong && !a.vetoStructLong && !a.vetoCvdLong && !a.belowAll3Vwap && !a.isAtrBomb && !isCounterBtcFlashBlocked(pair, "LONG"))
          ? "LONG"
          : ((a.shortScore >= state.minScoreThreshold && a.bearPower >= state.minPowerThreshold && a.longScore <= 4 && !a.isLowAtrChopShort && !a.vetoStructShort && !a.vetoCvdShort && !a.aboveAll3Vwap && !a.isAtrBomb && !isCounterBtcFlashBlocked(pair, "SHORT")) ? "SHORT" : "WAIT");

        state.watchScores.set(pair, {
          price: a.price,
          longScore: a.longScore,
          shortScore: a.shortScore,
          bullPower: a.bullPower,
          bearPower: a.bearPower,
          assetBadge: a.profile.shortBadge,
          entryLightCode: a.vwap3tf?.entryLight?.code || "",
          readySide
        });

        // Cập nhật kết quả Nhật ký kiểm chứng cho mã này
        updateVerificationOutcomesForSymbol(pair, a.price);

        if (!a.isTwinWick && !a.isAtrBomb) {
          if (a.longScore >= 5 && a.bullPower >= 62 && a.longScore > a.shortScore && !a.isLowAtrChopLong && !a.vetoStructLong && !a.vetoCvdLong && !a.belowAll3Vwap && !isCounterBtcFlashBlocked(pair, "LONG")) {
            recordVerificationSignal(pair, "LONG", { price: a.price, assetBadge: a.profile.shortBadge, score: a.longScore, powerPct: a.bullPower, plan: a.longPlan, profile: a.profile }, false);
          } else if (a.shortScore >= 5 && a.bearPower >= 62 && a.shortScore > a.longScore && !a.isLowAtrChopShort && !a.vetoStructShort && !a.vetoCvdShort && !a.aboveAll3Vwap && !isCounterBtcFlashBlocked(pair, "SHORT")) {
            recordVerificationSignal(pair, "SHORT", { price: a.price, assetBadge: a.profile.shortBadge, score: a.shortScore, powerPct: a.bearPower, plan: a.shortPlan, profile: a.profile }, false);
          }
          const allowLong = state.autoSideFilter === "BOTH" || state.autoSideFilter === "LONG";
          const allowShort = state.autoSideFilter === "BOTH" || state.autoSideFilter === "SHORT";
          if (allowLong && a.longScore >= state.minScoreThreshold && a.bullPower >= state.minPowerThreshold && a.shortScore <= 4 && !a.isLowAtrChopLong && !a.vetoStructLong && !a.vetoCvdLong && !a.belowAll3Vwap && !isCounterBtcFlashBlocked(pair, "LONG")) {
            triggerAlertAndAutoEntry(pair, "LONG", { price: a.price, assetBadge: a.profile.shortBadge, score: a.longScore, powerPct: a.bullPower, plan: a.longPlan, autoSlPct: a.autoSlPct, profile: a.profile, analysis: a, hasRedTrap: hasBlockingTrapForSide(a.redTraps, "LONG") });
          } else if (allowShort && a.shortScore >= state.minScoreThreshold && a.bearPower >= state.minPowerThreshold && a.longScore <= 4 && !a.isLowAtrChopShort && !a.vetoStructShort && !a.vetoCvdShort && !a.aboveAll3Vwap && !isCounterBtcFlashBlocked(pair, "SHORT")) {
            triggerAlertAndAutoEntry(pair, "SHORT", { price: a.price, assetBadge: a.profile.shortBadge, score: a.shortScore, powerPct: a.bearPower, plan: a.shortPlan, autoSlPct: a.autoSlPct, profile: a.profile, analysis: a, hasRedTrap: hasBlockingTrapForSide(a.redTraps, "SHORT") });
          }
        }
      } catch (_) {}
    }
    renderWatchlistBar();
    } finally {
      state.isScanningWatchlist = false;
    }
  }

  // Watchdog chống đơ nến khi chuyển sang tab Binance rồi quay lại hoặc WS bị treo âm thầm!
  async function resyncStaleCandlesIfNeeded(forceNow = false) {
    // [BOM #267Z P1-4 + P2-4 FIX]: Tạm nghỉ hoàn toàn khi tab Chrome ẩn (không forceNow) và không chạy đè khi đang loadSymbol!
    if (!state.activeTab || state.unsupportedSymbol) return;
    if (!forceNow && typeof document !== "undefined" && document.hidden) return;
    if (state.isLoadingSymbol || state.loadedSymbol !== state.symbol) return;
    const now = Date.now();
    const inFapiBackoff = now < getSharedFapiBackoffUntil();
    if (inFapiBackoff) return;
    // [BOM #267Z P1-5 FIX]: Nếu ẩn tab / rớt kết nối > 25 phút, nạp mới hoàn toàn loadSymbol() để không tạo lỗ hổng thiếu nến 1m làm méo EMA/VWAP/SuperTrend/CVD!
    const _rawStale267z = state.lastKlineMsgTs ? (now - Number(state.lastKlineMsgTs)) : 0;
    if (_rawStale267z > 25 * 60 * 1000) {
      state.lastLiveResyncTs = now;
      loadSymbol(state.symbol);
      return;
    }
    // [V3.0.3 PRO + BOM #267H/J P1-6 FIX]: Hồi sinh luồng BTC 1m nếu rớt WS hoặc treo > 15s,
    // tôn trọng btcReconnectTimer exponential backoff & không giết socket đang CONNECTING!
    const btcStaleMs = now - Number(state.btc.lastMsgTs || 0);
    const btcConnecting = Boolean(state.btcWs && state.btcWs.readyState === 0);
    const btcConnectHung = btcConnecting && (now - Number(state.btcConnectStartTs || 0)) >= 10000;
    const btcNeedsReconnect = !state.btcWs || state.btcWs.readyState > 1 || btcConnectHung || (state.btcWs.readyState === 1 && btcStaleMs > 15000);
    if (btcNeedsReconnect && !state.btcReconnectTimer && (now - Number(state.lastBtcEnsureTs || 0)) >= 5000) {
      ensureBtcLeaderStream(true);
    }
    // [V4.1.1 PRO P1-5 FIX]: Làm mới định kỳ klines1h (60 nến) mỗi 10 phút để h1Trend & PDH/PDL luôn tươi khi treo tab lâu!
    if (state.loadedSymbol === state.symbol && (now - Number(state.lastK1hRefreshTs || 0)) > 600000) {
      state.lastK1hRefreshTs = now;
      const sym1h = state.symbol;
      const seq1h = state.loadSeq;
      fetchKlines(sym1h, "1h", 220).then(k1hFresh => {
        if (seq1h === state.loadSeq && sym1h === state.symbol && Array.isArray(k1hFresh) && k1hFresh.length) {
          state.klines1h = k1hFresh;
        }
      }).catch(() => {});
      fetchKlines(sym1h, "4h", 220).then(k4hFresh => {
        if (seq1h === state.loadSeq && sym1h === state.symbol && Array.isArray(k4hFresh) && k4hFresh.length) {
          state.klines4h = k4hFresh;
        }
      }).catch(() => {});
    }
    const staleMs = now - (state.lastKlineMsgTs || 0);
    if (!forceNow && staleMs < 4500) return;
    if (now - (state.lastLiveResyncTs || 0) < 2500) return;
    state.lastLiveResyncTs = now;

    const mySeq = state.loadSeq;
    const sym = state.symbol;
    try {
      const [k1, k5, k15] = await Promise.all([
        fetchKlines(sym, "1m", 30),
        fetchKlines(sym, "5m", 20),
        fetchKlines(sym, "15m", 20)
      ]);
      if (mySeq !== state.loadSeq || sym !== state.symbol) return;

      const mergeCandles = (arr, fresh) => {
        if (!fresh.length) return;
        const map = new Map(arr.map(c => [c.time, c]));
        for (const f of fresh) map.set(f.time, f);
        const merged = Array.from(map.values()).sort((a, b) => a.time - b.time);
        arr.splice(0, arr.length, ...merged.slice(-180));
      };
      mergeCandles(state.klines1m, k1);
      mergeCandles(state.klines5m, k5);
      mergeCandles(state.klines15m, k15);
      if (state.klines1m.length) state.markPrice = state.klines1m[state.klines1m.length - 1].close;
      state.lastKlineMsgTs = Date.now();

      await Promise.all([
        fetchRecentAggTrades(sym, mySeq),
        fetchOrderbookSnapshot(sym, mySeq)
      ]);
      if (mySeq !== state.loadSeq) return;
      // [BOM #267I P1-7 + BOM #267J P1-6 FIX]: Không cắt ngang mainWs/publicWs đang CONNECTING (<10s) và tôn trọng reconnect timer backoff!
      const _nowWs267i = Date.now();
      const _mainConn = Boolean(state.mainWs && state.mainWs.readyState === 0);
      const _pubConn = Boolean(state.publicWs && state.publicWs.readyState === 0);
      const _mainHung = _mainConn && (_nowWs267i - Number(state.mainWsConnectStartTs || 0)) >= 10000;
      const _pubHung = _pubConn && (_nowWs267i - Number(state.publicWsConnectStartTs || 0)) >= 10000;
      const _mainBad = !state.mainWs || state.mainWs.readyState > 1 || _mainHung || (state.mainWs.readyState === 1 && staleMs > 12000);
      const _pubBad = !state.publicWs || state.publicWs.readyState > 1 || _pubHung;
      const _wsTimerPending = Boolean(state.mainWsReconnectTimer || state.publicWsReconnectTimer);
      if ((_mainBad || _pubBad) && !_wsTimerPending && (_nowWs267i - Number(state.lastMainWsEnsureTs || 0)) >= 5000) {
        connectMainWs(sym, mySeq);
      }
      // [V2.5 FIX]: Giữ nguyên đúng vùng biểu đồ người dùng đang kéo xem (preserveViewport=true), KHÔNG giật ngược!
      renderUI(true, true);
    } catch (_) {}
  }

  // ====== 9. BIỂU ĐỒ CHUẨN TRADINGVIEW (UTC+7 · THẬP PHÂN ĐỘNG · ĐỒNG BỘ 2 TRỤC · 0 CHỒNG CHÉO) ======
  function initChartsIfNeeded() {
    const mainEl = document.getElementById("spMainChart");
    const cvdEl = document.getElementById("spCvdChart");
    if (!mainEl || !cvdEl || !window.LightweightCharts) return;
    if (state.chart) {
      if (mainEl.clientWidth > 50) state.chart.applyOptions({ width: mainEl.clientWidth });
      if (cvdEl.clientWidth > 50) state.cvdChart.applyOptions({ width: cvdEl.clientWidth });
      return;
    }

    const LWC = window.LightweightCharts;
    const commonOpts = {
      layout: { background: { color: "#090d16" }, textColor: "#9ca3af", fontFamily: "'JetBrains Mono', monospace", fontSize: 11 },
      grid: { vertLines: { color: "rgba(255,255,255,0.04)" }, horzLines: { color: "rgba(255,255,255,0.04)" } },
      crosshair: { mode: 0 },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.12)", minimumWidth: 86, scaleMargins: { top: 0.08, bottom: 0.08 } },
      timeScale: { borderColor: "rgba(255,255,255,0.12)", timeVisible: true, secondsVisible: false, rightOffset: 10, barSpacing: 8 }
    };

    const initMainH = state.layoutPrefs?.mainH || 335;
    const initCvdH = state.layoutPrefs?.cvdH || 125;
    mainEl.style.height = `${initMainH}px`;
    cvdEl.style.height = `${initCvdH}px`;

    state.chart = LWC.createChart(mainEl, { ...commonOpts, width: mainEl.clientWidth || 780, height: initMainH });
    state.candleSeries = state.chart.addCandlestickSeries({
      upColor: "#10b981", downColor: "#f43f5e",
      borderUpColor: "#10b981", borderDownColor: "#f43f5e",
      wickUpColor: "#10b981", wickDownColor: "#f43f5e"
    });
    // Đặt lastValueVisible: false trên các đường phụ để KHÔNG bao giờ chồng chữ đè lên nến bên phải!
    state.vwapSeries = state.chart.addLineSeries({ color: "#fbbf24", lineWidth: 2, lastValueVisible: false, priceLineVisible: false });
    state.vwapUpperSeries = state.chart.addLineSeries({ color: "rgba(251,191,36,0.32)", lineWidth: 1, lineStyle: 2, lastValueVisible: false, priceLineVisible: false });
    state.vwapLowerSeries = state.chart.addLineSeries({ color: "rgba(251,191,36,0.32)", lineWidth: 1, lineStyle: 2, lastValueVisible: false, priceLineVisible: false });
    state.vwapUpper2Series = state.chart.addLineSeries({ color: "rgba(249,115,22,0.28)", lineWidth: 1, lineStyle: 3, lastValueVisible: false, priceLineVisible: false });
    state.vwapLower2Series = state.chart.addLineSeries({ color: "rgba(34,211,238,0.28)", lineWidth: 1, lineStyle: 3, lastValueVisible: false, priceLineVisible: false });
    state.ema20Series = state.chart.addLineSeries({ color: "#38bdf8", lineWidth: 1.5, lastValueVisible: false, priceLineVisible: false });
    state.ema50Series = state.chart.addLineSeries({ color: "#a855f7", lineWidth: 1.5, lastValueVisible: false, priceLineVisible: false });
    // [V4.0]: Đường SuperTrend (10,3) tách 2 màu Xanh / Đỏ trực quan
    state.stBullSeries = state.chart.addLineSeries({ color: "rgba(16,185,129,0.82)", lineWidth: 1.8, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false });
    state.stBearSeries = state.chart.addLineSeries({ color: "rgba(244,63,94,0.82)", lineWidth: 1.8, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false });

    state.cvdChart = LWC.createChart(cvdEl, {
      ...commonOpts,
      width: cvdEl.clientWidth || 780,
      height: initCvdH,
      rightPriceScale: { borderColor: "rgba(255,255,255,0.12)", minimumWidth: 86, scaleMargins: { top: 0.14, bottom: 0.12 } }
    });
    state.deltaHistSeries = state.cvdChart.addHistogramSeries({
      priceFormat: { type: "custom", formatter: fmtAxisCompact },
      priceScaleId: "left",
      lastValueVisible: false,
      priceLineVisible: false
    });
    state.cvdChart.priceScale("left").applyOptions({ visible: false, scaleMargins: { top: 0.25, bottom: 0.05 } });
    state.cvdLineSeries = state.cvdChart.addLineSeries({
      color: "#22d3ee",
      lineWidth: 2,
      priceFormat: { type: "custom", formatter: fmtAxisCompact },
      lastValueVisible: true,
      priceLineVisible: false
    });
    // [V4.0]: Chuỗi Relative Strength vs BTC (%) trên Tab 2 của Sub-pane
    state.rsZeroSeries = state.cvdChart.addLineSeries({
      color: "rgba(148,163,184,0.35)",
      lineWidth: 1,
      lineStyle: 2,
      priceFormat: { type: "custom", formatter: (v) => `${Number(v) >= 0 ? "+" : ""}${Number(v).toFixed(2)}%` },
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: false
    });
    state.rsLineSeries = state.cvdChart.addLineSeries({
      color: "#fbbf24",
      lineWidth: 2,
      priceFormat: { type: "custom", formatter: (v) => `${Number(v) >= 0 ? "+" : ""}${Number(v).toFixed(2)}%` },
      lastValueVisible: true,
      priceLineVisible: false
    });

    // ĐỒNG BỘ 100% TRỤC THỜI GIAN 2 CHIỀU GIỮA BIỂU ĐỒ NẾN (TRÊN) VÀ BIỂU ĐỒ CỘT DELTA/CVD (DƯỚI)
    state.chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (!range || state.syncingTimeScale || !state.cvdChart) return;
      state.syncingTimeScale = true;
      try { state.cvdChart.timeScale().setVisibleLogicalRange(range); } catch (_) {}
      state.syncingTimeScale = false;
    });
    state.cvdChart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (!range || state.syncingTimeScale || !state.chart) return;
      state.syncingTimeScale = true;
      try { state.chart.timeScale().setVisibleLogicalRange(range); } catch (_) {}
      state.syncingTimeScale = false;
    });

    if (window.ResizeObserver) {
      state.resizeObserver = new ResizeObserver(() => {
        if (state.chart && mainEl.clientWidth > 50) {
          state.chart.applyOptions({ width: mainEl.clientWidth, height: mainEl.clientHeight || (state.layoutPrefs?.mainH || 335) });
        }
        if (state.cvdChart && cvdEl.clientWidth > 50) {
          state.cvdChart.applyOptions({ width: cvdEl.clientWidth, height: cvdEl.clientHeight || (state.layoutPrefs?.cvdH || 125) });
        }
      });
      state.resizeObserver.observe(mainEl);
      state.resizeObserver.observe(cvdEl);
    }
  }

  // ====== 9B. THANH KÉO CO GIÃN BIỂU ĐỒ KIỂU BINANCE FUTURES (V2.9 PRO) ======
  function saveLayoutPrefs() {
    try { localStorage.setItem("tm_sp_layout_v1", JSON.stringify(state.layoutPrefs)); } catch (_) {}
  }

  function applyLayoutPrefs() {
    const grid = document.getElementById("spCockpitGrid");
    const mainEl = document.getElementById("spMainChart");
    const cvdEl = document.getElementById("spCvdChart");
    const p = state.layoutPrefs || { leftPct: 67, mainH: 335, cvdH: 125 };
    if (grid) grid.style.setProperty("--sp-left-pct", `${p.leftPct}%`);
    if (mainEl) mainEl.style.height = `${p.mainH}px`;
    if (cvdEl) cvdEl.style.height = `${p.cvdH}px`;
    requestAnimationFrame(() => {
      if (state.chart && mainEl && mainEl.clientWidth > 50) {
        state.chart.applyOptions({ width: mainEl.clientWidth, height: p.mainH });
      }
      if (state.cvdChart && cvdEl && cvdEl.clientWidth > 50) {
        state.cvdChart.applyOptions({ width: cvdEl.clientWidth, height: p.cvdH });
      }
    });
  }

  function resetLayoutPrefs() {
    state.layoutPrefs = { leftPct: 67, mainH: 335, cvdH: 125 };
    saveLayoutPrefs();
    applyLayoutPrefs();
    showPinToast("↺ Đã đặt lại kích thước khung biểu đồ về chuẩn mặc định (67% · 335px / 125px).");
  }

  function bindSplittersOnce() {
    applyLayoutPrefs();
    if (state.splittersBound) return;
    state.splittersBound = true;

    const grid = document.getElementById("spCockpitGrid");
    const colSp = document.getElementById("spColSplitter");
    const rowSp = document.getElementById("spChartRowSplitter");
    const botSp = document.getElementById("spChartBottomSplitter");
    const resetBtn = document.getElementById("spBtnResetLayout");

    if (resetBtn) resetBtn.addEventListener("click", resetLayoutPrefs);

    if (colSp && grid) {
      colSp.addEventListener("dblclick", resetLayoutPrefs);
      colSp.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        colSp.classList.add("dragging");
        document.body.style.cursor = "col-resize";
        const rect = grid.getBoundingClientRect();
        const onMove = (e) => {
          if (rect.width < 200) return;
          const pct = ((e.clientX - rect.left) / rect.width) * 100;
          state.layoutPrefs.leftPct = Math.round(Math.max(45, Math.min(80, pct)) * 10) / 10;
          applyLayoutPrefs();
        };
        const onUp = () => {
          colSp.classList.remove("dragging");
          document.body.style.cursor = "";
          saveLayoutPrefs();
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });
    }

    if (rowSp) {
      rowSp.addEventListener("dblclick", resetLayoutPrefs);
      rowSp.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        rowSp.classList.add("dragging");
        document.body.style.cursor = "row-resize";
        const startY = ev.clientY;
        const startMainH = state.layoutPrefs.mainH || 335;
        const onMove = (e) => {
          const dy = e.clientY - startY;
          state.layoutPrefs.mainH = Math.round(Math.max(180, Math.min(680, startMainH + dy)));
          applyLayoutPrefs();
        };
        const onUp = () => {
          rowSp.classList.remove("dragging");
          document.body.style.cursor = "";
          saveLayoutPrefs();
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });
    }

    if (botSp) {
      botSp.addEventListener("dblclick", resetLayoutPrefs);
      botSp.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        botSp.classList.add("dragging");
        document.body.style.cursor = "row-resize";
        const startY = ev.clientY;
        const startCvdH = state.layoutPrefs.cvdH || 125;
        const onMove = (e) => {
          const dy = e.clientY - startY;
          state.layoutPrefs.cvdH = Math.round(Math.max(90, Math.min(360, startCvdH + dy)));
          applyLayoutPrefs();
        };
        const onUp = () => {
          botSp.classList.remove("dragging");
          document.body.style.cursor = "";
          saveLayoutPrefs();
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });
    }
  }

  function fitLatestCandles() {
    if (!state.chart || !state.cvdChart) return;
    const src = state.timeframe === "1m" ? state.klines1m : (state.timeframe === "5m" ? state.klines5m : state.klines15m);
    if (!src.length) return;
    const to = src.length + 5;
    const from = Math.max(0, src.length - 44); // Zoom chuẩn 44 nến to rõ ngay khi đổi cặp (giống app Binance!)
    try {
      state.chart.priceScale("right").applyOptions({ autoScale: true });
      state.cvdChart.priceScale("right").applyOptions({ autoScale: true });
      state.chart.timeScale().setVisibleLogicalRange({ from, to });
      state.cvdChart.timeScale().setVisibleLogicalRange({ from, to });
    } catch (_) {}
  }

  function clearChartOverlaysAndSeries() {
    try {
      if (state.candleSeries) {
        state.candleSeries.setData([]);
        state.candleSeries.setMarkers([]);
        (state.priceLines || []).forEach(pl => { try { state.candleSeries.removePriceLine(pl); } catch (_) {} });
        (state.vpPriceLines || []).forEach(pl => { try { state.candleSeries.removePriceLine(pl); } catch (_) {} });
        (state.vwap3tfPriceLines || []).forEach(pl => { try { state.candleSeries.removePriceLine(pl); } catch (_) {} });
        (state.dailyPriceLines || []).forEach(pl => { try { state.candleSeries.removePriceLine(pl); } catch (_) {} });
        (state.oteFvgPriceLines || []).forEach(pl => { try { state.candleSeries.removePriceLine(pl); } catch (_) {} });
        (state.alertPriceLines || []).forEach(pl => { try { state.candleSeries.removePriceLine(pl); } catch (_) {} });
      }
      if (state.vwapSeries) state.vwapSeries.setData([]);
      if (state.vwapUpperSeries) state.vwapUpperSeries.setData([]);
      if (state.vwapLowerSeries) state.vwapLowerSeries.setData([]);
      if (state.vwapUpper2Series) state.vwapUpper2Series.setData([]);
      if (state.vwapLower2Series) state.vwapLower2Series.setData([]);
      if (state.ema20Series) state.ema20Series.setData([]);
      if (state.ema50Series) state.ema50Series.setData([]);
      if (state.stBullSeries) state.stBullSeries.setData([]);
      if (state.stBearSeries) state.stBearSeries.setData([]);
      if (state.deltaHistSeries) state.deltaHistSeries.setData([]);
      if (state.cvdLineSeries) state.cvdLineSeries.setData([]);
      if (state.rsZeroSeries) state.rsZeroSeries.setData([]);
      if (state.rsLineSeries) state.rsLineSeries.setData([]);
    } catch (_) {}
    state.priceLines = [];
    state.vpPriceLines = [];
    state.vwap3tfPriceLines = [];
    state.dailyPriceLines = [];
    state.oteFvgPriceLines = [];
    state.alertPriceLines = [];
    state.lastPriceLineKey = "";
    state.lastVpLineKey = "";
    state.lastVwap3tfLineKey = "";
    state.lastDailyLineKey = "";
    state.lastOteFvgLineKey = "";
    state.lastAlertLineKey = "";
    state.chartDataVersion = "";
    state.lastChartBarTime = 0;
  }

  function applyChartData(analysis, forceFullReload, preserveViewport = false) {
    if (!state.chart || !state.candleSeries || !analysis) return;
    const src = state.timeframe === "1m" ? state.klines1m : (state.timeframe === "5m" ? state.klines5m : state.klines15m);
    if (!src.length) return;

    const precision = getPricePrecision(analysis.price);
    const minMove = Number((1 / Math.pow(10, precision)).toFixed(precision));
    const versionKey = `${analysis.symbol}:${state.timeframe}:${precision}:${state.subpaneMode}:${state.showVwap}:${state.showEma}:${state.showSuperTrend}`;
    const isBrandNewView = state.chartDataVersion !== versionKey;
    const curLastTime = src[src.length - 1].time;
    const rolledNewBar = (!isBrandNewView && state.lastChartBarTime > 0 && curLastTime !== state.lastChartBarTime);
    const needsFull = forceFullReload || isBrandNewView || rolledNewBar;
    const effectivePreserve = preserveViewport || rolledNewBar;
    state.lastChartBarTime = curLastTime;

    const vw = calcRollingVWAP(src, 48);
    const closes = src.map(c => c.close);
    const e20 = calcEMA(closes, 20);
    const e50 = calcEMA(closes, 50);
    const stArr = calcSuperTrend(src, 10, 3.0);

    // Thanh Legend trực tiếp kiểu TradingView góc trên biểu đồ (giá thật, 0 chồng chữ trên nến!)
    const lastC = src[src.length - 1];
    const lastVw = vw[vw.length - 1];
    const lastSt = stArr[stArr.length - 1];
    const legEl = document.getElementById("spChartLegend");
    if (legEl && lastC) {
      legEl.innerHTML = `
        <div class="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <span>M: <strong class="text-white">${fmtPrice(lastC.open)}</strong></span>
          <span>C: <strong class="text-emerald-400">${fmtPrice(lastC.high)}</strong></span>
          <span>T: <strong class="text-rose-400">${fmtPrice(lastC.low)}</strong></span>
          <span>Đ: <strong class="${lastC.close >= lastC.open ? "text-emerald-400" : "text-rose-400"}">${fmtPrice(lastC.close)}</strong></span>
        </div>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <span class="text-amber-300" title="VWAP (đường vàng) = Giá vốn trung bình cuộn 48 nến (1p: 48p · 5p: 4h · 15p: 12h). Giá TRÊN VWAP ưu tiên LONG; DƯỚI VWAP ưu tiên SHORT!">VWAP (${state.timeframe === "1m" ? "1p" : (state.timeframe === "5m" ? "5p" : "15p")}): <strong>${fmtPrice(lastVw?.vwap)}</strong> (${lastVw?.z >= 0 ? "+" : ""}${Number(lastVw?.z || 0).toFixed(1)}σ)</span>
          <span class="text-sky-400">EMA20: <strong>${fmtPrice(e20[e20.length - 1])}</strong></span>
          <span class="text-purple-400">EMA50: <strong>${fmtPrice(e50[e50.length - 1])}</strong></span>
          <span class="${lastSt?.dir === 1 ? "text-emerald-400" : "text-rose-400"}">ST: <strong>${fmtPrice(lastSt?.value)}</strong></span>
          <span class="text-cyan-300">POC: <strong>${fmtPrice(analysis.vp24h?.poc)}</strong></span>
        </div>
      `;
    }

    if (needsFull) {
      const savedRange = (effectivePreserve && !isBrandNewView)
        ? (() => { try { return state.chart.timeScale().getVisibleLogicalRange(); } catch (_) { return null; } })()
        : null;
      state.chartDataVersion = versionKey;
      const pFmt = { type: "price", precision, minMove };
      state.candleSeries.applyOptions({ priceFormat: pFmt });
      state.vwapSeries.applyOptions({ priceFormat: pFmt });
      state.vwapUpperSeries.applyOptions({ priceFormat: pFmt });
      state.vwapLowerSeries.applyOptions({ priceFormat: pFmt });
      if (state.vwapUpper2Series) state.vwapUpper2Series.applyOptions({ priceFormat: pFmt });
      if (state.vwapLower2Series) state.vwapLower2Series.applyOptions({ priceFormat: pFmt });
      state.ema20Series.applyOptions({ priceFormat: pFmt });
      state.ema50Series.applyOptions({ priceFormat: pFmt });
      if (state.stBullSeries) state.stBullSeries.applyOptions({ priceFormat: pFmt });
      if (state.stBearSeries) state.stBearSeries.applyOptions({ priceFormat: pFmt });

      state.candleSeries.setData(src.map(c => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
      state.vwapSeries.setData(state.showVwap ? vw.map(x => ({ time: x.time, value: x.vwap })) : []);
      state.vwapUpperSeries.setData(state.showVwap ? vw.map(x => ({ time: x.time, value: x.upper })) : []);
      state.vwapLowerSeries.setData(state.showVwap ? vw.map(x => ({ time: x.time, value: x.lower })) : []);
      if (state.vwapUpper2Series) state.vwapUpper2Series.setData(state.showVwap ? vw.map(x => ({ time: x.time, value: x.upper2 })) : []);
      if (state.vwapLower2Series) state.vwapLower2Series.setData(state.showVwap ? vw.map(x => ({ time: x.time, value: x.lower2 })) : []);
      state.ema20Series.setData(state.showEma ? src.map((c, i) => ({ time: c.time, value: e20[i] })) : []);
      state.ema50Series.setData(state.showEma ? src.map((c, i) => ({ time: c.time, value: e50[i] })) : []);

      // SuperTrend (10,3) & BOS/SWEEP markers
      if (state.stBullSeries && state.stBearSeries) {
        if (state.showSuperTrend && stArr.length) {
          state.stBullSeries.setData(stArr.map(x => (x.dir === 1 ? { time: x.time, value: x.value } : { time: x.time })));
          state.stBearSeries.setData(stArr.map(x => (x.dir === -1 ? { time: x.time, value: x.value } : { time: x.time })));
        } else {
          state.stBullSeries.setData([]);
          state.stBearSeries.setData([]);
        }
      }
      try {
        state.candleSeries.setMarkers(state.showSuperTrend ? detectStructureMarkers(src) : []);
      } catch (_) {}

      // Biểu đồ 2: Tab CVD Đa Nến & CMF vs Tab Sức Mạnh Tương Đối vs BTC (RS%)
      if (state.subpaneMode === "rs") {
        const btcSrc = state.timeframe === "1m" ? state.btc.klines1m : (state.timeframe === "5m" ? state.btc.klines5m : state.btc.klines15m);
        const btcMap = new Map((btcSrc || []).map(b => [b.time, b.close]));
        const firstCoin = src[0]?.close || 1;
        let firstBtc = null;
        for (const c of src) { if (btcMap.has(c.time)) { firstBtc = btcMap.get(c.time); break; } }
        if (!firstBtc && btcSrc && btcSrc.length) firstBtc = btcSrc[0].close;
        const rsData = [];
        const zeroData = [];
        let lastBtcClose = firstBtc || 1;
        for (const c of src) {
          if (btcMap.has(c.time)) lastBtcClose = btcMap.get(c.time);
          const coinRet = ((c.close - firstCoin) / Math.max(firstCoin, 1e-12)) * 100;
          const btcRet = firstBtc ? ((lastBtcClose - firstBtc) / Math.max(firstBtc, 1e-12)) * 100 : 0;
          rsData.push({ time: c.time, value: Number((coinRet - btcRet).toFixed(3)) });
          zeroData.push({ time: c.time, value: 0 });
        }
        state.deltaHistSeries.setData([]);
        state.cvdLineSeries.setData([]);
        if (state.rsZeroSeries) state.rsZeroSeries.setData(zeroData);
        if (state.rsLineSeries) {
          const lastRs = rsData.length ? rsData[rsData.length - 1].value : 0;
          state.rsLineSeries.applyOptions({ color: lastRs >= 0 ? "#10b981" : "#f43f5e" });
          state.rsLineSeries.setData(rsData);
        }
      } else {
        if (state.rsZeroSeries) state.rsZeroSeries.setData([]);
        if (state.rsLineSeries) state.rsLineSeries.setData([]);
        let runCvd = 0;
        const deltaData = [];
        const cvdData = [];
        for (const c of src) {
          const dVal = candleRealDelta(c, state.timeframe === "1m");
          runCvd += dVal;
          deltaData.push({ time: c.time, value: dVal, color: dVal >= 0 ? "rgba(16,185,129,0.72)" : "rgba(244,63,94,0.72)" });
          cvdData.push({ time: c.time, value: runCvd });
        }
        state.deltaHistSeries.setData(deltaData);
        state.cvdLineSeries.setData(cvdData);
      }

      if (savedRange && Number.isFinite(savedRange.from) && Number.isFinite(savedRange.to)) {
        try {
          state.chart.timeScale().setVisibleLogicalRange(savedRange);
          state.cvdChart.timeScale().setVisibleLogicalRange(savedRange);
        } catch (_) {}
      } else {
        fitLatestCandles();
      }
    } else {
      // Cập nhật mượt 60fps CHỈ nến cuối cùng (không reset zoom, không giật!)
      const last = src[src.length - 1];
      const idx = src.length - 1;
      try {
        state.candleSeries.update({ time: last.time, open: last.open, high: last.high, low: last.low, close: last.close });
        if (state.showVwap && lastVw) {
          state.vwapSeries.update({ time: last.time, value: lastVw.vwap });
          state.vwapUpperSeries.update({ time: last.time, value: lastVw.upper });
          state.vwapLowerSeries.update({ time: last.time, value: lastVw.lower });
          if (state.vwapUpper2Series) state.vwapUpper2Series.update({ time: last.time, value: lastVw.upper2 });
          if (state.vwapLower2Series) state.vwapLower2Series.update({ time: last.time, value: lastVw.lower2 });
        }
        if (state.showEma) {
          state.ema20Series.update({ time: last.time, value: e20[idx] });
          state.ema50Series.update({ time: last.time, value: e50[idx] });
        }
        if (state.showSuperTrend && lastSt && state.stBullSeries && state.stBearSeries) {
          if (lastSt.dir === 1) {
            state.stBullSeries.update({ time: last.time, value: lastSt.value });
            state.stBearSeries.update({ time: last.time });
          } else if (lastSt.dir === -1) {
            state.stBearSeries.update({ time: last.time, value: lastSt.value });
            state.stBullSeries.update({ time: last.time });
          }
        }
        if (state.subpaneMode === "rs") {
          const btcSrc = state.timeframe === "1m" ? state.btc.klines1m : (state.timeframe === "5m" ? state.btc.klines5m : state.btc.klines15m);
          const firstCoin = src[0]?.close || 1;
          let firstBtc = null;
          let lastBtcClose = null;
          if (btcSrc && btcSrc.length) {
            const btcMap = new Map(btcSrc.map(b => [b.time, b.close]));
            for (const c of src) { if (btcMap.has(c.time)) { firstBtc = btcMap.get(c.time); break; } }
            if (!firstBtc) firstBtc = btcSrc[0].close;
            lastBtcClose = btcMap.get(last.time) || btcSrc[btcSrc.length - 1].close;
          }
          const coinRet = ((last.close - firstCoin) / Math.max(firstCoin, 1e-12)) * 100;
          const btcRet = (firstBtc && lastBtcClose) ? ((lastBtcClose - firstBtc) / Math.max(firstBtc, 1e-12)) * 100 : 0;
          const curRs = Number((coinRet - btcRet).toFixed(3));
          if (state.rsZeroSeries) state.rsZeroSeries.update({ time: last.time, value: 0 });
          if (state.rsLineSeries) {
            state.rsLineSeries.applyOptions({ color: curRs >= 0 ? "#10b981" : "#f43f5e" });
            state.rsLineSeries.update({ time: last.time, value: curRs });
          }
        } else {
          // [V4.1.3 PRO]: Cache O(1) tổng CVD các nến đóng (chỉ tính lại khi đổi mã/khung/nến mới), loại bỏ vòng for 150 nến mỗi giây!
          const is1mTf = state.timeframe === "1m";
          const cvdKey = `${state.symbol}:${state.timeframe}:${src.length}:${src.length > 1 ? src[src.length - 2].time : 0}`;
          let baseCvd = 0;
          if (state._closedCvdBase && state._closedCvdBase.key === cvdKey) {
            baseCvd = state._closedCvdBase.sum;
          } else {
            for (let i = 0; i < src.length - 1; i++) baseCvd += candleRealDelta(src[i], is1mTf);
            state._closedCvdBase = { key: cvdKey, sum: baseCvd };
          }
          const dLast = candleRealDelta(last, is1mTf);
          state.deltaHistSeries.update({ time: last.time, value: dLast, color: dLast >= 0 ? "rgba(16,185,129,0.72)" : "rgba(244,63,94,0.72)" });
          state.cvdLineSeries.update({ time: last.time, value: baseCvd + dLast });
        }
      } catch (_) {}
    }

    // [V4.0]: Vẽ 3 đường Volume Profile 24h (POC vàng, VAH đỏ, VAL xanh) khi bật VP 24h
    const vp = analysis.vp24h || {};
    const vpKey = `${state.showVolumeProfile}:${fmtPrice(vp.poc)}:${fmtPrice(vp.vah)}:${fmtPrice(vp.val)}`;
    if (vpKey !== state.lastVpLineKey) {
      state.lastVpLineKey = vpKey;
      (state.vpPriceLines || []).forEach(pl => { try { state.candleSeries.removePriceLine(pl); } catch (_) {} });
      state.vpPriceLines = [];
      if (state.showVolumeProfile && vp.poc > 0) {
        state.vpPriceLines.push(state.candleSeries.createPriceLine({
          price: vp.poc, color: "rgba(251,191,36,0.78)", lineWidth: 1, lineStyle: 1, axisLabelVisible: true, title: "POC 24h"
        }));
        if (vp.vah > 0) {
          state.vpPriceLines.push(state.candleSeries.createPriceLine({
            price: vp.vah, color: "rgba(244,63,94,0.48)", lineWidth: 1, lineStyle: 3, axisLabelVisible: false, title: "VAH"
          }));
        }
        if (vp.val > 0) {
          state.vpPriceLines.push(state.candleSeries.createPriceLine({
            price: vp.val, color: "rgba(16,185,129,0.48)", lineWidth: 1, lineStyle: 3, axisLabelVisible: false, title: "VAL"
          }));
        }
      }
    }

    // [V4.1.2 PRO]: Gọn sạch mặc định — khi VWAP 3K TẮT chỉ vẽ ĐÚNG 1 đường VWAP của khung đang xem (1p/5p/15p khi VWAP ±σ bật);
    // chỉ khi người dùng chủ động bấm VWAP 3K ✓ mới vẽ cả 3 đường (1p · 5p · 15p) cùng lúc!
    const v3 = analysis.vwap3tf || null;
    const v3Key = v3
      ? `${state.showVwap}:${state.showVwap3tf}:${state.timeframe}:${fmtPrice(v3.vwap1m)}:${fmtPrice(v3.vwap5m)}:${fmtPrice(v3.vwap15m)}:${v3.dist1mPct.toFixed(1)}:${v3.dist5mPct.toFixed(1)}:${v3.dist15mPct.toFixed(1)}`
      : `${state.showVwap}:${state.showVwap3tf}:none`;
    if (v3Key !== state.lastVwap3tfLineKey) {
      state.lastVwap3tfLineKey = v3Key;
      (state.vwap3tfPriceLines || []).forEach(pl => { try { state.candleSeries.removePriceLine(pl); } catch (_) {} });
      state.vwap3tfPriceLines = [];
      if (v3 && (state.showVwap3tf || state.showVwap)) {
        const fmtSign = (x) => `${x >= 0 ? "+" : ""}${Number(x || 0).toFixed(2)}%`;
        const show1 = state.showVwap3tf || state.timeframe === "1m";
        const show5 = state.showVwap3tf || state.timeframe === "5m";
        const show15 = state.showVwap3tf || state.timeframe === "15m";
        if (show1 && v3.vwap1m > 0) {
          state.vwap3tfPriceLines.push(state.candleSeries.createPriceLine({
            price: v3.vwap1m, color: "rgba(250,204,21,0.92)", lineWidth: 1, lineStyle: 2, axisLabelVisible: true,
            title: `VWAP 1p (${fmtSign(v3.dist1mPct)})`
          }));
        }
        if (show5 && v3.vwap5m > 0) {
          state.vwap3tfPriceLines.push(state.candleSeries.createPriceLine({
            price: v3.vwap5m, color: "rgba(251,146,60,0.88)", lineWidth: 1, lineStyle: 2, axisLabelVisible: true,
            title: `VWAP 5p (${fmtSign(v3.dist5mPct)})`
          }));
        }
        if (show15 && v3.vwap15m > 0) {
          state.vwap3tfPriceLines.push(state.candleSeries.createPriceLine({
            price: v3.vwap15m, color: "rgba(232,121,249,0.85)", lineWidth: 1, lineStyle: 3, axisLabelVisible: true,
            title: `VWAP 15p (${fmtSign(v3.dist15mPct)})`
          }));
        }
      }
    }

    // [V4.1.2 PRO]: Vẽ 3 Mốc Ngày chuẩn quỹ (PDH · PDL · Mở ngày 07:00 VN) khi người dùng bật nút Mốc Ngày
    const dl = state.dailyLevels || { pdh: 0, pdl: 0, dayOpen: 0 };
    const dlKey = `${state.showDailyLevels}:${fmtPrice(dl.pdh)}:${fmtPrice(dl.pdl)}:${fmtPrice(dl.dayOpen)}`;
    if (dlKey !== state.lastDailyLineKey) {
      state.lastDailyLineKey = dlKey;
      (state.dailyPriceLines || []).forEach(pl => { try { state.candleSeries.removePriceLine(pl); } catch (_) {} });
      state.dailyPriceLines = [];
      if (state.showDailyLevels) {
        if (dl.pdh > 0) {
          state.dailyPriceLines.push(state.candleSeries.createPriceLine({
            price: dl.pdh, color: "rgba(251,113,133,0.85)", lineWidth: 1, lineStyle: 3, axisLabelVisible: true, title: "PDH"
          }));
        }
        if (dl.dayOpen > 0) {
          state.dailyPriceLines.push(state.candleSeries.createPriceLine({
            price: dl.dayOpen, color: "rgba(148,163,184,0.82)", lineWidth: 1, lineStyle: 3, axisLabelVisible: true, title: "Mở ngày"
          }));
        }
        if (dl.pdl > 0) {
          state.dailyPriceLines.push(state.candleSeries.createPriceLine({
            price: dl.pdl, color: "rgba(52,211,153,0.85)", lineWidth: 1, lineStyle: 3, axisLabelVisible: true, title: "PDL"
          }));
        }
      }
    }

    // [V4.1.5 PRO]: Vẽ đường ICT OTE (0.62 · 0.705 · 0.79) & tâm CE FVG (M5/M15) khi người dùng bật nút OTE/FVG
    const ict = analysis.ict || null;
    const oteKey = ict
      ? `${state.showOteFvg}:${ict.side}:${fmtPrice(ict.fvgCe)}:${fmtPrice(ict.ote62)}:${fmtPrice(ict.ote705)}:${fmtPrice(ict.ote79)}`
      : `${state.showOteFvg}:none`;
    if (oteKey !== state.lastOteFvgLineKey) {
      state.lastOteFvgLineKey = oteKey;
      (state.oteFvgPriceLines || []).forEach(pl => { try { state.candleSeries.removePriceLine(pl); } catch (_) {} });
      state.oteFvgPriceLines = [];
      if (state.showOteFvg && ict) {
        if (ict.hasFvg && ict.fvgCe > 0) {
          state.oteFvgPriceLines.push(state.candleSeries.createPriceLine({
            price: ict.fvgCe, color: "rgba(192,132,252,0.95)", lineWidth: 2, lineStyle: 2, axisLabelVisible: true,
            title: `CE FVG ${ict.fvgTf}`
          }));
        }
        if (ict.hasDr && ict.ote62 > 0) {
          state.oteFvgPriceLines.push(state.candleSeries.createPriceLine({
            price: ict.ote62, color: "rgba(56,189,248,0.85)", lineWidth: 1, lineStyle: 2, axisLabelVisible: false,
            title: "OTE 0.62"
          }));
        }
        if (ict.hasDr && ict.ote705 > 0) {
          state.oteFvgPriceLines.push(state.candleSeries.createPriceLine({
            price: ict.ote705, color: "rgba(45,212,191,0.92)", lineWidth: 2, lineStyle: 2, axisLabelVisible: true,
            title: "OTE 0.705"
          }));
        }
        if (ict.hasDr && ict.ote79 > 0) {
          state.oteFvgPriceLines.push(state.candleSeries.createPriceLine({
            price: ict.ote79, color: "rgba(129,140,248,0.80)", lineWidth: 1, lineStyle: 3, axisLabelVisible: false,
            title: "OTE 0.79"
          }));
        }
      }
    }

    // [V4.1.2 PRO]: Vẽ đường chuông cảnh báo chạm giá đang bật trên mã hiện tại
    const activeAlertsSym = Array.from((state.priceAlerts || new Map()).values()).filter(al => al && al.symbol === state.symbol);
    const alKey = activeAlertsSym.map(al => `${al.levelId}:${fmtPrice(al.targetPrice)}`).sort().join("|");
    if (alKey !== state.lastAlertLineKey) {
      state.lastAlertLineKey = alKey;
      (state.alertPriceLines || []).forEach(pl => { try { state.candleSeries.removePriceLine(pl); } catch (_) {} });
      state.alertPriceLines = [];
      for (const al of activeAlertsSym) {
        if (al.targetPrice > 0) {
          state.alertPriceLines.push(state.candleSeries.createPriceLine({
            price: al.targetPrice, color: "rgba(56,189,248,0.95)", lineWidth: 2, lineStyle: 1, axisLabelVisible: true,
            title: `🔔 ${al.label}`
          }));
        }
      }
    }

    // Chỉ vẽ lại đường Tường thanh khoản khi giá trị tường đổi (gọn chỉ 2 đường chính, không đè nến!)
    const wallTop = state.optionsLevels?.callWall?.strike > 0 ? state.optionsLevels.callWall.strike : analysis.topAskWall.price;
    const wallBot = state.optionsLevels?.putWall?.strike > 0 ? state.optionsLevels.putWall.strike : analysis.topBidWall.price;
    const wallKey = `${state.showWalls}:${fmtPrice(wallTop)}:${fmtPrice(wallBot)}`;
    if (wallKey !== state.lastPriceLineKey) {
      state.lastPriceLineKey = wallKey;
      state.priceLines.forEach(pl => { try { state.candleSeries.removePriceLine(pl); } catch (_) {} });
      state.priceLines = [];
      if (state.showWalls) {
        if (wallTop > 0) {
          state.priceLines.push(state.candleSeries.createPriceLine({
            price: wallTop,
            color: "rgba(244,63,94,0.85)",
            lineWidth: 1,
            lineStyle: 2,
            axisLabelVisible: true,
            title: state.optionsLevels?.callWall?.strike > 0 ? "Cản Options" : "Tường Bán"
          }));
        }
        if (wallBot > 0) {
          state.priceLines.push(state.candleSeries.createPriceLine({
            price: wallBot,
            color: "rgba(16,185,129,0.85)",
            lineWidth: 1,
            lineStyle: 2,
            axisLabelVisible: true,
            title: state.optionsLevels?.putWall?.strike > 0 ? "Đỡ Options" : "Tường Mua"
          }));
        }
      }
    }
  }

  // ====== 10. RENDER BUỒNG LÁI TRỰC QUAN ======
  function renderWatchlistBar() {
    const radarBar = document.getElementById("spWatchlistBar");
    const pinBar = document.getElementById("spPinnedBar");
    const btnPin = document.getElementById("spBtnPinWatch");

    const isPinnedCur = state.pinnedSymbols.includes(state.symbol);
    if (btnPin) {
      btnPin.textContent = isPinnedCur ? "📌 Đã Ghim (Bỏ)" : "📌 Ghim Mã Này";
      btnPin.className = isPinnedCur
        ? "px-2.5 py-1.5 rounded-xl text-[11px] font-black border border-amber-400 bg-amber-400/25 text-amber-200 transition shrink-0"
        : "px-2.5 py-1.5 rounded-xl text-[11px] font-bold border border-amber-400/40 bg-amber-400/10 hover:bg-amber-400/20 text-amber-200 transition shrink-0";
    }

    const nowAlertMs = Date.now();
    // Dọn các hiệu ứng nhấp nháy quá 120s
    for (const [k, v] of state.activeAlertChips.entries()) {
      if (!v || (nowAlertMs - v.ts) > 120000) state.activeAlertChips.delete(k);
    }

    const renderChip = (pair, showUnpin, isTopTag) => {
      const isCur = pair === state.symbol;
      const info = state.watchScores.get(pair);
      const ls = info ? info.longScore : null;
      const ss = info ? info.shortScore : null;
      const bullP = info && Number.isFinite(info.bullPower) ? info.bullPower : null;
      const bearP = info && Number.isFinite(info.bearPower) ? info.bearPower : null;
      const domPct = (bullP !== null && bearP !== null) ? Math.max(bullP, bearP) : null;
      const domIsLong = (bullP !== null && bearP !== null) ? (bullP >= bearP) : true;
      const ready = info?.readySide || "WAIT";
      const elgChip = info?.entryLightCode || "";
      const unlockMiniTag = elgChip === "LONG_READY"
        ? `<span class="text-[8.5px] px-1 rounded bg-emerald-500/30 text-emerald-200 border border-emerald-400/60 font-black" title="Đã MỞ KHÓA MUA chuẩn OOS">MỞ🟢</span>`
        : (elgChip === "SHORT_READY"
            ? `<span class="text-[8.5px] px-1 rounded bg-rose-500/30 text-rose-200 border border-rose-400/60 font-black" title="Đã MỞ KHÓA BÁN chuẩn OOS">MỞ🔴</span>`
            : (elgChip === "BLOCK"
                ? `<span class="text-[8.5px] px-1 rounded bg-rose-950/70 text-rose-300 border border-rose-500/40 font-black" title="Đang KHÓA (Bẫy Đỏ / Ngược 1H-4H / Chop)">⛔</span>`
                : (elgChip
                    ? `<span class="text-[8.5px] px-1 rounded bg-amber-500/20 text-amber-200 border border-amber-400/45 font-black" title="Chưa mở Market — chỉ chờ Limit / xác nhận">LIM</span>`
                    : "")));
      const alertInfo = state.activeAlertChips.get(pair) || null;
      const isAlerting = Boolean(alertInfo && (nowAlertMs - alertInfo.ts) <= 120000);

      let cls = isCur
        ? "border-amber-400 bg-amber-400/20"
        : (elgChip === "LONG_READY"
          ? "border-emerald-400/90 bg-emerald-500/20"
          : elgChip === "SHORT_READY"
            ? "border-rose-400/90 bg-rose-500/20"
            : "border-white/10 bg-white/[0.03] hover:bg-white/[0.07]");
      if (isAlerting) {
        cls = elgChip === "BLOCK"
          ? "sp-warn-pulse-danger"
          : (elgChip && elgChip !== "LONG_READY" && elgChip !== "SHORT_READY"
              ? "sp-warn-pulse-amber"
              : (alertInfo.side === "LONG" ? "sp-chip-alert-long" : "sp-chip-alert-short"));
      }

      return `
        <div class="inline-flex items-center rounded-lg border ${cls} transition shrink-0 overflow-hidden">
          <button onclick="window.SignalProTerminal && window.SignalProTerminal.openSymbol('${pair}')"
            class="px-2 py-1 flex items-center gap-1.5 text-left">
            ${isAlerting ? `<span class="text-[11px] animate-bounce">🔔</span>` : ""}
            <span class="text-[11px] font-black text-white mono-font">${extractBase(pair)}</span>
            ${isTopTag ? `<span class="text-[8px] px-1 rounded bg-cyan-400/20 text-cyan-300 font-bold">TOP</span>` : ""}
            ${unlockMiniTag}
            ${(ls !== null && ss !== null)
              ? `<span class="text-[10px] mono-font"><span class="${ls >= state.minScoreThreshold ? "text-emerald-300 font-black" : "text-emerald-400 font-bold"}">M${ls}</span>:<span class="${ss >= state.minScoreThreshold ? "text-rose-300 font-black" : "text-rose-400 font-bold"}">B${ss}</span>${domPct !== null ? ` <span class="text-[9px] font-black ${domIsLong ? "text-emerald-200" : "text-rose-200"}">${domPct}%</span>` : ""}</span>`
              : `<span class="text-[9px] text-gray-500">..</span>`}
          </button>
          ${showUnpin ? `<button onclick="event.stopPropagation(); window.SignalProTerminal && window.SignalProTerminal.unpinSymbol('${pair}')" title="Bỏ ghim ${pair}" class="px-1.5 py-1 text-[10px] text-gray-400 hover:text-rose-300 hover:bg-rose-500/20 border-l border-white/10">✕</button>` : ""}
        </div>
      `;
    };

    if (radarBar) {
      const tops = (state.radarCandidates || []).slice(0, 4).map(c => normalizePair(c.symbol));
      const radarHtml = tops.length
        ? tops.map(p => renderChip(p, false, true)).join("")
        : `<span class="text-[10px] text-gray-500">Bot đang quét TOP 1..4...</span>`;
      setHtmlIfChanged("spWatchlistBar", radarHtml);
    }
    if (pinBar) {
      const pinHtml = state.pinnedSymbols.length
        ? state.pinnedSymbols.map(p => renderChip(p, true, false)).join("")
        : `<span class="text-[10px] text-gray-500">Chưa ghim mã nào — bấm "📌 Ghim Mã Này" để theo dõi riêng!</span>`;
      setHtmlIfChanged("spPinnedBar", pinHtml);
    }
  }

  function renderVisualMeters(a) {
    const box = document.getElementById("spVisualMetersBox");
    if (!box) return;
    const pL = a.profile.LONG;
    const atrPctBar = Math.min(100, (a.atr15 / (pL.minAtrPct * 2.0)) * 100);
    const rvolBar = Math.min(100, (a.rvol15 / (pL.minRvol * 2.0)) * 100);
    const atrPass = a.atr15 >= pL.minAtrPct && !a.isAtrBomb;
    const rvolPass = a.rvol15 >= pL.minRvol;
    const cvd6Pct = Math.round((a.flow?.cvdR6 || 0) * 100);
    const cmfPct = Math.round((a.flow?.cmf20 || 0) * 100);
    const rs3Val = Number(a.rsBtc?.rs3 || 0);
    const rs12Val = Number(a.rsBtc?.rs12 || 0);

    const metersHtml = `
      <div class="flex items-center justify-between">
        <span class="text-[13px] font-black text-white uppercase">📊 DÒNG TIỀN QUỸ &amp; RỦI RO ATR</span>
        <span class="text-[11px] ${a.isAtrBomb ? "text-rose-300 font-black animate-pulse" : "text-amber-300 font-bold"}">${a.isAtrBomb ? `💣 SL ĐỘNG ${a.dynSlPct}%` : "Vạch vàng = Chuẩn"}</span>
      </div>

      <!-- 1. Cột Lực Khớp Chủ Động 60s + Đối chiếu CVD Đa Nến 1.5h / CMF20 (V4.0) -->
      <div class="space-y-1">
        <div class="flex items-center justify-between text-[12px]">
          <span class="text-gray-200 font-semibold">Khớp 60s <span class="text-[10px] text-gray-400">(trọng số nhỏ)</span></span>
          <span class="mono-font font-black ${a.netDelta60s >= 0 ? "text-emerald-400" : "text-rose-400"}">
            ${a.netDelta60s >= 0 ? "+" : ""}${fmtCompactUsd(a.netDelta60s)}
          </span>
        </div>
        <div class="w-full h-2.5 rounded-full overflow-hidden flex bg-white/10">
          <div class="h-full bg-emerald-500 transition-all duration-300" style="width:${a.takerBuyPct.toFixed(1)}%"></div>
          <div class="h-full bg-rose-500 transition-all duration-300" style="width:${a.takerSellPct.toFixed(1)}%"></div>
        </div>
        <div class="flex justify-between text-[11px] mono-font">
          <span class="text-emerald-400 font-bold">60s Mua: ${a.takerBuyPct.toFixed(0)}%</span>
          <span class="${cvd6Pct >= 0 ? "text-emerald-300" : "text-rose-300"} font-black">CVD 1.5h: ${cvd6Pct >= 0 ? "+" : ""}${cvd6Pct}% · CMF: ${cmfPct >= 0 ? "+" : ""}${cmfPct}%</span>
          <span class="text-rose-400 font-bold">Bán: ${a.takerSellPct.toFixed(0)}%</span>
        </div>
      </div>

      <!-- 2. Cột Độ Mạnh Sóng (ATR 15p) + Tỷ lệ SL/ATR & Bom Râu (V4.0) -->
      <div class="space-y-1">
        <div class="flex items-center justify-between text-[12px]">
          <span class="text-gray-200 font-semibold">Sóng ATR 15p · <span class="${a.slAtrRatio < 0.6 ? "text-rose-400 font-black" : "text-cyan-300 font-bold"}">SL=${a.slAtrRatio.toFixed(2)}×ATR</span></span>
          <span class="mono-font font-black ${a.isAtrBomb ? "text-rose-400" : (atrPass ? "text-emerald-400" : "text-amber-300")}">${a.atr15.toFixed(2)}% <span class="text-gray-400 font-semibold">/ ${pL.minAtrPct.toFixed(1)}–${a.atrBombCap.toFixed(1)}%</span></span>
        </div>
        <div class="relative w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
          <div class="h-full rounded-full transition-all duration-300 ${a.isAtrBomb ? "bg-rose-500" : (atrPass ? "bg-emerald-400" : "bg-amber-500/80")}" style="width:${atrPctBar.toFixed(1)}%"></div>
          <div class="absolute top-0 bottom-0 left-1/2 w-0.5 bg-amber-300 shadow-[0_0_6px_#fbbf24]"></div>
        </div>
      </div>

      <!-- 3. Cột Lực Tiền Vào (RVol 15p) + Sức Mạnh Tương Đối vs BTC (RS) -->
      <div class="space-y-1">
        <div class="flex items-center justify-between text-[12px]">
          <span class="text-gray-200 font-semibold">RVol 15p · ${a.isTradfiAsset ? "TradFi" : `RS vs BTC: <strong class="${rs3Val >= 0 ? "text-emerald-400" : "text-rose-400"}">${rs3Val >= 0 ? "+" : ""}${rs3Val.toFixed(2)}%</strong>`}</span>
          <span class="mono-font font-black ${rvolPass ? "text-emerald-400" : "text-amber-300"}">${a.rvol15.toFixed(2)}x <span class="text-gray-400 font-semibold">/ ≥${pL.minRvol.toFixed(2)}x</span></span>
        </div>
        <div class="relative w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
          <div class="h-full rounded-full transition-all duration-300 ${rvolPass ? "bg-cyan-400" : "bg-amber-500/80"}" style="width:${rvolBar.toFixed(1)}%"></div>
          <div class="absolute top-0 bottom-0 left-1/2 w-0.5 bg-amber-300 shadow-[0_0_6px_#fbbf24]"></div>
        </div>
      </div>

      <!-- 4. Dòng Tiền Hợp Đồng (OI 5p · 15p · 1H x Giá) + Nhịp BTC + RS 3h & Funding gọn 2 ô -->
      <div class="grid grid-cols-2 gap-2 pt-1">
        <div class="p-2 rounded-xl bg-black/45 border border-white/10">
          <div class="text-[10px] text-gray-400 uppercase font-bold">Tiền Hợp Đồng (OI 5p·15p·1H)</div>
          <div class="text-[12px] font-black ${a.oiQuadrant.tone} mt-0.5">${a.oiQuadrant.label}</div>
          <div class="text-[11px] text-gray-300 mono-font">${a.oiQuadrant.detail}</div>
          ${(() => {
            const o15 = Number(state.oiChange15mPct || 0);
            const o1h = Number(state.oiChange1hPct || 0);
            const p1h = Number(state.oiPrice1hPct || 0);
            if (Math.abs(o15) < 0.001 && Math.abs(o1h) < 0.001) return "";
            const c15 = o15 >= 0 ? "text-emerald-300" : "text-rose-300";
            const c1h = o1h >= 0 ? "text-emerald-300" : "text-rose-300";
            let h1Tag = "";
            if (o1h >= 0.4 && p1h >= 0.2) h1Tag = "Tiền mới LONG";
            else if (o1h >= 0.4 && p1h <= -0.2) h1Tag = "Tiền mới SHORT";
            else if (o1h <= -0.4 && p1h >= 0.2) h1Tag = "Short Cover";
            else if (o1h <= -0.4 && p1h <= -0.2) h1Tag = "Long thanh lý";
            return `<div class="text-[9.5px] text-gray-300 mono-font mt-0.5 flex flex-wrap items-center gap-x-1.5">
              <span title="Biến động Open Interest 15 phút gần nhất">Δ15p:<strong class="${c15}">${o15 >= 0 ? "+" : ""}${o15.toFixed(2)}%</strong></span>
              <span title="Biến động Open Interest 1 giờ gần nhất">Δ1H:<strong class="${c1h}">${o1h >= 0 ? "+" : ""}${o1h.toFixed(2)}%</strong></span>
              ${h1Tag ? `<span class="text-cyan-300 font-bold">· ${h1Tag}</span>` : ""}
            </div>`;
          })()}
        </div>
        <div class="p-2 rounded-xl bg-black/45 border ${a.btcPumpDanger || a.btcDumpDanger ? "border-rose-400/60 bg-rose-500/10" : "border-white/10"}">
          <div class="text-[9px] text-gray-400 uppercase font-bold">${a.isTradfiAsset ? "Bối Cảnh TradFi &amp; Funding" : "BTC (3p·5p) · RS 3h &amp; Fund"}</div>
          ${a.isTradfiAsset
            ? `<div class="text-[11px] font-bold text-cyan-300 mono-font mt-0.5">🏛️ ${a.h1Label}</div>`
            : `<div class="text-[10px] font-bold text-white mono-font mt-0.5 flex flex-wrap items-center gap-x-1.5">
                <span title="Biến động BTC 3 phút gần nhất">3p:<span class="${a.btc3m >= 0 ? "text-emerald-400" : "text-rose-400"}">${a.btc3m >= 0 ? "+" : ""}${a.btc3m.toFixed(2)}%</span></span>
                <span title="Biến động BTC 5 phút gần nhất">5p:<span class="${a.btc5m >= 0 ? "text-emerald-400" : "text-rose-400"}">${a.btc5m >= 0 ? "+" : ""}${a.btc5m.toFixed(2)}%</span></span>
                <span title="Sức mạnh tương đối coin so với BTC trong 3 giờ">RS3h:<span class="${rs12Val >= 0 ? "text-emerald-300" : "text-rose-300"}">${rs12Val >= 0 ? "+" : ""}${rs12Val.toFixed(1)}%</span></span>
              </div>`
          }
          <div class="text-[10px] text-gray-400 mono-font">Fund: ${a.fundingPct >= 0 ? "+" : ""}${a.fundingPct.toFixed(4)}% · ADX:${a.adx15.toFixed(0)}</div>
        </div>
      </div>
    `;
    setHtmlIfChanged("spVisualMetersBox", metersHtml);
  }

  // Tách 2 cột song song: TƯỜNG ĐỠ MUA (Trái - Xanh) vs TƯỜNG CHẶN BÁN (Phải - Đỏ) kiểu bàn chuyên gia Long/Short!
  function renderOrderbookLadder(a) {
    const el = document.getElementById("spOrderbookLadder");
    const spEl = document.getElementById("spSpreadPill");
    if (spEl) {
      spEl.textContent = `Spread: ${a.spreadPct.toFixed(3)}%`;
      spEl.className = a.spreadPct > a.profile.maxSpreadPct
        ? "text-[10px] mono-font font-bold text-rose-400"
        : "text-[10px] mono-font text-emerald-300";
    }
    if (!el) return;

    const topBids = state.orderbook.bids
      .filter(x => x[0] <= a.price * 1.001)
      .map(x => ({ price: x[0], usd: x[0] * x[1], dist: ((x[0] - a.price) / Math.max(a.price, 1e-12)) * 100 }))
      .sort((x, y) => y.usd - x.usd).slice(0, 5);
    const topAsks = state.orderbook.asks
      .filter(x => x[0] >= a.price * 0.999)
      .map(x => ({ price: x[0], usd: x[0] * x[1], dist: ((x[0] - a.price) / Math.max(a.price, 1e-12)) * 100 }))
      .sort((x, y) => y.usd - x.usd).slice(0, 5);
    const maxUsd = Math.max(1, ...topBids.map(x => x.usd), ...topAsks.map(x => x.usd));

    const optNote = state.optionsLevels
      ? `<div class="p-1.5 rounded-lg bg-amber-500/10 border border-amber-400/30 text-[10px] text-amber-200 mono-font flex justify-between mb-1.5">
          <span>🎯 Options Deribit:</span>
          <span>Cản <strong class="text-rose-300">${fmtPrice(state.optionsLevels.callWall.strike)}</strong> · Đỡ <strong class="text-emerald-300">${fmtPrice(state.optionsLevels.putWall.strike)}</strong></span>
        </div>`
      : "";

    const renderWallList = (rows, isAsk) => rows.length ? rows.map((r, idx) => {
      const wPct = Math.max(10, Math.min(100, (r.usd / maxUsd) * 100));
      return `
        <div class="relative flex items-center justify-between px-1.5 py-1 rounded text-[10px] mono-font overflow-hidden bg-black/30">
          <div class="absolute inset-y-0 ${isAsk ? "left-0 bg-rose-500/25" : "right-0 bg-emerald-500/25"}" style="width:${wPct.toFixed(0)}%"></div>
          <span class="relative z-10 font-bold ${isAsk ? "text-rose-300" : "text-emerald-300"}">${idx === 0 ? "🧱 " : ""}${fmtPrice(r.price)}</span>
          <span class="relative z-10 text-gray-200 font-semibold">${fmtCompactUsd(r.usd)}</span>
        </div>
      `;
    }).join("") : `<div class="text-[10px] text-gray-500 text-center py-2">Đang tải...</div>`;

    const obHtml = `
      ${optNote}
      <div class="flex justify-between text-[10px] font-bold mb-1">
        <span class="text-emerald-400">Tường Đỡ Mua: ${a.obBidPct.toFixed(0)}%</span>
        <span class="text-rose-400">Tường Chặn Bán: ${a.obAskPct.toFixed(0)}%</span>
      </div>
      <div class="w-full h-2 rounded-full overflow-hidden flex bg-white/10 mb-2">
        <div class="h-full bg-emerald-500 transition-all duration-300" style="width:${a.obBidPct.toFixed(1)}%"></div>
        <div class="h-full bg-rose-500 transition-all duration-300" style="width:${a.obAskPct.toFixed(1)}%"></div>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div class="space-y-1">
          <div class="text-[9px] font-black text-emerald-300 uppercase text-center bg-emerald-500/10 py-0.5 rounded">🟢 Top 5 Tường Mua (Đỡ Dưới)</div>
          ${renderWallList(topBids, false)}
        </div>
        <div class="space-y-1">
          <div class="text-[9px] font-black text-rose-300 uppercase text-center bg-rose-500/10 py-0.5 rounded">🔴 Top 5 Tường Bán (Chặn Trên)</div>
          ${renderWallList(topAsks, true)}
        </div>
      </div>
      <div id="spOrderbookLivePx" class="mt-1.5 py-0.5 text-center text-[10px] font-bold text-amber-300 mono-font bg-amber-400/10 rounded border border-amber-400/20">
        Giá khớp hiện tại: ${fmtPrice(a.price)}
      </div>
    `;
    setHtmlIfChanged("spOrderbookLadder", obHtml);
  }

  function renderCompactSideCard(side, score, checks, plan, profile, cleanPair, analysisObj) {
    const isLong = side === "LONG";
    const totalCols = checks.length || 8;
    const elgC = analysisObj?.vwap3tf?.entryLight?.code || "";
    const sideUnlocked = elgC === (isLong ? "LONG_READY" : "SHORT_READY");
    const sideBlocked = analysisObj && (
      elgC === "BLOCK" ||
      hasBlockingTrapForSide(analysisObj.redTraps, side) ||
      (isLong ? (analysisObj.h1Trend === "BEAR" || analysisObj.h4Trend === "BEAR" || analysisObj.belowAll3Vwap) : (analysisObj.h1Trend === "BULL" || (analysisObj.h4Trend === "BULL" && analysisObj.assetKey !== "ALTCOIN" && analysisObj.assetKey !== "MAJOR") || analysisObj.aboveAll3Vwap))
    );
    const readyBorder = (score >= 6 && sideUnlocked)
      ? (isLong ? "border-emerald-400 shadow-lg shadow-emerald-500/20" : "border-rose-400 shadow-lg shadow-rose-500/20")
      : (sideBlocked ? "border-rose-500/45" : (isLong ? "border-emerald-500/25" : "border-rose-500/25"));
    const statusChip = sideBlocked
      ? `⛔ ĐANG KHÓA (${score}/${totalCols})`
      : ((score >= 6 && sideUnlocked)
          ? (isLong ? `🟢 MỞ KHÓA MUA OOS (${score}/${totalCols})!` : `🔴 MỞ KHÓA BÁN OOS (${score}/${totalCols})!`)
          : (score >= 6
              ? `⚠️ CHỈ LIMIT / CHỜ (${score}/${totalCols})`
              : (score >= 5
                  ? (isLong ? `🟡 TẦM NGẮM MUA (${score}/${totalCols})` : `🟡 TẦM NGẮM BÁN (${score}/${totalCols})`)
                  : `⚪ CHƯA ĐỦ CHUẨN (${score}/${totalCols})`)));
    const statusChipCls = sideBlocked
      ? "bg-rose-500/25 text-rose-200 border border-rose-400/50"
      : ((score >= 6 && sideUnlocked)
          ? (isLong ? "bg-emerald-500/25 text-emerald-200 animate-pulse" : "bg-rose-500/25 text-rose-200 animate-pulse")
          : (score >= 6 ? "bg-amber-500/20 text-amber-200 border border-amber-400/45" : "bg-white/5 text-gray-300"));

    const rowsHtml = checks.map(c => `
      <div class="p-2.5 rounded-xl border ${c.pass ? (isLong ? "bg-emerald-500/[0.06] border-emerald-500/25" : "bg-rose-500/[0.06] border-rose-500/25") : "bg-black/35 border-white/5"}">
        <div class="flex items-center justify-between gap-2 text-[11px]">
          <span class="font-bold text-white leading-tight">${c.title}</span>
          <span class="px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 ${c.pass ? (isLong ? "bg-emerald-500/25 text-emerald-300" : "bg-rose-500/25 text-rose-300") : "bg-white/10 text-gray-400"}">${c.pass ? "✓ ĐẠT" : "⏳ CHỜ"}</span>
        </div>
        <div class="flex items-center justify-between gap-2 text-[10px] mono-font mt-1">
          <span class="${c.pass ? (isLong ? "text-emerald-300" : "text-rose-300") : "text-amber-300"} font-bold">${c.curText}</span>
          <span class="text-gray-400">Chuẩn: ${c.reqText}</span>
        </div>
        <div class="w-full h-1 rounded-full bg-white/10 overflow-hidden mt-1.5 mb-1">
          <div class="h-full rounded-full ${c.pass ? (isLong ? "bg-emerald-400" : "bg-rose-400") : "bg-amber-500/70"}" style="width:${Math.max(5, Math.min(100, c.pct || 0))}%"></div>
        </div>
        <div class="text-[10px] text-gray-400 leading-snug">${c.explain}</div>
      </div>
    `).join("");
    const dispSlPct = Number(plan.slPct || profile.slPct);
    const dispTpPct = Number(plan.tp1Pct || profile.tp1Pct);

    return `
      <div class="kenzo-card p-3.5 border ${readyBorder} space-y-2.5">
        <div class="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
          <div>
            <div class="text-xs sm:text-sm font-black ${isLong ? "text-emerald-400" : "text-rose-400"}">
              ${isLong ? "🟢 8 TRỤ CHUẨN QUỸ PHE MUA (LONG)" : "🔴 8 TRỤ CHUẨN QUỸ PHE BÁN (SHORT)"}
            </div>
            <div class="text-[10px] text-gray-400">${isLong ? profile.LONG.hint : profile.SHORT.hint}</div>
          </div>
          <span class="px-2.5 py-1 rounded-lg text-[10px] font-black shrink-0 ${statusChipCls}">${statusChip}</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          ${rowsHtml}
        </div>

        <!-- Thước Kế Hoạch Giá 1 Dòng Trực Quan (Tự động giãn SL Động khi Bom Râu ATR!) -->
        <div class="p-2.5 rounded-xl bg-black/50 border border-white/10 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[10px] font-black text-amber-300 uppercase">🎯 Thước Kế Hoạch (${profile.shortBadge}${dispSlPct > profile.slPct ? " · SL ĐỘNG ATR" : ""})</span>
            <a href="https://www.binance.com/vi/futures/${cleanPair}" target="_blank" rel="noopener noreferrer"
              class="text-[10px] font-black px-2.5 py-1 rounded-lg ${isLong ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 hover:bg-emerald-500/30" : "bg-rose-500/20 text-rose-300 border border-rose-400/40 hover:bg-rose-500/30"} transition">
              Mở Binance Đặt Lệnh ↗
            </a>
          </div>
          <div class="grid grid-cols-5 gap-1 text-center text-[10px] mono-font">
            <div class="p-1.5 rounded-lg bg-rose-500/10 border border-rose-500/25">
              <div class="text-[8px] text-rose-300">Cắt lỗ -${dispSlPct}%</div>
              <div class="text-rose-200 font-bold">${fmtPrice(plan.sl)}</div>
            </div>
            <div class="p-1.5 rounded-lg bg-white/[0.06] border border-white/15">
              <div class="text-[8px] text-gray-300">Giá vào</div>
              <div class="text-white font-black">${fmtPrice(plan.entry)}</div>
            </div>
            <div class="p-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/25">
              <div class="text-[8px] text-cyan-300">Chốt nhanh</div>
              <div class="text-cyan-200 font-bold">${fmtPrice(plan.scalp)}</div>
            </div>
            <div class="p-1.5 rounded-lg bg-amber-500/10 border border-amber-500/25">
              <div class="text-[8px] text-amber-300">Hòa vốn +${profile.bePct}%</div>
              <div class="text-amber-200 font-bold">${fmtPrice(plan.be)}</div>
            </div>
            <div class="p-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
              <div class="text-[8px] text-emerald-300">TP1 +${dispTpPct}%</div>
              <div class="text-emerald-200 font-bold">${fmtPrice(plan.tp1)}</div>
            </div>
          </div>
          <div class="text-[10px] ${state.autoAdoptEnabled ? "text-emerald-300" : "text-amber-300"}">
            🛡️ ${state.autoAdoptEnabled
              ? (state.manualTamTangEnabled
                  ? "Bảo Hộ Lệnh Tay + TAM TẦNG V4.1 ĐANG BẬT: Vào lệnh trên Binance xong rời máy, PC2 tự cài SL/TP theo ATR + Cushion SL + Flash BE + Chốt 50% TP1 & Gồng 50% Runner!"
                  : "Bảo Hộ Lệnh Tay ĐANG BẬT (Chỉ SL/TP Cứng + Trailing): Tích ô 🛡️ Tam Tầng V4.1 Lệnh Tay trên thanh công cụ nếu muốn PC2 tự chốt 50% TP1 & gồng 50% Runner khi bận.")
              : "Bảo Hộ Lệnh Tay PC2 đang TẮT — bật ở tab Điều Khiển nếu muốn Bot tự kéo SL/TP hộ."}
          </div>
        </div>
      </div>
    `;
  }

  function renderUI(forceChartFull = false, preserveViewport = false) {
    if (!state.activeTab) return;

    // 3 Đồng hồ đếm ngược
    const nowSec = Math.floor(Date.now() / 1000);
    const rem1m = 60 - (nowSec % 60);
    const rem15m = 900 - (nowSec % 900);
    const elC1 = document.getElementById("spClock1m");
    const elC15 = document.getElementById("spClock15m");
    const elFund = document.getElementById("spClockFunding");
    if (elC1) elC1.textContent = `00:${String(rem1m).padStart(2, "0")}`;
    if (elC15) elC15.textContent = `${String(Math.floor(rem15m / 60)).padStart(2, "0")}:${String(rem15m % 60).padStart(2, "0")}`;
    if (elFund) {
      if (state.nextFundingTime > Date.now()) {
        const sec = Math.floor((state.nextFundingTime - Date.now()) / 1000);
        elFund.textContent = `${String(Math.floor(sec / 3600)).padStart(2, "0")}:${String(Math.floor((sec % 3600) / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
        elFund.className = sec <= 600 ? "font-black text-rose-400 animate-pulse mono-font" : "font-bold text-gray-200 mono-font";
      } else {
        elFund.textContent = "--:--:--";
      }
    }

    const statusEl = document.getElementById("spStreamStatus");
    if (statusEl) statusEl.textContent = state.streamStatus;

    if (state.unsupportedSymbol) {
      clearChartOverlaysAndSeries();
      const box = document.getElementById("spDualSidesContainer");
      if (box) {
        box.innerHTML = `
          <div class="col-span-1 lg:col-span-2 kenzo-card p-6 border-amber-400/30 text-center space-y-2">
            <div class="text-2xl">📡</div>
            <div class="text-sm font-bold text-white">Cặp ${escapeHtml(formatDisplayPair(state.symbol))} hiện không có luồng trực tiếp trên Binance Futures công khai</div>
            <div class="text-xs text-gray-400">Có thể đây là mã cổ phiếu đang ngoài giờ giao dịch. Anh chọn mã khác ở thanh trên nhé.</div>
          </div>
        `;
      }
      return;
    }

    const a = computeFullAnalysis();
    if (!a) return;

    // Đồng bộ cặp đang xem vào Khay Canh Nhanh (khớp 100% M/B và % với 4 Khiên Veto + Ngược 3 VWAP + BTC Flash + LOW_ATR_CHOP)
    const curReady = (a.longScore >= state.minScoreThreshold && a.bullPower >= state.minPowerThreshold && a.shortScore <= 4 && !a.isLowAtrChopLong && !a.vetoStructLong && !a.vetoCvdLong && !a.belowAll3Vwap && !a.isAtrBomb && !isCounterBtcFlashBlocked(a.symbol, "LONG"))
      ? "LONG"
      : ((a.shortScore >= state.minScoreThreshold && a.bearPower >= state.minPowerThreshold && a.longScore <= 4 && !a.isLowAtrChopShort && !a.vetoStructShort && !a.vetoCvdShort && !a.aboveAll3Vwap && !a.isAtrBomb && !isCounterBtcFlashBlocked(a.symbol, "SHORT")) ? "SHORT" : "WAIT");
    state.watchScores.set(a.symbol, {
      price: a.price, longScore: a.longScore, shortScore: a.shortScore,
      bullPower: a.bullPower, bearPower: a.bearPower,
      assetBadge: a.profile.shortBadge,
      entryLightCode: a.vwap3tf?.entryLight?.code || "",
      readySide: curReady
    });
    renderWatchlistBar();
    renderAlertBanner();
    renderLiveSignalPulseBadge();

    // Header Cặp + Giá + Phân Lớp
    const elSym = document.getElementById("spCurrentSymbol");
    const elPrice = document.getElementById("spCurrentPrice");
    const elChg = document.getElementById("spPriceChgBadge");
    const elAssetBadge = document.getElementById("spAssetClassBadge");
    const elAssetNote = document.getElementById("spAssetClassNote");
    const elTopBin = document.getElementById("spTopBinanceBtn");
    if (elSym) elSym.textContent = a.displaySymbol;
    if (elPrice && (Date.now() - (state.lastFastTickTs || 0)) > 1500) elPrice.textContent = fmtPrice(a.price);
    if (elTopBin) elTopBin.href = `https://www.binance.com/vi/futures/${a.symbol}`;
    if (elChg) {
      elChg.textContent = `${a.symChg15m >= 0 ? "+" : ""}${a.symChg15m.toFixed(2)}% (15p)`;
      elChg.className = a.symChg15m >= 0
        ? "px-2 py-0.5 rounded-lg text-[11px] font-black mono-font bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
        : "px-2 py-0.5 rounded-lg text-[11px] font-black mono-font bg-rose-500/15 text-rose-300 border border-rose-500/30";
    }
    if (elAssetBadge) {
      elAssetBadge.textContent = a.profile.label;
      elAssetBadge.className = `px-2.5 py-0.5 rounded-full text-[10px] font-black border ${a.profile.badgeClass}`;
    }
    const elH1Badge = document.getElementById("spH1TrendBadge");
    if (elH1Badge) {
      elH1Badge.textContent = a.h1Label;
      elH1Badge.className = `px-2 py-0.5 rounded-full text-[10px] font-black border ${a.h1Class}`;
    }
    if (elAssetNote) elAssetNote.textContent = a.profile.note;

    // [V4.1.8 PRO — PRIORITY DECISION HUD CỠ TO]: Gộp Đèn Quyết Định + Vị Trí Sóng + La Bàn MTF 4 Khung + VWAP 15p
    // vào 1 khung quan sát trọng tâm 2 cột (cỡ chữ lớn rõ nét 13px–15px, liếc 1 giây nắm trọn tình hình!)
    const mtfBar = document.getElementById("spMtfConfluenceBar");
    if (mtfBar && a.mtf) {
      const elg = (a.vwap3tf && a.vwap3tf.entryLight) ? a.vwap3tf.entryLight : {};
      const ictHud = a.ict || null;
      const aboveVw = a.price >= a.vwap15;
      const vwGuide = aboveVw
        ? `<span class="text-emerald-300 font-black text-[12px] sm:text-[12.5px]" title="VWAP 15p (48 nến = 12 giờ) là giá vốn trung bình cá mập. Giá TRÊN VWAP → phe Mua đang lãi → ưu tiên LONG thuận sóng!">🟡 TRÊN VWAP 15p (${a.vwapZ >= 0 ? "+" : ""}${a.vwapZ.toFixed(1)}σ) · Ưu tiên LONG</span>`
        : `<span class="text-rose-300 font-black text-[12px] sm:text-[12.5px]" title="VWAP 15p (48 nến = 12 giờ) là giá vốn trung bình cá mập. Giá DƯỚI VWAP → phe Mua đang kẹp lỗ → ưu tiên SHORT, cấm bắt dao LONG!">🟡 DƯỚI VWAP 15p (${a.vwapZ.toFixed(1)}σ) · Ưu tiên SHORT</span>`;
      const hudBorderCls = (elg.code === "LONG_READY")
        ? "border-emerald-400/80 bg-emerald-950/30 shadow-[0_0_20px_rgba(16,185,129,0.22)]"
        : (elg.code === "SHORT_READY")
          ? "border-rose-400/80 bg-rose-950/30 shadow-[0_0_20px_rgba(244,63,94,0.22)]"
          : (elg.code === "BLOCK")
            ? "border-rose-500/85 bg-[#200c1b] sp-warn-pulse-danger"
            : "border-amber-400/85 bg-amber-950/25 sp-warn-pulse-amber";
      const elgBeaconCls = (elg.code === "BLOCK")
        ? " sp-beacon-danger"
        : ((elg.code === "WARN_FOMO" || elg.code === "WARN_WICK" || elg.code === "WARN_H1_NEUTRAL" || elg.code === "WARN_POC" || elg.code === "WARN_FVG_1H" || elg.code === "WAIT_LONG_1M" || elg.code === "WAIT_SHORT_1M") ? " sp-beacon-amber" : "");
      const isRiskyZoneHud = Boolean(ictHud && ictHud.zoneLabel && /ĐU ĐỈNH|ĐU ĐÁY|LƯNG CHỪNG/i.test(ictHud.zoneLabel));
      const ictZoneBadgeHud = (ictHud && ictHud.zoneLabel)
        ? `<span class="px-2.5 py-1 rounded-md border font-black text-[12px] ${ictHud.zoneCls}${isRiskyZoneHud ? " sp-beacon-amber" : ""}" title="Vị trí giá hiện tại trong sóng Dealing Range 15p/5p (≥0.50 là vùng chiết khấu/OTE xác suất cao)">${escapeHtml(ictHud.zoneLabel)}</span>`
        : "";
      const mtfHtml = `
        <div class="w-full grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center p-2.5 sm:p-3 rounded-xl border-2 ${hudBorderCls} transition-colors">
          <div class="lg:col-span-7 flex flex-col gap-1.5 min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-3 py-1 rounded-lg border font-black text-[14px] sm:text-[15px] tracking-tight ${elg.cls || "bg-white/10 text-white border-white/20"}${elgBeaconCls}">${escapeHtml(elg.label || "⏳ Đang tính tín hiệu...")}</span>
              ${ictZoneBadgeHud}
            </div>
            <div class="text-[12.5px] sm:text-[13px] font-bold text-white leading-snug">${escapeHtml(elg.actionHint || "")}</div>
          </div>
          <div class="lg:col-span-5 flex flex-col lg:items-end gap-1.5 lg:border-l lg:border-white/15 lg:pl-3">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="font-black text-cyan-300 text-[11.5px] mr-0.5">🧭 MTF:</span>
              <span class="px-2 py-0.5 rounded-md border font-black text-[11.5px] sm:text-[12px] ${a.mtf.m1.cls}">1p ${a.mtf.m1.txt}</span>
              <span class="px-2 py-0.5 rounded-md border font-black text-[11.5px] sm:text-[12px] ${a.mtf.m5.cls}">5p ${a.mtf.m5.txt}</span>
              <span class="px-2 py-0.5 rounded-md border font-black text-[11.5px] sm:text-[12px] ${a.mtf.m15.cls}">15p ${a.mtf.m15.txt}</span>
              <span class="px-2 py-0.5 rounded-md border font-black text-[11.5px] sm:text-[12px] ${a.mtf.h1.cls}">1H ${a.mtf.h1.txt}</span>
              ${a.mtf.h4 ? `<span class="px-2 py-0.5 rounded-md border font-black text-[11.5px] sm:text-[12px] ${a.mtf.h4.cls}" title="Xu hướng khung 4H tính từ 120 nến 1H (Cấm vào ngược 4H)">4H ${a.mtf.h4.txt}</span>` : ""}
            </div>
            <div>${vwGuide}</div>
          </div>
        </div>
      `;
      setHtmlIfChanged("spMtfConfluenceBar", mtfHtml);
    }

    // [V4.1.2 PRO]: Kiểm tra chuông cảnh báo chạm mốc giá (VWAP / POC / Mốc Ngày) theo thời gian thực
    checkPriceAlerts(state.symbol, a.price);

    // [V4.1.2 PRO]: Render Đèn Hội Tụ Entry 3 Khung VWAP (1p · 5p · 15p) + POC 24h & Thước Copy Giá (VN , / EN .) + Chuông Chạm Mốc 🔔
    const v3Bar = document.getElementById("spVwap3tfRulerBar");
    if (v3Bar && a.vwap3tf) {
      const v3 = a.vwap3tf;
      const elg = v3.entryLight || {};
      const p1Raw = fmtPrice(v3.vwap1m);
      const p5Raw = fmtPrice(v3.vwap5m);
      const p15Raw = fmtPrice(v3.vwap15m);
      const pocRaw = fmtPrice(v3.poc24h);
      const p1Str = fmtCopyPrice(p1Raw);
      const p5Str = fmtCopyPrice(p5Raw);
      const p15Str = fmtCopyPrice(p15Raw);
      const pocStr = fmtCopyPrice(pocRaw);
      const fmtD = (d) => `${d >= 0 ? "+" : ""}${Number(d || 0).toFixed(2)}%`;
      const tfViName = state.timeframe === "1m" ? "1p" : (state.timeframe === "5m" ? "5p" : "15p");
      const pillChip = (levelId, label, rawPriceDot, dispPrice, distPct, above, accentCls, activeTfTag) => {
        const dirBadge = above
          ? `<span class="text-emerald-300 font-black">▲${fmtD(distPct)}</span>`
          : `<span class="text-rose-300 font-black">▼${fmtD(distPct)}</span>`;
        const tfRing = activeTfTag ? " ring-1 ring-amber-300/70" : "";
        const alKey = `${state.symbol}:${levelId}`;
        const isArmed = Boolean(state.priceAlerts && state.priceAlerts.has(alKey));
        const bellCls = isArmed
          ? "bg-sky-400/25 text-sky-200 border-sky-400/70 ring-1 ring-sky-400/60"
          : "bg-white/[0.06] text-gray-300 border-white/15 hover:bg-sky-400/20 hover:text-sky-200";
        return `
          <span class="inline-flex items-stretch rounded-md border bg-black/55 ${accentCls}${tfRing} overflow-hidden text-[11px]">
            <button type="button" data-copy-price="${dispPrice}" data-copy-label="${label}"
              title="Bấm để copy giá ${dispPrice} (${label}) dán thẳng vào Binance (${state.copyDecimalComma ? "chuẩn VN dấu phẩy ," : "chuẩn EN dấu chấm ."})"
              class="sp-copy-vwap-btn inline-flex items-center gap-1.5 px-2.5 py-1 hover:bg-white/10 active:scale-95 transition cursor-pointer">
              <span class="font-bold opacity-90">${label}:</span>
              <strong class="text-white text-[11.5px]">${dispPrice}</strong>
              ${dirBadge}
              <span class="text-[10px] px-1 py-0.2 rounded bg-white/10 text-gray-200">📋</span>
            </button>
            <button type="button" data-alert-id="${levelId}" data-alert-label="${label}" data-alert-price="${rawPriceDot}"
              title="${isArmed ? `Đang bật chuông chạm mốc ${label} — bấm để hủy` : `Bấm đặt chuông kêu ngay khi giá chạm ${label} (${dispPrice})`}"
              class="sp-alert-vwap-btn px-2 py-1 border-l text-[11px] font-black transition cursor-pointer ${bellCls}">
              ${isArmed ? "🔔✓" : "🔔"}
            </button>
          </span>`;
      };
      const all4Text = `${a.displaySymbol} | Giá:${fmtCopyPrice(fmtPrice(a.price))} | VWAP1p:${p1Str} (${fmtD(v3.dist1mPct)}) | VWAP5p:${p5Str} (${fmtD(v3.dist5mPct)}) | VWAP15p:${p15Str} (${fmtD(v3.dist15mPct)}) | POC24h:${pocStr} (${fmtD(v3.distPocPct)}) | ${elg.label || ""}`;
      const dl = state.dailyLevels || { pdh: 0, pdl: 0, dayOpen: 0 };
      let dailyRowHtml = "";
      if (state.showDailyLevels && (dl.pdh > 0 || dl.pdl > 0 || dl.dayOpen > 0)) {
        const mkDlChip = (id, lbl, val, cls) => {
          if (!(val > 0)) return "";
          const rawD = fmtPrice(val);
          const dPct = ((a.price - val) / val) * 100;
          return pillChip(id, lbl, rawD, fmtCopyPrice(rawD), dPct, a.price >= val, cls, false);
        };
        dailyRowHtml = `
          <div class="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/10">
            <span class="text-[9px] font-black text-sky-300 uppercase">📍 Mốc Ngày:</span>
            ${mkDlChip("PDH", "PDH", dl.pdh, "border-rose-400/45 text-rose-200")}
            ${mkDlChip("DOPEN", "Mở ngày", dl.dayOpen, "border-slate-400/45 text-slate-200")}
            ${mkDlChip("PDL", "PDL", dl.pdl, "border-emerald-400/45 text-emerald-200")}
          </div>`;
      }
      // [V4.1.5 PRO]: Dòng ICT Smart Limit (CE FVG + OTE 0.62 / 0.705) siêu gọn với Copy dấu VN/EN & Chuông 1-click 🔔
      const ict = a.ict || null;
      let ictRowHtml = "";
      if (ict && (ict.smartLimit > 0 || ict.hasDr || ict.hasFvg)) {
        const mkIctChip = (id, lbl, val, cls, ring) => {
          if (!(val > 0)) return "";
          const rawD = fmtPrice(val);
          const dPct = ((a.price - val) / val) * 100;
          return pillChip(id, lbl, rawD, fmtCopyPrice(rawD), dPct, a.price >= val, cls, ring);
        };
        const oppBadge = ict.hasOppFvg
          ? `<span class="text-[10.5px] px-2 py-0.5 rounded border border-amber-400/65 bg-amber-400/20 text-amber-100 font-black sp-beacon-amber" title="Có vùng FVG ngược chiều nằm ngay trước TP1 — không FOMO Market, ưu tiên chờ hồi về Smart Limit / OTE 0.705">⚠️ FVG Cản TP1</span>`
          : "";
        const farBadge = ict.isFarLimit
          ? `<span class="text-[10.5px] px-2 py-0.5 rounded border border-sky-400/55 bg-sky-500/15 text-sky-200 font-black" title="Mốc ICT đang cách giá > 1.2% (sóng đã chạy mạnh). Nếu Đồng Hồ >= 6/8 & 3 khung VWAP thuận, ưu tiên bám VWAP 1p / 5p thay vì chờ OTE tít xa!">📍 Mốc xa (${ict.smartDistPct.toFixed(1)}%) → Bám VWAP 1p/5p</span>`
          : "";
        const guideBtnHtml = `<button type="button" class="sp-toggle-ict-guide-btn text-[10.5px] px-2 py-0.5 rounded border cursor-pointer transition font-bold ${state.showIctGuide ? "border-violet-400/70 bg-violet-500/25 text-violet-100" : "border-white/20 bg-white/[0.06] text-gray-200 hover:bg-white/15"}" title="Mở/đóng hướng dẫn nhanh cách phối hợp Đồng Hồ + VWAP + ICT OTE/FVG theo khung 1p/5p/15p">${state.showIctGuide ? "✕ Đóng HD" : "❓ Cách dùng"}</button>`;
        const guidePanelHtml = state.showIctGuide ? `
          <div class="mt-1.5 p-2.5 rounded-lg border border-violet-400/40 bg-violet-950/45 text-[11.5px] text-gray-100 leading-relaxed space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="font-black text-violet-200">📘 HIỂU NHANH CE FVG vs OTE &amp; CÁCH PHỐI HỢP ĐỒNG HỒ + VWAP</span>
              <button type="button" class="sp-toggle-ict-guide-btn text-[10.5px] px-2 py-0.5 rounded border border-violet-400/45 bg-violet-500/25 text-violet-100 font-bold cursor-pointer">✕ Đóng</button>
            </div>
            <div>• <b>CE FVG là gì?</b> <b>FVG</b> là khoảng trống mất cân bằng giá của 3 cây nến (cá mập bơm/xả mạnh), còn <b>CE (50%)</b> là <b>tâm giữa</b> của vùng trống đó — nơi giá hay quay lại chạm rồi bật tiếp. Bấm thẳng ô tím <b>★ Tâm FVG (CE)</b> là copy ngay giá CE FVG để đặt Limit (còn <b>OTE 0.62 / 0.705</b> bên cạnh là mốc hồi sâu hơn để rải lệnh 2 hoặc dự phòng khi không có FVG!).</div>
            <div>• <b>1. Luật sống còn (Chống thua lỗ):</b> CHỈ bấm Market khi <b>Đèn Quyết Định XANH/ĐỎ (LONG/SHORT CHUẨN)</b> + <b>Đồng Hồ ≥ 6/8 &amp; ≥ 70%</b> + <b>0 Bẫy Đỏ cùng chiều</b>. Thấy <b>⚠️ XA VWAP — CẤM ĐU MARKET</b> → tuyệt đối chỉ Copy đặt Limit đón hồi!</div>
            <div>• <b>2. Mốc ICT nằm GẦN (≤ 1.0%, sát VWAP 1p/5p):</b> Bấm Copy ô tím <b>★ Tâm FVG (CE)</b> (lệnh 1) hoặc <b>OTE 0.705</b> (lệnh 2) dán Limit Binance.</div>
            <div>• <b>3. Mốc ICT nằm TÍT XA (&gt; 1.2% — sóng bơm/thác đổ):</b> <u>ĐỪNG chờ OTE tít xa</u> dễ tuột tàu → bám Limit <b>VWAP 1p (40–50%)</b> và <b>VWAP 5p (50–60%)</b> khi Đồng Hồ &amp; MTF thuận!</div>
            <div>• <b>4. Chọn khung nến:</b> <b>15p</b> xem hướng &amp; bật <code>OTE/FVG ✓</code> → <b>5p</b> soi <code>CE FVG 5p</code> đặt Limit → <b>1p</b> bóp cò theo <code>VWAP 1p</code> (tắt <code>OTE/FVG ✕</code> ở 1p cho thoáng nến).</div>
          </div>` : "";
        const _fomoGuideCls = elg.code === "WARN_FOMO" ? " sp-beacon-violet" : "";
        const _b248Ui = a.bom248 || {};
        const bom248BadgesHtml = [
          _b248Ui.proSmt ? `<span class="text-[10px] px-1.5 py-0.5 rounded border border-emerald-400/55 bg-emerald-500/15 text-emerald-200 font-black" title="Smart Money Technique thuận chiều so với BTC (BOM #248)">🟢 PRO-SMT</span>` : "",
          _b248Ui.adverseSmt ? `<span class="text-[10px] px-1.5 py-0.5 rounded border border-rose-400/60 bg-rose-500/20 text-rose-200 font-black" title="Phân kỳ SMT đối kháng với BTC — Auto đã khóa tránh bẫy (BOM #248)">🔴 ADV-SMT</span>` : "",
          _b248Ui.engLqOk ? `<span class="text-[10px] px-1.5 py-0.5 rounded border border-emerald-400/55 bg-emerald-500/15 text-emerald-200 font-black" title="Mẫu quét thanh khoản ENG LQ + vùng POI (+0.15x size mềm, PF 1.38/2.79 — BOM #249C)">🎯 ENG LQ</span>` : "",
          _b248Ui.waveExhausted8b ? `<span class="text-[10px] px-1.5 py-0.5 rounded border border-amber-400/65 bg-amber-500/20 text-amber-200 font-black" title="Sóng 15M cạn lực: ${Number(_b248Ui.qualClosed8||0)}/8 nến đóng đạt ngưỡng — Auto đã chặn (BOM #249A Zero-Timer)">🌊 Sóng cạn (${Number(_b248Ui.qualClosed8||0)}/8)</span>` : (Number(_b248Ui.qualClosed8 || 0) >= 1 ? `<span class="text-[10px] px-1.5 py-0.5 rounded border border-sky-400/45 bg-sky-500/10 text-sky-200 font-bold" title="Độ tươi sóng Zero-Timer: ${Number(_b248Ui.qualClosed8||0)}/8 nến 15M đóng (trần 3/8 — BOM #249A)">📊 Nhịp ${Number(_b248Ui.qualClosed8||0)}/8</span>` : ""),
          _b248Ui.inIctOte ? `<span class="text-[10px] px-1.5 py-0.5 rounded border border-cyan-400/55 bg-cyan-500/15 text-cyan-200 font-black" title="Giá đang trong vùng ICT OTE/Discount (DR=${Number(_b248Ui.drPos||0).toFixed(2)} ≤ 0.62) — hệ số vốn ${Number(_b248Ui.sizeMult||1.0).toFixed(2)}x">💎 ICT OTE ${Number(_b248Ui.sizeMult||1.0).toFixed(2)}x</span>` : "",
          _b248Ui.climaxRvol ? `<span class="text-[10px] px-1.5 py-0.5 rounded border border-amber-400/65 bg-amber-500/20 text-amber-200 font-black" title="Bùng nổ RVol cuối sóng ≥ 2.20x — Auto tạm tránh đu đỉnh/đáy (BOM #252 S20)">🔥 CLIMAX RVol≥2.2x</span>` : "",
          _b248Ui.barExtHit ? `<span class="text-[10px] px-1.5 py-0.5 rounded border border-amber-400/65 bg-amber-500/20 text-amber-200 font-black" title="Nến 15M đóng kéo dài ${Number(_b248Ui.barExtAtr||0).toFixed(2)}×ATR > 1.8×ATR — cấm đuổi nến dài (BOM #248)">⚡ Nến dài &gt;1.8×ATR</span>` : "",
        ].filter(Boolean).join("");
        ictRowHtml = `
          <div class="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-white/10">
            <span class="text-[10.5px] font-black text-violet-300 uppercase" title="Ô tím ★ đầu tiên = Mốc ưu tiên Copy (tâm 50% FVG = CE FVG, không có FVG mới lấy OTE 0.62). Các ô OTE bên cạnh để rải lệnh 2.">🎯 ICT (${ict.side === "SHORT" ? "BÁN" : "MUA"}):</span>
            ${ict.smartLimit > 0 ? mkIctChip("ICT_SMART", ict.smartLabel || "★ Tâm FVG (CE)", ict.smartLimit, `border-violet-400/75 text-violet-100${_fomoGuideCls}`, true) : ""}
            ${ict.hasFvg && ict.fvgCe > 0 && Math.abs(ict.fvgCe - ict.smartLimit) > 1e-12 ? mkIctChip("ICT_FVG", `Tâm FVG ${ict.fvgTf}`, ict.fvgCe, "border-purple-400/45 text-purple-200", false) : ""}
            ${ict.hasDr && ict.ote62 > 0 && Math.abs(ict.ote62 - ict.smartLimit) > 1e-12 ? mkIctChip("ICT_OTE62", "OTE 0.62", ict.ote62, "border-sky-400/35 text-sky-200/90", false) : ""}
            ${ict.hasDr && ict.ote705 > 0 ? mkIctChip("ICT_OTE705", "OTE 0.705", ict.ote705, "border-teal-400/40 text-teal-200/90", false) : ""}
            ${state.showOteFvg && ict.hasDr && ict.ote79 > 0 ? mkIctChip("ICT_OTE79", "OTE 0.79", ict.ote79, "border-indigo-400/35 text-indigo-200/85", false) : ""}
            ${bom248BadgesHtml}
            ${oppBadge}
            ${farBadge}
            ${guideBtnHtml}
          </div>${guidePanelHtml}`;
      }
      const chartModeTxt = state.showVwap3tf
        ? "VWAP chart: 3K"
        : (state.showVwap ? `VWAP chart: ${tfViName}` : "VWAP chart: TẮT");
      const copyToggleBtn = `<button type="button" class="sp-toggle-copy-ruler-btn px-2 py-0.5 rounded border border-white/20 bg-white/[0.06] hover:bg-white/15 text-gray-200 font-bold text-[10.5px] cursor-pointer transition" title="Thu gọn hoặc mở rộng dải mốc Copy giá để nhìn biểu đồ nến rộng hơn">${state.showCopyRuler ? "▴ Thu gọn Copy" : "▾ Mở Mốc Copy (VWAP · POC · ICT)"}</button>`;
      const v3Html = state.showCopyRuler ? `
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[10.5px] font-black text-amber-300 uppercase mr-0.5">📏 VWAP/POC:</span>
            ${pillChip("VWAP1M", "VWAP 1p", p1Raw, p1Str, v3.dist1mPct, v3.above1m, `border-yellow-400/45 text-yellow-200${elg.code === "WARN_FOMO" ? " sp-beacon-amber" : ""}`, state.timeframe === "1m")}
            ${pillChip("VWAP5M", "VWAP 5p", p5Raw, p5Str, v3.dist5mPct, v3.above5m, "border-orange-400/45 text-orange-200", state.timeframe === "5m")}
            ${pillChip("VWAP15M", "VWAP 15p", p15Raw, p15Str, v3.dist15mPct, v3.above15m, "border-fuchsia-400/45 text-fuchsia-200", state.timeframe === "15m")}
            ${pillChip("POC24H", "POC 24h", pocRaw, pocStr, v3.distPocPct, v3.abovePoc, "border-cyan-400/45 text-cyan-200", false)}
          </div>
          <div class="flex items-center gap-1.5">
            <span class="text-[10px] px-1.5 py-0.5 rounded border ${state.showVwap3tf ? "border-yellow-400/35 bg-yellow-400/10 text-yellow-200" : "border-white/10 bg-white/[0.03] text-gray-400"}">${chartModeTxt}</span>
            <button type="button"
              title="Đổi dấu thập phân khi copy dán sang Binance: VN (,) = 0,01759 cho Binance Tiếng Việt | EN (.) = 0.01759 cho Binance Tiếng Anh"
              class="sp-toggle-comma-btn px-2 py-0.5 rounded border font-black text-[10.5px] active:scale-95 transition cursor-pointer ${state.copyDecimalComma ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200" : "border-sky-400/50 bg-sky-500/15 text-sky-200"}">
              ${state.copyDecimalComma ? "VN (,)" : "EN (.)"}
            </button>
            <button type="button" data-copy-price="${escapeHtml(all4Text)}" data-copy-label="4 mốc VWAP + POC" data-copy-mode="summary"
              title="Copy toàn bộ 4 mốc giá + trạng thái Đèn Hội Tụ"
              class="sp-copy-vwap-btn px-2 py-0.5 rounded border border-white/20 bg-white/[0.07] hover:bg-white/15 text-gray-100 font-bold text-[10.5px] active:scale-95 transition">
              📋 Copy 4 mốc
            </button>
            ${copyToggleBtn}
          </div>
        </div>
        ${ictRowHtml}
        ${dailyRowHtml}
      ` : `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2 text-[11px] text-gray-200">
            <span class="font-black text-amber-300">📏 Mốc nhanh:</span>
            <span>VWAP 1p: <b class="text-white">${p1Str}</b></span>
            <span>· POC: <b class="text-cyan-200">${pocStr}</b></span>
            ${ict && ict.smartLimit > 0 ? `<span>· ${escapeHtml(ict.smartLabel || "★ Tâm FVG")}: <b class="text-violet-200">${fmtCopyPrice(fmtPrice(ict.smartLimit))}</b></span>` : ""}
          </div>
          ${copyToggleBtn}
        </div>
      `;
      setHtmlIfChanged("spVwap3tfRulerBar", v3Html);
    }

    // [V4.0]: Render Thanh 4 Khiên Veto Cứng + Huy hiệu Chế Độ Giao Dịch (ngay trong Đồng Hồ)
    const vetoStrip = document.getElementById("spV4VetoStrip");
    if (vetoStrip) {
      const vetoBadges = (a.activeVetos && a.activeVetos.length)
        ? a.activeVetos.map(v => `<span class="px-2 py-0.5 rounded bg-rose-500/25 text-rose-100 border border-rose-400/70 font-black sp-beacon-danger">${v.label}</span>`).join("")
        : `<span class="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-400/35 font-bold">🛡️ 4/4 Khiên Veto Sạch</span>`;
      const tradeModeBeacon = /CẤM|KHÓA|DAO RƠI|CẢN TÀU|NGƯỢC/i.test(String(a.tradeMode?.label || "")) ? " sp-beacon-danger" : "";
      setHtmlIfChanged("spV4VetoStrip", `
        <span class="px-2 py-0.5 rounded border font-black ${a.tradeMode.cls}${tradeModeBeacon}">${a.tradeMode.label}</span>
        <div class="flex flex-wrap items-center gap-1.5">${vetoBadges}</div>
      `);
    }

    // Pill Phân Kỳ CVD & Cảnh báo Đối Kháng 60s vs CVD Đa Nến trên đầu biểu đồ 2
    const divEl = document.getElementById("spCvdDivergencePill");
    if (divEl) {
      divEl.textContent = a.absorptionLabel;
      divEl.className = `text-[10px] font-bold px-2 py-0.5 rounded-full border ${a.absorptionPillClass}`;
    }
    const confEl = document.getElementById("spCvdConflictPill");
    if (confEl) {
      if (a.conflict60sLong) {
        confEl.textContent = "⚠️ 60s HỒI GIẢ NGƯỢC CVD XẢ";
        confEl.className = "text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-500/25 text-rose-200 border border-rose-400/60 animate-pulse";
      } else if (a.conflict60sShort) {
        confEl.textContent = "⚠️ 60s XẢ GIẢ NGƯỢC CVD GOM";
        confEl.className = "text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-200 border border-emerald-400/60 animate-pulse";
      } else {
        confEl.className = "hidden";
      }
    }
    const subLeg = document.getElementById("spSubpaneLegendText");
    if (subLeg) {
      subLeg.textContent = state.subpaneMode === "rs"
        ? `⚡ RS = Coin% - BTC% (45p: ${a.rsBtc.rs3 >= 0 ? "+" : ""}${a.rsBtc.rs3.toFixed(2)}% · Trên 0 = Mạnh hơn BTC, Dưới 0 = Yếu hơn BTC)`
        : `▮ Xanh=Mua · ▮ Đỏ=Bán · ━ CVD Cá Mập · CMF20: ${(a.flow.cmf20 * 100).toFixed(0)}%`;
    }

    // Đồng Hồ Kim Speedometer (-85deg Bán mạnh -> 0deg Cân bằng -> +85deg Mua mạnh)
    const needle = document.getElementById("spGaugeNeedle");
    const deg = Math.round(((a.bullPower - 50) / 50) * 85);
    if (needle) needle.setAttribute("transform", `rotate(${deg} 110 102)`);

    const elBigL = document.getElementById("spBigLongScore");
    const elBigS = document.getElementById("spBigShortScore");
    const elBullPct = document.getElementById("spGaugeBullPct");
    const elBearPct = document.getElementById("spGaugeBearPct");
    const elVerdict = document.getElementById("spGaugeVerdict");
    const elPill = document.getElementById("spGaugeVerdictPill");
    if (elBigL) elBigL.textContent = String(a.longScore);
    if (elBigS) elBigS.textContent = String(a.shortScore);
    if (elBullPct) elBullPct.textContent = `${a.bullPower}%`;
    if (elBearPct) elBearPct.textContent = `${a.bearPower}%`;

    // [V2.9.1 FIX]: Tỏa sáng luôn ô điểm PHE MUA / PHE BÁN nếu chính cặp đang mở vừa chạm ngưỡng báo chuông!
    const cardL = document.getElementById("spScoreCardLong");
    const cardS = document.getElementById("spScoreCardShort");
    const curAlertInfo = state.activeAlertChips.get(a.symbol);
    const curAlertFresh = Boolean(curAlertInfo && (Date.now() - curAlertInfo.ts) <= 120000);
    if (cardL) {
      cardL.className = (curAlertFresh && curAlertInfo.side === "LONG")
        ? "p-2.5 rounded-xl border text-center sp-chip-alert-long"
        : "p-2.5 rounded-xl bg-emerald-500/[0.08] border border-emerald-500/30 text-center";
    }
    if (cardS) {
      cardS.className = (curAlertFresh && curAlertInfo.side === "SHORT")
        ? "p-2.5 rounded-xl border text-center sp-chip-alert-short"
        : "p-2.5 rounded-xl bg-rose-500/[0.08] border border-rose-500/30 text-center";
    }

    if (elVerdict && elPill) {
      const reqSc = Math.max(5, Number(state.minScoreThreshold || 6));
      const reqPw = Math.max(60, Number(state.minPowerThreshold || 70));
      const elgCode = a.vwap3tf?.entryLight?.code || "";
      const d1Pct = Number(a.vwap3tf?.dist1mPct || 0);
      const d5Pct = Number(a.vwap3tf?.dist5mPct || 0);
      const hasDangerLong = hasBlockingTrapForSide(a.redTraps, "LONG");
      const hasDangerShort = hasBlockingTrapForSide(a.redTraps, "SHORT");
      const h1OrH4CounterLong = a.h1Trend === "BEAR" || a.h4Trend === "BEAR";
      // [BOM #266 P1-11 + BOM #267E C4 FIX]: Đồng bộ 1-1 với evalEntryLight & PC2 BOM #256 Smart H4 — miễn ALTCOIN & MAJOR SHORT khi H4=BULL!
      const h1OrH4CounterShort = a.h1Trend === "BULL" || (a.h4Trend === "BULL" && a.assetKey !== "ALTCOIN" && a.assetKey !== "MAJOR");
      const isFomoLong = elgCode === "WARN_FOMO" || d1Pct >= 0.85 || d5Pct >= 3.5 || (a.rsi15 >= 74 && a.vwapZ >= 2.0);
      const isFomoShort = elgCode === "WARN_FOMO" || d1Pct <= -0.85 || d5Pct <= -3.5 || (a.rsi15 <= 26 && a.vwapZ <= -2.0);
      const isWickOrH1NeutralWarn = elgCode === "WARN_WICK" || elgCode === "WARN_H1_NEUTRAL" || elgCode === "WARN_FVG_1H";
      const isBom248Warn = Boolean(elgCode && elgCode.startsWith("WARN_") && !isWickOrH1NeutralWarn && elgCode !== "WARN_FOMO" && elgCode !== "WARN_POC");
      const bom248ShortWhy = String(a.vwap3tf?.entryLight?.shortReason || elgCode || "Chặn OOS");
      const vBoxBase = "w-full text-[13.5px] sm:text-[14px] font-black text-center mt-1.5 px-2.5 py-1.5 rounded-lg border-2 leading-snug";
      if (a.isAtrBomb) {
        elVerdict.textContent = `💣 BOM RÂU ATR ${a.atr15.toFixed(1)}% — SL động kẹp biên ${a.effSlPct}% (${a.slAtrRatio.toFixed(2)}×ATR), đứng ngoài!`;
        elVerdict.className = `${vBoxBase} text-rose-100 bg-rose-500/25 border-rose-400/80 sp-warn-pulse-danger`;
        elPill.textContent = "💣 BOM RÂU ATR";
        elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-rose-500/30 text-rose-100 border border-rose-300/80 sp-beacon-danger";
      } else if (a.longScore >= reqSc && a.bullPower >= reqPw && a.shortScore <= 4 && !a.vetoStructLong && !a.vetoCvdLong && !a.belowAll3Vwap) {
        if (elgCode === "BLOCK" || hasDangerLong || h1OrH4CounterLong) {
          const blkWhy = h1OrH4CounterLong ? "Ngược 1H/4H GIẢM" : (hasDangerLong ? "Bẫy Đỏ" : "Lệch khung");
          elVerdict.textContent = `⛔ ĐỦ ĐIỂM MUA (${a.longScore}/8) NHƯNG ĐANG KHÓA (${blkWhy}) — ĐỨNG NGOÀI!`;
          elVerdict.className = `${vBoxBase} text-rose-100 bg-rose-500/25 border-rose-400/85 sp-warn-pulse-danger`;
          elPill.textContent = "⛔ KHÓA MUA";
          elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-rose-500/30 text-rose-100 border border-rose-300/80 sp-beacon-danger";
        } else if (isFomoLong) {
          elVerdict.textContent = `⚠️ ĐỦ LỰC MUA (${a.longScore}/8 · ${a.bullPower}%) NHƯNG XA VWAP (+${d1Pct.toFixed(2)}%) — CẤM MARKET, CHỈ ĐẶT LIMIT HỒI!`;
          elVerdict.className = `${vBoxBase} text-amber-50 bg-amber-500/25 border-amber-400/85 sp-warn-pulse-amber`;
          elPill.textContent = "⚠️ CHỈ LIMIT";
          elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-amber-400/30 text-amber-100 border border-amber-300/85 sp-beacon-amber";
        } else if (isWickOrH1NeutralWarn || a.h1Trend !== "BULL") {
          elVerdict.textContent = elgCode === "WARN_WICK"
            ? `⚠️ ĐỦ LỰC MUA (${a.longScore}/8) NHƯNG RÂU XẢ ĐỈNH ≥40% — CHỈ ĐẶT LIMIT HỒI!`
            : (elgCode === "WARN_FVG_1H"
                ? `⚠️ ĐỦ LỰC MUA (${a.longScore}/8) NHƯNG CÓ TƯỜNG FVG 1H ĐỐI KHÁNG — CHỜ ĐÓNG XUYÊN TƯỜNG!`
                : `⚠️ ĐỦ LỰC MUA (${a.longScore}/8) NHƯNG 1H ĐANG ĐI NGANG — ƯU TIÊN LIMIT SÁT VWAP!`);
          elVerdict.className = `${vBoxBase} text-amber-50 bg-amber-500/25 border-amber-400/85 sp-warn-pulse-amber`;
          elPill.textContent = elgCode === "WARN_WICK" ? "⚠️ RÂU XẢ" : (elgCode === "WARN_FVG_1H" ? "⚠️ FVG 1H" : "⚠️ 1H NGANG");
          elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-amber-400/30 text-amber-100 border border-amber-300/85 sp-beacon-amber";
        } else if (elgCode === "WARN_POC" || elgCode === "WAIT_LONG_1M") {
          elVerdict.textContent = `🟡 ĐỦ LỰC MUA (${a.longScore}/8 · ${a.bullPower}%) — CHỜ ${elgCode === "WARN_POC" ? "VƯỢT POC 24h" : "1P VƯỢT VWAP 1p"} HÃY VÀO!`;
          elVerdict.className = `${vBoxBase} text-amber-100 bg-amber-500/20 border-amber-400/75 sp-warn-pulse-amber`;
          elPill.textContent = "🟡 CHỜ XÁC NHẬN";
          elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-amber-400/25 text-amber-100 border border-amber-300/75 sp-beacon-amber";
        } else if (isBom248Warn || elgCode !== "LONG_READY") {
          elVerdict.textContent = `⚠️ ĐỦ LỰC MUA (${a.longScore}/8 · ${a.bullPower}%) NHƯNG BỘ LỌC OOS ĐANG CHẶN (${bom248ShortWhy}) — TẠM GIỮ AUTO!`;
          elVerdict.className = `${vBoxBase} text-amber-50 bg-amber-500/25 border-amber-400/85 sp-warn-pulse-amber`;
          elPill.textContent = "⚠️ CHẶN OOS";
          elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-amber-400/30 text-amber-100 border border-amber-300/85 sp-beacon-amber";
        } else {
          elVerdict.textContent = `🟢 MỞ KHÓA MUA CHUẨN OOS (1H TĂNG · ${a.longScore}/8 · ${a.bullPower}%) — SẴN SÀNG LONG!`;
          elVerdict.className = `${vBoxBase} text-emerald-100 bg-emerald-500/20 border-emerald-400/80 sp-chip-alert-long`;
          elPill.textContent = `🟢 MUA ${a.longScore}/8`;
          elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-emerald-500/30 text-emerald-100 animate-pulse";
        }
      } else if (a.shortScore >= reqSc && a.bearPower >= reqPw && a.longScore <= 4 && !a.vetoStructShort && !a.vetoCvdShort && !a.aboveAll3Vwap) {
        if (elgCode === "BLOCK" || hasDangerShort || h1OrH4CounterShort) {
          const blkWhy = h1OrH4CounterShort ? "Ngược 1H/4H TĂNG" : (hasDangerShort ? "Bẫy Đỏ" : "Lệch khung");
          elVerdict.textContent = `⛔ ĐỦ ĐIỂM BÁN (${a.shortScore}/8) NHƯNG ĐANG KHÓA (${blkWhy}) — ĐỨNG NGOÀI!`;
          elVerdict.className = `${vBoxBase} text-rose-100 bg-rose-500/25 border-rose-400/85 sp-warn-pulse-danger`;
          elPill.textContent = "⛔ KHÓA BÁN";
          elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-rose-500/30 text-rose-100 border border-rose-300/80 sp-beacon-danger";
        } else if (isFomoShort) {
          elVerdict.textContent = `⚠️ ĐỦ LỰC BÁN (${a.shortScore}/8 · ${a.bearPower}%) NHƯNG XA VWAP (${d1Pct.toFixed(2)}%) — CẤM MARKET, CHỈ ĐẶT LIMIT HỒI!`;
          elVerdict.className = `${vBoxBase} text-amber-50 bg-amber-500/25 border-amber-400/85 sp-warn-pulse-amber`;
          elPill.textContent = "⚠️ CHỈ LIMIT";
          elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-amber-400/30 text-amber-100 border border-amber-300/85 sp-beacon-amber";
        } else if (isWickOrH1NeutralWarn || a.h1Trend !== "BEAR") {
          elVerdict.textContent = elgCode === "WARN_WICK"
            ? `⚠️ ĐỦ LỰC BÁN (${a.shortScore}/8) NHƯNG RÂU RÚT CHÂN ≥40% — CHỈ ĐẶT LIMIT HỒI!`
            : (elgCode === "WARN_FVG_1H"
                ? `⚠️ ĐỦ LỰC BÁN (${a.shortScore}/8) NHƯNG CÓ TƯỜNG FVG 1H ĐỐI KHÁNG — CHỜ ĐÓNG XUYÊN TƯỜNG!`
                : `⚠️ ĐỦ LỰC BÁN (${a.shortScore}/8) NHƯNG 1H ĐANG ĐI NGANG — ƯU TIÊN LIMIT SÁT VWAP!`);
          elVerdict.className = `${vBoxBase} text-amber-50 bg-amber-500/25 border-amber-400/85 sp-warn-pulse-amber`;
          elPill.textContent = elgCode === "WARN_WICK" ? "⚠️ RÂU ĐÁY" : (elgCode === "WARN_FVG_1H" ? "⚠️ FVG 1H" : "⚠️ 1H NGANG");
          elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-amber-400/30 text-amber-100 border border-amber-300/85 sp-beacon-amber";
        } else if (elgCode === "WARN_POC" || elgCode === "WAIT_SHORT_1M") {
          elVerdict.textContent = `🟡 ĐỦ LỰC BÁN (${a.shortScore}/8 · ${a.bearPower}%) — CHỜ ${elgCode === "WARN_POC" ? "THỦNG POC 24h" : "1P THỦNG VWAP 1p"} HÃY VÀO!`;
          elVerdict.className = `${vBoxBase} text-amber-100 bg-amber-500/20 border-amber-400/75 sp-warn-pulse-amber`;
          elPill.textContent = "🟡 CHỜ XÁC NHẬN";
          elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-amber-400/25 text-amber-100 border border-amber-300/75 sp-beacon-amber";
        } else if (isBom248Warn || elgCode !== "SHORT_READY") {
          elVerdict.textContent = `⚠️ ĐỦ LỰC BÁN (${a.shortScore}/8 · ${a.bearPower}%) NHƯNG BỘ LỌC OOS ĐANG CHẶN (${bom248ShortWhy}) — TẠM GIỮ AUTO!`;
          elVerdict.className = `${vBoxBase} text-amber-50 bg-amber-500/25 border-amber-400/85 sp-warn-pulse-amber`;
          elPill.textContent = "⚠️ CHẶN OOS";
          elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-amber-400/30 text-amber-100 border border-amber-300/85 sp-beacon-amber";
        } else {
          elVerdict.textContent = `🔴 MỞ KHÓA BÁN CHUẨN OOS (1H GIẢM · ${a.shortScore}/8 · ${a.bearPower}%) — SẴN SÀNG SHORT!`;
          elVerdict.className = `${vBoxBase} text-rose-100 bg-rose-500/20 border-rose-400/80 sp-chip-alert-short`;
          elPill.textContent = `🔴 BÁN ${a.shortScore}/8`;
          elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-rose-500/30 text-rose-100 animate-pulse";
        }
      } else if (a.bullPower >= 62 && !a.vetoStructLong && !a.vetoCvdLong && !a.belowAll3Vwap) {
        if (elgCode === "BLOCK" || hasDangerLong || h1OrH4CounterLong) {
          const blkWhy = h1OrH4CounterLong ? "Ngược 1H/4H GIẢM" : (hasDangerLong ? "Bẫy Đỏ" : "Lệch khung");
          elVerdict.textContent = `⛔ PHE MUA (${a.longScore}/8 · ${a.bullPower}%) ĐANG BỊ KHÓA (${blkWhy}) — ĐỨNG NGOÀI!`;
          elVerdict.className = `${vBoxBase} text-rose-100 bg-rose-500/25 border-rose-400/85 sp-warn-pulse-danger`;
          elPill.textContent = "⛔ KHÓA MUA";
          elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-rose-500/30 text-rose-100 border border-rose-300/80 sp-beacon-danger";
        } else {
          elVerdict.textContent = `📈 Phe Mua nắm quyền (${a.longScore}/8 · ${a.bullPower}%) — chờ đủ ≥${reqSc}/8 & ≥${reqPw}%`;
          elVerdict.className = `${vBoxBase} text-emerald-300 bg-emerald-500/10 border-emerald-500/30`;
          elPill.textContent = "ƯU THẾ MUA";
          elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300";
        }
      } else if (a.bearPower >= 62 && !a.vetoStructShort && !a.vetoCvdShort && !a.aboveAll3Vwap) {
        if (elgCode === "BLOCK" || hasDangerShort || h1OrH4CounterShort) {
          const blkWhy = h1OrH4CounterShort ? "Ngược 1H/4H TĂNG" : (hasDangerShort ? "Bẫy Đỏ" : "Lệch khung");
          elVerdict.textContent = `⛔ PHE BÁN (${a.shortScore}/8 · ${a.bearPower}%) ĐANG BỊ KHÓA (${blkWhy}) — ĐỨNG NGOÀI!`;
          elVerdict.className = `${vBoxBase} text-rose-100 bg-rose-500/25 border-rose-400/85 sp-warn-pulse-danger`;
          elPill.textContent = "⛔ KHÓA BÁN";
          elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-rose-500/30 text-rose-100 border border-rose-300/80 sp-beacon-danger";
        } else {
          elVerdict.textContent = `📉 Phe Bán nắm quyền (${a.shortScore}/8 · ${a.bearPower}%) — chờ đủ ≥${reqSc}/8 & ≥${reqPw}%`;
          elVerdict.className = `${vBoxBase} text-rose-300 bg-rose-500/10 border-rose-500/30`;
          elPill.textContent = "ƯU THẾ BÁN";
          elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300";
        }
      } else if (a.vetoStructLong || a.vetoCvdLong || (a.belowAll3Vwap && a.longScore >= a.shortScore)) {
        elVerdict.textContent = "⛔ KHIÊN VETO KHÓA LONG — Đang dưới 3 VWAP / CVD xả ròng!";
        elVerdict.className = `${vBoxBase} text-rose-100 bg-rose-500/25 border-rose-400/85 sp-warn-pulse-danger`;
        elPill.textContent = "⛔ CẤM DAO RƠI";
        elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-rose-500/30 text-rose-100 border border-rose-300/80 sp-beacon-danger";
      } else if (a.vetoStructShort || a.vetoCvdShort || (a.aboveAll3Vwap && a.shortScore > a.longScore)) {
        elVerdict.textContent = "⛔ KHIÊN VETO KHÓA SHORT — Đang trên 3 VWAP / CVD gom mạnh!";
        elVerdict.className = `${vBoxBase} text-rose-100 bg-rose-500/25 border-rose-400/85 sp-warn-pulse-danger`;
        elPill.textContent = "⛔ CẤM CẢN TÀU";
        elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-rose-500/30 text-rose-100 border border-rose-300/80 sp-beacon-danger";
      } else {
        elVerdict.textContent = "⚪ Hai phe đang cân bằng — đứng ngoài chờ";
        elVerdict.className = `${vBoxBase} text-gray-200 bg-white/[0.04] border-white/10`;
        elPill.textContent = "GIẰNG CO";
        elPill.className = "text-[11.5px] font-black px-2.5 py-0.5 rounded-full bg-white/10 text-gray-300";
      }

      // [V4.1.9 PRO]: Phanh thị giác phát sáng nhấp nháy trên nút MUA NGAY / BÁN NGAY khi đang WARN_FOMO / BLOCK / Bẫy Đỏ
      const btnQL = document.getElementById("spBtnQuickLong");
      const btnQS = document.getElementById("spBtnQuickShort");
      if (btnQL) {
        const longBlocked = elgCode === "BLOCK" || hasDangerLong || h1OrH4CounterLong || a.vetoStructLong || a.vetoCvdLong || a.belowAll3Vwap;
        const longWarn = !longBlocked && (isFomoLong || isWickOrH1NeutralWarn || isBom248Warn || a.h1Trend !== "BULL") && a.longScore >= a.shortScore;
        const longWarnTxt = isFomoLong ? "⚠️ MUA (XA VWAP)" : (isBom248Warn ? "⚠️ MUA (CHẶN OOS)" : (elgCode === "WARN_WICK" ? "⚠️ MUA (RÂU XẢ)" : (elgCode === "WARN_FVG_1H" ? "⚠️ MUA (FVG 1H)" : "⚠️ MUA (1H NGANG)")));
        btnQL.innerHTML = longBlocked ? "<span>⛔ MUA (KHÓA)</span>" : (longWarn ? `<span>${longWarnTxt}</span>` : "<span>🟢 MUA NGAY</span>");
        btnQL.className = longBlocked
          ? "px-2.5 py-1 rounded-lg bg-rose-950/80 hover:bg-rose-900 text-rose-100 border border-rose-400/80 text-[11px] font-black transition inline-flex items-center gap-1 active:scale-95 sp-beacon-danger"
          : (longWarn
              ? "px-2.5 py-1 rounded-lg bg-amber-500/90 hover:bg-amber-400 text-black border border-amber-200 text-[11px] font-black transition inline-flex items-center gap-1 active:scale-95 sp-beacon-amber"
              : "px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-[11px] font-black transition inline-flex items-center gap-1 shadow-sm shadow-emerald-500/30 active:scale-95");
      }
      if (btnQS) {
        const shortBlocked = elgCode === "BLOCK" || hasDangerShort || h1OrH4CounterShort || a.vetoStructShort || a.vetoCvdShort || a.aboveAll3Vwap;
        const shortWarn = !shortBlocked && (isFomoShort || isWickOrH1NeutralWarn || isBom248Warn || a.h1Trend !== "BEAR") && a.shortScore > a.longScore;
        const shortWarnTxt = isFomoShort ? "⚠️ BÁN (XA VWAP)" : (isBom248Warn ? "⚠️ BÁN (CHẶN OOS)" : (elgCode === "WARN_WICK" ? "⚠️ BÁN (RÂU ĐÁY)" : (elgCode === "WARN_FVG_1H" ? "⚠️ BÁN (FVG 1H)" : "⚠️ BÁN (1H NGANG)")));
        btnQS.innerHTML = shortBlocked ? "<span>⛔ BÁN (KHÓA)</span>" : (shortWarn ? `<span>${shortWarnTxt}</span>` : "<span>🔴 BÁN NGAY</span>");
        btnQS.className = shortBlocked
          ? "px-2.5 py-1 rounded-lg bg-rose-950/80 hover:bg-rose-900 text-rose-100 border border-rose-400/80 text-[11px] font-black transition inline-flex items-center gap-1 active:scale-95 sp-beacon-danger"
          : (shortWarn
              ? "px-2.5 py-1 rounded-lg bg-amber-500/90 hover:bg-amber-400 text-black border border-amber-200 text-[11px] font-black transition inline-flex items-center gap-1 active:scale-95 sp-beacon-amber"
              : "px-2.5 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-[11px] font-black transition inline-flex items-center gap-1 shadow-sm shadow-rose-500/30 active:scale-95");
      }
    }

    // Thanh tự nhận biết vị thế đang mở (nếu anh đã vào lệnh cặp này trên Binance/PC2) + Nhắc kỷ luật SL nhấp nháy khi âm
    const posBanner = document.getElementById("spActivePositionBanner");
    if (posBanner) {
      if (a.botPos) {
        const p = a.botPos;
        const isPosLong = String(p.side || "").toUpperCase() === "LONG";
        const upnl = Number(p.unrealized_pnl || 0);
        const ppct = Number(p.pnl_pct || 0);
        const inLossGlow = ppct < -0.2 ? " sp-warn-pulse-amber" : "";
        posBanner.className = `kenzo-card px-4 py-2.5 border-2 ${isPosLong ? "border-emerald-400/70 bg-emerald-500/12" : "border-rose-400/70 bg-rose-500/12"}${inLossGlow} flex flex-wrap items-center justify-between gap-2 text-[13px]`;
        const safePosSide = escapeHtml(String(p.side || ""));
        const safePosLev = escapeHtml(String(p.leverage || ""));
        const safePosTrail = escapeHtml(String(p.trailing_status || "Bot PC2 đang kéo Tam Tầng SL bảo vệ"));
        posBanner.innerHTML = `
          <div class="flex flex-wrap items-center gap-2">
            <span class="px-2.5 py-0.5 rounded font-black ${isPosLong ? "bg-emerald-500/25 text-emerald-200" : "bg-rose-500/25 text-rose-200"}">● VỊ THẾ ĐANG MỞ: ${safePosSide} ${safePosLev}x</span>
            <span class="text-white mono-font">Giá vào: <strong>${fmtPrice(p.entry_price)}</strong></span>
            <span class="mono-font font-black ${upnl >= 0 ? "text-emerald-300" : "text-rose-300"}">PnL: ${upnl >= 0 ? "+" : ""}${upnl.toFixed(4)} $ (${ppct >= 0 ? "+" : ""}${ppct.toFixed(2)}%)</span>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="px-2 py-0.5 rounded border border-amber-400/75 bg-amber-500/20 text-amber-100 font-black text-[11.5px]${ppct < 0 ? " sp-beacon-amber" : ""}">🚫 CẤM NỚI SL · CẤM NHỒI LỖ · CẤM SIẾT SL &lt;0.5×ATR</span>
            <span class="text-[12px] text-amber-300 font-bold">🛡️ ${safePosTrail}</span>
          </div>
        `;
      } else {
        posBanner.className = "hidden";
      }
    }

    // Cập nhật kết quả thật của Nhật ký kiểm chứng 6/6 cho cặp đang xem
    updateVerificationOutcomesForSymbol(a.symbol, a.price);

    // 4 Cột Dòng Tiền & Thang Tường 2 Phe Tách Biệt
    renderVisualMeters(a);
    renderOrderbookLadder(a);

    // [V3.0 PRO]: DẢI CẢNH BÁO BIẾN ĐỘNG & GÓC NHÌN BOT PC2 (ĐẶT NGAY DƯỚI CHUÔNG BÁO, PHÁT SÁNG & BÁO ÂM KHI CÓ BIẾN ĐỘNG MỚI!)
    const trapEl = document.getElementById("spRedTrapsBox");
    if (trapEl) {
      const blocks = [];
      const hasDanger = a.redTraps.some(t => t.severity === "danger");
      const hasAnyWarn = a.redTraps.length > 0;
      const flipFresh = state.compassFlipNotice && (Date.now() - state.compassFlipNotice.ts <= 90000);

      if (a.botRadar || a.botPos) {
        const b = a.botRadar;
        const p = a.botPos;
        const botWarn = b && /chặn|veto|cấm|ngược|thiếu/i.test(String(b.bottleneck_reason || b.radar_status || ""));
        blocks.push(`
          <div class="px-3.5 py-2 rounded-xl bg-cyan-500/[0.08] border ${botWarn ? "border-amber-400/55" : "border-cyan-400/40"} text-[12px] sm:text-[12.5px] flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span class="font-black text-cyan-300">🤖 BOT PC2 (${escapeHtml(a.displaySymbol)}):</span>
            ${p ? `<span class="text-emerald-300 font-bold">Đang mở ${escapeHtml(p.side)} ${escapeHtml(p.leverage)}x @ ${fmtPrice(p.entry_price)} (${escapeHtml(p.trailing_status || "Bảo vệ vốn")})</span> · ` : ""}
            ${b ? `<span class="text-gray-100">Hướng <strong class="${String(b.side).toUpperCase() === "LONG" ? "text-emerald-400" : "text-rose-400"}">${escapeHtml(b.side)}</strong> (${Number(b.confidence_pct || 0).toFixed(1)}%) — <span class="text-amber-300 font-semibold">${escapeHtml(b.bottleneck_reason || b.radar_status || "")}</span></span>` : ""}
          </div>
        `);
      }

      if (flipFresh && !a.isTradfiAsset) {
        const fn = state.compassFlipNotice;
        blocks.push(`
          <div class="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/70 text-[12px] sm:text-[12.5px] font-black text-amber-200 sp-warn-pulse-amber flex flex-wrap items-center justify-between gap-2">
            <span>🔄 ĐỔI PHA 2 GIỜ (PC2): La Bàn vừa xoay từ ${escapeHtml(fn.from)} → <strong>${escapeHtml(fn.to)}</strong> (MUA ${escapeHtml(fn.long_wr)}% vs BÁN ${escapeHtml(fn.short_wr)}% · Chênh ${fn.gap_pct >= 0 ? "+" : ""}${escapeHtml(fn.gap_pct)}%)!</span>
          </div>
        `);
      }

      if (hasAnyWarn) {
        const pulseCls = hasDanger ? "bg-rose-500/[0.20] border-rose-400/90 sp-warn-pulse-danger" : "bg-amber-500/[0.16] border-amber-400/80 sp-warn-pulse-amber";
        const hdrCls = hasDanger ? "text-rose-100 bg-rose-500/35 border-rose-300/80 sp-beacon-danger" : "text-amber-100 bg-amber-500/30 border-amber-300/80 sp-beacon-amber";
        blocks.push(`
          <div class="px-3.5 py-2.5 rounded-xl border-2 ${pulseCls} flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] sm:text-[12.5px]">
            <span class="px-2 py-0.5 rounded-md border font-black ${hdrCls}">${hasDanger ? "🚨 CẢNH BÁO NGUY HIỂM" : "⚠️ CẢNH BÁO BIẾN ĐỘNG"} (${a.redTraps.length})</span>
            ${a.redTraps.map(t => `<span class="text-white"><strong class="${t.severity === "danger" ? "text-rose-200 underline decoration-rose-400/80" : "text-amber-200"}">${t.icon} ${t.title}:</strong> ${t.desc}</span>`).join("")}
          </div>
        `);
      } else {
        const cleanContext = a.isTradfiAsset
          ? "Sạch bẫy TradFi (không râu 2 đầu, ngoài giờ biến động Gap mở phiên Mỹ, Spread an toàn)."
          : `Sạch bẫy nguy hiểm (BTC 3p:${a.btc3m >= 0 ? "+" : ""}${a.btc3m.toFixed(2)}% · 5p:${a.btc5m >= 0 ? "+" : ""}${a.btc5m.toFixed(2)}% êm, ${a.h1Label}, không râu 2 đầu, Spread an toàn).`;
        blocks.push(`
          <div class="px-3.5 py-2 rounded-xl bg-emerald-500/[0.06] border border-emerald-500/25 text-[12px] text-emerald-300 font-semibold">
            ✅ ${cleanContext}
          </div>
        `);
      }

      // Phát âm thanh cảnh báo nhẹ 1 lần khi xuất hiện cảnh báo nguy hiểm MỚI trong lúc đang xem chart!
      const warnSig = hasDanger
        ? `${a.symbol}|${a.redTraps.filter(t => t.severity === "danger").map(t => t.title).join(",")}`
        : "";
      if (warnSig && warnSig !== state.lastWarnSig && (Date.now() - state.lastWarnSoundTs) >= 25000) {
        state.lastWarnSig = warnSig;
        state.lastWarnSoundTs = Date.now();
        playWarningAlertSound();
      } else if (!warnSig) {
        state.lastWarnSig = "";
      }

      setHtmlIfChanged("spRedTrapsBox", `<div class="space-y-1.5">${blocks.join("")}</div>`);
    }

    // 2 Cột Song Song Mốc Vàng Gọn Sắc Nét (LONG | SHORT) — đồng bộ 100% Cổng Mở Khóa OOS
    setHtmlIfChanged(
      "spDualSidesContainer",
      renderCompactSideCard("LONG", a.longScore, a.longChecks, a.longPlan, a.profile, a.symbol, a) +
      renderCompactSideCard("SHORT", a.shortScore, a.shortChecks, a.shortPlan, a.profile, a.symbol, a)
    );

    initChartsIfNeeded();
    applyChartData(a, forceChartFull, preserveViewport);
  }

  // ====== 11. NẠP CẶP MỚI (AN TOÀN TUYỆT ĐỐI CHỐNG RACE CONDITION KHI BẤM ĐỔI MÃ NHANH) ======
  async function loadSymbol(rawSymbol) {
    const clean = normalizePair(rawSymbol);
    state.loadSeq += 1;
    const mySeq = state.loadSeq;
    if (state.abortCtrl) {
      try { state.abortCtrl.abort(); } catch (_) {}
    }
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    state.abortCtrl = ctrl;
    const sig = ctrl ? ctrl.signal : undefined;

    state.symbol = clean;
    state.isLoadingSymbol = true;
    updateQuickOrderPreview();
    state.loadedSymbol = "";
    state.klines1m = [];
    state.klines5m = [];
    state.klines15m = [];
    state.klines1h = [];
    state.klines4h = [];
    state.unsupportedSymbol = false;
    state.trades60s = [];
    state.cvdSeries1m = new Map();
    state.cvdSeries1mSymbol = clean;
    state.orderbook = { bids: [], asks: [], bestBid: 0, bestAsk: 0, prevTopBidWall: null, prevTopAskWall: null, wallEvent: "", wallEventTs: 0 };
    state.optionsLevels = null;
    state.markPrice = 0;
    state._lastFastPrice = 0;
    state.lastAggTradeTs = 0;
    state.lastFastTickTs = 0;
    state._pendingFastTick = null;
    state._closedCvdBase = { key: "", sum: 0 };
    state.chartDataVersion = "";
    state.lastChartBarTime = 0;
    state.lastPriceLineKey = "";
    state.lastVpLineKey = "";
    state.lastVwap3tfLineKey = "";
    state.lastDailyLineKey = "";
    state.lastOteFvgLineKey = "";
    state.lastAlertLineKey = "";
    state.dailyLevels = { pdh: 0, pdl: 0, dayOpen: 0 };
    state.oiChange15mPct = 0;
    state.oiChange1hPct = 0;
    state.oiPrice15mPct = 0;
    state.oiPrice1hPct = 0;
    state.streamStatus = `⏳ Đang tải ${formatDisplayPair(clean)}...`;

    const inputEl = document.getElementById("spSymbolInput");
    if (inputEl && document.activeElement !== inputEl) inputEl.value = clean;
    ackAlertForPair(clean);
    closeMainWs();

    try {
      const [k1, k5, k15, k1h, k4h, k1d] = await Promise.all([
        fetchKlines(clean, "1m", 150, sig),
        fetchKlines(clean, "5m", 120, sig),
        fetchKlines(clean, "15m", 120, sig),
        fetchKlines(clean, "1h", 220, sig),
        fetchKlines(clean, "4h", 220, sig).catch(() => []),
        fetchKlines(clean, "1d", 3, sig).catch(() => [])
      ]);
      if (mySeq !== state.loadSeq) return;
      if (!Array.isArray(k1) || !k1.length || !Array.isArray(k15) || !k15.length) {
        state.isLoadingSymbol = false;
        state.unsupportedSymbol = true;
        state.streamStatus = `⚠️ ${formatDisplayPair(clean)} hiện chưa có dữ liệu nến trên Binance`;
        renderUI(false);
        return;
      }
      state.klines1m = k1;
      state.klines5m = k5;
      state.klines15m = k15;
      state.klines1h = k1h;
      state.klines4h = Array.isArray(k4h) ? k4h : [];
      if (Array.isArray(k1d) && k1d.length >= 2) {
        const prevDay = k1d[k1d.length - 2];
        const todayBar = k1d[k1d.length - 1];
        state.dailyLevels = {
          pdh: Number(prevDay.high || 0),
          pdl: Number(prevDay.low || 0),
          dayOpen: Number(todayBar.open || 0)
        };
      } else if (Array.isArray(k1d) && k1d.length === 1) {
        state.dailyLevels = { pdh: 0, pdl: 0, dayOpen: Number(k1d[0].open || 0) };
      }
      state.lastK1hRefreshTs = Date.now();
      if (k1.length) state.markPrice = k1[k1.length - 1].close;
      state.lastKlineMsgTs = Date.now();

      await Promise.all([
        fetchRecentAggTrades(clean, mySeq, sig),
        fetchOrderbookSnapshot(clean, mySeq, sig),
        fetchOpenInterestAndFunding(clean, mySeq, sig),
        fetchDeribitOptions(clean, mySeq, sig)
      ]);
      if (!state.activeTab || mySeq !== state.loadSeq) return;
      state.loadedSymbol = clean;
      state.isLoadingSymbol = false;
      connectMainWs(clean, mySeq);
    } catch (err) {
      if (mySeq !== state.loadSeq || (err && err.name === "AbortError")) return;
      state.isLoadingSymbol = false;
      // [BOM #267J P1-4 FIX]: Nếu lỗi do cầu dao 418/429 (FAPI_BACKOFF_ACTIVE), TUYỆT ĐỐI KHÔNG gắn unsupportedSymbol=true!
      // Tự hẹn tải lại sau khi hết đếm ngược backoff để không khóa chết mã hợp lệ (BTCUSDT/ETHUSDT...).
      const _errMsg = String((err && err.message) || "");
      const _backoffLeftMs = Math.max(0, getSharedFapiBackoffUntil() - Date.now());
      if (_errMsg === "FAPI_BACKOFF_ACTIVE" || /HTTP (418|429)/.test(_errMsg) || _backoffLeftMs > 0) {
        const _waitSec = Math.max(1, Math.ceil(_backoffLeftMs / 1000));
        state.unsupportedSymbol = false;
        state.streamStatus = `⏸️ Tạm giãn tải ${formatDisplayPair(clean)} (${_waitSec}s bảo vệ IP 418/429) — tự mở lại...`;
        if (state.loadRetryTimer) clearTimeout(state.loadRetryTimer);
        state.loadRetryTimer = setTimeout(() => {
          state.loadRetryTimer = null;
          if (state.activeTab && mySeq === state.loadSeq && state.symbol === clean) {
            loadSymbol(clean);
          }
        }, Math.min(125000, Math.max(3000, _backoffLeftMs + 500)));
        renderUI(false);
        return;
      }
      state.unsupportedSymbol = true;
      state.streamStatus = `⚠️ Không có luồng Binance cho ${formatDisplayPair(clean)}`;
      renderUI(false);
      return;
    }
    try {
      renderUI(true);
      renderVerificationLog();
      renderManualJournal();
    } catch (uiErr) {
      console.error("[SignalPro] renderUI error:", uiErr);
    }
  }

  function getEffectiveQuickOrderParams(assetKey, rawSym, slPctHint, isAutoMode = false) {
    const ac = assetKey || classifyAsset(rawSym || state.symbol);
    const prof = ASSET_PROFILES[ac] || ASSET_PROFILES.ALTCOIN;
    const pc2Cap = Math.max(1, Math.min(5, Number(state.pc2MaxLeverage || 5)));
    const hardCap = isAutoMode
      ? (ac === "TRADFI_ETF_3X" ? 2 : (ac === "TRADFI_1X" ? 4 : Math.min(prof.autoMaxLev || 5, pc2Cap)))
      : (ac === "TRADFI_ETF_3X" ? 2 : (ac === "TRADFI_1X" ? 4 : 20));
    const rawLev = Math.max(1, Math.min(20, Number(state.quickLeverage || 5)));
    const effLev = isAutoMode ? hardCap : Math.max(1, Math.min(rawLev, hardCap));
    const effMarginPct = Math.max(1, Math.min(25, Number(state.quickMarginPct || 3)));
    const eq = Number(state.accountEquity || 0);
    const estMargin = eq > 0 ? eq * (effMarginPct / 100) : 0;
    const estNotional = estMargin * effLev;
    const baseSym = extractBase(rawSym || state.symbol);
    const minNotional = baseSym === "BTC" ? 100 : (baseSym === "ETH" ? 20 : 6.5);
    const useSlPct = Number(slPctHint || prof.slPct || 2.0);
    const estRiskUsd = estNotional * (useSlPct / 100);
    const estRiskNavPct = eq > 0 ? (estRiskUsd / eq) * 100 : 0;
    const estRiskMarginPct = useSlPct * effLev;
    const cappedBy = effLev < rawLev ? (ac === "TRADFI_ETF_3X" ? "ETF 2x" : (ac === "TRADFI_1X" ? "TradFi 4x" : `Trần PC2 ${pc2Cap}x`)) : "";
    return {
      assetKey: ac, prof, rawLev, effLev, hardCap, cappedBy, effMarginPct,
      eq, estMargin, estNotional, minNotional,
      belowMinNotional: eq > 0 && estNotional < minNotional,
      estRiskUsd, estRiskNavPct, estRiskMarginPct
    };
  }

  function persistBellHistoryByUid() {
    try {
      const uidKey = `tm_sp_bell_hist_v1_${state.userUid || "anon"}`;
      const obj = {};
      const now = Date.now();
      for (const [k, arr] of state.bellHistoryByPair.entries()) {
        const fresh = (arr || []).filter(x => (now - x.ts) <= 3600000);
        if (fresh.length) obj[k] = fresh.slice(-20);
      }
      localStorage.setItem(uidKey, JSON.stringify(obj));
    } catch (_) {}
  }

  function loadBellHistoryByUid(uid) {
    try {
      const uidKey = `tm_sp_bell_hist_v1_${uid || "anon"}`;
      const raw = JSON.parse(localStorage.getItem(uidKey) || "{}");
      state.bellHistoryByPair = new Map();
      const now = Date.now();
      if (raw && typeof raw === "object") {
        for (const [k, arr] of Object.entries(raw)) {
          if (Array.isArray(arr)) {
            const fresh = arr.filter(x => x && (now - Number(x.ts || 0)) <= 3600000);
            if (fresh.length) state.bellHistoryByPair.set(k, fresh);
          }
        }
      }
    } catch (_) {}
  }

  function buildDecisionSnapshot(a, rawPair, actionSide, metaFallback, userNote = "") {
    const clean = normalizePair(rawPair || (a && a.symbol) || state.symbol);
    const now = Date.now();
    const bHist = (state.bellHistoryByPair.get(clean) || []).filter(x => (now - x.ts) <= 3600000);
    const lastB = bHist.length ? bHist[bHist.length - 1] : null;
    const w2 = (state.pc2Audit && state.pc2Audit.windows) ? state.pc2Audit.windows["2h"] : null;
    return {
      symbol: clean,
      action_side: actionSide || "",
      user_note: String(userNote || "").slice(0, 180),
      bell_context: lastB ? {
        last_side: lastB.side,
        last_score: lastB.score,
        last_power: lastB.powerPct,
        last_time_str: lastB.timeStr,
        age_sec: Math.round(Math.max(0, (now - lastB.ts) / 1000)),
        count_15m: bHist.filter(x => (now - x.ts) <= 900000).length,
        count_60m: bHist.length
      } : {},
      bell_event: lastB ? { side: lastB.side, score: lastB.score, powerPct: lastB.powerPct, price: lastB.price, time_str: lastB.timeStr, ts: lastB.ts / 1000 } : null,
      compass_2h: w2 ? {
        dominant_side: w2.dominant_side || "NEUTRAL",
        gap_pct: Number(w2.gap_pct || 0),
        long_wr: Number(w2.long_wr || 0),
        long_n: Number(w2.long_n || 0),
        short_wr: Number(w2.short_wr || 0),
        short_n: Number(w2.short_n || 0),
        total: Number(w2.total || 0),
        decided: Number(w2.decided || 0)
      } : {},
      two_sides_score: a ? {
        long_score: a.longScore, long_power: a.bullPower,
        short_score: a.shortScore, short_power: a.bearPower,
        long_passed: (a.longChecks || []).filter(c => c.pass).map(c => c.title),
        short_passed: (a.shortChecks || []).filter(c => c.pass).map(c => c.title)
      } : (metaFallback ? {
        long_score: actionSide === "LONG" ? (metaFallback.score || 0) : 0,
        long_power: actionSide === "LONG" ? (metaFallback.powerPct || 0) : 0,
        short_score: actionSide === "SHORT" ? (metaFallback.score || 0) : 0,
        short_power: actionSide === "SHORT" ? (metaFallback.powerPct || 0) : 0
      } : {}),
      red_traps: a ? (a.redTraps || []).map(t => ({ severity: t.severity, side: t.side || "BOTH", title: t.title, desc: t.desc })) : [],
      market_snapshot: a ? {
        price: a.price, atr15: a.atr15, sl_atr_ratio: a.slAtrRatio, rvol15: a.rvol15,
        rs_btc_45m: a.rsBtc?.rs3, vwap_z: a.vwapZ, cvd_r6: a.flow?.cvdR6,
        taker_buy_pct: a.takerBuyPct, funding_pct: a.fundingPct,
        oi_quadrant: a.oiQuadrant?.code || "", h1_trend: a.h1Trend || "",
        vwap_3tf: a.vwap3tf ? {
          pat: a.vwap3tf.pat,
          vwap1m: a.vwap3tf.vwap1m, dist1m_pct: Number(a.vwap3tf.dist1mPct.toFixed(3)),
          vwap5m: a.vwap3tf.vwap5m, dist5m_pct: Number(a.vwap3tf.dist5mPct.toFixed(3)),
          vwap15m: a.vwap3tf.vwap15m, dist15m_pct: Number(a.vwap3tf.dist15mPct.toFixed(3)),
          poc24h: a.vwap3tf.poc24h, dist_poc_pct: Number(a.vwap3tf.distPocPct.toFixed(3)),
          entry_light: a.vwap3tf.entryLight?.code || "",
          entry_label: a.vwap3tf.entryLight?.label || ""
        } : {},
        bom248_size_mult: Number(((actionSide === "SHORT" ? a.bom248Short : a.bom248Long)?.sizeMult) || a.bom248?.sizeMult || 1.0),
        whale_flow_aligned: Boolean(((actionSide === "SHORT" ? a.bom248Short : a.bom248Long)?.whaleFlowAligned) || a.bom248?.whaleFlowAligned),
        qual_closed_8: Number(((actionSide === "SHORT" ? a.bom248Short : a.bom248Long)?.qualClosed8) || a.bom248?.qualClosed8 || 0),
        eng_lq_ok: Boolean(((actionSide === "SHORT" ? a.bom248Short : a.bom248Long)?.engLqOk) || a.bom248?.engLqOk),
        ema200_1h_ok: ((actionSide === "SHORT" ? a.bom248Short : a.bom248Long)?.ema200_1hOk ?? a.bom248?.ema200_1hOk ?? true)
      } : {},
      bom248_size_mult: a ? Number(((actionSide === "SHORT" ? a.bom248Short : a.bom248Long)?.sizeMult) || a.bom248?.sizeMult || 1.0) : 1.0,
      whale_flow_aligned: a ? Boolean(((actionSide === "SHORT" ? a.bom248Short : a.bom248Long)?.whaleFlowAligned) || a.bom248?.whaleFlowAligned) : false,
      pc2_bot_verdict: (a && a.botRadar) ? {
        direction: a.botRadar.side || a.botRadar.direction || "",
        confidence: Number(a.botRadar.confidence_pct ?? a.botRadar.confidence ?? 0),
        reason: a.botRadar.bottleneck_reason || a.botRadar.reason || ""
      } : {}
    };
  }

  function updateQuickOrderPreview() {
    const prevEl = document.getElementById("spQuickOrderPreview");
    if (!prevEl) return;
    const liveSlHint = (state.lastAnalysis && state.lastAnalysis.symbol === state.symbol) ? Number(state.lastAnalysis.effSlPct || 0) : 0;
    const qp = getEffectiveQuickOrderParams(classifyAsset(state.symbol), state.symbol, liveSlHint, false);
    const capBadge = qp.cappedBy ? ` [${qp.cappedBy}]` : "";
    if (qp.eq > 0) {
      const warnMark = qp.belowMinNotional ? " ⚠️" : "";
      prevEl.textContent = `~${qp.estMargin.toFixed(1)}$ × ${qp.effLev}x = ${qp.estNotional.toFixed(0)}$${capBadge}${warnMark}`;
      prevEl.title = qp.belowMinNotional
        ? `⚠️ Tổng lệnh ~${qp.estNotional.toFixed(1)}$ nhỏ hơn Min Notional sàn (${qp.minNotional}$)!`
        : `Phân lớp ${qp.prof.shortBadge} · Ký quỹ ${qp.effMarginPct}% (~${qp.estMargin.toFixed(2)}$) × ${qp.effLev}x · Rủi ro SL ~${qp.estRiskNavPct.toFixed(2)}% NAV`;
    } else {
      prevEl.textContent = `${qp.effMarginPct}% × ${qp.effLev}x${capBadge}`;
    }
  }

  function renderManualJournal() {
    const mj = state.manualJournal;
    const badgeDisc = document.getElementById("spDisciplineScoreBadge");
    const badgeGmail = document.getElementById("spJournalGmailBadge");
    const kpiGrid = document.getElementById("spJournalKpiGrid");
    const faultsBanner = document.getElementById("spJournalFaultsBanner");
    const tbody = document.getElementById("spManualJournalBody");
    if (!kpiGrid || !tbody) return;
    if (badgeGmail && state.userEmail) {
      badgeGmail.textContent = `👤 ${state.userEmail}`;
    }
    if (!mj || typeof mj !== "object") {
      // [BOM #267S P1-3 FIX]: Reset sạch KPI, faultsBanner & badges khi đổi sang Gmail chưa có dữ liệu Hộp Đen!
      kpiGrid.innerHTML = "";
      if (faultsBanner) faultsBanner.innerHTML = "";
      if (badgeDisc) {
        badgeDisc.className = "text-[11px] px-2.5 py-0.5 rounded-full border font-black mono-font bg-white/10 text-gray-300 border-white/15";
        badgeDisc.textContent = "Điểm Kỷ Luật: --";
      }
      const topBadgeEmpty = document.getElementById("spTopJournalBadge");
      if (topBadgeEmpty) topBadgeEmpty.textContent = "--";
      tbody.innerHTML = `<tr><td colspan="7" class="text-center py-5 text-gray-500 text-xs">Chưa nhận dữ liệu Hộp Đen từ PC2 (chờ 10 giây hoặc restart PC2 nạp BOM #210)...</td></tr>`;
      return;
    }
    const disc = Number(mj.discipline_score ?? 100);
    const grade = mj.discipline_grade || "S";
    const slDisc = Number(mj.sl_discipline_pct ?? 100);
    if (badgeDisc) {
      const cls = disc >= 85 ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/40" : (disc >= 70 ? "bg-amber-500/20 text-amber-200 border-amber-400/40" : "bg-rose-500/20 text-rose-200 border-rose-400/40");
      badgeDisc.className = `text-[11px] px-2.5 py-0.5 rounded-full border font-black mono-font ${cls}`;
      badgeDisc.textContent = `Điểm Kỷ Luật: ${disc}/100 (Hạng ${grade}) · Giữ SL: ${slDisc.toFixed(0)}%`;
    }
    const topBadge = document.getElementById("spTopJournalBadge");
    if (topBadge) {
      const stTop = mj.stats || {};
      topBadge.textContent = `${disc}/100 · WR ${stTop.win_rate_pct ?? 0}%`;
    }
    const st = mj.stats || {};
    const cb = mj.context_breakdown || {};
    const fmtUsd = (v) => `${Number(v || 0) >= 0 ? "+" : ""}${Number(v || 0).toFixed(2)}$`;
    const kpis = [
      { t: "TỔNG LỆNH · WIN RATE", v: `${st.win_rate_pct ?? 0}%`, sub: `${st.wins ?? 0}W / ${st.losses ?? 0}L / ${st.breakeven ?? 0}BE (${st.total_positions ?? 0})`, c: (st.win_rate_pct || 0) >= 55 ? "text-emerald-300" : "text-amber-300" },
      { t: "TỔNG NET PNL TAY", v: fmtUsd(st.total_net_pnl), sub: `TB/lệnh: ${fmtUsd(st.avg_pnl_usd)}`, c: (st.total_net_pnl || 0) >= 0 ? "text-emerald-300" : "text-rose-300" },
      { t: "LÃI TB / LỖ TB", v: `+${Number(st.avg_win_usd || 0).toFixed(2)}$ / ${Number(st.avg_loss_usd || 0).toFixed(2)}$`, sub: `Payoff: ${Number(st.payoff_ratio || 0).toFixed(2)}x`, c: (st.payoff_ratio || 0) >= 1.0 ? "text-emerald-300" : "text-rose-300" },
      { t: "LỖ LỚN NHẤT / LÃI MAX", v: `${Number(st.worst_loss_usd || 0).toFixed(2)}$`, sub: `Đỉnh 1 lệnh: +${Number(st.best_win_usd || 0).toFixed(2)}$`, c: "text-rose-300" },
      { t: "PROFIT FACTOR (PF)", v: `${Number(st.profit_factor || 0).toFixed(2)}`, sub: (st.profit_factor || 0) >= 1.3 ? "Đạt chuẩn có lãi" : "Cần siết lỗ lớn", c: (st.profit_factor || 0) >= 1.2 ? "text-emerald-300" : "text-amber-300" },
      { t: "MAX DRAWDOWN", v: `-${Number(st.max_drawdown_usd || 0).toFixed(2)}$`, sub: `-${Number(st.max_drawdown_pct || 0).toFixed(2)}% vốn`, c: "text-rose-300" },
      { t: "THUẬN vs NGƯỢC LA BÀN 2H", v: `${cb.compass_aligned?.wr ?? 0}% vs ${cb.compass_counter?.wr ?? 0}%`, sub: `Thuận(${cb.compass_aligned?.n ?? 0}): ${fmtUsd(cb.compass_aligned?.net_pnl)} · Ngược(${cb.compass_counter?.n ?? 0}): ${fmtUsd(cb.compass_counter?.net_pnl)}`, c: "text-cyan-300" },
      { t: "THEO CHUÔNG vs VÀO CHAY", v: `${cb.bell_followed?.wr ?? 0}% vs ${cb.bell_none?.wr ?? 0}%`, sub: `Chuông(${cb.bell_followed?.n ?? 0}): ${fmtUsd(cb.bell_followed?.net_pnl)} · Chay(${cb.bell_none?.n ?? 0}): ${fmtUsd(cb.bell_none?.net_pnl)}`, c: "text-amber-300" }
    ];
    kpiGrid.innerHTML = kpis.map(k => `
      <div class="p-2.5 rounded-xl bg-black/45 border border-white/10">
        <div class="text-[9px] font-bold text-gray-400 uppercase">${k.t}</div>
        <div class="text-sm font-black mono-font mt-0.5 ${k.c}">${k.v}</div>
        <div class="text-[10px] text-gray-400 mt-0.5 truncate" title="${k.sub}">${k.sub}</div>
      </div>
    `).join("");

    if (faultsBanner) {
      const tf = mj.top_faults || [];
      if (tf.length) {
        faultsBanner.innerHTML = `<div class="flex flex-wrap items-center gap-2"><span class="font-black text-rose-300">🔍 TOP LỖI KỶ LUẬT CẦN SỬA:</span>` +
          tf.map(f => `<span class="px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-400/35 text-rose-200 font-bold">${escapeHtml(f.label)} (${Number(f.count || 0)} lần · ${fmtUsd(f.net_pnl)})</span>`).join("") +
          `</div>`;
      } else {
        faultsBanner.innerHTML = `<span class="text-emerald-300 font-bold">✅ Chưa ghi nhận vi phạm kỷ luật mới trong Hộp Đen — hệ thống sẽ tự theo dõi mỗi lệnh anh mở (nới SL gồng lỗ sẽ bị trừ -15đ, kéo khóa lãi/hòa vốn = 0 phạt).</span>`;
      }
    }

    const rawList = mj.recent_entries || [];
    const fMode = state.journalFilter || "ALL";
    const filtered = rawList.filter(e => {
      if (fMode === "FAULTS") return (e.trader_faults || []).length > 0;
      if (fMode === "CLEAN") return (e.trader_faults || []).length === 0;
      if (fMode === "SL_MOVED") return Number(e.sl_widened_count || 0) > 0 || Number(e.sl_profit_lock_count || 0) > 0;
      return true;
    });

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center py-5 text-gray-400 text-xs">Chưa có bản ghi chi tiết mới (các lệnh cũ trước BOM #210 đã được cộng vào 8 thẻ thống kê WR / PF / MaxDD ở trên; từ lệnh tay kế tiếp Hộp Đen sẽ ghi đủ Chuông + 8 Trụ + La Bàn 2h + Kéo SL!).</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map(e => {
      const ctx = e.entry_context || {};
      const two = ctx.two_sides_score || {};
      const c2h = ctx.compass_2h || {};
      const bell = ctx.bell_context || {};
      const isLong = e.direction === "LONG";
      const pnl = Number(e.net_pnl_usd || 0);
      const pnlCls = e.status === "open" ? "text-amber-300" : (pnl > 0.005 ? "text-emerald-300" : (pnl < -0.005 ? "text-rose-300" : "text-gray-300"));
      const discCls = e.discipline_score >= 85 ? "text-emerald-300 bg-emerald-500/15 border-emerald-400/35" : (e.discipline_score >= 70 ? "text-amber-300 bg-amber-500/15 border-amber-400/35" : "text-rose-300 bg-rose-500/15 border-rose-400/35");
      const bellTxt = bell.last_side ? `🔔 ${escapeHtml(bell.last_side)} ${Number(bell.last_score || 0)}/8 (${Number(bell.count_60m || 1)} lần/1h)` : "⚪ Không chuông";
      const twoTxt = (two.long_score || two.short_score) ? `🟢${Number(two.long_score || 0)}/8(${Number(two.long_power || 0)}%) · 🔴${Number(two.short_score || 0)}/8(${Number(two.short_power || 0)}%)` : "—";
      const c2hTxt = c2h.dominant_side ? `🧭 ${escapeHtml(c2h.dominant_side)} (${escapeHtml(ctx.compass_alignment || "")})` : "🧭 —";
      const tfHtml = (e.trader_faults || []).map(f => `<div class="text-rose-300">👤 <strong>-${Number(f.penalty || 0)}đ:</strong> ${escapeHtml(f.label)}</div>`).join("") || `<div class="text-emerald-300">👤 Sạch lỗi kỷ luật ✓</div>`;
      const toolHtml = (e.tool_faults || []).map(f => `<div class="text-cyan-300">🛠️ <strong>Tool:</strong> ${escapeHtml(f.label)}</div>`).join("");
      const tlHtml = (e.timeline || []).slice(-4).map(t => `<div class="text-[10px] text-gray-400">[${escapeHtml(t.time_str)}] ${escapeHtml(t.label)}</div>`).join("");
      return `
        <tr class="border-b border-white/5 align-top">
          <td class="mono-font whitespace-nowrap">
            <div class="text-white font-bold">${escapeHtml(e.opened_str || "")}</div>
            <div class="text-[10px] text-cyan-300">${escapeHtml(e.entry_source || "")}</div>
          </td>
          <td class="whitespace-nowrap">
            <div class="font-black text-white">${escapeHtml(e.symbol)} <span class="${isLong ? "text-emerald-300" : "text-rose-300"}">${escapeHtml(e.direction)}</span></div>
            <div class="text-[10px] text-gray-400">${escapeHtml(e.asset_class)} · ${Number(e.margin_usd || 0).toFixed(1)}$ × ${escapeHtml(e.leverage)}x</div>
          </td>
          <td class="text-[11px] space-y-0.5">
            <div>${bellTxt}</div>
            <div class="mono-font text-[10px] text-gray-300">${twoTxt}</div>
            <div class="text-[10px] text-amber-200">${c2hTxt}</div>
          </td>
          <td class="mono-font text-[10px] whitespace-nowrap">
            <div class="text-rose-300">SL -${(Number(e.init_sl_pct || 0) * 100).toFixed(2)}%</div>
            <div class="text-emerald-300">TP +${(Number(e.init_tp_pct || 0) * 100).toFixed(2)}%</div>
            <div class="text-gray-400">Rủi ro: ${Number(e.risk_nav_pct || 0).toFixed(2)}% NAV</div>
          </td>
          <td class="mono-font whitespace-nowrap">
            <div class="font-black ${pnlCls}">${e.status === "open" ? "⏳ ĐANG MỞ" : fmtUsd(pnl)}</div>
            <div class="text-[10px] text-gray-400">MFE +${(Number(e.mfe_pct || 0) * 100).toFixed(2)}% · ${Number(e.hold_minutes || 0).toFixed(1)}p</div>
          </td>
          <td class="text-center">
            <span class="px-2 py-1 rounded-lg border font-black mono-font text-xs ${discCls}">${e.discipline_score}/100</span>
          </td>
          <td class="text-[11px] space-y-0.5 max-w-[360px]">
            ${tfHtml}${toolHtml}
            <div class="pt-1 border-t border-white/5 space-y-0.5">${tlHtml}</div>
          </td>
        </tr>
      `;
    }).join("");
  }

  function startBackgroundLoops() {
    ensureBtcLeaderStream();
    if (!state.uiTimer) {
      state.uiTimer = setInterval(() => {
        // [BOM #267Z P1-4 FIX]: Dừng cả uiTimer & resyncStaleCandles khi tab Chrome bị ẩn nền!
        if (state.activeTab && !(typeof document !== "undefined" && document.hidden)) {
          renderUI(false);
          resyncStaleCandlesIfNeeded(false);
        }
      }, 1000);
    }
    if (!state.pollTimer) {
      state.pollTimer = setInterval(() => {
        if (state.activeTab && !state.unsupportedSymbol && !(typeof document !== "undefined" && document.hidden)) {
          fetchOpenInterestAndFunding(state.symbol);
        }
      }, 20000);
    }
    if (!state.watchPollTimer) {
      // [V4.1.3 PRO + BOM #267Y P1-4 FIX]: Quét xoay vòng 1 mã / 3 giây & tạm dừng khi tab Chrome ẩn (bảo vệ shared-IP quota Binance)!
      state.watchPollTimer = setInterval(() => {
        if (state.activeTab && !(typeof document !== "undefined" && document.hidden)) scanWatchlistOnce();
      }, 3000);
    }
  }

  function bindControlsOnce() {
    if (state.initialized) return;
    state.initialized = true;
    loadPersistedUserPrefs();
    renderVerificationLog();
    renderManualJournal();
    const btnJumpJ = document.getElementById("spBtnJumpJournal");
    if (btnJumpJ) {
      btnJumpJ.addEventListener("click", () => {
        const card = document.getElementById("spManualJournalCard");
        if (card) {
          card.scrollIntoView({ behavior: "smooth", block: "start" });
          card.classList.add("ring-2", "ring-emerald-400");
          setTimeout(() => card.classList.remove("ring-2", "ring-emerald-400"), 1800);
        }
      });
    }

    // TỰ ĐỘNG HỒI PHỤC NẾN & LUỒNG NGAY KHI ANH CHUYỂN TỪ TAB BINANCE QUAY LẠI TAB WEB!
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && state.activeTab) {
        resyncStaleCandlesIfNeeded(true);
        if (!state.unsupportedSymbol && state.symbol) fetchOpenInterestAndFunding(state.symbol);
      }
    });
    window.addEventListener("focus", () => {
      if (state.activeTab) resyncStaleCandlesIfNeeded(true);
    });

    const btnSearch = document.getElementById("spBtnAnalyze");
    const inputEl = document.getElementById("spSymbolInput");
    const btnPin = document.getElementById("spBtnPinWatch");
    const btnSound = document.getElementById("spBtnSoundToggle");
    const btnTestBell = document.getElementById("spBtnTestBell");
    const btnTestFill = document.getElementById("spBtnTestFill");
    const selMinScore = document.getElementById("spMinScoreSelect");
    const selMinPower = document.getElementById("spMinPowerSelect");
    const selAutoSide = document.getElementById("spAutoSideSelect");
    const chkAutoWatch = document.getElementById("spAutoWatchToggle");
    const chkAutoEnter = document.getElementById("spAutoEnterToggle");
    const btnClearLog = document.getElementById("spBtnClearLog");
    const btnFit = document.getElementById("spBtnFitLatest");
    const btnVwap = document.getElementById("spToggleVwap");
    const btnVwap3tf = document.getElementById("spToggleVwap3tf");
    const btnDailyLevels = document.getElementById("spToggleDailyLevels");
    const btnOteFvg = document.getElementById("spToggleOteFvg");
    const btnEma = document.getElementById("spToggleEma");
    const btnST = document.getElementById("spToggleST");
    const btnVP = document.getElementById("spToggleVP");
    const btnWalls = document.getElementById("spToggleWalls");
    const btnQuickLong = document.getElementById("spBtnQuickLong");
    const btnQuickShort = document.getElementById("spBtnQuickShort");
    const selQuickLev = document.getElementById("spQuickLevSelect");
    const selQuickMargin = document.getElementById("spQuickMarginSelect");

    function saveQuickOrderPrefs() {
      try {
        localStorage.setItem(uidScopedKey("tm_sp_quick_order_v1"), JSON.stringify({
          lev: state.quickLeverage,
          marginPct: state.quickMarginPct
        }));
      } catch (_) {}
    }

    if (selQuickLev) {
      selQuickLev.value = String(state.quickLeverage);
      selQuickLev.addEventListener("change", () => {
        state.quickLeverage = Math.max(1, Math.min(20, Number(selQuickLev.value) || 10));
        saveQuickOrderPrefs();
        updateQuickOrderPreview();
        if (state.activeTab) renderUI(false);
        showPinToast(`⚙️ Đã đặt Đòn bẩy lệnh nhanh: ${state.quickLeverage}x (Vốn ${state.quickMarginPct}%).`);
      });
    }
    if (selQuickMargin) {
      selQuickMargin.value = String(state.quickMarginPct);
      selQuickMargin.addEventListener("change", () => {
        state.quickMarginPct = Math.max(1, Math.min(25, Number(selQuickMargin.value) || 3));
        saveQuickOrderPrefs();
        updateQuickOrderPreview();
        showPinToast(`⚙️ Đã đặt Vốn ký quỹ lệnh nhanh: ${state.quickMarginPct}% NAV (Đòn bẩy ${state.quickLeverage}x).`);
      });
    }
    updateQuickOrderPreview();
    bindSplittersOnce();

    function handleQuickManualOrder(side) {
      const a = computeFullAnalysis();
      if (!a) {
        showPinToast("⚠️ Đang tải giá cặp này — chờ 1 giây rồi bấm lại nhé!");
        return;
      }
      if (!state.botRunning) {
        showPinToast("⚠️ Bot PC2 đang tạm dừng! Hãy bật Bot ở tab Điều Khiển trước khi đặt lệnh qua PC2.");
        return;
      }
      const alreadyOpen = (state.openPositions || []).some(p => normalizePair(p.symbol) === a.symbol);
      if (alreadyOpen) {
        showPinToast(`⚠️ Đã có vị thế đang mở cho ${a.displaySymbol} trên PC2 (chặn vào trùng).`);
        return;
      }
      if (typeof window.sendBotCommand !== "function") {
        showPinToast("⚠️ Chưa kết nối được kênh điều khiển Firebase.");
        return;
      }
      const isLong = side === "LONG";
      const plan = isLong ? a.longPlan : a.shortPlan;
      const sc = isLong ? a.longScore : a.shortScore;
      const pw = isLong ? a.bullPower : a.bearPower;
      const slUse = Number(plan.slPct || a.effSlPct || a.profile.slPct);
      const tpUse = Number(plan.tp1Pct || a.effTp1Pct || a.profile.tp1Pct);
      const qp = getEffectiveQuickOrderParams(a.assetKey, a.symbol, slUse, false);
      const effLev = qp.effLev;
      const effMarginPct = qp.effMarginPct;
      const sizeLine = qp.eq > 0
        ? `• Phân lớp: ${qp.prof.label} | Trần ĐB thực: ${effLev}x${qp.cappedBy ? ` (đã kẹp bởi ${qp.cappedBy})` : ""}\n` +
          `• Ký quỹ: ${effMarginPct}% vốn (~${qp.estMargin.toFixed(2)} USDT) × ${effLev}x → Tổng lệnh ~${qp.estNotional.toFixed(1)} USDT\n` +
          `• Lỗ tối đa nếu dính SL: ~-${qp.estRiskUsd.toFixed(2)} USDT (${qp.estRiskNavPct.toFixed(2)}% tổng NAV · ${qp.estRiskMarginPct.toFixed(0)}% ký quỹ)` +
          (qp.belowMinNotional ? `\n• ⚠️ CẢNH BÁO: Tổng lệnh < Min Notional sàn (${qp.minNotional} USDT) — có thể bị step-up hoặc từ chối!` : "") +
          (qp.estRiskNavPct > 2.0 ? `\n• 🚨 CẢNH BÁO RỦI RO CAO: Rủi ro SL > 2.0% NAV (trừ -10đ Kỷ Luật)!` : "")
        : `• Phân lớp: ${qp.prof.label} · Ký quỹ: ${effMarginPct}% vốn × ${effLev}x`;

      const _elgQ = a.vwap3tf?.entryLight || {};
      const _qBlocked = _elgQ.code === "BLOCK" || hasBlockingTrapForSide(a.redTraps, side) || (isLong ? (a.h1Trend === "BEAR" || a.h4Trend === "BEAR" || a.belowAll3Vwap) : (a.h1Trend === "BULL" || (a.h4Trend === "BULL" && a.assetKey !== "ALTCOIN" && a.assetKey !== "MAJOR") || a.aboveAll3Vwap));
      const _qWarn = !_qBlocked && _elgQ.code !== (isLong ? "LONG_READY" : "SHORT_READY");
      const _qGuardHdr = _qBlocked
        ? `🚨 CẢNH BÁO NGHIÊM TRỌNG — ĐÈN ĐANG KHÓA (${_elgQ.label || "Bẫy Đỏ / Ngược 1H-4H"})!\nXác suất thua rất cao theo dữ liệu tháng 10–12. Bạn có CHẮC CHẮN vẫn muốn vào?\n\n`
        : (_qWarn
            ? `⚠️ CẢNH BÁO — CHƯA MỞ KHÓA MARKET (${_elgQ.label || "Xa VWAP / Chờ Limit"})!\nKhuyến nghị đặt Limit sát VWAP 1p / ★ Tâm FVG thay vì bấm Market.\n\n`
            : `✅ ĐÃ MỞ KHÓA CHUẨN OOS (${_elgQ.label || "Thuận 1H/4H · Sát VWAP"})!\n\n`);
      const ok = window.confirm(
        `${_qGuardHdr}` +
        `XÁC NHẬN ĐẶT LỆNH ${isLong ? "🟢 MUA (LONG)" : "🔴 BÁN (SHORT)"} ${a.displaySymbol} NGAY TRÊN PC2?\n\n` +
        `• Giá hiện tại: ~${fmtPrice(a.price)} (${sc}/8 Trụ · ${pw}% Lực phe · 1H:${a.h1Trend} · 4H:${a.h4Trend})\n` +
        `${sizeLine}\n` +
        `• Cắt lỗ Hard SL thích ứng ATR + ĐB (-${slUse}%): ${fmtPrice(plan.sl)}\n` +
        `• Chốt lời TP1 chuẩn phân lớp (+${tpUse}%): ${fmtPrice(plan.tp1)}\n` +
        `• 🛡️ TỰ ĐỘNG BẬT BẢO HỘ TAM TẦNG SL + GHI HỘP ĐEN NHẬT KÝ KIỂM ĐIỂM\n\n` +
        `Bấm OK để khớp ngay trên Binance qua PC2.`
      );
      if (!ok) return;
      const snapPayload = buildDecisionSnapshot(a, a.symbol, side, null, "");
      state.lastAutoAckText = `⏳ Đang gửi ${side} ${extractBase(a.symbol)} ${effLev}x (${effMarginPct}%) sang PC2...`;
      updateAutoStatusPill();
      showPinToast(`⚡ Đã gửi ${isLong ? "MUA" : "BÁN"} ${a.displaySymbol} (${effLev}x · ${effMarginPct}% vốn) sang PC2!`);
      window.sendBotCommand("signal_pro_entry", {
        symbol: a.symbol,
        direction: side,
        score: sc,
        score_scale: 8,
        power_pct: pw,
        sl_pct: slUse,
        tp_pct: tpUse,
        leverage: effLev,
        margin_pct: effMarginPct,
        manual_protect: true,
        decision_snapshot: snapPayload
      }, isLong ? btnQuickLong : btnQuickShort);
    }

    if (btnQuickLong) btnQuickLong.addEventListener("click", () => handleQuickManualOrder("LONG"));
    if (btnQuickShort) btnQuickShort.addEventListener("click", () => handleQuickManualOrder("SHORT"));

    // [V4.0.6 PRO — BOM #210]: Bộ lọc & nút xuất JSON cho Hộp Đen Nhật Ký Đánh Tay
    document.querySelectorAll(".sp-journal-filter").forEach(btn => {
      btn.addEventListener("click", () => {
        state.journalFilter = btn.getAttribute("data-jfilter") || "ALL";
        document.querySelectorAll(".sp-journal-filter").forEach(b => {
          const active = b.getAttribute("data-jfilter") === state.journalFilter;
          b.className = active
            ? "sp-journal-filter px-2 py-1 rounded font-black bg-emerald-400 text-black"
            : "sp-journal-filter px-2 py-1 rounded font-bold text-gray-300";
        });
        renderManualJournal();
      });
    });
    const btnExportJournal = document.getElementById("spBtnExportJournal");
    if (btnExportJournal) {
      btnExportJournal.addEventListener("click", () => {
        if (!state.manualJournal) {
          showPinToast("⚠️ Chưa có dữ liệu Nhật Ký để xuất!");
          return;
        }
        try {
          const blob = new Blob([JSON.stringify(state.manualJournal, null, 2)], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const aEl = document.createElement("a");
          aEl.href = url;
          aEl.download = `tradematrix_nhat_ky_kiem_diem_${new Date().toISOString().slice(0, 10)}.json`;
          aEl.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          showPinToast("📥 Đã tải xuống file JSON Nhật Ký Kiểm Điểm!");
        } catch (_) {}
      });
    }

    const syncPc2NativeAutoParamsIfEnabled = () => {
      if (state.pc2NativeAuto && state.pc2NativeAuto.enabled && typeof window.sendBotCommand === "function") {
        const pc2Cap = Math.max(1, Math.min(5, Number(state.pc2MaxLeverage || 5)));
        const levVal = Math.max(1, Math.min(pc2Cap, Number(state.pc2NativeAuto.leverage || pc2Cap)));
        const mgVal = Number(state.pc2NativeAuto.margin_pct || 3.0);
        state.pc2NativeAuto.min_score = state.minScoreThreshold;
        state.pc2NativeAuto.min_power = state.minPowerThreshold;
        state.pc2NativeAuto.side_filter = state.autoSideFilter;
        state.pc2NativeAuto.skip_exhaustion_8 = state.minScoreThreshold <= 7;
        window.sendBotCommand("toggle_signal_pro_native_auto", {
          enabled: true,
          min_score: state.minScoreThreshold,
          min_power: state.minPowerThreshold,
          side_filter: state.autoSideFilter,
          leverage: levVal,
          margin_pct: mgVal,
          skip_exhaustion_8: state.minScoreThreshold <= 7
        });
      }
    };

    if (selMinScore) {
      selMinScore.value = String(state.minScoreThreshold);
      selMinScore.addEventListener("change", () => {
        state.minScoreThreshold = Number(selMinScore.value) || 6;
        state.lastPc2ParamEditTs = Date.now();
        saveThresholdPrefs();
        syncPc2NativeAutoParamsIfEnabled();
        updateAutoStatusPill();
        showPinToast(`⚙️ Đã đổi ngưỡng tự canh sang: ≥ ${state.minScoreThreshold}/8 Trụ & ≥ ${state.minPowerThreshold}% Lực phe.`);
      });
    }
    if (selMinPower) {
      selMinPower.value = String(state.minPowerThreshold);
      selMinPower.addEventListener("change", () => {
        state.minPowerThreshold = Number(selMinPower.value) || 75;
        state.lastPc2ParamEditTs = Date.now();
        saveThresholdPrefs();
        syncPc2NativeAutoParamsIfEnabled();
        updateAutoStatusPill();
        showPinToast(`⚙️ Đã đổi ngưỡng tự canh sang: ≥ ${state.minScoreThreshold}/8 Trụ & ≥ ${state.minPowerThreshold}% Lực phe.`);
      });
    }
    if (selAutoSide) {
      selAutoSide.value = state.autoSideFilter;
      selAutoSide.addEventListener("change", () => {
        state.autoSideFilter = selAutoSide.value || "BOTH";
        state.lastPc2ParamEditTs = Date.now();
        saveThresholdPrefs();
        syncPc2NativeAutoParamsIfEnabled();
        updateAutoStatusPill();
        const txt = state.autoSideFilter === "LONG" ? "CHỈ canh vào MUA (LONG)" : (state.autoSideFilter === "SHORT" ? "CHỈ canh vào BÁN (SHORT)" : "Cả 2 chiều (phe nào chạm ngưỡng trước vào phe đó)");
        showPinToast(`↕️ Đã chọn chế độ chiều: ${txt}.`);
      });
    }
    updateAutoStatusPill();

    if (chkAutoEnter) {
      chkAutoEnter.addEventListener("change", () => {
        if (chkAutoEnter.checked) {
          const sideDesc = state.autoSideFilter === "LONG"
            ? "CHỈ VÀO MUA (LONG)"
            : (state.autoSideFilter === "SHORT" ? "CHỈ VÀO BÁN (SHORT)" : "CẢ 2 CHIỀU (phe nào đạt ngưỡng trước & phe ngược ≤ 4/8 + sạch 4 Khiên Veto)");
          const pc2Cap = Math.max(1, Math.min(5, Number(state.pc2MaxLeverage || 5)));
          const levVal = Math.max(1, Math.min(pc2Cap, Number(state.pc2NativeAuto?.leverage || pc2Cap)));
          const mgVal = Number(state.pc2NativeAuto?.margin_pct || 3.0);
          const ok = window.confirm(
            `XÁC NHẬN BẬT 🤖 SIGNAL PRO AUTO 24/7 CHẠY THẲNG TRÊN PC2 (ĐÓNG WEB THOẢI MÁI)?\n\n` +
            `• Chiều cho phép: ${sideDesc}\n` +
            `• Định cỡ Vốn & Đòn bẩy (BOM #245): ĐỒNG BỘ 1-1 RISK PARITY (% NAV) + CPPI K20 + ĐÒN BẨY TỪ TOOL PC2 (chỉnh 1 chỗ ăn cả 2 động cơ; 2 ô Vốn/Đòn bẩy trên Web chỉ dùng cho lệnh bấm tay).\n` +
            `• Điều kiện kích hoạt BẮT BUỘC (chuẩn 1-1 OOS đã kiểm chứng trên PC2):\n` +
            `  1. ${state.minScoreThreshold <= 7 ? `${state.minScoreThreshold === 7 ? "7/8" : `${state.minScoreThreshold}–7/8`} Trụ (TỰ ĐỘNG BỎ 8/8 cuối sóng)` : "8/8 Trụ"} & ≥ ${state.minPowerThreshold}% Lực phe + Sạch 4 Khiên Veto & 0 Bẫy Đỏ.\n` +
            `  2. ĐẠT CHUẨN MỞ KHÓA OOS: 1H THUẬN + 4H KHÔNG NGƯỢC + 3 VWAP (1p/5p/15p thật) + Đúng phía POC + Sát VWAP 1p (<0.85%) + Râu xả ngược <40% + Không dính tường OppFVG 1H.\n` +
            `• Chạy độc lập trong Tool PC2 (lưu cứng vào settings.yaml, sống sót qua cả Restart PC2):\n` +
            `  → Bật xong anh ĐÓNG HẲN CHROME / TẮT PC1 / KHÓA ĐIỆN THOẠI thoải mái, 0% lag & 0% bắn lệnh đôi!\n` +
            `• Quản trị rủi ro & chốt lời: FULL TAM TẦNG V4.1 (SL 1.5×ATR, Cushion SL, Flash Hard BE, Soft 50% TP1 + 50% Gồng Runner, ISOLATED, trần đòn bẩy 5x/4x/2x, Cầu dao lỗ ngày -2.5%).\n\n` +
            `Bấm OK để gửi lệnh BẬT xuống PC2, hoặc Hủy.`
          );
          if (!ok) {
            chkAutoEnter.checked = false;
            return;
          }
          // [BOM #235 SINGLE-BRAIN LOCK]: Chuyển giao 100% sang PC2 Native Auto 24/7 (trình duyệt KHÔNG tự bắn song song!)
          state.lastPc2ParamEditTs = Date.now();
          state.autoEnterEnabled = false;
          state.pc2NativeAuto = {
            ...(state.pc2NativeAuto || {}),
            enabled: true,
            min_score: state.minScoreThreshold,
            min_power: state.minPowerThreshold,
            side_filter: state.autoSideFilter,
            leverage: levVal,
            margin_pct: mgVal,
            skip_exhaustion_8: state.minScoreThreshold <= 7,
            last_status: "⏳ Đang đồng bộ xuống PC2..."
          };
          if (typeof window.sendBotCommand === "function") {
            window.sendBotCommand("toggle_signal_pro_native_auto", {
              enabled: true,
              min_score: state.minScoreThreshold,
              min_power: state.minPowerThreshold,
              side_filter: state.autoSideFilter,
              leverage: levVal,
              margin_pct: mgVal,
              skip_exhaustion_8: state.minScoreThreshold <= 7
            });
          }
          updateAutoStatusPill();
          showPinToast(`🟢 ĐÃ GỬI LỆNH BẬT SIGNAL PRO AUTO 24/7 XUỐNG PC2! Chờ 3 giây PC2 xác nhận là anh đóng Web thoải mái.`);
        } else {
          state.autoEnterEnabled = false;
          state.lastAutoAckText = "";
          state.pc2NativeAuto = { ...(state.pc2NativeAuto || {}), enabled: false, last_status: "" };
          if (typeof window.sendBotCommand === "function") {
            window.sendBotCommand("toggle_signal_pro_native_auto", { enabled: false });
          }
          updateAutoStatusPill();
          showPinToast("🛑 Đã gửi lệnh TẮT Signal Pro Auto 24/7 xuống PC2.");
        }
      });
    }

    document.querySelectorAll(".sp-log-filter").forEach(btn => {
      btn.addEventListener("click", () => {
        state.logFilter = btn.getAttribute("data-logfilter") || "ALL";
        document.querySelectorAll(".sp-log-filter").forEach(b => {
          const act = b.getAttribute("data-logfilter") === state.logFilter;
          b.className = act ? "sp-log-filter px-2 py-1 rounded font-black bg-amber-400 text-black" : "sp-log-filter px-2 py-1 rounded font-bold text-gray-300";
        });
        renderVerificationLog();
      });
    });

    if (btnSearch && inputEl) {
      btnSearch.addEventListener("click", () => { if (inputEl.value.trim()) loadSymbol(inputEl.value.trim()); });
      inputEl.addEventListener("keydown", (e) => { if (e.key === "Enter" && inputEl.value.trim()) loadSymbol(inputEl.value.trim()); });
    }
    if (btnPin) {
      btnPin.addEventListener("click", () => {
        const val = normalizePair(state.symbol);
        if (state.pinnedSymbols.includes(val)) {
          state.pinnedSymbols = state.pinnedSymbols.filter(x => x !== val);
          showPinToast(`Đã bỏ ghim ${formatDisplayPair(val)} khỏi danh sách theo dõi.`);
        } else {
          state.pinnedSymbols = [val, ...state.pinnedSymbols].slice(0, 10);
          showPinToast(`✅ Đã ghim ${formatDisplayPair(val)} vào danh sách "📌 MÃ ANH ĐÃ GHIM" ngay bên dưới!`);
        }
        savePinnedSymbols();
        renderWatchlistBar();
        scanWatchlistOnce();
      });
    }
    if (btnSound) {
      btnSound.addEventListener("click", () => {
        state.soundEnabled = !state.soundEnabled;
        btnSound.textContent = state.soundEnabled ? "🔊 Âm Thanh: BẬT" : "🔇 Âm Thanh: TẮT";
        btnSound.className = state.soundEnabled
          ? "px-2.5 py-1.5 rounded-xl text-[11px] font-bold border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 transition shrink-0"
          : "px-2.5 py-1.5 rounded-xl text-[11px] font-bold border border-white/15 bg-white/[0.04] text-gray-400 transition shrink-0";
        if (state.soundEnabled) playSignalAlertSound("LONG");
      });
    }
    if (btnTestBell) {
      btnTestBell.addEventListener("click", () => {
        const prev = state.soundEnabled;
        state.soundEnabled = true;
        playSignalAlertSound("LONG");
        state.soundEnabled = prev;
        showPinToast(`🔔 Chuông TradingView Alert: Kêu "Ding-Dong" khi có mã chạm ≥ ${state.minScoreThreshold}/8 Trụ & ≥ ${state.minPowerThreshold}% Lực phe!`);
      });
    }
    if (btnTestFill) {
      btnTestFill.addEventListener("click", () => {
        const prev = state.soundEnabled;
        state.soundEnabled = true;
        playOrderFillSound();
        state.soundEnabled = prev;
        showPinToast(`💰 Âm thanh Order Fill ("Klick-Ching!" chuẩn sàn): Kêu ngay khi PC2 xác nhận đã khớp lệnh hoặc khi nhận diện vị thế tay mới mở!`);
      });
    }
    if (chkAutoWatch) {
      chkAutoWatch.addEventListener("change", () => {
        state.autoWatchEnabled = Boolean(chkAutoWatch.checked);
        if (state.autoWatchEnabled) {
          showPinToast(`⚡ Đã BẬT Tự Canh ngầm (≥${state.minScoreThreshold}/8 Trụ & ≥${state.minPowerThreshold}%) cho TOP 1..4 và Mã Đã Ghim!`);
          scanWatchlistOnce();
        } else {
          showPinToast("Đã tạm tắt canh ngầm các mã khác (vẫn đo trực tiếp mã đang mở).");
        }
      });
    }
    // [V3.0 PRO]: Thanh chọn Cửa Sổ Trượt (2h / 4h / 6h / 24h / ALL)
    document.querySelectorAll(".sp-audit-win").forEach(btn => {
      btn.addEventListener("click", () => {
        const w = btn.getAttribute("data-auditwin") || "2h";
        state.auditWindow = w;
        document.querySelectorAll(".sp-audit-win").forEach(b => {
          const active = b.getAttribute("data-auditwin") === w;
          b.className = active
            ? "sp-audit-win px-2 py-1 rounded font-black bg-cyan-400 text-black"
            : "sp-audit-win px-2 py-1 rounded font-bold text-gray-300";
        });
        renderVerificationLog();
      });
    });

    if (btnClearLog) {
      btnClearLog.addEventListener("click", () => {
        const pc2Cnt = Number(state.pc2Audit?.total_logged || 0);
        const ok = window.confirm(
          `BẢO LƯU & MỞ PHIÊN ĐO MỚI TINH (PC2 + TRÌNH DUYỆT)?\n\n` +
          `• PC2 hiện có ${pc2Cnt} mẫu → sẽ được BẢO LƯU AN TOÀN vào thư mục data/signal_pro_archive/ trên PC2 (không mất dữ liệu lịch sử).\n` +
          `• Sau đó xóa sạch bảng xác suất hiện tại trên CẢ PC2 + Cloud + Trình duyệt để đo phiên mới từ 0.\n\n` +
          `Mẹo: Nếu anh chỉ muốn xem 2 giờ qua mà không cần reset, chỉ cần bấm nút "⚡ 2 Giờ" ngay bên cạnh!\n\nBấm OK để Bảo lưu & Làm mới toàn bộ.`
        );
        if (!ok) return;
        state.verificationLog = [];
        state.pc2Audit = { total_logged: 0, matrix: [], windows: {}, recent: [], updated_at: "--" };
        state.lastCompass2hSide = "";
        state.compassFlipNotice = null;
        saveVerificationLog();
        renderVerificationLog();
        if (typeof window.sendBotCommand === "function") {
          window.sendBotCommand("signal_pro_archive_reset", {}, btnClearLog);
          showPinToast("📦 Đã gửi lệnh Bảo lưu Archive & Làm mới toàn bộ log Signal Pro sang PC2!");
        } else {
          showPinToast("🧹 Đã xóa log trình duyệt (chưa có kết nối lệnh PC2).");
        }
      });
    }
    if (btnFit) btnFit.addEventListener("click", fitLatestCandles);

    if (btnVwap) {
      btnVwap.addEventListener("click", () => {
        state.showVwap = !state.showVwap;
        btnVwap.textContent = state.showVwap ? "VWAP ±σ ✓" : "VWAP ±σ ✕";
        btnVwap.className = state.showVwap
          ? "px-2 py-1 rounded-lg text-[10px] font-bold border border-amber-400/40 bg-amber-400/15 text-amber-300"
          : "px-2 py-1 rounded-lg text-[10px] font-bold border border-white/15 bg-white/5 text-gray-500";
        state.lastVwap3tfLineKey = "";
        renderUI(true, true);
      });
    }
    if (btnVwap3tf) {
      const syncVwap3tfBtn = () => {
        btnVwap3tf.textContent = state.showVwap3tf ? "VWAP 3K ✓" : "VWAP 3K ✕";
        btnVwap3tf.className = state.showVwap3tf
          ? "px-2 py-1 rounded-lg text-[10px] font-bold border border-yellow-400/50 bg-yellow-400/20 text-yellow-200"
          : "px-2 py-1 rounded-lg text-[10px] font-bold border border-white/15 bg-white/5 text-gray-500";
      };
      syncVwap3tfBtn();
      btnVwap3tf.addEventListener("click", () => {
        state.showVwap3tf = !state.showVwap3tf;
        syncVwap3tfBtn();
        state.lastVwap3tfLineKey = "";
        renderUI(false);
      });
    }
    if (btnDailyLevels) {
      const syncDailyBtn = () => {
        btnDailyLevels.textContent = state.showDailyLevels ? "Mốc Ngày ✓" : "Mốc Ngày ✕";
        btnDailyLevels.className = state.showDailyLevels
          ? "px-2 py-1 rounded-lg text-[10px] font-bold border border-sky-400/50 bg-sky-400/20 text-sky-200"
          : "px-2 py-1 rounded-lg text-[10px] font-bold border border-white/15 bg-white/5 text-gray-500";
      };
      syncDailyBtn();
      btnDailyLevels.addEventListener("click", () => {
        state.showDailyLevels = !state.showDailyLevels;
        try { localStorage.setItem("tm_sp_daily_levels_v1", state.showDailyLevels ? "1" : "0"); } catch (_) {}
        syncDailyBtn();
        state.lastDailyLineKey = "";
        renderUI(false);
      });
    }
    if (btnOteFvg) {
      const syncOteFvgBtn = () => {
        btnOteFvg.textContent = state.showOteFvg ? "OTE/FVG ✓" : "OTE/FVG ✕";
        btnOteFvg.className = state.showOteFvg
          ? "px-2 py-1 rounded-lg text-[10px] font-bold border border-violet-400/60 bg-violet-500/20 text-violet-200"
          : "px-2 py-1 rounded-lg text-[10px] font-bold border border-white/15 bg-white/5 text-gray-500";
      };
      syncOteFvgBtn();
      btnOteFvg.addEventListener("click", () => {
        state.showOteFvg = !state.showOteFvg;
        try { localStorage.setItem("tm_sp_ote_fvg_v1", state.showOteFvg ? "1" : "0"); } catch (_) {}
        syncOteFvgBtn();
        state.lastOteFvgLineKey = "";
        renderUI(false);
      });
    }
    const v3RulerHost = document.getElementById("spVwap3tfRulerBar");
    if (v3RulerHost) {
      v3RulerHost.addEventListener("click", (e) => {
        const copyRulerBtn = e.target && e.target.closest ? e.target.closest(".sp-toggle-copy-ruler-btn") : null;
        if (copyRulerBtn) {
          state.showCopyRuler = !state.showCopyRuler;
          renderUI(false);
          return;
        }
        const ictGuideBtn = e.target && e.target.closest ? e.target.closest(".sp-toggle-ict-guide-btn") : null;
        if (ictGuideBtn) {
          state.showIctGuide = !state.showIctGuide;
          renderUI(false);
          return;
        }
        const commaBtn = e.target && e.target.closest ? e.target.closest(".sp-toggle-comma-btn") : null;
        if (commaBtn) {
          state.copyDecimalComma = !state.copyDecimalComma;
          try { localStorage.setItem("tm_sp_copy_comma_v1", state.copyDecimalComma ? "1" : "0"); } catch (_) {}
          showPinToast(
            state.copyDecimalComma
              ? "🇻🇳 Đã chuyển copy sang dấu phẩy VN (0,01759) — dán thẳng vào Binance Tiếng Việt!"
              : "🌐 Đã chuyển copy sang dấu chấm EN (0.01759) — dán vào Binance Tiếng Anh / TradingView!"
          );
          renderUI(false);
          return;
        }
        const alertBtn = e.target && e.target.closest ? e.target.closest(".sp-alert-vwap-btn") : null;
        if (alertBtn) {
          const levelId = (alertBtn.getAttribute("data-alert-id") || "").trim();
          const lbl = alertBtn.getAttribute("data-alert-label") || "Mốc giá";
          const targetPx = Number(alertBtn.getAttribute("data-alert-price") || 0);
          const curPx = Number(state.lastAnalysis?.price || state.markPrice || 0);
          if (!levelId || !Number.isFinite(targetPx) || targetPx <= 0 || !curPx) {
            showPinToast(`⏳ Chưa có giá ${lbl} hợp lệ để đặt chuông.`);
            return;
          }
          const alKey = `${state.symbol}:${levelId}`;
          if (state.priceAlerts.has(alKey)) {
            state.priceAlerts.delete(alKey);
            state.lastAlertLineKey = "";
            showPinToast(`🔕 Đã tắt chuông canh ${lbl} (${formatDisplayPair(state.symbol)}).`);
            renderUI(false);
            return;
          }
          const distAbs = Math.abs(curPx - targetPx) / curPx;
          if (distAbs <= 0.0002) {
            showPinToast(`🔔 Giá ${formatDisplayPair(state.symbol)} hiện đã nằm ngay sát mốc ${lbl} (${fmtCopyPrice(fmtPrice(targetPx))})!`);
            return;
          }
          const sideNeeded = targetPx < curPx ? "BELOW" : "ABOVE";
          state.priceAlerts.set(alKey, {
            symbol: state.symbol,
            levelId,
            label: lbl,
            targetPrice: targetPx,
            sideNeeded,
            armedAt: Date.now()
          });
          state.lastAlertLineKey = "";
          const dirTxt = sideNeeded === "BELOW" ? "giảm chạm" : "tăng chạm";
          showPinToast(`🔔 Đã đặt chuông: báo ngay khi ${formatDisplayPair(state.symbol)} ${dirTxt} ${lbl} (${fmtCopyPrice(fmtPrice(targetPx))})!`);
          renderUI(false);
          return;
        }
        const btn = e.target && e.target.closest ? e.target.closest(".sp-copy-vwap-btn") : null;
        if (!btn) return;
        const val = (btn.getAttribute("data-copy-price") || "").trim();
        const lbl = btn.getAttribute("data-copy-label") || "Giá";
        const mode = btn.getAttribute("data-copy-mode") || "price";
        const numericCheck = Number(val.replace(/,/g, "."));
        if (!val || val === "--" || (mode === "price" && !Number.isFinite(numericCheck))) {
          showPinToast(`⏳ Chưa có giá ${lbl} hợp lệ để copy.`);
          return;
        }
        const doneMsg = () => showPinToast(
          mode === "summary"
            ? `📋 Đã copy ghi chú ${lbl}!`
            : `📋 Đã copy ${lbl}: ${val} — dán thẳng vào Binance (Alt+H / Limit)!`
        );
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(val).then(doneMsg).catch(() => {
            try {
              const ta = document.createElement("textarea");
              ta.value = val;
              ta.style.position = "fixed";
              ta.style.opacity = "0";
              document.body.appendChild(ta);
              ta.select();
              document.execCommand("copy");
              document.body.removeChild(ta);
              doneMsg();
            } catch (_) {}
          });
        } else {
          try {
            const ta = document.createElement("textarea");
            ta.value = val;
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            document.body.removeChild(ta);
            doneMsg();
          } catch (_) {}
        }
      });
    }
    if (btnEma) {
      btnEma.addEventListener("click", () => {
        state.showEma = !state.showEma;
        btnEma.textContent = state.showEma ? "EMA ✓" : "EMA ✕";
        btnEma.className = state.showEma
          ? "px-2 py-1 rounded-lg text-[10px] font-bold border border-sky-400/40 bg-sky-400/15 text-sky-300"
          : "px-2 py-1 rounded-lg text-[10px] font-bold border border-white/15 bg-white/5 text-gray-500";
        renderUI(true, true);
      });
    }
    if (btnST) {
      btnST.addEventListener("click", () => {
        state.showSuperTrend = !state.showSuperTrend;
        btnST.textContent = state.showSuperTrend ? "ST/BOS ✓" : "ST/BOS ✕";
        btnST.className = state.showSuperTrend
          ? "px-2 py-1 rounded-lg text-[10px] font-bold border border-fuchsia-400/40 bg-fuchsia-400/15 text-fuchsia-300"
          : "px-2 py-1 rounded-lg text-[10px] font-bold border border-white/15 bg-white/5 text-gray-500";
        renderUI(true, true);
      });
    }
    if (btnVP) {
      btnVP.addEventListener("click", () => {
        state.showVolumeProfile = !state.showVolumeProfile;
        btnVP.textContent = state.showVolumeProfile ? "VP 24h ✓" : "VP 24h ✕";
        btnVP.className = state.showVolumeProfile
          ? "px-2 py-1 rounded-lg text-[10px] font-bold border border-cyan-400/40 bg-cyan-400/15 text-cyan-300"
          : "px-2 py-1 rounded-lg text-[10px] font-bold border border-white/15 bg-white/5 text-gray-500";
        state.lastVpLineKey = "";
        renderUI(false);
      });
    }
    document.querySelectorAll(".sp-subpane-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const mode = btn.getAttribute("data-submode") || "cvd";
        if (mode === state.subpaneMode) return;
        state.subpaneMode = mode;
        document.querySelectorAll(".sp-subpane-btn").forEach(b => {
          const active = b.getAttribute("data-submode") === mode;
          b.className = active
            ? "sp-subpane-btn px-2 py-0.5 rounded font-black bg-cyan-400 text-black"
            : "sp-subpane-btn px-2 py-0.5 rounded font-bold text-gray-300 hover:text-white";
        });
        renderUI(true, true);
      });
    });
    if (btnWalls) {
      btnWalls.addEventListener("click", () => {
        state.showWalls = !state.showWalls;
        btnWalls.textContent = state.showWalls ? "Tường ✓" : "Tường ✕";
        btnWalls.className = state.showWalls
          ? "px-2 py-1 rounded-lg text-[10px] font-bold border border-emerald-400/40 bg-emerald-400/15 text-emerald-300"
          : "px-2 py-1 rounded-lg text-[10px] font-bold border border-white/15 bg-white/5 text-gray-500";
        state.lastPriceLineKey = "";
        renderUI(false);
      });
    }

    document.querySelectorAll(".sp-tf-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const tf = btn.getAttribute("data-tf");
        if (!tf) return;
        state.timeframe = tf;
        document.querySelectorAll(".sp-tf-btn").forEach(b => {
          const active = b.getAttribute("data-tf") === tf;
          b.className = active
            ? "sp-tf-btn px-2.5 py-1 rounded-md text-[11px] font-black bg-amber-400 text-black"
            : "sp-tf-btn px-2.5 py-1 rounded-md text-[11px] font-bold text-gray-300 hover:text-white";
        });
        renderUI(true);
      });
    });
  }

  // ====== 12. API CÔNG KHAI ======
  window.SignalProTerminal = {
    activate(symbolOpt) {
      state.activeTab = true;
      bindControlsOnce();
      startBackgroundLoops();
      // [BOM #267Q P1-8 FIX]: Vẽ lại ngay các bảng & thanh TS-JEPA từ dữ liệu Firestore đã tải ngầm khi quay lại tab (0s trễ thay vì chờ nhịp 45s!)
      updateAutoStatusPill();
      renderVerificationLog();
      renderJepa3TierBadge();
      renderManualJournal();
      renderWatchlistBar();
      const pending = state.pendingOpenSymbol;
      state.pendingOpenSymbol = "";
      const target = symbolOpt
        ? normalizePair(symbolOpt)
        : (pending || (state.radarCandidates.length ? normalizePair(state.radarCandidates[0].symbol) : state.symbol));
      // [BOM #267W P2-5 FIX]: Kiểm state.activeTab trong rAF để tránh bắn klines thừa nếu user rời tab trong <16ms!
      requestAnimationFrame(() => {
        if (state.activeTab) loadSymbol(target);
      });
      setTimeout(scanWatchlistOnce, 1200);
    },
    deactivate() {
      // [BOM #267V P1-7 FIX]: Tăng loadSeq & hủy AbortController để chặn race mở 2 zombie WebSocket khi loadSymbol đang await!
      state.activeTab = false;
      state.loadSeq = (Number(state.loadSeq) || 0) + 1;
      state.isLoadingSymbol = false;
      if (state.abortCtrl) {
        try { state.abortCtrl.abort(); } catch (_) {}
        state.abortCtrl = null;
      }
      closeMainWs();
      if (state.btcReconnectTimer) {
        clearTimeout(state.btcReconnectTimer);
        state.btcReconnectTimer = null;
      }
      if (state.btcWs) {
        try { state.btcWs.onclose = null; state.btcWs.onerror = null; state.btcWs.close(); } catch (_) {}
        state.btcWs = null;
      }
    },
    openSymbol(rawSymbol) {
      const clean = normalizePair(rawSymbol);
      // [V4.1.5 PRO]: Xác nhận đã xem mã này -> ẩn banner "Bấm xem ngay" của chính mã đó (nhường banner cho mã khác nếu có) nhưng GIỮ chip nháy 🔔 trên TOP BOT PC2!
      ackAlertForPair(clean);
      if (state.activeTab) {
        // [V4.1.1 PRO P1-3 FIX]: Đã ở trong tab Signal Pro -> tải trực tiếp 1 lần, không click navBtn gây double loadSymbol!
        bindControlsOnce();
        startBackgroundLoops();
        if (clean !== state.symbol || !state.loadedSymbol) {
          // [BOM #267X P2-1 FIX]: Kiểm state.activeTab trong rAF tương đồng activate() để tránh 10 REST thừa nếu rời tab <16ms!
          requestAnimationFrame(() => {
            if (state.activeTab) loadSymbol(clean);
          });
        } else {
          renderLiveSignalPulseBadge();
          renderWatchlistBar();
          renderAlertBanner();
        }
      } else {
        state.pendingOpenSymbol = clean;
        const navBtn = document.querySelector('.nav-tab[data-tab="tab-signal-pro"]');
        if (navBtn) {
          navBtn.click();
        } else {
          window.SignalProTerminal.activate(clean);
        }
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    dismissAlertBanner() {
      const b = state.latestAlertBanner;
      if (b && b.pair) {
        ackAlertForPair(b.pair, b.side);
      } else {
        state.latestAlertBanner = null;
        renderAlertBanner();
      }
    },
    unpinSymbol(rawSymbol) {
      const val = normalizePair(rawSymbol);
      state.pinnedSymbols = state.pinnedSymbols.filter(x => x !== val);
      savePinnedSymbols();
      renderWatchlistBar();
      showPinToast(`Đã bỏ ghim ${formatDisplayPair(val)}.`);
    },
    onAutoEntryAck(ack) {
      if (!ack) return;
      if (ack.status === "completed") {
        const ackKey = `${normalizePair(ack.symbol)}:${String(ack.direction || "").toUpperCase()}`;
        state.lastFillSoundByKey.set(ackKey, Date.now());
        playOrderFillSound();
        state.lastAutoAckText = `✅ PC2 KHỚP: ${ack.direction || ""} ${ack.symbol || ""} (${ack.executedAt || "vừa xong"})`;
        showPinToast(`💰 PC2 XÁC NHẬN KHỚP LỆNH: ${ack.message || ""}`);
      } else {
        state.lastAutoAckText = `⚠️ PC2 từ chối ${ack.symbol ? extractBase(normalizePair(ack.symbol)) + ": " : ""}${String(ack.message || "").slice(0, 120)}`;
        showPinToast(`⚠️ PC2 chưa mở lệnh: ${ack.message || "Vui lòng kiểm tra số vị thế tối đa / trạng thái Bot."}`);
      }
      updateAutoStatusPill();
    },
    updateCloudContext(ctx) {
      if (!ctx || typeof ctx !== "object") return;
      if (Array.isArray(ctx.radarCandidates)) state.radarCandidates = ctx.radarCandidates;
      if (Array.isArray(ctx.openPositions)) {
        // Phát hiện ngay khi có vị thế mới vừa khớp trên Binance/PC2 -> phát âm thanh Order Filled trên MỌI tab!
        const newKeys = new Set(ctx.openPositions.map(p => `${normalizePair(p.symbol)}:${String(p.side || "").toUpperCase()}`));
        if (state.hasSyncedPositionsOnce) {
          const nowMs = Date.now();
          for (const k of newKeys) {
            if (!state.prevOpenPosKeys.has(k)) {
              const lastPlayed = state.lastFillSoundByKey.get(k) || 0;
              if (nowMs - lastPlayed > 12000) {
                state.lastFillSoundByKey.set(k, nowMs);
                playOrderFillSound();
                if (state.activeTab) {
                  showPinToast(`💰 ĐÃ KHỚP VỊ THẾ MỚI: ${k.replace(":", " ")} — Bot PC2 đang bảo hộ Tam Tầng SL!`);
                }
              }
              break;
            }
          }
        }
        state.hasSyncedPositionsOnce = true;
        state.prevOpenPosKeys = newKeys;
        state.openPositions = ctx.openPositions;
      }
      // [BOM #267V P1-8 FIX]: Hỗ trợ tường minh giá trị `null` khi xóa context cùng UID (auth downgrade / tài khoản chưa có telemetry)!
      if ("signalProAudit" in ctx) {
        state.pc2Audit = (ctx.signalProAudit && typeof ctx.signalProAudit === "object") ? ctx.signalProAudit : null;
        if (state.activeTab) {
          renderVerificationLog();
          renderJepa3TierBadge();
        }
      }
      if ("tsJepa" in ctx) {
        state.pc2TsJepa = (ctx.tsJepa && typeof ctx.tsJepa === "object") ? ctx.tsJepa : null;
        updateAutoStatusPill();
        if (state.activeTab) {
          renderJepa3TierBadge();
          renderJepa3TierSummaryBar();
        }
      }
      if (ctx.autoAdoptEnabled !== undefined) state.autoAdoptEnabled = Boolean(ctx.autoAdoptEnabled);
      if (ctx.manualTamTangEnabled !== undefined) state.manualTamTangEnabled = Boolean(ctx.manualTamTangEnabled);
      if (ctx.cppiBoostEnabled !== undefined) state.cppiBoostEnabled = Boolean(ctx.cppiBoostEnabled);
      if ("liquidityShield" in ctx) {
        state.liquidityShield = (ctx.liquidityShield && typeof ctx.liquidityShield === "object")
          ? { ...ctx.liquidityShield }
          : { mode: "smart", in_weekend_window: false, ready: false, locked: false, breakout_unlocked: false, pct: 100.0, unlock_pct: 115, status_text: "" };
        if ((!state.liquidityShield.locked || state.liquidityShield.mode === "off") && state.lastAutoAckText && (state.lastAutoAckText.startsWith("🟠 ") || state.lastAutoAckText.startsWith("🔒 "))) {
          state.lastAutoAckText = "";
        }
        updateAutoStatusPill();
      }
      if ("signalProNativeAuto" in ctx) {
        state.pc2NativeAuto = (ctx.signalProNativeAuto && typeof ctx.signalProNativeAuto === "object")
          ? {
              enabled: Boolean(ctx.signalProNativeAuto.enabled),
              min_score: Number(ctx.signalProNativeAuto.min_score || 6),
              min_power: Number(ctx.signalProNativeAuto.min_power || 75),
              side_filter: String(ctx.signalProNativeAuto.side_filter || "BOTH").toUpperCase(),
              leverage: Number(ctx.signalProNativeAuto.leverage || 5),
              margin_pct: Number(ctx.signalProNativeAuto.margin_pct || 3.0),
              skip_exhaustion_8: ctx.signalProNativeAuto.skip_exhaustion_8 !== false,
              last_status: String(ctx.signalProNativeAuto.last_status || ""),
              last_symbol: String(ctx.signalProNativeAuto.last_symbol || "")
            }
          : { enabled: false, min_score: 6, min_power: 75, side_filter: "BOTH", leverage: 5, margin_pct: 3.0, skip_exhaustion_8: true, last_status: "", last_symbol: "" };
        if (state.pc2NativeAuto.enabled || ctx.signalProNativeAuto === null) state.autoEnterEnabled = false;
        const chkAE = document.getElementById("spAutoEnterToggle");
        if (chkAE) chkAE.checked = Boolean(state.pc2NativeAuto.enabled);
        // [BOM #269C P1-5 + BOM #269D P1-6 FIX]: CHỈ đồng bộ 3 ô dropdown từ telemetry PC2 khi Native Auto đang BẬT,
        // ngoài cửa sổ chỉnh tay 15s (tránh bật ngược khi lệnh đang gửi) và người dùng KHÔNG đang mở dropdown!
        const _inEditGrace269d = (Date.now() - Number(state.lastPc2ParamEditTs || 0)) < 15000;
        const _elSc = document.getElementById("spMinScoreSelect");
        const _elPw = document.getElementById("spMinPowerSelect");
        const _elSd = document.getElementById("spAutoSideSelect");
        const _anyFocused269d = Boolean(document.activeElement && (document.activeElement === _elSc || document.activeElement === _elPw || document.activeElement === _elSd));
        if (ctx.signalProNativeAuto && typeof ctx.signalProNativeAuto === "object" && state.pc2NativeAuto.enabled && !_inEditGrace269d && !_anyFocused269d) {
          const _sScore = Number(state.pc2NativeAuto.min_score || 6);
          const _sPower = Number(state.pc2NativeAuto.min_power || 75);
          const _sSide = String(state.pc2NativeAuto.side_filter || "BOTH").toUpperCase();
          if (_sScore >= 5 && _sScore <= 8) {
            state.minScoreThreshold = _sScore;
            if (_elSc && Array.from(_elSc.options || []).some(o => Number(o.value) === _sScore)) _elSc.value = String(_sScore);
          }
          if (_sPower >= 50 && _sPower <= 95) {
            state.minPowerThreshold = _sPower;
            if (_elPw && Array.from(_elPw.options || []).some(o => Number(o.value) === _sPower)) _elPw.value = String(_sPower);
          }
          if (_sSide === "BOTH" || _sSide === "LONG" || _sSide === "SHORT") {
            state.autoSideFilter = _sSide;
            if (_elSd && Array.from(_elSd.options || []).some(o => String(o.value).toUpperCase() === _sSide)) _elSd.value = _sSide;
          }
        }
        updateAutoStatusPill();
      }
      if (ctx.botRunning !== undefined) state.botRunning = Boolean(ctx.botRunning);
      if (Number(ctx.maxLeverage) > 0) state.pc2MaxLeverage = Number(ctx.maxLeverage);
      if (Number(ctx.maxOpenTrades) > 0) state.pc2MaxOpenTrades = Number(ctx.maxOpenTrades);
      // [BOM #267U P1-10 FIX]: Cho phép reset về 0 (dùng fallback min(2, cfgMaxOpen)) khi telemetry gửi 0 hoặc tài khoản chưa có telemetry!
      if (ctx.maxAtRiskPositions !== undefined && ctx.maxAtRiskPositions !== null) {
        state.pc2MaxAtRisk = Math.max(0, Number(ctx.maxAtRiskPositions) || 0);
      }
      if (ctx.tradfiMaxOpenTrades !== undefined && ctx.tradfiMaxOpenTrades !== null) {
        state.pc2TradfiMaxOpen = Math.max(1, Number(ctx.tradfiMaxOpenTrades) || 1);
      }
      if (ctx.atRiskCount !== undefined && ctx.atRiskCount !== null) state.pc2AtRiskCount = Number(ctx.atRiskCount);
      if (ctx.freeRollCount !== undefined && ctx.freeRollCount !== null) state.pc2FreeRollCount = Number(ctx.freeRollCount);
      if (ctx.freeRollRecycling !== undefined) state.pc2FreeRollRecycling = Boolean(ctx.freeRollRecycling);
      const effMaxAtRisk267t = Math.max(1, Number(state.pc2MaxAtRisk || Math.min(2, Number(state.pc2MaxOpenTrades || 3))));
      if (state.lastAutoAckText && state.lastAutoAckText.startsWith("🛡️ ") && state.pc2AtRiskCount >= 0 && state.pc2AtRiskCount < effMaxAtRisk267t) {
        state.lastAutoAckText = "";
        updateAutoStatusPill();
      }
      if (ctx.equity !== undefined && ctx.equity !== null) state.accountEquity = Math.max(0, Number(ctx.equity) || 0);
      if (ctx.availableBalance !== undefined) state.availableBalance = Number(ctx.availableBalance || 0);
      if (ctx.usedMargin !== undefined) state.usedMargin = Number(ctx.usedMargin || 0);
      if (ctx.userEmail !== undefined) state.userEmail = String(ctx.userEmail || "");
      if (ctx.userUid && ctx.userUid !== state.userUid) {
        const prevUid = state.userUid;
        state.userUid = String(ctx.userUid);
        // [V4.1.19 PRO MULTI-GMAIL ISOLATION + BOM #267U P1-10 FIX]: Nếu đổi sang Gmail khác trên cùng trình duyệt -> TẮT NGAY Auto-PC2 & xóa sạch RAM/caps/equity phiên cũ!
        if (prevUid) {
          state.autoEnterEnabled = false;
          state.pc2MaxLeverage = Number(ctx.maxLeverage) > 0 ? Number(ctx.maxLeverage) : 5;
          state.pc2MaxOpenTrades = Number(ctx.maxOpenTrades) > 0 ? Number(ctx.maxOpenTrades) : 3;
          state.pc2MaxAtRisk = Math.max(0, Number(ctx.maxAtRiskPositions) || 0);
          state.pc2TradfiMaxOpen = Math.max(1, Number(ctx.tradfiMaxOpenTrades) || 1);
          state.pc2AtRiskCount = (ctx.atRiskCount !== undefined && ctx.atRiskCount !== null) ? Number(ctx.atRiskCount) : -1;
          state.pc2FreeRollCount = Number(ctx.freeRollCount || 0);
          state.accountEquity = Math.max(0, Number(ctx.equity) || 0);
          state.availableBalance = Math.max(0, Number(ctx.availableBalance) || 0);
          state.usedMargin = Math.max(0, Number(ctx.usedMargin) || 0);
          state.pc2NativeAuto = (ctx.signalProNativeAuto && typeof ctx.signalProNativeAuto === "object")
            ? {
                enabled: Boolean(ctx.signalProNativeAuto.enabled),
                min_score: Number(ctx.signalProNativeAuto.min_score || 6),
                min_power: Number(ctx.signalProNativeAuto.min_power || 75),
                side_filter: String(ctx.signalProNativeAuto.side_filter || "BOTH").toUpperCase(),
                leverage: Number(ctx.signalProNativeAuto.leverage || 5),
                margin_pct: Number(ctx.signalProNativeAuto.margin_pct || 3.0),
                skip_exhaustion_8: ctx.signalProNativeAuto.skip_exhaustion_8 !== false,
                last_status: String(ctx.signalProNativeAuto.last_status || ""),
                last_symbol: String(ctx.signalProNativeAuto.last_symbol || "")
              }
            : { enabled: false, min_score: 6, min_power: 75, side_filter: "BOTH", leverage: 5, margin_pct: 3.0, skip_exhaustion_8: true, last_status: "", last_symbol: "" };
          const chkAE = document.getElementById("spAutoEnterToggle");
          if (chkAE) chkAE.checked = Boolean(state.pc2NativeAuto.enabled);
          state.openPositions = Array.isArray(ctx.openPositions) ? ctx.openPositions : [];
          state.prevOpenPosKeys = new Set();
          state.hasSyncedPositionsOnce = false;
          state.pc2Audit = (ctx.signalProAudit && typeof ctx.signalProAudit === "object") ? ctx.signalProAudit : null;
          state.pc2TsJepa = (ctx.tsJepa && typeof ctx.tsJepa === "object") ? ctx.tsJepa : null;
          state.liquidityShield = (ctx.liquidityShield && typeof ctx.liquidityShield === "object") ? { ...ctx.liquidityShield } : { mode: "smart", in_weekend_window: false, ready: false, locked: false, breakout_unlocked: false, pct: 100.0, unlock_pct: 115, status_text: "" };
          state.manualJournal = (ctx.manualJournal && typeof ctx.manualJournal === "object") ? ctx.manualJournal : null;
          state.latestAlertBanner = null;
          state.lastAutoAckText = "🔒 Đã đổi tài khoản Gmail — tạm tắt Auto để bảo vệ API!";
          state.lastAutoEnterTs = new Map();
          state.ackedAlerts = new Map();
          renderAlertBanner();
          showPinToast("🔒 Đã chuyển tài khoản Gmail — tách riêng dữ liệu & tự tắt Auto-PC2 để bảo vệ API!");
        }
        loadPersistedUserPrefs();
        const selMS = document.getElementById("spMinScoreSelect");
        if (selMS) selMS.value = String(state.minScoreThreshold);
        const selMP = document.getElementById("spMinPowerSelect");
        if (selMP) selMP.value = String(state.minPowerThreshold);
        const selAS = document.getElementById("spAutoSideSelect");
        if (selAS) selAS.value = String(state.autoSideFilter);
        loadBellHistoryByUid(state.userUid);
        updateAutoStatusPill();
        if (state.activeTab) {
          renderVerificationLog();
          renderJepa3TierBadge();
          renderManualJournal();
          renderWatchlistBar();
        }
      }
      if ("equity" in ctx) {
        state.accountEquity = Math.max(0, Number(ctx.equity) || 0);
        updateQuickOrderPreview();
      }
      if ("manualJournal" in ctx) {
        state.manualJournal = (ctx.manualJournal && typeof ctx.manualJournal === "object") ? ctx.manualJournal : null;
        if (state.activeTab) renderManualJournal();
      }
      if (state.activeTab) renderWatchlistBar();
    }
  };
})();
