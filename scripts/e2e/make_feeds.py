"""Builds Y4M fake-webcam videos from MediaPipe's public test photos.

Chromium can play these as a webcam (--use-file-for-fake-video-capture), so the
real app, real models and real gesture code run end to end without a person.

usage: python3 -I scripts/e2e/make_feeds.py <image_dir> <out_dir>
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

W, H, FPS = 960, 540, 30
src = Path(sys.argv[1])
out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)


def load(name):
    return Image.open(src / name).convert("RGB")


def background():
    # soft wall-like gradient
    y = np.linspace(0, 1, H)[:, None]
    x = np.linspace(0, 1, W)[None, :]
    base = 200 + 25 * (1 - y) - 10 * x
    arr = np.stack([base, base - 6, base - 14], -1).clip(0, 255).astype(np.uint8)
    return Image.fromarray(arr)


def hand_cutout(img, box, height):
    """crop a hand and give it a soft alpha (background removed by brightness)"""
    crop = img.crop(box)
    s = height / crop.size[1]
    crop = crop.resize((int(crop.size[0] * s), int(crop.size[1] * s)), Image.LANCZOS)
    arr = np.asarray(crop).astype(np.float32)
    # the test photos are on near-white/grey walls: skin is darker and redder
    redness = arr[..., 0] - arr[..., 2]
    lum = arr.mean(-1)
    mask = ((redness > 18) | (lum < 150)).astype(np.uint8) * 255
    m = Image.fromarray(mask).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(2))
    crop.putalpha(m)
    return crop


def paste(frame, cut, cx, cy, scale=1.0, mirror=False):
    c = cut
    if mirror:
        c = ImageOps.mirror(c)
    if scale != 1.0:
        c = c.resize((max(1, int(c.size[0] * scale)), max(1, int(c.size[1] * scale))), Image.LANCZOS)
    frame.paste(c, (int(cx - c.size[0] / 2), int(cy - c.size[1] / 2)), c)


def write(name, frames):
    path = out / f"{name}.y4m"
    with open(path, "wb") as f:
        f.write(f"YUV4MPEG2 W{W} H{H} F{FPS}:1 Ip A1:1 C420jpeg\n".encode())
        for fr in frames:
            ycc = np.asarray(fr.convert("YCbCr"))
            f.write(b"FRAME\n")
            f.write(ycc[..., 0].tobytes())
            for ch in (1, 2):
                sub = Image.fromarray(ycc[..., ch]).resize((W // 2, H // 2), Image.BILINEAR)
                f.write(np.asarray(sub).tobytes())
    print("wrote", path, len(frames), "frames")


pointing = load("pointing_up.jpg")
fist = load("fist.jpg")
hands2 = load("left_hands.jpg")  # two open hands
point_cut = hand_cutout(pointing, (40, 0, 330, 376), 300)
fist_cut = hand_cutout(fist, (20, 20, 340, 354), 280)
handA = hand_cutout(hands2, (40, 0, 350, 382), 300)  # left hand in the photo (whole hand + thumb)
handB = hand_cutout(hands2.rotate(180), (0, 0, 345, 382), 300)  # the photo's other (upside-down) hand, turned upright

# --- static frames for each pose / handedness check
for nm, cut in [("static_point", point_cut), ("static_fist", fist_cut), ("static_handA", handA), ("static_handB", handB)]:
    frames = []
    for _ in range(30):
        fr = background()
        paste(fr, cut, W / 2, H / 2)
        frames.append(fr)
    write(nm, frames)
    fr = background()
    paste(fr, ImageOps.mirror(cut), W / 2, H / 2)
    write(nm + "_mirrored", [fr] * 30)

# --- circle: pointing hand moving round a circle (2 s/turn), continuous loop
def circle_feed(mirror, n=60, r=110, scale=0.8):
    frames = []
    for k in range(n):
        a = 2 * math.pi * k / n
        fr = background()
        paste(fr, point_cut, W / 2 + math.cos(a) * r, H / 2 + 60 + math.sin(a) * r, scale, mirror)
        frames.append(fr)
    return frames

write("circle", circle_feed(False))
write("circle_mirrored", circle_feed(True))
write("circle_slow_mirrored", circle_feed(True, n=90, r=140, scale=1.0))

# --- palm push: open hand held, then grows (moves toward camera), then held
def push_feed(cut):
    frames = []
    for k in range(150):
        s = 0.8 if k < 60 else min(0.8 + (k - 60) * 0.006, 1.1)
        fr = background()
        paste(fr, cut, W * 0.62, H / 2 + 30, s)
        frames.append(fr)
    return frames

write("push_A", push_feed(handA))
write("push_B", push_feed(handB))
write("push_A_mirrored", push_feed(ImageOps.mirror(handA)))

# --- independent handedness check from MediaPipe's right_hands.jpg
rh = hand_cutout(load("right_hands.jpg"), (370, 0, 680, 382), 300)
fr = background()
paste(fr, rh, W / 2, H / 2)
write("static_righthand", [fr] * 30)

# --- clap: hands start apart and meet fast in the centre (loop every 1.5 s)
frames = []
for k in range(45):
    p = 0 if k < 25 else min((k - 25) / 6, 1)
    half = 330 * (1 - p) + 38
    fr = background()
    paste(fr, handA, W / 2 - half, H / 2 + 40, 0.75)
    paste(fr, handB, W / 2 + half, H / 2 + 40, 0.75)
    frames.append(fr)
write("clap", frames)
# same clap with the photo's left hands mirrored so the pair reads as left + right
frames = []
for k in range(45):
    p = 0 if k < 25 else min((k - 25) / 6, 1)
    half = 330 * (1 - p) + 38
    fr = background()
    paste(fr, handA, W / 2 - half, H / 2 + 40, 0.75)
    paste(fr, ImageOps.mirror(handB), W / 2 + half, H / 2 + 40, 0.75)
    frames.append(fr)
write("clap_lr", frames)

# --- flick: fist (1 s) then open hand (1 s), loop
frames = []
for k in range(60):
    fr = background()
    paste(fr, fist_cut if k < 30 else handB, W * 0.6, H / 2 + 20, 0.8)
    frames.append(fr)
write("flick", frames)

# --- butterflies: open (spread) hand for 3 s, then fist for 1.5 s
frames = []
for k in range(135):
    fr = background()
    paste(fr, handB if k < 90 else fist_cut, W / 2, H / 2 + 20, 0.85)
    frames.append(fr)
write("spread_then_fist", frames)

# --- person for segmentation / head tracking
portrait = load("portrait.jpg")
pw = int(portrait.size[0] * H / portrait.size[1])
person = portrait.resize((pw, H), Image.LANCZOS)
frames = []
for k in range(60):
    fr = background()
    fr.paste(person, (int(W / 2 - pw / 2), 0))
    paste(fr, fist_cut if k < 30 else handB, W * 0.84, H * 0.62, 0.55)
    frames.append(fr)
write("person_flick", frames)

frames = []
for k in range(30):
    fr = background()
    fr.paste(person, (int(W / 2 - pw / 2), 0))
    frames.append(fr)
write("person", frames)

# --- person + clap (tiara on a real head); head & shoulders only, so the
# portrait's own hands do not compete with the clapping hands
bust = portrait.crop((0, 0, portrait.size[0], int(portrait.size[1] * 0.5)))
bw = int(bust.size[0] * (H * 0.5) / bust.size[1])
bust = bust.resize((bw, int(H * 0.5)), Image.LANCZOS)
frames = []
for k in range(45):
    p = 0 if k < 25 else min((k - 25) / 6, 1)
    half = 330 * (1 - p) + 40
    fr = background()
    fr.paste(bust, (int(W / 2 - bw / 2), 0))
    paste(fr, handA, W / 2 - half, H * 0.76, 0.75)
    paste(fr, ImageOps.mirror(handB), W / 2 + half, H * 0.76, 0.75)
    frames.append(fr)
write("person_clap", frames)
