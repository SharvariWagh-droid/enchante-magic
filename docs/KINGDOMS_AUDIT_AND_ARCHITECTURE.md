# ENCHANTÉ: Phase 0 audit, safety checkpoint and kingdom architecture

Date: 20 Dec 2026 · branch `kingdoms` (from `phase7-cinematic` @ 6f193ce)

## 1. Safety checkpoint

| What | Where |
|---|---|
| Checkpoint tag (state before any kingdom work) | `checkpoint-pre-kingdoms` = `6f193ce` |
| Previous work branch, untouched | `phase7-cinematic` (also on GitHub) |
| Implementation branch | `kingdoms` |
| Force-pushes | none; nothing deleted |

To go back to the old version at any time:

```bash
git checkout phase7-cinematic
```

## 2. Baseline (before the kingdoms)

- `tsc -b`: clean · `eslint .`: clean · `vitest`: **20 files, 129 tests pass** · `npm run build`: OK.
- Headless browser (SwiftShader, no GPU) captures of all 10 worlds: no page errors.
- Performance cannot be measured meaningfully without a real GPU here: SwiftShader runs the show at 11–20 fps with a world on screen. Real-GPU numbers must come from the in-app perf meter on the target laptop (see section 7).

## 3. Feature inventory (all preserved)

| Area | Where | Notes |
|---|---|---|
| Spells (16 + Pip's Revenge) | `src/show/tricks.ts`, `src/show/tricks/*` | Garden: Flower Ritual, Living Flower, Enchanted Rose, Butterflies, Fireflies & Bubbles. Elements & Hearts: Elemental Magic (5 elements + Elemental Awakening), Heart Magic (lantern festival). Creatures: Dragon Egg (Shadow/Solar/Crystal/Venom), Never-Ending Hat (19 animals + phoenix + dragon), Ghost Behind You (+10 face filters), Shadow Puppets. Other Worlds: Pocket-Sized Universe (20 NASA/ESA/Webb photos), Snow Globe, Magical Mirror. Showtime: Vanishing, Grand Finale |
| Time Freeze | `ShowEngine` (clap or T key) | global, every spell |
| Pip | `src/show/fairy/*` | two modes (guide / mischievous), pranks (`prank`), bubble placement, guide coaching |
| Pip's voice | `public/voice/` | **2,429 recorded lines** (`manifest.json` has 2,429 entries; MP3, 48 MB), Kokoro TTS recorded offline, no API keys anywhere |
| Vision | `src/vision/*` (Web Worker) | MediaPipe hands, face, pose, selfie segmentation |
| Gestures | `src/gestures/*` | detectors + tests |
| Audio | `src/audio/*` | Web Audio SFX, ambient, mic (snap/clap) |
| UI | `src/components/*` | welcome, tutorial, settings, top bar, spell rail, instruction panel, perf meter, Pip bar |
| Show mode | `ShowDirector` | guided show (tested in `showDirector.test.ts`) |
| GPU layer | `src/gl/*` | three.js creatures, cinematic compositor (bloom, grade, atmosphere) |

## 4. Rendering pipeline (before → after)

Before: Canvas2D stage (camera → 2D painted world → your cut-out → effects → Pip) → optional GPU compositor (bloom, grade, mist).

After (this change), when a 3D kingdom is loaded:

```
WorldRenderer (three.js, linear HDR target, MSAA)          ← the kingdom: camera, PBR, HDR light, shadows, fog
   → tone mapped (ACES) onto the GL canvas
   + 2D stage laid over it (premultiplied alpha; its background is left clear;
     your small mirror image, hand effects, Pip, panel stay on top)
   + 3D creatures (unchanged)
   → bloom / light spill / grade / atmosphere (existing compositor)
```

When a kingdom is not loaded yet, fails to load, WebGL is lost or unavailable: the old painted 2D world is drawn exactly as before (automatic fallback; nothing to switch).

## 5. New modules

| File | Role |
|---|---|
| `src/world/worldHost.ts` | light API (no three.js): request a kingdom, readiness, the per-frame `KingdomFrame` |
| `src/world/Kingdom.ts` | kingdom interface, quality tiers, seeded layout RNG |
| `src/world/WorldRenderer.ts` | loads kingdoms lazily, renders into the compositor's HDR target, frees a kingdom 90 s after it was last seen, disposes on context loss |
| `src/world/kingdoms/shared.ts` | glTF parts, GPU-instanced vegetation with wind + growth shaders, GPU motes, PBR texture sets |
| `src/world/kingdoms/nature/NatureKingdom.ts` | the Ancient Forest |
| `src/gl/Compositor.ts` | + kingdom pass (HDR target, ACES, premultiplied stage over it) |
| `src/gl/GLLayer.ts` | + owns the WorldRenderer; forces the compositor on while a kingdom shows (any tier) |
| `src/show/ShowEngine.ts` | stage canvas has alpha; preloads the kingdom you are likely to awaken; clears the stage background while a kingdom is drawn |
| `src/show/awakening/*` | Awakening describes the kingdom frame (phase, time, palm); painted scenery fades out as the kingdom fades in |

Spell logic, gestures, Pip, voice, audio and UI are not changed.

## 6. Asset pipeline (what is actually available)

| Need | Source | Status |
|---|---|---|
| Environments (sky, light, plants, rocks, bark, ground) | Poly Haven, CC0 (downloaded from here) | **used**: Nature kingdom, 11 MB |
| More environments (snow, ice, volcanic, coast, storm) | Poly Haven / ambientCG, CC0 | available, not yet downloaded |
| Rigged, animated creatures | Sketchfab (CC BY originals only; game rips excluded) or paid stores | **blocked**: downloads need your Sketchfab account; the token was declined. You can download the `.glb` yourself and add it to the project |
| Painted concept art / backplates | image generation | **not available** to me here |
| Pinterest references | — | not in the repository; please re-upload |

## 7. Measured cost (Nature kingdom, from `renderer.info`)

| Quality | Draw calls | Triangles / frame |
|---|---|---|
| High | 61 | ~714k (incl. shadow pass) |
| Medium | 61 | ~590k |
| Low | 61 | ~437k (measured before the tier fix; lower now) |

Assets: 11 MB, loaded once, only when Elemental Magic is used. Frame rate on a real GPU is **not measured yet**. Test on the laptop: Settings → show the perf meter, then cast Nature (5 fingers) and do the awakening movement.

## 8. Deletion candidates (NOTHING deleted; approval needed)

| Candidate | Purpose | Referenced by | Evidence |
|---|---|---|---|
| `gallery.html`, `legends.html`, `pip.html`, `wand.html` + `dev/*.ts` | developer preview pages | dev server only (not in the Vite build) | not in `vite.config.ts` inputs; useful for testing, recommend KEEP |
| `PROJECT_PROGRESS.md` | old progress log (last edit: Phase 6) | nothing | superseded by `ENCHANTE_DEVELOPMENT_PROGRESS.md` |
| `docs/TRANSFORMATION_PLAN.md` | the R0–R9 plan | nothing | superseded by this document for the kingdom work; recommend KEEP as history |
| painted world scenes `src/show/awakening/*Scene.ts` (2D parts) | 2D worlds | Awakening | still the fallback while a kingdom loads and on failure: **must stay** until every kingdom is verified on real hardware |

## 9. Status of the five kingdoms (honest)

| Kingdom | Environment | Creature |
|---|---|---|
| Nature | **3D, real scanned assets** (this change) | interim: the existing procedural spirit unicorn. A real rigged model is still needed |
| Fire | painted 2D (unchanged) | procedural dragon (unchanged) |
| Ice | painted 2D (unchanged) | procedural fox (unchanged) |
| Water | painted 2D (unchanged) | procedural serpent (unchanged) |
| Lightning | painted 2D (unchanged) | procedural wolf (unchanged) |

No kingdom is "complete" until its creature is a real model with authored animation.
