// Simulate Beijing midnight without depending on the developer computer's clock.
import { Window } from '../work/domqa/node_modules/happy-dom/lib/index.js';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const w = new Window({ url: 'https://rizhi.test/' }),
  d = w.document;
const read = (file) => fs.readFileSync(new URL('../site/' + file, import.meta.url), 'utf8');
d.write(
  read('index.html')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<link[^>]+>/gi, ''),
);
let sync,
  now = Date.parse('2026-12-15T15:59:59Z');
const Clock = w.Date;
w.Date = class extends Clock {
  static now() {
    return now;
  }
};
w.setInterval = (f) => {
  sync = f;
};
w.RizhiLandscape = { paint() {}, name: (id) => String(id) };
w.HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
w.HTMLDialogElement.prototype.close = function () {
  this.open = false;
};
for (const file of ['reading.js', 'shelf.js', 'editions.js', 'books.js', 'day.js']) w.eval(read(file));
const state = () => w.RizhiDay.backup(),
  click = (s) => d.querySelector(s).click();
assert.equal(d.getElementById('day-no').textContent, '15');
const first = state().wall.id;
click('#wall-history');
click('.day-actions button:nth-child(2)');
click('#day-close');
const line = state().quote.id;
now += 2000;
sync();
assert.equal(state().wall.id, first);
assert.notEqual(state().quote.id, line);
assert.equal(state().quote.history.length, 2);
assert.equal(d.getElementById('day-no').textContent, '16');
sync();
assert.equal(state().wall.history.length, 2, 'avoid duplicate records');
click('#wall-history');
click('.day-actions button:nth-child(3)');
assert.notEqual(state().wall.id, first);
assert.equal(state().wall.pinned, false);
const source = d.querySelector('#quote-source');
source.value = '唐诗';
source.dispatchEvent(new w.Event('change'));
click('#quote-history');
click('.day-actions button:nth-child(2)');
click('#day-close');
const pinnedQuote = state().quote.id,
  yesterday = state().wall.id;
now += 86400000;
sync();
assert.notEqual(state().wall.id, yesterday);
assert.equal(state().quote.id, pinnedQuote);
click('#quote-next');
assert.equal(state().quote.pinned, false);
assert.ok(w.RizhiReading.quotes.唐诗.some(([t]) => t === state().quote.id));
for (let i = 0; i < 307; i++) click('#quote-next');
assert.equal(state().quote.history.length, 300);
w.RizhiDay.restore({
  quote: { likes: ['not a real quote'], history: [{ id: 'invalid', at: now }] },
  wall: { likes: [-1] },
});
assert.equal(state().quote.likes.length, 0);
assert.equal(state().wall.likes.length, 0);
console.log('PASS Beijing midnight, independent pins, auto-rotation, source, history cap, invalid backup.');
w.close();
