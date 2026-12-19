import type { ShowEngine } from '../show/ShowEngine';
import { useShow } from './useShow';

/**
 * The guided show on the stage: which act is on (with Next / End), and the
 * curtain call at the end. Re-renders only when the act changes.
 */
export function ShowHost({ engine }: { engine: ShowEngine }) {
  const act = useShow(engine, (s) => s.showAct);
  const bow = useShow(engine, (s) => s.showBow);
  if (bow)
    return (
      <div className="show-bow" role="status">
        <div className="show-bow-title">Bravo!</div>
        <div className="show-bow-sub">Take a bow, magician ✦</div>
        <button className="show-btn" onClick={() => engine.stopShow()}>
          Close the curtain
        </button>
      </div>
    );
  if (!act) return null;
  return (
    <div className="show-act" role="status" aria-live="polite">
      <span className="show-act-count">
        {act.index + 1} / {act.total}
      </span>
      <span className="show-act-title">{act.title}</span>
      <button className="show-btn" onClick={() => engine.skipAct()} title="Skip to the next act">
        {act.index + 1 < act.total ? 'Next act ›' : 'Take a bow ›'}
      </button>
      <button className="show-btn show-btn-quiet" onClick={() => engine.stopShow()} title="Leave the guided show">
        End
      </button>
    </div>
  );
}
