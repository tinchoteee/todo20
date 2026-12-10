// Club de puntos: cómo habla la página con el servidor (/api/puntos).
// Si no hay servidor (vista previa en la compu, sin Vercel) o la dirección tiene ?demo=1, todo funciona
// igual en "modo prueba": los datos quedan guardados solo en este navegador. Sirve para mirarla y probarla.
(function () {
  "use strict";
  const L = window.PuntosLogica;
  const RUTA = "/api/puntos";
  let demo = /[?&]demo=1\b/.test(location.search) || location.protocol === "file:";

  // ---------- modo prueba (sin servidor) ----------
  const CLAVE = "puntos-demo";
  const leerDemo = () => { try { return JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch (e) { return {}; } };
  const guardarDemo = d => localStorage.setItem(CLAVE, JSON.stringify(d));
  const falla = (msg, status = 400) => Object.assign(new Error(msg), { status });

  function servidorDePrueba(accion, b, auth) {
    const d = leerDemo();
    d.socios = d.socios || {}; d.vales = d.vales || {};
    const cfg = L.config(d.cfg), ahora = Date.now();
    const cfgPub = { ...cfg, premios: cfg.premios.filter(p => p.activo) };
    const abrir = tel => {
      const s = d.socios[tel];
      if (!s) throw falla("No existe una cuenta con ese celular.", 404);
      L.vencer(s, cfg, ahora);
      for (const m of (s.movs || []).filter(m => m.tipo === "canje")) {
        const v = d.vales[m.codigo];
        if (v && v.estado === "pendiente" && v.vence < ahora) { v.estado = "vencido"; v.cerrado = ahora; L.devolverCanje(s, v, { ahora, motivo: "el vale venció sin usarse, te devolvimos los puntos" }); }
      }
      return s;
    };
    const valesDe = s => (s.movs || []).filter(m => m.tipo === "canje" && d.vales[m.codigo]).map(m => d.vales[m.codigo]);
    const vista = s => ({ socio: L.publico(s), resumen: L.resumen(s, cfg, ahora), vales: valesDe(s).filter(v => v.estado === "pendiente") });
    const fin = r => { guardarDemo(d); return JSON.parse(JSON.stringify(r)); };
    const telDe = t => { const tel = L.normalizarTel(t); if (!tel) throw falla("Revisá el celular: tiene que tener 10 números con el código de área (ej. 11 2345 6789)."); return tel; };

    switch (accion) {
      case "info": return fin({ marca: "Nací Reina Calzados", cfg: cfgPub, demo: true });
      case "alta": {
        const tel = telDe(b.tel), nombre = L.texto(b.nombre, 40);
        if (nombre.length < 2) throw falla("Escribí tu nombre.");
        if (!/^\d{4}$/.test(String(b.pin || ""))) throw falla("El PIN tiene que ser de 4 números.");
        if (d.socios[tel]) throw falla("Ya hay una cuenta con ese celular. Tocá \"Ya tengo cuenta\".", 409);
        const s = L.nuevoSocio({ tel, nombre, codigo: "T" + L.nuevoCodigo(5), ahora, cfg });
        s.pin = String(b.pin);
        d.socios[tel] = s;
        return fin({ sesion: tel, ...vista(s) });
      }
      case "entrar": {
        const tel = telDe(b.tel), s = d.socios[tel];
        if (!s || s.pin !== String(b.pin)) throw falla("El celular o el PIN no coinciden. Si te olvidaste el PIN, pedí uno nuevo en el local.", 401);
        return fin({ sesion: tel, ...vista(abrir(tel)) });
      }
      case "yo": { if (!d.socios[auth]) throw falla("Tu sesión venció. Entrá de nuevo.", 401); return fin({ cfg: cfgPub, ...vista(abrir(auth)) }); }
      case "canjear": {
        if (!d.socios[auth]) throw falla("Tu sesión venció. Entrá de nuevo.", 401);
        const s = abrir(auth), codigo = L.nuevoCodigo(6);
        const vale = L.canjear(s, { premio: cfg.premios.find(p => p.id === b.premio), ahora, cfg, codigo });
        d.vales[codigo] = vale;
        return fin({ vale, ...vista(s) });
      }
      case "local-entrar": return fin({ permiso: "demo" });
    }
    if (!accion.startsWith("local")) throw falla("Acción desconocida.", 404);
    if (auth !== "demo") throw falla("Tu sesión del panel venció. Entrá de nuevo.", 401);
    switch (accion) {
      case "local-socios": {
        const busca = String(b.q || "").toLowerCase().trim();
        const lista = Object.values(d.socios).map(s => { abrir(s.tel); return { tel: s.tel, nombre: s.nombre, codigo: s.codigo, saldo: s.saldo, ultimaCompra: s.ultimaCompra, venceEl: s.venceEl }; });
        const f = busca ? lista.filter(s => s.tel.includes(busca.replace(/\D/g, "") || "x") || s.codigo.toLowerCase() === busca || s.nombre.toLowerCase().includes(busca)) : lista;
        return fin({ total: lista.length, pendientes: Object.values(d.vales).filter(v => v.estado === "pendiente").length, socios: f.sort((a, b) => b.ultimaCompra - a.ultimaCompra) });
      }
      case "local-socio": { const s = abrir(telDe(b.tel)); return fin({ ...vista(s), valesTodos: valesDe(s) }); }
      case "local-acreditar": { const s = abrir(telDe(b.tel)); const puntos = L.acreditar(s, { monto: b.monto, nota: b.nota, ahora, cfg }); return fin({ puntos, ...vista(s) }); }
      case "local-ajustar": { const s = abrir(telDe(b.tel)); const puntos = L.ajustar(s, { puntos: b.puntos, nota: b.nota, ahora, cfg }); return fin({ puntos, ...vista(s) }); }
      case "local-pin": { const s = abrir(telDe(b.tel)); s.pin = String(Math.floor(Math.random() * 10000)).padStart(4, "0"); return fin({ pin: s.pin }); }
      case "local-vale": {
        const v = d.vales[String(b.codigo || "").toUpperCase().replace(/[^A-Z0-9]/g, "")];
        if (!v) throw falla("No hay ningún canje con ese código.", 404);
        abrir(v.tel); return fin({ vale: v });
      }
      case "local-cerrar-vale": {
        const v = d.vales[String(b.codigo || "").toUpperCase().replace(/[^A-Z0-9]/g, "")];
        if (!v) throw falla("No hay ningún canje con ese código.", 404);
        const s = abrir(v.tel);
        if (v.estado !== "pendiente") throw falla(v.estado === "entregado" ? "Este premio ya se entregó." : `Este canje está ${v.estado}.`, 409);
        v.estado = b.cancelar ? "cancelado" : "entregado"; v.cerrado = ahora;
        if (b.cancelar) L.devolverCanje(s, v, { ahora, motivo: "canje cancelado en el local" });
        return fin({ vale: v });
      }
      case "local-pendientes": { Object.keys(d.socios).forEach(abrir); return fin({ vales: Object.values(d.vales).filter(v => v.estado === "pendiente").sort((a, b) => b.creado - a.creado) }); }
      case "local-config": { if (b.cfg) d.cfg = L.config(b.cfg); return fin({ cfg: L.config(d.cfg) }); }
    }
    throw falla("Acción desconocida.", 404);
  }

  // ---------- servidor de verdad ----------
  async function llamar(accion, datos, { socio, permiso } = {}) {
    datos = datos || {};
    if (demo) {
      await new Promise(r => setTimeout(r, 120));
      return servidorDePrueba(accion, datos, socio || permiso);
    }
    const lee = /^(info|yo|local-socios|local-socio|local-vale|local-pendientes)$/.test(accion) || (accion === "local-config" && !datos.cfg);
    const headers = { "Content-Type": "application/json" };
    if (socio) headers["X-Socio"] = socio;
    if (permiso) headers.Authorization = "Bearer " + permiso;
    let r;
    try {
      r = await fetch(RUTA + "?accion=" + encodeURIComponent(accion) + (lee ? "&" + new URLSearchParams(datos) : ""),
        { method: lee ? "GET" : "POST", headers, body: lee ? undefined : JSON.stringify(datos) });
    } catch (e) {
      throw falla("No hay conexión. Revisá internet y probá de nuevo.", 0);
    }
    const d = await r.json().catch(() => null);
    if (!d) {
      // No hay servidor (vista previa sin Vercel): se pasa a modo prueba
      if (accion === "info") { demo = true; return llamar(accion, datos, { socio, permiso }); }
      throw falla("Algo falló. Probá de nuevo en un ratito.", r.status);
    }
    if (!r.ok) throw falla(d.error || "Algo falló.", r.status);
    return d;
  }

  const pesos = n => "$" + Math.round(n).toLocaleString("es-AR");
  const fecha = (t, largo) => new Date(t).toLocaleDateString("es-AR", largo ? { day: "numeric", month: "long", year: "numeric" } : { day: "numeric", month: "short" });
  const esc = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  window.PuntosAPI = { llamar, esDemo: () => demo, pesos, fecha, esc };
})();
