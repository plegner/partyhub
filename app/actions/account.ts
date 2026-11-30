'use server';

import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';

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
  revalidatePath('/account');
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
  revalidatePath('/account');
  return { ok: true, data: null };
}
