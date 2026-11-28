import { Link } from 'react-router-dom';
import { Compass } from '../components/icons';
import { useSession } from '../lib/session';
import { linkGroups } from './navigation';

export function Footer() {
  const { user } = useSession();
  return (
    <footer className="site-footer">
      <div>
        <Link className="brand" to="/">
          <Compass size={22} />
          <span>твоят факултет.</span>
        </Link>
        <p>Избери какво да учиш.</p>
      </div>
      {linkGroups(user).map((g) => (
        <nav className="footer-group" aria-label={g.title} key={g.title}>
          <h2>{g.title}</h2>
          {g.links.map((l) => (
            <Link key={l.to} to={l.to}>
              {l.label}
            </Link>
          ))}
        </nav>
      ))}
      <small>Създадено за по-уверен избор.</small>
    </footer>
  );
}
