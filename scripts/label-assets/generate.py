#!/usr/bin/env python3
"""Draws the font and logo of large labels as pixels (PRINT-009).

    python3 scripts/label-assets/generate.py

Writes src/lib/labelRender/labelAssets.gen.ts. Only needed to change a size,
the font or the logo; the result is committed, so labels look the same on every
machine and in the browser. Needs Pillow and rsvg-convert (brew install
pillow librsvg).

Font: IBM Plex Sans from @fontsource (SIL Open Font License). Logo: the line
logo of the msb-styleguide repo, copied next to this script.
"""
import io
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
ROOT = HERE.parent.parent
FONTS = ROOT / "node_modules/@fontsource/ibm-plex-sans/files"
LOGO = HERE / "makerspace-bonn-logo-linie-schwarz.svg"
OUT = ROOT / "src/lib/labelRender/labelAssets.gen.ts"

ASCII = range(0x20, 0x7F)
# The font comes in files per script; the first one with a character wins
NAME_CHARS = {
    "latin": [*ASCII, *range(0xA0, 0x100), *map(ord, "–—‘’‚“”„•…€™")],
    "latin-ext": range(0x100, 0x180),
    "greek": map(ord, "Ωμ"),
}
LOGO_WIDTHS = [368, 288, 224]
# Darker than this is black; a bit above the middle keeps thin strokes
LOGO_THRESHOLD = 140


def to_hex(image: Image.Image) -> str:
    """Rows top to bottom, each padded to full bytes, 1 = black."""
    return image.point(lambda v: 0 if v else 255).convert("1").tobytes().hex()


def glyphs(weight: int, size: int, chars: dict) -> list[str]:
    lines = []
    for subset, codes in chars.items():
        font = ImageFont.truetype(
            str(FONTS / f"ibm-plex-sans-{subset}-{weight}-normal.woff2"),
            size,
            layout_engine=ImageFont.Layout.BASIC,
        )

        def draw(char: str) -> Image.Image:
            canvas = Image.new("L", (3 * size, 2 * size), 255)
            pen = ImageDraw.Draw(canvas)
            pen.fontmode = "1"  # no grey edges: the printer only knows black
            pen.text((size, 0), char, font=font, fill=0)
            return canvas

        missing = draw("\uffff").tobytes()
        for code in codes:
            char = chr(code)
            canvas = draw(char)
            if canvas.tobytes() == missing and not char.isspace():
                continue
            advance = round(font.getlength(char))
            box = canvas.point(lambda v: 255 - v).getbbox()
            if box is None:
                lines.append(f"{code:x} {advance} 0 0 0")
                continue
            left, top, right, _ = box
            lines.append(
                f"{code:x} {advance} {left - size} {top} {right - left} "
                f"{to_hex(canvas.crop(box))}"
            )
    return lines


def logo(width: int) -> str:
    png = subprocess.run(
        ["rsvg-convert", "-w", "3000", "-b", "white", str(LOGO)],
        check=True,
        capture_output=True,
    ).stdout
    image = Image.open(io.BytesIO(png)).convert("L")
    image = image.crop(image.point(lambda v: 255 if v < 200 else 0).getbbox())
    height = round(image.height * width / image.width)
    small = image.resize((width, height), Image.Resampling.LANCZOS)
    return to_hex(small.point(lambda v: 0 if v < LOGO_THRESHOLD else 255))


def ts_list(name: str, comment: str, lines: list[str]) -> str:
    body = "".join(f'  "{line}",\n' for line in lines)
    return f"\n// {comment}\nexport const {name}: readonly string[] = [\n{body}]\n"


OUT.write_text(
    "// Written by scripts/label-assets/generate.py, don't edit.\n"
    "// Pixels as hex: rows top to bottom, padded to full bytes, 1 = black.\n"
    + ts_list(
        "ID_GLYPHS",
        "IBM Plex Sans Bold, 48 px: code, advance, x, y, width, pixels",
        glyphs(700, 48, {"latin": ASCII}),
    )
    + ts_list(
        "NAME_GLYPHS",
        "IBM Plex Sans Medium, 25 px, in the same form",
        glyphs(500, 25, NAME_CHARS),
    )
    + ts_list(
        "LINE_LOGOS",
        "The MakerSpace Bonn line logo, largest first: width, pixels",
        [f"{width} {logo(width)}" for width in LOGO_WIDTHS],
    )
)
