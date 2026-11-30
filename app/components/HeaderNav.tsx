'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import SettingsModal, { type SettingsTab } from './settings/SettingsModal';
import SignInButton from './SignInButton';
import { ADD_EVENT } from './bus';
import { button } from '@/lib/ui';

const NAV = 'flex items-center gap-3 md:gap-[18px]';
const NAV_LINK = 'max-w-[14ch] cursor-pointer truncate border-0 bg-transparent p-0 text-inherit opacity-85 hover:underline hover:opacity-100';

export default function HeaderNav({ userName }: { userName: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [panel, setPanel] = useState<SettingsTab | null>(null);

  // Links such as "/?panel=friends" (after accepting a friend invite) open the modal directly.
  const requested = params.get('panel');
  useEffect(() => {
    if (userName && (requested === 'friends' || requested === 'account')) {
      setPanel(requested);
      const next = new URLSearchParams(params);
      next.delete('panel');
      router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
    }
  }, [requested, userName, params, pathname, router]);

  if (!userName) {
    return (
      <nav className={NAV}>
        <SignInButton />
      </nav>
    );
  }

  return (
    <nav className={NAV}>
      <button type="button" className={NAV_LINK} onClick={() => setPanel('friends')}>
        Friends
      </button>
      <button type="button" className={NAV_LINK} onClick={() => setPanel('account')}>
        {userName}
      </button>
      <button
        type="button"
        className={button('primary', 'sm')}
        onClick={() => {
          if (pathname === '/') window.dispatchEvent(new Event(ADD_EVENT));
          else router.push('/?new=1');
        }}
      >
        + Add event
      </button>
      {panel && <SettingsModal tab={panel} onClose={() => setPanel(null)} />}
    </nav>
  );
}
