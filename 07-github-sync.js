window.TypeStudy = window.TypeStudy || {};

(function (TS) {
  const API_BASE = "https://api.github.com";

  // Safe UTF-8 <-> Base64 conversion without call stack overflow on multi-MB JSON bundles
  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    const chunkSize = 0x8000;
    let binary = "";
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function base64ToUtf8(b64) {
    const binary = atob(b64.replace(/\s/g, ""));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  function getCreds() {
    const c = TS.configApi.loadSyncCreds();
    if (!c.owner || !c.repo || !c.token) {
      throw new Error("GitHub 사용자명, 저장소명, 토큰을 먼저 입력하고 저장해 주세요.");
    }
    c.branch = c.branch || "main";
    return c;
  }

  function headers(token, accept = "application/vnd.github+json") {
    return {
      "Authorization": `Bearer ${token}`,
      "Accept": accept,
      "X-GitHub-Api-Version": "2022-11-28"
    };
  }

  function setDotStatus(status) {
    const dot = document.getElementById("nav-sync-dot");
    if (!dot) return;
    dot.className = "sync-dot " + status;
  }

  async function testConnection(logFn = () => {}) {
    const c = getCreds();
    setDotStatus("syncing");
    logFn(`연결 확인 중: ${c.owner}/${c.repo} (${c.branch})...`);
    const res = await fetch(`${API_BASE}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}`, {
      headers: headers(c.token)
    });
    if (!res.ok) {
      setDotStatus("error");
      const msg = res.status === 401
        ? "인증 실패 (401): 토큰이 잘못되었거나 만료되었습니다."
        : res.status === 404
        ? "저장소를 찾을 수 없습니다 (404): 사용자명·저장소명 또는 토큰의 저장소 접근 권한을 확인하세요."
        : `오류 (${res.status}): ${res.statusText}`;
      throw new Error(msg);
    }
    const repo = await res.json();
    setDotStatus("ready");
    const visibility = repo.private ? "Private(비공개 - 안전)" : "⚠️ Public(공개 상태! Private으로 변경 권장)";
    logFn(`연결 성공! 저장소: ${repo.full_name} / 공개범위: ${visibility}`);
    return repo;
  }

  /**
   * Get file metadata (sha) via JSON API. Returns null if 404.
   */
  async function getFileMeta(c, path) {
    const url = `${API_BASE}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${path}?ref=${encodeURIComponent(c.branch)}`;
    const res = await fetch(url, { headers: headers(c.token) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`파일 조회 실패 (${path}, HTTP ${res.status})`);
    return await res.json();
  }

  /**
   * Read JSON file cleanly, supporting files > 1MB via GitHub raw accept header.
   */
  async function readJsonFile(c, path) {
    const url = `${API_BASE}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${path}?ref=${encodeURIComponent(c.branch)}`;
    const res = await fetch(url, {
      headers: headers(c.token, "application/vnd.github.raw")
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`파일 다운로드 실패 (${path}, HTTP ${res.status})`);
    const text = await res.text();
    return JSON.parse(text);
  }

  /**
   * Create or update a JSON file on GitHub Private Repo.
   */
  async function writeJsonFile(c, path, dataObj, commitMsg) {
    const existing = await getFileMeta(c, path);
    const body = {
      message: commitMsg || `Update ${path}`,
      content: utf8ToBase64(JSON.stringify(dataObj, null, 2)),
      branch: c.branch
    };
    if (existing && existing.sha) {
      body.sha = existing.sha;
    }

    const url = `${API_BASE}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${path}`;
    const res = await fetch(url, {
      method: "PUT",
      headers: {
        ...headers(c.token),
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`업로드 실패 (${path}, HTTP ${res.status}): ${errBody.slice(0, 140)}`);
    }
    return await res.json();
  }

  async function pushAll(logFn = () => {}) {
    const c = getCreds();
    setDotStatus("syncing");
    try {
      const decks = await TS.StorageDB.getAllDecks();
      logFn(`[Push 시작] 로컬 덱 ${decks.length}개, 설정, 진도 업로드 중...`);

      const index = {
        updatedAt: Date.now(),
        decks: decks.map((d) => ({
          id: d.id,
          title: d.title,
          type: d.type,
          count: (d.items || []).length,
          updatedAt: d.updatedAt || Date.now()
        }))
      };

      for (const deck of decks) {
        logFn(`  ↑ decks/${deck.id}.json (${deck.title})`);
        await writeJsonFile(c, `decks/${deck.id}.json`, deck, `Sync deck: ${deck.title}`);
      }
      logFn("  ↑ decks/index.json");
      await writeJsonFile(c, "decks/index.json", index, "Update decks index");

      logFn("  ↑ user/progress.json");
      await writeJsonFile(c, "user/progress.json", TS.state.progress, "Sync study progress");

      logFn("  ↑ user/config.json");
      await writeJsonFile(c, "user/config.json", TS.state.config, "Sync user config & dictionary");

      setDotStatus("ready");
      logFn("✅ 모든 로컬 데이터가 GitHub 비공개 저장소에 업로드되었습니다.");
    } catch (err) {
      setDotStatus("error");
      throw err;
    }
  }

  async function pullAll(logFn = () => {}) {
    const c = getCreds();
    setDotStatus("syncing");
    try {
      logFn("[Pull 시작] GitHub 비공개 저장소에서 데이터 확인 중...");
      const remoteIndex = await readJsonFile(c, "decks/index.json");
      if (remoteIndex && Array.isArray(remoteIndex.decks)) {
        for (const meta of remoteIndex.decks) {
          logFn(`  ↓ decks/${meta.id}.json (${meta.title})`);
          const deck = await readJsonFile(c, `decks/${meta.id}.json`);
          if (deck) await TS.StorageDB.saveDeck(deck);
        }
      } else {
        logFn("  (원격에 저장된 덱 목록이 아직 없습니다.)");
      }

      const remoteProg = await readJsonFile(c, "user/progress.json");
      if (remoteProg) {
        TS.configApi.saveProgress(remoteProg);
        logFn("  ↓ user/progress.json 적용 완료");
      }

      const remoteCfg = await readJsonFile(c, "user/config.json");
      if (remoteCfg) {
        TS.configApi.saveConfig({ ...TS.configApi.clone(TS.DEFAULT_CONFIG), ...remoteCfg });
        logFn("  ↓ user/config.json 적용 완료");
      }

      setDotStatus("ready");
      logFn("✅ GitHub 최신 데이터를 이 기기에 반영했습니다.");
    } catch (err) {
      setDotStatus("error");
      throw err;
    }
  }

  /**
   * Smart two-way sync comparing updatedAt timestamps per deck, config, and progress.
   */
  async function smartSync(logFn = () => {}) {
    const c = getCreds();
    setDotStatus("syncing");
    try {
      logFn("[스마트 동기화 시작] 로컬 ↔ GitHub 변경 사항 비교 중...");
      const localDecks = await TS.StorageDB.getAllDecks();
      const localMap = new Map(localDecks.map((d) => [d.id, d]));

      const remoteIndex = (await readJsonFile(c, "decks/index.json")) || { decks: [] };
      const remoteMap = new Map((remoteIndex.decks || []).map((m) => [m.id, m]));
      const allIds = new Set([...localMap.keys(), ...remoteMap.keys()]);

      const finalIndexList = [];
      let indexChanged = false;

      for (const id of allIds) {
        const loc = localMap.get(id);
        const rem = remoteMap.get(id);

        if (loc && (!rem || (loc.updatedAt || 0) > (rem.updatedAt || 0))) {
          logFn(`  ↑ 업로드: ${loc.title} (로컬이 최신)`);
          await writeJsonFile(c, `decks/${id}.json`, loc, `Sync deck: ${loc.title}`);
          finalIndexList.push({ id: loc.id, title: loc.title, type: loc.type, count: loc.items.length, updatedAt: loc.updatedAt });
          indexChanged = true;
        } else if (rem && (!loc || (rem.updatedAt || 0) > (loc.updatedAt || 0))) {
          logFn(`  ↓ 다운로드: ${rem.title} (GitHub가 최신)`);
          const deck = await readJsonFile(c, `decks/${id}.json`);
          if (deck) {
            await TS.StorageDB.saveDeck(deck);
            finalIndexList.push({ id: deck.id, title: deck.title, type: deck.type, count: deck.items.length, updatedAt: deck.updatedAt });
          }
        } else if (loc) {
          finalIndexList.push({ id: loc.id, title: loc.title, type: loc.type, count: loc.items.length, updatedAt: loc.updatedAt });
        }
      }

      if (indexChanged || !remoteIndex.updatedAt) {
        await writeJsonFile(c, "decks/index.json", { updatedAt: Date.now(), decks: finalIndexList }, "Update decks index");
      }

      // Sync Progress (merge completed/bookmarked sets + newer lastItemIndex)
      const remoteProg = await readJsonFile(c, "user/progress.json");
      if (!remoteProg || (TS.state.progress.updatedAt || 0) >= (remoteProg.updatedAt || 0)) {
        logFn("  ↑ 진도·오답 업로드");
        await writeJsonFile(c, "user/progress.json", TS.state.progress, "Sync progress");
      } else {
        logFn("  ↓ 진도·오답 다운로드");
        TS.configApi.saveProgress(remoteProg);
      }

      // Sync Config & Custom Dictionary
      const remoteCfg = await readJsonFile(c, "user/config.json");
      if (!remoteCfg || (TS.state.config.updatedAt || 0) >= (remoteCfg.updatedAt || 0)) {
        logFn("  ↑ 설정·기호사전 업로드");
        await writeJsonFile(c, "user/config.json", TS.state.config, "Sync config");
      } else {
        logFn("  ↓ 설정·기호사전 다운로드");
        TS.configApi.saveConfig({ ...TS.configApi.clone(TS.DEFAULT_CONFIG), ...remoteCfg });
      }

      setDotStatus("ready");
      logFn("✅ 양방향 스마트 동기화가 완료되었습니다.");
    } catch (err) {
      setDotStatus("error");
      throw err;
    }
  }

  TS.GitHubSync = {
    testConnection,
    pushAll,
    pullAll,
    smartSync,
    setDotStatus
  };
})(window.TypeStudy);
