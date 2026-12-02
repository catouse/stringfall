'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const scripts = ['field.js', 'challenge.js'].map(name =>
  readFileSync(join(__dirname, '..', name), 'utf8'));
const Run = runInNewContext([...scripts, 'StringfallRun'].join('\n'));

function aimFor(run, grade) {
  for (let frame = 0; frame < 1200; frame++) {
    const offset = Math.abs(run.x - run.targetX);
    if (grade === 'perfect' && offset < run.coreWidth / 2) return;
    if (grade === 'hit' && offset > run.coreWidth / 2 && offset < run.targetWidth / 2) return;
    if (grade === 'miss' && offset > run.targetWidth / 2) return;
    run.update(1 / 120);
  }
  assert.fail('Target must be reachable within a full sweep');
}

test('aiming is safe to observe, and one strike accepts one input', () => {
  const run = new Run();
  assert.equal(run.strike(), null);
  run.update(20);
  assert.equal(run.phase, 'ready');
  run.start();
  run.update(20);
  assert.equal(run.cutCount, 0);
  assert.equal(run.lives, 3);
  aimFor(run, 'hit');
  const outcome = run.strike();
  assert.equal(outcome.grade, 'hit');
  assert.equal(outcome.cuts, 9);
  assert.equal(run.score, outcome.points);
  assert.equal(run.strike(), null);
  assert.equal(run.totalStrikes, 1);
  run.update(0.1);
  assert.equal(run.cutCount, 0);
  const events = run.update(1);
  assert.equal(run.cutCount, outcome.cuts);
  assert.equal(events.filter(e => e.type === 'cut').length, outcome.cuts);
  assert.equal(events.at(-1).type, 'bounce');
  assert.equal(run.phase, 'aim');
});

test('every third consecutive white-core strike resonates, an outer hit resets the chain', () => {
  const run = new Run();
  run.start();
  const expected = ['perfect', 'perfect', 'resonance', 'perfect', 'perfect', 'hit', 'perfect'];
  for (const grade of expected) {
    aimFor(run, grade === 'resonance' ? 'perfect' : grade);
    const tier = run.tier;
    const result = run.strike();
    assert.equal(result.grade, grade);
    if (grade === 'resonance') assert.equal(result.cuts, 15 + 4 * tier + 12);
    run.update(1);
  }
  assert.equal(run.perfects, 6);
  assert.equal(run.streak, 7);
});

test('three misses cost three lives, preserve the missed target, and end the run', () => {
  const run = new Run();
  run.start();
  aimFor(run, 'hit');
  run.strike();
  run.update(1);
  const target = run.targetX;
  for (let lives = 2; lives >= 0; lives--) {
    aimFor(run, 'miss');
    const miss = run.strike();
    assert.equal(miss.grade, 'miss');
    assert.equal(miss.cuts, 0);
    assert.equal(miss.points, 0);
    assert.equal(run.lives, lives);
    assert.equal(run.streak, 0);
    run.update(1);
    assert.equal(run.targetX, target);
  }
  assert.equal(run.phase, 'lost');
  assert.equal(run.strike(), null);
  run.start();
  assert.equal(run.phase, 'lost');
});

test('all 327 cut events are ordered and the last strike scores only remaining strings', () => {
  const run = new Run();
  run.start();
  const rows = [];
  const upgrades = [];
  let finishes = 0;
  let score = 0;
  for (let shot = 0; shot < 100 && run.phase === 'aim'; shot++) {
    aimFor(run, 'perfect');
    const result = run.strike();
    assert.ok(result.cuts <= 327 - rows.length);
    score += result.cuts * 15;
    for (const event of run.update(1)) {
      if (event.type === 'cut') rows.push(event.row);
      if (event.type === 'upgrade') upgrades.push(event.tier);
      if (event.type === 'finish') finishes++;
    }
  }
  assert.deepEqual(rows, Array.from({ length: 327 }, (_, i) => i));
  assert.deepEqual(upgrades, [1, 2, 3]);
  assert.equal(finishes, 1);
  assert.equal(run.phase, 'won');
  assert.equal(run.score, score);
  assert.equal(run.update(1).length, 0);
  assert.equal(run.strike(), null);
});

test('the same timed inputs produce the same outcome at different refresh rates', () => {
  function replay(hz) {
    const run = new Run();
    run.start();
    const log = [];
    for (const duration of [0.8, 1.4, 2.3, 1.88, 2.18]) {
      const frames = Math.ceil(duration * hz);
      for (let i = 0; i < frames; i++) {
        for (const event of run.update(duration / frames)) log.push(event.type);
      }
      const result = run.strike();
      log.push(result?.grade);
    }
    return [run.phase, run.score, run.lives, run.cutCount, ...log];
  }
  assert.deepEqual(replay(30), replay(60));
  assert.deepEqual(replay(60), replay(144));
});
