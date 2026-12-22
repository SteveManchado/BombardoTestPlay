"""Prepara el arte del juego: recupera los píxeles reales de cada lámina, quita el fondo verde y
genera las hojas, los iconos y las imágenes de la web

Uso: python art-src/build.py            todo (necesita Pillow y numpy, y las láminas en art-src/*.jpeg)
     python art-src/build.py tienda     solo los cosméticos: convierte las láminas que ya existan
     python art-src/build.py tienda explosion     solo las que empiezan así; las demás se quedan como estaban
"""
import hashlib
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).parent
WEB = HERE.parent / "apps" / "web"
PUBLIC, APP = WEB / "public", WEB / "app"
ART = PUBLIC / "arte"

# Los únicos colores del recluta: el juego cambia los tres rojos por el color de cada jugador
RECRUIT = "000000 222034 595652 847e87 9badb7 cbdbfc ffffff eec39a ac3232 d95763 7a2428".split()


# Láminas de la tienda (ver packages/engine/src/cosmetics.ts). Las que falten no se muestran en la web
SHEETS = "bombas-2 reacciones retratos-1 retratos-2 marcos insignias".split()
CARDS = "tarjetas-1 tarjetas-2".split()
POSTERS = "cartel-tienda cartel-retos cartel-ranking".split()
SKINS = [f"uniforme-{k}" for k in "pirata chef vikingo buzo samurai esqueleto robot caballero".split()]


# Explosiones: una hoja animada cada una. `fuego` es la de siempre, y la que se pinta de otros colores
BLASTS = [f"explosion-{k}" for k in "fuego agua slime caramelo palomitas burbujas confeti flores tinta cristal rayo galaxia pixel".split()]


def find(name):
    return next((p for e in ("jpeg", "jpg", "png", "webp") if (p := HERE / f"{name}.{e}").exists()), None)


def load(name):
    return Image.open(find(name) or HERE / f"{name}.jpeg").convert("RGB")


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


def war(hero, bombs, tiles):
    """La tarjeta de Guerra: cuatro rojos contra cuatro azules, hecha con las propias hojas del juego."""
    def cell(sheet, size, c, r):
        return sheet.crop((c * size, r * size, (c + 1) * size, (r + 1) * size))

    a = np.asarray(hero).astype(float)
    red = (a[..., 3] > 0) & (a[..., 0] > a[..., 1] * 1.5) & (a[..., 0] > a[..., 2] * 1.5)
    a[red, :3] = np.minimum(255, a[red, :1] / 190 * np.array([74, 143, 231]))
    blue = Image.fromarray(a.astype(np.uint8), "RGBA")
    card = Image.new("RGBA", (512, 128))
    for x in range(8):
        for y in range(2):
            card.alpha_composite(cell(tiles, 64, 0, 2), (x * 64, y * 64))
    boom = [((0, 1), 0, 0), ((2, 1), -1, 0), ((0, 2), -2, 0), ((2, 1), 1, 0), ((0, 2), 2, 0)]
    for (c, r), dx, _ in reversed(boom):
        t = cell(bombs, 64, c, r)
        card.alpha_composite(t.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if dx < 0 else t, (224 + dx * 40, 32))
    for i, (x, y) in enumerate(((8, 0), (66, 10), (20, 58), (84, 62))):
        man = cell(hero, 32, 1 + i % 2, 2).resize((64, 64), Image.NEAREST)
        card.alpha_composite(man, (x, y))
        foe = cell(blue, 32, 1 + i % 2, 2).resize((64, 64), Image.NEAREST).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        card.alpha_composite(foe, (512 - 64 - x, y))
    return card.convert("RGB").resize((1024, 256), Image.NEAREST)


def cutout(img, size, ground=is_green):
    """Recorta el fondo a resolución completa y reduce después: conserva el detalle y deja el borde suave."""
    a = np.asarray(img, dtype=float)
    alpha = np.where(ground(a), 0.0, 1.0)
    # un píxel menos de borde: ahí el JPEG ya mezcló el fondo con el dibujo
    p = np.pad(alpha, 1, mode="edge")
    alpha = np.minimum.reduce([alpha, p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]])
    if ground is is_green:
        a = a.copy()
        a[..., 1] = np.minimum(a[..., 1], np.maximum(a[..., 0], a[..., 2]) * 1.04)
    shrink = lambda c: np.asarray(Image.fromarray(c.astype(np.float32)).resize((size, size), Image.BOX))
    cover = shrink(alpha)
    rgb = [shrink(a[..., i] * alpha) / np.maximum(cover, 1e-6) for i in range(3)]
    return Image.fromarray(np.dstack([*rgb, cover * 255]).clip(0, 255).round().astype(np.uint8), "RGBA")


def is_magenta(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return (r > 120) & (b > 120) & (np.minimum(r, b) > g * 1.6) & (np.abs(r - b) < 70)


def blast(img):
    """Una explosión: 16 casillas de 128. Las láminas ya vienen encajadas, así que casi todo se queda como está dibujado."""
    n, S = img.width // 4, 128
    # lo que es verde (el slime) llega sobre fondo magenta
    a = np.asarray(img, dtype=float)
    corners = np.concatenate([a[:8, :8], a[:8, -8:], a[-8:, :8], a[-8:, -8:]]).reshape(-1, 3)
    pink = is_magenta(np.median(corners, axis=0)[None, None])[0, 0]
    out = Image.new("RGBA", (4 * S, 4 * S))
    for i in range(16):
        c, r = i % 4, i // 4
        # casilla por casilla: así ninguna se mancha con la de al lado
        cell = cutout(img.crop((c * n, r * n, c * n + n, r * n + n)), S, is_magenta if pink else is_green)
        if pink:
            p = np.array(cell).astype(float)
            spill = np.maximum(0, np.minimum(p[..., 0], p[..., 2]) - p[..., 1]) * (p[..., 3] < 250)
            p[..., 0] -= spill
            p[..., 2] -= spill
            cell = Image.fromarray(p.astype(np.uint8), "RGBA")
        if r > 1:
            # lo que se cuela de la casilla vecina: las puntas no llegan a la derecha, ni los trozos a ningún borde
            keep = (0 if r == 2 else 3, 3, S - 3, S - 3)
            clean = Image.new("RGBA", (S, S))
            clean.paste(cell.crop(keep), keep[:2])
            cell = clean
        box = cell.getchannel("A").point(lambda v: 255 * (v > 40)).getbbox()
        if not box:
            # el último cuadro puede quedar vacío: ya se apagó
            if c < 3:
                sys.exit(f"La casilla {i + 1} está vacía")
            continue
        if r == 1 and c < 3 and box[2] < S - 2:
            # un brazo que no llega al otro lado: se repite su primer cuarto, en espejo para que no se note la unión
            part = cell.crop((0, 0, S // 4, S))
            for k in range(4):
                cell.paste(part if k % 2 == 0 else part.transpose(Image.Transpose.FLIP_LEFT_RIGHT), (k * S // 4, 0))
        elif r == 3:
            art = cell.crop(box)
            cell = Image.new("RGBA", (S, S))
            cell.paste(art, ((S - art.width) // 2, (S - art.height) // 2))
        out.paste(cell, (c * S, r * S))
    return out


def dark_ground(a):
    """Las insignias llegaron sobre un fondo oscuro liso, no verde: solo es fondo lo que se toca con el borde."""
    ground = np.median(np.concatenate([a[:3], a[-3:]]).reshape(-1, 3), axis=0)
    flat = Image.fromarray(np.where(np.abs(a - ground).max(axis=2) < 11, 255, 0).astype(np.uint8)).copy()
    h, w = a.shape[:2]
    # el borde, y los huecos de las asas del trofeo, que no llegan a él
    seeds = [(x, y) for x in range(0, w, 8) for y in (0, h - 1)] + [(x, y) for y in range(0, h, 8) for x in (0, w - 1)]
    seeds += [(int((x + 0.5) * w / 256), int((y + 0.5) * h / 256)) for x, y in ((18, 160), (46, 161))]
    for s in seeds:
        if flat.getpixel(s) == 255:
            ImageDraw.floodfill(flat, s, 128)
    return np.asarray(flat) == 128


def portraits(img):
    """El Androide va en su propia lámina, y la cruz roja sobre blanco es un emblema protegido: la Médica la lleva azul."""
    img = img.copy()
    if find("androide"):
        s = img.width // 4
        img.paste(load("androide").resize((s, s), Image.LANCZOS), (0, 2 * s))
    a = np.array(img)
    k = img.width / 256
    for box in ((152, 4, 168, 19), (166, 57, 175, 64)):
        x0, y0, x1, y1 = (round(v * k) for v in box)
        part = a[y0:y1, x0:x1].astype(float)
        red = (part[..., 0] > part[..., 1] * 1.12) & (part[..., 0] > part[..., 2] * 1.12)
        a[y0:y1, x0:x1][red] = a[y0:y1, x0:x1][red][:, ::-1]
    return Image.fromarray(a)


def uniform(name):
    """Un uniforme a su resolución real: 64 píxeles por postura, y 50 el pirata."""
    n = 200 if name == "uniforme-pirata" else 256
    a = native(load(name), n, n)
    out = keyed(a)
    # 50 no encaja en las casillas de 64: se guarda ampliado para que se reduzca sin deformarse
    return out.resize((800, 800), Image.NEAREST) if n == 200 else out


def shop(only=""):
    """Convierte las láminas de cosméticos que haya y anota cuáles están listas."""
    ART.mkdir(parents=True, exist_ok=True)
    ready = [n for n in SHEETS + BLASTS + CARDS + POSTERS + SKINS if find(n)]
    urls = {}
    for name in ready:
        path = ART / f"{name}.{'png' if name in SKINS else 'webp'}"
        # la huella cambia con el dibujo: nadie se queda con el anterior guardado en el navegador
        stamp = lambda: f"/arte/{path.name}?{hashlib.sha1(path.read_bytes()).hexdigest()[:8]}"
        if not name.startswith(only) and path.exists():
            urls[name] = stamp()
            continue
        img = load(name)
        if name not in POSTERS and abs(img.width - img.height) > img.width * 0.02:
            sys.exit(f"{name} mide {img.width}x{img.height}: la lámina tiene que ser cuadrada")
        if name in SKINS:
            save(uniform(name), path)
        elif name in BLASTS:
            blast(img).save(path, quality=90, method=6)
        elif name in SHEETS:
            img = portraits(img) if name == "retratos-1" else img
            cutout(img, 1024, dark_ground if name == "insignias" else is_green).save(path, quality=88, method=6)
        else:
            w = 1400 if name in CARDS else 1440
            img.resize((w, round(w * img.height / img.width)), Image.LANCZOS).save(path, quality=84, method=6)
        urls[name] = stamp()
        print(f"{path.name}  {path.stat().st_size // 1024} KB")
    manifest = WEB / "lib" / "art.ts"
    head = manifest.read_text(encoding="utf8").splitlines()[0]
    rows = "".join(f"  '{n}': '{u}',\n" for n, u in urls.items())
    manifest.write_text(f"{head}\nexport const ART: Readonly<Record<string, string>> = {{\n{rows}}};\n", encoding="utf8", newline="\n")
    missing = [n for n in SHEETS + BLASTS + CARDS + POSTERS + SKINS if n not in ready]
    print(f"Listas: {len(ready)}. Faltan: {', '.join(missing) or 'ninguna'}")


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
    sheets = [Image.open(ART / f"{n}.png").convert("RGBA") for n in ("recluta", "bombas", "mapas")]
    war(*sheets).save(ART / "modo-guerra.webp", quality=86, method=6)
    # A 160 px por dibujo: la palanca y el botón se ven grandes en el celular
    save(keyed(np.asarray(load("controles").resize((640, 640), Image.BOX), dtype=float)), ART / "controles.png")
    save(keyed(np.asarray(load("iconos").resize((640, 640), Image.BOX), dtype=float)), ART / "iconos.png")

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
    if "tienda" not in sys.argv:
        main()
    shop(sys.argv[2] if len(sys.argv) > 2 else "")
