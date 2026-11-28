import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, useGet } from '../lib/api';
import { useQuery } from '../lib/query';
import { useSession } from '../lib/session';
import { ChoiceChips, InlineGrades } from './journey';
import { UniversityCard } from './UniversityCard';
import { Empty, ErrorBox, Forecast, Skeleton } from './ui';
import type { Direction, Recommendations } from '../lib/types';
const COLUMN_LABEL = { in: 'влизаш', close: 'близо', out: 'не достига', unknown: 'няма минимум' } as const;

export function RecommendationResults({ initial }: { initial: Recommendations }) {
  const { grades, gender } = useSession();
  const [codes, setCodes] = useState(initial.directions.map((d) => d.code));
  const [adding, setAdding] = useState(false);
  const [showUnis, setShowUnis] = useState(false);
  const all = useGet<{ directions: Direction[] }>('/api/directions', adding);
  const query = useQuery({
    queryKey: ['/api/recommendations', codes, initial.preferences, grades, gender],
    queryFn: () =>
      api<Recommendations>('POST', '/api/recommendations', {
        directions: codes,
        preferences: initial.preferences,
        grades,
        gender,
      }),
    enabled: codes.length > 0,
  });
  const data = query.data;
  return (
    <div aria-live="polite">
      <div className="cards-grid">
        {codes.map((code) => {
          const d =
            initial.directions.find((d) => d.code === code) ?? all.data?.directions.find((d) => d.code === code);
          return (
            <article className="panel" key={code}>
              <div className="section-line">
                <h2>{d?.name ?? code}</h2>
                <button
                  className="secondary"
                  aria-label={`Премахни ${d?.name ?? code}`}
                  onClick={() => setCodes(codes.filter((c) => c !== code))}
                >
                  ×
                </button>
              </div>
              {d && 'why' in d && <p>{d.why}</p>}
              {d && 'warning' in d && d.warning && <p className="notice">{d.warning}</p>}
              {d && 'summary' in d && d.summary && <p className="muted">{d.summary}</p>}
              {d && 'programmes' in d && !!d.programmes?.length && (
                <ul className="plain direction-picks">
                  {d.programmes.map((p) => (
                    <li key={p.id}>
                      <Link to={`/programmes/${p.id}`}>{p.name}</Link>
                      <small>
                        {' '}
                        {p.uniName} · {p.city.name}
                        {p.column && ` · ${COLUMN_LABEL[p.column]}`}
                      </small>
                    </li>
                  ))}
                  {!!d.more && <li className="muted">и още {d.more} в университетите по-долу</li>}
                </ul>
              )}
              <Link to={`/directions/${code}`}>Какво представлява →</Link>
            </article>
          );
        })}
      </div>
      <button className="secondary" onClick={() => setAdding(!adding)}>
        + Добави направление
      </button>
      {adding && (
        <>
          <ErrorBox error={all.error} retry={() => void all.refetch()} />
          <ChoiceChips
            label="Избери направления"
            multiple
            max={10}
            value={codes}
            options={(all.data?.directions ?? []).map((d) => ({ id: d.code, label: d.name }))}
            onChange={setCodes}
          />
        </>
      )}
      {(!data?.gradesUsed || !grades['DIP:AVG'] || !grades['DZI:BEL']) && (
        <p>Добави оценките си, за да видиш шансовете.</p>
      )}
      <InlineGrades collapsible />
      <ErrorBox error={query.error} retry={() => void query.refetch()} />
      {!codes.length ? (
        <Empty title="Избери поне едно направление">
          <button className="secondary" onClick={() => setAdding(true)}>
            Добави направление
          </button>
        </Empty>
      ) : query.isPending ? (
        <Skeleton />
      ) : (
        data && (
          <>
            <button className="secondary" onClick={() => setShowUnis(!showUnis)} aria-expanded={showUnis}>
              {showUnis
                ? 'Скрий университетите'
                : `Всички университети за тези направления (${data.universities.length})`}
            </button>
            {showUnis && data.universities.map((u) => <UniversityCard key={u.code} university={u} />)}
            {!data.universities.length && (
              <Empty title="Няма специалности в тези направления">
                <button className="secondary" onClick={() => setAdding(true)}>
                  Избери друго направление
                </button>
              </Empty>
            )}
            <Forecast />
            <p className="muted">{data.abroadNote ?? 'Чужбина: ще бъде добавено.'}</p>
          </>
        )
      )}
    </div>
  );
}
