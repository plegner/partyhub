import { Link } from '@/app/components/ui';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { eventTimeZone } from '@/lib/events';
import { formatDateTime } from '@/lib/time';
import AcceptInvite from './AcceptInvite';
import SignInButton from '@/app/components/SignInButton';
import { button, errorText, muted } from '@/lib/ui';

export const metadata = { title: 'Invite · PartyHub' };

export default async function InvitePage({ params }: PageProps<'/invite/[token]'>) {
  const { token } = await params;
  const { invites, users, events } = await getDb();
  const invite = await invites.findOne({ _id: token });
  const valid = invite && (!invite.expiresAt || invite.expiresAt > new Date());
  const [user, inviter, event] = await Promise.all([
    getCurrentUser(),
    valid ? users.findOne({ _id: invite.from }) : null,
    valid && invite.eventId ? events.findOne({ _id: invite.eventId }) : null,
  ]);

  if (!valid || !inviter || (invite.kind === 'event' && !event)) {
    return (
      <main className="mx-auto max-w-[720px] px-4 pt-8 pb-16 md:px-6">
        <h1>Invite not found</h1>
        <p className={muted}>This invite link has expired or no longer exists.</p>
        <Link href="/" variant="default">
          Go to the calendar
        </Link>
      </main>
    );
  }

  const used = invite.kind === 'friend' && invite.usedBy && invite.usedBy !== user?._id;
  const firstDate = event?.date?.toISOString() ?? event?.instances?.find((i) => i.date)?.date;

  return (
    <main className="mx-auto max-w-[720px] px-4 pt-8 pb-16 text-center md:px-6 [&>*+*]:mt-3 [&>img]:mx-auto">
      <img src="/disco-ball.svg" alt="" width={72} height={72} />
      {invite.kind === 'friend' ? (
        <h1>{inviter.name} wants to be friends on PartyHub</h1>
      ) : (
        <>
          <h1>{inviter.name} invited you to {event!.title}</h1>
          {firstDate && !Number.isNaN(Date.parse(firstDate)) && (
            <p className="font-medium text-warning">{formatDateTime(new Date(firstDate).toISOString(), !!event!.allDay, eventTimeZone(event!))}{event!.instances?.length ? ' and more dates' : ''}</p>
          )}
          {(event!.location || event!.city) && <p>📍 {[event!.location, event!.city].filter(Boolean).join(', ')}</p>}
        </>
      )}
      {invite.note && <blockquote className="text-lg text-white/65 italic">“{invite.note}”</blockquote>}

      {used ? (
        <p className={errorText}>This personal invite has already been used.</p>
      ) : user ? (
        user._id === invite.from && invite.kind === 'friend' ? (
          <p className={muted}>This is your own invite link. Send it to a friend!</p>
        ) : (
          <AcceptInvite token={token} label={invite.kind === 'friend' ? `Add ${inviter.name} as a friend` : 'Open the event'} />
        )
      ) : (
        <>
          <p className={muted}>Sign in or create an account with a passkey to accept.</p>
          <SignInButton className={button('primary')} label="Sign in to accept" />
        </>
      )}
    </main>
  );
}
