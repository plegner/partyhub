# Prompt: refresh the PartyHub seed events

Copy everything below the line into Claude (with access to this repo and a browser) to refresh
`scripts/seed-events.json`. Then run `npm run seed` to load it; it upserts by title + city, so
existing events keep their ids and RSVPs.

---

Update `scripts/seed-events.json` in the PartyHub repo with the latest events from the sources below.
Today's date is whatever the current date is; keep events from the **start of the previous month**
onwards and add everything announced into the future, as far ahead as each source shows.

## Output format

`scripts/seed-events.json` is a JSON array. Each event:

```json
{
  "title": "ROAST",
  "description": "One or two plain-text sentences: what kind of party it is and what's special.",
  "location": "Venue name, street address, postcode",
  "city": "London",
  "link": "https://… (ticket or info page, cleaned of tracking parameters)",
  "vibes": ["gay"],
  "date": "2026-12-12T22:00:00+00:00",
  "endDate": "2026-12-13T06:00:00+00:00",
  "ticketed": true,
  "ticketPrice": 20
}
```

Rules:

- `city` must be one of the cities in `CITIES` in `lib/types.ts` (currently London, Manchester, Berlin,
  Sydney, Barcelona). Skip events in other cities.
- `vibes` must come from `VIBES` in `lib/types.ts` (currently mixed, queer, gay, festival, techno, trance,
  social, kinky). Pick 1 to 3 that fit: `gay` for gay-men-focused nights, `queer` for queer/LGBTQ+ mixed
  crowds, `mixed` for mainstream crowds, `kinky` for fetish/dress-code/play parties, `social` for
  meet-ups, quizzes, socials and games, `festival` for festivals and multi-day events, `techno`/`trance`
  for the music.
- Times are local to the city, written as ISO strings **with the correct UTC offset for that date**
  (London +00:00 in winter, +01:00 in summer; Berlin/Barcelona +01:00 / +02:00; Sydney +11:00 / +10:00).
  If a party ends after midnight, `endDate` is the next morning. Omit `endDate` if unknown.
- All-day events (festivals, dates without times): `"date": "2027-06-05T00:00:00+01:00"`, `"allDay": true`,
  and for multi-day events `endDate` = midnight at the start of the **last** day (inclusive).
- `ticketPrice`: the lowest advertised price (early bird, before fees) as a number in the city's currency
  (GBP, EUR, AUD). `0` means free. Omit if unknown. Set `"ticketed": true` when tickets are sold in advance.
- `description`: 1-2 sentences, plain text, in English (translate German), no line-ups longer than a
  headliner or two, no emoji, no prices.
- **Series**: combine recurring parties from the same series into one event with `instances`, even when
  individual titles change (e.g. "BASH Halloween", "Christmas ROAST", "ROAST NYE"). Keep one series per
  city. The parent's `date`/`endDate` are the first occurrence and only set the duration every instance
  gets; each instance overrides only what differs:

  ```json
  {
    "title": "ROAST", "description": "…", "location": "Electrowerkz, 7 Torrens St, London EC1V 1NQ",
    "city": "London", "link": "https://dice.fm/promoters/roast-p9ky", "vibes": ["gay"],
    "ticketed": true, "ticketPrice": 20,
    "date": "2026-09-12T22:00:00+01:00", "endDate": "2026-09-13T06:00:00+01:00",
    "instances": [
      { "date": "2026-09-12T22:00:00+01:00", "link": "https://dice.fm/event/…" },
      { "date": "2026-12-31T21:00:00+00:00", "title": "ROAST NYE", "link": "https://dice.fm/event/…" }
    ]
  }
  ```

  Instance keys: `date` (required; ISO with offset, or `"YYYY-MM-DD"` for an all-day occurrence),
  `title`, `description`, `location`, `link`. Price, vibes and city can't vary per instance.
- Keep `title` + `city` stable for existing events: the seed script matches on them, so renaming a series
  creates a new event.
- Don't invent data. If a time or price isn't published, leave it out. Note anything you couldn't read.

## Sources

Use a real browser for Instagram and Resident Advisor (they block plain fetches). On Instagram, read the
profile bio and the captions of the latest ~12 posts. On RA, read the listed past-events pages for events
since the start of the previous month and the upcoming events, then each event page for times, venue and
price; RA's bot check may need a human to clear it.

### London
- **Feel It** (weekly Fridays at XOYO): https://www.instagram.com/feelitparty/
- **DILF** (London members club + Manchester): https://dilf.uk/cities/london, https://dilf.uk/cities/manchester, https://www.instagram.com/dilf.london/
- **ROAST** (men only, Electrowerkz): https://dice.fm/promoters/roast-p9ky, https://www.instagram.com/roast.london.roast/
- **BASH** (Electrowerkz): https://www.instagram.com/bashclubldn/
- **Electrowerkz** (venue programme: Honey Honey, Grip, Hunter, Riposte, Riot, Slimelight, Torture Garden…): https://www.electrowerkz.co.uk/whatson, https://ra.co/clubs/937/events, https://ra.co/clubs/937/past-events
- **Adonis**: https://adonis.eventcube.io/events
- **HOWL**: https://howlworldwide.com/collections/tickets, https://ra.co/promoters/123751/past-events
- **SEXTOU**: https://ra.co/promoters/179175/past-events
- **STOGGAF / Janus / Hedonist**: https://ra.co/promoters/122015/past-events
- **Recon** (London + Berlin): https://dice.fm/promoters/recon-xevre
- **Gaymers iNC.** (social, games): https://gaymersinc.com/events/ (the site's events feed at `/wp-json/tribe/events/v1/events?start_date=YYYY-MM-DD` has exact times and prices)
- **Anjunadeep** (London, Sydney): https://anjunadeep.com/gb/events, https://ra.co/promoters/68310
- **Mighty Hoopla** (festival): https://www.mightyhoopla.com
- **Body Movements** (festival): https://bodymovements.co.uk
- **Maiden Voyage** (festival): https://ra.co/events/2507660
- **KINYXX**: https://ra.co/events/2512710

### Berlin
- **GEGEN** (KitKat and touring; only keep Berlin/London/Barcelona/etc. dates): https://ra.co/promoters/80958/past-events
- **Lab.oratory** (Berghain): https://www.lab-oratory.de (all upcoming nights on one page; group by party name into series)
- **in GEAR** (gear & kink calendar): https://in-gear.de/en/ — filter "Where? → Berlin" and page through all results. Keep parties and socials; skip workshops, munches, peer-support groups, guided tours, dinners and flea markets. Skip Lab.oratory entries (already covered above). Group recurring nights per venue into series.

## When done

1. Validate: the file parses as JSON, every event has `title`, `city`, `vibes`, and either `date` or `instances`.
2. Summarise what changed (new series, new dates, removed/cancelled events) and list sources you couldn't read.
3. Run `npm run seed` only if asked.
