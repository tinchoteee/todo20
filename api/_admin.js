// Acceso al editor. La contraseña se define en Vercel con la variable ADMIN_CLAVE.
// Al entrar se entrega un permiso firmado que dura 12 horas (si cambiás la contraseña, deja de valer).
const M = require("./_marca.js");
const crypto = require("crypto");
const db = require("./_db.js");

const DURACION = 12 * 60 * 60 * 1000;
const firma = (texto) => crypto.createHmac("sha256", M.pre + "" + process.env.ADMIN_CLAVE).update(texto).digest("base64url");

function igual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function crearPermiso() {
  const vence = String(Date.now() + DURACION);
  return `${vence}.${firma(vence)}`;
}

function permisoValido(req) {
  if (!process.env.ADMIN_CLAVE) return false;
  const h = String(req.headers.authorization || "");
  const [vence, f] = h.replace(/^Bearer\s+/i, "").split(".");
  return Boolean(vence && f && Number(vence) > Date.now() && igual(f, firma(vence)));
}

// Máximo 10 contraseñas equivocadas cada 15 minutos por conexión
const claveIntentos = req => M.pre + "intentos:" + (String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "sin-ip");

const memoria = new Map();
const enMemoria = k => { const m = memoria.get(k); return m && m.hasta > Date.now() ? m.n : 0; };

async function login(req, clave) {
  if (!process.env.ADMIN_CLAVE) throw Object.assign(new Error("Falta configurar ADMIN_CLAVE en Vercel."), { status: 500 });
  const demasiados = () => Object.assign(new Error("Demasiados intentos. Esperá 15 minutos."), { status: 429 });
  const k = claveIntentos(req);
  if (enMemoria(k) >= 10) throw demasiados();
  // Si la base de datos falla, se puede entrar igual (los intentos se cuentan en la memoria del servidor)
  const previos = db.hayDB() ? Number(await db.comando("GET", k).catch(() => 0) || 0) : 0;
  if (previos >= 10) throw demasiados();
  if (!igual(clave, process.env.ADMIN_CLAVE)) {
    const m = memoria.get(k);
    if (m && m.hasta > Date.now()) m.n++; else memoria.set(k, { n: 1, hasta: Date.now() + 900000 });
    if (db.hayDB()) {
      try { if (await db.comando("INCR", k) === 1) await db.comando("EXPIRE", k, 900); }
      catch (e) { console.error("No se pudo anotar el intento de ingreso", e.message); }
    }
    throw Object.assign(new Error("Contraseña incorrecta."), { status: 401 });
  }
  return crearPermiso();
}

module.exports = { login, permisoValido };
