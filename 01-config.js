window.TypeStudy = window.TypeStudy || {};

(function (TS) {
  const STORAGE_KEYS = {
    CONFIG: "typestudy_config_v1",
    SYNC_CREDS: "typestudy_gh_creds_v1",
    PROGRESS: "typestudy_progress_v1"
  };

  const DEFAULT_SYMBOL_DICT = [
    { symbol: "π", ko: "파이", en: "pi" },
    { symbol: "Ω", ko: "옴", en: "ohm" },
    { symbol: "℧", ko: "모", en: "mho" },
    { symbol: "ε", ko: "입실론", en: "epsilon" },
    { symbol: "ϵ", ko: "입실론", en: "epsilon" },
    { symbol: "μ", ko: "뮤", en: "mu" },
    { symbol: "Φ", ko: "파이", en: "phi" },
    { symbol: "φ", ko: "파이", en: "phi" },
    { symbol: "ϕ", ko: "파이", en: "phi" },
    { symbol: "θ", ko: "세타", en: "theta" },
    { symbol: "Θ", ko: "세타", en: "theta" },
    { symbol: "ω", ko: "오메가", en: "omega" },
    { symbol: "ζ", ko: "제타", en: "zeta" },
    { symbol: "α", ko: "알파", en: "alpha" },
    { symbol: "β", ko: "베타", en: "beta" },
    { symbol: "γ", ko: "감마", en: "gamma" },
    { symbol: "δ", ko: "델타", en: "delta" },
    { symbol: "Δ", ko: "델타", en: "delta" },
    { symbol: "△", ko: "델타", en: "delta" },
    { symbol: "λ", ko: "람다", en: "lambda" },
    { symbol: "η", ko: "에타", en: "eta" },
    { symbol: "τ", ko: "타우", en: "tau" },
    { symbol: "σ", ko: "시그마", en: "sigma" },
    { symbol: "Σ", ko: "시그마", en: "sigma" },
    { symbol: "ρ", ko: "로우", en: "rho" },
    { symbol: "ψ", ko: "프사이", en: "psi" },
    { symbol: "Ψ", ko: "프사이", en: "psi" },
    { symbol: "ξ", ko: "크사이", en: "xi" },
    { symbol: "√", ko: "루트", en: "sqrt" },
    { symbol: "∂", ko: "라운드", en: "d" },
    { symbol: "∫", ko: "적분", en: "int" },
    { symbol: "∝", ko: "비례", en: "prop" },
    { symbol: "∞", ko: "무한대", en: "inf" },
    { symbol: "±", ko: "+-", en: "+-" },
    { symbol: "×", ko: "*", en: "*" },
    { symbol: "÷", ko: "/", en: "/" },
    { symbol: "²", ko: "^2", en: "^2" },
    { symbol: "³", ko: "^3", en: "^3" },
    { symbol: "⁻¹", ko: "^-1", en: "^-1" },
    { symbol: "°", ko: "도", en: "deg" },
    { symbol: "⇒", ko: "->", en: "->" },
    { symbol: "→", ko: "->", en: "->" },
    { symbol: "∴", ko: "따라서", en: "therefore" },
    { symbol: "∵", ko: "왜냐하면", en: "because" },
    { symbol: "≤", ko: "<=", en: "<=" },
    { symbol: "≥", ko: ">=", en: ">=" },
    { symbol: "≠", ko: "!=", en: "!=" },
    { symbol: "≒", ko: "약", en: "approx" },
    { symbol: "≈", ko: "약", en: "approx" },
    { symbol: "∠", ko: "각", en: "angle" },
    { symbol: "↑", ko: "증가", en: "up" },
    { symbol: "↓", ko: "감소", en: "down" },
    { symbol: "①", ko: "1.", en: "1." },
    { symbol: "②", ko: "2.", en: "2." },
    { symbol: "③", ko: "3.", en: "3." },
    { symbol: "④", ko: "4.", en: "4." }
  ];

  const DEFAULT_EXCLUDE_PATTERNS = [
    "www.comcbt.com",
    "최강 자격증 기출문제 전자문제집 CBT",
    "해설을 제공해 주신 모든 분들께 감사 드립니다",
    "기출문제 해설은 최강 자격증",
    "All rights reserved",
    "www.e-dasan.net",
    "/값진 노력속에 성장 중인 .* 응원합니다!!/",
    "/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}/",
    "/^\\s*\\d{6,10}\\s*$/"
  ];

  const DEFAULT_CONFIG = {
    theme: "monkey-dark",
    convLang: "ko",
    fontSize: 22,
    ignoreCase: true,
    stripBrackets: true,
    simplifyPunct: true,
    stopOnError: false,
    autoAdvance: true,
    soundEnabled: false,
    examScope: {
      question: true,
      choicesMode: "quiz", // "off" | "quiz" | "type"
      answer: true,
      explanation: true
    },
    summaryScope: {
      mode: "full" // "full" | "cloze"
    },
    symbolDict: DEFAULT_SYMBOL_DICT,
    excludePatterns: DEFAULT_EXCLUDE_PATTERNS,
    updatedAt: 0
  };

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CONFIG);
      if (!raw) return clone(DEFAULT_CONFIG);
      const parsed = JSON.parse(raw);
      return {
        ...clone(DEFAULT_CONFIG),
        ...parsed,
        examScope: { ...DEFAULT_CONFIG.examScope, ...(parsed.examScope || {}) },
        summaryScope: { ...DEFAULT_CONFIG.summaryScope, ...(parsed.summaryScope || {}) },
        symbolDict: Array.isArray(parsed.symbolDict) && parsed.symbolDict.length
          ? parsed.symbolDict
          : clone(DEFAULT_SYMBOL_DICT),
        excludePatterns: Array.isArray(parsed.excludePatterns) && parsed.excludePatterns.length
          ? parsed.excludePatterns
          : clone(DEFAULT_EXCLUDE_PATTERNS)
      };
    } catch (e) {
      return clone(DEFAULT_CONFIG);
    }
  }

  function saveConfig(cfg) {
    cfg.updatedAt = Date.now();
    TS.state.config = cfg;
    localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(cfg));
    applyTheme(cfg.theme);
    document.documentElement.style.setProperty("--typing-font-size", cfg.fontSize + "px");
  }

  function applyTheme(themeName) {
    document.documentElement.setAttribute("data-theme", themeName || "monkey-dark");
    const sel = document.getElementById("quick-theme-select");
    if (sel) sel.value = themeName || "monkey-dark";
  }

  function loadSyncCreds() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SYNC_CREDS);
      return raw ? JSON.parse(raw) : { owner: "", repo: "", branch: "main", token: "" };
    } catch (e) {
      return { owner: "", repo: "", branch: "main", token: "" };
    }
  }

  function saveSyncCreds(creds) {
    localStorage.setItem(STORAGE_KEYS.SYNC_CREDS, JSON.stringify(creds));
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PROGRESS);
      return raw ? JSON.parse(raw) : { decks: {}, updatedAt: 0 };
    } catch (e) {
      return { decks: {}, updatedAt: 0 };
    }
  }

  function saveProgress(progress) {
    progress.updatedAt = Date.now();
    TS.state.progress = progress;
    localStorage.setItem(STORAGE_KEYS.PROGRESS, JSON.stringify(progress));
  }

  function getDeckProgress(deckId) {
    const prog = TS.state.progress;
    if (!prog.decks[deckId]) {
      prog.decks[deckId] = {
        lastItemIndex: 0,
        completedIds: [],
        bookmarkedIds: [],
        wrongIds: [],
        stats: {} // itemId -> { bestCpm, lastAcc, errors }
      };
    }
    return prog.decks[deckId];
  }

  let toastTimer = null;
  function showToast(msg, duration = 2600) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), duration);
  }

  TS.STORAGE_KEYS = STORAGE_KEYS;
  TS.DEFAULT_SYMBOL_DICT = DEFAULT_SYMBOL_DICT;
  TS.DEFAULT_EXCLUDE_PATTERNS = DEFAULT_EXCLUDE_PATTERNS;
  TS.DEFAULT_CONFIG = DEFAULT_CONFIG;

  TS.state = {
    config: loadConfig(),
    progress: loadProgress(),
    decks: [],
    activeDeckId: null,
    activeItemIndex: 0,
    activeFilter: "all"
  };

  TS.configApi = {
    clone,
    loadConfig,
    saveConfig,
    applyTheme,
    loadSyncCreds,
    saveSyncCreds,
    loadProgress,
    saveProgress,
    getDeckProgress,
    showToast
  };
})(window.TypeStudy);
