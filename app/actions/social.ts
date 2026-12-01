'use server';

import { randomBytes } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { revalidatePath } from 'next/cache';
import { getCurrentUser, getOrigin } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { canInviteTo, getVisibleEvent } from '@/lib/events';
import { friendIds, friendsOf, groupsOf, pairKey, publicUsers } from '@/lib/social';
import { dayKey } from '@/lib/time';
import type { PublicUser } from '@/lib/types';

type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };


function token() {
  return randomBytes(18).toString('base64url');
}

// ---------- friends ----------

/** Your one reusable friend link: anyone who opens it and signs in becomes your friend. Created on first use. */
export async function getFriendInviteLink(): Promise<Result<{ url: string }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const { invites } = await getDb();
  const existing = await invites.findOne({ kind: 'friend', from: user._id, expiresAt: { $exists: false } });
  const id = existing?._id ?? (await newFriendInvite(user._id));
  return { ok: true, data: { url: `${await getOrigin()}/invite/${id}` } };
}

/** Replaces your friend link with a new one; the old link stops working. */
export async function resetFriendInviteLink(): Promise<Result<{ url: string }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const { invites } = await getDb();
  await invites.deleteMany({ kind: 'friend', from: user._id });
  const id = await newFriendInvite(user._id);
  return { ok: true, data: { url: `${await getOrigin()}/invite/${id}` } };
}

async function newFriendInvite(userId: string) {
  const { invites } = await getDb();
  const id = token();
  await invites.insertOne({ _id: id, kind: 'friend', from: userId, createdAt: new Date() });
  return id;
}

export async function removeFriend(friendId: string): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const { friendships, groups } = await getDb();
  await friendships.deleteOne({ pair: pairKey(user._id, String(friendId)) });
  await groups.updateMany({ owner: user._id }, { $pull: { members: String(friendId) } });
  revalidatePath('/');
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
  revalidatePath('/');
  return { ok: true, data: { id: String(insertedId) } };
}

export async function updateGroup(groupId: string, name: string, memberIds: string[]): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  if (!ObjectId.isValid(groupId)) return { ok: false, error: 'Group not found.' };
  const clean = String(name ?? '').trim().slice(0, 80);
  if (!clean) return { ok: false, error: 'Give the group a name.' };
  const { groups } = await getDb();
  const group = await groups.findOne({ _id: new ObjectId(groupId), owner: user._id });
  if (!group) return { ok: false, error: 'Only the group\'s admin can change it.' };
  // New members must be your friends; people already in the group can stay even if they aren't.
  const picked = new Set((memberIds ?? []).map(String));
  const kept = group.members.filter((m) => picked.has(m));
  const members = [...new Set([...kept, ...(await onlyFriends(user._id, [...picked]))])];
  await groups.updateOne({ _id: group._id }, { $set: { name: clean, members } });
  revalidatePath('/');
  return { ok: true, data: null };
}

export async function deleteGroup(groupId: string): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  if (!ObjectId.isValid(groupId)) return { ok: false, error: 'Group not found.' };
  const { groups } = await getDb();
  await groups.deleteOne({ _id: new ObjectId(groupId), owner: user._id });
  revalidatePath('/');
  return { ok: true, data: null };
}

/** Takes you out of a group someone else made. */
export async function leaveGroup(groupId: string): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  if (!ObjectId.isValid(groupId)) return { ok: false, error: 'Group not found.' };
  const { groups } = await getDb();
  await groups.updateOne({ _id: new ObjectId(groupId) }, { $pull: { members: user._id } });
  revalidatePath('/');
  return { ok: true, data: null };
}

// ---------- event invites ----------

export interface InviteTargets {
  /** Friends you could invite, leaving out those already going to this date. */
  friends: Array<PublicUser & { invited: boolean; canUninvite: boolean }>;
  groups: Array<{ id: string; name: string; members: string[] }>;
}

/** Friends and groups to show in an event's invite popover, with who is already invited. */
export async function getInviteTargets(eventId: string, occurrence: string): Promise<Result<InviteTargets>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const event = await getVisibleEvent(eventId, user._id);
  if (!event || !canInviteTo(event, user._id)) return { ok: false, error: 'You cannot invite people to this event.' };
  const { eventInvites, rsvps } = await getDb();
  const [friends, myGroups, invited, going] = await Promise.all([
    friendsOf(user._id),
    groupsOf(user._id),
    eventInvites.find({ eventId: event._id }).project<{ userId: string; invitedBy: string }>({ userId: 1, invitedBy: 1 }).toArray(),
    rsvps.find({ eventId: event._id, occurrence: String(occurrence ?? ''), status: 'going' }).project<{ userId: string }>({ userId: 1 }).toArray(),
  ]);
  const inviter = new Map(invited.map((i) => [i.userId, i.invitedBy]));
  const goingSet = new Set(going.map((r) => r.userId));
  const isOwner = event.creator === user._id;
  return {
    ok: true,
    data: {
      friends: friends
        .filter((f) => !goingSet.has(f.id))
        .map((f) => ({
          ...f,
          invited: inviter.has(f.id) || f.id === event.creator,
          canUninvite: inviter.has(f.id) && (isOwner || inviter.get(f.id) === user._id),
        })),
      groups: myGroups.map((g) => ({
        id: g.id,
        name: g.name,
        members: [g.owner, ...g.members].map((m) => m.id).filter((id) => id !== user._id),
      })),
    },
  };
}

export interface EventFriend extends PublicUser {
  status: 'going' | 'maybe' | 'invited' | 'declined';
}

/**
 * Your friends' standing for one occurrence of an event: going (or maybe), invited without answering yet, or declined.
 * Going first, then maybe, invited and declined, each alphabetical.
 */
export async function getEventFriends(eventId: string, occurrence: string): Promise<Result<EventFriend[]>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const event = await getVisibleEvent(eventId, user._id);
  if (!event) return { ok: false, error: 'Event not found.' };
  const ids = await friendIds(user._id);
  if (!ids.length) return { ok: true, data: [] };
  const { rsvps, eventInvites } = await getDb();
  const [responses, invites] = await Promise.all([
    rsvps.find({ eventId: event._id, occurrence: String(occurrence ?? ''), userId: { $in: ids } }).toArray(),
    eventInvites.find({ eventId: event._id, userId: { $in: ids } }).project<{ userId: string }>({ userId: 1 }).toArray(),
  ]);
  const statusOf = new Map<string, EventFriend['status']>();
  for (const i of invites) statusOf.set(i.userId, 'invited');
  for (const r of responses) statusOf.set(r.userId, r.status === 'not_going' ? 'declined' : r.status);
  const order = { going: 0, maybe: 1, invited: 2, declined: 3 };
  const people = await publicUsers([...statusOf.keys()]);
  return {
    ok: true,
    data: people
      .map((p) => ({ ...p, status: statusOf.get(p.id)! }))
      .sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name)),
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

/** Takes back invites you sent (the event's owner can take back anyone's). */
export async function uninviteFriends(eventId: string, userIds: string[]): Promise<Result<null>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const event = await getVisibleEvent(eventId, user._id);
  if (!event || !canInviteTo(event, user._id)) return { ok: false, error: 'You cannot change invites for this event.' };
  const ids = [...new Set((userIds ?? []).map(String))];
  const { eventInvites } = await getDb();
  await eventInvites.deleteMany({
    eventId: event._id,
    userId: { $in: ids },
    ...(event.creator === user._id ? {} : { invitedBy: user._id }),
  });
  revalidatePath('/');
  return { ok: true, data: null };
}

/** Your shareable link for an event: anyone who opens it gets access (needed for private events). One per person and event. */
export async function createEventInviteLink(eventId: string): Promise<Result<{ url: string }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const event = await getVisibleEvent(eventId, user._id);
  if (!event || !canInviteTo(event, user._id)) return { ok: false, error: 'You cannot invite people to this event.' };
  const { invites } = await getDb();
  // Reuse your existing link for this event, so opening the invite popover doesn't pile up new ones.
  const existing = await invites.findOne({ kind: 'event', from: user._id, eventId: event._id });
  if (existing) return { ok: true, data: { url: `${await getOrigin()}/invite/${existing._id}` } };
  const id = token();
  await invites.insertOne({
    _id: id,
    kind: 'event',
    from: user._id,
    eventId: event._id,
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
    await friendships.updateOne(
      { pair: pairKey(invite.from, user._id) },
      { $setOnInsert: { pair: pairKey(invite.from, user._id), users: [invite.from, user._id], createdAt: new Date() } },
      { upsert: true },
    );
    revalidatePath('/');
    return { ok: true, data: { redirect: '/?panel=friends' } };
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
