import { useState } from 'react';
import { useGet } from '../../lib/api';
import { Empty, ErrorBox, PageHeading, Skeleton } from '../../components/ui';
import { date } from '../../lib/format';
import { AdminNav } from './AdminNav';

interface Audit {
  id: number;
  action: string;
  entity: string;
  entityId: string | null;
  actor: string;
  at: string;
  before: unknown;
  after: unknown;
}

const actions: Record<string, string> = {
  formula_update: 'Промяна на формула',
  teacher_decision: 'Решение за учител',
  consultant_decision: 'Решение за консултант',
  minimums_import: 'Импорт на минимуми',
  flag_update: 'Промяна на флаг',
  user_block: 'Блокиране на потребител',
  register: 'Регистрация',
  password_change: 'Смяна на парола',
  account_delete: 'Изтриване на профил',
  question_create: 'Нов въпрос',
  question_answer: 'Отговор на въпрос',
  question_close: 'Затворен въпрос',
  question_report: 'Докладван въпрос',
  class_create: 'Нов клас',
  class_delete: 'Изтрит клас',
  class_join: 'Влизане в клас',
  class_leave: 'Излизане от клас',
  class_remove_member: 'Премахнат ученик от клас',
  class_rotate_code: 'Нов код на клас',
};

export function AuditPage() {
  const [before, setBefore] = useState<number>();
  const q = useGet<Audit[]>(`/api/admin/audit?limit=30${before ? `&beforeId=${before}` : ''}`);
  return (
    <>
      <PageHeading title="Одитен дневник" description="Кой, кога и какво е променил." />
      <AdminNav />
      <ErrorBox error={q.error} />
      {q.isPending ? (
        <Skeleton />
      ) : (
        <section className="panel">
          {q.data?.map((a) => (
            <details className="audit-row" key={a.id}>
              <summary>
                <span className="audit-line">
                  <strong>{actions[a.action] ?? a.action}</strong>
                  <span>{a.actor}</span>
                  <time dateTime={a.at}>{date(a.at)}</time>
                </span>
              </summary>
              {a.entityId && <p className="audit-entity">{a.entityId}</p>}
              <div className="form-grid">
                <div>
                  <h3>Преди</h3>
                  <pre>{JSON.stringify(a.before, null, 2)}</pre>
                </div>
                <div>
                  <h3>След</h3>
                  <pre>{JSON.stringify(a.after, null, 2)}</pre>
                </div>
              </div>
            </details>
          ))}
          {!q.data?.length && <Empty title="Няма записи" />}
          <div className="actions">
            {before && (
              <button className="secondary" onClick={() => setBefore(undefined)}>
                Към най-новите
              </button>
            )}
            {q.data?.length === 30 && (
              <button className="secondary" onClick={() => setBefore(q.data?.at(-1)?.id)}>
                По-стари записи
              </button>
            )}
          </div>
        </section>
      )}
    </>
  );
}
