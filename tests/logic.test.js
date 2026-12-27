const test = require('node:test');
const assert = require('node:assert');
const L = require('../logic.js');

test('parseRange accepts whole seconds only, in order', () => {
  assert.deepStrictEqual(L.parseRange('3', '10'), { min: 3, max: 10 });
  for (const [a, b] of [[0, 5], [10, 3], [1.5, 4], ['', 4], [1, 3601], ['x', 2]]) {
    assert.strictEqual(L.parseRange(a, b), null, `${a}-${b}`);
  }
});

test('pickTarget covers both ends of the range', () => {
  assert.strictEqual(L.pickTarget({ min: 3, max: 10 }, () => 0), 3);
  assert.strictEqual(L.pickTarget({ min: 3, max: 10 }, () => 0.999999), 10);
});

test('score gives signed seconds and unsigned percentage', () => {
  assert.deepStrictEqual(L.score(8, 10), { diff: -2, pct: 20 });
  assert.deepStrictEqual(L.score(12, 10), { diff: 2, pct: 20 });
});

test('fixed rounds: lowest average percentage wins', () => {
  const m = L.newMatch(['A', 'B'], 'rounds', 2);
  L.recordRound(m, [10, 20]);
  assert.strictEqual(L.isOver(m), false);
  L.recordRound(m, [50, 0]);
  assert.strictEqual(L.isOver(m), true);
  assert.deepStrictEqual(L.champions(m).map((p) => p.name), ['B']);
});

test('first to N: tied rounds give each player a point', () => {
  const m = L.newMatch(['A', 'B', 'C'], 'firstTo', 2);
  assert.deepStrictEqual(L.recordRound(m, [5, 5, 9]), [0, 1]);
  assert.strictEqual(L.isOver(m), false);
  L.recordRound(m, [1, 2, 3]);
  assert.strictEqual(L.isOver(m), true);
  assert.deepStrictEqual(L.champions(m).map((p) => p.name), ['A']);
});

test('endless never ends by itself', () => {
  const m = L.newMatch(['A', 'B'], 'endless', 0);
  L.recordRound(m, [1, 2]);
  assert.strictEqual(L.isOver(m), false);
});

test('stats reports averages and best round', () => {
  assert.strictEqual(L.stats([]), null);
  const s = L.stats([{ diff: -2, pct: 20 }, { diff: 1, pct: 10 }]);
  assert.strictEqual(s.avgPct, 15);
  assert.strictEqual(s.avgDiff, -0.5);
  assert.strictEqual(s.best.pct, 10);
});
