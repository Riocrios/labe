import { useEffect, useRef } from 'react';
import katex from 'katex';

interface MathTexProps {
  latex: string;
  display?: boolean;
  className?: string;
}

export function MathTex({ latex, display = false, className = '' }: MathTexProps) {
  const containerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    try {
      katex.render(latex, containerRef.current, {
        displayMode: display,
        throwOnError: false,
        strict: false,
      });
    } catch {
      containerRef.current.textContent = latex;
    }
  }, [latex, display]);

  return <span ref={containerRef} className={className} />;
}
