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
                <strong>
                  {(
                    {
                      formula_update: 'Промяна на формула',
                      teacher_decision: 'Решение за учител',
                      minimums_import: 'Импорт на минимуми',
                      flag_update: 'Промяна на флаг',
                    } as Record<string, string>
                  )[a.action] ?? a.action}
                </strong>{' '}
                · {a.actor} · {date(a.at)}
              </summary>
              <p>{a.entityId}</p>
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
