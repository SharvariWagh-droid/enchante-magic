import { useEffect, useState } from 'react';
import type { ShowEngine } from '../show/ShowEngine';
import type { ShadowKind } from '../show/tricks/ShadowTrick';
import { useShow } from './useShow';

/**
 * Shadow Puppets: little picture cards of the four hand signs, on the stage, so
 * you can copy them. The card of the shape the camera sees right now lights up
 * and fills as you hold it; a made one gets a tick. Polls the engine ~7×/s and
 * only re-renders on a change, never at frame rate.
 */
const SIGNS: { kind: ShadowKind; name: string; how: string }[] = [
  { kind: 'bird', name: 'Bird', how: 'All fingertips touch your thumb, like a beak' },
  { kind: 'bunny', name: 'Bunny', how: 'Index + middle finger up, the rest folded' },
  { kind: 'wolf', name: 'Wolf', how: 'Flat hand sideways, thumb up for the ear' },
  { kind: 'butterfly', name: 'Butterfly', how: 'Both open hands, thumbs crossed' },
];

const SKIN = { fill: '#f3d2b3', stroke: '#5a3a2a' };

function HandSign({ kind }: { kind: ShadowKind }) {
  const common = { fill: SKIN.fill, stroke: SKIN.stroke, strokeWidth: 2.4, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  const line = { fill: 'none', stroke: SKIN.stroke, strokeWidth: 1.6, strokeLinecap: 'round' as const, opacity: 0.7 };
  switch (kind) {
    case 'bird':
      return (
        <svg viewBox="0 0 100 100" aria-hidden>
          <path {...common} d="M22,100 L30,62 L48,62 L42,100 Z" />
          <path {...common} d="M30,64 C24,42 38,26 58,30 C72,33 84,43 93,53 C82,58 68,64 52,64 Z" />
          <path {...line} d="M93,53 L60,52" />
          <path {...line} d="M58,32 C62,38 66,44 72,48" />
          <path {...line} d="M68,35 C72,40 76,45 82,49" />
          <circle cx="50" cy="44" r="3" fill={SKIN.stroke} opacity="0.55" />
        </svg>
      );
    case 'bunny':
      return (
        <svg viewBox="0 0 100 100" aria-hidden>
          <rect {...common} x="38" y="84" width="24" height="18" rx="4" />
          <rect {...common} x="33" y="10" width="12" height="52" rx="6" transform="rotate(-8 39 58)" />
          <rect {...common} x="52" y="8" width="12" height="54" rx="6" transform="rotate(8 58 58)" />
          <rect {...common} x="28" y="52" width="46" height="36" rx="13" />
          <path {...line} d="M36,64 C46,60 58,60 68,64" />
          <path {...line} d="M36,73 C46,69 58,69 68,73" />
          <path {...common} d="M28,70 C38,64 52,64 60,72 C54,78 40,80 30,78 Z" />
        </svg>
      );
    case 'wolf':
      return (
        <svg viewBox="0 0 100 100" aria-hidden>
          <rect {...common} x="-4" y="52" width="32" height="24" rx="5" />
          <rect {...common} x="27" y="16" width="12" height="40" rx="6" transform="rotate(-14 33 54)" />
          <path {...common} d="M24,48 L80,47 C91,47 96,53 96,59 C96,66 90,71 80,71 L24,76 Z" />
          <path {...line} d="M44,55 L90,55" />
          <path {...line} d="M44,63 L90,63" />
          <circle cx="70" cy="51" r="2.6" fill={SKIN.stroke} opacity="0.55" />
        </svg>
      );
    case 'butterfly': {
      const hand = (
        <g>
          <rect {...common} x="8" y="22" width="8" height="26" rx="4" transform="rotate(-32 22 58)" />
          <rect {...common} x="15" y="15" width="8" height="30" rx="4" transform="rotate(-16 22 58)" />
          <rect {...common} x="23" y="14" width="8" height="30" rx="4" transform="rotate(-2 26 58)" />
          <rect {...common} x="31" y="19" width="8" height="26" rx="4" transform="rotate(12 30 58)" />
          <ellipse {...common} cx="25" cy="60" rx="14" ry="16" />
          <rect {...common} x="33" y="66" width="26" height="8" rx="4" transform="rotate(22 33 70)" />
        </g>
      );

      return (
        <svg viewBox="0 0 100 100" aria-hidden>
          {hand}
          <g transform="translate(100 0) scale(-1 1)">{hand}</g>
        </svg>
      );
    }
  }
}

export function ShadowSigns({ engine }: { engine: ShowEngine }) {
  const on = useShow(engine, (s) => s.trick === 'shadows' && s.phase === 'running');
  const [st, setSt] = useState<{ current: ShadowKind | null; hold: number; made: ShadowKind[] } | null>(null);
  useEffect(() => {
    if (!on) return;
    let last = '';
    const id = window.setInterval(() => {
      const s = engine.shadowSigns();
      // round the hold so it only re-renders in visible steps
      const key = s ? `${s.current}|${Math.round(s.hold * 8)}|${s.made.join()}` : '';
      if (key === last) return;
      last = key;
      setSt(s ? { ...s, hold: Math.round(s.hold * 8) / 8 } : null);
    }, 140);
    return () => window.clearInterval(id);
  }, [engine, on]);
  if (!on) return null;
  return (
    <div className="shadow-signs" aria-label="Hand signs for Shadow Puppets">
      {SIGNS.map((sg) => {
        const live = st?.current === sg.kind;
        const made = st?.made.includes(sg.kind);
        return (
          <div key={sg.kind} className={`shadow-sign${live ? ' live' : ''}${made ? ' made' : ''}`}>
            <div className="shadow-sign-pic">
              <HandSign kind={sg.kind} />
              {live && <div className="shadow-sign-hold" style={{ transform: `scaleX(${st?.hold ?? 0})` }} />}
            </div>
            <div className="shadow-sign-name">
              {sg.name}
              {made && <span aria-label="made"> ✓</span>}
            </div>
            <div className="shadow-sign-how">{sg.how}</div>
          </div>
        );
      })}
    </div>
  );
}
