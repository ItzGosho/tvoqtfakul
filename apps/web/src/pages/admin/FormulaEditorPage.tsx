import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, useAction, useGet } from '../../lib/api';
import { useQuery } from '../../lib/query';
import { ErrorBox, Field, PageHeading, Skeleton, Source, Success } from '../../components/ui';
import { CheckCircle, Code } from '../../components/icons';
import { gradeName, number, unis } from '../../lib/format';
import type { ProgrammeDetail } from '../../lib/types';
import { AdminNav } from './AdminNav';

interface Validation {
  ok: boolean;
  computedMax: number | null;
  variables: string[];
  error?: string;
  position?: number;
}

export function FormulaEditorPage() {
  const { id = '' } = useParams();
  const q = useGet<ProgrammeDetail>(`/bal/v1/programmes/${id}`);
  return (
    <>
      <PageHeading
        eyebrow="АДМИНИСТРАЦИЯ / ФОРМУЛИ"
        title="Редактор на формула"
        description="Проверете изчислението и посочете официалния източник."
      />
      <AdminNav />
      <ErrorBox error={q.error} />
      {q.isPending ? <Skeleton /> : q.data && <FormulaEditor key={id} programme={q.data} />}
    </>
  );
}

export function FormulaEditor({ programme: p }: { programme: ProgrammeDetail }) {
  const [expr, setExpr] = useState(p.expr ?? '');
  const [max, setMax] = useState(String(p.maxBal ?? ''));
  const [source, setSource] = useState(p.source.url);
  const [year, setYear] = useState(String(p.year));
  const [notes, setNotes] = useState(p.notes);
  const [sourceNote, setSourceNote] = useState(p.source.note);
  const [debounced, setDebounced] = useState({ expr, max });
  useEffect(() => {
    const t = setTimeout(() => setDebounced({ expr, max }), 300);
    return () => clearTimeout(t);
  }, [expr, max]);
  const check = useQuery({
    queryKey: ['formula-validation', debounced],
    queryFn: () =>
      api<Validation>('POST', '/api/admin/formulas/validate', {
        expr: debounced.expr,
        maxBal: Number(debounced.max.replace(',', '.')),
      }),
    enabled: !!debounced.expr && !!debounced.max,
  });
  const save = useAction('PUT', `/api/admin/programmes/${p.id}`);
  const current = expr === debounced.expr && max === debounced.max;
  const valid = current && check.data?.ok && !check.isFetching;
  return (
    <div className="editor-grid">
      <form
        className="panel stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid)
            save.mutate({
              expr,
              maxBal: Number(max.replace(',', '.')),
              sourceUrl: source,
              year: Number(year),
              sourceNote,
              notes,
            });
        }}
      >
        <div className="section-line">
          <div>
            <span className="eyebrow">
              {unis[p.uni]} · {p.form}
            </span>
            <h2>{p.name}</h2>
          </div>
          <span className="icon-tile">
            <Code />
          </span>
        </div>
        <Field label="Формула">
          {(fieldId) => (
            <textarea
              id={fieldId}
              className="formula-input"
              spellCheck={false}
              value={expr}
              maxLength={2000}
              required
              rows={4}
              onChange={(e) => {
                setExpr(e.target.value);
                save.reset();
              }}
              aria-invalid={current && check.data?.ok === false}
            />
          )}
        </Field>
        <div aria-live="polite">
          {!current || check.isFetching ? (
            <p>Проверка на формулата…</p>
          ) : check.data?.ok ? (
            <Success>Формулата е валидна. При всички 6,00 = {number(check.data.computedMax)} ✓</Success>
          ) : (
            check.data && (
              <div className="notice error">
                <div>
                  <strong>{check.data.error || 'Максималният бал не съвпада с формулата.'}</strong>
                  {check.data.position !== undefined && (
                    <pre className="formula-error">
                      {expr.slice(0, check.data.position)}
                      <mark>{expr[check.data.position] ?? ' '}</mark>
                      {expr.slice(check.data.position + 1)}
                    </pre>
                  )}
                  {check.data.computedMax !== null && <p>Изчислен максимум: {number(check.data.computedMax)}</p>}
                </div>
              </div>
            )
          )}
        </div>
        <ErrorBox error={check.error} />
        <div className="form-grid">
          <Field label="Максимален бал">
            {(fieldId) => (
              <input
                id={fieldId}
                inputMode="decimal"
                value={max}
                onChange={(e) => {
                  setMax(e.target.value);
                  save.reset();
                }}
                required
              />
            )}
          </Field>
          <Field label="Година">
            {(fieldId) => (
              <input
                id={fieldId}
                type="number"
                min={2020}
                max={2100}
                required
                value={year}
                onChange={(e) => setYear(e.target.value)}
              />
            )}
          </Field>
        </div>
        <Field label="Официален източник (URL)">
          {(fieldId) => (
            <input
              id={fieldId}
              type="url"
              pattern="https?://.*"
              required
              value={source}
              maxLength={1000}
              onChange={(e) => setSource(e.target.value)}
            />
          )}
        </Field>
        <Field label="Бележка за източника">
          {(fieldId) => (
            <input id={fieldId} value={sourceNote} maxLength={500} onChange={(e) => setSourceNote(e.target.value)} />
          )}
        </Field>
        <Field label="Бележки">
          {(fieldId) => (
            <textarea id={fieldId} value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
          )}
        </Field>
        <ErrorBox error={save.error} />
        {save.isSuccess && <Success>Формулата е записана. Промяната е в одитния дневник.</Success>}
        <div className="actions">
          <button className="primary" disabled={!valid || save.isPending}>
            Запазете формулата
          </button>
          <Link className="secondary" to={`/programmes/${p.id}`}>
            Вижте специалността
          </Link>
        </div>
      </form>
      <aside className="stack">
        <section className="panel">
          <h2>Проверка на живо</h2>
          <div className="validation-number">{number(current ? check.data?.computedMax : null)}</div>
          <p className="muted">Максимум при всички оценки 6,00</p>
          <hr />
          <h3>Оценки във формулата</h3>
          {(current ? check.data?.variables : [])?.map((v) => (
            <div className="variable-row" key={v}>
              <CheckCircle size={17} />
              <span>{gradeName(v)}</span>
            </div>
          ))}
        </section>
        <section className="panel stack">
          <h2>Кратък справочник</h2>
          <p>Допустими са събиране, умножение и избор между оценки.</p>
          <code>
            DZI(BEL) · DZI2(MATH)
            <br />
            DIP(MATH) · DIP_AVG
            <br />
            EXAM(KSI_MATH)
            <br />
            max(a, b) · coalesce(a, b)
          </code>
          <p>Пример:</p>
          <code>3*DZI(BEL) + DIP_AVG</code>
          <Source url={p.source.url} />
        </section>
      </aside>
    </div>
  );
}
