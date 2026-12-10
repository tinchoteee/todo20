// Club de puntos: el panel del local (buscar cliente, sumar puntos de una compra, entregar canjes, editar premios).
(function () {
  "use strict";
  const L = window.PuntosLogica;
  const { llamar, esDemo, pesos, fecha, esc } = window.PuntosAPI;
  const $ = s => document.querySelector(s);
  const KEY = "club-nacireina-panel";
  let permiso = sessionStorage.getItem(KEY) || "";
  let cfg = null, socios = [], actual = null, filtro = "todos";
  const pts = n => `${n} ${Math.abs(n) === 1 ? "punto" : "puntos"}`;
  const numero = v => Number(String(v || "").replace(/[^\d-]/g, "")) || 0;

  async function api(accion, datos) {
    try { return await llamar(accion, datos, { permiso }); }
    catch (e) { if (e.status === 401 && accion !== "local-entrar") salir(); throw e; }
  }
  function toast(txt) {
    const t = $("#toast"); t.textContent = txt; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3500);
  }
  function salir() { sessionStorage.removeItem(KEY); permiso = ""; $("#panel").hidden = true; $("#login").hidden = false; $("#salir").hidden = true; }
  $("#salir").addEventListener("click", salir);

  // ---------- entrar ----------
  $("#fLogin").addEventListener("submit", async e => {
    e.preventDefault();
    const err = e.target.querySelector(".error"); err.textContent = "";
    try { permiso = (await api("local-entrar", { clave: e.target.clave.value })).permiso; sessionStorage.setItem(KEY, permiso); await abrirPanel(); }
    catch (x) { err.textContent = x.message; }
  });

  async function abrirPanel() {
    cfg = (await api("local-config")).cfg;
    $("#login").hidden = true; $("#panel").hidden = false; $("#salir").hidden = false;
    await cargarSocios();
    $("#busca").focus();
  }

  // ---------- pestañas ----------
  document.querySelectorAll("[data-tab]").forEach(t => t.addEventListener("click", () => {
    document.querySelectorAll("[data-tab]").forEach(x => x.setAttribute("aria-selected", x === t));
    document.querySelectorAll("[data-panel]").forEach(p => { p.hidden = p.dataset.panel !== t.dataset.tab; });
    if (t.dataset.tab === "canjes") cargarPendientes();
    if (t.dataset.tab === "clientes") cargarSocios().then(pintarClientes);
    if (t.dataset.tab === "reglas") pintarReglas();
  }));

  async function cargarSocios(q) {
    const r = await api("local-socios", q ? { q } : {});
    if (!q) socios = r.socios;
    $("#nPend").hidden = !r.pendientes; $("#nPend").textContent = r.pendientes;
    $("#resClientes").textContent = `${r.total} ${r.total === 1 ? "cliente" : "clientes"} en el club.`;
    return r;
  }

  // ---------- buscar y cargar compra ----------
  const filaSocio = s => `<li><button class="fila-socio" data-tel="${esc(s.tel)}"><span><b>${esc(s.nombre)}</b><small>${esc(L.telLindo(s.tel))} · ${esc(s.codigo)}</small></span><span class="pts">${s.saldo}<small>pts</small></span></button></li>`;
  let tBusca;
  $("#busca").addEventListener("input", () => {
    clearTimeout(tBusca);
    const q = $("#busca").value.trim();
    if (!q) { $("#resultados").innerHTML = ""; return; }
    tBusca = setTimeout(async () => {
      const r = await cargarSocios(q).catch(e => ({ error: e.message }));
      if (r.error) { $("#resultados").innerHTML = `<li class="vacio">${esc(r.error)}</li>`; return; }
      $("#resultados").innerHTML = r.socios.length ? r.socios.slice(0, 8).map(filaSocio).join("")
        : `<li class="vacio">No hay nadie con «${esc(q)}». Pedile que se cree la cuenta en <b>${esc(location.host)}/club</b> (tarda 10 segundos).</li>`;
      if (r.socios.length === 1 && L.normalizarTel(q) === r.socios[0].tel) abrirSocio(r.socios[0].tel);
    }, 250);
  });
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-tel]");
    if (!b) return;
    document.querySelector('[data-tab="cargar"]').click();
    abrirSocio(b.dataset.tel);
  });

  async function abrirSocio(tel) {
    const r = await api("local-socio", { tel });
    actual = r; pintarFicha();
    $("#resultados").innerHTML = "";
    $("#busca").value = "";
    $("#fCompra").monto.focus();
  }

  const TIPOS = { compra: "Compra", bienvenida: "Bienvenida", canje: "Canje", devuelto: "Devuelto", vencidos: "Vencieron", ajuste: "Ajuste" };
  function pintarFicha() {
    const { socio: s, resumen: r, vales } = actual;
    $("#ficha").hidden = false;
    $("#fNombre").textContent = s.nombre;
    $("#fDatos").textContent = `${L.telLindo(s.tel)} · Socio ${s.codigo} · ${s.compras || 0} ${s.compras === 1 ? "compra" : "compras"}`;
    $("#fSaldo").textContent = r.saldo;
    const extra = [];
    if (r.proximo) extra.push(`Le faltan ${pts(r.proximo.faltan)} para ${r.proximo.emoji} ${r.proximo.nombre}.`);
    if (r.alcanzados.length) extra.push(`✅ Ya puede canjear: ${cfg.premios.filter(p => r.alcanzados.includes(p.id)).map(p => p.nombre).join(", ")}.`);
    if (r.vence) extra.push(`${r.vence.alerta ? "⏳ " : ""}Sus puntos vencen el ${fecha(r.vence.fecha, true)}.`);
    if (vales.length) extra.push(`🎁 Tiene ${vales.length} ${vales.length === 1 ? "premio" : "premios"} para retirar: ${vales.map(v => `${v.premio} (${v.codigo})`).join(", ")}.`);
    $("#fExtra").innerHTML = extra.map(esc).join("<br>");
    $("#fMovs").innerHTML = (s.movs || []).slice(0, 15).map(m => `<li><div><b>${TIPOS[m.tipo] || m.tipo}</b><small>${fecha(m.fecha)}${m.monto ? " · " + pesos(m.monto) : ""}${m.nota ? " · " + esc(m.nota) : ""}</small></div><span class="${m.puntos >= 0 ? "mas" : "menos"}">${m.puntos > 0 ? "+" : ""}${m.puntos}</span></li>`).join("") || `<li class="vacio">Sin movimientos.</li>`;
    previa();
  }

  function previa() {
    const monto = numero($("#fCompra").monto.value);
    const p = L.puntosPorCompra(monto, cfg);
    const resto = cfg.cadaPesos - (monto % cfg.cadaPesos);
    $("#previa").innerHTML = !monto ? "Escribí el total de la compra."
      : `= <b>${pts(p)}</b>${actual ? ` → queda con <b>${actual.resumen.saldo + p}</b>` : ""}${p === 0 || resto < cfg.cadaPesos * 0.3 ? `<br><small>Con ${pesos(resto)} más sumaría ${pts(p + cfg.puntosPorTramo)}.</small>` : ""}`;
  }
  $("#fCompra").monto.addEventListener("input", e => {
    const n = numero(e.target.value);
    e.target.value = n ? "$ " + n.toLocaleString("es-AR") : "";
    previa();
  });

  async function enviarForm(form, fn) {
    const err = form.querySelector(".error"), btn = form.querySelector("button[type=submit]");
    err.textContent = ""; btn.disabled = true;
    try { await fn(); } catch (e) { err.textContent = e.message; }
    btn.disabled = false;
  }
  $("#fCompra").addEventListener("submit", e => {
    e.preventDefault();
    enviarForm(e.target, async () => {
      const r = await api("local-acreditar", { tel: actual.socio.tel, monto: numero(e.target.monto.value), nota: e.target.nota.value });
      actual = { ...actual, ...r }; pintarFicha(); e.target.reset(); previa();
      toast(`+${r.puntos} a ${r.socio.nombre.split(" ")[0]}. Ahora tiene ${pts(r.resumen.saldo)}.`);
    });
  });
  $("#fAjuste").addEventListener("submit", e => {
    e.preventDefault();
    enviarForm(e.target, async () => {
      const r = await api("local-ajustar", { tel: actual.socio.tel, puntos: numero(e.target.puntos.value), nota: e.target.nota.value });
      actual = { ...actual, ...r }; pintarFicha(); e.target.reset();
      toast(`${r.puntos > 0 ? "+" : ""}${r.puntos}. Ahora tiene ${pts(r.resumen.saldo)}.`);
    });
  });
  $("#nuevoPin").addEventListener("click", async () => {
    if (!actual) return;
    try {
      const r = await api("local-pin", { tel: actual.socio.tel });
      $("#fExtra").innerHTML += `<br><b class="pin-nuevo">PIN nuevo de ${esc(actual.socio.nombre.split(" ")[0])}: ${esc(r.pin)}</b> (decíselo; después lo puede usar para entrar).`;
    } catch (e) { toast(e.message); }
  });

  // ---------- canjes ----------
  function valeHTML(v) {
    const estados = { pendiente: "Para entregar", entregado: "Entregado", cancelado: "Cancelado", vencido: "Venció" };
    return `<div class="vale-panel ${esc(v.estado)}">
      <div class="vale-cab"><span class="emoji">${esc(v.emoji)}</span><div><b>${esc(v.premio)}</b><small>${esc(v.nombre)} · ${esc(L.telLindo(v.tel))}</small></div><span class="estado">${estados[v.estado] || v.estado}</span></div>
      <p class="ayuda">Código <b>${esc(v.codigo)}</b> · ${pts(v.puntos)} · pedido el ${fecha(v.creado)} · vale hasta el ${fecha(v.vence)}</p>
      ${v.detalle ? `<p class="ayuda">${esc(v.detalle)}</p>` : ""}
      ${v.estado === "pendiente" ? `<div class="modal-botones"><button class="btn-texto" data-cancelar="${esc(v.codigo)}">Anular (le devuelve los puntos)</button><button class="btn" data-entregar="${esc(v.codigo)}">Entregar premio</button></div>` : ""}
    </div>`;
  }
  $("#fVale").addEventListener("submit", e => {
    e.preventDefault();
    enviarForm(e.target, async () => {
      $("#valeEncontrado").innerHTML = "";
      const r = await api("local-vale", { codigo: e.target.codigo.value });
      $("#valeEncontrado").innerHTML = valeHTML(r.vale);
    });
  });
  $("#fVale").codigo.addEventListener("input", e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); });
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-entregar],[data-cancelar]");
    if (!b) return;
    const cancelar = Boolean(b.dataset.cancelar), codigo = b.dataset.cancelar || b.dataset.entregar;
    if (cancelar && !confirmarDoble(b)) return;
    b.disabled = true;
    try {
      const r = await api("local-cerrar-vale", { codigo, cancelar });
      toast(cancelar ? "Canje anulado: los puntos volvieron a su cuenta." : `¡Listo! Entregá: ${r.vale.premio}.`);
      $("#valeEncontrado").innerHTML = valeHTML(r.vale);
      $("#fVale").reset();
      cargarPendientes(); cargarSocios();
    } catch (x) { toast(x.message); b.disabled = false; }
  });
  // "Anular" pide un segundo toque (sin ventanitas del navegador)
  function confirmarDoble(b) {
    if (b.dataset.seguro) return true;
    b.dataset.seguro = "1"; b.textContent = "¿Seguro? Tocá de nuevo para anular";
    setTimeout(() => { delete b.dataset.seguro; b.textContent = "Anular (le devuelve los puntos)"; }, 4000);
    return false;
  }
  async function cargarPendientes() {
    try {
      const r = await api("local-pendientes");
      $("#pendientes").innerHTML = r.vales.length ? r.vales.map(v => `<li>${valeHTML(v)}</li>`).join("") : `<li class="vacio">No hay premios pendientes.</li>`;
      $("#nPend").hidden = !r.vales.length; $("#nPend").textContent = r.vales.length;
    } catch (e) { $("#pendientes").innerHTML = `<li class="vacio">${esc(e.message)}</li>`; }
  }

  // ---------- clientes ----------
  document.querySelectorAll("[data-filtro]").forEach(b => b.addEventListener("click", () => {
    filtro = b.dataset.filtro;
    document.querySelectorAll("[data-filtro]").forEach(x => x.classList.toggle("activo", x === b));
    pintarClientes();
  }));
  function pintarClientes() {
    const ahora = Date.now(), aviso = cfg.avisoDias * L.DIA;
    const minimo = Math.min(...cfg.premios.filter(p => p.activo).map(p => p.puntos));
    const porVencer = s => cfg.venceDias && s.saldo > 0 && s.venceEl && s.venceEl - ahora < aviso;
    let lista = socios;
    if (filtro === "vencen") lista = socios.filter(porVencer).sort((a, b) => a.venceEl - b.venceEl);
    if (filtro === "premio") lista = socios.filter(s => s.saldo >= minimo).sort((a, b) => b.saldo - a.saldo);
    const marca = window.MARCA_CLUB || "Nací Reina";
    $("#clientes").innerHTML = lista.length ? lista.map(s => {
      const dias = s.venceEl ? Math.max(0, Math.ceil((s.venceEl - ahora) / L.DIA)) : 0;
      const nombre = s.nombre.split(" ")[0];
      const msj = porVencer(s)
        ? `¡Hola ${nombre}! Te escribimos de ${marca} 🧡 Tenés ${pts(s.saldo)} en el club y vencen en ${dias} ${dias === 1 ? "día" : "días"}. Pasá por el local: con cualquier compra se renuevan. ¡Te esperamos!`
        : `¡Hola ${nombre}! Te escribimos de ${marca} 🧡 Ya tenés ${pts(s.saldo)} en el club: ¡te alcanza para un premio! Entrá a ${location.host}/club para canjearlo.`;
      const avisar = porVencer(s) || s.saldo >= minimo;
      return `<li class="cliente"><button class="fila-socio" data-tel="${esc(s.tel)}"><span><b>${esc(s.nombre)}</b><small>${esc(L.telLindo(s.tel))} · ${s.ultimaCompra ? "última compra " + fecha(s.ultimaCompra) : "sin compras"}${porVencer(s) ? ` · <em class="rojo">vencen en ${dias} d</em>` : ""}</small></span><span class="pts">${s.saldo}<small>pts</small></span></button>
        ${avisar ? `<a class="btn-wa-chico" target="_blank" rel="noopener" href="https://wa.me/549${esc(s.tel)}?text=${encodeURIComponent(msj)}">Avisarle por WhatsApp</a>` : ""}</li>`;
    }).join("") : `<li class="vacio">${filtro === "todos" ? "Todavía no hay clientes en el club." : "Nadie en esta lista por ahora."}</li>`;
  }

  // ---------- premios y reglas ----------
  function filaPremio(p) {
    return `<div class="premio-edit" data-id="${esc(p.id || "")}">
      <input class="in emoji-in" name="emoji" value="${esc(p.emoji)}" maxlength="8" aria-label="Emoji">
      <input class="in" name="nombre" value="${esc(p.nombre)}" maxlength="40" placeholder="Nombre del premio" aria-label="Nombre">
      <input class="in pts-in" name="puntos" value="${esc(p.puntos)}" inputmode="numeric" aria-label="Puntos">
      <input class="in detalle-in" name="detalle" value="${esc(p.detalle)}" maxlength="140" placeholder="Detalle (qué incluye, condiciones)" aria-label="Detalle">
      <label class="check"><input type="checkbox" name="activo" ${p.activo ? "checked" : ""}> Activo</label>
      <button type="button" class="btn-texto" data-borrar>Borrar</button>
    </div>`;
  }
  function pintarReglas() {
    const f = $("#fReglas");
    ["cadaPesos", "puntosPorTramo", "bienvenida", "canjeDias", "venceDias", "avisoDias"].forEach(k => { f[k].value = cfg[k]; });
    $("#listaPremios").innerHTML = cfg.premios.map(filaPremio).join("");
  }
  $("#agregarPremio").addEventListener("click", () => {
    $("#listaPremios").insertAdjacentHTML("beforeend", filaPremio({ emoji: "🎁", nombre: "", puntos: 10, detalle: "", activo: true }));
    $("#listaPremios .premio-edit:last-child [name=nombre]").focus();
  });
  $("#listaPremios").addEventListener("click", e => { if (e.target.closest("[data-borrar]")) e.target.closest(".premio-edit").remove(); });
  $("#fReglas").addEventListener("submit", e => {
    e.preventDefault();
    const f = e.target;
    enviarForm(f, async () => {
      const premios = [...document.querySelectorAll(".premio-edit")].map(d => ({
        id: d.dataset.id || d.querySelector("[name=nombre]").value.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 20),
        emoji: d.querySelector("[name=emoji]").value, nombre: d.querySelector("[name=nombre]").value,
        puntos: numero(d.querySelector("[name=puntos]").value), detalle: d.querySelector("[name=detalle]").value,
        activo: d.querySelector("[name=activo]").checked
      })).filter(p => p.nombre.trim());
      const nuevo = { premios };
      ["cadaPesos", "puntosPorTramo", "bienvenida", "canjeDias", "venceDias", "avisoDias"].forEach(k => { nuevo[k] = numero(f[k].value); });
      cfg = (await api("local-config", { cfg: nuevo })).cfg;
      pintarReglas();
      toast("Guardado. Los clientes ya ven los cambios.");
    });
  });

  // ---------- arranque ----------
  (async () => {
    try { await llamar("info"); } catch (e) { /* si el club no está activo, el login lo va a decir */ }
    $("#avisoDemo").hidden = !esDemo();
    if (permiso) abrirPanel().catch(() => salir());
  })();
})();
