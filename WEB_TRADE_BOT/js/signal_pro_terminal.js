/**
 * TradeMatrix — Trung Tâm Phân Tích Tín Hiệu Chuyên Sâu (100% Tiếng Việt)
 * - Tách luồng hoàn toàn trên trình duyệt (Binance Futures Public WebSocket + Public API + Deribit Options cho BTC/ETH)
 * - 0% tải cho PC2, 0% nguy cơ IP Ban cho máy treo Bot Live
 * - Cách ly bảo mật theo đúng phiên Gmail đã xác thực (chỉ đọc dữ liệu Bot từ window._tmCloudContext của đúng UID)
 * - Tách bạch rõ ràng 2 phe: MUA (LONG) và BÁN (SHORT) với 6 tiêu chí Mốc Vàng riêng cho 4 phân lớp tài sản:
 *   1) ALTCOIN  2) MAJOR (BTC/ETH/SOL/BNB/XRP)  3) TRADFI 1x (Cổ phiếu/Hàng hóa)  4) TRADFI ETF 2x-3x
 */
(function () {
  "use strict";

  const FAPI_BASE = "https://fapi.binance.com";
  const WS_BASE = "wss://fstream.binance.com/stream?streams=";
  const DERIBIT_BASE = "https://www.deribit.com/api/v2/public";

  // ====== 1. PHÂN LỚP TÀI SẢN ĐỒNG BỘ 100% VỚI core/scanner.py & risk/risk_manager.py ======
  const MAJOR_BASES = new Set(["BTC", "ETH", "SOL", "BNB", "XRP"]);
  const CRYPTO_EXCLUSIONS = new Set(["ON", "BOT", "PENG", "ALU", "ALI"]);
  const ETF_3X_BASES = new Set([
    "SOXL", "SOXLB", "SOXS", "TQQQ", "SQQQ", "UPRO", "SPXU", "SPCX",
    "UDOW", "SDOW", "TNA", "TZA", "YINN", "YANG", "TECL", "TECS",
    "LABU", "LABD", "FAS", "FAZ", "KORU", "TMF"
  ]);
  const ETF_2X_BASES = new Set([
    "NVDL", "NVDD", "TSLL", "TSLS", "MSTU", "MSTX", "MSTZ", "CONL",
    "MUU", "MVLL", "SNXX", "SKUU", "SKDD", "UVXY", "BOIL", "KOLD",
    "NUGT", "DUST", "TBT", "CSOPSAMSUNG2L", "CSOPSKHYNIX2L"
  ]);
  const TRADFI_1X_BASES = new Set([
    "NVDA", "AMD", "AVGO", "ASML", "AMAT", "MU", "INTC", "MRVL", "TSM", "QCOM", "LRCX", "ARM", "SMCI",
    "QQQ", "AAPL", "MSFT", "AMZN", "GOOGL", "META", "NFLX", "PLTR", "CRM", "ORCL", "ADBE", "PANW", "CRWD",
    "MSTR", "COIN", "MARA", "TSLA", "RIVN", "BYD", "NIO", "SPY", "IWM", "BABA", "PDD", "HOOD", "JPM", "GS",
    "WMT", "COST", "KO", "MCD", "DIS", "NKE", "LLY", "NVO", "UNH", "XOM", "OXY", "CAT", "DELL",
    "XAU", "GOLD", "PAXG", "XAG", "SILVER", "XPT", "PLAT", "XPD", "PALL", "CL", "CRUDE", "OIL", "WTI",
    "BZ", "BRENT", "NATGAS", "NG", "COPPER", "HG", "URANIUM", "URA", "WHEAT", "CORN", "SOYBEAN", "COFFEE"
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
      if (p.endsWith(q) && p.length > q.length) {
        return p.slice(0, -q.length);
      }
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
    let base = extractBase(pair);
    if (!CRYPTO_EXCLUSIONS.has(base)) {
      const canonical = (!TRADFI_1X_BASES.has(base) && !ETF_3X_BASES.has(base) && base.endsWith("B") &&
        (TRADFI_1X_BASES.has(base.slice(0, -1)) || ETF_3X_BASES.has(base.slice(0, -1))))
        ? base.slice(0, -1) : base;
      if (ETF_3X_BASES.has(canonical) || ETF_2X_BASES.has(canonical)) {
        return "TRADFI_ETF_3X";
      }
      if (TRADFI_1X_BASES.has(canonical)) {
        return "TRADFI_1X";
      }
    }
    if (MAJOR_BASES.has(base)) return "MAJOR";
    return "ALTCOIN";
  }

  // ====== 2. BẢNG MỐC VÀNG THỰC NGHIỆM (TỪ 10,815 MẪU SHADOW + 2,869 LỆNH LIVE PC2) ======
  // Riêng từng phân lớp tài sản và tách bạch hoàn toàn cho 2 phe LONG (MUA) & SHORT (BÁN)
  const ASSET_PROFILES = {
    ALTCOIN: {
      key: "ALTCOIN",
      label: "ALTCOIN · Coin Biến Động Mạnh",
      shortBadge: "ALTCOIN",
      badgeClass: "bg-purple-500/15 text-purple-300 border-purple-500/35",
      note: "Chạy TP1 trung vị ~10 phút, kéo ngược cực nông (~0.04%–0.10%). Tuyệt đối tránh khi biên độ sóng < 1.6% hoặc BTC đang xả mạnh.",
      slPct: 2.20,
      scalpPct: 0.65,
      bePct: 0.85,
      tp1Pct: 2.20,
      maxChasePct: 0.45,
      maxSpreadPct: 0.08,
      LONG: {
        minAtrPct: 1.58,
        sweetAtrPct: 2.19,
        minRvol: 1.35,
        sweetRvol: 2.03,
        minAdx: 20,
        rsiMin: 38,
        rsiMax: 68,
        z15Min: -1.60,
        z15Max: 1.45,
        maxUpperWick: 35,
        minTakerPct: 58,
        hint: "Đẹp nhất khi sóng đủ rộng (≥1.6%), dòng tiền gấp ≥1.35 lần trung bình, nến xanh thân gọn không rút râu trên dài."
      },
      SHORT: {
        minAtrPct: 1.70,
        sweetAtrPct: 2.44,
        minRvol: 1.25,
        sweetRvol: 1.74,
        minAdx: 22,
        rsiMin: 35,
        rsiMax: 72,
        z15Min: -1.30,
        z15Max: 1.35,
        maxLowerWick: 30,
        minTakerPct: 58,
        hint: "Đẹp nhất khi giá kiệt sức hoặc vỡ đáy ngắn, râu dưới < 30% (chưa có lực bắt đáy) và phe bán chủ động ép mạnh."
      }
    },
    MAJOR: {
      key: "MAJOR",
      label: "MAJOR · Coin Lớn (BTC / ETH / SOL / BNB / XRP)",
      shortBadge: "COIN LỚN",
      badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/35",
      note: "Coin lớn cần xu hướng rõ (ADX mạnh). Đặc biệt: BÁN (SHORT) coin lớn chỉ thắng nhanh khi giá ĐÃ GÃY DƯỚI VWAP & RSI ≤ 52, cấm chặn đầu nến bơm!",
      slPct: 1.45,
      scalpPct: 0.50,
      bePct: 0.85,
      tp1Pct: 1.55,
      maxChasePct: 0.35,
      maxSpreadPct: 0.04,
      LONG: {
        minAtrPct: 0.75,
        sweetAtrPct: 1.12,
        minRvol: 1.15,
        sweetRvol: 1.46,
        minAdx: 24,
        rsiMin: 28,
        rsiMax: 62,
        z15Min: -1.65,
        z15Max: 0.45,
        maxUpperWick: 32,
        minTakerPct: 57,
        hint: "Đẹp nhất khi hồi về gần/dưới VWAP rồi bật lên kèm lực mua chủ động và xu hướng ADX rõ nét."
      },
      SHORT: {
        minAtrPct: 0.85,
        sweetAtrPct: 1.03,
        minRvol: 1.20,
        sweetRvol: 1.60,
        minAdx: 24,
        rsiMin: 22,
        rsiMax: 52,
        z15Min: -2.20,
        z15Max: -0.15,
        maxUpperWick: 35,
        maxLowerWick: 38,
        minTakerPct: 57,
        hint: "Luật lịch sử Coin Lớn: Bán thuận đà khi giá ĐÃ NẰM DƯỚI VWAP, RSI ≤ 52, râu trên gọn (không bắt đỉnh cản tàu!)."
      }
    },
    TRADFI_1X: {
      key: "TRADFI_1X",
      label: "CỔ PHIẾU / HÀNG HÓA MỸ 1x (TradFi)",
      shortBadge: "TRADFI 1x",
      badgeClass: "bg-cyan-500/15 text-cyan-300 border-cyan-500/35",
      note: "Lệnh thắng nhanh ở Cổ phiếu/Hàng hóa có biên độ sóng gấp 2.5× lệnh lỗ! MUA bắt buộc giá NẰM TRÊN VWAP (không bắt dao rơi).",
      slPct: 1.55,
      scalpPct: 0.55,
      bePct: 0.85,
      tp1Pct: 1.60,
      maxChasePct: 0.40,
      maxSpreadPct: 0.06,
      LONG: {
        minAtrPct: 0.55,
        sweetAtrPct: 1.33,
        minRvol: 1.00,
        sweetRvol: 1.66,
        minAdx: 17,
        rsiMin: 45,
        rsiMax: 68,
        z15Min: 0.00,
        z15Max: 1.85,
        maxUpperWick: 33,
        minTakerPct: 56,
        hint: "Luật lịch sử TradFi: Chỉ MUA khi giá nằm TRÊN giá trung bình VWAP và sóng đủ mạnh (≥0.55%)."
      },
      SHORT: {
        minAtrPct: 0.94,
        sweetAtrPct: 1.64,
        minRvol: 1.35,
        sweetRvol: 1.76,
        minAdx: 18,
        rsiMin: 32,
        rsiMax: 68,
        z15Min: -1.80,
        z15Max: 0.10,
        maxLowerWick: 32,
        minTakerPct: 56,
        hint: "Chỉ BÁN khi giá nằm DƯỚI VWAP, khối lượng ≥ 1.35x và biên độ sóng ≥ 0.94%."
      }
    },
    TRADFI_ETF_3X: {
      key: "TRADFI_ETF_3X",
      label: "ETF ĐÒN BẨY 2x–3x (Biến Động Siêu Mạnh)",
      shortBadge: "ETF 2x–3x",
      badgeClass: "bg-orange-500/15 text-orange-300 border-orange-500/35",
      note: "Biên độ rất lớn, cần khối lượng thật ≥ 1.2x–2.3x và thân nến sạch. Bắt buộc SL rộng 2.5%–3.5% (cấm đặt SL chật 1.5%).",
      slPct: 2.90,
      scalpPct: 0.90,
      bePct: 1.15,
      tp1Pct: 2.80,
      maxChasePct: 0.55,
      maxSpreadPct: 0.10,
      LONG: {
        minAtrPct: 1.85,
        sweetAtrPct: 1.95,
        minRvol: 1.20,
        sweetRvol: 2.28,
        minAdx: 17,
        rsiMin: 40,
        rsiMax: 64,
        z15Min: -0.60,
        z15Max: 1.80,
        maxUpperWick: 30,
        minTakerPct: 57,
        hint: "Cần nến xanh thân sạch (râu trên ≤ 30%) và lực tiền đổ vào mạnh."
      },
      SHORT: {
        minAtrPct: 2.10,
        sweetAtrPct: 2.30,
        minRvol: 1.10,
        sweetRvol: 1.45,
        minAdx: 18,
        rsiMin: 35,
        rsiMax: 58,
        z15Min: -1.80,
        z15Max: 0.30,
        maxLowerWick: 35,
        minTakerPct: 57,
        hint: "Cần nến đỏ thân sạch (râu dưới ≤ 35%), tránh bán khi lực đỡ đáy lớn."
      }
    }
  };

  // ====== 3. TRẠNG THÁI RUNTIME (TÁCH LUỒNG HOÀN TOÀN) ======
  const state = {
    initialized: false,
    activeTab: false,
    symbol: "BTCUSDT",
    timeframe: "1m",
    soundEnabled: true,
    customWatchlist: ["BTCUSDT", "ETHUSDT"],
    radarCandidates: [],
    openPositions: [],
    autoAdoptEnabled: false,
    botRunning: false,

    // Dữ liệu giá & nến của cặp đang mở
    klines1m: [],
    klines5m: [],
    klines15m: [],
    klines1h: [],
    trades60s: [], // {t, qty, quoteQty, isBuyerMaker, price}
    cvdSeries1m: new Map(), // timeSec -> deltaQuote
    orderbook: { bids: [], asks: [], bestBid: 0, bestAsk: 0, prevTopBidWall: null, prevTopAskWall: null, wallEvent: "" },
    fundingRate: 0,
    nextFundingTime: 0,
    markPrice: 0,
    oiCurrent: 0,
    oiChange5mPct: 0,
    oiPrice5mPct: 0,
    optionsLevels: null, // Chỉ có thật cho BTC / ETH từ Deribit
    streamStatus: "Đang chờ kết nối...",
    unsupportedSymbol: false,

    // Nhịp BTC dẫn đường
    btc: { price: 0, chg1m: 0, chg15m: 0, klines1m: [] },

    // Mini-watchlist chấm điểm chạy ngầm (4-6 mã)
    watchScores: new Map(), // pair -> {price, chgPct, longScore, shortScore, assetBadge, readySide, updatedAt}
    lastAlertTs: new Map(), // "PAIR:SIDE" -> ts

    // WebSockets & Timers
    mainWs: null,
    btcWs: null,
    watchWs: null,
    pollTimer: null,
    uiTimer: null,
    watchPollTimer: null,

    // Biểu đồ Lightweight Charts
    chart: null,
    candleSeries: null,
    vwapSeries: null,
    vwapUpperSeries: null,
    vwapLowerSeries: null,
    ema20Series: null,
    ema50Series: null,
    priceLines: [],
    cvdChart: null,
    volSeries: null,
    cvdLineSeries: null,
    resizeObserver: null
  };

  // ====== 4. TIỆN ÍCH TOÁN HỌC & CHỈ BÁO ======
  function fmtPrice(p) {
    const n = Number(p);
    if (!Number.isFinite(n) || n <= 0) return "--";
    if (n >= 1000) return n.toFixed(2);
    if (n >= 10) return n.toFixed(3);
    if (n >= 1) return n.toFixed(4);
    if (n >= 0.01) return n.toFixed(5);
    return n.toFixed(6);
  }

  function fmtCompactUsd(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return "--";
    const abs = Math.abs(n);
    const sign = n < 0 ? "-" : "";
    if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)} tỷ $`;
    if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)} triệu $`;
    if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)}K $`;
    return `${sign}${abs.toFixed(0)} $`;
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
    const rs = avgGain / avgLoss;
    return 100 - 100 / (1 + rs);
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
    const lastClose = klines[klines.length - 1].close || 1;
    return (atr / lastClose) * 100;
  }

  function calcADX(klines, period = 14) {
    if (klines.length < period * 2 + 2) return 20;
    const tr = [], plusDM = [], minusDM = [];
    for (let i = 1; i < klines.length; i++) {
      const cur = klines[i], prev = klines[i - 1];
      const up = cur.high - prev.high;
      const down = prev.low - cur.low;
      plusDM.push(up > down && up > 0 ? up : 0);
      minusDM.push(down > up && down > 0 ? down : 0);
      tr.push(Math.max(cur.high - cur.low, Math.abs(cur.high - prev.close), Math.abs(cur.low - prev.close)));
    }
    let smTR = tr.slice(0, period).reduce((a, b) => a + b, 0);
    let smP = plusDM.slice(0, period).reduce((a, b) => a + b, 0);
    let smM = minusDM.slice(0, period).reduce((a, b) => a + b, 0);
    const dxs = [];
    for (let i = period; i < tr.length; i++) {
      smTR = smTR - smTR / period + tr[i];
      smP = smP - smP / period + plusDM[i];
      smM = smM - smM / period + minusDM[i];
      const pdi = smTR > 0 ? (100 * smP) / smTR : 0;
      const mdi = smTR > 0 ? (100 * smM) / smTR : 0;
      const sum = pdi + mdi;
      dxs.push(sum > 0 ? (100 * Math.abs(pdi - mdi)) / sum : 0);
    }
    if (!dxs.length) return 20;
    const recent = dxs.slice(-period);
    return recent.reduce((a, b) => a + b, 0) / recent.length;
  }

  function calcRollingVWAP(klines, windowSize = 48) {
    // Trả về mảng {time, vwap, upper, lower, z}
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
        upper: vwap + 1.5 * std,
        lower: vwap - 1.5 * std,
        std,
        z
      });
    }
    return result;
  }

  function calcRVol(klines, lookback = 20) {
    if (klines.length < lookback + 2) return 1.0;
    const last = klines[klines.length - 1];
    const prevSlice = klines.slice(-lookback - 1, -1);
    const avgVol = prevSlice.reduce((s, c) => s + (c.volume || 0), 0) / prevSlice.length;
    if (avgVol <= 0) return 1.0;
    // Dùng nến đã đóng gần nhất nếu nến đang chạy chưa đi hết 35% thời gian
    const prevClosed = klines[klines.length - 2];
    const curRatio = (last.volume || 0) / avgVol;
    const closedRatio = (prevClosed.volume || 0) / avgVol;
    return Math.max(curRatio, closedRatio * 0.92);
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

  function playSignalBell(side) {
    if (!state.soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = side === "LONG" ? [659.25, 880, 1046.5] : [587.33, 440, 349.23];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        const start = ctx.currentTime + i * 0.11;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.3);
      });
    } catch (_) {}
  }

  // ====== 5. BỘ MÁY PHÂN TÍCH CHUYÊN SÂU 2 PHE ĐỘC LẬP (LONG vs SHORT) ======
  function computeFullAnalysis() {
    const k1m = state.klines1m;
    const k15m = state.klines15m;
    const assetKey = classifyAsset(state.symbol);
    const profile = ASSET_PROFILES[assetKey] || ASSET_PROFILES.ALTCOIN;

    if (!k1m.length || !k15m.length) {
      return null;
    }

    const last1m = k1m[k1m.length - 1];
    const prev1m = k1m[k1m.length - 2] || last1m;
    const last15m = k15m[k15m.length - 1];
    const prev15m = k15m[k15m.length - 2] || last15m;
    const price = state.markPrice || last1m.close;

    const closes15 = k15m.map(c => c.close);
    const ema20_15 = calcEMA(closes15, 20);
    const ema50_15 = calcEMA(closes15, 50);
    const vwap15Arr = calcRollingVWAP(k15m, 48);
    const vwap15Cur = vwap15Arr[vwap15Arr.length - 1] || { vwap: price, z: 0, upper: price, lower: price };

    const closes1m = k1m.map(c => c.close);
    const ema20_1m = calcEMA(closes1m, 20);
    const lastEma20_1m = ema20_1m[ema20_1m.length - 1] || price;
    const lastEma20_15 = ema20_15[ema20_15.length - 1] || price;
    const lastEma50_15 = ema50_15[ema50_15.length - 1] || price;

    const atr15 = calcATRPct(k15m, 14);
    const rvol15 = calcRVol(k15m, 20);
    const rvol1m = calcRVol(k1m, 20);
    const adx15 = calcADX(k15m, 14);
    const rsi15 = calcRSI(closes15, 14);

    // Râu nến 15m đã đóng gần nhất & 1m hiện tại
    const w15 = calcWicks(prev15m);
    const w1m = calcWicks(prev1m);
    const isTwinWick = (w15.uw >= 28 && w15.lw >= 28);

    // Dòng tiền chủ động Taker 60 giây gần nhất
    const nowMs = Date.now();
    state.trades60s = state.trades60s.filter(t => nowMs - t.t <= 60000);
    let buyQuote = 0, sellQuote = 0;
    for (const tr of state.trades60s) {
      if (tr.isBuyerMaker) sellQuote += tr.quoteQty;
      else buyQuote += tr.quoteQty;
    }
    const totalFlow = buyQuote + sellQuote;
    const takerBuyPct = totalFlow > 0 ? (buyQuote / totalFlow) * 100 : 50;
    const takerSellPct = 100 - takerBuyPct;
    const netDelta60s = buyQuote - sellQuote;

    // Phân kỳ Giá vs CVD (Cá mập gom/xả ẩn trên 12 nến M1 gần nhất)
    let bullAbsorption = false;
    let bearAbsorption = false;
    let absorptionText = "Chưa có dấu hiệu cá mập gom/xả ẩn";
    if (k1m.length >= 16) {
      const recent12 = k1m.slice(-12);
      const halfA = recent12.slice(0, 6);
      const halfB = recent12.slice(6);
      const lowA = Math.min(...halfA.map(c => c.low));
      const lowB = Math.min(...halfB.map(c => c.low));
      const highA = Math.max(...halfA.map(c => c.high));
      const highB = Math.max(...halfB.map(c => c.high));
      const cvdSum = (arr) => arr.reduce((s, c) => s + (state.cvdSeries1m.get(c.time) || ((c.close >= c.open ? 1 : -1) * (c.quoteVol || c.volume * c.close) * 0.25)), 0);
      const cvdA = cvdSum(halfA);
      const cvdB = cvdSum(halfB);
      if (lowB < lowA && cvdB > cvdA && cvdB > 0) {
        bullAbsorption = true;
        absorptionText = "🟢 PHÁT HIỆN CÁ MẬP GOM ẨN: Giá ép xuống đáy mới nhưng dòng tiền mua âm thầm tăng mạnh!";
      } else if (highB > highA && cvdB < cvdA && cvdB < 0) {
        bearAbsorption = true;
        absorptionText = "🔴 PHÁT HIỆN CÁ MẬP XẢ ẨN: Giá rướn lên đỉnh mới nhưng lực bán ngầm đè ngược mạnh!";
      }
    }

    // Quét thanh khoản đỉnh/đáy 20 nến 1m (SFP) & Phá vỡ 10 nến 1m (Brk10)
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

    // Đỉnh/Đáy 1H gần nhất (vùng thanh khoản lớn)
    const look1h = state.klines1h.slice(-24);
    const pdh = look1h.length ? Math.max(...look1h.map(c => c.high)) : swingHigh20;
    const pdl = look1h.length ? Math.min(...look1h.map(c => c.low)) : swingLow20;

    // Orderbook L20 Imbalance + Spread + Tường lớn nhất
    const ob = state.orderbook;
    const bidSum = ob.bids.reduce((s, x) => s + x[0] * x[1], 0);
    const askSum = ob.asks.reduce((s, x) => s + x[0] * x[1], 0);
    const obTotal = bidSum + askSum;
    const obBidPct = obTotal > 0 ? (bidSum / obTotal) * 100 : 50;
    const spreadPct = (ob.bestBid > 0 && ob.bestAsk > 0) ? ((ob.bestAsk - ob.bestBid) / ob.bestBid) * 100 : 0;
    const topBidWall = ob.bids.length ? ob.bids.reduce((m, x) => (x[0] * x[1] > m.usd ? { price: x[0], usd: x[0] * x[1] } : m), { price: 0, usd: 0 }) : { price: 0, usd: 0 };
    const topAskWall = ob.asks.length ? ob.asks.reduce((m, x) => (x[0] * x[1] > m.usd ? { price: x[0], usd: x[0] * x[1] } : m), { price: 0, usd: 0 }) : { price: 0, usd: 0 };

    // Ma trận 4 Góc Phần Tư OI x Giá (Tiếng Việt dễ hiểu)
    const oiChg = state.oiChange5mPct;
    const p5Chg = state.oiPrice5mPct;
    let oiQuadrant = { code: "NEUTRAL", label: "Dòng tiền hợp đồng ổn định", favor: "NONE", detail: "Chưa có đột biến hợp đồng mở 5 phút qua." };
    if (p5Chg >= 0.08 && oiChg >= 0.12) {
      oiQuadrant = { code: "NEW_LONG", label: "🟢 Tiền mới bơm vào MUA thật", favor: "LONG", detail: `Giá tăng +${p5Chg.toFixed(2)}% kèm hợp đồng mở tăng +${oiChg.toFixed(2)}%. Đà tăng có lực đỡ thật.` };
    } else if (p5Chg >= 0.08 && oiChg <= -0.12) {
      oiQuadrant = { code: "SHORT_COVER", label: "⚠️ Kéo rỗng do đóng lệnh Bán (sắp hụt hơi)", favor: "SHORT", detail: `Giá tăng +${p5Chg.toFixed(2)}% nhưng hợp đồng mở giảm ${oiChg.toFixed(2)}%. Cẩn thận mua đuổi đỉnh — dễ quay đầu giảm.` };
    } else if (p5Chg <= -0.08 && oiChg >= 0.12) {
      oiQuadrant = { code: "NEW_SHORT", label: "🔴 Tiền mới bơm vào BÁN đè thật", favor: "SHORT", detail: `Giá giảm ${p5Chg.toFixed(2)}% kèm hợp đồng mở tăng +${oiChg.toFixed(2)}%. Phe bán đang tấn công quyết liệt.` };
    } else if (p5Chg <= -0.08 && oiChg <= -0.12) {
      oiQuadrant = { code: "LONG_FLUSH", label: "⚡ Vừa quét sạch cắt lỗ Mua (dễ bật hồi)", favor: "LONG", detail: `Giá giảm ${p5Chg.toFixed(2)}% và hợp đồng mở tụt ${oiChg.toFixed(2)}%. Áp lực bán cưỡng bức sắp cạn.` };
    }

    // Nhịp BTC dẫn đường & Sức mạnh tương đối (RS)
    const symChg15m = k15m.length >= 2 ? ((price - prev15m.open) / Math.max(prev15m.open, 1e-12)) * 100 : 0;
    const btc1m = state.btc.chg1m;
    const btc15m = state.btc.chg15m;
    const isBtcPair = extractBase(state.symbol) === "BTC";
    const btcDumpDanger = !isBtcPair && assetKey !== "TRADFI_1X" && assetKey !== "TRADFI_ETF_3X" && (btc1m <= -0.25 || btc15m <= -0.95);
    const btcPumpDanger = !isBtcPair && assetKey !== "TRADFI_1X" && assetKey !== "TRADFI_ETF_3X" && (btc1m >= 0.25 || btc15m >= 0.95);
    const relStrength = symChg15m - btc15m;

    // Khoảng cách đuổi giá so với EMA20 1m / VWAP
    const chaseLongPct = ((price - Math.min(lastEma20_1m, vwap15Cur.vwap)) / Math.max(price, 1e-12)) * 100;
    const chaseShortPct = ((Math.max(lastEma20_1m, vwap15Cur.vwap) - price) / Math.max(price, 1e-12)) * 100;
    const chaseLongSafe = chaseLongPct <= profile.maxChasePct * 1.45;
    const chaseShortSafe = chaseShortPct <= profile.maxChasePct * 1.45;

    // Thời gian còn lại đến giờ Funding
    const msToFunding = state.nextFundingTime > 0 ? Math.max(0, state.nextFundingTime - nowMs) : 99999999;
    const fundingWindowDanger = msToFunding <= 10 * 60 * 1000;
    const fundingPct = state.fundingRate * 100;
    const fundingTooHotLong = fundingPct >= 0.05;
    const fundingTooHotShort = fundingPct <= -0.05;

    // Tìm thông tin cặp này từ Não Bot PC2 (nếu nằm trong TOP 1..4 hoặc Vị thế mở)
    const cleanTarget = normalizePair(state.symbol);
    const botRadar = (state.radarCandidates || []).find(c => normalizePair(c.symbol) === cleanTarget) || null;
    const botPos = (state.openPositions || []).find(p => normalizePair(p.symbol) === cleanTarget) || null;

    // ====== CHẤM ĐIỂM ĐỘC LẬP 6 TIÊU CHÍ CHO PHE MUA (LONG) ======
    const pL = profile.LONG;
    const longChecks = [
      {
        title: "1. Độ mạnh sóng (Biên độ 15p)",
        pass: atr15 >= pL.minAtrPct,
        curText: `${atr15.toFixed(2)}%`,
        reqText: `Cần ≥ ${pL.minAtrPct.toFixed(2)}%`,
        explain: atr15 >= pL.minAtrPct ? "Sóng đủ rộng để vào là chạy nhanh." : "Sóng còn hẹp, dễ đi ngang dính cắt lỗ."
      },
      {
        title: "2. Lực tiền vào (Khối lượng)",
        pass: rvol15 >= pL.minRvol || rvol1m >= Math.max(1.5, pL.minRvol),
        curText: `${rvol15.toFixed(2)}x`,
        reqText: `Cần ≥ ${pL.minRvol.toFixed(2)}x`,
        explain: (rvol15 >= pL.minRvol) ? "Tiền đang đổ vào rõ rệt." : "Khối lượng còn mỏng, thiếu lực đẩy."
      },
      {
        title: "3. Vị trí giá & Xu hướng chuẩn phân lớp",
        pass: (
          vwap15Cur.z >= pL.z15Min &&
          vwap15Cur.z <= pL.z15Max &&
          rsi15 >= pL.rsiMin &&
          rsi15 <= pL.rsiMax &&
          (assetKey !== "MAJOR" || adx15 >= pL.minAdx || price >= vwap15Cur.vwap) &&
          (assetKey !== "TRADFI_1X" || price >= vwap15Cur.vwap)
        ),
        curText: `${price >= vwap15Cur.vwap ? "Trên" : "Dưới"} VWAP (${vwap15Cur.z >= 0 ? "+" : ""}${vwap15Cur.z.toFixed(2)}σ) · RSI ${rsi15.toFixed(0)}`,
        reqText: assetKey === "TRADFI_1X" ? "Bắt buộc TRÊN VWAP" : `RSI ${pL.rsiMin}–${pL.rsiMax}`,
        explain: price >= lastEma50_15 ? "Cấu trúc giá thuận cho nhịp tăng." : "Giá đang yếu hoặc nằm sai vùng chuẩn phân lớp."
      },
      {
        title: "4. Dòng tiền Mua chủ động & Gom ẩn",
        pass: takerBuyPct >= pL.minTakerPct || bullAbsorption || obBidPct >= 58,
        curText: `Mua chủ động ${takerBuyPct.toFixed(0)}% · Sổ đỡ ${obBidPct.toFixed(0)}%`,
        reqText: `Cần ≥ ${pL.minTakerPct}% hoặc Gom ẩn`,
        explain: bullAbsorption ? "Có dấu hiệu cá mập âm thầm gom đáy!" : (takerBuyPct >= pL.minTakerPct ? "Phe Mua đang chủ động khớp lệnh lên." : "Phe Mua chưa áp đảo trong 60 giây qua.")
      },
      {
        title: "5. Tiền hợp đồng mới & Nhịp BTC",
        pass: !btcDumpDanger && !fundingTooHotLong && oiQuadrant.code !== "SHORT_COVER",
        curText: isBtcPair ? oiQuadrant.label : `BTC 15p: ${btc15m >= 0 ? "+" : ""}${btc15m.toFixed(2)}%`,
        reqText: "BTC không xả · OI không kéo rỗng",
        explain: btcDumpDanger ? "CẢNH BÁO: BTC đang xả mạnh, rất nguy hiểm khi Mua!" : (oiQuadrant.code === "SHORT_COVER" ? "Đà tăng do đóng lệnh Bán cũ, dễ hụt hơi." : "Bối cảnh BTC và dòng tiền phái sinh an toàn.")
      },
      {
        title: "6. Cò nến 1 phút (M1) & Không đuổi giá",
        pass: (
          (sfpBull || brk10Long || (last1m.close > last1m.open && last1m.close >= lastEma20_1m && w1m.uw <= pL.maxUpperWick))
          && !isTwinWick && chaseLongSafe && spreadPct <= profile.maxSpreadPct
        ),
        curText: sfpBull ? "Quét đáy quay đầu ✓" : (brk10Long ? "Phá đỉnh 10 nến M1 ✓" : `Râu trên ${w1m.uw.toFixed(0)}%`),
        reqText: `Râu trên ≤ ${pL.maxUpperWick}% · Không đuổi`,
        explain: !chaseLongSafe ? "Giá đã chạy xa quá mức, chờ nhịp hồi nhẹ rồi vào." : (isTwinWick ? "Nến 15p đang quét râu 2 đầu!" : "Nến 1 phút gọn sạch, đủ điều kiện bóp cò.")
      }
    ];

    // ====== CHẤM ĐIỂM ĐỘC LẬP 6 TIÊU CHÍ CHO PHE BÁN (SHORT) ======
    const pS = profile.SHORT;
    const shortChecks = [
      {
        title: "1. Độ mạnh sóng (Biên độ 15p)",
        pass: atr15 >= pS.minAtrPct,
        curText: `${atr15.toFixed(2)}%`,
        reqText: `Cần ≥ ${pS.minAtrPct.toFixed(2)}%`,
        explain: atr15 >= pS.minAtrPct ? "Sóng đủ biên độ để rớt nhanh về TP1." : "Biên độ quá hẹp, dễ bị giật lên cắt lỗ."
      },
      {
        title: "2. Lực xả vào (Khối lượng)",
        pass: rvol15 >= pS.minRvol || rvol1m >= Math.max(1.5, pS.minRvol),
        curText: `${rvol15.toFixed(2)}x`,
        reqText: `Cần ≥ ${pS.minRvol.toFixed(2)}x`,
        explain: (rvol15 >= pS.minRvol) ? "Khối lượng xả đang đủ lớn." : "Chưa thấy lực xả rõ ràng."
      },
      {
        title: "3. Vị trí giá & Xu hướng chuẩn phân lớp",
        pass: (
          vwap15Cur.z >= pS.z15Min &&
          vwap15Cur.z <= pS.z15Max &&
          rsi15 >= pS.rsiMin &&
          rsi15 <= pS.rsiMax &&
          (assetKey !== "MAJOR" || (price <= vwap15Cur.vwap && rsi15 <= 52 && w15.uw <= 38)) &&
          (assetKey !== "TRADFI_1X" || price <= vwap15Cur.vwap * 1.001)
        ),
        curText: `${price <= vwap15Cur.vwap ? "Dưới" : "Trên"} VWAP (${vwap15Cur.z >= 0 ? "+" : ""}${vwap15Cur.z.toFixed(2)}σ) · RSI ${rsi15.toFixed(0)}`,
        reqText: assetKey === "MAJOR" ? "Bắt buộc DƯỚI VWAP · RSI ≤ 52" : `RSI ${pS.rsiMin}–${pS.rsiMax}`,
        explain: (assetKey === "MAJOR" && price > vwap15Cur.vwap) ? "Coin lớn đang trên VWAP — cấm bán chặn tàu!" : "Vị trí giá phù hợp cho nhịp giảm."
      },
      {
        title: "4. Dòng tiền Bán chủ động & Xả ẩn",
        pass: takerSellPct >= pS.minTakerPct || bearAbsorption || (100 - obBidPct) >= 58,
        curText: `Bán chủ động ${takerSellPct.toFixed(0)}% · Sổ chặn ${(100 - obBidPct).toFixed(0)}%`,
        reqText: `Cần ≥ ${pS.minTakerPct}% hoặc Xả ẩn`,
        explain: bearAbsorption ? "Phát hiện cá mập đang xả hàng ngầm trên đỉnh!" : (takerSellPct >= pS.minTakerPct ? "Phe Bán đang chủ động đạp giá xuống." : "Phe Bán chưa áp đảo trong 60 giây qua.")
      },
      {
        title: "5. Tiền hợp đồng mới & Nhịp BTC",
        pass: !btcPumpDanger && !fundingTooHotShort && oiQuadrant.code !== "LONG_FLUSH",
        curText: isBtcPair ? oiQuadrant.label : `BTC 15p: ${btc15m >= 0 ? "+" : ""}${btc15m.toFixed(2)}%`,
        reqText: "BTC không bơm mạnh · Chưa cạn lực bán",
        explain: btcPumpDanger ? "CẢNH BÁO: BTC đang kéo mạnh lên, cấm Bán ngược sóng!" : (oiQuadrant.code === "LONG_FLUSH" ? "Vừa quét xong cắt lỗ Mua, dễ bật ngược." : "Bối cảnh BTC và hợp đồng phái sinh ủng hộ phe Bán.")
      },
      {
        title: "6. Cò nến 1 phút (M1) & Không đuổi giá",
        pass: (
          (sfpBear || brk10Short || (last1m.close < last1m.open && last1m.close <= lastEma20_1m && w1m.lw <= (pS.maxLowerWick || 32)))
          && !isTwinWick && chaseShortSafe && spreadPct <= profile.maxSpreadPct
        ),
        curText: sfpBear ? "Quét đỉnh quay đầu ✓" : (brk10Short ? "Thủng đáy 10 nến M1 ✓" : `Râu dưới ${w1m.lw.toFixed(0)}%`),
        reqText: `Râu dưới ≤ ${pS.maxLowerWick || 32}% · Không đuổi`,
        explain: !chaseShortSafe ? "Giá đã rớt quá xa điểm chuẩn, dễ gặp nhịp hồi giật." : (isTwinWick ? "Nến 15p đang quét râu 2 đầu!" : "Nến 1 phút xác nhận bán đẹp, không vướng lực rút chân.")
      }
    ];

    const longScore = longChecks.filter(x => x.pass).length;
    const shortScore = shortChecks.filter(x => x.pass).length;

    // Tính cân bằng sức mạnh tổng hợp 0..100 cho Thanh Cán Cân Long - Short
    let bullPower = 50;
    bullPower += (takerBuyPct - 50) * 0.45;
    bullPower += (obBidPct - 50) * 0.25;
    bullPower += (longScore - shortScore) * 5.5;
    if (bullAbsorption) bullPower += 8;
    if (bearAbsorption) bullPower -= 8;
    if (price > lastEma20_15 && lastEma20_15 > lastEma50_15) bullPower += 5;
    if (price < lastEma20_15 && lastEma20_15 < lastEma50_15) bullPower -= 5;
    bullPower = Math.max(5, Math.min(95, Math.round(bullPower)));
    const bearPower = 100 - bullPower;

    // Đèn Đỏ Bẫy Cứng (chỉ hiện khi có nguy hiểm thực tế)
    const redTraps = [];
    if (isTwinWick) {
      redTraps.push({ icon: "⚠️", title: "Bẫy Quét Râu 2 Đầu (15 phút)", desc: `Râu trên ${w15.uw.toFixed(0)}% và râu dưới ${w15.lw.toFixed(0)}% — sàn đang quét cắt lỗ cả 2 phe, nên đứng ngoài!` });
    }
    if (btcDumpDanger) {
      redTraps.push({ icon: "🔻", title: "BTC Đang Xả Mạnh", desc: `BTC 1p: ${btc1m.toFixed(2)}% · 15p: ${btc15m.toFixed(2)}% — KHÔNG nên Mua đuổi Altcoin ngược bão BTC.` });
    }
    if (btcPumpDanger) {
      redTraps.push({ icon: "🚀", title: "BTC Đang Kéo Bơm Mạnh", desc: `BTC 1p: +${btc1m.toFixed(2)}% · 15p: +${btc15m.toFixed(2)}% — KHÔNG nên Bán khống Altcoin cản tàu.` });
    }
    if (fundingWindowDanger) {
      redTraps.push({ icon: "⏰", title: "Sắp Đến Giờ Quyết Toán Funding (< 10 phút)", desc: "10 phút quanh giờ Funding rất hay giật râu mạnh 2 đầu, cẩn thận khi bấm lệnh." });
    }
    if (fundingTooHotLong) {
      redTraps.push({ icon: "🔥", title: "Phe Mua Quá Đông (Funding Dương Cao)", desc: `Funding +${fundingPct.toFixed(3)}% — rủi ro quét mạnh xuống để thanh lý phe Mua.` });
    } else if (fundingTooHotShort) {
      redTraps.push({ icon: "🔥", title: "Phe Bán Quá Đông (Funding Âm Sâu)", desc: `Funding ${fundingPct.toFixed(3)}% — rủi ro kéo giật lên (Short Squeeze).` });
    }
    if (spreadPct > profile.maxSpreadPct) {
      redTraps.push({ icon: "📏", title: "Chênh Lệch Giá Mua/Bán Quá Rộng", desc: `Spread ${spreadPct.toFixed(3)}% (ngưỡng an toàn ≤ ${profile.maxSpreadPct}%) — bấm Market sẽ bị trượt giá lỗ ngay.` });
    }
    if (!chaseLongSafe && longScore >= 4) {
      redTraps.push({ icon: "🏃", title: "Giá Đã Chạy Xa Điểm Mua Chuẩn", desc: `Giá đang cao hơn vùng chuẩn +${chaseLongPct.toFixed(2)}% — tránh FOMO đuổi đỉnh.` });
    }
    if (!chaseShortSafe && shortScore >= 4) {
      redTraps.push({ icon: "🏃", title: "Giá Đã Rớt Xa Điểm Bán Chuẩn", desc: `Giá đang thấp hơn vùng chuẩn -${chaseShortPct.toFixed(2)}% — tránh bán đuổi đáy.` });
    }
    if (ob.wallEvent) {
      redTraps.push({ icon: "🧱", title: "Biến Động Tường Sổ Lệnh Lớn", desc: ob.wallEvent });
    }

    // Gợi ý mức giá Kế Hoạch Vào Lệnh Nhanh cho CẢ 2 PHE
    const longPlan = {
      entry: price,
      sl: price * (1 - profile.slPct / 100),
      scalp: price * (1 + profile.scalpPct / 100),
      be: price * (1 + profile.bePct / 100),
      tp1: price * (1 + profile.tp1Pct / 100)
    };
    const shortPlan = {
      entry: price,
      sl: price * (1 + profile.slPct / 100),
      scalp: price * (1 - profile.scalpPct / 100),
      be: price * (1 - profile.bePct / 100),
      tp1: price * (1 - profile.tp1Pct / 100)
    };

    // Kiểm tra báo chuông nếu chạm 6/6 và không có bẫy Twin-Wick
    if (!isTwinWick) {
      if (longScore === 6 && shortScore <= 3) triggerAlertIfNeeded(cleanTarget, "LONG");
      else if (shortScore === 6 && longScore <= 3) triggerAlertIfNeeded(cleanTarget, "SHORT");
    }

    return {
      symbol: cleanTarget,
      displaySymbol: formatDisplayPair(cleanTarget),
      assetKey,
      profile,
      price,
      atr15,
      rvol15,
      rvol1m,
      adx15,
      rsi15,
      vwap15: vwap15Cur.vwap,
      vwapZ: vwap15Cur.z,
      pdh,
      pdl,
      topBidWall,
      topAskWall,
      spreadPct,
      takerBuyPct,
      takerSellPct,
      netDelta60s,
      obBidPct,
      bullAbsorption,
      bearAbsorption,
      absorptionText,
      oiQuadrant,
      fundingPct,
      msToFunding,
      btc1m,
      btc15m,
      relStrength,
      longChecks,
      shortChecks,
      longScore,
      shortScore,
      bullPower,
      bearPower,
      redTraps,
      longPlan,
      shortPlan,
      botRadar,
      botPos
    };
  }

  function triggerAlertIfNeeded(pair, side) {
    const key = `${pair}:${side}`;
    const now = Date.now();
    const last = state.lastAlertTs.get(key) || 0;
    if (now - last < 45000) return;
    state.lastAlertTs.set(key, now);
    playSignalBell(side);
  }

  // ====== 6. TẢI DỮ LIỆU CÔNG KHAI TRÊN TRÌNH DUYỆT (0% TẢI PC2) ======
  async function fetchKlines(symbol, interval, limit = 120) {
    const url = `${FAPI_BASE}/fapi/v1/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=${limit}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = await res.json();
    if (!Array.isArray(raw)) throw new Error("Invalid klines");
    return raw.map(k => ({
      time: Math.floor(Number(k[0]) / 1000),
      open: Number(k[1]),
      high: Number(k[2]),
      low: Number(k[3]),
      close: Number(k[4]),
      volume: Number(k[5]),
      quoteVol: Number(k[7])
    }));
  }

  async function fetchOpenInterestAndFunding(symbol) {
    try {
      const [oiHistRes, premRes] = await Promise.all([
        fetch(`${FAPI_BASE}/futures/data/openInterestHist?symbol=${encodeURIComponent(symbol)}&period=5m&limit=4`),
        fetch(`${FAPI_BASE}/fapi/v1/premiumIndex?symbol=${encodeURIComponent(symbol)}`)
      ]);
      if (oiHistRes.ok) {
        const arr = await oiHistRes.json();
        if (Array.isArray(arr) && arr.length >= 2) {
          const prev = Number(arr[arr.length - 2].sumOpenInterestValue || 0);
          const cur = Number(arr[arr.length - 1].sumOpenInterestValue || 0);
          state.oiCurrent = cur;
          state.oiChange5mPct = prev > 0 ? ((cur - prev) / prev) * 100 : 0;
          if (state.klines5m.length >= 2) {
            const cPrev = state.klines5m[state.klines5m.length - 2].close;
            const cCur = state.klines5m[state.klines5m.length - 1].close;
            state.oiPrice5mPct = cPrev > 0 ? ((cCur - cPrev) / cPrev) * 100 : 0;
          }
        }
      }
      if (premRes.ok) {
        const p = await premRes.json();
        if (p) {
          state.fundingRate = Number(p.lastFundingRate || 0);
          state.nextFundingTime = Number(p.nextFundingTime || 0);
          if (Number(p.markPrice) > 0) state.markPrice = Number(p.markPrice);
        }
      }
    } catch (_) {}
  }

  // Kéo tường Options thật từ Deribit (CHỈ cho BTC và ETH — không bao giờ bịa số cho Altcoin!)
  async function fetchDeribitOptions(symbol) {
    const base = extractBase(symbol);
    if (base !== "BTC" && base !== "ETH") {
      state.optionsLevels = null;
      return;
    }
    try {
      const res = await fetch(`${DERIBIT_BASE}/get_book_summary_by_currency?currency=${base}&kind=option`);
      if (!res.ok) return;
      const json = await res.json();
      const rows = json?.result || [];
      if (!rows.length) return;
      const spot = state.markPrice || (state.klines1m.length ? state.klines1m[state.klines1m.length - 1].close : 0);
      if (!spot) return;

      const callByStrike = new Map();
      const putByStrike = new Map();
      for (const r of rows) {
        const parts = String(r.instrument_name || "").split("-");
        if (parts.length < 4) continue;
        const strike = Number(parts[2]);
        const optType = parts[3];
        const oi = Number(r.open_interest || 0);
        if (!Number.isFinite(strike) || oi <= 0) continue;
        // Chỉ lấy vùng ±15% quanh giá hiện tại để tường sát thực tế đánh trong ngày
        if (Math.abs(strike - spot) / spot > 0.15) continue;
        if (optType === "C") callByStrike.set(strike, (callByStrike.get(strike) || 0) + oi);
        else if (optType === "P") putByStrike.set(strike, (putByStrike.get(strike) || 0) + oi);
      }
      let callWall = { strike: 0, oi: 0 };
      let putWall = { strike: 0, oi: 0 };
      callByStrike.forEach((oi, strike) => { if (oi > callWall.oi) callWall = { strike, oi }; });
      putByStrike.forEach((oi, strike) => { if (oi > putWall.oi) putWall = { strike, oi }; });

      if (callWall.strike > 0 || putWall.strike > 0) {
        state.optionsLevels = {
          currency: base,
          callWall,
          putWall,
          updatedAt: Date.now()
        };
      }
    } catch (_) {
      state.optionsLevels = null;
    }
  }

  // ====== 7. QUẢN LÝ WEBSOCKET REAL-TIME (CẶP CHÍNH + BTC DẪN ĐƯỜNG) ======
  function closeMainWs() {
    if (state.mainWs) {
      try { state.mainWs.onclose = null; state.mainWs.close(); } catch (_) {}
      state.mainWs = null;
    }
  }

  function connectMainWs(symbol) {
    closeMainWs();
    const lower = normalizePair(symbol).toLowerCase();
    const streams = [
      `${lower}@aggTrade`,
      `${lower}@kline_1m`,
      `${lower}@kline_5m`,
      `${lower}@kline_15m`,
      `${lower}@depth20@100ms`,
      `${lower}@markPrice@1s`
    ].join("/");
    try {
      const ws = new WebSocket(WS_BASE + streams);
      state.mainWs = ws;
      state.streamStatus = "🟢 Đang đo trực tiếp 100ms";
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          const stream = msg.stream || "";
          const d = msg.data;
          if (!d) return;

          if (stream.endsWith("@aggTrade")) {
            const price = Number(d.p);
            const qty = Number(d.q);
            const quoteQty = price * qty;
            const t = Number(d.T || Date.now());
            const isBuyerMaker = Boolean(d.m);
            state.trades60s.push({ t, qty, quoteQty, isBuyerMaker, price });
            if (state.trades60s.length > 2500) state.trades60s.splice(0, state.trades60s.length - 2000);
            const minBucket = Math.floor(t / 60000) * 60;
            const prevDelta = state.cvdSeries1m.get(minBucket) || 0;
            state.cvdSeries1m.set(minBucket, prevDelta + (isBuyerMaker ? -quoteQty : quoteQty));
          } else if (stream.includes("@kline_")) {
            const k = d.k;
            if (!k) return;
            const candle = {
              time: Math.floor(Number(k.t) / 1000),
              open: Number(k.o),
              high: Number(k.h),
              low: Number(k.l),
              close: Number(k.c),
              volume: Number(k.v),
              quoteVol: Number(k.q)
            };
            const targetArr = stream.endsWith("@kline_1m") ? state.klines1m
              : stream.endsWith("@kline_5m") ? state.klines5m
              : state.klines15m;
            if (targetArr.length && targetArr[targetArr.length - 1].time === candle.time) {
              targetArr[targetArr.length - 1] = candle;
            } else {
              targetArr.push(candle);
              if (targetArr.length > 160) targetArr.shift();
            }
            if (stream.endsWith("@kline_1m")) {
              state.markPrice = candle.close;
            }
          } else if (stream.includes("@depth20")) {
            const bids = (d.b || []).map(x => [Number(x[0]), Number(x[1])]);
            const asks = (d.a || []).map(x => [Number(x[0]), Number(x[1])]);
            if (bids.length && asks.length) {
              const newTopBid = bids.reduce((m, x) => (x[0] * x[1] > m.usd ? { price: x[0], usd: x[0] * x[1] } : m), { price: 0, usd: 0 });
              const newTopAsk = asks.reduce((m, x) => (x[0] * x[1] > m.usd ? { price: x[0], usd: x[0] * x[1] } : m), { price: 0, usd: 0 });
              // Phát hiện rút tường đột ngột (Wall Pull)
              const prevBid = state.orderbook.prevTopBidWall;
              const prevAsk = state.orderbook.prevTopAskWall;
              if (prevBid && prevBid.usd > 150000 && newTopBid.usd < prevBid.usd * 0.40) {
                state.orderbook.wallEvent = `Tường đỡ Mua lớn (${fmtCompactUsd(prevBid.usd)} ở ${fmtPrice(prevBid.price)}) vừa bị rút đột ngột!`;
              } else if (prevAsk && prevAsk.usd > 150000 && newTopAsk.usd < prevAsk.usd * 0.40) {
                state.orderbook.wallEvent = `Tường chặn Bán lớn (${fmtCompactUsd(prevAsk.usd)} ở ${fmtPrice(prevAsk.price)}) vừa bị rút đột ngột!`;
              }
              state.orderbook.prevTopBidWall = newTopBid;
              state.orderbook.prevTopAskWall = newTopAsk;
              state.orderbook.bids = bids;
              state.orderbook.asks = asks;
              state.orderbook.bestBid = bids[0][0];
              state.orderbook.bestAsk = asks[0][0];
            }
          } else if (stream.includes("@markPrice")) {
            if (Number(d.p) > 0) state.markPrice = Number(d.p);
            if (d.r !== undefined) state.fundingRate = Number(d.r);
            if (d.T !== undefined) state.nextFundingTime = Number(d.T);
          }
        } catch (_) {}
      };
      ws.onerror = () => {
        state.streamStatus = "🟡 Kết nối luồng giá đang chập chờn...";
      };
      ws.onclose = () => {
        if (state.activeTab && !state.unsupportedSymbol) {
          state.streamStatus = "🟡 Đang tự nối lại luồng trực tiếp...";
          setTimeout(() => {
            if (state.activeTab && state.symbol === normalizePair(symbol)) {
              connectMainWs(symbol);
            }
          }, 2500);
        }
      };
    } catch (_) {}
  }

  function ensureBtcLeaderStream() {
    if (state.btcWs && state.btcWs.readyState <= 1) return;
    fetchKlines("BTCUSDT", "1m", 20).then(arr => {
      state.btc.klines1m = arr;
      updateBtcStats();
    }).catch(() => {});
    try {
      const ws = new WebSocket(`${WS_BASE}btcusdt@kline_1m`);
      state.btcWs = ws;
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          const k = msg?.data?.k;
          if (!k) return;
          const candle = { time: Math.floor(Number(k.t) / 1000), open: Number(k.o), high: Number(k.h), low: Number(k.l), close: Number(k.c), volume: Number(k.v) };
          const arr = state.btc.klines1m;
          if (arr.length && arr[arr.length - 1].time === candle.time) arr[arr.length - 1] = candle;
          else { arr.push(candle); if (arr.length > 30) arr.shift(); }
          updateBtcStats();
        } catch (_) {}
      };
    } catch (_) {}
  }

  function updateBtcStats() {
    const arr = state.btc.klines1m;
    if (!arr.length) return;
    const cur = arr[arr.length - 1];
    state.btc.price = cur.close;
    state.btc.chg1m = cur.open > 0 ? ((cur.close - cur.open) / cur.open) * 100 : 0;
    const ref15 = arr[Math.max(0, arr.length - 16)];
    state.btc.chg15m = ref15.open > 0 ? ((cur.close - ref15.open) / ref15.open) * 100 : 0;
  }

  // ====== 8. KHAY CANH NHANH ĐA CẶP (TOP 1..4 RADAR + 2 MÃ TỰ CHỌN) ======
  function getWatchlistPairs() {
    const out = [];
    const seen = new Set();
    const pushPair = (raw) => {
      const p = normalizePair(raw);
      if (p && !seen.has(p)) { seen.add(p); out.push(p); }
    };
    (state.radarCandidates || []).slice(0, 4).forEach(c => pushPair(c.symbol));
    (state.openPositions || []).slice(0, 2).forEach(p => pushPair(p.symbol));
    state.customWatchlist.forEach(pushPair);
    pushPair(state.symbol);
    return out.slice(0, 6);
  }

  async function scanWatchlistOnce() {
    if (!state.activeTab) return;
    const pairs = getWatchlistPairs();
    for (const pair of pairs) {
      if (pair === state.symbol) continue; // Cặp chính đang đo bằng WS 100ms rồi
      try {
        const k15 = await fetchKlines(pair, "15m", 60);
        if (!k15.length) continue;
        const assetKey = classifyAsset(pair);
        const prof = ASSET_PROFILES[assetKey] || ASSET_PROFILES.ALTCOIN;
        const atr = calcATRPct(k15, 14);
        const rvol = calcRVol(k15, 20);
        const rsi = calcRSI(k15.map(c => c.close), 14);
        const vw = calcRollingVWAP(k15, 48);
        const curVw = vw[vw.length - 1] || { vwap: k15[k15.length - 1].close, z: 0 };
        const last = k15[k15.length - 1];
        const prev = k15[k15.length - 2] || last;
        const w = calcWicks(prev);
        const chgPct = prev.open > 0 ? ((last.close - prev.open) / prev.open) * 100 : 0;

        // Ước lượng nhanh điểm sơ bộ /6 cho thẻ Watchlist
        let lPts = 0, sPts = 0;
        if (atr >= prof.LONG.minAtrPct) lPts++;
        if (rvol >= prof.LONG.minRvol) lPts++;
        if (curVw.z >= prof.LONG.z15Min && curVw.z <= prof.LONG.z15Max && rsi >= prof.LONG.rsiMin && rsi <= prof.LONG.rsiMax) lPts++;
        if (last.close > last.open) lPts++;
        if (last.close >= curVw.vwap && w.uw <= prof.LONG.maxUpperWick) lPts++;
        if (state.btc.chg15m > -0.95) lPts++;

        if (atr >= prof.SHORT.minAtrPct) sPts++;
        if (rvol >= prof.SHORT.minRvol) sPts++;
        if (curVw.z >= prof.SHORT.z15Min && curVw.z <= prof.SHORT.z15Max && rsi >= prof.SHORT.rsiMin && rsi <= prof.SHORT.rsiMax) sPts++;
        if (last.close < last.open) sPts++;
        if (last.close <= curVw.vwap && w.lw <= (prof.SHORT.maxLowerWick || 32)) sPts++;
        if (state.btc.chg15m < 0.95) sPts++;

        const readySide = (lPts >= 5 && lPts > sPts) ? "LONG" : ((sPts >= 5 && sPts > lPts) ? "SHORT" : "WAIT");
        state.watchScores.set(pair, {
          price: last.close,
          chgPct,
          longScore: lPts,
          shortScore: sPts,
          assetBadge: prof.shortBadge,
          readySide,
          updatedAt: Date.now()
        });
      } catch (_) {}
    }
    renderWatchlistBar();
  }

  // ====== 9. BIỂU ĐỒ LIGHTWEIGHT CHARTS (NẾN + VWAP + EMA + TƯỜNG THANH KHOẢN + CVD) ======
  function initChartsIfNeeded() {
    const mainEl = document.getElementById("spMainChart");
    const cvdEl = document.getElementById("spCvdChart");
    if (!mainEl || !cvdEl || !window.LightweightCharts) return;
    if (state.chart) return;

    const LWC = window.LightweightCharts;
    state.chart = LWC.createChart(mainEl, {
      width: mainEl.clientWidth || 720,
      height: 360,
      layout: { background: { color: "#090d16" }, textColor: "#9ca3af", fontFamily: "'JetBrains Mono', monospace" },
      grid: { vertLines: { color: "rgba(255,255,255,0.04)" }, horzLines: { color: "rgba(255,255,255,0.04)" } },
      crosshair: { mode: 0 },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.1)" },
      timeScale: { borderColor: "rgba(255,255,255,0.1)", timeVisible: true, secondsVisible: false }
    });

    state.candleSeries = state.chart.addCandlestickSeries({
      upColor: "#10b981", downColor: "#f43f5e",
      borderUpColor: "#10b981", borderDownColor: "#f43f5e",
      wickUpColor: "#10b981", wickDownColor: "#f43f5e"
    });
    state.vwapSeries = state.chart.addLineSeries({ color: "#fbbf24", lineWidth: 2, title: "Giá TB (VWAP)" });
    state.vwapUpperSeries = state.chart.addLineSeries({ color: "rgba(251,191,36,0.32)", lineWidth: 1, lineStyle: 2 });
    state.vwapLowerSeries = state.chart.addLineSeries({ color: "rgba(251,191,36,0.32)", lineWidth: 1, lineStyle: 2 });
    state.ema20Series = state.chart.addLineSeries({ color: "#38bdf8", lineWidth: 1.5, title: "EMA20" });
    state.ema50Series = state.chart.addLineSeries({ color: "#a855f7", lineWidth: 1.5, title: "EMA50" });

    state.cvdChart = LWC.createChart(cvdEl, {
      width: cvdEl.clientWidth || 720,
      height: 130,
      layout: { background: { color: "#090d16" }, textColor: "#9ca3af", fontFamily: "'JetBrains Mono', monospace" },
      grid: { vertLines: { color: "rgba(255,255,255,0.03)" }, horzLines: { color: "rgba(255,255,255,0.03)" } },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.1)" },
      timeScale: { borderColor: "rgba(255,255,255,0.1)", timeVisible: true, secondsVisible: false }
    });
    state.volSeries = state.cvdChart.addHistogramSeries({ priceFormat: { type: "volume" }, priceScaleId: "" });
    state.cvdLineSeries = state.cvdChart.addLineSeries({ color: "#22d3ee", lineWidth: 2, title: "Dòng tiền tích lũy" });

    if (window.ResizeObserver) {
      state.resizeObserver = new ResizeObserver(() => {
        if (state.chart && mainEl.clientWidth > 50) state.chart.applyOptions({ width: mainEl.clientWidth });
        if (state.cvdChart && cvdEl.clientWidth > 50) state.cvdChart.applyOptions({ width: cvdEl.clientWidth });
      });
      state.resizeObserver.observe(mainEl);
    }
  }

  function updateCharts(analysis) {
    if (!state.chart || !state.candleSeries || !analysis) return;
    const src = state.timeframe === "1m" ? state.klines1m
      : state.timeframe === "5m" ? state.klines5m
      : state.klines15m;
    if (!src.length) return;

    state.candleSeries.setData(src.map(c => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));

    const vw = calcRollingVWAP(src, 48);
    state.vwapSeries.setData(vw.map(x => ({ time: x.time, value: x.vwap })));
    state.vwapUpperSeries.setData(vw.map(x => ({ time: x.time, value: x.upper })));
    state.vwapLowerSeries.setData(vw.map(x => ({ time: x.time, value: x.lower })));

    const closes = src.map(c => c.close);
    const e20 = calcEMA(closes, 20);
    const e50 = calcEMA(closes, 50);
    state.ema20Series.setData(src.map((c, i) => ({ time: c.time, value: e20[i] })));
    state.ema50Series.setData(src.map((c, i) => ({ time: c.time, value: e50[i] })));

    // Xóa đường ngang cũ, vẽ lại Đỉnh/Đáy 1H + Tường Chặn/Đỡ (hoặc Tường Options BTC/ETH)
    state.priceLines.forEach(pl => { try { state.candleSeries.removePriceLine(pl); } catch (_) {} });
    state.priceLines = [];
    const addLine = (price, color, title, style = 2) => {
      if (!price || !Number.isFinite(price)) return;
      state.priceLines.push(state.candleSeries.createPriceLine({
        price, color, lineWidth: 1, lineStyle: style, axisLabelVisible: true, title
      }));
    };

    addLine(analysis.pdh, "rgba(244,63,94,0.65)", "Đỉnh 24h (Vùng cản)", 2);
    addLine(analysis.pdl, "rgba(16,185,129,0.65)", "Đáy 24h (Vùng đỡ)", 2);
    if (state.optionsLevels) {
      if (state.optionsLevels.callWall.strike > 0) {
        addLine(state.optionsLevels.callWall.strike, "#f97316", "Tường Options Chặn Trên", 0);
      }
      if (state.optionsLevels.putWall.strike > 0) {
        addLine(state.optionsLevels.putWall.strike, "#06b6d4", "Tường Options Đỡ Dưới", 0);
      }
    } else {
      if (analysis.topAskWall.price > 0) {
        addLine(analysis.topAskWall.price, "#fb7185", `Tường Bán (${fmtCompactUsd(analysis.topAskWall.usd)})`, 1);
      }
      if (analysis.topBidWall.price > 0) {
        addLine(analysis.topBidWall.price, "#34d399", `Tường Mua (${fmtCompactUsd(analysis.topBidWall.usd)})`, 1);
      }
    }

    // Biểu đồ phụ: Volume & Dòng tiền tích lũy (CVD)
    if (state.volSeries && state.cvdLineSeries) {
      let runningCvd = 0;
      const volData = [];
      const cvdData = [];
      for (const c of src) {
        const isUp = c.close >= c.open;
        volData.push({
          time: c.time,
          value: c.volume,
          color: isUp ? "rgba(16,185,129,0.45)" : "rgba(244,63,94,0.45)"
        });
        const realDelta = state.timeframe === "1m" ? state.cvdSeries1m.get(c.time) : null;
        const estDelta = realDelta !== null && realDelta !== undefined
          ? realDelta
          : ((c.close - c.open) / Math.max(c.high - c.low, 1e-12)) * (c.quoteVol || c.volume * c.close);
        runningCvd += estDelta;
        cvdData.push({ time: c.time, value: runningCvd });
      }
      state.volSeries.setData(volData);
      state.cvdLineSeries.setData(cvdData);
    }
  }

  // ====== 10. RENDER GIAO DIỆN 100% TIẾNG VIỆT (TÁCH BẠCH 2 PHE LONG & SHORT) ======
  function renderWatchlistBar() {
    const bar = document.getElementById("spWatchlistBar");
    if (!bar) return;
    const pairs = getWatchlistPairs();
    bar.innerHTML = pairs.map(pair => {
      const isCur = pair === state.symbol;
      const info = state.watchScores.get(pair);
      const isRadar = (state.radarCandidates || []).some(c => normalizePair(c.symbol) === pair);
      const ls = info ? info.longScore : null;
      const ss = info ? info.shortScore : null;
      const ready = info?.readySide || "WAIT";
      const glow = ready === "LONG"
        ? "border-emerald-400/70 bg-emerald-500/15 shadow-emerald-500/20 shadow-md"
        : ready === "SHORT"
          ? "border-rose-400/70 bg-rose-500/15 shadow-rose-500/20 shadow-md"
          : isCur
            ? "border-amber-400 bg-amber-400/15"
            : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]";
      const scoreBadge = (ls !== null && ss !== null)
        ? `<span class="text-[10px] mono-font"><span class="${ls >= 5 ? "text-emerald-300 font-black" : "text-emerald-400/80"}">M:${ls}/6</span> · <span class="${ss >= 5 ? "text-rose-300 font-black" : "text-rose-400/80"}">B:${ss}/6</span></span>`
        : `<span class="text-[10px] text-gray-500 mono-font">Đang đo...</span>`;
      return `
        <button onclick="window.SignalProTerminal && window.SignalProTerminal.openSymbol('${pair}')"
          class="px-2.5 py-1.5 rounded-xl border ${glow} transition flex items-center gap-2 shrink-0 text-left">
          <div>
            <div class="flex items-center gap-1">
              <span class="text-xs font-black text-white mono-font">${extractBase(pair)}</span>
              ${isRadar ? `<span class="text-[9px] px-1 rounded bg-amber-400/20 text-amber-300 font-bold">TOP</span>` : ""}
              ${ready === "LONG" ? `<span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>` : ""}
              ${ready === "SHORT" ? `<span class="w-1.5 h-1.5 rounded-full bg-rose-400 animate-ping"></span>` : ""}
            </div>
            <div>${scoreBadge}</div>
          </div>
        </button>
      `;
    }).join("");
  }

  function renderSidePanel(side, score, checks, plan, profile, cleanPair) {
    const isLong = side === "LONG";
    const statusObj = score >= 6
      ? {
          badge: isLong ? "🟢 CHẠM MỐC VÀNG — SẴN SÀNG MUA (6/6)" : "🔴 CHẠM MỐC VÀNG — SẴN SÀNG BÁN (6/6)",
          cls: isLong ? "bg-emerald-500/20 text-emerald-300 border-emerald-400 animate-pulse" : "bg-rose-500/20 text-rose-300 border-rose-400 animate-pulse",
          cardBorder: isLong ? "border-emerald-400/80 shadow-lg shadow-emerald-500/20" : "border-rose-400/80 shadow-lg shadow-rose-500/20"
        }
      : score >= 4
        ? {
            badge: isLong ? `🟡 ĐANG VÀO TẦM NGẮM MUA (${score}/6)` : `🟡 ĐANG VÀO TẦM NGẮM BÁN (${score}/6)`,
            cls: "bg-amber-500/15 text-amber-300 border-amber-400/50",
            cardBorder: isLong ? "border-emerald-500/30" : "border-rose-500/30"
          }
        : {
            badge: isLong ? `⚪ PHE MUA CHƯA ĐẠT CHUẨN (${score}/6)` : `⚪ PHE BÁN CHƯA ĐẠT CHUẨN (${score}/6)`,
            cls: "bg-white/[0.04] text-gray-400 border-white/10",
            cardBorder: "border-white/10"
          };

    const itemsHtml = checks.map(c => `
      <div class="p-2.5 rounded-xl border ${c.pass ? (isLong ? "bg-emerald-500/[0.07] border-emerald-500/25" : "bg-rose-500/[0.07] border-rose-500/25") : "bg-black/35 border-white/5"}">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-bold ${c.pass ? "text-white" : "text-gray-300"}">${c.title}</span>
          <span class="text-[10px] px-1.5 py-0.5 rounded font-black mono-font shrink-0 ${c.pass ? (isLong ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300") : "bg-white/10 text-gray-400"}">
            ${c.pass ? "✓ ĐẠT" : "⏳ CHỜ"}
          </span>
        </div>
        <div class="flex items-center justify-between gap-2 mt-1 text-[11px] mono-font">
          <span class="${c.pass ? (isLong ? "text-emerald-300" : "text-rose-300") : "text-amber-300/90"} font-semibold">${c.curText}</span>
          <span class="text-gray-400 text-[10px]">${c.reqText}</span>
        </div>
        <div class="text-[11px] text-gray-400 mt-0.5 leading-snug">${c.explain}</div>
      </div>
    `).join("");

    return `
      <div class="kenzo-card p-4 border ${statusObj.cardBorder} space-y-3 transition-all">
        <div class="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
          <div>
            <div class="text-sm font-black ${isLong ? "text-emerald-400" : "text-rose-400"} tracking-wide">
              ${isLong ? "🟢 PHE MUA (LONG)" : "🔴 PHE BÁN (SHORT)"}
            </div>
            <div class="text-[11px] text-gray-400 mt-0.5">${isLong ? profile.LONG.hint : profile.SHORT.hint}</div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-2xl font-black mono-font ${isLong ? "text-emerald-400" : "text-rose-400"}">${score}<span class="text-sm text-gray-500">/6</span></div>
          </div>
        </div>

        <div class="px-3 py-2 rounded-xl border text-xs font-black text-center ${statusObj.cls}">
          ${statusObj.badge}
        </div>

        <div class="space-y-2">
          ${itemsHtml}
        </div>

        <!-- Kế hoạch vào lệnh tay chuẩn phân lớp + Bảo Hộ Bot PC2 -->
        <div class="p-3 rounded-xl bg-black/50 border border-white/10 space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-[11px] font-black text-amber-300 uppercase">🎯 Kế Hoạch Đánh Tay Nhanh (${profile.shortBadge})</span>
            <a href="https://www.binance.com/vi/futures/${cleanPair}" target="_blank" rel="noopener noreferrer"
              class="text-[11px] font-bold px-2.5 py-1 rounded-lg ${isLong ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 hover:bg-emerald-500/30" : "bg-rose-500/20 text-rose-300 border border-rose-400/40 hover:bg-rose-500/30"} transition">
              Mở Binance ↗
            </a>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px] mono-font">
            <div class="p-1.5 rounded-lg bg-white/[0.03] border border-white/5">
              <div class="text-[9px] text-gray-400">Giá vào dự kiến</div>
              <div class="text-white font-bold">${fmtPrice(plan.entry)}</div>
            </div>
            <div class="p-1.5 rounded-lg bg-rose-500/[0.08] border border-rose-500/20">
              <div class="text-[9px] text-rose-300">Cắt lỗ bảo vệ (-${profile.slPct}%)</div>
              <div class="text-rose-300 font-bold">${fmtPrice(plan.sl)}</div>
            </div>
            <div class="p-1.5 rounded-lg bg-cyan-500/[0.08] border border-cyan-500/20">
              <div class="text-[9px] text-cyan-300">Chốt nhanh (+${profile.scalpPct}%)</div>
              <div class="text-cyan-300 font-bold">${fmtPrice(plan.scalp)}</div>
            </div>
            <div class="p-1.5 rounded-lg bg-amber-500/[0.08] border border-amber-500/20">
              <div class="text-[9px] text-amber-300">Mốc khóa hòa vốn (+${profile.bePct}%)</div>
              <div class="text-amber-300 font-bold">${fmtPrice(plan.be)}</div>
            </div>
            <div class="p-1.5 rounded-lg bg-emerald-500/[0.08] border border-emerald-500/20 col-span-2 sm:col-span-2">
              <div class="text-[9px] text-emerald-300">Mục tiêu TP1 chuẩn hệ thống (+${profile.tp1Pct}%)</div>
              <div class="text-emerald-300 font-bold">${fmtPrice(plan.tp1)}</div>
            </div>
          </div>
          <div class="text-[11px] ${state.autoAdoptEnabled ? "text-emerald-300" : "text-amber-300"} flex items-center gap-1.5 pt-1">
            <span>🛡️</span>
            <span>${state.autoAdoptEnabled
              ? "Bảo Hộ Lệnh Tay trên PC2 ĐANG BẬT: Vào lệnh trên Binance xong, sau ~10 giây Bot tự nhận và kéo Tam Tầng SL bảo vệ cho anh."
              : "Lưu ý: Bảo Hộ Lệnh Tay trên PC2 đang TẮT — nếu anh muốn Bot tự kéo SL/TP hộ, hãy bật ở tab Điều Khiển."}</span>
          </div>
        </div>
      </div>
    `;
  }

  function renderUI() {
    if (!state.activeTab) return;

    // Cập nhật đồng hồ đếm ngược đóng nến 1p, 15p và giờ Funding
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
        const h = Math.floor(sec / 3600);
        const m = Math.floor((sec % 3600) / 60);
        const s = sec % 60;
        elFund.textContent = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
        elFund.className = sec <= 600 ? "font-black text-rose-400 animate-pulse mono-font" : "font-bold text-gray-200 mono-font";
      } else {
        elFund.textContent = "--:--:--";
      }
    }

    const statusEl = document.getElementById("spStreamStatus");
    if (statusEl) statusEl.textContent = state.streamStatus;

    if (state.unsupportedSymbol) {
      const box = document.getElementById("spDualSidesContainer");
      if (box) {
        box.innerHTML = `
          <div class="col-span-1 lg:col-span-2 kenzo-card p-6 border-amber-400/30 text-center space-y-2">
            <div class="text-2xl">📡</div>
            <div class="text-base font-bold text-white">Cặp ${formatDisplayPair(state.symbol)} hiện không có luồng trực tiếp trên Binance Futures công khai</div>
            <div class="text-xs text-gray-400">Có thể đây là cặp cổ phiếu đang ngoài giờ giao dịch hoặc mã đặc biệt chỉ chạy nội bộ trên PC2. Anh hãy chọn một cặp khác ở thanh phía trên.</div>
          </div>
        `;
      }
      return;
    }

    const analysis = computeFullAnalysis();
    if (!analysis) return;

    // Lưu điểm cặp đang xem vào Watchlist để thanh trên cùng luôn khớp 100%
    state.watchScores.set(analysis.symbol, {
      price: analysis.price,
      chgPct: 0,
      longScore: analysis.longScore,
      shortScore: analysis.shortScore,
      assetBadge: analysis.profile.shortBadge,
      readySide: (analysis.longScore >= 5 && analysis.longScore > analysis.shortScore) ? "LONG"
        : ((analysis.shortScore >= 5 && analysis.shortScore > analysis.longScore) ? "SHORT" : "WAIT"),
      updatedAt: Date.now()
    });
    renderWatchlistBar();

    // Header thông tin cặp đang phân tích
    const elSym = document.getElementById("spCurrentSymbol");
    const elPrice = document.getElementById("spCurrentPrice");
    const elAssetBadge = document.getElementById("spAssetClassBadge");
    const elAssetNote = document.getElementById("spAssetClassNote");
    if (elSym) elSym.textContent = analysis.displaySymbol;
    if (elPrice) elPrice.textContent = fmtPrice(analysis.price);
    if (elAssetBadge) {
      elAssetBadge.textContent = analysis.profile.label;
      elAssetBadge.className = `px-2.5 py-1 rounded-full text-[11px] font-bold border ${analysis.profile.badgeClass}`;
    }
    if (elAssetNote) elAssetNote.textContent = analysis.profile.note;

    // Thanh Cán Cân Lực Thị Trường (LONG vs SHORT)
    const barBull = document.getElementById("spGaugeBullBar");
    const barBear = document.getElementById("spGaugeBearBar");
    const txtBull = document.getElementById("spGaugeBullPct");
    const txtBear = document.getElementById("spGaugeBearPct");
    const txtVerdict = document.getElementById("spGaugeVerdict");
    if (barBull) barBull.style.width = `${analysis.bullPower}%`;
    if (barBear) barBear.style.width = `${analysis.bearPower}%`;
    if (txtBull) txtBull.textContent = `PHE MUA (LONG): ${analysis.bullPower}%`;
    if (txtBear) txtBear.textContent = `PHE BÁN (SHORT): ${analysis.bearPower}%`;
    if (txtVerdict) {
      if (analysis.longScore >= 6 && analysis.shortScore <= 3) {
        txtVerdict.textContent = "🟢 ĐẠT MỐC VÀNG PHE MUA — CÓ THỂ CANH VÀO LONG!";
        txtVerdict.className = "text-xs sm:text-sm font-black text-emerald-300 text-center";
      } else if (analysis.shortScore >= 6 && analysis.longScore <= 3) {
        txtVerdict.textContent = "🔴 ĐẠT MỐC VÀNG PHE BÁN — CÓ THỂ CANH VÀO SHORT!";
        txtVerdict.className = "text-xs sm:text-sm font-black text-rose-300 text-center";
      } else if (analysis.bullPower >= 60) {
        txtVerdict.textContent = "📈 PHE MUA ĐANG CHIẾM ƯU THẾ — ĐỢI ĐỦ 6/6 ĐỂ VÀO LONG";
        txtVerdict.className = "text-xs sm:text-sm font-bold text-emerald-400 text-center";
      } else if (analysis.bearPower >= 60) {
        txtVerdict.textContent = "📉 PHE BÁN ĐANG CHIẾM ƯU THẾ — ĐỢI ĐỦ 6/6 ĐỂ VÀO SHORT";
        txtVerdict.className = "text-xs sm:text-sm font-bold text-rose-400 text-center";
      } else {
        txtVerdict.textContent = "⚪ HAI PHE ĐANG GIẰNG CO CÂN BẰNG — NÊN ĐỨNG NGOÀI CHỜ";
        txtVerdict.className = "text-xs sm:text-sm font-bold text-gray-300 text-center";
      }
    }

    // Thẻ Dòng Tiền Chuyên Sâu (Tiếng Việt dễ hiểu)
    const flowEl = document.getElementById("spFlowSummaryGrid");
    if (flowEl) {
      const optHtml = state.optionsLevels
        ? `<div class="p-3 rounded-xl bg-amber-500/[0.06] border border-amber-500/25">
            <div class="text-[10px] text-amber-300 font-bold uppercase">🎯 Bản Đồ Options Thật (Deribit ${state.optionsLevels.currency})</div>
            <div class="text-xs text-white mt-1 mono-font">
              Tường Chặn Trên: <strong class="text-rose-300">${fmtPrice(state.optionsLevels.callWall.strike)}</strong> ·
              Tường Đỡ Dưới: <strong class="text-emerald-300">${fmtPrice(state.optionsLevels.putWall.strike)}</strong>
            </div>
            <div class="text-[11px] text-gray-400 mt-0.5">Giá tiến sát tường Options thường bị bật ngược mạnh.</div>
          </div>`
        : `<div class="p-3 rounded-xl bg-white/[0.03] border border-white/10">
            <div class="text-[10px] text-cyan-300 font-bold uppercase">🧱 Tường Sổ Lệnh Lớn (Đang Chặn / Đang Đỡ)</div>
            <div class="text-xs text-white mt-1 mono-font">
              Tường Bán: <strong class="text-rose-300">${fmtPrice(analysis.topAskWall.price)}</strong> (${fmtCompactUsd(analysis.topAskWall.usd)})<br>
              Tường Mua: <strong class="text-emerald-300">${fmtPrice(analysis.topBidWall.price)}</strong> (${fmtCompactUsd(analysis.topBidWall.usd)})
            </div>
            <div class="text-[11px] text-gray-400 mt-0.5">Cặp này không có sàn Options riêng — dùng tường sổ lệnh thực tế.</div>
          </div>`;

      flowEl.innerHTML = `
        <div class="p-3 rounded-xl bg-white/[0.03] border border-white/10">
          <div class="text-[10px] text-amber-300 font-bold uppercase">💰 Tiền Hợp Đồng Mới (OI × Giá 5 Phút)</div>
          <div class="text-xs font-bold text-white mt-1">${analysis.oiQuadrant.label}</div>
          <div class="text-[11px] text-gray-400 mt-0.5">${analysis.oiQuadrant.detail}</div>
        </div>
        <div class="p-3 rounded-xl bg-white/[0.03] border border-white/10">
          <div class="text-[10px] text-purple-300 font-bold uppercase">🐋 Dấu Hiệu Cá Mập Gom / Xả Ẩn (CVD)</div>
          <div class="text-xs font-bold text-white mt-1">${analysis.absorptionText}</div>
          <div class="text-[11px] text-gray-400 mt-0.5">Chênh lệch lệnh khớp 60 giây: <strong class="${analysis.netDelta60s >= 0 ? "text-emerald-400" : "text-rose-400"} mono-font">${analysis.netDelta60s >= 0 ? "+" : ""}${fmtCompactUsd(analysis.netDelta60s)}</strong></div>
        </div>
        <div class="p-3 rounded-xl bg-white/[0.03] border border-white/10">
          <div class="text-[10px] text-emerald-300 font-bold uppercase">🧭 Nhịp BTC Dẫn Đường & Phí Funding</div>
          <div class="text-xs text-white mt-1 mono-font">
            BTC 1p: <strong class="${analysis.btc1m >= 0 ? "text-emerald-400" : "text-rose-400"}">${analysis.btc1m >= 0 ? "+" : ""}${analysis.btc1m.toFixed(2)}%</strong> ·
            BTC 15p: <strong class="${analysis.btc15m >= 0 ? "text-emerald-400" : "text-rose-400"}">${analysis.btc15m >= 0 ? "+" : ""}${analysis.btc15m.toFixed(2)}%</strong>
          </div>
          <div class="text-[11px] text-gray-400 mt-0.5">
            Funding: <strong class="text-white mono-font">${analysis.fundingPct >= 0 ? "+" : ""}${analysis.fundingPct.toFixed(4)}%</strong> ·
            Spread: <strong class="text-white mono-font">${analysis.spreadPct.toFixed(3)}%</strong>
          </div>
        </div>
        ${optHtml}
      `;
    }

    // Hộp Cảnh Báo Đèn Đỏ (Bẫy Cứng) + Góc Nhìn Từ Não Bot PC2
    const trapEl = document.getElementById("spRedTrapsBox");
    if (trapEl) {
      let html = "";
      if (analysis.botRadar || analysis.botPos) {
        const b = analysis.botRadar;
        const p = analysis.botPos;
        html += `
          <div class="p-3.5 rounded-2xl bg-cyan-500/[0.07] border border-cyan-400/30 mb-3">
            <div class="text-xs font-black text-cyan-300 uppercase mb-1">🤖 Góc Nhìn Từ Bot PC2 Của Anh Cho ${analysis.displaySymbol}</div>
            ${p ? `<div class="text-xs text-emerald-300 font-bold mb-1">● Đang có vị thế mở: ${p.side} ${p.leverage}x · Giá vào ${fmtPrice(p.entry_price)} · ${p.trailing_status || "Đang bảo vệ vốn"}</div>` : ""}
            ${b ? `<div class="text-xs text-gray-200 leading-relaxed">
              Bot đánh giá chiều <strong class="${String(b.side).toUpperCase() === "LONG" ? "text-emerald-400" : "text-rose-400"}">${b.side}</strong>
              (Độ tin cậy <strong>${Number(b.confidence_pct || 0).toFixed(1)}%</strong> · Trạng thái: <strong>${b.radar_status || b.bottleneck_gate}</strong>).<br>
              <span class="text-amber-300 font-semibold">Lý do Bot đang chờ/chặn:</span> ${b.bottleneck_reason || "Đang kiểm tra thêm điều kiện."}
            </div>` : ""}
          </div>
        `;
      }
      if (analysis.redTraps.length > 0) {
        html += `
          <div class="p-3.5 rounded-2xl bg-rose-500/[0.08] border border-rose-500/35 space-y-2">
            <div class="text-xs font-black text-rose-300 uppercase">🚨 ĐÈN ĐỎ CẢNH BÁO BẪY NGUY HIỂM (${analysis.redTraps.length})</div>
            ${analysis.redTraps.map(t => `
              <div class="text-xs text-gray-200 leading-snug">
                <strong class="text-rose-300">${t.icon} ${t.title}:</strong> ${t.desc}
              </div>
            `).join("")}
          </div>
        `;
      } else {
        html += `
          <div class="p-3 rounded-2xl bg-emerald-500/[0.06] border border-emerald-500/25 text-xs text-emerald-300 font-semibold">
            ✅ Hiện tại KHÔNG phát hiện đèn đỏ bẫy nguy hiểm (không râu 2 đầu, không ngược bão BTC, không sát giờ Funding).
          </div>
        `;
      }
      trapEl.innerHTML = html;
    }

    // Render 2 Cột Song Song: PHE MUA (LONG) vs PHE BÁN (SHORT)
    const dualEl = document.getElementById("spDualSidesContainer");
    if (dualEl) {
      dualEl.innerHTML =
        renderSidePanel("LONG", analysis.longScore, analysis.longChecks, analysis.longPlan, analysis.profile, analysis.symbol) +
        renderSidePanel("SHORT", analysis.shortScore, analysis.shortChecks, analysis.shortPlan, analysis.profile, analysis.symbol);
    }

    // Cập nhật Biểu đồ
    initChartsIfNeeded();
    updateCharts(analysis);
  }

  // ====== 11. TẢI MỘT CẶP MỚI ======
  async function loadSymbol(rawSymbol) {
    const clean = normalizePair(rawSymbol);
    state.symbol = clean;
    state.unsupportedSymbol = false;
    state.trades60s = [];
    state.cvdSeries1m = new Map();
    state.orderbook = { bids: [], asks: [], bestBid: 0, bestAsk: 0, prevTopBidWall: null, prevTopAskWall: null, wallEvent: "" };
    state.optionsLevels = null;
    state.streamStatus = `⏳ Đang tải dữ liệu thật cho ${formatDisplayPair(clean)}...`;

    const inputEl = document.getElementById("spSymbolInput");
    if (inputEl && document.activeElement !== inputEl) inputEl.value = clean;

    renderWatchlistBar();
    closeMainWs();

    try {
      const [k1, k5, k15, k1h] = await Promise.all([
        fetchKlines(clean, "1m", 120),
        fetchKlines(clean, "5m", 100),
        fetchKlines(clean, "15m", 100),
        fetchKlines(clean, "1h", 48)
      ]);
      state.klines1m = k1;
      state.klines5m = k5;
      state.klines15m = k15;
      state.klines1h = k1h;
      if (k1.length) state.markPrice = k1[k1.length - 1].close;

      await Promise.all([
        fetchOpenInterestAndFunding(clean),
        fetchDeribitOptions(clean)
      ]);
      connectMainWs(clean);
      renderUI();
    } catch (err) {
      state.unsupportedSymbol = true;
      state.streamStatus = `⚠️ Không tìm thấy luồng trực tiếp cho ${formatDisplayPair(clean)}`;
      renderUI();
    }
  }

  function startBackgroundLoops() {
    ensureBtcLeaderStream();
    if (!state.uiTimer) {
      state.uiTimer = setInterval(() => {
        if (state.activeTab) renderUI();
      }, 1000);
    }
    if (!state.pollTimer) {
      state.pollTimer = setInterval(() => {
        if (state.activeTab && !state.unsupportedSymbol) {
          fetchOpenInterestAndFunding(state.symbol);
        }
      }, 20000);
    }
    if (!state.watchPollTimer) {
      state.watchPollTimer = setInterval(() => {
        if (state.activeTab) scanWatchlistOnce();
      }, 25000);
    }
  }

  function bindControlsOnce() {
    if (state.initialized) return;
    state.initialized = true;

    const btnSearch = document.getElementById("spBtnAnalyze");
    const inputEl = document.getElementById("spSymbolInput");
    const btnPin = document.getElementById("spBtnPinWatch");
    const btnSound = document.getElementById("spBtnSoundToggle");

    if (btnSearch && inputEl) {
      btnSearch.addEventListener("click", () => {
        const val = inputEl.value.trim();
        if (val) loadSymbol(val);
      });
      inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          const val = inputEl.value.trim();
          if (val) loadSymbol(val);
        }
      });
    }

    if (btnPin && inputEl) {
      btnPin.addEventListener("click", () => {
        const val = normalizePair(inputEl.value.trim() || state.symbol);
        if (!state.customWatchlist.includes(val)) {
          state.customWatchlist = [val, ...state.customWatchlist].slice(0, 3);
        }
        renderWatchlistBar();
        scanWatchlistOnce();
      });
    }

    if (btnSound) {
      btnSound.addEventListener("click", () => {
        state.soundEnabled = !state.soundEnabled;
        btnSound.textContent = state.soundEnabled ? "🔊 Chuông Báo: BẬT" : "🔇 Chuông Báo: TẮT";
        btnSound.className = state.soundEnabled
          ? "px-3 py-1.5 rounded-xl text-xs font-bold border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 transition"
          : "px-3 py-1.5 rounded-xl text-xs font-bold border border-white/15 bg-white/[0.04] text-gray-400 transition";
        if (state.soundEnabled) playSignalBell("LONG");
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
            ? "sp-tf-btn px-2.5 py-1 rounded-lg text-xs font-black bg-amber-400 text-black"
            : "sp-tf-btn px-2.5 py-1 rounded-lg text-xs font-bold bg-white/[0.05] text-gray-300 hover:bg-white/10";
        });
        renderUI();
      });
    });
  }

  // ====== 12. API CÔNG KHAI ĐỂ dashboard_v2.js GỌI (CÁCH LY THEO ĐÚNG GMAIL ĐANG ĐĂNG NHẬP) ======
  window.SignalProTerminal = {
    activate(symbolOpt) {
      state.activeTab = true;
      bindControlsOnce();
      startBackgroundLoops();
      const target = symbolOpt
        ? normalizePair(symbolOpt)
        : (state.radarCandidates.length ? normalizePair(state.radarCandidates[0].symbol) : state.symbol);
      loadSymbol(target);
      setTimeout(scanWatchlistOnce, 1200);
    },
    deactivate() {
      state.activeTab = false;
      closeMainWs();
    },
    openSymbol(rawSymbol) {
      // Tự động chuyển sang tab Phân Tích Tín Hiệu Chuyên Sâu và mở đúng cặp đó
      const navBtn = document.querySelector('.nav-tab[data-tab="tab-signal-pro"]');
      if (navBtn) navBtn.click();
      state.activeTab = true;
      bindControlsOnce();
      startBackgroundLoops();
      loadSymbol(rawSymbol);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    updateCloudContext(ctx) {
      if (!ctx || typeof ctx !== "object") return;
      if (Array.isArray(ctx.radarCandidates)) state.radarCandidates = ctx.radarCandidates;
      if (Array.isArray(ctx.openPositions)) state.openPositions = ctx.openPositions;
      if (ctx.autoAdoptEnabled !== undefined) state.autoAdoptEnabled = Boolean(ctx.autoAdoptEnabled);
      if (ctx.botRunning !== undefined) state.botRunning = Boolean(ctx.botRunning);
      if (state.activeTab) renderWatchlistBar();
    }
  };
})();
