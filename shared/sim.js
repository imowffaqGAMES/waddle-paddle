// The rules and movement of the game. No drawing happens here, so the same
// file can later run on the multiplayer server (step 4).
//
// Units: a float is 168 wide. Angles are in radians, 0 = up,
// and positive = clockwise.

import { createNpc, NPC, thinkNpc } from './npc.js';
import { apart, canSee, createTrack, keepInWater, progressOf, startPlaces, wayTo } from './track.js';
import { createWildlife, makeDizzy, stepWildlife, WILD } from './wild.js';

export { aimAt, canThrow, findThrow, throwFish, tryThrow } from './wild.js';

export const TUNING = {
  floatRadius: 84,

  paddlePush: 80,        // forward speed gained per tap
  paddleTurn: 1.2,       // turning speed gained per tap
  paddleCooldown: 0.13,  // seconds between strokes of one duck

  togetherWindow: 0.18,  // taps this close together count as "together"
  togetherBonus: 130,    // extra forward speed for paddling together

  maxSpeed: 580,
  glide: 0.95,           // water drag: lower = slides for longer
  sideGrip: 2.2,         // extra drag on sideways sliding
  turnDrag: 2.6,         // how fast spinning settles down
  bounce: 0.55,          // speed kept after hitting the ice wall

  currentPush: 190,      // how strongly fast water pulls floats along
  slushDrag: 2.4,        // extra water drag in the slow water
  slushPush: 0.35,       // and how much of a paddle stroke is left there

  timeLimit: 270,        // seconds to finish the race
  lostAfter: 300,        // a float that went back this far is lost
  stuckAfter: 12,        // and so is one that gets nowhere for this many seconds

  bearCount: 13,
  bearRadius: 48,
  bearSwim: 115,         // speed when calmly drifting around
  bearChase: 235,        // speed when following a float that bumped it
  bearBumpSpeed: 30,     // a float must hit a bear at least this fast to anger it
  bearWakeTime: 2,       // seconds a bear is dizzy after the bump, before it follows
  bearAngryTime: 15,     // seconds it follows before it calms down again
  bearWhacked: 320,      // how hard a whacked bear is pushed away
  bearKnock: 260,        // how hard the float bounces off a bear
  bearDizzy: 3,          // seconds both ducks are dizzy after an angry bear hits
  bearHit: 300,          // how hard that hit pushes the float away
  bearHome: 130,         // how far a calm bear strays from its own spot
  bearStartGap: 500,     // bears never start closer to a float than this

  whackShow: 235,        // the button turns into WHACK when an enemy duck is this close
  whackReach: 215,       // how close it must be when the paddle lands
  whackWindup: 0.15,     // seconds from the tap until the paddle lands
  whackCooldown: 0.6,    // seconds between two whacks of one duck
  whackLunge: 60,        // the float moves towards the enemy a little when whacking
  whackKnock: 320,       // how hard a whacked float is pushed away
  missTime: 1,           // seconds a duck can't paddle after a miss
  dizzyTime: 5,
  safeTime: 4,           // seconds after being dizzy when it can't be hit again
  startSafe: 3,          // nobody can be hit in the first seconds, so everyone gets going
  driftPush: 150,        // how strongly a dizzy float drifts
  driftSpin: 3,          // how strongly a dizzy float turns by itself
  floatBounce: 0.6,      // speed kept when two floats collide
};

// sleepy = drifts slowly, grumpy = chases faster, silly = swims crookedly,
// shy = stays away from floats, curious = only looks.
export const BEAR_MOODS = ['sleepy', 'grumpy', 'silly', 'shy', 'curious'];

export const STEP = 1 / 60;
export const MAX_FLOATS = 4;

// people = floats steered by players, npcs = floats steered by the computer.
export function createWorld({ bears = TUNING.bearCount, people = 1, npcs = 0, random = Math.random, track, map = 'ice' } = {}) {
  const course = track ?? createTrack(Math.floor(random() * 2 ** 31), map);
  const world = {
    track: course, seed: course.seed, map,
    time: 0, over: false, endedAt: 0, winner: -1, places: [], random,
    floats: startPlaces(course, people + npcs).map((place, i) => createFloat(place, i < people ? null : createNpc(random))),
    bears: [], events: [],
  };
  createWildlife(world);
  for (let i = 0; i < bears; i++) world.bears.push(createBear(world, i, bears));
  return world;
}

// Spreads the bears over the whole river, away from the floats.
function createBear(world, number, count) {
  const { points } = world.track;
  const heading = world.random() * Math.PI * 2;
  let spot;
  for (let tries = 0; tries < 200; tries++) {
    const at = Math.floor((number + world.random()) / count * points.length);
    const p = points[at];
    if (p.deck) continue; // the bridge is narrow enough
    // Nearer to a bank than to the middle, so there is a way past.
    const side = (world.random() < 0.5 ? -1 : 1) * (0.55 + world.random() * 0.45) * (p.w - TUNING.bearRadius - 10);
    const x = p.x + Math.cos(p.angle) * side, y = p.y + Math.sin(p.angle) * side;
    spot = { x, y, at, deck: 0, home: { x, y } };
    if (world.track.wall(x, y) < -TUNING.bearRadius && world.floats.every(f => distance(f, spot) >= TUNING.bearStartGap)) break;
  }
  // chasing = number of the float it follows, or -1 when calm.
  // wake = seconds it is still dizzy, angry = seconds it keeps following,
  // fed = seconds it swims away with a fish.
  return { ...spot, vx: 0, vy: 0, heading, chasing: -1, wake: 0, angry: 0, fed: 0, mood: BEAR_MOODS[number % 5] };
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// npc is the computer player's memory, or null when people steer this float.
function createFloat({ x, y, angle, at, deck = 0, progress }, npc = null) {
  return {
    x, y, angle, npc,
    bearSafeUntil: 0, // angry bears can't hurt it before this time
    at, deck, progress, // place along the river
    finishedAt: 0,      // its time, or 0 while it is still racing
    lost: false, best: progress, bestAt: 0, lowest: 0,
    fish: false,  // carries a fish that can be thrown
    vx: 0, vy: 0, spin: 0,
    driftHeading: 0, driftTurn: 0, driftChange: 0,
    ducks: { left: createDuck(), right: createDuck() },
  };
}

function createDuck() {
  return {
    lastStroke: -10, paired: true,
    hat: false, glasses: false, boots: false,
    swingAt: 0,       // when the current whack lands, 0 = not whacking
    swingReady: 0,    // when it can whack again
    lockedUntil: 0,   // waiting after a miss
    dizzyUntil: 0,
    safeUntil: TUNING.startSafe, // can't be hit before this time
  };
}

export function duckPosition(f, side) {
  const x = side === 'left' ? -37 : 37, y = 14;
  const c = Math.cos(f.angle), s = Math.sin(f.angle);
  return { x: f.x + c * x - s * y, y: f.y + s * x + c * y };
}

// An angry bear that has started following. Touching it makes both ducks dizzy.
const isDangerous = bear => bear.chasing >= 0 && bear.wake === 0;

// Closest enemy duck or dangerous bear that can be hit, or null.
function findTarget(world, floatIndex, side, range) {
  const from = duckPosition(world.floats[floatIndex], side);
  let best = null;
  world.floats.forEach((f, i) => {
    if (i === floatIndex || f.finishedAt || apart(f, world.floats[floatIndex])) return;
    for (const other of ['left', 'right']) {
      if (f.ducks[other].safeUntil > world.time) continue;
      const at = duckPosition(f, other), d = distance(from, at);
      if (d <= range && (!best || d < best.d)) best = { d, at, float: i, side: other };
    }
  });
  world.bears.forEach((bear, i) => {
    const d = distance(from, bear);
    if (isDangerous(bear) && !apart(bear, world.floats[floatIndex]) && d <= range && (!best || d < best.d)) best = { d, at: { x: bear.x, y: bear.y }, bear: i };
  });
  return best;
}

// What this duck's button does right now:
// 'paddle', 'whack', 'dizzy', 'wait' (after a miss) or 'none' (it has finished).
export function actionFor(world, floatIndex, side) {
  const f = world.floats[floatIndex], p = f.ducks[side];
  if (world.over || f.finishedAt) return 'none';
  if (p.dizzyUntil > world.time) return 'dizzy';
  if (p.lockedUntil > world.time) return 'wait';
  return findTarget(world, floatIndex, side, TUNING.whackShow) ? 'whack' : 'paddle';
}

// A player tapped their button. Returns true if something happened.
export function press(world, floatIndex, side) {
  const action = actionFor(world, floatIndex, side);
  if (action === 'paddle') return paddle(world, floatIndex, side);
  if (action === 'whack') return startWhack(world, floatIndex, side);
  return false;
}

function startWhack(world, floatIndex, side) {
  const T = TUNING;
  const f = world.floats[floatIndex], p = f.ducks[side];
  if (p.swingAt || world.time < p.swingReady) return false;
  const target = findTarget(world, floatIndex, side, T.whackShow);
  const from = duckPosition(f, side);
  const angle = Math.atan2(target.at.y - from.y, target.at.x - from.x);
  p.swingAt = world.time + T.whackWindup;
  p.swingReady = world.time + T.whackCooldown;
  if (target.bear === undefined) { // lunging at a bear would be a bad idea
    f.vx += Math.cos(angle) * T.whackLunge;
    f.vy += Math.sin(angle) * T.whackLunge;
  }
  world.events.push({ type: 'swing', float: floatIndex, side, angle });
  return true;
}

// The bear is pushed away from the float and calms down.
function sendAway(bear, f) {
  bear.heading = Math.atan2(bear.y - f.y, bear.x - f.x);
  bear.vx = Math.cos(bear.heading) * TUNING.bearWhacked;
  bear.vy = Math.sin(bear.heading) * TUNING.bearWhacked;
  bear.chasing = -1;
  bear.home = { x: bear.x, y: bear.y };
}

function landWhacks(world) {
  const T = TUNING;
  world.floats.forEach((f, index) => {
    for (const side of ['left', 'right']) {
      const p = f.ducks[side];
      if (!p.swingAt || world.time < p.swingAt) continue;
      p.swingAt = 0;
      const target = findTarget(world, index, side, T.whackReach);
      if (!target) {
        p.lockedUntil = world.time + T.missTime;
        world.events.push({ type: 'miss', float: index, side });
        continue;
      }
      if (target.bear !== undefined) {
        // A whacked bear is pushed away and has had enough.
        const bear = world.bears[target.bear];
        sendAway(bear, f);
        world.events.push({ type: 'calm', by: index, x: bear.x, y: bear.y });
        continue;
      }
      const enemy = world.floats[target.float], victim = enemy.ducks[target.side];
      victim.dizzyUntil = world.time + T.dizzyTime;
      victim.safeUntil = victim.dizzyUntil + T.safeTime;
      victim.swingAt = 0;
      const d = distance(f, enemy) || 1;
      const nx = (enemy.x - f.x) / d, ny = (enemy.y - f.y) / d;
      enemy.vx += nx * T.whackKnock; enemy.vy += ny * T.whackKnock;
      f.vx -= nx * T.whackKnock * 0.4; f.vy -= ny * T.whackKnock * 0.4;
      if (f.npc) f.npc.retreatUntil = world.time + NPC.retreatTime;
      world.events.push({
        type: 'hit', by: index, float: target.float, side: target.side, x: target.at.x, y: target.at.y,
      });
    }
  });
}

// side is 'left' or 'right'. Returns true if the duck actually paddled.
export function paddle(world, floatIndex, side) {
  const T = TUNING;
  const f = world.floats[floatIndex];
  const me = f.ducks[side];
  const mate = f.ducks[side === 'left' ? 'right' : 'left'];
  if (world.over || f.finishedAt) return false;
  if (me.dizzyUntil > world.time || me.lockedUntil > world.time || me.swingAt) return false;
  if (world.time - me.lastStroke < T.paddleCooldown) return false;

  const thick = world.track.points[f.at].kind === 'slush' ? T.slushPush : 1; // thick water
  me.lastStroke = world.time;
  me.paired = false;
  push(f, T.paddlePush * thick);
  // A stroke on the left side turns the float right, and the other way round.
  f.spin += side === 'left' ? T.paddleTurn : -T.paddleTurn;
  world.events.push({ type: 'paddle', float: floatIndex, side });

  if (!mate.paired && world.time - mate.lastStroke <= T.togetherWindow) {
    me.paired = mate.paired = true;
    f.spin = 0;
    push(f, T.togetherBonus * thick);
    world.events.push({ type: 'together', float: floatIndex });
  }
  return true;
}

function push(f, amount) {
  f.vx += Math.sin(f.angle) * amount;
  f.vy -= Math.cos(f.angle) * amount;
}

// Moves the world forward by one fixed step.
export function step(world, dt = STEP) {
  world.time += dt;
  for (const f of world.floats) f.progress = progressOf(world.track, f);
  world.floats.forEach((f, i) => { if (f.npc && !f.finishedAt) thinkNpc(world, i); });
  landWhacks(world);
  world.floats.forEach((f, i) => { stepFloat(world, f, i, dt); });
  bounceFloats(world);
  for (const bear of world.bears) stepBear(world, bear, dt);
  keepBearsApart(world);
  stepWildlife(world, dt);
  for (const f of world.floats) checkLost(world, f);
  if (!world.over) checkFinish(world);
  if (!world.over) touchBears(world);
}

// When all people have finished, the computer players are played faster, so
// nobody has to wait long for the leaderboard. This is the number of steps to
// do instead of one.
export function hurry(world) {
  const people = world.floats.filter(f => !f.npc);
  return !world.over && people.length && people.every(f => f.finishedAt) ? 8 : 1;
}

// The race goes on until everybody has finished, or until the time is up. With
// four floats the last one doesn't have to finish. The others are ranked by how far they got.
function checkFinish(world) {
  const { floats, track } = world;
  const across = floats.map((f, i) => i).filter((i) => {
    floats[i].progress = progressOf(track, floats[i]);
    return !floats[i].finishedAt && floats[i].progress >= track.finish;
  }).sort((a, b) => floats[b].progress - floats[a].progress);
  for (const i of across) {
    world.places.push(i);
    Object.assign(floats[i], { finishedAt: world.time, lost: false, fish: false });
    world.events.push({ type: 'finish', float: i, place: world.places.length - 1 });
  }
  const timeUp = world.time >= TUNING.timeLimit && track.finish < Infinity;
  if (!timeUp && world.places.length < Math.min(3, floats.length)) return;
  const rest = floats.map((f, i) => i).filter(i => !floats[i].finishedAt).sort((a, b) => floats[b].progress - floats[a].progress);
  Object.assign(world, { over: true, endedAt: world.time, winner: world.places[0] ?? -1, places: [...world.places, ...rest] });
  world.events.push({ type: 'over' });
}

// Lost = in a dead end, going the wrong way, or getting nowhere. Then a
// platypus comes to show the way, and stays until the float is on its way again.
function checkLost(world, f) {
  if (f.finishedAt || world.over || world.track.lap === Infinity) { f.lost = false; return; }
  const point = world.track.points[f.at], trapped = point.arm === 'end' && point.deep > point.lostAt;
  if (f.progress > f.best + 40) { f.best = f.progress; f.bestAt = world.time; }
  if (f.lost) {
    f.lowest = Math.min(f.lowest, f.progress);
    if (point.arm !== 'end' && f.progress > f.lowest + 260) Object.assign(f, { lost: false, best: f.progress, bestAt: world.time });
  } else if (trapped || f.progress < f.best - TUNING.lostAfter || world.time - f.bestAt > TUNING.stuckAfter) {
    Object.assign(f, { lost: true, lowest: f.progress });
    world.events.push({ type: 'lost', float: world.floats.indexOf(f) });
  }
}

function bounceFloats(world) {
  world.floats.forEach((a, i) => {
    world.floats.slice(i + 1).forEach((b) => {
      if (a.finishedAt || b.finishedAt || apart(a, b)) return;
      const d = distance(a, b) || 1, overlap = TUNING.floatRadius * 2 - d;
      if (overlap <= 0) return;
      const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d;
      a.x -= nx * overlap / 2; a.y -= ny * overlap / 2;
      b.x += nx * overlap / 2; b.y += ny * overlap / 2;
      const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (closing <= 0) return;
      const push = closing * (1 + TUNING.floatBounce) / 2;
      a.vx -= nx * push; a.vy -= ny * push;
      b.vx += nx * push; b.vy += ny * push;
      if (closing > 60) world.events.push({ type: 'clash', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    });
  });
}

function stepBear(world, bear, dt) {
  const T = TUNING;

  // Calm down after a while.
  const prey = world.floats[bear.chasing];
  if (bear.chasing >= 0 && bear.wake === 0) bear.angry -= dt;
  if (bear.chasing >= 0 && (bear.angry <= 0 || prey.finishedAt)) {
    bear.chasing = -1;
    bear.home = { x: bear.x, y: bear.y }; // settles down where it is now
  }

  let speed = T.bearSwim;
  if (bear.chasing >= 0) {
    if (bear.wake > 0 && bear.wake <= dt) world.events.push({ type: 'angry', float: bear.chasing, x: bear.x, y: bear.y });
    bear.wake = Math.max(0, bear.wake - dt);
    // Follows the river when the float is around the corner.
    const goal = canSee(world.track, bear, prey) ? prey : wayTo(world.track, bear.at, prey.at);
    bear.heading = Math.atan2(goal.y - bear.y, goal.x - bear.x);
    if (bear.mood === 'silly') bear.heading += Math.sin(world.time * 5) * 0.6;
    speed = bear.wake > 0 ? 0 : T.bearChase * (bear.mood === 'grumpy' ? 1.12 : 1);
  } else if (bear.fed > 0) {
    // Swims away with its fish, and stays where it ends up.
    bear.fed = Math.max(0, bear.fed - dt);
    bear.home = { x: bear.x, y: bear.y };
    speed = WILD.bearLeave;
  } else {
    // Drift along, slowly wandering off in random directions.
    bear.heading += (world.random() - 0.5) * (bear.mood === 'silly' ? 8 : 3) * Math.sqrt(dt);
    if (bear.mood === 'sleepy') speed *= 0.4;
    const visitor = bear.mood === 'shy' && world.floats.find(f => distance(f, bear) < 330);
    if (visitor) bear.heading = Math.atan2(bear.y - visitor.y, bear.x - visitor.x);
    if (distance(bear, bear.home) > T.bearHome * (visitor ? 2 : 1)) {
      bear.heading = Math.atan2(bear.home.y - bear.y, bear.home.x - bear.x);
    }
  }

  // Bears turn slowly, so a quick float can dodge them.
  const ease = 1 - Math.exp(-2 * dt);
  bear.vx += (Math.cos(bear.heading) * speed - bear.vx) * ease;
  bear.vy += (Math.sin(bear.heading) * speed - bear.vy) * ease;
  bear.x += bear.vx * dt;
  bear.y += bear.vy * dt;
}

function keepBearsApart(world) {
  const { bearRadius } = TUNING;
  world.bears.forEach((a, i) => {
    for (const b of world.bears.slice(i + 1)) {
      const d = distance(a, b) || 1, overlap = bearRadius * 2.6 - d;
      if (overlap <= 0 || apart(a, b)) continue;
      const px = (a.x - b.x) / d * overlap / 2, py = (a.y - b.y) / d * overlap / 2;
      a.x += px; a.y += py;
      b.x -= px; b.y -= py;
    }
  });
  for (const bear of world.bears) {
    keepInWater(world.track, bear, bearRadius, (nx, ny) => {
      // Turn back towards the open water, in a slightly random direction.
      bear.heading = Math.atan2(-ny, -nx) + (world.random() - 0.5) * 2;
    });
  }
}

// A calm bear is harmless: bumping into it makes it dizzy for 2 seconds and the
// float bounces off. After that the bear is angry. An angry bear that reaches the float makes both ducks dizzy and then
// leaves, so nobody is ever out of the race.
function touchBears(world) {
  const T = TUNING;
  world.floats.forEach((f, index) => {
    if (f.finishedAt) return;
    for (const bear of world.bears) {
      if (apart(bear, f)) continue;
      const d = distance(bear, f) || 1;
      const overlap = T.floatRadius + T.bearRadius - d;
      if (overlap <= 0) continue;

      if (isDangerous(bear) && world.time >= f.bearSafeUntil) {
        bearHits(world, bear, f, index);
        continue;
      }

      // Move them apart. (nx, ny) points from the float to the bear.
      const nx = (bear.x - f.x) / d, ny = (bear.y - f.y) / d;
      f.x -= nx * overlap / 2; f.y -= ny * overlap / 2;
      bear.x += nx * overlap / 2; bear.y += ny * overlap / 2;

      const into = f.vx * nx + f.vy * ny;
      if (into > 0) { f.vx -= nx * into; f.vy -= ny * into; }
      if (bear.chasing >= 0) continue;

      // Dizzy ducks drift around, so bumping a bear isn't their fault.
      const dizzy = Object.values(f.ducks).every(p => p.dizzyUntil > world.time);
      if (into >= T.bearBumpSpeed && !dizzy && !bear.fed) {
        f.vx -= nx * T.bearKnock; f.vy -= ny * T.bearKnock;
        bear.vx += nx * 80; bear.vy += ny * 80;
        bear.chasing = index;
        bear.wake = T.bearWakeTime;
        bear.angry = T.bearAngryTime;
        world.events.push({ type: 'wake', float: index, x: bear.x, y: bear.y });
      } else {
        // The bear drifted into the float, not the other way round: it turns away.
        bear.heading = Math.atan2(ny, nx) + (world.random() - 0.5);
      }
    }
  });
}

function bearHits(world, bear, f, index) {
  const T = TUNING;
  makeDizzy(world, f, T.bearDizzy);
  f.bearSafeUntil = world.time + T.bearDizzy + T.safeTime;
  sendAway(bear, f);
  f.vx -= Math.cos(bear.heading) * T.bearHit;
  f.vy -= Math.sin(bear.heading) * T.bearHit;
  world.events.push({ type: 'mauled', float: index, x: bear.x, y: bear.y });
}

function stepFloat(world, f, index, dt) {
  const T = TUNING;

  // With a dizzy duck on board, the float wanders off by itself.
  if (Object.values(f.ducks).some(p => p.dizzyUntil > world.time)) {
    if (world.time >= f.driftChange) {
      f.driftHeading = world.random() * Math.PI * 2;
      f.driftTurn = (world.random() * 2 - 1) * T.driftSpin;
      f.driftChange = world.time + 0.8 + world.random() * 0.9;
    }
    f.vx += Math.cos(f.driftHeading) * T.driftPush * dt;
    f.vy += Math.sin(f.driftHeading) * T.driftPush * dt;
    f.spin += f.driftTurn * dt;
  }

  // Fast water pulls the float along the river.
  const here = world.track.points[f.at];
  if (here.kind === 'slush') {
    const keep = Math.exp(-T.slushDrag * dt);
    f.vx *= keep;
    f.vy *= keep;
  }
  if (here.kind === 'rapids') {
    f.vx += Math.sin(here.angle) * T.currentPush * dt;
    f.vy -= Math.cos(here.angle) * T.currentPush * dt;
  }

  // Split the speed into forward and sideways parts, and slow each down.
  const fx = Math.sin(f.angle), fy = -Math.cos(f.angle);
  let forward = f.vx * fx + f.vy * fy;
  let side = f.vx * -fy + f.vy * fx;
  forward *= Math.exp(-T.glide * dt);
  side *= Math.exp(-(T.glide + T.sideGrip) * dt);
  f.vx = fx * forward - fy * side;
  f.vy = fy * forward + fx * side;

  const speed = Math.hypot(f.vx, f.vy);
  if (speed > T.maxSpeed) {
    f.vx *= T.maxSpeed / speed;
    f.vy *= T.maxSpeed / speed;
  }

  f.spin *= Math.exp(-T.turnDrag * dt);
  f.angle += f.spin * dt;
  f.x += f.vx * dt;
  f.y += f.vy * dt;

  // Bounce off the ice.
  keepInWater(world.track, f, T.floatRadius, (nx, ny) => {
    const into = f.vx * nx + f.vy * ny;
    if (into <= 0) return;
    f.vx -= nx * into * (1 + T.bounce);
    f.vy -= ny * into * (1 + T.bounce);
    if (into > 40) {
      world.events.push({
        type: 'bump', float: index, power: into,
        x: f.x + nx * T.floatRadius, y: f.y + ny * T.floatRadius,
      });
    }
  });
}
