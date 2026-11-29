import { Link, useParams } from 'react-router-dom';
import { useGet } from '../../lib/api';
import { ErrorBox, PageHeading, Skeleton, Source } from '../../components/ui';
import { FactBlock } from '../../components/facts';
import { ArrowRight } from '../../components/icons';
import { upperFirst } from '../../lib/text';
import type { CityDetail, SourcedNumber } from '../../lib/types';

// Цели суми без „,00“, дробните с два знака: „245 €“, „7,50 €“, „350–450 €“; процентите като „1,7%“.
const amount = (v: number, unit: string) =>
  v.toLocaleString('bg-BG', {
    minimumFractionDigits: Number.isInteger(v) || unit === '%' ? 0 : 2,
    maximumFractionDigits: 2,
  });

function value(item: SourcedNumber, unit: string) {
  const n =
    item.value != null
      ? amount(item.value, unit)
      : item.min != null && item.max != null
        ? `${amount(item.min, unit)}–${amount(item.max, unit)}`
        : item.median != null
          ? amount(item.median, unit)
          : null;
  return n == null ? 'Няма данни' : `${n}${unit === '%' ? '' : ' '}${unit}`;
}

function Figure({ label, item, unit = '€' }: { label: string; item?: SourcedNumber; unit?: string }) {
  if (!item) return <FactBlock label={label} text="Няма публикувани данни." />;
  return (
    <FactBlock
      label={label}
      value={
        <>
          {value(item, unit)}
          {item.period && <small> · {item.period}</small>}
        </>
      }
      text={item.note ? upperFirst(item.note) : null}
      sources={[item.sourceUrl, item.medianSourceUrl]}
      sourceLabels={item.medianSourceUrl ? ['Официален източник', 'Източник за медианата'] : undefined}
    />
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
      <section className="panel">
        <h2>Разходи на месец</h2>
        <div className="fact-blocks cols-3">
          <Figure label="Стая в квартира" item={c.costs?.rentRoomEur} />
          <Figure label="Едностаен апартамент" item={c.costs?.rentStudioEur} />
          <Figure label="Студентска карта за транспорт" item={c.costs?.transportStudentMonthlyEur} />
        </div>
      </section>
      <section className="panel">
        <h2>Работа за студенти</h2>
        <p className="city-text">{c.jobs?.studentJobs || 'Няма публикувани данни.'}</p>
        {!!c.jobs?.studentJobsSourceUrls.length && (
          <p className="fact-sources">
            {c.jobs.studentJobsSourceUrls.map((url, i, all) => (
              <Source key={url} url={url}>
                {all.length > 1 ? `Източник ${i + 1}` : 'Официален източник'}
              </Source>
            ))}
          </p>
        )}
        {(c.jobs?.averageMonthlyWageEur || c.jobs?.unemploymentRate) && (
          <div className="fact-blocks">
            {c.jobs.averageMonthlyWageEur && (
              <Figure label="Средна брутна заплата на месец" item={c.jobs.averageMonthlyWageEur} />
            )}
            {c.jobs.unemploymentRate && <Figure label="Безработица" item={c.jobs.unemploymentRate} unit="%" />}
          </div>
        )}
      </section>
      <section className="panel">
        <h2>Транспорт</h2>
        <p className="city-text">{c.transport || 'Няма публикувани данни.'}</p>
        {c.transportSourceUrl && (
          <p className="fact-sources">
            <Source url={c.transportSourceUrl} />
          </p>
        )}
      </section>
      {!!c.life?.length && (
        <section className="panel">
          <h2>Животът в града</h2>
          <div className="fact-blocks cols-3">
            {c.life.map((l) => (
              <FactBlock key={l.category} label={upperFirst(l.category)} text={l.text} sources={[l.sourceUrl]} />
            ))}
          </div>
        </section>
      )}
      <section className="panel">
        <h2>Университети</h2>
        {c.universities.length ? (
          <ul className="place-list">
            {c.universities.map((u) => (
              <li key={u.code}>
                <Link to={`/universities/${u.code}`}>
                  {u.name}
                  <ArrowRight size={18} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Link to="/directions">Разгледай други възможности</Link>
        )}
      </section>
    </>
  );
}
