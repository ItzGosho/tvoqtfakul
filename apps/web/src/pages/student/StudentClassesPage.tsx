import { useState } from 'react';
import { api, useAction, useGet } from '../../lib/api';
import { queryClient, useMutation } from '../../lib/query';
import { Empty, ErrorBox, Field, PageHeading, Skeleton, Success } from '../../components/ui';
import { consentText, date } from '../../lib/format';

export function StudentClassesPage() {
  const q = useGet<{ id: string; name: string; teacher: string; joinedAt: string }[]>('/api/me/classes');
  const join = useAction('POST', '/api/me/classes/join');
  const leave = useMutation({
    mutationFn: (id: string) => api('DELETE', `/api/me/classes/${id}`),
    onSuccess: () => queryClient.invalidateQueries(),
  });
  const [leaving, setLeaving] = useState('');
  return (
    <>
      <PageHeading
        eyebrow="ЗАЕДНО В СЛЕДВАЩАТА СТЪПКА"
        title="Моите класове"
        description="Учителят ти може да помогне с избора."
      />
      <div className="detail-grid">
        <section className="panel stack">
          <h2>Влез с код от учителя</h2>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              join.mutate({ code: String(f.get('code')).trim().toUpperCase(), consent: f.get('consent') === 'on' });
            }}
          >
            <Field label="Код на класа">
              {(id) => (
                <input id={id} name="code" className="join-input" placeholder="DEMO12" required maxLength={20} />
              )}
            </Field>
            <label className="checkbox">
              <input type="checkbox" name="consent" required />
              <span>{consentText}</span>
            </label>
            <button className="primary" disabled={join.isPending}>
              Присъедини се
            </button>
          </form>
          <ErrorBox error={join.error} />
          {join.isSuccess && <Success>Вече си част от класа.</Success>}
        </section>
        <section className="panel stack">
          <h2>Твоите класове</h2>
          <ErrorBox error={q.error} />
          <ErrorBox error={leave.error} />
          {q.isPending ? (
            <Skeleton />
          ) : q.data?.length ? (
            q.data.map((c) => (
              <article className="class-item" key={c.id}>
                <h3>{c.name}</h3>
                <p>
                  {c.teacher} · от {date(c.joinedAt)}
                </p>
                {leaving === c.id ? (
                  <div className="actions">
                    <button className="danger" disabled={leave.isPending} onClick={() => leave.mutate(c.id)}>
                      Потвърди напускане
                    </button>
                    <button className="secondary" onClick={() => setLeaving('')}>
                      Отказ
                    </button>
                  </div>
                ) : (
                  <button className="text-button" onClick={() => setLeaving(c.id)}>
                    Напусни класа
                  </button>
                )}
              </article>
            ))
          ) : (
            <Empty title="Още не си в клас" />
          )}
        </section>
      </div>
    </>
  );
}
