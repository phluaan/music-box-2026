/* Reads a year of daily counts from the shapes people are likely to have,
 * and refuses anything that is not one, with a message that says why. */
(function (root) {
  'use strict';
  const MB = (root.MusicBox = root.MusicBox || {});
  const DAY = 86400000;
  const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

  class YearError extends Error {}

  function parseIso(s) {
    const m = ISO.exec(s);
    if (!m) return null;
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    return new Date(t).toISOString().slice(0, 10) === s ? t : null;
  }

  /** Collect [date, count] pairs from any of the accepted JSON layouts. */
  function collect(node, out) {
    if (Array.isArray(node)) {
      if (node.length === 2 && typeof node[0] === 'string' && ISO.test(node[0])) out.push(node);
      else node.forEach((n) => collect(n, out));
      return;
    }
    if (!node || typeof node !== 'object') return;
    if (typeof node.date === 'string') {
      const count = node.count !== undefined ? node.count : node.contributionCount;
      if (count !== undefined) { out.push([node.date, count]); return; }
    }
    for (const key of Object.keys(node)) {
      if (ISO.test(key)) out.push([key, node[key]]);
      else if (typeof node[key] === 'object') collect(node[key], out);
    }
  }

  function fromLines(text) {
    const pairs = [];
    text.split(/\r?\n/).forEach((line, i) => {
      const t = line.trim();
      if (!t || (pairs.length === 0 && /^date\b/i.test(t))) return;
      const m = /^"?(\d{4}-\d{2}-\d{2})"?\s*[,;\t ]\s*"?(-?[\d.]+)"?$/.exec(t);
      if (!m) throw new YearError(`Line ${i + 1} is not a date and a number: "${t.slice(0, 40)}". Write it like 2026-03-08,9.`);
      pairs.push([m[1], Number(m[2])]);
    });
    return pairs;
  }

  function findUser(data) {
    const u = data && (data.user || data.login);
    if (typeof u === 'string') return u;
    const login = data && data.data && data.data.user && data.data.user.login;
    return typeof login === 'string' ? login : '';
  }

  /**
   * @param {string|object} input JSON text, CSV-style lines, or an already parsed object
   * @returns {{user:string, year:number, days:{date:string,count:number}[], total:number, filled:number}}
   */
  function readYear(input) {
    let pairs = [];
    let user = '';
    if (typeof input === 'string') {
      const text = input.trim();
      if (!text) throw new YearError('There is nothing to read yet. Paste a year or choose a file.');
      if (text[0] === '{' || text[0] === '[') {
        let data;
        try { data = JSON.parse(text); } catch (e) {
          throw new YearError('This starts like JSON but does not parse. Check that the whole file was copied.');
        }
        collect(data, pairs);
        user = findUser(data);
      } else pairs = fromLines(text);
    } else {
      collect(input, pairs);
      user = findUser(input);
    }
    if (!pairs.length) throw new YearError('No dates found. Each day needs a date like 2026-03-08 and a count.');

    const byDate = new Map();
    for (const [date, count] of pairs) {
      if (parseIso(date) === null) throw new YearError(`"${String(date).slice(0, 20)}" is not a real date.`);
      if (typeof count !== 'number' || !Number.isInteger(count) || count < 0 || count > 100000) {
        throw new YearError(`The count for ${date} must be a whole number from 0 up. It is ${JSON.stringify(count)}.`);
      }
      if (byDate.has(date) && byDate.get(date) !== count) throw new YearError(`${date} appears twice with different counts.`);
      byDate.set(date, count);
    }

    // GitHub's calendar pads the first and last week with neighbouring years, so
    // keep the year that holds the most dates.
    const perYear = new Map();
    for (const d of byDate.keys()) perYear.set(d.slice(0, 4), (perYear.get(d.slice(0, 4)) || 0) + 1);
    const [year, found] = [...perYear].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))[0];

    const days = [];
    let total = 0;
    const end = Date.UTC(+year, 11, 31);
    for (let t = Date.UTC(+year, 0, 1); t <= end; t += DAY) {
      const date = new Date(t).toISOString().slice(0, 10);
      const count = byDate.get(date) || 0;
      total += count;
      days.push({ date, count });
    }
    if (!total) throw new YearError(`Every day of ${year} is zero, so the strip would have no holes.`);
    return { user: String(user).slice(0, 39), year: +year, days, total, filled: days.length - found };
  }

  /** Plain facts about a year. Nothing here guesses at reasons. */
  function describeYear(year) {
    let active = 0; let run = 0; let longest = 0; let longestEnd = -1; let busiest = 0;
    const months = Array.from({ length: 12 }, () => ({ count: 0, active: 0 }));
    year.days.forEach((d, i) => {
      const m = months[+d.date.slice(5, 7) - 1];
      m.count += d.count;
      if (d.count) { active++; m.active++; run = 0; } else if (++run > longest) { longest = run; longestEnd = i; }
      if (d.count > year.days[busiest].count) busiest = i;
    });
    return {
      active, months, busiest: year.days[busiest],
      quiet: longest ? { days: longest, from: year.days[longestEnd - longest + 1].date, to: year.days[longestEnd].date } : null,
    };
  }

  MB.YearError = YearError;
  MB.readYear = readYear;
  MB.describeYear = describeYear;
})(globalThis);
