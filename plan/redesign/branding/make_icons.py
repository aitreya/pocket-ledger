"""Render the "p" monogram app icon assets. Run from the repo root:
    python plan/redesign/branding/make_icons.py [preview.png]
Writes assets/images/{icon,android-icon-*,splash-icon*}.png."""
import sys
from PIL import Image, ImageDraw

INK = (13, 13, 17, 255)            # theme dark bg #0D0D11
PAPER = (245, 245, 247, 255)       # theme light bg #F5F5F7
STEM_D, RING_D = (237, 236, 244, 255), (176, 166, 255, 255)   # dark: text, accent
STEM_L, RING_L = (13, 13, 17, 255), (95, 73, 209, 255)        # light: text, accent
SCALE = 0.78                       # glyph size relative to the 1080-unit design

def glyph(size, stem, ring, ss=4):
    """Transparent square canvas (adaptive 108dp layout) with the p centred."""
    S = size * ss; k = S / 1080
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    def P(v, c=540): return (c + (v - c) * SCALE) * k
    r, w = 150, 70
    cx, cy = 557.5, 480                       # ring centre (design units)
    x0, x1, y0, y1 = 372.5, 442.5, 330, 750   # stem
    ring_box = [P(cx - r), P(cy - r), P(cx + r), P(cy + r)]
    hole = [P(cx - r + w), P(cy - r + w), P(cx + r - w), P(cy + r - w)]
    rl = Image.new("RGBA", (S, S), (0, 0, 0, 0)); rd = ImageDraw.Draw(rl)
    rd.ellipse(ring_box, fill=ring); rd.ellipse(hole, fill=(0, 0, 0, 0))
    d.rounded_rectangle([P(x0), P(y0), P(x1), P(y1)], radius=(x1 - x0) / 2 * SCALE * k, fill=stem)
    im.alpha_composite(rl)
    return im.resize((size, size), Image.LANCZOS)

def solid(size, col): return Image.new("RGBA", (size, size), col)
def flat(img, col):
    out = Image.new("RGBA", img.size, col); out.putalpha(img.getchannel("A")); return out

A = "assets/images/"
fg = glyph(512, STEM_D, RING_D); fg.save(A + "android-icon-foreground.png")
solid(512, INK).convert("RGB").save(A + "android-icon-background.png")
flat(glyph(432, STEM_D, STEM_D), (255, 255, 255, 255)).save(A + "android-icon-monochrome.png")
big = solid(1536, INK); big.alpha_composite(glyph(1536, STEM_D, RING_D))
big.crop((256, 256, 1280, 1280)).convert("RGB").save(A + "icon.png")      # centre 72/108
fav = big.crop((256, 256, 1280, 1280)).resize((48, 48), Image.LANCZOS); fav.convert("RGB").save(A + "favicon.png")
# Splash: glyph only, cropped to the visible 72/108 area so it sits centred.
for name, stem, ring in (("splash-icon.png", STEM_L, RING_L), ("splash-icon-dark.png", STEM_D, RING_D)):
    glyph(1536, stem, ring).crop((256, 256, 1280, 1280)).save(A + name)

if len(sys.argv) > 1:   # preview: launcher circle, squircle, themed, both splashes
    def circ(im, bg):
        t = solid(1024, bg); t.alpha_composite(im); m = Image.new("L", (1024, 1024), 0)
        ImageDraw.Draw(m).ellipse((0, 0, 1023, 1023), fill=255); o = solid(1024, (34, 34, 40, 255)); o.paste(t, (0, 0), m); return o
    vis = lambda g: g.crop((256, 256, 1280, 1280))
    tiles = [circ(vis(glyph(1536, STEM_D, RING_D)), INK),
             circ(vis(flat(glyph(1536, STEM_D, STEM_D), (70, 60, 130, 255))), (226, 222, 245, 255)),
             circ(vis(flat(glyph(1536, STEM_D, STEM_D), (226, 222, 245, 255))), (52, 48, 70, 255))]
    for name, bg in (("splash-icon.png", PAPER), ("splash-icon-dark.png", INK)):
        t = solid(1024, bg); s = Image.open(A + name).resize((512, 512)); t.alpha_composite(s, (256, 256)); tiles.append(t)
    W = Image.new("RGBA", (len(tiles) * 1044, 1024), (34, 34, 40, 255))
    for i, t in enumerate(tiles): W.paste(t, (i * 1044, 0))
    W.convert("RGB").resize((W.width // 4, 256), Image.LANCZOS).save(sys.argv[1])
