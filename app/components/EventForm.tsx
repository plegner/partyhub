'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { createEvent, updateEvent, type EventInput } from '@/app/actions/events';
import { dayKey, timeKey } from '@/lib/time';
import { CITIES, CITY_NAMES, VIBES, cityCurrency, type City, type Occurrence } from '@/lib/types';
import { Button, Checkbox, Chip, ChipGroup, DatePicker, Modal, NumberField, Select, TextField, TimeField } from './ui';
import { chip, cx, errorText, muted } from '@/lib/ui';

const ROW = 'flex flex-wrap items-start gap-3 [&>*]:min-w-[140px] [&>*]:flex-1';
const CHECK = 'flex-none! self-end pb-2.5';
const HINT = cx(muted, 'text-sm');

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
      ticketPrice: '',
      private: false,
    };
  }
  const o = state.occurrence;
  const tz = o.timeZone;
  const start = new Date(o.start);
  const end = o.end ? new Date(o.end) : undefined;
  return {
    title: o.title,
    description: o.description,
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
    ticketPrice: o.ticketPrice === undefined ? '' : String(o.ticketPrice),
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
        className="flex flex-col gap-3"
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
        <TextField label="Title" isRequired maxLength={200} value={values.title} onChange={(v) => set('title', v)} />

        <div className={ROW}>
          <Select
            label="City"
            options={CITY_NAMES.map((c) => ({ id: c, label: c }))}
            value={values.city as City}
            onChange={(c) => set('city', c)}
          />
          <TextField
            label="Location"
            className="flex-2"
            maxLength={300}
            placeholder="Venue or address"
            value={values.location}
            onChange={(v) => set('location', v)}
          />
        </div>
        <p className={HINT}>Times are local to {values.city} ({CITIES[values.city as City] ?? ''}).</p>

        <div className={ROW}>
          <DatePicker label="Date" isRequired value={values.date} onChange={(v) => set('date', v)} />
          {!values.allDay && <TimeField label="Time" isRequired value={values.time} onChange={(v) => set('time', v)} />}
          <Checkbox className={CHECK} isSelected={values.allDay} onChange={(v) => set('allDay', v)}>
            All day
          </Checkbox>
        </div>

        <div className={ROW}>
          <DatePicker
            label={<>End date <span className={HINT}>(optional)</span></>}
            minValue={values.date}
            value={values.endDate}
            onChange={(v) => set('endDate', v)}
          />
          {!values.allDay && (
            <TimeField
              label={<>End time <span className={HINT}>(optional)</span></>}
              value={values.endTime}
              onChange={(v) => set('endTime', v)}
            />
          )}
        </div>

        <TextField label="Link" type="url" placeholder="https://" value={values.link} onChange={(v) => set('link', v)} />

        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium text-white/85" id="vibes-label">
            Vibes
          </span>
          <ChipGroup
            label="Vibes"
            aria-labelledby="vibes-label"
            selectionMode="multiple"
            selectedKeys={values.vibes}
            onSelectionChange={(keys) => set('vibes', VIBES.filter((v) => keys.has(v)))}
          >
            {VIBES.map((v) => (
              <Chip key={v} id={v} className={(selected) => chip({ vibe: v, active: selected })}>
                #{v}
              </Chip>
            ))}
          </ChipGroup>
        </div>

        <TextField
          label="Description"
          multiline
          rows={6}
          maxLength={20000}
          value={values.description}
          onChange={(v) => set('description', v)}
        />

        <div className={ROW}>
          <NumberField
            label="Ticket price"
            description={`Optional, in ${cityCurrency(values.city)}. 0 means free.`}
            currency={cityCurrency(values.city)}
            className="max-w-[220px]"
            value={values.ticketPrice === '' ? NaN : Number(values.ticketPrice)}
            onChange={(n) => set('ticketPrice', Number.isNaN(n) ? '' : String(n))}
          />
          <div className="flex flex-col gap-2 pb-2">
            <Checkbox isSelected={values.ticketed} onChange={(v) => set('ticketed', v)}>
              Needs a ticket
            </Checkbox>
            <Checkbox isSelected={values.private} onChange={(v) => set('private', v)}>
              Private (only people you invite can see it)
            </Checkbox>
          </div>
        </div>

        {error && <p className={errorText}>{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="subtle" onPress={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" isDisabled={pending}>
            {pending ? 'Saving…' : state.mode === 'create' ? 'Add event' : 'Save changes'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
