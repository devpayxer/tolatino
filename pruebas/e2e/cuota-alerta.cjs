// 25 dic (dinero) · La alerta de una cuota de un apartado que el banco no dejó cobrar, por el barrido ENTERO y dos vueltas seguidas: abierta mientras se deba; se cierra sola al pagarla (otra tarjeta o la
//   tienda, en el acto) o al cancelar el plan, y no se reabre; si falta o se cerró sola antes de tiempo, vuelve, aunque sea lo único del negocio y tenga más de 30 días; la que cerró el equipo a mano no se toca.
// Uso: node pruebas/e2e/cuota-alerta.cjs
const { q, q1, lib, M, PAS, plan: PL, cancela, alertas, cuenta, dormir } = require('../lib/motores-dinero.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs'), { sql } = require('../lib/negocio-nuevo.cjs');
const { ok, corre } = cuenta(), LAY = lib('layaway'), UNO = lib('barrido-uno'), mios = new Set();
// El barrido de verdad, con todas sus tareas; en la del dinero, de la lista que él arma se recorren solo los negocios de esta prueba (los demás son de otras).
class Fallos extends UNO.Fallos { async cada(L, n, f) { return super.cada(this.tarea === 'dinero' ? L.filter((b) => mios.has(b)) : L, n, f); } }
const B = cargarApp('apps/web/lib/barrido.ts', { 'apps/web/lib/db.ts': lib('db'), 'apps/web/lib/pagos/pasarela.ts': PAS, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
  'next/headers': { cookies: async () => ({ get: () => undefined, set() {}, delete() {} }), headers: async () => new Map([['host', 'pruebas.local']]) }, 'apps/web/lib/barrido-uno.ts': { ...UNO, Fallos } });
const vuelta = async () => { for (let i = 0; i < 120; i++) { const r = await B.barridoCentral(); if (r.corrio) return r.tareas.filter((t) => !t.ok && /^(dinero|layaway|deudas|dineroAlertas)$/.test(t.name)); await dormir(1000); } throw new Error('otro barrido no soltó el candado'); };
const dos = async () => [...await vuelta(), ...await vuelta()];
const fila = async (x) => (await x.C.pagos()).find((p) => p.kind === 'balance'), viva = async (x) => (await alertas([await fila(x)])).length;
const notas = async (x) => (await q(`select n.action as a from money_alert_notes n join money_alerts a on a.id = n.alert_id where a.kind = 'hold_stuck' and a.subject_id = $1 order by n.at, n.id`, [`cobrar:${(await fila(x)).id}`])).rows.map((r) => r.a).join();
const muere = async (x) => { PL.cobrar = cancela; try { return await x.toca(await x.C.tarjeta()); } finally { PL.cobrar = null; } };
const nueva = async () => { const x = await M.cuota({ tienda: `cu${mios.size}` }); mios.add(x.b); const r = await muere(x); if (r.ok || (await fila(x)).st !== 'released' || await viva(x) !== 1) throw new Error(`no quedó suelta y con su alerta: ${JSON.stringify([r, await fila(x)])}`); return x; };
// Sin nada reciente ni retenido: solo la cuota.
const vieja = (x) => sql(`set session_replication_role = replica; update operations set updated_at = now() - interval '45 days', confirmed_at = now() - interval '45 days' where number = '${x.num}'`); // sin el disparador que pone la hora de hoy
const nota = async (x, accion) => q(`insert into money_alert_notes (alert_id, action, staff_id, note) select a.id, $2, case when $2 = 'resuelta_sola' then null else $3::uuid end, 'prueba' from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = $1`, [`cobrar:${(await fila(x)).id}`, accion, x.du]);
corre(async () => {
  const debe = await nueva(), tarjeta = await nueva(), tienda = await nueva(), cancelada = await nueva(), repetida = await nueva(), sola = await nueva(), mano = await nueva();
  for (const x of [debe, sola, mano]) await vieja(x);
  await nota(sola, 'resuelta_sola'); await nota(mano, 'resuelta');
  const r1 = await muere(repetida); await nota(repetida, 'resuelta_sola'); const r2 = await muere(repetida);
  ok(!r1.ok && !r2.ok && await viva(repetida) === 1, 'el segundo y el tercer intento de la misma cuota tampoco entran: la alerta sigue siendo una y está abierta', { r1, r2, n: await notas(repetida) });
  const L0 = await B.negociosConRetenido(); ok(L0.includes(sola.b) && !L0.includes(debe.b) && !L0.includes(mano.b), 'el barrido va al negocio que solo tiene una cuota sin alerta, y no por la que ya la tiene o cerró el equipo', [sola, debe, mano].map((x) => L0.includes(x.b)));
  const f1 = await dos();
  ok(!f1.length && await viva(debe) === 1 && await notas(debe) === '', 'dos vueltas del barrido y se sigue debiendo: la alerta sigue abierta', { f1, n: await notas(debe) });
  ok(await viva(sola) === 1 && await notas(sola) === 'resuelta_sola,reabierta_sola', 'la que se había cerrado sola antes de tiempo vuelve, una vez, aunque sea lo único del negocio y tenga más de 30 días', await notas(sola));
  ok(await viva(mano) === 0 && await notas(mano) === 'resuelta', 'la que cerró el equipo a mano no se reabre', await notas(mano));
  // Se paga, o el apartado se cierra.
  const a = await tarjeta.toca(await tarjeta.C.tarjeta()), va = await viva(tarjeta), b = await LAY.pagoEnTienda(tienda.b, tienda.num, 1, tienda.du), vb = await viva(tienda), v2 = await repetida.toca(await repetida.C.tarjeta());
  ok(a.ok && va === 0 && v2.ok && await viva(repetida) === 0, 'al pagarla con otra tarjeta se cierra en el acto', { a, va, v2 }); ok(b.ok && vb === 0, 'y al pagarla en la tienda, también', { b, vb });
  const c = await LAY.cancelarPlan({ numero: cancelada.num, userId: cancelada.C.id, visto: 1000 }, 'user', cancelada.C.id), f2 = await dos();
  ok(c.ok && !f2.length && await viva(cancelada) === 0 && await notas(cancelada) === 'resuelta_sola', 'al cancelar el plan se cierra sola', { c, f2, n: await notas(cancelada) });
  ok(await notas(tarjeta) === 'resuelta_sola' && await notas(tienda) === 'resuelta_sola' && await viva(repetida) === 0, 'y ninguna de las pagadas se reabre en dos vueltas más', [await notas(tarjeta), await notas(tienda), await notas(repetida)]);
  ok(await viva(debe) === 1 && await notas(sola) === 'resuelta_sola,reabierta_sola', 'las que se deben siguen abiertas, sin avisar otra vez');
  const n = (await q1(`select count(*)::int as n from money_alerts where kind = 'hold_stuck' and subject_id = any($1::text[])`, [await Promise.all([debe, tarjeta, tienda, cancelada, repetida, sola, mano].map(async (x) => `cobrar:${(await fila(x)).id}`))])).n; ok(n === 7, 'una sola alerta por cobro', n);
});
