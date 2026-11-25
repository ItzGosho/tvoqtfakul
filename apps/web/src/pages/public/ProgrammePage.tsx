import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, useGet } from '../../lib/api';
import { useQuery, useMutation } from '../../lib/query';
import { useSession } from '../../lib/session';
import { MissingGrades } from '../../components/GradesForm';
import { TargetButton, columnInfo } from '../../components/results';
import { Empty, ErrorBox, Field, Forecast, PageHeading, Skeleton, Source } from '../../components/ui';
import { CheckCircle, Target } from '../../components/icons';
import { gradeName, number, unis } from '../../lib/format';
import type { Assessment, ProgrammeDetail } from '../../lib/types';

export function ProgrammePage() {
  const { id = '' } = useParams();
  const { grades, setGrades, gender } = useSession();
  const detail = useGet<ProgrammeDetail>(`/bal/v1/programmes/${id}`);
  const result = useQuery({
    queryKey: [`/bal/v1/programmes/${id}/evaluate`, grades, gender],
    queryFn: () => api<Assessment>('POST', `/bal/v1/programmes/${id}/evaluate`, { grades, gender }),
    enabled: !!detail.data?.computable,
  });
  const [target, setTarget] = useState('');
  const inverse = useMutation({
    mutationFn: () =>
      api<{ target: number; options: { key: string; current: number | null; status: string; grade?: number }[] }>(
        'POST',
        `/bal/v1/programmes/${id}/invert`,
        { grades, gender, ...(target.trim() && { target: Number(target.replace(',', '.')) }) },
      ),
  });
  if (detail.isPending) return <Skeleton />;
  if (!detail.data) return <ErrorBox error={detail.error} />;
  const p = detail.data;
  const r = result.data;
  return (
    <>
      <Link className="breadcrumb" to="/calculator">
        Калкулатор / Специалности
      </Link>
      <PageHeading eyebrow={`${unis[p.uni] ?? p.uni} · ${p.form}`} title={p.name} description={p.faculty}>
        <TargetButton id={id} />
      </PageHeading>
      <ErrorBox error={result.error} />
      {result.isPending && <Skeleton />}
      {!p.computable && (
        <div className="notice warning">
          За тази специалност все още няма машинно изчислима формула. Виж официалния източник.
        </div>
      )}
      {r?.missing && <MissingGrades key={id} groups={r.missing} grades={grades} onChange={setGrades} />}
      <div className="detail-grid">
        <section className="panel score-panel">
          <p className="eyebrow">ТВОЯТ БАЛ</p>
          <div className="hero-score">
            {number(r?.bal)}
            <small> / {number(p.maxBal)}</small>
          </div>
          {r?.column && <span className={`status-pill ${r.column}`}>{columnInfo[r.column].label}</span>}
          {r?.gapToIn != null && (
            <p>{r.gapToIn > 0 ? `Не ти достигат ${number(r.gapToIn)} т.` : `${number(-r.gapToIn)} т. над минимума`}</p>
          )}
          <hr />
          <h2>Как се получава?</h2>
          <p>{p.formulaText}</p>
          {r?.breakdown?.map((b, i) => (
            <div className="contribution" key={`${b.key}-${i}`}>
              <div>
                <span>{gradeName(b.key)}</span>
                <strong>
                  {number(b.grade)} × {number(b.coef)} = {number(b.points)}
                </strong>
              </div>
              <meter
                min={0}
                max={p.maxBal ?? 36}
                value={Math.max(0, b.points)}
                aria-label={`${gradeName(b.key)}: ${number(b.points)} точки`}
              />
            </div>
          ))}
          {r?.paidIn !== null && r?.paidIn !== undefined && (
            <p>Платено обучение: {r.paidIn ? 'балът ти покрива минимума' : 'балът ти е под минимума'}.</p>
          )}
          <Forecast url={p.source.url} />
        </section>
        <section className="panel stack">
          <span className="icon-tile">
            <Target />
          </span>
          <h2>Какво ми трябва?</h2>
          <p>Виж каква оценка би ти помогнала да достигнеш целевия бал.</p>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              inverse.mutate(undefined);
            }}
          >
            <Field label="Целеви бал" hint="Остави празно за публикувания минимум.">
              {(inputId) => (
                <input
                  id={inputId}
                  inputMode="decimal"
                  value={target}
                  onChange={(e) => {
                    setTarget(e.target.value);
                    inverse.reset();
                  }}
                  placeholder={number(r?.thresholds?.round1)}
                />
              )}
            </Field>
            <button className="primary" disabled={inverse.isPending || !p.computable}>
              Покажи нужните оценки
            </button>
          </form>
          <ErrorBox error={inverse.error} />
          {inverse.data && (
            <div aria-live="polite">
              <p>
                За бал <strong>{number(inverse.data.target)}</strong>:
              </p>
              {inverse.data.options.length ? (
                inverse.data.options.map((o) => (
                  <div className="inverse-option" key={o.key}>
                    <CheckCircle />
                    <div>
                      <strong>
                        {o.status === 'already'
                          ? 'Вече стигаш'
                          : o.grade != null
                            ? `Поне ${number(o.grade)}`
                            : 'Нужни са още оценки'}
                      </strong>
                      <p>{gradeName(o.key)}</p>
                    </div>
                  </div>
                ))
              ) : (
                <p>Няма достижим вариант само с промяна на една оценка. Провери и останалите оценки.</p>
              )}
            </div>
          )}
          <Link to="/profile">Редактирай всички оценки</Link>
        </section>
      </div>
      <section className="panel">
        <h2>Минимални балове по години</h2>
        {p.minimums.length ? (
          <div className="table-scroll">
            <table>
              <caption className="sr-only">Официални минимални балове</caption>
              <thead>
                <tr>
                  <th>Година</th>
                  <th>Класиране</th>
                  <th>Група</th>
                  <th>Минимум</th>
                  <th>Източник</th>
                </tr>
              </thead>
              <tbody>
                {p.minimums.map((m, i) => (
                  <tr key={i}>
                    <td>{m.year}</td>
                    <td>{m.round}</td>
                    <td>{m.group}</td>
                    <td>
                      <strong>{number(m.minBal)}</strong>
                    </td>
                    <td>
                      <Source url={m.sourceUrl}>Отвори</Source>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="Няма съпоставими публикувани минимуми">
            <p>Можеш да зададеш собствен целеви бал.</p>
          </Empty>
        )}
        {p.notes && <p className="muted">{p.notes}</p>}
        <Source url={p.source.url}>{p.source.note || 'Формула от официалния източник'}</Source>
      </section>
    </>
  );
}
