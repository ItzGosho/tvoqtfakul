import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useGet } from '../../lib/api';
import { Empty, ErrorBox, Field, Skeleton, Source } from '../../components/ui';
import type { Direction } from '../../lib/types';

export function DirectionCatalogue() {
  const q = useGet<{ source: { url: string; note: string }; directions: Direction[] }>('/api/directions');
  const [query, setQuery] = useState('');
  const filtered = (q.data?.directions ?? []).filter((d) =>
    (d.name + ' ' + d.areaName).toLocaleLowerCase('bg').includes(query.trim().toLocaleLowerCase('bg')),
  );
  const groups = new Map<string, Direction[]>();
  for (const d of filtered) groups.set(d.areaName, [...(groups.get(d.areaName) ?? []), d]);
  return (
    <>
      <Field label="Търси направление">
        {(id) => (
          <input
            id={id}
            type="search"
            placeholder="Информатика, медицина, право…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
      </Field>
      <ErrorBox error={q.error} retry={() => void q.refetch()} />
      {q.isPending ? (
        <Skeleton />
      ) : (
        <>
          <p className="catalogue-count" role="status">
            {filtered.length} направления · {groups.size} области
          </p>
          <div className="catalogue-groups">
            {[...groups].map(([area, directions]) => (
              <details
                className="panel reading-disclosure catalogue-group"
                key={area + Boolean(query.trim())}
                open={!!query.trim()}
              >
                <summary>
                  <span>{area}</span>
                  <span className="catalogue-total">{directions.length}</span>
                </summary>
                <div className="cards-grid directions-grid">
                  {directions.map((d) => (
                    <Link
                      className={`panel direction-card ${d.hasProgrammes === false ? 'no-programmes' : ''}`}
                      key={d.code}
                      to={`/directions/${d.code}`}
                    >
                      <span className="direction-code">{d.code}</span>
                      <h2>{d.name}</h2>
                      {d.summary && <p>{d.summary}</p>}
                      {d.hasProgrammes === false && (
                        <small className="muted">Още нямаме специалности в нашите 8 университета.</small>
                      )}
                    </Link>
                  ))}
                </div>
              </details>
            ))}
          </div>
          {q.data && !filtered.length && (
            <Empty title="Няма намерени направления">
              <button className="secondary" onClick={() => setQuery('')}>
                Изчисти търсенето
              </button>
            </Empty>
          )}
          {q.data && <Source url={q.data.source.url}>{q.data.source.note}</Source>}
        </>
      )}
    </>
  );
}
