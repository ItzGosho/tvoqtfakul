import { NextStepCard, nextSteps } from '../../components/journey';
import { Link } from 'react-router-dom';
import { useGet } from '../../lib/api';
import { useSession } from '../../lib/session';
import { asMatch, Results } from '../../components/results';
import { Empty, ErrorBox, PageHeading, Skeleton } from '../../components/ui';
import { Check } from '../../components/icons';
import { date } from '../../lib/format';
import type { Overview } from '../../lib/types';

const days = (n: number) => `${n.toLocaleString('bg-BG')} ${n === 1 ? 'ден' : 'дни'}`;

export function DashboardPage() {
  const { flags } = useSession();
  const q = useGet<Overview>('/api/me/overview');
  return (
    <>
      <PageHeading title="Моите цели" description="Шансовете ти по запазените оценки и какво да направиш след това.">
        <Link className="secondary" to="/profile">
          Редактирай оценките
        </Link>
      </PageHeading>
      <ErrorBox error={q.error} retry={() => void q.refetch()} />
      {q.isPending ? (
        <Skeleton />
      ) : (
        q.data && (
          <>
            <NextStepCard step={q.data.next}>
              <ol className="journey-steps" aria-label="Твоят път">
                {q.data.steps.map((s) => (
                  <li key={s.id} className={s.done ? 'done' : undefined}>
                    <span className="journey-mark" aria-hidden="true">
                      {s.done && <Check size={14} />}
                    </span>
                    <Link to={nextSteps[s.id].to}>{s.title}</Link>
                    <span className="sr-only">{s.done ? ' (готово)' : ' (предстои)'}</span>
                  </li>
                ))}
              </ol>
            </NextStepCard>
            <dl className="fact-blocks cols-3 dashboard-facts">
              <div className="fact-block">
                <dt>ДЗИ по български език и литература</dt>
                <dd className="fact-value">{days(q.data.countdown.daysToBelDzi)}</dd>
                <dd className="fact-lead">{date(q.data.countdown.belDzi)}</dd>
                <dd>
                  <Link to="/dzi">Моят план за БЕЛ</Link>
                </dd>
              </div>
              <div className="fact-block">
                <dt>Втори ДЗИ</dt>
                <dd className="fact-value">{days(q.data.countdown.daysToSecondDzi)}</dd>
                <dd className="fact-lead">{date(q.data.countdown.secondDzi)}</dd>
                <dd className="fact-foot">
                  <Link to="/second-dzi">Избери предмет</Link>
                  <Link to="/calendar">Всички дати</Link>
                </dd>
              </div>
              <div className="fact-block">
                <dt>Запазени цели</dt>
                <dd className="fact-value">
                  {q.data.profile.targets.length} <small>от 20</small>
                </dd>
                <dd className="fact-lead">Специалностите, които следиш</dd>
                <dd>
                  <Link to="/calculator">Добави специалност</Link>
                </dd>
              </div>
            </dl>
            <section className="dashboard-section">
              <h2>Твоите цели</h2>
              {q.data.profile.targets.length ? (
                <>
                  <p className="lede">Шансовете са по оценките, запазени в профила ти.</p>
                  <Results match={asMatch(q.data.targets.results, q.data.targets.margin)} />
                  {q.data.targets.results.some((r) => r.error) && (
                    <div className="notice warning">
                      Някои цели вече не могат да се изчислят. Прегледай ги в профила си.
                    </div>
                  )}
                </>
              ) : (
                <Empty title="Още нямаш цели">
                  <p>Запази специалност от калкулатора или от страницата ѝ и шансовете ти ще се появят тук.</p>
                  <Link className="secondary" to="/calculator">
                    Към калкулатора
                  </Link>
                </Empty>
              )}
            </section>
            {!!q.data.profile.fit?.directions.length && (
              <section className="dashboard-section">
                <h2>Моята посока</h2>
                <ul className="fit-list">
                  {q.data.profile.fit.directions.map((d) => (
                    <li key={d.code}>
                      <Link to={`/directions/${d.code}`}>{d.name}</Link>
                      {d.why && <p>{d.why}</p>}
                    </li>
                  ))}
                </ul>
                <div className="actions">
                  <Link className="secondary" to="/directions?result=1">
                    Виж университетите
                  </Link>
                  {flags?.ai_interview && (
                    <Link className="text-button" to="/interview">
                      Нов разговор с ИИ
                    </Link>
                  )}
                </div>
              </section>
            )}
          </>
        )
      )}
    </>
  );
}
