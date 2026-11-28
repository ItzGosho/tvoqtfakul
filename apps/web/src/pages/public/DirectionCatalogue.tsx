import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useGet } from '../../lib/api';
import { Empty, ErrorBox, Field, Skeleton, Source } from '../../components/ui';
import type { Direction } from '../../lib/types';

export function DirectionCatalogue() {
  const q = useGet<{ source: { url: string; note: string }; directions: Direction[] }>('/api/directions');
  const [query, setQuery] = useState('');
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
          <div className="cards-grid directions-grid">
            {q.data?.directions
              .filter((d) =>
                (d.name + ' ' + d.areaName).toLocaleLowerCase('bg').includes(query.toLocaleLowerCase('bg')),
              )
              .map((d) => (
                <Link
                  className={`panel direction-card ${d.hasProgrammes === false ? 'no-programmes' : ''}`}
                  key={d.code}
                  to={`/directions/${d.code}`}
                >
                  <span className="direction-code">{d.code}</span>
                  <small>{d.areaName}</small>
                  <h2>{d.name}</h2>
                  {d.summary && <p>{d.summary}</p>}
                  {d.hasProgrammes === false && (
                    <small className="muted">Още нямаме специалности в нашите 8 университета.</small>
                  )}
                </Link>
              ))}
          </div>
          {q.data &&
            !q.data.directions.some((d) =>
              (d.name + ' ' + d.areaName).toLocaleLowerCase('bg').includes(query.toLocaleLowerCase('bg')),
            ) && (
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
