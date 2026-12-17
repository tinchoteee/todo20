// API de Conversiones de Meta (2026-12-17, reel "¿tu píxel está optimizado?").
// El píxel del navegador solo cuenta una compra si el cliente vuelve a la tienda después de pagar
// (muchos cierran la pestaña de Mercado Pago) y lo pueden frenar los bloqueadores de anuncios.
// Acá el servidor le avisa a Meta cada venta pagada, con los datos del cliente cifrados (SHA-256),
// para que Meta sepa qué anuncio vendió y optimice las campañas. Mismo eventID que el píxel
// (el número de pedido NR-…), así Meta no la cuenta dos veces.
// Necesita META_CAPI_TOKEN en Vercel (Administrador de eventos → el píxel → Configuración →
// API de Conversiones → Generar token de acceso). Sin token no hace nada.
// Para probar: META_TEST_EVENT_CODE (código de "Probar eventos"); sacarlo después.
const crypto = require("crypto");
const M = require("./_marca.js");
const CATALOGO = require("../productos.js");
const db = require("./_db.js");

const VERSION = process.env.META_API_VERSION || "v26.0";
const pixelId = () => String((M.id === "nacireina" ? CATALOGO.metaPixel : "") || process.env.META_PIXEL_ID || "").replace(/\D/g, "");
const activo = () => Boolean(pixelId() && process.env.META_CAPI_TOKEN);

const cifrar = v => v ? crypto.createHash("sha256").update(String(v)).digest("hex") : undefined;
const sinAcentos = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

// Celular argentino con código de país (54…), como pide Meta: solo números
function telefono(t) {
  let d = String(t || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("00")) d = d.slice(2);
  d = d.replace(/^0+/, "");
  if (d.startsWith("54")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("9")) d = d.slice(1);
  // "11 15 6949 0396": el 15 de los celulares no va con el código de país
  if (d.length === 12) for (const i of [2, 3, 4]) if (d.substr(i, 2) === "15") { d = d.slice(0, i) + d.slice(i + 2); break; }
  return "54" + d;
}

// Lo que trae el navegador al pedir el pago: cookies del píxel (_fbp, _fbc), IP y navegador.
// Se guarda en el pedido (metadata de Mercado Pago o pedido por transferencia) para usarlo cuando se paga.
function datosNavegador(req, body) {
  const n = (body && body.nav) || {};
  const corto = (v, max) => String(v || "").slice(0, max);
  const ip = String(req.headers["x-forwarded-for"] || req.headers["x-real-ip"] || "").split(",")[0].trim();
  return {
    fbp: /^fb\.\d\.\d+\.\d+$/.test(n.fbp || "") ? n.fbp : "",
    fbc: /^fb\.\d\.\d+\.[\w-]+$/.test(n.fbc || "") ? corto(n.fbc, 300) : "",
    ip: corto(ip, 60), ua: corto(req.headers["user-agent"], 400), url: corto(n.url, 300)
  };
}

// Datos del cliente para que Meta lo reconozca (todo cifrado salvo IP, navegador y cookies del píxel)
function datosCliente(cliente = {}, entrega = {}, nav = {}) {
  const partes = sinAcentos(cliente.nombre).split(/\s+/).filter(Boolean);
  const email = sinAcentos(cliente.email);
  const u = {
    em: email ? [cifrar(email)] : undefined,
    // En Argentina el celular se guarda con y sin el 9 (54 11… / 54 9 11…): se mandan las dos formas
    ph: telefono(cliente.telefono) ? [...new Set([telefono(cliente.telefono), telefono(cliente.telefono).replace(/^54(?!9)(\d{10})$/, "549$1")])].map(cifrar) : undefined,
    fn: partes[0] ? [cifrar(partes[0])] : undefined,
    ln: partes.length > 1 ? [cifrar(partes.slice(1).join(" "))] : undefined,
    ct: entrega.localidad ? [cifrar(sinAcentos(entrega.localidad).replace(/[^a-z]/g, ""))] : undefined,
    st: entrega.provincia ? [cifrar(sinAcentos(entrega.provincia).replace(/[^a-z]/g, ""))] : undefined,
    zp: entrega.cp ? [cifrar(String(entrega.cp).toLowerCase().replace(/[^a-z0-9]/g, ""))] : undefined,
    country: [cifrar("ar")],
    external_id: email ? [cifrar(email)] : undefined,
    fbp: nav.fbp || undefined, fbc: nav.fbc || undefined,
    client_ip_address: nav.ip || undefined, client_user_agent: nav.ua || undefined
  };
  Object.keys(u).forEach(k => u[k] === undefined && delete u[k]);
  return u;
}

// Compra pagada. productos = [{ id, cant }] (metadata.productos). valor = total cobrado.
async function compra({ numero, valor, productos = [], cliente, entrega, nav = {} }) {
  if (!activo() || !numero) return null;
  // Una sola vez por pedido (Mercado Pago avisa varias veces; el editor puede pasar a Pagado dos veces)
  if (db.hayDB() && !(await db.guardarSiNoExiste(`${M.pre}meta:compra:${numero}`, { fecha: new Date().toISOString() }))) return null;
  const contents = productos.filter(p => p && p.id).map(p => ({ id: String(p.id), quantity: Number(p.cant) || 1 }));
  const evento = {
    event_name: "Purchase", event_time: Math.floor(Date.now() / 1000), event_id: String(numero),
    action_source: "website", event_source_url: nav.url || M.web + "/",
    user_data: datosCliente(cliente, entrega, nav),
    custom_data: {
      currency: "ARS", value: Math.round(Number(valor) || 0), order_id: String(numero),
      content_type: "product", content_ids: [...new Set(contents.map(c => c.id))], contents,
      num_items: contents.reduce((a, c) => a + c.quantity, 0)
    }
  };
  const cuerpo = { data: [evento], ...(process.env.META_TEST_EVENT_CODE ? { test_event_code: process.env.META_TEST_EVENT_CODE } : {}) };
  let estado;
  try {
    const r = await fetch(`https://graph.facebook.com/${VERSION}/${pixelId()}/events?access_token=${encodeURIComponent(process.env.META_CAPI_TOKEN)}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(8000)
    });
    const j = await r.json().catch(() => ({}));
    estado = r.ok ? { ok: true, fecha: new Date().toISOString(), pedido: numero }
      : { ok: false, fecha: new Date().toISOString(), pedido: numero, detalle: String((j.error && (j.error.error_user_msg || j.error.message)) || r.status).slice(0, 300) };
  } catch (err) {
    estado = { ok: false, fecha: new Date().toISOString(), pedido: numero, detalle: String(err.message || err).slice(0, 300) };
  }
  if (!estado.ok) console.error("API de Conversiones de Meta", numero, estado.detalle);
  if (db.hayDB()) { try { await db.guardar(M.pre + "meta:estado", estado); } catch (e) {} }
  return estado;
}

module.exports = { activo, compra, datosNavegador, datosCliente, telefono, pixelId };
