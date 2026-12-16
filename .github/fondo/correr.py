# Lo corre .github/workflows/fondo.yml: baja la foto que mandó el editor, le cambia el fondo y la devuelve.
# Si algo falla, le avisa al editor con el error (así no se queda esperando).
import os, sys, json, base64, traceback, urllib.request

URL = os.environ["FONDO_URL"]   # /api/stock?op=fondo&job=…&t=… (de la tienda que lo pidió)
JOB, TICKET = os.environ["FONDO_JOB"], os.environ["FONDO_TICKET"]
if not URL.startswith(("https://", "http://127.0.0.1")): sys.exit("URL rara")

PRUEBA = os.environ.get("FONDO_PRUEBA") == "si"   # prueba a mano: procesa una foto pública y no devuelve nada

def devolver(datos):
    if PRUEBA: return print("prueba: no se devuelve", list(datos))
    datos.update(job=JOB, ticket=TICKET)
    r = urllib.request.Request(URL, data=json.dumps(datos).encode(), headers={"Content-Type": "application/json", "User-Agent": "nacireina-fondo"}, method="POST")
    print("respuesta", urllib.request.urlopen(r, timeout=60).status)

try:
    with urllib.request.urlopen(urllib.request.Request(URL, headers={"User-Agent": "nacireina-fondo"}), timeout=60) as r, open("entrada.jpg", "wb") as f:
        f.write(r.read())
    sys.path.insert(0, os.path.dirname(__file__))
    import fondo
    fondo.procesar("entrada.jpg", "salida.jpg")
    devolver({"imagen": base64.b64encode(open("salida.jpg", "rb").read()).decode()})
except SystemExit as e:
    devolver({"error": str(e) or "No se pudo cambiar el fondo."}); raise
except Exception:
    traceback.print_exc()
    devolver({"error": "No se pudo cambiar el fondo de esta foto. Probá con otra o elegí “Que entre entera”."})
    sys.exit(1)
