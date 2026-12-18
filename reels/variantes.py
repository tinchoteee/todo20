#!/usr/bin/env python3
"""Arma varias versiones de un mismo video para probarlas como reels de prueba.

Uso:
    python3 reels/variantes.py VIDEO PLAN.json CARPETA_SALIDA

PLAN.json (lo escribe Claude mirando el video):
{
  "marca": "powerup" | "nacireina",
  "subtitulos": true,               # transcribe la voz y la pone abajo (si hay voz)
  "transcripcion": "ruta.json",     # opcional: la transcripción ya corregida, [[ini, fin, texto], ...]
  "variantes": [
    {
      "id": "v1",
      "gancho": "Texto grande de los primeros segundos",
      "gancho_hasta": 2.8,          # segundos que se ve el gancho
      "inicio": 0,                  # desde qué segundo del video arranca
      "fin": null,                  # hasta qué segundo (null = hasta el final)
      "tramos": [[0, 12], [40, 55]],# o varios pedazos en orden (pisa inicio/fin)
      "teaser": null,               # segundo del mejor momento: se muestra 1,2 s antes de arrancar
      "velocidad": 1.0,             # 1.1 = 10 % más rápido
      "zoom": true,                 # zoom que se abre al arrancar
      "cierre": "Texto de los últimos 3 s (precio, oferta, link en la bio)",
      "caption": "Texto del posteo"
    }
  ]
}

Salida: CARPETA_SALIDA/<id>.mp4 (1080x1920, 30 fps, H.264 + AAC) y
CARPETA_SALIDA/variantes.json con el caption de cada una (lo usa publicar.py).
"""
import json
import os
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw, ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__))
FUENTES = os.path.join(AQUI, "fuentes")
W, H = 1080, 1920

ESTILOS = {
    # POWER UP: blanco y negro, Anton para el gancho, Archivo para subtítulos
    "powerup": {
        "gancho": ("Anton-Regular.ttf", None, 96),
        "gancho_fondo": (255, 255, 255, 255), "gancho_tinta": (14, 14, 14, 255),
        "texto": ("Archivo.ttf", b"ExtraBold", 62),
        "sub_tinta": (255, 255, 255, 255), "sub_borde": (0, 0, 0, 255),
        "cierre_fondo": (14, 14, 14, 235), "cierre_tinta": (255, 255, 255, 255),
        "mayusculas": True,
    },
    # Nací Reina: rosa, DM Serif Display para el gancho, Figtree para el resto
    "nacireina": {
        "gancho": ("DMSerifDisplay-Regular.ttf", None, 92),
        "gancho_fondo": (255, 255, 255, 255), "gancho_tinta": (214, 31, 105, 255),
        "texto": ("Figtree.ttf", b"ExtraBold", 62),
        "sub_tinta": (255, 255, 255, 255), "sub_borde": (0, 0, 0, 255),
        "cierre_fondo": (214, 31, 105, 240), "cierre_tinta": (255, 255, 255, 255),
        "mayusculas": False,
    },
}


def fuente(spec, tam=None):
    archivo, variacion, base = spec
    f = ImageFont.truetype(os.path.join(FUENTES, archivo), tam or base)
    if variacion:
        f.set_variation_by_name(variacion)
    return f


def cortar_lineas(draw, texto, f, ancho_max):
    palabras, lineas, actual = texto.split(), [], ""
    for p in palabras:
        prueba = (actual + " " + p).strip()
        if draw.textlength(prueba, font=f) <= ancho_max or not actual:
            actual = prueba
        else:
            lineas.append(actual)
            actual = p
    if actual:
        lineas.append(actual)
    return lineas


def placa(texto, spec, tinta, fondo=None, borde=None, ancho_max=900, ruta=None, max_lineas=4):
    """Dibuja un texto centrado en un PNG transparente de 1080 de ancho.

    Con fondo: cada línea en su caja redondeada (estilo TikTok/Reels).
    Con borde: letras con contorno (subtítulos)."""
    tam = spec[2]
    tmp = Image.new("RGBA", (W, 10))
    d = ImageDraw.Draw(tmp)
    while True:
        f = fuente(spec, tam)
        lineas = cortar_lineas(d, texto, f, ancho_max)
        if len(lineas) <= max_lineas or tam < 40:
            break
        tam -= 6
    asc, desc = f.getmetrics()
    alto_linea = asc + desc
    pad_x, pad_y, sep = (34, 14, 10) if fondo else (0, 0, 4)
    alto = len(lineas) * (alto_linea + 2 * pad_y + sep) + 20
    img = Image.new("RGBA", (W, alto), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    y = 10
    for ln in lineas:
        ancho = d.textlength(ln, font=f)
        x = (W - ancho) / 2
        if fondo:
            d.rounded_rectangle([x - pad_x, y, x + ancho + pad_x, y + alto_linea + 2 * pad_y],
                                radius=18, fill=fondo)
            d.text((x, y + pad_y), ln, font=f, fill=tinta)
        else:
            d.text((x, y), ln, font=f, fill=tinta, stroke_width=7, stroke_fill=borde)
        y += alto_linea + 2 * pad_y + sep
    img.save(ruta)
    return img.size


def _t_ass(t):
    cs = int(round(t * 100))
    return f"{cs // 360000}:{cs // 6000 % 60:02d}:{cs // 100 % 60:02d}.{cs % 100:02d}"


def escribir_ass(ruta, eventos, est):
    familia = est["texto"][0].rsplit(".", 1)[0]
    tam = est["texto"][2] + 12
    lineas = [
        "[Script Info]", "ScriptType: v4.00+", f"PlayResX: {W}", f"PlayResY: {H}", "WrapStyle: 0", "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic,"
        " Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment,"
        " MarginL, MarginR, MarginV, Encoding",
        f"Style: Sub,{familia},{tam},&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,6,2,2,90,90,520,1",
        "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]
    for a, b, txt in eventos:
        txt = txt.replace("\\", "").replace("{", "(").replace("}", ")").replace("\n", " ")
        lineas.append(f"Dialogue: 0,{_t_ass(a)},{_t_ass(b)},Sub,,0,0,0,,{txt}")
    open(ruta, "w", encoding="utf-8").write("\n".join(lineas) + "\n")


def duracion(video):
    out = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                   "-of", "default=nw=1:nk=1", video])
    return float(out.strip())


def tiene_audio(video):
    out = subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "a",
                                   "-show_entries", "stream=index", "-of", "csv=p=0", video])
    return bool(out.strip())


def transcribir(video):
    """Devuelve [(inicio, fin, texto)] en tiempos del video original, de a 2-4 palabras."""
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        print("Sin faster-whisper: van sin subtítulos")
        return []
    import numpy as np
    crudo = subprocess.run(["ffmpeg", "-v", "error", "-i", video, "-ac", "1", "-ar", "16000",
                            "-f", "f32le", "-"], capture_output=True, check=True).stdout
    audio = np.frombuffer(crudo, dtype=np.float32)
    modelo = WhisperModel(os.environ.get("WHISPER_MODELO", "small"), device="cpu", compute_type="int8")
    segs, info = modelo.transcribe(audio, language="es", word_timestamps=True, vad_filter=True)
    palabras = [w for s in segs for w in (s.words or [])]
    trozos, actual = [], []
    for w in palabras:
        actual.append(w)
        txt = " ".join(x.word.strip() for x in actual)
        if len(actual) >= 4 or len(txt) > 22 or w.word.strip().endswith((".", ",", "?", "!")):
            trozos.append((actual[0].start, actual[-1].end, txt))
            actual = []
    if actual:
        trozos.append((actual[0].start, actual[-1].end, " ".join(x.word.strip() for x in actual)))
    return trozos


def armar(video, v, est, subs, carpeta, tmpdir, total):
    vid = v["id"]
    vel = float(v.get("velocidad") or 1.0)
    # Tramos del video original que van, en orden. Por defecto [inicio, fin].
    tramos = [list(map(float, t)) for t in (v.get("tramos") or [])]
    if not tramos:
        tramos = [[float(v.get("inicio") or 0), float(v.get("fin") or total)]]
    if v.get("teaser") is not None:
        t0 = max(0.0, float(v["teaser"]) - 0.2)
        tramos.insert(0, [t0, min(total, t0 + 1.2)])
    tramos = [[max(0, a), min(total, b)] for a, b in tramos if b > a]
    dur = sum(b - a for a, b in tramos) / vel
    audio = tiene_audio(video)

    def t_salida(t_orig):
        """Tiempos de salida donde se ve el segundo t_orig del original (puede estar en varios tramos)."""
        res, acum = [], 0.0
        for a, b in tramos:
            if a <= t_orig <= b:
                res.append((acum + t_orig - a) / vel)
            acum += b - a
        return res

    # Placas de texto
    capas = []  # (png, desde, hasta, y)
    hasta_gancho = 0
    if v.get("gancho"):
        txt = v["gancho"].upper() if est["mayusculas"] else v["gancho"]
        png = os.path.join(tmpdir, f"{vid}-gancho.png")
        placa(txt, est["gancho"], est["gancho_tinta"], fondo=est["gancho_fondo"], ruta=png)
        hasta_gancho = float(v.get("gancho_hasta") or 2.8)
        capas.append((png, 0, hasta_gancho, 300))
    desde_cierre = dur + 1
    if v.get("cierre"):
        png = os.path.join(tmpdir, f"{vid}-cierre.png")
        _, alto = placa(v["cierre"], est["texto"], est["cierre_tinta"], fondo=est["cierre_fondo"], ruta=png)
        desde_cierre = max(0, dur - float(v.get("cierre_dura") or 3))
        capas.append((png, desde_cierre, dur + 1, 300))
    eventos = []  # subtítulos en tiempos de salida, van en un .ass (libass: mucho más rápido que una imagen por frase)
    for a, b, txt in subs:
        inicios, fines = t_salida(a), t_salida(b)
        for ta in inicios:
            tb = next((f for f in fines if f > ta), ta + (b - a) / vel)
            tb = min(tb, ta + (b - a) / vel)
            ta2, tb2 = max(ta, hasta_gancho), min(tb, desde_cierre)
            if tb2 - ta2 >= 0.15:
                eventos.append((ta2, tb2, txt))
    ass = None
    if eventos:
        ass = os.path.join(tmpdir, f"{vid}.ass")
        escribir_ass(ass, eventos, est)

    filtros = []
    n = len(tramos)
    for k, (a, b) in enumerate(tramos):
        filtros.append(f"[0:v]trim={a:.3f}:{b:.3f},setpts=PTS-STARTPTS[t{k}v]")
        if audio:
            filtros.append(f"[0:a]atrim={a:.3f}:{b:.3f},asetpts=PTS-STARTPTS[t{k}a]")
    if audio:
        filtros.append("".join(f"[t{k}v][t{k}a]" for k in range(n)) + f"concat=n={n}:v=1:a=1[jv][ja]")
        filtros.append(f"[ja]atempo={vel}[a0]" if vel != 1 else "[ja]anull[a0]")
    else:
        filtros.append("".join(f"[t{k}v]" for k in range(n)) + f"concat=n={n}:v=1:a=0[jv]")
    zoom = ""
    if v.get("zoom"):
        # arranca 12 % más cerca y se abre en 0,8 s (solo escala + recorte, rápido)
        zoom = (f",scale=w='trunc({W}*(1+0.12*max(0\\,1-(t)/0.8))/2)*2'"
                f":h='trunc({H}*(1+0.12*max(0\\,1-(t)/0.8))/2)*2':eval=frame,crop={W}:{H}")
    # 9:16 con fondo desenfocado si el original no es vertical
    filtros.append(
        f"[jv]setpts=PTS/{vel},fps=30,split[fa][fb];"
        f"[fa]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},boxblur=30:4,eq=brightness=-0.15[fondo];"
        f"[fb]scale={W}:{H}:force_original_aspect_ratio=decrease:flags=lanczos[frente];"
        f"[fondo][frente]overlay=(W-w)/2:(H-h)/2,setsar=1{zoom}"
        + (f",subtitles={ass}:fontsdir={FUENTES}" if ass else "") + "[v0]")

    entradas = ["-i", video]
    actual = "[v0]"
    for i, (png, a, b, y) in enumerate(capas):
        entradas += ["-loop", "1", "-t", f"{dur:.2f}", "-i", png]
        sig = f"[v{i + 1}]"
        filtros.append(f"{actual}[{i + 1}:v]overlay=0:{y}:enable='between(t,{a:.2f},{b:.2f})'{sig}")
        actual = sig

    salida = os.path.join(carpeta, f"{vid}.mp4")
    if not audio:  # Instagram necesita pista de audio: va silencio
        entradas += ["-f", "lavfi", "-t", f"{dur:.2f}", "-i", "anullsrc=r=44100:cl=stereo"]
    cmd = ["ffmpeg", "-y", "-v", "error", *entradas, "-filter_complex", ";".join(filtros),
           "-map", actual, "-map", "[a0]" if audio else f"{len(capas) + 1}:a",
           "-c:a", "aac", "-b:a", "128k", "-ar", "44100",
           "-t", f"{dur:.2f}", "-c:v", "libx264", "-preset", os.environ.get("PRESET", "veryfast"),
           "-crf", "22", "-pix_fmt", "yuv420p", "-movflags", "+faststart", salida]
    return cmd, salida, dur


def main():
    video, plan_ruta, carpeta = sys.argv[1:4]
    plan = json.load(open(plan_ruta, encoding="utf-8"))
    est = ESTILOS[plan.get("marca", "powerup")]
    os.makedirs(carpeta, exist_ok=True)
    total = duracion(video)
    if plan.get("transcripcion"):  # transcripción ya revisada a mano (lista de [inicio, fin, texto])
        subs = json.load(open(plan["transcripcion"], encoding="utf-8"))
    else:
        subs = transcribir(video) if plan.get("subtitulos", True) and tiene_audio(video) else []
    if not plan.get("subtitulos", True):
        subs = []
    if subs:
        json.dump(subs, open(os.path.join(carpeta, "transcripcion.json"), "w"), ensure_ascii=False, indent=1)
    resumen = []
    with tempfile.TemporaryDirectory() as tmpdir:
        for v in plan["variantes"]:
            cmd, salida, dur = armar(video, v, est, subs, carpeta, tmpdir, total)
            subprocess.run(cmd, check=True)
            print(f"{v['id']}: {dur:.1f} s -> {salida}")
            resumen.append({"id": v["id"], "archivo": os.path.basename(salida),
                            "gancho": v.get("gancho"), "caption": v.get("caption", ""),
                            "duracion": round(dur, 1)})
    json.dump({"marca": plan.get("marca"), "variantes": resumen},
              open(os.path.join(carpeta, "variantes.json"), "w"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
