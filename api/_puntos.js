// Club de puntos de Nací Reina (2026-12-10; antes era de Todo20): los clientes se crean una cuenta (nombre, celular y un PIN de 4 números),
// el local les carga los puntos de cada compra y ellos los canjean por premios.
// Entra por /api/puntos (vercel.json lo manda a api/carrito.js?op=puntos: el plan gratis de Vercel permite 12 funciones).
// Las cuentas están en puntos-logica.js (las comparte con la página).
//
// Usa la misma base de datos (Upstash) y la misma contraseña del editor (ADMIN_CLAVE) que la tienda.
// Está prendido en Nací Reina (sin MARCA). En otra tienda (ej. Todo20) se prende con la variable PUNTOS=si y se apaga con PUNTOS=no.
//
// Base de datos (prefijo de la marca, ej. "nacireina:"):
//   puntos:cfg            reglas y premios
//   puntos:socio:<tel>    la cuenta de cada cliente (saldo, movimientos, PIN cifrado)
//   puntos:indice         hash tel → "nombre|código|saldo" (para buscar rápido desde el panel)
//   puntos:codigo:<cód>   código de socio → tel
//   puntos:vale:<cód>     cada canje (vale para mostrar en el local)
//   puntos:pendientes     set con los vales sin usar
//   puntos:web:<pedido>   compra de la página que ya sumó puntos (para no sumarla dos veces)
//   puntos:espera:<tel>   compras de la página de alguien que todavía no tiene cuenta (se suman al crearla)
const M = require("./_marca.js");
const crypto = require("crypto");
const db = require("./_db.js");
const admin = require("./_admin.js");
const L = require("../puntos-logica.js");

const P = M.pre + "puntos:";
const SESION = 120 * L.DIA;   // el cliente queda adentro 4 meses
const activo = () => process.env.PUNTOS !== "no" && (M.id === "nacireina" || process.env.PUNTOS === "si");
const secreto = () => process.env.PUNTOS_SECRETO || process.env.ADMIN_CLAVE || "";
const ip = req => String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "sin-ip";
const error = (msg, status = 400) => Object.assign(new Error(msg), { status });

// ---------- PIN y sesión del cliente ----------
const cifrarPin = (pin, sal = crypto.randomBytes(12).toString("hex")) => ({ sal, hash: crypto.scryptSync(String(pin), sal, 32).toString("hex") });
function pinOk(pin, guardado) {
  if (!guardado) return false;
  const a = Buffer.from(cifrarPin(pin, guardado.sal).hash, "hex"), b = Buffer.from(guardado.hash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const firmar = txt => crypto.createHmac("sha256", P + secreto()).update(txt).digest("base64url");
// La sesión incluye un pedacito del PIN cifrado: si el local le cambia el PIN, se cierran sus sesiones viejas
const crearSesion = s => { const t = `${s.tel}.${Date.now() + SESION}.${s.pin.hash.slice(0, 8)}`; return `${t}.${firmar(t)}`; };
function leerSesion(req) {
  const [tel, vence, marca, f] = String(req.headers["x-socio"] || "").split(".");
  if (!tel || !f || !(Number(vence) > Date.now())) return null;
  const esperada = firmar(`${tel}.${vence}.${marca}`);
  if (esperada.length !== f.length || !crypto.timingSafeEqual(Buffer.from(esperada), Buffer.from(f))) return null;
  return { tel, marca };
}

// ---------- límites de intentos ----------
async function limite(clave, max, segundos) {
  const n = await db.comando("INCR", P + "lim:" + clave);
  if (n === 1) await db.comando("EXPIRE", P + "lim:" + clave, segundos);
  if (n > max) throw error("Demasiados intentos. Probá de nuevo en un rato.", 429);
}

// ---------- base de datos ----------
// Cambios de premios pedidos por el dueño que hay que pasar una sola vez a la configuración ya guardada
const CAMBIOS_PREMIOS = [
  { clave: "2026-12-07", premios: { off10: { puntos: 12 }, off20: { puntos: 18 } } },
  { clave: "2026-12-08", premios: { medias: { nombre: "2 pares de medias gratis", detalle: "Dos pares de medias de regalo con tu próxima compra." } } }
];
async function leerCfg() {
  let guardada = await db.leer(P + "cfg");
  if (guardada && Array.isArray(guardada.premios)) {
    for (const c of CAMBIOS_PREMIOS) {
      if (await db.comando("SET", P + "cambio:" + c.clave, "1", "NX") !== "OK") continue;
      guardada.premios.forEach(p => { if (c.premios[p.id]) Object.assign(p, c.premios[p.id]); });
      guardada = L.config(guardada);
      await db.guardar(P + "cfg", guardada);
    }
  }
  return L.config(guardada);
}
const leerSocio = tel => db.leer(P + "socio:" + tel);
async function guardarSocio(s) {
  await db.guardar(P + "socio:" + s.tel, s);
  await db.comando("HSET", P + "indice", s.tel, [s.nombre.replace(/\|/g, " "), s.codigo, s.saldo, s.ultimaCompra || 0, s.venceEl || 0].join("|"));
}
// Candado por cliente: que una compra y un canje al mismo tiempo no se pisen
async function conCandado(tel, fn) {
  const k = P + "candado:" + tel;
  for (let i = 0; i < 20; i++) {
    if (await db.comando("SET", k, "1", "NX", "PX", "8000") === "OK") {
      try { return await fn(); } finally { await db.comando("DEL", k).catch(() => {}); }
    }
    await new Promise(r => setTimeout(r, 150));
  }
  throw error("La cuenta está ocupada, probá de nuevo.", 409);
}
// Abre la cuenta, aplica vencimientos y vales vencidos, corre fn y guarda si algo cambió
async function conSocio(tel, fn) {
  return conCandado(tel, async () => {
    const s = await leerSocio(tel);
    if (!s) throw error("No existe una cuenta con ese celular.", 404);
    const cfg = await leerCfg(), ahora = Date.now();
    let cambio = L.vencer(s, cfg, ahora) > 0;
    cambio = (await vencerVales(s, ahora)) || cambio;
    const r = await fn(s, cfg, ahora);
    if (cambio || (r && r.guardar)) await guardarSocio(s);
    return r && r.guardar ? r.valor : r;
  });
}
// Vales del cliente sin usar que ya vencieron → los puntos vuelven a su cuenta
async function vencerVales(s, ahora) {
  let cambio = false;
  for (const m of (s.movs || []).filter(m => m.tipo === "canje" && m.codigo).slice(0, 20)) {
    const v = await db.leer(P + "vale:" + m.codigo);
    if (v && v.estado === "pendiente" && v.vence < ahora) {
      v.estado = "vencido"; v.cerrado = ahora;
      await db.guardar(P + "vale:" + v.codigo, v);
      await db.comando("SREM", P + "pendientes", v.codigo);
      L.devolverCanje(s, v, { ahora, motivo: "el vale venció sin usarse, te devolvimos los puntos" });
      cambio = true;
    }
  }
  return cambio;
}
async function valesDe(s) {
  const codigos = (s.movs || []).filter(m => m.tipo === "canje" && m.codigo).map(m => m.codigo).slice(0, 20);
  const vales = [];
  for (const c of codigos) { const v = await db.leer(P + "vale:" + c); if (v) vales.push(v); }
  return vales;
}
const vista = async (s, cfg, ahora) => ({ socio: L.publico(s), resumen: L.resumen(s, cfg, ahora), vales: (await valesDe(s)).filter(v => v.estado === "pendiente") });
const cfgPublica = cfg => ({ ...cfg, premios: cfg.premios.filter(p => p.activo) });

async function codigoLibre() {
  for (let i = 0; i < 20; i++) {
    const c = "T" + L.nuevoCodigo(5);
    if (await db.guardarSiNoExiste(P + "codigo:" + c, "")) return c;
  }
  throw error("No se pudo crear el código, probá de nuevo.", 500);
}

// ---------- panel del local ----------
async function indice() {
  const plano = await db.comando("HGETALL", P + "indice") || [];
  const out = [];
  const fila = (tel, v) => { const [nombre, codigo, saldo, ultima, vence] = String(v).split("|"); out.push({ tel, nombre, codigo, saldo: Number(saldo), ultimaCompra: Number(ultima), venceEl: Number(vence) }); };
  if (Array.isArray(plano)) for (let i = 0; i < plano.length; i += 2) fila(plano[i], plano[i + 1]);
  else for (const [k, v] of Object.entries(plano)) fila(k, v);
  return out;
}
const sinAcentos = t => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

async function local(accion, b, q) {
  const ahora = Date.now();
  switch (accion) {
    case "local-socios": {
      const lista = await indice();
      const busca = sinAcentos(q.q || b.q).trim();
      const tel = L.normalizarTel(busca);
      const filtrada = busca ? lista.filter(s => (tel && s.tel === tel) || s.tel.includes(busca.replace(/\D/g, "") || "x") ||
        s.codigo.toLowerCase() === busca.replace(/\s/g, "") || sinAcentos(s.nombre).includes(busca)) : lista;
      filtrada.sort((a, b) => (b.ultimaCompra || 0) - (a.ultimaCompra || 0));
      const pendientes = await db.comando("SCARD", P + "pendientes");
      return { total: lista.length, pendientes, socios: filtrada.slice(0, 200) };
    }
    case "local-socio": {
      const tel = L.normalizarTel(q.tel || b.tel);
      return conSocio(tel, async (s, cfg, ahora) => ({ ...(await vista(s, cfg, ahora)), valesTodos: await valesDe(s) }));
    }
    case "local-acreditar": {
      const tel = L.normalizarTel(b.tel);
      return conSocio(tel, async (s, cfg, ahora) => {
        const puntos = L.acreditar(s, { monto: b.monto, nota: b.nota, ahora, cfg });
        return { guardar: true, valor: { puntos, ...(await vista(s, cfg, ahora)) } };
      });
    }
    case "local-ajustar": {
      const tel = L.normalizarTel(b.tel);
      return conSocio(tel, async (s, cfg, ahora) => {
        const puntos = L.ajustar(s, { puntos: b.puntos, nota: b.nota, ahora, cfg });
        return { guardar: true, valor: { puntos, ...(await vista(s, cfg, ahora)) } };
      });
    }
    case "local-pin": {
      // El cliente se olvidó el PIN: el local le da uno nuevo
      const tel = L.normalizarTel(b.tel);
      const pin = String(crypto.randomInt(0, 10000)).padStart(4, "0");
      await conSocio(tel, async s => { s.pin = cifrarPin(pin); return { guardar: true, valor: null }; });
      return { pin };
    }
    case "local-vale": {
      const codigo = String(q.codigo || b.codigo || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      const v = await db.leer(P + "vale:" + codigo);
      if (!v) throw error("No hay ningún canje con ese código.", 404);
      if (v.estado === "pendiente" && v.vence < ahora) { await conSocio(v.tel, async () => null); return { vale: await db.leer(P + "vale:" + codigo) }; }
      return { vale: v };
    }
    case "local-cerrar-vale": {
      // entregar = el cliente se llevó el premio · cancelar = se anula y vuelven los puntos
      const codigo = String(b.codigo || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      const v0 = await db.leer(P + "vale:" + codigo);
      if (!v0) throw error("No hay ningún canje con ese código.", 404);
      return conSocio(v0.tel, async (s, cfg, ahora) => {
        const v = await db.leer(P + "vale:" + codigo);
        if (v.estado !== "pendiente") throw error(v.estado === "entregado" ? "Este premio ya se entregó." : `Este canje está ${v.estado}.`, 409);
        v.estado = b.cancelar ? "cancelado" : "entregado"; v.cerrado = ahora;
        await db.guardar(P + "vale:" + codigo, v);
        await db.comando("SREM", P + "pendientes", codigo);
        if (b.cancelar) L.devolverCanje(s, v, { ahora, motivo: "canje cancelado en el local" });
        return { guardar: true, valor: { vale: v } };
      });
    }
    case "local-pendientes": {
      const codigos = await db.comando("SMEMBERS", P + "pendientes") || [];
      const vales = [];
      for (const c of codigos.slice(0, 200)) { const v = await db.leer(P + "vale:" + c); if (v) vales.push(v); }
      return { vales: vales.sort((a, b) => b.creado - a.creado) };
    }
    case "local-config": {
      if (b.cfg) {
        await leerCfg();   // pasa antes los cambios pendientes, así no pisan lo que el dueño guarda ahora
        for (const c of CAMBIOS_PREMIOS) await db.comando("SET", P + "cambio:" + c.clave, "1");
        await db.guardar(P + "cfg", L.config(b.cfg));
      }
      return { cfg: await leerCfg() };
    }
  }
  throw error("Acción desconocida.", 404);
}

// ---------- compras de la página (automático) ----------
// Lo llaman _procesar.js (pago aprobado en Mercado Pago) y admin.js (transferencia marcada como Pagado).
// Se busca la cuenta por el celular que el cliente puso en la compra. Si todavía no tiene cuenta,
// los puntos quedan guardados y se suman solos cuando se la crea con ese celular. Una sola vez por pedido.
const ESPERA = 180 * 86400;   // segundos que se guardan los puntos de alguien sin cuenta
async function sumarPorCompraWeb({ numero, telefono, monto }) {
  try {
    if (!activo() || require("../productos.js").clubPausado || !db.hayDB() || !numero) return null;   // pausado: no suma
    const tel = L.normalizarTel(telefono);
    monto = Math.round(Number(monto) || 0);
    if (!tel || monto <= 0) return null;
    const cfg = await leerCfg();
    const puntos = L.puntosPorCompra(monto, cfg);
    if (puntos <= 0) return null;
    if (await db.comando("SET", P + "web:" + numero, tel, "NX") !== "OK") return null;   // ya se sumó
    const nota = "Compra en la web " + numero;
    const conCuenta = await conCandado(tel, async () => {
      const s = await leerSocio(tel);
      if (!s) return false;
      L.acreditar(s, { monto, nota, ahora: Date.now(), cfg });
      await guardarSocio(s);
      return true;
    });
    if (!conCuenta) {
      await db.comando("RPUSH", P + "espera:" + tel, JSON.stringify({ numero, monto, fecha: Date.now() }));
      await db.comando("EXPIRE", P + "espera:" + tel, ESPERA);
    }
    return { puntos, conCuenta };
  } catch (e) {
    console.error("No se pudieron sumar los puntos de la compra", numero, e.message);
    return null;
  }
}
// Al crear la cuenta: suma las compras de la página que hizo antes con ese celular
async function sumarEnEspera(s, cfg, ahora) {
  const k = P + "espera:" + s.tel;
  const lista = (await db.comando("LRANGE", k, 0, -1)) || [];
  if (!lista.length) return;
  await db.comando("DEL", k);
  for (const txt of lista) {
    try {
      const c = JSON.parse(txt);
      if (c.fecha && ahora - c.fecha > ESPERA * 1000) continue;
      L.acreditar(s, { monto: c.monto, nota: "Compra en la web " + c.numero, ahora, cfg });
    } catch (e) { console.error("Compra en espera mal guardada", s.tel, e.message); }
  }
}
// Para mostrar en el email y en la página: cuántos puntos da un monto
async function puntosPorMonto(monto) {
  if (!activo() || !db.hayDB()) return 0;
  try { return L.puntosPorCompra(monto, await leerCfg()); } catch (e) { return 0; }
}

// ---------- entrada ----------
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const q = req.query || {};
  let b = req.body || {};
  if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  const accion = String(q.accion || b.accion || "info");
  try {
    if (!activo()) throw error("El club de puntos no está activo en esta tienda.", 404);
    if (!db.hayDB()) throw error("Falta conectar la base de datos (Upstash) en Vercel.", 503);
    if (!secreto()) throw error("Falta configurar ADMIN_CLAVE en Vercel.", 503);
    if (req.method !== "GET" && req.method !== "POST") throw error("Método no permitido.", 405);

    if (accion === "info") return res.status(200).json({ marca: M.nombreLargo, whatsapp: M.whatsapp, cfg: cfgPublica(await leerCfg()) });

    if (accion.startsWith("local")) {
      if (accion === "local-entrar") return res.status(200).json({ permiso: await admin.login(req, b.clave) });
      if (!admin.permisoValido(req)) throw error("Tu sesión del panel venció. Entrá de nuevo.", 401);
      if (req.method !== "POST" && !["local-socios", "local-socio", "local-vale", "local-pendientes", "local-config"].includes(accion)) throw error("Método no permitido.", 405);
      if (accion === "local-config" && b.cfg && req.method !== "POST") throw error("Método no permitido.", 405);
      return res.status(200).json(await local(accion, b, q));
    }

    if (accion === "alta") {
      if (req.method !== "POST") throw error("Método no permitido.", 405);
      const tel = L.normalizarTel(b.tel), nombre = L.texto(b.nombre, 40), pin = String(b.pin || "");
      if (nombre.length < 2) throw error("Escribí tu nombre.");
      if (!tel) throw error("Revisá el celular: tiene que tener 10 números con el código de área (ej. 11 2345 6789).");
      if (!/^\d{4}$/.test(pin)) throw error("El PIN tiene que ser de 4 números.");
      await limite("alta:" + ip(req), 10, 3600);
      const cfg = await leerCfg(), ahora = Date.now();
      const s = L.nuevoSocio({ tel, nombre, codigo: "", ahora, cfg });
      s.pin = cifrarPin(pin);
      if (!(await db.guardarSiNoExiste(P + "socio:" + tel, s))) throw error("Ya hay una cuenta con ese celular. Tocá \"Ya tengo cuenta\".", 409);
      s.codigo = await codigoLibre();
      await db.guardar(P + "codigo:" + s.codigo, tel);
      await sumarEnEspera(s, cfg, ahora);
      await guardarSocio(s);
      return res.status(200).json({ sesion: crearSesion(s), ...(await vista(s, cfg, ahora)) });
    }

    if (accion === "entrar") {
      if (req.method !== "POST") throw error("Método no permitido.", 405);
      const tel = L.normalizarTel(b.tel);
      if (!tel) throw error("Revisá el celular: 10 números con el código de área.");
      await limite("entrar:" + tel, 8, 900);
      await limite("entrar-ip:" + ip(req), 30, 900);
      const s = await leerSocio(tel);
      if (!s || !pinOk(String(b.pin || ""), s.pin)) throw error("El celular o el PIN no coinciden. Si te olvidaste el PIN, pedí uno nuevo en el local.", 401);
      await db.comando("DEL", P + "lim:entrar:" + tel);
      return res.status(200).json({ sesion: crearSesion(s), ...(await conSocio(tel, (s2, cfg, ahora) => vista(s2, cfg, ahora))) });
    }

    // Lo que sigue necesita la sesión del cliente
    const ses = leerSesion(req);
    if (!ses) throw error("Tu sesión venció. Entrá de nuevo.", 401);
    const comprobar = s => { if (!s.pin || s.pin.hash.slice(0, 8) !== ses.marca) throw error("Tu sesión venció. Entrá de nuevo.", 401); };

    if (accion === "yo") {
      return res.status(200).json({ cfg: cfgPublica(await leerCfg()), ...(await conSocio(ses.tel, (s, cfg, ahora) => { comprobar(s); return vista(s, cfg, ahora); })) });
    }
    if (accion === "canjear") {
      if (req.method !== "POST") throw error("Método no permitido.", 405);
      const r = await conSocio(ses.tel, async (s, cfg, ahora) => {
        comprobar(s);
        const premio = cfg.premios.find(p => p.id === String(b.premio || ""));
        let codigo = "";
        for (let i = 0; i < 20 && !codigo; i++) { const c = L.nuevoCodigo(6); if (!(await db.comando("EXISTS", P + "vale:" + c))) codigo = c; }
        const vale = L.canjear(s, { premio, ahora, cfg, codigo });
        await db.guardar(P + "vale:" + codigo, vale);
        await db.comando("SADD", P + "pendientes", codigo);
        return { guardar: true, valor: { vale, ...(await vista(s, cfg, ahora)) } };
      });
      return res.status(200).json(r);
    }
    throw error("Acción desconocida.", 404);
  } catch (e) {
    if (!e.status) console.error("Puntos", accion, e);
    return res.status(e.status || 500).json({ error: e.status ? e.message : "Algo falló. Probá de nuevo en un ratito." });
  }
};

module.exports.sumarPorCompraWeb = sumarPorCompraWeb;
module.exports.puntosPorMonto = puntosPorMonto;
module.exports.activo = activo;
module.exports.interno = { cifrarPin, pinOk, crearSesion, leerSesion };
