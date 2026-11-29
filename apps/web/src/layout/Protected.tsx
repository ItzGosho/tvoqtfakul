import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSession } from '../lib/session';
import { Empty, ErrorBox, Skeleton } from '../components/ui';
import { homeFor } from '../lib/routes';
import { TeacherPage } from '../pages/teacher/TeacherPage';

export function Protected({ role }: { role?: 'student' | 'teacher' | 'admin' | 'consultant' }) {
  const { user, loading, error, flags, retry } = useSession();
  const location = useLocation();
  if (loading) return <Skeleton />;
  if (error && !user) return <ErrorBox error={error} retry={retry} />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (role && user.role !== role) return <Navigate to={homeFor(user)} replace />;
  if (role === 'teacher' && flags && !flags.teacher_dashboard)
    return <Empty title="Учителското табло е временно недостъпно" />;
  if (role === 'teacher' && user.teacherStatus !== 'approved') return <TeacherPage />;
  return <Outlet />;
}
