// The bridge that carries the river over itself. All bands lie next to each
// other and never overlap, so the whole bridge can be made see-through while
// your own float is below it.
import { BRIDGE } from '/shared/map.js';
import { COLORS } from '/art.js';
import { shake, sketch } from '/pencil.js';
import { theme } from '/themes.js';

export function drawBridge(scene, track) {
  const root = scene.add.container(0, 0);
  if (!track.crossing) return root;
  const { water, bridge: [WOOD, LIGHT, EDGE] } = theme;
  // From the middle to the outside: distance to the edge of the water, colour.
  const BANDS = [[-110, water[2]], [-42, water[1]], [0, water[0]], [9, COLORS.ink], [20, EDGE], [54, WOOD], [64, COLORS.ink]];
  const path = track.points.filter(p => Math.abs(p.over) <= BRIDGE).sort((a, b) => a.over - b.over);
  const edge = (reach, i) => { // a line along the bridge, a bit crooked
    return path.map((p, k) => {
      const d = i * (p.w + reach + (reach >= 0 ? shake(k, reach, i) * 2 : 0));
      return { x: p.x + Math.cos(p.angle) * d, y: p.y + Math.sin(p.angle) * d };
    });
  };
  const g = scene.add.graphics();
  const band = (a, b, color, alpha = 1) => {
    g.fillStyle(color, alpha);
    for (let k = 0; k < a.length - 1; k++) {
      g.fillTriangle(a[k].x, a[k].y, a[k + 1].x, a[k + 1].y, b[k].x, b[k].y);
      g.fillTriangle(b[k].x, b[k].y, a[k + 1].x, a[k + 1].y, b[k + 1].x, b[k + 1].y);
    }
  };
  band(edge(BANDS[0][0], -1), edge(BANDS[0][0], 1), BANDS[0][1]);
  for (const side of [-1, 1]) {
    for (let n = 1; n < BANDS.length; n++) band(edge(BANDS[n - 1][0], side), edge(BANDS[n][0], side), BANDS[n][1]);
    band(edge(64, side), edge(100, side), COLORS.ink, 0.2); // shadow on the river below
  }
  root.add(g);

  path.forEach((p, k) => {
    const at = d => ({ x: p.x + Math.cos(p.angle) * d, y: p.y + Math.sin(p.angle) * d });
    for (const side of [-1, 1]) {
      const plank = sketch(scene, at(side * (p.w + 37))).setRotation(p.angle);
      plank.lineStyle(4, COLORS.ink).lineBetween(-15, 0, 15, 0);
      if (k % 5 === 1) { // a post with a snowy top
        plank.fillStyle(COLORS.ink).fillRoundedRect(-24, -24, 48, 48, 12).fillStyle(LIGHT).fillRoundedRect(-18, -18, 36, 36, 8);
        plank.fillStyle(0xffffff).fillEllipse(0, 0, 25, 25);
      }
      root.add(plank);
    }
    if (k % 5 === 2) {
      const arrow = sketch(scene, at(0)).setRotation(p.angle);
      arrow.lineStyle(11, 0xffffff, 0.4).strokePoints([{ x: -38, y: 23 }, { x: 0, y: -15 }, { x: 38, y: 23 }]);
      root.add(arrow);
    }
  });
  return root;
}
