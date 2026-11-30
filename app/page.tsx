import { getCurrentUser } from '@/lib/auth';
import { loadOccurrences } from '@/lib/events';
import { addDays, currentMonth, dayKey, isMonthString, monthGrid, zonedToUtc } from '@/lib/time';
import CalendarApp from './components/CalendarApp';

export default async function Home({ searchParams }: PageProps<'/'>) {
  const params = await searchParams;
  const m = typeof params.m === 'string' ? params.m : undefined;
  const openEvent = typeof params.event === 'string' ? params.event : undefined;
  const month = isMonthString(m) ? m : currentMonth();
  const days = monthGrid(month);
  const user = await getCurrentUser();
  const occurrences = await loadOccurrences(user, zonedToUtc(days[0]), zonedToUtc(addDays(days[days.length - 1], 1)));

  return (
    <main className="home">
      {!user && (
        <section className="intro">
          <h1>PartyHub</h1>
          <p>Calendar of LGBTQ+ friendly and techno events in London and the UK.</p>
          <p className="muted">Sign in with a passkey to RSVP, track tickets, add your own events and invite friends.</p>
        </section>
      )}
      <CalendarApp
        month={month}
        days={days}
        today={dayKey(new Date())}
        occurrences={occurrences}
        signedIn={!!user}
        openEventId={openEvent}
      />
    </main>
  );
}
