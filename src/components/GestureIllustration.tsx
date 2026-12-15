import type { IllustrationKind } from '../show/tricks';

type Fingers = [boolean, boolean, boolean, boolean, boolean];

interface HandProps {
  x: number;
  y: number;
  scale?: number;
  /** thumb, index, middle, ring, pinky */
  fingers: Fingers;
  spread?: number;
  /** draw as the user's left hand (thumb on the right in a mirror) */
  left?: boolean;
  rotate?: number;
  className?: string;
  pinch?: boolean;
  snap?: boolean;
}

/** Stylised hand seen palm-on, as in a mirror. */
function Hand({ x, y, scale = 1, fingers, spread = 0, left = false, rotate = 0, className, pinch, snap }: HandProps) {
  const fx = [-13, -4.5, 4.5, 13];
  const len = [27, 31, 28, 21];
  const fold = 9;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${left ? -scale : scale} ${scale})`} className={className}>
      {/* palm */}
      <path d="M-18 -2 Q-19 22 -8 30 L8 30 Q19 22 18 -2 Q0 -8 -18 -2Z" className="hand-skin" />
      {fx.map((dx, i) => {
        const ext = fingers[i + 1];
        let l = ext ? len[i] : fold;
        let ang = (i - 1.5) * spread;
        if (pinch && i === 0) {
          l = 22;
          ang = -28;
        }
        if (snap && i === 1) {
          l = 18;
          ang = -40;
        }
        return (
          <g key={i} transform={`translate(${dx} -3) rotate(${ang})`}>
            <rect x={-4.2} y={-l} width={8.4} height={l + 4} rx={4.2} className="hand-skin" />
            {ext && <line x1={-2.4} y1={-l * 0.45} x2={2.4} y2={-l * 0.45} className="hand-crease" />}
          </g>
        );
      })}
      {/* thumb (on the inner side of a mirrored right hand) */}
      <g transform={`translate(-17 16) rotate(${fingers[0] ? -55 - spread : pinch ? -10 : snap ? -20 : 25})`}>
        <rect x={-4.6} y={pinch || snap ? -26 : fingers[0] ? -24 : -15} width={9.2} height={pinch || snap ? 28 : fingers[0] ? 26 : 17} rx={4.6} className="hand-skin" />
      </g>
    </g>
  );
}

const OPEN: Fingers = [true, true, true, true, true];
const POINT: Fingers = [false, true, false, false, false];
const THREE: Fingers = [false, true, true, true, false];

/** Animated diagram of the gesture for a trick. */
export function GestureIllustration({ kind }: { kind: IllustrationKind }) {
  return (
    <svg className={`gesture-svg g-${kind}`} viewBox="0 0 200 130" role="img" aria-label={`Gesture diagram: ${kind}`}>
      <defs>
        <radialGradient id="gi-glow">
          <stop offset="0" stopColor="#fff4d6" stopOpacity="0.95" />
          <stop offset="0.4" stopColor="#f3c969" stopOpacity="0.5" />
          <stop offset="1" stopColor="#f3c969" stopOpacity="0" />
        </radialGradient>
        <marker id="gi-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0 0 10 5 0 10Z" fill="#f3c969" />
        </marker>
      </defs>
      {kind === 'circle' && (
        <>
          <Hand x={100} y={92} fingers={POINT} left />
          <g className="anim-orbit" style={{ transformOrigin: '96px 52px' }}>
            <circle cx={96} cy={52} r={24} className="motion-path" />
            <circle cx={96} cy={28} r={5} fill="url(#gi-glow)" />
          </g>
          <text x={10} y={20} className="gi-label">LEFT</text>
        </>
      )}
      {kind === 'palm-bloom' && (
        <>
          <g className="anim-push">
            <Hand x={100} y={95} fingers={OPEN} spread={4} />
          </g>
          <g className="anim-bloom" style={{ transformOrigin: '100px 50px' }}>
            {[0, 60, 120, 180, 240, 300].map((a) => (
              <ellipse key={a} cx={100} cy={42} rx={6} ry={11} transform={`rotate(${a} 100 50)`} className="gi-petal" />
            ))}
            <circle cx={100} cy={50} r={4} fill="#f3c969" />
          </g>
          <circle cx={100} cy={50} r={26} className="gi-ring anim-ring" />
          <text x={150} y={20} className="gi-label">RIGHT</text>
        </>
      )}
      {kind === 'stroke' && (
        <>
          <Hand x={130} y={98} fingers={OPEN} />
          <circle cx={130} cy={55} r={12} className="gi-petal" />
          <g className="anim-sweep">
            <Hand x={70} y={70} fingers={OPEN} left rotate={-80} scale={0.8} />
          </g>
        </>
      )}
      {kind === 'clap' && (
        <>
          <g className="anim-clap-l">
            <Hand x={60} y={80} fingers={OPEN} left rotate={20} />
          </g>
          <g className="anim-clap-r">
            <Hand x={140} y={80} fingers={OPEN} rotate={-20} />
          </g>
          <g className="anim-burst">
            {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
              <line key={a} x1={100} y1={38} x2={100} y2={28} transform={`rotate(${a} 100 48)`} className="gi-ray" />
            ))}
          </g>
        </>
      )}
      {kind === 'snap' && (
        <>
          <Hand x={100} y={92} fingers={[false, true, false, false, false]} snap />
          <g className="anim-burst">
            <path d="M128 40 q8 6 0 14 M136 34 q12 12 0 26" className="motion-path" />
            <path d="M72 40 q-8 6 0 14 M64 34 q-12 12 0 26" className="motion-path" />
          </g>
          <text x={150} y={120} className="gi-label">SNAP!</text>
        </>
      )}
      {kind === 'flick' && (
        <>
          <g className="anim-swap-a">
            <Hand x={100} y={92} fingers={[false, false, false, false, false]} />
          </g>
          <g className="anim-swap-b">
            <Hand x={100} y={92} fingers={OPEN} spread={12} />
            <path d="M128 40 q8 6 0 14 M136 34 q12 12 0 26" className="motion-path" />
            <path d="M72 40 q-8 6 0 14 M64 34 q-12 12 0 26" className="motion-path" />
          </g>
          <text x={150} y={120} className="gi-label">FLICK!</text>
        </>
      )}
      {kind === 'spread' && (
        <>
          <Hand x={100} y={98} fingers={OPEN} spread={14} />
          {[
            [62, 30],
            [100, 14],
            [140, 28],
          ].map(([x, y], i) => (
            <g key={i} className="anim-float" style={{ animationDelay: `${i * 0.4}s` }}>
              <path d={`M${x} ${y} q-9 -8 -10 2 q4 6 10 0 q9 -8 10 2 q-4 6 -10 0`} className="gi-petal" />
            </g>
          ))}
        </>
      )}
      {kind === 'pinch' && (
        <>
          <Hand x={100} y={98} fingers={[false, false, true, true, true]} pinch />
          <circle cx={88} cy={56} r={12} fill="url(#gi-glow)" className="anim-pulse" />
        </>
      )}
      {kind === 'portal' && (
        <>
          <g className="anim-apart-l">
            <Hand x={70} y={80} fingers={OPEN} left rotate={70} scale={0.85} />
          </g>
          <g className="anim-apart-r">
            <Hand x={130} y={80} fingers={OPEN} rotate={-70} scale={0.85} />
          </g>
          <circle cx={100} cy={70} r={20} className="gi-ring anim-grow" style={{ transformOrigin: '100px 70px' }} />
        </>
      )}
      {kind === 'heart' && (
        <>
          <path d="M100 108 C60 82 58 42 80 38 C92 36 98 46 100 52 C102 46 108 36 120 38 C142 42 140 82 100 108Z" className="gi-heart anim-pulse" />
          <Hand x={58} y={78} fingers={[true, true, false, false, false]} left rotate={30} scale={0.75} />
          <Hand x={142} y={78} fingers={[true, true, false, false, false]} rotate={-30} scale={0.75} />
        </>
      )}
      {kind === 'fingers' && (
        <>
          <Hand x={55} y={98} fingers={THREE} left scale={0.9} />
          <text x={42} y={20} className="gi-label">1–5</text>
          <Hand x={148} y={98} fingers={OPEN} scale={0.9} />
          <path d="M148 50 q-8 -12 0 -26 q8 14 0 26Z" className="gi-flame anim-flicker" />
        </>
      )}
      {kind === 'grab' && (
        <>
          <path d="M80 30 l12 14 -12 28 -12 -28Z" className="gi-gem anim-float" />
          <Hand x={120} y={98} fingers={[false, false, true, true, true]} pinch />
          <path d="M140 40 q20 -10 40 6" className="motion-path" markerEnd="url(#gi-arrow)" />
        </>
      )}
      {kind === 'raise' && (
        <>
          <circle cx={100} cy={82} r={16} className="gi-head" />
          <g className="anim-raise">
            <Hand x={58} y={52} fingers={OPEN} left scale={0.75} />
            <Hand x={142} y={52} fingers={OPEN} scale={0.75} />
          </g>
          <line x1={58} y1={120} x2={58} y2={100} className="motion-path" markerEnd="url(#gi-arrow)" />
          <line x1={142} y1={120} x2={142} y2={100} className="motion-path" markerEnd="url(#gi-arrow)" />
        </>
      )}
    </svg>
  );
}
