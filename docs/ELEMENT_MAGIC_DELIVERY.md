# Element Magic: delivery report (25 Dec 2026)

Branch `transformation` (safety tag before this work: `checkpoint-pre-transformation`).
All numbers below were **measured** on the owner's laptop (Intel Iris Xe, 7.7 GB RAM,
Chrome/Chromium on Direct3D 11) with a production build (`vite build` + `vite preview`),
headless Chromium, a 1500×980 window and a synthetic camera (no person in view).
Your real camera, a visible browser window and other open programs change the numbers.

## The five elements

The spellbook already had five separate elements (left hand: 1 Fire · 2 Ice · 3 Water ·
4 Nature · 5 Lightning; open the right palm to cast, then do the element's awakening
movement). Water and Ice stay two distinct guardians.

| Element | Guardian | World |
|---|---|---|
| Fire | **PYRATHOS**, obsidian-and-crimson Eastern dragon, molten-gold slit eyes, antler horns, whiskers, flame mane, fire breath | volcano, lava river, ember circle |
| Ice | **NIVARA**, white celestial fox, seven tails, living blue eyes | crystal kingdom, aurora, snowfall |
| Water | **NERATHYS**, pearl-silver sea dragon, aqua fins, ice-blue eyes (no fire colours) | sunken temple: light rays, moving caustics, kelp, glowing sea lilies, bubbles, plankton |
| Lightning | **KAELUM**, storm griffin (the finished design) | storm, rain, branching lightning, ruins |
| Nature | **SYLVARA**, brown-gold summer deer, emerald living eyes, antlers of living wood with leaves, vines and blossoms | the ancient forest (scanned trees, ferns, sunbeams, pollen, butterflies) |

Alternates kept behind URL flags: `?aurelia` (white deer with fairy wings),
`?phoenix` / `?vorkhal` (earlier fire legends). The unfinished storm-wolf experiment was
not merged (it stays on branch `xf/wolf`).

## What changed

**Guardians stay.** A guardian now holds its idle pose (breathing, blinking, following
your hand) until you choose another element or reset; it no longer leaves after 40 s.
Showing another element's finger count while a guardian is on stage sends it home and
picks the new element (no 25 s wait). The awakening waits up to 90 s for its 3D world
instead of 30 s; before, a slow first load fell back to the painted 2D creature for the
whole awakening, which looked like the guardian had vanished.

**Loading** (first cast of an element):
- Creature bodies are meshed in two Web Workers (they were built on the main thread),
  with narrow-band sampling: a unit test proves the mesh is identical for the deer,
  dragon and fox anatomies. Built bodies are kept in memory and in the browser's
  IndexedDB, so a return visit does not build them again.
- Shaders are compiled for the HDR target the 3D world is really drawn into, hidden
  guardians included, so the first visible frame does not compile everything again.
- three.js's per-shader error check is off in the production build: each check forced
  the GPU process to finish a compile synchronously (about 25 s of main-thread
  blocking while the nature world loaded).
- Fur shells share one program per coat (a dragon compiles 2 fur programs, not 14).

**Frame rate:**
- Fur shells keep only the triangles that can grow fur (pixel-identical): water world
  1.42 M → 0.65 M triangles, fire 1.32 M → 0.54 M.
- Shadow maps re-render every other frame (every third on Low).
- 2× MSAA for the world on every tier (4× on the HDR target cost 3–5 ms per frame).
- Steady 30 fps pacing when a scene cannot hold ~45 fps (re-tested every 30 s and on
  every spell change); the automatic quality judges paced frames by their work, starts
  at Medium, and ignores frames while a world is loading (before, loading drove it down
  to Low at 70 % resolution: the blurry look).
- The person-centre probe read pixels back from a GPU canvas (`getImageData`, about
  115 ms per call, 29 % of the main thread in the nature world); it now uses the body
  box the pose tracker already has.

**Water:** NERATHYS had ember-red seams from the fire dragon's shader; the seam light
is now configurable (aqua for her, molten for PYRATHOS, unchanged). Glowing six-petal
sea lilies replace plain cones.

## Measured performance (production build)

Frames per second with a guardian on stage, before (commit 212545a) and after:

| World | High before → after | Medium before → after | Low after |
|---|---|---|---|
| Fire | 16.3 → 28.3 | 25.7 → **31.3** | 39.9 |
| Ice | (before: invalid sample) → 24.6 | 24.0 → **31.8** | 39.9 |
| Water | 18.9 → 22.2 | 25.5 → **30.7** | 40.9 |
| Lightning | 21.4 → 25.1 | 25.5 → **31.1** | 33.0 |
| Nature | 13.6 → 17.2 | 17.9 → 19.3 | 22.9 |

GPU time per frame (timer queries, Medium): fire 20.7 → 14.5 ms, water 21.8 → 14.4 ms,
ice 25.5 → 16.7 ms, lightning 20.3 → 14.5 ms, nature 31.3 → 21.1 ms.

Time from the cast until the 3D world is ready:

| World | Before | After, first visit | After, return visit |
|---|---|---|---|
| Nature | 72 s | 42 s | 33 s |
| Fire | 32 s | 17 s (0 s when preloaded) | 0 s when preloaded |
| Ice | 48 s | 34 s | 12 s |
| Water | 41 s | 18 s | 31 s* |
| Lightning | 39 s | 12 s | 8 s |

\* three of water's bodies were not found in storage in that run and were rebuilt.
Body meshing on a return visit: 0.4 s instead of 50 s; the rest of a return-visit load
is shader compilation in the GPU process and asset decoding.

Switching soak test (fire → water → ice → lightning → nature, three cycles, 15 casts,
production build, a guardian checked on stage 9 s after every cast):

| | Cycle 1 | Cycle 2 | Cycle 3 |
|---|---|---|---|
| Ready after the cast | 4.3–10.6 s | 0.3–5.7 s | 4.4–5.7 s |
| JS heap (after GC) | 35–76 MB | 63–79 MB | 51–73 MB |
| GPU geometries (2 worlds kept) | 31–123 | 55–124 | 55–123 |
| GPU textures | 20–75 | 35–85 | 43–90 |

Every cast ended with its guardian on stage (phase "flight"), no console errors. The
heap and geometries return to the same levels each cycle (no growth); textures creep
up slowly (75 → 85 → 90 at each nature visit): something to watch, not yet fixed.

## Camera privacy (checked in the code)

- The camera is requested only after you press **Enter my world**.
- The camera button in the top bar shows when it is on and turns it off.
- Every camera track is stopped when the camera is turned off, when you leave the show,
  and when the page is hidden or closed.
- Nothing is recorded or uploaded: there is no MediaRecorder, no analytics, and the only
  network requests are the app's own files (Pip's voice, MediaPipe models).
- Hand, face and body tracking run locally (MediaPipe in a Web Worker).

## Known limitations (honest)

- **Nature is the heaviest world**: ~19 fps on Medium and ~23 fps on Low on this laptop;
  its first load takes ~40 s (the loading ring shows "The ancient forest is waking…").
- Other worlds reach a steady ~30 fps on Medium (pacing), not 60, on this integrated GPU.
- Hand tracking shares the GPU with the 3D world; while a world is on stage it updates
  about 4–6 times a second here (2–4 before).
- KAELUM's wings and NIVARA's face are still simpler than the rest of the cast.
- The demo video was recorded with Chrome's screencast running, which costs CPU; the
  quality setting fell to Low during part of it.

## Demo video

`ENCHANTE-Element-Magic-demo.webm` (3 min, 1280×720): the real production build,
recorded in Chromium on this laptop. Each element: the awakening as it plays, a slow
orbit round the guardian, a close look at its face and eyes, then the switch to the
next element. Fire → Water → Ice → Lightning → Nature.
