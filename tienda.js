"use strict";
// Marca de la tienda: el mismo código arma Nací Reina y Todo20 Calzados (marcas/todo20/armar.js pone window.MARCA).
const MARCA = Object.assign({
  id: "nacireina", nombre: "Nací Reina", nombreLargo: "Nací Reina Calzados", efectos3d: false, portadaNR: true, club: true,
  simbolos: ["♛", "✦", "♥", "✧", "♛"], colores: ["#E0157F", "#D4A017"], emoji: "👑",
  instagram: "https://www.instagram.com/nacireinacalzados/"
}, window.MARCA ? { portadaNR: false, club: false } : {}, window.MARCA || {});
if (CATALOGO.clubPausado) MARCA.club = false;   // club de puntos pausado (productos.js → clubPausado)
// Productos que esta marca no vende (productos.js → excluirEn)
{ const fuera = new Set(((CATALOGO.excluirEn || {})[MARCA.id] || []).map(Number)); if (fuera.size) CATALOGO.productos = CATALOGO.productos.filter(p => !fuera.has(p.id)); }
// Tienda (Nací Reina / Todo20): catálogo, página de producto, carrito y checkout por pasos.
// Los productos, precios y la configuración del envío están en productos.js.
// Los precios y agotados que se cambian desde el editor (admin.html) llegan de /api/stock.

let PRODUCTOS = aplicarAjustes(CATALOGO.productos, {});
const ENVIO = CATALOGO.envio;
const WHATSAPP = MARCA.whatsapp || CATALOGO.whatsapp || "";
const PROVINCIAS = ["CABA", "Buenos Aires", "Catamarca", "Chaco", "Chubut", "Córdoba", "Corrientes", "Entre Ríos", "Formosa",
  "Jujuy", "La Pampa", "La Rioja", "Mendoza", "Misiones", "Neuquén", "Río Negro", "Salta", "San Juan", "San Luis",
  "Santa Cruz", "Santa Fe", "Santiago del Estero", "Tierra del Fuego", "Tucumán"];
const CELU = matchMedia("(max-width: 760px)");   // vista de celular
// El orden de las secciones (menú, filas del celular y catálogo) sale de productos.js → ordenSecciones
const ORDEN_SECCIONES = CATALOGO.ordenSecciones || [];
const puestoSeccion = id => { const i = ORDEN_SECCIONES.indexOf(id); return i < 0 ? 99 : i; };
const CATS = [
  { id: "todo", nombre: "Todo" },
  ...[
    { id: "botas", nombre: "Botas" }, { id: "borcegos", nombre: "Borcegos" }, { id: "chavitos", nombre: "Chavitos" },
    { id: "zapatos", nombre: "Zapatos" }, { id: "zapatillas", nombre: "Zapatillas" },
    { id: "sandalias", nombre: "Sandalias" }, { id: "suecos", nombre: "Suecos" }
  ].sort((a, b) => puestoSeccion(a.id) - puestoSeccion(b.id))
].filter(c => c.id === "todo" || PRODUCTOS.some(p => p.cat === c.id));

// ---------- Utilidades ----------
const $ = s => document.querySelector(s);
const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// Íconos dibujados (en lugar de emojis): mismo trazo y tamaño en todos los celulares
const ICONO = (() => {
  const svg = d => `<svg class="ic" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  return {
    camion: svg('<path d="M3 6h11v10H3z"/><path d="M14 9h4l3 3v4h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>'),
    regalo: svg('<rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12"/><path d="M12 8c-1.5-3-5-3.5-5-1.2C7 8 9 8 12 8zm0 0c1.5-3 5-3.5 5-1.2C17 8 15 8 12 8z"/>'),
    arbol: svg('<path d="M12 3l5 7h-2.5l4 6h-13l4-6H7z"/><path d="M12 16v4"/>'),
    etiqueta: svg('<path d="M3 12V4h8l9 9-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>'),
    corazon: svg('<path d="M12 20s-7.5-4.6-9-9.4C2 7.3 4.2 4.5 7.3 4.5c2 0 3.6 1.2 4.7 2.9 1.1-1.7 2.7-2.9 4.7-2.9 3.1 0 5.3 2.8 4.3 6.1-1.5 4.8-9 9.4-9 9.4z"/>'),
    lupa: svg('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4M11 8.5v5M8.5 11h5"/>')
  };
})();
const iconoFiestas = () => /navidad/i.test(FIESTAS && FIESTAS.nombre || "") ? ICONO.arbol : ICONO.regalo;
const pesos = n => "$" + Math.round(n).toLocaleString("es-AR");
const producto = id => PRODUCTOS.find(p => p.id === id);
const precioDe = aplicarAjustes.precioDe;   // precio del color elegido (o del modelo)
const rangoDe = aplicarAjustes.rangoDe;     // { min, max } entre todos los colores, o null si es a consultar
const paresDe = aplicarAjustes.paresDe;     // pares que quedan de un talle (null = no se lleva la cuenta)
const precioTxt = p => { const r = rangoDe(p); return !r ? "Consultar precio" : r.min !== r.max ? "Desde " + pesos(r.min) : pesos(r.min); };
const colorDe = (p, cid) => (p.colores || []).find(c => c.id === cid);
const nombreCat = id => (CATS.find(c => c.id === id) || { nombre: id }).nombre;
const fotoDe = (p, cid) => (colorDe(p, cid) || {}).foto || p.foto || ((p.colores || []).find(c => c.foto) || {}).foto || "";
const img = (src, alt = "") => src ? `<img src="${esc(src)}" alt="${esc(alt)}" loading="lazy">` : "";
const wa = texto => (WHATSAPP ? `https://wa.me/${WHATSAPP}` : "https://wa.me/") + (texto ? "?text=" + encodeURIComponent(texto) : "");
const leer = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def } catch (e) { return def } };
const escribir = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) {} };

// ---------- Datos públicos del servidor y Píxel de Meta ----------
// El número del píxel se carga en Vercel (META_PIXEL_ID). Sin número, no se mide nada.
const configPublica = fetch("/api/config").then(r => r.json()).catch(() => ({}));
const pixelListo = configPublica.then(c => {
  if (!c.metaPixelId) return false;
  /* Código oficial de Meta */
  !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version="2.0";n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,"script","https://connect.facebook.net/en_US/fbevents.js");
  // Sin eventos automáticos: Meta contaba clics en cualquier botón y aparecían miles de "agregar al carrito"
  // que la tienda nunca mandó (2026-10-12). Solo se mide lo que manda medir().
  fbq("set", "autoConfig", false, String(c.metaPixelId));
  // Coincidencias avanzadas: si el cliente ya completó sus datos en el checkout, el píxel se los pasa a Meta
  // (el código de Meta los cifra antes de mandarlos) para reconocer la venta y mejorar los anuncios.
  fbq("init", String(c.metaPixelId), datosParaMeta());
  fbq("track", "PageView");
  return true;
});
// Meta: fbclid del anuncio (se guarda 90 días) y cookies del píxel. Viajan con el pedido para la API de Conversiones (api/_meta.js).
const FBC = (() => {
  const f = new URLSearchParams(location.search).get("fbclid");
  if (f) escribir("nacireina-fbc", { v: `fb.1.${Date.now()}.${f}`, t: Date.now() });
  const g = leer("nacireina-fbc", null);
  return g && Date.now() - g.t < 90 * 864e5 ? g.v : "";
})();
const galleta = n => decodeURIComponent((document.cookie.match(new RegExp("(?:^|; )" + n + "=([^;]*)")) || [])[1] || "");
const datosNav = () => ({ fbp: galleta("_fbp"), fbc: galleta("_fbc") || FBC, url: location.origin + location.pathname });
function datosParaMeta() {
  const d = leer("nacireina-datos", {}), z = leer("nacireina-cp", {});
  const llano = v => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const partes = llano(d.nombre).split(/\s+/).filter(Boolean);
  let tel = String(d.telefono || "").replace(/\D/g, "").replace(/^0+/, "").replace(/^54/, "");
  if (tel.length === 11 && tel.startsWith("9")) tel = tel.slice(1);
  if (tel.length === 12) for (const i of [2, 3, 4]) if (tel.substr(i, 2) === "15") { tel = tel.slice(0, i) + tel.slice(i + 2); break; }
  if (tel) tel = "54" + tel;
  const am = { em: llano(d.email), ph: tel, fn: partes[0], ln: partes.slice(1).join(" "), ct: llano(z.localidad || d.localidad).replace(/[^a-z]/g, ""),
    st: llano(z.provincia).replace(/[^a-z]/g, ""), zp: String(z.cp || "").toLowerCase().replace(/[^a-z0-9]/g, ""), external_id: llano(d.email) };
  Object.keys(am).forEach(k => { if (!am[k]) delete am[k]; });
  if (Object.keys(am).length) am.country = "ar";
  return am;
}
const medir = (evento, datos, id) => { medirGoogle(evento, datos, id); return pixelListo.then(ok => { if (ok) fbq("track", evento, { currency: "ARS", ...datos }, id ? { eventID: id } : undefined); }); };
// Google Tag Manager (index.html): los mismos momentos con los nombres de Google Analytics 4
// (view_item, add_to_cart, begin_checkout, purchase, search). En GTM se usan con un activador "Evento personalizado".
function medirGoogle(evento, d, id) {
  const nombre = { ViewContent: "view_item", AddToCart: "add_to_cart", InitiateCheckout: "begin_checkout", Purchase: "purchase", Search: "search", AddToWishlist: "add_to_wishlist" }[evento];
  if (!nombre) return;
  const dl = window.dataLayer = window.dataLayer || [];
  const ga = typeof window.gtag === "function" ? window.gtag : null;   // Google Analytics directo (index.html)
  if (nombre === "search") { if (ga) ga("event", "search", { search_term: d.search_string }); else dl.push({ event: "search", search_term: d.search_string }); return; }
  const items = (d.content_ids || []).map(i => { const p = producto(+i); return { item_id: String(i), item_name: p ? p.nombre : (d.content_name || ""), item_category: p ? nombreCat(p.cat) : undefined }; });
  const datos = { currency: "ARS", value: d.value || 0, ...(id ? { transaction_id: String(id) } : {}), items };
  if (ga) { ga("event", nombre, datos); return; }
  dl.push({ ecommerce: null });
  dl.push({ event: nombre, ecommerce: datos });
}
// Para Google: cada producto con su propia dirección (?p=ID, la del sitemap), descripción y ficha de producto.
const SITIO_WEB = "https://www.nacireinacalzados.com/";   // el dominio sin www redirige a www (Vercel)
// Páginas que ya arma el servidor para Google (/sandalias, /sandalias-bali-114): traen título, ficha y texto propios.
const SEO_SERVIDOR = document.getElementById("seoBloque");
const SEO_CAT = (CATALOGO.seo && CATALOGO.seo.categorias) || {};
const linkCat = id => SEO_CAT[id] ? "/" + SEO_CAT[id].slug : "#cat/" + id;
const linkProd = p => "/" + aplicarAjustes.slugProducto(p);
function seoPagina(p) {
  if (SEO_SERVIDOR) return;   // la cabecera ya viene bien armada desde el servidor
  const head = document.head, base = SITIO_WEB;
  const canon = head.querySelector('link[rel="canonical"]'), desc = head.querySelector('meta[name="description"]');
  if (!seoPagina.inicio) seoPagina.inicio = { canon: canon && canon.href, desc: desc && desc.content };
  let ld = document.getElementById("ldProducto");
  if (!p) {
    if (canon && seoPagina.inicio.canon) canon.href = seoPagina.inicio.canon;
    if (desc && seoPagina.inicio.desc) desc.content = seoPagina.inicio.desc;
    if (ld) ld.remove();
    return;
  }
  if (!/nacireina/.test(location.hostname) && location.hostname !== "localhost") return;   // solo en Nací Reina
  const rango = rangoDe(p), talles = p.talles || [], colores = (p.colores || []).filter(c => !c.oculto);
  const texto = [p.desc || p.nombre, rango ? `Desde ${pesos(rango.min)}.` : "", colores.length > 1 ? `Colores: ${colores.map(c => c.nombre).join(", ")}.` : "",
    talles.length ? `Talles del ${talles[0]} al ${talles[talles.length - 1]}.` : "", "Envíos a todo el país o retiro en Ramos Mejía."].filter(Boolean).join(" ");
  if (canon) canon.href = base + aplicarAjustes.slugProducto(p);
  if (desc) desc.content = texto.slice(0, 300);
  if (!ld) { ld = document.createElement("script"); ld.type = "application/ld+json"; ld.id = "ldProducto"; head.appendChild(ld); }
  const fotos = [...new Set(colores.map(c => c.foto).filter(Boolean))].map(f => new URL(f, base).href);
  ld.textContent = JSON.stringify({
    "@context": "https://schema.org", "@type": "Product", name: p.nombre, description: texto, sku: String(p.id),
    image: fotos.slice(0, 6), brand: { "@type": "Brand", name: "Nací Reina" }, category: "Calzado > " + busquedaCat(p.cat),
    offers: rango ? { "@type": "AggregateOffer", priceCurrency: "ARS", lowPrice: rango.min, highPrice: rango.max || rango.min, offerCount: Math.max(1, colores.length),
      availability: p.agotado ? "https://schema.org/OutOfStock" : "https://schema.org/InStock", url: base + aplicarAjustes.slugProducto(p) } : undefined
  });
}

async function api(ruta, datos) {
  let r;
  try {
    r = await fetch(ruta, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos) });
  } catch (e) { throw new Error("No pudimos conectarnos. Revisá tu conexión y probá de nuevo."); }
  if (r.status === 404 || r.status === 501) throw new Error("Esto funciona cuando la página está publicada en internet.");
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Algo salió mal. Probá de nuevo en un momento.");
  return d;
}

// Último stock conocido (para que la página no parpadee mientras llega el actualizado)
PRODUCTOS = aplicarAjustes(CATALOGO.productos, leer("nacireina-stock", {}));

// ---------- Stock ----------
// ¿Hay stock de ese talle? (si no se eligió color, alcanza con que algún color lo tenga)
function talleDisponible(p, cid, t) {
  if (p.agotado) return false;
  const cols = p.colores || [];
  if (!cols.length) return true;
  return (cid ? cols.filter(c => c.id === cid) : cols).some(c => !c.agotado && !c.sinTalle.includes(t));
}
// Máximo que se puede llevar de un talle: los pares que quedan (si se lleva la cuenta), hasta 10
const maxCant = (p, cid, t) => Math.min(10, paresDe(p, cid, t) ?? 10);
function problemaItem(i) {
  const p = producto(i.id);
  if (!(precioDe(p, i.color) > 0)) return "Precio a consultar";
  if (!talleDisponible(p, i.color, i.talle)) return "Se agotó";
  return null;
}

// ---------- Carrito ----------
let carrito = leer("nacireina-carrito", []).filter(i => producto(i.id) && producto(i.id).talles.includes(i.talle));
const subtotal = () => carrito.reduce((a, i) => a + precioDe(producto(i.id), i.color) * i.cant, 0);
// Descuento por monto (ver "descuento" en productos.js): misma cuenta que hace el servidor al cobrar
const DESCUENTO = CATALOGO.descuento || { desde: 0, porcentaje: 0 };
// Promo por pares ("llevá 2, ahorrá 10%", productos.js → descuento.pack). Si no se suma al descuento por monto y es igual
// o mayor, el de monto ya no se anuncia (cualquiera que llegue a ese monto ya tiene el de pares).
const PACK = aplicarAjustes.pack(DESCUENTO);
// Regalo automático (reel "15 detalles", 2026-12-20): productos.js → regalo. desde 0 = con cualquier compra
const REGALO = CATALOGO.regalo && CATALOGO.regalo.activo && CATALOGO.regalo.nombre ? CATALOGO.regalo : null;
const regaloLogrado = sub => Boolean(REGALO && sub > 0 && sub >= (REGALO.desde || 0));
const MONTO_VISIBLE = DESCUENTO.desde > 0 && DESCUENTO.porcentaje > 0 && !(PACK && !PACK.sumar && PACK.porcentaje >= DESCUENTO.porcentaje);
// Código de descuento (productos.js → cupones): se guarda en el navegador; también llega con ?cupon=CODIGO
let cupon = null;
const cuenta = extra => aplicarAjustes.conDescuento(carrito.map(i => ({ precio: precioDe(producto(i.id), i.color), cant: i.cant })), DESCUENTO, extra, cupon ? cupon.porcentaje : 0);
async function huellaCupon(c) {
  try {
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("nacireina:" + c));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
  } catch (e) { return ""; }
}
async function ponerCupon(codigo) {
  const c = aplicarAjustes.normalizarCupon(codigo).slice(0, 30);
  cupon = c ? aplicarAjustes.cupon(c, await huellaCupon(c), CATALOGO.cupones) : null;
  escribir("nacireina-cupon", cupon ? cupon.codigo : "");
  pintarCarrito();
  if (!$("#vista-checkout").hidden) pintarCheckout();
  return cupon;
}
// Descuento por transferencia: solo si el servidor tiene cargados los datos de la cuenta (ver /api/config)
let transf = null;
configPublica.then(c => {
  transf = c && c.transferencia ? c.transferencia : null;
  const faq = document.querySelector("[data-transf-faq]");
  document.querySelectorAll("[data-pct-transf]").forEach(el => { if (transf && transf.porcentaje) el.textContent = transf.porcentaje; });
  if (faq && transf && transf.porcentaje) faq.textContent = `También podés pagar con transferencia bancaria y tenés ${transf.porcentaje}% OFF en los productos.`;
  if (!$("#vista-producto").hidden && sel.id) pintarProducto();
  if (!$("#vista-checkout").hidden) pintarCheckout();
  pintarAvisoTransf();
});
// Cartelito en el carrito y en el resumen del checkout: "con transferencia pagás $X (10% OFF)"
function pintarAvisoTransf() {
  const hay = transf && transf.porcentaje && carrito.length && !hayConsultar();
  const txt = hay ? `💸 <b>${transf.porcentaje}% OFF pagando con transferencia bancaria</b>: tus productos te quedan en <b>${pesos(cuenta(transf.porcentaje).total)}</b>${$("#vista-checkout").hidden ? "" : ". Elegilo en el paso 3 (Pago)"}.` : "";
  document.querySelectorAll("[data-aviso-transf]").forEach(el => { el.hidden = !hay; el.innerHTML = txt; });
  pintarAvisoClub();
}
// Club de puntos (Nací Reina, MARCA.club; desde 2026-12-10, antes era de Todo20): botón, franja del inicio y "con esta compra sumás N puntos". Las compras de la página suman solas
// a la cuenta del club con el mismo celular (api/_puntos.js → sumarPorCompraWeb).
let clubCfg = null;
if (MARCA.club) {
  document.querySelectorAll("[data-club]").forEach(el => { el.hidden = false; });
  fetch("/api/puntos?accion=info").then(r => r.ok ? r.json() : null).then(d => { if (d && d.cfg) { clubCfg = d.cfg; pintarAvisoTransf(); pintarFranjaClub(); } }).catch(() => {});
  addEventListener("load", () => { pintarAvisoTransf(); pintarFranjaClub(); });   // sin servidor usa las reglas de puntos-logica.js
}
// Franja del club en el inicio: reglas y premios reales (los que pone el dueño en el panel)
function pintarFranjaClub() {
  const ul = document.getElementById("nrClubPremios"), c = clubCfg || (window.PuntosLogica && PuntosLogica.config());
  if (!ul || !c) return;
  const pts = n => `${n} ${n === 1 ? "punto" : "puntos"}`;
  document.getElementById("nrClubRegla").innerHTML = `Cada <b>${pesos(c.cadaPesos)}</b> que gastás en el local o en la página = <b>${pts(c.puntosPorTramo)}</b>.` +
    (c.bienvenida > 0 ? ` Y al anotarte te regalamos ${pts(c.bienvenida)}.` : "");
  ul.innerHTML = c.premios.filter(p => p.activo !== false).sort((a, b) => a.puntos - b.puntos).slice(0, 4)
    .map(p => `<li><span class="e" aria-hidden="true">${esc(p.emoji)}</span><b>${esc(p.nombre)}</b><span class="p">${p.puntos}<small>pts</small></span></li>`).join("");
}
const clubPuntos = monto => { const c = clubCfg || (window.PuntosLogica && PuntosLogica.config()); return c ? Math.floor(monto / c.cadaPesos) * c.puntosPorTramo : 0; };
function pintarAvisoClub() {
  const hay = MARCA.club && carrito.length && !hayConsultar();
  let txt = "";
  if (hay) {
    const n = clubPuntos(cuenta(transf && transf.porcentaje).total), c = clubCfg || (window.PuntosLogica && PuntosLogica.config()) || { cadaPesos: 10000 };
    const club = `<a href="/club" target="_blank" rel="noopener">Club ${esc(MARCA.nombre)}</a>`;
    txt = n > 0 ? `⭐ Con esta compra sumás <b>${n} ${n === 1 ? "punto" : "puntos"}</b> en el ${club}. Se cargan solos en tu cuenta con el celular que pongas en la compra (si no tenés, creala después con ese mismo celular).`
      : `⭐ Cada ${pesos(c.cadaPesos)} sumás puntos en el ${club} para canjear por premios.`;
  }
  document.querySelectorAll("[data-aviso-club]").forEach(el => { el.hidden = !hay; el.innerHTML = txt; });
}
const totalProductos = () => cuenta().total;
const hayConsultar = () => carrito.some(problemaItem);
const detalleItem = i => { const p = producto(i.id), c = colorDe(p, i.color); return `${c ? c.nombre + " · " : ""}Talle ${i.talle}`; };

function guardarCarrito() {
  escribir("nacireina-carrito", carrito);
  pintarCarrito();
  if (!$("#vista-checkout").hidden) {
    if (!carrito.length || hayConsultar()) { location.hash = ""; return; }
    ck.cot = null; ck.opcion = null; ck.sucursal = null; if (ck.paso > 2) ck.paso = 2; pintarCheckout();
  }
}
function agregar(id, color, talle) {
  const ex = carrito.find(i => i.id === id && i.talle === talle && i.color === color);
  if (ex) ex.cant = Math.min(maxCant(producto(id), color, talle), ex.cant + 1); else carrito.push({ id, color, talle, cant: 1 });
  guardarCarrito();
  const p = producto(id);
  medir("AddToCart", { content_ids: [String(id)], content_name: p.nombre, content_type: "product", value: precioDe(p, color) || 0 });
}

function pintarCarrito() {
  const cant = carrito.reduce((a, i) => a + i.cant, 0);
  const c = $("#contador"), antes = Number(c.textContent) || 0;
  c.textContent = cant || "";
  if (cant > antes) { const b = $("#abrirCarrito"); b.classList.remove("salto"); void b.offsetWidth; b.classList.add("salto"); }
  $("#abrirCarrito").setAttribute("aria-label", `Ver carrito (${cant} ${cant === 1 ? "producto" : "productos"})`);
  $("#panelF").hidden = !carrito.length;
  if (typeof pintarAvisoTransf === "function") pintarAvisoTransf();
  $("#items").innerHTML = carrito.length ? carrito.map((i, n) => { const p = producto(i.id); const prob = problemaItem(i); return `
    <div class="item">
      <a class="mini" href="${linkProd(p)}" data-ruta="p/${p.id}">${img(fotoDe(p, i.color), p.nombre)}</a>
      <div>
        <b>${esc(p.nombre)}</b>
        <div class="det">${esc(detalleItem(i))}</div>
        ${prob === "Se agotó" ? `<div class="aviso-error">Se agotó · <button class="link" data-quitar="${n}">Sacar del carrito</button></div>` : ""}
        <div class="abajo">
          <div class="cant"><button data-menos="${n}" aria-label="Quitar uno">−</button><span>${i.cant}</span><button data-mas="${n}" aria-label="Sumar uno">+</button></div>
          <span class="m">${precioDe(p, i.color) > 0 ? pesos(precioDe(p, i.color) * i.cant) : "A consultar"}</span>
        </div>
      </div>
    </div>`; }).join("") + (regaloLogrado(subtotal()) ? `<div class="item item-regalo"><span class="mini">${ICONO.regalo}</span><div><b>De regalo: ${esc(REGALO.nombre)}</b><div class="det">Va con tu pedido, sin cargo</div></div></div>` : "") : `<div class="vacio"><img class="isotipo-grande" src="img/isotipo.svg" alt="">Tu carrito está vacío.<br><br><a class="link" href="#catalogo" data-cerrar>Ver productos</a></div>`;

  const sub = subtotal();
  const sinPrecio = carrito.some(i => !(precioDe(producto(i.id), i.color) > 0));
  const cta = cuenta();
  $("#subtotal").textContent = sinPrecio ? (sub ? pesos(cta.total) + " + a consultar" : "A consultar") : pesos(cta.total);
  $("#filaDescuento").hidden = !cta.porcentaje && !cta.porcentajeCupon;
  $("#filaDescuento").innerHTML = (cta.porcentaje ? `<div><span>Descuento ${esc(cta.etiqueta)}</span><span>−${pesos(cta.descuento)}</span></div>` : "")
    + (cta.porcentajeCupon ? `<div><span>Código ${esc(cupon.codigo)} (${cta.porcentajeCupon}% OFF)</span><span>−${pesos(cta.descuentoCupon)}</span></div>` : "");
  pintarBarraBeneficios(sub);
  pintarAvisoPack(cta);
  $("#notaConsultar").hidden = !hayConsultar();
  $("#notaConsultar").textContent = carrito.some(i => problemaItem(i) === "Se agotó")
    ? "Hay productos que se agotaron. Sacalos del carrito para seguir con la compra."
    : "Hay productos con precio a consultar. Para pagar online, consultalos por WhatsApp o sacalos del carrito.";
  $("#iniciarCompra").toggleAttribute("aria-disabled", hayConsultar());
  $("#iniciarCompra").style.opacity = hayConsultar() ? ".45" : "";
  $("#iniciarCompra").style.pointerEvents = hayConsultar() ? "none" : "";
  let t = "¡Hola " + MARCA.nombre + "! Quiero consultar por:\n\n" + carrito.map(i => `• ${i.cant} x ${producto(i.id).nombre} - ${detalleItem(i)}`).join("\n");
  $("#waCarrito").href = wa(t);
}
// Promo por pares en el carrito: "Sumá 1 par más y tenés 10% OFF" / "¡Tenés 10% OFF por llevar 2 pares!"
function pintarAvisoPack(cta) {
  const box = $("#avisoPack"); if (!box) return;
  const n = cta.pares || 0;
  box.hidden = !PACK || !n;
  if (box.hidden) return;
  const falta = PACK.pares - n;
  box.innerHTML = falta > 0
    ? `${ICONO.regalo} Sumá <b>${falta} par${falta > 1 ? "es" : ""} más</b> y tenés <b>${PACK.porcentaje}% OFF</b> en todos.`
    : cta.porcentajePack ? `${ICONO.regalo} <b>¡Tenés ${PACK.porcentaje}% OFF por llevar ${n} pares!</b>` : `${ICONO.regalo} Ya llevás ${n} pares: tenés el mejor descuento aplicado.`;
}
// Barra de beneficios del carrito: se llena a medida que se suman productos (envío gratis y descuento)
function pintarBarraBeneficios(sub) {
  const metas = [];
  if (ENVIO.gratisDesde > 0) metas.push({ monto: ENVIO.gratisDesde, texto: "envío gratis", logrado: "¡Tenés envío gratis!", ic: ICONO.camion });
  if (REGALO && REGALO.desde > 0) metas.push({ monto: REGALO.desde, texto: "regalo", logrado: `¡Te ganaste ${REGALO.nombre} de regalo!`, ic: ICONO.regalo });
  if (MONTO_VISIBLE) metas.push({ monto: DESCUENTO.desde, texto: `${DESCUENTO.porcentaje}% OFF`, logrado: `¡Tenés ${DESCUENTO.porcentaje}% OFF en tu compra!`, ic: ICONO.etiqueta });
  metas.sort((a, b) => a.monto - b.monto);
  $("#barraGratis").hidden = !metas.length;
  if (!metas.length) return;
  const tope = metas[metas.length - 1].monto;
  const proxima = metas.find(m => sub < m.monto);
  const logradas = metas.filter(m => sub >= m.monto);
  let msj;
  if (!proxima) msj = `<span class="gratis">¡Tenés ${metas.map(m => m.texto).join(" y ")}!</span>`;
  else msj = (logradas.length ? `<span class="gratis">${logradas[logradas.length - 1].logrado}</span> ` : "")
    + `Te faltan <b>${pesos(proxima.monto - sub)}</b> para ${logradas.length ? "sumar " : "tener "}<b>${proxima.texto}</b>`;
  $("#barraGratis").innerHTML = `<div class="barra-msj">${msj}</div>
    <div class="barra"><i style="width:${Math.min(100, sub / tope * 100)}%"></i>
      ${metas.map(m => `<span class="meta${sub >= m.monto ? " ok" : ""}" style="left:${m.monto / tope * 100}%" title="${esc(m.texto)} desde ${pesos(m.monto)}">${m.ic}</span>`).join("")}</div>
    <div class="barra-metas">${metas.map(m => `<span style="left:${m.monto / tope * 100}%">${esc(m.texto)}<br>${pesos(m.monto)}</span>`).join("")}</div>`;
}
function abrirCarrito() { $("#velo").hidden = false; $("#panel").hidden = false; $("#cerrarCarrito").focus(); }
function cerrarCarrito() { $("#velo").hidden = true; $("#panel").hidden = true; }

$("#abrirCarrito").addEventListener("click", abrirCarrito);
$("#cerrarCarrito").addEventListener("click", cerrarCarrito);
$("#velo").addEventListener("click", cerrarCarrito);
$("#items").addEventListener("click", e => {
  const m = e.target.closest("[data-mas]"), n = e.target.closest("[data-menos]");
  if (m) { const i = carrito[+m.dataset.mas]; i.cant = Math.min(maxCant(producto(i.id), i.color, i.talle), i.cant + 1); guardarCarrito(); }
  if (n) { const k = +n.dataset.menos; carrito[k].cant--; if (carrito[k].cant <= 0) carrito.splice(k, 1); guardarCarrito(); }
  const q = e.target.closest("[data-quitar]");
  if (q) { carrito.splice(+q.dataset.quitar, 1); guardarCarrito(); }
  if (e.target.closest("a")) cerrarCarrito();
});
$("#iniciarCompra").addEventListener("click", cerrarCarrito);

// ---------- Inicio y catálogo ----------
let catActual = "todo";
// Favoritos (corazón, idea del reel "15 detalles", 2026-12-20): se guardan en el navegador del cliente
const FAVS = new Set(leer("nacireina-favs", []).filter(id => typeof id === "number"));
const enCatActual = p => catActual === "todo" || (catActual === "favoritos" ? FAVS.has(p.id) : p.cat === catActual);
const botonFav = p => `<button type="button" class="fav" data-fav="${p.id}" aria-pressed="${FAVS.has(p.id)}" aria-label="${FAVS.has(p.id) ? "Sacar de favoritos" : "Guardar en favoritos"}: ${esc(p.nombre)}">${ICONO.corazon}</button>`;

function tarjeta(p) {
  const cols = p.colores || [];
  // Carrusel: si los colores tienen fotos distintas, la tarjeta las va pasando sola (ver "Carrusel de las tarjetas")
  const fotos = [...new Set(cols.map(c => c.foto).filter(Boolean))];
  const carrusel = fotos.length > 1 && !p.agotado;
  const fotoHtml = carrusel
    ? fotos.map((f, i) => `<img src="${esc(f)}" alt="${i ? "" : esc(p.nombre)}" loading="lazy"${i ? "" : ' class="on"'}>`).join("")
    : img(fotoDe(p), p.nombre);
  return `<a class="card${p.agotado ? " agotado" : ""}" href="${linkProd(p)}" data-ruta="p/${p.id}">
    <div class="foto${carrusel ? " carrusel" : ""}">${fotoHtml}${botonFav(p)}${p.agotado ? '<span class="tag">Agotado</span>' : rangoDe(p) ? "" : '<span class="tag">Consultar</span>'}</div>
    <div>
      <h3>${esc(p.nombre)}</h3>
      <div class="meta">${esc(nombreCat(p.cat))}${cols.length > 1 ? ` · ${cols.length} colores` : cols.length ? ` · ${esc(cols[0].nombre)}` : ""}</div>
    </div>
    ${cols.length > 1 ? `<div class="puntos">${cols.map(c => `<i style="--sw:${esc(c.hex)}" title="${esc(c.nombre)}"${carrusel && c.foto ? ` data-foto="${fotos.indexOf(c.foto)}"${c.foto === fotos[0] ? ' class="on"' : ""}` : ""}></i>`).join("")}</div>` : ""}
    <div class="precio">${precioTxt(p)}</div>
  </a>`;
}
// Buscador, filtro por talle y orden por precio (como las tiendas grandes): con alguno activo se muestra una sola grilla
const filtro = { texto: "", talle: 0, orden: "" };
// Cómo busca la gente en Google cada categoría (autocompletar de Google Argentina, 2026-12-13): va en los títulos
const BUSQUEDA_CAT = { botas: "Botas texanas y botas de mujer", borcegos: "Borcegos de mujer", chavitos: "Botinetas chelsea",
  zapatos: "Zapatos", zapatillas: "Zapatillas urbanas", sandalias: "Sandalias de mujer", suecos: "Zuecos de mujer" };
const busquedaCat = id => BUSQUEDA_CAT[id] || nombreCat(id);
const sinAcentos = t => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
function filtrados() {
  const palabras = sinAcentos(filtro.texto).split(/\s+/).filter(Boolean).map(w => w.length > 3 ? w.replace(/(as|os|es|a|o|s)$/, "") : w);
  const orden = p => CATS.findIndex(c => c.id === p.cat);
  const precio = p => (rangoDe(p) || {}).min || Infinity;
  return PRODUCTOS
    .filter(enCatActual)
    .filter(p => !filtro.talle || conTalle(p, filtro.talle))
    .filter(p => { if (!palabras.length) return true;
      const donde = sinAcentos([p.nombre, p.desc, nombreCat(p.cat), busquedaCat(p.cat), ...(p.colores || []).filter(c => !c.agotado).map(c => c.nombre)].join(" "));
      return palabras.every(w => donde.includes(w)); })
    .sort((a, b) => a.agotado - b.agotado || (filtro.orden === "menor" ? precio(a) - precio(b) : filtro.orden === "mayor" ? (precio(b) === Infinity ? -1 : precio(b)) - (precio(a) === Infinity ? -1 : precio(a)) : orden(a) - orden(b)));
}
{
  let espera;
  $("#buscar").addEventListener("input", e => { clearTimeout(espera); espera = setTimeout(() => { filtro.texto = e.target.value.trim(); pintarCatalogo(); }, 180); });
  // "¿Qué talle calzás?": un toque y quedan solo los modelos con stock en ese talle; otro toque lo saca
  $("#talleInicio").addEventListener("click", e => {
    const b = e.target.closest("[data-talle]"); if (!b) return;
    filtro.talle = filtro.talle === +b.dataset.talle ? 0 : +b.dataset.talle;
    pintarCatalogo();
    const nuevo = $(`#talleInicio [data-talle="${b.dataset.talle}"]`); if (nuevo) nuevo.focus({ preventScroll: true });
  });
  $("#fOrden").addEventListener("change", e => { filtro.orden = e.target.value; pintarCatalogo(); });
  $("#buscador").addEventListener("submit", e => { e.preventDefault(); $("#buscar").blur(); if (filtro.texto) medir("Search", { search_string: filtro.texto }); });
  $("#catalogo").addEventListener("click", e => {
    if (!e.target.closest("#limpiarFiltros")) return;
    Object.assign(filtro, { texto: "", talle: 0, orden: "" }); $("#buscador").reset(); catActual = "todo"; pintarCatalogo();
  });
  // La lupa de arriba lleva al buscador
  $("#irABuscar").addEventListener("click", e => {
    e.preventDefault();
    if (location.hash && !location.hash.startsWith("#cat")) location.hash = "";
    setTimeout(() => { $("#catalogo").scrollIntoView(); $("#buscar").focus(); }, 60);
  });
}

const conTalle = (p, t) => !p.agotado && (!t || (p.talles.includes(t) && talleDisponible(p, null, t)));
function pintarTalles() {
  const caja = $("#talleInicio"), corrido = caja.scrollLeft;
  const talles = [...new Set(PRODUCTOS.flatMap(p => p.talles))].sort((a, b) => a - b).filter(t => t === filtro.talle || PRODUCTOS.some(p => conTalle(p, t)));
  caja.innerHTML = talles.map(t => `<button type="button" class="talle" data-talle="${t}" aria-pressed="${filtro.talle === t}" aria-label="Talle ${t}">${t}</button>`).join("");
  caja.scrollLeft = corrido;
}
function pintarCats() {
  // "Favoritos" va al lado de "Todo" (en el celu la fila se desliza y al final no se vería)
  const fav = FAVS.size ? `<button class="cat cat-fav" data-cat="favoritos" aria-pressed="${catActual === "favoritos"}">${ICONO.corazon} Favoritos (${FAVS.size})</button>` : "";
  $("#cats").innerHTML = CATS.map(c => `<button class="cat" data-cat="${c.id}" aria-pressed="${c.id === catActual}">${c.nombre} <small>${PRODUCTOS.filter(p => (c.id === "todo" || p.cat === c.id) && conTalle(p, filtro.talle)).length}</small></button>${c.id === "todo" ? fav : ""}`).join("");
}
function pintarCatalogo() {
  if (catActual === "favoritos" && !FAVS.size) catActual = "todo";
  pintarTalles();
  pintarCats();
  // Agrupados por categoría; los agotados van al final
  const orden = p => CATS.findIndex(c => c.id === p.cat);
  const grilla = $("#grilla");
  // En el celular, "Todo" se muestra en filas por categoría que se deslizan de costado (menos scroll hacia abajo)
  const filtrando = Boolean(filtro.texto || filtro.talle || filtro.orden);
  const enFilas = catActual === "todo" && CELU.matches && !filtrando;
  grilla.classList.toggle("filas", enFilas);
  const lista = filtrando ? filtrados() : null;
  $("#filtroInfo").hidden = !filtrando;
  if (filtrando) $("#filtroInfo").innerHTML = lista.length
    ? `${lista.length} ${lista.length === 1 ? "producto" : "productos"}${filtro.talle ? ` con stock en talle ${filtro.talle}` : ""} · <button type="button" class="link" id="limpiarFiltros">Borrar filtros</button>`
    : `No encontramos nada con esa búsqueda. <button type="button" class="link" id="limpiarFiltros">Ver todo</button>${WHATSAPP ? ` o <a class="link" href="${wa("¡Hola " + MARCA.nombre + "! Estoy buscando " + (filtro.texto || "un calzado") + (filtro.talle ? " en talle " + filtro.talle : "") + ".")}" target="_blank" rel="noopener">consultanos por WhatsApp</a>` : ""}.`;
  grilla.innerHTML = filtrando ? lista.map(tarjeta).join("") : enFilas
    ? CATS.filter(c => c.id !== "todo").map(c => {
        const ps = PRODUCTOS.filter(p => p.cat === c.id).sort((a, b) => a.agotado - b.agotado);
        return ps.length ? `<div class="fila-cat">
          <div class="fila-tit"><h3>${esc(c.nombre)}</h3><button type="button" class="ver-todos" data-cat="${c.id}">Ver ${ps.length} →</button></div>
          <div class="fila-scroll">${ps.map(tarjeta).join("")}</div>
        </div>` : "";
      }).join("")
    : PRODUCTOS.filter(enCatActual)
        .sort((a, b) => a.agotado - b.agotado || orden(a) - orden(b)).map(tarjeta).join("");
  document.querySelectorAll("#nav a").forEach(a => a.setAttribute("aria-current", a.dataset.cat === catActual));
  const activa = $("#cats .cat[aria-pressed=true]");
  if (activa) activa.scrollIntoView({ block: "nearest", inline: "center" });
  if (typeof animarEntrada === "function") animarEntrada(grilla);
}
CELU.addEventListener("change", () => pintarCatalogo());
$("#grilla").addEventListener("click", e => {
  const b = e.target.closest(".ver-todos"); if (!b) return;
  catActual = b.dataset.cat; pintarCatalogo(); $("#catalogo").scrollIntoView({ behavior: "smooth" });
});
$("#nav").innerHTML = CATS.filter(c => c.id !== "todo").map(c => `<a href="${linkCat(c.id)}" data-ruta="cat/${c.id}" data-cat="${c.id}">${c.nombre}</a>`).join("");
$("#cats").addEventListener("click", e => {
  const b = e.target.closest(".cat"); if (!b) return;
  catActual = b.dataset.cat; pintarCatalogo();
});

// ---------- Página de producto ----------
const sel = { id: null, color: null, talle: null, foto: null };

// Cartel cuando tocan un talle sin stock: dice qué pasa, ofrece el mismo talle en otro color y "avisame por WhatsApp"
function pintarSinStock(p, cols, colSel) {
  const box = $("#pSinStock"); if (!box) return;
  const st = sel.sinStock && sel.sinStock.id === p.id ? sel.sinStock.t : null;
  if (!st || talleDisponible(p, sel.color, st)) { box.innerHTML = ""; return; }
  const otros = cols.filter(c => c.id !== sel.color && talleDisponible(p, c.id, st));
  const aviso = `¡Hola ${MARCA.nombre}! Avisame cuando vuelva ${p.nombre}${colSel ? " color " + colSel.nombre : ""} en talle ${st}.`;
  box.innerHTML = `<b>Sin stock en ${st}${colSel ? " en " + esc(colSel.nombre) : ""}.</b>`
    + (otros.length ? `<span>En ${st} tenemos: ${otros.map(c => `<button type="button" class="otro-color" data-otro-color="${esc(c.id)}" data-t="${st}"><i style="--sw:${esc(c.hex)}"></i>${esc(c.nombre)}</button>`).join(" ")}</span>` : "")
    + (WHATSAPP ? `<a class="avisame" href="${wa(aviso)}" target="_blank" rel="noopener">🔔 Avisame por WhatsApp cuando vuelva</a>` : "");
}

// "Si comprás hoy, te llega entre el … y el …" (días hábiles estimados de productos.js → envio.diasEstimados)
function fechaLlegada() {
  const d = (CATALOGO.envio || {}).diasEstimados; if (!d || !d.min) return "";
  // Feriados fijos (día/mes) que el correo no trabaja: no cuentan como hábiles
  const FERIADOS = ["1/1", "24/3", "2/4", "1/5", "25/5", "20/6", "9/7", "8/12", "25/12"];
  const habiles = n => { const f = new Date(); let k = 0; while (k < n) { f.setDate(f.getDate() + 1); const w = f.getDay(); if (w && w < 6 && !FERIADOS.includes(`${f.getDate()}/${f.getMonth() + 1}`)) k++; } return f; };
  const txt = f => `${f.toLocaleDateString("es-AR", { weekday: "long" })} ${f.getDate()}/${f.getMonth() + 1}`;
  return d.max && d.max !== d.min ? `Si comprás hoy, te llega entre el <b>${txt(habiles(d.min))}</b> y el <b>${txt(habiles(d.max))}</b>` : `Si comprás hoy, te llega el <b>${txt(habiles(d.min))}</b>`;
}

// Color elegido de entrada: el primero con stock (es el de la foto grande), así el cliente no tiene que tocarlo si le gusta ese
function colorInicial(p) {
  const cols = p.colores || [];
  const c = cols.find(c => !(c.agotado || (p.talles || []).every(t => (c.sinTalle || []).includes(t)))) || (cols.length === 1 ? cols[0] : null);
  return c ? c.id : null;
}
function mostrarProducto(id, colorPedido) {
  const p = producto(id);
  // Un producto cargado desde el editor puede no estar todavía: se espera al stock actualizado antes de volver al inicio
  if (!p) { if (!stockListo) { productoPendiente = true; return; } location.hash = ""; return; }
  if (sel.id !== id) medir("ViewContent", { content_ids: [String(id)], content_name: p.nombre, content_type: "product", value: (rangoDe(p) || {}).min || 0 });
  const pedido = (p.colores || []).some(c => c.id === colorPedido) ? colorPedido : null;
  // Si ya eligió su talle en el inicio, el producto abre con ese talle marcado (y en un color que lo tenga)
  if (sel.id !== id) {
    const t = conTalle(p, filtro.talle) ? filtro.talle : 0;
    const conEse = t && !pedido ? (p.colores || []).find(c => talleDisponible(p, c.id, t)) : null;
    const color = pedido || (conEse ? conEse.id : colorInicial(p));
    Object.assign(sel, { id, color, talle: t && talleDisponible(p, color, t) ? t : null, foto: null });
  }
  document.title = `${p.nombre} | ${busquedaCat(p.cat)} en Ramos Mejía | ${MARCA.nombreLargo}`;
  seoPagina(p);
  $("#migas").innerHTML = `<a href="#">Inicio</a> / <a href="${linkCat(p.cat)}" data-ruta="cat/${p.cat}">${esc(nombreCat(p.cat))}</a> / ${esc(p.nombre)}`;
  $("#pCat").textContent = nombreCat(p.cat);
  $("#pNombre").textContent = p.nombre;
  $("#pDesc").textContent = p.desc || "";
  $("#pDesc").hidden = !p.desc;
  $("#pFalta").textContent = "";
  $("#calcRes").innerHTML = "";
  pintarProducto();

  const combo = pintarCombo(p);
  const rel = PRODUCTOS.filter(x => x.id !== p.id && x.cat === p.cat);
  const otros = PRODUCTOS.filter(x => x.id !== p.id && x.cat !== p.cat);
  const sugeridos = [...rel, ...otros].filter(x => !x.agotado && !combo.includes(x.id)).slice(0, 4);
  $("#grillaRel").innerHTML = sugeridos.map(tarjeta).join("");
  $("#relacionados").hidden = !sugeridos.length;
}
function pintarProducto() {
  const p = producto(sel.id);
  if (sel.talle && !talleDisponible(p, sel.color, sel.talle)) sel.talle = null;   // se vendió mientras miraba
  const cols = p.colores || [];
  // Galería: una foto por color (y la foto general si la hay)
  const fotos = [];
  const colElegido = colorDe(p, sel.color) || cols.find(c => c.foto);
  cols.forEach(c => {
    if (c.foto) fotos.push({ src: c.foto, color: c.id });
    // Foto con modelo (IA, 2026-11): solo se ve con su color elegido, al lado de la foto de ese color
    if (c.puesta && c === colElegido) fotos.push({ src: c.puesta, color: c.id, puesta: true });
  });
  if (p.foto && !fotos.some(f => f.src === p.foto)) fotos.unshift({ src: p.foto, color: null });
  const actual = sel.foto || fotoDe(p, sel.color);
  const colFoto = colorDe(p, sel.color);
  // Si el color elegido todavía no tiene foto propia, se aclara que la foto es de otro color
  const nota = colFoto && !colFoto.foto && !sel.foto ? `<span class="foto-nota">Foto de referencia en otro color · este modelo también viene en ${esc(colFoto.nombre)}</span>` : "";
  $("#fotoGrande").innerHTML = img(actual, p.nombre).replace(' loading="lazy"', "") + nota + (actual ? `<span class="lupa-ic" aria-hidden="true">${ICONO.lupa}</span>` : "");
  $("#miniaturas").innerHTML = fotos.length > 1 ? fotos.map(f => `<button data-foto="${esc(f.src)}" data-color="${f.color || ""}" aria-pressed="${f.src === actual}" aria-label="${f.puesta ? "Ver puesto" : "Ver foto"}"${f.puesta ? ' class="puesta"' : ""}>${img(f.src)}${f.puesta ? '<span class="et-puesta">Puesto</span>' : ""}</button>`).join("") : "";

  const colSel = colorDe(p, sel.color);
  const colAgotado = c => c.agotado || p.talles.every(t => c.sinTalle.includes(t));
  $("#pColoresBox").hidden = !cols.length;
  $("#pColorNombre").textContent = colSel ? colSel.nombre + (colAgotado(colSel) ? " · agotado" : "") : "Elegí uno";
  $("#pColores").innerHTML = cols.map(c => `<button class="swatch${colAgotado(c) ? " sin-stock" : ""}" data-c="${c.id}" aria-pressed="${sel.color === c.id}" aria-label="${esc(c.nombre)}${colAgotado(c) ? " (agotado)" : ""}" title="${esc(c.nombre)}${colAgotado(c) ? " · agotado" : ""}" style="--sw:${esc(c.hex)}"></button>`).join("");
  // Talle sin stock: se puede tocar y dice qué pasa (antes quedaba gris y el cliente pensaba que la página se colgó).
  // Idea de un reel guardado por el dueño (2026-12-09): "Sin stock en 42" + otra opción + "avisame cuando vuelva" por WhatsApp.
  $("#pTalles").innerHTML = p.talles.map(t => { const hay = talleDisponible(p, sel.color, t);
    return `<button class="talle${hay ? "" : " sin"}" data-t="${t}" aria-pressed="${sel.talle === t}"${hay ? "" : ` aria-disabled="true" aria-label="Talle ${t}, sin stock"`}>${t}</button>`; }).join("");
  pintarSinStock(p, cols, colSel);
  // Pocos pares del talle elegido: se avisa (empuja a comprar y evita sorpresas)
  const quedan = sel.color && sel.talle ? paresDe(p, sel.color, sel.talle) : null;
  $("#pQuedan").textContent = quedan > 0 && quedan <= 3 ? (quedan === 1 ? "¡Queda el último par de este talle!" : `¡Quedan solo ${quedan} pares de este talle!`) : "";

  // Precio: el del color elegido; si todavía no eligió color, "Desde $X" cuando los colores cuestan distinto
  const precioSel = colSel ? precioDe(p, colSel.id) : 0;
  $("#pPrecio").textContent = colSel ? (precioSel > 0 ? pesos(precioSel) : "Consultar precio") : precioTxt(p);
  const tienePrecio = colSel ? precioSel > 0 : Boolean(rangoDe(p));
  // "o $X con transferencia"
  const base = colSel ? precioSel : (rangoDe(p) || {}).min;
  $("#pTransf").hidden = !(transf && transf.porcentaje && base > 0);
  if (!$("#pTransf").hidden) $("#pTransf").innerHTML = `${colSel || !rangoDe(p) || rangoDe(p).min === rangoDe(p).max ? "" : "Desde "}<b>${pesos(Math.round(base * (100 - transf.porcentaje) / 100))}</b> con transferencia (${transf.porcentaje}% OFF)`;

  const llega = !p.agotado && tienePrecio ? fechaLlegada() : "";
  $("#pLlega").hidden = !llega; $("#pLlega").innerHTML = llega ? `${ICONO.camion} ${llega} <span>(estimado, por correo)</span>` : "";
  // ¿Llega para las fiestas? (productos.js → fiestas) y promo por pares
  const fi = !p.agotado && tienePrecio ? textoFiestasProducto() : "";
  $("#pFiestas").hidden = !fi; $("#pFiestas").innerHTML = fi;
  $("#pPack").hidden = !(PACK && tienePrecio && !p.agotado);
  if (PACK) $("#pPack").innerHTML = `${ICONO.regalo} <b>Llevá ${PACK.pares} pares y ahorrá ${PACK.porcentaje}%</b> en los dos. Combinalos como quieras.`;
  $("#pRegalo").hidden = !(REGALO && tienePrecio && !p.agotado);
  if (REGALO) $("#pRegalo").innerHTML = `${ICONO.regalo} <b>De regalo: ${esc(REGALO.nombre)}</b> ${REGALO.desde > 0 ? `con tu compra desde ${pesos(REGALO.desde)}` : "con tu compra"}.`;
  $("#pFav").outerHTML = botonFav(p).replace('class="fav"', 'class="fav fav-prod" id="pFav"');

  const consulta = `¡Hola ${MARCA.nombre}! Quiero consultar por ${p.nombre}${colSel ? " color " + colSel.nombre : ""}${sel.talle ? " talle " + sel.talle : ""}.`;
  const botonWa = texto => `<a class="btn btn-wa${tienePrecio ? "" : " lleno"}" href="${wa(consulta)}" target="_blank" rel="noopener">${texto}</a>`;
  if (p.agotado) $("#pAcciones").innerHTML = `<button class="btn btn-negro" disabled>Agotado</button>` + botonWa("Consultar si vuelve a entrar");
  else if (colSel && colAgotado(colSel)) $("#pAcciones").innerHTML = `<button class="btn btn-negro" disabled>Agotado en ${esc(colSel.nombre)}</button>` + (WHATSAPP ? botonWa("Consultar por WhatsApp") : "");
  else if (tienePrecio) $("#pAcciones").innerHTML = `<button class="btn btn-negro" id="agregarBtn">Agregar al carrito</button>` + (WHATSAPP ? botonWa("Consultar por WhatsApp") : "");
  else $("#pAcciones").innerHTML = botonWa("Consultar precio por WhatsApp");
  pintarDudas(p, colSel, base);
}

// ---------- "Resolvé tus dudas acá" en la página de producto (2026-12-30, pedido del dueño: "que la página venda sola") ----------
// Las respuestas salen de los datos reales (stock, precios, envío y promos de productos.js y del editor): nada inventado.
// Cada una: t = pregunta, r = respuesta (HTML), k = palabras con las que la gente la busca en el casillero.
function dudasDe(p, colSel, base) {
  const cols = p.colores || [], dias = ENVIO.diasEstimados, gratis = ENVIO.gratisDesde, pct = transf && transf.porcentaje;
  const enColor = colSel ? " en " + esc(colSel.nombre) : "";
  const hay = c => p.agotado ? [] : p.talles.filter(t => talleDisponible(p, c, t));
  const libres = hay(colSel ? colSel.id : null);
  const otros = cols.filter(c => (!colSel || c.id !== colSel.id) && hay(c.id).length);
  const local = CATALOGO.local.direccion;
  return [
    { id: "stock", t: "¿Hay stock de mi talle?", k: "stock talle talles numero quedan stock disponible color colores 35 36 37 38 39 40 41 42 43 44 45",
      r: (libres.length ? `Sí${enColor} tenemos ${libres.length === 1 ? "el talle" : "los talles"} <b>${libres.join(", ")}</b>.` : `Ahora no quedan pares${enColor}.`)
        + (otros.length ? ` También viene en ${otros.map(c => `${esc(c.nombre)} (${hay(c.id).join(", ")})`).join("; ")}.` : "")
        + " Lo que ves en la página es lo que hay: si te deja agregarlo al carrito, está disponible." },
    { id: "talle", t: "¿Y si no me queda bien?", k: "cambio cambiar cambios devolver devolucion queda quedan chico grande calce calza horma talle fallado garantia equivoco",
      r: `Lo cambiás. Tenés <b>30 días</b> desde que lo recibís, sin uso y en su caja original. Si es por talle, el envío de vuelta corre por tu cuenta; si llegó fallado, no pagás nada. Si estás cerca, también podés venir a probártelo al local.` },
    { id: "envio", t: "¿Cuánto sale el envío?", k: "envio envios cuesta sale costo mandan enviar interior provincia correo gratis domicilio sucursal",
      r: `${gratis > 0 ? (base >= gratis ? "<b>Este modelo ya tiene envío gratis.</b> " : `<b>Gratis en compras desde ${pesos(gratis)}.</b> Si comprás menos, depende`) : "Depende"}${gratis > 0 && base >= gratis ? "" : ` de tu localidad: <button type="button" class="link" data-ir-envio>calculalo acá</button> y ves el precio antes de comprar.`} Enviamos a todo el país por correo, a tu casa o a una sucursal.` },
    { id: "llega", t: "¿Cuándo me llega?", k: "llega llegar cuando tarda demora dias tiempo fecha entrega seguimiento seguir despachan",
      r: `${p.agotado ? "" : fechaLlegada() + " (estimado, por correo). "}Despachamos dentro de las 48 horas hábiles de acreditado el pago${dias && dias.max ? ` y en total suele tardar entre ${dias.min} y ${dias.max} días hábiles según la zona` : ""}. Te llega el número de seguimiento por email.` },
    { id: "pago", t: "¿Cómo puedo pagar?", k: "pago pagar cuotas tarjeta credito debito transferencia mercado efectivo descuento promo promocion precio cuanto",
      r: `Con tarjeta de crédito, débito o dinero en cuenta de Mercado Pago (las cuotas disponibles aparecen al pagar).${pct ? ` O por transferencia con <b>${pct}% OFF</b>${base > 0 ? `: te queda en <b>${pesos(Math.round(base * (100 - pct) / 100))}</b>` : ""}.` : ""}${PACK ? ` Y llevando ${PACK.pares} pares tenés ${PACK.porcentaje}% OFF en los dos.` : ""}` },
    { id: "retiro", t: "¿Puedo verlo o retirarlo en el local?", k: "local retiro retirar buscar probar probarme probarmelo ver direccion donde estan ubicacion ramos mejia",
      r: `Sí. Estamos en <b>${esc(local)}</b>. Podés comprar online y retirarlo <b>gratis</b>: te avisamos cuando está listo. <a class="link" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(local + ", Buenos Aires")}" target="_blank" rel="noopener">Ver en el mapa</a>` },
    { id: "seguro", t: "¿Es seguro comprar acá?", k: "seguro segura confianza confiable estafa real verdad datos existe",
      r: `Sí. Somos una zapatería con local a la calle en ${esc(local)}. El pago con tarjeta lo procesa Mercado Pago: los datos de tu tarjeta nunca nos llegan. Al comprar te queda tu número de pedido.` },
    p.desc && { id: "como", t: "¿Cómo es este modelo?", k: "material cuero gamuza ecocuero taco plataforma suela base alto comodo comoda describir plantilla", r: esc(p.desc)
      + (/cuero|gamu|goma|jean|raffia|charol/i.test(p.desc) || !WHATSAPP ? "" : ` ¿Querés confirmar el material? <a class="link" href="${wa(`¡Hola ${MARCA.nombre}! ¿De qué material es ${p.nombre}?`)}" target="_blank" rel="noopener">Preguntanos</a>`) }
  ].filter(Boolean);
}
function pintarDudas(p, colSel, base) {
  const caja = $("#pDudasLista"); if (!caja) return;
  const otro = caja.dataset.id !== String(p.id);
  const abiertas = otro ? [] : [...caja.querySelectorAll("details[open]")].map(d => d.dataset.duda);
  if (otro) { $("#pDudaIn").value = ""; $("#pDudaRes").innerHTML = ""; }
  caja.dataset.id = p.id;
  caja.innerHTML = dudasDe(p, colSel, base).map(d => `<details data-duda="${d.id}"${abiertas.includes(d.id) ? " open" : ""}><summary>${d.t}</summary><p>${d.r}</p></details>`).join("");
}
// Casillero "Escribí tu duda": abre la respuesta que más coincide; si no hay ninguna, ofrece WhatsApp con la pregunta ya escrita
function buscarDuda(texto, dudas) {
  const pal = sinAcentos(texto).split(/[^a-z0-9]+/).filter(w => w.length > 1);
  let mejor = null, puntos = 0;
  dudas.forEach(d => { const claves = d.k.split(" "); const n = pal.filter(w => claves.includes(w)).length; if (n > puntos) { puntos = n; mejor = d; } });
  return mejor;
}
$("#pDudaForm").addEventListener("submit", e => {
  e.preventDefault();
  const p = producto(sel.id), texto = $("#pDudaIn").value.trim(); if (!p || !texto) return;
  const colSel = colorDe(p, sel.color);
  const d = buscarDuda(texto, dudasDe(p, colSel, colSel ? precioDe(p, colSel.id) : (rangoDe(p) || {}).min));
  $("#pDudaRes").innerHTML = d ? `<b>${d.t}</b><p>${d.r}</p>`
    : `<p>Esa no la tenemos respondida acá.${WHATSAPP ? ` <a class="link" href="${wa(`¡Hola ${MARCA.nombre}! Tengo una duda sobre ${p.nombre}: ${texto}`)}" target="_blank" rel="noopener">Preguntanos por WhatsApp</a>` : ""}</p>`;
});
$("#pDudas").addEventListener("click", e => {
  if (!e.target.closest("[data-ir-envio]")) return;
  $("#calcForm").scrollIntoView({ block: "center", behavior: SIN_MOVIMIENTO ? "auto" : "smooth" });
  $("#calcCP").focus({ preventScroll: true });
});
$("#irADudas").addEventListener("click", () => $("#pDudas").scrollIntoView({ block: "start", behavior: SIN_MOVIMIENTO ? "auto" : "smooth" }));
$("#vista-producto").addEventListener("click", e => {
  const p = producto(sel.id); if (!p) return;
  const f = e.target.closest("[data-foto]");
  if (f) { sel.foto = f.dataset.foto; if (f.dataset.color) sel.color = f.dataset.color; pintarProducto(); return; }
  const s = e.target.closest(".swatch");
  if (s) {
    sel.color = s.dataset.c; sel.foto = null; $("#pFalta").textContent = "";
    if (sel.talle && !talleDisponible(p, sel.color, sel.talle)) sel.talle = null; // ese talle no hay en este color
    pintarProducto(); return;
  }
  const otro = e.target.closest("[data-otro-color]");
  if (otro) { sel.color = otro.dataset.otroColor; sel.talle = +otro.dataset.t; sel.foto = null; sel.sinStock = null; $("#pFalta").textContent = ""; pintarProducto(); return; }
  const t = e.target.closest(".talle");
  if (t && t.classList.contains("sin")) { sel.sinStock = { id: p.id, t: +t.dataset.t }; sel.talle = null; pintarProducto(); return; }
  if (t) { sel.talle = +t.dataset.t; sel.sinStock = null; $("#pFalta").textContent = ""; pintarProducto(); return; }
  if (e.target.closest("#agregarBtn")) {
    const faltaColor = (p.colores || []).length && !sel.color;
    if (faltaColor || !sel.talle) { $("#pFalta").textContent = faltaColor && !sel.talle ? "Elegí el color y tu talle." : faltaColor ? "Elegí un color." : "Elegí tu talle."; return; }
    agregar(p.id, sel.color, sel.talle);
    // El botón confirma que se agregó (idea tomada de 21st.dev) y después se abre el carrito
    const btn = $("#agregarBtn");
    if (btn) { btn.classList.add("agregado"); btn.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>¡Agregado al carrito!`; }
    volarAlCarrito($("#fotoGrande img"), btn);
    festejar(btn);
    setTimeout(abrirCarrito, SIN_MOVIMIENTO ? 0 : 700);
  }
});

// Celular: barra fija abajo con el precio y "Agregar al carrito" cuando el botón de la página queda fuera de pantalla
{
  let fuera = false;
  const barra = $("#barraCompra");
  const pintarBarra = () => {
    const p = producto(sel.id), btn = $("#agregarBtn");
    const ver = Boolean(fuera && p && btn && CELU.matches && !$("#vista-producto").hidden);
    barra.hidden = !ver;
    document.body.classList.toggle("con-barra", ver);
    if (!ver) return;
    $("#bcNombre").textContent = p.nombre;
    $("#bcPrecio").textContent = $("#pPrecio").textContent + (sel.talle ? ` · talle ${sel.talle}` : "");
  };
  const medirBarra = () => {
    const r = $("#pAcciones").getBoundingClientRect();
    const ahora = r.height > 0 && (r.bottom < 70 || r.top > innerHeight);
    if (ahora !== fuera || !barra.hidden) { fuera = ahora; pintarBarra(); }
  };
  window.addEventListener("scroll", medirBarra, { passive: true });
  window.addEventListener("resize", medirBarra);
  window.addEventListener("hashchange", () => setTimeout(medirBarra, 0));
  new MutationObserver(medirBarra).observe($("#pAcciones"), { childList: true });
  $("#bcBtn").addEventListener("click", () => {
    const p = producto(sel.id); if (!p) return;
    // Si falta color o talle, se lo lleva a elegirlos
    if (((p.colores || []).length && !sel.color) || !sel.talle) $("#pTalles").scrollIntoView({ block: "center", behavior: SIN_MOVIMIENTO ? "auto" : "smooth" });
    $("#agregarBtn").click();
  });
}

// Calculadora de envío en la página de producto
const opcionesProv = `<option value="">Provincia</option>` + PROVINCIAS.map(p => `<option>${p}</option>`).join("");
$("#calcProv").innerHTML = opcionesProv;
$("#ckProv").innerHTML = opcionesProv;
const zonaGuardada = leer("nacireina-cp", {});
$("#calcCP").value = zonaGuardada.cp || ""; $("#calcProv").value = zonaGuardada.provincia || ""; $("#calcLoc").value = zonaGuardada.localidad || "";
const diasTxt = d => d && d.min ? (d.max && d.max !== d.min ? `Llega entre ${d.min} y ${d.max} días hábiles` : `Llega en ${d.min} días hábiles`) : "";

$("#calcForm").addEventListener("submit", async e => {
  e.preventDefault();
  // El correo cotiza por localidad: sin ella no hay precio real
  const cp = $("#calcCP").value.trim(), provincia = $("#calcProv").value, localidad = $("#calcLoc").value.trim();
  if (!/\d{4}/.test(cp) || !provincia || !localidad) { $("#calcRes").innerHTML = `<p class="aviso-error">Ingresá tu código postal, provincia y localidad.</p>`; return; }
  escribir("nacireina-cp", { cp, provincia, localidad });
  $("#calcRes").innerHTML = `<p class="cargando">Calculando…</p>`;
  try {
    const r = await api("/api/cotizar-envio", { cp, provincia, localidad, items: [{ id: sel.id, color: sel.color, cant: 1 }] });
    $("#calcRes").innerHTML = `<ul class="opciones-envio">${r.opciones.map(o => `<li><span>${esc(o.nombre)}<small>${esc(o.tipo === "local" ? o.detalle : diasTxt(o.dias))}</small></span><b class="${o.precio ? "" : "gratis"}">${o.precio ? pesos(o.precio) : "Gratis"}</b></li>`).join("")}</ul>`;
  } catch (err) {
    $("#calcRes").innerHTML = `<p class="aviso-error">${esc(err.message)}</p>`;
  }
});

// ---------- Checkout por pasos ----------
const ck = { paso: 1, cot: null, opcion: null, sucursal: null };
const datos = leer("nacireina-datos", {});
[["ckEmail", "email"], ["ckNombre", "nombre"], ["ckTel", "telefono"], ["ckDni", "dni"], ["ckCalle", "calle"], ["ckNum", "numero"], ["ckPiso", "piso"], ["ckLoc", "localidad"]]
  .forEach(([id, k]) => { if (datos[k]) document.getElementById(id).value = datos[k]; });
$("#ckCP").value = zonaGuardada.cp || ""; $("#ckProv").value = zonaGuardada.provincia || "";
const val = id => document.getElementById(id).value.trim();

function mostrarCheckout() {
  if (!carrito.length || hayConsultar()) { location.hash = ""; abrirCarrito(); return; }
  document.title = "Finalizar compra | " + MARCA.nombreLargo + " · Envíos a todo el país y retiro en Ramos Mejía";
  medir("InitiateCheckout", { value: cuenta().total, num_items: carrito.reduce((a, i) => a + i.cant, 0), content_ids: carrito.map(i => String(i.id)), content_type: "product" });
  // Si ya calculó el envío en la página del producto, se completa solo
  const z = leer("nacireina-cp", {});
  if (!val("ckCP") && z.cp) { $("#ckCP").value = z.cp; $("#ckProv").value = z.provincia || ""; }
  if (!val("ckLoc") && z.localidad) $("#ckLoc").value = z.localidad;
  pintarCheckout();
}
function pintarCheckout() {
  // Resumen
  $("#resLineas").innerHTML = carrito.map(i => { const p = producto(i.id); return `
    <div class="linea"><div class="mini">${img(fotoDe(p, i.color), p.nombre)}<span class="q">${i.cant}</span></div>
      <div><b>${esc(p.nombre)}</b><span>${esc(detalleItem(i))}</span></div><div class="m">${pesos(precioDe(p, i.color) * i.cant)}</div></div>`; }).join("");
  const envio = ck.opcion ? ck.opcion.precio : null;
  const cta = cuenta();
  $("#resCuentas").innerHTML = `<div><span>Subtotal</span><span>${pesos(cta.subtotal)}</span></div>
    ${cta.porcentaje ? `<div class="gratis"><span>Descuento ${esc(cta.etiqueta)}</span><span>−${pesos(cta.descuento)}</span></div>` : ""}
    ${cta.porcentajeCupon ? `<div class="gratis"><span>Código ${esc(cupon.codigo)} (${cta.porcentajeCupon}% OFF)</span><span>−${pesos(cta.descuentoCupon)}</span></div>` : ""}
    <div><span>Envío</span><span>${envio == null ? '<span style="color:var(--tinta-2)">Se calcula en el paso 2</span>' : envio ? pesos(envio) : '<span class="gratis">Gratis</span>'}</span></div>
    <div class="tot"><span>Total</span><span>${pesos(cta.total + (envio || 0))}</span></div>`;
  $("#pagarTxt").textContent = `Pagar ${pesos(cta.total + (envio || 0))} con Mercado Pago`;
  pintarAvisoTransf();
  // Transferencia: mismo pedido con el descuento extra (sobre los productos, no sobre el envío)
  $("#conTransf").hidden = !(transf && transf.porcentaje);
  if (transf && transf.porcentaje) {
    const ct = cuenta(transf.porcentaje);
    $("#pctTransf").textContent = transf.porcentaje;
    $("#totalTransf").textContent = pesos(ct.total + (envio || 0));
    $("#ahorroTransf").textContent = ` (ahorrás ${pesos(ct.descuentoTransferencia)})`;
  }

  // Pasos
  for (let n = 1; n <= 3; n++) {
    const el = $("#paso" + n);
    el.classList.toggle("cerrado", n !== ck.paso);
    el.classList.toggle("bloqueado", n > ck.paso);
    const li = document.querySelector(`#pasosCk li[data-p="${n}"]`);
    li.classList.toggle("hecho", n < ck.paso);
    if (n === ck.paso) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    const ed = el.querySelector("[data-editar]"); if (ed) ed.hidden = !(n < ck.paso);
    const res = $("#res" + n); if (res) res.hidden = !(n < ck.paso);
  }
  $("#res1").textContent = [val("ckNombre"), val("ckTel"), val("ckEmail")].filter(Boolean).join(" · ");
  if (ck.opcion) {
    const o = ck.opcion;
    $("#res2").textContent = o.tipo === "local" ? `Retiro en el local · ${CATALOGO.local.direccion}`
      : o.tipo === "sucursal" ? `${o.nombre} · ${ck.sucursal ? ck.sucursal.nombre : ""}`
      : `${o.nombre} · ${val("ckCalle")} ${val("ckNum")}${val("ckPiso") ? " " + val("ckPiso") : ""}, ${val("ckLoc")}`;
  }
  pintarOpciones();
  pintarTarjeta();
}
function irPaso(n) { ck.paso = n; pintarCheckout(); $("#paso" + n).scrollIntoView({ behavior: "smooth", block: "start" }); }

$("#vista-checkout").addEventListener("click", e => {
  const ed = e.target.closest("[data-editar]");
  if (ed) irPaso(+ed.dataset.editar);
});

// Paso 1: datos
$("#form1").addEventListener("submit", e => {
  e.preventDefault();
  document.querySelectorAll("#form1 .in").forEach(i => i.classList.remove("mal"));
  const faltan = [];
  const marcar = (id, txt) => { document.getElementById(id).classList.add("mal"); faltan.push(txt); };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val("ckEmail"))) marcar("ckEmail", "tu email");
  if (val("ckNombre").split(/\s+/).length < 2) marcar("ckNombre", "tu nombre y apellido");
  if (val("ckTel").replace(/\D/g, "").length < 8) marcar("ckTel", "tu teléfono con código de área");
  if (!/^\d{7,8}$/.test(val("ckDni").replace(/\D/g, ""))) marcar("ckDni", "tu DNI (7 u 8 números)");
  if (faltan.length) { $("#falta1").textContent = "Completá " + juntar(faltan) + "."; document.querySelector("#form1 .mal").focus(); return; }
  $("#falta1").textContent = "";
  guardarDatos();
  // Si no termina la compra, a las 2 horas le llega un recordatorio por email (api/carrito.js). Si falla, no pasa nada.
  api("/api/carrito", { email: val("ckEmail"), nombre: val("ckNombre"), items: carrito.map(i => ({ id: i.id, color: i.color, talle: i.talle, cant: i.cant })) }).catch(() => {});
  irPaso(2);
  if (!ck.cot && val("ckCP") && $("#ckProv").value && val("ckLoc")) cotizarCheckout();
});
const juntar = l => l.length > 1 ? l.slice(0, -1).join(", ") + " y " + l[l.length - 1] : l[0];
function guardarDatos() {
  escribir("nacireina-datos", { email: val("ckEmail"), nombre: val("ckNombre"), telefono: val("ckTel"), dni: val("ckDni"),
    calle: val("ckCalle"), numero: val("ckNum"), piso: val("ckPiso"), localidad: val("ckLoc") });
}

// Paso 2: entrega
$("#formCP").addEventListener("submit", e => { e.preventDefault(); cotizarCheckout(); });
["ckCP", "ckProv", "ckLoc"].forEach(id => document.getElementById(id).addEventListener("change", () => { ck.cot = null; ck.opcion = null; ck.sucursal = null; pintarCheckout(); }));

async function cotizarCheckout() {
  const cp = val("ckCP"), provincia = $("#ckProv").value, localidad = val("ckLoc");
  if (!/\d{4}/.test(cp) || !provincia || !localidad) { $("#falta2").textContent = "Ingresá tu código postal, provincia y localidad."; return; }
  escribir("nacireina-cp", { cp, provincia, localidad });
  $("#falta2").textContent = "";
  ck.cot = null; ck.opcion = null; ck.sucursal = null;
  $("#opcionesCk").innerHTML = `<p class="cargando">Buscando opciones de envío…</p>`;
  try {
    ck.cot = await api("/api/cotizar-envio", { cp, provincia, localidad, items: carrito.map(i => ({ id: i.id, color: i.color, cant: i.cant })) });
  } catch (err) {
    $("#opcionesCk").innerHTML = "";
    // Aunque no se pueda cotizar, siempre se puede retirar en el local
    ck.cot = { opciones: [{ id: "local", tipo: "local", nombre: "Retiro en el local", precio: 0, detalle: CATALOGO.local.direccion }] };
    $("#falta2").textContent = err.message;
  }
  pintarCheckout();
}
function pintarOpciones() {
  if (!ck.cot) { if (!$("#opcionesCk").querySelector(".cargando")) $("#opcionesCk").innerHTML = ""; $("#ckDomicilio").hidden = true; $("#ckSucursal").hidden = true; return; }
  $("#opcionesCk").innerHTML = ck.cot.opciones.map(o => `
    <label class="radio"><input type="radio" name="opcion" value="${esc(o.id)}"${ck.opcion && ck.opcion.id === o.id ? " checked" : ""}>
      <span class="txt"><b>${esc(o.nombre)}</b><small>${esc(o.tipo === "local" ? o.detalle : o.tipo === "sucursal" ? `${diasTxt(o.dias) || "Retirás en la sucursal que elijas"}` : diasTxt(o.dias))}</small></span>
      <span class="pr">${o.precio ? pesos(o.precio) : `<span class="gratis">Gratis</span>`}${o.precioOriginal > o.precio ? `<br><s style="font-weight:400;color:var(--tinta-2);font-size:13px">${pesos(o.precioOriginal)}</s>` : ""}</span>
    </label>`).join("");
  const o = ck.opcion;
  $("#ckDomicilio").hidden = !o || o.tipo !== "domicilio";
  $("#ckSucursal").hidden = !o || o.tipo !== "sucursal";
  if (o && o.tipo === "sucursal") {
    $("#listaSucursales").innerHTML = o.sucursales.map(s => `
      <label class="radio"><input type="radio" name="sucursal" value="${esc(s.id)}"${ck.sucursal && ck.sucursal.id === s.id ? " checked" : ""}>
        <span class="txt"><b>${esc(s.nombre)}</b><small>${esc(s.direccion)}${s.horario ? "<br>" + esc(s.horario) : ""}</small></span></label>`).join("");
  }
}
$("#paso2").addEventListener("change", e => {
  if (e.target.name === "opcion") { ck.opcion = ck.cot.opciones.find(o => o.id === e.target.value); ck.sucursal = null; $("#falta2").textContent = ""; pintarCheckout(); }
  if (e.target.name === "sucursal") { ck.sucursal = ck.opcion.sucursales.find(s => s.id === e.target.value); $("#falta2").textContent = ""; }
});
$("#continuar2").addEventListener("click", () => {
  document.querySelectorAll("#paso2 .in").forEach(i => i.classList.remove("mal"));
  const o = ck.opcion;
  if (!ck.cot) { $("#falta2").textContent = "Ingresá tu código postal y tocá “Ver opciones de envío”."; return; }
  if (!o) { $("#falta2").textContent = "Elegí cómo querés recibir tu pedido."; return; }
  const faltan = [];
  const marcar = (id, txt) => { document.getElementById(id).classList.add("mal"); faltan.push(txt); };
  if (o.tipo === "domicilio") {
    if (!val("ckCalle")) marcar("ckCalle", "la calle");
    if (!val("ckNum")) marcar("ckNum", "el número");
    if (!val("ckLoc")) marcar("ckLoc", "la localidad");
  }
  if (o.tipo === "sucursal") {
    if (!val("ckLoc")) marcar("ckLoc", "la localidad");
    if (!ck.sucursal && !faltan.length) { $("#falta2").textContent = "Elegí la sucursal del correo donde vas a retirar."; return; }
  }
  if (faltan.length) { $("#falta2").textContent = "Completá " + juntar(faltan) + "."; return; }
  $("#falta2").textContent = "";
  guardarDatos();
  irPaso(3);
});

// Paso 3: pago
function datosPedido() {
  const o = ck.opcion;
  return {
    items: carrito.map(i => ({ id: i.id, talle: i.talle, color: i.color, cant: i.cant })),
    cupon: cupon ? cupon.codigo : "",
    cliente: { nombre: val("ckNombre"), telefono: val("ckTel"), email: val("ckEmail"), dni: val("ckDni") },
    entrega: { opcion: o.id, sucursal: ck.sucursal ? ck.sucursal.id : null, cp: val("ckCP"), provincia: $("#ckProv").value,
      localidad: val("ckLoc"), calle: val("ckCalle"), numero: val("ckNum"), piso: val("ckPiso") }
,
    nav: datosNav()
  };
}
function recordarPedido(numero, total, cliente) {
  escribir("nacireina-ultimo-pedido", {
    numero, total,
    productos: carrito.map(i => ({ id: String(i.id), quantity: i.cant })),
    lineas: carrito.map(i => `${i.cant} x ${producto(i.id).nombre} - ${detalleItem(i)}`),
    cliente, entrega: $("#res2").textContent, local: ck.opcion.tipo === "local"
  });
}
$("#pagar").addEventListener("click", async () => {
  const o = ck.opcion;
  if (!o) { irPaso(2); return; }
  const pedido = datosPedido();
  $("#pagar").disabled = true; $("#pagarTxt").textContent = "Conectando con Mercado Pago…"; $("#falta3").textContent = "";
  try {
    const r = await api("/api/crear-pago", pedido);
    recordarPedido(r.pedido, totalProductos() + o.precio, pedido.cliente);
    location.href = r.url;
  } catch (err) {
    $("#pagar").disabled = false; pintarCheckout();
    $("#falta3").textContent = err.message;
    if (/agot/i.test(err.message)) actualizarStock(); // algo se agotó mientras compraba: se marca en el carrito
  }
});
// ---------- Pago por transferencia ----------
$("#pagarTransf").addEventListener("click", async () => {
  const o = ck.opcion;
  if (!o) { irPaso(2); return; }
  const pedido = datosPedido();
  const b = $("#pagarTransf"); b.disabled = true; b.textContent = "Registrando tu pedido…"; $("#falta3").textContent = "";
  try {
    const r = await api("/api/transferencia", pedido);
    const lineas = carrito.map(i => `${i.cant} x ${producto(i.id).nombre} - ${detalleItem(i)}`);
    carrito = []; escribir("nacireina-carrito", carrito); pintarCarrito();
    const c = r.cuenta || {};
    const dato = (t, v, copiar) => v ? `<div class="dato-transf"><span>${t}</span><b>${esc(v)}</b>${copiar ? `<button class="link" data-copiar="${esc(copiar)}">Copiar</button>` : ""}</div>` : "";
    const msj = r.cuenta ? `¡Hola ${MARCA.nombre}! Hice la transferencia del pedido ${r.pedido} por ${pesos(r.total)}. Te mando el comprobante.`
      : `¡Hola ${MARCA.nombre}! Hice el pedido ${r.pedido} para pagar con transferencia (${pesos(r.total)}). ¿Me pasan el alias?`;
    $("#resTit").textContent = "¡Pedido reservado!";
    const hayDatos = Boolean(c.alias || c.cbu);
    $("#resCuerpo").innerHTML = (hayDatos
      ? `<p style="margin:0">Tu pedido <b>${esc(r.pedido)}</b> quedó reservado. Para confirmarlo, transferí <b>${pesos(r.total)}</b> a esta cuenta:</p>
      <div class="datos-transf">${dato("Alias", c.alias, c.alias)}${dato("CBU/CVU", c.cbu, c.cbu)}${dato("Titular", c.titular)}${dato("Banco", c.banco)}${dato("Monto", pesos(r.total), String(r.total).replace(".", ","))}</div>`
      : `<p style="margin:0">Tu pedido <b>${esc(r.pedido)}</b> quedó reservado con el descuento. Tenés que transferir <b>${pesos(r.total)}</b>: escribinos por WhatsApp y te pasamos el alias para hacerlo.</p>`) + `
      <ul>${lineas.map(l => `<li>${esc(l)}</li>`).join("")}</ul>
      <p style="margin:0">Después mandanos el comprobante por WhatsApp. Cuando veamos el pago, te avisamos y preparamos tu pedido.</p>
      ${MARCA.club ? `<p class="aviso-club">⭐ Cuando confirmemos el pago, la compra suma puntos en el <b>Club ${esc(MARCA.nombre)}</b> (en la cuenta con tu celular). ¿No tenés cuenta? <a href="/club">Creala gratis</a> con el mismo celular.</p>` : ""}
      ${WHATSAPP ? `<a class="btn btn-wa lleno" href="${wa(msj)}" target="_blank" rel="noopener">${r.cuenta ? "Mandar comprobante por WhatsApp" : "Pedir el alias por WhatsApp"}</a>` : ""}`;
    history.pushState(null, "", location.pathname); ruta();   // vuelve al inicio sin cerrar el cartel
    $("#resultado").hidden = false;
  } catch (err) {
    $("#falta3").textContent = err.message;
    if (/agot|quedan|queda 1/i.test(err.message)) actualizarStock();
  }
  b.disabled = false; b.textContent = "Confirmar y pagar con transferencia";
});
document.addEventListener("click", e => {
  const b = e.target.closest("[data-copiar]"); if (!b) return;
  navigator.clipboard && navigator.clipboard.writeText(b.dataset.copiar).then(() => { b.textContent = "¡Copiado!"; setTimeout(() => { b.textContent = "Copiar"; }, 1500); });
});
$("#seguirComprando").addEventListener("click", () => { location.hash = ""; });

// ---------- Pago con tarjeta dentro de la página (formulario de Mercado Pago) ----------
// Los datos de la tarjeta los carga el formulario de Mercado Pago, que los convierte en un código de un solo uso:
// a nuestro servidor solo llega ese código. Si falta la clave pública, se paga solo con el botón de Mercado Pago.
const pagoTarjeta = { clave: undefined, mp: null, brick: null, monto: null, armando: false };
function cargarScript(src) {
  return new Promise((ok, mal) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
}
async function prepararTarjeta() {
  if (pagoTarjeta.clave === undefined) {
    try { pagoTarjeta.clave = (await configPublica).mpPublicKey || null; } catch (e) { pagoTarjeta.clave = null; }
  }
  if (!pagoTarjeta.clave) return false;
  if (!window.MercadoPago) { try { await cargarScript("https://sdk.mercadopago.com/js/v2"); } catch (e) { pagoTarjeta.clave = null; return false; } }
  if (!pagoTarjeta.mp) pagoTarjeta.mp = new MercadoPago(pagoTarjeta.clave, { locale: "es-AR" });
  return true;
}
function sacarTarjeta() {
  if (pagoTarjeta.brick) { try { pagoTarjeta.brick.unmount(); } catch (e) {} }
  pagoTarjeta.brick = null; pagoTarjeta.monto = null;
}
async function pintarTarjeta() {
  const enPago = !$("#vista-checkout").hidden && ck.paso === 3 && ck.opcion;
  if (!enPago) { sacarTarjeta(); return; }
  const monto = Math.round((totalProductos() + (ck.opcion.precio || 0)) * 100) / 100;
  if ((pagoTarjeta.brick && pagoTarjeta.monto === monto) || pagoTarjeta.armando) return;
  pagoTarjeta.armando = true;
  try {
    if (!(await prepararTarjeta())) { $("#conTarjeta").hidden = true; return; }
    sacarTarjeta();
    $("#conTarjeta").hidden = false; $("#tarjetaCargando").hidden = false;
    $("#textoMP").textContent = "Pagá con tu cuenta de Mercado Pago (dinero en cuenta o tarjetas guardadas).";
    $("#pagarTxt").textContent = "Pagar con mi cuenta de Mercado Pago";
    pagoTarjeta.monto = monto;
    pagoTarjeta.brick = await pagoTarjeta.mp.bricks().create("cardPayment", "tarjetaBrick", {
      initialization: { amount: monto, payer: { email: val("ckEmail") } },
      customization: {
        visual: { style: { theme: "default", customVariables: { baseColor: "#E0157F", borderRadiusLarge: "14px" } } },
        paymentMethods: { maxInstallments: 12 }
      },
      callbacks: {
        onReady: () => { $("#tarjetaCargando").hidden = true; },
        onError: err => { console.error("Formulario de tarjeta", err); },
        onSubmit: formData => pagarConTarjeta(formData)
      }
    });
  } catch (e) {
    console.error("No se pudo cargar el formulario de tarjeta", e);
    $("#conTarjeta").hidden = true;
  } finally { pagoTarjeta.armando = false; }
}
async function pagarConTarjeta(formData) {
  $("#falta3").textContent = "";
  const pedido = datosPedido();
  try {
    const r = await api("/api/pagar-tarjeta", { ...pedido, tarjeta: formData });
    if (r.estado === "aprobado" || r.estado === "pendiente") {
      recordarPedido(r.pedido, r.total, pedido.cliente);
      location.href = `${location.pathname}?pago=${r.estado}`;
      return;
    }
    $("#falta3").textContent = r.error || "El pago fue rechazado. Probá con otra pagoTarjeta.";
  } catch (err) {
    $("#falta3").textContent = err.message;
    if (/agot/i.test(err.message)) actualizarStock();
  }
  // El código de la tarjeta sirve una sola vez: se vuelve a armar el formulario para reintentar
  sacarTarjeta(); setTimeout(pintarTarjeta, 50);
  $("#falta3").scrollIntoView({ behavior: "smooth", block: "center" });
}

// ---------- Navegación entre vistas ----------
function ruta() {
  const h = decodeURIComponent(location.hash.slice(1));
  const vista = h.startsWith("p/") ? "producto" : h === "checkout" ? "checkout" : "inicio";
  ["inicio", "producto", "checkout"].forEach(v => { $("#vista-" + v).hidden = v !== vista; });
  $("#flotante").hidden = !WHATSAPP || vista === "checkout";
  if (vista === "producto") { const [pid, col] = h.slice(2).split("/"); mostrarProducto(+pid, col); window.scrollTo(0, 0); return; }
  if (vista === "checkout") { mostrarCheckout(); window.scrollTo(0, 0); return; }
  document.title = MARCA.nombreLargo + " | Zapatería en Ramos Mejía: botas texanas, borcegos, zapatillas, sandalias y zuecos";
  seoPagina(null);
  if (h.startsWith("cat/")) { catActual = h.slice(4); document.title = `${busquedaCat(catActual)} en Ramos Mejía | ${MARCA.nombreLargo} · Envíos a todo el país`; pintarCatalogo(); $("#catalogo").scrollIntoView(); return; }
  pintarCatalogo();
  const destino = h && document.getElementById(h);
  if (destino && destino.tagName === "DETAILS") destino.open = true;
  if (destino) destino.scrollIntoView(); else window.scrollTo(0, 0);
}
window.addEventListener("hashchange", () => { $("#resultado").hidden = true; cerrarCarrito(); ruta(); });
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  if (!$("#resultado").hidden) $("#resultado").hidden = true; else cerrarCarrito();
});

// ---------- Fiestas: "¿llega antes de Navidad?" y cuenta regresiva (productos.js → fiestas) ----------
// Idea de un reel que mandó el dueño (2026-12-17): lo primero que pregunta el cliente en diciembre es si llega a tiempo.
// Hasta envioHasta: "comprá hasta el … y te llega"; después y hasta retiroHasta: "comprá online y retiralo en el local".
const FIESTAS = CATALOGO.fiestas || null;
function etapaFiestas(ahora) {
  if (!FIESTAS) return null;
  const t = ahora || Date.now(), e = Date.parse(FIESTAS.envioHasta), r = Date.parse(FIESTAS.retiroHasta);
  if (e && t < e) return { tipo: "envio", hasta: e };
  if (r && t < r && CATALOGO.local && CATALOGO.local.direccion) return { tipo: "retiro", hasta: r };
  return null;
}
// "sábado 19/12" en hora argentina (aunque el cliente tenga la compu en otra zona)
function diaAR(ms) {
  const f = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", weekday: "long", day: "numeric", month: "numeric" }).formatToParts(new Date(ms));
  const v = k => (f.find(x => x.type === k) || {}).value;
  return `${v("weekday")} ${v("day")}/${v("month")}`;
}
function textoFiestasProducto() {
  const et = etapaFiestas(); if (!et) return "";
  const em = iconoFiestas(), nom = esc(FIESTAS.nombre || "las fiestas");
  return et.tipo === "envio"
    ? `${em} <b>Llega antes de ${nom}</b> comprando hasta el <b>${diaAR(et.hasta)}</b>. Si no, retiralo gratis en el local.`
    : `${em} <b>¿Lo querés para ${nom}?</b> Comprá online y retiralo gratis en el local (${esc(CATALOGO.local.direccion)}) hasta el ${diaAR(et.hasta)}.`;
}
{
  const bar = $("#fiestas");
  const relojTxt = ms => { const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), dos = n => String(n).padStart(2, "0");
    return `${d ? d + "d " : ""}${dos(Math.floor(s % 86400 / 3600))}:${dos(Math.floor(s % 3600 / 60))}:${dos(s % 60)}`; };
  let etapa = null;
  const pintar = () => {
    const et = etapaFiestas();
    if (!bar) return;
    if (!et) { bar.hidden = true; return; }
    if (!etapa || etapa.tipo !== et.tipo) {
      etapa = et;
      const em = iconoFiestas(), nom = esc(FIESTAS.nombre || "las fiestas");
      const promo = PACK ? `<span class="fi-promo">${ICONO.regalo} ${PACK.porcentaje}% OFF llevando ${PACK.pares} pares</span>` : "";
      bar.innerHTML = (et.tipo === "envio"
        ? `<span>${em} <b>Comprá hasta el ${diaAR(et.hasta)}</b> y te llega antes de ${nom}</span>`
        : `<span>${em} <b>¿Llegás a ${nom}?</b> Comprá online y retiralo gratis en el local hasta el ${diaAR(et.hasta)}</span>`)
        + `<span class="fi-reloj" aria-label="Tiempo que queda">Quedan <b data-reloj></b></span>` + promo;
      bar.hidden = false;
    }
    const r = bar.querySelector("[data-reloj]"); if (r) r.textContent = relojTxt(et.hasta - Date.now());
  };
  pintar();
  if (FIESTAS) setInterval(() => { if (!document.hidden) pintar(); }, 1000);
}

// ---------- Textos que dependen de la configuración ----------
if (ENVIO.gratisDesde > 0) {
  const pctTransf = Number((CATALOGO.transferencia || {}).porcentaje) || 0;
  $("#aviso").innerHTML = `<b>Envío gratis</b> desde ${pesos(ENVIO.gratisDesde)}${PACK ? ` · <b>${PACK.porcentaje}% OFF</b> llevando ${PACK.pares} pares` : ""}${MONTO_VISIBLE ? ` · <b>${DESCUENTO.porcentaje}% OFF</b> desde ${pesos(DESCUENTO.desde)}` : ""}${pctTransf ? ` · <b>${pctTransf}% OFF</b> con transferencia` : ""} · Envíos a todo el país`;
  $("#pGratis").textContent = `Envío gratis en compras desde ${pesos(ENVIO.gratisDesde)}.`;
  $("#ventajaEnvio").textContent = `Gratis desde ${pesos(ENVIO.gratisDesde)}. A domicilio o a sucursal.`;
}
// Franja de arriba: en el celular pasa como cinta (una sola línea en vez de tres)
{
  const a = $("#aviso"), txt = a.innerHTML;
  a.innerHTML = `<div class="cinta"><span>${txt}</span><span aria-hidden="true">${txt}</span></div>`;
}
if (WHATSAPP) $("#flotante").href = wa("¡Hola " + MARCA.nombre + "! Tengo una consulta:");

// ---------- Carrusel del inicio: una foto de fondo por promo (los montos salen de productos.js) ----------
{
  const pctTransf = Number((CATALOGO.transferencia || {}).porcentaje) || 0;
  const fotos = [...document.querySelectorAll(".hero-fotos img")];
  const promos = [
    ENVIO.gratisDesde > 0 && { b: `<em>Envío gratis</em> desde ${pesos(ENVIO.gratisDesde)}` },
    PACK ? { b: `<em>${PACK.porcentaje}% OFF</em> llevando ${PACK.pares} pares`, s: "Ideal para regalar (y regalarte)" }
      : MONTO_VISIBLE && { b: `<em>${DESCUENTO.porcentaje}% OFF</em> desde ${pesos(DESCUENTO.desde)}`, s: "Sumá a tu carrito y obtené beneficios" },
    pctTransf > 0 && { b: `<em>${pctTransf}% OFF</em> con transferencia`, s: "Hacemos envíos a todo el país" }
  ].map((p, i) => p && { ...p, foto: fotos[i] }).filter(Boolean);
  fotos.forEach(f => { if (!promos.some(p => p.foto === f)) f.remove(); });
  $("#promos").innerHTML = promos.map((p, i) => `<p class="promo${i ? "" : " on"}"><b>${p.b}</b>${p.s ? `<span>${p.s}</span>` : ""}</p>`).join("");
  $("#heroPuntos").innerHTML = promos.length > 1 ? promos.map((p, i) => `<button type="button" aria-label="Promoción ${i + 1}" aria-pressed="${!i}"></button>`).join("") : "";
  let actual = 0, timer = null;
  const mostrar = i => {
    actual = (i + promos.length) % promos.length;
    promos.forEach((p, j) => p.foto.classList.toggle("on", j === actual));
    document.querySelectorAll("#promos .promo").forEach((el, j) => el.classList.toggle("on", j === actual));
    document.querySelectorAll("#heroPuntos button").forEach((b, j) => b.setAttribute("aria-pressed", j === actual));
  };
  if (promos.length) mostrar(0);
  const arrancar = () => {
    clearInterval(timer);
    if (promos.length > 1 && !matchMedia("(prefers-reduced-motion: reduce)").matches) timer = setInterval(() => { if (!document.hidden) mostrar(actual + 1); }, 5000);
  };
  $("#heroPuntos").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    mostrar([...b.parentNode.children].indexOf(b)); arrancar();
  });
  arrancar();
}
document.querySelectorAll("[data-gratis]").forEach(el => { el.textContent = ENVIO.gratisDesde > 0 ? `En compras desde ${pesos(ENVIO.gratisDesde)} el envío es gratis.` : ""; });

// ---------- Vuelta de Mercado Pago ----------
(function () {
  const estado = new URLSearchParams(location.search).get("pago");
  if (!estado) return;
  history.replaceState(null, "", location.pathname);
  const ult = leer("nacireina-ultimo-pedido", null);
  const items = ult ? `<ul>${ult.lineas.map(l => `<li>${esc(l)}</li>`).join("")}</ul><p style="margin:0"><b>Total: ${pesos(ult.total)}</b>` : "";
  const lista = ult ? `${items}<br>${esc(ult.entrega)}</p>` : "";
  let tit, cuerpo;
  if (estado === "aprobado" || estado === "pendiente") {
    carrito = []; escribir("nacireina-carrito", carrito);
  }
  if (estado === "aprobado") {
    tit = "¡Gracias por tu compra!";
    if (ult) {
      const cont = ult.productos || [];
      medir("Purchase", { value: ult.total, content_type: "product", content_ids: [...new Set(cont.map(c => c.id))], contents: cont, num_items: cont.reduce((a, c) => a + c.quantity, 0) }, ult.numero);
    }
    cuerpo = `<img class="isotipo-grande" src="img/isotipo.svg" alt="" style="margin:0"><p style="margin:0">Recibimos tu pago${ult ? ` del pedido <b>${esc(ult.numero)}</b>` : ""}.</p>`;
    if (ult) {
      const pasos = ult.local
        ? ["Preparamos tu pedido.", "Te avisamos por WhatsApp cuando esté listo.", "Lo retirás en el local con tu número de pedido."]
        : ["Preparamos tu pedido y lo despachamos.", "Te mandamos el número de seguimiento por WhatsApp.", "Lo recibís en la dirección o la sucursal que elegiste."];
      cuerpo += `<div class="gracias-llega"><b>${ult.local ? "Retiro" : "Entrega"}</b><span>${esc(ult.entrega)}</span></div>`
        + `<ol class="gracias-pasos">${pasos.map(x => `<li>${x}</li>`).join("")}</ol>${items}</p>`;
    }
    if (WHATSAPP && ult) {
      const t = `¡Hola ${MARCA.nombre}! Ya pagué el pedido ${ult.numero}:\n\n${ult.lineas.map(l => "• " + l).join("\n")}\n\nTotal: ${pesos(ult.total)}\nNombre: ${ult.cliente.nombre}\nEntrega: ${ult.entrega}`;
      cuerpo += `<a class="btn btn-wa lleno" href="${wa(t)}" target="_blank" rel="noopener">¿Dudas con tu pedido? Escribinos por WhatsApp</a>`;
    }
    if (MARCA.club) cuerpo += `<p class="aviso-club">⭐ Tu compra suma puntos en el <b>Club ${esc(MARCA.nombre)}</b>: se cargan solos en la cuenta con tu celular. ¿Todavía no tenés? <a href="/club">Creala gratis acá</a> con el mismo celular y te esperan.</p>`;
    cuerpo += `<a class="btn btn-ig" href="${MARCA.instagram}" target="_blank" rel="noopener">Seguinos en Instagram</a>`;
  } else if (estado === "pendiente") {
    tit = "Tu pago está en proceso";
    cuerpo = `<p style="margin:0">Mercado Pago todavía está procesando el pago${ult ? ` del pedido <b>${esc(ult.numero)}</b>` : ""}. Cuando se apruebe, te contactamos.</p>${lista}`;
  } else {
    tit = "El pago no se completó";
    cuerpo = `<p style="margin:0">No se hizo ningún cobro. Tu carrito sigue guardado: podés intentar de nuevo con otro medio de pago.</p><a class="btn btn-mp" href="#checkout" id="reintentar">Volver a intentar</a>`;
  }
  $("#resTit").textContent = tit; $("#resCuerpo").innerHTML = cuerpo; $("#resultado").hidden = false;
  $("#reintentar")?.addEventListener("click", () => { $("#resultado").hidden = true; });
})();
$("#resCerrar").addEventListener("click", () => { $("#resultado").hidden = true; });
$("#resultado").addEventListener("click", e => { if (e.target === $("#resultado")) $("#resultado").hidden = true; });

// ---------- Carrusel de las tarjetas ----------
// Cada 2,8 segundos, las tarjetas que se ven en pantalla pasan a la foto del color siguiente
// (y se marca ese color en los puntitos). No corre si la persona pidió menos movimiento en su celular.
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  setInterval(() => {
    if (document.hidden) return;
    document.querySelectorAll(".card .foto.carrusel").forEach(f => {
      const r = f.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return;
      const imgs = f.querySelectorAll("img");
      const i = [...imgs].findIndex(x => x.classList.contains("on"));
      const sig = (i + 1) % imgs.length;
      if (!imgs[sig].complete) return;   // espera a que cargue la próxima foto
      imgs[i].classList.remove("on"); imgs[sig].classList.add("on");
      f.closest(".card").querySelectorAll(".puntos i[data-foto]").forEach(p => p.classList.toggle("on", +p.dataset.foto === sig));
    });
  }, 2800);
}

// ---------- Stock actualizado ----------
// Se pide al abrir la página y cada vez que se vuelve a la pestaña (por si algo se agotó mientras tanto)
function refrescarVista() {
  pintarCarrito();
  if (!$("#vista-producto").hidden && sel.id) pintarProducto();
  else if (!$("#vista-checkout").hidden) { if (!carrito.length || hayConsultar()) { location.hash = ""; abrirCarrito(); } else pintarCheckout(); }
  else pintarCatalogo();
}
let stockListo = false, productoPendiente = false;
function stockCargado() {
  stockListo = true;
  if (productoPendiente) { productoPendiente = false; ruta(); }
}
async function actualizarStock() {
  try {
    const r = await fetch("/api/stock", { cache: "no-store" });
    if (!r.ok) return;
    const ajustes = await r.json();
    escribir("nacireina-stock", ajustes);
    PRODUCTOS = aplicarAjustes(CATALOGO.productos, ajustes);
    if (window.t20Cinta) window.t20Cinta();
    pintarPortadaNR();
    // Si en el carrito hay más pares de los que quedan, se baja a los que hay
    let bajo = false;
    for (const i of carrito) { const p = producto(i.id); const m = p ? maxCant(p, i.color, i.talle) : 10; if (m > 0 && i.cant > m) { i.cant = m; bajo = true; } }
    if (bajo) escribir("nacireina-carrito", carrito);
    if (productoPendiente) stockCargado(); else { stockListo = true; refrescarVista(); }
  } catch (e) { /* sin conexión: se usa el último stock conocido */ }
  finally { if (!stockListo) stockCargado(); }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") actualizarStock(); });

pintarCarrito();
// Links con dirección real (/sandalias, /sandalias-bali-114, para que Google los siga): adentro de la tienda se abren sin recargar.
document.addEventListener("click", e => {
  const a = e.target.closest("a[data-ruta]");
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  location.hash = a.dataset.ruta;
});
// Páginas para Google que arma el servidor: /sandalias abre esa sección y /sandalias-bali-114 ese producto (?c=negro, ese color)
if (SEO_SERVIDOR) {
  const q = new URLSearchParams(location.search), cat = SEO_SERVIDOR.dataset.cat, pid = SEO_SERVIDOR.dataset.producto;
  if (pid) {
    SEO_SERVIDOR.remove();   // la página de producto de siempre muestra lo mismo
    if (!location.hash) { const col = q.get("c"); q.delete("c"); const resto = q.toString(); history.replaceState(null, "", location.pathname + (resto ? "?" + resto : "") + "#p/" + pid + (col ? "/" + encodeURIComponent(col) : "")); }
  } else if (cat) {
    // El título y el texto de la sección quedan arriba del catálogo; la lista la dibuja el catálogo
    SEO_SERVIDOR.querySelector(".seo-lista")?.remove();
    SEO_SERVIDOR.classList.add("seo-intro");
    $("#catalogo").prepend(SEO_SERVIDOR);
    window.addEventListener("hashchange", () => { SEO_SERVIDOR.hidden = location.hash !== "#cat/" + cat; });
    if (!location.hash) history.replaceState(null, "", location.pathname + location.search + "#cat/" + cat);
  }
}
// Links de publicidad y catálogos: ?p=84 (y opcional &c=negro) abre ese producto. Se conservan los utm_* para medir.
{
  const q = new URLSearchParams(location.search), pid = q.get("p");
  if (pid && /^\d+$/.test(pid)) {
    const col = q.get("c"); q.delete("p"); q.delete("c");
    const resto = q.toString();
    history.replaceState(null, "", location.pathname + (resto ? "?" + resto : "") + "#p/" + pid + (col ? "/" + encodeURIComponent(col) : ""));
  }
  // Link del email de carrito abandonado: ?carrito=id.color.talle.cant,… vuelve a armar el carrito y lo abre
  const guardado = q.get("carrito");
  if (guardado) {
    for (const parte of guardado.split(",").slice(0, 12)) {
      const [id, color, talle, cant] = parte.split(".");
      const p = producto(+id), c = color || null;
      if (!p || !p.talles.includes(+talle) || (c && !colorDe(p, c)) || !talleDisponible(p, c, +talle)) continue;
      if (!carrito.some(i => i.id === p.id && i.color === c && i.talle === +talle)) carrito.push({ id: p.id, color: c, talle: +talle, cant: Math.max(1, Math.min(maxCant(p, c, +talle), +cant || 1)) });
    }
    guardarCarrito();
    q.delete("carrito");
    const resto = q.toString();
    history.replaceState(null, "", location.pathname + (resto ? "?" + resto : "") + location.hash);
    if (carrito.length) setTimeout(abrirCarrito, 400);
  }
}
ruta();
actualizarStock();

// ---------- Animaciones de entrada ----------
// Las secciones y tarjetas aparecen suavemente (de abajo hacia arriba) cuando entran en pantalla.
// No corre si la persona pidió menos movimiento en su celular.
var SIN_MOVIMIENTO = matchMedia("(prefers-reduced-motion: reduce)").matches;
var observador = !SIN_MOVIMIENTO && "IntersectionObserver" in window
  ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("visto"); observador.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" })
  : null;
function animarEntrada(raiz) {
  if (!observador) return;
  raiz.querySelectorAll(".card, .fila-tit").forEach((el, i) => {
    if (el.classList.contains("visto")) return;
    el.classList.add("revelar"); el.style.setProperty("--d", (i % 4) * 70 + "ms"); observador.observe(el);
  });
}
if (observador) {
  document.querySelectorAll(".bloque > h2, .bloque > .sub, .ventaja, .card-l, #ayuda details").forEach((el, i) => {
    el.classList.add("revelar"); el.style.setProperty("--d", (i % 3) * 80 + "ms"); observador.observe(el);
  });
  animarEntrada($("#grilla"));
}

// ---------- Efectos "wow" (inspirados en Power Up) ----------
// Números que cuentan solos al aparecer (modelos y colores salen del catálogo)
{
  const valores = {
    modelos: PRODUCTOS.length,
    colores: PRODUCTOS.reduce((n, p) => n + (p.colores || []).length, 0)
  };
  const contar = el => {
    const fin = valores[el.dataset.contar] ?? Number(el.dataset.contar), pre = el.dataset.pre || "";
    if (SIN_MOVIMIENTO) { el.textContent = pre + fin; return; }
    const t0 = performance.now(), dur = 1600;
    const paso = t => { const k = Math.min(1, (t - t0) / dur); el.textContent = pre + Math.round(fin * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(paso); };
    requestAnimationFrame(paso);
  };
  const nums = document.querySelectorAll("[data-contar]");
  if ("IntersectionObserver" in window) {
    const o = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { contar(e.target); o.unobserve(e.target); } }), { threshold: .6 });
    nums.forEach(n => o.observe(n));
  } else nums.forEach(contar);
  // El texto del manifiesto entra palabra por palabra
  document.querySelectorAll(".revelar-pal").forEach(el => {
    if (SIN_MOVIMIENTO || !observador) return;
    let i = 0;
    const partir = nodo => [...nodo.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        const f = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(w => {
          if (!w.trim()) { f.append(w); return; }
          const s = document.createElement("span"); s.className = "pal"; s.style.setProperty("--d", (i++ * 70) + "ms"); s.textContent = w; f.append(s);
        });
        n.replaceWith(f);
      } else partir(n);
    });
    partir(el);
    observador.observe(el);
  });
}
// Cursor propio en la compu: un círculo rosa que sigue al mouse y se agranda sobre lo que se puede tocar
if (matchMedia("(hover: hover) and (pointer: fine)").matches && !SIN_MOVIMIENTO) {
  const cur = $("#cursor"); let x = -100, y = -100, cx = x, cy = y;
  document.addEventListener("mousemove", e => { x = e.clientX; y = e.clientY; cur.classList.add("on"); });
  document.addEventListener("mouseleave", () => cur.classList.remove("on"));
  document.addEventListener("mouseover", e => cur.classList.toggle("grande", !!e.target.closest("a, button, .card, summary, label")));
  (function mover() { cx += (x - cx) * .2; cy += (y - cy) * .2; cur.style.transform = `translate(${cx}px,${cy}px)`; requestAnimationFrame(mover); })();
  // Tarjetas que se inclinan en 3D siguiendo el mouse
  document.addEventListener("mousemove", e => {
    const f = e.target.closest(".card .foto"); document.querySelectorAll(".card .foto.inclinada").forEach(o => { if (o !== f) { o.classList.remove("inclinada"); o.style.transform = ""; } });
    if (!f) return;
    const r = f.getBoundingClientRect(), dx = (e.clientX - r.left) / r.width - .5, dy = (e.clientY - r.top) / r.height - .5;
    f.classList.add("inclinada"); f.style.transform = `perspective(700px) rotateY(${dx * 10}deg) rotateX(${-dy * 10}deg)`;
  });
}
// Lluvia de coronas y corazones al agregar al carrito
function festejar(desde) {
  if (SIN_MOVIMIENTO || !desde) return;
  const r = desde.getBoundingClientRect(), simbolos = MARCA.simbolos;
  for (let i = 0; i < 22; i++) {
    const s = document.createElement("span"); s.className = "chispa"; s.textContent = simbolos[i % simbolos.length];
    const ang = Math.random() * Math.PI * 2, dist = 70 + Math.random() * 120;
    s.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;--x:${Math.cos(ang) * dist}px;--y:${Math.sin(ang) * dist - 60}px;--r:${(Math.random() - .5) * 120}deg;color:${i % 3 ? MARCA.colores[0] : MARCA.colores[1]};font-size:${14 + Math.random() * 16}px`;
    document.body.append(s); setTimeout(() => s.remove(), 1100);
  }
}

// ---------- Opiniones de compradores ----------
// Solo de compras reales: el link para opinar llega por email después de la compra (api/opiniones.js),
// o desde la página del producto con el número de pedido y el email de la compra.
let OPINIONES = [];
// Cada estrella va aparte para que se "enciendan" una por una al verse (estrellas animadas, reel "15 detalles")
const estrellasTxt = n => [1, 2, 3, 4, 5].map(k => `<i class="${k <= Math.round(n) ? "llena" : ""}" style="--k:${k}">★</i>`).join("");
function pintarOpiniones() {
  const id = sel.id, lista = OPINIONES.filter(o => (o.productos || []).includes(id));
  $("#pEstrellas").hidden = !lista.length;
  if (!lista.length) {
    $("#opResumen").textContent = "Todavía no hay opiniones de este producto. ¿Lo compraste? Contanos qué te pareció.";
    $("#opLista").innerHTML = "";
    return;
  }
  const prom = lista.reduce((a, o) => a + o.estrellas, 0) / lista.length;
  const resumen = `${prom.toFixed(1).replace(".", ",")} de 5 · ${lista.length} ${lista.length === 1 ? "opinión" : "opiniones"}`;
  $("#pEstrellas").innerHTML = `<span class="estrellas" aria-hidden="true">${estrellasTxt(prom)}</span> ${resumen}`;
  $("#opResumen").innerHTML = `<span class="estrellas" aria-hidden="true">${estrellasTxt(prom)}</span> ${resumen} · de personas que compraron en la tienda`;
  $("#opLista").innerHTML = lista.slice(0, 12).map(o => `<div class="opinion">
    <span class="estrellas" aria-label="${o.estrellas} de 5 estrellas">${estrellasTxt(o.estrellas)}</span>
    ${o.texto ? `<p>${esc(o.texto)}</p>` : ""}
    ${o.foto ? `<button type="button" class="op-foto" data-src="${esc(o.foto)}" aria-label="Ver la foto de ${esc(o.nombre)} en grande"><img src="${esc(o.foto)}" alt="" loading="lazy"></button>` : ""}
    <small>${esc(o.nombre)} · ${new Date(o.fecha).toLocaleDateString("es-AR", { month: "long", year: "numeric" })}</small>
  </div>`).join("");
  animarEstrellas($("#vista-producto"));
}
window.addEventListener("hashchange", () => setTimeout(pintarOpiniones, 0));
$("#pEstrellas").addEventListener("click", e => { e.preventDefault(); $("#opiniones").scrollIntoView({ behavior: SIN_MOVIMIENTO ? "auto" : "smooth" }); });
fetch("/api/opiniones").then(r => r.ok ? r.json() : null).then(d => { if (d && Array.isArray(d.opiniones)) { OPINIONES = d.opiniones; pintarOpiniones(); } }).catch(() => {});

// Formulario para opinar. Con link del email: { numero, ids, k }. Desde la página del producto: { producto }
// Achica una foto en el navegador (máx. "lado" px, JPG) antes de mandarla: llega rápido aunque sea del celular
async function achicarFoto(archivo, lado) {
  const bmp = "createImageBitmap" in window ? await createImageBitmap(archivo, { imageOrientation: "from-image" }).catch(() => null) : null;
  const fuente = bmp || await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = URL.createObjectURL(archivo); });
  const w = fuente.width, h = fuente.height, k = Math.min(1, lado / Math.max(w, h));
  const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext("2d").drawImage(fuente, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", .82);
}
function abrirOpinion(datos) {
  const conLink = Boolean(datos.k);
  const nombres = conLink ? String(datos.ids).split("-").map(i => producto(+i)).filter(Boolean).map(p => p.nombre) : [producto(datos.producto)?.nombre].filter(Boolean);
  const guardados = leer("nacireina-datos", {});
  let estrellas = 0;
  $("#resTit").textContent = conLink ? "¿Cómo te quedó tu compra?" : "Dejá tu opinión";
  $("#resCuerpo").innerHTML = `<p style="margin:0">${nombres.length ? esc(nombres.join(", ")) + ". " : ""}Tu opinión ayuda a otras personas a elegir.</p>
    ${conLink ? "" : `<p style="margin:0;color:var(--tinta-2);font-size:14px">Solo pueden opinar quienes compraron en la tienda. Poné el número de pedido (te llegó por email, empieza con NR-) y el email con el que compraste.</p>
    <div class="fila2"><div class="campo"><label for="opPedido">Número de pedido</label><input class="in" id="opPedido" placeholder="NR-…" autocomplete="off"></div>
    <div class="campo"><label for="opEmail">Email de la compra</label><input class="in" id="opEmail" type="email" autocomplete="email" value="${esc(guardados.email || "")}"></div></div>`}
    <div class="op-estrellas" id="opEstrellas" role="group" aria-label="Puntaje">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n}" aria-pressed="false" aria-label="${n} ${n === 1 ? "estrella" : "estrellas"}">★</button>`).join("")}</div>
    <div class="campo"><label for="opTexto">Contanos qué te pareció <small>(opcional)</small></label><textarea class="in" id="opTexto" rows="4" maxlength="600"></textarea></div>
    <div class="campo"><label for="opFoto">Sumá una foto de cómo te quedó <small>(opcional)</small></label>
      <label class="op-subir"><input type="file" id="opFoto" accept="image/*"><span id="opFotoTxt">📷 Elegir foto</span></label>
      <div class="op-vista" id="opFotoVista"></div></div>
    <div class="campo"><label for="opNombre">Tu nombre <small>(se muestra solo el nombre)</small></label><input class="in" id="opNombre" maxlength="30" autocomplete="given-name" value="${esc(String(guardados.nombre || "").split(" ")[0])}"></div>
    <p class="aviso-error" id="opFalta" aria-live="polite"></p>
    <button class="btn btn-negro" id="opEnviar">Enviar mi opinión</button>`;
  $("#resultado").hidden = false;
  let fotoDato = "";
  $("#opFoto").addEventListener("change", async e => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    $("#opFotoTxt").textContent = "Preparando la foto…";
    try {
      fotoDato = await achicarFoto(f, 1200);
      $("#opFotoVista").innerHTML = `<img src="${fotoDato}" alt="Tu foto"><button type="button" class="link" id="opFotoSacar">Sacar la foto</button>`;
      $("#opFotoTxt").textContent = "📷 Cambiar foto";
    } catch (err) { fotoDato = ""; $("#opFotoTxt").textContent = "📷 Elegir foto"; $("#opFalta").textContent = "No pudimos leer esa foto. Probá con otra."; }
  });
  $("#opFotoVista").addEventListener("click", e => { if (e.target.id === "opFotoSacar") { fotoDato = ""; $("#opFoto").value = ""; $("#opFotoVista").innerHTML = ""; $("#opFotoTxt").textContent = "📷 Elegir foto"; } });
  $("#opEstrellas").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    estrellas = +b.dataset.n;
    document.querySelectorAll("#opEstrellas button").forEach(x => x.setAttribute("aria-pressed", +x.dataset.n <= estrellas));
  });
  $("#opEnviar").addEventListener("click", async () => {
    const extra = conLink ? { numero: datos.numero, ids: datos.ids, k: datos.k } : { numero: $("#opPedido").value.trim(), email: $("#opEmail").value.trim(), producto: datos.producto };
    if (!conLink && (!extra.numero || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(extra.email))) { $("#opFalta").textContent = "Completá tu número de pedido y el email con el que compraste."; return; }
    if (!estrellas) { $("#opFalta").textContent = "Tocá las estrellas para puntuar."; return; }
    $("#opEnviar").disabled = true;
    try {
      const r = await api("/api/opiniones", { ...extra, estrellas, texto: $("#opTexto").value, nombre: $("#opNombre").value, ...(fotoDato ? { foto: fotoDato } : {}) });
      if (!conLink) { OPINIONES.unshift({ nombre: String($("#opNombre").value || "Cliente").split(" ")[0], estrellas, texto: $("#opTexto").value.trim(), fecha: new Date().toISOString(), productos: [datos.producto], foto: (r && r.foto) || "" }); pintarOpiniones(); }
      $("#resTit").textContent = "¡Gracias por tu opinión!";
      $("#resCuerpo").innerHTML = `<p style="margin:0">Ya la recibimos. Gracias por elegir ${MARCA.nombre} ${MARCA.emoji}</p><button type="button" class="btn btn-rosa" id="opSeguir">Seguir mirando</button>`;
      $("#opSeguir").addEventListener("click", () => { $("#resultado").hidden = true; });
    } catch (err) { $("#opFalta").textContent = err.message; $("#opEnviar").disabled = false; }
  });
}
$("#opDejar").addEventListener("click", () => abrirOpinion({ producto: sel.id }));

// Link del email "¿Cómo te quedó tu compra?": ?opinar=PEDIDO&ids=2-72&k=firma abre el formulario
{
  const q = new URLSearchParams(location.search), numero = q.get("opinar");
  if (numero) {
    abrirOpinion({ numero, ids: q.get("ids") || "", k: q.get("k") || "" });
    ["opinar", "ids", "k"].forEach(x => q.delete(x));
    const resto = q.toString();
    history.replaceState(null, "", location.pathname + (resto ? "?" + resto : "") + location.hash);
  }
}

// ---------- Código de descuento ----------
(function () {
  const desdeLink = new URLSearchParams(location.search).get("cupon");
  const f = $("#formCupon");
  const pintar = () => {
    $("#cuponIn").value = cupon ? cupon.codigo : "";
    $("#cuponMsj").className = "cupon-msj" + (cupon ? " gratis" : "");
    $("#cuponMsj").textContent = cupon ? `✓ Código ${cupon.codigo} aplicado: ${cupon.porcentaje}% OFF en los productos.` : "";
    $("#cuponQuitar").hidden = !cupon;
  };
  const guardado = desdeLink || leer("nacireina-cupon", "");
  if (guardado) ponerCupon(guardado).then(pintar);
  f.addEventListener("submit", async e => {
    e.preventDefault();
    const v = $("#cuponIn").value.trim();
    if (!v) return;
    if (await ponerCupon(v)) pintar();
    else { $("#cuponMsj").className = "cupon-msj aviso-error"; $("#cuponMsj").textContent = "Ese código no existe o ya no está vigente."; }
  });
  $("#cuponQuitar").addEventListener("click", async () => { await ponerCupon(""); pintar(); });
  pintar();
})();

// ---------- Efectos "imponentes" (2026-11, como POWER UP) ----------
// Portada 3D: corona de oro con anillo de zapatos (portada3d.js + Three.js en vendor/). Se carga al terminar la página.
// La portada toma el tamaño del 3D desde el principio para que no salte; si no se arma en 8 s vuelve a la de siempre.
if (MARCA.efectos3d && !SIN_MOVIMIENTO && "WebGLRenderingContext" in window) {
  const hero = document.querySelector(".hero");
  hero.classList.add("hero--3d");
  const portada3d = () => import("./portada3d.js").catch(e => console.warn("Sin portada 3D", e));
  const revisar = () => setTimeout(() => { if (!hero.querySelector(".hero-3d")) hero.classList.remove("hero--3d"); }, 8000);
  const despues = () => { setTimeout(portada3d, 300); revisar(); };
  if (document.readyState === "complete") despues(); else addEventListener("load", despues);
}
// Barra de avance arriba (cuánto falta de la página) y cintas gigantes que se doblan con la velocidad del scroll
{
  const barra = document.getElementById("avance"), cintas = document.querySelector(".cintas");
  let ultimo = scrollY, doblez = 0, andando = false;
  const loop = () => {
    const alto = document.documentElement.scrollHeight - innerHeight;
    if (barra) barra.style.transform = `scaleX(${alto > 0 ? Math.min(1, scrollY / alto) : 0})`;
    if (!cintas || SIN_MOVIMIENTO) { andando = false; return; }
    const v = scrollY - ultimo; ultimo = scrollY;
    doblez += (Math.max(-12, Math.min(12, v * 0.35)) - doblez) * 0.12;
    if (Math.abs(doblez) < 0.03 && v === 0) doblez = 0;
    cintas.style.setProperty("--doblez", doblez.toFixed(2) + "deg");
    if (doblez === 0) { andando = false; return; }
    requestAnimationFrame(loop);
  };
  addEventListener("scroll", () => { if (!andando) { andando = true; requestAnimationFrame(loop); } }, { passive: true });
}
// ---------- Ideas del reel "15 detalles que la IA no le pone a tu tienda" (2026-12-20, pedido del dueño) ----------
// Ya estaban: carrito de costado, barra de envío gratis, foto por color, botón que te sigue (celu), fecha de entrega,
// aviso de stock y promo por pares. Se suman: zoom en el material, foto que vuela al carrito, favoritos,
// opiniones con foto, estrellas animadas, "Armá tu combo" y regalo automático (productos.js → regalo).

// Zoom en el material: en la compu la foto se agranda donde está el mouse; tocándola (compu o celu) se abre
// ampliada a pantalla completa y otro toque acerca más (para ver el cuero, las costuras, la suela).
const visor = {
  abrir(src, alt) {
    if (!src) return;
    this.antes = document.activeElement;
    const im = $("#visorImg"); im.src = src; im.alt = alt || ""; this.acercar(false);
    $("#visor").hidden = false; document.body.classList.add("con-visor"); $("#visorCerrar").focus();
  },
  cerrar() { $("#visor").hidden = true; document.body.classList.remove("con-visor"); if (this.antes) this.antes.focus(); },
  acercar(si, e) {
    const im = $("#visorImg"), lienzo = $("#visorLienzo");
    const r = im.getBoundingClientRect();
    const fx = e && r.width ? (e.clientX - r.left) / r.width : .5, fy = e && r.height ? (e.clientY - r.top) / r.height : .5;
    lienzo.classList.toggle("cerca", si);
    im.style.width = si ? Math.round(Math.max(lienzo.clientWidth, lienzo.clientHeight) * 2.2) + "px" : "";
    $("#visorAyuda").textContent = si ? "Deslizá para recorrer · tocá para alejar" : "Tocá la foto para acercar";
    if (si) { lienzo.scrollLeft = fx * im.offsetWidth - lienzo.clientWidth / 2; lienzo.scrollTop = fy * im.offsetHeight - lienzo.clientHeight / 2; }
  }
};
$("#visorCerrar").addEventListener("click", () => visor.cerrar());
$("#visor").addEventListener("click", e => {
  if (e.target.id === "visorImg") { const lienzo = $("#visorLienzo"); visor.acercar(!lienzo.classList.contains("cerca"), e); }
  else if (e.target.id === "visor" || e.target.id === "visorLienzo") visor.cerrar();
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#visor").hidden) visor.cerrar(); });
{
  const fg = $("#fotoGrande");
  fg.addEventListener("click", e => { const im = fg.querySelector("img"); if (im) visor.abrir(im.currentSrc || im.src, im.alt); });
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    let espera = false, ev = null;
    fg.addEventListener("mousemove", e => {
      ev = e; if (espera) return; espera = true;
      requestAnimationFrame(() => {
        espera = false;
        const im = fg.querySelector("img"); if (!im) return;
        const r = fg.getBoundingClientRect();
        im.style.transformOrigin = `${((ev.clientX - r.left) / r.width * 100).toFixed(1)}% ${((ev.clientY - r.top) / r.height * 100).toFixed(1)}%`;
        fg.classList.add("lupa");
      });
    }, { passive: true });
    fg.addEventListener("mouseleave", () => fg.classList.remove("lupa"));
  }
}

// La foto del producto vuela hasta la bolsa del carrito al agregarlo
function volarAlCarrito(origen, alterno) {
  const destino = $("#abrirCarrito");
  if (SIN_MOVIMIENTO || !origen || !destino || !origen.animate) return;
  document.body.classList.remove("top-oculto");   // que se vea la bolsa aunque el encabezado estuviera escondido
  let a = origen.getBoundingClientRect();
  const visible = a.width && a.bottom > 0 && a.top < innerHeight;
  if (!visible && alterno) a = alterno.getBoundingClientRect();
  if (!a.width) return;
  const lado = visible ? Math.min(a.width, a.height, 280) : 72;
  const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2;
  const b = destino.getBoundingClientRect();
  const dx = b.left + b.width / 2 - x0, dy = Math.max(b.top + b.height / 2, 30) - y0;
  const clon = document.createElement("img");
  clon.src = origen.currentSrc || origen.src; clon.alt = ""; clon.className = "volando";
  clon.style.cssText = `left:${x0 - lado / 2}px;top:${y0 - lado / 2}px;width:${lado}px;height:${lado}px`;
  document.body.append(clon);
  clon.animate([
    { transform: "translate(0,0) scale(1)", borderRadius: "18px" },
    { transform: `translate(${dx * .35}px,${dy * .35 - 70}px) scale(.6) rotate(-8deg)`, offset: .4 },
    { transform: `translate(${dx}px,${dy}px) scale(${28 / lado}) rotate(0)`, borderRadius: "50%", opacity: .7 }
  ], { duration: 680, easing: "cubic-bezier(.55,0,.7,.2)" }).onfinish = () => clon.remove();
}

// Favoritos: corazón en cada tarjeta y en la página del producto. Se ven con el botón "Favoritos" arriba de los productos.
function avisito(html) {
  let t = $("#avisito");
  if (!t) { t = document.createElement("div"); t.id = "avisito"; t.className = "avisito"; t.setAttribute("role", "status"); document.body.append(t); }
  t.innerHTML = html; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2600);
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-fav]"); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const id = +b.dataset.fav, p = producto(id); if (!p) return;
  const ahora = !FAVS.has(id);
  if (ahora) FAVS.add(id); else FAVS.delete(id);
  escribir("nacireina-favs", [...FAVS]);
  document.querySelectorAll(`[data-fav="${id}"]`).forEach(x => {
    x.setAttribute("aria-pressed", ahora); x.setAttribute("aria-label", `${ahora ? "Sacar de favoritos" : "Guardar en favoritos"}: ${p.nombre}`);
    x.classList.remove("late"); void x.offsetWidth; if (ahora && !SIN_MOVIMIENTO) x.classList.add("late");
  });
  if (ahora) { medir("AddToWishlist", { content_ids: [String(id)], content_name: p.nombre, content_type: "product", value: (rangoDe(p) || {}).min || 0 });
    avisito(`${ICONO.corazon}<span>Guardado en <b>Favoritos</b>. Lo encontrás arriba de los productos.</span>`); }
  if (catActual === "favoritos") pintarCatalogo(); else pintarCats();
}, true);

// "Armá tu combo": con la promo por pares, tres modelos de otras secciones con el precio que quedan llevando 2
function pintarCombo(p) {
  const box = $("#pCombo"); if (!box) return [];
  if (!PACK || p.agotado || !rangoDe(p)) { box.hidden = true; return []; }
  const vistas = new Set([p.cat]), lista = [];
  const candidatos = PRODUCTOS.filter(x => x.id !== p.id && !x.agotado && rangoDe(x)).sort((a, b) => b.id - a.id);
  for (const x of candidatos) { if (lista.length < 3 && !vistas.has(x.cat)) { vistas.add(x.cat); lista.push(x); } }
  for (const x of candidatos) { if (lista.length < 3 && !lista.includes(x) && x.cat !== p.cat) lista.push(x); }
  if (!lista.length) { box.hidden = true; return []; }
  const pct = PACK.porcentaje;
  box.innerHTML = `<p class="combo-tit">${ICONO.regalo} <b>Armá tu combo</b> · llevando ${PACK.pares} pares, ${pct}% OFF en ${PACK.pares === 2 ? "los dos" : "todos"}</p>
    <div class="combo-lista">${lista.map(x => { const r = rangoDe(x); return `<a class="combo-item" href="${linkProd(x)}" data-ruta="p/${x.id}">
      ${img(fotoDe(x), x.nombre)}<span><b>${esc(x.nombre)}</b><span class="combo-precio"><s>${pesos(r.min)}</s> ${r.min !== r.max ? "desde " : ""}<em>${pesos(Math.round(r.min * (100 - pct) / 100))}</em></span></span></a>`; }).join("")}</div>`;
  box.hidden = false;
  return lista.map(x => x.id);
}

// Estrellas que se encienden una por una cuando aparecen en pantalla
const obsEstrellas = !SIN_MOVIMIENTO && "IntersectionObserver" in window
  ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("ver"); obsEstrellas.unobserve(e.target); } }), { threshold: .6 }) : null;
function animarEstrellas(raiz) {
  if (!obsEstrellas) return;
  raiz.querySelectorAll(".estrellas:not(.anim)").forEach(el => { el.classList.add("anim"); obsEstrellas.observe(el); });
}
// Fotos de las opiniones: se abren grandes en el visor
$("#opLista").addEventListener("click", e => { const f = e.target.closest(".op-foto"); if (f) visor.abrir(f.dataset.src, "Foto de una clienta o cliente"); });

// ---------- Encabezado que se esconde al bajar y vuelve al subir ----------
// Reel guardado por el dueño (2026-12-09): en la prueba de Joseph Joseph, la cabecera que vuelve al subir
// dio +6 % de compras. Mientras mira productos no tapa nada; cuando sube para buscar, el menú está ahí.
{
  let y0 = scrollY;
  addEventListener("scroll", () => {
    const y = scrollY, dy = y - y0;
    if (Math.abs(dy) < 8) return;
    document.body.classList.toggle("top-oculto", dy > 0 && y > 200);
    y0 = y;
  }, { passive: true });
}

// ---------- Portada de Nací Reina (2026-12-09, pedido del dueño) ----------
// Reemplaza a la corona 3D y al carrusel de fotos ("es medio invasivo"): título grande, vidriera con los
// 3 modelos más nuevos de la sección de temporada (fotos reales, precio en etiqueta colgada) y una banda quieta con los beneficios.
// Solo en Nací Reina (MARCA.portadaNR); Todo20 sigue con su portada.
function pintarPortadaNR() {
  const sec = document.getElementById("nrPortada");
  if (!sec || !MARCA.portadaNR) return;
  const fotoDe = p => { const c = (p.colores || []).find(c => c.foto && !c.agotado); return c ? c.foto : p.foto; };
  // Los 3 más nuevos con stock de la primera sección de la temporada (productos.js → ordenSecciones);
  // si no llegan a 3, se completa con los más nuevos de las demás
  const elegidos = PRODUCTOS.filter(p => !p.agotado && p.id !== 31 && fotoDe(p) && rangoDe(p))
    .sort((a, b) => (b.cat === ORDEN_SECCIONES[0]) - (a.cat === ORDEN_SECCIONES[0]) || b.id - a.id).slice(0, 3);
  const vid = document.getElementById("nrVidriera");
  vid.querySelectorAll(".nr-par").forEach(n => n.remove());
  vid.insertAdjacentHTML("beforeend", elegidos.map((p, i) => `<a class="nr-par nr-par-${i + 1}" href="${linkProd(p)}" data-ruta="p/${p.id}">
    <span class="nr-foto"><img src="${esc(fotoDe(p))}" alt="${esc(p.nombre)}"${i ? ' loading="lazy"' : ' fetchpriority="high"'}></span>
    <span class="nr-nombre">${esc(p.nombre)}</span>
    <span class="nr-etiqueta">${esc(precioTxt(p))}</span></a>`).join(""));
  const pctTransf = Number((CATALOGO.transferencia || {}).porcentaje) || 0;
  const items = [
    ENVIO.gratisDesde > 0 && `<b>Envío gratis</b> desde ${pesos(ENVIO.gratisDesde)}`,
    PACK && `<b>${PACK.porcentaje}% OFF</b> llevando ${PACK.pares} pares`,
    MONTO_VISIBLE && `<b>${DESCUENTO.porcentaje}% OFF</b> desde ${pesos(DESCUENTO.desde)}`,
    pctTransf > 0 && `<b>${pctTransf}% OFF</b> con transferencia`,
    "Envíos a <b>todo el país</b>"
  ].filter(Boolean);
  document.getElementById("nrBanda").innerHTML = items.map(t => `<span>${t}</span>`).join('<i aria-hidden="true">♛</i>');
  sec.hidden = false;
  document.body.classList.add("con-portada-nr");
}
pintarPortadaNR();
