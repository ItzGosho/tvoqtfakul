import { Link } from 'react-router';
import { useGet } from '../../lib/api';
import { ErrorBox, PageHeading, Skeleton, Stat } from '../../components/ui';
import { number, unis } from '../../lib/format';

interface Accuracy {
  pairs: number;
  mae: number;
  median: number;
  within1: number;
  model: string;
  universities: string[];
  byYear: { from: number; to: number; pairs: number; mae: number }[];
}

/** Как стигаме до трите колони и колко се е разминавала прогнозата там, където може да се провери. */
export function HowItWorksPage() {
  const q = useGet<Accuracy>('/bal/v1/accuracy');
  const margin = q.data ? `${number(q.data.mae)} т.` : 'средната грешка';
  const covered = q.data?.universities.map((u) => unis[u] ?? u).join(', ');
  return (
    <>
      <PageHeading
        title="Как работи прогнозата"
        description="Откъде идват колоните „Влизаш“, „На косъм“ и „Нереалистично“ и докъде може да им се вярва."
      />
      <section className="how-section">
        <h2>Как се смята</h2>
        <ol className="how-steps">
          <li>
            <strong>Балът</strong> се смята точно по официалната формула на университета за съответната година. Всяка
            формула има източник и е проверена: при всички оценки 6,00 трябва да дава максимума, който университетът
            обявява.
          </li>
          <li>
            <strong>Сравнението</strong> е с минималния бал от последната година, в която университетът го е публикувал.
            Тазгодишният минимум не е известен предварително, затова това е прогноза, а не гаранция.
          </li>
          <li>
            <strong>Колоните:</strong> „Влизаш“, ако балът ти е поне колкото минимума; „На косъм“, ако не ти достигат до{' '}
            {margin}; „Нереалистично“, ако разликата е по-голяма.
          </li>
          <li>
            <strong>Без минимум</strong> (минимални балове публикуват само СУ, ПУ, МУ-София, МУ-Пловдив и УАСГ;
            останалите не) показваме само бала, без колона.
          </li>
        </ol>
      </section>
      <ErrorBox error={q.error} />
      {q.isPending ? (
        <Skeleton />
      ) : (
        q.data && (
          <section className="how-section">
            <h2>Колко се разминава прогнозата</h2>
            <p>
              Проверихме модела върху минали години: прогнозата за дадена година е минимумът от предходната, а после я
              сравнихме с реално публикувания минимум.
            </p>
            <p className="notice">
              Проверката обхваща само {covered}: единственият университет, който публикува минимуми за няколко поредни
              години. За останалите университети точността не е измерена.
            </p>
            <div className="stats-grid">
              <Stat label="Сравнения (специалност и година)" value={q.data.pairs} />
              <Stat label="Средна разлика" value={`${number(q.data.mae)} т.`} />
              <Stat label="Медианна разлика" value={`${number(q.data.median)} т.`} />
              <Stat label="До 1 точка разлика" value={`${number(q.data.within1 * 100, 0)}%`} />
            </div>
            <div className="table-scroll" tabIndex={0} role="region" aria-label="Таблица (може да се скролва)">
              <table>
                <caption className="sr-only">Разлика между прогнозата и реалния минимум по години</caption>
                <thead>
                  <tr>
                    <th>Години</th>
                    <th>Сравнения</th>
                    <th>Средна разлика</th>
                  </tr>
                </thead>
                <tbody>
                  {q.data.byYear.map((r) => (
                    <tr key={r.from}>
                      <td>
                        {r.from} → {r.to}
                      </td>
                      <td>{r.pairs}</td>
                      <td>{number(r.mae)} т.</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted">
              Средната разлика ({margin}) е ширината на зоната „На косъм“. Виж и{' '}
              <Link to="/privacy">какви данни пазим</Link>.
            </p>
          </section>
        )
      )}
    </>
  );
}
