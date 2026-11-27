import { Link, useParams } from 'react-router-dom';
import { useGet } from '../../lib/api';
import { ErrorBox, PageHeading, Skeleton, Source } from '../../components/ui';
import { number } from '../../lib/format';
import type { CityDetail, SourcedNumber } from '../../lib/types';
function Figure({ title, item, unit = '€' }: { title: string; item?: SourcedNumber; unit?: string }) {
  return (
    <article className="panel">
      <h3>{title}</h3>
      {item ? (
        <>
          <strong className="city-number">
            {item.value != null
              ? number(item.value)
              : item.min != null && item.max != null
                ? `${number(item.min)}–${number(item.max)}`
                : item.median != null
                  ? number(item.median)
                  : 'Няма данни'}{' '}
            {unit}
          </strong>
          <p>{item.note}</p>
          <Source url={item.sourceUrl} />
          {item.medianSourceUrl && <Source url={item.medianSourceUrl}>Източник за медианата</Source>}
        </>
      ) : (
        <p>Няма публикувани данни.</p>
      )}
    </article>
  );
}
export function CityPage() {
  const { id = '' } = useParams();
  const q = useGet<CityDetail>(`/api/cities/${id}`);
  if (q.isPending) return <Skeleton />;
  if (!q.data) return <ErrorBox error={q.error} retry={() => void q.refetch()} />;
  const c = q.data;
  return (
    <>
      <PageHeading title={`Живот в ${c.name}`} description="Разходи, работа и свободно време с посочени източници." />
      <h2>Разходи на месец</h2>
      <div className="cards-grid">
        <Figure title="Стая в квартира" item={c.costs?.rentRoomEur} />
        <Figure title="Едностаен апартамент" item={c.costs?.rentStudioEur} />
        <Figure title="Студентска карта за транспорт" item={c.costs?.transportStudentMonthlyEur} />
      </div>
      <section className="panel">
        <h2>Работа за студенти</h2>
        <p>{c.jobs?.studentJobs || 'Няма публикувани данни.'}</p>
        {c.jobs?.studentJobsSourceUrls.map((url) => (
          <Source key={url} url={url} />
        ))}
      </section>
      <section className="panel">
        <h2>Транспорт</h2>
        <p>{c.transport || 'Няма публикувани данни.'}</p>
        <Source url={c.transportSourceUrl} />
      </section>
      <h2>Животът в града</h2>
      <div className="cards-grid">
        {c.life?.map((l) => (
          <article className="panel" key={l.category}>
            <h3>{l.category}</h3>
            <p>{l.text}</p>
            <Source url={l.sourceUrl} />
          </article>
        ))}
      </div>
      <section className="panel">
        <h2>Университети</h2>
        {c.universities.map((u) => (
          <p key={u.code}>
            <Link className="secondary" to={`/universities/${u.code}`}>
              {u.name}
            </Link>
          </p>
        ))}
        {!c.universities.length && <Link to="/directions">Разгледай други възможности</Link>}
      </section>
    </>
  );
}
