"""Prepara el arte del juego: recupera los píxeles reales de cada lámina, quita el fondo verde y
genera las hojas, los iconos y las imágenes de la web

Uso: python art-src/build.py   (necesita Pillow y numpy, y las láminas originales en art-src/*.jpeg)
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).parent
WEB = HERE.parent / "apps" / "web"
PUBLIC, APP = WEB / "public", WEB / "app"
ART = PUBLIC / "arte"

# Los únicos colores del recluta: el juego cambia los tres rojos por el color de cada jugador
RECRUIT = "000000 222034 595652 847e87 9badb7 cbdbfc ffffff eec39a ac3232 d95763 7a2428".split()


def load(name):
    return Image.open(HERE / f"{name}.jpeg").convert("RGB")


def native(img, w, h):
    """La imagen a su resolución real: un píxel por bloque, tomado del centro para evitar los bordes."""
    a = np.asarray(img, dtype=float)
    H, W = a.shape[:2]
    out = np.zeros((h, w, 3))
    for y in range(h):
        ys = slice(int((y + 0.3) * H / h), max(int((y + 0.3) * H / h) + 1, int((y + 0.7) * H / h)))
        row = a[ys]
        for x in range(w):
            x0 = int((x + 0.3) * W / w)
            out[y, x] = np.median(row[:, x0 : max(x0 + 1, int((x + 0.7) * W / w))].reshape(-1, 3), axis=0)
    return out


def is_green(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return (g > 120) & (g > r * 1.45) & (g > b * 1.45)


def keyed(a):
    """Fondo verde fuera, y sin reflejo verde en lo que queda."""
    alpha = np.where(is_green(a), 0, 255)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    spill = np.maximum(r, b)
    a = a.copy()
    a[..., 1] = np.where((g > spill * 1.12) & (alpha > 0), spill, g)
    a[alpha == 0] = 0
    return Image.fromarray(np.dstack([a, alpha]).astype(np.uint8), "RGBA")


def nearest(a, codes):
    pal = np.array([[int(c[i : i + 2], 16) for i in (0, 2, 4)] for c in codes], dtype=float)
    d = a[:, :, None, :] - pal
    return pal[(d**2 @ np.array([0.30, 0.59, 0.11])).argmin(axis=2)]


def save(img, path):
    """PNG con paleta: mismo aspecto y mucho menos peso."""
    if img.mode == "RGBA":
        img = img.quantize(255, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    else:
        img = img.quantize(255, dither=Image.Dither.NONE)
    img.save(path, optimize=True)
    print(f"{path.relative_to(WEB)}  {img.width}x{img.height}  {path.stat().st_size // 1024} KB")


def maps():
    """Suelo, muro, ladrillo y ladrillo roto de cada mapa. Las esquinas de muros y barriles dejan ver el suelo."""
    img = Image.fromarray(native(load("escenarios"), 256, 256).astype(np.uint8)).convert("RGBA")
    for row in range(4):
        cells = [1] + ([2, 3] if row == 3 else [])
        for col in cells:
            box = (col * 64, row * 64, col * 64 + 64, row * 64 + 64)
            t = img.crop(box)
            for corner in ((0, 0), (63, 0), (0, 63), (63, 63)):
                if t.getpixel(corner)[:3] > (24, 24, 24):
                    ImageDraw.floodfill(t, corner, (0, 0, 0, 0), thresh=60)
            img.paste(t, box)
    return img


def main():
    ART.mkdir(parents=True, exist_ok=True)
    hero = native(load("personaje"), 128, 128)
    green = is_green(hero)
    hero = nearest(hero, RECRUIT)
    hero[green] = (0, 255, 0)
    save(keyed(hero), ART / "recluta.png")
    for src, out in (("bombas", "bombas"), ("enemigos", "enemigos")):
        save(keyed(native(load(src), 256, 256)), ART / f"{out}.png")
    save(maps(), ART / "mapas.png")
    save(keyed(np.asarray(load("iconos").resize((384, 384), Image.BOX), dtype=float)), ART / "iconos.png")

    logo = keyed(np.asarray(load("logo").resize((1493, 640), Image.BOX), dtype=float))
    logo = logo.crop(logo.getbbox())
    logo.resize((960, round(960 * logo.height / logo.width)), Image.LANCZOS).save(ART / "logo.webp", quality=90, method=6)
    for name, w, h, k in (("fondo", 384, 216, 5), ("modo-batalla", 256, 192, 3), ("modo-campana", 256, 192, 3)):
        img = Image.fromarray(native(load(name), w, h).astype(np.uint8))
        img.resize((w * k, h * k), Image.NEAREST).save(ART / f"{name}.webp", quality=86, method=6)

    icon = Image.fromarray(native(load("icono-app"), 64, 64).astype(np.uint8))
    for path, size in ((PUBLIC / "icon-192.png", 192), (PUBLIC / "icon-512.png", 512), (APP / "icon.png", 64), (APP / "apple-icon.png", 192)):
        save(icon.resize((size, size), Image.NEAREST), path)
    save(icon.resize((512, 512), Image.NEAREST), PUBLIC / "icon-maskable.png")
    cover = load("portada")
    cover.resize((1200, round(1200 * cover.height / cover.width)), Image.LANCZOS).crop((0, 0, 1200, 628)).save(APP / "opengraph-image.jpg", quality=88)


if __name__ == "__main__":
    main()
