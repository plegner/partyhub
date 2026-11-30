'use client';

import { useState, useTransition } from 'react';
import { createGroup, deleteGroup, updateGroup } from '@/app/actions/social';
import type { PublicUser } from '@/lib/types';
import { Button, Checkbox, CheckboxGroup, TextField } from '@/app/components/ui';
import { cx, errorText, friendPicker, muted, stack } from '@/lib/ui';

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
  const [members, setMembers] = useState<string[]>(group?.members ?? []);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  return (
    <form
      className={cx(stack, 'rounded-lg border border-line p-3')}
      onSubmit={(e) => {
        e.preventDefault();
        setError('');
        startTransition(async () => {
          const res = group ? await updateGroup(group.id, name, members) : await createGroup(name, members);
          if (!res.ok) return setError(res.error);
          onDone(true);
        });
      }}
    >
      <TextField label="Group name" isRequired maxLength={80} value={name} onChange={setName} placeholder="e.g. Techno crew" />
      {friends.length ? (
        <CheckboxGroup label="Members" value={members} onChange={setMembers}>
          <div className={friendPicker}>
            {friends.map((f) => (
              <Checkbox key={f.id} value={f.id}>
                {f.name}
              </Checkbox>
            ))}
          </div>
        </CheckboxGroup>
      ) : (
        <p className={cx(muted, 'text-sm')}>Add some friends first, then put them into groups.</p>
      )}
      {error && <p className={errorText}>{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="subtle" onPress={() => onDone(false)}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" isDisabled={pending}>
          {group ? 'Save group' : 'Create group'}
        </Button>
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
            <div className="flex shrink-0 gap-1">
              <Button variant="subtle" size="sm" onPress={() => setEditing(g.id)}>
                Edit
              </Button>
              <Button
                variant="subtle"
                size="sm"
                className="text-danger"
                isDisabled={pending}
                onPress={() =>
                  startTransition(async () => {
                    await deleteGroup(g.id);
                    onChange();
                  })
                }
              >
                Delete
              </Button>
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
        <Button className="self-start" onPress={() => setEditing('new')}>
          + New group
        </Button>
      )}
    </div>
  );
}
