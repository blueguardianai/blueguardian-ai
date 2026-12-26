// What comes next on a beach: how fast litter comes back, when it is over the EU limit again, and how often a clean-up keeps it
// below. A straight line, y = a·x + b, through the beach's own counts: right only as long as things go on as they did, and the
// app always calls it an estimate. Pure functions, no browser needed (tested in test/plan.test.mjs).
import { rounds, complete } from './stats.js';

const DAY = 864e5, SHORT = 14, YEAR = 365; // a shorter time between two counts says too little
const daysFrom = (a, b) => (new Date(b) - new Date(a)) / DAY;
export const later = (date, days) => new Date(+new Date(date) + days * DAY);
export const NEVER = 0, WEEKS = [...Array(26).keys()].map(i => i + 1); // the plans to choose from: a clean-up every so many weeks, or none

// visits: one beach, oldest first. Gives { perDay, days, count, date, left }: the pieces per 100 m that every day brings, over how
// many days that was measured, the last count and its day, and which part of the litter stays after a clean-up (null: never
// measured). null where the counts do not say it: at least two are needed with no clean-up between them, and one since the last clean-up.
export function pace(visits, now = Date.now()) {
  let more = 0, days = 0, before = null, last = null;
  for (const o of visits) {
    const again = o.stage === 'after' && before?.stage === 'after' && o.litter >= before.litter; // a second look after the same clean-up
    if (o.stage === 'action' || (o.stage === 'after' && !again)) before = last = null; // cleaned: what lies there now, only a new count says
    if (o.litter == null || o.stage === 'action') continue;
    if (before) { more += o.litter - before.litter; days += daysFrom(before.date, o.date); }
    before = last = o;
  }
  if (!last || days < SHORT || more <= 0 || daysFrom(last.date, now) > YEAR) return null;
  const r = rounds(visits).findLast(r => complete(r) && r.after.litter != null && r.after.litter < r.before.litter); // more than before: that was the weather, not the clean-up
  return { perDay: more / days, days: Math.round(days), count: last.litter, date: last.date, left: r ? r.after.litter / r.before.litter : null };
}

// The day on which it is over the limit, if nobody cleans; null when it was already at the last count.
export const passes = ({ count, date, perDay }, limit) => (count > limit ? null : later(date, (limit - count) / perDay));

// When a plan begins, in days after the last count: with its first clean-up so many weeks later, but before the beach is over the
// limit, and never in the past. Without that second rule a beach with 19 pieces would need one every week, however slowly they come.
export const begins = ({ count, date, perDay }, weeks, limit, now = Date.now()) => Math.max(0, daysFrom(date, now), Math.min(weeks * 7, (limit - count) / perDay));

// A beach far over the limit may need a more thorough clean-up to begin with than the last one was. The most pieces it may leave, so
// that the beach is still below the limit when the next one comes; null if one like the last will do, or if cleaning so seldom does
// not keep the beach below it anyway.
export function target(p, weeks, limit, now) {
  const most = limit - p.perDay * weeks * 7, left = p.left ?? 0;
  return most >= limit * left && (p.count + p.perDay * begins(p, weeks, limit, now)) * left > most ? most : null;
}

// From the last count to a year from `now`, with a clean-up every so many weeks. Gives { line: [[days since the last count, pieces],
// ...], most, over }: the corners of the line, and from today on the highest count and for how many days it is over the limit.
export function year(p, weeks, limit, now = Date.now()) {
  const { count, date, perDay, left } = p, today = Math.max(0, daysFrom(date, now)), end = today + YEAR, line = [[0, count]];
  let day = 0, n = count, most = 0, over = 0, may = (weeks && target(p, weeks, limit, now)) || Infinity, next = weeks ? begins(p, weeks, limit, now) : end;
  while (day < end) {
    const to = Math.min(end, next), high = n + perDay * (to - day);
    if (to > day) line.push([to, high]);
    if (to > today) most = Math.max(most, high);
    over += Math.max(0, to - Math.max(today, day, day + (limit - n) / perDay));
    if (to < end) line.push([to, n = Math.min(may, high * (left ?? 0))]);
    may = Infinity;
    day = to;
    next = to + weeks * 7;
  }
  return { line, most: Math.ceil(most - 1e-6), over: Math.max(0, Math.ceil(over - 1e-6)) };
}

// The fewest clean-ups with which it stays below the limit all year: every so many weeks, NEVER if it does so by itself, and
// null if one a week is not enough.
export function enough(p, limit, now) {
  const fine = weeks => !year(p, weeks, limit, now).over, not = WEEKS.find(w => !fine(w));
  return fine(NEVER) ? NEVER : not ? not - 1 || null : WEEKS.at(-1);
}

// The plan as a file for a calendar (iCalendar, RFC 5545): the clean-ups of the next year. No line may be longer than 75 bytes.
export function calendar({ title, text, weeks, first, now = Date.now() }) {
  const day = d => { const x = new Date(d); return [x.getFullYear(), x.getMonth() + 1, x.getDate()].map(n => `${n}`.padStart(2, 0)).join(''); }, safe = s => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
  const fold = line => {
    let out = '', size = 0;
    for (const c of line) {
      const bytes = new TextEncoder().encode(c).length;
      if (size + bytes > 74) { out += '\r\n '; size = 1; }
      out += c;
      size += bytes;
    }
    return out;
  };
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BlueGuardian AI//blueguardianai.gr', 'BEGIN:VEVENT', `UID:${day(first)}-${weeks}-${[...title].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7)}@blueguardianai.gr`,
    `DTSTAMP:${new Date(now).toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${day(first)}`, `RRULE:FREQ=WEEKLY;INTERVAL=${weeks};COUNT=${Math.max(1, Math.ceil(YEAR / 7 / weeks))}`,
    `SUMMARY:${safe(title)}`, `DESCRIPTION:${safe(text)}`, 'END:VEVENT', 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
