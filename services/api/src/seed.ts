import { connect, runMigrations } from './db/index.js';
import { seed, SEED_USERS, DEMO_CLASS_CODE } from './db/seed.js';

const url = process.env.DATABASE_URL;
const password = process.env.SEED_PASSWORD;
if (!url) throw new Error('Липсва DATABASE_URL');
if (!password || password.length < 10) throw new Error('Задай SEED_PASSWORD (поне 10 знака)');
await runMigrations(url);
const { db, close } = connect(url);
const { created } = await seed(db, password);
await close();
console.log(`Създадени: ${created.length ? created.join(', ') : 'няма нови'}`);
console.log(`Тестови акаунти (${SEED_USERS.length}): ${SEED_USERS.map((u) => `${u.email} [${u.role}]`).join(', ')}`);
console.log(`Демо клас: код ${DEMO_CLASS_CODE}`);
