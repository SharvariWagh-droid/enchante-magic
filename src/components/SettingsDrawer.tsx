import { useEffect } from 'react';
import type { ShowEngine } from '../show/ShowEngine';
import type { GestureSettings } from '../gestures/gestureConfig';
import { useShow } from './useShow';
import { CREDITS, CREDIT_NOTE } from '../core/credits';

const CREDIT_GROUPS = [...new Set(CREDITS.map((c) => c.group))];

function Choice<K extends keyof GestureSettings>({
  engine,
  k,
  label,
  options,
  help,
}: {
  engine: ShowEngine;
  k: K;
  label: string;
  options: { value: GestureSettings[K]; label: string }[];
  help?: string;
}) {
  const value = useShow(engine, (s) => s.settings[k]);
  return (
    <fieldset className="setting">
      <legend>{label}</legend>
      <div className="seg">
        {options.map((o) => (
          <button key={String(o.value)} className={value === o.value ? 'active' : ''} onClick={() => engine.setSettings({ [k]: o.value } as Partial<GestureSettings>)}>
            {o.label}
          </button>
        ))}
      </div>
      {help && <p className="setting-help">{help}</p>}
    </fieldset>
  );
}

export function SettingsDrawer({ engine, onClose }: { engine: ShowEngine; onClose: () => void }) {
  const debug = useShow(engine, (s) => s.debug);
  const perfHud = useShow(engine, (s) => s.perfHud);
  const reducedMotion = useShow(engine, (s) => s.reducedMotion);
  const cinematic = useShow(engine, (s) => s.cinematic);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal drawer" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="settings-title">Gesture settings</h2>
        <Choice engine={engine} k="wandHand" label="Wand hand" options={[{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }]} />
        <Choice engine={engine} k="flowerHand" label="Flower hand" options={[{ value: 'right', label: 'Right' }, { value: 'left', label: 'Left' }]} help="In the Flower Ritual the wand hand holds the wand; this hand holds the flower." />
        <Choice
          engine={engine}
          k="snapMode"
          label="Vanishing Spell trigger"
          options={[
            { value: 'audio+hand', label: 'Snap (sound + hand)' },
            { value: 'hand', label: 'Snap (hand only)' },
            { value: 'flick', label: 'Fist → flick open' },
          ]}
          help="A snap lasts ~10 ms and blurs on camera, so the most reliable method listens for the snap sound while your hand is in the snap position. Without a microphone, choose “hand only” or the fist-flick alternative."
        />
        <Choice
          engine={engine}
          k="reappearMode"
          label="Reappear with"
          options={[
            { value: 'same-gesture', label: 'The same gesture' },
            { value: 'both-palms', label: 'Both palms open (1 s)' },
          ]}
        />
        <Choice
          engine={engine}
          k="swapHands"
          label="Swap left / right"
          options={[{ value: false, label: 'Normal' }, { value: true, label: 'Swapped' }]}
          help="Turn on only if the panel shows your left hand as “Right” — some cameras already mirror the image."
        />
        <fieldset className="setting">
          <legend>Gesture debug view</legend>
          <div className="seg">
            <button className={!debug ? 'active' : ''} onClick={() => engine.setDebug(false)}>
              Off
            </button>
            <button className={debug ? 'active' : ''} onClick={() => engine.setDebug(true)}>
              Show skeleton &amp; metrics
            </button>
          </div>
        </fieldset>
        <fieldset className="setting">
          <legend>Motion</legend>
          <div className="seg">
            <button className={!reducedMotion ? 'active' : ''} onClick={() => engine.setReducedMotion(false)}>
              Full cinematic
            </button>
            <button className={reducedMotion ? 'active' : ''} onClick={() => engine.setReducedMotion(true)}>
              Reduced motion (no flashes or shakes)
            </button>
          </div>
        </fieldset>
        <fieldset className="setting">
          <legend>Cinematic lighting</legend>
          <div className="seg">
            <button className={cinematic ? 'active' : ''} onClick={() => engine.setCinematic(true)}>
              On: glow, magic light and film grade
            </button>
            <button className={!cinematic ? 'active' : ''} onClick={() => engine.setCinematic(false)}>
              Off (faster, natural camera)
            </button>
          </div>
          <p className="setting-help">Used on Medium and High effects quality. Low always turns it off.</p>
        </fieldset>
        <fieldset className="setting">
          <legend>Performance meter</legend>
          <div className="seg">
            <button className={!perfHud ? 'active' : ''} onClick={() => engine.setPerfHud(false)}>
              Off
            </button>
            <button className={perfHud ? 'active' : ''} onClick={() => engine.setPerfHud(true)}>
              Show FPS, model times &amp; memory (P)
            </button>
          </div>
        </fieldset>
        <fieldset className="setting">
          <legend>Credits &amp; licences</legend>
          <details className="credits">
            <summary>Photos, fonts, voices and software used in ENCHANTÉ ({CREDITS.length})</summary>
            {CREDIT_GROUPS.map((group) => (
              <div key={group} className="credits-group">
                <h4>{group}</h4>
                <ul>
                  {CREDITS.filter((c) => c.group === group).map((c) => (
                    <li key={c.group + c.what + c.title}>
                      <span className="credits-title">{c.url ? <a href={c.url} target="_blank" rel="noreferrer">{c.title}</a> : c.title}</span>
                      {' · '}
                      {c.author}
                      {' · '}
                      <a href={c.licenceUrl} target="_blank" rel="noreferrer">
                        {c.licence}
                      </a>
                      {c.changes !== 'none' && <span className="credits-changes"> · {c.changes}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <p className="credits-note">{CREDIT_NOTE}</p>
          </details>
        </fieldset>
        <div className="overlay-actions">
          <button className="enter-btn small" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
