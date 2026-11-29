import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { queryClient, useMutation } from '../../lib/query';
import { useSession } from '../../lib/session';
import { ErrorBox, Field, StatusPage, authFieldError } from '../../components/ui';
import { Check, Shield } from '../../components/icons';
import type { User } from '../../lib/types';
import { homeFor } from '../../lib/routes';
import { unis } from '../../lib/format';

export function AuthPage({ register = false }: { register?: boolean }) {
  const { user, flags } = useSession();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const [visible, setVisible] = useState(false);
  const [role, setRole] = useState(search.get('role') === 'consultant' ? 'consultant' : 'student');
  const [uni, setUni] = useState('');
  const next = search.get('next');
  const safeNext =
    next?.startsWith('/') && !next.startsWith('//') && !next.includes('\\') && !/^\/(login|register)/.test(next)
      ? next
      : null;
  const mutation = useMutation({
    mutationFn: (body: unknown) =>
      api<{ user: User }>('POST', register ? '/api/auth/register' : '/api/auth/login', body),
    onSuccess: ({ user }) => {
      queryClient.clear();
      queryClient.setQueryData(['/api/auth/me'], { user });
      navigate(safeNext ?? homeFor(user), { replace: true });
    },
  });
  // Грешка, показана под поле (грешна парола, зает имейл), не се повтаря в общото каре.
  const shownOnField = ['name', 'email', 'password', 'consultantTitle', 'consultantProofUrl'].some((field) =>
    authFieldError(mutation.error, field),
  );
  if (user) return <Navigate to={homeFor(user)} replace />;
  if (register && flags && !flags.registration)
    return (
      <StatusPage title="Регистрацията временно е спряна" description="Ако вече имаш профил, можеш да влезеш.">
        <Link className="secondary" to="/login">
          Към вход
        </Link>
      </StatusPage>
    );
  return (
    <div className="auth-layout">
      <section className="auth-story">
        <h1>{register ? 'Създай профил' : 'Вход'}</h1>
        {register && role === 'consultant' ? (
          <p className="lede">
            Консултантите отговарят на въпросите на кандидат-студенти. Администратор проверява профила преди одобрение.
          </p>
        ) : (
          <>
            <p className="lede">
              {register
                ? 'Профилът пази избора ти, за да продължиш оттам, докъдето стигна.'
                : 'Продължи оттам, докъдето стигна.'}
            </p>
            <ul className="auth-benefits">
              <li>
                <Check size={18} />
                Оценките ти и балът по специалностите
              </li>
              <li>
                <Check size={18} />
                До 20 цели с шансовете ти за прием
              </li>
              <li>
                <Check size={18} />
                Въпроси към кариерен консултант
              </li>
            </ul>
          </>
        )}
      </section>
      <section className="panel auth-form" aria-label={register ? 'Регистрация' : 'Вход'}>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            mutation.mutate({
              email: f.get('email'),
              password: f.get('password'),
              ...(register && {
                name: f.get('name'),
                role,
                ...(role === 'teacher' && { school: f.get('school') }),
                ...(role === 'consultant' && {
                  consultantUni: uni || null,
                  consultantTitle: f.get('title'),
                  consultantProofUrl: f.get('proof'),
                  consultantHours: [1, 2, 3, 4, 5].map((day) => ({ day, from: '10:00', to: '16:00' })),
                }),
              }),
            });
          }}
        >
          {register && (
            <Field label="Име" error={authFieldError(mutation.error, 'name')}>
              {(id) => <input id={id} name="name" autoComplete="name" required maxLength={100} />}
            </Field>
          )}
          <Field label="Имейл" error={authFieldError(mutation.error, 'email')}>
            {(id) => <input id={id} name="email" type="email" autoComplete="email" required maxLength={200} />}
          </Field>
          <Field
            label="Парола"
            error={authFieldError(mutation.error, 'password')}
            hint={register ? 'Поне 10 символа.' : undefined}
          >
            {(id) => (
              <input
                id={id}
                name="password"
                type={visible ? 'text' : 'password'}
                autoComplete={register ? 'new-password' : 'current-password'}
                required
                minLength={register ? 10 : undefined}
                maxLength={200}
              />
            )}
          </Field>
          <button type="button" className="text-button" aria-pressed={visible} onClick={() => setVisible(!visible)}>
            {visible ? 'Скрий паролата' : 'Покажи паролата'}
          </button>
          {register && (flags?.consultants !== false || flags?.teacher_registration) && (
            <Field label="Аз съм">
              {(id) => (
                <select id={id} value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="student">Кандидат-студент</option>
                  {flags?.consultants !== false && <option value="consultant">Кариерен консултант</option>}
                  {flags?.teacher_registration && <option value="teacher">Учител</option>}
                </select>
              )}
            </Field>
          )}
          {register && role === 'consultant' && (
            <>
              <Field
                label="Университет"
                hint="Общият консултант помага по общи въпроси и за университети без свой консултант."
              >
                {(id) => (
                  <select id={id} value={uni} onChange={(e) => setUni(e.target.value)}>
                    <option value="">Общ консултант (не съм към университет)</option>
                    {Object.entries(unis).map(([code, name]) => (
                      <option key={code} value={code}>
                        {name}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Длъжност" error={authFieldError(mutation.error, 'consultantTitle')}>
                {(id) => (
                  <input id={id} name="title" required minLength={2} maxLength={120} placeholder="Кариерен център" />
                )}
              </Field>
              <Field
                label="Линк към официална страница, на която си посочен"
                hint="Напр. страницата на кариерния център с екипа. Администратор я проверява преди одобрение."
                error={authFieldError(mutation.error, 'consultantProofUrl')}
              >
                {(id) => <input id={id} name="proof" type="url" required pattern="https://.*" maxLength={500} />}
              </Field>
              <p className="auth-note">
                {uni ? 'Използвай служебния си имейл на университета. ' : ''}Работното време по подразбиране е пон–пет
                10:00–16:00; ще можеш да го смениш след вход.
              </p>
            </>
          )}
          {register && role === 'teacher' && (
            <Field label="Училище">{(id) => <input id={id} name="school" required maxLength={200} />}</Field>
          )}
          {!shownOnField && <ErrorBox error={mutation.error} />}
          <button className="primary" disabled={mutation.isPending}>
            {mutation.isPending ? 'Момент…' : register ? 'Създай профил' : 'Влез'}
          </button>
        </form>
        <p>
          {register ? 'Вече имаш профил?' : 'Нямаш профил?'}{' '}
          {register ? (
            <Link to={`/login${safeNext ? `?next=${encodeURIComponent(safeNext)}` : ''}`}>Влез</Link>
          ) : flags?.registration ? (
            <Link to={`/register${safeNext ? `?next=${encodeURIComponent(safeNext)}` : ''}`}>Регистрирай се</Link>
          ) : (
            <span>Регистрацията е спряна.</span>
          )}
        </p>
        <small>
          <Shield size={14} /> Данните ти се пазят в твоя профил. <Link to="/privacy">Поверителност</Link>
        </small>
      </section>
    </div>
  );
}
