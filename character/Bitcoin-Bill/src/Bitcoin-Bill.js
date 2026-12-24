(() => {
  "use strict";
  const BL = window.BL;
  const CHRISTMAS = true;
  const { geometry, pushVert, face, merge } = BL.models;
  const { createNode, addChild } = BL.scene;
  const TAU = Math.PI * 2, F = [0, 0, 1], B = [0, 0, -1], tones = {}, cache = {};
  const rgb = (h) => typeof h !== "string" ? h : tones[h] || (tones[h] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
  const blend = (a, b, t) => rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t));
  let H;
  // The axolotl: olive skin paler underneath with gold flecks, violet gills.
  const P = { skin: "#5d5a3e", lite: "#a8a077", deep: "#3d3b2a", gill: "#cf72ff", gillD: "#9c4cea", web: "#8f8960", mouth: "#211f15", fleck: "#e0b93f" };
  const ORANGE = "#ff9a1f", CARIB = "#1fb6cc", CARIB_D = "#14879c";
  const GOLD = "#e0ad2e", GOLD_L = "#ffd966", GOLD_D = "#a87718", MAIL = "#8d949b", MAIL_D = "#646b73", MAIL_L = "#b4bac0", HIDE = "#6e4526", HIDE_D = "#55331b";
  const SKIN = P.skin, SKIN_L = blend(P.skin, P.lite, 0.3);
  const VIOLET = "#4a35c8", INDIGO = "#3b28a6", TANG = "#ff7a2a", ROSE = "#ff4f9a", TURQ = "#2fd6c8", SUN = "#ffd23f", CREAM = "#f6ecd9", JET = "#15100c";
  const oct = (r, n = 12) => Array.from({ length: n }, (_, i) => [Math.sin(i * TAU / n) * r, Math.cos(i * TAU / n) * r]);
  const disc = (r, x, y, z, n) => oct(r, n).map(([a, b]) => [x + a, y + b, z]);
  const sized = (g, s) => {
    for (let i = 0; i < g.verts.length; i++) g.verts[i] *= s;
    g.smooth = true;
    return g;
  };
  const sweep = (g, pts, sides, paint, glow = () => 0, swell = () => 1, loop = false) => {
    const N = pts.length, at = (i) => pts[loop ? (i + N) % N : Math.max(0, Math.min(N - 1, i))];
    let n = [0, 0.2, 1];
    const rings = pts.map((p, i) => {
      const a = at(i - 1), b = at(i + 1), t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], tl = Math.hypot(...t) || 1, d = (n[0] * t[0] + n[1] * t[1] + n[2] * t[2]) / tl / tl;
      n = n.map((v, j) => v - d * t[j]);
      const nl = Math.hypot(...n) || 1;
      n = n.map((v) => v / nl);
      const m = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]];
      return Array.from({ length: sides }, (_, k) => {
        const w = k * TAU / sides, r = p[3] * swell(i, k), c = Math.cos(w) * r, e = Math.sin(w) * r / tl;
        return pushVert(g, p[0] + n[0] * c + m[0] * e, p[1] + n[1] * c + m[1] * e, p[2] + n[2] * c + m[2] * e);
      });
    });
    for (let i = 0; i < N - (loop ? 0 : 1); i++) for (let k = 0; k < sides; k++) {
      const j = (i + 1) % N, q = (k + 1) % sides;
      face(g, [rings[i][k], rings[i][q], rings[j][q], rings[j][k]], rgb(paint(i, k)), { emissive: glow(i) });
    }
    return g;
  };
  const BARS = [[-0.42, -0.14, -0.72, 0.72], [-0.42, 0.3, 0.5, 0.72], [-0.42, 0.38, -0.11, 0.11], [-0.42, 0.42, -0.72, -0.5], [0.2, 0.46, 0.11, 0.5], [0.28, 0.54, -0.5, -0.11],
    [-0.3, -0.16, 0.72, 0.98], [0.02, 0.16, 0.72, 0.98], [-0.3, -0.16, -0.98, -0.72], [0.02, 0.16, -0.98, -0.72]];
  const mark = (g, to, n, glow) => BARS.forEach(([a, b, c, d]) => H.poly(g, [[a, c], [b, c], [b, d], [a, d]].map(([x, y]) => to(x * 0.97 + y * 0.24, y * 0.97 - x * 0.24)), ORANGE, n, glow));
  const HAT_CAP = [[0, 0.6, 0, 5.7, 3], [0, 2.2, 0, 5.4, 2.95], [0.1, 4, -0.1, 4.8, 2.8], [0.4, 5.8, -0.2, 4, 2.6], [1, 7.6, -0.3, 3.3, 2.35], [2, 9.3, -0.3, 2.7, 2.1], [3.4, 10.7, -0.2, 2.2, 1.85], [5.1, 11.5, 0, 1.8, 1.6], [6.9, 11.5, 0.2, 1.5, 1.4], [8.5, 10.6, 0.4, 1.25, 1.2], [9.7, 9.1, 0.5, 1.05, 1.05], [10.5, 7.3, 0.6, 0.9, 0.9], [10.9, 5.6, 0.6, 0.75, 0.75]];
  const hatGeo = (c) => cache["hat" + c] || (cache["hat" + c] = (() => {
    const g = geometry(), FUR = "#f5f0e8";
    const fluff = (i, k) => 1 + 0.08 * Math.sin(i * TAU / 4 + k * TAU / 4), fur = (i, k) => fluff(i, k) < 0.95 ? "#e9e1d4" : FUR;
    sweep(g, HAT_CAP, 14, (i) => i % 2 ? "#b8122a" : "#c8162e", () => 0.08, (i, k) => (1 + 0.03 * Math.sin(k * TAU / 7 + i)) / Math.hypot(Math.cos(k * TAU / 14) * HAT_CAP[i][3] / HAT_CAP[i][4], Math.sin(k * TAU / 14)));
    sweep(g, Array.from({ length: 24 }, (_, i) => [Math.cos(i * TAU / 24) * 5.8, 0.9 - 0.9 * Math.max(0, Math.sin(i * TAU / 24)) - 1.2 * Math.cos(i * TAU / 24) ** 2, Math.sin(i * TAU / 24) * 3.1, 1.55]), 9, fur, () => 0.1, fluff, true);
    sweep(g, Array.from({ length: 9 }, (_, i) => [11, 3.7 - 2.1 * Math.cos(i * Math.PI / 8), 0.6, 2.1 * Math.sin(i * Math.PI / 8)]), 10, () => FUR, () => 0.1);
    return sized(g, c);
  })());
  const BULBS = ["#e3161c", "#12a838", "#1f4dff", "#ffb000", "#ff5a00"], LIGHT_SIDE = -1;
  const BULB = [[0, 0], [0.02, 0.2], [0.36, 0.2], [0.42, 0.26], [0.7, 0.35], [1.1, 0.37], [1.56, 0.22], [1.8, 0]];
  const lightsGeo = (key, S, y0, u) => cache["lights" + key + u] || (cache["lights" + key + u] = (() => {
    const g = geometry(), top = S.from(8.325), hx = S.ring(y0 + 0.7)[0], rise = (top - y0) / (2 * hx) * LIGHT_SIDE, mid = (top + y0) / 2 - 0.2, cord = [];
    const off = (x, y, z) => y > top ? Math.hypot(Math.max(0, S.clear(x, top - 0.06, z)), y - top) : S.clear(x, y, z);
    const CORD = "#17502b", DARK = "#0d3319";
    for (let a = 0; a < 120; a++) {
      const sx = -Math.sin(a * TAU / 120), cz = -Math.cos(a * TAU / 120);
      let lo = 0, hi = 9, p;
      for (let n = 0; n < 16; n++) {
        const r = (lo + hi) / 2, x = r * sx;
        p = [x, mid + rise * x - (1.05 - 0.45 * Math.max(-1, Math.min(1, r * cz))) * Math.max(0, 1 - x * x / hx / hx), r * cz, 0.16];
        if (off(p[0], p[1], p[2]) > 0.75) hi = r; else lo = r;
      }
      cord.push(p);
    }
    let run = 0, count = 0;
    cord.forEach((p, i) => {
      const a = cord[(i + 119) % 120], b = cord[(i + 1) % 120], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], tl = Math.hypot(...t);
      run += tl / 2;
      if (run < 0.92 || Math.abs(p[0]) > hx - 0.1 || p[2] < -0.5 && p[0] * LIGHT_SIDE < -0.6) return;
      run = 0;
      const o = Math.hypot(p[0], p[2]), lean = count % 2 ? 0.1 : -0.1, out = count % 2 ? 0.2 : 0.42, slant = (0.5 * t[1] / tl + lean) / tl, axis = [t[0] * slant + out * p[0] / o, t[1] * slant - 1, t[2] * slant + out * p[2] / o], al = Math.hypot(...axis);
      const tint = BULBS[count++ % 5];
      sweep(g, BULB.map(([d, r]) => [p[0] + axis[0] / al * d, p[1] + 0.1 + axis[1] / al * d, p[2] + axis[2] / al * d, r * 1.25]), 6,
        (n) => n < 3 ? DARK : blend(tint, "#ffffff", [0, 0.1, 0.17, 0.04][n - 3]), (n) => n < 3 ? 0 : 0.85);
    });
    sweep(g, cord.filter((p, i) => i % 2), 5, (i, k) => (i + k) % 3 ? CORD : DARK, undefined, undefined, true);
    return sized(g, u);
  })());
  const bloom = (g, to, n, p, q, k = 1) => {
    H.poly(g, oct(0.5 * k, 8).map(([a, b]) => to(a, b)), SUN, n);
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8, l = (i % 2 ? 1.2 : 1.85) * k, w = (i % 2 ? 0.36 : 0.5) * k, c = Math.cos(a), s = Math.sin(a);
      H.poly(g, [[0.42 * k, 0], [l * 0.55, w], [l, 0], [l * 0.55, -w]].map(([r, v]) => to(r * c - v * s, r * s + v * c)), i % 2 ? q : p, n);
    }
  };
  const kobeGeo = (c) => {
    const g = geometry(), box = (i, k) => (Math.cos(k * TAU / 12) ** 4 + Math.sin(k * TAU / 12) ** 4) ** -0.25;
    sweep(g, [[0, 7.4, -6.62, 0.02], [0, 7.4, -6.5, 3], [0, 7.4, -4.6, 3.55], [0, 7.4, 2.6, 3.55], [0, 7.4, 4.4, 3.1], [0, 7.4, 4.6, 0.02]], 12,
      (i, k) => i < 1 ? TURQ : i > 3 ? TANG : k > 4 && k < 7 ? INDIGO : VIOLET, undefined, box);
    for (const x of [-2.4, 2.4]) for (const z of [-5.3, 3.3]) H.loft(g, [[0, 1.05, 1.2, 0.35, x, z + 0.15], [0.8, 1.05, 1.2, 0.35, x, z + 0.15], [0.85, 0.92, 0.95, 0.3, x, z], [2.1, 0.92, 0.95, 0.3, x, z], [3.3, 0.95, 1, 0.3, x, z], [4.7, 1.05, 1.1, 0.3, x, z]], [SUN, SUN, TURQ, TANG, ROSE]);
    H.loft(g, [[10.4, 2.5, 2.5, 0.9, 0, 3.4], [12.3, 2.5, 2.5, 0.9, 0, 3.4]], VIOLET);
    sweep(g, oct(2.95).map(([a, b]) => [a, 11.45, 3.4 + b, 0.45]), 6, (i) => i % 2 ? "#3f8fe8" : "#8fd0ff", (i) => i % 2 ? 0.9 : 1.2, undefined, true);
    sweep(g, [[0, 15, 0.38, 0.02], [0, 15, 0.5, 2.9], [0, 15, 2, 3.45], [0, 15, 6.5, 3.45], [0, 15, 7.45, 3], [0, 15, 7.6, 0.02]], 12, () => VIOLET, undefined, box);
    sweep(g, [[0, 13.5, 7.2, 1.75], [0, 13.4, 9, 1.5], [0, 13.4, 9.7, 1.1], [0, 13.4, 9.82, 0.02]], 8, () => CREAM);
    H.slab(g, disc(0.5, 0, 14.25, 9.7, 6), F, 0.25, 0.6, JET);
    H.poly(g, disc(0.34, 0, 12.75, 9.6, 4), ROSE, [0, -0.5, 1]);
    for (const s of [-1, 1]) {
      const x = s * 2.2;
      H.slab(g, H.rect(x - 0.85, x + 0.85, 14.3, 15.95, 7.42, 0.3), F, 0.16, 0.85, "#3a2416");
      H.poly(g, H.rect(x - 0.05, x + 0.5, 15.1, 15.65, 7.6, 0.12), CREAM, F, 0.5);
      H.poly(g, H.rect(x - 0.95, x + 0.95, 16.1, 16.5, 7.45, 0.1), TURQ, F);
      H.poly(g, disc(0.42, x + s * 0.2, 13.55, 7.47, 4), s > 0 ? TANG : ROSE, F);
      H.poly(g, disc(0.34, s * 0.95, 17.05, 7.5, 4), ROSE, F);
      const A = [s * 0.8, 18.2, 2.6], P = [s * 3.3, 18.2, 2.6], Q = [s * 3.3, 18.2, 4.6], D = [s * 0.8, 18.2, 4.6], T = [s * 4.4, 23.7, 3.6], m = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
      H.poly(g, [Q, D, T], ROSE, [0, 0.2, 1]);
      H.poly(g, [m(Q, D, 0.3), m(Q, D, 0.7), m(m(Q, D, 0.5), T, 0.6)].map(([a, b, d]) => [a, b, d + 0.04]), TANG, F);
      H.poly(g, [m(Q, T, 0.8), m(D, T, 0.8), T].map(([a, b, d]) => [a, b, d + 0.05]), SUN, F);
      H.poly(g, [A, P, T], VIOLET, [0, 0.2, -1]);
      H.poly(g, [P, Q, T], VIOLET, [s, 0.3, 0]);
      H.poly(g, [D, A, T], INDIGO, [-s, 0.3, 0]);
      const X = s * 3.58;
      bloom(g, (a, b) => [X, 7.4 + b, -3.5 + a], [s, 0, 0], ROSE, TANG, 1.25);
      bloom(g, (a, b) => [X, 7.4 + b, 1.5 + a], [s, 0, 0], TURQ, SUN, 1.25);
      for (let i = -1; i < 2; i++) H.poly(g, oct(0.36, 4).map(([a, b]) => [X, 7.4 + i * 1.1 + b, -1 + a]), i ? TURQ : SUN, [s, 0, 0]);
    }
    H.poly(g, disc(0.5, 0, 16.2, 7.6, 4), SUN, F);
    H.poly(g, disc(0.36, 0, 17.25, 7.5, 4), TURQ, F);
    bloom(g, (a, b) => [a, 18.47, 4 + b], [0, 1, 0], ROSE, TURQ, 0.9);
    bloom(g, (a, b) => [a, 7.3 + b, 4.63], F, ROSE, SUN, 0.8);
    bloom(g, (a, b) => [a, 7.4 + b, -6.65], B, ROSE, TANG, 0.9);
    for (let i = 0; i < 6; i++) H.poly(g, oct(0.55, 4).map(([a, b]) => [a, 10.97, i * 1.6 - 5 + b]), i % 2 ? ROSE : SUN, [0, 1, 0]);
    sweep(g, [[0, 9, -6.3, 0.75], [0, 10.3, -7.6, 0.65], [0, 12, -8, 0.5], [0, 13.4, -7.4, 0.36], [0, 14.2, -6.5, 0.02]], 6, (i) => [ROSE, TANG, SUN, TURQ][i]);
    return sized(g, c);
  };
  const swordGeo = (u) => {
    const g = geometry();
    for (const s of [-1, 1]) {
      const p = (z, y, x) => [x * s, y, z], n = [s, 0, 0];
      H.poly(g, [p(-0.24, 2.4, 0.2), p(0.24, 2.4, 0.2), p(0.2, 14, 0.2), p(-0.2, 14, 0.2)], "#8e9499", n);
      H.poly(g, [p(-0.2, 14, 0.2), p(0.2, 14, 0.2), p(0, 17, 0)], "#c9ced3", n);
      for (const e of [-1, 1]) {
        H.poly(g, [p(0.24 * e, 2.4, 0.2), p(0.8 * e, 2.4, 0), p(0.72 * e, 15.2, 0), p(0.2 * e, 14, 0.2)], e * s > 0 ? "#c9ced3" : "#eef1f3", [s, 0, e * 0.4]);
        H.poly(g, [p(0.2 * e, 14, 0.2), p(0.72 * e, 15.2, 0), p(0, 17, 0)], e * s > 0 ? "#eef1f3" : "#c9ced3", [s, 0.1, e * 0.4]);
      }
      H.slab(g, [[-3, 2.1], [-2.8, 2.5], [0, 2.75], [2.8, 2.5], [3, 2.1], [2.6, 1.9], [-2.6, 1.9]].map(([z, y]) => [0, y, z]), n, 0.42, 0.8, GOLD, GOLD_D);
      H.slab(g, oct(1.35, 10).map(([a, b]) => [0, b - 3.2, a]), n, 0.42, 0.82, GOLD, GOLD_D);
      H.poly(g, oct(0.98, 10).map(([a, b]) => [0.43 * s, b - 3.2, a]), HIDE_D, n);
      mark(g, (x, y) => [0.44 * s, y * 0.85 - 3.2, -x * s * 0.85], n, 0.5);
    }
    H.loft(g, Array.from({ length: 9 }, (_, i) => [2 - i * 0.5, i % 2 ? 0.4 : 0.47, i % 2 ? 0.46 : 0.53, 0.18]), Array.from({ length: 8 }, (_, i) => i % 2 ? HIDE_D : HIDE));
    return Object.assign(H.scaled(g, u), { slingTurn: Math.PI / 2, slingHiltUp: true });
  };
  const FE = [[0.1, 0], [0.17, 0.85], [0.3, 1.35], [0.42, 1.5], [0.47, 1.1], [0.5, 1.48], [0.66, 1.25], [0.7, 0.9], [0.74, 1.15], [0.88, 0.65], [1, 0]];
  const helmGeo = (u) => {
    const g = geometry(), N = 24, STEEL = "#868d95", STEEL_L = "#9aa1a9", TOP = 4.45, O = 0.35;
    // How low the rim comes, from the middle of the brow round to the back.
    const RIM = [2.7, 3, 3.3, 3.3, 3.3, 3.3, 2.7, 2.1];
    const rim = (k) => { const d = Math.min(((k % N) + N) % N, N - ((k % N) + N) % N), i = Math.min(7, Math.floor(d)), j = Math.min(7, i + 1), t = d - Math.floor(d); return RIM[i] + (RIM[j] - RIM[i]) * t; };
    // The shell follows the head a little way out, then closes to a flat top for the dog to stand on.
    const dims = (y) => { if (y <= 3.5) { const r = rowAt(y); return [r[1], r[2], r[3], r[4]]; } const r = rowAt(3.5), t = Math.min(1, (y - 3.5) / (TOP - 3.5)), e = [2.05, 1.65, 0.4, 2.3]; return [1, 2, 3, 4].map((i, j) => r[i] + (e[j] - r[i]) * t * t); };
    const C = (k, y, o) => { const [hx, hz, cz, p] = dims(y), a = k * TAU / N, s = Math.sin(a), c = Math.cos(a); return [(hx + o) * Math.sign(s) * Math.abs(s) ** (2 / p), y + (y > 3.5 ? o - O : 0), cz + (hz + o) * Math.sign(c) * Math.abs(c) ** (2 / p)]; };
    const out = (k) => { const a = (k + 0.5) * TAU / N; return [Math.sin(a), 0.45, Math.cos(a)]; };
    const strip = (y0, y1, o0, o1, tone, n) => { for (let k = 0; k < N; k++) H.poly(g, [C(k, y0(k), o0), C(k + 1, y0(k + 1), o0), C(k + 1, y1(k + 1), o1), C(k, y1(k), o1)], tone, n || out(k)); };
    const lerp = (t) => (k) => rim(k) + (TOP - rim(k)) * t;
    const band = (h, o, tone, lite) => { const a = rim, b = (k) => rim(k) + h; strip(a, a, 0, o, GOLD_D, [0, -1, 0]); strip(a, b, o, o, tone); strip(b, b, o, O, lite, [0, 1, 0]); };
    const shell = (tone, lite) => {
      const T = [0, 0.3, 0.6, 0.85, 1];
      for (let i = 0; i + 1 < T.length; i++) strip(lerp(T[i]), lerp(T[i + 1]), O, O, i > 1 ? lite : tone);
      H.poly(g, Array.from({ length: N }, (_, k) => C(k, TOP, O)), lite, [0, 1, 0]);
    };
    // A strap from the rim over the top toward the centre, with a raised fin along it.
    const strap = (k, w, o, fin) => {
      const ys = [0, 0.3, 0.6, 0.85, 1].map((t) => lerp(t)(k)), mid = [0, TOP + o - O, dims(TOP)[2]];
      const L = ys.map((y) => C(k - w, y, o)).concat([mid]), R = ys.map((y) => C(k + w, y, o)).concat([mid]), M = ys.map((y) => C(k, y, o + fin)).concat([[mid[0], mid[1] + fin, mid[2]]]);
      const n = [out(k - 0.5)[0], 0.8, out(k - 0.5)[2]];
      for (let i = 0; i + 1 < L.length; i++) { H.poly(g, [L[i], M[i], M[i + 1], L[i + 1]], GOLD, [n[0] - Math.cos(k * TAU / N), n[1], n[2] + Math.sin(k * TAU / N)]); H.poly(g, [M[i], R[i], R[i + 1], M[i + 1]], GOLD_L, [n[0] + Math.cos(k * TAU / N), n[1], n[2] - Math.sin(k * TAU / N)]); }
    };
    const gem = (y, o, r) => { const c = C(0, y, o); H.slab(g, [[0, r * 1.5], [r * 1.25, r * 0.5], [r * 1.25, -r * 0.6], [0, -r * 1.5], [-r * 1.25, -r * 0.6], [-r * 1.25, r * 0.5]].map(([x, yy]) => [x, c[1] + yy, c[2]]), F, 0.3, 0.86, GOLD, GOLD_D); H.slab(g, disc(r * 0.62, 0, c[1], c[2] + 0.3, 4), F, 0.14, 0.4, ORANGE, ORANGE, 0.6); };
    const feather = (A, D, face, sc, droop) => {
      const nz = (v) => { const l = Math.hypot(...v); return v.map((a) => a / l); }, X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const V = nz(X(D, face)), Q = nz(X(V, D));
      const at = (t, v, h) => A.map((a, i) => a + D[i] * t + (V[i] * v + Q[i] * h) * sc - (i > 1) * droop * t * t);
      sweep(g, [-0.06, 0.04, 0.1].map((t, i) => [...at(t, 0, 0), (i > 1 ? 0.36 : 0.5) * sc]), 6, (i) => i ? GOLD_L : GOLD);
      sweep(g, [0, 0.35, 0.7, 1.02].map((t) => [...at(t, 0, 0), (0.3 - 0.26 * t) * sc]), 4, () => "#fff0a8");
      FE.forEach(([t1, w1], i) => {
        if (!i) return;
        const [t0, w0] = FE[i - 1];
        for (const q of [-1, 1]) {
          const a = q * Math.min(0.12, w0), b = q * Math.min(0.12, w1);
          for (const f of [-1, 1]) {
            H.poly(g, [at(t0, a, f * 0.2), at(t1, b, f * 0.2), at(t1, q * w1, f * 0.07), at(t0, q * w0, f * 0.07)], i % 2 ? "#ffcf3f" : "#f0b92c", Q.map((o) => o * f));
            if (i < 10 && i % 2) H.poly(g, [at(t1 - 0.06, b, f * 0.22), at(t1 - 0.035, b, f * 0.22), at(t1 + 0.022, q * w1 * 0.94, f * 0.09), at(t1 - 0.003, q * w1 * 0.94, f * 0.09)], "#8a5a0c", Q.map((o) => o * f));
          }
        }
      });
    };
    // An open-faced low cap: steel crown, a gold brow band arched over the eyes, a gold ridge, feathers at the back corners.
    shell(STEEL, STEEL_L);
    band(0.55, 0.55, GOLD, GOLD_L);
    strap(0, 0.4, O + 0.02, 0.22); strap(N / 2, 0.4, O + 0.02, 0.22);
    gem(3.15, 0.6, 0.5);
    for (const s of [-1, 1]) feather([3.2 * s, 3.1, -1.5], [2.2 * s, 6.4, -2.4], [0.55 * s, 0, 0.84], 0.8, 0.9);
    // A speck deep inside the chest, never seen. The game looks for the dog's footing in the top two fifths of the head and
    // all it wears (crew.js `hatSeatOf`); measured from the chin, tall feathers leave this low crown out and he has none.
    H.poly(g, [[-0.02, -4, -0.2], [0.02, -4, -0.2], [0, -4, -0.16]], STEEL, [0, 1, 0]);
    return sized(g, u);
  };
  const plateGeo = (S, u) => {
    const g = geometry(), Y = S.from, w = Y(1.825) - 1.125, a = Y(5.3), b = Y(8.3);
    const R = (y, o) => { const [hx, hz, cut, cz, back] = S.ring(y); return [y, hx + o, hz + o, cut + o * 0.4, 0, cz, back === undefined ? null : [back + o * 0.4, back + o * 0.4]]; };
    const shell = (rows, tone, caps = [false, false]) => H.loft(g, rows.map(([y, o]) => R(y, o)), tone, caps);
    shell([[Y(3.85), 0.4], [Y(3.97), 0.4], [Y(4.6), 0.22]], [GOLD_D, GOLD]);
    shell([[Y(4.5), 0.42], [Y(4.62), 0.42], [a + 0.1, 0.24]], [GOLD_D, GOLD]);
    shell([[a, 0.44], [a + 0.14, 0.44], ...S.heights.filter((h) => h > a + 0.14 && h < b).map((h) => [h, 0.3]), [b, 0.3]], [GOLD_D, GOLD]);
    shell([[b - 0.1, 0.36], [b + 0.25, 0.4], [Y(8.95), 0.3]], [GOLD_L, GOLD_D], [false, true]);
    const ey = Y(6.05), ez = S.front(ey) + 0.27, bz = (y) => S.back(y) - 0.3;
    H.slab(g, disc(1.2, 0, ey, ez), F, 0.3, 0.9, GOLD_L, GOLD_D);
    H.poly(g, disc(0.93, 0, ey, ez + 0.31), "#4a2a12", F);
    mark(g, (x, y) => [x * 0.86, ey + y * 0.86, ez + 0.33], F, 0.7);
    for (const s of [-1, 1]) {
      for (let i = -1; i < 2; i++) { const c = Math.cos(i * 0.5), t = Math.sin(i * 0.5); H.poly(g, [[1.4, -0.17], [2.5, 0], [1.4, 0.17]].map(([r, v]) => [s * (r * c - v * t), ey + r * t + v * c, ez + 0.02]), GOLD_D, F); }
      for (const d of [0.9, 1.7]) H.poly(g, [[0.8, b - d], [3, b - d - 0.6], [3, b - d - 0.9], [0.8, b - d - 0.3]].map(([x, y]) => [x * s, y, bz(y) - 0.02]), GOLD_D, B);
    }
    H.slab(g, [[-0.3, a + 0.3], [0.3, a + 0.3], [0.3, b - 0.5], [-0.3, b - 0.5]].map(([x, y]) => [x, y, bz(y)]), B, 0.16, 0.5, GOLD_L, GOLD);
    shell([[w + 2.5, 0.14], [w + 2.38, 0.2], [w + 2.1, 0.2], [w + 1.7, 0.2]], ["#d3a08f", "#b3443b", "#e4dac1"]);
    shell([[w + 1.8, 0.3], [w + 1.68, 0.38], [w + 0.62, 0.38], [w + 0.5, 0.3]], [HIDE_D, HIDE, HIDE_D]);
    shell([[w + 0.55, 0.2], [w + 0.2, 0.22], [w - 0.15, 0.24], [w - 0.27, 0.26]], ["#4f7f4a", "#40599a", "#44706f"]);
    shell([[w - 0.2, 0.26], [w - 1.5, 0.46]], "#3b4047");
    const rg = S.ring(w - 0.4), rim = (o) => { const X = rg[0] + o, Z = rg[1] + o, C = rg[2] + o * 0.4; return [[X - C, Z], [X, Z - C], [X, C - Z], [X - C, -Z], [C - X, -Z], [-X, C - Z], [-X, Z - C], [C - X, Z], [X - C, Z]]; };
    const len = rim(0).map((q, i, a) => i ? Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) : 0), all = len.reduce((a, b) => a + b);
    const Q = (t, y, o) => { let d = (t % 1 + 1) % 1 * all, i = 1; while (d > len[i]) d -= len[i++]; const a = rim(o), f = d / len[i]; return [a[i - 1][0] + (a[i][0] - a[i - 1][0]) * f, y, rg[3] + a[i - 1][1] + (a[i][1] - a[i - 1][1]) * f]; };
    for (let r = 0; r < 3; r++) for (let k = 0; k < 20; k++) {
      const t = (k + r % 2 / 2) / 20, e = 0.021, y = w - 0.12 - r * 0.42, o = 0.34 + r * 0.08, c = Q(t, y, o);
      H.poly(g, [Q(t - e, y, o), Q(t + e, y, o), Q(t + e, y - 0.42, o + 0.08), Q(t + e / 2, y - 0.64, o + 0.13), Q(t - e / 2, y - 0.64, o + 0.13), Q(t - e, y - 0.42, o + 0.08)], (k + r) % 2 ? "#a3abb3" : "#79818a", [c[0], 0, c[2] - rg[3]]);
    }
    const yb = w + 1.15, zf = S.front(yb) + 0.38, zb = S.back(yb) - 0.38;
    for (const x of [-2.5, -1.25, 0, 1.25, 2.5]) {
      if (x) H.slab(g, disc(0.17, x, yb, zf, 4), F, 0.12, 0.3, GOLD_L, GOLD_D);
      H.slab(g, disc(0.17, x, yb, zb, 4), B, 0.12, 0.3, GOLD_L, GOLD_D);
    }
    H.slab(g, H.rect(-0.9, 0.9, yb - 0.72, yb + 0.72, zf, 0.2), F, 0.2, 0.86, "#c4c8cc", "#8e9499");
    H.poly(g, H.rect(-0.5, 0.5, yb - 0.38, yb + 0.38, zf + 0.21), HIDE_D, F);
    H.poly(g, H.rect(-0.12, 0.62, yb - 0.1, yb + 0.1, zf + 0.22), "#eef1f3", F);
    H.slab(g, [[1.45, w + 1.75], [2.45, w + 1.75], [2.45, w - 1.1], [1.95, w - 1.6], [1.45, w - 1.1]].map(([x, y]) => [x, y, zf + 0.25]), F, 0.1, 0.9, "#40599a", "#31477d");
    for (let i = 0; i < 3; i++) H.poly(g, disc(0.2, 1.95, w + 0.1 - i * 0.6, zf + 0.36, 4), "#e4dac1", F);
    return H.scaled(g, u);
  };
  const SL = Math.tan(0.2);
  const shoulderGeo = (s, u) => {
    const g = geometry(), ring = (y, r) => [y, r, r * 1.05, r * 0.45, s * 0.45, y * SL, null, SL];
    H.loft(g, [ring(0.85, 0.7), ring(0.55, 1.7), ring(-0.3, 2.35), ring(-0.75, 2.5), ring(-0.9, 2.5)], [GOLD_L, GOLD, GOLD, GOLD_D]);
    H.loft(g, [ring(-0.7, 2.25), ring(-1.75, 2.58), ring(-1.9, 2.58)], [GOLD, GOLD_D], [false, true]);
    H.loft(g, [ring(-1.7, 2.15), ring(-2.65, 2.45), ring(-2.8, 2.45)], [GOLD, CARIB], [false, true]);
    H.loft(g, [ring(-2.7, 2), ring(-3, 2.04), ring(-3.3, 2.08), ring(-3.6, 2.12)], [MAIL, MAIL_D, MAIL], [false, true]);
    H.loft(g, [[-3.3, 1.5, 1.55, 0.5, 0, -0.25], [-4, 1.62, 1.78, 0.55, 0, -0.4], [-4.7, 1.38, 1.5, 0.5, 0, -0.78]], SKIN);
    H.loft(g, [[-3.4, 1.05, 0.8, 0.35, 0, 0.7], [-4.05, 1.25, 1.05, 0.45, 0, 0.75], [-4.75, 0.9, 0.7, 0.3, 0, 0.3]], SKIN_L);
    return H.scaled(g, u);
  };
  const bracerGeo = (u) => {
    const g = geometry(), r = (y, r) => [y, r, r * 1.06, r * 0.42, 0, 0.02];
    H.loft(g, [r(-0.85, 1.8), r(-1, 2.05), r(-1.3, 2.05), r(-1.45, 1.92), r(-2.3, 1.9), r(-2.55, 1.9), r(-3.6, 1.76), r(-3.85, 1.76), r(-4.35, 1.66), r(-4.5, 1.8), r(-4.75, 1.8)],
      [GOLD_D, GOLD_L, GOLD_D, GOLD, CARIB, GOLD, HIDE, GOLD, GOLD_D, GOLD_L]);
    return H.scaled(g, u);
  };
  const greaveGeo = (s, u) => {
    const g = geometry(), r = (y, x, z, c = 0) => [y, x, z, 0.55, 0, c];
    H.loft(g, [r(-4, 1.85, 2.15, 0.08), r(-4.2, 1.95, 2.25, 0.08), r(-4.4, 1.82, 2.1, 0.05), r(-4.65, 1.8, 2.06, 0.04), r(-5.3, 1.72, 1.95), r(-6.5, 1.62, 1.82), r(-6.7, 1.74, 1.94), r(-6.95, 1.74, 1.94)], [GOLD_D, GOLD_L, CARIB, GOLD, GOLD, GOLD_D, GOLD_L]);
    H.slab(g, [[-0.3, -4.7, 2.1], [0.3, -4.7, 2.1], [0.22, -6.4, 1.83], [-0.22, -6.4, 1.83]], F, 0.2, 0.6, GOLD_L, GOLD);
    H.slab(g, [[0, -2.5], [1.1, -3], [1.1, -3.8], [0, -4.35], [-1.1, -3.8], [-1.1, -3]].map(([x, y]) => [x, y, 1.9]), F, 0.55, 0.8, GOLD, GOLD_D);
    H.slab(g, disc(0.4, 0, -3.4, 2.45, 4), F, 0.14, 0.4, ORANGE, ORANGE, 0.5);
    H.loft(g, [[-1.3, 1.82, 2.1, 0.6, 0, 0.12], [-2.1, 1.86, 2.2, 0.6, 0, 0.2], [-2.8, 1.6, 1.9, 0.5, 0, 0.14]], SKIN);
    for (const q of [-1, 1]) H.loft(g, [[-1.2, 0.8, 0.9, 0.35, q * 0.85, 1.35], [-2, 0.92, 1.1, 0.4, q * 0.9, 1.5], [-2.75, 0.6, 0.7, 0.25, q * 0.7, 1.4]], q * s < 0 ? SKIN_L : SKIN);
    axFoot(g, s);
    return H.scaled(g, u);
  };
  // A natural stance: hips a touch wider, each leg easing outward below them, foot and greave moved whole.
  const HIP = 1.9;
  const stance = (g, s, u) => {
    const ease = (y, a, b) => { const t = Math.max(0, Math.min(1, (y - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let i = 0; i < g.verts.length; i += 3) {
      const y = g.verts[i + 1] / u, slim = ease(y, 0, -2.4) * (1 - ease(y, -6.6, -7.2));
      g.verts[i] = g.verts[i] * (1 - 0.09 * slim) + s * u * 0.42 * ease(y, 0.6, -5.4);
    }
    return g;
  };
  // ---- Axolotl: head, gills, hands and feet.
  const HEADR = [[-1.3, 2.9, 2.5, 0.35, 2.1], [-0.9, 3.8, 3.15, 0.6, 2.15], [-0.2, 4.35, 3.55, 0.78, 2.2], [0.7, 4.55, 3.65, 0.78, 2.2], [1.7, 4.45, 3.45, 0.68, 2.2], [2.6, 4.05, 3.1, 0.55, 2.15], [3.35, 3.3, 2.5, 0.43, 2.1], [3.9, 2.1, 1.65, 0.32, 2.05], [4.15, 0.8, 0.65, 0.28, 2]];
  // Where the head's own faces put column `k` of its sixteen at height `y`, as [x, z]: what lies on the skin follows these.
  const HEADN = 16;
  const col = (k, y) => { let i = 1; while (i < HEADR.length - 1 && HEADR[i][0] < y) i++; const a = HEADR[i - 1], b = HEADR[i], t = (y - a[0]) / (b[0] - a[0]), s = Math.sin(k * TAU / HEADN), c = Math.cos(k * TAU / HEADN), q = (r) => [r[1] * Math.abs(s) ** (2 / r[4]), r[3] + r[2] * Math.abs(c) ** (2 / r[4])], p = q(a), e = q(b); return [p[0] + (e[0] - p[0]) * t, p[1] + (e[1] - p[1]) * t]; };
  const skin = (x, y) => { let k = 0; while (k < 3 && col(k + 1, y)[0] < Math.abs(x)) k++; const l = col(k, y), r = col(k + 1, y); return l[1] + (r[1] - l[1]) * (Math.abs(x) - l[0]) / (r[0] - l[0]); };
  const rowAt = (y) => { let i = 1; while (i < HEADR.length - 1 && HEADR[i][0] < y) i++; const a = HEADR[i - 1], b = HEADR[i], t = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))); return a.map((v, j) => v + (b[j] - v) * t); };
  const surf = (x, y) => { const [, hx, hz, cz, p] = rowAt(y); return cz + hz * Math.max(0, 1 - Math.abs(x / hx) ** p) ** (1 / p); };
  const norm = (x, y) => { const [, hx, hz, cz, p] = rowAt(y), zr = Math.max(0.05, (surf(x, y) - cz) / hz), n = [Math.sign(x) * Math.abs(x / hx) ** (p - 1) / hx, 0, zr ** (p - 1) / hz], l = Math.hypot(...n); return n.map((v) => v / l); };
  const spot = (x, y, lift = 0) => { const n = norm(x, y); return { n, t: [n[2], 0, -n[0]], c: [x + n[0] * lift, y, surf(x, y) + n[2] * lift] }; };
  // A patch lying on the face at (x, y): `pts` are [across, up] in its own plane.
  const patch = (g, x, y, pts, tone, lift = 0.03, glow = 0, depth = 0, shrink = 1, side = tone) => {
    const { n, t, c } = spot(x, y, lift), q = pts.map(([a, b]) => [c[0] + t[0] * a, c[1] + b, c[2] + t[2] * a]);
    depth ? H.slab(g, q, n, depth, shrink, tone, side, glow) : H.poly(g, q, tone, n, glow);
  };
  const blob = (g, rows, N, paint) => {
    const rings = rows.map(([y, hx, hz, cz, p]) => Array.from({ length: N }, (_, k) => { const a = k * TAU / N, s = Math.sin(a), c = Math.cos(a); return pushVert(g, hx * Math.sign(s) * Math.abs(s) ** (2 / p), y, cz + hz * Math.sign(c) * Math.abs(c) ** (2 / p)); }));
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < N; k++) { const q = (k + 1) % N; face(g, [rings[i][k], rings[i][q], rings[i + 1][q], rings[i + 1][k]], rgb(paint(i, k))); }
    face(g, rings[rings.length - 1].slice(), rgb(paint(rings.length - 2, 0)));
    face(g, rings[0].slice().reverse(), rgb(paint(0, 0)));
  };
  const EYE = [2.85, 1.8];
  const headGeo = (shut, u) => {
    const g = geometry();
    blob(g, HEADR, HEADN, (i, k) => i < 1 ? P.lite : i < 2 && (k < 4 || k > 12) ? blend(P.skin, P.lite, 0.55) : P.skin);
    // The wide, gentle smile, turning up at its ends.
    // It bends where the head's faces meet, so it lies on them without dipping in or standing off.
    const X = 3.75, up = (x) => 0.45 + 0.9 * (x / X) ** 2, half = [0, X];
    for (const k of [1, 2, 3]) { let x = col(k, up(0))[0]; for (let n = 0; n < 3; n++) x = col(k, up(x))[0]; if (x < X - 0.3) half.push(x); }
    for (const [y] of HEADR) if (y > up(0) + 0.05 && y < up(X) - 0.05) half.push(X * Math.sqrt((y - 0.45) / 0.9));
    half.sort((a, b) => a - b);
    for (let i = half.length - 1; i > 0; i--) if (half[i] - half[i - 1] > 0.9) half.splice(i, 0, (half[i] + half[i - 1]) / 2);
    const smile = [...half.slice(1).reverse().map((x) => -x), ...half].map((x, i, all) => [x, up(x), skin(x, up(x)) + 0.05, i % (all.length - 1) ? 0.09 : 0.04]);
    sweep(g, smile, 3, () => P.mouth);
    for (const s of [-1, 1]) {
      patch(g, 0.62 * s, 1.5, oct(0.11, 6), P.mouth);
      [[1.7, 2.57], [3.28, 2.39], [3.75, 0.35], [1.25, 2.1], [2, 1.3], [0.57, 2.8], [2.94, 0.2], [1.36, -0.1]].forEach(([x, y], i) => patch(g, x * s + (i % 2) * 0.2, y, oct(i % 3 ? 0.11 : 0.16, 5), P.fleck));
      const [ex, ey] = [EYE[0] * s, EYE[1]];
      if (shut) { [[-0.5, -0.1, -0.2, 0.12], [-0.2, 0.12, 0.2, 0.12], [0.2, 0.12, 0.5, -0.1]].forEach(([a, b, c, d]) => patch(g, ex, ey, [[a, b - 0.07], [c, d - 0.07], [c, d + 0.07], [a, b + 0.07]], P.mouth)); continue; }
      patch(g, ex, ey, oct(0.44, 8), "#ff8412", 0.02, 1, 0.2, 0.7, "#ff5a00");
      patch(g, ex, ey, oct(0.2, 6), "#fff2a8", 0.23, 1.6);
    }
    // Shaded soft across its faces, so the head reads as one round dome.
    return Object.assign(H.scaled(g, u), { smooth: true });
  };
  // The gills shine by their own light this much toward the tips: lost in daylight, a soft violet at night.
  const GILL_GLOW = 0.2;
  // A gill: a stalk that tapers along a bend, feathered down both sides with soft filaments.
  const gill = (g, a, c, b, fr, A) => {
    const N = 9, pts = Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return [0, 1, 2].map((j) => a[j] * (1 - t) * (1 - t) + 2 * c[j] * t * (1 - t) + b[j] * t * t).concat(0.56 - 0.4 * t); });
    const glow = (i) => GILL_GLOW * Math.min(1, i / 6);
    sweep(g, pts, 6, (i) => blend(P.skin, P.gill, Math.min(1, i / 4)), glow);
    for (let i = 2; i <= N; i++) {
      const p = pts[i], q0 = pts[Math.max(0, i - 1)], q1 = pts[Math.min(N, i + 1)], d = [0, 1, 2].map((j) => q1[j] - q0[j]), dl = Math.hypot(...d), t = d.map((v) => v / dl);
      let w = [t[1] * A[2] - t[2] * A[1], t[2] * A[0] - t[0] * A[2], t[0] * A[1] - t[1] * A[0]]; const wl = Math.hypot(...w); w = w.map((v) => v / wl);
      const v2 = [t[1] * w[2] - t[2] * w[1], t[2] * w[0] - t[0] * w[2], t[0] * w[1] - t[1] * w[0]];
      [[w, 1], [w, -1], [v2, 0.7], [v2, -0.7]].forEach(([e, q], n) => {
        const L = fr * Math.abs(q) * (i === 2 ? 0.65 : 1) * (1.05 - 0.45 * i / N), at = (f, o) => p.slice(0, 3).map((x, j) => x + t[j] * f + e[j] * Math.sign(q) * o);
        H.both(g, [at(-0.42, 0), at(0.42, 0), at(0.5 + 0.5 * L, 0.72 * L), at(0.25 + 0.55 * L, L), at(-0.1 + 0.3 * L, 0.8 * L)], (i + n) % 2 ? P.gill : blend(P.gill, "#f3d2ff", 0.4), P.gillD);
        for (const f of g.faces.slice(-2)) f.emissive = glow(i);
      });
    }
  };
  const GILLS = [[[3.76, 1.15, -0.1], [6.4, 1.35, 0], [8, 5.6, -0.6], 1.5], [[3.48, 1.1, -0.9], [6.3, 1.15, -0.8], [9.4, 2.4, -1], 1.6], [[2.91, 1.05, -1.7], [6.2, 0.85, -1.6], [8.4, -0.5, -1.5], 1.4]];
  // One side's three gills, a piece of its own on the head.
  const gillGeo = (s, u) => {
    const g = geometry();
    for (const [a, c, b, fr] of GILLS) gill(g, [a[0] * s, a[1], a[2]], [c[0] * s, c[1], c[2]], [b[0] * s, b[1], b[2]], fr, [0, 0, 1]);
    return H.scaled(g, u);
  };
  // One eye's flame, a piece of its own: tongues of fire rising off the ember's outer side, their foot at the piece's origin.
  const FLAME_OUT = [[[-0.5, 0.1], [0.05, 0.25], [-0.5, 1.15]], [[-0.3, 0.2], [0.4, 0.2], [0.12, 2]], [[0.1, 0.15], [0.56, 0.05], [0.62, 1.35]]];
  const FLAME_IN = [[[-0.38, 0.15], [-0.05, 0.25], [-0.36, 0.75]], [[-0.16, 0.25], [0.26, 0.25], [0.1, 1.35]], [[0.2, 0.2], [0.48, 0.15], [0.5, 0.85]]];
  const flameFoot = (s) => spot(EYE[0] * s, EYE[1], 0.05).c;
  const flameGeo = (s, u) => {
    const g = geometry(), { n, t } = spot(EYE[0] * s, EYE[1]);
    const tongue = (tri, tone, lift, glow) => H.poly(g, tri.map(([a, b]) => { const w = a * s + Math.max(0, b) * 0.3 * s; return [t[0] * w + n[0] * lift, b, t[2] * w + n[2] * lift]; }), tone, n, glow);
    FLAME_OUT.forEach((tri) => tongue(tri, "#ff5a00", 0, 1.1));
    FLAME_IN.forEach((tri) => tongue(tri, "#ffc02e", 0.03, 1.5));
    return H.scaled(g, u);
  };
  // A soft fist of four webbed digits, three fingers and a thumb as the body's own has, made to its fist's measure (`src`).
  const FING = [[-0.82, -0.45, 0.5], [-0.8, -0.82, 0.52], [-0.42, -1.07, 0.5], [0.1, -1.09, 0.49], [0.46, -0.95, 0.46], [0.62, -0.65, 0.43], [0.56, -0.34, 0.36], [0.5, -0.14, 0.12]];
  const POINT = [[-0.82, -0.45, 0.5], [-0.82, -1.2, 0.5], [-0.8, -2, 0.44], [-0.78, -2.5, 0.36], [-0.78, -2.76, 0.12]];
  const axHand = (side, src, point) => {
    let top = 0, wx = 0, wz = 0;
    for (let i = 1; i < src.verts.length; i += 3) top = Math.max(top, src.verts[i]);
    for (let i = 0; i < src.verts.length; i += 3) if (src.verts[i + 1] > top - 1e-5) { wx = Math.max(wx, Math.abs(src.verts[i])); wz = Math.max(wz, Math.abs(src.verts[i + 2])); }
    const s = top / 1.88, g = geometry(), first = side < 0 ? 0 : 2, S = side;
    H.loft(g, [[1.88, wx / s, wz / s, 0.4], [1.18, wx / s, wz / s, 0.4], [0.3, 1.56, 1.16, 0.45, 0, -0.1], [-0.08, 1.6, 1.12, 0.45, 0, -0.14], [-0.5, 1.56, 0.85, 0.35, 0, -0.3], [-1, 1.5, 0.55, 0.3, 0, -0.3]], [SKIN, SKIN, SKIN, P.deep, P.deep]);
    for (let j = 0; j < 3; j++) {
      const x = -1.07 + j * 1.07, path = point && j === first ? POINT : FING;
      sweep(g, path.map(([z, y, r]) => [x, y, z, r]), 6, (i) => i > path.length - 4 ? P.lite : SKIN);
      if (j < 2 && !(point && (j === first || j + 1 === first))) for (let i = 0; i < 3; i++) {
        const [z0, y0] = FING[i], [z1, y1] = FING[i + 1], o = 0.3;
        H.poly(g, [[x + 0.3, y0, z0 - o], [x + 0.77, y0, z0 - o], [x + 0.77, y1 - (i === 2) * o, z1 - o * (i < 2)], [x + 0.3, y1 - (i === 2) * o, z1 - o * (i < 2)]], P.web, [0, -0.3, -1]);
      }
    }
    sweep(g, [[1.25 * S, 0.95, 0.45, 0.4], [1.5 * S, 0.25, 0.72, 0.47], [1.52 * S, -0.3, 1, 0.45], [1.2 * S, -0.58, 1.26, 0.42], [0.6 * S, -0.66, 1.33, 0.4], [0.05 * S, -0.68, 1.31, 0.36], [-0.22 * S, -0.68, 1.29, 0.12]], 6, (i) => i > 3 ? P.lite : SKIN);
    for (let i = 0; i < g.verts.length; i++) g.verts[i] *= s;
    return g;
  };
  const axHands = (body) => {
    const src = body.handR, R = axHand(-1, src), Lh = axHand(1, src), tw = {};
    R.otherFist = () => Lh; Lh.otherFist = () => R;
    R.pointing = () => tw.r || (tw.r = Object.assign(axHand(-1, src, true), { characterPart: true }));
    Lh.pointing = () => tw.l || (tw.l = Object.assign(axHand(1, src, true), { characterPart: true }));
    body.handR = R; body.handL = Lh;
  };
  // A webbed foot over the body's own: five toes fanned from a soft pad, paler webs between them. `s` is the leg's side.
  const axFoot = (g, s) => {
    H.loft(g, [[-7, 1.78, 0.5, 0.3, 0, 3.17], [-6.5, 1.78, 0.5, 0.35, 0, 3.17], [-6.1, 1.72, 0.42, 0.3, 0, 3.1]], [SKIN, SKIN]);
    const tips = [];
    for (let i = 0; i < 5; i++) {
      const f = i - 2, x0 = -s * f * 0.62, x1 = -s * (f * 1.08 - 0.3), z1 = 4.55 - Math.abs(f - 0.3) * 0.38;
      sweep(g, [[x0, -6.42, 1.7, 0.2], [x0, -6.2, 2.3, 0.36], [(x0 * 2 + x1) / 3, -6.3, 3.2, 0.4], [x1, -6.58, z1 - 0.35, 0.4], [x1, -6.6, z1, 0.42], [x1, -6.68, z1 + 0.3, 0.14]], 6, (n) => n > 2 ? P.lite : SKIN);
      tips.push([x1, z1]);
    }
    const rim = [[1.78, 3.2], ...tips.map(([x, z]) => [x, z - 0.1]).sort((a, b) => b[0] - a[0]), [-1.78, 3.2]];
    H.slab(g, rim.map(([x, z]) => [x, -7, z]), [0, 1, 0], 0.26, 0.97, P.web, P.web);
  };
  BL.characters.add({
    handle: "Bitcoin-Bill",
    github: "Bitclank-Bill",
    display: "Bitclank-Bill",
    joined: 1792943472,
    lastCommit: 1792943472,
    look: {
      face: "beard", noPupils: true, height: 1.04, petRidesHat: true,
      skin: P.skin, hair: "#1b1816", fur: "#a97f52",
      portrait: { min: [-1, -2, 0], max: [7, 6, 8] }
    },
    voice: {
      poke: "clank clank",
      idle: [
        "Roll the dice, make the seed.",
        "Not your keys, not your coconuts.",
        "Read the white paper. Then read it again.",
        "Laser eyes on. Stack sats.",
        "Hold on tight, little dog.",
        "Proof of work, not proof of talk."
      ]
    },
    dress: {
      torso(k, v) {
        const skin = k.skinJ;
        v.fill(1, 7, 3, 7, 1, 4, k.color(CARIB));
        v.fill(1, 1, 7, 7, 1, 4, skin);
        v.fill(7, 7, 7, 7, 1, 4, skin);
        v.fill(3, 5, 6, 7, 4, 4, skin);
      },
      club(k) {
        H = BL.heroBody;
        return { default: swordGeo(k.u), rest: { x: 0.95, z: 0 }, carry: { x: 0.95, z: 0 } };
      },
      model(k, wear) {
        H = BL.heroBody;
        const u = k.u, body = wear(), S = H.trunk(false), key = (k.traits.slim ? "s" : "r") + (k.traits.bodyShape || ""), same = body.forearmL === body.forearm;
        axHands(body);
        body.torso = merge(body.torso, plateGeo(S, u));
        if (CHRISTMAS) addChild(k.parts.torso, createNode({ geometry: lightsGeo(key, S, S.from(3.825), u) }));
        body.arm = merge(body.arm, shoulderGeo(-1, u));
        body.armL = merge(body.armL, shoulderGeo(1, u));
        body.forearm = merge(body.forearm, bracerGeo(u));
        body.forearmL = same ? body.forearm : merge(body.forearmL, bracerGeo(u));
        body.leg = stance(merge(body.leg, greaveGeo(-1, u)), -1, u);
        body.legL = stance(merge(body.legL, greaveGeo(1, u)), 1, u);
        return { ...body, legX: HIP * u, headOpen: headGeo(false, u), headClosed: headGeo(true, u) };
      },
      hatNodes(k) {
        H = BL.heroBody;
        addChild(k.parts.head, createNode({ geometry: helmGeo(k.u) }));
      },
      extras(k) {
        H = BL.heroBody;
        // The game's own flame flicker (character-aura.js) runs on the nodes in `torch` and throws sparks off the first one
        // while it is drawn: an empty hidden node goes first, so the eyes burn without cubes flying past his face.
        k.parts.torch = [createNode({ visible: false })];
        addChild(k.parts.head, k.parts.torch[0]);
        for (const side of [-1, 1]) {
          addChild(k.parts.head, createNode({ geometry: gillGeo(side, k.u) }));
          const at = flameFoot(side);
          k.parts.torch.push(createNode({ position: { x: at[0] * k.u, y: at[1] * k.u, z: at[2] * k.u }, geometry: flameGeo(side, k.u) }));
          addChild(k.parts.head, k.parts.torch[k.parts.torch.length - 1]);
        }
        const s = 0.7, h = k.h, unit = k.u / 2;
        k.parts.dog = createNode({ position: { x: 0.55 * h, y: -k.legH, z: -0.25 * h }, scale: { x: s, y: s, z: s }, geometry: kobeGeo(unit) });
        if (CHRISTMAS) addChild(k.parts.dog, createNode({ position: { x: 0, y: 18.1 * unit, z: 6.9 * unit }, rotation: { x: 0, y: 0, z: -0.04 }, geometry: hatGeo(unit / 2) }));
        addChild(k.root, k.parts.dog);
      }
    }
  });
})();
