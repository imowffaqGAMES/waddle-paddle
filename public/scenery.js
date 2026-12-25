// What grows and stands on the banks of each map. Every drawing is about 110
// wide and stands on y = 30.
import { drawCrate, drawIgloo, drawRock, drawTree, polygon } from '/art.js';
import { strokes } from '/pencil.js';

const INK = 0x1b2036;
const oval = (g, color, x, y, w, h, line = 6) => g.fillStyle(INK).fillEllipse(x, y, w + line * 2, h + line * 2).fillStyle(color).fillEllipse(x, y, w, h);
const leaf = (g, color, x, y, angle, length, width) => {
  const at = (along, side) => [x + Math.cos(angle) * along - Math.sin(angle) * side, y + Math.sin(angle) * along + Math.cos(angle) * side];
  polygon(g, color, [at(0, 0), at(length * 0.35, -width), at(length * 0.75, -width * 0.7), at(length, 0), at(length * 0.75, width * 0.7), at(length * 0.35, width)], 5);
};

// ---------- jungle ----------
function bigTree(g) {
  polygon(g, 0x7a4d2e, [[-13, -30], [13, -30], [12, 14], [26, 32], [-26, 32], [-12, 14]]);
  for (const [x, y, w, h] of [[-34, -44, 60, 48], [34, -46, 58, 46], [0, -78, 78, 56]]) g.fillStyle(INK).fillEllipse(x, y, w + 12, h + 12);
  for (const [x, y, w, h, c] of [[-34, -44, 60, 48, 0x2f8f4a], [34, -46, 58, 46, 0x2f8f4a], [0, -78, 78, 56, 0x43ad58], [0, -50, 60, 34, 0x379c50]]) g.fillStyle(c).fillEllipse(x, y, w, h);
  strokes(g, 0x1f6e38, 5, 1, [[-44, -42, -36, -34], [28, -40, 38, -46], [-14, -84, -4, -76], [10, -92, 22, -86]]);
  strokes(g, 0x2f8f4a, 5, 1, [[-46, -22, -46, 4], [44, -24, 44, -4]]); // hanging vines
}
function fern(g) {
  for (const [a, c] of [[-2.75, 0x3aa152], [-0.4, 0x3aa152], [-2.2, 0x4dbb60], [-0.95, 0x4dbb60], [-1.57, 0x62cc6c]]) leaf(g, c, 0, 26, a, 62, 12);
}
function flower(g) {
  leaf(g, 0x3aa152, 0, 28, -2.7, 42, 10); leaf(g, 0x3aa152, 0, 28, -0.45, 42, 10);
  g.lineStyle(11, INK).lineBetween(0, 28, 0, -14).lineStyle(5, 0x3aa152).lineBetween(0, 28, 0, -14);
  for (let k = 0; k < 5; k++) { const a = k * 1.257 - 1.57; oval(g, 0xff6fae, Math.cos(a) * 19, -22 + Math.sin(a) * 19, 22, 22, 5); }
  oval(g, 0xffd23f, 0, -22, 17, 17, 4);
}
function statue(g) {
  polygon(g, 0x8f9a86, [[-44, 32], [-40, 12], [40, 12], [44, 32]]);
  polygon(g, 0xa9b49d, [[-32, 12], [-34, -52], [-22, -68], [22, -68], [34, -52], [32, 12]]);
  g.fillStyle(INK).fillRect(-22, -40, 15, 9).fillRect(7, -40, 15, 9).fillRect(-14, -8, 28, 8);
  g.lineStyle(5, INK).lineBetween(-27, -49, -5, -44).lineBetween(27, -49, 5, -44).lineBetween(0, -36, 0, -20);
  g.fillStyle(0x5fb552).fillEllipse(-20, -66, 28, 12).fillEllipse(26, 10, 24, 10);
}

// ---------- desert ----------
function cactus(g) {
  const arm = (w, color) => {
    g.lineStyle(w, color).strokePoints([{ x: 0, y: 28 }, { x: 0, y: -68 }]);
    g.strokePoints([{ x: 0, y: -8 }, { x: -32, y: -12 }, { x: -34, y: -44 }]).strokePoints([{ x: 0, y: -22 }, { x: 30, y: -26 }, { x: 32, y: -54 }]);
    g.fillStyle(color);
    for (const [x, y] of [[0, -68], [-34, -44], [32, -54], [-33, -12], [31, -26]]) g.fillCircle(x, y, w / 2);
  };
  arm(34, INK); arm(22, 0x4fa65a);
  strokes(g, 0x2f7a40, 4, 1, [[-4, -58, -4, -44], [5, -34, 5, -20], [-4, -2, -4, 14], [-34, -38, -34, -28], [32, -48, 32, -38]]);
  oval(g, 0xff6fae, 0, -84, 15, 11, 4);
}
function mesa(g) {
  polygon(g, 0xd07a45, [[-58, 30], [-46, -8], [-38, -46], [30, -50], [42, -12], [58, 30]]);
  polygon(g, 0xb05f35, [[12, 27], [16, -47], [28, -47], [40, -11], [54, 27]], 0);
  polygon(g, 0xeeb072, [[-43, -24], [-37, -43], [28, -47], [31, -34], [4, -28]], 0);
  strokes(g, 0xb05f35, 5, 1, [[-46, 2, -8, -2], [-50, 16, -14, 12]]);
}
function pyramid(g) {
  polygon(g, 0xf0bd62, [[-62, 30], [0, -72], [62, 30]]);
  polygon(g, 0xcf9440, [[4, -64], [59, 27], [18, 27]], 0);
  strokes(g, 0xb98035, 4, 1, [[-30, -14, -6, -14], [-44, 8, -12, 8], [-20, -32, -4, -32], [-26, 20, 6, 20]]);
  polygon(g, INK, [[-14, 30], [-10, 8], [6, 8], [10, 30]], 0);
}
function pot(g) {
  oval(g, 0xc9653f, 0, 0, 62, 56); polygon(g, 0xc9653f, [[-17, -26], [-22, -46], [22, -46], [17, -26]]);
  g.lineStyle(6, 0xf6d794).strokePoints([-26, -13, 0, 13, 26].map((x, i) => ({ x, y: i % 2 ? -8 : 2 })));
  leaf(g, 0x4fa65a, 0, -48, -2.1, 34, 8); leaf(g, 0x4fa65a, 0, -48, -1, 34, 8);
}

// ---------- sea ----------
export function drawPalm(g) {
  const bend = [[-2, 30], [-6, 4], [-2, -26], [10, -56]].map(([x, y]) => ({ x, y }));
  g.lineStyle(27, INK).strokePoints(bend).lineStyle(16, 0xb07b4a).strokePoints(bend);
  strokes(g, 0x7a4d2e, 4, 1, [[-13, 12, 2, 10], [-13, -8, 3, -10], [-8, -28, 7, -32]]);
  for (const [a, c] of [[-3.3, 0x3aa152], [0.2, 0x3aa152], [-2.6, 0x4dbb60], [-0.5, 0x4dbb60], [-1.57, 0x62cc6c]]) leaf(g, c, 10, -58, a, 60, 11);
  oval(g, 0x7a4d2e, 2, -52, 14, 14, 4); oval(g, 0x7a4d2e, 20, -50, 14, 14, 4);
}
function umbrella(g) {
  polygon(g, 0x3d9bf2, [[-56, 32], [-40, 18], [44, 18], [56, 32]]);
  g.lineStyle(12, INK).lineBetween(0, 26, 6, -60).lineStyle(5, 0xffffff).lineBetween(0, 26, 6, -60);
  const top = []; for (let i = 0; i <= 12; i++) top.push([6 - Math.cos(i / 12 * Math.PI) * 58, -28 - Math.sin(i / 12 * Math.PI) * 48]);
  polygon(g, 0xff5d4d, top);
  polygon(g, 0xffffff, [[-26, -30], [-16, -62], [0, -74], [-4, -30]], 0); polygon(g, 0xffffff, [[16, -30], [12, -74], [28, -62], [40, -30]], 0);
  g.lineStyle(6, INK).lineBetween(-52, -28, 64, -28);
}
function chest(g) {
  drawCrate(g);
  polygon(g, 0xa9662a, [[-38, -30], [-30, -56], [30, -56], [38, -30]]);
  for (const [x, y] of [[-20, -33], [-4, -37], [12, -33], [24, -36]]) oval(g, 0xffd23f, x, y, 13, 11, 3.5);
  g.fillStyle(INK).fillCircle(0, -8, 9).fillStyle(0xffd23f).fillCircle(0, -8, 5);
}
function shell(g) {
  const fan = []; for (let i = 0; i <= 8; i++) { const a = Math.PI + i / 8 * Math.PI, r = i % 2 ? 46 : 40; fan.push([Math.cos(a) * r, 8 + Math.sin(a) * r]); }
  polygon(g, 0xffb3a0, [[-14, 30], ...fan, [14, 30]]);
  strokes(g, 0xd97a72, 5, 1, [[-6, 22, -26, -8], [0, 20, 0, -22], [6, 22, 26, -8]]);
}

// How common each thing is: the numbers go up to 1.
export const SHORES = {
  ice: [[0.55, drawTree], [0.85, drawRock], [0.93, drawIgloo], [1, drawCrate]],
  jungle: [[0.58, bigTree], [0.8, fern], [0.93, flower], [1, statue]],
  desert: [[0.45, cactus], [0.78, mesa], [0.89, pyramid], [1, pot]],
  sea: [[0.6, drawPalm], [0.78, shell], [0.92, umbrella], [1, chest]],
};
