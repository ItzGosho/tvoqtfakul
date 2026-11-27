import { Link, useParams } from 'react-router-dom';
import { useGet, api } from '../../lib/api';
import { useQuery } from '../../lib/query';
import { useSession } from '../../lib/session';
import { ProgrammeCard } from '../../components/results';
import { ErrorBox, Forecast, PageHeading, Skeleton, Source } from '../../components/ui';
import { InlineGrades } from '../../components/journey';
import { AdmissionDates } from './ProgrammePage';
import type { Assessment, UniversityDetail } from '../../lib/types';
export function UniversityPage() {
  const { code = '' } = useParams();
  const { grades, gender } = useSession();
  const q = useGet<UniversityDetail>(`/api/universities/${code}`);
  const ids = q.data?.directions.flatMap((d) => d.programmes.map((p) => p.id)) ?? [];
  const scores = useQuery({
    queryKey: ['/bal/v1/evaluate-batch', ids, grades, gender],
    enabled: ids.length > 0 && Object.keys(grades).length > 0,
    queryFn: async () => {
      const results: Assessment[] = [];
      for (let i = 0; i < ids.length; i += 50) {
        const batch = await api<{ results: Assessment[] }>('POST', '/bal/v1/evaluate-batch', {
          ids: ids.slice(i, i + 50),
          grades,
          gender,
        });
        results.push(...batch.results);
      }
      return results;
    },
  });
  if (q.isPending) return <Skeleton />;
  if (!q.data) return <ErrorBox error={q.error} retry={() => void q.refetch()} />;
  const u = q.data;
  return (
    <>
      <PageHeading title={u.name} description={u.city.name} />
      <div className="actions">
        <Link className="secondary" to={`/cities/${u.city.id}`}>
          Живот в {u.city.name}
        </Link>
        <Source url={u.website ?? undefined}>Сайт на университета</Source>
      </div>
      <div className="detail-grid">
        <section className="panel">
          <h2>Общежития</h2>
          <p>
            {u.dorms?.available === true
              ? 'Има общежития'
              : u.dorms?.available === false
                ? 'Няма собствени общежития'
                : 'Няма данни за общежития'}
          </p>
          <p>{u.dorms?.summary}</p>
          <p>{u.dorms?.eligibility}</p>
          <p>{u.dorms?.howToApply}</p>
          {u.dorms?.sourceUrls.map((url) => (
            <Source key={url} url={url} />
          ))}
        </section>
        <section className="panel">
          <h2>Работа и учене</h2>
          <p>{u.workStudy?.forms.join(' · ') || 'Няма данни за формите'}</p>
          <p>{u.workStudy?.summary || 'Няма публикувани данни.'}</p>
          {u.workStudy?.sourceUrls.map((url) => (
            <Source key={url} url={url} />
          ))}
        </section>
      </div>
      <section className="panel">
        <h2>Срокове</h2>
        <AdmissionDates steps={u.calendar} />
      </section>
      <h2>Специалности</h2>
      <InlineGrades collapsible />
      <ErrorBox error={scores.error} retry={() => void scores.refetch()} />
      {scores.isFetching && <p role="status">Изчисляваме баловете…</p>}
      {u.directions.map((d) => (
        <section key={d.code ?? 'other'}>
          <h2>{d.code ? <Link to={`/directions/${d.code}`}>{d.name}</Link> : d.name}</h2>
          <div className="cards-grid">
            {d.programmes.map((p) => {
              const r = scores.data?.find((r) => r.id === p.id);
              return (
                <ProgrammeCard
                  key={p.id}
                  city={u.city.name}
                  result={{
                    ...r,
                    bal: r?.bal ?? null,
                    column: r?.column ?? null,
                    programme: { ...p, uni: u.code, maxBal: p.maxBal ?? null },
                  }}
                />
              );
            })}
          </div>
        </section>
      ))}
      {!u.directions.length && (
        <p>
          Няма добавени специалности. <Link to="/directions">Избери друго направление</Link>
        </p>
      )}
      <Forecast />
    </>
  );
}
