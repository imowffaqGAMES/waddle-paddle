// Everything is drawn here with simple shapes. No picture files needed.
// Style: flat colours and thick dark outlines, drawn by a shaky hand (see
// pencil.js).
import { TUNING } from '/shared/sim.js';
import { blob, shake, sketch, strokes } from '/pencil.js';

export const COLORS = {
  left: 0xff7a3d,   // orange penguin and button
  right: 0x8a5cf0,  // purple penguin and button
  bear: 0xff3b4e,   // warning arrows and the WHACK button
  ink: 0x1b2036,    // outlines
  snow: 0xe9eef9,
};

// One team per float: its two penguins, the edge of its ice, and its name.
export const TEAMS = [
  { name: 'orange', left: COLORS.left, right: COLORS.right, rim: 0x9ad3ea },
  { name: 'green', left: 0x3fc463, right: 0xff6fae, rim: 0x3fc463 },
  { name: 'yellow', left: 0xffc62e, right: 0x3d7bf2, rim: 0xffc62e },
  { name: 'grey', left: 0x56607e, right: 0x1fbfae, rim: 0x56607e },
];

const SHADES = {
  [COLORS.left]: 0xc94f28, [COLORS.right]: 0x5b38b0, [0x3fc463]: 0x24864a, [0xff6fae]: 0xc23f7f,
  [0xffc62e]: 0xcf9410, [0x3d7bf2]: 0x2452b5, [0x56607e]: 0x38405a, [0x1fbfae]: 0x128076,
};
const { ink: INK, snow: SNOW } = COLORS;
const LINE = 6;

// Repeatable "random" number from 0 to 1, so the map looks the same every time.
const rnd = (n) => { const v = Math.sin(n * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };

// A place beside point p of the river: side < 0 is left, side > 0 is right.
const beside = (p, side) => ({ x: p.x + Math.cos(p.angle) * side, y: p.y + Math.sin(p.angle) * side });

// From back to front: snow, outline, ice wall, outline, and water that gets
// darker towards the middle. The number is how far it reaches past the water.
const RIVER_LAYERS = [
  [92, 0xcfd8ec], [62, INK], [53, 0xf8fcff], [32, 0xa5dcf2], [9, INK],
  [0, 0x63cbe8], [-42, 0x3fb0d9], [-110, 0x2f9bca],
];
const PIECE = 8;

// A place on a bank, bent like a hand-drawn line. "half" counts half river
// points, and every layer is a little different, so the lines vary in thickness.
function bankPoint(points, half, side, extra, layer) {
  const p = points[half >> 1], q = points[Math.min(points.length - 1, (half + 1) >> 1)];
  const middle = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, angle: (p.angle + q.angle) / 2 };
  const wobble = 5 * Math.sin(half * 0.6 + side) + 3 * Math.sin(half * 1.7 + side * 2) + shake(half, side, layer) * 2.2;
  return beside(middle, side * ((p.w + q.w) / 2 + extra + wobble));
}

// The river is cut into pieces, so that only the visible ones are drawn.
export function drawRiver(scene, track) {
  const { points } = track, items = [];
  const starts = [];
  for (let i = 0; i < points.length - 1; i += PIECE) starts.push(i);

  RIVER_LAYERS.forEach(([extra, color], layer) => {
    for (const from of starts) {
      const part = points.slice(from, from + PIECE + 2); // overlaps the next piece
      const middle = part[Math.floor(part.length / 2)];
      const g = scene.add.graphics({ x: middle.x, y: middle.y });
      const local = q => ({ x: q.x - middle.x, y: q.y - middle.y });
      const bank = (side) => {
        const line = [];
        for (let half = from * 2; half <= (from + part.length - 1) * 2; half++) line.push(local(bankPoint(points, half, side, extra, layer)));
        return line;
      };
      g.fillStyle(color).fillPoints([...bank(-1), ...bank(1).reverse()], true);
      // Round ends.
      for (const end of [points[0], points[points.length - 1]]) {
        const { x, y } = local(end);
        if (part.includes(end)) g.fillPoints(blob(x, y, end.w + extra, end.w + extra, 3), true);
      }
      if (extra === 9) {
        // Cracks that split the ice wall into blocks.
        for (let i = from; i < Math.min(from + PIECE, points.length - 1); i++) {
          if (i % 3) continue;
          for (const side of [-1, 1]) {
            const a = local(bankPoint(points, i * 2, side, 8, layer));
            const b = local(bankPoint(points, i * 2 + 1, side, 30 + shake(i, side) * 8, layer));
            g.lineStyle(5 + shake(i, side, 2) * 1.5, INK).lineBetween(a.x, a.y, b.x, b.y);
          }
        }
      }
      g.reach = 900;
      items.push(g);
    }
  });
  return items;
}

// Waves, arrows, fast water, islands, and the start and finish lines.
export function drawWater(scene, track) {
  const { points, islands, finish } = track, items = [];
  const put = (place, angle = 0) => {
    const g = sketch(scene, place).setRotation(angle);
    items.push(g);
    return g;
  };

  points.forEach((p, i) => {
    if (i % 3 === 0) {
      const g = put(beside(p, (rnd(i) * 2 - 1) * (p.w - 130)));
      g.fillStyle(0x8fe0f5, 0.2).fillEllipse(0, 0, 130 + rnd(i + 1) * 90, 44 + rnd(i + 50) * 30);
    }
    if (i % 2 === 0) {
      const g = put(beside(p, (rnd(i + 300) * 2 - 1) * (p.w - 70)));
      g.lineStyle(6, 0xd9f6ff, 0.65);
      const wave = [];
      for (let k = 0; k <= 12; k++) wave.push({ x: k * 5 - 30, y: -Math.abs(Math.sin(k / 6 * Math.PI)) * (11 + shake(i, k) * 2) });
      g.strokePoints(wave);
      scene.tweens.add({
        targets: g, x: g.x + 18, alpha: 0.45, duration: 1600 + rnd(i) * 1200,
        yoyo: true, repeat: -1, ease: 'Sine.inOut',
      });
    }
    const fast = p.kind === 'rapids';
    if (fast ? i % 3 === 0 : i % 12 === 6) {
      // Arrows show the way. In fast water they are bright and they move.
      const g = put({ x: p.x, y: p.y }, p.angle);
      const size = fast ? 46 : 34;
      const wide = fast ? [-130, 0, 130] : [0];
      g.lineStyle(fast ? 14 : 10, 0xffffff, fast ? 0.55 : 0.28);
      for (const x of wide) {
        g.strokePoints([{ x: x - size, y: size * 0.6 }, { x, y: -size * 0.4 }, { x: x + size, y: size * 0.6 }]);
      }
      g.reach = 260;
      if (fast) {
        scene.tweens.add({
          targets: g, x: p.x + Math.sin(p.angle) * 75, y: p.y - Math.cos(p.angle) * 75,
          duration: 600, repeat: -1,
        });
      }
    }
  });

  const line = (index, draw) => {
    const p = points[index], g = put({ x: p.x, y: p.y }, p.angle);
    g.reach = p.w + 150;
    draw(g, p.w);
  };
  line(track.startAt + 2, (g, w) => {
    g.fillStyle(0xffffff, 0.75);
    for (let x = -w + 20; x < w - 20; x += 60) g.fillRect(x, -9, 36, 18);
  });
  line(finish, (g, w) => {
    const size = 40, count = Math.ceil(w / size);
    for (let x = -count; x < count; x++) {
      for (let y = 0; y < 2; y++) {
        const left = Math.max(-w, x * size), right = Math.min(w, (x + 1) * size);
        g.fillStyle((x + y) % 2 ? INK : 0xffffff).fillRect(left, (y - 1) * size, right - left, size);
      }
    }
    // Flags on both banks.
    for (const side of [-1, 1]) {
      const x = side * (w + 45);
      g.lineStyle(12, INK).lineBetween(x, 40, x, -150);
      const flag = [{ x, y: -150 }, { x: x + side * 90, y: -118 }, { x, y: -86 }];
      g.fillStyle(0xff3b4e).fillPoints(flag, true).lineStyle(LINE, INK).strokePoints(flag, true, true);
    }
  });

  for (const { x, y, r } of islands) {
    const g = put({ x, y });
    g.fillStyle(0x9fe6f8, 0.45).fillCircle(0, 0, r + 14);
    g.fillStyle(INK).fillCircle(0, 0, r);
    g.fillStyle(0xa5dcf2).fillCircle(0, 0, r - 7);
    g.fillStyle(0xf8fcff).fillCircle(0, -4, r - 17);
    strokes(g, 0xa5dcf2, 5, 0.9, [[-r * 0.6, r * 0.3, -r * 0.35, r * 0.45], [-r * 0.5, r * 0.48, -r * 0.3, r * 0.6], [r * 0.35, -r * 0.5, r * 0.58, -r * 0.35]]);
    const top = put({ x, y: y - 6 });
    if (rnd(x) < 0.5) drawTree(top); else drawRock(top);
    g.reach = top.reach = 200;
  }
  return items;
}

// Trees, rocks, igloos and crates on the snow along the river.
export function drawShore(scene, track) {
  const { points } = track, spots = [];
  points.forEach((p, i) => {
    if (i % 3) return;
    for (const side of [-1, 1]) {
      for (let row = 0; row < 3; row++) {
        const n = i * 10 + row * 3 + side;
        const spot = beside(p, side * (p.w + 165 + row * 180 + rnd(n) * 60));
        // Not in another part of the river, and not on top of each other.
        const free = points.every((q, j) => j % 2 || Math.hypot(q.x - spot.x, q.y - spot.y) > q.w + 140)
          && spots.every(o => Math.abs(o.x - spot.x) > 125 || Math.abs(o.y - spot.y) > 125);
        if (free) spots.push({ ...spot, kind: rnd(n + 900) });
      }
    }
  });
  // Things lower on the screen are drawn in front.
  return spots.sort((a, b) => a.y - b.y).map(({ x, y, kind }) => {
    const g = sketch(scene, { x, y });
    g.fillStyle(0xc3cde4).fillEllipse(0, 30, 130, 34);
    if (kind < 0.55) drawTree(g);
    else if (kind < 0.85) drawRock(g);
    else if (kind < 0.93) drawIgloo(g);
    else drawCrate(g);
    return g;
  });
}

function polygon(g, color, points, line = LINE) {
  const list = points.map(([x, y]) => ({ x, y }));
  g.fillStyle(color).fillPoints(list, true);
  if (line) g.lineStyle(line, INK).strokePoints(list, true, true);
}

function drawTree(g) {
  polygon(g, 0x7d4f3a, [[-10, 8], [10, 8], [10, 32], [-10, 32]]);
  for (const [y, w] of [[12, 54], [-22, 44], [-54, 32]]) {
    polygon(g, 0x2f8f7f, [[0, y - 56], [w, y], [-w, y]]);
    polygon(g, 0xffffff, [[0, y - 52], [w * 0.4, y - 32], [w * 0.1, y - 36], [-w * 0.15, y - 28], [-w * 0.4, y - 32]], 0);
    strokes(g, 0x1f6b5f, 4, 1, [[-w * 0.5, y - 9, -w * 0.38, y - 18], [-w * 0.1, y - 7, w * 0.02, y - 17], [w * 0.32, y - 8, w * 0.42, y - 16]]);
  }
}

function drawRock(g) {
  polygon(g, 0x7f74a8, [[-54, 30], [-44, -8], [-14, -34], [22, -28], [50, 2], [56, 30]]);
  polygon(g, 0x5d5386, [[10, 27], [22, -24], [47, 3], [53, 27]], 0);
  polygon(g, 0xffffff, [[-40, -8], [-13, -31], [20, -25], [8, -12], [-12, -16], [-22, -4]], 0);
  strokes(g, 0x5d5386, 4, 1, [[-34, 6, -26, 20], [-22, 4, -14, 20], [-10, 2, -3, 18]]);
}

function drawIgloo(g) {
  const dome = (r) => {
    const pts = [];
    for (let i = 0; i <= 20; i++) pts.push([-Math.cos((i / 20) * Math.PI) * r, 30 - Math.sin((i / 20) * Math.PI) * r]);
    return pts;
  };
  polygon(g, 0xdaf1fc, dome(66));
  g.lineStyle(4, 0x9cc9e0).lineBetween(-55, 2, 55, 2).lineBetween(-36, -20, 36, -20);
  polygon(g, 0xb4dcef, dome(34));
  polygon(g, INK, dome(20), 0);
}

function drawCrate(g) {
  g.fillStyle(0xd9903f).fillRoundedRect(-36, -36, 72, 66, 6);
  g.fillStyle(0xa9662a).fillRect(-33, 8, 66, 20);
  g.lineStyle(LINE, INK).strokeRoundedRect(-36, -36, 72, 66, 6);
  g.lineStyle(5, INK).lineBetween(-36, -14, 36, -14).lineBetween(-36, 8, 36, 8);
}

// A lumpy piece of ice. Returns how far its edge is from the middle in every
// direction. It stays close to the size that counts for bumping into things.
function lumpyEdge(seed) {
  const pick = n => shake(seed % 1000, n);
  const lumps = [2, 3, 4, 5].map((count, i) => ({
    count, size: [0.1, 0.09, 0.06, 0.04][i] * (0.75 + 0.25 * pick(i)), turn: pick(i + 10) * Math.PI,
  }));
  return (angle) => {
    const lump = lumps.reduce((sum, l) => sum + l.size * Math.sin(angle * l.count + l.turn), 1.05);
    // Wide enough at the sides, where the penguins stand.
    const least = 0.9 + 0.13 * Math.cos(angle) ** 2;
    return TUNING.floatRadius * Math.min(1.24, Math.max(least, lump));
  };
}

// The float faces up (towards negative y) when its angle is 0.
export function createFloatView(scene, team = TEAMS[0], seed = 1) {
  const edge = lumpyEdge(seed);
  const shape = (extra) => Array.from({ length: 32 }, (_, i) => {
    const a = (i / 32) * Math.PI * 2, d = edge(a) + extra;
    return { x: Math.cos(a) * d, y: Math.sin(a) * d };
  });
  const r = edge(-Math.PI / 2); // the front, for the arrow
  const root = scene.add.container(0, 0);

  const ice = sketch(scene);
  ice.fillStyle(0x9fe6f8, 0.45).fillPoints(shape(14));
  ice.fillStyle(INK).fillPoints(shape(2));
  ice.lineStyle(5, INK).strokePoints(shape(1), true);
  ice.fillStyle(team.rim).fillPoints(shape(-5));
  ice.fillStyle(0xf6fbff).fillPoints(shape(-14));
  strokes(ice, 0xb5dcec, 4, 1, [[-58, 30, -44, 44], [-48, 26, -36, 38], [40, -48, 54, -36], [-6, 62, 10, 60]]);
  // Arrow showing which way is forward.
  const arrow = [{ x: -19, y: -r + 30 }, { x: 0, y: -r - 2 }, { x: 19, y: -r + 30 }];
  ice.fillStyle(0xffd23f).fillPoints(arrow, true).lineStyle(5, INK).strokePoints(arrow, true, true);
  root.add(ice);

  const penguins = {
    left: createPenguin(scene, -1, team.left),
    right: createPenguin(scene, 1, team.right),
  };
  root.add([penguins.left.root, penguins.right.root]);
  return { root, ice, penguins };
}

export function createBearView(scene) {
  const root = scene.add.container(0, 0);
  const g = sketch(scene);
  const fur = 0xfffaf0, shade = 0xd8d3dc;

  g.fillStyle(0x9fe6f8, 0.45).fillEllipse(0, 24, 142, 74);
  // Paws, shoulders, ears and head: ink shapes first give the outline.
  g.fillStyle(INK).fillEllipse(0, 26, 104, 54).fillCircle(-30, -34, 17).fillCircle(30, -34, 17);
  g.fillStyle(shade).fillEllipse(0, 26, 92, 42);
  g.fillStyle(fur).fillCircle(-30, -34, 11).fillCircle(30, -34, 11);
  g.fillStyle(0xf2a7b5).fillCircle(-30, -33, 6).fillCircle(30, -33, 6);
  g.fillStyle(INK).fillEllipse(0, -4, 94, 82);
  g.fillStyle(shade).fillEllipse(0, -4, 82, 70);
  g.fillStyle(fur).fillEllipse(0, -8, 82, 62);
  g.fillStyle(INK).fillEllipse(-41, 34, 34, 28).fillEllipse(41, 34, 34, 28);
  g.fillStyle(fur).fillEllipse(-41, 34, 24, 18).fillEllipse(41, 34, 24, 18);
  // Fur.
  strokes(g, shade, 4, 1, [[-34, 2, -28, 10], [-27, 6, -22, 13], [34, 2, 28, 10], [27, 6, 22, 13], [-5, -36, -3, -28], [5, -36, 4, -29]]);
  // Face.
  g.fillStyle(0xe6e0ea).fillEllipse(0, 9, 40, 28);
  g.fillStyle(INK).fillEllipse(0, 1, 19, 12).fillCircle(-19, -12, 6).fillCircle(19, -12, 6);
  g.fillStyle(0xffffff).fillCircle(-21, -14, 2.2).fillCircle(17, -14, 2.2);

  const calm = sketch(scene);
  calm.lineStyle(4, INK).lineBetween(-7, 14, 7, 14);
  const angry = sketch(scene);
  angry.lineStyle(6, INK).lineBetween(-29, -28, -11, -20).lineBetween(29, -28, 11, -20);
  angry.fillStyle(INK).fillEllipse(0, 16, 24, 13);
  angry.fillStyle(0xffffff).fillTriangle(-8, 11, -2, 11, -5, 18).fillTriangle(2, 11, 8, 11, 5, 18);

  root.add([g, calm, angry]);
  return { root, calm, angry };
}

// Arrow at the edge of the screen that points to something. Faces right.
export function createWarning(scene, color = COLORS.bear) {
  const g = sketch(scene);
  const points = [{ x: 16, y: 0 }, { x: -11, y: -15 }, { x: -5, y: 0 }, { x: -11, y: 15 }];
  g.fillStyle(color).fillPoints(points, true).lineStyle(4, INK).strokePoints(points, true, true);
  return g;
}

function createPenguin(scene, sign, color) {
  const shade = SHADES[color];
  const root = scene.add.container(sign * 37, 14);

  const oar = sketch(scene, { x: sign * 20, y: 6 });
  oar.lineStyle(15, INK).lineBetween(0, 0, sign * 50, 0);
  oar.fillStyle(INK).fillEllipse(sign * 66, 0, 48, 32);
  oar.lineStyle(6, 0xb9773f).lineBetween(0, 0, sign * 50, 0);
  oar.fillStyle(0xf0ad5c).fillEllipse(sign * 66, 0, 38, 22);

  const g = sketch(scene);
  // Draws a shape slightly bigger in ink first, which gives the outline.
  const oval = (fill, x, y, w, h, line = 5) => {
    g.fillStyle(INK).fillEllipse(x, y, w + line * 2, h + line * 2);
    g.fillStyle(fill).fillEllipse(x, y, w, h);
  };
  oval(0xffb52e, -13, 38, 18, 12);
  oval(0xffb52e, 13, 38, 18, 12);
  // Tall bean body: shade underneath, main colour on top.
  g.fillStyle(INK).fillRoundedRect(-31, -47, 62, 88, 30);
  g.fillStyle(shade).fillRoundedRect(-26, -42, 52, 78, 25);
  g.fillStyle(color).fillRoundedRect(-26, -42, 52, 64, 25);
  // Messy feathers on the head, and a few pencil strokes on the side.
  strokes(g, INK, 5, 1, [[-4, -46, -9, -57], [1, -47, 2, -60], [6, -46, 12, -56]]);
  strokes(g, shade, 3, 0.9, [[-22, -2, -20, 10], [21, -4, 20, 9]]);
  // White tummy and face.
  g.fillStyle(0xd5dcec).fillEllipse(0, 16, 36, 36);
  g.fillStyle(0xffffff).fillEllipse(0, 13, 36, 32);
  oval(0xffffff, -9, -17, 19, 23, 4);
  oval(0xffffff, 9, -17, 19, 23, 4);
  g.fillStyle(0xffffff).fillEllipse(-9, -17, 19, 23);
  g.fillStyle(INK).fillCircle(-6, -15, 5.5).fillCircle(6, -15, 5.5);
  g.fillStyle(0xffffff).fillCircle(-7.5, -17, 2).fillCircle(4.5, -17, 2);
  const beak = [{ x: -9, y: -6 }, { x: 9, y: -6 }, { x: 0, y: 6 }];
  g.fillStyle(0xffb52e).fillPoints(beak, true).lineStyle(4, INK).strokePoints(beak, true, true);
  root.add([oar, g]);

  const flipper = sketch(scene, { x: sign * 22, y: 6 });
  flipper.fillStyle(INK).fillEllipse(sign * 6, 2, 34, 25);
  flipper.fillStyle(color).fillEllipse(sign * 6, 2, 24, 15);
  root.add(flipper);

  // Shown while dizzy: X eyes, and stars that circle around the head.
  const dizzyEyes = sketch(scene).setVisible(false);
  dizzyEyes.fillStyle(0xffffff).fillEllipse(-9, -17, 18, 22).fillEllipse(9, -17, 18, 22);
  dizzyEyes.lineStyle(4, INK);
  for (const x of [-9, 9]) dizzyEyes.lineBetween(x - 5, -22, x + 5, -12).lineBetween(x + 5, -22, x - 5, -12);
  const stars = [0, 1, 2, 3].map(() => drawStar(sketch(scene), 11).setVisible(false));

  // Shown while it can't be hit again.
  const shield = sketch(scene).setVisible(false);
  shield.fillStyle(0xffffff, 0.25).fillCircle(0, -2, 52).lineStyle(4, 0xffffff, 0.9).strokeCircle(0, -2, 52);
  root.add([dizzyEyes, shield, ...stars]);

  return { root, oar, flipper, sign, dizzyEyes, stars, shield, swing: null };
}

export function drawStar(g, size) {
  const points = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? size * 0.48 : size;
    points.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
  }
  g.fillStyle(0xffd23f).fillPoints(points, true).lineStyle(3, INK).strokePoints(points, true, true);
  return g;
}
