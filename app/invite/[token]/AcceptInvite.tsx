'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { acceptInvite } from '@/app/actions/social';
import { Button } from '@/app/components/ui';
import { errorText } from '@/lib/ui';

export default function AcceptInvite({ token, label }: { token: string; label: string }) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  return (
    <>
      <Button
        variant="primary"
        isDisabled={pending}
        onPress={() =>
          startTransition(async () => {
            const res = await acceptInvite(token);
            if (res.ok) router.push(res.data.redirect);
            else setError(res.error);
          })
        }
      >
        {label}
      </Button>
      {error && <p className={errorText}>{error}</p>}
    </>
  );
}
