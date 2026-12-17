#!/usr/bin/env python3
"""Publica versiones como reels de prueba de Instagram y mide cuál anduvo mejor.

Corre en GitHub Actions (.github/workflows/reels.yml). Solo usa la librería estándar.

    python3 reels/instagram.py publicar CARPETA     # CARPETA con variantes.json + los .mp4
    python3 reels/instagram.py medir CARPETA        # lee publicados.json y suma las métricas

Variables (secretos del repo en GitHub):
    IG_TOKEN     token de acceso de la cuenta de Instagram (largo plazo, 60 días)
    IG_USER_ID   id de la cuenta de Instagram (opcional: si falta se pide con /me)
    IG_HOST      graph.instagram.com (login con Instagram, por defecto) o graph.facebook.com
    IG_VERSION   versión de la API (por defecto v23.0)
    IG_GRADUAR   MANUAL (por defecto: vos decidís cuál pasa al perfil) o SS_PERFORMANCE
                 (Instagram lo pasa solo al perfil si anda bien)
"""
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

HOST = os.environ.get("IG_HOST", "graph.instagram.com")
VER = os.environ.get("IG_VERSION", "v23.0")
TOKEN = os.environ.get("IG_TOKEN", "")
API = f"https://{HOST}/{VER}"


def pedir(metodo, url, datos=None, headers=None, cuerpo=None):
    if datos is not None:
        cuerpo = urllib.parse.urlencode(datos).encode()
    req = urllib.request.Request(url, data=cuerpo, method=metodo, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        detalle = e.read().decode(errors="replace")
        raise RuntimeError(f"{metodo} {url.split('?')[0]} -> {e.code}: {detalle}") from None


def api(metodo, ruta, **params):
    params["access_token"] = TOKEN
    if metodo == "GET":
        return pedir("GET", f"{API}/{ruta}?{urllib.parse.urlencode(params)}")
    return pedir("POST", f"{API}/{ruta}", datos=params)


def usuario():
    uid = os.environ.get("IG_USER_ID")
    if uid:
        return uid
    return api("GET", "me", fields="user_id,username").get("user_id") or api("GET", "me", fields="id")["id"]


def publicar_uno(uid, archivo, caption, graduar):
    # 1) contenedor de reel de prueba con subida directa (no hace falta que el video esté en una web)
    cont = api("POST", f"{uid}/media", media_type="REELS", upload_type="resumable",
               caption=caption,
               trial_params=json.dumps({"graduation_strategy": graduar}))
    cid = cont["id"]
    # 2) subir el archivo
    tam = os.path.getsize(archivo)
    uri = cont.get("uri") or f"https://rupload.facebook.com/ig-api-upload/{VER}/{cid}"
    with open(archivo, "rb") as f:
        pedir("POST", uri, cuerpo=f.read(), headers={
            "Authorization": f"OAuth {TOKEN}", "offset": "0", "file_size": str(tam)})
    # 3) esperar a que Instagram lo procese
    for _ in range(60):
        st = api("GET", cid, fields="status_code,status")
        if st.get("status_code") == "FINISHED":
            break
        if st.get("status_code") in ("ERROR", "EXPIRED"):
            raise RuntimeError(f"Instagram no pudo procesar {archivo}: {st}")
        time.sleep(10)
    else:
        raise RuntimeError(f"{archivo}: Instagram tardó demasiado en procesarlo")
    # 4) publicar
    pub = api("POST", f"{uid}/media_publish", creation_id=cid)
    mid = pub["id"]
    info = api("GET", mid, fields="permalink,timestamp")
    return {"media_id": mid, "link": info.get("permalink"), "publicado": info.get("timestamp")}


def publicar(carpeta):
    datos = json.load(open(os.path.join(carpeta, "variantes.json"), encoding="utf-8"))
    ruta_pub = os.path.join(carpeta, "publicados.json")
    hechos = json.load(open(ruta_pub)) if os.path.exists(ruta_pub) else {}
    uid = usuario()
    graduar = os.environ.get("IG_GRADUAR", "MANUAL")
    errores = 0
    for v in datos["variantes"]:
        if v["id"] in hechos:
            print(f"{v['id']}: ya estaba publicado")
            continue
        try:
            res = publicar_uno(uid, os.path.join(carpeta, v["archivo"]), v.get("caption", ""), graduar)
        except Exception as e:  # sigue con las demás y avisa al final
            errores += 1
            print(f"::error::{v['id']}: {e}")
            continue
        res.update({"gancho": v.get("gancho"), "duracion": v.get("duracion")})
        hechos[v["id"]] = res
        json.dump(hechos, open(ruta_pub, "w"), ensure_ascii=False, indent=1)
        print(f"{v['id']}: publicado como reel de prueba -> {res['link']}")
        time.sleep(20)
    if errores:
        sys.exit(1)


METRICAS = ["views", "reach", "likes", "comments", "shares", "saved", "total_interactions"]


def medir(carpeta):
    ruta_pub = os.path.join(carpeta, "publicados.json")
    hechos = json.load(open(ruta_pub))
    filas = []
    for vid, r in hechos.items():
        m = {}
        try:
            res = api("GET", f"{r['media_id']}/insights", metric=",".join(METRICAS))
            m = {x["name"]: (x.get("values") or [{}])[0].get("value", 0) for x in res.get("data", [])}
        except Exception as e:
            print(f"::warning::{vid}: {e}")
        r["metricas"] = m
        r["medido"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        filas.append((m.get("views", 0), vid, r))
    json.dump(hechos, open(ruta_pub, "w"), ensure_ascii=False, indent=1)
    filas.sort(reverse=True)
    lineas = ["| Versión | Vistas | Alcance | Me gusta | Compartidos | Guardados | Link |", "|---|---|---|---|---|---|---|"]
    for vistas, vid, r in filas:
        m = r["metricas"]
        lineas.append(f"| {vid} — {r.get('gancho') or ''} | {vistas} | {m.get('reach', '')} | {m.get('likes', '')} "
                      f"| {m.get('shares', '')} | {m.get('saved', '')} | {r.get('link') or ''} |")
    tabla = "\n".join(lineas)
    open(os.path.join(carpeta, "ranking.md"), "w").write(tabla + "\n")
    print(tabla)
    return filas


if __name__ == "__main__":
    if not TOKEN:
        sys.exit("Falta IG_TOKEN (secreto del repo)")
    accion, carpeta = sys.argv[1], sys.argv[2]
    {"publicar": publicar, "medir": medir}[accion](carpeta)
