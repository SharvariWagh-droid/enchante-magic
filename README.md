# ENCHANTÉ — The Art of Living Magic

A real-time, gesture-controlled fantasy magic show that runs in your browser.
Your webcam watches your hands and body (Google MediaPipe, running locally —
no video ever leaves your computer) and turns gestures into spells. At its
heart is one continuous performance, the **Enchanted Flower Ritual**:
- conjure a royal golden wand;
- summon a flower bud;
- transform it through 12 species;
- bloom it with a twirl of the wand;
- crown yourself with a tiara of petals.

Around it: a vanishing spell that burns you away into flame, elemental magic,
butterflies, a portal, a floral heart and a grand finale.

**Phase 2 (The Living Fantasy Universe)** adds:
- **Pip**, a mischievous fairy companion who reacts to everything you do (or a quiet guide, if you prefer);
- **The Living Flower**: grow a flower from an invisible seed between your palms;
- **The Never-Ending Hat**: 19 animals, a staged failure, a Phoenix and a Dragon;
- **The Ghost Behind You**: Pip tricks you into turning around, and a ghost gives you one of 10 face filters;
- a 3D **royal floral tiara** fitted to your face;
- cinematic **elements** with a hand aura, frost, splashes, roots and a charged lightning strike;
- a live **performance meter** (`P`).

---

## 1. What you need

| | |
|---|---|
| **Operating system** | Windows 10 or 11 (64-bit). macOS and Linux work the same way. |
| **Node.js** | **20.19 or newer, or 22.12 or newer.** Recommended: **Node.js 22 LTS** (see `.nvmrc`). Older versions are refused with a clear message, because the build tool (Vite 7) needs them. npm 10+ comes with Node. |
| **Browser** | Latest **Google Chrome** or **Microsoft Edge** (recommended). Firefox works but is slower. |
| **Webcam** | Built-in or USB. |
| **Microphone** | Optional. Only used for snap/clap sounds, and only asked for when you pick *Vanishing Spell* or *Royal Tiara*. |
| **Internet** | Needed the first time: `npm install` downloads the packages (~150 MB) and the first `npm run dev` downloads the three MediaPipe models (~15 MB). After that it runs offline. |
| **Environment variables / API keys** | **None.** The project needs no `.env` file and no keys, so there is no `.env.example`. |

---

## 2. Windows setup, step by step

### Step 1 — Install Node.js (once)

**Option A (easiest):**
1. Go to <https://nodejs.org> and download the **LTS** installer (version 22.x).
2. Run the `.msi` file and keep the default options.
3. You don't need the "Tools for native modules" checkbox.

**Option B (from a terminal):**

```powershell
winget install OpenJS.NodeJS.LTS
```

Then **close and reopen** your terminal so it finds Node.

Check the installation:

```powershell
node -v
```

```powershell
npm -v
```

You should see `v22.x.x` (or at least `v20.19.0`) and `10.x.x`.

### Step 2 — Put the project in a simple folder

Unzip `enchante.zip` (right-click → *Extract All…*) to a short path such as:

```
C:\Projects\enchante
```

Tip: avoid folders synced by OneDrive (often your Desktop and Documents). Syncing
thousands of `node_modules` files makes installs slow and can lock files.

If you cloned from GitHub instead:

```powershell
git clone https://github.com/SharvariWagh-droid/enchante-magic.git C:\Projects\enchante
```

### Step 3 — Open a terminal in the project folder

- **Windows Terminal / PowerShell:** open the folder in File Explorer, right-click an empty area → *Open in Terminal*.
- **Command Prompt:** click the File Explorer address bar, type `cmd`, press Enter.
- **VS Code:** *File → Open Folder…*, then *Terminal → New Terminal*.

Or navigate there yourself:

```powershell
cd C:\Projects\enchante
```

### Step 4 — Install the dependencies (once)

```powershell
npm ci
```

`npm ci` installs exactly the versions in `package-lock.json`, so you get what
was tested. (`npm install` also works.)

### Step 5 — Start ENCHANTÉ

```powershell
npm run dev
```

The first run copies the MediaPipe runtime and downloads the models into
`public\`. Then you'll see:

```
  VITE v7.x  ready in … ms
  ➜  Local:   http://localhost:5173/
```

### Step 6 — Open it

1. Open **<http://localhost:5173>** in Chrome or Edge.
2. Click **ENTER MY WORLD** and choose **Allow** for the camera.

To stop the server, click the terminal and press **Ctrl + C**.
Next time you only need steps 3, 5 and 6.

### Windows troubleshooting

| Problem | Fix |
|---|---|
| `npm : File ...\npm.ps1 cannot be loaded because running scripts is disabled on this system` (PowerShell) | Use **Command Prompt** instead. Or allow local scripts once for your user: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, then answer **Y**. |
| `'node' is not recognized…` | Node isn't installed, or the terminal was open during installation. Close all terminals and open a new one. |
| `npm error engine Unsupported engine` / `EBADENGINE` | Your Node is too old. Install Node 22 LTS (step 1). |
| The camera is "blocked" or "not found" | Windows **Settings → Privacy & security → Camera**: turn on *Camera access* and *Let apps access your camera*, and also *Let desktop apps access your camera*. In Chrome, click the camera icon in the address bar → *Allow*. |
| The camera is "in use by another app" | Close Teams, Zoom, Skype, OBS, or the Windows Camera app, then click *Try again*. |
| Microphone not working (snap/clap sounds) | **Settings → Privacy & security → Microphone**, same switches as for the camera. Without a mic, choose *Fist flick* in ⚙ Settings. |
| `Port 5173 is in use` | Vite picks the next free port automatically. Open the address printed in the terminal (e.g. `http://localhost:5174`). |
| Model download failed during `npm run dev` | Not fatal: the app loads the models from Google's CDN instead. To retry the download later: `npm run prepare-assets`. |
| Very low frame rate | Set **Effects: Low** in the top bar. Plug in the laptop (battery saver throttles the GPU). In Chrome, turn on *Settings → System → Use graphics acceleration when available*. |
| Windows Defender slows `npm ci` | Normal on the first install. It is only slow once. |

### Opening it from another device

Browsers only allow the camera on `https://` pages or on `localhost`. A phone
opening `http://<your-laptop-ip>:5173` will not get camera access unless you
set up HTTPS. Use the laptop itself.

### A production build (optional)

```powershell
npm run build
```

```powershell
npm run preview
```

`preview` serves the optimised `dist\` folder at <http://localhost:4173>.
`dist\` can be hosted on any static host that serves HTTPS.

### Other commands

```powershell
npm test
```

```powershell
npm run typecheck
```

```powershell
npm run lint
```

These run the unit tests for the gesture recognisers (Vitest), the TypeScript
strict check and ESLint.

---

## 3. The spells and their gestures

Pick a spell in the left rail (or press its key). **Only the selected spell
listens for gestures**, and inside the ritual **only the current stage
listens**, so nothing fires by accident. The panel shows the stages, which
hand to use, an animated example, the live status and what the camera sees.

### 1 · Enchanted Flower Ritual (one continuous performance)

| Stage | You do | Magic |
|---|---|---|
| **1 Summon Wand** | Left palm toward the camera, extend the left **index finger** and **draw a circle** about the size of your face. | A glowing trail follows your fingertip, then a golden burst, and an ornate royal wand materialises in your **left** hand and follows it. The wand has engraved gold, floral filigree, gems and an amethyst crystal tip. |
| **2 Summon Flower** | **Open your right palm** to the camera and hold it for a moment. | A realistic **closed bud** appears above your palm, with pollen and sparkles, and follows your open hand. |
| **3 Transform Flower** | **Sweep the wand's glowing tip across the bud**, side to side. | A flash, and the flower changes species. Each sweep moves to the next of 12: red, pink and white rose; pink, white and stargazer lily; tulip; lotus; orchid; peony; sunflower; lavender. |
| **4 Bloom Flower** | **Point the wand at the flower and twirl your wrist** (rotate the wand). | The flower opens **gradually, as you twirl**, in its own way: roses layer by layer, lilies with long recurving petals, the tulip into a cup, the lotus in tiers. |
| **5 Create Royal Tiara** | When fully bloomed, a **clap sound effect** plays. *It is only a sound and triggers nothing.* Then **bring both palms together** in front of you and **hold** briefly. | The flower bursts into petals that swirl around your head and form a **tiara** of roses, lilies, leaves and gold, anchored to your head as you move. |

**Reset (`R`)** starts the ritual again from stage 1. If the wand hand leaves
the camera for a moment, the wand fades out and returns with your hand.

### The other spells

| Key | Spell | Hand | Gesture → Magic |
|---|---|---|---|
| 2 | **Vanishing Spell** | Either | Stand still a moment so the stage learns the room (or press **Capture background** and step out of view for 3 s). **Snap your fingers**: flames, golden embers and petals travel outward from your silhouette as you burn away, until **nothing of you remains**. The real room stays, live. Snap again for a golden reverse reappearance. |
| 3 | **Butterflies** | Either | **Spread your fingers wide**: butterflies flutter from your fingertips. **Make a fist** to turn them into sparkles. |
| 4 | **Magic Portal** | Both | Bring both **open palms together**, hold, then **slowly pull them apart** to open a galaxy portal between them. |
| 5 | **Floral Heart** | Both | Index fingertips touching at the top and thumb tips touching at the bottom, then hold still. |
| 6 | **Elemental Magic** | Left chooses · Right casts | Hold up **1–5 fingers on your left hand** (1 Fire · 2 Ice · 3 Water · 4 Nature · 5 Lightning), then **open your right palm** to cast and move it to aim. A fist stops casting. The panel buttons also pick the element. |
| 7 | **The Living Flower** | Both | Hold an **invisible seed**: one palm facing **up** underneath, the other facing **down** above it, about a hand-width apart. A seed sprouts, grows a stem and leaves, and blooms. Move, turn, squeeze or stretch it with your hands. **Thrust both hands toward the camera** to release it: it bursts into a rain of petals. |
| 8 | **The Never-Ending Hat** | Right holds the hat · Left holds the wand | **Open your right palm**: a top hat appears on it. Summon the wand (left index circle), then **swing the wand quickly**: an animal jumps out. Swing again for more (19 animals). Swing 4 goes wrong on purpose; swing 5 brings the **Phoenix**, swing 6 the **Dragon**. |
| 9 | **The Ghost Behind You** | Your face, then a pinch | Look at the camera. Pip whispers that something is behind you. **Turn around** (face out of the picture, or far to the side), then turn back: **BOO!** A ghost gives you a face filter. **Pinch** thumb and index to change it (Big Eyes, Tiny Nose, Moustache, Bunny Ears, Cat Ears, Chubby Cheeks, Big Smile, Tiny Crown, Ghost Face, Alien). |
| F | **Grand Finale** | Both | Face visible, **raise both hands above your head** and hold. |

What each element looks like (both hands glow with an **aura** in the element's colours):
- **Fire:** tall layered flame tongues (white-hot core, orange body, red tips), rising embers, smoke and heat shimmer.
- **Ice:** faceted crystals growing in a fan, **frost ferns** spreading from your palm and frost creeping in from the stage edges, flakes and mist. It shatters and melts when you stop.
- **Water:** spiralling ribbons, droplets, ripples and **splashes** where the water lands.
- **Nature:** vines that unfurl leaves and flowers, **roots** digging down from your hand, and drifting petals.
- **Lightning:** a **charge** builds in your palm as a crackling orb (shown as progress). Strikes start at half charge; at full charge comes a triple **great strike** with a big flash.

### Pip, your fairy companion

Pip flies around the stage, cheers your successes, laughs at your failures,
pokes the screen, and tells you which hand to use when you get it wrong.
She is **scripted, not AI** (see `docs/AI_ASSISTANT.md`).
- **Click Pip**, the `Pip · …` badge or press `G` to switch between **Mischievous** and **Quiet Guide** (only speaks when asked).
- **Ask Pip** (or `A`) shows the current instruction and points at where to act.
- She keeps away from your hands and face.

### The royal tiara

At the end of the ritual the petals form a 3D circlet of pink roses, white
lilies, blush peonies, leaves, a gold band with pearls, filigree spires and
gems. It is fitted to your face (forehead, width, tilt and head turn): the far
side hides behind your head and the sides foreshorten as you turn.

### Snap alternatives (Settings ⚙)

Snaps are hard to see on camera: they last a few milliseconds and usually blur.
So the default mode, **Sound + hand**, combines two signals:
- the microphone hears a sharp click;
- your hand is in, or just left, the snap position (thumb pressed to middle finger).

If you don't want the microphone, or can't snap, choose:
- **Hand only**: press thumb to middle finger, then release quickly.
- **Fist flick**: hold a fist, then flick all your fingers open. This is the most reliable without sound.

For reappearing you can also choose **Both palms open**.

### Other settings

- **Wand hand / flower hand:** swap them, e.g. for left-handers.
- **Swap left / right:** use this if your camera already mirrors the picture.
- **Effects quality:**
  - **Auto (default):** measures frame time and steps between Low, Medium and High by itself.
  - **Low / Medium / High:** fixed levels.

### Keyboard

| Key | Action |
|---|---|
| `1`–`9`, `F` | Select a spell |
| `Space` | Pause / resume |
| `R` | Reset the scene (restarts the ritual) |
| `M` | Sound on / off |
| `H` | Replay the tutorial |
| `D` | Debug overlay: hand skeletons, head box, wand aim, FPS |
| `P` | Performance meter: fps, frame time, vision time per model, particles, memory |
| `G` | Pip: Mischievous / Quiet Guide |
| `A` | Ask Pip for help |

---

## 4. Manual webcam test instructions

These are the gestures I could **not** verify with a real person (see section 5).
Please try them in front of your own webcam.

**Setup:**
- Use even light from the front, not a bright window behind you.
- Stand about 1–1.5 m from the camera, with your hands inside the frame.
- Press `D` to see what the tracker sees. The panel's status box shows the camera, left hand, right hand (with detected shapes), the gesture, the spell, the species and the ritual stage.

| # | Check | Expected |
|---|---|---|
| 1 | Welcome screen | A midnight garden with floating petals, fireflies, butterflies, light rays and flowering vines. Music starts after your first click. **No camera prompt yet.** |
| 2 | ENTER MY WORLD | Camera prompt, then the loading animation, the show and the tutorial. Denying the camera shows a friendly *Try again*. |
| 3 | Hands | Show your right hand open: the status says Right: *open palm*. Raise your left index finger: Left: *pointing*. If left and right are swapped, use *Swap left / right*. |
| 4 | Ritual stage 1 | Left index finger, draw a face-sized circle in about 1–2 s. You should see a trail, a burst and the wand in your **left** hand, pointing along your index finger. Stage 2 is highlighted. |
| 5 | Ritual stage 2 | Open your right palm and hold it for about ½ s. A closed bud appears above it and follows the open palm. When the hand closes, the bud floats in place. |
| 6 | Ritual stage 3 | Sweep the wand tip across the bud, side to side: a flash and a new species, and the *Species* field updates. Repeat to step through all 12. |
| 7 | Ritual stage 4 | Hold the wand tip on the flower (a glow shows when you are aimed) and rotate your wrist back and forth. The bloom grows only while you twirl. A plain sweep without twisting should not bloom it. |
| 8 | Ritual stage 5 | At full bloom: a chime, then the **clap sound**. Check that the clap sound alone does **not** make a tiara. Then put both palms together and hold about ⅓ s: petal storm, then a tiara that follows your head. |
| 9 | False-trigger checks | Real claps and speech do nothing in the ritual. An open right palm in stage 1, or palms together in stages 1–4, do nothing. `R` resets everything. |
| 10 | Vanish | Press *Capture background* and step aside for 3 s, then come back. Snap (allow the mic), or use *Fist flick* mode. Flames run outward from your outline, then you are fully gone: **look for any faint outline. There should be none.** Move around while invisible. Snap again for the golden return. |
| 11 | Elements | Each of the 5 elements, by finger count and by the buttons. |
| 12 | Other spells and controls | Butterflies, portal, heart and finale each react only while selected. Also check pause, reset, sound, camera off/on, quality, fullscreen, help and exit (the camera light turns off). |
| 13 | Tablet | Portrait and landscape: no scrollbars; in portrait the instructions sit below the stage. |

**Phase 2 checks** (press `P` to watch the fps while you test):

| # | Check | Expected |
|---|---|---|
| 14 | Pip | She greets you, cheers each completed step, laughs on the Hat's failed swing. Use your **wrong hand** on a step (e.g. hold your left palm open for 2 s in ritual stage 2, which needs the right): she tells you the right hand. Click her: the badge turns teal (Quiet Guide) and she stops chatting; **Ask Pip** still answers. She should never sit on your face or hands for long. |
| 15 | Living Flower (`7`) | Right palm up under, left palm down above (then the other way round). A seed glows, then grows and blooms in about 6 s. Move, rotate and squeeze it. Thrust both hands quickly toward the camera: it flies out and bursts into a petal rain. **Report if palm-up/down is not recognised** (the status shows the palm directions). |
| 16 | Hat (`8`) | Open right palm → hat. Left index circle → wand. Quick wand flicks with a pause between: one animal per flick. Flick 4: smoke and a broken hat, Pip laughs. Flick 5: Phoenix repairs the hat. Flick 6: Dragon. **Report if slow swings count or fast ones don't.** |
| 17 | Ghost (`9`) | Face the camera; Pip whispers three lines. Turn fully around for 1–2 s and back: BOO, a filter appears on your face. Pinch to cycle filters; blink and smile (Big Eyes blinks, Moustache curls, Big Smile opens with your mouth). Also try turning your head far to the side instead of turning around. |
| 18 | Tiara | Finish the ritual. Tilt your head, turn left and right, walk closer and farther: the tiara stays on your forehead, the far side hides, and it does not jitter when you stand still. |
| 19 | Elements | Watch the aura on both hands. Ice: frost ferns from the palm. Lightning: hold the palm open; the orb charges, strikes start, then a big flash at full charge. Fire over a bright background keeps its shape. |
| 20 | Performance | With `P`, note the fps of each spell on your machine. The vision line shows the model times. |

---

## 5. What was verified, and how

**Automated in this project:**
- `npm run typecheck`, `npm run lint` and `npm run build` pass.
- `npm test`: 61 unit tests on synthetic hand landmarks, covering:
  - shape classification, handedness, mirroring, flicker hysteresis and occlusion grace;
  - wand summoning by circle, including that the other hand and other spells are ignored;
  - wand pose along the index finger, and wand fade-out when the hand leaves;
  - palms-together detection: approach, merged hands, hold time and cooldown;
  - the ritual's stage gating: each gesture fires only in its own stage, and loud sounds never crown;
  - the snap and portal detectors, the sound transient analyser and others;
  - command-API validation.

**End-to-end in headless Chromium with the real app and real MediaPipe models.**
The fake webcam was built from MediaPipe's public test photos (`scripts/e2e/`):
- **Ritual:**
  - A pointing hand drawing a circle summoned the wand in every run.
  - An open right palm summoned the bud.
  - A wand sweep transformed Red Rose → Pink Rose. This passed in 2 of 4 runs; the synthetic rotated hand is sometimes mislabelled.
  - A twirl bloomed the flower to 100%, after which the chime and clap SFX played and the stage moved to *crown*.
  - Two palms approaching each other (`palms.y4m`) created the tiara on a real portrait's head in 2 of 2 runs.
- **Vanish** (`scripts/e2e/vanish.mjs`), with a feed of an empty room and then a swaying person:
  - The flame dissolve, the vanished state and the golden reappearance were captured frame by frame.
  - **Ghost measurement:** while vanished, the pixels where the person stands differ from the live person by about 165 (0–255 scale) and from the true empty room by only about 12. This held for 6 s while the person moved. In other words, no trace of the person remains. When fully vanished, the person layer is not drawn at all.
  - A real fist → flick gesture triggered the vanish.
- **Elements:** all 5 cast from a real open palm, with no errors.
- **Command API:** the full ritual and the error cases ran through `engine.perform()`.
- **Responsive:** 7 viewports from 1920×1080 down to 768×1024 portrait. No page scrollbars, no controls off-screen and no errors.

**Not verifiable without a real person and a real webcam.** Please use section 4 for:
- real finger snaps and their sound;
- the feel of the wand circle, sweep and twirl at your speed;
- the tiara on a live moving head;
- the portal, heart and finale gestures;
- performance on your hardware.

### Phase 2 verification

- `npm test`: **76 unit tests** pass (adds palm orientation, fairy personality and face tracker tests). Type-check, lint and build pass.
- In headless Chromium, with the real app:
  - **Ghost:** the real FaceLandmarker on a photo feed (face for 9 s, empty for 3 s, face again): the whisper beats, the "away" detection, the BOO reveal and the filters all ran. All 10 filters, pinch cycling, Skip and Replay were checked on real face landmarks.
  - **Tiara:** fitted with the real face model on a real portrait, and with simulated faces: roll, turn and movement were followed, with 0 px jitter when still.
  - **Living Flower** and **Hat**: scripted hands through the real hand tracker and wand: growth, squeeze, release and petal rain; all 19 animals, the fail, Phoenix and Dragon.
  - **Elements:** all 5 cast from a real open palm, no errors.
  - **Responsive:** phone 390×844, tablet 820×1180, desktop 1440×900: no horizontal overflow.
- Not verifiable without you: real palm-up/down, thrust, swing speed, turning around, pinch, the tiara on a live head, and the wrong-hand / struggle hints. See checks 14–20.

**Phase 2 performance** (same CPU-only headless machine, High quality, every spell run with the real vision pipeline, `final_pass`):

| Spell | fps | render ms/frame |
|---|---|---|
| Ritual | 43.6 | 13.8 |
| Vanish | 55 | 4.9 |
| Butterflies | 59 | 5.6 |
| Portal | 60 | 3.8 |
| Heart | 60 | 3.8 |
| Elements | 32.7 | 8.3 |
| Living Flower | 55 | 7.6 |
| Hat | 57.6 | 4.0 |
| Ghost (face model 9–30 ms in the worker) | 57.1 | 4.2 |
| Finale | 57.6 | 4.6 |

JS heap about 16 MB. Elements per element: fire 26–30 (Phase 1: 20–24), ice 26, water 42, nature 55, lightning 37.
The face model runs only during the Ghost spell and while the tiara is on, so it never slows hand gestures.

### Measured performance (Phase 1)

Measured on the test machine: no GPU, software WebGL, MediaPipe on the CPU,
headless Chromium, 862×780 stage. `node scripts/e2e/perf.mjs <feed> <modes> 10`.
A normal laptop with a GPU will be considerably faster, especially in the
vision rate.

| Mode | Before this phase (render fps) | After: High | After: Low |
|---|---|---|---|
| Flower Ritual | 6.4–11.4 (all modes) | 41.5 | 41.2 |
| Vanish (visible / vanished) | ″ | 52 | 57 |
| Vanish, during the 2.4 s dissolve | – | ≈ 26–31 | ≈ 31 |
| Elements (fire) | ″ | 20–24 | 38 |
| Elements on **Auto** | – | settles on Low: **42** | |
| Butterflies / Portal / Heart / Finale | ″ | 51 / 54 / 45 / 55 | 51 / 58 / 48 / 51 |

- **Vision rate:** 6–10 fps on this CPU-only machine. Hands take 65–105 ms per frame, pose 35–65 ms and segmentation about 20 ms.
- **Why rendering no longer waits for vision:** MediaPipe now runs in a Web Worker, and the main thread renders and interpolates at display rate.
- **Remaining bottlenecks:**
  1. Model inference on CPU. A GPU removes most of it; the app uses the GPU delegate when available.
  2. Fill-rate of large additive flames in software rendering. Auto quality handles it.
  3. During the vanish dissolve, the per-cell mask pass. It now runs on a grid at most 320 cells wide, about 9× less work than at camera resolution.

---

## 6. Known limitations

- **Flowers are procedural, not photographs.** Each species is drawn from its own petal geometry, layers, gradients, veins and per-layer bloom timing, which keeps it real-time and lets it animate. Up close they read as finely painted rather than photographic. The tulip shows some petal overlap seen side-on.
- **Lighting matters.** Hand tracking degrades in dim light, strong backlight or motion blur.
- **Snaps** last milliseconds and are invisible at 30 fps. That is why the default needs the sound, and why *Fist flick* exists.
- **The twirl** is measured from the wand's direction, which follows your index finger. Twist your wrist so the wand visibly rotates; very small twists are ignored on purpose, so that sweeps do not bloom the flower.
- **Vanish background:**
  - The app can only show background it has actually seen. Where you stood the whole time, it paints a soft fill, so use *Capture background* and step aside for a clean result.
  - Moving cameras or changing light spoil the learned background (press Capture again).
  - The vanished you is guaranteed invisible, but objects you hold count as part of you only if the segmentation model thinks so.
- **Fast palms-together** can merge your two hands into one detection. That case is handled, but keep your hands in front of your chest.
- **Photos and posters:** a hand in a picture behind you can be detected as a real hand.
- **One performer at a time.** Other people's hands in view can take a tracked hand slot.
- **Pip is scripted**, not AI: her lines come from hand-written pools with cooldowns.
- **Face filters and the tiara** need your face visible and reasonably lit; with glasses, a hat or a beard the fit may shift slightly. The face model is a 3.7 MB download the first time.
- **Living Flower** relies on MediaPipe's depth estimate to tell palm up from palm down, which is noisier on real hands than in tests.
- **Turning around** is detected as "the face is gone for half a second" or a strong head turn; someone else's face in view can confuse it.
- **Performance:** on slow machines, keep Effects on Auto or Low. Add `?cpu` to the URL to force the CPU path if a GPU driver misbehaves, or `?mainthread` to disable the vision worker.

---

## 7. Project structure

```
src/
  core/        math helpers (One Euro filters, vectors), tiny store
  vision/      camera, MediaPipe engine (runs in vision.worker.ts), hand, pose & face trackers
  gestures/    hand features, temporal detectors, ritual stage gating
    detectors/ circle, stroke, palms-together, snap, portal, heart, raise, finger count…
  audio/       synthesized music + SFX (Web Audio), microphone transient analyser
  effects/     particle system, sprites, element effects, vanish compositor
    flowers/   12 procedurally rendered flower species
    wand/      the royal wand artwork (pre-rendered sprite)
  show/        ShowEngine (main loop, adaptive quality, command API)
    wand/      WandSystem: the one shared wand (summon, pose, aim, twirl, beam)
    ritual/    3D floral tiara used by the ritual
    fairy/     Pip: FairyCompanion (the character) + personality.ts (her lines)
    hat/       the 19 animals, the hat, the Phoenix and the Dragon
    ghost/     the ghost art and the 10 face filters
    tricks/    one file per spell (RitualTrick, VanishTrick, ElementsTrick…)
    commands.ts  the command vocabulary + validation (see docs/AI_ASSISTANT.md)
  components/  React UI: welcome garden, top bar, spell rail, instruction panel, tutorial, settings
  styles/      theme and responsive layout
tests/         Vitest unit tests
docs/          AI_ASSISTANT.md: how a future AI fairy / voice assistant plugs in
scripts/       asset preparation (MediaPipe wasm + models); e2e/ holds optional
               developer tools (need Python + a global Playwright, not used to run the app)
gallery.html   developer gallery of all flower species (npm run dev → /gallery.html)
wand.html      developer preview of the wand artwork
```

**Technologies:** React 19, Vite 7, TypeScript 5.9 (strict), MediaPipe Tasks
Vision 1.3 (HandLandmarker, PoseLandmarker lite, ImageSegmenter selfie, FaceLandmarker),
Canvas 2D, Web Audio API, Web Workers, Vitest, ESLint. No other runtime libraries.

**Assets:** `npm run dev` and `npm run build` first run `scripts/prepare-assets.mjs`,
which copies the MediaPipe WebAssembly runtime and downloads the four models
into `public/`. If that download fails, the app loads them from the official
CDN at runtime.

**Privacy:** all tracking runs locally in your browser. Nothing is uploaded.
