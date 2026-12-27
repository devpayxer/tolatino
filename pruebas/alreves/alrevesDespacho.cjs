// Prueba al revés del bloque 9w-4 (4 dic; plan repartidor-envios-mandao.md §4 y §8 9w-4): el despacho por tramos (0271, lib/repartidor-ofertas.ts).
// Tres partes:
//   A. La BASE (y el servidor) se niegan, en una transacción que se deshace al final (pruebas/lib/envios-prueba.cjs; la base queda como estaba): aceptar
//      la de otro, la vencida (la hora que manda es la de la base, diga lo que diga el teléfono), la rechazada, con los papeles vencidos (el seguro: se
//      simula con el hueco de 9w-5, driver_indep_requisitos), ya llevando un viaje, sin conexión (encolado) o con el tramo ya reasignado a otro; soltar
//      sin motivo o después de recoger; buscar la vuelta antes de entregar la ida; aceptar sin oferta, cerrar una oferta o escribir el repartidor de la
//      operación a mano; una segunda oferta aceptada para la misma búsqueda; una flota de afuera; rechazar que sanciona, baja en la fila o desconecta;
//      un punto guardado sin estar en línea. Y lo que sí: las fases (el equipo primero; independientes de uno en uno; los más cercanos a la vez), el
//      orden (llegada parecida → quien lleva más sin oferta; la vuelta a quien llevó la ida), «¿Sigues ahí?» tras N vencidas seguidas, lo programado
//      que empieza a buscar antes de su ventana y la búsqueda que se agota («nadie lo tomó»: suelta el dinero y avisa). De la revisión de 9w-4 (A12-A16):
//      «nadie lo tomó» con Stripe que no suelta (no se dice «se soltó»; el barrido reintenta y, al dejarlo, avisa con el otro texto); el cobro es de quien
//      lleva el tramo (soltar y reasignar); quien ya no puede repartir suelta sus tramos (quitar, suspender, banear, la red del barrido); la racha desde
//      que se conectó; el equipo no se da un tramo ni toca lo de su persona o su negocio; aceptar con el reloj de la base; cada paso del barrido aparte.
//   A2. A la vez, de verdad (51 conexiones, datos guardados de prueba): 50 repartidores aceptan la misma oferta en el mismo instante y gana UNO.
//   B. Cada guardián nuevo (tramoUnSoloDueno, ofertaVenceEnServidor, independienteConPapeles, sinFlotaExterna, posicionSinHistorial,
//      rechazarNoSanciona y, de la revisión, cobroAtadoAlDueno y quienLiberaLiberaTramos; del CI 47337047441, repartidoresEnLineaDeLaPrueba) caza SU defecto sembrado ([guardián] en la salida) y un control que no debe caer; se restaura siempre y los guardianes quedan
//      limpios.
// Uso: PRUEBAS_DB_CONT=… DATABASE_URL=… node pruebas/alreves/alrevesDespacho.cjs   (las partes A se saltan en la pasada de solo textos)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };
const corto = (e) => String(e ?? 'pasó').replace(/^.*?(despacho|tramo|operations|delivery_\w+|envio):\s*/, '$1: ').slice(0, 90);

// ── A. La base ──
async function base() {
  if (SOLO_TEXTOS) return;
  if (!ENT.DBURL) { ok(false, 'falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); return; }
  console.log(`base: ${ENT.DB}`);
  let X = null;
  try {
    X = await require('../lib/envios-prueba.cjs').preparar();
    const { E, D, AVISOS, SUELTOS, SUELTA, asignar, usuario, punto, conPapeles, retener, STAFF, v1, suelta, falla, atrasar, NEG, OTRO_NEG, pide, fijo, uFijo, indep, uIndep, otroRep, uOtroRep, foto, nuevo, tramos, estado, abrir, recorrer, P, lugar, enElLugar } = X;
    const negocio = { userId: pide, negocio: NEG }, persona = { userId: pide };
    const rep = (u) => ({ userId: u, papel: 'driver' });
    const abierta = async (leg) => (await v1(`select id::text, phase, audience from delivery_offers where leg_id = $1::bigint and status = 'open'`, [leg])) ?? null;
    const destinos = async (of) => (await suelta(`select driver_id::text as d, user_id::text as u, outcome, reason from delivery_offer_targets where offer_id = $1::bigint order by driver_id`, [of])).rows;
    const fase = async (leg) => (await v1(`select despacho_fase($1::bigint) as f`, [leg])).f;
    const vencerYa = (of) => atrasar(`update delivery_offers set expires_at = now() - interval '1 second' where id = $1::bigint`, [of]);
    const perfil = async (u) => v1(`select online, last_geom is not null as punto, last_offer_at, last_point_at from driver_profiles where user_id = $1`, [u]);
    const mandao = async (o = {}) => { const m = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St'), ...o }); if (!m.ok) throw new Error(`mandao: ${m.msg.es}`); return m; };
    const abrirConDinero = async (op, leg) => { await abrir(op, leg); await retener(leg); };
    const msg = (r) => (r.ok ? 'pasó' : r.msg.es);

    console.log('\nA1. Un Envío de un negocio con equipo: primero su equipo; lo que ve el repartidor antes de aceptar; rechazar no castiga');
    const e = await nuevo(negocio, { tipo: 'deliver', paga: 'business' });
    const [e1] = await tramos(e.id);
    ok(!(await D.buscarRepartidor(e1.id)).ok && await estado(e1.id) === 'scheduled', 'sin cotización no se busca (la base lo exige)');
    await E.cotizarTramos(e.id);
    const b1 = await D.buscarRepartidor(e1.id);
    const o1 = await abierta(e1.id);
    ok(b1.ok && !!b1.oferta && o1?.id === b1.oferta && o1.phase === 'fijo' && o1.audience === 'fixed', `buscar: la primera ronda es para el equipo del negocio (${o1?.phase}, ${o1?.audience})`);
    ok(JSON.stringify((await destinos(o1.id)).map((x) => x.d)) === JSON.stringify([fijo]), 'a su fijo en línea (nadie más)');
    ok(await v1(`select count(*)::int as n from delivery_searches where leg_id = $1::bigint and ended_at is null and deadline_at > now()`, [e1.id]).then((x) => x.n === 1), 'la búsqueda queda abierta con su plazo (los minutos de la tarifa)');
    const aviso = AVISOS.find((a) => a.u === uFijo && a.tpl === 'drv_oferta_tramo');
    const segFijo = (await v1(`select cfg_int('oferta_seg') as s`)).s;
    ok(!!aviso && Number(aviso.v.seg) === segFijo && !!aviso.v.calle && !/\d/.test(aviso.v.calle), `el aviso: los segundos de la base (${aviso?.v.seg} de ${segFijo}) y la calle sin número («${aviso?.v.calle}»)`);
    const mis = await D.misOfertasTramo(uFijo);
    ok(mis.length === 1 && mis[0].id === o1.id && mis[0].seg > 0 && mis[0].seg <= segFijo && mis[0].pago.de === 'negocio' && mis[0].aTodos === true, `«Mis ofertas»: la suya, ${mis[0]?.seg} s según la base, la paga el negocio, a todo el equipo a la vez`);
    ok(mis.length === 1 && !/\d/.test(`${mis[0].recogida ?? ''}${mis[0].entrega ?? ''}`) && !/555|\+1/.test(JSON.stringify(mis)), `antes de aceptar, la calle sin número («${mis[0]?.recogida}» → «${mis[0]?.entrega}») y ningún teléfono`);
    ok((await D.misOfertasTramo(uIndep)).length === 0, 'otro repartidor no la ve');
    const ajena = await D.aceptarTramo(uIndep, o1.id);
    ok(!ajena.ok && /no es para ti/.test(ajena.msg.es) && /not for you/.test(ajena.msg.en), `aceptar la de otro: «${msg(ajena)}»`);
    ok(/no es para ti/.test((await falla(`select despacho_aceptar($1::bigint, $2::uuid)`, [o1.id, uIndep])) ?? ''), 'en la base tampoco');
    const antesRech = await perfil(uFijo);
    const rc = await D.rechazarTramo(uFijo, o1.id, '  Estoy   lejos  ');
    const tr = (await destinos(o1.id))[0];
    ok(rc.ok && tr.outcome === 'declined' && tr.reason === 'Estoy lejos', `rechazar queda anotado con su motivo («${tr.reason}»)`);
    const despRech = await perfil(uFijo);
    ok(despRech.online && String(despRech.last_offer_at) === String(antesRech.last_offer_at), 'rechazar no desconecta ni baja en la fila (last_offer_at igual)');
    ok((await v1(`select count(*)::int as n from driver_sanctions where user_id = $1`, [uFijo])).n === 0, 'ni sanciona');
    ok(await estado(e1.id) === 'searching' && await fase(e1.id) === 'espera', 'todos la rechazaron: vuelve a buscar; el negocio eligió esperar a su equipo → «espera» (no va a independientes)');
    ok((await D.rechazarTramo(uFijo, o1.id, 'otra vez')).ok, 'rechazar dos veces no rompe nada');
    ok(!(await D.aceptarTramo(uFijo, o1.id)).ok, 'la oferta cerrada ya no se acepta');

    console.log('\nA2. Independientes: de uno en uno, después los más cercanos a la vez; un solo dueño');
    await suelta(`update delivery_settings set fallback = 'independent' where business_id = $1`, [NEG]);
    ok(await fase(e1.id) === 'espera', 'sin el dinero retenido, ni a independientes (9w-2)');
    await retener(e1.id);
    ok(await fase(e1.id) === 'uno', 'con «a independientes» elegido y el dinero retenido: de uno en uno');
    const cand = (await suelta(`select user_id::text as u, metros from despacho_candidatos($1::bigint, 'uno') order by metros`, [e1.id])).rows;
    ok(cand.length === 2 && !cand.some((c) => c.u === uFijo), `candidatos independientes: ${cand.length} (el fijo que rechazó no)`);
    const r1 = await D.ronda(e1.id);
    const o2 = await abierta(e1.id);
    const t2 = await destinos(o2?.id);
    const acc = (await v1(`select accept_seconds as s from reparto_tarifa_vigente('hzl')`)).s;
    const dura = Math.round((await v1(`select extract(epoch from expires_at - created_at) as s from delivery_offers where id = $1::bigint`, [o2?.id])).s);
    ok('oferta' in r1 && o2?.phase === 'uno' && t2.length === 1 && t2[0].u === cand[0].u, `uno: al que llega primero (${t2.length} destinatario)`);
    ok(dura === acc, `vence a los segundos de la tarifa (${dura} s de ${acc}), puestos por la base`);
    // La hora de la base manda: vencida en la base aunque el barrido aún no la cerró (el teléfono cree que le queda tiempo).
    await vencerYa(o2.id);
    const tarde = await D.aceptarTramo(t2[0].u, o2.id);
    ok(!tarde.ok && /venció/.test(tarde.msg.es), `aceptar con la hora del teléfono atrasada (la base dice que venció): «${msg(tarde)}»`);
    await D.barrerDespacho();
    const o3 = await abierta(e1.id), t3 = await destinos(o3?.id);
    ok((await destinos(o2.id))[0].outcome === 'expired' && o3?.phase === 'uno' && t3.length === 1 && t3[0].u === cand[1].u, 'el barrido la vence EN LA BASE y ofrece al siguiente (nunca dos veces al mismo en esta búsqueda)');
    await vencerYa(o3.id);
    await D.barrerDespacho();
    const o4 = await abierta(e1.id), t4 = await destinos(o4?.id);
    ok(o4?.phase === 'tres' && t4.length === 2, `ya los vieron todos: a los más cercanos a la vez (${o4?.phase}, ${t4.length})`);
    ok((await D.misOfertasTramo(uIndep))[0]?.aTodos === true, 'el repartidor sabe que es «a varios a la vez»');
    ok((await D.rechazarTramo(uIndep, o4.id, 'No me queda')).ok && await estado(e1.id) === 'offered', 'uno rechaza: la oferta sigue para el otro');
    const yaRech = await D.aceptarTramo(uIndep, o4.id);
    ok(!yaRech.ok && /rechazaste/.test(yaRech.msg.es), `aceptar la que rechazó: «${msg(yaRech)}»`);
    const gana = await D.aceptarTramo(uOtroRep, o4.id);
    const fila = await v1(`select l.status, l.driver_id::text as d, o.driver_id::text as od from delivery_legs l join operations o on o.id = l.operation_id where l.id = $1::bigint`, [e1.id]);
    ok(gana.ok && fila.status === 'accepted' && fila.d === otroRep && fila.od === otroRep, 'el otro acepta: el tramo y la operación son suyos (operations.driver_id derivado del tramo)');
    ok((await v1(`select outcome from delivery_searches where leg_id = $1::bigint order by id desc limit 1`, [e1.id])).outcome === 'accepted', 'la búsqueda se cierra «aceptada»');
    const tarde2 = await D.aceptarTramo(uIndep, o4.id);
    ok(!tarde2.ok && /otro repartidor/.test(tarde2.msg.es), `otro llega tarde: «${msg(tarde2)}»`);

    console.log('\nA3. Un solo dueño, en la base');
    const z = await mandao();
    const [z1] = await tramos(z.id);
    await abrirConDinero(z.id, z1.id);
    await D.ronda(z1.id);
    const oz = await abierta(z1.id);
    ok(!!oz && (await destinos(oz.id))[0]?.u === uIndep, 'control: un Mandao ofrecido (abierto) a Inés');
    ok(/se acepta solo desde su oferta/.test((await falla(`select tramo_mover($1::bigint, 'accepted', null, 'system', null, null, null, $2::bigint)`, [z1.id, indep])) ?? ''), 'aceptar sin pasar por la oferta (tramo_mover a mano) no existe');
    ok(/se acepta solo desde su oferta/.test((await falla(`select tramo_mover($1::bigint, 'accepted', $2::uuid, 'driver', null, null, null, $3::bigint)`, [z1.id, uIndep, indep])) ?? ''), 'ni como la repartidora misma');
    ok(/la cierra el despacho/.test((await falla(`update delivery_offers set status = 'expired' where id = $1::bigint`, [oz.id])) ?? ''), 'una oferta de tramo abierta no se cierra a mano');
    ok(!(await E.moverTramo({ userId: null, papel: 'system' }, e1.id, 'accepted', { repartidor: indep })).ok, 'ni por moverTramo (ningún papel pide «accepted»)');
    ok(/la crea el despacho/.test((await falla(`insert into delivery_offers (operation_id, business_id, city_id, expires_at, leg_id, search_id, audience, phase, round) select l.operation_id, $2, l.city_id, now() + interval '1 minute', l.id, (select max(id) from delivery_searches where leg_id = l.id), 'fixed', 'fijo', 9 from delivery_legs l where l.id = $1::bigint`, [e1.id, NEG])) ?? ''), 'ni se crea a mano');
    const dosDuenos = await falla(`with m as (select set_config('tl.despacho', '1', true)) insert into delivery_offers (operation_id, business_id, city_id, expires_at, leg_id, search_id, audience, phase, round, status, accepted_driver) select l.operation_id, $2, l.city_id, now() + interval '1 minute', l.id, (select search_id from delivery_offers where id = $3::bigint), 'fixed', 'fijo', 9, 'accepted', $4::bigint from delivery_legs l, m where l.id = $1::bigint`, [e1.id, NEG, o4.id, fijo]);
    ok(/delivery_offers_un_dueno|duplicate/.test(dosDuenos ?? ''), `una segunda oferta aceptada para la misma búsqueda, aun con la marca: «${corto(dosDuenos)}»`);
    ok(/sale de su tramo/.test((await falla(`update operations set driver_id = $2::bigint where id = $1::bigint`, [e.id, indep])) ?? ''), 'el repartidor de la operación no se escribe a mano');
    ok(/nada se borra/.test((await falla(`delete from delivery_searches where leg_id = $1::bigint`, [e1.id])) ?? ''), 'una búsqueda no se borra');
    ok(/la escribe el despacho/.test((await falla(`update delivery_searches set deadline_at = now() + interval '1 day' where leg_id = $1::bigint`, [e1.id])) ?? ''), 'ni se alarga a mano');
    ok(/solo de inserción|no se edita|nada se borra|despacho/.test((await falla(`delete from delivery_offer_targets where offer_id = $1::bigint`, [o4.id])) ?? ''), 'los destinatarios de una oferta no se borran');
    ok(/una vez|no cambia|despacho/.test((await falla(`with m as (select set_config('tl.despacho', '1', true)) update delivery_offer_targets set outcome = 'accepted' from m where offer_id = $1::bigint and user_id = $2::uuid`, [o4.id, uIndep])) ?? ''), 'ni cambian de resultado (una vez)');
    ok((await E.moverTramo({ userId: pide, papel: 'requester' }, z1.id, 'cancelled')).ok && !(await abierta(z1.id)) && (await destinos(oz.id))[0].outcome === 'cancelled', 'control: quien pide cancela el Mandao ofrecido: su oferta se cancela (Inés ve «ya no está»)');

    console.log('\nA4. Soltar, reasignar, sin conexión y el reloj del teléfono');
    const sinMotivo = await D.soltarTramo(uOtroRep, e1.id, ' ');
    ok(!sinMotivo.ok && /por qué/.test(sinMotivo.msg.es), `soltar sin motivo: «${msg(sinMotivo)}»`);
    const reloj = await D.soltarTramo(uOtroRep, e1.id, 'Se me pinchó una goma', new Date(Date.now() + 3_600_000).toISOString());
    ok(!reloj.ok && /hora de tu teléfono/.test(reloj.msg.es) && await estado(e1.id) === 'accepted', `con el reloj del teléfono adelantado una hora: «${msg(reloj)}» (no se movió)`);
    ok((await D.soltarTramo(uOtroRep, e1.id, 'Se me pinchó una goma')).ok && await estado(e1.id) === 'searching', 'con motivo: vuelve a buscar');
    ok(!(await suelta(`select user_id::text as u from despacho_candidatos($1::bigint, 'tres')`, [e1.id])).rows.some((x) => x.u === uOtroRep), 'quien lo soltó no lo vuelve a recibir solo');
    // Reasignar (el equipo, con motivo) y el que tenía el tramo sin conexión.
    const m = await mandao();
    const [m1] = await tramos(m.id);
    await abrirConDinero(m.id, m1.id);
    ok((await asignar(m1.id, indep)).ok, 'control: un independiente toma un Mandao por una oferta dirigida');
    const ofIndep = (await v1(`select id::text from delivery_offers where leg_id = $1::bigint and status = 'accepted'`, [m1.id])).id;
    const sinRazon = await D.reasignarTramo(STAFF, m1.id, 'x', otroRep);
    ok(!sinRazon.ok && /motivo/.test(sinRazon.msg.es), 'reasignar sin motivo, no');
    ok(!(await D.reasignarTramo({ userId: STAFF.userId, staff: { puede: () => false, cities: [] } }, m1.id, 'Cambio de repartidor', otroRep)).ok, 'sin permiso de Transacciones, no');
    ok(!(await D.reasignarTramo({ userId: STAFF.userId, staff: { puede: () => true, cities: ['abe'] } }, m1.id, 'Cambio de repartidor', otroRep)).ok, 'fuera de su ciudad, no');
    const re = await D.reasignarTramo(STAFF, m1.id, 'Cambio de repartidor', otroRep);
    ok(re.ok && !!re.oferta && await estado(m1.id) === 'offered', 'el equipo reasigna (con motivo): el tramo se le quita y se le OFRECE al otro (nadie queda asignado sin aceptar)');
    ok((await D.aceptarTramo(uOtroRep, re.oferta)).ok, 'el otro acepta');
    const encolado = await D.aceptarTramo(uIndep, ofIndep, { encolado: true });
    ok(!encolado.ok && /conexión/.test(encolado.msg.es), `un «aceptar» encolado sin conexión no acepta: «${msg(encolado)}»`);
    const vuelveRed = await D.aceptarTramo(uIndep, ofIndep);
    ok(!vuelveRed.ok && /ya no está/.test(vuelveRed.msg.es), `vuelve la conexión: su oferta vieja «${msg(vuelveRed)}»`);
    const pasoViejo = await E.moverTramo(rep(uIndep), m1.id, 'at_pickup', { horaTelefono: new Date(Date.now() - 60_000).toISOString() });
    ok(!pasoViejo.ok && /ese viaje no es tuyo/.test((await falla(`select tramo_mover($1::bigint, 'at_pickup', $2::uuid, 'driver')`, [m1.id, uIndep])) ?? ''), 'su «llegué» encolado sin conexión, con el tramo ya de otro: la base lo rechaza');
    // Después de recoger no se suelta ni se reasigna.
    await enElLugar(uOtroRep, m1.id, 'pickup'); await E.moverTramo(rep(uOtroRep), m1.id, 'at_pickup');
    await E.pruebaTramo(uOtroRep, m1.id, 'recogida', await foto(uOtroRep, { leg: m1.id }));
    await E.moverTramo(rep(uOtroRep), m1.id, 'picked_up', { bolsa: { revisados: 1, total: 1 } });
    const tras = await D.soltarTramo(uOtroRep, m1.id, 'Ya no puedo');
    ok(!tras.ok && /recogido/.test(tras.msg.es) && await estado(m1.id) === 'picked_up', `soltar después de recoger: «${msg(tras)}»`);
    ok(!(await D.reasignarTramo(STAFF, m1.id, 'Cambio de repartidor', indep)).ok && await estado(m1.id) === 'picked_up', 'ni el equipo lo reasigna con el paquete en la mano');
    // El negocio reasigna solo a su equipo y solo lo suyo.
    const e2 = await nuevo(negocio, { tipo: 'deliver', paga: 'business' });
    const [e21] = await tramos(e2.id);
    await abrirConDinero(e2.id, e21.id);
    const aIndep = await D.reasignarTramo({ userId: pide, negocio: NEG }, e21.id, 'Lo lleva otro', indep);
    ok(!aIndep.ok && /no se puede elegir/.test(aIndep.msg.es), `el negocio reasigna a un independiente: «${msg(aIndep)}»`);
    ok(!(await D.reasignarTramo({ userId: pide, negocio: OTRO_NEG }, e21.id, 'No es mío', fijo)).ok, 'otro negocio no toca un Envío ajeno');

    console.log('\nA5. Papeles: el seguro vencido (simulado con el hueco de 9w-5) y uno a la vez');
    const m2 = await mandao(), m3 = await mandao();
    const [m21] = await tramos(m2.id), [m31] = await tramos(m3.id);
    await abrirConDinero(m2.id, m21.id); await abrirConDinero(m3.id, m31.id);
    // El otro independiente va ocupado (m1 recogido): los dos Mandaos se le ofrecen a Inés. El Envío e2 (buscando, a independientes, con el dinero
    // retenido) dice si ella es candidata en cada momento.
    await suelta(`update delivery_settings set fallback = 'independent' where business_id = $1`, [NEG]);
    const candE2 = async () => (await suelta(`select 1 from despacho_candidatos($1::bigint, 'tres') where user_id = $2::uuid`, [e21.id, uIndep])).rows.length === 1;
    ok(await candE2(), 'control: Inés es candidata de un tramo buscando');
    await D.ronda(m21.id); await D.ronda(m31.id);
    const of2 = await abierta(m21.id), of3 = await abierta(m31.id);
    ok((await destinos(of2?.id))[0]?.u === uIndep && (await destinos(of3?.id))[0]?.u === uIndep, 'dos ofertas a la vez a la misma persona (aún libre)');
    await suelta(`select set_config('tl.prueba_sin_papeles', $1, true)`, [uIndep]);
    const sinPapeles = await D.aceptarTramo(uIndep, of2.id);
    ok(!sinPapeles.ok && /papeles/.test(sinPapeles.msg.es) && /paperwork/.test(sinPapeles.msg.en), `con el seguro vencido entre la oferta y el toque: «${msg(sinPapeles)}»`);
    ok(!(await candE2()), 'y deja de ser candidata');
    await suelta(`select set_config('tl.prueba_sin_papeles', '', true)`);
    ok(await candE2(), 'control: con los papeles al día vuelve a serlo');
    // 9w-10 (W1; LAUNCH «El seguro vencido de verdad en el despacho») · A5b: lo mismo con los papeles de VERDAD. Dentro de esta transacción (que se deshace)
    // driver_indep_requisitos vale lo de 0272 (driver_papeles_vigentes + la cuenta de cobro) SOLO para quien nombra tl.prueba_papeles_reales (envios-prueba.cjs); Inés
    // pasa por: sin documentos → no, con los tres aprobados y la verificación «clear» → sí, el seguro vencido (la fecha de la ciudad, sin esperar al barrido)
    // → no (no es candidata y aceptar se niega), los antecedentes pasados de su renovación → no, y con todo al día vuelve a ser candidata.
    console.log('\nA5b. Papeles de verdad: el seguro vencido y los antecedentes pasados de su renovación');
    await suelta(`select set_config('tl.prueba_papeles_reales', $1, true)`, [uIndep]);
    ok(!(await candE2()), 'sin documentos de verdad (solo el simulador del hueco), Inés no es candidata');
    const sinDocs = await D.aceptarTramo(uIndep, of2.id);
    ok(!sinDocs.ok && /papeles/.test(sinDocs.msg.es), `ni acepta: «${msg(sinDocs)}»`);
    const rev = await usuario('Ada de papeles');
    for (const k of ['license', 'insurance', 'registration']) {
      await atrasar(`insert into driver_documents (user_id, city_id, kind, object_key, content_type, bytes, expires_on, status, reviewed_by, reviewed_at)
        values ($1, 'hzl', $2, $3, 'image/jpeg', 2048, hoy_en_ciudad('hzl') + 200, 'approved', $4, now())`, [uIndep, k, `privado/docs/${require('crypto').randomUUID()}.jpg`, rev]);
    }
    const cons = (await atrasar(`insert into driver_background_consents (user_id, city_id, disclosure_version) select $1, 'hzl', version from driver_background_disclosures order by created_at desc limit 1 returning id::text`, [uIndep])).rows[0];
    await atrasar(`insert into driver_background_checks (user_id, city_id, consent_id, provider, package, status, result, completed_at, renew_due)
      values ($1, 'hzl', $2::bigint, 'simulador', 'basico', 'clear', 'clear', now(), hoy_en_ciudad('hzl') + 300)`, [uIndep, cons.id]);
    ok(await candE2(), 'con los tres documentos aprobados y vigentes y la verificación «clear»: candidata');
    await atrasar(`update driver_documents set expires_on = hoy_en_ciudad('hzl') - 1 where user_id = $1 and kind = 'insurance'`, [uIndep]);
    ok(!(await candE2()), 'el seguro venció AYER (el barrido todavía no pasó): deja de ser candidata');
    const seguroV = await D.aceptarTramo(uIndep, of2.id);
    ok(!seguroV.ok && /papeles/.test(seguroV.msg.es) && /paperwork/.test(seguroV.msg.en), `y aceptar entre la oferta y el toque se niega: «${msg(seguroV)}»`);
    ok((await v1(`select driver_papeles_falta($1::uuid) as f`, [uIndep])).f === 'papeles:insurance', 'la base dice qué falta: papeles:insurance');
    await atrasar(`update driver_documents set expires_on = hoy_en_ciudad('hzl') + 200 where user_id = $1 and kind = 'insurance'`, [uIndep]);
    ok(await candE2(), 'control: con el seguro vigente otra vez, candidata');
    await atrasar(`update driver_background_checks set renew_due = hoy_en_ciudad('hzl') - 1 where user_id = $1`, [uIndep]);
    ok(!(await candE2()) && !(await D.aceptarTramo(uIndep, of2.id)).ok, 'los antecedentes pasados de su renovación: ni candidata ni acepta');
    await atrasar(`update driver_background_checks set renew_due = hoy_en_ciudad('hzl') + 300 where user_id = $1`, [uIndep]);
    ok(await candE2(), 'control: renovados, candidata');
    // 1132 · Un documento aprobado que vuelve a revisión: nada nuevo, termina lo que lleva y vuelve solo.
    const aRevision = (k) => suelta(`insert into retencion_papeles (clase, papel_id, quien_subio, de_quien, city_id, sha256, huellas)
      select 'documento', d.id, d.user_id, d.user_id, d.city_id, encode(sha256($2::bytea), 'hex'), array[encode(sha256($2::bytea), 'hex')] from driver_documents d where d.user_id = $1 and d.kind = $3`, [uIndep, Buffer.from(`${uIndep}${k}`), k]);
    const vuelve = () => suelta(`update retencion_papeles set estado = 'levantada', decidida_por = $2, decidida_at = now() where de_quien = $1 and estado = 'espera'`, [uIndep, rev]);
    const suEstado = async () => (await v1(`select concat_ws(' ', indep_status, indep_status_reason) as s from driver_profiles where user_id = $1`, [uIndep])).s;
    await aRevision('license');
    const enRev = await D.aceptarTramo(uIndep, of2.id);
    ok(await suEstado() === 'paused papeles:license' && !(await candE2()) && !enRev.ok && /Conéctate/.test(msg(enRev)), `un papel aprobado que vuelve a revisión: ni candidata ni acepta, con un texto de siempre: «${msg(enRev)}»`);
    await vuelve();
    ok(await suEstado() === 'active' && await candE2(), 'y si sigue valiendo, vuelve sola');
    await suelta(`select set_config('tl.prueba_papeles_reales', '', true)`);
    ok((await D.aceptarTramo(uIndep, of2.id)).ok, 'control: con los papeles al día, acepta');
    const dos = await D.aceptarTramo(uIndep, of3.id);
    ok(!dos.ok && /ya llevas un viaje/i.test(dos.msg.es), `la segunda, llevando la primera: «${msg(dos)}»`);
    ok(!(await candE2()), 'ocupada, no es candidata');
    await aRevision('insurance');
    ok(await suEstado() === 'paused papeles:insurance', 'vuelve a revisión cuando ya lleva un viaje: en pausa (el viaje lo termina en A6)');
    ok((await E.moverTramo({ ...negocio, papel: 'business' }, e21.id, 'cancelled')).ok, 'control: el negocio cancela su Envío buscando (no estorba lo que sigue)');

    console.log('\nA6. La vuelta (tramo 2) después de la ida, y primero para quien llevó la ida');
    // Termina lo que llevaban (m1 y m2) para que estén libres.
    await enElLugar(uOtroRep, m1.id, 'dropoff'); await E.moverTramo(rep(uOtroRep), m1.id, 'at_dropoff');
    await E.codigoTramo(uOtroRep, m1.id, (await v1(`select code from delivery_leg_codes where leg_id = $1::bigint`, [m1.id])).code);
    await E.moverTramo(rep(uOtroRep), m1.id, 'delivered');
    await enElLugar(uIndep, m21.id, 'pickup'); await E.moverTramo(rep(uIndep), m21.id, 'at_pickup');
    await E.pruebaTramo(uIndep, m21.id, 'recogida', await foto(uIndep, { leg: m21.id }));
    await E.moverTramo(rep(uIndep), m21.id, 'picked_up', { bolsa: { revisados: 1, total: 1 } });
    await enElLugar(uIndep, m21.id, 'dropoff'); await E.moverTramo(rep(uIndep), m21.id, 'at_dropoff');
    await E.codigoTramo(uIndep, m21.id, (await v1(`select code from delivery_leg_codes where leg_id = $1::bigint`, [m21.id])).code);
    ok((await E.moverTramo(rep(uIndep), m21.id, 'delivered')).ok && await estado(m1.id) === 'delivered', 'control: los dos entregaron lo suyo');
    ok(await suEstado() === 'paused papeles:insurance', 'Inés terminó su viaje con sus papeles en revisión'); await vuelve(); ok(await suEstado() === 'active', 'y vuelve a recibir');
    const mv = await mandao({ vuelta: true });
    const [v1t, v2t] = await tramos(mv.id);
    await E.cotizarTramos(mv.id);
    const antesIda = await D.buscarRepartidor(v2t.id);
    ok(!antesIda.ok && await estado(v2t.id) === 'scheduled', `buscar la vuelta antes de entregar la ida: no («${msg(antesIda)}»)`);
    ok(/no está buscando/.test((await falla(`select despacho_ofrecer($1::bigint, 'directa', array[$2::bigint], null, $3::uuid, 'admin', 'Prueba')`, [v2t.id, otroRep, STAFF.userId])) ?? ''), 'ni ofrecerla');
    await retener(v1t.id);
    await E.moverTramo({ userId: null, papel: 'system' }, v1t.id, 'searching');
    ok((await recorrer(v1t.id, indep, uIndep)).join(',').endsWith('delivered') && await estado(v2t.id) === 'searching', 'la ida entregada: la vuelta empieza a buscar sola');
    await retener(v2t.id);
    const cv = (await suelta(`select user_id::text as u, primero from despacho_candidatos($1::bigint, 'uno')`, [v2t.id])).rows;
    ok(cv.find((x) => x.u === uIndep)?.primero === true && cv.filter((x) => x.primero).length === 1, 'en la vuelta, quien llevó la ida va marcada «primero»');
    await D.ronda(v2t.id);
    ok((await destinos((await abierta(v2t.id))?.id))[0]?.u === uIndep, 'y la primera oferta de la vuelta es suya');

    console.log('\nA7. «¿Sigues ahí?»: N ofertas vencidas seguidas desconectan; rechazar corta la racha');
    await suelta(`insert into platform_config (key, value) values ('despacho_vencidas_desconectan', '2'::jsonb) on conflict (key) do update set value = excluded.value`);
    // La de la vuelta (Inés) vence: 1.
    await vencerYa((await abierta(v2t.id)).id); await D.barrerDespacho();
    const racha = async () => {
      const mx = await mandao(); const [x1] = await tramos(mx.id); await abrirConDinero(mx.id, x1.id);
      const id = await v1(`select despacho_ofrecer($1::bigint, 'uno', array[$2::bigint])::text as id`, [x1.id, indep]); return id.id;
    };
    const rr = await racha();
    ok((await D.rechazarTramo(uIndep, rr, 'No')).ok && (await perfil(uIndep)).online, 'vence una, rechaza la siguiente: sigue en línea');
    const v3 = await racha(); await vencerYa(v3); AVISOS.length = 0; await D.barrerDespacho();
    ok((await perfil(uIndep)).online, 'una vencida después del rechazo: la racha empezó de nuevo (sigue en línea)');
    const v4 = await racha(); await vencerYa(v4); await D.barrerDespacho();
    const pf = await perfil(uIndep);
    ok(!pf.online && !pf.punto && AVISOS.some((a) => a.u === uIndep && a.tpl === 'drv_sigues_ahi'), '2 vencidas seguidas: desconectada, sin punto y con «¿Sigues ahí?»');
    ok(!(await v1(`select online from delivery_drivers where id = $1::bigint`, [indep])).online, 'su fila independiente también queda fuera de línea');
    // Revisión de 9w-4 (A4) · Al volver a conectarse la racha empieza de cero: cuenta solo lo ofrecido desde driver_profiles.online_at. now() no corre en
    // la transacción (online_at = now()); lo ofrecido antes de reconectarse se lleva a antes de esa hora, como pasaría con el reloj de verdad.
    ok((await D.conectar(uIndep, true)).ok && (await D.miPunto(uIndep, P.sur)).ok && (await perfil(uIndep)).online, 'vuelve a conectarse');
    await atrasar(`update delivery_offer_targets set created_at = now() - interval '1 minute' where user_id = $1::uuid`, [uIndep]);
    const v5 = await racha(); await vencerYa(v5); await D.barrerDespacho();
    ok((await perfil(uIndep)).online, 'una vencida después de reconectarse: sigue en línea (las dos de antes de conectarse ya no cuentan)');
    const v6 = await racha(); await vencerYa(v6); await D.barrerDespacho();
    ok(!(await perfil(uIndep)).online, 'control: dos vencidas de esta conexión, fuera de línea otra vez');

    console.log('\nA8. La posición del conectado: solo el último punto');
    ok(!(await D.miPunto(uIndep, P.sur)).ok && !(await perfil(uIndep)).punto, 'desconectada: su punto no se guarda');
    const filasAntes = (await v1(`select (select count(*) from delivery_positions)::int as p`)).p;
    ok((await D.conectar(uIndep, true)).ok && (await D.miPunto(uIndep, P.norte)).ok && (await D.miPunto(uIndep, P.sur)).ok, 'se conecta y manda su punto dos veces');
    const pfx = await v1(`select st_y(last_geom::geometry) as lat, last_point_at = now() as ahora from driver_profiles where user_id = $1`, [uIndep]);
    ok(Math.abs(pfx.lat - P.sur.lat) < 1e-9 && pfx.ahora, 'queda SOLO el último (con la hora de la base)');
    ok((await v1(`select (select count(*) from delivery_positions)::int as p`)).p === filasAntes, 'y ninguna fila de ruta (sin historial)');
    ok(!(await D.miPunto(uIndep, { lat: 999, lng: 0 })).ok, 'un punto imposible, no');
    ok(/punto inválido/.test((await falla(`select repartidor_punto($1::uuid, 999, 0)`, [uIndep])) ?? ''), 'en la base tampoco');
    ok((await D.conectar(uIndep, false)).ok && !(await perfil(uIndep)).punto, 'al desconectarse, el punto se borra');
    await D.conectar(uIndep, true); await D.miPunto(uIndep, P.sur);

    console.log('\nA9. Lo programado busca antes de su ventana; «nadie lo tomó» suelta el dinero y avisa');
    const ahora = Date.now();
    const pronto = await mandao({ cuando: 'later', ventana: { desde: new Date(ahora + 10 * 60_000).toISOString(), hasta: new Date(ahora + 70 * 60_000).toISOString() } });
    const lejos = await mandao({ cuando: 'later', ventana: { desde: new Date(ahora + 3 * 3_600_000).toISOString(), hasta: new Date(ahora + 4 * 3_600_000).toISOString() } });
    const [p1] = await tramos(pronto.id), [l1] = await tramos(lejos.id);
    await E.cotizarTramos(pronto.id); await E.cotizarTramos(lejos.id);
    AVISOS.length = 0;
    await D.barrerDespacho();
    ok(['searching', 'offered'].includes(await estado(p1.id)) && await estado(l1.id) === 'scheduled', 'a 10 minutos de su ventana empieza a buscar; a 3 horas, todavía no');
    ok(AVISOS.some((a) => a.u === pide && a.tpl === 'env_buscando'), 'y quien pidió lo sabe');
    // Se agota: la búsqueda pasó sus minutos.
    SUELTOS.length = 0; AVISOS.length = 0;
    await atrasar(`update delivery_searches set started_at = now() - interval '1 hour', deadline_at = now() - interval '1 second' where leg_id in ($1::bigint, $2::bigint) and ended_at is null`, [p1.id, e1.id]);
    await D.barrerDespacho();
    ok(await estado(p1.id) === 'no_driver' && await estado(e1.id) === 'no_driver', 'pasados los minutos de la tarifa: «nadie lo tomó» (no_driver)');
    ok(!(await abierta(p1.id)) && (await v1(`select outcome from delivery_searches where leg_id = $1::bigint order by id desc limit 1`, [p1.id])).outcome === 'no_driver', 'sin oferta abierta y la búsqueda cerrada «sin repartidor»');
    ok(SUELTOS.includes(p1.id) && SUELTOS.includes(e1.id), 'el dinero retenido de cada tramo se suelta (sinRepartidor, 9w-2)');
    ok(AVISOS.some((a) => a.u === pide && a.tpl === 'env_nadie') && AVISOS.some((a) => a.n === NEG && a.tpl === 'biz_env_nadie'), 'avisa a quien pidió el Mandao y al negocio del Envío');
    ok(await fase(p1.id) === null && !('oferta' in (await D.ronda(p1.id))), 'sin repartidor ya no hay rondas');

    console.log('\nA10. Sin flota externa');
    ok(/fallback_check/.test((await falla(`update delivery_settings set fallback = 'uber' where business_id = $1`, [NEG])) ?? ''), 'el plan B del negocio no es una flota de afuera');
    ok(/delivery_offers_tramo/.test((await falla(`with m as (select set_config('tl.despacho', '1', true)) insert into delivery_offers (operation_id, business_id, city_id, expires_at, leg_id, search_id, audience, phase, round) select l.operation_id, null, l.city_id, now() + interval '1 minute', l.id, (select max(id) from delivery_searches where leg_id = l.id), 'external', 'uno', 1 from delivery_legs l, m where l.id = $1::bigint`, [m31.id])) ?? ''), 'ni una oferta a una audiencia externa');

    console.log('\nA11. El orden (puro): llegada parecida → quien lleva más sin oferta; la vuelta primero; sin OSRM, la distancia');
    const C = (driver, eta, ultima, o = {}) => ({ driver, uid: driver, kind: 'independent', metros: o.metros ?? 1000, ultima, primero: !!o.primero, eta });
    const orden = D.ordenarCandidatos([C('1', 100, '2026-12-04T10:00:00Z'), C('2', 150, null), C('3', 400, null), C('4', 900, '2026-12-04T09:00:00Z', { primero: true }), C('5', null, null, { metros: 500 }), C('6', 130, '2026-12-04T08:00:00Z')]).map((x) => x.driver).join(',');
    ok(orden === '4,2,6,1,3,5', `primero quien llevó la ida; en la misma franja de 2 minutos, quien nunca recibió y luego la más vieja; los sin llegada al final (${orden})`);

    // ── Revisión de 9w-4: cada arreglo con su caso ──
    // Un independiente nuevo (con perfil, papeles, cuenta de cobro y punto), libre de lo de arriba. `u0`: una cuenta que ya existe (la del equipo).
    const nuevoRep = async (n, p, u0 = null) => {
      const u = u0 ?? await usuario(n);
      await suelta(`insert into driver_profiles (user_id, city_id, display_name, vehicle_make, vehicle_model, vehicle_color, online, last_geom)
        values ($1, 'hzl', $2, 'Toyota', 'Corolla', 'Gris', true, st_setsrid(st_makepoint($3, $4), 4326)::geography)`, [u, `${n} Prueba`, p.lng, p.lat]);
      await conPapeles(u);
      const d = (await v1(`insert into delivery_drivers (kind, user_id, display_name, status) values ('independent', $1, $2, 'active') returning id::text`, [u, `${n} Prueba`])).id;
      await punto(u, p);
      return { u, d };
    };
    const numDe = async (op) => (await v1(`select number from operations where id = $1::bigint`, [op])).number;
    const cobroDe = (leg) => v1(`select id::text, status, driver_user::text as du, failure_code as fc from leg_charges where leg_id = $1::bigint and kind = 'leg' order by leg_charges.id desc limit 1`, [leg]);
    const nadieDe = (num) => AVISOS.filter((a) => /^(biz_)?env_nadie/.test(a.tpl) && a.v?.num === num).map((a) => a.tpl);
    const agotar = (leg) => atrasar(`update delivery_searches set started_at = now() - interval '1 hour', deadline_at = now() - interval '1 second' where leg_id = $1::bigint and ended_at is null`, [leg]);
    const conMandao = async () => { const x = await mandao(); const [t] = await tramos(x.id); await abrirConDinero(x.id, t.id); return { op: x.id, leg: t.id }; };

    console.log('\nA12. «Nadie lo tomó» con Stripe que no suelta: no se dice «se soltó» hasta que se suelta; el barrido lo vuelve a intentar');
    const n1 = await conMandao(), piN = `pi_sim_prueba_${n1.leg}`, numN = await numDe(n1.op);
    SUELTA.fallan[piN] = 1; AVISOS.length = 0;
    await agotar(n1.leg); await D.barrerDespacho();
    const cn1 = await cobroDe(n1.leg);
    ok(await estado(n1.leg) === 'no_driver' && cn1.status === 'held' && cn1.fc === 'soltar:1', `Stripe no lo soltó: «nadie lo tomó» y lo retenido sigue retenido, con su vuelta anotada (${cn1.status}, ${cn1.fc})`);
    ok(nadieDe(numN).length === 0, 'y a quien pidió NO se le dice todavía «se soltó»');
    await D.barrerDespacho();
    ok((await cobroDe(n1.leg)).status === 'released' && JSON.stringify(nadieDe(numN)) === '["env_nadie"]', `el barrido lo vuelve a soltar y ENTONCES avisa «nadie lo tomó» (${nadieDe(numN)})`);
    SUELTOS.length = 0; await D.barrerDespacho();
    ok(!SUELTOS.includes(n1.leg) && nadieDe(numN).length === 1, 'ya suelto: no se vuelve a intentar ni a avisar');
    const n2 = await conMandao(), piD = `pi_sim_prueba_${n2.leg}`, numD = await numDe(n2.op);
    SUELTA.fallan[piD] = 9; AVISOS.length = 0;
    await agotar(n2.leg); await D.barrerDespacho(); await D.barrerDespacho();
    ok((await cobroDe(n2.leg)).fc === 'soltar:2' && nadieDe(numD).length === 0, 'Stripe nunca lo suelta: dos vueltas, sin aviso todavía');
    await D.barrerDespacho();
    const vueltas = SUELTA.pis.filter((x) => x.pi === piD).map((x) => `${x.luego}${x.ultimo ? '!' : ''}`).join(',');
    ok(vueltas === 'sigue,sigue,deja!', `la tercera es la última (la alerta del equipo): ${vueltas}`);
    ok(JSON.stringify(nadieDe(numD)) === '["env_nadie_retenido"]' && (await cobroDe(n2.leg)).status === 'held', 'avisa con el otro texto (lo retenido todavía no se soltó; el equipo lo revisa) y el libro no dice «suelto»');
    SUELTOS.length = 0; await D.barrerDespacho();
    ok(!SUELTOS.includes(n2.leg) && nadieDe(numD).length === 1, 'dejado al equipo: el barrido ya no lo intenta ni vuelve a avisar');
    const n3 = await conMandao(), piC = `pi_sim_prueba_${n3.leg}`, numC = await numDe(n3.op);
    SUELTA.cobrada.add(piC); AVISOS.length = 0;
    await agotar(n3.leg); await D.barrerDespacho();
    ok((await cobroDe(n3.leg)).fc === 'soltar:cobrada' && JSON.stringify(nadieDe(numC)) === '["env_nadie_retenido"]', 'Stripe ya lo había cobrado: no se dice «se soltó» (alerta del equipo y el otro texto)');

    console.log('\nA13. El cobro es de quien lleva el tramo (soltar y reasignar con lo retenido)');
    const R1 = await nuevoRep('Rita', P.sur), R2 = await nuevoRep('Raúl', P.centro);
    const q = await conMandao();
    ok((await asignar(q.leg, R1.d)).ok, 'control: Rita toma un Mandao');
    const cq = (await cobroDe(q.leg)).id;
    const otroDueno = await falla(`update leg_charges set driver_user = $2::uuid where id = $1::bigint`, [cq, R2.u]);
    ok(/el cobro es de quien lleva el tramo/.test(otroDueno ?? ''), `el cobro a nombre de otro repartidor: «${corto(otroDueno)}»`);
    ok(!(await falla(`update leg_charges set driver_user = $2::uuid where id = $1::bigint`, [cq, R1.u])), 'control: a nombre de Rita, que lo lleva (lo que cobrarTramo escribe antes de Stripe)');
    ok(/una vez/.test((await falla(`update leg_charges set driver_user = null where id = $1::bigint`, [cq])) ?? ''), 'vaciarlo a mano: no (solo el despacho, al soltar)');
    const suelte = await D.soltarTramo(R1.u, q.leg, 'Se me dañó el carro');
    const qs = await v1(`select status, driver_id from delivery_legs where id = $1::bigint`, [q.leg]);
    ok(suelte.ok && ['searching', 'offered'].includes(qs.status) && qs.driver_id === null, `Rita lo suelta antes de recoger: vuelve a buscar, sin ella (${qs.status})`);
    const cq2 = await cobroDe(q.leg);
    ok(cq2.status === 'held' && cq2.du === null, `lo retenido sigue retenido y ya no es de Rita (${cq2.status}, repartidor ${cq2.du})`);
    ok(/el cobro es de quien lleva el tramo/.test((await falla(`update leg_charges set driver_user = $2::uuid where id = $1::bigint`, [cq, R1.u])) ?? ''), 'el reintento de su cobro ya no lo pone a su nombre (el tramo no es suyo)');
    ok(/el cobro es de quien lleva el tramo|sin repartidor/.test((await falla(`update leg_charges set status = 'captured' where id = $1::bigint`, [cq])) ?? ''), 'ni se cobra un tramo que nadie lleva');
    ok((await asignar(q.leg, R2.d)).ok, 'control: Raúl lo toma');
    ok(/el cobro es de quien lleva el tramo/.test((await falla(`update leg_charges set driver_user = $2::uuid where id = $1::bigint`, [cq, R1.u])) ?? ''), 'a nombre de Rita, ahora que lo lleva Raúl: no');
    const cobra = await falla(`update leg_charges set driver_user = $2::uuid, status = 'captured', captured_at = now() where id = $1::bigint`, [cq, R2.u]);
    ok(!cobra, `control: se cobra a nombre de Raúl, que lo lleva${cobra ? ` («${corto(cobra)}»)` : ''}`);
    const yaCobrado = await D.soltarTramo(R2.u, q.leg, 'Ya no puedo');
    ok(!yaCobrado.ok && /ya se cobró/.test(yaCobrado.msg.es) && /already charged/.test(yaCobrado.msg.en) && await estado(q.leg) === 'accepted', `soltar un tramo ya cobrado: no («${msg(yaCobrado)}»)`);
    ok(!(await D.reasignarTramo(STAFF, q.leg, 'Cambio de repartidor', R1.d)).ok && await estado(q.leg) === 'accepted', 'ni el equipo lo reasigna (eso es de soporte)');
    ok(/ya se cobró/.test((await falla(`select (tramo_mover($1::bigint, 'searching', null, 'system', null, 'Prueba', null, null, null)).id`, [q.leg])) ?? ''), 'en la base tampoco');

    console.log('\nA14. Quien ya no puede repartir suelta sus tramos (quitar del equipo, suspender, banear y la red del barrido)');
    const uF2 = await usuario('Fabio');
    await suelta(`insert into driver_profiles (user_id, city_id, display_name, vehicle_make, vehicle_model, vehicle_color, online) values ($1, 'hzl', 'Fabio Prueba', 'Toyota', 'Corolla', 'Gris', true)`, [uF2]);
    const dF2 = (await v1(`insert into delivery_drivers (business_id, user_id, display_name, status, accepted_at, online) values ($1, $2, 'Fabio Prueba', 'active', now(), true) returning id::text`, [NEG, uF2])).id;
    const eq = await nuevo(negocio, { tipo: 'deliver', paga: 'business' }); const [eq1] = await tramos(eq.id);
    await abrir(eq.id, eq1.id);
    ok((await asignar(eq1.id, dF2)).ok, 'control: Fabio, del equipo del negocio, lleva un Envío');
    // Lo que hace quitarRepartidor (lib/repartidor.ts) con su fila.
    await suelta(`update delivery_drivers set status = 'removed', removed_at = now(), removed_reason = 'Prueba', online = false, invite_code = null where id = $1::bigint`, [dF2]);
    const fq = await v1(`select l.status, l.driver_id::text as d, o.driver_id::text as od from delivery_legs l join operations o on o.id = l.operation_id where l.id = $1::bigint`, [eq1.id]);
    ok(fq.status === 'searching' && fq.d === null && fq.od === null, `el negocio lo quita del equipo: el Envío vuelve a buscar, sin él (${fq.status})`);
    const R3 = await nuevoRep('Sara', P.norte), s3 = await conMandao();
    ok((await asignar(s3.leg, R3.d)).ok && await enElLugar(R3.u, s3.leg, 'pickup') && (await E.moverTramo(rep(R3.u), s3.leg, 'at_pickup')).ok, 'control: Sara va a recoger un Mandao');
    await suelta(`insert into driver_sanctions (user_id, city_id, kind, until, reason, by_user) values ($1, 'hzl', 'suspension', now() + interval '1 day', 'Prueba', $2)`, [R3.u, STAFF.userId]);
    ok(await estado(s3.leg) === 'searching', 'To\'Latino la suspende: el Mandao vuelve a buscar (sin ella)');
    const R4 = await nuevoRep('Tito', P.centro), b4 = await conMandao();
    await asignar(b4.leg, R4.d); await enElLugar(R4.u, b4.leg, 'pickup'); await E.moverTramo(rep(R4.u), b4.leg, 'at_pickup');
    await E.pruebaTramo(R4.u, b4.leg, 'recogida', await foto(R4.u, { leg: b4.leg }));
    ok((await E.moverTramo(rep(R4.u), b4.leg, 'picked_up', { bolsa: { revisados: 1, total: 1 } })).ok, 'control: Tito ya recogió otro');
    await suelta(`insert into driver_sanctions (user_id, city_id, kind, reason, by_user) values ($1, 'hzl', 'baneo', 'Prueba', $2)`, [R4.u, STAFF.userId]);
    const incid = async () => (await v1(`select count(*)::int as n from delivery_incidents where operation_id = $1::bigint and status = 'open' and driver_user = $2::uuid`, [b4.op, R4.u])).n;
    ok(await estado(b4.leg) === 'picked_up' && await incid() === 1, 'lo banean con el paquete en la mano: el tramo no se suelta solo; queda una incidencia abierta para soporte');
    const sigue = await E.moverTramo(rep(R4.u), b4.leg, 'at_dropoff');
    ok(!sigue.ok && /soporte/.test(sigue.msg.es) && /support/.test(sigue.msg.en) && await estado(b4.leg) === 'picked_up', `y él ya no lo mueve («${msg(sigue)}»)`);
    ok(/ya no puedes mover este viaje/.test((await falla(`select (tramo_mover($1::bigint, 'at_dropoff', $2::uuid, 'driver')).id`, [b4.leg, R4.u])) ?? ''), 'en la base tampoco');
    await D.barrerDespacho();
    ok(await incid() === 1, 'la red del barrido no abre otra incidencia por lo mismo');
    const R5 = await nuevoRep('Vera', P.sur), w5 = await conMandao();
    ok((await asignar(w5.leg, R5.d)).ok, 'control: Vera toma otro');
    await atrasar(`update delivery_drivers set status = 'removed' where id = $1::bigint`, [R5.d]);   // por un camino que no pasa por los triggers (datos viejos)
    ok(await estado(w5.leg) === 'accepted', 'control: sin los triggers, el tramo quedó con una fila que ya no está activa');
    await D.barrerDespacho();
    const ws = await v1(`select status, driver_id from delivery_legs where id = $1::bigint`, [w5.leg]);
    ok(['searching', 'offered'].includes(ws.status) && ws.driver_id === null, `la red del barrido lo suelta (despacho_sin_dueno) y vuelve a buscar (${ws.status})`);

    console.log('\nA15. El equipo no actúa sobre lo suyo: darse un tramo, uno que pidió su persona o el de un negocio suyo');
    const adm = { userId: STAFF.userId, papel: 'admin', staff: STAFF.staff };
    const yo = await nuevoRep('Ada', P.centro, STAFF.userId), t5 = await conMandao();
    const darse = await D.reasignarTramo(STAFF, t5.leg, 'Me lo llevo yo', yo.d);
    ok(!darse.ok && /tu cuenta/.test(darse.msg.es) && /Your account/.test(darse.msg.en) && await estado(t5.leg) === 'searching', `darse un tramo a sí misma: «${msg(darse)}»`);
    const R6 = await nuevoRep('Iván', P.norte);
    const suyo = await nuevo({ userId: STAFF.userId }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
    const [suyo1] = await tramos(suyo.id); await abrirConDinero(suyo.id, suyo1.id);
    const pidio = await D.reasignarTramo(STAFF, suyo1.id, 'Lo lleva otro', R6.d);
    ok(!pidio.ok && /tu cuenta/.test(pidio.msg.es) && await estado(suyo1.id) === 'searching', `reasignar un Mandao que pidió su persona: «${msg(pidio)}»`);
    const cancela = await E.moverTramo(adm, suyo1.id, 'cancelled', { nota: 'Prueba del equipo' });
    ok(!cancela.ok && /tu cuenta/.test(cancela.msg.es) && await estado(suyo1.id) === 'searching', `ni cancelarlo como equipo: «${msg(cancela)}»`);
    ok(!(await E.modoTramo(adm, suyo1.id, 'door', 'Prueba del equipo')).ok, 'ni cambiar su forma de entrega');
    const ajeno = await conMandao();
    ok((await D.reasignarTramo(STAFF, ajeno.leg, 'Lo lleva Iván', R6.d)).ok, 'control: uno que no es suyo, sí');
    const en = await nuevo(negocio, { tipo: 'deliver', paga: 'business' }); const [en1] = await tramos(en.id);
    await abrir(en.id, en1.id);
    await suelta(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ($1, $2, 'staff', 'Ada Prueba', '{hoy}', 'active')`, [NEG, STAFF.userId]);
    const deSuNeg = await D.reasignarTramo(STAFF, en1.id, 'Lo lleva otro', fijo);
    ok(!deSuNeg.ok && /negocio tuyo/.test(deSuNeg.msg.es) && /business of yours/.test(deSuNeg.msg.en), `con panel en el negocio del Envío: «${msg(deSuNeg)}»`);
    const cancN = await E.moverTramo(adm, en1.id, 'cancelled', { nota: 'Prueba del equipo' });
    ok(!cancN.ok && /negocio tuyo/.test(cancN.msg.es) && await estado(en1.id) === 'searching', `ni lo cancela como equipo: «${msg(cancN)}»`);
    await suelta(`update business_members set status = 'removed', removed_reason = 'left', removed_at = now() where business_id = $1 and user_id = $2`, [NEG, STAFF.userId]);

    console.log('\nA16. Aceptar mira el reloj de la base; cada paso del barrido por su cuenta; lo programado con su índice');
    const R7 = await nuevoRep('Kiko', P.sur), k = await conMandao();
    const ofk = (await v1(`select despacho_ofrecer($1::bigint, 'uno', array[$2::bigint])::text as id`, [k.leg, R7.d])).id;
    // Vence un segundo después del COMIENZO de la transacción (que empezó hace rato): con now() seguiría viva; con el reloj de la base, ya venció.
    await atrasar(`update delivery_offers set expires_at = now() + interval '1 second' where id = $1::bigint`, [ofk]);
    const kv = await D.aceptarTramo(R7.u, ofk);
    ok(!kv.ok && /venció/.test(kv.msg.es) && await estado(k.leg) === 'offered', `vencida por el reloj aunque now() de la transacción diga que no: «${msg(kv)}»`);
    const kx = await conMandao();
    const ofx = (await v1(`select despacho_ofrecer($1::bigint, 'uno', array[$2::bigint])::text as id`, [kx.leg, R7.d])).id;
    await vencerYa(ofx);
    const def = (await v1(`select pg_get_functiondef('despacho_programados()'::regprocedure) as d`)).d;
    await suelta(`${def.slice(0, def.search(/\n\s*AS \$/)).replace(/LANGUAGE \w+/i, 'LANGUAGE plpgsql')}\nAS $f$ begin raise exception 'prueba: el paso de lo programado se cae'; end $f$`);
    let cae = null;
    try { await D.barrerDespacho(); } catch (e2) { cae = String(e2?.message ?? e2); } finally { await suelta(def); }
    ok(/programados/.test(cae ?? '') && (await v1(`select status from delivery_offers where id = $1::bigint`, [ofx])).status === 'expired',
      `un paso que se cae no detiene a los demás: la oferta vencida se cerró igual y el barrido sale fallido con su resumen («${String(cae ?? 'no cayó').slice(0, 70)}»)`);
    ok(!(await falla(`select count(*) from despacho_programados()`)), 'control: lo programado, restaurado');
    const ix = (await v1(`select indexdef from pg_indexes where indexname = 'delivery_legs_programados'`))?.indexdef ?? '';
    ok(/WHERE .*status = 'scheduled'/.test(ix), `lo programado se busca por su índice parcial (${ix.replace(/^.* USING /, '')})`);
  } catch (e) {
    ok(false, `la prueba se cortó: ${e?.stack ?? e}${e?.where ? `\n    dónde (la base): ${e.where}` : ''}`);
  } finally {
    if (X) await X.cerrar();
  }
}

// ── A2. A la vez, de verdad: 50 aceptan la misma oferta (datos de prueba guardados, interruptor encendido un momento y devuelto como estaba) ──
async function aLaVez() {
  if (SOLO_TEXTOS || !ENT.DBURL) return;
  const { Client } = require(path.join(R, 'apps/web/node_modules/pg'));
  const { montar, lugar } = require('../lib/envios-prueba.cjs');
  const tel = require('../lib/telefono-libre.cjs');
  const { randomUUID } = require('crypto');
  const S = new Client({ connectionString: ENT.DBURL });
  await S.connect();
  const otros = [];
  let flags = null, leg = null, quien = null, filas = [];
  const N = 50;
  try {
    console.log(`\nA2. A la vez, de verdad: ${N} repartidores aceptan la misma oferta en el mismo instante`);
    const v1 = async (q, p = []) => (await S.query(q, p)).rows[0];
    flags = (await S.query(`select key, enabled, scope from feature_flags where key = 'reparto.envios'`)).rows;
    await S.query(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.envios'`);
    const NEG = (await v1(`select b.id from businesses b where b.city_id = 'hzl' and b.geo is not null and not exists (select 1 from delivery_drivers d where d.business_id = b.id and d.status = 'active') order by b.id desc limit 1`)).id;
    const usuario = async (n) => (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id::text`, [await tel.telNuevo((q, p) => v1(q, p)), n])).id;
    quien = await usuario('Dueña');
    for (let i = 0; i < N; i++) {
      const u = await usuario(`Rep${i}`);
      await S.query(`insert into driver_profiles (user_id, city_id, display_name, vehicle_make, vehicle_model, vehicle_color, online, last_geom) values ($1, 'hzl', $2, 'Toyota', 'Corolla', 'Gris', true, st_setsrid(st_makepoint(-75.975, 40.958), 4326)::geography)`, [u, `Rep ${i} Prueba`]);
      const d = (await v1(`insert into delivery_drivers (business_id, user_id, display_name, status, accepted_at, online) values ($1, $2, $3, 'active', now(), true) returning id::text`, [NEG, u, `Rep ${i} Prueba`])).id;
      filas.push({ u, d });
    }
    const B = { db: () => S, tx: async (f) => { await S.query('begin'); try { const r = await f(S); await S.query('commit'); return r; } catch (e) { await S.query('rollback'); throw e; } } };
    const { E } = montar(B);
    const lista = (await v1(`select id::text from shipment_prohibited_lists order by shipment_prohibited_lists.id desc limit 1`)).id;
    const env = await E.crearEnvio({ userId: quien, negocio: NEG }, { tipo: 'deliver', paga: 'business', que: 'Llaves de la casa', categoria: 'llaves', tamano: 'envelope', valorCents: 0, cuando: 'asap',
      direccionLaPone: 'requester', acepto: true, lista, otra: { nombre: 'Rosa Gómez', telefono: '(570) 555-0199', lugar: lugar({ lat: 40.975, lng: -75.985 }) }, clave: randomUUID() });
    if (!env.ok) throw new Error(`crear el envío: ${env.msg.es}`);
    leg = (await v1(`select id::text from delivery_legs where operation_id = $1::bigint and seq = 1`, [env.id])).id;
    const c = await E.cotizarTramos(env.id); if (!c.ok) throw new Error(`cotizar: ${c.msg.es}`);
    const s = await E.moverTramo({ userId: null, papel: 'system' }, leg, 'searching'); if (!s.ok) throw new Error(`buscar: ${s.msg.es}`);
    ok((await v1(`select despacho_fase($1::bigint) as f`, [leg])).f === 'fijo' && (await v1(`select count(*)::int as n from despacho_candidatos($1::bigint, 'fijo')`, [leg])).n === N, `fase del equipo con sus ${N} en línea`);
    const of = (await v1(`select despacho_ofrecer($1::bigint, 'fijo', $2::bigint[])::text as id`, [leg, filas.map((x) => x.d)])).id;
    for (let i = 0; i < N; i++) { const k = new Client({ connectionString: ENT.DBURL }); await k.connect(); otros.push(k); }
    await Promise.all(otros.map((k) => k.query('select 1')));
    const res = await Promise.allSettled(otros.map((k, i) => k.query(`select despacho_aceptar($1::bigint, $2::uuid)::text as t`, [of, filas[i].u])));
    const ganan = res.map((r, i) => (r.status === 'fulfilled' ? i : -1)).filter((i) => i >= 0);
    const pierden = res.filter((r) => r.status === 'rejected').map((r) => String(r.reason?.message ?? r.reason));
    ok(ganan.length === 1, `gana UNO (${ganan.length} de ${N})`);
    ok(pierden.length === N - 1 && pierden.every((m) => /ya la tomó otro repartidor|ese pedido ya no está/.test(m)), `los otros ${pierden.length} oyen «ya la tomó otro» (${[...new Set(pierden.map((m) => m.replace(/^.*despacho: /, '')))].join(' / ')})`);
    const w = filas[ganan[0]] ?? { d: null };
    const t = await v1(`select l.status, l.driver_id::text as d, o.driver_id::text as od from delivery_legs l join operations o on o.id = l.operation_id where l.id = $1::bigint`, [leg]);
    ok(t.status === 'accepted' && t.d === w.d && t.od === w.d, 'el tramo y la operación son del que ganó');
    const cuenta = (await S.query(`select outcome, count(*)::int as n from delivery_offer_targets where offer_id = $1::bigint group by outcome`, [of])).rows;
    const por = Object.fromEntries(cuenta.map((x) => [x.outcome, x.n]));
    ok(por.accepted === 1 && por.lost === N - 1, `destinatarios: 1 «accepted» y ${por.lost} «lost»`);
    ok((await v1(`select count(*)::int as n from delivery_offers where search_id = (select search_id from delivery_offers where id = $1::bigint) and status = 'accepted'`, [of])).n === 1, 'una sola oferta aceptada en la búsqueda');
  } catch (e) {
    ok(false, `la parte a la vez se cortó: ${e?.stack ?? e}`);
  } finally {
    // Nada se borra: el envío se cancela, los repartidores de prueba se dan de baja y desconectan, y el interruptor vuelve a como estaba.
    try { if (leg) await S.query(`select (tramo_mover($1::bigint, 'cancelled', $2::uuid, 'business', null, 'Prueba terminada')).id`, [leg, quien]); } catch { /* ya terminado */ }
    try { if (filas.length) { await S.query(`update driver_profiles set online = false where user_id = any($1::uuid[])`, [filas.map((x) => x.u)]); await S.query(`update delivery_drivers set status = 'removed', online = false where id = any($1::bigint[])`, [filas.map((x) => x.d)]); } } catch (e) { ok(false, `no se dieron de baja los repartidores de prueba: ${e.message}`); }
    for (const f of flags ?? []) await S.query(`update feature_flags set enabled = $2, scope = $3 where key = $1`, [f.key, f.enabled, f.scope]).catch(() => {});
    for (const k of otros) await k.end().catch(() => {});
    await S.end().catch(() => {});
  }
}

// ── B. Cada guardián caza su defecto ──
// 9w-12 · leg_charges_dueno la redefine 0278 (sin el atajo del tramo que no existe): sus casos la buscan donde está la última.
const DU = require('../lib/ultima-fn.cjs').archivoUltimaFn('leg_charges_dueno');
const LCA = require('../lib/ultima-fn.cjs').archivoUltimaFn('leg_charges_antes');   // 9w-12i2: la 0291 la vuelve a definir
const MIG = 'packages/db/migrations/0271_despacho_tramos.sql', OF = 'apps/web/lib/repartidor-ofertas.ts', LE = 'apps/web/lib/reparto-envios.ts';
const ANCLA = 'type AvisoRep = { uid: string; vars: Record<string, string> };';
const extra = (q) => `${ANCLA}\nexport const sembrado = () => \`${q}\`;`;
// 9w-12b · aceptar, rechazar, vencer y candidatos los define hoy 0280 (los candados en orden, los topes, los índices): sus casos siembran ahí.
const M80 = 'packages/db/migrations/0280_despacho_escala.sql';
// 9w-12h1 · despacho_candidatos y despacho_aceptar los redefine 0288 (quien pide no lleva lo suyo): sus casos siembran en la última definición.
const CAND = require('../lib/ultima-fn.cjs').archivoUltimaFn('despacho_candidatos'), ACP = require('../lib/ultima-fn.cjs').archivoUltimaFn('despacho_aceptar');
// Seguridad · S-02 (0466) · driver_puede_recibir_indep la redefine 0466 (exige quién pide al empezar; la lógica, la de 0271): sus casos siembran ahí.
const PRI = require('../lib/ultima-fn.cjs').archivoUltimaFn('driver_puede_recibir_indep');
const TRAMO_CAND = '  select * into l from delivery_legs where id = tramo for update;\n';
const SEC6 = '-- ════════════════════ (6) La posición del conectado ════════════════════';
const ACEPTA = "where id = p_offer for update;\n  if f.id is null or f.leg_id is null then raise exception 'despacho: esa oferta no existe'; end if;\n  -- La que esta";
const RECH = "  update delivery_offer_targets set outcome = 'declined', reason";
const PUNTO = '  update driver_profiles set last_geom = st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography, last_point_at = now() where user_id = u and online;\n';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  ['tramoUnSoloDueno', 'sin el candado por persona', ACP, "  perform pg_advisory_xact_lock(hashtextextended('despacho:' || p_user::text, 0));\n", '', true],
  ['tramoUnSoloDueno', 'la oferta sin FOR UPDATE (dos ganan a la vez)', ACP, ACEPTA, ACEPTA.replace(' for update;', ';'), true],
  ['tramoUnSoloDueno', 'sin «una aceptada por búsqueda»', MIG, "create unique index if not exists delivery_offers_un_dueno on delivery_offers (search_id) where status = 'accepted' and search_id is not null;\n", '', true],
  ['tramoUnSoloDueno', 'el trigger que exige la oferta, fuera', MIG, 'create trigger delivery_legs_dueno before update of status on delivery_legs for each row execute function delivery_legs_dueno();', '', true],
  ['tramoUnSoloDueno', 'el sistema vuelve a aceptar por moverTramo', LE, 'system: ["searching", "no_driver", "scheduled", "cancelled"],', 'system: ["searching", "accepted", "no_driver", "scheduled", "cancelled"],', true],
  ['tramoUnSoloDueno', 'el código enciende la marca de aceptar', OF, ANCLA, extra("select set_config('tl.despacho_aceptar', '1', true)"), true],
  ['tramoUnSoloDueno', 'control: un comentario que nombra la marca', OF, ANCLA, `${ANCLA}\n// set_config('tl.despacho_aceptar', '1') solo en la base`, false],
  ['ofertaVenceEnServidor', 'el vencimiento lo manda quien llama', MIG, "p_role text default 'system', p_reason text default null) returns bigint", "p_role text default 'system', p_reason text default null, p_vence timestamptz default null) returns bigint", true],
  ['ofertaVenceEnServidor', 'aceptar sin mirar la hora', ACP, "  if f.expires_at <= clock_timestamp() then raise exception 'despacho: la oferta venció'; end if;\n", '', true],
  // Revisión de 9w-4 · El reloj de la base (no el comienzo de la transacción) y después de los candados.
  ['ofertaVenceEnServidor', 'aceptar con la hora del comienzo de la transacción', ACP, "  if f.expires_at <= clock_timestamp() then raise exception", "  if f.expires_at <= now() then raise exception", true],
  ['ofertaVenceEnServidor', 'aceptar mira la hora antes de los candados', ACP, "  if f.expires_at <= clock_timestamp() then raise exception 'despacho: la oferta venció'; end if;\n", '', true, TRAMO_CAND, `  if f.expires_at <= clock_timestamp() then raise exception 'despacho: la oferta venció'; end if;\n${TRAMO_CAND}`],
  ['ofertaVenceEnServidor', 'la oferta nace con la hora del comienzo de la transacción', MIG, 'ahora timestamptz := clock_timestamp();', 'ahora timestamptz := now();', true],
  ['ofertaVenceEnServidor', 'el barrido sin despacho', 'apps/web/lib/barrido.ts', '["despacho", async () => (await import("./repartidor-ofertas")).barrerDespacho()],', '', true],
  ['ofertaVenceEnServidor', 'aceptar con la hora del teléfono', OF, 'o: { encolado?: boolean } = {}): Promise<Bien<{ tramo: string }>>', 'o: { encolado?: boolean; hora?: string } = {}): Promise<Bien<{ tramo: string }>>', true],
  ['ofertaVenceEnServidor', 'un «aceptar» encolado acepta', OF, '  if (o.encolado) return nd(', '  if (false && o.encolado) return nd(', true],
  ['ofertaVenceEnServidor', 'el código cierra ofertas con la marca', OF, ANCLA, extra("select set_config('tl.despacho', '1', true)"), true],
  ['ofertaVenceEnServidor', 'control: «Mis ofertas» con otro desempate', OF, 'order by o.expires_at limit 10', 'order by o.expires_at, o.id limit 10', false],
  ['independienteConPapeles', 'sin la cuenta de cobro', PRI, "     and exists (select 1 from driver_stripe_accounts a where a.user_id = u and a.status = 'enabled' and a.payouts_enabled and not a.payouts_paused)\n", '', true],
  ['independienteConPapeles', 'sin el hueco de 9w-5', PRI, '     and driver_indep_requisitos(u)            -- ← 9w-5: documentos vigentes y antecedentes\n', '', true],
  ['independienteConPapeles', 'un «or» que abre la puerta', PRI, '     and repartidor_sancionado(u) is null\n     and driver_indep_requisitos', '     and repartidor_sancionado(u) is null or true\n     and driver_indep_requisitos', true],
  ['independienteConPapeles', 'candidatos sin papeles (la rama directa)', CAND, '       and driver_puede_recibir_indep(p.user_id)\n       and not despacho_es_suyo(l.id, p.user_id)),\n  todos as', '       and not despacho_es_suyo(l.id, p.user_id)),\n  todos as', true],
  // 9w-12b · Cada rama de candidatos con su índice: la de los cercanos también.
  ['independienteConPapeles', 'candidatos sin papeles (la rama de los cercanos)', CAND, '           and driver_puede_recibir_indep(p.user_id)\n           and not despacho_es_suyo(l.id, p.user_id)\n         order by p.last_geom <-> l.pickup', '           and not despacho_es_suyo(l.id, p.user_id)\n         order by p.last_geom <-> l.pickup', true],
  ['independienteConPapeles', 'aceptar sin volver a mirar los papeles', ACP, "  if d.kind = 'independent' and not driver_puede_recibir_indep(p_user) then raise exception 'despacho: tus papeles no están al día'; end if;\n", '', true],
  ['independienteConPapeles', 'el servidor decide papeles por su cuenta', OF, ANCLA, extra("select 1 from driver_profiles where indep_status = 'active'"), true],
  ['independienteConPapeles', 'control: un comentario sobre los papeles', PRI, '-- ← 9w-5: documentos vigentes y antecedentes', '-- ← 9w-5: documentos vigentes y antecedentes (o el seguro)', false],
  ['sinFlotaExterna', 'el plan B a una flota de afuera', MIG, "check (fallback in ('independent', 'wait'));", "check (fallback in ('independent', 'wait', 'uber_direct'));", true],
  ['sinFlotaExterna', 'una audiencia externa', MIG, "and (audience is null or audience in ('fixed', 'independent'))", "and (audience is null or audience in ('fixed', 'independent', 'external'))", true],
  ['sinFlotaExterna', 'el servidor pasa el tramo a Uber', OF, ANCLA, extra('uber direct: crear la entrega'), true],
  ['sinFlotaExterna', 'el despacho llama por la red', OF, ANCLA, `${ANCLA}\nexport const sembrado = () => fetch("https://api.ejemplo.com/flota");`, true],
  ['sinFlotaExterna', 'control: Uber Eats del negocio', OF, ANCLA, extra('uber_eats'), false],
  // 9dd-3 · DoorDash Drive es el respaldo del repartidor del negocio: el despacho llega a él SOLO por (await import("./drive-despacho")).driveVivo/respaldoDrive.
  ['sinFlotaExterna', 'el despacho importa Drive arriba', OF, ANCLA, `${ANCLA}\nimport { mandarDrive } from "./drive-despacho";\nexport const sembrado = mandarDrive;`, true],
  ['sinFlotaExterna', 'el despacho manda a Drive por su cuenta', OF, '(await import("./drive-despacho")).driveVivo(c, o.id, true)', '(await import("./drive-despacho")).mandarDrive(o.id, "a_mano")', true],
  ['sinFlotaExterna', 'el despacho escribe una entrega de Drive', OF, ANCLA, extra("update drive_deliveries set status = 'cancelled'"), true],
  ['sinFlotaExterna', 'una función del despacho nombra Drive', MIG, "  select flag_en_ciudad('reparto.independientes', l.city_id)\n", "  select flag_en_ciudad('reparto.independientes', l.city_id) and not exists (select 1 from drive_deliveries)\n", true],
  ['sinFlotaExterna', 'Envíos nombra Drive', LE, 'import ', 'export const sembradoDrive = "drive_deliveries";\nimport ', true],
  ['sinFlotaExterna', 'el despacho de Drive toca los tramos', 'apps/web/lib/drive-despacho.ts', 'export async function driveVivo(', 'export const sembradoTramo = () => `select 1 from delivery_legs`;\nexport async function driveVivo(', true],
  ['sinFlotaExterna', 'control: el despacho pregunta si hay Drive vivo', OF, ANCLA, `${ANCLA}\nexport const sembrado = async (c: never) => (await import("./drive-despacho")).driveVivo(c, "1");`, false],
  ['posicionSinHistorial', 'el punto deja historial', MIG, PUNTO, `${PUNTO}  insert into driver_points (user_id, geom) values (u, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography);\n`, true],
  ['posicionSinHistorial', 'una tabla de puntos del repartidor', MIG, SEC6, `create table if not exists driver_locations (\n  user_id uuid,\n  geom geography(point, 4326)\n);\n${SEC6}`, true],
  ['posicionSinHistorial', 'el punto se guarda sin estar en línea', MIG, PUNTO, PUNTO.replace(' and online;', ';'), true],
  ['posicionSinHistorial', 'miPunto escribe a mano', OF, '`select repartidor_punto($1::uuid, $2, $3) as ok`', '`update driver_profiles set last_point_at = now() where user_id = $1::uuid and $2::float8 is not null and $3::float8 is not null returning true as ok`', true],
  ['posicionSinHistorial', 'control: una tabla de repartidores sin puntos', MIG, SEC6, `create table if not exists driver_notas_prueba (\n  user_id uuid,\n  nota text\n);\n${SEC6}`, false],
  ['rechazarNoSanciona', 'rechazar baja en la fila', M80, RECH, `  update driver_profiles set last_offer_at = now() where user_id = p_user;\n${RECH}`, true],
  ['rechazarNoSanciona', 'rechazar desconecta', M80, RECH, `  update driver_profiles set online = false where user_id = p_user;\n${RECH}`, true],
  ['rechazarNoSanciona', 'vencer cuenta los rechazos', M80, "count(*) filter (where z.outcome = 'expired')", "count(*) filter (where z.outcome in ('expired', 'declined'))", true],
  ['rechazarNoSanciona', 'una sanción por rechazos', MIG, SEC6, `create or replace function sancion_por_rechazos(u uuid) returns integer language sql stable as $$ select count(*)::int from delivery_offer_targets t where t.user_id = u and t.outcome = 'declined' $$;\n${SEC6}`, true],
  ['rechazarNoSanciona', 'el servidor desconecta al rechazar', OF, '  if (r.vuelve) await siguiente(', '  await db().query(`update driver_profiles set online = false where user_id = $1::uuid`, [userId]);\n  if (r.vuelve) await siguiente(', true],
  ['rechazarNoSanciona', 'la racha cuenta lo de antes de conectarse (revisión de 9w-4)', M80, "\n                and t2.created_at >= coalesce((select p.online_at from driver_profiles p where p.user_id = u), '-infinity')", '', true],
  // Revisión de 9w-4 (A2) · El cobro es de quien lleva el tramo.
  ['cobroAtadoAlDueno', 'sin el trigger del dueño del cobro', MIG, 'create trigger leg_charges_dueno before update on leg_charges for each row execute function leg_charges_dueno();', '', true],
  ['cobroAtadoAlDueno', 'el dueño se mira solo al cobrar (no al escribir el repartidor)', DU, '(new.driver_user is not null and new.driver_user is distinct from old.driver_user) or (new.status', '(new.status', true],
  ['cobroAtadoAlDueno', 'soltar lo ya cobrado', MIG, "c.kind in ('leg', 'return', 'cancel') and c.status in ('captured', 'partially_refunded', 'refunded')) then", "c.kind in ('leg', 'return', 'cancel') and false) then", true],
  ['cobroAtadoAlDueno', 'el atajo del tramo que no existe, otra vez (9w-12)', DU, "if l.id is null then raise exception 'leg_charges: el tramo % no existe', new.leg_id; end if;", 'if l.id is null then return new; end if;', true],
  ['cobroAtadoAlDueno', 'vaciar el repartidor de lo ya cobrado', LCA, "new.driver_user is null and old.status = 'held' and new.status = 'held' and current_setting", "new.driver_user is null and current_setting", true],
  ['cobroAtadoAlDueno', 'el código deja un cobro sin repartidor', OF, ANCLA, extra("select set_config('tl.cobro_sin_dueno', '1', true)"), true],
  ['cobroAtadoAlDueno', 'control: un comentario que nombra la marca', OF, ANCLA, `${ANCLA}\n// tl.cobro_sin_dueno la enciende solo la base al soltar`, false],
  // Revisión de 9w-4 (A3) · Quien ya no puede repartir suelta sus tramos.
  ['quienLiberaLiberaTramos', 'la suspensión no suelta los tramos', MIG, 'create trigger driver_sanctions_suelta_tramos after insert on driver_sanctions for each row', 'create trigger driver_sanctions_suelta_tramos after insert on driver_sanctions_x for each row', true],
  ['quienLiberaLiberaTramos', 'solo la fila quitada suelta (no la pausada ni la que se sale)', MIG, "when (old.status = 'active' and new.status <> 'active') execute function delivery_drivers_suelta_tramos();", "when (old.status = 'active' and new.status = 'removed') execute function delivery_drivers_suelta_tramos();", true],
  ['quienLiberaLiberaTramos', 'lo ya recogido vuelve a buscar (el paquete en el aire)', MIG, "    if l.status in ('accepted', 'at_pickup') then\n      perform tramo_mover(l.id, 'searching'", "    if l.status in ('accepted', 'at_pickup', 'picked_up') then\n      perform tramo_mover(l.id, 'searching'", true],
  ['quienLiberaLiberaTramos', 'el sancionado sigue moviendo su tramo', MIG, "if d.status is distinct from 'active' or repartidor_sancionado(d.user_id) is not null then raise exception 'despacho: ya no puedes", "if d.status is distinct from 'active' then raise exception 'despacho: ya no puedes", true],
  ['quienLiberaLiberaTramos', 'el barrido sin la red', OF, '  const H = (await B.uno("sinDueno", async () => (await db().query<{ leg: string }>(`select leg_id::text as leg from despacho_sin_dueno()`)).rows)) ?? [];', '  const H: { leg: string }[] = [];', true],
  ['quienLiberaLiberaTramos', 'quitar del equipo sin dejar la fila inactiva', 'apps/web/lib/repartidor.ts', "update delivery_drivers set status = 'removed', removed_at = now(), removed_reason = $3,", 'update delivery_drivers set removed_at = now(), removed_reason = $3,', true],
  ['quienLiberaLiberaTramos', 'otra función que libera los pedidos de un repartidor', OF, ANCLA, `${ANCLA}\nexport async function soltarPedidosDe(id: string) { await db().query(\`update operations set driver_id = null where driver_id = $1::bigint and status = 'confirmed'\`, [id]); }`, true],
  ['quienLiberaLiberaTramos', 'control: liberar UN pedido por su id', OF, ANCLA, `${ANCLA}\nexport async function soltarPedido(id: string) { await db().query(\`update operations set driver_id = null where id = $1::bigint\`, [id]); }`, false],
  // CI 47337047441 (parte 1/8) · Quién está en línea lo pone la prueba.
  ['repartidoresEnLineaDeLaPrueba', 'preparar sin apagar a los fijos de otra prueba', 'pruebas/lib/envios-prueba.cjs', "  await suelta(`update delivery_drivers set online = false where online and (business_id in ($1, $2) or city_id = 'hzl')`, [NEG, OTRO_NEG]);\n", '', true],
  ['repartidoresEnLineaDeLaPrueba', 'preparar sin apagar los perfiles conectados', 'pruebas/lib/envios-prueba.cjs', "  await suelta(`update driver_profiles set online = false where online and city_id = 'hzl'`);\n", '', true],
  ['repartidoresEnLineaDeLaPrueba', 'una prueba que deja elegir al despacho con su propia base', 'pruebas/e2e/dsp9w4.cjs', '    X = await preparar();', '    X = await require(\'../lib/otra-base.cjs\').base();', true],
  ['repartidoresEnLineaDeLaPrueba', 'control: el comentario de preparar, otro', 'pruebas/lib/envios-prueba.cjs', '  // Quién está en línea lo pone la prueba', '  // Quién está en línea lo decide la prueba', false],
  ['rechazarNoSanciona', 'control: el motivo más corto', M80, "nullif(left(btrim(coalesce(p_reason, '')), 120), '')", "nullif(left(btrim(coalesce(p_reason, '')), 100), '')", false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nB. Cada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer, a2, b2] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a) || (a2 && !orig.includes(a2))) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${(orig.includes(a) ? a2 : a).slice(0, 70)}`); continue; }
    // a2/b2: un segundo cambio en el mismo archivo (p. ej. mover una línea: quitarla de su lugar y ponerla en otro).
    const sembrado = orig.replace(a, () => b);
    fs.writeFileSync(ruta, a2 ? sembrado.replace(a2, () => b2) : sembrado);
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}

(async () => {
  await base();
  await aLaVez();
  guardianes();
  const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
  console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
  if (bien !== total || !limpio) process.exit(1);
})();
