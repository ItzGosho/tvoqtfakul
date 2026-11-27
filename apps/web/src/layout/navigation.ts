// Главното меню според ролята. Едно и също меню се показва горе (десктоп) и долу (телефон).
// Редът следва пътя на ученика: открий посока → виж какво ти пасва → провери шансовете си → подготви се.
import { BookOpen, Calculator, Chart, Compass, Target, Users } from '../components/icons';
import type { Flags, User } from '../lib/types';

export interface NavItem {
  to: string;
  label: string;
  Icon: typeof Calculator;
  /** Други адреси, при които точката е активна (напр. подстраниците на „Подготовка“). */
  match?: string[];
}

/** Страниците под „Подготовка“; показват се и като табове (PrepNav). */
export const PREP_PAGES = [
  { to: '/dzi', label: 'ДЗИ и план за БЕЛ' },
  { to: '/second-dzi', label: 'Втори ДЗИ' },
  { to: '/calendar', label: 'Календар' },
];
const prep: NavItem = { to: '/dzi', label: 'Подготовка', Icon: BookOpen, match: PREP_PAGES.map((p) => p.to) };

export function navFor(user: User | null, flags?: Flags): NavItem[] {
  if (user?.role === 'admin')
    return [
      { to: '/admin', label: 'Преглед', Icon: Chart },
      { to: '/admin/teachers', label: 'Учители', Icon: Users },
      { to: '/admin/formulas', label: 'Формули', Icon: BookOpen },
      { to: '/calculator', label: 'Калкулатор', Icon: Calculator },
    ];
  if (user?.role === 'teacher')
    return [
      ...(flags?.teacher_dashboard ? [{ to: '/teacher', label: 'Моите класове', Icon: Users }] : []),
      { to: '/directions', label: 'Направления', Icon: Compass },
      { to: '/calculator', label: 'Калкулатор', Icon: Calculator },
      prep,
    ];
  if (user)
    return [
      ...(flags?.ai_interview
        ? [{ to: '/interview', label: 'Моята посока', Icon: Compass, match: ['/directions'] }]
        : [{ to: '/directions', label: 'Направления', Icon: Compass }]),
      { to: '/dashboard', label: 'Моите цели', Icon: Target },
      { to: '/calculator', label: 'Калкулатор', Icon: Calculator },
      prep,
    ];
  // Гостът няма цели и посока; започва от направленията (оттам може да пусне интервюто).
  return [
    { to: '/directions', label: 'Открий посока', Icon: Compass },
    { to: '/calculator', label: 'Калкулатор', Icon: Calculator },
    prep,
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
              ...(user.role === 'student'
                ? [
                    { to: '/profile', label: 'Оценки и цели' },
                    { to: '/classes', label: 'Моите класове' },
                  ]
                : []),
              { to: '/settings', label: 'Настройки' },
            ],
          },
        ]
      : []),
    {
      title: 'За Курс',
      links: [
        { to: '/about', label: 'За проекта' },
        { to: '/how-it-works', label: 'Как работи прогнозата' },
        { to: '/privacy', label: 'Поверителност' },
      ],
    },
  ];
}
