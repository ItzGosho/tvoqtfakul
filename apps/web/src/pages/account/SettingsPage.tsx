import { useNavigate } from 'react-router-dom';
import { api, useAction } from '../../lib/api';
import { queryClient, useMutation } from '../../lib/query';
import { ErrorBox, Field, PageHeading, Success } from '../../components/ui';

export function SettingsPage() {
  const navigate = useNavigate();
  const password = useAction('PUT', '/api/auth/password');
  const remove = useAction('DELETE', '/api/me', () => {
    queryClient.clear();
    queryClient.setQueryData(['/api/auth/me'], { user: null });
    navigate('/calculator');
  });
  const exportData = useMutation({
    mutationFn: () => api<unknown>('GET', '/api/me/export'),
    onSuccess: (data) => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'tvoqtfakul-moi-danni.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });
  const allSessions = useAction('POST', '/api/auth/logout-all', () => {
    queryClient.clear();
    queryClient.setQueryData(['/api/auth/me'], { user: null });
    navigate('/login');
  });
  return (
    <>
      <PageHeading title="Настройки" description="Управлявай достъпа и личните си данни." />
      <div className="detail-grid">
        <section className="panel stack">
          <h2>Смяна на парола</h2>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              password.mutate({ current: f.get('current'), next: f.get('next') });
            }}
          >
            <Field label="Текуща парола">
              {(id) => <input id={id} name="current" type="password" autoComplete="current-password" required />}
            </Field>
            <Field label="Нова парола" hint="Поне 10 символа.">
              {(id) => (
                <input id={id} name="next" type="password" autoComplete="new-password" minLength={10} required />
              )}
            </Field>
            <button className="primary" disabled={password.isPending}>
              Запази паролата
            </button>
          </form>
          <ErrorBox error={password.error} />
          {password.isSuccess && <Success>Паролата е сменена. Другите сесии са прекратени.</Success>}
          <button className="secondary" disabled={allSessions.isPending} onClick={() => allSessions.mutate(undefined)}>
            Излез от всички устройства
          </button>
          <ErrorBox error={allSessions.error} />
        </section>
        <section className="panel stack">
          <h2>Твоите данни</h2>
          <p>Изтегли копие на информацията от профила си като файл JSON.</p>
          <button className="secondary" disabled={exportData.isPending} onClick={() => exportData.mutate(undefined)}>
            {exportData.isPending ? 'Подготвям файла…' : 'Изтегли моите данни'}
          </button>
          <ErrorBox error={exportData.error} />
          <hr />
          <h2>Изтриване на профила</h2>
          <p>Това действие е окончателно. Ще бъдат изтрити профилът, оценките и целите ти.</p>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              remove.mutate({ password: new FormData(e.currentTarget).get('password') });
            }}
          >
            <Field label="Потвърди с паролата си">
              {(id) => <input id={id} name="password" type="password" autoComplete="current-password" required />}
            </Field>
            <label className="checkbox">
              <input type="checkbox" required />
              <span>Разбирам, че профилът ми ще бъде изтрит завинаги.</span>
            </label>
            <button className="danger" disabled={remove.isPending}>
              {remove.isPending ? 'Изтриване…' : 'Изтрий профила завинаги'}
            </button>
          </form>
          <ErrorBox error={remove.error} />
        </section>
      </div>
    </>
  );
}
