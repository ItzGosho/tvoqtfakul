import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, useGet } from '../../lib/api';
import { useQuery } from '../../lib/query';
import { useSession } from '../../lib/session';
import { GradesForm } from '../../components/GradesForm';
import { ErrorBox, Field, PageHeading, Skeleton } from '../../components/ui';
import type { Profile, Programme } from '../../lib/types';

export function SecondDziPage() {
  const { grades, setGrades, gender, setGender, user } = useSession();
  const profile = useGet<Profile>('/api/me/profile', user?.role === 'student');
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
        title="Кой втори ДЗИ ти помага най-много?"
        description="Сравни при една и съща очаквана оценка. Подреждаме по специалности, в които балът ти се повишава."
      />
      <section className="panel">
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
      </section>
      <ErrorBox error={q.error} />
      {q.isPending && ready ? (
        <Skeleton />
      ) : (
        q.data && (
          <section className="panel table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Предмет и подготовка</th>
                  <th>Повишава бала</th>
                  <th>Приемат го</th>
                  <th>Влизаш</th>
                  <th>На косъм</th>
                  <th>Цели в риск</th>
                </tr>
              </thead>
              <tbody>
                {q.data.rows.map((r) => (
                  <tr key={`${r.subject}-${r.level}`}>
                    <td>
                      <strong>{r.name}</strong>
                      <small className="block">{r.level === 'DZI2' ? 'Профилирана' : 'Общообразователна'}</small>
                    </td>
                    <td>
                      <strong className="accent">{r.improves}</strong> специалности
                    </td>
                    <td>{r.eligible}</td>
                    <td>{r.in}</td>
                    <td>{r.close}</td>
                    <td>
                      {r.lostTargets.length ? (
                        <div className="field-error">
                          {r.lostTargets.map((t) => (
                            <Link className="block" key={t} to={`/programmes/${t}`}>
                              {catalogue.data?.find((p) => p.id === t)?.name ?? 'Специалност в риск'}
                            </Link>
                          ))}
                        </div>
                      ) : (
                        'Няма'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )
      )}
    </>
  );
}
