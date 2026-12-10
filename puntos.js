// Club de puntos: la página del cliente (crear cuenta, entrar, ver puntos, canjear premios).
(function () {
  "use strict";
  const { llamar, esDemo, pesos, fecha, esc } = window.PuntosAPI;
  const $ = s => document.querySelector(s);
  const KEY = "club-nacireina-sesion";
  let sesion = localStorage.getItem(KEY) || "";
  let cfg = null, estado = null;

  const ver = id => ["cargando", "fuera", "dentro"].forEach(x => { $("#" + x).hidden = x !== id; });
  const pts = n => `${n} ${Math.abs(n) === 1 ? "punto" : "puntos"}`;

  function textosReglas() {
    $("#reglaPesos").textContent = pesos(cfg.cadaPesos);
    $("#reglaPuntos").textContent = pts(cfg.puntosPorTramo);
    if (cfg.bienvenida > 0) { $("#reglaRegalo").hidden = false; $("#reglaRegalo").textContent = `🎁 Al crear tu cuenta te regalamos ${pts(cfg.bienvenida)}.`; }
    const pasos = [
      "Creá tu cuenta con tu celular (es gratis, tarda 10 segundos).",
      `Por cada ${pesos(cfg.cadaPesos)} sumás ${pts(cfg.puntosPorTramo)}. En el local decí tu celular; en la página se suman solos si comprás con el mismo celular de tu cuenta.`,
      "Cuando llegás a los puntos de un premio, tocá «Canjear» y mostrá el código en la caja.",
      cfg.venceDias ? `Tus puntos no vencen mientras sigas comprando: si pasan ${cfg.venceDias} días sin compras, se pierden.` : "Tus puntos no vencen."
    ];
    const html = pasos.map(p => `<li>${esc(p)}</li>`).join("");
    $("#pasos").innerHTML = html; $("#pasosFuera").innerHTML = html;
  }

  function premioHTML(p, saldo) {
    const logrado = saldo != null && saldo >= p.puntos;
    const faltan = saldo != null ? p.puntos - saldo : 0;
    const prog = saldo != null ? Math.min(100, Math.round(saldo / p.puntos * 100)) : 0;
    return `<li class="premio${logrado ? " logrado" : ""}">
      <span class="emoji" aria-hidden="true">${esc(p.emoji)}</span>
      <div class="premio-txt"><b>${esc(p.nombre)}</b>${p.detalle ? `<small>${esc(p.detalle)}</small>` : ""}
        ${saldo != null && !logrado ? `<div class="mini"><i style="width:${prog}%"></i></div><small class="faltan">Te faltan ${pts(faltan)} · unos ${pesos(Math.ceil(faltan / cfg.puntosPorTramo) * cfg.cadaPesos)} en compras</small>` : ""}
      </div>
      <div class="premio-acc"><span class="costo">${p.puntos}<small>pts</small></span>
        ${saldo != null ? `<button class="btn btn-chico" data-canjear="${esc(p.id)}" ${logrado ? "" : "disabled"}>Canjear</button>` : ""}</div>
    </li>`;
  }

  function pintarFuera() {
    textosReglas();
    $("#premiosFuera").innerHTML = cfg.premios.slice().sort((a, b) => a.puntos - b.puntos).map(p => premioHTML(p, null)).join("");
    ver("fuera");
  }

  const TIPOS = { compra: "Compra", bienvenida: "Regalo de bienvenida", canje: "Canje", devuelto: "Te devolvimos", vencidos: "Vencieron", ajuste: "Ajuste del local" };

  function pintarDentro() {
    const { socio, resumen, vales } = estado;
    textosReglas();
    $("#salir").hidden = false;
    $("#nombre").textContent = socio.nombre.split(" ")[0];
    $("#codigo").textContent = socio.codigo;
    contar($("#saldo"), resumen.saldo);
    $("#saldoTxt").textContent = resumen.saldo === 1 ? "punto" : "puntos";

    const pr = resumen.proximo;
    if (pr) {
      $("#relleno").style.width = Math.round(pr.progreso * 100) + "%";
      $("#progresoTxt").innerHTML = pr.faltan <= Math.max(2, Math.ceil(pr.puntos * 0.25))
        ? `¡Estás a <b>${pts(pr.faltan)}</b> de ${esc(pr.emoji)} <b>${esc(pr.nombre)}</b>! Con una compra de ${pesos(pr.pesos)} ya es tuyo.`
        : `Te faltan <b>${pts(pr.faltan)}</b> para ${esc(pr.emoji)} <b>${esc(pr.nombre)}</b> (unos ${pesos(pr.pesos)} en compras).`;
    } else if (cfg.premios.length) {
      $("#relleno").style.width = "100%";
      $("#progresoTxt").innerHTML = "🏆 ¡Llegaste al premio más grande! Canjealo cuando quieras.";
    }
    $("#tarjeta").classList.toggle("puede", resumen.alcanzados.length > 0);

    const v = resumen.vence;
    const a = $("#alertaVence");
    if (v && v.alerta) {
      a.hidden = false;
      a.className = "alerta" + (v.dias <= 7 ? " urgente" : "");
      a.innerHTML = `⏳ <b>${v.dias === 0 ? "¡Tus puntos vencen hoy!" : `Tus ${pts(resumen.saldo)} vencen en ${v.dias} ${v.dias === 1 ? "día" : "días"}`}</b> (${fecha(v.fecha, true)}). Con cualquier compra, en el local o en la página, se renuevan todos.`;
    } else if (v) {
      a.hidden = false; a.className = "alerta suave";
      a.innerHTML = `Tus puntos están a salvo hasta el ${fecha(v.fecha, true)}. Cada compra los renueva.`;
    } else a.hidden = true;

    $("#secVales").hidden = !vales.length;
    $("#vales").innerHTML = vales.map(x => `<div class="vale">
        <div><span class="emoji">${esc(x.emoji)}</span> <b>${esc(x.premio)}</b><small>Mostrá este código en la caja · vale hasta el ${fecha(x.vence, true)}</small></div>
        <div class="vale-cod">${esc(x.codigo)}</div></div>`).join("");

    $("#premios").innerHTML = cfg.premios.slice().sort((a, b) => a.puntos - b.puntos).map(p => premioHTML(p, resumen.saldo)).join("");

    const movs = socio.movs || [];
    $("#movs").innerHTML = movs.length ? movs.map(m => `<li>
        <div><b>${TIPOS[m.tipo] || m.tipo}</b><small>${fecha(m.fecha)}${m.monto ? " · " + pesos(m.monto) : ""}${m.nota && m.nota !== TIPOS[m.tipo] ? " · " + esc(m.nota) : ""}</small></div>
        <span class="${m.puntos >= 0 ? "mas" : "menos"}">${m.puntos > 0 ? "+" : ""}${m.puntos}</span></li>`).join("")
      : `<li class="vacio">Todavía no hay movimientos. ¡Tu primera compra suma!</li>`;
    ver("dentro");
  }

  // El saldo sube contando (solo si no pidieron menos movimiento)
  function contar(el, hasta) {
    const desde = Number(el.textContent) || 0;
    if (desde === hasta || matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = hasta; return; }
    const t0 = performance.now(), dur = 700;
    const paso = t => { const k = Math.min(1, (t - t0) / dur); el.textContent = Math.round(desde + (hasta - desde) * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(paso); };
    requestAnimationFrame(paso);
  }

  function modal(html) {
    $("#modalCuerpo").innerHTML = html;
    $("#modal").hidden = false;
    const b = $("#modalCuerpo button"); if (b) b.focus();
  }
  const cerrarModal = () => { $("#modal").hidden = true; };
  $("#modal").addEventListener("click", e => { if (e.target.id === "modal" || e.target.closest("[data-cerrar]")) cerrarModal(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") cerrarModal(); });

  // ---------- canjear ----------
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-canjear]");
    if (!b || b.disabled) return;
    const p = cfg.premios.find(x => x.id === b.dataset.canjear);
    modal(`<h3 id="modalTit">${esc(p.emoji)} ${esc(p.nombre)}</h3>
      <p>Se descuentan <b>${pts(p.puntos)}</b> de tu cuenta y te damos un código para mostrar en el local. Vale ${cfg.canjeDias} días.</p>
      <p class="ayuda">Si no lo usás a tiempo, los puntos vuelven a tu cuenta.</p>
      <div class="modal-botones"><button class="btn-texto" data-cerrar>Ahora no</button><button class="btn" id="confirmar">Canjear</button></div>
      <p class="error" role="alert"></p>`);
    $("#confirmar").onclick = async () => {
      $("#confirmar").disabled = true;
      try {
        const r = await llamar("canjear", { premio: p.id }, { socio: sesion });
        estado = r; pintarDentro();
        modal(`<div class="festejo" aria-hidden="true">${esc(p.emoji)}</div><h3 id="modalTit">¡Es tuyo!</h3>
          <p>Mostrá este código en la caja de Nací Reina:</p><div class="vale-cod grande">${esc(r.vale.codigo)}</div>
          <p class="ayuda">Vale hasta el ${fecha(r.vale.vence, true)}. Lo tenés guardado arriba, en «Tus premios para retirar».</p>
          <div class="modal-botones"><button class="btn" data-cerrar>Listo</button></div>`);
      } catch (err) {
        $("#modalCuerpo .error").textContent = err.message;
        $("#confirmar").disabled = false;
      }
    };
  });

  // ---------- formularios ----------
  document.querySelectorAll("[data-tab]").forEach(t => t.addEventListener("click", () => {
    document.querySelectorAll("[data-tab]").forEach(x => x.setAttribute("aria-selected", x === t));
    $("#fAlta").hidden = t.dataset.tab !== "alta";
    $("#fEntrar").hidden = t.dataset.tab !== "entrar";
  }));
  document.querySelectorAll(".pin").forEach(i => i.addEventListener("input", () => { i.value = i.value.replace(/\D/g, "").slice(0, 4); }));

  async function enviar(form, accion) {
    const err = form.querySelector(".error"), btn = form.querySelector("button[type=submit]");
    err.textContent = "";
    const datos = Object.fromEntries(new FormData(form));
    btn.disabled = true;
    try {
      const r = await llamar(accion, datos);
      sesion = r.sesion; localStorage.setItem(KEY, sesion);
      estado = r; pintarDentro();
      window.scrollTo(0, 0);
      if (accion === "alta" && r.socio.saldo > 0) modal(`<div class="festejo" aria-hidden="true">🎁</div><h3 id="modalTit">¡Bienvenido/a al club!</h3>
        <p>Ya tenés <b>${pts(r.socio.saldo)}</b> de regalo. Tu número de socio es <b>${esc(r.socio.codigo)}</b>.</p>
        <p class="ayuda">En tu próxima compra decí tu celular en la caja, o comprá en la página con este celular, y sumás más.</p>
        <div class="modal-botones"><button class="btn" data-cerrar>¡Vamos!</button></div>`);
    } catch (e) { err.textContent = e.message; }
    btn.disabled = false;
  }
  $("#fAlta").addEventListener("submit", e => { e.preventDefault(); enviar(e.target, "alta"); });
  $("#fEntrar").addEventListener("submit", e => { e.preventDefault(); enviar(e.target, "entrar"); });
  $("#salir").addEventListener("click", () => { localStorage.removeItem(KEY); sesion = ""; estado = null; $("#salir").hidden = true; pintarFuera(); });

  // ---------- arranque ----------
  async function iniciar() {
    try {
      const info = await llamar("info");
      cfg = info.cfg;
      $("#avisoDemo").hidden = !esDemo();
      if (sesion) {
        try { estado = await llamar("yo", {}, { socio: sesion }); cfg = estado.cfg || cfg; return pintarDentro(); }
        catch (e) { if (e.status === 401 || e.status === 404) localStorage.removeItem(KEY), sesion = ""; else throw e; }
      }
      pintarFuera();
    } catch (e) {
      $("#cargando").innerHTML = `<p class="error">${esc(e.message)}</p><button class="btn" onclick="location.reload()">Probar de nuevo</button>`;
    }
  }
  // Al volver a la app (por ejemplo después de comprar) se actualizan los puntos
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible" || !sesion || !estado) return;
    try { estado = await llamar("yo", {}, { socio: sesion }); cfg = estado.cfg || cfg; pintarDentro(); } catch (e) {}
  });
  iniciar();
})();
