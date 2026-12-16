// Cambiar el fondo de una foto con IA, dentro del navegador (gratis, la foto no sale de la compu hasta que se sube).
// Lo usa el editor (admin.js) cuando se elige "Cambiar el fondo con IA".
// IA: BiRefNet lite (licencia MIT, el mismo modelo que usaba Claude con rembg), en formato ONNX desde Hugging Face.
// Motor: onnxruntime-web con WebGPU (la placa de video de la compu).
// La IA se baja una sola vez (~115 MB) y queda guardada en el navegador (Cache Storage "nr-ia").
// Resultado: el calzado recortado sobre el fondo rosado de estudio de la tienda (degradé + sombrita), 1400 × 1400,
// igual que hace .claude/fotos-fondo.py. No se toca el calzado: solo se reemplaza lo de alrededor.

const ORT_VERSION = "1.22.0";
const ORT_URL = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;
const MODELO_URL = "https://huggingface.co/onnx-community/BiRefNet_lite-ONNX/resolve/main/onnx/model_fp16.onnx";
const TAM = 1024;   // la IA trabaja en 1024 × 1024

let sesion = null, ort = null;

// Baja la IA (o la toma de lo guardado) avisando el avance: progreso(texto)
async function bajarModelo(progreso) {
  let cache = null;
  try { cache = await caches.open("nr-ia"); } catch (e) { /* sin Cache Storage: se baja cada vez */ }
  const guardado = cache && await cache.match(MODELO_URL);
  if (guardado) { progreso("Preparando la IA…"); return new Uint8Array(await guardado.arrayBuffer()); }
  const r = await fetch(MODELO_URL);
  if (!r.ok) throw new Error("No se pudo bajar la IA (" + r.status + "). Revisá internet y probá de nuevo.");
  const total = Number(r.headers.get("content-length")) || 115000000;
  const lector = r.body.getReader(), partes = [];
  let llevo = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    partes.push(value); llevo += value.length;
    progreso(`Bajando la IA (solo la primera vez): ${Math.min(99, Math.round(llevo / total * 100))}%`);
  }
  const datos = new Uint8Array(llevo);
  let i = 0; for (const p of partes) { datos.set(p, i); i += p.length; }
  if (cache) { try { await cache.put(MODELO_URL, new Response(datos, { headers: { "Content-Type": "application/octet-stream" } })); } catch (e) { /* sin lugar: no pasa nada */ } }
  return datos;
}

// WebGPU de verdad (no el "de emergencia" por software). Sin placa de video la IA no entra en la memoria
// del navegador (con el procesador se queda sin memoria), así que se avisa y se usan las otras opciones.
// localStorage "nr-ia-gpu" = "forzar" acepta también el de emergencia (solo para probar).
async function hayPlacaDeVideo() {
  try {
    if (!navigator.gpu) return false;
    const a = await navigator.gpu.requestAdapter();
    if (a && localStorage.getItem("nr-ia-gpu") === "forzar") return true;
    if (!a || a.isFallbackAdapter || (a.info && a.info.isFallbackAdapter)) return false;
    if (!a.features.has("shader-f16")) return false;   // la IA trabaja con números de 16 bits
    return !/swiftshader|llvmpipe|software/i.test(JSON.stringify(a.info || {}));
  } catch (e) { return false; }
}

const SIN_PLACA = "Esta compu o este celular no tiene una placa de video que la IA pueda usar. Probá el cambio de fondo desde otra compu (o un celular nuevo), o elegí “Que entre entera” y mandame la foto.";
async function prepararIA(progreso) {
  if (sesion) return sesion;
  if (!(await hayPlacaDeVideo())) throw new Error(SIN_PLACA);
  progreso("Preparando la IA…");
  ort = await import(ORT_URL + "ort.webgpu.min.mjs");
  ort.env.wasm.wasmPaths = ORT_URL;
  const modelo = await bajarModelo(progreso);
  progreso("Preparando la IA…");
  try { sesion = await ort.InferenceSession.create(modelo, { executionProviders: ["webgpu"], graphOptimizationLevel: "all" }); }
  catch (e) { console.error("IA", e); throw new Error(SIN_PLACA); }
  return sesion;
}

// Máscara del calzado (0–255) en 1024 × 1024
async function mascara(img, progreso) {
  const s = await prepararIA(progreso);
  progreso("La IA está recortando el calzado…");
  const cv = new OffscreenCanvas(TAM, TAM), g = cv.getContext("2d");
  g.drawImage(img, 0, 0, TAM, TAM);
  const px = g.getImageData(0, 0, TAM, TAM).data, n = TAM * TAM;
  const media = [0.485, 0.456, 0.406], desvio = [0.229, 0.224, 0.225];
  const entrada = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) entrada[c * n + i] = (px[i * 4 + c] / 255 - media[c]) / desvio[c];
  const res = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", entrada, [1, 3, TAM, TAM]) });
  const sal = res[s.outputNames[0]].data;
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < n; i++) { if (sal[i] < min) min = sal[i]; if (sal[i] > max) max = sal[i]; }
  const logits = min < -0.01 || max > 1.01;   // si vienen "crudos", se pasan a 0–1
  const m = new Uint8ClampedArray(n);
  for (let i = 0; i < n; i++) { const v = logits ? 1 / (1 + Math.exp(-sal[i])) : sal[i]; m[i] = Math.round(v * 255); }
  return limpiarManchas(m);
}

// Saca manchitas sueltas (pedacitos de fondo que la IA confundió): se quedan las partes de al menos 3% de la más grande
function limpiarManchas(m) {
  const n = m.length, et = new Int32Array(n), tam = [0];
  let k = 0;
  const pila = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    if (m[i] <= 30 || et[i]) continue;
    k++; let cuenta = 0, sp = 0; pila[sp++] = i; et[i] = k;
    while (sp) {
      const j = pila[--sp]; cuenta++;
      const x = j % TAM, y = (j / TAM) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= TAM || yy >= TAM) continue;
        const q = yy * TAM + xx; if (m[q] > 30 && !et[q]) { et[q] = k; pila[sp++] = q; }
      }
    }
    tam.push(cuenta);
  }
  const mayor = Math.max(0, ...tam);
  for (let i = 0; i < n; i++) if (et[i] && tam[et[i]] < mayor * 0.03) m[i] = 0;
  return m;
}

// Fondo de estudio: degradé rosado de arriba a abajo con bordes apenas más oscuros (igual que fotos-fondo.py)
function fondoEstudio(L) {
  const cv = new OffscreenCanvas(L, L), g = cv.getContext("2d"), im = g.createImageData(L, L), d = im.data;
  for (let y = 0; y < L; y++) {
    const t = Math.min(1, y / (L - 1) * 1.1);
    const base = [252 * (1 - t) + 238 * t, 246 * (1 - t) + 226 * t, 248 * (1 - t) + 231 * t];
    for (let x = 0; x < L; x++) {
      const u = x / (L - 1) * 2 - 1, v = 1 - 0.05 * u * u, o = (y * L + x) * 4;
      d[o] = base[0] * v; d[o + 1] = base[1] * v; d[o + 2] = base[2] * v; d[o + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);
  return cv;
}

// ¿Celular o tablet? Ahí la IA no entra en la memoria del navegador (la página se cierra sola),
// así que no se corre: en el iPhone se usa el recorte del propio teléfono (mantener apretado el calzado en Fotos → Copiar).
export function esCelular() {
  const ua = navigator.userAgent || "";
  if (navigator.userAgentData && navigator.userAgentData.mobile) return true;
  if (/iPhone|iPad|iPod|Android|Mobile/i.test(ua)) return true;
  return /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;   // iPad que se hace pasar por Mac
}

// ¿La foto ya viene recortada (con fondo transparente, como la que copia el iPhone)?
export function tieneTransparencia(img) {
  const T = 200, cv = new OffscreenCanvas(T, T), g = cv.getContext("2d");
  g.drawImage(img, 0, 0, T, T);
  const d = g.getImageData(0, 0, T, T).data;
  let transp = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 128) transp++;
  return transp > T * T * 0.03;
}

// img: ImageBitmap o <img>. Devuelve un canvas de L × L con el calzado sobre el fondo de estudio.
export async function cambiarFondo(img, progreso = () => {}, L = 1400) {
  if (esCelular()) throw new Error(EN_CELU);
  const W = img.width, H = img.height;
  let m;
  try { m = await mascara(img, progreso); }
  catch (e) {
    if (e instanceof Error && /placa de video|bajar la IA/.test(e.message)) throw e;
    console.error("IA", e);
    throw new Error("La IA no pudo con esta foto (" + (e && e.message || e) + "). Probá de nuevo; si sigue igual, elegí “Que entre entera”.");
  }
  progreso("Armando la foto…");
  // Máscara al tamaño de la foto
  const mc = new OffscreenCanvas(TAM, TAM), mg = mc.getContext("2d"), md = mg.createImageData(TAM, TAM);
  for (let i = 0; i < m.length; i++) { md.data[i * 4 + 3] = m[i]; }
  mg.putImageData(md, 0, 0);
  const rec = new OffscreenCanvas(W, H), rg = rec.getContext("2d");
  rg.drawImage(img, 0, 0);
  rg.globalCompositeOperation = "destination-in";
  rg.imageSmoothingQuality = "high";
  rg.drawImage(mc, 0, 0, W, H);
  return ponerEnEstudio(rec, L);
}
export const EN_CELU = "En el celular la IA no entra en la memoria. Usá el recorte del iPhone (pasos de abajo): queda igual de bien y no toca el calzado.";

// Calzado ya recortado (fondo transparente) → sobre el fondo de estudio, centrado y con sombrita (como fotos-fondo.py).
// No se toca el calzado: solo se achica/agranda entero.
export function ponerEnEstudio(rec, L = 1400) {
  const W = rec.width, H = rec.height;
  // Recuadro del calzado (mirando una copia chica) y si toca los bordes
  const T = 1024, k0 = Math.min(1, T / Math.max(W, H)), cw = Math.max(1, Math.round(W * k0)), ch = Math.max(1, Math.round(H * k0));
  const chico = new OffscreenCanvas(cw, ch), cg = chico.getContext("2d");
  cg.drawImage(rec, 0, 0, cw, ch);
  const a = cg.getImageData(0, 0, cw, ch).data;
  let x0 = cw, y0 = ch, x1 = -1, y1 = -1;
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (a[(y * cw + x) * 4 + 3] > 200) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) throw new Error("No encontré el calzado en esta foto. Probá con otra, con el calzado más grande y en el centro.");
  const toca = { t: y0 < 3, b: y1 > ch - 4, l: x0 < 3, r: x1 > cw - 4 };
  const bx = Math.max(0, Math.floor(x0 / k0)), by = Math.max(0, Math.floor(y0 / k0));
  const bw = Math.min(W, Math.ceil((x1 + 1) / k0)) - bx, bh = Math.min(H, Math.ceil((y1 + 1) / k0)) - by;
  // Tamaño y lugar en el cuadrado
  const marg = toca.t || toca.b || toca.l || toca.r ? 0.9 : 0.81;
  let k = Math.min(L * marg / bw, L * marg / bh);
  if (toca.t && toca.b) k = Math.min(L * 0.95 / bw, L / bh);
  const w = Math.round(bw * k), h = Math.round(bh * k);
  let x = Math.round((L - w) / 2), y = Math.round(L * 0.52 - h / 2);
  if (toca.b) y = L - h; if (toca.t) y = 0;
  if (toca.l && !toca.r) x = 0; if (toca.r && !toca.l) x = L - w;
  // Sombrita suave abajo a la derecha
  const out = fondoEstudio(L), g = out.getContext("2d");
  const sombra = new OffscreenCanvas(L, L), sg = sombra.getContext("2d");
  sg.drawImage(rec, bx, by, bw, bh, x + 10, y + 18, w, h);
  sg.globalCompositeOperation = "source-in"; sg.fillStyle = "rgb(120,90,100)"; sg.fillRect(0, 0, L, L);
  // desenfoque achicando y agrandando (anda en todos los navegadores, también Safari del iPhone)
  const S = 24, chica = new OffscreenCanvas(Math.ceil(L / S), Math.ceil(L / S)), chg = chica.getContext("2d");
  chg.imageSmoothingQuality = "high"; chg.drawImage(sombra, 0, 0, chica.width, chica.height);
  g.save(); g.globalAlpha = 0.28; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.drawImage(chica, 0, 0, L, L); g.restore();
  g.imageSmoothingQuality = "high";
  g.drawImage(rec, bx, by, bw, bh, x, y, w, h);
  return out;
}
