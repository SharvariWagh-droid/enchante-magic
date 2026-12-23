import { useEffect, useRef, type CSSProperties } from 'react';
import type { ShowEngine } from '../show/ShowEngine';
import { TRICK_GROUPS, trickInfo } from '../show/tricks';
import { TrickIcon, UiIcon } from './Icons';
import { useShow } from './useShow';

/**
 * The spellbook: a collapsible drawer on the left of the stage. Open, it
 * lists every spell by chapter with its name; closed, it is a slim strip of
 * spell medallions (on phones it slides away entirely). Selecting only arms
 * a spell; nothing fires until you gesture. Keys select spells too.
 */
export function TrickRail({ engine, open, onToggle, onPicked }: { engine: ShowEngine; open: boolean; onToggle: () => void; onPicked?: () => void }) {
  const trick = useShow(engine, (s) => s.trick);
  const caps = useShow(engine, (s) => s.caps);
  const nav = useRef<HTMLElement>(null);
  // keep the chosen spell in view (keys can pick any spell)
  useEffect(() => {
    nav.current?.querySelector('.book-btn.active')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [trick]);
  return (
    <nav className={`spellbook ${open ? 'open' : 'closed'}`} aria-label="Spellbook: choose a magic experience" ref={nav} id="spellbook">
      <div className="book-head">
        <span className="book-title" aria-hidden={!open}>
          Spellbook
        </span>
        <button className="book-toggle" onClick={onToggle} aria-expanded={open} aria-controls="spellbook" title={open ? 'Fold the spellbook (B)' : 'Open the spellbook (B)'}>
          <UiIcon name={open ? 'chevron-left' : 'book'} size={18} />
        </button>
      </div>
      <div className="book-pages">
        {TRICK_GROUPS.map((grp) => (
          <section key={grp.id} className="book-group" style={{ '--accent': grp.accent } as CSSProperties} aria-label={grp.name}>
            <h2 className="book-group-name">{grp.name}</h2>
            {grp.tricks.map((id) => {
              const t = trickInfo(id);
              const unavailable = (t.needs?.includes('segmentation') && caps && !caps.segmentation) || false;
              const active = trick === t.id;
              return (
                <button
                  key={t.id}
                  className={`book-btn ${active ? 'active' : ''} ${unavailable ? 'unavailable' : ''}`}
                  onClick={() => {
                    engine.selectTrick(t.id);
                    onPicked?.();
                  }}
                  aria-pressed={active}
                  aria-label={`${t.name} (key ${t.key})`}
                  title={`${t.name} — ${t.tagline} (key ${t.key})`}
                >
                  <span className="book-orb" aria-hidden>
                    <TrickIcon id={t.id} size={20} />
                  </span>
                  <span className="book-name">{t.short}</span>
                  <kbd aria-hidden>{t.key}</kbd>
                </button>
              );
            })}
          </section>
        ))}
      </div>
    </nav>
  );
}
