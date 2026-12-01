'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { MIN_MONTH, addMonths, currentMonth, formatMonth, formatTime, occurrenceDays } from '@/lib/time';
import { CITY_NAMES, VIBES, type City, type Occurrence, type Vibe } from '@/lib/types';
import EventDetails from './EventDetails';
import EventForm, { type EventFormState } from './EventForm';
import { ADD_EVENT } from './bus';
import { Button as AriaButton } from 'react-aria-components';
import SignInButton from './SignInButton';
import { Button, FilterSelect, Link } from './ui';
import { VIBE_COLOR, cx, linkButton, muted } from '@/lib/ui';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const PREFS_KEY = 'partyhub.calendar.prefs.v2';

/** Which events the calendar shows: each option includes the ones before it. */
type View = 'going' | 'declined' | 'all';
const VIEWS: Array<{ value: View; label: string }> = [
  { value: 'going', label: 'My events' },
  { value: 'declined', label: 'Declined events' },
  { value: 'all', label: 'All events' },
];

interface Prefs {
  view: View;
  cities: City[];
}

const BADGE = 'ml-1.5 inline-block rounded-full bg-accent px-1.5 text-xs font-bold text-ink';
const ICON = 'hidden text-xs md:inline';

function chipClass(o: Occurrence, signedIn: boolean) {
  const status = signedIn ? (o.status ?? 'none') : 'public';
  return cx(
    'flex w-full cursor-pointer items-center gap-1 overflow-hidden rounded-sm border border-(--chip) px-1 py-px text-left text-xs text-white data-hovered:brightness-115 outline-none data-focus-visible:outline-2 data-focus-visible:outline-white md:px-1.5 md:py-0.5',
    status === 'maybe' && 'bg-[repeating-linear-gradient(135deg,var(--chip)_0_6px,color-mix(in_srgb,var(--chip)_70%,black)_6px_12px)]',
    (status === 'none' || status === 'not_going') && 'border-dashed bg-transparent text-white/65',
    (status === 'going' || status === 'public') && 'bg-(--chip)',
    o.featured && 'ring-1 ring-warning',
  );
}

function ClearButton({ onPress }: { onPress: () => void }) {
  return (
    <div className="mt-1 border-t border-line px-1 pt-1">
      <Button variant="subtle" size="sm" onPress={onPress}>
        Clear
      </Button>
    </div>
  );
}

function multiLabel<T extends string>(selected: T[], all: string, render: (o: T) => string) {
  return selected.length === 0 ? all : selected.length === 1 ? render(selected[0]) : `${selected.length} selected`;
}

export function needsTicket(o: Occurrence) {
  return o.ticketed && (o.status === 'going' || o.status === 'maybe') && !o.ticket?.has;
}

export function TicketIcon({ o }: { o: Occurrence }) {
  if (o.ticket?.has) return <span className="text-xs" title="You have a ticket">🎟️</span>;
  if (needsTicket(o)) return <span className="text-xs" title="You still need a ticket">⚠️</span>;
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
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [vibes, setVibes] = useState<Vibe[]>([]);
  const [prefs, setPrefs] = useState<Prefs>({ view: 'going', cities: ['London'] });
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
        const haystack = `${o.title} ${o.description} ${o.vibes.join(' ')}`.toLowerCase();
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
          {month > MIN_MONTH ? (
            <Link variant="default" href={`/?m=${addMonths(month, -1)}`} aria-label="Previous month">
              ‹
            </Link>
          ) : (
            <Button isDisabled aria-label="Previous month">
              ‹
            </Button>
          )}
          <h1 className="mx-2 mb-0 min-w-24 text-center text-xl md:min-w-36 md:text-3xl">{formatMonth(month)}</h1>
          <Link variant="default" href={`/?m=${addMonths(month, 1)}`} aria-label="Next month">
            ›
          </Link>
          {!isCurrent && (
            <Link variant="subtle" href="/">
              Today
            </Link>
          )}
        </div>

        <div className="flex flex-1 flex-wrap items-center justify-start gap-2 md:justify-end">
          <FilterSelect
            multiple
            label="Cities"
            trigger={multiLabel(prefs.cities, 'All cities', (c) => c)}
            active={prefs.cities.length > 0}
            options={CITY_NAMES.map((c) => ({ id: c, label: c }))}
            value={prefs.cities}
            onChange={(cities) => updatePrefs({ ...prefs, cities })}
            footer={prefs.cities.length > 0 && <ClearButton onPress={() => updatePrefs({ ...prefs, cities: [] })} />}
          />
          <FilterSelect
            multiple
            label="Vibes"
            trigger={multiLabel(vibes, 'All vibes', (v) => `#${v}`)}
            active={vibes.length > 0}
            options={VIBES.map((v) => ({ id: v, label: `#${v}` }))}
            value={vibes}
            onChange={setVibes}
            footer={vibes.length > 0 && <ClearButton onPress={() => setVibes([])} />}
          />
          {signedIn && (
            <FilterSelect
              label="Which events to show"
              active={prefs.view !== 'going'}
              trigger={
                <>
                  {view.label}
                  {pendingInvites > 0 && (
                    <span className={BADGE} title="Invitations you haven't answered">
                      {pendingInvites}
                    </span>
                  )}
                </>
              }
              options={VIEWS.map((v) => ({
                id: v.value,
                textValue: v.label,
                label: (
                  <>
                    {v.label}
                    {v.value === 'declined' && pendingInvites > 0 && <span className={BADGE}>{pendingInvites}</span>}
                  </>
                ),
              }))}
              value={prefs.view}
              onChange={(view) => updatePrefs({ ...prefs, view })}
            />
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
                'min-h-20 min-w-0 border-r border-b border-line p-0.5 md:min-h-36 md:p-1',
                outside && 'bg-black/12',
                day === today && 'bg-today',
              )}
              onDoubleClick={signedIn ? () => setForm({ mode: 'create', date: day }) : undefined}
            >
              <div
                className={cx(
                  'mb-1 inline-block px-1 text-sm',
                  outside && 'opacity-40',
                  day === today && 'min-w-6 rounded-full bg-warning text-center text-ink',
                )}
              >
                {Number(day.slice(8))}
              </div>
              <ul className="flex list-none flex-col gap-1">
                {items.map((o) => (
                  <li key={o.key} title={[o.title, o.city].filter(Boolean).join(' · ')}>
                    <AriaButton
                      className={chipClass(o, signedIn)}
                      style={{ '--chip': VIBE_COLOR[o.vibes[0] ?? 'none'] } as React.CSSProperties}
                      onPress={() => setSelectedKey(o.key)}
                      // Double-clicking a day adds an event; clicks on an event shouldn't.
                      onDoubleClick={(e) => e.stopPropagation()}
                    >
                      {!o.allDay && <span className="hidden shrink-0 font-bold md:inline">{formatTime(o.start, o.timeZone)}</span>}
                      <span className={cx('flex-1 truncate', o.status === 'not_going' && signedIn && 'line-through')}>{o.title}</span>
                      <span className="flex shrink-0 gap-0.5">
                        {o.featured && <span className={ICON} title="Featured">★</span>}
                        {o.private && <span className={ICON} title="Private">🔒</span>}
                        {o.status === 'maybe' && <span className={ICON} title="Maybe">?</span>}
                        {signedIn && <TicketIcon o={o} />}
                      </span>
                    </AriaButton>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      {selected && (
        <EventDetails
          occurrence={selected}
          signedIn={signedIn}
          onClose={() => {
            setSelectedKey(null);
            // An event opened from a link (?event=…, e.g. after accepting an invite) goes back to the home page.
            if (openEventId) router.replace('/');
          }}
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
