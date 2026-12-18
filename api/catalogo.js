// Catálogo para Meta (Facebook/Instagram) y Google Merchant Center: una planilla CSV que se arma sola
// con los productos activos, sus precios y agotados del editor. Meta y Google la leen todos los días desde
// https://nacireinacalzados.com/api/catalogo  (un ítem por modelo; el id es el mismo que manda el Píxel).
// ?formato=google: un ítem por COLOR (para Google Shopping: "texanas blancas" encuentra la bota en blanco, con su foto y su precio).
// ?formato=sitemap: /sitemap.xml.  ?formato=pagina: las páginas para Google de cada sección (/sandalias) y producto
// (/sandalias-bali-114), con título, texto, precios y ficha de producto ya escritos en la página (rewrites en vercel.json).
const fs = require("fs");
const path = require("path");
const M = require("./_marca.js");
const CATALOGO = require("../productos.js");
const { productosActuales } = require("./_catalogo.js");
const aplicarAjustes = require("../ajustes.js");

const BASE = M.web + "/";
const W = BASE.replace("://nacireinacalzados.com", "://www.nacireinacalzados.com");   // el sitio final es con www (sin www redirige)
const NOMBRE_CAT = { botas: "Botas", borcegos: "Borcegos", chavitos: "Chavitos", zapatos: "Zapatos", zapatillas: "Zapatillas", sandalias: "Sandalias", suecos: "Suecos" };
const SEO_CAT = (CATALOGO.seo && CATALOGO.seo.categorias) || {};
const celda = v => {
  const s = String(v == null ? "" : v).replace(/\s+/g, " ").trim();
  return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const url = f => W + String(f).split("/").map(encodeURIComponent).join("/");
const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const pesos = n => "$" + Math.round(n).toLocaleString("es-AR");
const json = o => JSON.stringify(o).replace(/</g, "\\u003c");
const linkProducto = p => W + aplicarAjustes.slugProducto(p);
const coloresDe = p => (p.colores || []).filter(c => !c.oculto);
const fotoColor = (p, c) => (c && c.foto) || p.foto || "";
const colorAgotado = (p, c) => p.agotado || c.agotado || (p.talles || []).every(t => (c.sinTalle || []).includes(t));
const tallesTxt = t => t.length ? (t.length === 1 ? `Talle ${t[0]}.` : `Talles del ${t[0]} al ${t[t.length - 1]}.`) : "";
const pctT = () => Number((CATALOGO.transferencia || {}).porcentaje) || 0;

function descripcion(p, colores) {
  return [
    p.desc || p.nombre,
    colores.length ? `Colores: ${colores.map(c => c.nombre).join(", ")}.` : "",
    tallesTxt(p.talles || []),
    "Envíos a todo el país o retiro en Ramos Mejía.",
    pctT() ? `${pctT()}% OFF pagando con transferencia.` : ""
  ].filter(Boolean).join(" ");
}

// ---------- Páginas para Google ----------
let plantilla = null;
async function leerPlantilla(req) {
  if (plantilla) return plantilla;
  try { plantilla = fs.readFileSync(path.join(process.cwd(), "index.html"), "utf8"); return plantilla; } catch (e) { /* si no vino con la función, se pide a la web */ }
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  const r = await fetch(`https://${host}/index.html`);
  if (!r.ok) throw new Error("index.html " + r.status);
  plantilla = await r.text();
  return plantilla;
}
function armarPagina(html, { titulo, desc, canon, imagen, ld, bloque }) {
  const meta = (attr, nombre, valor) => { html = html.replace(new RegExp(`(<meta ${attr}="${nombre}" content=")[^"]*(")`), `$1${esc(valor)}$2`); };
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(titulo)}</title>`);
  html = html.replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${esc(canon)}$2`);
  meta("name", "description", desc);
  meta("property", "og:url", canon);
  meta("property", "og:title", titulo);
  meta("property", "og:description", desc);
  meta("name", "twitter:title", titulo);
  meta("name", "twitter:description", desc);
  if (imagen) {
    meta("property", "og:image", imagen);
    meta("property", "og:image:alt", titulo);
    html = html.replace(/<meta property="og:image:(width|height)" content="[^"]*">\n?/g, "");
  }
  html = html.replace("</head>", ld.map(o => `<script type="application/ld+json">${json(o)}</script>`).join("\n") + "\n</head>");
  return html.replace("<main>", "<main>\n" + bloque);
}
function migas(items) {
  return { "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: items.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) };
}
function paginaCategoria(html, cat, info, productos) {
  const lista = productos.filter(p => p.cat === cat && aplicarAjustes.rangoDe(p)).sort((a, b) => (a.agotado - b.agotado) || (b.id - a.id));
  const canon = W + info.slug;
  const titulo = `${info.titulo} en Ramos Mejía | ${M.nombreLargo} · Envíos a todo el país`;
  const desc = `${info.texto} ${lista.length} modelos${pctT() ? `, ${pctT()}% OFF con transferencia` : ""}.`;
  const primera = lista.map(p => fotoColor(p, coloresDe(p)[0])).find(Boolean);
  const items = lista.map(p => {
    const r = aplicarAjustes.rangoDe(p), cols = coloresDe(p);
    return `<li><a href="/${aplicarAjustes.slugProducto(p)}">${esc(p.nombre)}</a> · ${r.min === r.max ? pesos(r.min) : "desde " + pesos(r.min)}${cols.length > 1 ? ` · ${esc(cols.map(c => c.nombre).join(", "))}` : ""}${p.agotado ? " · agotado" : ""}</li>`;
  }).join("");
  const bloque = `<section class="seo-bloque wrap" id="seoBloque" data-cat="${esc(cat)}"><h1>${esc(info.titulo)} en Ramos Mejía</h1><p>${esc(info.texto)}</p><ul class="seo-lista">${items}</ul></section>`;
  const ld = [
    { "@context": "https://schema.org", "@type": "CollectionPage", name: info.titulo, description: desc, url: canon,
      mainEntity: { "@type": "ItemList", numberOfItems: lista.length, itemListElement: lista.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: linkProducto(p), name: p.nombre })) } },
    migas([["Inicio", W], [info.titulo, canon]])
  ];
  return armarPagina(html, { titulo, desc, canon, imagen: primera && url(primera), ld, bloque });
}
function paginaProducto(html, p) {
  const cols = coloresDe(p), r = aplicarAjustes.rangoDe(p), info = SEO_CAT[p.cat];
  const canon = linkProducto(p);
  const colorTxt = cols.length === 1 ? ` ${cols[0].nombre.toLowerCase()}` : "";
  const titulo = `${p.nombre}${colorTxt} | ${M.nombreLargo} · ${info ? info.titulo : (NOMBRE_CAT[p.cat] || "Calzado")} en Ramos Mejía`;
  const desc = [p.desc || p.nombre, r ? (r.min === r.max ? pesos(r.min) + "." : `Desde ${pesos(r.min)}.`) : "",
    cols.length > 1 ? `Colores: ${cols.map(c => c.nombre).join(", ")}.` : "", tallesTxt(p.talles || []),
    "Envíos a todo el país o retiro gratis en Ramos Mejía."].filter(Boolean).join(" ");
  const foto = fotoColor(p, cols[0]);
  const variantes = (cols.length ? cols : [null]).map(c => {
    const precio = aplicarAjustes.precioDe(p, c && c.id);
    const f = fotoColor(p, c);
    return {
      "@type": "Product", name: c ? `${p.nombre} ${c.nombre}` : p.nombre, sku: c ? `${p.id}-${c.id}` : String(p.id),
      ...(c ? { color: c.nombre } : {}), ...(f ? { image: url(f) } : {}), description: p.desc || p.nombre,
      brand: { "@type": "Brand", name: M.nombreLargo },
      offers: precio > 0 ? { "@type": "Offer", url: c ? `${canon}?c=${encodeURIComponent(c.id)}` : canon, priceCurrency: "ARS", price: precio,
        itemCondition: "https://schema.org/NewCondition",
        availability: c && colorAgotado(p, c) || (!c && p.agotado) ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
        seller: { "@type": "Organization", name: M.nombreLargo } } : undefined
    };
  });
  const ld = [
    cols.length > 1
      ? { "@context": "https://schema.org", "@type": "ProductGroup", name: p.nombre, description: desc, url: canon, productGroupID: String(p.id),
          brand: { "@type": "Brand", name: M.nombreLargo }, ...(foto ? { image: url(foto) } : {}), variesBy: ["https://schema.org/color"], hasVariant: variantes }
      : { "@context": "https://schema.org", ...variantes[0], name: p.nombre, description: desc, url: canon },
    migas([["Inicio", W], ...(info ? [[info.titulo, W + info.slug]] : []), [p.nombre, canon]])
  ];
  const bloque = `<section class="seo-bloque wrap" id="seoBloque" data-producto="${p.id}">` +
    `<p class="seo-migas"><a href="/">Inicio</a>${info ? ` / <a href="/${info.slug}">${esc(info.titulo)}</a>` : ""}</p>` +
    `<h1>${esc(p.nombre)}</h1>${foto ? `<img src="/${esc(foto)}" alt="${esc(p.nombre)}" width="400" height="400">` : ""}` +
    `<p>${esc(desc)}</p>${cols.length ? `<ul class="seo-lista">${cols.map(c => {
      const pr = aplicarAjustes.precioDe(p, c.id);
      return `<li>${esc(c.nombre)}${pr > 0 ? " · " + pesos(pr) : ""}${colorAgotado(p, c) ? " · agotado" : ""}</li>`;
    }).join("")}</ul>` : ""}</section>`;
  return armarPagina(html, { titulo, desc, canon, imagen: foto && url(foto), ld, bloque });
}
async function pagina(req, res, productos) {
  const q = req.query || {};
  let html;
  try { html = await leerPlantilla(req); }
  catch (e) { console.error("Sin plantilla para la página", e.message); res.setHeader("Location", "/"); return res.status(302).end(); }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=600, stale-while-revalidate=86400");
  const slug = String(q.slug || "").toLowerCase();
  const cat = Object.keys(SEO_CAT).find(k => SEO_CAT[k].slug === slug);
  if (cat) return res.status(200).send(paginaCategoria(html, cat, SEO_CAT[cat], productos));
  const m = slug.match(/-(\d+)$/);
  const p = m && productos.find(x => x.id === +m[1]);
  if (!p) return res.status(404).send(html.replace(/<title>[^<]*<\/title>/, `<title>No encontramos esa página | ${esc(M.nombreLargo)}</title>`).replace("</head>", '<meta name="robots" content="noindex">\n</head>'));
  const justo = aplicarAjustes.slugProducto(p);
  if (slug !== justo) {   // cambió el nombre: se manda a la dirección nueva (la vieja sigue sirviendo)
    const resto = new URLSearchParams(q); resto.delete("formato"); resto.delete("slug");
    res.setHeader("Location", "/" + justo + (resto.toString() ? "?" + resto : ""));
    return res.status(301).end();
  }
  return res.status(200).send(paginaProducto(html, p));
}

module.exports = async function handler(req, res) {
  const productos = (await productosActuales()).filter(p => !p.oculto);
  const formato = req.query && req.query.formato;
  if (formato === "pagina") return pagina(req, res, productos);
  // /sitemap.xml (rewrite en vercel.json): la lista de páginas para Google: inicio, secciones y un link por producto activo.
  if (formato === "sitemap") {
    const loc = u => `  <url><loc>${u.replace(/&/g, "&amp;")}</loc></url>`;
    const conPrecio = productos.filter(p => aplicarAjustes.rangoDe(p));
    const cats = Object.keys(SEO_CAT).filter(k => conPrecio.some(p => p.cat === k)).map(k => W + SEO_CAT[k].slug);
    const urls = [W, ...cats, ...(CATALOGO.clubPausado ? [] : [W + "club"]), ...conPrecio.map(linkProducto)];
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    return res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(loc).join("\n")}\n</urlset>\n`);
  }
  const google = formato === "google";
  const cols = google
    ? ["id", "item_group_id", "title", "description", "availability", "condition", "price", "link", "image_link", "additional_image_link", "brand", "identifier_exists", "google_product_category", "product_type", "color", "size"]
    : ["id", "title", "description", "availability", "condition", "price", "link", "image_link", "additional_image_link", "brand", "google_product_category", "product_type", "color", "size"];
  const filas = [cols.join(",")];
  for (const p of productos) {
    const colores = coloresDe(p);
    const rango = aplicarAjustes.rangoDe(p);
    if (!rango) continue;                                   // sin precio no se publica
    const fotos = [...new Set(colores.map(c => c.foto).concat(p.foto || []).filter(Boolean))].sort((a, b) => /\.webp$/i.test(a) - /\.webp$/i.test(b));   // Meta prefiere JPG
    if (!fotos.length) continue;
    const talles = p.talles || [];
    const tipo = `Calzado > ${NOMBRE_CAT[p.cat] || p.cat}`;
    if (google) {
      // Un ítem por color: título con el color ("Bota texana bordada Blanco"), su foto, su precio y si está agotado.
      for (const c of (colores.length ? colores : [null])) {
        const precio = aplicarAjustes.precioDe(p, c && c.id);
        const foto = fotoColor(p, c) || fotos[0];
        if (!(precio > 0) || !foto) continue;
        filas.push([
          c ? `${p.id}-${c.id}` : p.id, p.id, c ? `${p.nombre} ${c.nombre}` : p.nombre, descripcion(p, colores),
          (c ? colorAgotado(p, c) : p.agotado) ? "out of stock" : "in stock", "new", `${precio.toFixed(2)} ARS`,
          linkProducto(p) + (c ? "?c=" + encodeURIComponent(c.id) : ""), url(foto),
          fotos.filter(f => f !== foto).slice(0, 9).map(url).join(","), M.nombreLargo, "no", 187, tipo,
          c ? c.nombre : "", talles.join("/")
        ].map(celda).join(","));
      }
      continue;
    }
    filas.push([
      p.id,
      p.nombre,
      descripcion(p, colores),
      p.agotado ? "out of stock" : "in stock",
      "new",
      `${rango.min.toFixed(2)} ARS`,
      `${BASE}?p=${p.id}`,
      url(fotos[0]),
      fotos.slice(1, 10).map(url).join(","),
      M.nombre,
      187,                                                    // Google: Indumentaria y accesorios > Calzado
      tipo,
      colores.map(c => c.nombre).join("/"),
      talles.join("/")
    ].map(celda).join(","));
  }
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  return res.status(200).send("﻿" + filas.join("\n"));
};
