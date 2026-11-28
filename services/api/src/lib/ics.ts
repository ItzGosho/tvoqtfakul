/** Минимален iCalendar (RFC 5545) за износ на срокове в Google/Apple/Outlook календар (решение Q23). */
export interface IcsEvent {
  uid: string;
  title: string;
  start: string; // YYYY-MM-DD или ISO с час
  end?: string | null;
  description?: string;
  url?: string;
}

const esc = (s: string) =>
  s
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/([,;])/g, '\\$1');

/** Пренасяне на редове над 75 байта (UTF-8), както изисква стандартът. */
function fold(line: string): string {
  const out: string[] = [];
  let cur = '';
  for (const ch of line) {
    if (Buffer.byteLength(cur + ch) > 75) {
      out.push(cur);
      cur = ' ' + ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join('\r\n');
}

const dateOnly = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const ymd = (s: string) => s.replace(/-/g, '');
const utc = (s: string) =>
  new Date(s)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

function nextDay(s: string): string {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function buildIcs(name: string, events: IcsEvent[], now = new Date()): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tvoqtfakul//Kalendar//BG',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(name)}`,
    'X-WR-TIMEZONE:Europe/Sofia',
  ];
  const stamp = utc(now.toISOString());
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${e.uid}`, `DTSTAMP:${stamp}`, `SUMMARY:${esc(e.title)}`);
    if (dateOnly(e.start)) {
      lines.push(`DTSTART;VALUE=DATE:${ymd(e.start)}`);
      lines.push(`DTEND;VALUE=DATE:${ymd(nextDay(e.end && dateOnly(e.end) ? e.end : e.start))}`);
    } else {
      lines.push(`DTSTART:${utc(e.start)}`);
      if (e.end) lines.push(`DTEND:${utc(e.end)}`);
    }
    if (e.description) lines.push(`DESCRIPTION:${esc(e.description)}`);
    if (e.url) lines.push(`URL:${e.url}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
