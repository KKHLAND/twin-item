'use client';

import { useMemo } from 'react';
import { renderRichMathHtml } from '@/lib/math-render';

interface MathTextProps {
  text: string;
  className?: string;
  inline?: boolean;
}

export function MathText({ text, className = '', inline = false }: MathTextProps) {
  const html = useMemo(() => renderRichMathHtml(text), [text]);

  if (inline) {
    return (
      <span
        className={`leading-relaxed break-words ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <div
      className={`leading-relaxed break-words ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
