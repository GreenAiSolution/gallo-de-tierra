#!/usr/bin/env python3
"""Rebuild the Gallo de Tierra truck-wrap lockup as crisp SVG.

Lettering: Oswald (SIL OFL) glyph outlines, condensed to match the wrap.
Usage: python3 tools/gen_logo.py /path/to/Oswald[wght].ttf
"""
import os, sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), "..", "assets")

LIME = "#7DC243"
TERRA = "#D2693A"
PLATE = "#F4EEE2"
WHITE = "#FFFFFF"
INK = "#0B0D0A"


def font_at(w):
    f = TTFont(SRC)
    return instancer.instantiateVariableFont(f, {"wght": w})


def text_path(font, text, x, base, cap_h, sx=1.0, track=0.0):
    """Return (svg path d, width) for text with cap height cap_h, baseline `base`."""
    gs = font.getGlyphSet()
    cmap = font.getBestCmap()
    capH = font["OS/2"].sCapHeight
    s = cap_h / capH
    ds = []
    cx = 0.0
    for ch in text:
        g = cmap[ord(ch)]
        pen = SVGPathPen(gs)
        tp = TransformPen(pen, (s * sx, 0, 0, -s, x + cx, base))
        gs[g].draw(tp)
        ds.append(pen.getCommands())
        cx += gs[g].width * s * sx + track
    return " ".join(ds), cx - track


def ink_width(font, text, cap_h, sx, track):
    _, w = text_path(font, text, 0, 0, cap_h, sx, track)
    return w


bold = font_at(700)
reg = font_at(500)

W, H = 1000, 430
# --- geometry (traced from the tailgate + side crops)
panel = "M28,22 H972 V258 H806 L792,404 H208 L194,258 H28 Z"
top_bar = (44, 38, 912, 24)            # x, y, w, h
plate = "M44,222 H956 V250 H798 L786,388 H214 L202,250 H44 Z"

cap = 168            # big letters cap height
small = 98          # "DE" cap height
sx = 0.80            # condense
track = 6
top = 62
base = top + cap
w1 = ink_width(bold, "GALLO", cap, sx, track)
w2 = ink_width(bold, "DE", small, sx, 3)
w3 = ink_width(bold, "TIERRA", cap, sx, track)
gap = 16
total = w1 + w2 + w3 + gap * 2
avail = 892
k = avail / total
sxk = sx * k
w1 = ink_width(bold, "GALLO", cap, sxk, track)
w2 = ink_width(bold, "DE", small, sxk, 3)
x0 = (W - (w1 + w2 + ink_width(bold, "TIERRA", cap, sxk, track) + gap * 2)) / 2
d1, _ = text_path(bold, "GALLO", x0, base, cap, sxk, track)
de_base = top + (cap + small) / 2 + 4
d2, _ = text_path(bold, "DE", x0 + w1 + gap, de_base, small, sxk, 3)
d3, _ = text_path(bold, "TIERRA", x0 + w1 + gap + w2 + gap, base, cap, sxk, track)
word = f"{d1} {d2} {d3}"

lcap = 56
ltrack = 24
lw = ink_width(reg, "LANDSCAPE", lcap, 1.0, ltrack)
lx = (W - lw) / 2
dl, _ = text_path(reg, "LANDSCAPE", lx + ltrack / 2, 350, lcap, 1.0, ltrack)
print('word span', x0, base)


def svg(panel_fill, word_fill, word_stroke, bar_fill, line, plate_fill, land_fill, title, bg=None):
    bgrect = f'<rect width="{W}" height="{H}" fill="{bg}"/>' if bg else ""
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" role="img" aria-label="{title}">
<title>{title}</title>{bgrect}
<path d="{panel}" fill="{panel_fill}" stroke="{line}" stroke-width="7" stroke-linejoin="round"/>
<rect x="{top_bar[0]}" y="{top_bar[1]}" width="{top_bar[2]}" height="{top_bar[3]}" rx="3" fill="{bar_fill}" stroke="{line}" stroke-width="5"/>
<path d="{plate}" fill="{plate_fill}" stroke="{line}" stroke-width="5" stroke-linejoin="round"/>
<path d="{word}" fill="{word_fill}" stroke="{word_stroke}" stroke-width="12" stroke-linejoin="round" paint-order="stroke"/>
<path d="{word}" fill="none" stroke="{panel_fill}" stroke-width="3" stroke-linejoin="round" opacity=".9"/>
<path d="{word}" fill="{word_fill}"/>
<path d="{dl}" fill="{land_fill}"/>
</svg>
'''

name = "Gallo de Tierra Landscape"
open(os.path.join(OUT, "logo.svg"), "w").write(
    svg(INK, WHITE, LIME, WHITE, LIME, PLATE, TERRA, name))
# single-colour knock-out for small sizes / print
open(os.path.join(OUT, "logo-mono.svg"), "w").write(
    svg(INK, WHITE, WHITE, WHITE, WHITE, WHITE, INK, name))
# on the lime wrap colourway (side of the truck): dark letters, light keylines
open(os.path.join(OUT, "logo-lime.svg"), "w").write(
    svg("#2A2E28", "#C9CCC6", INK, "#2A2E28", "#F4F4F0", "#1A1C19", "#E8A87C", name))
print("ok", round(k, 3))

# favicon: the big G from the lockup on a black tile with the lime keyline
gd, gw = text_path(bold, "G", 0, 0, 40, 0.8, 0)
gx = (64 - gw) / 2
gd, _ = text_path(bold, "G", gx, 52, 40, 0.8, 0)
open(os.path.join(OUT, "favicon.svg"), "w").write(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect x="2" y="2" width="60" height="60" rx="10" fill="{INK}" stroke="{LIME}" stroke-width="4"/>
<path d="{gd}" fill="{WHITE}" stroke="{LIME}" stroke-width="5" stroke-linejoin="round" paint-order="stroke"/>
</svg>
''')
