import type { User } from './types';

export const homeFor = (user: User) =>
  user.role === 'admin'
    ? '/admin'
    : user.role === 'teacher'
      ? '/teacher'
      : user.role === 'consultant'
        ? '/consultant'
        : '/dashboard';
