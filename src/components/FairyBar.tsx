import type { ShowEngine } from '../show/ShowEngine';
import { useShow } from './useShow';

/**
 * Accessible controls for Pip, the fairy companion: her mode (also toggled by
 * clicking her on the stage, or the G key), an "ask for help" button (A key),
 * and a screen-reader mirror of what she says.
 */
export function FairyBar({ engine }: { engine: ShowEngine }) {
  const running = useShow(engine, (s) => s.phase === 'running');
  const mode = useShow(engine, (s) => s.fairyMode);
  const line = useShow(engine, (s) => s.fairyLine);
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
        Pip · {guide ? 'Quiet Guide' : 'Mischievous'}
      </button>
      <button className="fairy-ask" onClick={() => engine.askFairy()} title="Ask Pip what to do next (A)">
        Ask Pip
      </button>
      <p className="sr-only" aria-live="polite">
        {line ? `Pip says: ${line}` : ''}
      </p>
    </div>
  );
}
