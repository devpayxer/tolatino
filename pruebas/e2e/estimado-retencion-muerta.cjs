// 25 dic (dinero) · El banco soltó lo retenido de un estimado con la cita en pie: deja de contar como retenido, se puede anotar en persona, no se vuelve a retener solo y al cerrar no se da
// por cobrado en la tarjeta. Y si el «no» llega justo al cobrar, se les dice a los dos. Corre dos veces seguidas. Uso: node pruebas/e2e/estimado-retencion-muerta.cjs
const { q, q1, lib, M, cancela, avisos, alertas, cuenta } = require('../lib/motores-dinero.cjs');
const { ok, corre } = cuenta(), E = lib('estimados'), F = lib('citas-flujo'), D = lib('cobro-dicho'), A = lib('acceso-db');
const op = async (x) => (await q1(`select id::text as o from operations where number = $1`, [x.num])).o;
const din = async (x) => { const o = await op(x); return A.txAcceso({ sistema: 'estimados' }, async (c) => (await E.estadoEstimado(c, o)).dinero); };
const aprobado = async () => { const x = await M.estimado(), r = await x.toca(await x.C.tarjeta()); if (!r.ok) throw new Error(JSON.stringify(r)); return x; };
const mira = async (x) => { await q(`update payments set held_at = now() - interval '5 minutes', hold_checked_at = '2000-01-01' where operation_id = $1::bigint`, [await op(x)]); for (let i = 0; i < 40; i++) { await D.vigilarRetenciones().catch(() => {}); if ((await x.C.pagos())[0].fallo) return; await q(`update payments set hold_checked_at = null where operation_id = $1::bigint and failure_code is null`, [await op(x)]); } };
/* Como si se hubiera anotado hace rato: created_at de una renovación no cambia (0204), así que se mueve sin su disparador. */
const db0 = async (h) => { await q('alter table hold_renewals disable trigger hold_renewals_antes'); try { await q(`update hold_renewals set created_at = now() - interval '10 minutes' where id = $1::bigint`, [h]); } finally { await q('alter table hold_renewals enable trigger hold_renewals_antes'); } };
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
  { const RR = lib('renovar-retencion');
    // llego: la retención nueva existe en la pasarela (la respuesta se perdió) o nunca llegó. Nunca se manda otra vez: se pregunta.
    const caso = async (llego, hace, murio) => { const x = await aprobado(), p = (await x.C.pagos())[0]; await cancela(p.pi); await mira(x); await q(`update payments set held_at = now() - interval '166 hours' where id = $1::bigint`, [p.id]);
      const h = (await q1(`insert into hold_renewals (payment_id, kind, operation_id, business_id, city_id, amount_cents, fee_cents, idem_key, old_held_at) select id, 'estimado', operation_id, business_id, city_id, held_cents, 0, 'renov-' || id, held_at from payments where id = $1::bigint returning id::text`, [p.id])).id;
      await q(`update hold_renewals set sent_at = now() - $2::interval, gateway_ref = 'hold_renewals:' || id where id = $1::bigint`, [h, hace]); const pi = `pi_sim_renov_${h}`;
      if (llego) await q(`insert into sim_intents (id, amount_cents, destination, status, card, metadata) select $1, amount_cents, destination, 'requires_capture', card, jsonb_build_object('tl_intencion', 'hold_renewals:' || $3::text) from sim_intents where id = $2`, [pi, p.pi, h]);
      const n = (await x.C.sims()).length, V = (await avisos(x)).length; if (murio) await q(`update hold_renewals set status = 'dropped', stripe_pi = $2, last_error = 'ya_no_hacia_falta' where id = $1::bigint`, [h, pi]); else await E.renovarRetenciones(x.b);
      return { x, h, pi, nuevos: (await x.C.sims()).length - n, V, st: (await q1('select status as s from hold_renewals where id = $1::bigint', [h])).s }; };
    const viva = async (pi) => (await q1('select status as s from sim_intents where id = $1', [pi]))?.s === 'requires_capture', a = await caso(true, '20 minutes');
    ok(a.nuevos === 0 && a.st === 'dropped' && !(await viva(a.pi)) && (await a.x.C.pagos()).length === 1 && (await din(a.x)).retenido === 0, 'si llegó, se suelta: no queda viva sin dueño, no se cobra y no se manda otra', a);
    const b = await caso(false, '20 minutes'); ok(b.nuevos === 0 && b.st !== 'done' && (await din(b.x)).retenido === 0 && (await avisos(b.x)).length === b.V, 'si no llegó, tampoco se manda otra vez ni se avisa de nuevo', b);
    // El proceso murió entre anotarla «dropped» y soltarla: el barrido la suelta, una vez.
    const c = await caso(true, '20 minutes', true), antes = await viva(c.pi); await db0(c.h); await RR.barrerRenovaciones(); const m = (await q1('select count(*)::int as n from notif_once where key = $1', [`renov_suelta:${c.h}`])).n; ok(antes && !(await viva(c.pi)) && m === 1, 'la que quedó sin soltar la suelta el barrido', { c, m }); }
  console.log('2 · El «no» llega al cobrar');
  { const x = await aprobado(); await cancela((await x.C.pagos())[0].pi); await q(`update operations set status_detail = 'ready' where number = $1`, [x.num]);
    const e = await paso(x, 'entregado'), V = await avisos(x); await E.repararEstimados(x.b);
    ok(e.ok && V.filter((y) => y.a === 'persona' && y.tpl === 'cobro_no').length === 1 && V.filter((y) => y.a === 'negocio' && y.tpl === 'biz_cobro_no').length === 1 && (await alertas(await x.C.pagos())).length === 1 && (await avisos(x)).length === V.length, 'un aviso a cada parte y una alerta, una sola vez', { e, V }); }
  console.log('2b · Y entonces se paga en persona, y se puede anotar');
  { const CC = lib('cita-cierre'), DA = lib('dinero-alertas'), SE = lib('stripe-eventos'), falta = async (x) => (await q1(`select cita_por_pagar(id) as n from operations where number = $1`, [x.num])).n, viva = async (x) => (await alertas(await x.C.pagos())).length;
    const lineas = async (x) => (await q(`select note->>'es' as n from operation_events where operation_id = $1::bigint and kind = 'payment_released'`, [await op(x)])).rows.map((y) => y.n);
    // que: una cita con su estimado, o también con algo más aprobado; de taller o a domicilio. El aviso del banco llega antes de entregar y el vigilante todavía no pasó.
    for (const [que, rubro] of [['el estimado', 'auto'], ['el estimado y algo más', 'auto'], ['a domicilio', 'hogar']]) {
      const x = que === 'el estimado y algo más' ? await M.extra() : await aprobado(); if (que === 'el estimado y algo más') { const r = await x.toca(await x.C.tarjeta()); if (!r.ok) throw new Error(JSON.stringify(r)); }
      if (rubro === 'hogar') await q(`update operations set details = details || '{"rubro":"hogar"}' where number = $1`, [x.num]);
      const a = await din(x); for (const p of await x.C.pagos()) { await cancela(p.pi); await SE.aplicar({ id: `evt_erm_${p.id}_${Date.now()}`, type: 'payment_intent.canceled', data: { object: { id: p.pi } } }); }
      await q(`update operations set status_detail = 'ready' where number = $1`, [x.num]); const e = await paso(x, 'entregado'), f = await falta(x), g = await x.C.pagos(), v = await viva(x), l = await lineas(x), rec = (await din(x)).recibo;
      ok(e.ok && a.cierre.tarjeta > 0 && f === a.cierre.tarjeta + a.cierre.local && g.every((p) => p.st === 'released') && l.length === g.length && l.every((t) => /no se pudieron cobrar en la tarjeta: se pagan en persona/.test(t)) && rec.porPagar === f && rec.noCobrado === a.cierre.tarjeta && rec.pagado === 0, `${que}: lo que la tarjeta no dejó cobrar aparece por pagar en persona`, { e, a, f, g, l, rec });
      for (let i = 0; i < 2; i++) { await E.repararEstimados(x.b); await DA.cerrarAlertasResueltas(); } ok(v === g.length && await viva(x) === g.length && await falta(x) === f && (await x.C.sims()).every((s) => !s.cap), `${que}: la alerta sigue abierta mientras se deba, y los barridos no cambian nada`, [v, await viva(x), await falta(x)]);
      const u = await CC.citaPagoLocal(x.b, x.num, 'unpaid', x.du), vu = await viva(x), D = await Promise.all([1, 2].map(() => CC.citaPagoLocal(x.b, x.num, 'cash', x.du).catch((z) => ({ ok: false, z: String(z) })))), t = await CC.citaPagoLocal(x.b, x.num, 'cash', x.du); await DA.cerrarAlertasResueltas(); await E.repararEstimados(x.b);
      ok(u.ok && vu === g.length && D.filter((r) => r.ok).length === 1 && !t.ok && await viva(x) === 0 && (await q1(`select local_paid as p from operations where number = $1`, [x.num])).p === 'cash', `${que}: «todavía no me pagó» no la cierra; «Me pagó en persona» se anota una sola vez y cierra la alerta`, { u, vu, D, t, v: await viva(x) }); } }
  console.log('2c · Si no se pudo soltar en el momento, lo termina el barrido');
  { const { PAS } = require('../lib/motores-dinero.cjs'), G = PAS.pasarela, l0 = G.liberar, x = await aprobado(), pi = (await x.C.pagos())[0].pi; await cancela(pi); await q(`update operations set status_detail = 'ready' where number = $1`, [x.num]); G.liberar = async (z) => (z === pi ? { ok: false, codigo: 'red' } : l0(z)); let a, b;
    try { await paso(x, 'entregado'); a = (await x.C.pagos())[0]; await E.repararEstimados(x.b); b = (await x.C.pagos())[0]; } finally { G.liberar = l0; } await E.repararEstimados(x.b); const c = (await x.C.pagos())[0], r = await lib('cita-cierre').citaPagoLocal(x.b, x.num, 'cash', x.du);
    ok(a.st === 'held' && a.fallo === 'canceled' && b.st === 'held' && b.fallo === 'canceled' && c.st === 'released' && r.ok, 'sigue marcado como no cobrable, el barrido lo suelta después y se puede anotar', { a, b, c, r }); }
  console.log('3 · Con la retención viva todo sigue igual');
  { const x = await aprobado(), a = await din(x); await q(`update operations set status_detail = 'ready' where number = $1`, [x.num]); const e = await paso(x, 'entregado');
    ok(e.ok && (await x.C.sims()).reduce((s, y) => s + y.cap, 0) === a.cierre.tarjeta && a.cierre.tarjeta > 0, 'se cobra lo aprobado', { e, a }); }
});
