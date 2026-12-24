# Stage builder (prototype)

A 3D "build your stage" tool for the Rentals page. Visitors pick a real Evo setup or add gear
from Evo's 2026 Master Inventory, drag it around a live 3D stage, mount lights on truss towers
and decks, then send the finished list to Evo. "Send my setup to Evo" copies the gear list and opens
Stagera's Rental Request form, where the visitor pastes it into "Gear you need" (Stagera forms can't be
prefilled). If that form doesn't load in 12 seconds, or on request, our own form emails it through
`/api/inquiry` instead.

Served at `/stage-builder/`. It is self-contained so it can be linked or embedded
(`<iframe src="/stage-builder/">`) from the Rentals page without touching the generated pages.

## Files

- `index.html`: layout, styles, quote dialog, and the loading screen (`EvoLoad`). Files arriving move it to 45%;
  `boot()` in `builder.js` reports the rest. New modules need a `modulepreload` line so they are counted.
- `builder.js`: scene, gear models, presets, drag/snap, summary, quote form.
- `vendor/`: three.js 0.187.0 (MIT, minified) and the few addons used. No CDN at runtime.

## How the gear is modelled

Each catalog entry in `builder.js` (`const C = [...]`) builds its model in code at real-world size
in metres (truss is F34 290 mm box truss on a 24" plate, StageQ decks are 4x8 / 2x8 at 28/36/48",
LED walls are Evo's 8x4, 14x7 and 16.5x9.5 ft sizes). Speaker and booth sizes marked approximate
in the code should be checked against Tim's spec sheets.

To swap a piece for a detailed Blender model later: export it from Blender as a Draco-compressed
`.glb` with 1 unit = 1 metre, origin at the floor centre, front facing +Z, and load it in that
entry's `build` with `GLTFLoader` instead of the code model.

## Presets

The five starting setups follow packages in Tim's 2026 Master Inventory (Main stage, Production
package, Wedding DJ, Video wall, First dance). Edit `PRESETS` to change them.
