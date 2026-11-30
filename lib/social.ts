import 'server-only';
import { getDb } from './db';
import type { GroupDoc, PublicUser } from './types';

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
  const rows = await users.find({ _id: { $in: ids } }).project<{ _id: string; name: string }>({ name: 1 }).toArray();
  return rows.map((u) => ({ id: u._id, name: u.name })).sort((a, b) => a.name.localeCompare(b.name));
}

export async function friendsOf(userId: string) {
  return publicUsers(await friendIds(userId));
}

export interface GroupView {
  id: string;
  name: string;
  isOwner: boolean;
  owner: PublicUser;
  members: PublicUser[]; // not including the owner
}

/** Every group the user created or was added to, with names resolved. Own groups first. */
export async function groupsOf(userId: string): Promise<GroupView[]> {
  const { groups } = await getDb();
  const rows: GroupDoc[] = await groups.find({ $or: [{ owner: userId }, { members: userId }] }).toArray();
  const people = await publicUsers([...new Set(rows.flatMap((g) => [g.owner, ...g.members]))]);
  const byId = new Map(people.map((p) => [p.id, p]));
  const person = (id: string) => byId.get(id) ?? { id, name: 'Unknown' };
  return rows
    .map((g) => ({
      id: String(g._id),
      name: g.name,
      isOwner: g.owner === userId,
      owner: person(g.owner),
      members: g.members.map(person).sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => Number(b.isOwner) - Number(a.isOwner) || a.name.localeCompare(b.name));
}
