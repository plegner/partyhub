/**
 * All dates are displayed and entered in a single timezone (the city the parties are in),
 * so server rendering, the browser and the calendar feed always agree.
 */
export const TIMEZONE = process.env.NEXT_PUBLIC_TIMEZONE || 'Europe/London';

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TIMEZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

function zonedParts(date: Date) {
  const p: Record<string, number> = {};
  for (const part of partsFormatter.formatToParts(date)) {
    if (part.type !== 'literal') p[part.type] = Number(part.value);
  }
  return p as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

function offsetMs(date: Date): number {
  const p = zonedParts(date);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isDateString(s: string) {
  return DATE_RE.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
}
export function isTimeString(s: string) {
  return TIME_RE.test(s);
}

/** Converts a wall-clock date ("2026-12-31") and time ("22:00") in TIMEZONE into a UTC Date. */
export function zonedToUtc(date: string, time = '00:00'): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const first = guess - offsetMs(new Date(guess));
  const second = guess - offsetMs(new Date(first));
  return new Date(second);
}

/** "YYYY-MM-DD" of a moment, in TIMEZONE. */
export function dayKey(date: Date): string {
  const p = zonedParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** "HH:mm" of a moment, in TIMEZONE. */
export function timeKey(date: Date): string {
  const p = zonedParts(date);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

export function pad(n: number) {
  return String(n).padStart(2, '0');
}

/** Pure calendar-day arithmetic on "YYYY-MM-DD" strings. */
export function addDays(day: string, n: number): string {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function currentMonth(): string {
  return dayKey(new Date()).slice(0, 7);
}

export function isMonthString(s: string | undefined | null): s is string {
  return !!s && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

/** Visible days of a month grid: from the Monday on/before the 1st to the Sunday on/after the last day. */
export function monthGrid(month: string): string[] {
  const first = month + '-01';
  const firstDow = (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7; // Monday = 0
  const start = addDays(first, -firstDow);
  const last = addDays(addMonths(month, 1) + '-01', -1);
  const lastDow = (new Date(last + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const end = addDays(last, 6 - lastDow);
  const days: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
  return days;
}

export function formatMonth(month: string): string {
  return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(month + '-01T00:00:00Z'),
  );
}

export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TIMEZONE }).format(
    new Date(iso),
  );
}

export function formatDateTime(iso: string, allDay: boolean): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(allDay ? {} : { hour: '2-digit', minute: '2-digit' }),
    timeZone: TIMEZONE,
  }).format(new Date(iso));
}

/**
 * Days an occurrence is drawn on. All-day events span every day up to and including their end date.
 * Timed events only span days if they last 24h or more, so a party ending at 6am stays on its start day.
 */
export function occurrenceDays(start: string, end: string | undefined, allDay: boolean): string[] {
  const s = new Date(start);
  const first = dayKey(s);
  if (!end) return [first];
  const e = new Date(end);
  if (!allDay && e.getTime() - s.getTime() < 24 * 3600 * 1000) return [first];
  const last = dayKey(e);
  const days: string[] = [];
  for (let d = first; d <= last && days.length < 62; d = addDays(d, 1)) days.push(d);
  return days;
}
