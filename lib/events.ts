import 'server-only';
import { ObjectId, type Filter } from 'mongodb';
import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';
import { getDb } from './db';
import { TIMEZONE, isDateString, zonedToUtc } from './time';
import { cityTimeZone, isCity, type EventDoc, type Occurrence, type RsvpDoc, type UserDoc } from './types';

const SANITIZE: sanitizeHtml.IOptions = {
  allowedTags: [...sanitizeHtml.defaults.allowedTags, 'img'],
  allowedAttributes: { a: ['href', 'title'], img: ['src', 'alt', 'title'] },
  allowedSchemes: ['http', 'https', 'mailto'],
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', { target: '_blank', rel: 'noopener noreferrer' }),
  },
};

/** Descriptions can be markdown or html; both go through marked (html passes through) and are sanitised. */
export function renderDescription(source: string) {
  const html = sanitizeHtml(marked.parse(source || '', { async: false, gfm: true, breaks: true }), SANITIZE);
  const text = sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, ' ').trim();
  return { html, text };
}

export function safeLink(link: string | undefined) {
  if (!link) return '';
  try {
    const url = new URL(link);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : '';
  } catch {
    return '';
  }
}

/** Parses an instance date: "YYYY-MM-DD" means an all-day occurrence, anything else is parsed as a timestamp. */
function parseInstanceDate(date: string, tz: string): { start: Date; allDay?: boolean } | null {
  if (isDateString(date)) return { start: zonedToUtc(date, '00:00', tz), allDay: true };
  const t = Date.parse(date);
  return Number.isNaN(t) ? null : { start: new Date(t) };
}

/** Mongo filter for events a user may see: public ones, their own, and those they were invited to. */
export async function visibilityFilter(userId: string | null): Promise<Filter<EventDoc>> {
  if (!userId) return { private: { $ne: true } };
  const { eventInvites } = await getDb();
  const invited = await eventInvites.find({ userId }, { projection: { eventId: 1 } }).toArray();
  return {
    $or: [{ private: { $ne: true } }, { creator: userId }, { _id: { $in: invited.map((i) => i.eventId) } }],
  };
}

export async function getVisibleEvent(eventId: string, userId: string | null) {
  if (!ObjectId.isValid(eventId)) return null;
  const { events } = await getDb();
  return events.findOne({ $and: [{ _id: new ObjectId(eventId) }, await visibilityFilter(userId)] });
}

export async function isInvited(eventId: ObjectId, userId: string) {
  const { eventInvites } = await getDb();
  return (await eventInvites.countDocuments({ eventId, userId }, { limit: 1 })) > 0;
}

/** Public events can be shared by anyone; private ones only by their owner. */
export function canInviteTo(event: EventDoc, userId: string) {
  return !event.private || event.creator === userId;
}

interface ExpandOptions {
  from?: Date;
  to?: Date;
}

export function eventTimeZone(event: EventDoc) {
  return cityTimeZone(event.city, TIMEZONE);
}

/** Expands an event into its concrete occurrences (one for single events, one per instance for recurring ones). */
export function expandEvent(event: EventDoc, { from, to }: ExpandOptions = {}) {
  const out: Array<{
    occurrence: string;
    title: string;
    description: string;
    location: string;
    link: string;
    start: Date;
    end?: Date;
    allDay: boolean;
  }> = [];
  const inRange = (start: Date, end?: Date) =>
    (!to || start < to) && (!from || (end ?? start) >= from || start >= from);

  if (event.instances?.length) {
    const duration = event.date && event.endDate ? event.endDate.getTime() - event.date.getTime() : undefined;
    for (const inst of event.instances) {
      if (!inst.date) continue;
      const parsed = parseInstanceDate(inst.date, eventTimeZone(event));
      if (!parsed) continue;
      const allDay = parsed.allDay ?? !!event.allDay;
      const end = duration && duration > 0 ? new Date(parsed.start.getTime() + duration) : undefined;
      if (!inRange(parsed.start, end)) continue;
      out.push({
        occurrence: inst.date,
        title: inst.title ?? event.title,
        description: inst.description ?? event.description,
        location: inst.location ?? event.location,
        link: inst.link ?? event.link,
        start: parsed.start,
        end,
        allDay,
      });
    }
  } else if (event.date) {
    if (inRange(event.date, event.endDate)) {
      out.push({
        occurrence: '',
        title: event.title,
        description: event.description,
        location: event.location,
        link: event.link,
        start: event.date,
        end: event.endDate,
        allDay: !!event.allDay,
      });
    }
  }
  return out;
}

/** Loads every occurrence the user can see between `from` and `to`, annotated with their RSVP and invite state. */
export async function loadOccurrences(user: UserDoc | null, from: Date, to: Date): Promise<Occurrence[]> {
  const { events, rsvps, eventInvites, users } = await getDb();
  const userId = user?._id ?? null;
  const docs = await events
    .find({
      $and: [
        await visibilityFilter(userId),
        {
          $or: [
            { date: { $lt: to }, endDate: { $gte: from } },
            { date: { $gte: from, $lt: to } },
            { 'instances.0': { $exists: true } },
          ],
        },
      ],
    })
    .toArray();

  const ids = docs.map((d) => d._id);
  const [myRsvps, myInvites, creators] = await Promise.all([
    userId ? rsvps.find({ userId, eventId: { $in: ids } }).toArray() : Promise.resolve([] as RsvpDoc[]),
    userId ? eventInvites.find({ userId, eventId: { $in: ids } }).toArray() : Promise.resolve([]),
    users
      .find({ _id: { $in: [...new Set(docs.map((d) => d.creator).filter((c): c is string => !!c))] } })
      .project<{ _id: string; name: string }>({ name: 1 })
      .toArray(),
  ]);
  const rsvpBy = new Map(myRsvps.map((r) => [`${r.eventId}~${r.occurrence}`, r]));
  const invitedTo = new Set(myInvites.map((i) => String(i.eventId)));
  const creatorName = new Map(creators.map((c) => [c._id, c.name]));

  const result: Occurrence[] = [];
  for (const event of docs) {
    const id = String(event._id);
    const isOwner = !!userId && event.creator === userId;
    const recurring = !!event.instances?.length;
    for (const occ of expandEvent(event, { from, to })) {
      const key = `${id}~${occ.occurrence}`;
      const rsvp = rsvpBy.get(key);
      const desc = renderDescription(occ.description);
      result.push({
        key,
        eventId: id,
        occurrence: occ.occurrence,
        title: occ.title,
        descriptionHtml: desc.html,
        descriptionText: desc.text,
        location: occ.location ?? '',
        ...(isCity(event.city) ? { city: event.city } : {}),
        timeZone: eventTimeZone(event),
        link: safeLink(occ.link),
        vibes: event.vibes ?? [],
        start: occ.start.toISOString(),
        end: occ.end?.toISOString(),
        allDay: occ.allDay,
        ticketed: !!event.ticketed,
        featured: !!event.featured,
        private: !!event.private,
        recurring,
        isOwner,
        creatorName: event.creator ? creatorName.get(event.creator) : undefined,
        invited: invitedTo.has(id),
        canInvite: !!userId && canInviteTo(event, userId),
        status: rsvp?.status ?? null,
        ticket: rsvp?.ticket,
        rawDescription: isOwner && !recurring ? event.description : undefined,
      });
    }
  }
  result.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start));
  return result;
}
