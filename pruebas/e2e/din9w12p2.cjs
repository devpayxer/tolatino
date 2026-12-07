// 6 dic (9w-12p2, dos líneas de LAUNCH «→ 9w-12») · Tres partes:
//   A. «Cancelar con devolución» (LAUNCH «"Cancelar" del equipo no devuelve lo ya capturado», 9w-12i4), LA LIBRERÍA REAL en UNA transacción que se deshace
//      (reparto-admin-vivo.ts, acciones-reparto-vivo.ts, admin-reparto-9w.ts y repartidor-dinero.ts con su simulador): la hoja ofrece lo que falta por devolver
//      (porDevolver: lo que otra persona ya devolvió no se vuelve a ofrecer); cancelar y devolver van juntos o ninguno (permiso, ciudad, «su persona» de quien
//      se cobró: no se cancela nada); el servidor decide el monto; la misma llave no cancela ni devuelve dos veces; «sin devolver» deja lo cobrado para
//      «Devolver al cliente»; la auditoría (la de cancelar con la llave y la de cada devolución, la misma de «Devolver al cliente») y el aviso dicen lo devuelto.
//   B. «Resuelta» a secas no suelta lo retenido (LAUNCH «Alerta "resuelta" a secas sobre una reversión pendiente o fallida», 9w-12o2), contra la base con
//      los archivos reales del dinero del repartidor (montaje de pruebas/lib/repartidor-dinero.cjs, transacción que se deshace): la reversión de un pago
//      fallido, pendiente y fallida: notaAlerta y la base (0307) no dejan «resuelta»; la lista no la ofrece (sinResolver); se cierra con «Resolver a mano» o
//      por la consulta; su gateway_review se cierra sola cuando deja de retener; la migración reabre la que quedó «resuelta» antes del arreglo.
//   C. LA PANTALLA SERVIDA (390 y 1440, con datos guardados de verdad que se deshacen al final): la hoja de «Cancelar» con «Cancelar y devolver», ES y EN,
//      y el cancelar-y-devolver de punta a punta desde el botón.
// Uso: PRUEBAS_URL=… DATABASE_URL=… node pruebas/e2e/din9w12p2.cjs  (con correr.mjs --servir). DIN9W12P2_SIN_PANTALLAS=1 salta C. Capturas en $DIN9W12P2_CAPTURAS.
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs');
const ENV = require('../lib/envios-prueba.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const RAIZ = path.resolve(__dirname, '..', '..');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind ?? null, a.targetId ?? null, a.city ?? null, JSON.stringify(a.before ?? null), JSON.stringify(a.after ?? null), a.reason ?? null]);

// Lo del viaje YA cobrado en un tramo que busca repartidor (lo capturó el repartidor que lo tenía y lo soltó: la base no deja capturar sin quien lo lleva,
// así que la prueba lo deja así con los triggers apagados en ESA sentencia, como adm9w12i4) y su PaymentIntent capturado en el simulador.
async function capturarCon(X, cobro, drv) {
  await X.atrasar(`update leg_charges set status = 'captured', captured_at = now(), driver_user = $2::uuid where id = $1::bigint and status = 'held'`, [cobro, drv]);
  await X.suelta(`update sim_intents i set status = 'succeeded', captured_cents = c.amount_cents from leg_charges c where c.id = $1::bigint and i.id = c.pi`, [cobro]);
}

// La devolución va por el repartidor-dinero.ts REAL con la pasarela y su simulador (montaje de pruebas/lib/repartidor-dinero.cjs, sobre la misma transacción):
// el de envios-prueba no trae pasarela. Lo demás (soltar, ofertas) sigue con el de envios-prueba.
function montar(X, SES, AV) {
  const { B, E, D } = X, RDM = require('../lib/repartidor-dinero.cjs').montar(B).RD;
  const RD = { ...X.RD, intencionDevolucionTramo: RDM.intencionDevolucionTramo, ejecutarDevolucionTramo: RDM.ejecutarDevolucionTramo, devolverTramo: RDM.devolverTramo };
  const stubs = { 'next/cache': { revalidatePath() {} }, 'apps/web/lib/db.ts': B, 'apps/web/lib/admin.ts': { auditar, staff: async () => SES.staff }, 'apps/web/lib/idioma.ts': { idioma: async () => SES.lang ?? 'es' },
    'apps/web/lib/reparto-envios.ts': E, 'apps/web/lib/repartidor-ofertas.ts': D, 'apps/web/lib/repartidor-dinero.ts': { ...RD, costoConnect: async () => ({ cuentas: 0, pagos: 0, instante: 0, costo: 0, tope: 0 }) },
    'apps/web/lib/avisos.ts': { avisar: async (u, tpl, v, o) => { AV.push({ u, tpl, v, o }); return true; }, avisarNegocio: async (n, tpl, v, o) => { AV.push({ n, tpl, v, o }); return true; } },
    'apps/web/lib/llamada.ts': { llamadasDeTramos: async () => new Map(), costoLlamadas: async () => ({ llamadas: 0, costo: 0, tope: 0, numero: 100 }) } };
  return { RDM, VIVO: cargarApp('apps/web/lib/reparto-admin-vivo.ts', stubs), ACC: cargarApp('apps/web/app/admin/acciones-reparto-vivo.ts', stubs), LIB: cargarApp('apps/web/lib/admin-reparto-9w.ts', stubs) };
}

async function parteA() {
  console.log('A. «Cancelar con devolución» (la librería real)');
  const X = await ENV.preparar();
  try {
    const { suelta, v1, RD, nuevo, tramos, abrir, retener, estado, pide, uIndep, admin, P, lugar, NEG } = X;
    const AV = [], SES = { staff: null };
    const { VIVO, ACC, LIB, RDM } = montar(X, SES, AV);
    const S = { id: admin, role: 'admin', cities: [], ciudadesRol: [], puede: () => true };
    const como = (s) => { SES.staff = s; };
    const llave = () => require('crypto').randomUUID();
    const capturar = (cobro) => capturarCon(X, cobro, uIndep);
    const cobros = async (leg) => (await suelta(`select id::text, kind, status, amount_cents as monto, refunded_cents as dev from leg_charges where leg_id = $1::bigint order by leg_charges.id`, [leg])).rows;
    const devs = async (cobro) => (await suelta(`select id::text, amount_cents as monto, status, idem_key as idem, created_by::text as quien from leg_charge_refunds r where r.charge_id = $1::bigint order by r.id`, [cobro])).rows;
    const audits = async (accion, id) => (await suelta(`select reason, before, after from audit_entries where action = $1 and target_id = $2 order by audit_entries.id`, [accion, id])).rows;
    // Un Mandao que busca repartidor con lo del viaje YA cobrado (lo cobró otro repartidor antes de soltarlo: como queda en la base cuando pasa).
    const cobrado = async () => {
      const x = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') }); if (!x.ok) throw new Error(`mandao: ${x.msg.es}`);
      const [l] = await tramos(x.id); const c = await abrir(x.id, l.id); if (!c.ok) throw new Error(c.msg.es); await retener(l.id);
      const k = (await cobros(l.id)).find((y) => y.kind === 'leg');
      await capturar(k.id);
      return { ...x, leg: l.id, cobro: k.id, monto: k.monto };
    };

    console.log('\n1. La hoja ofrece lo que falta por devolver (lo decide el servidor)');
    como(S);
    const m1 = await cobrado();
    ok(await estado(m1.leg) === 'searching' && (await cobros(m1.leg)).some((c) => c.id === m1.cobro && c.status === 'captured'), `un Mandao buscando repartidor con ${m1.monto} ¢ ya cobrados`);
    const e1 = await LIB.envioDe(S, m1.numero);
    const c1 = e1.tramos[0].cobros.find((c) => c.id === m1.cobro);
    ok(e1.puede.cancelar === true && c1?.porDevolver === m1.monto, `el detalle ofrece cancelar y dice lo que falta por devolver (${c1?.porDevolver} ¢)`);
    // Otra persona devuelve una parte; otra devolución queda en camino (Stripe no contesta): ninguna se vuelve a ofrecer.
    process.env.TOLATINO_SIM_DEVOLVER = 'caida';
    const pend = await RDM.devolverTramo(S, m1.cobro, 150, 'Prueba: una parte en camino', `p2-${Date.now()}`);
    delete process.env.TOLATINO_SIM_DEVOLVER;
    const parte = await RDM.devolverTramo(S, m1.cobro, 200, 'Prueba: una parte ya devuelta', `p2b-${Date.now()}`);
    const pend2 = (await devs(m1.cobro)).find((d) => d.monto === 150);
    ok(parte.ok && pend2?.status === 'pending', `una parte devuelta (${parte.ok ? 'hecha' : parte.msg.es}) y otra en camino (${pend2?.status}; ${pend.ok ? 'ok' : pend.msg.es})`);
    // (Revisión de Sonnet de 81856180) La base: la devolución de un tramo con «varias» en Stripe y una hecha (la última consulta anotada) no se marca a mano.
    await X.atrasar(`update leg_charge_refunds set attempts = greatest(attempts, 1), last_sent_at = now() - interval '15 minutes' where id = $1::bigint`, [pend2.id]);
    await suelta(`insert into gateway_checks (subject_kind, subject_id, lookup, origin, result, found_n, found) values ('leg_charge_refunds', $1::bigint, $2, 'barrido', 'varios', 2, $3::jsonb)`,
      [pend2.id, `leg_charge_refunds:${pend2.id}`, JSON.stringify([{ id: 're_p2_a', estado: 'fallido', centavos: 150 }, { id: 're_p2_b', estado: 'hecho', centavos: 150 }])]);
    const legMano = await X.falla(`update leg_charge_refunds set manual_at = now(), manual_by = $2::uuid, manual_note = 'Prueba P2 directa' where id = $1::bigint`, [pend2.id, admin]);
    ok(/dinero_a_mano_stripe/.test(legMano ?? ''), `la devolución en camino con «varias» y una hecha en Stripe: la base no la deja resolver a mano («${(legMano ?? '').slice(0, 60)}…»)`);
    const resto = m1.monto - 350;
    ok((await LIB.envioDe(S, m1.numero)).tramos[0].cobros.find((c) => c.id === m1.cobro)?.porDevolver === resto, `ahora solo ofrece lo que falta (${resto} ¢): lo devuelto y lo que va en camino no`);

    console.log('\n2. Juntos o ninguno: lo que no se deja, no cancela nada');
    const sinCambio = async (que, r, rx) => ok(!r.ok && rx.test(r.mensaje ?? r.msg?.es ?? '') && await estado(m1.leg) === 'searching' && (await devs(m1.cobro)).length === 2 && !(await audits('reparto.cancelar', m1.id)).length,
      `${que}: ni se cancela ni se devuelve («${(r.mensaje ?? r.msg?.es ?? '').slice(0, 80)}»)`);
    como({ ...S, puede: (a, b) => a === 'tx' && b === 'ver' }); await sinCambio('sin «Transacciones › aprobar»', await ACC.envioCancelar(m1.numero, 'Prueba sin permiso', llave()), /no cancela/);
    como({ ...S, cities: ['alw'] }); await sinCambio('de otra ciudad', await ACC.envioCancelar(m1.numero, 'Prueba otra ciudad', llave()), /ya no está/);
    // Quien cancela es el repartidor al que se le cobró (ya no lleva el tramo): la cancelación sola sí lo dejaría; la devolución no (es «su persona»).
    como({ ...S, id: uIndep }); await sinCambio('el repartidor al que se le cobró (su persona)', await ACC.envioCancelar(m1.numero, 'Prueba de su persona', llave()), /lo decide otra persona/);
    como(S); await sinCambio('una llave rara', await ACC.envioCancelar(m1.numero, 'Prueba de llave', "x'; drop"), /Vuelve a abrir la hoja/);
    ok(AV.length === 0, 'ningún intento rechazado avisó');

    console.log('\n3. «Cancelar y devolver»');
    const k1 = llave();
    const r1 = await ACC.envioCancelar(m1.numero, 'Quien lo pidió nos pidió cancelarlo', k1);
    const d1 = await devs(m1.cobro), nueva = d1.find((d) => d.idem === `dev-${k1}-c${m1.cobro}`);
    ok(r1.ok && await estado(m1.leg) === 'cancelled', `cancelado («${(r1.mensaje ?? '').slice(0, 120)}»)`);
    ok(!!nueva && nueva.monto === resto && nueva.status === 'done' && nueva.quien === admin && d1.length === 3, `una devolución por lo que faltaba (${nueva?.monto} ¢, ${nueva?.status}), con su llave y quién`);
    ok(/Cancelado y devuelto/.test(r1.mensaje) && r1.mensaje.includes(`$${(resto / 100).toFixed(2)}`), 'la respuesta dice cuánto se devolvió');
    const cb = (await cobros(m1.leg)).find((c) => c.id === m1.cobro);
    ok(cb.status === 'partially_refunded' && cb.dev === m1.monto - 150, `el cobro suma lo devuelto (${cb.dev} ¢; la de 150 ¢ sigue en camino)`);
    const ac = await audits('reparto.cancelar', m1.id);
    ok(ac.length === 1 && ac[0].after.llave === k1 && ac[0].after.devolver === `$${(resto / 100).toFixed(2)}` && ac[0].reason === 'Quien lo pidió nos pidió cancelarlo', 'la auditoría de cancelar dice la llave y lo que se mandó a devolver');
    const ad = await audits('repartidor.devolver_tramo', m1.cobro);
    ok(ad.length === 3 && ad[2].after.monto === `$${(resto / 100).toFixed(2)}` && ad[2].reason === 'Quien lo pidió nos pidió cancelarlo', 'y la devolución, con la MISMA auditoría de «Devolver al cliente» y el motivo');
    ok(AV.length === 1 && AV[0].tpl === 'mandao_cancelado' && /te devolvemos/.test(AV[0].v.cargo.es) && /refunding/.test(AV[0].v.cargo.en), `quien lo pidió lo sabe, ES/EN («${AV[0]?.v.cargo.es}»)`);
    const r1b = await ACC.envioCancelar(m1.numero, 'Quien lo pidió nos pidió cancelarlo', k1);
    ok(r1b.ok && (await devs(m1.cobro)).length === 3 && (await audits('reparto.cancelar', m1.id)).length === 1 && AV.length === 1, 'la misma llave otra vez: contesta lo que pasó, sin cancelar, devolver ni avisar otra vez');
    const r1c = await ACC.envioCancelar(m1.numero, 'Otra vez', llave());
    ok(!r1c.ok && /ya terminó/.test(r1c.mensaje) && (await devs(m1.cobro)).length === 3, 'con otra llave: «ya terminó», nada más');
    ok((await LIB.envioDe(S, m1.numero)).tramos[0].cobros.find((c) => c.id === m1.cobro)?.porDevolver === 0, 'y ya no ofrece devolver nada');

    console.log('\n4. «Cancelar sin devolver»: lo cobrado queda para «Devolver al cliente»');
    AV.length = 0;
    const m2 = await cobrado();
    const r2 = await ACC.envioCancelar(m2.numero, 'No hay repartidor y no se va a conseguir', '');
    ok(r2.ok && await estado(m2.leg) === 'cancelled' && !(await devs(m2.cobro)).length && /Devolver al cliente/.test(r2.mensaje) && !/No se cobró nada/.test(r2.mensaje), `cancelado sin devolver; lo dice («${(r2.mensaje ?? '').slice(0, 110)}»)`);
    ok((await audits('reparto.cancelar', m2.id))[0]?.after.llave === undefined && /no se te cobra nada más/.test(AV[0]?.v.cargo.es ?? ''), 'sin llave en la auditoría; el aviso no dice que se devuelve');
    ok((await LIB.envioDe(S, m2.numero)).tramos[0].cobros.find((c) => c.id === m2.cobro)?.porDevolver === m2.monto, 'y el detalle sigue ofreciendo «Devolver al cliente» por lo cobrado');

    console.log('\n5. Sin nada cobrado no hay nada que devolver; un Envío de negocio sin cobros se cancela igual');
    const x3 = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') }); const [l3] = await tramos(x3.id); await abrir(x3.id, l3.id); await retener(l3.id);
    ok((await LIB.envioDe(S, x3.numero)).tramos[0].cobros.every((c) => c.porDevolver === 0), 'lo solo retenido no se ofrece devolver (se suelta)');
    const r3 = await ACC.envioCancelar(x3.numero, 'Quien lo pidió nos pidió cancelarlo', llave());
    ok(r3.ok && /No se cobró nada/.test(r3.mensaje) && !(await suelta(`select 1 from leg_charge_refunds r join leg_charges c on c.id = r.charge_id where c.leg_id = $1::bigint`, [l3.id])).rowCount, `cancelado, sin devoluciones («${r3.mensaje.slice(0, 70)}»)`);
    const nb = await nuevo({ userId: pide, negocio: NEG }, { tipo: 'deliver', paga: 'business' }); const [lb] = await tramos(nb.id); await abrir(nb.id, lb.id);
    ok((await VIVO.cancelarEnvioEquipo(S, nb.numero, 'El negocio nos pidió cancelarlo', llave())).ok && await estado(lb.id) === 'cancelled', 'un Envío de negocio sin cobros: se cancela igual');
  } finally { delete process.env.TOLATINO_SIM_DEVOLVER; await X.cerrar(); }
}

async function parteB() {
  console.log('\nB. «Resuelta» a secas no suelta lo retenido (la reversión de un pago fallido)');
  const { Client } = require(path.join(RAIZ, 'apps/web/node_modules/pg'));
  const M = require('../lib/repartidor-dinero.cjs');
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  await C.query('begin');
  let sp = 0, cola = Promise.resolve();
  const conSp = async (f) => { const n = `s${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const enFila = (f) => { const p = cola.then(f); cola = p.catch(() => {}); return p; };
  const suelta = (...a) => enFila(() => conSp(() => C.query(...a)));
  const B = { db: () => ({ query: suelta }), tx: (f) => enFila(() => conSp(() => f(C))) };
  const v1 = async (q, p = []) => (await suelta(q, p)).rows[0];
  const falla = async (q, p = []) => { try { await suelta(q, p); return null; } catch (e) { return String(e.message); } };
  const atrasar = (q, p = []) => enFila(() => conSp(async () => { await C.query('set local session_replication_role = replica'); const r = await C.query(q, p); await C.query('set local session_replication_role = origin'); return r; }));
  const alerta = async (kind, sujeto) => (await v1(`select a.id::text, (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) as ult from money_alerts a where a.kind = $1 and a.subject_id = $2`, [kind, sujeto])) ?? null;
  const notas = async (id, accion) => (await v1(`select count(*)::int as n from money_alert_notes where alert_id = $1::bigint and action = $2`, [id, accion])).n;
  try {
    delete process.env.TOLATINO_SIM_DEVOLVER;
    const { RD, alertas, P } = M.montar(B);
    await M.encender(v1);
    const ADM = (await v1(`select user_id::text as id from staff_members where role = 'admin' and status = 'active' order by user_id limit 1`)).id;
    const SA = { id: ADM, role: 'admin', cities: [], puede: () => true };
    const cli = await M.cliente(v1, 'Cliente P2');
    const base = (Date.now() % 1_000_000_000) * 1000 + 9400;
    let nLeg = 0;
    const ganar = async (drv, metros) => {
      const leg = base + (nLeg++), q = await M.cotizacion(v1, metros);
      await M.tramo((t) => suelta(t), v1, { id: leg, cliente: cli, estado: 'accepted', drv });
      const r = await RD.retenerTramo({ tramo: leg, clase: 'leg', quien: cli, pm: M.PM, llave: `p2-${leg}`, cotizacion: q.id });
      if (!r.ok) throw new Error(`retener ${leg}: ${JSON.stringify(r)}`);
      const c = await RD.cobrarTramo(r.cobro, drv); if (!c.ok) throw new Error(`cobrar ${leg}: ${JSON.stringify(c)}`);
      await M.estadoTramo((t) => suelta(t), v1, leg, 'delivered', drv);
      await RD.asentarEntrega(leg);
    };
    const N = ['Eva', 'Fito'], D = {};
    for (const n of N) D[n] = await M.repartidor(v1, RD, `${n} P2`);
    for (const [i, n] of N.entries()) await ganar(D[n], 1700 + i * 300);
    // 7 dic · La semana que paga el barrido (RD.semanaAPagar): con la semana en curso, el barrido de los lunes pagaba otra vez (guardián semanaDePagoEnPruebas).
    const semana = (await RD.semanaAPagar()).semana;
    await RD.pagarSemana({ semana, forzar: true });
    const pago = {};
    for (const n of N) pago[n] = await v1(`select p.id::text, p.amount_cents as m from driver_payouts p where p.user_id = $1::uuid and p.kind = 'weekly' and p.week = $2`, [D[n], semana]);
    const dp = (n) => v1(`select status, transfer_id as tr, payout_id as po from driver_payouts where id = $1`, [pago[n].id]);
    for (const n of N) await RD.ejecutarPago(pago[n].id);

    // Eva: el banco devuelve el pago y Stripe no contesta la reversión: pendiente (5 intentos: su alerta).
    process.env.TOLATINO_SIM_DEVOLVER = 'caida';
    await RD.simResultadoPago((await dp('Eva')).po, 'failed');
    await RD.pagoFallido(pago.Eva.id);
    const revE = (await v1(`select id::text from driver_payout_reversals where payout_id = $1`, [pago.Eva.id])).id;
    for (let i = 0; i < 4; i++) await RD.ejecutarReversionRepartidor(revE);
    delete process.env.TOLATINO_SIM_DEVOLVER;
    const alE = await alerta('transfer_reversal_stuck', `driver_payout_reversals:${revE}`);
    ok(!!alE && (await v1(`select status from driver_payout_reversals where id = $1`, [revE])).status === 'pending' && (await RD.miSaldo(D.Eva)).retenido === pago.Eva.m, `Eva: la reversión pendiente con su alerta; lo de su pago, retenido (${pago.Eva.m} ¢)`);
    // Fito: Stripe dice que no (definitivo): fallida con su alerta.
    await suelta(`update sim_transfers set reversed_cents = amount_cents where id = $1`, [(await dp('Fito')).tr]);
    await RD.simResultadoPago((await dp('Fito')).po, 'failed');
    await RD.pagoFallido(pago.Fito.id);
    const revF = (await v1(`select id::text, status from driver_payout_reversals where payout_id = $1`, [pago.Fito.id]));
    const alF = await alerta('transfer_reversal_stuck', `driver_payout_reversals:${revF.id}`);
    ok(revF.status === 'failed' && !!alF && (await RD.miSaldo(D.Fito)).retenido === pago.Fito.m, `Fito: la reversión fallida con su alerta; lo de su pago, retenido (${pago.Fito.m} ¢)`);

    console.log('\n1. La acción no deja «Resuelta» y la lista no la ofrece');
    for (const [que, al, rev] of [['pendiente', alE, revE], ['fallida', alF, revF.id]]) {
      const r = await alertas.notaAlerta(SA, al.id, 'resuelta', 'Prueba P2: lo vi en Stripe');
      ok(!r.ok && /retiene el dinero del repartidor/.test(r.msg) && /Resolver a mano/.test(r.msg) && (await alerta('transfer_reversal_stuck', `driver_payout_reversals:${rev}`)).ult !== 'resuelta'
        && !(await v1(`select count(*)::int as n from audit_entries where action = 'dinero.alerta.resuelta' and target_id = $1`, [al.id])).n, `${que}: «Resuelta» a secas, no, y dice por qué («${r.msg.slice(0, 80)}…»)`);
    }
    const filas = (await alertas.alertasDinero(SA, true, null, 100, 14, 'repartidor')).filas;
    ok([alE.id, alF.id].every((id) => filas.find((x) => x.id === id)?.sinResolver === true), 'la lista las marca «sin resolver» (Planes no ofrece «Resuelta»)');
    const en = await alertas.notaAlerta(SA, alF.id, 'resuelta', 'Prueba P2: in English', (a, b) => b);
    ok(!en.ok && /still holds the driver’s money/.test(en.msg), `y lo dice en inglés («${en.msg.slice(0, 60)}…»)`);
    ok((await alertas.notaAlerta(SA, alF.id, 'me_hago_cargo', 'Prueba P2: la reviso hoy')).ok, '«Me hago cargo» sí (no suelta nada)');

    console.log('\n2. La base tampoco (0307), y su gateway_review igual');
    const directo = await falla(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'resuelta', $2::uuid, 'Prueba P2 directa')`, [alF.id, ADM]);
    ok(/dinero_alerta_retiene/.test(directo ?? ''), `insertar la nota «resuelta» a mano en la base: no («${(directo ?? '').slice(0, 70)}…»)`);
    await suelta(`insert into money_alerts (kind, subject_id, city_id, amount_cents, detail) values ('gateway_review', $1, 'hzl', $2, '{"es":"Prueba P2","en":"Test P2"}'::jsonb)`, [`driver_payout_reversals:${revF.id}`, pago.Fito.m]);
    const gF = await alerta('gateway_review', `driver_payout_reversals:${revF.id}`);
    const rg = await alertas.notaAlerta(SA, gF.id, 'resuelta', 'Prueba P2: gateway');
    ok(!rg.ok && /retiene/.test(rg.msg) && /dinero_alerta_retiene/.test(await falla(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'resuelta', $2::uuid, 'x')`, [gF.id, ADM]) ?? ''), 'la gateway_review de esa reversión: tampoco (la acción ni la base)');
    ok(!(await falla(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'reabierta', $2::uuid, 'Prueba P2 otra nota')`, [alF.id, ADM])), 'control: las demás notas sí entran');

    console.log('\n3. Se cierra con «Resolver a mano» (y su gateway_review sola)');
    await atrasar(`update driver_payout_reversals set last_sent_at = now() - interval '15 minutes' where id = $1`, [revF.id]);
    const mF = await alertas.notaAlerta(SA, alF.id, 'resuelta_a_mano', 'Prueba P2: el repartidor devolvió el dinero por transferencia');
    ok(mF.ok && (await alerta('transfer_reversal_stuck', `driver_payout_reversals:${revF.id}`)).ult === 'resuelta_a_mano' && (await RD.miSaldo(D.Fito)).retenido === 0, `«Resolver a mano»: resuelta y lo retenido se suelta (${JSON.stringify(mF)})`);
    await alertas.cerrarAlertasResueltas();
    ok((await alerta('gateway_review', `driver_payout_reversals:${revF.id}`)).ult === 'resuelta_sola', 'su gateway_review se cierra sola (ya no retiene)');
    ok(!(await falla(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'resuelta', $2::uuid, 'Prueba P2: ya no retiene')`, [gF.id, ADM])), 'control: lo que ya no retiene sí se puede marcar «resuelta»');

    console.log('\n4. La que quedó «resuelta» antes del arreglo vuelve a abrirse (la migración)');
    await atrasar(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'resuelta', $2::uuid, 'De antes del arreglo')`, [alE.id, ADM]);
    ok((await alerta('transfer_reversal_stuck', `driver_payout_reversals:${revE}`)).ult === 'resuelta', 'Eva: una alerta marcada «resuelta» a secas con la reversión pendiente (como quedaba antes)');
    const mig = fs.readFileSync(path.join(RAIZ, 'packages/db/migrations/0307_alerta_resuelta_no_suelta_lo_retenido_12p2.sql'), 'utf8');
    const reabrir = /insert into money_alert_notes \(alert_id, action, staff_id, note\)\nselect a\.id, 'reabierta_sola'[\s\S]*?= 'resuelta';/.exec(mig)?.[0];
    ok(!!reabrir, 'la migración trae la sentencia que las reabre');
    if (reabrir) { await suelta(reabrir); await suelta(reabrir); }
    ok((await alerta('transfer_reversal_stuck', `driver_payout_reversals:${revE}`)).ult === 'reabierta_sola' && await notas(alE.id, 'reabierta_sola') === 1 && await notas(alE.id, 'resuelta') === 1,
      'se reabre una vez (sin persona) y la nota de antes se queda (nada se borra)');
    ok((await alertas.alertasDinero(SA, true, null, 100, 14, 'repartidor')).filas.some((x) => x.id === alE.id), 'y vuelve a la lista de lo que espera a Stripe');
    ok((await RD.miSaldo(D.Eva)).retenido === pago.Eva.m, 'lo de Eva sigue retenido hasta la consulta o «Resolver a mano»');

    // Revisión de Sonnet de a35a8c14 · La gateway_review de una reversión solo nace en la consulta (resolverReversionRepartidor), y la consulta solo corre
    // desde el barrido DESPUÉS de abrir su transfer_reversal_stuck o desde esa misma alerta: la hermana existe siempre. Pero con «varias» en Stripe no había
    // salida (el dinero del repartidor no tiene «Elegir cuál vale» y «Resolver a mano» lo mandaba ahí): ahora se resuelve a mano desde cualquiera de las dos.
    console.log('\n5. Stripe con varias para la reversión: su gateway_review nace con su hermana y se resuelve a mano desde ella');
    const rvE = await v1(`select gateway_ref as g, transfer_id as tr from driver_payout_reversals where id = $1`, [revE]);
    ok(!(await alerta('gateway_review', `driver_payout_reversals:${revE}`)) && !!rvE.g, 'Eva: todavía sin gateway_review; su reversión ya tiene su dato buscable');
    for (const k of [1, 2]) await suelta(`insert into sim_transfer_reversals (id, transfer_id, amount_cents, metadata) values ($1, $2, $3, jsonb_build_object('tl_intencion', $4::text))`, [`trr_sim_p2v${k}_${revE}`, rvE.tr, pago.Eva.m, rvE.g]);
    await atrasar(`update driver_payout_reversals set key_from = now() - interval '30 hours', last_sent_at = now() - interval '15 minutes' where id = $1`, [revE]);
    await RD.ejecutarReversionRepartidor(revE);
    const gE = await alerta('gateway_review', `driver_payout_reversals:${revE}`), hE = await alerta('transfer_reversal_stuck', `driver_payout_reversals:${revE}`);
    ok(!!gE && !!hE && hE.ult === 'reabierta_sola', `el barrido (llave vieja) consulta, Stripe tiene dos: nace la gateway_review y su transfer_reversal_stuck sigue abierta (${hE?.ult})`);
    const fE = (await alertas.alertasDinero(SA, true, null, 100, 14, 'repartidor')).filas.find((x) => x.id === gE?.id);
    ok(fE?.sinResolver === true && fE?.aMano === true, 'la lista: sin «Resuelta», con «Resolver a mano»');
    ok(!(await alertas.notaAlerta(SA, gE.id, 'resuelta', 'Prueba P2: gateway de Eva')).ok, '«Resuelta» a secas sobre ella, no');
    const suya = await alertas.notaAlerta({ ...SA, id: D.Eva }, gE.id, 'resuelta_a_mano', 'Prueba P2: la de mi pago');
    ok(!suya.ok && /tuyo/.test(suya.msg) && (await v1(`select manual_at from driver_payout_reversals where id = $1`, [revE])).manual_at === null, 'Eva misma no la resuelve a mano (su persona), como desde la hermana');
    // (Revisión de Sonnet de 81856180) Entre «varias», una hecha o en curso: NO se resuelve a mano (el dinero se contaría dos veces); solo si todas fallaron.
    const sinMano = async () => (await v1(`select manual_at is null as n from driver_payout_reversals where id = $1`, [revE])).n && (await RD.miSaldo(D.Eva)).retenido === pago.Eva.m;
    const aManoDirecto = () => falla(`update driver_payout_reversals set manual_at = now(), manual_by = $2::uuid, manual_note = 'Prueba P2 directa' where id = $1`, [revE, ADM]);
    const h1 = await alertas.notaAlerta(SA, gE.id, 'resuelta_a_mano', 'Prueba P2: lo vi en Stripe');
    ok(!h1.ok && /Stripe ya hizo una \(trr_sim_p2v1_/.test(h1.msg) && await sinMano(), `varias y una hecha: no se marca a mano y lo retenido sigue («${(h1.msg ?? '').slice(0, 70)}…»)`);
    ok(/dinero_a_mano_stripe/.test(await aManoDirecto() ?? ''), 'y la base tampoco lo deja (la última consulta anotada dice que una salió)');
    const buscar = P.buscarDevolucion;
    try {
      P.buscarDevolucion = async () => ({ ok: true, varios: [{ id: 'trr_p2_falla', estado: 'fallido', centavos: pago.Eva.m }, { id: 'trr_p2_curso', estado: 'en_curso', centavos: pago.Eva.m }] });
      const c1 = await alertas.notaAlerta(SA, gE.id, 'resuelta_a_mano', 'Prueba P2: lo vi en Stripe');
      ok(!c1.ok && /va en curso \(trr_p2_curso\)/.test(c1.msg) && await sinMano(), `varias y una en curso: espera, no se marca a mano («${(c1.msg ?? '').slice(0, 60)}…»)`);
      ok(/dinero_a_mano_stripe/.test(await aManoDirecto() ?? ''), 'y la base tampoco (una en curso)');
      P.buscarDevolucion = async () => ({ ok: true, varios: [{ id: 'trr_p2_f1', estado: 'fallido', centavos: pago.Eva.m }, { id: 'trr_p2_f2', estado: 'fallido', centavos: pago.Eva.m }] });
      const mE = await alertas.notaAlerta(SA, gE.id, 'resuelta_a_mano', 'Prueba P2: las dos fallaron; el repartidor devolvió el dinero por transferencia');
      ok(mE.ok && !(await sinMano()) && (await RD.miSaldo(D.Eva)).retenido === 0, `varias y TODAS fallidas: «Resolver a mano» desde la gateway_review, y lo retenido se suelta (${JSON.stringify(mE)})`);
    } finally { P.buscarDevolucion = buscar; }
    await alertas.cerrarAlertasResueltas();
    ok((await alerta('transfer_reversal_stuck', `driver_payout_reversals:${revE}`)).ult === 'resuelta_sola' && (await alerta('gateway_review', `driver_payout_reversals:${revE}`)).ult === 'resuelta_a_mano', 'y su hermana se cierra sola («se resolvió a mano desde su alerta»)');
    const sinHermana = await v1(`select count(*)::int as n from money_alerts g where g.kind = 'gateway_review' and g.subject_id ~ '^driver_payout_reversals:[0-9]+$'
       and not exists (select 1 from money_alerts h where h.kind = 'transfer_reversal_stuck' and h.subject_id = g.subject_id)`);
    ok(sinHermana.n === 0, 'ninguna gateway_review de una reversión de repartidor sin su transfer_reversal_stuck en la base');
  } catch (e) {
    ok(false, `la parte B se cortó: ${e.stack || e.message}`);
  } finally {
    delete process.env.TOLATINO_SIM_DEVOLVER;
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
}

// Revisión de Sonnet de a35a8c14 · Concurrencia DE VERDAD: conexiones separadas (un pool) sobre lo guardado (prepararGuardado, que deja la base como estaba).
// Dos «Cancelar y devolver» con la MISMA llave a la vez; «Devolver al cliente» contra «Cancelar y devolver» a la vez; dos «Cancelar y devolver» con llaves
// distintas a la vez. Siempre: una sola devolución viva por cobro, nunca más de lo cobrado.
// La transacción de un cliente propio de la prueba (el pool de parteD; no la del helper), como lib/db.ts › tx.
const txDePool = (pool) => async (f) => { const c = await pool.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); } };
async function parteD() {
  console.log('\nD. A la vez (conexiones separadas)');
  const X = await ENV.prepararGuardado();
  const { Pool } = require(path.join(RAIZ, 'apps/web/node_modules/pg'));
  const pool = new Pool({ connectionString: ENT.DBURL, max: 8 });
  try {
    const { v1, nuevo, tramos, abrir, retener, uIndep, pide, P, lugar, admin } = X;
    const cobrado = async () => {
      const x = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') }); const [l] = await tramos(x.id); await abrir(x.id, l.id); await retener(l.id);
      const k = await v1(`select id::text, amount_cents as monto from leg_charges k where k.leg_id = $1::bigint and k.kind = 'leg' order by k.id desc limit 1`, [l.id]);
      await capturarCon(X, k.id, uIndep);
      return { ...x, leg: l.id, cobro: k.id, monto: k.monto };
    };
    const casos = [await cobrado(), await cobrado(), await cobrado()];
    await X.publicar();
    const RB = { db: () => pool, tx: txDePool(pool) };
    const RDM = require('../lib/repartidor-dinero.cjs').montar(RB).RD;
    const SES = { staff: { id: admin, role: 'admin', cities: [], ciudadesRol: [], puede: () => true } };
    const AV = [];
    const stubs = { 'next/cache': { revalidatePath() {} }, 'apps/web/lib/db.ts': RB, 'apps/web/lib/admin.ts': { auditar, staff: async () => SES.staff }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
      'apps/web/lib/repartidor-ofertas.ts': { buscarRepartidor: async () => null, SOLTAR_ESPERA_WEB_MS: 1, soltarTramoConCandado: async () => ({ quedan: 0 }) },
      'apps/web/lib/repartidor-dinero.ts': { ...RDM, costoConnect: async () => ({ cuentas: 0, pagos: 0, instante: 0, costo: 0, tope: 0 }) },
      'apps/web/lib/avisos.ts': { avisar: async (u, tpl, v, o) => { AV.push({ u, tpl, v, o }); return true; }, avisarNegocio: async () => true } };
    const ACC = cargarApp('apps/web/app/admin/acciones-reparto-vivo.ts', stubs);
    const S = SES.staff;
    const vivo = async (cobro) => (await pool.query(`select count(*)::int as n, coalesce(sum(amount_cents), 0)::int as suma from leg_charge_refunds where charge_id = $1::bigint and status <> 'failed'`, [cobro])).rows[0];
    const cobro = async (id) => (await pool.query(`select status, amount_cents as monto, refunded_cents as dev from leg_charges where id = $1::bigint`, [id])).rows[0];
    const paso = async (leg) => (await pool.query(`select status from delivery_legs where id = $1::bigint`, [leg])).rows[0].status;
    const unaVez = async (que, m) => { const v = await vivo(m.cobro), c = await cobro(m.cobro);
      ok(v.n === 1 && v.suma === m.monto && c.dev <= c.monto && c.dev === m.monto && c.status === 'refunded' && await paso(m.leg) === 'cancelled', `${que}: cancelado y UNA devolución por lo cobrado (${v.n} viva, ${v.suma} de ${m.monto} ¢; el cobro, ${c.status})`); };

    const [a, b, c] = casos, k = require('crypto').randomUUID();
    const r1 = await Promise.all([ACC.envioCancelar(a.numero, 'Prueba a la vez: doble toque', k), ACC.envioCancelar(a.numero, 'Prueba a la vez: doble toque', k)]);
    ok(r1.every((x) => x.ok && /Cancelado y devuelto/.test(x.mensaje)), `la misma llave dos veces a la vez: las dos contestan lo mismo («${r1.map((x) => (x.mensaje ?? '').slice(0, 40)).join('» / «')}»)`);
    await unaVez('la misma llave dos veces a la vez', a);
    ok((await pool.query(`select count(*)::int as n from audit_entries where action = 'reparto.cancelar' and target_id = $1`, [a.id])).rows[0].n === 1 && AV.filter((x) => x.v?.numero === a.numero).length <= 1, 'una sola auditoría de cancelar; un solo aviso');

    const r2 = await Promise.all([RDM.devolverTramo(S, b.cobro, b.monto, 'Prueba a la vez: devolver al cliente', `p2d-${Date.now()}`), ACC.envioCancelar(b.numero, 'Prueba a la vez: cancelar y devolver', require('crypto').randomUUID())]);
    ok(r2[1].ok, `«Devolver al cliente» y «Cancelar y devolver» a la vez: se cancela («${(r2[1].mensaje ?? '').slice(0, 90)}»; devolver: ${r2[0].ok ? 'ok' : r2[0].msg?.es ?? r2[0].mensaje})`);
    ok(r2[0].ok !== /Cancelado y devuelto/.test(r2[1].mensaje), 'exactamente uno de los dos devolvió; el otro lo dice');
    await unaVez('«Devolver al cliente» contra «Cancelar y devolver»', b);

    const r3 = await Promise.all([ACC.envioCancelar(c.numero, 'Prueba a la vez: dos personas', require('crypto').randomUUID()), ACC.envioCancelar(c.numero, 'Prueba a la vez: dos personas', require('crypto').randomUUID())]);
    ok(r3.filter((x) => x.ok).length === 1 && r3.some((x) => !x.ok && /terminó|cambió/.test(x.mensaje)), `dos personas a la vez con llaves distintas: una cancela, la otra «ya terminó» («${r3.map((x) => (x.mensaje ?? '').slice(0, 40)).join('» / «')}»)`);
    await unaVez('dos personas a la vez', c);
  } catch (e) {
    ok(false, `la parte D se cortó: ${e.stack || e.message}`);
  } finally { await pool.end().catch(() => {}); await X.cerrar(); }
}

async function parteC() {
  console.log('\nC. La pantalla servida (390 y 1440)');
  const { chromium } = require('playwright');
  const { execSync } = require('child_process');
  const OUT = process.env.DIN9W12P2_CAPTURAS ? `${process.env.DIN9W12P2_CAPTURAS.replace(/\/$/, '')}/` : ENT.OUT;
  fs.mkdirSync(OUT, { recursive: true });
  const X = await ENV.prepararGuardado();
  let br = null;
  try {
    const { v1, RD, nuevo, tramos, abrir, retener, uIndep, pide, P, lugar } = X;
    const cobrado = async () => {
      const x = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') }); const [l] = await tramos(x.id); await abrir(x.id, l.id); await retener(l.id);
      const k = await v1(`select id::text, amount_cents as monto from leg_charges k where k.leg_id = $1::bigint and k.kind = 'leg' order by k.id desc limit 1`, [l.id]);
      await capturarCon(X, k.id, uIndep);
      return { ...x, leg: l.id, cobro: k.id, monto: k.monto };
    };
    const a = await cobrado(), b = await cobrado();
    await X.publicar();
    const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
    const api = (pg, u, bd) => pg.evaluate(async ([u, bd]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(bd ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, bd]);
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    const espera = async (f, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f().catch(() => false)) return true; await dormir(250); } return false; };
    const usd = (c) => `$${(c / 100).toFixed(2)}`;
    br = await chromium.launch();
    for (const [nom, corto, o, d] of [['teléfono', 'tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }, a],
      ['computadora', 'esc', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'es-US' }, b]]) {
      console.log(`\n  ${nom}`);
      const ctx = await br.newContext(o), pg = await ctx.newPage();
      sql(`delete from otp_codes`);
      await pg.goto(ENT.B + '/entrar');
      const ac = await api(pg, '/api/cuenta/codigo', { telefono: '5705550199' });
      await api(pg, '/api/cuenta/verificar', { telefono: '5705550199', codigo: ac.codigoPrueba });
      const txt = async () => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
      const sinScroll = async () => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      await pg.goto(`${ENT.B}/admin/transacciones/envio/${d.numero.replace(/^#/, '')}`);
      ok(await espera(async () => /Cancelar el envío/.test(await txt())), 'el detalle con lo ya cobrado ofrece «Cancelar el envío»');
      await (await hidratado(pg.getByRole('button', { name: 'Cancelar el envío' }).first())).click();
      ok(await espera(async () => (await txt()).includes(`Cancelar y devolver ${usd(d.monto)}`)), `la hoja ofrece «Cancelar y devolver ${usd(d.monto)}» y «Cancelar sin devolver»`);
      ok(/Cancelar sin devolver/.test(await txt()) && (await txt()).includes(`Ya se cobraron ${usd(d.monto)}`) && await sinScroll(), 'dice lo ya cobrado; sin scroll horizontal');
      await pg.screenshot({ path: `${OUT}cancelar-devolver-${corto}.png`, fullPage: false });
      if (corto === 'esc') {
        await pg.getByRole('button', { name: 'Quien lo pidió nos pidió cancelarlo' }).click();
        await pg.getByRole('button', { name: /^Cancelar el envío$/ }).last().click();
        ok(await espera(async () => sql(`select status from delivery_legs where id = ${d.leg}`) === 'cancelled', 25000), 'tocar «Cancelar el envío» con «Cancelar y devolver»: el tramo queda cancelado');
        ok(await espera(async () => sql(`select coalesce(sum(amount_cents), 0) from leg_charge_refunds where charge_id = ${d.cobro} and status = 'done'`) === String(d.monto), 15000), 'y lo cobrado, devuelto entero (el servidor decidió el monto)');
        ok(await espera(async () => /Cancelado y devuelto/.test(await txt())), 'el aviso de la pantalla dice «Cancelado y devuelto»');
        await pg.screenshot({ path: `${OUT}cancelado-devuelto-${corto}.png`, fullPage: false });
      }
      await ctx.close();
    }
    // Una en inglés (teléfono): la misma hoja.
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US' }), pg = await ctx.newPage();
    sql(`delete from otp_codes`);
    await pg.goto(ENT.B + '/entrar');
    const ac = await api(pg, '/api/cuenta/codigo', { telefono: '5705550199' });
    await api(pg, '/api/cuenta/verificar', { telefono: '5705550199', codigo: ac.codigoPrueba });
    await ctx.addCookies([{ name: 'tl_lang', value: 'en', url: ENT.B }]);
    await pg.goto(`${ENT.B}/admin/transacciones/envio/${a.numero.replace(/^#/, '')}`);
    const t = async () => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
    if (await espera(async () => /Cancel the delivery/.test(await t()), 15000)) {
      await (await hidratado(pg.getByRole('button', { name: 'Cancel the delivery' }).first())).click();
      ok(await espera(async () => (await t()).includes(`Cancel and refund ${usd(a.monto)}`) && /Cancel without refunding/.test(await t())), 'en inglés: «Cancel and refund» y «Cancel without refunding»');
    } else ok(false, 'en inglés: no abrió el detalle en inglés');
    await pg.screenshot({ path: `${OUT}cancelar-devolver-en-tel.png`, fullPage: false });
    await ctx.close();
  } finally { if (br) await br.close(); await X.cerrar(); }
}

(async () => {
  if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
  if (process.env.STRIPE_SECRET_KEY) { console.error('✗ esta prueba corre contra el simulador: quita STRIPE_SECRET_KEY'); process.exit(1); }
  const t0 = Date.now();
  try { await parteA(); await parteB(); await parteD(); if (!process.env.DIN9W12P2_SIN_PANTALLAS) await parteC(); }
  catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e?.stack ?? e}`); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
