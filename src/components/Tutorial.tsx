import { useEffect, useState } from 'react';
import { TRICKS } from '../show/tricks';
import { TrickIcon, UiIcon } from './Icons';

const PAGES = [
  {
    title: 'Welcome, magician',
    art: 'camera',
    body: (
      <>
        <p className="tut-lead">This stage is a magic mirror. Your real hands cast the spells!</p>
        <p>Stand back a little so the camera can see your face and both hands. A bright room helps the magic see you.</p>
        <p className="tut-hint">At the top, “I can see you” and “Both hands seen” turn green when the magic sees you.</p>
      </>
    ),
  },
  {
    title: 'Pick a spell',
    art: 'book',
    body: (
      <>
        <p className="tut-lead">Tap a glowing circle in the Spellbook at the bottom.</p>
        <p>Only the spell you pick listens to your hands, so nothing happens by accident.</p>
        <div className="tut-tricks">
          {TRICKS.map((t) => (
            <span key={t.id}>
              <TrickIcon id={t.id} size={18} /> {t.short}
            </span>
          ))}
        </div>
      </>
    ),
  },
  {
    title: 'Follow the gold card',
    art: 'hand',
    body: (
      <>
        <p className="tut-lead">The gold “Do this now” card tells you the next move.</p>
        <p>The picture shows which hand to use. A golden bar fills up while you hold a gesture, and finished steps get a tick.</p>
        <p className="tut-hint">The ribbon at the bottom of the stage says the same thing, so you can keep your eyes on the magic.</p>
      </>
    ),
  },
  {
    title: 'Pip, your fairy friend',
    art: 'star',
    body: (
      <>
        <p className="tut-lead">Pip cheers you on and gives you hints.</p>
        <p>Stuck? Tap “Ask Pip”. Want a guided adventure? Press “Start the Show” and Pip will lead you through five acts and a grand finale.</p>
        <p className="tut-hint">
          For grown-ups: <kbd>Space</kbd> pause · <kbd>R</kbd> reset · <kbd>M</kbd> mute · <kbd>H</kbd> this guide · <kbd>D</kbd> gesture debug. The microphone is only asked for in the Vanishing Spell, and nothing ever leaves your device.
        </p>
      </>
    ),
  },
  {
    title: 'Your first spell',
    art: 'ritual',
    body: (
      <>
        <p className="tut-lead">Start with the Enchanted Flower Ritual.</p>
        <p>Show your left palm, point your finger up and draw a slow circle the size of your face. A royal wand appears! Then follow the gold card all the way to your flower tiara.</p>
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
        <span className="tut-art" aria-hidden key={page}>
          {PAGES[page].art === 'ritual' ? <TrickIcon id="ritual" size={34} /> : <UiIcon name={PAGES[page].art} size={32} />}
        </span>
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
