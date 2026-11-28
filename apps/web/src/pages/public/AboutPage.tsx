import { Link } from 'react-router-dom';
import { BookOpen, Compass, Target, GraduationCap, Check, Shield, Users } from '../../components/icons';
import { useSession } from '../../lib/session';
import { homeFor } from '../../lib/routes';
function Choices() {
  return (
    <div className="landing-choices">
      <Link className="panel choice" to="/directions">
        <Compass size={26} />
        <strong>Не знам какво да уча</strong>
        <span>Кратък тест по интересите ти · 8 въпроса</span>
      </Link>
      <Link className="panel choice" to="/compare">
        <Target size={26} />
        <strong>Чудя се между няколко неща</strong>
        <span>Сравни направления или специалности</span>
      </Link>
      <Link className="panel choice" to="/directions?catalogue=1">
        <BookOpen size={26} />
        <strong>Търся конкретна специалност</strong>
        <span>Каталог на всички 52 направления</span>
      </Link>
    </div>
  );
}
function Example() {
  return (
    <article className="panel landing-example">
      <span className="eyebrow">Пример · какво представлява</span>
      <h2>Информатика и компютърни науки</h2>
      <p>4 години бакалавър · математика, програмиране, алгоритми, бази данни</p>
      <hr />
      <p>
        <strong>Може да ти хареса, ако</strong> обичаш да решаваш логически задачи.
      </p>
      <p>
        <strong>Къде се учи:</strong> 4 университета в София, Пловдив и Варна, с такси, общежития и възможности за
        работа и учене.
      </p>
      <p className="muted">Всеки факт е с линк към официален източник.</p>
      <Link to="/directions/4.6">Виж цялото описание</Link>
    </article>
  );
}
export function AboutPage() {
  const { user } = useSession();
  return (
    <div className="landing">
      <section className="landing-hero" id="start">
        <div>
          <p className="eyebrow">ЗА КАНДИДАТ-СТУДЕНТИ</p>
          <h1>Не знаеш какво да учиш? Нормално е.</h1>
          <p className="lede">
            „Твоят факултет“ ти помага да откриеш посока по интересите си, да разбереш какво представляват
            специалностите и къде се учат — с факти от 8 университета и консултанти, които отговарят на въпросите ти.
          </p>
          {user && (
            <Link className="primary" to={homeFor(user)}>
              Към моето табло
            </Link>
          )}
          <p className="landing-trust">
            <Shield size={17} /> Безплатно · Тестът е без регистрация · Всеки факт с източник
          </p>
        </div>
        <Choices />
      </section>
      <section className="landing-section">
        <p className="eyebrow">СТЪПКА ПО СТЪПКА</p>
        <h2>От „не знам“ до план</h2>
        <div className="landing-features">
          {[
            {
              icon: Compass,
              title: 'Открий посока',
              text: '8 въпроса с бутони дават до 4 направления и обясняват защо, с 2–3 специалности за всяко.',
              to: '/directions',
            },
            {
              icon: GraduationCap,
              title: 'Разбери какво представлява',
              text: 'Какво се учи, колко години, какво се работи после и къде: такси, общежития, учене и работа.',
              to: '/directions/4.6',
            },
            {
              icon: Target,
              title: 'Попитай',
              text: 'AI помощник отговаря по нашите данни с източник; ако не знае, те насочва към кариерен консултант.',
              to: '/directions/4.6',
            },
            {
              icon: BookOpen,
              title: 'Кандидатствай',
              text: 'Шансове по официалната формула, дати на ДЗИ, втори изпит и план за БЕЛ.',
              to: '/calculator',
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
      <details className="panel reading-disclosure landing-how">
        <summary>Как работи</summary>
        <ol className="landing-steps">
          <li>
            <h3>Отговори на 8 въпроса</h3>
            <p>Интереси, силни предмети, практика или теория, колко години си готов да учиш, град.</p>
          </li>
          <li>
            <h3>Разгледай и сравни</h3>
            <p>Прочети какво представлява всяко направление и сложи 2–3 едно до друго.</p>
          </li>
          <li>
            <h3>Питай и кандидатствай</h3>
            <p>Задай въпрос на консултант, провери шансовете си и следи сроковете.</p>
          </li>
        </ol>
      </details>
      <Example />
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
        <details className="reading-disclosure">
          <summary>Как проверяваме данните</summary>
          <ul className="landing-proof">
            {[
              'Всяка формула е с линк към официалния документ на университета.',
              'Ако университетът не публикува минимум, показваме само бала.',
              'AI помощникът отговаря само по нашите данни и казва, когато не знае.',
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
        </details>
      </section>
      <details className="panel reading-disclosure">
        <summary>За кариерни консултанти</summary>
        <div className="landing-teachers">
          <Users size={32} />
          <div>
            <h2>За кариерни консултанти</h2>
            <p>
              Работите в университет и помагате на кандидат-студенти? Регистрирайте се със служебния си имейл, задайте
              работно време и отговаряйте на въпросите им.
            </p>
          </div>
          <Link className="secondary" to="/register?role=consultant">
            Регистрация за консултанти
          </Link>
        </div>
      </details>
      <section className="landing-section">
        <h2>Твоят избор. Твоите данни.</h2>
        <p>
          Без реклами и проследяване. Разговорът с AI помощника се изтрива 6 часа след последното съобщение. Можеш да
          изтеглиш или изтриеш данните си по всяко време.
        </p>
        <Link to="/privacy">Поверителност</Link>
      </section>
      <section className="landing-section landing-band">
        <h2>Направи първата стъпка</h2>
        <p>Откъдето и да започнеш, отнема около минута.</p>
        <a className="primary" href="#start">
          Направи първата стъпка
        </a>
      </section>
    </div>
  );
}
