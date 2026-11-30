'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, useTransition } from 'react';
import { startRegistration } from '@simplewebauthn/browser';
import { deletePasskey, getSettings, resetCalendarToken, updateName, type SettingsData } from '@/app/actions/account';
import { beginAddPasskey, finishRegistration, signOut } from '@/app/actions/auth';
import CopyField from '../CopyField';
import { Button, Link, Modal, Tab, TabList, TabPanel, Tabs, TextField } from '../ui';
import FriendInvite from './FriendInvite';
import FriendList from './FriendList';
import Groups from './Groups';
import { cx, errorText, inlineForm, list, muted, panel } from '@/lib/ui';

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
    <Modal wide onClose={onClose} label="Settings">
      <Tabs selectedKey={tab} onSelectionChange={(k) => setTab(k as SettingsTab)}>
        <TabList aria-label="Settings" className="mb-3 flex-wrap pr-10">
          <Tab id="account">Settings</Tab>
          <Tab id="friends">Friends &amp; Groups</Tab>
        </TabList>
        {error && <p className={errorText}>{error}</p>}
        {!data && !error && <p className={muted}>Loading…</p>}
        <TabPanel id="friends">{data && <FriendsTab data={data} reload={reload} />}</TabPanel>
        <TabPanel id="account">{data && <AccountTab data={data} reload={reload} onClose={onClose} />}</TabPanel>
      </Tabs>
    </Modal>
  );
}

function FriendsTab({ data, reload }: { data: SettingsData; reload: () => void }) {
  return (
    <div className="[&_section]:mt-6">
      <section>
        <h2 className={'text-accent'}>Invite a friend</h2>
        <FriendInvite />
      </section>
      <section>
        <h2 className={'text-accent'}>Friends ({data.friends.length})</h2>
        <FriendList friends={data.friends} onChange={reload} />
      </section>
      <section>
        <h2 className={'text-accent'}>Groups ({data.friends.length})</h2>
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
    <div className="[&_section]:mt-6">
      <section>
        <h2 className={'text-accent'}>Your name</h2>
        <form
          className={inlineForm}
          onSubmit={(e) => {
            e.preventDefault();
            run(() => updateName(name), () => {
              reload();
              router.refresh();
            });
          }}
        >
          <TextField aria-label="Your name" className="flex-1" isRequired maxLength={60} value={name} onChange={setName} />
          <Button type="submit" isDisabled={pending || name === data.name}>
            Save
          </Button>
        </form>
      </section>
      <section>
        <h2 className={'text-accent'}>Subscribe in External Calendar</h2>
        <p className="my-2.5 flex flex-wrap gap-2">
          <Link variant="default" href={data.googleUrl} target="_blank" rel="noopener noreferrer">
            Google Calendar
          </Link>
          <Link variant="default" href={data.webcalUrl}>
            Apple Calendar / Outlook
          </Link>
        </p>
        <p className={cx(muted, 'text-sm')}>Or paste this private address into any calendar app. Keep it secret.</p>
        <CopyField value={data.feedUrl} label="Calendar feed address" />
        {confirmReset ? (
          <p className="text-sm">
            Existing subscriptions will stop updating.{' '}
            <Button variant="danger" size="sm" isDisabled={pending} onPress={() => run(resetCalendarToken, () => { setConfirmReset(false); reload(); })}>
              Reset
            </Button>{' '}
            <Button variant="subtle" size="sm" onPress={() => setConfirmReset(false)}>
              Cancel
            </Button>
          </p>
        ) : (
          <Button variant="subtle" size="sm" onPress={() => setConfirmReset(true)}>
            Reset address…
          </Button>
        )}
        <p className={cx(muted, 'text-sm')}>
          All your events appear in your own calendar and stays in sync. Google refreshes
          subscribed calendars every few hours.
        </p>
      </section>

      <section>
        <h2 className={'text-accent'}>Passkeys</h2>
        <p className={cx(muted, 'text-sm')}>
          Passkeys are the only way into your account. Add one on a second device so you can&apos;t get locked out.
        </p>
        <ul className={list}>
          {data.passkeys.map((k) => (
            <li key={k.id}>
              <span>
                🔑 {k.label}
                <span className={cx(muted, 'text-sm')}>
                  {' '}
                  · added {k.created}
                  {k.lastUsed ? ` · last used ${k.lastUsed}` : ''}
                </span>
              </span>
              {data.passkeys.length > 1 && (
                <Button variant="subtle" size="sm" className="text-danger" isDisabled={pending} onPress={() => run(() => deletePasskey(k.id), reload)}>
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
        <Button
          isDisabled={pending}
          onPress={() =>
            run(async () => {
              const res = await beginAddPasskey();
              if (!res.ok) return res;
              return finishRegistration(await startRegistration({ optionsJSON: res.data }));
            }, reload)
          }
        >
          + Add a passkey on another device
        </Button>
      </section>
      {msg && <p className={errorText}>{msg}</p>}
      <section>
        <Button
          variant="primary"
          isDisabled={pending}
          onPress={() =>
            run(signOut, () => {
              onClose();
              router.push('/');
              router.refresh();
            })
          }
        >
          Sign out
        </Button>
      </section>
    </div>
  );
}
