'use client';

import { useEffect, useState, useTransition } from 'react';
import { clearResponse, deleteEvent, respond } from '@/app/actions/events';
import { getEventFriends, type EventFriend } from '@/app/actions/social';
import { formatDateTime, formatTime, dayKey } from '@/lib/time';
import { formatPrice, type Occurrence, type RsvpStatus } from '@/lib/types';
import InvitePanel from './InvitePanel';
import SignInButton from './SignInButton';
import { Button, Link, Modal, PopoverButton, Segment, SegmentedGroup } from './ui';
import { VIBE_FILL, chip, chips, cx, errorText, linkButton, muted, warningText } from '@/lib/ui';

const STATUS_LABELS: Record<RsvpStatus, string> = { going: 'Going', maybe: 'Maybe', not_going: 'Not going' };

/** How friends are listed in the details, in this order. */
const FRIEND_GROUPS: Array<{ label: string; statuses: EventFriend['status'][] }> = [
  { label: 'Going', statuses: ['going', 'maybe'] },
  { label: 'Invited', statuses: ['invited'] },
  { label: 'Declined', statuses: ['declined'] },
];

function when(o: Occurrence) {
  const tz = o.timeZone;
  const start = formatDateTime(o.start, o.allDay, tz);
  if (!o.end) return start;
  if (o.allDay) {
    return dayKey(new Date(o.end), tz) === dayKey(new Date(o.start), tz) ? start : `${start} – ${formatDateTime(o.end, true, tz)}`;
  }
  const sameNight = new Date(o.end).getTime() - new Date(o.start).getTime() < 24 * 3600 * 1000;
  return `${start} – ${sameNight ? formatTime(o.end, tz) : formatDateTime(o.end, false, tz)}`;
}

export default function EventDetails({
  occurrence: o,
  signedIn,
  onClose,
  onEdit,
}: {
  occurrence: Occurrence;
  signedIn: boolean;
  onClose: () => void;
  onEdit: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState('');
  const [hasTicket, setHasTicket] = useState(!!o.ticket?.has);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [friends, setFriends] = useState<EventFriend[]>([]);

  function loadFriends() {
    getEventFriends(o.eventId, o.occurrence).then((res) => res.ok && setFriends(res.data));
  }
  useEffect(() => {
    if (signedIn) loadFriends();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, o.eventId, o.occurrence]);

  function run(action: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) {
    setError('');
    startTransition(async () => {
      const res = await action();
      if (!res.ok) setError(res.error ?? 'Something went wrong.');
      else after?.();
    });
  }

  // The ticket toggle saves straight away. Ticket notes aren't shown for now, but stored ones are kept.
  function toggleTicket() {
    if (!o.status || o.status === 'not_going') return;
    const has = !hasTicket;
    setHasTicket(has);
    const status = o.status;
    run(() => respond(o.eventId, o.occurrence, status, { has, info: o.ticket?.info }));
  }
  const attending = o.status === 'going' || o.status === 'maybe';

  return (
    <Modal title={o.title} onClose={onClose} wide>
      <div className="[&>*+*]:mt-3">
        <div className={chips}>
          {o.vibes.map((v) => (
              <span key={v} className={chip({ vibe: v, interactive: false })}>
              #{v}
            </span>
          ))}
          {o.private && <span className={chip({ interactive: false })}>🔒 Private</span>}
          {o.ticketPrice !== undefined && (
              <span className={chip({ interactive: false })} title="Ticket price">
              🏷️ {formatPrice(o.ticketPrice, o.city)}
            </span>
          )}
        </div>
        <p className="">{when(o)}</p>
        {(o.location || o.city) && (
          <p>
            {o.location ? (
              <Link
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([o.location, o.city].filter(Boolean).join(', '))}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {o.location?.split(',')[0]}
              </Link>
            ) : o.city}
          </p>
        )}
        {o.creatorName && <p className={cx(muted, 'text-sm')}>Added by {o.isOwner ? 'you' : o.creatorName}</p>}
        {o.description && (
          <p className="whitespace-pre-line wrap-anywhere">{o.description}</p>
        )}
        {/* One row: tickets link, your response, ticket status. */}
        {(o.link || signedIn || o.canInvite) && (
          <div className="flex flex-wrap items-center gap-3">
            {o.link && (
              <Link variant="default" href={o.link} target="_blank" rel="noopener noreferrer">
                {o.ticketed ? 'Tickets & Info' : 'More Info'}
              </Link>
            )}
            {signedIn && (
              // Pressing the selected answer again clears it.
              <SegmentedGroup
                label="Your response"
                selectionMode="single"
                selectedKeys={o.status ? [o.status] : []}
                onSelectionChange={(keys) => {
                  if (pending) return;
                  const s = [...keys][0] as RsvpStatus | undefined;
                  if (!s) run(() => clearResponse(o.eventId, o.occurrence));
                  else run(() => respond(o.eventId, o.occurrence, s, s === 'not_going' ? undefined : o.ticket));
                }}
              >
                {(Object.keys(STATUS_LABELS) as RsvpStatus[]).map((s) => (
                  <Segment key={s} id={s}>
                    {STATUS_LABELS[s]}
                  </Segment>
                ))}
              </SegmentedGroup>
            )}
            {signedIn && attending && o.ticketed && (
              <Button
                variant="subtle"
                size="sm"
                aria-pressed={hasTicket}
                className={cx('font-medium', !hasTicket && warningText)}
                isDisabled={pending}
                onPress={toggleTicket}
              >
                {hasTicket ? '✅ Ticket' : '⚠️ Ticket required'}
              </Button>
            )}
          </div>
        )}
        {signedIn && (
          <div className="flex flex-col gap-2" aria-label="Friends">
            {FRIEND_GROUPS.map(({ label, statuses }) => {
              const list = friends.filter((f) => statuses.includes(f.status));
              if (!list.length) return null;
              return (
                <div key={label} className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <span className={cx(muted, 'text-sm')}>{label}:</span>
                  {list.map((f) => {
                    const declined = f.status === 'declined';
                    return (
                      <span key={f.id} className={cx('flex items-center gap-2 text-sm', declined && 'text-white/40')}>
                        <Avatar id={f.id} name={f.name} muted={declined} />
                        <span className={declined ? 'line-through' : undefined}>{f.name}</span>
                        {f.status === 'maybe' && <span className="-ml-1 text-white/50">(maybe)</span>}
                      </span>
                    );
                  })}
                </div>
              );
            })}
            {friends.length === 0 && <p className={cx(muted, 'text-sm')}>None of your friends are going or invited yet.</p>}
            {o.canInvite && (
              <div>
                <PopoverButton trigger="✉️ Invite more" label="Invite friends">
                  <InvitePanel eventId={o.eventId} occurrence={o.occurrence} isPrivate={o.private} onChange={loadFriends} />
                </PopoverButton>
              </div>
            )}
          </div>
        )}
        {signedIn ? (
          o.invited && o.status === null && <p className={cx(muted, 'text-sm')}>You were invited to this event.</p>
        ) : (
          <p>
            <SignInButton className={linkButton} label="Sign in" /> to respond to this event.
          </p>
        )}

        {o.isOwner && (
          <div className="flex flex-wrap items-center gap-2">
            {!o.recurring && (
              <Button onPress={onEdit}>Edit event</Button>
            )}
            {confirmDelete ? (
              <>
                <span>Delete this event for everyone?</span>
                <Button variant="danger" isDisabled={pending} onPress={() => run(() => deleteEvent(o.eventId), onClose)}>
                  Yes, delete
                </Button>
                <Button variant="subtle" onPress={() => setConfirmDelete(false)}>
                  Cancel
                </Button>
              </>
            ) : (
              <Button variant="subtle" className="text-danger" onPress={() => setConfirmDelete(true)}>
                Delete
              </Button>
            )}
          </div>
        )}

        {error && <p className={errorText}>{error}</p>}
      </div>
    </Modal>
  );
}

/** Background colours for avatars, picked from the user's id so each person keeps the same one. */
const AVATAR_COLOURS = Object.values(VIBE_FILL).filter((c) => !c.includes('vibe-none'));

function Avatar({ id, name, muted: dim }: { id: string; name: string; muted?: boolean }) {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span
      aria-hidden
      className={cx(
        'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
        dim ? 'border-line bg-white/10 text-white/50' : cx('text-white', AVATAR_COLOURS[hash % AVATAR_COLOURS.length]),
      )}
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}
