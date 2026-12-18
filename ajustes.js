// Aplica al catálogo los cambios hechos desde el editor (admin.html): precios y productos agotados.
// Lo usan la página y el servidor, así los dos ven exactamente lo mismo.
//
// Forma de los ajustes guardados:
// { productos: { "7": { nombre: "Nombre nuevo", precio: 32000, agotado: false, eliminado: false,
//                       colores: { "verde": { precio: 34000, agotado: false, eliminado: false, sinTalle: [35, 44] } } } },
//   pares: { "7|verde|38": 3 },     ← pares que hay de cada talle (se descuentan solos con cada venta).
//                                   Un talle sin número no lleva la cuenta; con 0 queda agotado.
//   extra: { productos: [ ...productos nuevos cargados desde el editor, con la misma forma que productos.js ],
//            colores: { "81": [ ...colores nuevos cargados desde el editor para un producto que ya estaba ] } } }
// Un color también puede tener foto: "f/<código>.jpg" (foto subida desde el editor, pisa a la de productos.js).
(function (fn) {
  if (typeof module !== "undefined" && module.exports) module.exports = fn;
  else window.aplicarAjustes = fn;
})((function () {
  function aplicarAjustes(productos, ajustes) {
    productos = aplicarAjustes.unir(productos, ajustes && ajustes.extra);
    const aj = (ajustes && ajustes.productos) || {};
    const pares = (ajustes && ajustes.pares) || {};
    // Los productos o colores con oculto:true están desactivados: no se muestran ni se pueden comprar.
    // Los que el dueño sacó desde el editor ("Sacar de la tienda") tienen eliminado:true en los ajustes.
    // Un color que el dueño sacó desde el editor tiene eliminado:true en los ajustes de ese color.
    const colorFuera = (a, c) => Boolean(a && a.colores && a.colores[c.id] && a.colores[c.id].eliminado);
    return productos.filter(p => !p.oculto && !(aj[p.id] && aj[p.id].eliminado)
      // si se sacaron todos sus colores, el modelo tampoco se muestra
      && !((p.colores || []).length && (p.colores || []).every(c => c.oculto || colorFuera(aj[p.id], c)))).map(original => {
      const a = aj[original.id] || {};
      const p = { ...original, colores: (original.colores || []).filter(c => !c.oculto && !colorFuera(a, c)).map(c => ({ ...c })) };
      // Nombre cambiado desde el editor (pisa al de productos.js)
      if (typeof a.nombre === "string" && a.nombre.trim()) p.nombre = a.nombre.trim();
      if (a.precio > 0) p.precio = a.precio;
      p.agotado = Boolean(a.agotado);
      for (const c of p.colores) {
        const ac = (a.colores && a.colores[c.id]) || {};
        if (ac.precio > 0) c.precio = ac.precio;
        if (aplicarAjustes.fotoSubida(ac.foto)) c.foto = ac.foto;   // foto cambiada desde el editor
        c.agotado = Boolean(ac.agotado);
        c.sinTalle = Array.isArray(ac.sinTalle) ? ac.sinTalle.map(Number) : [];
        c.pares = {};
        for (const t of p.talles) {
          const n = pares[`${p.id}|${c.id}|${t}`];
          if (n == null || n === "") continue;
          c.pares[t] = Math.max(0, parseInt(n, 10) || 0);
          if (c.pares[t] === 0 && !c.sinTalle.includes(t)) c.sinTalle.push(t);
        }
      }
      // Si todos los colores están agotados, o todos sus talles, el modelo queda agotado
      if (p.colores.length && p.colores.every(c => c.agotado || p.talles.every(t => c.sinTalle.includes(t)))) p.agotado = true;
      return p;
    });
  }
  // Foto subida desde el editor (se sirve desde la base de datos en /f/<código>.jpg)
  aplicarAjustes.fotoSubida = f => typeof f === "string" && /^f\/[a-f0-9]{16,64}\.jpg$/.test(f);
  // Suma al catálogo lo cargado desde el editor: productos nuevos y colores nuevos de productos que ya estaban.
  // No repite: si un producto o color ya está (mismo id), queda el que estaba. Devuelve una lista nueva.
  aplicarAjustes.unir = function (productos, extra) {
    if (!extra || (!(extra.productos || []).length && !Object.keys(extra.colores || {}).length)) return productos;
    const cols = extra.colores || {};
    const lista = productos.map(p => {
      const mas = (cols[p.id] || []).filter(c => c && c.id && !(p.colores || []).some(x => x.id === c.id));
      return mas.length ? { ...p, colores: [...(p.colores || []), ...mas] } : p;
    });
    const ids = new Set(lista.map(p => p.id));
    for (const p of extra.productos || []) if (p && p.id && !ids.has(p.id)) { lista.push(p); ids.add(p.id); }
    return lista;
  };
  // Precio de un producto en un color (el del color si tiene uno propio; si no, el del modelo). 0 = a consultar.
  // Dirección de cada producto para Google (2026-12-18): /nombre-del-producto-ID, por ejemplo /sandalias-bali-114.
  // Lo que manda es el número del final: si el nombre cambia, la dirección vieja sigue andando.
  aplicarAjustes.slugProducto = function (p) {
    const s = String(p.nombre || "calzado").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/ñ/g, "n").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70).replace(/-+$/, "");
    return (s || "calzado") + "-" + p.id;
  };
  aplicarAjustes.precioDe = function (p, colorId) {
    const c = (p.colores || []).find(x => x.id === colorId);
    return (c && c.precio > 0 ? c.precio : p.precio) || 0;
  };
  // Pares que quedan de un talle en un color (null = no se lleva la cuenta)
  aplicarAjustes.paresDe = function (p, colorId, talle) {
    const c = (p.colores || []).find(x => x.id === colorId);
    return c && c.pares && c.pares[talle] != null ? c.pares[talle] : null;
  };
  // Rango de precios del modelo (para mostrar "Desde $X" cuando los colores tienen precios distintos)
  aplicarAjustes.rangoDe = function (p) {
    const lista = (p.colores && p.colores.length ? p.colores.map(c => aplicarAjustes.precioDe(p, c.id)) : [p.precio || 0]).filter(n => n > 0);
    return lista.length ? { min: Math.min(...lista), max: Math.max(...lista) } : null;
  };
  // Descuento por monto de compra (ver "descuento" en productos.js). Recibe [{ precio, cant }] y devuelve
  // el precio con descuento de cada línea (redondeado a centavos) y los totales. Página y servidor usan esta misma cuenta.
  // extra: porcentaje de descuento por pagar con transferencia (se aplica después del de monto, solo a los productos).
  // Código de descuento (productos.js → cupones). huella = sha256("nacireina:" + código), la calcula quien llama
  // (navegador y servidor). Devuelve { codigo, porcentaje } o null si no existe o ya venció.
  aplicarAjustes.normalizarCupon = c => String(c || "").trim().toUpperCase();
  aplicarAjustes.cupon = function (codigo, huella, cupones, ahora) {
    const c = aplicarAjustes.normalizarCupon(codigo);
    const k = c && Array.isArray(cupones) ? cupones.find(x => x.huella === huella) : null;
    if (!k || !(Number(k.porcentaje) > 0)) return null;
    if (k.hasta && (ahora || Date.now()) > Date.parse(k.hasta)) return null;
    return { codigo: c, porcentaje: Number(k.porcentaje), hasta: k.hasta || "" };
  };
  // Orden: descuento por monto → código de descuento (cupon, %) → transferencia (extra, %). Nunca al envío.
  // Promo por pares (cfg.pack = { pares: 2, porcentaje: 10, sumar: false }): llevando esa cantidad de pares o más,
  // porcentaje OFF en los productos. sumar:false = no se suma al descuento por monto (se aplica el mayor de los dos);
  // sumar:true = se aplican los dos, uno después del otro. Devuelve en "etiqueta" el texto para mostrar.
  aplicarAjustes.pack = cfg => {
    const k = cfg && cfg.pack;
    return k && Number(k.pares) > 1 && Number(k.porcentaje) > 0 ? { pares: Number(k.pares), porcentaje: Number(k.porcentaje), sumar: Boolean(k.sumar) } : null;
  };
  aplicarAjustes.conDescuento = function (lineas, cfg, extra, cupon) {
    const subtotal = lineas.reduce((a, l) => a + l.precio * l.cant, 0);
    const pctM = cfg && cfg.desde > 0 && subtotal >= cfg.desde ? Number(cfg.porcentaje) || 0 : 0;
    const pk = aplicarAjustes.pack(cfg);
    const pares = lineas.reduce((a, l) => a + (Number(l.cant) || 0), 0);
    const pctP = pk && pares >= pk.pares ? pk.porcentaje : 0;
    // Uno solo (el mayor) o los dos juntos, según pack.sumar
    const etapas = pk && pk.sumar ? [pctM, pctP].filter(Boolean) : [Math.max(pctM, pctP)].filter(Boolean);
    const pct = Math.round((100 - etapas.reduce((a, x) => a * (100 - x) / 100, 100)) * 100) / 100;
    const porPack = pctP > 0 && (pk.sumar || pctP >= pctM);
    const porMonto = pctM > 0 && (!pk || pk.sumar || pctM > pctP);
    const etiqueta = !pct ? "" : porPack && porMonto ? `${pctM}% + ${pctP}% OFF (${pk.pares} pares)`
      : porPack ? `${pctP}% OFF (${pk.pares} pares)` : `${pctM}% OFF`;
    const suma = ps => Math.round(ps.reduce((a, p, i) => a + p * lineas[i].cant, 0) * 100) / 100;
    const conMonto = lineas.map(l => Math.round(etapas.reduce((v, x) => v * (100 - x) / 100, l.precio) * 100) / 100);
    const totalMonto = suma(conMonto);
    const pctC = Number(cupon) > 0 ? Number(cupon) : 0;
    const conCupon = pctC ? conMonto.map(p => Math.round(p * (100 - pctC)) / 100) : conMonto;
    const totalCupon = suma(conCupon);
    const pctT = Number(extra) > 0 ? Number(extra) : 0;
    const precios = pctT ? conCupon.map(p => Math.round(p * (100 - pctT)) / 100) : conCupon;
    const total = suma(precios);
    return { subtotal, porcentaje: pct, etiqueta, pares, porcentajePack: porPack ? pctP : 0, descuento: Math.round((subtotal - totalMonto) * 100) / 100,
      porcentajeCupon: pctC, descuentoCupon: Math.round((totalMonto - totalCupon) * 100) / 100,
      porcentajeTransferencia: pctT, descuentoTransferencia: Math.round((totalCupon - total) * 100) / 100, total, precios };
  };
  return aplicarAjustes;
})());
