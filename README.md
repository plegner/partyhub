# PartyHub

A large month-view calendar for parties and events, with friends, groups, invites, RSVPs and ticket tracking.
Built with Next.js 16 (App Router, server actions) and MongoDB. Sign-in uses passkeys (WebAuthn) only: no email
address, username or password is stored. New users just pick a display name.

## Features

- **Calendar**: month view of everything you're going to or might go to. A view menu switches between "Events I'm
  going to" (default), "Also declined events" (adds invitations and your own events you're not going to, with a badge
  for unanswered invitations) and "All public events". Filter by text (title, description, tags), city and vibe.
- **Cities**: every event has a city (London, Manchester, Berlin, Sydney). Times are entered and shown in the city's
  own timezone, so a 22:00 party in Sydney shows as 22:00.
- **Tickets**: events can have an optional ticket price, shown in the city's currency (£, € or A$). When you respond
  you can record ticket details. The calendar shows 🎟️ when you have a ticket and ⚠️ when a ticketed event still
  needs one.
- **Events**: add one-off events in a popup (separate date and time fields, optional end, all-day, ticketed).
  Events added in the app are always private: only the owner and the people they invite see them. The only public
  events are the ones from the seed script. Owners can edit or delete their events, and can mark themselves
  "not going" to their own events.
- **RSVP**: going / maybe / not going, per occurrence for recurring events.
- **Friends**: one reusable invite link per person (with a reset button) that makes whoever opens it your friend.
- **Groups**: put friends into groups and invite a whole group to an event in one go. Members see every group they are in and can leave it; only the group's admin (its creator) can add people.
- **Event invites**: each event lists which friends are going, invited or declined; "Invite more" opens a popover to tick groups and friends or copy your invite link for the event. Anyone can invite people to public (seeded) events;
  only the owner can invite people to their own events.
- **Calendar subscription**: each user has a private iCalendar feed with one-click "Add to Google Calendar".

## Accounts and passkeys

There is no login page. The header's "Sign in" button opens a small dialog: new users type their name, accept the
terms and create an account, which saves a discoverable passkey. Returning users pick their passkey from the name
field's autofill (where the browser supports it) or press "Sign in with a passkey". Once a browser has been used to sign
in, "Sign in" skips the dialog and asks for the passkey straight away (falling back to the dialog if none is picked).
Accounts created before this flow, without a name or accepted terms, finish sign-up in an "Almost there" step. Friends, groups and account settings open in a modal from the header.
Synced passkeys (iCloud Keychain, Google Password Manager, 1Password…) follow the user to their other devices, and
extra devices can be added from the Account page. With no email there is no account recovery: losing every passkey
means losing the account.

## Getting started

```bash
cp .env.example .env.local   # then fill in MONGODB_URI and AUTH_SECRET
npm install
npm run seed                 # optional: loads the party events in scripts/seed-events.json
npm run dev
```

Open http://localhost:3000. Passkeys work on `localhost` without HTTPS; anywhere else the app must be served over
HTTPS, and `APP_URL` should be set to its public URL (passkeys are bound to that domain).

### Environment variables

| Variable               | Description                                                                    |
| ---------------------- | ------------------------------------------------------------------------------ |
| `MONGODB_URI`          | MongoDB connection string                                                      |
| `MONGODB_DB`           | Database name (default `partyhub`)                                             |
| `AUTH_SECRET`          | Random string of 32+ characters used to sign session cookies                  |
| `APP_URL`              | Public URL, used for passkeys, invite links and the calendar feed             |
| `WEBAUTHN_RP_ID`       | Optional passkey relying-party id (defaults to the `APP_URL` hostname)         |
| `TIMEZONE` | Timezone for "today", the month grid and events without a city (default `Europe/London`) |

## Data model

Events live in the `events` collection (`city` is one of the cities in `lib/types.ts`; add more there with their
timezone):

```ts
type Vibe = 'gay' | 'mixed' | 'festival' | 'techno';

interface Event {
  title: string;
  description: string; // plain text; line breaks are shown as written
  location: string;
  city?: 'London' | 'Manchester' | 'Berlin' | 'Sydney';
  link: string;
  vibes: Vibe[];
  date?: Date; // empty when using instances
  endDate?: Date; // for all-day events: the last day (inclusive)
  allDay?: boolean;
  ticketed?: boolean;
  ticketPrice?: number; // optional, in the city's currency (GBP, EUR or AUD); 0 means free
  creator?: string; // user uuid
  private?: boolean;
  featured?: boolean;
  instances?: Array<{ title?: string; description?: string; location?: string; link?: string; date?: string }>;
}
```

Recurring parties use `instances`: each instance only overrides the properties that differ from the main event. An
instance `date` of the form `YYYY-MM-DD` is an all-day occurrence; any other value is parsed as a timestamp. If the
main event has both `date` and `endDate`, their difference is used as each instance's duration. Recurring and
featured events are managed directly in the database; the app only creates one-off, non-featured events.

Other collections: `users`, `passkeys`, `rsvps` (one per user and occurrence, with optional ticket info),
`friendships`, `groups`, `invites` (friend and event invite links) and `eventInvites` (who was invited to which
event). Indexes are created automatically on first connection.
