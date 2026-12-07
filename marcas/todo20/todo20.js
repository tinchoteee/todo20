// Todo20: cinta transportadora de calzado en la portada y luz naranja que sigue al mouse.
// Solo es visual: no toca carrito ni pagos (eso sigue en tienda.js).
(() => {
  const pista = document.querySelector(".t20-pista");
  // Se vuelve a armar cuando llega el stock (tienda.js), así no aparecen los productos sacados desde el editor
  window.t20Cinta = function () {
    if (!pista || !window.CATALOGO) return;
    const vivos = typeof PRODUCTOS !== "undefined" ? new Set(PRODUCTOS.map(p => p.id)) : null;
    const pesos = n => "$" + Math.round(n).toLocaleString("es-AR");
    const vistos = new Set();
    const items = [];
    for (const p of [...CATALOGO.productos].filter(p => !p.oculto && (!vivos || vivos.has(p.id))).sort((a, b) => b.id - a.id)) {
      const c = (p.colores || []).find(x => x.foto);
      if (!c || vistos.has(c.foto)) continue;
      vistos.add(c.foto);
      const precio = c.precio || p.precio;
      items.push(`<a class="t20-item" href="#p/${p.id}" aria-label="${p.nombre.replace(/"/g, "")}"><img src="${c.foto}" alt="" loading="lazy" width="190" height="190">${precio ? `<span>${pesos(precio)}</span>` : ""}</a>`);
      if (items.length >= 16) break;
    }
    pista.innerHTML = items.join("") + items.join("");   // dos veces: la cinta da la vuelta sin saltos
  };
  window.t20Cinta();
  // Club de puntos: completa la franja del inicio con las reglas y premios reales (los que pone el dueño en el panel)
  const premiosClub = document.getElementById("t20ClubPremios");
  if (premiosClub) {
    const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const pts = n => `${n} ${n === 1 ? "punto" : "puntos"}`;
    const pintar = cfg => {
      document.getElementById("t20ClubRegla").innerHTML = `Cada <b>$${cfg.cadaPesos.toLocaleString("es-AR")}</b> que gastás en el local o en la página = <b>${pts(cfg.puntosPorTramo)}</b>.` +
        (cfg.bienvenida > 0 ? ` Y al anotarte te regalamos ${pts(cfg.bienvenida)}.` : "");
      premiosClub.innerHTML = cfg.premios.filter(p => p.activo !== false).sort((a, b) => a.puntos - b.puntos).slice(0, 4)
        .map(p => `<li><span class="e" aria-hidden="true">${esc(p.emoji)}</span><b>${esc(p.nombre)}</b><span class="p">${p.puntos}<small>pts</small></span></li>`).join("");
    };
    const porDefecto = () => { if (window.PuntosLogica) pintar(PuntosLogica.config()); };
    fetch("/api/puntos?accion=info").then(r => r.ok ? r.json() : null).then(d => d && d.cfg ? pintar(d.cfg) : porDefecto()).catch(porDefecto);
  }

  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !matchMedia("(hover: hover)").matches) return;
  const luz = document.createElement("div");
  luz.className = "t20-linterna"; luz.setAttribute("aria-hidden", "true");
  document.body.appendChild(luz);
  let x = 0, y = 0, espera = false;
  addEventListener("mousemove", e => {
    x = e.clientX; y = e.clientY;
    if (espera) return; espera = true;
    requestAnimationFrame(() => { espera = false; luz.style.setProperty("--lx", x + "px"); luz.style.setProperty("--ly", y + "px"); });
  }, { passive: true });
})();
