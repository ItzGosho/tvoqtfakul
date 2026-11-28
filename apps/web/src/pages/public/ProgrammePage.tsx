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
import type { AdmissionStep, ProgrammeOverview } from '../../lib/types';

export function AdmissionDates({ steps }: { steps: AdmissionStep[] }) {
  return steps.length ? (
    <ol className="admission-timeline">
      {steps.map((s, i) => (
        <li key={i}>
          <strong>{s.title}</strong>
          <p>
            {s.start ? date(s.start) : 'Няма публикувана дата'}
            {s.end && s.end !== s.start ? ` – ${date(s.end)}` : ''}
          </p>
          {s.reference && <span className="badge">По миналогодишни дати</span>}
          <Source url={s.url ?? undefined} />
        </li>
      ))}
    </ol>
  ) : (
    <p>Няма публикувани срокове. Провери официалния сайт.</p>
  );
}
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
      <Link className="breadcrumb" to={direction ? `/directions/${direction.code}` : '/directions?catalogue=1'}>
        Направления / {direction?.name ?? 'Специалности'}
      </Link>
      <PageHeading
        title={p.name}
        eyebrow={`${university.name} · ${city?.name ?? 'Няма данни за град'}`}
        description={`${direction?.name ?? 'Без посочено направление'} · ${p.form ?? ''}`}
      >
        <TargetButton id={id} primary />
        <CompareButton kind="programme" id={id} />
      </PageHeading>
      <ErrorBox error={detail.error} retry={() => void detail.refetch()} />
      {!you && p.computable && <InlineGrades reveal=".score-panel" />}
      {!p.computable && <p className="notice warning">Няма машинно изчислима формула. Виж изискванията за прием.</p>}
      {!!you?.missing.length && <MissingGrades groups={you.missing} grades={grades} onChange={setGrades} />}
      {you && (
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
                <span>{b.name}</span>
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
      <section className="panel">
        <h2>Как е било</h2>
        {history.length ? (
          <>
            <svg
              className="history-chart"
              viewBox={`0 0 ${Math.max(history.length * 100, 200)} 160`}
              role="img"
              aria-label="Минимални балове по години, подробности в таблицата"
            >
              {history.map((h, i) => (
                <g key={h.year}>
                  <rect
                    x={i * 100 + 20}
                    y={120 - ((h.firstRoundMin ?? 0) / max) * 90}
                    width="50"
                    height={((h.firstRoundMin ?? 0) / max) * 90}
                  />
                  <text x={i * 100 + 45} y="145" textAnchor="middle">
                    {h.year}
                  </text>
                  <text x={i * 100 + 45} y="20" textAnchor="middle">
                    {number(h.firstRoundMin)}
                  </text>
                </g>
              ))}
            </svg>
            <details>
              <summary>Покажи таблицата</summary>
              <div className="table-scroll" tabIndex={0} role="region" aria-label="Таблица (може да се скролва)">
                <table>
                  <thead>
                    <tr>
                      <th>Година</th>
                      <th>Първо класиране</th>
                      <th>Платено</th>
                      <th>Източник</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((h) => (
                      <tr key={h.year}>
                        <td>{h.year}</td>
                        <td>{h.firstRoundMin == null ? 'Няма данни' : number(h.firstRoundMin)}</td>
                        <td>{h.paidMin == null ? 'Няма данни' : number(h.paidMin)}</td>
                        <td>
                          <Source url={h.sourceUrl ?? undefined} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        ) : (
          <p>Университетът не публикува минимуми.</p>
        )}
        <Forecast url={p.source?.url} />
      </section>
      <section className="panel">
        <h2>Какво ще учиш</h2>
        {curriculum ? (
          <>
            <p>
              {curriculum.years ? `${String(curriculum.years).replace('.', ',')} години · ` : ''}Предмети в първи курс
            </p>
            <ul>
              {curriculum.subjectsYear1.map((s, i) => (
                <li key={i}>
                  {s.name}
                  {s.semester != null ? ` · ${s.semester}. семестър` : ' · Семестърът не е посочен'}
                  {s.ects != null ? ` · ${number(s.ects)} кредита` : ''}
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
      <section className="panel">
        <h2>Прием</h2>
        <p>{admission.summary}</p>
        <ul>
          {admission.requirements.map((r, i) => (
            <li key={i}>
              <strong>{r.title}</strong>
              {r.detail && <p>{r.detail}</p>}
            </li>
          ))}
        </ul>
        <h3>Формула за бала</h3>
        <p>
          {readableFormula(admission.formula?.expr) ??
            'Няма формула, която може да се представи автоматично. Виж правилата за прием.'}
        </p>
        {admission.formula?.text && (
          <details>
            <summary>Текстът от правилника</summary>
            <p>{admission.formula.text}</p>
          </details>
        )}
        <AdmissionDates steps={admission.steps} />
        <Source url={admission.sourceUrl ?? undefined}>Правила за прием</Source>
      </section>
      <section className="panel">
        <h2>Животът там</h2>
        <div className="actions">
          <Link className="secondary" to={`/universities/${university.code}`}>
            {university.name}
          </Link>
          {city && (
            <Link className="secondary" to={`/cities/${city.id}`}>
              Живот в {city.name}
            </Link>
          )}
        </div>
      </section>
      <AskPanel context={{ kind: 'programme', id }} label={`${p.name}, ${university.name}`} />
    </>
  );
}
