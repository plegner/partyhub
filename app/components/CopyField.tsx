'use client';

import { useState } from 'react';
import { button } from '@/lib/ui';

export default function CopyField({ value, label }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-2 md:flex-row">
      <input readOnly value={value} aria-label={label ?? 'Link'} onFocus={(e) => e.currentTarget.select()} />
      <button
        type="button"
        className={button()}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            /* clipboard unavailable: the input is selectable */
          }
        }}
      >
        {copied ? 'Copied!' : 'Copy'}
      </button>
    </div>
  );
}
