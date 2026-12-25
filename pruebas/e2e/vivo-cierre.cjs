// DE y EB «lo vivo», subida 2 · Lo que pasa al suspender un negocio o pedir el borrado de una cuenta, con los archivos REALES y la pasarela simulada, sin servidor:
//   1. La pausa de los pagos por causa: suspender alcanza al negocio y a sus sillas; restaurar no suelta la que puso el equipo; sin cuenta de cobro, sin permiso, sin motivo y sobre
//      el negocio propio; una silla que nace; la app anterior. Congelado: capturar y devolver siguen, la liquidación de un evento no sale y el repartidor independiente no se toca.
//   2. Lo no aceptado se cancela (también con un cambio propuesto); lo aceptado sigue; lo cobrado vuelve una vez; con el cobro en disputa no; el pedido de mercado y el evento
//      privado; los textos no dicen por qué, y salud va neutro. Repetirlo no cambia nada; el aviso que no salió, sale después.
//   3. El plan que pausó la persona no sigue solo: con el negocio ido, con el borrado pedido y al cancelarlo.
//   4. EB: aviso, plazo de Configuración, vuelve una vez y con aviso; hecha, empezada, en disputa, lista o con el negocio vivo, no; al volver el negocio no queda una visita gratis.
//   5. A la vez (dos procesos): cancelar y aceptar; dos barridos; el barrido y «Voy en camino»; el barrido y quien cancela su plan.
// El servidor corre con el papel de la app (DATABASE_URL_APP), como en producción; solo la siembra y lo que se mira van con el dueño de la base.
// Con el interruptor operaciones.partes_vivas como esté (la 2 corre con él apagado y encendido, y lo deja igual). Guarda de verdad y al final deja sus negocios ocultos y lo suyo
// cancelado. Uso: node pruebas/e2e/vivo-cierre.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Pool } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const J = JSON.stringify, ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + J(d).slice(0, 600)}`); } };
const RUN = randomBytes(4).toString('hex'), RAZON = `Fraude con tarjetas ${RUN}`;
const DELATA = /fraude|fraud|suspen|sanci|sanction|clos|cerr|motivo|reason|borr|delet|expuls|banned|congel|frozen/i;

(async () => {
  const pool = (u = ENT.sec('DATABASE_URL_APP')) => new Pool({ connectionString: u, max: 4 }), A = pool(), B = pool(), O = pool(ENT.DBURL), negocios = [], personas = [];
  const pausas = []; let SES = null, S = null, antes = null;
  const proceso = (P) => {
    const db = () => ({ connect: () => P.connect(), query: (t, p) => P.query(t, p) });
    const tx = async (f) => { const c = await P.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
    const D = { db, tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
    const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D }), cp = PAS.pasarela.cuentaPagos.bind(PAS.pasarela);
    PAS.pasarela.cuentaPagos = async (a, p) => { pausas.push([a, p]); return cp(a, p); };
    const auditar = (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`, [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, J(a.before ?? null), J(a.after ?? null), a.reason ?? null]);
    const TARRO = new Map(); // las cookies de este aparato (el código queda atado a él, S-94)
    const ST = { 'apps/web/lib/db.ts': D, 'apps/web/lib/pagos/pasarela.ts': PAS, 'next/cache': { revalidatePath() {} }, 'next/headers': { headers: async () => new Headers(), cookies: async () => ({ get: (k) => (TARRO.has(k) ? { value: TARRO.get(k) } : undefined), set: (k, v) => TARRO.set(k, v) }) }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/admin.ts': { staff: async () => SES, auditar } };
    return (f) => cargarApp(`apps/web/${f}.ts`, ST);
  };
  const LA = proceso(A), LB = proceso(B), q = async (t, p) => (await O.query(t, p)).rows, v1 = async (t, p) => (await q(t, p))[0];
  try {
    const rol = async (P) => (await P.query('select current_user as u, (select rolsuper or rolbypassrls from pg_roles where rolname = current_user) as s')).rows[0], ra = await rol(A), rb = await rol(B);
    ok(ra.u === 'tolatino_app' && !ra.s && rb.u === 'tolatino_app', 'el servidor entra con el papel de la app, sin saltarse la base', { ra, rb });
    antes = (await v1(`select enabled from feature_flags where key = 'operaciones.partes_vivas'`)).enabled;
    S = await O.connect(); await S.query('set session_replication_role = replica'); // el que siembra
    const { telNuevo } = require('../lib/telefono-libre.cjs');
    const persona = async (nom) => { const u = (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test) values ($1, $2, 'Prueba', 'hzl', now(), true) returning id::text`, [await telNuevo(v1), nom])).id; personas.push(u); return u; };
    const borrar = (u, si) => q(`update users set delete_at = case when $2::boolean then now() + interval '30 days' end where id = $1::uuid`, [u, si]);
    let k = 0, num = 700000000 + Number.parseInt(RUN.slice(0, 5), 16) * 100;
    const negocio = async (dueno, { cat = 'NEG-HOGAR', cuenta = true } = {}) => {
      const b = `vc-${RUN}-${++k}`; negocios.push(b);
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, owner_user_id) values ($1, 'hzl', $2, $3, 'active', '{svc,citas}', $4::uuid)`, [b, cat, `Casa ${RUN} ${k}`, dueno]);
      await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2::uuid, 'owner', 'Dueña', 'active', '{all}')`, [b, dueno]);
      if (cuenta) await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [b]);
      return b;
    };
    const silla = async (b) => { const m = (await v1(`insert into business_members (business_id, kind, status, display_name) values ($1, 'staff', 'active', 'Silla') returning id::text`, [b])).id; await q(`insert into member_payout_accounts (member_id, business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1::uuid, $2, $3, 'enabled', true, true, true)`, [m, b, `acct_sim_m${RUN}${++k}`]); return m; };
    const estado = (b, st) => q(`update businesses set status = $2, status_reason = $3, status_at = now() where id = $1`, [b, st, st === 'active' ? null : RAZON]);
    const PRE = { appointment: 'C', order: '', market_order: 'M', private_event: 'EP', plan: 'PL', table: 'R', hold: 'A', night: 'N', party: 'F', trip: 'V', enrollment: 'I', visit: 'VI', quote: 'Q' };
    const op = async (b, u, kind, { st = 'pending', acepto = false, det = {}, cuando = '3 days', pago = null, monto = 5000, dt = null } = {}) => {
      const numero = `${PRE[kind]}${PRE[kind] ? '-' : ''}${++num}`;
      const id = (await S.query(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, details, total_cents, pay_mode, sent_at, confirmed_at, scheduled_at, client_key, is_test, service_fee_cents, small_order_fee_cents, duration_min, respond_by, deposit_cents)
        values ($1, $2, 'hzl', $3, $4::uuid, $5, $10, $6::jsonb, $11, case when $2 in ('market_order', 'order') then 'local' else 'app' end, now() - interval '1 hour', case when $7::boolean then now() - interval '1 hour' end, now() + $8::interval, $9::uuid, true, 0, 0, 60, now() + interval '1 day', $12) returning id::text`, [numero, kind, b, u, st, J(det), acepto, cuando, randomUUID(), dt, monto, pago && kind === 'appointment' ? monto : 0])).rows[0].id; // como la app: el depósito de una cita queda en la cita y en su cobro
      let pid = null; const pi = `pi_sim_${randomBytes(9).toString('hex')}`;
      if (pago) await S.query(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ($1, $2, 'acct_sim_' || $3, case when $4 = 'captured' then 'succeeded' else 'requires_capture' end, case when $4 = 'captured' then $2::int else 0 end, 'visa-4242')`, [pi, monto, b, pago]);
      if (pago) pid = (await S.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, stripe_payment_intent, amount_cents, status, held_at, captured_at, simulated, payment_method) values ($1::bigint, $2::uuid, $3, 'hzl', $4, $5, $6, $7, now(), case when $7 = 'captured' then now() end, true, 'pm_sim_visa_4242') returning id::text`, [id, u, b, kind === 'plan' ? 'plan' : kind === 'appointment' || kind === 'private_event' ? 'deposit' : 'full', pi, monto, pago])).rows[0].id;
      return { id, numero, pid };
    };
    const de = (o) => v1(`select o.status as st, o.status_detail as dt, o.cancelled_by as por, o.cancel_reason as razon, p.status as pago, p.refunded_cents::int as dev, (select count(*)::int from refunds r where r.payment_id = p.id) as n, (select r.status from refunds r where r.payment_id = p.id order by r.id desc limit 1) as rst from operations o left join payments p on p.operation_id = o.id where o.id = $1::bigint order by p.id desc limit 1`, [o.id]);
    const avisos = (u, numero, tpl = null) => q(`select tpl, title, body, href from notifications where user_id = $1::uuid and ref_id = $2 and ($3::text is null or tpl = $3) and tpl not in ('pay_released', 'pay_refund') order by id`, [u, numero, tpl]); // el recibo de la tarjeta va aparte
    const limpio = (L) => L.every((a) => !DELATA.test(`${a.title} ${a.body} ${a.href}`.replaceAll(RUN, '')) && !`${a.title}${a.body}`.includes(RAZON));
    const cli = await persona('Clara'), DU = await persona('Dora'), EQ = await persona('Elsa');
    await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ($1, 'pm_sim_visa_4242', 'visa', '4242', '12/30', true, true) on conflict do nothing`, [cli]);
    const puede = { id: EQ, role: 'admin', cities: [], puede: () => true }; SES = puede;
    const NEG = LA('app/admin/acciones-negocios'), DIN = LA('app/admin/acciones-dinero'), PB = LA('lib/pagos-banco'), COB = LA('lib/cobros'), PC = LA('lib/partes-cierre'), PCB = LB('lib/partes-cierre'), PL = LA('lib/planes'), PLB = LB('lib/planes'), CF = LA('lib/citas-flujo'), AC = LA('lib/acceso-db');
    // Lo que intenta alguien declarado como esa persona o ese negocio, con el papel de la app: las filas que cambió, o el código del «no».
    const como = async (quien, t, p) => { const c = await A.connect(); try { await c.query('begin'); await AC.ponerAcceso(c, quien); const r = await c.query(t, p); await c.query('commit'); return r.rowCount; } catch (e) { await c.query('rollback'); return e.code; } finally { c.release(); } };

    console.log('1 · La pausa de los pagos al banco, por causa');
    {
      const b = await negocio(DU), m = await silla(b), z = async () => (await v1(`select a.payouts_paused as neg, a.payouts_sync_at is null as ya, m.payouts_paused as silla, m.payouts_sync_at is null as sya from stripe_accounts a join member_payout_accounts m on m.business_id = a.business_id and m.member_id = $2::uuid where a.business_id = $1`, [b, m]));
      const causas = async (x = b) => (await PB.pausasDe(x)).map((h) => h.causa).join();
      const acep = await op(b, cli, 'appointment', { st: 'confirmed', acepto: true, pago: 'captured' });
      let r = await NEG.cambiarEstado(b, 'suspended', RAZON, 'otra'), e = await z();
      ok(r.ok && e.neg && e.silla && e.ya && e.sya && (await causas()) === 'suspension', 'suspender: pagos en pausa en el negocio y en su silla, y Stripe enterado', { r, e });
      ok(pausas.filter((p) => p[1] === true).length === 2, 'Stripe recibió la pausa de las dos cuentas', pausas);
      const s2 = await silla(b); ok((await v1(`select payouts_paused as p from member_payout_accounts where member_id = $1::uuid`, [s2])).p, 'una silla que nace con el negocio suspendido nace en pausa');
      r = await DIN.pagosPausar(b, false, 'Que vuelvan'); ok(!r.ok && (await z()).neg, 'reanudar a mano un negocio suspendido: no', r);
      r = await DIN.pagosPausar(b, true, `Revisión ${RUN}`); ok(r.ok && (await causas()) === 'equipo,suspension' || (await causas()) === 'suspension,equipo', 'el equipo también los pausa por su cuenta', r);
      r = await COB.devolverPago({ paymentId: acep.pid, centavos: 5000, por: 'admin', actorId: EQ, motivo: 'Prueba', idem: `vc-${acep.pid}` }); ok(r.ok && (await de(acep)).dev === 5000, 'congelado, devolver funciona', r);
      const h = await op(b, cli, 'appointment', { st: 'confirmed', acepto: true, pago: 'held' }); await COB.cobrarOperacion(h.id); ok((await de(h)).pago === 'captured', 'congelado, lo ya aceptado se cobra', await de(h));
      r = await NEG.restaurar(b, 'Todo bien'); e = await z(); ok(r.ok && /siguen en pausa/.test(r.mensaje) && e.neg && e.silla && (await causas()) === 'equipo', 'restaurar no suelta la pausa del equipo', { r, e });
      r = await DIN.pagosPausar(b, false, 'Aclarado'); e = await z(); ok(r.ok && !e.neg && !e.silla && e.ya && (await causas()) === '', 'el equipo la quita: vuelven los dos', { r, e });
      await NEG.cambiarEstado(b, 'suspended', RAZON, 'otra'); r = await NEG.restaurar(b, 'Todo bien'); e = await z(); ok(r.ok && !e.neg && !e.silla && e.ya && e.sya, 'sin otra causa, restaurar los suelta', { r, e });
      await q(`update stripe_accounts set payouts_paused = true where business_id = $1`, [b]); ok((await causas()) === 'equipo' && (await z()).silla, 'la versión anterior de la app escribe la columna: cuenta como pausa del equipo y alcanza a la silla');
      await q(`update stripe_accounts set payouts_paused = false where business_id = $1`, [b]); ok((await causas()) === '' && !(await z()).silla, 'y al quitarla, se suelta');
      const nb = await negocio(DU, { cuenta: false }); r = await DIN.pagosPausar(nb, true, 'Revisión'); await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [nb]);
      ok(r.ok && (await v1(`select payouts_paused as p from stripe_accounts where business_id = $1`, [nb])).p, 'sin cuenta de cobro se puede pausar, y la cuenta nace en pausa', r);
      SES = { ...puede, puede: () => false }; r = await DIN.pagosPausar(b, true, 'Revisión'); const r2 = await NEG.cambiarEstado(b, 'suspended', RAZON, 'otra'); ok(!r.ok && !r2.ok && (await causas()) === '', 'sin permiso: no', { r, r2 });
      SES = puede; r = await DIN.pagosPausar(b, true, ' '); ok(!r.ok && (await causas()) === '', 'sin motivo: no', r);
      SES = { ...puede, id: DU }; r = await DIN.pagosPausar(b, true, 'Revisión'); ok(!r.ok && /tuyo/.test(r.mensaje) && (await causas()) === '', 'sobre su propio negocio: no', r); SES = puede;
      ok((await v1(`select count(*)::int as n from audit_entries where target_id = $1 and action in ('negocio.pagos.pausar', 'negocio.pagos.reanudar') and reason is not null`, [b])).n === 2, 'cada pausa del equipo queda en la auditoría con su motivo');
      const av = await q(`select title, body from notifications where user_id = $1::uuid and tpl in ('pay_hold', 'pay_resume')`, [DU]); ok(av.length >= 2 && av.every((a) => !`${a.title}${a.body}`.includes(RAZON)), 'al negocio se le avisa sin el motivo', av);
      // El motivo, quién y cuándo son los de la causa que queda.
      { const x = await negocio(DU), c = () => v1(`select paused_reason as m, paused_by::text as q, payouts_paused as p, payouts_sync_at::text as marca from stripe_accounts where business_id = $1`, [x]);
        await NEG.cambiarEstado(x, 'suspended', `Falta un papel ${RUN}`, 'otra'); const c1 = await c(); await DIN.pagosPausar(x, true, `Revisión aparte ${RUN}`); const c2 = await c(); await NEG.restaurar(x, 'Todo bien'); const c3 = await c(); await NEG.cambiarEstado(x, 'suspended', `Otra vez ${RUN}`, 'otra'); await DIN.pagosPausar(x, false, 'Aclarado'); const c4 = await c();
        ok(c1.m === `Falta un papel ${RUN}` && c1.q === EQ && [c2, c3].every((y) => y.p && y.m === `Revisión aparte ${RUN}`) && c4.p && c4.m === `Otra vez ${RUN}` && [c2, c3, c4].every((y) => !y.marca), 'al cambiar la causa cambian el motivo y quién, sin volver a pedirle a Stripe la misma pausa', { c1, c2, c3, c4 });
        const nb2 = await negocio(DU, { cuenta: false }); await NEG.cambiarEstado(nb2, 'suspended', `Falta un papel ${RUN}`, 'otra'); await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [nb2]);
        ok((await v1(`select paused_reason as m from stripe_accounts where business_id = $1`, [nb2])).m === `Falta un papel ${RUN}`, 'la cuenta que nace en pausa nace con su motivo');
        // Nadie de ese negocio se quita la pausa: ni la dueña ni quien renta la silla.
        const PA = await persona('Paz'), ms = await silla(x), libre = await negocio(DU); await q(`update business_members set user_id = $2::uuid where id = $1::uuid`, [ms, PA]);
        const no = [await como({ negocio: x }, `update stripe_accounts set payouts_paused = false where business_id = $1`, [x]), await como({ usuario: PA }, `update member_payout_accounts set payouts_paused = false where member_id = $1::uuid`, [ms]),
          await como({ usuario: PA }, `update member_payout_accounts set business_id = $2 where member_id = $1::uuid`, [ms, libre]), await como({ negocio: x }, `insert into payout_holds (business_id, cause) values ($1, 'equipo')`, [x])];
        ok(no.every((y) => y === '42501'), 'la dueña y la silla no se quitan la pausa, ni pasándose a otro negocio, ni escriben una causa', no);
        const cero = [await como({ negocio: x }, `update payout_holds set released_at = now() where business_id = $1`, [x]), await como({ usuario: PA }, `select 1 from payout_holds where business_id = $1`, [x])]; ok(cero.every((y) => y === 0), 'ni ven ni cierran una causa', cero);
        ok((await como({ usuario: PA }, `update member_payout_accounts set bank_last4 = '1111' where member_id = $1::uuid`, [ms])) === 1, 'la silla sí cambia lo suyo');
        const fijo = [await como({ equipo: EQ }, `update payout_holds set reason = 'Otra cosa' where business_id = $1 and released_at is null`, [x]), await como({ equipo: EQ }, `update payout_holds set held_by = null where business_id = $1 and released_at is null`, [x]), await como({ equipo: EQ }, `delete from payout_holds where business_id = $1`, [x]),
          await como({ equipo: EQ }, `update payout_holds set released_at = null where business_id = $1 and released_at is not null`, [x])]; ok(fijo.every((y) => typeof y === 'string'), 'una causa no se borra, no cambia de motivo ni de autor y no se reabre, tampoco por el equipo', fijo);
        await PB.sincronizarPausas(); ok((await v1(`select payouts_paused as p from member_payout_accounts where member_id = $1::uuid`, [ms])).p, 'el barrido de Stripe corre y la silla sigue en pausa'); }
      // Lo que no se toca: el repartidor independiente. Su cuenta no depende de la del negocio.
      await S.query(`insert into driver_stripe_accounts (user_id, city_id, stripe_account_id, status, payouts_enabled, simulated) values ($1::uuid, 'hzl', $2, 'enabled', true, true) on conflict do nothing`, [DU, `acct_sim_d${RUN}`]);
      await estado(b, 'suspended'); ok(!(await v1(`select payouts_paused as p from driver_stripe_accounts where user_id = $1::uuid`, [DU])).p, 'el repartidor independiente cobra igual: su cuenta no entra en la pausa'); await estado(b, 'active');
      // Un pago al banco que salió con la pausa puesta y confirmada: el equipo se entera.
      await DIN.pagosPausar(b, true, 'Revisión'); const ya = Math.floor(Date.now() / 1000), sale = (id, created) => PB.registrarPayout(`acct_sim_${b}`, { id: `po_sim_${id}`, amount: 1234, status: 'pending', created, arrival_date: ya });
      await sale(`${RUN}v`, ya - 3600); ok(!(await v1(`select 1 as x from money_alerts where subject_id = $1`, [`pago-en-pausa:po_sim_${RUN}v`])) && !!(await v1(`select 1 as x from payouts where stripe_payout_id = $1`, [`po_sim_${RUN}v`])), 'un pago al banco creado antes de la pausa se anota y no alerta');
      await sale(RUN, ya + 5);
      ok(!!(await v1(`select 1 as x from money_alerts where kind = 'gateway_review' and subject_id = $1`, [`pago-en-pausa:po_sim_${RUN}`])), 'si aun así sale un pago al banco, hay una alerta'); await DIN.pagosPausar(b, false, 'Listo');
    }

    for (const vivas of [false, true]) {
      await q(`update feature_flags set enabled = $1 where key = 'operaciones.partes_vivas'`, [vivas]);
      console.log(`2 · Lo que nadie aceptó (interruptor ${vivas ? 'encendido' : 'apagado'})`);
      const b = await negocio(DU), sal = await negocio(DU, { cat: 'NEG-SALUD' });
      const pend = await op(b, cli, 'appointment', { pago: 'held' }), cambio = await op(b, cli, 'appointment', { st: 'change_proposed', pago: 'held' }), pagado = await op(b, cli, 'appointment', { pago: 'captured' });
      const yaAcep = await op(b, cli, 'appointment', { st: 'change_proposed', acepto: true, pago: 'captured' }), conf = await op(b, cli, 'appointment', { st: 'confirmed', acepto: true, pago: 'captured' }), disp = await op(b, cli, 'appointment', { pago: 'captured' });
      await q(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, simulated) values ($1, $2::bigint, $3::bigint, $4, 'hzl', 5000, true)`, [`dp_sim_vc_${RUN}${k}`, disp.pid, disp.id, b]);
      const neutra = await op(sal, cli, 'appointment', { det: { rubro: 'salud' } });
      const it = (await v1(`insert into items (business_id, module, name, price_cents, sell, status, stock_mode, stock_left) values ($1, 'shop', '{"es":"Arroz","en":"Rice"}', 1000, true, 'live', 'qty', 3) returning id::text`, [b])).id;
      const merc = await op(b, cli, 'market_order', { pago: 'held', det: {} }); await S.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents) values ($1::bigint, $2::bigint, '{"es":"Arroz","en":"Rice"}', 2, 1000, 2000)`, [merc.id, it]);
      ok((await PC.cerrarLoNoAceptado({ negocio: b })) === 0 && (await de(pend)).st === 'pending', 'con el negocio en servicio no se cancela nada');
      await estado(b, 'suspended'); await estado(sal, 'suspended');
      const n = await PC.cerrarLoNoAceptado({ negocio: b }); await PC.cerrarLoNoAceptado({ negocio: sal });
      ok(n === 5, 'se cancelan las cinco sin aceptar', n);
      let x = await de(pend); ok(x.st === 'cancelled' && x.por === 'system' && x.razon === 'ya_no_disponible' && x.pago === 'released' && x.n === 0, 'pendiente: cancelada y su retención suelta', x);
      x = await de(cambio); ok(x.st === 'cancelled' && x.pago === 'released', 'con un cambio propuesto y nunca aceptada: igual', x);
      x = await de(pagado); ok(x.st === 'cancelled' && x.dev === 5000 && x.n === 1 && x.rst === 'done', 'ya cobrada: vuelve entera, una vez', x);
      x = await de(disp); ok(x.st === 'cancelled' && x.n === 0 && x.dev === 0, 'con el cobro en disputa no se devuelve sola', x);
      x = [await de(yaAcep), await de(conf)]; ok(x[0].st === 'change_proposed' && x[1].st === 'confirmed' && x.every((y) => y.n === 0 && y.pago === 'captured'), 'lo aceptado sigue, también con un cambio pendiente', x);
      x = await de(merc); ok(x.st === 'cancelled' && x.pago === 'released' && Number((await v1(`select stock_left as n from items where id = $1::bigint`, [it])).n) === 5, 'el pedido de mercado se cancela, suelta su retención y lo apartado vuelve al estante', x);
      let a = [...await avisos(cli, pend.numero), ...await avisos(cli, cambio.numero), ...await avisos(cli, pagado.numero)]; ok(a.length === 3 && a.every((y) => y.tpl === 'cierre_cliente') && limpio(a) && /50/.test(a[2].body), 'un aviso por cada una, con su dinero y sin el porqué', a);
      a = await avisos(cli, neutra.numero); ok(a.length === 1 && a[0].tpl === 'sal_cierre' && limpio(a) && !`${a[0].title}${a[0].body}`.includes('Casa'), 'salud: neutro, sin el nombre del lugar', a);
      ok((await PC.cerrarLoNoAceptado({ negocio: b })) === 0 && (await avisos(cli, pend.numero)).length === 1 && (await de(pagado)).n === 1, 'otra vez: nada cambia');
      // La base lo cree retenido y Stripe ya lo cobró: vuelve entero, el aviso lo dice y la deuda queda cerrada y contada. Con una devolución de antes ya en camino, no sale otra.
      { const c1 = await op(b, cli, 'appointment', { pago: 'held' }), c2 = await op(b, cli, 'appointment', { pago: 'captured' }); await S.query(`update sim_intents set status = 'succeeded', captured_cents = 5000 where id = (select stripe_payment_intent from payments where id = $1::bigint)`, [c1.pid]);
        await S.query('begin'); const v = await COB.anotarDevolucionPago(S, { paymentId: c2.pid, centavos: 5000, por: 'policy', actorId: null, motivo: 'Antes', idem: `cierre-${c2.pid}`, nadieMira: true }); await S.query('commit');
        await PC.cerrarLoNoAceptado({ negocio: b }); const z1 = await de(c1), l1 = await avisos(cli, c1.numero), d1 = await v1(`select status, told_at is not null as dicho from refund_dues where operation_id = $1::bigint`, [c1.id]);
        ok(z1.st === 'cancelled' && z1.dev === 5000 && z1.n === 1 && z1.rst === 'done' && l1.length === 1 && /50/.test(l1[0].body) && d1.status === 'done' && d1.dicho && !(await v1(`select 1 as x from money_alerts where kind = 'refund_stuck' and subject_id like '%' || $1`, [c1.id])), 'retenida en la base y ya cobrada en Stripe: vuelve sola, con un aviso', { z1, l1, d1 });
        if (v.ok) await COB.ejecutarDevolucionPago(v.id, { nadieMira: true }); await S.query(`update refund_dues set next_at = now(), created_at = created_at - interval '5 minutes' where operation_id = $1::bigint`, [c2.id]); await LA('lib/devolucion-sola').barrerDeudas(c2.numero);
        const z2 = await de(c2); ok(v.ok && z2.st === 'cancelled' && z2.dev === 5000 && z2.n === 1, 'con una devolución de antes ya en camino, no sale otra', { v, z2 }); }
      // Lo que se debe y no se ha pedido cuenta antes de reanudar los pagos.
      { const c3 = await op(b, cli, 'appointment', { pago: 'captured' }), debe = async () => { const c = await A.connect(); try { await c.query('begin'); return await LA('lib/frenar-negocio').porDevolver(c, b); } finally { await c.query('rollback'); c.release(); } }, d0 = await debe();
        await S.query(`insert into refund_dues (operation_id, idem_key, reason, initiated_by) values ($1::bigint, 'cierre-op-' || $1::text, '{"es":"Prueba","en":"Test"}', 'policy')`, [c3.id]); const d1 = await debe();
        ok(d1.n === d0.n + 1 && d1.centavos === d0.centavos + 5000 && d1.clave !== d0.clave, 'lo que se debe y no se ha pedido cuenta', { d0, d1 });
        await S.query(`update refund_dues set created_at = created_at - interval '5 minutes' where operation_id = $1::bigint`, [c3.id]); await LA('lib/devolucion-sola').barrerDeudas(c3.numero); const d2 = await debe();
        ok((await de(c3)).dev === 5000 && d2.n === d0.n && !(await avisos(cli, c3.numero)).length && !(await avisos(DU, c3.numero)).length, 'el barrido la salda y deja el aviso a su motor', { d2, a: await avisos(cli, c3.numero) }); await S.query(`update operations set status = 'cancelled' where id = $1::bigint`, [c3.id]); }
      // Lo que se queda el negocio sale del cobro más viejo: con dos cobros de 50 y 50 que se quedan, se deben 50.
      { const c4 = await op(b, cli, 'appointment', { pago: 'captured' }), debe = async () => { const c = await A.connect(); try { await c.query('begin'); return await LA('lib/frenar-negocio').porDevolver(c, b); } finally { await c.query('rollback'); c.release(); } }, d0 = await debe();
        await S.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, stripe_payment_intent, amount_cents, status, held_at, captured_at, simulated, payment_method, seq) select operation_id, user_id, business_id, city_id, kind, stripe_payment_intent || 'b', amount_cents, status, held_at, captured_at, true, payment_method, coalesce(seq, 1) + 1 from payments where id = $1::bigint`, [c4.pid]);
        await S.query(`insert into refund_dues (operation_id, idem_key, keep_cents, reason, initiated_by) values ($1::bigint, 'prueba-' || $1::text, 5000, '{"es":"Prueba","en":"Test"}', 'policy')`, [c4.id]); const d1 = await debe();
        ok(d1.n === d0.n + 1 && d1.centavos === d0.centavos + 5000, 'lo que se queda el negocio se resta una sola vez', { d0, d1 });
        await S.query(`update refund_dues set status = 'done', done_at = now(), told_at = now() where operation_id = $1::bigint`, [c4.id]); await S.query(`update operations set status = 'cancelled' where id = $1::bigint`, [c4.id]); }
      // El proceso se cortó antes del aviso: el barrido lo manda, una vez.
      await S.query(`delete from notif_once where key like $1`, [`cierre:${pend.id}:%`]); await q(`update notifications set ref_id = 'x' where user_id = $1::uuid and ref_id = $2`, [cli, pend.numero]); await q(`update operations set cancelled_at = now() - interval '5 minutes' where id = $1::bigint`, [pend.id]);
      await PC.barrerCierres(); await PC.barrerCierres(); ok((await avisos(cli, pend.numero)).length === 1, 'el aviso que no salió sale en el barrido, una vez');
      // El negocio volvió antes de que el barrido repitiera el aviso: ya no sale.
      await S.query(`delete from notif_once where key like $1`, [`cierre:${pend.id}:%`]); await q(`update notifications set ref_id = 'y' where user_id = $1::uuid and ref_id = $2`, [cli, pend.numero]); await estado(b, 'active'); await PC.barrerCierres(); ok(!(await avisos(cli, pend.numero)).length && !(await avisos(DU, pend.numero)).length, 'si el negocio ya volvió, el barrido no repite el aviso');
      await S.query(`update refund_dues set told_at = null, created_at = now() - interval '6 minutes' where operation_id = $1::bigint`, [pend.id]); await PC.barrerCierres(); await PC.barrerCierres(); { const av = await avisos(cli, pend.numero); ok(av.length === 1 && av[0].tpl === 'dev_sola' && limpio(av) && !(await avisos(DU, pend.numero)).length, 'si volvió y nadie le había dicho nada, quien pagó sabe qué pasó con su dinero, una vez', av); } await estado(b, 'suspended');
      // «No llegó» con el negocio ido: no hay botón que conteste «Todavía no»; si se toca en una pantalla vieja, sale como cancelar.
      { const nl = await op(b, cli, 'appointment', { st: 'confirmed', acepto: true, pago: 'captured', cuando: '-6 hours', det: { rubro: 'hogar', dom: true } }), CS = LA('lib/citas-salidas'), ps = { status: 'confirmed', detail: null, det: { rubro: 'hogar' }, mins_to: -400, cxh: 24, fin: 300, nl_min: 30, nl_h: '1:00 PM', dep: 5000, pay: 'captured', amount: 5000, refunded: 0 };
        ok(CS.noLlegoVista({ ...ps, ido: true }) === null && CS.noLlegoVista({ ...ps, ido: false }).puede && CS.alCancelar({ ...ps, ido: true }).vuelve === 5000, '«No llegó» no se ofrece con el negocio ido, y cancelar devuelve todo');
        const r = await CF.citaCliente(cli, nl.numero, 'nollego'); x = await de(nl); ok(r.ok && x.st === 'cancelled' && x.dev === 5000 && x.n === 1, 'y si se toca igual, vuelve todo', { r, x }); }
      // Cada tipo que espera a que lo acepten se cierra con el papel de la app (lo que ocupa cada uno, de verdad, lo mira vivo-motores).
      { const mal = []; for (const k of Object.keys(PC.CIERRE).filter((y) => PC.CIERRE[y] && y !== 'order')) { const o = await op(b, cli, k, {}); let e = null; const h = await PC.cerrarUna(o.id).catch((y) => { e = y.message; return false; }); const z = await de(o); if (!h || z.st !== 'cancelled' || (await avisos(cli, o.numero)).length !== 1) mal.push({ k, h, e, z }); }
        ok(!mal.length, 'cada tipo que espera a que lo acepten se cierra y avisa', mal); }
      // El cupón del negocio que usó en un pedido sin aceptar vuelve, como en un rechazo.
      { const post = (await S.query(`insert into business_posts (business_id, city_id, kind, title, status, audience, coupon_code, coupon_off_cents, coupon_min_cents, coupon_uses, ends_at) values ($1, 'hzl', 'cupon', 'Cupón de prueba', 'live', 'fol', 'VIVO2024', 500, 1000, 5, now() + interval '5 days') returning id::text`, [b])).rows[0].id, ped = await op(b, cli, 'order');
        await S.query(`update operations set coupon_post_id = $2::bigint, discount_cents = 500 where id = $1::bigint`, [ped.id, post]); await S.query(`insert into follower_coupon_uses (post_id, business_id, city_id, user_id, operation_id, code, off_cents) values ($1::bigint, $2, 'hzl', $3::uuid, $4::bigint, 'VIVO2024', 500)`, [post, b, cli, ped.id]);
        await PC.cerrarUna(ped.id); ok((await de(ped)).st === 'cancelled' && (await v1(`select status from follower_coupon_uses where operation_id = $1::bigint`, [ped.id])).status === 'devuelto', 'el cupón que usó vuelve'); }
      const F = await LA('lib/citas-flujo').citaCliente(cli, conf.numero, 'cancelar', undefined, 'user', 0); x = await de(conf); ok(F.ok && x.st === 'cancelled' && x.dev === 5000, 'y lo aceptado se puede cancelar y vuelve entero', { F, x });
      // La persona pide borrar su cuenta.
      const vb = await negocio(DU), u = await persona('Pablo'), p1 = await op(vb, u, 'appointment', { pago: 'held' }), p2 = await op(vb, u, 'appointment', { st: 'confirmed', acepto: true, pago: 'captured' }), otro = await op(vb, cli, 'appointment', { pago: 'held' });
      await borrar(u, true); await PC.cerrarLoNoAceptado({ persona: u }); x = [await de(p1), await de(p2), await de(otro)];
      ok(x[0].st === 'cancelled' && x[0].pago === 'released' && x[1].st === 'confirmed' && x[1].n === 0 && x[2].st === 'pending', 'borrado pedido: lo suyo sin aceptar se cancela; lo aceptado y lo de los demás siguen', x);
      a = await avisos(DU, p1.numero); ok(a.length === 1 && a[0].tpl === 'biz_cierre' && limpio(a) && !(await avisos(u, p1.numero)).length, 'el negocio recibe un aviso que no dice por qué', a);
      await borrar(u, false); await PC.cerrarLoNoAceptado({ persona: u }); ok((await de(p1)).st === 'cancelled', 'si cancela el borrado, lo cancelado no revive');
      // Con su código, por la función de la pantalla.
      { const w = await persona('Wanda'), t = (await v1(`select phone from users where id = $1::uuid`, [w])).phone, pw = await op(vb, w, 'appointment', { pago: 'held' }), PF = LA('lib/perfil'), cod = await PF.codigoBorrar({ id: w, phone: t }), r = cod.codigoPrueba ? await PF.borrarCuenta({ id: w, phone: t }, cod.codigoPrueba, 'uso') : cod; x = await de(pw);
        ok(r.ok && x.st === 'cancelled' && x.pago === 'released', 'la persona pide el borrado con su código: lo suyo sin aceptar se cancela en la misma llamada', { r, x }); }
      const vd = await persona('Vero'), suyo = await negocio(vd), pe = await op(suyo, cli, 'appointment', { pago: 'held' }); await borrar(vd, true); await PC.cerrarLoNoAceptado({ persona: vd }); ok((await de(pe)).st === 'cancelled', 'el dueño único que se va: lo de sus clientes sin aceptar también');
      // Evento privado con depósito, de un negocio que se fue: tarde o a tiempo, vuelve entero.
      const ev = await op(b, cli, 'private_event', { st: 'confirmed', acepto: true, pago: 'captured', cuando: '1 hour', det: { k: 'evp' } }); await S.query(`update operations set deposit_cents = 5000 where id = $1::bigint`, [ev.id]);
      const E = await LA('lib/evento-privado').cancelarEvp(cli, ev.numero, 0); x = await de(ev); ok(E.ok && x.dev === 5000 && !E.perdio, 'evento privado: el depósito vuelve entero aunque falte una hora', { E, x });
    }
    await q(`update feature_flags set enabled = $1 where key = 'operaciones.partes_vivas'`, [antes]);

    // Un plan con su mes cobrado y la visita pagada, puesta donde se diga.
    const plan = async (b, u, { visita = '-3 hours', dt = null, st = 'confirmed' } = {}) => {
      const p = await op(b, u, 'plan', { det: { svc: 'Plan casa', casa: { dir: '100 W Broad St', tenure: 'dueno' } }, st: 'confirmed', acepto: true, pago: 'captured', monto: 14900, cuando: visita });
      await S.query(`update payments set captured_at = now() - interval '2 days' where id = $1::bigint`, [p.pid]);
      const it = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Plan casa","en":"Home plan"}', 14900, 'plan', '{"fr":"mes"}', true, 'live') returning id::text`, [b])).id;
      const sub = (await S.query(`insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, charge_day, first_visit_on, next_visit_on, next_charge_on, payment_method, charges_ok, status)
        values ($1::bigint, $2, $3::uuid, 'hzl', $4::bigint, 14900, 1, 2, 540, 1, current_date, (now() + $5::interval)::date, current_date + 28, 'pm_sim_visa_4242', 1, 'active') returning id::text`, [p.id, b, u, it, visita])).rows[0].id;
      const v = await op(b, u, 'appointment', { st, acepto: true, cuando: visita, monto: 0, dt, det: { rubro: 'hogar', dom: true, plan: p.numero, svcId: it, svc: { es: 'Plan casa', en: 'Home plan' } } });
      return { ...p, sub, v, fila: () => v1(`select status as st, pause_reason as razon, paused_until as hasta, next_visit_on::text as visita, next_charge_on::text as cobro from plan_subscriptions where id = $1::bigint`, [sub]) };
    };
    const vence = (v) => q(`update operations set details = details || jsonb_build_object('sinMarcar', now() - interval '49 hours') where id = $1::bigint`, [v.id]);

    console.log('3 · El plan que pausó la persona');
    {
      const b = await negocio(DU), u = await persona('Paula'), p = await plan(b, u, { visita: '5 days' });
      await q(`update plan_subscriptions set status = 'paused', paused_until = current_date - 1 where id = $1::bigint`, [p.sub]);
      await borrar(u, true); await PC.cerrarLoNoAceptado({ persona: u }); let f = await p.fila(); ok(f.st === 'paused' && f.razon === 'cuenta' && !f.hasta, 'pausado por la persona y pide borrar su cuenta: espera a «Reanudar», sin fecha', f);
      await borrar(u, false); await PL.barrerPlanes({ numero: p.numero }); f = await p.fila(); ok(f.st === 'paused' && f.razon === 'cuenta', 'cancela el borrado: no sigue solo', f);
      const p2 = await plan(b, cli, { visita: '5 days' }); await q(`update plan_subscriptions set status = 'paused' where id = $1::bigint`, [p2.sub]);
      await estado(b, 'suspended'); await PL.barrerPlanes({ numero: p2.numero }); f = await p2.fila(); ok(f.st === 'paused' && !f.razon, 'pausado por la persona y el negocio se va: la pausa sigue siendo suya', f);
      await estado(b, 'active'); await PL.barrerPlanes({ numero: p2.numero }); f = await p2.fila(); ok(f.st === 'paused', 'el negocio vuelve: no se reanuda solo', f);
      const u3 = await persona('Petra'), p3 = await plan(b, u3, { visita: '5 days' }); await estado(b, 'suspended'); await PL.barrerPlanes({ numero: p3.numero }); ok((await p3.fila()).razon === 'negocio', 'en pausa por el negocio');
      await borrar(u3, true); await PC.cerrarLoNoAceptado({ persona: u3 }); await borrar(u3, false); await estado(b, 'active'); await PL.barrerPlanes({ numero: p3.numero }); f = await p3.fila(); ok(f.st === 'paused' && f.razon === 'cuenta', 'pausado por el negocio, borrado pedido y cancelado: tampoco sigue solo', f);
    }

    console.log('4 · La visita pagada que nadie marcó');
    {
      const b = await negocio(DU), nuevo = async (o) => { const u = await persona('Pia'); return { u, ...await plan(b, u, o) }; };
      const p = await nuevo(), viva = await nuevo(), hecha = await nuevo({ st: 'done', dt: 'done' }), empezo = await nuevo({ dt: 'road' }), lista = await nuevo({ dt: 'ready' }), dis = await nuevo(), fut = await nuevo({ visita: '2 days' });
      ok((await PL.visitaSinMarcar(viva.v.id)) === 'nada' && !(await avisos(DU, viva.v.numero)).length, 'con el negocio en servicio: nada');
      await q(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, simulated) values ($1, $2::bigint, $3::bigint, $4, 'hzl', 14900, true)`, [`dp_sim_eb_${RUN}`, dis.pid, dis.id, b]);
      await estado(b, 'suspended'); await PL.barrerVisitasSinDar(); await PL.barrerVisitasSinDar();
      let a = await avisos(DU, p.v.numero, 'biz_plan_sin_marcar'); ok(a.length === 1 && /48/.test(a[0].body) && a[0].href.includes(`cita:${p.v.numero}`), 'pasa su hora: el negocio recibe un aviso, con el plazo y el enlace', a);
      ok((await de(p)).n === 0 && (await de(p.v)).st === 'confirmed', 'dentro del plazo no vuelve nada');
      ok(!(await avisos(DU, fut.v.numero)).length && !(await avisos(DU, hecha.v.numero)).length, 'de una que no ha llegado o ya se hizo no se avisa');
      for (const x of [p, hecha, empezo, lista, dis, fut]) await vence(x.v);
      await PL.barrerVisitasSinDar(); let x = await de(p), v = await de(p.v);
      ok(x.dev === 14900 && x.n === 1 && x.rst === 'done' && v.st === 'cancelled' && v.razon === 'plan_no_dada', 'pasado el plazo: vuelve entero lo de ese mes y la visita se cierra', { x, v });
      a = await avisos(p.u, p.v.numero, 'plan_visita_dev'); const a2 = await avisos(DU, p.v.numero, 'biz_plan_visita_dev'); ok(a.length === 1 && /149/.test(a[0].body) && a2.length === 1 && limpio(a), 'con aviso a los dos', { a, a2 });
      await PL.barrerVisitasSinDar(); ok((await de(p)).n === 1 && (await avisos(p.u, p.v.numero, 'plan_visita_dev')).length === 1, 'otra vuelta: ni se devuelve ni se avisa de nuevo');
      const al = async (y) => !!(await v1(`select 1 as x from money_alerts where kind = 'refund_stuck' and subject_id = $1`, [`plan-visita:${y.sub}:${y.pid}`]));
      ok((await de(empezo)).n === 0 && (await de(empezo.v)).st === 'confirmed' && await al(empezo), 'si empezó: no vuelve sola, decide el equipo');
      ok((await de(dis)).n === 0 && await al(dis), 'con el cobro en disputa: no vuelve sola, decide el equipo');
      ok((await de(hecha)).n === 0 && (await de(lista)).n === 0 && (await de(fut)).n === 0 && !(await al(hecha)) && !(await al(lista)), 'hecha, lista o por venir: nada');
      const marca = async (y) => (await v1(`select details ? 'sinMarcar' as m, details->>'sinMarcarFin' as f from operations where id = $1::bigint`, [y.v.id]));
      ok((await marca(empezo)).f === 'equipo' && (await marca(dis)).f === 'equipo', 'lo que ya decide el equipo queda dicho y sale del barrido', [await marca(empezo), await marca(dis)]);
      { const vistas = [], q0 = A.query; A.query = function (t, ...z) { if (typeof t === 'string' && t.includes('with ido as materialized') && t.includes("'sinMarcar")) return q0.call(this, t, ...z).then((y) => { vistas.push(...y.rows.map((w) => w.numero)); return y; }); return q0.call(this, t, ...z); };
        try { await PL.barrerVisitasSinDar(); } finally { delete A.query; } ok(![empezo, dis, p].some((y) => vistas.includes(y.v.numero)), 'la vuelta siguiente ya no las mira', vistas.slice(0, 10)); }
      const r = await PL.planCliente(p.u, p.numero, 'cancelar'); ok(r.ok && (await de(p)).n === 1, 'cancelar después no devuelve otra vez', r);
      // Una visita con «No había nadie» que ya se repuso no cuenta como dada: manda la que la repone.
      const rep = async (det) => { const w = await nuevo({ st: 'done', dt: 'noshow', visita: '-6 days' });
        const w2 = await op(b, w.u, 'appointment', { st: 'confirmed', acepto: true, cuando: '-2 days', monto: 0, det: { rubro: 'hogar', dom: true, plan: w.numero, repone: w.v.numero, svc: { es: 'Plan casa', en: 'Home plan' } } });
        await S.query(`update payments set captured_at = now() - interval '8 days' where id = $1::bigint`, [w.pid]); await S.query(`update operations set details = details || $2::jsonb where id = $1::bigint`, [w.v.id, J(det(w2.numero))]);
        await PL.visitaSinMarcar(w2.id); await vence(w2); const que = await PL.visitaSinMarcar(w2.id); return { que, x: await de(w), v: await de(w2) }; };
      const r1 = await rep((n) => ({ repuesta: n, repuestaPor: 'nadie' })), r2 = await rep(() => ({ cuenta: true }));
      ok(r1.que === 'devuelta' && r1.x.dev === 14900 && r1.x.n === 1 && r1.v.st === 'cancelled', '«No había nadie» ya repuesta y la nueva sin dar: vuelve entero lo de ese mes, una vez', r1);
      ok(r2.que === 'nada' && r2.x.n === 0, '«No había nadie» que cuenta como dada: no vuelve nada', r2);
      // El negocio vuelve: el mes devuelto no deja una visita gratis.
      const g = await nuevo(); await q(`update plan_subscriptions set next_charge_on = current_date + 400 where id = $1::bigint`, [g.sub]); await PL.barrerVisitasSinDar(); await vence(g.v); await PL.barrerVisitasSinDar(); await PL.barrerPlanes({ numero: g.numero }); await estado(b, 'active'); await PL.barrerPlanes({ numero: g.numero });
      const f = await g.fila(); ok((await de(g)).dev === 14900 && f.st === 'active' && f.cobro === f.visita, 'el negocio vuelve: la próxima visita se cobra su día', f);
      // Dos meses cobrados: vuelve el de la visita que nadie marcó, y el siguiente sigue pagado.
      // La segunda cae donde dice la regla del plan (el segundo lunes), como la pone el servidor: a ocho días o más.
      const dias = (await v1(`select min(d.x - current_date)::int as n from (select g::date as x from generate_series(current_date + 8, current_date + 45, interval '1 day') g) d where extract(isodow from d.x) = 1 and extract(day from d.x) between 8 and 14`)).n;
      for (const vuelve of [true, false]) {
        await estado(b, 'active'); const d = await nuevo({ visita: '-3 days' }); await S.query(`update payments set captured_at = now() - interval '30 days' where id = $1::bigint`, [d.pid]);
        const pi = `pi_sim_${randomBytes(9).toString('hex')}`; await S.query(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ($1, 14900, 'acct_sim_' || $2, 'succeeded', 14900, 'visa-4242')`, [pi, b]);
        const p2 = (await S.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, stripe_payment_intent, amount_cents, status, held_at, captured_at, simulated, payment_method, seq) values ($1::bigint, $2::uuid, $3, 'hzl', 'plan', $4, 14900, 'captured', now(), now() - interval '1 day', true, 'pm_sim_visa_4242', 2) returning id::text`, [d.id, d.u, b, pi])).rows[0].id;
        const v2 = await op(b, d.u, 'appointment', { st: 'confirmed', acepto: true, cuando: `${dias} days`, monto: 0, det: { rubro: 'hogar', dom: true, plan: d.numero, svc: { es: 'Plan casa', en: 'Home plan' } } });
        await S.query(`update plan_subscriptions set charges_ok = 2, next_visit_on = current_date + $2::int, next_charge_on = current_date + $2::int + 2 where id = $1::bigint`, [d.sub, dias]);
        const total = async () => (await v1(`select coalesce(sum(refunded_cents), 0)::int as dev, count(*)::int as cobros from payments where operation_id = $1::bigint`, [d.id])), f0 = await d.fila();
        await estado(b, 'suspended'); await PL.barrerPlanes({ numero: d.numero }); await vence(d.v); await PL.barrerVisitasSinDar(); let t = await total(), f1 = await d.fila();
        ok(t.dev === 14900 && f1.cobro === f0.cobro && f1.st === 'paused' && (await de(v2)).st === 'confirmed', 'dos meses cobrados: vuelve solo el de la visita sin marcar y el próximo cobro no se adelanta', { t, f0, f1 });
        if (vuelve) { await estado(b, 'active'); await PL.barrerPlanes({ numero: d.numero }); await PL.barrerPlanes({ numero: d.numero }); t = await total(); f1 = await d.fila(); ok(t.cobros === 2 && t.dev === 14900 && f1.st === 'active' && f1.cobro === f0.cobro && f1.visita === f0.visita && (await de(v2)).st === 'confirmed', 'el negocio vuelve: el mes ya pagado se da y no se cobra otra vez (queda pagado uno: $149)', { t, f0, f1 }); }
        else { await S.query(`update operations set scheduled_at = now() - interval '3 hours' where id = $1::bigint`, [v2.id]); await vence(v2); await PL.barrerVisitasSinDar(); t = await total(); ok(t.dev === 29800 && t.cobros === 2 && (await v1(`select refunded_cents::int as n from payments where id = $1::bigint`, [p2])).n === 14900, 'el negocio no vuelve: pasa la segunda y vuelve la suya ($298 en total)', t); }
      }
      // Vuelve a dar servicio y se va otra vez: el plazo empieza de nuevo, con su aviso.
      { const w = await nuevo(); await estado(b, 'suspended'); await PL.visitaSinMarcar(w.v.id); await vence(w.v); await estado(b, 'active'); await PL.barrerVisitasSinDar(); const m0 = await marca(w); await estado(b, 'suspended'); const e = await PL.visitaSinMarcar(w.v.id);
        ok(!m0.m && e === 'espera' && (await de(w)).n === 0 && (await avisos(DU, w.v.numero, 'biz_plan_sin_marcar')).length === 2, 'el negocio vuelve y se va otra vez: 48 h nuevas y otro aviso', { m0, e }); await estado(b, 'active'); }
      // El plazo sale de Configuración.
      const c0 = await v1(`select value from platform_config where key = 'plan_sinhecha_h'`); await q(`insert into platform_config (key, value) values ('plan_sinhecha_h', '72') on conflict (key) do update set value = '72'`);
      try { const h = await nuevo(); await estado(b, 'suspended'); await vence(h.v); ok((await PL.visitaSinMarcar(h.v.id)) === 'espera' && (await de(h)).n === 0, 'con 72 h en Configuración, a las 49 todavía no'); }
      finally { if (c0) await q(`update platform_config set value = $1 where key = 'plan_sinhecha_h'`, [c0.value]); else await q(`delete from platform_config where key = 'plan_sinhecha_h'`); }
    }

    console.log('5 · A la vez');
    {
      const b = await negocio(DU); let mal = [], gana = { acepta: 0, cancela: 0 };
      await S.query(`insert into business_hours (business_id, weekday, open, ranges, module) select $1, d, true, '[["00:00","00:00"]]'::jsonb, '' from generate_series(0, 6) d on conflict do nothing`, [b]); // CIT-3: sin abrir a esa hora no se acepta
      const cuando = (await v1(`select case when extract(hour from now() at time zone 'America/New_York') >= 22 then '70 hours' else '3 days' end as c`)).c; // de noche, su hora entera cabe antes de la medianoche: aceptar mira el horario de ese día
      for (let i = 0; i < 12; i++) {
        await estado(b, 'active'); const o = await op(b, cli, 'appointment', { pago: 'held', cuando }); await estado(b, 'suspended');
        const par = [() => PCB.cerrarUna(o.id), () => CF.citaPaso(b, o.numero, 'confirmar', DU).catch((e) => ({ ok: false, e: e.message }))]; 
        if (i === 0) for (const f of par) await f(); else if (i === 11) for (const f of [...par].reverse()) await f(); // la primera y la última, en orden: así siempre se ven los dos resultados
        else await Promise.all([new Promise((s) => setTimeout(s, i * 5)).then(par[0]), par[1]()]); // y entre medio el cierre sale cada vez un poco más tarde
        const x = await de(o); if (x.st === 'confirmed' && x.pago === 'captured') gana.acepta++; else if (x.st === 'cancelled' && x.pago === 'released' && !x.n) gana.cancela++; else mal.push(x);
      }
      ok(!mal.length && gana.acepta && gana.cancela, `cancelar y aceptar a la vez, 12 veces: siempre una de las dos, entera (${gana.acepta} aceptadas, ${gana.cancela} canceladas)`, mal);
      const o = await op(b, cli, 'appointment', { pago: 'captured' }); const dos = await Promise.all([PC.cerrarUna(o.id), PCB.cerrarUna(o.id)]); ok(dos.filter(Boolean).length === 1 && (await de(o)).n === 1 && (await avisos(cli, o.numero)).length === 1, 'dos barridos sobre lo mismo: una cancelación, una devolución, un aviso', dos);

      mal = [];
      for (let i = 0; i < 6; i++) { const u = await persona('Rita'), p = await plan(b, u); await vence(p.v); const r = await Promise.all([PL.visitaSinMarcar(p.v.id), PLB.visitaSinMarcar(p.v.id)]); const x = await de(p); if (r.filter((y) => y === 'devuelta').length !== 1 || x.n !== 1 || x.dev !== 14900 || (await avisos(u, p.v.numero, 'plan_visita_dev')).length !== 1) mal.push({ r, x }); }
      ok(!mal.length, 'la visita sin marcar, dos barridos a la vez, 6 veces: una devolución y un aviso', mal);
      mal = []; gana = { empieza: 0, vuelve: 0 };
      for (let i = 0; i < 10; i++) { const u = await persona('Rosa'), p = await plan(b, u); await vence(p.v); const par = [() => PLB.visitaSinMarcar(p.v.id), () => CF.citaPaso(b, p.v.numero, 'sehizo', DU)]; /* pasado el tope de llegada ya no vale «Voy en camino»: el negocio dice «Sí, se hizo» */ 
        const r = i === 0 ? [await par[0](), await par[1]()] : i === 9 ? [await par[1](), await par[0]()] : await Promise.all([new Promise((s) => setTimeout(s, i * 5)).then(par[0]), par[1]()]), x = await de(p), v = await de(p.v);
        if (v.st === 'confirmed' && v.dt === 'ready' && x.n === 0) gana.empieza++; else if (v.st === 'cancelled' && x.n === 1 && x.dev === 14900) gana.vuelve++; else mal.push({ r, x, v }); }
      ok(!mal.length && gana.empieza && gana.vuelve, `el barrido y el negocio que dice «Sí, se hizo» a la vez, 10 veces: o se hizo o vuelve, nunca las dos (${gana.empieza} hechas, ${gana.vuelve} devueltas)`, mal);
      mal = [];
      for (let i = 0; i < 6; i++) { const u = await persona('Raúl'), p = await plan(b, u); await vence(p.v); const r = await Promise.all([PLB.visitaSinMarcar(p.v.id), PL.planCliente(u, p.numero, 'cancelar').catch((e) => ({ ok: false, e: e.message }))]); const x = await de(p); if (x.n > 1 || x.dev > 14900 || r[1].e || !r[1].ok) mal.push({ r, x }); }
      ok(!mal.length, 'el barrido y quien cancela su plan a la vez, 6 veces: nunca dos devoluciones ni un candado cruzado', mal);
      mal = [];
      for (let i = 0; i < 6; i++) { const u = await persona('Raisa'), p = await plan(b, u); await vence(p.v); const r = await Promise.all([PLB.visitaSinMarcar(p.v.id).catch((e) => e.message), CF.citaCliente(u, p.v.numero, 'cancelar').catch((e) => ({ ok: false, e: e.message }))]), x = await de(p); if (x.n > 1 || x.dev > 14900 || r[1].e || !['devuelta', 'nada'].includes(r[0]) || (r[0] === 'devuelta') !== (x.dev === 14900)) mal.push({ r, x }); }
      ok(!mal.length, 'el barrido y quien cancela esa visita a la vez, 6 veces: una sola devolución como mucho y ningún candado cruzado', mal);
      // El orden de todos: la visita, el plan y después el cobro. Con el plan tomado por otro, el barrido espera sin haber tomado el cobro.
      { const u = await persona('Rufo'), p = await plan(b, u); await vence(p.v); const T = await O.connect(); let libre = false, r = null;
        try { await T.query('begin'); await T.query(`select 1 from plan_subscriptions where id = $1::bigint for update`, [p.sub]); const va = PLB.visitaSinMarcar(p.v.id).catch((e) => e.message);
          for (let i = 0; i < 100 && !(await v1(`select 1 as x from pg_locks l join pg_stat_activity a on a.pid = l.pid where not l.granted and a.usename = 'tolatino_app' and a.query like '%plan_subscriptions s%for update of s%'`)); i++) await new Promise((s) => setTimeout(s, 50));
          libre = await T.query(`select 1 from payments where id = $1::bigint for update nowait`, [p.pid]).then(() => true, () => false); await T.query(libre ? 'commit' : 'rollback'); r = await va;
        } finally { T.release(); } ok(libre && r === 'devuelta' && (await de(p)).n === 1, 'el barrido toma el plan antes que el cobro, como el cobro del mes y la tarjeta: no se cruzan', { libre, r }); }
      // 24 dic · Si aun así se cruza con una devolución, la base corta a una: la cortada no deja nada a medias y se repite sola. Se fuerza con quien tiene el cobro y pide la visita.
      for (const cae of ['el barrido', 'la otra']) { const u = await persona('Remo'), p = await plan(b, u); await vence(p.v); const T = await O.connect(); let r = null, otra = null;
        try { await T.query('begin'); await T.query(`set local deadlock_timeout = '${cae === 'la otra' ? '50ms' : '20s'}'`); await T.query(`select 1 from payments where id = $1::bigint for update`, [p.pid]); const va = PLB.visitaSinMarcar(p.v.id).catch((e) => e.code);
          for (let i = 0; i < 100 && !(await v1(`select 1 as x from pg_locks l join pg_stat_activity a on a.pid = l.pid where not l.granted and a.usename = 'tolatino_app' and a.query like '%from payments where id = %for update%'`)); i++) await new Promise((s) => setTimeout(s, 10));
          otra = await T.query(`select 1 from operations where id = $1::bigint for update`, [p.v.id]).then(() => 'pasó', (e) => e.code); await T.query('rollback'); r = await va;
        } finally { T.release(); }
        const x = await de(p), v = await de(p.v); ok(cae === 'el barrido' ? r === '40P01' && otra === 'pasó' && x.n === 0 && v.st === 'confirmed' : r === 'devuelta' && otra === '40P01' && x.n === 1, `se cruzan y la base corta a ${cae}: ${cae === 'el barrido' ? 'no queda nada a medias' : 'el barrido termina'}`, { r, otra, x, v });
        await PL.barrerVisitasSinDar(); await PL.barrerVisitasSinDar(); const y = await de(p); ok(y.n === 1 && y.dev === 14900 && y.rst === 'done' && (await de(p.v)).st === 'cancelled' && (await avisos(u, p.v.numero, 'plan_visita_dev')).length === 1, '… la vuelta siguiente lo deja en una devolución, entera, y un aviso', y); }
      // Y con las devoluciones de verdad de ese mismo cobro: una parte del equipo, su cierre y el aviso del banco, a la vez que el barrido.
      { const ST = LA('lib/stripe-eventos'); mal = [];
        for (let i = 0; i < 8; i++) { const u = await persona('Rino'), p = await plan(b, u); await vence(p.v); const pi = (await v1(`select stripe_payment_intent as pi from payments where id = $1::bigint`, [p.pid])).pi, espera = (ms) => new Promise((s) => setTimeout(s, ms));
          const r = await Promise.allSettled([espera(i * 4).then(() => PLB.visitaSinMarcar(p.v.id)), COB.devolverPago({ paymentId: p.pid, centavos: 5000, por: 'admin', actorId: null, motivo: 'Una parte', idem: `parte-${RUN}-${p.pid}` }),
            espera(i * 6).then(async () => ST.aplicar({ id: `evt_vc_${RUN}_${p.pid}`, type: 'charge.refunded', data: { object: { payment_intent: pi, amount_refunded: (await v1(`select refunded_cents::int as n from sim_intents where id = $1`, [pi]))?.n ?? 0 } } }))]);
          await PL.barrerVisitasSinDar(); await PL.barrerVisitasSinDar(); const x = await de(p), real = (await v1(`select refunded_cents::int as n from sim_intents where id = $1`, [pi]))?.n;
          if (r.some((y) => y.status === 'rejected') || x.dev !== real || real > 14900 || (real < 14900 && !(await v1(`select 1 as x from money_alerts where kind = 'refund_stuck' and subject_id = $1`, [`plan-visita:${p.sub}:${p.pid}`])))) mal.push({ r: r.map((y) => y.reason?.message ?? y.value), x, real }); }
        ok(!mal.length, 'el barrido, una parte que devuelve el equipo y el aviso del banco a la vez, 8 veces: nadie se cae, nunca más de lo cobrado, y lo que falte lo decide el equipo', mal); }
    }
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally {
    if (antes !== null) await q(`update feature_flags set enabled = $1 where key = 'operaciones.partes_vivas'`, [antes]).catch(() => undefined);
    if (S) {
      await S.query(`update operations set status = 'cancelled', cancelled_at = coalesce(cancelled_at, now()) where business_id = any($1::text[]) and status not in ('done', 'cancelled')`, [negocios]).catch((e) => console.log(e.message));
      await S.query(`update plan_subscriptions set status = 'cancelled' where business_id = any($1::text[])`, [negocios]).catch(() => undefined); await S.query(`update businesses set status = 'hidden' where id = any($1::text[])`, [negocios]).catch(() => undefined);
      await S.query(`update money_alerts set status = 'resolved' where business_id = any($1::text[])`, [negocios]).catch(() => undefined); await S.query(`update users set delete_at = null where id = any($1::uuid[])`, [personas]).catch(() => undefined);
      await S.query('set session_replication_role = origin').catch(() => undefined); S.release();
    }
    await A.end(); await B.end(); await O.end();
  }
  console.log(`\n${fallas ? '✗' : '✓'} vivo-cierre: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
