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
- **Pip**, a mischievous fairy companion who reacts to everything you do (or a quiet guide, if you prefer). She remembers a little, in this browser only: she welcomes you back on a return visit, avoids opening with the jokes she told last time, notices when you choose a spell again, cheers your 3rd, 5th, 8th and 12th spell, and celebrates once when you have met all five guardians (only her own lines, as short hashes, and the guardians' element names are saved; nothing about you or your camera);
- **The Living Flower**: grow a flower from an invisible seed between your palms;
- **The Never-Ending Hat**: six fluffy magical creatures (a fox kit, a bunny, a kitten, a baby deer, a moon-puff, a winged kitten; the 19 photo animals with `?hatphotos`), a staged failure, a Phoenix and a Dragon;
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
| **Internet** | Needed the first time: `npm install` downloads the packages (~150 MB) and the first `npm run dev` downloads the four MediaPipe models (~17 MB: hands, body, face, and the person cut-out). After that it runs offline. |
| **Environment variables / API keys** | **None.** The project needs no `.env` file and no keys. `.env.example` only says so, as a template. |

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

### Pip's voice (optional: regenerate the recordings)

The recordings are already in `public/voice/` (one small mp3 per sentence, plus
`manifest.json`), so nothing is needed to run the app, and **no API key is used**:
the voice is generated on your own computer with the open Kokoro-82M model.
To regenerate after changing Pip's lines (Python 3.10+ and ffmpeg needed):

```bash
npx vite-node scripts/voice/extract-lines.ts
```

```bash
python -m venv .venv-voice && .venv-voice/bin/pip install kokoro-onnx soundfile numpy
```

Download `kokoro-v1.0.onnx` and `voices-v1.0.bin` from the
[kokoro-onnx releases](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0)
into a folder (not into the project), then:

```bash
.venv-voice/bin/python scripts/voice/generate.py --models <that folder>
```

On Windows use `.venv-voice\Scripts\pip` and `.venv-voice\Scripts\python` instead.
It only records lines that are new (add `--force` to redo everything). The mood
settings (voice blend, speed, pitch) are at the top of `generate.py`. Pip's voice is
soft and angelic: a natural warm voice blended with a breathy one, only slightly
lifted, with a faint shimmer.

### The guardians' voices (optional: regenerate the recordings)

The Element Magic guardians' lines are in `src/audio/guardian-lines.json`, with each
guardian's voice settings (Kokoro voice blend, speed, pitch, and an effect). The
recordings are already in `public/voice/guardians/`. To re-record them after
changing a line (same setup as Pip's voice above):

```bash
.venv-voice/bin/python scripts/voice/guardians.py --models <that folder>
```

Only changed lines are re-recorded (`--force` redoes all of them).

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

### The guided show (Start the Show)

Press **✦ Start the Show** in the top bar (or `N`) and Pip becomes your host. She
introduces five acts in turn: **the Butterflies → the Five Elements → the Dragon
Egg → the Enchanted Rose → the Grand Finale**, and tells you the first gesture of
each. When an act's magic is complete, you get a few seconds to enjoy it before the
curtain moves on. If an act is not working, Pip gives a hint after about 40 seconds
and moves on kindly after about 85 seconds. **Next act ›** skips ahead, **End**
leaves the show. At the end comes the curtain call: *Bravo!*, applause and falling
stars. Picking any spell yourself ends the show.

### All the spells

The spell list is grouped in five sections, each with its own colour. Every
spell is **one view**: pick it in the list or press its key.

| Section | Key | Spell | Hand | Gesture → Magic |
|---|---|---|---|---|
| Garden of Wonders | 1 | **Flower Ritual** | Left wand · right flower | See above. |
| Garden of Wonders | 7 | **Living Flower** | Both | Hold an **invisible seed**: one palm facing **up** underneath, the other facing **down** above it, about a hand-width apart. A seed sprouts, grows a stem and leaves, and blooms. Move, turn, squeeze or stretch it with your hands. **Thrust both hands toward the camera** to release it: it bursts into a rain of petals. |
| Garden of Wonders | O | **Enchanted Rose** | One | **Open palm** toward the camera, hold: a crimson rose under a glass dome appears. **Touch the glass** (palm or fingertip): the rose blooms… and **curses you**. The room goes dark, **thorn vines wind around your body** and the petals start to fall (the 12 gems count them) to a quickening heartbeat. **Push both arms out to the sides, hard**, and hold a moment: the thorns **burst into rose petals** and an **enchanted castle** wakes behind you. (If the last petal falls, Pip breaks the curse for you.) **Two fists** let it fade. |
| Garden of Wonders | 3 | **Butterflies** | Both | **Open both palms** toward the camera and hold: golden stars and 14 real butterfly species burst from your palms and land on your hands and shoulders. **Lift both hands high**: a real photo butterfly garden opens behind you. Two fists: goodbye. |
| Elements & Hearts | 6 | **Elemental Magic** | Left chooses · Right casts | Hold up **1–5 fingers on your left hand** (1 Fire · 2 Ice · 3 Water · 4 Nature · 5 Lightning), then **open your right palm** to cast and move it to aim. A fist stops casting. Keep casting ~4 s and Pip dares you to **awaken the element's legend** (see below). |
| Elements & Hearts | 5 | **Heart Magic** | One or both | **Hand-heart** (index tips together, thumb tips together): a heart of petals. **Both open palms**: a sky lantern lights between them; **lift both hands slowly** to release it into a festival of hundreds. |
| Creatures | E | **Dragon Egg** | Both, palms up | Hold both hands together, palms up, **like a bowl**: a dark, dirty dragon egg appears. Keep it warm (hold still): it glows, its heart beats faster, it cracks and **hatches**. One of 4 baby dragons, each with its own scales and power: **Shadow** (black, violet void-fire), **Solar** (molten gold, sun-flare), **Crystal** (amethyst, crystal-shard storm), **Venom** (emerald-black, acid mist). Point a finger at its nose to **boop** it: it bursts out of the shell and **grows into a full-sized 3D dragon** that rises over you, circles and breathes its power at you, then dives back into the shell as the baby. Two fists: it flies off and a new egg comes. |
| Creatures | 8 | **Never-Ending Hat** | Right hat · Left wand | **Open your right palm**: a top hat appears on it. Summon the wand (left index circle), then **swing the wand quickly**: a fluffy magical creature jumps out (a fox kit, a bunny, a kitten, a baby deer, a glowing moon-puff, a winged kitten: soft fur, big glossy eyes that blink and look about, ears that wiggle, tails that swish, legs that run, wings that flap). Swing again for more. (`?hatphotos` brings back the 19 real photo animals, see docs/HAT_CREDITS.md.) Swing 4 goes wrong on purpose; swing 5 brings the **Phoenix**, which dives at you in a firestorm, swing 6 the **Dragon**, which turns its fire on you. The animals are alive and cute: their bodies move (heads nod and look about, chests breathe, tails wag), they tilt their heads, do happy bounces, wiggle, play peek-a-boo, and **notice your hand** (bring it close: a happy hop and little hearts). They watch each new friend climb out of the hat, nuzzle each other, and the fox kit and kitten get the zoomies. |
| Creatures | 9 | **Ghost Behind You** | Your face, then a pinch | Look at the camera. Pip whispers that something is behind you. **Turn around** (face out of the picture, or far to the side), then turn back: **BOO!** A ghost gives you a face filter. **Pinch** thumb and index to change it (10 filters). |
| Other Worlds | U | **Pocket Universe** | Both, palms facing | Hold your hands **side by side, palms facing each other**, like holding a small ball: a tiny real galaxy turns between them. Keep holding while Pip chants: the universe opens **behind you** with 20 real NASA photographs. **Swipe** a hand sideways for the next place; **two fists** to come home. |
| Other Worlds | 4 | **Snow Globe** | Both | Bring both **open palms together**, hold, then **slowly pull them apart**: a snow globe forms between them, with a tiny snowy village and a little **you** inside. **Shake BOTH hands**: the weather inside changes: snow → aurora (green, turquoise, blue, violet and soft pink ribbons, in the room's sky too) → spring (petals, flowers) → autumn leaves → a starry night → rain → a fantasy glow → snow, and each new weather spills out into the room for a few seconds (one hand alone only stirs the snow). **Shake hard**: the weather bursts out across the whole room. Two fists: it melts away. |
| Other Worlds | I | **Magical Mirror** | One | **Open palm**, hold: an antique gilded mirror rises out of the mist **beside** you (never over your face). The mist clears by itself after a moment (**wave your hand over the glass** to clear it faster): your reflection appears, cut out and standing in another world, lit by it, with an aura and a crown of light. **Move your hand left or right** in front of the mirror (a flick or a slow move) for the next of 5 worlds and the next light on you: starlight, sparkles, a glow, shifting colours. **Both palms on the glass** together: a burst of every light at once. **Press your palm flat on the glass and hold it** ~2 s: the mirror's secret world opens around you. Two fists close it. **New:** now and then your reflection **lags behind you** (it copies you a moment late). **Point one finger at the glass and hold** ~1 s: the mirror writes your **fortune** in glowing gold, and Pip reads it. |
| Creatures | S | **Shadow Puppets** | One or both | A lamp dims the room and your hands cast shadows on the wall. Make a shape and **hold it about 1 s** to bring it to life: **pinch** (thumb to index) → a **bird** that flies off; **index + middle up** → a **bunny** that hops; **flat hand, sideways** → a **wolf** that howls at the moon; **two hands, thumbs crossed** → a **butterfly**. Picture cards of the four hand signs sit on the stage; the one you are making lights up and fills as you hold it, and gets a tick once made. |
| Garden of Wonders | L | **Firefly Bubbles** | Both | **Cup both hands** together: a swarm of fireflies gathers into them (the cup holds through a brief tracking blink). **Open your hands**: they float away inside soap bubbles. **Touch a bubble** with a fingertip to pop it: a surprise comes out (butterflies, stars, hearts or petals). **Push a palm toward the camera** to blow more bubbles. |
| Showtime | 2 | **Vanishing Spell** | Either | Stand still a moment so the stage learns the room (or press **Capture background** and step out of view for 3 s). **Snap your fingers**: flames, golden embers and petals travel outward from your silhouette as you burn away, until **nothing of you remains**. The real room stays, live. Snap again for a golden reverse reappearance. |
| Showtime | F | **Grand Finale: the Eternal Awakening** | Both | Face visible, **raise both hands above your head** and hold. Once the realm has covered the room, your picture slides to the exact middle of the stage (a little smaller if your head is near the top, so there is sky above you), and all five guardians come to you in their own 3D realm, one after another: **KAELUM** on a storm crag after a lightning strike, **NIVARA** out of a frozen portal across frost, **AURELIA** out of the waking forest on golden roots with flowers under her hooves, **NERATHYS** rising from a ring of water and circling over you, and **PYRATHOS** (the Hat's own phoenix) born from a ring of flame. Each says one line in its own voice. Then all five act together (golden fire, a water spiral, the leopard's leap round behind you, the deer rearing in bloom, the wolf's strikes), they bow, the two flyers leave to the sides, and the title appears in the sky above you. The flyers never cross your face. About 31 s. The realm loads while the Grand Finale is chosen; if WebGL is missing, or the realm cannot load or is not ready within 40 s, the earlier finale plays (also with `?classicfinale`). |

### Elemental Awakening (inside Elemental Magic)

Cast an element for about 4 s and Pip dares you to wake its legend. A progress
bar shows the movement; the world appears **behind you** (you stay in front):

| Element | Movement | Legend |
|---|---|---|
| Fire | Draw a big **circle** with your casting palm. | The 3D volcano wakes, a ring of fire ignites and **PYRATHOS**, the eternal phoenix (the same phoenix as in the Never-Ending Hat: ember, orange and gold feathers, a hooked beak, two molten amber eyes, eleven flame plumes), is born out of the flames, unfolds its wings, raises its head and cries, then roams the sky in long sweeping loops, trailing embers. (`?firedragon` shows the eastern fire dragon instead; `?phoenix` the painted IGNARA; `?vorkhal` the painted ember dragon.) |
| Ice | **Push your palm slowly toward the camera.** | The frozen north under the aurora; **NIVARA**, a snow leopard of the frozen peaks (white and icy-silver fur with bold black rosettes and dark tear lines, a white belly, a long thick ringed tail, icy-blue eyes, long bared fangs, a low stalking head, frost wisps swirling round it; her silver armour is kept behind `?leopardarmor`), walks out of the snow, roars and throws a volley of ice shards at you, and roars again at its signature. (`?icefox` shows the earlier celestial fox.) |
| Water | Move your casting hand round in one **circle**. | The sunken temple; round ripples of light spread over the water, and **NERATHYS**, a majestic Eastern water dragon built on the Dragon Egg's dragon (a long serpentine body of overlapping sapphire, royal-blue, turquoise and aquamarine scales, a pearl-white belly, antler horns, whiskers, a flowing mane, fins, four clawed legs, glowing aqua eyes), rises out of the middle of the ripples, turns its head to you, opens its mouth and releases a stream of water, swims one full circle through currents and bubbles, roars and settles into a majestic coiled pose. (`?wingeddragon` shows the winged sheet dragon; `?seaserpent` the sculpted sea dragon.) |
| Nature | **Lift** your casting palm from low to high. | The 3D forest grows around you; **AURELIA**, the deer god of the forest (a chestnut-brown deer with golden-yellow patches over her back, a cream throat, chest and underside, big glossy black eyes with long lashes, a real deer's tail (short, broad, brown on top, white beneath, flicked up now and then), antlers of dark wood with white blossoms, hung with crystals, and a necklace of golden vines with an emerald), walks out of the trees with flowers springing up in her hoofprints, rears, calls and bows to you. (`?aurelia` shows ELARIA, the white winged deer; `?reindeer` the forest reindeer.) |
| Lightning | Raise **both open palms** into the top half of the picture and hold. | The storm peaks; **KAELUM**, the storm wolf (charcoal fur with silver tips, glowing blue runes on its chest, shoulders and legs, lightning crackling over its body, glowing ice-blue eyes, an ornate dark studded collar with a storm-gem), steps out of the lightning, snarls, howls the lightning down and stands guard. (`?griffin` shows VAELOR, the storm griffin.) |

**Every guardian speaks**, in its own recorded voice (offline Kokoro, no API key), with
captions and never over Pip: it says who it is as it rises ("I am Nerathys, guardian of
the ancient waters…"), its signature line after its big moment, one line for you (a
greeting when you raise an open hand, or a reaction to your magic) and its farewell,
all inside its ~15 s on stage. Pip reacts in between ("Okay, Kaelum! We get it! You love
thunder!"). The voice switch in Settings silences them with Pip; `?guardianquiet` silences
only the guardians.

**Surprises.** Now and then (about two awakenings in five) a guardian leaves you a gift as
it goes: a glowing token of its element floats down to you and bursts into its magic
(an ember feather, a pearl of the deep, a seed of light, a snow crystal, a spark). In the
Never-Ending Hat about one creature in seven comes out **shiny**: it glows through the
colours of the rainbow and leaves a trail of sparkles.

**The camera in the 3D worlds** stays clean and naturally lit: no film grain and only a
light vignette there (you stand in the world's bottom corner), and the cut-out of you
starts at even odds, so no fringe of the room shows round its edge.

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
- **Her voice** is a real recorded neural voice (Kokoro, generated offline, see *Pip's voice* below), with different moods: happy, mischievous, surprised, whispering, encouraging, excited, a calm guide voice and a "magic failed" voice. Only one line plays at a time; changing spell stops her mid-line; captions stay up as long as she speaks; music dips while she talks. `V` or the **Voice** badge mutes her; the sound volume applies. If a line has no recording, the browser's voice reads it instead.
- Her speech bubble always stays **next to Pip**, with a tail pointing at her.
- **Click Pip**, the `Pip · …` badge or press `G` to switch between **Mischievous** and **Guide** (calm and helpful: she explains each step, praises gently, and tells you when your hand is half out of the picture, too far, too close, moving too fast, in the wrong shape, or when a spell needs both hands; no teasing or chatter).
- **Ask Pip** (or `A`) shows the current instruction and points at where to act.
- She keeps away from your hands and face.

**Pip's Revenge** (the orange **Pip's Revenge** button in Pip's bar, or key **X**,
starts one at once). In Mischievous mode Pip also sometimes plays
a prank by herself: when you **poke her with a fingertip** (hold it on her for a moment),
or by herself when the stage has been quiet for a while (no hands for 6 s,
first after 2 minutes, then at most every 4 minutes). She may:
- **teleport** you by "mistake": glitch, the room behind you becomes the Moon, then Mars (real NASA photos), then home;
- put a **grumpy raincloud** over you that rains only on you, then says sorry with heart rain and a rainbow;
- announce her **greatest spell**, which fizzles… then surprises you with fireworks.

**Click Pip** during a prank and it stops at once: she turns innocent and switches to Quiet Guide.

### The royal tiara

At the end of the ritual the petals form a 3D circlet of mixed flowers: a red
rose centrepiece, violet orchids, stargazer lilies, fuchsia peonies, apricot and
white roses, lavender, blue forget-me-nots and baby's breath, with leaves, a gold
band with pearls, filigree spires and gems. It is fitted to your face (forehead, width, tilt and head turn): the far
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
| `1`–`9`, `O`, `E`, `U`, `I`, `S`, `B`, `L`, `F` | Select a spell (the key is shown next to each spell) |
| `V` | Pip's voice on / off |
| `X` | Pip's Revenge (a prank now) |
| `N` | Start the guided show / next act |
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
| 14 | Pip | She greets you, cheers each completed step, laughs on the Hat's failed swing. Use your **wrong hand** on a step (e.g. hold your left palm open for 2 s in ritual stage 2, which needs the right): she tells you the right hand. Click her: the badge turns teal (Guide) and she stops chatting but keeps coaching: move your hand half off the left edge, or far back, and she tells you how to fix it; **Ask Pip** still answers. She should never sit on your face or hands for long. |
| 15 | Living Flower (`7`) | Right palm up under, left palm down above (then the other way round). A seed glows, then grows and blooms in about 6 s. Move, rotate and squeeze it. Thrust both hands quickly toward the camera: it flies out and bursts into a petal rain. **Report if palm-up/down is not recognised** (the status shows the palm directions). |
| 16 | Hat (`8`) | Open right palm → hat. Left index circle → wand. Quick wand flicks with a pause between: one animal per flick. Flick 4: smoke and a broken hat, Pip laughs. Flick 5: Phoenix repairs the hat. Flick 6: Dragon. **Report if slow swings count or fast ones don't.** |
| 17 | Ghost (`9`) | Face the camera; Pip whispers three lines. Turn fully around for 1–2 s and back: BOO, a filter appears on your face. Pinch to cycle filters; blink and smile (Big Eyes blinks, Moustache curls, Big Smile opens with your mouth). Also try turning your head far to the side instead of turning around. |
| 18 | Tiara | Finish the ritual. Tilt your head, turn left and right, walk closer and farther: the tiara stays on your forehead, the far side hides, and it does not jitter when you stand still. |
| 19 | Elements | Watch the aura on both hands. Ice: frost ferns from the palm. Lightning: hold the palm open; the orb charges, strikes start, then a big flash at full charge. Fire over a bright background keeps its shape. |
| 20 | Performance | With `P`, note the fps of each spell on your machine. The vision line shows the model times. |

**Phase 3 checks** (keep `P` on; stand where the camera sees your head and shoulders):

| # | Check | Expected |
|---|---|---|
| 21 | Spell list | Five coloured sections. Click spells and press their keys (1–9, O, E, U, I, F): the icon draws itself in and glows. Shrink the window and try a phone: the list becomes a dock under the stage. |
| 22 | Elemental Awakening (`6`) | Cast each element for ~4 s until Pip dares you, then do its movement (table in section 3). The world builds **behind you**; you stay in front. **Report which movements are hard to trigger.** |
| 23 | Pocket Universe (`U`) | Palms **sideways, facing each other**, a hand-width apart, hold: galaxy, chant, the universe opens behind you. Swipe sideways a few times. Two fists for ~1 s: home. Palms flat to the camera should **not** start it. |
| 24 | Dragon Egg (`E`) | Both hands together, palms up, like a bowl: egg. Hold still ~8 s: cracks, hatch. Move your hands gently (it rocks), point at its nose (boop: it grows full-size and breathes its power, ~9 s). Two fists: it flies away, a new species next time. |
| 25 | Enchanted Rose (`O`) | Stand back so your upper body is in view. Open palm ~1 s: dome. Touch the glass: bloom, then the curse: the room darkens, thorns grow around your body (the dome drifts aside), petals fall with a heartbeat. Push both arms **out to the sides** as wide as you can and hold ~½ s: thorns burst into petals, castle appears. Also try: arms only half out (must NOT break); one hand leaving the picture at the edge (should still break); doing nothing (Pip frees you ~9 s after the last petal). Two fists: fade. **Report whether the thorns sit around your body.** |
| 26 | Butterflies (`3`) | Both open palms toward the camera, hold: stars and butterflies burst from the palms and land on your hands/shoulders. Both hands up high: garden. Two fists: goodbye. |
| 27 | Heart Magic (`5`) | Both palms apart → lantern; lift slowly → festival. Hand-heart → petal heart. |
| 28 | Magical Mirror (`I`) | Open palm: mirror beside you. The mist clears by itself (waving clears it faster). Move a hand left or right in front of it: next world (5) and next light (starlight, sparkles, glow, colours). Both palms on the glass: a burst of light. Press your palm flat on the glass and hold still ~2 s: secret world around you; swipe to come back. Walk to the mirror's side: it glides across. Two fists: close. |
| 29 | Pip's Revenge | Mischievous mode: hold a fingertip on Pip for a moment (she moves, so follow her): a prank starts. Click her during a prank: it stops and she apologises. Or stand still with no hands for 2+ minutes. The cloud and glows should never cover your face. |
| 30 | Switching | Switch spells in the middle of each one: the previous one's objects fade away (butterflies within ~6 s). |
| 31 | Fireflies (`L`) | Cup both hands close together ~1 s: the swarm gathers. Keep them cupped while you move a little (the cup should not break). Open your hands wide: bubbles float off. Poke bubbles with a quick finger jab: they pop. **Report how often a cup or a poke is missed.** |
| 32 | Wand | In the Hat or the Ritual, draw a circle with the wand hand's index finger, a little sloppily: the wand should appear. Move the hand fast: the wand should stay on it without stepping. Wave side to side: no wand. |
| 33 | Elements finger count | Hold 1, 2, 3, 4, 5 fingers on the left hand; switch between them. The element should change after about half a second and not flicker between two. |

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

### Phase 3 verification

- `npm test`: **96 unit tests** pass (adds palms-facing, cupped hands, awakening motions, petal drop order, command checks for every new command, and the spell list: every spell listed once, keys unique). Type-check, lint and build pass.
- Full pass in headless Chromium with the real app and real MediaPipe (`final pass`): all 14 spells selected and driven through their command chains (every step of ritual, umbrella/butterflies, cloud and lanterns, dragon, hat, universe, rose, living flower, mirror and vanish completed), the 3 pranks run to the end, quality changes; **3 full cycles, 0 console errors**.
- **Memory:** JS heap after garbage collection, after each full cycle of all spells: 38 → 46 → 39 MB, and 31 MB at the end. No growth over time (no leak). Photos are loaded lazily and freed on close.
- **Bug found and fixed in this pass:** the umbrella's butterflies kept flying through every other spell after a switch. They now fade away within about 6 s.
- Each new spell was also run with scripted hands through the real hand tracker, and privately on a real-person video feed to check the cut-out (you always stay in front of the worlds) and that nothing covers the face.
- **Responsive:** phone 390×844, tablet 900×1100, laptop 1280×720 and desktop 1440×900: no overflow, no scrollbars, no errors.

**Phase 3 performance** (same CPU-only headless machine, software rendering, real vision pipeline, 3 s per spell after its commands; a laptop with a GPU is much faster):

| Spell | fps | render ms/frame | p95 frame ms |
|---|---|---|---|
| Flower Ritual (crowned) | 57 | 9.0 | 33 |
| Living Flower | 55 | 12.8 | 33 |
| Enchanted Rose (castle) | 32 | 11.3 | 50 |
| Umbrella & Butterflies (garden) | 38 | 9.2 | 50 |
| Elemental Magic (lightning legend) | 35 | 9.3 | 50 |
| Heart Magic (lanterns + cloud) | 40 | 9.0 | 50 |
| Dragon Egg (hatched) | 42 | 10.8 | 33 |
| Never-Ending Hat | 60 | 7.4 | 17 |
| Ghost (filter) | 59 | 8.5 | 17 |
| Pocket Universe | 53 | 8.8 | 33 |
| Magic Portal | 58 | 7.9 | 17 |
| Magical Mirror (secret world) | 26 | 18.6 | 50 |
| Vanishing Spell | 38 | 4.9 | 50 |
| Grand Finale | 52 | 2.8 | 33 |
| Pip pranks (teleport / cloud / fizzle) | 53 / 56 / 57 | 8.5–11 | 33 |

The lower numbers are the spells that paint a world behind you: they run the
segmentation model (15–22 ms per frame on this CPU) for the cut-out. The mirror
is the heaviest (it composes your reflection into its glass every frame). On
Auto quality the app lowers effects by itself when frames get slow.

**Not verifiable without you:** every Phase 3 gesture on real hands at your
speed (checks 21–30): palms facing, cupped hands, the wrist twist, wiping and
pressing the mirror, swipes, two fists, poking Pip, and the awakening movements.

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
- **Worlds behind you** (castle, garden, universe, mirror, legends, Moon/Mars) need the segmentation model to cut you out. Busy backgrounds or poor light make the edge of the cut-out softer.
- **Palms facing** (universe) depends on MediaPipe's depth estimate, which is noisier on real hands than in tests.
- **Photos** in the universe, garden, mirror and pranks are real NASA images (credits in `docs/*_CREDITS.md`). They ship with the app, so no network is needed.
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
    fairy/     Pip: FairyCompanion (the character), personality.ts (her lines), PipPrank.ts (her secret pranks)
    hat/       the 19 photo animals, the hat, the Phoenix and the Dragon
    ghost/     the ghost art and the 10 face filters
    awakening/ the 5 elemental legends (worlds + creatures) and their movements
    universe/  the 20 NASA photo places and the hand galaxy
    dragon/    egg, baby dragon, 5 species and their magic
    rose/      the rose, glass dome, thorn trap and castle
    butterfly/ the 3D butterfly species
    heart/     lanterns (and the cloud art used by Pip's raincloud prank)
    mirror/    the gilded frame and the mirror worlds
    tricks/    one file per spell (RitualTrick, VanishTrick, ElementsTrick…)
    commands.ts  the command vocabulary + validation (see docs/AI_ASSISTANT.md)
  components/  React UI: welcome garden, top bar, grouped spell list, instruction panel, tutorial, settings
  styles/      theme and responsive layout
public/        models, and the real photos (universe/, garden/, mirror/, prank/, lanterns/)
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
