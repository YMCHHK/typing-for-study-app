window.TypeStudy = window.TypeStudy || {};

(function (TS) {
  const PDFJS_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
  const PDFJS_WORKER = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

  let pdfjsReadyPromise = null;

  function ensurePdfJs() {
    if (window.pdfjsLib) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
      return Promise.resolve(window.pdfjsLib);
    }
    if (pdfjsReadyPromise) return pdfjsReadyPromise;

    pdfjsReadyPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = PDFJS_CDN;
      script.async = true;
      script.onload = () => {
        if (!window.pdfjsLib) {
          reject(new Error("PDF.js 로드에 실패했습니다."));
          return;
        }
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
        resolve(window.pdfjsLib);
      };
      script.onerror = () => reject(new Error("PDF.js CDN에 연결할 수 없습니다. 인터넷 연결을 확인하세요."));
      document.head.appendChild(script);
    });
    return pdfjsReadyPromise;
  }

  function compileExcludeMatchers(patterns) {
    return (patterns || []).map((p) => {
      const s = (p || "").trim();
      if (!s) return null;
      if (s.startsWith("/") && s.endsWith("/") && s.length > 2) {
        try {
          return new RegExp(s.slice(1, -1), "gi");
        } catch (e) {
          return null;
        }
      }
      return s;
    }).filter(Boolean);
  }

  function stripExcludedText(line, matchers) {
    let out = line;
    for (const m of matchers) {
      if (m instanceof RegExp) {
        out = out.replace(m, "");
      } else {
        out = out.split(m).join("");
      }
    }
    return out.trim();
  }

  /**
   * Extract lines from a PDF page with optional 2-column splitting (for CBT exam PDFs).
   */
  async function extractPageLines(pdfDoc, pageNum, opts) {
    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.0 });
    const textContent = await page.getTextContent();
    const midX = viewport.width / 2;

    const items = textContent.items
      .filter((it) => it.str && it.str.trim() !== "")
      .map((it) => ({
        str: it.str,
        x: it.transform[4],
        y: it.transform[5],
        w: it.width || 0
      }));

    // Drop very top/bottom repeated header/footer margins if requested
    const filtered = items.filter((it) => {
      if (opts.docType === "exam") {
        // Keep last page full for answer table
        if (pageNum === pdfDoc.numPages) return true;
        return it.y > 28 && it.y < viewport.height - 32;
      }
      return it.y > 26 && it.y < viewport.height - 26;
    });

    function groupToLines(arr) {
      // Sort top-to-bottom (descending Y), then left-to-right (ascending X)
      arr.sort((a, b) => {
        if (Math.abs(a.y - b.y) > 4.5) return b.y - a.y;
        return a.x - b.x;
      });
      const lines = [];
      let curY = null;
      let curParts = [];
      for (const it of arr) {
        if (curY === null || Math.abs(it.y - curY) > 4.5) {
          if (curParts.length) lines.push(curParts.join(" ").replace(/\s+/g, " ").trim());
          curY = it.y;
          curParts = [it.str];
        } else {
          curParts.push(it.str);
        }
      }
      if (curParts.length) lines.push(curParts.join(" ").replace(/\s+/g, " ").trim());
      return lines;
    }

    let rawLines = [];
    if (opts.twoColumn) {
      const left = filtered.filter((it) => it.x < midX - 10);
      const right = filtered.filter((it) => it.x >= midX - 10);
      rawLines = [...groupToLines(left), ...groupToLines(right)];
    } else {
      rawLines = groupToLines(filtered);
    }

    const matchers = opts.excludeMatchers || [];
    const cleaned = [];
    for (let line of rawLines) {
      if (opts.restoreHwp) {
        line = TS.SymbolConverter.restoreHwpMathChars(line);
      }
      line = stripExcludedText(line, matchers);
      if (line) cleaned.push({ text: line, page: pageNum });
    }
    return cleaned;
  }

  /**
   * Separate CBT explanation noise ([해설작성자], 오류신고/반론 안내 등) into notes.
   */
  function separateCbtNoise(explText) {
    if (!explText) return { clean: "", notes: "" };
    const lines = explText.split("\n");
    const cleanLines = [];
    const noteLines = [];
    let inErrorBlock = false;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      if (/아래와 같은 오류 신고가 있었습니다|오류 신고 내용|오류신고 반론|추가 오류 신고|관리자 입니다|참고로 정답 변경은 오류 신고/.test(line)) {
        inErrorBlock = true;
        noteLines.push(line);
        continue;
      }
      if (/^\[해설작성자\s*:/.test(line)) {
        noteLines.push(line);
        continue;
      }
      if (/^\[규정 개정\]/.test(line)) {
        noteLines.push(line);
        continue;
      }
      if (inErrorBlock) {
        noteLines.push(line);
      } else {
        cleanLines.push(line);
      }
    }
    return {
      clean: cleanLines.join("\n").trim(),
      notes: noteLines.join("\n").trim()
    };
  }

  /**
   * Parse CBT 2-column exam PDF into structured question items.
   */
  async function parseCbtExamPdf(pdfDoc, opts, onProgress) {
    const startP = Math.max(1, opts.pageStart || 1);
    const endP = Math.min(pdfDoc.numPages, opts.pageEnd || pdfDoc.numPages);
    const excludeMatchers = compileExcludeMatchers(opts.excludePatterns);

    const allLines = [];
    for (let p = startP; p <= endP; p++) {
      onProgress(`CBT 기출 분석 중... (${p} / ${endP} 페이지)`);
      const lines = await extractPageLines(pdfDoc, p, {
        docType: "exam",
        twoColumn: true,
        restoreHwp: opts.restoreHwp,
        excludeMatchers
      });
      allLines.push(...lines);
    }

    // Parse items by question number pattern: "1. ..." ~ "100. ..."
    const items = [];
    let current = null;
    let mode = "prompt"; // "prompt" | "explanation"
    let currentSubject = "";

    const flushCurrent = () => {
      if (!current) return;
      // Extract choices ①②③④ from prompt block
      const fullPrompt = current.promptLines.join("\n");
      const choiceSplit = fullPrompt.split(/(?=[①②③④])/);
      let promptBody = choiceSplit[0].trim();
      const choices = [];
      for (let i = 1; i < choiceSplit.length; i++) {
        const c = choiceSplit[i].replace(/^[①②③④]\s*/, "").trim();
        if (c) choices.push(c);
      }

      const rawExpl = current.explLines.join("\n").trim();
      let cleanExpl = rawExpl;
      let notes = "";
      if (opts.filterCbtNoise) {
        const sep = separateCbtNoise(rawExpl);
        cleanExpl = sep.clean;
        notes = sep.notes;
      }

      items.push({
        id: "q-" + current.num + "-" + items.length,
        kind: "question",
        title: (currentSubject ? `[${currentSubject}] ` : "") + `${current.num}번`,
        page: current.page,
        prompt: promptBody,
        choices: choices.slice(0, 4),
        answerNum: null,
        answerText: "",
        explanation: cleanExpl,
        notes: notes,
        images: []
      });
      current = null;
    };

    for (const entry of allLines) {
      const line = entry.text;

      // Detect subject header e.g. "1과목 : 전기자기학"
      const subjMatch = line.match(/^\d+\s*과목\s*[:：]\s*(.+)$/);
      if (subjMatch) {
        currentSubject = subjMatch[1].trim();
        continue;
      }

      // Stop before copyright / answer key footer block on last page
      if (/본 해설집의 저작권은|전자문제집 CBT란\?/.test(line)) {
        break;
      }

      // New question starts with "1." ~ "120."
      const qMatch = line.match(/^(\d{1,3})\.\s+(.+)$/);
      if (qMatch) {
        const num = parseInt(qMatch[1], 10);
        const expectedMin = current ? Math.max(1, current.num) : 1;
        const looksLikeNewQ = !current || (num > current.num && num <= current.num + 5) || (num === 1 && current.num > 15);
        if (num >= 1 && num <= 120 && looksLikeNewQ && expectedMin >= 1) {
          flushCurrent();
          current = {
            num,
            page: entry.page,
            promptLines: [qMatch[2].trim()],
            explLines: []
          };
          mode = "prompt";
          continue;
        }
      }

      if (!current) continue;

      if (/^<\s*문제\s*해설\s*>$/.test(line)) {
        mode = "explanation";
        continue;
      }

      if (mode === "prompt") {
        current.promptLines.push(line);
      } else {
        current.explLines.push(line);
      }
    }
    flushCurrent();

    // Try extracting answer table from the last page (digits 1~4 sequence)
    try {
      const lastPageLines = await extractPageLines(pdfDoc, pdfDoc.numPages, {
        docType: "exam",
        twoColumn: false,
        restoreHwp: false,
        excludeMatchers: []
      });
      const lastText = lastPageLines.map((l) => l.text).join(" ");
      // Heuristic: collect standalone 1-4 digits appearing after "오답 및 오탈자가 수정된" or "1 2 3 4 5 6 7 8 9 10"
      const idx = lastText.search(/1\s*2\s*3\s*4\s*5/);
      if (idx !== -1) {
        const tail = lastText.slice(idx);
        const tokens = tail.match(/\b[1-4]\b/g) || [];
        // Note: table headers also contain 1 2 3 4, so only auto-apply if user reviews;
        // Better: parse explicit "답은 X번" or "정답 X" inside explanation first!
        for (const item of items) {
          const m = (item.explanation + "\n" + item.notes).match(/(?:정답|답)\s*(?:은|:)?\s*([1-4])\s*번?/);
          if (m) {
            item.answerNum = parseInt(m[1], 10);
          }
        }
        // Fallback fill from answer table tokens only if clean count matches
        if (tokens.length >= items.length && items.every((it) => !it.answerNum)) {
          // Skip first 4 header digits "1 2 3 4"
          const offset = tokens.length >= items.length + 4 ? 4 : 0;
          items.forEach((it, i) => {
            const val = parseInt(tokens[i + offset], 10);
            if (val >= 1 && val <= 4) it.answerNum = val;
          });
        }
      }
    } catch (e) {
      // Ignore answer key parse errors
    }

    // Populate answerText from matched choice if available
    for (const it of items) {
      if (it.answerNum && it.choices[it.answerNum - 1]) {
        it.answerText = it.choices[it.answerNum - 1];
      }
    }

    return items;
  }

  /**
   * Parse Summary Textbook PDF (e.g. 속전속결) by section headings, Tips, and embedded problems.
   */
  async function parseSummaryPdf(pdfDoc, opts, onProgress) {
    const startP = Math.max(1, opts.pageStart || 1);
    const endP = Math.min(pdfDoc.numPages, opts.pageEnd || Math.min(pdfDoc.numPages, startP + 19));
    const excludeMatchers = compileExcludeMatchers(opts.excludePatterns);

    const items = [];
    let current = null;

    const flush = () => {
      if (!current) return;
      const body = current.lines.join("\n").trim();
      if (body.length < 6) {
        current = null;
        return;
      }
      // Split embedded 해설 / 정답 if present
      let prompt = body;
      let explanation = "";
      let answerText = "";
      let answerNum = null;
      const choices = [];

      if (current.kind === "check" || current.kind === "question") {
        const parts = body.split(/(?:^|\n)\s*해설\s*(?:\n|$)/);
        if (parts.length > 1) {
          prompt = parts[0].trim();
          explanation = parts.slice(1).join("\n").trim();
        }
        const ansMatch = (prompt + "\n" + explanation).match(/정답\s*([①②③④1-4])/);
        if (ansMatch) {
          const map = { "①": 1, "②": 2, "③": 3, "④": 4 };
          answerNum = map[ansMatch[1]] || parseInt(ansMatch[1], 10) || null;
        }
        const cSplit = prompt.split(/(?=[①②③④])/);
        if (cSplit.length > 1) {
          prompt = cSplit[0].trim();
          for (let i = 1; i < cSplit.length; i++) {
            choices.push(cSplit[i].replace(/^[①②③④]\s*/, "").trim());
          }
          if (answerNum && choices[answerNum - 1]) {
            answerText = choices[answerNum - 1];
          }
        }
      }

      items.push({
        id: "sum-" + current.page + "-" + items.length,
        kind: current.kind,
        title: current.title,
        page: current.page,
        prompt,
        choices: choices.slice(0, 4),
        answerNum,
        answerText,
        explanation,
        notes: "",
        images: []
      });
      current = null;
    };

    for (let p = startP; p <= endP; p++) {
      onProgress(`요점정리 교재 분석 중... (${p} / ${endP} 페이지)`);
      const lines = await extractPageLines(pdfDoc, p, {
        docType: "summary",
        twoColumn: false,
        restoreHwp: opts.restoreHwp,
        excludeMatchers
      });

      for (const entry of lines) {
        const line = entry.text;
        // Skip standalone page numbers
        if (/^\d{1,3}$/.test(line)) continue;

        // Detect numbered exam item inside textbook: "01 기사 16년 3회"
        const examItem = line.match(/^(\d{2})\s+(기사|산업|산기)\s+\d{2}년/);
        if (examItem) {
          flush();
          current = { kind: "question", title: `기출 ${line}`, page: p, lines: [] };
          continue;
        }

        // Detect Tip box
        if (/^Tip\b/i.test(line)) {
          flush();
          current = { kind: "tip", title: `Tip (p.${p})`, page: p, lines: [line.replace(/^Tip\s*/i, "")] };
          continue;
        }

        // Detect 개념확인
        if (/개\s*·?\s*념\s*·?\s*확\s*·?\s*인/.test(line)) {
          flush();
          current = { kind: "check", title: `${line} (p.${p})`, page: p, lines: [] };
          continue;
        }

        // Detect Section heading: "1) ...", "2. ...", "(1) ..."
        if (/^(?:\d+\)\s+|\d+\.\s+[가-힣A-Za-z])/.test(line) && line.length < 48) {
          flush();
          current = { kind: "theory", title: `${line} (p.${p})`, page: p, lines: [] };
          continue;
        }

        if (!current) {
          current = { kind: "theory", title: `요점정리 p.${p}`, page: p, lines: [] };
        }
        current.lines.push(line);

        // Prevent overly huge single typing blocks: split around 420 chars
        if (current.kind === "theory" && current.lines.join(" ").length > 420) {
          const prevTitle = current.title;
          flush();
          current = { kind: "theory", title: prevTitle + " (계속)", page: p, lines: [] };
        }
      }
    }
    flush();
    return items;
  }

  /**
   * Render a PDF page onto an HTML canvas and return viewport scale metadata.
   */
  async function renderPageToCanvas(pdfDoc, pageNum, canvas, scale = 1.5) {
    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d");
    await page.render({ canvasContext: ctx, viewport }).promise;
    return viewport;
  }

  /**
   * Crop a rectangular region from sourceCanvas and compress to WebP dataURL (<= 720px wide).
   */
  function cropCanvasToWebP(sourceCanvas, rect, maxWidth = 720, quality = 0.78) {
    const sx = Math.max(0, Math.round(rect.x));
    const sy = Math.max(0, Math.round(rect.y));
    const sw = Math.min(sourceCanvas.width - sx, Math.round(rect.w));
    const sh = Math.min(sourceCanvas.height - sy, Math.round(rect.h));
    if (sw < 10 || sh < 10) return null;

    const ratio = sw > maxWidth ? maxWidth / sw : 1;
    const outW = Math.round(sw * ratio);
    const outH = Math.round(sh * ratio);

    const tmp = document.createElement("canvas");
    tmp.width = outW;
    tmp.height = outH;
    const ctx = tmp.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, outW, outH);
    ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, outW, outH);

    let dataUrl = tmp.toDataURL("image/webp", quality);
    if (!dataUrl.startsWith("data:image/webp")) {
      dataUrl = tmp.toDataURL("image/jpeg", 0.82);
    }
    return dataUrl;
  }

  const AI_CONVERSION_PROMPT = `아래 전기기사 필기 자료(기출문제 또는 요점정리)를 TypeStudy 웹 앱에서 바로 불러올 수 있는 JSON 형식으로 정제해 주세요.
규칙:
1. 깨진 수식·그리스 문자(π, Ω, ε, μ, Φ, θ, ω, ζ, √, ∂, ², ³ 등)를 정확한 표준 유니코드로 복원하세요.
2. CBT 해설의 [해설작성자], 오류신고 안내문, 반론 댓글은 "notes" 필드로 분리하고 "explanation"에는 핵심 풀이만 깔끔하게 정리하세요.
3. 요점정리(type: "summary")의 경우 핵심 공식이나 암기 키워드는 {{키워드}} 형태로 감싸주세요.
4. 반드시 순수 JSON만 출력하세요.

JSON 스키마:
{
  "title": "덱 제목 (예: 전기기사 2018년 3회 / 전기기기 1장 요약)",
  "type": "exam 또는 summary",
  "items": [
    {
      "id": "item-1",
      "kind": "question | theory | tip | check",
      "title": "1번 또는 1) 유기기전력",
      "page": 1,
      "prompt": "문제 본문 또는 이론 설명",
      "choices": ["보기1", "보기2", "보기3", "보기4"],
      "answerNum": 1,
      "answerText": "정답 내용",
      "explanation": "핵심 풀이과정",
      "notes": "오류신고/참고사항 (없으면 빈 문자열)",
      "images": []
    }
  ]
}`;

  TS.PdfParser = {
    ensurePdfJs,
    parseCbtExamPdf,
    parseSummaryPdf,
    renderPageToCanvas,
    cropCanvasToWebP,
    AI_CONVERSION_PROMPT
  };
})(window.TypeStudy);
