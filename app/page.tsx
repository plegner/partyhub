import { getCurrentUser } from '@/lib/auth';
import { loadOccurrences } from '@/lib/events';
import { redirect } from 'next/navigation';
import { MIN_MONTH, addDays, currentMonth, dayKey, isMonthString, monthGrid, zonedToUtc } from '@/lib/time';
import CalendarApp from './components/CalendarApp';

export default async function Home({ searchParams }: PageProps<'/'>) {
  const params = await searchParams;
  const m = typeof params.m === 'string' ? params.m : undefined;
  const openEvent = typeof params.event === 'string' ? params.event : undefined;
  const openNew = params.new === '1';
  // The calendar starts in September 2026: earlier months, also typed into the URL, go to that month instead.
  if (isMonthString(m) && m < MIN_MONTH) {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (typeof v === 'string') next.set(k, v);
    next.set('m', MIN_MONTH);
    redirect(`/?${next}`);
  }
  const requested = isMonthString(m) ? m : currentMonth();
  const month = requested < MIN_MONTH ? MIN_MONTH : requested;
  const days = monthGrid(month);
  const user = await getCurrentUser();
  // One day of slack on each side: events in other cities' timezones can fall on a different calendar day.
  const occurrences = await loadOccurrences(
    user,
    zonedToUtc(addDays(days[0], -1)),
    zonedToUtc(addDays(days[days.length - 1], 2)),
  );

  return (
    <main className="mx-auto max-w-[1600px] px-4 pt-4 pb-12 md:px-6">
      {!user && (
        <section className="mt-2 mb-6 text-center [&_p]:mb-1">
          <h1>PartyHub</h1>
          <p>Calendar of LGBTQ+ friendly and techno events in London, Manchester, Berlin and Sydney.</p>
          <p className="text-white/65">Sign in with a passkey to RSVP, track tickets, add your own events and invite friends.</p>
        </section>
      )}
      <CalendarApp
        month={month}
        days={days}
        today={dayKey(new Date())}
        occurrences={occurrences}
        signedIn={!!user}
        openEventId={openEvent}
        openNew={openNew}
      />
    </main>
  );
}
