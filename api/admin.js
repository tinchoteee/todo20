// Editor de la tienda (lo usa admin.html). Todo, menos "entrar", necesita el permiso de login.
//   POST { accion: "entrar", clave }                → { permiso }
//   GET                                               → { ajustes, pedidos, config }
//   POST { accion: "guardar", ajustes, pares }       → guarda precios, agotados y los pares por talle que cambiaron
//   POST { accion: "estado", numero, estado }        → marca un pedido (ej: "entregado")
//   POST { accion: "foto", imagen }                   → guarda una foto (JPG en base64) y devuelve { foto: "f/<código>.jpg" }
//   POST { accion: "nuevo-producto", producto, pares } → agrega un producto nuevo (queda en la base de datos, clave "extra")
//   POST { accion: "nuevo-color", id, color, pares }   → agrega un color nuevo a un producto que ya está
const M = require("./_marca.js");
const CATALOGO = require("../productos.js");
const db = require("./_db.js");
const { login, permisoValido } = require("./_admin.js");
const { leerAjustes, olvidarCache, cargarExtra, usarExtra } = require("./_catalogo.js");
const aplicarAjustes = require("../ajustes.js");

const { moverStock, crearEnvioZipnova } = require("./_procesar.js");

const ESTADOS = ["esperando-transferencia", "pagado", "envio-creado", "despachado", "listo-para-retirar", "entregado", "cancelado"];

// Deja solo datos válidos: productos, colores y talles que existen, precios razonables
function limpiarAjustes(entrada) {
  const salida = { productos: {} };
  const ent = (entrada && entrada.productos) || {};
  for (const p of CATALOGO.productos) {
    const a = ent[p.id]; if (!a) continue;
    const r = {};
    // Nombre cambiado desde el editor: texto simple, hasta 120 letras, solo si es distinto al de productos.js
    const nombre = typeof a.nombre === "string" ? a.nombre.replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 120) : "";
    if (nombre && nombre !== p.nombre) r.nombre = nombre;
    const precio = Math.round(Number(a.precio));
    if (precio > 0 && precio <= 10000000) r.precio = precio;
    if (a.agotado) r.agotado = true;
    if (a.eliminado) r.eliminado = true;   // "Sacar de la tienda" del editor
    const colores = {};
    for (const c of p.colores || []) {
      const ac = a.colores && a.colores[c.id]; if (!ac) continue;
      const rc = {};
      const precioColor = Math.round(Number(ac.precio));
      if (precioColor > 0 && precioColor <= 10000000) rc.precio = precioColor;
      if (ac.agotado) rc.agotado = true;
      if (ac.eliminado) rc.eliminado = true;   // color sacado de la tienda desde el editor
      if (aplicarAjustes.fotoSubida(ac.foto)) rc.foto = ac.foto;   // foto cambiada desde el editor
      const sin = (Array.isArray(ac.sinTalle) ? ac.sinTalle : []).map(Number).filter(t => p.talles.includes(t));
      if (sin.length) rc.sinTalle = [...new Set(sin)].sort((x, y) => x - y);
      if (Object.keys(rc).length) colores[c.id] = rc;
    }
    if (Object.keys(colores).length) r.colores = colores;
    if (Object.keys(r).length) salida.productos[p.id] = r;
  }
  return salida;
}

// Pares por talle: solo claves "id|color|talle" que existen; número de 0 a 9999, o null para dejar de contar
function limpiarPares(entrada) {
  const salida = {};
  for (const [k, v] of Object.entries(entrada || {}).slice(0, 2000)) {
    const [id, cid, t] = String(k).split("|");
    const p = CATALOGO.productos.find(x => x.id === Number(id));
    if (!p || !(p.colores || []).some(c => c.id === cid) || !p.talles.includes(Number(t))) continue;
    if (v == null || v === "") { salida[`${p.id}|${cid}|${Number(t)}`] = null; continue; }
    const n = parseInt(v, 10);
    if (n >= 0 && n <= 9999) salida[`${p.id}|${cid}|${Number(t)}`] = n;
  }
  return salida;
}

// ---------- Productos y colores nuevos (cargados desde el editor) ----------
const texto = (v, max) => typeof v === "string" ? v.replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "";
const slug = t => texto(t, 60).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "").slice(0, 30);
const CATS = Object.keys(CATALOGO.envio.cajas).filter(c => c !== "bota-alta");
const precioOk = v => { const n = Math.round(Number(v)); return n > 0 && n <= 10000000 ? n : 0; };
const err = (m) => Object.assign(new Error(m), { status: 400 });

function limpiarColor(c, usados) {
  const nombre = texto(c && c.nombre, 60);
  if (!nombre) throw err("A cada color ponele un nombre (ej: Negro).");
  if (!aplicarAjustes.fotoSubida(c.foto)) throw err(`Falta la foto del color ${nombre}.`);
  let id = slug(nombre) || "color", n = 2;
  while (usados.has(id)) id = slug(nombre) + n++;
  usados.add(id);
  const hex = /^#[0-9a-f]{6}$/i.test(c.hex || "") ? c.hex : "#1C1C1C";
  const r = { id, nombre, hex, foto: c.foto };
  const precio = precioOk(c.precio); if (precio) r.precio = precio;
  return r;
}
// Pares por talle del formulario: { talle: número } → claves "id|color|talle". Vacío = no se lleva la cuenta.
function paresDe(id, cid, talles, entrada) {
  const out = {};
  for (const t of talles) {
    const v = entrada && entrada[t];
    if (v == null || v === "") continue;
    const n = parseInt(v, 10);
    if (n >= 0 && n <= 9999) out[`${id}|${cid}|${t}`] = n;
  }
  return out;
}
async function guardarExtra(extra) {
  await db.guardar(M.pre + "extra", extra);
  usarExtra(extra);
  olvidarCache();
}
async function nuevoProducto(body) {
  const e = body.producto || {};
  const nombre = texto(e.nombre, 120);
  if (!nombre) throw err("Poné el nombre del producto.");
  const cat = CATS.includes(e.cat) ? e.cat : null;
  if (!cat) throw err("Elegí la sección (botas, sandalias…).");
  const precio = precioOk(e.precio);
  if (!precio) throw err("Poné el precio.");
  const talles = [...new Set((Array.isArray(e.talles) ? e.talles : []).map(Number).filter(t => Number.isInteger(t) && t >= 17 && t <= 50))].sort((a, b) => a - b);
  if (!talles.length) throw err("Elegí al menos un talle.");
  const cols = Array.isArray(e.colores) ? e.colores.slice(0, 12) : [];
  if (!cols.length) throw err("Agregá al menos un color con su foto.");
  const usados = new Set(), colores = cols.map(c => limpiarColor(c, usados));
  const extra = await cargarExtra(true);
  // Número nuevo: uno más que el más alto de todos (también los ocultos y los cargados antes desde el editor)
  const id = Math.max(0, ...CATALOGO.productos.map(p => p.id)) + 1;
  const producto = { id, cat, nombre, desc: texto(e.desc, 400), precio, talles, colores, nuevoEditor: new Date().toISOString().slice(0, 10) };
  if (cat === "botas" && e.botaAlta) producto.caja = "bota-alta";
  const pares = {};
  cols.forEach((c, i) => Object.assign(pares, paresDe(id, colores[i].id, talles, c.pares)));
  await guardarExtra({ productos: [...(extra.productos || []), producto], colores: extra.colores || {} });
  if (Object.keys(pares).length) await db.cambiarPares(pares);
  return producto;
}
async function nuevoColor(body) {
  const id = Number(body.id);
  const extra = await cargarExtra(true);
  const p = CATALOGO.productos.find(x => x.id === id);
  if (!p) throw err("No encontré ese producto.");
  const color = limpiarColor(body.color || {}, new Set((p.colores || []).map(c => c.id)));
  const nuevos = extra.productos || [];
  const propio = nuevos.find(x => x.id === id);   // si el producto se cargó desde el editor, el color va adentro
  const sig = propio
    ? { productos: nuevos.map(x => x.id === id ? { ...x, colores: [...(x.colores || []), color] } : x), colores: extra.colores || {} }
    : { productos: nuevos, colores: { ...(extra.colores || {}), [id]: [...((extra.colores || {})[id] || []), color] } };
  await guardarExtra(sig);
  const pares = paresDe(id, color.id, p.talles, (body.color || {}).pares);
  if (Object.keys(pares).length) await db.cambiarPares(pares);
  return color;
}
// Foto: JPG en base64 (el editor ya la achica a 1400 × 1400). Se guarda con su huella como nombre, una sola vez.
async function guardarFoto(imagen) {
  const b64 = String(imagen || "").replace(/^data:image\/jpeg;base64,/, "");
  if (!/^[A-Za-z0-9+/]+=*$/.test(b64)) throw err("La foto no se pudo leer. Probá con otra.");
  const buf = Buffer.from(b64, "base64");
  if (buf.length < 2000 || buf[0] !== 0xFF || buf[1] !== 0xD8) throw err("La foto no se pudo leer. Probá con otra.");
  if (buf.length > 2500000) throw err("La foto es muy pesada. Probá con otra.");
  const codigo = require("crypto").createHash("sha256").update(buf).digest("hex").slice(0, 24);
  await db.comando("SET", "fotos:" + codigo, buf.toString("base64"), "NX");
  return `f/${codigo}.jpg`;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});

    if (req.method === "POST" && body.accion === "entrar") {
      return res.status(200).json({ permiso: await login(req, String(body.clave || "")) });
    }
    if (!permisoValido(req)) return res.status(401).json({ error: "Tu sesión venció. Volvé a entrar." });
    await cargarExtra();   // así se conocen los productos nuevos cargados desde el editor

    if (req.method === "GET") {
      return res.status(200).json({
        ajustes: await leerAjustes(),
        pedidos: await db.listarPedidos(),
        config: {
          baseDeDatos: db.hayDB(),
          mercadoPago: Boolean(process.env.MP_ACCESS_TOKEN),
          tarjetaEnPagina: Boolean(process.env.MP_ACCESS_TOKEN && process.env.MP_PUBLIC_KEY),
          zipnova: Boolean(process.env.ZIPNOVA_API_TOKEN && process.env.ZIPNOVA_API_SECRET && process.env.ZIPNOVA_ACCOUNT_ID),
          envioAutomatico: process.env.ZIPNOVA_CREAR_ENVIOS !== "no",
          zipnovaError: await db.leer(M.pre + "zipnova-error"),
          whatsapp: {
            ycloud: Boolean(process.env.YCLOUD_API_KEY && process.env.YCLOUD_WEBHOOK_SECRET),
            numero: Boolean(String(process.env.WHATSAPP_AVISOS_NUMERO || "").replace(/\D/g, "")),
            ia: Boolean(process.env.ANTHROPIC_API_KEY) && process.env.WHATSAPP_BOT !== "no",
            sinClaveIA: !process.env.ANTHROPIC_API_KEY,
            ycloudNumero: Boolean(String(process.env.YCLOUD_NUMERO || "").replace(/\D/g, "")),
            mismoNumero: Boolean(process.env.YCLOUD_NUMERO) && String(process.env.YCLOUD_NUMERO).replace(/\D/g, "") === String(process.env.WHATSAPP_AVISOS_NUMERO || "").replace(/\D/g, ""),
            evento: await db.leer(M.pre + "wa:estado:evento"),
            reenvio: await db.leer(M.pre + "wa:estado:reenvio"),
            error: await db.leer(M.pre + "wa:estado:error")
          },   // último error al cotizar (null = anda bien)
          emails: Boolean(process.env.RESEND_API_KEY && process.env.AVISOS_EMAIL),
          transferencia: Boolean(process.env.TRANSFERENCIA_ALIAS || process.env.TRANSFERENCIA_CBU)
        }
      });
    }
    if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
    if (!db.hayDB()) return res.status(503).json({ error: "Falta conectar la base de datos (Upstash) en Vercel para guardar cambios." });

    if (body.accion === "guardar") {
      const ajustes = limpiarAjustes(body.ajustes);
      await db.guardar(M.pre + "ajustes", ajustes);
      await db.cambiarPares(limpiarPares(body.pares));   // solo los talles que se tocaron: no pisa ventas recientes
      olvidarCache();
      return res.status(200).json({ ok: true, ajustes, pares: await db.leerPares() });
    }
    if (body.accion === "foto") return res.status(200).json({ foto: await guardarFoto(body.imagen) });
    if (body.accion === "nuevo-producto") {
      const producto = await nuevoProducto(body);
      return res.status(200).json({ ok: true, producto, ajustes: await leerAjustes() });
    }
    if (body.accion === "nuevo-color") {
      const color = await nuevoColor(body);
      return res.status(200).json({ ok: true, color, ajustes: await leerAjustes() });
    }
    // ---- Pestaña WhatsApp: lo que sabe el asistente, lo que aprendió de tus respuestas y la prueba ----
    if (String(body.accion || "").startsWith("wa-")) {
      const wa = require("./whatsapp.js").editor;
      if (body.accion === "wa-datos") {
        return res.status(200).json({ saber: await wa.leerSaber(), ejemplos: await wa.leerEjemplos(), ignorados: await wa.leerIgnorados(), ia: wa.iaActiva(), sinClaveIA: !process.env.ANTHROPIC_API_KEY,
          maxSaber: wa.MAX_SABER, maxEjemplos: wa.MAX_EJEMPLOS, enLaIA: wa.EJEMPLOS_EN_LA_IA });
      }
      if (body.accion === "wa-ignorar") return res.status(200).json({ ok: true, ignorados: await wa.guardarIgnorados(Array.isArray(body.lista) ? body.lista : []) });
      if (body.accion === "wa-saber") { await wa.guardarSaber(body.texto); return res.status(200).json({ ok: true }); }
      if (body.accion === "wa-ejemplos") {
        const lista = Array.isArray(body.ejemplos) ? body.ejemplos.slice(-wa.MAX_EJEMPLOS) : [];
        const n = await wa.agregarEjemplos(lista.map(e => ({ p: e && e.p, r: e && e.r, f: e && typeof e.f === "string" ? e.f.slice(0, 30) : undefined })), "chat");
        return res.status(200).json({ ok: true, sumados: n, ejemplos: await wa.leerEjemplos() });
      }
      if (body.accion === "wa-borrar") { await wa.borrarEjemplo(body.indice); return res.status(200).json({ ok: true, ejemplos: await wa.leerEjemplos() }); }
      if (body.accion === "wa-probar") {
        if (!process.env.ANTHROPIC_API_KEY) return res.status(400).json({ error: "Falta ANTHROPIC_API_KEY en Vercel: sin esa clave el asistente no puede pensar las respuestas." });
        const mensajes = (Array.isArray(body.mensajes) ? body.mensajes : []).slice(-20)
          .map(m => ({ role: m && m.role === "assistant" ? "assistant" : "user", content: String((m && m.content) || "").slice(0, 2000) }))
          .filter(m => m.content);
        while (mensajes.length && mensajes[0].role !== "user") mensajes.shift();
        if (!mensajes.length || mensajes[mensajes.length - 1].role !== "user") return res.status(400).json({ error: "Escribí un mensaje para probar." });
        const r = await wa.contestar(mensajes);
        return res.status(200).json({ texto: r.texto, derivar: r.derivar });
      }
      return res.status(400).json({ error: "Acción desconocida." });
    }
    if (body.accion === "estado") {
      if (!ESTADOS.includes(body.estado)) return res.status(400).json({ error: "Estado desconocido." });
      const numero = String(body.numero);
      const pedido = await db.buscarPedido(numero);
      if (!pedido) return res.status(404).json({ error: "No encontré ese pedido." });
      const cambios = { estado: body.estado };
      let aviso = "";
      if (pedido.metodo === "transferencia") {
        // Cancelado: los pares reservados vuelven al stock (una sola vez)
        if (body.estado === "cancelado" && pedido.stockReservado) {
          await moverStock(pedido.datos && pedido.datos.productos, numero, -1);
          cambios.stockReservado = false;
          aviso = "Los pares volvieron al stock.";
        }
        // Si se reactiva un pedido cancelado, se vuelven a reservar
        if (body.estado !== "cancelado" && pedido.estado === "cancelado" && pedido.stockReservado === false) {
          await moverStock(pedido.datos && pedido.datos.productos, numero);
          cambios.stockReservado = true;
        }
        // Pagado: se crea el envío en Zipnova, igual que con Mercado Pago
        const conZipnova = process.env.ZIPNOVA_API_TOKEN && process.env.ZIPNOVA_API_SECRET && process.env.ZIPNOVA_ACCOUNT_ID;
        const d = pedido.datos || {};
        // Y se le pide la opinión unos días después (una sola vez por pedido)
        if (body.estado === "pagado" && !pedido.opinionPedida && d.cliente && d.cliente.email) {
          await require("./_opiniones.js").pedirOpinion({ numero, email: d.cliente.email, nombre: d.cliente.nombre, productos: d.productos, retiro: d.entrega && d.entrega.tipo === "local" });
          cambios.opinionPedida = true;
        }
        if (body.estado === "pagado" && !pedido.envio && d.entrega && d.entrega.tipo !== "local" && d.entrega.zipnova && conZipnova && process.env.ZIPNOVA_CREAR_ENVIOS !== "no") {
          try {
            cambios.envio = await crearEnvioZipnova(numero, d);
            cambios.estado = "envio-creado"; cambios.envioError = undefined;
            aviso = "Envío creado en Zipnova.";
          } catch (err) {
            console.error("No se pudo crear el envío en Zipnova", numero, err.message);
            cambios.envioError = "No se pudo crear el envío automáticamente: crealo desde el panel de Zipnova.";
            aviso = cambios.envioError;
          }
        }
        // Club de puntos (Todo20): suma los puntos de la compra a la cuenta del cliente (una sola vez por pedido)
        if (body.estado === "pagado" && d.cliente) {
          const club = await require("./_puntos.js").sumarPorCompraWeb({ numero, telefono: d.cliente.telefono, monto: d.subtotal });
          if (club) aviso = [aviso, `Club de puntos: ${club.conCuenta ? `se le sumaron ${club.puntos} puntos.` : `ganó ${club.puntos} puntos (se le suman cuando se cree la cuenta con su celular).`}`].filter(Boolean).join(" ");
        }
      }
      await db.actualizarPedido(numero, cambios);
      return res.status(200).json({ ok: true, pedido: { ...pedido, ...cambios }, aviso });
    }
    return res.status(400).json({ error: "Acción desconocida." });
  } catch (e) {
    if (!e.status) console.error("Error en el editor", e);
    return res.status(e.status || 500).json({ error: e.status ? e.message : "Algo salió mal. Probá de nuevo." });
  }
};
