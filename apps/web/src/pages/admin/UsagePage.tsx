import { useGet } from '../../lib/api';
import { Empty, ErrorBox, PageHeading, Skeleton, Stat } from '../../components/ui';
import { date, number } from '../../lib/format';
import { AdminNav } from './AdminNav';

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
      <PageHeading title="Разход за AI" description="Текущ месечен бюджет и използване." />
      <AdminNav />
      <ErrorBox error={q.error} />
      {q.isPending ? (
        <Skeleton />
      ) : (
        q.data && (
          <>
            <div className="stats-grid">
              <Stat label="Разход" value={`${number(q.data.costEur)} €`} />
              <Stat label="Месечен таван" value={`${number(q.data.capEur)} €`} />
              <Stat label="Заявки" value={q.data.calls} />
              <Stat
                label="Входни / изходни токени"
                value={`${number(q.data.inputTokens, 0)} / ${number(q.data.outputTokens, 0)}`}
              />
            </div>
            <section className="panel">
              <h2>
                {q.data.month} · {q.data.model}
              </h2>
              {q.data.daily.map((d) => (
                <div className="list-row" key={d.day}>
                  <span>{date(d.day)}</span>
                  <strong>{d.calls} заявки</strong>
                </div>
              ))}
              {!q.data.daily.length && <Empty title="Няма платени заявки за месеца" />}
            </section>
          </>
        )
      )}
    </>
  );
}
