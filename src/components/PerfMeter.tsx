import { useEffect, useState } from 'react';
import type { ShowEngine } from '../show/ShowEngine';
import { useShow } from './useShow';

type Snap = ReturnType<ShowEngine['perfSnapshot']>;

/**
 * On-stage performance meter (key P, or Settings). It polls the engine twice
 * a second, so it never re-renders React at frame rate. Every number is
 * measured on this device.
 */
function fmtTris(n: number) {
  return n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : `${n}`;
}

export function PerfMeter({ engine }: { engine: ShowEngine }) {
  const on = useShow(engine, (s) => s.perfHud && s.phase === 'running');
  const [snap, setSnap] = useState<Snap | null>(null);
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => setSnap(engine.perfSnapshot()), 500);
    return () => window.clearInterval(id);
  }, [engine, on]);
  if (!on || !snap) return null;
  const tone = snap.fps >= 50 ? 'good' : snap.fps >= 30 ? 'ok' : 'bad';
  return (
    <div className="perf-meter" role="status" aria-label="Performance meter">
      <div className={`perf-fps perf-${tone}`}>
        {snap.fps} <small>fps</small>
      </div>
      <dl>
        <dt>frame</dt>
        <dd>
          {snap.frameMs} ms avg · p95 {snap.frameP95} · worst {snap.worstMs}
        </dd>
        <dt>spikes</dt>
        <dd className={snap.spikes > 2 ? 'perf-warn' : undefined}>{snap.spikes} over 50 ms (last 2 s)</dd>
        <dt>vision</dt>
        <dd>
          {snap.visionFps} fps · {snap.delegate} · {snap.visionMode}
        </dd>
        <dt>models</dt>
        <dd>
          hands {snap.handsMs} · pose {snap.poseMs} · seg {snap.segMs} · face {snap.faceMs} ms
        </dd>
        <dt>draw</dt>
        <dd>
          logic {snap.logicMs} · render {snap.renderMs} ms
        </dd>
        <dt>canvas</dt>
        <dd>
          {snap.canvas} @{snap.dpr}x · {snap.quality}{snap.renderScale < 1 ? ` · ${Math.round(snap.renderScale * 100)}%` : ''}{snap.pacing === 'capped' ? ' · 30 fps cap (power saving)' : ''}
        </dd>
        <dt>particles</dt>
        <dd>{snap.particles}</dd>
        <dt>GPU</dt>
        <dd>{snap.gl ? `${snap.gl.calls} draws · ${fmtTris(snap.gl.triangles)} tris · ${snap.gl.programs} shaders` : '3D layer not loaded'}</dd>
        {snap.gl && (
          <>
            <dt>GPU mem</dt>
            <dd>
              {snap.gl.geometries} geometries · {snap.gl.textures} textures
            </dd>
          </>
        )}
        {snap.transition && (
          <>
            <dt>switch</dt>
            <dd>
              → {snap.transition.to}: {snap.transition.totalMs} ms (enter {snap.transition.enterMs} · first frame {snap.transition.firstFrameMs})
            </dd>
          </>
        )}
        {snap.loads.map((l) => (
          <span key={`${l.name}${l.at}`} style={{ display: 'contents' }}>
            <dt>loaded</dt>
            <dd>
              {l.name}: {l.ms} ms
            </dd>
          </span>
        ))}
        {snap.heapMB !== null && (
          <>
            <dt>JS heap</dt>
            <dd>{snap.heapMB} MB</dd>
          </>
        )}
      </dl>
    </div>
  );
}
