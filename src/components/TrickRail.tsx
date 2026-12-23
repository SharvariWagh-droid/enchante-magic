import { useEffect, useRef, type CSSProperties } from 'react';
import type { ShowEngine } from '../show/ShowEngine';
import { TRICK_GROUPS, trickInfo } from '../show/tricks';
import { TrickIcon } from './Icons';
import { useShow } from './useShow';

/**
 * The spellbook: a dock of spell medallions along the foot of the stage,
 * grouped in chapters with their own accent colour. Selecting only arms a
 * spell; nothing fires until you gesture. Keys select spells too.
 */
export function TrickRail({ engine }: { engine: ShowEngine }) {
  const trick = useShow(engine, (s) => s.trick);
  const caps = useShow(engine, (s) => s.caps);
  const nav = useRef<HTMLElement>(null);
  // keep the chosen spell in view (the dock scrolls on small screens; keys can pick any spell)
  useEffect(() => {
    nav.current?.querySelector('.dock-btn.active')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [trick]);
  return (
    <nav className="dock" aria-label="Spellbook: choose a magic experience" ref={nav}>
      {TRICK_GROUPS.map((grp) => (
        <section key={grp.id} className="dock-group" style={{ '--accent': grp.accent } as CSSProperties} aria-label={grp.name}>
          <h2 className="dock-group-name">{grp.name}</h2>
          <div className="dock-row">
            {grp.tricks.map((id) => {
              const t = trickInfo(id);
              const unavailable = (t.needs?.includes('segmentation') && caps && !caps.segmentation) || false;
              const active = trick === t.id;
              return (
                <button
                  key={t.id}
                  className={`dock-btn ${active ? 'active' : ''} ${unavailable ? 'unavailable' : ''}`}
                  onClick={() => engine.selectTrick(t.id)}
                  aria-pressed={active}
                  aria-label={`${t.name} (key ${t.key})`}
                  title={`${t.name} — ${t.tagline} (key ${t.key})`}
                >
                  <span className="dock-orb" aria-hidden>
                    <TrickIcon id={t.id} size={24} />
                  </span>
                  <span className="dock-name">{t.short}</span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </nav>
  );
}
