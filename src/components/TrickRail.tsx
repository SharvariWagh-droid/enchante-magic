import type { ShowEngine } from '../show/ShowEngine';
import { TRICKS } from '../show/tricks';
import { TrickIcon } from './Icons';
import { useShow } from './useShow';

/** Trick selector. Selecting only arms a trick — nothing fires until you gesture. */
export function TrickRail({ engine }: { engine: ShowEngine }) {
  const trick = useShow(engine, (s) => s.trick);
  const caps = useShow(engine, (s) => s.caps);
  return (
    <nav className="rail" aria-label="Magic tricks">
      {TRICKS.map((t) => {
        const unavailable = (t.needs?.includes('segmentation') && caps && !caps.segmentation) || false;
        return (
          <button
            key={t.id}
            className={`rail-btn ${trick === t.id ? 'active' : ''} ${unavailable ? 'unavailable' : ''}`}
            onClick={() => engine.selectTrick(t.id)}
            aria-pressed={trick === t.id}
            title={`${t.name} — ${t.tagline} (key ${t.key})`}
          >
            <TrickIcon id={t.id} />
            <span className="rail-name">{t.name}</span>
            <kbd>{t.key}</kbd>
          </button>
        );
      })}
    </nav>
  );
}
