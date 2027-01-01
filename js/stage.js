/* Draws the strip, the comb and the wooden top. Units are millimetres of paper
 * times one scale, so what is on screen is the same layout that gets printed. */
(function (root) {
  'use strict';
  const MB = (root.MusicBox = root.MusicBox || {});
  const { SQUARE } = MB;
  const LEAD_IN = 30; const TAIL = 20;
  const INK = '#12283a'; const PAPER = '#f6f8f4'; const LINE = '#5d9aa5';
  const SANS = '"Barlow Semi Condensed", "Arial Narrow", sans-serif';
  const SERIF = 'Besley, Georgia, serif';

  /** Walnut, grown once from stretched noise. */
  function makeWood(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const img = g.createImageData(w, h);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const grid = Array.from({ length: 24 * 130 }, rnd);
    const at = (x, y) => grid[(((y % 130) + 130) % 130) * 24 + (((x % 24) + 24) % 24)];
    const smooth = (t) => t * t * (3 - 2 * t);
    const value = (x, y) => {
      const xi = Math.floor(x); const yi = Math.floor(y); const u = smooth(x - xi); const v = smooth(y - yi);
      return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const bend = value(x / 150, y / 60) * 26;
        const rings = value(x / 420, (y + bend) / 4.2);
        const fine = value(x / 46, (y + bend) * 0.9);
        const broad = value(x / 300 + 9, y / 46 + 30);
        const k = 0.66 + rings * 0.34 + fine * 0.13 + broad * 0.24 - (rings > 0.82 ? (rings - 0.82) * 1.5 : 0);
        const i = (y * w + x) * 4;
        img.data[i] = 96 * k; img.data[i + 1] = 57 * k; img.data[i + 2] = 34 * k; img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  class Stage {
    constructor(canvas, front) {
      this.canvas = canvas; this.front = front;
      this.g = canvas.getContext('2d');
      this.wood = makeWood(900, 320);
      front.style.setProperty('--wood', `url(${this.wood.toDataURL('image/jpeg', 0.86)})`);
      this.hits = [];
    }

    setStrip(strip) { this.strip = strip; this.hits = new Array(strip.box.teeth.length).fill(-1e9); this.resize(); }

    resize() {
      const W = this.canvas.clientWidth || document.documentElement.clientWidth;
      const H = root.innerHeight;
      const narrow = W < 700;
      const target = Math.max(236, Math.min(narrow ? 262 : 372, H * 0.4));
      const { width } = this.strip.box;
      this.scale = Math.min(target / width, narrow ? 4.6 : 6.6);
      this.boxW = narrow ? W : Math.min(820, W - 80);
      this.boxX = (W - this.boxW) / 2;
      this.pad = narrow ? 24 : 32; // wood showing above and below the paper
      this.W = W;
      this.top = 10 + this.pad;
      this.H = Math.round(this.top + width * this.scale + this.pad);
      this.mark = Math.round(this.boxX + this.boxW * (narrow ? 0.5 : 0.56));
      this.combLeft = this.boxX + (narrow ? 14 : 44);
      this.dpr = Math.min(2, root.devicePixelRatio || 1);
      this.canvas.width = Math.round(W * this.dpr);
      this.canvas.height = Math.round(this.H * this.dpr);
      this.canvas.style.height = this.H + 'px';
      this.front.style.setProperty('--box-w', this.boxW + 'px');
      this.drawUnder(); this.drawOver();
    }

    layer() {
      const c = document.createElement('canvas');
      c.width = this.canvas.width; c.height = this.canvas.height;
      const g = c.getContext('2d');
      g.scale(this.dpr, this.dpr);
      return [c, g];
    }

    /** Static things below the paper: the box top. */
    drawUnder() {
      const [c, g] = this.layer();
      const { boxX, boxW, H } = this;
      g.save();
      g.beginPath(); g.roundRect(boxX, 10, boxW, H + 20, [10, 10, 0, 0]); g.clip();
      for (let y = 10; y < H; y += 320) g.drawImage(this.wood, boxX, y, 900, 320);
      const light = g.createLinearGradient(0, 10, 0, H);
      light.addColorStop(0, '#ffdca52e'); light.addColorStop(0.25, '#ffdca512'); light.addColorStop(1, '#1d0f0730');
      g.fillStyle = light; g.fillRect(boxX, 10, boxW, H);
      g.fillStyle = '#ffe2b04d'; g.fillRect(boxX, 10, boxW, 1.5);
      g.fillStyle = '#1d0f0788'; g.fillRect(boxX, H - 1.5, boxW, 1.5);
      g.restore();
      this.under = c;
    }

    brass(g, x0, y0, x1, y1) {
      const b = g.createLinearGradient(x0, y0, x1, y1);
      b.addColorStop(0, '#f0d892'); b.addColorStop(0.35, '#d2ab56'); b.addColorStop(0.55, '#e9cd84'); b.addColorStop(1, '#8d6824');
      return b;
    }

    screw(g, x, y, r, turn) {
      g.fillStyle = '#4a3410aa'; g.beginPath(); g.arc(x + 0.8, y + 1.2, r + 0.8, 0, 7); g.fill();
      const s = g.createRadialGradient(x - r / 3, y - r / 3, 0.5, x, y, r);
      s.addColorStop(0, '#fff4cf'); s.addColorStop(1, '#a67c31');
      g.fillStyle = s; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.strokeStyle = '#5a3f12'; g.lineWidth = Math.max(1.2, r / 4);
      g.beginPath(); g.moveTo(x - r * 0.8 * Math.cos(turn), y - r * 0.8 * Math.sin(turn)); g.lineTo(x + r * 0.8 * Math.cos(turn), y + r * 0.8 * Math.sin(turn)); g.stroke();
    }

    toothY(t) { const { box } = this.strip; return this.top + (box.width - MB.rowMm(box, t)) * this.scale; }

    /** Where the bar that holds the teeth ends, for a given tooth. Low teeth are longer. */
    rootX(t) {
      const n = this.strip.box.teeth.length - 1;
      const long = (this.mark - this.combLeft) * 0.66;
      return this.mark - long * (1 - 0.56 * (t / n));
    }

    /** Static metal above the paper: the comb's bar and the two side plates. */
    drawOver() {
      const [c, g] = this.layer();
      const { strip, mark, combLeft, top, scale } = this;
      const n = strip.box.teeth.length - 1;
      const yTop = this.toothY(n) - scale * 2.2; const yBot = this.toothY(0) + scale * 2.2;
      const s = this.W < 700 ? 0.72 : 1;

      // side plates, top and bottom of the paper path
      for (const y of [top - 19 * s, top + strip.box.width * scale - 1]) {
        g.save(); g.shadowColor = '#1d0f0799'; g.shadowBlur = 7; g.shadowOffsetY = 3;
        g.fillStyle = this.brass(g, combLeft, y, combLeft + 60, y + 90);
        g.beginPath(); g.roundRect(combLeft - 8 * s, y, mark - combLeft + 62 * s, 20 * s, 4); g.fill(); g.restore();
        g.fillStyle = '#fff6d877'; g.fillRect(combLeft - 4 * s, y + 1, mark - combLeft + 54 * s, 1);
        this.screw(g, combLeft + 6 * s, y + 10 * s, 5.5 * s, 0.5);
        this.screw(g, mark + 42 * s, y + 10 * s, 5.5 * s, 2);
      }

      // the bar
      g.save(); g.shadowColor = '#1d0f0799'; g.shadowBlur = 10; g.shadowOffsetX = 2; g.shadowOffsetY = 5;
      g.fillStyle = this.brass(g, combLeft, yTop, combLeft + 190, yBot);
      g.beginPath(); g.moveTo(combLeft, yTop);
      g.lineTo(this.rootX(n) + 3, yTop); g.lineTo(this.rootX(0) + 3, yBot); g.lineTo(combLeft, yBot); g.closePath(); g.fill();
      g.restore();
      g.strokeStyle = '#fff6d8aa'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(combLeft + 0.5, yBot); g.lineTo(combLeft + 0.5, yTop + 0.5); g.lineTo(this.rootX(n) + 2, yTop + 0.5); g.stroke();
      const inset = 17 * s;
      this.screw(g, combLeft + inset, yTop + inset, 7.5 * s, 1);
      this.screw(g, combLeft + inset, yBot - inset, 7.5 * s, 2.3);
      this.screw(g, combLeft + inset, (yTop + yBot) / 2, 7.5 * s, 0.2);

      // stamped into the bar
      g.save();
      g.translate(combLeft + 44 * s, yBot - 16 * s); g.rotate(-Math.PI / 2);
      g.font = `800 ${Math.round(23 * s)}px ${SERIF}`; g.textBaseline = 'middle';
      const label = strip.year.user ? `${strip.year.user} ${strip.year.year}` : String(strip.year.year);
      const room = yBot - yTop - 40 * s;
      const fit = Math.min(1, room / g.measureText(label).width);
      g.scale(fit, fit);
      g.fillStyle = '#fff3c4aa'; g.fillText(label, 0, 1.2); g.fillStyle = '#5a3f12'; g.fillText(label, 0, 0);
      g.restore();
      this.over = c;
    }

    hit(tooth, time) { this.hits[tooth] = time; }

    /** True while a tooth is still visibly moving. */
    ringing(time) { return this.hits.some((h) => time - h < 1100); }

    /**
     * @param {number} mm position of the strip under the comb tips
     * @param {number} time milliseconds, for the teeth
     * @param {number|null} marker for reduced motion: where the current day sits if the paper is held still
     */
    draw(mm, time, marker = null, still = false) {
      const { g, strip, scale, W, top, mark, boxX, boxW } = this;
      const { box } = strip;
      const X = (v) => mark + (v - mm) * scale;
      const hPaper = box.width * scale;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, this.canvas.width, this.canvas.height);
      g.drawImage(this.under, 0, 0);
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      const x0 = Math.max(-20, X(-LEAD_IN)); const x1 = Math.min(W + 20, X(strip.length + TAIL));
      const corner = X(-LEAD_IN);
      const shape = () => {
        g.beginPath(); g.moveTo(x0, top);
        g.lineTo(x1, top); g.lineTo(x1, top + hPaper);
        if (corner > -20 - 8 * scale) { g.lineTo(corner + 8 * scale, top + hPaper); g.lineTo(corner, top + hPaper - 14 * scale); } else g.lineTo(x0, top + hPaper);
        g.closePath();
      };
      if (x1 > x0) {
        g.save(); g.shadowColor = '#14261fa6'; g.shadowBlur = 9; g.shadowOffsetY = 4; g.fillStyle = PAPER; shape(); g.fill(); g.restore();
        g.save(); shape(); g.clip();
        // where the paper leaves the wood it dips to the bench and loses a little light
        const shade = g.createLinearGradient(0, 0, W, 0);
        const a = boxX / W; const b = (boxX + boxW) / W;
        if (a > 0.02) {
          shade.addColorStop(Math.max(0, a - 0.05), '#16302700'); shade.addColorStop(a, '#16302730'); shade.addColorStop(Math.min(1, a + 0.002), '#16302700');
          shade.addColorStop(b - 0.002, '#16302700'); shade.addColorStop(b, '#16302730'); shade.addColorStop(Math.min(1, b + 0.05), '#16302700');
          g.fillStyle = shade; g.fillRect(x0, top, x1 - x0, hPaper);
        }
        this.print(X, top, hPaper, x0, x1);
        this.holes(X, x0, x1);
        g.restore();
      }

      this.axle(mm);
      this.teeth(time, still);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(this.over, 0, 0);
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // reading mark
      const mx = marker === null ? mark : X(marker);
      g.fillStyle = '#a72a22';
      g.beginPath(); g.moveTo(mx - 7, top - 7); g.lineTo(mx + 7, top - 7); g.lineTo(mx, top + 5); g.closePath(); g.fill();
      if (marker !== null) { g.globalAlpha = 0.75; g.fillRect(mx - 1, top, 2, hPaper); g.globalAlpha = 1; }
    }

    print(X, top, hPaper, x0, x1) {
      const { g, strip, scale } = this;
      const { box } = strip;
      const edge = box.edge * scale;
      g.strokeStyle = LINE; g.lineWidth = 0.7; g.globalAlpha = 0.5;
      g.beginPath();
      box.teeth.forEach((_, t) => { const y = this.toothY(t); g.moveTo(x0, y); g.lineTo(x1, y); });
      g.stroke();
      const small = Math.max(10, Math.min(13, scale * 2.5));
      g.textBaseline = 'alphabetic';
      const y1 = top + edge; const y2 = top + hPaper - edge;
      const first = MB.dayAt(strip, this.fromX(x0, X)); const last = MB.dayAt(strip, this.fromX(x1, X));
      for (let i = first; i <= last; i++) {
        const d = strip.days[i]; const x = X(d.start); const monday = d.weekday === 0;
        g.globalAlpha = monday ? 0.95 : 0.32; g.lineWidth = monday ? 1.2 : 0.8;
        g.beginPath(); g.moveTo(x, y1); g.lineTo(x, y2); g.stroke();
        g.globalAlpha = 1;
        if (monday) { g.fillStyle = '#3c6b76'; g.font = `400 ${small}px ${SANS}`; g.fillText(+d.date.slice(8, 10), x + 1, top + hPaper - edge * 0.3); }
      }
      // months, which may start off screen
      g.fillStyle = INK; g.font = `800 ${Math.max(12, Math.min(20, scale * 3.6))}px ${SERIF}`;
      strip.days.forEach((d, i) => {
        if (d.date.endsWith('-01') && i <= last) {
          const x = X(d.start);
          if (x > x0 - 200) g.fillText(MB.MONTHS[+d.date.slice(5, 7) - 1], x + scale * 3.4, top + edge * 0.74);
        }
      });
      g.globalAlpha = 1;
    }

    fromX(x, X) { return (x - X(0)) / this.scale; }

    holes(X, x0, x1) {
      const { g, strip, scale, boxX, boxW, mark } = this;
      const r = (strip.box.hole / 2) * scale * 1.12;
      for (const n of strip.notes) {
        const x = X(n.mm);
        if (x < x0 - r || x > x1 + r) continue;
        const y = this.toothY(n.tooth);
        const overWood = x > boxX && x < boxX + boxW;
        g.fillStyle = overWood ? '#25130a' : '#4b7265';
        g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
        g.strokeStyle = overWood ? '#00000066' : '#1f3d3477'; g.lineWidth = 1.4; // the cut edge, in shade at the top
        g.beginPath(); g.arc(x, y, r - 0.5, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
        g.strokeStyle = '#ffffff'; g.lineWidth = 1;
        g.beginPath(); g.arc(x, y, r + 0.5, Math.PI * 0.1, Math.PI * 0.9); g.stroke();
      }
    }

    /** The rod of star wheels that feels for holes. It turns with the paper. */
    axle(mm) {
      const { g, strip, mark, scale, top } = this;
      const w = Math.max(9, scale * 2.5); const x = mark + 1;
      g.save(); g.shadowColor = '#12283a77'; g.shadowBlur = 6; g.shadowOffsetX = 2; g.shadowOffsetY = 2;
      const rod = g.createLinearGradient(x, 0, x + w, 0);
      rod.addColorStop(0, '#5f6d76'); rod.addColorStop(0.35, '#dfe7ea'); rod.addColorStop(1, '#4a565e');
      g.fillStyle = rod; g.fillRect(x + w * 0.2, top - 6, w * 0.6, strip.box.width * scale + 12);
      g.restore();
      const phase = ((mm / 3.6) % 1 + 1) % 1;
      strip.box.teeth.forEach((_, t) => {
        const y = this.toothY(t); const h = scale * 1.25;
        g.fillStyle = rod; g.fillRect(x, y - h / 2, w, h);
        g.fillStyle = '#26323a';
        for (let k = 0; k < 2; k++) {
          const p = (k + 1 - phase) / 2; const px = x + w * (0.5 - 0.5 * Math.cos(Math.PI * p));
          g.fillRect(px - 0.7, y - h / 2, 1.4, h);
        }
      });
    }

    teeth(time, still) {
      const { g, strip, mark, scale } = this;
      const half = scale * strip.box.pitch * 0.39;
      strip.box.teeth.forEach((_, t) => {
        const y = this.toothY(t); const x0 = this.rootX(t); const age = time - this.hits[t];
        const live = age >= 0 && age < 1100;
        const swing = live && !still ? Math.sin(age / 9) * Math.exp(-age / 260) * scale * 0.42 : 0;
        const tip = half * 0.72;
        g.fillStyle = '#0d1f1838';
        g.beginPath(); g.moveTo(x0, y - half + 3); g.lineTo(mark, y - tip + 4); g.lineTo(mark, y + tip + 4); g.lineTo(x0, y + half + 3); g.fill();
        const steel = g.createLinearGradient(0, y - half, 0, y + half);
        if (live) { const k = Math.exp(-age / 380); steel.addColorStop(0, '#ffffff'); steel.addColorStop(0.5, k > 0.3 ? '#fff3cf' : '#e9eef0'); steel.addColorStop(1, '#a3a79a'); } else { steel.addColorStop(0, '#f2f6f7'); steel.addColorStop(0.45, '#c3cdd2'); steel.addColorStop(1, '#7d8a92'); }
        g.fillStyle = steel;
        const mid = (x0 + mark) / 2;
        g.beginPath(); g.moveTo(x0 - 2, y - half);
        g.quadraticCurveTo(mid, y - half, mark, y - tip + swing); g.lineTo(mark, y + tip + swing);
        g.quadraticCurveTo(mid, y + half, x0 - 2, y + half); g.closePath(); g.fill();
      });
    }
  }

  /** The whole year as one small strip. */
  function drawOverview(canvas, strip, mm) {
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    const W = canvas.clientWidth; const H = canvas.clientHeight;
    if (canvas.width !== Math.round(W * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const k = W / strip.length; const h = 40;
    g.fillStyle = PAPER; g.fillRect(0, 0, W, h);
    g.fillStyle = '#12283a1f'; g.fillRect(0, 0, mm * k, h);
    const { box } = strip; const inner = h - 8;
    g.fillStyle = INK;
    const r = W < 700 ? 0.95 : 1.35;
    for (const n of strip.notes) { g.beginPath(); g.arc(n.mm * k + r, h - 4 - (n.tooth / (box.teeth.length - 1)) * inner, r, 0, 7); g.fill(); }
    g.font = `400 ${W < 700 ? 13 : 15}px ${SANS}`; g.textBaseline = 'alphabetic';
    for (const d of strip.days) {
      if (!d.date.endsWith('-01')) continue;
      const name = MB.MONTHS[+d.date.slice(5, 7) - 1]; const x = d.start * k;
      g.fillRect(x, h, 1, 5);
      g.fillText(W < 700 ? name[0] : W < 1000 ? name.slice(0, 3) : name, x + 3, h + 17);
    }
    g.fillStyle = '#a72a22'; g.fillRect(Math.min(W - 3, mm * k - 1), -2, 3, h + 6);
  }

  Object.assign(MB, { Stage, drawOverview });
})(globalThis);
