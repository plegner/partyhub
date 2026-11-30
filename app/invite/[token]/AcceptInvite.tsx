'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { acceptInvite } from '@/app/actions/social';
import { button, errorText } from '@/lib/ui';

export default function AcceptInvite({ token, label }: { token: string; label: string }) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  return (
    <>
      <button
        type="button"
        className={button('primary')}
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await acceptInvite(token);
            if (res.ok) router.push(res.data.redirect);
            else setError(res.error);
          })
        }
      >
        {label}
      </button>
      {error && <p className={errorText}>{error}</p>}
    </>
  );
}
