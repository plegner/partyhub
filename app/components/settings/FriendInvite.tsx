'use client';

import { useState, useTransition } from 'react';
import { createFriendInvite } from '@/app/actions/social';
import CopyField from '@/app/components/CopyField';
import { Button, TextField } from '@/app/components/ui';
import { cx, errorText, inlineForm, muted, stack } from '@/lib/ui';

export default function FriendInvite() {
  const [note, setNote] = useState('');
  const [links, setLinks] = useState<Array<{ note: string; url: string }>>([]);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  return (
    <div className={stack}>
      <form
        className={inlineForm}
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
        <TextField
          aria-label="Personal message"
          className="flex-1"
          placeholder="Personal message, e.g. “Hey Sam, join me on PartyHub!”"
          value={note}
          maxLength={280}
          onChange={setNote}
        />
        <Button type="submit" variant="primary" isDisabled={pending}>
          Create invite link
        </Button>
      </form>
      {links.map((l) => (
        <div key={l.url}>
          {l.note && <p className={cx(muted, 'text-sm')}>“{l.note}”</p>}
          <CopyField value={l.url} label="Friend invite link" />
        </div>
      ))}
      {error && <p className={errorText}>{error}</p>}
    </div>
  );
}
