// „Какво представлява“: профил на направлението, „Къде се учи“ с удобствата на университетите,
// учебни планове за 1-ви курс и показатели от РСВУ. Всичко с източник и дата на проверка.
import { BookOpen, Calendar, CheckCircle, AlertCircle } from '../../components/icons';
import { Link, useParams } from 'react-router-dom';
import { useGet } from '../../lib/api';
import { date, subjects, unis } from '../../lib/format';
import { AskPanel } from '../../components/AskPanel';
import { CompareButton } from '../../components/CompareButton';
import { Fee, YesNo, years } from '../../components/facts';
import { ErrorBox, PageHeading, Skeleton, Source } from '../../components/ui';
import type { DirectionProfile, WhereToStudy } from '../../lib/types';

interface DirectionDetail {
  code: string;
  name: string;
  areaName: string;
  profile: DirectionProfile | null;
  note: string | null;
  whereToStudy: WhereToStudy[];
  abroad: { available: boolean; note: string };
  curricula: {
    uni: string;
    programme: string;
    years?: number;
    subjects_year1?: { name: string; semester: number; ects: number | null; type: string }[];
    url?: string;
  }[];
  rsvu: { indicator: string; value: string; unit: string; edition: string; uni: string; source_url: string }[];
}

// Учебните планове са с дълги кодове на университетите; имената са в `unis` с кратките.
const CURRICULUM_UNI: Record<string, string> = {
  'IUE-VARNA': 'IUV',
  'MU-PLOVDIV': 'MUP',
  'MU-SOFIA': 'MUS',
  'TU-SOFIA': 'TUS',
  'TU-VARNA': 'TUV',
};

function Profile({ p }: { p: DirectionProfile }) {
  return (
    <>
      <section className="panel direction-profile">
        <p className="lede">{p.summary}</p>
        <div className="facts-grid">
          <div>
            <span className="eyebrow">
              <Calendar size={18} /> Колко години
            </span>
            <strong>{years(p.years)}</strong>
            {p.years.note && (
              <details className="reading-disclosure compact-disclosure">
                <summary>За продължителността</summary>
                <small>{p.years.note}</small>
              </details>
            )}
          </div>
          {!!p.schoolSubjects.length && (
            <div>
              <span className="eyebrow">
                <BookOpen size={18} /> Близки училищни предмети
              </span>
              <strong>{p.schoolSubjects.map((s) => subjects[s] ?? s).join(', ')}</strong>
            </div>
          )}
        </div>
      </section>
      <section className="panel direction-section" id="study" tabIndex={-1}>
        <h2>Какво се учи</h2>
        <ul className="reading-list study-topics">
          {p.whatYouStudy.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </section>
      <section className="panel direction-section" id="work" tabIndex={-1}>
        <h2>Какво се работи после</h2>
        <ul className="reading-list career-topics">
          {p.careers.map((c) => (
            <li key={c.title}>
              {c.title}
              {c.nkpd && <small className="muted">НКПД {c.nkpd}</small>}
            </li>
          ))}
        </ul>
        {p.employment.length ? (
          <details className="reading-disclosure employment-details">
            <summary>Реализация (Рейтингова система на висшите училища)</summary>
            {p.employment.map((e, i) => (
              <div className="list-row" key={i}>
                <div>
                  <strong>{e.indicator}</strong>
                  {e.year && <p>{e.year}</p>}
                  {e.sourceUrl && <Source url={e.sourceUrl} />}
                </div>
                <strong>
                  {e.value} {e.unit}
                </strong>
              </div>
            ))}
          </details>
        ) : (
          <p className="muted">Няма публикувани данни за безработица и доход за това направление.</p>
        )}
      </section>
      <section className="panel fit-panel direction-section" id="fit" tabIndex={-1}>
        <h2>Подходящо ли е за теб?</h2>
        <p className="muted fit-label">({p.fitLabel})</p>
        <div className="fit-columns">
          <div>
            <h3>
              <CheckCircle size={20} />
              Може да ти хареса, ако…
            </h3>
            <ul>
              {p.goodFit.map((g) => (
                <li key={g.text}>
                  {g.text}
                  <details className="reading-disclosure compact-disclosure">
                    <summary>Основание</summary>
                    <small className="muted fit-basis">{g.basis}</small>
                  </details>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3>
              <AlertCircle size={20} />
              Може да не ти хареса, ако…
            </h3>
            <ul>
              {p.mayNotLike.map((g) => (
                <li key={g.text}>
                  {g.text}
                  <details className="reading-disclosure compact-disclosure">
                    <summary>Основание</summary>
                    <small className="muted fit-basis">{g.basis}</small>
                  </details>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}

function WhereTable({ rows, code }: { rows: WhereToStudy[]; code: string }) {
  return (
    <section className="panel where-section direction-section" id="where" tabIndex={-1}>
      <h2>Къде се учи</h2>
      <div
        className="table-scroll where-scroll"
        tabIndex={0}
        role="region"
        aria-label="Къде се учи (може да се скролва)"
      >
        <table className="where-table" role="table">
          <thead>
            <tr>
              <th scope="col">Университет</th>
              <th scope="col">Специалности</th>
              <th scope="col">Годишна такса</th>
              <th scope="col">Общежитие</th>
              <th scope="col">Учене и работа</th>
              <th scope="col">Еразъм+</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.uni} role="row">
                <th scope="row" role="rowheader">
                  <Link to={`/universities/${r.uni}`}>{r.uniName}</Link>
                  <small>{r.city}</small>
                </th>
                <td role="cell">
                  <span className="where-label" aria-hidden="true">
                    Специалности
                  </span>
                  <ul className="plain">
                    {r.programmes.slice(0, 2).map((p) => (
                      <li key={p.id}>
                        <Link to={`/programmes/${p.id}`}>{p.name}</Link> <small>{p.form}</small>
                      </li>
                    ))}
                  </ul>
                  {r.programmes.length > 2 && (
                    <details className="reading-disclosure compact-disclosure">
                      <summary>
                        Още {r.programmes.length - 2} {r.programmes.length - 2 === 1 ? 'специалност' : 'специалности'}
                      </summary>
                      <ul className="plain">
                        {r.programmes.slice(2).map((p) => (
                          <li key={p.id}>
                            <Link to={`/programmes/${p.id}`}>{p.name}</Link> <small>{p.form}</small>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </td>
                <td role="cell">
                  <span className="where-label" aria-hidden="true">
                    Годишна такса
                  </span>
                  <Fee fee={r.amenities.fee} />
                </td>
                <td role="cell">
                  <span className="where-label" aria-hidden="true">
                    Общежитие
                  </span>
                  <YesNo value={r.amenities.dorms} />
                  {r.amenities.dormPrice && (
                    <small>
                      {' '}
                      {r.amenities.dormPrice.min}
                      {r.amenities.dormPrice.max && r.amenities.dormPrice.max !== r.amenities.dormPrice.min
                        ? `–${r.amenities.dormPrice.max}`
                        : ''}{' '}
                      {r.amenities.dormPrice.currency === 'EUR' ? '€' : r.amenities.dormPrice.currency} /{' '}
                      {r.amenities.dormPrice.per ?? 'месец'}
                      {r.amenities.dormPrice.year && ` (${r.amenities.dormPrice.year})`}
                    </small>
                  )}
                </td>
                <td role="cell">
                  <span className="where-label" aria-hidden="true">
                    Учене и работа
                  </span>
                  {r.amenities.forms.join(', ') || '—'}
                  <small>
                    {' '}
                    Индивидуален план: <YesNo value={r.amenities.individualPlan} />
                  </small>
                </td>
                <td role="cell">
                  <span className="where-label" aria-hidden="true">
                    Еразъм+
                  </span>
                  <YesNo value={r.amenities.erasmus} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted">
        Само факти от сайтовете на университетите и решението на Министерския съвет за таксите. Подробности и източници
        има на страницата на всеки университет. <Link to={`/calculator?direction=${code}`}>Виж шансовете си →</Link>
      </p>
    </section>
  );
}

export function DirectionPage() {
  const { code = '' } = useParams();
  const q = useGet<DirectionDetail>(`/api/directions/${code}`);
  if (q.isPending) return <Skeleton />;
  if (!q.data) return <ErrorBox error={q.error} />;
  const d = q.data;
  return (
    <>
      <nav className="breadcrumb" aria-label="Път">
        <Link to="/directions?catalogue=1">Направления</Link>
        <span aria-hidden="true"> / </span>
        <span>
          {d.areaName} · {d.code}
        </span>
      </nav>
      <PageHeading title={d.name} description="Какво представлява, какво се учи и къде.">
        {!d.note && <CompareButton kind="direction" id={d.code} />}
      </PageHeading>
      {(d.profile || !!d.whereToStudy.length) && (
        <nav className="direction-nav" aria-label="В това направление">
          {d.profile && (
            <>
              <a href="#study">Какво се учи</a>
              <a href="#work">Работа</a>
              <a href="#fit">За кого</a>
            </>
          )}
          {!!d.whereToStudy.length && <a href="#where">Къде се учи</a>}
          <a href="#ask">Попитай</a>
          {!!d.curricula.length && <a href="#curricula">Учебни планове</a>}
        </nav>
      )}
      {d.note && <p className="notice">{d.note}</p>}
      {d.profile ? (
        <Profile p={d.profile} />
      ) : (
        <section className="panel direction-pending">
          <h2>Описанието на това направление още се подготвя</h2>
          <p className="muted">
            Междувременно попитай по-долу или <Link to="/directions?catalogue=1">разгледай другите направления</Link>.
          </p>
        </section>
      )}
      {!!d.whereToStudy.length && <WhereTable rows={d.whereToStudy} code={d.code} />}
      <section className="panel">
        <h2>В чужбина</h2>
        <p className="muted">{d.abroad.note}</p>
      </section>
      <div id="ask" className="direction-section" tabIndex={-1}>
        <AskPanel context={{ kind: 'direction', id: d.code }} label={d.name} />
      </div>
      {!!d.curricula.length && (
        <section className="panel direction-section curricula" id="curricula" tabIndex={-1}>
          <h2>Учебни планове за първа година</h2>
          {d.curricula.map((c, i) => (
            <details className="reading-disclosure curriculum-disclosure" key={i}>
              <summary>
                <span>{c.programme}</span>
                <small>{unis[CURRICULUM_UNI[c.uni] ?? c.uni] ?? c.uni}</small>
              </summary>
              {c.subjects_year1?.length ? (
                <div className="table-scroll" tabIndex={0} role="region" aria-label="Таблица (може да се скролва)">
                  <table>
                    <thead>
                      <tr>
                        <th>Предмет</th>
                        <th>Семестър</th>
                        <th>Кредити</th>
                      </tr>
                    </thead>
                    <tbody>
                      {c.subjects_year1.map((s, j) => (
                        <tr key={j}>
                          <td>{s.name}</td>
                          <td>{s.semester}</td>
                          <td>{s.ects ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p>Предметите още не са добавени.</p>
              )}
              <Source url={c.url} />
            </details>
          ))}
        </section>
      )}
      {d.profile && (
        <details className="panel reading-disclosure">
          <summary>Източници</summary>
          <ul>
            {d.profile.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
          {d.profile.checkedAt && <p className="muted">Проверено на {date(d.profile.checkedAt)}</p>}
          {!!d.profile.gaps.length && (
            <details>
              <summary>Какво още не сме намерили</summary>
              <ul>
                {d.profile.gaps.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            </details>
          )}
        </details>
      )}
    </>
  );
}
