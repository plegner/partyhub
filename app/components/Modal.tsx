'use client';

import { useEffect, useRef } from 'react';
import { cx, iconButton } from '@/lib/ui';

export default function Modal({
  title,
  onClose,
  children,
  wide,
  dismissable = true,
}: {
  title: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
  dismissable?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={cx(
        'm-auto max-h-[calc(100vh-48px)] rounded-[14px] border border-line bg-surface p-0 text-white backdrop:bg-[rgb(10_5_6/0.65)]',
        wide ? 'w-[min(680px,calc(100vw-32px))]' : 'w-[min(520px,calc(100vw-32px))]',
      )}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissable) onClose();
      }}
      onClick={(e) => {
        if (dismissable && e.target === ref.current) onClose();
      }}
    >
      <div className="p-5">
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2 className="mb-0 text-[1.4rem]">{title}</h2>
          {dismissable && (
            <button type="button" className={iconButton} onClick={onClose} aria-label="Close">
              ×
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  );
}
