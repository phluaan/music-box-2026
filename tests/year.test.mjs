import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MB, raw, year, madeUp } from './helpers.mjs';
import { parseCalendar } from '../scripts/fetch-year.mjs';

test('the bundled year matches the numbers the page talks about', () => {
  const f = MB.describeYear(year);
  assert.equal(year.days.length, 365);
  assert.equal(year.total, 1851);
  assert.equal(f.active, 93);
  assert.deepEqual(f.quiet, { days: 44, from: '2026-07-13', to: '2026-08-25' });
  assert.deepEqual(f.busiest, { date: '2026-12-26', count: 362 });
  assert.equal(f.months.reduce((a, m) => a + m.count, 0), 1851);
});

test('the script copy of the data is the same as the JSON', () => {
  const js = readFileSync(new URL('../data/phluaan-2026.js', import.meta.url), 'utf8');
  const copy = JSON.parse(js.slice(js.indexOf('DEFAULT_YEAR =') + 14).trim().replace(/;$/, ''));
  assert.deepEqual(copy, JSON.parse(raw));
});

test('reads other layouts: GraphQL, arrays and plain lines', () => {
  const graph = { data: { user: { login: 'ada', contributionsCollection: { contributionCalendar: { weeks: [{ contributionDays: [
    { date: '2023-12-31', contributionCount: 9 }, { date: '2024-01-01', contributionCount: 2 }, { date: '2024-02-29', contributionCount: 5 }] }] } } } } };
  const a = MB.readYear(JSON.stringify(graph));
  assert.equal(a.user, 'ada');
  assert.equal(a.year, 2024);
  assert.equal(a.days.length, 366);
  assert.equal(a.total, 7); // the padding day from 2023 is left out
  assert.equal(MB.readYear('[{"date":"2026-01-02","count":4}]').total, 4);
  const lines = MB.readYear('date,count\n2026-03-08,9\n2026-03-09, 0\r\n');
  assert.equal(lines.total, 9);
  assert.equal(lines.filled, 363);
});

test('refuses bad input and says what is wrong', () => {
  const bad = [
    ['', /nothing to read/], ['{"days": {', /does not parse/], ['{"hello": 1}', /No dates found/], ['hello', /Line 1/],
    ['{"2026-02-30": 1}', /not a real date/], ['{"2026-01-01": -3}', /whole number/], ['{"2026-01-01": 1.5}', /whole number/],
    ['{"2026-01-01": "7"}', /whole number/], ['{"2026-01-01": 0}', /zero/], ['2026-01-01,1\n2026-01-01,2', /twice/],
  ];
  for (const [input, message] of bad) {
    assert.throws(() => MB.readYear(input), (e) => e instanceof MB.YearError && message.test(e.message), JSON.stringify(input));
  }
});

test('the fetch script reads the calendar markup', () => {
  const html = `<td tabindex="0" data-ix="0" data-date="2026-01-06" id="contribution-day-component-2-1" data-level="1" role="gridcell" class="ContributionCalendar-day"></td>
    <tool-tip id="tooltip-1" for="contribution-day-component-2-1" popover="manual" class="sr-only">2 contributions on January 6th.</tool-tip>
    <td data-date="2026-01-07" id="contribution-day-component-3-1" data-level="0"></td>
    <tool-tip for="contribution-day-component-3-1">No contributions on January 7th.</tool-tip>
    <td data-date="2026-01-08" id="contribution-day-component-4-1"></td>
    <tool-tip for="contribution-day-component-4-1">1,204 contributions on January 8th.</tool-tip>`;
  assert.deepEqual(parseCalendar(html), { '2026-01-06': 2, '2026-01-07': 0, '2026-01-08': 1204 });
});

test('a year made in code round-trips', () => assert.equal(madeUp(() => 1).total, 365));
