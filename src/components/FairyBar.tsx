import type { ShowEngine } from '../show/ShowEngine';
import { useShow } from './useShow';
import { RITUAL_ILLUSTRATIONS, trickInfo } from '../show/tricks';
import { FairyCompanion } from '../show/fairy/FairyCompanion';
import { GestureIllustration } from './GestureIllustration';

/**
 * Accessible controls for Pip, the fairy companion: her mode (also toggled by
 * clicking her on the stage, or the G key), an "ask for help" button (A key),
 * Pip's Revenge (X key: one of her pranks), her spoken voice (V key; captions
 * always show), and a screen-reader mirror
 * of what she says.
 */
export function FairyBar({ engine }: { engine: ShowEngine }) {
  const running = useShow(engine, (s) => s.phase === 'running');
  const mode = useShow(engine, (s) => s.fairyMode);
  const line = useShow(engine, (s) => s.fairyLine);
  const voice = useShow(engine, (s) => s.pipVoice);
  if (!running) return null;
  const guide = mode === 'guide';
  return (
    <div className="fairy-bar">
      <button
        className={`fairy-mode ${guide ? 'guide' : 'mischief'}`}
        onClick={() => engine.toggleFairyMode()}
        aria-pressed={guide}
        title="Switch Pip's mode (G). You can also click Pip herself."
      >
        <span className="fairy-dot" aria-hidden />
        Pip · {guide ? 'Guide Mode' : 'Mischievous'}
      </button>
      <button className="fairy-ask" onClick={() => engine.askFairy()} title="Ask Pip what to do next (A)">
        <span className="fairy-spark" aria-hidden>
          ✦
        </span>
        Ask Pip
      </button>
      <button
        className="fairy-revenge"
        onClick={() => engine.perform({ type: 'pip-prank' })}
        title="Pip's Revenge (X): she plays one of her pranks on you. Click Pip to stop it."
      >
        Pip's Revenge
      </button>
      <button
        className={`fairy-voice ${voice ? 'on' : ''}`}
        onClick={() => engine.setPipVoice(!voice)}
        aria-pressed={voice}
        title={voice ? "Pip's voice is on (V). Captions always show." : "Pip's voice is off (V). Captions always show."}
      >
        {voice ? 'Voice on' : 'Voice off'}
      </button>
      <p className="sr-only" aria-live="polite">
        {line ? `Pip says: ${line}` : ''}
      </p>
    </div>
  );
}

/**
 * Guide Mode demonstration: a small card on the stage (bottom-left) where Pip
 * shows the current gesture as an animation, with the instruction under it.
 * She flies beside it while it is up.
 */
export function PipDemo({ engine }: { engine: ShowEngine }) {
  const on = useShow(engine, (s) => s.fairyDemo && s.phase === 'running');
  const trick = useShow(engine, (s) => s.trick);
  const step = useShow(engine, (s) => s.trickStatus.step);
  const text = useShow(engine, (s) => s.trickStatus.text);
  if (!on) return null;
  const info = trickInfo(trick);
  const kind = trick === 'ritual' ? RITUAL_ILLUSTRATIONS[Math.min(step, 4)] : info.illustration;
  const c = FairyCompanion.DEMO_CARD;
  return (
    <div className="pip-demo" style={{ left: c.left, bottom: c.bottom, width: c.w }} role="note" aria-label="Pip demonstrates the gesture">
      <p className="pip-demo-title">Pip shows you</p>
      <GestureIllustration kind={kind} />
      {text && <p className="pip-demo-text">{text}</p>}
    </div>
  );
}
