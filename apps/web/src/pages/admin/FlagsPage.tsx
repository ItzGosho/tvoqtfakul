import { api, useGet } from '../../lib/api';
import { queryClient, useMutation } from '../../lib/query';
import { ErrorBox, PageHeading, Skeleton } from '../../components/ui';
import { AdminNav } from './AdminNav';

export function FlagsPage() {
  const q = useGet<{ key: string; enabled: boolean; description?: string }[]>('/api/admin/flags');
  const m = useMutation({
    mutationFn: ({ key, enabled }: { key: string; enabled: boolean }) =>
      api('PUT', `/api/admin/flags/${key}`, { enabled }),
    onSuccess: () => queryClient.invalidateQueries(),
  });
  const names: Record<string, string> = {
    registration: 'Регистрация',
    teacher_registration: 'Регистрация на учители',
    ai_interview: 'AI интервю',
    demo_mode: 'Демо режим',
    teacher_dashboard: 'Учителско табло',
  };
  return (
    <>
      <PageHeading title="Флагове на платформата" description="Управлявайте достъпните функции." />
      <AdminNav />
      <ErrorBox error={q.error ?? m.error} />
      {q.isPending ? (
        <Skeleton />
      ) : (
        <section className="panel">
          {q.data?.map((f) => (
            <label className="flag-row" key={f.key}>
              <div>
                <strong>{names[f.key] ?? f.key}</strong>
                <p>{f.description}</p>
                <small>{f.key}</small>
              </div>
              <input
                type="checkbox"
                role="switch"
                checked={f.enabled}
                disabled={m.isPending}
                onChange={(e) => m.mutate({ key: f.key, enabled: e.target.checked })}
              />
            </label>
          ))}
        </section>
      )}
    </>
  );
}
