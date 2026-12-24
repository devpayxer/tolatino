// 24 dic (Seguridad · S-100) · Lo que se anota retenido es lo que el banco autorizó: ni otro monto, ni otra pregunta, ni dos retenciones del mismo pago.
//   1 · El estimado y «Algo más», con las acciones reales del cliente y el simulador.   2 · La pasarela: la misma llave con otro monto, y capturar de más (simulador y Stripe de mentira).
// Uso: node pruebas/e2e/monto-autorizado.cjs
const crypto = require('crypto');
const ENT = require('../lib/entorno.cjs'), { Pool } = require(require.resolve('pg', { paths: [require('path').join(ENT.RAIZ, 'apps', 'web')] }));
const { panelAcciones } = require('../lib/panel-acciones.cjs'), { cargar } = require('../lib/ts-servidor.cjs'), { tarjeta } = require('../lib/negocio-nuevo.cjs');
let checks = 0, fallas = 0;
const ok = (c, m) => { checks++; if (!c) fallas++; console.log(`  ${c ? '✓' : '✗'} ${m}`); return !!c; };
const igual = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a) === JSON.stringify(b) ? m : `${m} → ${JSON.stringify(a)} y se esperaba ${JSON.stringify(b)}`);
class ErrorStripe extends Error { constructor(tipo, codigo, estado) { super(codigo ?? tipo); Object.assign(this, { tipo, codigo, rechazo: null, estado, intento: null }); } }
(async () => {
  // La app, con su rol de verdad (tolatino_app: la base le exige decir quién pide); lo que prepara la prueba, por su propia conexión.
  process.env.PGOPTIONS = '-c role=tolatino_app'; const P = panelAcciones(), rol = (await P.q1('select current_user as u')).u; ok(rol === 'tolatino_app', `la app corre con su rol (${rol})`);
  const db = new Pool({ connectionString: ENT.DBURL, max: 4, options: '-c timezone=UTC' }), q1 = async (s, v = []) => (await db.query(s, v)).rows[0], C = P.accion('app/(app)/cita/[num]/acciones'), PA = P.accion('lib/pagos/pasarela').pasarela, V = P.accion('lib/pagos/verificacion');
  const citas = [], negocios = [];
  try {
    const cli = await P.persona('Ana'), due = await P.persona('Dueña'), n = await P.negocio('NEG-HOGAR', due, 'Oficio S100'); negocios.push(n.id);
    await db.query(`update businesses set modules_on = array['citas', 'svc'] where id = $1`, [n.id]);
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, '[]'::jsonb, '7788', true)`, [n.id]);
    await db.query(`insert into delivery_settings (business_id, pay_card) values ($1, true) on conflict (business_id) do update set pay_card = true`, [n.id]);
    const tel = (await q1(`select phone as t from users where id = $1`, [cli])).t.replace('+1', ''), PM = Object.fromEntries(['4242', '3184', '0002'].map((l4) => [l4, tarjeta(tel, l4)]));
    await P.sesion(cli);
    const cita = async (lineas) => {
      const x = await q1(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
        values ('C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', $1, $2, $3, 'confirmed', 'est', now() - interval '1 hour', 60, $4::jsonb, 0, 0, 0, 'local', now(), now(), gen_random_uuid(), true) returning id::text, number as num`,
        [n.id, cli, n.miembro, JSON.stringify({ rubro: 'hogar', k: 'visita', svc: { es: 'S100', en: 'S100' }, casa: { dir: '112 W Oak St, 18201', tenure: 'dueno' }, win: 1200 })]);
      citas.push(x.id);
      x.e = (await q1(`insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, credit_cents) values ($1::bigint, 'hzl', 1, 'sent', 9000, 0, 0, 0, 0) returning id::text`, [x.id])).id;
      x.L = []; for (const c of lineas) x.L.push(await linea(x, c, false)); return x;
    };
    const linea = async (x, cents, extra) => (await q1(`insert into estimate_lines (estimate_id, operation_id, sort, urgency, title, why, parts, parts_cents, labor_hours, is_extra) values ($1::bigint, $2::bigint, 1, 'now', '{"es":"Arreglo","en":"Repair"}', '{"es":"Lo pide la revisión","en":"Found in the check"}', '[]', $3, 0, $4) returning id::text`, [x.e, x.id, cents, extra])).id;
    const extra = async (x, cents) => { x.X = await linea(x, cents, true); await db.query(`update operations set status_detail = 'xtra' where id = $1::bigint`, [x.id]); };
    const aprueba = (x, ids, l4) => C.estimadoDecidir(x.num, ids, PM[l4], true), si = (x, l4) => C.extraDecidir(x.num, true, PM[l4]);
    const intentos = async (x) => (await db.query(`select amount_cents as m, status as s from sim_intents where id like $1 or id like $2 order by created_at, id`, [`pi_sim_estimate-${x.id}-%`, `pi_sim_extra-${x.id}-%`])).rows.map((r) => `${r.m} ${r.s}`);
    const libro = async (x) => (await db.query(`select p.kind as k, p.held_cents as h, s.amount_cents as banco, s.status as s from payments p join sim_intents s on s.id = p.stripe_payment_intent where p.operation_id = $1::bigint order by p.id`, [x.id])).rows.map((r) => `${r.k} ${r.h} ${r.banco} ${r.s}`);
    const confirma = async (r) => V.simularBanco(cli, r.verificar.pi, true);

    console.log('1 · El estimado y «Algo más»');
    let x = await cita([21200, 31800]), r = await aprueba(x, x.L, '0002'); ok(!r.ok, 'el banco dice que no a $530');
    r = await aprueba(x, [x.L[0]], '0002'); igual([r.ok, await intentos(x)], [false, ['53000 failed', '21200 failed']], 'aprueba menos con la misma tarjeta: se le pregunta otra vez al banco, por $212');
    r = await aprueba(x, [x.L[0]], '4242'); igual([r.ok, await libro(x)], [true, ['estimate 21200 21200 requires_capture']], 'y con otra tarjeta pasa');

    x = await cita([31800, 21200]); r = await aprueba(x, [x.L[0]], '3184'); ok(r.verificar?.monto === 31800, 'el banco pide confirmar $318'); await confirma(r);
    r = await aprueba(x, x.L, '3184'); igual([r.verificar?.monto, await intentos(x)], [53000, ['31800 canceled', '53000 requires_action']], 'vuelve y aprueba $530: confirma $530 y lo de $318 se suelta');
    await confirma(r); r = await aprueba(x, x.L, '3184'); igual([r.ok, await libro(x)], [true, ['estimate 53000 53000 requires_capture']], 'lo anotado es lo que el banco autorizó');

    x = await cita([31800]); r = await aprueba(x, x.L, '3184'); await confirma(r);
    r = await aprueba(x, x.L, '4242'); igual([r.ok, await intentos(x)], [true, ['31800 canceled', '31800 requires_capture']], 'confirmó con una tarjeta y pagó con otra: queda una sola retención');

    await extra(x, 5000); r = await si(x, '3184'); ok(r.verificar?.monto === 5000, '«Algo más» de $50: el banco pide confirmar'); await confirma(r); const pA = r.verificar.pi;
    await db.query(`update estimate_lines set decision = 'no', decided_at = now() where id = $1::bigint`, [x.X]); await extra(x, 5000); r = await si(x, '3184');
    igual([!!r.verificar && r.verificar.pi !== pA, (await q1(`select status as s from sim_intents where id = $1`, [pA])).s], [true, 'canceled'], 'otra pregunta del mismo monto: es otra confirmación, y la primera se suelta');
    await confirma(r); r = await si(x, '3184'); igual([r.ok, (await libro(x))[1]], [true, 'extra 5000 5000 requires_capture'], 'y queda la suya');
    await extra(x, 5000); r = await si(x, '3184'); ok(!!r.verificar && (await libro(x)).length === 2, 'la siguiente pregunta no suelta la que ya respalda un «Sí»');
    // El primer «Sí» quedó guardado, pero no lo que contestó el banco: la siguiente pregunta pasa y la primera no se toca.
    x = await cita([31800]); await aprueba(x, x.L, '4242'); await extra(x, 5000); r = await si(x, '4242'); await db.query(`update card_attempts set status = 'enviado', payment_intent = null, sent_at = now() - interval '5 minutes' where base_idem like $1`, [`extra-${x.id}-%`]);
    await extra(x, 6000); r = await si(x, '4242'); igual([r.ok, (await libro(x)).slice(1), (await q1(`select string_agg(status, ',' order by id) as s from card_attempts where base_idem like $1`, [`extra-${x.id}-%`])).s],
      [true, ['extra 5000 5000 requires_capture', 'extra 6000 6000 requires_capture'], 'retenido,retenido'], 'el «Sí» guardado sin la respuesta anotada no frena el siguiente, ni se suelta');

    // El banco tiene varias retenciones de ese intento y una respalda el «Sí»: las otras se sueltan; si una no se puede soltar, se espera y el intento sigue abierto.
    for (const suelta of [true, false]) {
      x = await cita([31800]); await aprueba(x, x.L, '4242'); await extra(x, 5000); await si(x, '4242');
      const a = await q1(`update card_attempts set status = 'enviado', payment_intent = null, sent_at = now() - interval '5 minutes' where base_idem like $1 returning id::text`, [`extra-${x.id}-%`]);
      for (const k of ['a', 'b']) await db.query(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card, metadata) values ($1, 5000, 0, $2, $3, $4, $5, jsonb_build_object('tl_intencion', 'card_attempts:' || $6::text))`,
        [`pi_sim_extra-${x.id}-doble-${k}`, `acct_sim_${n.id}`, k === 'b' && !suelta ? 'succeeded' : 'requires_capture', k === 'b' && !suelta ? 5000 : 0, PM['4242'], a.id]);
      await extra(x, 6000); r = await si(x, '4242');
      const st = (await db.query(`select status as s from sim_intents where id like $1 order by id`, [`pi_sim_extra-${x.id}-doble-%`])).rows.map((z) => z.s), it = (await q1(`select status as s from card_attempts where id = $1::bigint`, [a.id])).s;
      if (suelta) igual([r.ok, st, (await libro(x)).slice(1), it], [true, ['canceled', 'canceled'], ['extra 5000 5000 requires_capture', 'extra 6000 6000 requires_capture'], 'retenido'], 'dos retenciones de más del mismo intento se sueltan; la que respalda el «Sí» queda');
      else igual([r.ok, r.codigo ?? null, st[1], (await libro(x)).slice(1), it], [false, r.codigo ?? null, 'succeeded', ['extra 5000 5000 requires_capture'], 'enviado'], 'si una no se puede soltar, no se retiene otra vez y el intento queda por averiguar');
    }
    // Sin respuesta en una pregunta y «Sí» a la siguiente: primero se averigua la primera, y se suelta lo que quedó retenido.
    x = await cita([31800]); await aprueba(x, x.L, '4242'); await extra(x, 5000); const l1 = x.X, idA = `extra-${x.id}-l${l1}-${PM['4242'].slice(-24)}`;
    await db.query(`insert into card_attempts (base_idem, grp, n, user_id, pm, amount_cents, status, sent_at) values ($1, $2, 0, $3, $4, 5000, 'sin_respuesta', now() - interval '5 minutes')`, [idA, `extra-${x.id}-*`, cli, PM['4242']]);
    await db.query(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, card, metadata) select 'pi_sim_' || base_idem, 5000, 0, $2, 'requires_capture', pm, jsonb_build_object('tl_intencion', 'card_attempts:' || id) from card_attempts where base_idem = $1`, [idA, `acct_sim_${n.id}`]);
    await db.query(`update estimate_lines set decision = 'no', decided_at = now() where id = $1::bigint`, [l1]); await extra(x, 6000); r = await si(x, '4242');
    igual([r.ok, (await intentos(x)).slice(1)], [true, ['5000 canceled', '6000 requires_capture']], 'una pregunta sin respuesta del banco no deja su retención viva al aprobar la siguiente');
    // Falla después de retener: la base no deja guardar el evento.
    x = await cita([31800]); await db.query(`create or replace function s100_falla() returns trigger language plpgsql as $$ begin if new.operation_id = ${x.id} and new.kind = 'estimate' then raise exception 's100'; end if; return new; end $$`);
    await db.query(`drop trigger if exists s100_falla on payments`); await db.query(`create trigger s100_falla before insert on payments for each row execute function s100_falla()`);
    let cayo = false; try { cayo = !(await aprueba(x, x.L, '4242')).ok; } catch { cayo = true; } finally { await db.query(`drop trigger s100_falla on payments`); await db.query(`drop function if exists s100_falla()`); }
    igual([cayo, await intentos(x)], [true, ['31800 canceled']], 'si no se pudo guardar después de retener, se suelta'); r = await aprueba(x, x.L, '4242'); igual([r.ok, await libro(x)], [true, ['estimate 31800 31800 requires_capture']], 'y volver a tocar pasa, con una sola retención');

    console.log('2 · La pasarela');
    const D = P.D, clave = crypto.randomUUID(), base = { comision: 0, destino: `acct_sim_${n.id}`, meta: { appointment: 'C-1' }, usuario: { id: cli } };
    const dep = (c, l4, k = clave) => PA.retener({ ...base, centavos: c, pm: PM[l4], pago: `cita-${k}-`, idem: `cita-${k}-${c}-${PM[l4].slice(-24)}` });
    const d1 = await dep(2000, '3184'); await PA.simBanco(d1.pi, true); const d2 = await dep(3000, '3184');
    igual([(await PA.intento(d1.pi)).estado, d2.estado], ['canceled', 'accion'], 'el monto va en la llave de una cita: al cambiar el depósito, el de antes se suelta en el acto');
    const sinQuien = (c) => PA.retener({ ...base, usuario: undefined, centavos: c, pm: PM['4242'], idem: `prueba-${clave}` });
    const s1 = await sinQuien(1000), s2 = await sinQuien(1200); igual([s1.ok, s2.ok, s2.codigo], [true, false, 'idempotency_error'], 'la misma llave con otro monto: el simulador dice que no, como Stripe');
    igual(await PA.cobrar(s1.pi, 1001, 0), { ok: false, codigo: 'amount_too_large' }, 'no se captura un centavo más de lo autorizado'); igual((await PA.cobrar(s1.pi, 900, 0)).ok, true, 'menos, sí');
    const b1 = await PA.retenerPlataforma({ centavos: 1500, pm: PM['4242'], idem: `prueba-b-${clave}`, grupo: 'g', meta: {} }); igual([await PA.capturarPlataforma(b1.pi, 1600), (await PA.capturarPlataforma(b1.pi, 1500)).ok], [{ ok: false, codigo: 'amount_too_large' }, true], 'boletos y patrocinio, igual');
    // Con Stripe: aunque lo anotado diga un monto, manda lo que dice el banco.
    let banco = 2000; const F = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': D, '../entorno': { ENTORNO: 'pruebas' }, '../llaves-proveedores': { llaveYa: () => 'sk_test_x', llave: async () => 'sk_test_x' }, '../tiendas/revision': { pagoBloqueado: async () => null },
      '../acceso-db': { qAcceso: async (_a, q, v) => db.query(q, v) }, '../cobros': {}, './stripe': { ErrorStripe, stripeArchivo: async () => null, stripe: async (m, ruta) => ({ id: m === 'GET' ? ruta.split('/')[3] : `pi_s100${crypto.randomBytes(6).toString('hex')}`, status: 'requires_capture', amount: banco, client_secret: 'x' }) } }).pasarela;
    const pm = `pm_${crypto.randomBytes(10).toString('hex')}`, st = (c, k) => F.retener({ centavos: c, comision: 0, destino: 'acct_1PruebaS100', pm, idem: `cita-${k}-${pm}`, meta: {}, usuario: { id: cli } });
    const k1 = crypto.randomUUID(), pi = `pi_s100v${crypto.randomBytes(6).toString('hex')}`;
    await db.query(`insert into payment_actions (pi, base_idem, idem, user_id, kind, amount_cents, pm, status, expires_at) values ($1, $2, $2, $3, 'en_sesion', 3000, $4, 'verificada', now() + interval '10 minutes')`, [pi, `cita-${k1}-${pm}`, cli, pm]);
    r = await st(3000, k1); igual([r.ok, r.codigo], [false, 'otro_monto'], 'anotado $30 y el banco autorizó $20: no se da por retenido');
    r = await st(3000, crypto.randomUUID()); igual([r.ok, r.codigo], [false, 'otro_monto'], 'una retención que vuelve por otro monto, tampoco');
    banco = 3000; r = await st(3000, crypto.randomUUID()); ok(r.ok && r.estado === 'retenido', 'por el monto pedido, sí');
  } catch (e) { fallas++; console.log('✗', String(e.stack ?? e).slice(0, 900)); }
  finally { await P.cerrarSesiones().catch(() => undefined); await db.query(`update businesses set status = 'closed' where id = any($1::text[])`, [negocios]).catch(() => undefined); }
  console.log(`\nmonto-autorizado: ${checks} comprobaciones, ${fallas} fallas`); process.exit(fallas ? 1 : 0);
})();
