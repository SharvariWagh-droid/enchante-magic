"""Build the vanish test feed: 2 s of empty room, then a gently swaying person.

usage: python3 -I scripts/e2e/make_vanish_feed.py <image_dir> <out.y4m>
(also writes <out>.bg.png, the empty room, used by vanish.mjs as ground truth)
"""
import math, sys
from pathlib import Path
import numpy as np
from PIL import Image
W, H, FPS = 960, 540, 30
img, outp = Path(sys.argv[1]), Path(sys.argv[2])
def background():
    y = np.linspace(0, 1, H)[:, None]; x = np.linspace(0, 1, W)[None, :]
    base = 200 + 25 * (1 - y) - 10 * x
    arr = np.stack([base, base - 6, base - 14], -1)
    # a few shelves / frames so a ghost would be visible against structure
    arr[120:128, 80:300] = [120, 90, 70]; arr[300:308, 680:900] = [120, 90, 70]
    arr[60:200, 700:820] = [90, 110, 150]
    return Image.fromarray(arr.clip(0, 255).astype(np.uint8))
portrait = Image.open(img / "portrait.jpg").convert("RGB")
pw = int(portrait.size[0] * H / portrait.size[1]); person = portrait.resize((pw, H), Image.LANCZOS)
frames = []
for k in range(FPS * 30):
    fr = background()
    if k >= FPS * 2:
        dx = int(14 * math.sin((k - FPS * 2) / FPS * 1.3))  # gentle sway
        fr.paste(person, (int(W / 2 - pw / 2) + dx, 0))
    frames.append(fr)
with open(outp, "wb") as f:
    f.write(f"YUV4MPEG2 W{W} H{H} F{FPS}:1 Ip A1:1 C420jpeg\n".encode())
    for fr in frames:
        ycc = np.asarray(fr.convert("YCbCr")); f.write(b"FRAME\n"); f.write(ycc[..., 0].tobytes())
        for ch in (1, 2):
            f.write(np.asarray(Image.fromarray(ycc[..., ch]).resize((W // 2, H // 2), Image.BILINEAR)).tobytes())
print("wrote", outp, len(frames))
# reference: the empty room, for ghost measurement
background().save(outp.with_suffix(".bg.png"))
