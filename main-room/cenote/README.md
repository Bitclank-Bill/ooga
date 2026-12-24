# The cenote, as data

A prototype for custom rooms published from a personal Ooga repo, following [issue 1834](https://github.com/OogaBoogaX/oogaboogaland/issues/1834). The room is a limestone cave with a clear pool.

**Nothing here is live.** `ooga.json` and `main-room/room.json` don't mention this folder, so the island ignores it. The field names are a starting point. Change whatever you need for the shared format.

| File | What it is |
| --- | --- |
| `room-data.json` | The room. This is the only file a reader needs. |
| `tools/room-data.mjs` | A small validator and reader. It runs nothing from the file. |
| `tools/build.mjs` | Makes the data from the design. Only the owner runs it. |
| `tools/check.mjs` | Proves the data rebuilds the room the code makes. |
| `src/cenote.js` | The design in code, with working versions of the moving parts near the end. |

```sh
node main-room/cenote/tools/build.mjs <oogaboogaland checkout>
node main-room/cenote/tools/check.mjs <oogaboogaland checkout>
```

## Using this

You may use anything in this `main-room/cenote/` folder in Ooga Booga Land. Whatever is merged there is given to the public domain under [The Ooga Booga License](https://github.com/OogaBoogaX/oogaboogaland/blob/rock/LICENSE).

This covers only this folder. It doesn't cover the Bitcoin-Bill character or anything else in this repo.

## Size

| | |
| --- | --- |
| File | 1,176,917 bytes. 279,569 with gzip. |
| Through OBL's existing character packer, then gzip | 132,806 bytes |
| Parts and meshes | 43 parts using 35 meshes. 4 of the parts belong to the passage. The file has 2 more meshes, the standing mesh and the blanket. |
| Corners and faces stored | 30,579 and 16,144 |
| Drawn | 14,605 faces, 28,112 triangles |
| Standing mesh | 1,728 faces, never drawn |

The mesh arrays are written exactly as in a baked character. That lets the existing packer work, but it isn't the smallest choice. One byte for each face's `emissive` and two for each corner number would take about 310 KB off the file.

## What the data means

The frame is the bedroom's own, in metres. `x` runs across the room, with +x toward the bed. `y` is up from the floor. `z` runs toward the window. The file names no door and no owner, so the same room can follow an account from door to door.

| Field | Meaning |
| --- | --- |
| `draft`, `name` | Version 0 of this draft, and a title for the layout list |
| `frame` | The room it was built for: 7.5 by 9 by 4.25 m, with a 3.75 m passage |
| `geometries` | Meshes. `verts`, `sizes`, `index`, `colors` and `emissive` are base64 arrays, as in `character.json`. |
| `geometries[].smooth`, `castShadow` | As in a baked character |
| `geometries[].glass`, `beam`, `water` | Uses of OBL's existing see-through, light beam and lake surfaces |
| `geometries[].picture` | Puts one of `pictures` on the mesh at `rect`. `add` means it adds light. |
| `pictures` | Small bitmaps, top row first. The largest is 75 by 90. |
| `nodes` | Each part: name, position, rotation, scale and mesh |
| `nodes[].place` | `room`, or `passage` for the parts outside the bedroom |
| `nodes[].day`, `night` | The part's brightness at noon and at midnight |
| `stand` | One mesh for everything a body stands on or bumps into. `passRound: false` means a walker stops at it and is never steered round it. |
| `bed` | The blanket and pillow, in the bed's own frame. The bed stays OBL's. |
| `interactions` | The worm bowl: where it is, how close to stand, its words, who eats. `seenBy` is always `self`. |
| `suggested` | Ideas for motion. A reader can ignore this. |

**There are no real lights.** The light on the rock is baked into the face colours. Glows and sunbeams are ordinary parts.

**OBL keeps** the floor, door, lock, window, guest list, bed, collisions and multiplayer. The floor is level. The pool sits inside a raised rim that a body can step over.

## Doors

- The room parts are the same behind passages of 3.75, 7.25 and 7.5 m. The checker compares them.
- The `passage` parts fit the 3.75 m passage only. Behind another length, leave them out and keep the ordinary passage.
- Behind the shortest doors, 4.75 m from the room's centre to the entrance, the code draws the front wall further in. The data has no version for that, so those doors need a decision. The stone would sit partly in that wall, so leave it out there.

## What stays still

Walls, ceiling, columns, basin, stones, roots, vines, crystals, carvings, the finds on the ledges, the miner and the blanket. **The turtle is also still.** It's part of the `ground` mesh.

## What moves

The data holds each part at rest, so the room is complete without any of this. The last column is a **suggestion** for a generic piece that other rooms could use. The numbers are in `suggested.motions`.

| Part | What it does now | What it would need | Suggested piece |
| --- | --- | --- | --- |
| Axolotls (4) | Wander slowly in the deep end and never leave it | A centre, a radius, heights and speeds | `swim` |
| Fish (one shoal) | Turn gently as a group | An angle and a period | `sway` |
| Light on the wall over the pool | Drifts a few centimetres | A distance and a period | `sway` |
| Light on the water | Ripples | Nothing new. It's OBL's lake surface. | none |
| Warblers (3) | Look about and hop. One flies to the stepping stones and back. | A perch, plus a second perch and an interval for the flyer | `perch`, `cross` |
| Hibiscus (2) | One falls every 40 seconds, in turn, by the shared clock | Where it lands, how long it takes, when it grows back | `fall` |
| Iguanas (3) | The nearest walks to the fallen flower, eats it and goes home | A link to the falling part, and walking times | `forage` |
| Drips (2) | Fall into the pool and leave a ring | A height, an interval and a ring part | `drip` |
| Worm feeding | Press FEED at the bowl. A worm arcs into the pool and the nearest axolotl eats it. | The interaction, a thrown part and the parts that eat | `feed` |
| Branches over the miner | Part when someone comes near, then close | Two poses for each half, a spot and a reach | `part` on approach |
| The stone inside the way in | Rolls aside when someone comes near from either side, then rolls back | The same: two poses, a spot and a reach | `part` on approach |
| The miner's fan | Spins | An axis and a speed | `spin` |
| Day and night | Rock dims at night while the water, crystals' glow and axolotls keep some light | Two brightness values, already on each part | `day`, `night` |

If the first version should be small, `sway`, `swim`, `part` and `feed` would keep most of the life in the room.

With reduced motion on, the animals hold still, the drips are hidden, the stone stays open and the worm lands without the throw.

### Part on approach

One piece covers the branches and the stone. Each part has two poses: `far` when nobody is close and `near` when somebody is. `at` and `reach` say what counts as close, `takes` is the time between the poses, and `holds` is the wait before it goes back. Each player's own screen can work this out from who is near, so it needs no saved state and no messages.

**The stone is an idea for later, not part of the first version.** You asked to defer the stone door face, and this isn't one: it's a loose piece of scenery in the room, with nothing on the shared door or in the passage.

- **It never blocks anyone.** It isn't solid when closed. If the roll is late or missing, players walk straight through.
- **It isn't a lock.** The shared door and guest list still decide who gets in.
- **The data shows it open.** Until the format can move parts, it's still scenery beside the way in, and it's solid only there. The whole 2.2 m opening stays clear.
- **It's easy to leave out.** Skip the `entrance-stone` part. Its shape is also in the `stand` mesh, so build without it to take that away too.

## Questions for the format

1. Are small bitmaps acceptable? The floor needs one to look the way it does. The glows and the ring could be generated by OBL from a colour and a size.
2. Should `stand` be a mesh like this, or simple shapes that OBL turns into collisions?
3. Should a room carry its own passage parts?
4. What should happen behind the shortest doors?
5. Which budgets should a room have? The limits in `tools/room-data.mjs` are guesses: 2 MiB, 40,000 corners and 30,000 faces.
6. How should a repo offer the room? One idea is a named layout in `main-room/room.json` that points at this file and joins the layout list beside Home and The Den. An existing layout would never be replaced. An account has three layout slots, so Home, The Den and the cenote would fill them all.

**Don't point `ooga.json` or `main-room/room.json` at this room yet.** Today's reader refuses fields it doesn't know. The published Ooga would stay up, but new versions of it would be held back until the file was fixed.
