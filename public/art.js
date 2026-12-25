// Everything is drawn here with simple shapes. No picture files needed.
// Style: flat colours and thick dark outlines, drawn by a shaky hand (see
// pencil.js).
import { TUNING } from '/shared/sim.js';
import { createFish, createWear } from '/critters.js';
import { BEASTS } from '/beasts.js';
import { shake, sketch, strokes } from '/pencil.js';
import { theme } from '/themes.js';

export const COLORS = {
  left: 0xff7a3d,   // orange duck and button
  right: 0x8a5cf0,  // purple duck and button
  bear: 0xff3b4e,   // warning arrows and the WHACK button
  ink: 0x1b2036,    // outlines
  snow: 0xe9eef9,
};

// One team per float: its two ducks, the edge of its ice, and its name.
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
const INK = COLORS.ink;
const LINE = 6;

export function polygon(g, color, points, line = LINE) {
  const list = points.map(([x, y]) => ({ x, y }));
  g.fillStyle(color).fillPoints(list, true);
  if (line) g.lineStyle(line, INK).strokePoints(list, true, true);
}

export function drawTree(g) {
  polygon(g, 0x7d4f3a, [[-10, 8], [10, 8], [10, 32], [-10, 32]]);
  for (const [y, w] of [[12, 54], [-22, 44], [-54, 32]]) {
    polygon(g, 0x2f8f7f, [[0, y - 56], [w, y], [-w, y]]);
    polygon(g, 0xffffff, [[0, y - 52], [w * 0.4, y - 32], [w * 0.1, y - 36], [-w * 0.15, y - 28], [-w * 0.4, y - 32]], 0);
    strokes(g, 0x1f6b5f, 4, 1, [[-w * 0.5, y - 9, -w * 0.38, y - 18], [-w * 0.1, y - 7, w * 0.02, y - 17], [w * 0.32, y - 8, w * 0.42, y - 16]]);
  }
}

export function drawRock(g) {
  polygon(g, 0x7f74a8, [[-54, 30], [-44, -8], [-14, -34], [22, -28], [50, 2], [56, 30]]);
  polygon(g, 0x5d5386, [[10, 27], [22, -24], [47, 3], [53, 27]], 0);
  polygon(g, 0xffffff, [[-40, -8], [-13, -31], [20, -25], [8, -12], [-12, -16], [-22, -4]], 0);
  strokes(g, 0x5d5386, 4, 1, [[-34, 6, -26, 20], [-22, 4, -14, 20], [-10, 2, -3, 18]]);
}

export function drawIgloo(g) {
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

export function drawCrate(g) {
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
    // Wide enough at the sides, where the ducks stand.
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
  ice.fillStyle(theme.halo, 0.45).fillPoints(shape(14));
  ice.fillStyle(INK).fillPoints(shape(2));
  ice.lineStyle(5, INK).strokePoints(shape(1), true);
  ice.fillStyle(team.rim).fillPoints(shape(-5));
  ice.fillStyle(theme.float[0]).fillPoints(shape(-14));
  strokes(ice, theme.float[1], 4, 1, [[-58, 30, -44, 44], [-48, 26, -36, 38], [40, -48, 54, -36], [-6, 62, 10, 60]]);
  // Arrow showing which way is forward.
  const arrow = [{ x: -19, y: -r + 30 }, { x: 0, y: -r - 2 }, { x: 19, y: -r + 30 }];
  ice.fillStyle(0xffd23f).fillPoints(arrow, true).lineStyle(5, INK).strokePoints(arrow, true, true);
  root.add(ice);

  const ducks = {
    left: createDuck(scene, -1, team.left),
    right: createDuck(scene, 1, team.right),
  };
  // The fish it carries lies at the back, behind the ducks.
  const fish = createFish(scene, 0.85).setPosition(2, 64).setVisible(false);
  root.add([ducks.left.root, ducks.right.root, fish]);
  return { root, ice, ducks, fish };
}

export function createBearView(scene, mood) {
  const root = scene.add.container(0, 0);
  const g = sketch(scene);
  g.fillStyle(theme.halo, 0.45).fillEllipse(0, 24, 142, 74);
  const fur = BEASTS[theme.big](g, mood);
  if (mood === 'shy') g.fillStyle(0xff9fb0, 0.8).fillEllipse(-28, 4, 17, 11).fillEllipse(28, 4, 17, 11);
  if (mood === 'grumpy') { // a plaster from an old fight
    g.fillStyle(0xf2b48c).fillRoundedRect(17, -39, 23, 10, 4).lineStyle(3, INK).strokeRoundedRect(17, -39, 23, 10, 4);
  }
  // The eyes look at the closest float, and blink.
  const eyes = sketch(scene, { x: 0, y: -12 });
  const big = mood === 'curious' || mood === 'silly' ? 7 : 6;
  eyes.fillStyle(INK).fillCircle(-19, 0, big).fillCircle(19, 0, mood === 'silly' ? 5 : big);
  eyes.fillStyle(0xffffff).fillCircle(-21, -2, 2.2).fillCircle(17, -2, 2.2);

  // What its face does while nobody bothers it.
  const calm = sketch(scene);
  calm.lineStyle(4, INK);
  if (mood === 'sleepy') {
    calm.fillStyle(fur).fillRect(-29, -23, 20, 12).fillRect(9, -23, 20, 12);
    calm.lineBetween(-28, -11, -10, -11).lineBetween(10, -11, 28, -11).fillStyle(INK).fillEllipse(0, 15, 9, 9);
  } else if (mood === 'grumpy') {
    calm.strokePoints([{ x: -9, y: 18 }, { x: 0, y: 13 }, { x: 9, y: 18 }]);
    calm.lineStyle(6, INK).lineBetween(-29, -24, -11, -21).lineBetween(29, -24, 11, -21);
  } else if (mood === 'silly') {
    calm.fillStyle(INK).fillEllipse(6, 22, 17, 19).fillStyle(0xff5d7a).fillEllipse(6, 22, 10, 13);
    calm.strokePoints([{ x: -13, y: 12 }, { x: 0, y: 17 }, { x: 13, y: 12 }]);
  } else if (mood === 'shy') calm.lineBetween(-4, 15, 4, 14);
  else calm.fillStyle(INK).fillEllipse(0, 16, 10, 8);
  const angry = sketch(scene);
  angry.lineStyle(6, INK).lineBetween(-29, -28, -11, -20).lineBetween(29, -28, 11, -20);
  angry.fillStyle(INK).fillEllipse(0, 16, 24, 13);
  angry.fillStyle(0xffffff).fillTriangle(-8, 11, -2, 11, -5, 18).fillTriangle(2, 11, 8, 11, 5, 18);

  // Something to wear.
  const extra = sketch(scene);
  const outline = (color, list) => {
    const points = list.map(([x, y]) => ({ x, y }));
    extra.fillStyle(color).fillPoints(points, true).lineStyle(5, INK).strokePoints(points, true, true);
  };
  if (mood === 'sleepy') { // nightcap
    outline(0x6aa8f0, [[-27, -36], [-8, -66], [30, -72], [48, -44], [24, -52], [25, -36]]);
    extra.fillStyle(INK).fillCircle(48, -40, 11).fillStyle(0xffffff).fillCircle(48, -40, 7);
    extra.fillStyle(INK).fillEllipse(0, -37, 62, 17).fillStyle(0xffffff).fillEllipse(0, -37, 52, 8);
  }
  if (mood === 'silly') { // propeller cap
    outline(0xffc62e, [[-22, -39], [-14, -56], [0, -60], [14, -56], [22, -39]]);
    outline(0xff3b4e, [[-5, -40], [-6, -58], [6, -58], [5, -40]]);
    extra.lineStyle(5, INK).lineBetween(0, -60, 0, -70);
  }
  if (mood === 'curious') { // round glasses
    extra.lineStyle(5, INK).lineBetween(-7, -13, 7, -13).strokeCircle(-19, -12, 14).strokeCircle(19, -12, 14);
    extra.fillStyle(0xffffff, 0.25).fillCircle(-19, -12, 12).fillCircle(19, -12, 12);
  }
  const propeller = sketch(scene, { x: 0, y: -71 }).setVisible(mood === 'silly');
  propeller.fillStyle(INK).fillEllipse(-15, 0, 34, 13).fillEllipse(15, 0, 34, 13).fillStyle(0x3fc463).fillEllipse(-15, 0, 25, 6).fillEllipse(15, 0, 25, 6);

  // Dizzy: X eyes and circling stars. Fed: a fish in its mouth.
  const dizzy = sketch(scene).setVisible(false);
  dizzy.fillStyle(fur).fillCircle(-19, -12, 11).fillCircle(19, -12, 11).lineStyle(5, INK);
  for (const x of [-19, 19]) dizzy.lineBetween(x - 6, -18, x + 6, -6).lineBetween(x + 6, -18, x - 6, -6);
  const stars = [0, 1, 2, 3].map(() => drawStar(sketch(scene), 12).setVisible(false));
  const fish = createFish(scene, 0.85).setPosition(0, 21).setVisible(false);

  root.add([g, eyes, calm, angry, dizzy, extra, propeller, fish, ...stars]);
  return { root, eyes, calm, angry, dizzy, fish, stars, propeller };
}

// Arrow at the edge of the screen that points to something. Faces right.
export function createWarning(scene, color = COLORS.bear) {
  const g = sketch(scene);
  const points = [{ x: 16, y: 0 }, { x: -11, y: -15 }, { x: -5, y: 0 }, { x: -11, y: 15 }];
  g.fillStyle(color).fillPoints(points, true).lineStyle(4, INK).strokePoints(points, true, true);
  return g;
}

function createDuck(scene, sign, color) {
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
  const poly = (fill, list, line = 5) => {
    const points = list.map(([x, y]) => ({ x, y }));
    g.fillStyle(fill).fillPoints(points, true).lineStyle(line, INK).strokePoints(points, true, true);
  };
  const bill = color === 0xffc62e ? 0xff8a2e : 0xffb52e; // orange on the yellow duck
  // Tail feathers, and big webbed feet.
  oval(shade, sign * 27, 24, 18, 11); oval(shade, sign * 25, 31, 14, 9);
  for (const x of [-13, 13]) {
    oval(bill, x, 40, 23, 11, 4.5);
    g.lineStyle(3, INK).lineBetween(x - 4, 41, x - 5, 46).lineBetween(x + 4, 41, x + 5, 46);
  }
  // Plump body: shade underneath, main colour on top, and a pale chest.
  oval(shade, 0, 14, 54, 46);
  g.fillStyle(color).fillEllipse(0, 11, 54, 40);
  g.fillStyle(0xd5dcec).fillEllipse(0, 18, 34, 32).fillStyle(0xffffff).fillEllipse(0, 15, 34, 28);
  strokes(g, 0xb4bed6, 3, 0.9, [[-7, 16, -4, 20], [4, 14, 7, 18], [-2, 24, 1, 28]]);
  // A white ring around the neck, and a round head with a messy tuft.
  oval(0xffffff, 0, -5, 34, 12, 4);
  strokes(g, INK, 5, 1, [[-3, -44, -10, -55], [1, -45, 1, -59], [5, -44, 12, -53]]);
  oval(color, 0, -24, 46, 40);
  g.fillStyle(shade).fillEllipse(0, -8, 30, 7);
  strokes(g, shade, 3, 0.9, [[-19, -26, -18, -17], [19, -27, 18, -18]]);
  oval(0xffffff, -9, -22, 15, 19, 3.5);
  oval(0xffffff, 9, -22, 15, 19, 3.5);
  g.fillStyle(INK).fillCircle(-7, -20, 4.8).fillCircle(7, -20, 4.8);
  g.fillStyle(0xffffff).fillCircle(-8.5, -22, 1.8).fillCircle(5.5, -22, 1.8);
  // The wide, flat bill.
  oval(shade === 0xcf9410 ? 0xd9651a : 0xe08f1a, 0, -4, 24, 9, 4);
  poly(bill, [[-6, -14], [6, -14], [11, -8], [19, -7], [17, -2], [0, 0], [-17, -2], [-19, -7], [-11, -8]], 4);
  g.fillStyle(INK).fillEllipse(-4, -9, 3, 2.4).fillEllipse(4, -9, 3, 2.4);
  root.add([oar, g]);

  const wing = sketch(scene, { x: sign * 22, y: 6 });
  const feathers = [[-8, -9], [8, -11], [25, -5], [19, 1], [24, 7], [14, 8], [15, 15], [0, 14], [-9, 7]].map(([x, y]) => ({ x: sign * x, y }));
  wing.fillStyle(color).fillPoints(feathers, true).lineStyle(5, INK).strokePoints(feathers, true, true);
  strokes(wing, shade, 3, 0.9, [[sign * 4, 2, sign * 13, 1], [sign * 2, 8, sign * 9, 8]]);
  root.add(wing);

  // Shown while dizzy: X eyes, and stars that circle around the head.
  const dizzyEyes = sketch(scene).setVisible(false);
  dizzyEyes.fillStyle(0xffffff).fillEllipse(-9, -22, 15, 19).fillEllipse(9, -22, 15, 19);
  dizzyEyes.lineStyle(4, INK);
  for (const x of [-9, 9]) dizzyEyes.lineBetween(x - 5, -27, x + 5, -17).lineBetween(x + 5, -27, x - 5, -17);
  const stars = [0, 1, 2, 3].map(() => drawStar(sketch(scene), 11).setVisible(false));

  // Shown while it can't be hit again.
  const shield = sketch(scene).setVisible(false);
  shield.fillStyle(0xffffff, 0.25).fillCircle(0, -2, 52).lineStyle(4, 0xffffff, 0.9).strokeCircle(0, -2, 52);
  const wear = { boots: createWear(scene, 'boots'), glasses: createWear(scene, 'glasses'), hat: createWear(scene, 'hat') };
  for (const thing of Object.values(wear)) thing.setVisible(false);
  root.add([wear.boots, dizzyEyes, wear.glasses, wear.hat, shield, ...stars]);

  return { root, oar, wing, sign, dizzyEyes, stars, shield, wear, swing: null };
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
