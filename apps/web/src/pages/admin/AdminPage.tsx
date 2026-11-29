import { Link } from 'react-router-dom';
import { useGet } from '../../lib/api';
import { ErrorBox, PageHeading, Skeleton, Stat } from '../../components/ui';
import { Code, Shield } from '../../components/icons';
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
      <PageHeading
        eyebrow="Администрация"
        title="Общ преглед"
        description="Данни, достъп и състояние на платформата."
      />
      <AdminNav />
      <ErrorBox error={q.error} />
      {q.isPending ? (
        <Skeleton />
      ) : (
        q.data && (
          <>
            <div className="stats-grid">
              <Stat label="Ученици" value={q.data.users.student ?? 0} />
              <Stat label="Учители" value={q.data.users.teacher ?? 0} />
              <Stat label="Класове" value={q.data.classes} />
              <Stat label="Завършени интервюта" value={q.data.finishedInterviews} />
            </div>
            <div className="cards-grid">
              <Link className="panel feature" to="/admin/teachers">
                <Shield />
                <h2>
                  {q.data.pendingTeachers} {q.data.pendingTeachers === 1 ? 'чакащ учител' : 'чакащи учители'}
                </h2>
                <p>Прегледайте заявките за достъп.</p>
              </Link>
              <Link className="panel feature" to="/admin/formulas">
                <Code />
                <h2>Формулите зад баловете</h2>
                <p>Редактирайте с проверка преди запис.</p>
              </Link>
            </div>
          </>
        )
      )}
    </>
  );
}
