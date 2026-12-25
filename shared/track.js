// Questions about the river: where is the ice, how far along is something, and
// which way leads to it. The river itself is made in map.js.
import { GAP, getMap } from './map.js';

export { GAP };
const LANE = 200; // distance between two floats at the start

// The rivers are always the same. The seed only changes small things, such as the
// shapes of the floats.
export const createTrack = (seed, map = 'ice') => ({ ...getMap(map), seed });

// Where the floats start: next to each other, just before the flag.
export function startPlaces(track, count) {
  if (track.starts) return track.starts.slice(0, count);
  const p = track.points[track.startAt];
  return Array.from({ length: count }, (_, i) => {
    const side = (i - (count - 1) / 2) * LANE;
    return { x: p.x + Math.cos(p.angle) * side, y: p.y + Math.sin(p.angle) * side, angle: p.angle, at: track.startAt, deck: 0, progress: p.along - track.lap };
  });
}

// A simple round pond without a finish, used by the tests.
export function createPond(radius) {
  return {
    points: [{ x: 0, y: 0, angle: 0, w: radius, kind: 'pool', along: 0, next: 0, prev: 0, pace: 1, deck: 0 }], links: [[]], fans: [], guides: [], fishSpots: [],
    wall: (x, y) => Math.hypot(x, y) - radius, nearest: () => 0,
    lap: Infinity, finish: Infinity, startAt: 0,
    starts: [{ x: 0, y: 120, angle: 0, at: 0, progress: 0 }, { x: 0, y: -520, angle: Math.PI, at: 0, progress: 0 }],
  };
}

// How far something has gone since the flag. "before" is what it was a moment
// ago: the flag is both the start and the finish, so the place alone can't tell.
export function progressOf(track, thing, before = thing.progress ?? 0) {
  const p = track.points[thing.at];
  const ahead = (thing.x - p.x) * Math.sin(p.angle) - (thing.y - p.y) * Math.cos(p.angle);
  const place = p.along + Math.max(-GAP, Math.min(GAP, ahead)) * p.pace;
  if (track.lap === Infinity) return place;
  return place + Math.round((before - place) / track.lap) * track.lap;
}

// Direction from a place straight into the ice.
function towardsIce(track, x, y, deck) {
  const dx = track.wall(x + 15, y, deck) - track.wall(x - 15, y, deck), dy = track.wall(x, y + 15, deck) - track.wall(x, y - 15, deck);
  const d = Math.hypot(dx, dy);
  return d < 0.01 ? null : { nx: dx / d, ny: dy / d };
}

// Keeps a round thing in the water. Calls hit(nx, ny) with the direction into
// the ice when it touches it.
export function keepInWater(track, thing, radius, hit) {
  // Twice, because in a corner there is ice on two sides.
  for (let i = 0; i < 2; i++) {
    const deep = track.wall(thing.x, thing.y, thing.deck) + radius;
    if (deep <= 0) break;
    const way = towardsIce(track, thing.x, thing.y, thing.deck);
    if (!way) break;
    thing.x -= way.nx * deep;
    thing.y -= way.ny * deep;
    hit(way.nx, way.ny);
  }
  const at = track.nearest(thing.x, thing.y, thing.deck);
  if (at >= 0) thing.at = at;
  thing.deck = track.points[thing.at].deck;
}

// True when one thing is on the bridge and the other one below it.
export const apart = (a, b) => a.deck * b.deck === -1;

// True when there is only water between two things.
export function canSee(track, a, b) {
  if (apart(a, b)) return false;
  const d = Math.hypot(b.x - a.x, b.y - a.y), parts = Math.ceil(d / 60);
  for (let i = 1; i < parts; i++) if (track.wall(a.x + (b.x - a.x) * i / parts, a.y + (b.y - a.y) * i / parts, a.deck === 1 || b.deck === 1 ? 1 : 0) > -30) return false;
  return true;
}

// The point to swim to on the shortest way from one river point to another.
export function wayTo(track, from, to, steps = 4) {
  const cameFrom = new Map([[to, to]]);
  let edge = [to];
  while (edge.length && !cameFrom.has(from)) {
    const wider = [];
    for (const i of edge) for (const j of track.links[i]) if (!cameFrom.has(j)) { cameFrom.set(j, i); wider.push(j); }
    edge = wider;
  }
  let at = from;
  for (let i = 0; i < steps && at !== to && cameFrom.has(at); i++) at = cameFrom.get(at);
  return track.points[at];
}

// The point a number of steps further along the race. "fork" picks the other
// way round where the river splits.
export function pointAhead(track, at, steps, fork = false) {
  for (let i = 0; i < steps; i++) {
    const p = track.points[at];
    at = fork && p.fork !== undefined ? p.fork : p.next;
  }
  return track.points[at];
}
