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
        eyebrow="СЛЕДВАЩИЯТ ВАЖЕН ИЗБОР"
        title="Избери своя втори ДЗИ"
        description="Сравни при една и съща очаквана оценка. Подреждаме по специалности, в които балът ти се повишава."
      />
      <PrepNav />
      <section className="panel">
        {ready ? (
          <>
            <p>
              Успех {number(grades['DIP:AVG'])} · ДЗИ по БЕЛ {number(grades['DZI:BEL'])}
            </p>
            <form
              className="stack"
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
            <details>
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
          <section aria-live="polite">
            <div className="cards-grid">
              {q.data.rows.map((r) => (
                <article className="panel second-dzi-card" key={`${r.subject}-${r.level}`}>
                  <h2>{r.name}</h2>
                  <p>{r.level === 'DZI2' ? 'Профилирана' : 'Общообразователна'} подготовка</p>
                  <p>
                    <strong className="city-number">{r.improves}</strong> специалности с по-висок бал
                  </p>
                  <p>
                    Приемат го {r.eligible} · Влизаш {r.in} · На косъм {r.close}
                  </p>
                  {r.lostTargets.map((t) => (
                    <p className="field-error" key={t}>
                      Не се приема за{' '}
                      <Link to={`/programmes/${t}`}>{catalogue.data?.find((p) => p.id === t)?.name ?? t}</Link>
                    </p>
                  ))}
                  <button
                    className="secondary"
                    onClick={() => {
                      const next = Object.fromEntries(
                        Object.entries(grades).filter(([k]) => !/^DZI2?:/.test(k) || k === 'DZI:BEL'),
                      );
                      choose.mutate({ ...next, [`${r.level}:${r.subject}`]: submitted });
                    }}
                  >
                    Избери този ДЗИ
                  </button>
                </article>
              ))}
            </div>
            <Forecast />
          </section>
        )
      )}
    </>
  );
}
