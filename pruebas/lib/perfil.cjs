// Un contexto con perfil EN DISCO, como el navegador de una persona: caché HTTP y service worker guardados. El contexto normal de Playwright es temporal
// y su WebKit no reusa del caché lo adelantado (comprobado: lo vuelve a pedir; con perfil en disco, no). Cada llamada estrena perfil; al cerrar se borra.
const fs = require('fs'), os = require('os'), path = require('path');
const perfil = async (br, opciones) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-perfil-'));
  const c = await require('playwright')[br.browserType().name()].launchPersistentContext(dir, opciones);
  // El navegador sigue escribiendo un momento después de cerrar: se reintenta y, si no se deja, queda en /tmp.
  c.on('close', () => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* temporal */ } });
  return c;
};
module.exports = { perfil };
