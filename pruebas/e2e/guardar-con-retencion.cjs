// 25 dic (dinero) · Lo que se guarda con dinero retenido, motor por motor, con la base cortándose al guardar:
//   1 · se retiene, no se guarda y se repite con la misma llave: queda UNA operación y su retención está VIVA en el banco (nunca la que se acaba de soltar);
//   2 · dos toques a la vez con la misma llave, el primero no guarda y su suelta tarda: lo mismo. Ninguna operación en pie con la retención cancelada, y nada suelto en la tarjeta;
//   3 · la suelta no contesta: la alerta de «no se pudo soltar» no queda abierta sobre la retención de una operación guardada.
// Cuenta retenciones, no textos. Corre dos veces seguidas. Uso: node pruebas/e2e/guardar-con-retencion.cjs [motor…]
const { q, J, dormir, M, plan, cortaUna, seguro, alertas, cuenta } = require('../lib/motores-dinero.cjs');
const { ok, corre } = cuenta(), VIVA = new Set(['requires_capture', 'succeeded']);
const TODOS = ['viaje', 'precio', 'evp', 'noche', 'insc', 'fiesta', 'envio', 'pagado', 'apartadoPlan', 'cuota', 'estimado', 'extra', 'merc', 'mayor'], QUE = process.argv.slice(2).length ? process.argv.slice(2) : TODOS;
const foto = async (x) => { const sims = await x.C.sims(), pagos = (await x.C.pagos()).slice(x.previo ?? 0), st = (pi) => sims.find((s) => s.id === pi)?.st, previas = new Set((await x.C.pagos()).slice(0, x.previo ?? 0).map((p) => p.pi));
  return { n: pagos.length, viva: pagos.every((p) => !['held', 'captured'].includes(p.st) || VIVA.has(st(p.pi))), sueltas: sims.filter((s) => s.st === 'requires_capture' && !previas.has(s.id) && !pagos.some((p) => p.pi === s.id)).length, falsas: (await alertas(pagos)).filter((a) => a.s.startsWith('suelta:')).length, pagos: pagos.map((p) => `${p.st}/${st(p.pi)}`) }; };
const buena = (f) => f.n === 1 && f.viva && f.sueltas === 0 && f.falsas === 0;
corre(async () => {
  for (const m of QUE) { console.log(m);
    { const x = await M[m](), k = await x.llave(), pm = await x.C.tarjeta(), fin = cortaUna(), a = await seguro(x.toca(pm, k)), n = fin(), b = await seguro(x.toca(pm, k)), f = await foto(x);
      ok(n >= 1 && !a.ok && b.ok && buena(f), 'no se guarda y se repite: una operación con su retención viva', { n, a, b, f }); }
    { const x = await M[m](), k = await x.llave(), pm = await x.C.tarjeta(), fin = cortaUna(); plan.liberar = async (pi, suelta) => { await dormir(900); return suelta(pi); };
      const D = await Promise.all([1, 2].map(() => seguro(x.toca(pm, k)))); await dormir(950); const n = fin(); plan.liberar = null; if (!D.some((r) => r.ok)) D.push(await seguro(x.toca(pm, k)));
      const f = await foto(x); ok(n >= 1 && D.some((r) => r.ok) && buena(f), 'dos a la vez y la suelta del primero tarda: lo mismo', { n, D, f }); }
    { const x = await M[m](), k = await x.llave(), pm = await x.C.tarjeta(), fin = cortaUna(); plan.liberar = async () => ({ ok: false, codigo: 'red' });
      await seguro(x.toca(pm, k)); fin(); plan.liberar = null; const b = await seguro(x.toca(pm, k)), f = await foto(x); ok(b.ok && buena(f), 'la suelta no contesta y se repite: sin retención de más ni alerta falsa', { b, f }); }
  }
});
