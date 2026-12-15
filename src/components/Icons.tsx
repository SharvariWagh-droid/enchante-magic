import type { TrickId } from '../gestures/gestureConfig';

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

/** Small line-art icons for each trick. */
export function TrickIcon({ id, size = 22 }: { id: TrickId; size?: number }) {
  const s = { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true };
  switch (id) {
    case 'wand':
      return (
        <svg {...s}>
          <path {...P} d="M4 20 15 9" />
          <path {...P} d="M17 3v3M15.5 4.5h3M20 8v2M19 9h2M12 4v1.5M11.25 4.75h1.5" />
          <circle cx="16.5" cy="7.5" r="1.4" fill="currentColor" />
        </svg>
      );
    case 'flower':
      return (
        <svg {...s}>
          <path {...P} d="M12 13v8M12 17c-2-2-4-2-5-1M12 18c2-2 4-2 5-1" />
          <path {...P} d="M12 13c-3 0-5-2-5-5 2 0 3 1 3 1 0-2 1-4 2-5 1 1 2 3 2 5 0 0 1-1 3-1 0 3-2 5-5 5Z" />
        </svg>
      );
    case 'tiara':
      return (
        <svg {...s}>
          <path {...P} d="M3 17h18M4 17 3 8l5 4 4-7 4 7 5-4-1 9" />
          <circle cx="12" cy="5" r="1.2" fill="currentColor" />
          <circle cx="3" cy="8" r="1" fill="currentColor" />
          <circle cx="21" cy="8" r="1" fill="currentColor" />
        </svg>
      );
    case 'vanish':
      return (
        <svg {...s}>
          <path {...P} strokeDasharray="2 2.5" d="M12 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM6 21c0-5 3-8 6-8s6 3 6 8" />
          <path {...P} d="M19 4l1-1M20 8h1.5M4 6 3 5M3.5 10H2" />
        </svg>
      );
    case 'butterflies':
      return (
        <svg {...s}>
          <path {...P} d="M12 7v11M12 9C9 3 3 4 4 9c.5 3 4 3 8 2M12 9c3-6 9-5 8 0-.5 3-4 3-8 2M12 12c-3 0-6 1-5 4s4 1 5-2M12 12c3 0 6 1 5 4s-4 1-5-2" />
        </svg>
      );
    case 'stardust':
      return (
        <svg {...s}>
          <path {...P} d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z" />
          <path {...P} d="M19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7ZM5 16l.5 1.2 1.2.5-1.2.5L5 19.4l-.5-1.2L3.3 17.7l1.2-.5Z" />
        </svg>
      );
    case 'portal':
      return (
        <svg {...s}>
          <circle {...P} cx="12" cy="12" r="9" />
          <path {...P} d="M12 12c0-3 3-4 5-2M12 12c3 0 4 3 2 5M12 12c0 3-3 4-5 2M12 12c-3 0-4-3-2-5" />
        </svg>
      );
    case 'heart':
      return (
        <svg {...s}>
          <path {...P} d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11Z" />
          <path {...P} d="M9 9.5c.8-1 2-1 3 .3" />
        </svg>
      );
    case 'elements':
      return (
        <svg {...s}>
          <path {...P} d="M12 3c3 4 5 6 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5Z" />
          <path {...P} d="M18 3l-2 4h3l-2 4" />
        </svg>
      );
    case 'telekinesis':
      return (
        <svg {...s}>
          <path {...P} d="M12 3 17 9 12 21 7 9Z M7 9h10M12 3 10 9l2 12 2-12Z" />
          <path {...P} strokeDasharray="1.5 2" d="M3 12a9 9 0 0 1 3-6.7M21 12a9 9 0 0 1-3 6.7" />
        </svg>
      );
    case 'finale':
      return (
        <svg {...s}>
          <circle {...P} cx="12" cy="12" r="8.5" />
          <path {...P} d="M12 5.5l1.9 4.1 4.6.5-3.4 3.1 1 4.5L12 15.4l-4.1 2.3 1-4.5-3.4-3.1 4.6-.5Z" />
        </svg>
      );
  }
}

export function UiIcon({ name, size = 18 }: { name: string; size?: number }) {
  const s = { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true };
  switch (name) {
    case 'play':
      return (
        <svg {...s}>
          <path d="M8 5v14l11-7Z" fill="currentColor" />
        </svg>
      );
    case 'pause':
      return (
        <svg {...s}>
          <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" />
        </svg>
      );
    case 'reset':
      return (
        <svg {...s}>
          <path {...P} d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" />
        </svg>
      );
    case 'sound':
      return (
        <svg {...s}>
          <path {...P} d="M4 10v4h4l5 4V6L8 10Z M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
        </svg>
      );
    case 'mute':
      return (
        <svg {...s}>
          <path {...P} d="M4 10v4h4l5 4V6L8 10Z M17 9l5 6M22 9l-5 6" />
        </svg>
      );
    case 'camera':
      return (
        <svg {...s}>
          <path {...P} d="M3 7h12v10H3zM15 10.5 21 7v10l-6-3.5" />
        </svg>
      );
    case 'camera-off':
      return (
        <svg {...s}>
          <path {...P} d="M3 7h12v10H3zM15 10.5 21 7v10l-6-3.5M2 3l20 18" />
        </svg>
      );
    case 'fullscreen':
      return (
        <svg {...s}>
          <path {...P} d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        </svg>
      );
    case 'help':
      return (
        <svg {...s}>
          <circle {...P} cx="12" cy="12" r="9" />
          <path {...P} d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7M12 17h.01" />
        </svg>
      );
    case 'settings':
      return (
        <svg {...s}>
          <circle {...P} cx="12" cy="12" r="3" />
          <path {...P} d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" />
        </svg>
      );
    case 'exit':
      return (
        <svg {...s}>
          <path {...P} d="M10 5H5v14h5M14 8l4 4-4 4M18 12H9" />
        </svg>
      );
    case 'mic':
      return (
        <svg {...s}>
          <path {...P} d="M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
      );
    case 'panel':
      return (
        <svg {...s}>
          <path {...P} d="M3 5h18v14H3zM15 5v14" />
        </svg>
      );
    default:
      return null;
  }
}
