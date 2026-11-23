/**
 * Тестови акаунти за всички роли (изискване на регламента) + демо клас.
 * Идемпотентно: съществуващите имейли не се пипат.
 */
import { eq } from 'drizzle-orm';
import type { Db } from './index.js';
import { classes, classMembers, profiles, users, type FitResult, type Grades, type Preferences } from './schema.js';
import { hashPassword } from '../lib/auth.js';

export const DEMO_CLASS_CODE = 'DEMO12';

interface SeedUser {
  email: string;
  name: string;
  role: 'student' | 'teacher' | 'admin';
  teacherStatus?: 'none' | 'pending' | 'approved';
  school?: string;
  grades?: Grades;
  targets?: string[];
  fit?: FitResult;
  preferences?: Preferences;
  inDemoClass?: boolean;
}

export const SEED_USERS: SeedUser[] = [
  { email: 'admin@kurs.test', name: 'Администратор', role: 'admin' },
  {
    email: 'uchitel@kurs.test',
    name: 'Мария Учителска',
    role: 'teacher',
    teacherStatus: 'approved',
    school: 'Демо гимназия',
  },
  {
    email: 'chakasht@kurs.test',
    name: 'Петър Чакащ',
    role: 'teacher',
    teacherStatus: 'pending',
    school: 'Друго училище',
  },
  {
    email: 'uchenik@kurs.test',
    name: 'Иван Ученик',
    role: 'student',
    grades: { 'DIP:AVG': 5.5, 'DIP:BEL': 5.5, 'DIP:MATH': 6, 'DZI:BEL': 5, 'DZI:MATH': 5 },
    targets: ['su-pravo-redovna', 'su-kompyutarni-nauki-redovna', 'unwe-ikonomika-redovna'],
    // Готов резултат от AI интервюто и предпочитания, за да се вижда веднага екранът „Препоръки“.
    fit: {
      directions: [
        { code: '4.6', name: 'Информатика и компютърни науки', why: 'Демо: харесва програмиране и математика.' },
        { code: '3.6', name: 'Право', why: 'Демо: интересува се от справедливост и спорове.' },
      ],
      summary: 'Демо резултат за тестовия акаунт.',
      engine: 'demo',
      at: '2026-11-25T00:00:00.000Z',
    },
    preferences: { cities: ['sofia', 'plovdiv'], needsDorm: true, workWhileStudying: true, abroad: false },
    inDemoClass: true,
  },
  {
    email: 'uchenik2@kurs.test',
    name: 'Елена Рискова',
    role: 'student',
    // Втори ДЗИ английски, но иска Компютърни науки (там се приема математика) → в риск.
    grades: { 'DIP:AVG': 5.2, 'DZI:BEL': 4.5, 'DZI:ENG': 5.5, 'DIP:MATH': 5 },
    targets: ['su-kompyutarni-nauki-redovna', 'unwe-ikonomika-redovna'],
    inDemoClass: true,
  },
  {
    email: 'uchenik3@kurs.test',
    name: 'Георги Медиков',
    role: 'student',
    grades: { 'DIP:AVG': 4.2, 'DZI:BEL': 3.5, 'DZI:BIO': 4, 'EXAM:BIO': 3.5, 'EXAM:CHEM': 3.5 },
    targets: ['mus-meditsina-redovna'],
    inDemoClass: true,
  },
  {
    email: 'uchenik4@kurs.test',
    name: 'Анна Отличничка',
    role: 'student',
    grades: { 'DIP:AVG': 5.9, 'DIP:BEL': 6, 'DZI:BEL': 5.8, 'DZI:MATH': 5.6, 'DIP:MATH': 6 },
    targets: ['su-pravo-redovna', 'unwe-ikonomika-redovna'],
    inDemoClass: true,
  },
  { email: 'uchenik5@kurs.test', name: 'Никола Новак', role: 'student', inDemoClass: true },
];

export async function seed(db: Db, password: string): Promise<{ created: string[] }> {
  const hash = await hashPassword(password);
  const created: string[] = [];
  const ids = new Map<string, string>();
  for (const u of SEED_USERS) {
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, u.email));
    if (existing) {
      ids.set(u.email, existing.id);
      continue;
    }
    const [row] = await db
      .insert(users)
      .values({
        email: u.email,
        name: u.name,
        role: u.role,
        teacherStatus: u.teacherStatus ?? 'none',
        school: u.school,
        passwordHash: hash,
      })
      .returning({ id: users.id });
    ids.set(u.email, row!.id);
    await db.insert(profiles).values({
      userId: row!.id,
      grades: u.grades ?? {},
      targets: u.targets ?? [],
      graduationYear: 2027,
      fit: u.fit ?? null,
      preferences: u.preferences ?? null,
    });
    created.push(u.email);
  }
  const teacherId = ids.get('uchitel@kurs.test')!;
  let [cls] = await db.select().from(classes).where(eq(classes.joinCode, DEMO_CLASS_CODE));
  if (!cls)
    [cls] = await db.insert(classes).values({ name: '12 А (демо)', teacherId, joinCode: DEMO_CLASS_CODE }).returning();
  for (const u of SEED_USERS.filter((x) => x.inDemoClass)) {
    await db
      .insert(classMembers)
      .values({ classId: cls!.id, studentId: ids.get(u.email)!, consentAt: new Date() })
      .onConflictDoNothing();
  }
  return { created };
}
