import type { ShowEngine, Intensity } from '../show/ShowEngine';
import { UiIcon } from './Icons';
import { useShow } from './useShow';

interface Props {
  engine: ShowEngine;
  onHelp: () => void;
  onSettings: () => void;
  onExit: () => void;
  onFullscreen: () => void;
  panelOpen: boolean;
  onTogglePanel: () => void;
  bookOpen: boolean;
  onToggleBook: () => void;
}

export function TopBar({ engine, onHelp, onSettings, onExit, onFullscreen, panelOpen, onTogglePanel, bookOpen, onToggleBook }: Props) {
  const paused = useShow(engine, (s) => s.paused);
  const soundOn = useShow(engine, (s) => s.soundOn);
  const camera = useShow(engine, (s) => s.camera);
  const intensity = useShow(engine, (s) => s.intensity);
  const quality = useShow(engine, (s) => s.quality);
  const running = useShow(engine, (s) => s.phase === 'running');
  const inShow = useShow(engine, (s) => !!s.showAct || s.showBow);
  const hands = useShow(engine, (s) => s.handsCount);

  return (
    <header className="topbar">
      <div className="brand">
        <button className={`ctl ctl-rail ${bookOpen ? 'ctl-on' : ''}`} onClick={onToggleBook} title="Open or fold the spellbook (B)" aria-pressed={bookOpen} aria-controls="spellbook" aria-label="Spellbook">
          <UiIcon name="book" />
        </button>
        <span className="brand-mark" aria-hidden>
          <UiIcon name="star" size={14} />
        </span>
        <span className="brand-name">ENCHANTÉ</span>
        <span className="brand-sub">The Art of Living Magic</span>
      </div>
      <div className="senses" role="status" aria-live="polite" aria-label="What the magic can see">
        <span className={`sense ${camera === 'live' ? 'on' : camera === 'error' ? 'bad' : ''}`}>
          <UiIcon name={camera === 'live' ? 'camera' : 'camera-off'} size={14} />
          {camera === 'live' ? 'I can see you' : camera === 'disabled' ? 'Camera off' : camera === 'error' ? 'Camera problem' : 'Waking the camera…'}
        </span>
        {camera === 'live' && (
          <span className={`sense ${hands ? 'on' : 'wait'}`}>
            <UiIcon name="hand" size={14} />
            {hands === 2 ? 'Both hands seen' : hands === 1 ? 'One hand seen' : 'Show me your hands'}
          </span>
        )}
      </div>
      <nav className="controls" aria-label="Show controls">
        <button
          className={`ctl ctl-show ${inShow ? 'ctl-on' : ''}`}
          onClick={() => (inShow ? engine.stopShow() : engine.startShow())}
          disabled={!running}
          title="Pip hosts a guided show: five acts and a grand finale (N)"
          aria-label={inShow ? 'End the show' : 'Start the Show'}
        >
          <UiIcon name="star" size={13} />
          <span className="ctl-show-label">{inShow ? 'End show' : 'Start the Show'}</span>
          <span className="ctl-show-short" aria-hidden>
            {inShow ? 'End' : 'Show'}
          </span>
        </button>
        <button className={`ctl ${paused ? 'ctl-on' : ''}`} onClick={() => engine.setPaused(!paused)} disabled={!running} title="Start / pause magic (Space)">
          <UiIcon name={paused ? 'play' : 'pause'} />
          <span>{paused ? 'Resume' : 'Pause'}</span>
        </button>
        <button className="ctl" onClick={() => engine.resetScene()} disabled={!running} title="Reset scene (R)">
          <UiIcon name="reset" />
          <span>Reset</span>
        </button>
        <button className="ctl" onClick={() => engine.setSound(!soundOn)} title="Sound on/off (M)" aria-pressed={soundOn}>
          <UiIcon name={soundOn ? 'sound' : 'mute'} />
          <span>{soundOn ? 'Sound' : 'Muted'}</span>
        </button>
        <button
          className="ctl"
          onClick={() => void engine.setCameraEnabled(camera !== 'live')}
          disabled={!running}
          title="Camera on/off"
          aria-pressed={camera === 'live'}
        >
          <UiIcon name={camera === 'live' ? 'camera' : 'camera-off'} />
          <span>{camera === 'live' ? 'Camera' : 'Camera off'}</span>
        </button>
        <label className="ctl ctl-select" title="Effects quality — Auto adapts to your computer's speed">
          <span>Effects</span>
          <select value={intensity} onChange={(e) => engine.setIntensity(e.target.value as Intensity)} aria-label="Effects intensity">
            <option value="auto">Auto{intensity === 'auto' ? ` (${quality})` : ''}</option>
            <option value="low">Low (reduced)</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </label>
        <button className="ctl" onClick={onFullscreen} title="Full screen">
          <UiIcon name="fullscreen" />
        </button>
        <button className="ctl" onClick={onHelp} title="Tutorial (H)">
          <UiIcon name="help" />
        </button>
        <button className="ctl" onClick={onSettings} title="Gesture settings">
          <UiIcon name="settings" />
        </button>
        <button className={`ctl ctl-guide ${panelOpen ? 'ctl-on' : ''}`} onClick={onTogglePanel} title="Show / hide instructions (J)" aria-pressed={panelOpen} aria-controls="guide">
          <UiIcon name="panel" />
        </button>
        <button className="ctl ctl-exit" onClick={onExit} title="Back to the welcome screen (turns the camera off)">
          <UiIcon name="exit" />
          <span>Home</span>
        </button>
      </nav>
    </header>
  );
}
