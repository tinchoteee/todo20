// Marca de esta tienda. El mismo código sirve a dos tiendas (dos proyectos de Vercel sobre este repo):
//  - Nací Reina (por defecto, sin la variable MARCA)
//  - Todo20 Calzados (variable de Vercel MARCA=todo20)
// Cada una guarda sus datos en Redis con su propio prefijo, así no se mezclan pedidos, stock ni precios.
const CATALOGO = require("../productos.js");

const todo20 = (process.env.MARCA || "").toLowerCase() === "todo20";
const web = (process.env.SITIO_URL || (todo20 ? "https://todo20calzados.vercel.app" : "https://nacireinacalzados.com")).replace(/\/+$/, "");

const M = todo20 ? {
  id: "todo20", pre: "todo20:", nombre: "Todo20", nombreLargo: "Todo20 Calzados", web,
  descriptor: "TODO20", emoji: "🧡", color: "#F26A0F", gris: "#6b5a4e"
} : {
  id: "nacireina", pre: "nacireina:", nombre: "Nací Reina", nombreLargo: "Nací Reina Calzados", web,
  descriptor: "NACI REINA", emoji: "👑", color: "#E0157F", gris: "#6E4A5E"
};

// Todo20 muestra la dirección real del local
if (todo20) CATALOGO.local = { ...CATALOGO.local, direccion: process.env.DIRECCION || "Av. de Mayo 1614, Ramos Mejía" };

// WhatsApp que se muestra a los clientes (Todo20 usa el del dueño, 11 6949 0396; Nací Reina el de productos.js)
M.whatsapp = todo20 ? (process.env.WHATSAPP_TODO20 || "5491169490396") : CATALOGO.whatsapp;

// Productos que esta marca no vende (productos.js → excluirEn)
const excluidos = new Set(((CATALOGO.excluirEn || {})[M.id] || []).map(Number));
M.vende = p => !excluidos.has(Number(p.id));

module.exports = M;
