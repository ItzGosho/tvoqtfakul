import { Link } from 'react-router-dom';
import { Compass } from '../components/icons';
import { useSession } from '../lib/session';

export function Footer() {
  const { user } = useSession();
  return (
    <footer className="site-footer">
      <div>
        <Link className="brand" to="/about">
          <Compass size={22} />
          <span>курс.</span>
        </Link>
        <p>Твоят следващ избор.</p>
      </div>
      <nav aria-label="Полезни връзки">
        <Link to="/directions">Направления</Link>
        <Link to="/second-dzi">Втори ДЗИ</Link>
        <Link to="/accuracy">Колко точни сме</Link>
        <Link to="/privacy">Поверителност</Link>
        {user?.role === 'student' && <Link to="/classes">Моите класове</Link>}
        {user && <Link to="/settings">Настройки</Link>}
      </nav>
      <small>Създадено за по-уверен избор.</small>
    </footer>
  );
}
