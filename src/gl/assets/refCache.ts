/**
 * A reference-counted cache of loaded resources (no three.js here, so it is
 * unit-tested in node). Two spells that need the same model share one copy; the
 * copy is disposed when the last user releases it, so nothing loaded for a
 * spell outlives it.
 */
export interface RefEntry<T> {
  promise: Promise<T>;
  value: T | null;
  refs: number;
  dispose: (value: T) => void;
}

export class RefCache<T> {
  private entries = new Map<string, RefEntry<T>>();

  /** loads `key` once (with `load`) and counts one more user of it */
  acquire(key: string, load: () => Promise<T>, dispose: (value: T) => void): Promise<T> {
    const hit = this.entries.get(key);
    if (hit) {
      hit.refs++;
      return hit.promise;
    }
    const entry: RefEntry<T> = { promise: Promise.resolve(null as T), value: null, refs: 1, dispose };
    entry.promise = load().then(
      (value) => {
        entry.value = value;
        // every user let go while it was loading: free it at once
        if (entry.refs <= 0) this.free(key, entry);
        return value;
      },
      (err: unknown) => {
        // a failed load is forgotten, so a later acquire can try again
        if (this.entries.get(key) === entry) this.entries.delete(key);
        throw err;
      },
    );
    this.entries.set(key, entry);
    return entry.promise;
  }

  /** one user is done with `key`; the last one frees it */
  release(key: string) {
    const entry = this.entries.get(key);
    if (!entry) return;
    entry.refs--;
    if (entry.refs > 0) return;
    if (entry.value !== null) this.free(key, entry);
    // still loading: acquire's `then` frees it when it arrives
  }

  private free(key: string, entry: RefEntry<T>) {
    if (this.entries.get(key) === entry) this.entries.delete(key);
    if (entry.value !== null) entry.dispose(entry.value);
    entry.value = null;
  }

  refs(key: string) {
    return this.entries.get(key)?.refs ?? 0;
  }
  get size() {
    return this.entries.size;
  }
  /** frees everything (leaving the show) */
  clear() {
    for (const [key, entry] of [...this.entries]) {
      entry.refs = 0;
      if (entry.value !== null) this.free(key, entry);
      else this.entries.delete(key);
    }
  }
}
