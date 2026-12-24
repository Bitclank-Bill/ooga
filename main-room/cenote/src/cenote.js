// The cenote, a limestone cave with a pool, written in code. This is the design source: tools/build.mjs runs it on its
// owner's own machine and writes ../room-data.json. The island never runs this file. It reads data only.
// The frame is the bedroom's own: x across (+x to the bed), y up from the floor, z along (+z to the window).
// It uses the model helpers in an OBL checkout (src/js/models.js). `animate` and `nearby` near the end are the working
// version of every moving part in the README's table, kept for reference.
(() => {
  "use strict";
  const BL = window.BL;
  if (BL.headquartersCenote) return;
  const M = BL.models, { createNode, addChild } = BL.scene, { hexToRgb, mulberry32, lerp: mix } = BL.math;
  const { noShadow, moved, turnedX, turnedY, turnedZ, merge, shaded, lathe } = M;
  const TAU = Math.PI * 2, H = 4.25, X = 3.55, Z = 4.3, TOP = H - 0.2, HX = 1.12;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = ease(0, 1, x - i), v = ease(0, 1, y - j);
    return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
  };
  const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1 + 3) * 0.3 + noise(x * 4.3 + 1, y * 4.3 + 9) * 0.15;
  // The pool: its edge round (x, z), clipped by the walls, its water line and the deep blue eye the axolotls keep to.
  const POOL = { x: -1.75, z: 2.4 }, EYE = { x: -2, z: 2.1, r: 0.9 }, WATER = 0.32, SHALLOWS = 0.075;
  const poolR = (a) => 2.2 + 0.22 * Math.sin(3 * a + 1.1) + 0.12 * Math.sin(5 * a + 0.4) + 0.3 * Math.max(0, Math.cos(a - 4.3));
  const poolPt = (a, k = 1) => ({ x: Math.max(-3.47, POOL.x + Math.cos(a) * poolR(a) * k), z: Math.min(4.22, POOL.z + Math.sin(a) * poolR(a) * k) });
  const inPool = (x, z) => x < -3.47 || z > 4.22 ? -1 : 1 - Math.hypot(x - POOL.x, z - POOL.z) / poolR(Math.atan2(z - POOL.z, x - POOL.x));
  // The rim never dips under the water nor stands taller than an Ooga's step.
  const crest = (a) => clamp(0.44 + 0.08 * Math.sin(2 * a + 1) + 0.05 * Math.sin(5 * a + 0.3) + 0.03 * Math.sin(9 * a), 0.37, 0.55);
  const BED = { x: 2.375, z: 2.625 }, COLUMN = { x: -0.35, z: 0.2 }, SLIM = { x: -1.4, z: -2.05 }, STEP = poolPt(-0.92, 1.55);
  const MINER = { z0: -2.25, z1: -1.55, y0: 0.925, y1: 1.775, x: 3.27 };
  const BOWL = { ...poolPt(-0.35, 1.04), y: crest(-0.35) - 0.01 };
  const PEEK = { x: 2.7, z: -1.9 };

  // Light baked into the rock: position, colour, strength, falloff and how far it wraps round.
  const LIGHTS = [
    [-0.2, 2.2, 4.6, 1, 0.95, 0.82, 1.12, 0.1, 0.3],
    [-2.1, -0.2, 2.7, 0.16, 0.55, 1, 0.62, 0.3, 0.45],
    [0.9, 0.7, -6.3, 0.85, 0.97, 0.95, 0.5, 1.4, 0.5],
    [-0.9, 2.3, -5.2, 1, 0.93, 0.8, 0.42, 1.4, 0.5],
    [0, 1.6, -9, 1, 0.78, 0.45, 0.5, 0.5, 0.4],
    [2.65, 1.3, 2.7, 1, 0.8, 0.55, 0.14, 1.6, 0.6]
  ];
  const bake = (ink, x, y, z, nx, ny, nz, gain) => {
    let r = 0.21, g = 0.205, b = 0.21;
    for (const L of LIGHTS) {
      const dx = L[0] - x, dy = L[1] - y, dz = L[2] - z, d2 = dx * dx + dy * dy + dz * dz;
      const k = L[6] / (1 + L[7] * d2) * Math.max(0.08, L[8] + (1 - L[8]) * (nx * dx + ny * dy + nz * dz) / (Math.sqrt(d2) || 1));
      r += L[3] * k; g += L[4] * k; b += L[5] * k;
    }
    const shade = (1 - 0.22 * ease(2.6, 4.2, y)) * gain;
    return [Math.round(clamp(ink[0] * r * shade, 0, 232)), Math.round(clamp(ink[1] * g * shade, 0, 228)), Math.round(clamp(ink[2] * b * shade, 0, 222))];
  };
  const blend = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
  const LIME = [214, 200, 172], WET = [150, 146, 130], HONEY = [214, 172, 118], MOSS = [96, 138, 66], PALE = [232, 222, 198];
  const rock = (x, y, z) => {
    const n = fbm(x * 1.3 + z * 0.9, y * 2.2), wet = ease(0.5, 0, y) * 0.7 + (inPool(x, z) > -0.25 ? ease(0.9, 0, y) * 0.3 : 0);
    const c = blend(blend(LIME, HONEY, (0.5 + 0.5 * Math.sin(y * 5.2 + n * 5)) * 0.3 * n), WET, clamp(wet, 0, 1));
    return blend(c, MOSS, ease(1.4, 4.2, z) * ease(0.55, 0.75, noise(x * 2.3 + 5, y * 2.3 + z)) * ease(0.6, 2.4, y) * 0.75);
  };
  const paler = (k) => (x, y, z) => blend(rock(x, y, z), PALE, k);
  // A grid of P(u, v) with shared corners, each face lit where it stands and turned to look toward a point.
  const surface = (nu, nv, P, toward, { ink = rock, skip = null, gain = 1 } = {}) => {
    const geo = M.geometry(), V = geo.verts;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) M.pushVert(geo, ...P(i / nu, j / nv));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = b + nu + 1, d = a + nu + 1, at = (k) => (V[a * 3 + k] + V[b * 3 + k] + V[c * 3 + k] + V[d * 3 + k]) / 4;
      const x = at(0), y = at(1), z = at(2);
      if (skip && skip(x, y, z)) continue;
      const span = (p, q, k) => V[q * 3 + k] - V[p * 3 + k];
      const ux = span(a, c, 0), uy = span(a, c, 1), uz = span(a, c, 2), vx = span(b, d, 0), vy = span(b, d, 1), vz = span(b, d, 2);
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const n = Math.hypot(nx, ny, nz), t = typeof toward === "function" ? toward(x, y, z) : toward;
      if (n < 1e-9) continue;
      const flip = nx * (t[0] - x) + ny * (t[1] - y) + nz * (t[2] - z) < 0 ? -1 / n : 1 / n;
      geo.faces.push({ i: flip < 0 ? [d, c, b, a] : [a, b, c, d], color: bake(ink(x, y, z), x, y, z, nx * flip, ny * flip, nz * flip, gain), emissive: 0.8 });
    }
    return geo;
  };
  const UP = (x, y, z) => [x, y + 6, z];
  // A body turned round the upright at (x, z): radius r(t, angle) at height y(t).
  const pillar = (x, z, rings, sides, r, y, opts = {}) => surface(sides, rings, (u, v) => {
    const a = u * TAU, R = r(v, a), lean = opts.lean ? v * v : 0;
    return [x + Math.cos(a) * R + lean * (opts.lean?.[0] || 0), y(v), z + Math.sin(a) * R + lean * (opts.lean?.[1] || 0)];
  }, opts.toward || ((px, py, pz) => [px + (px - x) * 5, py, pz + (pz - z) * 5]), opts);
  // A stalagmite, or with a negative length a stalactite.
  const spike = (x, z, y0, len, r, seed) => pillar(x, z, 4, 6,
    (t, a) => r * (Math.pow(1 - t, 0.75) * 0.94 + 0.06 * (1 - t)) * (1 + 0.16 * Math.sin(a * 3 + seed) * (1 - t)) + (t < 0.2 ? r * 0.5 * (0.2 - t) / 0.2 : 0),
    (t) => y0 + len * t, { gain: 1.35, lean: [(hash(seed, 1) - 0.5) * 0.12 * Math.abs(len), (hash(seed, 2) - 0.5) * 0.12 * Math.abs(len)],
      ink: (px, py, pz) => blend(rock(px, py, pz), [246, 246, 246], ease(0.5, 1, Math.abs(py - y0) / Math.abs(len)) * 0.5) });
  // A flat stone to stand on.
  const slab = (x, z, r, h, seed, ink = paler(0.3)) => pillar(x, z, 3, 10,
    (t, a) => r * (1 + 0.12 * Math.sin(a * 2 + seed) + 0.07 * Math.sin(a * 3 + seed * 2)) * [1.12, 1.04, 0.9, 0][Math.round(t * 3)],
    (t) => [-0.02, h * 0.7, h, h + 0.012][Math.round(t * 3)], { toward: (px, py, pz) => [px + (px - x) * 5, py + 1.5, pz + (pz - z) * 5], ink });
  const hex = (c) => "#" + c.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("");
  const lit = (c, x, y, z, gain = 1) => hex(bake(c, x, y, z, 0, 1, 0, gain));
  // A tube along a line of points.
  const rope = (pts, r0, r1, color, emissive = 0.75, segments = 5, rings = (pts.length - 1) * 2) => {
    const n = pts.length - 1, ink = typeof color === "function" ? color : () => color;
    return M.tube({ path: (t) => {
      const f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), k = f - i, a = pts[i], b = pts[i + 1];
      return { x: mix(a[0], b[0], k), y: mix(a[1], b[1], k), z: mix(a[2], b[2], k) };
    }, radius: (t) => mix(r0, r1, t), rings, segments, colorFn: ink, emissive });
  };
  // A thin leaf or petal, seen from both sides.
  const two = (geo, points, color, emissive = 0.7) => {
    const i = points.map((p) => M.pushVert(geo, ...p));
    geo.faces.push({ i, color, emissive }, { i: [...i].reverse(), color, emissive });
  };
  const leaf = (geo, x, y, z, s, yaw, color) => {
    const c = Math.cos(yaw) * s, n = Math.sin(yaw) * s;
    two(geo, [[x, y, z], [x + c * 0.26 + n * 0.3, y - s * 0.4, z + n * 0.26 - c * 0.3], [x + c * 0.1, y - s, z + n * 0.1], [x - c * 0.26 + n * 0.3, y - s * 0.4, z - n * 0.26 - c * 0.3]], color, 0.55);
  };
  const GREEN = [[44, 96, 46], [62, 120, 54], [34, 78, 42]];
  const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  // A picture on a plane, solid or adding its light.
  const picture = (canvas, rect, bright = 0) => {
    const [x, y, w, h] = rect;
    return { verts: [x, y, 0, x + w, y, 0, x + w, y + h, 0, x, y + h, 0], lines: [], castShadow: false, faces: [{ i: [0, 1, 2, 3], color: [255, 255, 255], emissive: 0.72 }],
      imageSurface: bright ? { fallback: () => canvas, rect, cutout: true, soft: true, blend: "add", bright } : { canvas, version: 1, rect, background: null, tessellated: false, smooth: true } };
  };
  const glowPlane = (rgb, bright = 1) => {
    const c = canvasOf(64, 64), g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 31);
    r.addColorStop(0, `rgba(${rgb},.9)`); r.addColorStop(0.45, `rgba(${rgb},.32)`); r.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    return picture(c, [-0.5, -0.5, 1, 1], bright);
  };
  const cellNet = (g, count, w, h, alpha, r, size, line) => {
    g.lineJoin = "round";
    for (let k = 0; k < count; k++) {
      const cx = r() * w, cy = r() * h, n = 5 + Math.floor(r() * 3), rad = size * (0.7 + r());
      g.beginPath();
      for (let m = 0; m < n; m++) { const a = m / n * TAU, q = rad * (0.7 + r() * 0.6); g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); }
      g.closePath();
      g.strokeStyle = `rgba(190,238,250,${alpha * (0.6 + r())})`; g.lineWidth = line * (0.6 + r()); g.stroke();
    }
  };
  const pools = (g, list, px, at) => {
    for (const [x, z, r, c, a] of list) {
      const d = g.createRadialGradient(...at(x, z), 2, ...at(x, z), r * px);
      d.addColorStop(0, `rgba(${c},${a})`); d.addColorStop(0.55, `rgba(${c},${a * 0.55})`); d.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = d; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    }
  };
  // The room's floor seen through its water: a pale bed going blue, ledges stepping down to the eye. 80 pixels a metre.
  const floorPicture = () => {
    const P = 80, c = canvasOf(7.5 * P, 9 * P), g = c.getContext("2d"), r = mulberry32(77), at = (x, z) => [(x + 3.75) * P, (z + 4.5) * P];
    const path = (k) => { g.beginPath(); for (let n = 0; n <= 72; n++) { const p = poolPt(n / 72 * TAU, k); g.lineTo(...at(p.x, p.z)); } g.closePath(); };
    const speckle = (count, a, b, low, high) => {
      for (let k = 0; k < count; k++) {
        g.fillStyle = `rgba(${r() < 0.5 ? a : b},${low + r() * high})`;
        g.beginPath(); g.ellipse(r() * c.width, r() * c.height, 5 + r() * 26, 3 + r() * 12, r() * 3, 0, 7); g.fill();
      }
    };
    g.fillStyle = "#2c6f92"; g.fillRect(0, 0, c.width, c.height);
    pools(g, [[-1.3, -1.6, 1.9, "6,50,112", 0.9], [1.9, -0.5, 1.5, "8,58,120", 0.8], [-2.6, -3.3, 1.4, "6,50,112", 0.8], [2.3, -3.2, 1.3, "8,58,120", 0.75], [0.3, 1.7, 1, "12,70,132", 0.6], [-0.2, -3, 1.1, "10,64,126", 0.6]], P, at);
    speckle(240, "190,220,220", "8,40,84", 0.03, 0.05);
    pools(g, [[BED.x - 1.15, BED.z, 1.15, "140,134,112", 0.9], [-0.3, 4.3, 3.2, "255,240,200", 0.2]], P, at);
    g.save(); path(1); g.clip();
    const deep = g.createRadialGradient(...at(-2.05, 2.4), 8, ...at(-1.95, 2.4), 3 * P);
    deep.addColorStop(0, "#063a80"); deep.addColorStop(0.42, "#0c5296"); deep.addColorStop(0.78, "#1f78a4"); deep.addColorStop(1, "#5fa9b4");
    g.fillStyle = deep; g.fillRect(0, 0, c.width, c.height);
    for (const k of [0.86, 0.68, 0.5]) {
      path(k); g.strokeStyle = "rgba(170,220,228,.3)"; g.lineWidth = 4; g.stroke();
      path(k - 0.03); g.strokeStyle = "rgba(4,40,104,.28)"; g.lineWidth = 6; g.stroke();
    }
    pools(g, [[EYE.x, EYE.z, EYE.r * 1.15, "2,14,58", 1]], P, at);
    for (let k = 0; k < 34; k++) {
      const p = poolPt(r() * TAU, Math.sqrt(r()) * 0.93), w = 4 + r() * 11, tilt = r() * 3;
      if (Math.hypot(p.x - EYE.x, p.z - EYE.z) < 0.55) continue;
      const [x, y] = at(p.x, p.z);
      g.fillStyle = "rgba(4,40,100,.3)"; g.beginPath(); g.ellipse(x + 2, y + 3, w, w * 0.7, tilt, 0, 7); g.fill();
      g.fillStyle = "rgba(150,184,186,.7)"; g.beginPath(); g.ellipse(x, y, w, w * 0.7, tilt, 0, 7); g.fill();
    }
    g.restore();
    g.globalCompositeOperation = "lighter"; cellNet(g, 190, c.width, c.height, 0.07, r, 14, 1.6);
    return picture(c, [-3.75, -4.5, 7.5, 9]);
  };
  // The hallway's floor: wet stone, the room's blue along one side.
  const hallPicture = (long) => {
    const P = 60, c = canvasOf(2.6 * P, Math.ceil(long * P)), g = c.getContext("2d"), r = mulberry32(5), h = c.height;
    g.translate(0, h); g.scale(1, -1);
    const base = g.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, "#827e70"); base.addColorStop(1, "#5d564a"); g.fillStyle = base; g.fillRect(0, 0, c.width, h);
    for (let k = 0; k < 120; k++) { g.fillStyle = `rgba(${r() < 0.5 ? "255,250,235" : "40,38,34"},${0.03 + r() * 0.06})`; g.beginPath(); g.ellipse(r() * c.width, r() * h, 3 + r() * 14, 2 + r() * 8, r() * 3, 0, 7); g.fill(); }
    const w = g.createLinearGradient(1.75 * P, 0, 1.9 * P, 0);
    w.addColorStop(0, "rgba(24,104,160,0)"); w.addColorStop(1, "rgba(24,104,160,.95)");
    g.fillStyle = w; g.fillRect(1.75 * P, 0, 0.85 * P, Math.min(h, 2.4 * P));
    return picture(c, [-1.3, 4.5, 2.6, long]);
  };

  // Old moneys, chiselled or painted in ochre: our own simple line drawings, each a list of strokes.
  const arc = (cx, cy, rx, ry, a0 = 0, a1 = TAU, n = 12) => Array.from({ length: n + 1 }, (_, k) => { const a = mix(a0, a1, k / n); return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
  const DRAWINGS = {
    cowrie: [arc(0, 0, 0.62, 1), [[0, -0.8], [0.06, -0.3], [-0.06, 0.3], [0, 0.8]], ...[-0.5, -0.2, 0.1, 0.4].flatMap((y) => [[[0.05, y], [0.3, y + 0.06]], [[-0.05, y], [-0.3, y + 0.06]]])],
    coin: [arc(0, 0, 0.9, 0.9, 0, TAU, 14), arc(0, 0, 0.68, 0.68, 0.4, 5.6, 10), [[-0.25, -0.25], [0.25, -0.25], [0.25, 0.25], [-0.25, 0.25], [-0.25, -0.25]]],
    cow: [[[-0.9, 0.35], [0.5, 0.4], [0.62, 0.05], [0.5, -0.25], [-0.85, -0.25], [-0.9, 0.35]], [[0.5, 0.4], [0.85, 0.55], [1, 0.3], [0.8, 0.12], [0.62, 0.05]], [[0.8, 0.55], [0.72, 0.85], [0.92, 0.95]], [[0.9, 0.52], [1.02, 0.8], [1.15, 0.78]],
      [[-0.7, -0.25], [-0.72, -0.9]], [[-0.45, -0.25], [-0.42, -0.9]], [[0.2, -0.25], [0.18, -0.9]], [[0.42, -0.25], [0.46, -0.9]], [[-0.9, 0.35], [-1.05, -0.2]]],
    sheep: [arc(-0.1, 0.1, 0.75, 0.5, 0, TAU, 10).map(([x, y], k) => [x * (k % 2 ? 1.12 : 0.95), y * (k % 2 ? 1.12 : 0.95)]), [[0.6, 0.3], [0.95, 0.4], [1.02, 0.12], [0.72, 0.02]], [[-0.5, -0.35], [-0.5, -0.9]], [[-0.25, -0.4], [-0.25, -0.9]], [[0.2, -0.4], [0.2, -0.9]], [[0.42, -0.35], [0.42, -0.9]]],
    cacao: [[-0.6, 0], [0.1, 0.15], [0.8, -0.05]].flatMap(([x, y]) => [arc(x, y, 0.3, 0.55, 0, TAU, 9), [[x, y - 0.5], [x, y + 0.5]]]),
    salt: [[[-0.9, -0.3], [0.9, -0.3], [0.9, 0.3], [-0.9, 0.3], [-0.9, -0.3]], ...[-0.45, 0, 0.45].map((x) => [[x, -0.3], [x, 0.3]]), [[-0.9, 0.3], [-0.75, 0.5], [1.05, 0.5], [0.9, 0.3]], [[1.05, 0.5], [1.05, -0.1], [0.9, -0.3]]],
    spade: [[[-0.15, 1], [0.15, 1], [0.15, 0.45], [0.55, 0.3], [0.5, -0.9], [0.2, -0.6], [-0.2, -0.6], [-0.5, -0.9], [-0.55, 0.3], [-0.15, 0.45], [-0.15, 1]], [[0, 0.3], [0, -0.45]]],
    barley: [[[0, -1], [0, 0.9]], ...[-0.3, 0, 0.3, 0.6].flatMap((y) => [[[0, y], [0.35, y + 0.3]], [[0, y], [-0.35, y + 0.3]]])],
    tally: [[[-1, -0.14], [1, -0.14], [1.05, 0.14], [-1, 0.14], [-1, -0.14]], ...[-0.75, -0.5, -0.25, 0.1, 0.35, 0.6, 0.85].map((x) => [[x, 0.14], [x + 0.05, -0.05]])],
    bitcoin: [[[-0.3, -0.8], [-0.3, 0.8], [0.2, 0.8], [0.45, 0.6], [0.45, 0.2], [0.2, 0.02], [-0.3, 0.02]], [[0.2, 0.02], [0.52, -0.2], [0.52, -0.6], [0.22, -0.8], [-0.3, -0.8]], ...[-0.1, 0.12].flatMap((x) => [[[x, 0.8], [x, 1.02]], [[x, -0.8], [x, -1.02]]])]
  };
  const CHISEL = [84, 74, 58], OCHRE = [132, 68, 36];
  // `at(u, v)` finds the wall, a finger off its face so no stroke sinks into the rock between two corners.
  const carve = (name, size, color, at, width = 0.0135) => {
    const geo = M.geometry();
    for (const line of DRAWINGS[name]) for (let k = 0; k + 1 < line.length; k++) {
      const [ax, ay] = line[k], [bx, by] = line[k + 1], n = width / size / (Math.hypot(bx - ax, by - ay) || 1), dx = (by - ay) * -n, dy = (bx - ax) * n;
      two(geo, [[ax - dx, ay - dy], [bx - dx, by - dy], [bx + dx, by + dy], [ax + dx, ay + dy]].map(([u, v]) => at(u * size, v * size)), color, 0.55);
    }
    return geo;
  };

  // ---- the animals, one model each ----
  const along = (profile, color, segments = 7, emissive = 0.75) => turnedZ(lathe({ profile, segments, color, emissive }), -Math.PI / 2);
  // Nose to +z, 0.42 m long: feathery gills, a tail fin and a smile.
  const axolotl = (skin, gill, belly) => {
    const S = hexToRgb(skin), G = hexToRgb(gill), round = [], fin = M.geometry();
    round.push(M.tube({ path: (t) => ({ x: Math.sin(t * 3) * 0.022, y: 0.03 + 0.004 * Math.sin(t * 6), z: -0.2 + t * 0.3 }), radius: (t) => 0.012 + 0.03 * Math.pow(Math.sin(Math.min(1, t * 1.08) * Math.PI * 0.62 + 0.25), 1.2),
      rings: 7, segments: 6, colorFn: (t) => hex(blend(S, hexToRgb(belly), 0.25 + 0.2 * Math.sin(t * 9))), emissive: 0.62 }));
    const head = turnedX(lathe({ profile: [[0, -0.045], [0.034, -0.036], [0.052, -0.012], [0.054, 0.012], [0.04, 0.036], [0, 0.046]], segments: 10, color: skin, emissive: 0.62 }), Math.PI / 2);
    for (let k = 1; k < head.verts.length; k += 3) head.verts[k] *= 0.62;
    round.push(moved(head, 0, 0.034, 0.135));
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const a = 0.5 + k * 0.55, tip = [s * (0.045 + Math.sin(a) * 0.075), 0.06 + k * 0.014, 0.1 - Math.cos(a) * 0.05 - k * 0.012];
        round.push(rope([[s * 0.04, 0.04, 0.105], [(s * 0.04 + tip[0]) / 2, tip[1] + 0.006, (0.105 + tip[2]) / 2], tip], 0.011, 0.005, gill, 0.9, 5, 4));
        for (let m = 1; m < 3; m++) {
          const f = m / 2.3, x = mix(s * 0.04, tip[0], f), y = mix(0.04, tip[1], f), z = mix(0.105, tip[2], f);
          two(fin, [[x, y, z - 0.004], [x + s * 0.006, y + 0.014, z - 0.024], [x + s * 0.003, y + 0.004, z + 0.004]], blend(G, [255, 255, 255], 0.3), 0.9);
          two(fin, [[x, y, z + 0.004], [x + s * 0.004, y - 0.011, z + 0.022], [x + s * 0.003, y - 0.003, z - 0.004]], G, 0.9);
        }
      }
      for (const z of [0.07, -0.045]) round.push(rope([[s * 0.025, 0.026, z], [s * 0.055, 0.016, z + 0.012], [s * 0.07, 0.004, z + 0.03]], 0.011, 0.008, skin, 0.8, 5, 3));
      round.push(moved(lathe({ profile: [[0, -0.008], [0.008, 0], [0, 0.008]], segments: 6, color: "#15131a", emissive: 0.2 }), s * 0.034, 0.05, 0.158));
    }
    const rim = [[0, 0.03, -0.07], [0, 0.075, -0.13], [0, 0.07, -0.2], [0, 0.03, -0.245], [0, 0.004, -0.2], [0, 0.006, -0.12]];
    rim.forEach((p, k) => two(fin, [[0.006, 0.035, -0.16], p, rim[(k + 1) % rim.length]], blend(S, G, 0.35), 0.85));
    round.push(rope([[-0.03, 0.03, 0.172], [-0.012, 0.024, 0.181], [0.012, 0.024, 0.181], [0.03, 0.03, 0.172]], 0.0028, 0.0028, "#b0486a", 0.5, 4, 6));
    return noShadow(shaded(round, [fin]));
  };
  // Nose to +x, about 1.1 m with its tail: super green, with a spiny crest and a throat flap.
  const iguana = () => {
    const G = "#2fc42c", D = "#1b8426", spines = M.geometry(), round = [
      moved(along([[0.02, -0.2], [0.05, -0.13], [0.068, 0], [0.056, 0.12], [0.034, 0.2]], (t) => t > 0.5 ? G : "#27a82a"), 0, 0.085, 0),
      moved(along([[0.03, 0], [0.043, 0.04], [0.036, 0.09], [0.012, 0.135]], (t) => t > 0.6 ? "#52d43a" : G, 6), 0.17, 0.125, 0),
      rope([[-0.17, 0.08, 0], [-0.36, 0.045, 0.05], [-0.56, 0.025, 0.14], [-0.72, 0.018, 0.27], [-0.82, 0.014, 0.42]], 0.036, 0.005, (t) => Math.floor(t * 9) % 2 ? "#14601f" : G, 0.75, 6, 9),
      rope([[0.25, 0.145, -0.036], [0.25, 0.145, 0.036]], 0.011, 0.011, "#1a1a12", 0.3, 4, 1)];
    for (let k = 0; k < 11; k++) {
      const x = 0.17 - k * 0.042, y = 0.15 - Math.max(0, k - 3) * 0.006 + (k < 2 ? 0.012 : 0);
      two(spines, [[x + 0.02, y - 0.01, 0], [x - 0.02, y - 0.01, 0], [x - 0.012, y + 0.05 - k * 0.003, 0]], [24, 150, 40]);
    }
    two(spines, [[0.2, 0.1, 0], [0.275, 0.085, 0], [0.215, 0.012, 0]], [150, 240, 80]);
    for (const s of [-1, 1]) round.push(rope([[0.11, 0.075, s * 0.04], [0.14, 0.06, s * 0.11], [0.19, 0.005, s * 0.13]], 0.017, 0.012, D, 0.75, 4, 2),
      rope([[-0.12, 0.075, s * 0.045], [-0.09, 0.07, s * 0.13], [-0.16, 0.005, s * 0.15]], 0.02, 0.013, D, 0.75, 4, 2));
    return noShadow(shaded(round, [spines]));
  };
  // A yellow-throated warbler, bill to +x.
  const warbler = () => {
    const GREY = "#8e9aab", WHITE = "#f6f6f0", round = [
      moved(along([[0, -0.06], [0.026, -0.035], [0.034, 0], [0.028, 0.035], [0, 0.058]], GREY), 0, 0.045, 0),
      moved(along([[0, -0.05], [0.022, -0.03], [0.03, 0], [0, 0.03]], WHITE, 6), -0.005, 0.034, 0),
      moved(along([[0, -0.022], [0.024, 0], [0.02, 0.02], [0, 0.034]], "#ffd91a", 6, 0.85), 0.032, 0.04, 0),
      moved(along([[0, -0.024], [0.023, -0.008], [0.024, 0.008], [0, 0.026]], GREY), 0.052, 0.074, 0),
      rope([[0.07, 0.074, 0], [0.098, 0.072, 0]], 0.006, 0.0015, "#1c1c1c", 0.3, 4, 1),
      rope([[0.06, 0.074, -0.0245], [0.06, 0.074, 0.0245]], 0.0085, 0.0085, "#101010", 0.3, 4, 1),
      rope([[0.056, 0.086, -0.0225], [0.056, 0.086, 0.0225]], 0.0045, 0.0045, "#ffffff", 0.9, 4, 1),
      rope([[-0.05, 0.05, 0], [-0.11, 0.04, 0]], 0.012, 0.007, "#5d6876", 0.7, 4, 1)];
    for (const s of [-1, 1]) round.push(rope([[0, 0.066, s * 0.03], [-0.016, 0.05, s * 0.034]], 0.004, 0.004, "#ffffff", 0.9, 3, 1),
      rope([[-0.018, 0.068, s * 0.029], [-0.034, 0.054, s * 0.032]], 0.004, 0.004, "#ffffff", 0.9, 3, 1), rope([[0.022, 0.03, s * 0.027], [-0.012, 0.024, s * 0.03]], 0.0035, 0.0035, "#141414", 0.3, 3, 1));
    return noShadow(shaded(round));
  };
  const RED = [[214, 28, 50], [168, 18, 40]], PINK = [[242, 100, 160], [218, 62, 126]];
  const hibiscus = ([light, dark], scale = 1.25) => {
    const geo = M.geometry();
    for (let k = 0; k < 5; k++) {
      const P = (r, da, y) => [Math.cos(k / 5 * TAU + da) * r * scale, y * scale, Math.sin(k / 5 * TAU + da) * r * scale];
      two(geo, [P(0.012, 0, 0), P(0.075, -0.5, 0.03), P(0.1, 0, 0.05)], light, 0.8);
      two(geo, [P(0.012, 0, 0), P(0.1, 0, 0.05), P(0.075, 0.5, 0.03)], k % 2 ? light : dark, 0.8);
    }
    return merge(geo, rope([[0, 0.005, 0], [0.005, 0.085, 0], [0.012, 0.14, 0]], 0.008, 0.005, (t) => t > 0.6 ? "#ffd81f" : "#e8424f", 0.85, 4, 2));
  };
  const flower = (ink, x, y, z, yaw, tilt = 0, roll = 0) => moved(turnedY(turnedZ(turnedX(hibiscus(ink), roll), tilt), yaw), x, y, z);

  // The rolling stone just inside the way in: rai money from Yap, banded limestone with a hole to see through. It rests
  // open, beside the way in and clear of it. Shut, it stands on the landing's slab. It is scenery and never holds a door.
  const RAI = { r: 1.15, z: -3.62, open: { x: 2.25, y: 1.15 }, shut: { x: 0, y: 1.29 }, reach: 3 };
  const raiStone = () => {
    const stone = lathe({ profile: [[0.2, -0.07], [0.27, -0.13], [0.48, -0.15], [0.82, -0.11], [1.08, -0.055], [RAI.r, 0], [1.08, 0.055], [0.82, 0.11], [0.48, 0.15], [0.27, 0.13], [0.2, 0.07], [0.2, -0.07]], segments: 24,
      color: (t) => { const k = 0.6 + 0.09 * Math.sin(t * 46); return hex([238 * k, 226 * k, 196 * k]); }, emissive: 0.3 });
    const V = stone.verts;
    for (let q = 0; q < V.length; q += 3) {
      const a = Math.atan2(V[q + 2], V[q]), r = Math.hypot(V[q], V[q + 2]);
      if (r < 0.35) continue;
      const k = 0.975 + 0.015 * Math.sin(3 * a + 0.6) + 0.01 * Math.sin(7 * a);
      V[q] *= k; V[q + 2] *= k;
    }
    return noShadow(shaded([turnedX(stone, Math.PI / 2)]));
  };

  const pictures = async () => ({});
  // The hidden group, its rocks to stand on, `nearby` for the two things to do and `animate(now, eye, site)`, which
  // allocates nothing. `cutaway` gathers the walls the editor hides one at a time.
  const build = function* (room, art, slice, cutaway) {
    const { pause } = BL.buildTasks, yaw = Math.PI - room.angle, centre = [0, 1.6, 0];
    const group = createNode({ position: { x: room.x, y: room.floor, z: room.z }, rotation: { x: 0, y: yaw, z: 0 }, visible: false });
    // The shared door slides across the passage at `gate`. The short B1 passages leave no hallway to line.
    const gate = 0.37 - Math.hypot(room.entrance.x - room.x, room.entrance.z - room.z), mouth = gate + 0.52, long = -Z + 0.3 - mouth;
    const hallway = long > 1.5, front = hallway ? -Z : Math.max(-Z, mouth);
    const hang = (geometry, layer, x = 0, y = 0, z = 0, rotation = { x: 0, y: 0, z: 0 }, scale = 1) => {
      const node = createNode({ geometry, position: { x, y, z }, rotation, scale: { x: scale, y: scale, z: scale }, sightHidden: true });
      addChild(group, node);
      if (layer) cutaway?.[layer].push(node);
      return node;
    };
    const flatUp = () => ({ x: -Math.PI / 2, y: 0, z: 0 });
    const solid = [], stand = (geo) => { solid.push(geo); return geo; };

    // ---- the walls ----
    const corner = (d) => 0.22 * Math.exp(-d / 0.45), skirt = (y) => 0.16 * Math.exp(-Math.max(0, y) / 0.4) + 0.2 * Math.exp(-(TOP - y) / 0.45);
    const ribs = (u, y, k) => 0.07 * Math.pow(Math.max(0, Math.sin(u * 6.3 + k + fbm(u * 2, y) * 4)), 3) * ease(0.2, 2.5, y);
    const bedWall = (z, y) => {
      const d = 0.05 + 0.1 * fbm(z * 0.9 + 3, y * 0.9) + ribs(z, y, 1) + skirt(y) + corner(Z - Math.abs(z));
      const b = Math.exp(-(((z + 1.9) / 0.85) ** 2)) * ease(3.4, 2.1, y);
      return X - mix(d, X - MINER.x + 0.03 * fbm(z * 3, y * 3), ease(0, 0.75, b));
    };
    const poolWall = (z, y) => -X + 0.05 + 0.12 * fbm(z * 0.8 + 11, y * 0.9 + 2) + ribs(z, y, 4) + skirt(y) + corner(Z - Math.abs(z)) + 0.25 * Math.exp(-(((z - 0.2) / 0.5) ** 2)) * ease(0, 1, Math.abs(y - 2.1) / 2.1);
    // A ragged mouth round the game's own window, which keeps its glass, frame and way through.
    const opening = (x, y) => {
      if (Math.abs(x) > 1.7 || y < 1.04 || y > 2.96) return -1;
      const u = (x + 0.12) / 1.55, v = (y - 2) / 0.93, a = Math.atan2(v, u), o = 1 + 0.1 * Math.sin(a * 3 + 0.7) + 0.06 * Math.sin(a * 7 + 2) - Math.hypot(u, v);
      return x > 1.55 && y > 2.2 ? Math.min(o, -0.2) : o;
    };
    const backWall = (x, y) => Z - (0.06 + 0.1 * fbm(x * 0.9 + 21, y * 0.9) + skirt(y) * 0.8 + corner(X - Math.abs(x)) + 0.24 * Math.exp(-Math.abs(opening(x, y)) / 0.16));
    const ceiling = (x, z) => TOP - 0.16 * fbm(x * 0.8 + 40, z * 0.8) - 0.22 * Math.exp(-(X - Math.abs(x)) / 0.5) - 0.22 * Math.exp(-(Z - Math.abs(z)) / 0.5) - 0.2 * Math.pow(noise(x * 1.7 + 3, z * 1.7 + 8), 3);
    const span = (u, half) => mix(-half - 0.1, half + 0.1, u), rise = (v) => v * H;
    const OFF = 0.045, onPool = (z, y) => (u, v) => [poolWall(z - u, y + v) + OFF, y + v, z - u], onBed = (z, y) => (u, v) => [bedWall(z + u, y + v) - OFF, y + v, z + u], onBack = (x, y) => (u, v) => [x - u, y + v, backWall(x - u, y + v) - OFF];

    // The bed's wall: the little miner's hole in a buttress, the niche's hood and its pillar.
    const inHole = (y, z) => z > MINER.z0 + 0.02 && z < MINER.z1 - 0.02 && y > MINER.y0 + 0.02 && y < MINER.y1 - 0.02;
    const right = [surface(30, 13, (u, v) => { const z = span(u, Z), y = rise(v); return [bedWall(z, y), y, z]; }, centre, { skip: (x, y, z) => inHole(y, z) })];
    yield* pause(slice);
    const HOOD = [[3.49, 0], [3.47, 0.9], [3.41, 1.4], [3.2, 1.78], [2.8, 2.02], [2.25, 2.12], [1.7, 2.08], [1.37, 2.2], [1.45, 2.5], [2.05, 2.85], [2.85, 3.15], [3.55, 3.4]], N0 = 0.95;
    const hood = (s, z) => {
      const f = clamp(s, 0, 1) * (HOOD.length - 1), i = Math.min(HOOD.length - 2, Math.floor(f)), w = 0.05 * Math.sin(z * 2.3 + s * 5) * ease(0, 0.3, s);
      return [mix(HOOD[i][0], HOOD[i + 1][0], f - i) + w, mix(HOOD[i][1], HOOD[i + 1][1], f - i) + w * 0.6];
    };
    right.push(surface(22, 10, (u, v) => { const z = mix(N0, Z - 0.02, v), p = hood(u, z); return [p[0], p[1], z]; }, (x, y, z) => y < 2.16 ? [2.15, 0.9, z] : [0, 4.3, z], { gain: 0.86, ink: paler(0.5) }));
    const cut = M.geometry(), hub = M.pushVert(cut, 2.95, 2.55, N0), edge = [];
    for (let k = 3; k < HOOD.length; k++) { const p = hood(k / (HOOD.length - 1), N0); edge.push(M.pushVert(cut, p[0], p[1], N0)); }
    edge.push(M.pushVert(cut, 3.55, 1.7, N0));
    edge.forEach((a, k) => cut.faces.push({ i: [hub, edge[(k + 1) % edge.length], a], color: bake([226, 214, 190], 2.55, 2.5, N0, 0, 0, -1, 1), emissive: 0.8 }));
    right.push(pillar(3.27, N0 + 0.04, 6, 8, (t, a) => 0.17 + 0.16 * Math.exp(-t * 6) + 0.2 * Math.exp(-(1 - t) * 5) + 0.02 * Math.sin(a * 5), (t) => -0.03 + t * 1.9, { gain: 1.2 }));
    // The rock bed round the game's own mattress.
    right.push(surface(10, 14, (u, v) => {
      const e = Math.max(Math.abs(u * 2 - 1), Math.abs(v * 2 - 1)), skirted = e > 0.99, x = BED.x + (u * 2 - 1) * (skirted ? 1.01 : 0.92), z = BED.z + (v * 2 - 1) * (skirted ? 1.5 : 1.42);
      return [x + 0.03 * Math.sin(z * 4), skirted ? 0 : e > 0.86 ? 0.33 : e > 0.72 ? 0.29 : 0.21, z + 0.03 * Math.sin(x * 5)];
    }, UP, { gain: 1.2, ink: (x, y, z) => blend(rock(x, y + 0.6, z), [228, 216, 190], 0.5) }));
    // Rough rock round the hole, a dark hollow behind it and the miner on its shelf.
    const hz = (MINER.z0 + MINER.z1) / 2, hy = (MINER.y0 + MINER.y1) / 2, back = 3.62;
    right.push(surface(18, 2, (u, v) => {
      const a = u * TAU, k = Math.round(v * 2), r = [0.96 + 0.07 * Math.sin(a * 5), 1.3 + 0.12 * Math.sin(a * 3 + 1), 1.85 + 0.28 * Math.sin(a * 3) + 0.16 * Math.sin(a * 7)][k];
      return [MINER.x - [0.1, 0.13, -0.03][k], hy + Math.sin(a) * 0.425 * r, hz + Math.cos(a) * 0.35 * r];
    }, [0, 1.35, hz], { gain: 1.1 }));
    const quad = (geo, pts, color, emissive = 0.4) => geo.faces.push({ i: pts.map((p) => M.pushVert(geo, ...p)), color, emissive });
    const nook = M.geometry(), { y0, y1, z0, z1 } = MINER, near = MINER.x - 0.06;
    quad(nook, [[back, y0, z0], [back, y0, z1], [back, y1, z1], [back, y1, z0]], [34, 30, 27]);
    quad(nook, [[near, y0, z0], [near, y0, z1], [back, y0, z1], [back, y0, z0]], [92, 82, 68]);
    quad(nook, [[near, y1, z0], [back, y1, z0], [back, y1, z1], [near, y1, z1]], [40, 36, 31]);
    quad(nook, [[near, y0, z0], [back, y0, z0], [back, y1, z0], [near, y1, z0]], [58, 51, 43]);
    quad(nook, [[near, y0, z1], [near, y1, z1], [back, y1, z1], [back, y0, z1]], [58, 51, 43]);
    const rig = (x, y, z, w, h, d, color, emissive = 0.45) => nook.faces.length && right.flat.push(M.box({ w, h, d, color, emissive, offset: { x, y, z } }));
    right.flat = [cut, nook, carve("coin", 0.1, CHISEL, onBed(0.45, 0.62)), carve("salt", 0.12, CHISEL, onBed(-0.72, 1.3))];
    rig(3.44, y0 + 0.13, hz, 0.24, 0.24, 0.4, "#9ba3ab"); rig(3.315, y0 + 0.13, hz - 0.09, 0.012, 0.2, 0.2, "#20242a"); rig(3.315, y0 + 0.17, hz + 0.115, 0.012, 0.07, 0.13, "#0d2a18", 0.9);
    for (let k = 0; k < 4; k++) rig(3.307, y0 + 0.155 + (k % 3) * 0.012, hz + 0.07 + k * 0.03, 0.006, 0.012 + (k % 3) * 0.012, 0.016, "#7dff96", 1);
    rig(3.312, y0 + 0.06, hz + 0.11, 0.012, 0.022, 0.022, "#46ff72", 1); rig(3.48, y0 + 0.27, hz + 0.02, 0.03, 0.04, 0.1, "#f7931a", 0.7);
    // The finds on the bed's side: cacao beans in a clay bowl.
    const clay = (x, y, z, r, color = "#b0693c") => moved(lathe({ profile: [[0, 0], [r * 0.55, 0], [r, r * 0.5], [r * 0.9, r * 0.5], [r * 0.5, r * 0.12], [0, r * 0.1]], segments: 8, color, emissive: 0.6 }), x, y, z);
    const bean = (x, y, z, turn) => moved(turnedY(turnedZ(lathe({ profile: [[0, -0.026], [0.013, -0.014], [0.016, 0.004], [0, 0.026]], segments: 5, color: "#5a3018", emissive: 0.6 }), 1.45), turn), x, y, z);
    right.flat.push(clay(3.38, 0.46, 0.22, 0.11));
    for (let k = 0; k < 13; k++) { const loose = k > 7; right.flat.push(bean(loose ? 3.24 + hash(k, 33) * 0.16 : 3.38 + (hash(k, 31) - 0.5) * 0.11, loose ? 0.475 : 0.5 + 0.012 * (k % 2), loose ? 0.34 + hash(k, 34) * 0.14 : 0.22 + (hash(k, 32) - 0.5) * 0.11, k * 1.7)); }
    const ledges = [[-3.5, -2.6, 0.95, 0.36], [-3.45, -0.5, 0.75, 0.5], [3.5, -3.9, 0.85, 0.32], [3.55, 0.3, 0.62, 0.45], [-3.5, -3.9, 0.7, 0.55]].map(([x, z, r, h]) => stand(slab(x, z, r, h, x + z)));
    right.push(ledges[2], ledges[3]);
    hang(noShadow(shaded(right, right.flat)), "right");
    yield* pause(slice);

    // The pool's wall, its ledges, copper axe-money and folded cloth.
    const left = [surface(22, 11, (u, v) => { const z = span(u, Z), y = rise(v); return [poolWall(z, y), y, z]; }, centre), ledges[0], ledges[1], ledges[4]];
    const finds = [carve("cowrie", 0.115, CHISEL, onPool(-2.05, 1.15)), carve("sheep", 0.16, OCHRE, onPool(3.1, 2.35)), carve("spade", 0.13, CHISEL, onPool(-0.35, 1.75)), carve("tally", 0.17, CHISEL, onPool(-3.4, 0.98))];
    // Thin hammered axes: a stem, a broad curved blade, copper gone green at its edges. Two lean and one lies flat.
    const AXE = [[-0.024, 0], [0.024, 0], [0.034, 0.22], [0.075, 0.27], [0.15, 0.3], [0.165, 0.345], [0.09, 0.385], [0, 0.4], [-0.09, 0.385], [-0.165, 0.345], [-0.15, 0.3], [-0.075, 0.27], [-0.034, 0.22]];
    for (const [x, y, z, lean, turn] of [[-3.02, 0.52, -0.62, -0.35, 0.1], [-3, 0.52, -0.3, -0.42, -0.22], [-2.95, 0.524, -0.02, 1.5, 0.5]]) {
      const axe = M.geometry(), at = ([u, v], out) => { const h = v * Math.cos(lean) - out * Math.sin(lean), d = v * Math.sin(lean) + out * Math.cos(lean); return [x + d * Math.cos(turn) - u * Math.sin(turn), y + h, z + d * Math.sin(turn) + u * Math.cos(turn)]; };
      const inner = AXE.map(([u, v]) => [u * 0.8, 0.02 + v * 0.94]);
      for (let k = 0; k < AXE.length; k++) { const n = (k + 1) % AXE.length; two(axe, [at(AXE[k], 0), at(AXE[n], 0), at(inner[n], 0.008), at(inner[k], 0.008)], [74, 142, 116], 0.55); }
      for (const [a, b, c, d] of [[0, 1, 2, 12], [12, 2, 3, 11], [11, 3, 8, 7], [3, 4, 5, 6], [3, 6, 7, 8], [11, 8, 9, 10]]) two(axe, [a, b, c, d].map((k) => at(inner[k], 0.008)), [158, 86, 50], 0.5);
      finds.push(axe);
    }
    for (const [w, h, d, color, x, y, z] of [[0.36, 0.04, 0.27, "#e9e0c8", -3.12, 0.385, -2.6], [0.34, 0.035, 0.25, "#d9ceb2", -3.11, 0.422, -2.59], [0.35, 0.03, 0.25, "#efe7d2", -3.12, 0.454, -2.6], [0.36, 0.013, 0.04, "#b8452e", -3.12, 0.472, -2.52]]) finds.push(M.bevelBox({ w, h, d, color, emissive: 0.6, offset: { x, y, z } }));
    const trickle = (pts) => rope(pts, 0.007, 0.012, "#7fb6ca", 0.55, 4);
    left.push(trickle([[2.5, 2], [2.1, 2.08], [1.6, 1.98], [1.2, 2.06], [0.9, 2], [0.36, 2.05]].map(([y, z]) => [poolWall(z, y) + 0.015, y, z])), trickle([[2.3, -2.6], [1.7, -2.52], [1.1, -2.6], [0.5, -2.55]].map(([y, z]) => [poolWall(z, y) + 0.015, y, z])));
    hang(noShadow(shaded(left, finds)), "left");
    yield* pause(slice);

    // The back wall, and the roots, vines and hibiscus over its mouth.
    const behind = [surface(44, 24, (u, v) => { const x = span(u, X), y = rise(v); return [x, y, backWall(x, y)]; }, centre, { skip: (x, y) => opening(x, y) > 0.02 })];
    // A lip under the mouth. Nothing inside stands high enough to walk over it, though an Ooga can still jump.
    behind.push(stand(surface(16, 4, (u, v) => { const k = Math.round(v * 4), w = 0.03 * Math.sin(u * 19); return [mix(-1.75, 1.6, u), [0.8, 1.14, 1.22, 1.22, 0.9][k], [3.9, 3.87, 3.95, 4.2, 4.22][k] + w]; }, [0, 2.4, 0], { gain: 1.1 })));
    yield* pause(slice);
    const leaves = M.geometry(), bark = (y) => hex([mix(104, 160, y / 3), mix(90, 146, y / 3), mix(72, 124, y / 3)]);
    [[-1.45, 0.3], [-1.05, -0.2], [-0.62, 0.25], [-0.2, -0.15], [0.28, 0.2], [0.62, -0.1]].forEach(([x, dx], k) => {
      const top = 2.86 + 0.1 * hash(k, 1), z0 = Z - 0.42, end = [x + dx, WATER - 0.02, 3.72 - 0.25 * hash(k, 2)], reaches = k !== 3 && k !== 1;
      const pts = [[x, top + 0.25, z0 + 0.25], [x, top, z0], [x + dx * 0.3, top * 0.66, z0 - 0.07], [x + dx * 0.7, top * 0.33, mix(z0, end[2], 0.6)], reaches ? end : [x + dx, 1.2 + hash(k, 3), z0 - 0.15]];
      behind.push(rope(pts, 0.04, 0.016, (t) => bark(mix(top, pts[4][1], t)), 0.7, 6, 12));
      if (reaches) for (let m = 0; m < 5; m++) { const c = Math.cos(m / 5 * TAU), s = Math.sin(m / 5 * TAU); behind.push(rope([[end[0], WATER + 0.45, end[2]], [end[0] + c * 0.07, WATER + 0.2, end[2] + s * 0.07], [end[0] + c * 0.16, WATER - 0.03, end[2] + s * 0.16]], 0.012, 0.005, bark(0.3), 0.7, 4, 4)); }
    });
    for (let k = 0; k < 7; k++) {
      const x = -1.6 + k * 0.36 + 0.1 * hash(k, 7), len = 0.5 + hash(k, 8) * 0.9, z = Z - 0.4;
      behind.push(rope([[x, 3.05, z + 0.2], [x, 2.85, z], [x + 0.05, 2.85 - len * 0.5, z - 0.05], [x - 0.03, 2.85 - len, z - 0.03]], 0.012, 0.008, "#3f7532", 0.7, 4, 6));
      for (let m = 0; m < 7; m++) leaf(leaves, x + (hash(k, m) - 0.5) * 0.1, 2.9 - len * m / 6.5, z - 0.04 - 0.02 * m, 0.075 + 0.03 * hash(m, k), hash(k * 3, m) * 3, GREEN[(k + m) % 3]);
      for (let m = 0; m < 5; m++) leaf(leaves, -1.4 + k * 0.42 + (hash(k, 20) - 0.5) * 0.2 + (m - 2) * 0.06, 1.2 + 0.16 * hash(k, m) + (2 - Math.abs(m - 2)) * 0.07, Z - 0.3, 0.17, (m - 2) * 0.5, GREEN[(k + m) % 3]);
    }
    const blooms = [[-1.5, 2.72, RED], [-0.85, 2.5, PINK], [-0.3, 2.78, RED], [0.25, 2.45, RED], [0.7, 2.68, PINK], [-1.15, 2.2, PINK]].map(([x, y, ink]) => flower(ink, x, y, Z - 0.5, x * 3, 0, -1.2));
    hang(noShadow(shaded(behind, [leaves, ...blooms, carve("cow", 0.17, OCHRE, onBack(2.62, 0.66)), carve("bitcoin", 0.095, [112, 100, 80], onBack(-3, 3))])), "back");
    yield* pause(slice);

    // The wall round the way in, and the hallway.
    const arch = (x, y) => Math.abs(x) < HX - 0.02 && y < 3.72 - 0.5 * Math.pow(Math.abs(x) / HX, 2.4);
    hang(noShadow(shaded([surface(22, 11, (u, v) => {
      const x = span(u, X), y = rise(v);
      return [x, y, front + 0.05 + 0.1 * fbm(x + 31, y) + skirt(y) + corner(X - Math.abs(x)) + (arch(x, y) ? 0 : 0.12 * Math.exp(-Math.max(0, Math.abs(x) - HX) / 0.3))];
    }, centre, { skip: arch })])), "entrance");
    const rand = mulberry32(1313), drips = [];
    if (hallway) {
      const end = -Z + 0.3, steps = Math.ceil(long * 3.4), inside = (z) => z > mouth + 0.35, hall = [];
      const roof = (x, z) => 3.86 - 0.5 * Math.pow(Math.abs(x) / HX, 2.4) - 0.14 * fbm(x * 1.3 + 60, z * 1.1) - 0.3 * Math.exp(-(((z + 6.3) / 0.6) ** 2));
      const wall = (s, z, y) => s * (HX - 0.03 - 0.09 * fbm(z * 1.2 + s * 9, y * 1.2) - 0.1 * Math.exp(-y / 0.35) - 0.22 * Math.pow(y / 3.75, 5) - ribs(z, y, s) * 0.6);
      for (const s of [-1, 1]) hall.push(surface(steps, 10, (u, v) => { const z = mix(mouth, end, u), y = 3.75 * v; return [wall(s, z, y), y, z]; }, (x, y, z) => [0, 1.5, z]));
      hall.push(surface(8, steps, (u, v) => { const x = mix(-HX - 0.02, HX + 0.02, u), z = mix(mouth, end, v); return [x, roof(x, z), z]; }, (x, y, z) => [0, 1.5, z]));
      for (let k = 0; k < 16; k++) { const x = (rand() * 2 - 1) * (HX - 0.2), z = mix(-6.9, -Z + 0.1, rand()), l = 0.18 + rand() * 0.6; if (inside(z) && (Math.abs(x) > 0.55 || l < 0.4)) hall.push(spike(x, z, roof(x, z) + 0.05, -l, 0.05 + l * 0.1, k + 300)); }
      for (const [x, z, l, r] of [[0.98, -5.2, 0.42, 0.12], [-0.95, -4.9, 0.6, 0.14], [-0.98, -6.3, 0.36, 0.11]]) if (inside(z)) hall.push(spike(x, z, -0.03, l, r, x * 7 + z));
      for (const [s, z] of [[-1, -5.95], [1, -6.5], [1, -5.25], [-1, -4.85]]) if (inside(z - 0.3)) hall.push(pillar(s * (HX + 0.06), z, 5, 8, (t, a) => (0.1 + 0.3 * Math.pow(1 - t, 0.7)) * (1 + 0.12 * Math.sin(a * 4 + z)), (t) => 2.8 * t - 0.02, { ink: paler(0.3) }));
      // The lip on the room's side of the shared door, closing the gap to the rock.
      const lip = (a, out) => { const c = Math.cos(a), s = Math.sin(a), k = out ? Math.min(1.36 / Math.max(1e-6, Math.abs(c)), 4.2 / Math.max(1e-6, s)) : 1.08; return [c * k, out ? Math.min(4.2, s * k) : 3.1 * Math.pow(s, 0.45) * (0.97 + 0.04 * Math.sin(a * 5))]; };
      hall.push(surface(28, 1, (u, v) => [...lip(u * Math.PI, v > 0.5), mouth + (v ? 0.04 : 0)], [0, 1.5, mouth - 5], { ink: paler(0.4), gain: 0.6 }), surface(28, 1, (u, v) => { const p = lip(u * Math.PI, false); return [p[0] * (1 + 0.06 * v), p[1] * (1 + 0.06 * v), mouth + 0.5 * v]; }, [0, 1.3, mouth + 0.3], { ink: paler(0.4), gain: 0.7 }));
      const root = lit([128, 112, 90], 0.6, 3, -6, 1.5);
      hall.push(rope([[0.5, 3.4, -4.4], [0.7, 3.5, -5.2], [0.4, 3.45, -5.9], [0.8, 3, -6.3], [0.98, 1.3, -6.5]], 0.035, 0.014, root, 0.7, 6, 12), rope([[-0.4, 3.5, -4.4], [-0.75, 3.45, -5.3], [-0.9, 3, -5.7], [-1, 1.9, -5.8]], 0.03, 0.012, root, 0.7, 6, 10));
      // A low lip of rimstone keeps the hallway's water to one side, off the way through.
      hall.push(rope([[1.05, 0.05, -6.62], [0.7, 0.05, -6.6], [0.52, 0.05, -6.1], [0.56, 0.05, -5.5], [0.5, 0.05, -4.9], [0.62, 0.05, -4.45]], 0.05, 0.05, lit([226, 220, 202], 0.2, 0.2, -5.6), 0.75, 5, 16));
      hang(noShadow(shaded(hall, [carve("cacao", 0.12, OCHRE, (u, v) => [wall(-1, -5.45 - u, 1.5 + v) + OFF, 1.5 + v, -5.45 - u]), carve("barley", 0.135, CHISEL, (u, v) => [wall(1, -5.9 + u, 1.25 + v) - OFF, 1.25 + v, -5.9 + u])])), "hall");
      hang(hallPicture(-4.5 - gate + 0.4), "hall", 0, 0.012, 0, flatUp());
      yield* pause(slice);
    }

    // The ceiling with its stalactites, straws and hanging spar.
    const spar = (x, y, z, n, s, ink, down = false) => Array.from({ length: n }, (_, k) => {
      const len = s * (0.5 + hash(k, 3) * 0.9), r = s * 0.13, geo = lathe({ profile: [[r * 0.75, 0], [r, len * 0.2], [r * 0.85, len * 0.78], [0, len]], segments: 6, color: (t) => hex(blend(ink.map((v) => v * 0.55), [226, 232, 236], t * 0.55)), emissive: 0.62 });
      return moved(turnedY(turnedZ(geo, (hash(k, 5) - 0.5) * 1.3 + (down ? Math.PI : 0)), hash(k, 6) * TAU), x + (hash(k, x) - 0.5) * s * 0.9, y - 0.02, z + (hash(k, z) - 0.5) * s * 0.9);
    });
    const ICE = [150, 214, 238], AMBER = [236, 190, 120];
    const over = [surface(16, 20, (u, v) => { const x = span(u, X), z = span(v, Z); return [x, ceiling(x, z), z]; }, centre)];
    for (let k = 0; k < 70; k++) {
      const x = (rand() * 2 - 1) * (X - 0.25), z = (rand() * 2 - 1) * (Z - 0.25), wet = inPool(x, z) > 0.05, side = X - Math.abs(x) < 0.7 || Z - Math.abs(z) < 0.7;
      if (!wet && !side && rand() < 0.75) continue;
      if (Math.hypot(x - COLUMN.x, z - COLUMN.z) < 0.7 || x > 1.35 && z > 0.9 || x > -1.5 && x < 1 && z > 3) continue;
      const len = wet ? 0.5 + rand() : 0.25 + rand() * 0.7, y = ceiling(x, z);
      over.push(spike(x, z, y + 0.06, -len, 0.07 + len * 0.1 + rand() * 0.04, k));
      if (wet && len > 0.9 && drips.length < 2) drips.push([x, y - len, z]);
    }
    over.push(spike(3.02, -2.93, ceiling(3, -2.95) + 0.06, -(ceiling(3, -2.95) - 1.9), 0.24, 202));
    for (let k = 0; k < 16; k++) { const s = k < 8, x = (s ? -2.6 : 1.4) + (rand() - 0.5) * 0.7, z = (s ? 1.2 : -1.2) + (rand() - 0.5) * 0.7, y = ceiling(x, z), len = 0.12 + rand() * 0.3; over.push(rope([[x, y + 0.03, z], [x, y - len, z]], 0.012, 0.012, lit([228, 224, 210], x, y, z, 1.6), 0.7, 4, 1)); }
    // The vine over the pool's step drops the flowers.
    const vx = STEP.x + 0.25, vz = STEP.z + 0.15, vt = ceiling(vx, vz), vine = M.geometry();
    over.push(rope([[vx, vt + 0.1, vz], [vx + 0.05, vt - 0.5, vz + 0.03], [vx - 0.04, vt - 1, vz - 0.02], [vx + 0.02, vt - 1.45, vz]], 0.014, 0.008, "#3d7a34", 0.7, 4, 6));
    for (let k = 0; k < 14; k++) leaf(vine, vx, vt - 0.2 - k * 0.09, vz, 0.11, k * 2.4, GREEN[k % 3]);
    hang(noShadow(shaded(over, [vine, flower(RED, vx + 0.05, vt - 0.55, vz + 0.05, 0.3, 1.2), flower(PINK, vx - 0.06, vt - 0.95, vz - 0.03, 2, -1.1), flower(RED, vx + 0.03, vt - 1.4, vz + 0.02, 1, 1.4),
      ...spar(-1, ceiling(-1, 0.9) + 0.05, 0.9, 8, 0.7, ICE, true), ...spar(1.3, ceiling(1.3, -2.3) + 0.05, -2.3, 7, 0.55, AMBER, true)])), "hall");
    yield* pause(slice);

    // ---- what stands on the floor: columns, stalagmites, the basin, stones, crystals and finds ----
    const ground = [];
    // Its thin render mesh is only a little finer than what an Ooga meets.
    const post = (x, z, r, h) => solid.push(moved(lathe({ profile: [[0, 0], [r, 0], [r * 0.8, h * 0.6], [r * (h > 3 ? 1 : 0.35), h], [0, h]], segments: 8, color: "#888888" }), x, 0, z));
    ground.push(pillar(COLUMN.x, COLUMN.z, 12, 12, (t, a) => { const y = t * TOP; return (0.2 + 0.32 * Math.exp(-y / 0.5) + 0.46 * Math.exp(-(TOP - y) / 0.55)) * (1 + 0.1 * Math.sin(a * 6 + y * 1.3) + 0.07 * Math.sin(a * 11 + 2)) + 0.05 * Math.sin(y * 4 + a); }, (t) => t * (TOP + 0.15) - 0.05, { gain: 1.3, ink: paler(0.45) }));
    ground.push(pillar(SLIM.x, SLIM.z, 8, 8, (t, a) => (0.11 + 0.26 * Math.exp(-t * 9.3) + 0.3 * Math.exp(-(1 - t) * 8.4)) * (1 + 0.1 * Math.sin(a * 5 + t * 6)), (t) => t * (TOP + 0.2) - 0.05, { gain: 1.1, ink: paler(0.3) }));
    post(COLUMN.x, COLUMN.z, 0.34, 4.2); post(SLIM.x, SLIM.z, 0.2, 4.2);
    [[-3.2, -0.5, 0.9, 0.2], [3.2, -3.4, 1.25, 0.24], [-1.2, -4, 0.7, 0.18], [1, 0.45, 0.45, 0.14], [-3.3, 4, 0.8, 0.2], [1.3, 4, 0.55, 0.15], [-3.3, -4.1, 1.2, 0.24], [-1.85, -4.15, 0.85, 0.2], [1.8, -4.2, 1.05, 0.22], [2.45, -4.15, 0.55, 0.15], [3.3, -0.3, 0.9, 0.2], [-3.3, -1.5, 1.3, 0.26],
      [-2.7, -3.6, 0.6, 0.16], [-2.4, -0.9, 0.5, 0.14], [3.1, -1, 0.45, 0.13], [3, -2.95, 1.75, 0.26]].forEach(([x, z, len, r], k) => { ground.push(spike(x, z, -0.03, len, r, k + 80)); if (len > 0.65) post(x, z, r, len * 0.9); });
    yield* pause(slice);
    // The basin: flowstone climbs from the floor to the crest; inside, ledges step down to the eye.
    const RINGS = [[0, 0, 0], [0, 0.06, 0.11], [0.3, 0, 0.13], [0.36, 0, 0.19], [0.7, 0, 0.2], [0.76, 0, 0.25], [0.96, 0, 0.26], [1.03, 0, 1], [1.12, 0, 0.62], [1.2, 0, 0.3], [1.3, 0, 0.08], [1.42, 0, 0]];
    ground.push(stand(surface(48, RINGS.length - 1, (u, v) => {
      const a = u * TAU, [k, wide, h] = RINGS[Math.round(v * (RINGS.length - 1))], wob = k > 1.05 ? 1 + 0.28 * Math.sin(a * 7 + k * 9) * (k - 1) : 1, p = poolPt(a, k < 1 ? 1 : k * wob), f = Math.min(1, k / 0.96), e = EYE.r * (1 + wide) * (1 + 0.08 * Math.sin(3 * a));
      return [k < 1 ? mix(EYE.x + Math.cos(a) * e, p.x, f) : p.x, k < 1 ? h : h * crest(a), Math.min(4.3, k < 1 ? mix(EYE.z + Math.sin(a) * e * 0.9, p.z, f) : p.z)];
    }, UP, { gain: 1.15, ink: (x, y, z) => { const q = inPool(x, z); return q > 0.03 ? blend([176, 206, 204], [28, 96, 160], ease(0.02, 0.6, q)) : blend(rock(x, y, z), [232, 224, 202], 0.45); } })));
    // The water spills over its three lowest places.
    const low = Array.from({ length: 64 }, (_, n) => n / 64 * 2.6 - 2.5).sort((a, b) => crest(a) - crest(b)), spills = [];
    for (const a of low) if (spills.length < 3 && spills.every((b) => Math.abs(a - b) > 0.7)) spills.push(a);
    for (const a of spills) { const at = (k, y) => { const p = poolPt(a, k); return [p.x, y, p.z]; }, c = crest(a); ground.push(rope([at(0.99, WATER + 0.006), at(1.04, c + 0.014), at(1.12, 0.62 * c + 0.03), at(1.2, 0.3 * c + 0.035), at(1.33, 0.085)], 0.045, 0.08, (t) => t > 0.85 ? "#dcf0f4" : "#8cc6dc", 0.6, 5, 8)); }
    const worn = () => [200, 190, 166];
    ground.push(stand(slab(STEP.x, STEP.z, 0.42, 0.17, 1.3, worn)), stand(slab(poolPt(-0.92, 1.3).x, poolPt(-0.92, 1.3).z, 0.36, 0.33, 2.1, worn)));
    // Dry stones from the landing to the bed and the window. The shore by the bed stays flat, where the sleeper steps off.
    [[-0.45, -4.05, 1, 0.14], [0.45, -3, 0.4, 0.13], [0.75, -2.25, 0.38, 0.13], [0.85, -1.45, 0.4, 0.13], [1, -0.65, 0.38, 0.13], [1.2, 0.15, 0.4, 0.13], [1.25, 0.95, 0.38, 0.13], [1.65, -1.95, 0.33, 0.13], [2.4, -1.9, 0.42, 0.13], [0.45, 3.85, 0.8, 0.16]].forEach(([x, z, r, h], k) => ground.push(stand(slab(x, z, r, h, k * 1.7))));
    for (const [x, z, r, s] of [[-0.25, 3.5, 0.28, 0.9], [-0.8, 3.82, 0.3, 1.7], [-1.35, 4, 0.26, 2.6]]) ground.push(stand(slab(x, z, r, WATER + 0.045, s, worn)));
    ground.push(stand(pillar(-2.75, 3.35, 5, 10, (t, a) => 0.42 * (1 + 0.15 * Math.sin(a * 2 + 1) + 0.1 * Math.sin(a * 5)) * Math.cos(t * 1.45), (t) => 0.11 + 0.39 * Math.sin(t * 1.57), { toward: (x, y, z) => [x + (x + 2.75) * 5, y + 2, z + (z - 3.35) * 5], ink: worn })));
    ground.push(stand(surface(14, 4, (u, v) => { const k = Math.round(v * 4), w = 0.3 + 0.12 * Math.sin(u * 7); return [mix(-1.9, 0.3, u), [0.065, 0.375, 0.395, 0.395, 0.385][k], Z - [w + 0.06, w + 0.03, w * 0.7, w * 0.3, 0][k] - 0.05]; }, [0, 3, 0], { ink: worn })));
    yield* pause(slice);
    // Turtle on the basking rock, cowries in the shallows, the worm bowl on the rim, fallen flowers, spar.
    const small = [], T = (g, x, y, z) => moved(turnedY(g, 2.3), -2.73 + x, 0.49 + y, 3.33 + z);
    const shell = lathe({ profile: [[0.18, 0.05], [0.215, 0.08], [0.19, 0.14], [0.12, 0.2], [0, 0.225]], segments: 10, color: (t) => t < 0.3 ? "#b59c42" : t > 0.7 ? "#5f8f3a" : "#3f6b2a", emissive: 0.5 });
    small.push(T(shell, 0, 0, 0), T(rope([[0, 0.09, 0.14], [0, 0.1, 0.24], [0, 0.11, 0.3]], 0.03, 0.045, "#6b7a3a", 0.5, 6, 3), 0, 0, 0));
    for (const [x, z] of [[-0.17, -0.15], [0.17, -0.15], [-0.17, 0.14], [0.17, 0.14]]) small.push(T(rope([[x * 0.7, 0.07, z * 0.8], [x * 1.2, 0.03, z * 1.25]], 0.035, 0.03, "#6b7a3a", 0.5, 5, 1), 0, 0, 0));
    for (const [x, z, turn] of [[-0.85, -2.95, 0.4], [-0.72, -2.8, 2.1], [-0.98, -2.75, 4], [1.6, 0.6, 1]]) small.push(moved(turnedY(turnedZ(lathe({ profile: [[0, -0.045], [0.026, -0.024], [0.03, 0.006], [0.018, 0.033], [0, 0.045]], segments: 7, color: (t) => t > 0.5 ? "#f4ecd8" : "#cfae78", emissive: 0.65 }), 1.5), turn), x, 0.08, z));
    small.push(clay(BOWL.x, BOWL.y, BOWL.z, 0.13, "#a85f38"));
    for (let k = 0; k < 5; k++) small.push(rope([[BOWL.x - 0.05 + k * 0.025, BOWL.y + 0.045, BOWL.z - 0.05], [BOWL.x - 0.02 + k * 0.014, BOWL.y + 0.08, BOWL.z + 0.014 * k], [BOWL.x + 0.05 - k * 0.02, BOWL.y + 0.055, BOWL.z + 0.055]], 0.009, 0.007, "#d9778a", 0.7, 4, 3));
    small.push(flower(PINK, STEP.x + 0.4, SHALLOWS + 0.006, STEP.z - 0.7, 0.4), flower(RED, 1.75, SHALLOWS + 0.006, -0.9, 2));
    const seat = (x, z) => inPool(x, z) > 0.03 ? WATER : 0;
    for (const [x, z, n, s, ink] of [[-3.25, 1.45, 9, 0.9, ICE], [-3.3, 2, 4, 0.3, AMBER], [-1, 4.08, 4, 0.26, ICE], [3.2, 0.65, 8, 0.6, AMBER], [1.35, 4.15, 6, 0.55, ICE], [-3.3, -3.3, 6, 0.55, ICE], [3.35, -1, 4, 0.3, ICE], [-2.9, -0.85, 3, 0.2, ICE]]) small.push(...spar(x, seat(x, z), z, n, s, ink));
    if (hallway) small.push(...spar(-0.95, 0, -6, 5, 0.42, ICE), ...spar(0.98, 0, -5.7, 5, 0.3, AMBER));
    hang(noShadow(shaded(ground, small)));
    yield* pause(slice);

    // ---- the water and the floor under it ----
    hang(floorPicture(), null, 0, 0.012, 0, flatUp());
    yield* pause(slice);
    const pool = M.geometry(), mid = M.pushVert(pool, POOL.x, WATER, POOL.z), brim = Array.from({ length: 64 }, (_, n) => { const p = poolPt(n / 64 * TAU); return M.pushVert(pool, p.x, WATER, p.z); });
    brim.forEach((a, n) => pool.faces.push({ i: [mid, brim[(n + 1) % 64], a], color: [22, 104, 176], emissive: 0.4, lake: true }));
    pool.glass = 0.34;
    const water = hang(noShadow(pool));
    const sheet = M.geometry(), wade = (x0, z0, x1, z1) => {
      const v = [[x0, z0], [x0, z1], [x1, z1], [x1, z0]].map(([x, z]) => M.pushVert(sheet, x, SHALLOWS, z));
      for (const i of [[v[0], v[1], v[2]], [v[0], v[2], v[3]]]) sheet.faces.push({ i, color: [20, 100, 164], emissive: 0.2, lake: true });
    };
    for (let i = 0; i < 15; i++) for (let j = 0; j < 18; j++) {
      const x0 = -3.73 + i * 0.4973, x1 = x0 + 0.4973, z0 = j * 0.5 - 4.5, z1 = z0 + 0.5, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
      if ([[x0, z0], [x0, z1], [x1, z0], [x1, z1]].every(([px, pz]) => inPool(px, pz) > 0) || x > 0.65 && z > 1.6 && z < 3.9 || z1 < front) continue;
      wade(x0, z0, x1, z1);
    }
    if (hallway && mouth < -6.6) for (let k = 0; k < 4; k++) wade(0.54, -6.6 + k * 0.525, HX - 0.04, -6.6 + (k + 1) * 0.525);
    sheet.glass = 0.28;
    hang(noShadow(sheet));

    // ---- light: glows, beams from the window and the water's net on the wall ----
    const lamps = [];
    const lamp = (geometry, x, y, z, scale, day, night, rotation = flatUp()) => { const node = hang(geometry, null, x, y, z, rotation, scale); lamps.push({ node, day, night }); return node; };
    lamp(glowPlane("110,205,240"), -3.1, WATER + 0.03, 1.65, 1.7, 0.18, 0.9);
    lamp(glowPlane("236,180,100"), 3.1, 0.1, 0.65, 1.5, 0.08, 0.8);
    const halo = lamp(glowPlane("120,190,255", 0.9), EYE.x, 0.03, EYE.z, 1.9, 0.12, 0.75);
    const ray = M.geometry(), rows = [0, 0.35, 0.7, 1].map((x) => Array.from({ length: 12 }, (_, i) => { const r = mix(0.34, 0.66, x); return M.pushVert(ray, x * 2.7, Math.cos(i / 12 * TAU) * r, Math.sin(i / 12 * TAU) * r * 1.5); }));
    for (let j = 0; j < 3; j++) for (let i = 0; i < 12; i++) { const n = (i + 1) % 12, q = [rows[j][i], rows[j + 1][i], rows[j + 1][n], rows[j][n]]; ray.faces.push({ i: q, color: [255, 246, 216], emissive: 1 }, { i: [...q].reverse(), color: [255, 246, 216], emissive: 1 }); }
    ray.glass = 0.2; ray.lightBeam = 3.9;
    const beams = [[[-0.4, 2.05], [-1.7, 2.7], 1], [[0.35, 2.25], [-0.55, 2.75], 0.42]].map(([[x, y], [tx, tz], thin]) => {
      const dx = tx - x, dy = WATER - y, dz = tz - Z + 0.1, node = hang(noShadow(ray), null, x, y, Z - 0.1, { x: 0, y: Math.atan2(-dz, dx), z: Math.asin(dy / Math.hypot(dx, dy, dz)) });
      node.scale.y = node.scale.z = thin;
      lamps.push({ node, day: 0.8, night: 0.28 });
      return node;
    });
    const net = canvasOf(192, 192), ng = net.getContext("2d");
    cellNet(ng, 90, 192, 192, 0.12, mulberry32(9), 12, 3);
    ng.globalCompositeOperation = "destination-in";
    const fade = ng.createRadialGradient(96, 96, 14, 96, 96, 94); fade.addColorStop(0, "#000"); fade.addColorStop(1, "transparent"); ng.fillStyle = fade; ng.fillRect(0, 0, 192, 192);
    const caustic = lamp(picture(net, [-0.5, -0.5, 1, 1], 0.07), -X + 0.42, 1.35, 2.6, 4, 0.8, 0.45, { x: 0, y: Math.PI / 2, z: 0 });
    yield* pause(slice);

    // ---- what moves ----
    const KIN = [["#f08fb2", "#ff3f86", "#ffd0e0"], ["#f2b740", "#ff7a1a", "#ffe59a"], ["#b094f2", "#7a48ff", "#e2d4ff"], ["#86d2ee", "#22b4ff", "#d8f6ff"]];
    const axolotls = [];
    for (const kin of KIN) { axolotls.push(hang(axolotl(...kin), null, EYE.x, 0.05, EYE.z, undefined, 1.55)); yield* pause(slice); }
    // Fish round the pool, one drifting shoal.
    const fish = [];
    [[0.9, 0.15], [0.75, 0.3], [1, 0.4], [0.65, 0.1], [0.83, 0.52], [-1.25, 0.2], [-1.35, 0.45], [0.05, 1.35], [-0.15, 1.45], [0.5, -0.65], [0.6, -0.8]].forEach(([x, z], k) => {
      const tail = M.geometry();
      two(tail, [[0, 0, 0.056], [0, 0.028, 0.1], [0, -0.028, 0.1]], [222, 176, 52]);
      const body = turnedX(lathe({ profile: [[0, -0.062], [0.018, -0.038], [0.022, 0], [0.015, 0.038], [0.005, 0.062]], segments: 5, color: (t) => t > 0.75 ? "#e2b23a" : "#33414e", emissive: 0.5 }), Math.PI / 2);
      fish.push(moved(turnedY(merge(body, tail), Math.atan2(-z, x) + Math.PI + (hash(k, 1) - 0.5) * 0.6), x, WATER - 0.05, z));
    });
    const shoal = hang(noShadow(merge(...fish)), null, POOL.x, 0, POOL.z);
    const green = iguana(), bird = warbler();
    // Where each iguana basks: the window's ledge, the pool's step and a small one on the bed's rock.
    const HOMES = [[0.62, 0.172, 3.85, 2.2, 1.15], [STEP.x - 0.12, 0.182, STEP.z + 0.1, 0.9, 0.85], [BED.x - 0.78, 0.335, BED.z + 1.25, 2.9, 0.65]];
    const iguanas = HOMES.map(([x, y, z, turn, scale]) => hang(green, null, x, y, z, { x: 0, y: turn, z: 0 }, scale));
    const PERCHES = [[-1.3, 1.55, Z - 0.58, 2.4], [0.42, 1.45, Z - 0.58, 0.6], [3.14, MINER.y1 + 0.5, -1.75, 2.9], [0.75, 0.143, -2.3, -1.9]];
    const warblers = [0, 1, 2].map((k) => hang(bird, null, ...PERCHES[k].slice(0, 3), { x: 0, y: PERCHES[k][3], z: 0 }, 1.7));
    const FALLS = [{ from: [vx - 0.06, vt - 0.95, vz - 0.03], to: [STEP.x + 0.16, 0.19, STEP.z - 0.12] }, { from: [0.25, 2.45, Z - 0.5], to: [0.28, 0.18, 3.72] }];
    const falling = [PINK, RED].map((ink, k) => hang(noShadow(hibiscus(ink)), null, ...FALLS[k].from));
    const bead = noShadow(lathe({ profile: [[0, 0.05], [0.012, 0.03], [0.02, 0], [0.014, -0.017], [0, -0.022]], segments: 6, color: "#dff6ff", emissive: 0.9 }));
    const rc = canvasOf(64, 64), rg = rc.getContext("2d");
    for (const [r, a, w] of [[28, 0.4, 1.4], [19, 0.8, 2]]) { rg.strokeStyle = `rgba(225,250,255,${a})`; rg.lineWidth = w; rg.beginPath(); rg.arc(32, 32, r, 0, TAU); rg.stroke(); }
    const ringPlane = picture(rc, [-0.5, -0.5, 1, 1], 0.7);
    const drops = drips.map(([x, y, z]) => ({ x, y, z, node: hang(bead, null, x, y, z), ring: hang(ringPlane, null, x, WATER + 0.008, z, flatUp(), 0.3), splash: -9 }));
    const worm = noShadow(rope([[-0.045, 0, 0.01], [-0.015, 0.012, -0.012], [0.015, -0.006, 0.012], [0.045, 0.006, -0.008]], 0.011, 0.008, "#e0788c", 0.75, 5, 6));
    const worms = [0, 1].map(() => { const node = hang(worm, null, BOWL.x, BOWL.y, BOWL.z); node.visible = false; return { node, state: 0, t: 0, x0: 0, y0: 0, z0: 0, x1: 0, z1: 0 }; });
    // The branches over the miner's hole hang from a bough in two halves that part.
    const branches = [-1, 1].map((s) => {
      const stems = [], lv = M.geometry(), wood = lit([112, 94, 70], MINER.x, 1.4, hz);
      stems.push(rope([[0.03, 0.02, 0], [0.01, 0.06, s * 0.5], [0.09, 0.45, s * 0.95]], 0.04, 0.028, lit([124, 104, 80], MINER.x, 1.8, hz), 0.7, 6, 8));
      for (let k = 0; k < 7; k++) {
        const z = s * (0.03 + k * 0.075 + 0.02 * hash(k, 7)), len = 0.85 + 0.55 * hash(k, s + 3);
        stems.push(rope([[0, 0, z], [-0.02, -len * 0.5, z + 0.02 * s], [0, -len, z - 0.01]], 0.014, 0.007, wood, 0.7, 4, 6));
        for (let m = 0; m < 9; m++) {
          const x = -0.03 - 0.01 * (m % 2), y = -0.08 - m * len / 9.4, q = z + (hash(k, m) - 0.5) * 0.07, size = 0.15 + 0.05 * hash(m, k + 9), a = hash(k, m * 3) * 0.8 - 0.4, c = Math.cos(a) * size, n = Math.sin(a) * size;
          two(lv, [[x, y, q], [x + n * 0.25, y - size * 0.4, q + c * 0.28], [x, y - size, q + c * 0.06], [x + n * 0.25, y - size * 0.4, q - c * 0.28]], GREEN[(k * 2 + m) % 3], 0.55);
        }
      }
      return hang(noShadow(shaded(stems, [lv])), "right", MINER.x - 0.16, MINER.y1 + 0.42, hz);
    });
    const blades = [M.box({ w: 0.012, h: 0.03, d: 0.03, color: "#c9a24a", emissive: 0.4 })];
    for (let k = 0; k < 5; k++) blades.push(turnedX(M.box({ w: 0.004, h: 0.075, d: 0.032, color: "#7f8892", emissive: 0.4, offset: { y: 0.045 } }), k / 5 * TAU));
    const fan = hang(noShadow(merge(...blades)), "right", 3.3, y0 + 0.13, hz - 0.09);
    const glint = lamp(glowPlane("90,255,140", 1.2), MINER.x - 0.12, y0 + 0.12, hz + 0.1, 0.3, 0.45, 0.8, { x: 0, y: -Math.PI / 2, z: 0 });
    cutaway?.right.push(glint);
    const stone = hang(raiStone(), "entrance", RAI.open.x, RAI.open.y, RAI.z, { x: 0, y: 0, z: -RAI.open.x / RAI.r });
    // Only the open place is solid. Shut, a body walks through it, so a late or missing roll never holds anyone.
    solid.push(moved(turnedX(lathe({ profile: [[0, -0.15], [0.6, -0.15], [RAI.r, 0], [0.6, 0.15], [0, 0.15]], segments: 12, color: "#888888" }), Math.PI / 2), RAI.open.x, RAI.open.y, RAI.z));
    if (cutaway) for (const beam of beams) cutaway.back.push(beam);
    cutaway?.left.push(caustic);
    // One mesh, in the room's place, for everything there is to stand on or walk round.
    // The room itself, not a prop on its floor: a walker stops at its rock and is never led round it.
    const footing = createNode({ geometry: merge(...solid), position: group.position, rotation: group.rotation });
    footing.noPass = true;

    // ---- the day and the night: rock and plants dim, water, crystals and animals keep some of their own light ----
    const bright = new Set([water, ...axolotls, ...lamps.map((l) => l.node), ...drops.map((d) => d.ring), glint]);
    const dims = group.children.filter((node) => !bright.has(node));
    let shown = -1;
    const mood = (day) => {
      if (Math.abs(day - shown) < 0.004) return;
      shown = day;
      for (let i = 0; i < dims.length; i++) dims[i].glow = mix(0.24, 1, day);
      for (let i = 0; i < lamps.length; i++) lamps[i].node.glow = mix(lamps[i].night, lamps[i].day, day);
      water.glow = mix(0.45, 1, day);
      for (let i = 0; i < axolotls.length; i++) axolotls[i].glow = 1;
    };
    mood(1);

    // ---- feeding ----
    const N = axolotls.length, ax = new Float32Array(N), az = new Float32Array(N), ah = new Float32Array(N), av = new Float32Array(N), gulp = new Float32Array(N), beat = new Float32Array(N);
    for (let i = 0; i < N; i++) { const a = i / N * TAU; ax[i] = EYE.x + Math.cos(a) * 0.5; az[i] = EYE.z + Math.sin(a) * 0.5; ah[i] = a + Math.PI / 2; axolotls[i].position.x = ax[i]; axolotls[i].position.z = az[i]; axolotls[i].rotation.y = Math.PI / 2 - ah[i]; }
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)"), c = Math.cos(yaw), s = Math.sin(yaw), hand = { x: BOWL.x, z: BOWL.z };
    let turn = 0, last = 0, parted = 0, partUntil = 0, clock = 0, rolled = 1, rollUntil = 0;
    const throwWorm = () => {
      const w = worms[turn];
      turn = (turn + 1) % worms.length;
      // A hand's width apart, always into the eye where the axolotls can reach.
      const a = Math.atan2(hand.z - EYE.z, hand.x - EYE.x) + (turn ? 0.5 : -0.4);
      w.state = 1; w.t = 0; w.x0 = hand.x; w.y0 = 1.05; w.z0 = hand.z;
      w.x1 = EYE.x + Math.cos(a) * 0.42; w.z1 = EYE.z + Math.sin(a) * 0.42;
      w.node.visible = true;
      if (calm.matches) { w.t = 1; w.node.position.x = w.x1; w.node.position.z = w.z1; }
    };
    const feed = { kind: "bedroom", label: "FEED", hint: "Drop the axolotls a worm", use: throwWorm };
    // Asked for a body standing still on the floor. Beside the bowl it may feed; by the miner's hole the branches part.
    const nearby = (x, feet, z) => {
      if (feet < room.floor - 0.1 || feet > room.floor + 0.9) return null;
      const dx = x - room.x, dz = z - room.z, lx = c * dx - s * dz, lz = s * dx + c * dz;
      if ((lx - PEEK.x) ** 2 + (lz - PEEK.z) ** 2 < 1) partUntil = clock + 1.5;
      if ((lx - BOWL.x) ** 2 + (lz - BOWL.z) ** 2 > 1.2) return null;
      hand.x = lx; hand.z = lz;
      return feed;
    };
    const swim = (dt, now) => {
      for (let j = 0; j < worms.length; j++) {
        const w = worms[j], p = w.node.position;
        if (!w.state) continue;
        w.t += dt;
        if (w.state === 1) {
          const u = Math.min(1, w.t / 0.7);
          p.x = mix(w.x0, w.x1, u); p.z = mix(w.z0, w.z1, u); p.y = mix(w.y0, WATER, u) + 1.4 * u * (1 - u);
          w.node.rotation.x = u * 8;
          if (u === 1) { w.state = 2; w.t = 0; const d = drops[j % drops.length]; if (d) { d.splash = now; d.ring.position.x = p.x; d.ring.position.z = p.z; } }
        } else {
          p.y = Math.max(0.13, WATER - 0.02 - w.t * 0.05);
          w.node.rotation.x = 0; w.node.rotation.y = Math.sin(w.t * 5) * 0.5;
          if (w.t > 14) { w.state = 0; w.node.visible = false; }
        }
      }
      for (let i = 0; i < N; i++) {
        let food = -1, best = 9;
        for (let j = 0; j < worms.length; j++) if (worms[j].state === 2) {
          const d = Math.hypot(worms[j].node.position.x - ax[i], worms[j].node.position.z - az[i]);
          // Only the nearest goes; the others keep to themselves.
          let first = true;
          for (let k = 0; k < N; k++) if (k !== i && Math.hypot(worms[j].node.position.x - ax[k], worms[j].node.position.z - az[k]) < d) first = false;
          if (first && d < best) { best = d; food = j; }
        }
        const out = Math.hypot(ax[i] - EYE.x, az[i] - EYE.z);
        let want = 0.7 * Math.sin(now * (0.23 + i * 0.05) + i * 2.1), goal = 0.05 + 0.035 * Math.sin(now * 0.31 + i * 1.7);
        const target = food >= 0 ? Math.atan2(worms[food].node.position.z - az[i], worms[food].node.position.x - ax[i]) : out > 0.5 ? Math.atan2(EYE.z - az[i], EYE.x - ax[i]) : NaN;
        if (target === target) { let d = target - ah[i]; d -= TAU * Math.round(d / TAU); want = d * (food >= 0 ? 4 : 1.2 + 4 * (out - 0.5)); }
        if (food >= 0) goal = 0.38 * Math.min(1, 0.3 + best);
        ah[i] += clamp(want, -4, 4) * dt;
        av[i] += (goal - av[i]) * (1 - Math.exp(-dt * 3));
        ax[i] += Math.cos(ah[i]) * av[i] * dt; az[i] += Math.sin(ah[i]) * av[i] * dt;
        const far = Math.hypot(ax[i] - EYE.x, az[i] - EYE.z);
        if (far > 0.62) { ax[i] = EYE.x + (ax[i] - EYE.x) * 0.62 / far; az[i] = EYE.z + (az[i] - EYE.z) * 0.62 / far; }
        if (food >= 0 && best < 0.26) { worms[food].state = 0; worms[food].node.visible = false; gulp[i] = 1; }
        gulp[i] = Math.max(0, gulp[i] - dt * 0.8);
        beat[i] += dt * (2 + av[i] * 22);
        const node = axolotls[i], p = node.position;
        p.x = ax[i]; p.z = az[i]; p.y = 0.05 + 0.035 * i + 0.012 * Math.sin(now * 0.9 + i) + (food >= 0 && best < 0.7 ? 0.05 : 0) * (1 - best);
        node.rotation.y = Math.PI / 2 - ah[i] + 0.12 * Math.sin(beat[i]);
        node.glow = 1 + gulp[i] * 0.9;
      }
      halo.glow = mix(0.75, 0.12, shown) + 0.35 * Math.max(gulp[0], gulp[1], gulp[2], gulp[3]);
    };
    // One flower falls every 40 seconds, by the island's clock so every page sees the same one. The nearest iguana walks
    // over, eats it and goes back to its place in the sun.
    const bask = (t) => {
      const turnOf = Math.floor(t / 40), at = t - turnOf * 40, f = turnOf & 1, { from, to } = FALLS[f];
      for (let k = 0; k < 2; k++) {
        const node = falling[k], p = node.position, a = k === f ? at : 99, u = a < 3 ? a / 3 : 1, home = FALLS[k].from, end = FALLS[k].to, sway = Math.sin(a * 4) * 0.12 * u * (1 - u);
        // Gone once eaten; a new bud opens on the vine before its next turn.
        const size = a < 12 ? 1 : a < 17 ? 1 - (a - 12) / 5 : a < 30 ? 0 : a < 40 ? (a - 30) / 10 : 1, held = a >= 17;
        p.x = held ? home[0] : mix(home[0], end[0], u) + sway; p.y = held ? home[1] : mix(home[1], end[1], u * u * 0.4 + u * 0.6); p.z = held ? home[2] : mix(home[2], end[2], u) + sway;
        node.rotation.y = held ? k : k + u * 5; node.rotation.z = held ? 1.1 : 1.1 * (1 - u);
        node.scale.x = node.scale.y = node.scale.z = Math.max(0.001, size); node.visible = size > 0.01;
      }
      let eater = 0, best = Infinity;
      for (let k = 0; k < HOMES.length; k++) { const d = (HOMES[k][0] - to[0]) ** 2 + (HOMES[k][2] - to[2]) ** 2; if (d < best) { best = d; eater = k; } }
      for (let k = 0; k < HOMES.length; k++) {
        const [x, y, z, rest, scale] = HOMES[k], node = iguanas[k], p = node.position;
        node.rotation.z = 0.05 * Math.max(0, Math.sin(t * 0.7 + k * 2)) * Math.sin(t * 5 + k);
        if (k !== eater) { p.x = x; p.y = y; p.z = z; node.rotation.y = rest + 0.06 * Math.sin(t * 0.21 + k); continue; }
        // Its nose reaches the flower, so its body stops short of it.
        const dx = to[0] - x, dz = to[2] - z, d = Math.hypot(dx, dz), go = Math.max(0, d - 0.33 * scale), face = Math.atan2(-dz, dx);
        const walk = at < 6 ? 0 : at < 11 ? ease(6, 11, at) : at < 19 ? 1 : at < 24 ? 1 - ease(19, 24, at) : 0, look = at < 4 ? 0 : at < 6 ? ease(4, 6, at) : at < 24 ? 1 : 1 - ease(24, 26, at);
        const step = at > 6 && at < 11 || at > 19 && at < 24 ? 1 : 0;
        let swing = face - rest; swing -= TAU * Math.round(swing / TAU);
        p.x = x + dx / d * go * walk; p.z = z + dz / d * go * walk; p.y = y + step * 0.008 * Math.abs(Math.sin(at * 9));
        node.rotation.y = rest + swing * look + step * 0.09 * Math.sin(at * 9);
        if (at > 11.5 && at < 17) node.rotation.z = -0.07 - 0.06 * Math.sin(at * 7);
      }
    };
    const flutter = (t) => {
      for (let k = 0; k < warblers.length; k++) {
        const node = warblers[k], p = node.position, q = t + k * 9, tick = Math.floor(q / 1.7);
        let home = PERCHES[k], y = 0, face = home[3] + (hash(tick, k) - 0.5) * 1.6;
        if (k === 1) {
          // One of them crosses to the stepping stones and back.
          const at = q % 52, u = at < 26 ? ease(24.6, 26, at) : 1 - ease(50.6, 52, at), away = PERCHES[3];
          p.x = mix(home[0], away[0], u); p.z = mix(home[2], away[2], u); y = mix(home[1], away[1], u) + 1.6 * u * (1 - u);
          if (u > 0 && u < 1) { const way = at < 26 ? 1 : -1; face = Math.atan2((home[2] - away[2]) * way, (away[0] - home[0]) * way); y += 0.03 * Math.sin(at * 40); }
        } else y = home[1];
        p.y = y + (hash(tick, k + 7) > 0.7 ? 0.05 * Math.max(0, Math.sin((q / 1.7 - tick) * 9)) * (q / 1.7 - tick < 0.35 ? 1 : 0) : 0);
        node.rotation.y = face;
      }
    };
    const drip = (now) => {
      for (let k = 0; k < drops.length; k++) {
        const d = drops[k], period = 7 + k * 4.3, at = (now + k * 3) % period, fall = Math.sqrt((d.y - WATER) / 4.9), p = d.node.position;
        const age = now - d.splash, own = at - 1.6 - fall;
        d.node.visible = at < 1.6 + fall;
        p.y = at < 1.6 ? d.y : d.y - 4.9 * (at - 1.6) ** 2;
        d.node.scale.y = at < 1.6 ? 0.3 + at * 0.44 : 1.2;
        // A worm's splash borrows the ring until it fades.
        const busy = age >= 0 && age < 1.6, a = busy ? age : own;
        if (!busy) { d.ring.position.x = d.x; d.ring.position.z = d.z; }
        d.ring.visible = a > 0 && a < 1.6;
        if (d.ring.visible) { d.ring.scale.x = d.ring.scale.y = 0.12 + a * 0.55; d.ring.glow = (1 - a / 1.6) * 0.9; }
      }
    };
    const still = () => {
      for (let k = 0; k < drops.length; k++) drops[k].node.visible = drops[k].ring.visible = false;
      for (let i = 0; i < N; i++) axolotls[i].glow = 1;
    };
    // Rolls aside for anyone near the way in, from either side, and back once nobody has been near for a moment. Here only
    // the viewer counts. With motion reduced it stays open.
    const roll = (dt, x, z) => {
      if (x * x + (z - RAI.z) ** 2 < RAI.reach ** 2) rollUntil = clock + 1.5;
      rolled = clamp(rolled + dt * (clock < rollUntil ? 1.6 : -0.8), 0, 1);
      const k = ease(0, 1, rolled);
      stone.position.x = mix(RAI.shut.x, RAI.open.x, k); stone.position.y = mix(RAI.shut.y, RAI.open.y, k);
      stone.rotation.z = -stone.position.x / RAI.r;
    };
    const animate = (now, eye, site) => {
      const dt = clamp(now - last, 0, 0.1);
      last = clock = now;
      mood(site ? BL.scenes.hub.renderOpts.day ?? 1 : 1);
      const dx = eye.x - room.x, dz = eye.z - room.z, ex = c * dx - s * dz - MINER.x, ez = s * dx + c * dz - hz;
      if (ex * ex + ez * ez < 1.7) partUntil = now + 1.5;
      const part = now < partUntil;
      parted = calm.matches ? +part : parted + ((part ? 1 : 0) - parted) * (1 - Math.exp(-dt * 5));
      branches[0].rotation.x = 0.62 * parted; branches[1].rotation.x = -0.62 * parted;
      if (calm.matches) {
        still();
        // Feeding still answers: the nearest axolotl takes the worm where it lands, without the chase.
        for (let j = 0; j < worms.length; j++) if (worms[j].state) { const w = worms[j]; w.t += dt; w.node.position.y = WATER - 0.02; if (w.t > 2.2) { w.state = 0; w.node.visible = false; } }
        return;
      }
      const t = (BL.net?.serverNow ? BL.net.serverNow() : Date.now()) / 1000 % 86400;
      fan.rotation.x = now * 11 % TAU;
      shoal.rotation.y = 0.16 * Math.sin(now * 0.17) + 0.05 * Math.sin(now * 0.6);
      caustic.position.z = 2.6 + 0.12 * Math.sin(now * 0.4); caustic.position.y = 1.35 + 0.08 * Math.sin(now * 0.53);
      roll(dt, ex + MINER.x, ez + hz); swim(dt, now); bask(t); flutter(t); drip(now);
    };
    return { group, animate, nearby, solids: footing };
  };
  // A striped serape with a fringe over the game's own mattress and pillow, in the bed's frame: the pillow toward -z.
  const SERAPE = ["#b81c28", "#b81c28", "#e0508c", "#e6781c", "#ecc030", "#e6dcc2", "#169a94", "#1d1d28", "#169a94", "#e6dcc2", "#244eb4", "#1d1d28", "#ecc030", "#e6781c", "#e0508c", "#b81c28"];
  const bedding = function* (room, slice) {
    const geo = M.geometry(), N = 32, ROWS = 6, rows = [];
    for (let j = 0; j <= N; j++) {
      const w = Math.sin(j * 1.3), u = Math.sin(j * 0.6 + 1), z = mix(1.22, -0.5, j / N);
      rows.push([[-0.7, 0.24], [-0.2, 0.25 + 0.004 * u], [0.5, 0.25 + 0.004 * w], [0.8, 0.345 + 0.01 * u], [0.98, 0.335], [1.04 + 0.02 * w, 0.2 + 0.02 * u], [1.06 + 0.03 * u, 0.1 + 0.025 * w]].map(([x, y]) => M.pushVert(geo, x, y, z)));
    }
    for (let j = 0; j < N; j++) {
      const color = hexToRgb(SERAPE[j % SERAPE.length]);
      for (let i = 0; i < ROWS; i++) { const q = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]]; geo.faces.push({ i: q, color, emissive: 0.62 }, { i: [...q].reverse(), color: color.map((v) => Math.round(v * 0.7)), emissive: 0.62 }); }
      const a = rows[j][ROWS], b = rows[j + 1][ROWS], V = geo.verts;
      two(geo, [[V[a * 3], V[a * 3 + 1], V[a * 3 + 2]], [V[a * 3] + 0.01, V[a * 3 + 1] - 0.075, (V[a * 3 + 2] + V[b * 3 + 2]) / 2], [V[b * 3], V[b * 3 + 1], V[b * 3 + 2]]], [226, 216, 190], 0.62);
    }
    yield* BL.buildTasks.pause(slice);
    const pillow = lathe({ profile: [[0, 0.22], [0.27, 0.225], [0.31, 0.28], [0.22, 0.335], [0, 0.345]], segments: 12, color: (t) => t > 0.4 ? "#629448" : "#456f36", emissive: 0.6 });
    for (let k = 0; k < pillow.verts.length; k += 3) { pillow.verts[k] *= 1.55; pillow.verts[k + 2] = pillow.verts[k + 2] * 0.85 - 0.82; }
    const bed = noShadow(shaded([pillow], [geo]));
    bed.outline = BL.headquartersModels.plainMattress();
    return bed;
  };
  BL.headquartersCenote = { pictures, build, bedding };
})();
