import { readableFormula } from '../../lib/formula';
import { Link, useParams } from 'react-router';
import { api } from '../../lib/api';
import { useQuery } from '../../lib/query';
import { useSession } from '../../lib/session';
import { MissingGrades } from '../../components/GradesForm';
import { InlineGrades } from '../../components/journey';
import { TargetButton, ColumnBadge } from '../../components/results';
import { AskPanel } from '../../components/AskPanel';
import { CompareButton } from '../../components/CompareButton';
import { ErrorBox, Forecast, PageHeading, Skeleton, Source } from '../../components/ui';
import { date, number } from '../../lib/format';
import { upperFirst } from '../../lib/text';
import { ArrowRight } from '../../components/icons';
import type { AdmissionStep, ProgrammeOverview } from '../../lib/types';

/** Сроковете: ред на стъпка (дата отляво, какво отдясно). Общите бележки и източникът са веднъж, не на всеки ред. */
export function AdmissionDates({ steps }: { steps: AdmissionStep[] }) {
  if (!steps.length) return <p>Няма публикувани срокове. Провери официалния сайт.</p>;
  const allReference = steps.every((s) => s.reference);
  const urls = [...new Set(steps.map((s) => s.url).filter(Boolean))];
  const oneSource = urls.length <= 1;
  return (
    <>
      {allReference && (
        <p className="admission-note">
          <span className="badge">По миналогодишни дати</span> Само за ориентир, провери новите на официалния сайт.
        </p>
      )}
      <ol className="admission-timeline">
        {steps.map((s, i) => (
          <li key={i}>
            <span className="admission-date">
              {s.start ? date(s.start) : 'Няма публикувана дата'}
              {s.end && s.end !== s.start ? ` – ${date(s.end)}` : ''}
            </span>
            <span className="admission-step">
              {s.title}
              {(!allReference && s.reference) || !oneSource ? (
                <span className="admission-step-meta">
                  {!allReference && s.reference && <span className="badge">По миналогодишни дати</span>}
                  {!oneSource && <Source url={s.url ?? undefined} />}
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ol>
      {oneSource && urls[0] && <Source url={urls[0]} />}
    </>
  );
}

/** Разлика спрямо предишна година със знак: „+0,85“, „−1,20“, „0,00“. */
const signed = (v: number) => (v > 0 ? `+${number(v)}` : v < 0 ? `−${number(-v)}` : number(0));

/**
 * „Как е било“: последната година е водещото число (с разликата спрямо предходната), а всички по-стари
 * години са в таблица под нея, от най-новата към най-старата. При една година остава само числото.
 */
export function MinimumHistory({ history, max }: { history: ProgrammeOverview['history']; max: number }) {
  const years = [...history].sort((a, b) => b.year - a.year);
  const [latest, ...older] = years;
  if (!latest) return null;
  const previous = (i: number) => years.slice(i + 1).find((h) => h.firstRoundMin != null);
  const before = previous(0);
  const change =
    latest.firstRoundMin != null && before?.firstRoundMin != null ? latest.firstRoundMin - before.firstRoundMin : null;
  const urls = [...new Set(older.map((h) => h.sourceUrl).filter(Boolean))];
  const sameSource = urls.length <= 1 && (!urls[0] || urls[0] === latest.sourceUrl);
  return (
    <>
      <dl className="fact-blocks history-facts">
        <div className="fact-block">
          <dt>Минимален бал {latest.year}, първо класиране</dt>
          <dd className="fact-value">
            {latest.firstRoundMin == null ? 'Няма данни' : number(latest.firstRoundMin)}
            {latest.firstRoundMin != null && <small> / {number(max)}</small>}
          </dd>
          {change != null && before && (
            <dd className="fact-lead">
              {change === 0
                ? `Същият като през ${before.year}.`
                : `С ${number(Math.abs(change))} т. ${change > 0 ? 'по-висок' : 'по-нисък'} от ${before.year}.`}
            </dd>
          )}
          {latest.paidMin != null && <dd className="fact-lead">Платено обучение: {number(latest.paidMin)}</dd>}
          {latest.sourceUrl && (
            <dd className="fact-sources">
              <Source url={latest.sourceUrl} />
            </dd>
          )}
        </div>
      </dl>
      {!!older.length && (
        <>
          <h3>Предишни години</h3>
          <div className="table-scroll history-scroll">
            <table className="history-table">
              <caption className="sr-only">Минимален бал по години, от най-новата</caption>
              <thead>
                <tr>
                  <th scope="col">Година</th>
                  <th scope="col">Първо класиране</th>
                  <th scope="col">Промяна</th>
                  {older.some((h) => h.paidMin != null) && <th scope="col">Платено</th>}
                  {!sameSource && (
                    <th scope="col">
                      <span className="sr-only">Източник</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {older.map((h, i) => {
                  const prev = previous(i + 1);
                  const diff =
                    h.firstRoundMin != null && prev?.firstRoundMin != null
                      ? h.firstRoundMin - prev.firstRoundMin
                      : null;
                  return (
                    <tr key={h.year}>
                      <th scope="row">{h.year}</th>
                      <td>
                        <strong>{h.firstRoundMin == null ? 'Няма данни' : number(h.firstRoundMin)}</strong>
                      </td>
                      <td className="history-change">
                        {diff != null && prev ? (
                          <>
                            {signed(diff)}
                            <span className="sr-only"> спрямо {prev.year}</span>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      {older.some((r) => r.paidMin != null) && <td>{h.paidMin == null ? '—' : number(h.paidMin)}</td>}
                      {!sameSource && <td>{h.sourceUrl && <Source url={h.sourceUrl}>Източник</Source>}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {sameSource && urls[0] && urls[0] !== latest.sourceUrl && <Source url={urls[0]} />}
        </>
      )}
    </>
  );
}

const credits = (v: number) => v.toLocaleString('bg-BG', { maximumFractionDigits: 2 });

export function ProgrammePage() {
  const { id = '' } = useParams();
  const { grades, setGrades, gender } = useSession();
  const detail = useQuery({
    queryKey: [`/api/programmes/${id}/overview`, grades, gender],
    queryFn: () => api<ProgrammeOverview>('POST', `/api/programmes/${id}/overview`, { grades, gender }),
    // Нови оценки (напр. след запис на профил) не празнят страницата: иначе се затваря и прозорецът
    // „Целта е запазена“. Само за същата специалност: друга не наследява чужди данни.
    keepPreviousFor: id,
  });
  if (detail.isPending) return <Skeleton />;
  if (!detail.data) return <ErrorBox error={detail.error} retry={() => void detail.refetch()} />;
  const { programme: p, you, history, curriculum, admission, university, city, direction } = detail.data;
  const max = p.maxBal ?? 36;
  return (
    <>
      <nav className="breadcrumb" aria-label="Път">
        <Link to="/directions?catalogue=1">Направления</Link>
        <span aria-hidden="true"> / </span>
        {direction ? (
          <Link to={`/directions/${direction.code}`}>{direction.name}</Link>
        ) : (
          <span>Без посочено направление</span>
        )}
      </nav>
      <PageHeading
        title={p.name}
        description={[university.name, city?.name ?? 'Няма данни за град', p.form].filter(Boolean).join(' · ')}
      >
        <div className="heading-actions">
          <TargetButton id={id} primary />
          <CompareButton kind="programme" id={id} />
        </div>
      </PageHeading>
      <ErrorBox error={detail.error} retry={() => void detail.refetch()} />
      {!you && p.computable && <InlineGrades reveal=".score-panel" />}
      {!p.computable && <p className="notice warning">Няма машинно изчислима формула. Виж изискванията за прием.</p>}
      {!!you?.missing.length && <MissingGrades groups={you.missing} grades={grades} onChange={setGrades} />}
      {/* Без всички нужни оценки балът не е изчислен: остава само формата за липсващите. */}
      {you && you.bal != null && (
        <section className="panel score-panel" aria-live="polite">
          <h2>Твоят бал</h2>
          <div className="hero-score">
            {number(you.bal)}
            <small> / {number(p.maxBal)}</small>
          </div>
          <ColumnBadge column={you.column} />
          {you.gapToIn != null && (
            <p>
              {you.gapToIn > 0
                ? `Не ти достигат ${number(you.gapToIn)} т.`
                : `Над минимума с ${number(-you.gapToIn)} т.`}
            </p>
          )}
          {you.breakdown.map((b, i) => (
            <div className="contribution" key={i}>
              <div>
                <span>{upperFirst(b.name)}</span>
                <strong>
                  {number(b.grade)} × {number(b.coef)} = {number(b.points)}
                </strong>
              </div>
              <meter
                min={0}
                max={max}
                value={Math.max(0, b.points)}
                aria-label={`${b.name}: ${number(b.points)} точки`}
              />
            </div>
          ))}
          {you.need.map((n) => (
            <p className="notice" key={n.key}>
              Какво ти трябва: поне <strong>{number(n.grade)}</strong> на {n.name}
            </p>
          ))}
          <Forecast url={p.source?.url} />
        </section>
      )}
      <section className="panel programme-section">
        <h2>Как е било</h2>
        {history.length ? <MinimumHistory history={history} max={max} /> : <p>Университетът не публикува минимуми.</p>}
        {!you && <Forecast url={p.source?.url} />}
      </section>
      <section className="panel programme-section">
        <h2>Какво ще учиш</h2>
        {curriculum ? (
          <>
            {curriculum.years != null && (
              <dl className="fact-blocks curriculum-facts">
                <div className="fact-block">
                  <dt>Продължителност</dt>
                  <dd className="fact-value">{String(curriculum.years).replace('.', ',')} години</dd>
                </div>
              </dl>
            )}
            <h3>Предмети в първи курс</h3>
            <ul className="reading-list curriculum-list">
              {curriculum.subjectsYear1.map((s, i) => (
                <li key={i}>
                  {s.name}
                  <small>
                    {s.semester != null ? `${s.semester}. семестър` : 'Семестърът не е посочен'}
                    {s.ects != null ? ` · ${credits(s.ects)} ${s.ects === 1 ? 'кредит' : 'кредита'}` : ''}
                  </small>
                </li>
              ))}
            </ul>
            <Source url={curriculum.sourceUrl ?? undefined} />
          </>
        ) : (
          <>
            <p>Учебният план не е публикуван.</p>
            <Source url={university.website ?? p.source?.url}>Провери в университета</Source>
          </>
        )}
      </section>
      <section className="panel programme-section">
        <h2>Прием</h2>
        <p>{admission.summary}</p>
        <ul className="admission-requirements">
          {admission.requirements.map((r, i) => (
            <li key={i}>
              <strong>{r.title}</strong>
              {r.detail && <p>{r.detail}</p>}
            </li>
          ))}
        </ul>
        <h3>Формула за бала</h3>
        <p className="admission-formula">
          {readableFormula(admission.formula?.expr) ??
            'Няма формула, която може да се представи автоматично. Виж правилата за прием.'}
        </p>
        {admission.formula?.text && (
          <details>
            <summary>Текстът от правилника</summary>
            <p>{admission.formula.text}</p>
          </details>
        )}
        <h3>Срокове</h3>
        <AdmissionDates steps={admission.steps} />
        <p className="admission-rules">
          <Source url={admission.sourceUrl ?? undefined}>Правила за прием</Source>
        </p>
      </section>
      <section className="panel">
        <h2>Животът там</h2>
        <ul className="place-list">
          <li>
            <Link to={`/universities/${university.code}`}>
              {university.name}
              <ArrowRight size={18} />
            </Link>
          </li>
          {city && (
            <li>
              <Link to={`/cities/${city.id}`}>
                Живот в {city.name}
                <ArrowRight size={18} />
              </Link>
            </li>
          )}
        </ul>
      </section>
      <AskPanel context={{ kind: 'programme', id }} label={`${p.name}, ${university.name}`} />
    </>
  );
}
