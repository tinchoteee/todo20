"use strict";
const MARCA = Object.assign({ id: "nacireina", nombre: "Nací Reina", nombreLargo: "Nací Reina Calzados" }, window.MARCA || {});
{ const fuera = new Set(((CATALOGO.excluirEn || {})[MARCA.id] || []).map(Number)); if (fuera.size) CATALOGO.productos = CATALOGO.productos.filter(p => !fuera.has(p.id)); }
// Editor de Nací Reina: stock (talles, colores y modelos agotados), precios y pedidos.

const $ = s => document.querySelector(s);
const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const pesos = n => "$" + Math.round(n).toLocaleString("es-AR");
let extra = { productos: [], colores: {} };   // productos y colores nuevos cargados desde el editor
let PRODUCTOS = CATALOGO.productos.filter(p => !p.oculto);
const armarProductos = () => { PRODUCTOS = aplicarAjustes.unir(CATALOGO.productos, extra).filter(p => !p.oculto); };
// Nombre que se ve en la tienda: el cambiado desde el editor o el de productos.js
const nombreDe = p => { const n = (ajustes.productos[p.id] || {}).nombre; return typeof n === "string" && n.trim() ? n.trim() : p.nombre; };
// Foto de un color: la subida desde el editor (si se cambió) o la de productos.js
const fotoColor = (p, c) => { const f = ((((ajustes.productos[p.id] || {}).colores) || {})[c.id] || {}).foto; return aplicarAjustes.fotoSubida(f) ? f : c.foto || ""; };
const fotoDe = p => { for (const c of p.colores || []) { const f = fotoColor(p, c); if (f) return f; } return p.foto || "img/isotipo.svg"; };
// Miniatura liviana (fotos/mini/*.webp, 160 px) en vez de la foto grande de 1400 px; si falta, usa la grande
const fotoChica = p => { const f = fotoDe(p); return /^fotos\/[^/]+\.(jpe?g|png|webp)$/i.test(f) ? f.replace(/^fotos\/(.+)\.\w+$/, "fotos/mini/$1.webp") : f; };
const imgFicha = p => `<img src="${esc(fotoChica(p))}" data-grande="${esc(fotoDe(p))}" alt="" width="64" height="64" loading="lazy" decoding="async" onerror="if(this.dataset.grande&&this.src.indexOf(this.dataset.grande)<0){this.src=this.dataset.grande}">`;

let permiso = sessionStorage.getItem("nr-permiso") || "";
let guardado = { productos: {} };   // lo que está en la base de datos
let ajustes = { productos: {} };    // lo que se está editando
let pedidos = [];
let paresGuardado = {};             // pares por talle en la base de datos ("id|color|talle" → número)
let pares = {};                     // lo que se está editando (sin clave = no se lleva la cuenta)

async function api(metodo, datos) {
  let r;
  try {
    r = await fetch("/api/admin", {
      method: metodo,
      headers: { "Content-Type": "application/json", ...(permiso ? { Authorization: "Bearer " + permiso } : {}) },
      ...(datos ? { body: JSON.stringify(datos) } : {})
    });
  } catch (e) { throw new Error("Sin conexión. Revisá internet y probá de nuevo."); }
  if (r.status === 404) throw new Error("El editor funciona cuando la página está publicada en Vercel.");
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && permiso) { salir(); throw new Error(d.error || "Tu sesión venció."); }
  if (!r.ok) throw new Error(d.error || "Algo salió mal.");
  return d;
}

// ---------- Login ----------
$("#formLogin").addEventListener("submit", async e => {
  e.preventDefault();
  $("#errorLogin").textContent = "";
  try {
    const d = await api("POST", { accion: "entrar", clave: $("#clave").value });
    permiso = d.permiso; sessionStorage.setItem("nr-permiso", permiso);
    $("#clave").value = "";
    await cargar();
  } catch (err) { $("#errorLogin").textContent = err.message; }
});
function salir() {
  permiso = ""; sessionStorage.removeItem("nr-permiso");
  $("#pantallaEditor").hidden = true; $("#pantallaLogin").hidden = false;
}
$("#salir").addEventListener("click", () => { if (!hayCambios() || confirm("Tenés cambios sin guardar. ¿Salir igual?")) salir(); });

async function cargar() {
  const d = await api("GET");
  guardado = d.ajustes && d.ajustes.productos ? d.ajustes : { productos: {} };
  ajustes = structuredClone(guardado);
  paresGuardado = (d.ajustes && d.ajustes.pares) || {};
  pares = { ...paresGuardado };
  extra = (d.ajustes && d.ajustes.extra) || { productos: [], colores: {} }; armarProductos();
  pedidos = d.pedidos || [];
  $("#pantallaLogin").hidden = true; $("#pantallaEditor").hidden = false;
  pintarStock(); pintarPedidos(); pintarEstado(d.config || {});
  if (!d.config.baseDeDatos) mostrarTab("estado");
}

// ---------- Pestañas ----------
function mostrarTab(t) {
  document.querySelectorAll(".tab").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === t));
  ["stock", "pedidos", "whatsapp", "estado"].forEach(x => { $("#tab-" + x).hidden = x !== t; });
  if (t === "whatsapp") cargarWhatsapp();
  $("#barraGuardar").hidden = t !== "stock" || !hayCambios();
}
document.querySelector(".tabs").addEventListener("click", e => { const b = e.target.closest(".tab"); if (b) mostrarTab(b.dataset.tab); });

// ---------- Stock y precios ----------
const aj = id => (ajustes.productos[id] = ajustes.productos[id] || {});
const ajColor = (id, cid) => { const a = aj(id); a.colores = a.colores || {}; return (a.colores[cid] = a.colores[cid] || {}); };
const clavePar = (id, cid, t) => `${id}|${cid}|${t}`;
// Talles cuyo número de pares cambió (null = se borró el número y deja de llevar la cuenta)
function paresCambiados(id) {
  const out = {};
  for (const k of new Set([...Object.keys(pares), ...Object.keys(paresGuardado)])) {
    if (id != null && !k.startsWith(id + "|")) continue;
    const a = pares[k] ?? null, b = paresGuardado[k] ?? null;
    if (a !== b) out[k] = a;
  }
  return out;
}
const hayCambios = () => JSON.stringify(limpio(ajustes)) !== JSON.stringify(limpio(guardado)) || Object.keys(paresCambiados()).length > 0;
// Productos con pares cambiados, en una sola pasada (antes se recorría todo por cada producto)
function idsParesCambiados() {
  const out = new Set();
  for (const k of new Set([...Object.keys(pares), ...Object.keys(paresGuardado)]))
    if ((pares[k] ?? null) !== (paresGuardado[k] ?? null)) out.add(+k.slice(0, k.indexOf("|")));
  return out;
}
const ajusteCambiado = id => JSON.stringify(limpio({ productos: { [id]: ajustes.productos[id] } })) !== JSON.stringify(limpio({ productos: { [id]: guardado.productos[id] } }));
const cambiado = (id, conPares) => ajusteCambiado(id) || (conPares || idsParesCambiados()).has(id);

// Saca lo vacío para poder comparar
function limpio(a) {
  const out = {};
  for (const [id, p] of Object.entries((a && a.productos) || {})) {
    if (!p) continue;
    const r = {};
    if (typeof p.nombre === "string" && p.nombre.trim()) r.nombre = p.nombre.trim();
    if (p.precio > 0) r.precio = Math.round(p.precio);
    if (p.agotado) r.agotado = true;
    if (p.eliminado) r.eliminado = true;
    const cols = {};
    for (const [cid, c] of Object.entries(p.colores || {})) {
      const rc = {};
      if (c.precio > 0) rc.precio = Math.round(c.precio);
      if (c.agotado) rc.agotado = true;
      if (c.eliminado) rc.eliminado = true;
      if (aplicarAjustes.fotoSubida(c.foto)) rc.foto = c.foto;
      if (c.sinTalle && c.sinTalle.length) rc.sinTalle = [...c.sinTalle].sort((x, y) => x - y);
      if (Object.keys(rc).length) cols[cid] = rc;
    }
    if (Object.keys(cols).length) r.colores = cols;
    if (Object.keys(r).length) out[id] = r;
  }
  return { productos: out };
}

function ficha(p, cp) {
  const a = ajustes.productos[p.id] || {};
  // Sacado de la tienda: ficha chiquita con el botón para volver a mostrarlo
  if (a.eliminado) return `<article class="ficha eliminada" data-id="${p.id}">
    <div class="ficha-h">${imgFicha(p)}<div><b>${esc(nombreDe(p))}</b><small>No se ve en la tienda</small></div></div>
    <button class="btn btn-borde" data-restaurar>↩ Volver a mostrar en la tienda</button>
  </article>`;
  const precio = a.precio > 0 ? a.precio : p.precio;
  const fueraColor = c => Boolean(((a.colores || {})[c.id] || {}).eliminado);
  const coloresSacados = (p.colores || []).filter(fueraColor);
  return `<article class="ficha${a.agotado ? " off" : ""}${cambiado(p.id, cp) ? " cambiada" : ""}" data-id="${p.id}">
    <div class="ficha-h">${imgFicha(p)}<div><b>${esc(nombreDe(p))}</b><small>${esc(p.cat)}${p.nuevoEditor ? ` · <span class="tag-nuevo">cargado desde el editor</span>` : ""}</small></div>
      <button class="sacar" data-eliminar aria-label="Sacar ${esc(nombreDe(p))} de la tienda" title="Sacar de la tienda">🗑</button></div>
    <label class="fila-nombre"><span style="font-weight:600">Nombre</span>
      <input class="in" data-nombre value="${esc(nombreDe(p))}" maxlength="120" aria-label="Nombre de ${esc(nombreDe(p))}">
      ${a.nombre ? `<small class="nombre-orig">Antes: ${esc(p.nombre)} · <button type="button" class="btn-mini" data-nombre-orig>↩ Volver al nombre de antes</button></small>` : ""}</label>
    <label class="fila-precio"><span style="font-weight:600">Precio $</span>
      <input class="in" inputmode="numeric" data-precio value="${precio > 0 ? precio : ""}" placeholder="Consultar" aria-label="Precio de ${esc(nombreDe(p))}"></label>
    <label class="interruptor">Modelo agotado <input type="checkbox" class="sw" data-agotado${a.agotado ? " checked" : ""}></label>
    ${(p.colores || []).filter(c => !fueraColor(c)).map(c => { const ac = (a.colores || {})[c.id] || {}; const sin = ac.sinTalle || [];
      const precioColor = ac.precio > 0 ? ac.precio : c.precio > 0 ? c.precio : ""; return `
      <div class="color-box${ac.agotado ? " off" : ""}" data-cid="${esc(c.id)}">
        <label class="interruptor"><span class="color-nom"><i style="--sw:${esc(c.hex)}"></i>${esc(c.nombre)}</span>
          <span style="display:flex;align-items:center;gap:8px;font-weight:500;font-size:14px">Color agotado <input type="checkbox" class="sw" data-color-agotado${ac.agotado ? " checked" : ""}>
          <button type="button" class="sacar-color" data-eliminar-color aria-label="Sacar el color ${esc(c.nombre)} de la tienda" title="Sacar este color">🗑</button></span></label>
        <div class="fila-foto"><img src="${esc(fotoColor(p, c) || "img/isotipo.svg")}" alt="" width="56" height="56" loading="lazy" decoding="async">
          <button type="button" class="btn-mini" data-cambiar-foto>📷 Cambiar foto</button>
          ${ac.foto ? `<button type="button" class="btn-mini" data-foto-antes>↩ Volver a la foto de antes</button>` : ""}</div>
        <label class="fila-precio" style="font-size:14px"><span>Precio de este color $</span>
          <input class="in" inputmode="numeric" data-precio-color value="${precioColor}" placeholder="igual al modelo" aria-label="Precio de ${esc(nombreDe(p))} en ${esc(c.nombre)}" style="padding:8px 10px"></label>
        <div class="chips">${p.talles.map(t => { const n = pares[clavePar(p.id, c.id, t)]; const hay = !sin.includes(t) && !(n != null && n <= 0);
          return `<div class="talle-box"><button class="chip" data-talle="${t}" aria-pressed="${hay}" aria-label="Talle ${t} ${hay ? "disponible" : "agotado"}">${t}</button>
            <input class="pares" inputmode="numeric" data-pares="${t}" value="${n != null ? n : ""}" placeholder="–" aria-label="Pares del talle ${t} en ${esc(c.nombre)}"></div>`; }).join("")}</div>
      </div>`; }).join("")}
    <button type="button" class="btn btn-borde agregar-color" data-agregar-color>+ Agregar otro color de este modelo</button>
    ${coloresSacados.length ? `<div class="colores-sacados"><span>Colores sacados:</span>${coloresSacados.map(c => `<button type="button" class="btn-mini" data-restaurar-color="${esc(c.id)}">↩ ${esc(c.nombre)}</button>`).join("")}</div>` : ""}
  </article>`;
}
function pintarStock() {
  const cp = idsParesCambiados();
  const q = $("#buscar").value.trim().toLowerCase();
  const lista = PRODUCTOS.filter(p => !q || nombreDe(p).toLowerCase().includes(q) || p.nombre.toLowerCase().includes(q) || p.cat.includes(q));
  const fuera = p => Boolean((ajustes.productos[p.id] || {}).eliminado);
  const sacados = lista.filter(fuera);
  const f = p => ficha(p, cp);
  $("#listaProd").innerHTML = (lista.filter(p => !fuera(p)).map(f).join("")
    + (sacados.length ? `<h3 class="titulo-sacados">Sacados de la tienda (${sacados.length})</h3>` + sacados.map(f).join("") : ""))
    || `<p class="ayuda">No hay productos con “${esc(q)}”.</p>`;
  actualizarBarra();
}
function repintarFicha(id) {
  const vieja = document.querySelector(`.ficha[data-id="${id}"]`);
  const t = document.createElement("div"); t.innerHTML = ficha(PRODUCTOS.find(p => p.id === id));
  vieja.replaceWith(t.firstElementChild);
  actualizarBarra();
}
function actualizarBarra() {
  const cp = idsParesCambiados();
  const n = PRODUCTOS.filter(p => cambiado(p.id, cp)).length;
  $("#barraGuardar").hidden = !n || $("#tab-stock").hidden;
  $("#txtCambios").textContent = n === 1 ? "1 producto con cambios" : `${n} productos con cambios`;
}
let esperaBuscar;
$("#buscar").addEventListener("input", () => { clearTimeout(esperaBuscar); esperaBuscar = setTimeout(pintarStock, 150); });

// Sacar un producto de la tienda (o volver a mostrarlo): se guarda en el momento
$("#listaProd").addEventListener("click", async e => {
  const b = e.target.closest("[data-eliminar], [data-restaurar]"); if (!b) return;
  const id = +b.closest(".ficha").dataset.id, p = PRODUCTOS.find(x => x.id === id);
  const sacar = b.matches("[data-eliminar]");
  if (sacar && !confirm(`¿Sacar “${nombreDe(p)}” de la tienda ${MARCA.nombre}?\n\nDeja de verse y nadie lo puede comprar. Lo podés volver a mostrar cuando quieras desde abajo de todo de esta lista.`)) return;
  aj(id).eliminado = sacar || undefined;
  await guardarTodo(sacar ? `✓ “${nombreDe(p)}” ya no se ve en la tienda.` : `✓ “${nombreDe(p)}” se ve de nuevo en la tienda.`);
});
// Sacar un color (variante) de la tienda, o volver a mostrarlo. Se guarda en el momento, como el tachito del modelo.
$("#listaProd").addEventListener("click", async e => {
  const b = e.target.closest("[data-eliminar-color], [data-restaurar-color]"); if (!b) return;
  const id = +b.closest(".ficha").dataset.id, p = PRODUCTOS.find(x => x.id === id);
  if (b.matches("[data-restaurar-color]")) {
    const c = p.colores.find(x => x.id === b.dataset.restaurarColor);
    ajColor(id, c.id).eliminado = undefined;
    return guardarTodo(`✓ “${nombreDe(p)}” en ${c.nombre} se ve de nuevo en la tienda.`);
  }
  const c = p.colores.find(x => x.id === b.closest(".color-box").dataset.cid);
  const quedan = p.colores.filter(x => !(((aj(id).colores || {})[x.id] || {}).eliminado)).length;
  if (quedan <= 1) return alert(`${c.nombre} es el único color que queda de “${nombreDe(p)}”.\n\nSi querés sacar el modelo entero, usá el tachito grande de arriba.`);
  if (!confirm(`¿Sacar el color ${c.nombre} de “${nombreDe(p)}”?\n\nEse color deja de verse y nadie lo puede comprar. Los otros colores siguen igual. Lo podés volver a mostrar desde abajo de esta misma ficha.`)) return;
  ajColor(id, c.id).eliminado = true;
  await guardarTodo(`✓ Se sacó el color ${c.nombre} de “${nombreDe(p)}”.`);
});
// Volver al nombre de antes (el de productos.js)
$("#listaProd").addEventListener("click", e => {
  const b = e.target.closest("[data-nombre-orig]"); if (!b) return;
  e.preventDefault();
  const id = +b.closest(".ficha").dataset.id;
  aj(id).nombre = undefined;
  repintarFicha(id);
});
$("#listaProd").addEventListener("click", e => {
  const chip = e.target.closest(".chip"); if (!chip) return;
  const id = +chip.closest(".ficha").dataset.id, cid = chip.closest(".color-box").dataset.cid, t = +chip.dataset.talle;
  // Si ese talle lleva la cuenta de pares: con pares, un toque lo pasa a 0 (agotado);
  // en 0, se escribe en el cuadradito cuántos pares entraron
  const kp = clavePar(id, cid, t);
  if (pares[kp] != null) {
    if (pares[kp] > 0) { pares[kp] = 0; repintarFicha(id); }
    else { chip.nextElementSibling.focus(); chip.nextElementSibling.select(); }
    return;
  }
  const c = ajColor(id, cid);
  const sin = new Set(c.sinTalle || []);
  sin.has(t) ? sin.delete(t) : sin.add(t);
  c.sinTalle = [...sin];
  repintarFicha(id);
});
// Pares por talle: se actualiza mientras escribe, sin redibujar (para poder pasar de un cuadradito al otro)
$("#listaProd").addEventListener("input", e => {
  const inp = e.target.closest("[data-pares]"); if (!inp) return;
  const f = inp.closest(".ficha"), id = +f.dataset.id, cid = inp.closest(".color-box").dataset.cid, t = +inp.dataset.pares;
  const v = inp.value.replace(/\D/g, "").slice(0, 4);
  if (inp.value !== v) inp.value = v;
  const k = clavePar(id, cid, t);
  if (v === "") delete pares[k]; else pares[k] = parseInt(v, 10);
  const sin = (((ajustes.productos[id] || {}).colores || {})[cid] || {}).sinTalle || [];
  const hay = !sin.includes(t) && !(pares[k] != null && pares[k] <= 0);
  const chip = inp.previousElementSibling;
  chip.setAttribute("aria-pressed", hay); chip.setAttribute("aria-label", `Talle ${t} ${hay ? "disponible" : "agotado"}`);
  f.classList.toggle("cambiada", cambiado(id));
  actualizarBarra();
});
$("#listaProd").addEventListener("change", e => {
  if (e.target.matches("[data-pares]")) return;
  const f = e.target.closest(".ficha"); if (!f) return;
  const id = +f.dataset.id;
  if (e.target.matches("[data-nombre]")) {
    const v = e.target.value.replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
    const base = PRODUCTOS.find(p => p.id === id).nombre;
    aj(id).nombre = v && v !== base ? v : undefined;   // vacío = vuelve al nombre de siempre
  } else if (e.target.matches("[data-agotado]")) aj(id).agotado = e.target.checked;
  else if (e.target.matches("[data-color-agotado]")) ajColor(id, e.target.closest(".color-box").dataset.cid).agotado = e.target.checked;
  else if (e.target.matches("[data-precio]")) {
    const v = parseInt(e.target.value.replace(/\D/g, ""), 10) || 0;
    const base = PRODUCTOS.find(p => p.id === id).precio;
    aj(id).precio = v > 0 && v !== base ? v : undefined;
  } else if (e.target.matches("[data-precio-color]")) {
    const cid = e.target.closest(".color-box").dataset.cid;
    const v = parseInt(e.target.value.replace(/\D/g, ""), 10) || 0;
    const base = (PRODUCTOS.find(p => p.id === id).colores.find(c => c.id === cid) || {}).precio;
    ajColor(id, cid).precio = v > 0 && v !== base ? v : undefined;
  } else return;
  repintarFicha(id);
});

$("#descartar").addEventListener("click", () => { ajustes = structuredClone(guardado); pares = { ...paresGuardado }; pintarStock(); });
async function guardarTodo(aviso = "✓ Guardado. La tienda ya muestra los cambios.") {
  const b = $("#guardar"); b.disabled = true; b.textContent = "Guardando…";
  try {
    const d = await api("POST", { accion: "guardar", ajustes: limpio(ajustes), pares: paresCambiados() });
    guardado = d.ajustes; ajustes = structuredClone(guardado);
    paresGuardado = d.pares || {}; pares = { ...paresGuardado };
    pintarStock();
    avisar(aviso);
  } catch (err) { alert(err.message); ajustes = structuredClone(guardado); pintarStock(); }
  b.disabled = false; b.textContent = "Guardar";
}
$("#guardar").addEventListener("click", () => guardarTodo());
window.addEventListener("beforeunload", e => { if (hayCambios()) { e.preventDefault(); e.returnValue = ""; } });

function avisar(texto) {
  const d = document.createElement("div");
  d.textContent = texto;
  d.setAttribute("role", "status");
  d.style.cssText = "position:fixed;left:50%;top:76px;transform:translateX(-50%);background:var(--ok);color:#fff;padding:10px 16px;border-radius:99px;font-weight:700;z-index:50;box-shadow:0 6px 18px rgba(0,0,0,.2)";
  document.body.appendChild(d); setTimeout(() => d.remove(), 2600);
}

// ---------- Fotos, colores y productos nuevos ----------
// Las fotos se achican en la compu/celu antes de subirlas: cuadradas de 1400 × 1400, como las de la tienda.
//   "recortar": llena el cuadrado (se recortan los bordes que sobran)
//   "entera": entra entera y lo que falta se completa con el fondo rosado de estudio
//   "ia": la IA recorta el calzado y lo pone sobre el fondo de estudio (fondo-ia.js, corre en el navegador)
const FONDO_ESTUDIO = "#F0EAEC";
async function abrirImagen(archivo) {
  try { return await createImageBitmap(archivo, { imageOrientation: "from-image" }); }
  catch (e) {
    try { return await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = URL.createObjectURL(archivo); }); }
    catch (e2) { throw new Error("Esa foto no se pudo abrir. Probá con una foto JPG o PNG (las de iPhone en formato HEIC a veces no abren: mandátela por WhatsApp a la compu y probá de nuevo)."); }
  }
}
const moduloFondo = () => import("./fondo-ia.js?v=2");
async function prepararFoto(archivo, modo, progreso = () => {}) {
  const img = await abrirImagen(archivo);
  const L = 1400, cv = document.createElement("canvas"); cv.width = cv.height = L;
  const g = cv.getContext("2d"), w = img.width, h = img.height;
  if (modo === "ia") {
    const ia = await moduloFondo();
    // Ya viene recortada (iPhone: mantener apretado el calzado → Copiar): solo se pone sobre el fondo de estudio
    const lista = ia.tieneTransparencia(img) ? ia.ponerEnEstudio(img, L) : await ia.cambiarFondo(img, progreso, L);
    g.drawImage(lista, 0, 0);
    return cv.toDataURL("image/jpeg", 0.88);
  }
  g.fillStyle = FONDO_ESTUDIO; g.fillRect(0, 0, L, L);
  const k = modo === "entera" ? Math.min(L / w, L / h) * 0.94 : Math.max(L / w, L / h);
  g.imageSmoothingQuality = "high";
  g.drawImage(img, (L - w * k) / 2, (L - h * k) / 2, w * k, h * k);
  let q = 0.86, url = cv.toDataURL("image/jpeg", q);
  while (url.length > 1500000 && q > 0.5) { q -= 0.08; url = cv.toDataURL("image/jpeg", q); }
  return url;
}
const subirFoto = async dataUrl => (await api("POST", { accion: "foto", imagen: dataUrl })).foto;

// Colores con nombre conocido → color de la bolita (se puede cambiar a mano)
const HEX = { negro: "#1C1C1C", blanco: "#F4F1EC", suela: "#B8743E", camel: "#B07A4E", chocolate: "#4A3328", marron: "#5A3A26", habano: "#8A5A35",
  beige: "#D8C3A5", crudo: "#E8E3DA", nude: "#E3C1A8", plata: "#C9CCD1", plateado: "#C9CCD1", oro: "#C9A45C", dorado: "#C9A45C", rojo: "#B3262E",
  bordo: "#7A1F2B", rosa: "#E8A0B4", fucsia: "#E0157F", gris: "#9A9A9A", azul: "#2F4E8C", jean: "#4A6E9A", verde: "#4F7A4A", bison: "#8C7766",
  violeta: "#5B3A75", naranja: "#E07A2E", amarillo: "#E8C547", celeste: "#9CC3E6", topo: "#9C8D78", vison: "#A8927E", leopardo: "#B07A3C", animal: "#B07A3C" };
const sinAcento = t => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const hexDe = nombre => { const n = sinAcento(nombre); const k = Object.keys(HEX).find(x => n.split(/\s+/).includes(x)) || Object.keys(HEX).find(x => n.includes(x)); return k ? HEX[k] : "#1C1C1C"; };
const SECCIONES = [["botas", "Botas"], ["borcegos", "Borcegos"], ["chavitos", "Chavitos"], ["zapatos", "Zapatos"], ["zapatillas", "Zapatillas"], ["sandalias", "Sandalias"], ["suecos", "Suecos"]];
const precioWeb = local => Math.round(local * 1.1 / 100) * 100;   // regla del local: en la web, 10% más
const numero = v => parseInt(String(v || "").replace(/\D/g, ""), 10) || 0;

// Arma la vista previa de un color con el modo elegido. La de IA se guarda para no repetirla al ir y volver.
async function actualizarVista(c) {
  if (c.modo === "ia" && c.vistaIA) { c.vista = c.vistaIA; return; }
  if (c.modo === "ia" && !c.recortada && ES_CELU) { c.pasosCelu = true; return; }   // en el celu no se corre la IA: se muestran los pasos
  const f = form, ok = $("#dlgOk"), i = f.colores.indexOf(c);
  const estado = txt => { const e = document.querySelector(`#dlg .f-foto[data-k="${i}"] .f-ia-estado`); if (e) e.textContent = txt; };
  f.ocupado = true; ok.disabled = true;
  dlg.querySelectorAll(`.f-foto[data-k="${i}"] input`).forEach(x => { x.disabled = true; });
  if (c.modo === "ia") estado("Preparando la IA…");
  try {
    let aviso;
    c.vista = await prepararFoto(c.archivo, c.modo, txt => {
      estado(txt); clearTimeout(aviso);
      if (/recortando/.test(txt)) aviso = setTimeout(() => estado(txt + " En compus sin placa de video puede tardar unos minutos: no cierres esta ventana."), 8000);
    });
    clearTimeout(aviso);
    if (c.modo === "ia") c.vistaIA = c.vista;
  } finally { f.ocupado = false; ok.disabled = false; }
}

// ¿Celular o tablet? (ahí la IA no entra en memoria: se usa el recorte del propio teléfono)
const ES_CELU = (navigator.userAgentData && navigator.userAgentData.mobile) || /iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

// Foto elegida o pegada. Si ya viene recortada (fondo transparente), va directo al fondo de estudio.
async function usarArchivo(c, archivo) {
  c.archivo = archivo; c.vistaIA = ""; c.pasosCelu = false; c.recortada = false;
  try {
    const ia = await moduloFondo();
    c.recortada = ia.tieneTransparencia(await abrirImagen(archivo));
    if (c.recortada) c.modo = "ia";
    else if (c.modo === "ia" && ES_CELU) c.modo = "recortar";
    await actualizarVista(c); $("#fError").textContent = "";
  } catch (err) { c.archivo = null; c.vista = ""; pintarForm(); $("#fError").textContent = err.message; return; }
  pintarForm();
}
// Pegar el calzado que se copió en Fotos del iPhone (o cualquier imagen copiada)
async function pegarImagen(c) {
  try {
    if (!navigator.clipboard || !navigator.clipboard.read) throw 0;
    for (const item of await navigator.clipboard.read()) {
      const tipo = item.types.find(x => x.startsWith("image/"));
      if (tipo) { const b = await item.getType(tipo); return usarArchivo(c, new File([b], "pegada.png", { type: tipo })); }
    }
    $("#fError").textContent = "No hay ninguna foto copiada. En Fotos, mantené apretado el calzado hasta que brille el borde y tocá “Copiar”.";
  } catch (e) { $("#fError").textContent = "No pude leer lo copiado. Probá de nuevo y, si aparece el botoncito “Pegar”, tocalo."; }
}
document.addEventListener("paste", e => {
  if (!form || !dlg.open) return;
  const f = [...(e.clipboardData && e.clipboardData.files || [])].find(x => x.type.startsWith("image/"));
  if (!f) return;
  e.preventDefault();
  const k = document.activeElement && document.activeElement.closest(".f-foto");
  usarArchivo(form.colores[k ? +k.dataset.k : 0] || form.colores[0], f);
});

// Estado del formulario abierto
let form = null;   // { modo: "producto" | "color" | "foto", id, cid, colores: [{ nombre, hex, archivo, modo, vista, pares: {} }], ... }
const dlg = $("#dlg");
const nuevoColorForm = talles => ({ nombre: "", hex: "#1C1C1C", hexAMano: false, archivo: null, modo: "recortar", vista: "", pares: Object.fromEntries(talles.map(t => [t, "1"])) });
const tallesForm = () => { const out = []; for (let t = form.desde; t <= form.hasta; t++) out.push(t); return out; };

function bloqueColor(c, i, talles, conQuitar) {
  return `<fieldset class="f-color" data-i="${i}">
    <legend>${form.modo === "producto" ? `Color ${i + 1}` : "Color nuevo"}</legend>
    ${conQuitar ? `<button type="button" class="btn-mini f-quitar" data-quitar-color>Quitar este color</button>` : ""}
    <div class="f-fila"><label class="f-campo" style="flex:1">Nombre del color<input class="in" data-c="nombre" value="${esc(c.nombre)}" placeholder="Ej: Negro, Suela, Oro" maxlength="60"></label>
      <label class="f-campo">Bolita<input type="color" data-c="hex" value="${esc(c.hex)}" class="f-hex"></label></div>
    ${bloqueFoto(c)}
    <div class="f-campo">Pares por talle <small>(0 = no hay; vacío = no llevar la cuenta)</small>
      <div class="chips">${talles.map(t => `<label class="talle-box"><span class="chip" aria-hidden="true">${t}</span>
        <input class="pares" inputmode="numeric" data-par="${t}" value="${esc(c.pares[t] ?? "")}" placeholder="–" aria-label="Pares del talle ${t}"></label>`).join("")}</div></div>
  </fieldset>`;
}
const PASOS_IPHONE = `<ol class="f-pasos">
    <li>Abrí la foto en la app <b>Fotos</b>.</li>
    <li>Mantené apretado el dedo sobre el calzado hasta que su borde brille.</li>
    <li>Tocá <b>“Copiar”</b>.</li>
    <li>Volvé acá y tocá <b>“📋 Pegar el calzado copiado”</b>.</li></ol>
    <small class="ayuda">El iPhone separa el calzado del fondo sin tocarlo, y acá lo pongo sobre el fondo rosado de estudio.</small>`;
function bloqueFoto(c) {
  const i = form.colores.indexOf(c), n = `modo${i}`;
  const ayudaIA = c.recortada ? "Listo: solo se cambió el fondo. Revisá que el calzado esté entero (la suela, el taco, las tiras)."
    : "Revisá que la IA no se haya comido ninguna parte del calzado (la suela, el taco, una tira). Si pasó, elegí otra opción o sacá otra foto.";
  return `<div class="f-foto" data-k="${i}">
    <div class="f-vista">${c.vista ? `<img src="${c.vista}" alt="Así se va a ver">` : `<span>Sin foto</span>`}</div>
    <div class="f-foto-acc">
      <label class="btn btn-borde f-elegir">📷 ${c.vista ? "Elegir otra foto" : "Elegir foto"}<input type="file" accept="image/*" data-archivo hidden></label>
      <button type="button" class="btn btn-borde f-elegir" data-pegar>📋 Pegar el calzado copiado</button>
      ${c.vista ? `<div class="f-modos" role="radiogroup" aria-label="Cómo acomodar la foto">
        <label><input type="radio" name="${n}" data-modo="recortar"${c.modo === "recortar" ? " checked" : ""}> Llenar el cuadrado</label>
        <label><input type="radio" name="${n}" data-modo="entera"${c.modo === "entera" ? " checked" : ""}> Que entre entera</label>
        <label><input type="radio" name="${n}" data-modo="ia"${c.modo === "ia" ? " checked" : ""}> ✨ Cambiar solo el fondo (fondo rosado de estudio)</label></div>
        ${c.pasosCelu ? `<div class="f-celu"><b>Para cambiar el fondo desde el celular:</b>${PASOS_IPHONE}</div>`
          : `<small class="ayuda f-ia-estado" aria-live="polite">${c.modo === "ia" ? ayudaIA : "Así se va a ver en la tienda. Si se corta el calzado, elegí “Que entre entera”."}</small>`}`
        : `<small class="ayuda">Sacala con buena luz y el calzado en el centro. ${ES_CELU ? "Para que quede con el fondo rosado de estudio: en Fotos mantené apretado el calzado, tocá “Copiar” y acá tocá “📋 Pegar el calzado copiado”." : "Mejor sobre un fondo liso."}</small>`}
    </div></div>`;
}
function pintarForm() {
  const f = form, talles = f.modo === "producto" ? tallesForm() : f.talles;
  let html = "";
  if (f.modo === "producto") {
    const opt = (a, b, sel) => { let o = ""; for (let t = a; t <= b; t++) o += `<option${t === sel ? " selected" : ""}>${t}</option>`; return o; };
    html = `<h2 id="dlgTitulo">Agregar producto nuevo</h2>
      <p class="ayuda">Si es un modelo que ya está en la tienda pero en otro color, no lo cargues acá: buscalo en la lista y tocá “+ Agregar otro color de este modelo”.</p>
      <label class="f-campo">Nombre<input class="in" id="fNombre" value="${esc(f.nombre)}" placeholder="Ej: Sandalias Bali" maxlength="120"></label>
      <div class="f-fila"><label class="f-campo" style="flex:1">Sección<select class="in" id="fCat">${SECCIONES.map(([v, n]) => `<option value="${v}"${v === f.cat ? " selected" : ""}>${n}</option>`).join("")}</select></label>
        ${f.cat === "botas" ? `<label class="f-check"><input type="checkbox" id="fBotaAlta"${f.botaAlta ? " checked" : ""}> Es de caña alta (va en caja grande)</label>` : ""}</div>
      <label class="f-campo">Descripción <small>(opcional: material, taco, hebillas…)</small><textarea class="in" id="fDesc" rows="2" maxlength="400" placeholder="Ej: De cuero, tiras cruzadas, hebilla al tobillo y taco bajo.">${esc(f.desc)}</textarea></label>
      <div class="f-fila"><label class="f-campo">Precio en el local $<input class="in" id="fLocal" inputmode="numeric" value="${f.local || ""}" placeholder="25000"></label>
        <label class="f-campo">Precio en la web $<input class="in" id="fWeb" inputmode="numeric" value="${f.web || ""}" placeholder="27500"></label></div>
      <small class="ayuda" style="margin-top:-6px">La web se calcula sola: precio del local + 10%. Si querés otro, cambialo a mano.</small>
      <div class="f-fila"><label class="f-campo">Talles desde<select class="in" id="fDesde">${opt(17, 50, f.desde)}</select></label>
        <label class="f-campo">hasta<select class="in" id="fHasta">${opt(17, 50, f.hasta)}</select></label></div>
      ${f.colores.map((c, i) => bloqueColor(c, i, talles, f.colores.length > 1)).join("")}
      <button type="button" class="btn btn-borde" data-mas-color>+ Otro color</button>`;
  } else if (f.modo === "color") {
    html = `<h2 id="dlgTitulo">Otro color de “${esc(f.nombreProducto)}”</h2>
      <p class="ayuda">Mismo precio y talles que el modelo (después podés poner un precio distinto para este color en su ficha).</p>
      ${bloqueColor(f.colores[0], 0, talles, false)}`;
  } else {
    html = `<h2 id="dlgTitulo">Cambiar foto</h2><p class="ayuda">${esc(f.nombreProducto)} · ${esc(f.nombreColor)}</p>${bloqueFoto(f.colores[0])}`;
  }
  $("#dlgCuerpo").innerHTML = html + `<p class="aviso-error" id="fError" aria-live="polite"></p>`;
  $("#dlgOk").textContent = f.modo === "producto" ? "Publicar producto" : f.modo === "color" ? "Agregar color" : "Guardar foto";
}
function abrirForm(datos) { form = datos; $("#dlgOk").disabled = false; pintarForm(); dlg.showModal(); dlg.querySelector(".dlg-cuerpo").scrollTop = 0; }
function cerrarForm() { dlg.close(); form = null; }

$("#nuevoProducto").addEventListener("click", () => abrirForm({ modo: "producto", nombre: "", cat: "sandalias", desc: "", local: 0, web: 0, desde: 35, hasta: 40, botaAlta: false, colores: [nuevoColorForm([35, 36, 37, 38, 39, 40])] }));
$("#listaProd").addEventListener("click", e => {
  const b = e.target.closest("[data-agregar-color], [data-cambiar-foto], [data-foto-antes]"); if (!b) return;
  const id = +b.closest(".ficha").dataset.id, p = PRODUCTOS.find(x => x.id === id);
  if (b.matches("[data-agregar-color]")) return abrirForm({ modo: "color", id, nombreProducto: nombreDe(p), talles: p.talles, colores: [nuevoColorForm(p.talles)] });
  const cid = b.closest(".color-box").dataset.cid, c = p.colores.find(x => x.id === cid);
  if (b.matches("[data-foto-antes]")) {
    if (!confirm(`¿Volver a la foto de antes de ${nombreDe(p)} en ${c.nombre}?`)) return;
    ajColor(id, cid).foto = undefined;
    return guardarTodo("✓ Volvió la foto de antes.");
  }
  abrirForm({ modo: "foto", id, cid, nombreProducto: nombreDe(p), nombreColor: c.nombre, colores: [nuevoColorForm([])] });
});

// Lo que se escribe en el formulario se guarda en "form" sin redibujar (para no perder el lugar)
dlg.addEventListener("input", e => {
  if (!form) return;
  const t = e.target, fs = t.closest(".f-color"), c = fs ? form.colores[+fs.dataset.i] : null;
  if (t.id === "fNombre") form.nombre = t.value;
  else if (t.id === "fDesc") form.desc = t.value;
  else if (t.id === "fLocal") { form.local = numero(t.value); form.web = form.local ? precioWeb(form.local) : 0; $("#fWeb").value = form.web || ""; }
  else if (t.id === "fWeb") form.web = numero(t.value);
  else if (c && t.dataset.c === "nombre") { c.nombre = t.value; if (!c.hexAMano) { c.hex = hexDe(t.value); fs.querySelector("[data-c=hex]").value = c.hex; } }
  else if (c && t.dataset.c === "hex") { c.hex = t.value; c.hexAMano = true; }
  else if (c && t.dataset.par) { const v = t.value.replace(/\D/g, "").slice(0, 4); if (t.value !== v) t.value = v; c.pares[t.dataset.par] = v; }
});
dlg.addEventListener("change", async e => {
  if (!form) return;
  const t = e.target, fs = t.closest(".f-color"), c = form.colores[fs ? +fs.dataset.i : 0];
  if (t.id === "fCat") { form.cat = t.value; return pintarForm(); }
  if (t.id === "fBotaAlta") { form.botaAlta = t.checked; return; }
  if (t.id === "fDesde" || t.id === "fHasta") {
    form[t.id === "fDesde" ? "desde" : "hasta"] = +t.value;
    if (form.desde > form.hasta) [form.desde, form.hasta] = [form.hasta, form.desde];
    for (const col of form.colores) for (const x of tallesForm()) if (!(x in col.pares)) col.pares[x] = "1";
    return pintarForm();
  }
  if (t.matches("[data-archivo]") && t.files[0]) return usarArchivo(c, t.files[0]);
  if (t.matches("[data-modo]")) {
    const antes = c.modo; c.modo = t.dataset.modo; c.pasosCelu = false;
    try { await actualizarVista(c); }
    catch (err) { c.modo = antes; pintarForm(); $("#fError").textContent = err.message; return; }
    return pintarForm();
  }
});
dlg.addEventListener("click", e => {
  if (!form) return;
  const pg = e.target.closest("[data-pegar]");
  if (pg) { const k = pg.closest(".f-foto"); return pegarImagen(form.colores[k ? +k.dataset.k : 0]); }
  if (e.target.closest("[data-mas-color]")) { form.colores.push(nuevoColorForm(tallesForm())); pintarForm(); dlg.querySelector(".f-color:last-of-type").scrollIntoView({ behavior: "smooth" }); return; }
  const q = e.target.closest("[data-quitar-color]");
  if (q) { form.colores.splice(+q.closest(".f-color").dataset.i, 1); pintarForm(); }
});
$("#dlgCancelar").addEventListener("click", () => { if (!form || form.ocupado) return; if (form.colores.some(c => c.vista) && !confirm("¿Cerrar sin guardar?")) return; cerrarForm(); });
dlg.addEventListener("cancel", e => { e.preventDefault(); $("#dlgCancelar").click(); });

// Después de agregar algo, se toma lo nuevo de la base de datos sin perder lo que se estaba editando
function tomarDelServidor(aj) {
  const cambios = paresCambiados();
  extra = aj.extra || extra; armarProductos();
  paresGuardado = aj.pares || paresGuardado; pares = { ...paresGuardado };
  for (const [k, v] of Object.entries(cambios)) { if (v == null) delete pares[k]; else pares[k] = v; }
}
$("#dlgOk").addEventListener("click", async () => {
  const f = form; if (!f || f.ocupado) return;
  const error = m => { $("#fError").textContent = m; };
  const talles = f.modo === "producto" ? tallesForm() : f.talles || [];
  // Revisión antes de subir nada
  if (f.modo === "producto") {
    if (!f.nombre.trim()) return error("Poné el nombre del producto.");
    if (!f.web) return error("Poné el precio.");
  }
  for (const [i, c] of f.colores.entries()) {
    const quien = f.modo === "producto" && f.colores.length > 1 ? ` (color ${i + 1})` : "";
    if (f.modo !== "foto" && !c.nombre.trim()) return error("Poné el nombre del color" + quien + ".");
    if (!c.vista) return error("Elegí la foto" + quien + ".");
  }
  const ok = $("#dlgOk"); f.ocupado = true; ok.disabled = true;
  try {
    const fotos = [];
    for (const [i, c] of f.colores.entries()) { ok.textContent = f.colores.length > 1 ? `Subiendo foto ${i + 1} de ${f.colores.length}…` : "Subiendo foto…"; fotos.push(await subirFoto(c.vista)); }
    ok.textContent = "Guardando…";
    const color = (c, i) => ({ nombre: c.nombre.trim(), hex: c.hex, foto: fotos[i], pares: Object.fromEntries(talles.map(t => [t, c.pares[t] ?? ""])) });
    if (f.modo === "foto") {
      ajColor(f.id, f.cid).foto = fotos[0];
      cerrarForm();
      return guardarTodo("✓ Foto cambiada. Ya se ve en la tienda.");
    }
    if (f.modo === "color") {
      const d = await api("POST", { accion: "nuevo-color", id: f.id, color: color(f.colores[0], 0) });
      tomarDelServidor(d.ajustes); cerrarForm(); pintarStock();
      avisar(`✓ Se agregó el color ${d.color.nombre}. Ya se ve en la tienda.`);
      return;
    }
    const d = await api("POST", { accion: "nuevo-producto", producto: { nombre: f.nombre.trim(), cat: f.cat, desc: f.desc.trim(), precio: f.web, talles, botaAlta: f.botaAlta, colores: f.colores.map(color) } });
    tomarDelServidor(d.ajustes); cerrarForm();
    $("#buscar").value = ""; pintarStock();
    const fi = document.querySelector(`.ficha[data-id="${d.producto.id}"]`);
    if (fi) { fi.scrollIntoView({ behavior: "smooth", block: "center" }); fi.classList.add("recien"); }
    avisar(`✓ “${d.producto.nombre}” ya está en la tienda.`);
  } catch (err) {
    f.ocupado = false; ok.disabled = false;
    if (form === f) { pintarForm(); error(err.message); } else alert(err.message);
  }
});

// ---------- Pedidos ----------
const ESTADOS = { "esperando-transferencia": "Esperando transferencia", "pagado": "Pagado · preparar", "envio-creado": "Envío creado", "despachado": "Despachado", "listo-para-retirar": "Listo para retirar", "entregado": "Entregado", "cancelado": "Cancelado" };
const telWa = t => { let d = String(t || "").replace(/\D/g, ""); if (d.startsWith("549")) return d; if (d.startsWith("54")) d = d.slice(2); if (d.startsWith("0")) d = d.slice(1); d = d.replace(/^(\d{2,4})15/, "$1"); return "549" + d; };

// Resumen de envíos por mes: cuánto se les cobró a los clientes y cuánto cobra Zipnova (para cargar saldo de una vez)
function pintarResumenEnvios() {
  const cuentan = pedidos.filter(p => p.entrega && p.entrega.tipo && p.entrega.tipo !== "local" && !["cancelado", "esperando-transferencia"].includes(p.estado));
  const hoy = new Date();
  const meses = [0, 1].map(atras => {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - atras, 1);
    const lista = cuentan.filter(p => { const f = new Date(p.fecha); return f.getFullYear() === d.getFullYear() && f.getMonth() === d.getMonth(); });
    const cobrado = lista.reduce((a, p) => a + (Number(p.entrega.precio) || 0), 0);
    const costo = lista.reduce((a, p) => a + (Number(p.entrega.costo ?? p.entrega.precio) || 0), 0);
    const gratis = lista.filter(p => !(Number(p.entrega.precio) > 0)).length;
    return { nombre: d.toLocaleDateString("es-AR", { month: "long", year: "numeric" }), n: lista.length, cobrado, costo, gratis };
  });
  $("#resumenEnvios").innerHTML = `<div class="resumen-envios"><h3>🚚 Plata de envíos (para cargar en Zipnova)</h3>
    <div class="meses">${meses.map((m, i) => `<div class="mes"><span>${i ? "Mes pasado" : "Este mes"} · ${esc(m.nombre.charAt(0).toUpperCase() + m.nombre.slice(1))}</span>
      ${m.n ? `<span>Cobraste a clientes: <b class="grande">${pesos(m.cobrado)}</b></span>
      <span>Costo aproximado en Zipnova: <b>${pesos(m.costo)}</b> (${m.n} ${m.n === 1 ? "envío" : "envíos"}${m.gratis ? `, ${m.gratis} con envío gratis que pagás vos` : ""})</span>` : `<span>Sin envíos por correo.</span>`}</div>`).join("")}</div>
    <p class="ayuda">Lo cobrado por envío entra a Mercado Pago junto con la venta. Cargá en Zipnova el costo aproximado de una vez. Los pedidos cancelados o esperando transferencia no cuentan.</p></div>`;
}

function pintarPedidos() {
  pintarResumenEnvios();
  if (!pedidos.length) { $("#listaPedidos").innerHTML = `<p class="ayuda">Todavía no hay ventas online. Cuando alguien pague, el pedido aparece acá (y te llega por email).</p>`; return; }
  $("#listaPedidos").innerHTML = pedidos.map(p => {
    const e = p.entrega || {}, c = p.cliente || {};
    const entrega = e.tipo === "local" ? "Retira en el local" : e.tipo === "sucursal" ? `${esc(e.opcion)} · ${esc(e.sucursal)}` : `${esc(e.opcion)} · ${esc(e.calle)} ${esc(e.numero)}${e.piso ? " " + esc(e.piso) : ""}, ${esc(e.localidad)}, ${esc(e.provincia)} (CP ${esc(e.cp)})`;
    const msj = p.estado === "esperando-transferencia"
      ? `¡Hola ${String(c.nombre || "").split(" ")[0]}! Te escribimos de ${MARCA.nombre} por tu pedido ${p.numero}: ¿pudiste hacer la transferencia de ${pesos(p.total)}? Cuando puedas, mandanos el comprobante. ¡Gracias!`
      : e.tipo === "local"
      ? `¡Hola ${String(c.nombre || "").split(" ")[0]}! Tu pedido ${p.numero} de ${MARCA.nombre} ya está listo para retirar en ${CATALOGO.local.direccion}.`
      : `¡Hola ${String(c.nombre || "").split(" ")[0]}! Tu pedido ${p.numero} de ${MARCA.nombre} ya fue despachado${e.opcion ? " por " + String(e.opcion).split(" · ")[0] : ""}.${p.envio && p.envio.seguimiento ? " Seguimiento: " + p.envio.seguimiento : ""}`;
    return `<article class="pedido">
      <div class="pedido-h"><b>${esc(p.numero)} · ${pesos(p.total)}</b><span class="estado-pill ${esc(p.estado)}">${esc(ESTADOS[p.estado] || p.estado)}</span></div>
      <small style="color:var(--tinta-2)">${new Date(p.fecha).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })} · ${esc(c.nombre)} · ${esc(c.telefono)}${c.dni ? " · DNI " + esc(c.dni) : ""}</small>
      <ul>${(p.detalle || []).map(d => `<li>${esc(d)}</li>`).join("")}</ul>
      ${p.metodo === "transferencia" ? `<div>💸 <b>Pago por transferencia</b>${p.estado === "esperando-transferencia" ? " · cuando veas la plata en tu cuenta, pasalo a <b>Pagado</b> (se crea el envío). Si no paga, pasalo a <b>Cancelado</b> y los pares vuelven al stock." : ""}</div>` : ""}
      <div><b>Entrega:</b> ${entrega}</div>
      ${p.envio ? `<div>✅ Envío creado en Zipnova${p.envio.seguimiento ? ` · seguimiento <b>${esc(p.envio.seguimiento)}</b>` : ""}. Imprimí la etiqueta desde el panel de Zipnova.</div>` : ""}
      ${p.envioError ? `<div class="aviso-error">⚠️ ${esc(p.envioError)}</div>` : ""}
      <div class="acc">
        <select class="in" data-estado="${esc(p.numero)}" aria-label="Estado del pedido">${Object.entries(ESTADOS).map(([k, v]) => `<option value="${k}"${k === p.estado ? " selected" : ""}>${v}</option>`).join("")}</select>
        <a class="btn btn-wa" href="https://wa.me/${telWa(c.telefono)}?text=${encodeURIComponent(msj)}" target="_blank" rel="noopener">Avisar al cliente</a>
      </div>
    </article>`;
  }).join("");
}
$("#listaPedidos").addEventListener("change", async e => {
  const s = e.target.closest("[data-estado]"); if (!s) return;
  try {
    const d = await api("POST", { accion: "estado", numero: s.dataset.estado, estado: s.value });
    const i = pedidos.findIndex(x => x.numero === s.dataset.estado);
    if (i >= 0) pedidos[i] = d.pedido || { ...pedidos[i], estado: s.value };
    pintarPedidos(); avisar("✓ Estado actualizado" + (d.aviso ? ". " + d.aviso : ""));
  } catch (err) { alert(err.message); }
});

// ---------- Estado de la configuración ----------
// Reenvío de WhatsApp al dueño: dice en qué paso se corta
function estadoWhatsapp(w) {
  const cuando = x => x && x.fecha ? new Date(x.fecha).toLocaleString("es-AR") : "";
  const tit = "WhatsApp · te reenvía los mensajes de clientes";
  if (w.mismoNumero) return [false, tit, "", "WHATSAPP_AVISOS_NUMERO es el mismo número que atiende el asistente (YCLOUD_NUMERO): así los avisos no te pueden llegar. Poné en WHATSAPP_AVISOS_NUMERO otro celular tuyo (o borralo y te llegan solo por email)."];
  if (!w.ycloud) return [false, tit, "", "Falta conectar YCloud: cargá YCLOUD_API_KEY y YCLOUD_WEBHOOK_SECRET en Vercel (pasos en CONFIGURACION.md, sección Asistente de WhatsApp)."];
  if (!w.numero) return [false, tit, "", "Falta WHATSAPP_AVISOS_NUMERO en Vercel (tu celular con 549 adelante)."];
  if (!w.evento) return [false, tit, "", "Las claves están, pero todavía no llegó ningún mensaje desde YCloud. Revisá en YCloud → Developers → Webhooks que esté la dirección https://www.nacireinacalzados.com/api/whatsapp con el evento whatsapp.inbound_message.received, y que el número esté conectado."];
  const err = w.error && (!w.reenvio || w.error.fecha > w.reenvio.fecha) ? `Último error (${cuando(w.error)}): ${w.error.estado ? "código " + w.error.estado + " · " : ""}${String(w.error.detalle || "").slice(0, 300)}` : "";
  if (err) return [false, tit, "", `YCloud avisa bien (último mensaje: ${cuando(w.evento)}), pero el reenvío a tu celular falló. ${err}. Si dice algo de 24 horas o "re-engagement", mandale un "hola" al número del local desde tu celular, o cargá la plantilla (WHATSAPP_PLANTILLA_AVISO).`];
  return [true, tit, `Anda: último mensaje de un cliente ${cuando(w.evento)}${w.reenvio ? ", último reenvío a tu celular " + cuando(w.reenvio) : ""}.`, ""];
}
function pintarEstado(cfg) {
  const items = [
    [cfg.mercadoPago, "Mercado Pago", "Cobros online con tarjeta, débito y dinero en cuenta.", "Falta MP_ACCESS_TOKEN en Vercel: sin esto no se puede cobrar."],
    [cfg.tarjetaEnPagina, "Pago con tarjeta en la página", "El cliente carga su tarjeta sin salir de la tienda (formulario seguro de Mercado Pago).", "Falta MP_PUBLIC_KEY en Vercel: por ahora el cliente paga en la página de Mercado Pago."],
    [cfg.baseDeDatos, "Base de datos (Upstash)", "Guarda el stock, los precios y los pedidos.", "Falta conectar Upstash en Vercel: sin esto no se guardan los cambios de este editor ni los pedidos."],
    [cfg.zipnova && !cfg.zipnovaError, "Zipnova · envíos por correo", "Cotiza el envío según el código postal.", cfg.zipnova && cfg.zipnovaError
      ? `Zipnova no está cotizando: mientras tanto el envío se cobra con los precios fijos por zona y el envío lo creás a mano en Zipnova. Último error (${new Date(cfg.zipnovaError.fecha).toLocaleString("es-AR")}): código ${esc(String(cfg.zipnovaError.estado))} · ${esc(String(cfg.zipnovaError.detalle || "").slice(0, 300))}`
      : "Falta configurar Zipnova: mientras tanto el envío se cobra con los precios fijos por zona."],
    [cfg.zipnova && cfg.baseDeDatos && cfg.envioAutomatico, "Envío automático", "Cada venta pagada crea sola el envío en Zipnova.", "Desactivado: los envíos se crean a mano desde el panel de Zipnova."],
    [cfg.transferencia, "Pago por transferencia (10% OFF)", "El cliente ve tu alias al confirmar el pedido; lo pasás a Pagado cuando llega la plata.", "Falta cargar TRANSFERENCIA_ALIAS (o TRANSFERENCIA_CBU) y TRANSFERENCIA_TITULAR en Vercel: por ahora no aparece la opción."],
    estadoWhatsapp(cfg.whatsapp || {}),
    [cfg.emails, "Avisos por email", "Te llega un email con cada venta.", "Falta RESEND_API_KEY y AVISOS_EMAIL: no vas a recibir emails de las ventas."]
  ];
  $("#listaEstado").innerHTML = items.map(([ok, tit, si, no]) => `<div class="check"><span class="ic">${ok ? "✅" : "⚠️"}</span><div><b>${tit}</b><p>${ok ? si : no}</p></div></div>`).join("")
    + `<p class="ayuda">Los pasos para configurar cada cosa están en el archivo CONFIGURACION.md.</p>`;
}

// ---------- WhatsApp: el asistente ----------
let wa = null;            // { saber, ejemplos, ia, ... } (se carga al abrir la pestaña)
let waCharla = [];        // charla de prueba: [{ role, content }]
async function cargarWhatsapp(forzar) {
  if (wa && !forzar) return;
  try { wa = await api("POST", { accion: "wa-datos" }); }
  catch (err) { $("#waEstado").innerHTML = `<p class="aviso-error">⚠️ ${esc(err.message)}</p>`; return; }
  $("#waSaber").value = wa.saber || "";
  pintarIgnorados();
  contarSaber(); pintarWaEstado(); pintarEjemplos(); pintarCharla();
}
function pintarWaEstado() {
  $("#waEstado").innerHTML = wa.ia
    ? `<div class="check"><span class="ic">✅</span><div><b>El asistente está prendido</b><p>Contesta solo los mensajes que llegan al WhatsApp del local. Cuando contestás vos desde el celular, se calla 12 horas en ese chat.</p></div></div>`
    : `<div class="check"><span class="ic">⚠️</span><div><b>El asistente está apagado</b><p>${wa.sinClaveIA ? "Falta cargar ANTHROPIC_API_KEY en Vercel (pasos en CONFIGURACION.md, sección Asistente de WhatsApp). Igual podés ir cargando lo que sabe y sus ejemplos." : "Está apagado con WHATSAPP_BOT = no en Vercel. Borrá esa variable para prenderlo."}</p></div></div>`;
}
function contarSaber() { $("#waSaberCuenta").textContent = `${$("#waSaber").value.length} / ${(wa && wa.maxSaber) || 8000} letras`; }
$("#waSaber").addEventListener("input", contarSaber);
$("#waGuardarSaber").addEventListener("click", async () => {
  try { await api("POST", { accion: "wa-saber", texto: $("#waSaber").value }); wa.saber = $("#waSaber").value; avisar("✓ Guardado: el asistente ya lo sabe"); }
  catch (err) { alert(err.message); }
});

// Números que no contesta: "Nombre 11 2345 6789" por línea
function pintarIgnorados() {
  const l = wa.ignorados || [];
  $("#waIgnorar").value = l.map(x => `${x.nombre ? x.nombre + " " : ""}${x.tel.replace(/^549/, "")}`).join("\n");
  $("#waIgnorarCuenta").textContent = l.length ? `${l.length} ${l.length === 1 ? "número" : "números"}` : "";
}
$("#waGuardarIgnorar").addEventListener("click", async () => {
  const lista = [], malas = [];
  for (const linea of $("#waIgnorar").value.split("\n").map(x => x.trim()).filter(Boolean)) {
    const tel = (linea.match(/[+\d][\d\s().-]{7,}\d/) || [""])[0].replace(/\D/g, "");
    if (tel.length < 10) { malas.push(linea); continue; }
    lista.push({ tel, nombre: linea.replace(/[+\d][\d\s().-]{7,}\d/, "").trim() });
  }
  if (malas.length && !confirm(`Estas líneas no tienen un número de 10 cifras (con código de área) y no se van a guardar:\n${malas.join("\n")}\n\n¿Guardar igual el resto?`)) return;
  try { const d = await api("POST", { accion: "wa-ignorar", lista }); wa.ignorados = d.ignorados; pintarIgnorados(); avisar("✓ Guardado"); }
  catch (err) { alert(err.message); }
});

// Charla de prueba
function pintarCharla(pensando) {
  const caja = $("#waChat");
  caja.innerHTML = (waCharla.length ? "" : `<div class="wa-burb nota">Escribí abajo como si fueras un cliente.</div>`)
    + waCharla.map(m => `<div class="wa-burb ${m.role === "user" ? "yo" : m.role === "nota" ? "nota" : "ia"}">${esc(m.content)}</div>`).join("")
    + (pensando ? `<div class="wa-burb ia">escribiendo…</div>` : "");
  caja.scrollTop = caja.scrollHeight;
}
$("#waForm").addEventListener("submit", async e => {
  e.preventDefault();
  const texto = $("#waTexto").value.trim(); if (!texto) return;
  $("#waTexto").value = "";
  waCharla.push({ role: "user", content: texto }); pintarCharla(true);
  try {
    const d = await api("POST", { accion: "wa-probar", mensajes: waCharla.filter(m => m.role !== "nota") });
    if (d.texto) waCharla.push({ role: "assistant", content: d.texto });
    if (d.derivar) waCharla.push({ role: "nota", content: `🔔 Acá te avisaría a vos: ${d.derivar.motivo}${d.derivar.resumen ? " · " + d.derivar.resumen : ""}. En un chat real se calla 12 horas para que contestes vos.` });
  } catch (err) { waCharla.push({ role: "nota", content: "⚠️ " + err.message }); }
  pintarCharla();
});
$("#waReiniciar").addEventListener("click", () => { waCharla = []; pintarCharla(); });

// Ejemplos aprendidos
function pintarEjemplos() {
  const lista = wa.ejemplos || [];
  $("#waEjemplos").innerHTML = !lista.length
    ? `<p class="ayuda">Todavía no aprendió ninguna respuesta tuya.</p>`
    : `<div class="wa-fila"><b>${lista.length} ${lista.length === 1 ? "respuesta guardada" : "respuestas guardadas"}</b>${lista.length > wa.enLaIA ? `<small class="ayuda">usa las ${wa.enLaIA} más nuevas</small>` : ""}<button class="btn-mini" data-borrar="todos" type="button">Borrar todas</button></div>`
      + lista.map((e, i) => `<div class="wa-ej"><div><small>${e.o === "celu" ? "Contestaste desde el celular" : "De un chat subido"}${e.f ? " · " + esc(new Date(e.f).toLocaleDateString("es-AR")) : ""}</small><p><b>Cliente:</b> ${esc(e.p)}</p><p><b>Vos:</b> ${esc(e.r)}</p></div><button data-borrar="${i}" type="button" title="Borrar esta respuesta" aria-label="Borrar esta respuesta">🗑</button></div>`).join("");
}
$("#waEjemplos").addEventListener("click", async e => {
  const b = e.target.closest("[data-borrar]"); if (!b) return;
  if (b.dataset.borrar === "todos" && !confirm("¿Borrar todas las respuestas que aprendió? No se puede deshacer.")) return;
  try { const d = await api("POST", { accion: "wa-borrar", indice: b.dataset.borrar }); wa.ejemplos = d.ejemplos; pintarEjemplos(); }
  catch (err) { alert(err.message); }
});

// Chats exportados de WhatsApp (.txt, o .zip con _chat.txt adentro)
async function textoDeArchivo(f) {
  if (!/\.zip$/i.test(f.name) && !/zip/.test(f.type)) return [await f.text()];
  const buf = new Uint8Array(await f.arrayBuffer()), v = new DataView(buf.buffer);
  let fin = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  if (fin < 0) throw new Error(`${f.name} no parece un .zip de WhatsApp`);
  const total = v.getUint16(fin + 10, true); let pos = v.getUint32(fin + 16, true);
  const textos = [];
  for (let n = 0; n < total; n++) {
    if (v.getUint32(pos, true) !== 0x02014b50) break;
    const metodo = v.getUint16(pos + 10, true), tam = v.getUint32(pos + 20, true);
    const largoNom = v.getUint16(pos + 28, true), largoExtra = v.getUint16(pos + 30, true), largoCom = v.getUint16(pos + 32, true);
    const local = v.getUint32(pos + 42, true);
    const nombre = new TextDecoder().decode(buf.subarray(pos + 46, pos + 46 + largoNom));
    pos += 46 + largoNom + largoExtra + largoCom;
    if (!/\.txt$/i.test(nombre)) continue;
    const ini = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const datos = buf.subarray(ini, ini + tam);
    if (metodo === 0) textos.push(new TextDecoder().decode(datos));
    else if (metodo === 8) textos.push(await new Response(new Blob([datos]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text());
  }
  if (!textos.length) throw new Error(`${f.name}: no encontré el chat adentro`);
  return textos;
}
// Líneas tipo "16/12/26, 10:15 - Nombre: texto" (Android) o "[16/12/26, 10:15:30] Nombre: texto" (iPhone)
const LINEA_WA = /^[‎‏\s]*\[?(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*(?:[ap]\.?\s?m\.?)?\]?\s*(?:-\s*)?([^:]{1,60}?):\s(.*)$/i;
const SIN_TEXTO = /(omitid[oa]|media omitted|<adjunto|<attached|se eliminó este mensaje|this message was deleted|mensaje eliminado|editaste este mensaje|^null$|\.(jpg|jpeg|png|webp|opus|mp4|pdf|vcf)\b.*(adjunto|attached))/i;
function leerChat(texto) {
  const msjs = [];
  for (const crudo of texto.replace(/\r/g, "").split("\n")) {
    const m = crudo.match(LINEA_WA);
    if (m) {
      const anio = m[3].length === 2 ? "20" + m[3] : m[3];
      msjs.push({ quien: m[6].replace(/[‎‏‪‬~]/g, "").trim(), t: m[7].replace(/[‎‏]/g, ""), f: `${anio}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` });
    } else if (msjs.length && crudo.trim()) msjs[msjs.length - 1].t += "\n" + crudo;
  }
  return msjs.filter(x => x.t.trim() && !SIN_TEXTO.test(x.t.trim()));
}
function armarEjemplos(chats, yo) {
  const out = [];
  for (const msjs of chats) {
    let pregunta = [], respuesta = [], fecha = "";
    const cerrar = () => { if (pregunta.length && respuesta.length) out.push({ p: pregunta.join("\n"), r: respuesta.join("\n"), f: fecha }); pregunta = []; respuesta = []; };
    for (const m of msjs) {
      if (m.quien === yo) { if (pregunta.length) { respuesta.push(m.t); fecha = m.f; } }
      else { if (respuesta.length) cerrar(); pregunta.push(m.t); }
    }
    cerrar();
  }
  return out.filter(e => e.r.length >= 3);
}
let waChats = [];
$("#waArchivos").addEventListener("change", async e => {
  const archivos = [...e.target.files]; e.target.value = "";
  if (!archivos.length) return;
  waChats = []; const errores = [];
  for (const f of archivos) {
    try { for (const t of await textoDeArchivo(f)) { const c = leerChat(t); if (c.length) waChats.push(c); } }
    catch (err) { errores.push(err.message); }
  }
  if (!waChats.length) { $("#waImport").innerHTML = `<p class="aviso-error">⚠️ No encontré mensajes en ${archivos.length === 1 ? "ese archivo" : "esos archivos"}. ${esc(errores.join(" · "))} Exportá el chat desde WhatsApp con "Sin archivos".</p>`; return; }
  // Quién sos vos: el nombre que aparece en más chats (con un solo chat hay que elegirlo)
  const enChats = {}, cuantos = {};
  waChats.forEach(c => { new Set(c.map(m => m.quien)).forEach(n => { enChats[n] = (enChats[n] || 0) + 1; }); c.forEach(m => { cuantos[m.quien] = (cuantos[m.quien] || 0) + 1; }); });
  const nombres = Object.keys(enChats).sort((a, b) => enChats[b] - enChats[a] || cuantos[b] - cuantos[a]);
  $("#waImport").innerHTML = `<div class="wa-fila" style="justify-content:flex-start">
      <span>Leí ${waChats.length} ${waChats.length === 1 ? "chat" : "chats"}${errores.length ? ` (${errores.length} con error)` : ""}. ¿Cuál sos vos (el local)?</span>
      <select class="in" id="waYo" style="width:auto">${nombres.map(n => `<option>${esc(n)}</option>`).join("")}</select>
      <button class="btn btn-rosa" id="waSumar" type="button"></button></div>`;
  const contar = () => { const n = armarEjemplos(waChats, $("#waYo").value).length; $("#waSumar").textContent = n ? `Sumar ${n} ${n === 1 ? "respuesta" : "respuestas"}` : "No hay respuestas tuyas"; $("#waSumar").disabled = !n; };
  $("#waYo").addEventListener("change", contar); contar();
  $("#waSumar").addEventListener("click", async () => {
    const lista = armarEjemplos(waChats, $("#waYo").value).sort((a, b) => a.f < b.f ? -1 : 1);   // las más nuevas quedan primero
    try {
      const d = await api("POST", { accion: "wa-ejemplos", ejemplos: lista.slice(-((wa && wa.maxEjemplos) || 300)) });
      wa.ejemplos = d.ejemplos; pintarEjemplos(); $("#waImport").innerHTML = ""; waChats = [];
      avisar(`✓ Aprendió ${d.sumados} ${d.sumados === 1 ? "respuesta" : "respuestas"}`);
    } catch (err) { alert(err.message); }
  });
});

// Si ya había entrado en esta pestaña, entra directo
if (permiso) cargar().catch(() => salir());
