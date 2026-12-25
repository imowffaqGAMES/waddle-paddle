// Draws the river and everything on the snow around it.
import { BRIDGE, CELL } from '/shared/map.js';
import { COLORS } from '/art.js';
import { shake, sketch } from '/pencil.js';
import { drawPalm, SHORES } from '/scenery.js';
import { theme } from '/themes.js';

const INK = COLORS.ink;
// Repeatable "random" number from 0 to 1, so the map looks the same every time.
const rnd = (n) => { const v = Math.sin(n * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };

// A place beside point p of the river: side < 0 is left, side > 0 is right.
const beside = (p, side) => ({ x: p.x + Math.cos(p.angle) * side, y: p.y + Math.sin(p.angle) * side });

// From back to front: ground, outline, bank, outline, and water that gets
// darker towards the middle. The number is how far it reaches past the water.
const layers = ({ bank, water }) => [
  [92, bank[0]], [62, INK], [53, bank[1]], [32, bank[2]], [9, INK],
  [0, water[0]], [-42, water[1]], [-110, water[2]],
];
const TILE = 16; // squares per tile; only the tiles on the screen are drawn

export function drawRiver(scene, track) {
  const { left, top, cols, rows, ice } = track.table, items = [], LAYERS = layers(theme);
  // A shaky hand: the lines bend a little, and each layer in its own way.
  const height = (col, row, layer) => ice[row * cols + col]
    + 5 * Math.sin(col * 0.9 + row * 0.5 + layer * 0.3) + 4 * Math.sin(row * 1.1 - col * 0.7) + shake(col, row, layer) * 2;

  const tiles = [];
  for (let row = 0; row < rows - 1; row += TILE) for (let col = 0; col < cols - 1; col += TILE) {
    let low = Infinity, high = -Infinity;
    for (let r = row; r <= Math.min(rows - 1, row + TILE); r++) for (let c = col; c <= Math.min(cols - 1, col + TILE); c++) {
      const v = ice[r * cols + c];
      low = Math.min(low, v); high = Math.max(high, v);
    }
    tiles.push({ row, col, low: low - 12, high: high + 12 });
  }

  LAYERS.forEach(([reach, color], layer) => {
    for (const { row, col, low, high } of tiles) {
      if (low > reach) continue;                                 // nothing of this layer here
      if (LAYERS.some(([r], i) => i > layer && high < r)) continue; // completely covered by a later one
      const x0 = left + col * CELL, y0 = top + row * CELL, half = TILE * CELL / 2;
      const g = scene.add.graphics({ x: x0 + half, y: y0 + half });
      g.reach = half + 5;
      g.fillStyle(color);
      if (high < reach) g.fillRect(-half - 1, -half - 1, half * 2 + 2, half * 2 + 2);
      else fillTile(g, half, Math.min(TILE, rows - 1 - row), Math.min(TILE, cols - 1 - col), (c, r) => height(col + c, row + r, layer) - reach);
      items.push(g);
    }
  });

  // Cracks that split the ice wall into blocks.
  track.points.forEach((p, i) => {
    if (i % 3 || Math.abs(p.over) < BRIDGE + 60) return;
    for (const side of [-1, 1]) {
      const a = beside(p, side * (p.w + 9)), b = beside(p, side * (p.w + 34 + shake(i, side) * 8));
      if (Math.abs(track.wall(a.x, a.y) - 9) > 6 || track.wall(b.x, b.y) < 22) continue;
      const g = sketch(scene, a);
      g.lineStyle(5 + shake(i, side, 2) * 1.5, INK).lineBetween(0, 0, b.x - a.x, b.y - a.y);
      items.push(g);
    }
  });
  return items;
}

// Fills the part of a tile where v(col, row) is below 0. Squares that are
// completely inside are joined into long strips.
function fillTile(g, half, rows, cols, v) {
  for (let r = 0; r < rows; r++) {
    const y = r * CELL - half;
    let from = -1;
    const strip = (to) => { if (from >= 0) g.fillRect(from * CELL - half - 1, y - 1, (to - from) * CELL + 2, CELL + 2); from = -1; };
    for (let c = 0; c < cols; c++) {
      const corners = [[0, 0, v(c, r)], [1, 0, v(c + 1, r)], [1, 1, v(c + 1, r + 1)], [0, 1, v(c, r + 1)]];
      const inside = corners.filter(q => q[2] < 0).length;
      if (inside === 4) { if (from < 0) from = c; continue; }
      strip(c);
      if (!inside) continue;
      // The line between water and ice cuts this square.
      const shape = [];
      corners.forEach((a, i) => {
        const b = corners[(i + 1) % 4];
        if (a[2] < 0) shape.push(a);
        if (a[2] < 0 !== b[2] < 0) { const k = a[2] / (a[2] - b[2]); shape.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); }
      });
      const [first, ...rest] = shape.map(([a, b]) => [(c + a) * CELL - half, y + b * CELL]);
      for (let i = 0; i < rest.length - 1; i++) g.fillTriangle(...first, ...rest[i], ...rest[i + 1]);
    }
    strip(cols);
  }
}

// Waves, arrows, fast water, the flag, and crosses in the dead ends.
export function drawWater(scene, track) {
  const { points, ends, fishSpots } = track, items = [];
  const put = (place, angle = 0) => {
    const g = sketch(scene, place).setRotation(angle);
    items.push(g);
    return g;
  };

  // Orange rings: here you can find fish.
  for (const spot of fishSpots) {
    const g = put(spot), r = spot.r + 30;
    g.fillStyle(0xffa63d, 0.13).fillCircle(0, 0, r);
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * Math.PI * 2, dash = [0, 0.09, 0.18, 0.27].map(d => ({ x: Math.cos(a + d) * r, y: Math.sin(a + d) * r }));
      g.lineStyle(13, 0xffa63d, 0.85).strokePoints(dash);
    }
    g.reach = r + 20;
  }

  // Slow water is thick with ice, leaves, stones or seaweed.
  points.forEach((p, i) => {
    if (p.kind !== 'slush') return;
    const pale = put({ x: p.x, y: p.y }, p.angle);
    if (i % 2 === 0) pale.fillStyle(theme.slush, 0.3).fillEllipse(0, 0, p.w * 1.75, 150);
    pale.reach = p.w;
    for (let n = 0; n < 3; n++) {
      const at = beside(p, (rnd(i * 7 + n * 31) * 2 - 1) * (p.w - 60)), size = 17 + rnd(i * 3 + n) * 21;
      if (track.wall(at.x, at.y) > -45) continue;
      const lump = put(at, rnd(i + n * 9) * 6);
      const shape = [[-1, -0.3], [-0.4, -0.9], [0.6, -0.8], [1, 0], [0.5, 0.8], [-0.6, 0.7]].map(([x, y]) => ({ x: x * size, y: y * size }));
      lump.fillStyle(theme.lump).fillPoints(shape, true).lineStyle(4.5, INK).strokePoints(shape, true, true);
      scene.tweens.add({ targets: lump, y: at.y + 9, rotation: lump.rotation + 0.2, duration: 1500 + rnd(i + n) * 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
  });

  points.forEach((p, i) => {
    if (Math.abs(p.over) < BRIDGE + 40) return; // see bridge.js
    const wide = p.w > 500 ? 4 : 1; // the lake needs more waves
    for (let n = 0; n < wide; n++) {
      if (i % 3 === 0) {
        const at = beside(p, (rnd(i + n * 70) * 2 - 1) * (p.w - 130));
        if (track.wall(at.x, at.y) < -80) put(at).fillStyle(theme.patch, 0.2).fillEllipse(0, 0, 130 + rnd(i + 1) * 90, 44 + rnd(i + 50) * 30);
      }
      if (i % 2 === 0) {
        const at = beside(p, (rnd(i + 300 + n * 70) * 2 - 1) * (p.w - 70));
        if (track.wall(at.x, at.y) > -50) continue;
        const g = put(at);
        g.lineStyle(6, theme.wave, 0.65);
        const wave = [];
        for (let k = 0; k <= 12; k++) wave.push({ x: k * 5 - 30, y: -Math.abs(Math.sin(k / 6 * Math.PI)) * (11 + shake(i, k) * 2) });
        g.strokePoints(wave);
        scene.tweens.add({ targets: g, x: g.x + 18, alpha: 0.45, duration: 1600 + rnd(i) * 1200, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      }
    }
    // Arrows show the way. In fast water they are bright and they move.
    const fast = p.kind === 'rapids';
    if (p.arm === 'end' || !(fast ? i % 3 === 0 : i % 9 === 6)) return;
    const g = put({ x: p.x, y: p.y }, p.angle), size = fast ? 46 : 38;
    g.lineStyle(fast ? 14 : 11, 0xffffff, fast ? 0.55 : 0.34);
    for (const x of fast ? [-100, 0, 100] : [0]) g.strokePoints([{ x: x - size, y: size * 0.6 }, { x, y: -size * 0.4 }, { x: x + size, y: size * 0.6 }]);
    g.reach = 260;
    if (fast) scene.tweens.add({ targets: g, x: p.x + Math.sin(p.angle) * 75, y: p.y - Math.cos(p.angle) * 75, duration: 600, repeat: -1 });
  });

  // The flag: the race starts and ends here.
  const p = points[0], w = p.w, flag = put({ x: p.x, y: p.y }, p.angle);
  flag.reach = w + 200;
  const size = 40, count = Math.ceil(w / size);
  for (let x = -count; x < count; x++) for (let y = 0; y < 2; y++) {
    const from = Math.max(-w, x * size), to = Math.min(w, (x + 1) * size);
    flag.fillStyle((x + y) % 2 ? INK : 0xffffff).fillRect(from, (y - 1) * size, to - from, size);
  }
  for (const side of [-1, 1]) {
    const pole = put(beside(p, side * (w + 45)));
    pole.lineStyle(12, INK).lineBetween(0, 40, 0, -150);
    const cloth = [{ x: 0, y: -150 }, { x: 90, y: -118 }, { x: 0, y: -86 }];
    pole.fillStyle(0xff3b4e).fillPoints(cloth, true).lineStyle(6, INK).strokePoints(cloth, true, true);
    pole.reach = 220;
  }

  for (const i of ends) {
    const g = put(points[i]);
    for (const [width, color] of [[34, INK], [20, 0xff3b4e]]) g.lineStyle(width, color).lineBetween(-62, -62, 62, 62).lineBetween(62, -62, -62, 62);
    g.setAlpha(0.8);
  }
  return items;
}

// Trees, rocks and other things along the river.
export function drawShore(scene, track) {
  const spots = [];
  track.points.forEach((p, i) => {
    if (i % 3) return;
    for (const side of [-1, 1]) for (let row = 0; row < 3; row++) {
      const n = i * 10 + row * 3 + side;
      const spot = beside(p, side * (p.w + 165 + row * 180 + rnd(n) * 60));
      // On firm snow, not on top of each other, and not in front of the fans.
      const free = track.snow(spot.x, spot.y) > 140 && Math.hypot(spot.x - track.island.x, spot.y - track.island.y) > 400
        && spots.every(o => Math.abs(o.x - spot.x) > 125 || Math.abs(o.y - spot.y) > 125)
        && track.fans.every(o => Math.abs(o.x - spot.x) > 115 || Math.abs(o.y - spot.y) > 130)
        && track.guides.every(o => Math.abs(o.x - spot.x) > 135 || Math.abs(o.y - spot.y) > 185);
      if (free) spots.push({ ...spot, kind: rnd(n + 900) });
    }
  });
  // Things lower on the screen are drawn in front.
  for (const { x, y } of track.islets) spots.push({ x, y, palm: true });
  return spots.sort((a, b) => a.y - b.y).map(({ x, y, kind, palm }) => {
    const g = sketch(scene, { x, y });
    g.fillStyle(theme.shade).fillEllipse(0, 30, 130, 34);
    if (palm) drawPalm(g);
    else SHORES[theme.shore].find(([most]) => kind < most)[1](g);
    return g;
  });
}
