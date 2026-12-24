// Makes drawings look hand-made. A normal drawing surface gets the same
// commands as always (circle, rectangle, line...), but every shape comes out a
// bit crooked, and dark outlines get a second, thinner sketch line.
const INK = 0x1b2036;
let made = 0;

// Repeatable "random" number from -1 to 1.
export function shake(a, b = 0, c = 0) {
  const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
}

// A crooked circle or oval. Shapes with the same middle are crooked in the same
// way, so an outline fits around its filling.
export function blob(x, y, rx, ry, seed, extra = 0) {
  const r = Math.max(rx, ry), points = [];
  const count = Math.round(Math.min(44, Math.max(9, r * 0.55)));
  const p1 = shake(seed, x, y) * 3, p2 = shake(seed + 1, x, y) * 3;
  const jitter = Math.min(1.5, r * 0.04);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const bend = 1 + 0.035 * Math.sin(a * 2 + p1) + 0.026 * Math.sin(a * 3 + p2 + extra * 0.25);
    const j = shake(seed + extra, i, r) * jitter;
    points.push({ x: x + Math.cos(a) * (rx * bend + j), y: y + Math.sin(a) * (ry * bend + j) });
  }
  return points;
}

// Bends straight edges a little. The same edge always bends the same way, so
// neighbouring shapes still fit together.
function crooked(points, closed, seed, extra) {
  const corner = p => ({
    x: p.x + shake(seed + extra, p.x, p.y) * 1.5,
    y: p.y + shake(seed + extra + 5, p.x, p.y) * 1.5,
  });
  const result = [];
  points.forEach((p, i) => {
    if (i === points.length - 1 && !closed) { result.push(corner(p)); return; }
    let a = p, b = points[(i + 1) % points.length];
    const flip = a.x > b.x || (a.x === b.x && a.y > b.y);
    if (flip) [a, b] = [b, a];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const parts = Math.min(7, Math.max(1, Math.round(length / 24)));
    const nx = -(b.y - a.y) / (length || 1), ny = (b.x - a.x) / (length || 1);
    const size = Math.min(2.6, length * 0.035);
    const from = corner(a), to = corner(b), edge = [from];
    for (let k = 1; k < parts; k++) {
      const off = shake(seed + extra + k, a.x + b.x, a.y + b.y) * size;
      edge.push({ x: from.x + (to.x - from.x) * k / parts + nx * off, y: from.y + (to.y - from.y) * k / parts + ny * off });
    }
    edge.push(to);
    if (flip) edge.reverse();
    result.push(...edge.slice(0, -1));
  });
  return result;
}

function roundedCorners(x, y, w, h, radius) {
  const r = Math.min(radius, w / 2, h / 2), points = [];
  const corners = [[x + w - r, y + r, -90], [x + w - r, y + h - r, 0], [x + r, y + h - r, 90], [x + r, y + r, 180]];
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= 5; i++) {
      const a = (start + i * 18) * Math.PI / 180;
      points.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
  }
  return points;
}

export function pencil(g) {
  const seed = ++made % 1000;
  const fill = g.fillPoints.bind(g), stroke = g.strokePoints.bind(g);
  const setFill = g.fillStyle.bind(g), setLine = g.lineStyle.bind(g);
  let color = 0, line = { width: 1, color: 0, alpha: 1 };

  const sketchLine = (points, closed, width) => {
    setLine(width, INK, 0.85);
    stroke(points, closed, closed);
    setLine(line.width, line.color, line.alpha);
  };
  const drawLine = (points, closed) => {
    stroke(crooked(points, closed, seed, 0), closed, closed);
    if (line.color === INK && line.width >= 4) sketchLine(crooked(points, closed, seed, 40), closed, line.width * 0.4);
  };

  return Object.assign(g, {
    fillStyle(c, alpha = 1) { color = c; setFill(c, alpha); return g; },
    lineStyle(width, c, alpha = 1) { line = { width, color: c, alpha }; setLine(width, c, alpha); return g; },
    fillEllipse(x, y, w, h) {
      fill(blob(x, y, w / 2, h / 2, seed), true);
      if (color === INK && Math.min(w, h) > 36) sketchLine(blob(x, y, w / 2 + 0.5, h / 2 + 0.5, seed, 9), true, 2.2);
      return g;
    },
    fillCircle(x, y, r) { return g.fillEllipse(x, y, r * 2, r * 2); },
    strokeCircle(x, y, r) { stroke(blob(x, y, r, r, seed), true, true); return g; },
    fillPoints(points) { fill(crooked(points, true, seed, 0), true); return g; },
    strokePoints(points, closed = false) { drawLine(points, closed); return g; },
    lineBetween(x1, y1, x2, y2) { drawLine([{ x: x1, y: y1 }, { x: x2, y: y2 }], false); return g; },
    fillTriangle(x1, y1, x2, y2, x3, y3) { return g.fillPoints([{ x: x1, y: y1 }, { x: x2, y: y2 }, { x: x3, y: y3 }]); },
    fillRect(x, y, w, h) { return g.fillPoints([{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }]); },
    fillRoundedRect(x, y, w, h, r) { return g.fillPoints(roundedCorners(x, y, w, h, r)); },
    strokeRoundedRect(x, y, w, h, r) { drawLine(roundedCorners(x, y, w, h, r), true); return g; },
  });
}

// A new hand-drawn surface.
export const sketch = (scene, place) => pencil(scene.add.graphics(place));

// A few quick strokes next to each other, like shading with a pencil.
export function strokes(g, color, width, alpha, lines) {
  g.lineStyle(width, color, alpha);
  for (const [x1, y1, x2, y2] of lines) g.lineBetween(x1, y1, x2, y2);
}
