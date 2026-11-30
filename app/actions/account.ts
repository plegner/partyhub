'use server';

import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { getCurrentUser, getOrigin } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { friendsOf } from '@/lib/social';
import type { PublicUser } from '@/lib/types';

type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };

export async function updateName(name: string): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const clean = String(name ?? '').trim().slice(0, 60);
  if (!clean) return { ok: false, error: 'Your name cannot be empty.' };
  const { users } = await getDb();
  await users.updateOne({ _id: user._id }, { $set: { name: clean } });
  revalidatePath('/', 'layout');
  return { ok: true, data: null };
}

/** Replaces the secret calendar feed token, so old subscription links stop working. */
export async function resetCalendarToken(): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const { users } = await getDb();
  await users.updateOne({ _id: user._id }, { $set: { calendarToken: randomBytes(24).toString('base64url') } });
  revalidatePath('/');
  return { ok: true, data: null };
}

export async function deletePasskey(id: string): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const { passkeys } = await getDb();
  if ((await passkeys.countDocuments({ userId: user._id })) <= 1) {
    return { ok: false, error: 'You need at least one passkey to sign in.' };
  }
  await passkeys.deleteOne({ _id: String(id), userId: user._id });
  revalidatePath('/');
  return { ok: true, data: null };
}

export interface SettingsData {
  name: string;
  friends: PublicUser[];
  groups: Array<{ id: string; name: string; members: string[] }>;
  passkeys: Array<{ id: string; label: string; created: string; lastUsed?: string }>;
  feedUrl: string;
  webcalUrl: string;
  googleUrl: string;
}

/** Everything the friends / groups / account modal shows. */
export async function getSettings(): Promise<Result<SettingsData>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const { groups, passkeys } = await getDb();
  const [friends, myGroups, keys, origin] = await Promise.all([
    friendsOf(user._id),
    groups.find({ owner: user._id }).sort({ name: 1 }).toArray(),
    passkeys.find({ userId: user._id }).sort({ createdAt: 1 }).toArray(),
    getOrigin(),
  ]);
  const feedUrl = `${origin}/api/calendar/${user.calendarToken}`;
  const webcalUrl = feedUrl.replace(/^https?:\/\//, 'webcal://');
  return {
    ok: true,
    data: {
      name: user.name,
      friends,
      groups: myGroups.map((g) => ({ id: String(g._id), name: g.name, members: g.members })),
      passkeys: keys.map((k) => ({
        id: k._id,
        label: `${k.backedUp ? 'Synced passkey' : 'Device passkey'}${k.transports?.length ? ` (${k.transports.join(', ')})` : ''}`,
        created: k.createdAt.toISOString().slice(0, 10),
        lastUsed: k.lastUsedAt?.toISOString().slice(0, 10),
      })),
      feedUrl,
      webcalUrl,
      googleUrl: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl)}`,
    },
  };
}
