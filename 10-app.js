window.TypeStudy = window.TypeStudy || {};

(function (TS) {
  let engine = null;
  let filteredItems = [];
  let currentSegments = [];
  let activeSegIdx = 0;

  // Built-in Demo Decks (Electrical Engineer Exam + Summary) so the app works immediately offline/online
  const DEMO_DECKS = [
    {
      id: "demo-ee-exam-2018",
      title: "[샘플] 전기기사 기출 — 전기자기학·전력·기기",
      type: "exam",
      updatedAt: 1700000001000,
      items: [
        {
          id: "demo-q1",
          kind: "question",
          title: "[전기자기학] 1번",
          page: 1,
          prompt: "평면도체 표면에서 d[m] 거리에 점전하 Q[C]이 있을 때 이 전하를 무한원점까지 운반하는데 필요한 일 [J]은?",
          choices: ["Q² / 16πε₀d", "Q² / 8πε₀d", "Q² / 4πε₀d", "Q² / 32πε₀d"],
          answerNum: 1,
          answerText: "Q² / 16πε₀d",
          explanation: "전기영상법으로 -d에 -Q, +d에 +Q가 있다고 가정하면 W = Q² / 16πε₀d [J]이다.",
          notes: "[해설작성자 : 샘플] CBT 오류신고·작성자 메모는 이 영역으로 자동 분리됩니다.",
          images: []
        },
        {
          id: "demo-q2",
          kind: "question",
          title: "[전력공학] 2번",
          page: 6,
          prompt: "3상용 차단기의 정격전압은 170kV이고 정격차단전류가 50kA일 때 차단기의 정격차단용량은 약 몇 MVA인가?",
          choices: ["5000", "10000", "15000", "20000"],
          answerNum: 3,
          answerText: "15000",
          explanation: "Ps = √3 × V × Is = √3 × 170 × 50 ≒ 14722[MVA]이므로 약 15000[MVA]이다.",
          notes: "",
          images: []
        },
        {
          id: "demo-q3",
          kind: "question",
          title: "[전기기기] 3번",
          page: 7,
          prompt: "1차전압 6600V, 2차전압 220V, 주파수 60Hz, 1차권수 1000회의 변압기가 있다. 최대 자속은 약 몇 Wb인가?",
          choices: ["0.020", "0.025", "0.030", "0.032"],
          answerNum: 2,
          answerText: "0.025",
          explanation: "유기기전력 E = 4.44fNΦ 이므로 Φ = E / (4.44 × 60 × 1000) ≒ 0.025[Wb]",
          notes: "",
          images: []
        },
        {
          id: "demo-q4",
          kind: "question",
          title: "[제어공학] 4번",
          page: 9,
          prompt: "특성방정식 s² + 2ζωns + ωn² = 0에서 감쇠진동을 하는 제동비 ζ의 값은?",
          choices: ["ζ > 1", "ζ = 1", "ζ = 0", "0 < ζ < 1"],
          answerNum: 4,
          answerText: "0 < ζ < 1",
          explanation: "ζ > 1 과제동, ζ = 1 임계제동, 0 < ζ < 1 부족제동(감쇠진동), ζ = 0 무제동이다.",
          notes: "",
          images: []
        }
      ]
    },
    {
      id: "demo-ee-summary-dc",
      title: "[샘플] 요점정리 — 전기기기 직류기 핵심",
      type: "summary",
      updatedAt: 1700000002000,
      items: [
        {
          id: "demo-s1",
          kind: "theory",
          title: "1) 직류 발전기의 유기기전력 (p.12)",
          page: 12,
          prompt: "직류 발전기의 유기기전력 공식은 {{E = pZΦN / 60a = KΦN [V]}} 이며, 기전력은 자속 Φ와 회전수 N에 비례한다.",
          choices: [],
          answerNum: null,
          answerText: "",
          explanation: "암기 팁: 60a분의 피자판 (pZΦN / 60a). 병렬회로수 a는 중권 a = p, 파권 a = 2이다.",
          notes: "",
          images: []
        },
        {
          id: "demo-s2",
          kind: "theory",
          title: "2) 전기자 반작용 해결책 (p.14)",
          page: 14,
          prompt: "전기자 반작용의 가장 유효한 대책은 {{보상권선}}을 전기자와 직렬 접속하는 것이며, 주자극 중간에 {{보극}}을 설치하고 {{로커}}로 브러시를 중성축으로 이동한다.",
          choices: [],
          answerNum: null,
          answerText: "",
          explanation: "발전기는 회전 방향, 전동기는 회전 반대 방향으로 브러시를 이동한다.",
          notes: "",
          images: []
        },
        {
          id: "demo-s3",
          kind: "tip",
          title: "Tip: 직류 전동기 토크와 속도 (p.40)",
          page: 40,
          prompt: "토크 {{τ = 9.55 × P / N [N·m] = 0.975 × P / N [kg·m]}} 이며, 최대 효율 조건은 {{고정손 = 가변손}} 이다.",
          choices: [],
          answerNum: null,
          answerText: "",
          explanation: "고정손(철손 + 기계손) = 가변손(동손 + 표유부하손)일 때 효율이 최대가 된다.",
          notes: "",
          images: []
        }
      ]
    }
  ];

  async function init() {
    TS.configApi.applyTheme(TS.state.config.theme);
    document.documentElement.style.setProperty("--typing-font-size", TS.state.config.fontSize + "px");

    engine = new TS.TypingEngine({
      stageEl: document.getElementById("typing-stage"),
      inputEl: document.getElementById("typing-input"),
      origEl: document.getElementById("original-display"),
      overlayEl: document.getElementById("overlay-display"),
      wrapperEl: document.getElementById("overlay-wrapper"),
      caretEl: document.getElementById("smooth-caret"),
      focusOverlayEl: document.getElementById("focus-overlay"),
      statusHintEl: document.getElementById("segment-status-hint"),
      onMetrics: updateHudMetrics,
      onComplete: handleSegmentComplete
    });

    bindGlobalNavigation();
    bindStudyControls();
    TS.ConverterUI.init();
    TS.SettingsUI.init();

    await reloadDecks();
    if (TS.state.decks.length === 0) {
      await installDemoDecks(false);
    }
  }

  async function installDemoDecks(forceOverwrite) {
    for (const d of DEMO_DECKS) {
      const exists = await TS.StorageDB.getDeck(d.id);
      if (!exists || forceOverwrite) {
        const copy = TS.configApi.clone(d);
        if (forceOverwrite && exists) copy.updatedAt = Date.now();
        await TS.StorageDB.saveDeck(copy);
      }
    }
    await reloadDecks(DEMO_DECKS[0].id);
  }

  async function reloadDecks(preferDeckId) {
    TS.state.decks = await TS.StorageDB.getAllDecks();
    TS.SettingsUI.renderDeckLibrary();

    const deckSel = document.getElementById("study-deck-select");
    deckSel.innerHTML = "";
    for (const d of TS.state.decks) {
      const opt = document.createElement("option");
      opt.value = d.id;
      opt.textContent = `${d.type === "summary" ? "[요약]" : "[기출]"} ${d.title}`;
      deckSel.appendChild(opt);
    }

    const nextId = preferDeckId && TS.state.decks.some((d) => d.id === preferDeckId)
      ? preferDeckId
      : (TS.state.activeDeckId && TS.state.decks.some((d) => d.id === TS.state.activeDeckId)
        ? TS.state.activeDeckId
        : (TS.state.decks[0] ? TS.state.decks[0].id : null));

    if (nextId) {
      selectDeck(nextId);
    }
  }

  function getActiveDeck() {
    return TS.state.decks.find((d) => d.id === TS.state.activeDeckId) || null;
  }

  function selectDeck(deckId) {
    TS.state.activeDeckId = deckId;
    const deckSel = document.getElementById("study-deck-select");
    if (deckSel) deckSel.value = deckId;
    const prog = TS.configApi.getDeckProgress(deckId);
    TS.state.activeItemIndex = prog.lastItemIndex || 0;
    renderScopeControls();
    rebuildFilteredItems();
    loadActiveItem();
  }

  function renderScopeControls() {
    const wrap = document.getElementById("study-scope-controls");
    wrap.innerHTML = "";
    const deck = getActiveDeck();
    if (!deck) return;
    const cfg = TS.state.config;

    if (deck.type === "exam") {
      const mkCheck = (label, checked, onToggle) => {
        const lbl = document.createElement("label");
        lbl.className = "check-label";
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = checked;
        cb.addEventListener("change", () => {
          onToggle(cb.checked);
          TS.configApi.saveConfig(cfg);
          loadActiveItem();
        });
        lbl.append(cb, document.createTextNode(label));
        return lbl;
      };

      wrap.appendChild(mkCheck("문제", cfg.examScope.question, (v) => { cfg.examScope.question = v; }));

      const chSel = document.createElement("select");
      chSel.className = "compact-select";
      chSel.title = "보기 학습 방식";
      chSel.innerHTML = `
        <option value="quiz">보기: 객관식 풀기</option>
        <option value="type">보기: 직접 타이핑</option>
        <option value="off">보기: 숨김</option>
      `;
      chSel.value = cfg.examScope.choicesMode || "quiz";
      chSel.addEventListener("change", () => {
        cfg.examScope.choicesMode = chSel.value;
        TS.configApi.saveConfig(cfg);
        loadActiveItem();
      });
      wrap.appendChild(chSel);

      wrap.appendChild(mkCheck("정답", cfg.examScope.answer, (v) => { cfg.examScope.answer = v; }));
      wrap.appendChild(mkCheck("해설", cfg.examScope.explanation, (v) => { cfg.examScope.explanation = v; }));
    } else {
      const sumSel = document.createElement("select");
      sumSel.className = "compact-select";
      sumSel.innerHTML = `
        <option value="full">이론: 전체 문장·공식 타이핑</option>
        <option value="cloze">이론: 핵심 키워드·공식 집중</option>
      `;
      sumSel.value = cfg.summaryScope.mode || "full";
      sumSel.addEventListener("change", () => {
        cfg.summaryScope.mode = sumSel.value;
        TS.configApi.saveConfig(cfg);
        loadActiveItem();
      });
      wrap.appendChild(sumSel);
    }
  }

  function rebuildFilteredItems() {
    const deck = getActiveDeck();
    if (!deck) {
      filteredItems = [];
      return;
    }
    const prog = TS.configApi.getDeckProgress(deck.id);
    const filter = TS.state.activeFilter;
    filteredItems = (deck.items || []).filter((it) => {
      if (filter === "bookmarked") return prog.bookmarkedIds.includes(it.id);
      if (filter === "wrong") return prog.wrongIds.includes(it.id);
      if (filter === "uncompleted") return !prog.completedIds.includes(it.id);
      return true;
    });

    if (TS.state.activeItemIndex >= filteredItems.length) {
      TS.state.activeItemIndex = Math.max(0, filteredItems.length - 1);
    }

    const jumpSel = document.getElementById("study-item-jump");
    jumpSel.innerHTML = "";
    filteredItems.forEach((it, idx) => {
      const opt = document.createElement("option");
      opt.value = idx;
      const star = prog.bookmarkedIds.includes(it.id) ? "★ " : "";
      const done = prog.completedIds.includes(it.id) ? "✓ " : "";
      opt.textContent = `${done}${star}${idx + 1}. ${it.title || it.id}`;
      jumpSel.appendChild(opt);
    });
    jumpSel.value = String(TS.state.activeItemIndex);
  }

  function buildSegmentsForItem(deck, item) {
    const cfg = TS.state.config;
    const segs = [];

    if (deck.type === "exam" || item.kind === "question") {
      if (cfg.examScope.question && item.prompt) {
        segs.push({ key: "question", label: "문제", text: item.prompt });
      }
      if (cfg.examScope.choicesMode === "type" && item.choices && item.choices.length) {
        const joined = item.choices.map((c, i) => `${i + 1}) ${c}`).join(" / ");
        segs.push({ key: "choices", label: "보기", text: joined });
      }
      if (cfg.examScope.answer) {
        const ansStr = item.answerText || (item.answerNum ? `${item.answerNum}번` : "");
        if (ansStr) {
          const fullAns = item.answerNum && item.answerText ? `${item.answerNum}번 ${item.answerText}` : ansStr;
          segs.push({ key: "answer", label: "정답", text: fullAns });
        }
      }
      if (cfg.examScope.explanation && item.explanation) {
        segs.push({ key: "explanation", label: "풀이과정", text: item.explanation });
      }
    } else {
      // Summary item
      if (item.prompt) {
        if (cfg.summaryScope.mode === "cloze") {
          const keyText = TS.SymbolConverter.extractClozeText(item.prompt);
          segs.push({
            key: "cloze",
            label: "핵심 키워드",
            text: keyText,
            origOverride: item.prompt.replace(/\{\{([^}]+)\}\}/g, "【 $1 】")
          });
        } else {
          segs.push({ key: "theory", label: item.kind === "tip" ? "Tip" : "이론·공식", text: item.prompt });
        }
      }
      if (item.answerText) {
        segs.push({ key: "answer", label: "정답", text: item.answerText });
      }
      if (item.explanation) {
        segs.push({ key: "explanation", label: "해설·암기팁", text: item.explanation });
      }
    }

    // Fallback so there is always at least one segment
    if (segs.length === 0) {
      segs.push({ key: "fallback", label: "본문", text: item.prompt || item.explanation || item.title || "내용 없음" });
    }
    return segs;
  }

  function loadActiveItem() {
    updateQuickToggleLabels();
    const deck = getActiveDeck();
    if (!deck || filteredItems.length === 0) {
      document.getElementById("hud-item-badge").textContent = "0 / 0";
      document.getElementById("hud-item-title").textContent = "표시할 문항이 없습니다 (필터를 확인하세요)";
      engine.loadText("");
      return;
    }

    const idx = TS.state.activeItemIndex;
    const item = filteredItems[idx];
    const prog = TS.configApi.getDeckProgress(deck.id);
    prog.lastItemIndex = idx;
    TS.configApi.saveProgress(TS.state.progress);

    document.getElementById("study-item-jump").value = String(idx);
    document.getElementById("hud-item-badge").textContent = `${idx + 1} / ${filteredItems.length}`;
    document.getElementById("hud-item-title").textContent = item.title || `${idx + 1}번`;

    const starBtn = document.getElementById("btn-bookmark");
    const isStar = prog.bookmarkedIds.includes(item.id);
    starBtn.textContent = isStar ? "★" : "☆";
    starBtn.classList.toggle("active", isStar);

    const pct = Math.round(((prog.completedIds.length) / Math.max(deck.items.length, 1)) * 100);
    document.getElementById("study-progress-fill").style.width = pct + "%";

    // Render Attached Images
    const workspace = document.getElementById("study-workspace");
    const mediaPane = document.getElementById("study-media-pane");
    const mediaList = document.getElementById("study-media-list");
    mediaList.innerHTML = "";
    if (item.images && item.images.length > 0) {
      workspace.classList.add("has-media");
      mediaPane.classList.remove("hidden");
      item.images.forEach((src) => {
        const img = document.createElement("img");
        img.src = src;
        img.alt = "문항 첨부 그림";
        img.addEventListener("click", () => openZoomModal(src));
        mediaList.appendChild(img);
      });
    } else {
      workspace.classList.remove("has-media");
      mediaPane.classList.add("hidden");
    }

    // Render Multiple-Choice Quiz Box if enabled
    const quizBox = document.getElementById("quiz-choices-box");
    const quizGrid = document.getElementById("quiz-choices-grid");
    const quizFeedback = document.getElementById("quiz-feedback");
    quizFeedback.textContent = "";
    quizFeedback.className = "quiz-feedback";

    const showQuiz = (deck.type === "exam" || item.kind === "question") &&
      TS.state.config.examScope.choicesMode === "quiz" &&
      item.choices && item.choices.length > 0;

    if (showQuiz) {
      quizBox.classList.remove("hidden");
      quizGrid.innerHTML = "";
      const numLabels = ["①", "②", "③", "④"];
      item.choices.forEach((choiceText, ci) => {
        const btn = document.createElement("button");
        btn.className = "choice-btn";
        btn.textContent = `${numLabels[ci] || (ci + 1) + "."} ${choiceText}`;
        btn.addEventListener("click", () => {
          quizGrid.querySelectorAll(".choice-btn").forEach((b) => b.classList.remove("correct", "wrong"));
          if (!item.answerNum) {
            btn.classList.add("correct");
            quizFeedback.textContent = "선택됨 (정답 번호 미지정 문항)";
            quizFeedback.className = "quiz-feedback ok";
          } else if (ci + 1 === item.answerNum) {
            btn.classList.add("correct");
            quizFeedback.textContent = "정답입니다! 풀이과정으로 집중해 보세요.";
            quizFeedback.className = "quiz-feedback ok";
          } else {
            btn.classList.add("wrong");
            const rightBtn = quizGrid.children[item.answerNum - 1];
            if (rightBtn) rightBtn.classList.add("correct");
            quizFeedback.textContent = `오답! 정답은 ${item.answerNum}번입니다.`;
            quizFeedback.className = "quiz-feedback no";
            if (!prog.wrongIds.includes(item.id)) {
              prog.wrongIds.push(item.id);
              TS.configApi.saveProgress(TS.state.progress);
            }
          }
          engine.focus();
        });
        quizGrid.appendChild(btn);
      });
    } else {
      quizBox.classList.add("hidden");
    }

    // Filtered CBT Notes accordion
    const notesBox = document.getElementById("study-notes-box");
    const notesContent = document.getElementById("study-notes-content");
    if (item.notes && item.notes.trim()) {
      notesBox.classList.remove("hidden");
      notesBox.open = false;
      notesContent.textContent = item.notes;
    } else {
      notesBox.classList.add("hidden");
    }

    // Build typing segments & load first
    currentSegments = buildSegmentsForItem(deck, item);
    activeSegIdx = 0;
    loadActiveSegment();
  }

  function loadActiveSegment() {
    const seg = currentSegments[activeSegIdx];
    if (!seg) return;

    document.getElementById("hud-section-badge").textContent = seg.label;
    const convLangLabel = TS.state.config.convLang === "en" ? "영어 변환" : "한글 변환";
    document.getElementById("conv-label-text").textContent = `${convLangLabel} · 직접 입력 (오타 시 입력 글자 붉게 표시)`;

    renderSegmentPills();
    engine.loadText(seg.text, seg.origOverride);
    engine.focus();
  }

  function renderSegmentPills() {
    const wrap = document.getElementById("segment-pills");
    wrap.innerHTML = "";
    currentSegments.forEach((seg, i) => {
      const btn = document.createElement("button");
      btn.className = "seg-pill" + (i === activeSegIdx ? " active" : "") + (seg.done ? " done" : "");
      btn.textContent = (seg.done ? "✓ " : "") + seg.label;
      btn.addEventListener("click", () => {
        activeSegIdx = i;
        loadActiveSegment();
      });
      wrap.appendChild(btn);
    });
  }

  function updateHudMetrics({ cpm, acc, errors }) {
    document.getElementById("hud-cpm").textContent = cpm;
    document.getElementById("hud-acc").textContent = acc + "%";
    document.getElementById("hud-err").textContent = errors;
  }

  function handleSegmentComplete({ cpm, acc, errors }) {
    const seg = currentSegments[activeSegIdx];
    if (seg) seg.done = true;
    renderSegmentPills();

    const deck = getActiveDeck();
    const item = filteredItems[TS.state.activeItemIndex];
    if (deck && item) {
      const prog = TS.configApi.getDeckProgress(deck.id);
      if (acc < 90 || errors >= 5) {
        if (!prog.wrongIds.includes(item.id)) prog.wrongIds.push(item.id);
      }
      const allDone = currentSegments.every((s) => s.done);
      if (allDone && !prog.completedIds.includes(item.id)) {
        prog.completedIds.push(item.id);
      }
      const prev = prog.stats[item.id] || { bestCpm: 0 };
      prog.stats[item.id] = {
        bestCpm: Math.max(prev.bestCpm || 0, cpm),
        lastAcc: acc,
        errors
      };
      TS.configApi.saveProgress(TS.state.progress);
      TS.SettingsUI.renderDeckLibrary();
    }

    TS.configApi.showToast(`구간 완료! ${cpm} 타수 · 정확도 ${acc}%`, 1800);

    if (TS.state.config.autoAdvance) {
      setTimeout(() => {
        if (activeSegIdx < currentSegments.length - 1) {
          activeSegIdx++;
          loadActiveSegment();
        } else if (TS.state.activeItemIndex < filteredItems.length - 1) {
          TS.state.activeItemIndex++;
          loadActiveItem();
        } else {
          TS.configApi.showToast("🎉 현재 덱의 마지막 문항까지 완료했습니다!", 3200);
        }
      }, 450);
    }
  }

  function updateQuickToggleLabels() {
    const c = TS.state.config;
    const langBtn = document.getElementById("toggle-conv-lang");
    langBtn.textContent = `변환: ${c.convLang === "en" ? "영어" : "한글"}`;
    langBtn.classList.add("active");

    const lenBtn = document.getElementById("toggle-lenient");
    const isLenient = c.ignoreCase || c.stripBrackets;
    lenBtn.textContent = `관대 판정: ${isLenient ? "ON" : "OFF"}`;
    lenBtn.classList.toggle("active", isLenient);

    const sndBtn = document.getElementById("toggle-sound");
    sndBtn.textContent = `타건음: ${c.soundEnabled ? "ON" : "OFF"}`;
    sndBtn.classList.toggle("active", c.soundEnabled);
  }

  function bindStudyControls() {
    document.getElementById("study-deck-select").addEventListener("change", (e) => {
      selectDeck(e.target.value);
    });

    document.getElementById("study-filter-select").addEventListener("change", (e) => {
      TS.state.activeFilter = e.target.value;
      TS.state.activeItemIndex = 0;
      rebuildFilteredItems();
      loadActiveItem();
    });

    document.getElementById("study-item-jump").addEventListener("change", (e) => {
      TS.state.activeItemIndex = parseInt(e.target.value, 10) || 0;
      loadActiveItem();
    });

    document.getElementById("toggle-conv-lang").addEventListener("click", () => {
      TS.state.config.convLang = TS.state.config.convLang === "ko" ? "en" : "ko";
      TS.configApi.saveConfig(TS.state.config);
      TS.SettingsUI.syncUiFromConfig();
      loadActiveSegment();
      updateQuickToggleLabels();
    });

    document.getElementById("toggle-lenient").addEventListener("click", () => {
      const next = !(TS.state.config.ignoreCase || TS.state.config.stripBrackets);
      TS.state.config.ignoreCase = next;
      TS.state.config.stripBrackets = next;
      TS.state.config.simplifyPunct = next;
      TS.configApi.saveConfig(TS.state.config);
      TS.SettingsUI.syncUiFromConfig();
      loadActiveSegment();
      updateQuickToggleLabels();
    });

    document.getElementById("toggle-sound").addEventListener("click", () => {
      TS.state.config.soundEnabled = !TS.state.config.soundEnabled;
      TS.configApi.saveConfig(TS.state.config);
      TS.SettingsUI.syncUiFromConfig();
      updateQuickToggleLabels();
    });

    document.getElementById("btn-bookmark").addEventListener("click", toggleCurrentBookmark);

    document.getElementById("btn-edit-current").addEventListener("click", () => {
      const deck = getActiveDeck();
      if (!deck) return;
      TS.ConverterUI.loadDeckIntoEditor(deck);
      switchTab("converter");
    });

    document.getElementById("btn-prev-item").addEventListener("click", () => {
      if (TS.state.activeItemIndex > 0) {
        TS.state.activeItemIndex--;
        loadActiveItem();
      }
    });

    document.getElementById("btn-next-item").addEventListener("click", () => {
      if (TS.state.activeItemIndex < filteredItems.length - 1) {
        TS.state.activeItemIndex++;
        loadActiveItem();
      }
    });

    document.getElementById("btn-restart-seg").addEventListener("click", () => engine.reset(true));

    document.getElementById("btn-skip-seg").addEventListener("click", () => {
      if (activeSegIdx < currentSegments.length - 1) {
        activeSegIdx++;
        loadActiveSegment();
      } else if (TS.state.activeItemIndex < filteredItems.length - 1) {
        TS.state.activeItemIndex++;
        loadActiveItem();
      }
    });

    document.getElementById("btn-media-zoom").addEventListener("click", () => {
      const firstImg = document.querySelector("#study-media-list img");
      if (firstImg) openZoomModal(firstImg.src);
    });

    // Global keyboard shortcuts for external keyboard workflow
    window.addEventListener("keydown", (e) => {
      const studyActive = document.getElementById("tab-study").classList.contains("active");
      if (!studyActive) return;

      if (e.ctrlKey && e.key === "ArrowRight") {
        e.preventDefault();
        if (TS.state.activeItemIndex < filteredItems.length - 1) {
          TS.state.activeItemIndex++;
          loadActiveItem();
        }
      } else if (e.ctrlKey && e.key === "ArrowLeft") {
        e.preventDefault();
        if (TS.state.activeItemIndex > 0) {
          TS.state.activeItemIndex--;
          loadActiveItem();
        }
      } else if (e.ctrlKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleCurrentBookmark();
      }
    });
  }

  function toggleCurrentBookmark() {
    const deck = getActiveDeck();
    const item = filteredItems[TS.state.activeItemIndex];
    if (!deck || !item) return;
    const prog = TS.configApi.getDeckProgress(deck.id);
    const idx = prog.bookmarkedIds.indexOf(item.id);
    if (idx === -1) prog.bookmarkedIds.push(item.id);
    else prog.bookmarkedIds.splice(idx, 1);
    TS.configApi.saveProgress(TS.state.progress);
    const starBtn = document.getElementById("btn-bookmark");
    const on = idx === -1;
    starBtn.textContent = on ? "★" : "☆";
    starBtn.classList.toggle("active", on);
    TS.configApi.showToast(on ? "북마크 추가 ★" : "북마크 해제");
  }

  function openZoomModal(src) {
    document.getElementById("zoom-modal-img").src = src;
    document.getElementById("zoom-modal").classList.remove("hidden");
  }

  function switchTab(tabName) {
    document.querySelectorAll(".nav-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tabName);
    });
    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `tab-${tabName}`);
    });
    if (tabName === "study") {
      setTimeout(() => engine && engine.focus(), 60);
    } else if (tabName === "decks") {
      TS.SettingsUI.renderDeckLibrary();
    }
  }

  function bindGlobalNavigation() {
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });
    document.getElementById("brand-home").addEventListener("click", () => switchTab("study"));

    document.getElementById("quick-theme-select").addEventListener("change", (e) => {
      TS.state.config.theme = e.target.value;
      TS.configApi.saveConfig(TS.state.config);
    });

    document.querySelectorAll("[data-close-modal]").forEach((el) => {
      el.addEventListener("click", () => {
        document.getElementById(el.dataset.closeModal).classList.add("hidden");
      });
    });
  }

  function refreshStudyView() {
    updateQuickToggleLabels();
    if (currentSegments.length) loadActiveSegment();
  }

  TS.App = {
    init,
    reloadDecks,
    selectDeck,
    switchTab,
    refreshStudyView,
    installDemoDecks
  };

  window.addEventListener("DOMContentLoaded", init);
})(window.TypeStudy);
