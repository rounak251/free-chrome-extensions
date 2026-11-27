"""Builds 1280x800 Chrome Web Store screenshots from the raw shots the e2e test
saves in tools/shots: a page with the extension's popup or side panel on it.
Run after node tools/e2e.cjs:  python3 tools/compose_screens.py"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tools" / "shots"


def shadowed(base, overlay, pos, radius=10):
    x, y = pos
    w, h = overlay.size
    sh = Image.new("RGBA", base.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle([x + 4, y + 8, x + w + 4, y + h + 8], radius=radius, fill=(0, 0, 0, 110))
    base.alpha_composite(sh.filter(ImageFilter.GaussianBlur(14)))
    mask = Image.new("L", overlay.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, w - 1, h - 1], radius=radius, fill=255)
    base.paste(overlay, (x, y), mask)


def popup_over(page, popup, out, top=12):
    base = Image.open(SHOTS / page).convert("RGBA")
    pop = Image.open(SHOTS / popup).convert("RGBA")
    shadowed(base, pop, (1280 - pop.width - 24, top))
    base.convert("RGB").save(out)


def page_with_panel(page, panel, out):
    base = Image.new("RGBA", (1280, 800), (15, 15, 15, 255))
    pg = Image.open(SHOTS / page).convert("RGBA")
    pg = pg.resize((900, int(pg.height * 900 / pg.width)), Image.LANCZOS)
    base.paste(pg, (0, 0))
    pn = Image.open(SHOTS / panel).convert("RGBA")
    base.paste(pn, (900, 0))
    ImageDraw.Draw(base).line([(900, 0), (900, 800)], fill=(60, 60, 60, 255), width=1)
    base.convert("RGB").save(out)


def main():
    popup_over("dobara-form-empty.png", "dobara-popup.png", ROOT / "dobara/store/screenshot-3-popup.png")
    page_with_panel("clip-watch.png", "clip-panel-notes.png", ROOT / "clipcards/store/screenshot-2-notes.png")
    page_with_panel("clip-watch.png", "clip-panel-revise.png", ROOT / "clipcards/store/screenshot-3-revise.png")
    page_with_panel("clip-watch.png", "clip-panel-library.png", ROOT / "clipcards/store/screenshot-4-library.png")
    popup_over("jt-job.png", "jt-popup.png", ROOT / "pehlebhi/store/screenshot-3-save.png")
    for p in sorted(ROOT.glob("*/store/screenshot-*.png")):
        im = Image.open(p)
        assert im.size == (1280, 800), (p, im.size)
        print(p.relative_to(ROOT), im.size)


if __name__ == "__main__":
    main()
