// MiCorreo (Correo Argentino directo, sin Zipnova): cotiza, lista las sucursales y carga los envíos en la cuenta del local.
// Mientras falte alguna variable no se usa y la tienda sigue con Zipnova. Variables de entorno en Vercel:
//   MICORREO_USUARIO y MICORREO_CLAVE  → credenciales de la API (las da Correo Argentino; NO son el email y la clave de la cuenta)
//   MICORREO_CLIENTE                   → número de cliente (MiCorreo → Mi Cuenta → Mi Perfil → Datos de facturación)
//   MICORREO_CREAR_ENVIOS = "no"       → cotiza con MiCorreo pero los envíos se cargan a mano
// La API no paga ni imprime: el envío queda cargado en MiCorreo y el local lo paga e imprime la etiqueta desde ahí.
const M = require("./_marca.js");
const CATALOGO = require("../productos.js");
const db = require("./_db.js");

const URL_API = "https://api.correoargentino.com.ar/micorreo/v1";
const CP_ORIGEN = "1704";
const MAX_SUCURSALES = 30;
const COD_PROVINCIA = { "Salta": "A", "Buenos Aires": "B", "CABA": "C", "San Luis": "D", "Entre Ríos": "E", "La Rioja": "F",
  "Santiago del Estero": "G", "Chaco": "H", "San Juan": "J", "Catamarca": "K", "La Pampa": "L", "Mendoza": "M", "Misiones": "N",
  "Formosa": "P", "Neuquén": "Q", "Río Negro": "R", "Santa Fe": "S", "Tucumán": "T", "Chubut": "U", "Tierra del Fuego": "V",
  "Corrientes": "W", "Córdoba": "X", "Jujuy": "Y", "Santa Cruz": "Z" };

const activo = () => Boolean(process.env.MICORREO_USUARIO && process.env.MICORREO_CLAVE && process.env.MICORREO_CLIENTE);
const creaEnvios = () => activo() && process.env.MICORREO_CREAR_ENVIOS !== "no";
const cliente = () => String(process.env.MICORREO_CLIENTE).trim();

function falla(estado, detalle) {
  return Object.assign(new Error(`MiCorreo respondió ${estado}: ${detalle}`), { estado, detalle });
}

let token = null;   // { valor, vence }: dura lo que dice el correo; se reutiliza mientras la función siga viva
async function pedirToken() {
  if (token && token.vence > Date.now() + 60000) return token.valor;
  const auth = Buffer.from(`${process.env.MICORREO_USUARIO}:${process.env.MICORREO_CLAVE}`).toString("base64");
  const r = await fetch(`${URL_API}/token`, { method: "POST", headers: { Authorization: `Basic ${auth}` }, signal: AbortSignal.timeout(8000) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.token) throw falla(r.status, "no aceptó las credenciales (MICORREO_USUARIO / MICORREO_CLAVE)");
  // "expires" viene sin zona horaria clara: nunca se guarda más de 10 minutos
  const vence = Date.parse(d.expires);
  token = { valor: d.token, vence: Math.min(vence > Date.now() ? vence : Infinity, Date.now() + 10 * 60000) };
  return token.valor;
}

async function llamar(metodo, ruta, cuerpo) {
  for (let intento = 0; ; intento++) {
    const r = await fetch(URL_API + ruta, {
      method: metodo,
      headers: { Authorization: `Bearer ${await pedirToken()}`, Accept: "application/json", ...(cuerpo ? { "Content-Type": "application/json" } : {}) },
      ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}),
      signal: AbortSignal.timeout(10000)
    });
    if (r.status === 401 && intento === 0) { token = null; continue; }   // venció el permiso: se pide otro una sola vez
    const d = await r.json().catch(() => null);
    if (!r.ok || !d) throw falla(r.status, String((d && d.message) || "respuesta vacía").slice(0, 300));
    return d;
  }
}

// Un solo paquete con todas las cajas apiladas. lineas: [{ producto, cant }]
function paquete(lineas) {
  const cajas = CATALOGO.envio.cajas;
  const p = { weight: 0, height: 0, width: 0, length: 0 };
  for (const { producto, cant } of lineas) {
    const c = cajas[producto.caja] || cajas[producto.cat] || cajas.botas;
    p.weight += c.peso * cant; p.height += c.alto * cant;
    p.width = Math.max(p.width, c.ancho); p.length = Math.max(p.length, c.largo);
  }
  return p;
}

const soloCp = v => Number((String(v || "").match(/\d{4}/) || [])[0]) || 0;
const plano = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const HORA = h => h && h.start && h.end ? `${h.start.slice(0, 2)}:${h.start.slice(2)} a ${h.end.slice(0, 2)}:${h.end.slice(2)}` : "";

// Sucursales donde se puede retirar, de esa provincia (se guardan un día: la lista casi no cambia)
async function sucursalesDe(provincia) {
  const clave = `${M.pre}micorreo:sucursales:${COD_PROVINCIA[provincia]}`;
  try { const guardadas = await db.leer(clave); if (guardadas && guardadas.length) return guardadas; } catch (e) { /* se piden de nuevo */ }
  const lista = await llamar("GET", `/agencies?customerId=${encodeURIComponent(cliente())}&provinceCode=${COD_PROVINCIA[provincia]}&services=pickup_availability`);
  const utiles = (Array.isArray(lista) ? lista : [])
    .filter(a => a.code && (!a.status || a.status === "ACTIVE") && (!a.services || a.services.pickupAvailability !== false))
    .map(a => {
      const d = (a.location && a.location.address) || {}, h = a.hours || {};
      return { id: String(a.code), nombre: a.name || a.code, cp: soloCp(d.postalCode), localidad: d.locality || d.city || "",
        direccion: [d.streetName, d.streetNumber].filter(Boolean).join(" ") + (d.locality || d.city ? `, ${d.locality || d.city}` : ""),
        horario: [HORA(h.monday) && `Lunes a viernes ${HORA(h.monday)}`, HORA(h.saturday) && `sábados ${HORA(h.saturday)}`].filter(Boolean).join(" · ") };
    });
  if (utiles.length && db.hayDB()) {
    try { await db.comando("SET", clave, JSON.stringify(utiles), "EX", 86400); } catch (e) { console.error("No se guardaron las sucursales", e.message); }
  }
  return utiles;
}

// Primero las de la misma localidad y después las de código postal más parecido
function cercanas(lista, cp, localidad) {
  const loc = plano(localidad), n = Number(cp);
  const lejos = s => (loc && plano(s.localidad) === loc ? 0 : 10000) + (s.cp ? Math.abs(s.cp - n) : 9999);
  return [...lista].sort((a, b) => lejos(a) - lejos(b)).slice(0, MAX_SUCURSALES).map(({ cp, localidad, ...s }) => s);
}

async function cotizar({ cp, provincia, localidad, lineas }) {
  const dimensions = paquete(lineas);
  const d = await llamar("POST", "/rates", { customerId: cliente(), postalCodeOrigin: CP_ORIGEN, postalCodeDestination: cp, dimensions });
  const precios = {};   // el Clásico (CP) más barato de cada tipo de entrega
  for (const t of d.rates || []) {
    if (t.productType && t.productType !== "CP") continue;
    const precio = Math.ceil(Number(t.price));
    if (precio > 0 && (!precios[t.deliveredType] || precio < precios[t.deliveredType])) precios[t.deliveredType] = precio;
  }
  const dias = CATALOGO.envio.diasEstimados || { min: null, max: null };
  const opcion = (tipo, letra, texto) => ({ id: `micorreo-${letra}`, tipo, nombre: `Correo Argentino · ${texto}`, transportista: "Correo Argentino",
    precio: precios[letra], dias: { ...dias }, micorreo: { tipo: letra, ...dimensions } });
  const opciones = [];
  if (precios.D) opciones.push(opcion("domicilio", "D", "a domicilio"));
  if (precios.S) {
    // Si falla solo la lista de sucursales, igual se ofrece el envío a domicilio
    try {
      const sucursales = cercanas(await sucursalesDe(provincia), cp, localidad);
      if (sucursales.length) opciones.push({ ...opcion("sucursal", "S", "retiro en sucursal"), sucursales });
    } catch (e) { console.error("MiCorreo: sin lista de sucursales", e.message); if (!opciones.length) throw e; }
  }
  return opciones;
}

// Carga el envío en MiCorreo (m: los datos del pedido, igual que para Zipnova)
async function crearEnvio(numero, m) {
  const e = m.entrega || {}, c = m.cliente || {}, q = e.micorreo;
  const cuerpo = {
    customerId: cliente(), extOrderId: numero, orderNumber: numero,
    recipient: { name: c.nombre, phone: "", cellPhone: String(c.telefono || ""), email: c.email || process.env.AVISOS_EMAIL },
    shipping: {
      deliveryType: q.tipo,
      agency: q.tipo === "S" ? String(e.sucursal_id) : null,
      ...(q.tipo === "D" ? { address: { streetName: e.calle, streetNumber: e.numero, floor: "", apartment: String(e.piso || "").slice(0, 3),
        city: e.localidad, provinceCode: COD_PROVINCIA[e.provincia], postalCode: e.cp } } : {}),
      weight: q.weight, height: q.height, width: q.width, length: q.length, declaredValue: Number(m.subtotal) || 0
    }
  };
  try { await llamar("POST", "/shipping/import", cuerpo); }
  catch (err) {
    // Un reintento de un pedido que ya había entrado no es un error
    if (!/ya (fue |ha sido |se encuentra |est[aá] )?importad|already/i.test(err.detalle || "")) throw Object.assign(err, { micorreo: true });
  }
  return { sistema: "MiCorreo", id: numero, seguimiento: null, codigoCorreo: null };
}

module.exports = { activo, creaEnvios, cotizar, crearEnvio, paquete, cercanas };
