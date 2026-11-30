'use client';

import { useState, useTransition } from 'react';
import { createFriendInvite } from '@/app/actions/social';
import CopyField from '@/app/components/CopyField';

export default function FriendInvite() {
  const [note, setNote] = useState('');
  const [links, setLinks] = useState<Array<{ note: string; url: string }>>([]);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  return (
    <div className="stack">
      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          setError('');
          startTransition(async () => {
            const res = await createFriendInvite(note);
            if (!res.ok) return setError(res.error);
            setLinks([{ note, url: res.data.url }, ...links]);
            setNote('');
          });
        }}
      >
        <input
          type="text"
          placeholder="Personal message, e.g. “Hey Sam, join me on PartyHub!”"
          value={note}
          maxLength={280}
          onChange={(e) => setNote(e.target.value)}
        />
        <button type="submit" className="button primary" disabled={pending}>
          Create invite link
        </button>
      </form>
      {links.map((l) => (
        <div key={l.url}>
          {l.note && <p className="small muted">“{l.note}”</p>}
          <CopyField value={l.url} label="Friend invite link" />
        </div>
      ))}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
