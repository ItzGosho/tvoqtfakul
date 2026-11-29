import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, ApiError, useGet } from '../../lib/api';
import { useQuery, useMutation, queryClient } from '../../lib/query';
import { useSession } from '../../lib/session';
import { ChoiceChips, Stepper } from '../../components/journey';
import { readDiscoverAnswers } from '../../components/SaveSheet';
import { saveQuizDirections } from '../../components/QuizNudge';
import { RecommendationResults } from '../../components/RecommendationResults';
import { ErrorBox, PageHeading, Skeleton } from '../../components/ui';
import { DirectionCatalogue } from './DirectionCatalogue';
import type { DiscoverQuestion, Recommendations } from '../../lib/types';
export function DirectionsPage() {
  const { user, flags, grades, gender } = useSession();
  const [params, setParams] = useSearchParams();
  const results = params.has('result');
  const [started, setStarted] = useState(false);
  // Каталогът е отделен изглед на адреса /directions?catalogue=1 (точката „Каталог“ в менюто). Чете се от
  // адреса при всяко рендериране: при клик в менюто компонентът не се зарежда наново.
  const catalogue = params.has('catalogue') && !results;
  const [showAll, setShowAll] = useState(false);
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
      saveQuizDirections(data.directions.map((d) => d.code));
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
  // 422 = влязъл ученик, който още не е правил теста: няма какво да покажем, показваме теста (не грешка).
  const noResultYet = stored.error instanceof ApiError && stored.error.status === 422;
  const result = submitted ?? stored.data;
  const question = questions.data?.questions[step];
  const raw = question ? answers[question.id] : undefined;
  const selected = Array.isArray(raw) ? raw : raw ? [raw] : [];
  if (results && result)
    return (
      <>
        <PageHeading
          title="Твоята посока"
          description="Направленията, които пасват на отговорите ти, защо и къде се учат."
        />
        <RecommendationResults initial={result} />
        <section className="result-next" aria-labelledby="result-next-title">
          <h2 id="result-next-title">Какво следва</h2>
          <p>Това е насока, не присъда. Разгледай и другите направления или сравни няколко.</p>
          <div className="actions">
            <Link className="secondary" to="/compare">
              Сравни направления
            </Link>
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
            <button className="text-button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
              Разгледай всички направления
            </button>
          </div>
          {flags?.ai_interview && (
            <p>
              Искаш по-подробно? <Link to={user ? '/interview' : '/login?next=%2Finterview'}>Говори с ИИ</Link>
            </p>
          )}
        </section>
        {showAll && <DirectionCatalogue />}
      </>
    );
  if (catalogue)
    return (
      <>
        <PageHeading
          title="Каталог на направленията"
          description="Всички 52 професионални направления. Отвори едно, за да видиш какво се учи, какво се работи и къде се учи."
        />
        <p className="catalogue-intro">
          Не знаеш откъде да започнеш? <Link to="/directions">Направи теста (8 въпроса, около минута)</Link>
        </p>
        <DirectionCatalogue />
      </>
    );
  return (
    <>
      <PageHeading
        title="Открий какво ти пасва"
        description={`${questions.data?.questions.length ?? 8} въпроса · около минута · без регистрация`}
      />
      <ErrorBox error={questions.error} retry={() => void questions.refetch()} />
      {noResultYet ? (
        <p role="status">Още нямаш посока. Отговори на въпросите и ще ти покажем направленията и университетите.</p>
      ) : (
        <ErrorBox error={stored.error} retry={() => void stored.refetch()} />
      )}
      {results && stored.isPending ? (
        <Skeleton />
      ) : started && question ? (
        <section className="panel quiz-panel">
          <Stepper current={step + 1} total={questions.data!.questions.length} />
          <h2>{question.title}</h2>
          {question.hint && <p className="quiz-hint">{question.hint}</p>}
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
        <section className="panel quiz-panel quiz-start">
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
      <p className="quiz-alt">
        <Link to="/directions?catalogue=1">Или разгледай всички 52 направления</Link>
      </p>
    </>
  );
}
