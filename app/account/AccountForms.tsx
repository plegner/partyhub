'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { startRegistration } from '@simplewebauthn/browser';
import { deletePasskey, resetCalendarToken, updateName } from '@/app/actions/account';
import { beginAddPasskey, finishRegistration, signOut } from '@/app/login/actions';

export default function AccountForms({ name: initial }: { name: string }) {
  const [name, setName] = useState(initial);
  const [msg, setMsg] = useState('');
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="inline-form"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await updateName(name);
          setMsg(res.ok ? 'Saved.' : res.error);
        });
      }}
    >
      <input aria-label="Your name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
      <button type="submit" className="button" disabled={pending || name === initial}>
        Save name
      </button>
      {msg && <span className="small muted">{msg}</span>}
    </form>
  );
}

export function ResetCalendar() {
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();
  if (!confirm)
    return (
      <button type="button" className="button subtle small" onClick={() => setConfirm(true)}>
        Reset address…
      </button>
    );
  return (
    <p className="small">
      Existing subscriptions will stop updating.{' '}
      <button
        type="button"
        className="button danger small"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            await resetCalendarToken();
            setConfirm(false);
          })
        }
      >
        Reset
      </button>{' '}
      <button type="button" className="button subtle small" onClick={() => setConfirm(false)}>
        Cancel
      </button>
    </p>
  );
}

export function PasskeyRow({
  id,
  label,
  created,
  lastUsed,
  canDelete,
}: {
  id: string;
  label: string;
  created: string;
  lastUsed?: string;
  canDelete: boolean;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <li>
      <span>
        🔑 {label}
        <span className="small muted">
          {' '}
          · added {created}
          {lastUsed ? ` · last used ${lastUsed}` : ''}
        </span>
      </span>
      {canDelete && (
        <button
          type="button"
          className="button subtle small danger-text"
          disabled={pending}
          onClick={() => startTransition(async () => void (await deletePasskey(id)))}
        >
          Remove
        </button>
      )}
    </li>
  );
}

export function AddPasskey() {
  const router = useRouter();
  const [msg, setMsg] = useState('');
  const [pending, startTransition] = useTransition();
  return (
    <p>
      <button
        type="button"
        className="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setMsg('');
            try {
              const res = await beginAddPasskey();
              if (!res.ok) return setMsg(res.error);
              const response = await startRegistration({ optionsJSON: res.data });
              const fin = await finishRegistration(response);
              if (!fin.ok) return setMsg(fin.error);
              router.refresh();
            } catch (err) {
              setMsg(err instanceof Error ? err.message : 'Could not add passkey.');
            }
          })
        }
      >
        + Add a passkey on another device
      </button>{' '}
      {msg && <span className="small error">{msg}</span>}
    </p>
  );
}

export function SignOut() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      className="button subtle"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await signOut();
          router.push('/');
          router.refresh();
        })
      }
    >
      Sign out
    </button>
  );
}
