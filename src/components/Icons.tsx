import type { TrickId } from '../gestures/gestureConfig';

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, pathLength: 1 };

/** Small line-art icons for each trick. */
export function TrickIcon({ id, size = 22 }: { id: TrickId; size?: number }) {
  const s = { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true };
  switch (id) {
    case 'ritual':
      return (
        <svg {...s}>
          <path {...P} d="M3 21 11 13" />
          <circle cx="11.6" cy="12.4" r="1" fill="currentColor" />
          <path {...P} d="M16 14v7M16 18c-1.6-1.4-3-1.4-3.8-.8M16 19c1.6-1.4 3-1.4 3.8-.8" />
          <path {...P} d="M16 14c-2.4 0-3.8-1.8-3.8-4 1.4 0 2.4.8 2.4.8 0-1.6.6-3 1.4-3.8.8.8 1.4 2.2 1.4 3.8 0 0 1-.8 2.4-.8 0 2.2-1.4 4-3.8 4Z" />
          <path {...P} d="M4 6l1.6-2.4L7.2 6 9 3.4 10.6 6 12 4" />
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
    case 'snowglobe':
      return (
        <svg {...s}>
          <circle {...P} cx="12" cy="10" r="7" />
          <path {...P} d="M7 17h10l1 4H6l1-4ZM9 9h.01M13 7h.01M14 11h.01M10 12h.01" />
        </svg>
      );
    case 'shadows':
      return (
        <svg {...s}>
          <path {...P} d="M4 14c3-1 5-4 7-4l3-3 1 3 4 1-3 2c0 3-3 5-7 5-2 0-4-1-5-4Z" />
        </svg>
      );
    case 'fireflies':
      return (
        <svg {...s}>
          <circle {...P} cx="9" cy="10" r="5" />
          <circle {...P} cx="17" cy="15" r="3.5" />
          <path {...P} d="M9 10h.01M17 15h.01M5 19c2 1 5 1 7 0" />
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
    case 'ghost':
      return (
        <svg {...s}>
          <path {...P} d="M5 20V11a7 7 0 0 1 14 0v9l-2.4-1.8L14.3 20 12 18.2 9.7 20l-2.3-1.8Z" />
          <path {...P} d="M9.5 11h.01M14.5 11h.01M11 14.5c.6.5 1.4.5 2 0" />
        </svg>
      );
    case 'mirror':
      return (
        <svg {...s}>
          <ellipse {...P} cx="12" cy="11.5" rx="5.5" ry="7.5" />
          <path {...P} d="M12 2.2l1.2 1.4M12 2.2l-1.2 1.4M9.2 21h5.6M12 19v2M9.8 8.5c.6-1.4 1.7-2.2 3-2.4" />
        </svg>
      );
    case 'rose':
      return (
        <svg {...s}>
          <path {...P} d="M7 21h10M8 21V9a4 4 0 0 1 8 0v12" />
          <path {...P} d="M12 13c-1.8-.6-2.2-2.6-.9-3.6.6.5 1.4.5 1.8 0 1.3 1 .9 3-.9 3.6Zm0 0v5" />
        </svg>
      );
    case 'dragon':
      return (
        <svg {...s}>
          <path {...P} d="M12 3c3.6 0 6.5 5.2 6.5 9.6S15.6 21 12 21s-6.5-3.9-6.5-8.4S8.4 3 12 3Z" />
          <path {...P} d="M7.6 11.4l2.2-1.6 1.6 2 2.2-2 1.8 1.6 1.9-1.2" />
        </svg>
      );
    case 'universe':
      return (
        <svg {...s}>
          <circle {...P} cx="12" cy="12" r="5" />
          <path {...P} d="M3.5 14.5c-1-2 3.2-5 8.5-6.6s9.3-1.4 8.5.6c-.5 1.3-2.7 2.9-5.7 4.2" />
          <path {...P} d="M18 4l.5 1.5L20 6l-1.5.5L18 8l-.5-1.5L16 6l1.5-.5Z" />
        </svg>
      );
    case 'hat':
      return (
        <svg {...s}>
          <path {...P} d="M4 8c0-1.4 3.6-2.4 8-2.4s8 1 8 2.4-3.6 2.4-8 2.4S4 9.4 4 8Z" />
          <path {...P} d="M7.4 9.6 8.2 19c1.2.8 6.4.8 7.6 0l.8-9.4" />
          <path {...P} d="M9.5 6.2C9 4 10 2.6 11 3.4M14.5 6.2c.5-2.2-.5-3.6-1.5-2.8" />
        </svg>
      );
    case 'living':
      return (
        <svg {...s}>
          <path {...P} d="M4 5c5-2 11-2 16 0M4 20c5 2 11 2 16 0" />
          <path {...P} d="M12 18v-5M12 15c-1.6-1-3-.8-3.6-.2M12 16c1.6-1 3-.8 3.6-.2" />
          <path {...P} d="M12 13c-1.8 0-3-1.3-3-3 1 0 1.8.5 1.8.5 0-1.2.5-2.2 1.2-2.8.7.6 1.2 1.6 1.2 2.8 0 0 .8-.5 1.8-.5 0 1.7-1.2 3-3 3Z" />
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
    case 'rail':
      return (
        <svg {...s}>
          <path {...P} d="M3 5h18v14H3zM9 5v14" />
        </svg>
      );
    case 'star':
      // a four-pointed engraved star (the brand mark)
      return (
        <svg {...s}>
          <path d="M12 2.5c.5 5 2.2 7.1 7.5 9.5-5.3 2.4-7 4.5-7.5 9.5-.5-5-2.2-7.1-7.5-9.5 5.3-2.4 7-4.5 7.5-9.5Z" fill="currentColor" />
        </svg>
      );
    case 'hand':
      return (
        <svg {...s}>
          <path {...P} d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5v-6a1.5 1.5 0 0 1 3 0v6M14 10.5V6a1.5 1.5 0 0 1 3 0v8c0 4-2.5 7-6 7-2.6 0-4.3-1.3-5.6-3.6L3.6 14a1.5 1.5 0 0 1 2.6-1.5L8 15" />
        </svg>
      );
    case 'chevron-left':
      return (
        <svg {...s}>
          <path {...P} d="M14.5 6 8.5 12l6 6" />
        </svg>
      );
    case 'chevron-right':
      return (
        <svg {...s}>
          <path {...P} d="M9.5 6l6 6-6 6" />
        </svg>
      );
    case 'book':
      return (
        <svg {...s}>
          <path {...P} d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5ZM12 6.5v13" />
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
