/* Reads anyone's public year on GitHub, by name and without signing in.
 * GitHub's own calendar page can't be read from another site, so this goes
 * through an open source service that reads it for us:
 * https://github.com/grubersjoe/github-contributions-api */
(function (root) {
  'use strict';
  const MB = (root.MusicBox = root.MusicBox || {});
  const SERVICE = 'https://github-contributions-api.jogruber.de/v4/';
  const NAME = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

  /** Accepts "name", "@name" and a pasted profile address. Returns '' when it can't be a GitHub name. */
  function cleanName(text) {
    const t = String(text).trim()
      .replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '')
      .replace(/^@/, '')
      .replace(/[/?#].*$/, '');
    return NAME.test(t) ? t : '';
  }

  async function githubYear(text, year, { fetch = root.fetch.bind(root), patience = 15000 } = {}) {
    const name = cleanName(text);
    if (!name) throw new MB.YearError('That can\'t be a GitHub name. Use letters, numbers and single dashes, like ada-lovelace.');
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), patience);
    let data;
    try {
      const res = await fetch(`${SERVICE}${encodeURIComponent(name)}?y=${year}`, { signal: stop.signal });
      if (res.status === 404) throw new MB.YearError(`GitHub has no user called ${name}. Check the spelling.`);
      if (res.status === 429) throw new MB.YearError('Too many people are asking at once. Wait a minute and try again.');
      if (!res.ok) throw new Error(`status ${res.status}`);
      data = await res.json();
    } catch (e) {
      if (e instanceof MB.YearError) throw e;
      throw new MB.YearError('The calendar could not be fetched right now. Try again in a minute, or load a file further down the page.');
    } finally { clearTimeout(timer); }

    const days = (data && Array.isArray(data.contributions) ? data.contributions : []).filter((d) => d && String(d.date).startsWith(`${year}-`));
    if (!days.length) throw new MB.YearError(`No calendar came back for ${name} in ${year}.`);
    if (!days.some((d) => d.count)) {
      throw new MB.YearError(`${name} has no public contributions in ${year}, so there is nothing to play. If your work is private, open "My work is mostly private" below.`);
    }
    return MB.readYear({ user: name, days: days.map((d) => ({ date: d.date, count: d.count })) });
  }

  /** The owner's own view of the calendar. Signed in, GitHub counts private days here too. */
  const calendarAddress = (name, year) => `https://github.com/users/${name}/contributions?from=${year}-01-01&to=${year}-12-31`;

  /** Browsers that save a page as .mhtml write it in quoted-printable. */
  function unpack(text) {
    if (!/^Content-Transfer-Encoding:\s*quoted-printable/im.test(text.slice(0, 4000))) return text;
    return text.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  }

  /** Reads the calendar page a visitor saved from their own browser. */
  function readSavedPage(text, year) {
    const html = unpack(String(text));
    const dateOf = new Map();
    for (const [cell] of html.matchAll(/<td\b[^>]*\bdata-date=[^>]*>/g)) {
      const id = /\bid="([^"]+)"/.exec(cell);
      const date = /\bdata-date="(\d{4}-\d{2}-\d{2})"/.exec(cell);
      if (id && date) dateOf.set(id[1], date[1]);
    }
    const days = {};
    for (const [, attrs, words] of html.matchAll(/<tool-tip\b([^>]*)>([^<]*)<\/tool-tip>/g)) {
      const target = /\bfor="([^"]+)"/.exec(attrs);
      const date = target && dateOf.get(target[1]);
      const count = /^\s*(No|[\d,]+) contributions?\b/.exec(words);
      if (date && count && date.startsWith(`${year}-`)) days[date] = count[1] === 'No' ? 0 : Number(count[1].replace(/,/g, ''));
    }
    if (!Object.keys(days).length) {
      throw new MB.YearError(`There is no ${year} calendar in that file. Save the page that "Open my calendar" shows, and choose the saved page itself.`);
    }
    const user = /\/users\/([a-z\d-]{1,39})\/contributions/i.exec(html);
    return MB.readYear({ user: user ? user[1] : '', days });
  }

  MB.cleanName = cleanName;
  MB.calendarAddress = calendarAddress;
  MB.readSavedPage = readSavedPage;
  MB.githubYear = githubYear;
})(globalThis);
