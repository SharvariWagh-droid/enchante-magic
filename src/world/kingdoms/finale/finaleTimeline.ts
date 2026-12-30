/**
 * THE ETERNAL AWAKENING (the Grand Finale): when each guardian arrives, in seconds
 * from the moment both hands are raised. Shared by the 3D realm (FinaleKingdom:
 * AURELIA, NIVARA, KAELUM) and the show's director (EternalAwakening: the realm's
 * frame, PYRATHOS and NERATHYS on the WebGL layer, voices, the logo).
 * No three.js here, so the show can import it without loading the 3D code.
 */
export const FINALE = {
  /** the room gives way to the realm */
  realmIn: 2.2,
  /** KAELUM: the sky darkens, thunder, a strike on the crag, and it is there */
  kaelum: 1.6,
  /** NIVARA: a frozen portal opens on the right; it walks out of it */
  nivara: 4.6,
  /** AURELIA: golden roots run over the ground; she walks out of the trees */
  aurelia: 7.6,
  /** NERATHYS: water turns in a great ring; the dragon rises from its centre */
  nerathys: 10.6,
  /** PYRATHOS: a ring of flame opens above you; the phoenix is born out of it */
  pyrathos: 13.2,
  /** all five at once: golden fire, a water spiral, flowers, a frost wave, a lightning burst */
  unite: 17.4,
  /** the guardians bow; the two in the sky fly off to the sides */
  farewell: 24.6,
  /** the ENCHANTÉ title, in the sky the flyers have left, over the bowing guardians */
  logo: 25.4,
  /** the realm is gone, the room is back (the guardians leave 3.4 s before; the title is
   *  gone 2.2 s before, as you slide back to where you really stand) */
  end: 31,
} as const;

/**
 * You slide to the middle only once the realm has (almost) covered the room's own picture:
 * before that, your cut-out stays exactly over you, so there is never a second you.
 */
export const CENTRE_FROM = FINALE.realmIn - 0.3;

/**
 * The ending, in seconds before FINALE.end. In this order: the title has gone (it must
 * never sit over your face), then you slide back from the middle to where you really
 * stand, and only then the room's own picture returns (so there is never a second you).
 */
export const ENDING = {
  /** the title has faded out (it takes 0.6 s) */
  titleGone: 2.2,
  /** you start to slide back to your real place and size */
  slideBack: 2.2,
  /** the realm starts to fade, the camera picture comes back */
  realmOut: 1.6,
} as const;

/** each guardian's own moment: its arrival, and when it shows its power (s after arriving) */
export const POWER_AFTER = { kaelum: 2.4, nivara: 2.9, aurelia: 3.6, nerathys: 2.4, pyrathos: 2.6 } as const;
