import { Link } from 'react-router-dom';
import { useState } from 'react';
import { useGet } from '../../lib/api';
import { PrepNav } from '../../components/PrepNav';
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

/** Кратко име на месеца под деня (Intl дава „05“ за bg-BG, а не „май“). */
const MONTHS = ['яну', 'фев', 'мар', 'апр', 'май', 'юни', 'юли', 'авг', 'сеп', 'окт', 'ное', 'дек'];

export function CalendarPage() {
  const [uni, setUni] = useState('');
  const universities = useGet<University[]>('/bal/v1/universities');
  const suffix = uni ? `?unis=${uni}` : '';
  const q = useGet<CalendarData>(`/api/calendar${suffix}`);
  return (
    <>
      <PageHeading title="Календар на следващите стъпки" description="ДЗИ, кандидатстване и университетски срокове.">
        <a className="primary" href={`/api/calendar.ics${suffix}`}>
          Добави в календара
        </a>
      </PageHeading>
      <PrepNav />
      <ErrorBox error={q.error} retry={() => void q.refetch()} />
      {q.isPending ? (
        <Skeleton />
      ) : (
        q.data && (
          <>
            <section className="panel">
              <h2>ДЗИ 2027</h2>
              {q.data.dzi.map((e) => (
                <div className="calendar-event" key={e.uid}>
                  <span className="date-tile" aria-hidden="true">
                    {new Date(e.start).getDate()}
                    <small>{MONTHS[new Date(e.start).getMonth()]}</small>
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
              <div className="section-line calendar-unis-head">
                <h2>Университетски срокове 2027</h2>
                <Field label="Университет">
                  {(id) => (
                    <select id={id} value={uni} onChange={(e) => setUni(e.target.value)}>
                      <option value="">Всички университети</option>
                      {(universities.data ?? []).map((u) => (
                        <option key={u.code} value={u.code}>
                          {unis[u.code] ?? u.name}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              </div>
              {q.data.universities2027.length ? (
                <UniversityEvents events={q.data.universities2027} />
              ) : (
                <Empty title="Очакваме официалните дати за 2027">
                  <Link to="/dzi">Подготви се за ДЗИ</Link>
                </Empty>
              )}
            </section>
            <details className="panel">
              <summary>Миналогодишни срокове (2026), само за ориентир</summary>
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
      {[...events]
        .sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''))
        .map((e, i, sorted) => (
          <div key={i}>
            {(i === 0 || sorted[i - 1]?.start?.slice(0, 7) !== e.start?.slice(0, 7)) && (
              <h3>
                {e.start
                  ? new Intl.DateTimeFormat('bg-BG', { month: 'long', year: 'numeric' }).format(new Date(e.start))
                  : 'Без дата'}
              </h3>
            )}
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
          </div>
        ))}
    </>
  );
}
