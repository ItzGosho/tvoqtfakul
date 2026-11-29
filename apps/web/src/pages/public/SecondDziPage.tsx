import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, useGet } from '../../lib/api';
import { useQuery, useMutation } from '../../lib/query';
import { useSession } from '../../lib/session';
import { number } from '../../lib/format';
import { InlineGrades } from '../../components/journey';
import { Forecast } from '../../components/ui';
import { PrepNav } from '../../components/PrepNav';
import { GradesForm } from '../../components/GradesForm';
import { ErrorBox, Field, PageHeading, Skeleton } from '../../components/ui';
import type { Profile, Programme } from '../../lib/types';

export function SecondDziPage() {
  const { grades, setGrades, gender, setGender, saveGrades, user } = useSession();
  const choose = useMutation({ mutationFn: (g: Record<string, number>) => saveGrades(g) });
  const profile = useGet<Profile>('/api/me/profile', user?.role === 'student');
  const [error, setError] = useState('');
  const [grade, setGrade] = useState('5,50');
  const [submitted, setSubmitted] = useState(5.5);
  // Ниво на изпита: показваме едното, за да не се повтаря „Общообразователна подготовка“ на всяка карта.
  const [level, setLevel] = useState<'DZI' | 'DZI2'>('DZI');
  const ready = !!grades['DIP:AVG'] && !!grades['DZI:BEL'];
  const q = useQuery({
    queryKey: ['second-dzi', grades, gender, submitted, profile.data?.targets],
    queryFn: () =>
      api<{
        total: number;
        rows: {
          subject: string;
          name: string;
          level: string;
          eligible: number;
          improves: number;
          in: number;
          close: number;
          lostTargets: string[];
        }[];
      }>('POST', '/bal/v1/second-dzi', { grades, gender, grade: submitted, targets: profile.data?.targets }),
    enabled: ready,
  });
  const catalogue = useGet<Programme[]>('/bal/v1/programmes');
  return (
    <>
      <PageHeading
        title="Избери своя втори ДЗИ"
        description="Виж с кой предмет имаш най-много възможности. Сравняваме всички предмети при една и съща очаквана оценка."
      />
      <PrepNav />
      <section className="panel">
        {ready ? (
          <>
            <p className="second-dzi-grades">
              Успех <strong>{number(grades['DIP:AVG'])}</strong> · ДЗИ по БЕЛ{' '}
              <strong>{number(grades['DZI:BEL'])}</strong>
            </p>
            <form
              className="second-dzi-form"
              onSubmit={(e) => {
                e.preventDefault();
                const n = Number(grade.replace(',', '.'));
                if (n >= 3 && n <= 6) {
                  setSubmitted(n);
                  setError('');
                } else setError('Въведи оценка между 3,00 и 6,00.');
              }}
            >
              <Field label="Очаквана оценка на втори ДЗИ">
                {(id) => (
                  <input
                    id={id}
                    className="grade-input"
                    inputMode="decimal"
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    required
                  />
                )}
              </Field>
              {error && (
                <p className="field-error" role="alert">
                  {error}
                </p>
              )}
              <button className="primary">Сравни предметите</button>
            </form>
            <details className="second-dzi-change">
              <summary>Промени основните оценки</summary>
              <InlineGrades />
            </details>
          </>
        ) : (
          <GradesForm
            initial={grades}
            gender={gender}
            secondExam={false}
            submitLabel="Сравни предметите"
            extra={
              <Field
                label="Очаквана оценка на втори ДЗИ"
                hint="Една и съща за всички предмети, за да е честно сравнението."
              >
                {(id) => (
                  <input
                    id={id}
                    className="grade-input"
                    inputMode="decimal"
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    required
                  />
                )}
              </Field>
            }
            onSubmit={(g, s) => {
              const n = Number(grade.replace(',', '.'));
              if (!Number.isFinite(n) || n < 3 || n > 6) return 'Въведи оценка за втория ДЗИ между 3,00 и 6,00.';
              setGrades(g);
              setGender(s);
              setSubmitted(n);
            }}
          />
        )}
      </section>
      <ErrorBox error={q.error} retry={() => void q.refetch()} />
      <ErrorBox error={choose.error} />
      {choose.isSuccess && (
        <p role="status">
          Вторият ДЗИ е избран. <Link to="/calculator">Виж новите си шансове</Link>
        </p>
      )}
      {q.isPending && ready ? (
        <Skeleton />
      ) : (
        q.data && (
          <section aria-live="polite" className="second-dzi-results">
            <div className="second-dzi-intro">
              <h2>Как учиш предмета?</h2>
              <div className="segmented" role="group" aria-label="Ниво на втория ДЗИ">
                <button className="secondary" aria-pressed={level === 'DZI'} onClick={() => setLevel('DZI')}>
                  Общо ниво
                </button>
                <button className="secondary" aria-pressed={level === 'DZI2'} onClick={() => setLevel('DZI2')}>
                  Профилирано ниво
                </button>
              </div>
              <p className="muted">
                {level === 'DZI'
                  ? 'Общо ниво (общообразователна подготовка): изпитът е върху материала, който учат всички.'
                  : 'Профилирано ниво (профилирана подготовка): предметът е от профила ти и изпитът е върху разширения материал.'}{' '}
                Не си сигурен? Питай класния или виж учебния си план.
              </p>
              <p>
                Ако изкараш <strong>{number(submitted)}</strong> на втория ДЗИ, от нашите {q.data.total} специалности:
              </p>
            </div>
            {/* Подредени по „влизаш“: един списък с числа един под друг, не 15 еднакви карти. */}
            <ol className="second-dzi-list">
              {q.data.rows
                .filter((r) => r.level === level)
                .sort((a, b) => b.in - a.in || b.close - a.close || b.eligible - a.eligible)
                .map((r, i) => (
                  <li className="second-dzi-card" key={`${r.subject}-${r.level}`}>
                    <div className="second-dzi-name">
                      <h3>{r.name}</h3>
                      {i === 0 && r.in > 0 && <p className="badge">Най-много възможности</p>}
                    </div>
                    <p className="second-dzi-main">
                      <strong>{r.in}</strong>
                      <span>специалности, в които влизаш</span>
                    </p>
                    <p className="second-dzi-facts">
                      <strong>{r.close}</strong> на косъм (близо до минимума) · <strong>{r.eligible}</strong> го
                      признават за прием
                    </p>
                    {r.lostTargets.map((t) => (
                      <p className="field-error" key={t}>
                        Не се приема за{' '}
                        <Link to={`/programmes/${t}`}>{catalogue.data?.find((p) => p.id === t)?.name ?? t}</Link>
                      </p>
                    ))}
                    <button
                      className="secondary"
                      aria-label={`Избери ${r.name}`}
                      aria-pressed={grades[`${r.level}:${r.subject}`] !== undefined}
                      onClick={() => {
                        const next = Object.fromEntries(
                          Object.entries(grades).filter(([k]) => !/^DZI2?:/.test(k) || k === 'DZI:BEL'),
                        );
                        choose.mutate({ ...next, [`${r.level}:${r.subject}`]: submitted });
                      }}
                    >
                      {grades[`${r.level}:${r.subject}`] !== undefined ? 'Избран' : 'Избери'}
                    </button>
                  </li>
                ))}
            </ol>
            <Forecast />
          </section>
        )
      )}
    </>
  );
}
