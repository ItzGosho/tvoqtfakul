import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useGet } from '../../lib/api';
import { ErrorBox, Field, PageHeading, Skeleton, Source } from '../../components/ui';
import type { Direction } from '../../lib/types';

export function DirectionsPage() {
  const q = useGet<{ source: { url: string; note: string }; directions: Direction[] }>('/api/directions');
  const [query, setQuery] = useState('');
  return (
    <>
      <PageHeading
        eyebrow="ПОГЛЕД ОТВЪД ОЦЕНКИТЕ"
        title="Какво ти е интересно?"
        description="Разгледай професионалните направления и предметите, които стоят зад тях."
      />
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
      <ErrorBox error={q.error} />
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
                <Link className="panel direction-card" key={d.code} to={`/directions/${d.code}`}>
                  <span className="direction-code">{d.code}</span>
                  <small>{d.areaName}</small>
                  <h2>{d.name}</h2>
                  <p>{d.curricula ? `${d.curricula} учебни плана` : 'Разгледай направлението'}</p>
                </Link>
              ))}
          </div>
          {q.data && <Source url={q.data.source.url}>{q.data.source.note}</Source>}
        </>
      )}
    </>
  );
}
