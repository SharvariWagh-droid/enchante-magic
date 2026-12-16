# Preparing for a future AI Magic Assistant (and an AI Pip)

There is **no AI in ENCHANTÉ today**: no model calls, no backend, no fake
assistant. **Pip, the fairy companion, is scripted**: she picks hand-written
lines from pools, with cooldowns and no repeats. This document describes the seam that is already in the code, so a
voice or chat "magic assistant" can be added later without touching the
tracking, gestures or effects.

## The idea: one small vocabulary of spells

Everything a performer can do with a gesture can also be done by **name**,
through one command API:

```ts
engine.execute(cmd: ShowCommand): CommandResult   // trusted callers (UI, tests)
engine.perform(input: unknown): CommandResult     // untrusted callers (an assistant)
```

`perform()` first validates the input with `parseCommand()` against
`COMMAND_SCHEMA` (both in `src/show/commands.ts`), then calls `execute()`.
An assistant can therefore never do anything the UI cannot do:
- unknown command types are refused;
- missing, extra or out-of-vocabulary arguments are refused;
- the same stage rules as for gestures apply. For example, you cannot crown
  before the flower has bloomed, or reappear when you are not invisible.

Every result is `{ ok: boolean, message: string }`. The message is written in
plain words, so an assistant can say it back to the performer as it is
("The flower becomes a Lotus.", "Select the Vanishing spell first.").

## The vocabulary

| `type` | Arguments | Does |
|---|---|---|
| `select-spell` | `spell`: `ritual`, `vanish`, `butterflies`, `portal`, `heart`, `elements`, `living`, `hat`, `ghost`, `finale` | Switch the active spell. |
| `summon-wand` | – | The royal wand appears in the wand hand (spells that use the wand). |
| `dismiss-wand` | – | The wand fades away. |
| `summon-flower` | – | Ritual stage 2: a closed bud appears. |
| `transform-flower` | `species?`: `red-rose` … `lavender` (12 ids) | Ritual stage 3: next species, or a named one. |
| `bloom-flower` | – | Ritual stage 4: unfold the flower fully. |
| `crown` | – | Ritual stage 5: the petal explosion and the royal tiara. |
| `grow-living-flower` | – | Living Flower: plant the seed between the hands. |
| `release-living-flower` | – | Living Flower: send it flying into a petal rain. |
| `summon-hat` | – | Never-Ending Hat: the hat appears. |
| `swing-wand` | – | Never-Ending Hat: one swing (next animal, the fail, Phoenix, Dragon…). |
| `hat-animal` | `animal`: one of the 19 animal ids | Pull a named animal out of the hat. |
| `ghost-skip` | – | Ghost: go straight to the reveal. |
| `ghost-replay` | – | Ghost: play the surprise again. |
| `face-filter` | `filter`: `big-eyes`, `tiny-nose`, `moustache`, `bunny`, `cat`, `cheeks`, `big-smile`, `crown`, `ghost-face`, `alien` | Choose the ghost's face filter. |
| `vanish` | – | Start the Vanishing spell (needs that spell selected). |
| `reappear` | – | Return from invisibility. |
| `reset` | – | Reset the whole stage (wand, ritual, effects). |
| `set-element` | `element`: `fire`, `ice`, `water`, `nature`, `lightning` | Choose the element for Elemental Magic. |
| `set-quality` | `quality`: `auto`, `low`, `medium`, `high` | Effects quality. |
| `pause` | `paused`: boolean | Pause or resume. |

`COMMAND_SCHEMA` is plain data. It can be turned directly into the tool
definition an LLM needs: one tool per command, or one `cast_spell` tool whose
`type` is an enum. A unit test keeps the species list in the schema in step
with the flower renderer.

## How an assistant would plug in (suggested design)

```
microphone / text box
        │  speech-to-text (browser Web Speech API, or a server)
        ▼
assistant (LLM with ONE tool: cast_spell(command))
        │  tool call → JSON
        ▼
engine.perform(json)  ──►  { ok, message }  ──► back to the LLM ──► spoken reply
```

1. **Keep the key on a server.** Never put an API key in this front-end.
   A tiny backend endpoint, e.g. `POST /assistant`, holds the key, calls the
   model with `COMMAND_SCHEMA` as the tool definition, and returns the tool
   calls to the page. The page runs them with `engine.perform()`.
2. **Give the model the live state.** `engine.inspect()` returns the active
   spell, ritual stage, species, bloom progress and so on. Send the relevant
   parts with each request, so the assistant knows that "make it bloom" only
   works once a flower exists.
3. **Let gestures win.** The performer's hands stay the primary controller;
   assistant commands go through the same stage gates.
4. **Privacy.** Today nothing leaves the browser. An assistant would send
   text, and optionally audio, to a server. Make that opt-in and say so in the UI.

Stage rules hold in time as well: a command that arrives too early is refused
with a message saying what to wait for, so an assistant can simply retry.

Example: the performer says "turn it into a lotus and let it bloom". The
model returns two tool calls:

```json
[{ "type": "transform-flower", "species": "lotus" }, { "type": "bloom-flower" }]
```

and the page answers "The flower becomes a Lotus." / "The flower unfolds."

## Making Pip an AI fairy (future)

Pip is split into a **body** and a **voice**, so the voice can be replaced
without touching her animation:

```
show events ──► FairyCue ──► FairyPersonality.respond(cue, ctx) ──► FairyLine ──► FairyCompanion
(steps, fails,   (typed,        today: ScriptedPersonality            {text, mood,    (flies, speaks,
 wrong hand…)     small)        future: an AI personality             action, hold}   acts it out)
```

- `src/show/fairy/personality.ts` defines `FairyCue` (what happened: `step`,
  `success`, `fail`, `wrong-hand`, `struggle`, `animal`, `legend`, `ghost`,
  `help`…), `FairyLine` (what she says, her mood and a physical action) and
  the interface:

  ```ts
  interface FairyPersonality {
    respond(cue: FairyCue, ctx: PersonalityContext): FairyLine | null;
  }
  ```
- `FairyCompanion.ts` is the body. It decides **when** she may speak (priority
  and cooldowns, so a story line is never cut off), where she flies, and keeps
  her off your face and hands. It only ever reads finished lines.

An AI personality would:
1. Implement `FairyPersonality`. Because `respond` is synchronous and the frame
   loop must never wait, it returns a scripted line immediately (or `null`)
   and sends the cue plus `engine.inspect()` state to a **server endpoint**
   that holds the API key. When the model's answer arrives, it is queued and
   handed to the companion on the next cue or idle moment.
2. Ask the model for **structured output** matching `FairyLine`
   (`text` ≤ 90 characters, `mood` and `action` from the fixed enums), and
   validate it before use. Anything invalid falls back to the scripted line.
3. Keep the two modes as hard rules outside the model: in **Quiet Guide** the
   AI is only asked for `help` cues.
4. Optionally let Pip *act*: give the same model the `cast_spell` tool above,
   so "Pip, turn it into a lotus!" goes through `engine.perform()` with all the
   stage rules.
5. Never send camera frames. Cues and state are small text; that keeps it
   private and cheap. Make the AI voice opt-in and say so in the UI.

The scripted personality stays as the offline fallback, so the show always works.

## Adding a new spell later

1. Implement the `Trick` interface (`src/show/types.ts`) in `src/show/tricks/`.
   If it needs the wand, set `usesWand = true` and read `ctx.wand` (pose, tip,
   twirl, `aimAt()`, `beam()`). Do **not** create a second wand.
2. Register it in `ShowEngine.tricks` and in the catalogue (`src/show/tricks.ts`).
3. If it should be scriptable, add a command to `ShowCommand`, a row to
   `COMMAND_SCHEMA` and a `case` in `ShowEngine.execute()`.

## Trying it now (developer console)

Open the app with `?debug`, start the show, then in the browser console:

```js
__enchante.perform({ type: 'select-spell', spell: 'ritual' })
__enchante.perform({ type: 'summon-wand' })
__enchante.perform({ type: 'summon-flower' })
__enchante.perform({ type: 'transform-flower', species: 'stargazer' })
__enchante.perform({ type: 'bloom-flower' })
// the bloom unfolds over ~2–3 s, then the clap sound plays; until then:
__enchante.perform({ type: 'crown' })   // → { ok: false, message: 'The flower is still blooming — wait for the clap…' }
// a few seconds later:
__enchante.perform({ type: 'crown' })   // → { ok: true, message: 'Petals rise to crown you.' }
__enchante.perform({ type: 'select-spell', spell: 'hat' })
__enchante.perform({ type: 'summon-hat' })
__enchante.perform({ type: 'hat-animal', animal: 'panda' })
__enchante.perform({ type: 'select-spell', spell: 'ghost' })
__enchante.perform({ type: 'ghost-skip' })
__enchante.perform({ type: 'face-filter', filter: 'bunny' })
__enchante.perform({ type: 'fly-to-the-moon' })   // → { ok: false, message: 'Unknown command type …' }
```
