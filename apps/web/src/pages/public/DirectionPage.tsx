import { api } from '../../lib/api';
import { useQuery } from '../../lib/query';
import { useSession } from '../../lib/session';
import { RecommendationResults } from '../../components/RecommendationResults';
import type { Recommendations } from '../../lib/types';
import { Link, useParams } from 'react-router-dom';
import { useGet } from '../../lib/api';
import { Empty, ErrorBox, PageHeading, Skeleton, Source } from '../../components/ui';
import { unis } from '../../lib/format';

interface DirectionDetail {
  code: string;
  name: string;
  areaName: string;
  curricula: {
    uni: string;
    programme: string;
    years?: number;
    subjects_year1?: { name: string; semester: number; ects: number | null; type: string }[];
    url?: string;
    notes?: string;
  }[];
  rsvu: { indicator: string; value: string; unit: string; edition: string; uni: string; source_url: string }[];
}

export function DirectionPage() {
  const { code = '' } = useParams();
  const { grades, gender } = useSession();
  const recommendations = useQuery({
    queryKey: ['/api/recommendations', code, grades, gender],
    queryFn: () => api<Recommendations>('POST', '/api/recommendations', { directions: [code], grades, gender }),
  });
  const q = useGet<DirectionDetail>(`/api/directions/${code}`);
  if (q.isPending) return <Skeleton />;
  if (!q.data) return <ErrorBox error={q.error} />;
  const d = q.data;
  return (
    <>
      <Link to="/directions" className="breadcrumb">
        Направления / {d.code}
      </Link>
      <PageHeading eyebrow={d.areaName} title={d.name} description="Виж как изглежда първата година в университета." />
      <ErrorBox error={recommendations.error} retry={() => void recommendations.refetch()} />
      {recommendations.data && <RecommendationResults initial={recommendations.data} />}
      {d.curricula.length ? (
        d.curricula.map((c, i) => (
          <section className="panel" key={i}>
            <span className="eyebrow">{unis[c.uni] ?? c.uni}</span>
            <div className="section-line">
              <h2>{c.programme}</h2>
              <Link className="secondary" to={`/calculator?q=${encodeURIComponent(c.programme)}`}>
                Виж специалностите
              </Link>
            </div>
            {c.subjects_year1?.length ? (
              <div className="table-scroll" tabIndex={0} role="region" aria-label="Таблица (може да се скролва)">
                <table>
                  <thead>
                    <tr>
                      <th>Предмет</th>
                      <th>Семестър</th>
                      <th>Кредити</th>
                    </tr>
                  </thead>
                  <tbody>
                    {c.subjects_year1.map((s, j) => (
                      <tr key={j}>
                        <td>{s.name}</td>
                        <td>{s.semester}</td>
                        <td>{s.ects ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>Предметите още не са добавени.</p>
            )}
            <Source url={c.url} />
          </section>
        ))
      ) : (
        <Empty title="Все още няма добавени учебни планове">
          <Link to={`/calculator?q=${encodeURIComponent(d.name)}`}>Потърси специалности</Link>
        </Empty>
      )}
      <section className="panel">
        <h2>Показатели от рейтинговата система</h2>
        {d.rsvu.length ? (
          d.rsvu.map((r, i) => (
            <div className="list-row" key={i}>
              <div>
                <strong>{r.indicator}</strong>
                <p>
                  {r.uni === 'ALL' ? 'Общо за направлението' : (unis[r.uni] ?? r.uni)} · {r.edition}
                </p>
                <Source url={r.source_url} />
              </div>
              <strong>
                {r.value} {r.unit}
              </strong>
            </div>
          ))
        ) : (
          <p>Няма добавени показатели за това направление.</p>
        )}
      </section>
    </>
  );
}
