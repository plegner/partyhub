'use client';

import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { createEventInviteLink, getInviteTargets, inviteFriends, type InviteTargets } from '@/app/actions/social';
import CopyField from './CopyField';

export default function InvitePanel({ eventId, isPrivate }: { eventId: string; isPrivate: boolean }) {
  const [targets, setTargets] = useState<InviteTargets | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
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

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }

  function addGroup(members: string[]) {
    setSelected(new Set([...selected, ...members.filter((m) => invitable.has(m))]));
  }

  return (
    <div className="invite-panel">
      <h3>Invite friends</h3>
      {!targets && !error && <p className="muted">Loading…</p>}
      {targets && targets.friends.length === 0 && (
        <p className="muted">
          You haven&apos;t added any friends yet. <Link href="/friends">Invite some friends</Link> first, or share a link below.
        </p>
      )}
      {targets && targets.groups.length > 0 && (
        <div className="chips">
          <span className="muted small">Groups:</span>
          {targets.groups.map((g) => (
            <button key={g.id} type="button" className="chip" onClick={() => addGroup(g.members)}>
              + {g.name} ({g.members.length})
            </button>
          ))}
        </div>
      )}
      {targets && targets.friends.length > 0 && (
        <>
          <ul className="friend-picker">
            {targets.friends.map((f) => (
              <li key={f.id}>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    disabled={f.invited}
                    checked={f.invited || selected.has(f.id)}
                    onChange={() => toggle(f.id)}
                  />
                  {f.name} {f.invited && <span className="muted small">(invited)</span>}
                </label>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="button primary"
            disabled={pending || selected.size === 0}
            onClick={() =>
              startTransition(async () => {
                setError('');
                const res = await inviteFriends(eventId, [...selected]);
                if (!res.ok) return setError(res.error);
                setMessage(`Invited ${selected.size} ${selected.size === 1 ? 'friend' : 'friends'}.`);
                setSelected(new Set());
                load();
              })
            }
          >
            Invite {selected.size || ''} {selected.size === 1 ? 'friend' : 'friends'}
          </button>
        </>
      )}

      <h3>Share an invite link</h3>
      <p className="muted small">
        {isPrivate
          ? 'Anyone who opens this link can see and join this private event.'
          : 'Send this to anyone, even if they are not on PartyHub yet.'}
      </p>
      {link ? (
        <CopyField value={link} label="Event invite link" />
      ) : (
        <div className="inline-form">
          <input type="text" placeholder="Personal note (optional)" value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} />
          <button
            type="button"
            className="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                setError('');
                const res = await createEventInviteLink(eventId, note);
                if (res.ok) setLink(res.data.url);
                else setError(res.error);
              })
            }
          >
            Create link
          </button>
        </div>
      )}
      {message && <p className="success">{message}</p>}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
