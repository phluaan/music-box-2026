import test from 'node:test';
import assert from 'node:assert/strict';
import { MB } from './helpers.mjs';

const answer = (status, body) => async (url) => { answer.url = url; return { ok: status < 400, status, json: async () => body }; };
const contributions = [{ date: '2025-12-31', count: 9, level: 1 }, { date: '2026-01-02', count: 4, level: 1 }, { date: '2026-06-01', count: 0, level: 0 }];

test('takes a name, an @name or a profile address', () => {
  for (const t of ['ada-lovelace', ' @ada-lovelace ', 'https://github.com/ada-lovelace', 'github.com/ada-lovelace/some-repo?tab=readme']) assert.equal(MB.cleanName(t), 'ada-lovelace');
  for (const t of ['', '-ada', 'ada-', 'a--b', 'ada lovelace', '<b>', 'a'.repeat(40)]) assert.equal(MB.cleanName(t), '', t);
});

test('turns an answer into a year and leaves other years out', async () => {
  const y = await MB.githubYear('@Ada', 2026, { fetch: answer(200, { total: { 2026: 4 }, contributions }) });
  assert.equal(answer.url, 'https://github-contributions-api.jogruber.de/v4/Ada?y=2026');
  assert.equal(y.user, 'Ada');
  assert.equal(y.year, 2026);
  assert.equal(y.total, 4);
  assert.equal(y.days.length, 365);
});

test('says what went wrong in words a visitor can act on', async () => {
  const cases = [
    ['no spaces allowed', answer(200, {}), /can't be a GitHub name/],
    ['nobody', answer(404, {}), /no user called nobody/],
    ['ada', answer(429, {}), /Too many people/],
    ['ada', answer(500, {}), /could not be fetched/],
    ['ada', async () => { throw new TypeError('Failed to fetch'); }, /could not be fetched/],
    ['ada', answer(200, { contributions: [] }), /No calendar came back/],
    ['ada', answer(200, { contributions: [{ date: '2026-01-01', count: 0 }] }), /no public contributions in 2026/],
  ];
  for (const [name, fetch, message] of cases) await assert.rejects(MB.githubYear(name, 2026, { fetch }), (e) => e instanceof MB.YearError && message.test(e.message));
});

test('gives up when the service never answers', async () => {
  const fetch = (_, { signal }) => new Promise((_, no) => signal.addEventListener('abort', () => no(new Error('aborted'))));
  await assert.rejects(MB.githubYear('ada', 2026, { fetch, patience: 20 }), /could not be fetched/);
});

const cell = (i, date, words) => `<td tabindex="0" data-date="${date}" id="contribution-day-component-${i}" data-level="1" class="ContributionCalendar-day"></td>\n<tool-tip id="t${i}" for="contribution-day-component-${i}" popover="manual" class="sr-only">${words}</tool-tip>`;
const page = `<html><body><div data-graph-url="/users/ada/contributions">${cell('0-0', '2025-12-31', '7 contributions on December 31st.')}${cell('0-1', '2026-01-01', 'No contributions on January 1st.')}${cell('0-2', '2026-12-26', '1,362 contributions on December 26th.')}</div></body></html>`;

test('reads a saved calendar page, private days included', () => {
  const y = MB.readSavedPage(page, 2026);
  assert.equal(y.user, 'ada');
  assert.equal(y.total, 1362);
  const mhtml = `From: <Saved by Blink>\r\nContent-Type: text/html\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n${page.replace(/=/g, '=3D').replace(/(.{70})/g, '$1=\r\n')}`;
  assert.equal(MB.readSavedPage(mhtml, 2026).total, 1362);
  assert.throws(() => MB.readSavedPage('<html>something else</html>', 2026), (e) => e instanceof MB.YearError && /no 2026 calendar/.test(e.message));
  assert.equal(MB.calendarAddress('ada', 2026), 'https://github.com/users/ada/contributions?from=2026-01-01&to=2026-12-31');
});
