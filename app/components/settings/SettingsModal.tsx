'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, useTransition } from 'react';
import { startRegistration } from '@simplewebauthn/browser';
import { deletePasskey, getSettings, resetCalendarToken, updateName, type SettingsData } from '@/app/actions/account';
import { beginAddPasskey, finishRegistration, signOut } from '@/app/actions/auth';
import CopyField from '../CopyField';
import Modal from '../Modal';
import FriendInvite from './FriendInvite';
import FriendList from './FriendList';
import Groups from './Groups';

export type SettingsTab = 'friends' | 'account';

export default function SettingsModal({ tab: initialTab, onClose }: { tab: SettingsTab; onClose: () => void }) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [data, setData] = useState<SettingsData | null>(null);
  const [error, setError] = useState('');

  const reload = useCallback(() => {
    getSettings().then((res) => (res.ok ? setData(res.data) : setError(res.error)));
  }, []);
  useEffect(reload, [reload]);

  return (
    <Modal
      wide
      onClose={onClose}
      title={
        <span className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'friends'} className={tab === 'friends' ? 'active' : ''} onClick={() => setTab('friends')}>
            Friends &amp; groups
          </button>
          <button type="button" role="tab" aria-selected={tab === 'account'} className={tab === 'account' ? 'active' : ''} onClick={() => setTab('account')}>
            Account
          </button>
        </span>
      }
    >
      {error && <p className="error">{error}</p>}
      {!data && !error && <p className="muted">Loading…</p>}
      {data && tab === 'friends' && <FriendsTab data={data} reload={reload} />}
      {data && tab === 'account' && <AccountTab data={data} reload={reload} onClose={onClose} />}
    </Modal>
  );
}

function FriendsTab({ data, reload }: { data: SettingsData; reload: () => void }) {
  return (
    <div className="settings">
      <section className="panel">
        <h3>Invite a friend</h3>
        <p className="muted small">
          Create a personal invite link and send it to one friend. When they open it and sign in, you become friends. Each
          link works once and expires after 30 days.
        </p>
        <FriendInvite />
      </section>
      <section className="panel">
        <h3>Your friends ({data.friends.length})</h3>
        <FriendList friends={data.friends} onChange={reload} />
      </section>
      <section className="panel">
        <h3>Groups</h3>
        <p className="muted small">Put friends into groups so you can invite them all to an event in one go.</p>
        <Groups friends={data.friends} groups={data.groups} onChange={reload} />
      </section>
    </div>
  );
}

function AccountTab({ data, reload, onClose }: { data: SettingsData; reload: () => void; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(data.name);
  const [msg, setMsg] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [pending, startTransition] = useTransition();

  const run = (fn: () => Promise<{ ok: boolean; error?: string } | void>, after?: () => void) =>
    startTransition(async () => {
      setMsg('');
      try {
        const res = await fn();
        if (res && !res.ok) return setMsg(res.error ?? 'Something went wrong.');
        after?.();
      } catch (err) {
        setMsg(err instanceof Error ? err.message : 'Something went wrong.');
      }
    });

  return (
    <div className="settings">
      <section className="panel">
        <h3>Your name</h3>
        <p className="muted small">This is the name your friends see.</p>
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => updateName(name), () => {
              reload();
              router.refresh();
            });
          }}
        >
          <input aria-label="Your name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="button" disabled={pending || name === data.name}>
            Save
          </button>
        </form>
      </section>

      <section className="panel">
        <h3>Subscribe in Google Calendar</h3>
        <p className="muted small">
          Everything you&apos;re going to (or might go to) shows up in your own calendar and stays in sync. Google refreshes
          subscribed calendars every few hours.
        </p>
        <p className="button-row">
          <a className="button primary" href={data.googleUrl} target="_blank" rel="noopener noreferrer">
            Add to Google Calendar ↗
          </a>
          <a className="button" href={data.webcalUrl}>
            Apple Calendar / Outlook
          </a>
        </p>
        <p className="muted small">Or paste this private address into any calendar app. Keep it secret.</p>
        <CopyField value={data.feedUrl} label="Calendar feed address" />
        {confirmReset ? (
          <p className="small">
            Existing subscriptions will stop updating.{' '}
            <button type="button" className="button danger small" disabled={pending} onClick={() => run(resetCalendarToken, () => { setConfirmReset(false); reload(); })}>
              Reset
            </button>{' '}
            <button type="button" className="button subtle small" onClick={() => setConfirmReset(false)}>
              Cancel
            </button>
          </p>
        ) : (
          <button type="button" className="button subtle small" onClick={() => setConfirmReset(true)}>
            Reset address…
          </button>
        )}
      </section>

      <section className="panel">
        <h3>Passkeys</h3>
        <p className="muted small">
          Passkeys are the only way into your account. Add one on a second device so you can&apos;t get locked out.
        </p>
        <ul className="list">
          {data.passkeys.map((k) => (
            <li key={k.id}>
              <span>
                🔑 {k.label}
                <span className="small muted">
                  {' '}
                  · added {k.created}
                  {k.lastUsed ? ` · last used ${k.lastUsed}` : ''}
                </span>
              </span>
              {data.passkeys.length > 1 && (
                <button type="button" className="button subtle small danger-text" disabled={pending} onClick={() => run(() => deletePasskey(k.id), reload)}>
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="button"
          disabled={pending}
          onClick={() =>
            run(async () => {
              const res = await beginAddPasskey();
              if (!res.ok) return res;
              return finishRegistration(await startRegistration({ optionsJSON: res.data }));
            }, reload)
          }
        >
          + Add a passkey on another device
        </button>
      </section>

      {msg && <p className="error">{msg}</p>}
      <button
        type="button"
        className="button subtle"
        disabled={pending}
        onClick={() =>
          run(signOut, () => {
            onClose();
            router.push('/');
            router.refresh();
          })
        }
      >
        Sign out
      </button>
    </div>
  );
}
