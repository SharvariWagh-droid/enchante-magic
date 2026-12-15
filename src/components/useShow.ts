import { useSyncExternalStore } from 'react';
import type { ShowEngine, ShowState } from '../show/ShowEngine';

/** Subscribe to one slice of the engine's throttled UI state. */
export function useShow<T>(engine: ShowEngine, select: (s: ShowState) => T): T {
  return useSyncExternalStore(engine.store.subscribe, () => select(engine.store.get()));
}
