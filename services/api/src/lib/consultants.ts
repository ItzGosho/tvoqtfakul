/**
 * Кариерни консултанти: служители на университетите (кариерен център, прием, студентски съвет)
 * или общ консултант, който не е към университет. Регистрацията иска служебен имейл на домейна на
 * университета и линк към официална страница, на която човекът е посочен; администраторът одобрява ръчно.
 */
import { and, eq } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { users, type WorkingHours } from '../db/schema.js';
import { places, universityByCode } from './places.js';

/** Домейн на университета от сайта му (без www/www1). */
export function uniDomain(code: string): string | null {
  const u = places().universities.find((x) => x.code === code);
  if (!u?.website) return null;
  return new URL(u.website).hostname.replace(/^www\d*\./, '');
}

/** Имейлът е на домейна на университета или на негов поддомейн (напр. fmi.uni-sofia.bg). */
export function emailMatchesUni(email: string, code: string): boolean {
  const domain = uniDomain(code);
  const host = email.split('@')[1]?.toLowerCase();
  return !!domain && !!host && (host === domain || host.endsWith(`.${domain}`));
}

const DAY_NAMES = ['', 'пон', 'вт', 'ср', 'чет', 'пет', 'съб', 'нед'];

/** Сега в София: ден 1–7 и „ЧЧ:ММ“. */
export function sofiaNow(at = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Sofia',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(get('weekday')) + 1;
  return { day, time: `${get('hour')}:${get('minute')}` };
}

export function isOnline(hours: WorkingHours | null | undefined, at = new Date()): boolean {
  const now = sofiaNow(at);
  return (hours ?? []).some((h) => h.day === now.day && h.from <= now.time && now.time < h.to);
}

/** „пон–пет 10:00–16:00“ или по дни, ако часовете са различни. */
export function describeHours(hours: WorkingHours | null | undefined): string {
  if (!hours?.length) return 'Няма зададено работно време';
  const sorted = [...hours].sort((a, b) => a.day - b.day || a.from.localeCompare(b.from));
  const same = sorted.every((h) => h.from === sorted[0]!.from && h.to === sorted[0]!.to);
  const consecutive = sorted.every((h, i) => i === 0 || h.day === sorted[i - 1]!.day + 1);
  if (same && consecutive && sorted.length > 1)
    return `${DAY_NAMES[sorted[0]!.day]}–${DAY_NAMES[sorted.at(-1)!.day]} ${sorted[0]!.from}–${sorted[0]!.to}`;
  return sorted.map((h) => `${DAY_NAMES[h.day]} ${h.from}–${h.to}`).join(', ');
}

export const hoursSchema = {
  type: 'array',
  maxItems: 21,
  items: {
    type: 'object',
    required: ['day', 'from', 'to'],
    additionalProperties: false,
    properties: {
      day: { type: 'integer', minimum: 1, maximum: 7 },
      from: { type: 'string', pattern: '^([01][0-9]|2[0-3]):[0-5][0-9]$' },
      to: { type: 'string', pattern: '^([01][0-9]|2[0-3]):[0-5][0-9]$' },
    },
  },
} as const;

type ConsultantRow = {
  id: string;
  name: string;
  consultantUni: string | null;
  consultantTitle: string | null;
  consultantHours: WorkingHours | null;
};

export const consultantCard = (c: ConsultantRow) => ({
  id: c.id,
  name: c.name,
  title: c.consultantTitle,
  uni: c.consultantUni,
  uniName: c.consultantUni ? (universityByCode(c.consultantUni)?.name ?? c.consultantUni) : null,
  hours: c.consultantHours ?? [],
  hoursText: describeHours(c.consultantHours),
  online: isOnline(c.consultantHours),
});

/** Одобрените и неблокирани консултанти. */
export const approvedConsultants = (db: Db) =>
  db
    .select({
      id: users.id,
      name: users.name,
      consultantUni: users.consultantUni,
      consultantTitle: users.consultantTitle,
      consultantHours: users.consultantHours,
    })
    .from(users)
    .where(and(eq(users.role, 'consultant'), eq(users.teacherStatus, 'approved'), eq(users.blocked, false)));

/** Към кого отива въпрос за `uni` (или общ): консултант на университета → общ консултант → никой. */
export async function routeQuestion(db: Db, uni: string | null) {
  const all = await approvedConsultants(db);
  const forUni = uni ? all.filter((c) => c.consultantUni === uni) : [];
  const general = all.filter((c) => c.consultantUni === null);
  if (forUni.length) return { target: 'uni' as const, consultants: forUni.map(consultantCard) };
  if (general.length) return { target: 'general' as const, consultants: general.map(consultantCard) };
  return { target: 'none' as const, consultants: [] as ReturnType<typeof consultantCard>[] };
}
