'use client';

import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import { EventInput } from '@fullcalendar/core';
import {useEffect, useState} from 'react';

const SHEET = '2PACX-1vTzfNgTM2htJsOkfsvnag_OcK99Jl5QBHQujxta9GfQSNvYvq3kqZa6GKcrgOuXJXHM1zBp-yh1dSjz';

export default function Calendar() {
  const [events, setEvents] = useState<EventInput[]>([]);

  useEffect(() => {
    fetch(`https://docs.google.com/spreadsheets/d/e/${SHEET}/pub?gid=0&single=true&output=csv`)
      .then((response) => response.text())
      .then((data) => {
        const rows = data.split('\n').slice(1);
        const events: EventInput[] = [];
        for (const row of rows) {
          const [title, location, description, music, link, start, end, tickets, festival, darkroom, ...dates] = row.split(',');
          for (const d of dates) {
            if (!d) continue;
            const day = d.split('/').reverse().join('-');
            const startDate = new Date(day + 'T' + (start || '21:00') + ':00');
            events.push({
              title: title,
              start: startDate,
              end: new Date(+startDate + 1000),
              allDay: festival === 'TRUE'
            });
          }
        }
        console.log(events);
        setEvents(events)
      })
      .catch((error) => console.error('Error loading events:', error));
  }, []);

  return (
    <div style={{ padding: '20px', maxWidth: '1200px', margin: '0 auto' }}>
      <FullCalendar
        plugins={[dayGridPlugin]}
        locale="en-gb"
        initialView="dayGridMonth"
        // showNonCurrentDates={false}
        windowResizeDelay={50}
        firstDay={1}
        events={events}
        eventTimeFormat={{hour: '2-digit', meridiem: true}}
        headerToolbar={{left: 'title', center: '', right: 'prev,next'}}
        height="auto"
      />
    </div>
  );
}
