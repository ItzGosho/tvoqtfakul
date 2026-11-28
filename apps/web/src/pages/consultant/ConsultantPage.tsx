// Табло на кариерния консултант: входящи въпроси, отговор, затваряне/доклад, работно време.
import { useState } from 'react';
import { api, useGet } from '../../lib/api';
import { queryClient, useMutation } from '../../lib/query';
import { date } from '../../lib/format';
import { Empty, ErrorBox, PageHeading, Skeleton, Success } from '../../components/ui';
import type { ConsultantCard, InboxQuestion } from '../../lib/types';

const DAYS = ['', 'Пон', 'Вт', 'Ср', 'Чет', 'Пет', 'Съб', 'Нед'];
type Me = ConsultantCard & { status: string; proofUrl: string | null; open: number };

function Hours({ me }: { me: Me }) {
  const first = me.hours[0];
  const [days, setDays] = useState(() => new Set(me.hours.map((h) => h.day)));
  const [from, setFrom] = useState(first?.from ?? '10:00');
  const [to, setTo] = useState(first?.to ?? '16:00');
  const save = useMutation({
    mutationFn: () => api('PUT', '/api/consultant/me', { hours: [...days].sort().map((day) => ({ day, from, to })) }),
    onSuccess: () => queryClient.invalidateQueries(),
  });
  return (
    <section className="panel">
      <h2>Работно време</h2>
      <p>
        Сега: <strong>{me.hoursText}</strong> {me.online && <span className="status answered">На линия сега</span>}
      </p>
      <fieldset className="day-picker">
        <legend>Дни</legend>
        {[1, 2, 3, 4, 5, 6, 7].map((d) => (
          <label key={d} className="checkbox">
            <input
              type="checkbox"
              checked={days.has(d)}
              onChange={(e) => {
                const n = new Set(days);
                if (e.target.checked) n.add(d);
                else n.delete(d);
                setDays(n);
              }}
            />
            {DAYS[d]}
          </label>
        ))}
      </fieldset>
      <div className="actions">
        <label>
          От <input type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          До <input type="time" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <button className="primary" disabled={save.isPending || from >= to} onClick={() => save.mutate(undefined)}>
          Запази
        </button>
      </div>
      <ErrorBox error={save.error} />
      {save.isSuccess && <Success>Работното време е запазено.</Success>}
    </section>
  );
}

function Question({ q }: { q: InboxQuestion }) {
  const [answer, setAnswer] = useState('');
  const act = useMutation({
    mutationFn: (action: 'answer' | 'close' | 'report') =>
      api('POST', `/api/consultant/questions/${q.id}/${action}`, action === 'answer' ? { answer } : {}),
    onSuccess: () => queryClient.invalidateQueries(),
  });
  return (
    <article className="panel question">
      <div className="section-line">
        <span className="eyebrow">
          {q.askerFirstName} · {date(q.createdAt)}
          {q.context ? ` · ${q.context}` : ''}
        </span>
        <span className={`status ${q.status}`}>{q.status === 'open' ? 'Чака отговор' : q.status}</span>
      </div>
      <p>
        <strong>{q.text}</strong>
      </p>
      {q.sharedDirections?.length ? (
        <small className="muted">Посоки от теста: {q.sharedDirections.map((d) => d.name).join(', ')}</small>
      ) : null}
      {q.answer ? (
        <div className="answer">
          <p>{q.answer}</p>
        </div>
      ) : (
        q.status === 'open' && (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              act.mutate('answer');
            }}
          >
            <label htmlFor={`a-${q.id}`}>Отговор</label>
            <textarea
              id={`a-${q.id}`}
              required
              minLength={2}
              maxLength={4000}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
            />
            <div className="actions">
              <button className="primary" disabled={act.isPending || answer.trim().length < 2}>
                Изпрати отговора
              </button>
              <button type="button" className="secondary" disabled={act.isPending} onClick={() => act.mutate('close')}>
                Затвори без отговор
              </button>
              <button
                type="button"
                className="text-button"
                disabled={act.isPending}
                onClick={() => act.mutate('report')}
              >
                Докладвай злоупотреба
              </button>
            </div>
          </form>
        )
      )}
      <ErrorBox error={act.error} />
    </article>
  );
}

export function ConsultantPage() {
  const [status, setStatus] = useState<'open' | 'answered' | ''>('open');
  const me = useGet<Me>('/api/consultant/me');
  const inbox = useGet<InboxQuestion[]>(
    `/api/consultant/questions${status ? `?status=${status}` : ''}`,
    me.data?.status === 'approved',
  );
  if (me.isPending) return <Skeleton />;
  if (!me.data) return <ErrorBox error={me.error} />;
  if (me.data.status !== 'approved')
    return (
      <>
        <PageHeading title="Профилът ти чака одобрение" description={me.data.uniName ?? 'Общ консултант'} />
        <p>
          Администратор проверява линка към официалната страница, на която си посочен. След одобрение тук ще виждаш
          въпросите на кандидат-студентите.
        </p>
      </>
    );
  return (
    <>
      <PageHeading
        title="Въпроси от кандидат-студенти"
        description={`${me.data.title ?? 'Кариерен консултант'} · ${me.data.uniName ?? 'общ консултант'} · ${me.data.open} отворени`}
      />
      <div className="actions" role="group" aria-label="Филтър">
        {(
          [
            ['open', 'Отворени'],
            ['answered', 'Отговорени'],
            ['', 'Всички'],
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            className={status === v ? 'primary' : 'secondary'}
            aria-pressed={status === v}
            onClick={() => setStatus(v)}
          >
            {label}
          </button>
        ))}
      </div>
      <ErrorBox error={inbox.error} retry={() => void inbox.refetch()} />
      {inbox.isPending ? (
        <Skeleton />
      ) : inbox.data?.length ? (
        <div className="stack">
          {inbox.data.map((q) => (
            <Question key={q.id} q={q} />
          ))}
        </div>
      ) : (
        <Empty title="Няма въпроси тук" />
      )}
      <Hours me={me.data} />
    </>
  );
}
