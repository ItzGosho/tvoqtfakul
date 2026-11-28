/**
 * План за подготовка за ДЗИ по БЕЛ (модул M4, решение Q13: само БЕЛ).
 * Детерминиран: седмиците до изпита се разпределят между темите от официалната програма
 * (литературни теми + езикови теми), с есе на всеки две седмици и пробни изпити накрая
 * по истински минали изпити на МОН.
 */
import { data, dziDates } from './data.js';

interface BelVariant {
  programme_doc_url: string;
  sample_tasks_doc_url: string;
  duration_minutes: number;
  max_points: number;
  pass_threshold_points: number;
  tasks_total: number;
  task_types: Record<string, number>;
  topics: { language_topics: string[]; literature_topics: string[] };
}

export interface PlanWeek {
  week: number;
  start: string; // YYYY-MM-DD (понеделник)
  focus: string[];
  tasks: string[];
  hours: number;
  kind: 'learn' | 'mock' | 'final';
}

const DAY = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

function monday(d: Date): Date {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = (x.getUTCDay() + 6) % 7;
  return new Date(x.getTime() - dow * DAY);
}

export function belPlan(opts: { from?: Date; hoursPerWeek?: number } = {}) {
  const from = opts.from ?? new Date();
  const hours = Math.min(20, Math.max(1, opts.hoursPerWeek ?? 4));
  const subj = data().dziProgrammes.BEL as { name: string; variants: Record<string, BelVariant> };
  const v = Object.values(subj.variants)[0]!;
  const exam = new Date(dziDates().belDzi);
  const start = monday(from);
  const weeks = Math.max(0, Math.floor((monday(exam).getTime() - start.getTime()) / (7 * DAY)));

  const papers = data()
    .pastPapers.filter((p) => p.subject === 'BEL')
    .map((p) => ({
      year: Number(p.year),
      session: p.session!,
      url: p.test_url || p.key_url || '',
      keyUrl: p.key_url || null,
    }))
    .filter((p) => p.url)
    .sort((a, b) => b.year - a.year);

  const lit = v.topics.literature_topics;
  const lang = v.topics.language_topics;
  const plan: PlanWeek[] = [];

  // Последните седмици: пробни изпити (до 3), ако има време; иначе само последната.
  const mockWeeks = weeks >= 8 ? 3 : weeks >= 3 ? 1 : 0;
  const learnWeeks = Math.max(0, weeks - mockWeeks);
  // Всяка учебна седмица: една литературна тема + една езикова (циклично), есе на всяка втора.
  const perWeek = learnWeeks > 0 ? Math.max(1, Math.ceil((lit.length + lang.length) / (2 * learnWeeks))) : 0;

  let li = 0;
  let gi = 0;
  for (let w = 0; w < learnWeeks; w++) {
    const focus: string[] = [];
    for (let k = 0; k < perWeek; k++) {
      focus.push(`Литература: ${lit[li++ % lit.length]}`);
      focus.push(`Език: ${lang[gi++ % lang.length]}`);
    }
    const tasks = [
      'Преговор на произведенията по темата (по 1 страница бележки за всяко)',
      '20–25 тестови задачи с избираем и кратък отговор по езиковата тема',
    ];
    if (w % 2 === 1)
      tasks.push(
        'Аргументативен текст (есе или интерпретативно съчинение) за 120 минути, после самопроверка по критериите за 30 точки',
      );
    plan.push({ week: w + 1, start: iso(new Date(start.getTime() + w * 7 * DAY)), focus, tasks, hours, kind: 'learn' });
  }
  for (let m = 0; m < mockWeeks; m++) {
    const paper = papers[m % Math.max(1, papers.length)];
    const w = learnWeeks + m;
    plan.push({
      week: w + 1,
      start: iso(new Date(start.getTime() + w * 7 * DAY)),
      focus: ['Пробен изпит при реални условия'],
      tasks: [
        paper
          ? `Реши ДЗИ ${paper.session === 'May' ? 'май' : 'август'} ${paper.year} за ${v.duration_minutes} минути: ${paper.url}`
          : `Реши примерния тест на МОН: ${v.sample_tasks_doc_url}`,
        'Провери с ключа и запиши кои типове задачи губят най-много точки',
        'Повтори тези теми през останалите дни от седмицата',
      ],
      hours,
      kind: m === mockWeeks - 1 ? 'final' : 'mock',
    });
  }

  return {
    exam: {
      date: dziDates().belDzi,
      durationMinutes: v.duration_minutes,
      maxPoints: v.max_points,
      passPoints: v.pass_threshold_points,
    },
    weeksLeft: weeks,
    hoursPerWeek: hours,
    taskTypes: v.task_types,
    sources: { programme: v.programme_doc_url, sampleTasks: v.sample_tasks_doc_url, dates: dziDates().sourceUrl },
    pastPapers: papers,
    essayCriteria: (() => {
      const c = data().essayCriteria;
      return {
        task: c._meta.task,
        maxPoints: c._meta.max_points,
        sourceUrl: c._meta.format_source_url,
        parametersUrl: c._meta.parameters_source_url,
        note: c._meta.breakdown_note,
        types: [c.types.interpretive, c.types.essay],
      };
    })(),
    weeks: plan,
    note:
      weeks === 0
        ? 'Изпитът е тази седмица или е минал. Фокусирай се върху един пълен пробен тест и почивка.'
        : weeks < 4
          ? 'Остава малко време: приоритет са пробните тестове и езиковите норми, които носят бързи точки.'
          : null,
  };
}
