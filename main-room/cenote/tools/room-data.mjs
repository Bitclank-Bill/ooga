// Reads room-data.json: `validate` checks it and `restore` turns it into meshes and nodes. It needs nothing else, runs
// nothing from the file and does one pass over it. The arrays are the baked character format's (character-baked.js).
export const LIMITS = Object.freeze({ bytes: 2 * 1024 * 1024, nodes: 96, geometries: 96, verts: 40000, faces: 30000, faceVerts: 64, reach: 10, pictures: 8, pixels: 16384, name: 40 });
export const ARRAYS = Object.freeze({ verts: Float32Array, sizes: Uint8Array, index: Uint32Array, colors: Uint8Array, emissive: Float64Array });
export const encode = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");
export const decode = (text, Type) => {
  if (typeof text !== "string" || text.length > LIMITS.bytes || !/^[A-Za-z0-9+/]*={0,2}$/.test(text) || text.length % 4) return null;
  const b = Uint8Array.from(Buffer.from(text, "base64"));
  return b.length % Type.BYTES_PER_ELEMENT ? null : new Type(b.buffer);
};
const plain = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const only = (v, keys) => plain(v) && Object.keys(v).every((k) => keys.includes(k));
const numbers = (v, n, most) => Array.isArray(v) && v.length === n && v.every((x) => Number.isFinite(x) && Math.abs(x) <= most);
const between = (v, a, b) => Number.isFinite(v) && v >= a && v <= b;
const label = (v, most = LIMITS.name) => typeof v === "string" && v.length > 0 && v.length <= most && /^[\x20-\x7e]+$/.test(v);

// The first thing wrong, or null.
export const validate = (data, bytes = 0) => {
  if (bytes > LIMITS.bytes) return "too many bytes";
  if (!only(data, ["draft", "name", "frame", "geometries", "pictures", "nodes", "stand", "bed", "interactions", "suggested"])) return "fields";
  if (data.draft !== 0 || !label(data.name)) return "draft or name";
  if (!only(data.frame, ["width", "depth", "height", "passage"]) || !Object.values(data.frame).every((v) => between(v, 0, 20))) return "frame";
  const { geometries: G, pictures: P, nodes: N } = data;
  if (!Array.isArray(G) || !G.length || G.length > LIMITS.geometries || !Array.isArray(N) || N.length > LIMITS.nodes || !Array.isArray(P) || P.length > LIMITS.pictures) return "counts";
  for (const [i, p] of P.entries()) {
    if (!only(p, ["width", "height", "channels", "pixels"]) || ![p.width, p.height].every((n) => Number.isInteger(n) && between(n, 1, 256)) || p.width * p.height > LIMITS.pixels || ![3, 4].includes(p.channels)) return `picture ${i}`;
    if (decode(p.pixels, Uint8Array)?.length !== p.width * p.height * p.channels) return `picture ${i} pixels`;
  }
  let verts = 0, faces = 0;
  for (const [i, g] of G.entries()) {
    const at = `geometry ${i}`;
    if (!only(g, [...Object.keys(ARRAYS), "smooth", "castShadow", "glass", "beam", "water", "picture"])) return `${at} fields`;
    const v = decode(g.verts, Float32Array), s = decode(g.sizes, Uint8Array), x = decode(g.index, Uint32Array), c = decode(g.colors, Uint8Array), e = decode(g.emissive, Float64Array);
    if (!v || !s || !x || !c || !e || v.length % 3 || c.length !== s.length * 3 || e.length !== s.length) return `${at} arrays`;
    if (!v.every((n) => Math.abs(n) <= LIMITS.reach) || !e.every((n) => n === -1 || between(n, 0, 4))) return `${at} range`;
    if (!s.every((n) => n >= 3 && n <= LIMITS.faceVerts) || s.reduce((a, n) => a + n, 0) !== x.length || !x.every((n) => n < v.length / 3)) return `${at} faces`;
    if (["smooth", "castShadow", "water"].some((k) => g[k] !== undefined && typeof g[k] !== "boolean")) return `${at} flags`;
    if (g.glass !== undefined && !between(g.glass, 0, 1) || g.beam !== undefined && !between(g.beam, 0, 10)) return `${at} surface`;
    if (g.picture !== undefined && (!only(g.picture, ["image", "rect", "add"]) || !P[g.picture.image] || !numbers(g.picture.rect, 4, LIMITS.reach) || g.picture.add !== undefined && !between(g.picture.add, 0, 2))) return `${at} picture`;
    verts += v.length / 3; faces += s.length;
  }
  if (verts > LIMITS.verts || faces > LIMITS.faces) return "too detailed";
  const names = new Set();
  for (const [i, n] of N.entries()) {
    if (!only(n, ["name", "place", "position", "rotation", "scale", "geometry", "day", "night", "visible"]) || !label(n.name) || names.has(n.name)) return `node ${i} fields`;
    names.add(n.name);
    if (!["room", "passage"].includes(n.place) || !G[n.geometry] || !numbers(n.position, 3, LIMITS.reach) || !numbers(n.rotation, 3, 7) || !numbers(n.scale, 3, 10)) return `node ${i} place`;
    if (!between(n.day, 0, 1) || !between(n.night, 0, 1) || n.visible !== undefined && typeof n.visible !== "boolean") return `node ${i} light`;
  }
  if (!only(data.stand, ["geometry", "passRound"]) || !G[data.stand.geometry] || typeof data.stand.passRound !== "boolean") return "stand";
  if (!only(data.bed, ["geometry", "mattress"]) || !G[data.bed.geometry] || data.bed.mattress !== "plain") return "bed";
  if (!Array.isArray(data.interactions) || data.interactions.length > 8) return "interactions";
  for (const x of data.interactions) if (!only(x, ["id", "kind", "at", "reach", "label", "hint", "eaters", "treats", "seenBy"]) || ![x.id, x.kind, x.label, x.hint].every((t) => label(t)) || x.seenBy !== "self"
    || !numbers(x.at, 3, LIMITS.reach) || !between(x.reach, 0, 2) || ![x.eaters, x.treats].every((l) => Array.isArray(l) && l.length <= 8 && l.every((k) => names.has(k)))) return "interactions";
  // `suggested` is notes for the format's design. A reader can ignore it, so it is only kept small.
  if (data.suggested !== undefined && (!plain(data.suggested) || JSON.stringify(data.suggested).length > 8192)) return "suggested";
  return null;
};
export const restore = (data) => {
  const pictures = data.pictures.map((p) => ({ ...p, pixels: decode(p.pixels, Uint8Array) }));
  const geometries = data.geometries.map((g) => {
    const verts = decode(g.verts, Float32Array), sizes = decode(g.sizes, Uint8Array), index = decode(g.index, Uint32Array), colors = decode(g.colors, Uint8Array), emissive = decode(g.emissive, Float64Array), faces = [];
    for (let f = 0, at = 0; f < sizes.length; at += sizes[f++]) faces.push({ i: [...index.subarray(at, at + sizes[f])], color: [...colors.subarray(f * 3, f * 3 + 3)], ...(emissive[f] === -1 ? null : { emissive: emissive[f] }) });
    return { ...g, verts, faces, ...(g.picture ? { picture: { ...g.picture, image: pictures[g.picture.image] } } : null) };
  });
  return { nodes: data.nodes.map((n) => ({ ...n, geometry: geometries[n.geometry] })), stand: geometries[data.stand.geometry], bed: geometries[data.bed.geometry], interactions: data.interactions };
};
