// The rules and movement of the game. No drawing happens here, so the same
// file can later run on the multiplayer server (step 4).
//
// Units: a float is 168 wide. Angles are in radians, 0 = up,
// and positive = clockwise.

import { createNpc, NPC, thinkNpc } from './npc.js';
import { createTrack, GAP, keepInWater, progressOf, startPlaces } from './track.js';

export const TUNING = {
  floatRadius: 84,

  paddlePush: 80,        // forward speed gained per tap
  paddleTurn: 1.2,       // turning speed gained per tap
  paddleCooldown: 0.13,  // seconds between strokes of one penguin

  togetherWindow: 0.18,  // taps this close together count as "together"
  togetherBonus: 130,    // extra forward speed for paddling together

  maxSpeed: 580,
  glide: 0.95,           // water drag: lower = slides for longer
  sideGrip: 2.2,         // extra drag on sideways sliding
  turnDrag: 2.6,         // how fast spinning settles down
  bounce: 0.55,          // speed kept after hitting the ice wall

  currentPush: 190,      // how strongly fast water pulls floats along

  bearCount: 9,
  bearRadius: 48,
  bearSwim: 80,          // speed when calmly drifting around
  bearChase: 150,        // speed when following a float that bumped it
  bearBumpSpeed: 30,     // a float must hit a bear at least this fast to anger it
  bearWakeTime: 1,       // seconds after the bump before it follows and is dangerous
  bearAngryTime: 15,     // seconds it follows before it calms down again
  bearWhacked: 320,      // how hard a whacked bear is pushed away
  bearKnock: 260,        // how hard the float bounces off a bear
  bearDizzy: 3,          // seconds both penguins are dizzy after an angry bear hits
  bearHit: 300,          // how hard that hit pushes the float away
  bearHome: 130,         // how far a calm bear strays from its own spot
  bearStartGap: 500,     // bears never start closer to a float than this

  whackShow: 235,        // the button turns into WHACK when an enemy penguin is this close
  whackReach: 215,       // how close it must be when the paddle lands
  whackWindup: 0.15,     // seconds from the tap until the paddle lands
  whackCooldown: 0.6,    // seconds between two whacks of one penguin
  whackLunge: 60,        // the float moves towards the enemy a little when whacking
  whackKnock: 320,       // how hard a whacked float is pushed away
  missTime: 1,           // seconds a penguin can't paddle after a miss
  dizzyTime: 5,
  safeTime: 4,           // seconds after being dizzy when it can't be hit again
  startSafe: 3,          // nobody can be hit in the first seconds, so everyone gets going
  driftPush: 150,        // how strongly a dizzy float drifts
  driftSpin: 3,          // how strongly a dizzy float turns by itself
  floatBounce: 0.6,      // speed kept when two floats collide
};

export const STEP = 1 / 60;
export const MAX_FLOATS = 4;

// people = floats steered by players, npcs = floats steered by the computer.
export function createWorld({ bears = TUNING.bearCount, people = 1, npcs = 0, random = Math.random, track } = {}) {
  const course = track ?? createTrack(Math.floor(random() * 2 ** 31));
  const world = {
    track: course, seed: course.seed,
    time: 0, over: false, endedAt: 0, winner: -1, places: [], random,
    floats: startPlaces(course, people + npcs).map((place, i) => createFloat(place, i < people ? null : createNpc(random))),
    bears: [], events: [],
  };
  for (let i = 0; i < bears; i++) world.bears.push(createBear(world, i, bears));
  return world;
}

// Spreads the bears along the river, away from the floats and the narrow parts.
function createBear(world, number, count) {
  const { points, finish } = world.track;
  const last = Math.min(finish, points.length) - 6;
  const heading = world.random() * Math.PI * 2;
  let spot;
  for (let tries = 0; tries < 200; tries++) {
    const at = Math.max(0, Math.min(points.length - 1, Math.floor(18 + (number + world.random()) / count * (last - 18))));
    const p = points[at];
    // Nearer to a bank than to the middle, so there is a way past.
    const side = (world.random() < 0.5 ? -1 : 1) * (0.55 + world.random() * 0.45) * (p.w - TUNING.bearRadius - 10);
    const x = p.x + Math.cos(p.angle) * side, y = p.y + Math.sin(p.angle) * side;
    spot = { x, y, at, home: { x, y } };
    const free = world.track.islands.every(i => distance(i, spot) > i.r + TUNING.bearRadius);
    if (p.w >= 240 && free && world.floats.every(f => distance(f, spot) >= TUNING.bearStartGap)) break;
  }
  // chasing = number of the float it follows, or -1 when calm.
  // wake = seconds until it starts following, angry = seconds it keeps following.
  return { ...spot, vx: 0, vy: 0, heading, chasing: -1, wake: 0, angry: 0 };
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// npc is the computer player's memory, or null when people steer this float.
function createFloat({ x, y, angle, at }, npc = null) {
  return {
    x, y, angle, npc,
    bearSafeUntil: 0, // angry bears can't hurt it before this time
    at, progress: 0, // place along the river
    vx: 0, vy: 0, spin: 0,
    driftHeading: 0, driftTurn: 0, driftChange: 0,
    penguins: { left: createPenguin(), right: createPenguin() },
  };
}

function createPenguin() {
  return {
    lastStroke: -10, paired: true,
    swingAt: 0,       // when the current whack lands, 0 = not whacking
    swingReady: 0,    // when it can whack again
    lockedUntil: 0,   // waiting after a miss
    dizzyUntil: 0,
    safeUntil: TUNING.startSafe, // can't be hit before this time
  };
}

export function penguinPosition(f, side) {
  const x = side === 'left' ? -37 : 37, y = 14;
  const c = Math.cos(f.angle), s = Math.sin(f.angle);
  return { x: f.x + c * x - s * y, y: f.y + s * x + c * y };
}

// An angry bear that has started following. Touching it makes both penguins dizzy.
const isDangerous = bear => bear.chasing >= 0 && bear.wake === 0;

// Closest enemy penguin or dangerous bear that can be hit, or null.
function findTarget(world, floatIndex, side, range) {
  const from = penguinPosition(world.floats[floatIndex], side);
  let best = null;
  world.floats.forEach((f, i) => {
    if (i === floatIndex) return;
    for (const other of ['left', 'right']) {
      if (f.penguins[other].safeUntil > world.time) continue;
      const at = penguinPosition(f, other), d = distance(from, at);
      if (d <= range && (!best || d < best.d)) best = { d, at, float: i, side: other };
    }
  });
  world.bears.forEach((bear, i) => {
    const d = distance(from, bear);
    if (isDangerous(bear) && d <= range && (!best || d < best.d)) best = { d, at: { x: bear.x, y: bear.y }, bear: i };
  });
  return best;
}

// What this penguin's button does right now:
// 'paddle', 'whack', 'dizzy', 'wait' (after a miss) or 'none' (the race is over).
export function actionFor(world, floatIndex, side) {
  const f = world.floats[floatIndex], p = f.penguins[side];
  if (world.over) return 'none';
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
  const f = world.floats[floatIndex], p = f.penguins[side];
  if (p.swingAt || world.time < p.swingReady) return false;
  const target = findTarget(world, floatIndex, side, T.whackShow);
  const from = penguinPosition(f, side);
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
      const p = f.penguins[side];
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
      const enemy = world.floats[target.float], victim = enemy.penguins[target.side];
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

// side is 'left' or 'right'. Returns true if the penguin actually paddled.
export function paddle(world, floatIndex, side) {
  const T = TUNING;
  const f = world.floats[floatIndex];
  const me = f.penguins[side];
  const mate = f.penguins[side === 'left' ? 'right' : 'left'];
  if (world.over) return false;
  if (me.dizzyUntil > world.time || me.lockedUntil > world.time || me.swingAt) return false;
  if (world.time - me.lastStroke < T.paddleCooldown) return false;

  me.lastStroke = world.time;
  me.paired = false;
  push(f, T.paddlePush);
  // A stroke on the left side turns the float right, and the other way round.
  f.spin += side === 'left' ? T.paddleTurn : -T.paddleTurn;
  world.events.push({ type: 'paddle', float: floatIndex, side });

  if (!mate.paired && world.time - mate.lastStroke <= T.togetherWindow) {
    me.paired = mate.paired = true;
    f.spin = 0;
    push(f, T.togetherBonus);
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
  world.floats.forEach((f, i) => { if (f.npc) thinkNpc(world, i); });
  landWhacks(world);
  world.floats.forEach((f, i) => { stepFloat(world, f, i, dt); });
  bounceFloats(world);
  for (const bear of world.bears) stepBear(world, bear, dt);
  keepBearsApart(world);
  if (!world.over) checkFinish(world);
  if (!world.over) touchBears(world);
}

// The first float to cross the finish line wins.
function checkFinish(world) {
  const line = world.track.finish * GAP;
  let winner = -1, furthest = line;
  world.floats.forEach((f, i) => {
    f.progress = progressOf(world.track, f);
    if (f.progress >= furthest) { furthest = f.progress; winner = i; }
  });
  if (winner < 0) return;
  // The others are ranked by how far they got.
  const order = world.floats.map((f, i) => i).filter(i => i !== winner)
    .sort((a, b) => world.floats[b].progress - world.floats[a].progress);
  Object.assign(world, { over: true, endedAt: world.time, winner, places: [winner, ...order] });
  world.events.push({ type: 'over' });
}

function bounceFloats(world) {
  world.floats.forEach((a, i) => {
    world.floats.slice(i + 1).forEach((b) => {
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
  if (bear.chasing >= 0 && bear.angry <= 0) {
    bear.chasing = -1;
    bear.home = { x: bear.x, y: bear.y }; // settles down where it is now
  }

  let speed = T.bearSwim;
  if (bear.chasing >= 0) {
    bear.wake = Math.max(0, bear.wake - dt);
    // Follows the river when the float is around the corner.
    const { points } = world.track, away = prey.at - bear.at;
    const goal = Math.abs(away) > 6 ? points[bear.at + Math.sign(away) * 4] : prey;
    bear.heading = Math.atan2(goal.y - bear.y, goal.x - bear.x);
    speed = bear.wake > 0 ? 0 : T.bearChase;
  } else {
    // Drift along, slowly wandering off in random directions.
    bear.heading += (world.random() - 0.5) * 3 * Math.sqrt(dt);
    if (distance(bear, bear.home) > T.bearHome) {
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
      if (overlap <= 0) continue;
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

// A calm bear is harmless: bumping into it makes it angry and the float bounces
// off. An angry bear that reaches the float makes both penguins dizzy and then
// leaves, so nobody is ever out of the race.
function touchBears(world) {
  const T = TUNING;
  world.floats.forEach((f, index) => {
    for (const bear of world.bears) {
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

      // Dizzy penguins drift around, so bumping a bear isn't their fault.
      const dizzy = Object.values(f.penguins).every(p => p.dizzyUntil > world.time);
      if (into >= T.bearBumpSpeed && !dizzy) {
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
  const until = world.time + T.bearDizzy;
  for (const p of Object.values(f.penguins)) {
    p.dizzyUntil = Math.max(p.dizzyUntil, until);
    p.safeUntil = Math.max(p.safeUntil, p.dizzyUntil + T.safeTime);
    p.swingAt = 0;
  }
  f.bearSafeUntil = until + T.safeTime;
  sendAway(bear, f);
  f.vx -= Math.cos(bear.heading) * T.bearHit;
  f.vy -= Math.sin(bear.heading) * T.bearHit;
  world.events.push({ type: 'mauled', float: index, x: bear.x, y: bear.y });
}

function stepFloat(world, f, index, dt) {
  const T = TUNING;

  // With a dizzy penguin on board, the float wanders off by itself.
  if (Object.values(f.penguins).some(p => p.dizzyUntil > world.time)) {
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

  // Bounce off the banks and the ice islands.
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
