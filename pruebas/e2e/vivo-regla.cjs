// DE «lo vivo», pieza 1a (DB) · Quién puede empezar algo nuevo y qué pasa con lo aceptado cuando una de las partes se va. Con los archivos REALES (partes-vivas,
// pedidos, layaway, suscripcion, patrocinio, reparto-envios, puerta, purgar) contra la base de pruebas y la pasarela simulada, sin servidor. Comprobaciones del plan:
//  1. Nacer se niega en los 17 tipos; Mandao sin negocio pasa; las excepciones, solo con los datos que las prueban.  2. Aceptar por primera vez se niega.
//  4. Lo aceptado avanza, cambia de hora, se entrega y se cancela.  5. La puerta de una fecha con entradas abre; no nace otra orden.
//  6. En curso solo se frena si el negocio se fue: oculto, borrador o cerrado por un tiempo sigue cobrando. Cuota, estimado, plan del Hogar, Pro y patrocinio (de negocio y de evento) no cobran; cancelar un plan de pagos devuelve todo, salvo con disputa abierta.  11. Lo mismo con la persona en borrado.
//  12. Día 30: sale todo menos lo vivo; al terminar, el resto; cada tipo con su tope; al tope total sale igual y avisa.  13. Tras la purga el plan no cobra.
//  15. Dueño único que se va; con otro dueño, sigue.  16. Suspender y aceptar a la vez, 20 veces.  Apagado el interruptor, aceptar es como siempre.
// Datos propios (corre dos veces seguidas); deja el interruptor como estaba, también si falla o la cortan. Uso: node pruebas/e2e/vivo-regla.cjs
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const RUN = crypto.randomBytes(4).toString('hex');
const avisados = [];
const avisos = new Proxy({ avisar: async (u, tpl, v) => { avisados.push({ u, tpl, v }); return true; }, avisarMuchos: async () => undefined, avisarNegocio: async (b, tpl) => { avisados.push({ b, tpl }); return true; }, avisarTelefono: async () => true }, { get: (o, k) => o[k] ?? (k === 'then' || typeof k !== 'string' ? undefined : async () => true) });
const D = require('../lib/ts-servidor.cjs').cargar('apps/web/lib/db.ts'), db = D.db();
const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos };
const lib = (n, extra = {}) => cargarApp(`apps/web/lib/${n}.ts`, { ...STUBS, ...extra });
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const error = async (p) => { try { await p; return null; } catch (e) { return e; } };
const interruptor = (on) => db.query(`update feature_flags set enabled = $1 where key = 'operaciones.partes_vivas'`, [on]);

const persona = async (n) => (await q1(`insert into users (phone, first_name, last_name, home_city_id) values ($1, $2, 'Vivo', 'hzl') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id;
let nb = 0;
const negocio = async (duenos, cat = 'NEG-FOOD') => {
  const id = `vivo-${RUN}-${++nb}`;
  await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, 'hzl', $2, $3, 'active', '{menu,pedidos}')`, [id, cat, `Prueba vivo ${RUN} ${nb}`]);
  for (const u of duenos) await db.query(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueño')`, [id, u]);
  return id;
};
const estado = (b, s) => db.query(`update businesses set status = $2 where id = $1`, [b, s]);
const borrar = (u, dias = 0) => db.query(`update users set delete_at = now() + interval '30 days' - make_interval(days => $2::int) where id = $1`, [u, dias]);
let no = 0;
const op = async (o) => q1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, details, scheduled_at, respond_by, total_cents, pay_mode, confirmed_at, customer_note, client_key, is_test)
  values ($1, $2, 'hzl', $3, $4, $5, $6, $7, $8::jsonb, $9::timestamptz, $10::timestamptz, $11, $12, case when $5 = 'confirmed' then now() end, $13, gen_random_uuid(), true) returning id::text, number`,
[o.numero ?? `${o.kind === 'order' ? '' : 'VR'}${Date.now()}${++no}`.slice(-12), o.kind, o.b ?? null, o.u, o.st ?? 'pending', o.stage ?? null, o.mode ?? null, JSON.stringify(o.det ?? {}), o.at ?? null, o.resp ?? null, o.total ?? 1000, o.pay ?? 'local', o.nota ?? null]);
const DIA = 864e5, en = (d) => new Date(Date.now() + d * DIA).toISOString();
const TIPOS = ['order', 'market_order', 'hold', 'appointment', 'quote', 'party', 'private_event', 'table', 'night', 'trip', 'enrollment', 'visit', 'tickets', 'rental', 'plan', 'shipment'];

(async () => {
  const antes = (await q1(`select enabled from feature_flags where key = 'operaciones.partes_vivas'`)).enabled;
  // Cortada (Ctrl-C, el tope de tiempo) o con un error fuera del try: el interruptor vuelve a como estaba antes de salir.
  let saliendo = false;
  const salir = async (que) => { if (saliendo) return; saliendo = true; if (que instanceof Error) console.error(que); await interruptor(antes).catch((e) => console.error(e)); process.exit(1); };
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP', 'uncaughtException', 'unhandledRejection']) process.on(s, salir);
  try {
    const PV = lib('partes-vivas'), PED = lib('pedidos'), LAY = lib('layaway'), SUB = lib('suscripcion'), PAT = lib('patrocinio'), PEV = lib('patrocinio-evento'), REP = lib('reparto-envios'), PTA = lib('puerta');
    const DU = await persona('Dueña'), CL = await persona('Clienta'), B = await negocio([DU]);

    console.log('0 · Apagado, como siempre');
    await interruptor(false);
    await estado(B, 'suspended');
    ok(!(await error(op({ kind: 'order', b: B, u: CL }))), 'apagado: la base no se mete');
    ok(!(await PV.puedeCobrarNuevo({ negocio: B, persona: CL })).ok && !(await PV.puedeEmpezarNuevo({ negocio: B, persona: CL })).ok, 'apagado: dejar de cobrar a favor de quien se fue rige igual');
    await estado(B, 'active'); await interruptor(true);

    console.log('0b · Con el rol de la app (esta prueba corre como dueño de la base)');
    {
      const k = await db.connect(), F = { 'persona_recibe($1::uuid)': CL, 'negocio_se_fue($1::text)': B, 'negocio_recibe($1::text)': B, 'puerta_sigue($1::bigint)': '1', 'vivo_tope_cumplido($1::uuid)': CL, 'operacion_en_curso($1::bigint)': '1', 'operacion_viva($1::bigint)': '1', 'cuenta_con_vivo($1::uuid)': CL, 'vivo_al_tope($1::uuid)': CL };
      try {
        await k.query('begin'); await k.query('set local role tolatino_app');
        ok((await k.query('select current_user as u')).rows[0].u === 'tolatino_app', 'el rol es tolatino_app');
        const mal = []; for (const [f, v] of Object.entries(F)) { await k.query('savepoint f'); try { if ((await k.query(`select ${f} as v`, [v])).rows[0].v === null) mal.push(f); } catch (e) { mal.push(`${f}: ${e.message}`); await k.query('rollback to savepoint f'); } }
        ok(!mal.length, `puede llamar a las ${Object.keys(F).length} funciones ${mal}`);
        await k.query('reset role'); await k.query(`update businesses set status = 'suspended' where id = $1`, [B]); await k.query('set local role tolatino_app');
        ok((await k.query('select negocio_se_fue($1) as v', [B])).rows[0].v === true, 'y la regla le contesta lo mismo que al dueño');
        const e = await error(k.query(`insert into operations (number, kind, city_id, business_id, user_id, status, total_cents, client_key, is_test) values ($1, 'visit', 'hzl', $2, $3, 'pending', 0, gen_random_uuid(), true)`, [`VR${RUN}`, B, CL]));
        ok(e?.message === 'parte_fuera:negocio', `el disparador también corre con ese rol (${e?.message})`);
      } finally { await k.query('rollback'); k.release(); }
    }

    console.log('1 · Nacer');
    const vivos = {}; for (const k of TIPOS) vivos[k] = await op({ kind: k, b: B, u: CL, st: 'confirmed', at: en(3), stage: k === 'order' ? 'preparing' : null, mode: k === 'order' ? 'pickup' : null });
    ok(Object.keys(vivos).length === 16, 'con las dos partes, los 16 tipos con negocio nacen');
    const P1 = await op({ kind: 'order', b: B, u: CL, mode: 'pickup', resp: en(0.01) }), P2 = await op({ kind: 'order', b: B, u: CL, mode: 'pickup', resp: en(0.01) });
    const CH = await op({ kind: 'appointment', b: B, u: CL, st: 'change_proposed' });
    await estado(B, 'suspended');
    const malos = []; for (const k of TIPOS) for (const st of ['pending', 'confirmed']) { const e = await error(op({ kind: k, b: B, u: CL, st })); if (e?.message !== 'parte_fuera:negocio') malos.push(k); }
    ok(!malos.length, `suspendido: ninguno de los 16 nace, ni pendiente ni confirmado ${malos}`);
    ok(!(await error(op({ kind: 'mandao', u: CL, st: 'confirmed' }))), 'un Mandao (sin negocio) nace');
    ok((await error(op({ kind: 'order', b: B, u: CL, st: 'confirmed', total: 0, pay: 'none', det: { repone: vivos.order.number } }))) === null, 'la reposición sin costo de un pedido suyo sí nace');
    const OTRA = await persona('Otra');
    ok((await error(op({ kind: 'order', b: B, u: OTRA, st: 'confirmed', total: 0, pay: 'none', det: { repone: vivos.order.number } })))?.message === 'parte_fuera:negocio'
      && (await error(op({ kind: 'order', b: B, u: CL, st: 'confirmed', total: 500, pay: 'none', det: { repone: vivos.order.number } })))?.message === 'parte_fuera:negocio', 'con el pedido de otra persona o con precio, no');
    await db.query(`update businesses set geo = st_setsrid(st_makepoint(-75.97, 40.95), 4326)::geography where id = $1`, [B]);
    const env = await REP.crearEnvio({ userId: DU, negocio: B }, { clave: crypto.randomUUID(), tipo: 'deliver', que: 'Una caja', categoria: 'otro', tamano: 'box', valorCents: 1000, cuando: 'asap', acepto: true, lista: '1', paga: 'business', otra: { nombre: 'Ana', telefono: '5705550100', lugar: null }, direccionLaPone: 'counterpart' });
    ok(env.ok === false && /no está recibiendo/.test(env.msg.es) && !(await q1(`select 1 as x from operations where business_id = $1 and kind = 'shipment' and id <> $2::bigint`, [B, vivos.shipment.id])), `un envío nuevo no nace (${env.msg?.es?.slice(0, 40)})`);

    console.log('2 y 4 · Aceptar y lo aceptado');
    const a1 = await PED.cambiarPaso(B, P1.number, 'aceptar', DU);
    ok(a1.ok === false && /no está recibiendo/.test(a1.msg.es) && (await q1(`select status from operations where id = $1::bigint`, [P1.id])).status === 'pending', `aceptar se niega con su texto: «${a1.msg?.es}»`);
    ok((await error(db.query(`update operations set status = 'confirmed', confirmed_at = now() where id = $1::bigint`, [CH.id])))?.message === 'parte_fuera:negocio', 'aceptar un cambio sobre algo nunca aceptado se niega');
    ok((await PED.cambiarPaso(B, vivos.order.number, 'listo', DU)).ok && (await PED.cambiarPaso(B, vivos.order.number, 'entregado', DU)).ok, 'lo aceptado: listo y entregado');
    ok(!(await error(db.query(`update operations set status = 'change_proposed' where id = $1::bigint`, [vivos.appointment.id]))) && !(await error(db.query(`update operations set status = 'confirmed', confirmed_at = now(), scheduled_at = now() + interval '5 days' where id = $1::bigint`, [vivos.appointment.id]))), 'lo aceptado cambia de hora');
    ok(!(await error(db.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'user' where id = any($1::bigint[])`, [[vivos.night.id, P2.id]]))), 'lo aceptado y lo pendiente se cancelan');

    console.log('5 · La puerta');
    const c = await db.connect();
    try {
      await c.query('begin'); await c.query(`set local session_replication_role = replica`);
      // Un evento de la semilla pasa a ser de este negocio y de hoy (se deshace al final: rollback).
      const f = (await c.query(`select d.id::text, d.event_id::text as ev from event_dates d join events e on e.id = d.event_id where e.status = 'live' and e.kind = 'single' order by d.id limit 1`)).rows[0];
      await c.query(`update events set business_id = $2 where id = $1::bigint`, [f.ev, B]);
      await c.query(`update event_dates set starts_at = now(), ends_at = now() + interval '3 hours', doors_at = now() - interval '1 hour', status = 'scheduled' where id = $1::bigint`, [f.id]);
      await c.query(`delete from rsvps where event_date_id = $1::bigint`, [f.id]);
      const puerta = async (vendida) => {
        await c.query(`delete from tickets where event_id = $1::bigint`, [f.ev]);
        if (vendida) await c.query(`insert into tickets (event_date_id, event_id, city_id, ticket_type_id, operation_id, holder_user_id, admits, kind, price_cents, fee_cents, status, code) values ($1::bigint, $2::bigint, 'hzl', 1, $3::bigint, $4, 1, 'paid', 1000, 0, 'valid', $5)`, [f.id, f.ev, vivos.tickets.id, CL, `TL-ZZZ-${String(crypto.randomInt(4096)).padStart(4, "0").replace(/[01]/g, "7")}`]);
        return (await c.query(`select puerta_puede($1::bigint, $2, null) as p`, [f.id, DU])).rows[0].p;
      };
      ok(await puerta(true), 'suspendido: la fecha con entradas dadas abre');
      ok(!(await puerta(false)), 'sin ninguna entrada dada, no');
      await c.query(`update businesses set status = 'merged' where id = $1`, [B]);
      ok(!(await puerta(true)), 'un negocio fusionado, no');
    } finally { await c.query('rollback'); c.release(); }
    ok(Array.isArray((await PTA.misPuertas(DU)).puertas), '«Tus puertas» responde');

    console.log('6 · Lo que se sigue cobrando');
    await estado(B, 'active');
    const plan = await op({ kind: 'hold', b: B, u: CL, st: 'confirmed', numero: `A-${String(Date.now()).slice(-8)}` });
    const lp = (await q1(`insert into layaway_plans (operation_id, city_id, total_cents, down_pct, down_cents, n_payments, every_days, cancel_pct, terms, accepted_version, status, next_due_at) values ($1::bigint, 'hzl', 10000, 20, 2000, 2, 14, 10, '{"es":"x","en":"x"}', 'v', 'active', now() - interval '1 hour') returning id::text`, [plan.id])).id;
    await db.query(`insert into layaway_payments (plan_id, seq, due_at, amount_cents, status, paid_at, paid_where) values ($1::bigint, 0, now() - interval '14 days', 2000, 'waived', now(), 'store'), ($1::bigint, 1, now() - interval '1 hour', 4000, 'due', null, null), ($1::bigint, 2, now() + interval '14 days', 4000, 'due', null, null)`, [lp]);
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, charges_enabled) values ($1, $2, true)`, [B, `acct_sim_${RUN}`]);
    await db.query(`insert into delivery_settings (business_id, pay_card) values ($1, true) on conflict (business_id) do update set pay_card = true`, [B]);
    ok((await LAY.planDe(plan.id, { usuario: CL })).siCancela.cargo === 200, 'con la tienda abierta, cancelar cuesta su 10 %');
    // Una página oculta, en borrador o cerrada por un tiempo no se fue: lo que ya está en curso sigue cobrando; lo que empieza, no.
    const pmDe = async (u) => require('../lib/negocio-nuevo.cjs').tarjeta((await q1(`select right(phone, 10) as t from users where id = $1`, [u])).t);
    const pmC = await pmDe(CL), puede = async (b) => [(await PV.puedeCobrarNuevo({ negocio: b, persona: CL })).ok, (await PV.puedeEmpezarNuevo({ negocio: b, persona: CL })).ok];
    ok(String(await puede(B)) === 'true,true' && String(await puede(null)) === 'true,true', 'publicado, o sin negocio: cobra lo que está en curso y empieza lo nuevo');
    for (const st of ['temp_closed', 'hidden', 'draft', 'suspended', 'closed', 'merged']) {
      const bx = await negocio([DU]), sigue = ['temp_closed', 'hidden', 'draft'].includes(st);
      await db.query(`insert into stripe_accounts (business_id, stripe_account_id, charges_enabled) values ($1, $2, true)`, [bx, `acct_sim_${RUN}_${st}`]);
      await db.query(`insert into delivery_settings (business_id, pay_card) values ($1, true) on conflict (business_id) do update set pay_card = true`, [bx]);
      const o = await op({ kind: 'hold', b: bx, u: CL, st: 'confirmed', numero: `A-${String(Date.now()).slice(-7)}${++no % 10}` });
      const l = (await q1(`insert into layaway_plans (operation_id, city_id, total_cents, down_pct, down_cents, n_payments, every_days, cancel_pct, terms, accepted_version, status, next_due_at) values ($1::bigint, 'hzl', 10000, 20, 2000, 2, 14, 10, '{"es":"x","en":"x"}', 'v', 'active', now() - interval '1 hour') returning id::text`, [o.id])).id;
      await db.query(`insert into layaway_payments (plan_id, seq, due_at, amount_cents, status, paid_at, paid_where) values ($1::bigint, 0, now() - interval '14 days', 2000, 'waived', now(), 'store'), ($1::bigint, 1, now() - interval '1 hour', 4000, 'due', null, null), ($1::bigint, 2, now() + interval '14 days', 4000, 'due', null, null)`, [l]);
      await estado(bx, st);
      ok(String(await puede(bx)) === `${sigue},false`, `${st}: lo que está en curso ${sigue ? 'sigue cobrando' : 'no cobra'}; nada nuevo empieza`);
      const cargo = (await LAY.planDe(o.id, { usuario: CL })).siCancela.cargo; await LAY.barrerPlanes({ numero: o.number });
      const p1 = await q1(`select status as s, due_at < now() as vencida from layaway_payments where plan_id = $1::bigint and seq = 1`, [l]);
      ok(sigue ? cargo === 200 && p1.s === 'late' && p1.vencida : cargo === 0 && p1.s === 'due' && !p1.vencida, `${st}: ${sigue ? 'cancelar cuesta lo suyo y el calendario corre' : 'cancelar no cuesta y el calendario espera'} (${cargo}, ${p1.s})`);
      const cu1 = await LAY.pagarCuota(CL, o.number, pmC, { seq: 1, monto: 4000 }), pagos = (await q1(`select count(*)::int as n from payments where operation_id = $1::bigint and status = 'captured'`, [o.id])).n;
      ok(sigue ? cu1.ok && pagos === 1 : !cu1.ok && pagos === 0, `${st}: la cuota ${sigue ? 'se cobra' : 'no se cobra'} ${cu1.ok ? '' : cu1.msg.es.slice(0, 50)}`);
    }
    await estado(B, 'suspended');
    const cu = await LAY.pagarCuota(CL, plan.number, 'pm_card_visa', { seq: 1, monto: 4000 });
    ok(cu.ok === false && /no está recibiendo nada nuevo/.test(cu.msg.es) && !(await q1(`select 1 as x from payments where operation_id = $1::bigint`, [plan.id])), `la cuota no se cobra: «${cu.msg?.es?.slice(0, 60)}»`);
    await LAY.barrerPlanes({ numero: plan.number }); await LAY.barrerPlanes({ numero: plan.number });
    const c2 = await q1(`select string_agg(status, ',' order by seq) as st, min(due_at) filter (where seq = 1) > now() + interval '2 days' as lejos, (max(due_at) filter (where seq = 2) - max(due_at) filter (where seq = 1)) between interval '14 days' and interval '15 days' as orden from layaway_payments where plan_id = $1::bigint`, [lp]);
    ok(c2.st === 'waived,due,due' && c2.lejos && c2.orden, 'sin atraso: el calendario se corre entero');
    const cx = await LAY.cancelarPlan({ numero: plan.number, userId: CL, visto: 200 }, 'user', CL);
    ok(cx.ok && cx.tienda === 2000 && (await q1(`select fee_kept_cents as k from layaway_plans where id = $1::bigint`, [lp])).k === 0, 'cancelar no cuesta: vuelve todo lo abonado');
    const pcn = await PV.puedeCobrarNuevo({ negocio: B, persona: CL }); ok(!pcn.ok && pcn.parte === 'negocio', 'un estimado o una línea más: puedeCobrarNuevo dice que no por el negocio');
    // Pro
    const pro = async (b, u) => { await db.query(`insert into subscriptions (business_id, status, payer_user_id, card_pm, current_period_end) values ($1, 'active', $2, 'pm_card_visa', now() - interval '1 hour')`, [b, u]); await SUB.procesar(b); return q1(`select status, failed_attempts as f, (select count(*)::int from subscription_charges c where c.business_id = $1) as n from subscriptions where business_id = $1`, [b]); };
    let s = await pro(B, DU); ok(s.status === 'ended' && s.n === 0, 'el Pro de un suspendido no se renueva: pasa a Free sin cobro');
    const B2 = await negocio([DU]); s = await pro(B2, DU); ok(s.n === 1, `el de un negocio publicado se intenta cobrar (${s.status})`);
    for (const [st, sigue] of [['draft', true], ['temp_closed', true], ['closed', false]]) { const bx = await negocio([DU]); await estado(bx, st); const y = await pro(bx, DU);
      ok(sigue ? y.n === 1 : y.n === 0 && y.status === 'ended', `el Pro de una página en ${st} ${sigue ? 'sigue (no se fue)' : 'termina'}`); ok(!(await q1(`select negocio_recibe($1) as r`, [bx])).r, `${st}: no recibe nada nuevo`); }
    const PM = require('../lib/negocio-nuevo.cjs').tarjeta((await q1(`select right(phone, 10) as t from users where id = $1`, [DU])).t);
    const vp = await SUB.seguirConPro(B, DU, PM, 'month', { total: 99999 }); ok(!vp.ok && /no está recibiendo/.test(vp.msg.es), `volver a Pro tampoco cobra («${vp.msg?.es?.slice(0, 45)}»)`);
    // Con una disputa abierta, lo que cancelar devolvería espera al banco.
    const dp = await op({ kind: 'hold', b: B2, u: CL, st: 'cancelled' });
    await db.query(`insert into layaway_plans (operation_id, city_id, total_cents, down_pct, down_cents, n_payments, every_days, cancel_pct, terms, accepted_version, status) values ($1::bigint, 'hzl', 10000, 20, 2000, 2, 14, 10, '{"es":"x","en":"x"}', 'v', 'cancelled')`, [dp.id]);
    const pg = (await q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at, simulated) values ($1::bigint, $2, $3, 'hzl', 'deposit', 'card', $4, 2000, 0, 'captured', now(), true) returning id::text`, [dp.id, CL, B2, `pi_sim_vivo_${RUN}`])).id;
    await db.query(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, simulated) values ($1, $2::bigint, $3::bigint, $4, 'hzl', 2000, true)`, [`dp_sim_${RUN}`, pg, dp.id, B2]);
    const rd = await LAY.reembolsarPlan(dp.id, { sistema: 'prueba-vivo' }); ok(rd.objetivo === 2000 && rd.devuelto === 0 && !(await q1(`select 1 as x from refunds where payment_id = $1::bigint`, [pg])), 'con una disputa abierta no se devuelve solo');
    // Patrocinio: la renovación de quien se va
    const PG = await persona('Paga'), B3 = await negocio([DU, PG]);
    const sp = (await q1(`insert into sponsorships (business_id, category_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew) values ($1, 'NEG-FOOD', 'hzl', now() - interval '8 days', now() - interval '1 minute', 'week', 'activo', 1500, $2, 'pm_card_visa', true) returning id::text`, [B3, PG])).id;
    await borrar(PG); await PAT.renovacionConsultada(sp);
    ok((await q1(`select status from sponsorships where id = $1::bigint`, [sp])).status === 'terminado' && !(await q1(`select 1 as x from offsession_charges where kind = 'patrocinio_negocio' and ref_id = $1`, [sp])), 'el patrocinio que paga quien se va termina sin renovarse');
    s = await pro(B3, PG); ok(s.status === 'past_due' && s.f === 1 && s.n === 0, 'su Pro queda por pagar para que el otro dueño ponga su tarjeta');

    // El de un evento: la misma regla. El evento sigue publicado; lo que falta es una de las partes.
    const patEvento = async (b, u, pm) => { const k = await db.connect(); try {
      await k.query('begin'); await k.query('set local session_replication_role = replica');
      const e = (await k.query(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at) values ($1, 'hzl', $2, 'noche', '{"es":"Prueba vivo","en":"Test vivo"}'::jsonb, current_date + 30, 1200, 1320, 'free', 'live', now()) returning id::text`, [`vivo-${RUN}-${++no}`, b])).rows[0].id;
      await k.query(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date, listable, status) values ($1::bigint, 'hzl', now() + interval '30 days', now() + interval '30 days 2 hours', now() + interval '30 days', current_date + 30, true, 'scheduled')`, [e]);
      const id = (await k.query(`insert into event_sponsorships (event_id, business_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew) values ($1::bigint, $2, 'hzl', now() - interval '7 days 1 minute', now() - interval '1 minute', 'week', 'activo', 2000, $3, $4, true) returning id::text`, [e, b, u, pm])).rows[0].id;
      await k.query('commit'); return { e, id }; } catch (x) { await k.query('rollback'); throw x; } finally { k.release(); } };
    const trasRenovar = async (x) => { await PEV.renovacionConsultadaEvt(x.id); return q1(`select status as s, (select count(*)::int from offsession_charges where kind = 'patrocinio_evento' and ref_id = $1) as cobros, (select count(*)::int from event_sponsorships n where n.renewed_from = $1::bigint) as nuevos from event_sponsorships where id = $1::bigint`, [x.id]); };
    const PE1 = await persona('PagaEvt'), DS = await persona('SolaEvt'), PE2 = await persona('OtraPagaEvt'), pm1 = await pmDe(PE1), pm2 = await pmDe(PE2);
    const BE = await negocio([DU, PE2]), BS = await negocio([DS]), V1 = await patEvento(BE, PE2, pm2), V2 = await patEvento(BE, PE1, pm1), V3 = await patEvento(BS, PE2, pm2);
    await borrar(PE1); await borrar(DS);
    let ve = await trasRenovar(V1); ok(ve.s === 'terminado' && ve.cobros === 1 && ve.nuevos === 1, `evento: con las dos partes el patrocinio se renueva (${JSON.stringify(ve)})`);
    ve = await trasRenovar(V2); ok(ve.s === 'terminado' && !ve.cobros && !ve.nuevos, 'evento: si se va quien paga, termina sin cobrar');
    ve = await trasRenovar(V3); ok(ve.s === 'terminado' && !ve.cobros && !ve.nuevos, 'evento: si el negocio se queda sin dueño, termina sin cobrar');
    const compra = { dur: 'week', desde: 'hoy', renovar: false }, libro = async (b) => (await q1(`select count(*)::int as n from sponsorship_payments where business_id = $1`, [b])).n;
    const c1 = await PEV.comprarPatrocinioEvento(BS, V3.e, PE2, { ...compra, pm: pm2, clave: crypto.randomUUID() }), c3 = await PEV.comprarPatrocinioEvento(BE, V2.e, PE1, { ...compra, pm: pm1, clave: crypto.randomUUID() });
    ok(!c1.ok && /no está recibiendo/.test(c1.msg.es) && !c3.ok && /se está borrando/.test(c3.msg.es) && (await libro(BS)) === 0, `comprar uno nuevo tampoco: «${c1.msg?.es?.slice(0, 45)}» y «${c3.msg?.es?.slice(0, 30)}»`);
    await db.query(`update event_sponsorships set status = 'terminado', end_kind = 'admin', end_reason = 'Prueba vivo', ended_at = now(), auto_renew = false where business_id = any($1) and status in ('activo', 'reservado')`, [[BE, BS]]);

    console.log('6 y 13 · El plan mensual del Hogar');
    const it = (await q1(`insert into items (business_id, module, name, price_cents, svc_kind) values ($1, 'servicios', '{"es":"Plan","en":"Plan"}', 5000, 'plan') returning id::text`, [B2]).catch(async () => q1(`select id::text from items limit 1`))).id;
    const hogar = async (u, ok1, dv, dc) => { const o = await op({ kind: 'plan', b: B2, u, st: 'confirmed', numero: `PL-${Date.now() % 1e8}${++no}`, det: { casa: { dir: 'Calle 1' }, svc: { es: 'Plan', en: 'Plan' } } });
      return { ...o, sub: (await q1(`insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, charge_day, first_visit_on, next_visit_on, next_charge_on, payment_method, charges_ok, note)
        values ($1::bigint, $2, $3, 'hzl', $4::bigint, 5000, 1, 1, 600, 1, current_date, current_date + $5::int, current_date + $6::int, 'pm_card_visa', $7, 'Perro') returning id::text`, [o.id, B2, u, it, dv, dc, ok1])).id }; };
    const H1 = await hogar(CL, 1, 5, 20), H2 = await hogar(CL, 1, 20, 20);
    ok((await PV.frenarPlan(H1.sub)) === null, 'con las dos partes, el plan sigue');
    const siguen = []; for (const st of ['temp_closed', 'hidden', 'draft']) { await estado(B2, st); if ((await PV.frenarPlan(H1.sub)) !== null) siguen.push(st); }
    ok(!siguen.length && (await q1(`select status as s from plan_subscriptions where id = $1::bigint`, [H1.sub])).s === 'active', `oculto, en borrador o cerrado por un tiempo, el plan sigue ${siguen}`);
    await estado(B2, 'suspended');
    const f1 = await PV.frenarPlan(H1.sub), f2 = await PV.frenarPlan(H2.sub), ps = (x) => q1(`select status, pause_reason as r, paused_until as p, account_wait_at as w from plan_subscriptions where id = $1::bigint`, [x]);
    ok(f1.parte === 'negocio' && !!f1.visita && f2.visita === null, 'suspendido: no cobra; dice la visita ya pagada y ninguna sin pagar');
    const e1 = await ps(H1.sub); ok(e1.status === 'paused' && e1.r === 'negocio' && e1.p === null && e1.w === null, 'en pausa con su razón y sin nada que la app anterior reanude');
    ok(!(await error(op({ kind: 'appointment', b: B2, u: CL, st: 'confirmed', total: 0, pay: 'app', at: en(5), det: { plan: H1.number } }))) && (await error(op({ kind: 'appointment', b: B2, u: CL, st: 'confirmed', total: 0, pay: 'app', at: en(25), det: { plan: H1.number } })))?.message === 'parte_fuera:negocio'
      && (await error(op({ kind: 'appointment', b: B2, u: OTRA, st: 'confirmed', total: 0, pay: 'app', at: en(5), det: { plan: H1.number } })))?.message === 'parte_fuera:negocio', 'nace la visita pagada; ni la de después del próximo cobro ni la de otra persona');
    // Un envío de un negocio oculto: pasa la primera pregunta, la base dice que no y se le contesta como negocio.
    await db.query(`update businesses set geo = st_setsrid(st_makepoint(-75.97, 40.95), 4326)::geography where id = $1`, [B2]); await estado(B2, 'hidden');
    const flagEnv = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.envios'`);
    try {
      await db.query(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = 'reparto.envios'`);
      const lista = (await q1(`select max(id)::text as l from shipment_prohibited_lists`)).l;
      const eo = await REP.crearEnvio({ userId: DU, negocio: B2 }, { clave: crypto.randomUUID(), tipo: 'deliver', que: 'Una caja', categoria: 'otro', tamano: 'box', valorCents: 1000, cuando: 'asap', acepto: true, lista, paga: 'business', otra: { nombre: 'Ana', telefono: '5705550100', lugar: null }, direccionLaPone: 'counterpart' });
      ok(!eo.ok && eo.msg.es === PV.textoParte('negocio', 'negocio').es, `oculto: el envío se niega con el texto del negocio («${eo.msg?.es?.slice(0, 45)}»)`);
    } finally { await db.query(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.envios'`, [flagEnv.enabled, flagEnv.scope, flagEnv.cities]); }
    await estado(B2, 'active');
    ok((await PV.frenarPlan(H1.sub)).sigue === true, 'el negocio vuelve: el plan puede seguir');
    await db.query(`update plan_subscriptions set status = 'active' where id = $1::bigint`, [H1.sub]); ok((await ps(H1.sub)).r === null, 'al salir de la pausa la razón se borra sola');

    console.log('11 · La persona en borrado');
    const PP = await op({ kind: 'order', b: B2, u: CL, mode: 'pickup', resp: en(0.01) }), AC = await op({ kind: 'order', b: B2, u: CL, mode: 'pickup', st: 'confirmed', stage: 'preparing' });
    await borrar(CL);
    const m2 = []; for (const k of [...TIPOS, 'mandao']) { const e = await error(op({ kind: k, b: k === 'mandao' ? null : B2, u: CL })); if ((e?.message ?? '') !== (k === 'shipment' ? '' : 'parte_fuera:persona')) m2.push(k); }
    ok(!m2.length, `nada suyo nace, tampoco un Mandao; el envío de un negocio mira al negocio ${m2}`);
    ok(!(await error(op({ kind: 'tickets', b: B2, u: CL, st: 'confirmed', total: 0, pay: 'none', det: { comp: true } }))) && !!(await error(op({ kind: 'tickets', b: B2, u: CL, st: 'confirmed', total: 100, pay: 'app', det: { comp: true } }))), 'una cortesía mira al negocio; con precio, no es cortesía');
    const a2 = await PED.cambiarPaso(B2, PP.number, 'aceptar', DU);
    ok(a2.ok === false && !/borr|cuenta|delet|account/i.test(a2.msg.es + a2.msg.en), `al negocio no se le dice por qué: «${a2.msg?.es}»`);
    ok(!/fraud|suspend/i.test(JSON.stringify([PV.textoParte('negocio', 'cliente')])), 'al cliente tampoco se le dice por qué el negocio no recibe');
    ok((await PED.cambiarPaso(B2, AC.number, 'listo', DU)).ok, 'lo aceptado avanza');
    const fp = await PV.frenarPlan(H1.sub); ok(fp.parte === 'persona' && (await ps(H1.sub)).r === 'cuenta', 'su plan no cobra otro mes');
    await estado(B2, 'suspended'); await PV.frenarPlan(H1.sub); const rz = (await ps(H1.sub)).r; await estado(B2, 'active'); ok(rz === 'cuenta', `si además se va el negocio, la razón sigue siendo la cuenta (${rz}): espera «Reanudar»`);
    // Su cuota de algo ya aceptado: la puede terminar de pagar.
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, charges_enabled) values ($1, $2, true) on conflict (business_id) do update set charges_enabled = true`, [B2, `acct_sim_${RUN}_b2`]);
    await db.query(`insert into delivery_settings (business_id, pay_card) values ($1, true) on conflict (business_id) do update set pay_card = true`, [B2]);
    const aPlazos = async (u) => { await db.query('select 1'); const o = await op({ kind: 'hold', b: B2, u, st: 'confirmed', numero: `A-${String(Date.now()).slice(-7)}${++no % 10}` });
      const l = (await q1(`insert into layaway_plans (operation_id, city_id, total_cents, down_pct, down_cents, n_payments, every_days, cancel_pct, terms, accepted_version, status, next_due_at) values ($1::bigint, 'hzl', 10000, 20, 2000, 2, 14, 10, '{"es":"x","en":"x"}', 'v', 'active', now() + interval '10 days') returning id::text`, [o.id])).id;
      const pago = (await q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at, simulated) values ($1::bigint, $2, $3, 'hzl', 'deposit', 'card', $4, 2000, 0, 'captured', now(), true) returning id::text`, [o.id, u, B2, `pi_sim_vivo_${RUN}_${no}`])).id;
      await db.query(`insert into layaway_payments (plan_id, seq, due_at, amount_cents, status, paid_at, paid_where, payment_id) values ($1::bigint, 0, now(), 2000, 'paid', now(), 'app', $2::bigint), ($1::bigint, 1, now() + interval '10 days', 4000, 'due', null, null, null), ($1::bigint, 2, now() + interval '24 days', 4000, 'due', null, null, null)`, [l, pago]); return { ...o, pago }; };
    await db.query(`update users set delete_at = null where id = $1`, [CL]); const A1 = await aPlazos(CL); await borrar(CL);
    const cq = await LAY.pagarCuota(CL, A1.number, pmC, { seq: 1, monto: 4000 }); ok(cq.ok && cq.monto === 4000, `con la cuenta en borrado, su cuota se paga (${cq.ok ? 'cobrada' : cq.msg.es})`);
    // Y si la tienda se va con el abono en disputa: el aviso dice lo que de verdad volvió.
    await db.query(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, simulated) values ($1, $2::bigint, $3::bigint, $4, 'hzl', 2000, true)`, [`dp_sim_${RUN}_b`, A1.pago, A1.id, B2]);
    await estado(B2, 'suspended'); avisados.length = 0; const cd = await LAY.cancelarPlan({ numero: A1.number, userId: CL, visto: 0 }, 'user', CL); await estado(B2, 'active');
    const ad = avisados.find((x) => x.tpl === 'lay_cancelado')?.v.devuelto; ok(cd.ok && cd.devuelto === 4000 && /Te devuelven \$40/.test(ad?.es) && !/\$60/.test(ad.es) && /\$20/.test(ad.es) && /banco/.test(ad.es) && /\$40/.test(ad.en), `el aviso dice lo devuelto y lo que decide el banco: «${ad?.es}»`);
    await db.query(`update users set delete_at = null where id = $1`, [CL]); ok(!(await error(op({ kind: 'order', b: B2, u: CL }))) && (await PV.frenarPlan(H1.sub)).parte === 'persona', 'si cancela el borrado, vuelve a pedir; el plan espera «Reanudar»');
    await db.query(`update users set status = 'deleted_pending', delete_at = now() + interval '30 days' where id = $1`, [OTRA]); ok((await error(op({ kind: 'order', b: B2, u: OTRA })))?.message === 'parte_fuera:persona', 'igual si el borrado lo pidió el equipo');

    console.log('14 · «Voy» a un evento con RSVP');
    {
      const RV = lib('rsvp'), U = await persona('Voy'), U2 = await persona('Voy2'), DV = await persona('DueñoEvt'), BV = await negocio([DV]), k = await db.connect(); let f;
      try { await k.query('begin'); await k.query('set local session_replication_role = replica');
        const e = (await k.query(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at, rsvp_capacity, party_max) values ($1, 'hzl', $2, 'noche', '{"es":"Prueba voy","en":"Test going"}'::jsonb, current_date + 5, 1200, 1320, 'rsvp', 'live', now(), 50, 6) returning id::text`, [`voy-${RUN}`, BV])).rows[0].id;
        f = (await k.query(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date, listable, status) values ($1::bigint, 'hzl', now() + interval '5 days', now() + interval '5 days 2 hours', now() + interval '5 days', current_date + 5, true, 'scheduled') returning id::text`, [e])).rows[0].id;
        await k.query('commit'); } catch (x) { await k.query('rollback'); throw x; } finally { k.release(); }
      const filas = async (u) => (await q1(`select coalesce(sum(party), 0)::int as n from rsvps where event_date_id = $1::bigint and user_id = $2 and status = 'going'`, [f, u])).n, sigue = async () => (await q1(`select puerta_sigue($1::bigint) as v`, [f])).v;
      await borrar(U); let v = await RV.rsvp(U, f, 4); ok(!v.ok && /se está borrando/.test(v.msg.es) && !(await filas(U)), `con la cuenta en borrado no se apunta: «${v.msg?.es?.slice(0, 40)}»`);
      await db.query(`update users set delete_at = null where id = $1`, [U]); v = await RV.rsvp(U, f, 2); ok(v.ok && v.nuevo && (await filas(U)) === 2, `con las dos partes, sí (${v.msg?.es ?? 'apuntada'})`);
      await borrar(U); v = await RV.rsvp(U, f, 1); ok(v.ok && !v.nuevo && (await filas(U)) === 1, 'cambiar las personas de uno ya dado no pregunta'); ok((await RV.quitarRsvp(U, f)).ok, 'y «Ya no voy» siempre se puede');
      await borrar(DV); v = await RV.rsvp(U2, f, 2); ok(!v.ok && /no está recibiendo/.test(v.msg.es) && !(await filas(U2)), 'el negocio se quedó sin dueño: nadie más se apunta'); await db.query(`update users set delete_at = null where id = $1`, [DV]);
      await estado(BV, 'suspended'); v = await RV.rsvp(U2, f, 2); ok(!v.ok && !(await filas(U2)) && !(await sigue()), 'suspendido: nadie se apunta y la puerta no se queda abierta por eso');
      ok((await RV.rsvp(U2, '999999999999', 1)).ok === false, 'una fecha que no existe se sigue contestando');
    }

    console.log('15 · El dueño');
    const D1 = await persona('Sola'), D2 = await persona('Socio'), S1 = await negocio([D1]), S2 = await negocio([D1, D2]), S3 = await negocio([]);
    const rec = async (b) => (await q1(`select negocio_recibe($1) as r`, [b])).r;
    ok(await rec(S1) && await rec(S2) && await rec(S3), 'con dueño, con dos y sin reclamar: reciben');
    await borrar(D1); ok(!(await rec(S1)) && await rec(S2) && await rec(S3), 'se va el único dueño: no recibe; con otro dueño, sí');
    const S1op = await error(op({ kind: 'order', b: S1, u: D2 })); ok(S1op?.message === 'parte_fuera:negocio', 'y la base lo exige');

    console.log('12 · La purga y sus topes');
    await interruptor(false); // lo que sigue mira la purga: los datos de antes de pedir el borrado
    const PU = lib('datos/purgar', { 'apps/web/lib/medios.ts': { mediosListos: () => true, borrarObjeto: async () => undefined } });
    const Z = await persona('Purga'), ZB = await negocio([DU]);
    const va = await op({ kind: 'order', b: ZB, u: Z, st: 'confirmed', stage: 'preparing', mode: 'pickup', nota: 'Tocar el timbre', at: en(1) }), hecho = await op({ kind: 'order', b: ZB, u: Z, st: 'done', nota: 'Sin cebolla', at: en(-20) });
    await db.query(`insert into favorites (user_id, kind, target_id) values ($1, 'business', $2)`, [Z, ZB]).catch(() => undefined);
    await borrar(Z, 31);
    const nota = async (x) => (await q1(`select customer_note as n from operations where id = $1::bigint`, [x.id])).n;
    ok((await q1(`select cuenta_con_vivo($1) as v`, [Z])).v, 'tiene algo vivo');
    let r = await PU.purgarCuenta(Z);
    ok(!r.ok && (await nota(va)) === 'Tocar el timbre' && (await nota(hecho)) === null && (await q1(`select phone, first_name as n from users where id = $1`, [Z])).phone === null, 'día 30: sale el teléfono, el nombre y lo terminado; queda lo del pedido en curso');
    await db.query(`update operations set status = 'done', done_at = now() where id = $1::bigint`, [va.id]);
    r = await PU.purgarCuenta(Z); ok(r.ok && (await nota(va)) === null, 'al terminar, la siguiente vuelta la completa');
    const T = await persona('Tope'), tp = await op({ kind: 'enrollment', b: ZB, u: T, st: 'confirmed', at: en(1), nota: 'Alergia' }), viva = async (x) => (await q1(`select operacion_viva($1::bigint) as v`, [x.id])).v;
    await borrar(T, 89); ok(await viva(tp), 'día 89: espera'); await borrar(T, 91); ok(!(await viva(tp)) && !(await q1(`select cuenta_con_vivo($1) as v`, [T])).v, 'día 91: ya no');
    const adm = await q1(`select count(*)::int as n from staff_members where role = 'admin' and status = 'active'`);
    avisados.length = 0; const n1 = await PU.avisarAlTope(T).catch((e) => e.message); r = await PU.purgarCuenta(T);
    ok(r.ok && (await nota(tp)) === null && (adm.n ? n1 === 1 && avisados.filter((x) => x.tpl === 'purga_vivo_tope').length === adm.n : /no quedó/.test(n1)), `al tope sale igual y se avisa al equipo (${n1})`);
    const V = await persona('Topes'), viejo = async (kind, dias, x = {}) => viva(await op({ kind, b: ZB, u: V, st: 'confirmed', at: en(-dias), ...x }));
    ok(await viejo('table', 29) && !(await viejo('table', 31)) && !(await viejo('enrollment', 31)) && !(await viejo('appointment', 31)), 'lo que nadie cerró deja de estar vivo a los 30 días de su fecha');
    ok(!(await viva(await op({ kind: 'table', b: ZB, u: V }))) && await viva(await op({ kind: 'table', b: ZB, u: V, resp: en(0.01) })) && !(await viva(await op({ kind: 'plan', b: ZB, u: V, st: 'confirmed' }))) && !(await viva(await op({ kind: 'tickets', b: ZB, u: V, st: 'confirmed' }))), 'sin contestar, hasta su plazo; un plan sin visita pagada o unos boletos sin fecha, no');
    await db.query(`update users set delete_at = now() - interval '1 minute' where id = $1`, [CL]); await PU.purgarCuenta(CL);
    const h1 = await PV.frenarPlan(H1.sub); ok(h1.parte === 'persona' && (await ps(H1.sub)).status === 'paused', 'tras la purga, el plan ni cobra ni crea citas');

    console.log('16 · Suspender y aceptar a la vez');
    await interruptor(true);
    let raro = 0, si = 0; const NB = await negocio([DU]), CC = await persona('Carrera');
    for (let i = 0; i < 20; i++) {
      await estado(NB, 'active'); const o = await op({ kind: 'order', b: NB, u: CC, mode: 'pickup', resp: en(0.01) });
      const [x] = await Promise.all([PED.cambiarPaso(NB, o.number, 'aceptar', DU).catch((e) => ({ ok: null, e })), estado(NB, 'suspended')]);
      const st = (await q1(`select status from operations where id = $1::bigint`, [o.id])).status;
      if (x.ok === null || (x.ok ? st !== 'confirmed' : st !== 'pending')) raro++; if (x.ok) si++;
    }
    ok(!raro, `20 veces: o quedó aceptado o quedó pendiente, sin bloqueo (${si} aceptados)`);
  } catch (e) { fallas++; console.error(e); } finally { await interruptor(antes);
    // Sus cuentas salen del rango 555: sus operaciones de mentira no son para las pruebas que toman «una de cada familia» (compa7d).
    await db.query(`update users set phone = '+1999' || lpad(floor(random() * 10000000)::int::text, 7, '0') where last_name = 'Vivo' and phone like '+1570555%'`).catch((e) => console.log(e.message)); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones${fallas ? ` · ${fallas} fallas` : ''}`);
  process.exit(fallas ? 1 : 0);
})();
