import katex from 'katex';

const SCORE_REGEX = /[\(\[]\s*([\d][\d\.]*)점\s*[\)\]]/;
const CHOICE_MARKER_REGEX = /[①②③④⑤⑥⑦⑧⑨⑩]/;

export function extractScore(text: string): number | null {
  const match = text.match(SCORE_REGEX);
  if (!match) return null;
  const parsed = Number.parseFloat(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

export function hasChoiceMarkers(text: string): boolean {
  return CHOICE_MARKER_REGEX.test(text);
}

export function stripScoreTag(text: string): string {
  return text.replace(SCORE_REGEX, '').trim();
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderLatex(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr.trim(), {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
    });
  } catch {
    return `<code class="math-fallback">${escapeHtml(expr)}</code>`;
  }
}

/**
 * Safely renders plain Korean/English text mixed with LaTeX delimiters:
 * - Display math: $$...$$ or \[...\]
 * - Inline math: $...$ or \(...\)
 * Escapes all non-math HTML to prevent XSS.
 */
export function renderRichMathHtml(input: string): string {
  if (!input) return '';

  const tokenRegex =
    /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\$([^\$\n]+?)\$|\\\(([\s\S]+?)\\\)/g;

  let result = '';
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      const plain = input.slice(lastIndex, match.index);
      result += escapeHtml(plain).replace(/\n/g, '<br />');
    }

    const displayExpr = match[1] ?? match[2];
    const inlineExpr = match[3] ?? match[4];

    if (displayExpr !== undefined) {
      result += `<div class="katex-block-wrap">${renderLatex(displayExpr, true)}</div>`;
    } else if (inlineExpr !== undefined) {
      result += renderLatex(inlineExpr, false);
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < input.length) {
    result += escapeHtml(input.slice(lastIndex)).replace(/\n/g, '<br />');
  }

  return result;
}

/**
 * Converts LaTeX-rich text into readable plain Unicode text for DOCX / HWPX export.
 */
export function latexToPlainMath(input: string): string {
  if (!input) return '';
  return input
    .replace(/\$\$/g, '')
    .replace(/\$/g, '')
    .replace(/\\\[|\\\]|\\\(|\\\)/g, '')
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)')
    .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\div/g, '÷')
    .replace(/\\pm/g, '±')
    .replace(/\\le|\\leq/g, '≤')
    .replace(/\\ge|\\geq/g, '≥')
    .replace(/\\ne|\\neq/g, '≠')
    .replace(/\\infty/g, '∞')
    .replace(/\\pi/g, 'π')
    .replace(/\\theta/g, 'θ')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\sum/g, '∑')
    .replace(/\\int/g, '∫')
    .replace(/\\lim/g, 'lim')
    .replace(/\\log/g, 'log')
    .replace(/\\ln/g, 'ln')
    .replace(/\\sin/g, 'sin')
    .replace(/\\cos/g, 'cos')
    .replace(/\\tan/g, 'tan')
    .replace(/\\to|\\rightarrow/g, '→')
    .replace(/\\left|\\right/g, '')
    .replace(/\\quad|\\qquad/g, '  ')
    .replace(/\\,/g, ' ')
    .replace(/\{([^{}]+)\}/g, '$1')
    .trim();
}
