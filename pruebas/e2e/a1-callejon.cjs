// A-1 · Pedidos sin callejón, pieza 3 (docs/diseno/plan/a1-pedidos-sin-callejon.md, reglas 1 a 4 y 13) · Cancelar un pedido YA ACEPTADO, por el negocio y por
// el equipo de To'Latino. Con las acciones y los archivos REALES (panel, admin, pedido-cancelar, mercado, cobros, avisos, drive…), el simulador de la pasarela
// y el de DoorDash de la app, sin servidor. Solo son dobles quién entra (cuenta, panel, staff) y el idioma.
//   1. El negocio, Mercados: retenido y cobrado, con y sin lo de más; el motivo; la existencia vuelve; el aviso dice lo que pasó con el dinero.
//   2. Permisos del panel: «Hoy y pedidos» Y «Cobros». 3. Cuándo no: sin aceptar, ya salió, recogido, con disputa. 4. El equipo, Comida y Mercados: tx:aprobar,
//   su ciudad, nunca lo suyo. 5. DoorDash vivo: «Cancela primero DoorDash», y «con el pedido» cancela las dos cosas. 6. La tasa no cambia. 7. La red.
// Precondiciones propias; no depende de la semilla. Vale en una base recién sembrada y dos veces seguidas.
// Uso: DATABASE_URL=… node pruebas/e2e/a1-callejon.cjs
process.env.TOLATINO_ENTORNO = 'pruebas'; process.env.TOLATINO_DRIVE_SIMULADOR = '1';
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m, x) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${x === undefined ? '' : ` · ${JSON.stringify(x)}`}`); } };
const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D });
const liberarReal = PAS.pasarela.liberar.bind(PAS.pasarela), atascadas = new Set();
PAS.pasarela.liberar = async (pi) => (atascadas.has(pi) ? { ok: false, codigo: 'api_error' } : liberarReal(pi));
let panel = null, SES = null;
// La auditoría, en la tabla real (la de lib/admin.ts, que aquí no se carga: su sesión es la de la app).
const auditar = (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, JSON.stringify(a.before ?? null), JSON.stringify(a.after ?? null), a.reason ?? null]);
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/pagos/pasarela.ts': PAS, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null },
  'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => null }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/admin.ts': { staff: async () => SES, auditar },
  'apps/web/lib/panel.ts': { accesoPanel: async (id, parte) => (panel && panel.negocio.id === id && (panel.kind === 'owner' || panel.partes.includes('all') || panel.partes.includes(parte)) ? panel : null) } };
const L = (r) => cargarApp(`apps/web/${r}.ts`, S);
const ACC = L('app/panel/acciones-mercado'), COM = L('app/panel/acciones-pedidos'), EQ = L('app/admin/acciones-pedidos-equipo'), DRV = L('app/admin/acciones-drive');
const MER = L('lib/mercado'), BAR = L('lib/barrido'), DR = L('lib/drive-dinero'), DD = L('lib/drive-despacho'), DUP = L('lib/admin-negocios-dup'), STF = L('lib/drive-staff'), COB = L('lib/cobros');

const RUN = crypto.randomBytes(4).toString('hex'), M = `a1m-${RUN}`, F = `a1f-${RUN}`, SOLO = `a1s-${RUN}`, SUYO = `a1y-${RUN}`;
let NUM = Number(String(Date.now()).slice(-7)), ITEM, U, DU, ADM;
const persona = async (n) => (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'A1cal') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id;
/* Un pedido aceptado con sus cobros en el simulador. o.merc (Mercados), o.pay ('held' | 'captured'), o.extra (lo de más), o.st/stage/det, o.drive (con su reparto congelado). */
async function pedido(b, o = {}) {
  const merc = o.merc !== false, num = merc ? `M-7${String(++NUM).padStart(8, '0')}` : `7${String(++NUM).padStart(8, '0')}`, full = 2500, extra = o.extra ?? 0, pay = o.pay ?? 'held';
  const op = await D.tx(async (c) => { const id = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, stage, mode, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, pay_status, delivery_cents, confirmed_at)
      values ($1, $2, 'hzl', $3, $4, $5, $6, $7, $8, now(), $9::jsonb, 2500 - $12::int, $10, 'app', gen_random_uuid(), true, $11, $12::int, case when $5 <> 'pending' then now() end) returning id::text`,
    [num, merc ? 'market_order' : 'order', b, o.uid ?? U, o.st ?? 'confirmed', merc ? o.det ?? 'preparando' : null, o.stage ?? 'accepted', o.drive || o.envio ? 'delivery' : 'pickup',
      JSON.stringify({ est_cents: 2500, to: { label: 'Casa', street: '450 Alter St', apt: null, zip: '18201', mi: 1.2, addressId: null } }), full + extra, pay, o.drive ? 300 : 0])).rows[0].id;
    if (o.drive) { const R = await DR.reglaDriveDe(c, b, 'hzl'); if (!R) throw new Error('sin regla de DoorDash'); await DR.congelarDrive(c, id, R); }
    return id; });
  await db.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1::bigint, $2::bigint, '{"es":"Arroz a1","en":"Rice a1"}', 2, 1250, 2500, 0, '[]')`, [op, merc && b === M ? ITEM : null]);
  const pis = [];
  for (const [k, n] of [['full', full], ['extra', extra]]) if (n) {
    const pi = `pi_sim_a1cal_${RUN}_${num}_${k}`, cap = pay === 'captured'; pis.push(pi);
    await db.query(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, refunded_cents, card, capture_method) values ($1, $2, 0, $3, $4, $5, 0, 'pm_sim_visa_4242', 'manual')`, [pi, n, `acct_sim_${b}`, cap ? 'succeeded' : 'requires_capture', cap ? n : 0]);
    await db.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated, payment_method)
      values ($1::bigint, $2, $3, 'hzl', $4, 'card', $5, $6, $6, 0, $7, 'visa', '4242', now(), case when $7 = 'captured' then now() end, true, 'pm_sim_visa_4242')`, [op, o.uid ?? U, b, k, pi, n, pay]);
  }
  return { num, op, pis, b, total: full + extra };
}
const est = (m) => q1(`select status as st, cancelled_by as por, cancel_reason as motivo, pay_status as pay from operations where id = $1::bigint`, [m.op]);
const tarjeta = (m) => q1(`select coalesce(sum(captured_cents - refunded_cents), 0)::int as paga, count(*) filter (where status = 'requires_capture')::int as viva from sim_intents where id = any($1::text[])`, [m.pis]);
const devs = (m) => q(`select r.amount_cents::int as n, r.status as st, r.idem_key as k, r.initiated_by as por, p.id::text as p from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint order by r.id`, [m.op]);
const filaCx = async (m) => (await q1(`select count(*)::int as n from order_business_cancellations where operation_id = $1::bigint`, [m.op])).n;
const avisos = (m) => q(`select tpl, user_id::text as u, title as t, body as es, '' as en from notifications where ref_kind = 'order' and ref_id = $1 and tpl not like 'pay\\_%' order by id`, [m.num]);
const quedan = async () => (await q1(`select stock_left as n from items where id = $1::bigint`, [ITEM])).n;
const cero = async (m) => { const t = await tarjeta(m); return t.paga === 0 && t.viva === 0; };
const intacto = async (m) => { const e = await est(m), n = (await devs(m)).length; return e.st !== 'cancelled' && n === 0 && (await filaCx(m)) === 0; };
const msg = (r) => r.mensaje?.es ?? r.mensaje ?? '';
const viaje = (m) => q1(`select status, id::text from drive_deliveries where operation_id = $1::bigint order by drive_deliveries.id desc limit 1`, [m.op]);
const neg = (m, motivo = 'agotado', texto = '') => ACC.mercCancelar(m.b, m.num, motivo, texto);

(async () => {
  const flag0 = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.drive'`);
  try {
    U = await persona('Cliente'); DU = await persona('Duena'); ADM = await persona('Equipo');
    const dueno = (b) => { panel = { yo: { id: DU }, negocio: { id: b, city_id: 'hzl' }, kind: 'owner', partes: [] }; };
    for (const [b, cat] of [[M, 'NEG-MERC'], [F, 'NEG-FOOD'], [SOLO, 'NEG-MERC'], [SUYO, 'NEG-FOOD']]) {
      await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on, phone, address) values ($1, 'hzl', $2, $3, 'active', '{pedidos}', '+15705550142', '12 N Wyoming St, Hazleton PA 18201')`, [b, cat, `Prueba a1 ${b}`]);
      await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [b, `acct_sim_${b}`]);
      await db.query(`insert into delivery_settings (business_id, pay_card, auto_offer) values ($1, true, false) on conflict (business_id) do update set pay_card = true, auto_offer = false`, [b]);
      await db.query(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [b, b === SUYO ? ADM : DU]);
    }
    const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [M])).id;
    ITEM = (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, stock_mode, stock_left) values ($1, 'menu', $2::bigint, '{"es":"Arroz a1","en":"Rice a1"}', 1250, 0, '{pick}', 'qty', 10) returning id::text`, [M, sec])).id;
    const staff = (o = {}) => ({ id: ADM, role: 'admin', cities: [], ciudadesRol: [], puede: () => true, ...o });

    console.log('1 · El negocio cancela un pedido del mercado');
    dueno(M);
    { const m = await pedido(M), n0 = await quedan(), r = await neg(m), e = await est(m), A = await avisos(m), c = A.find((a) => a.tpl === 'merc_cx_neg');
      ok(r.ok && e.st === 'cancelled' && e.por === 'business' && e.motivo === 'agotado' && e.pay === 'released' && await cero(m) && (await devs(m)).length === 0, 'retenido: se suelta, $0 y nada que devolver', [r, e, await tarjeta(m)]);
      ok(await filaCx(m) === 1 && await quedan() === n0 + 2, 'queda en las cancelaciones del negocio y la existencia vuelve', [n0, await quedan()]);
      ok(A.length === 1 && c?.u === U && c.es.includes(m.num) && !c.es.includes('#M-') && /No se cobró nada/.test(c.es) && !/\{/.test(c.es + c.en + c.t), 'el cliente lee el motivo y que no se cobró nada', A);
      const r2 = await neg(m); ok(r2.ok && (await avisos(m)).length === 1 && await quedan() === n0 + 2 && await filaCx(m) === 1, 'tocarlo otra vez no repite nada', r2); }
    { const m = await pedido(M, { pay: 'captured' }), n0 = await quedan(); SES = staff();
      const R = await Promise.all([neg(m), neg(m), EQ.pedidoCancelarEquipo(m.num, 'error', '')]), A = await avisos(m);
      ok(R.some((r) => r.ok) && await cero(m) && (await devs(m)).length === 1 && await quedan() === n0 + 2 && A.filter((a) => a.u === U).length === 1, 'dos toques del negocio y uno del equipo a la vez: una cancelación, una devolución, un aviso', [R, A]); }
    { const RP = await persona('Reparte'), d = (await q1(`insert into delivery_drivers (business_id, user_id, display_name, status, accepted_at) values ($1, $2, 'Reparte', 'active', now()) returning id`, [M, RP])).id;
      const m = await pedido(M, { envio: true, det: 'listo', stage: 'ready' }); await db.query(`update operations set driver_id = $2::bigint where id = $1::bigint`, [m.op, d]);
      const r = await neg(m), a = (await avisos(m)).filter((x) => x.u === RP); ok(r.ok && a.length === 1 && a[0].tpl === 'drv_cx' && a[0].es.includes(` ${m.num} de `), 'con repartidor asignado que no lo ha recogido: se cancela y él lo sabe', [r, a]); }
    { const m = await pedido(M, { extra: 700, det: 'pesado' }), r = await neg(m, 'cierre');
      ok(r.ok && (await est(m)).pay === 'released' && await cero(m) && r.devolucion.liberadas === 1, 'con lo de más, pesado: se sueltan las dos retenciones', [r, await tarjeta(m)]); }
    for (const extra of [0, 700]) {
      const m = await pedido(M, { pay: 'captured', det: 'listo', stage: 'ready', extra }), r = await neg(m, 'otro', 'Se fue la luz'), V = await devs(m), a = (await avisos(m)).find((x) => x.tpl === 'merc_cx_neg');
      ok(r.ok && await cero(m) && V.length === (extra ? 2 : 1) && V.every((x) => x.st === 'done' && x.por === 'business' && x.k === `mcx-${m.op}-p${x.p}`), `cobrado${extra ? ' con lo de más' : ''} y listo: vuelve entero, con su llave de siempre`, [r, V]);
      ok(a && !a.es.includes('Se fue la luz') && !/No se cobró nada/.test(a.es) && a.es.includes(`$${(2500 + extra) / 100} `), 'el aviso dice lo devuelto; lo que el negocio escribió no sale al cliente', a);
      await MER.repararMercado(M); ok((await devs(m)).length === V.length && await cero(m), 'y el barrido no devuelve otra vez');
    }
    { const m = await pedido(M); atascadas.add(m.pis[0]); const r = await neg(m), a = (await avisos(m))[0];
      ok(r.ok && (await est(m)).st === 'cancelled' && r.devolucion.retenidas === 1 && /todavía no se soltó/.test(a.es), 'si la retención no se suelta, lo dice (no promete)', [r, a]);
      atascadas.clear(); await MER.repararMercado(M); ok(await cero(m), 'y el barrido la suelta'); }

    { const T = L('lib/devolucion-cancelar').dineroAlCancelarVarios, v = (x) => [T(x), T(x, 'negocio')].flatMap((b) => [b.es, b.en]);
      const mixto = v([{ e: 'hecha', monto: 2500 }, { e: 'liberada', monto: 700 }]), mal = v([{ e: 'fallida', monto: 2500 }, { e: 'retenida', monto: 700 }]);
      ok([...mixto, ...mal].every((t) => t.includes('$25') && t.includes('$7') && !/No se (había )?cobr|Nothing (was|had)/.test(t)), 'con un cobro devuelto y otro suelto dice los dos, nunca «No se cobró nada»', [mixto, mal]); }

    console.log('2 · Los permisos y el motivo');
    { const m = await pedido(M), er = [];
      for (const p of [{ kind: 'member', partes: ['ord'] }, { kind: 'member', partes: ['pay'] }, { kind: 'member', partes: ['cat'] }]) { panel = { yo: { id: DU }, negocio: { id: M, city_id: 'hzl' }, ...p }; er.push(await neg(m)); }
      dueno(F); er.push(await ACC.mercCancelar(F, m.num, 'cierre', '')); panel = null; er.push(await neg(m));
      ok(er.every((r) => !r.ok) && await intacto(m) && (await tarjeta(m)).viva === 1, 'sin «Cobros», sin «Hoy y pedidos», otro negocio o sin sesión: no', er);
      dueno(M); const ma = [await neg(m, ''), await neg(m, 'inventado'), await neg(m, 'otro', 'x'), await neg(m, 'cliente_pidio')];
      ok(ma.every((r) => !r.ok && msg(r)) && await intacto(m), 'sin un motivo de su lista (u «Otro» sin texto): no', ma);
      panel = { yo: { id: DU }, negocio: { id: M, city_id: 'hzl' }, kind: 'member', partes: ['ord', 'pay'] }; const r = await neg(m); ok(r.ok && await cero(m), 'con las dos partes, sí', r); dueno(M); }

    console.log('3 · Cuándo no');
    for (const [que, o, re] of [['sin aceptar', { st: 'pending', stage: null }, /No puedo/], ['ya en camino', { stage: 'on_the_way', det: 'camino', envio: true }, /en camino/], ['ya entregado', { st: 'done', det: 'entregado', pay: 'captured' }, /entreg/]]) {
      const m = await pedido(M, o), r = await neg(m); SES = staff(); const s = await EQ.pedidoCancelarEquipo(m.num, 'error', '');
      ok(!r.ok && re.test(msg(r)) && !s.ok && await intacto(m), `${que}: ni el negocio ni el equipo`, [r, s]);
    }
    { const m = await pedido(M, { envio: true, det: 'listo', stage: 'ready' }); await db.query(`insert into delivery_codes (operation_id, city_id, cliente, recogida, recogido_at) values ($1::bigint, 'hzl', '1234', '5678', now()) on conflict (operation_id) do update set recogido_at = now()`, [m.op]);
      const r = await neg(m), s = await EQ.pedidoCancelarEquipo(m.num, 'error', ''); ok(!r.ok && !s.ok && await intacto(m), 'recogido con su código: no', [r, s]); }
    for (const [b, merc] of [[M, true], [F, false]]) for (const st of ['needs_response', 'under_review', 'lost']) {
      const m = await pedido(b, { merc, pay: 'captured' }); await db.query(`insert into disputes (payment_id, stripe_dispute_id, amount_cents, status) select id, $2, 2500, $3 from payments where operation_id = $1::bigint`, [m.op, `dp_a1cal_${RUN}_${m.num}`, st]);
      dueno(b); const r = merc ? await neg(m) : await COM.pedidoCancelar(b, m.num, 'cierre', ''), s = await EQ.pedidoCancelarEquipo(m.num, 'error', '');
      ok(!r.ok && /To'Latino/.test(msg(r)) && !s.ok && /disputa/.test(s.mensaje) && await intacto(m), `${merc ? 'Mercados' : 'Comida'} con disputa (${st}): lo resuelve el equipo, por la disputa`, [r, s]);
    }

    console.log('4 · El equipo de To\'Latino');
    for (const [b, merc] of [[M, true], [F, false]]) for (const pay of ['held', 'captured']) {
      const m = await pedido(b, { merc, pay, extra: merc ? 700 : 0 }), que = `${merc ? 'Mercados' : 'Comida'} ${pay === 'held' ? 'retenido' : 'cobrado'}`; SES = staff();
      const r = await EQ.pedidoCancelarEquipo(m.num, 'negocio_no_puede', ''), e = await est(m), V = await devs(m), A = await avisos(m), c = A.filter((a) => a.tpl === 'cx_equipo'), n = A.filter((a) => a.tpl === 'biz_cx_equipo'), num = merc ? m.num : `#${m.num}`;
      ok(r.ok && e.st === 'cancelled' && e.por === 'admin' && e.motivo === 'negocio_no_puede' && await cero(m) && await filaCx(m) === 0, `${que}: cancelado por el equipo, $0 y sin contarle al negocio`, [r, e]);
      ok(V.length === (pay === 'held' ? 0 : merc ? 2 : 1) && V.every((x) => x.st === 'done' && x.por === 'admin' && x.k === (merc ? `mcx-${m.op}-p${x.p}` : `pcx-${m.op}`)), 'el dinero, por el mismo camino y con la misma llave', V);
      ok(c.length === 1 && c[0].u === U && n.length >= 1 && n.some((a) => a.u === DU) && A.length === c.length + n.length && [...c, ...n].every((a) => a.es.includes(` ${num}`) && !/\{|#M-/.test(a.es + a.en)), 'avisa al cliente y al negocio, cada uno una vez', A);
      const au = await q(`select actor_id::text as a, reason, after from audit_entries where action = 'pedido.cancelar_equipo' and target_id = $1`, [m.op]);
      ok(au.length === 1 && au[0].a === ADM && au[0].reason && au[0].after.motivo === 'negocio_no_puede', 'y en la auditoría', au);
      const r2 = await EQ.pedidoCancelarEquipo(m.num, 'negocio_no_puede', ''); ok(r2.ok && (await devs(m)).length === V.length && (await avisos(m)).length === A.length, 'tocarlo otra vez no repite nada', r2);
    }
    for (const [b, merc] of [[M, true], [F, false]]) {
      const m = await pedido(b, { merc }), mio = await pedido(b, { merc, uid: ADM }), er = [];
      for (const [s, num] of [[null, m.num], [staff({ puede: (a, x) => !(a === 'tx' && x === 'aprobar') }), m.num], [staff({ cities: ['alw'], ciudadesRol: ['alw'] }), m.num], [staff(), mio.num], [staff(), 'M-1; drop']]) { SES = s; er.push(await EQ.pedidoCancelarEquipo(num, 'error', '')); }
      SES = staff(); er.push(await EQ.pedidoCancelarEquipo(m.num, '', ''), await EQ.pedidoCancelarEquipo(m.num, 'cierre', ''), await EQ.pedidoCancelarEquipo(m.num, 'otro', ' '));
      ok(er.every((r) => !r.ok && r.mensaje) && await intacto(m) && await intacto(mio), `${merc ? 'Mercados' : 'Comida'}: sin tx:aprobar, de otra ciudad, su propio pedido, sin motivo: no`, er);
      SES = staff({ cities: ['hzl'], ciudadesRol: ['hzl'] }); ok((await EQ.pedidoCancelarEquipo(m.num, 'otro', 'Pidió el fundador')).ok && await cero(m), 'con el rol de esa ciudad, sí');
      SES = staff({ id: DU }); await EQ.pedidoCancelarEquipo(mio.num, 'error', '').then(async (r) => ok(!r.ok && await intacto(mio), 'la dueña con rol del equipo no cancela lo de su negocio', r));
    }
    { const m = await pedido(SUYO, { merc: false }); SES = staff(); const r = await EQ.pedidoCancelarEquipo(m.num, 'error', ''); ok(!r.ok && await intacto(m), 'ni el pedido de su propio negocio', r); }

    console.log('5 · Con DoorDash');
    await db.query(`update feature_flags set enabled = true, scope = 'city', cities = array(select distinct unnest(coalesce(cities, '{}') || array['hzl']::text[])) where key = 'reparto.drive'`);
    for (const b of [M, F]) { const x = await DR.guardarReglaDrive(b, DU, { modo: 'always', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 1500 }, (await q1(`select (drive_regla_negocio($1)).id::text as id`, [b])).id); if (!x.ok) throw new Error(x.msg.es); }
    const conViaje = async (b, o) => { const m = await pedido(b, { ...o, drive: true }), r = await DD.mandarDrive(m.op, 'siempre'), v = await viaje(m); if (v?.status !== 'created') throw new Error(`DoorDash no lo tomó: ${JSON.stringify([r, v])}`); return m; };
    for (const [b, merc, pay] of [[M, true, 'held'], [M, true, 'captured'], [F, false, 'held'], [F, false, 'captured']]) {
      const m = await conViaje(b, { merc, pay, det: 'listo', stage: 'ready' }), que = `${merc ? 'Mercados' : 'Comida'} ${pay === 'held' ? 'retenido' : 'cobrado'}`; SES = staff(); dueno(b);
      const r = [await EQ.pedidoCancelarEquipo(m.num, 'error', ''), ...(merc ? [await neg(m)] : [])];
      ok(r.every((x) => !x.ok && /Cancela primero DoorDash/.test(msg(x))) && await intacto(m) && (await viaje(m)).status === 'created', `${que}, con el viaje vivo: «Cancela primero DoorDash»`, r);
      const c = await DRV.driveCancelar(m.op, true, 'La tienda cerró hoy'), e = await est(m), V = await devs(m), A = await avisos(m);
      ok(c.ok && (await viaje(m)).status === 'cancelled' && e.st === 'cancelled' && e.por === 'admin' && await cero(m), `${que}: «Cancelar en DoorDash y el pedido» cancela las dos cosas y deja al cliente en $0`, [c, e, await tarjeta(m), V]);
      ok(V.length === (pay === 'held' ? 0 : 1) && A.filter((a) => a.tpl === 'cx_equipo').length === 1 && !A.some((a) => a.es.includes('La tienda cerró hoy')), 'una sola devolución, un aviso, y el motivo interno no sale al cliente', [V, A]);
    }
    { const m = await conViaje(M, { det: 'listo', stage: 'ready' }); dueno(M);
      const v = await STF.cancelarEntregaDriveNegocio({ negocio: M, numero: m.num, userId: DU, motivo: 'La tienda cerró hoy' }), r = await neg(m), k = await q1(`select customer_refund_cents as c from drive_closures where operation_id = $1::bigint`, [m.op]);
      ok(v.ok && r.ok && await cero(m) && k?.c === 0, 'el mercado, en dos pasos: cancela DoorDash (con el pago solo retenido) y después el pedido', [v, r, k]); }
    { const m = await conViaje(F, { merc: false, pay: 'captured' }); dueno(F); const r = await COM.pedidoCancelar(F, m.num, 'cierre', '');
      ok(r.ok && (await viaje(m)).status === 'cancelled' && (await est(m)).por === 'business' && await cero(m), 'el dueño en Comida, como antes: el viaje y el pedido de una vez', r); }
    { const m = await conViaje(M, { det: 'listo', stage: 'ready', pay: 'captured' }); await db.query(`insert into disputes (payment_id, stripe_dispute_id, amount_cents, status) select id, $2, 2500, 'needs_response' from payments where operation_id = $1::bigint`, [m.op, `dp_a1cal_${RUN}_${m.num}`]);
      const c = await DRV.driveCancelar(m.op, true, 'La tienda cerró hoy'); ok(!c.ok && (await viaje(m)).status === 'created' && await intacto(m), 'con disputa, «y el pedido» no toca ni el viaje', c); }

    console.log('6 · La tasa de cancelación del negocio');
    { const t = async (b) => q1(`select aceptados, cancelados, tasa::text from tasa_cancelacion_negocio($1, 30)`, [b]), lista = async (b) => { const F2 = []; let cur = null; do { const v = await DUP.vistaCancelaciones(staff(), cur); F2.push(...v.filas); cur = v.siguiente; } while (cur); return F2.find((x) => x.id === b); };
      const tm = await t(M), tf = await t(F), lf = await lista(F);
      ok((await q1(`select count(*)::int as n from order_business_cancellations where business_id = $1`, [M])).n > 3 && tm.cancelados === 0 && !(await lista(M)), 'las de Mercados no cuentan: ni en la tasa ni en la lista del Super Admin', tm);
      ok(tf.cancelados === 1 && lf?.n === 1, 'en Comida solo la del negocio, nunca las del equipo', [tf, lf]); }

    console.log('7 · La red: un negocio cuyo único pendiente es un cancelado cobrado sin devolver');
    { const m = await pedido(SOLO, { pay: 'captured' });
      await db.query(`update operations set status = 'cancelled', cancelled_by = 'business', cancelled_at = now(), updated_at = now() where id = $1::bigint`, [m.op]); // el proceso murió antes de devolver
      ok((await BAR.negociosConRetenido()).includes(SOLO), 'el barrido lo elige');
      await MER.repararMercado(SOLO); ok(await cero(m) && !(await BAR.negociosConRetenido()).includes(SOLO), 'lo devuelve y sale de la lista', await devs(m)); }
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally {
    await db.query(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.drive'`, [flag0?.enabled ?? false, flag0?.scope ?? 'all', flag0?.cities ?? []]).catch((e) => { fallas++; console.log('  ✗ no pude dejar reparto.drive como estaba:', e.message); });
    // Lo que quedó vivo a propósito (los «no») se cierra sin dinero, y los negocios quedan suspendidos: ningún barrido de otra prueba lo recoge.
    await db.query(`update sim_intents set status = 'canceled' where id like $1 and status = 'requires_capture'`, [`pi_sim_a1cal_${RUN}_%`]).catch(() => undefined);
    await db.query(`update payments set status = 'released' where business_id = any($1::text[]) and status = 'held'`, [[M, F, SOLO, SUYO]]).catch(() => undefined);
    await db.query(`update businesses set status = 'suspended' where id = any($1::text[])`, [[M, F, SOLO, SUYO]]).catch(() => undefined);
    await db.end().catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} a1-callejon: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
