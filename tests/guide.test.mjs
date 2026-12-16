// This runs in CI without a DOM or an internet connection.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const window = {};
const read = (path) => fs.readFileSync(new URL('../site/' + path, import.meta.url), 'utf8');
const data = JSON.parse(read('contests.json'));
let now = Date.parse(data.generatedAt);
let ok = true;
class Clock extends Date {
  static now() {
    return now;
  }
}
vm.runInNewContext(read('guide.js'), {
  window,
  Date: Clock,
  fetch: async () => ({ ok, json: async () => data }),
});
const guide = window.RizhiGuide;
const paths = guide.items;
assert.ok(paths.length >= 10);
assert.equal(new Set(paths.map((x) => x.id)).size, paths.length);
for (const path of paths) {
  for (const field of ['first', 'scope', 'sample', 'check', 'ask', 'title', 'summary'])
    assert.match(path[field], /[\u3400-\u9fff]/);
  assert.equal(new URL(path.sources[0].url).protocol, 'https:');
}
await guide.load();
assert.equal(guide.items.length, paths.length + data.items.length);
for (const contest of guide.items.slice(paths.length)) {
  assert.equal(new URL(contest.sources[0].url).protocol, 'https:');
  assert.match(contest.eventDate, /^\d{4}-\d\d-\d\d$/);
}
const sample = {
  status: 'ongoing',
  deadline: '2027-01-01T08:00:00+08:00',
  checkedAt: '2026-12-31T00:00:00Z',
};
now = Date.parse('2026-12-31T23:59:59Z');
assert.equal(guide.state(sample), 'current');
assert.equal(guide.state({ ...sample, deadline: null }), 'verify');
assert.equal(guide.state({ ...sample, status: 'verify' }), 'verify');
assert.equal(guide.state({ ...sample, checkedAt: '2026-12-20T00:00:00Z' }), 'verify');
assert.equal(guide.state({ ...sample, privateOnly: true }), 'verify');
now += 1000;
assert.equal(guide.state(sample), 'ended');
now -= 1000;
ok = false;
const snapshot = guide.items;
await guide.load();
assert.equal(guide.items, snapshot);
assert.equal(guide.state(sample), 'verify');
ok = true;
await guide.load();
assert.equal(guide.state(sample), 'current');
console.log('PASS guide content, deadline boundary, stale snapshots and recovery');
