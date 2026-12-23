// Makes a baked character lighter without changing how it looks:
//   node tools/slim.mjs <character.json> [out.json]
// Written for this body, and it drops what it does not know, so check any other in the game's own validator.
// Run it after every bake (npm run character:bake in the game's repository). Plain Node, nothing to install, and
// running it twice changes nothing more. What it does to each mesh:
//   1. positions to an eighth of a millimetre, so points meant to be one point are one point;
//   2. a point stored once for every face that uses it (a smooth mesh only where its shading agrees);
//   3. faces that no eye outside the body can see (under the plate, the greaves, the hair) taken out;
//   4. neighbouring faces that are one flat, one-coloured polygon joined into one;
//   5. a glow channel that is all zeros left out, and a mesh stored twice stored once;
//   6. the stock rifle, 20 KB of every bake, left as three plain blocks. The game puts its own rifle there as it restores
//      a character whose hooks do not name "gear" (models.js `templateFor`), so the blocks are never drawn.
import { readFileSync, writeFileSync } from "node:fs";

const GRID = 8192, TYPES = { verts: Float32Array, sizes: Uint8Array, index: Uint32Array, colors: Uint8Array, emissive: Float64Array, normals: Float32Array };
const decode = (text, Type) => new Type(new Uint8Array(Buffer.from(text, "base64")).buffer);
const encode = (list, Type) => { const a = Type.from(list); return Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64"); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// ---- a mesh as points and faces ----
const read = (x) => {
  const verts = decode(x.verts, Float32Array), sizes = decode(x.sizes, Uint8Array), index = decode(x.index, Uint32Array), colors = decode(x.colors, Uint8Array);
  const glow = x.emissive ? decode(x.emissive, Float64Array) : null, points = [], faces = [];
  for (let i = 0; i < verts.length; i += 3) points.push([verts[i], verts[i + 1], verts[i + 2]]);
  for (let f = 0, at = 0; f < sizes.length; at += sizes[f++]) faces.push({ i: Array.from(index.subarray(at, at + sizes[f])), color: colors[f * 3] << 16 | colors[f * 3 + 1] << 8 | colors[f * 3 + 2], glow: glow ? Math.max(0, glow[f]) : 0 });
  return { points, faces, smooth: !!x.smooth };
};
const write = (mesh, x) => {
  const at = new Map(), verts = [], index = [];
  for (const f of mesh.faces) for (const i of f.i) { if (!at.has(i)) { at.set(i, at.size); verts.push(...mesh.points[i]); } index.push(at.get(i)); }
  const out = { ...x, verts: encode(verts, Float32Array), sizes: encode(mesh.faces.map((f) => f.i.length), Uint8Array), index: encode(index, Uint32Array),
    colors: encode(mesh.faces.flatMap((f) => [f.color >> 16, f.color >> 8 & 255, f.color & 255]), Uint8Array) };
  if (mesh.faces.some((f) => f.glow)) out.emissive = encode(mesh.faces.map((f) => f.glow), Float64Array); else delete out.emissive;
  return out;
};
// Newell's normal, its length twice the face's area.
const normalOf = (points, ids) => {
  let x = 0, y = 0, z = 0;
  for (let k = 0; k < ids.length; k++) {
    const a = points[ids[k]], b = points[ids[(k + 1) % ids.length]];
    x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return [x, y, z];
};

// ---- 1 and 2: rounding and sharing points ----
const weld = (mesh) => {
  const normals = mesh.points.map(() => [0, 0, 0]);
  for (const f of mesh.faces) { const n = normalOf(mesh.points, f.i); for (const i of f.i) for (let a = 0; a < 3; a++) normals[i][a] += n[a]; }
  const seen = new Map(), points = [], to = mesh.points.map((p, i) => {
    const q = p.map((v) => Math.round(v * GRID) / GRID + 0), key = q.join(), n = unit(normals[i]);
    const group = seen.get(key) || seen.set(key, []).get(key), found = group.find((g) => !mesh.smooth || dot(g.n, n) > 0.9995);
    if (found) return found.id;
    group.push({ id: points.length, n }); points.push(q);
    return points.length - 1;
  });
  const faces = [];
  for (const f of mesh.faces) {
    const ids = f.i.map((i) => to[i]).filter((v, k, all) => points[v].join() !== points[all[(k + 1) % all.length]].join());
    if (ids.length > 2 && Math.hypot(...normalOf(points, ids)) > 1e-9) faces.push({ ...f, i: ids });
  }
  return { ...mesh, points, faces };
};

// ---- 3: what nobody can see ----
// Rays go out from points all over a face. The game draws a surface from its front only, so a ray is stopped by a
// surface that faces the eye at its far end, and the rays that get away keep the face.
const RAYS = 96, SPOTS = [], DIRECTIONS = [];
for (let a = 0; a <= 7; a++) for (let b = 0; a + b <= 7; b++) {
  const m = 0.985, k = (1 - m) / 3, turn = SPOTS.length * 0.7548776662, lift = SPOTS.length * 0.5698402910;
  SPOTS.push([a / 7 * m + k, b / 7 * m + k, (7 - a - b) / 7 * m + k]);
  // Every spot looks along its own directions, spread evenly over the sphere.
  const set = new Float64Array(RAYS * 3);
  for (let i = 0; i < RAYS; i++) { const y = 1 - 2 * ((i + lift) % RAYS + 0.5) / RAYS, r = Math.sqrt(Math.max(0, 1 - y * y)), w = i * 2.399963229728653 + turn * 6.283185307; set[i * 3] = Math.cos(w) * r || 1e-9; set[i * 3 + 1] = y || 1e-9; set[i * 3 + 2] = Math.sin(w) * r || 1e-9; }
  DIRECTIONS.push(set);
}
// A face stays when this many of its rays get away (under 2% of them): fewer is a slit nobody can look through, such as
// the body inside its own plate, the mail inside the gloves and the skin between the toes.
const AWAY = 28;
const trisOf = (mesh, shift = [0, 0, 0], tag = 0) => mesh.faces.flatMap((f, id) => {
  const P = f.i.map((i) => mesh.points[i].map((v, a) => v + shift[a])), n = unit(normalOf(mesh.points, f.i));
  return P.slice(2).map((r, k) => ({ p: P[0], q: P[k + 1], r, n, f: tag + id }));
});
// Boxes within boxes: `box` six numbers a node, `next` where a missed node's search goes on, `at` its triangles or -1.
const treeOf = (tris) => {
  const box = [], next = [], at = [], many = [], T = [], face = [];
  const build = (list) => {
    const id = next.length, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const t of list) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], t.p[a], t.q[a], t.r[a]); hi[a] = Math.max(hi[a], t.p[a], t.q[a], t.r[a]); }
    box.push(...lo.map((v) => v - 1e-6), ...hi.map((v) => v + 1e-6)); next.push(0); at.push(-1); many.push(0);
    if (list.length < 5) {
      at[id] = face.length; many[id] = list.length;
      for (const t of list) { face.push(t.f); T.push(...t.p, ...sub(t.q, t.p), ...sub(t.r, t.p), ...t.n); }
    } else {
      const wide = sub(hi, lo), a = wide.indexOf(Math.max(...wide)), sorted = list.slice().sort((s, t) => s.p[a] + s.q[a] + s.r[a] - t.p[a] - t.q[a] - t.r[a]), half = sorted.length >> 1;
      build(sorted.slice(0, half)); build(sorted.slice(half));
    }
    next[id] = next.length;
  };
  build(tris);
  return { box: Float64Array.from(box), next: Int32Array.from(next), at: Int32Array.from(at), many: Int32Array.from(many), T: Float64Array.from(T), face: Int32Array.from(face) };
};
const stopped = ({ box, next, at, many, T, face }, x, y, z, dx, dy, dz, skip) => {
  const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
  for (let id = 0; id < next.length;) {
    const b = id * 6;
    let u = (box[b] - x) * ix, v = (box[b + 3] - x) * ix, t0 = u < v ? u : v, t1 = u < v ? v : u;
    u = (box[b + 1] - y) * iy; v = (box[b + 4] - y) * iy; if (u > v) { const k = u; u = v; v = k; } if (u > t0) t0 = u; if (v < t1) t1 = v;
    u = (box[b + 2] - z) * iz; v = (box[b + 5] - z) * iz; if (u > v) { const k = u; u = v; v = k; } if (u > t0) t0 = u; if (v < t1) t1 = v;
    if (t1 < 0 || t0 > t1) { id = next[id]; continue; }
    if (at[id] >= 0) for (let k = at[id], end = k + many[id]; k < end; k++) {
      const o = k * 12;
      if (face[k] === skip || T[o + 9] * dx + T[o + 10] * dy + T[o + 11] * dz <= 1e-9) continue;
      const ux = T[o + 3], uy = T[o + 4], uz = T[o + 5], vx = T[o + 6], vy = T[o + 7], vz = T[o + 8];
      const hx = dy * vz - dz * vy, hy = dz * vx - dx * vz, hz = dx * vy - dy * vx, det = ux * hx + uy * hy + uz * hz;
      if (det < 1e-14 && det > -1e-14) continue;
      const sx = x - T[o], sy = y - T[o + 1], sz = z - T[o + 2], a = (sx * hx + sy * hy + sz * hz) / det;
      if (a < 0 || a > 1) continue;
      const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, c = (dx * qx + dy * qy + dz * qz) / det;
      if (c < 0 || a + c > 1) continue;
      if ((vx * qx + vy * qy + vz * qz) / det > 2e-5) return true;
    }
    id++;
  }
  return false;
};
const seenFaces = (tris, count, tree) => {
  const seen = new Uint8Array(count);
  for (const t of tris) {
    if (seen[t.f]) continue;
    let away = 0;
    const [nx, ny, nz] = t.n;
    search: for (let s = 0; s < SPOTS.length; s++) {
      const [a, b, c] = SPOTS[s], set = DIRECTIONS[s], o = [0, 1, 2].map((k) => t.p[k] * a + t.q[k] * b + t.r[k] * c + t.n[k] * 3e-5);
      for (let i = 0; i < set.length; i += 3) if (set[i] * nx + set[i + 1] * ny + set[i + 2] * nz > 0.01 && !stopped(tree, o[0], o[1], o[2], set[i], set[i + 1], set[i + 2], t.f)) if (++away === AWAY) { seen[t.f] = 1; break search; }
    }
  }
  return seen;
};
const uncover = (mesh, seen) => {
  if (!mesh.smooth) return { ...mesh, faces: mesh.faces.filter((f, i) => seen[i]) };
  // A smooth mesh is shaded from every face round a point, so a hidden face stays while a seen one shares a point with it.
  const shown = new Set(mesh.faces.flatMap((f, i) => seen[i] ? f.i : []));
  return { ...mesh, faces: mesh.faces.filter((f) => f.i.some((i) => shown.has(i))) };
};

// ---- 4: one flat polygon, one face ----
const convex = (points, ids, n) => {
  let turned = 0;
  for (let k = 0; k < ids.length; k++) {
    const a = points[ids[k]], b = points[ids[(k + 1) % ids.length]], c = points[ids[(k + 2) % ids.length]], u = sub(b, a), v = sub(c, b), s = dot(cross(u, v), n) / (Math.hypot(...u) * Math.hypot(...v));
    if (s < -1e-5 || dot(u, v) < 0 && Math.abs(s) < 1e-3) return false;
    turned += Math.atan2(s, dot(u, v) / (Math.hypot(...u) * Math.hypot(...v)));
  }
  return Math.abs(turned - Math.PI * 2) < 0.01;
};
const join = (mesh) => {
  if (mesh.smooth) return mesh;
  const { points } = mesh, faces = mesh.faces.map((f) => ({ ...f, n: unit(normalOf(points, f.i)) }));
  for (let changed = true; changed;) {
    changed = false;
    const edges = new Map();
    faces.forEach((f, id) => f && f.i.forEach((a, k) => edges.set(a + ">" + f.i[(k + 1) % f.i.length], id)));
    for (let id = 0; id < faces.length; id++) {
      for (let again = true; again && faces[id];) {
        again = false;
        const f = faces[id];
        for (let k = 0; k < f.i.length && !again; k++) {
          const a = f.i[k], b = f.i[(k + 1) % f.i.length], other = edges.get(b + ">" + a), g = faces[other];
          if (!g || other === id || g.color !== f.color || g.glow !== f.glow || dot(f.n, g.n) < 0.9999995 || f.i.length + g.i.length > 34) continue;
          if (g.i.some((i) => Math.abs(dot(sub(points[i], points[a]), f.n)) > 3e-5)) continue;
          // Round f from b back to a, then round g from a back to b; the edges they share fall out.
          const from = (list, at) => list.slice(at).concat(list.slice(0, at)), loop = [...from(f.i, (k + 1) % f.i.length), ...from(g.i, (g.i.indexOf(a) + 1) % g.i.length).slice(0, -2)];
          for (let cut = true; cut && loop.length > 2;) { cut = false; for (let j = 0; j < loop.length; j++) if (loop[j] === loop[(j + 2) % loop.length]) { const two = [j, (j + 1) % loop.length].sort((x, y) => y - x); for (const t of two) loop.splice(t, 1); cut = true; break; } }
          if (loop.length < 3 || new Set(loop).size !== loop.length || !convex(points, loop, f.n)) continue;
          faces[id] = { ...f, i: loop }; faces[other] = null;
          loop.forEach((v, j) => edges.set(v + ">" + loop[(j + 1) % loop.length], id));
          again = changed = true;
        }
      }
    }
  }
  const left = faces.filter(Boolean);
  // A point in the middle of a straight edge goes when every face that has it has it there.
  const middle = new Map();
  for (const f of left) f.i.forEach((b, k) => {
    const a = points[f.i[(k + f.i.length - 1) % f.i.length]], c = points[f.i[(k + 1) % f.i.length]], u = unit(sub(points[b], a)), v = unit(sub(c, points[b]));
    middle.set(b, middle.get(b) !== false && dot(u, v) > 0.9999999);
  });
  for (const f of left) { const i = f.i.filter((b) => !middle.get(b)); if (i.length > 2) f.i = i; }
  return { ...mesh, faces: left };
};

// ---- 6: the rifle the game brings itself ----
const BLOCKS = [[0.09, 0.12, -0.51, -0.23, 0x9a5b32], [0.11, 0.13, -0.23, 0.17, 0x2a2e36], [0.04, 0.04, 0.17, 0.66, 0x2a2e36]];
const blocks = (h) => {
  const mesh = { points: [], faces: [], smooth: false };
  for (const [w, t, z0, z1, color] of BLOCKS) {
    const o = mesh.points.length;
    for (const z of [z0, z1]) for (const y of [-t / 2, t / 2]) for (const x of [-w / 2, w / 2]) mesh.points.push([x * h, y * h, z * h]);
    for (const i of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) mesh.faces.push({ i: i.map((v) => v + o), color, glow: 0 });
  }
  return mesh;
};

export const slim = (source) => {
  const gun = source.build.skins.gun.default, held = source.nodes[source.parts.gunBody], own = source.hooks.includes("gear") || held?.geometry !== gun || held.visible === false;
  const data = own ? source : { ...source, geometries: source.geometries.map((x, g) => g === gun ? write(blocks(source.build.height), x) : x) };
  const G = data.geometries.map((x) => x.normals || x.voxel ? null : weld(read(x))), named = new Set(Object.values(data.parts).flat());
  // An ornament with no name of its own, fixed square on the part it hangs from, hides that part and is hidden by it.
  const uses = G.map((_, g) => data.nodes.filter((n) => n.geometry === g).length), groups = G.map((_, g) => [[g, [0, 0, 0]]]);
  data.nodes.forEach((n, id) => {
    const on = data.nodes[n.parent];
    if (named.has(id) || n.geometry === undefined || on?.geometry === undefined || on.skins || n.visible === false || n.scale.some((s) => s !== 1) || n.rotation.some((r) => r) || uses[n.geometry] !== 1 || uses[on.geometry] !== 1) return;
    if (!G[n.geometry] || !G[on.geometry]) return;
    // A head wears its closed eyes in the same place.
    const both = n.parent === data.parts.head ? [...new Set([on.geometry, data.build.headClosed])] : [on.geometry];
    for (const g of both) groups[g].push([n.geometry, n.position]);
    groups[n.geometry].push([on.geometry, n.position.map((v) => -v)]);
  });
  const seen = G.map((mesh, g) => {
    if (!mesh) return null;
    let tag = 0;
    const tris = groups[g].flatMap(([o, shift]) => { const list = trisOf(G[o], shift, tag); tag += G[o].faces.length; return list; });
    return seenFaces(tris.filter((t) => t.f < mesh.faces.length), mesh.faces.length, treeOf(tris));
  });
  const meshes = data.geometries.map((x, g) => G[g] ? write(join(uncover(G[g], seen[g])), x) : x);
  // The same mesh twice is one mesh.
  const kept = [], at = new Map(), to = meshes.map((x) => { const key = JSON.stringify(x); if (!at.has(key)) { at.set(key, kept.length); kept.push(x); } return at.get(key); });
  const map = (o) => o && Object.fromEntries(Object.entries(o).map(([k, g]) => [k, to[g]])), b = data.build;
  for (const x of kept) for (const k of ["pointing", "tinted"]) if (x[k] !== undefined) x[k] = to[x[k]];
  return { ...data, geometries: kept,
    nodes: data.nodes.map((n) => ({ ...n, ...(n.geometry === undefined ? null : { geometry: to[n.geometry] }), ...(n.skins ? { skins: map(n.skins) } : null) })),
    build: { ...b, headOpen: to[b.headOpen], headClosed: to[b.headClosed], portraitHead: to[b.portraitHead], skins: { club: map(b.skins.club), gun: map(b.skins.gun) }, tint: b.tint && b.tint.map((p) => p.map((g) => to[g])) },
    bare: data.bare && map(data.bare) };
};

if (process.argv[1] && import.meta.url.endsWith(encodeURI(process.argv[1].split("/").pop()))) {
  const [file, out = file] = process.argv.slice(2);
  if (!file) { console.error("Name a baked character: node tools/slim.mjs <character.json> [out.json]"); process.exit(1); }
  const before = readFileSync(file, "utf8"), after = JSON.stringify(slim(JSON.parse(before)));
  writeFileSync(out, after);
  console.log(`${out}: ${Buffer.byteLength(before)} to ${Buffer.byteLength(after)} bytes`);
}
