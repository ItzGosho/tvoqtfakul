import { Link } from 'react-router-dom';
import { BookOpen, Compass, Target, GraduationCap, Check, Shield, Users } from '../../components/icons';
import { ColumnBadge } from '../../components/results';
import { useSession } from '../../lib/session';
import { homeFor } from '../../lib/routes';
function Choices() {
  return (
    <div className="landing-choices">
      <Link className="panel choice" to="/directions">
        <Compass size={26} />
        <strong>Не знам още какво искам</strong>
        <span>Открий посока по интересите си</span>
      </Link>
      <Link className="panel choice" to="/calculator">
        <Target size={26} />
        <strong>Знам какво искам</strong>
        <span>Изчисли бала си и виж шансовете</span>
      </Link>
    </div>
  );
}
function Example() {
  return (
    <article className="panel landing-example">
      <span className="eyebrow">Пример · Софийски университет</span>
      <h2>Право</h2>
      <p>Успех 5,80 · ДЗИ по БЕЛ 5,50</p>
      <div className="hero-score">
        22,30 <small>/ 24,00</small>
      </div>
      <ColumnBadge column="close" />
      <p>
        Минимум 2025: <strong>23,67</strong>
      </p>
      <p>
        Не ти достигат <strong>1,37 т.</strong>
      </p>
      <hr />
      <p>
        Какво ти трябва: поне <strong>5,96</strong> на ДЗИ по БЕЛ.
      </p>
      <small>3 × ДЗИ по БЕЛ + успех</small>
      <p className="muted">Прогноза по миналогодишни минимуми, не гаранция за прием.</p>
      <Link to="/calculator">Пробвай със своите оценки</Link>
    </article>
  );
}
export function AboutPage() {
  const { user } = useSession();
  return (
    <div className="landing">
      <section className="landing-hero">
        <div>
          <p className="eyebrow">ОТ ИНТЕРЕСИТЕ ДО УНИВЕРСИТЕТА</p>
          <h1>
            Избери специалност
            <br />с ясна глава.
          </h1>
          <p className="lede">
            Открий какво ти пасва, виж шансовете си и се подготви за ДЗИ — с официалните формули на 8 университета.
          </p>
          {user && (
            <Link className="primary" to={homeFor(user)}>
              Към моето табло
            </Link>
          )}
          <Choices />
          <p className="landing-trust">
            <Shield size={17} /> Безплатно · Без регистрация · Всяка формула с източник
          </p>
        </div>
        <Example />
      </section>
      <section className="landing-section">
        <p className="eyebrow">СТЪПКА ПО СТЪПКА</p>
        <h2>От „не знам“ до план</h2>
        <div className="landing-features">
          {[
            {
              icon: Compass,
              title: 'Открий посока',
              text: '6 въпроса с бутони дават 3–4 направления и обясняват защо.',
              to: '/directions',
            },
            {
              icon: GraduationCap,
              title: 'Виж къде да учиш',
              text: 'Университети, градове, общежития и възможности за работа и учене.',
              to: '/directions',
            },
            {
              icon: Target,
              title: 'Провери шансовете си',
              text: 'Твоят бал по официалната формула, сравнен с публикуваните минимуми.',
              to: '/calculator',
            },
            {
              icon: BookOpen,
              title: 'Подготви се',
              text: 'Дати на ДЗИ, избор на втори изпит и седмичен план за БЕЛ.',
              to: '/dzi',
            },
          ].map((f) => (
            <Link className="panel feature" to={f.to} key={f.title}>
              <f.icon size={28} />
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </Link>
          ))}
        </div>
      </section>
      <section className="landing-section landing-band">
        <h2>Как работи</h2>
        <ol className="landing-steps">
          <li>
            <h3>Отговори на 6 въпроса</h3>
            <p>Или въведи две оценки: успех от дипломата и очаквана оценка на ДЗИ по БЕЛ.</p>
          </li>
          <li>
            <h3>Виж възможностите си</h3>
            <p>Сравни бала си и разбери какво още ти трябва за избраната специалност.</p>
          </li>
          <li>
            <h3>Запази целите си</h3>
            <p>Следи дните до ДЗИ и следващата стъпка в подготовката.</p>
          </li>
        </ol>
      </section>
      <section className="landing-section">
        <p className="eyebrow">ДАННИ, КОИТО МОЖЕШ ДА ПРОВЕРИШ</p>
        <h2>Източници вместо обещания</h2>
        <div className="landing-stats">
          {[
            ['420', 'специалности'],
            ['8', 'университета'],
            ['52', 'направления'],
            ['3', 'града с данни за живота'],
          ].map(([n, label]) => (
            <div key={n}>
              <strong>{n}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
        <ul className="landing-proof">
          {[
            'Всяка формула е с линк към официалния документ на университета.',
            'Ако университетът не публикува минимум, показваме само бала.',
            'AI помага да намериш посока, но никога не смята бала.',
          ].map((t) => (
            <li key={t}>
              <Check size={20} />
              {t}
            </li>
          ))}
        </ul>
        <p>
          Балът се изчислява автоматично за 413 специалности; останалите 7 имат практически изпит или неясни правила.
        </p>
        <Link to="/how-it-works">Как работи прогнозата</Link>
      </section>
      <section className="panel landing-teachers">
        <Users size={32} />
        <div>
          <h2>За учители и консултанти</h2>
          <p>Създайте клас с код и вижте кои ученици имат нужда от разговор, без да виждате оценките им.</p>
        </div>
        <Link className="secondary" to="/register">
          Регистрация за учители
        </Link>
      </section>
      <section className="landing-section">
        <h2>Твоят избор. Твоите данни.</h2>
        <p>
          Без реклами и проследяване. Разговорът с AI се изтрива след края. Можеш да изтеглиш или изтриеш данните си по
          всяко време.
        </p>
        <Link to="/privacy">Поверителност</Link>
      </section>
      <section className="landing-section landing-band">
        <h2>Направи първата стъпка</h2>
        <p>Откъдето и да започнеш, отнема около минута.</p>
        <Choices />
      </section>
    </div>
  );
}
