import { runMigrations } from './db/index.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('Липсва DATABASE_URL');
await runMigrations(url);
console.log('Миграциите са приложени.');
