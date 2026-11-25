import { Link } from 'react-router-dom';
import { BookOpen, Compass, Target } from '../../components/icons';

export function AboutPage() {
  return (
    <>
      <section className="home-hero">
        <p className="eyebrow">ПОСОКАТА Е ТВОЯ. НИЕ ДАВАМЕ ЯСНОТА.</p>
        <h1>
          След училище
          <br />
          започва твоят <em>курс.</em>
        </h1>
        <p className="lede">
          Свържи интересите си с реалните възможности за прием. С оценки, източници и план за следващата стъпка.
        </p>
        <div className="actions">
          <Link className="primary" to="/calculator">
            Изчисли своя бал
          </Link>
          <Link className="secondary" to="/directions">
            Намери посока
          </Link>
        </div>
        <small>Безплатно · Без регистрация за калкулатора</small>
      </section>
      <div className="cards-grid feature-grid">
        {[
          {
            icon: Target,
            title: 'Виж възможностите',
            text: 'Сравни бала си с публикуваните минимуми за прием.',
            to: '/calculator',
          },
          {
            icon: Compass,
            title: 'Открий интересите си',
            text: 'Разгледай направленията и какво ще учиш в тях.',
            to: '/directions',
          },
          {
            icon: BookOpen,
            title: 'Подготви следващата стъпка',
            text: 'Направи седмичен план за ДЗИ по БЕЛ.',
            to: '/dzi',
          },
        ].map((f) => (
          <Link className="panel feature" to={f.to} key={f.to}>
            <f.icon size={30} />
            <h2>{f.title}</h2>
            <p>{f.text}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
