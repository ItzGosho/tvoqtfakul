import { Stepper } from '../../components/journey';
import { RecommendationResults } from '../../components/RecommendationResults';
import { useQuery } from '../../lib/query';
import type { Recommendations } from '../../lib/types';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, useGet } from '../../lib/api';
import { useMutation, queryClient } from '../../lib/query';
import { useSession } from '../../lib/session';
import { Confirm, ErrorBox, Field, PageHeading, Skeleton } from '../../components/ui';
import type { Interview } from '../../lib/types';

export function InterviewPage() {
  const { flags } = useSession();
  const [params, setParams] = useSearchParams();
  const id = params.get('id');
  const status = useGet<{ enabled: boolean; engine: string; reason: string; maxTurns: number }>('/api/ai/status');
  const restored = useGet<Interview>(`/api/ai/interviews/${id}`, !!id);
  const [interview, setInterview] = useState<Interview>();
  const [messages, setMessages] = useState<{ role: string; content: string }[]>([]);
  const [text, setText] = useState('');
  const [confirm, setConfirm] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (restored.data) {
      setInterview(restored.data);
      setMessages((restored.data.transcript ?? []).map((m) => ({ role: m.role, content: m.text })));
    }
  }, [restored.data]);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'instant', block: 'nearest' });
  }, [messages]);
  const start = useMutation({
    mutationFn: () => api<Interview>('POST', '/api/ai/interviews'),
    onSuccess: (d) => {
      setInterview(d);
      setMessages(d.reply ? [{ role: 'assistant', content: d.reply }] : []);
      setParams({ id: d.id! });
    },
  });
  const send = useMutation({
    mutationFn: (content: string) => api<Interview>('POST', `/api/ai/interviews/${id}/messages`, { text: content }),
    onSuccess: (d) => {
      setInterview(d);
      setMessages((m) =>
        d.done
          ? []
          : [...m, { role: 'user', content: text }, ...(d.reply ? [{ role: 'assistant', content: d.reply }] : [])],
      );
      setText('');
      if (d.done) {
        queryClient.setQueryData([`/api/ai/interviews/${id}`], { ...d, status: 'done', transcript: [] });
        void queryClient.invalidateQueries();
      }
    },
  });
  const remove = useMutation({
    mutationFn: () => api('DELETE', `/api/ai/interviews/${id}`),
    onSuccess: () => {
      queryClient.setQueryData([`/api/ai/interviews/${id}`], undefined);
      setParams({});
      setInterview(undefined);
      setMessages([]);
      setConfirm(false);
    },
  });
  const done = interview?.done || interview?.status === 'done' || !!interview?.result;
  const recommendations = useQuery({
    queryKey: ['/api/recommendations', interview?.result?.directions],
    queryFn: () =>
      api<Recommendations>('POST', '/api/recommendations', {
        directions: interview?.result?.directions.map((d) => d.code),
      }),
    enabled: !!done && !!interview?.result,
  });
  if (flags && !flags.ai_interview) return <div className="notice warning">ИИ интервюто е временно недостъпно.</div>;
  return (
    <>
      <PageHeading
        title="Какво те вълнува?"
        description="Кратък разговор за интересите ти. Без верни и грешни отговори."
      />
      <div className="interview-layout">
        <aside className="panel interview-sidebar">
          <h2>Как протича</h2>
          <p>Разкажи какво обичаш да правиш, какви задачи ти се отдават и как си представяш бъдещето.</p>
          <ol>
            <li>Сподели интересите си</li>
            <li>Помисли за силните си страни</li>
            <li>Разгледай предложените посоки</li>
          </ol>
          <p className="interview-note">Предложенията са отправна точка. Изборът остава твой.</p>
          <Link to="/directions">Разгледай всички направления</Link>
        </aside>
        <section className="panel chat-panel">
          <div className="chat-heading">
            <div>
              <h2>Разговор с ИИ</h2>
              {/* По време на разговора напредъкът е в лентата отдолу, не и тук. */}
              {(!id || done) && (
                <p>{done ? 'Твоите предложения са готови' : `Около ${status.data?.maxTurns ?? 10} кратки въпроса`}</p>
              )}
            </div>
            {(interview?.engine ?? status.data?.engine) === 'demo' && <span className="badge">Демо режим</span>}
          </div>
          {id && !done && (
            <Stepper
              label="Въпрос"
              current={Math.min((interview?.turn ?? 0) + 1, status.data?.maxTurns ?? 10)}
              total={status.data?.maxTurns ?? 10}
            />
          )}
          <ErrorBox error={status.error} />
          <ErrorBox error={restored.error} />
          <ErrorBox error={start.error} />
          <ErrorBox error={send.error} />
          <ErrorBox error={remove.error} />
          {id && restored.isPending && !interview ? (
            <Skeleton />
          ) : done && messages.length === 0 ? null : (
            <div className="messages" aria-live="polite" tabIndex={0} aria-label="Разговор">
              {!id ? (
                <div className="chat-welcome">
                  <p>Ще ти задам няколко въпроса, за да намерим направления, близки до интересите ти.</p>
                  <button
                    className="primary"
                    onClick={() => start.mutate(undefined)}
                    disabled={start.isPending || !status.data?.enabled}
                  >
                    Започни разговора
                  </button>
                  {status.data && !status.data.enabled && <p>Интервюто е временно недостъпно.</p>}
                </div>
              ) : (
                messages.map((m, i) => (
                  <div key={i} className={`message ${m.role}`}>
                    <span>{m.role === 'user' ? 'Ти' : 'ИИ'}</span>
                    <p>{m.content}</p>
                  </div>
                ))
              )}
              {send.isPending && (
                <p className="muted" role="status">
                  Подготвям следващия въпрос…
                </p>
              )}
              <div ref={end} />
            </div>
          )}
          {done && interview?.result && (
            <div className="fit-results">
              <h2>Посоки, които си струва да разгледаш</h2>
              <p>{interview.result.summary}</p>
              {interview.result.directions.map((d) => (
                <Link className="fit-result" key={d.code} to={`/directions/${d.code}`}>
                  <h3>{d.name}</h3>
                  <p>{d.why}</p>
                </Link>
              ))}
            </div>
          )}
          {id && interview?.status !== 'aborted' && !done && (
            <form
              className="chat-compose"
              onSubmit={(e) => {
                e.preventDefault();
                if (text.trim()) send.mutate(text.trim());
              }}
            >
              <Field label="Твоят отговор">
                {(inputId) => (
                  <textarea
                    id={inputId}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                      // Enter изпраща, Shift+Enter е нов ред.
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        e.currentTarget.form?.requestSubmit();
                      }
                    }}
                    maxLength={1000}
                    required
                    rows={2}
                    placeholder="Разкажи с няколко думи…"
                  />
                )}
              </Field>
              <div className="section-line">
                <small>{text.length}/1000</small>
                <button className="primary" disabled={send.isPending || !text.trim()}>
                  Изпрати
                </button>
              </div>
            </form>
          )}
          {interview?.status === 'aborted' && (
            <div className="notice">
              Този разговор е прекратен.{' '}
              <button
                className="text-button"
                onClick={() => {
                  setParams({});
                  setInterview(undefined);
                  setMessages([]);
                }}
              >
                Започни нов разговор
              </button>
            </div>
          )}
          <p className="chat-privacy">Разговорът се изтрива след края. Пазим само предложените направления.</p>
          {id && !done && (
            <button className="text-button" onClick={() => setConfirm(true)}>
              Прекрати и изтрий разговора
            </button>
          )}
          {confirm && (
            <Confirm
              title="Да изтрием ли този разговор?"
              description="Отговорите ще бъдат изтрити."
              busy={remove.isPending}
              onCancel={() => setConfirm(false)}
              onConfirm={() => remove.mutate(undefined)}
            />
          )}
        </section>
      </div>
      <ErrorBox error={recommendations.error} retry={() => void recommendations.refetch()} />
      {recommendations.data && (
        <RecommendationResults
          initial={{
            ...recommendations.data,
            directions: interview?.result?.directions ?? recommendations.data.directions,
          }}
        />
      )}
    </>
  );
}
