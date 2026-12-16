# Cambia el fondo de una foto de calzado por el fondo rosado de estudio de la tienda.
# Lo corre GitHub Actions (.github/workflows/fondo.yml) cuando el editor lo pide con el botón
# "✨ Cambiar solo el fondo". Pasos:
#   1. CLIPSeg (busca "zapatos" en la foto) → recuadro del calzado, para dejar afuera la caja, la mano o el pasto
#   2. rembg con birefnet-general (la misma IA que usa Claude con .claude/fotos-fondo.py) recorta el calzado
#   3. Se pone sobre el fondo de estudio con sombrita (igual que fotos-fondo.py). El calzado no se toca.
# Uso: python fondo.py <foto de entrada> <foto de salida>
import sys, os, json, subprocess, numpy as np, cv2, onnxruntime as ort
from PIL import Image, ImageOps, ImageFilter, ImageEnhance
from rembg import remove, new_session

CLIPSEG = os.environ.get("CLIPSEG", os.path.expanduser("~/.cache/clipseg/model_quantized.onnx"))
LADO = 1400

def recuadro_del_calzado(im):
    """Recuadro (x0, y0, x1, y1) donde CLIPSeg ve calzado, con un margen. None si no encuentra nada claro."""
    s = ort.InferenceSession(CLIPSEG, providers=["CPUExecutionProvider"])
    # "a photo of shoes", "footwear", "box" (tokens de CLIP, para no depender del tokenizador)
    ids = np.array([[49406, 320, 1125, 539, 4079, 49407], [49406, 22772, 49407, 49407, 49407, 49407], [49406, 2063, 49407, 49407, 49407, 49407]], np.int64)
    mask = np.array([[1] * 6, [1, 1, 1, 0, 0, 0], [1, 1, 1, 0, 0, 0]], np.int64)
    media = np.array([0.48145466, 0.4578275, 0.40821073], np.float32); desvio = np.array([0.26862954, 0.26130258, 0.27577711], np.float32)
    x = np.asarray(im.resize((352, 352), Image.BICUBIC), np.float32) / 255
    x = ((x - media) / desvio).transpose(2, 0, 1)[None]
    p = 1 / (1 + np.exp(-s.run(None, {"input_ids": ids, "pixel_values": x, "attention_mask": mask})[0]))
    zapato, caja = np.maximum(p[0], p[1]), p[2]
    if zapato.max() < 0.15: return None
    m = ((zapato > 0.35 * zapato.max()) & (zapato > caja)).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    if n < 2: return None
    grande = st[1:, 4].max()
    ys, xs = np.nonzero(np.isin(lab, [i for i in range(1, n) if st[i, 4] >= grande * 0.15]))
    W, H = im.size
    x0, x1 = xs.min() / 352 * W, (xs.max() + 1) / 352 * W
    y0, y1 = ys.min() / 352 * H, (ys.max() + 1) / 352 * H
    mx, my = (x1 - x0) * 0.14, (y1 - y0) * 0.14   # margen: CLIPSeg es aproximado y no hay que cortar el calzado
    return (max(0, int(x0 - mx)), max(0, int(y0 - my)), min(W, int(x1 + mx)), min(H, int(y1 + my)))

def fondo(W, H):
    y = np.linspace(0, 1, H)[:, None]; x = np.linspace(-1, 1, W)[None, :]
    top = np.array([252, 246, 248.]); bot = np.array([238, 226, 231.])
    t = np.clip(y * 1.1, 0, 1)[..., None]
    img = top * (1 - t) + bot * t
    return Image.fromarray(np.clip(img * (1 - 0.05 * (x ** 2)[..., None]), 0, 255).astype(np.uint8))

def recortar(im, caja):
    """Recorta el calzado dentro de `caja`. Devuelve (recorte RGBA, lados de la caja que toca el calzado).
    Corre en un proceso aparte: la IA usa mucha memoria y así se libera entera antes del próximo intento."""
    im.save("_tmp_in.png")
    r = subprocess.run([sys.executable, __file__, "--recortar", "_tmp_in.png", json.dumps(caja), "_tmp_out.png"], capture_output=True, text=True)
    if r.returncode: raise SystemExit(r.stderr.strip().splitlines()[-1] if r.stderr.strip() else "No se pudo recortar el calzado.")
    return Image.open("_tmp_out.png").copy(), json.loads(r.stdout.strip().splitlines()[-1])

def recortar_aca(im, caja):
    sub = im.crop(tuple(caja)) if caja else im
    k = LADO / max(sub.size) * 0.86
    sub = sub.resize((max(1, round(sub.width * k)), max(1, round(sub.height * k))), Image.LANCZOS)
    A = np.array(remove(sub, session=new_session("birefnet-general"), post_process_mask=True))
    n, lab, st, _ = cv2.connectedComponentsWithStats((A[..., 3] > 30).astype(np.uint8), 8)
    if n < 2: raise SystemExit("La IA no encontró el calzado en esta foto. Probá con otra foto, con el calzado más grande y en el centro.")
    mayor = st[1:, 4].max()
    for i in range(1, n):
        if st[i, 4] < mayor * 0.03: A[lab == i, 3] = 0
    M = A[..., 3] > 200
    toca = dict(t=bool(M[:4].any()), b=bool(M[-4:].any()), l=bool(M[:, :4].any()), r=bool(M[:, -4:].any()))
    return Image.fromarray(A), toca

def procesar(entrada, salida):
    im = ImageOps.exif_transpose(Image.open(entrada)).convert("RGB")
    im.thumbnail((2000, 2000), Image.LANCZOS)
    W, H = im.size
    caja = recuadro_del_calzado(im)
    for intento in range(3):
        print("recuadro", caja)
        cut, toca = recortar(im, caja)
        print("toca borde", toca)
        if not caja: break
        # Si el calzado toca un borde del recuadro que no es el borde de la foto, el recuadro quedó corto: se agranda y se repite
        x0, y0, x1, y1 = caja; dx, dy = (x1 - x0) * 0.3, (y1 - y0) * 0.3
        nueva = (max(0, int(x0 - dx)) if toca["l"] else x0, max(0, int(y0 - dy)) if toca["t"] else y0,
                 min(W, int(x1 + dx)) if toca["r"] else x1, min(H, int(y1 + dy)) if toca["b"] else y1)
        if nueva == caja: break
        caja = nueva
    if caja:   # para ubicarlo: solo cuentan los bordes que son de verdad el borde de la foto
        toca = dict(t=toca["t"] and caja[1] == 0, b=toca["b"] and caja[3] == H, l=toca["l"] and caja[0] == 0, r=toca["r"] and caja[2] == W)
    a = cut.split()[3]
    cut = cut.crop(a.getbbox())
    bg = fondo(LADO, LADO)
    marg = 0.9 if any(toca.values()) else 0.81
    k2 = min(LADO * marg / cut.width, LADO * marg / cut.height)
    if toca["t"] and toca["b"]: k2 = min(LADO * 0.95 / cut.width, LADO / cut.height)
    cut = cut.resize((round(cut.width * k2), round(cut.height * k2)), Image.LANCZOS)
    x = (LADO - cut.width) // 2; y = round(LADO * 0.52 - cut.height / 2)
    if toca["b"]: y = LADO - cut.height
    if toca["t"]: y = 0
    if toca["l"] and not toca["r"]: x = 0
    if toca["r"] and not toca["l"]: x = LADO - cut.width
    sh = Image.new("L", (LADO, LADO), 0)
    sh.paste(cut.split()[3].point(lambda v: 255 if v > 100 else 0), (x + 10, y + 18))
    sh = sh.filter(ImageFilter.GaussianBlur(26)).point(lambda v: int(v * 0.28))
    bg = Image.composite(Image.new("RGB", (LADO, LADO), (120, 90, 100)), bg, sh)
    bg.paste(cut, (x, y), cut)
    ImageEnhance.Contrast(bg).enhance(1.03).save(salida, quality=88, optimize=True, progressive=True)

if __name__ == "__main__":
    if sys.argv[1] == "--recortar":
        cut, toca = recortar_aca(Image.open(sys.argv[2]).convert("RGB"), json.loads(sys.argv[3]))
        cut.save(sys.argv[4]); print(json.dumps(toca))
    else:
        procesar(sys.argv[1], sys.argv[2])
