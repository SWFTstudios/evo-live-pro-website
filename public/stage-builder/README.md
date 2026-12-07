# Stage builder

A 3D "build your stage" page. Visitors pick a real Evo setup or add gear from Evo's 2026 Master
Inventory, drag it around a live 3D stage, mount lights on truss towers and decks, then send the
finished setup to Evo as an order through the same `/api/inquiry` -> Stagera route the booking form
uses. Served at `/stage-builder/` as a standalone page (indexed, in the sitemap).

## How visitors use it

- **Walkthrough.** First visit starts a six-step tour that spotlights each part (looks, gear,
  moving around, the buttons, making room, ordering). "How it works" (or `?`) reopens the help,
  which lists mouse/trackpad or touch controls for the visitor's device and can replay the tour.
- **Tooltips.** Every tool button explains itself: hover on desktop, long-press on phones and
  tablets (the long-press doesn't also press the button).
- **Clear layout.** The toolbar on the stage hides the side panels (`P`), hides the on-stage
  buttons and labels (`H`) and expands to full screen (`F`; falls back to filling the window where
  the Fullscreen API is missing, e.g. iPhone). Panel and button choices are remembered.
- **Order.** "Review and order this setup" opens a three-part form: the gear list with counts and
  footprint, the event details, and delivery (Evo runs it / delivery only / pickup at Lyndhurst).
  The order is sent with event name "Stage builder order EVO-XXXXXX" and the notes hold the service,
  the gear list, footprint, the room/lights/colour shown and the customer's notes. Visitors can
  also save a picture of the stage or copy the list.
- The design autosaves in the browser (localStorage), so a refresh keeps the build.

## Files

- `index.html`: layout, styles, toolbar, walkthrough, help and order dialogs.
- `builder.js`: scene, gear models, presets, drag/snap, summary, tooltips/tour/layout toggles, order form.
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
