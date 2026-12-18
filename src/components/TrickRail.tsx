import { useEffect, useRef, type CSSProperties } from 'react';
import type { ShowEngine } from '../show/ShowEngine';
import { TRICK_GROUPS, trickInfo } from '../show/tricks';
import { TrickIcon } from './Icons';
import { useShow } from './useShow';

/**
 * The spell list: one entry per experience (each experience is one view),
 * grouped in sections with their own accent colour. Selecting only arms a
 * spell; nothing fires until you gesture. Keys select spells too.
 */
export function TrickRail({ engine }: { engine: ShowEngine }) {
  const trick = useShow(engine, (s) => s.trick);
  const caps = useShow(engine, (s) => s.caps);
  const nav = useRef<HTMLElement>(null);
  // keep the chosen spell in view (the list scrolls on small screens; keys can pick any spell)
  useEffect(() => {
    nav.current?.querySelector('.rail-btn.active')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [trick]);
  return (
    <nav className="rail" aria-label="Magic experiences" ref={nav}>
      {TRICK_GROUPS.map((grp) => (
        <section key={grp.id} className="rail-group" style={{ '--accent': grp.accent } as CSSProperties} aria-label={grp.name}>
          <h2 className="rail-group-name">{grp.name}</h2>
          {grp.tricks.map((id) => {
            const t = trickInfo(id);
            const unavailable = (t.needs?.includes('segmentation') && caps && !caps.segmentation) || false;
            const active = trick === t.id;
            return (
              <button
                key={t.id}
                className={`rail-btn ${active ? 'active' : ''} ${unavailable ? 'unavailable' : ''}`}
                onClick={() => engine.selectTrick(t.id)}
                aria-pressed={active}
                aria-label={`${t.name} (key ${t.key})`}
                title={`${t.name} — ${t.tagline} (key ${t.key})`}
              >
                <span className="rail-icon">
                  <TrickIcon id={t.id} />
                </span>
                <span className="rail-name">{t.short}</span>
                <kbd>{t.key}</kbd>
              </button>
            );
          })}
        </section>
      ))}
    </nav>
  );
}
