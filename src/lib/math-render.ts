import katex from 'katex';
import { toPreviewLatex } from '@/lib/hwp-equation';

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
  const normalized = toPreviewLatex(expr.trim());
  try {
    return katex.renderToString(normalized, {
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
 * Converts LaTeX-rich text into readable plain Unicode text for plain previews / DOCX fallback.
 */
export function latexToPlainMath(input: string): string {
  if (!input) return '';
  return input
    .replace(/\$\$/g, '')
    .replace(/\$/g, '')
    .replace(/\\\[|\\\]|\\\(|\\\)/g, '')
    .replace(/\\left\b|\\right\b/g, '')
    .replace(/\\dfrac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)')
    .replace(/\\tfrac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)')
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)')
    .replace(/\\sqrt\[3\]\{([^{}]+)\}/g, '∛($1)')
    .replace(/\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g, 'root($1, $2)')
    .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
    .replace(/\\times\b/g, '×')
    .replace(/\\cdot\b/g, '·')
    .replace(/\\div\b/g, '÷')
    .replace(/\\pm\b/g, '±')
    .replace(/\\leq\b|\\le\b/g, '≤')
    .replace(/\\geq\b|\\ge\b/g, '≥')
    .replace(/\\neq\b|\\ne\b/g, '≠')
    .replace(/\\infty\b/g, '∞')
    .replace(/\\pi\b/g, 'π')
    .replace(/\\theta\b/g, 'θ')
    .replace(/\\alpha\b/g, 'α')
    .replace(/\\beta\b/g, 'β')
    .replace(/\\gamma\b/g, 'γ')
    .replace(/\\Delta\b/g, 'Δ')
    .replace(/\\sum\b/g, '∑')
    .replace(/\\int\b/g, '∫')
    .replace(/\\lim\b/g, 'lim')
    .replace(/\\log\b/g, 'log')
    .replace(/\\ln\b/g, 'ln')
    .replace(/\\sin\b/g, 'sin')
    .replace(/\\cos\b/g, 'cos')
    .replace(/\\tan\b/g, 'tan')
    .replace(/\\rightarrow\b|\\to\b/g, '→')
    .replace(/\\Rightarrow\b/g, '⇒')
    .replace(/\\\{/g, '{')
    .replace(/\\\}/g, '}')
    .replace(/\\qquad\b|\\quad\b/g, '  ')
    .replace(/\\,|\\;|\\:/g, ' ')
    .replace(/\{([^{}]+)\}/g, '$1')
    .trim();
}
