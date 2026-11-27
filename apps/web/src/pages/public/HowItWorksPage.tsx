import { useGet } from '../../lib/api';
import { ErrorBox, PageHeading, Skeleton, Stat } from '../../components/ui';
import { number, unis } from '../../lib/format';

export function AccuracyPage() {
  const q = useGet<{
    pairs: number;
    mae: number;
    median: number;
    within1: number;
    model: string;
    universities: string[];
    byYear: { from: number; to: number; pairs: number; mae: number }[];
  }>('/bal/v1/accuracy');
  return (
    <>
      <PageHeading
        title="Колко точни сме?"
        description="Показваме и несигурността, за да можеш да направиш информиран избор."
      />
      <ErrorBox error={q.error} />
      {q.isPending ? (
        <Skeleton />
      ) : (
        q.data && (
          <>
            <div className="stats-grid">
              <Stat label="Сравнения между години" value={q.data.pairs} />
              <Stat label="Средна абсолютна грешка" value={`${number(q.data.mae)} т.`} />
              <Stat label="Медианна грешка" value={`${number(q.data.median)} т.`} />
              <Stat label="В рамките на 1 точка" value={`${number(q.data.within1 * 100, 0)}%`} />
            </div>
            <section className="panel stack">
              <h2>Как проверяваме прогнозата?</h2>
              <p>{q.data.model}</p>
              <p>Сравняваме прогнози с реални публикувани резултати. Средната грешка определя зоната „На косъм“.</p>
              <p>Покрити университети: {q.data.universities.map((u) => unis[u] ?? u).join(', ')}.</p>
              <p>Резултатите важат за наличните данни и не са гаранция за прием.</p>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Години</th>
                      <th>Сравнения</th>
                      <th>Средна грешка</th>
                    </tr>
                  </thead>
                  <tbody>
                    {q.data.byYear.map((r) => (
                      <tr key={r.from}>
                        <td>
                          {r.from} – {r.to}
                        </td>
                        <td>{r.pairs}</td>
                        <td>{number(r.mae)} т.</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )
      )}
    </>
  );
}
