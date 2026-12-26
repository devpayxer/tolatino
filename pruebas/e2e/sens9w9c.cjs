// 5 dic (9w-9c; lo sensible del servidor que dejaron las revisiones de 9w-4, 9w-5 y 9w-9) · De punta a punta, con los archivos REALES y todo en
// transacciones que se deshacen al final (la base queda como estaba):
//   1. Un «no» después de escribir ya no deja media operación: rsvRetener (la mesa nueva no cabe → la retención que tenía SIGUE) y la bienvenida (una zona
//      de otra ciudad → la ciudad NO queda guardada ni en account_changes).
//   2. «Retirar la verificación» (retirarAntecedentes + antecedentes_retirar, 0275): solo Confianza › aprobar, de su ciudad, nunca sobre su persona, con
//      motivo y su renglón en la auditoría; antecedentes_cancelar (sin persona) ya solo cancela la invitación que el proveedor no creó, y ese uso interno
//      (pedirAntecedentes con el proveedor caído) sigue funcionando.
//   3. La máscara del motivo de la pausa (rep360 › indep, motivoIndep): «antecedentes» solo lo ve Confianza › ver; los demás leen «en pausa por sus papeles»,
//      igual que la pausa por un documento.
//   4. Con un tramo de verdad (despacho real, pruebas/lib/envios-prueba.cjs): ofertas30 del 360° cuenta la oferta de un tramo (delivery_offer_targets); la
//      oferta sale en «Descargar mis datos» (ofertas_recibidas); y pasado ubic_retener_dias, posicion_indirecta_purgar (0276) vacía el punto de los pasos y la
//      llegada estimada sin tocar nada más ni borrar filas. Los triggers siguen negando lo demás.
// Al revés de los guardianes: pruebas/alreves/alreves9w9c.cjs.
// Uso: node pruebas/e2e/sens9w9c.cjs   (lee la base de pruebas como las demás: pruebas/lib/entorno.cjs)
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const tel = require('../lib/telefono-libre.cjs');
const papeles = require('../lib/papeles-prueba.cjs');
const envios = require('../lib/envios-prueba.cjs');
const MAPA_JSON = require('../../packages/db/mapa-de-datos.json');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now(); let tParte = Date.now();
const parte = (m) => { const s = ((Date.now() - tParte) / 1000).toFixed(1); if (checks) console.log(`  (${s} s)`); tParte = Date.now(); console.log(`\n${m}`); };
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.before === undefined ? null : JSON.stringify(a.before), a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null]);
const adminDe = (B) => cargar('apps/web/lib/repartidor-admin.ts', { './db': B, './admin': { auditar }, './reclamos': cargar('apps/web/lib/reclamos.ts', { './db': B, './visible-publico': cargar('apps/web/lib/visible-publico.ts') }), './reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), './avisos': { avisar: async () => true, avisarNegocio: async () => true } });

(async () => {
  let X = null, Y = null;
  try {
    if (!ENT.DBURL) throw new Error('falta DATABASE_URL');
    X = await papeles.preparar();
    const { B, PAP, suelta, falla, v1, atrasar, ana, bea, rafa, sole, cris } = X;

    parte('1. Un «no» después de escribir deshace lo escrito');
    {
      const RS = cargar('apps/web/lib/reservas.ts', { './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './vista-equipo': { soloLectura: () => false }, './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './punto': cargar('apps/web/lib/punto.ts'), './mesa-garantia': {}, './db': B, './dias-especiales': cargar('apps/web/lib/dias-especiales.ts'), './directorio': { foto: (u) => u }, './config': { cfgSql: (k) => `cfg_int('${k}')` }, './plazo-negocio': { LIMITE_SQL: () => 'null' }, './plazo-txt': cargar('apps/web/lib/plazo-txt.ts') });
      const u = await X.usuario('Mesa');
      // Una retención buena (la primera hora que cabe para 2, mañana o pasado).
      let bien = null;
      for (let i = 1; i <= 3 && !bien; i++) for (let h = 600; h <= 1320 && !bien; h += 30) { const r = await RS.rsvRetener(u, 'sabor-dominicano', i, h, 2, ''); if (r.ok) bien = { ...r, i, h }; }
      ok(!!bien, `rsvRetener guarda una mesa para 2 (${bien ? `día +${bien.i}, ${Math.floor(bien.h / 60)}:${String(bien.h % 60).padStart(2, '0')}` : 'ninguna hora cupo'})`);
      // La nueva no cabe (40 personas, sin áreas para tanto): antes, el «no» confirmaba el delete y la persona se quedaba sin su mesa.
      const r2 = await RS.rsvRetener(u, 'sabor-dominicano', bien.i, bien.h, 40, '');
      const quedan = (await suelta(`select id::text from reservation_holds where user_id = $1 order by reservation_holds.id`, [u])).rows.map((x) => x.id);
      ok(!r2.ok && /acaba de ocupar/.test(r2.msg.es), `la de 40 no cabe: «${r2.ok ? 'ok' : r2.msg.es}»`);
      ok(quedan.length === 1 && quedan[0] === bien.hold, 'y la retención que tenía SIGUE guardada (la misma)');

      const V = cargar('apps/web/lib/vecinos.ts', { './db': B, './avisos-comunidad': {}, './puntos': {}, './monedas': {}, './comunidad-filtro': { revisarTexto: () => null }, './comunidad-comun': {},
        './comunidad': { no: (es, en, campo) => ({ ok: false, msg: { es, en }, campo }) }, './direcciones': {}, './mensajes-vecinos': {} });
      const nueva = (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, is_test) values ($1, now(), 'Nueva', 'Prueba', true) returning id::text`, [await tel.telNuevo((q, p) => v1(q, p))])).id;
      const otraZona = (await v1(`select id from zones where city_id <> 'hzl' order by zones.id limit 1`)).id;
      const b1 = await V.bienvenida(nueva, { paso: 3, ciudad: 'hzl', zona: otraZona });
      const tras = await v1(`select home_city_id as h, (select count(*)::int from account_changes a where a.user_id = $1::uuid) as n from users where id = $1::uuid`, [nueva]);
      ok(!b1.ok && /no es de tu ciudad/.test(b1.msg.es), `bienvenida con una zona de otra ciudad: «${b1.ok ? 'ok' : b1.msg.es}»`);
      ok(tras.h === null && tras.n === 0, 'y la ciudad NO quedó guardada (ni su renglón en account_changes)');
      const zona = (await v1(`select id from zones where city_id = 'hzl' order by zones.id limit 1`)).id;
      const b2 = await V.bienvenida(nueva, { paso: 3, ciudad: 'hzl', zona });
      const tras2 = await v1(`select home_city_id as h, zone_id as z, (select count(*)::int from account_changes a where a.user_id = $1::uuid and a.kind = 'city') as n from users where id = $1::uuid`, [nueva]);
      ok(b2.ok && tras2.h === 'hzl' && tras2.z === zona && tras2.n === 1, 'control: con una zona de su ciudad, la ciudad, la zona y un renglón en account_changes');
    }

    parte('2. Retirar la verificación: Confianza › aprobar, su ciudad, nunca su persona, con motivo y auditoría');
    {
      await X.papelesListos(ana);
      const pa = await X.pedir(ana);
      const id = String(pa.verificacion);
      ok(/persona de Confianza/.test(await falla(`select antecedentes_cancelar($1::bigint)`, [id]) ?? ''), 'antecedentes_cancelar (sin persona) ya no cancela una verificación con su invitación creada');
      const rs = await PAP.retirarAntecedentes(sole, id, 'Prueba: la pidió por error');
      ok(!rs.ok && /permiso/.test(rs.msg.es), `Sole (soporte, sin Confianza › aprobar): «${rs.ok ? 'ok' : rs.msg.es}»`);
      const rc = await PAP.retirarAntecedentes(cris, id, 'Prueba: la pidió por error');
      ok(!rc.ok && /ya no está/.test(rc.msg.es), `Cris (de Allentown) con una de Hazleton: «${rc.ok ? 'ok' : rc.msg.es}» (no se dice que existe)`);
      const rm = await PAP.retirarAntecedentes(rafa, id, ' x ');
      ok(!rm.ok && /por qué/.test(rm.msg.es), `sin motivo: «${rm.ok ? 'ok' : rm.msg.es}»`);
      ok(/persona de Confianza/.test(await falla(`select antecedentes_retirar($1::bigint, $2::uuid)`, [id, sole.id]) ?? ''), 'la base también: antecedentes_retirar con alguien sin Confianza › aprobar se niega');
      ok(/no es de tu ciudad/.test(await falla(`select antecedentes_retirar($1::bigint, $2::uuid)`, [id, cris.id]) ?? ''), 'la base también: de otra ciudad se niega');
      ok(/Confianza/.test(await falla(`select antecedentes_retirar($1::bigint, null)`, [id]) ?? ''), 'la base también: sin persona se niega');
      ok((await X.verif(id)).status === 'invited', 'nada de eso la tocó: sigue invitada');
      // Su propia persona: Dani es del equipo (admin) y repartidora.
      const dani = await X.equipo('Dani', 'admin');
      await suelta(`insert into driver_profiles (user_id, city_id, display_name) values ($1, 'hzl', 'Dani Prueba')`, [dani.id]);
      await X.papelesListos(dani.id);
      const pd = String((await X.pedir(dani.id)).verificacion);
      const rd = await PAP.retirarAntecedentes(dani, pd, 'Prueba: la mía');
      ok(!rd.ok && /es tuya/.test(rd.msg.es), `Dani con la suya: «${rd.ok ? 'ok' : rd.msg.es}»`);
      ok(/nadie retira su propia/.test(await falla(`select antecedentes_retirar($1::bigint, $2::uuid)`, [pd, dani.id]) ?? ''), 'la base también: nunca sobre su persona');
      const antesAud = (await v1(`select count(*)::int as n from audit_entries where action = 'repartidor.antecedentes.retirar'`)).n;
      const r = await PAP.retirarAntecedentes(rafa, id, '  Prueba:   la pidió por error ');
      const a = await v1(`select actor_id::text as actor, target_id as t, city_id as c, reason, before, after from audit_entries where action = 'repartidor.antecedentes.retirar' and actor_id = $1::text order by audit_entries.id desc limit 1`, [rafa.id]);
      ok(r.ok && (await X.verif(id)).status === 'cancelled', 'Rafa (Confianza › aprobar, todas las ciudades) la retira: queda «cancelada»');
      ok(a && a.t === ana && a.c === 'hzl' && a.reason === 'Prueba: la pidió por error' && a.before?.estado === 'invitada' && a.after?.estado === 'retirada'
        && (await v1(`select count(*)::int as n from audit_entries where action = 'repartidor.antecedentes.retirar'`)).n === antesAud + 1, 'con su renglón en la auditoría (quién, a quién, ciudad, antes, después y el motivo limpio)');
      ok(!!(await falla(`update audit_entries set reason = 'otro' where action = 'repartidor.antecedentes.retirar' and actor_id = $1::text`, [rafa.id])), 'la auditoría es solo de inserción');
      const r2 = await PAP.retirarAntecedentes(rafa, id, 'Prueba: otra vez');
      ok(!r2.ok && /ya terminó/.test(r2.msg.es), `otra vez: «${r2.ok ? 'ok' : r2.msg.es}»`);
      // El uso interno: el proveedor no pudo crear la invitación → antecedentes_cancelar la cancela (sin persona).
      const PAP2 = cargar('apps/web/lib/repartidor-papeles.ts', { './db': B, './admin': { auditar }, './medios': X.M, './antecedentes-proveedor': { ...X.P, crearInvitacion: async () => { throw new Error('proveedor caído (prueba)'); } },
        './avisos': { avisar: async () => true } });
      await X.papelesListos(bea);
      const av = await PAP.avisoAntecedentes();
      const cb = await PAP.consentirAntecedentes(bea, av.version);
      const pb = await PAP2.pedirAntecedentes(bea, cb.consentimiento);
      const kb = await v1(`select status, invitation_ref from driver_background_checks where user_id = $1::uuid order by driver_background_checks.id desc limit 1`, [bea]);
      ok(!pb.ok && kb?.status === 'cancelled' && kb.invitation_ref === null, 'control: con el proveedor caído, pedirAntecedentes sigue cancelando la invitación que no se creó');
    }

    parte('3. La máscara del motivo de la pausa: «antecedentes» solo para Confianza › ver');
    {
      const AD = adminDe(B);
      await suelta(`insert into delivery_drivers (kind, user_id, display_name, status) values ('independent', $1, 'Bea Prueba', 'active')`, [bea]);
      const pausa = (m) => atrasar(`update driver_profiles set indep_status = 'paused', indep_status_reason = $2 where user_id = $1::uuid`, [bea, m]);
      await pausa('antecedentes');
      const vr = await AD.rep360(rafa, bea), vs = await AD.rep360(sole, bea);
      ok(vr?.indep?.estado === 'paused' && vr.indep.motivo?.codigo === 'antecedentes', `Rafa (Confianza › ver): «${vr?.indep?.motivo?.texto.es}»`);
      ok(vs?.indep?.motivo?.codigo === 'papeles' && vs.indep.motivo.texto.es === 'En pausa por sus papeles', `Sole (sin Confianza): «${vs?.indep?.motivo?.texto.es}»`);
      ok(!/antecedentes|background/i.test(JSON.stringify(vs)), 'y en todo lo que le llega a Sole no aparece «antecedentes»');
      await pausa('papeles:insurance');
      const ds = await AD.rep360(sole, bea), dr = await AD.rep360(rafa, bea);
      ok(JSON.stringify(ds?.indep) === JSON.stringify(vs?.indep), 'la pausa por un documento le sale IGUAL a Sole (no se deduce cuál fue)');
      ok(dr?.indep?.motivo?.texto.es === 'En pausa por sus papeles: seguro del vehículo', `Rafa ve el documento: «${dr?.indep?.motivo?.texto.es}»`);
      await pausa('pagos');
      ok((await AD.rep360(sole, bea))?.indep?.motivo?.codigo === 'pagos', 'control: lo que no es de Confianza (la cuenta de pagos) lo ve igual Sole');
    }
    await X.cerrar(); X = null;

    parte('4. Con un tramo de verdad: ofertas30, la descarga y el plazo de la posición indirecta');
    Y = await envios.preparar();
    {
      const { D, E, suelta: s, v1: w1, atrasar: atr, retener, nuevo, tramos, lugar, P, pide, indep, uIndep, uOtroRep, admin } = Y;
      const AD = adminDe(Y.B);
      const yo = { id: admin, cities: [], puede: () => true };
      const k0 = (await AD.rep360(yo, uIndep))?.kpi;
      await D.conectar(uOtroRep, false);
      const m = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
      const [m1] = await tramos(m.id);
      await E.cotizarTramos(m.id); await retener(m1.id);
      await D.buscarRepartidor(m1.id);
      const of = await w1(`select id::text from delivery_offers where leg_id = $1::bigint and status = 'open'`, [m1.id]);
      const tg = await w1(`select driver_id::text as d, eta_s from delivery_offer_targets where offer_id = $1::bigint and user_id = $2::uuid`, [of?.id, uIndep]);
      ok(tg?.d === indep && Number.isInteger(tg.eta_s), `la oferta del tramo le llega a Inés (con su llegada estimada: ${tg?.eta_s} s)`);
      const k1 = (await AD.rep360(yo, uIndep))?.kpi;
      ok(k1 && k0 && k1.ofertas30 === k0.ofertas30 + 1, `ofertas30 del 360° cuenta la oferta del tramo (${k0?.ofertas30} → ${k1?.ofertas30})`);
      ok((await D.aceptarTramo(uIndep, of.id)).ok, 'Inés la acepta');
      const k2 = (await AD.rep360(yo, uIndep))?.kpi;
      ok(k2?.ofertas30 === k1.ofertas30 && k2.aceptadas30 === k1.aceptadas30 + 1, `aceptarla no la cuenta dos veces (ofertas30 ${k2?.ofertas30}, aceptadas30 ${k1?.aceptadas30} → ${k2?.aceptadas30})`);
      for (const [a, o] of [['at_pickup', {}], ['picked_up', { bolsa: { revisados: 1, total: 1 } }]]) {
        if (a === 'picked_up') await E.pruebaTramo(uIndep, m1.id, 'recogida', await Y.foto(uIndep, { leg: m1.id }));
        if (a === 'at_pickup') await Y.enElLugar(uIndep, m1.id, 'pickup');   // 9w-12i1 · la geocerca (0290)
        await E.moverTramo({ userId: uIndep, papel: 'driver' }, m1.id, a, o);
      }
      // Quitar y reasignar (reasignarTramo): ya recogido, se niega y no cambia nada (antes contestaba «bien» sin moverlo).
      const audAntes = (await w1(`select count(*)::int as n from audit_entries where action = 'reparto.reasignar' and target_id = $1`, [m1.id])).n;
      const rq = await D.reasignarTramo(Y.STAFF, m1.id, 'Prueba: quitarlo ya recogido', null);
      ok(!rq.ok && /ya se recogió/.test(rq.msg.es) && /already picked up/.test(rq.msg.en), `quitar un tramo ya recogido: «${rq.ok ? 'ok' : rq.msg.es}»`);
      ok(await Y.estado(m1.id) === 'picked_up' && (await w1(`select count(*)::int as n from audit_entries where action = 'reparto.reasignar' and target_id = $1`, [m1.id])).n === audAntes,
        'el tramo sigue recogido, con su repartidor, y nada va a la auditoría');
      const ev = (await s(`select id::text, to_status, actor_id::text as actor, at::text, note, detail::text from delivery_leg_events where leg_id = $1::bigint and geom is not null order by delivery_leg_events.id`, [m1.id])).rows;
      ok(ev.length >= 2, `los pasos de Inés guardan su punto (${ev.length} con punto)`);

      // La descarga: «ofertas_recibidas» (lo de 0271 + el mapa de 9w-9c).
      const mapaTs = cargar('apps/web/lib/datos/mapa.ts', { '../db': Y.B, '../../../../packages/db/mapa-de-datos.json': MAPA_JSON });
      const X9 = cargar('apps/web/lib/datos/exportar.ts', { '../salud-espera': { TABLA_ESPERA: 'health_waits' }, '../salud-fila': { TABLA_FILA: 'health_queue' }, '../reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), '../fotos-decision': cargar('apps/web/lib/fotos-decision.ts'), '../solicitud-cerrada': cargar('apps/web/lib/solicitud-cerrada.ts', { './fotos-privadas': { DESTINO_VIVO: 'true' } }), '../operacion-delicada': cargar('apps/web/lib/operacion-delicada.ts'), '../db': Y.B, './mapa': mapaTs, '../csv': cargar('apps/web/lib/csv.ts'), '../pases/zip': cargar('apps/web/lib/pases/zip.ts'), '../ninos-privado': { privadoDe: async () => [] } });
      const vp = await Y.B.tx(async (c) => X9.vistaPrevia((await X9.datosDeCuenta(uIndep, c)).filter((q) => q.nombre === 'ofertas_recibidas'), c, 5));
      const fila = vp[0]?.filas.find((f) => String(f.offer_id) === of.id);
      ok(vp[0]?.n >= 1 && !!fila && fila.outcome === 'accepted', `«Descargar mis datos» trae ofertas_recibidas (${vp[0]?.n ?? 0}), con esta oferta y su resultado`);
      ok(fila && Object.keys(fila).sort().join() === ['city_id', 'created_at', 'decided_at', 'driver_id', 'eta_s', 'leg_id', 'offer_id', 'outcome', 'reason', 'user_id'].join(), `solo las columnas del mapa (${fila ? Object.keys(fila).length : 0})`);

      // El plazo: pasado ubic_retener_dias, el punto y la llegada estimada se vacían; la fila queda.
      const dias = Number((await w1(`select coalesce(cfg_int('ubic_retener_dias'), 14) as d`)).d);
      const niega = (re, e, m) => ok(re.test(e ?? ''), `${m} → ${e ? e.slice(0, 70) : 'PASÓ'}`);
      // Con la marca de la purga, en su propio savepoint: si se niega, el savepoint se deshace (y la marca con él); si pasara, se quita.
      const conMarca = (q, p) => Y.B.tx(async (c) => { await c.query(`select set_config('tl.posicion_purga', '1', true)`); const r = await c.query(q, p); await c.query(`select set_config('tl.posicion_purga', '', true)`); return r; }).then(() => null, (e) => String(e.message));
      niega(/solo de inserción/, await conMarca(`update delivery_leg_events set geom = null where id = $1::bigint`, [ev[0].id]), 'con la marca, un paso de HOY no se vacía (dentro del plazo)');
      await atr(`update delivery_leg_events set at = now() - make_interval(days => $2::int + 1) where leg_id = $1::bigint`, [m1.id, dias]);
      await atr(`update delivery_offer_targets set created_at = now() - make_interval(days => $2::int + 1) where offer_id = $1::bigint`, [of.id, dias]);
      niega(/solo de inserción/, await Y.falla(`update delivery_leg_events set geom = null where id = $1::bigint`, [ev[0].id]), 'sin la marca, ni uno vencido se toca');
      niega(/solo de inserción/, await conMarca(`update delivery_leg_events set geom = null, note = 'otra' where id = $1::bigint`, [ev[0].id]), 'con la marca, vaciar el punto Y cambiar la nota se niega');
      niega(/solo de inserción/, await conMarca(`delete from delivery_leg_events where id = $1::bigint`, [ev[0].id]), 'con la marca, borrar se niega');
      niega(/lo escribe el despacho/, await conMarca(`update delivery_offer_targets set eta_s = null, reason = 'x' where offer_id = $1::bigint`, [of.id]), 'con la marca, vaciar la llegada Y cambiar otra cosa se niega');
      niega(/lo escribe el despacho/, await Y.falla(`update delivery_offer_targets set eta_s = null where offer_id = $1::bigint`, [of.id]), 'sin la marca, la llegada estimada no se toca');
      const nTodos = (await w1(`select count(*)::int as n from delivery_leg_events where leg_id = $1::bigint`, [m1.id])).n;
      const purgadas = Number((await w1(`select posicion_indirecta_purgar(5000) as n`)).n);
      const ev2 = (await s(`select id::text, to_status, actor_id::text as actor, at::text, note, detail::text, geom is null as vacio from delivery_leg_events where id = any($1::bigint[]) order by delivery_leg_events.id`, [ev.map((x) => x.id)])).rows;
      const tg2 = await w1(`select eta_s, outcome, driver_id::text as d, created_at is not null as c from delivery_offer_targets where offer_id = $1::bigint and user_id = $2::uuid`, [of.id, uIndep]);
      ok(purgadas >= ev.length + 1, `posicion_indirecta_purgar vació ${purgadas} (al menos los ${ev.length} pasos y la oferta)`);
      ok(ev2.length === ev.length && ev2.every((x, i) => x.vacio && x.to_status === ev[i].to_status && x.actor === ev[i].actor && x.note === ev[i].note && x.detail === ev[i].detail),
        'los pasos quedan (el paso, quién, la nota y el detalle) sin su punto');
      ok((await w1(`select count(*)::int as n from delivery_leg_events where leg_id = $1::bigint`, [m1.id])).n === nTodos, 'ninguna fila se borró');
      ok(tg2?.eta_s === null && tg2.outcome === 'accepted' && tg2.d === indep && tg2.c, 'la oferta queda (a quién, qué pasó) sin su llegada estimada');
      ok(Number((await w1(`select posicion_indirecta_purgar(5000) as n`)).n) === 0, 'otra vez: nada que vaciar (una sola vez)');
      ok(!(await w1(`select 1 as x from delivery_leg_events where geom is not null and at < now() - make_interval(days => $1::int)`, [dias])), 'y no queda ningún punto vencido en la base');
      // Un paso de hoy (dentro del plazo): guarda su punto y la purga no lo toca.
      await Y.enElLugar(uIndep, m1.id, 'dropoff');
      await E.moverTramo({ userId: uIndep, papel: 'driver' }, m1.id, 'at_dropoff');
      const nuevoPaso = await w1(`select id::text, geom is not null as punto from delivery_leg_events where leg_id = $1::bigint and to_status = 'at_dropoff'`, [m1.id]);
      ok(nuevoPaso?.punto && Number((await w1(`select posicion_indirecta_purgar(5000) as n`)).n) === 0
        && (await w1(`select geom is not null as p from delivery_leg_events where id = $1::bigint`, [nuevoPaso.id])).p, 'control: un paso de hoy guarda su punto y la purga no lo toca (dentro del plazo)');
      // reasignarTramo: control (un tramo buscando sí se quita y vuelve a buscar) y un tramo cancelado se niega.
      const q = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
      const [q1] = await tramos(q.id);
      await E.cotizarTramos(q.id); await retener(q1.id); await D.buscarRepartidor(q1.id);
      const eq = await Y.estado(q1.id);
      const rb = await D.reasignarTramo(Y.STAFF, q1.id, 'Prueba: otra ronda', null);
      ok(['searching', 'offered'].includes(eq) && rb.ok && ['searching', 'offered'].includes(await Y.estado(q1.id)), `control: un tramo ${eq === 'offered' ? 'ofrecido' : 'buscando'} sí se quita (vuelve a buscar)`);
      ok((await E.moverTramo({ userId: pide, papel: 'requester' }, q1.id, 'cancelled')).ok && await Y.estado(q1.id) === 'cancelled', 'quien pidió lo cancela');
      const rc2 = await D.reasignarTramo(Y.STAFF, q1.id, 'Prueba: quitar uno cancelado', null);
      ok(!rc2.ok && /ya terminó/.test(rc2.msg.es) && await Y.estado(q1.id) === 'cancelled', `quitar un tramo cancelado: «${rc2.ok ? 'ok' : rc2.msg.es}»`);
      // El barrido llama la purga (lib/barrido.ts › posicionIndirecta → purgarPosicionIndirecta).
      ok(Number(await D.purgarPosicionIndirecta()) === 0, 'purgarPosicionIndirecta (la del barrido) corre y, ya vacío, devuelve 0');
    }
  } catch (e) {
    checks++; fallas++; console.log(`  ✗ la prueba se cayó: ${e?.stack ?? e}`);
  } finally {
    if (X) await X.cerrar();
    if (Y) await Y.cerrar();
  }
  console.log(`  (${((Date.now() - tParte) / 1000).toFixed(1)} s)`);
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
