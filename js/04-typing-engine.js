window.TypeStudy = window.TypeStudy || {};

(function (TS) {
  let audioCtx = null;

  function playClickSound(isError) {
    if (!TS.state.config.soundEnabled) return;
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        audioCtx = new Ctx();
      }
      if (audioCtx.state === "suspended") audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = isError ? "sawtooth" : "triangle";
      osc.frequency.setValueAtTime(isError ? 190 : 520 + Math.random() * 80, audioCtx.currentTime);
      gain.gain.setValueAtTime(isError ? 0.06 : 0.045, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.045);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.05);
    } catch (e) {
      // Ignore audio errors
    }
  }

  class TypingEngine {
    constructor(opts) {
      this.stageEl = opts.stageEl;
      this.inputEl = opts.inputEl;
      this.origEl = opts.origEl;
      this.overlayEl = opts.overlayEl;
      this.wrapperEl = opts.wrapperEl;
      this.caretEl = opts.caretEl;
      this.focusOverlayEl = opts.focusOverlayEl;
      this.statusHintEl = opts.statusHintEl;
      this.onMetrics = opts.onMetrics || (() => {});
      this.onComplete = opts.onComplete || (() => {});

      this.rawOriginal = "";
      this.targetText = "";
      this.targetChars = [];
      this.tokens = [];
      this.charSpans = [];
      this.origTokenSpans = [];

      this.isComposing = false;
      this.startedAt = null;
      this.totalKeystrokes = 0;
      this.totalMistakes = 0;
      this.prevLen = 0;
      this.completed = false;
      this.caretIdleTimer = null;

      this._bindEvents();
    }

    _bindEvents() {
      this.stageEl.addEventListener("click", () => this.focus());

      this.inputEl.addEventListener("focus", () => {
        this.stageEl.classList.add("focused");
        this.focusOverlayEl.classList.add("hidden");
      });

      this.inputEl.addEventListener("blur", () => {
        this.stageEl.classList.remove("focused");
        if (!this.completed && this.targetChars.length > 0) {
          this.focusOverlayEl.classList.remove("hidden");
        }
      });

      this.inputEl.addEventListener("compositionstart", () => {
        this.isComposing = true;
      });

      this.inputEl.addEventListener("compositionupdate", () => {
        this.isComposing = true;
        this._handleInput(true);
      });

      this.inputEl.addEventListener("compositionend", () => {
        this.isComposing = false;
        this._handleInput(false);
      });

      this.inputEl.addEventListener("input", () => {
        this._handleInput(this.isComposing);
      });

      this.inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          this.reset();
          return;
        }
        // Allow Enter to finish segment if at end with remaining errors
        if (e.key === "Enter" && !this.isComposing) {
          const typedLen = Array.from(this.inputEl.value).length;
          if (typedLen >= this.targetChars.length && this.targetChars.length > 0) {
            e.preventDefault();
            this._finishSegment();
          } else {
            // Prevent accidental newline insertion inside single-flow typing
            e.preventDefault();
          }
        }
      });

      window.addEventListener("resize", () => this._updateCaret());
    }

    loadText(rawText, displayOrigOverride) {
      const cfg = TS.state.config;
      const aligned = TS.SymbolConverter.convertWithAlignment(rawText, cfg);
      this.rawOriginal = rawText || "";
      this.targetText = aligned.targetText;
      this.targetChars = Array.from(this.targetText);
      this.tokens = aligned.tokens;

      // Render Tier 1 (Original Text with token spans for synced highlight)
      this.origEl.innerHTML = "";
      this.origTokenSpans = [];
      if (displayOrigOverride) {
        const span = document.createElement("span");
        span.className = "orig-token";
        span.textContent = displayOrigOverride;
        this.origEl.appendChild(span);
      } else {
        for (const tk of this.tokens) {
          const span = document.createElement("span");
          span.className = "orig-token" + (tk.isCloze ? " orig-cloze" : "");
          span.textContent = tk.orig;
          this.origEl.appendChild(span);
          this.origTokenSpans.push({ span, tk });
        }
      }

      // Render Tier 2 (Target chars in dimmed pending state)
      this.overlayEl.innerHTML = "";
      this.charSpans = [];
      for (let i = 0; i < this.targetChars.length; i++) {
        const span = document.createElement("span");
        span.className = "ch ch-pending";
        span.textContent = this.targetChars[i];
        this.overlayEl.appendChild(span);
        this.charSpans.push(span);
      }

      this.reset(false);
    }

    reset(shouldFocus = true) {
      this.inputEl.value = "";
      this.isComposing = false;
      this.startedAt = null;
      this.totalKeystrokes = 0;
      this.totalMistakes = 0;
      this.prevLen = 0;
      this.completed = false;
      this.statusHintEl.textContent = "Esc: 다시 치기";
      this._renderOverlay("");
      if (shouldFocus) this.focus();
    }

    focus() {
      this.inputEl.focus({ preventScroll: true });
      this.stageEl.classList.add("focused");
      this.focusOverlayEl.classList.add("hidden");
    }

    _charsEqual(a, b) {
      if (TS.state.config.ignoreCase) {
        return a.toLowerCase() === b.toLowerCase();
      }
      return a === b;
    }

    _handleInput(composing) {
      if (this.completed || this.targetChars.length === 0) return;

      // Strip accidental newlines
      let val = this.inputEl.value.replace(/[\r\n]/g, "");
      if (val !== this.inputEl.value) {
        this.inputEl.value = val;
      }

      let typedChars = Array.from(val);

      // Cap extra overtype at +10 chars
      const maxLen = this.targetChars.length + 10;
      if (typedChars.length > maxLen) {
        typedChars = typedChars.slice(0, maxLen);
        val = typedChars.join("");
        this.inputEl.value = val;
      }

      // Stop-on-error mode (only on committed chars so Korean IME doesn't break)
      if (TS.state.config.stopOnError && !composing && typedChars.length > this.prevLen) {
        const lastIdx = typedChars.length - 1;
        if (lastIdx < this.targetChars.length && !this._charsEqual(typedChars[lastIdx], this.targetChars[lastIdx])) {
          this.totalMistakes++;
          playClickSound(true);
          // Show red flash briefly then revert
          this._renderOverlay(val);
          const reverted = typedChars.slice(0, lastIdx).join("");
          setTimeout(() => {
            if (!this.isComposing) {
              this.inputEl.value = reverted;
              this.prevLen = lastIdx;
              this._renderOverlay(reverted);
            }
          }, 140);
          return;
        }
      }

      if (!this.startedAt && typedChars.length > 0) {
        this.startedAt = performance.now();
      }

      if (typedChars.length > this.prevLen) {
        this.totalKeystrokes++;
        const idx = typedChars.length - 1;
        const isLastWrong = idx < this.targetChars.length
          ? (composing
            ? TS.HangulIME.checkComposingMatch(typedChars[idx], this.targetChars[idx], this.targetChars[idx + 1] || "", TS.state.config.ignoreCase) === "wrong"
            : !this._charsEqual(typedChars[idx], this.targetChars[idx]))
          : true;
        if (isLastWrong && !composing) {
          this.totalMistakes++;
        }
        playClickSound(isLastWrong);
      }
      this.prevLen = typedChars.length;

      const { wrongCount } = this._renderOverlay(val);

      // Check completion
      if (!composing && typedChars.length === this.targetChars.length) {
        if (wrongCount === 0) {
          this._finishSegment();
        } else {
          this.statusHintEl.textContent = "오타를 Backspace로 고치거나 Enter로 완료하세요";
        }
      } else {
        this.statusHintEl.textContent = "Esc: 다시 치기";
      }
    }

    _renderOverlay(val) {
      const typedChars = Array.from(val);
      const cfg = TS.state.config;
      let correctCount = 0;
      let wrongCount = 0;

      // Remove old extra spans
      const extras = this.overlayEl.querySelectorAll(".ch-extra");
      extras.forEach((n) => n.remove());

      for (let i = 0; i < this.targetChars.length; i++) {
        const span = this.charSpans[i];
        const targetCh = this.targetChars[i];

        if (i < typedChars.length) {
          const typedCh = typedChars[i];
          const isLastComposing = this.isComposing && i === typedChars.length - 1;

          if (isLastComposing) {
            const matchState = TS.HangulIME.checkComposingMatch(
              typedCh,
              targetCh,
              this.targetChars[i + 1] || "",
              cfg.ignoreCase
            );
            if (matchState === "exact") {
              span.className = "ch ch-correct";
              span.textContent = typedCh;
              correctCount++;
            } else if (matchState === "composing") {
              span.className = "ch ch-composing";
              span.textContent = typedCh;
            } else {
              // Mistyped composing char: show typed char in RED
              span.className = "ch ch-wrong";
              span.textContent = typedCh === " " ? "␣" : typedCh;
              wrongCount++;
            }
          } else {
            if (this._charsEqual(typedCh, targetCh)) {
              span.className = "ch ch-correct";
              span.textContent = targetCh;
              correctCount++;
            } else {
              // User's confirmed requirement: show the ACTUAL mistyped character in RED
              span.className = "ch ch-wrong";
              span.textContent = typedCh === " " ? "␣" : typedCh;
              wrongCount++;
            }
          }
        } else {
          span.className = "ch ch-pending";
          span.textContent = targetCh;
        }
      }

      // Render over-typed extra characters in dark red
      if (typedChars.length > this.targetChars.length) {
        for (let i = this.targetChars.length; i < typedChars.length; i++) {
          const extraSpan = document.createElement("span");
          extraSpan.className = "ch ch-extra";
          extraSpan.textContent = typedChars[i] === " " ? "␣" : typedChars[i];
          this.overlayEl.appendChild(extraSpan);
          wrongCount++;
        }
      }

      this._syncOriginalHighlight(typedChars.length);
      this._updateCaret(typedChars.length);
      this._emitMetrics(typedChars.length, correctCount, wrongCount);

      return { correctCount, wrongCount };
    }

    _syncOriginalHighlight(cursorIdx) {
      for (const { span, tk } of this.origTokenSpans) {
        if (tk.isSpace) continue;
        span.classList.remove("orig-active", "orig-done");
        if (cursorIdx >= tk.convEnd) {
          span.classList.add("orig-done");
        } else if (cursorIdx >= tk.convStart && cursorIdx < tk.convEnd) {
          span.classList.add("orig-active");
        }
      }
    }

    _updateCaret(cursorIdx) {
      if (cursorIdx === undefined) {
        cursorIdx = Array.from(this.inputEl.value).length;
      }
      if (this.charSpans.length === 0) {
        this.caretEl.style.opacity = "0";
        return;
      }
      this.caretEl.style.opacity = "";

      let x = 0;
      let y = 0;
      if (cursorIdx < this.charSpans.length) {
        const targetSpan = this.charSpans[cursorIdx];
        x = targetSpan.offsetLeft;
        y = targetSpan.offsetTop + 4;
      } else {
        const lastEl = this.overlayEl.lastElementChild || this.charSpans[this.charSpans.length - 1];
        x = lastEl.offsetLeft + lastEl.offsetWidth;
        y = lastEl.offsetTop + 4;
      }

      this.caretEl.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      this.caretEl.classList.add("typing");
      clearTimeout(this.caretIdleTimer);
      this.caretIdleTimer = setTimeout(() => this.caretEl.classList.remove("typing"), 450);

      // Keep caret comfortably scrolled into view inside overlay wrapper
      const wrapH = this.wrapperEl.clientHeight;
      if (y - this.wrapperEl.scrollTop > wrapH - 60) {
        this.wrapperEl.scrollTop = y - wrapH + 80;
      } else if (y < this.wrapperEl.scrollTop + 20) {
        this.wrapperEl.scrollTop = Math.max(0, y - 30);
      }
    }

    _emitMetrics(typedLen, correctCount, wrongCount) {
      let cpm = 0;
      if (this.startedAt && typedLen > 0) {
        const mins = Math.max((performance.now() - this.startedAt) / 60000, 0.01);
        // Count Korean syllables as ~2.3 jamo strokes for realistic Korean CPM (타수)
        let strokeUnits = 0;
        const typed = Array.from(this.inputEl.value).slice(0, this.targetChars.length);
        for (const ch of typed) {
          strokeUnits += TS.HangulIME.isSyllable(ch) ? TS.HangulIME.toKeystrokeJamo(ch).length : 1;
        }
        cpm = Math.round(strokeUnits / mins);
      }
      const denom = Math.max(typedLen, 1);
      const acc = typedLen === 0 ? 100 : Math.max(0, Math.round((correctCount / denom) * 100));
      this.onMetrics({ cpm, acc, errors: wrongCount, totalMistakes: this.totalMistakes });
    }

    _finishSegment() {
      if (this.completed) return;
      this.completed = true;
      const typedChars = Array.from(this.inputEl.value);
      let correct = 0;
      let wrong = 0;
      for (let i = 0; i < this.targetChars.length; i++) {
        if (i < typedChars.length && this._charsEqual(typedChars[i], this.targetChars[i])) correct++;
        else wrong++;
      }
      const mins = this.startedAt ? Math.max((performance.now() - this.startedAt) / 60000, 0.01) : 0.01;
      let strokeUnits = 0;
      for (const ch of typedChars) {
        strokeUnits += TS.HangulIME.isSyllable(ch) ? TS.HangulIME.toKeystrokeJamo(ch).length : 1;
      }
      const cpm = Math.round(strokeUnits / mins);
      const acc = Math.round((correct / Math.max(this.targetChars.length, 1)) * 100);
      this.onComplete({ cpm, acc, errors: wrong + this.totalMistakes });
    }
  }

  TS.TypingEngine = TypingEngine;
})(window.TypeStudy);
