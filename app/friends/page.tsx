import { requireUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { friendsOf } from '@/lib/social';
import FriendInvite from './FriendInvite';
import FriendList from './FriendList';
import Groups from './Groups';

export const metadata = { title: 'Friends · PartyHub' };

export default async function FriendsPage() {
  const user = await requireUser('/friends');
  const { groups } = await getDb();
  const [friends, myGroups] = await Promise.all([
    friendsOf(user._id),
    groups.find({ owner: user._id }).sort({ name: 1 }).toArray(),
  ]);

  return (
    <main className="narrow">
      <h1>Friends</h1>
      <section className="panel">
        <h2>Invite a friend</h2>
        <p className="muted">
          Create a personal invite link and send it to one friend. When they open it and sign in, you become friends. Each
          link works once and expires after 30 days.
        </p>
        <FriendInvite />
      </section>

      <section className="panel">
        <h2>Your friends ({friends.length})</h2>
        <FriendList friends={friends} />
      </section>

      <section className="panel">
        <h2>Groups</h2>
        <p className="muted">Put friends into groups so you can invite them all to an event in one go.</p>
        <Groups friends={friends} groups={myGroups.map((g) => ({ id: String(g._id), name: g.name, members: g.members }))} />
      </section>
    </main>
  );
}
