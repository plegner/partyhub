'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { completeSignUp, signOut } from '@/app/actions/auth';
import { Button, Checkbox, Link, Modal, TextField } from './ui';
import { errorText, stack } from '@/lib/ui';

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
        <TextField label="Your name" isRequired autoFocus maxLength={60} autoComplete="name" value={name} onChange={setName} />
        <Checkbox isRequired isSelected={accepted} onChange={setAccepted}>
          <span>
            I accept the{' '}
            <Link href="/terms" target="_blank" rel="noopener noreferrer">
              terms and conditions
            </Link>
          </span>
        </Checkbox>
        {error && <p className={errorText}>{error}</p>}
        <Button type="submit" variant="primary" isDisabled={pending || !name.trim() || !accepted}>
          Continue
        </Button>
        <Button
          variant="subtle"
          size="sm"
          isDisabled={pending}
          onPress={() =>
            startTransition(async () => {
              await signOut();
              router.refresh();
            })
          }
        >
          Cancel and sign out
        </Button>
      </form>
    </Modal>
  );
}
