import { useEffect, useState } from 'react';
import { sound } from '../audio/SoundEngine';
import { IntroCanvas } from './IntroCanvas';
import { UiIcon } from './Icons';

interface Props {
  onEnter: () => void;
  soundOn: boolean;
  onToggleSound: (on: boolean) => void;
}

function browserProblem(): string | null {
  if (typeof window === 'undefined') return null;
  if (!window.isSecureContext) return 'This page is not on a secure address, so the browser will refuse the camera. Open it via http://localhost or https://.';
  if (!navigator.mediaDevices?.getUserMedia) return 'This browser cannot access a webcam. Please use a recent Chrome, Edge, Firefox or Safari.';
  if (typeof WebAssembly === 'undefined') return 'This browser does not support WebAssembly, which hand tracking needs.';
  return null;
}

export function WelcomeScreen({ onEnter, soundOn, onToggleSound }: Props) {
  const [problem] = useState(browserProblem);
  const [reduced] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  const [musicStarted, setMusicStarted] = useState(false);

  // Browsers only allow audio after a user gesture: start the music on the first click/key.
  useEffect(() => {
    const start = () => {
      if (soundOn) {
        sound.ensure();
        sound.startMusic();
        setMusicStarted(true);
      }
    };
    window.addEventListener('pointerdown', start, { once: true });
    window.addEventListener('keydown', start, { once: true });
    return () => {
      window.removeEventListener('pointerdown', start);
      window.removeEventListener('keydown', start);
    };
  }, [soundOn]);

  return (
    <main className="welcome">
      <IntroCanvas reduced={reduced} />
      <button
        className="icon-btn welcome-sound"
        onClick={(e) => {
          e.stopPropagation();
          onToggleSound(!soundOn);
          if (!soundOn) {
            sound.ensure();
            sound.startMusic();
            setMusicStarted(true);
          }
        }}
        aria-label={soundOn ? 'Mute music' : 'Unmute music'}
        title={soundOn ? 'Mute music' : 'Play music'}
      >
        <UiIcon name={soundOn ? 'sound' : 'mute'} />
        <span>{soundOn ? (musicStarted ? 'Music on' : 'Music starts on your first click') : 'Music off'}</span>
      </button>
      <div className="welcome-content">
        <p className="welcome-kicker">✦ a gesture-controlled fantasy ✦</p>
        <h1 className="welcome-title">ENCHANTÉ</h1>
        <p className="welcome-subtitle">The Art of Living Magic</p>
        <p className="welcome-lede">Stand before your camera and become the magician. Your real hands cast the spells.</p>
        <ol className="welcome-how" aria-label="How it works">
          <li>
            <span className="how-orb" aria-hidden>
              <UiIcon name="camera" size={22} />
            </span>
            <span className="how-text">
              <b>Step into the mirror</b>
              <small>Face and both hands in view</small>
            </span>
          </li>
          <li>
            <span className="how-orb" aria-hidden>
              <UiIcon name="book" size={22} />
            </span>
            <span className="how-text">
              <b>Pick a spell</b>
              <small>16 kinds of magic to discover</small>
            </span>
          </li>
          <li>
            <span className="how-orb" aria-hidden>
              <UiIcon name="hand" size={22} />
            </span>
            <span className="how-text">
              <b>Move your hands</b>
              <small>Pip the fairy shows you how</small>
            </span>
          </li>
        </ol>
        {problem ? (
          <p className="notice notice-error" role="alert">
            {problem}
          </p>
        ) : (
          <button className="enter-btn" onClick={onEnter} autoFocus>
            <span>ENTER MY WORLD</span>
          </button>
        )}
        <p className="welcome-privacy">
          Your camera is only requested after you click. Everything runs privately in your browser — no video or sound ever leaves your device.
        </p>
      </div>
    </main>
  );
}
