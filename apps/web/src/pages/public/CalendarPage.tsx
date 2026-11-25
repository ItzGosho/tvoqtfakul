import { useState } from 'react';
import { useGet } from '../../lib/api';
import { Empty, ErrorBox, Field, PageHeading, Skeleton, Source } from '../../components/ui';
import { date, unis } from '../../lib/format';
import type { University } from '../../lib/types';

interface CalendarData {
  dzi: { uid: string; title: string; start: string; end?: string; url?: string }[];
  universities2027: UniversityEvent[];
  universities2026Reference: UniversityEvent[];
  note: string;
}

interface UniversityEvent {
  uni: string;
  uniCode: string;
  event: string;
  start: string | null;
  end: string | null;
  source_url: string;
}

export function CalendarPage() {
  const [uni, setUni] = useState('');
  const universities = useGet<University[]>('/bal/v1/universities');
  const suffix = uni ? `?unis=${uni}` : '';
  const q = useGet<CalendarData>(`/api/calendar${suffix}`);
  return (
    <>
      <PageHeading
        eyebrow="НИЩО ВАЖНО ДА НЕ ТЕ ИЗНЕНАДА"
        title="Календар на следващите стъпки"
        description="ДЗИ, кандидатстване и университетски срокове."
      >
        <a className="primary" href={`/api/calendar.ics${suffix}`}>
          Добави в календара
        </a>
      </PageHeading>
      <Field label="Университет">
        {(id) => (
          <select id={id} value={uni} onChange={(e) => setUni(e.target.value)}>
            <option value="">Всички университети</option>
            {universities.data?.map((u) => (
              <option key={u.code} value={u.code}>
                {unis[u.code]}
              </option>
            ))}
          </select>
        )}
      </Field>
      <ErrorBox error={q.error} />
      {q.isPending ? (
        <Skeleton />
      ) : (
        q.data && (
          <>
            <section className="panel">
              <h2>ДЗИ 2027</h2>
              {q.data.dzi.map((e) => (
                <div className="calendar-event" key={e.uid}>
                  <span className="date-tile">
                    {new Date(e.start).getDate()}
                    <small>{new Intl.DateTimeFormat('bg-BG', { month: 'short' }).format(new Date(e.start))}</small>
                  </span>
                  <div>
                    <h3>{e.title}</h3>
                    <p>
                      {date(e.start)}
                      {e.end && e.end.slice(0, 10) !== e.start.slice(0, 10) ? ` – ${date(e.end)}` : ''}
                    </p>
                  </div>
                  <Source url={e.url} />
                </div>
              ))}
            </section>
            <p className="notice">{q.data.note}</p>
            <section className="panel">
              <h2>Университетски срокове 2027</h2>
              {q.data.universities2027.length ? (
                <UniversityEvents events={q.data.universities2027} />
              ) : (
                <Empty title="Очакваме официалните дати за 2027" />
              )}
            </section>
            <details className="panel">
              <summary>Миналогодишни срокове · 2026 · само ориентир</summary>
              <UniversityEvents events={q.data.universities2026Reference} />
            </details>
          </>
        )
      )}
    </>
  );
}

export function UniversityEvents({ events }: { events: UniversityEvent[] }) {
  return (
    <>
      {events.map((e, i) => (
        <div className="list-row" key={i}>
          <div>
            <small>{unis[e.uniCode] ?? e.uni}</small>
            <h3>{e.event}</h3>
            <p>
              {date(e.start)}
              {e.end ? ` – ${date(e.end)}` : ''}
            </p>
          </div>
          <Source url={e.source_url} />
        </div>
      ))}
    </>
  );
}
