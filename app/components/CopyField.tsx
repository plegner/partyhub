'use client';

import { useState } from 'react';
import { Button, TextField } from './ui';

export default function CopyField({ value, label, compact }: { value: string; label?: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={compact ? 'flex gap-2' : 'flex flex-col gap-2 md:flex-row'}>
      <TextField
        isReadOnly
        value={value}
        aria-label={label ?? 'Link'}
        className="min-w-0 flex-1"
        onFocus={(e) => (e.target as HTMLInputElement).select()}
      />
      <Button
        onPress={async () => {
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
      </Button>
    </div>
  );
}
