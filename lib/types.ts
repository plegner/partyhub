import type { Binary, ObjectId } from 'mongodb';

export type Vibe = 'gay' | 'mixed' | 'festival' | 'techno';
export const VIBES: readonly Vibe[] = ['gay', 'mixed', 'festival', 'techno'];

/** Cities events can be in, with the timezone their times are entered and shown in. */
export const CITIES = {
  London: 'Europe/London',
  Manchester: 'Europe/London',
  Berlin: 'Europe/Berlin',
  Sydney: 'Australia/Sydney',
} as const;
export type City = keyof typeof CITIES;
export const CITY_NAMES = Object.keys(CITIES) as City[];
export const isCity = (c: unknown): c is City => typeof c === 'string' && c in CITIES;
export const cityTimeZone = (c: string | undefined, fallback: string) => (isCity(c) ? CITIES[c] : fallback);

export interface EventInstance {
  title?: string;
  description?: string;
  location?: string;
  link?: string;
  date?: string;
}

/** The event shape stored in the `events` collection (plus `_id`). */
export interface Event {
  title: string;
  description: string; // markdown or html
  location: string;
  city?: City;
  link: string;
  vibes: Vibe[];
  date?: Date; // empty when using instances
  endDate?: Date;
  allDay?: boolean;
  ticketed?: boolean;
  creator?: string; // user uuid
  private?: boolean;
  featured?: boolean;
  instances?: EventInstance[]; // for recurring parties; only overrides differing properties
}

export interface EventDoc extends Event {
  _id: ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

export type RsvpStatus = 'going' | 'maybe' | 'not_going';
export const RSVP_STATUSES: readonly RsvpStatus[] = ['going', 'maybe', 'not_going'];

export interface Ticket {
  has: boolean;
  info?: string;
}

/** A user's response to one occurrence of an event. `occurrence` is '' for single events, or the instance date. */
export interface RsvpDoc {
  _id?: ObjectId;
  eventId: ObjectId;
  userId: string;
  occurrence: string;
  status: RsvpStatus;
  ticket?: Ticket;
  updatedAt: Date;
}

export interface UserDoc {
  _id: string; // uuid
  name: string; // empty until the user finishes sign-up
  termsAcceptedAt?: Date;
  calendarToken: string;
  createdAt: Date;
}

export interface PasskeyDoc {
  _id: string; // credential id (base64url)
  userId: string;
  publicKey: Binary;
  counter: number;
  transports?: string[];
  deviceType?: string;
  backedUp?: boolean;
  createdAt: Date;
  lastUsedAt?: Date;
}

export interface FriendshipDoc {
  _id?: ObjectId;
  pair: string; // "<smaller uuid>|<larger uuid>", unique
  users: [string, string];
  createdAt: Date;
}

export interface GroupDoc {
  _id: ObjectId;
  owner: string;
  name: string;
  members: string[];
  createdAt: Date;
}

export type InviteKind = 'friend' | 'event';

export interface InviteDoc {
  _id: string; // random token used in the link
  kind: InviteKind;
  from: string;
  note?: string; // personalised message, e.g. "Hey Sam!"
  eventId?: ObjectId;
  createdAt: Date;
  expiresAt?: Date;
  usedBy?: string; // friend invites are single use
}

export interface EventInviteDoc {
  _id?: ObjectId;
  eventId: ObjectId;
  userId: string;
  invitedBy: string;
  createdAt: Date;
}

/** One concrete, serialisable occurrence of an event as sent to the client. */
export interface Occurrence {
  key: string; // `${eventId}~${occurrence}`
  eventId: string;
  occurrence: string;
  title: string;
  descriptionHtml: string;
  descriptionText: string;
  location: string;
  city?: City;
  timeZone: string; // the city's timezone, used to show times
  link: string;
  vibes: Vibe[];
  start: string; // ISO
  end?: string; // ISO
  allDay: boolean;
  ticketed: boolean;
  featured: boolean;
  private: boolean;
  recurring: boolean;
  isOwner: boolean;
  creatorName?: string;
  invited: boolean;
  canInvite: boolean;
  status: RsvpStatus | null;
  ticket?: Ticket;
  // raw values for the edit form (own, non-recurring events only)
  rawDescription?: string;
}

export interface PublicUser {
  id: string;
  name: string;
}
