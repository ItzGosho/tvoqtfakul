// Главното меню според ролята. Едно и също меню се показва горе (десктоп) и долу (телефон).
// Редът следва пътя на кандидат-студента: открий посока → сравни → запази и питай. Кандидатстването е в „Още“.
import { BookOpen, Calculator, Chart, Compass, Inbox, Target, Users } from '../components/icons';
import type { Flags, User } from '../lib/types';

export interface NavItem {
  to: string;
  label: string;
  Icon: typeof Calculator;
  /** Други адреси, при които точката е активна (напр. подстраниците на „Подготовка“). */
  match?: string[];
  /** Активна само на точния адрес, не и на подстраниците (те са на друга точка). */
  exact?: boolean;
}

/** „Кандидатстване“: калкулатор и подготовка. Второстепенно спрямо избора; в „Още“, футъра и таблото. */
export const PREP_PAGES = [
  { to: '/calculator', label: 'Калкулатор на бала' },
  { to: '/dzi', label: 'ДЗИ и план за БЕЛ' },
  { to: '/second-dzi', label: 'Втори ДЗИ' },
  { to: '/calendar', label: 'Календар' },
];

const discover: NavItem = { to: '/directions', label: 'Открий посока', Icon: Compass };
const compare: NavItem = { to: '/compare', label: 'Сравни', Icon: Chart };

export function navFor(user: User | null, flags?: Flags): NavItem[] {
  if (user?.role === 'admin')
    return [
      { to: '/admin', label: 'Преглед', Icon: Chart },
      { to: '/admin/consultants', label: 'Консултанти', Icon: Users },
      { to: '/admin/formulas', label: 'Формули', Icon: BookOpen },
      { to: '/calculator', label: 'Калкулатор', Icon: Calculator },
    ];
  if (user?.role === 'consultant') return [{ to: '/consultant', label: 'Въпроси', Icon: Inbox }, discover, compare];
  if (user?.role === 'teacher')
    return [
      ...(flags?.teacher_dashboard ? [{ to: '/teacher', label: 'Моите класове', Icon: Users }] : []),
      discover,
      compare,
    ];
  if (user)
    return [
      discover,
      compare,
      { to: '/dashboard', label: 'Моите цели', Icon: Target },
      ...(flags?.consultants !== false ? [{ to: '/questions', label: 'Моите въпроси', Icon: Inbox }] : []),
    ];
  // Гост: страниците на отделните направления (/directions/4.6) са част от „Каталог“, не от теста.
  return [
    { ...discover, exact: true },
    compare,
    { to: '/directions?catalogue=1', label: 'Каталог', Icon: BookOpen, match: ['/directions/'] },
  ];
}

export interface LinkGroup {
  title: string;
  links: { to: string; label: string }[];
}

/** Второстепенните страници, на групи. Едни и същи в менюто „Още“ и във футъра. */
export function linkGroups(user: User | null): LinkGroup[] {
  return [
    ...(user
      ? [
          {
            title: 'Моят профил',
            links: [
              ...(user.role === 'student' ? [{ to: '/profile', label: 'Оценки и цели' }] : []),
              { to: '/settings', label: 'Настройки' },
            ],
          },
        ]
      : []),
    { title: 'Кандидатстване', links: PREP_PAGES },
    {
      title: 'За сайта',
      links: [
        { to: '/about', label: 'За проекта' },
        { to: '/how-it-works', label: 'Как работи прогнозата' },
        { to: '/privacy', label: 'Поверителност' },
      ],
    },
  ];
}
