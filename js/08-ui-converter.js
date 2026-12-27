window.TypeStudy = window.TypeStudy || {};

(function (TS) {
  let currentPdfDoc = null;
  let currentPdfPage = 1;
  let workingDeck = {
    id: null,
    title: "",
    type: "exam",
    items: []
  };
  let selectedIdx = -1;

  // Crop drag state
  let isDragging = false;
  let dragStart = null;
  let cropRect = null; // in canvas pixel coordinates

  function init() {
    const fileInput = document.getElementById("pdf-file-input");
    const excludeArea = document.getElementById("conv-exclude-patterns");
    excludeArea.value = (TS.state.config.excludePatterns || []).join("\n");

    document.getElementById("btn-toggle-watermark-cfg").addEventListener("click", () => {
      document.getElementById("watermark-config-box").classList.toggle("hidden");
    });

    fileInput.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      await loadPdfFile(file);
    });

    document.getElementById("btn-run-pdf-parse").addEventListener("click", runParse);
    document.getElementById("btn-pdf-prev").addEventListener("click", () => renderPdfPage(currentPdfPage - 1));
    document.getElementById("btn-pdf-next").addEventListener("click", () => renderPdfPage(currentPdfPage + 1));
    document.getElementById("btn-jump-pdf-page").addEventListener("click", () => {
      const p = parseInt(document.getElementById("edit-page").value, 10) || 1;
      renderPdfPage(p);
    });

    document.getElementById("btn-crop-attach").addEventListener("click", attachCroppedImage);
    document.getElementById("btn-crop-clear").addEventListener("click", clearCropSelection);

    document.getElementById("editor-item-select").addEventListener("change", (e) => {
      commitEditorToWorkingItem();
      selectItem(parseInt(e.target.value, 10));
    });

    document.getElementById("btn-add-item").addEventListener("click", () => {
      commitEditorToWorkingItem();
      const newItem = {
        id: "item-" + Date.now(),
        kind: workingDeck.type === "summary" ? "theory" : "question",
        title: `${workingDeck.items.length + 1}번`,
        page: currentPdfPage || 1,
        prompt: "",
        choices: [],
        answerNum: null,
        answerText: "",
        explanation: "",
        notes: "",
        images: []
      };
      workingDeck.items.push(newItem);
      refreshEditorSelect(workingDeck.items.length - 1);
    });

    document.getElementById("btn-delete-item").addEventListener("click", () => {
      if (selectedIdx < 0 || selectedIdx >= workingDeck.items.length) return;
      workingDeck.items.splice(selectedIdx, 1);
      refreshEditorSelect(Math.min(selectedIdx, workingDeck.items.length - 1));
    });

    document.getElementById("btn-save-deck-db").addEventListener("click", saveWorkingDeckToDb);
    document.getElementById("btn-export-converter-json").addEventListener("click", exportWorkingDeckJson);

    document.getElementById("btn-copy-ai-prompt").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(TS.PdfParser.AI_CONVERSION_PROMPT);
        TS.configApi.showToast("AI 정제 프롬프트를 복사했습니다!");
      } catch (e) {
        TS.configApi.showToast("클립보드 복사 권한을 확인해 주세요.");
      }
    });

    document.getElementById("btn-open-ai-import").addEventListener("click", () => {
      document.getElementById("ai-json-textarea").value = "";
      document.getElementById("ai-import-modal").classList.remove("hidden");
    });

    document.getElementById("btn-apply-ai-json").addEventListener("click", () => {
      const text = document.getElementById("ai-json-textarea").value.trim();
      if (!text) return;
      try {
        // Strip markdown ```json fences if pasted directly from AI
        const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
        const parsed = JSON.parse(cleaned);
        const normalized = TS.StorageDB.normalizeImportedDeck(parsed);
        loadDeckIntoEditor(normalized);
        document.getElementById("ai-import-modal").classList.add("hidden");
        TS.configApi.showToast(`AI JSON 불러오기 완료 (${normalized.items.length}개 문항)`);
      } catch (err) {
        TS.configApi.showToast("JSON 파싱 오류: " + err.message, 3800);
      }
    });

    initCropDragEvents();
  }

  async function loadPdfFile(file) {
    const metaEl = document.getElementById("pdf-file-meta");
    const bar = document.getElementById("conv-progress-bar");
    const statusText = document.getElementById("conv-status-text");
    bar.classList.remove("hidden");
    statusText.textContent = "PDF.js 엔진 및 파일 로딩 중...";

    try {
      const pdfjsLib = await TS.PdfParser.ensurePdfJs();
      const buf = await file.arrayBuffer();
      currentPdfDoc = await pdfjsLib.getDocument({ data: buf }).promise;
      const total = currentPdfDoc.numPages;

      metaEl.textContent = `${file.name} (${total}페이지, ${(file.size / 1024 / 1024).toFixed(2)} MB)`;
      document.getElementById("conv-total-pages").textContent = `/ ${total}p`;
      document.getElementById("conv-page-start").value = 1;
      document.getElementById("conv-page-start").max = total;
      document.getElementById("conv-page-end").max = total;

      // Auto-guess document type & sensible default page range
      const titleGuess = file.name.replace(/\.pdf$/i, "");
      document.getElementById("conv-deck-title").value = titleGuess;
      if (total > 35 || /요점|속전속결|이론|요약/.test(titleGuess)) {
        document.getElementById("conv-doc-type").value = "summary";
        document.getElementById("conv-page-end").value = Math.min(total, 20);
      } else {
        document.getElementById("conv-doc-type").value = "exam";
        document.getElementById("conv-page-end").value = total;
      }

      statusText.textContent = `PDF 로드 완료 (${total}페이지). 범위를 확인하고 'PDF 파싱 실행'을 누르세요.`;
      await renderPdfPage(1);
    } catch (err) {
      statusText.textContent = "PDF 로드 실패: " + err.message;
      TS.configApi.showToast("PDF 로드 실패: " + err.message, 4000);
    }
  }

  async function renderPdfPage(pageNum) {
    if (!currentPdfDoc) return;
    currentPdfPage = Math.max(1, Math.min(currentPdfDoc.numPages, pageNum));
    document.getElementById("pdf-canvas-page-info").textContent = `페이지 ${currentPdfPage} / ${currentPdfDoc.numPages}`;
    clearCropSelection();
    const canvas = document.getElementById("pdf-render-canvas");
    await TS.PdfParser.renderPageToCanvas(currentPdfDoc, currentPdfPage, canvas, 1.5);
  }

  async function runParse() {
    if (!currentPdfDoc) {
      TS.configApi.showToast("먼저 PDF 파일을 선택해 주세요.");
      return;
    }

    const docType = document.getElementById("conv-doc-type").value;
    const pageStart = parseInt(document.getElementById("conv-page-start").value, 10) || 1;
    const pageEnd = parseInt(document.getElementById("conv-page-end").value, 10) || currentPdfDoc.numPages;
    const filterCbtNoise = document.getElementById("opt-filter-cbt-noise").checked;
    const restoreHwp = document.getElementById("opt-restore-hwp").checked;
    const excludePatterns = document.getElementById("conv-exclude-patterns").value
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    // Save updated watermark exclude list to config
    TS.state.config.excludePatterns = excludePatterns;
    TS.configApi.saveConfig(TS.state.config);

    const bar = document.getElementById("conv-progress-bar");
    const statusText = document.getElementById("conv-status-text");
    bar.classList.remove("hidden");

    try {
      const opts = { pageStart, pageEnd, filterCbtNoise, restoreHwp, excludePatterns };
      const items = docType === "exam"
        ? await TS.PdfParser.parseCbtExamPdf(currentPdfDoc, opts, (m) => { statusText.textContent = m; })
        : await TS.PdfParser.parseSummaryPdf(currentPdfDoc, opts, (m) => { statusText.textContent = m; });

      workingDeck = {
        id: "deck-" + Date.now(),
        title: document.getElementById("conv-deck-title").value.trim() || "새 학습 덱",
        type: docType,
        items,
        updatedAt: Date.now()
      };

      refreshEditorSelect(items.length > 0 ? 0 : -1);
      statusText.textContent = `파싱 완료! 총 ${items.length}개 항목 추출됨. 우측 편집기에서 검수하거나 그림을 크롭해 첨부한 뒤 '덱으로 저장'을 누르세요.`;
      TS.configApi.showToast(`${items.length}개 문항 추출 완료!`);
    } catch (err) {
      statusText.textContent = "파싱 중 오류: " + err.message;
      TS.configApi.showToast("파싱 오류: " + err.message, 4000);
    }
  }

  function loadDeckIntoEditor(deck) {
    workingDeck = TS.configApi.clone(deck);
    document.getElementById("conv-deck-title").value = workingDeck.title || "";
    document.getElementById("conv-doc-type").value = workingDeck.type || "exam";
    refreshEditorSelect(workingDeck.items.length > 0 ? 0 : -1);
  }

  function refreshEditorSelect(nextIndex) {
    const sel = document.getElementById("editor-item-select");
    const badge = document.getElementById("editor-count-badge");
    badge.textContent = `${workingDeck.items.length}개 문항`;
    sel.innerHTML = "";
    workingDeck.items.forEach((it, idx) => {
      const opt = document.createElement("option");
      opt.value = idx;
      opt.textContent = `${idx + 1}. ${it.title || "제목 없음"} (p.${it.page || 1})`;
      sel.appendChild(opt);
    });
    if (nextIndex >= 0 && nextIndex < workingDeck.items.length) {
      sel.value = String(nextIndex);
      selectItem(nextIndex);
    } else {
      selectedIdx = -1;
      clearEditorFields();
    }
  }

  function clearEditorFields() {
    document.getElementById("edit-title").value = "";
    document.getElementById("edit-kind").value = "question";
    document.getElementById("edit-page").value = 1;
    document.getElementById("edit-prompt").value = "";
    document.getElementById("edit-choices").value = "";
    document.getElementById("edit-answer-num").value = "";
    document.getElementById("edit-answer-text").value = "";
    document.getElementById("edit-explanation").value = "";
    document.getElementById("edit-notes").value = "";
    document.getElementById("edit-images-list").innerHTML = "";
  }

  function selectItem(idx) {
    if (idx < 0 || idx >= workingDeck.items.length) return;
    selectedIdx = idx;
    const it = workingDeck.items[idx];
    document.getElementById("edit-title").value = it.title || "";
    document.getElementById("edit-kind").value = it.kind || "question";
    document.getElementById("edit-page").value = it.page || 1;
    document.getElementById("edit-prompt").value = it.prompt || "";
    document.getElementById("edit-choices").value = (it.choices || []).join("\n");
    document.getElementById("edit-answer-num").value = it.answerNum || "";
    document.getElementById("edit-answer-text").value = it.answerText || "";
    document.getElementById("edit-explanation").value = it.explanation || "";
    document.getElementById("edit-notes").value = it.notes || "";
    renderItemImages();
  }

  function commitEditorToWorkingItem() {
    if (selectedIdx < 0 || selectedIdx >= workingDeck.items.length) return;
    const it = workingDeck.items[selectedIdx];
    it.title = document.getElementById("edit-title").value.trim();
    it.kind = document.getElementById("edit-kind").value;
    it.page = parseInt(document.getElementById("edit-page").value, 10) || 1;
    it.prompt = document.getElementById("edit-prompt").value.trim();
    it.choices = document.getElementById("edit-choices").value
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const ansNum = parseInt(document.getElementById("edit-answer-num").value, 10);
    it.answerNum = ansNum >= 1 && ansNum <= 4 ? ansNum : null;
    it.answerText = document.getElementById("edit-answer-text").value.trim();
    it.explanation = document.getElementById("edit-explanation").value.trim();
    it.notes = document.getElementById("edit-notes").value.trim();
  }

  function renderItemImages() {
    const wrap = document.getElementById("edit-images-list");
    wrap.innerHTML = "";
    if (selectedIdx < 0) return;
    const imgs = workingDeck.items[selectedIdx].images || [];
    if (!imgs.length) {
      wrap.innerHTML = `<span class="muted-text">첨부된 그림 없음 (좌측 PDF에서 드래그해 추가 가능)</span>`;
      return;
    }
    imgs.forEach((src, i) => {
      const box = document.createElement("div");
      box.className = "edit-thumb";
      const img = document.createElement("img");
      img.src = src;
      const del = document.createElement("button");
      del.textContent = "✕";
      del.title = "그림 삭제";
      del.addEventListener("click", () => {
        workingDeck.items[selectedIdx].images.splice(i, 1);
        renderItemImages();
      });
      box.appendChild(img);
      box.appendChild(del);
      wrap.appendChild(box);
    });
  }

  function initCropDragEvents() {
    const container = document.getElementById("pdf-canvas-container");
    const canvas = document.getElementById("pdf-render-canvas");
    const rectEl = document.getElementById("crop-selection-rect");

    function getPointerPos(ev) {
      const rect = canvas.getBoundingClientRect();
      const clientX = ev.touches ? ev.touches[0].clientX : ev.clientX;
      const clientY = ev.touches ? ev.touches[0].clientY : ev.clientY;
      return {
        dispX: Math.max(0, Math.min(rect.width, clientX - rect.left)),
        dispY: Math.max(0, Math.min(rect.height, clientY - rect.top)),
        offsetLeft: canvas.offsetLeft,
        offsetTop: canvas.offsetTop,
        scaleX: canvas.width / Math.max(rect.width, 1),
        scaleY: canvas.height / Math.max(rect.height, 1)
      };
    }

    const onStart = (ev) => {
      if (!currentPdfDoc || ev.target !== canvas) return;
      isDragging = true;
      dragStart = getPointerPos(ev);
      rectEl.classList.remove("hidden");
    };

    const onMove = (ev) => {
      if (!isDragging || !dragStart) return;
      const cur = getPointerPos(ev);
      const x = Math.min(dragStart.dispX, cur.dispX);
      const y = Math.min(dragStart.dispY, cur.dispY);
      const w = Math.abs(cur.dispX - dragStart.dispX);
      const h = Math.abs(cur.dispY - dragStart.dispY);

      rectEl.style.left = (cur.offsetLeft + x) + "px";
      rectEl.style.top = (cur.offsetTop + y) + "px";
      rectEl.style.width = w + "px";
      rectEl.style.height = h + "px";

      cropRect = {
        x: x * cur.scaleX,
        y: y * cur.scaleY,
        w: w * cur.scaleX,
        h: h * cur.scaleY
      };
    };

    const onEnd = () => {
      if (!isDragging) return;
      isDragging = false;
      const valid = cropRect && cropRect.w > 12 && cropRect.h > 12;
      document.getElementById("btn-crop-attach").disabled = !valid;
    };

    container.addEventListener("mousedown", onStart);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onEnd);

    container.addEventListener("touchstart", onStart, { passive: true });
    container.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
  }

  function clearCropSelection() {
    cropRect = null;
    document.getElementById("crop-selection-rect").classList.add("hidden");
    document.getElementById("btn-crop-attach").disabled = true;
  }

  function attachCroppedImage() {
    if (selectedIdx < 0) {
      TS.configApi.showToast("먼저 우측에서 그림을 붙일 문항을 선택(또는 추가)해 주세요.");
      return;
    }
    if (!cropRect) return;
    const canvas = document.getElementById("pdf-render-canvas");
    const webp = TS.PdfParser.cropCanvasToWebP(canvas, cropRect);
    if (!webp) {
      TS.configApi.showToast("선택 영역이 너무 작습니다.");
      return;
    }
    workingDeck.items[selectedIdx].images = workingDeck.items[selectedIdx].images || [];
    workingDeck.items[selectedIdx].images.push(webp);
    renderItemImages();
    clearCropSelection();
    TS.configApi.showToast("그림을 WebP로 압축해 현재 문항에 첨부했습니다!");
  }

  async function saveWorkingDeckToDb() {
    commitEditorToWorkingItem();
    workingDeck.title = document.getElementById("conv-deck-title").value.trim() || "새 학습 덱";
    workingDeck.type = document.getElementById("conv-doc-type").value;
    workingDeck.updatedAt = Date.now();

    if (!workingDeck.items.length) {
      TS.configApi.showToast("저장할 문항이 없습니다. PDF를 파싱하거나 문항을 추가하세요.");
      return;
    }
    await TS.StorageDB.saveDeck(workingDeck);
    await TS.App.reloadDecks(workingDeck.id);
    TS.configApi.showToast(`"${workingDeck.title}" 덱 저장 완료! 학습 탭에서 바로 시작할 수 있습니다.`);
  }

  function exportWorkingDeckJson() {
    commitEditorToWorkingItem();
    workingDeck.title = document.getElementById("conv-deck-title").value.trim() || "typestudy-deck";
    workingDeck.type = document.getElementById("conv-doc-type").value;
    workingDeck.updatedAt = Date.now();
    if (!workingDeck.items.length) {
      TS.configApi.showToast("내보낼 문항이 없습니다.");
      return;
    }
    const fname = TS.StorageDB.sanitizeFilename(workingDeck.title) + ".json";
    TS.StorageDB.downloadJsonFile(workingDeck, fname);
    TS.configApi.showToast(`${fname} 다운로드 완료`);
  }

  TS.ConverterUI = {
    init,
    loadDeckIntoEditor
  };
})(window.TypeStudy);
