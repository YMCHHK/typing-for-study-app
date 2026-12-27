window.TypeStudy = window.TypeStudy || {};

(function (TS) {
  const DB_NAME = "TypeStudyDB";
  const DB_VERSION = 1;
  const STORE_DECKS = "decks";

  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_DECKS)) {
          db.createObjectStore(STORE_DECKS, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function getAllDecks() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_DECKS, "readonly");
      const req = tx.objectStore(STORE_DECKS).getAll();
      req.onsuccess = () => {
        const list = (req.result || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function getDeck(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_DECKS, "readonly");
      const req = tx.objectStore(STORE_DECKS).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveDeck(deck) {
    if (!deck.id) {
      deck.id = "deck-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
    }
    deck.updatedAt = deck.updatedAt || Date.now();
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_DECKS, "readwrite");
      tx.objectStore(STORE_DECKS).put(deck);
      tx.oncomplete = () => resolve(deck);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function deleteDeck(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_DECKS, "readwrite");
      tx.objectStore(STORE_DECKS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function downloadJsonFile(obj, filename) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function sanitizeFilename(name) {
    return (name || "deck").replace(/[\\/:*?"<>|]+/g, "_").trim() || "deck";
  }

  function normalizeImportedDeck(raw) {
    if (Array.isArray(raw)) {
      return {
        id: "deck-" + Date.now(),
        title: "불러온 문제집 (" + new Date().toLocaleDateString() + ")",
        type: "exam",
        items: raw.map(normalizeItem),
        updatedAt: Date.now()
      };
    }
    if (!raw || !Array.isArray(raw.items)) {
      throw new Error("유효한 TypeStudy 덱 JSON 형식이 아닙니다. (items 배열 필요)");
    }
    return {
      id: raw.id || "deck-" + Date.now(),
      title: raw.title || "이름 없는 덱",
      type: raw.type === "summary" ? "summary" : "exam",
      items: raw.items.map(normalizeItem),
      updatedAt: raw.updatedAt || Date.now()
    };
  }

  function normalizeItem(it, idx) {
    return {
      id: it.id || "item-" + (idx + 1),
      kind: it.kind || "question",
      title: it.title || `${idx + 1}번`,
      page: it.page || 1,
      prompt: it.prompt || "",
      choices: Array.isArray(it.choices) ? it.choices : [],
      answerNum: it.answerNum ? Number(it.answerNum) : null,
      answerText: it.answerText || "",
      explanation: it.explanation || "",
      notes: it.notes || "",
      images: Array.isArray(it.images) ? it.images : []
    };
  }

  TS.StorageDB = {
    getAllDecks,
    getDeck,
    saveDeck,
    deleteDeck,
    downloadJsonFile,
    sanitizeFilename,
    normalizeImportedDeck
  };
})(window.TypeStudy);
