import { NextStepCard, nextSteps } from '../../components/journey';
import { Link } from 'react-router-dom';
import { useGet } from '../../lib/api';
import { useSession } from '../../lib/session';
import { asMatch, Results } from '../../components/results';
import { Empty, ErrorBox, PageHeading, Skeleton, Stat } from '../../components/ui';
import { Calendar, Compass, Sparkles } from '../../components/icons';
import { date } from '../../lib/format';
import type { Overview } from '../../lib/types';

export function DashboardPage() {
  const { user, flags } = useSession();
  const q = useGet<Overview>('/api/me/overview');
  return (
    <>
      <PageHeading
        eyebrow="Твоята посока"
        title={`Здравей, ${user?.name.split(' ')[0] ?? ''}.`}
        description="Всяка малка стъпка те приближава до твоя избор."
      >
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
            <NextStepCard step={q.data.next} days={q.data.countdown.daysToBelDzi} />
            <ol className="journey-steps">
              {q.data.steps.map((s) => (
                <li key={s.id}>
                  <Link to={nextSteps[s.id].to}>
                    {s.done ? '✓' : '○'} {s.title}
                  </Link>
                </li>
              ))}
            </ol>
            <div className="dashboard-top">
              <section className="countdown-panel">
                <Calendar size={28} />
                <div>
                  <p>ДЗИ по български език и литература</p>
                  <strong>
                    {q.data.countdown.daysToBelDzi}
                    <span>дни до изпита</span>
                  </strong>
                  <small>{date(q.data.countdown.belDzi)}</small>
                </div>
                <Link className="secondary" to="/dzi">
                  Моят план за БЕЛ
                </Link>
              </section>
              <Stat
                label="Запазени цели"
                value={q.data.profile.targets.length}
                note="До 20 специалности, които те вълнуват"
              />
            </div>
            <div className="section-line">
              <div>
                <h2>Твоите цели</h2>
                <p>Актуални според запазените ти оценки.</p>
              </div>
              <Link className="secondary" to="/calculator">
                Добави специалност
              </Link>
            </div>
            {q.data.profile.targets.length ? (
              <>
                <Results match={asMatch(q.data.targets.results, q.data.targets.margin)} />
                {q.data.targets.results.some((r) => r.error) && (
                  <div className="notice warning">
                    Някои цели вече не могат да се изчислят. Прегледай ги в профила си.
                  </div>
                )}
              </>
            ) : (
              <Empty title="Още нямаш цели. Добави от калкулатора.">
                <Link className="secondary" to="/calculator">
                  Разгледай възможностите
                </Link>
              </Empty>
            )}
            <section className="panel">
              <h2>Моята посока</h2>
              {q.data.profile.fit?.directions.map((d) => (
                <Link className="badge" key={d.code} to={`/directions/${d.code}`}>
                  {d.name}
                </Link>
              ))}
              <p>
                <Link className="secondary" to="/directions?result=1">
                  Виж университетите
                </Link>
              </p>
            </section>
            <div className="cards-grid feature-grid">
              {flags?.ai_interview && (
                <Link to="/interview" className="panel feature">
                  <Sparkles />
                  <h3>Коя посока е твоята?</h3>
                  <p>Кратък разговор за интересите ти.</p>
                </Link>
              )}
              <Link to="/second-dzi" className="panel feature">
                <Compass />
                <h3>Избери втори ДЗИ</h3>
                <p>Виж кой предмет отваря повече възможности.</p>
              </Link>
              <Link to="/calendar" className="panel feature">
                <Calendar />
                <h3>Важните дати</h3>
                <p>Следващият ДЗИ е на {date(q.data.countdown.secondDzi)}.</p>
              </Link>
            </div>
          </>
        )
      )}
    </>
  );
}
