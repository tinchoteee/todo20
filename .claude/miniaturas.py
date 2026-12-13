"""Miniaturas del editor: fotos/mini/<nombre>.webp (160 px) para cada fotos/*.jpg|png.
Correr después de agregar o cambiar fotos: python3 .claude/miniaturas.py
Si falta una miniatura, el editor usa la foto grande (anda igual, más lento)."""
from pathlib import Path
from PIL import Image
raiz = Path(__file__).resolve().parent.parent / "fotos"
(raiz / "mini").mkdir(exist_ok=True)
n = 0
for f in sorted(raiz.iterdir()):
    if f.suffix.lower() not in (".jpg", ".jpeg", ".png", ".webp") or not f.is_file():
        continue
    dest = raiz / "mini" / (f.stem + ".webp")
    if dest.exists() and dest.stat().st_mtime >= f.stat().st_mtime:
        continue
    im = Image.open(f).convert("RGB")
    im.thumbnail((160, 160), Image.LANCZOS)
    im.save(dest, "WEBP", quality=78)
    n += 1
print(f"{n} miniaturas nuevas en {raiz / 'mini'}")
