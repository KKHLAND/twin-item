/**
 * Bidirectional LaTeX <-> Hancom Hangul Equation Script (한/글 수식 편집기 스크립트)
 * and structural AST bounding-box measurer, adapted from KKHLAND/auto-typer & kordoc (MIT).
 *
 * Key properties for Hancom Hangul compatibility:
 * - Uses verified Hancom keywords (`TIMES`, `LEQ`, `GEQ`, `INF`, `SMALLINTER`, `LEFT { ... RIGHT }`, etc.)
 * - Protects unbraced superscripts/subscripts (`x^2+bx` -> `x^{2}+bx`) and reserved-word scripts (`a_{"in"}`)
 * - Supports matrices (`pmatrix`, `bmatrix`, `vmatrix`, `cases`, `align`), chemistry (`\ce{...}`),
 *   Roman units/chemical formulas (`\mathrm{H_2O}` -> `rm {H _{2}O} it`), and Korean `\text{...}`
 * - Recursively measures equation AST `{ w, up, dn }` in em units because Hancom Hangul does not
 *   recalculate `<hp:sz>` / `baseLine` on file open until the user double-clicks the equation.
 */
import { hmlToLatex, latexLikeToEqEdit } from '@/vendor/kordoc/equation';

export type MathSegment =
  | { type: 'text'; value: string }
  | { type: 'inline-math'; value: string }
  | { type: 'display-math'; value: string };

/** Returns true if the expression contains LaTeX backslash commands. */
export function isLatex(s: string): boolean {
  return /\\(?:[A-Za-z]+|[{}|,;:!%#&$ ])/.test(String(s ?? ''));
}

/**
 * Splits text containing `$$...$$`, `\[...\]`, `$...$`, or `\(...\)` into ordered segments.
 * Uses Pandoc-style inline `$` boundary rules so currency like `$40 ② $50` is not misparsed as math.
 */
export function tokenizeMathSegments(input: string): MathSegment[] {
  if (!input) return [];

  const tokenRegex =
    /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\$(?=\S)([^$\n]*?\S)\$(?!\d)|\$(\S)\$(?!\d)|\\\(([\s\S]+?)\\\)/g;

  const segments: MathSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: input.slice(lastIndex, match.index) });
    }

    const displayExpr = match[1] ?? match[2];
    const inlineExpr = match[3] ?? match[4] ?? match[5];

    if (displayExpr !== undefined) {
      segments.push({ type: 'display-math', value: displayExpr.trim() });
    } else if (inlineExpr !== undefined) {
      segments.push({ type: 'inline-math', value: inlineExpr.trim() });
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({ type: 'text', value: input.slice(lastIndex) });
  }

  return segments;
}

/** Chemical formula `\ce{...}` (mhchem) -> Roman + sub/superscript LaTeX */
function ceToLatex(body: string): string {
  return String(body)
    .replace(/<=>|<->|⇌/g, ' \\rightleftharpoons ')
    .replace(/->|→/g, ' \\rightarrow ')
    .replace(/<-/g, ' \\leftarrow ')
    .split(/(\s+|\\[A-Za-z]+)/)
    .map((t) => {
      if (!t.trim() || t.startsWith('\\') || /^[+=]$/.test(t)) return t;
      const m = /^(\d*)(.*?)(\^?\{?[0-9]*[+-]\}?)?$/.exec(t);
      if (!m) return t;
      const coef = m[1];
      const core = m[2].replace(/([A-Za-z)\]])(\d+)/g, '$1_{$2}');
      const charge = m[3] ? `^{${m[3].replace(/[\^{}]/g, '')}}` : '';
      return `${coef}\\mathrm{${core}${charge}}`;
    })
    .join('');
}

/** Normalizes LaTeX macros for both kordoc HWP conversion and KaTeX preview. */
export function tidyLatex(s: string): string {
  let t = String(s ?? '');
  t = t.replace(/\\ce\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_, b: string) => ceToLatex(b));
  return t
    .replace(/\\[dt]frac\b/g, '\\frac')
    .replace(/\\(?:displaystyle|textstyle|scriptstyle|limits|nolimits)\b/g, '')
    .replace(/\\(?:big|Big|bigg|Bigg)[lr]?\b/g, '')
    .replace(/\\operatorname\b/g, '\\mathrm')
    .replace(/\\(?:mathbf|boldsymbol|bm|mathit|mathsf|mathbb|mathcal)\s*\{([^{}]*)\}/g, '$1')
    .replace(/\\degree\b/g, '^{\\circ}');
}

/** Symbols absent from Hancom equation keywords -> literal Unicode or stacked form. */
const HWP_CHARS: Record<string, string> = {
  parallel: '∥',
  nparallel: '∦',
  rightleftharpoons: '~{->} atop {<-}~',
  leftrightharpoons: '~{<-} atop {->}~',
  square: '□',
  blacksquare: '■',
  checkmark: '✓',
  ell: 'ℓ',
  hbar: 'ℏ',
  angstrom: 'Å',
  mho: '℧',
  lt: '<',
  gt: '>',
  mid: '|',
  vert: '|',
  lvert: '|',
  rvert: '|',
};

function readBalancedBraces(src: string, startIndex: number): { content: string; endIndex: number } | null {
  let i = startIndex;
  while (i < src.length && /\s/.test(src[i])) i++;
  if (src[i] !== '{') return null;
  let depth = 0;
  const contentStart = i + 1;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\\' && i + 1 < src.length) {
      i += 1;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return { content: src.slice(contentStart, i), endIndex: i + 1 };
    }
  }
  return null;
}

/**
 * Translates a LaTeX or Hangul equation expression (without outer `$`) into
 * canonical Hancom Hangul Equation Editor script (`<hp:script>`).
 */
export function latexToHwpScript(script: string): string {
  const s = String(script ?? '').trim();
  if (!s) return '';

  if (!isLatex(s)) {
    // Native Hangul equation script or command-free short math (e.g. `ax^2+bx+c=0`).
    // Hangul groups unspaced chars after ^/_ unless braced, so wrap single tokens safely.
    return s
      .replace(/\\/g, '')
      .replace(/([_^])\s*(\d+(?:\.\d+)?|[A-Za-z]|[^\s{\d])/g, '$1{$2}')
      .replace(/\s+/g, ' ')
      .trim();
  }

  let t = tidyLatex(s)
    .replace(/\\quad\b/g, '\\;\\;')
    .replace(/\\qquad\b/g, '\\;\\;\\;\\;')
    .replace(/\\%/g, '%')
    .replace(/\\perp\b/g, '\\bot')
    .replace(/\\varnothing\b/g, '\\emptyset')
    .replace(/\\([A-Za-z]+)/g, (all, name: string) => (HWP_CHARS[name] ? ` ${HWP_CHARS[name]} ` : all));

  // Protect `\binom{n}{r}` via placeholder -> `LEFT ( {n} atop {r} RIGHT )`
  const keep: string[] = [];
  const pushPlaceholder = (hwpFragment: string) => {
    const idx = keep.length;
    keep.push(hwpFragment);
    return ` QQKEEP${idx}Z `;
  };

  while (t.includes('\\binom')) {
    const idx = t.indexOf('\\binom');
    const a1 = readBalancedBraces(t, idx + 6);
    const a2 = a1 ? readBalancedBraces(t, a1.endIndex) : null;
    if (!a1 || !a2) break;
    const hwpBinom = `LEFT ( {${latexToHwpScript(a1.content)}} atop {${latexToHwpScript(a2.content)}} RIGHT )`;
    t = t.slice(0, idx) + pushPlaceholder(hwpBinom) + t.slice(a2.endIndex);
  }

  // Literal set braces `\{ \}` -> `LEFT { ... RIGHT }`
  t = t.replace(/(\\left|\\right)?\\([{}])/g, (all, lr: string | undefined, b: string) =>
    lr ? all : b === '{' ? '\\left\\{' : '\\right\\}'
  );

  // Roman text with sub/superscripts (`\mathrm{H_2O}`, `\mathrm{A}`, `10\,\mathrm{m/s}`) -> `rm {...} it`
  // Keep Korean words / multi-word phrases as quoted text (`"넓이"`)
  t = t.replace(/\\(?:mathrm|textrm|text|rm)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g, (all, body: string) => {
    if (/[^A-Za-z0-9.,:;/+\-−()'_^{}\s]/.test(body) || /\S\s+\S/.test(body.trim())) return all;
    return pushPlaceholder(`rm {${latexLikeToEqEdit(body)}} it`);
  });

  let out = latexLikeToEqEdit(t);
  out = out.replace(/QQKEEP(\d+)Z/g, (_, idx: string) => keep[Number(idx)] ?? '');

  // Ensure no stray backslashes remain (Hangul equation script never uses backslashes)
  out = out.replace(/\\([A-Za-z]+)/g, '$1').replace(/\\/g, '');

  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Converts either LaTeX or Hangul equation script into KaTeX-ready LaTeX for web preview.
 */
export function toPreviewLatex(script: string): string {
  const s = String(script ?? '').trim();
  if (!s) return '';
  if (isLatex(s)) return tidyLatex(s);
  const pre = s.replace(/\b(le|leq|ge|geq|neq|ne)\b/g, (w) => {
    const map: Record<string, string> = {
      le: 'LEQ',
      leq: 'LEQ',
      ge: 'GEQ',
      geq: 'GEQ',
      neq: '!=',
      ne: '!=',
    };
    return map[w] ?? w;
  });
  return hmlToLatex(pre)
    .replace(/(^|[\s{])rm(?=\s)/g, '$1\\rm')
    .replace(/(^|[\s{])it(?=\s|$)/g, '$1\\it');
}

// ───────────── Structural Equation Box Measurer (from auto-typer) ─────────────

interface EqMetrics {
  w: number;
  up: number;
  dn: number;
  big?: boolean;
}

const ROW = { up: 0.86, dn: 0.35 };
const BIG_OPS = new Set([
  'sum',
  'prod',
  'coprod',
  'int',
  'oint',
  'dint',
  'tint',
  'odint',
  'otint',
  'lim',
  'Lim',
  'INTER',
  'UNION',
  'SMALLSUM',
  'SMALLPROD',
  'BIGCUP',
  'BIGCAP',
]);
const STACKED = new Set(['sum', 'prod', 'coprod', 'lim', 'Lim', 'INTER', 'UNION', 'BIGCUP', 'BIGCAP']);
const ACCENTS = new Set(['vec', 'bar', 'hat', 'dot', 'ddot', 'tilde', 'under', 'dyad', 'acute', 'grave', 'check', 'arch']);
const MATRICES = new Set(['matrix', 'pmatrix', 'bmatrix', 'dmatrix', 'cases', 'eqalign']);
const FONT = new Set(['rm', 'it', 'bold']);
const FUNCS =
  /^(sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh|log|ln|exp|det|gcd|mod|max|min|arg|deg|lim)$/;
const OPS =
  /^(TIMES|times|DIV|LEQ|GEQ|le|ge|leq|geq|ne|neq|APPROX|SIM|SIMEQ|CONG|EQUIV|PROPTO|IN|NOTIN|SUBSET|SUPERSET|SUBSETEQ|SUPSETEQ|CUP|SMALLINTER|BOT|THEREFORE|BECAUSE|RARROW|LARROW|LRARROW|larrow|rarrow|uparrow|downarrow|OPLUS|OTIMES|CDOT|cdot|CIRC|AST|BULLET|FORALL|EXIST)$/;
const SYMBOL_WORDS =
  /^(alpha|beta|gamma|delta|epsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|upsilon|phi|chi|psi|omega|GAMMA|DELTA|THETA|LAMBDA|XI|PI|SIGMA|UPSILON|PHI|PSI|OMEGA|INF|CDOTS|LDOTS|VDOTS|DDOTS|ANGLE|TRIANGLE|DEG|CIRC|EMPTYSET|NABLA|Partial|prime|dprime|AST|BULLET)$/;

function tokenizeHwp(s: string): string[] {
  const out: string[] = [];
  const re = /"[^"]*"|[A-Za-z]+|\d+(?:\.\d+)?|->|<-|<=|>=|!=|==|\+-|-\+|\S/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) out.push(m[0]);
  return out;
}

function charW(ch: string): number {
  if (/[가-힣ㄱ-ㅎ\u4E00-\u9FFF]/.test(ch)) return 1.0;
  if (/[A-Z]/.test(ch)) return 0.74;
  if (/[a-z]/.test(ch)) return 0.58;
  if (/\d/.test(ch)) return 0.55;
  if (/[⇌⇋]/.test(ch)) return 1.6;
  if (/[+\-=<>±×÷→←∥≤≥≠]/.test(ch)) return 1.15;
  if (/[()[\]|]/.test(ch)) return 0.42;
  if (/[,.;:'!]/.test(ch)) return 0.35;
  return 0.66;
}

const makeBox = (w: number, up = ROW.up, dn = ROW.dn): EqMetrics => ({ w, up, dn });
const boxHeight = (b: EqMetrics): number => b.up + b.dn;

/**
 * Recursively measures a Hancom Hangul Equation Script string and returns
 * `{ w, up, dn }` in `em` units relative to the equation baseline.
 */
export function measureEquation(script: string): { w: number; up: number; dn: number } {
  const toks = tokenizeHwp(String(script ?? ''));
  let i = 0;

  const operand = (): EqMetrics => {
    if (toks[i] === '{') {
      i++;
      const b = seq('}');
      i++;
      return b;
    }
    return atom();
  };

  const grid = (): EqMetrics => {
    if (toks[i] !== '{') return makeBox(1);
    i++;
    const rows: string[][][] = [[[]]];
    let depth = 0;
    for (; i < toks.length; i++) {
      const t = toks[i];
      if (t === '{') depth++;
      if (t === '}') {
        if (!depth) break;
        depth--;
      }
      if (!depth && t === '#') {
        rows.push([[]]);
        continue;
      }
      if (!depth && t === '&') {
        rows[rows.length - 1].push([]);
        continue;
      }
      rows[rows.length - 1][rows[rows.length - 1].length - 1].push(t);
    }
    i++;
    const cells = rows.map((r) => r.map((c) => measureEquation(c.join(' '))));
    const cols = Math.max(1, ...cells.map((r) => r.length));
    const colW = Array.from({ length: cols }, (_, k) =>
      Math.max(0, ...cells.map((r) => r[k]?.w ?? 0))
    );
    const rowH = cells.map((r) => Math.max(...r.map(boxHeight)));
    const H = rowH.reduce((a, b) => a + b, 0) + 0.25 * (rows.length - 1);
    return makeBox(
      colW.reduce((a, b) => a + b, 0) + 0.9 * (cols - 1),
      H / 2 + 0.3,
      H / 2 - 0.3 + 0.05
    );
  };

  function atom(): EqMetrics {
    const t = toks[i++];
    if (t == null) return makeBox(0, 0, 0);
    if (t.startsWith('"')) {
      return makeBox([...t.slice(1, -1)].reduce((a, c) => a + charW(c), 0));
    }
    if (t === '`') return makeBox(0.17, 0, 0);
    if (t === '~') return makeBox(0.33, 0, 0);
    if (t === 'rm' && toks[i] === '{') {
      const x = operand();
      return makeBox(x.w * 0.86, x.up, x.dn);
    }
    if (FONT.has(t)) return makeBox(0, 0, 0);
    if (t === 'LEFT' || t === 'RIGHT') {
      i++; // delimiter token
      return makeBox(0.4, 0, 0);
    }
    if (t === 'sqrt') {
      const x = operand();
      return makeBox(x.w + 0.85, x.up + 0.2, x.dn);
    }
    if (t === 'root') {
      const n = operand();
      if (toks[i] === 'of') i++;
      const x = operand();
      return makeBox(
        x.w + 0.85 + Math.max(0, n.w * 0.6 - 0.4),
        Math.max(x.up + 0.2, 0.45 + boxHeight(n) * 0.6),
        x.dn
      );
    }
    if (ACCENTS.has(t)) {
      const x = operand();
      return makeBox(x.w, x.up + 0.3, x.dn);
    }
    if (MATRICES.has(t)) {
      const g = grid();
      const extra = t === 'matrix' || t === 'eqalign' ? 0 : t === 'cases' ? 0.6 : 0.8;
      return makeBox(g.w + extra, g.up, g.dn);
    }
    if (BIG_OPS.has(t)) {
      return {
        ...makeBox(t === 'lim' || t === 'Lim' ? 1.1 : 1.15, 1.0, 0.45),
        big: STACKED.has(t),
      };
    }
    if (FUNCS.test(t)) return makeBox(t.length * 0.5 + 0.15);
    if (OPS.test(t) || /^(->|<-|<=|>=|!=|==|\+-|-\+)$/.test(t)) return makeBox(1.2);
    if (SYMBOL_WORDS.test(t)) return makeBox(t === 'CDOTS' || t === 'LDOTS' ? 1.1 : 0.72);
    if (t === '{') {
      i--;
      return operand();
    }
    return makeBox([...t].reduce((a, c) => a + charW(c), 0));
  }

  function seq(end: string | null): EqMetrics {
    const items: EqMetrics[] = [];
    while (i < toks.length && toks[i] !== end) {
      const t = toks[i];
      if (t === '}') break;
      if ((t === 'over' || t === 'atop') && items.length) {
        i++;
        const num = items.pop()!;
        const den = operand();
        items.push(
          makeBox(
            Math.max(num.w, den.w) + 0.3,
            0.3 + 0.12 + boxHeight(num),
            boxHeight(den) + 0.12 - 0.3
          )
        );
        continue;
      }
      if ((t === '^' || t === '_') && items.length) {
        i++;
        const s = operand();
        const b = items[items.length - 1];
        const sh = boxHeight(s) * 0.7;
        if (b.big) {
          b.w = Math.max(b.w, s.w * 0.7);
          if (t === '^') b.up += sh + 0.1;
          else b.dn += sh + 0.1;
        } else {
          b.w += s.w * 0.7 + 0.05;
          if (t === '^') b.up = Math.max(b.up, 0.4 + s.up * 0.7);
          else b.dn = Math.max(b.dn, 0.22 + s.dn * 0.7);
        }
        continue;
      }
      if (t === '#' && end == null) {
        i++;
        const rest = seq(end);
        const cur = join(items);
        return makeBox(Math.max(cur.w, rest.w), cur.up, cur.dn + 0.25 + boxHeight(rest));
      }
      items.push(atom());
    }
    return join(items);
  }

  const join = (items: EqMetrics[]): EqMetrics =>
    items.length
      ? items.reduce(
          (a, b) => makeBox(a.w + b.w, Math.max(a.up, b.up), Math.max(a.dn, b.dn)),
          makeBox(0, ROW.up, ROW.dn)
        )
      : makeBox(0.5);

  const b = seq(null);
  return { w: Math.max(0.6, b.w * 1.1 + 0.2), up: b.up, dn: b.dn };
}

/**
 * Estimates exact HWPUNIT bounding box (`width`, `height`, `baseLine`) for `<hp:equation>`
 * using structural AST measurement (`measureEquation`).
 */
export function estimateEquationBox(
  script: string,
  baseUnit = 1000,
  maxWidth = 22000
): { width: number; height: number; baseLine: number } {
  const m = measureEquation(script);
  const totalH = Math.max(0.5, m.up + m.dn);
  const width = Math.max(500, Math.min(maxWidth, Math.round(m.w * baseUnit)));
  const height = Math.max(850, Math.round(totalH * baseUnit));
  const baseLine = Math.max(15, Math.min(95, Math.round((m.up / totalH) * 100)));
  return { width, height, baseLine };
}
