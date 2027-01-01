/* Printable strips at true size: a multi-page PDF to punch by hand and one long
 * SVG for a laser cutter. All layout is in millimetres. */
(function (root) {
  'use strict';
  const MB = (root.MusicBox = root.MusicBox || {});

  const PAPERS = { a4: { label: 'A4', w: 297, h: 210 }, letter: { label: 'Letter', w: 279.4, h: 215.9 } };
  const LEAD_IN = 30; // blank paper to catch in the rollers
  const LEAD_OUT = 20;
  const PIECE = 240; // longest piece, without its glue tab
  const TAB = 8;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  /** "2026-03-08" to "8 March" */
  const sayDate = (date) => `${+date.slice(8, 10)} ${MONTHS[+date.slice(5, 7) - 1]}`;

  /** Hole centres in mm from the leading end and from the low edge. */
  function holesOf(strip) {
    return strip.notes.map((n) => ({ x: LEAD_IN + n.mm, y: MB.rowMm(strip.box, n.tooth), tooth: n.tooth, day: n.day }));
  }

  /** Every tooth once, low to high, to check which way round a real box reads. */
  function testHoles(box) {
    const gap = Math.min(8, 200 / box.teeth.length);
    return box.teeth.map((_, t) => ({ x: LEAD_IN + t * gap, y: MB.rowMm(box, t), tooth: t, day: -1 }));
  }

  /** Cuts the strip into pieces, moving each seam to a clear patch of paper if there is one. */
  function pieces(strip) {
    const total = LEAD_IN + strip.length + LEAD_OUT;
    const xs = holesOf(strip).map((h) => h.x);
    const out = [];
    let from = 0;
    while (total - from > PIECE + TAB) {
      let to = from + PIECE;
      for (let b = from + PIECE; b >= from + PIECE - 70; b--) {
        if (!xs.some((x) => x > b - 2 && x < b + TAB + 2)) { to = b; break; }
      }
      out.push({ from, to, tab: TAB });
      from = to;
    }
    out.push({ from, to: total, tab: 0 });
    return out;
  }

  /** Places the test strip and every piece on pages. */
  function layout(strip, paper) {
    const { w, h } = PAPERS[paper];
    const gap = 9;
    const top = 20;
    const perPage = Math.floor((h - top - 8) / (strip.box.width + gap));
    const all = [{ from: 0, to: PIECE, tab: 0, test: true }, ...pieces(strip)];
    const left = (w - PIECE - TAB) / 2;
    const pages = [];
    all.forEach((p, i) => {
      if (i % perPage === 0) pages.push([]);
      pages[pages.length - 1].push({ ...p, index: i, x: left, y: top + gap / 2 + (i % perPage) * (strip.box.width + gap) });
    });
    return { w, h, pages, count: all.length - 1 };
  }

  const r3 = (n) => String(Math.round(n * 1000) / 1000);
  const pdfText = (s) => '(' + [...String(s)].map((c) => {
    const k = c.charCodeAt(0);
    if ('()\\'.includes(c)) return '\\' + c;
    return k < 127 ? c : k < 256 ? '\\' + k.toString(8).padStart(3, '0') : '?';
  }).join('') + ')';

  /** Page drawing in mm from the top left corner. */
  class Page {
    constructor(h) { this.h = h; this.ops = ['2.834645669 0 0 2.834645669 0 0 cm 1 J']; }
    y(v) { return r3(this.h - v); }
    line(x1, y1, x2, y2, width, grey) { this.ops.push(`${grey} G ${width} w ${r3(x1)} ${this.y(y1)} m ${r3(x2)} ${this.y(y2)} l S`); }
    circle(x, y, r) {
      const k = r * 0.5523; const Y = this.h - y; const p = (a, b) => `${r3(a)} ${r3(b)}`;
      this.ops.push(`${p(x + r, Y)} m ${p(x + r, Y + k)} ${p(x + k, Y + r)} ${p(x, Y + r)} c ${p(x - k, Y + r)} ${p(x - r, Y + k)} ${p(x - r, Y)} c `
        + `${p(x - r, Y - k)} ${p(x - k, Y - r)} ${p(x, Y - r)} c ${p(x + k, Y - r)} ${p(x + r, Y - k)} ${p(x + r, Y)} c b`);
    }
    text(x, y, size, s, grey = 0, bold = false) { this.ops.push(`BT ${grey} g /F${bold ? 2 : 1} ${size} Tf ${r3(x)} ${this.y(y)} Td ${pdfText(s)} Tj ET`); }
  }

  function drawPiece(page, strip, piece, count) {
    const { box } = strip;
    const { x, y, from, to, tab, test } = piece;
    const end = to + tab;
    const X = (mm) => x + mm - from;
    const Y = (row) => y + box.width - row; // low notes at the bottom
    const right = X(end);

    const head = test
      ? 'Test strip. Punch this one first. It should climb from the lowest tooth to the highest.'
      : `Piece ${piece.index} of ${count}`;
    page.text(x, y - 1.4, 2.8, head, 0, true);

    box.teeth.forEach((_, t) => page.line(x, Y(MB.rowMm(box, t)), right, Y(MB.rowMm(box, t)), 0.08, 0.72));
    if (!test) {
      for (const d of strip.days) {
        for (let s = 0; s < d.squares; s++) {
          const mm = LEAD_IN + d.start + s * MB.SQUARE;
          if (mm < from || mm > end) continue;
          const monday = s === 0 && d.weekday === 0;
          if (s === 0) page.line(X(mm), Y(box.edge), X(mm), Y(box.width - box.edge), monday ? 0.16 : 0.06, monday ? 0.5 : 0.75);
          if (monday && mm < end - 4) page.text(X(mm) + 0.4, y + box.width - 1.6, 2.2, +d.date.slice(8, 10), 0.35);
          if (s === 0 && d.date.endsWith('-01') && mm < end - 16) page.text(X(mm) + 0.4, y + 3.4, 2.8, MONTHS[+d.date.slice(5, 7) - 1], 0.1, true);
        }
      }
    }
    if (from === 0) {
      box.teeth.forEach((m, t) => page.text(x + 14 + (t % 2) * 5, Y(MB.rowMm(box, t)) + 0.6, 1.9, MB.noteName(m + box.transpose), 0.25));
      page.text(x + 1.5, y + 3.4, 2.5, 'This end goes in first', 0.1);
    }
    page.ops.push(`0 G 0.85 g 0.15 w`);
    for (const h of test ? testHoles(box) : holesOf(strip)) {
      if (h.x < from - 1 || h.x > end + 1) continue;
      page.ops.push('0 G 0.85 g 0.15 w');
      page.circle(X(h.x), Y(h.y), box.hole / 2);
      page.ops.push('0 g');
      page.circle(X(h.x), Y(h.y), 0.12);
    }
    page.line(x, y, right, y, 0.2, 0);
    page.line(x, y + box.width, right, y + box.width, 0.2, 0);
    page.line(x, y, x, y + box.width, 0.2, 0);
    page.line(right, y, right, y + box.width, 0.2, 0);
    if (tab) {
      page.ops.push('[1 1] 0 d');
      page.line(X(to), y, X(to), y + box.width, 0.2, 0.2);
      page.ops.push('[] 0 d');
      page.text(X(to) + 0.6, y + 3.4, 2, 'glue', 0.3);
    }
  }

  function writePdf(strip, paper, title) {
    const plan = layout(strip, paper);
    const streams = plan.pages.map((list, i) => {
      const page = new Page(plan.h);
      const x = list[0].x;
      page.text(x, 10, 4, title, 0, true);
      page.text(x, 15, 2.8, `Page ${i + 1} of ${plan.pages.length}. ${strip.box.label}, strip ${strip.box.width} mm wide. Print at 100 percent, with "fit to page" off.`, 0.2);
      const cx = plan.w - x - 50;
      page.line(cx, 12, cx + 50, 12, 0.2, 0);
      page.line(cx, 10.5, cx, 13.5, 0.2, 0);
      page.line(cx + 50, 10.5, cx + 50, 13.5, 0.2, 0);
      page.text(cx, 9.4, 2.8, 'This line must measure 50 mm', 0.2);
      list.forEach((p) => drawPiece(page, strip, p, plan.count));
      return page.ops.join('\n');
    });

    const n = streams.length;
    const objects = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      `<< /Type /Pages /Count ${n} /Kids [${streams.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`,
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    ];
    const pt = (mm) => r3((mm / 25.4) * 72);
    streams.forEach((s, i) => {
      objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(plan.w)} ${pt(plan.h)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`);
      objects.push(`<< /Length ${s.length} >>\nstream\n${s}\nendstream`);
    });
    let out = '%PDF-1.4\n';
    const offsets = objects.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
    const xref = out.length;
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
    out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Uint8Array.from(out, (c) => c.charCodeAt(0)); // everything above is ASCII
  }

  const xml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function writeSvg(strip, title) {
    const { box } = strip;
    const w = LEAD_IN + strip.length + LEAD_OUT;
    const y = (row) => r3(box.width - row);
    const out = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${r3(w)}mm" height="${box.width}mm" viewBox="0 0 ${r3(w)} ${box.width}">`,
      `<title>${xml(title)}</title>`,
      '<g id="print" fill="none" stroke="#8aa" stroke-width="0.08" font-family="sans-serif">',
      ...box.teeth.map((_, t) => `<path d="M0 ${y(MB.rowMm(box, t))}H${r3(w)}"/>`),
    ];
    for (const d of strip.days) {
      const x = r3(LEAD_IN + d.start);
      if (d.weekday === 0) out.push(`<path d="M${x} ${box.edge}V${box.width - box.edge}"/>`);
      if (d.date.endsWith('-01')) out.push(`<text x="${x}" y="3.6" font-size="3" fill="#244" stroke="none">${MONTHS[+d.date.slice(5, 7) - 1]}</text>`);
    }
    out.push('</g>', '<g id="cut-holes" fill="none" stroke="#f00" stroke-width="0.1">');
    for (const h of holesOf(strip)) out.push(`<circle cx="${r3(h.x)}" cy="${y(h.y)}" r="${box.hole / 2}"/>`);
    out.push('</g>', `<path id="cut-outline" d="M0 0H${r3(w)}V${box.width}H8L0 ${box.width - 14}Z" fill="none" stroke="#00f" stroke-width="0.1"/>`, '</svg>');
    return out.join('\n') + '\n';
  }

  Object.assign(MB, { PAPERS, LEAD_IN, LEAD_OUT, PIECE, TAB, MONTHS, sayDate, holesOf, testHoles, pieces, layout, writePdf, writeSvg });
})(globalThis);
