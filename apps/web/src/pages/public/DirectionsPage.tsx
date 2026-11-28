import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, useGet } from '../../lib/api';
import { useQuery, useMutation, queryClient } from '../../lib/query';
import { useSession } from '../../lib/session';
import { ChoiceChips, Stepper } from '../../components/journey';
import { readDiscoverAnswers } from '../../components/SaveSheet';
import { RecommendationResults } from '../../components/RecommendationResults';
import { ErrorBox, PageHeading, Skeleton } from '../../components/ui';
import { DirectionCatalogue } from './DirectionCatalogue';
import type { DiscoverQuestion, Recommendations } from '../../lib/types';
export function DirectionsPage() {
  const { user, flags, grades, gender } = useSession();
  const [params, setParams] = useSearchParams();
  const results = params.has('result');
  const [started, setStarted] = useState(false);
  const catalogue = params.has('catalogue');
  const setCatalogue = (visible: boolean) =>
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (visible) next.set('catalogue', '1');
      else next.delete('catalogue');
      return next;
    });
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState(readDiscoverAnswers);
  const questions = useGet<{ questions: DiscoverQuestion[] }>('/api/discover/questions');
  const [submitted, setSubmitted] = useState<Recommendations>();
  const stored = useQuery({
    queryKey: ['/api/discover/result', user?.id, answers, grades, gender],
    queryFn: () =>
      Array.isArray(answers.interests) && answers.interests.length
        ? api<Recommendations>('POST', '/api/discover', { ...answers, grades, gender })
        : api<Recommendations>('POST', '/api/recommendations', {}),
    enabled: results && !submitted && (!!user || !!answers.interests?.length),
  });
  const submit = useMutation({
    mutationFn: () => api<Recommendations>('POST', '/api/discover', { ...answers, grades, gender }),
    onSuccess: (data) => {
      setSubmitted(data);
      setParams({ result: '1' });
      void queryClient.invalidateQueries();
    },
  });
  useEffect(() => {
    try {
      sessionStorage.setItem('tvoqtfakul:discover', JSON.stringify(answers));
    } catch {
      /* memory-only fallback */
    }
  }, [answers]);
  const result = submitted ?? stored.data;
  const question = questions.data?.questions[step];
  const raw = question ? answers[question.id] : undefined;
  const selected = Array.isArray(raw) ? raw : raw ? [raw] : [];
  if (catalogue && !results)
    return (
      <>
        <PageHeading title="Направления" description="Търси по име или разгледай областите." />
        <DirectionCatalogue />
        <div className="actions">
          <button
            className="secondary"
            onClick={() => {
              setCatalogue(false);
              setStarted(false);
            }}
          >
            Открий посока
          </button>
        </div>
      </>
    );
  if (results && result)
    return (
      <>
        <PageHeading title="Твоята посока" description="Започни от интересите си и сравни възможностите." />
        <RecommendationResults initial={result} />
        <p>Това е насока, не присъда. Разгледай и другите направления или сравни няколко.</p>
        <div className="actions">
          <button
            className="secondary"
            onClick={() => {
              setParams({});
              setStarted(true);
              setStep(0);
            }}
          >
            Промени отговорите
          </button>
          <Link className="secondary" to="/compare">
            Сравни направления
          </Link>
          <button className="text-button" onClick={() => setCatalogue(!catalogue)}>
            Разгледай всички направления
          </button>
        </div>
        {catalogue && <DirectionCatalogue />}
        {flags?.ai_interview && (
          <p>
            Искаш по-подробно? <Link to={user ? '/interview' : '/login?next=%2Finterview'}>Говори с AI</Link>
          </p>
        )}
      </>
    );
  return (
    <>
      <PageHeading
        title="Открий какво ти пасва"
        description={`${questions.data?.questions.length ?? 8} въпроса · около минута · без регистрация`}
      />
      <ErrorBox error={questions.error} retry={() => void questions.refetch()} />
      <ErrorBox error={stored.error} retry={() => void stored.refetch()} />
      {results && stored.isPending ? (
        <Skeleton />
      ) : started && question ? (
        <section className="panel quiz-panel">
          <Stepper current={step + 1} total={questions.data!.questions.length} />
          <h2>{question.title}</h2>
          {question.hint && <p>{question.hint}</p>}
          <ChoiceChips
            label="Избери отговор"
            options={question.options}
            value={selected}
            multiple={question.type === 'multi'}
            max={question.max}
            onChange={(v) => setAnswers({ ...answers, [question.id]: question.type === 'multi' ? v : (v[0] ?? '') })}
          />
          <ErrorBox error={submit.error} />
          <div className="actions quiz-actions">
            <button
              className="secondary"
              onClick={() => (step ? setStep(step - 1) : setStarted(false))}
              disabled={submit.isPending}
            >
              Назад
            </button>
            {question.optional && step < questions.data!.questions.length - 1 && (
              <button
                className="text-button"
                disabled={submit.isPending}
                onClick={() => {
                  const next = { ...answers };
                  delete next[question.id];
                  setAnswers(next);
                  setStep(step + 1);
                }}
              >
                Пропусни
              </button>
            )}
            <button
              className="primary"
              disabled={submit.isPending || (!question.optional && !selected.length)}
              onClick={() =>
                step < questions.data!.questions.length - 1 ? setStep(step + 1) : submit.mutate(undefined)
              }
            >
              {submit.isPending
                ? 'Търсим посоката…'
                : step === questions.data!.questions.length - 1
                  ? 'Покажи посоката'
                  : 'Напред'}
            </button>
          </div>
        </section>
      ) : (
        <section className="panel quiz-panel">
          <h2>Започни от това, което обичаш</h2>
          <p>Избираш с бутони. Можеш да се върнеш и да промениш всеки отговор.</p>
          <button
            className="primary"
            disabled={!questions.data}
            onClick={() => {
              setParams({});
              setStarted(true);
            }}
          >
            Започни
          </button>
        </section>
      )}
      <button className="text-button" onClick={() => setCatalogue(!catalogue)}>
        {catalogue ? 'Скрий каталога' : 'Или разгледай всички 52 направления'}
      </button>
      {catalogue && <DirectionCatalogue />}
    </>
  );
}
