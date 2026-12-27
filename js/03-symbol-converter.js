window.TypeStudy = window.TypeStudy || {};

(function (TS) {
  // HWP Equation font (HYhwpEQ) PUA mapping observed in Korean engineering textbooks
  const HWP_EQ_MAP = {
    0xE034: "1", 0xE035: "2", 0xE036: "3", 0xE037: "4", 0xE038: "5",
    0xE039: "6", 0xE03A: "7", 0xE03B: "8", 0xE03C: "9", 0xE03D: "0",
    0xE042: "%", 0xE044: "(", 0xE045: ")", 0xE046: "-", 0xE047: "=",
    0xE048: "+", 0xE049: "[", 0xE04A: "]", 0xE04D: "|", 0xE04F: ":",
    0xE052: ",", 0xE053: ".", 0xE054: "/", 0xE055: "<", 0xE056: ">",
    0xE05C: "√", 0xE05F: "",  0xE06D: "/",
    0xE09D: "α", 0xE09E: "β", 0xE09F: "γ", 0xE0A0: "δ", 0xE0A1: "ε",
    0xE0A2: "ζ", 0xE0A3: "η", 0xE0A4: "θ", 0xE0A5: "ι", 0xE0A6: "κ",
    0xE0A7: "λ", 0xE0A8: "μ", 0xE0A9: "ν", 0xE0AA: "ξ", 0xE0AB: "ο",
    0xE0AC: "π", 0xE0AD: "ρ", 0xE0AE: "σ", 0xE0AF: "τ", 0xE0B0: "υ",
    0xE0B1: "φ", 0xE0B2: "χ", 0xE0B3: "ψ", 0xE0B4: "ω",
    0xE0B9: "℧", 0xE0BB: "l", 0xE10E: "ε"
  };

  function restoreHwpMathChars(text) {
    if (!text) return "";
    // Normalize mathematical italic/bold unicode blocks first (preserve Hangul/basic punctuation)
    let out = "";
    const chars = Array.from(text);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const cp = ch.codePointAt(0);

      // HWP Uppercase A-Z (U+E000 .. U+E019)
      if (cp >= 0xE000 && cp <= 0xE019) {
        out += String.fromCharCode(65 + (cp - 0xE000));
        continue;
      }
      // HWP Lowercase a-z (U+E0E5 .. U+E0FE)
      if (cp >= 0xE0E5 && cp <= 0xE0FE) {
        out += String.fromCharCode(97 + (cp - 0xE0E5));
        continue;
      }
      // √ followed by overline bar 0xE06D => just √
      if (cp === 0xE05C && i + 1 < chars.length && chars[i + 1].codePointAt(0) === 0xE06D) {
        out += "√";
        i++;
        continue;
      }
      if (Object.prototype.hasOwnProperty.call(HWP_EQ_MAP, cp)) {
        out += HWP_EQ_MAP[cp];
        continue;
      }
      // Unicode Mathematical Alphanumeric Symbols (U+1D400 .. U+1D7FF)
      if (cp >= 0x1D400 && cp <= 0x1D7FF) {
        out += ch.normalize("NFKC");
        continue;
      }
      // Fullwidth ASCII variants
      if (cp >= 0xFF01 && cp <= 0xFF5E) {
        out += String.fromCharCode(cp - 0xFEE0);
        continue;
      }
      out += ch;
    }

    // Clean up common HWP unit glyphs
    out = out
      .replace(/㎐/g, "Hz")
      .replace(/㎸/g, "kV")
      .replace(/㏝/g, "Wb")
      .replace(/㎜/g, "mm")
      .replace(/㎝/g, "cm")
      .replace(/㎏/g, "kg")
      .replace(/℃/g, "°C")
      .replace(/∙|ㆍ|·|･/g, "·")
      .replace(/－/g, "-")
      .replace(/＋/g, "+")
      .replace(/＝/g, "=")
      .replace(/＜/g, "<")
      .replace(/＞/g, ">")
      .replace(/[ \t]{2,}/g, " ");

    return out;
  }

  function convertToken(token, cfg) {
    let str = token;

    // Strip cloze markers {{...}} from typing text
    str = str.replace(/\{\{([^}]+)\}\}/g, "$1");

    // Strip unit brackets like [V], [kVA], [Wb/m²], [%]
    if (cfg.stripBrackets) {
      str = str.replace(/\[([^\]]+)\]/g, "$1");
    }

    // Apply symbol dictionary (longest symbol first)
    const dict = (cfg.symbolDict || []).slice().sort((a, b) => b.symbol.length - a.symbol.length);
    const lang = cfg.convLang === "en" ? "en" : "ko";
    for (const entry of dict) {
      if (!entry.symbol) continue;
      if (str.includes(entry.symbol)) {
        const rep = entry[lang] || entry.ko || entry.en || "";
        str = str.split(entry.symbol).join(rep);
      }
    }

    if (cfg.simplifyPunct) {
      str = str
        .replace(/[·•∙]/g, " ")
        .replace(/[∼～~]/g, "-")
        .replace(/[“”]/g, '"')
        .replace(/[‘’]/g, "'")
        .replace(/[—–]/g, "-")
        .replace(/…/g, "...")
        .replace(/\s+/g, " ");
    }

    return str;
  }

  /**
   * Convert originalText to typing target text while keeping exact token-level alignment
   * between Tier 1 (original) and Tier 2 (converted overlay).
   */
  function convertWithAlignment(rawText, cfg) {
    const cleanOrig = (rawText || "")
      .replace(/\r\n?/g, "\n")
      .replace(/\n+/g, " ")
      .replace(/[ \t]+/g, " ")
      .trim();

    if (!cleanOrig) {
      return { originalText: "", targetText: "", tokens: [] };
    }

    // Split preserving whitespace tokens
    const rawParts = cleanOrig.split(/(\s+)/);
    const tokens = [];
    let cursor = 0;

    for (const part of rawParts) {
      if (!part) continue;
      const isSpace = /^\s+$/.test(part);
      if (isSpace) {
        // Avoid leading/duplicate spaces
        if (tokens.length === 0 || tokens[tokens.length - 1].isSpace) continue;
        tokens.push({
          orig: " ",
          conv: " ",
          isSpace: true,
          isCloze: false,
          convStart: cursor,
          convEnd: cursor + 1
        });
        cursor += 1;
      } else {
        const isCloze = /\{\{[^}]+\}\}/.test(part);
        const displayOrig = part.replace(/\{\{([^}]+)\}\}/g, "$1");
        let conv = convertToken(part, cfg).trim();
        if (!conv) continue;
        tokens.push({
          orig: displayOrig,
          conv: conv,
          isSpace: false,
          isCloze: isCloze,
          convStart: cursor,
          convEnd: cursor + conv.length
        });
        cursor += conv.length;
      }
    }

    // Trim trailing space token
    if (tokens.length && tokens[tokens.length - 1].isSpace) {
      tokens.pop();
    }

    const targetText = tokens.map((t) => t.conv).join("");
    return {
      originalText: cleanOrig.replace(/\{\{([^}]+)\}\}/g, "$1"),
      targetText,
      tokens
    };
  }

  /**
   * Extract key terms/formulas for Summary Cloze Mode.
   * Priority 1: explicit {{...}} tags
   * Priority 2: auto-detect formulas (=, ∝, numbers+units) or terms after ':'
   */
  function extractClozeText(rawText) {
    if (!rawText) return "";
    const explicit = [];
    rawText.replace(/\{\{([^}]+)\}\}/g, (_, m) => {
      explicit.push(m.trim());
      return m;
    });
    if (explicit.length > 0) {
      return explicit.join(" / ");
    }

    // Auto extract equations & key phrases after colon
    const lines = rawText.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const picks = [];
    for (const line of lines) {
      if (/[=∝√πΩφΦωθ]/.test(line)) {
        picks.push(line);
      } else if (line.includes(":")) {
        const after = line.split(":").slice(1).join(":").trim();
        if (after) picks.push(after);
      }
    }
    return picks.length ? picks.join(" ") : rawText;
  }

  TS.SymbolConverter = {
    restoreHwpMathChars,
    convertToken,
    convertWithAlignment,
    extractClozeText
  };
})(window.TypeStudy);
