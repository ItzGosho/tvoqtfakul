// Одобряване на кариерни консултанти, блокиране при злоупотреба и докладвани въпроси. Всичко се записва в одита.
import { useState } from 'react';
import { api, useGet } from '../../lib/api';
import { queryClient, useMutation } from '../../lib/query';
import { date } from '../../lib/format';
import { Empty, ErrorBox, Field, PageHeading, Skeleton } from '../../components/ui';
import type { ConsultantCard } from '../../lib/types';
import { AdminNav } from './AdminNav';

type Row = ConsultantCard & {
  email: string;
  proofUrl: string | null;
  status: string;
  blocked: boolean;
  createdAt: string;
};
interface Reported {
  id: string;
  text: string;
  uni: string | null;
  askerId: string;
  askerEmail: string;
  createdAt: string;
}

export function ConsultantsAdminPage() {
  const [status, setStatus] = useState('pending');
  const q = useGet<Row[]>(`/api/admin/consultants?status=${status}`);
  const reported = useGet<Reported[]>('/api/admin/questions/reported');
  const act = useMutation({
    mutationFn: ({ path, body }: { path: string; body: object }) => api('POST', path, body),
    onSuccess: () => queryClient.invalidateQueries(),
  });
  return (
    <>
      <PageHeading
        title="Кариерни консултанти"
        description="Проверете служебния имейл и официалната страница, на която човекът е посочен, преди да одобрите."
      />
      <AdminNav />
      <Field label="Статус">
        {(id) => (
          <select id={id} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="pending">Чакащи</option>
            <option value="approved">Одобрени</option>
            <option value="rejected">Отхвърлени</option>
          </select>
        )}
      </Field>
      <ErrorBox error={q.error} />
      <ErrorBox error={act.error} />
      {q.isPending ? (
        <Skeleton />
      ) : q.data?.length ? (
        <div className="stack">
          {q.data.map((c) => (
            <article className="panel list-row" key={c.id}>
              <div>
                <h2>
                  {c.name} {c.blocked && <span className="status reported">Блокиран</span>}
                </h2>
                <p>
                  {c.title} · {c.uniName ?? 'Общ консултант'} · {c.email}
                </p>
                {c.proofUrl && (
                  <a href={c.proofUrl} target="_blank" rel="noreferrer">
                    Официална страница
                  </a>
                )}
                <small>
                  {' '}
                  · {c.hoursText} · {date(c.createdAt)}
                </small>
              </div>
              <div className="actions">
                {status !== 'approved' && (
                  <button
                    className="primary"
                    disabled={act.isPending}
                    onClick={() =>
                      act.mutate({ path: `/api/admin/consultants/${c.id}/decision`, body: { approve: true } })
                    }
                  >
                    Одобрете
                  </button>
                )}
                {status !== 'rejected' && (
                  <button
                    className="secondary"
                    disabled={act.isPending}
                    onClick={() =>
                      act.mutate({ path: `/api/admin/consultants/${c.id}/decision`, body: { approve: false } })
                    }
                  >
                    Отхвърлете
                  </button>
                )}
                <button
                  className="text-button"
                  disabled={act.isPending}
                  onClick={() => act.mutate({ path: `/api/admin/users/${c.id}/block`, body: { blocked: !c.blocked } })}
                >
                  {c.blocked ? 'Отблокирай' : 'Блокирай'}
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty title="Няма консултанти с този статус" />
      )}
      <h2>Докладвани въпроси</h2>
      <ErrorBox error={reported.error} />
      {reported.data?.length ? (
        reported.data.map((r) => (
          <article className="panel list-row" key={r.id}>
            <div>
              <p>{r.text}</p>
              <small>
                {r.askerEmail} · {r.uni ?? 'общ'} · {date(r.createdAt)}
              </small>
            </div>
            <button
              className="secondary"
              disabled={act.isPending}
              onClick={() => act.mutate({ path: `/api/admin/users/${r.askerId}/block`, body: { blocked: true } })}
            >
              Блокирай подателя
            </button>
          </article>
        ))
      ) : (
        <p className="muted">Няма докладвани въпроси.</p>
      )}
    </>
  );
}
