"""Generates DukaanAI app icon, adaptive icon layers, splash and favicon into mobile/assets."""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "mobile/assets")
FONT = "C:/Windows/Fonts/segoeuib.ttf"
TOP, BOT = (79, 70, 229), (139, 92, 246)


def gradient(size):
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * size)
            px[x, y] = tuple(int(TOP[i] + (BOT[i] - TOP[i]) * t) for i in range(3))
    return img


def glyph(size, color=(255, 255, 255, 255), scale=1.0):
    """Shop awning + 'D' mark + sparkle."""
    g = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(g)
    s = size * scale
    cx, cy = size / 2, size / 2
    # awning
    w, top, h = s * 0.62, cy - s * 0.30, s * 0.13
    n = 5
    for i in range(n):
        x0 = cx - w / 2 + i * w / n
        d.rounded_rectangle([x0 + s * 0.006, top, x0 + w / n - s * 0.006, top + h], radius=s * 0.03,
                            fill=color if i % 2 == 0 else color[:3] + (170,))
    # letter
    font = ImageFont.truetype(FONT, int(s * 0.46))
    bbox = d.textbbox((0, 0), "D", font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    d.text((cx - tw / 2 - bbox[0], top + h + s * 0.05 - bbox[1]), "D", font=font, fill=color)
    # sparkle
    sx, sy, r = cx + s * 0.25, cy + s * 0.20, s * 0.075
    d.polygon([(sx, sy - r), (sx + r * 0.28, sy - r * 0.28), (sx + r, sy), (sx + r * 0.28, sy + r * 0.28),
               (sx, sy + r), (sx - r * 0.28, sy + r * 0.28), (sx - r, sy), (sx - r * 0.28, sy - r * 0.28)],
              fill=(253, 230, 138, 255) if color[0] == 255 and len(color) == 4 and color[3] == 255 else color)
    return g


def rounded(img, radius):
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, *img.size], radius=radius, fill=255)
    out = Image.new("RGBA", img.size, (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


OUT.mkdir(parents=True, exist_ok=True)
S = 1024
bg = gradient(S)
icon = bg.convert("RGBA")
icon.alpha_composite(glyph(S, scale=0.95))
icon.convert("RGB").save(OUT / "icon.png")
bg.save(OUT / "android-icon-background.png")
glyph(S, scale=0.62).save(OUT / "android-icon-foreground.png")
glyph(S, color=(255, 255, 255, 255), scale=0.62).convert("LA").split()[1].point(lambda a: a).save(OUT / "_mask.png")
mono = Image.new("RGBA", (S, S), (0, 0, 0, 0))
mono.putalpha(Image.open(OUT / "_mask.png"))
mono = Image.merge("RGBA", (Image.new("L", (S, S), 255),) * 3 + (Image.open(OUT / "_mask.png"),))
mono.save(OUT / "android-icon-monochrome.png")
(OUT / "_mask.png").unlink()
splash = rounded(gradient(512).convert("RGBA"), 120)
splash.alpha_composite(glyph(512, scale=0.95))
splash.save(OUT / "splash-icon.png")
rounded(icon, 220).resize((64, 64), Image.LANCZOS).save(OUT / "favicon.png")
print("icons written to", OUT)
