import { Link } from 'react-router-dom';
import { useAction, useGet } from '../../lib/api';
import { useSession } from '../../lib/session';
import { Empty, ErrorBox, Field, PageHeading, Skeleton, Success } from '../../components/ui';
import { Clock, Users } from '../../components/icons';
import type { SchoolClass } from '../../lib/types';

export function TeacherPage() {
  const { user } = useSession();
  const approved = user?.teacherStatus === 'approved';
  const q = useGet<SchoolClass[]>('/api/classes', approved);
  const create = useAction('POST', '/api/classes');
  if (!approved)
    return (
      <div className="pending-screen panel">
        <span className="icon-tile">
          <Clock size={36} />
        </span>
        <h1>
          {user?.teacherStatus === 'rejected' ? 'Заявката Ви не е одобрена' : 'Очаквате одобрение от администратор'}
        </h1>
        <p>
          Здравейте, {user?.name}.{' '}
          {user?.teacherStatus === 'rejected'
            ? 'Свържете се с администратора на училището за повече информация.'
            : 'Заявката Ви за учителски профил е изпратена. След одобрение тук ще можете да създавате класове и да следите напредъка им.'}
        </p>
        <Link to="/calculator" className="secondary">
          Разгледайте калкулатора
        </Link>
      </div>
    );
  return (
    <>
      <PageHeading
        eyebrow="Учителско пространство"
        title="Моите класове"
        description={`Здравейте, ${user?.name}. Вижте от каква подкрепа се нуждае класът Ви.`}
      />
      <ErrorBox error={q.error} />
      <div className="detail-grid">
        <section className="stack">
          {q.isPending ? (
            <Skeleton />
          ) : q.data?.length ? (
            q.data.map((c) => (
              <Link className="panel class-card" to={`/teacher/classes/${c.id}`} key={c.id}>
                <div className="section-line">
                  <span className="icon-tile">
                    <Users />
                  </span>
                  <span className="badge">{c.members} ученици</span>
                </div>
                <h2>{c.name}</h2>
                <p>Код за присъединяване</p>
                <strong className="class-code-small">{c.joinCode}</strong>
                <span className="text-button">Отворете таблото</span>
              </Link>
            ))
          ) : (
            <Empty title="Все още нямате класове" />
          )}
        </section>
        <section className="panel stack">
          <h2>Създайте нов клас</h2>
          <p>Ще получите код, с който учениците могат да се присъединят.</p>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate({ name: new FormData(e.currentTarget).get('name') });
            }}
          >
            <Field label="Име на класа">
              {(id) => <input id={id} name="name" placeholder="12 А · 2026/2027" required maxLength={100} />}
            </Field>
            <button className="primary" disabled={create.isPending}>
              Създайте клас
            </button>
          </form>
          <ErrorBox error={create.error} />
          {create.isSuccess && <Success>Класът е създаден.</Success>}
          <div className="notice">
            Виждате обобщена статистика. Имената се показват само за ученици с цели в риск и дадено съгласие.
          </div>
        </section>
      </div>
    </>
  );
}
