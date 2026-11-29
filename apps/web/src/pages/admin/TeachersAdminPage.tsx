import { useState } from 'react';
import { api, useGet } from '../../lib/api';
import { queryClient, useMutation } from '../../lib/query';
import { Empty, ErrorBox, PageHeading, Skeleton } from '../../components/ui';
import { date } from '../../lib/format';
import type { User } from '../../lib/types';
import { AdminNav, StatusFilter } from './AdminNav';

export function TeachersAdminPage() {
  const [status, setStatus] = useState('pending');
  const q = useGet<(User & { createdAt: string })[]>(`/api/admin/teachers?status=${status}`);
  const decision = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      api('POST', `/api/admin/teachers/${id}/decision`, { approve }),
    onSuccess: () => queryClient.invalidateQueries(),
  });
  return (
    <>
      <PageHeading
        title="Одобряване на учители"
        description="Проверете училището и самоличността преди да предоставите достъп."
      />
      <AdminNav />
      <StatusFilter value={status} onChange={setStatus} />
      <ErrorBox error={q.error} />
      <ErrorBox error={decision.error} />
      {q.isPending ? (
        <Skeleton />
      ) : q.data?.length ? (
        <div className="stack">
          {q.data.map((t) => (
            <article className="panel list-row" key={t.id}>
              <div>
                <h2>{t.name}</h2>
                <p>{t.school}</p>
                <p className="request-meta">
                  <span>{t.email}</span>
                  <span>Заявка от {date(t.createdAt)}</span>
                </p>
              </div>
              <div className="actions">
                {status !== 'approved' && (
                  <button
                    className="primary"
                    disabled={decision.isPending}
                    onClick={() => decision.mutate({ id: t.id, approve: true })}
                  >
                    Одобрете
                  </button>
                )}
                {status !== 'rejected' && (
                  <button
                    className="secondary"
                    disabled={decision.isPending}
                    onClick={() => decision.mutate({ id: t.id, approve: false })}
                  >
                    Отхвърлете
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty title="Няма заявки с този статус" />
      )}
    </>
  );
}
