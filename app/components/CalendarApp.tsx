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

export function needsTicket(o: Occurrence) {
  return o.ticketed && (o.status === 'going' || o.status === 'maybe') && !o.ticket?.has;
}

export function TicketIcon({ o }: { o: Occurrence }) {
  if (o.ticket?.has) return <span className="icon ticket-ok" title="You have a ticket">🎟️</span>;
  if (needsTicket(o)) return <span className="icon ticket-needed" title="You still need a ticket">⚠️</span>;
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
    <div className="calendar-app">
      <div className="toolbar">
        <div className="month-nav">
          <Link className="button" href={`/?m=${addMonths(month, -1)}`} aria-label="Previous month">
            ‹
          </Link>
          <h1 className="month-title">{formatMonth(month)}</h1>
          <Link className="button" href={`/?m=${addMonths(month, 1)}`} aria-label="Next month">
            ›
          </Link>
          {!isCurrent && (
            <Link className="button subtle" href="/">
              Today
            </Link>
          )}
        </div>

        <div className="filters">
          <input
            type="search"
            className="search"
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
                    <span className="badge" title="Invitations you haven't answered">
                      {pendingInvites}
                    </span>
                  )}
                </>
              }
            >
              {VIEWS.map((v) => (
                <label key={v.value} className="radio">
                  <input
                    type="radio"
                    name="calendar-view"
                    checked={prefs.view === v.value}
                    onChange={() => updatePrefs({ ...prefs, view: v.value })}
                  />
                  <span>
                    {v.label}
                    {v.value === 'declined' && pendingInvites > 0 && <span className="badge">{pendingInvites}</span>}
                    <span className="small muted block">{v.hint}</span>
                  </span>
                </label>
              ))}
            </Dropdown>
          )}
        </div>
      </div>

      <div className="month-grid" role="grid" aria-label={formatMonth(month)}>
        {WEEKDAYS.map((d) => (
          <div key={d} className="weekday" role="columnheader">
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
              className={`day${outside ? ' outside' : ''}${day === today ? ' today' : ''}`}
              onDoubleClick={signedIn ? () => setForm({ mode: 'create', date: day }) : undefined}
            >
              <div className="day-number">{Number(day.slice(8))}</div>
              <ul className="day-events">
                {items.map((o) => (
                  <li key={o.key}>
                    <button
                      type="button"
                      className={`event-chip vibe-${o.vibes[0] ?? 'none'} status-${signedIn ? (o.status ?? 'none') : 'public'}${o.featured ? ' featured' : ''}`}
                      onClick={() => setSelectedKey(o.key)}
                      title={[o.title, o.city].filter(Boolean).join(' · ')}
                    >
                      {!o.allDay && <span className="event-time">{formatTime(o.start, o.timeZone)}</span>}
                      <span className="event-title">{o.title}</span>
                      <span className="event-icons">
                        {o.featured && <span className="icon" title="Featured">★</span>}
                        {o.private && <span className="icon" title="Private">🔒</span>}
                        {o.status === 'maybe' && <span className="icon" title="Maybe">?</span>}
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

      <p className="legend muted">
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
              <SignInButton className="link-button" label="Sign in" /> to RSVP and see events your friends invite you to.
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
