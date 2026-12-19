"""
Records Pip's voice: one short audio file per sentence in lines.json.

Runs fully offline with the open Kokoro neural speech model (Apache-2.0),
so there is no API key or paid service anywhere. Setup, once:

    python3 -m venv .voice-venv
    .voice-venv/bin/pip install kokoro-onnx soundfile numpy
    # model files (about 350 MB, kept out of the repository):
    curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
    curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin

Then, after `npx vite-node scripts/voice/extract-lines.ts`:

    .voice-venv/bin/python scripts/voice/generate.py --models <folder with the two files>

Only sentences without a recording are made (change a line and only that line
is re-recorded). --force re-records everything, for example after tuning the
voice below. Writes public/voice/<key>.mp3 and public/voice/manifest.json
({key: milliseconds}); recordings no longer in lines.json are deleted.

Pip's voice: mature, elegant and a little dramatic. A British voice blended with
a warm one (Kokoro bf_emma + af_heart + bf_isabella, en-gb), unhurried, with no
pitch lift (formants kept,
so it stays human, not a cartoon), with a soft top end and a faint shimmering halo
(short early reflections). Each emotion only nudges the blend, speed and lift
(STYLES), so she always sounds like the same gentle person.
"""
import argparse, json, os, subprocess, sys, tempfile
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'voice')

# voice blend (Kokoro voice: weight), speaking speed, pitch lift, gain in dB
STYLES = {
    'warm':      dict(blend={'bf_emma': 0.5, 'af_heart': 0.3, 'bf_isabella': 0.2}, speed=0.88, pitch=1.0, gain=0),
    'happy':     dict(blend={'bf_emma': 0.5, 'af_heart': 0.35, 'bf_isabella': 0.15}, speed=0.9, pitch=1.01, gain=0),
    'excited':   dict(blend={'bf_emma': 0.45, 'af_heart': 0.35, 'bf_isabella': 0.2}, speed=0.93, pitch=1.02, gain=0.5),
    'surprised': dict(blend={'bf_emma': 0.45, 'bf_isabella': 0.35, 'af_heart': 0.2}, speed=0.92, pitch=1.01, gain=0.5),
    'mischief':  dict(blend={'bf_emma': 0.5, 'bf_isabella': 0.3, 'af_heart': 0.2}, speed=0.88, pitch=1.0, gain=0),
    'whisper':   dict(blend={'bf_emma': 0.55, 'af_nicole': 0.45}, speed=0.85, pitch=1.0, gain=-2),
    'encourage': dict(blend={'bf_emma': 0.5, 'af_heart': 0.3, 'bf_isabella': 0.2}, speed=0.87, pitch=1.0, gain=0),
    'guide':     dict(blend={'bf_emma': 0.55, 'af_heart': 0.3, 'bf_isabella': 0.15}, speed=0.87, pitch=1.0, gain=0),
    'fail':      dict(blend={'bf_emma': 0.5, 'af_heart': 0.3, 'bf_isabella': 0.2}, speed=0.9, pitch=1.0, gain=0),
}



def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--models', required=True)
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--only', help='comma-separated keys')
    ap.add_argument('--out', default=OUT)
    ap.add_argument('--lines', default=os.path.join(ROOT, 'scripts', 'voice', 'lines.json'))
    args = ap.parse_args()
    lines = json.load(open(args.lines))
    if args.only:
        keep = set(args.only.split(','))
        lines = [l for l in lines if l['key'] in keep]
    os.makedirs(args.out, exist_ok=True)
    man_path = os.path.join(args.out, 'manifest.json')
    manifest = json.load(open(man_path)) if os.path.exists(man_path) and not args.only else {}
    k = Kokoro(os.path.join(args.models, 'kokoro-v1.0.onnx'), os.path.join(args.models, 'voices-v1.0.bin'))
    blends = {}

    def voice(style):
        if style not in blends:
            b = STYLES[style]['blend']
            blends[style] = sum(k.get_voice_style(v) * w for v, w in b.items())
        return blends[style]

    # a recording made by an interrupted run: keep it, just measure it
    for l in lines:
        f = os.path.join(args.out, l['key'] + '.mp3')
        if l['key'] not in manifest and os.path.exists(f) and not args.force:
            d = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout.strip()
            if d:
                manifest[l['key']] = int(round(float(d) * 1000))
    todo = [l for l in lines if args.force or l['key'] not in manifest or not os.path.exists(os.path.join(args.out, l['key'] + '.mp3'))]
    # Pip's own lines first, the spells' instructions after
    todo.sort(key=lambda l: (l.get('from') != 'pool', l['key']))
    print(f"{len(lines)} sentences, {len(todo)} to record", flush=True)
    with tempfile.TemporaryDirectory() as tmp:
        for i, l in enumerate(todo):
            st = STYLES[l['style']]
            samples, sr = k.create(l['tts'], voice=voice(l['style']), speed=st['speed'], lang='en-gb')
            samples = trim(np.asarray(samples, dtype=np.float32), sr)
            wav = os.path.join(tmp, 'a.wav')
            sf.write(wav, samples, sr)
            dst = os.path.join(args.out, l['key'] + '.mp3')
            # a slight lift (formants kept), soft warm EQ, gentle compression and a
            # faint shimmer (short early reflections): soft and angelic, still human
            af = f"rubberband=pitch={st['pitch']}:formant=preserved:transients=smooth," \
                 f"highpass=f=90,lowshelf=f=220:g=1,highshelf=f=7000:g=-1.5,lowpass=f=11000," \
                 f"acompressor=threshold=-22dB:ratio=2:attack=20:release=200," \
                 f"aecho=0.85:0.5:38|61|97:0.16|0.11|0.07,volume={st['gain'] + 11.5}dB,alimiter=limit=0.9"
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-af', af, '-ac', '1', '-ar', '24000',
                            '-codec:a', 'libmp3lame', '-b:a', '56k', dst], check=True)
            manifest[l['key']] = int(round(len(samples) / sr * 1000))
            if i % 25 == 0:
                print(f"  {i}/{len(todo)} {l['style']}: {l['text'][:60]}", flush=True)
                json.dump(dict(sorted(manifest.items())), open(man_path, 'w'), separators=(',', ':'))
    if not args.only:
        keys = {l['key'] for l in lines}
        for key in list(manifest):
            if key not in keys:
                manifest.pop(key)
                try:
                    os.remove(os.path.join(args.out, key + '.mp3'))
                except FileNotFoundError:
                    pass
    json.dump(dict(sorted(manifest.items())), open(man_path, 'w'), separators=(',', ':'))
    print('done', len(manifest), 'recordings')


def trim(x, sr):
    """cut silence before and after, keeping a short natural edge, and normalise"""
    env = np.abs(x)
    thr = max(env.max() * 0.02, 1e-4)
    idx = np.where(env > thr)[0]
    if len(idx):
        a = max(0, idx[0] - int(0.03 * sr))
        b = min(len(x), idx[-1] + int(0.08 * sr))
        x = x[a:b]
    rms = np.sqrt(np.mean(x ** 2)) or 1
    x = x * min(0.12 / rms, 0.95 / (np.abs(x).max() or 1))
    fade = int(0.008 * sr)
    if len(x) > 2 * fade:
        x[:fade] *= np.linspace(0, 1, fade)
        x[-fade:] *= np.linspace(1, 0, fade)
    return x


if __name__ == '__main__':
    sys.exit(main())
