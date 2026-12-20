import { useEffect, useState } from 'react';
import { ShowEngine } from './show/ShowEngine';
import { sound } from './audio/SoundEngine';
import { WelcomeScreen } from './components/WelcomeScreen';
import { ShowScreen } from './components/ShowScreen';

declare global {
  interface Window {
    __enchante?: ShowEngine;
  }
}

export default function App() {
  const [engine] = useState(() => new ShowEngine());
  const [screen, setScreen] = useState<'welcome' | 'show'>('welcome');
  const [musicOn, setMusicOn] = useState(() => engine.store.get().musicOn);

  // Read-only hook for automated browser tests: /?debug exposes engine.inspect().
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('debug')) window.__enchante = engine;
  }, [engine]);

  return screen === 'welcome' ? (
    <WelcomeScreen
      soundOn={musicOn}
      onToggleSound={(on) => {
        // the welcome button is the MUSIC switch: effects and Pip's voice stay on
        setMusicOn(on);
        engine.setMusic(on);
      }}
      onEnter={() => {
        sound.ensure();
        sound.play('summon', 0.8);
        setScreen('show');
      }}
    />
  ) : (
    <ShowScreen engine={engine} onExit={() => setScreen('welcome')} />
  );
}
