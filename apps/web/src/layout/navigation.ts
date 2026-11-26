// Главното меню според ролята. Едно и също меню се показва горе (десктоп) и долу (телефон).
import { BookOpen, Calculator, Calendar, Chart, Compass, Target, Users } from '../components/icons';
import type { Flags, User } from '../lib/types';

export interface NavItem {
  to: string;
  label: string;
  Icon: typeof Calculator;
}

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
      { to: '/calculator', label: 'Калкулатор', Icon: Calculator },
      { to: '/directions', label: 'Направления', Icon: Compass },
      { to: '/calendar', label: 'Календар', Icon: Calendar },
    ];
  return [
    { to: '/calculator', label: 'Калкулатор', Icon: Calculator },
    // Гостът няма цели и посока; вместо тях вижда направленията.
    ...(user
      ? [
          { to: '/dashboard', label: 'Моите цели', Icon: Target },
          ...(flags?.ai_interview ? [{ to: '/interview', label: 'Моята посока', Icon: Compass }] : []),
        ]
      : [{ to: '/directions', label: 'Направления', Icon: Compass }]),
    { to: '/dzi', label: 'Подготовка', Icon: BookOpen },
    { to: '/calendar', label: 'Календар', Icon: Calendar },
  ];
}
