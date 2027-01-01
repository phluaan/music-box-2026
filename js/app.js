/* Connects the handle, the paper, the sound and the forms. */
(function (root) {
  'use strict';
  const MB = root.MusicBox;
  const $ = (id) => document.getElementById(id);
  const TURN = 7 * MB.SQUARE; // one turn of the handle on screen is one plain week
  const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const calm = root.matchMedia('(prefers-reduced-motion: reduce)');

  const player = new MB.Player();
  const stage = new MB.Stage($('strip'), $('front'));
  let year; let strip; let schedule;
  let mm = 0; // position of the strip, the one piece of state everything follows
  let mode = 'idle'; // idle, play, drag, drive
  let speed = 18;
  let shownDay = -1;
  let frame = 0;
  let ending = '';
  let whole = false; // true when the year came from a file, so private days can be in it
  let mine = false; // true once the listener has put in a year of their own

  const plural = (n, word) => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;

  // ---------- what the page says about a position ----------

  function dayWords(i) {
    const d = strip.days[i];
    let quiet = 0;
    for (let k = i; k >= 0 && !strip.days[k].count; k--) quiet++;
    return {
      day: MB.sayDate(d.date),
      date: `${WEEKDAYS[d.weekday]} ${MB.sayDate(d.date)}`,
      count: d.count ? plural(d.count, 'contribution') : 'No contributions',
      note: `${WEEKDAYS[d.weekday]}, ${d.count ? `${plural(d.holes, 'hole')}, ${d.chord.replace('m', ' minor')}${d.chord.endsWith('m') ? '' : ' major'}` : quiet > 1 ? `blank paper for ${quiet} days` : 'blank paper'}`,
    };
  }

  function show() {
    const i = MB.dayAt(strip, mm);
    if (i !== shownDay) {
      shownDay = i;
      const w = dayWords(i);
      $('plate-date').textContent = w.day;
      $('plate-count').textContent = w.count;
      $('plate-note').textContent = w.note;
      $('seek').value = i;
      $('seek').setAttribute('aria-valuetext', `${w.date}, ${w.count}`);
      $('crank').setAttribute('aria-valuenow', i + 1);
      $('crank').setAttribute('aria-valuetext', `${w.date}, ${w.count}`);
      MB.drawOverview($('overview'), strip, mm);
    }
    if (ending) { $('plate-note').textContent = ending; ending = ''; }
    const time = performance.now();
    if (calm.matches) {
      // Hold the paper still for a week at a time and move the mark instead.
      const d = strip.days[i];
      const monday = strip.days[Math.max(0, i - d.weekday)];
      stage.draw(monday.start, time, d.start, true);
      $('crank-arm').setAttribute('transform', `rotate(${(Math.floor(monday.start / TURN) % 4) * 90})`);
    } else {
      stage.draw(mm, time);
      $('crank-arm').setAttribute('transform', `rotate(${((mm / TURN) * 360) % 360})`);
    }
  }

  const say = (text) => { $('said').textContent = text; };

  // ---------- turning by hand ----------

  /** Moves the paper and sounds whatever passes under the comb on the way forward. */
  function feed(to, loud = true) {
    to = Math.max(0, Math.min(strip.length, to));
    if (loud && to > mm && player.ctx) {
      const from = mm;
      // A hole exactly at the mark has not been felt yet when standing at the very start of its day.
      for (const n of strip.notes) {
        if (n.mm < from) continue;
        if (n.mm >= to) break;
        player.pluck(n.tooth);
        stage.hit(n.tooth, performance.now());
      }
      if ($('ticks').checked && Math.ceil(from / MB.SQUARE) * MB.SQUARE < to) player.tick();
    }
    mm = to;
  }

  let driveTo = 0;
  let driveLast = 0;
  function drive(target) {
    stop();
    wake();
    driveTo = Math.max(0, Math.min(strip.length, target));
    if (mode !== 'drive') { mode = 'drive'; driveLast = performance.now(); }
    run();
  }

  // ---------- playing by itself ----------

  let playFrom = 0; let playStart = 0; let nextNote = 0; let nextTick = 0; let timer = 0; let queue = [];

  function plan() {
    schedule = MB.schedule(strip, speed);
  }

  function playhead() {
    const delay = player.ctx.outputLatency || 0;
    return playFrom + Math.max(0, player.now - delay - playStart) * speed;
  }

  /** Hands the audio clock every event in the next moment. Notes are timed by it, not by this timer. */
  function pump() {
    const ahead = player.now + (document.hidden ? 1.6 : 0.2);
    const when = (t) => playStart + t - playFrom / speed;
    while (nextNote < schedule.length && when(schedule[nextNote].time) < ahead) {
      const e = schedule[nextNote++];
      const at = when(e.time);
      player.pluck(e.tooth, at);
      queue.push([at, e.tooth]);
    }
    while (nextTick * MB.SQUARE < strip.length && when((nextTick * MB.SQUARE) / speed) < ahead) {
      if ($('ticks').checked) player.tick(when((nextTick * MB.SQUARE) / speed));
      nextTick++;
    }
  }

  function play() {
    wake();
    if (mm >= strip.length - 0.01) mm = 0;
    mode = 'play';
    playFrom = mm;
    playStart = player.now + 0.06;
    nextNote = strip.notes.findIndex((n) => n.mm >= mm - 1e-6);
    if (nextNote < 0) nextNote = strip.notes.length;
    nextTick = Math.ceil(mm / MB.SQUARE - 1e-6);
    queue = [];
    pump();
    timer = setInterval(pump, 40);
    $('play').textContent = 'Pause';
    run();
  }

  function stop() {
    if (mode === 'play') {
      clearInterval(timer);
      mm = Math.min(strip.length, playhead());
      player.cancel();
      $('play').textContent = mm > 0 && mm < strip.length ? 'Play on' : 'Play the year';
    }
    mode = 'idle';
  }

  function wake() {
    try { player.wake(strip.box); } catch (e) { say(e.message); $('plate-note').textContent = e.message; }
  }

  // ---------- one loop, running only while something moves ----------

  function run() { if (!frame) frame = requestAnimationFrame(step); }

  function step(now) {
    frame = 0;
    if (mode === 'play') {
      mm = Math.min(strip.length, playhead());
      const heard = player.now - (player.ctx.outputLatency || 0);
      while (queue.length && queue[0][0] <= heard) stage.hit(queue.shift()[1], now);
      if (mm >= strip.length) { stop(); ended(); }
    } else if (mode === 'drive') {
      const dt = Math.min(0.05, (now - driveLast) / 1000); driveLast = now;
      const pace = Math.max(speed, (driveTo - mm) * 2.5);
      feed(Math.min(driveTo, mm + pace * dt));
      if (mm >= driveTo) mode = 'idle';
    }
    show();
    if (mode === 'play' || mode === 'drive' || stage.ringing(now)) run();
  }

  /** The song is over, so this is the moment to offer the listener their own. */
  function ended() {
    say(mine ? 'End of the year.' : 'End of the year. You can hear your own with the button next to the handle.');
    if (mine) return;
    ending = 'What does yours sound like?';
    $('yours').classList.remove('call');
    void $('yours').offsetWidth;
    $('yours').classList.add('call');
  }

  function jump(to) {
    const playing = mode === 'play';
    stop();
    mm = Math.max(0, Math.min(strip.length, to));
    $('play').textContent = mm > 0 && mm < strip.length ? 'Play on' : 'Play the year';
    if (playing) play(); else run();
  }

  // ---------- controls ----------

  $('play').addEventListener('click', () => {
    if (mode === 'play') { stop(); const w = dayWords(MB.dayAt(strip, mm)); say(`Paused at ${w.date}, ${w.count}.`); } else play();
  });
  $('rewind').addEventListener('click', () => { stop(); jump(0); say('Back at 1 January.'); });
  $('seek').addEventListener('input', (e) => jump(strip.days[+e.target.value].start));

  const crank = $('crank');
  let grip = null;
  const angleOf = (e) => {
    const r = crank.getBoundingClientRect();
    return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2);
  };
  crank.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault();
    crank.focus({ preventScroll: true });
    crank.setPointerCapture(e.pointerId);
    stop(); wake();
    mode = 'drag';
    grip = angleOf(e);
  });
  crank.addEventListener('pointermove', (e) => {
    if (grip === null) return;
    const a = angleOf(e);
    let turn = a - grip;
    if (turn > Math.PI) turn -= 2 * Math.PI; else if (turn < -Math.PI) turn += 2 * Math.PI;
    grip = a;
    feed(mm + (turn / (2 * Math.PI)) * TURN);
    run();
  });
  const letGo = () => { if (grip !== null) { grip = null; mode = 'idle'; $('play').textContent = mm > 0 && mm < strip.length ? 'Play on' : 'Play the year'; run(); } };
  crank.addEventListener('pointerup', letGo);
  crank.addEventListener('pointercancel', letGo);

  crank.addEventListener('keydown', (e) => {
    const i = MB.dayAt(strip, mm);
    const base = mode === 'drive' ? MB.dayAt(strip, driveTo) : i;
    const startOf = (k) => (k >= strip.days.length ? strip.length : strip.days[Math.max(0, k)].start);
    const actions = {
      ArrowRight: () => drive(startOf(base + 1)), ArrowUp: () => drive(startOf(base + 1)),
      ArrowLeft: () => jump(startOf(i - 1)), ArrowDown: () => jump(startOf(i - 1)),
      PageUp: () => drive(startOf(base + 7)), PageDown: () => jump(startOf(i - 7)),
      Home: () => jump(0), End: () => jump(startOf(strip.days.length - 1)),
      ' ': () => $('play').click(), Enter: () => $('play').click(),
    };
    if (!actions[e.key] || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    actions[e.key]();
  });

  // Pulling the paper works too.
  const paper = $('strip');
  let pull = null;
  paper.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    pull = e.clientX; paper.setPointerCapture(e.pointerId); paper.classList.add('held');
    stop(); wake(); mode = 'drag';
  });
  paper.addEventListener('pointermove', (e) => {
    if (pull === null) return;
    feed(mm + (pull - e.clientX) / stage.scale); pull = e.clientX; run();
  });
  const release = () => { if (pull !== null) { pull = null; paper.classList.remove('held'); mode = 'idle'; $('play').textContent = mm > 0 && mm < strip.length ? 'Play on' : 'Play the year'; run(); } };
  paper.addEventListener('pointerup', release);
  paper.addEventListener('pointercancel', release);

  function showSpeed() {
    const s = Math.round(strip.length / speed);
    const words = `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
    $('speed-out').textContent = `${words} a year`;
    const megabytes = Math.round(((strip.length / speed + 4.4) * 44100 * 4) / 1e6);
    $('wav-note').textContent = `The whole year at the speed set above. About ${megabytes} MB, mixed on your device, so give it a few seconds.`;
    $('speed').setAttribute('aria-valuetext', `The year takes ${words}`);
  }
  $('speed').addEventListener('input', (e) => {
    const playing = mode === 'play';
    if (playing) stop();
    speed = +e.target.value;
    plan(); showSpeed();
    if (playing) play();
  });
  document.querySelectorAll('input[name="comb"]').forEach((r) => r.addEventListener('change', () => load(year)));

  // ---------- downloads ----------

  function save(data, name, type) {
    const url = URL.createObjectURL(new Blob([data], { type }));
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  const title = () => `A music box of ${year.year}${year.user ? `, from the GitHub year of ${year.user}` : ''}`;

  const makers = {
    pdf: () => [MB.writePdf(strip, $('paper').value, title()), 'application/pdf'],
    svg: () => [MB.writeSvg(strip, title()), 'image/svg+xml'],
    mid: () => [MB.writeMidi(strip, speed, title()), 'audio/midi'],
    wav: async (progress) => {
      const r = await MB.renderStrip(strip, { speed, ticks: $('ticks').checked, breathe: async (p) => { progress(p); await new Promise((f) => setTimeout(f)); } });
      return [MB.writeWav(r.channels, r.rate), 'audio/wav'];
    },
  };
  document.querySelectorAll('[data-get]').forEach((b) => b.addEventListener('click', async () => {
    const kind = b.dataset.get;
    const label = b.textContent;
    b.disabled = true;
    try {
      if (kind === 'wav') { stop(); b.textContent = 'Mixing'; await new Promise((f) => setTimeout(f, 30)); }
      const [data, type] = await makers[kind]((p) => { b.textContent = `Mixing, ${Math.round(p * 100)}%`; });
      const user = (year.user || 'my').replace(/[^\w-]/g, '') || 'my';
      const name = `music-box-${year.year}-${user}-${strip.box.id}-notes.${kind}`;
      save(data, name, type);
      $('get-status').textContent = `Saved ${name}.`;
    } catch (e) {
      $('get-status').textContent = `The file could not be made: ${e.message}`;
    }
    b.textContent = label;
    b.disabled = false;
  }));

  // ---------- another year ----------

  const HOME = MB.DEFAULT_YEAR.user;
  const toTop = () => root.scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
  const isHome = () => year.user === HOME && year.year === MB.DEFAULT_YEAR.year && year.total === MB.DEFAULT_YEAR.total;

  /** Keeps the address in step with what is playing, so it can be copied or bookmarked. */
  function address(user) {
    const url = new URL(root.location.href);
    url.search = ''; url.hash = '';
    if (user) url.searchParams.set('user', user);
    return url.href;
  }
  function setAddress(user) { try { root.history.replaceState(null, '', address(user)); } catch (e) { /* opened from disk */ } }

  function goHome() {
    mine = false; whole = false;
    load(MB.readYear(MB.DEFAULT_YEAR));
    setAddress('');
    $('own-text').value = ''; $('own-error').textContent = '';
    say(`Back to ${HOME}'s ${year.year}.`);
    toTop();
  }
  $('back').addEventListener('click', () => { goHome(); crank.focus({ preventScroll: true }); });

  const ask = $('ask');

  /** The link needs a name, so it follows what is typed. */
  function pointCalendar() {
    const name = MB.cleanName($('ask-name').value);
    const a = $('ask-calendar');
    if (name) { a.href = MB.calendarAddress(name, MB.DEFAULT_YEAR.year); a.textContent = `open ${name}'s calendar`; } else { a.removeAttribute('href'); a.textContent = 'type your GitHub name above, then open your calendar here'; }
  }
  $('ask-name').addEventListener('input', pointCalendar);
  $('add-private').addEventListener('click', (e) => openAsk(e, true));
  $('ask-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    wake();
    try {
      if (file.size > 8e6) throw new MB.YearError('That file is over 8 MB. The saved calendar is about 300 KB.');
      const next = MB.readSavedPage(await file.text(), MB.DEFAULT_YEAR.year);
      if (!next.user) next.user = MB.cleanName($('ask-name').value);
      whole = true; mine = true;
      ask.close();
      load(next);
      setAddress('');
      say(`Playing ${next.user ? `${next.user}'s` : 'your'} ${next.year}: ${plural(next.total, 'contribution')}.`);
      toTop();
      crank.focus({ preventScroll: true });
      play();
    } catch (err) {
      if (!(err instanceof MB.YearError)) throw err;
      $('ask-error').textContent = err.message; $('ask-error').scrollIntoView({ block: 'center' });
    }
    e.target.value = '';
  });
  function openAsk(event, priv = false) {
    if (mode === 'play') stop();
    $('yours').classList.remove('call');
    $('ask-error').textContent = '';
    $('ask-private').open = priv;
    if (priv && year.user) $('ask-name').value = year.user;
    pointCalendar();
    ask.showModal();
    if (priv) $('ask-private').querySelector('summary').focus(); else $('ask-name').select();
  }
  $('yours').addEventListener('click', (e) => openAsk(e));
  $('yours-too').addEventListener('click', (e) => openAsk(e));
  $('ask-close').addEventListener('click', () => ask.close());
  ask.addEventListener('click', (e) => { if (e.target === ask) ask.close(); });

  let asking = 0;
  ask.addEventListener('close', () => { asking++; });
  $('ask-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const go = $('ask-go');
    if (go.disabled) return;
    const turn = ++asking;
    const label = go.textContent;
    $('ask-error').textContent = '';
    go.disabled = true; go.textContent = 'Punching the strip';
    wake(); // the browser allows sound only from a press like this one
    try {
      const next = await MB.githubYear($('ask-name').value, MB.DEFAULT_YEAR.year);
      if (turn !== asking) return; // closed while waiting
      ask.close();
      mine = true; whole = false;
      load(next);
      setAddress(next.user);
      say(`Playing ${next.user}'s ${next.year}: ${plural(next.total, 'contribution')}.`);
      toTop();
      crank.focus({ preventScroll: true });
      play();
    } catch (err) {
      if (!(err instanceof MB.YearError)) throw err;
      if (turn === asking) { $('ask-error').textContent = err.message; $('ask-name').focus(); }
    } finally { go.disabled = false; go.textContent = label; }
  });

  $('share').addEventListener('click', async () => {
    const b = $('share');
    const link = address(year.user);
    try { await root.navigator.clipboard.writeText(link); b.textContent = 'Link copied'; } catch (e) { b.textContent = link; }
    setTimeout(() => { b.textContent = 'Copy a link to this song'; }, 3000);
  });

  function loadOwn(text) {
    const error = $('own-error');
    try {
      const y = MB.readYear(text);
      mine = true; whole = true;
      load(y);
      setAddress('');
      error.textContent = '';
      say(`Punched ${y.year}${y.user ? ` for ${y.user}` : ''}: ${plural(y.total, 'contribution')}.${y.filled ? ` ${plural(y.filled, 'day')} without a number count as zero.` : ''}`);
      toTop();
      crank.focus({ preventScroll: true });
    } catch (e) {
      if (!(e instanceof MB.YearError)) throw e;
      error.textContent = e.message;
    }
  }
  $('own').addEventListener('submit', (e) => { e.preventDefault(); loadOwn($('own-text').value); });
  $('own-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 2e6) $('own-error').textContent = 'That file is over 2 MB. A year of daily counts is about 10 KB.';
    else loadOwn(await file.text());
    e.target.value = '';
  });

  // ---------- words and pictures that depend on the year ----------

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function sample(d) {
    const k = 3; const { box } = strip;
    const w = Math.max(1, d.squares) * MB.SQUARE;
    const notes = strip.notes.filter((n) => n.day === d.index);
    const rows = box.teeth.map((_, t) => `M0 ${box.width - MB.rowMm(box, t)}H${w + 2}`).join('');
    const cols = Array.from({ length: d.squares + 1 }, (_, i) => `M${1 + i * MB.SQUARE} ${box.edge}V${box.width - box.edge}`).join('');
    return `<figure><svg width="${(w + 2) * k}" height="${box.width * k}" viewBox="0 0 ${w + 2} ${box.width}" aria-hidden="true">`
      + `<path d="${rows}${cols}" stroke="#5d9aa5" stroke-width=".18" opacity=".6"/>`
      + notes.map((n) => `<circle cx="${1 + n.mm - d.start + 0.9}" cy="${box.width - MB.rowMm(box, n.tooth)}" r=".95" fill="#12283a"/>`).join('')
      + `</svg><figcaption><strong>${esc(MB.sayDate(d.date))}</strong><br>${plural(d.count, 'contribution')}<br>${plural(d.holes, 'hole')}</figcaption></figure>`;
  }

  function describe() {
    const f = MB.describeYear(year);
    const who = year.user ? `GitHub contributions by ${year.user}` : 'daily counts';
    $('title-year').textContent = year.year;
    document.title = `A music box of ${year.year}`;
    $('intro').textContent = `One year of ${who}, punched into paper. Each square is a day. ${f.quiet && f.quiet.days > 6
      ? `The longest blank stretch is ${f.quiet.days} days, and you have to turn the handle through all of it.` : 'Turn the handle to hear it.'}`;

    const busiest = strip.days.find((d) => d.date === f.busiest.date);
    const active = strip.days.filter((d) => d.count).sort((a, b) => a.count - b.count);
    const picks = [active[0], active[Math.floor(active.length * 0.6)], active[Math.floor(active.length * 0.9)], busiest];
    $('samples').innerHTML = [...new Set(picks)].map(sample).join('');

    $('facts').textContent = `${plural(year.total, 'contribution')} on ${plural(f.active, 'active day')}. `
      + (f.quiet ? `The longest run without any is ${plural(f.quiet.days, 'day')}, from ${MB.sayDate(f.quiet.from)} to ${MB.sayDate(f.quiet.to)}. ` : '')
      + `The busiest day is ${MB.sayDate(f.busiest.date)}, with ${f.busiest.count}.`;
    $('months').tBodies[0].innerHTML = f.months.map((m, i) => `<tr><th scope="row">${MB.MONTHS[i]}</th><td>${m.count}</td><td>${m.active}</td></tr>`).join('');
    $('svg-note').textContent = `One piece, ${((strip.length + 50) / 1000).toFixed(2)} m long and ${strip.box.width} mm wide, with holes, outline and printed lines in separate groups.`;
  }

  function load(next) {
    stop();
    year = next;
    const box = MB.BOXES[document.querySelector('input[name="comb"]:checked').value];
    strip = MB.punch(year, box);
    if (player.ctx) player.use(box); else setTimeout(() => player.prepare(box), 300);
    mm = 0; shownDay = -1;
    $('seek').max = strip.days.length - 1;
    crank.setAttribute('aria-valuemax', strip.days.length);
    $('play').textContent = 'Play the year';
    const home = isHome();
    $('whose').hidden = home;
    $('share').hidden = whole; // a loaded file exists only in this browser
    $('add-private').hidden = whole || !mine;
    $('whose-note').textContent = home ? '' : `${plural(year.total, 'contribution')}${whole ? ', from the file you loaded' : ', counting only what visitors to the profile can see'}.`;
    $('whose-text').textContent = `You are listening to ${year.user ? `${year.user}'s ${year.year}` : `your own ${year.year}`}`;
    $('source').textContent = ''; $('source').append(...(home ? homeSource : [year.user
      ? `Counts come from the GitHub calendar of ${year.user}. Only contributions that visitors to that profile can see are included.`
      : 'Counts come from the numbers you loaded. They stay in this browser.']));
    if (whole && !home) $('source').textContent = 'Counts come from the file you loaded. It stays in this browser.';
    $('yours').classList.remove('call');
    plan(); describe(); showSpeed();
    stage.setStrip(strip);
    show();
  }

  let width = 0;
  root.addEventListener('resize', () => {
    if (root.innerWidth === width) return; // a phone's address bar sliding away is not a resize
    width = root.innerWidth;
    stage.resize(); shownDay = -1; show();
  });
  document.addEventListener('visibilitychange', () => { if (mode === 'play') pump(); });
  calm.addEventListener('change', () => { shownDay = -1; show(); });
  root.addEventListener('pagehide', () => { if (mode === 'play') stop(); });

  const homeSource = [...$('source').childNodes].map((n) => n.cloneNode(true));

  async function begin() {
    width = root.innerWidth;
    load(MB.readYear(MB.DEFAULT_YEAR));
    // A fork can put its own file in data/ and link to ?year=name-2026.
    const query = new URLSearchParams(root.location.search);
    const user = query.get('user');
    if (user) {
      try {
        load(await MB.githubYear(user, MB.DEFAULT_YEAR.year));
      } catch (e) {
        openAsk();
        $('ask-name').value = MB.cleanName(user); $('ask-error').textContent = e.message;
      }
    }
    const name = query.get('year');
    if (name && /^[\w-]{1,60}$/.test(name)) {
      try {
        const res = await fetch(`data/${name}.json`);
        if (!res.ok) throw new MB.YearError(`There is no data/${name}.json on this site.`);
        load(MB.readYear(await res.text()));
      } catch (e) { $('own-error').textContent = e.message; }
    }
    if (document.fonts) document.fonts.ready.then(() => { stage.resize(); shownDay = -1; show(); });
    if ('serviceWorker' in navigator && /^https?:$/.test(root.location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // For recording and tests.
  MB.app = { get mm() { return mm; }, get mode() { return mode; }, get strip() { return strip; }, player, jump,
    pose(at) { stop(); stage.hits.fill(-1e9); for (const n of strip.notes) if (n.mm <= at && at - n.mm < 20) stage.hit(n.tooth, performance.now() - ((at - n.mm) / speed) * 1000); mm = at; show(); } };

  begin();
})(globalThis);
