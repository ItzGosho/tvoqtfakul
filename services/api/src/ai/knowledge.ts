/**
 * База знания на AI помощника: само нашите данни, всеки откъс с източник (линк).
 *
 *   направления (ПМС 125) · профили „Какво представлява“ · РСВУ · университети (общежития, форми,
 *   удобства, такси, контакти) · срокове · специалности (от услугата за бал)
 *
 * Търсенето е просто и обяснимо: думи → основи (първите 5 букви) → тежест по рядкост (idf),
 * плюс бонус за откъси, свързани със страницата, от която се пита (направление, специалност, университет).
 */
import { amenities } from '../lib/amenities.js';
import { UNI_CODES } from '../lib/calendar.js';
import { data } from '../lib/data.js';
import { places } from '../lib/places.js';
import { profiles } from '../lib/profiles.js';

export interface KnowledgeDoc {
  id: string;
  title: string;
  text: string;
  url: string;
  /** dir:4.6, uni:SU, prog:<id>, topic:dorms … – за бонус по контекст. */
  tags: string[];
}

export interface ProgrammeLite {
  id: string;
  uni: string;
  name: string;
  faculty: string;
  form: string;
  directionCode: string | null;
}

const STOP = new Set(
  (
    'и в във на за с със от до по при към след през без над под пред между да не ли се си ще е са съм си сме сте бъде ' +
    'има няма как какво какви каква какъв кой коя кое кои колко къде кога защо дали може мога можеш искам трябва ' +
    'този тази това тези там тук ми ти му ѝ ни ви им мен теб нас вас аз ти той тя то ние вие те моя мой мое мои ' +
    'много малко още вече само също или ако че но а нещо някой всеки всички най по- докато когато защото понеже ' +
    'обаче нали който която което които дори вместо значи даже the a an is of'
  ).split(/\s+/),
);

/** Окончания за членуване и множествено число; махаме едно, после крайната гласна. */
const ENDINGS = ['ията', 'ата', 'ята', 'ите', 'ото', 'ето', 'ът', 'ят'].sort((a, b) => b.length - a.length);
/** Различни форми със същия смисъл → една основа. */
const CANON: Record<string, string> = {
  уч: 'уч',
  уча: 'уч',
  учи: 'уч',
  учен: 'уч',
  учим: 'уч',
  учиш: 'уч',
  учат: 'уч',
  струв: 'цен',
  ценат: 'цен',
};

/** Много лек стемер за български: „таксата“/„такси“ → „такс“, „работя“/„работа“ → „работ“. */
export function stem(w: string): string {
  if (/^\d/.test(w)) return w;
  let x = w;
  // Само най-дългото съвпадащо окончание и само ако остава основа от поне 4 букви („работа“ не е „раб-ота“).
  const end = ENDINGS.find((e) => x.endsWith(e));
  if (end && x.length - end.length >= 4) x = x.slice(0, -end.length);
  if (x.length > 3 && /[аяоеиу]$/.test(x)) x = x.slice(0, -1);
  x = x.slice(0, 6);
  return CANON[x] ?? x;
}

export const tokenize = (s: string) =>
  s
    .toLocaleLowerCase('bg')
    .replace(/[^\p{L}\p{N}.]+/gu, ' ')
    .split(' ')
    .map((w) => w.replace(/^\.+|\.+$/g, ''))
    .filter((w) => w.length >= 2 && !STOP.has(w))
    .map(stem)
    .filter((w) => w.length >= 2);

/** Думи, по които хората питат, без да са в текста на откъса (индексират се, но не се показват). */
const KEYWORDS: [RegExp, string][] = [
  [/:dorms$|:dormprice$/, 'общежитие настаняване цена наем колко струва'],
  [/:workstudy$|:individualplan$/, 'работа учене едновременно индивидуален план задочно форма'],
  [/:fees?(:|$)/, 'такса цена колко струва плащане годишно'],
  [/:careers$/, 'работа след завършване реализация професия професии работят завършилите'],
  [/:years$/, 'продължителност години семестри колко дълго'],
  [/:what$/, 'какво се учи предмети изучава'],
  [/:fit$/, 'подходящо подхожда за мен харесва'],
  [/^cal:/, 'срок дата кога кандидатстване краен'],
  [/:erasmus$/, 'чужбина обмен семестър'],
  [/:scholarships$/, 'стипендия стипендии пари'],
  [/:contacts$/, 'контакт телефон имейл връзка питам'],
  [/:career$/, 'кариерен център стаж работа'],
  [/:life$/, 'спорт клубове стол храна'],
  [/:access$/, 'увреждане достъпност рампа'],
  [/:formula$/, 'бал формула изпит матура ДЗИ'],
  [/:minimums$/, 'минимален бал прием класиране'],
  [/:emp:/, 'безработица реализация работа заплата доход'],
];
const keywordsOf = (id: string) =>
  KEYWORDS.filter(([re]) => re.test(id))
    .map(([, k]) => k)
    .join(' ');

/** Синоними на университетите → таг `uni:XX`. */
// \b в JavaScript не познава кирилица, затова границите на думите са с \p{L}.
const w = (src: string) => new RegExp(`(?<!\\p{L})(?:${src})(?!\\p{L})`, 'iu');
const UNI_ALIASES: [RegExp, string][] = [
  [w('су|софийски(?:я|ят)? университет|климент'), 'SU'],
  [w('пу|пловдивски(?:я|ят)? университет|паисий'), 'PU'],
  [w('унсс|национално и световно стопанство'), 'UNWE'],
  [w('ту\\s*[-–]?\\s*софия|технически(?:я|ят)? университет\\s*[-–]?\\s*(?:в )?софия'), 'TUS'],
  [w('ту\\s*[-–]?\\s*варна|технически(?:я|ят)? университет\\s*[-–]?\\s*(?:в )?варна'), 'TUV'],
  [w('иу\\s*[-–]?\\s*варна|икономически(?:я|ят)? университет'), 'IUV'],
  [w('му\\s*[-–]?\\s*софия|медицински(?:я|ят)? университет\\s*[-–]?\\s*(?:в )?софия'), 'MUS'],
  [w('му\\s*[-–]?\\s*пловдив|медицински(?:я|ят)? университет\\s*[-–]?\\s*(?:в )?пловдив'), 'MUP'],
  [w('параскев стоянов|му\\s*[-–]?\\s*варна|медицински(?:я|ят)? университет\\s*[-–]?\\s*(?:в )?варна'), 'MUV'],
  [w('асен златаров|университет(?:а|ът)? в бургас|бту'), 'UAZ'],
  [w('русенски(?:я|ят)? университет|ангел кънчев'), 'RU'],
  [w('вту|великотърновски(?:я|ят)? университет'), 'VTU'],
  [w('тракийски(?:я|ят)? университет'), 'TRU'],
  [w('му\\s*[-–]?\\s*плевен|медицински(?:я|ят)? университет\\s*[-–]?\\s*(?:в )?плевен'), 'MUPL'],
  [w('академия(?:та)? на мвр|амвр|полицейска(?:та)? академия'), 'AMVR'],
  [w('юзу|югозападни(?:я|ят)? университет|неофит рилски'), 'SWU'],
  [w('нбу|нов(?:ия|ият)? български университет'), 'NBU'],
  [w('стопанска(?:та)? академия|ценов'), 'SA'],
  [w('шуменски(?:я|ят)? университет|преславски'), 'SHU'],
  [w('уасг|университет(?:а|ът)? по архитектура'), 'UACEG'],
  [w('хтму|химикотехнологичен'), 'UCTM'],
  [w('лту|лесотехнически(?:я|ят)? университет'), 'LTU'],
  [w('аграр(?:ен|ния|ният) университет'), 'AU'],
  [w('ухт|университет(?:а|ът)? по хранителни технологии'), 'UFT'],
  [w('нса|национална(?:та)? спортна академия'), 'NSA'],
];

export function unisMentioned(text: string): string[] {
  return [...new Set(UNI_ALIASES.filter(([re]) => re.test(text)).map(([, c]) => c))];
}

const CITY_UNIS: [RegExp, string[]][] = [
  [w('софия'), ['SU', 'UNWE', 'TUS', 'MUS', 'NBU', 'UACEG', 'UCTM', 'LTU', 'NSA', 'AMVR']],
  [w('пловдив'), ['PU', 'MUP', 'AU', 'UFT']],
  [w('варна'), ['TUV', 'IUV', 'MUV']],
  [w('бургас'), ['UAZ']],
  [w('русе'), ['RU']],
  [w('велико търново|търново'), ['VTU']],
  [w('стара загора'), ['TRU']],
  [w('плевен'), ['MUPL']],
  [w('благоевград'), ['SWU']],
  [w('свищов'), ['SA']],
  [w('шумен'), ['SHU']],
];

/** Университетите, за които е въпросът: изрично споменатите, иначе тези в споменатия град („…в Пловдив?“). */
export function placesMentioned(text: string): string[] {
  const named = unisMentioned(text);
  if (named.length) return named;
  return [...new Set(CITY_UNIS.filter(([re]) => re.test(text)).flatMap(([, u]) => u))];
}

const clip = (s: string, n = 600) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const money = (v: number | null | undefined, cur?: string | null) => (v == null ? null : `${v} ${cur ?? ''}`.trim());

function staticDocs(): KnowledgeDoc[] {
  const docs: KnowledgeDoc[] = [];
  const d = data();
  const uniName = (c: string) => places().universities.find((u) => u.code === c)?.name ?? c;

  for (const dir of d.directions)
    docs.push({
      id: `dir:${dir.code}`,
      title: `Направление ${dir.code} ${dir.name}`,
      text: `Професионално направление ${dir.code} „${dir.name}“ е в област „${dir.areaName}“ (Класификатор на областите на висше образование и професионалните направления, ПМС № 125/2002).`,
      url: d.directionsSource.url,
      tags: [`dir:${dir.code}`],
    });

  for (const p of profiles().values()) {
    const url = p.sources[0]?.url ?? d.directionsSource.url;
    const t = [`dir:${p.code}`];
    docs.push({
      id: `prof:${p.code}:what`,
      title: `${p.name}: какво се учи`,
      text: `${p.summary} Типични предмети: ${p.whatYouStudy.join(', ')}.`,
      url,
      tags: t,
    });
    const y = p.years;
    const years = [
      y.bachelor && `бакалавър ${y.bachelor} г.`,
      y.master && `магистър още ${y.master} г.`,
      y.integratedMaster && `магистър след средно образование ${y.integratedMaster} г.`,
    ].filter(Boolean);
    if (years.length || y.note)
      docs.push({
        id: `prof:${p.code}:years`,
        title: `${p.name}: колко години се учи`,
        text: `Продължителност: ${years.join(', ')}.${y.note ? ` ${y.note}` : ''}`,
        url,
        tags: t,
      });
    if (p.careers.length)
      docs.push({
        id: `prof:${p.code}:careers`,
        title: `${p.name}: какво се работи после`,
        text: `Възможни професии: ${p.careers.map((c) => (c.nkpd ? `${c.title} (НКПД ${c.nkpd})` : c.title)).join('; ')}.`,
        url,
        tags: t,
      });
    if (p.goodFit.length || p.mayNotLike.length)
      docs.push({
        id: `prof:${p.code}:fit`,
        title: `${p.name}: на кого подхожда (обобщение на „Твоят факултет“)`,
        text: [
          ...p.goodFit.map((g) => `${g.text} (${g.basis})`),
          ...p.mayNotLike.map((g) => `${g.text} (${g.basis})`),
        ].join(' '),
        url,
        tags: t,
      });
    for (const e of p.employment)
      if (e.sourceUrl)
        docs.push({
          id: `prof:${p.code}:emp:${e.indicator}`,
          title: `${p.name}: ${e.indicator}`,
          text: `${e.indicator}: ${e.value} ${e.unit}${e.year ? ` (${e.year})` : ''}, Рейтингова система на висшите училища.`,
          url: e.sourceUrl,
          tags: t,
        });
  }

  for (const r of d.rsvu)
    docs.push({
      id: `rsvu:${r.edition}:${r.direction_code}:${r.uni}:${r.indicator}`,
      title: `${r.direction} (${r.direction_code}): ${r.indicator}`,
      text: `Рейтингова система ${r.edition}: ${r.indicator} за ${r.direction}${r.uni && r.uni !== 'ALL' ? ` в ${uniName(r.uni)}` : ''}: ${r.value} ${r.unit}.`,
      url: r.source_url ?? '',
      tags: [`dir:${r.direction_code}`, ...(r.uni && r.uni !== 'ALL' ? [`uni:${r.uni}`] : [])],
    });

  for (const u of places().universities.filter((x) => x.country === 'BG')) {
    const t = [`uni:${u.code}`];
    if (u.dorms) {
      const pr = u.dorms.pricePerMonthEur ?? u.dorms.pricePerMonthBgn;
      const cur = u.dorms.pricePerMonthEur ? 'евро' : 'лв.';
      const price =
        pr && pr.min != null
          ? ` Цена на месец: ${pr.min}${pr.max && pr.max !== pr.min ? `–${pr.max}` : ''} ${cur}${pr.year ? ` (${pr.year})` : ''}.`
          : '';
      docs.push({
        id: `uni:${u.code}:dorms`,
        title: `${u.name}: общежития`,
        text: clip(
          `Общежития: ${u.dorms.available ? 'има' : u.dorms.available === false ? 'няма собствени' : 'няма данни'}. ${u.dorms.summary ?? ''}${price}${u.dorms.eligibility ? ` Кой може: ${u.dorms.eligibility}` : ''}${u.dorms.howToApply ? ` Как: ${u.dorms.howToApply}` : ''}`,
          800,
        ),
        url: u.dorms.sourceUrls[0] ?? u.website ?? '',
        tags: t,
      });
    }
    if (u.workStudy)
      docs.push({
        id: `uni:${u.code}:workstudy`,
        title: `${u.name}: учене и работа, форми на обучение`,
        text: clip(`Форми на обучение: ${u.workStudy.forms.join(', ')}. ${u.workStudy.summary ?? ''}`),
        url: u.workStudy.sourceUrls[0] ?? u.website ?? '',
        tags: t,
      });
    const a = amenities(u.code);
    if (!a) continue;
    const add = (key: string, title: string, text: string | null | undefined, url: string | null | undefined) => {
      if (text && url)
        docs.push({ id: `am:${u.code}:${key}`, title: `${u.name}: ${title}`, text: clip(text), url, tags: t });
    };
    const c = a.contacts;
    add(
      'contacts',
      'контакти за прием',
      c &&
        [
          c.admissionsEmail && `имейл ${c.admissionsEmail}`,
          c.admissionsPhone && `телефон ${c.admissionsPhone}`,
          c.admissionsUrl && `страница ${c.admissionsUrl}`,
        ]
          .filter(Boolean)
          .join(', '),
      c?.sourceUrl ?? c?.admissionsUrl,
    );
    const dp = a.dormPrices;
    add(
      'dormprice',
      'цена на общежитие',
      dp && dp.min != null
        ? `Цена на общежитие: ${dp.min === dp.max || dp.max == null ? money(dp.min, dp.currency) : `${dp.min}–${dp.max} ${dp.currency ?? ''}`} ${dp.per ?? ''}${dp.year ? ` (${dp.year})` : ''}. ${dp.note ?? ''}`
        : null,
      dp?.sourceUrl,
    );
    const ip = a.workAndStudy?.individualPlan;
    add('individualplan', 'индивидуален план (учене и работа)', ip?.summary, ip?.sourceUrl);
    add('scholarships', 'стипендии', a.scholarships?.summary, a.scholarships?.sourceUrl);
    add('erasmus', 'Еразъм+ и обмен', a.erasmus?.summary, a.erasmus?.sourceUrl);
    add('career', 'кариерен център', a.careerCenter?.summary, a.careerCenter?.sourceUrl);
    const sl = a.studentLife;
    add(
      'life',
      'студентски живот (спорт, клубове, стол)',
      sl && [sl.sport, sl.clubs, sl.canteen].filter(Boolean).join(' '),
      sl?.sourceUrl,
    );
    add('access', 'достъпност', a.accessibility?.summary, a.accessibility?.sourceUrl);
    add('fees', 'такси (общо)', a.fees?.summary, a.fees?.sourceUrl);
    for (const f of a.fees?.byDirection ?? [])
      if (f.sourceUrl)
        docs.push({
          id: `am:${u.code}:fee:${f.directionCode}`,
          title: `${u.name}: годишна такса, направление ${f.directionCode}`,
          text: `Годишна такса${f.year ? ` за ${f.year}` : ''} в направление ${f.directionCode}: държавна поръчка ${money(f.stateFundedPerYear, f.currency) ?? 'няма данни'}, платено обучение ${money(f.paidPerYear, f.currency) ?? 'няма данни'}.${f.note ? ` ${f.note}` : ''}`,
          url: f.sourceUrl,
          tags: [...t, `dir:${f.directionCode}`],
        });
  }

  for (const [year, events] of Object.entries(d.calendar))
    for (const [i, e] of (
      events as { uni: string; event: string; start: string | null; end: string | null; source_url: string }[]
    ).entries()) {
      const code = UNI_CODES[e.uni] ?? e.uni;
      docs.push({
        id: `cal:${year}:${code}:${i}`,
        title: `${e.uni}: ${e.event} (${year})`,
        text: `Срок ${year}, ${e.uni}: ${e.event}${e.start ? `, от ${e.start}` : ''}${e.end && e.end !== e.start ? ` до ${e.end}` : ''}`,
        url: e.source_url,
        tags: [`uni:${code}`],
      });
    }
  return docs.filter((x) => x.url);
}

export function programmeDocs(list: ProgrammeLite[]): KnowledgeDoc[] {
  const uniName = (c: string) => places().universities.find((u) => u.code === c)?.name ?? c;
  return list.map((p) => {
    const u = places().universities.find((x) => x.code === p.uni);
    return {
      id: `prog:${p.id}`,
      title: `${p.name} (${p.form}), ${uniName(p.uni)}`,
      text: `Специалност „${p.name}“, ${p.form} форма, ${p.faculty}, ${uniName(p.uni)}${p.directionCode ? `, направление ${p.directionCode}` : ''}.`,
      url: u?.admissionsUrl ?? u?.website ?? '',
      tags: [`prog:${p.id}`, `uni:${p.uni}`, ...(p.directionCode ? [`dir:${p.directionCode}`] : [])],
    };
  });
}

/**
 * Думи от имената на университетите (освен общите с направленията, напр. „медицински“, „технически“).
 * Не ги броим за съвпадение по смисъл: университетът се разпознава отделно и дава само бонус.
 * Иначе „световното по футбол“ би намерило УНСС, а „луна над СУ“ – всичко за СУ.
 */
let ignored: Set<string> | undefined;
function ignoredStems() {
  if (ignored) return ignored;
  const dirStems = new Set(data().directions.flatMap((d) => tokenize(`${d.name} ${d.areaName}`)));
  const uniStems = places().universities.flatMap((u) => tokenize(`${u.name} ${u.code}`));
  ignored = new Set([...uniStems, 'су', 'пу', 'унсс', 'ту', 'му', 'иу', 'униве'].filter((x) => !dirStems.has(x)));
  return ignored;
}
const contentStems = (s: string) => {
  const ig = ignoredStems();
  return tokenize(s).filter((x) => !ig.has(x));
};

export class Knowledge {
  private stems: Map<string, Set<string>>[] = [];
  private df = new Map<string, number>();

  constructor(readonly docs: KnowledgeDoc[]) {
    for (const d of docs) {
      const title = new Set(contentStems(d.title));
      const body = new Set([...title, ...contentStems(`${d.text} ${keywordsOf(d.id)}`)]);
      this.stems.push(
        new Map([
          ['title', title],
          ['body', body],
        ]),
      );
      for (const s of body) this.df.set(s, (this.df.get(s) ?? 0) + 1);
    }
  }

  static build(programmes: ProgrammeLite[] = []) {
    return new Knowledge([...staticDocs(), ...programmeDocs(programmes)]);
  }

  /** Най-подходящите откъси. `boost` – тагове от контекста (страницата) и споменатите университети. */
  search(query: string, boost: string[] = [], limit = 8) {
    const q = [...new Set(contentStems(query))];
    const n = this.docs.length;
    // Непозната дума („футбол“) е най-рядка: idf като за дума в 1 откъс.
    const idfOf = (s: string) => Math.log(1 + n / (this.df.get(s) ?? 1));
    const total = q.reduce((a, s) => a + idfOf(s), 0);
    // Най-рядката от думите, които изобщо ги има в данните (непознатите се броят в coverage).
    const rarest = q.filter((s) => this.df.has(s)).sort((a, b) => idfOf(b) - idfOf(a))[0];
    const scored = this.docs.map((doc, i) => {
      const { title, body } = Object.fromEntries(this.stems[i]!) as Record<'title' | 'body', Set<string>>;
      let score = 0;
      let matched = 0;
      let weight = 0;
      for (const s of q) {
        if (!body.has(s)) continue;
        matched++;
        weight += idfOf(s);
        score += idfOf(s) * (title.has(s) ? 1.5 : 1);
      }
      const ctx = doc.tags.filter((t) => boost.includes(t)).length;
      // Контекстът помага само ако има и съвпадение по думи.
      if (matched) score += ctx * 2.5;
      // coverage е по тежест: „магистър“, „уча“, „специалност“ са навсякъде и не стигат сами.
      // rarestHit: откъсът съдържа най-рядката дума от въпроса (обикновено същността му).
      return {
        doc,
        score,
        matched,
        coverage: total ? weight / total : 0,
        rarestHit: rarest === undefined || body.has(rarest),
      };
    });
    return scored
      .filter((s) => s.matched > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }
}
