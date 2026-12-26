// Precios y agotados actuales (los que se cargan desde el editor). La página los pide al abrir.
const { leerAjustes } = require("./_catalogo.js");

module.exports = async function handler(req, res) {
  const q = req.query || {};
  if (q.op === "salud") return require("./_salud.js")(req, res);   // /api/salud (ver vercel.json)
  if (q.op === "fondo") return require("./_fondo.js").handler(req, res);   // GitHub Actions: foto para cambiarle el fondo
  if (q.op === "foto") return foto(String(q.k || ""), res);        // /f/<código>.jpg (ver vercel.json)
  const ajustes = await leerAjustes();
  // Sin base de datos no se manda un stock vacío (volverían a verse agotados y sacados): la página usa el último que tenía
  if (ajustes.fallo) { res.setHeader("Cache-Control", "no-store"); return res.status(503).json({ error: "Stock no disponible" }); }
  // Se guarda 30 segundos en la red de Vercel: los cambios del editor se ven casi al instante
  res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=60");
  return res.status(200).json(ajustes);
};

// Fotos subidas desde el editor: se guardan en la base de datos y se sirven desde acá.
// El código es la huella de la foto, así que nunca cambia: Vercel y el navegador la guardan por un año.
async function foto(k, res) {
  const codigo = (/^([a-f0-9]{16,64})(\.jpg)?$/.exec(k) || [])[1];
  if (!codigo) return res.status(404).send("No existe");
  const db = require("./_db.js");
  try {
    const datos = db.hayDB() ? await db.comando("GET", "fotos:" + codigo) : null;
    if (!datos) { res.setHeader("Cache-Control", "no-store"); return res.status(404).send("No existe"); }
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable");
    return res.status(200).send(Buffer.from(datos, "base64"));
  } catch (e) {
    console.error("No se pudo leer la foto", codigo, e.message);
    res.setHeader("Cache-Control", "no-store");
    return res.status(500).send("Error");
  }
}
