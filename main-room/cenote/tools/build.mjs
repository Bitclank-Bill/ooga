// Turns the cenote into data.   node main-room/cenote/tools/build.mjs <oogaboogaland checkout>
import fs from "node:fs";
import path from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { codeRoom, HERE } from "./code-room.mjs";
import { encode, validate } from "./room-data.mjs";

const FINE = 8192, round = (v) => Math.round(v * FINE) / FINE, tidy = (v) => +v.toFixed(6), xyz = (p) => [tidy(p.x), tidy(p.y), tidy(p.z)];
// The passage's own crystals and water are drawn in the same meshes as the room's. They go with the passage.
const PASSAGE_FACES = { ground: -5.3, "shallow-water": -4.49 };

export const buildData = (checkout) => {
  const day = codeRoom(checkout), dark = codeRoom(checkout, { night: true });
  const geometries = [], pictures = [], ids = new Map(), images = new Map();
  const picture = (surface) => {
    const canvas = surface.canvas || surface.fallback(), key = canvas;
    if (!images.has(key)) {
      const b = canvas.getContext("2d").bitmap(), solid = !surface.blend && b.channels === 4;
      images.set(key, pictures.length);
      pictures.push({ width: b.width, height: b.height, channels: solid ? 3 : b.channels, pixels: encode(Uint8Array.from(solid ? b.pixels.filter((_, k) => k % 4 !== 3) : b.pixels)) });
    }
    return { image: images.get(key), rect: surface.rect.map(tidy), ...(surface.blend ? { add: surface.bright } : null) };
  };
  const add = (g, faces = g.faces) => {
    const used = new Map(), verts = [], index = [];
    for (const f of faces) for (const k of f.i) {
      if (!used.has(k)) { used.set(k, used.size); verts.push(round(g.verts[k * 3]), round(g.verts[k * 3 + 1]), round(g.verts[k * 3 + 2])); }
      index.push(used.get(k));
    }
    geometries.push({ verts: encode(Float32Array.from(verts)), sizes: encode(Uint8Array.from(faces, (f) => f.i.length)), index: encode(Uint32Array.from(index)),
      colors: encode(Uint8Array.from(faces.flatMap((f) => typeof f.color === "string" ? [1, 3, 5].map((k) => parseInt(f.color.slice(k, k + 2), 16)) : f.color.map(Math.round)))), emissive: encode(Float64Array.from(faces, (f) => f.emissive ?? -1)),
      ...(g.smooth ? { smooth: true } : null), ...(g.castShadow === false ? { castShadow: false } : null), ...(g.glass ? { glass: g.glass } : null), ...(g.lightBeam ? { beam: g.lightBeam } : null),
      ...(faces.every((f) => f.lake) ? { water: true } : null), ...(g.imageSurface ? { picture: picture(g.imageSurface) } : null) });
    return geometries.length - 1;
  };
  const shared = (g) => { if (!ids.has(g)) ids.set(g, add(g)); return ids.get(g); };
  const nodes = [];
  day.nodes.forEach(({ node, name, place }, i) => {
    const hang = (id, title, where) => nodes.push({ name: title, place: where, position: xyz(node.position), rotation: xyz(node.rotation), scale: xyz(node.scale), geometry: id,
      day: tidy(node.glow), night: tidy(dark.nodes[i].node.glow), ...(node.visible ? null : { visible: false }) });
    const line = PASSAGE_FACES[name];
    if (line === undefined) return hang(shared(node.geometry), name, place);
    const V = node.geometry.verts, out = (f) => f.i.every((k) => V[k * 3 + 2] < line);
    hang(add(node.geometry, node.geometry.faces.filter((f) => !out(f))), name, "room");
    hang(add(node.geometry, node.geometry.faces.filter(out)), `passage-${name === "ground" ? "crystals" : "water"}`, "passage");
  });
  const at = (name) => nodes.find((n) => n.name === name).position, near = (name, x, y, z) => { const p = at(name); return [tidy(p[0] + x), y, tidy(p[2] + z)]; };
  const homes = ["iguana-window", "iguana-pool", "iguana-bed"], swimmers = ["axolotl-pink", "axolotl-gold", "axolotl-violet", "axolotl-blue"], birds = ["warbler-roots", "warbler-crossing", "warbler-miner"];
  const data = {
    draft: 0, name: "Cenote", frame: { width: 7.5, depth: 9, height: 4.25, passage: 3.75 }, geometries, pictures, nodes,
    // What a body meets: one mesh, stood on or stopped by, never walked round as if it were a chair.
    stand: { geometry: add({ ...day.stand, faces: day.stand.faces.map((f) => ({ i: f.i, color: [0, 0, 0] })) }), passRound: false },
    bed: { geometry: shared(day.bedding), mattress: "plain" },
    interactions: [{ id: "worm-bowl", kind: "feed", at: at("worm-1"), reach: 1.095, label: "FEED", hint: "Drop the axolotls a worm", eaters: swimmers, treats: ["worm-1", "worm-2"], seenBy: "self" }],
    // Ideas for the shared format, not part of the room's look. Metres, radians and seconds.
    suggested: { motions: [
      { kind: "swim", nodes: swimmers, centre: [-2, 2.1], radius: 0.62, height: [0.04, 0.17], speed: [0.015, 0.085], chase: 0.38 },
      { kind: "sway", nodes: ["fish-shoal"], turn: [0, 0.16, 0], period: 37 },
      { kind: "sway", nodes: ["caustics"], move: [0, 0.08, 0.12], period: 14 },
      { kind: "perch", nodes: birds, look: 0.8, every: 1.7 },
      { kind: "cross", nodes: ["warbler-crossing"], to: [0.75, 0.143, -2.3], takes: 1.4, every: 26, arc: 0.4 },
      { kind: "fall", nodes: ["falling-pink", "falling-red"], to: [near("iguana-pool", 0.28, 0.19, -0.22), [0.28, 0.18, 3.72]], takes: 3, every: 40, inTurn: true, back: [30, 40] },
      { kind: "forage", nodes: homes, eats: ["falling-pink", "falling-red"], walk: [6, 11], eat: [12, 17], home: [19, 24] },
      { kind: "drip", nodes: ["drip-1", "drip-2"], rings: ["drip-1-ring", "drip-2-ring"], to: 0.32, every: [7, 11.3], ring: 1.6 },
      // Part on approach: `far` is the pose with nobody close, `near` the pose with somebody close, one for each node.
      { kind: "part", nodes: ["branch-near", "branch-far"], far: [{ rotation: [0, 0, 0] }, { rotation: [0, 0, 0] }], near: [{ rotation: [0.62, 0, 0] }, { rotation: [-0.62, 0, 0] }], at: [2.7, 0, -1.9], reach: 1, takes: 0.6, holds: 1.5 },
      { kind: "part", nodes: ["entrance-stone"], far: [{ position: [0, 1.29, -3.62], rotation: [0, 0, 0] }], near: [{ position: at("entrance-stone"), rotation: nodes.find((n) => n.name === "entrance-stone").rotation }], at: [0, 0, -3.62], reach: 3, takes: 0.625, holds: 1.5 },
      { kind: "spin", nodes: ["miner-fan"], axis: "x", speed: 11 }
    ] }
  };
  return data;
};
// One mesh, picture and part a line, so a change shows where it is.
export const write = (data) => {
  const lines = (list) => `[\n${list.map((x) => JSON.stringify(x)).join(",\n")}\n]`;
  return `{\n${Object.entries(data).map(([k, v]) => `${JSON.stringify(k)}: ${["geometries", "pictures", "nodes"].includes(k) ? lines(v) : JSON.stringify(v)}`).join(",\n")}\n}\n`;
};
export const sizes = (text) => {
  const data = JSON.parse(text), of = (g) => Buffer.from(g.sizes, "base64"), drawn = data.nodes.map((n) => of(data.geometries[n.geometry]));
  return { bytes: Buffer.byteLength(text), gzip: gzipSync(text, { level: 9 }).length, brotli: brotliCompressSync(text).length, nodes: data.nodes.length, meshes: data.geometries.length,
    verts: data.geometries.reduce((s, g) => s + Buffer.from(g.verts, "base64").length / 12, 0), faces: data.geometries.reduce((s, g) => s + of(g).length, 0),
    facesDrawn: drawn.reduce((s, b) => s + b.length, 0), trianglesDrawn: drawn.reduce((s, b) => s + b.reduce((t, n) => t + n - 2, 0), 0), standFaces: of(data.geometries[data.stand.geometry]).length };
};
if (process.argv[1] && path.resolve(process.argv[1]) === path.join(HERE, "build.mjs")) {
  if (!process.argv[2]) { console.error("node main-room/cenote/tools/build.mjs <oogaboogaland checkout>"); process.exit(1); }
  const text = write(buildData(process.argv[2])), wrong = validate(JSON.parse(text), Buffer.byteLength(text));
  if (wrong) throw new Error(`The room is not valid: ${wrong}`);
  fs.writeFileSync(path.join(HERE, "../room-data.json"), text);
  console.log(sizes(text));
}
