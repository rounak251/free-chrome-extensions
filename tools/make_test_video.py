"""Makes tools/testsite/clip.webm, the 150 s lecture-slide video the e2e test
plays. Needs Pillow and ffmpeg. Run: python3 tools/make_test_video.py"""
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

SITE = Path(__file__).resolve().parent / "testsite"
B = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
R = "/System/Library/Fonts/Supplemental/Arial.ttf"

im = Image.new("RGB", (960, 540), (253, 252, 247))
d = ImageDraw.Draw(im)
d.rectangle([0, 0, 960, 86], fill=(30, 58, 95))
d.text((40, 24), "Dijkstra's Algorithm", font=ImageFont.truetype(B, 36), fill="white")
f = ImageFont.truetype(R, 28)
for t, y in [("1. Pick the closest unsettled vertex", 140), ("2. Relax every edge leaving it", 195), ("3. Repeat until all vertices are settled", 250)]:
    d.text((60, y), t, font=f, fill=(31, 41, 55))
d.text((60, 330), "Negative edge weight? Use Bellman-Ford", font=ImageFont.truetype(B, 28), fill=(185, 28, 28))
d.text((60, 400), "O((V + E) log V) with a binary heap", font=ImageFont.truetype(R, 24), fill=(75, 85, 99))
slide = SITE / "slide.png"
im.save(slide)
subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-loop", "1", "-i", str(slide), "-t", "150", "-r", "5",
                "-c:v", "libvpx", "-b:v", "150k", str(SITE / "clip.webm")], check=True)
slide.unlink()
print(SITE / "clip.webm")
