// Loads the curated party events from scripts/seed-events.json into the database.
// Usage: npm run seed [-- path/to/events.json]   (reads MONGODB_URI / MONGODB_DB from .env.local)
//
// Events are matched on title + city, so running it again updates existing events in place
// (keeping their ids, RSVPs and invites) instead of adding duplicates.
// Dates in the JSON are ISO strings with a UTC offset; `date` and `endDate` become real Dates,
// instance dates stay strings (that is how the app stores them).
import { readFile } from 'node:fs/promises';
import { MongoClient } from 'mongodb';

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('MONGODB_URI is not set');
  process.exit(1);
}

const file = process.argv[2] ?? new URL('./seed-events.json', import.meta.url);
const input = JSON.parse(await readFile(file, 'utf8'));
if (!Array.isArray(input)) {
  console.error('The seed file must contain a JSON array of events.');
  process.exit(1);
}

// Optional fields: removed from an existing event when the JSON no longer has them.
const OPTIONAL = ['date', 'endDate', 'allDay', 'ticketed', 'ticketPrice', 'instances', 'featured', 'private'];

const toDoc = (e) => {
  const doc = { ...e };
  for (const key of ['date', 'endDate']) {
    if (doc[key] === undefined) continue;
    const d = new Date(doc[key]);
    if (Number.isNaN(d.getTime())) throw new Error(`"${e.title}": invalid ${key} ${doc[key]}`);
    doc[key] = d;
  }
  if (!doc.title || !doc.city) throw new Error(`Every event needs a title and a city: ${JSON.stringify(e).slice(0, 120)}`);
  if (!doc.date && !doc.instances?.length) throw new Error(`"${e.title}": needs a date or instances`);
  return doc;
};

const docs = input.map(toDoc);

const client = new MongoClient(uri);
await client.connect();
const events = client.db(process.env.MONGODB_DB || 'partyhub').collection('events');

const now = new Date();
let inserted = 0;
let updated = 0;
for (const doc of docs) {
  const unset = Object.fromEntries(OPTIONAL.filter((k) => doc[k] === undefined).map((k) => [k, '']));
  const res = await events.updateOne(
    { title: doc.title, city: doc.city },
    {
      $set: { ...doc, updatedAt: now },
      $setOnInsert: { createdAt: now },
      ...(Object.keys(unset).length ? { $unset: unset } : {}),
    },
    { upsert: true },
  );
  if (res.upsertedCount) inserted++;
  else if (res.modifiedCount) updated++;
}

console.log(`${docs.length} events in ${file}: ${inserted} inserted, ${updated} updated.`);
await client.close();
