'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { completeSignUp, signOut } from '@/app/actions/auth';
import Modal from './Modal';
import { button, checkboxLabel, errorText, field, stack } from '@/lib/ui';

/** Shown after creating a passkey (or for older accounts without accepted terms) until name and terms are set. */
export default function Onboarding({ name: initialName }: { name: string }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  return (
    <Modal title="Almost there!" onClose={() => {}} dismissable={false}>
      <form
        className={stack}
        onSubmit={(e) => {
          e.preventDefault();
          setError('');
          startTransition(async () => {
            const res = await completeSignUp(name, accepted);
            if (!res.ok) return setError(res.error);
            // Let the passkey manager show the chosen name instead of the placeholder label (where supported).
            const pkc = window.PublicKeyCredential as unknown as {
              signalCurrentUserDetails?: (d: { rpId: string; userId: string; name: string; displayName: string }) => Promise<void>;
            };
            pkc?.signalCurrentUserDetails?.({
              rpId: res.data.rpID,
              userId: res.data.userIdBase64,
              name: `${res.data.name} (PartyHub)`,
              displayName: res.data.name,
            }).catch(() => {});
            router.refresh();
          });
        }}
      >
        <p>Your passkey is set up. What should your friends see as your name?</p>
        <label className={field}>
          Your name
          <input required autoFocus maxLength={60} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className={checkboxLabel}>
          <input type="checkbox" required checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
          <span>
            I accept the{' '}
            <a href="/terms" target="_blank" rel="noopener noreferrer">
              terms and conditions
            </a>
          </span>
        </label>
        {error && <p className={errorText}>{error}</p>}
        <button type="submit" className={button('primary')} disabled={pending || !name.trim() || !accepted}>
          Continue
        </button>
        <button
          type="button"
          className={button('subtle', 'sm')}
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await signOut();
              router.refresh();
            })
          }
        >
          Cancel and sign out
        </button>
      </form>
    </Modal>
  );
}
