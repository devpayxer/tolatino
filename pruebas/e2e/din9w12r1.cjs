// 7 dic (9w-12r1, dos líneas de LAUNCH «→ 9w-12») · Cuatro partes:
//   A. «Devolución de tramo grande sin tope con segunda firma (9w-12p2)», LA LIBRERÍA REAL en UNA transacción que se deshace (repartidor-dinero.ts con su
//      simulador, reparto-admin-vivo.ts, acciones-reparto-vivo.ts, admin-devoluciones.ts): lo que el equipo devuelve de un envío sin segunda firma no pasa de
//      Configuración › reparto_devolucion_firma_cents; lo que pasa nace «por aprobar» (la base) y no toca Stripe; ni quien la pidió, ni quien pidió el envío,
//      ni el repartidor la aprueban (la app y la base); OTRA persona del equipo la aprueba (sale a Stripe, una vez) o la rechaza (no sale, no cuenta); las de
//      la misma acción esperan juntas; «Cancelar y devolver» por encima del umbral cancela y la devolución espera.
//   B. «Con "varias" en Stripe y una ya hecha, la reversión o devolución del dinero del repartidor queda retenida sin salida (9w-12p2)»: «Elegir cuál vale»
//      (revision-pasarela.ts REAL contra el simulador: sim_refunds y sim_transfer_reversals con su dato) para la devolución de un tramo y la reversión de un
//      pago fallido; el servidor le pregunta a Stripe; lo retenido se suelta una vez; dos decisiones a la vez → una; la base no deja cerrarla con otro id.
//   D. A la vez de verdad (conexiones separadas, lo guardado se deshace): dos personas aprueban la misma devolución a la vez → sale una vez; aprobar y
//      rechazar a la vez → una gana.
//   C. LA PANTALLA SERVIDA (390 y 1440, ES y una EN): Transacciones › Devoluciones por aprobar (aprobar desde el botón) y Repartidores › Pagos y costos con
//      «Elegir cuál vale» de una devolución de tramo (decidir desde el botón).
// Uso: PRUEBAS_URL=… DATABASE_URL=… node pruebas/e2e/din9w12r1.cjs  (con correr.mjs --servir). DIN9W12R1_SIN_PANTALLAS=1 salta C. Capturas en $DIN9W12R1_CAPTURAS.
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs');
const ENV = require('../lib/envios-prueba.cjs');
const M = require('../lib/repartidor-dinero.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const RAIZ = path.resolve(__dirname, '..', '..');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind ?? null, a.targetId ?? null, a.city ?? null, JSON.stringify(a.before ?? null), JSON.stringify(a.after ?? null), a.reason ?? null]);
const llave = () => require('crypto').randomUUID();
// 0337 · El umbral es fijo y la base lo exige (platform_config_fija): la prueba lo mueve con la marca de migración y la quita en la MISMA sentencia
// (set_config local dura lo que la transacción, y la prueba corre en una larga: si quedara puesta, la base dejaría pasar cualquier escritura).
const UMBRAL = `with m as (select set_config('tolatino.config_fija', 'migracion', true)),
  i as (insert into platform_config (key, value) select 'reparto_devolucion_firma_cents', to_jsonb($1::int) from m on conflict (key) do update set value = excluded.value returning 1)
  select set_config('tolatino.config_fija', '', true) from i`;
const sinUmbral = `delete from platform_config where key = 'reparto_devolucion_firma_cents'`;

// Lo del viaje YA cobrado (como din9w12p2: lo capturó el repartidor que lo tenía) y su PaymentIntent capturado en el simulador.
async function capturarCon(X, cobro, drv) {
  await X.atrasar(`update leg_charges set status = 'captured', captured_at = now(), driver_user = $2::uuid where id = $1::bigint and status = 'held'`, [cobro, drv]);
  await X.suelta(`update sim_intents i set status = 'succeeded', captured_cents = c.amount_cents from leg_charges c where c.id = $1::bigint and i.id = c.pi`, [cobro]);
}
const cobradoCon = (X) => async () => {
  const { nuevo, tramos, abrir, retener, v1, pide, P, lugar, uIndep } = X;
  const x = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') }); if (!x.ok) throw new Error(`mandao: ${x.msg.es}`);
  const [l] = await tramos(x.id); const c = await abrir(x.id, l.id); if (!c.ok) throw new Error(c.msg.es); await retener(l.id);
  const k = await v1(`select id::text, amount_cents as monto, pi from leg_charges k where k.leg_id = $1::bigint and k.kind = 'leg' order by k.id desc limit 1`, [l.id]);
  await capturarCon(X, k.id, uIndep);
  return { ...x, leg: l.id, cobro: k.id, monto: k.monto, pi: k.pi };
};
// La regla «sin respuesta» REAL de lib/cobro-fuera.ts.
const sinRespuesta = () => { const sr = /export const SIN_RESPUESTA = new Set\(\[([^\]]*)\]\)/.exec(fs.readFileSync(path.join(RAIZ, 'apps/web/lib/cobro-fuera.ts'), 'utf8')); return { SIN_RESPUESTA: new Set([...sr[1].matchAll(/"([^"]+)"/g)].map((m) => m[1])) }; };
const montarRV = (B, m) => cargar('apps/web/lib/revision-pasarela.ts', { './db': B, './cobros': m.cobros, './pagos/pasarela': { pasarela: m.P }, './cobro-fuera': sinRespuesta(), './dinero-alertas': m.alertas,
  './admin': { auditar }, './consulta-pasarela': m.K, './su-persona': cargar('apps/web/lib/su-persona.ts'), './repartidor-dinero': m.RD });
const staffDe = async (v1, rol) => (await v1(`select user_id::text as id from staff_members where role = $1 and status = 'active' order by user_id limit 1`, [rol])).id;

async function parteA() {
  console.log('A. La segunda firma de una devolución grande (la librería real)');
  const X = await ENV.preparar();
  try {
    const { suelta, v1, falla, estado, pide, uIndep, admin } = X;
    const AV = [], SES = { staff: null };
    const MM = M.montar(X.B), RDM = MM.RD;
    const AVEQ = [];
    const RD = { ...X.RD, intencionDevolucionTramo: RDM.intencionDevolucionTramo, ejecutarDevolucionTramo: RDM.ejecutarDevolucionTramo, devolverTramo: RDM.devolverTramo,
      avisarDevolucionPorAprobar: async (...x) => { AVEQ.push(x); return RDM.avisarDevolucionPorAprobar(...x); } };
    const stubs = { 'next/cache': { revalidatePath() {} }, 'apps/web/lib/db.ts': X.B, 'apps/web/lib/admin.ts': { auditar, staff: async () => SES.staff }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
      'apps/web/lib/reparto-envios.ts': X.E, 'apps/web/lib/repartidor-ofertas.ts': X.D, 'apps/web/lib/repartidor-dinero.ts': { ...RD, costoConnect: async () => ({ cuentas: 0, pagos: 0, instante: 0, costo: 0, tope: 0 }) },
      'apps/web/lib/avisos.ts': { avisar: async (u, tpl, v, o) => { AV.push({ u, tpl, v, o }); return true; }, avisarNegocio: async (n, tpl, v, o) => { AV.push({ n, tpl, v, o }); return true; }, avisarMuchos: async (ids, tpl, v, o) => { AV.push({ ids, tpl, v, o }); } },
      'apps/web/lib/llamada.ts': { llamadasDeTramos: async () => new Map(), costoLlamadas: async () => ({ llamadas: 0, costo: 0, tope: 0, numero: 100 }) } };
    const ACC = cargarApp('apps/web/app/admin/acciones-reparto-vivo.ts', stubs), LIB = cargarApp('apps/web/lib/admin-reparto-9w.ts', stubs);
    const COLA = cargarApp('apps/web/lib/admin-devoluciones.ts', { 'apps/web/lib/db.ts': X.B });
    const FIN = await staffDe(v1, 'finanzas');
    const S = { id: admin, role: 'admin', cities: [], ciudadesRol: [], puede: () => true }, S2 = { ...S, id: FIN, role: 'finanzas' };
    SES.staff = S;
    const cobrado = cobradoCon(X);
    const dev = async (id) => v1(`select id::text, status as st, amount_cents as monto, stripe_refund_id as re, sent_at, attempts, gateway_ref as gref, second_by::text as firma, second_at, second_note as nota
      from leg_charge_refunds where id = $1::bigint`, [id]);
    const devPorLlave = async (k) => v1(`select id::text, status as st from leg_charge_refunds where idem_key = $1`, [`dev-${k}`]);
    const simRef = async (pi) => (await v1(`select count(*)::int as n from sim_refunds where payment_intent = $1`, [pi])).n;
    const firmas = async (id) => (await v1(`select count(*)::int as n from audit_entries where action = 'repartidor.devolucion_firma' and after->>'devolucion' = $1`, [id])).n;

    console.log('\n1. Por debajo del umbral sale; lo que lo pasa espera (la base) y no toca Stripe');
    const m1 = await cobrado();
    const T = Math.max(3, Math.floor(m1.monto / 2));
    await suelta(UMBRAL, [T]);
    const s0 = await simRef(m1.pi);
    const k1 = llave(), a = await RDM.devolverTramo(S, m1.cobro, T - 1, 'Prueba R1: bajo el umbral', k1);
    ok(a.ok && !a.porAprobar && (await devPorLlave(k1)).st === 'done' && await simRef(m1.pi) === s0 + 1, `${T - 1} ¢ de ${m1.monto} (umbral ${T} ¢): sale a Stripe sin segunda firma`);
    const k2 = llave(), b = await RDM.devolverTramo(S, m1.cobro, 2, 'Prueba R1: pasa el umbral', k2);
    const bId = (await devPorLlave(k2))?.id, b0 = await dev(bId);
    ok(b.ok && b.porAprobar === true && b0.st === 'awaiting', `2 ¢ más pasan del umbral: queda «por aprobar» (${b0?.st})`);
    ok(!b0.re && !b0.sent_at && b0.attempts === 0 && !b0.gref && await simRef(m1.pi) === s0 + 1, 'y no se mandó: sin id de Stripe, sin envío, sin intentos; Stripe no tiene otra');
    ok(AV.length === 0 && (await RDM.devolverTramo(S, m1.cobro, 2, 'Prueba R1: pasa el umbral', k2)).porAprobar === true
      && (await v1(`select count(*)::int as n from leg_charge_refunds where charge_id = $1::bigint`, [m1.cobro])).n === 2, 'la misma llave otra vez: la misma, por aprobar (no nace otra)');
    ok(await RDM.ejecutarDevolucionTramo(bId) === 'awaiting' && !(await dev(bId)).sent_at && await simRef(m1.pi) === s0 + 1, 'lo que el barrido llama (ejecutar) no la manda');
    ok((await LIB.envioDe(S, m1.numero)).tramos[0].cobros.find((c) => c.id === m1.cobro)?.porDevolver === m1.monto - (T - 1) - 2, 'el detalle ya no ofrece lo que espera (no se pide dos veces)');
    const q1 = await COLA.colaDevolucionesFirma(S, 'pendientes', null), q2 = await COLA.colaDevolucionesFirma(S2, 'pendientes', null);
    const f1 = q1.filas.find((x) => x.id === bId), f2 = q2.filas.find((x) => x.id === bId);
    ok(q1.umbral === T && q1.kpi.pendientes >= 1 && f1?.mio === true && f1.puede === false && f2?.puede === true && f2.monto === 2 && f2.envio === m1.numero, 'la cola: a quien la pidió le sale como suya (sin botones); a otra persona, para decidir');
    ok(!(await COLA.colaDevolucionesFirma({ ...S2, cities: ['alw'] }, 'pendientes', null)).filas.some((x) => x.id === bId) && (await COLA.colaDevolucionesFirma({ ...S2, puede: () => false }, 'pendientes', null)) === null, 'otra ciudad no la ve; sin «Transacciones › ver», nada');

    console.log('\n2. Quién NO la aprueba (la app y la base)');
    const sigue = async () => (await dev(bId)).st === 'awaiting' && await simRef(m1.pi) === s0 + 1;
    const no = async (que, s, rx, nota = 'Prueba R1: la apruebo') => { const r = await RDM.decidirDevolucionFirma(s, bId, true, nota); ok(!r.ok && rx.test(r.msg?.es ?? '') && await sigue(), `${que}: no («${(r.msg?.es ?? '').slice(0, 70)}»)`); };
    await no('quien la pidió', S, /la pediste tú/);
    await no('quien pidió el envío', { ...S, id: pide }, /la pediste tú|envío de tu cuenta/);
    await no('el repartidor al que se le cobró', { ...S, id: uIndep }, /la pediste tú|envío de tu cuenta/);
    await no('sin «Transacciones › aprobar»', { ...S2, puede: () => false }, /permiso/);
    await no('de otra ciudad', { ...S2, cities: ['alw'] }, /ya no está/);
    await no('sin nota', S2, /nota/, 'no');
    for (const [que, u] of [['quien la pidió', admin], ['quien pidió el envío', pide], ['el repartidor', uIndep]]) {
      const e = await falla(`update leg_charge_refunds set status = 'pending', second_by = $2::uuid, second_note = 'Prueba R1 directa' where id = $1::bigint`, [bId, u]);
      ok(/leg_charge_refunds_firma/.test(e ?? ''), `la base: ${que} tampoco («${(e ?? '').slice(0, 70)}»)`);
    }
    ok(/leg_charge_refunds_firma/.test(await falla(`update leg_charge_refunds set status = 'pending' where id = $1::bigint`, [bId]) ?? ''), 'la base: sin segunda firma, no se aprueba');
    // (Revisión de Sonnet de 9ffce28e) La ciudad del rol también en la base: un rol de Reading no firma una de Hazleton.
    const RDG = (await v1(`select user_id::text as id from staff_members where status = 'active' and cities = '{rdg}'::text[] order by user_id limit 1`))?.id;
    ok(!!RDG && /leg_charge_refunds_firma/.test(await falla(`update leg_charge_refunds set status = 'pending', second_by = $2::uuid, second_note = 'Prueba R1 otra ciudad' where id = $1::bigint`, [bId, RDG]) ?? ''), 'la base: alguien del equipo de otra ciudad tampoco');
    ok((await v1(`select editable from config_keys where key = 'reparto_devolucion_firma_cents'`)).editable === false, 'el umbral no se edita desde Configuración (solo por migración)');
    // 0337 · Y lo cumple la base: una escritura directa no lo cambia (ni poniéndolo editable); quitar su fila vuelve al fijo.
    ok(/config_fija|es fija/.test(await falla(`insert into platform_config (key, value) values ('reparto_devolucion_firma_cents', '99') on conflict (key) do update set value = excluded.value`) ?? ''), 'la base: el umbral fijo no se cambia con una escritura directa');
    ok(/es fija/.test(await falla(`update config_keys set editable = true where key = 'reparto_devolucion_firma_cents'`) ?? ''), 'la base: ni se vuelve editable desde fuera de una migración');
    ok(/una por aprobar no se manda/.test(await falla(`update leg_charge_refunds set sent_at = now(), gateway_ref = 'leg_charge_refunds:' || id where id = $1::bigint`, [bId]) ?? ''), 'la base: una por aprobar no se manda');
    ok(/una devolución nace pendiente/.test(await falla(`insert into leg_charge_refunds (charge_id, city_id, amount_cents, reason, idem_key, created_by, status) values ($1::bigint, null, 1, 'Prueba R1', 'dev-r1-directa', $2::uuid, 'done')`, [m1.cobro, admin]) ?? ''), 'la base: nadie la escribe aprobada de entrada');
    ok(await sigue() && !(await firmas(bId)), 'y nada cambió: por aprobar, sin auditoría de firma');

    console.log('\n3. OTRA persona del equipo la aprueba: sale una vez');
    const ap = await RDM.decidirDevolucionFirma(S2, bId, true, 'Prueba R1: revisé el envío y el motivo');
    const b1 = await dev(bId);
    ok(ap.ok && ap.st === 'done' && b1.st === 'done' && !!b1.re && b1.firma === FIN && !!b1.second_at && b1.nota === 'Prueba R1: revisé el envío y el motivo' && await simRef(m1.pi) === s0 + 2, `aprobada por otra persona: sale a Stripe (${b1.re}), con quién, cuándo y su nota`);
    const au = await v1(`select reason, after, actor_id::text as actor from audit_entries where action = 'repartidor.devolucion_firma' and after->>'devolucion' = $1`, [bId]);
    ok(await firmas(bId) === 1 && au.after.decision === 'aprobada' && au.actor === FIN && au.reason === 'Prueba R1: revisé el envío y el motivo', 'en la auditoría: quién la aprobó, la decisión y su nota');
    const otra = await RDM.decidirDevolucionFirma(S2, bId, true, 'Prueba R1: otra vez');
    ok(!otra.ok && /ya la decidió/.test(otra.msg.es) && await simRef(m1.pi) === s0 + 2 && await firmas(bId) === 1, 'otra vez: «ya la decidió», nada sale dos veces');
    ok(/segunda firma se pone una vez/.test(await falla(`update leg_charge_refunds set second_note = 'Prueba R1 cambia la nota' where id = $1::bigint`, [bId]) ?? ''), 'la base: la firma no se cambia después');
    ok((await v1(`select refunded_cents as r from leg_charges where id = $1::bigint`, [m1.cobro])).r === T + 1, `el cobro suma lo devuelto (${T + 1} ¢)`);

    console.log('\n4. La rechaza: no sale y no cuenta');
    // Lo aprobado con segunda firma no cuenta en lo que se devuelve SIN ella: llegar justo al umbral (sin pasarlo) todavía sale solo.
    const kj = llave(), cj = await RDM.devolverTramo(S, m1.cobro, 1, 'Prueba R1: justo al umbral', kj);
    ok(cj.ok && !cj.porAprobar && (await devPorLlave(kj)).st === 'done', `justo al umbral (${T} ¢ sin segunda firma, sin pasarlo): sale sola`);
    const k3 = llave(), c3 = await RDM.devolverTramo(S, m1.cobro, 2, 'Prueba R1: una más', k3), cId = (await devPorLlave(k3)).id;
    ok(c3.ok && c3.porAprobar === true, 'otra (la pasa): por aprobar');
    const re = await RDM.decidirDevolucionFirma(S2, cId, false, 'Prueba R1: el motivo no alcanza');
    const c1 = await dev(cId);
    ok(re.ok && re.st === 'rejected' && c1.st === 'rejected' && !c1.re && !c1.sent_at && c1.firma === FIN && await simRef(m1.pi) === s0 + 3, 'rechazada con nota: no sale nada');
    ok((await LIB.envioDe(S, m1.numero)).tramos[0].cobros.find((c) => c.id === m1.cobro)?.porDevolver === m1.monto - (T + 2), 'lo rechazado vuelve a ofrecerse (no cuenta en lo devuelto)');
    const c3b = await RDM.devolverTramo(S, m1.cobro, 2, 'Prueba R1: una más', k3);
    ok(!c3b.ok && /la rechazó/.test(c3b.msg.es), `la misma llave otra vez lo dice («${c3b.msg?.es?.slice(0, 60)}»)`);
    ok((await v1(`select after->>'decision' as d from audit_entries where action = 'repartidor.devolucion_firma' and after->>'devolucion' = $1`, [cId])).d === 'rechazada', 'en la auditoría, rechazada');
    ok((await COLA.colaDevolucionesFirma(S2, 'rechazadas', null)).filas.some((x) => x.id === cId && x.notaDecision === 'Prueba R1: el motivo no alcanza') && (await COLA.colaDevolucionesFirma(S2, 'aprobadas', null)).filas.some((x) => x.id === bId && x.salida === 'done'), 'la cola las enseña: aprobada (salió) y rechazada (con su nota)');

    console.log('\n5. Las de la misma acción esperan juntas (no a medias)');
    const m2 = await cobrado();
    const T2 = Math.max(3, Math.floor(m2.monto / 2));
    await suelta(UMBRAL, [T2]);
    const s2 = await simRef(m2.pi);
    const par = await X.B.tx(async (c) => [await RDM.intencionDevolucionTramo(c, S, m2.cobro, T2 - 1, 'Prueba R1: parte 1', 'dev-r1-p1'), await RDM.intencionDevolucionTramo(c, S, m2.cobro, 2, 'Prueba R1: parte 2', 'dev-r1-p2')]);
    const st2 = (await suelta(`select status from leg_charge_refunds where charge_id = $1::bigint order by id`, [m2.cobro])).rows.map((r) => r.status);
    ok(par[0].estado === 'pending' && par[1].estado === 'awaiting' && st2.join() === 'awaiting,awaiting' && await simRef(m2.pi) === s2, `la primera (bajo el umbral) y la segunda (lo pasa) en la misma acción: las dos por aprobar (${st2.join(', ')}); nada a Stripe`);

    console.log('\n6. «Cancelar y devolver» por encima del umbral: se cancela y la devolución espera');
    await suelta(UMBRAL, [1]);
    const m3 = await cobrado(), s3 = await simRef(m3.pi);
    AV.length = 0;
    const r3 = await ACC.envioCancelar(m3.numero, 'Quien lo pidió nos pidió cancelarlo', llave());
    const d3 = (await suelta(`select id::text, status, amount_cents as monto from leg_charge_refunds where charge_id = $1::bigint`, [m3.cobro])).rows;
    ok(r3.ok && await estado(m3.leg) === 'cancelled' && /segunda firma/.test(r3.mensaje) && !/Cancelado y devuelto/.test(r3.mensaje), `cancelado; la respuesta dice que la devolución espera («${(r3.mensaje ?? '').slice(0, 110)}»)`);
    ok(d3.length === 1 && d3[0].status === 'awaiting' && d3[0].monto === m3.monto && await simRef(m3.pi) === s3, `una devolución por lo cobrado (${d3[0]?.monto} ¢), por aprobar; nada a Stripe`);
    const cli = AV.find((x) => x.tpl === 'mandao_cancelado');
    ok(!!cli && /lo está revisando el equipo/.test(cli.v.cargo.es) && /reviewing/.test(cli.v.cargo.en) && !/te devolvemos/.test(cli.v.cargo.es), `al cliente no se le promete lo que falta aprobar, ES/EN («${cli?.v.cargo.es}»)`);
    ok(AVEQ.length === 1 && AVEQ[0][0] === admin && AVEQ[0][1] === 'hzl' && AVEQ[0][2] === m3.monto, `al equipo de dinero se le avisa una vez, por lo que espera (${JSON.stringify(AVEQ[0]?.slice(1))})`);
    const ap3 = await RDM.decidirDevolucionFirma(S2, d3[0].id, true, 'Prueba R1: confirmado con quien pagó');
    ok(ap3.ok && ap3.st === 'done' && (await v1(`select status, refunded_cents as r from leg_charges where id = $1::bigint`, [m3.cobro])).r === m3.monto && await simRef(m3.pi) === s3 + 1, 'otra persona la aprueba: devuelto entero, una vez');
  } finally { delete process.env.TOLATINO_SIM_DEVOLVER; await X.cerrar(); }
}

async function parteB() {
  console.log('\nB. «Elegir cuál vale» para el dinero del repartidor (Stripe con varias y una hecha)');
  const X = await ENV.preparar();
  try {
    const { suelta, v1, falla, atrasar, admin, uIndep } = X;
    const MM = M.montar(X.B), { RD, alertas } = MM, RV = montarRV(X.B, MM);
    await M.encender(v1);
    const FIN = await staffDe(v1, 'finanzas');
    const SA = { id: admin, role: 'admin', cities: [], puede: () => true }, S2 = { ...SA, id: FIN, role: 'finanzas' }, S3 = { ...SA, id: await staffDe(v1, 'soporte'), role: 'soporte' };
    const alerta = async (kind, sujeto) => (await v1(`select a.id::text, (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) as ult from money_alerts a where a.kind = $1 and a.subject_id = $2`, [kind, sujeto])) ?? null;
    const revisiones = async (t, id) => (await v1(`select count(*)::int as n from gateway_reviews where subject_kind = $1 and subject_id = $2::bigint`, [t, id])).n;
    const decisiones = async (al) => (await suelta(`select after from audit_entries where action = 'dinero.alerta.decidir' and target_id = $1`, [al])).rows;

    console.log('\n1. La devolución de un tramo');
    const m = await cobradoCon(X)();
    process.env.TOLATINO_SIM_DEVOLVER = 'caida';
    const r0 = await RD.devolverTramo(SA, m.cobro, m.monto, 'Prueba R1 B: devolver', `r1b-${Date.now()}`);
    delete process.env.TOLATINO_SIM_DEVOLVER;
    const d0 = await v1(`select id::text, status as st, gateway_ref as g from leg_charge_refunds where charge_id = $1::bigint`, [m.cobro]);
    ok(!r0.ok && d0.st === 'pending' && !!d0.g, `Stripe no contestó: en camino con su dato (${d0.g})`);
    // Stripe la tiene DOS veces (la llave volvió a valer y no enseñó la primera): las dos con el dato de la intención.
    const reA = `re_sim_r1a_${d0.id}`, reB = `re_sim_r1b_${d0.id}`;
    for (const id of [reA, reB]) await suelta(`insert into sim_refunds (id, payment_intent, amount_cents, metadata) values ($1, $2, $3, jsonb_build_object('tl_intencion', $4::text))`, [id, m.pi, m.monto, d0.g]);
    await atrasar(`update leg_charge_refunds set key_from = now() - interval '30 hours', last_sent_at = now() - interval '15 minutes', attempts = greatest(attempts, 1) where id = $1::bigint`, [d0.id]);
    const q0 = await RD.resolverDevolucionTramo(d0.id, { origen: 'equipo', staff: admin });
    const gL = await alerta('gateway_review', `leg_charge_refunds:${d0.id}`);
    ok(q0.resultado === 'varios' && q0.st === 'pending' && !!gL, `la consulta dice «varios»: sigue en camino y nace su alerta «Lo que dijo Stripe no se cierra solo» (${q0.resultado})`);
    const fila = (await alertas.alertasDinero(S2, true, null, 100, 14, 'repartidor')).filas.find((x) => x.id === gL?.id);
    ok(!!fila?.revisar && fila.revisar.hallados.filter((h) => h.vale).map((h) => h.id).sort().join() === [reA, reB].sort().join() && !fila.suya, 'Pagos y costos la enseña con «Elegir cuál vale» y las dos que valen');
    ok(!(await alertas.notaAlerta(SA, gL.id, 'resuelta_a_mano', 'Prueba R1 B: lo vi en Stripe')).ok, 'su alerta no se resuelve a mano');
    // Y desde su alerta «sin respuesta» (refund_stuck, la que deja el barrido a los 5 intentos): antes decía «míralo en Stripe», sin salida.
    await suelta(`insert into money_alerts (kind, subject_id, city_id, amount_cents, detail) values ('refund_stuck', $1, 'hzl', $2, '{"es":"Prueba R1","en":"Test R1"}'::jsonb)`, [`leg_charge_refunds:${d0.id}`, m.monto]);
    const sL = await alerta('refund_stuck', `leg_charge_refunds:${d0.id}`);
    const mano = await alertas.notaAlerta(SA, sL.id, 'resuelta_a_mano', 'Prueba R1 B: lo vi en Stripe');
    ok(!mano.ok && /Elige cuál vale/.test(mano.msg) && (await v1(`select manual_at from leg_charge_refunds where id = $1::bigint`, [d0.id])).manual_at === null, `desde su alerta «sin respuesta», «Resolver a mano» no (el dinero dos veces) y dice dónde se decide («${(mano.msg ?? '').slice(0, 70)}…»)`);
    ok(/dinero_varios_revision/.test(await falla(`update leg_charge_refunds set status = 'done', stripe_refund_id = $2 where id = $1::bigint`, [d0.id, reA]) ?? ''), 'la base: con «varios», no se cierra como hecha sin la decisión del equipo');
    const suya = await RV.decidirRevision({ ...SA, id: uIndep }, gL.id, reA, 'Prueba R1 B: la mía');
    ok(!suya.ok && /tu cuenta/.test(suya.msg), `el repartidor del tramo no la decide (su persona) («${suya.msg.slice(0, 50)}…»)`);
    // (Revisión de Sonnet de 9ffce28e) Quien pidió la devolución (SA) tampoco elige cuál vale de la suya.
    const pidio = await RV.decidirRevision(SA, gL.id, reA, 'Prueba R1 B: la que pedí yo');
    ok(!pidio.ok && /tu cuenta/.test(pidio.msg) && !(await revisiones('leg_charge_refunds', d0.id)), `quien pidió la devolución no la decide («${pidio.msg.slice(0, 50)}…»)`);
    ok((await alertas.alertasDinero(SA, true, null, 100, 14, 'repartidor')).filas.find((x) => x.id === gL.id)?.suya === true, 'y a quien la pidió le sale como suya (sin el botón)');
    const otro = await RV.decidirRevision(S3, gL.id, 're_sim_r1_otro', 'Prueba R1 B: esta');
    ok(!otro.ok && /no está entre/.test(otro.msg), 'un id que Stripe no tiene para esta intención: no');
    ok(!(await RV.decidirRevision(S3, gL.id, 'ninguno', 'Prueba R1 B: ninguna')).ok, '«ninguna vale» no (devuelve dinero: solo «vale»)');
    const consultas = async (u) => (await v1(`select count(*)::int as n from gateway_checks where subject_kind = 'leg_charge_refunds' and subject_id = $1::bigint and staff_id = $2::uuid`, [d0.id, u])).n;
    const nC = { [S3.id]: await consultas(S3.id), [FIN]: await consultas(FIN) };
    const dos = await Promise.all([RV.decidirRevision(S3, gL.id, reA, 'Prueba R1 B: vale la primera'), RV.decidirRevision(S2, gL.id, reB, 'Prueba R1 B: vale la segunda')]);
    const gana = dos.findIndex((x) => x.ok), vale = gana === 0 ? reA : reB, sobra = gana === 0 ? reB : reA;
    ok(dos.filter((x) => x.ok).length === 1 && /Ya lo decidió|Ya no está/.test(dos.find((x) => !x.ok)?.msg ?? ''), `dos personas a la vez: decide una; la otra lo sabe («${dos.map((x) => x.msg.slice(0, 45)).join('» / «')}»)`);
    const d1 = await v1(`select status as st, stripe_refund_id as re from leg_charge_refunds where id = $1::bigint`, [d0.id]);
    ok(d1.st === 'done' && d1.re === vale && await revisiones('leg_charge_refunds', d0.id) === 1, `hecha con la que eligió (${vale}), una decisión`);
    ok(/Salió de más en Stripe/.test(dos[gana].msg) && dos[gana].msg.includes(sobra), 'la respuesta dice lo que salió de más (no se deshace desde aquí)');
    const dc = await decisiones(gL.id);
    ok(dc.length === 1 && dc[0].after.decision === `vale ${vale}` && dc[0].after.salio_de_mas.some((x) => x.startsWith(sobra)), 'en la auditoría: quién, cuál vale y lo que salió de más');
    ok(!!(await v1(`select 1 as x from audit_entries where action = 'repartidor.devolucion_hecha' and after->>'refund' = $1`, [vale])), 'y el cierre de la devolución (sistema)');
    const quien = gana === 0 ? S3.id : FIN;
    ok(await consultas(quien) > nC[quien], 'el servidor volvió a preguntar a Stripe antes de decidir (consulta anotada con quien decidió)');
    ok((await v1(`select refunded_cents as r from leg_charges where id = $1::bigint`, [m.cobro])).r === m.monto, `el cobro suma lo devuelto UNA vez (${m.monto} ¢)`);
    ok(await RD.ejecutarDevolucionTramo(d0.id) === 'done' && (await v1(`select stripe_refund_id as re from leg_charge_refunds where id = $1::bigint`, [d0.id])).re === vale, 'el barrido después: no cambia nada');
    ok((await alerta('refund_stuck', `leg_charge_refunds:${d0.id}`)).ult === 'resuelta_sola', 'su alerta «sin respuesta» se cierra sola');
    ok(!(await RV.decidirRevision(S3, gL.id, vale, 'Prueba R1 B: otra vez')).ok && await revisiones('leg_charge_refunds', d0.id) === 1, 'otra vez: no');

    console.log('\n2. La reversión de un pago fallido: lo retenido se suelta una vez');
    const cli = await M.cliente(v1, 'Cliente R1');
    const base = (Date.now() % 1_000_000_000) * 1000 + 9500;
    const drv = await M.repartidor(v1, RD, 'Rita R1');
    const leg = base, q = await M.cotizacion(v1, 1900);
    await M.tramo((t) => suelta(t), v1, { id: leg, cliente: cli, estado: 'accepted', drv });
    const rt = await RD.retenerTramo({ tramo: leg, clase: 'leg', quien: cli, pm: M.PM, llave: `r1-${leg}`, cotizacion: q.id }); if (!rt.ok) throw new Error(`retener: ${JSON.stringify(rt)}`);
    const cb = await RD.cobrarTramo(rt.cobro, drv); if (!cb.ok) throw new Error(`cobrar: ${JSON.stringify(cb)}`);
    await M.estadoTramo((t) => suelta(t), v1, leg, 'delivered', drv);
    await RD.asentarEntrega(leg);
    const semana = (await RD.semanaAPagar()).semana;
    await RD.pagarSemana({ semana, forzar: true });
    const pago = await v1(`select p.id::text, p.amount_cents as m from driver_payouts p where p.user_id = $1::uuid and p.kind = 'weekly' and p.week = $2`, [drv, semana]);
    await RD.ejecutarPago(pago.id);
    const dp = await v1(`select transfer_id as tr, payout_id as po from driver_payouts where id = $1`, [pago.id]);
    process.env.TOLATINO_SIM_DEVOLVER = 'caida';
    await RD.simResultadoPago(dp.po, 'failed');
    await RD.pagoFallido(pago.id);
    const rev = (await v1(`select id::text, gateway_ref as g from driver_payout_reversals where payout_id = $1`, [pago.id]));
    delete process.env.TOLATINO_SIM_DEVOLVER;
    ok(!!rev && (await RD.miSaldo(drv)).retenido === pago.m, `el banco devolvió el pago y Stripe no contestó la reversión: lo de su pago, retenido (${pago.m} ¢)`);
    const trA = `trr_sim_r1v1_${rev.id}`, trB = `trr_sim_r1v2_${rev.id}`;
    for (const id of [trA, trB]) await suelta(`insert into sim_transfer_reversals (id, transfer_id, amount_cents, metadata) values ($1, $2, $3, jsonb_build_object('tl_intencion', $4::text))`, [id, dp.tr, pago.m, rev.g]);
    await atrasar(`update driver_payout_reversals set key_from = now() - interval '30 hours', last_sent_at = now() - interval '15 minutes' where id = $1`, [rev.id]);
    await RD.ejecutarReversionRepartidor(rev.id);
    const gR = await alerta('gateway_review', `driver_payout_reversals:${rev.id}`);
    ok(!!gR && (await v1(`select status from driver_payout_reversals where id = $1`, [rev.id])).status === 'pending' && (await RD.miSaldo(drv)).retenido === pago.m, 'Stripe tiene dos: nace su alerta y lo retenido sigue (sin salida antes de este arreglo)');
    const hM = await alertas.notaAlerta(SA, gR.id, 'resuelta_a_mano', 'Prueba R1 B: lo vi en Stripe');
    ok(!hM.ok && /Elige cuál vale/.test(hM.msg), '«Resolver a mano» no, y apunta a «Elegir cuál vale»');
    ok(/dinero_varios_revision/.test(await falla(`update driver_payout_reversals set status = 'done', stripe_reversal_id = $2 where id = $1`, [rev.id, trA]) ?? ''), 'la base: no se cierra con un id sin la decisión del equipo');
    const fR = (await alertas.alertasDinero(SA, true, null, 100, 14, 'repartidor')).filas.find((x) => x.id === gR.id);
    ok(fR?.revisar?.hallados.filter((h) => h.vale).length === 2 && !fR.suya, 'Pagos y costos: «Elegir cuál vale» con las dos');
    ok((await alertas.alertasDinero({ ...SA, id: drv }, true, null, 100, 14, 'repartidor')).filas.find((x) => x.id === gR.id)?.suya === true, 'al repartidor mismo le sale como suya (sin el botón)');
    const dosR = await Promise.all([RV.decidirRevision(S2, gR.id, trB, 'Prueba R1 B: vale la segunda'), RV.decidirRevision(SA, gR.id, trA, 'Prueba R1 B: vale la primera')]);
    const ganaR = dosR.findIndex((x) => x.ok), valeR = ganaR === 0 ? trB : trA;
    ok(dosR.filter((x) => x.ok).length === 1 && /soltó, una vez/.test(dosR[ganaR]?.msg ?? ''), `dos a la vez: decide una («${(dosR[ganaR]?.msg ?? '').slice(0, 90)}…»)`);
    const rv1 = await v1(`select z.status, z.stripe_reversal_id as trr, p.reversal_id as pr from driver_payout_reversals z join driver_payouts p on p.id = z.payout_id where z.id = $1`, [rev.id]);
    const sal = await RD.miSaldo(drv);
    ok(rv1.status === 'done' && rv1.trr === valeR && rv1.pr === valeR && sal.retenido === 0 && await revisiones('driver_payout_reversals', rev.id) === 1, `la reversión hecha con la elegida (${valeR}) y lo retenido suelto, una vez (${JSON.stringify({ ...rv1, retenido: sal.retenido })})`);
    ok(!!(await v1(`select 1 as x from audit_entries where action = 'repartidor.pago_revertido' and after->>'reversion' = $1`, [valeR])) && (await decisiones(gR.id)).length === 1, 'en la auditoría: el cierre y la decisión (una)');
    await RD.ejecutarReversionRepartidor(rev.id);
    ok((await RD.miSaldo(drv)).retenido === 0 && (await v1(`select stripe_reversal_id as t from driver_payout_reversals where id = $1`, [rev.id])).t === valeR, 'el barrido después: no cambia nada');
    const her = await alerta('transfer_reversal_stuck', `driver_payout_reversals:${rev.id}`);
    ok(!her || her.ult === 'resuelta_sola', `su alerta «sin respuesta», si la había, se cierra sola (${her?.ult ?? 'no había'})`);
  } catch (e) {
    ok(false, `la parte B se cortó: ${e.stack || e.message}`);
  } finally { delete process.env.TOLATINO_SIM_DEVOLVER; await X.cerrar(); }
}

const txDePool = (pool) => async (f) => { const c = await pool.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); } };
async function parteD() {
  console.log('\nD. A la vez de verdad (conexiones separadas)');
  const X = await ENV.prepararGuardado();
  const { Pool } = require(path.join(RAIZ, 'apps/web/node_modules/pg'));
  const pool = new Pool({ connectionString: ENT.DBURL, max: 8 });
  try {
    const { v1, admin } = X;
    const cobrado = cobradoCon(X);
    const a = await cobrado(), b = await cobrado();
    await X.suelta(UMBRAL, [1]);
    await X.publicar();
    const RDM = M.montar({ db: () => pool, tx: txDePool(pool) }).RD;
    const FIN = await staffDe(v1, 'finanzas'), SOP = await staffDe(v1, 'soporte');
    const S = { id: admin, role: 'admin', cities: [], puede: () => true }, S2 = { ...S, id: FIN }, S3 = { ...S, id: SOP };
    const pedir = async (m) => { const k = llave(); const r = await RDM.devolverTramo(S, m.cobro, m.monto, 'Prueba R1 D: por aprobar', k); return { r, id: (await pool.query(`select id::text from leg_charge_refunds where idem_key = $1`, [`dev-${k}`])).rows[0]?.id }; };
    const simRef = async (pi) => (await pool.query(`select count(*)::int as n from sim_refunds where payment_intent = $1`, [pi])).rows[0].n;
    const pa = await pedir(a), pb = await pedir(b);
    ok(pa.r.porAprobar && pb.r.porAprobar, 'dos devoluciones por aprobar (guardadas)');
    const sa = await simRef(a.pi);
    const r1 = await Promise.all([RDM.decidirDevolucionFirma(S2, pa.id, true, 'Prueba R1 D: apruebo yo'), RDM.decidirDevolucionFirma(S3, pa.id, true, 'Prueba R1 D: apruebo yo también')]);
    const ra = (await pool.query(`select status, second_by::text as f, stripe_refund_id as re from leg_charge_refunds where id = $1::bigint`, [pa.id])).rows[0];
    ok(r1.filter((x) => x.ok).length === 1 && /ya la decidió/.test(r1.find((x) => !x.ok)?.msg?.es ?? ''), `dos personas aprueban a la vez: una aprueba; la otra «ya la decidió» («${r1.map((x) => x.ok ? x.st : x.msg.es.slice(0, 40)).join('» / «')}»)`);
    ok(ra.status === 'done' && [FIN, SOP].includes(ra.f) && await simRef(a.pi) === sa + 1 && (await pool.query(`select count(*)::int as n from audit_entries where action = 'repartidor.devolucion_firma' and after->>'devolucion' = $1`, [pa.id])).rows[0].n === 1,
      'sale a Stripe UNA vez, con una firma y una auditoría');
    const sb = await simRef(b.pi);
    const r2 = await Promise.all([RDM.decidirDevolucionFirma(S2, pb.id, true, 'Prueba R1 D: la apruebo'), RDM.decidirDevolucionFirma(S3, pb.id, false, 'Prueba R1 D: la rechazo')]);
    const rb = (await pool.query(`select status from leg_charge_refunds where id = $1::bigint`, [pb.id])).rows[0].status;
    ok(r2.filter((x) => x.ok).length === 1 && (rb === 'done' ? await simRef(b.pi) === sb + 1 && r2[0].ok : await simRef(b.pi) === sb && r2[1].ok), `aprobar y rechazar a la vez: gana una (${rb}); Stripe, según la que ganó`);
  } catch (e) {
    ok(false, `la parte D se cortó: ${e.stack || e.message}`);
  } finally { await pool.end().catch(() => {}); await X.cerrar(); }
}

async function parteC() {
  console.log('\nC. La pantalla servida (390 y 1440)');
  const { chromium } = require('playwright');
  const { execSync } = require('child_process');
  const OUT = process.env.DIN9W12R1_CAPTURAS ? `${process.env.DIN9W12R1_CAPTURAS.replace(/\/$/, '')}/` : ENT.OUT;
  fs.mkdirSync(OUT, { recursive: true });
  const X = await ENV.prepararGuardado();
  const { Pool } = require(path.join(RAIZ, 'apps/web/node_modules/pg'));
  const pool = new Pool({ connectionString: ENT.DBURL, max: 4 });
  let br = null;
  try {
    const { v1 } = X;
    const cobrado = cobradoCon(X);
    const a = await cobrado(), b = await cobrado(), c = await cobrado();
    await X.publicar();
    const RDM = M.montar({ db: () => pool, tx: txDePool(pool) }).RD;
    const FIN = await staffDe(v1, 'finanzas');
    const SF = { id: FIN, role: 'finanzas', cities: [], puede: () => true };
    // Quien entra a la pantalla (el admin de la semilla, +1 570 555 0199).
    const WEB = (await v1(`select id::text from users where phone = '+15705550199'`)).id;
    // Dos por aprobar (las pidió finanzas: quien entra, admin, las puede aprobar) con el umbral en 1 ¢; después vuelve al de fábrica ($150).
    await pool.query(UMBRAL, [1]);
    for (const m of [a, b]) { const r = await RDM.devolverTramo(SF, m.cobro, m.monto, 'El cliente no recibió el mandado', llave()); if (!r.porAprobar) throw new Error(`no quedó por aprobar: ${JSON.stringify(r)}`); }
    // La de Pagos y costos: una devolución en camino con DOS en Stripe (el simulador las tiene con su dato) y su alerta, como la deja el barrido.
    await pool.query(sinUmbral);
    process.env.TOLATINO_SIM_DEVOLVER = 'caida';
    await RDM.devolverTramo(SF, c.cobro, c.monto, 'El cliente no recibió el mandado', llave());
    delete process.env.TOLATINO_SIM_DEVOLVER;
    const dc = (await pool.query(`select id::text, gateway_ref as g from leg_charge_refunds where charge_id = $1::bigint`, [c.cobro])).rows[0];
    const reA = `re_sim_r1ca_${dc.id}`, reB = `re_sim_r1cb_${dc.id}`;
    for (const id of [reA, reB]) await pool.query(`insert into sim_refunds (id, payment_intent, amount_cents, metadata, created_at) values ($1, $2, $3, jsonb_build_object('tl_intencion', $4::text), now() - interval '1 hour')`, [id, c.pi, c.monto, dc.g]);
    await X.atrasar(`update leg_charge_refunds set key_from = now() - interval '30 hours', last_sent_at = now() - interval '15 minutes', attempts = greatest(attempts, 1) where id = $1::bigint`, [dc.id]);
    await X.publicar();
    const q0 = await RDM.resolverDevolucionTramo(dc.id, { origen: 'equipo', staff: FIN });
    if (q0.resultado !== 'varios') throw new Error(`la consulta no dijo «varios»: ${JSON.stringify(q0)}`);
    const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
    const api = (pg, u, bd) => pg.evaluate(async ([u, bd]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(bd ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, bd]);
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    const espera = async (f, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f().catch(() => false)) return true; await dormir(250); } return false; };
    const usd = (x) => `$${(x / 100).toFixed(2)}`;
    const entrar = async (o, en) => {
      const ctx = await br.newContext(o), pg = await ctx.newPage();
      sql(`delete from otp_codes`);
      await pg.goto(ENT.B + '/entrar');
      const ac = await api(pg, '/api/cuenta/codigo', { telefono: '5705550199' });
      await api(pg, '/api/cuenta/verificar', { telefono: '5705550199', codigo: ac.codigoPrueba });
      if (en) await ctx.addCookies([{ name: 'tl_lang', value: 'en', url: ENT.B }]);
      return { ctx, pg, txt: async () => (await pg.locator('body').innerText()).replace(/\s+/g, ' '), sinScroll: async () => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1) };
    };
    br = await chromium.launch();
    const TEL = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }, ESC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'es-US' };
    for (const [nom, corto, o] of [['teléfono', 'tel', TEL], ['computadora', 'esc', ESC]]) {
      console.log(`\n  ${nom}`);
      const { ctx, pg, txt, sinScroll } = await entrar(o, false);
      await pg.goto(`${ENT.B}/admin/transacciones/devoluciones`);
      ok(await espera(async () => /Devoluciones por aprobar/.test(await txt()) && (await txt()).includes(`${usd(a.monto)} · Envío ${a.numero}`)), 'la cola: «Devoluciones por aprobar» con la devolución y su envío');
      ok(/POR APROBAR/.test(await txt()) && /no pasa de \$150\.00/.test(await txt()) && /Aprobar/.test(await txt()) && /Rechazar/.test(await txt()) && await sinScroll(), 'con el umbral, los números, «Aprobar» y «Rechazar»; sin scroll horizontal');
      await pg.screenshot({ path: `${OUT}devoluciones-por-aprobar-${corto}.png`, fullPage: false });
      if (corto === 'esc') {
        const d = (await pool.query(`select r.id::text from leg_charge_refunds r where r.charge_id = $1::bigint`, [a.cobro])).rows[0].id;
        await (await hidratado(pg.getByRole('button', { name: 'Aprobar', exact: true }).first())).click();
        ok(await espera(async () => /Aprobar la devolución/.test(await txt()) && /Aprobar y devolver/.test(await txt())), 'tocar «Aprobar»: la hoja con su nota');
        await pg.screenshot({ path: `${OUT}aprobar-devolucion-${corto}.png`, fullPage: false });
        await pg.getByRole('button', { name: 'Revisé el envío y el motivo: está bien' }).click();
        await pg.getByRole('button', { name: 'Aprobar y devolver' }).last().click();
        const fila = async () => (await pool.query(`select status, second_by::text as f from leg_charge_refunds where id = $1::bigint`, [d])).rows[0];
        ok(await espera(async () => (await fila()).status === 'done', 25000) && (await fila()).f === WEB, 'aprobada desde el botón: sale a Stripe, con quien la aprobó');
        ok(await espera(async () => /Aprobada y devuelta/.test(await txt())), 'el aviso de la pantalla lo dice');
      }
      await pg.goto(`${ENT.B}/admin/repartidores/pagos`);
      ok(await espera(async () => /Elegir cuál vale/.test(await txt()), 25000), 'Pagos y costos: la devolución con varias en Stripe ofrece «Elegir cuál vale»');
      await (await hidratado(pg.getByRole('button', { name: 'Elegir cuál vale' }).first())).click();
      ok(await espera(async () => /Qué vale de lo que tiene Stripe/.test(await txt()) && (await txt()).includes(reA) && (await txt()).includes(reB)), 'la hoja enseña las dos de Stripe');
      ok(await sinScroll(), 'sin scroll horizontal');
      await pg.screenshot({ path: `${OUT}elegir-cual-vale-repartidor-${corto}.png`, fullPage: false });
      if (corto === 'esc') {
        await pg.getByText(reA, { exact: false }).first().click();
        await pg.getByRole('button', { name: 'Lo vi en Stripe: vale la primera.' }).click();
        await pg.getByRole('button', { name: 'Decidir' }).last().click();
        const fila = async () => (await pool.query(`select status, stripe_refund_id as re from leg_charge_refunds where id = $1::bigint`, [dc.id])).rows[0];
        ok(await espera(async () => (await fila()).status === 'done', 25000) && (await fila()).re === reA, `decidido desde el botón: la devolución queda hecha con ${reA}`);
        ok((await pool.query(`select count(*)::int as n from gateway_reviews where subject_kind = 'leg_charge_refunds' and subject_id = $1::bigint and staff_id = $2::uuid`, [dc.id, WEB])).rows[0].n === 1, 'una decisión, con quien la tomó');
        ok(await espera(async () => /Decidido: vale/.test(await txt())), 'el aviso de la pantalla lo dice');
      }
      await ctx.close();
    }
    // En inglés (teléfono): la cola.
    const { ctx, pg, txt } = await entrar({ ...TEL, locale: 'en-US' }, true);
    await pg.goto(`${ENT.B}/admin/transacciones/devoluciones`);
    ok(await espera(async () => /Refunds to approve/.test(await txt()) && /TO APPROVE/.test(await txt()) && /Approve/.test(await txt())), 'en inglés: «Refunds to approve», sus números y «Approve»');
    await pg.screenshot({ path: `${OUT}devoluciones-por-aprobar-en-tel.png`, fullPage: false });
    await ctx.close();
  } finally { delete process.env.TOLATINO_SIM_DEVOLVER; if (br) await br.close(); await pool.end().catch(() => {}); await X.cerrar(); }
}

(async () => {
  if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
  if (process.env.STRIPE_SECRET_KEY) { console.error('✗ esta prueba corre contra el simulador: quita STRIPE_SECRET_KEY'); process.exit(1); }
  const t0 = Date.now();
  try { await parteA(); await parteB(); await parteD(); if (!process.env.DIN9W12R1_SIN_PANTALLAS) await parteC(); }
  catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e?.stack ?? e}`); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
