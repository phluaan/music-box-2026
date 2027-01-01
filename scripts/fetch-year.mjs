#!/usr/bin/env node
// Reads one year of a public GitHub contribution calendar and writes it as JSON.
//
//   node scripts/fetch-year.mjs octocat 2026            writes octocat-2026.json
//   node scripts/fetch-year.mjs octocat 2026 data/me.json
//
// It asks for the same page fragment that github.com draws on a profile, so it
// needs no token. Private contributions are only counted if that profile shows them.
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

/** Pulls { date: count } out of the calendar's HTML. */
export function parseCalendar(html) {
  const dateOf = new Map();
  for (const [cell] of html.matchAll(/<td\b[^>]*\bdata-date=[^>]*>/g)) {
    const id = /\bid="([^"]+)"/.exec(cell);
    const date = /\bdata-date="(\d{4}-\d{2}-\d{2})"/.exec(cell);
    if (id && date) dateOf.set(id[1], date[1]);
  }
  const days = {};
  for (const [, attrs, text] of html.matchAll(/<tool-tip\b([^>]*)>([^<]*)<\/tool-tip>/g)) {
    const target = /\bfor="([^"]+)"/.exec(attrs);
    const date = target && dateOf.get(target[1]);
    if (!date) continue;
    const count = /^\s*(No|[\d,]+) contributions?\b/.exec(text);
    if (!count) throw new Error(`Could not read the count for ${date}: "${text.trim()}"`);
    days[date] = count[1] === 'No' ? 0 : Number(count[1].replace(/,/g, ''));
  }
  return Object.fromEntries(Object.entries(days).sort(([a], [b]) => (a < b ? -1 : 1)));
}

async function main([user, yearText, file]) {
  const year = Number(yearText || new Date().getFullYear());
  if (!user || !/^[a-z\d][a-z\d-]{0,38}$/i.test(user) || !(year >= 2008 && year < 2100)) {
    console.error('Usage: node scripts/fetch-year.mjs <github user> <year> [output file]');
    process.exit(2);
  }
  const source = `https://github.com/users/${user}/contributions?from=${year}-01-01&to=${year}-12-31`;
  const res = await fetch(source, { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
  if (!res.ok) throw new Error(res.status === 404 ? `GitHub has no user called ${user}.` : `GitHub answered ${res.status}.`);
  const all = parseCalendar(await res.text());
  const days = Object.fromEntries(Object.entries(all).filter(([d]) => d.startsWith(`${year}-`)));
  const count = Object.keys(days).length;
  if (!count) throw new Error('No days found. GitHub may have changed its page.');
  const total = Object.values(days).reduce((a, b) => a + b, 0);
  const out = file || `${user}-${year}.json`;
  await writeFile(out, `${JSON.stringify({ user, year, source, fetched: new Date().toISOString().slice(0, 10), total, days }, null, 1)}\n`);
  console.log(`${out}: ${total} contributions over ${count} days.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
}
