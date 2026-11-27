"""Draws the toolbar and store icons for the three extensions (16/32/48/128 px)
and a 440x280 store tile for each. Run: python3 tools/make_icons.py"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
S = 512  # draw large, scale down
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"


def base(c1, c2):
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    grad = Image.new("RGBA", (S, S))
    gd = ImageDraw.Draw(grad)
    for y in range(S):
        t = y / (S - 1)
        gd.line([(0, y), (S, y)], fill=tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3)) + (255,))
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([16, 16, S - 16, S - 16], radius=110, fill=255)
    img.paste(grad, (0, 0), mask)
    return img


def dobara():
    img = base((251, 146, 60), (234, 88, 12))
    d = ImageDraw.Draw(img)
    white = (255, 255, 255, 255)
    ink = (194, 65, 12, 255)
    for i, (y, w, done) in enumerate([(128, 260, True), (224, 260, True), (320, 90, False)]):
        d.rounded_rectangle([96, y, 96 + w + 60, y + 64], radius=22, fill=white)
        if done:
            cx, cy = 96 + 36, y + 32
            d.line([(cx - 16, cy), (cx - 4, cy + 13), (cx + 18, cy - 14)], fill=ink, width=14, joint="curve")
            d.rounded_rectangle([96 + 76, y + 24, 96 + w + 20, y + 40], radius=8, fill=(253, 186, 116, 255))
    # the "again" arrow
    d.arc([300, 290, 420, 410], start=200, end=500, fill=white, width=26)
    d.polygon([(300, 330), (345, 300), (352, 352)], fill=white)
    return img


def clipcards():
    img = base((129, 140, 248), (79, 70, 229))
    d = ImageDraw.Draw(img)
    back = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(back).rounded_rectangle([130, 120, 410, 330], radius=34, fill=(199, 210, 254, 255))
    back = back.rotate(10, resample=Image.BICUBIC, center=(270, 225))
    img.alpha_composite(back)
    d.rounded_rectangle([100, 170, 400, 390], radius=34, fill=(255, 255, 255, 255))
    d.polygon([(215, 225), (215, 335), (310, 280)], fill=(79, 70, 229, 255))
    return img


def pehlebhi():
    img = base((45, 212, 191), (15, 118, 110))
    d = ImageDraw.Draw(img)
    white = (255, 255, 255, 255)
    d.rounded_rectangle([190, 120, 322, 200], radius=28, outline=white, width=26)
    d.rounded_rectangle([96, 172, 416, 400], radius=40, fill=white)
    ink = (15, 118, 110, 255)
    d.line([(196, 286), (240, 330), (322, 244)], fill=ink, width=34, joint="curve")
    return img


def tile(icon, title, line, c1, c2):
    w, h = 440, 280
    img = Image.new("RGBA", (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / (h - 1)
        d.line([(0, y), (w, y)], fill=tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3)) + (255,))
    ic = icon.resize((112, 112), Image.LANCZOS)
    img.alpha_composite(ic, (34, 84))
    f1 = ImageFont.truetype(FONT, 40)
    f2 = ImageFont.truetype(FONT, 17)
    d.text((166, 96), title, font=f1, fill="white")
    y = 150
    for part in line:
        d.text((168, y), part, font=f2, fill=(255, 255, 255, 230))
        y += 24
    return img


def main():
    sets = {
        "dobara": (dobara(), "Dobara", ["Type an answer once.", "It fills every job form after."], (251, 146, 60), (194, 65, 12)),
        "clipcards": (clipcards(), "ClipCards", ["YouTube notes that turn", "into flashcards."], (129, 140, 248), (67, 56, 202)),
        "pehlebhi": (pehlebhi(), "PehleBhi", ["Never apply to the", "same job twice."], (45, 212, 191), (17, 94, 89)),
    }
    for name, (icon, title, line, c1, c2) in sets.items():
        out = ROOT / name / "icons"
        out.mkdir(parents=True, exist_ok=True)
        for size in (16, 32, 48, 128):
            icon.resize((size, size), Image.LANCZOS).save(out / f"{size}.png")
        store = ROOT / name / "store"
        store.mkdir(exist_ok=True)
        tile(icon, title, line, c1, c2).convert("RGB").save(store / "promo-tile-440x280.png")
        icon.resize((128, 128), Image.LANCZOS).save(store / "icon-128.png")
        print("icons:", name)


if __name__ == "__main__":
    main()
