// Copies the MediaPipe WASM runtime into /public and downloads the vision
// models once, so the app runs from local files (no CDN needed at runtime).
// Also bakes the guardians' bodies once (public/bodies), so a guardian's first
// appearance does not wait for its body to be meshed in the browser.
import { copyFile, mkdir, readdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const wasmSrc = join(root, 'node_modules/@mediapipe/tasks-vision/wasm');
const wasmDst = join(root, 'public/mediapipe/wasm');
const modelDst = join(root, 'public/models');

const MODELS = {
  'hand_landmarker.task':
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task',
  'pose_landmarker_lite.task':
    'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task',
  'selfie_segmenter.tflite':
    'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
  'face_landmarker.task':
    'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task',
};

async function copyWasm() {
  if (!existsSync(wasmSrc)) {
    throw new Error('MediaPipe is not installed. Run `npm install` first.');
  }
  await mkdir(wasmDst, { recursive: true });
  for (const file of await readdir(wasmSrc)) {
    const src = join(wasmSrc, file);
    const dst = join(wasmDst, file);
    const [a, b] = await Promise.all([stat(src), stat(dst).catch(() => null)]);
    if (!b || b.size !== a.size) await copyFile(src, dst);
  }
}

async function downloadModels() {
  await mkdir(modelDst, { recursive: true });
  for (const [name, url] of Object.entries(MODELS)) {
    const dst = join(modelDst, name);
    if (existsSync(dst) && (await stat(dst)).size > 1000) continue;
    process.stdout.write(`[enchanté] downloading ${name} … `);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await writeFile(dst, Buffer.from(await res.arrayBuffer()));
      console.log('done');
    } catch (err) {
      // Not fatal: the app falls back to loading the model from Google's CDN.
      console.log(`failed (${err.message}). The app will use the CDN instead.`);
    }
  }
}

// three.js decoders for compressed glTF models (Draco) and KTX2 textures (Basis);
// the browser fetches them only when a model needs them
async function copyThreeDecoders() {
  const libs = join(root, 'node_modules/three/examples/jsm/libs');
  const sets = [
    [join(libs, 'draco/gltf'), join(root, 'public/three/draco'), ['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js']],
    [join(libs, 'basis'), join(root, 'public/three/basis'), ['basis_transcoder.js', 'basis_transcoder.wasm']],
  ];
  for (const [src, dst, files] of sets) {
    await mkdir(dst, { recursive: true });
    for (const f of files) {
      const [a, b] = await Promise.all([stat(join(src, f)), stat(join(dst, f)).catch(() => null)]);
      if (!b || b.size !== a.size) await copyFile(join(src, f), join(dst, f));
    }
  }
}

// The guardians' bodies (src/world/creatures/bakedBodies.ts): meshed here once, in
// Node, instead of in every browser on its first visit. Skipped when nothing the
// bodies are made from has changed since the last bake (a fingerprint of the
// creature code); ENCHANTE_BAKE=0 skips it altogether. Never fatal: a body that is
// not baked is simply built in the browser, as before.
async function filesUnder(p, out = []) {
  const s = await stat(p).catch(() => null);
  if (!s) return out;
  if (s.isFile()) out.push(p);
  else for (const f of (await readdir(p)).sort()) await filesUnder(join(p, f), out);
  return out;
}
async function bakeBodies() {
  if (process.env.ENCHANTE_BAKE === '0') return;
  const dir = join(root, 'public/bodies');
  const viteNode = join(root, 'node_modules/vite-node/vite-node.mjs');
  if (!existsSync(viteNode)) return;
  const h = createHash('sha1');
  const sources = [...(await filesUnder(join(root, 'src/world/creatures'))), join(root, 'src/world/Kingdom.ts'), join(root, 'scripts/bake-bodies.ts')];
  for (const f of sources) h.update(relative(root, f).replace(/\\/g, '/')).update(await readFile(f));
  const fingerprint = h.digest('hex');
  const stamp = join(dir, 'source.hash');
  if (existsSync(join(dir, 'index.json')) && existsSync(stamp) && (await readFile(stamp, 'utf8')) === fingerprint) return;
  console.log('[enchanté] preparing the guardians’ bodies (only after the creature code changed; under a minute) …');
  const t0 = Date.now();
  await mkdir(dir, { recursive: true });
  const tiers = [0, 1, 2];
  const bake = (tier) =>
    new Promise((resolve) => {
      const p = spawn(process.execPath, [viteNode, 'scripts/bake-bodies.ts', String(tier)], { cwd: root, stdio: ['ignore', 'inherit', 'inherit'] });
      p.on('exit', (code) => resolve(code === 0));
      p.on('error', () => resolve(false));
    });
  const ok = await Promise.all(tiers.map(bake));
  if (!ok.every(Boolean)) {
    console.log('[enchanté] some bodies could not be baked: those guardians are built in the browser instead');
    return;
  }
  // the manifest the app reads: every tier's bodies; bodies no guardian needs any more are dropped
  let version = 0;
  const keys = new Set();
  for (const t of tiers) {
    const j = JSON.parse(await readFile(join(dir, `bodies-${t}.json`), 'utf8'));
    version = j.version;
    for (const k of j.keys) keys.add(k);
  }
  const names = new Set([...keys].map((k) => `${version}-${k.replace(/:/g, '-')}.bin`));
  let dropped = 0;
  for (const f of await readdir(dir))
    if ((f.endsWith('.bin') || f.endsWith('.tmp')) && !names.has(f)) {
      await unlink(join(dir, f));
      dropped++;
    }
  await writeFile(join(dir, 'index.json'), JSON.stringify({ version, keys: [...keys] }));
  await writeFile(stamp, fingerprint);
  console.log(`[enchanté] the guardians’ bodies are ready: ${keys.size} bodies in ${Math.round((Date.now() - t0) / 1000)} s${dropped ? ` (${dropped} outdated removed)` : ''}`);
}

await copyWasm();
await copyThreeDecoders();
await downloadModels();
await bakeBodies();
