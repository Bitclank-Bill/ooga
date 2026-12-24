// Proves room-data.json rebuilds the room the code makes, part by part.
//   node main-room/cenote/tools/check.mjs <oogaboogaland checkout> [another code version]
import fs from "node:fs";
import path from "node:path";
import { codeRoom, HERE, SOURCE, PASSAGE } from "./code-room.mjs";
import { restore, validate } from "./room-data.mjs";

const [checkout, other] = process.argv.slice(2);
if (!checkout) { console.error("node main-room/cenote/tools/check.mjs <oogaboogaland checkout> [code version]"); process.exit(1); }
const text = fs.readFileSync(path.join(HERE, "../room-data.json"), "utf8"), source = other ? path.resolve(other) : SOURCE;
const day = codeRoom(checkout, { source }), dark = codeRoom(checkout, { source, night: true });
// Positions are kept on a grid of 1/8192 m, so no corner may move further than half a step. Colours are whole numbers.
const NEAR = 0.5 / 8192 + 1e-6, rgb = (c) => typeof c === "string" ? [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)) : [...c].map(Math.round);
let worst = 0;
const corners = (g, f) => f.i.map((k) => [g.verts[k * 3], g.verts[k * 3 + 1], g.verts[k * 3 + 2]]);
const sameFace = (A, a, B, b, paint) => {
  if (a.i.length !== b.i.length || paint && (rgb(a.color).join() !== rgb(b.color).join() || a.emissive !== b.emissive)) return false;
  const p = corners(A, a), q = corners(B, b);
  return p.every((v, i) => v.every((x, k) => { const d = Math.abs(x - q[i][k]); worst = Math.max(worst, d); return d <= NEAR; }));
};
// Which faces share a corner decides where shading is smooth, so the sharing must match too.
const sharing = (faces) => { const ids = new Map(); return faces.flatMap((f) => f.i.map((k) => { if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); })).join(); };
const samePicture = (surface, p) => {
  const b = (surface.canvas || surface.fallback()).getContext("2d").bitmap(), n = b.channels, m = p.image.channels;
  return p.image.width === b.width && p.image.height === b.height && p.rect.every((v, i) => Math.abs(v - surface.rect[i]) < 1e-5) && p.add === (surface.blend ? surface.bright : undefined)
    && p.image.pixels.every((v, i) => v === b.pixels[Math.floor(i / m) * n + i % m]);
};
const compare = (data, sides = { day, dark }) => {
  const wrong = [], made = restore(data), node = (name) => made.nodes.find((n) => n.name === name);
  const mesh = (what, code, faces, g, paint = true) => {
    if (faces.length !== g.faces.length) return wrong.push(`${what}: ${g.faces.length} faces, the code has ${faces.length}`);
    const at = faces.findIndex((f, i) => !sameFace(code, f, g, g.faces[i], paint));
    if (at >= 0) wrong.push(`${what}: face ${at} differs`);
    else if (sharing(faces) !== sharing(g.faces)) wrong.push(`${what}: corners are shared differently`);
    if (paint && (!!code.smooth !== !!g.smooth || (code.castShadow === false) !== (g.castShadow === false) || (code.glass || 0) !== (g.glass || 0) || (code.lightBeam || 0) !== (g.beam || 0) || faces.every((f) => f.lake) !== !!g.water)) wrong.push(`${what}: surface differs`);
    if (!!code.imageSurface !== !!g.picture || g.picture && !samePicture(code.imageSurface, g.picture)) wrong.push(`${what}: picture differs`);
  };
  const seen = new Set();
  sides.day.nodes.forEach(({ node: code, name }, i) => {
    const parts = [node(name), ...(name === "ground" ? [node("passage-crystals")] : name === "shallow-water" ? [node("passage-water")] : [])], V = code.geometry.verts;
    if (parts.some((p) => !p)) return wrong.push(`${name}: missing`);
    for (const p of parts) {
      seen.add(p.name);
      if (["position", "rotation", "scale"].some((k) => ["x", "y", "z"].some((a, n) => Math.abs(code[k][a] - p[k][n]) > 1e-5))) wrong.push(`${p.name}: placed differently`);
      if (Math.abs(code.glow - p.day) > 1e-5 || Math.abs(sides.dark.nodes[i].node.glow - p.night) > 1e-5 || code.visible !== (p.visible ?? true)) wrong.push(`${p.name}: lit differently`);
    }
    if (parts.length === 1) return mesh(name, code.geometry, code.geometry.faces, parts[0].geometry);
    const line = name === "ground" ? -5.3 : -4.49, out = (f) => f.i.every((k) => V[k * 3 + 2] < line);
    mesh(name, code.geometry, code.geometry.faces.filter((f) => !out(f)), parts[0].geometry);
    mesh(parts[1].name, code.geometry, code.geometry.faces.filter(out), parts[1].geometry);
  });
  for (const n of made.nodes) if (!seen.has(n.name)) wrong.push(`${n.name}: not in the code`);
  mesh("stand", sides.day.stand, sides.day.stand.faces, made.stand, false);
  mesh("bed", sides.day.bedding, sides.day.bedding.faces, made.bed);
  return wrong;
};
const results = [], say = (ok, line) => { results.push(ok); console.log(`${ok ? "ok  " : "FAIL"} ${line}`); };

const data = JSON.parse(text), broken = validate(data, Buffer.byteLength(text));
say(!broken, `the file passes its own checks${broken ? ": " + broken : ""}`);
const wrong = compare(data);
say(!wrong.length, wrong.length ? wrong.join("; ") : `all ${data.nodes.length} parts, the bed and the standing mesh match the code (no corner more than ${(worst * 1000).toFixed(3)} mm away)`);

// The check has to be able to fail: spoil one thing at a time and see that it is noticed.
const copy = () => JSON.parse(text), spoil = (g, key, Type, change) => { const a = new Type(Uint8Array.from(Buffer.from(g[key], "base64")).buffer); change(a); g[key] = Buffer.from(a.buffer).toString("base64"); };
const tricks = [
  ["a corner moved 1 mm", (d) => spoil(d.geometries[8], "verts", Float32Array, (a) => { a[300] += 0.001; })], ["one colour changed", (d) => spoil(d.geometries[2], "colors", Uint8Array, (a) => { a[90] ^= 1; })],
  ["a part moved", (d) => { d.nodes[20].position[0] += 0.001; }], ["a part missing", (d) => { d.nodes.splice(12, 1); }], ["a night light changed", (d) => { d.nodes[3].night += 0.01; }],
  ["the standing mesh moved", (d) => spoil(d.geometries[d.stand.geometry], "verts", Float32Array, (a) => { a[4] += 0.001; })], ["a pixel changed", (d) => spoil(d.pictures[0], "pixels", Uint8Array, (a) => { a[30] ^= 1; })]
];
const missed = tricks.filter(([, trick]) => { const d = copy(); trick(d); return !compare(d).length; }).map(([name]) => name);
say(!missed.length, missed.length ? `not noticed: ${missed.join(", ")}` : `${tricks.length} spoiled copies are all noticed`);
const bad = [(d) => { d.script = "x"; }, (d) => { d.nodes[0].onclick = "x"; }, (d) => { d.nodes[0].geometry = 999; }, (d) => { d.geometries[0].verts = "?"; }, (d) => { d.interactions[0].seenBy = "all"; }, (d) => { d.pictures[0].width = 9999; }, (d) => { d.nodes[0].position[1] = 1e9; }, (d) => spoil(d.geometries[0], "index", Uint32Array, (a) => { a[0] = 1e6; })];
say(bad.every((trick) => { const d = copy(); trick(d); return validate(d) !== null; }), `${bad.length} unsafe files are refused`);

// Doors differ only in how long the passage is. See which parts change with it.
for (const far of [11.75, 12, 4.75]) {
  const there = codeRoom(checkout, { source, far }), mine = restore(data), differ = [];
  for (const { node, name, place } of there.nodes) {
    if (place !== "room") continue;
    const g = mine.nodes.find((n) => n.name === name).geometry, V = node.geometry.verts, line = name === "ground" ? -5.3 : name === "shallow-water" ? -4.49 : -99, faces = node.geometry.faces.filter((f) => !f.i.every((k) => V[k * 3 + 2] < line));
    if (faces.length !== g.faces.length || faces.some((f, i) => !sameFace(node.geometry, f, g, g.faces[i], true))) differ.push(name);
  }
  // Behind a door with next to no passage the code draws its front wall further in, and other stalactites.
  const expected = far > PASSAGE ? "" : "entrance-wall, ceiling, shallow-water";
  say(differ.join(", ") === expected, `a door ${far} m from the room's centre: ${differ.length ? "differs in " + differ.join(", ") : "the room is the same"}`);
}

// Walk the standing mesh from the door: a body 0.3 m round that climbs 0.6 m has to reach every place and get back out.
const S = 0.1, W = 75, D = 90, top = new Float64Array(W * D), stand = restore(data).stand, V = stand.verts;
for (const f of stand.faces) for (let i = 1; i + 1 < f.i.length; i++) {
  const [a, b, c] = [f.i[0], f.i[i], f.i[i + 1]].map((k) => k * 3), area = (V[b + 2] - V[c + 2]) * (V[a] - V[c]) + (V[c] - V[b]) * (V[a + 2] - V[c + 2]);
  if (Math.abs(area) < 1e-9) continue;
  for (let j = 0; j < D; j++) {
    const z = j * S - 4.45;
    if (z < Math.min(V[a + 2], V[b + 2], V[c + 2]) || z > Math.max(V[a + 2], V[b + 2], V[c + 2])) continue;
    for (let n = 0; n < W; n++) {
      const x = n * S - 3.7, u = ((V[b + 2] - V[c + 2]) * (x - V[c]) + (V[c] - V[b]) * (z - V[c + 2])) / area, v = ((V[c + 2] - V[a + 2]) * (x - V[c]) + (V[a] - V[c]) * (z - V[c + 2])) / area;
      if (u > -1e-6 && v > -1e-6 && u + v < 1 + 1e-6) top[j * W + n] = Math.max(top[j * W + n], u * V[a + 1] + v * V[b + 1] + (1 - u - v) * V[c + 1]);
    }
  }
}
const fits = (p, feet) => {
  const i = p % W, j = Math.floor(p / W);
  if (i < 3 || i > W - 4 || j > D - 4) return false;
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (x * x + y * y <= 9 && j + y >= 0 && top[(j + y) * W + i + x] > feet + 0.6) return false;
  return true;
};
const walk = (from) => { const been = new Set([from]), next = [from]; while (next.length) { const p = next.pop(); for (const q of [p - 1, p + 1, p - W, p + W]) if (q >= 0 && q < top.length && !been.has(q) && Math.abs(q % W - p % W) < 2 && top[q] - top[p] <= 0.6 && fits(q, top[q])) { been.add(q); next.push(q); } } return been; };
const cell = (x, z) => Math.round((z + 4.45) / S) * W + Math.round((x + 3.7) / S), door = cell(0, -4.3), all = walk(door);
const places = { bed: [0.95, 2.6], window: [0.6, 3.4], bowl: [0.75, 1.45], miner: [2.7, -1.9], pool: [-2, 2.1] }, cut = Object.keys(places).filter((k) => !all.has(cell(...places[k])));
say(!cut.length && [...all].filter((_, i) => i % 97 === 0).every((p) => walk(p).has(door)), cut.length ? `cannot walk to: ${cut.join(", ")}` : `walking from the door reaches the ${Object.keys(places).join(", ")}, and every spot tried leads back out`);
// The stone rests open, is solid only there, and leaves room for two bodies side by side all the way in.
const stone = data.nodes.find((n) => n.name === "entrance-stone"), opens = data.suggested.motions.find((m) => m.nodes.includes("entrance-stone")), shut = opens.far[0].position, rests = opens.near[0];
// The opening is 2.2 m wide, so a body's middle can be up to 0.8 m either side of the centre line.
const lane = Array.from({ length: 17 }, (_, i) => (i - 8) / 10), rows = Array.from({ length: 15 }, (_, j) => j * S - 4.4), tight = rows.filter((z) => !lane.every((x) => all.has(cell(x, z))));
const solidAt = (x, z) => top[cell(x, z)] > 0.6, sound = stone.position.join() === rests.position.join() && stone.rotation.join() === rests.rotation.join() && [-1, 0].every((dz) => solidAt(rests.position[0], shut[2] + dz * 0.05)) && [-0.9, -0.5, 0, 0.5, 0.9].every((x) => !solidAt(shut[0] + x, shut[2]));
say(sound && !tight.length, tight.length ? `the way in is narrowed at z ${tight.map((z) => z.toFixed(2)).join(", ")}` : `the stone ${sound ? "rests open, is solid only there and leaves all 2.2 m of the way in clear, enough for two bodies to pass" : "is not where the motion says"}`);
process.exitCode = results.every(Boolean) ? 0 : 1;
