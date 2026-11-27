import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { queryClient, useMutation } from '../lib/query';
import { useSession } from '../lib/session';
import { GradesForm } from './GradesForm';
import { ErrorBox, Success } from './ui';
import { number } from '../lib/format';
import type { Grades, Gender, Profile, StepId } from '../lib/types';

export function ChoiceChips({
  label,
  options,
  value,
  onChange,
  multiple = false,
  max,
}: {
  label: string;
  options: { id: string; label: string }[];
  value: string[];
  onChange: (v: string[]) => void;
  multiple?: boolean;
  max?: number;
}) {
  const full = multiple && max !== undefined && value.length >= max;
  return (
    <fieldset className="choice-chips">
      <legend>{label}</legend>
      <div>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            className="secondary"
            aria-pressed={value.includes(o.id)}
            disabled={full && !value.includes(o.id)}
            title={full && !value.includes(o.id) ? `Избрал си ${max}` : undefined}
            onClick={() =>
              onChange(multiple ? (value.includes(o.id) ? value.filter((v) => v !== o.id) : [...value, o.id]) : [o.id])
            }
          >
            {o.label}
          </button>
        ))}
      </div>
      {full && <small>Избрал си {max}</small>}
    </fieldset>
  );
}
export function Stepper({ current, total, label = 'Стъпка' }: { current: number; total: number; label?: string }) {
  return (
    <div className="stepper">
      <p>
        {label} {current} от {total}
      </p>
      <progress value={current} max={total} aria-label={`${label} ${current} от ${total}`} />
    </div>
  );
}
export const nextSteps: Record<StepId, { text: string; label: string; to: string }> = {
  direction: { text: 'Още не знаеш какво да учиш? Отговори на 6 въпроса.', label: 'Открий посока', to: '/directions' },
  grades: {
    text: 'Въведи успеха си и очакваната оценка на ДЗИ по БЕЛ, за да видиш шансовете си.',
    label: 'Въведи оценки',
    to: '/profile',
  },
  targets: {
    text: 'Запази специалностите, които те интересуват, и следи шансовете си тук.',
    label: 'Към препоръките',
    to: '/directions?result=1',
  },
  secondDzi: { text: 'Виж кой втори ДЗИ ти помага най-много за целите ти.', label: 'Сравни', to: '/second-dzi' },
  prepare: { text: 'Всичко е готово.', label: 'План за БЕЛ', to: '/dzi' },
};
export function NextStepCard({ step, days, to }: { step: StepId; days?: number; to?: string }) {
  const next = nextSteps[step];
  return (
    <section className="panel next-step">
      <div>
        <p className="eyebrow">Следваща стъпка</p>
        <h2>
          {next.text}
          {step === 'prepare' && days !== undefined ? ` Остават ${days} дни до ДЗИ по БЕЛ.` : ''}
        </h2>
      </div>
      <Link className="primary" to={to ?? next.to}>
        {next.label}
      </Link>
    </section>
  );
}
export function InlineGrades({
  collapsible = false,
  profile = false,
  primary = false,
}: {
  collapsible?: boolean;
  profile?: boolean;
  primary?: boolean;
}) {
  const { user, grades, gender, setGrades, setGender } = useSession();
  const [editing, setEditing] = useState(false);
  const ready = grades['DIP:AVG'] !== undefined && grades['DZI:BEL'] !== undefined;
  const save = useMutation({
    mutationFn: async ({ grades: next, gender: sex }: { grades: Grades; gender?: Gender }) => {
      if (user?.role === 'student') await api<Profile>('PUT', '/api/me/profile', { grades: next, gender: sex ?? null });
      setGrades(next);
      setGender(sex);
      setEditing(false);
      if (user) await queryClient.invalidateQueries();
    },
  });
  return (
    <section className="panel inline-grades">
      {collapsible && ready && !editing ? (
        <div className="section-line">
          <p>
            Успех <strong>{number(grades['DIP:AVG'])}</strong> · ДЗИ по БЕЛ <strong>{number(grades['DZI:BEL'])}</strong>
          </p>
          <button className="secondary" onClick={() => setEditing(true)}>
            Промени
          </button>
        </div>
      ) : (
        <GradesForm
          primary={primary || profile}
          initial={grades}
          gender={gender}
          profile={profile}
          busy={save.isPending}
          onSubmit={(grades, gender) => save.mutate({ grades, gender })}
          submitLabel={profile ? 'Запази оценките' : 'Покажи шансовете'}
        />
      )}
      <ErrorBox error={save.error} />
      {profile && save.isSuccess && <Success>Оценките са запазени.</Success>}
    </section>
  );
}
