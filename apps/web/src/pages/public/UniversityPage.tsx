import { Link, useParams } from 'react-router-dom';
import { useGet, api } from '../../lib/api';
import { useQuery } from '../../lib/query';
import { useSession } from '../../lib/session';
import { ProgrammeRow, UniversityMissingGrades } from '../../components/UniversityProgrammes';
import { ErrorBox, Forecast, PageHeading, Skeleton, Source } from '../../components/ui';
import { FactBlock, YesNo } from '../../components/facts';
import { upperFirst } from '../../lib/text';
import { InlineGrades } from '../../components/journey';
import { AdmissionDates } from './ProgrammePage';
import type { Assessment, UniversityDetail } from '../../lib/types';
import { AskPanel } from '../../components/AskPanel';
import { date } from '../../lib/format';
const euro = (v: number) => v.toLocaleString('bg-BG', { maximumFractionDigits: 2 });

// Пропуските в данните са записани за нас („fees 4.5 и 5.4: …“); на ученика показваме само текста.
const gapText = (g: string) => upperFirst(g.replace(/^[a-zA-Z][\w.]*(?: [\d.]+(?: и [\d.]+)?)?:\s+/u, ''));

/** Основните факти са видими (етикет → число → изречение → източник), подробностите са сгънати. */
function Facts({ u }: { u: UniversityDetail }) {
  const a = u.amenities;
  const dp = a?.dormPrices;
  const life = a?.studentLife;
  const plan = a?.workAndStudy?.individualPlan;
  const dormValue =
    dp && dp.min != null ? (
      <>
        {euro(dp.min)}
        {dp.max != null && dp.max !== dp.min ? `–${euro(dp.max)}` : ''}{' '}
        {dp.currency === 'EUR' ? '€' : (dp.currency ?? '')}
        <small>
          {' '}
          на {dp.per ?? 'месец'}
          {dp.year ? `, ${dp.year}` : ''}
        </small>
      </>
    ) : u.dorms?.available === true ? (
      'Има общежития'
    ) : u.dorms?.available === false ? (
      'Няма собствени общежития'
    ) : (
      'Няма данни за общежития'
    );
  return (
    <section className="panel place-facts">
      <h2>Удобства и условия</h2>
      {a?.checkedAt && (
        <p className="place-checked">Проверено на {date(a.checkedAt)} Само факти от официални източници.</p>
      )}
      <div className="fact-blocks">
        <FactBlock
          label="Общежития"
          value={dormValue}
          text={u.dorms?.summary}
          more={[
            { title: 'Цена', text: dp?.note },
            { title: 'Кой може да кандидатства', text: u.dorms?.eligibility },
            { title: 'Как се кандидатства', text: u.dorms?.howToApply },
          ]}
          sources={[...(u.dorms?.sourceUrls ?? []), dp?.sourceUrl]}
        />
        <FactBlock label="Такси" text={a?.fees?.summary} sources={[a?.fees?.sourceUrl]} />
        <FactBlock label="Стипендии" text={a?.scholarships?.summary} sources={[a?.scholarships?.sourceUrl]} />
        <FactBlock
          label="Работа и учене"
          value={u.workStudy?.forms.length ? upperFirst(u.workStudy.forms.join(' · ')) : undefined}
          text={u.workStudy?.summary || (u.workStudy ? null : 'Няма публикувани данни.')}
          more={[{ title: 'Индивидуален план', text: plan?.summary }]}
          sources={[...(u.workStudy?.sourceUrls ?? []), plan?.sourceUrl]}
        />
        {a?.erasmus?.summary && (
          <FactBlock
            label="Еразъм+"
            value={a.erasmus.available != null && <YesNo value={a.erasmus.available} />}
            text={a.erasmus.summary}
            sources={[a.erasmus.sourceUrl]}
          />
        )}
        {a?.careerCenter?.summary && (
          <FactBlock
            label="Кариерен център"
            value={a.careerCenter.available != null && <YesNo value={a.careerCenter.available} />}
            text={a.careerCenter.summary}
            sources={[a.careerCenter.sourceUrl]}
          />
        )}
        <FactBlock
          label="Студентски живот"
          text={life ? [life.sport, life.clubs, life.canteen].filter(Boolean).join(' ') : null}
          sources={[life?.sourceUrl]}
        />
        <FactBlock label="Достъпност" text={a?.accessibility?.summary} sources={[a?.accessibility?.sourceUrl]} />
      </div>
      {!!a?.gaps.length && (
        <details className="reading-disclosure compact-disclosure place-gaps">
          <summary>Какво още не сме намерили ({a.gaps.length})</summary>
          <ul className="fact-points">
            {a.gaps.map((g) => (
              <li key={g}>{gapText(g)}</li>
            ))}
          </ul>
        </details>
      )}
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
      <Facts u={u} />
      <section className="panel place-admission">
        <h2>Прием</h2>
        {u.contact && (
          <p>
            <span className="muted">Официален контакт: </span>
            {u.contact.email && (
              <>
                <a href={`mailto:${u.contact.email}`}>{u.contact.email}</a>
                {' · '}
              </>
            )}
            {u.contact.phone && <>{u.contact.phone} · </>}
            {u.contact.url && <Source url={u.contact.url}>Страница за прием</Source>}
          </p>
        )}
        <details className="reading-disclosure compact-disclosure">
          <summary>Срокове{u.calendar.length ? ` (${u.calendar.length})` : ''}</summary>
          <AdmissionDates steps={u.calendar} />
        </details>
      </section>
      <AskPanel context={{ kind: 'university', id: u.code }} label={u.name} />
      <h2 className="university-programmes-title">Специалности</h2>
      <InlineGrades collapsible />
      <ErrorBox error={scores.error} retry={() => void scores.refetch()} />
      {scores.isFetching && <p role="status">Изчисляваме баловете…</p>}
      <UniversityMissingGrades name={u.name} rows={scores.data ?? []} />
      <p className="catalogue-count">{ids.length} специалности · Разгъни направление, за да ги видиш.</p>
      <div className="programme-groups">
        {u.directions.map((d) => (
          <details className="programme-group" key={d.code ?? 'other'}>
            <summary>
              {d.name} <span className="catalogue-total">{d.programmes.length}</span>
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
      </div>
      {!u.directions.length && (
        <p>
          Няма добавени специалности. <Link to="/directions">Избери друго направление</Link>
        </p>
      )}
      <Forecast />
    </>
  );
}
