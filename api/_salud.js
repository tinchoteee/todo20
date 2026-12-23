// Chequeo de salud de la tienda (/api/salud): revisa que todo lo que hace falta para vender esté andando.
// Lo consulta cada pocos minutos un monitor externo (UptimeRobot) y el chequeo automático de Claude:
// responde 200 si está todo bien y 503 si algo importante falla. No muestra claves ni datos privados.
const M = require("./_marca.js");
const db = require("./_db.js");
const { productosActuales } = require("./_catalogo.js");
const { cotizar } = require("./_envios.js");
const aplicarAjustes = require("../ajustes.js");

function conTiempo(promesa, ms = 12000) {
  return Promise.race([promesa, new Promise((_, no) => setTimeout(() => no(new Error("tardó demasiado")), ms))]);
}

async function chequear(nombre, importante, fn) {
  const t = Date.now();
  try {
    const detalle = await conTiempo(fn());
    return { nombre, ok: true, importante, detalle: detalle || "ok", ms: Date.now() - t };
  } catch (e) {
    return { nombre, ok: false, importante, detalle: e.message || String(e), ms: Date.now() - t };
  }
}

const tienePrecio = p => aplicarAjustes.precioDe(p) > 0 || (p.colores || []).some(c => aplicarAjustes.precioDe(p, c.id) > 0);

module.exports = async function salud(req, res) {
  const checks = await Promise.all([
    chequear("base de datos", true, async () => {
      if (!db.hayDB()) throw new Error("no está conectada la base de datos");
      const r = await db.comando("PING");
      if (String(r).toUpperCase() !== "PONG") throw new Error("no responde");
    }),
    chequear("catálogo", true, async () => {
      const productos = (await productosActuales()).filter(p => !p.oculto);
      const conPrecio = productos.filter(tienePrecio);
      if (!conPrecio.length) throw new Error("no hay productos con precio");
      const sinPrecio = productos.length - conPrecio.length;
      return `${productos.length} productos${sinPrecio ? `, ${sinPrecio} sin precio` : ""}`;
    }),
    chequear("mercado pago", true, async () => {
      if (!process.env.MP_ACCESS_TOKEN) throw new Error("falta MP_ACCESS_TOKEN");
      if (!process.env.MP_PUBLIC_KEY) throw new Error("falta MP_PUBLIC_KEY (formulario de tarjeta)");
      const r = await fetch("https://api.mercadopago.com/users/me", { headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}` } });
      if (!r.ok) throw new Error(`Mercado Pago rechazó la clave (error ${r.status})`);
    }),
    chequear("envíos (correo argentino)", true, async () => {
      const lista = (await productosActuales()).filter(p => !p.oculto);
      const p = lista.find(tienePrecio) || lista[0];
      const r = await cotizar({ cp: "1704", provincia: "Buenos Aires", localidad: "Ramos Mejía", lineas: [{ producto: p, cant: 1, precio: 1 }], subtotal: 1 });
      if (r.respaldo) throw new Error("el correo no cotiza: la tienda está usando el precio de respaldo");
      const suc = r.opciones.find(o => o.tipo === "sucursal");
      const dom = r.opciones.find(o => o.tipo === "domicilio");
      if (!suc) throw new Error("no aparece el envío a sucursal");
      if (!dom) throw new Error("no aparece el envío a domicilio");
      return `${suc.transportista} sucursal $${suc.precioOriginal} · domicilio $${dom.precioOriginal}`;
    }),
    chequear("mails de aviso", false, async () => {
      if (!process.env.RESEND_API_KEY) throw new Error("falta RESEND_API_KEY");
      if (!process.env.AVISOS_EMAIL) throw new Error("falta AVISOS_EMAIL");
    }),
    chequear("transferencia", false, async () => {
      if (!process.env.TRANSFERENCIA_ALIAS && !process.env.TRANSFERENCIA_CBU) throw new Error("faltan los datos bancarios");
    })
  ]);
  const ok = checks.every(c => c.ok || !c.importante);
  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=30");   // a lo sumo un chequeo real por minuto
  return res.status(ok ? 200 : 503).json({ tienda: M.nombreLargo, ok, estado: ok ? "TODO OK" : "HAY UN PROBLEMA", fecha: new Date().toISOString(), checks });
};
