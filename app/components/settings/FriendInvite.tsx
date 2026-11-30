'use client';

import { useEffect, useState, useTransition } from 'react';
import { getFriendInviteLink, resetFriendInviteLink } from '@/app/actions/social';
import CopyField from '@/app/components/CopyField';
import { Button } from '@/app/components/ui';
import { errorText, muted, stack } from '@/lib/ui';

export default function FriendInvite() {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    getFriendInviteLink().then((res) => (res.ok ? setUrl(res.data.url) : setError(res.error)));
  }, []);

  return (
    <div className={stack}>
      {url ? <CopyField value={url} label="Your friend invite link" /> : !error && <p className={muted}>Loading…</p>}
      {url && (
        <Button
          variant="subtle"
          size="sm"
          className="self-start"
          isDisabled={pending}
          onPress={() =>
            startTransition(async () => {
              setError('');
              const res = await resetFriendInviteLink();
              if (res.ok) setUrl(res.data.url);
              else setError(res.error);
            })
          }
        >
          Reset link
        </Button>
      )}
      {error && <p className={errorText}>{error}</p>}
    </div>
  );
}
