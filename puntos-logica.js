// Club de puntos (Nací Reina): las cuentas de los puntos, compartidas entre el servidor (api/_puntos.js)
// y la página (modo prueba sin servidor). Acá no se guarda nada: solo se calcula.
//
// Reglas (se cambian desde el panel del local, "Premios y reglas"):
//  - Cada `cadaPesos` gastados = `puntosPorTramo` puntos (ej. $40.000 con 1 punto cada $10.000 = 4 puntos).
//  - Los puntos vencen si el cliente no vuelve a comprar en `venceDias` días (cada compra renueva el plazo de todo el saldo).
//  - Al crear la cuenta se regalan `bienvenida` puntos (arranca con algo, así ya siente que tiene algo que perder).
//  - Un canje descuenta los puntos y le da al cliente un código para mostrar en el local, válido `canjeDias` días.
//    Si no lo usa a tiempo, los puntos vuelven a su cuenta.
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica();
  else raiz.PuntosLogica = fabrica();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const DIA = 86400000;
  const falla = msg => Object.assign(new Error(msg), { status: 400 });

  const PREMIOS_INICIALES = [
    { id: "medias", emoji: "🧦", nombre: "2 pares de medias gratis", detalle: "Dos pares de medias de regalo con tu próxima compra.", puntos: 4, activo: true },
    { id: "off10", emoji: "🏷️", nombre: "10% OFF", detalle: "10% de descuento en tu próxima compra en el local.", puntos: 12, activo: true },
    { id: "off20", emoji: "🔥", nombre: "20% OFF", detalle: "20% de descuento en tu próxima compra en el local.", puntos: 18, activo: true },
    { id: "par", emoji: "👟", nombre: "Un par gratis", detalle: "Elegís un par de hasta $30.000 y te lo llevás sin pagar.", puntos: 30, activo: true }
  ];

  const DEFAULT = { cadaPesos: 10000, puntosPorTramo: 1, venceDias: 180, avisoDias: 30, bienvenida: 1, canjeDias: 15, premios: PREMIOS_INICIALES };

  const entero = (v, min, max, def) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
  };
  const texto = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max);

  // Limpia y completa la configuración (lo que venga del panel o de la base de datos)
  function config(c) {
    c = c && typeof c === "object" ? c : {};
    const premios = (Array.isArray(c.premios) ? c.premios : DEFAULT.premios).slice(0, 20).map((p, i) => ({
      id: texto(p.id, 24).replace(/[^a-z0-9-]/gi, "").toLowerCase() || "premio" + (i + 1),
      emoji: texto(p.emoji, 8) || "🎁",
      nombre: texto(p.nombre, 40) || "Premio",
      detalle: texto(p.detalle, 140),
      puntos: entero(p.puntos, 1, 100000, 10),
      activo: p.activo !== false
    }));
    // ids únicos
    const vistos = new Set();
    premios.forEach((p, i) => { while (vistos.has(p.id)) p.id = p.id + "-" + (i + 1); vistos.add(p.id); });
    return {
      cadaPesos: entero(c.cadaPesos, 100, 10000000, DEFAULT.cadaPesos),
      puntosPorTramo: entero(c.puntosPorTramo, 1, 1000, DEFAULT.puntosPorTramo),
      venceDias: entero(c.venceDias, 0, 3650, DEFAULT.venceDias),      // 0 = no vencen nunca
      avisoDias: entero(c.avisoDias, 1, 365, DEFAULT.avisoDias),
      bienvenida: entero(c.bienvenida, 0, 1000, DEFAULT.bienvenida),
      canjeDias: entero(c.canjeDias, 1, 365, DEFAULT.canjeDias),
      premios
    };
  }

  // Teléfono argentino → 10 dígitos (ej. "11 2345-6789", "+54 9 11 2345 6789", "011 15 2345 6789")
  function normalizarTel(t) {
    let d = String(t || "").replace(/\D/g, "");
    if (d.startsWith("54")) d = d.slice(2);
    if (d.startsWith("9") && d.length === 11) d = d.slice(1);
    if (d.startsWith("0")) d = d.slice(1);
    // "11 15 2345 6789" → saca el 15 después del código de área
    if (d.length === 12) { const m = d.match(/^(\d{2,4})15(\d{6,8})$/); if (m && (m[1] + m[2]).length === 10) d = m[1] + m[2]; }
    return /^\d{10}$/.test(d) ? d : "";
  }
  const telLindo = t => t && t.length === 10 ? (t.startsWith("11") ? `11 ${t.slice(2, 6)}-${t.slice(6)}` : `${t.slice(0, 4)} ${t.slice(4, 6)}-${t.slice(6)}`) : t;

  // Código corto sin letras que se confunden (sin 0/O, 1/I/L)
  const LETRAS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  function nuevoCodigo(largo, azar) {
    azar = azar || (n => { const a = new Uint32Array(n); (typeof crypto !== "undefined" && crypto.getRandomValues ? crypto : require("crypto").webcrypto).getRandomValues(a); return a; });
    return Array.from(azar(largo), x => LETRAS[x % LETRAS.length]).join("");
  }

  const puntosPorCompra = (monto, cfg) => Math.floor(Math.max(0, Number(monto) || 0) / cfg.cadaPesos) * cfg.puntosPorTramo;

  function movimiento(socio, m) {
    socio.movs = [m].concat(socio.movs || []).slice(0, 60);
  }

  function nuevoSocio({ tel, nombre, codigo, ahora, cfg }) {
    const s = { tel, nombre: texto(nombre, 40), codigo, alta: ahora, saldo: 0, total: 0, compras: 0, gastado: 0, ultimaCompra: 0, venceEl: 0, movs: [] };
    if (cfg.bienvenida > 0) {
      s.saldo = s.total = cfg.bienvenida;
      s.venceEl = cfg.venceDias ? ahora + cfg.venceDias * DIA : 0;
      movimiento(s, { tipo: "bienvenida", puntos: cfg.bienvenida, fecha: ahora, nota: "Regalo de bienvenida" });
    }
    return s;
  }

  // Si pasó la fecha de vencimiento sin compras, el saldo se pierde. Devuelve los puntos vencidos (0 si nada).
  function vencer(socio, cfg, ahora) {
    if (!cfg.venceDias || !socio.venceEl || socio.saldo <= 0 || ahora < socio.venceEl) return 0;
    const n = socio.saldo;
    socio.saldo = 0;
    movimiento(socio, { tipo: "vencidos", puntos: -n, fecha: socio.venceEl, nota: `Vencieron por no comprar en ${cfg.venceDias} días` });
    return n;
  }

  function acreditar(socio, { monto, nota, ahora, cfg }) {
    monto = Math.round(Number(monto) || 0);
    if (monto <= 0) throw falla("Poné el monto de la compra.");
    vencer(socio, cfg, ahora);
    const puntos = puntosPorCompra(monto, cfg);
    socio.saldo += puntos;
    socio.total += puntos;
    socio.compras = (socio.compras || 0) + 1;
    socio.gastado = (socio.gastado || 0) + monto;
    socio.ultimaCompra = ahora;
    if (cfg.venceDias) socio.venceEl = ahora + cfg.venceDias * DIA;   // cada compra renueva el plazo
    movimiento(socio, { tipo: "compra", puntos, monto, fecha: ahora, nota: texto(nota, 80) });
    return puntos;
  }

  // Suma o resta puntos a mano (regalo, corrección). No baja de 0.
  function ajustar(socio, { puntos, nota, ahora, cfg }) {
    puntos = Math.round(Number(puntos) || 0);
    if (!puntos) throw falla("Poné cuántos puntos sumar o restar.");
    vencer(socio, cfg, ahora);
    const real = Math.max(-socio.saldo, puntos);
    socio.saldo += real;
    if (real > 0) { socio.total += real; if (cfg.venceDias && !socio.venceEl) socio.venceEl = ahora + cfg.venceDias * DIA; }
    movimiento(socio, { tipo: "ajuste", puntos: real, fecha: ahora, nota: texto(nota, 80) || (real > 0 ? "Regalo del local" : "Corrección") });
    return real;
  }

  // Canje: descuenta los puntos y devuelve el vale (el que se guarda y se muestra en el local)
  function canjear(socio, { premio, ahora, cfg, codigo }) {
    if (!premio || !premio.activo) throw falla("Ese premio ya no está disponible.");
    vencer(socio, cfg, ahora);
    if (socio.saldo < premio.puntos) throw falla(`Te faltan ${premio.puntos - socio.saldo} puntos para este premio.`);
    socio.saldo -= premio.puntos;
    movimiento(socio, { tipo: "canje", puntos: -premio.puntos, fecha: ahora, nota: premio.nombre, codigo });
    return { codigo, tel: socio.tel, nombre: socio.nombre, premioId: premio.id, premio: premio.nombre, emoji: premio.emoji, detalle: premio.detalle,
      puntos: premio.puntos, creado: ahora, vence: ahora + cfg.canjeDias * DIA, estado: "pendiente" };
  }

  // Devuelve los puntos de un vale cancelado o vencido
  function devolverCanje(socio, vale, { ahora, motivo }) {
    socio.saldo += vale.puntos;
    movimiento(socio, { tipo: "devuelto", puntos: vale.puntos, fecha: ahora, nota: `${vale.premio}: ${motivo}`, codigo: vale.codigo });
  }

  // Lo que ve el cliente: saldo, próximo premio, cuánto le falta, cuándo vencen
  function resumen(socio, cfg, ahora) {
    const premios = cfg.premios.filter(p => p.activo).sort((a, b) => a.puntos - b.puntos);
    const proximo = premios.find(p => p.puntos > socio.saldo) || null;
    const alcanzados = premios.filter(p => p.puntos <= socio.saldo);
    const anterior = alcanzados.length ? alcanzados[alcanzados.length - 1].puntos : 0;
    let prox = null;
    if (proximo) {
      const faltan = proximo.puntos - socio.saldo;
      prox = { id: proximo.id, nombre: proximo.nombre, emoji: proximo.emoji, puntos: proximo.puntos, faltan,
        pesos: Math.ceil(faltan / cfg.puntosPorTramo) * cfg.cadaPesos,
        progreso: Math.max(0, Math.min(1, socio.saldo / proximo.puntos)), desde: anterior };
    }
    let vence = null;
    if (cfg.venceDias && socio.venceEl && socio.saldo > 0) {
      const dias = Math.max(0, Math.ceil((socio.venceEl - ahora) / DIA));
      vence = { fecha: socio.venceEl, dias, alerta: dias <= cfg.avisoDias };
    }
    return { saldo: socio.saldo, proximo: prox, alcanzados: alcanzados.map(p => p.id), vence };
  }

  // Lo que se le muestra al cliente (sin el PIN)
  function publico(socio) {
    const { pin, ...resto } = socio;
    return resto;
  }

  return { DEFAULT, DIA, config, normalizarTel, telLindo, nuevoCodigo, puntosPorCompra, nuevoSocio, vencer, acreditar, ajustar, canjear, devolverCanje, resumen, publico, texto };
});
