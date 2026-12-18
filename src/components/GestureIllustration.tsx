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
      {kind === 'ghost' && (
        <>
          {/* a face turning away and back */}
          <g className="anim-sweep" style={{ transformOrigin: '70px 66px' }}>
            <ellipse cx={70} cy={64} rx={24} ry={30} className="gi-petal" />
            <circle cx={62} cy={58} r={3} fill="#f3c969" />
            <circle cx={78} cy={58} r={3} fill="#f3c969" />
            <path d="M62 76 Q70 82 78 76" className="motion-path" />
          </g>
          <path d="M40 112 Q70 124 100 112" className="motion-path" markerEnd="url(#gi-arrow)" />
          {/* the little ghost */}
          <g className="anim-ring" style={{ transformOrigin: '150px 60px' }}>
            <circle cx={150} cy={58} r={30} fill="url(#gi-glow)" />
            <path d="M134 70 V52 a16 16 0 0 1 32 0 V70 l-5.3 -5 -5.3 5 -5.4 -5 -5.3 5 -5.4 -5 Z" fill="rgba(255,255,255,0.85)" />
            <circle cx={144} cy={53} r={2.6} fill="#2a2240" />
            <circle cx={156} cy={53} r={2.6} fill="#2a2240" />
          </g>
          <text x={8} y={20} className="gi-label">TURN AROUND</text>
          <text x={128} y={118} className="gi-label">BOO!</text>
        </>
      )}
      {kind === 'hat' && (
        <>
          <Hand x={150} y={104} fingers={OPEN} scale={0.75} />
          {/* upside-down top hat over the palm */}
          <ellipse cx={150} cy={44} rx={26} ry={6} className="gi-petal" />
          <path d="M136 44 L138 66 Q150 70 162 66 L164 44" className="gi-petal" />
          <g className="anim-sweep">
            <line x1={36} y1={96} x2={78} y2={54} className="gi-wand" />
            <circle cx={78} cy={54} r={5} fill="url(#gi-glow)" />
          </g>
          <g className="anim-ring" style={{ transformOrigin: '150px 30px' }}>
            <circle cx={150} cy={28} r={8} fill="url(#gi-glow)" />
          </g>
          <text x={10} y={20} className="gi-label">SWING</text>
        </>
      )}
      {kind === 'seed' && (
        <>
          {/* upper hand, palm DOWN */}
          <g className="anim-clap-l">
            <path d="M58 34 Q100 22 142 34 L150 38 Q100 30 52 40 Z" className="gi-petal" style={{ fill: 'rgba(243,201,105,0.16)' }} />
            <path d="M58 38 Q100 28 146 36" className="motion-path" />
          </g>
          {/* the seed */}
          <g className="anim-ring" style={{ transformOrigin: '100px 64px' }}>
            <circle cx={100} cy={64} r={16} fill="url(#gi-glow)" />
            <ellipse cx={100} cy={64} rx={4} ry={5.5} fill="#e9d27a" />
          </g>
          {/* lower hand, palm UP */}
          <g className="anim-clap-r">
            <path d="M52 96 Q100 108 148 96 L150 92 Q100 100 54 90 Z" className="gi-petal" style={{ fill: 'rgba(243,201,105,0.16)' }} />
            <path d="M56 92 Q100 102 146 94" className="motion-path" />
          </g>
          <text x={8} y={30} className="gi-label">PALM DOWN</text>
          <text x={8} y={118} className="gi-label">PALM UP</text>
        </>
      )}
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
      {kind === 'palm' && (
        <>
          <Hand x={100} y={95} fingers={OPEN} spread={4} />
          <g className="anim-ring" style={{ transformOrigin: '100px 40px' }}>
            {/* a closed bud */}
            <path d="M100 26 C90 34 91 48 100 52 C109 48 110 34 100 26Z" className="gi-petal" />
            <path d="M93 46 Q100 56 107 46" className="motion-path" />
          </g>
          <text x={150} y={20} className="gi-label">RIGHT</text>
        </>
      )}
      {kind === 'stroke' && (
        <>
          <Hand x={150} y={100} fingers={OPEN} scale={0.8} />
          <path d="M150 50 C143 56 143 66 150 69 C157 66 157 56 150 50Z" className="gi-petal" />
          <g className="anim-sweep">
            <line x1={40} y1={92} x2={78} y2={52} className="gi-wand" />
            <circle cx={78} cy={52} r={5} fill="url(#gi-glow)" />
          </g>
          <path d="M60 30 H180" className="motion-path" markerEnd="url(#gi-arrow)" />
          <text x={10} y={20} className="gi-label">WAND</text>
        </>
      )}
      {kind === 'twirl' && (
        <>
          <path d="M150 40 C138 48 138 64 150 68 C162 64 162 48 150 40Z" className="gi-petal" />
          <g className="anim-twirl" style={{ transformOrigin: '70px 96px' }}>
            <line x1={70} y1={96} x2={112} y2={60} className="gi-wand" />
            <circle cx={112} cy={60} r={5} fill="url(#gi-glow)" />
          </g>
          <path d="M98 44 A26 26 0 1 1 126 78" className="motion-path" markerEnd="url(#gi-arrow)" />
          <text x={10} y={20} className="gi-label">TWIRL</text>
        </>
      )}
      {kind === 'palms' && (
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
          <text x={82} y={124} className="gi-label">HOLD</text>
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
      {kind === 'globe' && (
        <>
          <g className="anim-apart-l">
            <Hand x={66} y={84} fingers={OPEN} left rotate={70} scale={0.85} />
          </g>
          <g className="anim-apart-r">
            <Hand x={134} y={84} fingers={OPEN} rotate={-70} scale={0.85} />
          </g>
          <circle cx={100} cy={72} r={22} className="gi-ring anim-grow" style={{ transformOrigin: '100px 72px' }} />
        </>
      )}
      {kind === 'shadow' && (
        <>
          <Hand x={100} y={86} fingers={[false, true, true, false, false]} rotate={0} scale={0.95} />
          <path d="M150 60c6-4 10-14 14-12 2 6-2 14-8 18" className="gi-ring" />
        </>
      )}
      {kind === 'paint' && (
        <>
          <Hand x={92} y={92} fingers={[false, false, false, true, true]} rotate={-15} scale={0.9} />
          <path d="M60 50c20-20 40 10 60-6s30 8 40-4" className="gi-ring anim-grow" />
        </>
      )}
      {kind === 'cup' && (
        <>
          <Hand x={82} y={88} fingers={OPEN} left rotate={60} scale={0.85} />
          <Hand x={118} y={88} fingers={OPEN} rotate={-60} scale={0.85} />
          <circle cx={100} cy={58} r={4} className="gi-ring anim-pulse" />
          <circle cx={88} cy={44} r={3} className="gi-ring anim-pulse" />
          <circle cx={112} cy={40} r={3} className="gi-ring anim-pulse" />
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
      {kind === 'galaxy' && (
        <>
          <Hand x={62} y={82} fingers={OPEN} left rotate={78} scale={0.8} />
          <Hand x={138} y={82} fingers={OPEN} rotate={-78} scale={0.8} />
          <g className="anim-spin" style={{ transformOrigin: '100px 70px' }}>
            <ellipse cx={100} cy={70} rx={20} ry={9} className="gi-ring" />
            <path d="M100 70 q10 -9 19 -2 M100 70 q-10 9 -19 2" className="gi-ring" />
          </g>
          <circle cx={100} cy={70} r={4} className="gi-dot anim-pulse" />
        </>
      )}
      {kind === 'egg' && (
        <>
          <Hand x={78} y={92} fingers={OPEN} left rotate={60} scale={0.8} />
          <Hand x={122} y={92} fingers={OPEN} rotate={-60} scale={0.8} />
          <g className="anim-pulse">
            <path d="M100 38 C112 38 120 56 120 68 C120 80 111 88 100 88 C89 88 80 80 80 68 C80 56 88 38 100 38Z" className="gi-ring" />
            <path d="M88 64 l5 -4 l4 5 l5 -5 l4 4 l5 -3" className="gi-ring" />
          </g>
        </>
      )}
      {kind === 'mirror' && (
        <>
          <Hand x={62} y={96} fingers={OPEN} left scale={0.8} />
          <ellipse cx={136} cy={66} rx={26} ry={36} className="gi-ring" />
          <ellipse cx={136} cy={66} rx={20} ry={30} className="gi-ring anim-pulse" />
          <path d="M126 32 l10 -10 l10 10" className="gi-ring" />
          <path d="M92 66 q14 -10 26 0" className="motion-path" markerEnd="url(#gi-arrow)" />
        </>
      )}
      {kind === 'rose' && (
        <>
          <Hand x={62} y={96} fingers={OPEN} left scale={0.8} />
          <path d="M112 96 V44 a18 18 0 0 1 36 0 V96" className="gi-ring" />
          <ellipse cx={130} cy={97} rx={24} ry={5} className="gi-ring" />
          <path d="M130 70 c-8 -4 -8 -14 0 -16 c8 2 8 12 0 16 Z" className="gi-heart anim-pulse" />
          <path d="M130 70 V92" className="gi-ring" />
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
