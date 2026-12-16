"use strict";
const MARCA = Object.assign({ id: "nacireina", nombre: "Nací Reina", nombreLargo: "Nací Reina Calzados" }, window.MARCA || {});
{ const fuera = new Set(((CATALOGO.excluirEn || {})[MARCA.id] || []).map(Number)); if (fuera.size) CATALOGO.productos = CATALOGO.productos.filter(p => !fuera.has(p.id)); }
// Editor de Nací Reina: stock (talles, colores y modelos agotados), precios y pedidos.

const $ = s => document.querySelector(s);
const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const pesos = n => "$" + Math.round(n).toLocaleString("es-AR");
const PRODUCTOS = CATALOGO.productos.filter(p => !p.oculto);
// Nombre que se ve en la tienda: el cambiado desde el editor o el de productos.js
const nombreDe = p => { const n = (ajustes.productos[p.id] || {}).nombre; return typeof n === "string" && n.trim() ? n.trim() : p.nombre; };
const fotoDe = p => p.foto || ((p.colores || []).find(c => c.foto) || {}).foto || "img/isotipo.svg";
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
  pedidos = d.pedidos || [];
  $("#pantallaLogin").hidden = true; $("#pantallaEditor").hidden = false;
  pintarStock(); pintarPedidos(); pintarEstado(d.config || {});
  if (!d.config.baseDeDatos) mostrarTab("estado");
}

// ---------- Pestañas ----------
function mostrarTab(t) {
  document.querySelectorAll(".tab").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === t));
  ["stock", "pedidos", "estado"].forEach(x => { $("#tab-" + x).hidden = x !== t; });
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
    <div class="ficha-h">${imgFicha(p)}<div><b>${esc(nombreDe(p))}</b><small>${esc(p.cat)}</small></div>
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
        <label class="fila-precio" style="font-size:14px"><span>Precio de este color $</span>
          <input class="in" inputmode="numeric" data-precio-color value="${precioColor}" placeholder="igual al modelo" aria-label="Precio de ${esc(nombreDe(p))} en ${esc(c.nombre)}" style="padding:8px 10px"></label>
        <div class="chips">${p.talles.map(t => { const n = pares[clavePar(p.id, c.id, t)]; const hay = !sin.includes(t) && !(n != null && n <= 0);
          return `<div class="talle-box"><button class="chip" data-talle="${t}" aria-pressed="${hay}" aria-label="Talle ${t} ${hay ? "disponible" : "agotado"}">${t}</button>
            <input class="pares" inputmode="numeric" data-pares="${t}" value="${n != null ? n : ""}" placeholder="–" aria-label="Pares del talle ${t} en ${esc(c.nombre)}"></div>`; }).join("")}</div>
      </div>`; }).join("")}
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
  if (!w.ycloud) return [false, tit, "", "Falta conectar YCloud: cargá YCLOUD_API_KEY y YCLOUD_WEBHOOK_SECRET en Vercel (pasos en CONFIGURACION.md, sección Asistente de WhatsApp)."];
  if (!w.numero) return [false, tit, "", "Falta WHATSAPP_AVISOS_NUMERO en Vercel (tu celular con 549 adelante)."];
  if (!w.evento) return [false, tit, "", "Las claves están, pero todavía no llegó ningún mensaje desde YCloud. Revisá en YCloud → Developers → Webhooks que esté la dirección https://nacireinacalzados.com/api/whatsapp con el evento whatsapp.inbound_message.received, y que el número esté conectado."];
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

// Si ya había entrado en esta pestaña, entra directo
if (permiso) cargar().catch(() => salir());
