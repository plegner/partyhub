'use server';

import { randomBytes } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { revalidatePath } from 'next/cache';
import { getCurrentUser, getOrigin } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { canInviteTo, getVisibleEvent } from '@/lib/events';
import { friendIds, friendsOf, pairKey } from '@/lib/social';
import { dayKey } from '@/lib/time';
import type { PublicUser } from '@/lib/types';

type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };

const FRIEND_INVITE_DAYS = 30;

function token() {
  return randomBytes(18).toString('base64url');
}

// ---------- friends ----------

/** Creates a single-use, personalised link that makes whoever opens it your friend. */
export async function createFriendInvite(note: string): Promise<Result<{ url: string }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const { invites } = await getDb();
  const id = token();
  const cleanNote = String(note ?? '').trim().slice(0, 280);
  await invites.insertOne({
    _id: id,
    kind: 'friend',
    from: user._id,
    ...(cleanNote ? { note: cleanNote } : {}),
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + FRIEND_INVITE_DAYS * 24 * 3600 * 1000),
  });
  return { ok: true, data: { url: `${await getOrigin()}/invite/${id}` } };
}

export async function removeFriend(friendId: string): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const { friendships, groups } = await getDb();
  await friendships.deleteOne({ pair: pairKey(user._id, String(friendId)) });
  await groups.updateMany({ owner: user._id }, { $pull: { members: String(friendId) } });
  revalidatePath('/friends');
  return { ok: true, data: null };
}

// ---------- groups ----------

async function onlyFriends(userId: string, ids: string[]) {
  const friends = new Set(await friendIds(userId));
  return [...new Set((ids ?? []).map(String))].filter((id) => friends.has(id));
}

export async function createGroup(name: string, memberIds: string[]): Promise<Result<{ id: string }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const clean = String(name ?? '').trim().slice(0, 80);
  if (!clean) return { ok: false, error: 'Give the group a name.' };
  const { groups } = await getDb();
  const { insertedId } = await groups.insertOne({
    _id: new ObjectId(),
    owner: user._id,
    name: clean,
    members: await onlyFriends(user._id, memberIds),
    createdAt: new Date(),
  });
  revalidatePath('/friends');
  return { ok: true, data: { id: String(insertedId) } };
}

export async function updateGroup(groupId: string, name: string, memberIds: string[]): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  if (!ObjectId.isValid(groupId)) return { ok: false, error: 'Group not found.' };
  const clean = String(name ?? '').trim().slice(0, 80);
  if (!clean) return { ok: false, error: 'Give the group a name.' };
  const { groups } = await getDb();
  const res = await groups.updateOne(
    { _id: new ObjectId(groupId), owner: user._id },
    { $set: { name: clean, members: await onlyFriends(user._id, memberIds) } },
  );
  if (!res.matchedCount) return { ok: false, error: 'Group not found.' };
  revalidatePath('/friends');
  return { ok: true, data: null };
}

export async function deleteGroup(groupId: string): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  if (!ObjectId.isValid(groupId)) return { ok: false, error: 'Group not found.' };
  const { groups } = await getDb();
  await groups.deleteOne({ _id: new ObjectId(groupId), owner: user._id });
  revalidatePath('/friends');
  return { ok: true, data: null };
}

// ---------- event invites ----------

export interface InviteTargets {
  friends: Array<PublicUser & { invited: boolean }>;
  groups: Array<{ id: string; name: string; members: string[] }>;
}

/** Friends and groups to show in an event's invite panel, with who is already invited. */
export async function getInviteTargets(eventId: string): Promise<Result<InviteTargets>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const event = await getVisibleEvent(eventId, user._id);
  if (!event || !canInviteTo(event, user._id)) return { ok: false, error: 'You cannot invite people to this event.' };
  const { groups, eventInvites } = await getDb();
  const [friends, myGroups, invited] = await Promise.all([
    friendsOf(user._id),
    groups.find({ owner: user._id }).sort({ name: 1 }).toArray(),
    eventInvites.find({ eventId: event._id }).project<{ userId: string }>({ userId: 1 }).toArray(),
  ]);
  const invitedSet = new Set(invited.map((i) => i.userId));
  return {
    ok: true,
    data: {
      friends: friends.map((f) => ({ ...f, invited: invitedSet.has(f.id) || f.id === event.creator })),
      groups: myGroups.map((g) => ({ id: String(g._id), name: g.name, members: g.members })),
    },
  };
}

/** Invites friends (picked individually or via groups) to an event in one go. */
export async function inviteFriends(eventId: string, userIds: string[]): Promise<Result<{ count: number }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const event = await getVisibleEvent(eventId, user._id);
  if (!event || !canInviteTo(event, user._id)) return { ok: false, error: 'You cannot invite people to this event.' };
  const targets = await onlyFriends(user._id, userIds);
  if (!targets.length) return { ok: false, error: 'Pick at least one friend.' };
  const { eventInvites } = await getDb();
  const now = new Date();
  const res = await eventInvites.bulkWrite(
    targets.map((userId) => ({
      updateOne: {
        filter: { eventId: event._id, userId },
        update: { $setOnInsert: { eventId: event._id, userId, invitedBy: user._id, createdAt: now } },
        upsert: true,
      },
    })),
  );
  revalidatePath('/');
  return { ok: true, data: { count: res.upsertedCount } };
}

/** A shareable link that gives anyone who opens it access to the event (needed for private events). */
export async function createEventInviteLink(eventId: string, note: string): Promise<Result<{ url: string }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const event = await getVisibleEvent(eventId, user._id);
  if (!event || !canInviteTo(event, user._id)) return { ok: false, error: 'You cannot invite people to this event.' };
  const { invites } = await getDb();
  const id = token();
  const cleanNote = String(note ?? '').trim().slice(0, 280);
  await invites.insertOne({
    _id: id,
    kind: 'event',
    from: user._id,
    eventId: event._id,
    ...(cleanNote ? { note: cleanNote } : {}),
    createdAt: new Date(),
  });
  return { ok: true, data: { url: `${await getOrigin()}/invite/${id}` } };
}

// ---------- accepting invites ----------

export async function acceptInvite(inviteId: string): Promise<Result<{ redirect: string }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const { invites, friendships, eventInvites, events } = await getDb();
  const invite = await invites.findOne({ _id: String(inviteId) });
  if (!invite || (invite.expiresAt && invite.expiresAt < new Date())) {
    return { ok: false, error: 'This invite has expired or does not exist.' };
  }

  if (invite.kind === 'friend') {
    if (invite.from === user._id) return { ok: false, error: 'This is your own invite. Send it to a friend!' };
    if (invite.usedBy && invite.usedBy !== user._id) return { ok: false, error: 'This invite has already been used.' };
    const claimed = await invites.updateOne(
      { _id: invite._id, $or: [{ usedBy: { $exists: false } }, { usedBy: user._id }] },
      { $set: { usedBy: user._id } },
    );
    if (!claimed.matchedCount) return { ok: false, error: 'This invite has already been used.' };
    await friendships.updateOne(
      { pair: pairKey(invite.from, user._id) },
      { $setOnInsert: { pair: pairKey(invite.from, user._id), users: [invite.from, user._id], createdAt: new Date() } },
      { upsert: true },
    );
    revalidatePath('/friends');
    return { ok: true, data: { redirect: '/friends' } };
  }

  const event = invite.eventId ? await events.findOne({ _id: invite.eventId }) : null;
  if (!event) return { ok: false, error: 'This event no longer exists.' };
  if (event.creator !== user._id) {
    await eventInvites.updateOne(
      { eventId: event._id, userId: user._id },
      { $setOnInsert: { eventId: event._id, userId: user._id, invitedBy: invite.from, createdAt: new Date() } },
      { upsert: true },
    );
  }
  revalidatePath('/');
  const first = event.date ?? event.instances?.find((i) => i.date)?.date;
  const firstDate = first ? new Date(first) : null;
  const month = firstDate && !Number.isNaN(firstDate.getTime()) ? dayKey(firstDate).slice(0, 7) : '';
  return { ok: true, data: { redirect: `/?${month ? `m=${month}&` : ''}event=${event._id}` } };
}
