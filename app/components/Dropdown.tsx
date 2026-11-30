'use client';

import { useEffect, useRef, useState } from 'react';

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
    <div className="dropdown" ref={ref}>
      <button
        type="button"
        className={`button dropdown-toggle${active ? ' active' : ''}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {label} <span aria-hidden>▾</span>
      </button>
      {open && <div className={`dropdown-panel ${align}`}>{children}</div>}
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
        <label key={o} className="checkbox">
          <input
            type="checkbox"
            checked={selected.includes(o)}
            onChange={(e) => onChange(e.target.checked ? [...selected, o] : selected.filter((x) => x !== o))}
          />
          {render(o)}
        </label>
      ))}
      {selected.length > 0 && (
        <button type="button" className="button subtle small" onClick={() => onChange([])}>
          Clear
        </button>
      )}
    </Dropdown>
  );
}
