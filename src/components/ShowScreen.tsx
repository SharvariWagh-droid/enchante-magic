import { useCallback, useEffect, useRef, useState } from 'react';
import type { ShowEngine } from '../show/ShowEngine';
import { TRICKS } from '../show/tricks';
import { InstructionPanel } from './InstructionPanel';
import { PerfMeter } from './PerfMeter';
import { ShadowSigns } from './ShadowSigns';
import { ShowHost } from './ShowHost';
import { FairyBar, PipDemo } from './FairyBar';
import { ErrorOverlay, InitOverlay, StageNotices } from './StageOverlays';
import { SettingsDrawer } from './SettingsDrawer';
import { TopBar } from './TopBar';
import { TrickRail } from './TrickRail';
import { Tutorial } from './Tutorial';
import { useShow } from './useShow';

const TUTORIAL_KEY = 'enchante.tutorial.seen';
const BOOK_KEY = 'enchante.drawer.book';
const GUIDE_KEY = 'enchante.drawer.guide';

const narrowish = () => window.innerWidth <= 900;
function readFlag(key: string, fallback: boolean) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
}
function writeFlag(key: string, v: boolean) {
  try {
    localStorage.setItem(key, v ? '1' : '0');
  } catch {
    /* ignore */
  }
  return v;
}

export function ShowScreen({ engine, onExit }: { engine: ShowEngine; onExit: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [tutorial, setTutorial] = useState(false);
  const [settings, setSettings] = useState(false);
  // the two drawers: the spellbook (left) and the guide (right); each folds on its own
  const [panelOpen, setPanelOpen] = useState(() => !narrowish() && readFlag(GUIDE_KEY, true));
  const [bookOpen, setBookOpen] = useState(() => !narrowish() && readFlag(BOOK_KEY, window.innerWidth >= 1180));
  // on phones the drawers float over the stage, so opening one folds the other
  const toggleBook = useCallback(() => {
    setBookOpen((v) => {
      if (!v && narrowish()) setPanelOpen(false);
      return writeFlag(BOOK_KEY, !v);
    });
  }, []);
  const togglePanel = useCallback(() => {
    setPanelOpen((v) => {
      if (!v && narrowish()) setBookOpen(false);
      return writeFlag(GUIDE_KEY, !v);
    });
  }, []);
  const phase = useShow(engine, (s) => s.phase);

  const start = useCallback(() => {
    if (videoRef.current && canvasRef.current) void engine.start(videoRef.current, canvasRef.current);
  }, [engine]);

  useEffect(() => {
    start();
    return () => engine.destroy();
  }, [engine, start]);

  // first-time tutorial: shown automatically once the show is running
  const [tutorialSeen, setTutorialSeen] = useState(() => {
    try {
      return localStorage.getItem(TUTORIAL_KEY) === '1';
    } catch {
      return false;
    }
  });
  const showTutorial = tutorial || (phase === 'running' && !tutorialSeen);

  const closeTutorial = useCallback(() => {
    setTutorial(false);
    setTutorialSeen(true);
    try {
      localStorage.setItem(TUTORIAL_KEY, '1');
    } catch {
      /* ignore */
    }
  }, []);

  const fullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (showTutorial || settings) return;
      const el = e.target as HTMLElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toUpperCase();
      const t = TRICKS.find((x) => x.key === k);
      const s = engine.store.get();
      if (t) engine.selectTrick(t.id);
      else if (e.key === ' ') {
        e.preventDefault();
        engine.setPaused(!s.paused);
      } else if (k === 'R') engine.resetScene();
      else if (k === 'M') engine.setSound(!s.soundOn);
      else if (k === 'H') setTutorial(true);
      else if (k === 'B') toggleBook();
      else if (k === 'J') togglePanel();
      else if (k === 'D') engine.setDebug(!s.debug);
      else if (k === 'P') engine.setPerfHud(!s.perfHud);
      else if (k === 'G') engine.toggleFairyMode();
      else if (k === 'A') engine.askFairy();
      else if (k === 'V') engine.setPipVoice(!s.pipVoice);
      else if (k === 'X') engine.perform({ type: 'pip-prank' });
      else if (k === 'N') {
        // N: start the guided show, or on to the next act
        if (s.showAct || s.showBow) engine.skipAct();
        else engine.startShow();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [engine, showTutorial, settings, toggleBook, togglePanel]);

  return (
    <div className={`realm ${panelOpen ? 'guide-open' : 'guide-closed'} ${bookOpen ? 'book-open' : 'book-closed'}`}>
      <TopBar
        engine={engine}
        onHelp={() => setTutorial(true)}
        onSettings={() => setSettings(true)}
        onExit={onExit}
        onFullscreen={fullscreen}
        panelOpen={panelOpen}
        onTogglePanel={togglePanel}
        bookOpen={bookOpen}
        onToggleBook={toggleBook}
      />
      <div className="stage" ref={stageRef}>
        <video ref={videoRef} className="stage-video" playsInline muted aria-hidden />
        <canvas
          ref={canvasRef}
          className="stage-canvas"
          aria-label="Magic stage: your mirrored camera with magical effects"
          onPointerDown={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            if (engine.stageClick(e.clientX - r.left, e.clientY - r.top)) e.preventDefault();
          }}
        />
        <InitOverlay engine={engine} />
        <ErrorOverlay
          engine={engine}
          onRetry={() => {
            engine.destroy();
            start();
          }}
          onBack={onExit}
        />
        <StageNotices engine={engine} />
        <PerfMeter engine={engine} />
        <ShadowSigns engine={engine} />
        <ShowHost engine={engine} />
        <FairyBar engine={engine} />
        <PipDemo engine={engine} />
        {!panelOpen && (
          <button className="guide-tab" onClick={togglePanel} aria-controls="guide" title="Open the spell guide (J)">
            Spell guide
          </button>
        )}
      </div>
      <TrickRail engine={engine} open={bookOpen} onToggle={toggleBook} onPicked={() => narrowish() && setBookOpen(false)} />
      <InstructionPanel engine={engine} open={panelOpen} onToggle={togglePanel} />
      {/* phones: an open drawer floats over the stage; tapping the shade folds it */}
      {(bookOpen || panelOpen) && (
        <div
          className="drawer-shade"
          aria-hidden
          onClick={() => {
            if (bookOpen) toggleBook();
            if (panelOpen) togglePanel();
          }}
        />
      )}
      {showTutorial && <Tutorial onClose={closeTutorial} />}
      {settings && <SettingsDrawer engine={engine} onClose={() => setSettings(false)} />}
    </div>
  );
}
