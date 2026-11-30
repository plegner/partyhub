import { getOrigin, requireUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import CopyField from '@/app/components/CopyField';
import AccountForms, { AddPasskey, PasskeyRow, ResetCalendar, SignOut } from './AccountForms';

export const metadata = { title: 'Account · PartyHub' };

export default async function AccountPage() {
  const user = await requireUser('/account');
  const { passkeys } = await getDb();
  const keys = await passkeys.find({ userId: user._id }).sort({ createdAt: 1 }).toArray();
  const origin = await getOrigin();
  const feedUrl = `${origin}/api/calendar/${user.calendarToken}`;
  const webcal = feedUrl.replace(/^https?:\/\//, 'webcal://');
  const googleUrl = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;

  return (
    <main className="narrow">
      <h1>Your account</h1>

      <section className="panel">
        <h2>Profile</h2>
        <p className="muted small">This is the name your friends see.</p>
        <AccountForms name={user.name} />
      </section>

      <section className="panel">
        <h2>Subscribe in Google Calendar</h2>
        <p className="muted">
          Everything you&apos;re going to (or might go to) shows up in your own calendar and stays in sync. Google refreshes
          subscribed calendars every few hours.
        </p>
        <p>
          <a className="button primary" href={googleUrl} target="_blank" rel="noopener noreferrer">
            Add to Google Calendar ↗
          </a>{' '}
          <a className="button" href={webcal}>
            Open in Apple Calendar / Outlook
          </a>
        </p>
        <p className="muted small">Or paste this private address into any calendar app (“From URL”). Keep it secret.</p>
        <CopyField value={feedUrl} label="Calendar feed address" />
        <ResetCalendar />
      </section>

      <section className="panel">
        <h2>Passkeys</h2>
        <p className="muted small">
          Passkeys are the only way into your account. Add one on a second device so you can&apos;t get locked out.
        </p>
        <ul className="list">
          {keys.map((k) => (
            <PasskeyRow
              key={k._id}
              id={k._id}
              label={`${k.backedUp ? 'Synced passkey' : 'Device passkey'}${k.transports?.length ? ` (${k.transports.join(', ')})` : ''}`}
              created={k.createdAt.toISOString().slice(0, 10)}
              lastUsed={k.lastUsedAt?.toISOString().slice(0, 10)}
              canDelete={keys.length > 1}
            />
          ))}
        </ul>
        <AddPasskey />
      </section>

      <SignOut />
    </main>
  );
}
