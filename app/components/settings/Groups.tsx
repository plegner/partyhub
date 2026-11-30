'use client';

import { useState, useTransition } from 'react';
import { createGroup, deleteGroup, updateGroup } from '@/app/actions/social';
import type { PublicUser } from '@/lib/types';
import { button, checkboxLabel, cx, errorText, friendPicker, muted, stack } from '@/lib/ui';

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
      className={cx(stack, 'rounded-lg border border-line p-3')}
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
        <ul className={friendPicker}>
          {friends.map((f) => (
            <li key={f.id}>
              <label className={checkboxLabel}>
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
        <p className={cx(muted, 'text-sm')}>Add some friends first, then put them into groups.</p>
      )}
      {error && <p className={errorText}>{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className={button('subtle')} onClick={() => onDone(false)}>
          Cancel
        </button>
        <button type="submit" className={button('primary')} disabled={pending}>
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
    <div className={stack}>
      {groups.map((g) =>
        editing === g.id ? (
          <GroupEditor key={g.id} friends={friends} group={g} onDone={(changed) => {
            setEditing(null);
            if (changed) onChange();
          }} />
        ) : (
          <div key={g.id} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 px-3 py-2.5">
            <div>
              <strong>{g.name}</strong>
              <p className={cx(muted, 'text-sm')}>
                {g.members.length ? g.members.map((m) => nameOf.get(m) ?? 'Unknown').join(', ') : 'No members yet'}
              </p>
            </div>
            <div>
              <button type="button" className={button('subtle', 'sm')} onClick={() => setEditing(g.id)}>
                Edit
              </button>
              <button
                type="button"
                className={cx(button('subtle', 'sm'), 'text-danger')}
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
        <button type="button" className={button()} onClick={() => setEditing('new')}>
          + New group
        </button>
      )}
    </div>
  );
}
