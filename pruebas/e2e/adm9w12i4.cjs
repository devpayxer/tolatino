// 5 dic (9w-12i4) · Cierre del reparto, Super Admin: «Cancelar» y «Volver a buscar» desde el detalle del envío (plan §6.5), el expediente de la disputa de un tramo
// (§3.7), las listas del reparto con cursor («Ver más») y «VIAJES · N» de Ganancias con el total. Dos partes:
//   A. LA LIBRERÍA REAL en UNA transacción que se deshace (apps/web/lib/reparto-admin-vivo.ts y admin-disputas.ts, las acciones de acciones-reparto-vivo.ts, sobre
//      reparto-envios.ts, repartidor-ofertas.ts y repartidor-dinero.ts con su simulador): cancelar (permiso, ciudad, su persona, motivo, nunca con el repartidor
//      en camino ni ya recogido, nada cobrado, lo retenido se suelta, lo cobrado de la ida entregada no se toca ni se manda a devolver, el aviso, la auditoría),
//      volver a buscar (solo «nadie lo tomó» y sin cobros de tarjeta: un Envío de negocio; un Mandao no), el expediente de la disputa, las páginas por cursor y
//      el total de viajes. Revisión de Opus (9w-12i4): el repartidor en camino, la ida y vuelta y volver a buscar un Mandao.
//   B. LAS PANTALLAS SERVIDAS, a 390 y a 1440, con datos guardados de verdad (prepararGuardado: lo confirmado se deshace al final): el detalle con «Cancelar el
//      envío» y «Volver a buscar» (tocar, escribir el motivo, confirmar), la disputa con su expediente y «Ver foto», «Ver más» de las corridas, los cobros y los términos.
// Uso: PRUEBAS_URL=… DATABASE_URL=… node pruebas/e2e/adm9w12i4.cjs  (con correr.mjs --servir). Capturas en $ADM9W12I4_CAPTURAS (por defecto, la salida de las pruebas).
const ENT = require('../lib/entorno.cjs');
const ENV = require('../lib/envios-prueba.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
// El primer toque de cada pantalla abierta con goto espera a que ESE botón esté hidratado (guardián toqueTrasHidratar; la inestable de adm9w12h3).
const { hidratado } = require('../lib/hidratado.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind ?? null, a.targetId ?? null, a.city ?? null, JSON.stringify(a.before ?? null), JSON.stringify(a.after ?? null), a.reason ?? null]);

// Los archivos reales, con la sesión que ponga la prueba (SES.staff) y los avisos anotados (AV).
function montar(X, SES, AV) {
  const { B, E, D, RD } = X;
  const stubs = { 'next/cache': { revalidatePath() {} }, 'apps/web/lib/db.ts': B, 'apps/web/lib/admin.ts': { auditar, staff: async () => SES.staff }, 'apps/web/lib/idioma.ts': { idioma: async () => SES.lang ?? 'es' },
    'apps/web/lib/reparto-envios.ts': E, 'apps/web/lib/repartidor-ofertas.ts': D, 'apps/web/lib/repartidor-dinero.ts': { ...RD, costoConnect: async () => ({ cuentas: 0, pagos: 0, instante: 0, costo: 0, tope: 0 }) },
    'apps/web/lib/avisos.ts': { avisar: async (u, tpl, v, o) => { AV.push({ u, tpl, v, o }); return true; }, avisarNegocio: async (n, tpl, v, o) => { AV.push({ n, tpl, v, o }); return true; } },
    'apps/web/lib/llamada.ts': { llamadasDeTramos: async () => new Map(), costoLlamadas: async () => ({ llamadas: 0, costo: 0, tope: 0, numero: 100 }) } };
  return { VIVO: cargarApp('apps/web/lib/reparto-admin-vivo.ts', stubs), ACC: cargarApp('apps/web/app/admin/acciones-reparto-vivo.ts', stubs), LIB: cargarApp('apps/web/lib/admin-reparto-9w.ts', stubs),
    DIS: cargarApp('apps/web/lib/admin-disputas.ts', { ...stubs, 'apps/web/lib/disputas.ts': { MOTIVO: { general: { es: 'General', en: 'General' } } } }) };
}

async function parteA() {
  console.log('A. La librería real');
  const X = await ENV.preparar();
  try {
    const { B, suelta, v1, atrasar, E, D, RD, SUELTA, nuevo, tramos, abrir, asignar, retener, estado, foto, pide, otroUsuario, indep, uIndep, admin, P, lugar, recorrer, NEG } = X;
    const AV = [], SES = { staff: null };
    const { VIVO, ACC, LIB, DIS } = montar(X, SES, AV);
    const S = { id: admin, role: 'admin', cities: [], ciudadesRol: [], puede: () => true };
    const SOLO_VER = { ...S, puede: (a, b) => a === 'tx' && b === 'ver' };
    const como = (s) => { SES.staff = s; };
    const nota = async (accion, id) => (await suelta(`select reason, before, after from audit_entries where action = $1 and target_id = $2 order by audit_entries.id desc limit 1`, [accion, id])).rows[0] ?? null;
    const mandao = async () => { const x = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') }); if (!x.ok) throw new Error(`mandao: ${x.msg.es}`); const [l] = await tramos(x.id); return { ...x, leg: l.id }; };
    const aceptado = async () => { const m = await mandao(); const c = await abrir(m.id, m.leg); if (!c.ok) throw new Error(c.msg.es); const a = await asignar(m.leg, indep); if (!a.ok) throw new Error(a.msg.es); return m; };
    const cobros = async (leg) => (await suelta(`select kind, status, amount_cents, refunded_cents from leg_charges where leg_id = $1::bigint order by leg_charges.id`, [leg])).rows;

    const buscando = async () => { const m = await mandao(); const c = await abrir(m.id, m.leg); if (!c.ok) throw new Error(c.msg.es); await retener(m.leg); return m; };
    const envioNegocio = async () => { const x = await nuevo({ userId: pide, negocio: NEG }, { tipo: 'deliver', paga: 'business' }); if (!x.ok) throw new Error(`envío: ${x.msg.es}`); const [l] = await tramos(x.id); return { ...x, leg: l.id }; };

    console.log('\n1. Con un repartidor en camino, el equipo no cancela (le quitaría lo de la cancelación)');
    como(S);
    const m1 = await aceptado();
    ok(await estado(m1.leg) === 'accepted' && (await cobros(m1.leg)).some((c) => c.kind === 'leg' && c.status === 'held'), 'un Mandao aceptado por Inés, con lo retenido en la tarjeta');
    const e1 = await LIB.envioDe(S, m1.numero);
    ok(e1.puede.cancelar === false && e1.enCamino === true, 'el detalle no ofrece «Cancelar» con el repartidor en camino, y lo dice (enCamino)');
    const no = async (r, rx, que, leg = m1.leg, est = 'accepted') => ok(!r.ok && rx.test(r.mensaje ?? r.msg?.es ?? '') && await estado(leg) === est, `${que} («${r.ok ? 'canceló' : r.mensaje ?? r.msg?.es}»)`);
    await no(await ACC.envioCancelar(m1.numero, 'Quien lo pidió nos pidió cancelarlo'), /va en camino/, 'cancelar con el repartidor en camino: no, y dice por qué');
    ok((await cobros(m1.leg)).filter((c) => c.kind === 'cancel').length === 0 && (await cobros(m1.leg)).some((c) => c.kind === 'leg' && c.status === 'held'), 'ni cobró la cancelación ni soltó lo retenido (el viaje sigue)');
    como({ ...S, id: uIndep }); await no(await ACC.envioCancelar(m1.numero, 'Lo llevo yo'), /tuyo|lo decide otra persona/, 'el equipo no cancela lo que lleva su propia cuenta');
    await X.enElLugar(uIndep, m1.leg, 'pickup');   // la geocerca (0290): su punto fresco en la recogida
    await E.moverTramo({ userId: uIndep, papel: 'driver' }, m1.leg, 'at_pickup');
    como(S); await no(await ACC.envioCancelar(m1.numero, 'Ya llegó a recoger'), /va en camino/, 'en la recogida, tampoco', m1.leg, 'at_pickup');
    ok(AV.length === 0 && !(await nota('reparto.cancelar', m1.id)), 'ningún intento rechazado avisó ni dejó auditoría');
    // Inés queda libre para lo que sigue: el equipo la quita (vuelve a buscar, con su motivo), como «Quitar y reasignar».
    const q1 = await E.moverTramo({ userId: admin, papel: 'admin', staff: S }, m1.leg, 'searching', { nota: 'Prueba: quitar para seguir' });
    if (!q1.ok) throw new Error(`quitar: ${q1.msg.es}`);

    console.log('\n2. Cancelar uno que busca repartidor (lo retenido se suelta, nada se cobra)');
    const m2c = await buscando();
    ok(await estado(m2c.leg) === 'searching' && (await cobros(m2c.leg)).some((c) => c.kind === 'leg' && c.status === 'held'), 'un Mandao buscando repartidor, con lo retenido');
    ok((await LIB.envioDe(S, m2c.numero)).puede.cancelar === true && (await LIB.envioDe(SOLO_VER, m2c.numero)).puede.cancelar === false, 'el detalle ofrece «Cancelar» con «Transacciones › aprobar» y no con solo «ver»');
    const noB = (r, rx, que) => no(r, rx, que, m2c.leg, 'searching');
    como(SOLO_VER); await noB(await ACC.envioCancelar(m2c.numero, 'Sin permiso'), /no cancela/, 'sin «Transacciones › aprobar» no se cancela');
    como({ ...S, cities: ['alw'] }); await noB(await ACC.envioCancelar(m2c.numero, 'Otra ciudad'), /ya no está/, 'de otra ciudad no se cancela');
    como({ ...S, id: pide }); await noB(await ACC.envioCancelar(m2c.numero, 'Lo pedí yo'), /tuyo|lo decide otra persona/, 'el equipo no cancela lo que pidió su propia persona');
    como(S);
    await noB(await ACC.envioCancelar(m2c.numero, ' '), /3 a 200/, 'sin motivo no se cancela');
    await noB(await ACC.envioCancelar(m2c.numero, 'x'.repeat(201)), /3 a 200/, 'ni con un motivo de más de 200 letras');
    await noB(await ACC.envioCancelar('no es un número; drop', 'Motivo'), /ya no está/, 'un número raro: no hay envío');
    ok(AV.length === 0 && !(await nota('reparto.cancelar', m2c.id)), 'ningún intento fallido avisó ni dejó auditoría');
    const p0 = SUELTA.pis.length;
    const r1 = await ACC.envioCancelar(m2c.numero, 'No hay repartidor y no se va a conseguir');
    ok(r1.ok && await estado(m2c.leg) === 'cancelled', `cancelar con motivo: el tramo queda «cancelled» («${r1.mensaje}»)`);
    const c1 = await cobros(m2c.leg);
    ok(c1.every((c) => c.kind !== 'cancel') && c1.every((c) => c.kind !== 'leg' || c.status === 'released'), 'no se cobró nada y lo retenido se soltó');
    ok(SUELTA.pis.length > p0, `lo retenido se soltó por la función de siempre (sinRepartidorDetalle → soltarSuelta: ${SUELTA.pis.length - p0})`);
    ok((await v1(`select status from operations where id = $1::bigint`, [m2c.id])).status === 'cancelled', 'la operación del envío queda cancelada');
    const ev = await v1(`select actor_role, actor_id::text as actor, note from delivery_leg_events where leg_id = $1::bigint and to_status = 'cancelled' order by delivery_leg_events.id desc limit 1`, [m2c.leg]);
    ok(ev.actor_role === 'admin' && ev.actor === admin && ev.note === 'No hay repartidor y no se va a conseguir', 'la línea del tramo dice que lo canceló el equipo (quién) y con su motivo');
    const au = await nota('reparto.cancelar', m2c.id);
    ok(au?.reason === 'No hay repartidor y no se va a conseguir' && JSON.stringify(au.before).includes('Buscando repartidor') && !/searching/.test(JSON.stringify(au)), 'la auditoría lleva el motivo y el paso en palabras (nada interno)');
    ok(AV.length === 1 && AV[0].u === pide && AV[0].tpl === 'mandao_cancelado' && /No se te cobró nada/.test(AV[0].v.cargo.es) && /not charged/.test(AV[0].v.cargo.en), 'quien lo pidió recibe el aviso de siempre, diciendo que no se le cobró nada');
    const r1b = await ACC.envioCancelar(m2c.numero, 'Otra vez');
    ok(!r1b.ok && /ya terminó/.test(r1b.mensaje) && AV.length === 1, 'cancelar uno ya cancelado: «ya terminó», sin otro aviso ni otra auditoría');

    console.log('\n3. Un Mandao de ida y vuelta con la ida entregada: se cancela la vuelta y lo cobrado de la ida no se toca ni se manda a devolver');
    AV.length = 0;
    const iv = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', vuelta: true, miLugar: lugar(P.sur, '300 S Church St') });
    if (!iv.ok) throw new Error(`ida y vuelta: ${iv.msg.es}`);
    const [iv1, iv2] = await tramos(iv.id);
    await abrir(iv.id, iv1.id); await retener(iv2.id);
    await recorrer(iv1.id, indep, uIndep, 'door');
    await atrasar(`update leg_charges set status = 'captured', captured_at = coalesce(captured_at, now()), driver_user = $2::uuid where leg_id = $1::bigint and kind = 'leg' and status = 'held'`, [iv1.id, uIndep]);
    const st2 = await estado(iv2.id);
    ok(await estado(iv1.id) === 'delivered' && ['searching', 'offered'].includes(st2) && (await cobros(iv1.id)).some((c) => c.kind === 'leg' && c.status === 'captured'), `la ida entregada y cobrada; la vuelta busca repartidor (${st2})`);
    ok((await LIB.envioDe(S, iv.numero)).puede.cancelar === true, 'el detalle ofrece cancelar lo que falta (la vuelta)');
    const rv = await VIVO.cancelarEnvioEquipo(S, iv.numero, 'Quien lo pidió ya no necesita la vuelta');
    ok(rv.ok && rv.cancelados === 1 && rv.capturados === 0 && await estado(iv2.id) === 'cancelled' && await estado(iv1.id) === 'delivered', `se cancela solo la vuelta; lo capturado de la ida NO se cuenta para devolver (${rv.ok ? rv.capturados : rv.msg.es})`);
    ok((await cobros(iv1.id)).some((c) => c.kind === 'leg' && c.status === 'captured' && c.refunded_cents === 0) && (await cobros(iv2.id)).every((c) => c.kind !== 'leg' || c.status === 'released'), 'la ida sigue cobrada (el repartidor se la ganó) y lo retenido de la vuelta se soltó');
    ok(AV.length === 1 && /no se te cobra nada más/.test(AV[0].v.cargo.es) && !/No se te cobró nada/.test(AV[0].v.cargo.es) && /anything else/.test(AV[0].v.cargo.en), `el aviso no dice «No se te cobró nada» (la ida sí se cobró): «${AV[0]?.v.cargo.es}»`);
    ok((await v1(`select status from operations where id = $1::bigint`, [iv.id])).status === 'done', 'la operación queda terminada (algo se entregó)');

    console.log('\n4. Volver a buscar un viaje que nadie tomó');
    // Un Mandao: su dinero se suelta solo al quedar «nadie lo tomó»; aunque la base lo diga «retenido», no se vuelve a buscar.
    const n1 = await buscando();
    await E.moverTramo({ userId: null, papel: 'system' }, n1.leg, 'no_driver', { nota: 'Nadie lo tomó' });
    const en1 = (await LIB.envioDe(S, n1.numero)).tramos[0];
    ok(en1.estado === 'no_driver' && en1.puedeRebuscar === false && en1.conTarjeta === true && (await cobros(n1.leg)).some((c) => c.kind === 'leg' && c.status === 'held'), 'un Mandao que nadie tomó (todavía «retenido» en la base): el detalle no ofrece buscar y dice por qué');
    const rvm = await ACC.tramoRebuscar(n1.leg, 'Que se intente otra vez');
    ok(!rvm.ok && /tarjeta/.test(rvm.mensaje) && await estado(n1.leg) === 'no_driver', `y la acción tampoco lo hace («${rvm.mensaje}»)`);
    const n2 = await buscando();
    await E.moverTramo({ userId: null, papel: 'system' }, n2.leg, 'no_driver', { nota: 'Nadie lo tomó' });
    const sol = await RD.sinRepartidorDetalle(n2.leg);
    ok(sol.soltados >= 1 && !(await ACC.tramoRebuscar(n2.leg, 'Que se intente otra vez')).ok && await estado(n2.leg) === 'no_driver', 'con su dinero ya soltado, tampoco');
    const rc2 = await ACC.envioCancelar(n2.numero, 'No hay repartidor y no se va a conseguir');
    ok(rc2.ok && await estado(n2.leg) === 'cancelled', 'un «nadie lo tomó» sí se cancela');
    // Un Envío de negocio (sin cobros de tarjeta): sí.
    const g1 = await envioNegocio(); await abrir(g1.id, g1.leg);
    const rBus = await ACC.tramoRebuscar(g1.leg, 'Todavía no se busca');
    ok(!rBus.ok && /nadie tomó/.test(rBus.mensaje) && ['searching', 'offered'].includes(await estado(g1.leg)), `solo se vuelve a buscar un viaje que nadie tomó (estaba buscando: «${rBus.mensaje}»)`);
    if (await estado(g1.leg) === 'offered') await E.moverTramo({ userId: null, papel: 'system' }, g1.leg, 'searching');
    await E.moverTramo({ userId: null, papel: 'system' }, g1.leg, 'no_driver', { nota: 'Nadie lo tomó' });
    const eg = (await LIB.envioDe(S, g1.numero)).tramos[0];
    ok(eg.estado === 'no_driver' && eg.puedeRebuscar === true && eg.conTarjeta === false, 'el Envío de un negocio que nadie tomó: el detalle ofrece «Volver a buscar»');
    como(SOLO_VER); const rv0 = await ACC.tramoRebuscar(g1.leg, 'Sin permiso');
    ok(!rv0.ok && /no vuelve a buscar/.test(rv0.mensaje) && await estado(g1.leg) === 'no_driver', 'sin «Transacciones › aprobar» no se vuelve a buscar');
    como({ ...S, cities: ['alw'] }); ok(!(await ACC.tramoRebuscar(g1.leg, 'Otra ciudad')).ok && await estado(g1.leg) === 'no_driver', 'de otra ciudad, tampoco');
    como({ ...S, id: pide }); ok(!(await ACC.tramoRebuscar(g1.leg, 'Lo pedí yo')).ok && await estado(g1.leg) === 'no_driver', 'ni lo que pidió su propia persona');
    como(S); ok(!(await ACC.tramoRebuscar(g1.leg, '')).ok && !(await ACC.tramoRebuscar('abc', 'Motivo')).ok && await estado(g1.leg) === 'no_driver', 'sin motivo o con un viaje que no es un número, tampoco');
    const rvg = await ACC.tramoRebuscar(g1.leg, 'Ahora hay más repartidores en línea');
    const est2 = await estado(g1.leg);
    ok(rvg.ok && (est2 === 'searching' || est2 === 'offered'), `con motivo vuelve a buscar y da la primera ronda (${est2})`);
    const ab = await v1(`select count(*)::int as n from delivery_searches where leg_id = $1::bigint and ended_at is null`, [g1.leg]);
    ok(ab.n === 1, 'queda UNA búsqueda abierta con su plazo');
    const evg = await v1(`select actor_role, actor_id::text as actor, note from delivery_leg_events where leg_id = $1::bigint and from_status = 'no_driver' order by delivery_leg_events.id desc limit 1`, [g1.leg]);
    ok(evg?.actor_role === 'admin' && evg.actor === admin && evg.note === 'Ahora hay más repartidores en línea', 'la línea del tramo: lo movió el equipo (quién) con su motivo');
    const au2 = await nota('reparto.rebuscar', g1.leg);
    ok(au2?.reason === 'Ahora hay más repartidores en línea' && JSON.stringify(au2.before).includes('Nadie lo tomó') && !/no_driver|searching/.test(JSON.stringify(au2)), 'la auditoría lleva el motivo y el paso en palabras');
    const rvg2 = await ACC.tramoRebuscar(g1.leg, 'Otra vez');
    ok(!rvg2.ok && ['searching', 'offered'].includes(await estado(g1.leg)) && (await v1(`select count(*)::int as n from audit_entries where action = 'reparto.rebuscar' and target_id = $1`, [g1.leg])).n === 1, 'tocar otra vez: ya busca, no se mueve ni se audita de nuevo');

    console.log('\n5. El expediente de la disputa de un tramo');
    const dm = await mandao(); await abrir(dm.id, dm.leg);
    await asignar(dm.leg, indep);
    await X.enElLugar(uIndep, dm.leg, 'pickup');   // la geocerca (0290): su punto fresco en la recogida
    await E.moverTramo({ userId: uIndep, papel: 'driver' }, dm.leg, 'at_pickup');
    const fo = await foto(uIndep, { leg: dm.leg });
    await E.pruebaTramo(uIndep, dm.leg, 'recogida', fo);
    await E.moverTramo({ userId: uIndep, papel: 'driver' }, dm.leg, 'picked_up', { bolsa: { revisados: 3, total: 3 } });
    await X.enElLugar(uIndep, dm.leg, 'dropoff');
    await E.moverTramo({ userId: uIndep, papel: 'driver' }, dm.leg, 'at_dropoff');
    const f2 = await foto(uIndep, { leg: dm.leg });
    await E.modoTramo({ userId: pide, papel: 'requester' }, dm.leg, 'door').catch(() => null);
    const pp = await E.pruebaTramo(uIndep, dm.leg, 'puerta', f2);
    const ent = await E.moverTramo({ userId: uIndep, papel: 'driver' }, dm.leg, 'delivered'); if (!ent.ok) throw new Error(`entregar: ${ent.msg.es}`);
    const lc = await v1(`select id::text, pi from leg_charges where leg_id = $1::bigint and kind = 'leg' order by leg_charges.id desc limit 1`, [dm.leg]);
    const dp = await v1(`insert into disputes (stripe_dispute_id, operation_id, city_id, amount_cents, reason, status, evidence_due_by, simulated, leg_charge_id)
      select 'dp_sim_12i4_' || extract(epoch from clock_timestamp())::bigint, $1::bigint, 'hzl', c.amount_cents, 'product_not_received', 'needs_response', now() + interval '5 days', true, c.id from leg_charges c where c.id = $2::bigint returning id::text`, [dm.id, lc.id]);
    const x = await DIS.expedienteDisputa(S, dp.id);
    ok(!!x && x.numero === dm.numero && x.tramo.id === dm.leg && x.cobro.id === lc.id && x.disputa === dp.id, 'el expediente de la disputa de un tramo: su envío, su tramo y el cobro disputado');
    ok(x.cotizacion && x.cotizacion.precioCents > 0 && x.cotizacion.minutos >= 0 && typeof x.cotizacion.aceptada === 'string', 'trae la cotización aceptada (precio, ruta y cuándo se hizo)');
    ok(x.pasos.length >= 3 && x.pasos.every((p) => p.en && p.a) && x.pasos[0].en <= x.pasos[x.pasos.length - 1].en && x.pasos.some((p) => p.a === 'at_pickup' && p.papel === 'driver'), `los pasos con su hora, en orden (${x.pasos.length})`);
    ok(x.pruebas.some((p) => p.tipo === 'recogida' && p.foto === fo && !p.purgada) && (pp.ok ? x.pruebas.some((p) => p.tipo === 'puerta' && p.foto === f2) : true), 'las fotos del tramo con su id (se abren por la ruta privada, con auditoría)');
    ok(/^\d+$/.test(x.prohibidos.lista) && !!x.prohibidos.aceptado, 'la aceptación de lo que no se manda (la versión y la hora)');
    ok(!/\+?1?\d{10}|\b570\d{7}\b|geom|calle|street|apto/i.test(JSON.stringify(x).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, 'ID')), 'nunca un teléfono, una dirección ni un punto del mapa');
    ok((await DIS.expedienteDisputa({ ...S, puede: () => false }, dp.id)) === null && (await DIS.expedienteDisputa({ ...S, cities: ['alw'] }, dp.id)) === null && (await DIS.expedienteDisputa(S, 'nada')) === null && (await DIS.expedienteDisputa(S, '999999999')) === null,
      'sin «Transacciones › ver», de otra ciudad, un id raro o uno que no existe: nada');
    const dOtra = await v1(`insert into disputes (stripe_dispute_id, city_id, amount_cents, reason, status, simulated) values ('dp_sim_12i4_b' || extract(epoch from clock_timestamp())::bigint, 'hzl', 500, 'general', 'needs_response', true) returning id::text`);
    ok((await DIS.expedienteDisputa(S, dOtra.id)) === null, 'una disputa que no es de un tramo no tiene expediente');
    const lista = await DIS.datosDisputas(S, 'abiertas', null);
    ok(lista.filas.find((f) => f.id === dp.id)?.tramo === true && lista.filas.find((f) => f.id === dOtra.id)?.tramo === false, 'la lista de disputas marca cuáles son de un tramo (llevan a su expediente)');
    await atrasar(`update media set purged_at = now() where id = $1::uuid`, [fo]);
    ok((await DIS.expedienteDisputa(S, dp.id)).pruebas.find((p) => p.foto === fo).purgada === true, 'una foto que el barrido ya quitó sale marcada («Ya se quitó»), sin «Ver foto»');

    console.log('\n6. Las listas del reparto, por cursor');
    // Corridas: 11 semanas; «Cobrar ahora»: 16 días. De 8 en 8 y de 14 en 14, sin repetir ni perder ninguna.
    const suf = Date.now();
    const pago = (u, clase, n, creado) => atrasar(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, fee_cents, stripe_account_id, transfer_id, payout_id, status, idempotency_key, simulated, transferred_at, created_at)
      values ($1, 'hzl', $2, $3, 1000, $4, $5, $6, $7, 'paid', $8, true, now(), now() - $9::interval)`,
      [u, clase, clase === 'weekly' ? `2098-W${String(n).padStart(2, '0')}` : null, clase === 'instant' ? 150 : 0, `acct_sim_12i4-${suf}`, `tr_sim_12i4-${suf}-${clase}-${n}`, `po_sim_12i4-${suf}-${clase}-${n}`,
        clase === 'weekly' ? `weekly:${u}:2098-W${String(n).padStart(2, '0')}` : `adm12i4-${suf}-${n}`, `${n * 1.5} days`]);
    for (let n = 1; n <= 11; n++) await pago(uIndep, 'weekly', n);
    for (let n = 1; n <= 16; n++) await pago(uIndep, 'instant', n);
    const semanas = [], dias = [], tams = []; let cur = null, pg = 0;
    do { const r = await LIB.corridasYCobros(S, { semana: cur }); tams.push(r.corridas.length); semanas.push(...r.corridas.map((c) => c.semana)); cur = r.masCorridas; pg++; } while (cur && pg < 10);
    const mias = semanas.filter((w) => w.startsWith('2098-W'));
    ok(mias.length === 11 && new Set(mias).size === 11 && tams.every((n) => n <= 8) && tams.length >= 2 && [...semanas].sort().reverse().join() === semanas.join(), `las corridas pasan de 8 en 8 por cursor (${tams.join('+')}): las 11 semanas, una vez cada una y de la más nueva a la más vieja`);
    cur = null; pg = 0; const tc = [];
    do { const r = await LIB.corridasYCobros(S, { dia: cur }); tc.push(r.cobros.length); dias.push(...r.cobros.map((c) => c.dia)); cur = r.masCobros; pg++; } while (cur && pg < 10);
    ok(tc.every((n) => n <= 14) && tc.length >= 2 && new Set(dias).size === dias.length && dias.length >= 16 && [...dias].sort().reverse().join() === dias.join(), `los «Cobrar ahora» pasan de 14 en 14 por cursor (${tc.join('+')}): sin repetir ni perder ningún día`);
    const raro = await LIB.corridasYCobros(S, { semana: "x'; drop table", dia: 'nunca' });
    ok(raro.corridas.length > 0 && raro.cobros.length > 0, 'un cursor raro no rompe nada: se ignora y sale la primera página');
    // Términos del fijo: 23 propuestas rechazadas + la vigente = más de 20.
    const TE = cargar('apps/web/lib/repartidor-terminos.ts', { './db': B });
    const fijoU = X.uFijo;
    for (let i = 0; i < 22; i++) { const t = await TE.proponerTerminos(X.NEG, admin, X.fijo, { turno: `Turno ${i}`, pagoCents: 300 + i, periodo: 'weekly' }); if (!t.ok) throw new Error(`términos ${i}: ${t.msg?.es}`); await TE.responderTerminos(fijoU, t.id, false); }
    const t1 = await LIB.terminosDe(S, fijoU, null);
    ok(t1.filas.length === 20 && !!t1.mas, `los términos del fijo: 20 y «Ver más» (${t1.filas.length}, cursor ${t1.mas})`);
    const t2 = await LIB.terminosDe(S, fijoU, t1.mas);
    const todos = [...t1.filas, ...t2.filas].map((t) => t.id);
    ok(t2.filas.length === 2 && t2.mas === null && new Set(todos).size === 22 && Number(t2.filas[0].id) < Number(t1.filas[19].id), 'la segunda página trae las 2 que faltan, sin repetir, y ya no hay más');
    ok((await LIB.terminosDe(S, fijoU, "1'; drop")).filas.length === 20 && (await LIB.terminosDe({ ...S, puede: (a) => a === 'dlv' }, fijoU, null)) === null, 'un cursor raro se ignora; sin «Transacciones › ver», nada');

    console.log('\n7. «VIAJES · N» de Ganancias cuenta el total, no los que caben');
    const G = cargar('apps/web/lib/repartidor-ganancias.ts', { './propina-despues': { propinasDelRepartidor: async () => [] }, './db': B, './reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), './repartidor-dinero': { miSaldo: RD.miSaldo, movimientos: RD.movimientos }, './repartidor-terminos': { terminosDeInvitacion: async () => null } });
    const dos = await G.viajesContados(uIndep);
    ok(dos === 2 && (await G.viajesContados(otroUsuario)) === 0 && (await G.viajesContados('no-es-uuid')) === 0, `con dos viajes entregados (la ida de la sección 3 y el de la 5): 2; de otra persona o un id raro: 0 (${dos})`);
    const t0 = Date.now();
    for (let i = 0; i < 11; i++) { const m = await mandao(); const c = await abrir(m.id, m.leg); if (!c.ok) throw new Error(c.msg.es); await recorrer(m.leg, indep, uIndep, 'door'); }
    const g = await G.misGananciasLibro(uIndep);
    ok(g.viajes.length === 10 && g.viajesTotal === 13 && (await G.viajesContados(uIndep)) === 13, `13 viajes entregados (11 más los 2 de antes): la lista trae los 10 que caben y «VIAJES · N» dice 13 (${g.viajes.length} y ${g.viajesTotal}; ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    ok((await G.viajesDe(uIndep, 50)).length === 13, 'la misma ventana: la lista completa también trae los 13');

    console.log('\n8. Ya recogido no se cancela (al final: quien lo lleva queda ocupado)');
    const m2 = await aceptado();
    await X.enElLugar(uIndep, m2.leg, 'pickup');   // la geocerca (0290): su punto fresco en la recogida
    await E.moverTramo({ userId: uIndep, papel: 'driver' }, m2.leg, 'at_pickup');
    await E.pruebaTramo(uIndep, m2.leg, 'recogida', await foto(uIndep, { leg: m2.leg }));
    const pk = await E.moverTramo({ userId: uIndep, papel: 'driver' }, m2.leg, 'picked_up', { bolsa: { revisados: 3, total: 3 } });
    ok(pk.ok && (await LIB.envioDe(S, m2.numero)).puede.cancelar === false, 'recogido: el detalle ya no ofrece «Cancelar»');
    const rp = await ACC.envioCancelar(m2.numero, 'Ya va en camino');
    ok(!rp.ok && /Ya se recogió/.test(rp.mensaje) && await estado(m2.leg) === 'picked_up' && (await cobros(m2.leg)).every((c) => c.status === 'held'), `después de recoger no se cancela, y su dinero no se mueve («${rp.mensaje}»)`);
  } finally { await X.cerrar(); }
}

async function parteB() {
  console.log('\nB. Las pantallas servidas (390 y 1440, a doble resolución)');
  const { chromium } = require('playwright');
  const { execSync } = require('child_process');
  const OUT = process.env.ADM9W12I4_CAPTURAS ? `${process.env.ADM9W12I4_CAPTURAS.replace(/\/$/, '')}/` : ENT.OUT;
  require('fs').mkdirSync(OUT, { recursive: true });
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) process.env.AUTH_SECRET = `prueba-9w12i4-${require('crypto').randomBytes(24).toString('hex')}`;
  const X = await ENV.prepararGuardado();
  let br = null;
  try {
    const { suelta, v1, atrasar, E, D, RD, nuevo, tramos, abrir, asignar, retener, estado, foto, pide, indep, uIndep, uFijo, fijo, admin, NEG, P, lugar } = X;
    const mandao = async () => { const x = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') }); const [l] = await tramos(x.id); return { ...x, leg: l.id }; };
    // Uno en la recogida (con su foto) para disputar y para ver que con el repartidor en camino no se cancela; un Envío de negocio que nadie tomó (volver a buscar); un Mandao que nadie tomó.
    const a = await mandao(); await abrir(a.id, a.leg); await asignar(a.leg, indep);
    await X.enElLugar(uIndep, a.leg, 'pickup');   // la geocerca (0290): su punto fresco en la recogida
    await E.moverTramo({ userId: uIndep, papel: 'driver' }, a.leg, 'at_pickup');
    const fa = await foto(uIndep, { leg: a.leg }); await E.pruebaTramo(uIndep, a.leg, 'recogida', fa);
    const lcA = await v1(`select id::text from leg_charges where leg_id = $1::bigint and kind = 'leg' order by leg_charges.id desc limit 1`, [a.leg]);
    await v1(`insert into disputes (stripe_dispute_id, operation_id, city_id, amount_cents, reason, status, evidence_due_by, simulated, leg_charge_id)
      select 'dp_sim_12i4_s' || extract(epoch from clock_timestamp())::bigint, $1::bigint, 'hzl', c.amount_cents, 'product_not_received', 'needs_response', now() + interval '5 days', true, c.id from leg_charges c where c.id = $2::bigint returning id::text`, [a.id, lcA.id]);
    const dispA = (await v1(`select id::text from disputes order by disputes.id desc limit 1`)).id;
    // Revisión de Opus · «Volver a buscar» es de un tramo sin cobros de tarjeta (un Envío de negocio); el Mandao que nadie tomó dice por qué no.
    const bx = await nuevo({ userId: pide, negocio: NEG }, { tipo: 'deliver', paga: 'business' }); const [bl] = await tramos(bx.id); const b = { ...bx, leg: bl.id };
    await abrir(b.id, b.leg); await E.moverTramo({ userId: null, papel: 'system' }, b.leg, 'no_driver', { nota: 'Nadie lo tomó' });
    const c = await mandao(); await abrir(c.id, c.leg); await retener(c.leg); await E.moverTramo({ userId: null, papel: 'system' }, c.leg, 'no_driver', { nota: 'Nadie lo tomó' }); await RD.sinRepartidorDetalle(c.leg);
    // El que se cancela en la pantalla es otro, buscando repartidor (con un repartidor en camino el equipo no cancela: «a» lo enseña).
    const d = await mandao(); await abrir(d.id, d.leg); await retener(d.leg);
    // Listas largas: 11 semanas de corridas, 16 días de «Cobrar ahora» y 22 términos del fijo.
    const suf = Date.now();
    const pago = (u, clase, n) => atrasar(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, fee_cents, stripe_account_id, transfer_id, payout_id, status, idempotency_key, simulated, transferred_at, created_at)
      values ($1, 'hzl', $2, $3, 1000, $4, $5, $6, $7, 'paid', $8, true, now(), now() - $9::interval)`,
      [u, clase, clase === 'weekly' ? `2098-W${String(n).padStart(2, '0')}` : null, clase === 'instant' ? 150 : 0, `acct_sim_12i4b-${suf}`, `tr_sim_12i4b-${suf}-${clase}-${n}`, `po_sim_12i4b-${suf}-${clase}-${n}`,
        clase === 'weekly' ? `weekly:${u}:2098-W${String(n).padStart(2, '0')}` : `adm12i4b-${suf}-${n}`, `${n * 1.5} days`]);
    for (let n = 1; n <= 11; n++) await pago(uIndep, 'weekly', n);
    for (let n = 1; n <= 16; n++) await pago(uIndep, 'instant', n);
    const TE = cargar('apps/web/lib/repartidor-terminos.ts', { './db': X.B });
    for (let i = 0; i < 22; i++) { const t = await TE.proponerTerminos(NEG, admin, fijo, { turno: `Turno ${i}`, pagoCents: 300 + i, periodo: 'weekly' }); await TE.responderTerminos(uFijo, t.id, false); }
    await X.publicar();

    const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
    const api = (pg, u, bd) => pg.evaluate(async ([u, bd]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(bd ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, bd]);
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    const espera = async (f, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f().catch(() => false)) return true; await dormir(250); } return false; };
    br = await chromium.launch();
    let n = 0;
    for (const [nom, corto, o] of [['teléfono', 'tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }], ['computadora', 'esc', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'es-US' }]]) {
      console.log(`\n  ${nom}`);
      const ctx = await br.newContext(o), pg = await ctx.newPage();
      sql(`delete from otp_codes`);
      await pg.goto(ENT.B + '/entrar');
      const ac = await api(pg, '/api/cuenta/codigo', { telefono: '5705550199' });
      await api(pg, '/api/cuenta/verificar', { telefono: '5705550199', codigo: ac.codigoPrueba });
      const txt = async () => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
      const ver = async (ruta, cond, nombre) => { await pg.goto(ENT.B + ruta); const r = await espera(async () => cond(await txt())); await pg.screenshot({ path: `${OUT}${nombre}-${corto}.png`, fullPage: true }); return r; };
      const sinScroll = async () => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      const sinTelefonos = async () => !/\+1\s?\d{3}|\b570555\d{4}\b|\(\d{3}\)\s?\d{3}-\d{4}/.test(await txt());
      const num = (x) => x.numero.replace(/^#/, '');

      // ── Volver a buscar ──
      ok(await ver(`/admin/transacciones/envio/${num(b)}`, (t) => /Volver a buscar/.test(t) && /Nadie lo tomó/i.test(t), 'envio-nadie-lo-tomo'), 'el Envío de un negocio que nadie tomó: «Volver a buscar»');
      ok(/Cancelar el envío/.test(await txt()) && await sinScroll() && await sinTelefonos(), 'y «Cancelar el envío»; sin scroll horizontal ni teléfonos');
      ok(await ver(`/admin/transacciones/envio/${num(c)}`, (t) => /Se paga con la tarjeta de quien lo pidió/.test(t), 'envio-sin-dinero'), 'el Mandao que nadie tomó: dice que su dinero se suelta solo y no ofrece «Volver a buscar»');
      ok((await pg.getByRole('button', { name: 'Volver a buscar' }).count()) === 0, 'sin el botón «Volver a buscar»');
      ok(await ver(`/admin/transacciones/envio/${num(a)}`, (t) => /Un repartidor va en camino: el equipo no cancela gratis/.test(t), 'envio-en-camino'), 'con el repartidor en camino: dice por qué el equipo no cancela');
      ok((await pg.getByRole('button', { name: 'Cancelar el envío' }).count()) === 0 && await sinScroll(), 'y no ofrece «Cancelar el envío»; sin scroll horizontal');
      if (corto === 'esc') {
        await pg.goto(ENT.B + `/admin/transacciones/envio/${num(b)}`);
        ok(await espera(async () => /Volver a buscar/.test(await txt())), 'esperaba ver «Volver a buscar»');
        await (await hidratado(pg.getByRole('button', { name: 'Volver a buscar' }).first())).click();
        ok(await espera(async () => /Ahora hay más repartidores en línea/.test(await txt())), 'esperaba ver «Ahora hay más repartidores en línea»');
        await pg.screenshot({ path: `${OUT}rebuscar-motivo-${corto}.png`, fullPage: true });
        const ir = pg.getByRole('button', { name: /^Volver a buscar$/ }).last();
        ok(await ir.isDisabled(), 'volver a buscar: sin motivo, el botón está apagado');
        await pg.getByRole('button', { name: 'Ahora hay más repartidores en línea' }).click();
        await ir.click();
        ok(await espera(async () => ['searching', 'offered'].includes(sql(`select status from delivery_legs where id = ${b.leg}`)), 25000), 'volver a buscar con motivo: el tramo busca otra vez en la base');
        ok(sql(`select count(*) from audit_entries where action = 'reparto.rebuscar' and reason = 'Ahora hay más repartidores en línea'`) === '1', 'y en la auditoría, con su motivo');
      }

      // ── Cancelar ──
      ok(await ver(`/admin/transacciones/envio/${num(d)}`, (t) => /Cancelar el envío/.test(t), 'envio-cancelar'), 'el Mandao que busca repartidor: «Cancelar el envío»');
      if (corto === 'esc') {
        await (await hidratado(pg.getByRole('button', { name: 'Cancelar el envío' }).first())).click();
        ok(await espera(async () => /Quien lo pidió nos pidió cancelarlo/.test(await txt())), 'esperaba ver «Quien lo pidió nos pidió cancelarlo»');
        await pg.screenshot({ path: `${OUT}cancelar-motivo-${corto}.png`, fullPage: true });
        const ca = pg.getByRole('button', { name: /^Cancelar el envío$/ }).last();
        ok(await ca.isDisabled() && /No se le cobra nada a nadie/.test(await txt()), 'cancelar: sin motivo, el botón está apagado y dice que no se cobra nada');
        await pg.getByRole('button', { name: 'Quien lo pidió nos pidió cancelarlo' }).click();
        await ca.click();
        ok(await espera(async () => sql(`select status from delivery_legs where id = ${d.leg}`) === 'cancelled', 25000), 'cancelar con motivo: el tramo queda cancelado en la base');
        ok(sql(`select count(*) from audit_entries where action = 'reparto.cancelar' and reason = 'Quien lo pidió nos pidió cancelarlo'`) === '1' && sql(`select count(*) from leg_charges where leg_id = ${d.leg} and kind = 'cancel'`) === '0', 'y en la auditoría; no se cobró ninguna cancelación');
        ok(await espera(async () => sql(`select count(*) from leg_charges where leg_id = ${d.leg} and kind = 'leg' and status = 'held'`) === '0', 15000), 'y lo retenido se soltó');
        ok(await espera(async () => !(await pg.getByRole('button', { name: 'Cancelar el envío' }).count()) && /Cancelado/.test(await txt())), 'el detalle ya no ofrece cancelar y dice «Cancelado»');
        await pg.screenshot({ path: `${OUT}cancelado-${corto}.png`, fullPage: true });
      }

      // ── El expediente de la disputa ──
      ok(await ver('/admin/transacciones/disputas', (t) => /Ver el expediente del tramo/.test(t), 'disputas-lista'), 'la lista de disputas: la de un tramo trae «Ver el expediente del tramo»');
      await (await hidratado(pg.getByRole('button', { name: 'Ver el expediente del tramo' }).first())).click();
      ok(await espera(async () => /COTIZACIÓN ACEPTADA/.test(await txt()) && /PASOS DEL TRAMO/.test(await txt())), `el expediente (${corto})`);
      const te = await txt();
      ok(/PRECIO AL CLIENTE \$\d+\.\d\d/i.test(te) && /Aceptó la lista de lo que no se manda/i.test(te) && /Aceptado → En la recogida/i.test(te) && /Foto al recoger/i.test(te) && /Ver foto/i.test(te), 'cotización, lo aceptado, los pasos con hora y la foto al recoger con «Ver foto»');
      ok(!te.includes(fa) && await sinScroll() && await sinTelefonos(), 'nunca el id crudo de la foto en el texto; sin scroll horizontal ni teléfonos');
      await pg.screenshot({ path: `${OUT}expediente-${corto}.png`, fullPage: true });
      if (corto === 'esc') {
        const [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 15000 }), pg.getByRole('button', { name: 'Ver foto' }).first().click()]);
        ok(pop.url().includes(`/api/entrega/foto/${fa}`), `«Ver foto» abre la ruta privada de la foto (${pop.url().replace(ENT.B, '')})`);
        await pop.close();
      }
      n++;

      // ── Pagos: Ver más ──
      ok(await ver('/admin/repartidores/pagos', (t) => /CORRIDA DE CADA LUNES/.test(t) && /Ver más semanas/.test(t) && /Ver más días/.test(t), 'pagos-ver-mas'), 'Pagos y costos: «Ver más semanas» y «Ver más días»');
      await (await hidratado(pg.getByRole('button', { name: 'Ver más semanas' }))).click();
      ok(await espera(async () => /corridas=/.test(pg.url()) && /Volver a las más nuevas/.test(await txt())), 'tocar «Ver más semanas»: la página siguiente por cursor');
      const t2 = await txt();
      ok(/2098-W0[12]\b/.test(t2) && !/2098-W1[01]\b/.test(t2) && await sinScroll(), 'trae las semanas más viejas (no repite las de arriba); sin scroll horizontal');
      await pg.screenshot({ path: `${OUT}pagos-semanas-${corto}.png`, fullPage: true });
      await pg.getByRole('button', { name: 'Volver a las más nuevas' }).click();
      ok(await espera(async () => !/corridas=/.test(pg.url()) && /2098-W11/.test(await txt())), 'volver a las más nuevas');
      await pg.getByRole('button', { name: 'Ver más días' }).click();
      ok(await espera(async () => /cobros=/.test(pg.url()) && /Volver a los más nuevos/.test(await txt())), '«Ver más días»: la página siguiente por cursor');

      // ── El 360° del fijo: Ver más términos ──
      ok(await ver(`/admin/repartidores/${uFijo}`, (t) => /TÉRMINOS CON SU NEGOCIO/.test(t) && /Ver más términos/.test(t), 'repartidor-terminos-ver-mas'), 'el 360° del fijo: 20 términos y «Ver más términos»');
      await (await hidratado(pg.getByRole('button', { name: 'Ver más términos' }))).click();
      ok(await espera(async () => /terminos=/.test(pg.url()) && /Volver al principio/.test(await txt())), '«Ver más términos»: la segunda página');
      ok(!/Ver más términos/.test(await txt()) && await sinScroll(), 'ya no hay más; sin scroll horizontal');
      await pg.screenshot({ path: `${OUT}terminos-pagina2-${corto}.png`, fullPage: true });
      await ctx.close();
    }
    // En inglés, una captura del expediente.
    const ctxE = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US' }), pe = await ctxE.newPage();
    sql(`delete from otp_codes`);
    await pe.goto(ENT.B + '/entrar');
    const ae = await api(pe, '/api/cuenta/codigo', { telefono: '5705550199' });
    await api(pe, '/api/cuenta/verificar', { telefono: '5705550199', codigo: ae.codigoPrueba });
    await ctxE.addCookies([{ name: 'tl_lang', value: 'en', url: ENT.B }]).catch(() => null);
    await pe.goto(ENT.B + `/admin/transacciones/disputas/${dispA}`);
    const ing = await espera(async () => /ACCEPTED QUOTE|COTIZACIÓN ACEPTADA/.test(await pe.locator('body').innerText()));
    await pe.screenshot({ path: `${OUT}expediente-en-tel.png`, fullPage: true });
    ok(ing, 'el expediente se abre también con el idioma en inglés (captura)');
    await ctxE.close();
  } finally { if (br) await br.close(); await X.cerrar(); }
}

(async () => {
  if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
  const t0 = Date.now();
  try { await parteA(); if (!process.env.ADM9W12I4_SIN_PANTALLAS) await parteB(); }
  catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e?.stack ?? e}`); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
