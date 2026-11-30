'use client';

import { useState, useTransition } from 'react';
import { removeFriend } from '@/app/actions/social';
import type { PublicUser } from '@/lib/types';
import { button, list, muted } from '@/lib/ui';

export default function FriendList({ friends, onChange }: { friends: PublicUser[]; onChange: () => void }) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!friends.length) return <p className={muted}>No friends yet. Create an invite link above and send it to someone.</p>;

  return (
    <ul className={list}>
      {friends.map((f) => (
        <li key={f.id}>
          <strong>{f.name}</strong>
          {confirm === f.id ? (
            <span>
              <button
                type="button"
                className={button('danger', 'sm')}
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    await removeFriend(f.id);
                    setConfirm(null);
                    onChange();
                  })
                }
              >
                Remove
              </button>
              <button type="button" className={button('subtle', 'sm')} onClick={() => setConfirm(null)}>
                Cancel
              </button>
            </span>
          ) : (
            <button type="button" className={button('subtle', 'sm')} onClick={() => setConfirm(f.id)}>
              Remove
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
