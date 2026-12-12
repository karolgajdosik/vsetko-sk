import type { APIRoute } from 'astro';
import deadlines from '../data/tax-deadlines-2027.json';
import { escapeIcs, foldIcsLine } from '../lib/deadline-center.mjs';
// Static calendar file with the main tax and insurance deadlines; nothing is personal, nothing leaves the browser.
export const GET: APIRoute = () => {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//VSETKO24//Terminy 2027//SK', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:VŠETKO24 – termíny 2027'];
  for (const d of deadlines) {
    const day = d.date.replaceAll('-', '');
    const next = new Date(d.date + 'T12:00:00Z'); next.setUTCDate(next.getUTCDate() + 1);
    lines.push('BEGIN:VEVENT', 'UID:' + d.id + '@vsetko24.sk', 'DTSTAMP:20261212T000000Z', 'DTSTART;VALUE=DATE:' + day,
      'DTEND;VALUE=DATE:' + next.toISOString().slice(0, 10).replaceAll('-', ''), 'SUMMARY:' + escapeIcs(d.title),
      'DESCRIPTION:' + escapeIcs(d.detail), 'URL:https://vsetko24.sk' + d.href,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-P7D', 'DESCRIPTION:' + escapeIcs('O týždeň: ' + d.title), 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return new Response(lines.map(foldIcsLine).join('\r\n') + '\r\n', { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } });
};
