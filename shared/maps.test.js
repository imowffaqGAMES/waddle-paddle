// Every map has to be fair and safe to race on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSES, MAPS } from './courses.js';
import { createWorld, step, TUNING } from './sim.js';
import { createTrack } from './track.js';

const seeded = (s) => () => { s = s * 16807 % 2147483647; return s / 2147483647; };

test('there are four maps, and the ice river is the first', () => {
  assert.deepEqual(MAPS, ['ice', 'jungle', 'desert', 'sea']);
  assert.equal(createWorld().map, 'ice');
});

for (const map of MAPS) {
  test(`${map}: one lap of a good length, and everything leads to the finish`, () => {
    const { points, lapPoints, lap, ends, links, wall, nearest, crossing } = createTrack(1, map);
    assert.ok(lap > 40000 && lap < 48000, String(lap));
    assert.ok(ends.length >= 2);
    assert.equal(!!crossing, !!COURSES[map].bridge);
    points.forEach((p, i) => {
      assert.ok(p.w >= 380);
      assert.ok(wall(p.x, p.y, p.deck) < -150);
      assert.ok(nearest(p.x, p.y, p.deck) >= 0);
      let at = i, steps = 0;
      while (at !== 0 && steps < 2000) { at = points[at].next; steps++; }
      assert.equal(at, 0);
      for (const j of links[i]) assert.ok(Math.hypot(p.x - points[j].x, p.y - points[j].y) < 60);
      // Water never leaks into another part of the river.
      if (i < lapPoints && !p.deck) for (let j = i + 60; j < Math.min(lapPoints, i + lapPoints - 60); j++) {
        const q = points[j];
        if (!q.deck) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > p.w + q.w + 100, `${p.place} ${q.place}`);
      }
    });
    assert.ok(points.some(p => p.kind === 'slush') && points.some(p => p.kind === 'rapids'));
  });

  test(`${map}: fans, guides, fish and the island are where they belong`, () => {
    const { fans, guides, fishSpots, island, islets, wall, points } = createTrack(1, map);
    assert.ok(fans.length >= 24);
    for (const fan of fans) assert.ok(wall(fan.x, fan.y) > 85 && wall(fan.drop.x, fan.drop.y) < -60);
    assert.ok(guides.length >= 2);
    for (const g of guides) assert.ok(wall(g.x, g.y) < -100);
    assert.equal(fishSpots.length, 5);
    assert.ok(wall(island.x, island.y) > 100);
    assert.ok(points.some(p => Math.hypot(p.x - island.x, p.y - island.y) < 900)); // it can reach the floats
    for (const i of islets) {
      assert.ok(wall(i.x, i.y) > 50);
      assert.ok(points.every(p => Math.hypot(p.x - i.x, p.y - i.y) > i.r + TUNING.floatRadius * 2.5));
    }
  });

  test(`${map}: computer players finish in time and stay in the water`, () => {
    const w = createWorld({ people: 0, npcs: 3, map, random: seeded(4321) });
    while (!w.over) {
      step(w);
      for (const f of w.floats) assert.ok(w.track.wall(f.x, f.y, f.deck) < -80);
    }
    assert.ok(w.time < TUNING.timeLimit - 20, String(w.time));
    assert.ok(w.floats.every(f => f.finishedAt));
  });
}
