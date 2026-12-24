// Runs the code version of the cenote, once by day and once by night, and hands back its parts by name.
// It loads the model helpers from an OBL checkout. Only the owner runs this, on their own machine.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { makeCanvas } from "./canvas.mjs";

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SOURCE = path.join(HERE, "../src/cenote.js");
const ENGINE = ["math.js", "scene.js", "models.js", "sign-glyphs.js", "hub-models.js", "headquarters-models.js"];
// Every part in the order the code hangs it: name, then where it belongs.
const PARTS = `bed-wall room; pool-wall room; window-wall room; entrance-wall room; passage passage; passage-floor passage; ceiling room; ground room; floor room;
  pool-water room; shallow-water room; pool-glow room; crystal-glow room; deep-glow room; sunbeam room; sunbeam-thin room; caustics room;
  axolotl-pink room; axolotl-gold room; axolotl-violet room; axolotl-blue room; fish-shoal room; iguana-window room; iguana-pool room; iguana-bed room;
  warbler-roots room; warbler-crossing room; warbler-miner room; falling-pink room; falling-red room; drip-1 room; drip-1-ring room; drip-2 room; drip-2-ring room;
  worm-1 room; worm-2 room; branch-near room; branch-far room; miner-fan room; miner-light room`.split(";").map((s) => s.trim().split(" "));
const finish = (steps) => { let n; do n = steps.next(); while (!n.done); return n.value; };
// The bedroom's centre is this far from its door's threshold behind the common 3.75 m passage.
export const PASSAGE = 8.25;

export const codeRoom = (checkout, { source = SOURCE, far = PASSAGE, night = false } = {}) => {
  const js = path.join(checkout, "src/js");
  if (!fs.existsSync(path.join(js, "models.js"))) throw new Error("Give the path of an oogaboogaland checkout");
  const canvases = [], cell = (c) => c.width >= 150 && c.width !== 192 ? 8 : c.width === 192 ? 3 : 2;
  const page = { console, performance, Math, Float32Array, Float64Array, Uint8Array, Uint16Array, Uint32Array, Int32Array, location: { search: "" }, BL: {},
    document: { createElement: () => { const c = makeCanvas(cell); canvases.push(c); return c; }, addEventListener() {}, querySelector: () => null },
    matchMedia: () => ({ matches: true, addEventListener() {} }) };
  page.window = page.globalThis = page;
  vm.createContext(page);
  for (const f of [...ENGINE.map((f) => path.join(js, f)), source]) vm.runInContext(fs.readFileSync(f, "utf8"), page, { filename: f });
  const BL = page.BL;
  BL.scenes = { hub: { renderOpts: { day: night ? 0 : 1 } } };
  BL.buildTasks = { pause: function* () {} };
  const room = { x: 0, z: 0, floor: 0, angle: Math.PI, height: 4.25, entrance: { x: 0, z: -far } };
  const made = finish(BL.headquartersCenote.build(room, {}, {})), nodes = made.group.children.slice();
  // The OBL branch version also rolls a rai stone behind the door. That is left out of the data.
  if (nodes.length === PARTS.length + 1) nodes.splice(6, 1);
  if (far === PASSAGE && nodes.length !== PARTS.length) throw new Error(`The code made ${nodes.length} parts, not ${PARTS.length}`);
  // With motion reduced this sets the light for the time of day and leaves everything in its place.
  if (night) made.animate(1, { x: 0, y: 1.6, z: 0 }, {});
  const names = nodes.length === PARTS.length ? PARTS : PARTS.filter(([, place]) => place === "room");
  return { nodes: nodes.map((node, i) => ({ node, name: names[i][0], place: names[i][1] })), stand: made.solids.geometry, bedding: finish(BL.headquartersCenote.bedding(room, {})), BL };
};
