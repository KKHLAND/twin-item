/**
 * Converts KaTeX / LaTeX math expressions into native Hancom Hangul Equation Script
 * (한/글 수식 편집기 스크립트) and tokenizes mixed Korean + LaTeX strings for OWPML `<hp:equation>`.
 */

export type MathSegment =
  | { type: 'text'; value: string }
  | { type: 'inline-math'; value: string }
  | { type: 'display-math'; value: string };

/**
 * Splits text containing `$...$`, `$$...$$`, `\(...\)`, or `\[...\]` into ordered segments.
 */
export function tokenizeMathSegments(input: string): MathSegment[] {
  if (!input) return [];

  const tokenRegex =
    /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\$([^\$\n]+?)\$|\\\(([\s\S]+?)\\\)/g;

  const segments: MathSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: input.slice(lastIndex, match.index) });
    }

    const displayExpr = match[1] ?? match[2];
    const inlineExpr = match[3] ?? match[4];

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

/**
 * Reads a balanced `{ ... }` or `[ ... ]` group starting at `startIndex`.
 */
function readBalancedGroup(
  src: string,
  startIndex: number,
  openChar: '{' | '[',
  closeChar: '}' | ']'
): { content: string; endIndex: number } | null {
  let i = startIndex;
  while (i < src.length && /\s/.test(src[i])) i++;
  if (src[i] !== openChar) return null;

  let depth = 0;
  const contentStart = i + 1;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\\' && i + 1 < src.length) {
      i += 1;
      continue;
    }
    if (ch === openChar) depth += 1;
    else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) {
        return { content: src.slice(contentStart, i), endIndex: i + 1 };
      }
    }
  }
  return null;
}

/**
 * Reads either a `{...}` group or a single token (for shorthand like `\frac12` or `\sqrt2`).
 */
function readLatexArg(src: string, startIndex: number): { content: string; endIndex: number } | null {
  let i = startIndex;
  while (i < src.length && /\s/.test(src[i])) i++;
  if (i >= src.length) return null;
  if (src[i] === '{') {
    return readBalancedGroup(src, i, '{', '}');
  }
  if (src[i] === '\\') {
    let j = i + 1;
    while (j < src.length && /[a-zA-Z]/.test(src[j])) j++;
    return { content: src.slice(i, j), endIndex: j };
  }
  return { content: src[i], endIndex: i + 1 };
}

function replaceCommandWithArgs(
  src: string,
  cmd: string,
  argCount: 1 | 2,
  formatter: (args: string[]) => string
): string {
  let out = '';
  let i = 0;

  while (i < src.length) {
    const idx = src.indexOf(cmd, i);
    if (idx === -1) {
      out += src.slice(i);
      break;
    }

    // Ensure full command match (not a prefix of a longer command)
    const afterCmd = idx + cmd.length;
    if (afterCmd < src.length && /[a-zA-Z]/.test(src[afterCmd])) {
      out += src.slice(i, afterCmd);
      i = afterCmd;
      continue;
    }

    out += src.slice(i, idx);
    let cursor = afterCmd;
    const args: string[] = [];
    let ok = true;

    for (let a = 0; a < argCount; a++) {
      const parsed = readLatexArg(src, cursor);
      if (!parsed) {
        ok = false;
        break;
      }
      args.push(parsed.content);
      cursor = parsed.endIndex;
    }

    if (ok) {
      out += formatter(args.map((arg) => latexToHwpScript(arg)));
      i = cursor;
    } else {
      out += cmd;
      i = afterCmd;
    }
  }

  return out;
}

function replaceSqrt(src: string): string {
  let out = '';
  let i = 0;
  const cmd = '\\sqrt';

  while (i < src.length) {
    const idx = src.indexOf(cmd, i);
    if (idx === -1) {
      out += src.slice(i);
      break;
    }
    const afterCmd = idx + cmd.length;
    if (afterCmd < src.length && /[a-zA-Z]/.test(src[afterCmd])) {
      out += src.slice(i, afterCmd);
      i = afterCmd;
      continue;
    }

    out += src.slice(i, idx);
    let cursor = afterCmd;

    // Optional [n] index for n-th root: `\sqrt[3]{2}` -> `root {3} of {2}`
    const optIndex = readBalancedGroup(src, cursor, '[', ']');
    if (optIndex) {
      cursor = optIndex.endIndex;
    }
    const body = readLatexArg(src, cursor);
    if (body) {
      const convertedBody = latexToHwpScript(body.content);
      if (optIndex) {
        const convertedIdx = latexToHwpScript(optIndex.content);
        out += `root {${convertedIdx}} of {${convertedBody}}`;
      } else {
        out += `sqrt {${convertedBody}}`;
      }
      i = body.endIndex;
    } else {
      out += 'sqrt ';
      i = afterCmd;
    }
  }

  return out;
}

const SYMBOL_MAP: Array<[RegExp, string]> = [
  // Left/right stretchy delimiters
  [/\\left\s*\\\{/g, 'LEFT lbrace '],
  [/\\right\s*\\\}/g, ' RIGHT rbrace'],
  [/\\left\s*\(/g, 'LEFT ( '],
  [/\\right\s*\)/g, ' RIGHT )'],
  [/\\left\s*\[/g, 'LEFT [ '],
  [/\\right\s*\]/g, ' RIGHT ]'],
  [/\\left\s*\|/g, 'LEFT | '],
  [/\\right\s*\|/g, ' RIGHT |'],
  [/\\left\s*\./g, 'LEFT . '],
  [/\\right\s*\./g, ' RIGHT .'],
  [/\\\{/g, ' lbrace '],
  [/\\\}/g, ' rbrace '],
  [/\\mid\b/g, ' | '],

  // Calculus / Big operators / Functions
  [/\\iint\b/g, 'dint '],
  [/\\oint\b/g, 'oint '],
  [/\\int\b/g, 'int '],
  [/\\sum\b/g, 'sum '],
  [/\\prod\b/g, 'prod '],
  [/\\lim\b/g, 'lim '],
  [/\\log\b/g, 'log '],
  [/\\ln\b/g, 'ln '],
  [/\\sin\b/g, 'sin '],
  [/\\cos\b/g, 'cos '],
  [/\\tan\b/g, 'tan '],
  [/\\sec\b/g, 'sec '],
  [/\\csc\b/g, 'csc '],
  [/\\cot\b/g, 'cot '],
  [/\\max\b/g, 'max '],
  [/\\min\b/g, 'min '],
  [/\\exp\b/g, 'exp '],

  // Binary operators & relations
  [/\\times\b/g, ' times '],
  [/\\cdot\b/g, ' cdot '],
  [/\\cdots\b/g, ' cdots '],
  [/\\ldots\b/g, ' ldots '],
  [/\\dots\b/g, ' ldots '],
  [/\\div\b/g, ' div '],
  [/\\pm\b/g, ' +- '],
  [/\\mp\b/g, ' -+ '],
  [/\\leq\b|\\le\b/g, ' le '],
  [/\\geq\b|\\ge\b/g, ' ge '],
  [/\\neq\b|\\ne\b/g, ' != '],
  [/\\approx\b/g, ' approx '],
  [/\\equiv\b/g, ' equiv '],
  [/\\sim\b/g, ' sim '],
  [/\\propto\b/g, ' prop '],
  [/\\infty\b/g, ' inf '],
  [/\\to\b|\\rightarrow\b/g, ' -> '],
  [/\\leftarrow\b/g, ' <- '],
  [/\\leftrightarrow\b/g, ' <-> '],
  [/\\Rightarrow\b/g, ' RARROW '],
  [/\\Leftarrow\b/g, ' LARROW '],
  [/\\Leftrightarrow\b/g, ' LRARROW '],
  [/\\in\b/g, ' in '],
  [/\\notin\b/g, ' notin '],
  [/\\subseteq\b/g, ' subseteq '],
  [/\\subset\b/g, ' subset '],
  [/\\supseteq\b/g, ' supseteq '],
  [/\\supset\b/g, ' supset '],
  [/\\cup\b/g, ' cup '],
  [/\\cap\b/g, ' cap '],
  [/\\emptyset\b|\\varnothing\b/g, ' emptyset '],
  [/\\forall\b/g, ' forall '],
  [/\\exists\b/g, ' exists '],
  [/\\therefore\b/g, ' therefore '],
  [/\\because\b/g, ' because '],
  [/\\angle\b/g, ' angle '],
  [/\\triangle\b/g, ' TRIANGLE '],
  [/\\perp\b/g, ' bot '],
  [/\\parallel\b/g, ' // '],
  [/\\circ\b/g, ' deg '],
  [/\\partial\b/g, ' partial '],

  // Greek letters
  [/\\alpha\b/g, ' alpha '],
  [/\\beta\b/g, ' beta '],
  [/\\gamma\b/g, ' gamma '],
  [/\\delta\b/g, ' delta '],
  [/\\varepsilon\b|\\epsilon\b/g, ' epsilon '],
  [/\\zeta\b/g, ' zeta '],
  [/\\eta\b/g, ' eta '],
  [/\\theta\b/g, ' theta '],
  [/\\iota\b/g, ' iota '],
  [/\\kappa\b/g, ' kappa '],
  [/\\lambda\b/g, ' lambda '],
  [/\\mu\b/g, ' mu '],
  [/\\nu\b/g, ' nu '],
  [/\\xi\b/g, ' xi '],
  [/\\pi\b/g, ' pi '],
  [/\\rho\b/g, ' rho '],
  [/\\sigma\b/g, ' sigma '],
  [/\\tau\b/g, ' tau '],
  [/\\upsilon\b/g, ' upsilon '],
  [/\\varphi\b|\\phi\b/g, ' phi '],
  [/\\chi\b/g, ' chi '],
  [/\\psi\b/g, ' psi '],
  [/\\omega\b/g, ' omega '],
  [/\\Gamma\b/g, ' GAMMA '],
  [/\\Delta\b/g, ' DELTA '],
  [/\\Theta\b/g, ' THETA '],
  [/\\Lambda\b/g, ' LAMBDA '],
  [/\\Xi\b/g, ' XI '],
  [/\\Pi\b/g, ' PI '],
  [/\\Sigma\b/g, ' SIGMA '],
  [/\\Phi\b/g, ' PHI '],
  [/\\Psi\b/g, ' PSI '],
  [/\\Omega\b/g, ' OMEGA '],

  // Spacing commands
  [/\\qquad\b/g, ' ~~~~ '],
  [/\\quad\b/g, ' ~~ '],
  [/\\;|\\:/g, ' ~ '],
  [/\\,/g, ' ` '],
  [/\\!/g, ''],
  [/\\displaystyle\b|\\textstyle\b/g, ''],
];

/**
 * Translates a single LaTeX math expression (without outer `$`) to Hancom Hangul Equation Script.
 */
export function latexToHwpScript(latex: string): string {
  if (!latex) return '';

  let s = latex.trim();

  // 0. Piecewise functions (`\begin{cases} ... \end{cases}` -> `cases { row1 # row2 }`)
  s = s.replace(/\\begin\{cases\}([\s\S]*?)\\end\{cases\}/g, (_m, inner: string) => {
    const rows = inner
      .split(/\\\\/)
      .map((row) =>
        row
          .split('&')
          .map((cell) => latexToHwpScript(cell))
          .join(' & ')
      )
      .filter((r) => r.trim().length > 0);
    return `cases { ${rows.join(' # ')} }`;
  });

  // 1. Recursive structural commands
  s = replaceCommandWithArgs(s, '\\dfrac', 2, ([num, den]) => `{${num}} over {${den}}`);
  s = replaceCommandWithArgs(s, '\\tfrac', 2, ([num, den]) => `{${num}} over {${den}}`);
  s = replaceCommandWithArgs(s, '\\frac', 2, ([num, den]) => `{${num}} over {${den}}`);
  s = replaceCommandWithArgs(
    s,
    '\\binom',
    2,
    ([n, r]) => `LEFT ( {${n}} atop {${r}} RIGHT )`
  );
  s = replaceSqrt(s);
  s = replaceCommandWithArgs(s, '\\overline', 1, ([body]) => `bar {${body}}`);
  s = replaceCommandWithArgs(s, '\\bar', 1, ([body]) => `bar {${body}}`);
  s = replaceCommandWithArgs(s, '\\hat', 1, ([body]) => `hat {${body}}`);
  s = replaceCommandWithArgs(s, '\\vec', 1, ([body]) => `vec {${body}}`);
  s = replaceCommandWithArgs(s, '\\dot', 1, ([body]) => `dot {${body}}`);
  s = replaceCommandWithArgs(s, '\\text', 1, ([body]) => `"${body.replace(/"/g, '')}"`);
  s = replaceCommandWithArgs(s, '\\mathrm', 1, ([body]) => `rm {${body}}`);
  s = replaceCommandWithArgs(s, '\\mathbf', 1, ([body]) => `bold {${body}}`);
  s = replaceCommandWithArgs(s, '\\mathbb', 1, ([body]) => `rm {${body}}`);

  // 2. Derivatives / primes (confirmed in Hancom-saved fixture: `f prime (x)`)
  s = s.replace(/''/g, ' dprime ');
  s = s.replace(/'/g, ' prime ');

  // 3. Symbols & commands
  for (const [pattern, replacement] of SYMBOL_MAP) {
    s = s.replace(pattern, replacement);
  }

  // Strip any leftover unrecognized backslashes (keep the command word safely)
  s = s.replace(/\\([a-zA-Z]+)/g, '$1');

  // Normalize extra whitespace
  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Estimates initial HWPUNIT bounding box (`width`, `height`, `baseLine`) for an `<hp:equation>`.
 * Hancom Hangul uses these metrics for initial display and recalculates exact bounds on edit.
 */
export function estimateEquationBox(
  script: string,
  baseUnit = 1000,
  maxWidth = 22000
): { width: number; height: number; baseLine: number } {
  const scale = baseUnit / 1000;
  const hasOver = /\bover\b|\batop\b/.test(script);
  const hasBigOp = /\b(int|dint|oint|sum|prod|cases)\b/.test(script);
  const hasRoot = /\b(root|sqrt)\b/.test(script);
  const hasSupOrSub = /[\^_]/.test(script);

  // Approximate visual glyph width by removing HWP layout keywords and grouping braces
  const visible = script
    .replace(
      /\b(LEFT|RIGHT|over|atop|root|of|sqrt|lbrace|rbrace|prime|dprime|times|cdot|div|le|ge|inf|rm|bold|bar|hat|vec|dot|RARROW|LARROW|LRARROW|int|sum|prod|lim|log|ln|sin|cos|tan)\b/g,
      'XX'
    )
    .replace(/[{}~`]/g, '')
    .replace(/\s+/g, '');

  const glyphUnits = Math.max(1, visible.length);
  let width = Math.round((glyphUnits * 480 + 320) * scale);
  if (hasOver) {
    // Fractions stack numerator & denominator vertically, so shrink horizontal estimate slightly
    width = Math.round(width * 0.78);
  }
  width = Math.max(680, Math.min(maxWidth, width));

  let height = Math.round(1100 * scale);
  let baseLine = 85;

  if (hasOver || hasBigOp) {
    height = Math.round(2350 * scale);
    baseLine = 68;
  } else if (hasRoot) {
    height = Math.round(1350 * scale);
    baseLine = 85;
  } else if (hasSupOrSub) {
    height = Math.round(1250 * scale);
    baseLine = 82;
  }

  return { width, height, baseLine };
}
