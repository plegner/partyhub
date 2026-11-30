'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { addMonths, currentMonth, formatMonth, formatTime, occurrenceDays } from '@/lib/time';
import { VIBES, type Occurrence, type Vibe } from '@/lib/types';
import EventDetails from './EventDetails';
import EventForm, { type EventFormState } from './EventForm';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const PREFS_KEY = 'partyhub.calendar.prefs';

interface Prefs {
  showInvited: boolean;
  showPublic: boolean;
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
}: {
  month: string;
  days: string[];
  today: string;
  occurrences: Occurrence[];
  signedIn: boolean;
  openEventId?: string;
}) {
  const [query, setQuery] = useState('');
  const [vibes, setVibes] = useState<Vibe[]>([]);
  const [prefs, setPrefs] = useState<Prefs>({ showInvited: false, showPublic: false });
  const [selectedKey, setSelectedKey] = useState<string | null>(
    () => (openEventId && occurrences.find((o) => o.eventId === openEventId)?.key) || null,
  );
  const [form, setForm] = useState<EventFormState | null>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null');
      if (saved) setPrefs({ showInvited: !!saved.showInvited, showPublic: !!saved.showPublic });
    } catch {
      /* storage unavailable */
    }
  }, []);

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
        const invitedOrOwn = o.invited || o.isOwner;
        if (invitedOrOwn ? !prefs.showInvited : !prefs.showPublic) return false;
      }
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
      for (const d of occurrenceDays(o.start, o.end, o.allDay)) {
        if (!map.has(d)) map.set(d, []);
        map.get(d)!.push(o);
      }
    }
    return map;
  }, [visible]);

  const selected = selectedKey ? occurrences.find((o) => o.key === selectedKey) : undefined;
  const isCurrent = month === currentMonth();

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
        {signedIn && (
          <button type="button" className="button primary" onClick={() => setForm({ mode: 'create', date: today })}>
            + Add event
          </button>
        )}
      </div>

      <div className="filters">
        <input
          type="search"
          className="search"
          placeholder="Filter by title, description or tag…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="chips" role="group" aria-label="Filter by vibe">
          {VIBES.map((v) => (
            <button
              key={v}
              type="button"
              className={`chip vibe-${v}${vibes.includes(v) ? ' active' : ''}`}
              aria-pressed={vibes.includes(v)}
              onClick={() => setVibes(vibes.includes(v) ? vibes.filter((x) => x !== v) : [...vibes, v])}
            >
              #{v}
            </button>
          ))}
        </div>
        {signedIn && (
          <div className="toggles">
            <label className="toggle">
              <input
                type="checkbox"
                checked={prefs.showInvited}
                onChange={(e) => updatePrefs({ ...prefs, showInvited: e.target.checked })}
              />
              <span>
                Invitations I&apos;m not going to
                {pendingInvites > 0 && <span className="badge" title="Invitations you haven't answered">{pendingInvites}</span>}
              </span>
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={prefs.showPublic}
                onChange={(e) => updatePrefs({ ...prefs, showPublic: e.target.checked })}
              />
              <span>Other public events</span>
            </label>
          </div>
        )}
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
                      title={o.title}
                    >
                      {!o.allDay && <span className="event-time">{formatTime(o.start)}</span>}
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
            <span>Double-click a day to add an event.</span>
          </>
        ) : (
          <>
            <span>★ featured</span>
            <span>
              <Link href="/login">Sign in</Link> to RSVP and see events your friends invite you to.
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
