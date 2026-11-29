import { useState } from 'react';
import { PrepNav } from '../../components/PrepNav';
import { useGet } from '../../lib/api';
import { ErrorBox, Field, PageHeading, Skeleton, Source } from '../../components/ui';
import { FactBlock } from '../../components/facts';
import { date } from '../../lib/format';
import type { EssayCriteria, Plan } from '../../lib/types';

interface Dzi {
  dates: {
    belDzi: string;
    secondDzi: string;
    daysToBelDzi: number;
    daysToSecondDzi: number;
    application: string | null;
    sourceUrl: string;
  };
  subjects: Record<
    string,
    {
      name: string;
      programme_doc_url?: string;
      profiled_programme_doc_url?: string;
      variants: Record<
        string,
        { duration_minutes: number | null; tasks_total: number | null; programme_doc_url: string }
      >;
    }
  >;
}

const PHASES = [
  { kind: 'learn', title: 'Преговор и упражнения', hint: 'Всяка седмица една-две теми и задачи от изпитния формат.' },
  { kind: 'mock', title: 'Пробни изпити', hint: 'Цял изпит с минала матура при реално време.' },
  { kind: 'final', title: 'Финален преговор', hint: 'Последната седмица преди изпита.' },
] as const;

export function DziPage() {
  const q = useGet<Dzi>('/api/dzi');
  const [hours, setHours] = useState(4);
  const plan = useGet<Plan>(`/api/bel/plan?hoursPerWeek=${hours}`);
  return (
    <>
      <PageHeading
        title="Подготви се за ДЗИ"
        description="Важните дати, официалните програми и седмичен план за БЕЛ."
      />
      <PrepNav />
      <ErrorBox error={q.error} />
      {q.isPending ? (
        <Skeleton />
      ) : (
        q.data && (
          <>
            <section className="dzi-dates" aria-labelledby="dzi-dates-title">
              <h2 id="dzi-dates-title">Колко остава</h2>
              <div className="fact-blocks">
                <FactBlock
                  label="ДЗИ по БЕЛ"
                  value={`${q.data.dates.daysToBelDzi} дни`}
                  text={date(q.data.dates.belDzi)}
                />
                <FactBlock
                  label="Втори ДЗИ"
                  value={`${q.data.dates.daysToSecondDzi} дни`}
                  text={date(q.data.dates.secondDzi)}
                />
              </div>
              <Source url={q.data.dates.sourceUrl}>Заповед за датите</Source>
            </section>
            <details className="panel dzi-subjects">
              <summary>Формат и програми по предмети</summary>
              {Object.entries(q.data.subjects).map(([key, s]) => (
                <details className="subject-row" key={key}>
                  <summary>{s.name}</summary>
                  {s.programme_doc_url && <Source url={s.programme_doc_url}>Официална програма</Source>}
                  {s.profiled_programme_doc_url && (
                    <Source url={s.profiled_programme_doc_url}>Профилирана подготовка</Source>
                  )}
                  {Object.entries(s.variants ?? {}).map(([variant, v]) => (
                    <div className="list-row" key={variant}>
                      <div>
                        <h3>{variant}</h3>
                        <p>
                          {v.duration_minutes ? `${v.duration_minutes} минути` : 'Продължителност: няма данни'} ·{' '}
                          {v.tasks_total ?? '—'} задачи
                        </p>
                      </div>
                      <Source url={v.programme_doc_url}>Програма на МОН</Source>
                    </div>
                  ))}
                </details>
              ))}
            </details>
          </>
        )
      )}
      <div className="section-line plan-head">
        <div>
          <h2>Твоят седмичен план по БЕЛ</h2>
          <p>Редовната подготовка прави разликата.</p>
        </div>
        <Field label="Часове седмично">
          {(id) => (
            <select id={id} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
              {[2, 3, 4, 6, 8, 10, 15, 20].map((n) => (
                <option key={n} value={n}>
                  {n} часа
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <ErrorBox error={plan.error} />
      {plan.isPending ? (
        <Skeleton />
      ) : (
        plan.data && (
          <>
            {plan.data.note && <p className="notice">{plan.data.note}</p>}
            <div className="plan-phases">
              {PHASES.map(({ kind, title, hint }) => {
                const weeks = (plan.data?.weeks ?? []).filter((w) => w.kind === kind);
                if (!weeks.length) return null;
                const first = weeks[0]!;
                const last = weeks[weeks.length - 1]!;
                return (
                  <section className="panel plan-phase" key={kind}>
                    <header className="plan-phase-head">
                      <div>
                        <h2>{title}</h2>
                        <p className="muted">{hint}</p>
                      </div>
                      <p className="plan-phase-meta">
                        {weeks.length === 1 ? `Седмица ${first.week}` : `Седмици ${first.week}–${last.week}`} ·{' '}
                        {date(first.start)} · {weeks.reduce((n, w) => n + w.hours, 0)} часа
                      </p>
                    </header>
                    <ol className="plan-rows">
                      {weeks.map((w) => (
                        <li key={w.week}>
                          <details className="plan-row" open={w.week === 1}>
                            <summary>
                              <span className="week-number">{w.week}</span>
                              <span className="plan-row-focus">{w.focus.join(' · ') || title}</span>
                              <small className="muted">{date(w.start)}</small>
                            </summary>
                            <ul className="week-content">
                              {w.tasks.map((t) => (
                                <li key={t}>{t}</li>
                              ))}
                            </ul>
                          </details>
                        </li>
                      ))}
                    </ol>
                  </section>
                );
              })}
            </div>
            <EssayCriteriaPanel c={plan.data.essayCriteria} />
            <section className="panel">
              <h2>Минали изпити за подготовка</h2>
              {plan.data.pastPapers.map((p, i) => (
                <div className="list-row" key={i}>
                  <span>
                    {p.year} · {p.session === 'May' ? 'май' : 'август'}
                  </span>
                  <div className="actions">
                    <Source url={p.url}>Изпит</Source>
                    {p.keyUrl && <Source url={p.keyUrl}>Отговори</Source>}
                  </div>
                </div>
              ))}
              <Source url={plan.data.sources.programme}>Официална програма по БЕЛ</Source>
            </section>
          </>
        )
      )}
    </>
  );
}

/** Как се оценява задача 41: ученикът проверява съчинението си точка по точка. */
function EssayCriteriaPanel({ c }: { c: EssayCriteria }) {
  const [i, setI] = useState(0);
  const t = c.types[i]!;
  return (
    <section className="panel essay-criteria">
      <h2>Как се оценява съчинението</h2>
      <p className="muted">{c.task}</p>
      <div className="segmented" role="group" aria-label="Вид на текста">
        {c.types.map((x, k) => (
          <button key={x.name} className="secondary" aria-pressed={k === i} onClick={() => setI(k)}>
            {x.name}
          </button>
        ))}
      </div>
      <div className="essay-criteria-groups">
        {t.groups.map((g) => (
          <div className="essay-criteria-group" key={g.name}>
            <h3>
              {g.name} <span className="essay-points">{g.points} т.</span>
            </h3>
            <ul>
              {g.items.map((it) => (
                <li key={it.text}>
                  <span>{it.text}</span>
                  <span className="essay-points">0–{it.max}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="essay-total">
        Общо: <strong>{c.maxPoints} точки</strong> от 100 на изпита. Като напишеш пробно съчинение, мини през всеки ред
        и си дай точки честно.
      </p>
      <p>
        <small className="muted">{c.note}</small>
      </p>
      <div className="actions">
        <Source url={c.sourceUrl}>ДЗИ май 2026, задача 41</Source>
        <Source url={c.parametersUrl}>Параметри на изпита (МОН)</Source>
      </div>
    </section>
  );
}
