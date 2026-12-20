// Cotización de envíos. Lo usan /api/cotizar-envio (para mostrar precios) y /api/crear-pago
// (para cobrar el envío correcto: el precio siempre se vuelve a calcular acá, nunca se toma del navegador).
//
// Con Zipnova configurado, cotiza los correos activos en Zipnova (Correo Argentino, OCA) según código postal, peso y tamaño.
// Variables de entorno en Vercel (se sacan del panel de Zipnova → Configuración → API):
//   ZIPNOVA_API_TOKEN, ZIPNOVA_API_SECRET, ZIPNOVA_ACCOUNT_ID
//   ZIPNOVA_ORIGIN_ID (opcional: el id de la dirección del local; si falta usa la dirección por defecto)
// Sin Zipnova, o si Zipnova falla (no responde, rechaza la cotización o no trae opciones), usa los costos fijos
// de  envio.zonasDeRespaldo  en productos.js, así la venta no se corta. El último error queda guardado y se ve en el editor.
const M = require("./_marca.js");
const CATALOGO = require("../productos.js");
const aplicarAjustes = require("../ajustes.js");
const db = require("./_db.js");

const CLAVE_ERROR = M.pre + "zipnova-error";
// Guarda (o borra) el último error de Zipnova para mostrarlo en el editor. Nunca corta la cotización.
async function anotarError(error) {
  if (!db.hayDB()) return;
  try {
    if (error) await db.guardar(CLAVE_ERROR, { fecha: new Date().toISOString(), ...error });
    else await db.comando("DEL", CLAVE_ERROR);
  } catch (e) { console.error("No se pudo anotar el estado de Zipnova", e.message); }
}

const ZIPNOVA_URL = "https://api.zipnova.com.ar/v2/shipments/quote";

const PROVINCIAS = ["CABA", "Buenos Aires", "Catamarca", "Chaco", "Chubut", "Córdoba", "Corrientes", "Entre Ríos", "Formosa",
  "Jujuy", "La Pampa", "La Rioja", "Mendoza", "Misiones", "Neuquén", "Río Negro", "Salta", "San Juan", "San Luis",
  "Santa Cruz", "Santa Fe", "Santiago del Estero", "Tierra del Fuego", "Tucumán"];

const cpValido = cp => (String(cp || "").match(/\d{4}/) || [])[0] || null;

function cajaDe(p) {
  const cajas = CATALOGO.envio.cajas;
  return cajas[p.caja] || cajas[p.cat] || cajas.botas;
}

// Varias cajas en un solo paquete: encimadas (largo y ancho de la caja más grande, altos sumados, pesos sumados).
// Si la pila queda muy alta, va en dos columnas una al lado de la otra.
function paqueteJunto(items) {
  const largo = Math.max(...items.map(i => i.length)), ancho = Math.max(...items.map(i => i.width));
  const alto = items.reduce((a, i) => a + i.height, 0), peso = items.reduce((a, i) => a + i.weight, 0);
  const dos = alto > largo;
  return {
    weight: peso, length: largo,
    width: dos ? ancho * 2 : ancho,
    height: dos ? Math.ceil(items.length / 2) * Math.max(...items.map(i => i.height)) : alto,
    // Zipnova pide sku (o classification_id) en cada paquete: va el del primer par
    sku: String(items[0].sku),
    description_1: `${items.length} pares de calzado`
  };
}

// Duración ISO de Zipnova ("P3D", "PT24H") → días
function dias(iso) {
  const m = /P(?:(\d+)D)?(?:T(\d+)H)?/.exec(iso || "");
  if (!m) return null;
  return Number(m[1] || 0) + Math.ceil(Number(m[2] || 0) / 24);
}

async function cotizarZipnova({ cp, provincia, localidad, lineas, valor }) {
  const auth = Buffer.from(`${process.env.ZIPNOVA_API_TOKEN}:${process.env.ZIPNOVA_API_SECRET}`).toString("base64");
  const items = [];
  for (const { producto, cant } of lineas) {
    const c = cajaDe(producto);
    for (let i = 0; i < cant; i++) {
      items.push({ sku: String(producto.id), description: producto.nombre, weight: c.peso, height: c.alto, width: c.ancho, length: c.largo });
    }
  }
  // Con 2 pares o más, Zipnova no cotizaba (cada caja suelta era un bulto aparte y Correo Argentino no trae opciones):
  // el carrito caía siempre al precio fijo por zona y sin retiro en sucursal (2026-12-19). Ahora las cajas van juntas
  // en un solo paquete (encimadas). Al crear el envío se arma igual (empaque "junto", ver _procesar.js).
  const junto = items.length > 1;
  const body = {
    account_id: Number(process.env.ZIPNOVA_ACCOUNT_ID),
    ...(process.env.ZIPNOVA_ORIGIN_ID ? { origin_id: Number(process.env.ZIPNOVA_ORIGIN_ID) } : {}),
    source: "nacireina-web",
    destination: { zipcode: cp, state: provincia, ...(localidad ? { city: localidad } : {}) },
    declared_value: valor,
    ...(junto ? { items, type_packaging: "dynamic" } : { items, type_packaging: "none" }),
    sort_by: "price"
  };
  let r;
  try {
    r = await fetch(ZIPNOVA_URL, {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000)
    });
  } catch (e) {
    console.error("Zipnova no respondió", e.name, e.message);
    throw Object.assign(new Error("Zipnova no respondió"), { zipnova: { estado: 0, detalle: `${e.name}: ${e.message}` } });
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const detalle = JSON.stringify(data).slice(0, 500);
    console.error("Zipnova no cotizó", r.status, detalle);
    throw Object.assign(new Error("Zipnova no cotizó"), { zipnova: { estado: r.status, detalle } });
  }

  const preferido = (CATALOGO.envio.transportista || "").toLowerCase();
  let resultados = (data.all_results || []).filter(o => o.selectable && o.amounts && o.carrier && o.service_type);
  const delPreferido = resultados.filter(o => preferido && o.carrier.name.toLowerCase().includes(preferido));
  if (delPreferido.length) resultados = delPreferido;

  // Una opción por correo y tipo de servicio (la más barata)
  const porClave = new Map();
  for (const o of resultados) {
    const clave = `${o.carrier.id}-${o.service_type.code}`;
    const precio = Math.ceil(o.amounts.price_incl_tax ?? o.amounts.price);
    if (porClave.has(clave) && porClave.get(clave).precio <= precio) continue;
    const t = (o.delivery_time && o.delivery_time.times && o.delivery_time.times.total) || {};
    const sucursal = o.service_type.code === "pickup_point";
    porClave.set(clave, {
      id: clave,
      tipo: sucursal ? "sucursal" : "domicilio",
      nombre: `${o.carrier.name} · ${sucursal ? "retiro en sucursal" : "a domicilio"}${o.service_type.is_urgent ? " (express)" : ""}`,
      transportista: o.carrier.name,
      precio,
      dias: { min: o.delivery_time?.min ?? dias(t.min), max: o.delivery_time?.max ?? dias(t.max) },
      // Datos que hacen falta para crear el envío en Zipnova
      zipnova: { carrier_id: o.carrier.id, service_type: o.service_type.code, logistic_type: o.logistic_type, ...(junto ? { empaque: "junto" } : {}) },
      sucursales: sucursal ? (o.pickup_points || []).map(s => ({
        id: String(s.point_id),
        nombre: s.description,
        direccion: [s.location?.street, s.location?.street_number].filter(Boolean).join(" ") + (s.location?.city ? `, ${s.location.city}` : ""),
        horario: s.open_hours || ""
      })) : undefined
    });
  }
  return [...porClave.values()].filter(o => o.tipo === "domicilio" || (o.sucursales && o.sucursales.length));
}

function cotizarPorZona({ provincia }) {
  const z = CATALOGO.envio.zonasDeRespaldo;
  const precio = z[provincia] ?? z.resto;
  return [{ id: "zona", tipo: "domicilio", nombre: "Envío a domicilio por correo", transportista: null, precio, dias: { min: 3, max: 7 } }];
}

// lineas: [{ producto, cant }]; subtotal: suma de los productos (para el envío gratis)
// soloZona: no consulta Zipnova (para cobrar el precio por zona que el cliente ya eligió)
async function cotizar({ cp, provincia, localidad, lineas, subtotal, soloZona = false }) {
  const codigo = cpValido(cp);
  if (!codigo) throw new Error("Ingresá un código postal válido (4 números).");
  if (!PROVINCIAS.includes(provincia)) throw new Error("Elegí tu provincia.");
  if (!lineas.length) throw new Error("No hay productos para cotizar.");

  const conZipnova = !soloZona && process.env.ZIPNOVA_API_TOKEN && process.env.ZIPNOVA_API_SECRET && process.env.ZIPNOVA_ACCOUNT_ID;
  let opciones = [], respaldo = !conZipnova;
  if (conZipnova) {
    try {
      opciones = await cotizarZipnova({ cp: codigo, provincia, localidad, lineas, valor: subtotal });
      await anotarError(opciones.length ? null : { estado: 200, detalle: `Sin opciones para CP ${codigo} (${provincia})` });
    } catch (e) {
      console.error("Zipnova falló, se usa el precio por zona", e.message);
      await anotarError(e.zipnova || { estado: 0, detalle: e.message });
    }
    if (!opciones.length) respaldo = true;
  }
  if (respaldo) opciones = cotizarPorZona({ provincia });

  const gratisDesde = CATALOGO.envio.gratisDesde || 0;
  const gratis = gratisDesde > 0 && subtotal >= gratisDesde;
  for (const o of opciones) { o.precioOriginal = o.precio; if (gratis) o.precio = 0; }
  opciones.sort((a, b) => a.precio - b.precio || a.precioOriginal - b.precioOriginal);

  opciones.push({ id: "local", tipo: "local", nombre: "Retiro en el local", transportista: null, precio: 0, precioOriginal: 0,
    detalle: CATALOGO.local.direccion, dias: { min: null, max: null } });
  return { cp: codigo, provincia, opciones, gratisDesde, gratis, respaldo };
}

// Arma las líneas del pedido a partir de lo que manda el navegador, validando todo contra el catálogo
// (productos: el catálogo con los ajustes del editor, de _catalogo.js)
function lineasDelPedido(items, productos, { exigirPrecio = true, exigirTalle = true } = {}) {
  const lineas = [];
  const pedidos = {};   // pares pedidos de cada talle (para no vender más de los que hay)
  for (const it of (Array.isArray(items) ? items : []).slice(0, 30)) {
    const producto = productos.find(x => x.id === Number(it.id));
    if (!producto) throw new Error("Hay un producto que ya no está disponible. Actualizá la página.");
    const color = (producto.colores || []).find(c => c.id === it.color);
    // Precio del color elegido (si no se eligió color todavía, el más barato del modelo, solo para cotizar el envío)
    const rango = aplicarAjustes.rangoDe(producto);
    const precio = color ? aplicarAjustes.precioDe(producto, color.id) : (rango ? rango.min : 0);
    if (exigirPrecio && !(precio > 0)) throw new Error(`“${producto.nombre}”${color ? " en " + color.nombre : ""} tiene precio a consultar: consultalo por WhatsApp.`);
    const cant = Math.max(1, Math.min(10, parseInt(it.cant, 10) || 1));
    const linea = { producto, cant, precio, color };
    if (exigirTalle) {
      if (producto.agotado) throw new Error(`“${producto.nombre}” se agotó. Sacalo del carrito para seguir.`);
      const talle = Number(it.talle);
      if (!producto.talles.includes(talle)) throw new Error(`El talle ${it.talle} de “${producto.nombre}” no está disponible.`);
      if ((producto.colores || []).length && !color) throw new Error(it.color ? `“${producto.nombre}” en ese color ya no está disponible. Sacalo del carrito para seguir.` : `Elegí un color para “${producto.nombre}”.`);
      if (color && color.agotado) throw new Error(`“${producto.nombre}” en ${color.nombre} se agotó. Sacalo del carrito para seguir.`);
      if (color && color.sinTalle.includes(talle)) throw new Error(`El talle ${talle} de “${producto.nombre}”${color ? " en " + color.nombre : ""} se agotó. Sacalo del carrito para seguir.`);
      const quedan = color ? aplicarAjustes.paresDe(producto, color.id, talle) : null;
      const clave = `${producto.id}|${color ? color.id : ""}|${talle}`;
      pedidos[clave] = (pedidos[clave] || 0) + cant;
      if (quedan != null && pedidos[clave] > quedan) throw new Error(`Del talle ${talle} de “${producto.nombre}”${color ? " en " + color.nombre : ""} ${quedan === 1 ? "queda 1 solo par" : `quedan ${quedan} pares`}. Cambiá la cantidad en el carrito.`);
      linea.talle = talle;
    }
    lineas.push(linea);
  }
  if (!lineas.length) throw new Error("El pedido está vacío.");
  return lineas;
}

module.exports = { cotizar, lineasDelPedido, PROVINCIAS, paqueteJunto };
