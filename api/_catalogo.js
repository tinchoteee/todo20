// Catálogo "vivo": productos.js + los cambios del editor (precios y agotados) guardados en la base de datos.
const M = require("./_marca.js");
const CATALOGO = require("../productos.js");
const aplicarAjustes = require("../ajustes.js");
const db = require("./_db.js");

let cache = null, cacheHasta = 0;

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

// Precios y agotados del editor + los pares que hay de cada talle
async function leerAjustes() {
  let ajustes = {}, pares = {};
  try { await aplicarAumentos(); } catch (e) { console.error("No se pudo aplicar el aumento", e.message); }
  try { await aplicarPreciosFijos(); } catch (e) { console.error("No se pudo fijar el precio", e.message); }
  try { ajustes = await db.leer(M.pre + "ajustes", {}) || {}; }
  catch (e) { console.error("No se pudieron leer los ajustes", e.message); }
  try { pares = await db.leerPares(); }
  catch (e) { console.error("No se pudieron leer los pares", e.message); }
  return { ...ajustes, pares };
}

async function productosActuales() {
  if (cache && Date.now() < cacheHasta) return cache;
  cache = aplicarAjustes(CATALOGO.productos.filter(M.vende), await leerAjustes());   // sin los que esta marca no vende
  cacheHasta = Date.now() + 5000;
  return cache;
}
const olvidarCache = () => { cacheHasta = 0; };

module.exports = { productosActuales, leerAjustes, olvidarCache };
