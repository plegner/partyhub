import { getDb } from '@/lib/db';
import { eventTimeZone, expandEvent, safeLink, visibilityFilter } from '@/lib/events';
import { addDays, dayKey } from '@/lib/time';
import { formatPrice, type RsvpStatus } from '@/lib/types';

export const dynamic = 'force-dynamic';

function escape(text: string) {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Folds content lines to 75 octets as required by RFC 5545. */
function fold(line: string) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let current = '';
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > (out.length ? 74 : 75)) {
      out.push(current);
      current = '';
      size = 0;
    }
    current += ch;
    size += n;
  }
  out.push(current);
  return out.join('\r\n ');
}

function utc(date: Date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function dateValue(day: string) {
  return day.replace(/-/g, '');
}

/** iCalendar feed of everything the user is going to (or maybe going to). Subscribe from Google Calendar by URL. */
export async function GET(_req: Request, ctx: RouteContext<'/api/calendar/[token]'>) {
  const { token } = await ctx.params;
  const { users, rsvps, events } = await getDb();
  const user = await users.findOne({ calendarToken: token.replace(/\.ics$/, '') });
  if (!user) return new Response('Calendar not found', { status: 404 });

  const mine = await rsvps.find({ userId: user._id, status: { $in: ['going', 'maybe'] } }).toArray();
  const statusBy = new Map(mine.map((r) => [`${r.eventId}~${r.occurrence}`, r]));
  const docs = await events
    .find({ $and: [{ _id: { $in: [...new Set(mine.map((r) => r.eventId))] } }, await visibilityFilter(user._id)] })
    .toArray();

  const from = new Date(Date.now() - 180 * 24 * 3600 * 1000);
  const stamp = utc(new Date());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PartyHub//Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escape(`PartyHub – ${user.name}`)}`,
    'X-PUBLISHED-TTL:PT1H',
  ];

  for (const event of docs) {
    for (const occ of expandEvent(event, { from })) {
      const rsvp = statusBy.get(`${event._id}~${occ.occurrence}`);
      if (!rsvp) continue;
      const status: RsvpStatus = rsvp.status;
      const prefix = status === 'maybe' ? '(Maybe) ' : '';
      const text = (occ.description ?? '').trim();
      const link = safeLink(occ.link);
      const ticketLine = event.ticketed
        ? rsvp.ticket?.has
          ? `🎟 Ticket: ${rsvp.ticket.info || 'yes'}`
          : '⚠️ You still need a ticket'
        : '';
      const priceLine = typeof event.ticketPrice === 'number' ? `Price: ${formatPrice(event.ticketPrice, event.city)}` : '';
      const description = [ticketLine, priceLine, text, link].filter(Boolean).join('\n\n');

      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${event._id}-${occ.occurrence.replace(/[^\w-]/g, '') || 'single'}@partyhub`);
      lines.push(`DTSTAMP:${stamp}`);
      if (occ.allDay) {
        const tz = eventTimeZone(event);
        const first = dayKey(occ.start, tz);
        const last = occ.end ? dayKey(occ.end, tz) : first;
        lines.push(`DTSTART;VALUE=DATE:${dateValue(first)}`);
        lines.push(`DTEND;VALUE=DATE:${dateValue(addDays(last, 1))}`);
      } else {
        lines.push(`DTSTART:${utc(occ.start)}`);
        lines.push(`DTEND:${utc(occ.end ?? new Date(occ.start.getTime() + 4 * 3600 * 1000))}`);
      }
      lines.push(`SUMMARY:${escape(prefix + occ.title)}`);
      const where = [occ.location, event.city].filter(Boolean).join(', ');
      if (where) lines.push(`LOCATION:${escape(where)}`);
      if (description) lines.push(`DESCRIPTION:${escape(description)}`);
      if (link) lines.push(`URL:${escape(link)}`);
      lines.push(`STATUS:${status === 'maybe' ? 'TENTATIVE' : 'CONFIRMED'}`);
      lines.push('END:VEVENT');
    }
  }
  lines.push('END:VCALENDAR');

  return new Response(lines.map(fold).join('\r\n') + '\r\n', {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="partyhub.ics"',
      'Cache-Control': 'private, max-age=900',
    },
  });
}
