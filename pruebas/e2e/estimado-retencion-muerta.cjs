// 25 dic (dinero) · El banco soltó lo retenido de un estimado con la cita en pie: deja de contar como retenido, se puede anotar en persona, no se vuelve a retener solo y al cerrar no se da
// por cobrado en la tarjeta. Y si el «no» llega justo al cobrar, se les dice a los dos. Corre dos veces seguidas. Uso: node pruebas/e2e/estimado-retencion-muerta.cjs
const { q, q1, lib, M, cancela, avisos, alertas, cuenta } = require('../lib/motores-dinero.cjs');
const { ok, corre } = cuenta(), E = lib('estimados'), F = lib('citas-flujo'), D = lib('cobro-dicho'), A = lib('acceso-db');
const op = async (x) => (await q1(`select id::text as o from operations where number = $1`, [x.num])).o;
const din = async (x) => { const o = await op(x); return A.txAcceso({ sistema: 'estimados' }, async (c) => (await E.estadoEstimado(c, o)).dinero); };
const aprobado = async () => { const x = await M.estimado(), r = await x.toca(await x.C.tarjeta()); if (!r.ok) throw new Error(JSON.stringify(r)); return x; };
const mira = async (x) => { await q(`update payments set held_at = now() - interval '5 minutes', hold_checked_at = '2000-01-01' where operation_id = $1::bigint`, [await op(x)]); for (let i = 0; i < 40; i++) { await D.vigilarRetenciones().catch(() => {}); if ((await x.C.pagos())[0].fallo) return; await q(`update payments set hold_checked_at = null where operation_id = $1::bigint and failure_code is null`, [await op(x)]); } };
const paso = (x, p) => F.citaPaso(x.b, x.num, p, x.du);
corre(async () => {
  console.log('1 · La cita sigue en pie');
  { const x = await aprobado(), a = await din(x); await cancela((await x.C.pagos())[0].pi); await mira(x);
    const b = await din(x), n = (await x.C.sims()).length;
    ok(a.retenido > 0 && a.cierre.tarjeta > 0 && b.retenido === 0 && b.cierre.tarjeta === 0 && b.cierre.local === a.cierre.tarjeta + a.cierre.local && b.liberado === a.retenido, 'deja de contar como retenido y pasa a pagarse en persona', { a, b });
    await q(`update payments set held_at = now() - interval '166 hours' where operation_id = $1::bigint`, [await op(x)]); await E.renovarRetenciones(x.b);
    ok((await x.C.sims()).length === n && !(await q1(`select 1 as s from hold_renewals where operation_id = $1::bigint`, [await op(x)])), 'no se vuelve a retener sola', await x.C.pagos());
    const p = await E.anotarMostrador(x.b, x.num, x.du, 'cash', b.cierre.local); ok(p.ok && (await din(x)).cierre.local === 0, 'el negocio puede anotar que le pagó en persona', p);
    await q(`update operations set status_detail = 'ready' where number = $1`, [x.num]); const e = await paso(x, 'entregado'), g = await x.C.pagos(), ev = (await q(`select note->>'es' as n from operation_events where operation_id = $1::bigint and kind = 'settled'`, [await op(x)])).rows.map((y) => y.n);
    ok(e.ok && g.every((y) => y.st === 'released') && (await x.C.sims()).every((s) => !s.cap) && ev.length === 1 && !/en tarjeta/.test(ev[0]), 'al entregar no se cobra ni se dice «en tarjeta»', { e, g, ev });
    ok((await avisos(x)).some((y) => y.a === 'persona' && y.tpl === 'cita_entregada'), 'y el aviso de la entrega sí sale', await avisos(x)); }
  console.log('1b · Muere con su renovación ya mandada y sin respuesta');
  { const x = await aprobado(), o = await op(x), p = (await x.C.pagos())[0]; await cancela(p.pi); await mira(x);
    await q(`update payments set held_at = now() - interval '166 hours' where id = $1::bigint`, [p.id]);
    await q(`insert into hold_renewals (payment_id, kind, operation_id, business_id, city_id, amount_cents, fee_cents, idem_key, old_held_at) select id, 'estimado', operation_id, business_id, city_id, held_cents, 0, 'renov-' || id, held_at from payments where id = $1::bigint`, [p.id]);
    await q(`update hold_renewals set sent_at = now() - interval '20 minutes', gateway_ref = 'hold_renewals:' || id where payment_id = $1::bigint`, [p.id]);
    await E.renovarRetenciones(x.b); const h = await q1(`select status as st, stripe_pi as pi from hold_renewals where payment_id = $1::bigint`, [p.id]), s = await x.C.sims();
    ok(h.st === 'dropped' && s.every((y) => y.st !== 'requires_capture') && (await x.C.pagos()).length === 1 && (await din(x)).retenido === 0, 'la nueva se suelta: no queda viva sin dueño ni se cobra', { h, s, o }); }
  console.log('2 · El «no» llega al cobrar');
  { const x = await aprobado(); await cancela((await x.C.pagos())[0].pi); await q(`update operations set status_detail = 'ready' where number = $1`, [x.num]);
    const e = await paso(x, 'entregado'), V = await avisos(x); await E.repararEstimados(x.b);
    ok(e.ok && V.filter((y) => y.a === 'persona' && y.tpl === 'cobro_no').length === 1 && V.filter((y) => y.a === 'negocio' && y.tpl === 'biz_cobro_no').length === 1 && (await alertas(await x.C.pagos())).length === 1 && (await avisos(x)).length === V.length, 'un aviso a cada parte y una alerta, una sola vez', { e, V }); }
  console.log('3 · Con la retención viva todo sigue igual');
  { const x = await aprobado(), a = await din(x); await q(`update operations set status_detail = 'ready' where number = $1`, [x.num]); const e = await paso(x, 'entregado');
    ok(e.ok && (await x.C.sims()).reduce((s, y) => s + y.cap, 0) === a.cierre.tarjeta && a.cierre.tarjeta > 0, 'se cobra lo aprobado', { e, a }); }
});
