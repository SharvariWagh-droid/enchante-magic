# ENCHANTÉ: Cinematic Transformation — Audit, Architecture and Asset Strategy

**Status: proposal. No code has been changed.**

- Branch: `phase7-cinematic`, HEAD `0f66f84`. The working tree is clean and matches GitHub.
- Date: 20 December 2026.

---

## 0. Honest answers first

### 0.1 Tools and sources I can and cannot reach

| Tool or source | Available? | What it means |
|---|---|---|
| **Image-generation tool** | **No.** None exists in this session. | I cannot generate painted artwork, concept art or textures from prompts. I will not claim to. |
| **Pinterest** | **No.** The network blocks it. Pinterest images are also copyrighted. | I can only study reference images that you upload into the chat. **No images were attached to this message.** The 9 + 7 images from earlier sessions are not stored in the repository (only `docs/reference/pip-reference.webp` is). Please re-upload the ones you want as the direction. |
| **Sketchfab** (CC-BY rigged and animated creature models) | Blocked by the network. Downloads also need a logged-in Sketchfab account. | You would download the chosen models yourself (free account), or allow the host and give me a download token. Every model must be checked for its licence. |
| **Poly Haven** (CC0 HDR skies, PBR textures) | Blocked. | It is one click to allow (the card I am showing you). |
| **ambientCG** (CC0 PBR textures) | Blocked. | Same. |
| **NASA Image Library** (public domain) | **Yes.** | Space, nebula, aurora and earth photos for celestial backdrops. |
| **three.js add-ons** (glTF/KTX2/Draco loaders, HDR loaders, EffectComposer, UnrealBloom, SMAA, LUT, GTAO, film, transition passes) | **Yes.** They are already inside the installed `three` package. | The whole cinematic pipeline needs **no new dependencies**. |
| **npm registry** | Yes. | Only if something is truly missing. |
| **Headless Chrome for testing** | Yes, with a software GPU. | I can check correctness and take screenshots. I cannot measure your laptop's speed. |

### 0.2 Discrepancies with your brief (please confirm)

- **"All 17 existing spells".** There are **16** spells today. Two others were removed earlier on your own instructions:
  - **Paint the Air**: removed in P8 (commit `805563d`), after "remove paint in air".
  - **Magic Portal**: removed in P6 (commit `eb1c344`), after "remove magic portal".
- **"Time Freeze".** It was **removed in P10** (commit `8bf9983`) after your message "remove time froze".
  - It can be restored from git history: the clap detection, the T key, the freeze look and Pip's lines.
  - **I will not restore anything you removed unless you say so.**
- **Grand Finale.** I understand it is reserved. The existing Finale spell stays exactly as it is until the final phase.

### 0.3 What quality is realistic

ENCHANTÉ runs in a browser, on an ordinary laptop, while MediaPipe tracks hands, body and face in real time. That gives a rendering budget of roughly **6–10 ms per frame on the GPU**.

**Achievable**
- High-end *mobile/console-game* fantasy quality:
  - Rigged, animated creature models with PBR materials.
  - Bloom and HDR lighting.
  - Volumetric-looking fire, refraction, crystalline ice and GPU particles.
  - Magic light spilling onto the user.
  - A consistent cinematic colour grade.

**Not achievable in a browser in real time**
- Film CG: strand-by-strand fur, ray-traced light, fluid simulation.
- Fur, water and fire will be convincing *approximations* (shell/card fur, shader water, ray-marched flame), not film renders.

**The biggest limit is creature art.** I can write shaders, rigs and animation logic. I **cannot sculpt** a detailed dragon or fox model to the standard you want.

- Truly detailed creatures need ready-made rigged models: free CC-BY from Sketchfab, purchased, or commissioned.
- Without such models, the creatures stay procedural. They would be improved, but they would stay recognisably code-built.

**This is the decision that most affects the result.** See §4.

---

## 1. Audit summary (verified on 19–20 Dec)

### 1.1 Architecture as it is

- **Framework:** React 19 + Vite 7 + TypeScript strict. There is no router; App switches between `welcome` and `show`.
- **Engine:** `src/show/ShowEngine.ts` (1,671 lines) runs one loop.
  1. Vision runs in a Web Worker (`src/vision/*`, MediaPipe). Models: hands, pose, selfie segmentation, and face on demand. Rate is 18–30 Hz. It falls back from GPU to CPU and from local files to the CDN.
  2. Gestures (`src/gestures/*`).
  3. The 16 tricks in `src/show/tricks/*`. **Every trick updates every frame, even inactive ones.**
  4. Canvas2D render, in this order: camera → grade → behind-scenes → segmented person → effects → Pip/UI.
  5. A separate transparent three.js canvas (`src/gl/GLLayer.ts`) for the 3D modules. Some modules are stamped into the 2D canvas with `drawImage`.
- **3D modules:** `src/gl/*`.
  - All procedural: DragonGL, BabyDragonGL, PhoenixGL, BeastGL (wolf, fox, unicorn), FlowerGL, ButterflyGL, ElementGL.
  - **No model loader, no textures, no HDR, no post-processing, antialias off.**
- **Audio:**
  - Music and effects are synthesised in code (`src/audio/SoundEngine.ts`).
  - Pip has 2,429 recorded Kokoro voice clips (`public/voice`).
  - The microphone is used for snaps.
- **State:** `src/core/store.ts`, an external store, with settings in localStorage.

### 1.2 Features that must survive

The inventory is in the audit report and in §3 of the progress doc. In short:

- All 16 spells and their gesture logic.
- Elemental Awakening's 5 legends.
- Dragon Egg's 4 variants and the boop.
- The Rose thorn story, the Tiara, and the 10 face filters.
- Pip: Guide and Mischievous modes, Ask Pip, Pip's Revenge pranks, the voice and the demos.
- Show Mode.
- Settings, the Tutorial, keyboard shortcuts, the performance HUD, and `?debug` / `?cpu`.
- The phone layout.
- The privacy model: everything stays local.

### 1.3 Why it looks like a children's game today

- Four clashing art styles:
  - Photos.
  - Storybook 2D paintings (Pip, Tiara, Ghost filters, Rose castle).
  - Procedural shader 3D.
  - Emoji icons.
- **No shared lighting.** The magic never lights the user. There is no bloom, grade or atmosphere tying the layers together.
- **Code-built creatures.** No sculpted shapes, no skeletal animation. Creatures move along flat screen paths.
- **A dashboard layout.** A 16-item rail, an 11-button top bar and an instruction panel squeeze a small camera stage.
- **A children's palette and content.** Pink, lavender and purple. Bunny Ears, Chubby Cheeks, a cute baby dragon, bouncing photo animals.

---

## 2. Proposed architecture

### 2.1 One cinematic compositor (the biggest single upgrade)

The three.js layer becomes the place where the **final picture is assembled**. Today the 2D canvas draws everything with a 3D canvas floating above it. In the new design, one WebGL frame does this:

```
camera video ──► VideoTexture ─┐
selfie mask  ──► mask texture ─┤
                               ▼
  [environment / backdrop layer]  (HDR sky, painted/NASA world, fog, light shafts)
  [person layer]  camera pixels where the mask says "person", relit by magic light
  [creatures + effects]  glTF / procedural 3D, GPU particles, volumetric fire
  [existing Canvas2D effects]  uploaded as a texture (fallback and not-yet-ported spells)
                               ▼
  post-processing: HDR bloom → heat-distortion → colour grade (LUT) → vignette, grain → SMAA
```

- **Magic lights the user.** Each effect publishes a few light sources: position, colour, intensity. The person layer is lit by them, using the segmentation mask and screen-space normals estimated from the mask edge, plus rim light. Fire makes your face glow orange; ice turns you blue-white. This is the cue that the magic is "happening around you".
- **Depth.** Creatures can pass behind and in front of the user, using the mask as an occluder. Hand size gives a depth estimate.
- **One grade for everything.** Photos, 2D art and 3D share the same tone mapping and LUT. Mismatched styles stop looking pasted together.
- **No functionality is lost.** The existing Canvas2D renderer keeps working as a layer and as the **fallback** when WebGL is missing or the quality tier is low. Spells are ported one at a time.
- **Built from three.js examples only:** EffectComposer, UnrealBloomPass, ShaderPass, LUTPass, SMAAPass, OutputPass. No new dependency.

### 2.2 Asset pipeline

- `src/gl/assets/AssetManager.ts`:
  - Lazy, per-spell loading (dynamic import plus fetch).
  - GLTFLoader with KTX2 (Basis) textures and Draco/Meshopt geometry. The decoders are copied from `three/examples/jsm/libs` by the existing `prepare-assets` script.
  - Reference counting and **guaranteed disposal** of geometries, materials and textures when a spell ends.
- `public/assets/<spell>/…` holds the files, plus **`public/assets/LICENSES.json`**: source URL, author, licence and changes for every file.
- **An in-app "Credits" panel** is generated from that manifest. It also fixes the missing CC-BY credit for the hat photos.
- **Quality tiers:**
  - High: bloom at full resolution, 2K textures, full particles.
  - Medium: half-resolution bloom, 1K textures.
  - Low: no bloom, procedural fallbacks, the existing 2D.
- The existing adaptive "Auto" logic picks the tier.

### 2.3 Creature system

- `CreatureRig`: a glTF skinned mesh with an AnimationMixer (idle, fly, roar, breathe-fire clips). Procedural layers sit on top:
  - The head looks at your hand or face.
  - Breathing, blinking and jaw from code.
  - Tail and neck secondary motion through spring chains.
  - Wing-beat speed tied to the flight path.
- **Element skins** inject shader code into the model's PBR material (`onBeforeCompile`):
  - Glowing lava cracks.
  - Frosted subsurface ice.
  - A water body with refraction and caustics.
  - Storm-crystal veins.

  One good model can therefore serve several identities. The dragon, for example, could be fire, sea or storm, with different horns and fins.
- **Flight in 3D space**, not along flat screen paths: approach, circle behind you (masked), land, roar toward the camera.
- **Fallback:** if a model is missing, or on the low tier, the current procedural creature runs. Nothing breaks.

### 2.4 Effects system

- `GpuParticles`: instanced, with curl-noise motion and soft depth fade, and a budget per tier. Used for embers, snow, pollen, spray and sparks.
- **Fire.** Keep and upgrade the ray-marched flame. Add:
  - Smoke that darkens.
  - A heat-distortion pass.
  - Emitted light (§2.1).
- **Ice.** Faceted crystal meshes with refraction of the camera, plus a frost-spread shader on screen edges and surfaces, plus a snowstorm.
- **Water.** Refracting surfaces, caustics, light rays, bubbles and splash particles.
- **Nature.** Growing vines (spline growth), instanced foliage reacting to wind, bioluminescent flowers (existing FlowerGL with emissive), floating pollen.
- **Light.** Volumetric god rays (radial-blur pass), an aurora ribbon shader, star fields from NASA plates, portal rings.
- **Leak protection.** Every effect registers with the spell's scope and is disposed when the spell ends.

### 2.5 Interface redesign

- **Full-bleed stage.** The camera fills the window. The spell rail and instruction panel become **collapsible overlays** ("grimoire" drawer, slim spell ring), hidden while a spell plays.
- **New design tokens:**
  - Midnight blue `#0a1024`, obsidian `#07070b`, royal purple `#3b1f6b`.
  - Antique gold `#b8954a`, moonlit silver `#c9d1dc`, emerald `#1f7a5a`, sapphire `#1e4fa3`.
  - Pink and lavender are removed.
- **Typography.** Keep Cinzel for titles and Cormorant Garamond for body text, both licensed under the OFL. Possibly add an OFL display face via @fontsource, after you see samples.
- **Decoration** is drawn as SVG/CSS ornaments: thin gold filigree borders, engraved dividers. No emoji anywhere in the interface.
- **Every screen gets the same language:** welcome, loading, the spell intro card ("creature introduction"), notifications, settings, the tutorial, and Pip's speech.
- **Pip.** Today she is a cartoon fairy. The proposal is an **ethereal light-being**: a slender silhouette of light with translucent wings, rendered in the same shader style as the effects.
  - Her voice, lines and modes are unchanged.
  - The cartoon art stays available behind a setting if you want it.

### 2.6 Performance and safety

- Inactive tricks stop updating every frame. The trick's state is kept.
- The tricks become code-split, so the 1.1 MB main file shrinks.
- Every WebGL scene is disposed when its spell changes, and context loss is handled.
- The camera track is stopped on exit.
- A per-tier frame budget is checked by the performance HUD (P key).
- **Phase 0 asks you to record one baseline on your laptop**, because I cannot measure it here.

---

## 3. Phased implementation plan

Each phase is small, tested headless and committed on `phase7-cinematic`. The progress doc is updated each time.

| Phase | Work | What you will see | Depends on |
|---|---|---|---|
| **R0 Foundations** | AssetManager, licence manifest, in-app Credits, quality tiers, inactive-trick sleep, code splitting, bug fixes (tutorial keys, dragon tips, phone top bar) | Same look, faster start, credits shown | nothing |
| **R1 Cinematic compositor** | §2.1: video and mask in WebGL, bloom, grade/LUT, grain, vignette, heat distortion, magic relighting the user | **Every spell at once** gains film-style light; fire lights your face | R0 |
| **R2 Design system and shell** | New tokens, full-bleed stage, grimoire overlays, welcome, loading, intro cards, settings, notifications, tutorial | The site stops looking like a dashboard | R0 (parallel to R1) |
| **R3 Environments** | HDR skies and atmosphere per world (Poly Haven CC0 / NASA), fog, god rays, aurora | Deep backdrops instead of flat photos | R1; hosts allowed |
| **R4 Elements** | Fire, ice, water, nature and lightning rebuilt on the new pipeline (§2.4) | Element casting at a new standard | R1 |
| **R5 Creatures** | CreatureRig, glTF dragons (fire, sea, storm skins), phoenix, nine-tailed fox, unicorn, baby dragons; procedural fallbacks kept | Living creatures with real anatomy and animation | **models (see §4)** |
| **R6 Garden** | Flowers, Rose, Butterflies, Fireflies, Tiara on the new look | Organic, luminous garden | R1 |
| **R7 Pip** | Ethereal light-being Pip, restyled speech and pranks | Mysterious guide, not a cartoon | R2 |
| **R8 Remaining spells** | Hat (photo animals replaced by summoned spirit or 3D creatures), Ghost filters restyled, Universe, Mirror, Snow Globe, Shadows, Vanish | One coherent universe | R1–R5 |
| **R9 Grand Finale** | **Reserved.** Your new concept, from the last two references | | everything |

**Effort, honestly:**
- R0–R2 are several working sessions.
- R4–R8 are larger.
- R5 depends on the models arriving.
- I will report each phase with screenshots and videos. Laptop performance needs your test.

---

## 4. Asset strategy: concrete options

| Need | Best legal source | Licence | Who downloads |
|---|---|---|---|
| HDR skies and environment light (night forest, moonlit, volcanic, icy) | Poly Haven | CC0 | Me, once you allow the hosts |
| PBR textures (rock, ice, bark, moss, lava, scales as detail maps) | ambientCG, Poly Haven | CC0 | Me, once allowed |
| Space, nebula, aurora plates | NASA Image Library | Public domain | Me (already reachable) |
| **Rigged, animated dragon(s), phoenix, fox, unicorn, sea serpent** | Sketchfab (filter: downloadable, CC-BY, animated), or paid stores (CGTrader, Fab/Unreal Marketplace, TurboSquid), or a commission | CC-BY (credit required), or a paid licence that allows web use | **You**: a login is needed, and some cost money. I will send a shortlist with the exact search filters and what to check (rig, animations, polygon count < 50k, licence). |
| Flame, smoke and magic flipbooks | Baked by me procedurally (offline noise simulation in a Node script) | Original | Me |
| Ornaments, borders, icons | Drawn by me as SVG | Original | Me |
| Painted backgrounds and concept art | **No generator here.** Options: NASA/Poly Haven photography plus 3D scenes (my default), or images you generate yourself in an image tool and upload (you then hold the rights) | — | You, optionally |
| Recorded music and ambience (optional) | Freesound CC0, Sonniss GDC free bundle | CC0 / royalty-free | You (login), optional; synth stays otherwise |

**Without new creature models:** I continue with the procedural creatures, adding the compositor, lighting and better anatomy.

- They will look much better in context.
- They will not reach "detailed scales, individual feathers, real anatomy".
- I am stating this plainly so the expectation is right.

---

## 5. Decisions I need from you

1. **Approve this architecture and the phase order.** R0 and R1 start first and need nothing from you.
2. **Allow the CC0 asset hosts** (Poly Haven, ambientCG, Sketchfab). The card is shown next to this message.
3. **Creature models.** Will you download CC-BY models from Sketchfab, or buy them, if I send a shortlist? Or should I continue procedural-only?
4. **Re-upload your reference images**, the ones that define the direction.
5. **Time Freeze and Paint the Air.** Restore them or not? Both were removed at your request. "17 spells" would mean restoring one of them.
6. **Pip:** ethereal light-being (recommended), or a refined version of the current fairy?
