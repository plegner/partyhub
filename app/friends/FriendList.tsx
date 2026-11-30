'use client';

import { useState, useTransition } from 'react';
import { removeFriend } from '@/app/actions/social';
import type { PublicUser } from '@/lib/types';

export default function FriendList({ friends }: { friends: PublicUser[] }) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!friends.length) return <p className="muted">No friends yet. Send someone an invite link above.</p>;

  return (
    <ul className="list">
      {friends.map((f) => (
        <li key={f.id}>
          <span>
            <strong>{f.name}</strong> <span className="muted small">{f.email}</span>
          </span>
          {confirm === f.id ? (
            <span>
              <button
                type="button"
                className="button danger small"
                disabled={pending}
                onClick={() => startTransition(async () => void (await removeFriend(f.id)))}
              >
                Remove
              </button>
              <button type="button" className="button subtle small" onClick={() => setConfirm(null)}>
                Cancel
              </button>
            </span>
          ) : (
            <button type="button" className="button subtle small" onClick={() => setConfirm(f.id)}>
              Remove
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
