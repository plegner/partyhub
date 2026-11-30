// Inserts a few example events so a fresh database has something to show.
// Usage: npm run seed   (reads MONGODB_URI / MONGODB_DB from .env.local)
import { MongoClient } from 'mongodb';

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('MONGODB_URI is not set');
  process.exit(1);
}

const client = new MongoClient(uri);
await client.connect();
const events = client.db(process.env.MONGODB_DB || 'partyhub').collection('events');

const now = new Date();
const y = now.getUTCFullYear();
const m = now.getUTCMonth();
const at = (day, hour = 22, minute = 0) => new Date(Date.UTC(y, m, day, hour, minute));
const ymd = (day) => at(day, 0).toISOString().slice(0, 10);

const docs = [
  {
    title: 'Warehouse Techno Night',
    description: 'Six hours of hard techno in a Hackney warehouse.\n\nLine-up TBA\nCloakroom available',
    location: 'Hackney Wick',
    city: 'London',
    link: 'https://example.com/warehouse',
    vibes: ['techno', 'mixed'],
    date: at(6, 22),
    endDate: at(7, 6),
    ticketed: true,
    ticketPrice: 25,
    featured: true,
  },
  {
    title: 'Queer Disco Social',
    description: 'Disco classics, glitter and good people.\nFree entry before 11pm.',
    location: 'Soho',
    city: 'London',
    link: 'https://example.com/disco',
    vibes: ['gay'],
    date: at(13, 21),
    endDate: at(14, 3),
  },
  {
    title: 'Summer Sound Festival',
    description: 'Three days, four stages.',
    location: 'Victoria Park',
    city: 'London',
    link: 'https://example.com/festival',
    vibes: ['festival', 'mixed'],
    date: at(19, 0),
    endDate: at(21, 0),
    allDay: true,
    ticketed: true,
    featured: true,
  },
  {
    title: 'Monthly Techno Sunday',
    description: 'Day party, every month.',
    location: 'Bethnal Green',
    city: 'London',
    link: 'https://example.com/sunday',
    vibes: ['techno', 'gay'],
    allDay: false,
    ticketed: true,
    instances: [
      { date: at(1, 14).toISOString() },
      { date: at(15, 14).toISOString(), title: 'Monthly Techno Sunday – Special Edition' },
      { date: ymd(28), location: 'Dalston' },
    ],
  },
  {
    title: 'Sunday Techno Marathon',
    description: 'From Saturday night into Monday morning.',
    location: 'Friedrichshain',
    city: 'Berlin',
    link: 'https://example.com/berlin',
    vibes: ['techno', 'gay'],
    date: at(20, 23),
    endDate: at(22, 8),
  },
  {
    title: 'Harbour Day Party',
    description: 'Sunset boat party.',
    location: 'Circular Quay',
    city: 'Sydney',
    link: 'https://example.com/sydney',
    vibes: ['mixed'],
    date: at(10, 4),
    endDate: at(10, 10),
    ticketed: true,
    ticketPrice: 49.5,
  },
  {
    title: 'Canal Street Social',
    description: 'Manchester Pride warm-up.',
    location: 'Canal Street',
    city: 'Manchester',
    link: 'https://example.com/manchester',
    vibes: ['gay'],
    date: at(27, 20),
  },
];

const res = await events.insertMany(docs.map((d) => ({ ...d, createdAt: now })));
console.log(`Inserted ${res.insertedCount} events.`);
await client.close();
