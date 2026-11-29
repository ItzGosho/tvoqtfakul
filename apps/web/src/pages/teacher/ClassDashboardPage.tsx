import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, useAction, useGet } from '../../lib/api';
import { queryClient, useMutation } from '../../lib/query';
import { Confirm, Empty, ErrorBox, PageHeading, Skeleton, Stat } from '../../components/ui';
import { Users } from '../../components/icons';
import { subjects } from '../../lib/format';
import type { ClassDashboard } from '../../lib/types';

export function ClassDashboardPage() {
  const { id = '' } = useParams();
  const q = useGet<ClassDashboard>(`/api/classes/${id}/dashboard`);
  const rotate = useAction('POST', `/api/classes/${id}/rotate-code`);
  const [confirm, setConfirm] = useState(false);
  const remove = useMutation({
    mutationFn: (student: string) => api('DELETE', `/api/classes/${id}/members/${student}`),
    onSuccess: () => queryClient.invalidateQueries(),
  });
  const [removing, setRemoving] = useState('');
  if (q.isPending) return <Skeleton />;
  if (!q.data) return <ErrorBox error={q.error} />;
  const d = q.data;
  return (
    <>
      <Link to="/teacher" className="breadcrumb">
        Моите класове / Табло
      </Link>
      <PageHeading
        eyebrow="Поглед към класа"
        title={d.class.name}
        description="Малко подкрепа днес. По-уверен избор утре."
      />
      <div className="teacher-top">
        <section className="join-code-panel">
          <div>
            <p className="eyebrow">Код за присъединяване</p>
            <strong className="join-code">{d.class.joinCode}</strong>
            <p>tvoqtfakul.tech · Моите класове · Влез с код</p>
          </div>
          <Users size={52} />
        </section>
        <section className="panel stack">
          <h2>Споделете с класа</h2>
          <p>Покажете кода на екрана. Всеки ученик се присъединява от своя профил и дава съгласие.</p>
          <button className="secondary" onClick={() => setConfirm(true)}>
            Генерирайте нов код
          </button>
          {confirm && (
            <Confirm
              title="Смяна на кода"
              description="Старият код ще спре да работи. Настоящите ученици остават в класа."
              busy={rotate.isPending}
              onCancel={() => setConfirm(false)}
              onConfirm={() => {
                rotate.mutate(undefined);
                setConfirm(false);
              }}
            />
          )}
          <ErrorBox error={rotate.error} />
        </section>
      </div>
      <div className="stats-grid">
        <Stat label="Ученици в класа" value={d.members} />
        <Stat label="Въвели оценки" value={d.withGrades} />
        <Stat label="Избрали цели" value={d.withTargets} />
        <Stat label="Още не са започнали" value={d.notStarted} />
      </div>
      <div className="detail-grid">
        <section className="panel">
          <h2>Как изглеждат целите?</h2>
          <p className="muted">Брой цели, а не брой ученици.</p>
          {Object.entries(d.targetColumns).map(([key, value]) => (
            <div className="distribution-row" key={key}>
              <span>
                {(
                  {
                    in: 'Влизаш',
                    close: 'На косъм',
                    out: 'Нереалистично',
                    unknown: 'Няма данни',
                    notEligible: 'Нужни оценки',
                  } as Record<string, string>
                )[key] ?? key}
              </span>
              <meter min={0} max={Math.max(1, ...Object.values(d.targetColumns))} value={value} aria-label={key} />
              <strong>{value}</strong>
            </div>
          ))}
        </section>
        <section className="panel">
          <h2>Избор на втори ДЗИ</h2>
          {Object.entries(d.secondDzi).map(([key, value]) => (
            <div className="list-row" key={key}>
              <span>{subjects[key] ?? key}</span>
              <strong>{value} ученици</strong>
            </div>
          ))}
          {!Object.keys(d.secondDzi).length && <Empty title="Все още няма избран втори ДЗИ" />}
        </section>
      </div>
      <section className="panel">
        <div className="section-line">
          <div>
            <h2>Нужда от подкрепа</h2>
            <p>Ученици, чиито цели изискват внимание.</p>
          </div>
          <span className="badge">{d.atRisk.length}</span>
        </div>
        <ErrorBox error={remove.error} />
        {d.atRisk.length ? (
          d.atRisk.map((r) => (
            <article className="risk-row" key={r.studentId}>
              <span className="avatar">{r.name.slice(0, 1)}</span>
              <div>
                <h3>{r.name}</h3>
                {r.reasons.map((reason) => (
                  <p key={reason}>{reason}</p>
                ))}
              </div>
              {removing === r.studentId ? (
                <div className="actions">
                  <button className="danger" disabled={remove.isPending} onClick={() => remove.mutate(r.studentId)}>
                    Потвърдете премахването
                  </button>
                  <button className="secondary" onClick={() => setRemoving('')}>
                    Отказ
                  </button>
                </div>
              ) : (
                <button className="text-button" onClick={() => setRemoving(r.studentId)}>
                  Премахнете от класа
                </button>
              )}
            </article>
          ))
        ) : (
          <Empty title="Няма цели в риск при текущите оценки" />
        )}
      </section>
    </>
  );
}
