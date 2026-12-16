"""Builds a fake-webcam Y4M that performs the whole Enchanted Flower Ritual with
MediaPipe's public test photos (see make_feeds.py), so the real app, models and
gesture code can be driven end to end without a person:

  0-5 s    left pointing hand draws circles            -> wand
  5-8 s    right open palm appears and holds            -> closed bud
  8-11 s   right hand leaves; left hand, pointing sideways, sweeps across -> transform
  11-16 s  left hand points at the flower and rocks (twirl) -> bloom
  16-18 s  no hands (clap sound effect plays)
  18-22 s  both palms apart, then together and held   -> tiara
  22-30 s  head and shoulders only (tiara forms on the head)

usage: python3 -I scripts/e2e/make_ritual_feed.py <image_dir> <out.y4m> [palms.y4m]

The optional second output loops only the two-palm gesture (6 s).
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter, ImageOps

W, H, FPS = 960, 540, 30
src = Path(sys.argv[1])
out = Path(sys.argv[2])


def load(name):
    return Image.open(src / name).convert("RGB")


def background():
    y = np.linspace(0, 1, H)[:, None]
    x = np.linspace(0, 1, W)[None, :]
    base = 200 + 25 * (1 - y) - 10 * x
    return Image.fromarray(np.stack([base, base - 6, base - 14], -1).clip(0, 255).astype(np.uint8))


def hand_cutout(img, box, height):
    crop = img.crop(box)
    s = height / crop.size[1]
    crop = crop.resize((int(crop.size[0] * s), int(crop.size[1] * s)), Image.LANCZOS)
    arr = np.asarray(crop).astype(np.float32)
    mask = (((arr[..., 0] - arr[..., 2]) > 18) | (arr.mean(-1) < 150)).astype(np.uint8) * 255
    crop.putalpha(Image.fromarray(mask).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(2)))
    return crop


def paste(frame, cut, cx, cy, scale=1.0, rot=0.0):
    c = cut
    if scale != 1.0:
        c = c.resize((max(1, int(c.size[0] * scale)), max(1, int(c.size[1] * scale))), Image.LANCZOS)
    if rot:
        c = c.rotate(rot, resample=Image.BICUBIC, expand=True)
    frame.paste(c, (int(cx - c.size[0] / 2), int(cy - c.size[1] / 2)), c)


pointing = load("pointing_up.jpg")
hands2 = load("left_hands.jpg")
point_left = ImageOps.mirror(hand_cutout(pointing, (40, 0, 330, 376), 300))
handA = hand_cutout(hands2, (40, 0, 350, 382), 300)  # reads as a left hand
handB_right = ImageOps.mirror(hand_cutout(hands2.rotate(180), (0, 0, 345, 382), 300))  # reads as a right hand

portrait = load("portrait.jpg")
bust = portrait.crop((0, 0, portrait.size[0], int(portrait.size[1] * 0.5)))
bw = int(bust.size[0] * (H * 0.5) / bust.size[1])
bust = bust.resize((bw, int(H * 0.5)), Image.LANCZOS)


def base():
    fr = background()
    fr.paste(bust, (int(W / 2 - bw / 2), 0))
    return fr


frames = []
sec = lambda s: int(s * FPS)
# A: circles (2 s per turn)
for k in range(sec(5)):
    a = 2 * math.pi * k / sec(2)
    fr = base()
    paste(fr, point_left, W * 0.28 + math.cos(a) * 90, H * 0.62 + math.sin(a) * 90, 0.8)
    frames.append(fr)
# B: right palm held (left hand resting low, pointing)
FLOWER_HAND = (W * 0.72, H * 0.66)
for k in range(sec(3)):
    fr = base()
    paste(fr, point_left, W * 0.16, H * 0.72, 0.75)
    paste(fr, handB_right, *FLOWER_HAND, 0.95)
    frames.append(fr)
# C: sweep: the left hand, pointing toward the flower side, slides across at flower height (twice)
for k in range(sec(3)):
    u = (k % sec(1.5)) / sec(1.5)
    fr = base()
    paste(fr, point_left, W * (0.05 + 0.6 * u), H * 0.42, 0.8, rot=-90)
    frames.append(fr)
# D: twirl: pointing at the flower, rocking +-35 degrees at 1 Hz
for k in range(sec(5)):
    fr = base()
    paste(fr, point_left, W * 0.42, H * 0.42, 0.8, rot=-90 + 35 * math.sin(2 * math.pi * k / FPS))
    frames.append(fr)
# (no hands)
for k in range(sec(2)):
    frames.append(base())
# E: palms apart, then together, held
for k in range(sec(4)):
    p = 0 if k < sec(1) else min((k - sec(1)) / 9, 1)
    half = 300 * (1 - p) + 40
    fr = base()
    paste(fr, handA, W / 2 - half, H * 0.72, 0.85)
    paste(fr, handB_right, W / 2 + half, H * 0.72, 0.85)
    frames.append(fr)
for k in range(sec(8)):
    frames.append(base())

def write(path, frames):
    with open(path, "wb") as f:
        f.write(f"YUV4MPEG2 W{W} H{H} F{FPS}:1 Ip A1:1 C420jpeg\n".encode())
        for fr in frames:
            ycc = np.asarray(fr.convert("YCbCr"))
            f.write(b"FRAME\n")
            f.write(ycc[..., 0].tobytes())
            for ch in (1, 2):
                f.write(np.asarray(Image.fromarray(ycc[..., ch]).resize((W // 2, H // 2), Image.BILINEAR)).tobytes())
    print("wrote", path, len(frames), "frames")


write(out, frames)

if len(sys.argv) > 3:
    # palms only: apart 1.5 s, together over 0.5 s, held 2 s, then no hands 2 s
    pf = []
    for k in range(sec(6)):
        p = 0 if k < sec(1.5) else min((k - sec(1.5)) / sec(0.5), 1)
        fr = base()
        if k < sec(4):
            half = 300 * (1 - p) + 62
            paste(fr, handA, W / 2 - half, H * 0.72, 0.85)
            paste(fr, handB_right, W / 2 + half, H * 0.72, 0.85)
        pf.append(fr)
    write(Path(sys.argv[3]), pf)
