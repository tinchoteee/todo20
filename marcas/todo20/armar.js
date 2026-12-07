// Arma la tienda de TODO20 CALZADOS a partir de la de Nací Reina (mismo catálogo, mismo carrito y cobro,
// otro diseño y otros textos). Lo corre Vercel en el proyecto de Todo20:
//   Build Command:     node marcas/todo20/armar.js
//   Output Directory:  salida-todo20
// Variables del proyecto de Todo20 en Vercel: MARCA=todo20 (las funciones de api/ usan otro prefijo en la base de datos)
// y SITIO_URL (ej. https://todo20calzados.com). Los productos que Todo20 no vende van en productos.js → excluirEn.todo20.
"use strict";
const fs = require("fs");
const path = require("path");

const RAIZ = path.join(__dirname, "..", "..");
const SALIDA = path.join(RAIZ, "salida-todo20");
const AQUI = __dirname;
const SITIO = (process.env.SITIO_URL || "https://todo20calzados.vercel.app").replace(/\/+$/, "");
const DIRECCION = process.env.DIRECCION || "Av. de Mayo 1614, Ramos Mejía";
const INSTAGRAM = "https://www.instagram.com/todo20calzados.rm/";
const WHATSAPP = process.env.WHATSAPP_TODO20 || "5491169490396";   // WhatsApp del dueño (11 6949 0396), solo en Todo20

const MARCA = {
  id: "todo20", nombre: "Todo20", nombreLargo: "Todo20 Calzados", efectos3d: false, club: true,
  simbolos: ["●", "★", "✦", "●", "♥"], colores: ["#F26A0F", "#111111"], emoji: "🧡", instagram: INSTAGRAM,
  ...(WHATSAPP ? { whatsapp: WHATSAPP } : {})
};

// ---------- copiar archivos ----------
fs.rmSync(SALIDA, { recursive: true, force: true });
fs.mkdirSync(SALIDA, { recursive: true });
const copiar = (de, a = de) => fs.cpSync(path.join(RAIZ, de), path.join(SALIDA, a), { recursive: true });
["fotos", "img", "productos.js", "ajustes.js", "tienda.js", "estilos.css", "admin.js", "admin.css",
  // club de puntos (puntos.html para clientes, puntos-local.html para el local)
  "puntos.html", "puntos-local.html", "puntos.css", "puntos.js", "puntos-api.js", "puntos-local.js", "puntos-logica.js"]
  .filter(f => fs.existsSync(path.join(RAIZ, f))).forEach(f => copiar(f));
fs.copyFileSync(path.join(AQUI, "todo20.css"), path.join(SALIDA, "todo20.css"));
fs.copyFileSync(path.join(AQUI, "todo20.js"), path.join(SALIDA, "todo20.js"));
fs.copyFileSync(path.join(AQUI, "logo-todo20.png"), path.join(SALIDA, "img", "logo-todo20.png"));
if (fs.existsSync(path.join(AQUI, "compartir-todo20.jpg"))) fs.copyFileSync(path.join(AQUI, "compartir-todo20.jpg"), path.join(SALIDA, "img", "compartir-todo20.jpg"));

// ---------- reemplazos ----------
function reemplazar(html, pares) {
  for (const [a, b] of pares) {
    if (typeof a === "string" ? !html.includes(a) : !a.test(html)) throw new Error("No encontré en el HTML: " + a);
    html = typeof a === "string" ? html.split(a).join(b) : html.replace(a, b);
  }
  return html;
}
const marcaScript = `<script>window.MARCA=${JSON.stringify(MARCA)};</script>`;
const despuesProductos = `<script>CATALOGO.local=Object.assign({},CATALOGO.local,{direccion:${JSON.stringify(DIRECCION)}});</script>`;
const fuentes = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anton&family=Space+Grotesk:wght@400;500;600;700&display=swap">`;
const DESC = "Todo20 Calzados, Ramos Mejía: botas, zapatillas, sandalias y suecos a precio de local. Pagá con Mercado Pago o transferencia y recibilo en todo el país, o retiralo por Av. de Mayo 1614.";
const ldjson = JSON.stringify({
  "@context": "https://schema.org", "@type": "ShoeStore", name: "Todo20 Calzados", url: SITIO + "/",
  logo: SITIO + "/img/logo-todo20.png", image: SITIO + "/img/logo-todo20.png", description: DESC,
  address: { "@type": "PostalAddress", streetAddress: "Av. de Mayo 1614", addressLocality: "Ramos Mejía", addressRegion: "Buenos Aires", postalCode: "1704", addressCountry: "AR" },
  priceRange: "$$", currenciesAccepted: "ARS", paymentAccepted: "Tarjeta de crédito, tarjeta de débito, Mercado Pago, transferencia", sameAs: [INSTAGRAM]
});

let html = fs.readFileSync(path.join(RAIZ, "index.html"), "utf8");
html = reemplazar(html, [
  // cabecera: buscadores y redes
  [/<title>[^<]*<\/title>/, "<title>Todo20 Calzados | Botas, zapatillas y sandalias en Ramos Mejía</title>"],
  [/<meta name="description" content="[^"]*">/, `<meta name="description" content="${DESC}">`],
  [/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${DESC}">`],
  [/<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${DESC}">`],
  [/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="Todo20 Calzados · Todo lo que pisás.">`],
  [/<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="Todo20 Calzados · Todo lo que pisás.">`],
  [/<meta name="facebook-domain-verification"[^>]*>\n?/, ""],
  [/<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">${ldjson}</script>`],
  ['<link rel="icon" href="img/isotipo.svg" type="image/svg+xml">', '<link rel="icon" href="img/logo-todo20.png" type="image/png">'],
  ['<link rel="apple-touch-icon" href="img/logo.jpg">', '<link rel="apple-touch-icon" href="img/logo-todo20.png">'],
  ["img/compartir.jpg", "img/compartir-todo20.jpg"],
  ['<link rel="stylesheet" href="estilos.css">', `${fuentes}\n<link rel="stylesheet" href="estilos.css">\n<link rel="stylesheet" href="todo20.css">`],
  ['<script src="productos.js"></script>', `${marcaScript}\n<script src="productos.js"></script>\n${despuesProductos}`],
  // logos
  ['<div class="intro-logo"><img src="img/logo.jpg" alt="" width="1221" height="1005"></div>', '<div class="intro-logo"><img src="img/logo-todo20.png" alt="" width="600" height="600"></div>'],
  [/<a class="logo logo-nr"[\s\S]*?<\/a>/, '<a class="logo logo-t20" href="#" aria-label="Todo20 Calzados, inicio"><img src="img/logo-todo20.png" alt="" width="600" height="600"><span class="logo-t20-txt">TODO<b>20</b><small>Calzados</small></span></a>'],
  ['<div class="hero-logo"><img src="img/logo.jpg" alt="" width="1221" height="1005"></div>', '<div class="hero-logo"><img src="img/logo-todo20.png" alt="" width="600" height="600"></div>'],
  ['<img src="img/isotipo.svg" alt="" width="44" height="44">', '<img src="img/logo-todo20.png" alt="" width="44" height="44">'],
  // textos
  ["<h1>Pisá <em>fuerte.</em></h1>", "<h1>Todo lo que <em>pisás.</em></h1>"],
  ['<div class="wrap">\n        <div class="hero-txt">', '<div class="t20-gigante" aria-hidden="true"><span class="calado">Todo</span><span class="solido">20<span class="sello"><img src="img/logo-todo20.png" alt=""></span></span></div>\n      <div class="wrap">\n        <div class="hero-txt">'],
  [/<span>Pisá fuerte<\/span>/g, "<span>Todo lo que pisás</span>"],
  [/<i>♛<\/i>/g, "<i>●</i>"],
  ['<a href="#ayuda">Preguntas frecuentes</a>', '<a href="puntos.html">Club de puntos</a>\n      <a href="#ayuda">Preguntas frecuentes</a>'],
  [/<span class="hueco">Calzado con actitud<\/span>/g, '<span class="hueco">Precio de local</span>'],
  ["Calzado para <span class=\"hueco\">todos</span> los que <em>pisan fuerte</em> cada día.", "Calzado para <span class=\"hueco\">todos</span> los días, <em>al precio de siempre</em>."],
  ["https://www.instagram.com/nacireinacalzados/", INSTAGRAM],
  [/Av\. de Mayo 1600/g, "Av. de Mayo 1614"],
  [/https:\/\/nacireinacalzados\.com/g, SITIO],
  [/Nací Reina Calzados/g, "Todo20 Calzados"],
  [/Nací Reina/g, "Todo20"],
]);
// Club de puntos a la vista: botón en el encabezado y franja después del catálogo (todo20.js completa las reglas)
const ESTRELLA = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 2.5 2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z"/></svg>';
html = reemplazar(html, [
  ['<a class="btn-carrito btn-buscar" href="#catalogo" id="irABuscar"', `<a class="t20-club-btn" href="puntos.html" aria-label="Club de puntos: sumá puntos con cada compra">${ESTRELLA}<span>Club</span></a>\n    <a class="btn-carrito btn-buscar" href="#catalogo" id="irABuscar"`],
  ['    <div class="wrap">\n      <div class="ventajas">', `    <div class="wrap">
      <section class="t20-club" aria-labelledby="t20ClubTit">
        <div class="t20-club-txt">
          <p class="t20-club-chico">${ESTRELLA} Club Todo20 · gratis</p>
          <h2 id="t20ClubTit">Comprá. Sumá.<br><em>Llevatelo gratis.</em></h2>
          <p class="t20-club-regla" id="t20ClubRegla">Cada compra en el local o en la página suma puntos que cambiás por descuentos, medias y calzado gratis.</p>
          <a class="btn btn-rosa" href="puntos.html">Unirme al club</a>
          <a class="t20-club-ya" href="puntos.html">Ya soy socio: ver mis puntos</a>
        </div>
        <ul class="t20-club-premios" id="t20ClubPremios" aria-label="Premios del club"></ul>
      </section>
      <div class="ventajas">`],
]);

// cinta transportadora de calzado al final de la portada (la llena todo20.js) y su script
html = reemplazar(html, [
  [/(<div class="puntos" id="heroPuntos"[^>]*><\/div>\s*<\/div>\s*<\/div>)/, '$1\n      <div class="t20-cinta" aria-label="Novedades"><div class="t20-pista"></div></div>'],
  ['<script src="tienda.js"></script>', '<script src="tienda.js"></script>\n<script src="puntos-logica.js"></script>\n<script src="todo20.js"></script>'],
]);
fs.writeFileSync(path.join(SALIDA, "index.html"), html);

// Editor (mismo editor, con el nombre y el logo de Todo20; la contraseña es ADMIN_CLAVE del proyecto de Todo20)
let admin = fs.readFileSync(path.join(RAIZ, "admin.html"), "utf8");
admin = admin.split("img/isotipo.svg").join("img/logo-todo20.png").replace(/Nací Reina Calzados/g, "Todo20 Calzados").replace(/Nací Reina/g, "Todo20");
admin = admin.replace('<script src="productos.js"></script>', `${marcaScript}\n<script src="productos.js"></script>`);
fs.writeFileSync(path.join(SALIDA, "admin.html"), admin);

fs.writeFileSync(path.join(SALIDA, "robots.txt"), `User-agent: *\nAllow: /\nDisallow: /admin.html\nSitemap: ${SITIO}/sitemap.xml\n`);
fs.writeFileSync(path.join(SALIDA, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITIO}/</loc></url></urlset>\n`);
console.log("Todo20 armada en", SALIDA, "·", SITIO);
