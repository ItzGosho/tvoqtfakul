import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSession } from '../lib/session';
import { useMutation } from '../lib/query';
import { gradeName, number, parseGrade } from '../lib/format';
import { ColumnBadge, TargetButton } from './results';
import { ErrorBox, Field } from './ui';
import type { Assessment } from '../lib/types';

export function ProgrammeRow({
  id,
  name,
  form,
  result,
}: {
  id: string;
  name: string;
  form: string;
  result?: Pick<Assessment, 'bal' | 'column'>;
}) {
  return (
    <li className="programme-row">
      <div>
        <Link to={`/programmes/${id}`}>{name}</Link>
        <small>{form}</small>
      </div>
      {result?.bal != null && (
        <div className="programme-row-score">
          <strong>{number(result.bal)}</strong>
          <ColumnBadge column={result.column} />
        </div>
      )}
      <TargetButton id={id} compact />
    </li>
  );
}

export function missingGradeCounts(rows: { missing?: { anyOf: string[] }[] }[]) {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const keys = new Set(row.missing?.flatMap((group) => group.anyOf) ?? []);
    for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** One optional grade at a time; alternatives must never become mandatory together. */
export function UniversityMissingGrades({ name, rows }: { name: string; rows: { missing?: { anyOf: string[] }[] }[] }) {
  const { grades, saveGrades } = useSession();
  const options = missingGradeCounts(rows).filter(([key]) => grades[key] == null);
  const [chosen, setChosen] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const selected = options.some(([key]) => key === chosen) ? chosen : options[0]?.[0];
  const save = useMutation({
    mutationFn: (next: Record<string, number>) => saveGrades(next),
    onSuccess: () => setValue(''),
  });
  const affected = rows.filter((row) => row.missing?.length).length;
  if (!selected || !grades['DIP:AVG'] || !grades['DZI:BEL']) return null;
  return (
    <section className="university-missing-grades">
      <p>
        За {affected} специалности в {name} трябват допълнителни оценки.
      </p>
      <form
        className="university-grade-form"
        onSubmit={(e) => {
          e.preventDefault();
          const parsed = parseGrade(value);
          if (parsed === null) {
            setError('Въведи оценка между 2,00 и 6,00.');
            return;
          }
          setError('');
          save.mutate({ ...grades, [selected]: parsed });
        }}
      >
        <Field label="Добави оценка" hint="Избери оценка, която имаш; някои специалности приемат алтернативи.">
          {(id) => (
            <select id={id} value={selected} onChange={(e) => setChosen(e.target.value)}>
              {options.map(([key, count]) => (
                <option key={key} value={key}>
                  {gradeName(key)} · {count} специалности
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label={gradeName(selected)} error={error}>
          {(id) => (
            <input
              id={id}
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="5,50"
              required
            />
          )}
        </Field>
        <button className="secondary" disabled={save.isPending}>
          {save.isPending ? 'Запазване…' : 'Покажи баловете'}
        </button>
      </form>
      <ErrorBox error={save.error} />
    </section>
  );
}
