// The computer player. It presses the same two buttons a person would, so it
// follows exactly the same rules.
import { actionFor, aimAt, findThrow, press, throwFish, TUNING } from './sim.js';
import { apart, canSee, pointAhead } from './track.js';

export const NPC = {
  cruise: 215,           // stops paddling forward above this speed
  slowest: 130,          // waits a little when far ahead
  fastest: 300,          // hurries when far behind
  startWait: 0.7,
  tapGap: 0.17,          // shortest time between its decisions to paddle
  reactMin: 0.35,        // seconds before it reacts to a chance to whack
  reactMax: 0.95,
  bearReact: 0.1,        // much quicker when an angry bear is close
  throwMin: 0.5,         // seconds before it throws the fish it carries
  throwMax: 2,
  retreatTime: 2.5,      // leaves the other float alone after landing a whack
  lookAhead: 7,          // river points it looks ahead when steering
};

// Every computer player is a little different: it likes its own side of the
// river (lane) and its own speed (pace), so they don't all do the same.
export function createNpc(random = Math.random) {
  return {
    lane: random() * 1.2 - 0.6, pace: random() * 36 - 18,
    fork: random() < 0.5, // which way round it takes where the river splits
    throwAt: 0, nextTap: NPC.startWait, retreatUntil: 0, whackAt: { left: 0, right: 0 },
  };
}

export function thinkNpc(world, index) {
  const me = world.floats[index], brain = me.npc;
  if (world.over) return;

  for (const side of ['left', 'right']) {
    if (actionFor(world, index, side) !== 'whack') { brain.whackAt[side] = 0; continue; }
    if (!brain.whackAt[side]) {
      const danger = world.bears.some(b => b.chasing >= 0 && Math.hypot(b.x - me.x, b.y - me.y) < 280);
      brain.whackAt[side] = world.time
        + (danger ? NPC.bearReact + world.random() * 0.25 : NPC.reactMin + world.random() * (NPC.reactMax - NPC.reactMin));
    } else if (world.time >= brain.whackAt[side]) {
      press(world, index, side);
      brain.whackAt[side] = 0;
    }
  }

  const prey = findThrow(world, index);
  if (!prey) brain.throwAt = 0;
  else if (!brain.throwAt) brain.throwAt = world.time + NPC.throwMin + world.random() * (NPC.throwMax - NPC.throwMin);
  else if (world.time >= brain.throwAt) {
    // Aims where the target is going to be, but not perfectly.
    const moving = prey.kind === 'float' ? world.floats[prey.index] : prey.kind === 'bear' ? world.bears[prey.index] : {};
    const { angle, power } = aimAt(me, prey, moving);
    throwFish(world, index, angle + (world.random() - 0.5) * 0.3, power);
    brain.throwAt = 0;
  }

  if (world.time < brain.nextTap) return;
  brain.nextTap = world.time + NPC.tapGap;
  steer(world, index, me, brain);
}

function steer(world, index, me, brain) {
  const others = world.floats.filter((f, i) => i !== index && !f.finishedAt);
  const near = f => Math.hypot(f.x - me.x, f.y - me.y);
  const rival = others.toSorted((a, b) => near(a) - near(b))[0];
  // Keeps an eye on the best person, or on the best float when nobody plays.
  const people = others.filter(f => !f.npc);
  const behind = others.length ? Math.max(...(people.length ? people : others).map(f => f.progress)) - me.progress : 0;

  const { track } = world, ahead = steps => pointAhead(track, me.at, steps, brain.fork);
  let steps = NPC.lookAhead, target = ahead(steps);
  // Never steers straight at a bank: with land in between, it looks less far.
  while (steps > 0 && !canSee(track, me, target)) target = ahead(steps -= 1);
  // In a tight corner the river comes back close to the float. Then it looks
  // further, or it would keep turning around one place.
  while (steps >= NPC.lookAhead && steps < 13 && near(target) < 290 && canSee(track, me, ahead(steps + 1))) target = ahead(steps += 1);
  const spot = share => {
    // In the lake it doesn't wander off to the far side.
    const side = share * (Math.min(target.w, 450) - TUNING.floatRadius - 20);
    return { x: target.x + Math.cos(target.angle) * side, y: target.y + Math.sin(target.angle) * side };
  };
  const obstacles = world.bears.filter(b => near(b) < 700 && !apart(b, me)).map(b => ({ x: b.x, y: b.y, r: TUNING.bearRadius + 25 }));

  // Try a few ways through and take the one with the most room.
  const wantsFight = rival && near(rival) < 450 && world.time > brain.retreatUntil
    && Object.values(rival.ducks).some(p => p.safeUntil <= world.time);
  let best = null, least = Infinity;
  for (const share of [0, -0.35, 0.35, -0.7, 0.7, -1, 1]) {
    const to = spot(share);
    let cost = Math.abs(share - brain.lane) * 25;
    for (const o of obstacles) {
      const room = distanceToPath(o, me, to) - o.r - TUNING.floatRadius;
      if (room < 45) cost += (45 - room) * 5;
    }
    if (share && !canSee(track, me, to)) cost += 400;
    if (wantsFight) cost += Math.hypot(to.x - rival.x, to.y - rival.y) * 0.12;
    if (cost < least) { least = cost; best = to; }
  }

  // Compare where it wants to face with where the current spin will leave it.
  const want = Math.atan2(best.x - me.x, -(best.y - me.y));
  const will = me.angle + me.spin / TUNING.turnDrag;
  const error = Math.atan2(Math.sin(want - will), Math.cos(want - will));
  const tap = (side) => { if (actionFor(world, index, side) === 'paddle') press(world, index, side); };
  // Stays close to the other float, so the race is exciting until the end.
  let limit = Math.max(NPC.slowest, Math.min(NPC.fastest, NPC.cruise + brain.pace + behind * 0.1));
  // Slows down when a bear is ahead and there is little room.
  const tight = world.bears.some(b => Math.hypot(b.x - me.x, b.y - me.y) < 420
    && distanceToPath(b, me, best) < TUNING.bearRadius + TUNING.floatRadius + 20);
  if (tight) limit = Math.min(limit, 90);
  // Lets an angry bear come closer instead of rushing into it, then whacks it.
  const facing = world.bears.some(b => b.chasing >= 0 && Math.hypot(b.x - me.x, b.y - me.y) < 380
    && Math.sin(me.angle) * (b.x - me.x) - Math.cos(me.angle) * (b.y - me.y) > 0);
  if (facing) return;
  if (Math.abs(error) < 0.35) {
    if (Math.hypot(me.vx, me.vy) < limit) { tap('left'); tap('right'); }
  } else tap(error > 0 ? 'left' : 'right');
}

function distanceToPath(o, from, to) {
  const dx = to.x - from.x, dy = to.y - from.y, length = dx * dx + dy * dy || 1;
  const k = Math.max(0, Math.min(1, ((o.x - from.x) * dx + (o.y - from.y) * dy) / length));
  return Math.hypot(o.x - from.x - dx * k, o.y - from.y - dy * k);
}
