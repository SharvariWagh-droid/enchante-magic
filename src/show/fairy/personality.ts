/**
 * The fairy's personality: WHAT she says and how she feels about it.
 *
 * Kept apart from how she is drawn and how she flies (FairyCompanion), so it
 * can later be replaced by a language-model-backed personality without
 * touching the rendering. The current implementation is a plain scripted
 * line picker — it is not AI, and the app never claims it is.
 */

export type FairyMode = 'mischief' | 'guide';

export type FairyMood = 'happy' | 'excited' | 'surprised' | 'laughing' | 'worried' | 'sly' | 'helpful' | 'sleepy';

/** Things that happen in the show which the fairy may react to. */
export type FairyCue =
  | { kind: 'hello' }
  | { kind: 'step' } // the user completed a step of the current spell
  | { kind: 'success'; spell?: string } // a spell finished beautifully
  | { kind: 'fail' } // something went wrong (or was staged to)
  | { kind: 'wrong-hand'; expected: 'left' | 'right' }
  | { kind: 'rotate-wrist' }
  | { kind: 'struggle'; instruction: string }
  | { kind: 'no-hands' }
  /** the hand is there but badly placed for the camera (Guide coaching) */
  | { kind: 'placement'; issue: PlacementIssue; shape?: string }
  | { kind: 'spell-change'; spell: string }
  | { kind: 'flower-transform'; species: string }
  | { kind: 'animal'; animal: string }
  | { kind: 'legend'; creature: 'phoenix' | 'dragon' }
  | { kind: 'idle' }
  | { kind: 'poke' }
  | { kind: 'mode'; mode: FairyMode }
  | { kind: 'help'; instruction: string } // the user explicitly asked
  | { kind: 'ghost'; beat: GhostBeat; at?: { x: number; y: number; r: number }; filter?: string }
  | { kind: 'awaken'; element: AwakenElement; beat: AwakenBeat }
  | { kind: 'universe'; beat: UniverseBeat; line?: string }
  | { kind: 'dragon'; beat: DragonBeat; stage?: number; line?: string }
  | { kind: 'rose'; beat: RoseBeat }
  | { kind: 'mirror'; beat: MirrorBeat; line?: string }
  | { kind: 'prank'; beat: PrankBeat }
  | { kind: 'umbrella'; beat: UmbrellaBeat; line?: string }
  | { kind: 'lantern'; beat: LanternBeat }
  | { kind: 'vanish'; beat: VanishBeat }
  /** the newer spells: `key` is 'spell:beat', see MAGIC_LINES */
  | { kind: 'magic'; key: MagicKey };

export type LanternBeat = 'appear' | 'release' | 'wish' | 'hint-lift' | 'bye';
export type VanishBeat = 'ready' | 'start' | 'gone' | 'still-gone' | 'back';

/** the Butterflies' beats (the cue kind keeps its old name, 'umbrella') */
export type UmbrellaBeat = 'swarm' | 'land' | 'garden' | 'bye' | 'hint-palms' | 'hint-garden';

/** the Elemental Awakening's beats (a secret second level of each element) */
export type AwakenBeat = 'tease' | 'hint' | 'surge' | 'cut' | 'split' | 'emerge' | 'after' | 'auto';
export type AwakenElement = 'fire' | 'ice' | 'water' | 'nature' | 'lightning';
/** the moments of the Pocket-Sized Universe */
export type UniverseBeat = 'galaxy' | 'chant' | 'scene' | 'home' | 'dropped';
import { fireMode } from '../awakening/fireChoice';
import { fireGuardian, guardianKind, iceGuardian, kingdomStatus, stormGuardian } from '../../world/worldHost';
import type { PrankBeat } from './PipPrank';
import { PipMemory } from './pipMemory';

/** the moments of the Magical Mirror */
export type MirrorBeat = 'appear' | 'hint-wipe' | 'reveal' | 'world' | 'touch' | 'hint-swipe' | 'hint-secret' | 'secret' | 'bye';

/** the moments of the Enchanted Rose */
export type RoseBeat = 'appear' | 'touch' | 'bloom' | 'petal' | 'castle' | 'half' | 'last' | 'broken' | 'gone' | 'curse' | 'push' | 'free' | 'rescue';
/** the moments of the Dragon Egg */
export type DragonBeat = 'appear' | 'crack' | 'hatch' | 'play' | 'poke' | 'dropped' | 'bye';

/** what each element's special movement is, in Pip's words */
const AWAKEN_HINT: Record<AwakenElement, string> = {
  fire: 'Move your hand in a big circle',
  ice: 'Push your palm toward me, slowly',
  water: 'Move your hand round in a circle, like a ripple',
  nature: 'Lift your palm from low to high, like a growing tree',
  lightning: 'Raise BOTH open palms and hold them up',
};

/** the Fire kingdom's lines when its creature is IGNARA, the phoenix (the default) */
const PHOENIX_LINES: Partial<Record<AwakenBeat, string>> = {
  emerge: 'Ignara. The phoenix of the volcano. She is born again every time the mountain wakes.',
  after: 'She left a little of her fire in you. Phoenixes only do that for brave hearts.',
};

/** PYRATHOS, the eternal phoenix of the 3D volcano (the Hat's own phoenix): it rises without the cut */
const PYRATHOS_LINES: Partial<Record<AwakenBeat, string>> = {
  surge: 'Feel that? The mountain has a heartbeat… and it is getting faster.',
  emerge: 'Oh! Did you see those wings?',
  after: 'Pyrathos chose to guard you. Kings have begged for that, and never got it.',
};

/** the eastern fire dragon that rose in the volcano before (?firedragon) */
const PYRATHOS_DRAGON_LINES: Partial<Record<AwakenBeat, string>> = {
  surge: 'Feel that? The mountain has a heartbeat… and it is getting faster.',
  emerge: 'Pyrathos. The eternal fire dragon. Older than the mountains themselves.',
  after: 'Pyrathos chose to guard you. Kings have begged for that, and never got it.',
};

/** KAELUM, the storm wolf (the 3D storm peaks' guardian; the painted fallback is still the griffin) */
const KAELUM_LINES: Partial<Record<AwakenBeat, string>> = {
  emerge: 'Whoa! Hold on to something. Here comes the storm!',
  after: 'It looked at you like you belong to its pack. Nobody gets that look. Nobody.',
};

/** ELARIA, the golden-crowned white deer (the earlier forest guardian, ?aurelia) */
const ELARIA_LINES: Partial<Record<AwakenBeat, string>> = {
  emerge: 'Elaria. The golden-crowned guardian. Flowers grow wherever she steps.',
  after: 'Elaria bowed to you. The forest only bows to friends. Wear it well.',
};

/** the Ice kingdom's lines when NIVARA is the snow leopard (the default; ?icefox: the fox) */
const NIVARA_LEOPARD_LINES: Partial<Record<AwakenBeat, string>> = {
  emerge: 'Brrr! Nivara brought the entire winter with her!',
  after: 'She let you come close. Snow leopards are the ghosts of the mountains. Almost nobody ever sees one.',
};

const AWAKEN_LINES: Record<AwakenElement, Partial<Record<AwakenBeat, string>>> = {
  fire: {
    surge: 'The ground is shaking… that is not a good sign.',
    cut: 'Now cut through the flames! One fast swipe, straight across!',
    split: 'Wait. Something is glowing in there. Something with wings.',
    emerge: 'Vorkhal. The ember dragon of the volcano. Look at those wings!',
    after: 'It let you live. Dragons almost never do that. I think it respects you.',
    auto: 'Fine, fine, I’ll cut it myself! Swish!',
  },
  ice: {
    surge: 'The air is freezing… every breath you take is turning to ice.',
    emerge: 'Nivara, the celestial fox. Three tails… and every tail is a thousand years of magic.',
    after: 'She bowed her head to you. Foxes trust no one. Nivara trusts you.',
  },
  water: {
    surge: 'Listen… that is a storm, and it is coming from inside the sea.',
    emerge: 'A real water dragon! Look at those horns!',
    after: 'It circled you like you were its own. That is how dragons say: I see you.',
  },
  nature: {
    surge: 'Listen. The whole forest is waking up at once.',
    emerge: 'Aurelia makes even the forest jealous!',
    after: 'Aurelia bowed to you. The forest only bows to friends. Wear it well.',
  },
  lightning: {
    surge: 'Feel that? The air is humming. Something is coming through the storm.',
    emerge: 'Vaelor. The Storm Griffin. Half eagle, half lion, all thunder. Every storm is born under its wings.',
    after: 'It tested you and you are still standing. My wings are still buzzing.',
  },
};

/** the moments of the Ghost spell's little play */
export type GhostBeat = 'psst' | 'behind' | 'turn' | 'nudge' | 'away' | 'reveal' | 'filter';

/**
 * What is wrong with where the hand is. cut-* = part of the hand is outside the
 * picture on that side of the SCREEN (as you see yourself, mirrored).
 */
export type PlacementIssue = 'cut-left' | 'cut-right' | 'cut-top' | 'cut-bottom' | 'too-far' | 'too-close' | 'too-fast' | 'shape' | 'both-hands' | 'good';
/** spoken names of the hand shapes (for the 'shape' coaching) */
export const SHAPE_WORDS: Record<string, string> = {
  open: 'an open palm, fingers together, facing the camera',
  spread: 'an open hand with your fingers spread wide',
  fist: 'a closed fist',
  point: 'just your index finger pointing up',
  pinch: 'your thumb and index finger touching',
  peace: 'two fingers up, like a peace sign',
};

export type FairyCueKind = FairyCue['kind'];

export interface FairyLine {
  text: string;
  mood: FairyMood;
  /** a physical reaction for the body to play */
  action?: 'celebrate' | 'laugh' | 'surprise' | 'poke' | 'shrug' | 'point';
  /** seconds to keep the bubble up (defaults by length) */
  hold?: number;
}

export interface PersonalityContext {
  mode: FairyMode;
  /** seconds since the show started */
  time: number;
}

/**
 * Anything that can voice the fairy. `respond` may return null to stay quiet.
 * A future AI personality would implement the same interface (and could be
 * asynchronous behind a queue — the companion only ever reads finished lines).
 */
export interface FairyPersonality {
  respond(cue: FairyCue, ctx: PersonalityContext): FairyLine | null;
  /** the spell now on stage (so she knows which one a success belongs to) */
  noteSpell?(spell: string): void;
}

type Pool = (cue: FairyCue) => FairyLine[];

/** lines for the newer spells (Snow Globe, Shadow Puppets, Firefly Bubbles) */
export const MAGIC_LINES = {
  'snowglobe:hint': [
    { text: 'Bring your palms close together, like you’re holding a tiny ball… then slowly open them.', mood: 'helpful', action: 'point', hold: 4.6 },
    { text: 'Psst… hands together, then pull them apart, slowly. Something cold is coming!', mood: 'sly', action: 'point', hold: 4.2 },
  ],
  'snowglobe:appear': [
    { text: 'A snow globe! And look who’s inside… it’s YOU! A tiny little you!', mood: 'excited', action: 'celebrate', hold: 4.2 },
    { text: 'Ooooh, a snow globe! Is that you in there? You look so cosy!', mood: 'surprised', action: 'surprise', hold: 4 },
    { text: 'A whole tiny winter between your hands! Now give it a little shake. Go on!', mood: 'excited', action: 'point', hold: 4.2 },
  ],
  'snowglobe:shake': [
    { text: 'Shake, shake, shake! Look at all that snow!', mood: 'excited', action: 'laugh', hold: 3 },
    { text: 'It’s a blizzard in there! Poor tiny you!', mood: 'laughing', action: 'laugh', hold: 3.2 },
    { text: 'Snow everywhere! Tiny you is going to need a scarf.', mood: 'laughing', hold: 3.2 },
  ],
  'snowglobe:storm': [
    { text: 'WAIT! WHAT? It’s snowing in the room now! You shook it too hard!', mood: 'surprised', action: 'surprise', hold: 4 },
    { text: 'Whoa! The snow escaped! It’s snowing on ME! Brrr!', mood: 'surprised', action: 'surprise', hold: 3.6 },
  ],
  'snowglobe:settle': [
    { text: 'Shhh… watch it settle. So peaceful.', mood: 'happy', hold: 3.4 },
    { text: 'Listen… snow makes no sound at all. Isn’t that magic?', mood: 'happy', hold: 3.4 },
  ],
  'snowglobe:bye': [{ text: 'Pop! The snow globe melted. Brr, my wings are still cold!', mood: 'happy', hold: 3.2 }],
  'snowglobe:twohands': [{ text: 'Ooh, shake it with BOTH hands! That’s how you change the weather in there.', mood: 'helpful', action: 'point', hold: 4 }],
  'snowglobe:snow': [{ text: 'And back to snow! Soft and sparkly, just how tiny you likes it.', mood: 'happy', hold: 3.4 }],
  'snowglobe:aurora': [{ text: 'The northern lights! Green, blue, purple… and even a little pink!', mood: 'excited', action: 'celebrate', hold: 3.8 }],
  'snowglobe:spring': [{ text: 'Spring! Flowers everywhere! Achoo! Sorry, petals tickle.', mood: 'laughing', action: 'laugh', hold: 3.6 }],
  'snowglobe:autumn': [{ text: 'Autumn leaves! Can we jump in a pile? Please?', mood: 'excited', hold: 3.4 }],
  'snowglobe:stars': [{ text: 'A starry night. Make a wish, quick, before the stars notice!', mood: 'sly', hold: 3.8 }],
  'snowglobe:rain': [{ text: 'Rain! Tiny you needs a tiny umbrella!', mood: 'laughing', action: 'laugh', hold: 3.2 }],
  'snowglobe:glow': [{ text: 'Ooooh, a fairy glow! This one is my favourite. Obviously.', mood: 'sly', action: 'celebrate', hold: 3.6 }],
  'shadows:hint': [
    { text: 'Make a shadow animal with your hand! A bird, a bunny, or a wolf. I’ll bring it to life!', mood: 'helpful', action: 'point', hold: 4.6 },
    { text: 'Shadow puppet time! Pinch your fingers for a bird’s beak, or two fingers up for bunny ears!', mood: 'excited', action: 'point', hold: 4.6 },
  ],
  'shadows:bird': [
    { text: 'A shadow bird! Look, it’s flying away! Bye, birdie!', mood: 'excited', action: 'celebrate', hold: 3.4 },
    { text: 'Tweet tweet! Your shadow learned to fly!', mood: 'excited', action: 'celebrate', hold: 3.2 },
  ],
  'shadows:bunny': [
    { text: 'A shadow bunny! Hop, hop, hop! It’s so fluffy, even as a shadow!', mood: 'excited', action: 'celebrate', hold: 3.4 },
    { text: 'Look at those ears! The bunny is hopping all over the wall!', mood: 'excited', action: 'celebrate', hold: 3.4 },
  ],
  'shadows:wolf': [
    { text: 'Ahhh! A shadow wolf! Ahwoooo! Okay, it’s a friendly one.', mood: 'surprised', action: 'surprise', hold: 3.6 },
    { text: 'A wolf! Listen to it howl at the moon! I am a little scared. Just a little.', mood: 'worried', action: 'surprise', hold: 3.8 },
  ],
  'shadows:butterfly': [{ text: 'Two hands, one butterfly! Look at it flutter across the wall!', mood: 'excited', action: 'celebrate', hold: 3.4 }],
  'hat:scared-phoenix': [
    { text: 'Oh no, the little ones are frightened! Huddle up, everyone, stay close to me.', mood: 'worried', action: 'surprise', hold: 3.2 },
    { text: 'Shh, shh. It is only a very big, very hot bird. Stay together, babies!', mood: 'worried', action: 'surprise', hold: 3.2 },
  ],
  'hat:scared-dragon': [
    { text: 'A DRAGON! Everybody hide! Quick, behind the edges, nobody move!', mood: 'surprised', action: 'surprise', hold: 3 },
    { text: 'Hide, hide, hide! Dragons cannot see you if you are very, very still.', mood: 'worried', action: 'surprise', hold: 3.2 },
  ],
  'hat:trick-phoenix': [
    { text: 'Time for a little trick of my own. Fly up, fire-bird, and become a star!', mood: 'excited', action: 'point', hold: 3.2 },
    { text: 'Watch this! Abra-ca-sparkle… go and be the sunset somewhere else!', mood: 'excited', action: 'point', hold: 3.2 },
  ],
  'hat:trick-dragon': [
    { text: 'Hey, big scaly! Look, a shiny light, over there… and POOF! Off you go.', mood: 'sly', action: 'point', hold: 3.2 },
    { text: 'My best trick: I turn dragons into fireflies. Far, far away fireflies.', mood: 'sly', action: 'point', hold: 3.2 },
  ],
  'hat:reassure': [
    { text: 'All gone! You were so brave. Come out, little ones, it is safe to play now.', mood: 'happy', action: 'celebrate', hold: 3.4 },
    { text: 'There, there. Nothing scary left, only stars. Who wants to play?', mood: 'happy', action: 'celebrate', hold: 3.2 },
  ],
  'hat:phoenix-dive': [
    { text: 'IT’S COMING STRAIGHT AT US! GET DOWN!', mood: 'surprised', action: 'surprise', hold: 2.8 },
    { text: 'AAAH! Hot hot hot! Is my hair on fire? Tell me honestly!', mood: 'surprised', action: 'surprise', hold: 3.2 },
  ],
  'egg:shadow': [
    { text: 'Violet fire. It does not burn, it ERASES. Stand very still.', mood: 'surprised', action: 'surprise', hold: 3.2 },
    { text: 'Do you feel that cold? That is the void, breathing on you.', mood: 'worried', action: 'surprise', hold: 3.2 },
  ],
  'egg:solar': [
    { text: 'Close your eyes! That is sunlight, poured straight from its throat!', mood: 'surprised', action: 'surprise', hold: 3.2 },
    { text: 'A sun-flare. Ancient kings built temples for a single glimpse of this.', mood: 'excited', action: 'celebrate', hold: 3.6 },
  ],
  'egg:crystal': [
    { text: 'Shards! A whole storm of them! Hear how they ring?', mood: 'surprised', action: 'surprise', hold: 3 },
    { text: 'Every shard is a song. Every song is a blade. Beautiful… and terrifying.', mood: 'excited', action: 'point', hold: 3.6 },
  ],
  'egg:venom': [
    { text: 'Hold your breath! That mist melts stone!', mood: 'surprised', action: 'surprise', hold: 3 },
    { text: 'Emerald death, drifting so softly. It is showing off for you.', mood: 'worried', action: 'surprise', hold: 3.4 },
  ],
  'awaken:phoenix-cry': [
    { text: 'Listen to her sing! A phoenix only cries like that for someone she trusts.', mood: 'excited', action: 'celebrate', hold: 3.6 },
    { text: 'Her fire is warm, not hot. Can you feel it? That is a phoenix blessing.', mood: 'happy', hold: 3.6 },
  ],
  'awaken:fire-breath': [
    { text: 'Down! Get down! It is breathing fire at YOU!', mood: 'surprised', action: 'surprise', hold: 2.8 },
    { text: 'Do not run. Dragons chase whatever runs. Just… stand very, very still.', mood: 'worried', action: 'surprise', hold: 3.4 },
  ],
  'awaken:water-breath': [
    { text: 'Hold your breath! Here comes the whole ocean!', mood: 'surprised', action: 'surprise', hold: 2.8 },
    { text: 'It is testing you. Stand your ground… and maybe close your mouth.', mood: 'worried', action: 'surprise', hold: 3.2 },
  ],
  'awaken:lightning-breath': [
    { text: 'It is looking at you. Oh no. Oh no no no — DUCK!', mood: 'surprised', action: 'surprise', hold: 2.8 },
    { text: 'A bird that throws lightning. Of course it does. Why would anything be simple tonight?', mood: 'worried', action: 'surprise', hold: 3.6 },
  ],
  'awaken:ice-howl': [
    { text: 'Listen… she is calling the northern lights! Look at the sky!', mood: 'excited', action: 'celebrate', hold: 3.4 },
    { text: 'That howl! Every snowflake in the world just heard her.', mood: 'surprised', action: 'surprise', hold: 3.2 },
  ],
  'awaken:ice-breath': [
    { text: 'Its breath freezes everything it touches. Everything. Including you!', mood: 'surprised', action: 'surprise', hold: 3 },
    { text: 'It is a thousand years old and very grumpy. Be very polite. Bow, maybe?', mood: 'worried', action: 'surprise', hold: 3.4 },
  ],
  'awaken:nature-horn': [
    { text: 'She is bowing to you! Quick, bow back. It is only polite.', mood: 'excited', action: 'celebrate', hold: 3.4 },
    { text: 'Look at the flowers! Close your hand and she will bow again. Open it and see her wings.', mood: 'excited', action: 'celebrate', hold: 3.8 },
  ],
  // ---- the 3D guardians' big moments, told by their kingdoms as they happen
  // (GuardianChatter: each the first time it comes, then now and then)
  'guardian:fire-breath': [
    { text: 'Look up! It is setting the whole sky on fire!', mood: 'surprised', action: 'surprise', hold: 3 },
    { text: 'Fire, straight into the clouds! It is showing you what it can do.', mood: 'surprised', action: 'surprise', hold: 3.4 },
  ],
  'guardian:fire-cruise': [
    { text: 'Look at it fly… like a river of fire pouring across the sky.', mood: 'happy', hold: 3.6 },
    { text: 'Every scale is glowing like a coal. I have never seen anything so beautiful.', mood: 'happy', hold: 4 },
    { text: 'It has flown over this mountain for ten thousand years. Tonight, it is flying for you.', mood: 'happy', hold: 4.6 },
  ],
  'guardian:fire-swoop': [
    { text: 'Down! Get down! It is breathing fire at YOU!', mood: 'surprised', action: 'surprise', hold: 2.8 },
    { text: 'It looked you right in the eyes… and it let you live.', mood: 'surprised', action: 'surprise', hold: 3.2 },
    { text: 'Feel that heat? Do not move. Dragons respect the brave.', mood: 'worried', action: 'surprise', hold: 3.4 },
  ],
  'guardian:water-breath': [
    { text: 'Nerathys is quite the show-off today!', mood: 'sly', hold: 2.6 },
    { text: 'She is roaring! Look, the whole sea is rushing up to the light!', mood: 'surprised', action: 'surprise', hold: 3.2 },
    { text: 'Listen to that… the ocean itself is singing with her.', mood: 'happy', hold: 3.4 },
  ],
  'guardian:water-cruise': [
    { text: 'Look how she swims… like a ribbon of moonlight in the deep.', mood: 'happy', hold: 3.6 },
    { text: 'She is circling us, slowly, the way the tide circles the moon.', mood: 'happy', hold: 3.6 },
    { text: 'Sailors told stories about her for a thousand years. Not one of them did her justice.', mood: 'happy', hold: 4.4 },
  ],
  'guardian:water-swoop': [
    { text: 'Hold your breath! Here comes the whole ocean!', mood: 'surprised', action: 'surprise', hold: 2.8 },
    { text: 'Those eyes… glowing like lanterns in the deep. She sees you.', mood: 'surprised', action: 'surprise', hold: 3.4 },
    { text: 'She came close just to look at you. Sailors waited their whole lives for that.', mood: 'happy', hold: 4 },
  ],
  'guardian:lightning-call': [
    { text: 'It is calling the lightning down! Look, the sky obeys it!', mood: 'surprised', action: 'surprise', hold: 3.2 },
    { text: 'Every bolt in that storm comes when it calls.', mood: 'surprised', action: 'surprise', hold: 3 },
  ],
  'guardian:lightning-howl': [
    { text: 'Okay, Kaelum! We get it! You love thunder!', mood: 'sly', hold: 2.8 },
    { text: 'Listen to that howl… even the thunder is answering it.', mood: 'surprised', action: 'surprise', hold: 3.4 },
    { text: 'It is howling the lightning down! Every bolt in the sky is coming to it.', mood: 'surprised', action: 'surprise', hold: 3.6 },
  ],
  'guardian:lightning-flight': [
    { text: 'It is taking off! Look at the size of those wings!', mood: 'excited', action: 'celebrate', hold: 3 },
    { text: 'Faster than the wind… it is racing its own thunder!', mood: 'excited', hold: 3 },
    { text: 'Watch it ride the storm. The clouds part wherever it flies.', mood: 'excited', hold: 3.4 },
  ],
  'guardian:lightning-land': [
    { text: 'Thunder! It landed on a bolt of lightning!', mood: 'surprised', action: 'surprise', hold: 2.8 },
    { text: 'Did you feel the ground shake? That was Vaelor, landing.', mood: 'surprised', action: 'surprise', hold: 3.2 },
  ],
  'guardian:lightning-display': [
    { text: 'It is spreading its wings for you. That means you passed its test.', mood: 'happy', hold: 3.8 },
    { text: 'Look at it. Every feather is crackling with the storm.', mood: 'happy', hold: 3.4 },
  ],
  'guardian:ice-prance': [
    { text: 'Look at her run… she barely touches the snow.', mood: 'happy', hold: 3 },
    { text: 'Every pawprint she leaves turns to frost and starlight.', mood: 'happy', hold: 3.2 },
  ],
  // (NIVARA as the snow leopard)
  'guardian:leopard-prance': [
    { text: 'Look at her walk… not a sound on the snow. Not one.', mood: 'happy', hold: 3 },
    { text: 'Those paws are as big as snowshoes. That is how she walks on fresh snow.', mood: 'happy', hold: 3.4 },
  ],
  'guardian:leopard-hunt': [
    { text: 'Shh… she is stalking. Ears flat, tail still… here it comes…', mood: 'sly', hold: 2.8 },
  ],
  'guardian:leopard-howl': [
    { text: 'That roar! She is throwing ice! Duck!', mood: 'surprised', action: 'surprise', hold: 3 },
    { text: 'Ice from a roar… I have never seen anything so beautiful and so scary.', mood: 'excited', action: 'celebrate', hold: 3.6 },
  ],
  'guardian:leopard-dance': [
    { text: 'Look at her tail… it is nearly as long as she is.', mood: 'happy', hold: 3.2 },
  ],
  'guardian:leopard-bow': [
    { text: 'She is lowering her head to you. A snow leopard never does that.', mood: 'happy', action: 'celebrate', hold: 3.6 },
  ],
  'guardian:ice-hunt': [
    { text: 'Shh… she is hunting. Watch her…', mood: 'sly', hold: 2.6 },
    { text: 'Shh… see her crouch? Here it comes…', mood: 'sly', hold: 2.6 },
  ],
  'guardian:ice-howl': [
    { text: 'Listen… she is calling the northern lights! Look at the sky!', mood: 'excited', action: 'celebrate', hold: 3.4 },
    { text: 'That howl! Every snowflake in the world just heard her.', mood: 'surprised', action: 'surprise', hold: 3.2 },
  ],
  'guardian:ice-dance': [
    { text: 'Her tails are dancing… three ribbons of moonlight.', mood: 'happy', hold: 3.2 },
    { text: 'Each tail moves on its own. That is how you know she is very, very old.', mood: 'happy', hold: 3.8 },
  ],
  'guardian:ice-bow': [
    { text: 'She is bowing to you. A celestial fox has never bowed to anyone before.', mood: 'happy', action: 'celebrate', hold: 3.8 },
    { text: 'Bow back, slowly. She is giving you her trust.', mood: 'happy', hold: 3 },
  ],
  'guardian:nature-rear': [
    { text: 'She is rising up! Look at the light pouring from her antlers!', mood: 'surprised', action: 'surprise', hold: 3.4 },
    { text: 'The whole forest is glowing for her!', mood: 'excited', action: 'celebrate', hold: 2.8 },
  ],
  'guardian:nature-stroll': [
    { text: 'Shh… let her walk. Every step she takes, the forest grows a little greener.', mood: 'happy', hold: 4 },
    { text: 'Look at her walk, so proud. The trees are leaning in to see her.', mood: 'happy', hold: 3.6 },
  ],
  'guardian:nature-graze': [
    { text: 'Look… the flowers open as she passes. They know her.', mood: 'happy', hold: 3.4 },
    { text: 'So gentle. The grass bends toward her like she is the sun.', mood: 'happy', hold: 3.4 },
  ],
  'guardian:nature-call': [
    { text: 'She is calling to the sky. Listen… every tree is answering.', mood: 'happy', hold: 3.6 },
    { text: 'Hear that? The whole forest is singing back to her.', mood: 'excited', hold: 3.2 },
  ],
  'guardian:nature-bow': [
    { text: 'She is bowing to you! Quick, bow back. It is only polite.', mood: 'excited', action: 'celebrate', hold: 3.4 },
    { text: 'The guardian of the forest, bowing to you. Wear that like a crown.', mood: 'happy', hold: 3.8 },
  ],
  'fireflies:hint': [
    { text: 'Cup your hands together, like you’re catching water. The fireflies will come to you!', mood: 'helpful', action: 'point', hold: 4.4 },
    { text: 'Psst… make a little cup with both hands. Fireflies love cosy places.', mood: 'sly', action: 'point', hold: 4.2 },
  ],
  'fireflies:gather': [
    { text: 'Look! The fireflies are coming! Keep your hands cupped… gently…', mood: 'excited', hold: 3.6 },
    { text: 'They’re gathering in your hands! It’s like holding tiny stars.', mood: 'happy', hold: 3.6 },
  ],
  'fireflies:release': [
    { text: 'Open your hands… and look! Every firefly is flying in its own bubble!', mood: 'excited', action: 'celebrate', hold: 4 },
    { text: 'Firefly bubbles! Poke one with your finger, there’s a surprise inside!', mood: 'excited', action: 'point', hold: 4 },
  ],
  'fireflies:pop': [
    { text: 'Pop! Ooh, what came out?', mood: 'excited', hold: 2.4 },
    { text: 'Pop! Again, again!', mood: 'laughing', action: 'laugh', hold: 2.4 },
    { text: 'Ooh, a surprise! Pop another one!', mood: 'excited', hold: 2.4 },
  ],
  'fireflies:follow': [
    { text: 'Ooh, they like you! The fireflies are following your hands. Turn both palms up, hands apart, and see what they do.', mood: 'excited', action: 'point', hold: 4.8 },
  ],
  'fireflies:great': [
    { text: 'Whoa! They all joined together into one giant bubble! Touch it with one finger, gently…', mood: 'excited', action: 'celebrate', hold: 4.4 },
  ],
  'fireflies:great-again': [
    { text: 'Another giant bubble! I wonder what’s hiding inside this one.', mood: 'sly', hold: 3.4 },
    { text: 'So shiny! Go on, give it a poke.', mood: 'excited', action: 'point', hold: 3 },
  ],
  'fireflies:surprise-flowers': [
    { text: 'Surprise! I filled that one with flowers.', mood: 'happy', action: 'celebrate', hold: 3 },
    { text: 'Flowers everywhere! You’re welcome.', mood: 'sly', hold: 2.8 },
  ],
  'fireflies:surprise-hearts': [
    { text: 'Hearts! That bubble was full of love.', mood: 'happy', action: 'celebrate', hold: 3 },
    { text: 'A heart explosion! Just for you.', mood: 'excited', hold: 2.8 },
  ],
  'fireflies:surprise-party': [
    { text: 'Party popper! Hooray for you!', mood: 'excited', action: 'celebrate', hold: 2.8 },
    { text: 'Pop! Let’s have a party!', mood: 'laughing', action: 'laugh', hold: 2.6 },
  ],
  'fireflies:surprise-confetti': [
    { text: 'Confetti! Who popped the party bubble? You did!', mood: 'laughing', action: 'laugh', hold: 3 },
    { text: 'It’s raining confetti!', mood: 'excited', hold: 2.6 },
  ],
  'fireflies:surprise-butterflies': [
    { text: 'Butterflies were hiding in there! Fly, little ones!', mood: 'excited', action: 'celebrate', hold: 3.2 },
    { text: 'Look, butterflies! I tucked them in this morning.', mood: 'happy', hold: 3 },
  ],
  'fireflies:surprise-stars': [
    { text: 'A shower of shooting stars! Make a wish, quick!', mood: 'excited', action: 'celebrate', hold: 3.2 },
    { text: 'Stars! Hundreds of them!', mood: 'happy', hold: 2.6 },
  ],
  'fireflies:surprise-prank': [
    { text: 'Hee hee! That one was a trick bubble! Catch the babies!', mood: 'laughing', action: 'laugh', hold: 3.2 },
    { text: 'Gotcha! It split into baby bubbles. Can you pop them all?', mood: 'sly', action: 'laugh', hold: 3.4 },
  ],
  'fireflies:blow': [
    { text: 'Push your open hand forward to blow more bubbles. Like blowing out candles!', mood: 'helpful', action: 'point', hold: 4 },
    { text: 'Bubbles, bubbles everywhere! Look at the rainbows on them!', mood: 'excited', action: 'celebrate', hold: 3.4 },
  ],
  'mirror:lag': [
    { text: 'Wait… your reflection is copying you… LATE? Move your arm! See?', mood: 'surprised', action: 'surprise', hold: 4.4 },
    { text: 'Uh-oh. Your reflection is being slow on purpose. Mirrors can be so cheeky!', mood: 'sly', action: 'laugh', hold: 4.2 },
  ],
  // the Grand Finale (the Eternal Awakening): every guardian comes to you
  'finale:gather': [
    { text: 'Ooh… do you feel that? They’re ALL coming. For YOU!', mood: 'excited', action: 'surprise', hold: 3.6 },
    { text: 'Stay right in the middle, magician. Every guardian is on its way!', mood: 'excited', action: 'point', hold: 3.8 },
  ],
  'finale:bow': [
    { text: 'All five guardians, bowing to you. I think I’m going to cry glitter.', mood: 'happy', action: 'celebrate', hold: 4.2 },
    { text: 'That was the most magical thing I have ever seen. And I’m a fairy!', mood: 'excited', action: 'celebrate', hold: 4.2 },
  ],
  'gift:fire': [{ text: 'Pyrathos left you an ember feather! It’s warm… like a hug from a volcano.', mood: 'excited', action: 'celebrate', hold: 4 }],
  'gift:water': [{ text: 'A pearl from the deep! Nerathys never gives those away. You must be special.', mood: 'surprised', action: 'surprise', hold: 4 }],
  'gift:nature': [{ text: 'Aurelia left you a seed of light! Plant it somewhere secret.', mood: 'happy', action: 'celebrate', hold: 4 }],
  'gift:ice': [{ text: 'A snow crystal from Nivara! It will never, ever melt.', mood: 'excited', hold: 3.8 }],
  'gift:lightning': [{ text: 'Kaelum left you a spark! Careful, it tickles!', mood: 'laughing', action: 'laugh', hold: 3.6 }],
  'hat:shiny': [
    { text: 'WAIT. A SHINY one! Look at it sparkle! That almost never happens!', mood: 'surprised', action: 'surprise', hold: 4 },
    { text: 'A rainbow one! Quick, make a wish before it stops glowing!', mood: 'excited', action: 'celebrate', hold: 3.8 },
  ],
  'mirror:twohands': [{ text: 'Both hands! The mirror is giving you ALL its magic at once!', mood: 'excited', action: 'celebrate', hold: 3.6 }],
  'mirror:hint-fortune': [{ text: 'Psst… point one finger at the glass and hold it. The mirror will tell your fortune!', mood: 'sly', action: 'point', hold: 4.4 }],
  'mirror:fortune1': [{ text: 'The mirror says: today you will laugh three times. One of them will be a snort!', mood: 'laughing', action: 'laugh', hold: 5 }],
  'mirror:fortune2': [{ text: 'The mirror says: a little bit of magic is following you. It likes your shoes.', mood: 'happy', hold: 5 }],
  'mirror:fortune3': [{ text: 'The mirror says: someone is thinking something nice about you right now. It’s me!', mood: 'happy', action: 'celebrate', hold: 5 }],
  'mirror:fortune4': [{ text: 'The mirror says: you will find something sparkly very soon. Maybe a sock.', mood: 'laughing', action: 'laugh', hold: 5 }],
  'mirror:fortune5': [{ text: 'The mirror says: you are braver than a dragon and kinder than a cloud.', mood: 'happy', hold: 5 }],
  'mirror:fortune6': [{ text: 'The mirror says: tonight your dreams will be full of fireflies.', mood: 'happy', hold: 5 }],
  'mirror:fortune7': [{ text: 'The mirror says: a wish you made long ago is on its way. Be patient!', mood: 'sly', hold: 5 }],
  'mirror:fortune8': [{ text: 'The mirror says: you are the best magician it has ever seen. Don’t tell the others.', mood: 'sly', hold: 5 }],
  // ---- the guided show: Pip is the host
  'show:butterflies': [
    { text: 'Ladies and gentlemen… welcome to ENCHANTÉ! Act one: the Butterflies. Open both palms toward me, and hold them very still!', mood: 'excited', action: 'celebrate', hold: 6.5 },
    { text: 'Welcome, welcome, everyone! Tonight, real magic. First, the Butterflies. Open both your palms and hold them still!', mood: 'excited', action: 'celebrate', hold: 6.5 },
  ],
  'show:elements': [
    { text: 'Act two: the Five Elements! Hold up fingers with your left hand to choose one, then open your right palm!', mood: 'excited', action: 'point', hold: 6 },
    { text: 'And now… fire, water, earth, ice and lightning! Left hand picks with fingers, right palm open to cast!', mood: 'excited', action: 'point', hold: 6 },
  ],
  'show:dragon': [
    { text: 'Act three! Something precious is about to arrive. Cup both hands together, palms up, and keep them very still.', mood: 'sly', action: 'point', hold: 6.2 },
    { text: 'Shh… act three is a secret egg. Cup both hands together, palms up. Gently!', mood: 'sly', action: 'point', hold: 5.4 },
  ],
  'show:rose': [
    { text: 'Act four: the Enchanted Rose. Raise your open hand, then touch the glass… but careful. Roses have thorns.', mood: 'sly', action: 'point', hold: 6 },
    { text: 'Now for the most beautiful rose in the world. Raise your hand and touch the glass… what could possibly go wrong?', mood: 'sly', action: 'point', hold: 5.6 },
  ],
  'show:finale': [
    { text: 'And now… the Grand Finale! Show me both hands, then raise them high above your head!', mood: 'excited', action: 'celebrate', hold: 5.6 },
    { text: 'Last act, everyone! Both hands up, high above your head, and let ALL the magic fly!', mood: 'excited', action: 'celebrate', hold: 5.4 },
  ],
  'show:nudge': [
    { text: 'Take your time, the audience is patient. Look at the little card, it shows you how.', mood: 'helpful', action: 'point', hold: 4.6 },
    { text: 'Tricky one? Try it a bit slower, and keep your hand where the camera can see it.', mood: 'helpful', action: 'point', hold: 4.6 },
  ],
  'show:bow': [
    { text: 'Ladies and gentlemen… the magician! Take a bow! Bravo! BRAVO!', mood: 'excited', action: 'celebrate', hold: 6 },
    { text: 'That was the most magical show ever! Everyone, a big round of applause! Take a bow!', mood: 'excited', action: 'celebrate', hold: 6 },
  ],
} satisfies Record<string, FairyLine[]>;
export type MagicKey = keyof typeof MAGIC_LINES;

/** exported for the voice-recording tools (scripts/voice) */
export const POOLS: Record<FairyCueKind, Pool> = {
  hello: () => [
    { text: "Hi hi! I'm Pip, your fairy. Click me if I get too chatty!", mood: 'excited', action: 'celebrate', hold: 4.5 },
    { text: "Oh! A new magician! Hello, I'm Pip. Shall we make some magic?", mood: 'excited', action: 'celebrate', hold: 4.5 },
    { text: "Hello hello! I’m Pip. I’ve been polishing my wand all morning for you!", mood: 'excited', action: 'celebrate', hold: 4.5 },
    { text: "Oh, you’re here! I’m Pip, the smallest fairy with the biggest ideas.", mood: 'excited', action: 'celebrate', hold: 4.5 },
    { text: "Psst... hi! I’m Pip. Want to see something magical? Raise your hands!", mood: 'sly', hold: 4.5 },
    { text: "Hiiii! I’m Pip! Tap me any time and I’ll be your calm little guide.", mood: 'happy', action: 'celebrate', hold: 4.5 },
  ],
  step: () => [
    { text: 'You did it!', mood: 'excited', action: 'celebrate' },
    { text: 'Look at you, little magician!', mood: 'happy', action: 'celebrate' },
    { text: 'Ooh, sparkly! Keep going!', mood: 'happy' },
    { text: 'Nailed it. Obviously I taught you well.', mood: 'sly' },
    { text: 'Ooh, smooth! Were you a wizard in another life?', mood: 'happy' },
    { text: 'Perfect! The magic likes you, I can tell.', mood: 'happy', action: 'celebrate' },
    { text: 'Yes yes yes! On to the next bit!', mood: 'excited' },
    { text: 'That tickled the magic just right. Hee-hee!', mood: 'laughing', action: 'laugh' },
    { text: 'Gold star for you! Well, gold sparkle.', mood: 'happy' },
    { text: 'Look at that. Not even a wobble.', mood: 'sly' },
    { text: "You did it! Look at that!", mood: 'excited', action: 'celebrate' },
    { text: "Ooh, the magic just did a happy little wiggle!", mood: 'happy' },
    { text: "Look how well you’re doing! I’m doing a twirl!", mood: 'excited', action: 'celebrate' },
    { text: "Easy peasy, fairy squeezy!", mood: 'laughing', action: 'laugh' },
    { text: "Hmm, are you SURE you’re not a fairy in disguise?", mood: 'sly' },
    { text: "That was lovely. Next bit, next bit!", mood: 'happy' },
    { text: "Sparkle level: very high. Keep going!", mood: 'happy' },
    { text: "You’re a quick learner! I took three hundred years to learn that.", mood: 'sly' },
  ],
  success: () => [
    { text: 'OH MY STARS! THAT WAS BEAUTIFUL!', mood: 'excited', action: 'celebrate', hold: 3.2 },
    { text: 'Bravo! Bravissimo! I may cry glitter!', mood: 'excited', action: 'celebrate' },
    { text: 'Did you see that? Did EVERYONE see that? Wow!', mood: 'excited', action: 'celebrate' },
    { text: 'That was pure magic. I got goosebumps on my wings.', mood: 'happy', action: 'celebrate' },
    { text: 'Standing ovation! Well, flying ovation.', mood: 'laughing', action: 'celebrate' },
    { text: 'You’re a natural. Don’t tell the other fairies, they’ll be jealous.', mood: 'sly', action: 'celebrate' },
    { text: "OOOOH! Look at those sparkles! Did you see them?", mood: 'excited', action: 'celebrate' },
    { text: "WAIT! WHAT? Did you just do that? That was amazing!", mood: 'surprised', action: 'surprise' },
    { text: "Magic level: LEGENDARY. I’m writing this in my diary.", mood: 'excited', action: 'celebrate' },
    { text: "Wow. Just... wow. My wings went all tingly.", mood: 'happy', action: 'celebrate' },
    { text: "That’s going in the Fairy Book of Wonders. Page one!", mood: 'excited', action: 'celebrate' },
    { text: "Bravo, magician! The whole room is clapping. Well, I am.", mood: 'laughing', action: 'celebrate' },
  ],
  fail: () => [
    { text: 'Oh no. What happened to our magic?', mood: 'laughing', action: 'laugh', hold: 3.5 },
    { text: 'Oh dear. What happened to our magic?', mood: 'laughing', action: 'laugh', hold: 3.5 },
    { text: 'Ooh, so close! You almost had it! Again, again!', mood: 'happy', action: 'laugh' },
    { text: 'Hee-hee, even the best magicians wobble. Let’s try once more!', mood: 'helpful', action: 'laugh' },
    { text: "Oh, dear. Don’t worry… magic is wild, but it always returns to the hand that called it.", mood: 'laughing', action: 'laugh', hold: 3.5 },
    { text: "Don’t worry! You’re getting better. Try once more!", mood: 'helpful' },
    { text: "Whoopsie! The magic sneezed. Let’s try that again.", mood: 'laughing', action: 'laugh' },
    { text: "Nearly! The magic was this close. Again!", mood: 'happy' },
    { text: "Hmm, the spell got shy. Give it one more go, gently.", mood: 'helpful' },
  ],
  'wrong-hand': (c) => [
    { text: `Ooh, almost! This one needs your ${(c as { expected: string }).expected} hand.`, mood: 'helpful', action: 'point' },
    { text: `Umm… that's not quite right! Your ${(c as { expected: string }).expected} hand!`, mood: 'worried', action: 'point' },
    { text: `Psst! The other hand, the ${(c as { expected: string }).expected} one. You’ve got this!`, mood: 'helpful', action: 'point' },
    { text: `Oh, sweetheart… that’s your OTHER hand! Try your ${(c as { expected: string }).expected} one.`, mood: 'sly', action: 'point' },
    { text: `Not that one. Your ${(c as { expected: string }).expected} hand, please.`, mood: 'laughing', action: 'point' },
  ],
  'rotate-wrist': () => [
    { text: 'Try rotating your wrist, not your entire arm!', mood: 'helpful', action: 'point' },
    { text: 'Little twirls, like stirring tea! Just your wrist.', mood: 'happy' },
    { text: 'Keep your elbow still and turn the wrist, like opening a jar.', mood: 'helpful' },
    { text: "Turn your hand like a little doorknob. Round and round!", mood: 'happy' },
  ],
  struggle: (c) => [
    { text: `Need a little help? I've got you! ${(c as { instruction: string }).instruction}`, mood: 'helpful', action: 'point', hold: 5.5 },
    { text: `Tricky one, isn’t it? Let’s do it together: ${(c as { instruction: string }).instruction}`, mood: 'helpful', action: 'point', hold: 5.5 },
    { text: `Okay, okay. Let me help you. ${(c as { instruction: string }).instruction}`, mood: 'helpful', action: 'point', hold: 5.5 },
  ],
  'no-hands': () => [
    { text: 'Hellooo? Where did your hands go?', mood: 'worried' },
    { text: 'Hands up, magician! I can’t see your fingers.', mood: 'helpful' },
    { text: 'Magic needs hands! Show me yours, nice and clear.', mood: 'helpful' },
    { text: 'Your hands are playing hide and seek. I found… nothing!', mood: 'laughing' },
    { text: 'Wave hello to the camera, so I can see you!', mood: 'happy' },
    { text: "Where did you go? Peekaboo! Show me your hands!", mood: 'sly' },
    { text: "Hands, hands, where are you? Come back into the light!", mood: 'helpful' },
    { text: "I can only do magic with you, my friend. Hands up!", mood: 'happy' },
  ],
  placement: (c) => {
    const { issue, shape } = c as { issue: PlacementIssue; shape?: string };
    switch (issue) {
      case 'cut-left':
        return [
          { text: 'Part of your hand is hiding off the left edge. Move it a little to the right, toward the middle.', mood: 'helpful', action: 'point', hold: 4.5 },
          { text: 'I can only see half of your hand. Slide it gently to the right, into the picture.', mood: 'helpful', action: 'point', hold: 4.5 },
        ];
      case 'cut-right':
        return [
          { text: 'Part of your hand is hiding off the right edge. Move it a little to the left, toward the middle.', mood: 'helpful', action: 'point', hold: 4.5 },
          { text: 'I can only see half of your hand. Slide it gently to the left, into the picture.', mood: 'helpful', action: 'point', hold: 4.5 },
        ];
      case 'cut-top':
        return [
          { text: 'Your fingertips are above the picture. Lower your hand just a little.', mood: 'helpful', action: 'point', hold: 4.2 },
          { text: 'A little lower, please. I can’t see the tips of your fingers.', mood: 'helpful', action: 'point', hold: 4 },
        ];
      case 'cut-bottom':
        return [
          { text: 'Your hand is too low, it’s slipping out of the picture. Lift it up a little.', mood: 'helpful', action: 'point', hold: 4.2 },
          { text: 'Raise your hand a bit, up to about chest height. That’s where the magic sees best.', mood: 'helpful', action: 'point', hold: 4.5 },
        ];
      case 'too-far':
        return [
          { text: 'Your hand looks very small from here. Come a little closer to the camera.', mood: 'helpful', action: 'point', hold: 4.2 },
          { text: 'You’re a bit far away. Step closer, so I can see your fingers clearly.', mood: 'helpful', action: 'point', hold: 4.2 },
        ];
      case 'too-close':
        return [
          { text: 'Whoa, your hand is very close to the camera. Move it back a little.', mood: 'helpful', action: 'point', hold: 4 },
          { text: 'A little further from the camera, please. Your whole hand should fit in the picture.', mood: 'helpful', action: 'point', hold: 4.5 },
        ];
      case 'too-fast':
        return [
          { text: 'Gently, gently. Move a little slower, so the magic can follow your hand.', mood: 'helpful', hold: 4 },
          { text: 'Slow and smooth works best. Nice calm movements.', mood: 'helpful', hold: 3.6 },
        ];
      case 'both-hands':
        return [
          { text: 'This one needs both hands. Show me your other hand too.', mood: 'helpful', action: 'point', hold: 4 },
          { text: 'I can see one hand. Bring the other one into the picture as well.', mood: 'helpful', action: 'point', hold: 4 },
        ];
      case 'good':
        return [
          { text: 'Perfect, your hand is in just the right place now.', mood: 'happy', hold: 3 },
          { text: 'That’s it. I can see your hand clearly now.', mood: 'happy', hold: 3 },
        ];
      case 'shape': {
        const w = shape && SHAPE_WORDS[shape];
        return w
          ? [
              { text: `Your hand is in the right place. Now make ${w}.`, mood: 'helpful', action: 'point', hold: 4.5 },
              { text: `Almost! Try making ${w}.`, mood: 'helpful', action: 'point', hold: 4.2 },
            ]
          : [];
      }
    }
    return [];
  },
  'spell-change': (c) => [
    { text: `Ooh, ${(c as { spell: string }).spell}! My favourite. (They're all my favourite.)`, mood: 'excited' },
    { text: `${(c as { spell: string }).spell}? Fancy! Let's do it.`, mood: 'happy' },
    { text: `${(c as { spell: string }).spell}! Ooh, I’ve been waiting for this one.`, mood: 'excited' },
    { text: `Ready for ${(c as { spell: string }).spell}? Deep breath… and go!`, mood: 'happy' },
    { text: `${(c as { spell: string }).spell}. Good choice, magician.`, mood: 'sly' },
    { text: `${(c as { spell: string }).spell}! Oh, this one is delicious.`, mood: 'laughing' },
    { text: `Ooh, ${(c as { spell: string }).spell}. Let me just fluff my wings first.`, mood: 'happy' },
  ],
  'flower-transform': (c) => [
    { text: `A ${(c as { species: string }).species}! Ooh la la!`, mood: 'excited' },
    { text: `${(c as { species: string }).species}… smells like magic!`, mood: 'happy' },
    { text: `Ooh, a ${(c as { species: string }).species}. So pretty!`, mood: 'happy' },
    { text: `${(c as { species: string }).species}! The bees are going to be SO jealous.`, mood: 'laughing' },
    { text: `Look, a ${(c as { species: string }).species}! I want to sleep inside it.`, mood: 'happy' },
    { text: `${(c as { species: string }).species}! It's even prettier than me. Almost.`, mood: 'sly' },
  ],
  animal: (c) => {
    const n = (c as { animal: string }).animal;
    const a = /^[aeiou]/i.test(n) ? 'an' : 'a';
    return [
      { text: `${a[0].toUpperCase() + a.slice(1)} ${n}? A real one!`, mood: 'surprised', action: 'surprise' },
      { text: `Oh, hello there, ${n}!`, mood: 'excited' },
      { text: `How did ${a} ${n} even fit in there?`, mood: 'surprised', action: 'surprise' },
      { text: `${a[0].toUpperCase() + a.slice(1)} ${n}! Quick, nobody tell the hat how big it is.`, mood: 'laughing', action: 'laugh' },
      { text: `Look at the ${n}! Can we keep it? Please?`, mood: 'excited' },
      { text: `A ${n} from a hat. Your magic is getting wild!`, mood: 'surprised', action: 'surprise' },
      { text: `Hello, little ${n}! Welcome to the show!`, mood: 'excited' },
      { text: `A ${n}! Quick, say something nice to it!`, mood: 'excited' },
      { text: `I asked for a cupcake. But a ${n} is even better!`, mood: 'laughing', action: 'laugh' },
      { text: `Look at the ${n}! I think it likes you.`, mood: 'happy' },
    ];
  },
  legend: (c) =>
    (c as { creature: string }).creature === 'phoenix'
      ? [
          { text: 'A PHOENIX! Don’t move… they don’t like being stared at. You’re staring. STOP STARING!', mood: 'surprised', action: 'surprise', hold: 3.8 },
          { text: 'That is NOT a pet! That is a firebird! Keep your eyebrows safe!', mood: 'surprised', action: 'surprise', hold: 3.6 },
          { text: 'Phoenix! It’s angry about being stuck in a hat. Very, VERY angry!', mood: 'worried', action: 'surprise', hold: 3.6 },
        ]
      : [
          { text: 'A DRAGON! Everybody stay calm! …I am NOT calm!', mood: 'surprised', action: 'surprise', hold: 3.8 },
          { text: 'Dragon! It’s looking at you. Why is it looking at YOU? DUCK!', mood: 'worried', action: 'surprise', hold: 3.8 },
          { text: 'WAIT! A real dragon came out of a hat? And it’s hungry! RUN!', mood: 'worried', action: 'surprise', hold: 3.8 },
        ],
  idle: () => [
    { text: 'Psst… I’m bored. Cast something sparkly!', mood: 'sly' },
    { text: 'La la la… just a fairy, fluttering…', mood: 'happy' },
    { text: 'Did you know I’m 312 years old? Fairy years. So, like, four.', mood: 'sly' },
    { text: 'Your hair looks magical today. I may have sprinkled a little stardust on it.', mood: 'happy', action: 'laugh' },
    { text: 'If you get stuck, click Ask Pip. I know all the secrets.', mood: 'helpful' },
    { text: 'I once turned a pumpkin into a pumpkin. It was a very small spell.', mood: 'laughing', action: 'laugh' },
    { text: 'Fun fact: fairy wings are made of morning light and good ideas.', mood: 'happy' },
    { text: 'Shall we try a new spell? The menu on the left is full of them.', mood: 'helpful' },
    { text: 'I’m counting sparkles. Four hundred and twelve… four hundred and thirteen…', mood: 'sly' },
    { text: 'The hat is getting lonely. Just saying.', mood: 'sly' },
    { text: 'Hum… I wonder what the dragon egg is dreaming about.', mood: 'happy' },
    { text: 'You know what this room needs? More magic. Go on!', mood: 'sly' },
    { text: "Should we try something a LITTLE dangerous? The dragon egg, maybe?", mood: 'sly' },
    { text: "I’m practising my sparkle. Ta-da! Did you see it? It was very small.", mood: 'laughing', action: 'laugh' },
    { text: "Fairies don’t sleep. We just close our eyes and think about glitter.", mood: 'happy' },
    { text: "Have you tried the snow globe? It’s like holding a tiny winter.", mood: 'helpful' },
    { text: "If you make a shadow bird with your hands, I’ll make it fly. Promise!", mood: 'sly' },
    { text: "My favourite colour is sparkle. Is that a colour? It is now.", mood: 'happy' },
    { text: "Me? Bored? Never. Okay, a little. Do some magic!", mood: 'sly' },
    { text: "Do you hear that? That’s the sound of magic waiting for you.", mood: 'sly' },
    { text: "I once raced a butterfly. It won. I let it win. Mostly.", mood: 'laughing', action: 'laugh' },
    { text: "Hum hum hum. A fairy song. It goes: hum hum hum.", mood: 'happy' },
  ],
  poke: () => [
    { text: 'Hellooo? Is this glass? *tap tap*', mood: 'sly', action: 'poke' },
    { text: 'Boop!', mood: 'laughing', action: 'poke' },
    { text: 'Knock knock! Who’s there? Pip! Pip who? Pip-pip hooray!', mood: 'laughing', action: 'poke' },
    { text: 'Tap tap. Is this thing magic? Oh good, it is.', mood: 'sly', action: 'poke' },
    { text: "Me? I didn’t do anything!", mood: 'laughing', action: 'poke' },
    { text: "Peekaboo! Did I scare you? No? Rats.", mood: 'sly', action: 'poke' },
    { text: "Hello in there! It’s me, Pip, your favourite fairy!", mood: 'laughing', action: 'poke' },
  ],
  mode: (c) =>
    (c as { mode: FairyMode }).mode === 'guide'
      ? [
          { text: 'Guide mode! No more mischief, promise. Watch my little card: I’ll show you how.', mood: 'helpful', hold: 4.5 },
          { text: 'Okay, magician. Let me show you. One step at a time, nice and slow.', mood: 'helpful', hold: 4.5 },
          { text: 'I’m listening. I’ll guide you gently, one gesture at a time.', mood: 'helpful', hold: 4.5 },
        ]
      : [
          { text: 'Mischief mode. Did you miss me?', mood: 'laughing', action: 'laugh', hold: 3 },
          { text: 'The mischief is back! Did you miss me?', mood: 'laughing', action: 'laugh', hold: 3 },
          { text: 'Ooh, freedom! Now, where was I? Ah yes. Trouble!', mood: 'sly', action: 'laugh', hold: 3 },
        ],
  magic: (c) => MAGIC_LINES[(c as { key: MagicKey }).key] ?? [],
  help: (c) => {
    const i = (c as { instruction: string }).instruction;
    return [
      { text: i, mood: 'helpful', action: 'point', hold: 6 },
      { text: `Okay, magician. Let me show you. ${i}`, mood: 'helpful', action: 'point', hold: 6.5 },
      { text: `Nice and slow. ${i}`, mood: 'helpful', action: 'point', hold: 6 },
      { text: `Next one. ${i}`, mood: 'helpful', action: 'point', hold: 6 },
    ];
  },
  awaken: (c) => {
    const a = c as { element: AwakenElement; beat: AwakenBeat };
    if (a.beat === 'tease')
      return [
        { text: 'Ohhh, look who’s becoming a powerful magician! Think you can handle a little more?', mood: 'sly', action: 'poke', hold: 4.5 },
        { text: 'Ooh, you’re good at this… want to see what’s REALLY inside that magic?', mood: 'sly', action: 'poke', hold: 4.5 },
        { text: "Should we try something a LITTLE dangerous? I know a secret about this magic.", mood: 'sly', action: 'poke', hold: 4.5 },
      ];
    if (a.beat === 'hint') return [{ text: `Go on! ${AWAKEN_HINT[a.element]}. I promise nothing terrible will happen!`, mood: 'sly', action: 'point', hold: 5.5 }];
    const ls3 = kingdomStatus('lightning');
    const wolf = a.element === 'lightning' && stormGuardian() === 'wolf' && (ls3 === 'ready' || ls3 === 'loading');
    const text =
      // (PYRATHOS is a phoenix in the 3D volcano and in its painted fallback alike)
      (a.element === 'fire' && fireMode() === 'pyrathos' && fireGuardian() === 'phoenix' && PYRATHOS_LINES[a.beat]) ||
      (a.element === 'fire' && fireMode() === 'pyrathos' && fireGuardian() === 'dragon' && (kingdomStatus('fire') === 'ready' || kingdomStatus('fire') === 'loading') && PYRATHOS_DRAGON_LINES[a.beat]) ||
      (a.element === 'fire' && fireMode() !== 'vorkhal' && PHOENIX_LINES[a.beat]) ||
      (a.element === 'nature' && guardianKind() === 'aurelia' && ELARIA_LINES[a.beat]) ||
      (wolf && KAELUM_LINES[a.beat]) ||
      (a.element === 'ice' && iceGuardian() === 'leopard' && NIVARA_LEOPARD_LINES[a.beat]) ||
      AWAKEN_LINES[a.element][a.beat];
    if (!text) return [];
    const mood: FairyMood = a.beat === 'after' ? 'excited' : a.beat === 'surge' ? 'worried' : 'surprised';
    const action = a.beat === 'after' ? 'celebrate' : a.beat === 'surge' ? undefined : 'surprise';
    return [{ text, mood, action, hold: a.beat === 'cut' ? 5 : 3.6 }];
  },
  vanish: (c) => {
    switch ((c as { beat: VanishBeat }).beat) {
      case 'ready':
        return [
          { text: 'Ooh, the vanishing trick! Stand still a second so the room remembers what’s behind you.', mood: 'sly', hold: 5 },
          { text: 'Want to disappear? Snap your fingers and poof! I’ll hold your spot.', mood: 'sly', hold: 4.5 },
          { text: 'Tip: step out of view while I learn the room, and you’ll vanish perfectly!', mood: 'helpful', hold: 5 },
        ];
      case 'start':
        return [
          { text: 'Poof! Bye-bye, magician! Hee-hee!', mood: 'laughing', action: 'laugh' },
          { text: 'Oh no, you’re melting! Just kidding, it’s magic.', mood: 'laughing', action: 'laugh' },
          { text: 'Abracadabra… and there you go!', mood: 'excited', action: 'celebrate' },
        ];
      case 'gone':
        return [
          { text: 'Hellooo? Where did you go? I can’t see you anywhere!', mood: 'surprised', action: 'surprise', hold: 4 },
          { text: 'Completely invisible! Quick, go steal a cookie.', mood: 'sly', hold: 4 },
          { text: 'You’re gone! Now I can eat all the fairy snacks myself.', mood: 'laughing', action: 'laugh', hold: 4 },
          { text: 'Wow, not even a shadow left. Best vanishing ever!', mood: 'excited', action: 'celebrate', hold: 4 },
        ];
      case 'still-gone':
        return [
          { text: 'Psst… are you still there? Snap again to come back!', mood: 'worried', hold: 4.5 },
          { text: 'Being invisible is fun, but I miss your face. Snap your fingers!', mood: 'happy', hold: 4.5 },
          { text: 'I’m talking to an empty room. This is fine. Totally fine.', mood: 'sly', hold: 4.5 },
          { text: 'If you can hear me, wave! Oh wait, I can’t see you. Hee-hee.', mood: 'laughing', action: 'laugh', hold: 4.5 },
        ];
      case 'back':
        return [
          { text: 'There you are! Welcome back, all in one piece!', mood: 'excited', action: 'celebrate' },
          { text: 'Ta-daaa! Back from the land of invisible things.', mood: 'excited', action: 'celebrate' },
          { text: 'Oh good, you came back with all your fingers. I counted.', mood: 'laughing', action: 'laugh' },
        ];
    }
    return [];
  },
  lantern: (c) => {
    switch ((c as { beat: LanternBeat }).beat) {
      case 'appear':
        return [
          { text: 'A lantern! Make a wish… then slowly lift your hands and let it go.', mood: 'happy', hold: 4 },
          { text: 'Shhh. Think of a wish. A really good one. Now lift it up, slowly…', mood: 'happy', hold: 4 },
        ];
      case 'release':
        return [
          { text: 'Look up… there are hundreds of them! Everyone made a wish tonight.', mood: 'excited', action: 'celebrate', hold: 4.4 },
          { text: 'Your wish is flying! And look, the whole sky is joining in…', mood: 'excited', action: 'celebrate', hold: 4.2 },
        ];
      case 'wish':
        return [{ text: 'Another wish? Greedy! I love it. Lift it up!', mood: 'sly', hold: 3.4 }];
      case 'hint-lift':
        return [{ text: 'Lift both hands up, slowly, like you’re giving it to the sky.', mood: 'happy', action: 'point', hold: 3.6 }];
      case 'bye':
        return [{ text: 'The lanterns are drifting off to the stars. I hope your wish comes true.', mood: 'happy', hold: 4 }];
    }
    return [];
  },
  umbrella: (c) => {
    const u = c as { beat: UmbrellaBeat; line?: string };
    switch (u.beat) {
      case 'swarm':
        return [
          { text: 'Butterflies! Your hands were full of BUTTERFLIES! Hold still… they want to land on you!', mood: 'excited', action: 'celebrate', hold: 4 },
          { text: 'Whoa! Where did they all come from? Stay still, they like you!', mood: 'surprised', action: 'surprise', hold: 4 },
        ];
      case 'land':
        return [
          { text: 'One landed on you! Don’t move… don’t sneeze… okay you can breathe.', mood: 'excited', hold: 3.8 },
          { text: 'They’re resting on your hands! That means they trust you. They never land on ME.', mood: 'worried', hold: 3.8 },
        ];
      case 'garden':
        return [
          { text: 'A whole butterfly garden! Look behind you! Hundreds of them!', mood: 'excited', action: 'celebrate', hold: 4 },
          { text: 'Flowers everywhere and butterflies EVERYWHERE! Is this what spring smells like?', mood: 'excited', action: 'celebrate', hold: 4 },
        ];
      case 'bye':
        return [{ text: 'Bye-bye, butterflies! They left you golden sparkles as a thank-you.', mood: 'happy', hold: 3.4 }];
      case 'hint-palms':
        return [
          { text: 'It takes BOTH hands! Open both palms toward me and hold them still.', mood: 'helpful', action: 'point', hold: 3.8 },
          { text: 'One hand is lonely. Open the other one too, palms facing me!', mood: 'sly', action: 'point', hold: 3.6 },
        ];
      case 'hint-garden':
        return [{ text: 'Now lift both hands up high, above your head. Something big is waiting!', mood: 'excited', action: 'point', hold: 3.8 }];
    }
    return [];
  },
  prank: (c) => {
    switch ((c as { beat: PrankBeat }).beat) {
      case 'poked':
        return [
          { text: 'Hey! You POKED me! Oh, that means… REVENGE!', mood: 'sly', action: 'laugh', hold: 2.6 },
          { text: 'Did you just poke a fairy? Okay. Okay. You asked for it.', mood: 'sly', action: 'laugh', hold: 2.6 },
        ];
      case 'plan':
        return [
          { text: 'Hmm, hmm… I just had a teeny tiny idea. Don’t mind me.', mood: 'sly', action: 'laugh', hold: 2.6 },
          { text: 'Shhh… nothing’s happening. Nothing at all.', mood: 'sly', hold: 2.6 },
        ];
      case 'moon':
        return [
          { text: 'Uh-oh. My wand went fzzzt! That was the… um… MOON button. Don’t panic!', mood: 'worried', action: 'surprise', hold: 4.6 },
          { text: 'Oops! Wrong spell! Welcome to the Moon? Mind the craters!', mood: 'worried', action: 'surprise', hold: 4.6 },
        ];
      case 'mars':
        return [
          { text: 'Not MARS! Why is it Mars? Okay okay okay, I can fix this…', mood: 'worried', action: 'surprise', hold: 4.6 },
          { text: 'Mars? It’s very red and very dusty and very NOT home. Fixing it, fixing it!', mood: 'worried', action: 'surprise', hold: 4.6 },
        ];
      case 'home':
        return [
          { text: 'Welcome home! Did you bring me a space rock?', mood: 'laughing', action: 'laugh', hold: 3.4 },
          { text: 'And we’re back! Total accident. Completely.', mood: 'laughing', action: 'laugh', hold: 3.4 },
        ];
      case 'cloud':
        return [
          { text: 'A personal raincloud, just for you! It follows you everywhere!', mood: 'laughing', action: 'laugh', hold: 4.6 },
          { text: 'Look up! Don’t worry, it only rains on special people!', mood: 'laughing', action: 'laugh', hold: 4.6 },
        ];
      case 'cloud-sorry':
        return [{ text: 'Okay, okay, I’m sorry! Here, the cloud says sorry too. With hearts!', mood: 'happy', action: 'celebrate', hold: 3.8 }];
      case 'announce':
        return [
          { text: 'Behold! My GREATEST spell EVER! Stand back… this is going to be HUGE!', mood: 'excited', action: 'point', hold: 2.6 },
          { text: 'Ladies and gentlemen… the most magnificent magic in the universe! Ready?', mood: 'excited', action: 'point', hold: 2.6 },
        ];
      case 'fizzle':
        return [
          { text: 'Oh no… it went pfft. My magic is… broken. I’m just a regular bug with wings now.', mood: 'worried', hold: 2.8 },
          { text: 'That… wasn’t supposed to happen. Did my magic run out? Is it… gone forever?', mood: 'worried', hold: 2.8 },
        ];
      case 'surprise':
        return [
          { text: 'SURPRISE! Got you! Did you really think my magic could break?', mood: 'laughing', action: 'celebrate', hold: 4.2 },
          { text: 'HA! Gotcha! Fairy magic NEVER breaks! Your face!', mood: 'laughing', action: 'celebrate', hold: 4.2 },
        ];
      case 'innocent':
        return [
          { text: 'Who, me? I wasn’t doing anything! Everything’s back to normal. How can I help?', mood: 'helpful', hold: 4 },
          { text: 'A prank? What prank? I was just polishing my wand. Let me help you instead!', mood: 'helpful', hold: 4 },
        ];
      default:
        return [];
    }
  },
  mirror: (c) => {
    const m = c as { beat: MirrorBeat; line?: string };
    switch (m.beat) {
      case 'appear':
        return [
          { text: 'Ooh… an old mirror. It’s all misty. Wipe the glass with your hand, I dare you!', mood: 'sly', action: 'point', hold: 4 },
          { text: 'A magic mirror! Someone fogged it up. Wave your hand over the glass to clean it!', mood: 'excited', action: 'point', hold: 4 },
        ];
      case 'hint-wipe':
        return [{ text: 'Wave your hand right over the glass, like wiping a foggy window. Big circles!', mood: 'happy', action: 'point', hold: 3.8 }];
      case 'reveal':
        return [
          { text: `Is that… YOU? In ${m.line ?? 'another world'}? You look enchanted! I look exactly the same. Rude.`, mood: 'surprised', action: 'surprise', hold: 4.4 },
          { text: `Look at you! The mirror shows you in ${m.line ?? 'another world'}, with a crown of light!`, mood: 'excited', action: 'celebrate', hold: 4.2 },
        ];
      case 'world':
        return [
          { text: `Now you’re in ${m.line ?? 'another world'}! Swipe again, I want to see them all!`, mood: 'excited', hold: 3.4 },
          { text: `${m.line ? m.line.charAt(0).toUpperCase() + m.line.slice(1) : 'A new world'}! It suits you. Everything suits you in there.`, mood: 'happy', hold: 3.4 },
        ];
      case 'touch':
        return [{ text: 'Careful! The glass ripples like water when you touch it. Don’t fall in!', mood: 'worried', hold: 3.4 }];
      case 'hint-swipe':
        return [{ text: 'Swipe your hand across the glass, quick, like turning a page!', mood: 'sly', action: 'point', hold: 3.6 }];
      case 'hint-secret':
        return [
          { text: 'Pssst. Old mirrors keep a secret. Press your palm flat on the glass… and hold it.', mood: 'sly', action: 'point', hold: 4.2 },
          { text: 'I heard this mirror hides a secret world. Put your palm on the glass and keep it there!', mood: 'sly', action: 'point', hold: 4.2 },
        ];
      case 'secret':
        return [
          { text: 'It’s coming OUT of the mirror! The secret world is all around you!', mood: 'excited', action: 'celebrate', hold: 4.2 },
          { text: 'Whoa… the mirror opened! We’re INSIDE the secret world now. Don’t touch anything. Okay, touch everything.', mood: 'surprised', action: 'surprise', hold: 4.4 },
        ];
      case 'bye':
        return [{ text: 'The mirror is gone… but it remembers your face. In a nice way!', mood: 'happy', hold: 3.4 }];
      default:
        return [];
    }
  },
  rose: (c) => {
    switch ((c as { beat: RoseBeat }).beat) {
      case 'appear':
        return [
          { text: 'The enchanted rose! Isn’t it beautiful? Go on, touch the glass!', mood: 'excited', action: 'point', hold: 3.6 },
          { text: 'Ooh, a rose under glass. Very fancy. Very mysterious. Touch it!', mood: 'sly', action: 'point', hold: 3.6 },
        ];
      case 'touch':
        return [{ text: 'It feels you! Keep your hand there… it’s waking up!', mood: 'excited', hold: 3.2 }];
      case 'bloom':
        return [{ text: 'It bloomed! Look at those petals… so velvety!', mood: 'excited', action: 'celebrate', hold: 3.4 }];
      case 'curse':
        return [
          { text: 'Wait… why is it getting dark? Oh no. Oh NO. It was a trap! Thorns!', mood: 'worried', action: 'surprise', hold: 4 },
          { text: 'Uh oh. That rose was cursed! The thorns are coming for you!', mood: 'worried', action: 'surprise', hold: 3.8 },
        ];
      case 'push':
        return [
          { text: 'Break free! Push both arms out to the sides, HARD!', mood: 'worried', action: 'point', hold: 3.8 },
          { text: 'Don’t just stand there! Throw your arms out wide and snap those thorns!', mood: 'worried', action: 'point', hold: 3.8 },
        ];
      case 'free':
        return [
          { text: 'YOU DID IT! Look, the thorns turned into rose petals!', mood: 'excited', action: 'celebrate', hold: 3.6 },
          { text: 'Ha! Take that, thorns! You’re free!', mood: 'excited', action: 'celebrate', hold: 3.2 },
        ];
      case 'rescue':
        return [{ text: 'Okay, okay, I’ll help! Fairy power… GO!', mood: 'excited', action: 'celebrate', hold: 3.2 }];
      case 'petal':
        return [{ text: 'Oh! A petal fell… and look behind you! Something’s changing!', mood: 'surprised', action: 'surprise', hold: 3.8 }];
      case 'castle':
        return [
          { text: 'We’re in a CASTLE! Is that candlestick… winking at me?', mood: 'surprised', action: 'surprise', hold: 3.8 },
          { text: 'A whole enchanted castle! I call the tallest tower!', mood: 'excited', action: 'celebrate', hold: 3.6 },
        ];
      case 'half':
        return [{ text: 'The petals are running out! Arms out, wide and strong. Push!', mood: 'worried', action: 'point', hold: 3.4 }];
      case 'last':
        return [{ text: 'The last petal! It’s now or never. PUSH!', mood: 'worried', action: 'point', hold: 3 }];
      case 'broken':
        return [{ text: 'The curse is BROKEN! Look how it shines! I’m not crying, it’s pollen!', mood: 'excited', action: 'celebrate', hold: 4 }];
      case 'gone':
        return [{ text: 'And the castle is gone. Was it a dream? I can still smell roses.', mood: 'happy', hold: 3.6 }];
    }
    return [];
  },
  dragon: (c) => {
    const d = c as { beat: DragonBeat; stage?: number; line?: string };
    switch (d.beat) {
      case 'appear':
        return [
          { text: 'Careful. That is a dragon egg… and something inside is very much alive.', mood: 'surprised', action: 'surprise', hold: 3.6 },
          { text: 'Feel that warmth? Keep it in your hands. Dragons remember who kept them warm.', mood: 'excited', action: 'point', hold: 3.8 },
        ];
      case 'crack':
        return [
          d.stage === 1
            ? { text: 'It moved. It knows you are there.', mood: 'surprised', action: 'surprise', hold: 2.8 }
            : d.stage === 2
              ? { text: 'Hear that? Claws, on the inside of the shell.', mood: 'excited', action: 'point', hold: 3.2 }
              : { text: 'The shell is giving way. Do not blink.', mood: 'excited', action: 'surprise', hold: 3 },
        ];
      case 'hatch':
        if (d.line) return [{ text: d.line, mood: 'excited', action: 'celebrate', hold: 4 }];
        return [
          { text: 'A dragon is born. Small now… but look at those eyes.', mood: 'excited', action: 'celebrate', hold: 3.6 },
          { text: 'It is looking at you. The first face a dragon sees, it never forgets.', mood: 'excited', action: 'celebrate', hold: 3.8 },
        ];
      case 'play':
        return [
          { text: 'It sneezed sparks at me. I shall take that as a compliment.', mood: 'sly', hold: 3.2 },
          { text: 'Mind your fingers. Even its baby teeth could cut steel.', mood: 'worried', hold: 3.2 },
          { text: 'Tiny, yes. But one day kingdoms will tremble at that shape.', mood: 'excited', action: 'celebrate', hold: 3.4 },
          { text: 'It is testing its wings. Give it a century… or a single boop.', mood: 'sly', hold: 3.4 },
          { text: 'Touch its nose with one finger. You will see what it truly is.', mood: 'sly', action: 'point', hold: 3.6 },
        ];
      case 'poke':
        if (d.line) return [{ text: d.line, mood: 'surprised', action: 'surprise', hold: 4.2 }];
        return [
          { text: 'You touched its nose. Now stand back.', mood: 'surprised', action: 'surprise', hold: 3 },
          { text: 'Oh no. Oh, YES. It is growing!', mood: 'excited', action: 'surprise', hold: 2.8 },
        ];
      case 'dropped':
        return [{ text: 'You let go… and it floats. Dragon eggs do not fall for anyone.', mood: 'worried', action: 'surprise', hold: 3.6 }];
      case 'bye':
        return [
          { text: 'Fly well, little one. We will meet again, when you are vast.', mood: 'happy', hold: 3.6 },
          { text: 'Gone into the night. Shall we wake another? There are three more bloodlines.', mood: 'sly', hold: 3.8 },
        ];
    }
    return [];
  },
  universe: (c) => {
    const u = c as { beat: UniverseBeat; line?: string };
    switch (u.beat) {
      case 'galaxy':
        return [
          { text: 'A baby galaxy! Hold it gently… don’t drop it!', mood: 'excited', action: 'surprise', hold: 3 },
          { text: 'LOOK! It’s spinning! Keep holding, I’ll say the magic words!', mood: 'excited', action: 'point', hold: 3 },
        ];
      case 'chant':
        return [{ text: 'Tiny stars and tiny moons, twirl and spin and hum your tunes… UNIVERSE, BLOOM!', mood: 'sly', action: 'celebrate', hold: 4.2 }];
      case 'scene':
        return u.line ? [{ text: u.line, mood: 'excited', action: 'point', hold: 3.8 }] : [];
      case 'dropped':
        return [{ text: 'Oops, you let go! Galaxies are slippery. Try again!', mood: 'worried', hold: 3 }];
      case 'home':
        return [
          { text: 'Back home! Space is big and my wings are tired. Again?', mood: 'happy', hold: 3.5 },
          { text: 'Phew, back on Earth! Did you bring me a souvenir? No? Hmph.', mood: 'sly', hold: 3.5 },
        ];
    }
  },
  ghost: (c) => {
    const g = c as { beat: GhostBeat; filter?: string };
    switch (g.beat) {
      case 'psst':
        return [{ text: 'Psst! Hey, magician…', mood: 'sly', hold: 2.6 }];
      case 'behind':
        return [{ text: 'Don’t panic, but I think something is behind you.', mood: 'worried', hold: 3 }];
      case 'turn':
        return [{ text: 'Turn around for a second. Go on!', mood: 'sly', action: 'point', hold: 4 }];
      case 'nudge':
        return [
          { text: 'Go on, take a peek behind you! I’ll wait right here.', mood: 'sly' },
          { text: 'Just a quick look behind you… it’s fine. Probably.', mood: 'laughing' },
        ];
      case 'away':
        return [{ text: '…oh! Oh my stars. Okay, you can turn back now!', mood: 'surprised', hold: 3.5 }];
      case 'reveal':
        return [
          { text: 'BOO! Meet Boo — the friendliest ghost in the whole castle!', mood: 'laughing', action: 'laugh', hold: 4 },
          { text: 'SURPRISE! Don’t worry, Boo only haunts people with cookies.', mood: 'laughing', action: 'laugh', hold: 4 },
        ];
      case 'filter':
        return [
          { text: `${g.filter}! Boo gave you a makeover!`, mood: 'excited' },
          { text: `Ooh, ${g.filter}! Very you.`, mood: 'happy' },
          { text: `${g.filter}! I can’t stop looking!`, mood: 'laughing' },
        ];
    }
  },
};

/**
 * More things for Pip to say (Dec 19): gentler, warmer lines added to each
 * moment. Key = 'kind' (every cue of that kind) or 'kind:beat' (one beat; for
 * 'magic' the beat is the MAGIC_LINES key). Merged into POOLS below.
 */
const EXTRA_LINES: Record<string, FairyLine[]> = {
  hello: [
    { text: 'Hello, magician. I’ve been waiting for you. The stars said you’d come today.', mood: 'happy', action: 'celebrate', hold: 4.5 },
    { text: 'Oh, you’re here! My wings are all fluttery. Let’s make something beautiful.', mood: 'excited', action: 'celebrate', hold: 4.5 },
    { text: 'Hi, I’m Pip. Raise your hands into the light, and I’ll show you a little wonder.', mood: 'happy', hold: 4.5 },
  ],
  step: [
    { text: 'Ooh, so graceful. Like a real magician.', mood: 'happy' },
    { text: 'Mmm, I felt that one in my wings.', mood: 'happy' },
    { text: 'Gently does it. You’re wonderful at this.', mood: 'happy' },
    { text: 'There it is! The magic is listening to you.', mood: 'excited' },
    { text: 'Look how the sparkles follow your fingers.', mood: 'happy' },
    { text: 'You make it look so easy.', mood: 'happy' },
  ],
  success: [
    { text: 'Oh, that was so beautiful, I almost forgot to fly.', mood: 'happy', action: 'celebrate', hold: 3.5 },
    { text: 'You made real magic. I’ll remember this one forever.', mood: 'happy', action: 'celebrate', hold: 3.5 },
    { text: 'My heart is all sparkly. That was perfect.', mood: 'excited', action: 'celebrate', hold: 3.2 },
    { text: 'Look what you did! The whole room is glowing.', mood: 'excited', action: 'celebrate', hold: 3.2 },
  ],
  fail: [
    { text: 'The magic slipped away. That’s alright, it always comes back.', mood: 'helpful', hold: 3.8 },
    { text: 'Oopsie. Even fairies drop their wands sometimes. Let’s try again.', mood: 'laughing', action: 'laugh', hold: 3.8 },
  ],
  'no-hands': [
    { text: 'Where are your lovely hands? Bring them back into the light for me.', mood: 'helpful' },
    { text: 'I miss your hands already. Hold them up in front of you.', mood: 'happy' },
  ],
  idle: [
    { text: 'Did you know? Every sparkle you see is a tiny wish that came true.', mood: 'happy', hold: 4.2 },
    { text: 'I love it here with you. It’s my favourite part of the day.', mood: 'happy', hold: 3.8 },
    { text: 'Shall we try another spell? The menu has so many wonders.', mood: 'helpful', hold: 3.8 },
    { text: 'Hmm hmm hmm… sorry, I’m humming a fairy song.', mood: 'happy', hold: 3.6 },
    { text: 'If you ever need help, just tap me. I’ll switch to Guide mode.', mood: 'helpful', hold: 4 },
    { text: 'Your hands are full of magic. I can see it glowing.', mood: 'happy', hold: 3.6 },
    { text: 'Sometimes I count the stars. I always lose count at a thousand and two.', mood: 'happy', hold: 4 },
  ],
  poke: [
    { text: 'Hee-hee, that tickles! Gently, I’m very small.', mood: 'laughing', action: 'laugh' },
    { text: 'Oh! Hello to you too.', mood: 'happy' },
    { text: 'Boop! Now you have fairy dust on your finger.', mood: 'laughing', action: 'laugh' },
  ],
  'wrong-hand': [
    { text: 'So close, sweetheart. Just switch hands and it will work.', mood: 'helpful', action: 'point' },
  ],
  'rotate-wrist': [
    { text: 'Gently turn your wrist, as if you’re stirring honey.', mood: 'helpful' },
    { text: 'Slow little circles with your wrist. That’s all it needs.', mood: 'helpful' },
  ],
  'vanish:ready': [
    { text: 'Ready to become invisible? Snap your fingers when you’re ready.', mood: 'sly', hold: 4 },
    { text: 'Stand nice and still for a moment. The room is learning what’s behind you.', mood: 'helpful', hold: 4.5 },
  ],
  'vanish:start': [
    { text: 'Here we go… gently, gently, into the light.', mood: 'happy' },
    { text: 'Ooh, you’re turning into sparkles!', mood: 'excited', action: 'celebrate' },
  ],
  'vanish:gone': [
    { text: 'You’re completely invisible now. Not even I can see you.', mood: 'surprised', action: 'surprise', hold: 4 },
    { text: 'Gone, like a dream in the morning. So magical.', mood: 'happy', hold: 4 },
  ],
  'vanish:still-gone': [
    { text: 'It’s very quiet without you. Snap your fingers to come back.', mood: 'happy', hold: 4.5 },
  ],
  'vanish:back': [
    { text: 'Welcome back! You’re glowing a little. That’s the magic.', mood: 'happy', action: 'celebrate' },
    { text: 'There you are. I knew you’d come back to me.', mood: 'happy', action: 'celebrate' },
  ],
  'rose:appear': [
    { text: 'An enchanted rose… isn’t it the most beautiful thing you’ve ever seen?', mood: 'happy', hold: 4 },
  ],
  'rose:bloom': [
    { text: 'Look at it opening, petal by petal. Like a little heartbeat.', mood: 'happy', hold: 4 },
  ],
  'rose:curse': [
    { text: 'Oh no… the rose was cursed. The thorns are wrapping around you. Push your arms out, you can break them!', mood: 'worried', hold: 5 },
  ],
  'rose:free': [
    { text: 'You broke the thorns! They turned into rose petals. You’re so brave.', mood: 'excited', action: 'celebrate', hold: 4 },
  ],
  'rose:castle': [
    { text: 'Look around you. The castle has woken up for you.', mood: 'excited', action: 'celebrate', hold: 4 },
  ],
  'dragon:appear': [
    { text: 'A dragon egg. Warm as a heartbeat… and something inside is dreaming of fire.', mood: 'happy', hold: 4 },
  ],
  'dragon:hatch': [
    { text: 'Welcome to the world, little one. It is yours now.', mood: 'excited', action: 'celebrate', hold: 3.6 },
  ],
  'dragon:play': [
    { text: 'It trusts you. Do you know how rare that is, for a dragon?', mood: 'happy', hold: 3.6 },
    { text: 'Gently. It is small, but it is still a dragon.', mood: 'helpful', hold: 3.6 },
  ],
  'lantern:appear': [
    { text: 'Hold it softly. A lantern carries your wish all the way to the stars.', mood: 'happy', hold: 4.2 },
  ],
  'lantern:release': [
    { text: 'There it goes… I hope your wish comes true. I really do.', mood: 'happy', hold: 4 },
  ],
  'umbrella:garden': [
    { text: 'A whole garden of butterflies, just for you.', mood: 'excited', action: 'celebrate', hold: 3.6 },
  ],
  'umbrella:land': [
    { text: 'Shh, stay very still. A butterfly is resting on you.', mood: 'happy', hold: 3.8 },
  ],
  'mirror:appear': [
    { text: 'An old magic mirror. I wonder what it wants to show you.', mood: 'sly', hold: 3.8 },
  ],
  'mirror:world': [
    { text: 'Look, you’re standing in another world. You look like you belong there.', mood: 'happy', hold: 4 },
  ],
  'magic:snowglobe:hint': [{ text: 'Bring both palms together, then slowly pull them apart.', mood: 'helpful', action: 'point', hold: 4 }],
  'magic:snowglobe:appear': [{ text: 'A tiny snowy village… and look, there’s a little you inside!', mood: 'excited', action: 'celebrate', hold: 4 }],
  'magic:snowglobe:shake': [{ text: 'Look at the snow dance.', mood: 'excited', hold: 3 }],
  'magic:snowglobe:storm': [{ text: 'It’s snowing everywhere! Catch a snowflake!', mood: 'excited', action: 'celebrate', hold: 3.4 }],
  'magic:snowglobe:settle': [{ text: 'Shh… the snow is settling, soft and quiet.', mood: 'happy', hold: 3.4 }],
  'magic:snowglobe:bye': [{ text: 'The little village says goodbye. Wave back!', mood: 'happy', hold: 3.2 }],
  'magic:shadows:hint': [
    { text: 'Look at the little hand pictures. Copy one with your hand and hold it still.', mood: 'helpful', action: 'point', hold: 4.5 },
    { text: 'Make a shape with your hand and hold it for a second. Your shadow will come alive.', mood: 'helpful', action: 'point', hold: 4.5 },
  ],
  'magic:shadows:bird': [{ text: 'A little shadow bird! Fly, little one, fly!', mood: 'excited', action: 'celebrate', hold: 3.2 }],
  'magic:shadows:bunny': [{ text: 'Hop, hop, hop! What a sweet little bunny.', mood: 'happy', action: 'celebrate', hold: 3.2 }],
  'magic:shadows:wolf': [{ text: 'Awoooo! Don’t worry, he’s a friendly wolf.', mood: 'laughing', action: 'laugh', hold: 3.2 }],
  'magic:shadows:butterfly': [{ text: 'A shadow butterfly, made with both your hands. So lovely.', mood: 'happy', action: 'celebrate', hold: 3.4 }],
  'magic:fireflies:hint': [{ text: 'Cup both hands together, like you’re holding water.', mood: 'helpful', action: 'point', hold: 4 }],
  'magic:fireflies:gather': [{ text: 'The fireflies are coming to you. They feel safe in your hands.', mood: 'happy', hold: 3.8 }],
  'magic:fireflies:release': [{ text: 'Open your hands… and let them float away.', mood: 'happy', hold: 3.4 }],
  'magic:fireflies:blow': [{ text: 'More bubbles! Each one has a little surprise inside.', mood: 'excited', hold: 3.4 }],
  'magic:mirror:lag': [{ text: 'Did your reflection just wave late? Hee-hee, it’s a little sleepy.', mood: 'laughing', action: 'laugh', hold: 3.6 }],
};

for (const [key, lines] of Object.entries(EXTRA_LINES)) {
  const i = key.indexOf(':');
  const kind = (i < 0 ? key : key.slice(0, i)) as FairyCueKind;
  const beat = i < 0 ? null : key.slice(i + 1);
  const base = POOLS[kind];
  POOLS[kind] = (c) => {
    const r = base(c);
    const b = (c as { beat?: string; key?: string }).beat ?? (c as { key?: string }).key;
    return beat === null || beat === b ? [...r, ...lines] : r;
  };
}

/** the lines she says most often (her voice fetches these ahead of time) */
export function commonLines(): string[] {
  const kinds: FairyCue[] = [{ kind: 'hello' }, { kind: 'step' }, { kind: 'success' }, { kind: 'fail' }, { kind: 'no-hands' }, { kind: 'mode', mode: 'guide' }, { kind: 'mode', mode: 'mischief' }];
  return kinds.flatMap((c) => POOLS[c.kind](c).map((l) => l.text));
}

/**
 * Lines that depend on what Pip remembers (see pipMemory.ts and ScriptedPersonality):
 * a returning magician's greeting, a spell done once already this visit, how many spells
 * have been finished, and meeting all five guardians.
 * (exported for the voice-recording tools, scripts/voice)
 */
export const MEMORY_POOLS = {
  /** a returning magician */
  helloBack: (): FairyLine[] => [
    { text: 'Welcome back to the magic show! I saved you the best seat.', mood: 'happy', action: 'celebrate', hold: 4.5 },
    { text: 'You came back! I told the butterflies you would. They owe me a dewdrop.', mood: 'laughing', action: 'celebrate', hold: 4.8 },
    { text: 'Oh, it’s you again! My favourite magician. Don’t tell the others.', mood: 'sly', action: 'celebrate', hold: 4.5 },
    { text: 'Welcome back! I kept the magic warm for you.', mood: 'happy', action: 'celebrate', hold: 4 },
    { text: 'There you are! The wand missed you. Okay, fine, I missed you too.', mood: 'happy', action: 'celebrate', hold: 4.6 },
  ],
  /** back after two weeks or more */
  helloLong: (): FairyLine[] => [
    { text: 'It’s been ages! I nearly forgot what your sparkle looked like. Welcome back!', mood: 'excited', action: 'celebrate', hold: 4.8 },
  ],
  /** late in the evening or at night */
  helloNight: (): FairyLine[] => [
    { text: 'Up so late? Good. The best magic happens after dark.', mood: 'sly', hold: 4.2 },
  ],
  /** in the morning */
  helloMorning: (): FairyLine[] => [
    { text: 'Good morning, magician! Fresh magic, still warm from the oven.', mood: 'happy', action: 'celebrate', hold: 4.2 },
  ],
  guideHelloBack: (): FairyLine[] => [
    { text: 'Welcome back. Let’s take it gently, one step at a time, like before.', mood: 'helpful', hold: 4.6 },
    { text: 'Hello again. I’m glad you came back. Ready whenever you are.', mood: 'helpful', hold: 4.4 },
  ],
  /** a spell already finished this visit is chosen again */
  again: (spell: string): FairyLine[] => [
    { text: `${spell} again? I knew you’d miss it!`, mood: 'laughing' },
    { text: `Back to ${spell}! Round two, and this time, extra sparkle.`, mood: 'excited' },
    { text: `${spell} once more? Show-off. I love it.`, mood: 'sly' },
  ],
  guideAgain: (spell: string): FairyLine[] => [{ text: `${spell} again. You know this one now, so let’s make it even smoother.`, mood: 'helpful' }],
  /** the n-th spell finished this visit (see MILESTONES) */
  milestone: (n: number): FairyLine[] => {
    const t: Record<number, string> = {
      3: 'That’s three spells already! You’re officially a magician now.',
      5: 'Five spells! I’m running out of ways to say wow. Wow!',
      8: 'Eight spells! The other fairies are asking for your autograph.',
      12: 'Twelve spells! I need a little nap… just kidding, keep going!',
    };
    return t[n] ? [{ text: t[n], mood: 'excited', action: 'celebrate', hold: 4.4 }] : [];
  },
  guideMilestone: (n: number): FairyLine[] => {
    const t: Record<number, string> = {
      3: 'That’s three spells. You’re learning beautifully.',
      5: 'Five spells now. Your hands really know the magic.',
      8: 'Eight spells. That’s a real magician’s evening.',
      12: 'Twelve spells. Wonderful work. Rest whenever you like.',
    };
    return t[n] ? [{ text: t[n], mood: 'happy', action: 'celebrate', hold: 4.2 }] : [];
  },
  /** once ever: the last of the five guardians has been met */
  allGuardians: (): FairyLine[] => [
    { text: 'That’s all five guardians! Fire, water, forest, ice and storm… and every one of them knows your name now.', mood: 'excited', action: 'celebrate', hold: 6.5 },
  ],
};
/** the counts of finished spells she celebrates */
export const MILESTONES = [3, 5, 8, 12] as const;
const GUARDIAN_COUNT = 5;

/** Cues the fairy voices in Guide mode: coaching, calm praise and greetings (no teasing, idle chatter or pokes). */
const GUIDE_ALLOWED: ReadonlySet<FairyCueKind> = new Set(['help', 'mode', 'placement', 'wrong-hand', 'no-hands', 'rotate-wrist', 'step', 'success', 'fail', 'hello', 'spell-change']);

/**
 * The Guide's own, calmer words for the moments she shares with Mischief mode
 * (praise, a miss, a greeting): warm and encouraging, never teasing.
 */
export const GUIDE_POOLS: Partial<Record<FairyCueKind, Pool>> = {
  hello: () => [
    { text: 'Hello, I’m Pip. I’ll guide you gently, one small step at a time.', mood: 'helpful', hold: 4.5 },
    { text: 'Hi there. Take a breath, relax your shoulders, and let’s make some magic together.', mood: 'helpful', hold: 4.8 },
  ],
  step: () => [
    { text: 'Lovely. That’s exactly right.', mood: 'happy' },
    { text: 'Well done. Let’s take the next step.', mood: 'happy' },
    { text: 'Beautiful. You’re doing really well.', mood: 'happy' },
    { text: 'Yes, just like that. Gently on to the next one.', mood: 'happy' },
    { text: 'Perfect. Your hands are doing great.', mood: 'happy' },
    { text: 'Good. Nice and calm, just like that.', mood: 'happy' },
  ],
  success: () => [
    { text: 'You did it. That was truly beautiful.', mood: 'happy', action: 'celebrate', hold: 3.5 },
    { text: 'Wonderful. You made real magic, all by yourself.', mood: 'happy', action: 'celebrate', hold: 3.5 },
    { text: 'That was lovely. I’m so proud of you.', mood: 'happy', action: 'celebrate', hold: 3.2 },
  ],
  fail: () => [
    { text: 'That’s okay. Magic takes a little practice. Let’s try again, slowly.', mood: 'helpful', hold: 4 },
    { text: 'No worries at all. Take a breath, and we’ll try once more.', mood: 'helpful', hold: 4 },
  ],
  'no-hands': () => [
    { text: 'I can’t see your hands right now. Raise them in front of you, about chest height.', mood: 'helpful', hold: 4.5 },
    { text: 'Your hands have left the picture. Bring them back in front of the camera, please.', mood: 'helpful', hold: 4.5 },
    { text: 'Let me see your hands. Hold them up in the light, in the middle of the picture.', mood: 'helpful', hold: 4.5 },
  ],
  'spell-change': (c) => [
    { text: `${(c as { spell: string }).spell}. I’ll show you each step as we go.`, mood: 'helpful' },
    { text: `Let’s try ${(c as { spell: string }).spell} together. Follow my lead.`, mood: 'helpful' },
  ],
};
/** the Ghost spell's story beats are part of the act, so even the Quiet Guide says them */
const GHOST_STORY: ReadonlySet<GhostBeat> = new Set(['psst', 'behind', 'turn', 'away', 'reveal']);

/** Minimum seconds between two lines of the same kind (keeps her from nagging). */
const COOLDOWN: Partial<Record<FairyCueKind, number>> = {
  step: 6,
  idle: 30,
  poke: 45,
  'no-hands': 25,
  placement: 5,
  'wrong-hand': 12,
  'rotate-wrist': 15,
  struggle: 30,
  'flower-transform': 5,
  animal: 2.5,
  'spell-change': 4,
  vanish: 2,
  magic: 1.5,
};

export class ScriptedPersonality implements FairyPersonality {
  private lastAt = new Map<FairyCueKind, number>();
  /** when each line was last said: she prefers lines she hasn't said for the longest */
  private saidAt = new Map<string, number>();
  /** this visit: the spell on stage, the spells finished, how many successes */
  private spell: string | null = null;
  private finished = new Set<string>();
  private successes = 0;
  constructor(
    private rand: () => number = Math.random,
    /** what she remembers between visits (a fresh, unsaved memory when none is given) */
    readonly memory: PipMemory = new PipMemory(null),
    private clock: () => Date = () => new Date(),
  ) {
    memory.startVisit(clock().getTime());
  }

  noteSpell(spell: string) {
    this.spell = spell;
  }

  /** her pool for this cue, with what she remembers taken into account */
  private poolFor(cue: FairyCue, ctx: PersonalityContext): FairyLine[] {
    const guide = ctx.mode === 'guide';
    const base = () => ((guide && GUIDE_POOLS[cue.kind]) || POOLS[cue.kind])(cue);
    if (cue.kind === 'hello') {
      const h = this.clock().getHours();
      const timely = guide ? [] : [...(h >= 22 || h < 5 ? MEMORY_POOLS.helloNight() : []), ...(h >= 5 && h < 10 ? MEMORY_POOLS.helloMorning() : [])];
      if (!this.memory.returning) return [...base(), ...timely];
      if (guide) return MEMORY_POOLS.guideHelloBack();
      return [...(this.memory.awayDays >= 14 ? MEMORY_POOLS.helloLong() : MEMORY_POOLS.helloBack()), ...timely];
    }
    if (cue.kind === 'spell-change' && this.finished.has(cue.spell)) return guide ? MEMORY_POOLS.guideAgain(cue.spell) : MEMORY_POOLS.again(cue.spell);
    if (cue.kind === 'success') {
      this.successes++;
      if (this.spell) this.finished.add(this.spell);
      const m = (MILESTONES as readonly number[]).includes(this.successes) ? (guide ? MEMORY_POOLS.guideMilestone : MEMORY_POOLS.milestone)(this.successes) : [];
      if (m.length) return m;
    }
    if (cue.kind === 'awaken' && (cue.beat === 'emerge' || cue.beat === 'after')) {
      const complete = this.memory.meet(cue.element, GUARDIAN_COUNT);
      // (met at its entrance; the celebration waits for the guardian's farewell)
      if (complete && cue.beat === 'emerge') this.allMetPending = true;
      if (cue.beat === 'after' && (complete || this.allMetPending)) {
        this.allMetPending = false;
        return MEMORY_POOLS.allGuardians();
      }
    }
    return base();
  }
  private allMetPending = false;

  respond(cue: FairyCue, ctx: PersonalityContext): FairyLine | null {
    // story beats are part of the act, so even the Guide says them (but never the mischievous tease)
    const story =
      (cue.kind === 'ghost' && GHOST_STORY.has(cue.beat)) ||
      (cue.kind === 'awaken' && cue.beat !== 'tease') ||
      (cue.kind === 'universe' && (cue.beat === 'galaxy' || cue.beat === 'chant')) ||
      (cue.kind === 'dragon' && (cue.beat === 'appear' || cue.beat === 'crack' || cue.beat === 'hatch')) ||
      (cue.kind === 'rose' && cue.beat !== 'gone') ||
      (cue.kind === 'mirror' && cue.beat !== 'bye' && !cue.beat.startsWith('hint')) ||
      (cue.kind === 'umbrella' && !cue.beat.startsWith('tease')) ||
      cue.kind === 'lantern' ||
      cue.kind === 'prank' ||
      (cue.kind === 'vanish' && cue.beat !== 'still-gone' && cue.beat !== 'ready') ||
      (cue.kind === 'magic' && !cue.key.endsWith(':hint') && cue.key !== 'fireflies:pop');
    if (ctx.mode === 'guide' && !GUIDE_ALLOWED.has(cue.kind) && !story) return null;
    // the host's lines in the guided show are never held back by a cooldown
    const cd = cue.kind === 'magic' && cue.key.startsWith('show:') ? 0 : (COOLDOWN[cue.kind] ?? 0);
    const last = this.lastAt.get(cue.kind);
    if (last !== undefined && ctx.time - last < cd) return null;
    const pool = this.poolFor(cue, ctx);
    if (!pool.length) return null;
    // avoid repeating herself: pick among the lines said longest ago (never said
    // counts as oldest; lines from her last visits come next, then this visit's),
    // at random within that group
    const age = (l: FairyLine) => {
      const t = this.saidAt.get(l.text);
      if (t !== undefined) return t;
      const r = this.memory.recentRank(l.text);
      return r < 0 ? -Infinity : -1e9 + r;
    };
    const sorted = [...pool].sort((a, b) => age(a) - age(b));
    const fresh = sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 2)));
    const line = fresh[Math.floor(this.rand() * fresh.length) % fresh.length];
    this.lastAt.set(cue.kind, ctx.time);
    this.saidAt.set(line.text, ctx.time);
    this.memory.said(line.text);
    return line;
  }
}
