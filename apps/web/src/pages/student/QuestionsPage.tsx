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
        <div className="question-list">
          {q.data.questions.map((x) => {
            const unreadAnswer = !!x.answer && !x.seenAt;
            return (
              <article className={`panel question${unreadAnswer ? ' unread' : ''}`} key={x.id}>
                <div className="question-meta">
                  <span>
                    {x.uniName ?? 'Общ въпрос'}
                    {x.context ? ` · ${x.context}` : ''}
                  </span>
                  <span className={`status ${unreadAnswer ? 'new' : x.status}`}>
                    {unreadAnswer ? 'Нов отговор' : STATUS[x.status]}
                  </span>
                </div>
                <p className="question-text">{x.text}</p>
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
            );
          })}
        </div>
      ) : (
        <Empty title="Още нямаш въпроси">
          <p>
            Бутонът „Попитай“ е на страницата на всяко направление, специалност и университет. Ако ИИ помощникът не знае
            отговора, ще ти предложи да питаш консултант.
          </p>
          <Link className="secondary" to="/directions">
            Към направленията
          </Link>
        </Empty>
      )}
    </>
  );
}
