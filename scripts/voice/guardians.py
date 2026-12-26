"""
Records the Element Magic guardians' speaking voices: one short audio file per line
in src/audio/guardian-lines.json (PYRATHOS, NERATHYS, AURELIA, KAELUM, NIVARA).

Same offline setup as Pip's voice (scripts/voice/generate.py: the open Kokoro
model, Apache-2.0, no API key or paid service; ffmpeg with rubberband on PATH):

    .voice-venv/bin/python scripts/voice/guardians.py --models <folder with kokoro-v1.0.onnx and voices-v1.0.bin>

Writes public/voice/guardians/<guardian>-<line>.mp3 and manifest.json ({key: ms}).
Only lines whose text or voice changed are re-recorded (--force: all of them).
Pip's recordings (public/voice/*.mp3) are not touched.

Each guardian has its own voice: a blend of Kokoro voices, a speed, a pitch
(formants kept, so it stays a voice, not a cartoon) and a room ("fx"):
  hall   PYRATHOS: deep and ancient, a long warm echo like a volcano's throat
  deep   NERATHYS: deep and calm, a slow chorus like a voice under water
  grove  AURELIA: gentle and warm, a soft woodland air around her
  rough  KAELUM: deep and commanding, a growl of soft clipping, a short slap back
  ether  NIVARA: soft and ethereal, a shimmer of high echoes
"""
import argparse, hashlib, json, os, subprocess, sys, tempfile
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
LINES = os.path.join(ROOT, 'src', 'audio', 'guardian-lines.json')
OUT = os.path.join(ROOT, 'public', 'voice', 'guardians')

FX = {
    'hall': "lowshelf=f=160:g=4,highshelf=f=6000:g=-3,aecho=0.8:0.55:60|130|260:0.28|0.18|0.1",
    'deep': "lowshelf=f=150:g=3,highshelf=f=5000:g=-4,chorus=0.6:0.85:45|62:0.28|0.22:0.25|0.32:1.6|2.1,aecho=0.8:0.6:90|210:0.22|0.12",
    'grove': "lowshelf=f=220:g=1.5,highshelf=f=7500:g=-1,aecho=0.85:0.5:45|85|140:0.16|0.11|0.06",
    'rough': "lowshelf=f=140:g=4,volume=4dB,asoftclip=type=tanh,highshelf=f=5500:g=-2,aecho=0.85:0.5:35|75:0.2|0.1",
    'ether': "highpass=f=140,highshelf=f=8000:g=1,chorus=0.7:0.9:40|55:0.25|0.2:0.4|0.5:2.5|3,aecho=0.85:0.6:70|140|280:0.2|0.14|0.09",
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--models', required=True)
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--out', default=OUT)
    args = ap.parse_args()
    data = json.load(open(LINES, encoding='utf-8'))
    os.makedirs(args.out, exist_ok=True)
    man_path = os.path.join(args.out, 'manifest.json')
    old = json.load(open(man_path)) if os.path.exists(man_path) else {}
    stamps_path = os.path.join(ROOT, 'scripts', 'voice', 'guardian-stamps.json')
    stamps = json.load(open(stamps_path)) if os.path.exists(stamps_path) else {}
    k = Kokoro(os.path.join(args.models, 'kokoro-v1.0.onnx'), os.path.join(args.models, 'voices-v1.0.bin'))
    manifest = {}
    with tempfile.TemporaryDirectory() as tmp:
        for gid, g in data.items():
            v = g['voice']
            style = sum(k.get_voice_style(name) * w for name, w in v['blend'].items())
            for slot, text in g['lines'].items():
                key = f'{gid}-{slot}'
                dst = os.path.join(args.out, key + '.mp3')
                stamp = hashlib.sha1(json.dumps([text, v], sort_keys=True).encode()).hexdigest()[:12]
                if not args.force and stamps.get(key) == stamp and key in old and os.path.exists(dst):
                    manifest[key] = old[key]
                    continue
                samples, sr = k.create(text, voice=style, speed=v['speed'], lang=v['lang'])
                samples = trim(np.asarray(samples, dtype=np.float32), sr)
                # a little silence after, so the room's echo can ring out
                samples = np.concatenate([samples, np.zeros(int(0.35 * sr), dtype=np.float32)])
                wav = os.path.join(tmp, 'a.wav')
                sf.write(wav, samples, sr)
                af = f"rubberband=pitch={v['pitch']}:formant=preserved:transients=smooth,highpass=f=60," \
                     f"{FX[v['fx']]},acompressor=threshold=-20dB:ratio=2.5:attack=15:release=220," \
                     f"volume=11dB,alimiter=limit=0.9"
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-af', af, '-ac', '1', '-ar', '24000',
                                '-codec:a', 'libmp3lame', '-b:a', '64k', dst], check=True)
                manifest[key] = int(round(len(samples) / sr * 1000))
                stamps[key] = stamp
                print(f'  {key}: {text}', flush=True)
    # recordings of lines that no longer exist
    for key in old:
        if key not in manifest:
            try:
                os.remove(os.path.join(args.out, key + '.mp3'))
            except FileNotFoundError:
                pass
            stamps.pop(key, None)
    json.dump(dict(sorted(manifest.items())), open(man_path, 'w'), separators=(',', ':'))
    json.dump(dict(sorted(stamps.items())), open(stamps_path, 'w'), separators=(',', ':'))
    print('done', len(manifest), 'guardian recordings')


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
