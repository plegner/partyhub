'use client';

import { useState, useTransition } from 'react';
import { clearResponse, deleteEvent, respond } from '@/app/actions/events';
import { formatDateTime, formatTime, dayKey } from '@/lib/time';
import { formatPrice, type Occurrence, type RsvpStatus } from '@/lib/types';
import InvitePanel from './InvitePanel';
import SignInButton from './SignInButton';
import { Button, Checkbox, Chip, ChipGroup, Link, Modal, TextField } from './ui';
import { button, chip, chips, cx, errorText, linkButton, muted, panel, warningText } from '@/lib/ui';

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

  function run(action: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) {
    setError('');
    startTransition(async () => {
      const res = await action();
      if (!res.ok) setError(res.error ?? 'Something went wrong.');
      else after?.();
    });
  }

  const ticketDirty = hasTicket !== !!o.ticket?.has || ticketInfo !== (o.ticket?.info ?? '');
  const attending = o.status === 'going' || o.status === 'maybe';

  return (
    <Modal title={o.title} onClose={onClose} wide>
      <div className="[&>*+*]:mt-2.5">
        <p className="font-medium text-warning">{when(o)}</p>
        {(o.location || o.city) && (
          <p>
            📍{' '}
            {o.location ? (
              <Link
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([o.location, o.city].filter(Boolean).join(', '))}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {o.location}
              </Link>
            ) : null}
            {o.location && o.city ? ', ' : ''}
            {o.city}
          </p>
        )}
        <div className={chips}>
          {o.vibes.map((v) => (
            <span key={v} className={chip({ vibe: v, interactive: false })}>
              #{v}
            </span>
          ))}
          {o.featured && <span className={chip({ interactive: false })}>★ Featured</span>}
          {o.private && <span className={chip({ interactive: false })}>🔒 Private</span>}
          {o.ticketed && <span className={chip({ interactive: false })}>🎟️ Ticketed</span>}
          {o.ticketPrice !== undefined && (
            <span className={chip({ interactive: false })} title="Ticket price">
              🏷️ {formatPrice(o.ticketPrice, o.city)}
            </span>
          )}
          {o.recurring && <span className={chip({ interactive: false })}>🔁 Recurring</span>}
        </div>
        {o.creatorName && <p className={cx(muted, 'text-sm')}>Added by {o.isOwner ? 'you' : o.creatorName}</p>}
        {o.link && (
          <p>
            <Link variant="default" href={o.link} target="_blank" rel="noopener noreferrer">
              {o.ticketed ? 'Tickets & info ↗' : 'More info ↗'}
            </Link>
          </p>
        )}
        {o.description && (
          <p className="rounded-lg bg-black/15 p-3 whitespace-pre-line wrap-anywhere">{o.description}</p>
        )}

        {signedIn ? (
          <section className={panel}>
            <h3>Are you going?</h3>
            {/* Pressing the selected answer again clears it. */}
            <ChipGroup
              label="Your response"
              selectionMode="single"
              selectedKeys={o.status ? [o.status] : []}
              isDisabled={pending}
              onSelectionChange={(keys) => {
                const s = [...keys][0] as RsvpStatus | undefined;
                if (!s) run(() => clearResponse(o.eventId, o.occurrence));
                else run(() => respond(o.eventId, o.occurrence, s, s === 'not_going' ? undefined : o.ticket));
              }}
            >
              {(Object.keys(STATUS_LABELS) as RsvpStatus[]).map((s) => (
                <Chip key={s} id={s} className={(selected) => button(selected ? 'selected' : 'default')}>
                  {STATUS_LABELS[s]}
                </Chip>
              ))}
            </ChipGroup>
            {o.invited && o.status === null && <p className={cx(muted, 'mt-2 text-sm')}>You were invited to this event.</p>}

            {attending && (
              <form
                className="mt-3 flex flex-col gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(() => respond(o.eventId, o.occurrence, o.status!, { has: hasTicket, info: ticketInfo }));
                }}
              >
                {needsTicketText(o)}
                <Checkbox isSelected={hasTicket} onChange={setHasTicket} className="self-start">
                  I have a ticket
                </Checkbox>
                <TextField
                  aria-label="Ticket details"
                  placeholder="Ticket details (order number, guest list, who has it…)"
                  value={ticketInfo}
                  maxLength={1000}
                  onChange={setTicketInfo}
                />
                <Button type="submit" className="self-start" isDisabled={pending || !ticketDirty}>
                  Save ticket info
                </Button>
              </form>
            )}
          </section>
        ) : (
          <p className={panel}>
            <SignInButton className={linkButton} label="Sign in" /> to respond to this event.
          </p>
        )}

        {o.canInvite && (
          <section className={panel}>
            {showInvite ? (
              <InvitePanel eventId={o.eventId} isPrivate={o.private} />
            ) : (
              <Button onPress={() => setShowInvite(true)}>✉️ Invite people</Button>
            )}
          </section>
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

function needsTicketText(o: Occurrence) {
  if (!o.ticketed || o.ticket?.has) return null;
  return <p className={warningText}>⚠️ This event is ticketed and you don&apos;t have a ticket yet.</p>;
}
