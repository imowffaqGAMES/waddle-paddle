import test from 'node:test';
import assert from 'node:assert/strict';
import { actionFor, aimAt, createWorld, hurry, findThrow, paddle, press, step, throwFish, tryThrow, TUNING } from './sim.js';
import { createPond, createTrack, startPlaces } from './track.js';
import { WILD } from './wild.js';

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
  run(w, 2);
  const before = gap(); run(w, 0.5);
  assert.ok(gap() < before);
});

test('an angry bear makes both ducks dizzy for 3 seconds, then leaves', () => {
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
  for (const f of w.floats) f.ducks.left.safeUntil = f.ducks.right.safeUntil = 0;
  Object.assign(w.floats[0], { x: 0, y: 0, angle: 0 });
  Object.assign(w.floats[1], { x: gap, y: 0, angle: 0 });
  return w;
}

test('the button becomes whack only near an enemy duck', () => {
  assert.equal(actionFor(duel(600), 0, 'right'), 'paddle');
  assert.equal(actionFor(duel(200), 0, 'right'), 'whack');
});

test('a whacked duck is dizzy for 5 seconds and safe for 4 more', () => {
  const w = duel(200);
  press(w, 0, 'right');
  run(w, 0.3);
  assert.equal(count(w, 'hit'), 1);
  const p = w.floats[1].ducks.left;
  const hitAt = p.dizzyUntil - 5;
  assert.equal(actionFor(w, 1, 'left'), 'dizzy');
  assert.equal(press(w, 1, 'left'), false);
  assert.notEqual(actionFor(w, 1, 'right'), 'dizzy');
  assert.ok(Math.abs(p.safeUntil - hitAt - 9) < 1e-9);
  run(w, 5);
  assert.notEqual(actionFor(w, 1, 'left'), 'dizzy');
  // Still safe: with the other duck safe too, nobody can be whacked.
  Object.assign(w.floats[1], { x: w.floats[0].x + 200, y: w.floats[0].y, angle: 0 });
  w.floats[0].angle = 0;
  w.floats[1].ducks.right.safeUntil = p.safeUntil;
  assert.equal(actionFor(w, 0, 'right'), 'paddle');
});

test('a dizzy float drifts by itself while the teammate can still paddle', () => {
  const w = duel(900);
  w.floats[1].ducks.left.dizzyUntil = 5;
  const { x, y } = w.floats[1];
  run(w, 3);
  assert.ok(Math.hypot(w.floats[1].x - x, w.floats[1].y - y) > 40);
  assert.equal(press(w, 1, 'right'), true);
});

test('a miss blocks that duck for 1 second, not the teammate', () => {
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

// Puts a float on a river point, as if it had paddled there during this lap.
function place(w, i, at) {
  const { x, y, angle, along } = w.track.points[at];
  Object.assign(w.floats[i], { x, y, angle, at, progress: along, vx: 0, vy: 0, spin: 0 });
}

test('the river is one lap with room for two floats everywhere', () => {
  const { points, lapPoints, lap, finish, ends, links } = createTrack(1);
  assert.equal(finish, lap);
  assert.ok(lap > 30000 && lap < 50000, String(lap));
  assert.equal(ends.length, 3);
  assert.ok(points.every(p => p.w * 2 > TUNING.floatRadius * 4 + 40));
  // Following "next" from anywhere, also from a dead end, leads to the finish.
  for (let i = 0; i < points.length; i++) {
    let at = i, steps = 0;
    while (at !== 0 && steps < 2000) { at = points[at].next; steps++; }
    assert.equal(at, 0);
    assert.ok(links[i].length >= 1);
  }
  assert.ok(points.slice(0, lapPoints).every((p, i) => !i || p.along > points[i - 1].along));
});

test('the ice between two neighbouring parts of the river is never open', () => {
  // Water that belongs to one point is only joined to water of nearby points.
  const { points, links, wall, nearest } = createTrack(1);
  points.forEach((p, i) => {
    assert.ok(wall(p.x, p.y, p.deck) < -150);
    for (const j of links[i]) assert.ok(Math.hypot(p.x - points[j].x, p.y - points[j].y) < 60);
    assert.ok(nearest(p.x, p.y, p.deck) >= 0);
  });
});

test('one lap wins the race, but going backwards over the line does not', () => {
  const w = createWorld({ bears: 0, npcs: 1, random: seeded(9) }), f = w.floats[0], { points, lapPoints } = w.track;
  assert.ok(f.progress < 0);
  place(w, 0, 3); f.progress = 100;
  for (let i = 0; i < 12; i++) { const q = points[(3 - i + lapPoints) % lapPoints]; f.x = q.x; f.y = q.y; step(w); }
  assert.equal(w.over, false);
  assert.ok(f.progress < 0, String(f.progress));
  place(w, 0, lapPoints - 2);
  step(w); assert.equal(w.over, false);
  Object.assign(f, { vx: Math.sin(f.angle) * 300, vy: -Math.cos(f.angle) * 300 });
  run(w, 1);
  assert.ok(f.finishedAt > 0); assert.deepEqual(w.places, [0]);
  assert.equal(actionFor(w, 0, 'left'), 'none');
});

test('dead ends and the ring do not bring a float further', () => {
  const w = createWorld({ bears: 0, random: seeded(9) }), { points, ends } = w.track;
  for (const end of ends) {
    place(w, 0, end); step(w);
    let at = end; while (points[at].arm) at = points[at].next;
    assert.ok(Math.abs(w.floats[0].progress - points[at].along) < 60);
  }
});

test('fast water carries a float forward', () => {
  const w = createWorld({ bears: 0, random: seeded(9) });
  place(w, 0, w.track.points.findIndex(p => p.kind === 'rapids'));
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
  const n = w.track.lapPoints;
  [n - 40, 1, n - 90, n - 10].forEach((at, i) => place(w, i, at));
  w.floats[1].progress += w.track.lap;
  step(w);
  assert.equal(w.over, false); // the others may go on
  assert.deepEqual(w.places, [1]);
  assert.equal(actionFor(w, 1, 'left'), 'none');
  assert.equal(actionFor(w, 0, 'left'), 'paddle');
  for (const i of [3, 0]) { place(w, i, 1); w.floats[i].progress += w.track.lap; run(w, 0.5); }
  assert.equal(w.over, true); // the 4th doesn't have to finish
  assert.deepEqual(w.places, [1, 3, 0, 2]);
  assert.equal(w.floats[2].finishedAt, 0);
  assert.ok(w.floats[1].finishedAt < w.floats[3].finishedAt && w.floats[3].finishedAt < w.floats[0].finishedAt);
});

test('with two floats both may finish, and the computer hurries when the people are done', () => {
  const w = createWorld({ bears: 0, people: 1, npcs: 1, random: seeded(12) });
  assert.equal(hurry(w), 1);
  place(w, 0, 1); w.floats[0].progress += w.track.lap; step(w);
  assert.equal(w.over, false);
  assert.equal(hurry(w), 8);
  while (!w.over) step(w);
  assert.equal(w.places[0], 0);
  assert.equal(hurry(w), 1);
});

test('the race stops when the time is up', () => {
  const w = createWorld({ bears: 0, people: 2, random: seeded(12) });
  place(w, 1, 200);
  w.time = TUNING.timeLimit - 1;
  run(w, 0.5); assert.equal(w.over, false);
  run(w, 1); assert.equal(w.over, true);
  assert.deepEqual(w.places, [1, 0]);
  assert.equal(w.winner, -1);
});

test('the river goes below the bridge first and over it after the loop', () => {
  const { points, lapPoints, crossing, wall } = createTrack(1);
  const at = deck => points.slice(0, lapPoints).filter(p => p.deck === deck).sort((a, b) => Math.hypot(a.x - crossing.x, a.y - crossing.y) - Math.hypot(b.x - crossing.x, b.y - crossing.y))[0];
  assert.ok(at(-1).along + 4000 < at(1).along);
  // Two floats at the same place, one on the bridge: they don't touch.
  const w = createWorld({ bears: 0, people: 2, random: seeded(4) });
  place(w, 0, points.indexOf(at(-1))); place(w, 1, points.indexOf(at(1)));
  w.floats[0].deck = -1; w.floats[1].deck = 1;
  run(w, 0.5);
  assert.equal(count(w, 'clash'), 0);
  assert.equal(actionFor(w, 0, 'left'), 'paddle');
  // Nobody falls off the bridge: the ice is on both sides.
  const p = at(1);
  assert.ok(wall(p.x + Math.cos(p.angle) * (p.w + 40), p.y + Math.sin(p.angle) * (p.w + 40), 1) > 0);
});

test('a float in a dead end or going back is lost until it is on its way again', () => {
  const w = createWorld({ bears: 0, random: seeded(9) }), f = w.floats[0], { points, ends } = w.track;
  step(w); assert.equal(f.lost, false);
  place(w, 0, ends[0]); step(w);
  assert.equal(f.lost, true);
  let at = ends[0]; while (points[at].arm) at = points[at].next;
  place(w, 0, at + 12); step(w);
  assert.equal(f.lost, false);
  place(w, 0, at + 40); step(w);
  place(w, 0, at + 25); step(w);
  assert.equal(f.lost, true);
});

test('guides float in the river close to the bank', () => {
  const { guides, wall } = createTrack(1);
  assert.ok(guides.length >= 7, String(guides.length));
  for (const g of guides) assert.ok(wall(g.x, g.y) < -100 && wall(g.x, g.y) > -260);
});

test('nobody can be whacked in the first 3 seconds', () => {
  const w = createWorld({ bears: 0, people: 4, random: seeded(3) });
  for (let i = 0; i < 4; i++) assert.equal(actionFor(w, i, 'left'), 'paddle');
  run(w, 3.1);
  assert.equal(actionFor(w, 1, 'left'), 'whack');
});

// ---------- bears, fish and platypuses ----------
test('a bumped bear is dizzy for 2 seconds, then comes after the float', () => {
  const w = oneBear(TOUCH + 40);
  paddle(w, 0, 'left'); paddle(w, 0, 'right');
  let bumpedAt = 0, angryAt = 0;
  run(w, 4, () => {
    if (!bumpedAt && count(w, 'wake')) bumpedAt = w.time;
    if (!angryAt && count(w, 'angry')) angryAt = w.time;
  });
  assert.ok(Math.abs(angryAt - bumpedAt - 2) < 0.05, String(angryAt - bumpedAt));
});

// Aims at a place and lets go.
const toss = (w, i, place) => { const { angle, power } = aimAt(w.floats[i], place); return throwFish(w, i, angle, power); };

test('a float catches one fish at a time by touching it', () => {
  const w = duel(900), f = w.floats[0];
  w.fish.push({ id: 1, x: f.x + 100, y: f.y, heading: 0, until: 99 }, { id: 2, x: f.x - 100, y: f.y, heading: 0, until: 99 });
  assert.equal(findThrow(w, 0), null);
  step(w);
  assert.equal(f.fish, true);
  assert.equal(count(w, 'catch'), 1);
  assert.equal(w.fish.length, 1);
});

test('a fish thrown at another float makes both its ducks dizzy for 3 seconds', () => {
  const w = duel(400);
  w.floats[0].fish = true;
  assert.equal(toss(w, 0, w.floats[1]), true);
  assert.equal(toss(w, 0, w.floats[1]), false); // it is gone
  let slapAt = 0, over = 0;
  run(w, 5, () => {
    if (!slapAt && count(w, 'slap')) slapAt = w.time;
    if (slapAt && !over && actionFor(w, 1, 'left') !== 'dizzy' && actionFor(w, 1, 'right') !== 'dizzy') over = w.time;
  });
  assert.ok(Math.abs(over - slapAt - 3) < 0.05, `${slapAt} ${over}`);
  assert.notEqual(actionFor(w, 0, 'left'), 'dizzy');
});

test('a bear that gets a fish stops being angry and swims away', () => {
  const w = oneBear(400), f = w.floats[0], bear = w.bears[0];
  Object.assign(bear, { chasing: 0, wake: 0, angry: 15 });
  f.fish = true;
  assert.equal(findThrow(w, 0).kind, 'bear');
  toss(w, 0, bear);
  run(w, 1);
  assert.equal(count(w, 'yum'), 1);
  assert.ok(bear.fed > 0);
  const before = Math.hypot(bear.x - f.x, bear.y - f.y);
  run(w, 2);
  assert.ok(Math.hypot(bear.x - f.x, bear.y - f.y) > before + 200);
  assert.equal(findThrow(w, 0), null);
  run(w, 10);
  assert.equal(bear.fed, 0);
  assert.equal(bear.chasing, -1);
  assert.equal(count(w, 'mauled'), 0);
});

test('a harder pull throws further, and a fish that misses is gone', () => {
  const far = [0, 0.5, 1].map((power) => {
    const w = duel(1200), f = w.floats[0];
    f.fish = true;
    assert.equal(throwFish(w, 0, -Math.PI / 2, power), true);
    run(w, 2);
    assert.equal(count(w, 'plop'), 1);
    assert.equal(w.fish.length, 0);
    return f.y - w.events.find(e => e.type === 'plop').y;
  });
  assert.ok(Math.abs(far[0] - WILD.throwNear) < 1 && Math.abs(far[2] - WILD.throwFar) < 1, String(far));
  assert.ok(far[1] > far[0] + 200 && far[2] > far[1] + 200);
});

test('a bad aim misses, and the dotted line tells the truth', () => {
  const w = duel(400);
  w.floats[0].fish = true;
  assert.equal(tryThrow(w, 0, 0, 0.6).hit.kind, 'float');
  assert.equal(tryThrow(w, 0, 0, 0).hit, null);     // too short
  assert.equal(tryThrow(w, 0, 1.2, 1).hit, null);   // wrong direction
  throwFish(w, 0, 1.2, 1); run(w, 2);
  assert.equal(count(w, 'slap'), 0);
});

test('nonsense from a phone does not throw anything', () => {
  const w = duel(400);
  w.floats[0].fish = true;
  for (const [angle, power] of [[undefined, 1], ['1', 1], [0, NaN], [Infinity, 1], [0, null]]) assert.equal(throwFish(w, 0, angle, power), false);
  assert.equal(w.floats[0].fish, true);
  throwFish(w, 0, 0, 50);
  assert.equal(w.throws[0].far, WILD.throwFar);
});

function swimmer(gap) {
  const w = createWorld({ track: pond, bears: 0, random: seeded(4) });
  w.swimmers.push({ x: 0, y: 120 - gap, at: 0, heading: 0, home: { x: 0, y: 120 - gap }, under: false, giftAt: 0 });
  return w;
}

test('swimming platypuses dive when a float is close and come back later', () => {
  const w = swimmer(400), s = w.swimmers[0], f = w.floats[0];
  run(w, 1); assert.equal(s.under, false);
  f.y = s.y + 150; f.x = s.x; run(w, 0.1);
  assert.equal(s.under, true);
  f.fish = true; assert.equal(findThrow(w, 0), null);
  f.y = s.y + 700; run(w, 0.1);
  assert.equal(s.under, false);
});

test('a platypus drops something for its fish, and the closest duck wears it', () => {
  const w = swimmer(400), f = w.floats[0];
  f.fish = true;
  toss(w, 0, w.swimmers[0]); run(w, 1);
  assert.equal(count(w, 'gift'), 1);
  const [item] = w.items;
  Object.assign(f, { x: item.x + 60, y: item.y, angle: 0, vx: 0, vy: 0 });
  step(w);
  assert.equal(w.items.length, 0);
  assert.equal(f.ducks.left[item.kind], true);
  assert.equal(f.ducks.right[item.kind], false);
  f.fish = true; // the same platypus has had enough for now
  Object.assign(f, { x: w.swimmers[0].x, y: w.swimmers[0].y + 400 }); run(w, 0.1);
  assert.equal(findThrow(w, 0), null);
});

test('fans stand on the snow in groups of three and drop things in the water', () => {
  const { fans, wall } = createTrack(1);
  assert.ok(fans.length >= 24 && fans.length % 3 === 0);
  for (const fan of fans) { assert.ok(wall(fan.x, fan.y) > 90); assert.ok(wall(fan.drop.x, fan.drop.y) < -60); }
  const w = createWorld({ bears: 0, random: seeded(2) }), f = w.floats[0], fan = fans[1];
  Object.assign(f, { x: fan.drop.x, y: fan.drop.y, fish: true }); w.swimmers = [];
  assert.equal(findThrow(w, 0).kind, 'fan');
  toss(w, 0, fan); run(w, 1);
  assert.equal(count(w, 'gift'), 1);
  assert.equal(count(w, 'wear'), 1);
});

test('fish only live at the fish spots, one at each', () => {
  const w = createWorld({ random: seeded(8) }), { fishSpots, wall } = w.track, seen = new Set();
  assert.equal(fishSpots.length, 5);
  run(w, 60, () => {
    assert.ok(w.fish.length <= 5);
    for (const x of w.fish) {
      seen.add(x.spot);
      assert.ok(wall(x.x, x.y) < 0);
      assert.ok(Math.hypot(x.x - fishSpots[x.spot].x, x.y - fishSpots[x.spot].y) <= fishSpots[x.spot].r + 1);
    }
  });
  assert.equal(seen.size, 5);
  // After a catch the spot is empty for a while.
  const f = w.floats[0], fish = w.fish.find(x => x.spot === 1);
  Object.assign(f, { x: fish.x, y: fish.y, vx: 0, vy: 0, fish: false }); step(w);
  assert.equal(f.fish, true);
  Object.assign(f, { x: fishSpots[4].x, y: fishSpots[4].y });
  run(w, 8); assert.ok(!w.fish.some(x => x.spot === 1));
  run(w, 7); assert.ok(w.fish.some(x => x.spot === 1));
});

test('no river is narrower than twice the old one', () => {
  assert.ok(Math.min(...createTrack(1).points.map(p => p.w)) >= 380);
});

test('slow water slows a float down', () => {
  const speed = (kind) => {
    const w = createWorld({ bears: 0, random: seeded(9) }), f = w.floats[0];
    place(w, 0, w.track.points.findIndex((p, i) => i > 40 && p.kind === kind) + 4);
    const from = f.progress;
    run(w, 3, () => { press(w, 0, 'left'); press(w, 0, 'right'); });
    return f.progress - from;
  };
  assert.ok(speed('slush') < speed('calm') * 0.65);
});

test('the platypus on the island throws fish at floats that come close', () => {
  const w = createWorld({ bears: 0, random: seeded(5) }), f = w.floats[0], { island, wall } = w.track;
  assert.ok(wall(island.x, island.y) > 150); // solid
  run(w, 5); assert.equal(count(w, 'throw'), 0); // too far away
  w.fish = [];
  const at = w.track.nearest(island.x, island.y + 640);
  run(w, 7, () => { place(w, 0, at); });
  assert.ok(count(w, 'throw') >= 1);
  assert.equal(count(w, 'slap'), 1); // safe for a while after a hit
  assert.ok(count(w, 'throw') <= 3);
});
