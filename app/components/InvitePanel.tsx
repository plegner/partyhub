'use client';

import { useEffect, useState, useTransition } from 'react';
import { createEventInviteLink, getInviteTargets, inviteFriends, type InviteTargets } from '@/app/actions/social';
import CopyField from './CopyField';
import { Button, Checkbox, CheckboxGroup, Link, TextField } from './ui';
import { chip, chips, cx, errorText, friendPicker, inlineForm, muted, successText } from '@/lib/ui';

export default function InvitePanel({ eventId, isPrivate }: { eventId: string; isPrivate: boolean }) {
  const [targets, setTargets] = useState<InviteTargets | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [link, setLink] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  function load() {
    getInviteTargets(eventId).then((res) => (res.ok ? setTargets(res.data) : setError(res.error)));
  }
  useEffect(load, [eventId]);

  const invitable = new Set(targets?.friends.filter((f) => !f.invited).map((f) => f.id));
  const alreadyInvited = targets?.friends.filter((f) => f.invited).map((f) => f.id) ?? [];

  function addGroup(members: string[]) {
    setSelected([...new Set([...selected, ...members.filter((m) => invitable.has(m))])]);
  }

  return (
    <div className="[&>*+*]:mt-2.5">
      <h3>Invite friends</h3>
      {!targets && !error && <p className={muted}>Loading…</p>}
      {targets && targets.friends.length === 0 && (
        <p className={muted}>
          You haven&apos;t added any friends yet. <Link href="/?panel=friends">Invite some friends</Link> first, or share a link below.
        </p>
      )}
      {targets && targets.groups.length > 0 && (
        <div className={chips}>
          <span className={cx(muted, 'text-sm')}>Groups:</span>
          {targets.groups.map((g) => (
            <Button key={g.id} variant="subtle" className={cx(chip(), 'font-normal! data-hovered:bg-surface-hover')} onPress={() => addGroup(g.members)}>
              + {g.name} ({g.members.length})
            </Button>
          ))}
        </div>
      )}
      {targets && targets.friends.length > 0 && (
        <>
          <CheckboxGroup
            aria-label="Friends to invite"
            value={[...alreadyInvited, ...selected]}
            onChange={(v) => setSelected(v.filter((id) => invitable.has(id)))}
          >
            <div className={friendPicker}>
              {targets.friends.map((f) => (
                <Checkbox key={f.id} value={f.id} isDisabled={f.invited}>
                  {f.name} {f.invited && <span className={cx(muted, 'text-sm')}>(invited)</span>}
                </Checkbox>
              ))}
            </div>
          </CheckboxGroup>
          <Button
            variant="primary"
            isDisabled={pending || selected.length === 0}
            onPress={() =>
              startTransition(async () => {
                setError('');
                const res = await inviteFriends(eventId, selected);
                if (!res.ok) return setError(res.error);
                setMessage(`Invited ${selected.length} ${selected.length === 1 ? 'friend' : 'friends'}.`);
                setSelected([]);
                load();
              })
            }
          >
            Invite {selected.length || ''} {selected.length === 1 ? 'friend' : 'friends'}
          </Button>
        </>
      )}

      <h3>Share an invite link</h3>
      <p className={cx(muted, 'text-sm')}>
        {isPrivate
          ? 'Anyone who opens this link can see and join this private event.'
          : 'Send this to anyone, even if they are not on PartyHub yet.'}
      </p>
      {link ? (
        <CopyField value={link} label="Event invite link" />
      ) : (
        <div className={inlineForm}>
          <TextField aria-label="Personal note" className="flex-1" placeholder="Personal note (optional)" value={note} maxLength={280} onChange={setNote} />
          <Button
            isDisabled={pending}
            onPress={() =>
              startTransition(async () => {
                setError('');
                const res = await createEventInviteLink(eventId, note);
                if (res.ok) setLink(res.data.url);
                else setError(res.error);
              })
            }
          >
            Create link
          </Button>
        </div>
      )}
      {message && <p className={successText}>{message}</p>}
      {error && <p className={errorText}>{error}</p>}
    </div>
  );
}
