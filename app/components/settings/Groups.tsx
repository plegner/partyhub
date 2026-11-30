'use client';

import { useState, useTransition } from 'react';
import { createGroup, deleteGroup, updateGroup } from '@/app/actions/social';
import type { PublicUser } from '@/lib/types';

interface Group {
  id: string;
  name: string;
  members: string[];
}

function GroupEditor({
  friends,
  group,
  onDone,
}: {
  friends: PublicUser[];
  group?: Group;
  onDone: (changed: boolean) => void;
}) {
  const [name, setName] = useState(group?.name ?? '');
  const [members, setMembers] = useState<Set<string>>(new Set(group?.members ?? []));
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="group-editor stack"
      onSubmit={(e) => {
        e.preventDefault();
        setError('');
        startTransition(async () => {
          const res = group ? await updateGroup(group.id, name, [...members]) : await createGroup(name, [...members]);
          if (!res.ok) return setError(res.error);
          onDone(true);
        });
      }}
    >
      <label>
        Group name
        <input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Techno crew" />
      </label>
      {friends.length ? (
        <ul className="friend-picker">
          {friends.map((f) => (
            <li key={f.id}>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={members.has(f.id)}
                  onChange={(e) => {
                    const next = new Set(members);
                    if (e.target.checked) next.add(f.id);
                    else next.delete(f.id);
                    setMembers(next);
                  }}
                />
                {f.name}
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">Add some friends first, then put them into groups.</p>
      )}
      {error && <p className="error">{error}</p>}
      <div className="form-actions">
        <button type="button" className="button subtle" onClick={() => onDone(false)}>
          Cancel
        </button>
        <button type="submit" className="button primary" disabled={pending}>
          {group ? 'Save group' : 'Create group'}
        </button>
      </div>
    </form>
  );
}

export default function Groups({
  friends,
  groups,
  onChange,
}: {
  friends: PublicUser[];
  groups: Group[];
  onChange: () => void;
}) {
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [pending, startTransition] = useTransition();
  const nameOf = new Map(friends.map((f) => [f.id, f.name]));

  return (
    <div className="stack">
      {groups.map((g) =>
        editing === g.id ? (
          <GroupEditor key={g.id} friends={friends} group={g} onDone={(changed) => {
            setEditing(null);
            if (changed) onChange();
          }} />
        ) : (
          <div key={g.id} className="group-card">
            <div>
              <strong>{g.name}</strong>
              <p className="small muted">
                {g.members.length ? g.members.map((m) => nameOf.get(m) ?? 'Unknown').join(', ') : 'No members yet'}
              </p>
            </div>
            <div>
              <button type="button" className="button subtle small" onClick={() => setEditing(g.id)}>
                Edit
              </button>
              <button
                type="button"
                className="button subtle small danger-text"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    await deleteGroup(g.id);
                    onChange();
                  })
                }
              >
                Delete
              </button>
            </div>
          </div>
        ),
      )}
      {editing === 'new' ? (
        <GroupEditor friends={friends} onDone={(changed) => {
            setEditing(null);
            if (changed) onChange();
          }} />
      ) : (
        <button type="button" className="button" onClick={() => setEditing('new')}>
          + New group
        </button>
      )}
    </div>
  );
}
