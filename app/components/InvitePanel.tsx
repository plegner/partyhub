'use client';

import { useEffect, useState } from 'react';
import { createEventInviteLink, getInviteTargets, inviteFriends, uninviteFriends, type InviteTargets } from '@/app/actions/social';
import CopyField from './CopyField';
import { Checkbox } from './ui';
import { cx, errorText, muted } from '@/lib/ui';

type Friend = InviteTargets['friends'][number];

/**
 * Contents of the "Invite more" popover: ticking a group or friend invites them straight away, unticking takes the
 * invite back (only invites you sent, or any on your own event). Friends already going aren't listed.
 * A shareable invite link sits at the bottom.
 */
export default function InvitePanel({
  eventId,
  occurrence,
  isPrivate,
  onChange,
}: {
  eventId: string;
  occurrence: string;
  isPrivate: boolean;
  onChange: () => void;
}) {
  const [targets, setTargets] = useState<InviteTargets | null>(null);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    getInviteTargets(eventId, occurrence).then((res) => (res.ok ? setTargets(res.data) : setError(res.error)));
    createEventInviteLink(eventId).then((res) => (res.ok ? setLink(res.data.url) : setError(res.error)));
  }, [eventId, occurrence]);

  const byId = new Map(targets?.friends.map((f) => [f.id, f]));

  /** Updates the ticks at once, then saves; on failure the ticks go back. */
  async function set(ids: string[], invite: boolean) {
    if (!targets || !ids.length) return;
    const before = targets;
    const changed = new Set(ids);
    setTargets({
      ...targets,
      friends: targets.friends.map((f) => (changed.has(f.id) ? { ...f, invited: invite, canUninvite: invite } : f)),
    });
    setError('');
    const res = invite ? await inviteFriends(eventId, ids) : await uninviteFriends(eventId, ids);
    if (!res.ok) {
      setTargets(before);
      setError(res.error);
    }
    onChange();
  }

  const canToggle = (f: Friend) => !f.invited || f.canUninvite;

  return (
    <div className="flex flex-col gap-3">
      {!targets && !error && <p className={muted}>Loading…</p>}
      {targets && (targets.friends.length > 0 || targets.groups.length > 0) && (
        <div className="flex max-h-64 flex-col gap-1 overflow-y-auto pr-1" aria-label="Groups and friends">
          {targets.groups.map((g) => {
            const members = g.members.map((m) => byId.get(m)).filter((f): f is Friend => !!f);
            // A group whose members are all invited or already going shows as ticked.
            const all = members.every((f) => f.invited);
            const toggleable = members.filter(canToggle);
            return (
              <Checkbox
                key={g.id}
                isSelected={all}
                isDisabled={toggleable.length === 0}
                onChange={(on) =>
                  set(
                    (on ? members.filter((f) => !f.invited) : members.filter((f) => f.invited && f.canUninvite)).map((f) => f.id),
                    on,
                  )
                }
              >
                <span className="font-medium">{g.name}</span> <span className={cx(muted, 'text-sm')}>({g.members.length})</span>
              </Checkbox>
            );
          })}
          {targets.groups.length > 0 && targets.friends.length > 0 && <hr className="my-1 border-line" />}
          {targets.friends.map((f) => (
            <Checkbox key={f.id} isSelected={f.invited} isDisabled={!canToggle(f)} onChange={(on) => set([f.id], on)}>
              {f.name}
            </Checkbox>
          ))}
        </div>
      )}
      <div className={cx('flex flex-col gap-1.5', !!(targets?.friends.length || targets?.groups.length) && 'border-t border-line pt-3')}>
        <p className={cx(muted, 'text-sm')}>
          {isPrivate ? 'Share this link: anyone who opens it can see and join this event.' : 'Share this link, even with people not yet on PartyHub:'}
        </p>
        {link ? <CopyField compact value={link} label="Event invite link" /> : !error && <p className={cx(muted, 'text-sm')}>Creating link…</p>}
      </div>
      {error && <p className={cx(errorText, 'text-sm')}>{error}</p>}
    </div>
  );
}
