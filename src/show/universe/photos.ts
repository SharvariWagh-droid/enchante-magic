/**
 * The twenty places of the Pocket-Sized Universe: real photographs from
 * NASA's missions and telescopes (Webb, Hubble, Spitzer, Chandra, Cassini,
 * Juno, the Space Station, Artemis II), from the NASA Image and Video
 * Library. Each file is a resized WebP in `public/universe/`, fetched only
 * when it is about to be shown. Credits: docs/UNIVERSE_CREDITS.md.
 */
export interface CosmicPhoto {
  file: string;
  name: string;
  /** what Pip says when you arrive */
  line: string;
  /** the credit line shown on the picture */
  credit: string;
  /** 'cover' fills the stage (cropping), 'contain' keeps a planet whole on black space */
  fit: 'cover' | 'contain';
  /** the interesting point (0..1) to keep in view when cropping */
  focus?: { x: number; y: number };
  /** shooting stars behind you (only over deep, dark sky) */
  meteors?: boolean;
}

const base = `${import.meta.env.BASE_URL}universe/`;

export const PHOTOS: CosmicPhoto[] = [
  {
    file: '01-cosmic-cliffs.webp',
    name: 'The Cosmic Cliffs, Carina Nebula',
    line: 'LOOK! LOOK! Mountains made of starlight! The Webb telescope took this one.',
    credit: 'NASA, ESA, CSA, STScI · James Webb Space Telescope',
    fit: 'cover',
    focus: { x: 0.5, y: 0.6 },
  },
  {
    file: '02-pillars-of-creation.webp',
    name: 'The Pillars of Creation',
    line: 'The Pillars of Creation! Baby stars are being born in there. Shhh!',
    credit: 'NASA, ESA, Hubble Heritage Team (STScI/AURA)',
    fit: 'cover',
    focus: { x: 0.45, y: 0.5 },
  },
  {
    file: '03-saturn.webp',
    name: 'Saturn and its Rings',
    line: 'Careful! Don’t accidentally swallow a planet!',
    credit: 'NASA/JPL/Space Science Institute · Cassini',
    fit: 'contain',
    meteors: true,
  },
  {
    file: '04-crab-nebula.webp',
    name: 'The Crab Nebula',
    line: 'This is what’s left after a star went KABOOM. Still sparkly though!',
    credit: 'NASA, ESA, J. Hester, A. Loll (Arizona State Univ.) · Hubble',
    fit: 'cover',
  },
  {
    file: '05-aurora-from-orbit.webp',
    name: 'Aurora over the Indian Ocean',
    line: 'Ooooh, the sky is DANCING! Astronauts took this from the Space Station.',
    credit: 'NASA · International Space Station, Expedition 66',
    fit: 'cover',
    focus: { x: 0.5, y: 0.4 },
  },
  {
    file: '06-whirlpool-galaxy.webp',
    name: 'The Whirlpool Galaxy',
    line: 'That’s a galaxy. A WHOLE galaxy. In your living room!',
    credit: 'NASA, ESA, S. Beckwith (STScI), Hubble Heritage Team (STScI/AURA)',
    fit: 'cover',
    focus: { x: 0.5, y: 0.42 },
  },
  {
    file: '07-tarantula-nebula.webp',
    name: 'The Tarantula Nebula',
    line: 'The Tarantula Nebula! Don’t worry, it doesn’t bite. I checked.',
    credit: 'X-ray: NASA/CXC/PSU/L. Townsley et al.; Optical: NASA/STScI; Infrared: NASA/JPL/PSU/L. Townsley et al.',
    fit: 'cover',
  },
  {
    file: '08-blue-marble.webp',
    name: 'Home: the Blue Marble',
    line: 'Hey, that one’s home! Wave hello! Hi, everyone!',
    credit: 'NASA/NOAA/GSFC/Suomi NPP/VIIRS/Norman Kuring',
    fit: 'contain',
    meteors: true,
  },
  {
    file: '09-horsehead-nebula.webp',
    name: 'The Horsehead Nebula',
    line: 'A horse made of space dust! Can I ride it? No? Hmph.',
    credit: 'NASA, ESA, Hubble Heritage Team (STScI/AURA)',
    fit: 'cover',
    focus: { x: 0.5, y: 0.45 },
  },
  {
    file: '10-pleiades.webp',
    name: 'The Pleiades, the Seven Sisters',
    line: 'The Seven Sisters! They’re wrapped in pink dust. Very fashionable.',
    credit: 'NASA/JPL-Caltech · Spitzer Space Telescope',
    fit: 'cover',
  },
  {
    file: '11-jupiter-great-red-spot.webp',
    name: 'Jupiter’s Great Red Spot',
    line: 'That red spot is a storm bigger than the whole Earth. Hold onto your hat!',
    credit: 'NASA/JPL-Caltech/SwRI/MSSS · Juno · processed by Kevin M. Gill (CC BY)',
    fit: 'cover',
    focus: { x: 0.42, y: 0.5 },
  },
  {
    file: '12-helix-nebula.webp',
    name: 'The Helix Nebula',
    line: 'It’s looking at us! The Eye of the universe. Blink back!',
    credit: 'NASA/JPL-Caltech · Spitzer and GALEX',
    fit: 'contain',
    meteors: true,
  },
  {
    file: '13-twin-jet-nebula.webp',
    name: 'The Twin Jet Nebula',
    line: 'A butterfly the size of a solar system! My wings are jealous.',
    credit: 'ESA/Hubble & NASA · Acknowledgement: Judy Schmidt',
    fit: 'cover',
    focus: { x: 0.5, y: 0.5 },
  },
  {
    file: '14-sombrero-galaxy.webp',
    name: 'The Sombrero Galaxy',
    line: 'A galaxy wearing a hat! Fancy. Very fancy.',
    credit: 'NASA/ESA, Hubble Heritage Team (STScI/AURA)',
    fit: 'cover',
    meteors: true,
  },
  {
    file: '15-earthset-artemis.webp',
    name: 'Earthset over the Moon',
    line: 'The Earth setting behind the Moon! Artemis II astronauts saw THIS. Wow.',
    credit: 'NASA · Artemis II, Orion spacecraft',
    fit: 'cover',
    focus: { x: 0.55, y: 0.45 },
  },
  {
    file: '16-lagoon-nebula.webp',
    name: 'The Lagoon Nebula',
    line: 'Stormy seas in space! Grab an umbrella. A sparkly one.',
    credit: 'NASA, ESA, J. Trauger (JPL) · Hubble',
    fit: 'cover',
    focus: { x: 0.5, y: 0.4 },
  },
  {
    file: '17-mystic-mountain.webp',
    name: 'Mystic Mountain, Carina Nebula',
    line: 'Mystic Mountain! There are baby stars hiding at the top. Peekaboo!',
    credit: 'NASA, ESA, M. Livio, Hubble 20th Anniversary Team (STScI)',
    fit: 'cover',
    focus: { x: 0.5, y: 0.45 },
  },
  {
    file: '18-sunflower-galaxy.webp',
    name: 'The Sunflower Galaxy',
    line: 'A sunflower made of a hundred billion stars! Best flower ever.',
    credit: 'ESA/Hubble & NASA',
    fit: 'cover',
  },
  {
    file: '19-orion-nebula.webp',
    name: 'The Heart of the Orion Nebula',
    line: 'The heart of Orion! It’s a star nursery. So many babies!',
    credit: 'NASA/JPL-Caltech/STScI · Spitzer and Hubble',
    fit: 'cover',
  },
  {
    file: '20-ultra-deep-field.webp',
    name: 'The Hubble Ultra Deep Field',
    line: 'Every dot is a whole GALAXY. I made you a tiny universe. You’re welcome!',
    credit: 'NASA, ESA, H. Teplitz and M. Rafelski (IPAC/Caltech), A. Koekemoer (STScI), R. Windhorst (ASU), Z. Levay (STScI)',
    fit: 'cover',
    meteors: true,
  },
];

export const photoUrl = (p: CosmicPhoto) => base + p.file;
export const HAND_GALAXY_URL = `${base}hand-galaxy.webp`;
