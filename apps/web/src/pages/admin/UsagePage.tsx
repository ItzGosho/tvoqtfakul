import { useGet } from '../../lib/api';
import { Empty, ErrorBox, PageHeading, Skeleton } from '../../components/ui';
import { Figures } from '../../components/facts';
import { date, number } from '../../lib/format';
import { upperFirst } from '../../lib/text';
import { AdminNav } from './AdminNav';

const monthName = (month: string) => {
  const d = new Date(`${month}-01T00:00:00`);
  return Number.isNaN(d.getTime())
    ? month
    : upperFirst(d.toLocaleDateString('bg-BG', { month: 'long', year: 'numeric' }));
};

export function UsagePage() {
  const q = useGet<{
    month: string;
    model: string;
    calls: number;
    inputTokens: number;
    outputTokens: number;
    costEur: number;
    capEur: number;
    daily: { day: string; calls: number; costEur?: number }[];
  }>('/api/admin/ai-usage');
  return (
    <>
      <PageHeading title="Разход за ИИ" description="Текущ месечен бюджет и използване." />
      <AdminNav />
      <ErrorBox error={q.error} />
      {q.isPending ? (
        <Skeleton />
      ) : (
        q.data && (
          <>
            <Figures
              label="Този месец"
              items={[
                ['Разход', `${number(q.data.costEur)} €`],
                ['Месечен таван', `${number(q.data.capEur)} €`],
                ['Заявки', number(q.data.calls, 0)],
                ['Входни / изходни токени', `${number(q.data.inputTokens, 0)} / ${number(q.data.outputTokens, 0)}`],
              ]}
            />
            <section className="panel">
              <h2>
                {monthName(q.data.month)} · {q.data.model}
              </h2>
              {q.data.daily.length ? (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Ден</th>
                        <th className="num">Заявки</th>
                        <th className="num">Разход</th>
                      </tr>
                    </thead>
                    <tbody>
                      {q.data.daily.map((d) => (
                        <tr key={d.day}>
                          <td>{date(d.day)}</td>
                          <td className="num">{number(d.calls, 0)}</td>
                          <td className="num">{d.costEur == null ? '—' : `${number(d.costEur)} €`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty title="Няма платени заявки за месеца" />
              )}
            </section>
          </>
        )
      )}
    </>
  );
}
