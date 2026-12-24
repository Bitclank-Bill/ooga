// A small software canvas. The cenote paints seven soft pictures (its floor, glows and ripples) with 2D paths. This draws
// the same strokes without a browser and hands back a small bitmap. It supports only what src/cenote.js uses.
const SUB = 3; // Samples a pixel, each way.
const parse = (c) => {
  if (c === "transparent") return [0, 0, 0, 0];
  if (c[0] === "#") { const h = c.length === 4 ? [...c.slice(1)].map((x) => x + x).join("") : c.slice(1); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1); }
  const n = c.slice(c.indexOf("(") + 1, -1).split(",").map(Number);
  return [n[0], n[1], n[2], n[3] ?? 1];
};
const gradient = (place) => {
  const stops = [];
  return { addColorStop: (at, c) => { stops.push([at, parse(c)]); }, at(x, y) {
    const t = Math.max(0, Math.min(1, place(x, y)));
    let k = 0;
    while (k < stops.length - 1 && stops[k + 1][0] < t) k++;
    const a = stops[k], b = stops[Math.min(k + 1, stops.length - 1)], f = b[0] > a[0] ? Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))) : 0;
    // As a browser does it: colour and alpha mixed with the alpha multiplied in.
    const alpha = a[1][3] + (b[1][3] - a[1][3]) * f;
    return alpha ? [0, 1, 2].map((i) => (a[1][i] * a[1][3] * (1 - f) + b[1][i] * b[1][3] * f) / alpha).concat(alpha) : [0, 0, 0, 0];
  } };
};
// `cell` canvas pixels become one bitmap pixel.
export const makeCanvas = (cellOf) => {
  const canvas = { width: 0, height: 0 };
  let ctx = null;
  canvas.getContext = () => ctx ||= (() => {
    const cell = cellOf(canvas), W = Math.ceil(canvas.width / cell) * SUB, H = Math.ceil(canvas.height / cell) * SUB, step = cell / SUB;
    const buf = new Float64Array(W * H * 4); // Colour with its alpha multiplied in.
    let m = { sx: 1, sy: 1, tx: 0, ty: 0 }, clip = null, path = [], saved = [];
    const g = { canvas, fillStyle: "#000", strokeStyle: "#000", lineWidth: 1, lineJoin: "miter", globalCompositeOperation: "source-over" };
    const paint = (style) => typeof style === "string" ? ((c) => () => c)(parse(style)) : (x, y) => style.at(x, y);
    const put = (style, box, covers) => {
      const ink = paint(style), op = g.globalCompositeOperation;
      const xs = [box[0], box[2]].map((v) => v * m.sx + m.tx).sort((a, b) => a - b), ys = [box[1], box[3]].map((v) => v * m.sy + m.ty).sort((a, b) => a - b);
      for (let j = Math.max(0, Math.floor(ys[0] / step - 1)); j < Math.min(H, ys[1] / step + 1); j++) for (let i = Math.max(0, Math.floor(xs[0] / step - 1)); i < Math.min(W, xs[1] / step + 1); i++) {
        const px = (i + 0.5) * step, py = (j + 0.5) * step, x = (px - m.tx) / m.sx, y = (py - m.ty) / m.sy;
        if (!covers(x, y) || clip && !inside(clip, px, py)) continue;
        const [r, gg, b, a] = ink(x, y), at = (j * W + i) * 4, src = [r * a, gg * a, b * a, a];
        for (let k = 0; k < 4; k++) buf[at + k] = op === "lighter" ? Math.min(k < 3 ? 255 : 1, buf[at + k] + src[k]) : op === "destination-in" ? buf[at + k] * a : src[k] + buf[at + k] * (1 - a);
      }
    };
    const inside = (P, x, y) => { let odd = false; for (let k = 0, n = P.length - 1; k < P.length; n = k++) { const [ax, ay] = P[k], [bx, by] = P[n]; if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) odd = !odd; } return odd; };
    const bounds = (P, pad = 0) => [Math.min(...P.map((p) => p[0])) - pad, Math.min(...P.map((p) => p[1])) - pad, Math.max(...P.map((p) => p[0])) + pad, Math.max(...P.map((p) => p[1])) + pad];
    return Object.assign(g, {
      save: () => saved.push([{ ...m }, clip]), restore: () => { [m, clip] = saved.pop(); },
      translate: (x, y) => { m = { ...m, tx: m.tx + x * m.sx, ty: m.ty + y * m.sy }; }, scale: (x, y) => { m = { ...m, sx: m.sx * x, sy: m.sy * y }; },
      createLinearGradient: (x0, y0, x1, y1) => gradient((x, y) => ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2)),
      createRadialGradient: (x0, y0, r0, x1, y1, r1) => gradient((x, y) => {
        const cx = x1 - x0, cy = y1 - y0, dr = r1 - r0, px = x - x0, py = y - y0, a = cx * cx + cy * cy - dr * dr, b = px * cx + py * cy + r0 * dr, c = px * px + py * py - r0 * r0;
        return (b - Math.sqrt(Math.max(0, b * b - a * c))) / a;
      }),
      fillRect: (x, y, w, h) => put(g.fillStyle, [x, y, x + w, y + h], (px, py) => px >= x && px < x + w && py >= y && py < y + h),
      beginPath: () => { path = []; }, lineTo: (x, y) => { path.push([x, y]); }, closePath: () => { path.push(path[0]); },
      arc: (x, y, r) => g.ellipse(x, y, r, r, 0),
      ellipse: (x, y, rx, ry, turn) => { for (let k = 0; k <= 32; k++) { const a = k / 32 * Math.PI * 2, u = Math.cos(a) * rx, v = Math.sin(a) * ry; path.push([x + u * Math.cos(turn) - v * Math.sin(turn), y + u * Math.sin(turn) + v * Math.cos(turn)]); } },
      clip: () => { clip = path.map(([x, y]) => [x * m.sx + m.tx, y * m.sy + m.ty]); },
      fill: () => { const P = path; put(g.fillStyle, bounds(P), (x, y) => inside(P, x, y)); },
      stroke: () => {
        const P = path, r2 = (g.lineWidth / 2) ** 2;
        put(g.strokeStyle, bounds(P, g.lineWidth), (x, y) => {
          for (let k = 0; k + 1 < P.length; k++) {
            const [ax, ay] = P[k], dx = P[k + 1][0] - ax, dy = P[k + 1][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
            if ((x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2 <= r2) return true;
          }
          return false;
        });
      },
      bitmap() {
        const w = W / SUB, h = H / SUB, out = new Uint8Array(w * h * 4);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
          const s = [0, 0, 0, 0];
          for (let v = 0; v < SUB; v++) for (let u = 0; u < SUB; u++) for (let k = 0; k < 4; k++) s[k] += buf[((j * SUB + v) * W + i * SUB + u) * 4 + k];
          const a = s[3] / SUB ** 2;
          for (let k = 0; k < 3; k++) out[(j * w + i) * 4 + k] = a ? Math.round(s[k] / s[3]) : 0;
          out[(j * w + i) * 4 + 3] = Math.round(a * 255);
        }
        const clear = out.some((v, k) => k % 4 === 3 && v < 255);
        return { width: w, height: h, channels: clear ? 4 : 3, pixels: clear ? out : out.filter((_, k) => k % 4 !== 3) };
      }
    });
  })();
  return canvas;
};
