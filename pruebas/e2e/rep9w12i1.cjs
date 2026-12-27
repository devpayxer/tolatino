// 5 dic (9w-12i1) · El cierre del reparto del lado del repartidor, de punta a punta contra la base de pruebas, con los archivos REALES (la migración 0290,
// apps/web/lib/repartidor-tramo.ts, reparto-envios.ts, repartidor-ofertas.ts, mandao-barrido.ts, repartidor-dinero.ts; pruebas/lib/envios-prueba.cjs y
// mandao-prueba.cjs) en UNA transacción que se deshace al final. Stripe es de mentira y los avisos se anotan (no salen). Lo que hace repTramoPaso
// (app/repartidor/acciones.ts) se llama igual que allí: «Nadie recibe» → retenerVuelta; «Devuelto» y «Nadie en el origen» → trasDevolver y
// asentarEntrega (guardianes vueltaSeCobra y gananciasSoloDelLibro miran que acciones.ts lo haga).
//   1. La geocerca (B6): «Llegué al lugar», «Llegué», «Nadie recibe» y «Devuelto» exigen al independiente su punto fresco a menos del radio del lugar del
//      paso (Configuración, con límites); sin punto, viejo, fuera de línea o lejos → no, con su texto; cerca → sí. Al fijo no le aplica (control).
//   2. «Nadie recibe» (§3.6): 5 minutos en la puerta Y un intento de contacto desde «Llegué» (un mensaje fijo o «Llamar»); uno de antes de llegar no vale.
//   3. Escribir desde el viaje: solo frases fijas, solo el repartidor de ESE tramo, en los pasos con sentido, con su tope; le llega a quien pidió el
//      Mandao (o al negocio del Envío), en su idioma; la tabla es solo de inserción.
//   4. «Nadie en el origen» (§3.6): con la foto, el intento desde que empezó la vuelta y la geocerca de la recogida → «Devuelto» con su detalle, la
//      incidencia del equipo (cola «entrega», alta), un aviso; el dinero, el de cualquier «Devuelto» (sin devolución inventada); el segundo toque no pasa.
//   5. «La vuelta que nadie toma» (§3.6): la ida entregada y cobrada; la vuelta se agota → solo se suelta la vuelta, la ida sigue cobrada con su asiento
//      intacto y el aviso habla solo de la vuelta.
// Uso: DATABASE_URL=… node pruebas/e2e/rep9w12i1.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
require('../lib/entorno.cjs');
const { preparar } = require('../lib/envios-prueba.cjs');
const { montarMandao } = require('../lib/mandao-prueba.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const { candadoCon } = require('../lib/candado-tramo.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now();

(async () => {
  let X = null;
  try {
    X = await preparar();
    const { v1, suelta, falla, atrasar, pide, NEG, fijo, uFijo, indep, uIndep, otroRep, uOtroRep, asignar, foto, E, D, P, nuevo, tramos, abrir, enElLugar, intento } = X;
    const K = await montarMandao(X);
    const { M, PAGOS, contacto, base, pedir, legs, capturar } = K;
    // La lib REAL del viaje en la puerta, con los avisos anotados y la cola del equipo anotada (la de verdad la prueban adm9w12h3 y alrevesRepartoAdmin).
    const AV = [], COLA = [];
    const TR = cargar('apps/web/lib/repartidor-tramo.ts', { './db': X.B, './config': { cfgSql: (k) => `cfg_int('${k}')` }, './reparto-envios': E, './repartidor-ofertas': {},  // 9w-12k3: «No puedo recogerlo» (negarseARecoger) los usa; aquí no se ejerce (lo prueba rep9w12k3)
      './llamada': { llamadaDisponible: async () => ['requester', 'driver'] },
      './avisos': { avisar: async (u, tpl, v, o) => { if (o?.unaVez && AV.some((a) => a.o?.unaVez === o.unaVez)) return false; AV.push({ u, tpl, v, o }); return true; },
        avisarNegocio: async (n, tpl, v, o) => { if (o?.unaVez && AV.some((a) => a.o?.unaVez === o.unaVez)) return false; AV.push({ n, tpl, v, o }); return true; } },
      './repartidor-admin': { incidenciaACola: async (id, alta) => { COLA.push({ id: String(id), alta }); if (COLA.falla) throw new Error('cola caída'); } } });
    // 9w-12k1 · Lo retenido de un tramo se suelta SOLO por soltarTramoConCandado (el real), con ESTE repartidor-dinero.ts (pruebas/lib/candado-tramo.cjs).
    const CANDADO = candadoCon(X.B, () => RD);
    const RD = cargar('apps/web/lib/repartidor-dinero.ts', { './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': X.B, './admin': { auditar: async () => {} }, './cobro-fuera': { SIN_RESPUESTA: new Set(['sin_respuesta']), VIEJO: { es: 'viejo', en: 'old' } },
      './pagos/pasarela': { pasarela: K.PAS }, './pagos/verificacion': { pideVerificar: () => null },
      './cobros': { soltarSuelta: async () => ({ e: 'liberada' }), capturaSinRespuesta: () => false, HORAS_LLAVE_STRIPE: 24, llaveDe: (a) => a },
      './dinero-alertas': { alertar: async () => true, alertarOReabrir: async () => true, alertarOtroMonto: async () => {}, cerrarAlertaSola: async () => {} }, './avisos': { avisar: async () => true }, './repartidor-ofertas': CANDADO });
    const MB = cargar('apps/web/lib/mandao-barrido.ts', { './db': X.B, './fotos-privadas': { borrarConVariantes: async () => {} }, './medios': { mediosListos: () => false },
      './barrido-uno': cargar('apps/web/lib/barrido-uno.ts', { './db': X.B }), './mandao-cliente': M, './repartidor-dinero': RD, './dinero-alertas': { alertar: async () => true, alertarOReabrir: async () => true }, './avisos': { avisar: async () => true }, './repartidor-ofertas': CANDADO });
    const rep = (u) => ({ userId: u, papel: 'driver' });
    // Un paso del repartidor como lo dice la app: lo que la base rechaza llega en palabras (enPalabrasTramo, lo que hace repTramoPaso).
    const paso = async (u, leg, a, o) => { try { return await E.moverTramo(rep(u), leg, a, o); } catch (e) { const m = TR.enPalabrasTramo(e); return { ok: false, msg: m ?? { es: `SIN TEXTO: ${e.message}`, en: '' } }; } };
    const msg = (r) => (r.ok ? 'pasó' : r.msg.es);
    const punto = (u, p) => suelta(`select repartidor_punto($1::uuid, $2, $3)`, [u, p.lat, p.lng]);
    const lugarDe = async (leg, cual) => v1(`select st_y(${cual}::geometry) as lat, st_x(${cual}::geometry) as lng from delivery_legs where id = $1::bigint`, [leg]);
    const cfg = (k, v) => (v == null ? suelta(`delete from platform_config where key = $1`, [k]) : suelta(`insert into platform_config (key, value) values ($1, to_jsonb($2::int)) on conflict (key) do update set value = excluded.value`, [k, v]));
    const evento = async (leg, st) => v1(`select geom is not null as punto, note, detail from delivery_leg_events where leg_id = $1::bigint and to_status = $2 order by delivery_leg_events.id desc limit 1`, [leg, st]);
    const dir = await K.casa(pide);
    const rosa = await contacto(pide, 'Rosa Gómez');
    // Hasta la puerta (con su punto en cada lugar): aceptar, llegué, foto, recogí (cobro), llegué.
    const hastaLaPuerta = async (leg, drv, u) => {
      const a = await asignar(leg, drv); if (!a.ok) throw new Error(`asignar: ${a.msg.es}`);
      await enElLugar(u, leg, 'pickup');
      let r = await paso(u, leg, 'at_pickup'); if (!r.ok) throw new Error(`at_pickup: ${msg(r)}`);
      const f = await E.pruebaTramo(u, leg, 'recogida', await foto(u, { leg })); if (!f.ok) throw new Error(`foto: ${f.msg.es}`);
      r = await paso(u, leg, 'picked_up', { bolsa: { revisados: 1, total: 1 } }); if (!r.ok) throw new Error(`picked_up: ${msg(r)}`);
      if ((await v1(`select count(*)::int as n from leg_charges where leg_id = $1::bigint and status = 'held' and kind = 'leg'`, [leg])).n) await capturar(leg).catch(() => null);
      await enElLugar(u, leg, 'dropoff');
      r = await paso(u, leg, 'at_dropoff'); if (!r.ok) throw new Error(`at_dropoff: ${msg(r)}`);
    };
    const cincoMinutos = (leg) => atrasar(`update delivery_legs set at_dropoff_at = now() - interval '6 minutes' where id = $1::bigint`, [leg]);

    console.log('\n1. La geocerca: el independiente marca que llegó solo estando ahí');
    const { r: m1 } = await pedir(pide, base(pide, rosa, dir));
    ok(m1.ok, `un Mandao: ${m1.ok ? m1.numero : m1.msg.es}`);
    const [l1] = await legs(m1.numero);
    ok((await asignar(l1.id, indep)).ok, 'Inés lo acepta');
    const rec = await lugarDe(l1.id, 'pickup');
    await atrasar(`update driver_profiles set last_point_at = now() - interval '10 minutes', last_geom = st_setsrid(st_makepoint($2, $3), 4326)::geography where user_id = $1::uuid`, [uIndep, rec.lng, rec.lat]);
    const viejo = await paso(uIndep, l1.id, 'at_pickup');
    ok(!viejo.ok && /Necesitamos tu ubicación/.test(viejo.msg.es) && /We need your location/.test(viejo.msg.en), `en el lugar pero con un punto de hace 10 minutos: «${msg(viejo)}»`);
    await punto(uIndep, { lat: rec.lat - 0.03, lng: rec.lng });   // ~3 km al sur de la recogida
    const lejos = await paso(uIndep, l1.id, 'at_pickup');
    ok(!lejos.ok && /Estás lejos del lugar\. Acércate a menos de 200 m/.test(lejos.msg.es) && /within 200 m/.test(lejos.msg.en), `con un punto fresco a kilómetros: «${msg(lejos)}»`);
    const a300 = { lat: rec.lat + 0.0027, lng: rec.lng };   // ~300 m al norte de la recogida
    await punto(uIndep, a300);
    ok(!(await paso(uIndep, l1.id, 'at_pickup')).ok, 'a unos 300 m (fuera de los 200 m de fábrica): no');
    await cfg('tramo_geocerca_m', 400);
    ok((await v1(`select cfg_int('tramo_geocerca_m') as v`)).v === 400, 'el equipo sube el radio a 400 m en Configuración');
    const bajo = await falla(`update platform_config set value = to_jsonb(5) where key = 'tramo_geocerca_m'`);
    ok(/fuera de los límites \(50 a 1000\)/.test(bajo ?? ''), `con límites: 5 m no se guarda («${bajo}»); nunca se apaga`);
    ok(/fuera de los límites/.test((await falla(`update platform_config set value = to_jsonb(99999) where key = 'tramo_geocerca_m'`)) ?? ''), 'ni 99999 m');
    ok(/fuera de los límites \(30 a 600\)/.test((await falla(`insert into platform_config (key, value) values ('tramo_punto_fresco_seg', to_jsonb(5))`)) ?? '')
      && /fuera de los límites \(1 a 20\)/.test((await falla(`insert into platform_config (key, value) values ('tramo_mensajes_max', to_jsonb(0))`)) ?? ''), 'el punto fresco (30 a 600 s) y el tope de mensajes (1 a 20) también');
    await cfg('tramo_geocerca_m', 400);
    await punto(uIndep, a300);
    ok((await paso(uIndep, l1.id, 'at_pickup')).ok, 'con 400 m, a 300 m: llegó');
    await cfg('tramo_geocerca_m', null);
    ok((await evento(l1.id, 'at_pickup'))?.punto === true, 'el paso guardó su punto (el de la base, no uno que mande el teléfono)');
    await E.pruebaTramo(uIndep, l1.id, 'recogida', await foto(uIndep, { leg: l1.id }));
    ok((await paso(uIndep, l1.id, 'picked_up', { bolsa: { revisados: 1, total: 1 } })).ok, 'recogió («Recogí» no lleva geocerca: el código y la foto)');
    await capturar(l1.id);
    await punto(uIndep, rec);   // sigue en la recogida
    const enRec = await paso(uIndep, l1.id, 'at_dropoff');
    ok(!enRec.ok && /lejos del lugar/.test(enRec.msg.es), `«Llegué» desde la recogida (el lugar de la entrega es otro): «${msg(enRec)}»`);
    await suelta(`update driver_profiles set online = false where user_id = $1::uuid`, [uIndep]);
    const off = await paso(uIndep, l1.id, 'at_dropoff');
    ok(!off.ok && /Necesitamos tu ubicación/.test(off.msg.es), `desconectado (su punto no cuenta): «${msg(off)}»`);
    // Quien ya no puede repartir (fila no activa, suspensión o baneo) recibe SU texto, no «acércate» ni «activa la ubicación» (delivery_legs_dueno).
    await atrasar(`update delivery_drivers set status = 'removed' where id = $1::bigint`, [indep]);
    const fuera = await paso(uIndep, l1.id, 'at_dropoff');
    ok(!fuera.ok && /soporte te llama/.test(fuera.msg.es) && /support will call you/.test(fuera.msg.en), `fuera del equipo, lejos y sin punto: «${msg(fuera)}»`);
    await atrasar(`update delivery_drivers set status = 'active' where id = $1::bigint`, [indep]);
    await suelta(`update driver_profiles set online = true where user_id = $1::uuid`, [uIndep]);
    await enElLugar(uIndep, l1.id, 'dropoff');
    ok((await paso(uIndep, l1.id, 'at_dropoff')).ok, 'en la entrega, con su punto fresco: «Llegué»');
    const salto = await paso(uOtroRep, l1.id, 'returning');
    ok(!salto.ok && /Ese viaje no existe/.test(salto.msg.es), `otro repartidor no mueve el tramo (antes que la geocerca): «${msg(salto)}»`);
    // El fijo de un negocio (sin punto que mandar) no tiene geocerca: control de que la regla es solo del independiente.
    const e1 = await nuevo({ userId: pide, negocio: NEG }, { tipo: 'deliver', paga: 'business' });
    const [f1] = await tramos(e1.id);
    await abrir(e1.id, f1.id); await asignar(f1.id, fijo);
    await punto(uFijo, P.oeste);
    ok((await paso(uFijo, f1.id, 'at_pickup')).ok, 'control: el fijo del negocio, lejos, marca «Llegué al lugar» (sin geocerca; LAUNCH → 9w-10)');

    console.log('\n2. «Nadie recibe»: 5 minutos y un intento de contacto desde «Llegué»');
    const sinIntento = await paso(uIndep, l1.id, 'returning');
    ok(!sinIntento.ok && /Espera 5 minutos/.test(sinIntento.msg.es), `recién llegado: «${msg(sinIntento)}»`);
    await cincoMinutos(l1.id);
    const sin2 = await paso(uIndep, l1.id, 'returning');
    ok(!sin2.ok && /Primero escríbele o llámale/.test(sin2.msg.es) && /First message or call/.test(sin2.msg.en), `5 minutos sin escribir ni llamar: «${msg(sin2)}»`);
    await intento(uIndep, l1.id, 'afuera');
    await atrasar(`update delivery_leg_contacts set at = now() - interval '8 minutes' where leg_id = $1::bigint`, [l1.id]);
    ok(!(await paso(uIndep, l1.id, 'returning')).ok, 'un mensaje de ANTES de llegar a la puerta no cuenta');
    // 9w-12j4 · Tocar «Llamar» solo deja el intento «intent» (llamada_intentar): si nadie marcó, NO cuenta. Cuenta la llamada que de verdad se marcó (claimed_at)
    // y a quien recibe en ese lugar (en la puerta, la persona de la entrega; no quien pidió).
    // rep12i1 · call_ref pide 8 a 200 caracteres: con «ref-d-<id>» un tramo de un dígito (base recién hecha, CI 48274217972) no cabía.
    const llamada = (leg, u, a, h, marcada) => atrasar(marcada
      ? `insert into masked_calls (city_id, leg_id, operation_id, caller_role, caller_user, callee_role, caller_hash, provider, expires_at, status, claimed_at, call_ref, ended_at)
           select city_id, id, operation_id, 'driver', $2::uuid, $3, repeat($4, 64), 'simulador', now(), 'missed', now(), 'ref-' || $4 || '-tramo-' || id, now() from delivery_legs where id = $1::bigint`
      : `insert into masked_calls (city_id, leg_id, operation_id, caller_role, caller_user, callee_role, caller_hash, provider, expires_at)
           select city_id, id, operation_id, 'driver', $2::uuid, $3, repeat($4, 64), 'simulador', now() from delivery_legs where id = $1::bigint`, [leg, u, a, h]);
    await llamada(l1.id, uIndep, 'requester', 'c', false);   // en este Mandao la entrega es a quien lo pidió (requester); en el origen recibe Rosa (counterpart)
    const soloToque = await paso(uIndep, l1.id, 'returning');
    ok(!soloToque.ok && /Primero escríbele o llámale/.test(soloToque.msg.es), `solo tocó «Llamar» y nadie marcó (llamada «intent»): no cuenta: «${msg(soloToque)}»`);
    ok((await TR.contactoDelViaje(uIndep, l1.id)).intentos === 0, 'la pantalla tampoco la cuenta como intento');
    await llamada(l1.id, uIndep, 'counterpart', 'd', true);
    const aOtro = await paso(uIndep, l1.id, 'returning');
    ok(!aOtro.ok && /Primero escríbele o llámale/.test(aOtro.msg.es), `una llamada marcada, pero a la persona del origen (no a quien recibe en la puerta): no cuenta: «${msg(aOtro)}»`);
    await llamada(l1.id, uIndep, 'requester', 'a', true);   // la que de verdad se marcó, a quien recibe
    ok((await TR.contactoDelViaje(uIndep, l1.id)).intentos === 1, 'la llamada marcada a quien recibe cuenta (uno), no los toques ni la llamada a otro');
    // (dentro de UNA transacción la hora no corre: lo de antes de volver se pone un minuto antes, como pasaría)
    await atrasar(`update masked_calls set created_at = now() - interval '1 minute' where leg_id = $1::bigint`, [l1.id]);
    await punto(uIndep, P.sur);
    const lejosVuelve = await paso(uIndep, l1.id, 'returning');
    ok(!lejosVuelve.ok && /lejos del lugar/.test(lejosVuelve.msg.es), `con la llamada, pero ya lejos de la puerta: «${msg(lejosVuelve)}»`);
    await enElLugar(uIndep, l1.id, 'dropoff');
    ok((await paso(uIndep, l1.id, 'returning', { nota: 'No abrió nadie' })).ok, 'con la llamada pedida desde la puerta y en la puerta: vuelve al origen');
    const c1 = (await TR.contactoDelViaje(uIndep, l1.id));
    ok(c1.intentos === 0 && c1.quedan === 5 && c1.llamar.join() === 'requester', `de vuelta, los intentos cuentan desde que empezó la vuelta (${c1.intentos}); quedan ${c1.quedan} mensajes; «Llamar» sin el propio papel`);

    console.log('\n3. Escribir desde el viaje: frases fijas, con su tope, a quien tiene la app');
    const libre = await TR.escribirTramo(uIndep, l1.id, 'Llámame al 570 555 0101');
    ok(!libre.ok && /Elige qué decirle/.test(libre.msg.es), `texto libre (un teléfono): «${libre.ok ? 'pasó' : libre.msg.es}»`);
    ok(/tramo: mensaje/.test((await falla(`select * from tramo_escribir($1::bigint, $2::uuid, 'hola')`, [l1.id, uIndep])) ?? ''), 'ni en la base: solo las frases de la lista');
    const ajeno = await TR.escribirTramo(uOtroRep, l1.id, 'afuera');
    ok(!ajeno.ok && /no existe/.test(ajeno.msg.es), 'otro repartidor no escribe por ese viaje');
    AV.length = 0;
    const w1 = await TR.escribirTramo(uIndep, l1.id, 'cinco');
    const aw = AV[0];
    ok(w1.ok && AV.length === 1 && aw.u === pide && aw.tpl === 'mandao_rep_msg' && aw.v.texto === 'Llego en unos 5 minutos.' && aw.v.texto_en === 'About 5 minutes out.', 'le llega a quien pidió el Mandao (mandao_rep_msg) con la frase en los dos idiomas');
    ok(aw?.v.repartidor?.es === 'Inés' && aw.v.repartidor.en === 'Inés' && aw.v.numero === m1.numero && aw.o.href === `/mandao?n=${m1.numero}`, 'con el nombre de pila del repartidor ({ es, en }), el número y el enlace a su Mandao');
    const fila = await v1(`select to_role, leg_status, kind, actor_id::text as a from delivery_leg_contacts where leg_id = $1::bigint order by delivery_leg_contacts.id desc limit 1`, [l1.id]);
    ok(fila.to_role === 'requester' && fila.leg_status === 'returning' && fila.kind === 'cinco' && fila.a === uIndep, 'queda anotado: a quién, en qué paso, qué frase y quién');
    ok(/delivery_leg_contacts es solo de inserción/.test((await falla(`update delivery_leg_contacts set kind = 'afuera' where leg_id = $1::bigint`, [l1.id])) ?? ''), 'solo inserción: no se cambia');
    ok(/delivery_leg_contacts es solo de inserción/.test((await falla(`delete from delivery_leg_contacts where leg_id = $1::bigint`, [l1.id])) ?? ''), 'ni se borra');
    for (let i = 0; i < 4; i++) await TR.escribirTramo(uIndep, l1.id, 'nadie');
    const tope = await TR.escribirTramo(uIndep, l1.id, 'nadie');
    const nTope = (await v1(`select count(*)::int as n from delivery_leg_contacts where leg_id = $1::bigint`, [l1.id])).n;
    ok(!tope.ok && /Ya mandaste los mensajes de este viaje/.test(tope.msg.es) && nTope === 6, `el séptimo mensaje del viaje (tope 6 de fábrica): «${tope.ok ? 'pasó' : tope.msg.es}»; quedan ${nTope} filas`);
    ok((await TR.contactoDelViaje(uIndep, l1.id)).quedan === 0, 'la pantalla sabe que ya no quedan (y ofrece «Llamar» o «Problema»)');
    await cfg('tramo_mensajes_max', 8);
    ok((await TR.escribirTramo(uIndep, l1.id, 'afuera')).ok, 'el equipo sube el tope en Configuración: escribe otra vez');
    await cfg('tramo_mensajes_max', null);
    // Doble toque: la base bloquea el tramo (for update) y cuenta adentro; aquí, en fila: el segundo ya ve el primero.
    ok(/tope de mensajes/.test((await falla(`select * from tramo_escribir($1::bigint, $2::uuid, 'nadie')`, [l1.id, uIndep])) ?? ''), 'pasado el tope, la base dice que no (también a un segundo toque)');
    // El Envío de un negocio: el mensaje le llega al negocio, en su panel.
    await atrasar(`update delivery_legs set status = 'at_dropoff', at_dropoff_at = now() where id = $1::bigint`, [f1.id]);
    AV.length = 0;
    const wn = await TR.escribirTramo(uFijo, f1.id, 'afuera');
    ok(wn.ok && AV[0]?.n === NEG && AV[0].tpl === 'biz_env_rep_msg' && AV[0].o.href === `/panel/${NEG}/hoy`, 'en un Envío, el mensaje le llega al negocio (biz_env_rep_msg, su panel)');
    await atrasar(`update delivery_legs set status = 'accepted' where id = $1::bigint`, [f1.id]);
    const yaNo = await TR.escribirTramo(uFijo, f1.id, 'afuera');
    ok(!yaNo.ok && /ya no se manda/.test(yaNo.msg.es), `en «aceptado» (todavía no llega) no se escribe: «${yaNo.ok ? 'pasó' : yaNo.msg.es}»`);

    console.log('\n4. «Nadie en el origen»: se deja en la puerta con la foto y lo decide una persona');
    // El tramo 1 está volviendo. La vuelta del Mandao se retuvo al «Nadie recibe» (lo que hace repTramoPaso).
    await MB.retenerVuelta(l1.id);
    await enElLugar(uIndep, l1.id, 'pickup');
    const sinFoto = await TR.nadieEnOrigen(uIndep, l1.id);
    ok(!sinFoto.ok && /Toma la foto al devolverlo/.test(sinFoto.msg.es), `sin la foto: «${sinFoto.ok ? 'pasó' : sinFoto.msg.es}»`);
    await E.pruebaTramo(uIndep, l1.id, 'devuelto', await foto(uIndep, { leg: l1.id }));
    await atrasar(`update delivery_leg_contacts set at = now() - interval '1 minute' where leg_id = $1::bigint`, [l1.id]);
    await atrasar(`update masked_calls set created_at = now() - interval '1 minute' where leg_id = $1::bigint`, [l1.id]);
    await atrasar(`update delivery_legs set status_at = now() - interval '30 seconds' where id = $1::bigint`, [l1.id]);
    const sinInt = await TR.nadieEnOrigen(uIndep, l1.id);
    ok(!sinInt.ok && /Primero escríbele o llámale/.test(sinInt.msg.es), `con foto, pero sin intento desde que empezó la vuelta: «${sinInt.ok ? 'pasó' : sinInt.msg.es}»`);
    // Revisión (Fable) · El tope de mensajes ya está lleno y todavía no hay intento en la vuelta: el mensaje que la base exige pasa (uno), para que sin
    // «Llamar» (sin proveedor de voz) el repartidor no se quede con el paquete; con el intento hecho, el tope vuelve a mandar.
    const c2 = await TR.contactoDelViaje(uIndep, l1.id);
    const lleno = (await v1(`select count(*)::int as n from delivery_leg_contacts where leg_id = $1::bigint`, [l1.id])).n;
    const debido = await TR.escribirTramo(uIndep, l1.id, 'nadie'), demas = await TR.escribirTramo(uIndep, l1.id, 'nadie');
    ok(lleno >= 6 && c2.intentos === 0 && c2.quedan === 1 && debido.ok && !demas.ok && /Ya mandaste los mensajes/.test(demas.msg.es) && (await TR.contactoDelViaje(uIndep, l1.id)).quedan === 0,
      `con el tope lleno (${lleno}) y sin intento en la vuelta: el mensaje que la regla exige pasa (${debido.ok ? 'sí' : debido.msg.es}), el siguiente no`);
    await atrasar(`update delivery_leg_contacts set at = now() - interval '1 minute' where leg_id = $1::bigint`, [l1.id]);
    const sinInt2 = await TR.nadieEnOrigen(uIndep, l1.id);
    ok(!sinInt2.ok && /Primero escríbele o llámale/.test(sinInt2.msg.es), 'control: un mensaje de antes de la vuelta sigue sin contar');
    // El intento de la vuelta, ahora con una llamada.
    await llamada(l1.id, uIndep, 'counterpart', 'e', false);
    const toqueO = await TR.nadieEnOrigen(uIndep, l1.id);
    ok(!toqueO.ok && /Primero escríbele o llámale/.test(toqueO.msg.es), `en la vuelta, tocar «Llamar» sin marcar tampoco es el intento: «${toqueO.ok ? 'pasó' : toqueO.msg.es}»`);
    await llamada(l1.id, uIndep, 'requester', 'f', true);   // marcada, pero a quien pidió: en el origen recibe Rosa
    const aOtroO = await TR.nadieEnOrigen(uIndep, l1.id);
    ok(!aOtroO.ok && /Primero escríbele o llámale/.test(aOtroO.msg.es), 'una llamada marcada a quien pidió (en el origen recibe la otra persona): tampoco cuenta');
    await llamada(l1.id, uIndep, 'counterpart', 'b', true);   // marcada, a quien recibe en el origen
    await enElLugar(uIndep, l1.id, 'dropoff');
    const lejosO = await TR.nadieEnOrigen(uIndep, l1.id);
    ok(!lejosO.ok && /lejos del lugar/.test(lejosO.msg.es), `todavía en la entrega (lejos del origen): «${lejosO.ok ? 'pasó' : lejosO.msg.es}»`);
    ok(!(await TR.nadieEnOrigen(uOtroRep, l1.id)).ok, 'otro repartidor: no');
    await enElLugar(uIndep, l1.id, 'pickup');
    AV.length = 0; COLA.length = 0;
    const cap0 = PAGOS.filter((p) => p.que === 'capturar').length;
    // 9w-12j4 · Ya hay una incidencia «otro» abierta de esta operación (otro problema del mismo envío): la nota de «Nadie en el origen» se AGREGA a la suya (antes se
    // perdía: on conflict do nothing), y si la cola falla, se dice en el registro del servidor (antes se callaba) sin deshacer el «Devuelto».
    const previa = (await v1(`insert into delivery_incidents (operation_id, driver_user, driver_id, business_id, city_id, kind, note)
      select l.operation_id, $2::uuid, l.driver_id, null, l.city_id, 'otro', '{"es":"El repartidor reportó otro problema con este envío.","en":"The driver reported another problem with this delivery."}'::jsonb
        from delivery_legs l where l.id = $1::bigint returning id::text as id`, [l1.id, uIndep])).id;
    COLA.falla = true;
    const logsCola = []; const consolaError = console.error; console.error = (...a) => { logsCola.push(a.join(' ')); };
    let no1; try { no1 = await TR.nadieEnOrigen(uIndep, l1.id); } finally { console.error = consolaError; COLA.falla = false; }
    ok(no1.ok, `en el origen, con la foto y la llamada: ${no1.ok ? 'listo' : no1.msg.es}`);
    ok(logsCola.some((l) => /nadie en el origen, tramo \d+: la incidencia \d+ no llegó a la cola: cola caída/.test(l)), 'la incidencia que no llega a la cola se dice en el registro del servidor (no se calla), y el tramo igual queda «Devuelto»');
    const ev = await evento(l1.id, 'returned');
    ok((await X.estado(l1.id)) === 'returned' && ev?.detail?.nadie_origen === true && /Nadie en el origen/.test(ev.note ?? '') && ev.punto, 'el tramo queda «Devuelto» con su nota, su detalle {nadie_origen} y su punto');
    const inc = await v1(`select i.id::text, i.kind, i.status, i.driver_user::text as u, i.note from delivery_incidents i join delivery_legs l on l.operation_id = i.operation_id where l.id = $1::bigint and i.status = 'open'`, [l1.id]);
    ok(inc?.kind === 'otro' && inc.u === uIndep && /lo cobrado de la vuelta no se tocó/.test(inc.note.es) && /return charge was not touched/.test(inc.note.en), 'se abre la incidencia del equipo (ES/EN: qué pasó y que una persona decide)');
    ok(inc?.id === previa && inc.note.es.startsWith('El repartidor reportó otro problema con este envío.\n') && inc.note.es.includes('Nadie recibió en la entrega ni en el origen')
      && inc.note.en.startsWith('The driver reported another problem with this delivery.\n') && inc.note.en.includes('No one received delivery'), 'con una incidencia «otro» ya abierta, es la MISMA (una sola) y su nota conserva lo anterior y agrega esta (ES y EN)');
    ok(COLA.length === 1 && COLA[0].id === inc?.id && COLA[0].alta === true, 'a la cola «entrega», con prioridad alta');
    ok(AV.length === 1 && AV[0].u === pide && AV[0].tpl === 'mandao_nadie_origen' && AV[0].v.numero === m1.numero, 'quien pidió recibe su aviso (mandao_nadie_origen), una vez');
    // Lo que sigue en repTramoPaso, igual que cualquier «Devuelto»: cobrar la vuelta retenida y asentar.
    await MB.trasDevolver(l1.id); await RD.asentarEntrega(l1.id);
    const vc = await v1(`select status, amount_cents as m from leg_charges where leg_id = $1::bigint and kind = 'return' order by leg_charges.id desc limit 1`, [l1.id]);
    ok(vc?.status === 'captured' && PAGOS.filter((p) => p.que === 'capturar').length === cap0 + 1, 'el dinero es el de cualquier «Devuelto»: la vuelta se cobra (lo que el repartidor hizo)');
    ok((await v1(`select count(*)::int as n from leg_charge_refunds r join leg_charges c on c.id = r.charge_id where c.leg_id = $1::bigint`, [l1.id])).n === 0, 'y nada se devuelve solo: lo decide una persona en la incidencia');
    ok((await v1(`select count(*)::int as n from driver_ledger where leg_id = $1::bigint and kind = 'return_pay'`, [l1.id])).n === 1, 'el libro del repartidor: su vuelta (return_pay), una vez');
    AV.length = 0; COLA.length = 0;
    const no2 = await TR.nadieEnOrigen(uIndep, l1.id);
    ok(!no2.ok && /ya terminó/.test(no2.msg.es) && AV.length === 0 && COLA.length === 0, `el segundo toque (otra pestaña): «${no2.ok ? 'pasó' : no2.msg.es}», sin otro aviso ni otra cola`);
    ok((await v1(`select count(*)::int as n from delivery_incidents i join delivery_legs l on l.operation_id = i.operation_id where l.id = $1::bigint`, [l1.id])).n === 1, 'una sola incidencia');
    ok(/ya terminó/.test((await falla(`select tramo_nadie_origen($1::bigint, $2::uuid)`, [l1.id, uIndep])) ?? ''), 'ni en la base');
    // El fijo de un Envío del negocio: sin geocerca, con su intento; el aviso es al negocio.
    await atrasar(`update delivery_legs set status = 'returning', status_at = now() where id = $1::bigint`, [f1.id]);
    await atrasar(`update delivery_leg_contacts set at = now() - interval '1 minute' where leg_id = $1::bigint`, [f1.id]);   // su mensaje fue en la puerta, antes de volver
    await E.pruebaTramo(uFijo, f1.id, 'devuelto', await foto(uFijo, { leg: f1.id })).catch(() => null);
    ok(/falta un intento/.test((await falla(`select tramo_nadie_origen($1::bigint, $2::uuid)`, [f1.id, uFijo])) ?? ''), 'el fijo también necesita su intento desde que empezó la vuelta');
    await intento(uFijo, f1.id, 'cinco');
    AV.length = 0;
    const nf = await TR.nadieEnOrigen(uFijo, f1.id);
    ok(nf.ok && AV.some((a) => a.n === NEG && a.tpl === 'biz_env_nadie_origen'), `el fijo, lejos (sin geocerca): ${nf.ok ? 'listo' : nf.msg.es}; el negocio recibe su aviso`);

    console.log('\n5. La vuelta que nadie toma: solo se suelta la vuelta; la ida sigue cobrada');
    const { r: m5 } = await pedir(pide, base(pide, rosa, dir, { vuelta: true }));
    ok(m5.ok, `un Mandao con vuelta: ${m5.ok ? m5.numero : m5.msg.es}`);
    const [a5, b5] = await legs(m5.numero);
    await hastaLaPuerta(a5.id, otroRep, uOtroRep);
    const k = (await v1(`select code from delivery_leg_codes where leg_id = $1::bigint`, [a5.id])).code;
    ok((await E.codigoTramo(uOtroRep, a5.id, k)).ok && (await paso(uOtroRep, a5.id, 'delivered')).ok, 'Omar entrega la ida con el código');
    await RD.asentarEntrega(a5.id);
    const cobroIda = async () => v1(`select id::text, status, amount_cents as m from leg_charges where leg_id = $1::bigint and kind = 'leg' order by leg_charges.id desc limit 1`, [a5.id]);
    const libroIda = async () => v1(`select count(*)::int as n, coalesce(sum(amount_cents), 0)::int as s, coalesce(max(id), 0)::text as ult from driver_ledger where leg_id = $1::bigint`, [a5.id]);
    const ida0 = await cobroIda(), lib0 = await libroIda();
    ok(ida0?.status === 'captured' && lib0.n >= 1 && lib0.s > 0, `la ida, cobrada (${ida0?.m} ¢) y en el libro de Omar (${lib0.n} asiento/s, ${lib0.s} ¢)`);
    let b5s = (await legs(m5.numero))[1];
    if (['scheduled', 'waiting_counterpart'].includes(b5s.status)) { await abrir(await K.op(m5.numero), b5.id).catch(() => null); b5s = (await legs(m5.numero))[1]; }
    ok(['searching', 'offered'].includes(b5s.status), `la vuelta (tramo 2) busca repartidor (${b5s.status})`);
    ok((await v1(`select status from leg_charges where leg_id = $1::bigint and kind = 'leg' order by leg_charges.id desc limit 1`, [b5.id]))?.status === 'held', 'su cobro, retenido desde que se pidió');
    X.AVISOS.length = 0;
    await atrasar(`update delivery_searches set started_at = now() - interval '1 hour', deadline_at = now() - interval '1 second' where leg_id = $1::bigint and ended_at is null`, [b5.id]);
    await D.barrerDespacho();
    ok((await X.estado(b5.id)) === 'no_driver', 'nadie tomó la vuelta: «sin repartidor»');
    ok((await v1(`select status from leg_charges where leg_id = $1::bigint and kind = 'leg' order by leg_charges.id desc limit 1`, [b5.id]))?.status === 'released', 'el cobro de la vuelta se soltó');
    const ida1 = await cobroIda(), lib1 = await libroIda();
    ok(ida1.status === 'captured' && ida1.id === ida0.id && ida1.m === ida0.m, 'el de la ida sigue cobrado (el mismo, el mismo monto)');
    ok(lib1.n === lib0.n && lib1.s === lib0.s && lib1.ult === lib0.ult, 'y su asiento intacto (sin reverso ni asiento nuevo)');
    ok((await X.estado(a5.id)) === 'delivered', 'la ida sigue «Entregada»');
    const nad = X.AVISOS.filter((a) => /env_nadie/.test(a.tpl));
    ok(nad.length === 1 && nad[0].tpl === 'env_nadie_vuelta' && nad[0].u === pide && nad[0].v.num === m5.numero, `el aviso habla solo de la vuelta (${nad.map((a) => a.tpl).join(', ') || 'ninguno'})`);
    const t5 = await v1(`select body from notif_templates where key = 'env_nadie_vuelta'`);
    ok(/vuelta/.test(t5.body.es) && /La ida ya se entregó y se cobró/.test(t5.body.es) && !/^No encontramos repartidor para \{num\}\. No te cobramos/.test(t5.body.es) && /return trip/.test(t5.body.en), 'su texto: la ida se entregó y se cobró; la vuelta no (no dice «No te cobramos» a secas)');
    // Control: un Mandao sin vuelta que nadie toma sigue con el aviso de siempre.
    const { r: m6 } = await pedir(pide, base(pide, rosa, dir));
    const [a6] = await legs(m6.numero);
    X.AVISOS.length = 0;
    await atrasar(`update delivery_searches set started_at = now() - interval '1 hour', deadline_at = now() - interval '1 second' where leg_id = $1::bigint and ended_at is null`, [a6.id]);
    await D.barrerDespacho();
    ok(JSON.stringify(X.AVISOS.filter((a) => /env_nadie/.test(a.tpl)).map((a) => a.tpl)) === '["env_nadie"]', 'control: el tramo único que nadie toma sigue con env_nadie');
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cortó: ${e.stack ?? e}`);
  } finally {
    if (X) await X.cerrar();
  }
  console.log(`\n${fallas ? '✗' : '✓'} rep9w12i1: ${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
