// Copies the MediaPipe WASM runtime into /public and downloads the vision
// models once, so the app runs from local files (no CDN needed at runtime).
import { copyFile, mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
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

await copyWasm();
await copyThreeDecoders();
await downloadModels();
