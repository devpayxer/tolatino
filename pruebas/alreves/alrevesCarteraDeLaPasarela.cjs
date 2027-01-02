// Prueba al revés del guardián carteraDeLaPasarela (1 ene, Comida: con qué se paga lo dice la pasarela).
const CA = 'apps/web/lib/pagos/carteras.ts', PA = 'apps/web/lib/pagos/pasarela.ts', PE = 'apps/web/lib/pedir.ts';
const bien = require('../lib/alreves-casos.cjs')('carteraDeLaPasarela', [
  [CA, 'const real = await pasarela.carteraDe(pm);', 'const real = dicha == null ? null : await pasarela.carteraDe(pm);', 'se pregunta siempre'],
  [CA, 'if (mira && !(await', 'if (dicha != null && mira && !(await', 'pasa por sus reglas'],
  [CA, 'return { ok: true, cartera: real };', 'return { ok: true, cartera: esCartera(dicha) ? dicha : null };', 'la que se devuelve'],
  [PE, 'const w = await carteraVale(b.id, p.pago?.cartera, pm,', 'const w = p.pago?.cartera == null ? { ok: true as const, cartera: null } : await carteraVale(b.id, p.pago?.cartera, pm,', 'pasa por carteraVale'],
  [PE, 'cartera = w.cartera;', 'cartera = (p.pago?.cartera ?? null) as Cartera | null;', 'lo que dijo la pasarela'],
  [PE, 'pm: pm ?? undefined, cartera });', 'pm: pm ?? undefined });', 'queda anotada'],
  [PA, '(e.estado === 400 || e.estado === 404) ? null', 'e.estado < 500 ? null', 'no se da por tarjeta'],
]);
console.log(bien ? '✓ todos los defectos se cazaron' : '✗ algún defecto no se cazó');
process.exit(bien ? 0 : 1);
