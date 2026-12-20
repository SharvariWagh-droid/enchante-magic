import { useEffect, useState } from 'react';
import { TRICKS } from '../show/tricks';
import { TrickIcon } from './Icons';

const PAGES = [
  {
    title: 'Welcome, magician',
    body: (
      <>
        <p>This stage is a magic mirror: you see yourself as others would, and your real hands cast the spells.</p>
        <p>Stand about an arm’s length or two from the camera, with your face and both hands in view. Good, even light in front of you makes everything work better.</p>
      </>
    ),
  },
  {
    title: 'Choose a spell',
    body: (
      <>
        <p>Pick a spell from the list on the left (or press the key shown beside each spell). Only the selected spell listens for gestures — and in the Flower Ritual only the current stage listens — so nothing triggers by accident.</p>
        <div className="tut-tricks">
          {TRICKS.map((t) => (
            <span key={t.id}>
              <TrickIcon id={t.id} size={18} /> {t.name}
            </span>
          ))}
        </div>
      </>
    ),
  },
  {
    title: 'Follow the instructions panel',
    body: (
      <>
        <p>The instructions panel shows which hand to use, the exact gesture, an animated diagram and live status. The current step glows; finished steps get a tick.</p>
        <p>The ribbon at the bottom of the stage tells you what the magic is waiting for, with a progress bar while you hold or draw a gesture.</p>
      </>
    ),
  },
  {
    title: 'Magic senses',
    body: (
      <>
        <p>“Magic senses” shows whether your camera, hands, head and microphone are detected, plus the last gesture recognised.</p>
        <p>The microphone is only requested for the Vanishing Spell (snap sound). Sound never leaves your device.</p>
        <p>
          Controls: <kbd>Space</kbd> pause · <kbd>R</kbd> reset · <kbd>M</kbd> mute · <kbd>H</kbd> this tutorial · <kbd>D</kbd> gesture debug view.
        </p>
      </>
    ),
  },
  {
    title: 'Begin the Flower Ritual',
    body: (
      <>
        <p>Start with the Enchanted Flower Ritual: turn your left palm to the camera, extend your index finger and draw a slow circle about the size of your face. Your royal wand appears — then follow the five stages in the panel, all the way to your tiara.</p>
        <p>Have fun — and finish with both hands raised for the Grand Finale!</p>
      </>
    ),
  },
];

export function Tutorial({ onClose }: { onClose: () => void }) {
  const [page, setPage] = useState(0);
  const last = page === PAGES.length - 1;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setPage((p) => Math.min(p + 1, PAGES.length - 1));
      if (e.key === 'ArrowLeft') setPage((p) => Math.max(p - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal tutorial ornate" role="dialog" aria-modal="true" aria-labelledby="tut-title" onClick={(e) => e.stopPropagation()}>
        <p className="tut-count">
          {page + 1} / {PAGES.length}
        </p>
        <h2 id="tut-title">{PAGES[page].title}</h2>
        <div className="tut-body">{PAGES[page].body}</div>
        <div className="tut-dots" aria-hidden>
          {PAGES.map((_, i) => (
            <span key={i} className={i === page ? 'on' : ''} />
          ))}
        </div>
        <div className="overlay-actions">
          <button className="soft-btn" onClick={onClose}>
            Skip
          </button>
          {page > 0 && (
            <button className="soft-btn" onClick={() => setPage(page - 1)}>
              Back
            </button>
          )}
          <button className="enter-btn small" onClick={() => (last ? onClose() : setPage(page + 1))} autoFocus>
            {last ? 'Start the magic' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
