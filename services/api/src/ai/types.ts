import type { Turn } from '../db/schema.js';
import type { Direction } from '../lib/data.js';
import type { TokenUsage } from './budget.js';

export const MAX_TURNS = 10;

export interface EngineReply {
  reply: string;
  done: boolean;
  directions: { code: string; why: string }[];
  summary: string;
  usage?: { model: string } & TokenUsage;
}

/** Двигател за интервюто: Claude (истински AI) или демо (записан сценарий, без мрежа). */
export interface InterviewEngine {
  readonly name: 'claude' | 'demo';
  next(input: {
    history: Turn[];
    directions: Direction[];
    mustFinish: boolean;
    grades: Record<string, number>;
  }): Promise<EngineReply>;
}

export const GREETING =
  'Здравей! Ще ти задам до 10 кратки въпроса, за да ти предложа 3–5 професионални направления, които може да ти пасват. ' +
  'Няма верни и грешни отговори, а разговорът се изтрива след края – пазим само резултата.\n\n' +
  'Първи въпрос: С какво се занимаваш с удоволствие, когато никой не те кара – в свободното време, в училище или онлайн?';
