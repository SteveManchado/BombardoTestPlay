"""Genera los iconos, los fondos y la imagen para redes a partir de sprites.png

Uso: python art-src/build.py   (necesita Pillow)
"""
from pathlib import Path

from PIL import Image

HERE = Path(__file__).parent
WEB = HERE.parent / "apps" / "web"
PUBLIC = WEB / "public"
APP = WEB / "app"
T = 32

sheet = Image.open(HERE / "sprites.png").convert("RGBA")


def tile(c, r):
    return sheet.crop((c * T, r * T, c * T + T, r * T + T))


def big(img, k):
    return img.resize((img.width * k, img.height * k), Image.NEAREST)


def tinted(img, hexa):
    """Cambia el rojo del muñeco por otro color (igual que lib/game/sprites.ts)."""
    rgb = [int(hexa[i : i + 2], 16) for i in (1, 3, 5)]
    out = img.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            if a and r > g * 1.5 and r > b * 1.5:
                px[x, y] = tuple(min(255, round(v * r / 172)) for v in rgb) + (a,)
    return out


GRASS, STONE, CRATE, BOMB = tile(0, 1), tile(1, 0), tile(0, 0), tile(0, 2)
HERO = tile(3, 0)


def board(w, h, k):
    """Césped con un marco de piedra."""
    img = Image.new("RGBA", (w, h))
    s = T * k
    for y in range(0, h, s):
        for x in range(0, w, s):
            edge = x == 0 or y == 0 or x + s >= w or y + s >= h
            img.paste(big(CRATE if edge else GRASS, k), (x, y))
    return img


def icon(size, pad=0.12):
    k = 16
    img = big(GRASS, k)
    bomb = big(BOMB, k)
    m = int(img.width * pad)
    bomb = bomb.resize((img.width - 2 * m,) * 2, Image.NEAREST)
    img.alpha_composite(bomb, (m, m))
    return img.resize((size, size), Image.LANCZOS if size < 512 else Image.NEAREST).convert("RGB")


def social():
    img = board(1280, 640, 2)
    for i, color in enumerate(["#ac3232", "#3498db", "#2ecc71", "#f1c40f"]):
        img.alpha_composite(big(tinted(HERO, color), 6), (180 + i * 245, 330))
    img.alpha_composite(big(BOMB, 8), (512, 70))
    return img.crop((40, 5, 1240, 635)).convert("RGB")


def main():
    PUBLIC.mkdir(exist_ok=True)
    sheet.save(PUBLIC / "sprites.png", optimize=True)
    big(GRASS, 2).save(PUBLIC / "cesped.png", optimize=True)
    icon(192).save(PUBLIC / "icon-192.png", optimize=True)
    icon(512).save(PUBLIC / "icon-512.png", optimize=True)
    icon(512, 0.22).save(PUBLIC / "icon-maskable.png", optimize=True)
    icon(96).save(APP / "icon.png", optimize=True)
    icon(180).save(APP / "apple-icon.png", optimize=True)
    social().save(APP / "opengraph-image.png", optimize=True)


if __name__ == "__main__":
    main()
