// Prueba al revés del bloque 9w-12b (5 dic; cierre de 9w-12, LAUNCH «→ 9w-12» del despacho): el despacho a escala y sus candados (0280,
// lib/repartidor-ofertas.ts, lib/repartidor.ts, lib/reparto-envios.ts y la app del Repartidor).
// Tres partes:
//   A. La BASE y el servidor, en una transacción que se deshace al final (pruebas/lib/envios-prueba.cjs; la base queda como estaba): desconectarse borra
//      el punto; OSRM caído se pide UNA vez por corrida (y la caché y el tope de la llegada); un tramo «buscando» sin su búsqueda recibe la suya; aceptar
//      con el interruptor reparto.independientes apagado no acepta; el latido y el barrido que desconecta a quien no da señal (no a quien lleva un viaje),
//      con su aviso, también con más de 200 a la vez (el tope por llamada y la llamada siguiente); un viaje a la vez en los dos sentidos (aceptarOferta y
//      asignarRepartidor de 0144 frente a un tramo en curso, y un tramo frente a un pedido).
//   A2. A la vez, de verdad (conexiones aparte, datos guardados de prueba): con el orden de antes (0271: la oferta y después el tramo) aceptar y cancelar
//      a la vez se traban (40P01, el control); con el de 0280 (primero el tramo) no: aceptar espera y oye «ya no está». Y vencer salta el tramo que otro
//      tiene tomado (skip locked) en vez de esperarlo, y lo cierra en la vuelta siguiente.
//   B. Cada guardián nuevo (candadosDelDespachoEnOrden, barridoDelDespachoConTope, candidatosConIndice, osrmUnaVezPorCorrida, aceptarMiraElInterruptor,
//      buscandoConBusqueda, latidoDesconecta, unViajeALaVez) caza SU defecto sembrado ([guardián] en la salida) y un control que no debe caer; se restaura
//      siempre y los guardianes quedan limpios.
// Uso: PRUEBAS_DB_CONT=… DATABASE_URL=… node pruebas/alreves/alreves9w12b.cjs   (las partes A se saltan en la pasada de solo textos)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };
const msg = (r) => (r.ok ? 'pasó' : r.msg.es);

// ── A. La base ──
async function base() {
  if (SOLO_TEXTOS) return;
  if (!ENT.DBURL) { ok(false, 'falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); return; }
  console.log(`base: ${ENT.DB}`);
  let X = null;
  try {
    X = await require('../lib/envios-prueba.cjs').preparar();
    const { C, B, E, D, OSRM, AVISOS, asignar, punto, retener, STAFF, v1, suelta, atrasar, NEG, pide, fijo, uFijo, indep, uIndep, uOtroRep, nuevo, tramos, estado, abrir, P, lugar } = X;
    const { cargar } = require('../lib/ts-servidor.cjs');
    const negocio = { userId: pide, negocio: NEG }, persona = { userId: pide };
    const abierta = async (leg) => (await v1(`select id::text, phase from delivery_offers where leg_id = $1::bigint and status = 'open'`, [leg])) ?? null;
    const perfil = async (u) => v1(`select online, last_geom is not null as punto, last_point_at, last_seen_at from driver_profiles where user_id = $1`, [u]);
    const mandao = async () => { const m = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') }); if (!m.ok) throw new Error(`mandao: ${m.msg.es}`); return m; };
    const abrirConDinero = async (op, leg) => { await abrir(op, leg); await retener(leg); };

    console.log('\nA1. Desconectarse borra el último punto (hallado en 9w-7)');
    ok((await perfil(uIndep)).punto, 'en línea, con su punto');
    const des = await D.conectar(uIndep, false);
    const p0 = await perfil(uIndep);
    ok(des.ok && !p0.online && !p0.punto && p0.last_point_at === null, `conectar(false): fuera de línea y SIN punto (last_geom y last_point_at nulos: ${p0.punto ? 'con punto' : 'sin punto'})`);
    ok((await D.miPunto(uIndep, P.sur)).ok === false && !(await perfil(uIndep)).punto, 'desconectado, el teléfono no guarda un punto');
    ok((await D.conectar(uIndep, true)).ok && (await punto(uIndep, P.sur)) && (await perfil(uIndep)).punto, 'control: se conecta otra vez y su punto vuelve');

    console.log('\nA2. OSRM caído: UNA llamada por corrida, el resto por distancia en línea recta');
    const m1 = await mandao(), m2 = await mandao();
    const [l1] = await tramos(m1.id), [l2] = await tramos(m2.id);
    await abrirConDinero(m1.id, l1.id); await abrirConDinero(m2.id, l2.id);
    OSRM.caido = true; OSRM.llamadas = 0;
    let cae = null;
    try { await D.barrerDespacho(); } catch (e) { cae = String(e?.message ?? e); }
    const o1 = await abierta(l1.id), o2 = await abierta(l2.id);
    ok(!cae && OSRM.llamadas === 1, `OSRM no contesta: el barrido lo pidió ${OSRM.llamadas} vez (no una por ronda)${cae ? ` · ${cae}` : ''}`);
    ok(!!o1 && !!o2 && o1.phase === 'uno' && o2.phase === 'uno', `y las dos rondas ofrecieron igual, por distancia (${o1?.phase ?? '—'}, ${o2?.phase ?? '—'})`);
    const destino1 = (await v1(`select user_id::text as u from delivery_offer_targets where offer_id = $1::bigint`, [o1?.id ?? 0]))?.u;
    const cercano = (await v1(`select p.user_id::text as u from driver_profiles p, delivery_legs l where l.id = $1::bigint and p.user_id = any($2::uuid[]) order by st_distance(p.last_geom, l.pickup) limit 1`, [l1.id, [uIndep, uOtroRep]]))?.u;
    ok(!!destino1 && destino1 === cercano, 'al más cercano a la recogida (en línea recta)');
    OSRM.caido = false; OSRM.llamadas = 0;
    const ll = D.nuevasLlegadas(2), a = { lat: 40.95, lng: -75.99 }, b = { lat: 40.96, lng: -75.98 }, c = { lat: 40.97, lng: -75.97 }, d = { lat: 40.98, lng: -75.96 };
    const r1 = await D.llegadasDeCorrida(ll, [a, b], P.centro), r2 = await D.llegadasDeCorrida(ll, [b, a], P.centro);
    ok(r1?.length === 2 && r2?.length === 2 && OSRM.llamadas === 1 && r2[0] === r1[1], `la caché por punto: los mismos puntos no se vuelven a pedir en la corrida (${OSRM.llamadas} llamada)`);
    const r3 = await D.llegadasDeCorrida(ll, [c], P.centro), r4 = await D.llegadasDeCorrida(ll, [d], P.centro);
    ok(r3?.length === 1 && r4 === null && OSRM.llamadas === 2, `el tope de llamadas por corrida (2): la tercera no llama y ordena por distancia (${OSRM.llamadas} llamadas)`);
    const ll2 = D.nuevasLlegadas(); OSRM.caido = true;
    const f1 = await D.llegadasDeCorrida(ll2, [a], P.centro); OSRM.caido = false;
    const f2 = await D.llegadasDeCorrida(ll2, [c], P.centro);
    ok(f1 === null && f2 === null && ll2.caido && OSRM.llamadas === 3, 'tras el primer fallo, nada más en la corrida (aunque OSRM vuelva)');
    ok((await D.llegadasDeCorrida(D.nuevasLlegadas(), [c], P.centro))?.length === 1, 'control: la corrida siguiente lo vuelve a pedir');

    console.log('\nA3. Un tramo «buscando» sin su búsqueda (anterior a 0271): se le abre la suya');
    const m3 = await mandao();
    const [l3] = await tramos(m3.id);
    await abrirConDinero(m3.id, l3.id);
    await atrasar(`update delivery_searches set ended_at = now(), outcome = 'cancelled' where leg_id = $1::bigint and ended_at is null`, [l3.id]);
    const abiertaB = async () => v1(`select count(*)::int as n, bool_and(deadline_at > now())::text as vigente from delivery_searches where leg_id = $1::bigint and ended_at is null`, [l3.id]);
    ok((await abiertaB()).n === 0 && await estado(l3.id) === 'searching', 'buscando y sin búsqueda abierta (como los de antes de 0271)');
    const sb = (await suelta(`select leg_id::text as l from despacho_sin_busqueda()`)).rows.map((x) => x.l);
    const ab = await abiertaB();
    const mins = (await v1(`select coalesce(r.search_minutes, 15) as m from reparto_tarifa_vigente('hzl') r`))?.m ?? 15;
    const plazo = await v1(`select round(extract(epoch from deadline_at - now()) / 60)::int as m from delivery_searches where leg_id = $1::bigint and ended_at is null`, [l3.id]);
    ok(sb.includes(String(l3.id)) && ab.n === 1 && ab.vigente === 'true' && plazo?.m === Number(mins), `despacho_sin_busqueda le abre la suya, con el plazo de la tarifa (${plazo?.m} de ${mins} min)`);
    ok(!(await suelta(`select leg_id::text as l from despacho_sin_busqueda()`)).rows.some((x) => x.l === String(l3.id)) && (await abiertaB()).n === 1, 'otra vuelta no le abre otra (una abierta por tramo)');

    console.log('\nA4. Aceptar vuelve a mirar el interruptor reparto.independientes');
    const m4 = await mandao();
    const [l4] = await tramos(m4.id);
    await abrirConDinero(m4.id, l4.id);
    const bu = await D.buscarRepartidor(l4.id);
    const o4 = await abierta(l4.id);
    const a4 = o4 ? (await v1(`select user_id::text as u from delivery_offer_targets where offer_id = $1::bigint`, [o4.id]))?.u : null;
    ok(bu.ok && !!o4 && !!a4, `la ronda le ofrece a un independiente (${o4?.phase ?? msg(bu)})`);
    await suelta(`update feature_flags set enabled = false where key = 'reparto.independientes'`);
    const ap = await D.aceptarTramo(a4, o4.id);
    ok(!ap.ok && /ya no está/.test(ap.msg.es) && /no longer available/.test(ap.msg.en) && await estado(l4.id) === 'offered', `con el interruptor apagado, aceptar no acepta: «${msg(ap)}» (ES/EN)`);
    const enBase = await suelta(`select despacho_aceptar($1::bigint, $2::uuid)`, [o4.id, a4]).then(() => null, (e) => String(e.message));
    ok(/los viajes independientes no están abiertos/.test(enBase ?? ''), `en la base tampoco: «${(enBase ?? 'pasó').replace(/^.*despacho: /, '')}»`);
    await suelta(`update feature_flags set enabled = true where key = 'reparto.independientes'`);
    const ap2 = await D.aceptarTramo(a4, o4.id);
    ok(ap2.ok && await estado(l4.id) === 'accepted', `control: encendido, la misma oferta sí se acepta (${msg(ap2)})`);

    console.log('\nA5. El latido y el barrido que desconecta a quien no da señal');
    const libre = a4 === uIndep ? uOtroRep : uIndep;   // el que no lleva el tramo de A4
    const la = await D.latido(libre);
    ok(la.ok && la.enLinea === true && !!(await perfil(libre)).last_seen_at, 'el latido: sigue en línea y queda la hora (solo la hora, nunca un punto)');
    const viejo = `update driver_profiles set last_seen_at = now() - interval '2 hours', last_point_at = now() - interval '2 hours', online_at = now() - interval '3 hours' where user_id = $1`;
    // a4 lleva el tramo de A4 (en curso): su ruta es su señal, aunque su app calle.
    await atrasar(viejo, [libre]); await atrasar(viejo, [a4]);
    AVISOS.length = 0;
    await D.barrerDespacho();
    const po = await perfil(libre), pa = await perfil(a4);
    ok(!po.online && !po.punto, `sin señal en ${(await v1(`select cfg_int('despacho_latido_min') as m`)).m} minutos y sin viaje: desconectado y SIN punto`);
    const av = AVISOS.find((x) => x.u === libre && x.tpl === 'drv_sin_latido');
    ok(!!av && av.v.min === String((await v1(`select cfg_int('despacho_latido_min') as m`)).m), `con su aviso (drv_sin_latido, {min} = ${av?.v.min})`);
    const tpl = await v1(`select title->>'es' as t, title->>'en' as te, body->>'es' as b, body->>'en' as be from notif_templates where key = 'drv_sin_latido'`);
    ok(!!tpl && /desconectamos/.test(tpl.t) && /offline/.test(tpl.te) && /\{min\}/.test(tpl.b) && /\{min\}/.test(tpl.be), 'el aviso, en ES y EN');
    ok(pa.online, 'quien lleva un viaje no se desconecta (su ruta es su señal)');
    const la2 = await D.latido(libre);
    ok(la2.ok && la2.enLinea === false && !(await perfil(libre)).online, 'el latido después: la app sabe que está fuera (el latido no conecta)');
    // Más de 200 a la vez: 200 por llamada y el barrido llama otra vez mientras salga llena.
    const N = 205;
    await atrasar(`create temp table latido_u on commit drop as
      with u as (insert into users (phone, first_name, last_name, home_city_id, is_test) select '+1208' || lpad((g + floor(random() * 9000000)::int)::text, 7, '0'), 'Latido' || g, 'Prueba', 'hzl', true
                   from generate_series(1, $1) g on conflict do nothing returning id)
      select id from u`, [N]);
    const n0 = (await v1(`select count(*)::int as n from latido_u`)).n;
    await atrasar(`insert into driver_profiles (user_id, city_id, display_name, online, online_at, last_seen_at) select id, 'alw', 'Latido Prueba', true, now() - interval '3 hours', now() - interval '2 hours' from latido_u`);
    await C.query('savepoint tope');
    const una = (await C.query(`select count(*)::int as n from despacho_sin_latido()`)).rows[0].n;
    await C.query('rollback to savepoint tope');
    ok(una === 200, `despacho_sin_latido: a lo sumo 200 por llamada (${una} de ${n0} vencidos)`);
    AVISOS.length = 0;
    await D.barrerDespacho();
    const quedan = (await v1(`select count(*)::int as n from driver_profiles where user_id in (select id from latido_u) and online`)).n;
    const avisos = AVISOS.filter((x) => x.tpl === 'drv_sin_latido').length;
    ok(n0 === N && quedan === 0 && avisos >= N, `el barrido: los ${n0} desconectados en una corrida (otra llamada mientras salió llena), ${avisos} avisos`);

    console.log('\nA6. Un viaje a la vez en los dos sentidos (los pedidos de 0144 y los tramos)');
    const comun = cargar('apps/web/lib/reparto-comun.ts');
    const DB = { ...B, txAuditada: (_a, f) => B.tx(f) };
    const D44 = cargar('apps/web/lib/repartidor-ofertas.ts', { './repartidor-pase': require('../lib/pase-real.cjs')(DB), './db': DB, './admin': { auditar: async () => {} }, './reparto-comun': comun, './ruta': { empezar: async () => null, puntosDeRepartidores: async () => new Map() },
      './config': { valor: async (k) => Number((await v1(`select cfg_int($1) as v`, [k])).v) }, './ruta-servidor': { puntoValido: () => true, llegadas: async () => null }, './su-persona': {},
      './avisos': { avisar: async () => true, avisarNegocio: async () => true }, './repartidor-dinero': {}, './drive-despacho': { driveVivo: async () => false, driveRecogido: async () => false, respaldoDrive: async () => false } });
    const R44 = cargar('apps/web/lib/repartidor.ts', { './repartidor-pase': require('../lib/pase-real.cjs')(DB), './db': DB, './cobros': {}, './reparto-comun': comun, './ruta': { empezar: async () => null },
      './config': { cfgSql: (k) => `cfg_int('${k}')`, valor: async (k) => Number((await v1(`select cfg_int($1) as v`, [k])).v) }, './drive-despacho': { driveVivo: async () => false, driveRecogido: async () => false } });
    const num = String(900000000 + Math.floor(Math.random() * 99999999));
    const op = (await atrasar(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, mode, subtotal_cents, total_cents, is_test, details)
      values ($1, 'order', 'hzl', $2, $3, 'none', gen_random_uuid(), 'confirmed', 'delivery', 1200, 1200, true, '{"to":{"street":"120 N Wyoming St"}}'::jsonb) returning id::text`, [num, NEG, pide])).rows[0].id;
    const of44 = (await atrasar(`insert into delivery_offers (operation_id, business_id, city_id, expires_at, status) values ($1::bigint, $2, 'hzl', now() + interval '10 minutes', 'open') returning id::text`, [op, NEG])).rows[0].id;
    const e = await nuevo(negocio, { tipo: 'deliver', paga: 'business' });
    const [e1] = await tramos(e.id);
    await abrir(e.id, e1.id);
    const as = await asignar(e1.id, fijo);
    ok(as.ok && await estado(e1.id) === 'accepted', `el fijo lleva un tramo (${as.ok ? 'accepted' : as.msg.es})`);
    const ac = await D44.aceptarOferta(uFijo, of44);
    const tras = await v1(`select o.driver_id::text as d, f.status from operations o join delivery_offers f on f.operation_id = o.id where f.id = $1::bigint`, [of44]);
    ok(!ac.ok && /Ya llevas un viaje/.test(ac.msg.es) && /already have a trip/.test(ac.msg.en) && tras.d === null && tras.status === 'open', `con un tramo en curso no acepta un pedido: «${msg(ac)}» (la oferta sigue abierta, el pedido sin repartidor)`);
    const asg = await R44.asignarRepartidor(NEG, num, fijo, pide);
    ok(!asg.ok && /ya lleva un viaje/.test(asg.msg.es) && /already on a trip/.test(asg.msg.en) && (await v1(`select driver_id from operations where id = $1::bigint`, [op])).driver_id === null, `ni el negocio se lo asigna: «${msg(asg)}»`);
    ok((await suelta(`select (tramo_mover($1::bigint, 'cancelled', $2::uuid, 'business', null, 'Prueba: un viaje a la vez')).id`, [e1.id, pide]).then(() => true, () => false)) && await estado(e1.id) === 'cancelled', 'el tramo termina (cancelado)');
    const ac2 = await D44.aceptarOferta(uFijo, of44);
    ok(ac2.ok && (await v1(`select driver_id::text as d from operations where id = $1::bigint`, [op])).d === fijo, `control: libre, el pedido sí se acepta (${msg(ac2)})`);
    const e2 = await nuevo(negocio, { tipo: 'deliver', paga: 'business' });
    const [e21] = await tramos(e2.id);
    await abrir(e2.id, e21.id);
    const ra = await D.reasignarTramo(STAFF, e21.id, 'Prueba: un viaje a la vez', fijo);
    const tt = ra.ok && ra.oferta ? await D.aceptarTramo(uFijo, ra.oferta) : ra;
    ok(!tt.ok && await estado(e21.id) !== 'accepted', `y con el pedido, un tramo tampoco: «${msg(tt)}»`);
    const asg2 = await R44.asignarRepartidor(NEG, num, fijo, pide);
    ok(asg2.ok, `control: volver a asignarle SU pedido no es «otro viaje» (${msg(asg2)})`);
  } catch (e) {
    ok(false, `la parte A se cortó: ${e?.stack ?? e}`);
  } finally {
    if (X) await X.cerrar();
  }
}

// ── A2. A la vez, de verdad ──
async function aLaVez() {
  if (SOLO_TEXTOS || !ENT.DBURL) return;
  const { Client } = require(path.join(R, 'apps/web/node_modules/pg'));
  const { montar, lugar } = require('../lib/envios-prueba.cjs');
  const tel = require('../lib/telefono-libre.cjs');
  const { randomUUID } = require('crypto');
  const S = new Client({ connectionString: ENT.DBURL }), A = new Client({ connectionString: ENT.DBURL }), K = new Client({ connectionString: ENT.DBURL });
  await S.connect(); await A.connect(); await K.connect();
  let flags = null, quien = null, fila = null;
  const legs = [];
  try {
    console.log('\nA7. A la vez, de verdad: aceptar mientras otro cancela el mismo tramo; vencer junto a un tramo tomado');
    const v1 = async (q, p = []) => (await S.query(q, p)).rows[0];
    flags = (await S.query(`select key, enabled, scope from feature_flags where key = 'reparto.envios'`)).rows;
    await S.query(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.envios'`);
    const NEG = (await v1(`select b.id from businesses b where b.city_id = 'hzl' and b.status = 'active' and b.geo is not null and not exists (select 1 from delivery_drivers d where d.business_id = b.id and d.status = 'active') order by b.id desc limit 1`)).id;
    const usuario = async (n) => (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id::text`, [await tel.telNuevo((q, p) => v1(q, p)), n])).id;
    quien = await usuario('Dueña');
    const u = await usuario('Candado');
    await S.query(`insert into driver_profiles (user_id, city_id, display_name, vehicle_make, vehicle_model, vehicle_color, online, last_geom) values ($1, 'hzl', 'Candado Prueba', 'Toyota', 'Corolla', 'Gris', true, st_setsrid(st_makepoint(-75.975, 40.958), 4326)::geography)`, [u]);
    fila = { u, d: (await v1(`insert into delivery_drivers (business_id, user_id, display_name, status, accepted_at, online) values ($1, $2, 'Candado Prueba', 'active', now(), true) returning id::text`, [NEG, u])).id };
    const Bd = { db: () => S, tx: async (f) => { await S.query('begin'); try { const r = await f(S); await S.query('commit'); return r; } catch (e) { await S.query('rollback'); throw e; } } };
    const { E } = montar(Bd);
    const lista = (await v1(`select id::text from shipment_prohibited_lists order by shipment_prohibited_lists.id desc limit 1`)).id;
    const ofrecido = async () => {
      const env = await E.crearEnvio({ userId: quien, negocio: NEG }, { tipo: 'deliver', paga: 'business', que: 'Llaves de la casa', categoria: 'llaves', tamano: 'envelope', valorCents: 0, cuando: 'asap',
        direccionLaPone: 'requester', acepto: true, lista, otra: { nombre: 'Rosa Gómez', telefono: '(570) 555-0198', lugar: lugar({ lat: 40.975, lng: -75.985 }) }, clave: randomUUID() });
      if (!env.ok) throw new Error(`crear el envío: ${env.msg.es}`);
      const leg = (await v1(`select id::text from delivery_legs where operation_id = $1::bigint and seq = 1`, [env.id])).id;
      legs.push(leg);
      const c = await E.cotizarTramos(env.id); if (!c.ok) throw new Error(`cotizar: ${c.msg.es}`);
      const s = await E.moverTramo({ userId: null, papel: 'system' }, leg, 'searching'); if (!s.ok) throw new Error(`buscar: ${s.msg.es}`);
      const of = (await v1(`select despacho_ofrecer($1::bigint, 'fijo', $2::bigint[])::text as id`, [leg, [fila.d]])).id;
      return { leg, of };
    };
    // A espera un candado (pg_stat_activity), hasta 5 s.
    const esperaCandado = async () => { for (let i = 0; i < 50; i++) { const w = await v1(`select wait_event_type as w from pg_stat_activity where pid = $1`, [A.processID]); if (w?.w === 'Lock') return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
    const cancelar = (leg) => K.query(`select (tramo_mover($1::bigint, 'cancelled', $2::uuid, 'business', null, 'Prueba: candados')).id`, [leg, quien]).then(() => null, (e) => e);
    // La definición de despacho_aceptar de ANTES de 0280 (la oferta y después el tramo), solo dentro de la transacción de A (nadie más la ve).
    let vieja = null;
    for (const x of fs.readdirSync(path.join(R, 'packages/db/migrations')).filter((y) => y.endsWith('.sql') && y < '0280').sort())
      for (const m of fs.readFileSync(path.join(R, 'packages/db/migrations', x), 'utf8').matchAll(/create or replace function despacho_aceptar\([\s\S]*?\$\$[\s\S]*?\$\$;/g)) vieja = m[0];
    const t1 = await ofrecido();
    await A.query('begin'); await A.query(vieja);
    await K.query('begin'); await K.query(`select 1 from delivery_legs where id = $1::bigint for update`, [t1.leg]);
    const pa = A.query(`select despacho_aceptar($1::bigint, $2::uuid)`, [t1.of, fila.u]).then(() => null, (e) => e);
    const espero = await esperaCandado();
    const [ea, eb] = await Promise.all([pa, cancelar(t1.leg)]);
    await A.query('rollback').catch(() => {}); await K.query('rollback').catch(() => {});
    const trabados = [ea, eb].filter((x) => x?.code === '40P01').length;
    ok(espero && trabados === 1, `control: con el orden de antes (0271: la oferta, después el tramo) se traban (${trabados} cortada por 40P01)`);
    await K.query('begin'); await K.query(`select 1 from delivery_legs where id = $1::bigint for update`, [t1.leg]);
    const pa2 = A.query(`select despacho_aceptar($1::bigint, $2::uuid)`, [t1.of, fila.u]).then(() => null, (e) => e);
    const espero2 = await esperaCandado();
    const eb2 = await cancelar(t1.leg);
    await K.query('commit');
    const ea2 = await pa2;
    ok(espero2 && eb2 === null && !!ea2 && ea2.code !== '40P01' && /ese pedido ya no está/.test(ea2.message), `con 0280 (primero el tramo): cancelar pasa y aceptar espera y oye «${String(ea2?.message ?? 'aceptó').replace(/^.*despacho: /, '')}»`);
    ok((await v1(`select status from delivery_legs where id = $1::bigint`, [t1.leg])).status === 'cancelled' && (await v1(`select status from delivery_offers where id = $1::bigint`, [t1.of])).status === 'cancelled', 'el tramo cancelado y su oferta cerrada');
    // Vencer salta el tramo que otro tiene tomado (skip locked) y lo cierra en la vuelta siguiente.
    const t2 = await ofrecido();
    await S.query('begin'); await S.query('set local session_replication_role = replica');
    await S.query(`update delivery_offers set expires_at = now() - interval '1 second' where id = $1::bigint`, [t2.of]); await S.query('commit');
    await K.query('begin'); await K.query(`select 1 from delivery_legs where id = $1::bigint for update`, [t2.leg]);
    await A.query(`set statement_timeout = '4s'`);
    const t0 = Date.now();
    const v = await A.query(`select leg_id::text as l from despacho_vencer()`).then((r) => r.rows.map((x) => x.l), (e) => e);
    const ms = Date.now() - t0;
    ok(Array.isArray(v) && !v.includes(t2.leg) && ms < 3000, `vencer no espera el tramo tomado: lo salta (${ms} ms, ${Array.isArray(v) ? `${v.length} cerradas` : v.message})`);
    await K.query('commit');
    const v2 = (await A.query(`select leg_id::text as l from despacho_vencer()`)).rows.map((x) => x.l);
    ok(v2.includes(t2.leg) && (await v1(`select status from delivery_offers where id = $1::bigint`, [t2.of])).status === 'expired', 'suelto, la vuelta siguiente la cierra (vencida)');
  } catch (e) {
    ok(false, `la parte a la vez se cortó: ${e?.stack ?? e}`);
  } finally {
    // Nada se borra: los envíos se cancelan, el repartidor de prueba se da de baja y desconecta, y el interruptor vuelve a como estaba.
    for (const leg of legs) { try { await S.query(`select (tramo_mover($1::bigint, 'cancelled', $2::uuid, 'business', null, 'Prueba terminada')).id`, [leg, quien]); } catch { /* ya terminado */ } }
    try { if (fila) { await S.query(`update driver_profiles set online = false where user_id = $1`, [fila.u]); await S.query(`update delivery_drivers set status = 'removed', online = false where id = $1::bigint`, [fila.d]); } } catch { /* nada */ }
    for (const f of flags ?? []) await S.query(`update feature_flags set enabled = $2, scope = $3 where key = $1`, [f.key, f.enabled, f.scope]).catch(() => {});
    for (const k of [A, K, S]) await k.end().catch(() => {});
  }
}

// ── B. Cada guardián caza su defecto ──
const M80 = 'packages/db/migrations/0280_despacho_escala.sql', M68 = 'packages/db/migrations/0268_repartidor_tarifas_cotizacion.sql', M71 = 'packages/db/migrations/0271_despacho_tramos.sql';
// 9w-12h1 · despacho_candidatos y despacho_aceptar los redefine 0288 (quien pide no lleva lo suyo): sus casos siembran en la última definición.
const CAND = require('../lib/ultima-fn.cjs').archivoUltimaFn('despacho_candidatos'), ACP = require('../lib/ultima-fn.cjs').archivoUltimaFn('despacho_aceptar');
const OF = 'apps/web/lib/repartidor-ofertas.ts', RP = 'apps/web/lib/repartidor.ts', APP = 'apps/web/app/repartidor/Repartidor.tsx';
const LEG_OF = '  select * into l from delivery_legs where id = tramo for update;\n  select * into f from delivery_offers where id = p_offer for update;\n';
const VEN = '    perform 1 from delivery_legs y where y.id = x.tramo for update skip locked;\n    if not found then continue; end if;\n    select * into f from delivery_offers o where o.id = x.oferta for update;\n';
const OCUP_OF = "    if ((await c.query<{ x: boolean }>(`select repartidor_ocupado($1::uuid) as x`, [userId])).rows[0]?.x) return no(\"Ya llevas un viaje. Termínalo primero.\", \"You already have a trip. Finish it first.\");\n";
const ACEPTA_OF = "    await c.query(`update delivery_offers set status = 'accepted', accepted_driver = $2::bigint where id = $1::bigint`, [f.id, d.id]);\n";
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer, (a2, b2: un segundo cambio en el mismo archivo)]
  ['candadosDelDespachoEnOrden', 'aceptar toma la oferta antes que el tramo (el orden de 0271)', ACP, LEG_OF, '  select * into f from delivery_offers where id = p_offer for update;\n  select * into l from delivery_legs where id = tramo for update;\n', true],
  ['candadosDelDespachoEnOrden', 'vencer toma la oferta antes que el tramo', M80, VEN, '    select * into f from delivery_offers o where o.id = x.oferta for update;\n    perform 1 from delivery_legs y where y.id = x.tramo for update skip locked;\n    if not found then continue; end if;\n', true],
  ['candadosDelDespachoEnOrden', 'agotar toma la búsqueda antes que el tramo', M80, '    select y.status into st from delivery_legs y where y.id = x.tramo for update skip locked;\n', '    select * into q from delivery_searches s where s.id = x.busqueda for update;\n    select y.status into st from delivery_legs y where y.id = x.tramo for update skip locked;\n', true],
  ['candadosDelDespachoEnOrden', 'aceptarOferta toma la oferta antes que la operación', OF, '    const o = (await c.query<{ numero: string;', '    await c.query(`select 1 from delivery_offers where id = $1::bigint and leg_id is null for update`, [ofertaId]);\n    const o = (await c.query<{ numero: string;', true],
  ['candadosDelDespachoEnOrden', 'soltar sin la vez más ante 40P01', OF, "atrapa(() => unaVezMasSiSeTraba(async () => { await db().query(`select (tramo_mover($1::bigint, 'searching'", "atrapa(() => (async () => { await db().query(`select (tramo_mover($1::bigint, 'searching'", true],
  ['candadosDelDespachoEnOrden', 'reintentar ante cualquier error', OF, 'if ((e as { code?: string })?.code === "40P01") return f(); throw e;', 'return f();', true],
  ['candadosDelDespachoEnOrden', 'control: un comentario de aceptar, otro', ACP, '-- El tramo de la oferta (no cambia nunca), sin candado', '-- El tramo de la oferta (fijo para siempre), sin candado', false],
  ['barridoDelDespachoConTope', 'vencer sin tope por llamada', M80, 'order by o.expires_at, o.id limit 200 loop', 'order by o.expires_at, o.id loop', true],
  ['barridoDelDespachoConTope', 'agotar espera al tramo tomado (sin skip locked)', M80, 'from delivery_legs y where y.id = x.tramo for update skip locked;\n    if not found then continue; end if;\n    select * into q', 'from delivery_legs y where y.id = x.tramo for update;\n    if not found then continue; end if;\n    select * into q', true],
  ['barridoDelDespachoConTope', 'el latido sin tope por llamada', M80, '            limit 200 for update of p skip locked loop', '            for update of p skip locked loop', true],
  ['barridoDelDespachoConTope', 'las rondas sin cursor', OF, " and ($1::timestamptz is null or (l.searching_at, l.id) > ($1::timestamptz, $2::bigint))", '', true],
  ['barridoDelDespachoConTope', 'las rondas sin tope de tiempo', OF, 'for (let t = 0; t < BARRIDO_RONDAS && Date.now() < tiempoFin; t++)', 'for (let t = 0; t < BARRIDO_RONDAS; t++)', true],
  ['barridoDelDespachoConTope', 'otra llamada aunque no salga llena', OF, '      if (r.length < BARRIDO_TANDA) break;\n', '', true],
  ['barridoDelDespachoConTope', 'vencer una sola llamada', OF, 'const V = await porLlamadas("vencer", () => db().query', 'const V = await (async (_p: string, q: () => Promise<{ rows: { leg: string; u: string | null }[] }>) => (await q()).rows)("vencer", () => db().query', true],
  ['barridoDelDespachoConTope', 'una corrida más larga que el minuto', OF, 'BARRIDO_SEG = 40;', 'BARRIDO_SEG = 90;', true],
  ['barridoDelDespachoConTope', 'control: otro nombre de paso', OF, 'porLlamadas("sinBusqueda"', 'porLlamadas("sinBusq"', false],
  ['candidatosConIndice', 'los cercanos sin orden de cercanía', CAND, '         order by p.last_geom <-> l.pickup\n         limit 25) p', '         limit 25) p', true],
  ['candidatosConIndice', 'los cercanos sin límite', CAND, '         order by p.last_geom <-> l.pickup\n         limit 25) p', '         order by p.last_geom <-> l.pickup) p', true],
  ['candidatosConIndice', 'el «or p_fase = directa» de vuelta en la distancia', CAND, '           and p.last_point_at > l.fresco and st_dwithin(p.last_geom, l.pickup, l.radio)\n', "           and p.last_point_at > l.fresco and (st_dwithin(p.last_geom, l.pickup, l.radio) or p_fase = 'directa')\n", true],
  ['candidatosConIndice', 'sin el índice de puntos', M68, 'create index if not exists driver_profiles_punto on driver_profiles using gist (last_geom) where online;', '', true],
  ['candidatosConIndice', 'control: otro desempate al final', CAND, 'order by c.primero desc, c.metros nulls last, c.last_offer_at nulls first, c.id\n', 'order by c.primero desc, c.metros nulls last, c.last_offer_at nulls first, c.id desc\n', false],
  ['osrmUnaVezPorCorrida', 'tras el fallo sigue llamando', OF, 'if (!r) { ll.caido = true; return null; }', 'if (!r) return null;', true],
  ['osrmUnaVezPorCorrida', 'sin tope de llamadas', OF, 'if (ll.caido || ll.llamadas >= ll.tope) return null;', 'if (ll.caido) return null;', true],
  ['osrmUnaVezPorCorrida', 'cada ronda con su propia llegada', OF, 'await ronda(x.leg, ll)', 'await ronda(x.leg)', true],
  ['osrmUnaVezPorCorrida', 'la ronda llama a OSRM por su cuenta', OF, 'await llegadasDeCorrida(ll, conPunto', 'await (await import("./ruta-servidor")).llegadas(conPunto', true],
  ['osrmUnaVezPorCorrida', 'control: otro tope', OF, 'export const LLEGADAS_TOPE = 60;', 'export const LLEGADAS_TOPE = 80;', false],
  ['aceptarMiraElInterruptor', 'aceptar sin el interruptor', ACP, "  if d.kind = 'independent' and not coalesce(despacho_indep_permitido(l.id), false) then raise exception 'despacho: ese pedido ya no está (los viajes independientes no están abiertos)'; end if;\n", '', true],
  ['aceptarMiraElInterruptor', 'el interruptor mirado después de mover el tramo', ACP, "  if d.kind = 'independent' and not coalesce(despacho_indep_permitido(l.id), false) then raise exception 'despacho: ese pedido ya no está (los viajes independientes no están abiertos)'; end if;\n", '', true,
    "  perform set_config('tl.despacho_aceptar', '', true);\n  return l.id;", "  perform set_config('tl.despacho_aceptar', '', true);\n  if d.kind = 'independent' and not coalesce(despacho_indep_permitido(l.id), false) then raise exception 'despacho: ese pedido ya no está (los viajes independientes no están abiertos)'; end if;\n  return l.id;"],
  ['aceptarMiraElInterruptor', 'permitido sin el dinero retenido', M71, "\n     and exists (select 1 from leg_charges c where c.leg_id = l.id and c.kind = 'leg' and c.status = 'held')", '', true],
  ['aceptarMiraElInterruptor', 'control: otro texto al no aceptar', ACP, '(los viajes independientes no están abiertos)', '(los viajes independientes están cerrados)', false],
  ['buscandoConBusqueda', 'la red mira también los ofrecidos', M80, "where y.status = 'searching' and not exists", "where y.status in ('searching', 'offered') and not exists", true],
  ['buscandoConBusqueda', 'sin el plazo de la tarifa', M80, 'now() + make_interval(mins => coalesce(r.search_minutes, 15))', "now() + interval '1 day'", true],
  ['buscandoConBusqueda', 'la migración no abre las de hoy', M80, '  loop exit when (select count(*) from despacho_sin_busqueda()) = 0; end loop;\n', '  null;\n', true],
  ['buscandoConBusqueda', 'el barrido no la corre', OF, 'const SB = await porLlamadas("sinBusqueda", () => db().query<{ leg: string }>(`select leg_id::text as leg from despacho_sin_busqueda()`));', 'const SB: { leg: string }[] = [];', true],
  ['buscandoConBusqueda', 'control: un comentario de la red', M80, '-- Los que hoy haya (en el sandbox no hay; antes de producción, por si acaso), de 200 en 200.', '-- Los que hoy haya, de 200 en 200.', false],
  ['latidoDesconecta', 'el latido guarda un punto', M80, 'update driver_profiles set last_seen_at = now() where user_id = u', 'update driver_profiles set last_seen_at = now(), last_point_at = now() where user_id = u', true],
  ['latidoDesconecta', 'desconecta a quien lleva un viaje', M80, '              and not repartidor_ocupado(p.user_id)\n            order by greatest', '            order by greatest', true],
  ['latidoDesconecta', 'desconectarse no borra el punto', M68, '  if not new.online then new.last_geom := null; new.last_point_at := null; end if;', '', true],
  ['latidoDesconecta', 'el barrido no avisa', OF, 'await avisar(x.u, "drv_sin_latido", { min: String(min) }, { href: "/repartidor" });', 'void x;', true],
  ['latidoDesconecta', 'la app late cada 10 minutos', APP, 'setInterval(latir, 60000)', 'setInterval(latir, 600000)', true],
  ['latidoDesconecta', 'control: el aviso con otro enlace', OF, '{ min: String(min) }, { href: "/repartidor" }', '{ min: String(min) }, { href: "/repartidor?latido=1" }', false],
  ['unViajeALaVez', 'aceptarOferta no mira si ya lleva un viaje', OF, OCUP_OF, '', true],
  ['unViajeALaVez', 'aceptarOferta lo mira después de escribir', OF, OCUP_OF, '', true, ACEPTA_OF, ACEPTA_OF + OCUP_OF],
  ['unViajeALaVez', 'asignarRepartidor no mira si ya lleva un viaje', RP, '    if (d.uid && o.drv !== driverId && (await c.query<{ x: boolean }>(`select repartidor_ocupado($1::uuid) as x`, [d.uid])).rows[0]?.x)\n', '    if (false)\n', true],
  ['unViajeALaVez', 'asignarRepartidor sin el candado por persona', RP, "    if (quien) await c.query(`select pg_advisory_xact_lock(hashtextextended('despacho:' || $1::uuid::text, 0))`, [quien]);\n", '', true],
  ['unViajeALaVez', 'repartidor_ocupado sin los pedidos', M71, "\n      or exists (select 1 from delivery_drivers d join operations o on o.driver_id = d.id\n                  where d.user_id = u and o.kind in ('order', 'market_order') and o.status = 'confirmed' and coalesce(o.stage, '') <> 'delivered')", '', true],
  ['unViajeALaVez', 'control: otro texto al negocio', RP, 'asígnalo a otro o espera a que termine.', 'asígnalo a otro o espera a que acabe.', false],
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
