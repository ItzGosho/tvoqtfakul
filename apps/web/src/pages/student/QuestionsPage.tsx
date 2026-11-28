// „Моите въпроси“: въпросите към кариерни консултанти и отговорите им (известията са само тук и в менюто).
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api, useGet } from '../../lib/api';
import { date } from '../../lib/format';
import { Empty, ErrorBox, PageHeading, Skeleton } from '../../components/ui';
import type { MyQuestion } from '../../lib/types';

const STATUS: Record<MyQuestion['status'], string> = {
  open: 'Чака отговор',
  answered: 'Отговорен',
  closed: 'Затворен',
  reported: 'Затворен',
};

export function QuestionsPage() {
  const q = useGet<{ unread: number; questions: MyQuestion[] }>('/api/questions/mine');
  const unread = q.data?.unread ?? 0;
  useEffect(() => {
    if (unread) void api('POST', '/api/questions/mine/seen', {}).catch(() => undefined);
  }, [unread]);
  return (
    <>
      <PageHeading
        title="Моите въпроси"
        description="Въпросите ти към кариерните консултанти. Можеш да имаш до 3 отворени въпроса наведнъж."
      />
      <ErrorBox error={q.error} retry={() => void q.refetch()} />
      {q.isPending ? (
        <Skeleton />
      ) : q.data?.questions.length ? (
        <div className="stack">
          {q.data.questions.map((x) => (
            <article className={`panel question ${x.answer && !x.seenAt ? 'unread' : ''}`} key={x.id}>
              <div className="section-line">
                <span className="eyebrow">
                  {x.uniName ?? 'Общ въпрос'}
                  {x.context ? ` · ${x.context}` : ''}
                </span>
                <span className={`status ${x.status}`}>{STATUS[x.status]}</span>
              </div>
              <p>
                <strong>{x.text}</strong>
              </p>
              <small className="muted">Попита на {date(x.createdAt)}</small>
              {x.answer && (
                <div className="answer">
                  <p>{x.answer}</p>
                  <small className="muted">
                    {x.answeredByName}
                    {x.answeredByTitle ? `, ${x.answeredByTitle}` : ''} · {date(x.answeredAt)}
                  </small>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <Empty title="Още нямаш въпроси">
          <p>
            Бутонът „Попитай“ е на страницата на всяко <Link to="/directions">направление</Link>, специалност и
            университет. Ако AI помощникът не знае отговора, ще ти предложи да питаш консултант.
          </p>
        </Empty>
      )}
    </>
  );
}
