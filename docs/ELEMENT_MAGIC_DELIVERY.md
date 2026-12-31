# Element Magic: delivery report (26 Dec 2026)

Branch `transformation` (safety tag before this work: `checkpoint-pre-transformation`).
All numbers below were **measured** on the owner's laptop (Intel Iris Xe, 7.7 GB RAM,
Chrome/Chromium on Direct3D 11) with a production build (`vite build` + `vite preview`)
in headless Chromium with a synthetic or recorded camera, unless a line says otherwise.
Your real camera, a visible browser window, battery mode and other open programs change
the numbers. This laptop also slows itself down when it gets hot: numbers taken minutes
apart can differ by 20–30 % with no code change (noted where it mattered).

The work came in three passes: the first made the five elements load, stay and run; the
second (sections marked **pass 2**) made the guardians perform, gave Pip a voice for
what they do, and polished the casts, the worlds, the site and the memory use; the
third (**pass 3**, right below) answered the owner's review of the guardians.

## The five elements

The spellbook has five separate elements (left hand: 1 Fire · 2 Ice · 3 Water ·
4 Nature · 5 Lightning; open the right palm to cast, then do the element's awakening
movement). Water and Ice stay two distinct guardians.

| Element | Guardian | World |
|---|---|---|
| Fire | **PYRATHOS**, the eternal phoenix: **the Never-Ending Hat's own phoenix** (same PhoenixGL bird, the Hat's 'fire' palette: ember, orange, amber and gold feathers in flame filigree, hooked beak, molten amber eye, eleven flame plumes). Born out of the ring of fire, it unfolds its wings, raises its head and cries, flies one slow figure-eight trailing embers and holds its wings raised before you | volcano, weathered basalt spires with glowing fissures, a crusted lava river, the ring of fire |
| Ice | **NIVARA**, the celestial white fox: thick white and silver fur with lavender highlights, ice-blue eyes, **three enormous tails** that unfold one by one, crystals on brow and tail tips, a trail of little stars from the tail tips | crystal kingdom, aurora, snowfall, moonlight |
| Water | **NERATHYS**, the sapphire sea dragon: **the Dragon Egg's dragon** (same DragonGL body: overlapping scales, head, horns, teeth, claws) in a new 'sapphire' palette, wingless, with eastern whiskers, a silver mane and four reaching limbs with spread claws; solid scales, never see-through | sunken temple: fluted columns, an arch, giant kelp, light rays, caustics, sea lilies, bubbles |
| Lightning | **KAELUM**, the storm wolf: solid charcoal and silver-grey fur, thin electric-blue lines that flare when it howls, electric-blue eyes | storm, rain, branching lightning, weathered standing stones |
| Nature | **AURELIA**, the deer god of the forest: golden-brown coat, deep brown legs, **emerald eyes** with a soft golden-green glow, a crown of living-wood antlers with moss, leaves and blossoms | the ancient forest (scanned trees, ferns, sunbeams, pollen, butterflies) |

Alternates kept behind URL flags: `?firedragon` (the eastern fire dragon that was
PYRATHOS before), `?seaserpent` (the sculpted pearl sea dragon that was NERATHYS before),
`?griffin` or `?kaelum` (VAELOR, the storm griffin), `?aurelia` (ELARIA, the white deer
with fairy wings), `?phoenix` / `?vorkhal` (the painted fire legends).

## Pass 5: the final guardians, their voices, and measured performance

### What changed

- **Fire, PYRATHOS: the Hat's phoenix.** `src/show/awakening/pyrathosPhoenix.ts` drives
  `PhoenixLink('fire')`, the very same PhoenixGL bird and palette the Never-Ending Hat
  uses (`src/gl/phoenix/` and `src/show/hat/` are not changed at all; `git diff` on them
  is empty). It flies on the WebGL layer over the 3D volcano: born in a fireball out of
  the ring of fire, wings unfolding, a cry with rings of fire, one slow figure-eight
  with embers streaming off its wings and tail, then its guardian pose (upright,
  facing you, wings raised, slow beats). When its time is up it climbs away whole; it
  never bursts into particles. Its aura is a glow drawn *under* the 3D layer, so it
  never covers the bird. The volcano no longer builds the eastern dragon at all
  (`?firedragon` brings it back), which also makes the fire world lighter.
- **Water, NERATHYS: the Dragon Egg dragon.** `src/show/awakening/nerathysDragon.ts`
  drives `DragonLink('sapphire')`, the Dragon Egg's DragonGL dragon with a new palette
  entry in `DragonGL.ts`: deep sapphire and turquoise scales, silver-aqua belly,
  turquoise light between the scales, silver horns, aqua eyes, no wings, plus an
  `eastern` option used only by this palette: long swaying whiskers, a silver mane, and
  four limbs that reach out and paddle with three spread claws each. The body is
  opaque scale (the old 'tide' palette's see-through "living water" look is not used).
  The other nine palettes, and so the Dragon Egg and the Hat's dragon, draw exactly as
  before (the new code runs only when `eastern` is set). The temple no longer builds
  the sculpted sea dragon (`?seaserpent` brings it back).
- **Nature, AURELIA.** The forest deer god (before: SYLVARA) has rich emerald irises
  with gold-green round the pupil and a soft golden-green glow, a golden-brown coat
  (it was russet-orange) and deep brown legs. The white winged deer behind `?aurelia`
  is now called ELARIA, so there is only one AURELIA.
- **Lightning, KAELUM.** The storm wolf (before: KERAVYN) has charcoal and silver-grey
  fur; the lightning in it is now thin blue lines (vein light about halved, and cut to 40 %
  when it howls; the fur tips' glow to about a third; the blue rim to about 40 %; its own light dimmer and
  whiter), so the coat reads solid instead of washed out in blue light. The griffin
  alternate is VAELOR.
- **Ice, NIVARA.** Her three tails are about a third longer and fuller (longer fur too),
  they unfold one by one (the middle tail, then one side, then the other), the coat has
  lavender and silver highlights, and a constellation trail of little stars
  (`fox/starTrail.ts`, one point cloud, added light) streams from her tail tips.
- **Every guardian speaks** (`src/audio/GuardianVoice.ts`, lines in
  `src/audio/guardian-lines.json`): six lines each (it announces itself, introduces
  itself, greets you when you hold up an open hand, reacts to your magic, says its
  signature line right after its big moment, and says farewell before it leaves), shown
  as captions under the stage. The voices were recorded offline with the same Kokoro
  model as Pip (`scripts/voice/guardians.py`; 30 clips, 0.96 MB): PYRATHOS deep and
  ancient with a long echo, NERATHYS deep and calm with an underwater chorus, AURELIA
  gentle and warm, KAELUM deep and rough (soft clipping), NIVARA soft and ethereal with a
  shimmer. A guardian never talks over Pip (it waits until she has finished) or over
  itself, and its farewell is timed to end before Pip's closing line. Pip still names each
  guardian as it appears and speaks after it leaves, but her moment-by-moment chatter
  ("Look up!" and so on) now waits until the guardian has said its lines, so during a
  guardian's performance she is mostly quiet: a deliberate trade so they never talk
  over each other. Without the recordings it uses the browser's voice
  (tuned deep or light per guardian); without that, the caption alone. Guardians now
  perform for 24 s (was 10) so there is time for all of it (with 18 s the reaction line
  never fitted in the recorded demo).
- Pip's lines that named the old guardians were rewritten and re-recorded (see Files
  deleted).

### Measured performance (pass 5, production build)

Production build (`vite build` + `vite preview`), headless Chromium on this laptop's
GPU (Iris Xe, D3D11), 1280×720 window, synthetic camera feed, 26 Dec 2026. Script:
a Playwright run that samples every animation frame for 12 s (8 s at Low/High) while
the guardian performs. "World ready" is the time from the cast until the guardian
starts to emerge, on a cold page (new browser profile, nothing cached).

**Initial load:** the page shell arrived in 0.18–0.27 s; the show was running (camera
on, trackers started) 3.8–5.7 s after opening the page.

**Each guardian, Medium quality, cold:**

| Guardian | World ready | Avg fps | Median frame | 95th pct | 99th pct | Longest | Frames > 50 ms | JS heap |
|---|---|---|---|---|---|---|---|---|
| PYRATHOS (fire) | 6.7 s | 52.3 | 16.7 ms | 33.4 ms | 49.9 ms | 66 ms | 4 / 630 | 21 MB |
| NERATHYS (water) | 4.6 s | 57.7 | 16.7 ms | 17.6 ms | 33.5 ms | 50 ms | 1 / 693 | 24 MB |
| AURELIA (nature) | 10.0 s | 33.6 | 16.8 ms | 66.3 ms | 116 ms | 883 ms | 41 / 407 | 55 MB |
| KAELUM (lightning) | 9.3 s | 50.9 | 16.7 ms | 33.6 ms | 66.4 ms | 117 ms | 9 / 610 | 32 MB |
| NIVARA (ice) | 5.2 s | 41.3 | 16.7 ms | 50.1 ms | 66.7 ms | 183 ms | 34 / 495 | 40 MB |

**Quality levels** (one page per level, all five in turn; the guardian was on stage and
visible in every one of the 15 runs, at every level):

| Guardian | Low fps (p95) | Medium fps (p95) | High fps (p95) |
|---|---|---|---|
| PYRATHOS | 59.1 (17 ms) | 52.3 (33 ms) | 54.8 (33 ms) |
| NERATHYS | 60.0 (17 ms) | 57.7 (18 ms) | 48.0 (50 ms) |
| AURELIA | 40.7 (50 ms) | 33.6 (66 ms) | 19.7 (100 ms) |
| KAELUM | 59.0 (17 ms) | 50.9 (34 ms) | 49.4 (50 ms) |
| NIVARA | 58.8 (17 ms) | 41.3 (50 ms) | 38.8 (67 ms) |

**Switching** (one page, Medium, fire → water → nature → lightning → ice, three times;
counted 6 s into each guardian after a forced garbage collection): the second and third
rounds come back to the same numbers, so nothing piles up. Per guardian in rounds 2
and 3: geometries 61 / 64 / 108 / 113 / 55, textures 23 / 21 / 67 / 69 / 25, shader
programs 70 / 61 / 86 / 90 / 74, JS heap 57–59 / 49 / 71 / 77 / 64 MB. At most two
worlds are kept built at once. A world built before is ready again in 3.2–5.2 s
(first time: 4.0–10.7 s).

**Five minutes of back-to-back awakenings** (Medium, a new guardian every ~14 s):
heap 49–77 MB from start to end, with the same resource counts each round. The frame
rate dropped a little in the last minute: fire 51.7 → 57.9 fps, water 59.6 → 49.5,
lightning 59.4 → 48.6, ice 54.4 → 47, nature 39.5 → 24.8. Memory did not grow, so this
is most likely the laptop warming up (see the note at the top), not a leak; but it was
measured, not proven.

**Not measured:** GPU memory and GPU/CPU load (the browser does not report them to a
page); a visible window with a real camera (it costs more than headless).

**Seen once:** in the first Low-quality run the page stopped drawing frames altogether
for the 8 s sample of AURELIA (no frames counted, the run ended with an error). A rerun
of all fifteen quality runs did not repeat it. The cause was not found.

### Tests added

`tests/guardianVoice.test.ts` (7 tests): every line has its recording; only the five
guardians speak; a whole awakening says all six lines in a sensible order with no
overlap and the farewell done before Pip's closing line; it waits for Pip; Pip only
chats once the guardian has introduced itself; a new awakening silences the old
guardian; the fire/water guardian flags.

## Pass 3: the owner's review (majestic guardians, they leave, faster loading, no freezes)

What was asked, and what was done:

- **Dragons without legs, smooth fine scales, smooth movement.** PYRATHOS and
  NERATHYS lost their legs (bones, bodies and animation). Their bodies are slimmer and
  bend smoothly (softer joint blending: no knuckles at the turns); the scales are small
  and overlap like a fish's, and they fade out smoothly at a distance instead of
  shimmering (anti-aliased in the shader). The head path is now followed through a
  critically damped spring, so a turn in the flight path is a curve, never a corner;
  the ripple down the body is gentler. To keep them imposing without legs: a crest
  that runs the whole length of the back, a flame (or sea-foam) mane, a finned tail,
  bronze (or pearl) antlers, a broader muzzle, a head 18 % larger, and both are bigger
  in frame (PYRATHOS ×2.4, NERATHYS ×1.6, the camera lower, looking up at them).
- **Every guardian leaves about 10 seconds after it appears**, with a real departure:
  the dragons climb away, accelerating, into the sky or toward the surface; SYLVARA
  walks back into the forest as she fades; NIVARA turns and lopes off into the snow
  behind a wave of frost; KERAVYN crouches, a last bolt strikes it and it is gone in
  the flash. The dissolve no longer flares white as they go.
- **SYLVARA**: warm amber eyes (were green) and a full, flowing tail (russet at the
  root, cream and gold at the tips) that sways slowly.
- **NIVARA**: three tails instead of seven, each a big full plume; a real fox face (a
  black nose that stands out, whisker pads, solid ears with dark tips instead of paper
  cones), silver-blue roots in her fur so she is not a white blur, larger in frame.
  Pip's lines now say three tails.
- **Thunder changed**: KERAVYN, the storm wolf, replaces the griffin. It appears in a
  lightning strike, rises and snarls at you, strikes the rock with a forepaw and calls a
  bolt down in front of you, throws its head back and HOWLS while lightning lands all
  around it, then stands over you, watching. Its own Pip lines: "Keravyn. The storm wolf
  of the thunder peaks. When it howls, the whole sky answers." and, at the howl, "Listen
  to that howl… even the thunder is answering it." The griffin is kept (`?kaelum`).
- **Faster loading, and the whole site no longer freezes while a world loads**: see
  the two sections below.

### Faster loading: the guardians' bodies are baked ahead

Every guardian's body is a mathematical shape that had to be turned into a mesh in
the browser the first time it appeared (5–10 s of heavy work on two CPU cores, which
also slowed hand tracking while it ran). Those meshes are now made once, ahead of time,
by `scripts/prepare-assets.mjs` (it already runs before `npm run dev` and
`npm run build`): every default guardian at every quality level, 36 bodies, about
20 s the first time, written to `public/bodies` (21 MB, not in git; a browser fetches
only its own quality level, about 1.4 MB per guardian). It is skipped when the creature
code has not changed, and anything not baked (an alternate guardian, an anatomy changed
since) is meshed in the browser as before. Measured in headless Chromium on this
laptop, through the dev server, choosing Lightning (Fire, the first element, loads
beside it):

| | Lightning world ready | its build step | Fire world ready | its build step |
|---|---|---|---|---|
| before (meshed in the browser) | 13.1 s | 10.1 s | 19.5 s | 16.7 s |
| after (baked bodies) | 6.3 s | 1.4 s | 8.8 s | 3.5 s |

KERAVYN's fur shells now share one shader program instead of one per shell, so there is
less to compile. What remains is mostly the GPU compiling the world's shaders, beside
the show: see the next section.

### No more freezes while a world loads

While a world loaded, the whole page used to freeze for seconds at a time: the 2D show,
Pip and the hand tracking all stopped together. In headless Chromium on this laptop,
through the dev server, loading the forest showed single freezes of 5.8 s, 8 s, 4.7 s
and 7.6 s, and the world's first frames then hung for another 3–7 s. The causes, and
what was done:

- **The light filter.** Each world's lighting is prefiltered on the GPU (PMREM). Its
  shaders were compiled the moment the first world lit itself, and the page waited for
  them: one takes seconds to compile on Direct3D (7.9 s measured). They now compile in
  the background as soon as the 3D renderer starts, at exactly the size the worlds use.
- **Too many shaders at once.** A world's 40–90 shaders were handed to the graphics
  driver all at once, and the browser's own drawing queued behind them (a 3.2 s stall in
  a Chrome trace). They now go to the driver four at a time, through one queue shared by
  everything that compiles ahead (the world, the light filter, the cinematic
  compositor), in the order they are needed.
- **The world compiled once instead of twice.** three.js picks shaders by the number of
  lights in view, and each guardian carries a light of its own, so the whole world was
  compiled twice, with and without that light. Now, while the guardian is hidden, a dark
  stand-in light takes its light's place: it adds nothing to the picture and keeps the
  count the same. The forest now needs 64 shader programs instead of 92.
- **Nothing left for the world's first frame.** These used to compile or load on the
  world's first frame; they are now done while the world loads:
  - the shadow pass's own shaders;
  - the compositor's passes;
  - every texture (now decoded off the main thread);
  - each shader's first check (three.js reads a shader's settings the first time it
    draws with it).

  Questions three.js asks the GPU about its features are now asked while the show is
  idle.

Measured afterwards (headless Chromium, this laptop; numbers vary from run to run, as
noted at the top):

| Forest world | Before | After |
|---|---|---|
| Longest freeze while it loads (dev server) | 8 s | 0.25–1.3 s (several runs) |
| Cast → world ready (dev server) | 21–24 s | 10.5–16 s (several runs) |
| Cast → world ready (production build) | not measured | 13.9 s and 14.2 s |
| Longest single task while it loads (production build) | not measured | 0.66 s and 1.0 s |

Fire, production build: ready 7.0 s after the cast, longest task 0.41 s. In all five
worlds no shader is compiled after the world is ready, through the guardian's whole
visit (checked by listing the GPU's programs when the world was ready and again 40 s
later, after the guardian had appeared and left). Shader programs per world: forest 64,
fire 39, lightning 41, ice 45, water 47.

Frame rate in the same production build (Medium, a 1440×860 window, the stage drawn at
717×660, a guardian on stage; the forest was measured first, while the trackers were
still starting, which slows the first world, see pass 2 below): forest 32.3 fps, fire
48.8, ice 39.1, water 48.5, lightning 56.5; the median frame was 16.7–17 ms in every
world, so the averages are pulled down by occasional long frames. The window and stage
differ from the pass 2 table below, so the two are not directly comparable.

What remains: the GPU still compiles each world's shaders (about 9 s for the forest,
3–4 s for the others) while the show goes on, and a few pauses of 0.3–1.3 s remain while
a world loads (a large texture going up to the GPU, or the driver finishing a shader).
None of them falls on the world's first frame.

## Pass 4: leaner, more magical guardians with voices of their own

- **No more fat look.** Most of the bulk was fur, not body: KERAVYN's and NIVARA's coats
  were 3–9 cm of fur shells over the whole body. The coats are now about half as long
  (still full at the ruff and tails), and the torsos are narrower: a lean wolf, a slender
  vixen, a red deer's narrow barrel and fine legs, and a sleeker serpent body for both
  dragons (about 15 % less girth).
- **Eyes that hold magic.** Every guardian's eyes now glow softly even at rest (they rise
  further with its magic); the painted iris masks the light, so the pupil stays dark.
  SYLVARA's amber eyes were barely lit before.
- **A stronger magic rim of light** along KERAVYN's and NIVARA's coats.
- **Voices.** The guardians' big moments used to cue only Pip's lines; the animals were
  silent. Now PYRATHOS roars (two growling throats, a rumble, a fiery breath),
  NERATHYS sings a deep whale-song, KERAVYN snarls as it appears and howls a deep double
  howl, NIVARA gives a ringing celestial fox cry, and SYLVARA a stag's bellow under the
  forest horn (all synthesised in the browser, no files, never two at once).
- **PYRATHOS stays in frame**: the camera aims near his head and can look up further.
- **Performance**: shorter coats need fewer fur layers, each one a full extra draw of
  the body: KERAVYN 7 → 6 (High) and 5 → 4 (Medium), NIVARA 8 → 6 and 6 → 5.

## Pass 2: the guardians perform

After its awakening each guardian runs a performance of about 30 seconds and repeats
it; your hand always takes over (it looks at your palm, comes toward it).

- **PYRATHOS** and **NERATHYS** fly. The head draws a path and every joint of the
  body passes exactly where the head has been, with S-curves rolling down the body.
  Each rises in a spiral, rears and breathes at the sky (fire / a roaring column of
  bubbles), then flies a figure-eight in front of you; every second lap it swoops in,
  slows, turns its head to you and roars. The camera follows like a cinematographer.
- **KAELUM** rears and calls three lightning strikes around itself, launches with
  strong wingbeats, glides a banking loop through the storm (pitch from the climb, roll
  from the turn) passing close by you, lands in a thunderclap, then spreads its wings.
  The lightning in its feathers is now thin forking filaments that flicker in patches:
  faint at rest, bright when it calls the storm, lands or spreads its wings (before:
  even, curly loops lit all the time, which looked drawn on).
- **NIVARA** looks about her, prances a circle with her tails streaming, crouches and
  pounces nose-first into the snow (a burst of frost), sits and howls at the aurora with
  every tail fanned, dances with her tails, then bows to you.
- **SYLVARA** surveys the forest, rears up in a burst of light and lands in a ring of
  flowers, strolls through the ferns, grazes (flowers open under her muzzle), lifts her
  head to call, then bows to you. Her body was reshaped (a deep chest, a real deer head,
  a red deer's antler crown).

## Pass 2: Pip watches with you

Every big moment of a performance tells Pip as it happens, and she reacts in her own
recorded voice (two or three lines per moment, written for wonder, not jokes), e.g.
"Look up! It is setting the whole sky on fire!", "Shh… she is hunting. Watch her…",
"It is spreading its wings for you. That means you passed its test."

It never becomes a running commentary: each moment gets its line the first time (once
her previous line has had 4 s), then only now and then, further apart each time
(20 s, 28 s, 36 s … and a coin toss). Measured in a live awakening of NIVARA: lines at
11.8 s (prance), 18.5 s (hunt), 23.3 s (howl), 28.5 s (dance) and 33.0 s (bow) after she
appeared; a unit test checks a 10-minute session stays between 5 and 16 remarks.

All 140 new sentences were recorded offline with the same Kokoro voice already used
for Pip (no online service, no key): 2,712 recordings now, and every guardian and
awakening line plays a recording (checked: 84 of 84).

## Pass 2: the casts

- **Water**: the orb and its streams take water's colour (aquamarine deepening to
  sea-blue at the rim), with a soft light at the heart, drifting caustic threads and
  light caught along the rim. Before, over a pale wall it looked like a grey marble.
- **Fire**: the flame hides the room only where it is bright; its dim top is light
  alone, no longer a dark-red smudge over a bright wall.
- Ice, Nature and Lightning casts are unchanged (they already read well); the gesture
  mappings and the other spells were not touched.

## Pass 2: the worlds

- **Fire**: the seven-sided flat-shaded cones are now weathered basalt: each spire its
  own leaning shape with lumps, ribs of columnar jointing and a broken tip, streaked by
  weather, grey ash on its ledges, and glowing fissures at its warm foot (two draw
  calls for all of them: the big spires in one mesh, the small crags in another). The
  lava river shows drifting crust plates with white-hot cracks instead of one
  over-bright strip.
- **Water**: the temple is masonry now: fluted Doric shafts (twenty flutes) on moulded
  bases, whole ones with capitals, broken ones splintered at a slant, and an arch of
  thirteen wedge stones round a keystone (it was a tube). The kelp is giant kelp, a
  stem with blades floating up from it, olive at the foot and golden-green where the
  light comes through (it was flat green strips).
- **Lightning**: the standing stones and KAELUM's perch were faceted, flat-shaded
  shapes; they are weathered rock now (smooth lumpy stone, lichen-grey patches, darker
  wet runnels where the rain runs down, knobs and hollows).
- **KAELUM**: he read as one pale lavender-white tone. A pale-blue velvet sheen over
  his coat and feathers and a strong blue rim glow on every fur strand washed out the
  midnight and storm-grey colours of his design; both are toned down, the body is a
  darker storm slate, the coverts storm-silver instead of near-white (folded, they
  looked like white planks), the white eagle head is sleek instead of fluffy, and his
  eyes glare level under the brow instead of staring wide.
- **NERATHYS**: her body had been drawn with no scales at all. The scale shader keeps
  any colour with red above 0.5 as bone (horns, teeth), and her pale coat colour (0.62)
  crossed that line. Now she has scales: a deep sea-blue back, pearl flanks and pale
  belly plates, with a wet sheen instead of a mirror clearcoat and velvet sheen (which
  made her look like pale rubber). Her scales overlap like a fish's: each tucks under
  the two of the row ahead and shows only its rounded free edge, toward the tail. (The
  first version gave each scale its own raised disc ringed by a seam, which up close
  looked like bubble wrap; PYRATHOS keeps those shields, which read as cracked
  obsidian on his dark body, and his shader is unchanged.)

## Pass 2: the website

Royal purple and antique gold throughout (an earlier redesign had turned it blue-teal):
the last green and teal accents became orchid and violet, the welcome garden's corners
fall away into the night (a vignette painted once with it, no per-frame cost), and the
welcome cards and guide panels are dark glass with a lit top edge.

## Pass 2: hand and head tracking

One worker used to run hands, pose, segmentation and face one after another on every
frame, so each slow pose or segmentation pass (100–1000 ms on this laptop on battery)
delayed the next hand result. Now hands have a worker of their own (GPU) and pose,
segmentation and face run beside them in a second worker (CPU, measured as fast as the
GPU here). Measured with recorded hand and person videos as the camera: hands and head
found in 100 % of samples; tracking 9.4–11.3 updates per second in the 2D spells
(before: 4.4) and 6.7 per second with the water world on stage.

## What changed in pass 1

**Guardians stay.** A guardian holds its idle pose (breathing, blinking, following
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
is configurable (aqua for her, molten for PYRATHOS, unchanged). Glowing six-petal sea
lilies replace plain cones.

## Pass 2: memory and smoothness

- **GPU memory leak fixed (two causes).** The switching soak test found GPU textures
  creeping up by about one per world built. (1) A light that casts shadows keeps its
  shadow map until the light is disposed, and disposing a world did not dispose its
  lights. (2) A world's lighting (its prefiltered environment map, an HDR cube of about
  6 MB) lives in a render target, and three.js frees a render target's texture only
  when the target itself is disposed; the code disposed only the texture, which frees
  nothing. Both are now freed with their world (unit tests for each).
- **No pixel read-back when the pose tracker has no body.** The stage found where you
  stand by reading the cut-out back from a GPU canvas every 2 s, which made the browser
  wait for the GPU to finish everything queued, the 3D world included (47 ms per second
  of `getImageData` in the nature world's profile). The person layer now measures the
  centre while it builds the mask on the CPU (0 ms per second in the same profile).
- **No stall as a world appears.** Profiling a fire cast on a return visit found a
  1.4 s main-thread stall as the guardian appeared, 0.85 s of it waiting for the GPU
  process to link shaders. There were two causes, both fixed (unit tests for each):
  1. Whenever the 2D stage was shown on its own (for example while the next world
     loaded), the GL layer threw the cinematic compositor away, and the new one compiled
     its nine full-screen shaders on the world's first frame. The compositor now frees
     only its render targets in between and keeps its compiled shaders.
  2. Each guardian carries a light and stays hidden until it emerges. three.js keys
     every shader by the number of lights in view, and the warm-up compiled each world
     with the guardian shown only. So the frames drawn before the guardian emerged (the
     start of every cast on a loaded world) compiled the world's shaders again. Measured
     on fire: four shaders recompiled at the second cast, each differing from its
     warm-up version only in the point-light count (4, then 3). The warm-up now compiles
     both versions and waits until all of them are linked. (Pass 3 replaced the two
     versions with a dark stand-in light: one version, the same count in every frame.)
  After both fixes, no shader is compiled after a world is ready, through a cast and a
  second cast on the loaded world (checked by listing the GPU programs; before: the
  compositor's eight at every cast, and four of the world's at a cast on a loaded
  world). In the same nature-then-fire check (minified build, two casts), the longest
  frame gaps fell from 5.3 s and 3.5 s to 1.1 s and 0.6 s. The world also loaded faster
  in that run (9.6 s against 59.5 s for a first visit), which these fixes do not
  explain, so the laptop's state accounts for part of the difference. The longest
  remaining gap (about 1 s, on a first visit) was not traced; in the profile of a
  return visit the longest task (0.69 s) came while the world was loading, not as the
  guardian appeared.
- **The volcano's rock spires build in about 0.3 s instead of about 3 s.** three.js's
  vertex-welding helper builds a text key for every vertex; the spires are now built
  as welded grids directly (same shapes, unit tests for the geometry).

Switching soak tests (production build; fire → water → ice → lightning → nature, two
cycles, 10 casts; two worlds are kept in memory, so each row holds the same pair of
worlds in both cycles; GPU textures counted 9 s after each cast):

| World on stage | Before the lighting-map fix: cycle 1 → 2 | After: cycle 1 → 2 | After the stall fixes: cycle 1 → 2 |
|---|---|---|---|
| Water | 23 → 28 | 23 → 23 | 24 → 25 |
| Ice | 23 → 29 | 22 → 23 | 24 → 25 |
| Lightning | 25 → 31 | 23 → 24 | 25 → 26 |
| Nature | 70 → 75 | 67 → 67 | 69 → 69 |

The creep of five or six textures per world per cycle (about 6 MB each) is gone; what
is left is a difference of one texture, not a growth. Geometries and the JS heap
return to the same levels every cycle (heap 46–68 MB). Every cast reached its guardian
on stage; in the second run, fire in cycle 2 (37 s to load on a hot laptop) was still
rising (phase "emerge") at the 9 s check. That run loaded about 50 % slower across the
board than the first one an hour earlier (fire 46 s against 31 s, water 42 s against
21 s for a first visit; return visits 5–14 s). Two things had changed: the laptop was
hotter, and the second build included the new rocks and temple stones, which are built
while a world loads. The volcano's spires were then built with a slow vertex-welding
step (about 3 s of main-thread work, since cut to about 0.3 s, see below); the temple
pieces are small. The rest of the slowdown is most likely thermal, but it was not
measured separately.

A third run after the stall fixes (compositor kept between worlds, two-pass shader
warm-up) also took every cast to its guardian. Its one-texture differences fit a
single texture made once during the first cycle, not a growth: the difference appears
in every row measured after nature's first visit, and nature itself, measured after it
in both cycles, shows none (geometries 59 → 59, 62 → 62, 58 → 57, 116 → 115; heap
37–79 MB). Ready times in that run: first visits fire 11.0 s, water 7.8 s, ice 10.9 s,
lightning 5.1 s, nature 12.6 s; return visits 2.4–3.3 s, nature 8.1 s. That is much
faster than the second run, but first visits are mostly body meshing on the processor,
which follows the laptop's temperature, so the difference is not credited to the code.

Frame rate after pass 2 (Medium quality, a 1500×980 browser window, a guardian on
stage, sampled for 6 s starting 6 s after it began to fly; the stage is drawn at
904×896 pixels, or 768×762 when the adaptive render scale steps down):

| World | Frames per second | Median frame | Slowest 5 % of frames | Stage pixels |
|---|---|---|---|---|
| Fire | **50.3** | 16.7 ms | from 33.4 ms | 768×762 |
| Water | **45.5** | 16.9 ms | from 49.5 ms | 904×896 |
| Ice | **55.2** | 16.7 ms | from 33.1 ms | 904×896 |
| Lightning | **48.6** | 16.8 ms | from 33.6 ms | 904×896 |
| Nature | **33.1** | 33.3 ms | from 50 ms | 768×762 |

The first world shown after the page opens runs slower for about its first minute,
while the hand, body and face trackers start beside it: fire measured first gave
35.2 fps and ice measured first 35.7 fps (slowest 5 % from 66.7 ms in both), against
50.3 and 55.2 when each came second. The fire row is from that second run. Nature's
33 fps is at the lower render scale; pass 1 measured about 19 fps at a stage size that
was not recorded, so the two are not directly comparable.

## Measured performance in pass 1 (production build)

Frames per second with a guardian on stage, before (commit 212545a) and after pass 1
(stage size of these runs not recorded, so not directly comparable with pass 2):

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

## Camera privacy (checked in the code)

- The camera is requested only after you press **Enter my world**.
- The camera button in the top bar shows when it is on and turns it off.
- Every camera track is stopped when the camera is turned off, when you leave the show,
  and when the page is hidden or closed.
- Nothing is recorded or uploaded: there is no MediaRecorder, no analytics, and the only
  network requests are the app's own files (Pip's voice, MediaPipe models).
- Hand, face and body tracking run locally (MediaPipe in Web Workers).

## Known limitations (honest)

- **Pass 5, still true:** AURELIA's forest is still the heaviest world (34 fps on
  Medium, 20 on High; a single 0.88 s stall was measured during her performance on
  Medium). Low is the setting for this laptop if the forest stutters.
- The guardians' greeting needs a real open hand in view: the recorded demo uses a
  synthetic camera, so it shows the other five lines (the greeting is covered by
  `tests/guardianVoice.test.ts`).
- NERATHYS is drawn on the 2D-driven WebGL layer like the Dragon Egg's dragon, so it
  swims across the picture in front of the temple rather than between its columns; the
  same is true of PYRATHOS over the volcano. Their limbs are clear but slim when it is
  seen from far.
- KAELUM's world is lit cold blue, so its silver-grey fur still reads blue-grey there.

- **Nature is the heaviest world**: about 33 fps on Medium on this laptop, and only by
  drawing fewer pixels (the adaptive scale steps its stage down to 768×762); its first
  load took about 14 s in the production build measured in pass 3 (headless; a visible
  window with your real camera, or a hot laptop, takes longer; the loading ring shows
  "The ancient forest is waking…").
- A few pauses of 0.3–1.3 s remain while a world loads (see "No more freezes while a
  world loads"); the show goes on between them.
- The other worlds run at about 45–55 fps on Medium at the stage size measured above;
  with a bigger stage (panels closed, full screen) they drop toward the 30 fps pacing.
- For about a minute after the page opens, while the trackers start, the first world
  runs at about 35 fps with visible hitches (frames of 67 ms).
- Hand tracking shares the GPU with the 3D world: about 6–7 updates per second while
  a world is on stage (9–11 in the 2D spells).
- VAELOR (the griffin, `?griffin`), still has flat-card wing feathers (they read as
  planks seen edge-on when folded).
- The sculpted sea dragon (`?seaserpent`)'s back fins are fur shells: at a close distance they look like frosty fuzz.
- MediaPipe prints two "INFO: Created TensorFlow Lite XNNPACK delegate for CPU" lines
  as console errors when the trackers start; they are information, not failures.
- The demo video was recorded in pass 1, with Chrome's screencast running (which costs
  CPU; the quality setting fell to Low during part of it). It does not show pass 2.

## Files deleted

Only files that nothing can play or load any more, each checked against the code first:

- Pass 5: 12 of Pip's voice recordings whose sentences were renamed (the new sentences
  were recorded in the same voice, 16 clips): `01hdygr`, `0httbf6`, `0w88bbx`, `19ozxrv`
  (Sylvara lines), `0e4z4qd`, `16a1mv9` (Keravyn), `01hgdp7`, `1b1tzzn`, `1y2hhsa`
  (Kaelum as the griffin), `0gls82b`, `0wh8bjl` (the storm-tide dragon), `1o3drk4`
  (Aurelia as the winged deer) (all `.mp3`). `scripts/voice/generate.py` removes a
  recording only when its sentence is gone from `scripts/voice/lines.json`. No code,
  creature or asset file was deleted.
- Pass 3 (commit 6184e45): 13 of Pip's voice recordings in `public/voice/` whose lines
  no longer exist in the code: 5 of the replaced "seven tails" lines and 8 left over
  from NIVARA's old ice-wolf lines (their text left the code in 4c5bbf1): `068j6jg`,
  `071rd13`, `0akibze`, `0go9iso`, `0xa3eyr`, `12j2b4x`, `12z7yzb`, `13xik7t`,
  `17zz8bv`, `18pirbl`, `1lgrw1u`, `1o3rj91`, `1p4vvbq` (all `.mp3`). They remain in
  git history.

## Demo video

`ENCHANTE-Element-Magic-demo.webm` (3 min, 1280×720, pass 1): the real production
build, recorded in Chromium on this laptop. Each element: the awakening as it plays, a
slow orbit round the guardian, a close look at its face and eyes, then the switch to
the next element. Fire → Water → Ice → Lightning → Nature.

**Pass 5 video (with the guardians' voices):**
`D:/ENCHANTE_DELIVERY/Element-Magic-demo/`

- `ENCHANTE-Element-Magic-demo-with-voices.webm`: the compact copy to watch
  (VP9 + Opus).
- `ENCHANTE-Element-Magic-demo-MASTER-high-bitrate.webm`: the same recording at full
  quality (261 MB).
- `recording-log.json`: the timeline and which lines each guardian spoke.

It runs 3 min 37 s at 1280×720 and shows only Element Magic. The audio is the app's
own sound (the guardians' recorded voices, Pip and the effects), captured from the
page's Web Audio output. The production build was recorded in headless Chromium on
this laptop.

| Time | What plays |
|---|---|
| 0:00–0:04 | Opening |
| 0:04–0:37 | Fire: PYRATHOS, the Hat's phoenix |
| 0:38–1:11 | Water: NERATHYS, the sapphire dragon |
| 1:12–1:58 | Nature: AURELIA |
| 1:59–2:32 | Lightning: KAELUM |
| 2:34–3:08 | Ice: NIVARA |
| 3:09–3:37 | Quick switching: fire → lightning → water |

Every guardian speaks its announcement, introduction, signature, reaction and farewell,
each with a caption.

How it was made, and what it does not show:
- The camera was a synthetic feed and the awakenings were started through the app's
  command API, so no hands appear.
- The greeting needs a real open palm, so it is not in the video. It is covered by the
  tests.
- Recording put extra load on the laptop, and auto quality dropped to Low from the
  nature scene onward.
- The pass-1 video above is kept.

## Pass 6 (owner feedback, 26 Dec 2026)

- **Ice, NIVARA:** rebuilt the fox's shape.
  - Fuller, fluffier body and thicker legs.
  - Three kitsune tails, each a smooth taper from a slim root to a fine lavender point, rising in a flame-like curve (no more paddle-shaped tails).
  - Brighter white and lavender coat.
  - Larger eyes with dark rims and a catchlight, and a bigger black nose.
  - Calmer tail sway and a narrower fan.
- **Water, NERATHYS:** no legs or claws now; it is a serpent.
  - It moves calmly: a gentle rise, one slow arc, then a slow side-to-side sway.
  - Its body floats in an S, with a slow wave rolling down it, instead of hanging straight down.
- **Nature, AURELIA:** her eyes are larger, almond-shaped and dark-rimmed, with emerald irises and a catchlight.
  - The long, horse-like tail is replaced by a short, bushy deer's tail: russet on top, cream-white underneath, held down.
- **Fire, PYRATHOS:** after its cry the phoenix keeps roaming the sky until it leaves.
  - It flies long, sweeping, never-repeating loops across the sky, nearer and farther, kept inside the frame.
- **Smooth hands (every magic):** the drawn hands now glide between camera results (`src/vision/handGlide.ts`) instead of stepping 15–30 times a second.
  - Gesture recognition still reads the tracked hands directly, so gestures behave exactly as before.
  - Covered by `tests/handGlide.test.ts`.
- **Unchanged:** the Dragon Egg, the Hat's phoenix, the other magics and the camera code.
- **Known issue (not new):** three.js can log a harmless "isReady" error when a guardian is disposed while its shaders are still compiling, for example when spells are re-cast very quickly.

## Pass 7 (owner feedback, 26 Dec 2026)

- **Ice:** NIVARA is now a **snow leopard** (`src/world/creatures/leopard/`), replacing the fox as the default. The fox is kept and still works with `?icefox`.
  - It has thick shell fur with rosettes painted from its own body shape, a white belly, and a long thick tail with dark rings and a dark tip.
  - Scales of living ice run along its spine and over its shoulders, and a crest of ice crystals sits on its brow. They glow when it awakens and when it roars.
  - Its jaw is on its own bone and opens to roar, showing four fangs, a dark mouth and a tongue. It has white whiskers and ice-blue eyes with round pupils.
  - It **throws ice**: a volley of 16 ice shards flies out of its roar toward you, when it awakens and again at its signature (`src/world/kingdoms/ice/iceShards.ts`, one instanced draw).
  - New lines for NIVARA ("I am the snow leopard of the frozen peaks. My fangs are frost, and my roar is ice." / "Fang and frost! Feel the ice!") and for Pip. A snarling roar replaces the fox's bark.
- **Water:** the cast is now one round **circle** of the casting hand (it was four side-to-side waves). The surge shows simple round ripples of light spreading from where the dragon then rises.
- **Nature, AURELIA:**
  - Its eyes are larger and almond-shaped, with long dark lashes (a new `lashes` option in `guardian/eyes.ts`; no other creature uses it), emerald irises with a dark brown outer ring, and a catchlight.
  - Its tail is longer and fuller, carried out behind, russet on top and white underneath.
- **Recordings removed** (replaced by the new circle wording): `0httvqg`, `0q8ull8` and `0tns0pn` (the "wave your hand side to side, like the sea" hints). They remain in git history.
- **Recordings added:** 34 Pip lines; `nivara-intro` and `nivara-signature` were re-recorded.
- **Tests:** `tests/snowLeopard.test.ts` covers the default guardian, its bones and its markings.
- **Note:** taking screenshots of the nature scene at High quality timed out while the app was also open in Chrome on the same GPU. At Medium it worked normally.

## Pass 8 (owner feedback with four reference pictures, 26 Dec 2026)

Each guardian now follows its reference picture, and the old look it replaces is gone.
The other magics are untouched. The Never-Ending Hat still has its one-eyed phoenix, and
the Dragon Egg's palettes are unchanged.

- **PYRATHOS:** now has two eyes. The second eye is a mirror of the first on the other side
  of the head. Each eye shows when its side of the head faces you (both show front-on).
  This is the `twoEyes` option on `PhoenixGL`/`PhoenixLink`, and only PYRATHOS sets it.
- **NIVARA** (reference 1, the armoured snow leopard):
  - The ice scales and brow crest are removed.
  - It now wears silver armour made in code: a helm with a nose guard, cheek plates and a
    blue diamond gem; a breastplate with three gems; a gorget; two-layer pauldrons; seven
    back plates over a blue drape held by two leather straps; and greaves on all four legs.
  - The armour has engraved filigree, and its glowing runes and gems brighten when it
    awakens and when it roars.
  - Frost wisps swirl round it.
  - The fangs show only while the jaw is open (its roars). New test: `tests/snowLeopard.test.ts`.
  - The ice throw is unchanged.
  - Files: `src/world/creatures/leopard/armorTextures.ts` (new) and `SnowLeopard.ts`.
- **KAELUM** (reference 4):
  - The coat is charcoal with silver tips instead of storm-blue.
  - Glowing blue runes sit on its chest, shoulders, forelegs, thighs and hind legs.
  - Lightning crackles round the runes.
  - A dark engraved collar with studs, glowing runes and a storm-gem sits at its throat.
  - The kingdom's arcs over its body fire more often.
  - Files: `src/world/creatures/wolf/stormMarks.ts` (new), `StormWolf.ts`, `anatomy.ts`,
    and `StormKingdom.ts` (wolf arcs).
- **AURELIA** (reference 3):
  - The coat is pale cream-gold, with a fluffy white ruff and chest and a white muzzle
    (the nose stays black).
  - Dark brown eyes replace the emerald ones.
  - The tail is short, cream with a white underside.
  - Clear crystals hang from the antlers, replacing the amber seed-lights.
  - The ivy garland is replaced by a necklace of golden vines with an emerald pendant
    that glows with her magic.
  - The body was re-baked.
- **NERATHYS** (reference 2):
  - The 'sapphire' palette is now pearlescent white-silver with a thin-film lilac and
    blue sheen. Only NERATHYS uses it.
  - Translucent fin frills replace the dorsal spikes and run along its silhouette into a
    great tail fin with a lower lobe.
  - There are fans of frill either side of the head and two paddling pectoral fins.
  - The head is more slender.
  - The subtitle is now 'The Pearl Sea Dragon'.
- **Camera quality and lag:**
  - The person cut-out drawn over the worlds now uses the live camera picture every
    frame. Before, it used the snapshot that came with each segmentation result, so it
    only updated at the slower segmentation rate and looked laggy.
  - The cut-out mask is sharper: 320 px wide instead of 192.
  - Vanish Trick still uses its own snapshot, unchanged.

Voice lines changed (recorded offline with Kokoro):

- NIVARA: 'Nivara. The snow leopard of the frozen peaks, in her armour of silver and ice.
  Look at those glowing runes!'
- NERATHYS: 'Nerathys. The pearl sea dragon. Look at its fins, flowing like silk in the
  water.'

### Files deleted in pass 8

These are Pip recordings of lines that no longer exist. The generator removes recordings
that are not in `lines.json`.

- `public/voice/00jcxx5.mp3`: "Nivara. The snow leopard of the frozen peaks. Look at those fangs... and the ice growing on her back!"
- `public/voice/015nbns.mp3`: "The snow leopard of the frozen peaks."
- `public/voice/10k5mmt.mp3`: "Look at those fangs..."
- `public/voice/0ttv08t.mp3`: "and the ice growing on her back!"
- `public/voice/0co3ogo.mp3`: "Nerathys. The sapphire sea dragon. Sailors used to pray they never met it."
- `public/voice/00y6sz2.mp3`: "The sapphire sea dragon."
- `public/voice/1fekwn7.mp3`: "Sailors used to pray they never met it."

## Pass 9 (owner feedback, 26 Dec 2026)

- **NIVARA: real and dangerous, not fluffy.**
  - The fur is now a sleek, short coat lying flat: about a third of the old length, finer
    and denser; only the tail stays thick.
  - The coat is smoky grey, not white, so the rosettes stand out.
  - Its face now has the dark tear lines of a big cat and a heavy brow angled down over
    narrowed, brighter eyes.
  - Its long fangs are bared all the time in a low snarl; they are now sharp-tipped,
    wide at the gum.
  - It carries its head low and stalking, with its ears pressed back.
  - The armour is unchanged.
- **NERATHYS shows its face and moves smoothly.**
  - Before, its head was rolled toward the camera like its back, so you saw only the top
    of its head. Now it holds its head level and turned three-quarters toward you, eased
    frame to frame (a new `face` pose option, used only by NERATHYS).
  - The dragon is now created and its shaders compiled while the ripples spread, not on
    its first visible frame.
  - Its eyes are a deeper blue.
- **Lag (whole show).**
  - At start-up the show painted 30 fire textures on the main thread "in idle moments".
    In a busy spell there is no idle time, so the browser forced one through about every
    2 s, each tens of ms: a stutter.
  - A CPU profile of the water scene (dev server, headless, GPU shared with an open Chrome
    tab, so indicative only) showed it as about 16% of main-thread time.
  - They are now painted in a worker (`src/effects/fireTex.worker.ts`; the maths moved to
    `fireTexPaint.ts`), with the same pixels, so the fire magics look exactly as before.
    Without workers, the old idle painting is still used.
  - In the same profile setup, main-thread idle time went from 1.7 s to 2.5 s of a 5.4 s
    sample. New test: `tests/fireTexPaint.test.ts`.
- **AURELIA: wood colour and a deer's tail.**
  - The coat is now a warm wood-brown with darker legs; the throat, chest, muzzle and rump
    stay white.
  - The antlers are dark bark, with the moss tint removed.
  - The tail is a real deer's tail: short, broad and flat, held down over the white rump,
    brown on top and white beneath, with a quick flick like a deer's.
  - The body was re-baked.

No files were deleted in pass 9.

## Pass 10 (owner feedback with a water-dragon picture, 26 Dec 2026)

- **Black eyes.** NIVARA and AURELIA now have glossy black eyeballs with a bright glint.
  NIVARA keeps only a faint thread of ice-blue round the pupil; AURELIA a hint of deep
  brown.
- **NERATHYS remade from the owner's picture**, on the Dragon Egg's living-water dragon
  (the `tide` look):
  - Its body is deep moving water, not pearl scales. Thin lines of white foam stream along
    it and round it, and its back is whitest along the crest.
  - The water is dense: 90% opaque, so it is never see-through.
  - Its head is water with foam lines running back over it.
  - The frills are spikier, like breaking spray, with a bigger mane fan on the head.
  - Its eyes glow ice-blue; its jaws stay open with fangs bared and open wide when it roars.
  - It coils more deeply.
  - The new `dense` option only affects the 'sapphire' palette, which only NERATHYS uses;
    the Dragon Egg's own palettes are unchanged.
  - The subtitle is now 'The Dragon of the Living Sea'.
  - Pip's line is now 'Nerathys. The dragon of the living sea. Its whole body is made of
    water!'
- **Performance.** Each fur shell is one more draw of the whole body.
  - NIVARA's coat is now short, so it uses 4/3/2 shells (High/Medium/Low) instead of 7/5/3.
  - KAELUM uses 5 shells on High instead of 6.
  - AURELIA uses 4 shells on High instead of 5.

### Files deleted in pass 10

- Pip recordings of the old NERATHYS line (replaced):
  - `public/voice/0uvxjbh.mp3`: "Nerathys. The pearl sea dragon. Look at its fins, flowing like silk in the water."
  - `public/voice/17qbtpc.mp3`: "The pearl sea dragon."
  - `public/voice/0ql48ss.mp3`: "Look at its fins, flowing like silk in the water."
- Leftovers outside the repository. The owner asked for unnecessary files to be deleted.
  Each folder was checked first for junctions/links (none) and none was a registered git
  worktree:
  - `D:/Enchante-wt-test`: an old test worktree copy, 74 MB.
  - `D:/Enchante-wt-test-shots`: two old screenshots.
  - `D:/enchante-verify-f208284` and `D:/enchante-verify-13ad473`: clean checkouts used to
    verify older commits, about 480 MB each.
  - `D:/enchante-voice-tools/scratch-from-C`: old temporary build outputs and demo frames.
  - `D:/ENCHANTE_DELIVERY/Enchante-source-5a6d154.zip`, `-f208284.zip`, `-8368b47.zip`:
    older source archives, superseded by `Enchante-source-13ad473.zip`, which is kept, as
    is the demo video.
- Nothing inside the project's source was removed.

## Pass 11 (owner feedback with the "Nerathys · The Water Dragon" sheet, 26 Dec 2026)

- **The creatures no longer speak.** The guardians' spoken lines and their captions are
  off. Their roars, calls, snarls and howls stay, and Pip still names them. The code and
  the recordings in `public/voice/guardians` are kept; `?guardianspeak` turns the lines
  back on (`guardiansSpeakFrom` in `src/audio/GuardianVoice.ts`, with a test).
- **NERATHYS follows the owner's character sheet.** It is still the Dragon Egg's dragon
  (DragonGL) in the 'sapphire' palette, which only NERATHYS uses:
  - iridescent sea-blue scales with a teal sheen (new `seaSheen` option) instead of a body
    of water;
  - a cream belly of broad plates;
  - wide translucent aqua wings (`wingSpan` 1.3), beating slowly;
  - pale antler horns with tines (new `antlers` option);
  - fin fans by the head (gentler than before), whiskers, no silver mane;
  - four clawed legs, a fin ridge down its back and a fin-tipped tail;
  - a stouter chest and belly (new `girth` option).
  - In its hover it turns its chest toward you (new `show` pose option: 0 keeps the old
    view of its back, which every other user of DragonGL still gets), wings spread, its
    tail curling round to the right, away from you in the bottom-left corner.
  - The subtitle is now 'The Water Dragon'. Pip's line is now 'Nerathys, the water
    dragon! Look at its shimmering wings!' (re-recorded).
  - Every new option is off unless a palette sets it, so the Dragon Egg's dragons and
    the fire kingdom's dragon are unchanged.
- **Camera and lighting in the 3D worlds.**
  - No film grain over a 3D kingdom, and the vignette is 30% as strong there: you stand
    in the world's bottom-left corner, which the vignette was darkening. Other magics keep
    their look.
  - The cut-out of you (`PersonLayer`) now starts at 50% confidence instead of 38%, so the
    fringe where the room showed round your edge is gone.
  - Checked with a test camera feed made from MediaPipe's sample portrait (kept outside
    the repository): the person in the corner is brighter and the red fringe from the room
    behind them is gone.

### Files deleted in pass 11

- Pip recordings of the old NERATHYS line (replaced):
  - `public/voice/0ihs104.mp3`: "Nerathys. The dragon of the living sea. Its whole body is made of water!"
  - `public/voice/10sod0h.mp3`: "Nerathys."
  - `public/voice/1lssa6i.mp3`: "Its whole body is made of water!"
  - `public/voice/1q7bqin.mp3`: "The dragon of the living sea."
- Nothing else was removed.

## Pass 12 (the owner's "Final magic experience refinement" brief, 29 Dec 2026)

Where the brief reversed an earlier wish, the brief wins, and the earlier version
is kept behind a flag:

| Earlier wish | Now | Earlier version |
|---|---|---|
| "I don't want creature speaking" | every guardian speaks | `?guardianquiet` |
| the winged water-dragon sheet | an Eastern, wingless water dragon | `?wingeddragon` |
| NIVARA in silver armour | a plain snow leopard | `?leopardarmor` |
| 19 photo animals in the Hat | six fluffy puppet creatures | `?hatphotos` |
| black eyeballs for NIVARA | icy-blue irises in dark eyeballs | (both kept in one eye) |

### Element Magic

- **Stage time.** Each guardian is now on stage for about 15 s (`GUARDIAN_HOLD_S` 13 s
  after its emergence), and each choreography is timed to fit that.
- **PYRATHOS** (the Hat's phoenix):
  - It rises from the flame ring, spreads its wings and roams the sky.
  - New: a fire burst at 11 s (two rings of flame tongues and an ember storm) before it flies off.
- **NERATHYS** is an Eastern dragon on the Dragon Egg's `DragonGL`, using the new
  `sapphire` palette:
  - Body: sapphire back, royal-blue and turquoise sides, a pearl-white belly.
  - Head and fins: antlers, a mane, fins and whiskers.
  - It is opaque.
  - Sequence: it rises from the ripples and turns its head to you, holds while it
    breathes a stream of water with spray, swims one full circle through bubbles,
    roars, and ends in a coiled pose.
  - The winged sheet dragon is the `seawing` palette, behind `?wingeddragon`.
- **AURELIA**:
  - Coat: chestnut-brown, with larger golden-yellow patches and a cream throat and underside.
  - The fur is deeper chestnut at the roots, with less sheen, so it no longer washes out to tan in the forest's haze.
  - Her rear is now near the start of her cycle.
  - Plant density on Medium is 0.7×.
- **NIVARA**:
  - Fur: white and icy-silver, with bolder black rosettes.
  - Eyes: icy-blue irises in dark eyeballs.
  - Her armour is hidden by default (`?leopardarmor`).
- **KAELUM**: its fur tips were near-white and sparse, which looked see-through.
  They are now darker and denser, so the wolf reads opaque.
- **Voices.** Every guardian speaks, in its own Kokoro voice:
  - It says the brief's line as it rises ("I am Kaelum, the storm guardian. Can you feel the thunder calling?").
  - Then its signature after its big moment, one line for you (a greeting for an open hand, or a reaction), and its farewell.
  - The director fits all of these into the ~15 s and drops the signature rather than let it push the farewell late.
  - NERATHYS, AURELIA, NIVARA and PYRATHOS speak a little faster, so their longer introductions fit.
  - Pip reacts with the brief's lines ("Oh! Did you see those wings?", "Nerathys is quite the
    show-off today!", "Aurelia makes even the forest jealous!", "Brrr! Nivara brought the
    entire winter with her!", "Okay, Kaelum! We get it! You love thunder!").
  - The guardians now follow the voice switch in Settings (captions only when it is off).
  - With sound muted, the browser's fallback voice stays silent too.

### The camera's darkness

- **Measured:** on the normal 2D path the stage is not darker than the camera. In the
  centre of the picture, the camera's mean luminance was 60.8 and the stage's 63.6.
- **The real causes**, both in the WebGL compositor:
  - In a 3D kingdom, the moonlit exposure (0.84) and the vignette also fell on your
    cut-out in the corner.
  - With the opt-in cinematic setting, the camera picture got that exposure and a heavy
    vignette, down to 0.2× brightness at the corners.
- **The fixes:**
  - Your corner is kept out of the exposure, the purple shadow tint and the vignette (`camK` in the final shader).
  - Over the camera, the cinematic exposure is nearly 1, and the vignette is 0.4× its strength.
  - Where the camera reports the controls, it is asked for continuous auto-exposure and
    white balance (`tuneCamera` in `src/vision/camera.ts`).
  - No brightness filter was added.

### Heart Magic

- **Detection:** the finger-heart score is smoothed, so one jittery frame neither starts nor
  drops the pose. A finger curled toward the camera now counts as folded.
- **The hearts:** larger, medium-transparent hearts in pink, rose, lavender and soft red.
- **Hearts into flowers:** as a heart fades it sheds petals, glows, bursts into a ring of
  blossoms, and its petals float away.

### The Never-Ending Hat

- **The cast:** six fluffy puppet creatures (`src/show/hat/fluffy.ts`): a fox kit, a bunny,
  a kitten, a baby deer, a glowing moon-puff and a winged kitten.
- **How they are drawn:** every part (body, head, ears, legs, tail, wings) is painted once
  into a cached fur sprite. Each frame only places them, at about 0.5 ms a creature in a
  headless GPU test.
- **How they move:**
  - Their big glossy eyes blink and look about.
  - Ears twitch and wiggle, tails swish, legs run, and they tuck into their leaps.
  - The flyers flap their wings.
  - They watch a new friend climb out of the hat and nuzzle each other.
  - The fox kit and the kitten get the zoomies.
- **What is unchanged:** the phoenix and the dragon. The photo animals are behind `?hatphotos`.

### Snow Globe

- **Changing the weather:** a shake of BOTH hands (`TwoHandShake` in
  `src/show/snowglobe/climate.ts`) changes the weather inside: snow → aurora (green,
  turquoise, blue, violet and soft-pink ribbons, in the room's sky too) → spring petals
  and flowers → autumn leaves → a starry night → rain → a fantasy glow.
- **The room:** each new weather spills into the room for a few seconds. A hard shake
  bursts it across the room.
- **One hand:** shaking one hand only stirs the snow, and Pip says to use both hands.

### Magical Mirror

- **Gestures:**
  - The mist clears by itself after about 2.4 s; waving only makes it quicker.
  - Moving a hand left or right (a flick, or a slow move of 0.2 view units) changes the
    world and the light on you: starlight, sparkles, a glow or shifting colours.
  - Holding the palm on the glass still reveals the transformation.
  - Both palms on the glass give a special burst of every light.

### Measurements

These were taken headless, on Medium, with the test camera feed. They are indicative
only: the GPU is shared and the numbers are noisy.

| Guardian | Before this pass (fps) | After (fps) |
|---|---|---|
| fire | 43.9 | 43.7 |
| water | 40.5 | 46.1 |
| nature | 17.0 | 27.3 |
| ice | 39.0 | 32.9 |
| lightning | 40.3 | 38.9 |

- **Nature** gained the most, from the plant density on Medium and the re-baked bodies:
  stale bakes had made the worker re-mesh bodies on the device.
- **Ice** measured lower in this run. Nothing in its scene got heavier, so treat it as
  noise until it is measured on the owner's laptop.

### Files deleted

These Pip recordings were removed by `scripts/voice/generate.py` because their lines
changed (each was replaced by a recording of the new line). No source or asset file
was deleted.

| File | Its old line |
|---|---|
| `public/voice/01oi2e0.mp3` | The snow leopard of the frozen peaks, in her armour of silver and ice. |
| `public/voice/039nzsf.mp3` | Nivara. The snow leopard of the frozen peaks, in her armour of silver and ice. Look at those glowing runes! |
| `public/voice/03s0fth.mp3` | Nerathys, the water dragon! |
| `public/voice/0kc6qxf.mp3` | what happens? |
| `public/voice/0mgk1mf.mp3` | Shake it HARD... what happens? |
| `public/voice/0p2hmux.mp3` | When it howls, the whole sky answers. |
| `public/voice/0q0li55.mp3` | Shake hard again for more snow, or two fists to melt it |
| `public/voice/0tufvgq.mp3` | Aurelia. The deer god of the forest. Her antlers are a living tree. |
| `public/voice/0yvomdf.mp3` | Pyrathos. The eternal phoenix. Every time it burns, it is born again. |
| `public/voice/11bave7.mp3` | Look at those glowing runes! |
| `public/voice/15rswv3.mp3` | Shake your hands to make it snow |
| `public/voice/1bf14h0.mp3` | The eternal phoenix. |
| `public/voice/1elc8qp.mp3` | The deer god of the forest. |
| `public/voice/1g6smvr.mp3` | Nerathys, the water dragon! Look at its shimmering wings! |
| `public/voice/1ggd9um.mp3` | Kaelum. The storm wolf of the thunder peaks. When it howls, the whole sky answers. |
| `public/voice/1hf1zja.mp3` | The glass is misty: wave your hand over it to wipe the mist away |
| `public/voice/1j107pp.mp3` | The storm wolf of the thunder peaks. |
| `public/voice/1klmp89.mp3` | Look at its shimmering wings! |
| `public/voice/1lgrw1u.mp3` | Nivara. |
| `public/voice/1p38qnc.mp3` | Every time it burns, it is born again. |
| `public/voice/1rtyg1f.mp3` | Shake it HARD... |
| `public/voice/1xd0div.mp3` | Her antlers are a living tree. |
| `public/voice/1xt0g6g.mp3` | Kaelum. |
| `public/voice/1yf90ne.mp3` | Aurelia. |

## Pass 12b (the owner's second task: "improve website UI and design, performance and surprises", 29 Dec 2026)

- **Surprises:**
  - A guardian sometimes leaves a gift as it goes (`src/show/awakening/guardianGift.ts`,
    40% of awakenings): a glowing token of its element floats down and bursts into its
    magic, and Pip says what it is.
  - About one Hat creature in seven is shiny: a rainbow glow and a sparkle trail, and
    Pip notices.
- **UI and design:**
  - On phones the É of the title was clipped (the gold is a background clipped to the
    text, and the line box ended above the accent). It now has room above the letters.
  - The privacy note on the welcome screen has a soft veil, so it stays legible over the
    flower art on small screens.
  - The phone toolbar already scrolls sideways with a fade, so it is left as it is.
- **Performance:**
  - A 3D kingdom starts loading once its element has been chosen for 1.2 s, instead of at
    once. The default element (fire) used to start a ~10 s load, shaders and all, for
    everyone who opened Element Magic only to choose another element. Casting still
    loads at once.
  - Measured, then reverted: leaving out the far rocks in the forest. It only took the
    drawn triangles from 821k to 811k (the far rocks were mostly out of view already),
    so it was not worth the change.
- **Commands** (the command vocabulary, also used for the demo): `globe-show`,
  `globe-weather`, `finger-heart`. A globe made by command stays in the middle until two
  fists, or until real hands take it.
- **No files were deleted in this part.**

## Pass 13 (the owner's "improve models performance and Pip's dialogues", 29 Dec 2026)

- **Guardian performance (the forest deer):** every frame, the deer's update switched
  shadow casting on for *every* mesh on her body, so the outer fur shells (the fur code
  meant only the first to cast), the 28 antler crystals, their threads and the eye glints
  were all drawn a second time into the shadow map. Now only the parts chosen when she is
  built (body, first fur shell, antlers, hair) follow the reveal, and parts smaller than
  ~4.5 cm never cast. Counted headless on this machine (Medium): a shadow frame (every
  other frame) went from 176 to 124 draw calls and from ~859k to ~738k triangles. The time
  this saves could not be measured reliably here: in an A/B in one session (old and new
  behaviour alternated four times, 30 synced renders each) the two were equal within the
  noise, and the same frame cost drifted from ~17 ms to ~35 ms over the session as the
  machine warmed up. So this removes wasted work; it is not claimed as an fps gain. No other
  creature had the pattern (each sets its shadow flags once, when built).
- **Measured and left alone:** sharper shadow filtering (PCF instead of PCF-soft) and
  plants not receiving shadows made no measurable difference; the adaptive render scale
  already steps down once when the forest is slow. The hand-tracking pipeline (hands in
  their own worker, body models on the CPU) was already tuned and is unchanged.
- **Pip's dialogues** (`src/show/fairy/pipMemory.ts`, `MEMORY_POOLS` in personality.ts):
  - First visit: she introduces herself. Return visit: "welcome back" lines (one for a
    return after two weeks or more); a night-owl line late in the evening and a morning
    line. "Welcome back to the magic show!" is no longer said to a first-time visitor.
  - She remembers her last 160 lines across visits (as short hashes, in localStorage) and
    prefers lines you have not heard lately, so a new visit does not open with the last
    visit's jokes.
  - A spell chosen again after it was finished this visit gets its own lines ("Snow Globe
    again? I knew you'd miss it!"); the 3rd, 5th, 8th and 12th finished spell get a
    milestone line; meeting all five guardians (across visits) gets a one-time
    celebration. Guide mode has calm versions.
  - 126 new recordings in `public/voice/` (Pip's voice, made locally with the same tools);
    every line has a recording.
  - Privacy: only Pip's own lines (as hashes), a visit count and date, and the guardians'
    element names are stored; nothing about the person or the camera.
- **No files were deleted in this part.**

## Pass 14 (the owner's "Eternal Awakening" brief: character design and cinematic composition, 30 Dec 2026)

The Grand Finale is now **the Eternal Awakening** (`src/show/finale/EternalAwakening.ts`,
`src/world/kingdoms/finale/`). Raise both hands (or the `finale-start` command) and all
five guardians come to you, in a 31 s sequence (`finaleTimeline.ts`):

| s | what happens |
|---|---|
| 0 – 2.2 | the violet realm fades in behind you; Pip: "They're ALL coming. For YOU!". Once it covers the room (1.9 s), your picture slides to the middle |
| 1.6 | **KAELUM**: thunder, a branching strike on the storm crag, the wolf there, lightning arcs crawling over it; it howls and the sky strikes again |
| 4.6 | **NIVARA**: a frozen portal, the snow leopard walks out across frost (prints under its paws), roars a frost wave |
| 7.6 | **AURELIA**: golden roots run out of the forest, the trees grow in, she walks out of them with flowers opening under her hooves; her antlers blaze and a ring of flowers blooms |
| 10.6 | **NERATHYS**: a turning ring of water high on the left; the dragon rises out of it and circles over you |
| 13.2 | **PYRATHOS**: a ring of flame high beside your head; the phoenix is born from it, spreads its wings and sweeps round the sky above you |
| 17.4 | all five as one: golden fire over your head, a water spiral round you, the leopard leaps and circles behind you, the deer rears in a ring of flowers, the wolf calls down strikes |
| 24.6 | they bow, and the two flyers leave to their own sides; Pip: "All five guardians, bowing to you…" |
| 25.4 | the title, in the sky above your head (at the bottom if there is no room above you) |
| 27.6 – 31 | the guardians fade; the title goes (28.2 – 28.8); you slide back to where you really are (from 28.8); the realm fades (29.4 – 31) and the room returns |

- **You are the centre.** While it plays, the show slides your cut-out to the exact middle
  of the stage, full height (`centresPerformer` on a trick; the Hat, Element Magic and the
  other picture spells still move you to the corner as before). If the top of your head is
  higher than a third of the way down, your picture is scaled down (to no less than 62 %)
  so there is sky above you for the two flyers. When you stand farther from the webcam
  (smaller in the picture) the realm's camera pulls back a little, so the guardians stay in
  proportion to you; the three on the ground turn their heads to you and follow you as you
  lean. (Tested only with a still photograph as the camera feed: see the notes below.)
- **Nothing crosses your face.** The flyers are the very same 3D birds and dragons as
  before (PYRATHOS: the Hat's PhoenixGL in its fire palette, with the two eyes asked for in
  Pass 8; NERATHYS: the Dragon Egg's DragonGL rig in its eastern sapphire palette: four
  clawed legs, antlers, mane, whiskers, fins, a pearl belly). Their paths keep to the sky
  above you and out to the sides, and a rule (`clearOfFace`, unit-tested: never over the
  face column below the head line, and no jumps) keeps their wings and hanging tails out of
  the box round your face. The deer, the leopard and the wolf stand behind you in the realm.
  The flashes, name cards, captions and the title stay at the sides and the bottom.
- **The three ground guardians are the same creatures as in Element Magic** (AURELIA:
  `Alicorn('sylvan')`; NIVARA: `SnowLeopard`; KAELUM: `StormWolf`), built once for the realm
  with shadows off (three at once).
- **Voices.** Each guardian says one new line in its own voice (5 new recordings in
  `public/voice/guardians/*-finale.mp3`, made locally with the same voice tools), queued so
  that no two voices, and never a guardian and Pip, talk at once; a line that cannot find a
  gap within 2.6 s is dropped. Pip has 4 new lines (recorded). The voice switch in Settings
  turns them into captions.
- **The classic finale is kept** as the fallback: it plays if WebGL is missing (after 4 s),
  if the realm fails to load or is not ready 40 s after you raise your hands, and always
  with `?classicfinale`.
- **The guided show** moves on after the bow (the finale reports "done" at the bow, and
  its progress reaches 100 % at the end).
- **Never two of you.** Your cut-out stays exactly over your own camera picture until the
  realm has covered it (1.9 s), and slides back over it before the realm fades at the end,
  so the camera picture and the cut-out are never both seen apart. Checked in frames of the
  final recording, every 0.3 - 0.8 s through the opening and the ending.
- **Light in the realm.** Its three ground guardians are lit by a key and a rim light, a
  hemisphere light and the storm's flash. Their own glow lights (one each, for their
  Element Magic kingdoms) are taken off here, and their glow stays in their materials;
  PYRATHOS's warmth is a tint of the hemisphere light. On Direct3D every light is compiled
  into every lit shader, so this cut the realm's shader compile from 24.3 s to 14.2 s and
  its first load from 39.5 s to 28.0 s (the same cold measurement before and after).
- **Two fixes outside the finale.** The lightning bolts' glow took `pow()` of a negative
  number, which is NaN on Direct3D and drew black dotted streaks along the bolts, in the
  storm kingdom too: now `pow(max(1. - d, 0.), 2.2)` (isolated black dots per frame, counted
  by script: up to 353 before, 0 - 18 after). And `PhoenixGL` now stays unseen until its
  first pose (see the stalls below); the Hat's phoenix and Element Magic's PYRATHOS were
  checked after it and appear and fly as before.

### Pass 14 performance (measured)

Headless Chromium on this laptop (Intel Iris Xe, Direct3D 11), Medium quality, 1280×720,
the real production build, a still photograph as the camera feed. Frame rates are counted
`requestAnimationFrame` callbacks, with nothing recording. Two runs each:

| during the finale | before the stall fixes | after |
|---|---|---|
| frame rate, median | 32.3 / 33.3 fps | 35.3 / 38.3 fps |
| frame rate, slowest second | 16.8 / 20.0 fps | 27.4 / 23.6 fps |
| stalls of 80 ms or more as a guardian arrives | 4 (92 - 217 ms) | none |

Before and after the finale the show runs at 60 fps. JS heap during the finale: 46 - 115
MB over all runs; the renderer holds at most 170 geometries and 32 textures.

- **The stalls, found with a CPU profile and fixed.** (1) three.js sorts what it draws by
  each mesh's bounding sphere, and a skinned mesh works its sphere out on the frame it is
  first drawn: every vertex through its bones, on the main thread, once for each layer of
  fur. That was 60 - 100 ms as KAELUM and AURELIA arrived. The realm now gives each
  guardian's skinned meshes their resting sphere while it loads. (2) PYRATHOS was made as
  it arrived and drawn on the next frame, which then waited about 150 ms for its shaders to
  link. Both flyers are now made when the finale starts, unseen until they come, so their
  shaders link beside the show.
- **What is left.** The remaining long tasks (one to three per run, 87 - 126 ms) fall
  between the entrances; in the profile they are garbage collection and the show's existing
  safety net, which draws the stage at 85 % (then 70 %) of its resolution after a few slow
  seconds and climbs back after smooth ones. Each switch resizes the canvas (30 - 60 ms,
  once or twice per finale on this machine).
- **Lighter guardians.** For the realm, all three are built at 75 % density and the leopard
  and the wolf one quality step coarser: 573k → 436k triangles, and the main thread's frame
  time in the finale went from 37 - 68 ms to 22 - 37 ms.
- **Loading.** The realm loads while you stand in the Grand Finale. From choosing it to
  ready took 7.6 - 15.1 s in the five latest runs; the slowest load measured in this pass
  took 44 s, so the show waits up to 40 s after you raise your hands before it plays the
  classic finale instead.

### Pass 14 videos

In `D:/ENCHANTE_DELIVERY/demo/eternal-awakening/` (1280×720, VP9 with the voices, recorded
headless from the production build, Medium, a still photograph as the camera feed):
`1-PYRATHOS-fire.webm`, `2-NERATHYS-water.webm`, `3-AURELIA-nature.webm`,
`4-NIVARA-ice.webm` and `5-KAELUM-lightning.webm` (each guardian alone, in Element Magic),
and `6-GRAND-FINALE-the-Eternal-Awakening.webm` (all five). The fire clip and the finale
are from the final build; clips 2 - 5 are from an earlier build the same evening, and
nothing they show has changed since. While recording, the painted rate drops to 21 - 24 fps
(the capture itself takes the time); the numbers above are without it.

### Pass 14 notes and limits

- **Not tested on a real webcam.** Every check used a still photograph as the camera feed,
  so the centring, the scaling and keeping clear of your face were checked on a person who
  does not move. Following you as you move and lean is checked in the code and by unit
  tests only.
- **KAELUM does not circle you.** The wolf's rig has no walk cycle: it commands the storm
  from its crag behind you. NIVARA does leap and circle behind you in the finale.
- **Found and left as they were.** In Element Magic, the caption's second line overlaps the
  "✦ MAGIC! ✦" badge at 720p, and NERATHYS briefly crosses the returning camera picture at
  the end of the water awakening. Element Magic's guardians are skinned the same way, so the
  bounding-sphere stall above probably happens there too as each one emerges; it was not
  changed or measured in this pass.
- **Changes already in the working tree.** `src/show/tricks/FinaleTrick.ts` held
  uncommitted changes this pass did not make: the classic finale's centre following your
  body, `wantsSegmentation`, and five 2D guardians drawn in the classic finale
  (`renderGuardians`). They are kept and committed with this pass, except that
  `wantsSegmentation` now asks for the segmentation model only while the Eternal Awakening
  plays or waits for the realm (it is only needed for your cut-out). The 2D guardians are
  drawn with additive blending, so their dark parts barely show.
- **Deleted:** nothing.

## Pass 15 (smoothness, errors and UI across every spell, 31 Dec 2026)

Measured with a script that opens every spell in turn (headless Chromium on this laptop,
Medium, 1280×720, a still photograph as the camera): frame rate over 4 s, main-thread
freezes of 80 ms or more, and console errors and warnings.

| spell | before | after |
|---|---|---|
| Flower Ritual (first spell of a visit) | freezes of 2.4 s, 1.4 s, 2.0 s | 0.1 s, 0.3 s, 0.6 s (the last is the browser making its WebGL context, once) |
| Element Magic | 22 fps, freezes up to 2.1 s | 57 – 59 fps, one of 0.17 s |
| Vanishing Spell | 41 fps, 13 freezes of 0.1 – 0.2 s | 58 – 60 fps, one of 0.1 s |
| Living Flower / Rose | 0.57 s / 0.67 s freeze | 0.2 – 0.3 s |
| Fireflies, Dragon Egg, Ghost, Mirror | freezes of 0.08 – 0.32 s | none |
| console | MediaPipe's routine lines logged as errors and warnings | none |

- **Every 3D effect waited for its shaders on its first frame** (flowers, rose, butterflies,
  baby dragon, the beast, Element Magic's elements, the phoenix and the eastern dragon), a
  freeze of up to 1.6 s on Direct3D. The GL layer now tracks the compiles it starts
  (`GLLayer.linked()`), and each link reports `ready` only once its shaders have linked;
  until then the spell keeps its 2D drawing, as it always did while loading.
- **Guardians emerging in Element Magic** no longer work out their skinned bounding spheres
  on their first frame (the fix from Pass 14, now in `WorldRenderer.load` for every kingdom).
- **The Magic Mirror's frame** was painted in one piece shortly after the start, reading its
  pixels back from the GPU (1.8 s); its canvas now stays in memory and the work is spread
  over three quiet moments, from 5 s in. The GL layer's questions to the driver are asked one
  per quiet moment from 6 s in (asked together within 3 s, the first waited about a second).
- **The Vanishing Spell** refills the unseen parts of the room 2× a second instead of 7×
  (each refill reads the plate back from the GPU: 40 – 90 ms).
- **MediaPipe's own log lines** ("INFO: Created TensorFlow Lite XNNPACK delegate", "W…
  feedback tensors") are dropped in the vision worker; other messages still show.
- **UI:** spell names in the spellbook wrap onto two lines instead of being cut off at
  1280 px; Pip's buttons fit on a phone; the guardians' spoken captions stay above the
  status ribbon and its "✦ Magic! ✦" pill.
- Checked: all 16 spells select and run their commands with no errors; the 3D rose, dome,
  butterflies, baby dragon and the Hat's phoenix still appear; 262 tests pass. Not tested on
  a real webcam. Deleted: nothing.
