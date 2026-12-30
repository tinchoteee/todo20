// Catálogo "vivo": productos.js + los cambios del editor (precios y agotados) guardados en la base de datos.
const M = require("./_marca.js");
const CATALOGO = require("../productos.js");
const aplicarAjustes = require("../ajustes.js");
const db = require("./_db.js");

let cache = null, cacheHasta = 0;

// Productos y colores nuevos cargados desde el editor (base de datos, clave "extra"). Se suman a CATALOGO.productos
// para que todo el servidor (envíos, emails, opiniones, stock) los conozca igual que a los de productos.js.
const BASE = CATALOGO.productos;
let extraCache = null, extraHasta = 0;
function usarExtra(extra) {
  extraCache = extra && typeof extra === "object" ? extra : { productos: [], colores: {} };
  extraHasta = Date.now() + 5000;
  CATALOGO.productos = aplicarAjustes.unir(BASE, extraCache);
  return extraCache;
}
async function cargarExtra(forzar) {
  if (!forzar && extraCache && Date.now() < extraHasta) return extraCache;
  if (!db.hayDB()) return usarExtra(null);
  try { return usarExtra(await db.leer(M.pre + "extra", null)); }
  catch (e) { console.error("No se pudieron leer los productos nuevos", e.message); if (forzar) throw e; return extraCache || usarExtra(null); }
}

// Aumentos generales de precios: los precios de productos.js se suben a mano; los que el dueño cargó
// en el editor (base de datos) se suben acá una sola vez, la primera vez que se leen después de publicar.
const AUMENTOS = [{ id: "2026-09-29-10", porcentaje: 10 }];
async function aplicarAumentos() {
  if (!db.hayDB()) return;
  for (const au of AUMENTOS) {
    if (!(await db.guardarSiNoExiste(`${M.pre}aumento:${au.id}`, { fecha: new Date().toISOString() }))) continue;
    try {
      const aj = await db.leer(M.pre + "ajustes", {}) || {};
      const sube = n => Math.round(n * (100 + au.porcentaje) / 100);
      for (const p of Object.values(aj.productos || {})) {
        if (p.precio > 0) p.precio = sube(p.precio);
        for (const c of Object.values(p.colores || {})) if (c.precio > 0) c.precio = sube(c.precio);
      }
      await db.guardar(M.pre + "ajustes", aj);
      console.log("Aumento aplicado a los precios del editor", au.id);
    } catch (e) {
      await db.comando("DEL", `${M.pre}aumento:${au.id}`).catch(() => {});   // se reintenta la próxima vez
      throw e;
    }
  }
}

// Precios fijados por el dueño: pisan una sola vez el precio que haya en el editor para ese modelo
// (y los precios por color), así manda el de productos.js. Después se puede volver a cambiar desde el editor.
const PRECIOS_FIJOS = [{ id: "2026-12-07-animal-print", ids: [69, 70] }, { id: "2026-12-07-panchas", ids: [71] }];
async function aplicarPreciosFijos() {
  if (!db.hayDB()) return;
  for (const pf of PRECIOS_FIJOS) {
    if (!(await db.guardarSiNoExiste(`${M.pre}precio-fijo:${pf.id}`, { fecha: new Date().toISOString() }))) continue;
    try {
      const aj = await db.leer(M.pre + "ajustes", {}) || {};
      for (const id of pf.ids) {
        const p = (aj.productos || {})[id];
        if (!p) continue;
        delete p.precio;
        for (const c of Object.values(p.colores || {})) delete c.precio;
      }
      await db.guardar(M.pre + "ajustes", aj);
    } catch (e) {
      await db.comando("DEL", `${M.pre}precio-fijo:${pf.id}`).catch(() => {});
      throw e;
    }
  }
}

// Stock inicial de lo nuevo: stockInicial (ej. 1) en un producto vale para todos sus colores; en un color, solo para ese
// color (para colores nuevos de un modelo que ya estaba). Se carga en cada talle una sola vez por tienda y color.
// Si el talle ya lleva la cuenta (lo cargó el editor), no se pisa.
async function aplicarStockInicial() {
  if (!db.hayDB()) return;
  for (const p of CATALOGO.productos) {
    if (p.oculto || !M.vende(p)) continue;
    for (const c of p.colores || []) {
      const n = c.stockInicial || p.stockInicial;
      if (!(n > 0) || c.oculto) continue;
      const candado = `${M.pre}stock-inicial:${p.id}:${c.id}`;
      if (!(await db.guardarSiNoExiste(candado, { fecha: new Date().toISOString() }))) continue;
      try {
        const hay = await db.leerPares(), cambios = {};
        for (const t of (c.talles || p.talles || [])) {
          const k = `${p.id}|${c.id}|${t}`;
          if (!(k in hay)) cambios[k] = n;
        }
        if (Object.keys(cambios).length) await db.cambiarPares(cambios);
      } catch (e) {
        await db.comando("DEL", candado).catch(() => {});
        throw e;
      }
    }
  }
}

// Stock fijado por el dueño: pone esas cantidades exactas una sola vez (pisa lo que hubiera).
// Después se puede cambiar desde el editor y las ventas descuentan como siempre.
const STOCK_FIJO = [
  { id: "2026-12-13-jean", pares: { "111|jean|35": 0, "111|jean|36": 1, "111|jean|37": 1, "111|jean|38": 1, "111|jean|39": 1, "111|jean|40": 1 } },
  { id: "2026-12-15-grecia-suela", pares: { "116|suela|35": 0, "116|suela|36": 1, "116|suela|37": 0, "116|suela|38": 1, "116|suela|39": 0, "116|suela|40": 0 } },
  { id: "2026-12-16-strass", pares: { "121|negro|35": 1, "121|negro|36": 0, "121|negro|37": 0, "121|negro|38": 1, "121|negro|39": 0, "121|negro|40": 0 } },
  { id: "2026-12-20-dos-hebillas", pares: { "131|chocolate|37": 0, "131|chocolate|38": 1, "131|chocolate|39": 0, "131|chocolate|40": 0, "131|suela|37": 1, "131|suela|38": 1, "131|suela|39": 1, "131|suela|40": 1 } },
  // 2026-12-20 (regla del dueño): siempre todo el rango 35–40; los talles que no hay van en 0 (agotados) para poder reactivarlos desde el editor.
  { id: "2026-12-20-completar-talles", pares: { "119|negro|35": 0, "123|negro|35": 0, "123|negro|37": 0, "123|negro|38": 0, "123|negro|39": 0, "123|negro|40": 0, "130|camel|35": 0, "130|camel|36": 0, "126|plata|35": 0, "126|plata|38": 0, "131|chocolate|35": 0, "131|chocolate|36": 0, "131|suela|35": 0, "131|suela|36": 0 } },
  // 2026-12-21 (pedido del dueño: "me entró mercadería nueva"): 1 par en cada talle del 35 al 40. `reponer` además saca esos talles de "agotado" en el editor.
  { id: "2026-12-21-reponer-sandalias", reponer: true, pares: { "116|negro|35": 1, "116|negro|36": 1, "116|negro|37": 1, "116|negro|38": 1, "116|negro|39": 1, "116|negro|40": 1, "130|camel|35": 1, "130|camel|36": 1, "130|camel|37": 1, "130|camel|38": 1, "130|camel|39": 1, "130|camel|40": 1, "123|negro|35": 1, "123|negro|36": 1, "123|negro|37": 1, "123|negro|38": 1, "123|negro|39": 1, "123|negro|40": 1, "114|negro|35": 1, "114|negro|36": 1, "114|negro|37": 1, "114|negro|38": 1, "114|negro|39": 1, "114|negro|40": 1, "115|negro|35": 1, "115|negro|36": 1, "115|negro|37": 1, "115|negro|38": 1, "115|negro|39": 1, "115|negro|40": 1, "119|negro|35": 1, "119|negro|36": 1, "119|negro|37": 1, "119|negro|38": 1, "119|negro|39": 1, "119|negro|40": 1 } },
  { id: "2026-12-30-bali-suela", pares: { "114|suela|35": 0, "114|suela|36": 1, "114|suela|37": 1, "114|suela|38": 1, "114|suela|39": 1, "114|suela|40": 1 } }
];
// Talles repuestos: los saca de "sin talle" y desmarca el color y el modelo agotados (como reponerTalle del editor)
async function reponerEnAjustes(claves) {
  const ajustes = await db.leer(M.pre + "ajustes", {}) || {};
  let cambio = false;
  for (const k of claves) {
    const [id, cid, t] = k.split("|");
    const a = ajustes.productos && ajustes.productos[id];
    if (!a) continue;
    if (a.agotado) { a.agotado = false; cambio = true; }
    const c = a.colores && a.colores[cid];
    if (!c) continue;
    if (c.agotado) { c.agotado = false; cambio = true; }
    if (Array.isArray(c.sinTalle) && c.sinTalle.map(Number).includes(+t)) { c.sinTalle = c.sinTalle.filter(x => +x !== +t); cambio = true; }
  }
  if (cambio) await db.guardar(M.pre + "ajustes", ajustes);
}
async function aplicarStockFijo() {
  if (!db.hayDB()) return;
  for (const sf of STOCK_FIJO) {
    const candado = `${M.pre}stock-fijo:${sf.id}`;
    if (!(await db.guardarSiNoExiste(candado, { fecha: new Date().toISOString() }))) continue;
    try {
      await db.cambiarPares(sf.pares);
      if (sf.reponer) await reponerEnAjustes(Object.keys(sf.pares).filter(k => sf.pares[k] > 0));
    }
    catch (e) { await db.comando("DEL", candado).catch(() => {}); throw e; }
  }
}

// Tareas de una sola vez (aumentos, precios y stock fijados): cada una deja un "candado" en la base.
// Se miran todos juntos en la misma lectura de los ajustes; cuando ya están todos, esta instancia no los vuelve a mirar.
// (Antes se intentaba crear cada candado en cada visita: ~35 comandos por lectura, y el 2026-12-26 se agotó el límite de Upstash.)
const candados = () => [
  ...AUMENTOS.map(x => `${M.pre}aumento:${x.id}`),
  ...PRECIOS_FIJOS.map(x => `${M.pre}precio-fijo:${x.id}`),
  ...STOCK_FIJO.map(x => `${M.pre}stock-fijo:${x.id}`),
  ...BASE.filter(p => !p.oculto && M.vende(p)).flatMap(p => (p.colores || [])
    .filter(c => (c.stockInicial || p.stockInicial) > 0 && !c.oculto).map(c => `${M.pre}stock-inicial:${p.id}:${c.id}`))
];
let tareasHechas = false, reintentarTareas = 0;
async function hacerTareas() {
  reintentarTareas = Date.now() + 60000;   // si alguna falla, se reintenta recién al minuto
  try { await aplicarAumentos(); } catch (e) { console.error("No se pudo aplicar el aumento", e.message); }
  try { await aplicarPreciosFijos(); } catch (e) { console.error("No se pudo fijar el precio", e.message); }
  try { await aplicarStockFijo(); } catch (e) { console.error("No se pudo fijar el stock", e.message); }
  try { await aplicarStockInicial(); } catch (e) { console.error("No se pudo cargar el stock inicial", e.message); }
}

// Una lectura completa: 2 comandos (ajustes + productos nuevos + candados, y los pares)
async function leerTodo() {
  const mirar = tareasHechas ? [] : candados();
  const [[ajustes, extra, ...hechas], pares] = await Promise.all([
    db.leerVarias([M.pre + "ajustes", M.pre + "extra", ...mirar]), db.leerPares()
  ]);
  if (hechas.every(Boolean)) tareasHechas = true;
  return { ajustes: ajustes || {}, extra, pares };
}

// Precios y agotados del editor + los pares que hay de cada talle.
// Si la base no responde: con { estricto: true } (editor) da error, para no mostrar ni guardar datos vacíos;
// si no, devuelve lo último que se leyó, o { fallo: true } si nunca se pudo leer.
let ultimo = null;
async function leerAjustes({ estricto } = {}) {
  if (!db.hayDB()) return { pares: {}, extra: usarExtra(null) };
  try {
    let d = await leerTodo();
    if (!tareasHechas && Date.now() > reintentarTareas) { await hacerTareas(); d = await leerTodo(); }
    ultimo = { ...d.ajustes, pares: d.pares, extra: usarExtra(d.extra) };
    return ultimo;
  } catch (e) {
    console.error("No se pudieron leer los ajustes", e.message);
    if (estricto) throw e;
    return ultimo || { pares: {}, extra: extraCache || usarExtra(null), fallo: true };
  }
}

let leyendo = null;   // si llegan dos pedidos juntos, comparten la misma lectura
async function productosActuales() {
  if (cache && Date.now() < cacheHasta) return cache;
  const ajustes = await (leyendo = leyendo || leerAjustes().finally(() => { leyendo = null; }));
  cache = aplicarAjustes(CATALOGO.productos.filter(M.vende), ajustes);   // sin los que esta marca no vende
  cacheHasta = Date.now() + 5000;
  return cache;
}
const olvidarCache = () => { cacheHasta = 0; leyendo = null; extraHasta = 0; };

module.exports = { productosActuales, leerAjustes, olvidarCache, cargarExtra, usarExtra };
