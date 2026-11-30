'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { clearResponse, deleteEvent, respond } from '@/app/actions/events';
import { getEventFriends, type EventFriend } from '@/app/actions/social';
import { formatDateTime, formatTime, dayKey } from '@/lib/time';
import { formatPrice, type Occurrence, type RsvpStatus } from '@/lib/types';
import InvitePanel from './InvitePanel';
import SignInButton from './SignInButton';
import { Button, Link, Modal, Segment, SegmentedGroup, TextField } from './ui';
import { chip, chips, cx, errorText, linkButton, muted, warningText } from '@/lib/ui';

const STATUS_LABELS: Record<RsvpStatus, string> = { going: 'Going', maybe: 'Maybe', not_going: 'Not going' };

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
  const [ticketInfo, setTicketInfo] = useState(o.ticket?.info ?? '');
  const [showInvite, setShowInvite] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [friends, setFriends] = useState<EventFriend[]>([]);

  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    getEventFriends(o.eventId, o.occurrence).then((res) => live && res.ok && setFriends(res.data));
    return () => {
      live = false;
    };
  }, [signedIn, o.eventId, o.occurrence]);

  function run(action: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) {
    setError('');
    startTransition(async () => {
      const res = await action();
      if (!res.ok) setError(res.error ?? 'Something went wrong.');
      else after?.();
    });
  }

  // Ticket state is saved automatically: toggles at once, notes shortly after typing stops (or on blur).
  const saved = useRef({ has: !!o.ticket?.has, info: o.ticket?.info ?? '' });
  function saveTicket(has: boolean, info: string) {
    if (!o.status || o.status === 'not_going') return;
    if (saved.current.has === has && saved.current.info === info) return;
    saved.current = { has, info };
    const status = o.status;
    run(() => respond(o.eventId, o.occurrence, status, { has, info }));
  }
  useEffect(() => {
    // Read the ticket flag from the ref: the toggle may have changed it since this render.
    const t = setTimeout(() => saveTicket(saved.current.has, ticketInfo), 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticketInfo]);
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
        {/* One row: tickets link, your response, invite. */}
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
            {o.canInvite && !showInvite && <Button onPress={() => setShowInvite(true)}>✉️ Invite friends</Button>}
          </div>
        )}
        {friends.length > 0 && (
          <div className={chips} aria-label="Friends">
            <span className={cx(muted, 'text-sm')}>Friends:</span>
            {friends.map((f) => (
              <span
                key={f.id}
                className={cx(chip({ interactive: false }), f.status === 'declined' && 'text-white/40')}
                title={f.status === 'declined' ? `${f.name} can't make it` : f.status === 'maybe' ? `${f.name} might go` : `${f.name} is going`}
              >
                <span className={f.status === 'declined' ? 'line-through' : undefined}>{f.name}</span>
                {f.status === 'maybe' && <span className="text-white/50"> (maybe)</span>}
              </span>
            ))}
          </div>
        )}
        {o.canInvite && showInvite && <InvitePanel eventId={o.eventId} isPrivate={o.private} />}
        {signedIn ? (
          <>
            {o.invited && o.status === null && <p className={cx(muted, 'text-sm')}>You were invited to this event.</p>}

            {attending && o.ticketed && (
              <div className="flex flex-wrap items-center gap-3">
                {/* Press to toggle; saves straight away. */}
                <Button
                  variant="subtle"
                  size="sm"
                  aria-pressed={hasTicket}
                  className={cx('font-medium', !hasTicket && warningText)}
                  onPress={() => {
                    setHasTicket(!hasTicket);
                    saveTicket(!hasTicket, ticketInfo);
                  }}
                >
                  {hasTicket ? '✅ Ticket' : '⚠️ Ticket required'}
                </Button>
                {hasTicket && (
                  <TextField
                    aria-label="Ticket notes"
                    className="min-w-48 flex-1"
                    placeholder="Ticket notes (order number, guest list, who has it…)"
                    value={ticketInfo}
                    maxLength={1000}
                    onChange={setTicketInfo}
                    onBlur={() => saveTicket(hasTicket, ticketInfo)}
                  />
                )}
              </div>
            )}
          </>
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
