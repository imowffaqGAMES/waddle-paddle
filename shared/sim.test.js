import test from 'node:test';
import assert from 'node:assert/strict';
import { actionFor, createWorld, paddle, press, step, TUNING } from './sim.js';
import { createPond, createTrack, GAP, startPlaces } from './track.js';

const ARENA = 1400;
const pond = createPond(ARENA);

function run(world, seconds, everyStep = () => {}) {
  for (let i = 0; i < seconds * 60; i++) { everyStep(i); step(world); }
  return world.floats[0];
}

test('left paddle turns right, right paddle turns left', () => {
  const a = createWorld({ track: pond, bears: 0 }); paddle(a, 0, 'left');
  const b = createWorld({ track: pond, bears: 0 }); paddle(b, 0, 'right');
  assert.ok(run(a, 2).angle > 0.3);
  assert.ok(run(b, 2).angle < -0.3);
});

test('paddling together goes straight and further than two solo taps', () => {
  const both = createWorld({ track: pond, bears: 0 }); paddle(both, 0, 'left'); paddle(both, 0, 'right');
  const f = run(both, 1);
  assert.equal(f.angle, 0);
  assert.equal(f.x, 0);
  const solo = createWorld({ track: pond, bears: 0 }); paddle(solo, 0, 'left'); run(solo, 0.3); paddle(solo, 0, 'right');
  assert.ok(120 - f.y > 1.3 * (120 - run(solo, 0.7).y));
});

test('slightly out-of-time taps still count as together', () => {
  const w = createWorld({ track: pond, bears: 0 });
  paddle(w, 0, 'left'); run(w, 0.1); paddle(w, 0, 'right');
  assert.ok(w.events.some(e => e.type === 'together'));
  assert.ok(Math.abs(run(w, 1).angle) < 0.15);
});

test('tapping faster than the cooldown does nothing extra', () => {
  const w = createWorld({ track: pond, bears: 0 });
  assert.equal(paddle(w, 0, 'left'), true);
  assert.equal(paddle(w, 0, 'left'), false);
});

test('the float never leaves the arena', () => {
  const w = createWorld({ track: pond, bears: 0 });
  run(w, 60, i => {
    if (i % 7 === 0) paddle(w, 0, 'left');
    if (i % 11 === 0) paddle(w, 0, 'right');
    const f = w.floats[0];
    assert.ok(Math.hypot(f.x, f.y) <= ARENA - TUNING.floatRadius + 1e-6);
  });
  assert.ok(w.events.some(e => e.type === 'bump'));
});

// Same "random" numbers on every run.
function seeded(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

test('bears start far from the float and stay in the water', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const w = createWorld({ track: pond, random: seeded(seed) });
    assert.equal(w.bears.length, TUNING.bearCount);
    for (const b of w.bears) assert.ok(Math.hypot(b.x, b.y - 120) >= TUNING.bearStartGap);
    run(w, 20);
    for (const b of w.bears) assert.ok(Math.hypot(b.x, b.y) <= ARENA);
  }
});

// A world with one bear straight ahead of the float.
function oneBear(gap) {
  const w = createWorld({ track: pond, bears: 1, random: seeded(5) });
  Object.assign(w.bears[0], { x: 0, y: 120 - gap });
  return w;
}
const count = (w, type) => w.events.filter(e => e.type === type).length;
const TOUCH = TUNING.floatRadius + TUNING.bearRadius;

test('calm bears drift around and never follow a float that leaves them alone', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const w = createWorld({ track: pond, random: seeded(seed) });
    const start = w.bears.map(b => ({ ...b }));
    run(w, 60, () => assert.ok(w.bears.every(b => b.chasing === -1)));
    assert.equal(count(w, 'mauled'), 0);
    assert.ok(w.bears.some((b, i) => Math.hypot(b.x - start[i].x, b.y - start[i].y) > 60));
  }
});

test('a bear drifting into a resting float stays calm', () => {
  const w = oneBear(TOUCH + 5);
  Object.assign(w.bears[0], { heading: Math.PI / 2, vy: 80 });
  run(w, 3);
  assert.equal(w.bears[0].chasing, -1);
  assert.equal(count(w, 'mauled'), 0);
});

test('bumping a bear angers it, and it then follows', () => {
  const w = oneBear(TOUCH + 40);
  paddle(w, 0, 'left'); paddle(w, 0, 'right');
  run(w, 1);
  assert.equal(count(w, 'wake'), 1);
  assert.equal(count(w, 'mauled'), 0);
  const gap = () => Math.hypot(w.bears[0].x - w.floats[0].x, w.bears[0].y - w.floats[0].y);
  run(w, 1.5);
  const before = gap(); run(w, 0.5);
  assert.ok(gap() < before);
});

test('an angry bear makes both penguins dizzy for 3 seconds, then leaves', () => {
  const w = oneBear(TOUCH + 40);
  paddle(w, 0, 'left'); paddle(w, 0, 'right');
  let hitAt = 0, recovered = 0;
  run(w, 25, () => {
    const dizzy = ['left', 'right'].filter(side => actionFor(w, 0, side) === 'dizzy').length;
    assert.notEqual(dizzy, 1); // always both or none
    if (dizzy && !hitAt) {
      hitAt = w.time;
      assert.equal(w.bears[0].chasing, -1);
      assert.equal(paddle(w, 0, 'left'), false);
    }
    if (hitAt && !dizzy && !recovered) recovered = w.time;
  });
  assert.ok(Math.abs(recovered - hitAt - 3) < 0.05, String(recovered - hitAt));
  assert.equal(count(w, 'mauled'), 1);
  assert.equal(w.over, false);
  assert.equal(paddle(w, 0, 'left'), true);
});

test('after a bear hit, other angry bears cannot hit for 4 more seconds', () => {
  const w = oneBear(400), f = w.floats[0], bear = w.bears[0];
  const attack = () => Object.assign(bear, { x: f.x, y: f.y - TOUCH + 5, chasing: 0, wake: 0, angry: 15 });
  attack(); step(w);
  assert.equal(count(w, 'mauled'), 1);
  run(w, 6.8, attack);
  assert.equal(count(w, 'mauled'), 1);
  run(w, 0.4, attack);
  assert.equal(count(w, 'mauled'), 2);
});

// Bumps the bear, then keeps the float far away from it.
function bumped() {
  const w = oneBear(TOUCH + 40);
  paddle(w, 0, 'left'); paddle(w, 0, 'right');
  run(w, 0.5);
  assert.equal(w.bears[0].chasing, 0);
  return w;
}

test('an angry bear follows for 15 seconds, however far away, then calms down', () => {
  const w = bumped(), f = w.floats[0], bear = w.bears[0];
  let seconds = 0;
  run(w, 20, () => {
    // Always on the other side of the map.
    f.x = bear.x > 0 ? -1200 : 1200; f.y = 0; f.vx = f.vy = 0;
    if (bear.chasing >= 0 && bear.wake === 0) seconds += 1 / 60;
  });
  assert.ok(Math.abs(seconds - 15) < 0.1, String(seconds));
  assert.equal(bear.chasing, -1);
  assert.equal(count(w, 'mauled'), 0);
});

test('whacking an angry bear calms it down', () => {
  const w = bumped(), f = w.floats[0], bear = w.bears[0];
  assert.equal(actionFor(w, 0, 'left'), 'paddle'); // it hasn't started following yet
  Object.assign(f, { vx: 0, vy: 0, spin: 0 });
  Object.assign(bear, { x: f.x, y: f.y - 190, vx: 0, vy: 0, wake: 0 });
  assert.equal(actionFor(w, 0, 'left'), 'whack');
  press(w, 0, 'left');
  run(w, 2);
  assert.equal(count(w, 'calm'), 1);
  assert.equal(count(w, 'miss'), 0);
  assert.equal(bear.chasing, -1);
  assert.equal(count(w, 'mauled'), 0);
  assert.ok(Math.hypot(bear.x - f.x, bear.y - f.y) > 190);
});

test('calm bears cannot be whacked', () => {
  assert.equal(actionFor(oneBear(180), 0, 'left'), 'paddle');
});

// Two floats side by side, without bears and without the computer player acting.
function duel(gap) {
  const w = createWorld({ track: pond, bears: 0, npcs: 1, random: seeded(3) });
  w.floats[1].npc = null;
  for (const f of w.floats) f.penguins.left.safeUntil = f.penguins.right.safeUntil = 0;
  Object.assign(w.floats[0], { x: 0, y: 0, angle: 0 });
  Object.assign(w.floats[1], { x: gap, y: 0, angle: 0 });
  return w;
}

test('the button becomes whack only near an enemy penguin', () => {
  assert.equal(actionFor(duel(600), 0, 'right'), 'paddle');
  assert.equal(actionFor(duel(200), 0, 'right'), 'whack');
});

test('a whacked penguin is dizzy for 5 seconds and safe for 4 more', () => {
  const w = duel(200);
  press(w, 0, 'right');
  run(w, 0.3);
  assert.equal(count(w, 'hit'), 1);
  const p = w.floats[1].penguins.left;
  const hitAt = p.dizzyUntil - 5;
  assert.equal(actionFor(w, 1, 'left'), 'dizzy');
  assert.equal(press(w, 1, 'left'), false);
  assert.notEqual(actionFor(w, 1, 'right'), 'dizzy');
  assert.ok(Math.abs(p.safeUntil - hitAt - 9) < 1e-9);
  run(w, 5);
  assert.notEqual(actionFor(w, 1, 'left'), 'dizzy');
  // Still safe: with the other penguin safe too, nobody can be whacked.
  Object.assign(w.floats[1], { x: w.floats[0].x + 200, y: w.floats[0].y, angle: 0 });
  w.floats[0].angle = 0;
  w.floats[1].penguins.right.safeUntil = p.safeUntil;
  assert.equal(actionFor(w, 0, 'right'), 'paddle');
});

test('a dizzy float drifts by itself while the teammate can still paddle', () => {
  const w = duel(900);
  w.floats[1].penguins.left.dizzyUntil = 5;
  const { x, y } = w.floats[1];
  run(w, 3);
  assert.ok(Math.hypot(w.floats[1].x - x, w.floats[1].y - y) > 40);
  assert.equal(press(w, 1, 'right'), true);
});

test('a miss blocks that penguin for 1 second, not the teammate', () => {
  const w = duel(200);
  press(w, 0, 'right');
  w.floats[1].x = 900;
  run(w, 0.3);
  assert.equal(count(w, 'miss'), 1);
  assert.equal(actionFor(w, 0, 'right'), 'wait');
  assert.equal(paddle(w, 0, 'right'), false);
  assert.equal(actionFor(w, 0, 'left'), 'paddle');
  run(w, 1);
  assert.equal(actionFor(w, 0, 'right'), 'paddle');
});

test('every river has a finish, room to pass, and never crosses itself', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { points, islands, finish } = createTrack(seed * 7919);
    assert.ok(finish * GAP > 11000 && finish * GAP < 19000);
    assert.ok(points.every(p => p.w >= 250 && p.w <= 545));
    for (const island of islands) {
      const p = points[island.at];
      const side = (island.x - p.x) * Math.cos(p.angle) + (island.y - p.y) * Math.sin(p.angle);
      const widest = Math.max(p.w + side, p.w - side) - island.r;
      assert.ok(widest > TUNING.floatRadius * 2 + 20, 'room beside the island');
    }
    for (let i = 0; i < points.length; i += 3) for (let j = i + 36; j < points.length; j += 3) {
      const a = points[i], b = points[j];
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.w + b.w);
    }
  }
  assert.deepEqual(createTrack(42), createTrack(42));
  assert.notDeepEqual(createTrack(42).points, createTrack(43).points);
});

test('crossing the finish line first wins the race', () => {
  const w = createWorld({ bears: 0, npcs: 1, random: seeded(9) });
  const line = w.track.points[w.track.finish], f = w.floats[0];
  Object.assign(f, { x: line.x, y: line.y + 10, angle: line.angle, at: w.track.finish - 1, vx: 0, vy: -100 });
  step(w); assert.equal(w.over, false);
  run(w, 1);
  assert.equal(w.winner, 0);
  assert.equal(actionFor(w, 0, 'left'), 'none');
});

test('fast water carries a float forward', () => {
  const w = createWorld({ bears: 0, random: seeded(9) });
  const at = w.track.points.findIndex(p => p.kind === 'rapids'), p = w.track.points[at];
  Object.assign(w.floats[0], { x: p.x, y: p.y, at });
  step(w); const before = w.floats[0].progress; run(w, 2);
  assert.ok(w.floats[0].progress > before + 100);
});

test('up to four floats start side by side in the water', () => {
  for (let people = 1; people <= 4; people++) for (let npcs = 0; people + npcs <= 4; npcs++) {
    const w = createWorld({ people, npcs, random: seeded(people * 10 + npcs + 1) });
    assert.equal(w.floats.length, people + npcs);
    assert.equal(w.floats.filter(f => f.npc).length, npcs);
    const p = w.track.points[w.track.startAt];
    w.floats.forEach((f, i) => {
      assert.ok(Math.hypot(f.x - p.x, f.y - p.y) + TUNING.floatRadius < p.w);
      for (const g of w.floats.slice(i + 1)) assert.ok(Math.hypot(f.x - g.x, f.y - g.y) > TUNING.floatRadius * 2 + 10);
    });
  }
  assert.equal(startPlaces(createTrack(5), 1).length, 1);
});

test('the winner is first and the others are ranked by distance', () => {
  const w = createWorld({ bears: 0, people: 4, random: seeded(12) });
  const { points, finish } = w.track;
  [finish - 40, finish + 1, finish - 90, finish - 10].forEach((at, i) => Object.assign(w.floats[i], { x: points[at].x, y: points[at].y, at }));
  step(w);
  assert.deepEqual(w.places, [1, 3, 0, 2]);
});

test('nobody can be whacked in the first 3 seconds', () => {
  const w = createWorld({ bears: 0, people: 4, random: seeded(3) });
  for (let i = 0; i < 4; i++) assert.equal(actionFor(w, i, 'left'), 'paddle');
  run(w, 3.1);
  assert.equal(actionFor(w, 1, 'left'), 'whack');
});
