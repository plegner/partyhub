import 'server-only';
import { getDb } from './db';
import type { PublicUser } from './types';

export function pairKey(a: string, b: string) {
  return [a, b].sort().join('|');
}

export async function friendIds(userId: string): Promise<string[]> {
  const { friendships } = await getDb();
  const rows = await friendships.find({ users: userId }).toArray();
  return rows.map((f) => (f.users[0] === userId ? f.users[1] : f.users[0]));
}

export async function areFriends(a: string, b: string) {
  const { friendships } = await getDb();
  return (await friendships.countDocuments({ pair: pairKey(a, b) }, { limit: 1 })) > 0;
}

export async function publicUsers(ids: string[]): Promise<PublicUser[]> {
  if (!ids.length) return [];
  const { users } = await getDb();
  const rows = await users.find({ _id: { $in: ids } }).project<{ _id: string; name: string; email: string }>({ name: 1, email: 1 }).toArray();
  return rows.map((u) => ({ id: u._id, name: u.name, email: u.email })).sort((a, b) => a.name.localeCompare(b.name));
}

export async function friendsOf(userId: string) {
  return publicUsers(await friendIds(userId));
}
