// The big animals in the river: everything except their eyes, mouth and hat,
// which art.js adds. The eyes are always at (-19, -12) and (19, -12).
import { strokes } from '/pencil.js';

const INK = 0x1b2036, WHITE = 0xffffff;
const oval = (g, color, x, y, w, h, line = 6) => g.fillStyle(INK).fillEllipse(x, y, w + line * 2, h + line * 2).fillStyle(color).fillEllipse(x, y, w, h);
const shape = (g, color, list, line = 6) => {
  const points = list.map(([x, y]) => ({ x, y }));
  g.fillStyle(color).fillPoints(points, true).lineStyle(line, INK).strokePoints(points, true, true);
};
const both = draw => { draw(-1); draw(1); };

export const BEASTS = {
  bear(g, mood) {
    const fur = { grumpy: 0xf0e2cf, silly: 0xf4fbff, sleepy: 0xf3f0fb }[mood] ?? 0xfffaf0, shade = mood === 'grumpy' ? 0xcbb9a6 : 0xd8d3dc;
    // Paws, shoulders, ears and head: ink shapes first give the outline.
    g.fillStyle(INK).fillEllipse(0, 26, 104, 54).fillCircle(-30, -34, 17).fillCircle(30, -34, 17);
    g.fillStyle(shade).fillEllipse(0, 26, 92, 42);
    g.fillStyle(fur).fillCircle(-30, -34, 11).fillCircle(30, -34, 11);
    g.fillStyle(0xf2a7b5).fillCircle(-30, -33, 6).fillCircle(30, -33, 6);
    if (mood === 'shy') scarf(g);
    g.fillStyle(INK).fillEllipse(0, -4, 94, 82);
    g.fillStyle(shade).fillEllipse(0, -4, 82, 70);
    g.fillStyle(fur).fillEllipse(0, -8, 82, 62);
    g.fillStyle(INK).fillEllipse(-41, 34, 34, 28).fillEllipse(41, 34, 34, 28);
    g.fillStyle(fur).fillEllipse(-41, 34, 24, 18).fillEllipse(41, 34, 24, 18);
    strokes(g, shade, 4, 1, [[-34, 2, -28, 10], [-27, 6, -22, 13], [34, 2, 28, 10], [27, 6, 22, 13], [-5, -36, -3, -28], [5, -36, 4, -29]]);
    g.fillStyle(0xe6e0ea).fillEllipse(0, 9, 40, 28);
    g.fillStyle(INK).fillEllipse(0, 1, 19, 12);
    return fur;
  },

  // Round and heavy, with a huge snout and two crooked teeth.
  hippo(g, mood) {
    const fur = { grumpy: 0x82728f, silly: 0xb295c4, sleepy: 0x9c93b5 }[mood] ?? 0x9b87ab, shade = 0x75647f, snout = 0xc4a5bd;
    oval(g, shade, 0, 27, 104, 42);
    both(s => { oval(g, fur, s * 31, -36, 19, 20); g.fillStyle(0xe59ab0).fillEllipse(s * 31, -35, 9, 11); });
    if (mood === 'shy') scarf(g);
    oval(g, fur, 0, -10, 80, 60);
    strokes(g, shade, 4, 1, [[-8, -36, -3, -31], [8, -36, 3, -31], [-37, -10, -33, -2], [37, -10, 33, -2]]);
    both(s => shape(g, 0xfff3d6, [[s * 17, 30], [s * 26, 29], [s * 23, 43]], 4));
    oval(g, snout, 0, 15, 84, 36);
    both(s => g.fillStyle(INK).fillEllipse(s * 24, 6, 11, 8));
    strokes(g, 0xa3829d, 3.5, 1, [[-34, 18, -29, 22], [34, 18, 29, 22]]);
    return fur;
  },

  // Bumpy eyes, a long flat snout and far too many teeth.
  croc(g, mood) {
    const fur = { grumpy: 0x6d8a3c, silly: 0x9cc255, sleepy: 0x7fa377 }[mood] ?? 0x86a94a, shade = 0x5b7532;
    for (const [x, y] of [[-24, -34], [-8, -43], [8, -43], [24, -34]]) shape(g, shade, [[x - 9, y + 10], [x, y - 9], [x + 9, y + 10]], 5);
    oval(g, shade, 0, 24, 100, 38);
    if (mood === 'shy') scarf(g);
    both(s => oval(g, fur, s * 19, -15, 28, 28));
    oval(g, fur, 0, -5, 76, 44);
    both(s => g.fillStyle(fur).fillEllipse(s * 19, -15, 28, 28));
    both(s => { for (const [x, y] of [[30, 11], [28, 23], [20, 35]]) shape(g, WHITE, [[s * (x - 6), y - 5], [s * (x + 7), y + 2], [s * (x - 5), y + 7]], 3.5); });
    oval(g, fur, 0, 17, 50, 42);
    both(s => g.fillStyle(INK).fillEllipse(s * 9, 4, 8, 6));
    strokes(g, shade, 4, 1, [[-6, -27, 0, -23], [6, -27, 0, -23], [-32, -2, -27, 3], [32, -2, 27, 3]]);
    both(s => oval(g, fur, s * 45, 34, 20, 15, 5));
    return fur;
  },

  // A tall fin, gills, and a white face with room for a big mouth.
  shark(g, mood) {
    const fur = { grumpy: 0x5f7690, silly: 0x86b4d8, sleepy: 0x8d9cb8 }[mood] ?? 0x7896b3, shade = 0x546b85;
    shape(g, shade, [[-17, -32], [-4, -62], [20, -78], [15, -52], [22, -32]]);
    both(s => shape(g, shade, [[s * 28, 12], [s * 70, 32], [s * 60, 42], [s * 26, 38]]));
    oval(g, shade, 0, 24, 78, 38);
    if (mood === 'shy') scarf(g);
    shape(g, fur, [[-43, 4], [-36, -22], [-19, -38], [0, -45], [19, -38], [36, -22], [43, 4], [34, 26], [16, 37], [-16, 37], [-34, 26]]);
    g.fillStyle(0xf7fbff).fillEllipse(0, 18, 64, 34);
    both(s => g.fillStyle(INK).fillEllipse(s * 6, -1, 5, 4));
    strokes(g, shade, 4, 1, [[-38, 0, -34, 9], [-34, -3, -30, 6], [38, 0, 34, 9], [34, -3, 30, 6]]);
    return fur;
  },
};

function scarf(g) {
  g.fillStyle(INK).fillEllipse(0, 32, 88, 32).fillStyle(0x3d7bf2).fillEllipse(0, 32, 77, 21);
}
