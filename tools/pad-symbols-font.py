"""Draws the four PlayStation button shapes, big and bold enough to tell apart
in a line of small text, into src/fonts/pad-symbols.woff2 (used by src/style.css).

    pip install fonttools brotli && python3 tools/pad-symbols-font.py
"""
import math
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen

EM, STROKE, MIDDLE, WIDTH = 1000, 150, 358, 1270  # MIDDLE: half a capital's height in Arial
CX = WIDTH / 2


def ring(pen, points):
    pen.moveTo(points[0])
    for p in points[1:]:
        pen.lineTo(p)
    pen.closePath()


def square(pen, half=490):
    for h, turn in ((half, 1), (half - STROKE, -1)):
        ring(pen, [(CX - h, MIDDLE - h), (CX - h, MIDDLE + h), (CX + h, MIDDLE + h), (CX + h, MIDDLE - h)][::turn])


def circle(pen, radius=575):
    for r, turn in ((radius, 1), (radius - STROKE, -1)):
        k, at = r * 0.5523, lambda x, y: (CX + x * turn, MIDDLE + y)
        pen.moveTo(at(-r, 0))
        pen.curveTo(at(-r, k), at(-k, r), at(0, r))
        pen.curveTo(at(k, r), at(r, k), at(r, 0))
        pen.curveTo(at(r, -k), at(k, -r), at(0, -r))
        pen.curveTo(at(-k, -r), at(-r, -k), at(-r, 0))
        pen.closePath()


def triangle(pen, radius=700):
    for r, turn in ((radius, 1), (radius - 2 * STROKE, -1)):
        corners = [(CX + r * math.sin(a), MIDDLE - 130 + r * math.cos(a)) for a in (0, 2 * math.pi / 3, 4 * math.pi / 3)]
        ring(pen, corners[::turn])


def cross(pen, half=480):
    a, t = half, STROKE / math.sqrt(2)
    ring(
        pen,
        [
            (CX + x, MIDDLE + y)
            for x, y in [
                (-a, a - t), (-a + t, a), (0, t), (a - t, a), (a, a - t), (t, 0),
                (a, -a + t), (a - t, -a), (0, -t), (-a + t, -a), (-a, -a + t), (-t, 0),
            ]
        ],
    )


shapes = {"cross": (0x2715, cross), "circle": (0x25CB, circle), "square": (0x25A1, square), "triangle": (0x25B3, triangle)}
glyphs = {".notdef": TTGlyphPen(None).glyph()}
for name, (_, draw) in shapes.items():
    pen = TTGlyphPen(None)
    draw(Cu2QuPen(pen, 1))
    glyphs[name] = pen.glyph()
font = FontBuilder(EM, isTTF=True)
font.setupGlyphOrder(list(glyphs))
font.setupCharacterMap({code: name for name, (code, _) in shapes.items()})
font.setupGlyf(glyphs)
font.setupHorizontalMetrics({name: (WIDTH, font.font["glyf"][name].xMin if name != ".notdef" else 0) for name in glyphs})
font.setupHorizontalHeader(ascent=905, descent=-212)
font.setupNameTable({"familyName": "Pad Symbols", "styleName": "Regular"})
font.setupOS2(sTypoAscender=905, sTypoDescender=-212, usWinAscent=905, usWinDescent=212)
font.setupPost()
font.font.flavor = "woff2"
out = Path(__file__).parent.parent / "src/fonts/pad-symbols.woff2"
font.font.recalcTimestamp = False
font.font["head"].created = font.font["head"].modified = 0
font.save(out)
print(out, out.stat().st_size, "bytes")
