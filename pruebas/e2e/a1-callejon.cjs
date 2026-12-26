// A-1 · Pedidos sin callejón, pieza 3 (docs/diseno/plan/a1-pedidos-sin-callejon.md, reglas 1 a 4 y 13) · Cancelar un pedido YA ACEPTADO, por el negocio y por
// el equipo de To'Latino. Con las acciones y los archivos REALES (panel, admin, pedido-cancelar, mercado, cobros, avisos, drive…), el simulador de la pasarela
// y el de DoorDash de la app, sin servidor. Solo son dobles quién entra (cuenta, panel, staff) y el idioma.
//   1. El negocio, Mercados: retenido y cobrado, con y sin lo de más; el motivo; la existencia vuelve; el aviso dice lo que pasó con el dinero.
//   2. Permisos del panel: «Hoy y pedidos» Y «Cobros». 3. Cuándo no: sin aceptar, ya salió, recogido, con disputa. 4. El equipo, Comida y Mercados: tx:aprobar,
//   su ciudad, nunca lo suyo. 5. DoorDash vivo: «Cancela primero DoorDash», y «con el pedido» cancela las dos cosas. 6. La tasa no cambia. 7. La red.
//   8. (Pieza 4, reglas 5 a 9) «No se pudo entregar» en Comida, Mercados y Tiendas: las tres pruebas del repartidor, qué vuelve, en efectivo, DoorDash y alcohol.
//   9. (Pieza 5, reglas 10 a 12) «No me llegó» en los tres: el plazo, los motivos, 7 días, nada mueve dinero solo, lo retenido lleva a cerrar y nada vuelve dos veces.
//   Y (revisión): qué llamada cuenta, el cierre de DoorDash con el pedido vivo, la comisión del viaje, y lo que no se puede anotar.
//   10. (Pieza 6, regla 14) La alarma «En camino»: el aviso al negocio una vez, la alerta al equipo más tarde y su cierre; uno que falla no frena a los demás.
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
let repartidor = null; // quién entra a la app del repartidor
const liberarReal = PAS.pasarela.liberar.bind(PAS.pasarela), atascadas = new Set();
PAS.pasarela.liberar = async (pi) => (atascadas.has(pi) ? { ok: false, codigo: 'api_error' } : liberarReal(pi));
let panel = null, SES = null;
// La auditoría, en la tabla real (la de lib/admin.ts, que aquí no se carga: su sesión es la de la app).
const auditar = (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, JSON.stringify(a.before ?? null), JSON.stringify(a.after ?? null), a.reason ?? null]);
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/pagos/pasarela.ts': PAS, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null },
  'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => (repartidor ? { id: repartidor } : null) }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/admin.ts': { staff: async () => SES, auditar },
  'apps/web/lib/panel.ts': { accesoPanel: async (id, parte) => (panel && panel.negocio.id === id && (panel.kind === 'owner' || panel.partes.includes('all') || panel.partes.includes(parte)) ? panel : null) } };
const L = (r) => cargarApp(`apps/web/${r}.ts`, S);
const ACC = L('app/panel/acciones-mercado'), COM = L('app/panel/acciones-pedidos'), EQ = L('app/admin/acciones-pedidos-equipo'), DRV = L('app/admin/acciones-drive');
const MER = L('lib/mercado'), BAR = L('lib/barrido'), DR = L('lib/drive-dinero'), DD = L('lib/drive-despacho'), DUP = L('lib/admin-negocios-dup'), STF = L('lib/drive-staff'), COB = L('lib/cobros');
const APA = L('app/panel/acciones-apartados'), REP = L('app/repartidor/acciones'), NE = L('lib/encargo-no-entregado'), NA = L('lib/nadie-abre'), APT = L('lib/apartados');
const CX = L('lib/pedido-cancelar'), AYU = L('lib/ayuda'), AYC = L('lib/ayuda-cita'), CIT = L('app/panel/acciones-citas'), TAR = L('lib/entrega-tarde');

const RUN = crypto.randomBytes(4).toString('hex'), M = `a1m-${RUN}`, F = `a1f-${RUN}`, SOLO = `a1s-${RUN}`, SUYO = `a1y-${RUN}`, T = `a1t-${RUN}`;
let NUM = Number(String(Date.now()).slice(-7)), ITEM, U, DU, ADM;
const persona = async (n) => (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'A1cal') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id;
/* Un pedido aceptado con sus cobros en el simulador. o.merc (Mercados), o.pay ('held' | 'captured'), o.extra (lo de más), o.st/stage/det, o.drive (con su reparto congelado). o.flete y o.propina
   (con envío, aparte de los $25), o.hold (un envío de Tiendas), o.efectivo (sin cobro). */
async function pedido(b, o = {}) {
  const merc = o.merc !== false, num = o.hold ? `A-7${String(++NUM).padStart(8, '0')}` : merc ? `M-7${String(++NUM).padStart(8, '0')}` : `7${String(++NUM).padStart(8, '0')}`, flete = o.flete ?? 0, propina = o.propina ?? 0, full = 2500 + flete + propina, extra = o.extra ?? 0, pay = o.pay ?? 'held';
  const op = await D.tx(async (c) => { const id = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, stage, mode, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, pay_status, delivery_cents, confirmed_at, tip_cents)
      values ($1, $2, 'hzl', $3, $4, $5, $6, $7, $8, now(), $9::jsonb, 2500 - $12::int, $10, $13, gen_random_uuid(), true, $11, $12::int + $14::int, case when $5 <> 'pending' then now() end, $15::int) returning id::text`,
    [num, o.hold ? 'hold' : merc ? 'market_order' : 'order', b, o.uid ?? U, o.st ?? 'confirmed', merc && !o.hold ? o.det ?? 'preparando' : null, o.stage ?? 'accepted', o.drive || o.envio ? 'delivery' : 'pickup',
      JSON.stringify({ est_cents: 2500, to: { label: 'Casa', street: '450 Alter St', apt: null, zip: '18201', mi: 1.2, addressId: null }, ...(o.hold ? { como: 'envio' } : {}) }), full + extra, o.efectivo ? null : pay, o.drive ? 300 : 0, o.efectivo ? 'entrega' : 'app', flete, propina])).rows[0].id;
    if (o.drive) { const R = await DR.reglaDriveDe(c, b, 'hzl'); if (!R) throw new Error('sin regla de DoorDash'); await DR.congelarDrive(c, id, R); }
    return id; });
  await db.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1::bigint, $2::bigint, '{"es":"Arroz a1","en":"Rice a1"}', 2, 1250, 2500, 0, '[]')`, [op, merc && b === M ? ITEM : null]);
  const pis = [];
  for (const [k, n] of [['full', full], ['extra', extra]]) if (n && !o.efectivo) {
    const pi = `pi_sim_a1cal_${RUN}_${num}_${k}`, cap = pay === 'captured'; pis.push(pi);
    await db.query(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, refunded_cents, card, capture_method) values ($1, $2, 0, $3, $4, $5, 0, 'pm_sim_visa_4242', 'manual')`, [pi, n, `acct_sim_${b}`, cap ? 'succeeded' : 'requires_capture', cap ? n : 0]);
    await db.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated, payment_method)
      values ($1::bigint, $2, $3, 'hzl', $4, 'card', $5, $6, $6, 0, $7, 'visa', '4242', now(), case when $7 = 'captured' then now() end, true, 'pm_sim_visa_4242')`, [op, o.uid ?? U, b, k, pi, n, pay]);
  }
  return { num, op, pis, b, total: full + extra };
}
const SOLA = cargarApp('apps/web/lib/devolucion-sola.ts', S), vence = (m) => db.query(`update refund_dues set next_at = now() where operation_id = $1::bigint`, [m.op]); // la próxima vuelta, sin esperar 10 minutos
const est = (m) => q1(`select status as st, cancelled_by as por, cancel_reason as motivo, pay_status as pay from operations where id = $1::bigint`, [m.op]);
const tarjeta = (m) => q1(`select coalesce(sum(captured_cents - refunded_cents), 0)::int as paga, count(*) filter (where status = 'requires_capture')::int as viva from sim_intents where id = any($1::text[])`, [m.pis]);
const devs = (m) => q(`select r.amount_cents::int as n, r.status as st, r.idem_key as k, r.initiated_by as por, p.id::text as p from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint order by r.id`, [m.op]);
const filaCx = async (m) => (await q1(`select count(*)::int as n from order_business_cancellations where operation_id = $1::bigint`, [m.op])).n;
const avisos = (m) => q(`select tpl, user_id::text as u, title as t, body as es, '' as en from notifications where ref_kind in ('order', 'apartado') and ref_id = $1 and tpl not like 'pay\\_%' order by id`, [m.num]);
const quedan = async () => (await q1(`select stock_left as n from items where id = $1::bigint`, [ITEM])).n;
const cero = async (m) => { const t = await tarjeta(m); return t.paga === 0 && t.viva === 0; };
const intacto = async (m) => { const e = await est(m), n = (await devs(m)).length; return e.st !== 'cancelled' && n === 0 && (await filaCx(m)) === 0; };
const msg = (r) => r.mensaje?.es ?? r.mensaje ?? '';
const viaje = (m) => q1(`select status, id::text from drive_deliveries where operation_id = $1::bigint order by drive_deliveries.id desc limit 1`, [m.op]);
const neg = (m, motivo = 'agotado', texto = '') => ACC.mercCancelarNegocio(m.b, m.num, motivo, texto);

(async () => {
  const flag0 = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.drive'`);
  try {
    U = await persona('Cliente'); DU = await persona('Duena'); ADM = await persona('Equipo');
    const dueno = (b) => { panel = { yo: { id: DU }, negocio: { id: b, city_id: 'hzl' }, kind: 'owner', partes: [] }; };
    for (const [b, cat] of [[M, 'NEG-MERC'], [F, 'NEG-FOOD'], [SOLO, 'NEG-MERC'], [SUYO, 'NEG-FOOD'], [T, 'NEG-TIENDA']]) {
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
      atascadas.clear(); await vence(m); await MER.repararMercado(M); ok(await cero(m), 'y el barrido la suelta'); }

    { const T = L('lib/devolucion-cancelar').dineroAlCancelarVarios, v = (x) => [T(x), T(x, 'negocio')].flatMap((b) => [b.es, b.en]);
      const mixto = v([{ e: 'hecha', monto: 2500 }, { e: 'liberada', monto: 700 }]), mal = v([{ e: 'fallida', monto: 2500 }, { e: 'retenida', monto: 700 }]);
      ok([...mixto, ...mal].every((t) => t.includes('$25') && t.includes('$7') && !/No se (había )?cobr|Nothing (was|had)/.test(t)), 'con un cobro devuelto y otro suelto dice los dos, nunca «No se cobró nada»', [mixto, mal]); }

    console.log('2 · Los permisos y el motivo');
    { const m = await pedido(M), er = [];
      for (const p of [{ kind: 'member', partes: ['ord'] }, { kind: 'member', partes: ['pay'] }, { kind: 'member', partes: ['cat'] }]) { panel = { yo: { id: DU }, negocio: { id: M, city_id: 'hzl' }, ...p }; er.push(await neg(m)); }
      dueno(F); er.push(await ACC.mercCancelarNegocio(F, m.num, 'cierre', '')); panel = null; er.push(await neg(m));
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

    { const mal = []; for (const [b, merc] of [[M, true], [F, false]]) for (const [st, rec, puede] of [['delivered', true, false], ['returned', true, false], ['delivered', false, false], ['cancelled', true, false], ['cancelled', false, true]]) {
        const m = await pedido(b, { merc, pay: 'captured', envio: true, det: 'listo', stage: 'ready' }); await D.tx(async (c) => { await c.query('set local session_replication_role = replica'); await c.query(`insert into drive_deliveries (city_id, business_id, operation_id, attempt, external_delivery_id, status, picked_up_at) values ('hzl', $1, $2::bigint, 1, $3, $4, case when $5 then now() end)`, [b, m.op, `tl-a1x-${RUN}-${m.op}`, st, rec]); });
        SES = staff(); dueno(b); const r = puede ? [await EQ.pedidoCancelarEquipo(m.num, 'error', '')] : [await (merc ? neg(m) : COM.pedidoCancelar(b, m.num, 'cierre', '')), await EQ.pedidoCancelarEquipo(m.num, 'error', '')];
        if (puede ? !r[0].ok || !(await cero(m)) : r.some((x) => x.ok || !/DoorDash ya lo recogió/.test(msg(x))) || !(await intacto(m)) || (await tarjeta(m)).paga !== 2500) mal.push([b, st, rec, r]); }
      ok(!mal.length, 'lo que DoorDash recogió, entregó o devolvió no lo cancela nadie, aunque el pedido todavía no se haya cerrado', mal); }
    { const m = await conViaje(M, { det: 'listo', stage: 'ready', pay: 'captured' }), al = () => q(`select a.id::text, a.business_id as b, (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) as nota from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = $1`, [`cancelacion:drive-vivo-${m.op}`]);
      const recogio = () => db.query(`insert into delivery_codes (operation_id, city_id, cliente, recogida, recogido_at) values ($1::bigint, 'hzl', '1234', '5678', now()) on conflict (operation_id) do update set recogido_at = now()`, [m.op]);
      const D2 = cargarApp('apps/web/app/admin/acciones-drive.ts', { ...S, 'apps/web/lib/drive-staff.ts': { ...STF, cancelarEntregaDriveStaff: async (...a) => { const r = await STF.cancelarEntregaDriveStaff(...a); await recogio(); return r; } } }); // otro cambio gana entre los dos pasos
      SES = staff(); const r = await D2.driveCancelar(m.op, true, 'La tienda cerró hoy'), A1 = await al(); await CX.avisarCierreSinCancelar(m.op); await CX.avisarCierreSinCancelar();
      ok(!r.ok && (await est(m)).st === 'confirmed' && A1.length === 1 && A1[0].b === M && (await al()).length === 1, 'el viaje se cerró «con el pedido» y el pedido sigue vivo: una alerta al equipo de dinero, una sola', [r, A1]);
      await db.query(`update operations set status = 'done', done_at = now() where id = $1::bigint`, [m.op]); await CX.avisarCierreSinCancelar(); await CX.avisarCierreSinCancelar(); ok((await al())[0]?.nota === 'resuelta_sola', 'y se cierra sola cuando el pedido se cierra', await al()); }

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

    console.log('8 · «No se pudo entregar»');
    const R1 = await persona('Reparte'), R2 = await persona('Otro'), DVR = {};
    for (const b of [M, F, T]) for (const u of [R1, R2]) (DVR[b] ??= {})[u] = (await q1(`insert into delivery_drivers (business_id, user_id, display_name, status, accepted_at) values ($1, $2, 'Reparte', 'active', now()) returning id::text`, [b, u])).id;
    const min = (n) => new Date(Date.now() - n * 60000).toISOString();
    const evento = (m, kind, uid, hace) => db.query(`insert into operation_events (operation_id, kind, actor, actor_id, note, at) values ($1::bigint, $2, 'member', $3, '{"es":"a1","en":"a1"}', $4::timestamptz)`, [m.op, kind, uid, min(hace)]);
    // Una llamada suya que empezó hace `hace` minutos y timbró `seg` segundos.
    const llama = async (m, uid, hace, st = 'missed', seg = 25) => D.tx(async (c) => { await c.query('set local session_replication_role = replica'); await c.query(`insert into masked_calls (city_id, order_id, caller_role, caller_user, callee_role, status, provider, expires_at, created_at, pin_salt, pin_hash, claimed_at, rang_at, call_ref, ended_at)
      values ('hzl', $1::bigint, 'driver', $2, 'customer', $3, 'simulador', now(), $4::timestamptz, $5, $5 || $5, case when $3 <> 'expired' then $4::timestamptz end, case when $3 in ('missed', 'failed', 'bridging') then $4::timestamptz end, case when $3 <> 'expired' then 'a1cal-' || $5 end, case when $3 in ('missed', 'failed') then $4::timestamptz + make_interval(secs => $6::int) end) returning id::text`, [m.op, uid, st, min(hace), crypto.randomBytes(16).toString('hex'), seg]).then((r) => { m.llamada = r.rows[0].id; }); });
    const fotoDe = async (m, uid, hace = 1) => (await q1(`insert into media (owner_kind, owner_id, url, uploaded_by, private, created_at) values ('delivery', $1, $2, $3, true, $4::timestamptz) returning id::text`, [m.op, `/api/entrega/foto/a1-${crypto.randomUUID()}`, uid, min(hace)])).id;
    // Un pedido que ya salió con R1. llego: hace cuántos minutos; llamadas: cuántas suyas después de llegar.
    const salio = async (b, o = {}, x = {}) => { const m = await pedido(b, { envio: true, stage: 'on_the_way', det: 'camino', flete: 300, propina: b === M ? 0 : 200, merc: b === M, hold: b === T, pay: b === F ? 'captured' : 'held', ...o });
      await db.query(`update operations set driver_id = $2::bigint where id = $1::bigint`, [m.op, DVR[b][R1]]); await evento(m, 'driver_assigned', DU, 30); m.uid = R1;
      if (x.llego) await evento(m, 'driver_arrived', x.quien ?? R1, x.llego); for (let i = 0; i < (x.llamadas ?? 0); i++) await llama(m, x.quien ?? R1, (x.hace ?? 3) - i * 1.6); return m; };
    const probado = async (b, o) => { const m = await salio(b, o, { llego: 6, llamadas: 2 }); repartidor = R1; const r = await REP.repNadieAbre(m.num, await fotoDe(m, R1)); if (!r.ok) throw new Error(`nadie abre: ${JSON.stringify(r)}`); return m; };
    const cierra = (m, motivo, visto) => (dueno(m.b), m.b === M ? ACC.mercNoEntregado : m.b === F ? COM.pedidoNoEntregado : APA.apartadoNoEntregado)(m.b, m.num, motivo, visto);
    const NADIE = 'enc_nadie', NO = 'enc_no_llevado', camino = async (m) => { const e = await est(m); return e.st === 'confirmed' && (await devs(m)).length === 0; };
    const cliente = async (m) => (await avisos(m)).filter((a) => a.tpl === 'dlv_no_entregado');

    { const m = await salio(F, {}, { llego: 6, llamadas: 2 }), otro = await salio(F), buena = await fotoDe(m, R1); repartidor = R1;
      const er = [await REP.repNadieAbre(m.num, ''), await REP.repNadieAbre(m.num, await fotoDe(m, R2)), await REP.repNadieAbre(m.num, await fotoDe(otro, R1)), await REP.repNadieAbre(m.num, await fotoDe(m, R1, 10))];
      ok(er.every((r) => !r.ok && r.faltan.join() === 'foto'), 'la foto: ninguna, la de otro repartidor, la de otro pedido o la de antes de llegar: falta la foto', er);
      repartidor = R2; const o2 = await REP.repNadieAbre(m.num, buena); ok(!o2.ok && !o2.faltan, 'otro repartidor no avisa por él', o2); repartidor = R1;
      const r = await REP.repNadieAbre(m.num, buena), r2 = await REP.repNadieAbre(m.num, buena), k = await q1(`select count(*)::int as n, min(note->>'foto') as f from operation_events where operation_id = $1::bigint and kind = 'driver_nobody'`, [m.op]), B2 = (await avisos(m)).filter((a) => a.tpl === 'biz_dlv_issue');
      ok(r.ok && r2.ok && k.n === 1 && k.f === buena && await camino(m) && B2.length === 1 && B2[0].u === DU, 'con las tres avisa al negocio una vez y no cierra nada', [r, r2, k, B2]);
      ok((await q1(`select count(*)::int as n from delivery_proofs where operation_id = $1::bigint`, [m.op])).n === 0, 'la foto no queda como prueba de entrega');
      const p = await L('lib/repartidor').pasoRepartidor(R1, m.num, 'entregado', undefined, { foto: buena }).catch((e) => ({ ok: false, e: e.message })); ok(!p.ok && await camino(m), 'ni sirve para marcarlo entregado', p); }
    for (const b of [F, M]) { const que = b === F ? 'Comida' : 'Mercados', visto = b === F ? 0 : 2500, casos = [
      ['sin llegar', {}, ['espera', 'llamadas', 'foto']], ['4 minutos', { llego: 4, llamadas: 2, hace: 2 }, ['espera']], ['una llamada', { llego: 6, llamadas: 1 }, ['llamadas']], ['llamó antes de llegar', { llego: 6, llamadas: 2, hace: 8 }, ['llamadas']], ['llegada y llamadas de otro', { llego: 6, llamadas: 2, quien: R2 }, ['espera', 'llamadas', 'foto']], ['sin foto', { llego: 6, llamadas: 2 }, ['foto']]], mal = [];
      for (const [n, x, faltan] of casos) { const m = await salio(b, {}, x); if (n !== 'sin foto' && x.llego) { await db.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'driver_nobody', 'member', $2, $3::jsonb)`, [m.op, R1, JSON.stringify({ es: 'a', en: 'a', foto: await fotoDe(m, R1) })]); }
        const r = await cierra(m, NADIE, visto); if (r.ok || r.faltan?.join() !== faltan.join() || !(await camino(m)) || (await tarjeta(m))[b === F ? 'paga' : 'viva'] < 1) mal.push([n, r]); }
      { const m = await salio(b, {}, { llego: 6 }); for (const st of ['failed', 'blocked', 'expired']) await llama(m, R1, 3, st); const r = await cierra(m, NADIE, visto); if (r.ok || !r.faltan?.includes('llamadas')) mal.push(['las que no sonaron', r]); }
      { const m = await probado(b); await db.query(`update operations set driver_id = $2::bigint where id = $1::bigint`, [m.op, DVR[b][R2]]); await evento(m, 'driver_assigned', DU, 0); const r = await cierra(m, NADIE, visto); if (r.ok || r.faltan?.length !== 3) mal.push(['pasó a otro repartidor', r]); }
      ok(!mal.length, `${que}: si falta una de las tres, o son de otro repartidor, «Nadie lo recibió» no se puede`, mal); }

    { const VOZ = L('lib/voz-proveedor'), LLA = L('lib/llamada'), pr = async (m) => { const p = await NA.pruebasDelRepartidor(R1, m.num); return [p.llamadas, p.noConto]; }, nuevo = () => salio(F, {}, { llego: 6 });
      const cuelga = async (m, dir, seg, causa) => { const f = Date.now(), e = VOZ.eventoSimulado('call.hangup', { call_control_id: `v3:a1cal-${m.llamada}-${dir}`, direction: dir, client_state: VOZ.estadoCliente({ k: m.llamada }), hangup_cause: causa, start_time: new Date(f - seg * 1000).toISOString(), end_time: new Date(f).toISOString() }); return LLA.recibirEventoVoz(e.cuerpo, e.firma, e.hora); };
      const fila2 = (m) => q1(`select status as st, ring_sec as s, llamada_sono(k) as sono from masked_calls k where id = $1::bigint`, [m.llamada]);
      { const m = await nuevo(); await llama(m, R1, 4, 'missed', 1); await llama(m, R1, 2, 'missed', 1); const p = await pr(m); repartidor = R1; const r = await REP.repNadieAbre(m.num, await fotoDe(m, R1)), c = await cierra(m, NADIE, 0);
        ok(p[0] === 0 && p[1] === 'corta' && !r.ok && /Sonó muy poco: llama otra vez/.test(r.msg.es) && /call again/.test(r.msg.en) && !c.ok && c.faltan.includes('llamadas') && await camino(m), 'dos llamadas de un segundo no cuentan, y se le dice por qué', [p, r, c]); }
      { const m = await nuevo(); await llama(m, R1, 4); await llama(m, R1, 3.2); const a = await pr(m); await llama(m, R1, 2); const b = await pr(m); ok(a.join() === '1,seguida' && b[0] === 2 && b[1] === null, 'dos seguidas cuentan como una; con un minuto en medio, dos', [a, b]); }
      { const m = await nuevo(); await llama(m, R1, 2, 'bridging'); await cuelga(m, 'outgoing', 2, 'normal_clearing'); const a = await fila2(m); await cuelga(m, 'incoming', 120, 'normal_clearing');
        ok(a.s === 2 && a.sono === 'corta' && (await fila2(m)).sono === 'corta', 'lo que timbró lo dice la pata que sale, no el reloj ni quien llama; sin el aviso de «contestó» no vale por contestada', a); }
      { const m = await nuevo(); await llama(m, R1, 2, 'bridging'); await cuelga(m, 'incoming', 120, 'normal_clearing'); const a = await fila2(m); await cuelga(m, 'outgoing', 3, 'timeout'); const b = await fila2(m); await cuelga(m, 'outgoing', 90, 'timeout');
        ok(a.st === 'missed' && a.sono === 'si' && b.s === 3 && b.sono === 'corta' && (await fila2(m)).s === 3, 'si el aviso de quien llamó llega primero, el de la otra pata lo corrige una sola vez', [a, b]); }
      { const m = await nuevo(); await llama(m, R1, 2, 'bridging'); await cuelga(m, 'outgoing', 30, 'timeout'); const a = await fila2(m); await db.query(`select pg_sleep(0)`); const p1 = await pr(m); const m2 = await nuevo(); await llama(m2, R1, 1, 'bridging'); await q(`select llamada_evento($1::bigint, 'contestada', null, null)`, [m2.llamada]); await q(`select llamada_evento($1::bigint, 'colgada', 4, 'normal_clearing')`, [m2.llamada]);
        const b = await fila2(m2); ok(a.sono === 'si' && p1[0] === 1 && b.st === 'completed' && b.sono === 'si' && (await pr(m2))[0] === 1, 'timbró lo suficiente sin contestar, o la contestaron (también el buzón): cuentan', [a, p1, b]); }
      { const m = await nuevo(); await llama(m, R1, 5, 'bridging'); await D.tx(async (c) => { await c.query(`select set_config('tl.llamada', '1', true)`); await c.query(`update masked_calls set status = 'connected' where id = $1::bigint`, [m.llamada]); await c.query(`update masked_calls set status = 'completed', duration_sec = 600, end_reason = 'sin_aviso' where id = $1::bigint`, [m.llamada]); });
        ok((await fila2(m)).sono === 'sin_dato' && (await pr(m)).join() === '0,sin_dato', 'la que la base cerró sola, sin saber cómo acabó: no cuenta', await fila2(m)); }
      { const m = await nuevo(); await llama(m, R1, 3); const d = await db.connect(); try { await d.query('begin'); await d.query(`insert into platform_config (key, value) values ('nadie_llamada_min_seg', '40') on conflict (key) do update set value = excluded.value`);
          ok((await d.query(`select llamada_sono(k) as s from masked_calls k where id = $1::bigint`, [m.llamada])).rows[0].s === 'corta' && (await fila2(m)).sono === 'si', 'los segundos salen de Configuración'); } finally { await d.query('rollback'); d.release(); } } }

    { const m = await probado(F), v = await NE.vistaNoEntrega(m.op, F), r = await cierra(m, NADIE, 0), e = await est(m), A = await cliente(m), rep = (await avisos(m)).filter((a) => a.tpl === 'drv_devuelve');
      ok(v?.ofreceNadie && v.nadie === 0 && v.negocio === 3000 && v.pruebas.faltan.length === 0, 'Comida: lo que verá el negocio antes de confirmar', v);
      ok(r.ok && e.st === 'cancelled' && e.por === 'business' && e.motivo === NADIE && (await devs(m)).length === 0 && (await tarjeta(m)).paga === 3000, 'Comida, nadie abrió: no vuelve nada y nunca queda «terminado»', [r, e]);
      ok(A.length === 1 && A[0].u === U && /No hay devolución/.test(A[0].es) && !/\{/.test(A[0].es + A[0].t) && rep.length === 1 && rep[0].u === R1 && /devuélvelo a/.test(rep[0].es), 'el cliente lo lee, y el repartidor sabe que devuelve la comida', [A, rep]);
      const n = await q1(`select note from operation_events where operation_id = $1::bigint and kind = 'not_delivered'`, [m.op]), au = await q1(`select after from audit_entries where action = 'pedido.no_entregado' and target_id = $1`, [m.op]);
      ok(n?.note.foto && /Lo dice Duena/.test(n.note.es) && au?.after.pruebas.llamadas === 2 && au.after.devuelve === 0, 'el evento y la auditoría dicen quién y con qué pruebas', [n, au]);
      const r2 = await cierra(m, NADIE, 0); await NE.barrerNoEntregados(); ok(r2.ok && (await avisos(m)).length === 3 && (await devs(m)).length === 0, 'otro toque y el barrido no repiten nada', [r2, await avisos(m)]); }
    for (const [pay, extra] of [['held', 0], ['held', 700], ['captured', 0], ['captured', 700]]) {
      const m = await probado(M, { pay, extra }), t0 = m.total, r = await cierra(m, NADIE, t0 - 300), e = await est(m), V = await devs(m), A = await cliente(m), que = `Mercados, nadie abrió, ${pay === 'held' ? 'retenido' : 'cobrado'}${extra ? ' con lo de más' : ''}`;
      ok(r.ok && e.st === 'cancelled' && e.motivo === NADIE && (await tarjeta(m)).paga === 300 && (await tarjeta(m)).viva === 0, `${que}: el cliente paga solo el envío`, [r, e, await tarjeta(m), V]);
      ok(pay === 'held' ? V.length === 0 : V.reduce((a, x) => a + x.n, 0) === t0 - 300 && V.every((x) => x.st === 'done' && x.k === `mcx-${m.op}-p${x.p}`), 'lo demás se suelta o vuelve, con su llave', V);
      ok(A.length === 1 && /Quedan cobrados \$3(?:\.00)? del envío/.test(A[0].es) && !/No se cobró nada/.test(A[0].es), 'y el aviso lo dice con sus montos', A);
      const f = JSON.stringify([await tarjeta(m), V.length]); await MER.repararMercado(M); await NE.barrerNoEntregados(); await cierra(m, NADIE, t0 - 300); ok(JSON.stringify([await tarjeta(m), (await devs(m)).length]) === f && (await cliente(m)).length === 1, 'los barridos y otro toque no mueven nada'); }
    // La comisión: al negocio le queda el viaje entero, estuviera retenido o ya cobrado (lo cobrado, menos la comisión, menos lo que se le revierte en la pasarela).
    { const negocio = async (m) => (await q1(`select coalesce(sum(captured_cents - fee_cents - round((refunded_cents - platform_refunded_cents)::numeric * (captured_cents - fee_cents) / greatest(captured_cents, 1)) - transfer_reversed_cents), 0)::int as n from sim_intents where id = any($1::text[]) and status = 'succeeded'`, [m.pis])).n;
      const conCom = async (o) => { const m = await probado(M, o); await db.query(`update payments set fee_cents = 700, service_cents = 200 where operation_id = $1::bigint and kind = 'full'`, [m.op]); await db.query(`update sim_intents set fee_cents = 700 where id = $1`, [m.pis[0]]); return m; };
      const com = async (m) => (await q1(`select sum(fee_cents)::int as f, sum(service_cents)::int as s from payments where operation_id = $1::bigint and status <> 'released'`, [m.op])), R = [];
      for (const o of [{ pay: 'held' }, { pay: 'captured' }, { pay: 'captured', extra: 700 }]) { const m = await conCom(o); await cierra(m, NADIE, m.total - 300); await MER.repararMercado(M); R.push([await negocio(m), (await tarjeta(m)).paga, await com(m), m]); }
      ok(R.every(([n, p, c]) => n === 300 && p === 300 && c.f === 0 && c.s === 0), 'Mercados, nadie abrió: el negocio recibe los $3 del envío enteros, retenido o cobrado', R.map((x) => x.slice(0, 3)));
      { const m = R[1][3], p = await q1(`select id::text from payments where operation_id = $1::bigint`, [m.op]), d = await COB.devolverPago({ paymentId: p.id, centavos: 300, por: 'admin', actorId: null, motivo: 'prueba a1', idem: `a1cal-${RUN}-resto` }); ok(d.ok && await cero(m) && await negocio(m) === 0, 'y si después se devuelve también el envío, sale completo', d); }
      { const m = await conCom({ pay: 'captured' }), real = PAS.pasarela.devolverComision; let n = 0; PAS.pasarela.devolverComision = async () => { n++; return { ok: false, codigo: n === 1 ? 'red' : 'charge_disputed' }; };
        try { await cierra(m, NADIE, m.total - 300); const L1 = (await BAR.negociosConRetenido()).includes(M); await MER.repararMercado(M); const n2 = n; await MER.repararMercado(M); const al = await q1(`select count(*)::int as n from money_alerts where kind = 'refund_stuck' and subject_id like $1`, [`cancelacion:mcf-${m.op}-p%`]);
          ok(L1 && n2 === 2 && n === 2 && al.n === 1 && (await com(m)).f === 700, 'sin respuesta se reintenta; si la pasarela dice que no, una alerta y no se insiste', [L1, n2, n, al]); } finally { PAS.pasarela.devolverComision = real; } } }
    // Lo que no se puede anotar: una alerta y el barrido deja de insistir. Un corte de la base se reintenta.
    { const roto = (f) => ({ ...S, 'apps/web/lib/cobros.ts': { ...COB, anotarDevolucionPago: f, devolverPago: f } }), nada = async () => ({ ok: false, msg: { es: 'regla de prueba', en: 'test rule' } }), lanza = (code) => async () => { throw Object.assign(new Error('regla de la base'), { code }); };
      const muere = async (b, motivo) => { const m = await pedido(b, { merc: b === SOLO, pay: 'captured', envio: true, stage: 'on_the_way', det: 'camino' }); await db.query(`update operations set status = 'cancelled', cancelled_by = 'business', cancel_reason = $2, cancelled_at = now() - interval '5 minutes', updated_at = now() where id = $1::bigint`, [m.op, motivo]); return m; };
      const al = async (m) => (await q1(`select count(*)::int as n from money_alerts where kind = 'refund_stuck' and subject_id like 'cancelacion:' || $1 || '%'`, [m.b === SOLO ? `mcx-${m.op}-p` : `pcx-${m.op}`])).n;
      for (const [que, f] of [['dice que no', nada], ['la base lo rechaza', lanza('P0001')]]) {
        const m = await muere(SOLO, 'cierre'), M2 = cargarApp('apps/web/lib/mercado.ts', roto(f)); await M2.repararMercado(SOLO); const fuera = !(await BAR.negociosConRetenido()).includes(SOLO), DM = async () => q1(`select id::text as id, status as st from refund_dues where operation_id = $1::bigint`, [m.op]), dm = await DM();
        await db.query(`update refund_dues set tries = 11, next_at = now() where id = $1::bigint`, [dm.id]); await cargarApp('apps/web/lib/devolucion-sola.ts', roto(f)).saldar(`mcx-${m.op}`); const am = (await q1(`select count(*)::int as n from money_alerts where kind = 'refund_stuck' and subject_id = 'deuda:' || $1`, [dm.id])).n;
        ok(dm.st === 'open' && am === 1 && await al(m) === 0 && fuera && (await devs(m)).length === 0, `Mercados, ${que}: la deuda sigue abierta (la lleva su barrido) y, a las 12 vueltas, una alerta (S-82)`, [dm, am, await al(m), fuera]);
        const k = await muere(F, NO), N2 = cargarApp('apps/web/lib/encargo-no-entregado.ts', roto(f)); await N2.barrerNoEntregados(); await N2.barrerNoEntregados(); await NE.barrerNoEntregados(); const D = async () => q1(`select id::text as id, status as st, tries from refund_dues where operation_id = $1::bigint`, [k.op]); const d = await D(); await db.query(`update refund_dues set tries = 11, next_at = now() where id = $1::bigint`, [d.id]); await N2.barrerNoEntregados(); await cargarApp('apps/web/lib/devolucion-sola.ts', roto(f)).saldar(`pcx-${k.op}`);
          const n = (await q1(`select count(*)::int as n from money_alerts where kind = 'refund_stuck' and subject_id = 'deuda:' || $1`, [d.id])).n; ok(d.st === 'open' && n === 1 && (await devs(k)).length === 0, `Comida, ${que}: la deuda sigue abierta y, a las 12 vueltas, una alerta (S-82)`, [d, n]); }
      { const m = await muere(SOLO, 'cierre'), M2 = cargarApp('apps/web/lib/mercado.ts', roto(lanza('57P01'))), e = await M2.repararMercado(SOLO).then(() => null, (x) => x.message); const a = await al(m), antes = (await devs(m)).length; await vence(m); await SOLA.saldar(`mcx-${m.op}`); ok(antes === 0 && a === 0 && await cero(m), 'un corte de la base no alerta: la próxima pasada lo devuelve', [e, a]); } }
    // Las notas del negocio no viajan a la página de quien pidió, en ninguno de los tres.
    { const mal = []; for (const [b, ver] of [[F, async (m) => L('lib/pedir').pedidoDe(U, m.num, 'es')], [M, async (m) => MER.vistaMercado(m.num, { userId: U })], [T, async (m) => APT.apartadoVista(U, m.num)]]) { const m = await salio(b); await db.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'driver_nobody', 'member', '{"es":"Nota interna a1","en":"a1"}')`, [m.op]); await cierra(m, NO, m.total);
        const v = await ver(m), t = JSON.stringify(v); if (!v || /Nota interna a1|Duena/.test(t)) mal.push([b, t.slice(0, 900)]); if (b === M) { const p = JSON.stringify(await MER.vistaMercado(m.num, { negocio: M })); if (!/Lo dice Duena/.test(p)) mal.push('el panel sí la ve'); } }
      ok(!mal.length, 'el nombre de quien atendió no está en la página del cliente; en el panel, sí', mal); }
    // Un envío de Tiendas que además es un encargo: una sola llave, la que lee su pantalla.
    { const m = await salio(T, { pay: 'captured' }); await D.tx(async (c) => { await c.query('set local session_replication_role = replica'); await c.query(`insert into operation_encargos (operation_id, business_id, city_id, fecha, prep_from, cancel_until, modo) values ($1::bigint, $2, 'hzl', current_date, now(), now(), 'delivery')`, [m.op, T]); });
      const r = await cierra(m, NO, m.total), V = await devs(m); ok(r.ok && r.devolucion.e === 'hecha' && r.devolucion.monto === m.total && V.length === 1 && V[0].k === `pcx-${m.op}` && await cero(m), 'un encargo de la tienda: la devolución se anota y se lee con la misma llave', [r, V]); }
    { const m = await probado(M, { flete: 0 }), r = await cierra(m, NADIE, 2500); ok(r.ok && await cero(m), 'Mercados con envío gratis: no se cobra nada', [r, await tarjeta(m)]); }

    for (const [b, k] of [[F, 'pcx'], [M, 'mcx'], [T, 'anx']]) for (const pay of ['held', 'captured']) for (const extra of b === M ? [0, 700] : [0]) {
      const m = await salio(b, { pay, extra }), que = `${{ [F]: 'Comida', [M]: 'Mercados', [T]: 'Tiendas' }[b]}, no pudimos llevarlo, ${pay === 'held' ? 'retenido' : 'cobrado'}${extra ? ' con lo de más' : ''}`, r = await cierra(m, NO, m.total), e = await est(m), V = await devs(m), A = await cliente(m);
      ok(r.ok && e.st === 'cancelled' && e.por === 'business' && e.motivo === NO && await cero(m) && V.length === (pay === 'held' ? 0 : extra ? 2 : 1) && V.every((x) => x.st === 'done' && x.k === `${k}-${m.op}-p${x.p}`), `${que}: vuelve todo, con la llave fija`, [r, e, V, await tarjeta(m)]);
      ok(A.length === 1 && A[0].u === U && A[0].es.includes(m.num) && !/\{|#[AM]-/.test(A[0].es), 'un aviso con su dinero', A);
      await APT.repararApartados(T); await MER.repararMercado(M); await NE.barrerNoEntregados(); ok(await cero(m) && (await devs(m)).length === V.length && (await est(m)).st === 'cancelled', 'y ningún barrido lo cobra ni lo reabre', await tarjeta(m)); }
    { const m = await salio(T, {}, { llego: 6, llamadas: 2 }), v = await NE.vistaNoEntregaDe(T, m.num), r = await cierra(m, NADIE, 2500); ok(!r.ok && v?.ofreceNadie === false && await camino(m), 'Tiendas: «Nadie lo recibió» ni se ofrece ni se acepta', [v, r]); }
    { const m = await salio(T, { pay: 'held' }); await db.query(`update operations set status = 'cancelled', cancel_reason = 'enc_no_llevado', cancelled_by = 'business', cancelled_at = now() - interval '5 minutes' where id = $1::bigint`, [m.op]); // el proceso murió después del cierre
      const x = await APT.cobrarApartado(m.op, { sistema: 'apartados' }); await APT.repararApartados(T); ok(await cero(m) && (await devs(m)).length === 0, 'Tiendas: un envío cancelado no se cobra; el barrido lo suelta', [x, await tarjeta(m)]);
      await NE.barrerNoEntregados(); await NE.barrerNoEntregados(); ok((await cliente(m)).length === 1, 'y el aviso que faltaba sale una vez', await cliente(m)); }
    { const m = await salio(F); await db.query(`update operations set status = 'cancelled', cancel_reason = 'enc_no_llevado', cancelled_by = 'business', cancelled_at = now() - interval '5 minutes' where id = $1::bigint`, [m.op]);
      await Promise.all([NE.barrerNoEntregados(), NE.barrerNoEntregados()]); ok(await cero(m) && (await devs(m)).length === 1, 'Comida cobrada después de cerrarla: vuelve entera, una vez, aunque el barrido corra doble', await devs(m)); }

    for (const [motivo, mk] of [[NADIE, probado], [NO, salio]]) { const m = await mk(F, { efectivo: true }), r = await cierra(m, motivo, 0), A = await cliente(m); ok(r.ok && (await est(m)).st === 'cancelled' && A.length === 1 && /No se cobró nada/.test(A[0].es), `en efectivo (${motivo === NADIE ? 'nadie abrió' : 'no pudimos'}): se cierra en $0`, [r, A]); }
    { const m = await salio(F), r = [await cierra(m, NO, 0), await cierra(m, NO, 2500), await cierra(m, NO, undefined)]; ok(r.every((x) => !x.ok) && r[0].cambio === 3000 && await camino(m), 'si el monto confirmado no es el de ahora, lo dice y no cierra', r); }
    { const m = await salio(F), er = []; for (const p of [{ kind: 'member', partes: ['ord'] }, { kind: 'member', partes: ['pay'] }]) { panel = { yo: { id: DU }, negocio: { id: F, city_id: 'hzl' }, ...p }; er.push(await COM.pedidoNoEntregado(F, m.num, NO, 3000)); }
      dueno(M); er.push(await ACC.mercNoEntregado(M, m.num, NO, 3000), await COM.pedidoNoEntregado(M, m.num, NO, 3000)); dueno(F); er.push(await COM.pedidoNoEntregado(F, m.num, 'inventado', 3000)); ok(er.every((r) => !r.ok) && await camino(m), 'sin los dos permisos, de otro negocio o sin un motivo de la lista: no', er); }
    for (const b of [F, M]) { const m = await probado(b, { pay: 'captured' }); await db.query(`insert into disputes (payment_id, stripe_dispute_id, amount_cents, status) select id, $2, 2500, 'needs_response' from payments where operation_id = $1::bigint and kind = 'full'`, [m.op, `dp_a1cal_${RUN}_${m.num}`]);
      const r = [await cierra(m, NO, m.total), await cierra(m, NADIE, b === F ? 0 : 2500)]; ok(r.every((x) => !x.ok && /To'Latino/.test(msg(x))) && await camino(m), `${b === F ? 'Comida' : 'Mercados'} con disputa abierta: nadie lo cierra`, r); }
    { const m = await salio(F, { st: 'done', stage: 'delivered' }), k = await salio(F, { stage: 'ready' }), r = [await cierra(m, NO, 3000), await cierra(k, NO, 3000)]; ok(r.every((x) => !x.ok) && (await est(m)).st === 'done' && await camino(k), 'ya entregado, o sin salir: no', r); }
    { const mal = []; for (const [st, rec, puede] of [['created', false, false], ['picked_up', true, false], ['cancelled', true, false], ['cancelled', false, true]]) { const m = await salio(F);
        await D.tx(async (c) => { await c.query('set local session_replication_role = replica'); await c.query(`insert into drive_deliveries (city_id, business_id, operation_id, attempt, external_delivery_id, status, picked_up_at) values ('hzl', $1, $2::bigint, 1, $3, $4, case when $5 then now() end)`, [F, m.op, `tl-a1-${RUN}-${m.num}`, st, rec]); });
        const r = await cierra(m, NO, 3000); if (r.ok !== puede || (!puede && (!/Lo lleva DoorDash/.test(msg(r)) || !(await camino(m)) || await NE.vistaNoEntrega(m.op, F)))) mal.push([st, rec, r]); }
      ok(!mal.length, 'con DoorDash vivo, o que lo llevó: «Lo lleva DoorDash»; si nunca lo recogió, sí', mal); }
    { const mk = async (x) => { const m = await salio(F, {}, x); await D.tx(async (c) => { await c.query('set local session_replication_role = replica'); await c.query(`update operations set alcohol = true where id = $1::bigint`, [m.op]); }); return m; };
      const a = await mk({ llego: 6, llamadas: 2 }), r = await cierra(a, NADIE, 0); repartidor = R1; const rn = await REP.repNadieAbre(a.num, await fotoDe(a, R1)); ok(!r.ok && !rn.ok && /alcohol/.test(msg(r)) && await camino(a), 'con alcohol, «nadie» sigue por la revisión de la identificación', [r, rn]);
      const b = await mk({}), s = await cierra(b, NO, 3000); ok(s.ok && (await est(b)).st === 'cancelled' && await cero(b), 'y «No pudimos llevarlo» cierra con todo de vuelta', s); }
    { const m = await salio(F, {}, { llego: 6 }), n = async () => (await L('lib/repartidor').misEntregas(R2)); await db.query(`update operations set driver_id = $2::bigint where id = $1::bigint`, [m.op, DVR[F][R2]]); await evento(m, 'driver_assigned', DU, 0);
      repartidor = R2; const p0 = await REP.repPruebasNadie(m.num), g = await L('lib/repartidor').pasoRepartidor(R2, m.num, 'llegue'), p1 = await REP.repPruebasNadie(m.num); repartidor = R1; const ajeno = await REP.repPruebasNadie(m.num);
      ok(p0 && !p0.llego && g.ok && p1.llego && p1.faltan.includes('espera') && ajeno === null && await n(), 'el «Llegué» es de quien lo lleva ahora: el nuevo empieza su propia espera', [p0, g, p1, ajeno]); }
    console.log('9 · «No me llegó»');
    const DIA = 1440, NOM = { [F]: 'Comida', [M]: 'Mercados', [T]: 'Tiendas' }, PLAZO = { [F]: 60, [M]: 60, [T]: 7 * DIA }, EQUIPO = { [F]: 180, [M]: 180, [T]: 14 * DIA };
    // Uno que salió hace tantos minutos, de una persona nueva (el tope de ayudas es por persona). La tienda, con «3-5» días: 5 + 2.
    const hace = async (b, m, o = {}) => { const uid = await persona('Espera'), x = await salio(b, { ...o, uid }); x.cli = uid; if (b === T) await db.query(`update operations set details = details || '{"ship_days":"3-5"}' where id = $1::bigint`, [x.op]); await evento(x, 'on_the_way', DU, m); return x; };
    // 23 dic · La hoja de «Ayuda con el pedido» ofrece primero «No me llegó» cuando va tarde, y no antes. El repartidor ve lo suyo mientras está en el equipo.
    { const H = L('lib/compa/hoja'), tarde = await hace(F, 400), pronto = await hace(F, 5), z = async (m) => H.razonesDe(await H.opVecino(m.cli, m.num)).map((r) => r.l.es);
      const a = await z(tarde), b = await z(pronto); ok(a[0] === 'No me llegó' && !a.includes('Cancelarlo') && b[0] === 'Cancelarlo' && !b.includes('No me llegó'), 'la hoja: tarde, «No me llegó» primero; a tiempo, lo de siempre', [a, b]); }
    // HGR-56 · La hoja solo ofrece mover una visita con el botón que de verdad tiene su pantalla.
    { const H = L('lib/compa/hoja'), CC = L('lib/como-cambia'), op = { kind: 'appointment', grupo: 'cita', negocio: 'N', f: true, vivo: true, momento: null, ayudaHref: null, estado: { tone: 'signal' } };
      const c = { st: 'ok', noCambia: 'plan', rubro: 'hogar', paso: null, alt: null, chg: null, pro: false, noLlego: null, cancelar: { puede: true, razon: 'libre' } }, vp = { fijos: false, puede: true, conFilas: true, tarde: null, estado: 'paid', pagada: true };
      const alt = (cambio) => H.razonesDe({ ...op, cambio }).find((r) => r.k === 'alt')?.l.es ?? null;
      ok(CC.comoCambia(c, vp) === 'dia' && alt('dia') === 'Cambiar de día', 'visita de plan pagada: «Cambiar de día», no «otra hora»');
      ok(CC.comoCambia(c, { ...vp, pagada: false }) === null && alt(null) === null, 'sin botón para moverla, la hoja no lo ofrece');
      ok(CC.comoCambia({ ...c, noCambia: null }, vp) === 'hora' && alt('hora') === 'Pedir otra hora' && alt(undefined) === 'Pedir otra hora', 'la que repone otra (y las demás citas): «Pedir otra hora»'); }
    { const m = await salio(F), v = async () => (await L('lib/repartidor').misEntregas(R2, m.num)).length, st = (x) => db.query(`update delivery_drivers set status = $2, removed_at = case when $2 = 'removed' then now() end where id = $1::bigint`, [DVR[F][R2], x]);
      await db.query(`update operations set driver_id = $2::bigint where id = $1::bigint`, [m.op, DVR[F][R2]]); const n0 = await v(); await st('removed'); const n1 = await v(); await st('active');
      ok(n0 === 1 && n1 === 0 && (await v()) === 1, 'el repartidor ve sus entregas solo mientras está en el equipo', [n0, n1]); }
    const ver = (m, u = m.cli) => (m.b === F ? AYU.ayudaDePedido(u, m.num) : AYC.ayudaDeCita(u, m.num));
    const pide = (m, reason, wants = 'devolver', u = m.cli) => (m.b === F ? AYU.pedirAyuda(u, m.num, { reason, wants, body: 'Llevo rato esperando y no llega', items: [{ n: 'Arroz a1', q: 1 }] }) : AYC.pedirAyudaCita(u, m.num, { reason, wants: { devolver: 'rev', reponer: 'corr' }[wants], body: 'Llevo rato esperando y no llega' }));
    const suAyuda = (m) => q(`select id::text, status as st, reason as r, offer_cents as offer from help_requests where operation_id = $1::bigint`, [m.op]);
    const como = async (m) => JSON.stringify([await est(m), await tarjeta(m), await devs(m)]);
    const contesta = (m, dec = 'ok', monto = null) => { dueno(m.b); return CIT.citaAyudaResponder(m.b, m.num, dec, 'Lo revisamos contigo', monto, crypto.randomUUID()); };
    const conDrive = (m, st, rec) => D.tx(async (c) => { await c.query('set local session_replication_role = replica'); await c.query(`insert into drive_deliveries (city_id, business_id, operation_id, attempt, external_delivery_id, status, picked_up_at) values ('hzl', $1, $2::bigint, 1, $3, $4, case when $5 then now() end)`, [m.b, m.op, `tl-a1-${RUN}-${m.op}`, st, rec]); });
    const conDD = [];
    // Seguridad · S-140
    const ajena = await hace(M, PLAZO[M] + 3), suya = async () => (await q1(`select to_jsonb(h)::text as t from help_requests h where operation_id = $1::bigint`, [ajena.op]))?.t;
    const deFiesta = (kind, st) => D.tx(async (c) => { await c.query('set local session_replication_role = replica'); await c.query(`update operations set kind = $2, status = $3, done_at = case when $3 = 'done' then now() end where id = $1::bigint`, [ajena.op, kind, st]); });
    ok((await pide(ajena, 'nollego')).ok, 'otra persona pide la suya');
    await db.query(`update help_requests set status = 'resolved', resolved_at = now(), created_at = now() - interval '1 hour' where operation_id = $1::bigint`, [ajena.op]);
    await deFiesta('party', 'done'); const ajena0 = await suya();
    for (const b of [F, M, T]) {
      const pronto = await hace(b, PLAZO[b] - 3), v0 = await ver(pronto), r0 = await pide(pronto, 'nollego');
      ok(!v0.puede && !r0.ok && (await suAyuda(pronto)).length === 0, `${NOM[b]}, en camino y dentro del plazo: todavía no`, [v0, r0]);
      const m = await hace(b, PLAZO[b] + 3), f = await como(m), v = await ver(m), malos = [await pide(m, 'otro'), await pide(m, b === F ? 'frio' : 'dano'), await pide(m, 'pago'), await pide(m, 'nollego', 'reponer'), await pide(m, 'nollego', 'devolver', U)];
      ok(v.puede && v.soloNoLlego && !v.noEntregado && malos.every((r) => !r.ok && r.msg.en) && (await suAyuda(m)).length === 0, 'pasado el plazo: solo «No me llegó», sin reposición y solo quien lo pidió', [v, malos]);
      const dos = await Promise.all([pide(m, 'nollego'), pide(m, 'nollego')]), H = await suAyuda(m), suNum = (await q1(`select number as n from help_requests where operation_id = $1::bigint`, [m.op]))?.n;
      ok(dos.filter((r) => r.ok).length === 1 && H.length === 1 && H[0].st === 'open' && H[0].r === 'nollego' && await como(m) === f, 'se pide una vez y no mueve dinero ni estado', [dos, H]);
      ok(!!ajena0 && await suya() === ajena0 && dos.filter((r) => r.ok).every((r) => r.numero === suNum), 'S-140: cada solicitud, la suya', dos);
      await db.query(`update help_requests set created_at = now() - interval '10 days', respond_by = now() - interval '1 minute' where id = $1::bigint`, [H[0].id]); await AYU.escalarVencidas();
      ok((await suAyuda(m))[0].st === 'escalated' && (await q1(`select count(*)::int as n from queue_items where subject_kind = 'help_request' and subject_id = $1`, [H[0].id])).n === 1 && await como(m) === f, 'si el negocio no contesta, pasa al equipo, y el dinero sigue igual', await suAyuda(m));
      // Marcado entregado y cerrado como no entregado: 7 días.
      const listo = async (dias) => { const x = await hace(b, 2 * DIA, { st: 'done', stage: 'delivered', det: 'entregado', pay: 'captured' }); await db.query(`update operations set done_at = now() - make_interval(days => $2::int) where id = $1::bigint`, [x.op, dias]); return x; };
      const e6 = await listo(6), e8 = await listo(8), re = [await pide(e6, 'nollego'), await pide(e8, 'nollego')]; ok(re[0].ok && !re[1].ok, 'marcado entregado: hasta 7 días', re);
      const cerrado = async (dias) => { const x = await hace(b, 20, { pay: 'captured' }), r = await cierra(x, NO, x.total); if (!r.ok) throw new Error(`no cerró: ${JSON.stringify(r)}`); await db.query(`update operations set cancelled_at = now() - make_interval(days => $2::int) where id = $1::bigint`, [x.op, dias]); return x; };
      const c6 = await cerrado(6), c8 = await cerrado(8), vc = [await ver(c6), await ver(c8)], rc = [await pide(c6, b === F ? 'frio' : b === M ? 'fresco' : 'talla'), await pide(c6, 'nollego', 'reponer'), await pide(c8, 'nollego'), await pide(c6, 'pago')];
      ok(vc[0].puede && vc[0].noEntregado && !vc[0].soloNoLlego && !vc[1].puede && rc.slice(0, 3).every((r) => !r.ok) && rc[3].ok, 'cerrado como no entregado: 7 días, por «No me llegó», el pago u otro, sin reposición', [vc, rc]);
      const mal = []; for (const [st, rec] of [['created', false], ['picked_up', true], ['cancelled', true]]) { const x = await hace(b, EQUIPO[b] + 60); await conDrive(x, st, rec); const r = await pide(x, 'nollego'); if (r.ok || (await ver(x)).puede) mal.push([st, r]); conDD.push(x); }
      ok(!mal.length, 'en camino con DoorDash: rige lo suyo', mal);
    }
    { const p = await pedido(M, { uid: await persona('Recoge'), st: 'done', stage: 'picked_up', det: 'entregado', pay: 'captured' }); p.cli = (await q1(`select user_id::text as u from operations where id = $1::bigint`, [p.op])).u; const v = await ver(p), r = await pide(p, 'nollego'); ok(v.puede && !v.motivos.includes('nollego') && v.motivos.includes('peso') && !r.ok, 'uno que se recoge no tiene «No me llegó», y conserva los suyos', [v, r]); }
    { const m = await hace(F, 90), n = async () => (await q1(`select count(*)::int as n from operations where business_id = $1`, [F])).n; await pide(m, 'nollego'); const n0 = await n(), r = await AYU.reponerPedido(F, m.num, 'Te mando otro igual', DU);
      const r2 = await cierra(m, NO, 3000), r3 = await AYU.reponerPedido(F, m.num, 'Te mando otro igual', DU); ok(!r.ok && r2.ok && !r3.ok && await n() === n0 && await cero(m) && (await suAyuda(m))[0].st === 'open', 'Comida: no se repone lo que no se entregó (su dinero vuelve al cerrarlo): nunca las dos cosas', [r, r2, r3]); }
    for (const [b, extra] of [[M, 0], [M, 700], [T, 0]]) { const m = await hace(b, PLAZO[b] + 3, { pay: 'held', extra }); await pide(m, 'nollego'); const f = await como(m), R = [await contesta(m), await contesta(m, 'alt', '5')];
      ok(R.every((r) => !r.ok && r.cerrar === NO && /No pudimos llevarlo/.test(r.mensaje.es) && r.mensaje.en) && (await suAyuda(m))[0].st === 'open' && await como(m) === f, `${NOM[b]}, retenido${extra ? ' con lo de más' : ''}: devolver lleva a cerrar con «No pudimos llevarlo», y la ayuda sigue abierta`, R);
      const c = await cierra(m, NO, m.total), alt = await contesta(m, 'alt', '5'), r = await contesta(m), H = (await suAyuda(m))[0]; ok(c.ok && !alt.ok && r.ok && H.st === 'answered' && H.offer === null && await cero(m) && (await devs(m)).length === 0, 'al cerrarlo se suelta todo; contestar después no promete ni devuelve nada', [c, alt, r, H]); }
    { const m = await hace(M, 90, { pay: 'captured' }); await pide(m, 'nollego'); const r = await contesta(m), c = await cierra(m, NO, 0), V = await devs(m); ok(r.ok && c.ok && await cero(m) && V.reduce((a, x) => a + x.n, 0) === m.total, 'cobrado: se devuelve por la ayuda y, al cerrarlo, no vuelve dos veces', [r, c, V]); }
    { const m = await probado(M, { pay: 'captured', uid: await persona('Espera') }); m.cli = (await q1(`select user_id::text as u from operations where id = $1::bigint`, [m.op])).u; const c = await cierra(m, NADIE, 2500), p = await pide(m, 'nollego'), r = await contesta(m), V = await devs(m);
      ok(c.ok && p.ok && r.ok && await cero(m) && V.reduce((a, x) => a + x.n, 0) === m.total && (await suAyuda(m))[0].offer === 300, '«Nadie lo recibió» y no está de acuerdo: vuelve hasta lo que quedaba cobrado, ni un centavo más', [c, p, r, V]); }

    console.log('10 · La alarma «En camino»');
    { const tpl = async (m) => (await avisos(m)).filter((a) => a.tpl === 'biz_dlv_camino'), alerta = (m) => q1(`select a.id::text, a.city_id as ciudad, a.detail as d, (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) as nota from money_alerts a where a.kind = 'entrega_stuck' and a.subject_id = 'entrega:' || $1`, [m.op]);
      const X = []; for (const b of [F, M, T]) X.push({ b, antes: await hace(b, PLAZO[b] - 3), aviso: await hace(b, PLAZO[b] + 3), casi: await hace(b, EQUIPO[b] - 3), equipo: await hace(b, EQUIPO[b] + 3) });
      const todos = X.flatMap((x) => [x.antes, x.aviso, x.casi, x.equipo]), f = JSON.stringify(await Promise.all(todos.map(como)));
      // Uno que falla no frena a los demás, y se repite en la vuelta siguiente.
      const malo = X[0].equipo, AVR = L('lib/avisos'), T2 = cargarApp('apps/web/lib/entrega-tarde.ts', { ...S, 'apps/web/lib/avisos.ts': { ...AVR, avisarNegocio: async (b, t, v, o) => { if (o.ref[1] === malo.num) throw new Error('no salió'); return AVR.avisarNegocio(b, t, v, o); } } });
      const e = await T2.barrerEntregasTarde().then(() => null, (z) => z.message); ok(e?.includes(`aviso ${malo.op}`) && (await tpl(malo)).length === 0 && !!(await alerta(malo)) && (await tpl(X[2].aviso)).length === 1, 'un aviso que falla no frena a los demás ni a su alerta, y la tarea lo dice', e);
      await TAR.barrerEntregasTarde(); await TAR.barrerEntregasTarde();
      for (const x of X) { const A = [await tpl(x.antes), await tpl(x.aviso), await tpl(x.casi), await tpl(x.equipo)], E = [await alerta(x.antes), await alerta(x.aviso), await alerta(x.casi), await alerta(x.equipo)], t = A[1][0]?.es ?? '';
        ok(A.map((a) => a.length).join() === '0,1,1,1' && A.flat().every((a) => a.u === DU) && t.includes(x.b === T ? 'hace 7 días' : 'hace 1 hora ') && t.includes(x.b === F ? `#${x.aviso.num}` : ` ${x.aviso.num} `) && !/\{|#[AM]-/.test(t), `${NOM[x.b]}: el negocio, una vez y solo pasado el plazo, con cuánto hace`, A);
        ok(!E[0] && !E[1] && !E[2] && E[3]?.ciudad === 'hzl' && E[3].d.es.includes(x.equipo.num) && E[3].d.en.includes(x.b === T ? '14 days' : '3 hours'), 'y el equipo, una alerta más tarde', E); }
      ok(JSON.stringify(await Promise.all(todos.map(como))) === f, 'no toca dinero ni estados');
      ok((await Promise.all(conDD.map(async (m) => (await tpl(m)).length + (await alerta(m) ? 1 : 0)))).every((n) => n === 0), 'lo que lleva DoorDash no entra en esta alarma');
      const viejo = await salio(F); await db.query(`update operations set updated_at = now() where id = $1::bigint`, [X[0].aviso.op]); await TAR.barrerEntregasTarde(); ok((await tpl(viejo)).length === 0, 'el que acaba de salir, no', await tpl(viejo));
      await cierra(X[0].equipo, NO, X[0].equipo.total); await db.query(`update operations set status = 'done', stage = 'delivered', done_at = now() where id = $1::bigint`, [X[2].equipo.op]); await TAR.barrerEntregasTarde(); await TAR.barrerEntregasTarde();
      ok((await alerta(X[0].equipo)).nota === 'resuelta_sola' && (await alerta(X[2].equipo)).nota === 'resuelta_sola' && (await alerta(X[1].equipo)).nota === null && (await q1(`select count(*)::int as n from money_alert_notes where alert_id = $1::bigint`, [(await alerta(X[0].equipo)).id])).n === 1, 'la alerta se cierra sola, una vez, al cerrarse o entregarse el pedido; la otra sigue', await Promise.all(X.map((x) => alerta(x.equipo)))); }
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally {
    await db.query(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.drive'`, [flag0?.enabled ?? false, flag0?.scope ?? 'all', flag0?.cities ?? []]).catch((e) => { fallas++; console.log('  ✗ no pude dejar reparto.drive como estaba:', e.message); });
    // Lo que quedó vivo a propósito (los «no») se cierra sin dinero, y los negocios quedan suspendidos: ningún barrido de otra prueba lo recoge.
    await db.query(`update sim_intents set status = 'canceled' where id like $1 and status = 'requires_capture'`, [`pi_sim_a1cal_${RUN}_%`]).catch(() => undefined);
    await db.query(`update payments set status = 'released' where business_id = any($1::text[]) and status = 'held'`, [[M, F, SOLO, SUYO, T]]).catch(() => undefined);
    await db.query(`update businesses set status = 'suspended' where id = any($1::text[])`, [[M, F, SOLO, SUYO, T]]).catch(() => undefined);
    await db.end().catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} a1-callejon: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
