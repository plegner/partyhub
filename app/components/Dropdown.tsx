'use client';

import { useEffect, useRef, useState } from 'react';
import { button, checkboxLabel, cx } from '@/lib/ui';

/** A button that opens a small panel of checkboxes or radio buttons. Closes on outside click or Escape. */
export default function Dropdown({
  label,
  active,
  children,
  align = 'right',
}: {
  label: React.ReactNode;
  active?: boolean;
  children: React.ReactNode;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        className={cx(button(), active && 'border-accent!')}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {label} <span aria-hidden>▾</span>
      </button>
      {open && (
        <div
          className={cx(
            'absolute top-[calc(100%+6px)] z-20 flex min-w-[220px] flex-col gap-2.5 rounded-[10px] border border-line bg-surface p-3 shadow-[0_10px_30px_rgb(0_0_0/0.4)] [&>button]:self-start',
            align === 'right' ? 'left-0 md:right-0 md:left-auto' : 'left-0',
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}

/** Multi-select dropdown: an empty selection means "all". */
export function MultiSelect<T extends string>({
  allLabel,
  options,
  selected,
  onChange,
  render = (o) => o,
}: {
  allLabel: string;
  options: readonly T[];
  selected: T[];
  onChange: (next: T[]) => void;
  render?: (o: T) => React.ReactNode;
}) {
  const label = selected.length === 0 ? allLabel : selected.length === 1 ? render(selected[0]) : `${selected.length} selected`;
  return (
    <Dropdown label={label} active={selected.length > 0}>
      {options.map((o) => (
        <label key={o} className={checkboxLabel}>
          <input
            type="checkbox"
            checked={selected.includes(o)}
            onChange={(e) => onChange(e.target.checked ? [...selected, o] : selected.filter((x) => x !== o))}
          />
          {render(o)}
        </label>
      ))}
      {selected.length > 0 && (
        <button type="button" className={button('subtle', 'sm')} onClick={() => onChange([])}>
          Clear
        </button>
      )}
    </Dropdown>
  );
}
