# ENCHANTÉ: project progress

This is the live progress log. It is updated before each major task starts and after each feature lands.
When you say **RESUME PROJECT**, I read this file first, then check the code and `git status`, and continue from the **STOPPED AT** line.

_Last updated: 2026-12-16_

---

## STOPPED AT

**Phase 2, task #19: Ghost behind you and 10 face filters. Not started.** Tasks #14 to #18 are done (committed as `2d6ff04` and pushed to `phase2-universe`).

Planned steps for #19:
1. Lazy-load MediaPipe FaceLandmarker in the vision worker, only while the ghost spell is active.
2. `src/show/tricks/GhostTrick.ts`:
   - the fairy acts suspicious (3 lines);
   - turn-around detection (face absent for more than about 0.8 s, then back);
   - a cute translucent ghost appears beside the face;
   - skip and replay.
3. 10 face filters drawn from face landmarks, with a filter picker in the instruction panel.
4. Commands, catalogue (key 9), icon, then a test with a real face image feed plus commands.

---

## Branches and commits

| Branch | State |
|---|---|
| `main` | Original export (29313d3) |
| `phase1-ritual` | Phase 1 refinement, commit `8a6caf7`. Pushed. PR https://github.com/SharvariWagh-droid/enchante-magic/pull/1 is open, not merged. |
| `phase2-universe` | Phase 2 work, branched from `phase1-ritual`. Commit `2d6ff04` (#14–#18) pushed. |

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
- [ ] **#19 Ghost behind you and 10 face filters**
  - Lazy-loaded FaceLandmarker.
  - Turn-around detection.
  - A cute ghost.
  - Skip and replay.
- [ ] **#20 Royal floral tiara upgrade**
  - Roses, lilies, peonies, leaves, gold, gems.
  - A 3D ring with depth.
- [ ] **#21 Elements cinematic upgrade and hand aura**
- [ ] **#22 Testing and documentation**
  - Tests, e2e, responsive check, build.
  - README.
  - AI fairy architecture doc.
  - Performance report.
  - Final report.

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
- Hat:
  - new: `src/show/hat/animals.ts`, `src/show/hat/creatures.ts`, `src/show/tricks/HatTrick.ts`;
  - edited: `SoundEngine.ts`, `gestureConfig.ts`, `tricks.ts`, `GestureIllustration.tsx` ('hat'), `Icons.tsx`, `commands.ts`, `ShowEngine.ts`, `FairyCompanion.ts` (`legend` priority).

### Bugs found and fixed in Phase 2

- Peony looked like Pink Rose, and Pink Lily looked like Stargazer: both recoloured.
- The fairy called the dragon "fluffy": added a `legend` cue with its own lines.
- Phoenix wings washed out on a bright background: they are now opaque feather fans.
- Dragon body segments came apart during fast flight: the body is now spaced by arc length.

### Known limitations and notes

- The cloud container has no GPU and no webcam, so the frame rates measured here are software-rendering numbers. Real-hand gestures need manual testing on your PC; step-by-step instructions will be written for each feature.
- The Living Flower instruction says "left palm up, right palm down below it". That stacking is physically awkward, so the detector will accept either hand on top, as long as one palm faces up and one faces down.
