// 25 dic (dinero) · El «OK por más» del mercado con la tarjeta caída: el banco ya soltó lo primero, así que no se pide ni se retiene nada más hasta que haya otra tarjeta.
//   1 · $50 de peso real sobre $22: con la tarjeta caída (anotada o no) no hay OK ni retención nueva; con otra, el OK vuelve con sus 10 minutos enteros y se cobra lo que se vio.
//   2 · La espera se acaba: con el plazo de la otra tarjeta la pregunta se cierra como un «no» y lo sabe el mercado; antes de ese plazo, no.
//   3 · Poner la tarjeta y dar el OK a la vez; cancelar y dar el OK a la vez. 4 · Lo que se dice retenido es lo que lo está.
// Uso: node pruebas/e2e/merc-ok-tarjeta-caida.cjs (la base de pruebas arriba; la app no hace falta).
const { q, q1, lib, M, cancela, seguro, avisos, cuenta } = require('../lib/motores-dinero.cjs');
const { ok, corre } = cuenta(), O = lib('otra-tarjeta'), MER = lib('mercado'), PC = lib('pedido-cancelar'), CD = lib('cobro-dicho');
const mios = [];
const pide = async () => { const x = await M.peso({ lb: 5 }); x.paso = (p) => MER.pasoMercado(x.b, x.num, p, x.du); x.id = (await q1(`select id::text as id from operations where number = $1`, [x.num])).id; mios.push(x.id); return x; };
const suelta = async (x) => cancela((await x.C.pagos())[0].pi), anota = (x) => q(`update payments set failure_code = 'canceled', updated_at = now() where operation_id = $1::bigint and kind = 'full'`, [x.id]);
const cae = async (x) => { await suelta(x); await anota(x); };
const vivo = async (x) => (await x.C.sims()).filter((s) => s.st === 'requires_capture').reduce((a, s) => a + s.monto, 0), capt = async (x) => (await x.C.sims()).reduce((a, s) => a + s.cap, 0);
const extras = async (x) => (await x.C.pagos()).filter((p) => p.kind === 'extra'), det = async (x) => (await q1(`select details as d from operations where id = $1::bigint`, [x.id])).d;
const da = (x) => MER.aprobarPeso(x.C.id, x.num, { total: 5000, deposito: 2800 }), otra = async (x) => O.pagarConOtra(x.C.id, x.num, await x.C.tarjeta(), 2200), ve = (x) => MER.vistaMercado(x.num, { userId: x.C.id });
const hace = (x, min) => q(`update operations set details = details || jsonb_build_object('weighed_at', now() - make_interval(mins => $2::int)) where id = $1::bigint`, [x.id, min]);
const faltan = (iso) => (new Date(iso).getTime() - Date.now()) / 60000, PRIMERO = /Primero elige otra tarjeta.*No se cobró nada/;
corre(async () => {
  console.log('1 · $50 de peso real sobre $22 retenidos');
  { const x = await pide(), v0 = await ve(x); ok(v0.okMas === 2800 && !v0.okEspera, 'con la tarjeta viva se pide el OK por $28', v0.okMas);
    await cae(x); const v = await ve(x), r = await da(x);
    ok(v.okMas === null && v.okMasVence === null && v.okEspera?.mas === 2800 && faltan(v.okEspera.vence) > 8 && faltan(v.okEspera.vence) <= 10.1 && !v.noMas, 'con la tarjeta caída no se pide: primero otra, y se dice hasta cuándo', { okMas: v.okMas, e: v.okEspera });
    ok(!r.ok && r.cambio && PRIMERO.test(r.msg.es) && !(await extras(x)).length && await vivo(x) === 0 && !(await det(x)).approved_at, 'y el servidor no lo acepta: no se retiene nada', { r, e: await extras(x), v: await vivo(x) });
    await hace(x, 9); await q(`update operations set details = details || jsonb_build_object('rec10', now()) where id = $1::bigint`, [x.id]);
    const o = await otra(x), v2 = await ve(x); ok(o.ok && v2.okMas === 2800 && !v2.okEspera && v2.t.ret === 2200 && faltan(v2.okMasVence) > 9 && !(await det(x)).rec10 && await vivo(x) === 2200, 'con otra tarjeta el OK vuelve, con 10 minutos enteros desde ahí', { o, okMas: v2.okMas, vence: v2.okMasVence });
    const r2 = await da(x); ok(r2.ok && r2.cobrado === 5000 && await capt(x) === 5000 && await vivo(x) === 0, 'y se cobra lo que se vio: $50, una vez', { r2, c: await capt(x) }); }
  { const x = await pide(); await suelta(x); const r = await da(x); // el banco la soltó y aquí todavía no se sabía
    ok(!r.ok && PRIMERO.test(r.msg.es) && !(await extras(x)).length && await vivo(x) === 0 && (await ve(x)).okEspera?.mas === 2800, 'si el banco la soltó y no estaba anotado, se le pregunta antes de retener más', { r, e: await extras(x) }); }
  { const x = await pide(); await cae(x); await q(`update operations set status_detail = 'preparando', details = details - 'ok_mas' where id = $1::bigint`, [x.id]); const r = await x.paso('mas'), v = await MER.vistaMercado(x.num, { negocio: x.b });
    ok(!r.ok && /primero tiene que poner otra tarjeta/.test(r.msg.es) && !(await det(x)).ok_mas && v.t.caida === true, 'el mercado tampoco lo puede pedir con la tarjeta caída', r);
    const o = await otra(x), r2 = await x.paso('mas'); ok(o.ok && r2.ok && (await ve(x)).okMas === 2800, 'con otra puesta, sí', { o, r2 }); }

  { const x = await pide(); await suelta(x); await q(`update operations set status_detail = 'preparando', details = details - 'ok_mas' - 'weighed_at' where id = $1::bigint`, [x.id]); const n = (await avisos(x)).filter((a) => a.tpl === 'merc_mas').length, r = await x.paso('mas'), A = await avisos(x);
    ok(!r.ok && /primero tiene que poner otra tarjeta/.test(r.msg.es) && !(await det(x)).ok_mas && A.filter((a) => a.tpl === 'merc_mas').length === n && A.filter((a) => a.tpl === 'cobro_otra').length === 1, 'aunque no estuviera anotado: al mandar el peso se le pregunta al banco, no sale la pregunta y se le pide otra tarjeta', { r, A: A.map((a) => a.tpl) }); }

  console.log('2 · La espera se acaba');
  { const x = await pide(); await hace(x, 11); await cae(x); await MER.vencerMercado({ numero: x.num }); const v = await ve(x); ok(!v.noMas && v.okEspera?.mas === 2800 && faltan(v.okEspera.vence) > 8, 'la tarjeta se cayó hace un momento: todavía se espera', v.okEspera);
    await q(`update payments set updated_at = now() - interval '11 minutes' where operation_id = $1::bigint`, [x.id]); await MER.vencerMercado({ numero: x.num }); const u = await ve(x); ok(!u.noMas && faltan(u.okEspera?.vence) > 9, 'si todavía no se le había avisado, se le avisa y el plazo empieza ahí', u.okEspera);
  }
  { const x = await pide(); await hace(x, 11); await cae(x); await q(`insert into notif_once (key, at) select 'ret_no:' || p.stripe_payment_intent || ':ya:' || p.user_id::text, now() - interval '11 minutes' from payments p where p.operation_id = $1::bigint and p.kind = 'full'`, [x.id]); // se le avisó hace 11 minutos
    await Promise.all([1, 2].map(() => MER.vencerMercado({ numero: x.num }))); const w = await ve(x), A = await avisos(x), N = A.filter((a) => a.a === 'negocio' && a.tpl === 'biz_cobro_no' && /todavía no pone otra tarjeta/.test(a.body));
    ok(w.noMas && w.noMasSolo && !w.okEspera && w.okMas === null && N.length === 1, 'pasado el plazo se cierra como un «no» y el mercado lo sabe, una vez', { n: w.noMas, A });
    ok(!A.some((a) => /merc_mas_venc/.test(a.tpl)) && !(await extras(x)).length && await vivo(x) === 0, 'sin decir «lo retenido»: no hay nada retenido', A.map((a) => a.tpl));
    const o = await otra(x), r = await da(x), p = await x.paso('mas'); ok(o.ok && !r.ok && p.ok && (await ve(x)).okMas === 2800, 'si la pone después, sirve: el mercado puede volver a pedir su OK', { o, r, p }); }
  { const x = await pide(); await cae(x); await hace(x, 9); await otra(x); await q(`update payments set updated_at = now() - interval '1 hour' where operation_id = $1::bigint`, [x.id]); await MER.vencerMercado({ numero: x.num }); const a = await ve(x); await hace(x, 11); await MER.vencerMercado({ numero: x.num }); const b = await ve(x);
    ok(a.okMas === 2800 && b.noMas && b.okMas === null && (await avisos(x)).some((y) => y.tpl === 'merc_mas_venc'), 'con la tarjeta nueva, el plazo de siempre vuelve a contar y también se acaba', { a: a.okMas, b: b.noMas }); }

  { const x = await pide(); await suelta(x); await hace(x, 11); await MER.vencerMercado({ numero: x.num }); const v = await ve(x), o = await otra(x), w = await ve(x);
    ok(!v.noMas && v.okEspera?.mas === 2800 && faltan(v.okEspera.vence) > 9 && o.ok && w.okMas === 2800, 'los 10 minutos pasaron con la tarjeta caída sin que se supiera: no es «no contestó», falta la tarjeta', { v: [v.noMas, v.okEspera], o, w: w.okMas }); }

  console.log('3 · A la vez');
  const visto = { antes: 0, despues: 0 }, mal = [];
  for (let i = 0; i < 12; i++) { const x = await pide(); await cae(x); const pm = await x.C.tarjeta(), espera = (ms) => new Promise((r) => setTimeout(r, ms));
    const [o, r] = await Promise.all([espera(i % 2 ? i * 25 : 0).then(() => O.pagarConOtra(x.C.id, x.num, pm, 2200)), espera(i % 2 ? 0 : i * 10).then(() => seguro(da(x)))]); // quién sale primero, y por cuánto, va cambiando
    visto[r.ok ? 'despues' : 'antes']++; const c = await capt(x), v = await vivo(x), E = await extras(x);
    if (!o.ok || (r.ok ? c !== 5000 || v !== 0 : c !== 0 || v !== 2200 || E.some((e) => e.st === 'held'))) mal.push({ i, o, r, c, v, E }); }
  { const x = await pide(); await cae(x); const o = await otra(x), r = await da(x); if (o.ok && r.ok) visto.despues++; }
  ok(!mal.length && visto.antes && visto.despues, 'poner la tarjeta y dar el OK: o llega antes y no retiene nada, o después y se cobran $50; nunca $28 sueltos', { visto, mal: mal.slice(0, 2) });
  const mal2 = [];
  for (let i = 0; i < 8; i++) { const x = await pide(); if (i % 2) await cae(x); else await suelta(x); const cx = () => PC.cancelarAceptadoNegocio({ negocio: x.b, numero: x.num, userId: x.du, motivo: 'otro', texto: 'Se dañó la nevera', puedeDrive: false });
    const [k, r] = await Promise.all([seguro(cx()), seguro(da(x))]); await MER.repararMercado(x.b); const s = (await q1(`select status as st from operations where id = $1::bigint`, [x.id])).st, v = await vivo(x), c = await capt(x);
    if (!k.ok || r.ok || s !== 'cancelled' || v !== 0 || c !== 0 || (await extras(x)).some((e) => e.st === 'held')) mal2.push({ i, k, r, s, v, c }); }
  ok(!mal2.length, 'cancelar y dar el OK con la tarjeta caída: queda cancelado, sin cobrar ni retener nada', mal2.slice(0, 2));
  { const x = await pide(); await cae(x); const [k, o] = await Promise.all([seguro(PC.cancelarAceptadoNegocio({ negocio: x.b, numero: x.num, userId: x.du, motivo: 'otro', texto: 'Se dañó la nevera', puedeDrive: false })), seguro(otra(x))]); await MER.repararMercado(x.b); ok(k.ok && await vivo(x) === 0 && await capt(x) === 0, 'cancelar y poner la otra tarjeta: no queda nada retenido', { k, o, v: await vivo(x) }); }

  console.log('4 · Lo que se dice retenido es lo que lo está');
  { const x = await pide(); await q(`update operations set details = details || '{"approved_at":"2026-12-25T12:00:00Z","approved_total":5000}'::jsonb where id = $1::bigint`, [x.id]);
    await q(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, held_at, simulated) select operation_id, user_id, business_id, city_id, 'extra', 1, 'card', stripe_payment_intent || '_x', 2800, 2800, 0, 'held', now(), true from payments where operation_id = $1::bigint`, [x.id]);
    const a = await CD.cobroDe(x.id); await anota(x); const b = await CD.cobroDe(x.id); ok(a.e === 'despues' && /\$50/.test(a.cliente.es) && b.e === 'nunca' && !/retenid/.test(b.cliente.es) && b.monto === '$22', 'con la primera caída y los $28 vivos no dice que siguen retenidos $50', { a, b }); }
  // Nada queda esperando respuesta: el barrido de otra prueba no se los encuentra.
  await q(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'user' where id = any($1::bigint[]) and status = 'confirmed'`, [mios]);
});
