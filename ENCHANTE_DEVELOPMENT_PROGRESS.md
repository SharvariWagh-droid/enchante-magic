# ENCHANTÉ: Cinematic Fantasy Transformation (development progress)

> **Read this file first after any interruption.** Then check `git status` and
> `git log`, and compare the code with this file before continuing. This file
> must describe the code as it really is, not as planned.
> Earlier history (phases 1–6) is in `PROJECT_PROGRESS.md`.

_Last updated: 2026-12-20 · branch `phase7-cinematic` (from `phase3-awakening` @ f3a4b91)_

---

## 12. EXACT NEXT STEP

### Cinematic transformation (Dec 20): plan R0–R9, approved by the user

The approved plan (audit, architecture, asset strategy) is in
`docs/TRANSFORMATION_PLAN.md`. Phases: R0 foundations · R1 cinematic compositor ·
R2 design system and shell · R3 environments · R4 elements · R5 creatures (glTF
models, needs the user's downloads) · R6 garden · R7 Pip · R8 remaining spells ·
R9 Grand Finale (reserved: do NOT build until the final phase).
Open questions to the user: creature models (download/buy?), re-upload of the
reference images, restore Time Freeze / Paint the Air (removed at their request,
P10 / P8), Pip as a light-being or a refined fairy.

**R0 foundations (Dec 20), done:**
- Fixes: tutorial no longer says "keys 1–6 and F"; Dragon Egg tips name the real
  variants (Shadow, Solar, Crystal, Venom) and the boop; on phones (≤ 640 px) the
  top bar wraps to two rows, so all 11 controls are on screen (was cut off).
- In-app **Credits & licences** (Settings → bottom): 52 entries from
  `src/core/credits.ts` (19 CC BY 2.0 hat photos, 30 NASA images incl. one CC BY
  Juno image, fonts, MediaPipe, three.js, Kokoro). Fixes the missing visible
  CC BY attribution.
- `src/gl/assets/refCache.ts` (reference-counted cache, node-tested) and
  `src/gl/assets/AssetManager.ts` (glTF with Draco/Meshopt/KTX2, textures, HDR →
  PMREM environment; shared between spells; geometry/material/texture disposal
  when the last user releases). Decoders copied to `public/three/` (gitignored)
  by `scripts/prepare-assets.mjs`.
- Not done, on purpose (measured): sleeping inactive tricks (all 16 updates cost
  logicMs ≈ 0.1 ms, nothing to gain) and code-splitting the 1.1 MB main chunk
  (360 kB gzip; startup is dominated by the ~27 MB vision models and wasm). Kept
  for later if real-laptop numbers say otherwise.
- Tests: tsc, eslint clean; vitest 19 files / 127 tests (new
  `tests/refCache.test.ts`, 4); headless browser: phone 390 px → 0 of 11 controls
  off screen; credits list 52 rows; AssetManager loads a glTF, shares it between
  two users, disposes the geometry only after the last release.

**R1 cinematic compositor (Dec 20), done:**
- `src/gl/Compositor.ts`: with **Settings → Cinematic lighting** on (default) and
  effects quality Medium/High, the whole frame is finished on the GPU. The 2D stage
  is uploaded as a texture; if 3D objects are on stage they are drawn over it
  exactly as before and the result copied. Then a bloom pyramid built only from
  bright, *coloured* light (white walls and skin barely glow); a wide "magic light"
  spill that tints nearby hands and walls but never washes out the light source
  itself; and a moonlit film grade (cool midnight shadows, warmth kept where magic
  light falls, soft highlight roll-off, obsidian vignette, fine grain, dither).
  High: ½-res, 6-level bloom; Medium: ¼-res, 5 levels; half-float targets if available.
- Low quality, Cinematic off, no WebGL, a lost GL context or a compositor error
  all fall back to the old path (2D canvas + transparent 3D layer); the old 2D
  grade overlay is skipped only while the compositor runs.
- Files: `src/gl/Compositor.ts` (new), `src/gl/GLLayer.ts`, `src/gl/glHost.ts`,
  `src/show/ShowEngine.ts` (`cinematic` pref, warm-up of the GL layer),
  `src/components/SettingsDrawer.tsx` (toggle).
- Bug found and fixed while testing: when the adaptive render scale shrank the 2D
  canvas (0.85), three.js kept the old texture storage and the smaller frame
  appeared in a corner. The stage texture is now rebuilt when the canvas size changes.
- Tests: tsc, eslint clean; vitest 19 / 127; build OK. Headless captures (hand
  feed) on vs off for Elements (fire, ice, water legends), Dragon Egg (ascend,
  boop), butterflies, universe, ritual, hat, fireflies: no page errors, toggle
  verified (stage canvas hidden only while compositing).
- Known limitations: performance is NOT verified on a real GPU. In headless
  software rendering (SwiftShader, CPU) it costs a lot (renderMs 11.8 vs 6.8, fps
  25 vs 60 there); on a laptop GPU it should be ~1–3 ms, unmeasured. If the
  laptop drops frames, set Cinematic lighting off or Effects Low. A copy pass
  (copyTexSubImage) runs only while 3D objects are on stage. ?debug exposes
  `__enchanteLook` for look tuning.
- **How to test on the laptop:** Settings → Cinematic lighting On/Off and compare
  Elements → fire, Dragon Egg, butterflies; press P for the perf HUD and compare
  fps / renderMs with it on and off.

**R2 design system + shell UI (Dec 20), done:**
- New tokens in `src/styles/global.css` (`:root`): obsidian #07070b, midnight
  #0a1024, royal purple #3b1f6b, antique gold #c9a65c (+ deep/bright), parchment,
  moonlit silver #c9d1dc, emerald, sapphire, garnet. Pink and lavender are gone:
  every old violet/pink/lavender colour in the stylesheet was remapped (script,
  alpha kept); the old variable names now point at the new palette.
- An appended "R2 design layer" changes only colour, light and ornament, so all the
  responsive layouts (laptop, tablet, phone dock) keep their geometry: gold-hairline
  top bar, gold-gradient wordmark with an SVG star (no ✦ glyphs in the controls),
  quiet silver controls, royal-purple active states with a gold edge, the stage as
  a dark mirror in a thin gold frame with filigree corners (SVG, `--filigree`),
  grimoire-page dialogs with an engraved divider under titles, gold-outline buttons,
  midnight-glass instruction cards, restyled Pip chips (Pip's Revenge in garnet).
- Welcome canvas: midnight-blue sky with moonlight haze; butterflies silver-blue,
  emerald and gold (the flowers stay natural colours).
- Spell-group accents: garden emerald, elements amber, creatures copper, worlds
  sapphire, showtime silver.
- On the stage: Pip's speech bubble is midnight glass with gold edge and parchment
  text (was white); the spell title card is engraved gold with a divider and silver
  tagline, and Pip's bubble now keeps clear of it (it used to overlap for ~2 s);
  the 2D fallback grade is midnight instead of purple/pink.
- New: the spell list can be set to icons only on wide screens (top-left button,
  remembered); below 1280 px it was already icons only. **Deviation from the plan:**
  the plan proposed rail/panel as overlays on a full-bleed camera; I kept them beside
  the stage, because overlays would cover the magician (the P4-3 requirement: user
  fully visible). Slim rail + hideable panel give a near-full-width stage instead.
- Files: `src/styles/global.css`, `src/components/{TopBar,ShowScreen,Icons,Tutorial,
  InstructionPanel,IntroCanvas}.tsx`, `src/show/tricks.ts` (accents),
  `src/show/ShowEngine.ts` (title card, fallback grade, bubble block),
  `src/show/fairy/FairyCompanion.ts` (bubble style, `bubbleBlock`).
- Tests: tsc, eslint clean; vitest 19 / 127; build OK; headless screenshots before
  and after at 1366×768 and 390×844 (welcome, loading, tutorial, show, settings,
  slim rail, guided-show banner, perf HUD); `scripts/e2e/run.mjs` butterflies with
  the hand feed: hand tracked, no errors.
- Not changed (later phases): Pip's character art (R7), effect/creature art (R3–R8),
  hat photo animals (R8).

**R2b (Dec 20), user request "keep website purple only":** the midnight-blue
backgrounds became deep royal purple (#1a0b33 / #26124a, obsidian #0b0710), silver
became lilac silver (#d6cee8), worlds/showtime accents lilac; Pip's bubble, title
card, welcome sky and the 2D fallback grade follow; the R1 film grade now leans
violet (shadows, cool tint, vignette) instead of blue. Gold details stay; still no
pink. Only true blue tones were converted (script), existing purples untouched.
Checked: tsc, eslint, vitest 127, build, screenshots desktop + phone.

**R3 environments (Dec 20), done:**
- Every world a spell draws behind the magician now has its own air, rendered on the
  GPU by the cinematic compositor (`src/gl/atmosphere.ts` presets, `ATMOS_FS` and
  `RAYS_FS` in `src/gl/Compositor.ts`):
  - drifting, domain-warped MIST (ground fog, or smoke/storm cloud for fire and
    lightning), which veils what is behind it;
  - LIGHT SHAFTS: the world's own bright light smeared toward a source, plus a sky
    light broken into shafts by a slowly turning pattern of gaps (canopy, waves);
  - MOTES in three depth layers (embers rising, snow falling, plankton, pollen,
    blown sparks, star dust);
  - AURORA curtains (ice world strongly, the lantern festival faintly);
  - aerial HAZE lifting the far dark tones.
  Ten presets: fire, ice, water, nature, lightning, garden (butterflies), lanterns
  (Heart), mirror (secret world), rose, universe.
- The engine reports which world is shown (`worldOf`, `Awakening.world`) with a
  ~0.5 s fade, and the magician's corner (you step aside, bottom-left) so the
  atmosphere keeps clear of you (12 % there).
- Cost: one pass at the bloom's base resolution (½ high, ¼ medium) and one ray pass
  a level below, only while a world is shown; nothing otherwise, nothing on Low or
  with Cinematic lighting off.
- Fixed while testing: a shader variable named `patch` (reserved in GLSL ES 3) made
  the aurora silently fail to compile in the first version.
- Tests: tsc, eslint; vitest 20 files / 129 (new `tests/atmosphere.test.ts`); build
  OK; headless captures of all ten worlds with the hand feed, no page errors.
- Known limitations: headless SwiftShader fps with a world shown 11–15 (CPU
  rendering; ~20 without the atmosphere there) — real laptop GPU cost unmeasured,
  expected small. HDR environment LIGHTING (Poly Haven, PMREM via AssetManager) is
  NOT applied yet: today's creatures use custom shaders that do not read an
  environment map; it becomes useful with glTF PBR creatures in R5. No new image
  assets were downloaded in R3.
- ?debug exposes `window.__enchanteAtmos` to tune presets live.

**Next: R4 elements** (fire, ice, water, nature, lightning casting rebuilt on the new
pipeline), or R5 creatures once the user has models.


**P14 (Dec 19): the user found the wolf, fox and unicorn cartoonish ("looks like a
joke"). They are now SPIRIT BEASTS (`BeastGL.ts`, SPIRIT_FS replaces the old skin
shader): a dark translucent core, a thin rim of light, domain-warped 3D-noise energy
inside (lightning filaments / frost mist + glints / gold light with emerald sap),
tails and mane dissolving into wisps, two pushed-out AURA passes as a soft halo, and
GPU motes (THREE.Points sharing each tube's vertex buffers) shed from the whole body
(sparks / rising snow / falling pollen). Fox fur shells are off (shellCount 0, the
shell code is kept); unicorn feathers and horn glow. Checked by frame captures with
the hand feed; not yet on the user's laptop.**

**P13 (Dec 19): the creature round, from 7 user reference images (style refs only,
nothing copied). Tested headless with the recorded hand feed (frame captures, no page
errors); real-camera play on the user's laptop is NOT verified.**
- Fire legend: VORKHAL, an obsidian lava dragon (`DragonLink('obsidian')`) replaces
  the phoenix: volcano backdrop, swoop dive at the camera, figure-eight hover, fire
  breath aimed at the user's head (`DragonPose.aim`). `aurelion.ts` is kept (hat).
- Water: the casting orb and streams refract the real camera image (VideoTexture in
  ElementGL); legend NERATHYS, a translucent storm-tide dragon (`'tide'` palette,
  LIQUID skin) rising from a storm sea and blasting the user.
- New `src/gl/beast/BeastGL.ts` (procedural quadrupeds: wolf, fox, unicorn) +
  `beastLink.ts`:
  - Lightning: VOLTHARN, a crystal storm wolf (Voronoi crystal facets, blue veins,
    crystal spikes) that howls, then breathes lightning bolts from its jaws.
  - Ice: YUKIHIME, a nine-tailed ice fox (fur shells, nine fanned tails with ice
    flames), standing facing the camera and throwing ice-shard volleys from her
    tails; impacts crack like ice.
  - Nature: ELARIEL, a winged unicorn (feathered wings, spiral gold horn, pastel
    mane) that lands, rears and fires a horn beam that blooms flowers.
  - The 2D creatures stay as fallbacks while WebGL loads or without it.
- Dragon Egg: the 5 old kinds are replaced by **Shadow, Solar, Crystal, Venom**
  (`dragon/variants.ts`, magic void/sun/shards/acid in `dragon/magic.ts`). Booping
  the hatchling's nose (or the `dragon-boop` command) starts phase `ascend`: it flares
  up, bursts out of the shell as the full-sized 3D dragon of its DragonGL palette,
  rises, circles, breathes its tinted jet at the user's head with matching 2D
  particles (void darkens the picture, the others light it), then dives back in
  (~9.2 s, `ASCEND` timings).
- Pip: new mature, elegant voice mix (Kokoro bf_emma + af_heart + bf_isabella,
  en-gb, no pitch lift) in `scripts/voice/generate.py`, all clips re-recorded;
  dramatic lines for every creature (`awaken:*-breath`, `egg:*`), Dragon Egg lines
  rewritten, baby-talk ("Hehehe", "Yay", "!!!") removed from her other lines.
- Known weak spots (honest): the fox's and unicorn's faces are the least convincing
  parts (procedural tubes, not sculpted); the unicorn's legs read as tubes.

**P12 (Dec 19): the user's feedback round (graphics fading, flowers, elements,
tiara, rose, cloud/rain, fireflies, hat, wand, performance). Tested headless with
the recorded feeds and simulated hands; real-camera play and the user's laptop fps
are NOT verified.**
- Graphics fading: Auto quality judged 1.5 s averages, so spell-switch shader stalls
  pushed it down and it hardly came back. Now `framePacing.judgeFrames` (median, p90,
  CPU work) per 2 s window, windows near a spell switch or with the tab hidden are
  skipped, two slow windows to step down, 8 s good to step up, and a 30 fps
  power-saving cap is recognised as "capped" (not slow; P meter says so). Low tier GL
  pixel ratio 0.75 → 0.9.
- Petals: white seams came from alpha-to-coverage without MSAA; the petal shader now
  cuts its edge hard and darkens it slightly (no fringe).
- Removed (asked by the user): the Heart Magic cloud and the butterfly umbrella and
  rain (Pip's own raincloud prank is kept). Butterflies: open both palms → butterflies
  + golden stars; lift both hands → garden.
- Elements: the lightning legend is now **the Storm Wolf** (`awakening/stormWolf.ts`,
  2D silhouette with lightning rim, runs, leaps, howls; `howl` sound). Finger counting
  is a majority vote over 420 ms (60 % agreement, ≥4 samples) and the thumb must be
  away from the middle knuckle too: steadier element choice.
- Tiara: a colourful mixed crown: red rose centre, violet orchids, stargazer lilies,
  fuchsia peonies, apricot and white roses, lavender, forget-me-nots, baby's breath.
- Enchanted Rose: touching the rose now **curses** you. The room goes dark behind you,
  thorn vines (`rose/thorns.ts`) wind up around your body (back half behind you using
  the person mask), petals fall to a quickening heartbeat; **push both arms out to
  the sides** (`pushingOut`: hands ≥ 50 % of the frame apart, or ≥ 4.2 head widths;
  a hand that just left the frame at the edge counts) for 0.6 s → the thorns burst
  into rose petals → the castle wakes. If the last petal falls, Pip frees you 9 s
  later. Command `rose-break`. New sounds `thorns`, `heartbeat`, `thornburst`.
- Fireflies: a swarm (28–58 + more while cupped, was 8–18); the cup survives a short
  tracking drop-out (hysteresis 2.3/2.9 palm widths, 0.2 s to open, 1.2 s to forget);
  bubbles pop along the fingertip's path and by palm; up to 30 fireflies per release.
- Hat: animal bodies move (the photo is drawn in 16 slices: head nods/looks, chest
  breathes, tail end wags; rows for front-facing animals). The phoenix dives at you
  and bursts into a firestorm; the dragon aims its fire at you and the floor catches
  fire; Pip's lines are scared, not cosy.
- Wand: the grip is carried along the hand's velocity between camera frames (≤ 60 ms),
  so it glides instead of stepping; summoning circle accepts any non-fist hand with
  the index out, 300° sweep, radius variation 0.45 (tests: a wobbly 310° circle passes,
  a wave does not).
- Voice: lines re-extracted; 128 new clips recorded, old umbrella/cloud clips removed (lines.json 2350 = 2350 clips, 0 orphans).
- Tests: 123 unit tests pass; tsc, eslint, build clean; tour of all 16 spells with 0 page errors.
- Not verified: real-camera gestures (rose push, fireflies cup, wand circle), real
  laptop fps.

**P11 (Dec 19): honest review of the whole show + fixes + guided Show Mode. Tested
headless (tour of all 16 spells, show-mode run on desktop and phone sizes, 0 page
errors); pushed.**
- Review method: `tour.mjs` drove every spell with commands and the recorded
  right-hand feed; three contact sheets reviewed by eye.
- Bug fixed: Elements ice crystals on the hand stayed on screen in the next spell
  (Heart Magic). `ElementsTrick.update(!active)` now drops the shards.
- Bug fixed: Pip's last line (and queued cues) from the previous spell carried over
  (e.g. the fireflies hint in Elements). `FairyCompanion.reset()` now clears the
  line, the pending cues, guide state and placement state, and tells the UI.
- New: guided **Show Mode** (`src/show/ShowDirector.ts`, pure, tested in
  `tests/showDirector.test.ts`). "Start the Show" in the top bar (or `N`): Pip hosts
  Butterfly Rain → Five Elements → Dragon Egg → Enchanted Rose → Grand Finale. An act
  moves on 10 s after its magic completes (`status.done`), Pip nudges at 40 s and
  moves on kindly at 85 s; "Next act" / "End" on the act banner; the finale moves on
  when it has played; then a curtain call ("Bravo!", applause sound, falling stars)
  for 8 s. Picking a spell by hand ends the show. Each act starts fresh and clears
  the previous one. Commands: `show-start`, `show-next`, `show-stop`.
- Pip's host lines: `show:*` in MAGIC_LINES (prio 9, no cooldown); 55 new clips
  recorded (lines.json 2388, 0 orphans).
- Not verified: real-camera play of the show, and fps on the user's laptop.

**P10 (Dec 19): Time Freeze removed (clap detection, freeze look, T key, `time-freeze`
command, GL `frozen`, Pip's freeze lines and 37 clips). Then a full honest review of the
show and the fixes it calls for.**

**P9 (Dec 19): angel voice, more dialogue, Guide coaching, puppet hand signs, more
lag fixes. Tested headless; pushed. (voice: A/B/C/angel-1/2
samples were sent; angel-1 is used).**
- Pip's voice re-recorded (all lines): soft, angelic, more human. Kokoro af_heart +
  af_nicole, slight lift (1.03–1.06, formants kept; was 1.10–1.22, which sounded
  synthetic), slower, soft warm EQ, gentle compression, faint shimmer (short early
  reflections), 56 kbps, same loudness as before (~-20 dB mean).
- More dialogue: ~100 new pool lines (`EXTRA_LINES` merged into POOLS) for greetings,
  praise, misses, idle, pokes and the beats of Vanish, Rose, Dragon, Lantern, Cloud,
  Umbrella, Mirror, Snow Globe, Shadows, Fireflies, Time Freeze. lines.json: 2370.
- Guide mode now coaches (`FairyCompanion.coachPlacement` + `placementIssue`): hand
  half out of the picture (left/right/top/bottom as seen on screen), too far, too
  close, too fast, wrong shape for the step (spoken name of the expected shape), one
  hand when the spell needs both; a short "that's it" once fixed. Mischief mode says
  the same only after you've been stuck ~6 s longer. Guide also has its own calm
  pools (GUIDE_POOLS) for hello/step/success/fail/no-hands/spell-change.
- Shadow Puppets: `ShadowSigns.tsx`, four SVG hand-sign cards on the stage (left
  column; a row above the ribbon on phones); the shape seen lights up and fills while
  held, made ones get a tick.
- Lag: vision duty cycle (`visionGap` = infMs/0.7, 18–30 fps) so the models leave the
  GPU idle part of the time; the active rail icon no longer animates a drop-shadow
  filter forever; the welcome title shimmer runs twice, not forever.
Next (if approved): the user's choice. Open ideas: the Elements "worlds" (D2: Air
and Light), Pip in WebGL, the 3D small flowers (tiara, Finale).

---

## Checklist

| # | Phase | State |
|---|---|---|
| 1 | Project audit + this document | ✅ done (audit only, no code changes) |
| 2 | Visual architecture: WebGL layer, shaders, asset pipeline, per-spell isolation | ✅ core done (GL layer, bloom, fire shaders, lazy loading, isolation); more shader libs come with each spell |
| 3 | Pip upgrade (animation, expressions, reactions) | ☐ |
| 4 | Existing spell upgrades (flowers, dragons, phoenix, elements, rose, …) | 🔶 Phoenix v2 done (hat, Fire Awakening, Thunderbird); 3D flowers in Flower Ritual, Living Flower and Enchanted Rose; 3D butterflies; 3D dragons (hat, Frost Dragon, baby dragons); Elemental Magic 3D hearts |
| 5 | New spells: Chronos, Aquaria, Wings of Transformation, Miniatura, Alchemia | ☐ |
| 6 | UI transformation | ☐ |
| 7 | Performance optimisation + quality scaling | 🔶 P8 done (GL stamps, covered stage, resolution safety net, segmentation cadence, vanish); real-GPU check pending |
| 8 | Full regression testing | ☐ |

---

## 1. Objective

Turn ENCHANTÉ into a cinematic, interactive fantasy experience at the level of
premium fantasy concept art (the user's references: luminous lilies, a celestial
fox, black dragons with fire, a fire phoenix), **without losing any working
feature**, and with smooth performance on ordinary laptops and phones.

## 2. Existing architecture (audited)

- **Stack:** Vite 7 + React 19 + TypeScript (strict). Runtime dependencies are only
  React, MediaPipe Tasks Vision and two fonts. About 35,000 lines in `src/`.
- **One stage, many spells.** `ShowEngine.ts` (1588 lines) owns the camera, vision,
  the one `requestAnimationFrame` loop, the Canvas2D stage, particles, sound and Pip.
  Each spell is a `Trick` class (`src/show/tricks/*.ts`) with
  `enter / exit / update / render / reset / status`. React only draws the UI around
  the canvas (`src/components/`).
- **Vision:** MediaPipe hand, pose, selfie-segmentation and face models in a Web Worker
  (`src/vision/`), with smoothing (`HandTracker`), hold timers and per-spell
  detectors (`src/gestures/`). The models are served locally from `public/models/`
  (17 MB) and `public/mediapipe/` (30 MB wasm).
- **Rendering: everything is Canvas2D.**
  - Creatures (dragons, phoenix, Pip, baby dragons, butterflies, legends) and all
    flowers are **procedural vector drawings** (paths and gradients drawn in code).
  - Real photographs are used only for the hat animals (Open Images, CC BY), the NASA
    universe and garden backgrounds, the lanterns, the prank backgrounds and the
    mirror worlds.
  - Fire uses pre-painted noise textures (`fireTex.ts`).
- **Audio:** Web Audio synthesis (`SoundEngine.ts`) plus Pip's 2,078 pre-recorded
  neural-voice lines (`public/voice/`, 28 MB, Kokoro, made offline, no API key).
- **Tests:** 96 vitest unit tests (`tests/`), plus Playwright scripts that run the app
  headless with simulated hands (kept outside the repo).

## 3. Existing features to preserve (inventory)

17 spells, in 5 groups (`src/show/tricks.ts`):

| Group | Key | Spell | What it does |
|---|---|---|---|
| Garden | 1 | Enchanted Flower Ritual | Wand → flower on palm → bloom → tiara. 12 species: red / pink / white rose, pink / white lily, stargazer, tulip, lotus, orchid, peony, sunflower, lavender. Picker + indicator. |
| Garden | 7 | Living Flower | Seed between two palms, grows and blooms, petal burst. |
| Garden | O | Enchanted Rose | Rose under a glass dome, falling petals, castle. |
| Garden | 3 | Umbrella & Butterflies | Umbrella, 5 rain patterns, 14 butterfly species, garden. |
| Garden | L | Firefly Bubbles | Cupped hands → fireflies → bubbles → surprises. |
| Elements | 6 | Elemental Magic | Fire, Ice, Water, Nature, Lightning + **Elemental Awakening** (5 legends: phoenix Aurelion, ice dragon, sea serpent, stag, thunderbird). |
| Elements | 5 | Heart Magic | Hand-heart, lantern festival, little cloud. |
| Creatures | E | Dragon Egg | Egg → hatch, 5 baby dragons, boop. |
| Creatures | 8 | Never-Ending Hat | Wand + hat, 19 photo animals (cute idles), fail, Phoenix, Dragon. |
| Creatures | 9 | Ghost Behind You | Turn around → BOO → 10 face filters. |
| Creatures | S | Shadow Puppets | Bird, bunny, wolf, butterfly. |
| Worlds | U | Pocket Universe | Galaxy between palms → 20 NASA places. |
| Worlds | 4 | Snow Globe | Globe between palms, shake → snow. |
| Worlds | I | Magical Mirror | Mist, reflection worlds, lagging reflection, fortunes. |
| Showtime | 2 | Vanishing Spell | Snap → burn away → reappear. |
| Showtime | B | Paint the Air | Pinch to paint; star / moon / heart. |
| Showtime | F | Grand Finale | Both hands up. |

Global features:
- **Time Freeze:** a clap or the T key.
- **Pip:**
  - Modes: Mischievous and Quiet Guide (click her or press G).
  - Ask Pip (A).
  - Pip's Revenge pranks (X, or poking her).
  - 9 voice moods and about 865 lines of dialogue in `personality.ts`.
  - Her speech bubble stays beside her.
- **Other features:**
  - "Small me" in the bottom-left when a world is shown behind you.
  - Settings, including snap alternatives and reduced motion.
  - Tutorial, debug overlay (D), performance meter (P).
  - A command API (`window.__enchante.perform`) used by the tests.

## 4. Audit findings

**Why the art looks basic (the root cause).** Every creature and flower is drawn
from code paths and gradients on Canvas2D. That approach has a low ceiling: it
cannot produce individual scales, fur strands, translucent petals with veins, or
glowing feather structure like the references. Upgrading those drawings has
already been tried several times (P4-6, P4-8, P5-2), with limited results. **A
different technique is needed, not more tuning.**

**What can reach the reference quality:**
1. **Painted or rendered artwork as the source:** high-resolution transparent
   images, split into parts (wing, head, jaw, tail, each petal).
2. Those parts **animated with 2D skeletal mesh deformation in WebGL** (the technique
   behind games such as Hollow Knight, and behind Spine and Live2D). A painted dragon
   can then really bend its neck, open its jaw and beat its wings. This is not a
   rotating PNG.
3. **WebGL shaders** for fire, heat distortion, water refraction, caustics, volumetric
   light, smoke, glow and bloom, with GPU particles. These are far better and cheaper
   than Canvas2D.

**Asset limitation (important, needs a decision: D1).**
- I cannot paint illustrations at that level myself, and I cannot generate images.
- The reference images look like Pinterest / AI art made by other people. They cannot
  be shipped in the app unless you own the rights, and you have said they are
  references only.
- This environment can reach only a few image sources: NASA, ESA/Hubble/Webb, and
  Google-hosted Open Images (real CC BY photographs with cut-out masks). Free rigged 3D
  dragons and phoenixes (for example on Sketchfab) are not reachable from here, and
  most need an account to download.

**Other findings:**

| Area | Finding | Severity |
|---|---|---|
| Spell isolation | `selectTrick` calls `exit`, but the **shared particle system is not cleared** on a spell change, so sparks, petals or snow can drift into the next spell for a few seconds. Requirement 12 asks for no spill. | Medium, fix in Phase 2 |
| Routes | Spells are selected inside one page, with no URL per spell (no deep link, and the browser Back button does nothing). | Low, Phase 6 (hash routes; the camera stays open across spells) |
| Camera | Opened once when you enter the show and released with `stopStream` on leaving (`ShowEngine` lines 382 / 397). Every spell needs the camera, so keeping it open between spells is correct. Release on exit is in place. | OK |
| Render loop | One rAF loop (5 rAF uses in total: the engine, the intro canvas, the perf meter, the tutorial). No per-spell loops. | OK |
| Performance (headless, software GPU) | Most spells 45–60 fps, heavy ones about 22–38 fps while other work runs. The cost is mostly Canvas2D fill and gradients, plus hand tracking at about 100 ms per frame on CPU. WebGL should cut the render cost. | Medium |
| Download size | voice 28 MB (loaded per line, on demand), mediapipe 30 MB, models 17 MB, universe 5 MB | Acceptable; new art must be lazy-loaded per spell |
| Elements | The app has Fire / **Ice** / Water / **Nature** / **Lightning**. Your brief lists Fire / Water / **Air** / **Earth** / **Light**. | Needs a decision: D2 |
| New spells | **Chronos** exists only as the global Time Freeze. **Aquaria, Wings of Transformation, Miniatura and Alchemia do not exist yet** (they were ideas, never built). | Phase 5 |
| Flowers | 12 species exist. **Missing from the brief:** red lily, purple lily, blue rose, cherry blossom, moonflower, crystal flower. | Phase 4 |
| Known bugs | No known crashes; 0 page errors in the last full pass. Real-camera gestures for Phase 6 are untested by the user. | — |

## 5. Files created (this transformation)

- `ENCHANTE_DEVELOPMENT_PROGRESS.md` (this file)
- `src/gl/glHost.ts`: the light hook the engine calls each frame (no three.js)
- `src/gl/GLLayer.ts`: three.js canvas over the stage (premultiplied alpha, no bloom), perspective camera mapped 1:1 to stage px, context-loss handling, Time Freeze desaturation
- `src/gl/shaders/fireGlsl.ts`: noise, fbm, black-body fire palette (GLSL)
- `src/gl/phoenix/PhoenixGL.ts`: the 3D phoenix (wing rig, about 240 instanced filigree feathers, 11 strand tail plumes on a verlet rope, embers, filigree body/head cores, hooked beak, eye, crest, halo, birth fireball, upright display pose); palettes `fire` (gold) and `storm` (blue)
- `src/gl/phoenix/phoenixLink.ts`: a spell's lazy handle on the 3D phoenix, with 2D fallback (palette argument)
- `src/gl/flowers/FlowerGL.ts`: real 3D flowers built from `effects/flowers/species.ts` (all species but lavender): per-petal curved, cupped meshes rebuilt per frame from the bloom; exact petal outlines in the shader (alpha-to-coverage edges); inner/outer colours, veins, midrib, light through the petal, velvet sheen, rolled lit rims, depth occlusion, stripes, spots, coloured edges; 3D centres (lily stamens, sunflower spiral disk, lotus pod, peony, orchid, tulip); stem and leaf
- `src/gl/flowers/flowerLink.ts`: lazy handle; `canDraw(species)` false → the spell keeps the 2D flower
- `src/gl/butterflies/ButterflyGL.ts`: a swarm of 3D butterflies in two instanced batches: two hinged wings each (the six painted species from one texture atlas), turned about the body axis with a slight bend toward the tips; lit by angle, duller pale undersides, scale sheen, Morpho blue→violet at grazing angles; a 3D body (thorax, ringed abdomen, head, clubbed antennae) with a fur rim light; drawn smallest first; inline mode (`drawInto`)
- `src/gl/butterflies/butterflyLink.ts`: lazy handle with 2D fallback
- `src/show/butterfly/flight.ts`: how real butterflies move their wings: quick downstroke, slower upstroke, wings dipping below the body, twist through the stroke, the body pushed up by each beat; short glides in a shallow V; perched with wings closed over the back, now and then basking open (unit-tested in `tests/butterflyFlight.test.ts`)
- `src/gl/dragon/DragonGL.ts` (P7-5): a real 3D western dragon driven by the 2D flight path (spine):
  - The body is a tube of 64 rings that rolls through turns (3/4 top-down view). It has overlapping arc-edged scales, belly plates and glowing crevices (fire).
  - Each wing has a rig (shoulder, elbow, wrist and 4 fingers) with a veined membrane that sags between the fingers.
  - Back spikes and a tail spade, 4 tucked legs with claws.
  - The head has a skull, brows, horns, cheek spikes, slit-pupil eyes, nostrils, a hinged jaw and teeth.
  - A fire jet (fbm shader), or a frost mist for the frost palette.
  - Two palettes: `fire` (black-red with ember glow) and `frost` (ice blue and white).
- `src/gl/dragon/dragonLink.ts`: a lazy handle, with the 2D dragon as the fallback
- `src/gl/dragon/BabyDragonGL.ts`: the Dragon Egg's hatchling in 3D. It is stamped into the spell's drawing in two layers: the body, head and wings between the inside of the shell and its front; then the arms gripping the rim and the tail curling over the shell.
  - It has a chubby pear-shaped body and soft belly plates.
  - Its big round head has chubby cheeks, a short muzzle, nostrils, and a hinged jaw with a tongue and two little fangs.
  - Its large glossy reptile eyes have slit pupils that widen, a fibrous iris, wet highlights, a real upper lid that blinks and a lower lid. The eyes follow the gaze.
  - It has brow ridges, curved horns, little head spikes and ear frills.
  - Its small bat wings have bones, a veined membrane that the light shines through, and a thumb claw.
  - It has hind legs with claws and a hanging tail, both seen when it flies away.
  - The skin has domed cellular scales (3D), a pearly sheen and the colour of its magic glowing up from the shell.
  - It takes the 2D hatchling's exact pose and the colours of each of the five kinds.
- `src/gl/dragon/babyDragonLink.ts`: a lazy handle, with the painted hatchling as the fallback
- `src/gl/elements/ElementGL.ts` (P7-6): Elemental Magic's 3D hearts, stamped into the spell's drawing around the palm:
  - Fire: a volumetric flame, ray-marched through a noisy teardrop volume with black-body colours. Its licks tear off the top, and it leans as the hand moves.
  - Ice: faceted hexagonal crystals with pointed tips, in a deep blue see-through body. They have bright facet highlights, inner cracks and a glint running up each one. They grow from the spell's own shard list.
  - Water: a floating orb with a rippling surface, sky reflections, a clear blue body and moving caustic light. Three 3D streams wind around the hand.
  - Nature: up to 56 real leaves (midrib, veins, light through them) and pink, white and gold petals. They whirl and tumble up around the hand.
  - Lightning: a plasma orb with crawling electric filaments and a halo. It grows and brightens with the charge.
- `src/gl/elements/elementLink.ts`: a lazy handle, with the 2D drawing as the fallback
- `public/garden/garden-lantana.webp`, `garden-poppies.webp`, `garden-pink-wildflowers.webp`: the new garden photos (NASA, credits in `docs/GARDEN_CREDITS.md`)

## 6. Files modified

- `src/show/ShowEngine.ts`: attaches the GL stage, calls `glFrame` after the 2D render, disposes GL on exit; **clears particles on spell change** (fixes the spill bug)
- `src/show/hat/creatures.ts`: the hat Phoenix uses the 3D bird; the room dims while it flies; the 2D bird is kept as the fallback
- `src/show/tricks/HatTrick.ts`: preloads the 3D phoenix; disposes it on exit and reset
- `src/show/awakening/fireScene.ts`: Aurelion flies in 3D; the old 2D teardrop wake is off when 3D is on
- `src/show/tricks/RitualTrick.ts`: the palm flower (and the outgoing flower of a transformation) in 3D; disposed on exit
- `src/show/tricks/LivingFlowerTrick.ts`: the flower head (growing and thrown) in 3D; the 2D stem and leaves stay
- `src/effects/flowers/FlowerRenderer.ts`: `hash` and `profile` exported (used by the 3D flowers)
- `src/gl/GLLayer.ts`: keeps the stage size current while idle (first frame of a new 3D object was offset); `renderRegion()` renders a private scene into a stage region at once, so a 2D spell can stamp 3D into its own drawing at the right depth
- `src/gl/flowers/FlowerGL.ts` (P7-3): inline mode (own scene + `drawInto`), `fallen` petals removed in the drop order, loose tumbling 3D petals (`setLoose`), petal-layout seed
- `src/show/tricks/RoseTrick.ts`: the rose and the petals in the air are 3D, stamped between the dome's back and its glass front; landed petals stay 2D sprites behind the stem
- `src/show/awakening/lightningScene.ts`: the Thunderbird flies in 3D (storm palette); the 2D bird is the fallback; electric arcs and streamers kept
- `src/show/butterfly/butterflyArt.ts`: `butterflyWings(id)`: the same painted wings without the 2D body (texture for the 3D wings)
- `src/show/tricks/ButterflyTrick.ts`: the spell's butterflies and the near meadow flock are 3D, stamped in at their place in the 2D picture (Pip and her bubble stay on top); the far flock is 3D, stamped behind you inside the meadow reveal; the 2D sprites remain the fallback (glow and landing shadow stay 2D); disposed on exit
- Dec 19 (user: "change the background images and make butterflies more real"):
  - `ButterflyTrick.ts`: the garden shows three real flower photos in turn (lantana with a real butterfly in it, California poppies, a field of pink wildflowers), from when the garden opens; real wingbeats about 5 a second with glides; banking into turns; perched butterflies show their side (the wing undersides) with wings closed; the far butterflies are slightly out of focus like the photo behind them
  - `ButterflyGL.ts`: wing angle and twist per wing (fore edge leads, hindwing trails), wings may dip below the body, roll about the body, light through the wings when lit from behind, darker furry wing roots, paler undersides, the far wing of each butterfly drawn first
  - `public/garden/meadow-blanketflowers.webp` removed (replaced); `meadow-pink-wildflowers.webp` kept (the Magical Mirror's Fae Meadow uses it)
  - `docs/GARDEN_CREDITS.md`: new credits
- P7-5 dragons:
  - `src/show/hat/creatures.ts`: the hat dragon is 3D (drawn at 0.8× the 2D size), the room dims, its fire lights the air, fewer 2D flame particles. The 2D dragon is the fallback.
  - `HatTrick.ts`: preloads the 3D dragon and disposes it on exit and reset.
  - `src/show/awakening/iceScene.ts`: Glaciarch is 3D (frost palette, 0.72× the 2D size). It breathes frost mist about 1.6 s into its flight. It is preloaded while the crystal grows and disposed after the flight and on reset. The 2D dragon is the fallback.
  - `src/show/tricks/DragonEggTrick.ts`: the hatchling is 3D. It is loaded while the egg warms and disposed on reset or the next egg. It is placed with the egg's own transform, including the fly-away, and clipped so it never shows below the shell while it climbs out. The painted 2D hatchling is the fallback.
  - `src/show/dragon/babyDragon.ts`: `rimY` exported (the 3D hands grip the real rim).
- P7-6 `src/show/tricks/ElementsTrick.ts`: the 3D hearts are loaded on enter and disposed on exit. They fade in while casting and out after, and step back while a legend is awake. With 3D on, the 2D fire body, 2D ice shards, 2D water ribbons, the white 2D plasma core and the 2D leaf and petal particles are replaced. Everything else stays as it was: embers, smoke, loose flame tongues, frost, ripples, splashes, vines, roots, bolts, the aura and the Awakening.
- `src/styles/global.css`: `.stage-gl`
- `package.json`: `three` 0.181 (+ `@types/three`)

## 7. Features implemented

- **WebGL pipeline** (lazy; three.js ships as separate chunks of about 135 KB gz, loaded only when a 3D effect is first needed).
- **3D Phoenix:**
  - A three-bone wing rig per wing, with a wave flap and folding.
  - Instanced flame feathers with a procedural shader (rachis, barbs, split vanes, flame licks, curl).
  - Glowing body, neck and head cores; a beak and an eye.
  - Seven tail plumes and two wing-tip trails that follow the real flight path (smoothed).
  - CPU-updated embers.
  - A birth fireball and burst.
  - A real turn in 3D (yaw), pitch into climbs, a roll toward the viewer.
  - The room dims while it flies.
- **Spell isolation:** particles cleared on spell change; the phoenix is disposed on exit.

## 8. Current status

Phoenix v2 done and pushed; waiting for the user's review before the flowers.

Phoenix v2 (user feedback: "more light than features… looks like a bright light", then a
golden filigree phoenix image as style reference, not copied):
- Bloom and screen blending removed; premultiplied-alpha blending: feathers are solid
  and shaded, only flame wisps, embers and the halo add light.
- Feathers: dim amber ground with gold flame strands and scroll curls, a glowing edge
  line, wisps curling off the tips. Gold-dominant palette.
- Body and head cores carry the same flowing gold lines; beak stays solid.
- Raptor head: hooked beak, dark eye-ring, amber eye with pupil, 9-feather flame crest.
- Tail: 11 thin strand plumes on a verlet rope (no boxy corners in tight turns), fanning
  and curling at the ends; they fade in only after the fireball.
- Born upright facing the viewer with wings raised in a V, then turns into profile flight
  (quaternion slerp); turns always swing through facing the viewer.
- The room dims more while the hat phoenix flies (0.46).

## 9. Tests performed

P9 (Dec 19): tsc, eslint clean; vitest 105/105 (new placement tests; the Guide test now
expects coaching); pipVoice 2/2; build OK; browser: Guide mode with simulated hands
says cut-left, wrong-shape, too-far and too-close lines; Shadow Puppets cards on
desktop and phone; new recordings checked for level (mean ~-20 dB, peak ~-3 dB).

P8 (Dec 19): tsc, eslint clean; vitest 101/101; pipVoice 2/2; build OK; full headless
pass 0 page errors, all 4 layouts fit; per-spell render sweep before/after; Rose and
butterfly garden screenshots identical with and without the covered-stage skip; vanish
on the swaying-person feed: dissolve, fully gone (no ghost, no seam), reappear.

Butterfly realism + new garden photos (Dec 19): tsc, eslint clean; vitest 101/101 (5 new
wingbeat tests); build OK (ButterflyGL 4.1 KB gz). All new photos decode in the browser.
Species sheet at spread / raised + banking / downstroke / perched in profile reviewed (fixed:
the far wing's top side showed through the near wing's underside). Headless story with each
of the three gardens in turn reviewed: 0 errors. Two close-up photos (passionflower, morning
glory) were tried and dropped: a hundred small butterflies over one giant flower looked wrong
in scale. Full pass: 0 errors, 4 layouts fit.

3D butterflies (Dec 19): tsc, eslint clean; vitest 96/96; build OK (ButterflyGL chunk 3.8 KB
gz). Species sheet of all six at open / half / nearly closed reviewed (fixed: black margins
looked grey from a too-strong sheen). Headless story (umbrella → rain → burst into
butterflies → garden → goodbye → switch spell) reviewed: 0 errors, nothing left after the
switch. Landing on a person checked privately with the person feed. Full pass: 0 errors,
4 layouts fit.

Enchanted Rose 3D (Dec 18): tsc, eslint clean; vitest 96/96; build OK. Headless run of the
whole story (appear → bloom → 12 petals fall → spell breaks → restored) reviewed: glass in
front of the rose, petals removed one by one, 3D petals tumbling, 0 errors. Full pass: 0
errors, 4 layouts fit.

3D flowers (Dec 18): tsc, eslint clean; vitest 96/96; build OK (FlowerGL chunk 6.5 KB gz).
Species sheet of all 11 3D species at bud / half / full bloom reviewed; Flower Ritual
(bud → bloom → transform to Stargazer → bloom) and Living Flower (grow → release)
screenshots reviewed: 0 errors. Isolation: switching spell hides the layer; returning shows
the Ritual's kept flower again (existing behaviour). Full pass: 0 errors, 4 layouts fit.

Phoenix (Dec 18):
- tsc and eslint clean; vitest 96/96; build OK (three.js in lazy chunks).
- Headless hat phoenix (swing 5) and Fire Awakening (awaken + cut), screenshots reviewed: 0 page errors.
- Isolation: switching spell mid-flight hides the GL layer, and it stays hidden on return.
- Full pass of every spell: 0 errors; layout fits at 4 viewport sizes.

Phoenix v2 (Dec 18): tsc, eslint clean; vitest 96/96; build OK (PhoenixGL chunk 8.5 KB gz).
Headless screenshots reviewed for the hat phoenix, Aurelion and the Thunderbird: 0 page
errors. Isolation and full pass re-run: 0 errors, all four layouts fit.


Baseline at f3a4b91, before any change:
- tsc clean, eslint clean, vitest 96/96.
- Full headless pass of every spell: 0 page errors; the layout fits phone, tablet,
  laptop and desktop sizes.
- Pip voice: recorded mode, 0 missing lines.

## 10. Known bugs / limits

- Fixed: particles spilling across spell changes.
- Performance under software GL (headless): about 58 fps without the phoenix, about 20 fps while it flies. Here the CPU rasterises the GPU work, so this is not representative. **Needs the user's real-device check (P meter).** Auto quality drops the tier (no bloom, 0.75× resolution) if frames get slow.
- In the upright display pose the body reads slim and long; acceptable, may be tuned.
- Real-GPU fps of the v2 phoenix and the 3D flowers is unverified (needs the user's P meter).
- 3D butterflies: real-GPU fps unverified (P meter); butterflies landing on you can only be seen with a real camera (open both palms, stay still); the glow while flying and the shadow when landed are still 2D; seen far off-centre, perspective makes one wing look broader than the other (real 3D, not a bug); Shadow Puppets' butterfly stays 2D.
- 3D dragons: real-GPU fps unverified (P meter). The flight paths and timing are the same as the 2D dragons. While the Frost Dragon bursts out of the crystal, its tail trails straight down (as in 2D). Baby dragon: its scales are fine at this size and read as texture rather than individual scales. The boop, gaze-follow and two-fist goodbye need a real camera to try. The 3D overlay draws above Pip's bubble while a dragon passes it (same as the phoenix).
- Elements 3D: real-GPU fps unverified (P meter). The volumetric fire is the heaviest shader (10 ray steps) and is slow under software rendering. Casting needs the real camera (open right palm, left-hand finger count to choose).
- P9: real-laptop smoothness still unverified (no GPU here). The vision cap (18–30 fps) makes hand-following effects update a little less often when inference is slow. Placement coaching thresholds (too far < 6 % of frame height wrist→knuckle, too close > 34 %) are tuned on synthetic hands, not yet on the user's camera.
- P8 performance: measured headless only (software GL, same 802×720 stage): render ms Rose 24→18, butterflies 56→36, hat dragon / baby dragon 40→27, Elements 43→40 (the fire shader dominates under software GL). Real-laptop fps unverified: needs the P meter. A fast sideways move (over ~8 % of the frame width within one vision frame) while invisible could briefly show an edge of you outside the vanish region; slow moves are covered.
- 3D flowers: lavender stays 2D; tiara, Elements and Finale small flowers are still 2D. Rose: landed petals are 2D sprites.

## 11. Remaining tasks (plan)

**Phase 2: visual architecture.**
- A WebGL2 layer between the camera and the UI (no heavy engine: a small in-house
  renderer, or three.js only if 3D models are chosen).
- Shader library: fire, smoke, heat haze, water refraction and caustics, volumetric
  rays, bloom.
- GPU particles with frame-rate-aware budgets.
- Skeletal mesh deformation for painted art.
- A per-spell asset loader (lazy, WebP/AVIF, sized per device).
- Per-spell isolation: clear particles and effects on exit; give each spell its own
  audio bus.
- Canvas2D stays as the fallback when WebGL is missing.

**Phase 3: Pip.**
- Keep her design.
- Add blinks, head turns, expressions (happy, smug, surprised, sad), reactions to
  every spell event, follow-the-user flight and a wing shimmer in WebGL.

**Phase 4: existing spells.**
- Order: Phoenix → Dragons (hat dragon, Awakening dragons, baby dragons) → Flowers
  (all 12, plus the missing 6) → Elements (five distinct worlds) → Rose → the rest
  (butterflies, universe, mirror, etc.).
- Each spell is tested before the next.

**Phase 5: new spells.** Chronos (upgrading Time Freeze into a full spell, while the
global clap stays), Aquaria, Wings of Transformation, Miniatura, Alchemia.

**Phase 6: UI.**
- Spell cards with art, page transitions, hash routes per spell, loading states.

**Phase 7: performance.**
- Profiling, quality tiers (low / medium / high chosen automatically), reduced motion.

**Phase 8: testing.**
- Full regression: every spell, resize, memory over 10 minutes, camera release.
- The user's camera test.

## 13. Important decisions

- **D1: source of the creature and flower artwork (open, user decides).**
  - Recommended: you create the art with an image tool whose output you own the rights
    to (or commission it), following an asset sheet I write per creature: exact parts,
    poses, sizes, transparent background. I rig and animate it in WebGL.
  - Until then, Phase 2's shader work improves fire, water, light and the phoenix's
    flames without new art.
  - Alternatives:
    - Real CC BY flower photographs from Open Images (realistic, but a photo cannot
      unfold petal by petal).
    - Procedural WebGL drawing only (better than now, but below the references).
- **D2: elements (open).**
  - Recommended: keep all five current elements and add Air and Light, so nothing is
    removed. Nature becomes "Earth & Nature".
  - Seven elements cannot be chosen with 1–5 fingers, so the element picker becomes a
    swipe or a ring.
- **D3: rendering (open).**
  - Recommended: a small WebGL2 2.5D renderer (painted art + mesh rig + shaders). It is
    lighter and loads faster than full 3D.
  - Full 3D (three.js + glTF) only if rigged models are supplied.
- Kept from before: no API keys, no secrets; the voice stays offline-generated.

## 14. Unfinished work

None in progress. (Phase 6 of `PROJECT_PROGRESS.md` is complete and pushed at f3a4b91.)

---

## 15. Proposal v2: asset + animation pipeline (Dec 18, awaiting approval)

**Rule:** the user's images are style references only. No copied artwork; only
original, procedural, CC0 or CC-BY licensed assets, with credits kept in `docs/`.

**Pipeline (P2-a):**
- A three.js WebGL layer above the camera, lazy-loaded per spell with dynamic import.
- Bloom and tone mapping.
- AR anchoring from the hand and pose landmarks, with depth from hand size.
- Occlusion with the existing selfie mask.
- Effect light spilled onto the camera image.
- Contact shadows.
- Adaptive quality tiers.
- Every spell's scene is disposed when you leave it.
- The Canvas2D drawing stays as the fallback.

**Per experience:**
- Phoenix: instanced flame-feather meshes on a wing rig, flame shader, GPU particle
  trail, rebirth sequence.
- Flowers: 3D petal meshes with a translucency and vein shader; vertex animation
  for growth and unfolding; anchored to the palm.
- Butterflies: two hinged wing planes textured from real CC BY photos, with
  flocking flight.
- Dragons: a rigged glTF model (CC-BY, user-provided download) with fire-breath
  particles, smoke and scale glow; a procedural eastern dragon (tube + instanced
  scales) as an alternative.
- Water, Aquaria, light and celestial scenes: refraction, caustics, light-ray and
  aurora shaders.

**Open asks to the user:**
1. Allow the CC0 asset hosts dl.polyhaven.org and ambientcg.com.
2. Download chosen CC-BY dragon models from Sketchfab (needs a login).
3. Send more references if they wish.

---

## K0–K2: the kingdom transformation begins (branch `kingdoms`, 20 Dec 2026)

**Safety:** tag `checkpoint-pre-kingdoms` (= 6f193ce); `phase7-cinematic` untouched; work on `kingdoms`; nothing deleted.
Full audit, inventory, deletion candidates (none deleted) and architecture: `docs/KINGDOMS_AUDIT_AND_ARCHITECTURE.md`.

**K1: 3D world engine (`src/world/`).**
- A kingdom is a full three.js world drawn as the background: perspective camera, PBR materials, HDR image-based lighting, shadow maps, fog, GPU-instanced vegetation with wind and growth shaders, GPU motes.
- The 2D stage (your small mirror image, hand effects, Pip, panel) is laid over it with premultiplied alpha. The existing compositor adds bloom, grade and air.
- Assets load lazily (preloaded while you cast) and are freed 90 s after the kingdom is last seen, or on WebGL context loss.
- The painted 2D world is the automatic fallback while loading, on failure and without WebGL.

**K2: Nature, "The Ancient Forest"**, built from real Poly Haven CC0 assets (11 MB; credits in Settings and `docs/NATURE_KINGDOM_CREDITS.md`):
- photographed misty pine forest (backdrop and lighting);
- scanned pine bark trunks, root cluster, dead trunk, stumps and mossy rocks;
- ferns, grass, periwinkle, moss, shrubs and wild flowers;
- moss patches on a scanned leaf-litter floor.

**How it plays:**
- The camera picture dissolves into mist and the forest grows in around you.
- The camera walks in slowly and turns a little towards your hand.
- Your hand lights the ferns, and flowers bloom where it points.
- The guardian's gate glows between the trees.

**Cost** (renderer.info): 61 draw calls; about 714k triangles on high, 590k on medium, fewer on low.

**Tests:** 21 files / 134 pass; tsc, eslint and build clean; no page errors; other worlds unchanged; hand e2e passes.

**Not done (honest):**
- The Nature creature is still the interim procedural spirit unicorn. It needs a real rigged model: you download it, or buy one.
- Fire, Ice, Water and Lightning are still painted 2D worlds.
- Real-GPU frame rate is unmeasured.
- The Grand Finale has not started.

## Performance pass (creatures + Pip, dragons untouched)

Measured, not guessed (headless Chrome; GPU numbers from three.js renderer.info):

| Scene | Before | After |
|---|---|---|
| Nature awakening (forest + unicorn) | 864k triangles / 149 draw calls per frame | 513k / 139 |
| Lightning wolf | 9k / 48 | unchanged (already light) |
| Ice fox | 14k / 67 | unchanged; frost-crack glow no longer uses per-stroke shadow blur |
| Pip (2D draw) | 0.71 ms/frame | 2 per-frame shadow-blur passes removed (mode gem, Guide halo) |

Changes: only pines and the fallen trunk cast shadows (roots, stumps, rocks no longer
redrawn in the shadow pass); forest undergrowth counts reduced ~35 %; the hand-bloom
flower pool draws only flowers that have bloomed. Dragons were not changed.
The procedural alicorn is committed but OFF by default (open the site with ?alicorn).
Not measurable here: real-GPU frame rate on the user's laptop.
