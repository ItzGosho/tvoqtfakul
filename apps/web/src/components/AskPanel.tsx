// „Попитай“: ИИ помощник, който отговаря само по данните на сайта, с източници.
// Ако няма проверена информация, предлага въпрос към консултант или официалния контакт на университета.
// Гост: разговорът е само в този браузър (6 часа). Влязъл: на сървъра, също 6 часа.
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import { useSession } from '../lib/session';
import { ExternalLink, Globe, MessageCircle, X } from './icons';
import { ErrorBox } from './ui';
import type { AskContext, AssistantAnswer, ChatMessage, Escalation } from '../lib/types';

const KEY = 'tvoqtfakul:assistant';
const TTL = 6 * 3600_000;

function readGuest(): ChatMessage[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { at: number; messages: ChatMessage[] } | null;
    if (!raw || Date.now() - raw.at > TTL) return [];
    return raw.messages;
  } catch {
    return [];
  }
}
function writeGuest(messages: ChatMessage[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), messages: messages.slice(-30) }));
  } catch {
    /* без локално хранилище разговорът е само в паметта */
  }
}

/** Отговорът: редовете, които започват с „•“, стават списък; останалите са абзаци. */
function AnswerText({ text }: { text: string }) {
  const blocks: (string | string[])[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('•')) {
      const item = line.replace(/^•\s*/, '');
      const last = blocks[blocks.length - 1];
      if (Array.isArray(last)) last.push(item);
      else blocks.push([item]);
    } else blocks.push(line);
  }
  return (
    <>
      {blocks.map((b, i) =>
        Array.isArray(b) ? (
          <ul key={i}>
            {b.map((item, j) => (
              <li key={j}>{item}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{b}</p>
        ),
      )}
    </>
  );
}

function AskConsultant({ escalate, context }: { escalate: Escalation; context: string | null }) {
  const { user } = useSession();
  const { pathname } = useLocation();
  const questionId = useId();
  const [text, setText] = useState('');
  const [share, setShare] = useState(false);
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<unknown>();
  if (escalate.target === 'none' || !escalate.consultants) {
    const c = escalate.contact;
    return (
      <div className="escalate">
        <strong>Все още няма консултант{escalate.uniName ? ` за ${escalate.uniName}` : ''} при нас.</strong>
        <p>Най-бързо е да питаш директно университета:</p>
        {c ? (
          <ul>
            {c.email && (
              <li>
                Имейл: <a href={`mailto:${c.email}`}>{c.email}</a>
              </li>
            )}
            {c.phone && <li>Телефон: {c.phone}</li>}
            {c.url && (
              <li>
                <a href={c.url} target="_blank" rel="noreferrer">
                  Страница за прием <ExternalLink size={14} />
                </a>
              </li>
            )}
          </ul>
        ) : (
          <p>Отвори страницата на университета, за който питаш, и потърси „Прием“ или „Кандидатстудентска кампания“.</p>
        )}
      </div>
    );
  }
  const who =
    escalate.target === 'uni'
      ? `кариерен консултант от ${escalate.uniName ?? 'университета'}`
      : 'общ кариерен консултант';
  if (!user)
    return (
      <div className="escalate">
        {escalate.online && (
          <span className="consultant-online">
            <span aria-hidden="true" />
            На линия сега
          </span>
        )}
        <p>
          Можеш да зададеш въпроса на {who}
          {escalate.online ? ' (на линия сега)' : ''}. За това е нужен профил, за да видиш отговора.
        </p>
        <Link className="secondary" to={`/register?next=${encodeURIComponent(pathname)}`}>
          Регистрирай се, за да питаш
        </Link>
      </div>
    );
  if (user.role !== 'student') return null;
  if (state === 'sent')
    return (
      <div className="escalate">
        <p>
          Изпратено. Отговорът ще е в <Link to="/questions">Моите въпроси</Link>.
        </p>
      </div>
    );
  return (
    <form
      className="escalate"
      onSubmit={(e) => {
        e.preventDefault();
        setState('sending');
        setError(undefined);
        api('POST', '/api/questions', {
          uni: escalate.uni,
          text,
          ...(context && { context: context.slice(0, 200) }),
          shareDirections: share,
        })
          .then(() => setState('sent'))
          .catch((err: unknown) => {
            setError(err);
            setState('idle');
          });
      }}
    >
      {escalate.online && (
        <span className="consultant-online">
          <span aria-hidden="true" />
          На линия сега
        </span>
      )}
      <label htmlFor={questionId}>
        Питай {who}
        {escalate.online ? ' · на линия сега' : ' · ще отговори в работното си време'}
      </label>
      <textarea
        id={questionId}
        required
        minLength={10}
        maxLength={2000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Напиши въпроса си. Не пиши лични данни като ЕГН или адрес."
      />
      <label className="checkbox">
        <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} /> Покажи на консултанта
        моите посоки от теста
      </label>
      <ErrorBox error={error} />
      <button className="primary" disabled={state === 'sending' || text.trim().length < 10}>
        {state === 'sending' ? 'Изпращане…' : 'Изпрати въпроса'}
      </button>
    </form>
  );
}

export function AskPanel({ context, label }: { context: AskContext; label?: string }) {
  const { user, flags } = useSession();
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();
  const [remaining, setRemaining] = useState<number | null>(null);
  const [limitReached, setLimitReached] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    if (user)
      api<{ messages: ChatMessage[] }>('GET', '/api/assistant/chat')
        .then((r) => setMessages(r.messages))
        .catch(() => setMessages([]));
    else setMessages(readGuest());
  }, [open, user]);
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [messages]);

  if (flags && flags.assistant === false) return null;

  async function send() {
    const q = question.trim();
    if (q.length < 2) return;
    setPending(true);
    setError(undefined);
    const at = new Date().toISOString();
    const history = messages.slice(-6).map(({ role, text }) => ({ role, text: text.slice(0, 3000) }));
    try {
      const r = await api<AssistantAnswer>('POST', '/api/assistant/ask', {
        question: q,
        context,
        ...(!user && { history }),
      });
      const next: ChatMessage[] = [
        ...messages,
        { role: 'user', text: q, at },
        {
          role: 'assistant',
          text: r.answer,
          sources: r.sources,
          web: r.web,
          escalate: r.escalate,
          at: new Date().toISOString(),
        },
      ];
      setMessages(next);
      if (!user) writeGuest(next);
      setRemaining(r.remaining);
      setQuestion('');
    } catch (err) {
      if (err instanceof ApiError && err.status === 429 && !user) setLimitReached(true);
      else setError(err);
    } finally {
      setPending(false);
    }
  }

  function clear() {
    setMessages([]);
    if (user) void api('DELETE', '/api/assistant/chat').catch(() => undefined);
    else writeGuest([]);
  }

  return (
    <section className="ask" aria-label="Попитай">
      {!open ? (
        <button className="secondary ask-open" aria-expanded={false} onClick={() => setOpen(true)}>
          <MessageCircle size={18} /> Попитай{label ? ` за ${label}` : ''}
        </button>
      ) : (
        <div className="panel ask-panel">
          <div className="section-line">
            <h2>
              <MessageCircle size={20} /> Попитай
            </h2>
            <button className="text-button" aria-label="Затвори" onClick={() => setOpen(false)}>
              <X size={18} />
            </button>
          </div>
          <p className="muted">
            Отговарям по проверените данни на сайта, а ако там няма отговор, търся в официалните сайтове на
            университетите и МОН. Винаги посочвам източника. Ако не намеря нищо сигурно, ще те насоча към консултант или
            към университета. Разговорът се пази 6 часа{user ? '' : ' само в този браузър'}.
          </p>
          <div className="ask-messages" aria-live="polite" tabIndex={0} role="region" aria-label="Разговор с помощника">
            {messages.map((m, i) => (
              <div key={i} className={`ask-message ${m.role}`}>
                <span className="ask-author">{m.role === 'user' ? 'Ти' : 'Помощник'}</span>
                {m.role === 'assistant' ? <AnswerText text={m.text} /> : <p>{m.text}</p>}
                {m.web && (
                  <p className="ask-web-note">
                    <Globe size={14} /> Намерих го онлайн, в официален сайт. Не е проверено от нас: отвори източника.
                  </p>
                )}
                {!!m.sources?.length && (
                  <ul className="ask-sources">
                    {m.sources.map((s) => (
                      <li key={s.url + s.title}>
                        <a href={s.url} target="_blank" rel="noreferrer">
                          {s.title} <ExternalLink size={13} />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                {m.escalate && i === messages.length - 1 && (
                  <AskConsultant escalate={m.escalate} context={label ?? null} />
                )}
              </div>
            ))}
            <div ref={endRef} />
          </div>
          {limitReached ? (
            <div className="escalate">
              <p>Изчерпа 20-те въпроса за днес без профил. Регистрацията е безплатна и отнема минута.</p>
              <Link className="primary" to="/register">
                Регистрирай се
              </Link>
            </div>
          ) : (
            <form
              className="ask-form"
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <label htmlFor={inputId} className="sr-only">
                Твоят въпрос
              </label>
              <input
                id={inputId}
                value={question}
                maxLength={500}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Напр. Има ли общежития? Колко години се учи?"
              />
              <button className="primary" disabled={pending || question.trim().length < 2}>
                {pending ? 'Търся…' : 'Питай'}
              </button>
            </form>
          )}
          <ErrorBox error={error} />
          <div className="ask-footer">
            {remaining !== null && <small>Остават {remaining} въпроса за днес без профил.</small>}
            {!!messages.length && (
              <button className="text-button" onClick={clear}>
                Изтрий разговора
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
