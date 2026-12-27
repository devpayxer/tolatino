// C-4a (K1b) · Un pedido de Comida se contesta en 10 minutos CON EL LOCAL ABIERTO (docs/mapas/plazo-del-negocio.md), y una persona no llena de pedidos a un negocio.
//   1. Cerrado que abre luego: no vence antes de abrir y vence 10 minutos después. 2. A punto de cerrar. 3. Las 24 horas. 4. Sin horario. 5. Programado. 6. Encargo. 7. Pausa.
//   8. Al vencer se le avisa siempre a la persona, también en efectivo, una sola vez. 9. El tope por persona, con dos a la vez, sin retención suelta. 10. La nota (lib/lugar-pedido.ts).
//   11. «Va tarde» cuenta desde la primera hora prometida. 12. «Cerrar por hoy» con más de 100. 13. Lo que dice del viaje de DoorDash.
// El reloj es el de la base: su ciudad (zpz) se pone en una zona donde ahora es mediodía. Sin esperas. Precondiciones propias; vale dos veces seguidas y en una base recién sembrada.
// Cada comprobación (✓ / ✗) la imprime y la cuenta pruebas/lib/c4a-comun.cjs, que también termina con error si falla una o si la prueba se cae.
const crypto = require('crypto');
require('../lib/c4a-comun.cjs')('Plazo').then((T) => T.correr(async () => {
  const { ok, q, q1 } = T, PEDIR = T.L('pedir'), LP = T.L('pedidos'), ENC = T.L('encargos'), TXT = T.L('plazo-txt'), J = JSON.stringify;
  const h = Number((await q1(`select extract(hour from now() at time zone 'UTC')::int as h`)).h), dif = 12 - h, ZONA = `Etc/GMT${dif > 0 ? '-' : '+'}${Math.abs(dif)}`;
  await q(`insert into cities select (jsonb_populate_record(null::cities, to_jsonb(c) || jsonb_build_object('id', 'zpz', 'name', 'Zona Plazo', 'timezone', $1::text, 'status', 'off'))).* from cities c where c.id = 'hzl' on conflict (id) do update set timezone = excluded.timezone`, [ZONA]);
  try {
  const DU = await T.persona('Duena');
  const local = async (horas, o = {}) => {
    const F = await T.negocio('NEG-FOOD', DU, { ciudad: 'zpz', ...o });
    await q(`delete from business_hours where business_id = $1`, [F]); if (horas) for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, $3::jsonb)`, [F, d, J(horas)]);
    await q(`update menu_settings set last_min = 0 where business_id = $1`, [F]); await q(`update delivery_settings set prep_min = 20 where business_id = $1`, [F]);
    const s = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [F])).id;
    const it = async (n) => (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, stock_mode) values ($1, 'menu', $2::bigint, $3::jsonb, 1000, 0, '{pick,dlv}', 'none') returning id::text`, [F, s, J({ es: n, en: n })])).id;
    return { F, PAN: await it('Pan'), it };
  };
  const manda = (U, X, o = {}) => PEDIR.crearPedido(U, { negocio: X.F, lineas: [{ item: X.PAN, ch: {}, q: 1 }], cuando: 'asap', clave: crypto.randomUUID(), modo: 'pickup', pago: { tipo: 'efectivo' }, regla: null, visto: { envio: 0, propina: 0, total: 1000 }, ...o }, 'pruebas');
  /* Lo guardado, en la hora del negocio, y cuánto falta. */
  const fila = (num) => q1(`select o.id::text, o.status, to_char(o.respond_by at time zone c.timezone, 'HH24:MI') as vence, (o.respond_by at time zone c.timezone)::date - (now() at time zone c.timezone)::date as dias, to_char(o.answer_from at time zone c.timezone, 'HH24:MI') as abre,
      round(extract(epoch from o.respond_by - o.sent_at) / 60)::int as min, o.answer_from = o.sent_at as ya from operations o join cities c on c.id = o.city_id where o.number = $1`, [num]);
  const pide = async (X, o) => { const U = await T.persona('Clienta'), r = await manda(U, X, o); return { U, r, f: r.ok ? await fila(r.numero) : null }; };
  const vence = (num) => q(`update operations set respond_by = now() - interval '1 second' where number = $1`, [num]);
  const hm = (min) => q1(`select to_char(now() at time zone $1 + make_interval(mins => $2::int), 'HH24:MI') as t`, [ZONA, min]).then((x) => x.t);

  console.log('1 y 5 · Cerrado, abre a las 3 PM');
  const C = await local([['15:00', '22:00']]);
  { const { U, r, f } = await pide(C, { cuando: '17:00' });
    ok(r.ok && f.status === 'pending' && f.abre === '15:00' && f.vence === '15:10' && f.dias === 0, 'pedido para las 5: el tiempo corre desde las 3:00 y vence a las 3:10', [r, f]);
    const v = await PEDIR.pedidoDe(U, r.numero, true); ok(v?.plazo && !v.plazo.abierto && TXT.plazoPedidoFrase(v.plazo, 'X', true) === 'X abre a las 3:00 PM; tiene hasta las 3:10 PM para contestar.' && TXT.plazoPedidoFrase(v.plazo, 'X', false) === 'X opens at 3:00 PM; it has until 3:10 PM to answer.', 'el seguimiento lo dice con sus horas', v?.plazo && TXT.plazoPedidoFrase(v.plazo, 'X', true));
    await LP.vencer({ numero: r.numero }); ok((await fila(r.numero)).status === 'pending', 'no vence antes de abrir');
    const a = await PEDIR.plazoAntesDePedir(C.F, '17:00', 'pickup', 0); ok(a?.hasta.h === v.plazo.hasta.h && !a.abierto && a.abre.h === v.plazo.abre.h, 'antes de enviar dice la misma hora', a);
    const [sc] = await Promise.all([T.L('admin-pedidos-cierre').sinContestar({ cities: ['zpz'], puede: () => true })]); ok(!sc.filas.some((x) => x.num === r.numero) && sc.cerrados >= 1, 'el Super Admin no lo cuenta como «sin contestar»; dice cuántos esperan a que abra', sc.cerrados); }
  { const { r, f } = await pide(C, { cuando: '15:30' }); ok(r.ok && f.vence === '15:10', 'para las 3:30, recién abierto: siguen siendo 10 minutos abiertos', [r, f]); }
  { const { r } = await pide(C); ok(!r.ok, 'cerrado, «lo antes posible» no se puede', r); }

  console.log('2, 3 y 4 · A punto de cerrar, las 24 horas y sin horario');
  { const X = await local([['08:00', await hm(4)]]), { r, f } = await pide(X); ok(r.ok && f.ya && f.min >= 19 && f.min <= 22 && f.dias === 0, 'cierra en unos minutos: no pasa de la hora en que estaría listo', [r, f]); }
  const D = await local([['00:00', '00:00']]);
  { const { r, f } = await pide(D); ok(r.ok && f.ya && f.min === 10, '24 horas: 10 minutos', [r, f]); const a = await PEDIR.plazoAntesDePedir(D.F, 'asap', 'pickup', 0); ok(a.abierto && a.abre === null && /^X tiene hasta las? \d+:\d\d (AM|PM) para contestar\.$/.test(TXT.plazoPedidoFrase(a, 'X', true)), 'abierto: solo dice hasta cuándo', a); }
  { const { r, f } = await pide(D, { cuando: '16:00' }); ok(r.ok && f.min === 10, 'programado con el local abierto: 10 minutos', [r, f]); }
  { const X = await local(null), a = await PEDIR.plazoAntesDePedir(X.F, 'asap', 'pickup', 0), m = await q1(`select round(extract(epoch from z.vence - now()) / 60)::int as m, con_horario as c from plazo_negocio($1, now(), 10) z`, [X.F]), { r } = await pide(X);
    ok(a && !m.c && m.m === 10 && !r.ok, 'sin horario: la cuenta va por reloj, y no toma pedidos', [a, m, r]); }

  console.log('6 · Encargo');
  { const X = await local([['20:00', '23:00']]), PASTEL = await X.it('Pastel'); await q(`insert into encargo_settings (business_id, city_id, cap_dia, efectivo) values ($1, 'zpz', 5, true)`, [X.F]); await q(`insert into item_encargo (item_id, enabled, lead_days, pack, min_packs, campos) values ($1::bigint, true, 1, 1, 1, '[]')`, [PASTEL]);
    const L = [{ item: PASTEL, q: 1, campos: {} }], fe = await PEDIR.fechasEncargo(X.F, L, {}); ok(fe.ok && fe.dias.length > 0, 'hay fechas', fe.ok ? fe.contesta : fe);
    const d = fe.dias[0], d2 = fe.dias.at(-1), U = await T.persona('Clienta'), env = (x) => manda(U, { F: X.F, PAN: PASTEL }, { lineas: [{ item: PASTEL, ch: {}, q: 1, campos: {} }], encargo: { fecha: x.fecha, hora: x.horas[0] } });
    const r = await env(d2), f = r.ok ? await fila(r.numero) : null; ok(r.ok && f.vence === '21:00' && f.dias === 1 && fe.contesta.endsWith(' 21:00'), '3 horas abiertas al día: contesta con 4 horas abiertas (mañana a las 9 PM), no en 24 de reloj, y eso dijo antes', [r, f, fe.contesta]);
    const r1 = await env(d), t = r1.ok ? await q1(`select o.respond_by <= e.prep_from as b from operations o join operation_encargos e on e.operation_id = o.id where o.number = $1`, [r1.numero]) : null; ok(r1.ok && t.b, 'el primer día que se ofrece: contesta antes de que empiece la preparación', r1);
    await vence(r.numero); await LP.vencer({ numero: r.numero }); ok((await T.avisos(r.numero, 'enc_exp')).length === 1 && (await T.avisos(r.numero, 'ord_exp')).length === 0, 'al vencer, el aviso de un encargo, uno'); }

  console.log('7 · Pausa');
  { const { r, f } = await pide(D); await q(`update menu_settings set pause_until = now() + interval '1 hour' where business_id = $1`, [D.F]); await LP.vencer({ numero: r.numero }); const g = await fila(r.numero), { r: r2 } = await pide(D);
    ok(g.status === 'pending' && g.vence === f.vence && !r2.ok, 'en pausa no entran pedidos y el que ya estaba conserva su hora', [g, r2]); await q(`update menu_settings set pause_until = null where business_id = $1`, [D.F]); }

  console.log('8 y 10 · Vencer avisa siempre; la nota');
  { const { U, r } = await pide(D, { nota: 'sin cebolla por favor' }), num = r.numero; const nota = async () => (await LP.pedidoNegocio(D.F, num))?.nota; ok((await nota()) === 'sin cebolla por favor', 'esperando: el negocio lee la nota');
    await vence(num); await Promise.all([LP.vencer({ numero: num }), LP.vencer({ numero: num }), LP.vencer({})]); const A = await T.avisos(num, 'ord_exp');
    ok((await fila(num)).status === 'expired' && A.length === 1 && A[0].u === U && /no contestó a tiempo tu pedido/.test(J(A[0].body)) && /No se te cobró nada/.test(J(A[0].body)) && !/\{/.test(String(A[0].body?.es ?? A[0].body)), 'en efectivo también: un aviso, una vez, con lo del dinero', A); ok(!(await nota()), 'vencido: la nota ya no sale'); }
  { const { r } = await pide(C, { cuando: '18:00' }), v = await T.L('plazo-negocio').venceDeAviso(r.numero), t = await q1(`select body_plazo from notif_templates where key = 'biz_req'`); ok(/3:10/.test(J(v)) && /Contesta antes de \{vence\}/.test(t.body_plazo?.es), 'el aviso al negocio lleva la hora límite', v); }

  console.log('9 · Cuántos puede tener una persona');
  { await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [D.F, `acct_sim_${D.F}`]); await q(`update delivery_settings set pay_card = true where business_id = $1`, [D.F]);
    const U = await T.persona('Clienta'), regla = (await T.L('margenes').reglaCargos(T.adm, 'zpz')).regla, vivas = () => q1(`select count(*)::int as n from sim_intents where destination = $1 and status = 'requires_capture'`, [`acct_sim_${D.F}`]).then((x) => x.n);
    const conT = async (visto) => manda(U, D, { pago: { tipo: 'tarjeta', pm: 'pm_sim_visa_4242' }, regla, ...(visto ? { visto } : {}) });
    for (let i = 0; i < 7; i++) await T.pedido(D.F, U, { st: 'cancelled' });
    const p0 = await conT(), visto = p0.ok ? null : p0.precio; ok(!!visto && await vivas() === 0, 'el servidor dice el total con tarjeta', p0);
    const R = await Promise.all([conT(visto), conT(visto)]), si = R.filter((x) => x.ok), nop = R.filter((x) => !x.ok);
    ok(si.length === 1 && nop.length === 1 && /^Puedes enviar hasta 8 solicitudes de pedido a .* en 24 horas/.test(nop[0].msg.es), 'con 7 enviados hoy, dos a la vez: entra uno y el otro lo explica', R);
    ok(await vivas() === 1 && (await q1(`select count(*)::int as n from operations where user_id = $1::uuid and status = 'pending'`, [U])).n === 1, 'una sola retención, la del que entró', await vivas());
    const g = await conT(visto); ok(!g.ok && await vivas() === 1, 'otro más tampoco, y no retiene nada', g);
    if (si[0]) { await vence(si[0].numero); await LP.vencer({ numero: si[0].numero }); const A = await T.avisos(si[0].numero, 'ord_exp'); ok(await vivas() === 0 && A.length === 1 && /se soltó la retención de \$/.test(J(A[0].body)), 'al vencer se suelta y el aviso dice cuánto', A); }
    const X = await local([['00:00', '00:00']]), W = await T.persona('Clienta'), lista = (t) => q(`update operations set ready_at = now() + $2::interval where user_id = $1::uuid`, [W, t]);
    for (let i = 0; i < 8; i++) await T.pedido(X.F, W, { st: 'confirmed' }); await q(`update operations set sent_at = now() - interval '30 hours' where user_id = $1::uuid`, [W]); await lista('2 hours');
    const v = await manda(W, X); ok(!v.ok && /por delante en .*Podrás pedir otro cuando recibas/.test(v.msg.es) && !/[Cc]ancel/.test(v.msg.es + v.msg.en), 'ocho aceptados sin hora programada y todavía por estar listos: el noveno no, y no le manda cancelar', v);
    await lista('-1 day'); const v2 = await manda(W, X); ok(v2.ok, 'los mismos ocho, que debían estar listos ayer y nadie cerró: el noveno entra', v2); }

  console.log('11, 12 y 13 · Va tarde, cerrar por hoy y DoorDash');
  { const U = await T.persona('Clienta'), BA = T.L('pedido-tarde'), t = await T.pedido(D.F, U, { listo: -60 }), ap = await T.pedido(D.F, U, { listo: 40 }); await q(`update operations set extra_min = 45, ready_at = ready_at + interval '45 minutes' where id = $1::bigint`, [t.id]); await q(`update operations set ready_at = now() + interval '30 minutes', extra_min = 30 where id = $1::bigint`, [t.id]);
    await BA.barrerPedidosTarde().catch(() => undefined); ok((await T.avisos(t.num, 'ord_tardando')).length === 1 && (await T.avisos(ap.num, 'ord_tardando')).length === 0, 'pidió más minutos pero ya pasó la primera hora prometida: va tarde; el que va a tiempo, no');
    const X = await local([['00:00', '00:00']]); for (let i = 0; i < 103; i++) await T.pedido(X.F, U); const V = await T.L('cerrar-hoy').vivosDeHoy(X.F); ok(V.length === 100 && V[0].de === 103, 'con 103 vivos enseña 100 y dice 103', [V.length, V[0]?.de]); }
  { const PM = T.L('pedido-minutos'), src = require('fs').readFileSync(require('path').join(require('../lib/entorno.cjs').RAIZ, 'apps/web/lib/pedido-minutos.ts'), 'utf8'), caso = /\(select (case when d\.status in \([^)]*\) then 'pidiendo' else 'pedido' end) from drive_deliveries d/.exec(src)?.[1];
    const R = caso ? await q(`select d.status, ${caso} as v from unnest(array['requesting', 'quote', 'created', 'confirmed', 'enroute_to_pickup']) as d(status)`) : []; ok(typeof PM.masMinDe === 'function' && J(R.map((x) => x.v)) === J(['pidiendo', 'pidiendo', 'pedido', 'pedido', 'pedido']), '«ya está pedido» solo si DoorDash lo aceptó', R); }
  } finally { await q(`update cities set timezone = 'America/New_York' where id = 'zpz'`); } // su ciudad, como nació (y c4a-comun cierra sus negocios)
}));
