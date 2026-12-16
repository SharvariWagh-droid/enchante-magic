import type { ShowEngine, InitStep } from '../show/ShowEngine';
import { useShow } from './useShow';

const STEPS: { id: InitStep; label: string }[] = [
  { id: 'camera', label: 'Opening the magic mirror (camera)' },
  { id: 'runtime', label: 'Awakening the spell engine' },
  { id: 'hands', label: 'Teaching it your hands' },
  { id: 'pose', label: 'Finding your head and body' },
  { id: 'segmenter', label: 'Learning your silhouette' },
];

export function InitOverlay({ engine }: { engine: ShowEngine }) {
  const phase = useShow(engine, (s) => s.phase);
  const step = useShow(engine, (s) => s.initStep);
  if (phase !== 'starting') return null;
  const idx = STEPS.findIndex((s) => s.id === step);
  return (
    <div className="overlay overlay-init" role="status" aria-live="polite">
      <div className="init-circle" aria-hidden>
        <span />
        <span />
        <span />
      </div>
      <h2>Preparing your magic…</h2>
      <ul className="init-steps">
        {STEPS.map((s, i) => (
          <li key={s.id} className={i < idx || step === 'ready' ? 'done' : i === idx ? 'current' : ''}>
            {s.label}
          </li>
        ))}
      </ul>
      {step === 'camera' && <p className="hint">Your browser will ask for the camera — please choose “Allow”.</p>}
    </div>
  );
}

export function ErrorOverlay({ engine, onRetry, onBack }: { engine: ShowEngine; onRetry: () => void; onBack: () => void }) {
  const phase = useShow(engine, (s) => s.phase);
  const error = useShow(engine, (s) => s.error);
  if (phase !== 'error') return null;
  return (
    <div className="overlay overlay-error" role="alert">
      <h2>The spell was interrupted</h2>
      <p>{error}</p>
      <div className="overlay-actions">
        <button className="enter-btn small" onClick={onRetry}>
          Try again
        </button>
        <button className="soft-btn" onClick={onBack}>
          Back to the entrance
        </button>
      </div>
    </div>
  );
}

export function StageNotices({ engine }: { engine: ShowEngine }) {
  const camera = useShow(engine, (s) => s.camera);
  const cameraMessage = useShow(engine, (s) => s.cameraMessage);
  const paused = useShow(engine, (s) => s.paused);
  const running = useShow(engine, (s) => s.phase === 'running');
  const status = useShow(engine, (s) => s.trickStatus);
  // the Ghost spell is driven by the face; hands only matter for its last step
  const faceSpell = useShow(engine, (s) => s.trick === 'ghost');
  const handsCount = useShow(engine, (s) => s.handsCount);
  const capturing = useShow(engine, (s) => s.capturing);
  if (!running) return null;
  return (
    <>
      {camera !== 'live' && (
        <div className="overlay overlay-soft">
          <h2>{camera === 'disabled' ? 'Camera is off' : 'Camera problem'}</h2>
          <p>{cameraMessage ?? 'Turn the camera back on from the top bar to continue the show.'}</p>
          <button className="enter-btn small" onClick={() => void engine.setCameraEnabled(true)}>
            Turn camera on
          </button>
        </div>
      )}
      {paused && camera === 'live' && (
        <div className="overlay overlay-soft">
          <h2>Magic paused</h2>
          <p>Gestures are ignored while paused.</p>
          <button className="enter-btn small" onClick={() => engine.setPaused(false)}>
            Resume
          </button>
        </div>
      )}
      {capturing !== null && (
        <div className="capture-count" aria-live="assertive">
          Step out of view… <strong>{capturing}</strong>
        </div>
      )}
      {camera === 'live' && !paused && (
        <div className={`stage-ribbon ${status.done ? 'done' : ''}`} aria-hidden>
          <span>{handsCount === 0 && !faceSpell && !status.done && !status.handsFree ? 'Raise your hands into view ✋' : status.text}</span>
          {status.progress !== null && (
            <div className="ribbon-progress">
              <div style={{ width: `${Math.round(status.progress * 100)}%` }} />
            </div>
          )}
        </div>
      )}
    </>
  );
}
