window.TypeStudy = window.TypeStudy || {};

(function (TS) {
  function init() {
    bindSettingsControls();
    bindDictionaryControls();
    bindSyncControls();
    bindDeckManagerControls();
    syncUiFromConfig();
    loadCredsIntoForm();
  }

  function syncUiFromConfig() {
    const c = TS.state.config;
    document.getElementById("cfg-conv-lang").value = c.convLang;
    document.getElementById("cfg-font-size").value = c.fontSize;
    document.getElementById("cfg-font-size-val").textContent = c.fontSize;
    document.getElementById("cfg-ignore-case").checked = c.ignoreCase;
    document.getElementById("cfg-strip-brackets").checked = c.stripBrackets;
    document.getElementById("cfg-simplify-punct").checked = c.simplifyPunct;
    document.getElementById("cfg-stop-on-error").checked = c.stopOnError;
    document.getElementById("cfg-auto-advance").checked = c.autoAdvance;
    document.getElementById("cfg-sound-enabled").checked = c.soundEnabled;
    renderDictTable();
  }

  function bindSettingsControls() {
    const onChange = () => {
      const c = TS.state.config;
      c.convLang = document.getElementById("cfg-conv-lang").value;
      c.fontSize = parseInt(document.getElementById("cfg-font-size").value, 10) || 22;
      document.getElementById("cfg-font-size-val").textContent = c.fontSize;
      c.ignoreCase = document.getElementById("cfg-ignore-case").checked;
      c.stripBrackets = document.getElementById("cfg-strip-brackets").checked;
      c.simplifyPunct = document.getElementById("cfg-simplify-punct").checked;
      c.stopOnError = document.getElementById("cfg-stop-on-error").checked;
      c.autoAdvance = document.getElementById("cfg-auto-advance").checked;
      c.soundEnabled = document.getElementById("cfg-sound-enabled").checked;
      TS.configApi.saveConfig(c);
      TS.App.refreshStudyView();
    };

    [
      "cfg-conv-lang", "cfg-font-size", "cfg-ignore-case", "cfg-strip-brackets",
      "cfg-simplify-punct", "cfg-stop-on-error", "cfg-auto-advance", "cfg-sound-enabled"
    ].forEach((id) => {
      const el = document.getElementById(id);
      el.addEventListener(el.type === "range" ? "input" : "change", onChange);
    });
  }

  function renderDictTable(filterText = "") {
    const tbody = document.getElementById("dict-table-body");
    const q = (filterText || "").toLowerCase();
    tbody.innerHTML = "";
    const dict = TS.state.config.symbolDict || [];

    dict.forEach((entry, idx) => {
      if (q && !`${entry.symbol} ${entry.ko} ${entry.en}`.toLowerCase().includes(q)) return;
      const tr = document.createElement("tr");

      const tdSym = document.createElement("td");
      const inSym = document.createElement("input");
      inSym.value = entry.symbol;
      inSym.addEventListener("change", () => {
        dict[idx].symbol = inSym.value;
        TS.configApi.saveConfig(TS.state.config);
        TS.App.refreshStudyView();
      });
      tdSym.appendChild(inSym);

      const tdKo = document.createElement("td");
      const inKo = document.createElement("input");
      inKo.value = entry.ko;
      inKo.addEventListener("change", () => {
        dict[idx].ko = inKo.value;
        TS.configApi.saveConfig(TS.state.config);
        TS.App.refreshStudyView();
      });
      tdKo.appendChild(inKo);

      const tdEn = document.createElement("td");
      const inEn = document.createElement("input");
      inEn.value = entry.en;
      inEn.addEventListener("change", () => {
        dict[idx].en = inEn.value;
        TS.configApi.saveConfig(TS.state.config);
        TS.App.refreshStudyView();
      });
      tdEn.appendChild(inEn);

      const tdDel = document.createElement("td");
      const delBtn = document.createElement("button");
      delBtn.className = "danger-btn small";
      delBtn.textContent = "삭제";
      delBtn.addEventListener("click", () => {
        dict.splice(idx, 1);
        TS.configApi.saveConfig(TS.state.config);
        renderDictTable(document.getElementById("dict-search").value);
        TS.App.refreshStudyView();
      });
      tdDel.appendChild(delBtn);

      tr.append(tdSym, tdKo, tdEn, tdDel);
      tbody.appendChild(tr);
    });
  }

  function bindDictionaryControls() {
    document.getElementById("dict-search").addEventListener("input", (e) => {
      renderDictTable(e.target.value);
    });

    document.getElementById("btn-dict-add").addEventListener("click", () => {
      TS.state.config.symbolDict.unshift({ symbol: "", ko: "", en: "" });
      TS.configApi.saveConfig(TS.state.config);
      document.getElementById("dict-search").value = "";
      renderDictTable();
    });

    document.getElementById("btn-dict-reset").addEventListener("click", () => {
      if (!confirm("기호 변환 사전을 전기기사 기본값으로 복원할까요?")) return;
      TS.state.config.symbolDict = TS.configApi.clone(TS.DEFAULT_SYMBOL_DICT);
      TS.configApi.saveConfig(TS.state.config);
      renderDictTable();
      TS.App.refreshStudyView();
      TS.configApi.showToast("기본 기호 사전으로 복원되었습니다.");
    });
  }

  function loadCredsIntoForm() {
    const c = TS.configApi.loadSyncCreds();
    document.getElementById("gh-owner").value = c.owner || "";
    document.getElementById("gh-repo").value = c.repo || "";
    document.getElementById("gh-branch").value = c.branch || "main";
    document.getElementById("gh-token").value = c.token || "";
    if (c.owner && c.repo && c.token) {
      TS.GitHubSync.setDotStatus("ready");
    }
  }

  function appendSyncLog(msg) {
    const el = document.getElementById("gh-sync-log");
    const stamp = new Date().toLocaleTimeString();
    el.textContent += `\n[${stamp}] ${msg}`;
    el.scrollTop = el.scrollHeight;
  }

  function bindSyncControls() {
    const readForm = () => ({
      owner: document.getElementById("gh-owner").value.trim(),
      repo: document.getElementById("gh-repo").value.trim(),
      branch: document.getElementById("gh-branch").value.trim() || "main",
      token: document.getElementById("gh-token").value.trim()
    });

    document.getElementById("btn-gh-save").addEventListener("click", () => {
      const c = readForm();
      TS.configApi.saveSyncCreds(c);
      TS.GitHubSync.setDotStatus(c.owner && c.repo && c.token ? "ready" : "offline");
      appendSyncLog("동기화 설정을 이 기기 브라우저에 저장했습니다.");
      TS.configApi.showToast("GitHub 동기화 설정 저장 완료");
    });

    const runSyncTask = async (fn) => {
      TS.configApi.saveSyncCreds(readForm());
      document.getElementById("gh-sync-log").textContent = "";
      try {
        await fn(appendSyncLog);
        syncUiFromConfig();
        await TS.App.reloadDecks();
        TS.configApi.showToast("GitHub 동기화 완료!");
      } catch (err) {
        appendSyncLog("❌ 오류: " + err.message);
        TS.configApi.showToast(err.message, 4200);
      }
    };

    document.getElementById("btn-gh-test").addEventListener("click", () => runSyncTask(TS.GitHubSync.testConnection));
    document.getElementById("btn-gh-smart-sync").addEventListener("click", () => runSyncTask(TS.GitHubSync.smartSync));
    document.getElementById("btn-gh-push").addEventListener("click", () => runSyncTask(TS.GitHubSync.pushAll));
    document.getElementById("btn-gh-pull").addEventListener("click", () => runSyncTask(TS.GitHubSync.pullAll));

    document.getElementById("quick-sync-btn").addEventListener("click", async () => {
      const c = TS.configApi.loadSyncCreds();
      if (!c.owner || !c.repo || !c.token) {
        TS.App.switchTab("sync");
        TS.configApi.showToast("먼저 GitHub 동기화 설정을 입력해 주세요.");
        return;
      }
      TS.configApi.showToast("GitHub 스마트 동기화 중...");
      try {
        await TS.GitHubSync.smartSync(appendSyncLog);
        syncUiFromConfig();
        await TS.App.reloadDecks();
        TS.configApi.showToast("동기화 완료!");
      } catch (err) {
        TS.configApi.showToast("동기화 실패: " + err.message, 4000);
      }
    });
  }

  function renderDeckLibrary() {
    const grid = document.getElementById("deck-list-grid");
    grid.innerHTML = "";
    const decks = TS.state.decks || [];
    if (!decks.length) {
      grid.innerHTML = `<p class="muted-text">저장된 덱이 없습니다. PDF 변환 탭에서 PDF를 변환하거나 JSON 덱을 불러오세요.</p>`;
      return;
    }

    for (const deck of decks) {
      const prog = TS.configApi.getDeckProgress(deck.id);
      const total = (deck.items || []).length;
      const done = (prog.completedIds || []).length;
      const pct = total ? Math.round((done / total) * 100) : 0;

      const card = document.createElement("div");
      card.className = "deck-card";
      card.innerHTML = `
        <div class="deck-card-head">
          <div class="deck-card-title">${escapeHtml(deck.title)}</div>
          <span class="deck-type-badge">${deck.type === "summary" ? "요점정리" : "기출문제"}</span>
        </div>
        <div class="deck-meta">
          문항 ${total}개 · 완료 ${done}개 (${pct}%) · 북마크 ${(prog.bookmarkedIds || []).length}개<br />
          수정일: ${new Date(deck.updatedAt || Date.now()).toLocaleString()}
        </div>
        <div class="progress-track" style="margin:0"><div class="progress-fill" style="width:${pct}%"></div></div>
        <div class="deck-card-actions">
          <button class="primary-btn small act-study">학습 시작</button>
          <button class="ghost-btn small act-edit">편집</button>
          <button class="ghost-btn small act-export">JSON 내보내기</button>
          <button class="danger-btn small act-delete">삭제</button>
        </div>
      `;

      card.querySelector(".act-study").addEventListener("click", () => {
        TS.App.selectDeck(deck.id);
        TS.App.switchTab("study");
      });
      card.querySelector(".act-edit").addEventListener("click", () => {
        TS.ConverterUI.loadDeckIntoEditor(deck);
        TS.App.switchTab("converter");
      });
      card.querySelector(".act-export").addEventListener("click", () => {
        TS.StorageDB.downloadJsonFile(deck, TS.StorageDB.sanitizeFilename(deck.title) + ".json");
      });
      card.querySelector(".act-delete").addEventListener("click", async () => {
        if (!confirm(`"${deck.title}" 덱을 삭제할까요?`)) return;
        await TS.StorageDB.deleteDeck(deck.id);
        await TS.App.reloadDecks();
        TS.configApi.showToast("덱을 삭제했습니다.");
      });

      grid.appendChild(card);
    }
  }

  function bindDeckManagerControls() {
    document.getElementById("import-deck-json-input").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const raw = JSON.parse(await file.text());
        const deck = TS.StorageDB.normalizeImportedDeck(raw);
        await TS.StorageDB.saveDeck(deck);
        await TS.App.reloadDecks(deck.id);
        TS.configApi.showToast(`"${deck.title}" 불러오기 완료!`);
      } catch (err) {
        TS.configApi.showToast("불러오기 실패: " + err.message, 3800);
      }
      e.target.value = "";
    });

    document.getElementById("btn-export-full-backup").addEventListener("click", async () => {
      const decks = await TS.StorageDB.getAllDecks();
      const backup = {
        format: "typestudy-full-backup-v1",
        exportedAt: Date.now(),
        config: TS.state.config,
        progress: TS.state.progress,
        decks
      };
      TS.StorageDB.downloadJsonFile(backup, `typestudy-backup-${new Date().toISOString().slice(0, 10)}.json`);
      TS.configApi.showToast("전체 백업 파일을 내보냈습니다.");
    });

    document.getElementById("import-full-backup-input").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (data.format !== "typestudy-full-backup-v1") {
          throw new Error("전체 백업 파일 형식이 아닙니다.");
        }
        if (data.config) TS.configApi.saveConfig({ ...TS.configApi.clone(TS.DEFAULT_CONFIG), ...data.config });
        if (data.progress) TS.configApi.saveProgress(data.progress);
        if (Array.isArray(data.decks)) {
          for (const d of data.decks) await TS.StorageDB.saveDeck(d);
        }
        syncUiFromConfig();
        await TS.App.reloadDecks();
        TS.configApi.showToast("전체 백업 복원 완료!");
      } catch (err) {
        TS.configApi.showToast("백업 복원 실패: " + err.message, 3800);
      }
      e.target.value = "";
    });

    document.getElementById("btn-restore-demo").addEventListener("click", async () => {
      await TS.App.installDemoDecks(true);
      TS.configApi.showToast("전기기사 샘플 덱을 추가했습니다.");
    });
  }

  function escapeHtml(s) {
    return (s || "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }

  TS.SettingsUI = {
    init,
    syncUiFromConfig,
    renderDeckLibrary
  };
})(window.TypeStudy);
