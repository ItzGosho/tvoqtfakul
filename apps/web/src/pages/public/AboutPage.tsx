import { Link } from 'react-router';
import { BookOpen, Chart, Check, Compass, Shield, Users } from '../../components/icons';
import { Source } from '../../components/ui';
import { useGet } from '../../lib/api';
import { number, unis } from '../../lib/format';
import { homeFor } from '../../lib/routes';
import { useSession } from '../../lib/session';
import type { DirectionProfile, WhereToStudy } from '../../lib/types';

// Трите входа са и в навигацията, затова иконите са същите като там.
function Choices() {
  return (
    <div className="landing-choices">
      <Link className="panel choice" to="/directions">
        <Compass size={26} />
        <strong>Не знам какво да уча</strong>
        <span>Кратък тест по интересите ти · 8 въпроса</span>
      </Link>
      <Link className="panel choice" to="/compare">
        <Chart size={26} />
        <strong>Чудя се между няколко неща</strong>
        <span>Сравни до 3 направления или специалности</span>
      </Link>
      <Link className="panel choice" to="/directions?catalogue=1">
        <BookOpen size={26} />
        <strong>Търся конкретна специалност</strong>
        <span>Търси по име в каталога на 52-те направления</span>
      </Link>
    </div>
  );
}

const STEPS = [
  {
    title: 'Открий посока',
    text: '8 въпроса с бутони дават до 4 направления, всяко с причина и 2–3 специалности.',
    link: 'Започни теста',
    to: '/directions',
  },
  {
    title: 'Разбери и сравни',
    text: 'Какво се учи, какво се работи после и къде: такси, общежития, учене и работа. Ако нещо не е ясно, попитай.',
    link: 'Сравни направления',
    to: '/compare',
  },
  {
    title: 'Провери шансовете си',
    text: 'Балът по официалната формула на университета, датите на ДЗИ, втори изпит и план за БЕЛ.',
    link: 'Сметни бала си',
    to: '/calculator',
  },
];

interface ExampleDirection {
  name: string;
  profile: DirectionProfile | null;
  whereToStudy: WhereToStudy[];
}
const EXAMPLE = '4.6';
const euro = (v: number) => `${number(v, Number.isInteger(v) ? 0 : 2)} €`;
const uniShort = (w: WhereToStudy) => unis[w.uni] ?? w.uniName;

// Пример с живите данни на едно направление: всяко число е с линк към източника си.
function Example() {
  const q = useGet<ExampleDirection>(`/api/directions/${EXAMPLE}`);
  const d = q.data;
  const p = d?.profile;
  if (!d || !p) return null;
  const fees = d.whereToStudy.filter((w) => w.amenities.fee?.stateFundedPerYear != null);
  const fee = fees.sort((a, b) => a.amenities.fee!.stateFundedPerYear! - b.amenities.fee!.stateFundedPerYear!)[0];
  const dorms = d.whereToStudy.filter((w) => w.amenities.dormPrice?.min != null);
  const dorm = dorms.sort((a, b) => a.amenities.dormPrice!.min! - b.amenities.dormPrice!.min!)[0];
  const income = p.employment[0];
  const fit = p.goodFit[0];
  return (
    <article className="panel landing-example">
      <header>
        <h3>{d.name}</h3>
        <p>{p.summary}</p>
      </header>
      <dl className="landing-facts">
        {p.years.bachelor != null && (
          <div>
            <dt>Колко се учи</dt>
            <dd className="landing-fact-number">{p.years.bachelor} години</dd>
            <dd>
              бакалавър, в {d.whereToStudy.length} университета (
              {[...new Set(d.whereToStudy.map((w) => w.city))].join(', ')})
            </dd>
            <dd>
              <Source url={p.sources[0]?.url}>Източник</Source>
            </dd>
          </div>
        )}
        {fee && (
          <div>
            <dt>Такса, държавна поръчка</dt>
            <dd className="landing-fact-number">от {euro(fee.amenities.fee!.stateFundedPerYear!)} на година</dd>
            <dd>
              {uniShort(fee)}, {fee.amenities.fee!.year}
            </dd>
            <dd>
              <Source url={fee.amenities.fee!.sourceUrl ?? undefined}>Източник</Source>
            </dd>
          </div>
        )}
        {dorm && (
          <div>
            <dt>Общежитие</dt>
            <dd className="landing-fact-number">от {euro(dorm.amenities.dormPrice!.min!)} на месец</dd>
            <dd>
              {uniShort(dorm)}, {dorm.amenities.dormPrice!.year}
            </dd>
            <dd>
              <Source url={dorm.amenities.dormPrice!.sourceUrl ?? undefined}>Източник</Source>
            </dd>
          </div>
        )}
        {income && (
          <div>
            <dt>Доход на завършилите</dt>
            <dd className="landing-fact-number">
              {number(Number(income.value), 0)} {income.unit === 'евро' ? '€' : income.unit}
            </dd>
            <dd>
              {income.indicator}
              {income.year ? `, ${income.year}` : ''}
            </dd>
            <dd>
              <Source url={income.sourceUrl ?? undefined}>Източник</Source>
            </dd>
          </div>
        )}
      </dl>
      {fit && (
        <p className="landing-fit">
          <strong>{fit.text}</strong> <span>Защо: {fit.basis}.</span>
        </p>
      )}
      <footer>
        <Link className="secondary" to={`/directions/${EXAMPLE}`}>
          Виж цялото описание
        </Link>
      </footer>
    </article>
  );
}

const NUMBERS = [
  ['1203', 'специалности с бал по официалната формула (от 1210)'],
  ['50', 'направления с описание какво представляват (от 52)'],
  ['84', 'учебни плана с предметите в 1-ви курс'],
  ['25', 'университета в 11 града с такси, общежития и Еразъм+'],
];

export function AboutPage() {
  const { user } = useSession();
  return (
    <div className="landing">
      <section className="landing-hero" id="start">
        <div>
          <h1>Не знаеш какво да учиш? Нормално е.</h1>
          <p className="lede">
            Отговори на 8 въпроса и виж кои направления ти подхождат и защо. После разбери какво се учи, къде, срещу
            каква такса и какъв ще е балът ти.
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
        <h2>От „не знам“ до план</h2>
        <ol className="landing-path">
          {STEPS.map((s) => (
            <li key={s.title}>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              <Link to={s.to}>{s.link}</Link>
            </li>
          ))}
        </ol>
      </section>

      <section className="landing-section">
        <h2>Как изглежда едно направление</h2>
        <p className="landing-intro">
          Така е описано всяко от 50-те направления. Числата са от данните на сайта, всяко с линк към официалния
          източник.
        </p>
        <Example />
      </section>

      <section className="landing-section">
        <h2>Източници вместо обещания</h2>
        <dl className="landing-stats">
          {NUMBERS.map(([n, label]) => (
            <div key={n}>
              <dt>{label}</dt>
              <dd>{n}</dd>
            </div>
          ))}
        </dl>
        <ul className="landing-proof">
          {[
            'Всяка формула е с линк към официалния документ на университета.',
            'Ако университетът не публикува минимум, показваме само бала, без да гадаем.',
            'ИИ помощникът отговаря по нашите данни и казва, когато не знае.',
          ].map((t) => (
            <li key={t}>
              <Check size={18} />
              {t}
            </li>
          ))}
        </ul>
        <Link to="/how-it-works">Как работи прогнозата</Link>
      </section>

      <section className="landing-section">
        <h2>Твоят избор. Твоите данни.</h2>
        <p>
          Без реклами и проследяване. Разговорът с ИИ помощника се изтрива 6 часа след последното съобщение. Можеш да
          изтеглиш или изтриеш данните си по всяко време.
        </p>
        <Link to="/privacy">Поверителност</Link>
      </section>

      <details className="panel reading-disclosure landing-consultants">
        <summary>За кариерни консултанти</summary>
        <div className="landing-teachers">
          <Users size={28} />
          <p>
            Работите в университет и помагате на кандидат-студенти? Регистрирайте се със служебния си имейл, задайте
            работно време и отговаряйте на въпросите им.
          </p>
          <Link className="secondary" to="/register?role=consultant">
            Регистрация за консултанти
          </Link>
        </div>
      </details>

      <section className="landing-band">
        <h2>Около минута до първите направления</h2>
        <p>Тестът е без регистрация. Ако вече знаеш какво те интересува, започни от другаде.</p>
        <div className="landing-band-actions">
          <Link className="primary" to="/directions">
            Започни теста · 8 въпроса
          </Link>
          <Link to="/compare">Сравни</Link>
          <Link to="/directions?catalogue=1">Каталог</Link>
        </div>
      </section>
    </div>
  );
}
