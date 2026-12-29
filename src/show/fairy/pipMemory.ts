/**
 * What Pip remembers between visits, in this browser only (localStorage):
 *  - how many times the show was opened, and when last (so she says "welcome back"
 *    to a returning magician, and introduces herself only to a new one);
 *  - which of her own lines she said lately (as short hashes), so a new visit does not
 *    open with the same jokes as the last one;
 *  - which guardians have been met (she notices when all five have).
 * Nothing about the person or the camera is kept: only Pip's own lines and the show's
 * element names.
 */
const KEY = 'enchante.pip.memory';
/** how many of her recent lines she remembers */
const RECENT_MAX = 160;

export interface PipMemoryData {
  visits: number;
  /** ms since 1970 of the previous visit (0 = none) */
  lastVisit: number;
  /** hashes of the lines she said lately, oldest first */
  recent: string[];
  /** element names of the guardians met */
  guardians: string[];
  /** she already celebrated meeting all five guardians */
  allMet: boolean;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStore(): Store | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    // (storage can be blocked: she simply forgets between visits)
    return null;
  }
}

/** a short, stable hash of a line (djb2, base 36) */
export function lineHash(text: string) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export class PipMemory {
  data: PipMemoryData = { visits: 0, lastVisit: 0, recent: [], guardians: [], allMet: false };
  /** this visit is not the first */
  returning = false;
  /** days since the previous visit (0 on a first visit) */
  awayDays = 0;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private store: Store | null = defaultStore()) {
    try {
      const raw = store?.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw) as Partial<PipMemoryData>;
        this.data = {
          visits: Number.isFinite(d.visits) ? Math.max(0, d.visits as number) : 0,
          lastVisit: Number.isFinite(d.lastVisit) ? (d.lastVisit as number) : 0,
          recent: Array.isArray(d.recent) ? d.recent.filter((x) => typeof x === 'string').slice(-RECENT_MAX) : [],
          guardians: Array.isArray(d.guardians) ? d.guardians.filter((x) => typeof x === 'string') : [],
          allMet: d.allMet === true,
        };
      }
    } catch {
      /* unreadable: start fresh */
    }
  }

  /** a new visit begins (once per show) */
  startVisit(now = Date.now()) {
    this.returning = this.data.visits > 0;
    this.awayDays = this.data.lastVisit ? Math.max(0, (now - this.data.lastVisit) / 86400000) : 0;
    this.data.visits++;
    this.data.lastVisit = now;
    this.save();
  }

  /** where a line sits among her recent ones: higher = said more recently, -1 = not lately */
  recentRank(text: string) {
    return this.data.recent.lastIndexOf(lineHash(text));
  }

  said(text: string) {
    const h = lineHash(text);
    const r = this.data.recent;
    const i = r.lastIndexOf(h);
    if (i >= 0) r.splice(i, 1);
    r.push(h);
    if (r.length > RECENT_MAX) r.splice(0, r.length - RECENT_MAX);
    this.saveSoon();
  }

  /** records a guardian met; true when this completes all `total` of them for the first time */
  meet(element: string, total: number) {
    if (!this.data.guardians.includes(element)) {
      this.data.guardians.push(element);
      this.saveSoon();
    }
    if (this.data.allMet || this.data.guardians.length < total) return false;
    this.data.allMet = true;
    this.save();
    return true;
  }

  private saveSoon() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.save();
    }, 1500);
  }

  save() {
    try {
      this.store?.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* full or blocked: never mind */
    }
  }
}
