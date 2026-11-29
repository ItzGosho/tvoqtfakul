import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Check, ExternalLink } from './icons';
import { ApiError, useGet } from '../lib/api';
import type { ProgrammeDetail } from '../lib/types';
import { safeUrl } from '../lib/format';
export function PageHeading({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <header className="page-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="lede">{description}</p>}
      </div>
      {children}
    </header>
  );
}
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {hint && <small>{hint}</small>}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export function ErrorBox({ error, retry }: { error: unknown; retry?: () => void }) {
  if (!error) return null;
  return (
    <div role="alert" className="notice error">
      <AlertCircle size={20} />
      <div>
        <strong>
          {error instanceof ApiError && error.status >= 500
            ? 'Временно недостъпно'
            : 'Не успяхме да завършим действието'}
        </strong>
        <p>{error instanceof Error ? error.message : 'Опитай отново.'}</p>
        {error instanceof ApiError &&
          error.body.errors?.map((e, i) => (
            <p key={i}>
              Ред {e.row}: {e.error}
            </p>
          ))}
        {error instanceof ApiError && error.status === 429 && <p>Опитай по-късно.</p>}
        {retry && (
          <button className="text-button" onClick={retry}>
            Опитай отново
          </button>
        )}
      </div>
    </div>
  );
}
export function Skeleton() {
  return (
    <div className="skeletons" role="status" aria-label="Зареждане">
      <div />
      <div />
      <div />
      <span className="sr-only">Зареждане…</span>
    </div>
  );
}
/** Празно място в списък или колона: заглавие и по желание изречение и едно действие. Без икона. */
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {children}
    </div>
  );
}
/** Цяла страница за състояние (несъществуващ адрес, грешка): заглавие, едно изречение, действия. */
export function StatusPage({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="status-page">
      <h1>{title}</h1>
      <p className="lede">{description}</p>
      <div className="actions">{children}</div>
    </section>
  );
}
export function Success({ children }: { children: ReactNode }) {
  return (
    <div className="notice success" role="status">
      <Check size={20} />
      <span>{children}</span>
    </div>
  );
}
export function Source({ url, children = 'Официален източник' }: { url?: string; children?: ReactNode }) {
  const href = safeUrl(url);
  return href ? (
    <a className="source" href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <ExternalLink size={13} />
      <span className="sr-only"> (нов прозорец)</span>
    </a>
  ) : (
    <span className="muted">Източникът не е предоставен.</span>
  );
}
export function Forecast({ url, programmeId }: { url?: string; programmeId?: string }) {
  const source = useGet<ProgrammeDetail>(`/bal/v1/programmes/${programmeId}`, !!programmeId && !url);
  const href = url ?? source.data?.source.url;
  return (
    <p className="forecast">
      Прогноза по миналогодишни минимуми, не гаранция за прием.{' '}
      {href ? (
        <Source url={href}>Минимумите на университета</Source>
      ) : (
        'Източниците са в страницата на всяка специалност.'
      )}{' '}
      <Link to="/how-it-works">Как работи прогнозата</Link>
    </p>
  );
}
export function Stat({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <div className="stat panel">
      <span>{label}</span>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </div>
  );
}
export function Confirm({
  title,
  description,
  onConfirm,
  onCancel,
  busy,
}: {
  title: string;
  description: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  return (
    <section className="notice warning" role="alert">
      <div>
        <strong>{title}</strong>
        <p>{description}</p>
        <div className="actions">
          <button className="danger" onClick={onConfirm} disabled={busy}>
            Потвърди
          </button>
          <button className="secondary" onClick={onCancel}>
            Отказ
          </button>
        </div>
      </div>
    </section>
  );
}

export function authFieldError(error: unknown, field: string): string | undefined {
  if (!(error instanceof ApiError)) return;
  if (
    error.body.fields?.some((item) => item.field.split(/[./]/).includes(field)) ||
    (error.status === 409 && field === 'email') ||
    (error.status === 401 && field === 'password')
  )
    return error.message;
}
