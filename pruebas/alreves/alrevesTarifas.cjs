// Prueba al revés del bloque 9w-1 (3 dic; decisiones AZ y BA; plan repartidor-envios-mandao.md §8 9w-1): el repartidor como persona, sus fuentes, los
// términos del fijo, las tarifas y la cotización (0268). Dos partes:
//   A. La BASE se niega (en una transacción que se deshace al final; la base queda como estaba): editar, borrar o vaciar una tarifa, una zona, una hora
//      pico, el mal tiempo o una cotización falla; una zona o una hora pico no se cuelga de una tarifa hecha; una tarifa sin motivo o sin quién no entra;
//      el mal tiempo que vale es el que cubre ahora; una tarifa nueva no mueve una cotización hecha (y la siguiente sí la usa); ni una hora pasada ni una
//      cotización vencida; el mínimo se aplica sin la propina; el origen es el punto del repartidor en la base, el acercamiento tiene tope y no lo paga el
//      cliente; un fijo no ve ni responde los términos de otro, ni otro negocio los lee; aceptar o rechazar solo una propuesta abierta; la invitada ve lo
//      que le proponen antes de aceptar; al salir del equipo lo vigente se termina; un independiente no aparece en el equipo de ningún negocio (ni en sus
//      choferes), no puede tener negocio, necesita su perfil, es uno por persona, no queda en línea sin estar aprobado, su ciudad es la de su perfil, y el
//      Super Admin lo abre, lo suspende (y lo desconecta de verdad) y lo banea; dos cambios de tarifa a la vez no se pisan (dos conexiones).
//   B. Cada guardián nuevo (repartidorSinNegocioSupuesto, tarifaSoloInsercion, tarifaConMotivo, cotizacionManda, millasDelServidor) caza SU defecto
//      sembrado ([guardián] en la salida) y un control que no debe caer; se restaura siempre y los guardianes quedan limpios.
// Las líneas «Revisión de 9w-1 (n)» son los hallazgos de la revisión del bloque por otro modelo, cada uno con su caso.
// Uso: PRUEBAS_DB_CONT=… DATABASE_URL=… node pruebas/alreves/alrevesTarifas.cjs   (la parte A se salta en la pasada de solo textos)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

// ── A. La base ──
async function base() {
  if (SOLO_TEXTOS) return;
  if (!ENT.DBURL) { ok(false, 'falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); return; }
  console.log(`base: ${ENT.DB}`);
  const { cargar } = require('../lib/ts-servidor.cjs');
  const { Client } = require(path.join(R, 'apps/web/node_modules/pg'));
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  await C.query('begin');
  let sp = 0;
  const conSp = async (f) => { const n = `s${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  // Una cola: el código real a veces lanza consultas a la vez (Promise.all) y aquí todas van por UNA conexión con su savepoint.
  let cola = Promise.resolve();
  const enFila = (f) => { const p = cola.then(f); cola = p.catch(() => {}); return p; };
  const suelta = (...a) => enFila(() => conSp(() => C.query(...a)));
  const B = { db: () => ({ query: suelta }), tx: (f) => enFila(() => conSp(() => f(C))) };
  // ¿Falla? → el mensaje de la base (o null si no falló).
  const falla = async (q, p = []) => { try { await suelta(q, p); return null; } catch (e) { return String(e.message); } };
  const v1 = async (q, p = []) => (await suelta(q, p)).rows[0];
  const SIN_AUDITAR = { auditar: async () => {} };
  const otros = [];
  try {
    const t = await v1(`select id from delivery_rates where city_id = 'hzl' and effective_from <= now() order by effective_from desc, id desc limit 1`);
    if (!t) throw new Error('Hazleton no tiene tarifa: falta la semilla de pruebas (infra/pruebas/semilla/0066_tarifas.sql)');
    const ADM = (await v1(`select user_id::text as id from staff_members where role = 'admin' and status = 'active' order by user_id limit 1`)).id;
    const VALS = `250, 75, 400, 399, 3, 75, 1000, 150, 8, 40, 199, 249`;
    const COLS_T = `city_id, base_cents, per_mile_cents, floor_cents, fee_cents, fee_miles, fee_extra_cents, service_bp, service_min_cents, max_miles, accept_seconds, envio_fee_cents, mandao_fee_cents`;
    console.log('\nA1. Editar, borrar, vaciar o colgarle algo a una tarifa hecha falla');
    for (const [tb, q] of [
      ['delivery_rates', `update delivery_rates set per_mile_cents = 1 where id = ${t.id}`], ['delivery_rates', `delete from delivery_rates where id = ${t.id}`], ['delivery_rates', 'truncate delivery_rates cascade'],
      ['delivery_rate_zones', `update delivery_rate_zones set extra_cents = 0 where rate_id = ${t.id}`], ['delivery_rate_zones', `delete from delivery_rate_zones where rate_id = ${t.id}`],
      ['delivery_rate_peaks', `update delivery_rate_peaks set starts = '00:00' where rate_id = ${t.id}`], ['delivery_rate_peaks', `delete from delivery_rate_peaks where rate_id = ${t.id}`],
    ]) { const e = await falla(q); ok(e && /solo de inserción/.test(e), `${q.split(' ')[0]} en ${tb}: «${(e ?? 'pasó').slice(0, 70)}»`); }
    // Revisión de 9w-1 (1): una zona o una hora pico nueva sobre la tarifa VIGENTE cambiaba el precio sin versión, sin motivo y sin auditoría.
    const zonaVieja = await falla(`insert into delivery_rate_zones (rate_id, name, extra_cents, area) values ($1, 'Todo Hazleton', 2000, st_geogfromtext('SRID=4326;POLYGON((-76.1 40.8, -75.8 40.8, -75.8 41.1, -76.1 41.1, -76.1 40.8))'))`, [t.id]);
    ok(/nace con su tarifa/.test(zonaVieja ?? ''), `una zona nueva colgada de la tarifa vigente no entra: «${(zonaVieja ?? 'pasó').slice(0, 80)}»`);
    ok(/nace con su tarifa/.test((await falla(`insert into delivery_rate_peaks (rate_id, days, starts, ends) values ($1, '{0,1,2,3,4,5,6}', '00:00', '23:59')`, [t.id])) ?? ''), 'ni una hora pico');
    ok(/nace con su tarifa/.test((await falla(`insert into delivery_rate_zones (rate_id, name, extra_cents, area, created_at) values ($1, 'Todo Hazleton', 2000, st_geogfromtext('SRID=4326;POLYGON((-76.1 40.8, -75.8 40.8, -75.8 41.1, -76.1 41.1, -76.1 40.8))'), now())`, [t.id])) ?? ''), 'ni escribiendo la hora de la zona a mano');
    ok(/reason/.test((await falla(`insert into delivery_rates (${COLS_T}, created_by, reason) values ('hzl', ${VALS}, $1, '  ')`, [ADM])) ?? ''), 'una tarifa con motivo en blanco no entra');
    ok(/reason/.test((await falla(`insert into delivery_rates (${COLS_T}, created_by) values ('hzl', ${VALS}, $1)`, [ADM])) ?? ''), 'una tarifa sin motivo no entra');
    ok(/created_by/.test((await falla(`insert into delivery_rates (${COLS_T}, reason) values ('hzl', ${VALS}, 'Sin quién')`)) ?? ''), 'ni sin quién la puso');
    ok(/fin|check/.test((await falla(`insert into delivery_rate_weather (city_id, is_on, created_by, reason) values ('hzl', true, $1, 'Nieve sin hora de fin')`, [ADM])) ?? ''), 'mal tiempo sin hora de fin no entra');
    const w = await v1(`insert into delivery_rate_weather (city_id, is_on, ends_at, created_by, reason) values ('hzl', false, null, $1, 'Prueba al revés') returning id`, [ADM]);
    ok(/solo de inserción/.test((await falla(`update delivery_rate_weather set is_on = true where id = ${w.id}`)) ?? ''), 'el mal tiempo no se edita');
    // Revisión de 9w-1 (11): vale la decisión más nueva que CUBRE el momento, no la última que empezó.
    await suelta(`insert into delivery_rate_weather (city_id, is_on, starts_at, ends_at, created_by, reason) values ('hzl', true, now() - interval '3 hours', now() - interval '1 hour', $1, 'Prueba al revés: ya pasó')`, [ADM]);
    await suelta(`insert into delivery_rate_weather (city_id, is_on, starts_at, ends_at, created_by, reason) values ('hzl', true, now() - interval '5 hours', now() + interval '2 hours', $1, 'Prueba al revés: cubre ahora')`, [ADM]);
    ok((await v1(`select mal_tiempo_en('hzl', now()) as m`)).m === true, 'mal tiempo: vale el que cubre ahora aunque otro haya empezado después y ya terminó');
    await suelta(`insert into delivery_rate_weather (city_id, is_on, created_by, reason) values ('hzl', false, $1, 'Prueba al revés: se apaga')`, [ADM]);
    ok((await v1(`select mal_tiempo_en('hzl', now()) as m`)).m === false, 'y apagarlo después lo apaga');

    console.log('\nA2. Una tarifa nueva no mueve una cotización hecha');
    const COT = (m, extra = 'null, null', at = 'now()') => `select (q).* from (select cotizar_tramo('hzl', 'mandao', st_setsrid(st_makepoint(-75.979, 40.970), 4326)::geography, st_setsrid(st_makepoint(-75.995, 40.953), 4326)::geography, ${extra}, ${m}, 3219, 300, 0, ${at}, null) as q) x`;
    const q1 = await v1(COT(3219));
    ok(q1 && Number(q1.miles) === 2 && q1.driver_pay_cents === 400, `cotización hecha: 2.0 mi → $4.00 al repartidor (mínimo) (${q1?.driver_pay_cents})`);
    const nueva = await v1(`insert into delivery_rates (${COLS_T}, created_by, reason) values ('hzl', 300, 100, 400, 399, 3, 75, 1000, 150, 8, 40, 199, 249, $1, 'Prueba al revés: tarifa nueva') returning id`, [ADM]);
    ok((await falla(`insert into delivery_rate_zones (rate_id, name, extra_cents, area) values ($1, 'Centro', 200, st_geogfromtext('SRID=4326;POLYGON((-75.986 40.952, -75.964 40.952, -75.964 40.965, -75.986 40.965, -75.986 40.952))'))`, [nueva.id])) === null, 'control: una zona que nace con SU tarifa (misma transacción) sí entra');
    const q2 = await v1(COT(3219));
    const otra = await v1(`select * from delivery_quotes where id = $1`, [q1.id]);
    ok(q2.rate_id === nueva.id && q2.driver_pay_cents === 500, `la siguiente usa la tarifa nueva ($3.00 + 2 × $1.00 = ${q2.driver_pay_cents})`);
    ok(otra.rate_id === q1.rate_id && otra.driver_pay_cents === q1.driver_pay_cents && otra.customer_price_cents === q1.customer_price_cents && JSON.stringify(otra.lines) === JSON.stringify(q1.lines), 'la hecha sigue igual (tarifa, pago, precio, líneas)');
    ok(/solo de inserción/.test((await falla(`update delivery_quotes set driver_pay_cents = 1 where id = ${q1.id}`)) ?? ''), 'una cotización no se edita');
    ok(/solo de inserción/.test((await falla(`delete from delivery_quotes where id = ${q1.id}`)) ?? ''), 'ni se borra');
    ok((await falla(`update delivery_quotes set leg_id = 77 where id = ${q1.id}`)) === null, 'atar su tramo, una vez, sí');
    ok(/solo de inserción/.test((await falla(`update delivery_quotes set leg_id = 78 where id = ${q1.id}`)) ?? ''), 'pero no dos');
    ok(/solo de inserción/.test((await falla(`update delivery_quotes set leg_id = 77, driver_pay_cents = 1 where id = ${q2.id}`)) ?? ''), 'ni atarlo cambiando otra cosa');
    ok(/sin ruta/.test((await falla(`select cotizar_tramo('hzl', 'mandao', st_setsrid(st_makepoint(-75.979, 40.970), 4326)::geography, st_setsrid(st_makepoint(-75.995, 40.953), 4326)::geography, null, null, null, null, null, 0, now(), null)`)) ?? ''), 'sin la ruta del servidor no hay cotización');
    ok(/de ahora/.test((await falla(COT(3219, 'null, null', "now() - interval '1 hour'"))) ?? ''), 'ni con una hora pasada (la tarifa de antes no se elige a mano)');
    // Revisión de 9w-1 (13): una cotización vencida no se cobra.
    const T = cargar('apps/web/lib/reparto-tarifas.ts', { './db': B, './admin': SIN_AUDITAR, './ruta-servidor': { rutaServidor: async () => null, puntoValido: () => true }, './ruta': { puntoDelRepartidor: async () => null } });
    const vieja = await v1(`insert into delivery_quotes (city_id, rate_id, kind, pickup, dropoff, route_source, route_meters, trip_meters, trip_seconds, miles, trip_miles, minutes, peak, rain, lines,
        driver_pay_cents, customer_fee_cents, service_cents, customer_price_cents, platform_cents, expires_at)
      select city_id, rate_id, kind, pickup, dropoff, route_source, route_meters, trip_meters, trip_seconds, miles, trip_miles, minutes, peak, rain, lines,
        driver_pay_cents, customer_fee_cents, service_cents, customer_price_cents, platform_cents, now() - interval '1 minute' from delivery_quotes where id = $1 returning id::text`, [q1.id]);
    ok((await T.cotizacionGuardada(vieja.id)) === null && (await T.cotizacionGuardada(vieja.id, { aunVencida: true }))?.vencida === true && (await T.cotizacionGuardada(String(q1.id)))?.vencida === false,
      'una cotización vencida no se lee para cobrar (solo como historia, marcada vencida)');
    // Revisión 2 de 9w-1 (N1): la que nunca fue tramo pierde recogida y entrega a los ubic_retener_dias (la purga del barrido, una vez); lo demás queda.
    const copia = async (dias) => (await v1(`insert into delivery_quotes (city_id, rate_id, kind, pickup, dropoff, route_source, route_meters, trip_meters, trip_seconds, miles, trip_miles, minutes, peak, rain, lines,
        driver_pay_cents, customer_fee_cents, service_cents, customer_price_cents, platform_cents, expires_at)
      select city_id, rate_id, kind, pickup, dropoff, route_source, route_meters, trip_meters, trip_seconds, miles, trip_miles, minutes, peak, rain, lines,
        driver_pay_cents, customer_fee_cents, service_cents, customer_price_cents, platform_cents, now() - make_interval(days => $2) from delivery_quotes where id = $1 returning id::text`, [q1.id, dias])).id;
    const antigua = await copia(15), atada = await copia(15);
    await suelta(`update delivery_quotes set leg_id = 80 where id = $1::bigint`, [atada]);
    ok(/solo de inserción/.test((await falla(`update delivery_quotes set pickup = null, dropoff = null, purged_at = now() where id = $1::bigint`, [antigua])) ?? ''), 'vaciar recogida y entrega a mano (sin la purga): no');
    const aMano = (id, extraSet = '') => `do $f$ begin perform set_config('tl.cotizacion_purga', '1', true); update delivery_quotes set pickup = null, dropoff = null, purged_at = now()${extraSet} where id = ${Number(id)}; end $f$`;
    ok(/solo de inserción/.test((await falla(aMano(vieja.id))) ?? ''), 'ni con la marca de la purga una que venció hace un minuto (el plazo es ubic_retener_dias)');
    ok(/solo de inserción/.test((await falla(aMano(antigua, ', driver_pay_cents = 1'))) ?? ''), 'ni purgar cambiando otra cosa (los montos quedan)');
    const purgadas = await T.purgarCotizaciones();
    const pa0 = await v1(`select pickup is null as sin, dropoff is null as sin2, purged_at::text as purged_at, driver_pay_cents, customer_price_cents, route_meters from delivery_quotes where id = $1::bigint`, [antigua]);
    ok(purgadas >= 1 && pa0.sin && pa0.sin2 && pa0.purged_at && pa0.driver_pay_cents === q1.driver_pay_cents && pa0.customer_price_cents === q1.customer_price_cents && pa0.route_meters === q1.route_meters,
      `el barrido purga la que nunca fue tramo y venció hace 15 días: sin recogida ni entrega, con sus montos y su ruta medida (${purgadas} purgada(s))`);
    ok((await v1(`select (select pickup is not null from delivery_quotes where id = $1::bigint) and (select pickup is not null from delivery_quotes where id = $2::bigint)
                         and (select pickup is not null from delivery_quotes where id = $3::bigint) as quedan`, [atada, vieja.id, q1.id])).quedan,
      'control: la atada a un tramo, la vencida hace un minuto y la viva conservan sus puntos');
    ok(!!(await falla(`update delivery_quotes set leg_id = 81 where id = $1::bigint`, [antigua])), 'una purgada ya no se ata a un tramo');
    await T.purgarCotizaciones();
    ok((await v1(`select purged_at::text = $2 as igual from delivery_quotes where id = $1::bigint`, [antigua, pa0.purged_at])).igual, 'y la purga no la vuelve a tocar (una vez)');

    console.log('\nA3. El mínimo se aplica sin la propina; el cliente no paga el acercamiento');
    const args = await v1(`select string_agg(pg_get_function_arguments(p.oid), ' | ') as a from pg_proc p where p.proname in ('cotizacion_calcular', 'cotizar_tramo')`);
    ok(!/tip|propina/i.test(args.a), `ni cotizacion_calcular ni cotizar_tramo reciben propina (${args.a.length} letras de argumentos)`);
    const corta = (await v1(`select cotizacion_calcular(r, 0.4, 5, false, null, false, 0) as q from delivery_rates r where r.id = ${t.id}`)).q;
    const suma = corta.lines.filter((l) => l.k !== 'floor').reduce((a, l) => a + l.cents, 0);
    ok(corta.total === 400 && corta.lines.find((l) => l.k === 'floor')?.cents === 400 - suma, `viaje corto: «para llegar al mínimo» = $4.00 − ${suma} (la propina no cuenta)`);

    console.log('\nA4. Términos: un fijo no ve los de otro');
    const tel = require('../lib/telefono-libre.cjs');
    const nuevoTel = () => tel.telNuevo((q, p) => v1(q, p));
    const nuevoUsuario = async (n) => (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id`, [await nuevoTel(), n])).id;
    const ua = await nuevoUsuario('Ana'), ub = await nuevoUsuario('Beto'), uc = await nuevoUsuario('Ciro');
    // Revisión de 9w-1 (4): el origen tiene que ser el punto del repartidor en la base, el acercamiento tiene tope y el cliente no lo paga.
    await suelta(`insert into driver_profiles (user_id, city_id, display_name, online, last_geom) values ($1, 'hzl', 'Beto Prueba', true, st_setsrid(st_makepoint(-75.990, 40.960), 4326)::geography)`, [ub]);
    const EN = `'${ub}'::uuid, st_setsrid(st_makepoint(-75.990, 40.960), 4326)::geography`;
    ok(/origen/.test((await falla(COT(3219 + 3219, `'${ub}'::uuid, st_setsrid(st_makepoint(-75.700, 40.700), 4326)::geography`))) ?? ''), 'un origen que no es el punto del repartidor en la base: no se cotiza');
    ok(/origen/.test((await falla(COT(3219 + 3219, `null, st_setsrid(st_makepoint(-75.990, 40.960), 4326)::geography`))) ?? ''), 'ni un origen sin repartidor');
    const lejosRep = await falla(COT(3219 + 30000, EN));
    ok(/repartidor muy lejos/.test(lejosRep ?? ''), `el acercamiento tiene tope (el mismo de 8 mi): «${(lejosRep ?? 'pasó').slice(0, 70)}»`);
    const sinAcerca = await v1(COT(3219)), conAcerca = await v1(COT(3219 + 3219, EN));
    ok(conAcerca && conAcerca.customer_price_cents === sinAcerca.customer_price_cents && conAcerca.driver_pay_cents > sinAcerca.driver_pay_cents
      && conAcerca.platform_cents === conAcerca.customer_price_cents - conAcerca.driver_pay_cents && Number(conAcerca.trip_miles) === 2 && Number(conAcerca.miles) === 4,
      `2 mi de acercamiento: el repartidor cobra ${conAcerca?.driver_pay_cents} (sin él, ${sinAcerca.driver_pay_cents}); el cliente paga lo mismo, ${conAcerca?.customer_price_cents} (lo pone To'Latino)`);
    // Revisión 2 de 9w-1 (N1): el origen se comprueba y NO se guarda; queda de quién (driver_user) y cuánto manejó.
    const colsGeo = (await v1(`select string_agg(column_name, ',' order by column_name) as c from information_schema.columns where table_name = 'delivery_quotes' and udt_name = 'geography'`)).c;
    ok(conAcerca.driver_user === ub && sinAcerca.driver_user === null && colsGeo === 'dropoff,pickup' && !('origin' in conAcerca),
      `la cotización guarda quién (driver_user) y los metros, no dónde estaba el repartidor (puntos guardados: ${colsGeo})`);
    // Revisión 2 de 9w-1 (N5): si el repartidor se movió más de 100 m entre leer su punto y cotizar, cotizar() lo vuelve a leer UNA vez.
    const conPuntos = (puntos) => { let n = 0; const lib = cargar('apps/web/lib/reparto-tarifas.ts', { './db': B, './admin': SIN_AUDITAR,
      './ruta-servidor': { rutaServidor: async () => ({ metros: 3219 + 3219, viajeMetros: 3219, viajeSegundos: 300 }), puntoValido: () => true },
      './ruta': { puntoDelRepartidor: async () => puntos[Math.min(n++, puntos.length - 1)] } }); return { lib, veces: () => n }; };
    const LEJOS = { lat: 40.700, lng: -75.700 }, AQUI = { lat: 40.960, lng: -75.990 };
    const ARGS = { ciudad: 'hzl', tipo: 'mandao', recogida: { lat: 40.970, lng: -75.979 }, entrega: { lat: 40.953, lng: -75.995 }, repartidor: ub };
    const mv = conPuntos([LEJOS, AQUI]), rmv = await mv.lib.cotizar(ARGS);
    ok(rmv.ok && mv.veces() === 2 && rmv.cot.millas === 4, `se movió entre leer y cotizar: vuelve a leer su punto y cotiza (${mv.veces()} lecturas, ${rmv.ok ? rmv.cot.millas + ' mi' : JSON.stringify(rmv.msg)})`);
    const sg = conPuntos([LEJOS]), rsg = await sg.lib.cotizar(ARGS);
    ok(!rsg.ok && rsg.reintentar === true && sg.veces() === 2 && /moviendo/.test(rsg.msg.es) && /moving/.test(rsg.msg.en),
      `si se sigue moviendo: una sola vez más, y el error pide reintentar (ES/EN) (${sg.veces()} lecturas)`);
    const NEG = (await v1(`select id from businesses where id = 'sabor-dominicano'`))?.id ?? (await v1(`select id from businesses where city_id = 'hzl' order by id limit 1`)).id;
    const OTRO = (await v1(`select id from businesses where id <> $1 order by id limit 1`, [NEG])).id;
    const fijo = async (u, n) => (await v1(`insert into delivery_drivers (business_id, user_id, display_name, phone, status, accepted_at) values ($1, $2, $3, null, 'active', now()) returning id::text, city_id, kind`, [NEG, u, n]));
    const da = await fijo(ua, 'Ana Prueba'), db = await fijo(ub, 'Beto Prueba');
    ok(da.kind === 'fixed' && !!da.city_id, `una fila de fijo nace kind 'fixed' con la ciudad del negocio (${da.city_id})`);
    const OTRA_CIUDAD = (await v1(`select id from cities where id <> $1 order by id limit 1`, [da.city_id])).id;
    ok(/no se cambia/.test((await falla(`update delivery_drivers set city_id = $2 where id = $1::bigint`, [da.id, OTRA_CIUDAD])) ?? ''), 'la ciudad de una fila fija no se cambia a mano');
    const TE = cargar('apps/web/lib/repartidor-terminos.ts', { './db': B });
    const pa = await TE.proponerTerminos(NEG, ua, da.id, { turno: 'Lunes a viernes 5–10 PM', pagoCents: 500, periodo: 'weekly' });
    const pb = await TE.proponerTerminos(NEG, ub, db.id, { turno: 'Sábados', pagoCents: 650, periodo: 'biweekly' });
    ok(pa.ok && pb.ok, 'el negocio propone términos a cada uno');
    const ma = await TE.misTerminos(ua), mb = await TE.misTerminos(ub);
    ok(ma.length === 1 && ma[0].id === pa.id && mb.length === 1 && mb[0].id === pb.id, 'cada repartidor ve SOLO los suyos');
    const r1 = await TE.responderTerminos(ub, pa.id, true);
    ok(!r1.ok && /ya no está/.test(r1.msg.es) && !!r1.msg.en, 'Beto no puede aceptar los de Ana (ES/EN)');
    ok((await TE.terminosDeRepartidor(OTRO, da.id)) === null, 'otro negocio no lee los términos de Ana');
    ok((await TE.terminosDeRepartidor(NEG, da.id))?.length === 1, 'su negocio sí');
    const r2 = await TE.responderTerminos(ua, pa.id, true);
    ok(r2.ok && (await TE.misTerminos(ua))[0].estado === 'vigente', 'Ana acepta los suyos: vigentes');
    ok(/no se edita/.test((await falla(`update driver_terms set pay_per_delivery_cents = 1 where id = $1`, [pa.id])) ?? ''), 'lo acordado no se edita');
    ok(/nada se borra/.test((await falla(`delete from driver_terms where id = $1`, [pa.id])) ?? ''), 'ni se borra');
    // Revisión de 9w-1 (8): aceptar o rechazar solo una propuesta abierta, con la hora de la base.
    ok(/abierta/.test((await falla(`update driver_terms set rejected_at = now() where id = $1`, [pa.id])) ?? ''), 'una aceptada no se rechaza después');
    const rb = await TE.responderTerminos(ub, pb.id, false);
    ok(rb.ok && /abierta/.test((await falla(`update driver_terms set accepted_at = now() where id = $1`, [pb.id])) ?? ''), 'una rechazada no se acepta después');
    const pb2 = await TE.proponerTerminos(NEG, ub, db.id, { turno: 'Sábados y domingos', pagoCents: 700, periodo: 'weekly' });
    await suelta(`update driver_terms set accepted_at = '2001-01-01' where id = $1`, [pb2.id]);
    ok((await v1(`select accepted_at = now() as hoy from driver_terms where id = $1`, [pb2.id])).hoy, 'la hora de aceptar la pone la base (no una fecha escrita a mano)');
    const pa2 = await TE.proponerTerminos(NEG, ua, da.id, { turno: 'Lunes a viernes 5–10 PM', pagoCents: 550, periodo: 'weekly' });
    await TE.responderTerminos(ua, pa2.id, true);
    const est = (await TE.misTerminos(ua)).map((x) => x.estado).join(',');
    ok(est === 'vigente,terminada', `cambiar = otra fila que se acepta; la anterior queda terminada (${est})`);
    // Revisión de 9w-1 (10): quien aún no acepta la invitación ve lo que le proponen; al salir del equipo, lo vigente se termina.
    const telDora = await nuevoTel();
    const dd = await v1(`insert into delivery_drivers (business_id, display_name, phone, invite_code, invite_expires_at) values ($1, 'Dora Prueba', $2, 'QZ7K2M', now() + interval '7 days') returning id::text`, [NEG, telDora]);
    const pd = await TE.proponerTerminos(NEG, ua, dd.id, { turno: 'Viernes 6–11 PM', pagoCents: 600, periodo: 'weekly' });
    const vd = await TE.terminosDeInvitacion(telDora, 'qz7-k2m');
    ok(pd.ok && vd && vd.id === pd.id && vd.estado === 'propuesta', 'la invitada ve lo que le proponen ANTES de aceptar la invitación (con su código y su teléfono)');
    ok((await TE.terminosDeInvitacion(await nuevoTel(), 'QZ7K2M')) === null, 'con el código pero otro teléfono, nada');
    await suelta(`update delivery_drivers set status = 'removed', removed_at = now(), removed_reason = 'Prueba', online = false where id = $1::bigint`, [da.id]);
    const finA = (await TE.misTerminos(ua)).map((x) => x.estado).join(',');
    ok(finA === 'terminada,terminada', `al salir del equipo, sus términos vigentes se terminan (${finA})`);

    console.log('\nA5. Un independiente no es de ningún negocio');
    await suelta(`insert into driver_profiles (user_id, city_id, display_name) values ($1, 'hzl', 'Ciro Prueba')`, [uc]);
    ok(/fuente|check/.test((await falla(`insert into delivery_drivers (kind, business_id, user_id, display_name, status) values ('independent', $1, $2, 'Ciro', 'active')`, [NEG, uc])) ?? ''), 'un independiente con negocio no entra');
    ok(/perfil/.test((await falla(`insert into delivery_drivers (kind, user_id, display_name, status) values ('independent', $1, 'Ana', 'active')`, [ua])) ?? ''), 'un independiente sin perfil no entra');
    ok(/fuente|check/.test((await falla(`insert into delivery_drivers (kind, user_id, display_name, status) values ('fixed', $1, 'Ciro', 'active')`, [uc])) ?? ''), 'un fijo sin negocio no entra');
    const di = await v1(`insert into delivery_drivers (kind, user_id, display_name, status) values ('independent', $1, 'Ciro Prueba', 'active') returning id::text, city_id`, [uc]);
    ok(di && di.city_id === 'hzl', 'el independiente nace con la ciudad de su perfil');
    ok(/un_indep|duplicate/.test((await falla(`insert into delivery_drivers (kind, user_id, display_name, status) values ('independent', $1, 'Ciro Otra', 'active')`, [uc])) ?? ''), 'uno vivo por persona');
    ok(/no cumple/.test((await falla(`update driver_profiles set indep_status = 'active' where user_id = $1`, [uc])) ?? ''), 'hoy nadie pasa a independiente activo (faltan papeles, antecedentes y pagos: 9w-2 y 9w-5)');
    ok(/no pasa a independiente/.test((await falla(`update delivery_drivers set kind = 'independent', business_id = null where id = $1::bigint`, [db.id])) ?? ''), 'un fijo no se vuelve independiente');
    ok(/nada se borra/.test((await falla(`delete from delivery_drivers where id = $1::bigint`, [di.id])) ?? ''), 'una fuente no se borra (status = removed)');
    ok(!(await TE.proponerTerminos(NEG, ua, di.id, { turno: 'Siempre', pagoCents: 1, periodo: 'weekly' })).ok, 'a un independiente no se le proponen términos de negocio');
    ok(/fijo de ese negocio/.test((await falla(`insert into driver_terms (driver_id, business_id, city_id, shift, pay_per_delivery_cents, pay_period, proposed_by) values ($1::bigint, $2, 'hzl', 'Siempre', 1, 'weekly', $3)`, [di.id, NEG, ua])) ?? ''), 'ni por la base');
    const REP = cargar('apps/web/lib/repartidor.ts', { './repartidor-pase': require('../lib/pase-real.cjs')(B), './db': B, './cobros': {}, './config': {}, './ruta': {}, './cobro-tardio': { efectivoDecidido: async () => [] }, './dinero-comun': { usd: (n) => `$${n}` }, './reparto-comun': cargar('apps/web/lib/reparto-comun.ts') });
    const CH = cargar('apps/web/lib/chofer.ts', { './db': B, './viajes': {}, './transporte-comun': {} });
    const negocios = (await suelta(`select id from businesses order by id`)).rows.map((x) => x.id);
    let aparece = 0;
    for (const n of negocios) { const eq = await REP.repartidoresDe(n), ch = await CH.choferesDe(n); if (eq.some((x) => x.id === di.id) || ch.some((x) => x.id === di.id)) aparece++; }
    ok(aparece === 0, `Ciro no aparece en el equipo ni en los choferes de ninguno de los ${negocios.length} negocios`);
    ok((await REP.repartidoresDe(NEG)).some((x) => x.id === db.id), 'control: Beto sí aparece en el equipo de su negocio');
    ok(!(await REP.misEquipos(uc)).length, 'ni en «Mis equipos» de la app (eso es de los negocios)');
    // En línea: la fila independiente sigue al perfil, a «Pedidos independientes» y a la aprobación (revisión de 9w-1, 5).
    const enLinea = async () => (await v1(`select online from delivery_drivers where id = $1::bigint`, [di.id])).online;
    await suelta(`update driver_profiles set online = true, last_geom = st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography where user_id = $1`, [uc]);
    ok(!(await enLinea()), 'en línea sin «Pedidos independientes»: la fila independiente no queda en línea');
    await suelta(`update driver_profiles set indep_receiving = true where user_id = $1`, [uc]);
    ok(!(await enLinea()), 'con «Pedidos independientes» pero SIN aprobar: tampoco (no nace en línea sin estar aprobado)');
    // Para lo que sigue, alguien que sí cumple (9w-2 y 9w-5 redefinen la regla; aquí, solo dentro de esta transacción que se deshace).
    await suelta(`create or replace function driver_indep_requisitos(u uuid) returns boolean language sql stable as $f$ select u is not null $f$`);
    await suelta(`update driver_profiles set indep_status = 'active' where user_id = $1`, [uc]);
    ok(await enLinea(), 'aprobado, en línea y con «Pedidos independientes»: en línea (la aprobación también la sigue la fila)');
    await suelta(`update delivery_drivers set online = false where id = $1::bigint`, [di.id]);
    ok(await enLinea(), 'el interruptor por fila no es el del independiente: la fila sigue al perfil (apagarse es apagar el perfil)');
    // Revisión de 9w-1 (9): la ciudad del independiente sigue a su perfil.
    await suelta(`update driver_profiles set city_id = $2 where user_id = $1`, [uc, OTRA_CIUDAD]);
    ok((await v1(`select city_id from delivery_drivers where id = $1::bigint`, [di.id])).city_id === OTRA_CIUDAD, `la ciudad del independiente sigue a su perfil (${OTRA_CIUDAD})`);
    await suelta(`update driver_profiles set city_id = 'hzl' where user_id = $1`, [uc]);
    // Revisión de 9w-1 (2 y 3): Super Admin › Repartidores abre, suspende y banea al independiente, y la sanción SÍ lo desconecta.
    const dc = await fijo(uc, 'Ciro Prueba');
    await suelta(`update delivery_drivers set online = true where id = $1::bigint`, [dc.id]);
    const ADMIN = cargar('apps/web/lib/repartidor-admin.ts', { './db': B, './admin': SIN_AUDITAR, './reclamos': cargar('apps/web/lib/reclamos.ts', { './db': B, './visible-publico': cargar('apps/web/lib/visible-publico.ts') }), './reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), './avisos': { avisar: async () => {}, avisarNegocio: async () => {} } });
    const S = { id: ua, role: 'admin', cities: [], puede: () => true };
    const r360 = await ADMIN.rep360(S, uc);
    ok(r360 && r360.equipos.some((e) => e.id === di.id && e.negocio === null && e.negocioId === null), 'Super Admin › Repartidores abre al independiente (su fila sale sin negocio)');
    ok((await ADMIN.listaRepartidores(S, { q: 'Ciro', est: '', antes: null })).filas.some((f) => f.id === uc), 'y lo lista');
    const su = await ADMIN.sancionar(S, uc, 'suspension', 3, 'Prueba al revés: suspensión', null);
    const pf = await v1(`select online, last_geom from driver_profiles where user_id = $1`, [uc]);
    ok(su.ok && !pf.online && pf.last_geom === null && !(await enLinea()) && !(await v1(`select online from delivery_drivers where id = $1::bigint`, [dc.id])).online,
      `suspenderlo lo desconecta: perfil fuera de línea y sin punto, la fila independiente y la fija fuera de línea (${su.ok ? 'ok' : su.mensaje})`);
    await suelta(`update driver_profiles set online = true where user_id = $1`, [uc]);
    await suelta(`update delivery_drivers set online = true where id = $1::bigint`, [dc.id]);
    ok(!(await v1(`select online from driver_profiles where user_id = $1`, [uc])).online && !(await enLinea()) && !(await v1(`select online from delivery_drivers where id = $1::bigint`, [dc.id])).online,
      'suspendido no vuelve a línea: ni el perfil, ni la fila independiente, ni el interruptor de la fila fija');
    const ba = await ADMIN.sancionar(S, uc, 'baneo', 0, 'Prueba al revés: baneo', null);
    const pb3 = await v1(`select online, indep_status from driver_profiles where user_id = $1`, [uc]);
    ok(ba.ok && !pb3.online && pb3.indep_status === 'suspended' && (await v1(`select count(*)::int as n from delivery_drivers where user_id = $1 and status <> 'removed'`, [uc])).n === 0,
      `banearlo: sale de todas sus fuentes y el independiente queda suspendido (${ba.ok ? pb3.indep_status : ba.mensaje})`);
    // Revisión 2 de 9w-1 (N6): levantar el baneo lo deja en pausa (él vuelve a prender sus pedidos), nunca activo directo.
    const sb = (await v1(`select id::text from driver_sanctions where user_id = $1 and kind = 'baneo' and lifted_at is null`, [uc])).id;
    const lv = await ADMIN.levantarSancion({ id: ub, role: 'admin', cities: [], puede: () => true }, sb, 'Prueba al revés: se levanta el baneo');
    const pb4 = await v1(`select online, indep_status from driver_profiles where user_id = $1`, [uc]);
    ok(lv.ok && pb4.indep_status === 'paused' && !pb4.online, `levantar el baneo: el independiente pasa de suspendido a en pausa, no a activo (${lv.ok ? pb4.indep_status : lv.mensaje})`);

    console.log('\nA6. Dos cambios de tarifa a la vez no se pisan');
    // A la vez, de verdad: dos conexiones aparte (antes de que esta transacción tome el candado de la ciudad). La segunda espera mientras la primera no termina.
    const SA = { id: ADM, role: 'admin', cities: [], puede: () => true };
    const conexion = async () => { const c = new Client({ connectionString: ENT.DBURL }); await c.connect(); otros.push(c); await c.query('begin'); return c; };
    const libDe = (c) => cargar('apps/web/lib/reparto-tarifas.ts', { './db': { db: () => c, tx: (f) => f(c) }, './admin': SIN_AUDITAR, './ruta-servidor': { rutaServidor: async () => null, puntoValido: () => true }, './ruta': { puntoDelRepartidor: async () => null } });
    const C2 = await conexion(), C3 = await conexion();
    const vistaFuera = await libDe(C2).ultimaTarifa('hzl');
    const valsFuera = await libDe(C2).tarifaVigente('hzl');
    const pri = await libDe(C2).nuevaTarifa(SA, 'hzl', valsFuera, 'Prueba al revés: la primera', vistaFuera);
    let listo = false;
    const seg = libDe(C3).nuevaTarifa(SA, 'hzl', valsFuera, 'Prueba al revés: la segunda', vistaFuera).then((r) => { listo = true; return r; });
    await new Promise((r) => setTimeout(r, 800));
    ok(pri.ok && !listo, 'mientras la primera no termina, la segunda espera (el candado de la ciudad)');
    await C2.query('rollback');
    const r3 = await seg;
    ok(r3.ok, 'cuando la primera se deshace, la segunda entra (su versión sigue siendo la última)');
    await C3.query('rollback');
    const vista = await T.ultimaTarifa('hzl');
    const vals = await T.tarifaVigente('hzl');
    const T1 = await T.nuevaTarifa(SA, 'hzl', vals, 'Prueba al revés: con la versión que vi', vista);
    ok(T1.ok, `con la última versión que vio: entra (${T1.ok ? T1.id : JSON.stringify(T1.msg)})`);
    const T2 = await T.nuevaTarifa(SA, 'hzl', vals, 'Prueba al revés: con una versión vieja', vista);
    ok(!T2.ok && /Alguien cambió/.test(T2.msg.es) && /Someone changed/.test(T2.msg.en), 'con una versión que ya no es la última: no entra y lo dice (ES/EN)');
    ok((await v1(`select count(*)::int as n from delivery_rate_zones where rate_id = $1`, [T1.ok ? T1.id : 0])).n >= 1, 'la versión nueva copia las zonas de la última (nacen con ella)');
    // Revisión 2 de 9w-1 (N2): una tarifa nueva no empieza antes que una ya programada (la taparía sin avisar).
    const dia = (d) => new Date(Date.now() + d * 86_400_000).toISOString();
    const P = await T.nuevaTarifa(SA, 'hzl', vals, 'Prueba al revés: programada', T1.ok ? T1.id : null, { desde: dia(2) });
    ok(P.ok, 'una tarifa programada para dentro de 2 días entra');
    const P1 = await T.nuevaTarifa(SA, 'hzl', vals, 'Prueba al revés: antes de la programada', P.ok ? P.id : null, { desde: dia(1) });
    ok(!P1.ok && /Hay una tarifa programada para el \d{4}-\d\d-\d\d \d\d:\d\d; cámbiala a partir de esa fecha/.test(P1.msg.es) && /scheduled for/.test(P1.msg.en),
      `otra que empezaría antes que la programada: no entra y lo dice (ES/EN) («${P1.ok ? 'entró' : P1.msg.es}»)`);
    const P0 = await T.nuevaTarifa(SA, 'hzl', vals, 'Prueba al revés: desde ahora', P.ok ? P.id : null);
    ok(!P0.ok && /programada/.test(P0.msg.es), 'ni una «desde ahora» con una programada por delante');
    const Q = await T.nuevaTarifa(SA, 'hzl', vals, 'Prueba al revés: después de la programada', P.ok ? P.id : null, { desde: dia(3) });
    ok(Q.ok, 'control: a partir de la programada, sí');
    // Revisión 3 de 9w-1 (X1): una programada por error no congela la ciudad. Tope de 90 días, y anular una programada (sin editarla).
    const R2036 = await T.nuevaTarifa(SA, 'hzl', vals, 'Prueba al revés: tecleo 2036', Q.ok ? Q.id : null, { desde: '2036-01-01T12:00:00Z' });
    ok(!R2036.ok && /90 días/.test(R2036.msg.es) && /90 days/.test(R2036.msg.en), `una fecha tecleada mal (2036): no entra y lo dice (ES/EN) («${R2036.ok ? 'entró' : R2036.msg.es}»)`);
    ok(/delivery_rates_tope/.test((await falla(`insert into delivery_rates (${COLS_T}, effective_from, created_by, reason) values ('hzl', ${VALS}, '2036-01-01', $1, 'Prueba al revés: 2036 por la base')`, [ADM])) ?? ''), 'ni por la base (delivery_rates_tope)');
    const vigenteAntes = await T.ultimaTarifa('hzl');
    const anT1 = await T.anularTarifa(SA, 'hzl', T1.ok ? T1.id : '0', 'Prueba al revés: anular la vigente');
    ok(!anT1.ok && /ya entró en vigor/.test(anT1.msg.es) && /already in effect/.test(anT1.msg.en), 'una tarifa ya vigente no se anula (se cambia con una nueva) (ES/EN)');
    ok(/más de un minuto/.test((await falla(`insert into delivery_rate_voids (rate_id, city_id, created_by, reason) values ($1, 'hzl', $2, 'Prueba al revés: por la base')`, [T1.ok ? T1.id : 0, ADM])) ?? ''), 'ni por la base');
    const anQ = await T.anularTarifa(SA, 'hzl', Q.ok ? Q.id : '0', 'Prueba al revés: me equivoqué de fecha');
    const anP = await T.anularTarifa(SA, 'hzl', P.ok ? P.id : '0', 'Prueba al revés: me equivoqué de fecha');
    ok(anQ.ok && anP.ok && vigenteAntes === (Q.ok ? Q.id : null) && (await T.ultimaTarifa('hzl')) === (T1.ok ? T1.id : null), `anular las dos programadas: la última vuelve a ser la vigente (${await T.ultimaTarifa('hzl')})`);
    ok(!(await T.anularTarifa(SA, 'hzl', P.ok ? P.id : '0', 'Prueba al revés: otra vez')).ok, 'una anulada no se anula dos veces');
    ok(/solo de inserción/.test((await falla(`delete from delivery_rate_voids where rate_id = $1`, [P.ok ? P.id : 0])) ?? ''), 'y la anulación no se borra (solo de inserción)');
    const YA = await T.nuevaTarifa(SA, 'hzl', vals, 'Prueba al revés: inmediata tras anular', T1.ok ? T1.id : null);
    ok(YA.ok, `con las programadas anuladas, una tarifa inmediata entra (${YA.ok ? YA.id : JSON.stringify(YA.msg)})`);
    const ahora = await v1(COT(3219));
    const anuladas = (await v1(`select count(*)::int as n from delivery_rate_voids where rate_id in ($1, $2)`, [P.ok ? P.id : 0, Q.ok ? Q.id : 0])).n;
    ok(ahora && ahora.rate_id === (YA.ok ? YA.id : null) && anuladas === 2, `la cotización usa la inmediata (${ahora?.rate_id}); las dos anuladas quedan con su registro y no las lee nadie (guardián tarifaConMotivo)`);
    // Revisión 4 de 9w-1 (M2): la cotización es de ahora: ni una hora futura (con la que se elegiría a mano una tarifa programada).
    ok(/de ahora/.test((await falla(COT(3219, 'null, null', "now() + interval '3 days 1 hour'"))) ?? ''), 'una cotización con hora futura no se hace (solo p_at = now())');
    // Revisión 4 de 9w-1 (M1): una programada que entra en vigor en menos de un minuto ya no se anula (margen contra la carrera con una cotización).
    const pronto = await T.nuevaTarifa(SA, 'hzl', vals, 'Prueba al revés: en 30 segundos', YA.ok ? YA.id : null, { desde: new Date(Date.now() + 30_000).toISOString() });
    const anPronto = pronto.ok ? await T.anularTarifa(SA, 'hzl', pronto.id, 'Prueba al revés: demasiado tarde') : null;
    ok(pronto.ok && anPronto && !anPronto.ok && /menos de un minuto/.test(anPronto.msg.es) && /less than a minute/.test(anPronto.msg.en), 'una que entra en vigor en 30 s ya no se anula (ES/EN)');
    ok(/más de un minuto/.test((await falla(`insert into delivery_rate_voids (rate_id, city_id, created_by, reason) values ($1, 'hzl', $2, 'Prueba al revés: por la base')`, [pronto.ok ? pronto.id : 0, ADM])) ?? ''), 'ni por la base');
  } catch (e) {
    ok(false, `la parte A se cortó: ${e.stack || e.message}`);
  } finally {
    for (const c of otros) { await c.query('rollback').catch(() => {}); await c.end().catch(() => {}); }
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
}

// ── B. Los guardianes ──
const MIG = 'packages/db/migrations/0268_repartidor_tarifas_cotizacion.sql', LT = 'apps/web/lib/reparto-tarifas.ts', LR = 'apps/web/lib/ruta-servidor.ts', TE = 'apps/web/lib/repartidor-terminos.ts', RP = 'apps/web/lib/repartidor.ts', FO = 'apps/web/app/api/repartidor/foto/route.ts';
// 9w-12e · delivery_quotes_antes la redefine 0286 (la retención del viaje): los casos que la rompen van a su ÚLTIMA definición.
const QA = require('../lib/ultima-fn.cjs').archivoUltimaFn('delivery_quotes_antes');
const ANCLA_TE = 'const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });';
const extra = (q) => `${ANCLA_TE}\nexport const sembrado = () => \`${q}\`;`;
// [guardián, forma, archivo, texto a cambiar, defecto, debe caer]
const casos = [
  ['repartidorSinNegocioSupuesto', 'proponer términos sin acotar a un fijo', TE, "from delivery_drivers d where d.id = $1::bigint and d.kind = 'fixed' returning id::text`", 'from delivery_drivers d where d.id = $1::bigint returning id::text`', true],
  ['repartidorSinNegocioSupuesto', 'salir del equipo sin acotar a un fijo', RP, "and status = 'active' and kind = 'fixed'`", "and status = 'active'`", true],
  ['repartidorSinNegocioSupuesto', 'una consulta nueva por persona que da por hecho el negocio', TE, ANCLA_TE, extra("select business_id from delivery_drivers where user_id = $1 and status = 'active'"), true],
  ['repartidorSinNegocioSupuesto', 'la base sin la regla fijo/independiente', MIG, "add constraint delivery_drivers_fuente check ((kind = 'independent') = (business_id is null));", "add constraint delivery_drivers_fuente check (kind in ('fixed', 'independent'));", true],
  ['repartidorSinNegocioSupuesto', 'la base sin «uno vivo por persona»', MIG, "create unique index if not exists delivery_drivers_un_indep on delivery_drivers (user_id) where kind = 'independent' and status <> 'removed';", "create index if not exists delivery_drivers_un_indep on delivery_drivers (user_id);", true],
  ['repartidorSinNegocioSupuesto', 'una decisión de SITIOS que ya no encuentra su texto', FO, 'select o.id::text from operations o join delivery_drivers d on d.id = o.driver_id', 'select o.id::text as op from operations o join delivery_drivers d on d.id = o.driver_id', true],
  ['repartidorSinNegocioSupuesto', 'control: una consulta nueva acotada al negocio', TE, ANCLA_TE, extra("select id from delivery_drivers where business_id = $1 and status = 'active'"), false],
  ['tarifaSoloInsercion', 'el código edita una tarifa', TE, ANCLA_TE, extra('update delivery_rates set reason = $2 where id = $1'), true],
  ['tarifaSoloInsercion', 'el código borra una cotización', TE, ANCLA_TE, extra('delete from delivery_quotes where id = $1'), true],
  ['tarifaSoloInsercion', 'el trigger de las tarifas sin «update»', MIG, 'create trigger delivery_rates_inmutable before update or delete on delivery_rates', 'create trigger delivery_rates_inmutable before delete on delivery_rates', true],
  ['tarifaSoloInsercion', 'la cotización que deja cambiar algo más que el tramo', QA, "and (to_jsonb(new) - 'leg_id') = (to_jsonb(old) - 'leg_id') then return new; end if;", 'then return new; end if;', true],
  ['tarifaSoloInsercion', 'las zonas sin su trigger', MIG, 'create trigger delivery_rate_zones_inmutable before update or delete on delivery_rate_zones for each row execute function reparto_solo_insercion();', '', true],
  ['tarifaSoloInsercion', 'control: el código lee una tarifa', TE, ANCLA_TE, extra('select id from delivery_rates where city_id = $1'), false],
  ['tarifaConMotivo', 'el motivo de la tarifa opcional', MIG, '  reason                  text not null check (char_length(btrim(reason)) between 3 and 200),\n  created_at              timestamptz not null default now(),\n  -- Revisión 3', '  reason                  text,\n  created_at              timestamptz not null default now(),\n  -- Revisión 3', true],
  ['tarifaConMotivo', 'la auditoría de la tarifa sin motivo', LT, 'picos: picos ?? pAntes }, reason: m });', 'picos: picos ?? pAntes }, reason: null });', true],
  ['tarifaConMotivo', 'el mal tiempo sin pedir motivo', LT, '  if (m.length < 3 || m.length > 200) return no("Escribe el motivo (de 3 a 200 letras).", "Write the reason (3 to 200 characters).");\n', '', true],
  ['tarifaConMotivo', 'otro archivo inserta una tarifa', TE, ANCLA_TE, extra("insert into delivery_rates (city_id, reason) values ($1, 'x')"), true],
  ['tarifaConMotivo', 'la tarifa sin permiso de Planes', LT, '  if (!s.puede("plan", "aprobar")) return no("No tienes permiso para cambiar tarifas.", "You don\'t have permission to change rates.");\n  if (s.cities.length && !s.cities.includes(ciudad)) return no("Esa ciudad no es tuya.", "That city isn\'t yours.");\n  const m = String(motivo ?? "").replace(/\\s+/g, " ").trim();\n  if (m.length < 3 || m.length > 200) return no("Escribe por qué', '  const m = String(motivo ?? "").replace(/\\s+/g, " ").trim();\n  if (m.length < 3 || m.length > 200) return no("Escribe por qué', true],
  ['cotizacionManda', 'cotizar_tramo con su propia cuenta', MIG, '  q := cotizacion_calcular(r, mi, mins,', '  q := jsonb_build_object(\'total\', r.base_cents) || cotizacion_calcular(r, mi, mins,', true],
  ['cotizacionManda', 'la propina en la cuenta', MIG, '  if t < r.floor_cents then l := l ||', '  if t - coalesce(tip_cents, 0) < r.floor_cents then l := l ||', true],
  ['cotizacionManda', 'otro archivo calcula con la tarifa', TE, ANCLA_TE, extra('select base_cents + per_mile_cents * $2 from delivery_rates where id = $1'), true],
  ['cotizacionManda', 'otro archivo guarda una cotización', TE, ANCLA_TE, extra('insert into delivery_quotes (city_id) values ($1)'), true],
  ['cotizacionManda', 'control: otro archivo lee la cotización guardada', TE, ANCLA_TE, extra('select driver_pay_cents from delivery_quotes where id = $1'), false],
  ['millasDelServidor', 'cotizar() que recibe millas', LT, 'export async function cotizar(a: { ciudad: string; tipo: TipoCotizacion;', 'export async function cotizar(a: { ciudad: string; tipo: TipoCotizacion; millas?: number;', true],
  ['millasDelServidor', 'la cotización con la distancia del cliente', LT, '        ruta.metros, ruta.viajeMetros, ruta.viajeSegundos,', '        (a as unknown as { metros: number }).metros, ruta.viajeMetros, ruta.viajeSegundos,', true],
  ['millasDelServidor', 'la ruta con una línea recta de respaldo', LR, '  } catch {\n    return null;\n  }', '  } catch {\n    return { metros: Math.round(Math.asin(1)), viajeMetros: 0, viajeSegundos: 0 };\n  }', true],
  ['millasDelServidor', 'otro archivo llama a cotizar_tramo', TE, ANCLA_TE, extra('select cotizar_tramo($1, $2)'), true],
  ['millasDelServidor', 'la base mide una línea recta', MIG, '  viaje := round(p_trip_meters / 1609.344, 1);', '  viaje := round(st_distance(p_pickup, p_dropoff)::numeric / 1609.344, 1);', true],
  ['millasDelServidor', 'control: otro archivo lee una cotización por su id', TE, ANCLA_TE, extra('select miles from delivery_quotes where id = $1'), false],
  // Revisión de 9w-1.
  ['repartidorSinNegocioSupuesto', 'un inner join con businesses que deja fuera al independiente', TE, ANCLA_TE, extra('select b.name from delivery_drivers d join businesses b on b.id = d.business_id where d.user_id = $1'), true],
  ['repartidorSinNegocioSupuesto', 'el business_id de OTRA tabla comparado con un parámetro', TE, ANCLA_TE, extra('select d.id from operations o join delivery_drivers d on d.id = o.driver_id where o.business_id = $1'), true],
  ['repartidorSinNegocioSupuesto', 'control: el business_id de la fila contra el de la oferta', TE, ANCLA_TE, extra('select d.id from delivery_offers f join delivery_drivers d on d.business_id = f.business_id where f.id = $1'), false],
  ['repartidorSinNegocioSupuesto', 'una fila en línea con la sanción vigente', MIG, " and new.status = 'active' and (new.user_id is null or repartidor_sancionado(new.user_id) is null);", " and new.status = 'active';", true],
  ['repartidorSinNegocioSupuesto', 'el independiente en línea sin estar aprobado', MIG, 'new.online := p.online and p.indep_receiving and p.indep_status = \'active\';', 'new.online := p.online and p.indep_receiving;', true],
  ['repartidorSinNegocioSupuesto', 'el perfil en línea con la sanción vigente', MIG, '  if new.online and repartidor_sancionado(new.user_id) is not null then new.online := false; end if;\n', '', true],
  ['tarifaSoloInsercion', 'una zona que se cuelga de una tarifa hecha', MIG, '  if r.created_at <> now() then', '  if false then', true],
  ['tarifaSoloInsercion', 'la hora de la tarifa escrita a mano', MIG, 'begin new.created_at := now(); return new; end $$;', 'begin return new; end $$;', true],
  ['tarifaConMotivo', 'la tarifa sin quién', MIG, '  created_by              uuid not null references users (id),', '  created_by              uuid references users (id),', true],
  ['tarifaConMotivo', 'nuevaTarifa sin el candado de la ciudad', LT, "    await c.query(`select pg_advisory_xact_lock(hashtext('tarifa:' || $1))`, [ciudad]);\n", '', true],
  ['tarifaConMotivo', 'nuevaTarifa sin mirar la versión que se vio', LT, '    if ((antes?.id ?? null) !== (vista ?? null)) return no(', '    if (false) return no(', true],
  ['cotizacionManda', 'otro archivo opera con los montos de tarifaVigente', TE, ANCLA_TE, `${ANCLA_TE}\nimport { tarifaVigente } from "./reparto-tarifas";\nexport const sembrado = async (c: string) => ((await tarifaVigente(c))?.per_mile_cents ?? 0) * 2;`, true],
  ['millasDelServidor', 'el cliente paga el acercamiento', MIG, 'qc := case when acerca = 0 then q else cotizacion_calcular(r, viaje, ', 'qc := case when acerca = 0 then q else cotizacion_calcular(r, mi, ', true],
  ['millasDelServidor', 'el acercamiento sin tope', MIG, "  if acerca > r.max_miles then raise exception 'reparto: repartidor muy lejos", "  if false then raise exception 'reparto: repartidor muy lejos", true],
  ['millasDelServidor', 'el origen que manda quien llama', LT, 'repartidor?: string | null; subtotalCents?: number;', 'repartidor?: string | null; origen?: Punto | null; subtotalCents?: number;', true],
  ['millasDelServidor', 'la base no comprueba que el origen es el punto del repartidor', MIG, 'not st_dwithin(punto, p_origin, 100)', 'false', true],
  // Revisión 2 de 9w-1.
  ['millasDelServidor', 'la cotización guarda el origen del repartidor (N1)', MIG, '  purged_at            timestamptz,', '  origin               geography(point, 4326),\n  purged_at            timestamptz,', true],
  ['millasDelServidor', 'cotizar() sin volver a leer el punto si el repartidor se movió (N5)', LT, '      if (t.startsWith("reparto: origen") && quien !== null && intento === 0) continue;\n', '', true],
  ['tarifaSoloInsercion', 'la purga sin plazo (N1)', QA, "     and old.expires_at < now() - make_interval(days => coalesce(cfg_int('ubic_retener_dias'), 14))\n", '', true],
  ['tarifaSoloInsercion', 'la purga que deja cambiar algo más (N1)', QA, "     and (to_jsonb(new) - 'pickup' - 'dropoff' - 'purged_at') = (to_jsonb(old) - 'pickup' - 'dropoff' - 'purged_at') then return new; end if;", '     then return new; end if;', true],
  ['tarifaSoloInsercion', 'el barrido sin la purga de cotizaciones (N1)', 'apps/web/lib/barrido.ts', '        ["cotizaciones", async () => (await import("./reparto-tarifas")).purgarCotizaciones()],\n', '', true],
  ['tarifaSoloInsercion', 'otro archivo pone la marca de la purga (N1)', TE, ANCLA_TE, extra("select set_config('tl.cotizacion_purga', '1', true)"), true],
  ['tarifaConMotivo', 'una tarifa nueva que tapa una programada (N2)', LT, '    if (prog?.cuando) return no(', '    if (false) return no(', true],
  // Revisión 3 de 9w-1.
  ['tarifaConMotivo', 'una tarifa programada sin tope en la base (X1)', MIG, "  constraint delivery_rates_tope check (effective_from <= created_at + interval '90 days')", "  constraint delivery_rates_tope check (effective_from is not null)", true],
  ['tarifaConMotivo', 'una tarifa programada sin tope en la lib (X1)', LT, '      if (f.lejos) return no(', '      if (false) return no(', true],
  ['tarifaConMotivo', 'la fecha de inicio con el reloj de Node (W4)', LT, 'select $1::timestamptz < clock_timestamp() as pasada', 'select $1::timestamptz < now() as pasada', true],
  ['tarifaConMotivo', 'apagar el mal tiempo con el reloj de Node (W4)', LT, "    const cerrada = prender ? await ciudadCerrada(c, ciudad) : null;", "    const cerrada = prender ? await ciudadCerrada(c, ciudad) : (Date.now() > 0 ? null : null);", true],
  ['tarifaConMotivo', 'apagar el mal tiempo exige la ciudad abierta (W4)', LT, "    const cerrada = prender ? await ciudadCerrada(c, ciudad) : null;", "    const cerrada = await ciudadCerrada(c, ciudad);", true],
  ['tarifaConMotivo', 'apagar el mal tiempo inserta aunque ya esté apagado (W4)', LT, "      if (!on) return { ok: true as const };", "      if (!on) void 0;", true],
  ['tarifaConMotivo', 'el tope de 90 días contra clock_timestamp y no now() (W4)', LT, '> now() + make_interval(days => $2::int) as lejos', '> clock_timestamp() + make_interval(days => $2::int) as lejos', true],
  ['tarifaConMotivo', 'anular una tarifa ya vigente (X1)', MIG, "  if r.effective_from <= clock_timestamp() + interval '1 minute' then", '  if false then', true],
  ['tarifaConMotivo', 'anular sin margen (M1)', MIG, "  if r.effective_from <= clock_timestamp() + interval '1 minute' then", '  if r.effective_from <= clock_timestamp() then', true],
  ['millasDelServidor', 'una cotización con hora futura (M2)', MIG, "  if p_at is null or p_at <> now() then raise exception", "  if p_at is null or p_at < now() then raise exception", true],
  ['tarifaConMotivo', 'la vigente que cuenta una anulada (X1)', LT, 'r.effective_from <= now() and not exists (select 1 from delivery_rate_voids v where v.rate_id = r.id) order by', 'r.effective_from <= now() order by', true],
  ['tarifaConMotivo', 'cotizar_tramo que cuenta una anulada (X1)', MIG, '     and not exists (select 1 from delivery_rate_voids v where v.rate_id = x.id) order by x.effective_from desc', '     order by x.effective_from desc', true],
  ['tarifaConMotivo', 'anular sin motivo (X1)', LT, '  if (m.length < 3 || m.length > 200) return no("Escribe por qué se anula (de 3 a 200 letras).", "Write why it is canceled (3 to 200 characters).");\n', '', true],
  ['tarifaSoloInsercion', 'la anulación sin su trigger (X1)', MIG, 'create trigger delivery_rate_voids_inmutable before update or delete on delivery_rate_voids for each row execute function reparto_solo_insercion();', '', true],
  ['tarifaSoloInsercion', 'la purga que deja de purgar si falta la configuración (X3)', MIG, "              and expires_at < now() - make_interval(days => coalesce(cfg_int('ubic_retener_dias'), 14))", "              and expires_at < now() - make_interval(days => cfg_int('ubic_retener_dias'))", true],
  ['cotizacionManda', 'otro archivo suma montos de la tarifa (N4)', TE, ANCLA_TE, `${ANCLA_TE}\nimport { tarifaVigente } from "./reparto-tarifas";\nexport const sembrado = async (c: string) => { const t = await tarifaVigente(c); return t ? t.base_cents + 100 : 0; };`, true],
  ['cotizacionManda', 'otro archivo redondea con un monto de la tarifa (N4)', TE, ANCLA_TE, `${ANCLA_TE}\nimport { tarifaVigente } from "./reparto-tarifas";\nexport const sembrado = async (c: string) => Math.round((await tarifaVigente(c))?.fee_miles ?? 0);`, true],
  ['cotizacionManda', 'control: otro archivo solo nombra los montos (los enseña) (N4)', TE, ANCLA_TE, `${ANCLA_TE}\nimport { tarifaVigente } from "./reparto-tarifas";\nexport const sembrado = async (c: string) => { const t = await tarifaVigente(c); return t ? { base: t.base_cents, millas: t.max_miles, dolares: t.fee_cents / 100 } : null; };`, false],
  ['repartidorSinNegocioSupuesto', 'levantar el baneo deja al independiente activo (N6)', 'apps/web/lib/repartidor-admin.ts', "set indep_status = 'paused', indep_status_reason = 'baneo levantado'", "set indep_status = 'active', indep_status_reason = 'baneo levantado'", true],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nB. Cada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}

(async () => {
  await base();
  guardianes();
  const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
  console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
  if (bien !== total || !limpio) process.exit(1);
})();
