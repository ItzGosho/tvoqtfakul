// Препоръчителна (не задължителна) стъпка за всеки, който още не е минал бързия тест „Открий посока“.
// Резултатът от теста казва кои направления да покажем първи в калкулатора (влизаш, на косъм…).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass } from './icons';

const HIDDEN = 'tvoqtfakul:quiz-nudge-hidden';
const DIRECTIONS = 'tvoqtfakul:discover-directions';

/** Направленията от последния тест в този таб (за гост; влезлият ги има в профила). */
export function readQuizDirections(): string[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(DIRECTIONS) ?? '[]');
    return Array.isArray(v) ? v.filter((c): c is string => typeof c === 'string') : [];
  } catch {
    return [];
  }
}
export function saveQuizDirections(codes: string[]) {
  try {
    sessionStorage.setItem(DIRECTIONS, JSON.stringify(codes));
  } catch {
    /* без запазване: ще се покаже пак подканата */
  }
}

export function QuizNudge({ where }: { where: 'calculator' | 'profile' }) {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDDEN) === '1';
    } catch {
      return false;
    }
  });
  if (hidden) return null;
  return (
    <section className="panel quiz-nudge" aria-labelledby="quiz-nudge-title">
      <span className="quiz-nudge-icon" aria-hidden="true">
        <Compass size={22} />
      </span>
      <div>
        <p className="eyebrow">Препоръчително · около минута</p>
        <h2 id="quiz-nudge-title">Кажи ни накъде се насочваш</h2>
        <p>
          8 кратки въпроса за интересите ти.{' '}
          {where === 'calculator'
            ? 'После тук първо ще виждаш специалностите от твоите направления: къде влизаш и къде си на косъм.'
            : 'После в калкулатора първо ще виждаш специалностите от твоите направления.'}
        </p>
        <div className="actions">
          <Link className="primary" to="/directions">
            Направи теста
          </Link>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setHidden(true);
              try {
                localStorage.setItem(HIDDEN, '1');
              } catch {
                /* само за тази страница */
              }
            }}
          >
            Не сега
          </button>
        </div>
      </div>
    </section>
  );
}
