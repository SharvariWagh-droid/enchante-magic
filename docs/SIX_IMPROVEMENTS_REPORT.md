# Six improvements + performance: delivery report

Branch `six-improvements` (from `ux-transform`). Every item below was run in a
browser (Chromium, CPU-only software rendering: SwiftShader, no GPU) with
synthetic camera feeds and the engine's `?debug` hooks. **Nothing here was
tried with a real webcam or a real GPU**; see "How to test on your machine".

## What was implemented

| # | Item | Commit |
|---|------|--------|
| P1 | Spellbook drawer (left, key B), spell-guide drawer (right, key J), no bottom dock; overlays on screens ≤ 900 px; state remembered | 8b50f6d |
| P5 | Spell-switch lag: measured (long tasks per switch), shaders pre-compiled, Elements' 3D kept alive, Mirror frame painted in idle time | 2471868 |
| P4 | Korean finger hearts, per hand; colour by height (pink low, red/pink middle, purple high, ~30 % surprise colours) | a15ec55 |
| P2 | Firefly Bubbles: fireflies follow both open palms and hop between them; palms up and apart → one great iridescent bubble; a fingertip pops it; Pip's surprises (flowers, hearts, party popper, confetti, butterflies, stars, prank) with variety and cooldowns | 5f0014d |
| P3 | Five kingdoms, five different creatures (below) | 8b4c9be … 0f29497 |
| P6 | The Never-Ending Hat rescue story | 2c222c8 |
| P7 | Performance meter: spikes, GPU draws/triangles, loads, switch timing | 13716e2 |

### The five kingdoms

| Kingdom | Creature | What it does | Setting |
|---------|----------|--------------|---------|
| Fire | **IGNARA**, volcano phoenix (new `inferno` palette on the 3D phoenix) | rises from the vortex, loops the volcano, cries in rings of fire, sweeps over you, leaves | volcano (kept) |
| Ice | **NIVARA**, ice wolf (new 3D `icewolf`) | steps out of the crystal, walks leaving rime crystals in her prints, howls (aurora flares), steps closer, lopes away | frozen night, aurora, snowy mountains |
| Water | **NERATHYS**, sea dragon (kept) | swims a circle around you, torrent | new bioluminescent deep: plankton, jellyfish, glowing kelp and coral |
| Lightning | **KAELUM**, storm griffin (new 3D `griffin`: lion body, eagle head, hooked beak, feathered wings) | loops, rears and screams, dives with lightning, leaves | violet storm, floating sky-temple ruins |
| Nature | **SYLVARA**, moss-crowned deer (new 3D `sylvan`, a redesign, not a recolour) | walks in, bows, watches your hand, leaves | the 3D forest (kept) |

SYLVARA: russet-chestnut coat with fine cream dapples, cream belly and rump,
warm sun-lit sheen (no green inner glow, no gold filigree), living antlers of
bark and moss with leaves, white blossoms and amber seed-lights, an ivy garland,
no wings. The previous guardian is kept: `?aurelia`.

### The hat rescue story

Animals (as before) → the misfire → the **phoenix** (design unchanged): the
animals jump, huddle, crouch and tremble with a "!" → Pip's trick: her sparkles
spiral round it and it melts into distant lights → Pip comforts them and they
play → later the **dragon** (design unchanged): the animals run and hide at the
edges, peeking in → Pip's trick, lights, comfort, play → three more animals →
the story starts again.

## Files

New: `src/gestures/detectors/FingerHeartDetector.ts`, `src/show/heart/fingerHearts.ts`,
`src/show/fireflies/popSurprises.ts`, `src/core/perfMarks.ts`,
`tests/fingerHeart.test.ts`, `tests/popSurprises.test.ts`.

Main changes: `TrickRail.tsx`, `ShowScreen.tsx`, `TopBar.tsx`, `InstructionPanel.tsx`,
`PerfMeter.tsx`, `realm.css`; `GestureEngine.ts`, `HeartTrick.ts`, `FireflyTrick.ts`,
`HatTrick.ts`, `hat/creatures.ts` (charm/fade only); `awakening/{fire,ice,water,lightning,nature}Scene.ts`;
`gl/beast/BeastGL.ts` (icewolf, griffin), `gl/phoenix/PhoenixGL.ts` (inferno palette),
`world/creatures/alicorn/{Alicorn,shaders}.ts`, `reindeer/{anatomy,antlers}.ts`,
`world/worldHost.ts`, `gl/GLLayer.ts`, `gl/glHost.ts`, `ShowEngine.ts`, `fairy/personality.ts`.

No files deleted.

## Preserved

All spells, gestures, Pip's personality and existing voice lines, wand, camera,
settings, tutorials, the hat phoenix and hat dragon designs, the 3D dragon egg,
the old guardian (`?aurelia`), sound effects. The old frost dragon and
thunderbird are no longer in a kingdom; their code is still there.

## Tests (run on this branch)

- Unit tests: **162 / 162 pass** (27 new: finger hearts 21, pop surprises 6).
- Typecheck and lint: clean. Production build: succeeds (chunk-size warning only, as before).
- Browser runs, no page errors in any of them:
  - functional checks 19/19;
  - drawers at 1440, 1024 and 390 px, no horizontal scroll;
  - finger hearts, left, right and both (debug spawn plus the detector's unit tests);
  - Firefly Bubbles: follow, great bubble, pop with surprise, repeated three times (simulated hands);
  - each kingdom's full sequence, rendered frame by frame;
  - the hat story twice through, with the animals' fear and hiding states checked each step;
  - 48 spell switches: heap 30 → 22 MB, GPU geometries back to 1 (no leak seen);
  - Low quality keeps every creature (the deer at 356k triangles vs 627k on High).

## Performance (measured, CPU-only software rendering, 1280×800, production build)

| | Before | After |
|---|---|---|
| Most spells | ~59–60 fps | 45–60 fps (Shadow Puppets 45; others 54–60) |
| Elements (casting) | ~26 fps | 24.7 fps (cost is software GPU readback, unchanged) |
| Mirror, first entry | 164 ms long task | 0 ms (20 ms switch) |
| Spell switch (all spells) | long tasks on Mirror / Elements | 20–100 ms to first full frame, no long tasks |
| Kingdoms (Auto → Low, 70 % res) | nature ~14.5 fps | 23–31 fps |

These "before" numbers come from earlier sessions under similar but not
identical conditions, so treat the comparison as indicative only. A CPU
profile of the slowest kingdom (fire) showed 74 % in native rendering and 15 %
in canvas compositing, while frame logic took 0.3 ms. On a real GPU these
numbers will be different and should be much better, but **that has not been
measured**: open the meter (key **P**) on your machine to see real values.

## Known limitations

- Finger hearts, palms-up bubbles and fingertip pops are verified with synthetic
  landmarks and unit tests only; they need a real camera test.
- New Pip lines (kingdoms, fireflies, hat story) are caption-only: no voice
  recording yet.
- The hat story assumes animals are on stage; if none are, only Pip reacts.
- Kingdom creatures were judged from rendered frames; their motion on a real
  GPU at 60 fps has not been seen.

## How to test on your machine

```
git pull
npm run build
npm run preview        # http://localhost:4173
```

- **Finger hearts:** Heart Magic (5). Cross thumb and index, other fingers folded, one hand at a time.
- **Fireflies:** Firefly Bubbles (L). Both palms open toward the camera, then turn both palms up and spread your hands. Poke the giant bubble with one fingertip.
- **Kingdoms:** Elemental Magic (6). Each element's secret gesture is on its card in the guide.
- **Hat:** Never-Ending Hat (8). Open right palm, circle with your index finger for the wand, then quick swings: 3 animals, a misfire, the phoenix, the dragon.
- **Meter:** P.
