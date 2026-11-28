import { Link, useParams } from 'react-router-dom';
import { useGet, api } from '../../lib/api';
import { useQuery } from '../../lib/query';
import { useSession } from '../../lib/session';
import { ProgrammeRow, UniversityMissingGrades } from '../../components/UniversityProgrammes';
import { ErrorBox, Forecast, PageHeading, Skeleton, Source } from '../../components/ui';
import { InlineGrades } from '../../components/journey';
import { AdmissionDates } from './ProgrammePage';
import type { Assessment, UniversityAmenities, UniversityDetail } from '../../lib/types';
import { AskPanel } from '../../components/AskPanel';
import { date } from '../../lib/format';
function Item({ title, text, url }: { title: string; text?: string | null; url?: string | null }) {
  if (!text) return null;
  return (
    <details className="panel university-info">
      <summary>{title}</summary>
      <p>{text}</p>
      {url && <Source url={url} />}
    </details>
  );
}

function Amenities({ a }: { a: UniversityAmenities }) {
  const dp = a.dormPrices;
  const life = a.studentLife;
  return (
    <section>
      <h2>Удобства и условия</h2>
      <div className="detail-grid">
        <Item
          title="Цена на общежитие"
          text={
            dp && dp.min != null
              ? `${dp.min}${dp.max && dp.max !== dp.min ? `–${dp.max}` : ''} ${dp.currency === 'EUR' ? '€' : (dp.currency ?? '')} на ${dp.per ?? 'месец'}${dp.year ? ` (${dp.year})` : ''}. ${dp.note ?? ''}`
              : null
          }
          url={dp?.sourceUrl}
        />
        <Item
          title="Индивидуален план"
          text={a.workAndStudy?.individualPlan?.summary}
          url={a.workAndStudy?.individualPlan?.sourceUrl}
        />
        <Item title="Такси" text={a.fees?.summary} url={a.fees?.sourceUrl} />
        <Item title="Стипендии" text={a.scholarships?.summary} url={a.scholarships?.sourceUrl} />
        <Item title="Еразъм+" text={a.erasmus?.summary} url={a.erasmus?.sourceUrl} />
        <Item title="Кариерен център" text={a.careerCenter?.summary} url={a.careerCenter?.sourceUrl} />
        <Item
          title="Студентски живот"
          text={life ? [life.sport, life.clubs, life.canteen].filter(Boolean).join(' ') : null}
          url={life?.sourceUrl}
        />
        <Item title="Достъпност" text={a.accessibility?.summary} url={a.accessibility?.sourceUrl} />
      </div>
      {a.checkedAt && <p className="muted">Проверено на {date(a.checkedAt)}. Само факти от официални източници.</p>}
    </section>
  );
}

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
        <details className="panel university-info">
          <summary>Общежития</summary>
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
        </details>
        <details className="panel university-info">
          <summary>Работа и учене</summary>
          <p>{u.workStudy?.forms.join(' · ') || 'Няма данни за формите'}</p>
          <p>{u.workStudy?.summary || 'Няма публикувани данни.'}</p>
          {u.workStudy?.sourceUrls.map((url) => (
            <Source key={url} url={url} />
          ))}
        </details>
      </div>
      {u.amenities && <Amenities a={u.amenities} />}
      {u.contact && (
        <section className="panel">
          <h2>Официален контакт за прием</h2>
          <p>
            {u.contact.email && (
              <>
                <a href={`mailto:${u.contact.email}`}>{u.contact.email}</a>
                {' · '}
              </>
            )}
            {u.contact.phone && <>{u.contact.phone} · </>}
            {u.contact.url && <Source url={u.contact.url}>Страница за прием</Source>}
          </p>
        </section>
      )}
      <AskPanel context={{ kind: 'university', id: u.code }} label={u.name} />
      <details className="panel university-info">
        <summary>Срокове</summary>
        <AdmissionDates steps={u.calendar} />
      </details>
      <h2>Специалности</h2>
      <InlineGrades collapsible />
      <ErrorBox error={scores.error} retry={() => void scores.refetch()} />
      {scores.isFetching && <p role="status">Изчисляваме баловете…</p>}
      <UniversityMissingGrades name={u.name} rows={scores.data ?? []} />
      <p>{ids.length} специалности · Разгъни направление, за да ги видиш.</p>
      {u.directions.map((d) => (
        <details className="programme-group panel" key={d.code ?? 'other'}>
          <summary>
            {d.name} <span className="badge">{d.programmes.length}</span>
          </summary>
          {d.code && (
            <p>
              <Link to={`/directions/${d.code}`}>За направлението</Link>
            </p>
          )}
          <ul className="programme-list">
            {d.programmes.map((p) => (
              <ProgrammeRow
                key={p.id}
                id={p.id}
                name={p.name}
                form={p.form}
                result={scores.data?.find((r) => r.id === p.id)}
              />
            ))}
          </ul>
        </details>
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
