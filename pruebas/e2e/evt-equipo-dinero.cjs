// 23 dic · Eventos: cinco reglas de aforo y de dinero, con el código REAL (pruebas/lib/ts-servidor.cjs › cargarApp) contra la base de pruebas, sin navegador:
//   1. EVT-12 · «Principal» y «Main» son la misma puerta: un solo aforo y una sola cuenta, la mande quien la mande; una puerta con nombre propio sigue aparte.
//   2. EVT-11 · Pagar boletos con otra tarjeta guardada la deja como predeterminada; si el cobro no sale, no cambia; con una tarjeta sin guardar, tampoco.
//   4. EVT-8 · La ficha del evento cuadra con el libro (evt_liq_calc) con devolución parcial, total y de cortesía; el KPI del panel, igual.
//   5. Devolución del equipo: con dos cobros de la misma compra vuelve el repetido; con uno, la normal anula el boleto y la paga el organizador; la cortesía la
//      paga To'Latino y el boleto vale. Dos personas a la vez y repetir: una sola devolución. Por Colas (decidirSop) y por Soporte (resolverYDevolver).
//   7. De una fecha cancelada el organizador recibe $0 (cortesía por todo, parcial con extras, devuelta otra vez, panel de Stripe, disputa ganada), sobre la liquidación real; una disputa
//      perdida tras una cortesía; «compra repetida» con la buena en disputa; la misma cuenta en la hoja y al anotar; un solo aviso y solo si el dinero salió.
//   8. Una devolución nuestra que Stripe ya hizo y todavía no cerramos (su aviso antes del cierre, después, repetido, con dos cortesías y con otra desde el panel de Stripe): al cancelar
//      vuelve exactamente lo que falta, o la orden espera; con el rol de la app sale el aviso del equipo; «el boleto sigue valiendo» solo si es verdad.
//   9. Lo que falta por devolver: disputa ganada de una fecha cancelada (antes, después, repetida, proceso caído, en duda, con su devolución fallida, por cambio de fecha), segundo cobro de la
//      orden, quien cancela tras una cortesía, «cambió de fecha» con otra devolución sin confirmar, «Resolver a mano» en duda, y el monto del panel igual a lo que vuelve (con una fecha en curso).
//  10. En varios días, la orden, el boleto, Mis boletos y el calendario dicen el día de ESE boleto.
//  11. S-69 · Quien lleva «Eventos» sin «Cobros» no recibe montos: ni en lo vendido, ni en compradores, devoluciones, cancelación, ni en la hoja de devolver.
//  12. El conteo sin señal: con la puerta que cerró el panel, contado antes de la hora de cerrar y subido después, con su porqué si no cuenta, repetido, y el aforo que se pasa y se dice.
//  13. Seguridad · S-123 · Cancelar (o pedir el dinero por el cambio de fecha) con el cobro en disputa: se espera al banco sin plazo; ganada, perdida o en parte, vuelve lo exacto, una vez.
//   6. S-61 y EVT-29 · En varios días, cada boleto se cancela, se transfiere y cambia de nombre contando desde SU primer día; una sola devolución; la cabecera del pago dice su día.
// Uso: node pruebas/e2e/evt-equipo-dinero.cjs [--solo 1,3] [--de <commit>: carga la app de ese commit, para ver las reglas caer]. Al revés: alrevesBoletosDineroJusto y alrevesPuertaPorSuClave.
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telNuevo } = require('../lib/telefono-libre.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
const SOLO = arg('--solo')?.split(','), corre = (k) => !SOLO || SOLO.includes(k), DE = arg('--de');
let fallas = 0, checks = 0;
process.on('beforeExit', () => { console.error(`✗ evt-equipo-dinero no terminó (${checks} comprobaciones)`); process.exit(1); });
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
// Una sección que se cae es un rojo de esa sección; las demás siguen.
const seccion = async (k, f) => { if (corre(k)) try { await f(); } catch (x) { ok(false, `la sección ${k} se cayó: ${x.message}`); } };
const RUN = crypto.randomBytes(3).toString('hex');
const D = cargar('apps/web/lib/db.ts');
const q = (s, p) => D.db().query(s, p), q1 = async (s, p) => (await q(s, p)).rows[0];
const AVISOS = [];
const SESION = { staff: null };
const AUDITAR = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.before === undefined ? null : JSON.stringify(a.before), a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null]);
const STUBS = {
  'apps/web/lib/db.ts': D,
  'apps/web/lib/admin.ts': { staff: async () => SESION.staff, auditar: AUDITAR, requerir: async () => SESION.staff },
  'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
  'apps/web/lib/avisos.ts': new Proxy({}, { get: (_, k) => k === 'then' ? undefined : k === '__esModule' ? true : async (...a) => { AVISOS.push([k, ...a]); } }),
  'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true },
  'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
};
// La pasarela real con su simulador; `P.noCobra` hace que la captura no salga.
const P = { noCobra: false, muda: false, rechaza: false, perdida: false }; // muda: Stripe no contesta la devolución; perdida: la hizo y su respuesta no llegó
const pasReal = cargarApp('apps/web/lib/pagos/pasarela.ts', STUBS, DE ? { ref: DE } : {});
STUBS['apps/web/lib/pagos/pasarela.ts'] = { ...pasReal, pasarela: new Proxy(pasReal.pasarela, { get: (o, k) => k === 'devolver' && P.perdida ? async (...a) => { await o.devolver(...a); return { ok: false, codigo: 'red' }; } : k === 'devolver' && P.muda ? async () => ({ ok: false, codigo: 'red' }) : k === 'devolver' && P.rechaza ? async () => ({ ok: false, codigo: 'charge_already_refunded' }) : k === 'capturarPlataforma' && P.noCobra ? async () => ({ ok: false, codigo: 'card_declined' }) : typeof o[k] === 'function' ? o[k].bind(o) : o[k] }) };
const app = (r) => cargarApp(r, STUBS, DE ? { ref: DE } : {});

(async () => {
  const BO = app('apps/web/lib/boletos.ts');
  const persona = async (n) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, 'Prueba', 'hzl', 'es', true) returning id::text`, [await telNuevo(q1), n])).id;
  const tarjeta = async (u, def, gen = '4242') => { const pm = `pm_sim_visa_${gen}_${crypto.randomBytes(4).toString('hex')}`; await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ($1, $2, 'visa', $3, '12/30', $4, true)`, [u, pm, gen, def]); return pm; };
  const dueno = await persona('Olga'), NEG = `evd-${RUN}`;
  await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, owner_user_id) values ($1, 'hzl', 'NEG-NOCHE', $2, 'active', '{eventos}', $3)`, [NEG, `Salón Prueba ${RUN}`, dueno]);
  await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Olga') on conflict do nothing`, [NEG, dueno]);
  await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated) values ($1, $2, 'enabled', true, true, '[]'::jsonb, '4321', true)`, [NEG, `acct_sim_${NEG}`]);
  await q(`insert into event_organizers (business_id, city_id, verified_at) values ($1, 'hzl', now()) on conflict (business_id) do update set verified_at = now()`, [NEG]);
  await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [NEG]);
  const evento = async (dias, caps = null, extras = []) => {
    const tk = JSON.stringify([{ id: 'gen', n: { es: 'General', en: 'General' }, s: { es: '', en: '' }, p: 1500, cap: 200, off: false }]);
    const id = (await q1(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, doors_before_min, min_age, tickets_cfg, tables_cfg, addons_cfg, door_caps)
      values ('', 'hzl', $1, 'noche', $2::jsonb, (now() at time zone 'America/New_York')::date + $3::int, 1200, 1380, 'tickets', 'live', now(), now(), 60, 0, $4::jsonb, '[]', $6::jsonb, coalesce($5::jsonb, '{}'::jsonb)) returning id::text`,
      [NEG, JSON.stringify({ es: `Noche de prueba ${RUN}`, en: `Test night ${RUN}` }), dias, tk, caps && JSON.stringify(caps), JSON.stringify(extras)])).id;
    await q(`select evt_sincronizar_fechas($1::bigint)`, [id]);
    return { id, f: (await q1(`select id::text from event_dates where event_id = $1::bigint`, [id])).id, t: (await q1(`select id::text from ticket_types where event_id = $1::bigint and cfg_key = 'gen'`, [id])).id };
  };
  const comprar = async (u, e, pm, n = 1, extras = []) => {
    const a = await BO.apartar(u, { fecha: e.f, boletos: [{ id: e.t, q: n }], mesa: null, extras, codigo: null });
    if (!a.ok) throw new Error(`no apartó: ${JSON.stringify(a.msg)}`);
    const r = await BO.pagarBoletos(u, a.apartado, pm, [], 'pruebas');
    if (!r.ok) return { ...r, apartado: a.apartado };
    const o = await q1(`select o.id::text as op, p.id::text as pago, p.fee_cents as fee, p.stripe_payment_intent as pi from operations o join payments p on p.operation_id = o.id where o.number = $1`, [r.numero]);
    return { ...r, ...o, apartado: a.apartado };
  };
  const boletosDe = async (op) => (await q(`select status as s from tickets where operation_id = $1::bigint order by tickets.id`, [op])).rows.map((x) => x.s).join(',');
  const libro = (f) => q1(`select gross, fee, refunded, base from evt_liq_calc($1::bigint)`, [f]);
  const pred = async (u) => (await q(`select stripe_pm_id as pm from payment_methods where user_id = $1 and is_default and status = 'active'`, [u])).rows.map((x) => x.pm);

  await seccion('1', async () => {
    console.log('1 · EVT-12 · Una puerta es una, en los dos idiomas');
    const PU = app('apps/web/lib/puerta.ts'), PC = app('apps/web/lib/puerta-comun.ts'), PE = app('apps/web/lib/puerta-equipo.ts');
    const e = await evento(0, { Principal: 2 });
    await q(`update event_dates set starts_at = now() + interval '60 minutes', doors_at = now() - interval '5 minutes', ends_at = now() + interval '4 hours' where id = $1::bigint`, [e.f]);
    const u = await persona('Tito'), pm = await tarjeta(u, true);
    const T = [];
    for (let i = 0; i < 4; i++) { const c = await comprar(u, e, pm); if (!c.ok) throw new Error(JSON.stringify(c.msg)); T.push((await q1(`select id::text from tickets where operation_id = $1::bigint`, [c.op])).id); }
    const abrir = async (n) => { const s = await PU.abrirPuerta(dueno, e.f, n, null, null); if (!s.ok) throw new Error(JSON.stringify(s.msg)); return PU.accesoPuerta(dueno, s.sesion); };
    const entra = async (ctx, t) => { const r = await PU.entradaManual(ctx, t, 'sin_telefono', { id: crypto.randomUUID(), at: Date.now(), dir: 'in' }, true); return r.ok ? r.v?.res ?? r.res : JSON.stringify(r.msg); };
    const a = await abrir('Principal'), r1 = await entra(a, T[0]), r2 = await entra(a, T[1]);
    const b = await abrir('Main'), r3 = await entra(b, T[2]);
    ok(r1 === 'manual' && r2 === 'manual' && r3 === 'over_capacity', `aforo 2 en «Principal»: entran dos y por «Main» ya no cabe la tercera (${r1}, ${r2}, ${r3})`);
    const filas = async () => (await q(`select door_name as n, entered_n as e from door_counts where event_date_id = $1::bigint order by 1`, [e.f])).rows.map((x) => `${x.n}:${x.e}`).join(' ');
    ok(await filas() === 'Principal:2', `una sola cuenta para esa puerta (${await filas()})`);
    // La app anterior (o un teléfono sin actualizar) escribe el texto que tenga: la base lo guarda con su clave.
    await PU.cerrarPuerta(b);
    const s = (await q1(`insert into door_sessions (event_date_id, event_id, business_id, city_id, member_user_id, user_id, door_name) values ($1::bigint, $2::bigint, $3, 'hzl', $4, $4, '  side ') returning door_name as n`, [e.f, e.id, NEG, dueno])).n;
    ok(s === 'Lateral', `un teléfono sin actualizar que manda «side» queda en «Lateral» (${s})`);
    const x = await abrir('Patio de atrás'), r4 = await entra(x, T[2]);
    ok(r4 === 'manual' && await filas() === 'Patio de atrás:1 Principal:2', `una puerta con nombre propio lleva su cuenta aparte (${r4}; ${await filas()})`);
    const g = await D.tx((c) => PE.reglasPuerta(NEG, e.id, { cap: { puerta: 'main', n: 5 } }, c));
    const caps = (await q1(`select door_caps as c from events where id = $1::bigint`, [e.id])).c;
    ok(g.ok && JSON.stringify(caps) === '{"Principal":5}', `el organizador en inglés cambia el aforo de «main»: es el de la misma puerta (${JSON.stringify(caps)})`);
    await q(`update events set door_caps = '{"Main": 9, "Principal": 4, "VIP": 3}'::jsonb where id = $1::bigint`, [e.id]);
    ok(JSON.stringify((await q1(`select door_caps as c from events where id = $1::bigint`, [e.id])).c) === '{"VIP":3,"Principal":4}', 'dos aforos guardados para la misma puerta: vale el menor');
    ok(PC.puertaNombre?.('Principal', false) === 'Main' && PC.puertaNombre('Main', true) === 'Principal' && PC.puertaNombre('Patio de atrás', false) === 'Patio de atrás', 'cada quien la lee en su idioma');
    for (const p of PC.PUERTAS_SUGERIDAS) for (const t of [p.l?.es, p.l?.en]) ok(!!t && (await q1(`select puerta_clave($1) as k`, [t])).k === PC.puertaClave(t), `la base y la app dan la misma clave a «${t}»`);
  });

  const e = await evento(5);
  await seccion('2', async () => {
    console.log('2 · EVT-11 · La tarjeta que pagó queda como predeterminada');
    const u = await persona('Ana'), A = await tarjeta(u, true, '0002'), B = await tarjeta(u, false);
    const r = await comprar(u, e, B);
    ok(r.ok && JSON.stringify(await pred(u)) === JSON.stringify([B]), `pagó con otra: esa queda predeterminada, y solo esa (${JSON.stringify(await pred(u))})`);
    const C = await tarjeta(u, false); P.noCobra = true;
    const n = await comprar(u, e, C); P.noCobra = false;
    ok(!n.ok && (await pred(u))[0] === B, `si el cobro no sale, no cambia (${n.msg?.es})`);
    const suelta = `pm_sim_visa_4242_${crypto.randomBytes(4).toString('hex')}`, k = await comprar(u, e, suelta);
    ok(k.ok && (await pred(u))[0] === B, 'con una tarjeta sin guardar se paga y la predeterminada sigue');
    void A;
  });

  const staff = await persona('Sofía'), staff2 = await persona('Raúl');
  for (const s of [staff, staff2]) await q(`insert into staff_members (user_id, role, cities, status, added_by) values ($1, 'admin', '{}', 'active', $1) on conflict (user_id) do nothing`, [s]);
  const equipo = (id) => ({ id, role: 'admin', roleName: 'Admin', first_name: 'Equipo', cities: [], ciudadesRol: [], ciudadVista: null, colas: ['sop'], puede: () => true });
  SESION.staff = equipo(staff);
  const AC = app('apps/web/app/admin/acciones-colas.ts'), BA = app('apps/web/lib/boletos-admin.ts');
  let EQ = null; try { EQ = app('apps/web/lib/boletos-devolucion-equipo.ts'); } catch { /* el código de antes no lo tiene */ }
  const caso = async (c, u) => { const h = (await q1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, status, escalated_by) values ('H-' || nextval('help_request_number_seq'), $1::bigint, $2, 'hzl', $3, 'doble', 'devolver', 'escalated', 'system') returning id::text`, [c.op, NEG, u])).id;
    return { h, qi: (await q1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('sop', 'help_request', $1, $2, 'hzl') returning id::text`, [h, NEG])).id }; };
  const previo = async (op) => (EQ ? EQ.previoEquipo(staff, op) : { opciones: [] });
  const opcion = async (op, k) => { const x = (await previo(op)).opciones.find((y) => y.k === k); return x && { modo: k, huella: x.huella, dice: x.dice, monto: x.monto }; };
  // Lo que se vio al abrir el caso (S-141): sin eso, no se decide nada.
  const visto = async (k) => (await q1(`select extract(epoch from h.updated_at)::text as v from help_requests h where h.id = $1::bigint`, [k.h]))?.v;
  const decidir = async (k, el, monto = null) => AC.decidirSop(k.qi, 'Lo revisamos y te devolvemos.', monto, crypto.randomUUID(), null, null, await visto(k), el);
  const devs = async (pago) => (await q(`select id::text, amount_cents as amt, status as st, keep_transfer as nuestra, initiated_by as por from refunds where payment_id = $1::bigint order by refunds.id`, [pago])).rows;

  await seccion('4', async () => {
    console.log('4 · EVT-8 · La ficha del evento cuadra con el libro');
    const v = await evento(6), u = await persona('Dora'), pm = await tarjeta(u, true), DE2 = app('apps/web/lib/boletos-despues.ts');
    const c = await comprar(u, v, pm, 3), c2 = await comprar(u, v, pm, 1);
    const cuadra = async (m) => { const k = (await BA.ventasEventoAdmin(v.id, staff)).kpi, l = await libro(v.f); ok(k.bruto === l.gross && k.comision === l.fee && k.devuelto === l.refunded, `${m}: bruto ${k.bruto}, comisión ${k.comision}, devuelto ${k.devuelto} = el libro (${l.gross}, ${l.fee}, ${l.refunded})`); return l; };
    const l0 = await cuadra('sin devolver');
    const uno = (await q1(`select code from tickets where operation_id = $1::bigint order by tickets.id limit 1`, [c.op])).code;
    const r = await DE2.devolverDesdePanel(NEG, dueno, c.numero, [uno], crypto.randomUUID());
    const l1 = await cuadra('devolución parcial (1 de 3)');
    ok(r.ok && l1.fee < l0.fee, `la comisión bajó con lo devuelto (${l0.fee} → ${l1.fee})`);
    await DE2.devolverDesdePanel(NEG, dueno, c2.numero, [(await q1(`select code from tickets where operation_id = $1::bigint`, [c2.op])).code], crypto.randomUUID());
    const l2 = await cuadra('otra orden devuelta entera');
    const pn = await BO.ventasPanel(NEG, v.id, null, true);
    ok(pn && pn.dinero.bruto === l2.gross - l2.refunded && pn.dinero.comision === l2.fee, `el KPI del panel sale del mismo libro (${pn?.dinero.bruto}, ${pn?.dinero.comision})`);
  });

  await seccion('5', async () => {
    console.log('5 · La devolución que hace el equipo');
    const u = await persona('Eva'), pm = await tarjeta(u, true);
    { // Un solo cobro: normal
      const c = await comprar(u, e, pm, 2), k = await caso(c, u), l0 = await libro(e.f), p = await previo(c.op), n = await opcion(c.op, 'normal');
      ok(p.opciones.map((x) => x.k).join() === 'normal,cortesia' && /organizador/.test(n?.dice.es ?? '') && /anulan/.test(n?.dice.es ?? '') && /organizer pays/.test(n?.dice.en ?? ''), `con un solo cobro no hay «repetido», y dice quién paga y qué pasa con el boleto («${n?.dice.es}»)`);
      const sin = await AC.decidirSop(k.qi, 'Te devolvemos.', '30.00', crypto.randomUUID(), null, null, await visto(k));
      ok(!sin.ok && /Elige qué devolución es/.test(sin.mensaje) && !(await devs(c.pago)).length, `sin decir qué devolución es, no sale dinero (${sin.mensaje})`);
      const falsa = await decidir(k, { modo: 'repetido', huella: `repetido:${c.pago}:3000:0` });
      ok(!falsa.ok && !(await devs(c.pago)).length, `pedir «repetido» con un solo cobro: el servidor no lo hace (${falsa.mensaje})`);
      const AV0 = AVISOS.length;
      const [a, b] = await Promise.all([decidir(k, n), decidir(k, n)]);
      const d = await devs(c.pago), l1 = await libro(e.f);
      ok(d.length === 1 && d[0].amt === 3000 && d[0].st === 'done' && !d[0].nuestra && (a.ok || b.ok), `dos toques a la vez: una devolución de $30 (${JSON.stringify([a.ok, b.ok, d.length])})`);
      ok(await boletosDe(c.op) === 'refunded,refunded', `los boletos quedan anulados (${await boletosDe(c.op)})`);
      ok(l0.base - l1.base === 3000 - c.fee && l0.fee - l1.fee === c.fee, `sale del organizador su parte y To'Latino no cobra la comisión (base ${l0.base} → ${l1.base}, comisión ${l0.fee} → ${l1.fee})`);
      const av = AVISOS.slice(AV0), au = await q1(`select after->>'que' as que from audit_entries where action = 'transacciones.devolver' and target_id = $1 order by audit_entries.id desc limit 1`, [c.op]);
      const per = av.find((x) => x[0] === 'avisar' && x[2] === 'bol_dev_equipo'), org = av.filter((x) => x[0] === 'avisarNegocio' && x[2] === 'evt_dev_equipo');
      const vista = (await BO.ordenBoletos(u, c.numero, true)).devoluciones[0], pan = (await app('apps/web/lib/boletos-despues.ts').despuesPanel(NEG, e.id, true)).devoluciones.find((x) => x.num === c.numero);
      ok(!!au?.que && per?.[3].que.es === au.que && org.length === 1 && org[0][3].que.es === au.que && vista.que === au.que && pan.que.es === au.que, `la persona, el organizador y la auditoría leen lo mismo («${au?.que}»)`);
      const otra = await decidir(k, n);
      ok(!otra.ok && (await devs(c.pago)).length === 1, `repetir después: nada (${otra.mensaje})`);
    }
    { // Cortesía
      const c = await comprar(u, e, pm), k = await caso(c, u), l0 = await libro(e.f), o = await opcion(c.op, 'cortesia');
      const mas = await decidir(k, o, '99.00');
      ok(!mas.ok && !(await devs(c.pago)).length, `una cortesía no pasa de lo cobrado (${mas.mensaje})`);
      const r = await decidir(k, o, '5.00'), d = await devs(c.pago), l1 = await libro(e.f);
      ok(r.ok && d.length === 1 && d[0].amt === 500 && d[0].nuestra && await boletosDe(c.op) === 'valid', `cortesía de $5: la paga To'Latino y el boleto vale (${r.mensaje})`);
      ok(JSON.stringify(l0) === JSON.stringify(l1), `el libro del organizador no se mueve (${JSON.stringify(l1)})`);
      const fic = (await BA.ventasEventoAdmin(e.id, staff)).kpi;
      ok(fic.cortesiadin === 500 && fic.devuelto === l1.refunded, `la ficha la pone aparte (${fic.cortesiadin})`);
      // Y después el organizador devuelve ese boleto: vuelve lo que queda y a él se le resta solo lo suyo.
      await app('apps/web/lib/boletos-despues.ts').anotarDevolucionTotal && await D.tx(async (cx) => app('apps/web/lib/boletos-despues.ts').anotarDevolucionTotal(cx, { op: c.op, por: 'event_cancelled', actor: null, byKind: 'system', idem: `evd-${RUN}`, motivo: 'Prueba', usados: true }));
      const l2 = await libro(e.f);
      ok(l1.base - l2.base === 1500 - c.fee, `si luego se cancela el evento, el organizador no se queda con dinero de un boleto anulado (${l1.base} → ${l2.base})`);
    }
    { // Stripe no contesta: la misma devolución se termina después, no nace otra
      const c = await comprar(u, await evento(8), pm), k = await caso(c, u), o = await opcion(c.op, 'normal');
      P.muda = true; const a = await decidir(k, o); P.muda = false;
      const d0 = await devs(c.pago), otra = await decidir(k, { ...o, modo: 'cortesia', huella: o.huella.replace('normal', 'cortesia') }, '1.00'), b = await decidir(k, o), d1 = await devs(c.pago);
      ok(!a.ok && d0.length === 1 && d0[0].st === 'pending' && !otra.ok && b.ok && d1.length === 1 && d1[0].st === 'done', `Stripe no contesta: queda en camino, no se puede cambiar por otra, y al repetir se termina esa misma (${JSON.stringify([a.mensaje, d1.length, d1[0]?.st])})`);
    }
    { // Dos compras iguales seguidas
      const c = await comprar(u, e, pm), c2 = await comprar(u, e, pm), o = await opcion(c.op, 'repetido');
      ok(o && o.monto === 1500 && o.dice.es.includes(c.numero) && o.dice.es.includes(c2.numero), `dos compras iguales seguidas: enseña cuál vuelve («${o?.dice.es}»)`);
      const k1 = await caso(c, u), k2 = await caso(c2, u), o2 = await opcion(c2.op, 'repetido');
      const quien = async (s, k, el) => { SESION.staff = equipo(s); return decidir(k, el); };
      const [a, b] = await Promise.all([quien(staff, k1, o), quien(staff2, k2, o2)]);
      const n = [...await devs(c.pago), ...await devs(c2.pago)];
      ok([a, b].filter((x) => x.ok).length === 1 && n.length === 1 && n[0].amt === 1500, `dos personas del equipo a la vez, cada una desde un caso: una sola devolución (${JSON.stringify([a.ok, b.ok, n.length])})`);
      ok(await boletosDe(c.op) === 'valid' && await boletosDe(c2.op) === 'refunded', 'la primera compra vale y la repetida queda anulada');
    }
    { // El sistema anuló la orden y Stripe sí la cobró; la persona compró otra vez. El caso está en la compra BUENA, y lo resuelve Soporte.
      const v = await evento(7), c = await comprar(u, v, pm), c2 = await comprar(u, v, pm);
      await q(`update tickets set status = 'void', void_reason = 'El cobro no se completó' where operation_id = $1::bigint`, [c.op]);
      await q(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'system' where id = $1::bigint`, [c.op]);
      const p = await previo(c2.op), o = await opcion(c2.op, 'repetido');
      ok(p.opciones.length === 1 && /sigue valiendo/.test(o?.dice.es ?? ''), `dos cobros de la misma compra: solo ofrece devolver el repetido («${o?.dice.es}»)`);
      const tk = (await q1(`insert into support_cases (number, user_id, city_id, topic, status, operation_id, origin) values ('TK-' || (90000000 + nextval('support_case_seq')), $1, 'hzl', 'pago', 'new', $2::bigint, 'form') returning number as n`, [u, c2.op]).catch((x) => ({ n: null, e: x.message })));
      if (!tk.n) ok(false, `no se pudo crear el caso de Soporte (${tk.e})`);
      else {
        const SO = app('apps/web/lib/soporte-equipo.ts'), clave = crypto.randomUUID(), S = equipo(staff);
        const ir = () => SO.resolverYDevolver(S, tk.n, '', clave, 'Revisamos y te devolvemos el cobro repetido.', null, (a) => a, o);
        const [a, b] = await Promise.all([ir(), ir()]), z = await ir();
        const l = await libro(v.f), r = await q1(`select status as st, refunded_cents as d from support_cases where number = $1`, [tk.n]);
        ok((await devs(c.pago)).length === 1 && !(await devs(c2.pago)).length && r.st === 'resolved' && r.d === 1500, `Soporte devuelve el repetido (de la otra orden) una vez, y cierra el caso (${JSON.stringify([a.ok, b.ok, z.ok, r])})`);
        ok(await boletosDe(c2.op) === 'valid' && l.base === 1500 - c2.fee, `el boleto vale y el organizador conserva lo de la compra buena (${l.base})`);
        // Un caso normal por Soporte: con boletos, lo cierra el motor de los boletos y el caso también se cierra.
        const n = await opcion(c2.op, 'normal'), t2 = (await q1(`insert into support_cases (number, user_id, city_id, topic, status, operation_id, origin) values ('TK-' || (90000000 + nextval('support_case_seq')), $1, 'hzl', 'pago', 'new', $2::bigint, 'form') returning number as n`, [u, c2.op])).n;
        const w = await SO.resolverYDevolver(S, t2, '', crypto.randomUUID(), 'Te devolvemos la compra completa.', null, (a) => a, n);
        const r2 = await q1(`select status as st, refunded_cents as d from support_cases where number = $1`, [t2]);
        ok(w.ok && r2.st === 'resolved' && r2.d === 1500 && await boletosDe(c2.op) === 'refunded', `la normal por Soporte: caso cerrado con lo devuelto y boleto anulado (${JSON.stringify([w.mensaje, r2])})`);
      }
    }
  });
  await seccion('7', async () => {
    console.log("7 · De una fecha cancelada el organizador recibe $0, con cualquier combinación; una disputa, el panel de Stripe y los avisos");
    const DE7 = app('apps/web/lib/boletos-despues.ts'), CX = app('apps/web/lib/evt-cambios.ts'), CO = app('apps/web/lib/cobros.ts'), LQ = app('apps/web/lib/evt-liquidacion.ts'), AL = app('apps/web/lib/dinero-alertas.ts');
    const u = await persona('Iris'), pm = await tarjeta(u, true), EXTRA = [{ id: 'cam', n: { es: 'Camiseta', en: 'T-shirt' }, s: { es: '', en: '' }, p: 1000, cap: 50, off: false, kind: 'detalle', mesa: false }];
    const suma = async (op) => q1(`select coalesce(sum(l.amount_cents), 0)::int as l, count(*)::int as n, count(*) filter (where l.refund_id is null)::int as sin from ticket_refund_lines l where l.operation_id = $1::bigint`, [op]);
    const cortesia = async (c, monto) => { const k = await caso(c, u), r = await decidir(k, await opcion(c.op, 'cortesia'), monto); if (!r.ok) throw new Error(`cortesía: ${r.mensaje}`); };
    const cancelar = async (v) => { const r = await CX.cancelarEvento({ tipo: 'admin', userId: staff, cities: ['hzl'] }, v.id, 'event', null, 'admin', 'Se canceló en la prueba'); if (!r.ok) throw new Error(JSON.stringify(r.msg)); for (let i = 0; i < 5; i++) if ((await CX.procesarCancelacion(r.cx, { ordenes: 20, ms: 20000 })).hecha) break; };
    // La liquidación REAL: la fecha ya pasó hace días, se crea su liquidación y se corre el pago.
    const martes = async (v) => { await q(`update event_dates set local_date = local_date - 30, starts_at = starts_at - interval '30 days', doors_at = doors_at - interval '30 days', ends_at = ends_at - interval '30 days' where id = $1::bigint`, [v.f]);
      await LQ.crearLiquidaciones(); for (let i = 0; i < 3; i++) await LQ.liquidar();
      return q1(`select status as st, net_cents::int as net, base_cents::int as base, transfer_id as tr from event_settlements where event_date_id = $1::bigint`, [v.f]); };
    const cero = async (v, m) => { const l = await libro(v.f), t = await martes(v); ok(l.base === 0 && !t?.tr && !(t?.net > 0), `${m}: el organizador recibe $0 (libro ${JSON.stringify(l)}; martes ${JSON.stringify(t ?? 'sin liquidación')})`); };
    { const v = await evento(9), c = await comprar(u, v, pm); await cortesia(c, '15.00'); await cancelar(v);
      const x = await suma(c.op); ok(x.sin === 1 && x.l === 0 && (await devs(c.pago)).length === 1, `cortesía por todo y después se cancela: no sale más dinero y queda la constancia (${JSON.stringify(x)})`);
      await cero(v, 'cortesía por todo + cancelar'); }
    { const v = await evento(9, null, EXTRA), a = (await q1(`select id::text from event_addons where event_id = $1::bigint`, [v.id])).id, c = await comprar(u, v, pm, 2, [a]); await cortesia(c, '4.00'); await cancelar(v);
      const x = await suma(c.op), d = await devs(c.pago); ok(d.length === 2 && x.l === d[1].amt && d[1].amt === 4000 - 400, `cortesía parcial con un extra: las líneas suman lo que de verdad volvió (${x.l} de ${d[1]?.amt})`);
      await cero(v, 'cortesía parcial con extras + cancelar'); }
    { const v = await evento(9), c = await comprar(u, v, pm); await cortesia(c, '5.00'); P.muda = true; await cancelar(v); P.muda = false;
      const d = (await devs(c.pago)).find((x) => x.st === 'pending'); await DE7.fallarDevolucionBoletos(d.id, 'prueba');
      const al = (await q1(`select id::text from money_alerts where kind = 'refund_failed' and subject_id = $1`, [d.id]))?.id, r = al ? await AL.devolverOtraVez(equipo(staff), al, 'Se manda otra vez.') : { msg: 'sin alerta' };
      const y = (await devs(c.pago)).filter((x) => x.st === 'done').reduce((s, x) => s + x.amt, 0); ok(r.ok && y === 1500, `la devolución de la cancelación falló y se hizo otra vez: a la persona le vuelve todo (${y}; ${r.msg})`);
      await cero(v, 'cortesía + cancelar + devolver otra vez'); }
    { const v = await evento(9), c = await comprar(u, v, pm); await q(`update payments set refunded_cents = amount_cents, status = 'refunded' where id = $1::bigint`, [c.pago]); await cancelar(v); await cero(v, 'todo devuelto desde el panel de Stripe + cancelar'); }
    { const v = await evento(9), c = await comprar(u, v, pm); await q(`update payments set refunded_cents = 400, status = 'partially_refunded' where id = $1::bigint`, [c.pago]); await cancelar(v);
      const d = await devs(c.pago); ok(d.length === 1 && d[0].amt === 1100, `con $4 devueltos desde Stripe, al cancelar vuelven los $11 que quedan (${d[0]?.amt})`); await cero(v, 'parte desde Stripe + cancelar'); }
    const DI = app('apps/web/lib/disputas.ts'), disputa = async (c) => { const r = await DI.simularDisputa(c.pago, 'product_not_received'); if (!r.ok) throw new Error(r.msg); return (await q1(`select stripe_dispute_id as sid from disputes where payment_id = $1::bigint`, [c.pago])).sid; };
    { const v = await evento(9), c = await comprar(u, v, pm); await cortesia(c, '5.00'); await DI.cerrarDisputa(await disputa(c), 'lost'); const l = await libro(v.f); ok(l.base === 0, `una disputa perdida después de una cortesía: $0 de esa orden, como sin cortesía (${JSON.stringify(l)})`); }
    { const v = await evento(9), c = await comprar(u, v, pm); await disputa(c); await cancelar(v); await DI.cerrarDisputa((await q1(`select stripe_dispute_id as sid from disputes where payment_id = $1::bigint`, [c.pago])).sid, 'won'); await cero(v, 'en disputa + cancelar + la gana'); }
    { // La compra que se queda está en disputa: no hay «repetida» que devolver.
      const v = await evento(9), c = await comprar(u, v, pm), c2 = await comprar(u, v, pm), o = await opcion(c2.op, 'repetido'), k = await caso(c2, u);
      ok(!!o, 'dos compras iguales sin disputa: se ofrece la repetida');
      // La disputa llega con la hoja ya abierta y a la vez que el toque: la decisión la espera (los candados) y la ve.
      const x = await D.db().connect(); await x.query('begin');
      await x.query(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, reason, status, evidence_due_by, simulated) values ($1, $2::bigint, $3::bigint, $4, 'hzl', 1500, 'duplicate', 'needs_response', now() + interval '7 days', true)`, [`dp_evd_${RUN}`, c.pago, c.op, NEG]);
      const toque = decidir(k, o); await new Promise((r) => setTimeout(r, 500)); await x.query('commit'); x.release();
      const r = await toque, p = await previo(c2.op);
      ok(!r.ok && !(await devs(c2.pago)).length && !p.opciones.some((y) => y.k === 'repetido'), `la buena entra en disputa mientras se decide: no se devuelve la repetida (${r.mensaje}; ahora ofrece ${p.opciones.map((y) => y.k).join()})`); }
    { // Panel de Stripe: la hoja y lo que se anota hacen la misma cuenta; si cambia en medio, se dice.
      const v = await evento(9), c = await comprar(u, v, pm), k = await caso(c, u), o0 = await opcion(c.op, 'normal');
      await q(`update payments set refunded_cents = 300, status = 'partially_refunded' where id = $1::bigint`, [c.pago]);
      const a = await decidir(k, o0).catch((e) => ({ lanzo: e.message })), o = await opcion(c.op, 'normal'), b = await decidir(k, o).catch((e) => ({ lanzo: e.message })), d = await devs(c.pago);
      ok(a.ok === false && /cambió/.test(a.mensaje) && o.monto === 1200 && b.ok && d.length === 1 && d[0].amt === 1200, `con $3 devueltos desde Stripe: lo que se enseñó antes ya no vale y se dice; vuelven $12 (${a.lanzo ?? a.mensaje}; ${b.lanzo ?? b.mensaje})`);
      const w = await comprar(u, v, pm), tk = (await q1(`insert into support_cases (number, user_id, city_id, topic, status, operation_id, origin) values ('TK-' || (90000000 + nextval('support_case_seq')), $1, 'hzl', 'pago', 'new', $2::bigint, 'form') returning number as n`, [u, w.op])).n, ow = await opcion(w.op, 'normal');
      await q(`update payments set refunded_cents = 300, status = 'partially_refunded' where id = $1::bigint`, [w.pago]);
      const SO = app('apps/web/lib/soporte-equipo.ts'), z = await SO.resolverYDevolver(equipo(staff), tk, '', crypto.randomUUID(), 'Te devolvemos la compra.', null, (y) => y, ow).catch((e) => ({ lanzo: e.message }));
      ok(z.ok === false && /cambió/.test(z.mensaje) && await boletosDe(w.op) === 'valid', `en Soporte, lo mismo: se dice y no se toca nada (${z.lanzo ?? z.mensaje})`);
      const n0 = AVISOS.length, os = await opcion(w.op, 'normal'), zz = await SO.resolverYDevolver(equipo(staff), tk, '', crypto.randomUUID(), 'Te devolvemos la compra.', null, (y) => y, os), av = AVISOS.slice(n0).filter((y) => y[0] === 'avisar' && y[1] === u).map((y) => y[2]);
      ok(zz.ok && av.join() === 'bol_dev_equipo', `Soporte: la persona recibe un solo aviso (${av.join()})`); }
    { // Stripe dice que no: nadie recibe «Devolución de $X»; cuando sale, un aviso.
      const v = await evento(9), c = await comprar(u, v, pm), k = await caso(c, u), o = await opcion(c.op, 'cortesia'), n0 = AVISOS.length, de = () => AVISOS.slice(n0).filter((y) => ['avisar', 'avisarNegocio'].includes(y[0]) && (y[1] === u || y[1] === NEG) && !/^(bol_comprado|evt_venta)$/.test(y[2])).map((y) => y[2]);
      P.rechaza = true; const a = await decidir(k, o, '5.00'); P.rechaza = false;
      ok(!a.ok && !de().length, `Stripe rechaza la devolución: ni la persona ni el organizador reciben aviso (${a.mensaje}; ${de().join() || 'ninguno'})`);
      const w = await comprar(u, v, pm), kw = await caso(w, u), ow = await opcion(w.op, 'normal'); P.muda = true; await decidir(kw, ow); P.muda = false; const antes = de().join(); await decidir(kw, ow);
      ok(!antes && de().join() === 'bol_dev_equipo,evt_dev_equipo', `en camino no se avisa; al salir, uno a la persona y uno al organizador (${antes || 'ninguno'} → ${de().join()})`); }
    { const x = await persona('Omar'), B1 = await tarjeta(x, true), B2 = await tarjeta(x, false); await q(`update payment_methods set status = 'removed', is_default = false where stripe_pm_id = $1`, [B2]).catch(async () => q(`delete from payment_methods where stripe_pm_id = $1`, [B2]));
      await D.tx(async (k) => { await app('apps/web/lib/acceso-db.ts').ponerAcceso(k, { sistema: 'prueba' }); await CO.dejarPredeterminada(k, x, B2); }); ok((await pred(x)).join() === B1, 'una tarjeta quitada no deja a la persona sin predeterminada'); }
  });
  await seccion('8', async () => {
    console.log('8 · Una devolución nuestra que Stripe ya hizo y todavía no cerramos: ni de más ni de menos; el rol de la app; y qué se dice de una orden sin boletos');
    const DE8 = app('apps/web/lib/boletos-despues.ts'), CX = app('apps/web/lib/evt-cambios.ts'), CO = app('apps/web/lib/cobros.ts'), ST = app('apps/web/lib/stripe-eventos.ts');
    const u = await persona('Nora'), pm = await tarjeta(u, true);
    const webhook = (c, dev) => ST.aplicar({ id: `evt_${crypto.randomUUID()}`, type: 'charge.refunded', data: { object: { payment_intent: c.pi, amount_refunded: dev } } });
    const enStripe = async (c) => (await q1(`select refunded_cents as d from sim_intents where id = $1`, [c.pi])).d;
    const panelStripe = async (c, d) => { await q(`update sim_intents set refunded_cents = refunded_cents + $2 where id = $1`, [c.pi, d]); await webhook(c, await enStripe(c)); };
    // La primera, por el caso de la persona (Colas); otra más en la misma orden, por el mismo motor con su llave.
    const cortesia = async (c, monto, perdida) => { P.perdida = perdida; let r; try {
        if (!(await devs(c.pago)).length) r = await decidir(await caso(c, u), await opcion(c.op, 'cortesia'), monto);
        else { r = await D.tx(async (k) => { await app('apps/web/lib/acceso-db.ts').ponerAcceso(k, { sistema: 'prueba' }); return CO.anotarDevolucionPago(k, { paymentId: c.pago, centavos: Math.round(Number(monto) * 100), actorId: staff, motivo: 'Otra cortesía', idem: `prueba-${crypto.randomUUID()}`, conservar: true, por: 'admin' }); }); if (r.ok) await CO.ejecutarDevolucionPago(r.id); }
      } finally { P.perdida = false; }
      const d = (await devs(c.pago)).at(-1); if (!d || d.st !== (perdida ? 'pending' : 'done')) throw new Error(`cortesía: ${JSON.stringify([r, d])}`); return d.id; };
    const vuelta = async (cx) => { await CX.procesarCancelacion(cx, { ordenes: 20, ms: 20000 }); return (await q1(`select status as st from event_cancellations where id = $1::bigint`, [cx])).st; };
    const cancelar = async (v) => { const r = await CX.cancelarEvento({ tipo: 'admin', userId: staff, cities: ['hzl'] }, v.id, 'event', null, 'admin', 'Se canceló en la prueba'); if (!r.ok) throw new Error(JSON.stringify(r.msg)); return r.cx; };
    const barrer = async (...rf) => { for (const x of rf) await CO.ejecutarDevolucionPago(x); };
    const todo = async (c, cx, m) => { const st = await vuelta(cx), d = await devs(c.pago), s = d.reduce((a, x) => a + x.amt, 0), e = await enStripe(c); ok(st === 'done' && e === 3000 && d.every((x) => x.st === 'done') && await boletosDe(c.op) === 'refunded,refunded', `${m}: a la persona le vuelven los $30 exactos (Stripe ${e}, nuestras ${d.map((x) => x.amt).join(' + ')} = ${s})`); };
    { const v = await evento(9), c = await comprar(u, v, pm, 2), rf = await cortesia(c, '9.00', true); await webhook(c, 900); await webhook(c, 900);
      const p = await previo(c.op); ok(!p.opciones.length && /en camino/.test(p.aviso?.es ?? '') && /on its way/.test(p.aviso?.en ?? ''), `el aviso de Stripe llegó antes que el cierre (y repetido): la hoja del equipo no ofrece nada y dice por qué (${p.opciones.map((x) => `${x.k} ${x.monto}`).join() || p.aviso?.es})`);
      const cx = await cancelar(v); ok(await vuelta(cx) === 'running' && (await devs(c.pago)).length === 1 && await boletosDe(c.op) === 'valid,valid', `al cancelar, esa orden espera a otra vuelta sin tocarse (${(await devs(c.pago)).map((x) => x.amt).join(' + ')}; ${await boletosDe(c.op)})`);
      const al = () => q1(`select count(*)::int as n from money_alerts where kind = 'refund_stuck' and subject_id = $1`, [rf]);
      const n0 = (await al()).n, k = await D.db().connect(); try { await k.query('begin'); await k.query(`set local session_replication_role = replica`); await k.query(`update refunds set sent_at = now() - interval '11 minutes' where id = $1::bigint`, [rf]); await k.query('commit'); } finally { k.release(); }
      await vuelta(cx); await vuelta(cx); ok(n0 === 0 && (await al()).n === 1, `si pasan 10 min sin confirmarse, el equipo de dinero lo ve, una vez (${n0} → ${(await al()).n})`);
      await barrer(rf); await webhook(c, 900); await todo(c, cx, 'aviso antes del cierre y repetido después'); }
    { const v = await evento(9), c = await comprar(u, v, pm, 2); await cortesia(c, '9.00', false); await webhook(c, 900); await todo(c, await cancelar(v), 'aviso después del cierre'); }
    { const v = await evento(9), c = await comprar(u, v, pm, 2); await cortesia(c, '9.00', false); await todo(c, await cancelar(v), 'sin aviso de Stripe'); }
    { const v = await evento(9), c = await comprar(u, v, pm, 2); await cortesia(c, '9.00', false); await webhook(c, 900); const b = await cortesia(c, '6.00', true); await webhook(c, 1500); const cx = await cancelar(v), st = await vuelta(cx); await barrer(b); ok(st === 'running', 'dos cortesías, la segunda sin cerrar: espera'); await todo(c, cx, 'dos cortesías, una cerrada y otra no'); }
    { const v = await evento(9), c = await comprar(u, v, pm, 2), a = await cortesia(c, '9.00', true), r = await D.tx(async (k) => { await app('apps/web/lib/acceso-db.ts').ponerAcceso(k, { sistema: 'prueba' }); return CO.anotarDevolucionPago(k, { paymentId: c.pago, centavos: 600, actorId: staff, motivo: 'Otra cortesía', idem: `prueba-${crypto.randomUUID()}`, conservar: true, por: 'admin' }); });
      ok(!r.ok && (await devs(c.pago)).length === 1, `con una cortesía en camino no se anota otra (${r.msg?.es})`);
      const cx = await cancelar(v); await vuelta(cx); await barrer(a); await todo(c, cx, 'en camino, hecha por Stripe y sin su aviso'); }
    { // Panel de Stripe + una nuestra sin cerrar. $10 desde el panel y $9 nuestros: la diferencia ($19) no dice cuál es cuál.
      const v = await evento(9), c = await comprar(u, v, pm, 2), a = await cortesia(c, '9.00', true); await panelStripe(c, 1000); const cx = await cancelar(v), s1 = await vuelta(cx), e1 = await enStripe(c); await barrer(a); await webhook(c, e1);
      ok(s1 === 'running' && e1 === 1900, `una desde el panel de Stripe y otra nuestra sin cerrar: no se recorta a ciegas (${s1}, ${e1})`); await todo(c, cx, 'panel de Stripe + una nuestra sin cerrar'); }
    { // $4 del panel, y $9 nuestros que Stripe todavía no hizo: no caben en los $4, así que la cuenta es exacta ya.
      const v = await evento(9), c = await comprar(u, v, pm, 2), k = await caso(c, u); await panelStripe(c, 400); P.muda = true; await decidir(k, await opcion(c.op, 'cortesia'), '9.00'); P.muda = false; const a = (await devs(c.pago)).at(-1).id, cx = await cancelar(v), st = await vuelta(cx); await barrer(a);
      ok(st === 'done' && await enStripe(c) === 3000, `una del panel de Stripe más chica que la nuestra: no hay duda y vuelve justo lo que falta (${st}, ${await enStripe(c)})`); }
    { // El rol de la app (sin saltarse RLS): un solo aviso, el del equipo.
      const { Pool } = require(require.resolve('pg', { paths: [require('path').join(ENT.RAIZ, 'apps/web')] })), pool = new Pool({ connectionString: ENT.DBURL, max: 6, options: '-c role=tolatino_app' }); 
      const txA = async (f) => { const k = await pool.connect(); try { await k.query('begin'); const r = await f(k); await k.query('commit'); return r; } catch (e) { await k.query('rollback').catch(() => 0); throw e; } finally { k.release(); } };
      const S2 = { ...STUBS, 'apps/web/lib/db.ts': { ...D, db: () => pool, tx: txA } };
      const B = (r) => cargarApp(r, S2, DE ? { ref: DE } : {}), quien = (await pool.query('select current_user as u')).rows[0].u, C2 = B('apps/web/lib/cobros.ts'), D2 = B('apps/web/lib/boletos-despues.ts');
      const v = await evento(9), r = [];
      for (const [k, monto] of [['cortesia', '5.00'], ['normal', null]]) { const c = await comprar(u, v, pm), cs = await caso(c, u); P.muda = true; await decidir(cs, await opcion(c.op, k), monto); P.muda = false; const rf = (await devs(c.pago)).at(-1).id, n0 = AVISOS.length;
        await (k === 'normal' ? D2.cerrarDevolucionBoletos(rf, `re_rol_${rf}`) : C2.cerrarDevolucionPago(rf, `re_rol_${rf}`)); r.push(AVISOS.slice(n0).filter((y) => y[0] === 'avisar' && y[1] === u).map((y) => y[2]).join()); }
      await pool.end(); ok(quien === 'tolatino_app' && r.join(' ') === 'bol_dev_equipo bol_dev_equipo', `con el rol de la app (${quien}), cada devolución del equipo da su aviso y solo ese (${r.join(' · ')})`); }
    { // «Sigue valiendo» solo con la orden confirmada y un boleto válido.
      const v = await evento(9), c = await comprar(u, v, pm);
      await q(`insert into payments (operation_id, business_id, city_id, user_id, kind, amount_cents, fee_cents, status, stripe_payment_intent, captured_at, simulated, seq) select operation_id, business_id, city_id, user_id, kind, amount_cents, fee_cents, status, stripe_payment_intent || '_b', now(), simulated, 2 from payments where id = $1::bigint`, [c.pago]);
      const viva = await opcion(c.op, 'repetido'); await q(`update tickets set status = 'used' where operation_id = $1::bigint`, [c.op]); const usada = await opcion(c.op, 'repetido');
      await q(`update tickets set status = 'void', void_reason = 'El cobro no se completó' where operation_id = $1::bigint`, [c.op]); await q(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'system' where id = $1::bigint`, [c.op]);
      const nula = await opcion(c.op, 'repetido');
      ok(/sigue valiendo/.test(viva?.dice.es ?? '') && /stays valid/.test(viva.dice.en), `orden viva con dos cobros: el boleto sigue valiendo («${viva?.dice.es}»)`);
      ok(usada && !/valiendo/.test(usada.dice.es) && !/valid/.test(usada.dice.en) && /organizador conserva/.test(usada.dice.es), `con el boleto ya usado no se dice que vale («${usada?.dice.es}»)`);
      ok(nula && !/valiendo|conserva/.test(nula.dice.es) && !/stays valid|keeps/.test(nula.dice.en), `orden anulada y cobrada dos veces: ni que vale ni que el organizador conserva («${nula?.dice.es}»)`); }
  });
  await seccion('9', async () => {
    console.log('9 · Lo que falta por devolver: disputa ganada, segundo cobro, tras una cortesía, cambio de fecha y el monto del panel');
    const DE9 = app('apps/web/lib/boletos-despues.ts'), CX = app('apps/web/lib/evt-cambios.ts'), CO = app('apps/web/lib/cobros.ts'), ST = app('apps/web/lib/stripe-eventos.ts'), DI = app('apps/web/lib/disputas.ts');
    const u = await persona('Lina'), pm = await tarjeta(u, true);
    const enStripe = async (c) => (await q1(`select refunded_cents as d from sim_intents where id = $1`, [c.pi])).d;
    const webhook = (c, dev) => ST.aplicar({ id: `evt_${crypto.randomUUID()}`, type: 'charge.refunded', data: { object: { payment_intent: c.pi, amount_refunded: dev } } });
    const sinReglas = async (sql, p) => { const k = await D.db().connect(); try { await k.query('begin'); await k.query('set local session_replication_role = replica'); await k.query(sql, p); await k.query('commit'); } catch (x) { await k.query('rollback'); throw x; } finally { k.release(); } };
    const cancelar = async (v, alcance = 'event', f = null) => { const r = await CX.cancelarEvento({ tipo: 'admin', userId: staff, cities: ['hzl'] }, v.id, alcance, f, 'admin', 'Se canceló en la prueba'); if (!r.ok) throw new Error(JSON.stringify(r.msg)); return r.cx; };
    // El barrido entero: lo que falta por anotar y, después, la pasarela.
    const barrer = async () => { for (const f of [() => CX.barrerCancelaciones(), () => app('apps/web/lib/boletos-deuda.ts').barrerDeudas?.()]) try { await f(); } catch (e) { console.log(`    (barrido: ${e.message})`); } for (const r of (await q(`select r.id::text, exists (select 1 from ticket_refund_lines l where l.refund_id = r.id) as b from refunds r join payments p on p.id = r.payment_id where p.business_id = $1 and r.status = 'pending' and r.manual_at is null order by r.id`, [NEG])).rows) await (r.b ? DE9.ejecutarDevolucion(r.id) : CO.ejecutarDevolucionPago(r.id, { barrido: true })); };
    const disputar = async (c) => { const r = await DI.simularDisputa(c.pago, 'product_not_received'); if (!r.ok) throw new Error(r.msg); return (await q1(`select id::text, stripe_dispute_id as sid from disputes where payment_id = $1::bigint order by disputes.id desc limit 1`, [c.pago])); };
    const sola = async (c, m, total = 1500) => { const e = await enStripe(c), d = (await devs(c.pago)).filter((x) => x.st === 'done').reduce((a, x) => a + x.amt, 0); ok(e === total && d === total, `${m}: a la persona le vuelve ${total} una sola vez (Stripe ${e}, nuestras ${d})`); };
    const nada = async (v, m) => { const l = await libro(v.f); ok(l.base === 0, `${m}: el organizador recibe $0 (${JSON.stringify(l)})`); };
    const avisosA = (n0, quien) => AVISOS.slice(n0).filter((y) => ['avisar', 'avisarNegocio'].includes(y[0]) && y[1] === quien);
    { // Se cancela con la disputa abierta y después se gana; el banco repite el aviso; el barrido corre dos veces.
      const v = await evento(9), c = await comprar(u, v, pm), d = await disputar(c); await cancelar(v); const n0 = AVISOS.length;
      const a0 = (await previo(c.op)).aviso; await DI.cerrarDisputa(d.sid, 'won'); const a1 = (await previo(c.op)).aviso; await Promise.all([DI.cerrarDisputa(d.sid, 'won'), DI.cerrarDisputa(d.sid, 'won')]); await barrer(); await barrer(); await DI.cerrarDisputa(d.sid, 'won'); await barrer();
      await sola(c, 'disputa, cancelar, ganarla (repetido)'); await nada(v, 'disputa ganada de un evento cancelado');
      const biz = avisosA(n0, NEG).filter((y) => y[2] === 'biz_dispute_end').map((y) => y[3].resultado), per = avisosA(n0, u).map((y) => [y[2], y[3].porque?.es ?? '']);
      ok(biz.length && biz.every((x) => /vuelve a la persona/.test(x.es) && !/se queda/.test(x.es) && /goes back/.test(x.en)), `al organizador no se le dice que el dinero se queda («${biz[0]?.es}»)`);
      ok(per.length === 1 && per[0][0] === 'bol_vuelve' && /disputa/.test(per[0][1]) && /se canceló/.test(per[0][1]), `la persona lee por qué le vuelve, una vez (${JSON.stringify(per)})`);
      ok(/Si el banco nos da la razón/.test(a0?.es ?? '') && /\$15/.test(a1?.es ?? '') && /razón en la disputa/.test(a1?.es ?? '') && a1.en, `la hoja del equipo lo dice antes y después («${a0?.es}» → «${a1?.es}»)`);
      ok((await q1(`select count(*)::int as n from audit_entries where action = 'disputa.devuelta' and target_id = $1`, [d.id])).n === 1, 'y queda una vez en la auditoría'); }
    { const v = await evento(9), c = await comprar(u, v, pm), d = await disputar(c); await DI.cerrarDisputa(d.sid, 'won'); await cancelar(v); await barrer(); await DI.cerrarDisputa(d.sid, 'won'); await barrer(); await sola(c, 'ganarla y después cancelar'); await nada(v, 'ganada antes de cancelar'); }
    { // El proceso se cayó: la disputa quedó ganada sin nada anotado.
      const v = await evento(9), c = await comprar(u, v, pm), d = await disputar(c); await cancelar(v); await sinReglas(`update disputes set status = 'won', closed_at = now() where id = $1::bigint`, [d.id]); await barrer(); await barrer(); await sola(c, 'el proceso se cayó: la anota el barrido'); }
    { // Una cortesía de $5 antes: vuelven los $10 que quedan.
      const v = await evento(9), c = await comprar(u, v, pm); await decidir(await caso(c, u), await opcion(c.op, 'cortesia'), '5.00'); const d = await disputar(c); await cancelar(v); await DI.cerrarDisputa(d.sid, 'won'); await barrer(); await sola(c, 'con una cortesía antes'); await nada(v, 'cortesía + disputa ganada'); }
    { // En duda: Stripe hizo la cortesía y no la cerramos; se espera y luego vuelve lo exacto.
      const v = await evento(9), c = await comprar(u, v, pm); P.perdida = true; await decidir(await caso(c, u), await opcion(c.op, 'cortesia'), '5.00'); P.perdida = false; await webhook(c, 500); const d = await disputar(c); await cancelar(v); await DI.cerrarDisputa(d.sid, 'won');
      const n = (await devs(c.pago)).length; await barrer(); await webhook(c, 500); await barrer(); ok(n === 1, `con una devolución sin confirmar, al ganar no se decide a ciegas (${n})`); await sola(c, 'en duda'); }
    { // Stripe no hizo la devolución de la cancelación y el equipo la pagó por fuera: la hoja no ofrece mandarla otra vez.
      const v = await evento(9), c = await comprar(u, v, pm); P.muda = true; await cancelar(v); P.muda = false; const rf = (await devs(c.pago)).find((x) => x.st === 'pending').id; await DE9.fallarDevolucionBoletos(rf, 'consulta_fallido');
      const antes = (await previo(c.op)).opciones.length; await sinReglas(`update refunds set outside_at = now() where id = $1::bigint`, [rf]); const des = await previo(c.op);
      ok(antes === 1 && des.opciones.length === 0, `lo que ya se pagó por fuera no se ofrece otra vez (antes ${antes}, después ${des.opciones.length})`); }
    { // La devolución de la cancelación ya iba y Stripe la rechazó por la disputa: al ganarla se hace otra vez, con las líneas de la primera.
      const v = await evento(9), c = await comprar(u, v, pm); await decidir(await caso(c, u), await opcion(c.op, 'cortesia'), '5.00'); P.muda = true; await cancelar(v); const rf = (await devs(c.pago)).find((x) => x.st === 'pending').id; const d = await disputar(c); P.muda = false; await DE9.fallarDevolucionBoletos(rf, 'consulta_fallido');
      await DI.cerrarDisputa(d.sid, 'won'); await barrer(); await barrer(); await sola(c, 'cancelar, Stripe no la hizo por la disputa, ganarla'); await nada(v, 'devuelta otra vez por el sistema'); }
    const mover = async (v) => { const x = await q1(`select ((now() at time zone 'America/New_York')::date + 12)::text as d`), r = await CX.moverFecha({ tipo: 'admin', userId: staff, cities: ['hzl'] }, v.f, { dia: x.d, h0: 1200, h1: 1380 }); if (!r.ok) throw new Error(JSON.stringify(r.msg)); };
    { const v = await evento(9), c = await comprar(u, v, pm); await mover(v); P.muda = true; const e = await CX.elegirCambio(u, c.numero, 'refund'); const rf = (await devs(c.pago))[0].id, d = await disputar(c); P.muda = false; await DE9.fallarDevolucionBoletos(rf, 'consulta_fallido');
      const n0 = AVISOS.length; await DI.cerrarDisputa(d.sid, 'won'); await barrer(); await barrer(); ok(e.ok, 'cambió de fecha y pidió su dinero'); await sola(c, 'lo pidió por el cambio de fecha antes de la disputa');
      ok(avisosA(n0, NEG).some((y) => y[2] === 'biz_dispute_end' && /cambio de fecha/.test(y[3].resultado.es)), 'y el organizador lee que ese dinero vuelve a la persona'); }
    { const v = await evento(9), c = await comprar(u, v, pm), d = await disputar(c), n0 = AVISOS.length; await DI.cerrarDisputa(d.sid, 'won'); await barrer(); ok(!(await devs(c.pago)).length && avisosA(n0, NEG).some((y) => /se queda/.test(y[3].resultado?.es ?? '')), 'ganada con el evento en pie: no se devuelve nada y el dinero se queda'); }
    { const v = await evento(9), c = await comprar(u, v, pm), d = await disputar(c); await cancelar(v); await DI.cerrarDisputa(d.sid, 'lost'); await barrer(); ok(!(await devs(c.pago)).length, 'perdida: la devolvió el banco, aquí nada'); }
    { // Una orden con dos cobros en una fecha cancelada.
      const v = await evento(9), c = await comprar(u, v, pm);
      await q(`insert into sim_intents select (jsonb_populate_record(z, jsonb_build_object('id', z.id || '_b', 'refunded_cents', 0))).* from sim_intents z where z.id = $1`, [c.pi]);
      const p2 = (await q1(`insert into payments (operation_id, business_id, city_id, user_id, kind, amount_cents, fee_cents, status, stripe_payment_intent, captured_at, simulated, seq, transfer_group) select operation_id, business_id, city_id, user_id, kind, amount_cents, fee_cents, status, stripe_payment_intent || '_b', now(), simulated, 2, transfer_group from payments where id = $1::bigint returning id::text`, [c.pago])).id;
      const g = (await CX.cambiosPanel(NEG, v.id, true)).fechas[0].monto; await cancelar(v); await barrer(); await barrer(); const d2 = await devs(p2);
      ok(g === 3000 && d2.length === 1 && d2[0].amt === 1500 && d2[0].st === 'done' && await enStripe({ pi: `${c.pi}_b` }) === 1500, `dos cobros: vuelven los dos y el panel lo había dicho (${g}; ${JSON.stringify(d2)})`); await sola(c, 'el primero, también'); await nada(v, 'dos cobros'); }
    { // Quien cancela tras una cortesía parcial: lo que queda, exacto; de uno en uno también.
      const v = await evento(9), c = await comprar(u, v, pm, 2), cods = (await q(`select code from tickets where operation_id = $1::bigint order by tickets.id`, [c.op])).rows.map((x) => x.code); await decidir(await caso(c, u), await opcion(c.op, 'cortesia'), '9.00');
      const p = await DE9.previoCancelar(u, c.numero, true), r = await DE9.cancelarBoletos(u, c.numero, cods, crypto.randomUUID()); ok(r.ok && r.monto === Math.min(2100, 3000 - c.fee) && p.total === r.monto && p.resto === 2100, `cancela tras una cortesía de $9: recibe lo que queda y la hoja lo dijo (${r.ok ? r.monto : r.msg.es}; hoja ${p.total})`); await sola(c, 'tras la cortesía', 900 + (r.monto ?? 0));
      const w = await comprar(u, v, pm, 2), cw = (await q(`select code from tickets where operation_id = $1::bigint order by tickets.id`, [w.op])).rows.map((x) => x.code); await decidir(await caso(w, u), await opcion(w.op, 'cortesia'), '20.00'); const uno = 1500 - w.fee / 2;
      const r1 = await DE9.cancelarBoletos(u, w.numero, [cw[1]], crypto.randomUUID()), r2 = await DE9.cancelarBoletos(u, w.numero, [cw[0]], crypto.randomUUID()); ok(r1.ok && r1.monto === Math.min(1000, uno) && !r2.ok && await enStripe(w) === 3000, `queda $10: el primero los recibe y al segundo se le dice que no queda nada (${JSON.stringify([r1.monto, r2.msg?.es])})`);
      const z = await comprar(u, v, pm, 1), cz = (await q1(`select code from tickets where operation_id = $1::bigint`, [z.op])).code; await decidir(await caso(z, u), await opcion(z.op, 'cortesia'), '5.00'); const rz = await DE9.devolverDesdePanel(NEG, dueno, z.numero, [cz], crypto.randomUUID()); ok(rz.ok && rz.monto === 1000 && await enStripe(z) === 1500, `el organizador devuelve tras una cortesía: lo que queda (${rz.ok ? rz.monto : rz.msg.es})`); }
    { // «Cambió de fecha → devolución» con otra devolución que Stripe no confirma: se dice, queda pedida y se termina sola.
      const v = await evento(9), c = await comprar(u, v, pm, 2); P.perdida = true; await decidir(await caso(c, u), await opcion(c.op, 'cortesia'), '9.00'); P.perdida = false; await webhook(c, 900); await mover(v); const n0 = AVISOS.length;
      const r = await CX.elegirCambio(u, c.numero, 'refund').catch((e) => ({ lanzo: e.message })), o1 = await CX.cambioOrden(u, c.numero), r2 = await CX.elegirCambio(u, c.numero, 'refund').catch((e) => ({ lanzo: e.message }));
      ok(r.ok && r.espera && r2.ok && r2.espera && o1.movido.eleccion === 'refund' && o1.movido.espera && !o1.movido.puede, `queda pedida y la orden lo dice (${JSON.stringify([r, r2.lanzo ?? r2.ok, o1.movido?.espera])})`);
      await barrer(); await webhook(c, 900); await barrer(); await barrer(); await sola(c, 'pedida mientras otra no se confirmaba', 3000); ok(await boletosDe(c.op) === 'refunded,refunded' && avisosA(n0, u).filter((y) => y[2] === 'evt_devolucion_total').length === 1 && !(await CX.cambioOrden(u, c.numero)).movido.espera, 'sin que vuelva a pedirla, con un solo aviso'); }
    { // «Resolver a mano» una nuestra ya mandada que Stripe pudo hacer: la base no deja sin una consulta que diga que no.
      const v = await evento(9), c = await comprar(u, v, pm, 2); P.perdida = true; await decidir(await caso(c, u), await opcion(c.op, 'cortesia'), '9.00'); P.perdida = false; await webhook(c, 900); const rf = (await devs(c.pago))[0].id;
      await sinReglas(`update refunds set sent_at = now() - interval '30 minutes', last_sent_at = now() - interval '30 minutes' where id = $1::bigint`, [rf]);
      const mano = () => q(`update refunds set manual_at = now(), manual_by = $2::uuid, manual_note = 'Lo pagamos por fuera' where id = $1::bigint`, [rf, staff]).then(() => 'entró', (e) => e.message.split(':')[0]);
      const a = await mano(); ok(a === 'dinero_a_mano_en_duda', `en duda y sin preguntar a Stripe no se marca a mano (${a})`);
      if (a !== 'entró') { await q(`insert into gateway_checks (subject_kind, subject_id, lookup, origin, result, found_n) values ('refunds', $1::bigint, 'refunds:prueba', 'barrido', 'hecho', 1)`, [rf]); const b = await mano(); await q(`insert into gateway_checks (subject_kind, subject_id, lookup, origin, result, found_n) values ('refunds', $1::bigint, 'refunds:prueba', 'barrido', 'no_hallado', 0)`, [rf]); const z = await mano(); ok(b === 'dinero_a_mano_en_duda' && z === 'entró', `si Stripe dice que la hizo, tampoco; si dice que no, sí (${b} → ${z})`); } }
    { // Una serie con una fecha en curso: el panel dice lo que vuelve de verdad.
      const v = await evento(9), c1 = await comprar(u, v, pm), c2 = await comprar(u, v, pm, 2); await decidir(await caso(c2, u), await opcion(c2.op, 'cortesia'), '9.00'); const w = await persona('Beto'), pw = await tarjeta(w, true), c3 = await comprar(w, v, pw); await disputar(c3);
      await sinReglas(`update event_dates set starts_at = now() - interval '1 hour', doors_at = now() - interval '2 hours', ends_at = now() + interval '2 hours' where id = $1::bigint`, [v.f]); await q(`update tickets set status = 'used' where operation_id = $1::bigint`, [c1.op]);
      const f = (await CX.cambiosPanel(NEG, v.id, true)).fechas[0], antes = 900; await cancelar(v); await barrer(); const real = await enStripe(c1) + await enStripe(c2) + await enStripe(c3) - antes, k = (await CX.cambiosPanel(NEG, v.id, true)).cancelacion;
      ok(f.empezo && f.cae && f.monto === real && real === 3600 && f.personas === 2 && k.devuelto === real, `en curso, con una cortesía y una en disputa: el panel dice ${f.monto}, vuelven ${real} y después cuenta ${k.devuelto} (${f.personas} personas)`); }
    { // EVT-31 · Quien canceló antes uno de sus boletos (su cargo ya no vuelve), una sin nada por devolver y una en disputa: ni se suman ni se cuentan.
      const v = await evento(9), c1 = await comprar(u, v, pm, 2), t1 = (await q1(`select code from tickets where operation_id = $1::bigint order by tickets.id limit 1`, [c1.op])).code, r = await DE9.cancelarBoletos(u, c1.numero, [t1], crypto.randomUUID());
      const w = await persona('Lalo'), pw = await tarjeta(w, true), c2 = await comprar(w, v, pw); await decidir(await caso(c2, w), await opcion(c2.op, 'cortesia'), '15.00'); const y = await persona('Rosa'), c3 = await comprar(y, v, await tarjeta(y, true)); await disputar(c3); const c4 = await comprar(y, v, await tarjeta(y, true));
      const antes = await enStripe(c1) + await enStripe(c2) + await enStripe(c4), f = (await CX.cambiosPanel(NEG, v.id, true)).fechas[0], f0 = (await CX.cambiosPanel(NEG, v.id, false)).fechas[0]; await cancelar(v); await barrer();
      const real = await enStripe(c1) + await enStripe(c2) + await enStripe(c4) - antes; ok(r.ok && f.monto === real && real === 3000 && f.ordenes === 2 && f0.ordenes === 2 && f0.monto === null, `la hoja de cancelar promete ${f.monto} a ${f.ordenes} compras y vuelven ${real} (Stripe ya había devuelto ${antes})`); }
    { // EVT-32 · «Sigue valiendo» se decide al leer, no cuando se hizo.
      const lee = async (c, id) => { const o = (await BO.ordenBoletos(u, c.numero, true)).devoluciones.find((x) => x.que)?.que, p = (await DE9.despuesPanel(NEG, id, true)).devoluciones.find((x) => x.num === c.numero && x.que)?.que; return { o, p: p?.es, en: p?.en }; };
      const v = await evento(9), c = await comprar(u, v, pm); await decidir(await caso(c, u), await opcion(c.op, 'cortesia'), '5.00'); const a = await lee(c, v.id); await cancelar(v); const b = await lee(c, v.id);
      ok(/El boleto sigue valiendo/.test(a.o) && a.o === a.p && /stays valid/.test(a.en), `cortesía con el evento en pie («${a.o}»)`);
      ok(/Cortesía de [$]5/.test(b.o) && !/valiendo/.test(b.o) && b.o === b.p && !/valid/.test(b.en) && /organizador no se le descuenta/.test(b.o), `cancelado después: ni la orden ni el panel dicen que vale («${b.o}»)`);
      const v2 = await evento(9), d1 = await comprar(u, v2, pm), d2 = await comprar(u, v2, pm); await decidir(await caso(d2, u), await opcion(d2.op, 'repetido')); const g = await lee(d2, v2.id); await q(`update tickets set status = 'used' where operation_id = $1::bigint`, [d1.op]); const h = await lee(d2, v2.id); await cancelar(v2); const k = await lee(d2, v2.id);
      ok(g.o?.includes(`La compra ${d1.numero} sigue valiendo`) && !/valiendo/.test(h.o) && /organizador conserva/.test(h.o) && !/valiendo|conserva/.test(k.o) && k.o === k.p, `la compra repetida, igual: viva, usada y cancelada («${g.o}» · «${h.o}» · «${k.o}»)`); }
  });
  await seccion('10', async () => {
    console.log('10 · En varios días, cada boleto dice SU día');
    const u = await persona('Toño'), pm = await tarjeta(u, true), PS = app('apps/web/lib/pases/pases.ts');
    const tk = JSON.stringify(['jue', 'vie', 'sab', 'pase'].map((id, i) => ({ id, n: { es: `Boleto ${id}`, en: `Ticket ${id}` }, s: { es: '', en: '' }, p: 1500, cap: 100, off: false, ...(i < 3 ? { dy: i } : {}) })));
    const id = (await q1(`insert into events (slug, city_id, business_id, format, title, kind, span_days, start_date, start_min, end_min, entry, status, submitted_at, approved_at, doors_before_min, min_age, tickets_cfg, tables_cfg, addons_cfg, door_caps)
      values ('', 'hzl', $1, 'noche', $2::jsonb, 'span', 3, (now() at time zone 'America/New_York')::date + 8, 1200, 1380, 'tickets', 'live', now(), now(), 60, 0, $3::jsonb, '[]', '[]', '{}'::jsonb) returning id::text`, [NEG, JSON.stringify({ es: `Feria ${RUN}`, en: `Fair ${RUN}` }), tk])).id;
    await q(`select evt_sincronizar_fechas($1::bigint)`, [id]); const fecha = (await q1(`select evt_ancla($1::bigint)::text as f`, [id])).f;
    const F = (await q(`select local_date::text as d, to_char(starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as s, to_char(ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as e from event_dates where event_id = $1::bigint order by day_index`, [id])).rows;
    const compra = async (ks) => { const T = Object.fromEntries((await q(`select cfg_key as k, id::text from ticket_types where event_id = $1::bigint`, [id])).rows.map((x) => [x.k, x.id])); const a = await BO.apartar(u, { fecha, boletos: ks.map((k) => ({ id: T[k], q: 1 })), mesa: null, extras: [], codigo: null }), r = await BO.pagarBoletos(u, a.apartado, pm, [], 'pruebas'); if (!r.ok) throw new Error(JSON.stringify(r.msg)); return r.numero; };
    const n0 = AVISOS.length, a = await compra(['jue']), oa = await BO.ordenBoletos(u, a, true), av = AVISOS.slice(n0).find((x) => x[2] === 'bol_comprado')?.[3].cuando.es, C = app('apps/web/lib/evt-comun.ts');
    ok(oa.evento.dia === F[0].d && !oa.evento.rango && oa.evento.start === F[0].s && oa.evento.end === F[0].e && oa.evento.dias?.length === 1, `la orden del jueves dice el jueves, y el calendario también (${oa.evento.dia} ${oa.evento.rango ?? ''} ${oa.evento.start})`);
    ok(av === C.cuandoBi(F[0].d, 1200).es, `el aviso de la compra, también (${av})`);
    const b = await BO.miBoleto(u, oa.boletos[0].code, true), t = (await q1(`select id::text from tickets where code = $1`, [oa.boletos[0].code])).id, ps = await PS.contenidoPase({ tid: t, serial: 'x', version: 1, voided: false, why: null });
    ok(b.evento.dia === F[0].d && new Date(ps.c.inicio).getTime() === new Date(F[0].s).getTime() && new Date(ps.c.fin).getTime() === new Date(F[0].e).getTime(), `el boleto y su pase de Wallet, también (${b.evento.dia}, ${ps.c.inicio} a ${ps.c.fin})`);
    const m = (await BO.misBoletos(u, true)).proximos.find((x) => x.numero === a); ok(m?.dia === F[0].d, `Mis boletos, también (${m?.dia})`);
    const z = await BO.ordenBoletos(u, await compra(['jue', 'sab']), true), p = await BO.ordenBoletos(u, await compra(['pase']), true);
    ok(z.evento.dias?.map((x) => x.dia).join() === [F[0].d, F[2].d].join() && z.boletos.map((x) => x.suDia?.dia).sort().join() === [F[0].d, F[2].d].join(), `jueves y sábado en una orden: cada uno su día, sin el viernes (${JSON.stringify(z.evento.dias?.map((x) => x.dia))})`);
    ok(p.evento.dias?.length === 3 && !!p.evento.rango && p.boletos[0].suDia === null, `un pase: los tres días (${p.evento.rango})`);
    { const c = await D.db().connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(`update event_dates set doors_at = doors_at - interval '9 days', starts_at = starts_at - interval '9 days', ends_at = ends_at - interval '9 days' where event_id = $1::bigint and day_index = 0`, [id]); await c.query('commit'); } finally { c.release(); } }
    const y = await BO.misBoletos(u, true); ok(y.pasados.some((x) => x.numero === a) && !y.proximos.some((x) => x.numero === a), 'pasado su día, el del jueves va a Pasados aunque el evento siga');
  });
  await seccion('11', async () => {
    console.log('11 · S-69 · El dinero de un evento es de quien tiene «Cobros»');
    const DE9 = app('apps/web/lib/boletos-despues.ts'), CX = app('apps/web/lib/evt-cambios.ts'), v = await evento(9), u = await persona('Nora'), pm = await tarjeta(u, true), c = await comprar(u, v, pm, 2), t0 = (await q1(`select code from tickets where operation_id = $1::bigint order by tickets.id limit 1`, [c.op])).code;
    const c2 = await comprar(u, v, pm); await decidir(await caso(c2, u), await opcion(c2.op, 'cortesia'), '4.37'); await DE9.devolverDesdePanel(NEG, dueno, c.numero, [t0], crypto.randomUUID());
    const mira = async (cobra) => ({ v: await BO.ventasPanel(NEG, v.id, null, cobra), d: await DE9.despuesPanel(NEG, v.id, cobra), x: await CX.cambiosPanel(NEG, v.id, cobra) });
    const con = await mira(true), sin = await mira(false), l = await libro(v.f);
    // Los montos de este evento, en centavos o escritos: ninguno puede salir en lo que recibe la pantalla sin «Cobros» (el precio del boleto es público).
    const M = [l.gross, l.fee, l.gross - l.refunded, l.gross - l.refunded - l.fee, 437, con.x.fechas[0].monto], txt = JSON.stringify(sin), sale = M.filter((m) => new RegExp(`[:,\\[]${m}[,}\\]]`).test(txt));
    ok(!sale.length && !/4[.]37/.test(txt) && sin.v.dinero === null && sin.v.compradores.every((x) => x.devuelto === null) && sin.d.devoluciones.length === 2 && sin.d.devoluciones.every((x) => x.monto === null) && sin.x.fechas.every((x) => x.monto === null), `sin «Cobros» no sale ningún monto (salen: ${sale.join(', ') || 'ninguno'})`);
    ok(con.v.dinero?.bruto === l.gross - l.refunded && con.x.fechas[0].monto > 0 && con.d.devoluciones.some((x) => x.monto === 437), 'con «Cobros», como siempre');
    ok(sin.v.kpi.vendidos === con.v.kpi.vendidos && sin.v.kpi.ordenes === 2 && sin.v.compradores.length === 2 && sin.x.fechas[0].personas === 1, 'los conteos y los compradores se ven igual');
    await CX.cancelarEvento({ tipo: 'admin', userId: staff, cities: ['hzl'] }, v.id, 'event', null, 'admin', 'Prueba'); const k = await mira(false); ok(k.x.cancelacion.devuelto === null && k.x.cancelacion.ordenes > 0, 'cancelado: cuántas órdenes, sin el monto');
  });
  await seccion('12', async () => {
    console.log('12 · El conteo sin señal cuenta por la hora a la que pasó');
    const PU = app('apps/web/lib/puerta.ts'), SY = app('apps/web/lib/puerta-sync.ts'), PF = app('apps/web/lib/puerta-flujo.ts'), MIN = 60000;
    const sinReglas = async (sql, p) => { const k = await D.db().connect(); try { await k.query('begin'); await k.query('set local session_replication_role = replica'); await k.query(sql, p); await k.query('commit'); } catch (x) { await k.query('rollback'); throw x; } finally { k.release(); } };
    const libre = async (entry = 'free', caps = '{}', antes = null) => { const id = (await q1(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, doors_before_min, min_age, tickets_cfg, tables_cfg, addons_cfg, door_caps)
        values ('', 'hzl', $1, 'noche', $2::jsonb, (now() at time zone 'America/New_York')::date + 1, 1200, 1380, $3, 'live', now(), now(), 60, 0, '[]', '[]', '[]', $4::jsonb) returning id::text`, [NEG, JSON.stringify({ es: `Libre ${RUN}`, en: `Free ${RUN}` }), entry, caps])).id;
      await q(`select evt_sincronizar_fechas($1::bigint)`, [id]); const f = (await q1(`select id::text from event_dates where event_id = $1::bigint`, [id])).id;
      await antes?.(id, f); await sinReglas(`update event_dates set starts_at = now() - interval '2 hours', doors_at = now() - interval '3 hours', ends_at = now() + interval '3 hours' where id = $1::bigint`, [f]); return { id, f }; };
    const abrir = async (e, n = 'Principal') => { const s = await PU.abrirPuerta(dueno, e.f, n, null, null); if (!s.ok) throw new Error(JSON.stringify(s.msg)); await sinReglas(`update door_sessions set started_at = now() - interval '150 minutes' where id = $1::bigint`, [s.sesion]); return s.sesion; };
    const cont = (at, dir = 'in') => ({ id: crypto.randomUUID(), at, tipo: 'contar', dir, n: 1, entro: true, res: 'count' });
    const sube = (s, L, ahora = Date.now()) => SY.aplicarCola(dueno, s, null, ahora, L), dentro = async (f) => (await q1(`select inside_n as n, entered_n as e from event_dates where id = $1::bigint`, [f]));
    const por = (r) => (r.hechos ?? []).map((h) => `${h.estado}:${h.res ?? ''}:${h.resolucion ?? ''}`).join(' ');
    { const e = await libre(), s = await abrir(e), t = Date.now(), L = [cont(t - 9 * MIN), cont(t - 8 * MIN), cont(t - 7 * MIN), cont(t - 6 * MIN, 'out')];
      await PU.cerrarPuerta(await PU.accesoPuerta(dueno, s)); const r = await sube(s, L), a = await dentro(e.f), r2 = await sube(s, L), b = await dentro(e.f);
      ok(r.ok && r.hechos.every((h) => h.estado === 'ok' && h.resolucion === 'accepted') && a.e === 3 && a.n === 2, `la puerta se cerró desde el panel con 3 contados y 1 salida sin subir: entran (${por(r)}; adentro ${a.n})`);
      ok(r2.ok && r2.hechos.every((h) => h.estado === 'repetido') && b.e === 3 && b.n === 2, 'subirlos otra vez no cuenta dos veces'); }
    { const e = await libre(), s = await abrir(e); await sinReglas(`update events set door_close_after_min = 60 where id = $1::bigint`, [e.id]); const t = Date.now(); // cerró hace 60 min
      const r = await sube(s, [cont(t - 90 * MIN), cont(t - 80 * MIN), cont(t - 30 * MIN)]), a = await dentro(e.f);
      ok(por(r) === 'ok:count:accepted ok:count:accepted ok:door_closed:rejected' && a.e === 2, `contados antes de la hora de cerrar y subidos después: cuentan; el de después no, y dice por qué (${por(r)})`);
      const off = 40 * MIN, r2 = await sube(s, [cont(t - 90 * MIN - off)], Date.now() - off); ok(por(r2) === 'ok:count:accepted', `con el reloj del teléfono atrasado, vale la hora corregida (${por(r2)})`);
      const r3 = await sube(s, [cont(t - 65 * MIN)], Date.now() - off); ok(por(r3) === 'ok:door_closed:rejected', `y un reloj atrasado no cuela lo de después (${por(r3)})`); }
    { const e = await libre('free', '{"Principal": 2}'), s = await abrir(e), t = Date.now(); await PF.cambiarReglasAforo(NEG, dueno, e.id, { aforo: 2 }, 'Prueba');
      const r = await sube(s, [5, 4, 3, 2, 1].map((m) => cont(t - m * MIN))), m = await PF.monitorPuerta({ negocio: NEG, tipo: 'negocio' }, e.f).catch(() => null), a = await dentro(e.f), ctx = await PU.accesoPuerta(dueno, s);
      ok(r.ok && r.hechos.every((h) => h.resolucion === 'accepted') && a.n === 5, `aforo 2 y 5 contados sin señal: los 5 se quedan adentro (${por(r)})`);
      const li = (await q1(`select result as r from puerta_contar($1::uuid, $2::bigint, $3, 1, 'in')`, [crypto.randomUUID(), ctx.sesion, dueno])).r; ok(li === 'over_capacity', `con señal, no entra nadie más (${li})`); ok(m?.adentro === 5 && m.aforo === 2 && m.puertas[0].cap === 2, `y el panel recibe que se pasó (${m?.adentro} de ${m?.aforo})`); }
    { const w = await persona('Rita'), e = await libre('rsvp', '{}', async (id, f) => { await sinReglas(`update events set party_max = 3 where id = $1::bigint`, [id]); await q(`insert into rsvps (event_id, event_date_id, city_id, user_id, party, status) values ($1::bigint, $2::bigint, 'hzl', $3, 3, 'going')`, [id, f, w]); }), s = await abrir(e), t = Date.now(), rv = (await q1(`select id::text from rsvps where event_id = $1::bigint`, [e.id])).id;
      await PU.cerrarPuerta(await PU.accesoPuerta(dueno, s)); const x = (n, at) => ({ id: crypto.randomUUID(), at, tipo: 'rsvp', rsvp: rv, dir: 'in', n, entro: true, res: 'valid' });
      const r = await sube(s, [x(2, t - 5 * MIN), x(2, t - 4 * MIN), x(1, t - 3 * MIN), { ...cont(t - 2 * MIN) }]), n = (await q1(`select arrived_n as n from rsvps where id = $1::bigint`, [rv])).n;
      ok(por(r) === 'ok:valid:accepted ok:valid:accepted ok:already_used:rejected cerrada::' && n === 3, `los RSVP, igual: nunca más de los que son, y lo que no cuenta lo dice (${por(r)}; llegaron ${n})`); }
    { const e = await libre(), s = await abrir(e); await q(`update door_sessions set ended_at = now(), ended_by = 'revoked' where id = $1::bigint`, [s]); const r = await sube(s, [cont(Date.now() - 5 * MIN)]); ok(!r.ok && r.revocada && (await dentro(e.f)).n === 0, 'un teléfono revocado sigue sin subir nada');
      await sinReglas(`update door_revoked_devices set lifted_at = now(), lifted_kind = 'business' where business_id = $1 and lifted_at is null`, [NEG]); // S-67 · revocado, no abre otra hasta que se le permita
      const otro = await persona('Ajeno'), e2 = await libre(), s2 = await abrir(e2), r2 = await SY.aplicarCola(otro, s2, null, Date.now(), [cont(Date.now())]); ok(!r2.ok && r2.ajena, 'ni otra persona, la puerta que no es suya'); }
  });
  await seccion('13', async () => {
    console.log('13 · Seguridad · S-123: se cancela con el cobro en disputa; se espera al banco, y ganada, perdida o en parte vuelve lo exacto, una vez');
    const DE9 = app('apps/web/lib/boletos-despues.ts'), CX = app('apps/web/lib/evt-cambios.ts'), DI = app('apps/web/lib/disputas.ts'), DU = app('apps/web/lib/boletos-deuda.ts');
    const u = await persona('Nora'), pm = await tarjeta(u, true);
    const enStripe = async (pi) => (await q1(`select refunded_cents as d from sim_intents where id = $1`, [pi])).d;
    const sinReglas = async (sql, p) => { const k = await D.db().connect(); try { await k.query('begin'); await k.query('set local session_replication_role = replica'); await k.query(sql, p); await k.query('commit'); } catch (x) { await k.query('rollback'); throw x; } finally { k.release(); } };
    const cancelar = async (v) => { const r = await CX.cancelarEvento({ tipo: 'admin', userId: staff, cities: ['hzl'] }, v.id, 'event', null, 'admin', 'Se canceló en la prueba'); if (!r.ok) throw new Error(JSON.stringify(r.msg)); };
    const mover = async (v) => { const x = await q1(`select ((now() at time zone 'America/New_York')::date + 12)::text as d`), r = await CX.moverFecha({ tipo: 'admin', userId: staff, cities: ['hzl'] }, v.f, { dia: x.d, h0: 1200, h1: 1380 }); if (!r.ok) throw new Error(JSON.stringify(r.msg)); };
    const mandar = async () => { for (const r of (await q(`select r.id::text, exists (select 1 from ticket_refund_lines l where l.refund_id = r.id) as b from refunds r join payments p on p.id = r.payment_id where p.business_id = $1 and r.status = 'pending' and r.manual_at is null order by r.id`, [NEG])).rows) await (r.b ? DE9.ejecutarDevolucion(r.id) : app('apps/web/lib/cobros.ts').ejecutarDevolucionPago(r.id, { barrido: true })).catch((e) => console.log(`    (mandar: ${e.message})`)); };
    // Dos barridos a la vez, y después la pasarela.
    const barrer = async () => { for (const f of [() => CX.barrerCancelaciones(), () => Promise.all([DU.barrerDeudas(), DU.barrerDeudas()])]) await f().catch((e) => console.log(`    (barrido: ${e.message})`)); await mandar(); };
    const disputar = async (pago, parte = null) => { const r = await DI.simularDisputa(pago, 'product_not_received'); if (!r.ok) throw new Error(r.msg); const d = await q1(`select id::text, stripe_dispute_id as sid from disputes where payment_id = $1::bigint order by disputes.id desc limit 1`, [pago]); if (parte) await sinReglas(`update disputes set amount_cents = $2 where id = $1::bigint`, [d.id, parte]); return d; };
    const cuenta = async (c, total, m, pi = c.pi, pago = c.pago) => { const e = await enStripe(pi), L = (await devs(pago)).filter((x) => ['pending', 'done'].includes(x.st)), s = L.reduce((a, x) => a + x.amt, 0); ok(e === total && s === total, `${m}: To'Latino devuelve ${total} (Stripe ${e}, nuestras ${s})`); };
    const nada = async (v, m) => { const l = await libro(v.f); ok(l.base === 0, `${m}: el organizador recibe $0 (${JSON.stringify(l)})`); };
    const avisosA = (n0, quien) => AVISOS.slice(n0).filter((y) => ['avisar', 'avisarNegocio'].includes(y[0]) && y[1] === quien);
    const orden = async (c) => (await CX.cambioOrden(u, c.numero))?.cancelada?.dinero ?? { es: '', en: '' };
    const porFuera = async (rf) => q(`update refunds set outside_by = $2::uuid, outside_note = 'Se le pagó en efectivo' where id = $1::bigint and status = 'failed'`, [rf, staff]).then(() => null, (e) => e.message);
    const fallar = async (c, v) => { P.muda = true; await cancelar(v); const rf = (await devs(c.pago)).find((x) => x.st === 'pending').id; P.muda = false; return rf; };
    for (const [fin, st, parte, vuelve] of [['ganada', 'won', null, 1500], ['perdida', 'lost', null, 0], ['perdida en parte', 'lost', 1000, 500], ['aceptada en parte', 'accepted', 1000, 500]]) {
      const v = await evento(9), c = await comprar(u, v, pm), d = await disputar(c.pago, parte); await cancelar(v);
      await sinReglas(`update disputes set created_at = now() - interval '70 days' where id = $1::bigint`, [d.id]); await barrer(); await barrer();
      const a0 = (await previo(c.op)), t0 = await orden(c); ok(!(await devs(c.pago)).length && !a0.opciones.length && /sin plazo/.test(a0.aviso.es) && /no deadline/.test(a0.aviso.en) && /esperamos/i.test(t0.es) && /wait/.test(t0.en), `70 días abierta: se espera, y lo dicen la hoja («${a0.aviso.es}») y la orden («${t0.es}»)`);
      const n0 = AVISOS.length; await DI.cerrarDisputa(d.sid, st); await Promise.all([DI.cerrarDisputa(d.sid, st), DI.cerrarDisputa(d.sid, st)]); await barrer(); await DI.cerrarDisputa(d.sid, st); await barrer();
      await cuenta(c, vuelve, `${fin} (aviso repetido, dos barridos a la vez)`); await nada(v, fin);
      const per = avisosA(n0, u).map((y) => y[3].porque), biz = avisosA(n0, NEG).filter((y) => y[2] === 'biz_dispute_end').map((y) => y[3].resultado), a1 = (await previo(c.op)).aviso, t1 = await orden(c);
      ok(vuelve ? per.length === 1 && (parte ? /te devolvió \$10/.test(per[0].es) && /returned \$10/.test(per[0].en) : /sin devolverte/.test(per[0].es)) : !per.length, `${fin}: la persona lee la verdad, una vez (${JSON.stringify(per)})`);
      if (st !== 'accepted') ok(biz.length > 0 && biz.every((x) => !/se queda/.test(x.es) && (st === 'won' ? /vuelve a la persona/ : parte ? /una parte/ : /cliente|persona/).test(x.es) && x.en), `${fin}: y el organizador («${biz[0]?.es}»)`);
      ok(!/en disputa con/.test(t1.es) && (parte ? /te devolvió \$10/.test(t1.es) && /\$5/.test(t1.es) : st === 'lost' ? /te devolvió \$15/.test(t1.es) : /\$15/.test(t1.es)) && t1.en, `${fin}: su orden dice «${t1.es}»`);
      ok(!/Si nos da/.test(a1.es) && (parte ? /\$10/.test(a1.es) && /\$5/.test(a1.es) : /\$15/.test(a1.es)) && a1.en, `${fin}: la hoja dice «${a1.es}»`);
    }
    { // El proceso se cayó justo al cerrarse.
      const v = await evento(9), c = await comprar(u, v, pm), d = await disputar(c.pago, 1000); await cancelar(v); await sinReglas(`update disputes set status = 'lost', closed_at = now() where id = $1::bigint`, [d.id]); await barrer(); await barrer(); await cuenta(c, 500, 'en parte y el proceso se cayó: lo termina el barrido'); }
    { const v = await evento(9), c = await comprar(u, v, pm); await decidir(await caso(c, u), await opcion(c.op, 'cortesia'), '5.00'); const d = await disputar(c.pago, 600); await cancelar(v); await DI.cerrarDisputa(d.sid, 'lost'); await barrer(); await barrer(); await cuenta(c, 900, 'cortesía de $5 antes y el banco dio $6: vuelven $4 más'); await nada(v, 'cortesía y en parte'); }
    { // Primero se cierra en parte y después se cancela.
      const v = await evento(9), c = await comprar(u, v, pm), d = await disputar(c.pago, 1000); await DI.cerrarDisputa(d.sid, 'lost'); await barrer(); ok(!(await devs(c.pago)).length, 'en parte con el evento en pie: no se devuelve nada'); await cancelar(v); await barrer(); await barrer(); await cuenta(c, 500, 'en parte y después se cancela'); await nada(v, 'en parte y después se cancela'); }
    { // Dos disputas del mismo cobro, y una que todavía no se unió a él.
      const v = await evento(9), c = await comprar(u, v, pm), d = await disputar(c.pago, 600); await cancelar(v);
      const otra = async (sid, pago, amt) => sinReglas(`insert into disputes overriding system value select (jsonb_populate_record(z, jsonb_build_object('id', nextval(pg_get_serial_sequence('disputes', 'id')), 'stripe_dispute_id', $2::text, 'amount_cents', $3::int, 'payment_id', $4::bigint, 'operation_id', case when $4::bigint is null then null else z.operation_id end, 'payment_intent', $5::text))).* from disputes z where z.id = $1::bigint`, [d.id, sid, amt, pago, c.pi]);
      const s2 = `dp_dos_${RUN}`, s3 = `dp_tres_${RUN}`; await otra(s2, c.pago, 400); await otra(s3, null, 100); await DI.cerrarDisputa(d.sid, 'lost'); await barrer(); const n1 = (await devs(c.pago)).length;
      await DI.cerrarDisputa(s2, 'lost'); await barrer(); const n2 = (await devs(c.pago)).length; await sinReglas(`update disputes set status = 'won', closed_at = now() where stripe_dispute_id = $1`, [s3]); await barrer(); await barrer();
      ok(!n1 && !n2, `con otra abierta (unida o no al cobro) se espera (${n1}, ${n2})`); await cuenta(c, 500, 'dos disputas: se suma lo que dio el banco ($6 y $4)'); await nada(v, 'dos disputas'); }
    { // La devolución de la cancelación falló y el banco dio una parte: solo el resto, y la fallida ya no se paga aparte.
      const v = await evento(9), c = await comprar(u, v, pm), rf = await fallar(c, v), d = await disputar(c.pago, 1000); await DE9.fallarDevolucionBoletos(rf, 'consulta_fallido');
      await sinReglas(`update disputes set status = 'lost', closed_at = now() where id = $1::bigint`, [d.id]); const e0 = await porFuera(rf), al = (await q1(`select id::text from money_alerts where kind = 'refund_failed' and subject_id = $1`, [rf]))?.id, fila = al && (await app('apps/web/lib/dinero-alertas.ts').alertasDinero({ id: staff, cities: ['hzl'], role: 'super', perms: {} }, true, null, 200)).filas.find((x) => x.id === al);
      ok(fila && fila.porFuera == null && fila.otraVez == null, `su alerta no ofrece pagarla entera (${JSON.stringify(fila && [fila.porFuera, fila.otraVez])})`); await barrer(); await barrer(); await cuenta(c, 500, 'falló y el banco dio $10'); await nada(v, 'falló y en parte');
      const e1 = await porFuera(rf), z = await q1(`select outside_at is null as libre, evt_liq_fallida_abierta(id) as abierta from refunds where id = $1::bigint`, [rf]);
      ok(e0 && e1 && z.libre && !z.abierta, `la fallida no se paga aparte, ni antes ni después (${JSON.stringify([e0, e1, z])})`); }
    { // … y si el resto tampoco sale, no se da por pagado por el banco: queda para el equipo, por lo exacto.
      const v = await evento(9), c = await comprar(u, v, pm), rf = await fallar(c, v), d = await disputar(c.pago, 1000); await DE9.fallarDevolucionBoletos(rf, 'consulta_fallido'); P.muda = true; await DI.cerrarDisputa(d.sid, 'lost'); await barrer(); P.muda = false;
      const y = (await devs(c.pago)).find((x) => x.st === 'pending'); if (y) await DE9.fallarDevolucionBoletos(y.id, 'consulta_fallido'); const z = y && await q1(`select amount_cents as amt, chargeback_at is null as nobanco, evt_liq_fallida_abierta(id) as abierta from refunds where id = $1::bigint`, [y.id]); await barrer();
      ok(z?.amt === 500 && z.nobanco && z.abierta && (await devs(c.pago)).length === 2, `el resto que Stripe no hizo queda sin resolver por $5 (${JSON.stringify(z)})`); ok(y && !(await porFuera(y.id)), 'y el equipo puede marcarlo pagado por fuera'); await barrer(); await cuenta(c, 0, 'después no sale otra vez'); }
    // La de la cancelación falló, el equipo la devolvió otra vez y tampoco salió; entonces cierra el banco: decide la raíz de la cadena, no quién pidió la última.
    const cadena = async (parte) => { const v = await evento(9), c = await comprar(u, v, pm), f = await fallar(c, v); await DE9.fallarDevolucionBoletos(f, 'consulta_fallido');
      const r = (await q1(`insert into refunds (payment_id, amount_cents, reason, initiated_by, actor_id, status, idem_key, retry_of) values ($1::bigint, 1500, 'Se manda otra vez', 'admin', $2::uuid, 'pending', 'bol-otra-' || $3::text, $3::bigint) returning id::text`, [c.pago, staff, f])).id; const d = await disputar(c.pago, parte); await FALLA(r); return { v, c, f, r, d }; };
    const FALLA = async (id) => { await DE9.fallarDevolucionBoletos(id, 'consulta_fallido'); if ((await q1(`select status as s from refunds where id = $1::bigint`, [id])).s !== 'failed') throw new Error('la prueba no la dejó fallida'); };
    const fila = async (rf) => { const al = (await q1(`select id::text from money_alerts where kind = 'refund_failed' and subject_id = $1`, [rf]))?.id; return al && (await app('apps/web/lib/dinero-alertas.ts').alertasDinero({ id: staff, cities: ['hzl'], role: 'super', perms: {} }, true, null, 200)).filas.find((x) => x.id === al); };
    const abierta = async (rf) => (await q1(`select evt_liq_fallida_abierta($1::bigint) as x`, [rf])).x;
    for (const [st, parte, vuelve] of [['won', null, 1500], ['lost', null, 0], ['lost', 1000, 500]]) { const { v, c, r, d } = await cadena(parte), m = `falló dos veces y ${st === 'won' ? 'se gana' : parte ? 'el banco da $10' : 'se pierde'}`;
      await sinReglas(`update disputes set status = $2, closed_at = now() where id = $1::bigint`, [d.id, st]);
      if (parte) { const e = await porFuera(r), a = await fila(r), h = await previo(c.op); ok(/el banco ya devolvió/.test(e ?? '') && a && a.porFuera == null, `${m}: la base no deja pagar por fuera el monto entero y su alerta no lo ofrece (${e}; ${JSON.stringify(a?.porFuera)})`); ok(/\$5/.test(h.aviso?.es) && /\$5/.test(h.aviso?.en) && !h.opciones.length, `${m}: la hoja dice lo que falta («${h.aviso?.es}»)`); }
      if (st === 'lost' && !parte) await q(`select refunds_al_banco($1::bigint)`, [c.pago]); await barrer(); await barrer(); await cuenta(c, vuelve, m); await nada(v, m); ok(!(await abierta(r)), `${m}: nada queda sin resolver ni retiene la liquidación`); }
    { // El resto, que es un reintento, tampoco sale: la hoja dice cuánto se debe y deja devolverlo, una vez.
      const { v, c, r, d } = await cadena(1000); P.muda = true; await DI.cerrarDisputa(d.sid, 'lost'); await barrer(); P.muda = false; const y = (await devs(c.pago)).find((x) => x.st === 'pending'); await FALLA(y.id);
      const h = await previo(c.op), o = await opcion(c.op, 'normal'); ok(o?.monto === 500 && /\$5/.test(o.dice.es) && /\$5/.test(o.dice.en), `el resto falló: la hoja lo ofrece por lo exacto (${JSON.stringify([h.opciones.map((x) => x.l.es), h.aviso?.es])})`);
      if (o) await decidir(await caso(c, u), o); const e = await porFuera(y.id); await barrer(); await barrer(); await cuenta(c, 500, 'el equipo devuelve el resto'); ok(e && !(await abierta(y.id)) && r, `y ya no se paga aparte ni retiene la liquidación (${e})`); await nada(v, 'el resto, por el equipo'); }
    { // Lo ya devuelto antes y lo del banco suman todo: no se promete que vuelve algo.
      const v = await evento(9), c = await comprar(u, v, pm); await decidir(await caso(c, u), await opcion(c.op, 'cortesia'), '5.00'); const d = await disputar(c.pago, 1000); await cancelar(v); const n0 = AVISOS.length; await DI.cerrarDisputa(d.sid, 'lost'); await barrer();
      const t = avisosA(n0, NEG).find((y) => y[2] === 'biz_dispute_end')?.[3].resultado; await cuenta(c, 500, '$5 antes y $10 del banco: no falta nada'); ok(t && !/lo que falta/.test(t.es) && !/what is left/.test(t.en), `y al organizador no se le promete que vuelve algo («${t?.es}»)`); }
    { // Una fallida abierta y la persona ya lo tiene todo (cortesía y banco): se cierra sola y la liquidación no queda retenida.
      const { v, c, r, d } = await cadena(900); await q(`insert into refunds (payment_id, amount_cents, reason, initiated_by, actor_id, status, idem_key, keep_transfer, done_at) values ($1::bigint, 600, 'Cortesía de prueba', 'admin', $2::uuid, 'done', $3, true, now())`, [c.pago, staff, `cortesia-${RUN}-${c.pago}`]);
      await DI.cerrarDisputa(d.sid, 'lost'); const antes = await abierta(r); await barrer(); await barrer(); const n = (await devs(c.pago)).filter((x) => ['pending', 'done'].includes(x.st)).length;
      ok(n === 1 && !(await abierta(r)), `$6 de cortesía y $9 del banco: no sale nada más y la fallida se cierra sola (${JSON.stringify([antes, n])})`); await nada(v, 'ya lo tiene todo'); }
    { // Una resuelta a mano sin confirmar: el sistema no decide con ella; la hoja le deja al equipo devolver lo que falta y la fallida no retiene la liquidación para siempre.
      const { v, c, r, d } = await cadena(1000), k = `mano-${RUN}-${c.pago}`; await sinReglas(`with x as (insert into refunds (payment_id, amount_cents, reason, initiated_by, actor_id, status, idem_key, sent_at, manual_at) values ($1::bigint, 200, 'A mano', 'admin', $2::uuid, 'pending', $3, now(), now()) returning id) update payments set refunded_cents = 200, status = 'partially_refunded' where id = $1::bigint`, [c.pago, staff, k]);
      await DI.cerrarDisputa(d.sid, 'lost'); await barrer(); const n = (await devs(c.pago)).length, o = await opcion(c.op, 'normal'), e = await porFuera(r);
      ok(n === 3 && o?.monto === 300 && /\$3/.test(o.dice.es) && e, `con una a mano sin confirmar no sale nada solo y la hoja ofrece lo que falta (${JSON.stringify([n, o?.monto, e])})`); if (o) await decidir(await caso(c, u), o); await barrer();
      await q(`with a as (insert into money_alerts (kind, subject_id, business_id, city_id, amount_cents, detail) select 'refund_stuck', 'mano:' || id, $2, 'hzl', 200, '{"es":"prueba","en":"test"}' from refunds where idem_key = $1 returning id) insert into money_alert_notes (alert_id, action, staff_id, note) select id, 'resuelta', $3::uuid, 'Confirmada en Stripe' from a`, [k, NEG, staff]); await barrer(); await barrer();
      const L = (await devs(c.pago)).filter((x) => x.st === 'done').reduce((a, x) => a + x.amt, 0); ok(!(await abierta(r)) && L === 300, `en cuanto el equipo la confirma se cierra sola y no sale nada más (${L})`); await nada(v, 'a mano y en parte'); }
    // La devolución que pidió otra persona (el organizador o quien compró) falló y el banco dio una parte: el sistema no la manda sola; la hoja la ofrece por lo exacto y no promete otra cosa.
    for (const [quien, luego, total, vuelve] of [['el organizador', true, 1500, 1100], ['el organizador', false, 1500, 1100], ['quien compró', true, null, null]]) { const v = await evento(9), c = await comprar(u, v, pm), cod = (await q1(`select code from tickets where operation_id = $1::bigint`, [c.op])).code, m = `falló la de ${quien}, el banco dio $4${luego ? ' y después se canceló' : ''}`;
      P.muda = true; const x = quien === 'el organizador' ? await DE9.devolverDesdePanel(NEG, dueno, c.numero, [cod], crypto.randomUUID()) : await DE9.cancelarBoletos(u, c.numero, [cod], crypto.randomUUID()); P.muda = false; if (!x.ok) throw new Error(JSON.stringify(x.msg));
      const f = (await devs(c.pago)).find((y) => y.st === 'pending'), falta = vuelve ?? f.amt - 400; if (total) ok(f.amt === total, `${m}: era por ${total} (${f.amt})`); await FALLA(f.id); const d = await disputar(c.pago, 400); await DI.cerrarDisputa(d.sid, 'lost'); if (luego) await cancelar(v); await barrer(); await barrer();
      const n = (await devs(c.pago)).length, h = await previo(c.op), o = await opcion(c.op, 'normal'), txt = `${h.aviso?.es ?? ''} ${o?.dice.es ?? ''}`; ok(n === 1 && o?.monto === falta && !/sistema se los manda solo|vuelve solo/.test(txt), `${m}: no sale sola y la hoja ofrece lo que falta (${JSON.stringify([n, o?.monto, falta])} «${txt.trim()}»)`);
      const e = await porFuera(f.id), a = await fila(f.id); ok(/el banco ya devolvió/.test(e ?? '') && a?.porFuera == null, `${m}: por fuera no se paga entera (${e})`); if (o) await decidir(await caso(c, u), o); await barrer(); await barrer();
      await cuenta(c, falta, m); ok(!(await abierta(f.id)), `${m}: y no retiene la liquidación`); if (total) await nada(v, m); else console.log(`    (libro con el cargo retenido: ${JSON.stringify(await libro(v.f))})`); }
    { // La corrección del banco con una fallida cuyo resto ya salió.
      const { v, c, d } = await cadena(1000); await DI.cerrarDisputa(d.sid, 'lost'); await barrer(); await cuenta(c, 500, 'antes de la corrección'); await sinReglas(`update disputes set status = 'won', inquiry_closed_at = now() where id = $1::bigint`, [d.id]); await barrer(); await barrer(); await cuenta(c, 1500, 'el banco corrige con el resto ya pagado: vuelve lo que faltaba'); await nada(v, 'corrección con el resto pagado'); }
    { // Cambio de fecha: lo pidió, falló, y el banco dio una parte.
      const v = await evento(9), c = await comprar(u, v, pm); await mover(v); P.muda = true; await CX.elegirCambio(u, c.numero, 'refund'); P.muda = false; const rf = (await devs(c.pago))[0].id, d = await disputar(c.pago, 1000); await DE9.fallarDevolucionBoletos(rf, 'consulta_fallido');
      const n0 = AVISOS.length; await DI.cerrarDisputa(d.sid, 'lost'); await barrer(); await barrer(); await cuenta(c, 500, 'pidió su dinero por el cambio de fecha y el banco dio $10'); await nada(v, 'cambio de fecha y en parte'); ok(/cambio de fecha/.test(avisosA(n0, u)[0]?.[3]?.porque?.es ?? ''), 'y lee por qué'); }
    { // Cambio de fecha: lo pide cuando el banco ya cerró en parte.
      const v = await evento(9), c = await comprar(u, v, pm), d = await disputar(c.pago, 1000); await mover(v); const e0 = await CX.elegirCambio(u, c.numero, 'refund'); await DI.cerrarDisputa(d.sid, 'lost'); const e1 = await CX.elegirCambio(u, c.numero, 'refund'), e2 = await CX.elegirCambio(u, c.numero, 'refund'); await barrer(); await barrer();
      ok(!e0.ok && e1.ok && e2.ok && await boletosDe(c.op) === 'void', `abierta no se puede pedir; cerrada en parte, sí (${JSON.stringify([e0.msg?.es, e1.msg?.es ?? e1.ok])})`); await cuenta(c, 500, 'pide su dinero después de que el banco dio $10'); await nada(v, 'lo pide después'); }
    { // Dos cobros en una orden: el que sobra está en disputa y el banco da una parte.
      const v = await evento(9), c = await comprar(u, v, pm), pi2 = `${c.pi}_b`;
      await q(`insert into sim_intents select (jsonb_populate_record(z, jsonb_build_object('id', z.id || '_b', 'refunded_cents', 0))).* from sim_intents z where z.id = $1`, [c.pi]);
      const p2 = (await q1(`insert into payments (operation_id, business_id, city_id, user_id, kind, amount_cents, fee_cents, status, stripe_payment_intent, captured_at, simulated, seq, transfer_group) select operation_id, business_id, city_id, user_id, kind, amount_cents, fee_cents, status, stripe_payment_intent || '_b', now(), simulated, 2, transfer_group from payments where id = $1::bigint returning id::text`, [c.pago])).id;
      const d = await disputar(p2, 1000); await cancelar(v); await barrer(); const n = (await devs(p2)).length; await DI.cerrarDisputa(d.sid, 'lost'); await barrer(); await barrer(); ok(!n, 'el segundo cobro espera al banco'); await cuenta(c, 500, 'el segundo cobro, en parte', pi2, p2); await cuenta(c, 1500, 'el primero, entero'); await nada(v, 'dos cobros y en parte'); }
    { // Una consulta que se dio por perdida en parte y era ganada: vuelve lo que faltaba, sin repetir el resto.
      const v = await evento(9), c = await comprar(u, v, pm), d = await disputar(c.pago, 1000); await cancelar(v); await DI.cerrarDisputa(d.sid, 'lost'); await barrer(); await sinReglas(`update disputes set status = 'won', inquiry_closed_at = now() where id = $1::bigint`, [d.id]); await barrer(); await barrer(); await cuenta(c, 1500, 'el banco corrige: no había quitado nada'); }
  });
  await seccion('6', async () => {
    console.log('6 · S-61 y EVT-29 · En varios días, cada boleto se cancela y se transfiere contando desde SU día');
    const DE6 = app('apps/web/lib/boletos-despues.ts'), PV = app('apps/web/lib/puede-cancelar.ts'), u = await persona('Eva'), pm = await tarjeta(u, true);
    const DIAS = ['jue', 'vie', 'sab', 'pase'];
    const varios = async () => {
      const tk = JSON.stringify(DIAS.map((id, i) => ({ id, n: { es: `Boleto ${id}`, en: `Ticket ${id}` }, s: { es: '', en: '' }, p: 1500, cap: 100, off: false, ...(i < 3 ? { dy: i } : {}) })));
      const id = (await q1(`insert into events (slug, city_id, business_id, format, title, kind, span_days, start_date, start_min, end_min, entry, status, submitted_at, approved_at, doors_before_min, min_age, tickets_cfg, tables_cfg, addons_cfg, door_caps)
        values ('', 'hzl', $1, 'noche', $2::jsonb, 'span', 3, (now() at time zone 'America/New_York')::date + 8, 1200, 1380, 'tickets', 'live', now(), now(), 60, 0, $3::jsonb, '[]', '[]', '{}'::jsonb) returning id::text`, [NEG, JSON.stringify({ es: `Feria ${RUN}`, en: `Fair ${RUN}` }), tk])).id;
      await q(`select evt_sincronizar_fechas($1::bigint)`, [id]);
      const t = Object.fromEntries((await q(`select cfg_key as k, id::text from ticket_types where event_id = $1::bigint`, [id])).rows.map((x) => [x.k, x.id]));
      return { id, t, f: (await q1(`select evt_ancla($1::bigint)::text as f`, [id])).f };
    };
    // El reloj no se mueve: se mueve el evento (sin disparadores). El primer día empieza en `min` minutos; los otros, 24 y 48 h después.
    const empieza = async (v, min) => { const c = await D.db().connect(); try { await c.query('begin'); await c.query(`set local session_replication_role = replica`);
      await c.query(`update event_dates set doors_at = now() + make_interval(mins => $2::int + day_index * 1440 - 60), starts_at = now() + make_interval(mins => $2::int + day_index * 1440), ends_at = now() + make_interval(mins => $2::int + day_index * 1440 + 180) where event_id = $1::bigint`, [v.id, min]); await c.query('commit'); } catch (x) { await c.query('rollback'); throw x; } finally { c.release(); } };
    const comprarDias = async (v, ks) => { const a = await BO.apartar(u, { fecha: v.f, boletos: ks.map((k) => ({ id: v.t[k], q: 1 })), mesa: null, extras: [], codigo: null }); if (!a.ok) throw new Error(JSON.stringify(a.msg));
      const pago = await BO.pantallaPago(u, a.apartado, true), r = await BO.pagarBoletos(u, a.apartado, pm, [], 'pruebas'); if (!r.ok) throw new Error(JSON.stringify(r.msg));
      const L = (await q(`select t.code, tt.cfg_key as k from tickets t join operations o on o.id = t.operation_id join ticket_types tt on tt.id = t.ticket_type_id where o.number = $1`, [r.numero])).rows;
      return { num: r.numero, pago, c: Object.fromEntries(L.map((x) => [x.k, x.code])), id: (await q1(`select p.id::text from payments p join operations o on o.id = p.operation_id where o.number = $1`, [r.numero])).id }; };
    const D6 = async (pago) => (await q(`select amount_cents as amt from refunds where payment_id = $1::bigint order by refunds.id`, [pago])).rows.map((x) => x.amt);
    const cx = (o, ks, clave = crypto.randomUUID()) => DE6.cancelarBoletos(u, o.num, ks.map((k) => o.c[k]), clave);
    const v = await varios(), o = await comprarDias(v, DIAS), suelto = await comprarDias(v, ['jue']);
    const dia = (n) => q1(`select local_date::text as d from event_dates where event_id = $1::bigint and day_index = $2`, [v.id, n]);
    const C = app('apps/web/lib/evt-comun.ts'), j = (await dia(0)).d, s = (await dia(2)).d;
    ok(suelto.pago.evento.cuando?.startsWith(C.diaCorto(j, true)) && !suelto.pago.evento.cuando.includes(C.diaCorto(s, true)), `pagando el del jueves, la cabecera dice su día (${suelto.pago.evento.cuando})`);
    ok(o.pago.evento.cuando === `${C.diaCorto(j, true)} – ${C.diaCorto(s, true)}`, `con días distintos o un pase, el rango (${o.pago.evento.cuando})`);
    // Antes del límite: el primer día empieza en 24 h y 2 min → los cuatro a tiempo.
    await empieza(v, 24 * 60 + 2);
    let p = await DE6.previoCancelar(u, o.num, true);
    ok(p.abierto && p.boletos.length === 4 && !p.tarde?.length, `antes del límite, los cuatro se pueden cancelar (${p.boletos.length})`);
    // Justo en el límite: 24 h exactas → el jueves y el pase ya no; el viernes y el sábado sí.
    await empieza(v, 24 * 60);
    p = await DE6.previoCancelar(u, o.num, true);
    const tarde = (p.tarde ?? []).map((b) => b.code).sort().join();
    ok(p.boletos.length === 2 && tarde === [o.c.jue, o.c.pase].sort().join() && p.tarde.every((b) => b.transferirHasta), `justo en el límite: jueves y pase fuera de plazo (y todavía se transfieren), viernes y sábado a tiempo (${JSON.stringify([p.boletos.length, tarde])})`);
    const vista = await BO.ordenBoletos(u, o.num, true), de = (k) => vista.boletos.find((b) => b.code === o.c[k]);
    ok(de('jue').v && !de('jue').v.cancelar && !de('pase').v.cancelar && de('vie').v.cancelar && de('sab').v.cancelar && PV.cancelaBoletos(vista), 'la orden dice el plazo de cada boleto, el mismo que decide el servidor');
    const s1 = await BO.ordenBoletos(u, suelto.num, true);
    ok(!PV.cancelaBoletos(s1), 'una orden con solo el del jueves ya no ofrece cancelar');
    const r1 = await cx(o, ['jue']), r2 = await cx(o, ['pase']), r3 = await cx(o, ['jue', 'sab']);
    ok(!r1.ok && !r2.ok && !r3.ok && r1.msg.es.includes(o.c.jue) && r1.msg.en.includes(o.c.jue) && !(await D6(o.id)).length, `pedidos al servidor sin la hoja: ni el jueves ni el pase, solos o mezclados; nada se devuelve (${r1.msg?.es ?? 'DEVOLVIÓ'})`);
    const clave = crypto.randomUUID(), [a, b] = await Promise.all([cx(o, ['vie', 'sab'], clave), cx(o, ['vie', 'sab'])]), z = await cx(o, ['vie', 'sab'], clave);
    const dv = await D6(o.id);
    ok(dv.length === 1 && dv[0] === p.total && [a, b].filter((x) => x.ok && !x.ya).length === 1 && (await q1(`select count(*)::int as n from tickets where code = any($1::text[]) and status = 'valid'`, [Object.values(o.c)])).n === 2, `los dos a tiempo vuelven una sola vez, dos a la vez y repetido (${JSON.stringify([dv, p.total, a.ok, b.ok, z.ok])})`);
    // Transferir (2 h antes de SU día).
    const T = async () => String(await telNuevo(q1)).replace(/^\+1/, ''), o2 = await comprarDias2(), codigo = (k) => o2.c[k];
    async function comprarDias2() { await empieza(v, 8 * 1440); return comprarDias(v, DIAS); }
    await empieza(v, 121);
    const t1 = await DE6.transferir(u, codigo('jue'), await T()), ex = await q1(`select extract(epoch from (x.expires_at - z.starts_at))::int as s from ticket_transfers x join tickets t on t.id = x.ticket_id join event_dates z on z.event_id = t.event_id and z.day_index = 0 where t.code = $1`, [codigo('jue')]);
    ok(t1.ok && ex?.s === -7200, `antes del límite se transfiere, y lo puede recibir hasta 2 h antes de SU día (${JSON.stringify([t1.ok, ex?.s])})`);
    await empieza(v, 120);
    const t2 = await DE6.transferir(u, codigo('pase'), await T()), t3 = await DE6.transferir(u, codigo('vie'), await T()), nb = await DE6.cambiarNombre(u, codigo('pase'), 'Ana');
    ok(!t2.ok && !nb.ok && t3.ok, `justo en el límite: el pase ni se transfiere ni cambia de nombre; el del viernes sí (${JSON.stringify([t2.ok, nb.ok, t3.ok])})`);
    // Después: el pase que ya entró no se devuelve aunque queden días.
    await q(`update tickets set status = 'used' where code = $1`, [codigo('pase')]);
    const us = await cx(o2, ['pase']);
    ok(!us.ok && !(await D6(o2.id)).length, `el pase ya usado no se devuelve (${us.msg?.es})`);
    // El primer día se canceló: el pase cuenta desde el primero que le queda.
    const o3 = await (async () => { await empieza(v, 8 * 1440); return comprarDias(v, ['pase']); })(); await empieza(v, 60);
    const antes = await cx(o3, ['pase']); { const c = await D.db().connect(); try { await c.query('begin'); await c.query(`set local session_replication_role = replica`); await c.query(`update event_dates set status = 'cancelled' where event_id = $1::bigint and day_index = 0`, [v.id]); await c.query('commit'); } finally { c.release(); } }
    const desp = await cx(o3, ['pase']);
    ok(!antes.ok && desp.ok, `un pase con su primer día cancelado cuenta desde el siguiente (${JSON.stringify([antes.ok, desp.ok])})`);
  });
  console.log(fallas ? `\n✗ evt-equipo-dinero: ${fallas} en rojo de ${checks}` : `\n✓ evt-equipo-dinero: ${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error('✗', e); process.exit(1); });
