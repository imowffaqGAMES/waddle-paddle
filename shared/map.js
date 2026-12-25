// Builds the rivers: points along the middle, and a table that tells everywhere
// how far the bank is. The courses themselves are in courses.js.
import { COURSES } from './courses.js';

export const GAP = 50;     // distance between two points along the middle of the river
export const CELL = 40;    // size of one square of the "how far is the ice" table
const MARGIN = 400, FAR = 999;
export const BRIDGE = 1010; // how far the bridge reaches to both sides of the crossing

// A smooth line through the traced places, cut into equal steps.
function smooth(places, closed, SCALE) {
  const n = places.length, get = i => places[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  const fine = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)];
    for (let k = 0; k < 40; k++) {
      const t = k / 40, curve = j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      fine.push({ x: curve(0) * SCALE, y: curve(1) * SCALE, w: b[2] + (c[2] - b[2]) * t, kind: b[3] ?? 'calm', place: i + t });
    }
  }
  const last = get(closed ? 0 : n - 1);
  fine.push({ x: last[0] * SCALE, y: last[1] * SCALE, w: last[2], kind: last[3] ?? 'calm', place: closed ? n : n - 1 });
  let length = 0;
  fine.forEach((p, i) => { if (i) length += Math.hypot(p.x - fine[i - 1].x, p.y - fine[i - 1].y); p.length = length; });
  const count = Math.round(length / GAP), points = [];
  for (let i = 0, j = 0; i <= count - (closed ? 1 : 0); i++) {
    const want = i / count * length;
    while (j < fine.length - 2 && fine[j + 1].length < want) j++;
    const a = fine[j], b = fine[j + 1], k = (want - a.length) / (b.length - a.length || 1);
    points.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, w: a.w + (b.w - a.w) * k, kind: a.kind, place: a.place, along: want });
  }
  return { points, length };
}

// The lake is wider than any river, and has an island in the middle.
function addLake({ left, top, cols, rows, ice, owner }, points, count, { scale: SCALE, lake: LAKE, island: ISLAND }) {
  const near = [];
  for (let i = 0; i < count; i++) if (LAKE.some(([x, y, r]) => Math.hypot(points[i].x - x * SCALE, points[i].y - y * SCALE) < r + 300)) near.push(i);
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const x = left + col * CELL, y = top + row * CELL, cell = row * cols + col;
    let d = Infinity;
    for (const [cx, cy, r] of LAKE) d = Math.min(d, Math.hypot(x - cx * SCALE, y - cy * SCALE) - r);
    if (d > 260) continue;
    ice[cell] = Math.min(ice[cell], d);
    if (owner[cell] < 0) owner[cell] = near.reduce((a, b) => (Math.hypot(points[b].x - x, points[b].y - y) < Math.hypot(points[a].x - x, points[a].y - y) ? b : a));
    ice[cell] = Math.max(ice[cell], ISLAND.r - Math.hypot(x - ISLAND.x * SCALE, y - ISLAND.y * SCALE));
  }
}

// Small islands: the water around them gets shorter.
function addIslets({ left, top, cols, ice }, islets) {
  for (const { x, y, r } of islets) {
    const reach = Math.ceil((r + 700) / CELL), c0 = Math.round((x - left) / CELL), r0 = Math.round((y - top) / CELL);
    for (let row = Math.max(0, r0 - reach); row <= r0 + reach; row++) for (let col = Math.max(0, c0 - reach); col <= c0 + reach; col++) {
      const cell = row * cols + col;
      if (cell < ice.length && col < cols) ice[cell] = Math.max(ice[cell], r - Math.hypot(left + col * CELL - x, top + row * CELL - y));
    }
  }
}

function build(course) {
  const { scale: SCALE, lap: LAP, arms: ARMS, island: ISLAND, fish: FISH } = course;
  const lap = smooth(LAP, true, SCALE), points = lap.points, count = points.length;
  points.forEach((p, i) => { p.next = (i + 1) % count; p.prev = (i + count - 1) % count; p.pace = 1; });
  const links = points.map(p => [p.next, p.prev]);
  const ends = [];
  const at = place => points.slice(0, count).reduce((best, p, i) => (Math.abs(p.place - place) < Math.abs(points[best].place - place) ? i : best), 0);

  for (const arm of ARMS) {
    const from = at(arm.from), to = arm.to === undefined ? -1 : at(arm.to);
    const spot = p => [p.x / SCALE, p.y / SCALE, p.w];
    const { points: line, length } = smooth([spot(points[from]), ...arm.line, ...(to < 0 ? [] : [spot(points[to])])], false, SCALE);
    const inner = to < 0 ? line.slice(1) : line.slice(1, -1), first = points.length;
    const start = points[from].along, gain = arm.type === 'way' ? points[to].along - start : 0;
    inner.forEach((p, i) => {
      const me = first + i, last = i === inner.length - 1;
      p.along = start + gain * p.along / length;
      p.pace = gain / length;
      p.arm = arm.type;
      p.prev = i ? me - 1 : from;
      p.next = last ? to : me + 1;
      points.push(p);
      links[me] = [];
      for (const other of [p.prev, last ? to : -1]) if (other >= 0) { links[me].push(other); links[other].push(me); }
    });
    // The river's middle goes on past a fork; some computer players turn off here.
    if (arm.type === 'way') points[from].fork = first;
    if (arm.type === 'end') {
      ends.push(points.length - 1);
      // "next" always leads back to the race.
      inner.forEach((p, i) => { p.next = p.prev; p.deep = i; });
    }
  }
  points.forEach((p) => {
    const b = points[p.next], sign = p.arm === 'end' ? -1 : 1;
    p.angle = Math.atan2((b.x - p.x) * sign, -(b.y - p.y) * sign);
  });

  // Where the river crosses itself. deck 1 = on the bridge, -1 = below it.
  let low = 0, high = 0, least = Infinity;
  for (let i = 0; course.bridge && i < count; i++) for (let j = i + 40; j < count - 40; j++) {
    const d = Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y);
    if (d < least) { least = d; low = i; high = j; }
  }
  points.forEach((p, i) => {
    p.over = course.bridge && i < count ? p.along - points[high].along : Infinity; // distance to the crossing, along the bridge
    p.deck = Math.abs(p.over) < 1130 ? 1 : i < count && Math.abs(p.along - points[low].along) < 680 ? -1 : 0;
  });

  const reach = p => p.w + MARGIN;
  const left = Math.min(...points.map(p => p.x - reach(p))), top = Math.min(...points.map(p => p.y - reach(p)));
  const cols = Math.ceil((Math.max(...points.map(p => p.x + reach(p))) - left) / CELL) + 1;
  const rows = Math.ceil((Math.max(...points.map(p => p.y + reach(p))) - top) / CELL) + 1;

  // A table: for every corner of a square, how far it is into the ice (more
  // than 0) or away from it (less than 0), and which river point is closest.
  const makeTable = (belongs) => {
    const ice = new Float32Array(cols * rows).fill(FAR), owner = new Int16Array(cols * rows).fill(-1);
    links.forEach((others, i) => {
      for (const j of others) {
        const a = points[i], b = points[j];
        if (j < i || !belongs(a) || !belongs(b)) continue;
        const dx = b.x - a.x, dy = b.y - a.y, length = dx * dx + dy * dy || 1;
        const far = Math.max(a.w, b.w) + 260;
        const x0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - far - left) / CELL)), x1 = Math.min(cols - 1, Math.ceil((Math.max(a.x, b.x) + far - left) / CELL));
        const y0 = Math.max(0, Math.floor((Math.min(a.y, b.y) - far - top) / CELL)), y1 = Math.min(rows - 1, Math.ceil((Math.max(a.y, b.y) + far - top) / CELL));
        for (let row = y0; row <= y1; row++) for (let col = x0; col <= x1; col++) {
          const x = left + col * CELL, y = top + row * CELL;
          const k = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / length));
          const d = Math.hypot(x - a.x - dx * k, y - a.y - dy * k) - a.w - (b.w - a.w) * k;
          const cell = row * cols + col;
          if (d < ice[cell]) { ice[cell] = d; owner[cell] = k < 0.5 ? i : j; }
        }
      }
    });
    return { left, top, cols, rows, ice, owner };
  };
  // The ground has a gap where the bridge is. The bridge has its own table,
  // which goes on a bit at both ends, so things can move from one to the other.
  const table = makeTable(p => Math.abs(p.over) >= 930), bridge = course.bridge ? makeTable(p => Math.abs(p.over) < 1500) : table;
  addLake(table, points, count, course);
  const islets = (course.islets ?? []).map(([place, side, r]) => {
    const p = points[at(place)];
    return { x: p.x + Math.cos(p.angle) * side, y: p.y + Math.sin(p.angle) * side, r };
  });
  addIslets(table, islets);
  const wall = (x, y, deck = 0) => {
    const { ice } = deck === 1 ? bridge : table;
    const u = Math.max(0, Math.min(cols - 1.001, (x - left) / CELL)), v = Math.max(0, Math.min(rows - 1.001, (y - top) / CELL));
    const col = Math.floor(u), row = Math.floor(v), i = row * cols + col, fx = u - col, fy = v - row;
    return (ice[i] * (1 - fx) + ice[i + 1] * fx) * (1 - fy) + (ice[i + cols] * (1 - fx) + ice[i + cols + 1] * fx) * fy;
  };
  const nearest = (x, y, deck = 0) => {
    const { owner } = deck === 1 ? bridge : table;
    const col = Math.max(0, Math.min(cols - 1, Math.round((x - left) / CELL))), row = Math.max(0, Math.min(rows - 1, Math.round((y - top) / CELL)));
    return owner[row * cols + col];
  };
  const deckPoints = points.filter(p => Math.abs(p.over) < BRIDGE + 60);
  // How far a place is from water, also from the bridge. For things on the snow.
  const snow = (x, y) => Math.min(wall(x, y), ...deckPoints.map(p => Math.hypot(p.x - x, p.y - y) - p.w));
  const map = { points, links, ends, table, wall, nearest, snow, islets, crossing: course.bridge ? { x: points[high].x, y: points[high].y } : null, lap: lap.length, finish: lap.length, startAt: count - 6, lapPoints: count };
  map.island = { x: ISLAND.x * SCALE, y: ISLAND.y * SCALE, r: ISLAND.r };
  map.fishSpots = FISH.map(([x, y]) => {
    const far = p => Math.hypot(p.x - x * SCALE, p.y - y * SCALE);
    const at = points.reduce((best, p, i) => (far(p) < far(points[best]) ? i : best), 0);
    return { x: points[at].x, y: points[at].y, at, r: 230 };
  });
  // In a dead end you may go as far as the fish. After that you are lost.
  for (const end of ends) {
    const arm = [];
    for (let i = end; points[i].arm; i = points[i].prev) arm.push(i);
    const spot = map.fishSpots.find(s => arm.includes(s.at));
    for (const i of arm) points[i].lostAt = spot ? points[spot.at].deep + 7 : 5;
  }
  map.fans = placeFans(map);
  map.guides = placeGuides(map, course.bridge ? low : -1, course.bends ?? 1.15);
  return map;
}

// Groups of three platypuses that cheer from the bank. "drop" is the place in
// the water where they let something fall.
function placeFans({ points, lapPoints, wall, snow }) {
  const fans = [], groups = 10;
  for (let g = 0; g < groups; g++) {
    // The first group stands right after the start.
    const want = Math.round(12 + g * (lapPoints - 20) / groups);
    search: for (let shift = 0; shift < 24; shift++) for (const side of g % 2 ? [1, -1] : [-1, 1]) {
      const p = points[(want + shift) % lapPoints], c = Math.cos(p.angle), s = Math.sin(p.angle);
      const spots = [-1, 0, 1].map((k) => {
        const out = side * (p.w + (k ? 112 : 130));
        return { x: p.x + c * out + s * k * 78, y: p.y + s * out - c * k * 78, group: g };
      });
      // On firm snow, and close enough to the water.
      if (!spots.every(q => snow(q.x, q.y) > 88 && snow(q.x, q.y) < 170)) continue;
      for (const q of spots) {
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        q.drop = { x: q.x, y: q.y };
        for (let k = 0; k < d; k += 10) {
          q.drop = { x: q.x + (p.x - q.x) * k / d, y: q.y + (p.y - q.y) * k / d };
          if (wall(q.drop.x, q.drop.y) < -75) break;
        }
        fans.push(q);
      }
      break search;
    }
  }
  return fans;
}

// Platypuses with a sign, floating in the water close to the bank, where
// everybody sees them: one at every dead end, and one in every sharp bend. "angle" is where the arrow points (0 = right).
function placeGuides({ points, lapPoints, wall, ends }, low, sharp) {
  const guides = [], at = i => points[(i + lapPoints) % lapPoints];
  const place = (cx, cy, reach, score, from, to) => {
    let best = null, least = Infinity;
    for (let x = cx - reach; x <= cx + reach; x += 40) for (let y = cy - reach; y <= cy + reach; y += 40) {
      const ice = wall(x, y);
      if (ice < -250 || ice > -110) continue;
      const cost = score({ x, y });
      if (cost < least) { least = cost; best = { x, y }; }
    }
    if (best && guides.every(g => Math.hypot(g.x - best.x, g.y - best.y) > 500)) guides.push({ ...best, angle: Math.atan2(to.y - from.y, to.x - from.x) });
  };
  const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  for (const end of ends) {
    let i = end; while (points[i].prev >= lapPoints) i = points[i].prev; // the first point of this arm
    const fork = points[i].prev, inArm = points[Math.min(end, i + 14)], onward = at(fork + 14);
    place((inArm.x + onward.x) / 2, (inArm.y + onward.y) / 2, 900, q => far(q, inArm) + far(q, onward) + far(q, points[fork]) * 0.8, at(fork + 2), at(fork + 16));
  }
  // Before the bridge: straight on, below it.
  if (low >= 0) {
    const under = at(low - 21);
    guides.bridge = guides.length;
    place(under.x, under.y, 420, q => far(q, under), at(low - 17), at(low - 5));
  }
  // Sharp bends: the arrow points where the river goes afterwards.
  for (let i = 4; i < lapPoints - 14; i++) {
    const a = at(i), b = at(i + 12), turn = Math.atan2(Math.sin(b.angle - a.angle), Math.cos(b.angle - a.angle));
    if (Math.abs(turn) < sharp || a.deck || b.deck || a.w > 660) continue;
    const middle = at(i + 6), out = -Math.sign(turn) * (middle.w - 170); // the outside of the bend, straight ahead
    const spot = { x: middle.x + Math.cos(middle.angle) * out, y: middle.y + Math.sin(middle.angle) * out };
    const before = guides.length;
    place(spot.x, spot.y, 240, q => far(q, spot), at(i + 8), at(i + 14));
    if (guides.length > before) i += 16;
  }
  return guides;
}

// Every map is built once, when somebody plays it for the first time.
const ready = {};
export const getMap = name => (ready[name] ??= build(COURSES[name]));
