// "✨ Cambiar solo el fondo" del editor: la IA corre afuera (GitHub Actions, gratis porque el repo es público),
// porque en el celular no entra en memoria y Vercel no puede correrla.
//   1. El editor manda la foto original → pedir(): queda en Redis 1 hora y se avisa a GitHub (repository_dispatch "fondo").
//   2. GitHub Actions (.github/workflows/fondo.yml) baja la foto de /api/stock?op=fondo, recorta el calzado y lo pone
//      sobre el fondo rosado de estudio (.github/fondo/fondo.py), y la devuelve con POST al mismo lugar.
//   3. El editor pregunta cada unos segundos con estado() hasta que está lista.
// Cada pedido tiene un "ticket" al azar que solo conocen este servidor y GitHub: sin él no se puede leer ni devolver nada.
// Necesita en Vercel GITHUB_TOKEN_FONDO (token de GitHub con permiso "Contents: Read and write" sobre el repo).
const crypto = require("crypto");
const db = require("./_db.js");

const REPO = process.env.GITHUB_REPO_FONDO || "tinchoteee/todo20";
const DURA = 3600;   // segundos que se guarda todo
const err = (m, status = 400) => Object.assign(new Error(m), { status });
const jpegB64 = (imagen, max) => {
  const b64 = String(imagen || "").replace(/^data:image\/jpeg;base64,/, "");
  if (!/^[A-Za-z0-9+/]+=*$/.test(b64)) return null;
  const buf = Buffer.from(b64, "base64");
  if (buf.length < 2000 || buf.length > max || buf[0] !== 0xFF || buf[1] !== 0xD8) return null;
  return b64;
};

async function pedir(imagen, sitio) {
  const token = process.env.GITHUB_TOKEN_FONDO;
  if (!token) throw err("Falta un paso de configuración para cambiar el fondo (GITHUB_TOKEN_FONDO en Vercel, está explicado en CONFIGURACION.md). Mientras tanto elegí “Que entre entera”.", 503);
  const b64 = jpegB64(imagen, 2500000);
  if (!b64) throw err("La foto no se pudo leer. Probá con otra.");
  const job = crypto.randomBytes(8).toString("hex"), ticket = crypto.randomBytes(16).toString("hex");
  await db.comando("SET", "fondo:orig:" + job, b64, "EX", DURA);
  await db.comando("SET", "fondo:" + job, JSON.stringify({ estado: "esperando", ticket, creado: Date.now() }), "EX", DURA);
  const r = await fetch(`https://api.github.com/repos/${REPO}/dispatches`, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "User-Agent": "nacireina-editor", "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "fondo", client_payload: { job, ticket, url: `${sitio}/api/stock?op=fondo&job=${job}&t=${ticket}` } })
  });
  if (r.status !== 204) {
    const t = await r.text().catch(() => "");
    console.error("GitHub no aceptó el pedido de fondo", r.status, t.slice(0, 300));
    throw err(r.status === 401 || r.status === 403 || r.status === 404
      ? "El token de GitHub para cambiar el fondo no anda (venció o le falta el permiso “Contents: Read and write”). Mirá CONFIGURACION.md."
      : "No se pudo empezar a cambiar el fondo. Probá de nuevo en un rato.", 502);
  }
  return job;
}

async function leerJob(job) {
  if (!/^[a-f0-9]{16}$/.test(String(job || ""))) return null;
  const t = await db.comando("GET", "fondo:" + job);
  return t ? JSON.parse(t) : null;
}

// Para el editor: { estado: "esperando" | "listo" | "error", imagen?, error? }
async function estado(job) {
  const j = await leerJob(job);
  if (!j) return { estado: "error", error: "Se perdió el pedido. Elegí la foto de nuevo." };
  if (j.estado === "esperando" && Date.now() - j.creado > 10 * 60 * 1000) return { estado: "error", error: "La IA tardó demasiado. Probá de nuevo." };
  if (j.estado === "listo") {
    const b64 = await db.comando("GET", "fondo:res:" + job);
    if (!b64) return { estado: "error", error: "Se perdió la foto. Elegí la foto de nuevo." };
    return { estado: "listo", imagen: "data:image/jpeg;base64," + b64, recuadro: j.recuadro || null };
  }
  return { estado: j.estado, error: j.error };
}

// Para GitHub Actions: GET baja la original, POST devuelve la lista (o el error)
async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  try {
    const q = req.query || {};
    const body = req.method === "POST" ? (typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {})) : {};
    const job = String(q.job || body.job || ""), ticket = String(q.t || body.ticket || "");
    const j = await leerJob(job);
    const ok = j && ticket.length === 32 && crypto.timingSafeEqual(Buffer.from(ticket), Buffer.from(j.ticket.padEnd(32).slice(0, 32)));
    if (!ok) return res.status(403).json({ error: "No" });
    if (req.method === "GET") {
      const b64 = await db.comando("GET", "fondo:orig:" + job);
      if (!b64) return res.status(404).json({ error: "No existe" });
      res.setHeader("Content-Type", "image/jpeg");
      return res.status(200).send(Buffer.from(b64, "base64"));
    }
    if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
    if (j.estado !== "esperando") return res.status(409).json({ error: "Ya estaba" });
    if (body.error) {
      j.estado = "error"; j.error = String(body.error).slice(0, 300);
    } else {
      const b64 = jpegB64(body.imagen, 2500000);
      if (!b64) return res.status(400).json({ error: "Foto inválida" });
      await db.comando("SET", "fondo:res:" + job, b64, "EX", DURA);
      j.estado = "listo"; j.recuadro = body.recuadro || null;
    }
    await db.comando("SET", "fondo:" + job, JSON.stringify(j), "EX", DURA);
    await db.comando("DEL", "fondo:orig:" + job);
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error("fondo", e.message);
    return res.status(500).json({ error: "Error" });
  }
}

module.exports = { pedir, estado, handler };
