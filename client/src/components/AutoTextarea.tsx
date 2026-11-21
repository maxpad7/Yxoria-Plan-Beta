import { useEffect, useRef } from 'react';
import type { TextareaHTMLAttributes } from 'react';

export default function AutoTextarea({ value, className = '', rows = 2, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      value={value}
      rows={rows}
      className={`overflow-hidden resize-none ${className}`}
      {...rest}
    />
  );
}
