'use server';

import { ObjectId } from 'mongodb';
import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { getVisibleEvent } from '@/lib/events';
import { isDateString, isTimeString, zonedToUtc } from '@/lib/time';
import { CITIES, RSVP_STATUSES, VIBES, isCity, type Event, type RsvpStatus, type Vibe } from '@/lib/types';

type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };

export interface EventInput {
  title: string;
  description: string;
  location: string;
  city: string;
  link: string;
  vibes: string[];
  date: string; // YYYY-MM-DD, in the city's timezone
  time: string; // HH:mm (ignored for all-day events)
  endDate: string; // optional
  endTime: string; // optional
  allDay: boolean;
  ticketed: boolean;
  ticketPrice: string; // optional, in the city's currency
}

function validate(input: EventInput): Result<Omit<Event, 'creator' | 'featured' | 'instances'>> {
  const title = String(input?.title ?? '').trim();
  // Plain text: normalise line endings, keep the line breaks.
  const description = String(input?.description ?? '').replace(/\r\n?/g, '\n').trim();
  const location = String(input?.location ?? '').trim();
  const link = String(input?.link ?? '').trim();
  const allDay = !!input?.allDay;
  if (!title) return { ok: false, error: 'Give your event a title.' };
  if (title.length > 200) return { ok: false, error: 'The title is too long.' };
  if (description.length > 20000) return { ok: false, error: 'The description is too long.' };
  if (location.length > 300) return { ok: false, error: 'The location is too long.' };
  if (link) {
    try {
      const url = new URL(link);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error();
    } catch {
      return { ok: false, error: 'The link must start with http:// or https://' };
    }
  }
  if (!isCity(input?.city)) return { ok: false, error: 'Pick a city.' };
  const city = input.city;
  const tz = CITIES[city];
  const vibes = [...new Set((input?.vibes ?? []).filter((v): v is Vibe => VIBES.includes(v as Vibe)))];

  let ticketPrice: number | undefined;
  const priceText = String(input?.ticketPrice ?? '').trim().replace(',', '.');
  if (priceText) {
    const n = Number(priceText);
    if (!/^\d+(\.\d{1,2})?$/.test(priceText) || !Number.isFinite(n) || n > 100000) {
      return { ok: false, error: 'The ticket price must be a number, like 15 or 12.50.' };
    }
    ticketPrice = n;
  }

  if (!isDateString(String(input?.date ?? ''))) return { ok: false, error: 'Pick a date.' };
  if (!allDay && !isTimeString(String(input?.time ?? ''))) return { ok: false, error: 'Pick a start time.' };
  const date = zonedToUtc(input.date, allDay ? '00:00' : input.time, tz);

  let endDate: Date | undefined;
  const hasEndDate = !!input?.endDate;
  const hasEndTime = !allDay && !!input?.endTime;
  if (hasEndDate || hasEndTime) {
    let endDay = hasEndDate ? input.endDate : input.date;
    if (!isDateString(endDay)) return { ok: false, error: 'The end date is invalid.' };
    if (allDay) {
      endDate = zonedToUtc(endDay, '00:00', tz); // inclusive last day
    } else {
      const endTime = hasEndTime ? input.endTime : input.time;
      if (!isTimeString(endTime)) return { ok: false, error: 'The end time is invalid.' };
      // A party from 22:00 to 04:00 without an end date ends the next morning.
      if (!hasEndDate && endTime <= input.time) endDay = nextDay(endDay);
      endDate = zonedToUtc(endDay, endTime, tz);
    }
    if (endDate < date) return { ok: false, error: 'The event ends before it starts.' };
  }

  return {
    ok: true,
    data: {
      title,
      description,
      location,
      city,
      link,
      vibes,
      date,
      endDate,
      ticketPrice,
      allDay,
      ticketed: !!input?.ticketed,
      private: true, // events created in the app are always private; public ones come from the seed script
    },
  };
}

function nextDay(day: string) {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export async function createEvent(input: EventInput): Promise<Result<{ id: string }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const parsed = validate(input);
  if (!parsed.ok) return parsed;
  const { events, rsvps } = await getDb();
  const now = new Date();
  const { endDate, ticketPrice, ...rest } = parsed.data;
  // Only single, non-featured events can be created from the app.
  const doc: Event & { createdAt: Date; updatedAt: Date } = {
    ...rest,
    ...(endDate ? { endDate } : {}),
    ...(ticketPrice !== undefined ? { ticketPrice } : {}),
    featured: false,
    creator: user._id,
    createdAt: now,
    updatedAt: now,
  };
  const { insertedId } = await events.insertOne(doc as never);
  await rsvps.insertOne({ eventId: insertedId, userId: user._id, occurrence: '', status: 'going', updatedAt: now });
  revalidatePath('/');
  return { ok: true, data: { id: String(insertedId) } };
}

export async function updateEvent(eventId: string, input: EventInput): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  if (!ObjectId.isValid(eventId)) return { ok: false, error: 'Event not found.' };
  const parsed = validate(input);
  if (!parsed.ok) return parsed;
  const { events } = await getDb();
  const { endDate, ticketPrice, ...rest } = parsed.data;
  const unset: Record<string, ''> = {};
  if (!endDate) unset.endDate = '';
  if (ticketPrice === undefined) unset.ticketPrice = '';
  const res = await events.updateOne(
    { _id: new ObjectId(eventId), creator: user._id, 'instances.0': { $exists: false } },
    {
      $set: { ...rest, updatedAt: new Date(), ...(endDate ? { endDate } : {}), ...(ticketPrice !== undefined ? { ticketPrice } : {}) },
      ...(Object.keys(unset).length ? { $unset: unset } : {}),
    },
  );
  if (!res.matchedCount) return { ok: false, error: 'You can only edit your own one-off events.' };
  revalidatePath('/');
  return { ok: true, data: null };
}

export async function deleteEvent(eventId: string): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  if (!ObjectId.isValid(eventId)) return { ok: false, error: 'Event not found.' };
  const _id = new ObjectId(eventId);
  const { events, rsvps, eventInvites, invites } = await getDb();
  const res = await events.deleteOne({ _id, creator: user._id });
  if (!res.deletedCount) return { ok: false, error: 'You can only delete your own events.' };
  await Promise.all([
    rsvps.deleteMany({ eventId: _id }),
    eventInvites.deleteMany({ eventId: _id }),
    invites.deleteMany({ eventId: _id }),
  ]);
  revalidatePath('/');
  return { ok: true, data: null };
}

/** Sets going / maybe / not going (and optional ticket details) for one occurrence of a visible event. */
export async function respond(
  eventId: string,
  occurrence: string,
  status: RsvpStatus,
  ticket?: { has: boolean; info?: string },
): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  if (!RSVP_STATUSES.includes(status)) return { ok: false, error: 'Unknown response.' };
  const event = await getVisibleEvent(eventId, user._id);
  if (!event) return { ok: false, error: 'Event not found.' };
  const occ = String(occurrence ?? '');
  const validOccurrence = event.instances?.length ? event.instances.some((i) => i.date === occ) : occ === '';
  if (!validOccurrence) return { ok: false, error: 'Event date not found.' };

  const { rsvps } = await getDb();
  const set: Record<string, unknown> = { status, updatedAt: new Date() };
  const update: Record<string, unknown> = { $set: set };
  if (ticket && status !== 'not_going') {
    const info = String(ticket.info ?? '').trim().slice(0, 1000);
    set.ticket = { has: !!ticket.has, ...(info ? { info } : {}) };
  } else if (status === 'not_going') {
    update.$unset = { ticket: '' };
  }
  await rsvps.updateOne({ eventId: event._id, userId: user._id, occurrence: occ }, update, { upsert: true });
  revalidatePath('/');
  return { ok: true, data: null };
}

/** Removes a response entirely, so the event goes back to "not responded". */
export async function clearResponse(eventId: string, occurrence: string): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  if (!ObjectId.isValid(eventId)) return { ok: false, error: 'Event not found.' };
  const { rsvps } = await getDb();
  await rsvps.deleteOne({ eventId: new ObjectId(eventId), userId: user._id, occurrence: String(occurrence ?? '') });
  revalidatePath('/');
  return { ok: true, data: null };
}
