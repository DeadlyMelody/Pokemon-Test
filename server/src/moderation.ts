// Auto-moderation text censor.
//
// Matching is normalization-based so evasions do not slip through:
//   - separators between letters: "ז י ן", "f.u.c.k", "f-u-c-k"
//   - repeated letters: "זייין", "fuuuck"
//   - Hebrew niqqud and final-letter variants: "זַיִן", "זינ" for "זין"
//   - leetspeak: "f4ck" style digit/symbol substitutions, upper case
//   - Hebrew prefixes/suffixes glued to the word: "והזין", "זיונים"
// Innocent words that merely contain a banned string are left alone
// ("מזין" = feeds, "כוסות" = cups, "shitake").

const FINAL_FOLD: Record<string, string> = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
const LEET: Record<string, string> = {
  '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's',
};
// Hebrew one/two-letter prefixes that glue onto a word (ו/ב/ל/ה/כ/ש/מ + combos).
const HE_PREFIX = /^[ובלהכש]{1,2}$/;
// Innocent tokens that contain a banned stem but are ordinary words.
const WHITELIST = new Set(['מזינ', 'כוסות', 'כוסית', 'shitake', 'shiitake']);
// Hebrew suffixes that may follow the banned stem inside the same token.
const HE_SUFFIX = /^(ימ|ות|ה|י|כ|ו|ת|נ|נו|כמ|המ|הנ)$/;
// English suffixes allowed after a banned stem ("fucking", "shitty" via repeat).
const EN_SUFFIX = /^(ing|ed|er|ers|s|y|in)$/;

interface NormChar { ch: string; start: number; end: number; sepBefore: boolean; }

// Normalize to a stream of significant characters, remembering where each
// came from in the original string and whether a separator preceded it.
function normalize(text: string): NormChar[] {
  const out: NormChar[] = [];
  let sep = true; // start of string counts as a boundary
  for (let i = 0; i < text.length; i++) {
    const raw = text[i];
    const code = raw.codePointAt(0)!;
    // Hebrew niqqud / cantillation and zero-width joiners: invisible glue.
    if ((code >= 0x0591 && code <= 0x05c7) || code === 0x200c || code === 0x200d || code === 0xfeff) {
      if (out.length) out[out.length - 1].end = i + 1;
      continue;
    }
    let ch = FINAL_FOLD[raw] || raw.toLowerCase();
    if (LEET[ch]) ch = LEET[ch];
    const isHebrew = ch >= 'א' && ch <= 'ת';
    const isLatin = ch >= 'a' && ch <= 'z';
    if (!isHebrew && !isLatin) { sep = true; continue; }
    out.push({ ch, start: i, end: i + 1, sepBefore: sep });
    sep = false;
  }
  return out;
}

function patternOf(word: string): string {
  return normalize(word).map(c => c.ch).join('');
}

// Try to match pattern starting at chars[i], allowing each pattern letter to
// repeat in the text. Returns the index just past the match, or -1.
const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);
// Latin vowels are interchangeable ("f4ck"/"feck" for "fuck").
const sameLetter = (a: string, b: string) => a === b || (VOWELS.has(a) && VOWELS.has(b));

function matchAt(chars: NormChar[], i: number, pat: string): number {
  let j = i;
  for (let p = 0; p < pat.length; p++) {
    if (j >= chars.length || !sameLetter(chars[j].ch, pat[p])) return -1;
    // Consume this letter plus any repeats of it (but a repeat that starts
    // the next pattern letter belongs to the next letter).
    j++;
    while (j < chars.length && sameLetter(chars[j].ch, pat[p]) && !sameLetter(pat[p + 1] || '', pat[p])) j++;
    // Optional Hebrew vowel letter slipped in ("זיון" for "זין").
    if (p + 1 < pat.length && j < chars.length && (chars[j].ch === 'ו' || chars[j].ch === 'י')
      && chars[j].ch !== pat[p + 1] && chars[j + 1]?.ch === pat[p + 1]) j++;
  }
  return j;
}

// The letters glued to the match inside its token, before and after.
function glued(chars: NormChar[], i: number, j: number): { before: string; after: string } {
  let b = i;
  while (b > 0 && !chars[b].sepBefore) b--;
  let a = j;
  while (a < chars.length && !chars[a].sepBefore) a++;
  return {
    before: chars.slice(b, i).map(c => c.ch).join(''),
    after: chars.slice(j, a).map(c => c.ch).join(''),
  };
}

function boundaryOk(chars: NormChar[], i: number, j: number, pat: string): boolean {
  const { before, after } = glued(chars, i, j);
  const token = chars.slice(i - before.length, j + after.length).map(c => c.ch).join('');
  if (WHITELIST.has(token)) return false;
  const hebrew = /[א-ת]/.test(pat);
  if (before && !(hebrew && HE_PREFIX.test(before))) return false;
  if (after && !(hebrew ? HE_SUFFIX.test(after) : EN_SUFFIX.test(after))) return false;
  return true;
}

export interface CensorResult { body: string; matched: string[]; spans: { start: number; end: number }[]; }

export function censorText(text: string, words: string[]): CensorResult {
  const chars = normalize(text);
  // Longest patterns first so "בן זונה" wins over "זונה".
  const pats = words
    .map(w => ({ word: String(w || '').trim(), pat: patternOf(String(w || '')) }))
    .filter(p => p.pat.length >= 2)
    .sort((a, b) => b.pat.length - a.pat.length);
  const spans: { start: number; end: number; word: string }[] = [];
  const taken = new Array(chars.length).fill(false);
  for (const { word, pat } of pats) {
    for (let i = 0; i + pat.length <= chars.length; i++) {
      if (taken[i]) continue;
      const j = matchAt(chars, i, pat);
      if (j < 0) continue;
      let overlap = false;
      for (let k = i; k < j; k++) if (taken[k]) { overlap = true; break; }
      if (overlap || !boundaryOk(chars, i, j, pat)) continue;
      for (let k = i; k < j; k++) taken[k] = true;
      spans.push({ start: chars[i].start, end: chars[j - 1].end, word });
      i = j - 1;
    }
  }
  if (!spans.length) return { body: text, matched: [], spans: [] };
  spans.sort((a, b) => a.start - b.start);
  let body = '';
  let pos = 0;
  for (const s of spans) {
    body += text.slice(pos, s.start) + '***';
    pos = s.end;
  }
  body += text.slice(pos);
  return { body, matched: [...new Set(spans.map(s => s.word))], spans: spans.map(({ start, end }) => ({ start, end })) };
}
