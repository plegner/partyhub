'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { createEvent, updateEvent, type EventInput } from '@/app/actions/events';
import { dayKey, timeKey } from '@/lib/time';
import { CITIES, CITY_NAMES, VIBES, type Occurrence } from '@/lib/types';
import Modal from './Modal';

export type EventFormState = { mode: 'create'; date: string } | { mode: 'edit'; occurrence: Occurrence };

function initialValues(state: EventFormState): EventInput {
  if (state.mode === 'create') {
    return {
      title: '',
      description: '',
      location: '',
      city: 'London',
      link: '',
      vibes: [],
      date: state.date,
      time: '22:00',
      endDate: '',
      endTime: '',
      allDay: false,
      ticketed: false,
      private: false,
    };
  }
  const o = state.occurrence;
  const tz = o.timeZone;
  const start = new Date(o.start);
  const end = o.end ? new Date(o.end) : undefined;
  return {
    title: o.title,
    description: o.rawDescription ?? '',
    location: o.location,
    city: o.city ?? 'London',
    link: o.link,
    vibes: o.vibes,
    date: dayKey(start, tz),
    time: o.allDay ? '' : timeKey(start, tz),
    endDate: end ? dayKey(end, tz) : '',
    endTime: end && !o.allDay ? timeKey(end, tz) : '',
    allDay: o.allDay,
    ticketed: o.ticketed,
    private: o.private,
  };
}

export default function EventForm({ state, onClose }: { state: EventFormState; onClose: () => void }) {
  const router = useRouter();
  const [values, setValues] = useState<EventInput>(() => initialValues(state));
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  const set = <K extends keyof EventInput>(key: K, value: EventInput[K]) => setValues((v) => ({ ...v, [key]: value }));

  return (
    <Modal title={state.mode === 'create' ? 'Add an event' : 'Edit event'} onClose={onClose} wide>
      <form
        className="event-form"
        onSubmit={(e) => {
          e.preventDefault();
          setError('');
          startTransition(async () => {
            const res =
              state.mode === 'create'
                ? await createEvent(values)
                : await updateEvent(state.occurrence.eventId, values);
            if (!res.ok) return setError(res.error);
            onClose();
            router.push(`/?m=${values.date.slice(0, 7)}`);
          });
        }}
      >
        <label>
          Title
          <input required maxLength={200} value={values.title} onChange={(e) => set('title', e.target.value)} />
        </label>

        <div className="row">
          <label>
            City
            <select required value={values.city} onChange={(e) => set('city', e.target.value)}>
              {CITY_NAMES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="grow">
            Location
            <input maxLength={300} placeholder="Venue or address" value={values.location} onChange={(e) => set('location', e.target.value)} />
          </label>
        </div>
        <p className="muted small">Times are local to {values.city} ({CITIES[values.city as keyof typeof CITIES] ?? ''}).</p>

        <div className="row">
          <label>
            Date
            <input type="date" required value={values.date} onChange={(e) => set('date', e.target.value)} />
          </label>
          {!values.allDay && (
            <label>
              Time
              <input type="time" required value={values.time} onChange={(e) => set('time', e.target.value)} />
            </label>
          )}
          <label className="checkbox inline">
            <input type="checkbox" checked={values.allDay} onChange={(e) => set('allDay', e.target.checked)} />
            All day
          </label>
        </div>

        <div className="row">
          <label>
            End date <span className="muted small">(optional)</span>
            <input type="date" min={values.date} value={values.endDate} onChange={(e) => set('endDate', e.target.value)} />
          </label>
          {!values.allDay && (
            <label>
              End time <span className="muted small">(optional)</span>
              <input type="time" value={values.endTime} onChange={(e) => set('endTime', e.target.value)} />
            </label>
          )}
        </div>


        <label>
          Link
          <input type="url" placeholder="https://" value={values.link} onChange={(e) => set('link', e.target.value)} />
        </label>

        <fieldset>
          <legend>Vibes</legend>
          <div className="chips">
            {VIBES.map((v) => (
              <label key={v} className={`chip vibe-${v}${values.vibes.includes(v) ? ' active' : ''}`}>
                <input
                  type="checkbox"
                  className="visually-hidden"
                  checked={values.vibes.includes(v)}
                  onChange={(e) => set('vibes', e.target.checked ? [...values.vibes, v] : values.vibes.filter((x) => x !== v))}
                />
                #{v}
              </label>
            ))}
          </div>
        </fieldset>

        <label>
          Description <span className="muted small">(Markdown or HTML)</span>
          <textarea rows={6} maxLength={20000} value={values.description} onChange={(e) => set('description', e.target.value)} />
        </label>

        <div className="row">
          <label className="checkbox inline">
            <input type="checkbox" checked={values.ticketed} onChange={(e) => set('ticketed', e.target.checked)} />
            Needs a ticket
          </label>
          <label className="checkbox inline">
            <input type="checkbox" checked={values.private} onChange={(e) => set('private', e.target.checked)} />
            Private (only people you invite can see it)
          </label>
        </div>

        {error && <p className="error">{error}</p>}
        <div className="form-actions">
          <button type="button" className="button subtle" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={pending}>
            {pending ? 'Saving…' : state.mode === 'create' ? 'Add event' : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
