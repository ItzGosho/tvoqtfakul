import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { queryClient, useMutation } from '../lib/query';
import { useSession } from '../lib/session';
import { ErrorBox, Field, authFieldError } from './ui';
import type { Profile, User } from '../lib/types';

export function readDiscoverAnswers() {
  try {
    return JSON.parse(sessionStorage.getItem('tvoqtfakul:discover') ?? '{}') as Record<string, string | string[]>;
  } catch {
    return {};
  }
}
export function SaveSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { grades, gender, flags } = useSession();
  const [login, setLogin] = useState(false);
  const [visible, setVisible] = useState(false);
  // Retain successful authentication if saving fails, so retry never registers twice.
  const authenticated = useRef<User | null>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const element = dialog.current!;
    element.showModal();
    return () => {
      element.close();
      previous?.focus();
      if (authenticated.current) {
        queryClient.setQueryData(['/api/auth/me'], { user: authenticated.current });
        void queryClient.invalidateQueries();
      }
    };
  }, []);
  const mutation = useMutation({
    mutationFn: async (form: FormData) => {
      if (!authenticated.current) {
        const { user } = await api<{ user: User }>('POST', login ? '/api/auth/login' : '/api/auth/register', {
          email: form.get('email'),
          password: form.get('password'),
          ...(!login && { name: form.get('name'), role: 'student' }),
        });
        authenticated.current = user;
      }
      if (authenticated.current.role !== 'student') throw new Error('Само ученически профил може да запазва цели.');
      const current = await api<Profile>('GET', '/api/me/profile');
      const targets = [...new Set([...current.targets, id])];
      if (targets.length > 20) throw new Error('Можеш да запазиш до 20 цели.');
      const profile = await api<Profile>('PUT', '/api/me/profile', {
        grades: { ...current.grades, ...grades },
        gender: gender ?? current.gender,
        targets,
      });
      const answers = readDiscoverAnswers();
      if (Array.isArray(answers.interests) && answers.interests.length)
        await api('POST', '/api/discover', { ...answers, grades: profile.grades });
      // Без queryClient.clear(): изчистеният кеш презарежда страницата отдолу и затваря този прозорец
      // преди съобщението за успех. Данните се обновяват на място.
      queryClient.setQueryData(['/api/auth/me'], { user: authenticated.current });
      queryClient.setQueryData(['/api/me/profile'], await api<Profile>('GET', '/api/me/profile'));
      void queryClient.invalidateQueries();
    },
  });
  return (
    <dialog ref={dialog} className="save-sheet" aria-labelledby="save-title" onCancel={onClose} onClose={onClose}>
      <button className="secondary sheet-close" onClick={onClose} aria-label="Затвори">
        ×
      </button>
      <h2 id="save-title">
        {mutation.isSuccess ? 'Целта е запазена' : login ? 'Влез и запази целта' : 'Запази своята цел'}
      </h2>
      {mutation.isSuccess ? (
        <div role="status">
          <p>Запазено. Виж в Моите цели.</p>
          <Link className="primary" to="/dashboard" onClick={onClose}>
            Виж в Моите цели
          </Link>
        </div>
      ) : (
        <>
          <p>Оценките и посоката ти остават с теб.</p>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              mutation.mutate(new FormData(e.currentTarget));
            }}
          >
            {!login && (
              <Field label="Име" error={authFieldError(mutation.error, 'name')}>
                {(inputId) => <input id={inputId} name="name" autoComplete="name" required maxLength={100} />}
              </Field>
            )}
            <Field label="Имейл" error={authFieldError(mutation.error, 'email')}>
              {(inputId) => (
                <input id={inputId} name="email" type="email" autoComplete="email" required maxLength={200} />
              )}
            </Field>
            <Field
              label="Парола"
              error={authFieldError(mutation.error, 'password')}
              hint={!login ? 'Поне 10 символа.' : undefined}
            >
              {(inputId) => (
                <input
                  id={inputId}
                  name="password"
                  type={visible ? 'text' : 'password'}
                  autoComplete={login ? 'current-password' : 'new-password'}
                  required
                  minLength={login ? undefined : 10}
                  maxLength={200}
                />
              )}
            </Field>
            <button type="button" className="text-button" aria-pressed={visible} onClick={() => setVisible(!visible)}>
              {visible ? 'Скрий паролата' : 'Покажи паролата'}
            </button>
            <ErrorBox error={mutation.error} />
            {!login && flags?.registration === false && (
              <p>Регистрацията временно е спряна. Можеш да влезеш със съществуващ профил.</p>
            )}
            <button className="primary" disabled={mutation.isPending || (!login && flags?.registration === false)}>
              {mutation.isPending
                ? 'Запазване…'
                : authenticated.current
                  ? 'Опитай пак'
                  : login
                    ? 'Влез и запази'
                    : 'Създай профил и запази'}
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setLogin(!login);
                mutation.reset();
              }}
            >
              {login ? 'Създай нов профил' : 'Имам профил → Вход'}
            </button>
          </form>
        </>
      )}
    </dialog>
  );
}
