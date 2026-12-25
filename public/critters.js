// Fish, platypuses, and the things ducks can wear.
import { sketch, strokes } from '/pencil.js';
import { theme } from '/themes.js';

const INK = 0x1b2036;
const BILL = 0x4d5670, BILL_LIGHT = 0x76829f;

const outlined = g => (color, x, y, w, h, line = 5) => {
  g.fillStyle(INK).fillEllipse(x, y, w + line * 2, h + line * 2);
  g.fillStyle(color).fillEllipse(x, y, w, h);
};

// The colours of each kind of fish: body, fins, stripes. "extra" is what makes
// the fish of a map special: teeth, whiskers or white stripes.
const FISH = {
  jungle: {
    extra: 'teeth', belly: 0xff7a5c,
    proud: [0x4fa86a, 0xe8433f, 0x2f7a48], dreamy: [0x6f8fd0, 0xffc62e, 0x4a68a8], scared: [0xb7c94a, 0xe8433f, 0x8a9a2c], silly: [0xc45fa8, 0x3fcf9b, 0x92407c],
  },
  desert: {
    extra: 'whiskers', belly: 0xfff0cf,
    proud: [0xd9964a, 0x8a5a35, 0xa9682c], dreamy: [0x9c8fb0, 0x5f5378, 0x75688c], scared: [0xe6c15a, 0x2fa59a, 0xb8932f], silly: [0x5fb5a0, 0xd9653f, 0x3f8a78],
  },
  sea: {
    extra: 'stripes', belly: 0xfff3dc,
    proud: [0xff7a2e, 0x1b2036, 0xffffff], dreamy: [0x3d7bf2, 0xffd23f, 0xffffff], scared: [0xffd23f, 0x3d7bf2, 0xffffff], silly: [0xff5fa0, 0x8a5cf0, 0xffffff],
  },
  ice: {
    belly: 0xfff3dc,
  proud: [0xff6b57, 0x2fb5a8, 0xd1412f], dreamy: [0xb58cf5, 0xffd23f, 0x8259cc],
  scared: [0xffc93d, 0xff7a3d, 0xd99a14], silly: [0x3fcf9b, 0xff6fae, 0x229a6e],
  },
};

// A round, puffy fish with big eyes, big lips, a spiky fin on its head and
// little wings. Looks to the right when its rotation is 0.
export function createFish(scene, scale = 1, mood = 'proud') {
  const kind = FISH[theme.shore], [color, fins, dark] = kind[mood], root = scene.add.container(0, 0), g = sketch(scene), oval = outlined(g);
  const spikes = [[-20, -16], [-27, -38], [-13, -33], [-8, -48], [3, -36], [13, -43], [14, -20]].map(([x, y]) => ({ x, y }));
  g.fillStyle(fins).fillPoints(spikes, true).lineStyle(5, INK).strokePoints(spikes, true, true);
  oval(fins, -39, -10, 24, 17, 4); oval(fins, -39, 10, 24, 17, 4);
  oval(color, 0, 0, 64, 56);
  g.fillStyle(kind.belly).fillEllipse(5, 16, 42, 20);
  if (kind.extra === 'stripes') g.lineStyle(15, INK).lineBetween(-15, -19, -15, 19).lineStyle(9, 0xffffff).lineBetween(-15, -20, -15, 20);
  strokes(g, dark, 4, 1, [[-22, -12, -25, 2], [-13, -19, -17, -4]]);
  oval(0xffffff, 9, -10, 17, 24, 3.5); oval(0xffffff, 24, -9, 14, 21, 3.5);
  const small = mood === 'scared' ? 2.4 : 4.2;
  g.fillStyle(INK).fillEllipse(mood === 'silly' ? 6 : 12, mood === 'silly' ? -14 : -8, small * 2, small * 2.6);
  g.fillEllipse(mood === 'silly' ? 27 : 26, mood === 'silly' ? -4 : -7, small * 2, small * 2.6);
  if (mood === 'dreamy') { // half-closed eyes
    g.fillStyle(color).fillRect(-1, -24, 34, 13);
    g.lineStyle(3.5, INK).lineBetween(-1, -11, 17, -11).lineBetween(18, -10, 32, -10);
  }
  if (mood === 'proud') g.lineStyle(4, INK).lineBetween(2, -27, 13, -24).lineBetween(21, -22, 31, -25);
  if (kind.extra === 'whiskers') {
    for (const w of [[[28, 16], [40, 28], [36, 42]], [[34, 14], [50, 22], [54, 36]]]) g.lineStyle(4.5, INK).strokePoints(w.map(([x, y]) => ({ x, y })));
  }
  if (kind.extra === 'teeth') { // a big lower jaw
    oval(color, 26, 17, 30, 17, 3.5);
    g.fillStyle(INK).fillEllipse(27, 11, 28, 9).fillStyle(0xffffff);
    for (const x of [16, 23, 30, 37]) g.fillTriangle(x - 3.5, 14, x + 3.5, 14, x, 6);
  } else oval(0xff9fb0, 34, 11, 15, 20, 3.5);
  if (kind.extra !== 'teeth') g.fillStyle(INK).fillEllipse(36, 11, 6, mood === 'scared' ? 12 : 8);
  if (mood === 'silly') outlined(g)(0xff5d7a, 40, 19, 9, 13, 2.5);

  const wing = sketch(scene, { x: -4, y: 6 });
  for (const [x, y, w] of [[-13, -9, 28], [-16, 0, 28], [-13, 9, 24]]) outlined(wing)(0xfffdf2, x, y, w, 11, 3.5);
  wing.fillStyle(0xfffdf2).fillEllipse(-4, 0, 16, 22);
  root.add([g, wing]);
  root.wing = wing;
  return root.setScale(scale);
}

export function createSwimmingFish(scene, mood) {
  const root = scene.add.container(0, 0);
  const ring = sketch(scene);
  ring.lineStyle(5, 0xffffff, 0.75).strokeCircle(0, 0, 58);
  const fish = createFish(scene, 1.1, mood);
  root.add([ring, fish]);
  return { root, ring, fish };
}

// Small tired eyes under heavy lids.
function tiredEyes(g, y, eyes, lid) {
  if (eyes === 'open') {
    for (const x of [-14, 14]) { // half closed: it has seen it all
      g.fillStyle(0xf3e6cf).fillEllipse(x, y - 4, 12, 11);
      g.fillStyle(INK).fillCircle(x + 1, y - 2, 2.8);
      g.fillStyle(lid).fillRect(x - 7, y - 11, 14, 6);
      g.lineStyle(3.5, INK).lineBetween(x - 7, y - 5, x + 7, y - 5);
    }
  } else if (eyes === 'wide') {
    outlined(g)(0xf3e6cf, -14, y - 5, 13, 14, 2.5); outlined(g)(0xf3e6cf, 14, y - 5, 10, 11, 2.5);
    g.fillStyle(INK).fillCircle(-14, y - 5, 2).fillCircle(14, y - 5, 2);
  } else if (eyes === 'closed') {
    g.lineStyle(4, INK).lineBetween(-20, y - 4, -8, y - 3).lineBetween(8, y - 3, 20, y - 4);
  }
}

// The small animal of each map: its colours, and how to draw its head around
// (0, y), its body, its tail and its hands. All are about as big as a fish.
const SMALL = {
  // A flat, shaggy head and a wide, dark duck bill.
  platypus: {
    body: 0x8a5a3c, dark: 0x5f3d2a, belly: 0xcfa67a, feet: BILL, lid: 0x8a5a3c,
    face(g, y, eyes, mouth) {
      const oval = outlined(g), { body, dark } = this;
      oval(body, 0, y - 1, 54, 40, 4.5);
      strokes(g, dark, 3, 1, [[-6, y - 17, -8, y - 11], [1, y - 18, 0, y - 12], [8, y - 17, 8, y - 11], [-23, y + 1, -19, y + 6], [23, y + 1, 19, y + 6]]);
      tiredEyes(g, y, eyes, dark);
      if (mouth === 'open') { oval(BILL, 0, y + 21, 32, 11, 3.5); g.fillStyle(0xa83a48).fillEllipse(0, y + 18, 24, 8); }
      oval(BILL, 0, y + 11, 48, 16, 4);
      g.fillStyle(BILL_LIGHT).fillEllipse(0, y + 7, 32, 5);
      g.fillStyle(INK).fillEllipse(-6, y + 7, 4, 3).fillEllipse(6, y + 7, 4, 3);
    },
    // The little criss-cross tail.
    tail(g, x, y) {
      outlined(g)(this.dark, x, y, 32, 18, 4);
      strokes(g, INK, 2.5, 0.6, [[x - 7, y - 5, x + 1, y + 5], [x + 1, y - 5, x - 7, y + 5], [x + 7, y - 4, x + 11, y + 2]]);
    },
  },

  // Big ears, a pale face and a long curly tail.
  monkey: {
    body: 0x7a4a30, dark: 0x4f2e1c, belly: 0xd9a877, feet: 0xd9a877, lid: 0xc08a5c,
    face(g, y, eyes, mouth) {
      const oval = outlined(g), { body, dark, belly } = this;
      for (const x of [-29, 29]) { oval(body, x, y - 2, 17, 20, 4.5); g.fillStyle(belly).fillEllipse(x, y - 2, 8, 11); }
      oval(body, 0, y - 2, 52, 42, 4.5);
      strokes(g, dark, 4, 1, [[-6, y - 24, -2, y - 16], [2, y - 26, 2, y - 17], [9, y - 23, 5, y - 16]]);
      g.fillStyle(belly).fillEllipse(-12, y - 4, 25, 23).fillEllipse(12, y - 4, 25, 23);
      tiredEyes(g, y, eyes, this.lid);
      oval(belly, 0, y + 11, 38, 19, 4);
      g.fillStyle(INK).fillEllipse(-4, y + 6, 4, 3).fillEllipse(4, y + 6, 4, 3);
      if (mouth === 'open') g.fillEllipse(0, y + 14, 22, 9).fillStyle(0xffffff).fillRect(-7, y + 10, 14, 4);
      else g.lineStyle(3.5, INK).strokePoints([{ x: -11, y: y + 15 }, { x: 2, y: y + 13 }, { x: 11, y: y + 10 }]);
    },
    tail(g, x, y) {
      const way = x < 0 ? -1 : 1, curl = [[-14, 4], [4, 7], [16, 0], [17, -14], [7, -18], [3, -10]].map(([a, b]) => ({ x: x + a * way, y: y + b }));
      g.lineStyle(14, INK).strokePoints(curl).lineStyle(7, this.body).strokePoints(curl);
    },
  },

  // Thin, always on the lookout, with dark rings around its eyes.
  meerkat: {
    body: 0xd6a566, dark: 0x5c4030, belly: 0xf3dfb5, feet: 0x9a7048, lid: 0x5c4030,
    face(g, y, eyes, mouth) {
      const oval = outlined(g), { body, dark, belly } = this;
      for (const x of [-25, 25]) oval(dark, x, y - 9, 11, 12, 4);
      oval(body, 0, y - 3, 48, 42, 4.5);
      g.fillStyle(dark).fillEllipse(-14, y - 4, 20, 19).fillEllipse(14, y - 4, 20, 19);
      tiredEyes(g, y, eyes, dark);
      if (mouth === 'open') { oval(belly, 0, y + 18, 17, 13, 4); g.fillStyle(0xa83a48).fillEllipse(0, y + 18, 11, 8); }
      oval(belly, 0, y + 9, 24, 17, 4);
      g.fillStyle(INK).fillEllipse(0, y + 5, 12, 8);
      g.lineStyle(3, INK).lineBetween(0, y + 8, 0, y + 14);
      strokes(g, INK, 2, 0.8, [[-14, y + 10, -25, y + 8], [-14, y + 13, -24, y + 15], [14, y + 10, 25, y + 8], [14, y + 13, 24, y + 15]]);
    },
    tail(g, x, y) {
      const way = x < 0 ? -1 : 1, line = [[-14, 4], [4, 4], [18, -10]].map(([a, b]) => ({ x: x + a * way, y: y + b }));
      g.lineStyle(13, INK).strokePoints(line).lineStyle(6, this.body).strokePoints(line);
      outlined(g)(this.dark, x + 19 * way, y - 11, 9, 9, 3.5);
    },
  },

  // A wide shell, six thin legs and two big claws.
  crab: {
    body: 0xdd4f3a, dark: 0x9c2f24, belly: 0xf2946c, feet: 0x9c2f24, lid: 0x9c2f24,
    face(g, y, eyes, mouth) {
      const oval = outlined(g), { body, dark, belly } = this;
      for (const x of [-14, 14]) oval(body, x, y - 11, 17, 18, 4.5);
      oval(body, 0, y + 3, 64, 36, 4.5);
      for (const x of [-14, 14]) g.fillStyle(body).fillEllipse(x, y - 9, 17, 18);
      tiredEyes(g, y - 3, eyes, dark);
      g.fillStyle(belly).fillEllipse(0, y + 13, 36, 12);
      g.fillStyle(dark).fillCircle(-25, y + 2, 3).fillCircle(25, y + 3, 3).fillCircle(-21, y + 10, 2).fillCircle(22, y - 4, 2);
      if (mouth === 'open') { g.fillStyle(INK).fillEllipse(0, y + 12, 22, 12).fillStyle(0xffffff).fillTriangle(-7, y + 7, -1, y + 7, -4, y + 13).fillTriangle(1, y + 7, 7, y + 7, 4, y + 13); }
      else g.lineStyle(3.5, INK).strokePoints([{ x: -10, y: y + 14 }, { x: 0, y: y + 11 }, { x: 10, y: y + 14 }]);
    },
    tail() {},
    under(g, y) {
      for (const way of [-1, 1]) for (const [a, b, c, d] of [[34, -9, 41, 4], [35, 0, 40, 13], [29, 8, 32, 21]]) {
        const leg = [[14, 0], [a, b], [c, d]].map(([p, q]) => ({ x: p * way, y: y + q }));
        g.lineStyle(11, INK).strokePoints(leg).lineStyle(5, this.body).strokePoints(leg);
      }
    },
    hand(g, x, y) {
      const way = x < 0 ? -1 : 1;
      outlined(g)(this.body, x, y, 21, 24, 4.5);
      const gap = [[x - 5 * way, y - 17], [x, y - 1], [x + 6 * way, y - 16]].map(([a, b]) => ({ x: a, y: b }));
      g.fillStyle(INK).fillPoints(gap, true);
    },
  },
};
const small = () => SMALL[theme.small];
const smallFace = (g, y, { eyes = 'open', mouth = 'smile' } = {}) => small().face(g, y, eyes, mouth);
const tailOn = (g, x, y) => small().tail(g, x, y);

function shades(g, y) {
  g.fillStyle(INK).fillRoundedRect(-26, y - 13, 23, 16, 6).fillRoundedRect(3, y - 13, 23, 16, 6);
  g.lineStyle(5, INK).lineBetween(-26, y - 10, 26, y - 10);
  g.fillStyle(0xffffff).fillEllipse(-19, y - 8, 6, 4).fillEllipse(10, y - 8, 6, 4);
}

// Floats on its back: tummy and toes up.
export function createSwimmer(scene, mood) {
  const { body, belly, feet } = small();
  const root = scene.add.container(0, 0), g = sketch(scene), oval = outlined(g);
  g.fillStyle(theme.halo, 0.45).fillEllipse(0, 14, 104, 78);
  if (mood === 'fancy') { // lies in a swimming ring
    oval(0xff6fae, 0, 18, 78, 58);
    for (const [x, y] of [[-32, 8], [32, 8], [-28, 34], [28, 34]]) g.fillStyle(0xffffff).fillEllipse(x, y, 10, 15);
  }
  tailOn(g, 25, 30);
  small().under?.(g, 26);
  oval(body, 0, 17, 52, 42, 4.5);
  g.fillStyle(belly).fillEllipse(0, 18, 32, 28);
  oval(feet, -11, 38, 15, 13, 3.5); oval(feet, 11, 38, 15, 13, 3.5); // toes
  if (mood === 'sleepy') { // a little blanket
    const blanket = [{ x: -26, y: 10 }, { x: 26, y: 10 }, { x: 23, y: 34 }, { x: -23, y: 34 }];
    g.fillStyle(0x6aa8f0).fillPoints(blanket, true).lineStyle(4, INK).strokePoints(blanket, true, true);
    g.fillStyle(0xffffff);
    for (const [x, y] of [[-14, 18], [2, 25], [15, 17]]) g.fillCircle(x, y, 3);
  }
  smallFace(g, -15, { eyes: { cool: 'none', nervous: 'wide', sleepy: 'closed', fancy: 'closed' }[mood] });
  if (mood === 'cool') shades(g, -15);
  oval(body, -15, 12, 12, 16, 3.5); oval(body, 15, 12, 12, 16, 3.5); // paws on its tummy
  if (mood === 'fancy') { // tea
    oval(0xffffff, 2, 17, 19, 15, 3.5); g.fillStyle(0xb9773f).fillEllipse(2, 15, 12, 6);
  }
  root.add(g);
  return { root };
}

// Stands on the snow and cheers. In every group there is a loud one with a
// megaphone, a dancer with pompoms, and one that keeps falling asleep.
export const FAN_MOODS = ['loud', 'dancer', 'dozer'];
export function createFan(scene, number) {
  const { body, belly, feet, lid } = small();
  const mood = FAN_MOODS[number % 3], group = Math.floor(number / 3);
  const color = [0xff5d4d, 0x3fc463, 0x3d9bf2, 0x8a5cf0, 0xff6fae][(group + number) % 5];
  const root = scene.add.container(0, 0), g = sketch(scene), oval = outlined(g);
  const shadow = sketch(scene).fillStyle(theme.shade).fillEllipse(0, 42, 66, 16);
  const tail = sketch(scene, { x: 14, y: 32 });
  tailOn(tail, 15, 3);
  oval(feet, -11, 40, 18, 10, 3.5); oval(feet, 11, 40, 18, 10, 3.5);
  small().under?.(g, 28);
  oval(body, 0, 22, 50, 42, 4.5);
  g.fillStyle(belly).fillEllipse(0, 24, 28, 28);
  smallFace(g, -15, { mouth: mood === 'loud' ? 'open' : 'smile' });
  if (mood === 'dancer') { // headband
    g.fillStyle(INK).fillRoundedRect(-25, -37, 50, 14, 5).fillStyle(color).fillRoundedRect(-22, -34, 44, 8, 3);
  }
  if (mood === 'loud') { oval(color, 0, -36, 36, 16, 4); oval(color, 17, -31, 22, 6, 3.5); } // cap

  const lids = sketch(scene).setVisible(false);
  if (mood === 'dozer') {
    lids.fillStyle(lid).fillCircle(-15, -19, 9).fillCircle(15, -19, 9).lineStyle(4, INK);
    for (const x of [-15, 15]) lids.strokePoints([{ x: x - 6, y: -20 }, { x, y: -16 }, { x: x + 6, y: -20 }]);
  }

  const arms = [-1, 1].map((sign) => {
    const arm = sketch(scene, { x: sign * 20, y: 15 });
    if (mood === 'dozer' && sign < 0) {
      arm.lineStyle(5, INK).lineBetween(sign * 15, -14, sign * 17, -62);
      const cloth = [{ x: sign * 17, y: -62 }, { x: sign * 46, y: -51 }, { x: sign * 17, y: -40 }];
      arm.fillStyle(color).fillPoints(cloth, true).lineStyle(4, INK).strokePoints(cloth, true, true);
    }
    arm.lineStyle(15, INK).lineBetween(0, 0, sign * 16, -15);
    arm.lineStyle(8, body).lineBetween(0, 0, sign * 16, -15);
    small().hand?.(arm, sign * 19, -21);
    if (mood === 'dancer') outlined(arm)(color, sign * 19, -22, 23, 23, 4);
    if (mood === 'loud' && sign > 0) {
      const horn = [{ x: 10, y: -19 }, { x: 38, y: -38 }, { x: 44, y: -14 }, { x: 13, y: -11 }];
      arm.fillStyle(0xffffff).fillPoints(horn, true).lineStyle(4, INK).strokePoints(horn, true, true);
      arm.lineStyle(5, color).lineBetween(34, -33, 38, -18);
    }
    return arm;
  });
  root.add([shadow, tail, ...arms, g, lids]);
  return { root, arms, tail, lids, mood };
}

// Lives on the island in the lake, with a bucket full of fish. "arm" holds the
// next one, and swings back while it is aiming.
export function createThrower(scene) {
  const { body, belly, feet } = small();
  const root = scene.add.container(0, 0), g = sketch(scene), oval = outlined(g);
  g.fillStyle(theme.shade).fillEllipse(-4, 43, 130, 24);
  tailOn(g, -28, 32);
  oval(feet, -11, 40, 18, 10, 3.5); oval(feet, 11, 40, 18, 10, 3.5);
  small().under?.(g, 28);
  oval(body, 0, 22, 50, 42, 4.5);
  g.fillStyle(belly).fillEllipse(0, 24, 28, 28);
  smallFace(g, -15, { mouth: 'open' });
  // A pirate scarf, and naughty eyebrows.
  const scarf = [[-29, -20], [-24, -36], [0, -42], [24, -36], [29, -20], [0, -27]].map(([x, y]) => ({ x, y }));
  g.fillStyle(0xe8433f).fillPoints(scarf, true).lineStyle(4, INK).strokePoints(scarf, true, true);
  g.fillStyle(0xffffff).fillCircle(-12, -31, 3).fillCircle(1, -34, 3).fillCircle(13, -31, 3);
  g.lineStyle(4, INK).lineBetween(-22, -29, -9, -25).lineBetween(22, -29, 9, -25);
  const pile = [createFish(scene, 0.5, 'dreamy'), createFish(scene, 0.5, 'silly'), createFish(scene, 0.5, 'scared')];
  pile.forEach((fish, i) => fish.setPosition(48 + i * 13, 8 - (i % 2) * 9).setRotation(-1.2 + i * 0.4));
  const bucket = sketch(scene), sides = [[38, 12], [84, 12], [78, 46], [44, 46]].map(([x, y]) => ({ x, y }));
  bucket.fillStyle(0x6aa8f0).fillPoints(sides, true).lineStyle(5, INK).strokePoints(sides, true, true);
  const arm = scene.add.container(-19, 12), limb = sketch(scene), fish = createFish(scene, 0.8).setPosition(-34, -30);
  limb.lineStyle(15, INK).lineBetween(0, 0, -24, -18).lineStyle(8, body).lineBetween(0, 0, -24, -18);
  small().hand?.(limb, -27, -22);
  arm.add([limb, fish]);
  root.add([g, ...pile, bucket, arm]);
  return { root, arm, fish };
}

// The guide wears a ranger hat and holds up a big arrow. One of them stands on
// the snow, and "swims" is the one that comes to help when you are lost.
export function createGuide(scene, swims = false) {
  const { body, belly, feet } = small();
  const root = scene.add.container(0, 0), g = sketch(scene), oval = outlined(g);
  if (swims) g.fillStyle(0xffffff, 0.7).fillEllipse(0, 34, 92, 34).fillStyle(theme.halo).fillEllipse(0, 34, 78, 24);
  else {
    g.fillStyle(theme.shade).fillEllipse(0, 42, 66, 16);
    tailOn(g, 28, 34);
    oval(feet, -11, 40, 18, 10, 3.5); oval(feet, 11, 40, 18, 10, 3.5);
  }
  oval(body, 0, swims ? 17 : 21, 42, swims ? 32 : 40, 4.5);
  g.fillStyle(0x3fc463).fillRoundedRect(-17, 10, 34, 20, 7).lineStyle(3.5, INK).strokeRoundedRect(-17, 10, 34, 20, 7); // vest
  smallFace(g, -15, { mouth: 'open' });
  oval(0x3fc463, 0, -34, 60, 11, 4); oval(0x3fc463, 0, -41, 32, 17, 4);
  g.fillStyle(0xffd23f).fillRect(-15, -39, 30, 5);
  g.lineStyle(15, INK).lineBetween(-19, 16, -31, -4).lineBetween(19, 16, 31, -4);
  g.lineStyle(8, body).lineBetween(-19, 16, -31, -4).lineBetween(19, 16, 31, -4);
  small().hand?.(g, -32, -8); small().hand?.(g, 32, -8);
  g.lineStyle(7, INK).lineBetween(-31, -4, -14, -78).lineBetween(31, -4, 14, -78);

  const sign = sketch(scene, { x: 0, y: -96 }); // points to the right
  const arrow = [[-56, -17], [10, -17], [10, -37], [60, 0], [10, 37], [10, 17], [-56, 17]].map(([x, y]) => ({ x, y }));
  sign.fillStyle(0xffd23f).fillPoints(arrow, true).lineStyle(8, INK).strokePoints(arrow, true, true);
  root.add([g, sign]);
  return { root, sign };
}

// Things to wear, drawn at the place where they sit on a duck.
const DRAW = {
  hat(g) {
    const top = [{ x: -19, y: -48 }, { x: -16, y: -84 }, { x: 16, y: -84 }, { x: 19, y: -48 }];
    g.fillStyle(0x3b4468).fillPoints(top, true).lineStyle(5, INK).strokePoints(top, true, true);
    const band = [{ x: -18, y: -50 }, { x: -17, y: -60 }, { x: 17, y: -60 }, { x: 18, y: -50 }];
    g.fillStyle(0xff3b4e).fillPoints(band, true);
    outlined(g)(0x3b4468, 0, -47, 58, 8, 4);
  },
  glasses(g) {
    g.lineStyle(5, INK).lineBetween(-28, -20, 28, -20);
    for (const x of [-11, 11]) {
      g.fillStyle(0xffd23f).fillRoundedRect(x - 12, -29, 24, 21, 7);
      g.fillStyle(INK).fillRoundedRect(x - 9, -26, 18, 15, 5);
      g.fillStyle(0xffffff).fillEllipse(x - 3, -22, 6, 4);
    }
  },
  boots(g) {
    for (const sign of [-1, 1]) {
      const boot = [[4, 24], [23, 24], [24, 36], [34, 39], [33, 49], [4, 49]].map(([x, y]) => ({ x: sign * x, y }));
      g.fillStyle(0xe8433f).fillPoints(boot, true).lineStyle(5, INK).strokePoints(boot, true, true);
      g.lineStyle(5, 0xffffff).lineBetween(sign * 6, 28, sign * 21, 28);
    }
  },
};
const MIDDLE = { hat: 65, glasses: 19, boots: -37 };

export const createWear = (scene, kind) => { const g = sketch(scene); DRAW[kind](g); return g; };

// The same thing, bobbing in the water until somebody picks it up.
export function createItem(scene, kind) {
  const root = scene.add.container(0, 0), ring = sketch(scene);
  ring.fillStyle(0xffffff, 0.35).fillCircle(0, 0, 52).lineStyle(5, 0xffd23f).strokeCircle(0, 0, 52);
  root.add([ring, createWear(scene, kind).setPosition(0, MIDDLE[kind])]);
  return { root, ring };
}

// Shows what the fish would hit.
export function createAim(scene) {
  const g = sketch(scene);
  for (const [width, color] of [[15, INK], [7, 0xffd23f]]) {
    g.lineStyle(width, color);
    for (let i = 0; i < 4; i++) {
      const line = [];
      for (let k = 0; k <= 6; k++) { const a = i * Math.PI / 2 + 0.3 + k * 0.16; line.push({ x: Math.cos(a) * 74, y: Math.sin(a) * 74 }); }
      g.strokePoints(line);
    }
  }
  return g;
}
