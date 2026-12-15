# ENCHANTÉ — The Art of Living Magic

A real-time, gesture-controlled fantasy magic show that runs in your browser.
Your webcam watches your hands and body (Google MediaPipe, running locally —
no video ever leaves your computer) and turns gestures into spells: a golden
wand, blooming flowers, a floral tiara, vanishing into petals and flame,
butterflies, portals and more.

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

## 3. The tricks and their gestures

Pick a trick in the left rail (or press its key). **Only the selected trick
listens for gestures**, so nothing fires by accident. The right-hand panel
always shows the active trick's gesture, which hand, the steps, an animated
example and live status.

| Key | Trick | Hand | Gesture → Magic |
|---|---|---|---|
| 1 | **Magic Wand** | Left | Point with only your index finger and **draw a full circle** (about face-sized). A glowing trail and burst follow, then an ornate golden wand appears and follows your hand. **Hold a fist 1 s** to put it away. |
| 2 | **Flower Bloom** ✿ | Right (+ left) | **Open your right palm** to the camera: a glowing bud appears above your fingers. **Push the palm toward the camera** (or move it inward toward your body) to bloom it. Several short pushes also work. **Sweep your left hand across** the flower to transform it into the next species. **Hold a right fist 1 s** to release it. The 12 species are: red rose, pink rose, white rose, pink lily, white lily, stargazer lily, tulip, lotus, orchid, peony, sunflower and lavender. |
| 3 | **Royal Tiara** | Both | Hold your hands apart (shoulder width), then **clap quickly in front of your chest**. Petals explode, swirl around you and form a floral tiara of roses, lilies and leaves on your head. Keep your face in view. |
| 4 | **Vanishing Spell** | Either | Stand still a moment so the stage learns the background (or use **Capture background** and step out of view). Then **snap your fingers**: you dissolve into flames, sparks, leaves and petals while the room stays. Snap again to come back. |
| 5 | **Butterflies** | Either | **Spread your fingers wide**: butterflies flutter from your fingertips and keep coming while your hand stays open. **Make a fist** to turn them into stardust. |
| 6 | **Stardust** | Either | **Pinch** thumb and index finger to gather stars, move to aim, then **release** to scatter them. |
| 7 | **Magic Portal** | Both | Bring both **open palms together**, hold briefly, then **slowly pull them apart** to open a galaxy portal between them. |
| 8 | **Floral Heart** | Both | Make a **heart**: index fingertips touching at the top, thumb tips touching at the bottom. Hold still. |
| 9 | **Elemental Magic** | Left chooses · Right casts | Hold up **1–5 fingers on your left hand** (1 Fire · 2 Ice · 3 Water · 4 Nature · 5 Lightning). Then **open your right palm** to cast and move it to aim. A fist stops casting. Buttons in the panel also pick the element. |
| 0 | **Telekinesis** | Either | Move your hand to the floating crystal, **pinch to grab**, move and **turn your wrist** to rotate it, then **release while moving** to throw it. |
| F | **Grand Finale** | Both | Face visible, **raise both hands above your head** and hold: a giant magic circle, a storm of petals, butterflies and the ENCHANTÉ crest. |

### Snap alternatives (Settings ⚙)

Snaps are hard to see on camera: they last a few milliseconds and usually blur.
So the default mode, **Sound + hand**, combines two signals:
- the microphone hears a sharp click;
- your hand is in, or just left, the snap position (thumb pressed to middle finger).

If you don't want the microphone, or can't snap, choose:
- **Hand only**: press thumb to middle finger, then release quickly.
- **Fist flick**: hold a fist, then flick all your fingers open. This is the most reliable without sound.

For reappearing, you can also choose **Both palms open** instead of repeating the gesture.

### Other settings

You can also:
- swap which hand does the wand and the flower (good for left-handers);
- swap left and right if your camera is already mirrored;
- require an audible clap for the tiara;
- choose the effects intensity (Low / Medium / High; Low is the reduced-effects mode for slower computers).

### Keyboard

| Key | Action |
|---|---|
| `1`–`9`, `0`, `F` | Select a trick |
| `Space` | Pause / resume |
| `R` | Reset the scene |
| `M` | Sound on / off |
| `H` | Replay the tutorial |
| `D` | Debug overlay: hand skeletons, head box, FPS |

---

## 4. Manual webcam test checklist

Use good, even light in front of you (not a bright window behind you), stand
about 1–1.5 m from the camera, and keep your hands inside the frame. Press `D`
to see what the tracker sees. The **Magic senses** box in the panel shows
camera, hands (with their detected shapes), head and microphone live.

| # | Check | Expected |
|---|---|---|
| 1 | Welcome screen | Particles, petals, butterflies, magic circle. Music after your first click or keypress. Mute button works. **No permission prompt yet.** |
| 2 | ENTER MY WORLD | Camera prompt. Then an init animation (camera → hand model → pose → segmentation), the show and a first-time tutorial. |
| 3 | Deny the camera | A friendly explanation with *Try again*. No crash. |
| 4 | Show your right hand open | Panel says Right: *open palm*. Raise your left index finger: Left: *pointing*. If left and right are swapped, enable *Swap hands* in Settings. |
| 5 | Wand | Left index finger, draw a circle about the size of your face in ~1–2 s. The trail appears while drawing, then a burst and the wand. Fist for 1 s puts it away. |
| 6 | Flower | Open right palm → bud. Push toward the camera → it blooms with pollen and a chime. Sweep the left hand across → the species changes (cycles through 12). Right fist for 1 s → released. |
| 7 | Tiara | Hands apart, then a fast clap at the centre → petal explosion, swirl, tiara on your head that follows head tilt. It fades after a few seconds. |
| 8 | Vanish | Allow the mic. Watch *Background seen* rise; for best results press *Capture background* and step aside for 3 s. Snap → dissolve from the feet up. Snap again → reappear. Try *Fist flick* mode too. Talking or clapping should **not** trigger it (the hand must be in snap position). |
| 9 | Butterflies, stardust, portal, heart, elements, telekinesis, finale | Follow the panel steps. Each must only react while it is selected. |
| 10 | Controls | Pause, reset, sound, camera off/on, effects intensity, fullscreen, help, exit back to welcome (the camera light turns off). |

---

## 5. What was verified, and how

Automated, in this project:
- `npm run typecheck`, `npm run lint` and `npm run build` all pass.
- `npm test`: 57 unit tests on synthetic hand landmarks, covering:
  - shape classification
  - handedness and mirroring, flicker hysteresis and occlusion grace
  - circle, stroke, clap (including merged-hands claps at low frame rates), snap, pinch, portal, heart, bloom, raise and finger-count detectors
  - the snap and clap sound transient analyser, including rejection of speech-like and sustained sounds

End-to-end in headless Chromium, with the **real app and real MediaPipe models**,
fed by a fake webcam built from MediaPipe's public test photos
(`scripts/e2e/make_feeds.py`, `scripts/e2e/run.mjs`):
- **Hand detection:** pointing, fist and open shapes are recognised.
- **Handedness:** real left- and right-hand photos are labelled correctly, and flip correctly when mirrored.
- **Wand:** a pointing hand moving in a circle summons the wand.
- **Flower:** an open right palm summons the bud, and pushing toward the camera blooms it fully.
- **Tiara:** a fast two-hand clap triggers the petal swirl and the tiara.
- **Vanish:**
  - Body segmentation dissolves a real portrait, then it reappears, repeatedly (fist-flick mode).
  - The fake microphone's periodic beeps did **not** trigger a vanish without a snap pose.
- **Butterflies:** spread releases them, a fist dissolves them.
- No console errors in any run.

**Not verifiable without a real person in front of a real webcam.** Please use
the checklist above for these:
- actual finger snaps and their sound;
- the tiara sitting correctly on a live head (head tracking itself was verified);
- the flower transform sweep, portal, heart, stardust, elements, telekinesis and finale gestures. Their recognisers are unit-tested but were not driven end-to-end;
- frame rate and feel on your hardware. The test machine had no GPU and ran at about 7 fps, so expect much smoother results on a normal laptop.

---

## 6. Known limitations

- **Lighting matters.** Hand tracking degrades in dim light, strong backlight or motion blur.
- **Snaps** are milliseconds long and invisible at 30 fps. That's why the default needs the sound, and why *Fist flick* exists.
- **Vanish background:** the app can only show background it has actually seen. Where you stood the whole time it paints a soft fill, so use *Capture background* and step aside for a clean result. Moving cameras or changing light spoil the learnt background (press Capture again).
- **Fast claps** can merge your two hands into one detection or briefly hide both. Single-hand merges are handled, but if both vanish the clap is missed. Clap a bit slower, in front of your chest.
- **One performer at a time.** Other people's hands in view can take one of the two tracked hand slots.
- **Mirroring:** the view is mirrored like a mirror. Some virtual cameras already mirror; use *Swap hands* if left and right look reversed.
- **Performance:** on CPU-only machines use Effects: Low. Add `?cpu` to the URL to force the CPU path if a GPU driver misbehaves.

---

## 7. Project structure

```
src/
  core/        math helpers (One Euro filters, vectors), tiny store
  vision/      camera + permission handling, MediaPipe engine, hand & pose trackers
  gestures/    hand features, temporal detectors, configurable gesture mapping
    detectors/ circle, stroke, clap, snap, pinch, portal, heart, bloom, raise, finger count…
  audio/       synthesized music + SFX (Web Audio), microphone transient analyser
  effects/     particle system, sprites, magic circles, vanish compositor
    flowers/   12 procedurally rendered flower species
  show/        ShowEngine (main loop) + one file per trick
  components/  React UI: welcome, top bar, trick rail, instruction panel, tutorial, settings
  styles/      theme
tests/         Vitest unit tests
scripts/       asset preparation (MediaPipe wasm + models); e2e/ holds optional
               developer tools (need Python + a global Playwright, not used to run the app)
gallery.html   developer gallery of all flower species (npm run dev → /gallery.html)
```

**Technologies:** React 19, Vite 7, TypeScript 5.9 (strict), MediaPipe Tasks
Vision 1.3 (HandLandmarker, PoseLandmarker lite, ImageSegmenter selfie),
Canvas 2D, Web Audio API, Vitest, ESLint. No other runtime libraries.

**Assets:** `npm run dev` and `npm run build` first run `scripts/prepare-assets.mjs`, which copies the
MediaPipe WebAssembly runtime and downloads the three models into `public/`.
If that download fails, the app loads them from the official CDN at runtime.

**Privacy:** all tracking runs locally in your browser. Nothing is uploaded.
