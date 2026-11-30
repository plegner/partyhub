'use client';

import { useState, useTransition } from 'react';
import { removeFriend } from '@/app/actions/social';
import type { PublicUser } from '@/lib/types';
import { Button } from '@/app/components/ui';
import { list, muted } from '@/lib/ui';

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
            <span className="flex gap-1">
              <Button
                variant="danger"
                size="sm"
                isDisabled={pending}
                onPress={() =>
                  startTransition(async () => {
                    await removeFriend(f.id);
                    setConfirm(null);
                    onChange();
                  })
                }
              >
                Remove
              </Button>
              <Button variant="subtle" size="sm" onPress={() => setConfirm(null)}>
                Cancel
              </Button>
            </span>
          ) : (
            <Button variant="subtle" size="sm" onPress={() => setConfirm(f.id)}>
              Remove
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
