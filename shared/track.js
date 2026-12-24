// Builds the race course: a winding river, made of points along its middle.
// Each point has a position, a direction (0 = up, positive = clockwise) and a
// width w from the middle to the ice. The same seed always gives the same
// river, so the server only has to send one number to the phones.

export const GAP = 50; // distance between two points

export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const START_WIDTH = 440; // room for four floats next to each other
const START_AT = 5;
const LANE = 200;        // distance between two floats at the start
const WIDTHS = { bend: 355, narrow: 265, pool: 510, rapids: 375 };

export function createTrack(seed) {
  const random = seededRandom(seed);
  for (let attempt = 0; ; attempt++) {
    const track = build(random);
    if (attempt > 50 || !overlaps(track.points)) return { ...track, seed };
  }
}

function build(random) {
  // Every race has all kinds of sections, in a different order.
  const kinds = ['bend', 'bend', 'narrow', 'narrow', 'pool', 'pool', 'pool', 'rapids', 'rapids'];
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }

  const points = [], islands = [];
  let x = 0, y = 0, angle = 0, w = START_WIDTH;
  let turn = random() < 0.5 ? 1 : -1;
  const add = (count, wantAngle, wantWidth, kind) => {
    for (let i = 0; i < count; i++) {
      points.push({ x, y, angle, w, kind });
      const change = GAP / 680; // the sharpest possible bend
      angle += Math.max(-change, Math.min(change, wantAngle - angle));
      w += Math.max(-20, Math.min(20, wantWidth - w));
      x += Math.sin(angle) * GAP;
      y -= Math.cos(angle) * GAP;
    }
  };

  add(12, 0, START_WIDTH, 'start');
  for (const kind of kinds) {
    const length = 25 + Math.floor(random() * 10), first = points.length;
    const sharp = kind === 'bend' ? 1.2 + random() * 0.35 : 0.5 + random() * 0.8;
    add(length, turn * sharp, WIDTHS[kind] + random() * 30, kind);
    turn = -turn;
    if (kind === 'pool') addIslands(points, islands, first + Math.floor(length * 0.62), random);
  }
  add(16, 0, 420, 'finish');
  const finish = points.length - 1;
  add(12, 0, 440, 'finish');

  // Round off the places where the width changes.
  const widths = points.map(p => p.w);
  points.forEach((p, i) => {
    const near = widths.slice(Math.max(0, i - 4), i + 5);
    p.w = near.reduce((sum, width) => sum + width, 0) / near.length;
  });

  return { points, islands, finish, startAt: START_AT };
}

// Where the floats start: next to each other, in the middle of the river.
export function startPlaces(track, count) {
  if (track.starts) return track.starts.slice(0, count);
  const p = track.points[track.startAt];
  return Array.from({ length: count }, (_, i) => {
    const side = (i - (count - 1) / 2) * LANE;
    return { x: p.x + Math.cos(p.angle) * side, y: p.y + Math.sin(p.angle) * side, angle: p.angle, at: track.startAt };
  });
}

function addIslands(points, islands, at, random) {
  const put = (index, side, r) => {
    const p = points[index];
    islands.push({ x: p.x + Math.cos(p.angle) * side, y: p.y + Math.sin(p.angle) * side, r, at: index });
  };
  const { w } = points[at];
  if (w < 430) return;
  const flip = random() < 0.5 ? 1 : -1;
  if (random() < 0.5) put(at, flip * 30, Math.min(150, w - 300));
  else { put(at - 4, -flip * 240, 105); put(at + 3, flip * 240, 105); }
}

// True when two different parts of the river come too close to each other.
function overlaps(points) {
  for (let i = 0; i < points.length; i += 3) {
    for (let j = i + 36; j < points.length; j += 3) {
      const a = points[i], b = points[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) < a.w + b.w + 170) return true;
    }
  }
  return false;
}

// A simple round pond without a finish, used by the tests.
export function createPond(radius) {
  return {
    points: [{ x: 0, y: 0, angle: 0, w: radius, kind: 'pool' }], islands: [], finish: Infinity, startAt: 0,
    starts: [{ x: 0, y: 120, angle: 0, at: 0 }, { x: 0, y: -520, angle: Math.PI, at: 0 }],
  };
}

// The point of the river that something belongs to. "from" is where it was
// before, because things only move a little at a time.
export function nearestPoint(track, thing, from = thing.at) {
  let best = from, least = Infinity;
  const end = Math.min(track.points.length - 1, from + 8);
  for (let i = Math.max(0, from - 8); i <= end; i++) {
    const p = track.points[i], d = Math.hypot(thing.x - p.x, thing.y - p.y) - p.w;
    if (d < least) { least = d; best = i; }
  }
  return best;
}

// How far along the river something is.
export function progressOf(track, thing) {
  const p = track.points[thing.at];
  return thing.at * GAP + (thing.x - p.x) * Math.sin(p.angle) - (thing.y - p.y) * Math.cos(p.angle);
}

// Keeps a round thing in the water. Calls hit(nx, ny) with the direction into
// the ice when it touches a bank or an island.
export function keepInWater(track, thing, radius, hit) {
  thing.at = nearestPoint(track, thing);
  const p = track.points[thing.at];
  const d = Math.hypot(thing.x - p.x, thing.y - p.y), limit = p.w - radius;
  if (d > limit) {
    const nx = (thing.x - p.x) / d, ny = (thing.y - p.y) / d;
    thing.x = p.x + nx * limit;
    thing.y = p.y + ny * limit;
    hit(nx, ny);
  }
  for (const island of track.islands) {
    const gap = Math.hypot(thing.x - island.x, thing.y - island.y) || 1;
    if (gap >= island.r + radius) continue;
    const nx = (island.x - thing.x) / gap, ny = (island.y - thing.y) / gap;
    thing.x = island.x - nx * (island.r + radius);
    thing.y = island.y - ny * (island.r + radius);
    hit(nx, ny);
  }
}
