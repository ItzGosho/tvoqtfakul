import { readableFormula } from '../../lib/formula';
import { Link, useParams } from 'react-router-dom';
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

const credits = (v: number) => v.toLocaleString('bg-BG', { maximumFractionDigits: 2 });

export function ProgrammePage() {
  const { id = '' } = useParams();
  const { grades, setGrades, gender } = useSession();
  const detail = useQuery({
    queryKey: [`/api/programmes/${id}/overview`, grades, gender],
    queryFn: () => api<ProgrammeOverview>('POST', `/api/programmes/${id}/overview`, { grades, gender }),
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
        {history.length ? (
          <dl className="fact-blocks history-facts">
            {history.map((h) => (
              <div className="fact-block" key={h.year}>
                <dt>Минимален бал {h.year}, първо класиране</dt>
                <dd className="fact-value">
                  {h.firstRoundMin == null ? 'Няма данни' : number(h.firstRoundMin)}
                  {h.firstRoundMin != null && <small> / {number(max)}</small>}
                </dd>
                {h.paidMin != null && <dd className="fact-lead">Платено обучение: {number(h.paidMin)}</dd>}
                {h.sourceUrl && (
                  <dd className="fact-sources">
                    <Source url={h.sourceUrl} />
                  </dd>
                )}
              </div>
            ))}
          </dl>
        ) : (
          <p>Университетът не публикува минимуми.</p>
        )}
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
