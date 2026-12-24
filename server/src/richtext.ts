import { censorText } from './moderation.js';

// Rich-text sanitizer for forum threads / news posts.
// Allowlist-based: only safe formatting tags survive, styles are filtered
// property-by-property, links/images are scheme-checked, and anything
// executable (script/style/iframe/svg/event handlers/javascript: URLs)
// is dropped. Runs on the server for every save, so stored HTML is safe
// to render with dangerouslySetInnerHTML on the client.

const ALLOWED = new Set([
  'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'p', 'br', 'div', 'span',
  'ul', 'ol', 'li', 'blockquote', 'a', 'img', 'h2', 'h3', 'h4', 'font', 'hr',
]);
// Tags whose *contents* are dropped too, not just unwrapped.
const DROP_CONTENT = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'form', 'title',
  'textarea', 'svg', 'math', 'noscript', 'template', 'button', 'select',
  'input', 'link', 'meta', 'base', 'frame', 'frameset', 'audio', 'video',
  'source', 'canvas',
]);
const VOID = new Set(['br', 'img', 'hr']);

const FONT_FAMILIES = [
  'segoe ui', 'arial', 'helvetica', 'tahoma', 'verdana', 'georgia',
  'times new roman', 'courier new', 'comic sans ms', 'impact',
  'trebuchet ms', 'system-ui', 'sans-serif', 'serif', 'monospace',
];

const escText = (s: string) => s
  .replace(/&(?!(amp|lt|gt|quot|#39|nbsp);)/g, '&amp;')
  .replace(/>/g, '&gt;');
const escAttr = (s: string) => s
  .replace(/&(?!(amp|lt|gt|quot|#39);)/g, '&amp;')
  .replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function safeColor(v: string): string | null {
  v = v.trim().toLowerCase();
  if (/^#[0-9a-f]{3,8}$/.test(v)) return v;
  if (/^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\)$/.test(v)) return v;
  if (/^[a-z]{3,20}$/.test(v)) return v; // named color
  return null;
}

function safeStyle(style: string): string {
  const out: string[] = [];
  for (const decl of style.split(';')) {
    const i = decl.indexOf(':');
    if (i < 0) continue;
    const prop = decl.slice(0, i).trim().toLowerCase();
    const val = decl.slice(i + 1).trim();
    if (!val || /url\(|expression|javascript:|[<>\\]/.test(val.toLowerCase())) continue;
    if (prop === 'color' || prop === 'background-color') {
      const c = safeColor(val); if (c) out.push(`${prop}:${c}`);
    } else if (prop === 'font-size') {
      const m = val.match(/^(\d+(?:\.\d+)?)(px|em|rem|%)$/);
      if (m) {
        const n = Number(m[1]);
        const ok = m[2] === 'px' ? n >= 10 && n <= 36
          : m[2] === '%' ? n >= 60 && n <= 220 : n >= 0.6 && n <= 2.4;
        if (ok) out.push(`font-size:${n}${m[2]}`);
      }
    } else if (prop === 'font-family') {
      const first = val.split(',')[0].replace(/['"]/g, '').trim().toLowerCase();
      if (FONT_FAMILIES.includes(first)) out.push(`font-family:'${first}'`);
    } else if (prop === 'text-align' && /^(left|right|center|justify|start|end)$/.test(val.toLowerCase())) {
      out.push(`text-align:${val.toLowerCase()}`);
    } else if (prop === 'font-weight' && /^(bold|bolder|normal|[1-9]00)$/.test(val.toLowerCase())) {
      out.push(`font-weight:${val.toLowerCase()}`);
    } else if (prop === 'font-style' && /^(italic|normal|oblique)$/.test(val.toLowerCase())) {
      out.push(`font-style:${val.toLowerCase()}`);
    } else if (prop === 'text-decoration' || prop === 'text-decoration-line') {
      const parts = val.toLowerCase().split(/\s+/).filter(p =>
        ['underline', 'line-through', 'none'].includes(p));
      if (parts.length) out.push(`text-decoration:${parts.join(' ')}`);
    }
  }
  return out.join(';');
}

function parseAttrs(s: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z][a-zA-Z0-9-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const name = m[1].toLowerCase();
    if (!(name in attrs)) attrs[name] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return attrs;
}

const MAX_DATA_IMG = 700_000; // chars of base64 (~525KB image)

function safeImgSrc(src: string): string | null {
  src = src.trim();
  if (/^https:\/\//i.test(src) && src.length <= 2000 && !/["'<>\s]/.test(src)) return src;
  if (/^data:image\/(png|jpeg|jpg|gif|webp);base64,[a-zA-Z0-9+/=]+$/.test(src)
    && src.length <= MAX_DATA_IMG) return src;
  return null;
}

function safeHref(href: string): string | null {
  href = href.trim();
  if (href.length > 2000 || /["'<>\s]/.test(href)) return null;
  if (/^(https?:\/\/|mailto:)/i.test(href)) return href;
  return null;
}

export function sanitizeRich(input: string): string {
  const html = String(input || '').normalize('NFC');
  const tokens = html.match(/<[^>]*>|[^<]+/g) || [];
  let out = '';
  const stack: string[] = [];
  let skipDepth = 0;
  for (const tok of tokens) {
    if (!tok.startsWith('<')) {
      if (!skipDepth) out += escText(tok);
      continue;
    }
    const m = tok.match(/^<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9-]*)((?:\s[^>]*)?)\/?\s*>$/);
    if (!m) continue; // comments, doctypes, malformed tags
    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();
    if (DROP_CONTENT.has(tag)) {
      if (!closing && !/\/\s*>$/.test(tok)) skipDepth++;
      else if (closing && skipDepth > 0) skipDepth--;
      continue;
    }
    if (skipDepth) continue;
    if (!ALLOWED.has(tag)) continue; // unwrap unknown tags, keep their text
    if (closing) {
      const idx = stack.lastIndexOf(tag);
      if (idx >= 0) {
        while (stack.length > idx) out += `</${stack.pop()}>`;
      }
      continue;
    }
    const attrs = parseAttrs(m[3] || '');
    let attrStr = '';
    if (tag === 'a') {
      const href = attrs.href ? safeHref(attrs.href) : null;
      if (!href) continue; // unwrap link without a safe target
      attrStr = ` href="${escAttr(href)}" target="_blank" rel="noopener noreferrer"`;
    } else if (tag === 'img') {
      const src = attrs.src ? safeImgSrc(attrs.src) : null;
      if (!src) continue;
      attrStr = ` src="${escAttr(src)}" alt="${escAttr((attrs.alt || 'תמונה').slice(0, 120))}" loading="lazy"`;
    } else if (tag === 'font') {
      const styles: string[] = [];
      if (attrs.color) { const c = safeColor(attrs.color); if (c) styles.push(`color:${c}`); }
      if (attrs.face) {
        const f = attrs.face.replace(/['"]/g, '').trim().toLowerCase();
        if (FONT_FAMILIES.includes(f)) styles.push(`font-family:'${f}'`);
      }
      if (attrs.size) {
        const sizes: Record<string, string> = { '1': '11px', '2': '13px', '3': '15px', '4': '18px', '5': '22px', '6': '28px', '7': '34px' };
        if (sizes[attrs.size]) styles.push(`font-size:${sizes[attrs.size]}`);
      }
      if (styles.length) attrStr = ` style="${styles.join(';')}"`;
      out += `<span${attrStr}>`;
      stack.push('span');
      continue;
    }
    if (attrs.style && tag !== 'a' && tag !== 'img') {
      const st = safeStyle(attrs.style);
      if (st) attrStr += ` style="${escAttr(st)}"`;
    }
    out += `<${tag}${attrStr}>`;
    if (!VOID.has(tag)) stack.push(tag);
  }
  while (stack.length) out += `</${stack.pop()}>`;
  // Collapse the empty-paragraph noise contentEditable loves to emit.
  return out.replace(/(<p>(?:\s|<br>)*<\/p>\s*){3,}/g, '<p><br></p>').trim();
}

export function richPlainText(html: string): string {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h2|h3|h4|blockquote)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n').trim();
}

// Censor banned words in the visible text. Text nodes are concatenated
// (with a space at tag boundaries) so a word split across formatting tags
// ("<b>ז</b>ין") is still caught, then the censor marks are mapped back
// into the nodes they came from. URLs/base64 in attributes stay intact.
export function censorRichText(html: string, words: string[]): { html: string; matched: string[] } {
  const parts = html.split(/(<[^>]*>)/g);
  // Build the plain-text view plus a map from plain offset -> (part, offset).
  let plain = '';
  const plainStart: number[] = [];
  parts.forEach(part => {
    plainStart.push(plain.length);
    plain += part.startsWith('<') ? ' ' : part;
  });
  const { matched, spans } = censorText(plain, words);
  if (!matched.length) return { html, matched };
  const drop = new Set<number>();
  const starAt = new Map<number, string>();
  for (const span of spans) {
    starAt.set(span.start, '***');
    for (let k = span.start; k < span.end; k++) drop.add(k);
  }
  const out = parts.map((part, pi) => {
    if (part.startsWith('<')) return part;
    let text = '';
    for (let k = 0; k < part.length; k++) {
      const plainIdx = plainStart[pi] + k;
      if (starAt.has(plainIdx)) text += starAt.get(plainIdx);
      if (!drop.has(plainIdx)) text += part[k];
    }
    return text;
  });
  return { html: out.join(''), matched };
}
