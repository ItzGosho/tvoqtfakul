import { useSession } from '../lib/session';
import { useMutation } from '../lib/query';
import { ErrorBox } from './ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Gender, Grades } from '../lib/types';
import { Field } from './ui';
import { gradeName, number, parseGrade, subjects } from '../lib/format';
import { Calculator, Plus } from './icons';
export function GradesForm({
  initial,
  gender,
  onSubmit,
  busy,
  profile = false,
  secondExam = true,
  submitLabel,
  extra,
  primary = true,
}: {
  initial: Grades;
  gender?: Gender;
  /** Връща текст на грешка, ако страницата иска да спре изпращането. */
  onSubmit: (grades: Grades, gender?: Gender) => string | void;
  busy?: boolean;
  profile?: boolean;
  /** false = без „Добави втори ДЗИ“ (страницата за избор на втори ДЗИ). */
  secondExam?: boolean;
  submitLabel?: string;
  /** Допълнителни полета преди бутона. */
  extra?: ReactNode;
  primary?: boolean;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [second, setSecond] = useState('');
  const [level, setLevel] = useState('DZI');
  const [secondGrade, setSecondGrade] = useState('');
  const [showSecond, setShowSecond] = useState(false);
  const [selectedGender, setSelectedGender] = useState(gender ?? '');
  const [error, setError] = useState('');
  // Вторият ДЗИ, показан във формата. Другите ДЗИ (добавени от „Трябват още оценки“) остават непокътнати.
  const [shownSecond, setShownSecond] = useState<string>();
  useEffect(() => {
    setValues(Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, number(v)])));
    const key = Object.keys(initial).find((k) => /^DZI2?:/.test(k) && k !== 'DZI:BEL');
    setShownSecond(key);
    if (key) {
      const [l, s] = key.split(':');
      setLevel(l!);
      setSecond(s!);
      setSecondGrade(number(initial[key]));
      setShowSecond(true);
    } else {
      setSecond('');
      setSecondGrade('');
      setShowSecond(false);
    }
    setSelectedGender(gender ?? '');
  }, [initial, gender]);
  const keys = [
    'DIP:AVG',
    'DZI:BEL',
    ...(profile ? Object.keys(values).filter((k) => k !== 'DIP:AVG' && k !== 'DZI:BEL' && !/^DZI2?:/.test(k)) : []),
  ];
  return (
    <form
      className="grade-form"
      onSubmit={(e) => {
        e.preventDefault();
        const result: Grades = { ...initial };
        for (const key of keys) {
          const value = parseGrade(values[key] ?? '');
          if (value === null) {
            if (key !== 'DIP:AVG' && key !== 'DZI:BEL' && !values[key]) {
              delete result[key];
              continue;
            }
            setError('Въведи оценка между 2,00 и 6,00.');
            return;
          }
          result[key] = value;
        }
        if (secondExam && shownSecond) delete result[shownSecond];
        if (secondExam && showSecond && second) {
          const value = parseGrade(secondGrade);
          if (value === null) {
            setError('Въведи оценка за втория ДЗИ между 2,00 и 6,00.');
            return;
          }
          result[`${level}:${second}`] = value;
        }
        setError(onSubmit(result, selectedGender === 'm' || selectedGender === 'f' ? selectedGender : undefined) || '');
      }}
    >
      <div className="form-title">
        <h2>Твоите оценки</h2>
        <p>Започни с две числа. Останалото е по желание.</p>
      </div>
      <div className="grade-row">
        {keys.map((key) => (
          <Field
            key={key}
            label={key === 'DZI:BEL' ? 'Очаквана оценка на ДЗИ по БЕЛ' : gradeName(key)}
            hint={key === 'DIP:AVG' ? 'Може да е очакваният ти успех' : undefined}
          >
            {(id) => (
              <input
                className="grade-input"
                id={id}
                inputMode="decimal"
                placeholder="напр. 5,50"
                value={values[key] ?? ''}
                required={key === 'DIP:AVG' || key === 'DZI:BEL'}
                aria-invalid={!!error}
                onChange={(e) => setValues({ ...values, [key]: e.target.value })}
              />
            )}
          </Field>
        ))}
      </div>
      {!secondExam ? null : !showSecond ? (
        <button type="button" className="text-button add-exam" onClick={() => setShowSecond(true)}>
          <Plus size={16} />
          Добави втори ДЗИ <span className="muted">по желание</span>
        </button>
      ) : (
        <div className="second-exam">
          <div className="section-line">
            <h3>Втори ДЗИ</h3>
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setShowSecond(false);
                setSecond('');
              }}
            >
              Премахни
            </button>
          </div>
          <div className="form-grid">
            <Field label="Предмет">
              {(id) => (
                <select id={id} value={second} onChange={(e) => setSecond(e.target.value)} required>
                  <option value="">Избери предмет</option>
                  {Object.entries(subjects)
                    .filter(([code]) => code !== 'BEL')
                    .map(([code, name]) => (
                      <option key={code} value={code}>
                        {name}
                      </option>
                    ))}
                </select>
              )}
            </Field>
            <Field label="Подготовка">
              {(id) => (
                <select id={id} value={level} onChange={(e) => setLevel(e.target.value)}>
                  <option value="DZI">Общообразователна</option>
                  <option value="DZI2">Профилирана</option>
                </select>
              )}
            </Field>
            <Field label="Очаквана оценка">
              {(id) => (
                <input
                  id={id}
                  inputMode="decimal"
                  value={secondGrade}
                  onChange={(e) => setSecondGrade(e.target.value)}
                  required
                  placeholder="напр. 5,50"
                />
              )}
            </Field>
          </div>
        </div>
      )}
      {profile && (
        <Field label="Пол за отделните класирания" hint="Без посочен пол се използва по-високият минимум.">
          {(id) => (
            <select id={id} value={selectedGender} onChange={(e) => setSelectedGender(e.target.value)}>
              <option value="">Не желая да посоча</option>
              <option value="m">Мъж</option>
              <option value="f">Жена</option>
            </select>
          )}
        </Field>
      )}
      {extra}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      <button className={primary ? 'primary' : 'secondary'} disabled={busy}>
        {busy ? 'Изчисляване…' : (submitLabel ?? (profile ? 'Запази оценките' : 'Покажи възможностите'))}
        <Calculator size={17} />
      </button>
    </form>
  );
}
export function MissingGrades({
  groups,
  grades,
  onChange,
  bare = false,
  intro = 'За тази специалност ни трябва още една оценка от всяка група:',
  autoFocus = false,
}: {
  groups: { anyOf: string[] }[];
  grades: Grades;
  onChange: (g: Grades) => void;
  /** Вътре в карта (под „Добави липсващите оценки“): без собствена рамка и заглавие. */
  bare?: boolean;
  intro?: string;
  /** Отворена с бутон („Въведи“): курсорът е в първото поле. */
  autoFocus?: boolean;
}) {
  const { saveGrades } = useSession();
  const save = useMutation({
    mutationFn: async (next: Grades) => {
      await saveGrades(next);
      onChange(next);
    },
  });
  const [chosen, setChosen] = useState<Record<number, string>>({});
  const [values, setValues] = useState<Record<number, string>>({});
  const [error, setError] = useState('');
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (autoFocus) form.current?.querySelector('input')?.focus();
  }, [autoFocus]);
  return (
    <form
      ref={form}
      className={bare ? 'missing-grades stack' : 'panel missing-grades stack'}
      onSubmit={(e) => {
        e.preventDefault();
        const next = { ...grades };
        for (let i = 0; i < groups.length; i++) {
          const key = chosen[i] ?? groups[i]?.anyOf[0];
          const value = parseGrade(values[i] ?? '');
          if (!key || value === null) {
            setError('Въведи поне една оценка от всяка група (2,00–6,00).');
            return;
          }
          next[key] = value;
        }
        setError('');
        save.mutate(next);
      }}
    >
      {!bare && <h2>Още една стъпка към твоя бал</h2>}
      {intro && <p>{intro}</p>}
      {groups.map((group, i) =>
        // Една възможна оценка: без избор на предмет, полето носи името ѝ.
        group.anyOf.length === 1 ? (
          <div className="form-grid" key={i}>
            <Field label={gradeName(group.anyOf[0]!)}>
              {(id) => (
                <input
                  id={id}
                  inputMode="decimal"
                  placeholder="напр. 5,50"
                  required
                  value={values[i] ?? ''}
                  onChange={(e) => setValues({ ...values, [i]: e.target.value })}
                />
              )}
            </Field>
          </div>
        ) : (
          <div className="form-grid" key={i}>
            <Field label={groups.length > 1 ? `Предмет ${i + 1}` : 'Предмет'}>
              {(id) => (
                <select
                  id={id}
                  value={chosen[i] ?? group.anyOf[0]}
                  onChange={(e) => setChosen({ ...chosen, [i]: e.target.value })}
                >
                  {group.anyOf.map((k) => (
                    <option key={k} value={k}>
                      {gradeName(k)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Оценка">
              {(id) => (
                <input
                  id={id}
                  inputMode="decimal"
                  placeholder="напр. 5,50"
                  required
                  value={values[i] ?? ''}
                  onChange={(e) => setValues({ ...values, [i]: e.target.value })}
                />
              )}
            </Field>
          </div>
        ),
      )}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      <ErrorBox error={save.error} />
      <button className="secondary" disabled={save.isPending}>
        Изчисли с тези оценки
      </button>
    </form>
  );
}
