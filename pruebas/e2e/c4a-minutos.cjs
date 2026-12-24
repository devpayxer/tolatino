// C-4a (K1, regla 1) · «Más minutos» en Comida y Mercados, por la acción real del panel y con el rol real de la app: mueve la hora y no la primera promesa, un aviso
// por cambio, hasta 60 (también con dos toques a la vez), solo aceptado y no listo, y si se cancela a la vez gana lo que entró primero.
// Cada comprobación (✓ / ✗) la imprime y la cuenta pruebas/lib/c4a-comun.cjs, que también termina con error si falla una o si la prueba se cae.
require('../lib/c4a-comun.cjs')('Minutos').then((T) => T.correr(async () => {
  const { P, PED, ok, q, q1, op, avisos } = T, DU = await T.persona('Duena'), U = await T.persona('Clienta'), F = await T.negocio('NEG-FOOD', DU), M = await T.negocio('NEG-MERC', DU);
  const mas = (b, x, n) => PED.pedidoMinutos(b, x.num, n), min = (a, b) => Math.round((+a - +b) / 60000);
  await P.sesion(DU);
  console.log('Comida');
  { const x = await T.pedido(F, U), a = await op(x.id), r = await mas(F, x, 15), b = await op(x.id), A = await avisos(x.num, 'ord_mas_min');
    ok(+a.prom === +a.listo, 'recoger: la primera promesa es la hora de estar listo');
    ok(r.ok && r.extra === 15 && min(b.listo, a.listo) === 15 && +b.prom === +a.prom && b.extra === 15, '+15: se mueve la hora y la primera promesa no', [r, b]);
    ok(A.length === 1 && A[0].u === U && /15 minutos más/.test(A[0].body) && A[0].body.includes(`#${x.num}`) && !/[{}]/.test(A[0].title + A[0].body) && A[0].href === `/pedido/${x.num}`, 'la clienta recibe un aviso, con la hora nueva', A);
    ok((await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'more_time' and note->>'en' <> ''`, [x.id])).n === 1 && (await q1(`select count(*)::int as n from audit_entries where target_id = $1 and action = 'pedido.mas_minutos'`, [F])).n === 1, 'queda en el historial y en la auditoría');
    const malos = []; for (const n of [0, 7, -5, 60, 5.5, '5; drop']) malos.push((await mas(F, x, n)).ok); ok(malos.every((v) => !v), 'solo 5, 10, 15 o 30', malos);
    ok((await mas(F, x, 30)).ok && !(await mas(F, x, 30)).ok && (await mas(F, x, 15)).ok && !(await mas(F, x, 5)).ok && (await op(x.id)).extra === 60, 'hasta 60 en total'); }
  { const x = await T.pedido(F, U), R = await Promise.all([30, 30, 30, 15].map((n) => mas(F, x, n))), o = await op(x.id), bien = R.filter((r) => r.ok).length;
    ok(o.extra <= 60 && (await avisos(x.num, 'ord_mas_min')).length === bien && bien < 4 && min(o.listo, o.prom) === o.extra, `cuatro toques a la vez: ${o.extra} minutos, nunca más de 60, y un aviso por cada uno que entró`, R); }
  { const h = (await q1(`select extract(hour from l)::int * 60 + extract(minute from l)::int as m from (select now() at time zone 'America/New_York' as l) t`)).m, eta = { d1: h + 30, d2: h + 40 }, x = await T.pedido(F, U, { envio: true, eta }), a = await op(x.id), r = await mas(F, x, 10), b = await op(x.id);
    ok(!!a.prom && r.ok && b.details.eta.d1 === h + 40 && b.details.eta.d2 === h + 50 && +b.prom === +a.prom, 'con entrega se mueve el «llega entre» y la primera promesa sigue', [a.prom, b.details.eta]); }
  { const x = await T.pedido(F, U, { envio: true, prog: 90, listo: 70 }), a = await op(x.id); ok(min(a.prom, a.prog) === 10, 'programado con entrega: promete su hora más 10 minutos', a); }
  for (const [que, o] of [['sin aceptar', { st: 'pending' }], ['listo', { stage: 'ready' }], ['en camino', { stage: 'on_the_way', envio: true }], ['entregado', { st: 'done', stage: 'delivered' }], ['cancelado', { st: 'cancelled' }]]) {
    const x = await T.pedido(F, U, o), r = await mas(F, x, 5); ok(!r.ok && r.mensaje?.en && (await op(x.id)).extra === 0 && !(await avisos(x.num, 'ord_mas_min')).length, `${que}: no`, r); }
  { const x = await T.pedido(F, U, { listo: -30 }), r = await mas(F, x, 30), v = await T.L('pedido-minutos').masMinDe(F, x.id); ok(!r.ok && v === null && (await op(x.id)).extra === 0 && !(await avisos(x.num, 'ord_mas_min')).length, 'pasada la hora prometida: ni el servidor los suma ni el panel los ofrece', [r, v]); }
  { const x = await T.pedido(F, U, { listo: 2 }), a = await mas(F, x, 5); await q(`update operations set extra_min = 0 where id = $1::bigint`, [x.id]); const y = await T.pedido(F, U, { listo: -3 }); await q(`update operations set extra_min = 10 where id = $1::bigint`, [y.id]); ok(a.ok && (await mas(F, y, 5)).ok, 'cuenta la hora prometida vigente: la primera más lo ya pedido'); }
  { const x = await T.pedido(F, U, { envio: true, eta: { d1: 1500, d2: 1510 } }); const c = await T.adm.connect();
    try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(`insert into drive_deliveries (city_id, business_id, operation_id, attempt, external_delivery_id, status) values ('hzl', $1, $2::bigint, 1, $3, 'created')`, [F, x.id, `tl-c4a-${x.num}`]); await c.query('commit'); } finally { c.release(); }
    const foto = () => q1(`select to_jsonb(d) as d, (select count(*)::int from audit_entries where action like 'drive%') as n from drive_deliveries d where operation_id = $1::bigint`, [x.id]);
    const v = await T.L('pedido-minutos').masMinDe(F, x.id), a = await foto(), r = await mas(F, x, 10), b = await foto();
    ok(v?.drive === 'pedido' && r.ok && JSON.stringify(a) === JSON.stringify(b) && (await avisos(x.num, 'ord_mas_min')).length === 1, 'con el viaje de DoorDash ya pedido: avisa a la clienta y el viaje queda igual', [v, r]); }
  console.log('Mercados');
  { const x = await T.pedido(M, U, { merc: true, envio: true, prog: 120, det2: { window_end: '12:00' } }), a = await op(x.id), r = await mas(M, x, 15), b = await op(x.id), A = await avisos(x.num, 'ord_mas_min');
    ok(min(a.prom, a.prog) === 60 && r.ok && b.extra === 15 && +b.prog === +a.prog && +b.prom === +a.prom && b.details.window_end !== '12:00', 'la franja se corre, y ni la hora pedida ni la primera promesa cambian', [r, b]);
    ok(A.length === 1 && A[0].href === `/mercado/${x.num}` && A[0].body.includes(x.num) && !A[0].body.includes('#M-'), 'su aviso lleva a su pedido', A);
    const y = await T.pedido(M, U, { merc: true, det: 'listo', stage: 'ready', prog: 60 }); ok(!(await mas(M, y, 5)).ok, 'listo: no'); }
  console.log('Permisos');
  { const x = await T.pedido(F, U), OTRO = await T.persona('Otro'), F2 = await T.negocio('NEG-FOOD', OTRO), MENU = await T.persona('Menu'), ORD = await T.persona('Pedidos');
    await P.equipoCon(F, MENU, ['cat']); await P.equipoCon(F, ORD, ['ord']);
    await P.sesion(OTRO); ok(!(await mas(F, x, 5)).ok && !(await mas(F2, x, 5)).ok, 'el dueño de otro negocio no puede, ni desde el suyo');
    await P.sesion(MENU); ok(!(await mas(F, x, 5)).ok, 'quien solo lleva el menú, no'); await P.sesion(U); ok(!(await mas(F, x, 5)).ok, 'la clienta, no');
    P.sinSesion(); ok(!(await mas(F, x, 5)).ok && (await op(x.id)).extra === 0, 'sin sesión, no');
    await P.sesion(ORD); ok((await mas(F, x, 5)).ok, 'quien lleva «Hoy y pedidos», sí'); await P.sesion(DU);
    for (const [c, s] of [['la app', P.db], ['el dueño de la base', T.adm]]) { let e = null; try { await s.query(`update operations set promised_at = now() where id = $1::bigint`, [x.id]); } catch (y) { e = y; } ok(e?.code === '23514' && e.hint === 'promesa_fija', `la primera promesa no la reescribe ni ${c}`, e?.message); } }
  console.log('A la vez');
  for (let i = 0; i < 4; i++) { const x = await T.pedido(F, U), [r, c] = await Promise.all([mas(F, x, 10), PED.pedidoCancelar(F, x.num, 'agotado', '')]), o = await op(x.id);
    ok(c.ok && o.status === 'cancelled' && o.extra === (r.ok ? 10 : 0) && (await avisos(x.num, 'ord_mas_min')).length === (r.ok ? 1 : 0), `minutos y cancelar: queda cancelado y los minutos ${r.ok ? 'entraron antes' : 'ya no entran'}`, [r, c, o.status]); }
}));
