// «Sin señal» de verdad: un puente local delante del servidor que la prueba corta. La página se abre por su dirección (puente.B) y, al cortar, cada pedido
// —también los del service worker— falla como sin red. context.setOffline no sirve para esto en el WebKit de Playwright: la navegación que el service
// worker debe atender revienta con «internal error» antes de llegar a él. Las cookies son las mismas (no distinguen puerto); lo guardado (service worker, caché, IndexedDB) es por dirección.
const net = require('net');
const puente = async (B) => {
  const destino = new URL(B), vivos = new Set(); let cortado = false;
  const s = net.createServer((c) => {
    if (cortado) return c.destroy();
    const d = net.connect(Number(destino.port), destino.hostname), fin = () => { c.destroy(); d.destroy(); vivos.delete(c); vivos.delete(d); };
    vivos.add(c).add(d); for (const x of [c, d]) { x.on('error', fin); x.on('close', fin); } c.pipe(d).pipe(c);
  });
  await new Promise((r) => s.listen(0, r));
  return { B: `http://localhost:${s.address().port}`, cortar: () => { cortado = true; vivos.forEach((x) => x.destroy()); }, volver: () => { cortado = false; }, cerrar: () => { vivos.forEach((x) => x.destroy()); s.close(); } };
};
module.exports = { puente };
