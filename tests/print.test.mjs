import test from 'node:test';
import assert from 'node:assert/strict';
import { MB, strips } from './helpers.mjs';

const MM = 72 / 25.4;
const near = (a, b, e = 0.002) => Math.abs(a - b) < e;
const text = (bytes) => Buffer.from(bytes).toString('latin1');

for (const id of [30, 15]) {
  const strip = strips[id];

  test(`SVG ${id}: true size, one circle per hole, in the right rows`, () => {
    const svg = MB.writeSvg(strip, 'A <test> & more');
    const w = MB.LEAD_IN + strip.length + MB.LEAD_OUT;
    assert.match(svg, new RegExp(`width="${w}mm" height="${strip.box.width}mm" viewBox="0 0 ${w} ${strip.box.width}"`));
    assert.match(svg, /<title>A &lt;test&gt; &amp; more<\/title>/);
    const holes = [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
    assert.equal(holes.length, strip.notes.length);
    holes.forEach(([x, y, r], i) => {
      const n = strip.notes[i];
      assert.ok(near(x, 30 + n.mm) && near(y, strip.box.width - 6 - n.tooth * 2) && r === 0.9);
    });
  });

  for (const paper of ['a4', 'letter']) {
    test(`PDF ${id} on ${paper}: page size, scale and every hole`, () => {
      const pdf = text(MB.writePdf(strip, paper, 'Title (with brackets)'));
      const plan = MB.layout(strip, paper);
      const box = /MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdf);
      assert.ok(near(box[1] / MM, paper === 'a4' ? 297 : 279.4, 0.01) && near(box[2] / MM, paper === 'a4' ? 210 : 215.9, 0.01));
      assert.equal(pdf.match(/\/Type \/Page /g).length, plan.pages.length);
      // the cross-reference table points at the objects
      const start = Number(/startxref\n(\d+)/.exec(pdf)[1]);
      assert.equal(pdf.slice(start, start + 4), 'xref');
      [...pdf.slice(start).matchAll(/^(\d{10}) 00000 n/gm)].forEach((m, i) => assert.ok(pdf.slice(+m[1]).startsWith(`${i + 1} 0 obj`)));
      for (const m of pdf.matchAll(/<< \/Length (\d+) >>\nstream\n/g)) assert.equal(pdf.substr(m.index + m[0].length + +m[1], 10), '\nendstream');

      // pieces join up, stay on the page and stay inside the printable area
      const list = plan.pages.flat().filter((p) => !p.test);
      assert.equal(list[0].from, 0);
      list.forEach((p, i) => { if (i) assert.equal(p.from, list[i - 1].to); });
      assert.equal(list.at(-1).to, strip.length + 50);
      for (const p of plan.pages.flat()) {
        assert.ok(p.to - p.from + p.tab <= 248);
        assert.ok(p.x >= 8 && p.x + p.to - p.from + p.tab <= plan.w - 8);
        assert.ok(p.y + strip.box.width <= plan.h - 5);
      }

      // drawn holes: starts of the 0.9 mm circles, turned back into strip positions
      const streams = [...pdf.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map((m) => m[1]);
      const found = new Set();
      streams.forEach((s, i) => {
        for (const m of s.matchAll(/0\.85 g 0\.15 w\n([\d.]+) ([\d.]+) m/g)) {
          const x = +m[1] - 0.9; const y = plan.h - m[2];
          const p = plan.pages[i].find((q) => y > q.y && y < q.y + strip.box.width);
          if (p.test) continue;
          found.add(`${(x - p.x + p.from - 30).toFixed(1)} ${Math.round((p.y + strip.box.width - y - 6) / 2)}`);
        }
      });
      const want = new Set(strip.notes.map((n) => `${n.mm.toFixed(1)} ${n.tooth}`));
      assert.deepEqual([...found].sort(), [...want].sort());
    });
  }
}

test('the test strip uses every tooth once and leaves room between holes', () => {
  for (const b of Object.values(MB.BOXES)) {
    const h = MB.testHoles(b);
    assert.equal(h.length, b.id);
    assert.ok(h.at(-1).x < 240);
  }
});
