// Fish, platypuses, and the things they drop.
import { apart, keepInWater } from './track.js';
import { duckPosition, TUNING } from './sim.js';

export const WILD = {
  fishEvery: [9, 14],    // seconds until a new fish comes to a fish spot after a catch
  fishSpeed: 75,
  fishReach: 38,         // how close to the edge of the float a fish is caught

  throwNear: 150,        // how far a fish flies after the smallest pull
  throwFar: 760,         // and after the biggest pull
  throwSpeed: 480,
  throwRange: 520,       // computer players only try targets this close
  slapDizzy: 3,          // seconds both ducks are dizzy after a fish hits them

  islandRange: 1000,     // the platypus on the island throws at floats this close
  islandEvery: [3.5, 5.5], // seconds between two of its throws
  islandAim: 0.9,        // seconds it aims first, so you can see it coming

  bearFull: 8,           // seconds a bear swims away with its fish
  bearLeave: 230,        // how fast it does that

  swimmers: 5,           // platypuses floating on their back
  swimmerSpeed: 26,
  diveNear: 250,         // they dive when a float is closer than this
  riseFar: 340,          // and come back when every float is further away than this
  giftAgain: 15,         // seconds before the same platypus can be given another fish
  itemStay: 45,          // seconds a dropped thing keeps floating
  itemReach: 34,
};
export const WEAR = ['hat', 'glasses', 'boots'];

// Every animal has its own character. It changes how it looks and what it says,
// and also a little how it behaves.
export const FISH_MOODS = ['dreamy', 'scared', 'proud', 'silly'];
export const SWIMMER_MOODS = ['cool', 'sleepy', 'nervous', 'fancy'];
const DIVES = { sleepy: 0.72, nervous: 1.3 }; // the nervous one dives early, the sleepy one late

const between = (world, [a, b]) => a + (b - a) * world.random();
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const isDizzy = (world, f) => Object.values(f.ducks).every(p => p.dizzyUntil > world.time);

export function createWildlife(world) {
  const { track } = world;
  Object.assign(world, { fish: [], throws: [], items: [], swimmers: [], fans: track.fans.map(() => 0), lastId: 0,
    spots: track.fishSpots.map(() => 0), // when each fish spot gets its next fish
    thrower: { next: 0, target: -1, at: 0, angle: 0 } }); // the platypus on the island
  if (!track.fans.length) return; // the test pond is empty
  for (let i = 0; i < WILD.swimmers; i++) {
    const at = Math.floor((i + 0.2 + world.random() * 0.6) / WILD.swimmers * (track.points.length - 1));
    if (track.points[at].deck) i--; else addSwimmer(world, at);
  }
}

export function addSwimmer(world, at) {
  const p = world.track.points[at], side = (world.random() * 1.4 - 0.7) * (p.w - 60);
  const spot = { x: p.x + Math.cos(p.angle) * side, y: p.y + Math.sin(p.angle) * side };
  world.swimmers.push({ ...spot, at, deck: 0, heading: world.random() * 7, home: { ...spot }, under: false, giftAt: 0, mood: SWIMMER_MOODS[world.swimmers.length % 4] });
}

// Both ducks of a float get dizzy, and are safe for a while afterwards.
export function makeDizzy(world, f, seconds) {
  for (const p of Object.values(f.ducks)) {
    p.dizzyUntil = Math.max(p.dizzyUntil, world.time + seconds);
    p.safeUntil = Math.max(p.safeUntil, p.dizzyUntil + TUNING.safeTime);
    p.swingAt = 0;
  }
}

// The best target for a computer player, or null.
export function findThrow(world, floatIndex) {
  const f = world.floats[floatIndex];
  if (!canThrow(world, floatIndex)) return null;
  let best = null, least = Infinity;
  // "worth" makes a target win from others that are a bit closer.
  const look = (kind, index, thing, worth) => {
    const d = distance(f, thing);
    if (thing.finishedAt || apart(thing, f) || d > WILD.throwRange || d - worth >= least) return;
    least = d - worth;
    best = { kind, index, x: thing.x, y: thing.y };
  };
  world.bears.forEach((bear, i) => {
    if (!bear.fed) look('bear', i, bear, bear.chasing === floatIndex ? 450 : bear.chasing >= 0 ? 100 : 0);
  });
  world.floats.forEach((other, i) => {
    if (i !== floatIndex && Object.values(other.ducks).some(p => p.safeUntil <= world.time)) look('float', i, other, 250);
  });
  world.swimmers.forEach((s, i) => { if (!s.under && s.giftAt <= world.time) look('swimmer', i, s, 80); });
  world.fans.forEach((giftAt, i) => { if (giftAt <= world.time) look('fan', i, world.track.fans[i], 80); });
  return best;
}

export function canThrow(world, floatIndex) {
  const f = world.floats[floatIndex];
  return !!f.fish && !world.over && !f.finishedAt && !isDizzy(world, f);
}

const reachOf = power => WILD.throwNear + (WILD.throwFar - WILD.throwNear) * power;

// The pull that sends a fish to a place that moves with the given speed.
export function aimAt(f, { x, y }, { vx = 0, vy = 0 } = {}) {
  const time = distance(f, { x, y }) / WILD.throwSpeed;
  const dx = x + vx * time - f.x, dy = y + vy * time - f.y;
  const power = (Math.hypot(dx, dy) + 50 - WILD.throwNear) / (WILD.throwFar - WILD.throwNear);
  return { angle: Math.atan2(dy, dx), power: Math.max(0, Math.min(1, power)) };
}

// Pulled back like a slingshot and let go. The angle is where the fish flies to
// (0 = right), and power goes from 0 to 1.
export function throwFish(world, floatIndex, angle, power) {
  if (!Number.isFinite(angle) || !Number.isFinite(power) || !canThrow(world, floatIndex)) return false;
  const f = world.floats[floatIndex], far = reachOf(Math.max(0, Math.min(1, power)));
  f.fish = false;
  world.throws.push({ id: ++world.lastId, by: floatIndex, x: f.x, y: f.y, deck: f.deck, angle, far, gone: 0, part: 0 });
  world.events.push({ type: 'throw', float: floatIndex });
  return true;
}

// The first thing that a flying fish touches here, or null.
function touched(world, by, place) {
  const hits = (thing, size) => distance(thing, place) < size && !apart(thing, place);
  const { floats, bears, swimmers, fans, time, track } = world;
  let index = floats.findIndex((f, i) => i !== by && !f.finishedAt && hits(f, 108) && Object.values(f.ducks).some(p => p.safeUntil <= time));
  if (index >= 0) return { kind: 'float', index, thing: floats[index] };
  if (by < 0) return null; // the platypus on the island only plays with floats
  index = bears.findIndex(b => !b.fed && hits(b, 82));
  if (index >= 0) return { kind: 'bear', index, thing: bears[index] };
  index = swimmers.findIndex(s => !s.under && s.giftAt <= time && hits(s, 74));
  if (index >= 0) return { kind: 'swimmer', index, thing: swimmers[index] };
  index = fans.findIndex((giftAt, i) => giftAt <= time && hits(track.fans[i], 58));
  return index >= 0 ? { kind: 'fan', index, thing: track.fans[index] } : null;
}

// Where a fish would fly with this pull, and what it would hit. For drawing.
export function tryThrow(world, floatIndex, angle, power) {
  const f = world.floats[floatIndex], far = reachOf(power), path = [];
  for (let gone = 0; ; gone = Math.min(far, gone + 30)) {
    const place = { x: f.x + Math.cos(angle) * gone, y: f.y + Math.sin(angle) * gone, part: gone / far, deck: f.deck };
    path.push(place);
    const hit = touched(world, floatIndex, place);
    if (hit || gone >= far) return { path, hit };
  }
}

function land(world, fish, { kind, index, thing: target }) {
  const { x, y } = target, by = fish.by;
  if (kind === 'float') {
    makeDizzy(world, target, WILD.slapDizzy);
    return world.events.push({ type: 'slap', by, float: index, x, y });
  }
  if (kind === 'bear') {
    Object.assign(target, { fed: WILD.bearFull, chasing: -1, wake: 0, heading: fish.angle });
    return world.events.push({ type: 'yum', by, x, y });
  }
  if (kind === 'fan') world.fans[index] = world.time + WILD.giftAgain;
  else target.giftAt = world.time + WILD.giftAgain;
  // A platypus drops something that the thrower doesn't wear yet.
  const { left, right } = world.floats[by].ducks;
  const wanted = WEAR.filter(kind => !left[kind] || !right[kind]), choice = wanted.length ? wanted : WEAR;
  const gift = choice[Math.floor(world.random() * choice.length)];
  const spot = kind === 'fan' ? target.drop : target;
  world.items.push({ id: ++world.lastId, kind: gift, x: spot.x, y: spot.y, deck: spot.deck ?? 0, until: world.time + WILD.itemStay });
  world.events.push({ type: 'gift', by, x, y, kind: gift });
}

// A new fish for every spot that has been empty long enough.
function fillSpots(world) {
  world.track.fishSpots.forEach((spot, i) => {
    if (world.fish.some(f => f.spot === i)) { world.spots[i] = -1; return; }
    if (world.spots[i] < 0) world.spots[i] = world.time + between(world, WILD.fishEvery);
    if (world.time < world.spots[i]) return;
    const a = world.random() * 7, d = world.random() * spot.r * 0.7;
    world.fish.push({ id: ++world.lastId, spot: i, x: spot.x + Math.cos(a) * d, y: spot.y + Math.sin(a) * d, deck: 0, heading: world.random() * 7, mood: FISH_MOODS[world.lastId % 4] });
  });
}

// The platypus on the island aims at the closest float, waits a moment, and
// throws a fish at the place where that float is going to be.
function stepThrower(world) {
  const { thrower: t, floats, time, track: { island } } = world;
  if (!island || world.over) return;
  if (t.target < 0) {
    if (time < t.next) return;
    const free = f => !f.finishedAt && distance(f, island) < WILD.islandRange && Object.values(f.ducks).some(p => p.safeUntil <= time);
    floats.forEach((f, i) => { if (free(f) && (t.target < 0 || distance(f, island) < distance(floats[t.target], island))) t.target = i; });
    t.at = time + WILD.islandAim;
    if (t.target < 0) return;
  }
  const f = floats[t.target], wait = distance(f, island) / WILD.throwSpeed;
  const dx = f.x + f.vx * wait * 0.8 - island.x, dy = f.y + f.vy * wait * 0.8 - island.y;
  t.angle = Math.atan2(dy, dx);
  if (time < t.at) return;
  const angle = t.angle + (world.random() - 0.5) * 0.2, far = Math.min(WILD.islandRange + 200, Math.hypot(dx, dy) + 120);
  world.throws.push({ id: ++world.lastId, by: -1, x: island.x, y: island.y, deck: 0, angle, far, gone: 0, part: 0 });
  world.events.push({ type: 'throw', by: -1, x: island.x, y: island.y });
  Object.assign(t, { target: -1, next: time + between(world, WILD.islandEvery) });
}

export function stepWildlife(world, dt) {
  const { track, floats, time } = world;
  fillSpots(world);
  stepThrower(world);

  world.fish = world.fish.filter((fish) => {
    let speed = WILD.fishSpeed * (fish.mood === 'dreamy' ? 0.6 : 1);
    // The silly one swims in circles, the others only wiggle.
    fish.heading += (fish.mood === 'silly' ? 1.1 : Math.sin(time * 2 + fish.id) * 0.5) * dt;
    if (fish.mood === 'scared') {
      const danger = floats.find(f => distance(f, fish) < 280);
      if (danger) { fish.heading = Math.atan2(fish.y - danger.y, fish.x - danger.x); speed *= 1.9; }
    }
    fish.x += Math.cos(fish.heading) * speed * dt;
    fish.y += Math.sin(fish.heading) * speed * dt;
    // It never leaves its spot.
    const spot = track.fishSpots[fish.spot];
    if (spot && distance(fish, spot) > spot.r) {
      const a = Math.atan2(fish.y - spot.y, fish.x - spot.x);
      Object.assign(fish, { x: spot.x + Math.cos(a) * spot.r, y: spot.y + Math.sin(a) * spot.r, heading: a + Math.PI + (world.random() - 0.5) * 1.6 });
    }
    keepInWater(track, fish, 36, (nx, ny) => { fish.heading = Math.atan2(-ny, -nx) + (world.random() - 0.5) * 1.6; });
    const catcher = floats.findIndex(f => !f.fish && !f.finishedAt && !apart(f, fish) && !isDizzy(world, f) && distance(f, fish) < TUNING.floatRadius + WILD.fishReach);
    if (catcher < 0 || world.over) return true;
    floats[catcher].fish = true;
    world.events.push({ type: 'catch', float: catcher });
    return false;
  });

  world.throws = world.throws.filter((fish) => {
    const move = Math.min(WILD.throwSpeed * dt, fish.far - fish.gone);
    fish.gone += move;
    fish.part = fish.gone / fish.far;
    fish.x += Math.cos(fish.angle) * move;
    fish.y += Math.sin(fish.angle) * move;
    const hit = touched(world, fish.by, fish);
    if (hit) { land(world, fish, hit); return false; }
    if (fish.gone < fish.far) return true;
    // Missed everything. In the water it dives and is gone.
    const { x, y } = fish, wet = track.wall(x, y, fish.deck) < -20;
    world.events.push({ type: 'plop', x, y, wet });
    return false;
  });

  for (const s of world.swimmers) {
    const near = Math.min(...floats.map(f => distance(f, s)));
    const care = DIVES[s.mood] ?? 1;
    if (!s.under && near < WILD.diveNear * care) {
      s.under = true;
      world.events.push({ type: 'dive', x: s.x, y: s.y });
    } else if (s.under && near > WILD.riseFar * care) s.under = false;
    s.heading += (world.random() - 0.5) * 1.2 * Math.sqrt(dt);
    if (distance(s, s.home) > 110) s.heading = Math.atan2(s.home.y - s.y, s.home.x - s.x);
    s.x += Math.cos(s.heading) * WILD.swimmerSpeed * dt;
    s.y += Math.sin(s.heading) * WILD.swimmerSpeed * dt;
    keepInWater(track, s, 50, (nx, ny) => { s.heading = Math.atan2(-ny, -nx); });
  }

  world.items = world.items.filter((item) => {
    const index = world.over ? -1 : floats.findIndex(f => !f.finishedAt && !apart(f, item) && distance(f, item) < TUNING.floatRadius + WILD.itemReach);
    if (index < 0) return item.until > time;
    // The closest duck puts it on, or the other one if it has one already.
    const f = floats[index], far = side => distance(duckPosition(f, side), item);
    const sides = far('left') < far('right') ? ['left', 'right'] : ['right', 'left'];
    const side = sides.find(s => !f.ducks[s][item.kind]) ?? sides[0];
    f.ducks[side][item.kind] = true;
    world.events.push({ type: 'wear', float: index, side, kind: item.kind });
    return false;
  });
}
