import { Link } from 'react-router-dom';
import { useGet } from '../../lib/api';
import { ErrorBox, PageHeading, Skeleton } from '../../components/ui';
import { Figures } from '../../components/facts';
import { AdminNav } from './AdminNav';

export function AdminPage() {
  const q = useGet<{
    users: Record<string, number>;
    classes: number;
    finishedInterviews: number;
    pendingTeachers: number;
  }>('/api/admin/stats');
  return (
    <>
      <PageHeading title="Общ преглед" description="Данни, достъп и състояние на платформата." />
      <AdminNav />
      <ErrorBox error={q.error} />
      {q.isPending ? (
        <Skeleton />
      ) : (
        q.data && (
          <>
            <Figures
              label="Потребители и активност"
              items={[
                ['Ученици', q.data.users.student ?? 0],
                ['Консултанти', q.data.users.consultant ?? 0],
                ['Учители', q.data.users.teacher ?? 0],
                ['Класове', q.data.classes],
                ['Завършени интервюта', q.data.finishedInterviews],
              ]}
            />
            <section className="panel admin-tasks">
              <h2>За преглед</h2>
              <div className="list-row">
                <div>
                  <h3>Заявки за достъп</h3>
                  <p>Консултанти и учители, които чакат одобрение.</p>
                </div>
                <strong className="admin-count">{q.data.pendingTeachers}</strong>
                <div className="actions">
                  <Link className="secondary" to="/admin/consultants">
                    Консултанти
                  </Link>
                  <Link className="secondary" to="/admin/teachers">
                    Учители
                  </Link>
                </div>
              </div>
              <div className="list-row">
                <div>
                  <h3>Формулите зад баловете</h3>
                  <p>Редакция с проверка на живо и официален източник.</p>
                </div>
                <div className="actions">
                  <Link className="secondary" to="/admin/formulas">
                    Отворете формулите
                  </Link>
                </div>
              </div>
            </section>
          </>
        )
      )}
    </>
  );
}
