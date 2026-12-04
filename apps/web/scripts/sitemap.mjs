// Генерира dist/sitemap.xml от данните след `vite build`: публичните страници, всички направления,
// университети, градове и специалности. Адресите са същите като маршрутите в src/App.tsx.
//   node scripts/sitemap.mjs            (SITE_URL=… за друг домейн)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const data = join(here, '../../../data');
const dist = join(here, '../dist');
const site = (process.env.SITE_URL ?? 'https://tvoqtfakul.tech').replace(/\/$/, '');
const json = (p) => JSON.parse(readFileSync(join(data, p), 'utf8'));

const pages = [
  '/',
  '/directions',
  '/calculator',
  '/compare',
  '/second-dzi',
  '/dzi',
  '/calendar',
  '/how-it-works',
  '/privacy',
];
const directions = json('fit/directions.json').areas.flatMap((a) => a.directions.map((d) => `/directions/${d.code}`));
const universities = json('places/universities.json').map((u) => `/universities/${u.code}`);
const cities = json('places/cities.json').map((c) => `/cities/${c.id}`);
const programmes = readFileSync(join(data, 'fit/programmes.csv'), 'utf8')
  .split('\n')
  .slice(1)
  .map((line) => line.match(/^"?([a-z0-9-]+)"?,/)?.[1])
  .filter(Boolean)
  .map((id) => `/programmes/${id}`);

const paths = [...new Set([...pages, ...directions, ...universities, ...cities, ...programmes])];
const xml =
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  paths.map((p) => `  <url><loc>${site}${encodeURI(p)}</loc></url>`).join('\n') +
  '\n</urlset>\n';
writeFileSync(join(dist, 'sitemap.xml'), xml);
console.log(
  `sitemap.xml: ${paths.length} адреса (${directions.length} направления, ${universities.length} университета, ` +
    `${cities.length} града, ${programmes.length} специалности)`,
);
