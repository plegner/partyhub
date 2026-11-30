'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { addMonths, currentMonth, formatMonth, formatTime, occurrenceDays } from '@/lib/time';
import { CITY_NAMES, VIBES, type City, type Occurrence, type Vibe } from '@/lib/types';
import Dropdown, { MultiSelect } from './Dropdown';
import EventDetails from './EventDetails';
import EventForm, { type EventFormState } from './EventForm';
import { ADD_EVENT } from './bus';
import SignInButton from './SignInButton';
import { VIBE_COLOR, button, cx, linkButton, muted } from '@/lib/ui';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const PREFS_KEY = 'partyhub.calendar.prefs.v2';

/** Which events the calendar shows: each option includes the ones before it. */
type View = 'going' | 'declined' | 'all';
const VIEWS: Array<{ value: View; label: string; hint: string }> = [
  { value: 'going', label: "Events I'm going to", hint: 'Going and maybe' },
  { value: 'declined', label: 'Also declined events', hint: "Plus invitations and your own events you're not going to" },
  { value: 'all', label: 'All public events', hint: 'Everything you can see' },
];

interface Prefs {
  view: View;
  cities: City[];
}

const BADGE = 'ml-1.5 inline-block rounded-full bg-accent px-[7px] text-xs font-bold text-ink';
const ICON = 'hidden text-[0.8rem] md:inline';

function chipClass(o: Occurrence, signedIn: boolean) {
  const status = signedIn ? (o.status ?? 'none') : 'public';
  return cx(
    'flex w-full cursor-pointer items-center gap-1 overflow-hidden rounded-[5px] border border-(--chip) px-[3px] py-px text-left text-[0.68rem] text-white hover:brightness-115 md:px-[5px] md:py-0.5 md:text-[0.8rem]',
    status === 'maybe' && 'bg-[repeating-linear-gradient(135deg,var(--chip)_0_6px,color-mix(in_srgb,var(--chip)_70%,black)_6px_12px)]',
    (status === 'none' || status === 'not_going') && 'border-dashed bg-transparent text-white/65',
    (status === 'going' || status === 'public') && 'bg-(--chip)',
    o.featured && 'shadow-[0_0_0_1px_var(--color-warning)]',
  );
}

export function needsTicket(o: Occurrence) {
  return o.ticketed && (o.status === 'going' || o.status === 'maybe') && !o.ticket?.has;
}

export function TicketIcon({ o }: { o: Occurrence }) {
  if (o.ticket?.has) return <span className="text-[0.8rem]" title="You have a ticket">🎟️</span>;
  if (needsTicket(o)) return <span className="text-[0.8rem]" title="You still need a ticket">⚠️</span>;
  return null;
}

export default function CalendarApp({
  month,
  days,
  today,
  occurrences,
  signedIn,
  openEventId,
  openNew,
}: {
  month: string;
  days: string[];
  today: string;
  occurrences: Occurrence[];
  signedIn: boolean;
  openEventId?: string;
  openNew?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [vibes, setVibes] = useState<Vibe[]>([]);
  const [prefs, setPrefs] = useState<Prefs>({ view: 'going', cities: [] });
  const [selectedKey, setSelectedKey] = useState<string | null>(
    () => (openEventId && occurrences.find((o) => o.eventId === openEventId)?.key) || null,
  );
  const [form, setForm] = useState<EventFormState | null>(() =>
    openNew && signedIn ? { mode: 'create', date: today } : null,
  );

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null');
      if (saved) {
        setPrefs({
          view: VIEWS.some((v) => v.value === saved.view) ? saved.view : 'going',
          cities: Array.isArray(saved.cities) ? saved.cities.filter((c: string) => CITY_NAMES.includes(c as City)) : [],
        });
      }
    } catch {
      /* storage unavailable */
    }
  }, []);

  useEffect(() => {
    const open = () => setForm({ mode: 'create', date: today });
    window.addEventListener(ADD_EVENT, open);
    return () => window.removeEventListener(ADD_EVENT, open);
  }, [today]);

  function updatePrefs(next: Prefs) {
    setPrefs(next);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
  }

  const pendingInvites = useMemo(
    () => occurrences.filter((o) => o.invited && o.status === null && !o.isOwner).length,
    [occurrences],
  );

  const visible = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return occurrences.filter((o) => {
      if (signedIn && o.status !== 'going' && o.status !== 'maybe') {
        if (prefs.view === 'going') return false;
        if (prefs.view === 'declined' && !o.invited && !o.isOwner) return false;
      }
      if (prefs.cities.length && !(o.city && prefs.cities.includes(o.city))) return false;
      if (vibes.length && !vibes.some((v) => o.vibes.includes(v))) return false;
      if (terms.length) {
        const haystack = `${o.title} ${o.descriptionText} ${o.vibes.join(' ')}`.toLowerCase();
        if (!terms.every((t) => haystack.includes(t))) return false;
      }
      return true;
    });
  }, [occurrences, query, vibes, prefs, signedIn]);

  const byDay = useMemo(() => {
    const map = new Map<string, Occurrence[]>();
    for (const o of visible) {
      for (const d of occurrenceDays(o.start, o.end, o.allDay, o.timeZone)) {
        if (!map.has(d)) map.set(d, []);
        map.get(d)!.push(o);
      }
    }
    return map;
  }, [visible]);

  const selected = selectedKey ? occurrences.find((o) => o.key === selectedKey) : undefined;
  const isCurrent = month === currentMonth();
  const view = VIEWS.find((v) => v.value === prefs.view)!;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link className={button()} href={`/?m=${addMonths(month, -1)}`} aria-label="Previous month">
            ‹
          </Link>
          <h1 className="mx-2 mb-0 min-w-[9ch] text-center text-[1.3rem] md:text-[1.8rem]">{formatMonth(month)}</h1>
          <Link className={button()} href={`/?m=${addMonths(month, 1)}`} aria-label="Next month">
            ›
          </Link>
          {!isCurrent && (
            <Link className={button('subtle')} href="/">
              Today
            </Link>
          )}
        </div>

        <div className="flex flex-1 flex-wrap items-center justify-start gap-2 md:justify-end">
          <input
            type="search"
            className="md:w-60!"
            placeholder="Search title, description, tag…"
            aria-label="Search events"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <MultiSelect
            allLabel="All cities"
            options={CITY_NAMES}
            selected={prefs.cities}
            onChange={(cities) => updatePrefs({ ...prefs, cities })}
          />
          <MultiSelect allLabel="All vibes" options={VIBES} selected={vibes} onChange={setVibes} render={(v) => `#${v}`} />
          {signedIn && (
            <Dropdown
              active={prefs.view !== 'going'}
              label={
                <>
                  {view.label}
                  {pendingInvites > 0 && (
                    <span className={BADGE} title="Invitations you haven't answered">
                      {pendingInvites}
                    </span>
                  )}
                </>
              }
            >
              {VIEWS.map((v) => (
                <label key={v.value} className="flex cursor-pointer items-start gap-2 [&>input]:mt-1">
                  <input
                    type="radio"
                    name="calendar-view"
                    checked={prefs.view === v.value}
                    onChange={() => updatePrefs({ ...prefs, view: v.value })}
                  />
                  <span>
                    {v.label}
                    {v.value === 'declined' && pendingInvites > 0 && <span className={BADGE}>{pendingInvites}</span>}
                    <span className={cx(muted, 'block text-sm')}>{v.hint}</span>
                  </span>
                </label>
              ))}
            </Dropdown>
          )}
        </div>
      </div>

      <div className="grid grid-cols-7 border-t border-l border-line" role="grid" aria-label={formatMonth(month)}>
        {WEEKDAYS.map((d) => (
          <div key={d} className="border-r border-b border-line bg-black/15 px-1 py-1.5 text-center text-xs font-medium md:text-base" role="columnheader">
            {d}
          </div>
        ))}
        {days.map((day) => {
          const items = byDay.get(day) ?? [];
          const outside = day.slice(0, 7) !== month;
          return (
            <div
              key={day}
              role="gridcell"
              className={cx(
                'min-h-[84px] min-w-0 border-r border-b border-line p-0.5 md:min-h-[140px] md:p-1',
                outside && 'bg-black/12',
                day === today && 'bg-today',
              )}
              onDoubleClick={signedIn ? () => setForm({ mode: 'create', date: day }) : undefined}
            >
              <div
                className={cx(
                  'mb-1 inline-block px-1 text-sm',
                  outside && 'opacity-40',
                  day === today && 'min-w-[1.7em] rounded-full bg-warning text-center text-ink',
                )}
              >
                {Number(day.slice(8))}
              </div>
              <ul className="flex list-none flex-col gap-[3px]">
                {items.map((o) => (
                  <li key={o.key}>
                    <button
                      type="button"
                      className={chipClass(o, signedIn)}
                      style={{ '--chip': VIBE_COLOR[o.vibes[0] ?? 'none'] } as React.CSSProperties}
                      onClick={() => setSelectedKey(o.key)}
                      title={[o.title, o.city].filter(Boolean).join(' · ')}
                    >
                      {!o.allDay && <span className="hidden shrink-0 font-bold md:inline">{formatTime(o.start, o.timeZone)}</span>}
                      <span className={cx('flex-1 truncate', o.status === 'not_going' && signedIn && 'line-through')}>{o.title}</span>
                      <span className="flex shrink-0 gap-0.5">
                        {o.featured && <span className={ICON} title="Featured">★</span>}
                        {o.private && <span className={ICON} title="Private">🔒</span>}
                        {o.status === 'maybe' && <span className={ICON} title="Maybe">?</span>}
                        {signedIn && <TicketIcon o={o} />}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      <p className={cx(muted, 'mt-3 flex flex-wrap gap-x-[18px] gap-y-1.5 text-sm')}>
        {signedIn ? (
          <>
            <span>🎟️ got a ticket</span>
            <span>⚠️ still need a ticket</span>
            <span>? maybe</span>
            <span>★ featured</span>
            <span>🔒 private</span>
            <span>Times are local to each event&apos;s city. Double-click a day to add an event.</span>
          </>
        ) : (
          <>
            <span>★ featured</span>
            <span>Times are local to each event&apos;s city.</span>
            <span>
              <SignInButton className={linkButton} label="Sign in" /> to RSVP and see events your friends invite you to.
            </span>
          </>
        )}
      </p>

      {selected && (
        <EventDetails
          occurrence={selected}
          signedIn={signedIn}
          onClose={() => setSelectedKey(null)}
          onEdit={() => {
            setSelectedKey(null);
            setForm({ mode: 'edit', occurrence: selected });
          }}
        />
      )}
      {form && <EventForm state={form} onClose={() => setForm(null)} />}
    </div>
  );
}
