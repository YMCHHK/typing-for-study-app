window.TypeStudy = window.TypeStudy || {};

(function (TS) {
  const CHO = [
    "ㄱ","ㄲ","ㄴ","ㄷ","ㄸ","ㄹ","ㅁ","ㅂ","ㅃ","ㅅ",
    "ㅆ","ㅇ","ㅈ","ㅉ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"
  ];
  const JUNG = [
    "ㅏ","ㅐ","ㅑ","ㅒ","ㅓ","ㅔ","ㅕ","ㅖ","ㅗ","ㅘ",
    "ㅙ","ㅚ","ㅛ","ㅜ","ㅝ","ㅞ","ㅟ","ㅠ","ㅡ","ㅢ","ㅣ"
  ];
  const JONG = [
    "","ㄱ","ㄲ","ㄳ","ㄴ","ㄵ","ㄶ","ㄷ","ㄹ","ㄺ",
    "ㄻ","ㄼ","ㄽ","ㄾ","ㄿ","ㅀ","ㅁ","ㅂ","ㅄ","ㅅ",
    "ㅆ","ㅇ","ㅈ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"
  ];

  // Compound vowels & final consonants decomposition for prefix matching
  const COMPOUND_JUNG = {
    "ㅘ": ["ㅗ", "ㅏ"], "ㅙ": ["ㅗ", "ㅐ"], "ㅚ": ["ㅗ", "ㅣ"],
    "ㅝ": ["ㅜ", "ㅓ"], "ㅞ": ["ㅜ", "ㅔ"], "ㅟ": ["ㅜ", "ㅣ"],
    "ㅢ": ["ㅡ", "ㅣ"]
  };
  const COMPOUND_JONG = {
    "ㄳ": ["ㄱ", "ㅅ"], "ㄵ": ["ㄴ", "ㅈ"], "ㄶ": ["ㄴ", "ㅎ"],
    "ㄺ": ["ㄹ", "ㄱ"], "ㄻ": ["ㄹ", "ㅁ"], "ㄼ": ["ㄹ", "ㅂ"],
    "ㄽ": ["ㄹ", "ㅅ"], "ㄾ": ["ㄹ", "ㅌ"], "ㄿ": ["ㄹ", "ㅍ"],
    "ㅀ": ["ㄹ", "ㅎ"], "ㅄ": ["ㅂ", "ㅅ"]
  };

  function isSyllable(ch) {
    if (!ch) return false;
    const code = ch.charCodeAt(0);
    return code >= 0xAC00 && code <= 0xD7A3;
  }

  function isCompatJamo(ch) {
    if (!ch) return false;
    const code = ch.charCodeAt(0);
    return code >= 0x3131 && code <= 0x3163;
  }

  function decomposeSyllable(ch) {
    if (!isSyllable(ch)) return null;
    const idx = ch.charCodeAt(0) - 0xAC00;
    const choIdx = Math.floor(idx / (21 * 28));
    const jungIdx = Math.floor((idx % (21 * 28)) / 28);
    const jongIdx = idx % 28;
    return {
      cho: CHO[choIdx],
      jung: JUNG[jungIdx],
      jong: JONG[jongIdx]
    };
  }

  // Flatten a Hangul char into typing stroke sequence
  function toKeystrokeJamo(ch) {
    if (!ch) return [];
    if (isCompatJamo(ch)) {
      if (COMPOUND_JUNG[ch]) return COMPOUND_JUNG[ch].slice();
      if (COMPOUND_JONG[ch]) return COMPOUND_JONG[ch].slice();
      return [ch];
    }
    const d = decomposeSyllable(ch);
    if (!d) return [ch];
    const out = [d.cho];
    if (COMPOUND_JUNG[d.jung]) out.push(...COMPOUND_JUNG[d.jung]);
    else out.push(d.jung);
    if (d.jong) {
      if (COMPOUND_JONG[d.jong]) out.push(...COMPOUND_JONG[d.jong]);
      else out.push(d.jong);
    }
    return out;
  }

  function isPrefix(shortArr, longArr) {
    if (shortArr.length > longArr.length) return false;
    for (let i = 0; i < shortArr.length; i++) {
      if (shortArr[i] !== longArr[i]) return false;
    }
    return true;
  }

  /**
   * Evaluate a currently composing character against targetCh and nextTargetCh.
   * Handles:
   * 1) Exact match
   * 2) Valid partial jamo composition (e.g. 'ㅅ' or '세' for '센')
   * 3) Korean "도깨비불 현상" (e.g. target is "전기자", user typed "전" + "ㄱ" => "젅" before typing "ㅣ")
   * Returns: "exact" | "composing" | "wrong"
   */
  function checkComposingMatch(typedCh, targetCh, nextTargetCh, ignoreCase) {
    if (!typedCh) return "composing";
    if (!targetCh) return "wrong";

    const eq = ignoreCase
      ? typedCh.toLowerCase() === targetCh.toLowerCase()
      : typedCh === targetCh;
    if (eq) return "exact";

    // If target is not Hangul at all, any non-matching char is wrong
    if (!isSyllable(targetCh) && !isCompatJamo(targetCh)) {
      return "wrong";
    }

    const typedJamo = toKeystrokeJamo(typedCh);
    const targetJamo = toKeystrokeJamo(targetCh);

    // Case A: typed jamo is a valid prefix of targetCh
    if (isPrefix(typedJamo, targetJamo)) {
      return "composing";
    }

    // Case B: 도깨비불 lookahead — targetCh is complete inside typedCh,
    // and the extra trailing jamo matches the beginning of nextTargetCh!
    if (nextTargetCh && typedJamo.length > targetJamo.length && isPrefix(targetJamo, typedJamo)) {
      const overflow = typedJamo.slice(targetJamo.length);
      const nextJamo = toKeystrokeJamo(nextTargetCh);
      if (isPrefix(overflow, nextJamo)) {
        return "composing";
      }
    }

    return "wrong";
  }

  TS.HangulIME = {
    isSyllable,
    isCompatJamo,
    decomposeSyllable,
    toKeystrokeJamo,
    checkComposingMatch
  };
})(window.TypeStudy);
