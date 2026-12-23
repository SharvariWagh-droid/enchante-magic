import type { ShowEngine } from '../show/ShowEngine';
import type { CSSProperties } from 'react';
import { RITUAL_ILLUSTRATIONS, TRICK_GROUPS, trickInfoFor } from '../show/tricks';
import { ELEMENTS } from '../show/tricks/ElementsTrick';
import { RITUAL_STEPS } from '../show/tricks/RitualTrick';
import { SPECIES } from '../effects/flowers/species';
import { FILTERS } from '../show/ghost/faceFilters';
import { GestureIllustration } from './GestureIllustration';
import { TrickIcon, UiIcon } from './Icons';
import { useShow } from './useShow';

function Status({ label, value, tone }: { label: string; value: string; tone: 'ok' | 'warn' | 'bad' | 'idle' }) {
  return (
    <div className="status-row">
      <span className={`dot dot-${tone}`} aria-hidden />
      <span className="status-label">{label}</span>
      <span className="status-value">{value}</span>
    </div>
  );
}

export function InstructionPanel({ engine, open, onToggle }: { engine: ShowEngine; open: boolean; onToggle: () => void }) {
  const trick = useShow(engine, (s) => s.trick);
  const status = useShow(engine, (s) => s.trickStatus);
  const camera = useShow(engine, (s) => s.camera);
  const mic = useShow(engine, (s) => s.mic);
  const micMessage = useShow(engine, (s) => s.micMessage);
  const left = useShow(engine, (s) => s.leftHand);
  const right = useShow(engine, (s) => s.rightHand);
  const handsCount = useShow(engine, (s) => s.handsCount);
  const head = useShow(engine, (s) => s.headTracked);
  const gesture = useShow(engine, (s) => s.gesture);
  const element = useShow(engine, (s) => s.element);
  const caps = useShow(engine, (s) => s.caps);
  const coverage = useShow(engine, (s) => s.bgCoverage);
  const capturing = useShow(engine, (s) => s.capturing);
  const paused = useShow(engine, (s) => s.paused);
  const settings = useShow(engine, (s) => s.settings);
  const info = trickInfoFor(trick, settings);
  const hands = info.hands;
  const group = TRICK_GROUPS.find((g) => g.id === info.group);

  return (
    <aside className={`panel guide ${open ? 'open' : 'closed'}`} aria-label="Instructions" id="guide" inert={!open} aria-hidden={!open}>
      <div className="guide-head">
        <button className="book-toggle" onClick={onToggle} aria-expanded={open} aria-controls="guide" title="Fold the guide (J)">
          <UiIcon name="chevron-right" size={18} />
        </button>
        <span className="book-title">Spell guide</span>
      </div>
      <section className="panel-trick ornate" key={trick} style={{ '--accent': group?.accent } as CSSProperties}>
        <div className="panel-head">
          <span className="panel-icon">
            <TrickIcon id={trick} size={28} />
          </span>
          <div>
            <p className="panel-group">
              {group?.name} · key <kbd>{info.key}</kbd>
            </p>
            <h2>{info.name}</h2>
            <p className="hands-badge">{hands}</p>
          </div>
        </div>
        <div className="illustration">
          <GestureIllustration kind={trick === 'ritual' ? RITUAL_ILLUSTRATIONS[Math.min(status.step, 4)] : info.illustration} />
        </div>
        <div className={`activation ${status.done ? 'activation-done' : ''}`} role="status" aria-live="polite">
          <span className="activation-label">{paused ? 'Magic paused' : status.done ? 'Magic!' : 'Do this now'}</span>
          <p>{paused ? 'Press Resume (or Space) to continue.' : status.text || 'Waiting for the magic mirror to open…'}</p>
          {status.progress !== null && !paused && (
            <div className="progress" aria-hidden>
              <div style={{ width: `${Math.round(status.progress * 100)}%` }} />
            </div>
          )}
        </div>
        {(trick === 'ritual' || trick === 'living') && status.species && (
          <div className="species-box">
            <p className="species-current" aria-live="polite">
              {status.speciesLive === false ? 'Next flower' : 'Current flower'}: <strong>{status.species}</strong>
            </p>
            <div className="species-picker" role="group" aria-label="Choose a flower species">
              {SPECIES.map((sp) => (
                <button
                  key={sp.id}
                  className={sp.name === status.species ? 'active' : ''}
                  style={{ ['--c' as string]: sp.glow }}
                  aria-pressed={sp.name === status.species}
                  onClick={() => engine.chooseSpecies(sp.id)}
                >
                  {sp.name.replace(' Bouquet', '')}
                </button>
              ))}
            </div>
          </div>
        )}
        {trick === 'ghost' && (
          <div className="species-box ghost-box">
            <p className="species-current" aria-live="polite">
              {status.done ? 'Face filter' : 'The ghost will give you'}: <strong>{FILTERS.find((f) => f.id === status.filter)?.name ?? '—'}</strong>
            </p>
            <div className="species-picker" role="group" aria-label="Choose a face filter">
              {FILTERS.map((f) => (
                <button key={f.id} className={f.id === status.filter ? 'active' : ''} aria-pressed={f.id === status.filter} onClick={() => engine.chooseFilter(f.id)}>
                  <span aria-hidden>{f.icon}</span> {f.name}
                </button>
              ))}
            </div>
            <div className="ghost-actions">
              <button className="soft-btn" onClick={() => engine.perform({ type: 'ghost-skip' })} disabled={status.step >= 3}>
                Skip to the ghost
              </button>
              <button className="soft-btn" onClick={() => engine.perform({ type: 'ghost-replay' })}>
                Replay the surprise
              </button>
            </div>
          </div>
        )}
        {trick === 'elements' && (
          <div className="element-picker" role="group" aria-label="Choose an element">
            {ELEMENTS.map((e, i) => (
              <button key={e.id} className={element === e.id ? 'active' : ''} style={{ ['--c' as string]: e.color }} onClick={() => engine.setElement(e.id)}>
                <span className="el-count">{i + 1}</span>
                {e.name}
              </button>
            ))}
          </div>
        )}
        {trick === 'vanish' && caps?.segmentation && (
          <div className="vanish-tools">
            <button className="soft-btn" onClick={() => engine.captureBackground()} disabled={capturing !== null}>
              {capturing !== null ? `Step out of view… ${capturing}` : 'Capture background'}
            </button>
            <span className="coverage">
              Background seen: {Math.round(coverage * 100)}%{coverage < 0.9 ? ' — step out of view while capturing for a cleaner vanish' : ''}
            </span>
          </div>
        )}
        {trick === 'vanish' && mic !== 'listening' && (
          <button className="soft-btn" onClick={() => void engine.enableMicrophone()} disabled={mic === 'requesting'}>
            <UiIcon name="mic" size={16} /> {mic === 'requesting' ? 'Waiting for permission…' : 'Enable microphone for the snap sound'}
          </button>
        )}
        <details className="chapter" open>
          <summary>
            All steps <span className="chapter-count">{Math.min(status.done ? info.steps.length : status.step, info.steps.length)}/{info.steps.length}</span>
          </summary>
          <ol className="steps">
          {info.steps.map((s, i) => (
            <li key={i} className={i < status.step || status.done ? 'done' : i === status.step ? 'current' : ''}>
              <span className="step-num">{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
        </details>
        {info.tips.length > 0 && (
          <details className="chapter">
            <summary>Little secrets</summary>
            <ul className="tips">
              {info.tips.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <details className="panel-status chapter" aria-label="System status">
        <summary>Magic senses</summary>
        <Status label="Camera" value={camera === 'live' ? 'Live' : camera === 'disabled' ? 'Off' : camera === 'error' ? 'Problem' : 'Starting'} tone={camera === 'live' ? 'ok' : camera === 'error' ? 'bad' : 'idle'} />
        <Status label="Hands" value={handsCount ? `${handsCount} tracked` : 'Not seen'} tone={handsCount ? 'ok' : 'warn'} />
        <Status label="Left" value={left} tone={left === '—' ? 'idle' : 'ok'} />
        <Status label="Right" value={right} tone={right === '—' ? 'idle' : 'ok'} />
        <Status label="Head" value={!caps?.pose ? 'Unavailable' : head ? 'Tracked' : 'Not seen'} tone={!caps?.pose ? 'bad' : head ? 'ok' : 'idle'} />
        <Status
          label="Microphone"
          value={mic === 'listening' ? 'Listening' : mic === 'requesting' ? 'Asking…' : mic === 'denied' ? 'Blocked' : mic === 'unavailable' ? 'Unavailable' : 'Off (asked when needed)'}
          tone={mic === 'listening' ? 'ok' : mic === 'denied' || mic === 'unavailable' ? 'warn' : 'idle'}
        />
        <Status label="Gesture" value={gesture ?? '—'} tone={gesture ? 'ok' : 'idle'} />
        <Status label="Spell" value={info.name} tone="ok" />
        {trick === 'ritual' && (
          <>
            <Status label="Stage" value={`${Math.min(status.step, 4) + 1} · ${RITUAL_STEPS[Math.min(status.step, 4)]}${status.done ? ' ✓' : ''}`} tone={status.done ? 'ok' : 'idle'} />
            <Status label="Species" value={status.species ?? '—'} tone={status.species ? 'ok' : 'idle'} />
          </>
        )}
        {micMessage && <p className="notice notice-warn">{micMessage}</p>}
        {caps?.warnings.map((w) => (
          <p key={w} className="notice notice-warn">
            {w}
          </p>
        ))}
      </details>
    </aside>
  );
}
