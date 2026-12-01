'use client';

import { useEffect, useState, useTransition } from 'react';
import { createEventInviteLink, getInviteTargets, inviteFriends, type InviteTargets } from '@/app/actions/social';
import CopyField from './CopyField';
import { Button, Checkbox, Link } from './ui';
import { cx, errorText, muted, successText } from '@/lib/ui';

/** Contents of the "Invite more" popover: groups and friends to tick, then a shareable invite link. */
export default function InvitePanel({ eventId, isPrivate, onInvited }: { eventId: string; isPrivate: boolean; onInvited: () => void }) {
  const [targets, setTargets] = useState<InviteTargets | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [link, setLink] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  function load() {
    getInviteTargets(eventId).then((res) => (res.ok ? setTargets(res.data) : setError(res.error)));
  }
  useEffect(() => {
    load();
    createEventInviteLink(eventId).then((res) => (res.ok ? setLink(res.data.url) : setError(res.error)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId]);

  const invitable = new Set(targets?.friends.filter((f) => !f.invited).map((f) => f.id));
  const isSelected = (id: string) => selected.includes(id);
  function toggle(ids: string[], on: boolean) {
    const pick = ids.filter((id) => invitable.has(id));
    setSelected(on ? [...new Set([...selected, ...pick])] : selected.filter((id) => !pick.includes(id)));
  }

  return (
    <div className="flex flex-col gap-3">
      {!targets && !error && <p className={muted}>Loading…</p>}
      {targets && targets.friends.length === 0 && (
        <p className={cx(muted, 'text-sm')}>
          You haven&apos;t added any friends yet. <Link href="/?panel=friends">Add friends</Link> or share the link below.
        </p>
      )}
      {targets && targets.friends.length > 0 && (
        <>
          <div className="flex max-h-64 flex-col gap-1 overflow-y-auto pr-1" aria-label="Groups and friends">
            {targets.groups.map((g) => {
              const open = g.members.filter((m) => invitable.has(m));
              return (
                <Checkbox
                  key={g.id}
                  isDisabled={open.length === 0}
                  isSelected={open.length === 0 || open.every(isSelected)}
                  onChange={(on) => toggle(open, on)}
                >
                  <span className="font-medium">{g.name}</span> <span className={cx(muted, 'text-sm')}>({g.members.length})</span>
                </Checkbox>
              );
            })}
            {targets.groups.length > 0 && <hr className="my-1 border-line" />}
            {targets.friends.map((f) => (
              <Checkbox key={f.id} isDisabled={f.invited} isSelected={f.invited || isSelected(f.id)} onChange={(on) => toggle([f.id], on)}>
                {f.name} {f.invited && <span className={cx(muted, 'text-sm')}>(invited)</span>}
              </Checkbox>
            ))}
          </div>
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
                onInvited();
              })
            }
          >
            Invite {selected.length || ''} {selected.length === 1 ? 'friend' : 'friends'}
          </Button>
        </>
      )}
      {message && <p className={cx(successText, 'text-sm')}>{message}</p>}
      <div className="flex flex-col gap-1.5 border-t border-line pt-3">
        <p className={cx(muted, 'text-sm')}>
          {isPrivate ? 'Or share this link: anyone who opens it can see and join this event.' : 'Or share this link, even with people not on PartyHub yet.'}
        </p>
        {link ? <CopyField compact value={link} label="Event invite link" /> : !error && <p className={cx(muted, 'text-sm')}>Creating link…</p>}
      </div>
      {error && <p className={cx(errorText, 'text-sm')}>{error}</p>}
    </div>
  );
}
