import 'server-only';
import { MongoClient, type Db } from 'mongodb';
import type {
  EventDoc,
  EventInviteDoc,
  FriendshipDoc,
  GroupDoc,
  InviteDoc,
  PasskeyDoc,
  RsvpDoc,
  UserDoc,
} from './types';

const globalForMongo = globalThis as unknown as {
  _mongoClient?: Promise<MongoClient>;
  _mongoIndexes?: Promise<void>;
};

function getClient(): Promise<MongoClient> {
  if (!globalForMongo._mongoClient) {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error('MONGODB_URI is not set. Copy .env.example to .env.local and fill it in.');
    globalForMongo._mongoClient = new MongoClient(uri).connect().catch((err) => {
      globalForMongo._mongoClient = undefined;
      throw err;
    });
  }
  return globalForMongo._mongoClient;
}

async function ensureIndexes(db: Db) {
  await Promise.all([
    db.collection('users').createIndex({ email: 1 }, { unique: true }),
    db.collection('users').createIndex({ calendarToken: 1 }, { unique: true }),
    db.collection('passkeys').createIndex({ userId: 1 }),
    db.collection('events').createIndex({ date: 1 }),
    db.collection('events').createIndex({ creator: 1 }),
    db.collection('rsvps').createIndex({ eventId: 1, userId: 1, occurrence: 1 }, { unique: true }),
    db.collection('rsvps').createIndex({ userId: 1 }),
    db.collection('eventInvites').createIndex({ eventId: 1, userId: 1 }, { unique: true }),
    db.collection('eventInvites').createIndex({ userId: 1 }),
    db.collection('friendships').createIndex({ pair: 1 }, { unique: true }),
    db.collection('friendships').createIndex({ users: 1 }),
    db.collection('groups').createIndex({ owner: 1 }),
    db.collection('invites').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);
}

export async function getDb() {
  const client = await getClient();
  const db = client.db(process.env.MONGODB_DB || 'partyhub');
  if (!globalForMongo._mongoIndexes) {
    globalForMongo._mongoIndexes = ensureIndexes(db).catch((err) => {
      globalForMongo._mongoIndexes = undefined;
      throw err;
    });
  }
  await globalForMongo._mongoIndexes;
  return {
    events: db.collection<EventDoc>('events'),
    users: db.collection<UserDoc>('users'),
    passkeys: db.collection<PasskeyDoc>('passkeys'),
    rsvps: db.collection<RsvpDoc>('rsvps'),
    friendships: db.collection<FriendshipDoc>('friendships'),
    groups: db.collection<GroupDoc>('groups'),
    invites: db.collection<InviteDoc>('invites'),
    eventInvites: db.collection<EventInviteDoc>('eventInvites'),
  };
}
