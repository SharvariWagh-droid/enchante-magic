# ENCHANTÉ: project progress

This is the live progress log. It is updated before each major task starts and after each feature lands.
When you say **RESUME PROJECT**, I read this file first, then check the code and `git status`, and continue from the **STOPPED AT** line.

_Last updated: 2026-12-16_

---

## STOPPED AT

**Phase 6 (Dec 18): P6-1…P6-6 done (neural Pip voice, more lines + bubble by Pip, small-me bottom-left, Portal → Snow Globe, better Mirror, Time Freeze, 4 new spells, cute hat animals). NEXT: the user's camera test of the new gestures + feedback on Pip's voice.**

---

## Branches and commits

| Branch | State |
|---|---|
| `main` | Original export (29313d3) |
| `phase1-ritual` | Phase 1 refinement, commit `8a6caf7`. Pushed. PR https://github.com/SharvariWagh-droid/enchante-magic/pull/1 is open, not merged. |
| `phase2-universe` | Phase 2 work, branched from `phase1-ritual`. Commits `2d6ff04` (#14–#18), `78f5ac8`, `74da8a5` (#19) pushed; #20–#22 in the final commit. |

---

## How to run and test

On Windows PowerShell or Linux, from the project folder:

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5173.

Checks:

```bash
npx tsc -b
```

```bash
npx eslint src
```

```bash
npx vitest run
```

```bash
npm run build
```

URL flags:
- `?debug` shows gesture debug.
- `?cpu` forces CPU inference.
- `?mainthread` turns off the vision worker.

The in-app performance meter toggles with the `P` key or in Settings → Performance meter.

---

## Phase 3: The Awakening of Magic (plan)

The user's brief (Dec 16) calls this "Phase 2 development", but it continues our Phase 2. To keep the log clear it is called **Phase 3** here. Branch: `phase3-awakening`.

### Ground rules from the brief
- Do not rebuild: keep every working spell, tracking, navigation and animation.
- Each experience stays in ONE view (awakenings inside Elements; lanterns + cloud inside Heart; umbrella + butterflies together).
- Pip must match the reference image `docs/reference/pip-reference.webp` and stay consistent everywhere.
- Gestures simple and forgiving; confidence/hold, cooldowns, no double triggers; recovery hints.
- Performance first; lazy-load heavy scenes; reduced-motion support; quality settings.
- Never pretend: test each feature; name any missing asset and its fallback.
- Commit at tested milestones.

### Pip reference (for future sessions, in case the image is unavailable)
Strawberry-blonde/copper wavy bob with fringe; flower crown (pink and white blossoms, green leaves); pointed elf ears; big violet-blue eyes with long lashes; freckles; rosy cheeks; wide open happy smile. Off-shoulder pale-pink collar; magenta/rose bodice with gold filigree and a heart-shaped gold motif; leaf-green waist with gold edges; layered ruffled pink tutu skirt with magenta petal-shaped panels edged in gold; sheer pale-pink flared sleeves; iridescent dragonfly wings (pink/gold/green/blue sheen, white veins); gold lace-up ballet slippers; gold twisted wand with a crystal star-flower tip. Pink glitter trails, bubbles, golden sparkles.

### Technical approach and honest limits
- Everything stays procedural Canvas 2D (no image assets can be downloaded here, and it keeps the app light). Creatures and scenes are painted in layers with gradients, sprites and animated skeletons: a rich storybook/film-painting look, not photoreal 3D.
- "Behind the user" effects (meteors, lanterns, the castle, the butterfly garden) use the existing person segmentation mask: background layer → live person → foreground layer.
- Pip's voice: browser `speechSynthesis` (high pitch, slightly fast). Voices differ by browser/OS; captions always show; a voice toggle; it respects mute; one utterance at a time.
- Universe: 20 scene recipes, each rendered lazily to an offscreen canvas only when about to be shown, at most 2 alive, cross-faded.

### Stages (in order) — each is built, tested, logged and committed before the next
- [x] **P3-1 Pip v2**, done and tested in the browser:
  - `src/show/fairy/pipArt.ts` (new): Pip repainted from the reference: copper wavy bob with fringe, flower crown (pink/white blossoms, leaves), pointed ears, violet-blue eyes with lashes and highlights, copper brows, freckles, rosy cheeks, open grin (teeth + tongue); pale-pink off-shoulder collar, magenta bodice with gold heart and filigree, leafy green waist, 3-tier ruffled pink tutu with gold-edged magenta petal panels, sheer sleeves, iridescent veined wings, gold lace-up slippers, twisted gold wand with a crystal star-flower. 8 moods. One shared `drawPip()`.
  - She is a little bigger (unit × 0.12, 54–118 px) so the face reads; her trail is pink glitter, gold sparkles and soap bubbles.
  - `dev/pip.ts` + `pip.html`: developer preview (big, all moods, in-app sizes).
  - `src/audio/PipVoice.ts` (new): browser speech synthesis, best English female voice pitched up; one utterance at a time (cancel before speak), no repeats within 6 s, silent when muted / paused / voice off, emoji and *stage directions* not read. While she speaks the snap microphone is suppressed (so her voice can't trigger Vanish). Captions + aria-live always show.
  - Voice toggle: `Voice on/off` button in the Pip bar and the `V` key; persisted.
  - Guide Mode: badge renamed "Pip · Guide Mode" with a breathing teal glow; a teal halo around Pip on stage; a **"Pip shows you" demo card** (the animated gesture + current instruction) for 7 s on entering Guide Mode, on Ask Pip, and on each spell change in Guide Mode; she flies beside it.
  - New lines from the brief: "Your other hand! YOUR OTHER HAND!", "Are you even listening to me?", "HAHA! You almost got it!", "Umm… that's not how magic works, silly!", "Okay, okay. Let me help you."
  - Tests: `tests/pipVoice.test.ts` (2). 78/78 pass; tsc, lint, build pass. Browser: speech calls recorded (hello, mode lines spoken; none when voice off or muted), demo card shown/hidden on time, fairy regression OK, no console errors.
  - Needs a real check on your PC: how the voice sounds with your system voices (Windows: Microsoft Aria/Zira/Jenny).

- [x] **P3-2 Performance + shared foundations**, done and measured:
  - `src/effects/PersonLayer.ts` (new): the performer cut out of the camera with the segmentation mask (box-averaged to ≤192 cells wide, soft edge, rebuilt only on a new mask).
  - Trick hooks: `wantsSegmentation(active)` (the mask model runs only while some spell asks) and `renderBehind(g, ctx, active)`: the engine draws camera → behind-scenes → the person cut-out → normal effects. Without a mask the person layer is skipped (spells keep such scenes translucent). Will be exercised first by P3-3/P3-4.
  - Reduced motion: `reducedMotion` pref (defaults to the OS setting), Settings → Motion; `ctx.reducedMotion` damps the lightning flash, the Living Flower burst flash and the Hat fail shake. New effects must honour it.
  - Fewer React renders: the status object is reused when nothing visible changed (`sameStatus`). Measured: 0 status changes in 5 s with a still hand (was ~33).
  - Per-frame allocations: the context no longer creates two closures per frame.
  - Audit notes (the brief's 12 points): camera rendering is one drawImage; React state is throttled (150 ms) and sliced; particles are pooled (cap 2500); sprites cached; models in a Web Worker (vision never blocks drawing); face/segmentation/pose models only run on demand; camera stream, mic, worker, voice and listeners are released in `destroy()`; quality Auto/Low/Medium/High with a pixel budget. New heavy scenes must lazy-build their art.
  - Measured after (headless, CPU only, fps / render ms): ritual 50 / 11.4, vanish 58.5 / 4.1, butterflies 60 / 4.4, portal 59.5 / 5.1, heart 60 / 4.7, elements 32.9 / 7.7, finale 60 / 3.8, living 57.6 / 7.4, hat 60 / 4.2, ghost 60 / 4.7. Heap 21 MB. No errors; phone/tablet/desktop no overflow.
  - Still unknown: the user's own lag (waiting for their `P` meter numbers).

- [x] **P3-3 Elemental Awakening**: DONE (fire, ice, water, nature, lightning).
  - LIGHTNING: raise BOTH open palms into the top half of the picture and hold ~1.4 s (one hand alone does nothing: tested). Storm sky, two layers of rolling clouds lit from inside by each strike, forked lightning in the background (with a soft `thunder` crack + rumble), slanting rain, a brief white flash per strike (much weaker with Reduced motion). An electric portal opens above the user; THE THUNDERBIRD (the phoenix painter with a new storm palette: indigo plumage, electric-blue tips, gold beak and eye) bursts out, dives past the user and climbs back into the clouds, electricity crackling over its wings.
  - `aurelion.ts` now takes a `BirdPalette` (PHOENIX, THUNDERBIRD); the fire legend was re-run after the change.
  - Tested: scripted both-palms hold → surge → emerge → flight → after, Pip lines in order, 54 fps CPU headless (render 4–5 ms), 0 errors; real-camera feed: mask only during the scene, ~31 fps during flight in CPU headless (mask model 19 ms + bird), 60 after.
  - NATURE: lift the casting palm from low to high (a climb of ~1/3 of the picture). A twilight forest: trunks rise behind the user at two depths, a canopy, gold-green light through the leaves, fireflies and drifting leaves, vines climbing both edges and flowers blooming along the ground (edges only). A light opens between the trees; SYLVARYN, a stag with luminous spots, moss on the shoulders and great glowing antlers, walks out (walk cycle), stops, bows (antlers burst into blossom, petals fly, `bloom` sfx) and walks away. New sfx `guardian` (soft horn + wind chimes).
  - Tested: scripted lift → surge → emerge → walk → bow → leave, Pip lines in order, 54–57 fps CPU headless, 0 errors; real-camera feed: mask only during the scene, person in front of the forest.
  - WATER: wave the casting hand side to side (4 sweeps = 2 full waves). The room sinks under a moonlit sea: swaying light shafts, a shimmering surface, rising bubbles, a whirlpool opening behind the user, waves rolling along the bottom edge (low, translucent: never over the face). THALASSA, a slim celestial sea serpent (dorsal fin ribbon, pectoral and tail fins, drifting whiskers, star-speckled back, gentle gold eye), spirals out of the whirlpool and swims one full circle around the user, then away. New sfx `serpent` (whale-like glides over surf).
  - The normal Water streams, Fire heat haze and Lightning charge orb switch off while a legend is awake.
  - Tested: scripted waves → tease (progress 0.5, 0.75, 1) → surge → emerge → flight → after, Pip lines in order, 54–59 fps CPU headless, 0 errors; real-camera feed: mask only during the scene (15–19 ms), person in front of the sea.
  - ICE: push the casting palm slowly toward the camera (palm grows ≥ ~30%). Frozen night, ice spires rise, a crystal formation glows, cracks and shatters; GLACIARCH (a serpentine ice dragon with ice-membrane wings, crystal spikes, glowing eye) bursts out and makes one wide swoop out of the frame. Frost grows on the screen edges. Shared `serpent.ts` (spine from trail + scaled body) for the ice dragon and the water serpent. The normal Ice spell's frost layer and hand crystals switch off while the legend is awake.
  - Tested: scripted push → tease → surge → emerge → flight → after, Pip lines in order, 43–48 fps (CPU headless), 0 errors; real-camera feed: mask on only during the scene (15–22 ms), person drawn in front of the ice world.
  - Architecture (done): `src/show/awakening/`:
    - `motion.ts`: palm-trajectory gestures (circleTurns, waveCount, riseAmount, pushRatio, swipe), unit-relative; 5 unit tests in `tests/awakeningMotion.test.ts`.
    - `types.ts`: `AwakenScene` interface (title, movement progress, surge/emerge/flight timings, needsCut, update/renderBehind/renderFront).
    - `Awakening.ts`: the director inside ElementsTrick: idle → (cast 4 s) tease (Pip dares, hint after 2.6 s, progress bar) → surge → [cut] → split → emerge → flight → after → idle (25 s cooldown). Forgiving: dropping the hand for 6 s cancels quietly; a missing cut is done automatically after 12 s. While engaged, the element is locked and normal casting effects step back (aura stays). Segmentation only while a world is painted behind the user. Film-style title card.
    - Pip `awaken` cue with beats tease/hint/surge/cut/split/emerge/after/auto and per-element lines from the brief (story beats also in Guide Mode, never the tease). Priority 9.
    - Sounds: `vortex`, `slash`, `awaken` (+ the existing `phoenix` cry).
    - Commands: `awaken {element}` (forces the surge, needs Elements selected), `awaken-cut`. `inspect().awaken` = {phase, progress}.
    - Dev preview: `legends.html` (`dev/legends.ts`, `?l=aurelion`).
  - [x] FIRE: circle the casting palm (1.25 turns) → dark burning sky + flame wall + a spiral fire vortex behind the user → swipe to cut → the vortex splits on a blade of light → **AURELION** (`aurelion.ts`: side-on phoenix, 3 feather rows from one cached feather sprite, wing mass, flame crest, almond gold eye, hooked beak; flame-ribbon tail along her path) unfolds from the light, flies a big arc across the stage and away, trailing fire and gold.
    - Tested: full flow through the real gesture pipeline with scripted hands (tease → hint → circle → surge → cut prompt → swipe → split → emerge → flight → after; all Pip lines in order; no errors). Real-camera path via commands on a person feed: the person stays in front of the fire world (segmentation on only during the awakening, 16–24 ms in the worker); fps 30–34 headless CPU during the scene (55 after).
    - Needs a real check: the circle and the swipe with your real hand.
  - [ ] ICE: push palm toward the camera → frost world + ice spires → Frost Dragon from a crystal formation.
  - [ ] WATER: wave side to side → underwater light, vortex, waves → celestial sea serpent.
  - [ ] NATURE: raise the palm low → high → blooming ground, vines, swirling leaves → forest-guardian stag with glowing antlers.
  - [ ] LIGHTNING: raise both open palms and hold → storm clouds, rain, electric portal → thunderbird.

- [x] **P3-4 Pocket-Sized Universe** (key U): palms close together, facing each other → a tiny real galaxy (Hubble photo of M63, `hand-galaxy.webp`) turns slowly between the hands → Pip chants → flash → the universe opens from the galaxy in a growing circle, BEHIND the user (person cut-out in front).
  - At the user's request ("in universe i want real images dataset!", "not animated") the places are **20 real photographs** from the NASA Image and Video Library (Webb, Hubble, Cassini, Juno, ISS, Artemis II, Spitzer), not painted scenes. Files in `public/universe/*.webp` (5.2 MB total, ≤1920 px); list and credits in `src/show/universe/photos.ts` and `docs/UNIVERSE_CREDITS.md`. The earlier painted version (painters.ts/scenes.ts) was deleted.
  - Still images: no zoom or drift; only a small parallax shift that follows the user's head or hand, a 2.2 s cross-fade between places, and an occasional thin shooting star over five dark-sky photos (Saturn, Earth, Helix, Sombrero, Deep Field).
  - Lazy loading: a photo is fetched and decoded (`img.decode()`) just before it is shown; at most 3 are held (fading out, shown, next); all freed on close.
  - Controls: swipe a hand sideways = next or previous; auto-advance every 9 s; two fists for 0.8 s = come home. Pip has a line for each photo.
  - Credit shown small at bottom-left; the ribbon names the place (n/20).
  - Commands: `universe-open`, `universe-next`, `universe-close`; inspect `universe {phase, scene, name, built, ready}`.
  - Gesture: `palmsFacing()` in `src/gestures/palmOrientation.ts` (+4 unit tests).
  - Network: the photos were fetched once through a personal cloud environment "enchante-magic" (hosts images-api.nasa.gov, images-assets.nasa.gov). The app itself needs no network for them; they ship in `public/`.
  - **Tested (sim, empty room):** no hands / palms-to-camera refused with hint; sideways palms → forming 1 s, chant 2.5 s, open 4.8 s; swipe → next; all 20 photos loaded and drawn with built ≤ 3, ready = 3; close → built 0, Pip "home" line; 0 errors; 48–57 fps, render 4–6 ms. **Real-feed private check:** segmentation on only while open, person drawn in front of the photo, 0 errors, 50–57 fps.
  - **Needs your camera to verify:** the palms-facing detection on real hands, the swipe, and the two-fist exit.
- [x] **P3-5 Dragon Egg** (key E). User asked for realistic graphics ("make graphics real") and chose *realistic rendered* (no photos of dragons exist), then: "make egg look dirty… dark colour", "dragon look beautiful with each dragon having special magic effect", "5 dragon species".
  - Art (`src/show/dragon/`): painted once per species into offscreen sprites, then animated. `texture.ts` (overlapping shaded scales on curved surfaces, volume lighting with multiply/sheen/rim, grain, AO). `eggArt.ts` (dark, dirty egg: darkened scales, earthy stains, soil at the bottom, caked mud, speckles, scuffs; engraved swirl patterns + a separate glow layer pulsing with a heartbeat; 3 stages of jagged glowing cracks ending on the hatching line; cap/cup halves with a pale shell edge). `babyDragon.ts` (body with belly plates, head with horns, crest, cheek frills, brows, snout with nostrils, backlit veined wings, iris with fibres, pearly sheen; live eyes with slit pupils, reflections and eyelids, mouth, arms gripping the rim, tail with a spade).
  - 5 species with their own magic (`variants.ts`, `magic.ts`): Amethyst (rune circle at the hands + rose-gold motes), Ember (embers, flame fans), Frost (snowflakes, frost breath), Verdant (petals and leaves), Celestial (twinkling stars, stardust). Ambient particles, a signature burst (when it shows off, when booped, at hatching) and a halo.
  - Flow: `handsCupped()` (both hands open, together, same height; palms not down; +4 unit tests) for 0.5 s → egg appears (Pip "Don't drop it! THAT'S A DRAGON EGG!") → rests on the palms with spring physics, rocks with your movement; warms over 7.5 s held, heartbeat speeds up; cracks at 32/60/86% (crack sfx, shake, Pip lines); let go → it floats (Pip). Hatch: shake, pop (cap flies off, shards, flash, sfx), dragon rises with eyes closed, opens them, spreads its wings, squeaks, casts its magic, Pip says its species line. Alive: breathes, blinks, saccades, looks at a pointing finger, tilts/turns its head, yawns, sneezes, hops, flaps (also when you move fast), shows its magic; boop = finger near its nose. Two fists 0.8 s → flies away; the next egg is the next species.
  - New sfx: crack, hatch, baby, sneeze. Commands: `dragon-egg`, `dragon-hatch`, `dragon-magic`, `dragon-next`; inspect `dragon {phase, warmth, stage, variant, action}`.
  - **Tested (sim):** no hands / palms down refused with hints; palms-up hands → egg at 0.5 s, cracks 1–3, hatch, alive; moving hands rock it; letting go floats it; all 5 species hatch and cast their magic; 0 errors; 60 fps, render 3.5–5.8 ms. Real-feed private check: 53–55 fps, 0 errors.
  - **Needs your camera:** holding real hands as an egg cup, the finger boop, two fists to say goodbye.
- [x] **P3-6 Enchanted Rose** (key O). User asked mid-build: "make good graphics of rose too more realistic".
  - Rose (`src/show/rose/roseArt.ts` + the hero mode of `FlowerRenderer`, `pose.detail`): the ritual's 3D cupped, lit, depth-sorted rose, recoloured deep velvet crimson and seen at three-quarter view, each petal with soft shadows cast on the petals behind, cupped shading across its width, ambient occlusion at its base, fine fanning veins, velvet grain and a lit rolled lip. Real stem: tapered, cylinder-shaded, curved thorns; true rose leaves (three serrated leaflets, veins, waxy sheen, red-blushed edges). Falling petals: a painted velvet petal that flutters (turns edge-on) as it falls and lies flat on the plinth.
  - Dome (`dome.ts`, painted once per size): glass cylinder + hemisphere cap in back/front layers (fresnel edges, specular streaks, a reflected window, gold finial), carved wood plinth with gold bands, 12 gems as the petal countdown.
  - Castle (`castle.ts`, painted once per size, drawn *behind* the user via segmentation): stone masonry, three gothic moonlit windows with stained-glass roses, pillars, red velvet drapes, marble floor and red carpet, candelabras; live moonbeams, flickering candles; grows in with each fallen petal (full at 4).
  - Flow: open palm toward the camera held 0.8 s → dome appears above it (letterbox bars, halo). Touch the glass with palm or fingertip → it blooms while you touch (3.5 s). Then a petal falls every ~1.7 s (outer ring first, never neighbours: `dropOrder`, +2 unit tests), a gem goes dark for each, the castle rises. Last petal → the spell breaks (flash, petals rise back, candles blaze gold, finale sfx). Two fists 0.8 s → it fades. Pip has lines for every beat. New sfx: petal, castle. Commands: `rose-show`, `rose-bloom`, `rose-fall`, `rose-fade`; inspect `rose {phase, fallen, bloom, castle}`.
  - Also: Pip's speech bubble now stays below the top buttons and moves off the spell's object (not only the face); a trick can mark its status `handsFree` so the ribbon keeps its countdown with no hands in view.
  - **Tested (sim):** no hands → hint; palm → dome → waiting; hand reaching up touches the glass → bloom (holds when the hand leaves) → 12 petals fall, castle 0→1 → breaking → restored; `rose-fade` → home; 0 errors; render 4–5 ms. Real-feed private check: the person is cut out in front of the castle, rose in front; 0 errors. vitest 93/93, tsc + eslint clean.
  - **Needs your camera:** raising a real palm, touching the glass with your real hand, two fists to fade.
- [x] **P3-7 Umbrella + Butterflies** (key 3, the Butterflies view, renamed "Umbrella & Butterflies"). User, while it was built: "i want everything graphical and real… they should think wow graphics are so good".
  - Umbrella (`src/show/umbrella/umbrella.ts`): a real 3D umbrella drawn each frame: 8 fabric gores on curved ribs hinged at the crown (closed: hanging folded along the shaft; opening: swinging out into a taut dome with scalloped hems), lit per gore, woven-fabric texture, printed motifs that foreshorten with the fabric, darker underside with metal ribs on the back gores, gold hem piping, rib-tip caps, ferrule, shaft with runner, varnished wooden crook handle. 5 patterns: Midnight Stars, Rose Garden, Stained Glass (glowing panels + lead lines), Aurora (iridescent drifting silk), Golden Lace. Returns its silhouette for the rain.
  - Rain: depth-layered streaks (far thin/faint, near long/bright, fading tails, glowing heads) in the pattern's colour; drops striking the canopy splash and bounce off outward; runoff drips from the rib tips; nothing falls under the umbrella (the person stays dry); splashes on the ground; an overcast dim while it rains; rain sound repeats.
  - Butterflies (`src/show/butterfly/butterflyArt.ts`): 6 real species painted from their real patterns (Monarch, Blue Morpho, Tiger Swallowtail, Painted Lady, Zebra Longwing, Glasswing with clear wings): veins, discal cell, margins with white spots, scale striations, sheen, grain, furry thorax, segmented abdomen, clubbed antennae.
  - Garden: two real NASA photos of Kennedy Space Center wildflower meadows (`public/garden/`, credits in `docs/GARDEN_CREDITS.md`), crossfading with a slow push-in and warm sunlight, revealed by a circle of light opening from the person, drawn *behind* the person (segmentation); 60–210 butterflies drifting across at depth (far ones behind the person, near ones in front).
  - Flow: one open hand raised 0.6 s → folded umbrella in it (Pip). Twist the wrist (knuckle line turning in depth + lean, accumulated, noise deadband and decay; the canopy turns with the wrist) → it snaps open (sfx), rain begins (Pip). Twist again → next pattern (cooldown 1.4 s). Fist 0.5 s or hand gone 1.6 s → it folds away. Both palms open 0.7 s → rain stops, the umbrella bursts into 14 butterflies which land on fingertips, backs of hands and shoulders (slow wing open/close, contact shadow; they take off if the hand moves fast and land again later). Both hands at head height or in the upper third 0.6 s → garden. Two fists 0.8 s → golden sparkles, back to the start. Spread fingers (once butterflies are here) releases more; one fist in the swarm dissolves them (the original spell). Pip teases a fist instead of an open hand, a umbrella that isn't twisted, and hints the garden gesture.
  - New sfx: umbrella, rain. Commands: `umbrella-show`, `umbrella-open`, `umbrella-pattern`, `butterfly-transform`, `butterfly-garden`, `butterfly-bye`; inspect `butterflies {stage, umbrella, open, pattern, rain, count, landed, garden}`.
  - **Tested (sim):** no hands → hint; one hand → closed umbrella; holding still does not open it; yaw twist → opens, rain 0→1; twist again → new pattern; all 5 patterns; both palms → 14 butterflies, 6 land on the hands; hands up → garden; `butterfly-bye` → home; 0 errors; render 4–5.5 ms. Real-feed private check: 10 butterflies landed (hands + shoulders found from the real head), garden opens, the person is cut out in front of the meadow; 0 errors. Bug found and fixed: "hands above the head" was too strict when the head is near the top of the frame. vitest 93/93, tsc + eslint clean.
  - **Needs your camera:** the real wrist twist (how easily it opens), butterflies landing on your real hands/shoulders, the hands-up gesture, two fists.
- [x] **P3-8 Heart category: Lantern Festival + Friendly Cloud** (inside Heart, key 5, renamed "Heart Magic"; the hand-heart petals are unchanged).
  - Lanterns (`src/show/heart/lanternArt.ts`, `LanternFestival.ts`): real sky lanterns painted once per variant (4 tints): rice paper lit from inside (hot near the flame, falling off upward and to the edge-on sides), frame ribs, seams, wrinkles, paper fibres, open base with bamboo ring, wire cross and fuel cell; a live flickering flame; a pre-blurred copy for far lanterns (depth of field). Both open palms (apart, not palms-down) 0.6 s → a lantern appears between them and its flame catches; slowly lift both hands (1.2 hand sizes) → it slips free and floats up (also if the hands drop: forgiving), and the background becomes a real starry night (two NASA photos of the Kennedy Space Center coast at night, credits in `docs/LANTERN_CREDITS.md`), warmed by the lantern light, behind the person (segmentation), with 70–240 lanterns rising at every depth (tiny points far away, blurred ones behind the person, big ones drifting in front, see-through while they cross the face), each flickering. Both palms again (after the hands drop or close) → another wish. Two fists 0.8 s → the festival fades.
  - Friendly Cloud (`src/show/heart/cloudArt.ts`, `FriendlyCloud.ts`): a real-looking cumulus from lumpy cauliflower puffs (grey-blue underside in its own shadow, sunlit tops, warm rim light), breathing; a face with glossy blinking eyes that look where it moves, blush, mouth; faces: happy, wow, sleepy, squeeze (> <), love (heart eyes), sad, dizzy (spirals). One open palm 0.6 s → a tiny cloud puffs into being above it and follows with a soft spring, always in view. Moving the hand up makes it grow (it stays grown; a fast drop shrinks it a bit, sad face); grown → a real rainbow (blurred spectral bands, a faint secondary bow; painted offscreen once per size) and sparkles; close the hand (squeeze) → giggles and a shower of tiny glassy heart raindrops, then heart eyes; shaking → dizzy; still for 7 s → sleepy; hand gone 1.6 s → it floats away. Raising both palms for a lantern makes the cloud float away politely.
  - Pip: lantern and cloud lines (wish, lift hint, hundreds of lanterns, baby cloud, rainbow, hearts, dizzy, sleepy, goodbyes). New sfx: lantern, festival. Commands: `lantern-show`, `lantern-release`, `lantern-end`, `cloud-show`, `cloud-grow`, `cloud-hearts`, `cloud-bye`; inspect `heart {lantern, festival, sky, wishes, cloud, grow, face, hearts}`.
  - **Tested (sim):** cloud appears, follows, grows to 2.3x when the hand rises and stays grown when lowered, rainbow, heart shower, dizzy on shaking, leaves when the hand goes; both palms → lantern, lift → release → festival (130–240 lanterns), no double lantern while the palms stay up; `lantern-end` → home; 0 errors; render 5–11 ms. Real-feed private check: the person is cut out in front of the night sky, lanterns behind and in front, the face stays clear; 0 errors. Bugs found and fixed: a blur filter on the live canvas made the rainbow freeze the page (now painted offscreen once); the growing cloud flew off the top of the screen; a second lantern appeared right after release; heart drops were far too big. vitest 93/93, tsc + eslint clean.
  - **Known:** a relaxed open hand in view (e.g. arms crossed) can call the cloud; it is harmless and floats away when the hand goes.
  - **Needs your camera:** both real palms + lifting, squeezing the cloud with a real fist, the cloud following your hand.
- [x] **P3-9 Magical Mirror** (new view, key I).
  - Frame (`src/show/mirror/mirrorFrame.ts`): painted once like a 3D render. A height map (oval moulding profile: pearl beads, cove, torus, fillet, twisted rope; plus carved relief: acanthus leaves with midribs and veins, cupped carved roses with pearled hearts, a trailing vine, C-scrolls, a shell crest with finial, a cartouche at the base), then per-pixel normals and a metallic gold shader (environment reflection with soft key, sky, fill and the glass glow; gold-tinted specular; cavity occlusion filled with dark antique grime; worn high points showing red bole; gold-leaf seams; dust). Also cached: a soft drop shadow and the antique glass (foxed silvering, pin-holes, smoky edge, lit bevel). Build ~250 ms once.
  - Flow (`src/show/tricks/MirrorTrick.ts`, worlds in `src/show/mirror/worlds.ts`): open palm 0.6 s → the mirror rises out of mist at the side away from the face (glides across if you move to its side). The glass is fogged (seamless drifting fog); wave your hand over it to wipe it (cleared where the hand passes; forgiving: about 45% wiped or 3 s of rubbing) → your reflection: you cut out with segmentation (feathered camera image until the mask arrives), standing in a real photo world with parallax as you move, lit by that world (tint, rim light, glow from below), an aura around your silhouette, star freckles, and a crown of light on your head made of the world's magic (flowers, ice crystals, stars, a crescent moon, aurora stars). Worlds: Fae Meadow, Ice Palace (new NASA photo, `public/mirror/ice-palace.webp`), Starborn Realm (Orion Nebula), Moonlit Dunes, Aurora Realm. Swipe across the glass → the next world opens in a circle of light from the swipe. Touch → light ripples and sparkles. Palm pressed flat on the glass 2.2 s → the secret world (Hubble "Mystic Mountain") spills out of the mirror into the room behind you (you stay cut out in front), sparkles stream out. Swipe → back. Two fists 0.8 s → it fades. Credits in `docs/MIRROR_CREDITS.md`.
  - Engine: `FrameContext.person()` gives tricks the shared cut-out of the performer. Pip 'mirror' beats (appear, hint-wipe, reveal, world, touch, hint-swipe, hint-secret, secret, bye). Commands: `mirror-show`, `mirror-wipe`, `mirror-world`, `mirror-secret`, `mirror-close`; inspect `mirror {phase, world, visited, wiped, secret, hold}`.
  - **Tested (sim):** summon, wipe by moving the hand over the glass, 3 swipes (Ice Palace, Starborn, Moonlit), palm press → secret world, swipe back out, commands, close; 0 errors; render 14–20 ms on the software (CPU) renderer. Real-feed private check: the person is cut out inside the glass in every world with aura and crown; in the secret world the person stays in front of the photo; the mirror never covers the face. Bugs fixed: swipe threshold too strict, fog texture had a visible seam, wipe progress counted cells outside the oval. vitest 93/93, tsc + eslint clean, build OK.
  - **Needs your camera:** wiping with a real hand, a real swipe speed, holding a palm still on the glass.
- [x] **P3-10 Pip's Revenge** (secret, in no menu; `src/show/fairy/PipPrank.ts`, run by the engine across every view).
  - Triggers: poke Pip with a fingertip (held on her ~0.35 s, Mischief mode) → "You POKED me! REVENGE!"; or by herself in Mischief mode when the stage is quiet (spell resting, your head in view, no hands for 6 s; first after 2 min, then at most every 4 min); or the `pip-prank` command (`prank`: teleport | raincloud | fizzle, optional).
  - Teleport (fake malfunction): she plots, her wand "glitches" (shifted slices, colour fringes, scanlines, noise, crackle sound) and the room behind you becomes the Moon (Apollo 17 photo) with drifting dust, glitch → Mars (Curiosity photo) with a dusty breeze, glitch → home. You stay cut out in front (segmentation). Credits in `docs/PRANK_CREDITS.md`.
  - Raincloud (object in an odd place): a grumpy grey cloud (> < grin) appears over your head (or beside it, raining on your shoulder, when there is no room above; never over the face) and rains on you only, with splashes; then it turns white, heart eyes, says sorry with heart raindrops and a rainbow, and floats off.
  - Fizzle (magic "fails"): "Behold my greatest spell!" — stars gather into a glow high up beside your face, it fizzles into a grey puff with a sad slide-whistle sound, a droopy spark, Pip sad ("my magic is broken")… then SURPRISE: flash, fireworks, petals and gold raining over the stage.
  - Click Pip during a prank → it stops at once and she turns innocent and helpful ("Who, me? …"), switching to Guide Mode. Her automatic nags are muted while a prank plays. New sfx: glitch, fizzle. Inspect `prank {active, step, played}`.
  - **Tested (sim):** all three pranks step by step, the command (and its refusal while busy), click → innocent + Guide Mode, poking her with a fingertip starts a prank; 0 errors; render 4–7 ms (≈20 ms on the first frames of the teleport while the photos decode). Real-feed private check: the person stays in front of the Moon and Mars; the cloud and the spell's glow keep clear of the face (fixed: both were on the face at first). vitest 94/94, tsc + eslint clean, build OK.
  - **Needs your camera:** poking Pip with your real fingertip (she flutters about, so hold your finger on her for a moment).
- [x] **P3-11 Navigation + visual polish** (`src/components/TrickRail.tsx`, `src/show/tricks.ts` TRICK_GROUPS, `src/styles/global.css`).
  - One entry per experience (14), each still one view: the spell list is grouped in five sections with their own accent colour — Garden of Wonders (Flower Ritual 1, Living Flower 7, Enchanted Rose O, Umbrella & Butterflies 3), Elements & Hearts (Elemental Magic 6, Heart Magic 5), Creatures (Dragon Egg E, Never-Ending Hat 8, Ghost Behind You 9), Other Worlds (Pocket Universe U, Magic Portal 4, Magical Mirror I), Showtime (Vanishing Spell 2, Grand Finale F). Short names (full name + tagline in the tooltip), key badges.
  - Animation: the chosen spell's icon draws itself in (stroke animation) and breathes with a glow in its section colour; hover lifts and tilts the icon; the panel shows the section and key above the title, its icon in the section colour.
  - Responsive: desktop full list; laptops (1181–1280 px) names kept with a narrower panel; tablets/small laptops icons only with coloured section lines; phones (≤640 px) the list becomes a scrolling dock under the stage with section dividers, the chosen spell scrolls into view (also when picked by key), compact top bar and Pip buttons that no longer wrap.
  - **Tested:** screenshots at 1440×900, 1280×720, 900×1100 and 390×844: everything fits, 0 errors. New tests: every experience listed exactly once in its section; keys unique and clear of reserved shortcuts. vitest 96/96, tsc + eslint clean, build OK.
- [x] **P3-12 Full test pass + docs**.
  - Full pass (headless Chromium, real app + MediaPipe, empty-room feed): all 14 spells selected and driven through their command chains with retries until each step is allowed (every chain completed), the 3 pranks run to the end, quality switches; 3 full cycles; **0 console errors**.
  - Memory: heap after GC per cycle 38 → 46 → 39 MB, 31 MB at the end: no leak.
  - Perf table (CPU headless): 26–60 fps; heaviest are the spells with a world behind the person (segmentation): Mirror 26 fps / 18.6 ms render, Rose 32, Elements legend 35, Butterflies garden 38. Full table in README section 5.
  - Responsive: 390×844, 900×1100, 1280×720, 1440×900: fits, 0 errors.
  - **Bug found and fixed:** the umbrella's butterflies (endless lifetime) kept flying through every other spell after a switch. Now, once the spell is no longer active, they fade within 2.5–5 s (checked: 14 → 7 → 0 after 1/3/6 s).
  - README updated: all spells grouped by section with keys, Elemental Awakening table, Pip's Revenge, keyboard, Phase 3 manual checks 21–30, Phase 3 verification + perf + memory, limitations, structure.
  - tsc + eslint clean, vitest 96/96, build OK.

Estimated effort: about 25–35 working hours over several sessions.

---

## Phase 1: done (commit 8a6caf7)

- [x] Ritual flow:
  - wand summon (left index circle);
  - flower on the right palm;
  - sweep to change species;
  - twirl to bloom;
  - clap to make the crown;
  - palms-together tiara.
- [x] Vanish with no ghosting:
  - segmentation mask, clean-plate compositor;
  - fire or gold burn edge.
- [x] Elements, Butterflies, Portal, Heart and Finale tricks.
- [x] Shared WandSystem, which fades when the hand is lost.
- [x] Command API (`engine.perform`, `parseCommand`) and `docs/AI_ASSISTANT.md`.
- [x] Responsive layout (portrait and tablet bottom panel).
- [x] 61 unit tests, e2e scripts in `scripts/e2e/`.

---

## Phase 2: The Living Fantasy Universe

### Checklist

- [x] **#14 Performance: meter and first optimizations done.** More tuning will happen as features are added.
  - [x] Device-pixel budget cap per quality (low 1.0 MP, medium 1.8 MP, high 3.0 MP).
  - [x] Canvas `desynchronized` and `alpha: false`.
  - [x] Grade and vignette merged into one cached overlay (one full-screen draw instead of two, and no soft-light blend).
  - [x] `engine.perfSnapshot()` reports:
    - fps and frame-time p95;
    - vision fps and time per model;
    - delegate, canvas size and DPR;
    - particle count and JS heap.
  - [x] `PerfMeter` overlay, which polls every 500 ms so there are no React re-renders per frame.
  - [x] `P` key and a Settings toggle; the setting persists.
  - [x] Browser-verified: Ritual 39.6 fps; vision 7 fps on headless CPU; render 4.5 ms; heap 15 MB.
- [x] **#15 Fairy companion "Pip"**, done and browser-tested with the feed video:
  - `src/show/fairy/personality.ts`: a swappable `FairyPersonality` interface, a `ScriptedPersonality`, cooldowns, no repeated lines, and silence in Quiet Guide mode except for help.
  - `src/show/fairy/FairyCompanion.ts`, a canvas character:
    - petal dress, translucent veined wings, expressive face (moods, blinking, eyes that follow the hand), tiny wand with a dust trail;
    - activities: hover, perch on the frame edge, visit the focus object, poke the "glass", celebrate, laugh, surprise, guide;
    - avoids hands, head, the focus object, the instruction ribbon, the perf meter and her own controls.
  - Automatic cues:
    - a step completed or a spell done;
    - stuck on a step for 28 s → help;
    - hands gone for 7 s;
    - wrong hand (via `TrickStatus.expect`);
    - Ritual sends cues for flower transformations and "rotate your wrist".
  - Modes: click Pip, the `Pip · …` button or the G key. The "Ask Pip" button or A key gives the current instruction plus a visual guide ring.
  - Mode badge (pink = mischief, teal = guide); the mode persists; an aria-live mirror of her lines for screen readers.
  - Synthesized sounds: giggle, poke, chirp, gasp.
  - `tests/fairy.test.ts`: 3 tests.
  - Not testable here (needs a real camera): the wrong-hand, rotate-wrist and struggle triggers. These need manual testing.
- [x] **#16 Flower species fix**, done and browser-tested:
  - Diagnosis: all 12 species already had their own geometry when open. But closed buds look nearly alike, species changes happen on the closed bud, and Pink Rose vs Peony and Pink Lily vs Stargazer looked too similar.
  - Fixes:
    - after each transform, the bud "peeks" half-open for about 1.6 s;
    - an on-stage label "✿ PINK LILY" above the flower, always the species being drawn;
    - the panel shows "CURRENT FLOWER: X" (or "NEXT FLOWER" before a bud exists), plus 12 species buttons. The indicator updates in 5–25 ms (measured);
    - the Peony is redrawn as vivid fuchsia and fuller;
    - the Pink Lily is evenly pink with few spots;
    - the `transform-flower` command with a species, before a bud exists, sets the next bud's species;
    - step text updated.
- [x] **#17 Living Flower spell (key 7)**, done and tested end-to-end in the browser with scripted hands through the real HandTracker and feature pipeline:
  - `src/gestures/palmOrientation.ts`: palm normal (3D cross product, handedness-aware), `palmFacing`, `seedHold`. 7 unit tests in `tests/palmOrientation.test.ts`.
  - `src/show/tricks/LivingFlowerTrick.ts`:
    - growth: seed (glowing, cracks) → tapered stem → 3 leaves unfolding with veins → bud → bloom, using the real FlowerRenderer species;
    - it follows the midpoint of the hands, turns with the palm axis, and squeezes or stretches with the gap;
    - thrust: both palm sizes grow more than 17% within about 0.45 s → it flies forward, bursts (about 120 petals plus stars), then a 6.5 s petal rain of species-coloured petal sprites with varied size, spin, flutter and drift, under a rose light;
    - replay by holding a new seed.
  - Commands `grow-living-flower` and `release-living-flower`; the species picker works for this spell too; fairy cues.
  - Debug-only test seam `engine.simulateHands(raw)` (only reachable with `?debug`) feeds scripted landmarks through the same tracker.
  - Measured: about 750 petals live during the rain, 49.7 fps, render 4.2 ms (headless, medium quality).
  - Needs manual testing with a real camera: palm-up/down detection on real hands (MediaPipe's z depth is noisier than the synthetic hands) and the thrust threshold.
- [x] **#18 Never-Ending Hat (key 8)**, done and tested in the browser (scripted hands through the real tracker and wand, plus commands):
  - `src/show/hat/animals.ts`: 19 animals with baked fur sprites and a live face. Each has its own motion style (hop, waddle, prowl, swim, flutter, stomp and more).
  - `src/show/hat/creatures.ts`:
    - the top hat, including broken and patched states;
    - a Phoenix: feather-fan wings, trail and fire;
    - a Dragon: an arc-length body with 26 segments, scales, bat wings and fire breath.
  - `src/show/tricks/HatTrick.ts`:
    - the hat rides an open right palm (held 600 ms);
    - the wand is summoned with a left index circle;
    - each swing (tip speed above 1.5 × screen unit per second) makes an animal emerge, jump and idle; animals react to hands and call;
    - swing 4 fails (smoke, broken hat, fairy laughs);
    - swing 5 is the PHOENIX (it repairs the hat), swing 6 is the DRAGON, then animals forever. At most 5 animals at once.
  - `src/audio/SoundEngine.ts`: a formant-synthesized call for all 19 animals, plus hat-pop, poof, hat-fail, phoenix, dragon and flap sounds.
  - Commands `summon-hat`, `swing-wand` and `hat-animal`. Fairy `legend` cue.
  - Measured: 60 fps with vision bypassed; all 19 animals spawn with no console errors.
  - Needs manual testing with a real camera: the swing speed threshold and how reliably the open right palm is held.
- [x] **#19 The Ghost Behind You (key 9)**, done and tested in the browser, including with the REAL face model on a real photo feed (MediaPipe's public test portrait; that image is never shown in deliverables):
  - Vision:
    - `VisionEngine.ts` lazy-loads FaceLandmarker (with GPU→CPU and local→CDN fallback) the first time the Ghost spell asks for it, and runs it only while that spell is selected (pose is paused meanwhile);
    - the worker transfers the landmark buffer;
    - `scripts/prepare-assets.mjs` downloads `face_landmarker.task` (3.7 MB).
  - `src/vision/FaceTracker.ts`: mirrors the landmarks and eases them toward each new result every frame (the filters glide), and derives eyes (open/blink), iris, nose, mouth (open), cheeks, roll, yaw and smile.
  - `src/show/tricks/GhostTrick.ts`, the story:
    1. wait for a face (1 s);
    2. Pip whispers "Psst! Hey, magician…", "Don’t panic, but I think something is behind you.", "Turn around for a second. Go on!" from beside your head, eyes darting, while the ghost peeks in from the edge and ducks away;
    3. turning: the face is gone for more than 0.5 s, or yaw is above 0.62;
    4. while you're away the ghost sneaks in, faint;
    5. when you're back (face present 0.25 s, yaw below 0.4): BOO! plus Pip's laugh;
    6. the ghost zips to your face and gives you a filter;
    7. filters stage: pinch either hand to cycle; the ghost mimics your smile and open mouth.
    Pip nudges every 12 s if you don't turn. Skip and Replay buttons. Clear messages while the face model loads or fails.
  - `src/show/ghost/ghostArt.ts`: the cute translucent ghost "Boo" (glow, wavy hem, blush, moods) and its little speech bubble.
  - `src/show/ghost/faceFilters.ts`: 10 filters anchored to real landmarks and scaled by eye distance. Big Eyes (pupils follow the iris; blinks), Tiny Nose, Moustache (curls with a smile), Bunny Ears (one flops), Cat Ears + whiskers, Chubby Cheeks, Big Smile (opens with your mouth), Tiny Crown (floats), Ghost Face (eyes and mouth follow yours), Alien (antennae).
  - Pip:
    - `ghost` cue beats (psst, behind, turn, nudge, away, reveal, filter); the story beats also play in Quiet Guide mode;
    - `whisper` activity;
    - she now avoids the tracked face, and her speech bubble slides off the face (no stray tail).
  - UI: filter picker, Skip and Replay in the instruction panel; the ribbon no longer says "Raise your hands" during this spell.
  - Commands `ghost-skip`, `ghost-replay` and `face-filter`; debug seam `simulateFace`.
  - Tests: `tests/faceTracker.test.ts` (5 tests). 76/76 unit tests pass, plus tsc, lint and the vite build.
  - Measured (headless, CPU only): face model 30 ms per frame in the worker, render 4.7 ms, 56.7 fps, heap 18 MB.
  - Needs manual testing with a real camera: turning around for real (and turning your head far to the side), the filters on your own face in your lighting, and pinch cycling with real hands.
- [x] **#20 Royal floral tiara upgrade**, done and tested in the browser (simulated face plus the real face model on a photo feed):
  - `src/show/ritual/TiaraEffect.ts`: the petal storm is kept; the tiara itself is new. It is a 3D circlet around the head with these layers, drawn back to front:
    - a gold band with pearls;
    - five gold filigree spires with pink and aqua jewels;
    - pink roses, white lilies, blush-pink peonies (a paler peony made for the tiara);
    - white roses, buds and a leaf garland;
    - teardrop gems with glints.
  - Depth: the sides are foreshortened and get smaller and fainter, the parts behind the head are hidden, and the ring is slightly tilted. Petals now and then drift down from the flowers.
  - Fit: the face landmarks place it (forehead, face width, roll, head turn), with the body pose as a fallback. It is smoothed adaptively: measured jitter is 0 px when still, and it follows a move within about 150 ms.
  - The face model is requested only once the tiara starts, so the palms-together gesture keeps full hand-tracking speed.
  - Measured: 57–60 fps (headless, CPU), render 4.5 ms.
  - Note: the headless `palms.y4m` gesture probe did not form the tiara in 2 runs, with OR without the face model (a hand drops out in the synthetic feed). The palms gesture code is unchanged since Phase 1. Needs a check with a real camera.
- [x] **#21 Elements cinematic upgrade and hand aura**, done and tested in the browser with a real open-palm feed (all 5 elements, no errors). Added to `src/show/tricks/ElementsTrick.ts`:
  - **Hand aura** in each element's colours: a glow along all 21 hand landmarks plus 7 motes circling the palm. It is strong on the casting hand and faint on the choosing hand.
  - **Fire**: taller, layered tongues. The outer red layer is painted rather than added as light, so the fire keeps its shape over bright rooms. The existing embers, smoke and heat haze stay.
  - **Ice**: frost ferns spread from the palm (branches with twigs at 60°), and frost feathers creep in from the stage edges (drawn once per stage size, only at medium quality and up). Both melt when you stop. The crystals and shatter stay.
  - **Water**: splashes (droplet crowns and rings) where the water lands, plus the existing ribbons, drops and ripples.
  - **Nature**: brown roots with rootlets dig down from the hand, plus the existing vines, leaves, flowers and petals.
  - **Lightning**: a charge builds in the palm as a crackling plasma orb, shown as a progress bar. Strikes reach out only after half charge. At full charge comes a triple great strike with a big flash, then the charge drops back. The arcs between fingertips stay.
  - Measured (headless, CPU-only, High): fire 26–30 fps (Phase 1: 20–24), ice 26, water 42, nature 55, lightning 37. Render is 4–9 ms per frame; the rest is the software compositor and CPU vision. Auto quality lowers the load on slow machines.
- [x] **#22 Testing and documentation**, done:
  - tsc, lint, 76/76 vitest and the vite build pass.
  - Regression pass of all 10 spells in the browser with the real vision pipeline: no console errors. All Phase 2 commands checked (`cmd_p2`).
  - Responsive: phone 390×844, tablet 820×1180, desktop 1440×900, with no horizontal overflow.
  - Performance table per spell in the README (section 5, "Phase 2 performance"). Heap about 16 MB.
  - README: Phase 2 features, Pip, the tiara, keys 7/8/9/P/G/A, manual webcam checks 14–20, limitations, structure.
  - `docs/AI_ASSISTANT.md`: Phase 2 commands, plus "Making Pip an AI fairy" (body/voice split, async server design, structured `FairyLine` output, modes as hard rules, no camera frames). States that Pip is scripted today.
  - Small fix: the `face-filter` command now replies with the filter's name ("Bunny Ears").

### Files modified or created in Phase 2 so far

- `src/show/ShowEngine.ts` (modified): pixel budget, merged overlay, perf snapshot, `perfHud` setting.
- `src/components/PerfMeter.tsx` (new)
- `src/components/ShowScreen.tsx` (modified): mounts PerfMeter; `P` key.
- `src/components/SettingsDrawer.tsx` (modified): Performance meter toggle.
- `src/styles/global.css` (modified): perf meter styles.
- `PROJECT_PROGRESS.md` (new): this file.
- `src/show/fairy/personality.ts`, `src/show/fairy/FairyCompanion.ts`, `src/components/FairyBar.tsx`, `tests/fairy.test.ts` (new).
- `src/show/types.ts`: `TrickStatus.expect` and `focus`; `FrameContext.fairy`.
- `src/show/tricks/RitualTrick.ts`: fairy cues, plus `expect` and `focus` in its status.
- `src/audio/SoundEngine.ts`: giggle, poke, chirp and gasp sounds.
- `src/show/ShowEngine.ts`: fairy wiring, `setFairyMode`, `toggleFairyMode`, `askFairy`, `stageClick`.
- `src/components/ShowScreen.tsx`: canvas click, G and A keys, FairyBar.
- `src/effects/flowers/species.ts`: Peony redrawn; Pink Lily recoloured.
- `src/show/tricks/RitualTrick.ts`: bud peek, species label, `currentSpecies`, `chooseSpecies`.
- `src/components/InstructionPanel.tsx`: species indicator and picker. `src/show/tricks.ts`: step text.
- Living Flower:
  - new: `src/gestures/palmOrientation.ts`, `src/show/tricks/LivingFlowerTrick.ts`, `tests/palmOrientation.test.ts`;
  - edited: `gestureConfig.ts` (TrickId `living`), `tricks.ts` (catalogue), `GestureIllustration.tsx` ('seed' diagram), `Icons.tsx`, `commands.ts`, `ShowEngine.ts` (spell, commands, `simulateHands`, inspect).
- Ghost:
  - new: `src/vision/FaceTracker.ts`, `src/show/ghost/ghostArt.ts`, `src/show/ghost/faceFilters.ts`, `src/show/tricks/GhostTrick.ts`, `tests/faceTracker.test.ts`;
  - edited: `VisionEngine.ts`, `VisionClient.ts`, `vision.worker.ts`, `scripts/prepare-assets.mjs`, `types.ts`, `personality.ts`, `FairyCompanion.ts`, `gestureConfig.ts`, `tricks.ts`, `commands.ts`, `ShowEngine.ts`, `InstructionPanel.tsx`, `StageOverlays.tsx`, `GestureIllustration.tsx`, `Icons.tsx`, `SoundEngine.ts`, `global.css`.
- Hat:
  - new: `src/show/hat/animals.ts`, `src/show/hat/creatures.ts`, `src/show/tricks/HatTrick.ts`;
  - edited: `SoundEngine.ts`, `gestureConfig.ts`, `tricks.ts`, `GestureIllustration.tsx` ('hat'), `Icons.tsx`, `commands.ts`, `ShowEngine.ts`, `FairyCompanion.ts` (`legend` priority).

### Bugs found and fixed in Phase 2

- Peony looked like Pink Rose, and Pink Lily looked like Stargazer: both recoloured.
- The fairy called the dragon "fluffy": added a `legend` cue with its own lines.
- Phoenix wings washed out on a bright background: they are now opaque feather fans.
- Dragon body segments came apart during fast flight: the body is now spaced by arc length.
- Pip's generic "success" line talked over the ghost's filter line; another of her lines blocked the reveal line. The cue priority rules were fixed (things you ask for always get through).
- Pip and her speech bubble could cover the face during face filters: she now avoids the tracked face.
- The "Raise your hands into view" ribbon showed during the face-only Ghost spell.

### Known limitations and notes

- The cloud container has no GPU and no webcam, so the frame rates measured here are software-rendering numbers. Real-hand gestures need manual testing on your PC; step-by-step instructions will be written for each feature.
- The Living Flower instruction says "left palm up, right palm down below it". That stacking is physically awkward, so the detector will accept either hand on top, as long as one palm faces up and one faces down.


## Phase 4: user feedback (Dec 18)

User: "improve the performance its lagging", "fairy revenge is not in here", "make everything graphic well designed instead of baby animations", "make pip's voice more playful and kind it sounds too ai", "make everything look real", "the hat, flower are not ending at proper location in hand they are going away", "make instructions panel a bit small user is not fully visible", "make fairy a bit big", "i want 100% performance".

- [x] **P4-1 Performance** (commit 24bb150): profiled per part. Spell drawing is cheap (0.2–2 ms) except the Mirror (8.7 ms). Fixes: no `backdrop-filter` over the live stage (Pip buttons, ribbon, demo card, panel, top bar: re-blurring the moving video every frame is a classic GPU cost, invisible in headless tests); frames sent to the vision worker downscaled to 640 px wide (copy + transfer + upload ~4× cheaper; landmarks are normalised); canvas capped at dpr 1.5 / 2.1 Mpx on High (1.25 / 1.4 Mpx Medium); Auto quality checks every 1.5 s and steps down below ~48 fps; mirror glass composed at most every 30 ms; the vanish background pass runs only while Vanish is on stage or mid-effect.
- [x] **P4-2 Hat + flower stay on the hand**: they followed only a fully open hand (a relaxed hand left them floating behind) and sat far above it. Now: they follow the hand in any shape once summoned (the ritual flower only a hand near it, so the wand hand can't steal it); hand size from the in-picture wrist→knuckle length (smoothed), not palmSize's depth part that swings when the hand tilts; hat balanced on the fingertips, flower just above them; less smoothing lag (VecFilter 2.5/0.06).
- [x] **P4-3 Layout**: camera picture shows ≥ 92% of its width (was 62%: a 16:9 camera in a squarish stage lost its sides, so the user was cut off), the spare space is the blurred camera; instruction panel 290 px (was 360), 260 / 256 on smaller screens, tighter type; Pip 25% bigger (S = unit × 0.15, 66–140).
- [x] **P4-4 Pip's Revenge button** in Pip's bar (and key X). Phone: the bar fits (voice switch keeps only its dot).
- [x] **P4-5 Pip's voice**: Windows Chrome was picking Microsoft Zira (robotic) and pitching it ×1.75. Now natural neural voices first (Edge "Online (Natural)": Ana and Maisie, young voices; then Jenny/Aria/Libby/Sonia…), then Google voices, the old desktop voices last; gentle per-voice pitch; spoken sentence by sentence with a rise on questions, bounce on exclamations, softer whispers; CAPITALS and "Hehehe" spoken naturally. Kinder lines on mistakes (no "HAHA", no "silly").
- [x] **P4-6a Flowers** (commit fa734eb): every species in the Ritual and Living Flower uses the detailed renderer (cast shadows between petals, cupped shading, occlusion, veins, velvet grain), with shadows in each flower's own colour (white flowers stay clean). The flower canvas is no longer reallocated every frame and is redrawn at most 30×/s.
- [x] **P4-6b Hat animals → real photos**: the 19 chibi cartoons are replaced by 19 real animal photographs from Open Images (CC BY 2.0, Flickr), cut out along the dataset's segmentation masks (`public/hat/*.webp`, 714 KB total; credits in `docs/HAT_CREDITS.md`). New line-up: kitten, duck, bunny, white tiger, panda cub, bear, corgi, piglet, tree frog, squirrel monkey, lion, snowy owl, baby elephant, red panda, beluga, highland calf, llama, hedgehog, koala (owl, red panda and hedgehog replace the cartoon dinosaur, gorilla and butterfly; no real photos exist of the first two, the butterfly already has its own spell). Real sizes (a frog is small, a llama tall). No squash, spin or painted eyes: they grow out of the hat's light, leap (nose up, nose down), then hop / trot / waddle / amble, breathe, glide (owl, beluga), with a soft contact shadow that shrinks in a jump; side-on photos flip to face where they go; always fully in the picture. New calls for owl (hoot), red panda (twitter), hedgehog (snuffle). Pip's lines say the plain name ("A snowy owl?! A real one!").
- [x] **P4-6c Phoenix + Dragon of the hat**: the Phoenix is now the painted firebird of the Elemental Awakening (`drawAurelion` + flame tail), with smaller flame tongues. The Dragon reuses the Frost Dragon's body painter (`drawSerpentBody`) as a dark-red fire dragon: tapered scaled body, raked dorsal spines, leathery wings with veins and a membrane that glows where light passes, horned head with teeth, a molten slit-pupil eye, jaw opening while it breathes fire, nostril smoke.
- [x] **P4-6d Other cartoon art**: the Friendly Cloud and the prank raincloud lost their cartoon faces (mood is now light glowing inside the cloud); Boo the ghost is a translucent veil of cold light (hood, wispy sleeves, a hem dissolving into smoke, soft shadowed eye hollows, an open "O" only for BOO); the baby dragon's eyes are smaller almond reptile eyes. The live cut-out of the person: no halo (tighter mask ramp) and a soft fade at the bottom instead of a hard line (private check on the person feed).

## Phase 5: realism + performance (Dec 18)

- [x] **P5-4 Vanish**: the background behind the person is rebuilt row by row from the room colours on both sides (no purple silhouette left); fun Pip lines at ready / start / gone / still gone / back. Checked privately on the person feed: 58–59 fps, 1.5–2.4 ms render.
- [x] **P5-5 Pip**: much bigger line pools, least-recently-said selection (no repeats), lines held longer (3.2–8 s), small talk never interrupts a line, voices about 10% slower.
- [x] **P5-1 Real fire** (`src/effects/fireTex.ts`): turbulent flame textures with black-body colours (domain-warped fbm noise, 10 variants × temperature), painted during idle time after start. Used by the Elements fire (overlapping fire body on the hand), the fire Awakening's wall and vortex, the Phoenix's feathers and tail and the dragon's breath. Static fire changes variant at 10–12 fps (no strobing).
- [x] **P5-2 Phoenix + Dragon**: the Phoenix's wings and tail now burn (fire licks per feather, along the back and tail). The serpent body (hat dragon and Awakening dragons) is smoother (56 points for the hat dragon) with wrap-around shading: a core shadow on the belly side and a sheen on the upper flank; darker bronze belly.
- [x] **P5-3 Real water**: the water streams are clear with a dark meniscus at their edges, highlights that travel with the flow and foam at the tips; drops are clear water beads (dark rim, window highlight, caustic underneath) instead of blue blobs.
- [x] **P5-6 Performance** (headless, software rendering, so a real GPU is faster): Elements with a hand casting: fire 55 fps / 9.8 ms render, ice 47 / 8.5, water 58.5 / 8.2, nature 59.5 / 8.4, lightning 46 / 12.4; heap 20 MB. Full pass of every spell: see the commit message; 0 errors.

---

## Phase 6: the user's feedback round (Dec 18)

- [x] **P6-1 Pip's neural voice**: Kokoro-82M (open model, run offline, no API key) records every line Pip can say in 9 moods (warm, happy, excited, surprised, mischief, whisper, encourage, guide, fail), pitch-lifted with formants kept. `scripts/voice/extract-lines.ts` collects the lines, `scripts/voice/generate.py` records them into `public/voice/` (+ `manifest.json`). `PipVoice` plays whole lines or sentence runs, one at a time, cancels on spell change, ducks the music, keeps the caption up for the audio length, falls back to the browser voice for anything unrecorded. Guide mode: calmer, a little slower, one step at a time.
- [x] **P6-2 Dialogue**: about 60 new lines across the pools, new magic cues for every new spell; the bubble stays beside Pip with a tail and avoids the face and the spell's object.
- [x] **P6-3** Small me in the bottom-left while a world is shown behind; Magic Portal removed (Snow Globe takes key 4); Magic Mirror: delayed reflection + finger-point fortunes written in gold.
- [x] **P6-4 Time Freeze**: a clap (or T) in any spell freezes everything; clap again to resume.
- [x] **P6-5 New spells**: Snow Globe (4), Shadow Puppets (S), Paint the Air (B), Firefly Bubbles (L).
- [x] **P6-6 Cute hat animals**: head tilts, happy bounces with a squish, wiggles, peek-a-boo, twirls for the flyers; they notice a hand (happy hop + hearts).
- Checked headless with simulated hands: each new gesture triggers its effect and Pip's line, 0 page errors; tsc, eslint, 96 vitest pass. Real camera gestures still need the user's test.

