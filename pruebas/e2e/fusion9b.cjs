// 9b (29 nov, LAUNCH «La fusión de cuentas sin una prueba permanente fila por fila» y «La fusión de dos cuentas que se relacionaban entre sí deja filas
// que la app no permite») · La fusión de cuentas fila por fila, contra la base de pruebas, con el lib/datos/fusionar.ts REAL (pruebas/lib/ts-servidor.cjs)
// y TODO dentro de una transacción que se deshace al final (nada queda: corre dos veces seguidas):
//   0. La lista sale del mapa, no de aquí: cada fila de data_map con fusion = 'mover' (rol persona) tiene su caso en CASOS y ningún caso sobra (una
//      tabla nueva en el mapa sin su caso pone esto en rojo). Cada columna de relación de cada tabla «mover» (llave foránea que no es la ciudad, target_id
//      y las columnas del mapa) tiene su decisión en CON_LA_OTRA de fusionar.ts, y cada «queda» de ahí tiene aquí al menos una fila que lo prueba.
//   1. Dos cuentas: D (se va) y H (queda), y otras personas (X, B, a quien H bloqueó). Por cada fila del mapa, una fila de D que se mueve; por cada
//      «queda», una fila de D que apunta a H y que, movida, la app no permite (seguirse a sí misma o a alguien bloqueado, la mejor respuesta propia, lo
//      propio votado, reportado u oculto, reseñar o recomendar su propio negocio). Y un choque (el mismo guardado en las dos).
//   2. fusionar(D → H). Tabla por tabla: lo que se mueve es de H; lo que queda y el choque, de D. account_merges anota lo movido y lo que quedó.
//      Los bloqueos de D (los que hizo y los que le hicieron) pasan a H, salvo el que haya entre las dos; el bloqueo copiado quita el seguimiento de H
//      a esa persona, como al bloquear. Una cuenta dueña o del equipo de un negocio no se fusiona (primero se transfiere), ni una de las dos con una
//      sanción activa (primero se resuelve o vence).
//   3. Las cifras: followers_n, following_n, posts_n y answers_best_n (community_profiles) de cada persona = lo que dicen las filas; user_stats_cache
//      de D y H = lo que calcula user_stats_refresh.
//   4. La base tampoco lo deja (0240): un seguimiento a sí misma no entra cambiando la persona; el autor nuevo no se lleva la mejor respuesta propia
//      ni lo propio votado (ni dentro de la fusión). Y dentro de la fusión los disparadores NO suman por fila (fusionar recalcula al final por
//      conjuntos: con 9 000 filas sumar por fila tardaba 25-40 s) ni tocan el perfil de a quien se sigue; fuera de una fusión sí suman.
//   5. Fuera de una transacción, fusionar lanza un error claro antes de nada.
//   6. (29 nov, 0244 · lo que sigue a la persona) Quienes seguían a D pasan a seguir a H (salvo H misma, quien ya la sigue, quien tiene un bloqueo con H
//      y una cuenta fusionada); los votos de D a lo de H dejan de contar (counted = false, el voto queda) y sus puntos se revierten; el «útil» de D a
//      una reseña de H deja de contar (reviews_utiles); la reseña de conflicto de interés que se queda abre un reporte «coi» en la cola rep. Una
//      cuenta que se está borrando (la del equipo o la que pidió la persona) no se fusiona. En cadena (E se fusionó en D antes): el historial de
//      sanciones de H (sus_cuentas) trae las de D y E; aplicarSancion a D falla claro con la cuenta que quedó y no deja nada; el archivo de H
//      (datosDeCuenta + armarZip, los reales) trae cuenta-fusionada-1/ (D) y cuenta-fusionada-2/ (E), solo con sus partes que traen algo.
//   7. (29 nov, 0254) En cadena (E5 → D5, G5 → H5 y después D5 → H5): lo que cualquier cuenta de la persona le dio a lo de otra deja de contar, con sus
//      puntos revertidos una vez, y el «útil» se recalcula en toda la cadena; la que queda no vuelve a contar un voto a lo de su fusionada. La purga de
//      una cuenta cuya fusionada quedó sin purgar (la app anterior): la base la señala y el barrido la termina (2b). En 4b, con las funciones de la app:
//      votar, reportar una reseña o una publicación de su fusionada se rechazan con su mensaje (ES/EN), y quien aplicó la fusión reporta aparte la reseña
//      de conflicto de interés.
//   8. (29 nov, 0256) La persona entera en los demás sitios. 2b: en cadena (E8 → D8, G8 → H8 y después D8 → H8), lo que G8 hizo con lo de D8 y lo de D8 con
//      E8 se queda en D8 (CON_LA_OTRA con la persona entera); lo de otra persona pasa. 4: la base no deja a H seguir a su otra cuenta ni marcar como mejor
//      respuesta la de su otra cuenta, ni que el autor nuevo se lleve lo que su otra cuenta votó o respondió mejor. 4b, con las funciones de la app: la que
//      queda no sigue, no bloquea, no silencia, no marca «Me sirvió» ni «útil» lo de su fusionada (su mensaje ES/EN; quitar la marca que ya tenía, sí); y
//      los puntos del tercero (M3): X vota lo de D, la fusión lo pasa a H y X quita su voto: se revierte en D (la cuenta que lo recibió), una sola vez.
// Uso: node pruebas/e2e/fusion9b.cjs   (DATABASE_URL de $PRUEBAS_SECRETOS, como las demás; no necesita el servidor). Al revés: alreves9bfusioncodigo y alreves9bfusionbase (5 dic: los dos tercios de alreves9bfusion que corren esta prueba).
// 29 nov · `--solo <sección>[,<sección>…]` (secciones: 0, 1, 2, 2b, 3, 4, 4b, 5, las de abajo): corre ESA sección y lo que necesita antes y se detiene (las
//   secciones 0 a 4b comparten una transacción y su estado: cada una necesita las anteriores, que corren y comprueban como siempre; lo que viene
//   DESPUÉS no corre). La 5 no necesita nada y solo corre si se pide. Para qué: la prueba al revés (alreves9bfusioncodigo y alreves9bfusionbase) rompe una cosa y espera UNA
//   comprobación; cada caso declara la sección donde sale y corre solo hasta ahí (de ~4,7 s a ~0,7-3,9 s por caso). Sin `--solo`, la prueba hace TODO,
//   igual que siempre, y es la que corre el CI y la que cierra el al revés.
const ENT = require('../lib/entorno.cjs');
// 29 nov · Lo que una suite «al revés» cortada a mitad dejó roto en ESTA base, se devuelve antes de empezar y se dice (pruebas/lib/base-rota.cjs).
require('../lib/base-rota.cjs').devolver();
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
// --solo: las secciones en el orden en que corren. 0 a 4b (índices 0 a 6) comparten transacción; la 5 es aparte.
const SECCIONES = ['0', '1', '2', '2b', '3', '4', '4b', '5'];
const iSolo = process.argv.indexOf('--solo');
const SOLO = iSolo < 0 ? null : String(process.argv[iSolo + 1] ?? '').split(',').filter(Boolean);
if (SOLO && (!SOLO.length || SOLO.some((s) => !SECCIONES.includes(s)))) { console.error(`✗ --solo pide una o más secciones de ${SECCIONES.join(', ')} (separadas por coma); recibió «${process.argv[iSolo + 1] ?? ''}»`); process.exit(2); }
const HASTA = SOLO ? Math.max(-1, ...SOLO.filter((s) => s !== '5').map((s) => SECCIONES.indexOf(s))) : SECCIONES.indexOf('4b'); // última sección de la transacción que corre
const PARAR = Symbol('fin de --solo');
const parar = (s) => SOLO && SECCIONES.indexOf(s) >= HASTA; // al final de la sección s: ¿ya no hace falta seguir?
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };

// ── Los módulos reales: la base, el mapa (con su JSON) y la fusión ──
const D = cargar('apps/web/lib/db.ts');
const MAPA_JSON = JSON.parse(fs.readFileSync(path.join(ENT.RAIZ, 'packages/db/mapa-de-datos.json'), 'utf8'));
const mapaTs = cargar('apps/web/lib/datos/mapa.ts', { '../db': D, '../../../../packages/db/mapa-de-datos.json': MAPA_JSON });
const F = cargarApp('apps/web/lib/datos/fusionar.ts', { 'apps/web/lib/db.ts': D, 'apps/web/lib/datos/mapa.ts': mapaTs });
// 29 nov · La exportación y la sanción reales (con sus importaciones de la app: las que no tocan la base, las reales; avisos y config, dobles).
const X9 = cargar('apps/web/lib/datos/exportar.ts', { '../salud-espera': { TABLA_ESPERA: 'health_waits' }, '../salud-fila': { TABLA_FILA: 'health_queue' }, '../reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), '../fotos-decision': cargar('apps/web/lib/fotos-decision.ts'), '../solicitud-cerrada': cargar('apps/web/lib/solicitud-cerrada.ts', { './fotos-privadas': { DESTINO_VIVO: 'true' } }), '../operacion-delicada': cargar('apps/web/lib/operacion-delicada.ts'), '../db': D, './mapa': mapaTs, '../csv': cargar('apps/web/lib/csv.ts'), '../pases/zip': cargar('apps/web/lib/pases/zip.ts'), '../ninos-privado': { privadoDe: async () => [] } });
const AP = cargar('apps/web/lib/apelaciones.ts', { './motivo-seguridad': cargar('apps/web/lib/motivo-seguridad.ts', { './idioma': { idioma: async () => 'es' } }), './derechos-retencion': { retenidoPor: async () => null, noVuelve: async () => null }, './compa/tapar': { tapar: (t) => ({ texto: String(t ?? ''), tapado: false }) }, './evt-comun': { EVT_NO: [] }, './motivos-plantilla': cargar('apps/web/lib/motivos-plantilla.ts', { './sanciones': cargar('apps/web/lib/sanciones.ts') }),
  './db': D, './avisos': { avisar: async () => undefined }, './config': { cfgSql: (k) => `cfg_int('${k}')` },
  './fotos-decision': cargar('apps/web/lib/fotos-decision.ts'), './moderacion-comun': cargar('apps/web/lib/moderacion-comun.ts'), './sanciones': cargar('apps/web/lib/sanciones.ts'), './foto-propia': cargar('apps/web/lib/foto-propia.ts', { './db': D }) });
const { leerZip } = require('../lib/zip.cjs');
const ACC = cargar('apps/web/lib/acceso-db.ts', { './db': D });
const db = D.db();
const RUN = crypto.randomBytes(3).toString('hex');
// Teléfonos de prueba (570555 y cuatro libres: sin cuenta en la base), distintos entre sí aunque las cuentas solo vivan dentro de la transacción.
// 29 nov · de 50 en 50 (una consulta, no una por cuenta: ~50 consultas de ~70 ms eran la mitad de cada corrida de --solo); distintos entre sí.
const { telefonosLibres } = require('../lib/telefono-libre.cjs');
let pila = [];
const tel = () => { if (!pila.length) pila = telefonosLibres('570555', 50); return `+1${pila.shift()}`; };

/* Los casos, uno por fila «mover» del mapa (tabla.columna). Cada uno escribe lo suyo para D (y lo de otras personas encima) y devuelve las filas a
   mirar: { donde } se mueve a H; { donde, queda: '<columna o tabla de CON_LA_OTRA>' } se queda en D por apuntar a H; { donde, choque: true } se queda
   por chocar con lo que H ya tiene. `x` es el ayudante: q1 (una fila), y lo de la base común (cuentas, negocios, publicaciones). */
const equipoCasa = async (x) => (await x.q1(`with h as (insert into user_homes (user_id, address_id) values ($1, $2) returning id, user_id) insert into home_equipment (user_id, home_id, city_id, kind) select user_id, id, 'hzl', 'calefaccion' from h returning id`, [x.D, x.dir])).id;
// Lo que nace sin sus disparadores (sus reglas las prueban chef-motor y mesa-qr-motor), y una cuenta de mesa cerrada.
const callado = async (x, f) => { await x.q(`set local session_replication_role = replica`); const r = await f(); await x.q(`set local session_replication_role = origin`); return r; };
const mesaF = (x, biz, n) => callado(x, async () => (await x.q1(`with m as (insert into salon_mesas (business_id, city_id, nombre, codigo) values ($1, 'hzl', $2, mesa_codigo()) returning id) insert into mesa_cuentas (mesa_id, business_id, city_id, estado, cerrada_at) select id, $1, 'hzl', 'pagada', now() from m returning id`, [biz, n])).id);
const deComida = async (x) => { // un pedido con su plato y su ayuda, de verdad: la base vuelve a mirar las llaves al cambiar la persona
  const o = (await x.q1(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, pay_mode, subtotal_cents, total_cents, client_key, is_test) values ($1, 'order', 'hzl', $2, $3, 'pending', 'pickup', 'entrega', 1000, 1000, gen_random_uuid(), true) returning id`, [String(9e8 + crypto.randomInt(9e7)), x.biz, x.D])).id;
  return callado(x, async () => ({ o, l: (await x.q1(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents) values ($1, '{"es":"Plato"}', 1, 1000, 1000) returning id`, [o])).id,
    h: (await x.q1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, status) values ('H-' || nextval('help_request_number_seq'), $1, $2, 'hzl', $3, 'falta', 'resolved') returning id`, [o, x.biz, x.D])).id }));
};
const sinDisparar = async (x, sql, v) => { await x.q(`set local session_replication_role = replica`); const r = await x.q1(sql, v); await x.q(`set local session_replication_role = origin`); return r; };
const CASOS = {
  'user_addresses.user_id': async (x) => [{ donde: `id = '${x.dir}'` }],
  'user_homes.user_id': async (x) => [{ donde: `id = '${(await x.q1(`insert into user_homes (user_id, address_id) values ($1, $2) returning id`, [x.D, x.dir])).id}'` }],
  // 23 dic (Hogar H-7, 0840) · Los equipos, «Lo hice yo» y los recordatorios de la casa se mueven con su casa.
  'home_equipment.user_id': async (x) => [{ donde: `id = '${await equipoCasa(x)}'` }],
  'home_services.user_id': async (x) => { const e = await equipoCasa(x); return [{ donde: `id = '${(await x.q1(`insert into home_services (user_id, home_id, equipment_id, city_id, done_on, what) select user_id, home_id, id, 'hzl', current_date, 'Lo hice yo' from home_equipment where id = $1 returning id`, [e])).id}'` }]; },
  'home_reminders.user_id': async (x) => { const e = await equipoCasa(x); return [{ donde: `id = '${(await x.q1(`insert into home_reminders (user_id, home_id, equipment_id, city_id, kind, title, due_on, every_months) select user_id, home_id, id, 'hzl', 'equipo', '{"es":"Revisar la calefacción","en":"Check the heating"}', current_date + 30, 12 from home_equipment where id = $1 returning id`, [e])).id}'` }]; },
  'user_vehicles.user_id': async (x) => [{ donde: `id = '${x.carro}'` }],
  // 21 dic (mandato D, 0503) · El millaje, «Lo hice yo» y los recordatorios del carro se mueven con su vehículo.
  'vehicle_odometer.user_id': async (x) => [{ donde: `id = ${(await x.q1(`insert into vehicle_odometer (user_id, vehicle_id, city_id, miles, source, operation_id) values ($1, $2, 'hzl', 52000, 'taller', $3) returning id`, [x.D, x.carro, x.op])).id}` }],
  'vehicle_services.user_id': async (x) => [{ donde: `id = '${(await x.q1(`insert into vehicle_services (user_id, vehicle_id, city_id, done_on, miles, what, note) values ($1, $2, 'hzl', current_date, 52000, '{"es":"Cambio de aceite","en":"Oil change"}', 'Lo hice yo') returning id`, [x.D, x.carro])).id}'` }],
  'vehicle_recall_seen.user_id': async (x) => [{ donde: `vehicle_id = '${x.carro}' and campaign = '${(await x.q1(`insert into vehicle_recall_seen (vehicle_id, campaign, user_id, city_id) values ($2, '24V-F9B', $1, 'hzl') returning campaign`, [x.D, x.carro])).campaign}'` }],
  'vehicle_reminders.user_id': async (x) => [{ donde: `id = '${(await x.q1(`insert into vehicle_reminders (user_id, vehicle_id, city_id, kind, title, due_on, every_months, operation_id) values ($1, $2, 'hzl', 'aceite', '{"es":"Cambio de aceite","en":"Oil change"}', current_date + 180, 6, $3) returning id`, [x.D, x.carro, x.op])).id}'` }],
  'user_insurances.user_id': async (x) => [{ donde: `id = '${(await x.q1(`insert into user_insurances (user_id, kind) values ($1, 'medicaid') returning id`, [x.D])).id}'` }],
  'favorites.user_id': async (x) => {
    await x.q(`insert into favorites (user_id, kind, target_id) values ($1, 'business', $2), ($1, 'business', $3), ($4, 'business', $3)`, [x.D, x.biz, x.biz2, x.H]);
    return [{ donde: `user_id in ('${x.D}', '${x.H}') and kind = 'business' and target_id = '${x.biz}'` }, { donde: `user_id = '${x.D}' and kind = 'business' and target_id = '${x.biz2}'`, choque: true }];
  },
  'follows.follower_user_id': async (x) => {
    await x.q(`insert into follows (follower_user_id, target_kind, target_id) values ($1, 'user', $2), ($1, 'business', $3), ($1, 'user', $4), ($1, 'user', $5)`, [x.D, x.X, x.bizH, x.H, x.B]);
    const f = (k, t) => `follower_user_id = '${x.D}' and target_kind = '${k}' and target_id = '${t}'`, h = (k, t) => `follower_user_id = '${x.H}' and target_kind = '${k}' and target_id = '${t}'`;
    // H bloquea a B después de que D lo siguiera (el bloqueo es entre H y B: D sí podía seguirlo).
    await x.q(`insert into user_blocks (user_id, target_user_id, kind) values ($1, $2, 'block')`, [x.H, x.B]);
    return [{ donde: h('user', x.X) }, { donde: h('business', x.bizH) }, { donde: f('user', x.H), queda: 'target_id', que: 'seguía a la cuenta que queda' },
      { donde: f('user', x.B), queda: 'target_id', que: 'seguía a alguien con quien la cuenta que queda tiene un bloqueo' }];
  },
  'search_alerts.user_id': async (x) => [{ donde: `id = ${(await x.q1(`insert into search_alerts (user_id, city_id, query) values ($1, 'hzl', $2) returning id`, [x.D, `mangu ${RUN}`])).id}` }],
  'appointment_alerts.user_id': async (x) => [{ donde: `id = ${(await x.q1(`insert into appointment_alerts (user_id, business_id, day) values ($1, $2, current_date + 3) returning id`, [x.D, x.biz])).id}` }],
  // F-3 (1416) · «Avísame de sus próximas ventas»: pasa a la cuenta que queda, también si el negocio es suyo. Si las dos lo pidieron, vale lo de la que queda: aquí H ya
  // había dicho que no, y el «sí» de D no se lo vuelve a encender (la fila se queda en la fusionada, y a una cuenta fusionada no se le avisa).
  'fogon_avisame.user_id': async (x) => {
    await x.q(`insert into fogon_avisame (business_id, user_id, city_id, ended_at) values ($2, $1, 'hzl', null), ($3, $1, 'hzl', null), ($5, $1, 'hzl', null), ($3, $4, 'hzl', now())`, [x.D, x.biz, x.biz2, x.H, x.bizH]);
    return [{ donde: `business_id = '${x.biz}' and user_id in ('${x.D}', '${x.H}')` }, { donde: `business_id = '${x.bizH}' and user_id in ('${x.D}', '${x.H}')`, que: 'el negocio es de la cuenta que queda' },
      { donde: `user_id = '${x.D}' and business_id = '${x.biz2}'`, choque: true }];
  },
  // C-7c (1431) · Un pedido de precio de un pastel: el de otro negocio y el del negocio de la cuenta que queda.
  'medidas.user_id': async (x) => {
    const una = async (biz) => (await x.q1(`with p as (insert into medida_pasteles (business_id, city_id, nombre, desde_cents, tax_class, porc_min, porc_max, lead_days, cap_dia) values ($2, 'hzl', '{"es":"Pastel","en":"Cake"}', 4500, 'comida_preparada', 10, 40, 2, 3) returning id)
      insert into medidas (pastel_id, business_id, city_id, user_id, nombre, porciones, modo, fecha, para, corte) select id, $2, 'hzl', $1, '{}', 12, 'pickup', current_date + 9, now() + interval '9 days', now() + interval '7 days' from p returning id`, [x.D, biz])).id;
    return [{ donde: `id = '${await una(x.biz)}'` }, { donde: `id = '${await una(x.bizH)}'`, que: 'el negocio es de la cuenta que queda' }];
  },
  // C-10 (1432) · Los planes de comida por semana ya terminados pasan con su historia (uno vivo no deja unir las cuentas: fusion-dinero), y quien pidió que le avisen.
  // 31 dic (1485, 1490) · El plan de un chef y lo de una mesa se mueven con la persona, también en el negocio de la cuenta que queda. Nacen sin disparadores; la fusión los mueve con ellos.
  'chef_semanas.user_id': async (x) => {
    const uno = (op, biz) => callado(x, async () => { const p = (await x.q1(`insert into catering_propuestas (operation_id, business_id, city_id, version, kind, starts_at, duration_min, party_size, lines, incluye, subtotal_cents, tax_pct, tax_cents, total_cents, deposit_pct, deposit_cents, plazo_dias, plazo_at, valid_until)
        values ($1, $2, 'hzl', 1, 'quote', now(), 60, 10, '[{}]', '{"es":"Comida","en":"Food"}', 5000, 0, 0, 5000, 25, 0, 3, now(), now()) returning id`, [op, biz])).id;
      return (await x.q1(`insert into chef_semanas (origen_id, propuesta_id, user_id, business_id, city_id, total_cents, pm, estado, motivo) values ($1, $2, $3, $4, 'hzl', 5000, 'pm_sim_visa_4242_f9b', 'terminado', 'persona') returning id`, [op, p, x.D, biz])).id; });
    return [{ donde: `id = ${await uno(x.op, x.biz)}` }, { donde: `id = ${await uno(x.opH, x.bizH)}`, que: 'el chef es de la cuenta que queda' }];
  },
  'mesa_personas.user_id': async (x) => { const a = await mesaF(x, x.biz, 'P1'), b = await mesaF(x, x.bizH, 'P2'); await callado(x, () => x.q(`insert into mesa_personas (cuenta_id, user_id, city_id) values ($3, $1, 'hzl'), ($4, $1, 'hzl'), ($4, $2, 'hzl')`, [x.D, x.H, a, b]));
    return [{ donde: `cuenta_id = ${a}` }, { donde: `cuenta_id = ${b} and user_id = '${x.D}'`, choque: true }]; },
  'mesa_rondas.user_id': async (x) => { const a = await mesaF(x, x.bizH, 'R1'); return [{ donde: `id = ${await callado(x, async () => (await x.q1(`insert into mesa_rondas (cuenta_id, business_id, city_id, user_id, n, estado, clave) values ($3, $2, 'hzl', $1, 1, 'servida', gen_random_uuid()) returning id`, [x.D, x.bizH, a])).id)}`, que: 'el local es de la cuenta que queda' }]; },
  'mesa_pagos.user_id': async (x) => { const a = await mesaF(x, x.biz, 'G1'); return [{ donde: `id = ${await callado(x, async () => (await x.q1(`insert into mesa_pagos (cuenta_id, business_id, city_id, user_id, modo, monto_cents, sub_cents, tax_cents, fee_cents, pm, estado, clave) values ($3, $2, 'hzl', $1, 'todo', 1060, 1000, 60, 100, 'pm_sim_f9b', 'fallo', gen_random_uuid()) returning id`, [x.D, x.biz, a])).id)}` }]; },
  'semana_clientes.user_id': async (x) => {
    const pone = async (biz) => (await x.q1(`with p as (select id from semana_planes where business_id = $1), n as (insert into semana_planes (business_id, city_id, tax_class, dias3_cents, recoge_dow, recoge_desde, recoge_hasta, corte_min, antes_dias, cupo) select $1, 'hzl', 'exento', 3000, 0, 600, 840, 1200, 3, 20 where not exists (select 1 from p) returning id) select id from p union all select id from n`, [biz])).id;
    const uno = async (biz) => { const p = await pone(biz), k = (await x.q1(`insert into semana_clientes (plan_id, business_id, city_id, user_id, dias, pm) values ($1, $2, 'hzl', $3, 3, 'pm_sim_visa_4242') returning id`, [p, biz, x.D])).id; await x.q1(`update semana_clientes set estado = 'terminado', terminado_por = 'persona' where id = $1 returning id`, [k]); return k; };
    return [{ donde: `id = '${await uno(x.biz)}'` }, { donde: `id = '${await uno(x.bizH)}'`, que: 'el negocio es de la cuenta que queda' }];
  },
  'semana_espera.user_id': async (x) => {
    const plan = async (biz) => (await x.q1(`with p as (select id from semana_planes where business_id = $1), n as (insert into semana_planes (business_id, city_id, tax_class, dias3_cents, recoge_dow, recoge_desde, recoge_hasta, corte_min, antes_dias, cupo) select $1, 'hzl', 'exento', 3000, 0, 600, 840, 1200, 3, 20 where not exists (select 1 from p) returning id) select id from p union all select id from n`, [biz])).id;
    const p1 = await plan(x.biz), p2 = await plan(x.bizH), p3 = await plan(x.biz2); for (const [p, u] of [[p1, x.D], [p2, x.D], [p3, x.D], [p3, x.H]]) await x.q1(`insert into semana_espera (plan_id, user_id, city_id) values ($1, $2, 'hzl') returning plan_id`, [p, u]);
    return [{ donde: `plan_id = '${p1}' and user_id in ('${x.D}', '${x.H}')` }, { donde: `plan_id = '${p2}' and user_id in ('${x.D}', '${x.H}')`, que: 'el negocio es de la cuenta que queda' }, { donde: `user_id = '${x.D}' and plan_id = '${p3}'`, choque: true }];
  },
  'job_saves.user_id': async (x) => { await x.q(`insert into job_saves (job_id, user_id) values ($1, $2)`, [x.job, x.D]); return [{ donde: `job_id = ${x.job} and user_id = '${x.H}'` }]; },
  'post_saves.user_id': async (x) => { await x.q(`insert into post_saves (post_id, user_id) values ($1, $2)`, [x.bpost, x.D]); return [{ donde: `post_id = ${x.bpost} and user_id = '${x.H}'` }]; },
  'item_saves.user_id': async (x) => [{ donde: `id = ${(await x.q1(`insert into item_saves (user_id, item_id, city_id) values ($1, $2, 'hzl') returning id`, [x.D, x.item])).id}` }],
  'com_saves.user_id': async (x) => { await x.q(`insert into com_saves (post_id, user_id) values ($1, $2)`, [x.PX, x.D]); return [{ donde: `post_id = ${x.PX} and user_id = '${x.H}'` }]; },
  'com_hidden_for.user_id': async (x) => {
    await x.q(`insert into com_hidden_for (user_id, target_kind, target_id) values ($1, 'post', $2), ($1, 'post', $3), ($1, 'comment', $4)`, [x.D, x.PX, x.PH, x.CH]);
    return [{ donde: `user_id = '${x.H}' and target_kind = 'post' and target_id = ${x.PX}` },
      { donde: `user_id = '${x.D}' and target_kind = 'post' and target_id = ${x.PH}`, queda: 'target_id', que: 'ocultaba una publicación de la cuenta que queda' },
      { donde: `user_id = '${x.D}' and target_kind = 'comment' and target_id = ${x.CH}`, queda: 'target_id', que: 'ocultaba un comentario de la cuenta que queda' }];
  },
  'city_waitlist.user_id': async (x) => [{ donde: `id = ${(await x.q1(`insert into city_waitlist (user_id, source, city_name) values ($1, 'city', 'Pottsville') returning id`, [x.D])).id}` }],
  'operations.user_id': async (x) => [{ donde: `id = ${x.op}` }, { donde: `id = ${x.opH}`, que: 'un pedido en el negocio de la cuenta que queda (la app lo deja)' }],
  // C-6 (0855) · La petición de alergia se mueve con su pedido (la escribe quien pide, con el pedido sin aceptar).
  'operation_allergies.user_id': async (x) => {
    const o = (await x.q1(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, pay_mode, subtotal_cents, total_cents, client_key, is_test) values ($1, 'order', 'hzl', $2, $3, 'pending', 'pickup', 'entrega', 1000, 1000, gen_random_uuid(), true) returning id`, [String(9e8 + crypto.randomInt(9e7)), x.biz, x.D])).id;
    const antes = await x.q1(`select current_setting('tolatino.acceso', true) as a, current_setting('tolatino.acceso_firma', true) as f`);
    await ACC.ponerAcceso({ query: x.q }, { usuario: x.D });
    await x.q(`insert into operation_allergies (operation_id, city_id, user_id, alergenos) values ($1, 'hzl', $2, '{mani}')`, [o, x.D]);
    await x.q(`select set_config('tolatino.acceso', $1, true), set_config('tolatino.acceso_firma', $2, true)`, [antes.a ?? '', antes.f ?? '']);
    return [{ donde: `operation_id = ${o}` }];
  },
  // C-7a (1502) · Quién recibe un pedido para otra persona: la escribe quien pide, con el interruptor de la ciudad (se deshace con la prueba).
  'operation_recibe.user_id': async (x) => {
    const o = (await x.q1(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, pay_mode, subtotal_cents, total_cents, client_key, is_test) values ($1, 'order', 'hzl', $2, $3, 'pending', 'pickup', 'entrega', 1000, 1000, gen_random_uuid(), true) returning id`, [String(9e8 + crypto.randomInt(9e7)), x.biz, x.D])).id;
    const antes = await x.q1(`select current_setting('tolatino.acceso', true) as a, current_setting('tolatino.acceso_firma', true) as f`);
    await x.q(`update feature_flags set enabled = true, scope = 'all' where key = 'comida.otra_persona'`);
    await ACC.ponerAcceso({ query: x.q }, { usuario: x.D });
    await x.q(`insert into operation_recibe (operation_id, city_id, business_id, user_id, nombre) select id, city_id, business_id, user_id, 'Rosa' from operations where id = $1`, [o]);
    await x.q(`select set_config('tolatino.acceso', $1, true), set_config('tolatino.acceso_firma', $2, true)`, [antes.a ?? '', antes.f ?? '']);
    return [{ donde: `operation_id = ${o}` }];
  },
  // 1513, 1514 y 1516 · Los platos de una ayuda de Comida, su devolución al momento y un reporte de salud: siguen a la persona (sin sus disparadores: solo hace falta la fila).
  'help_request_items.user_id': async (x) => { const d = await deComida(x); return [{ donde: `id = ${(await sinDisparar(x, `insert into help_request_items (help_id, line_id, business_id, user_id, city_id, qty, what) values ($1, $2, $3, $4, 'hzl', 1, 'no_llego') returning id`, [d.h, d.l, x.biz, x.D])).id}` }]; },
  'instant_refunds.user_id': async (x) => { const d = await deComida(x); return [{ donde: `id = ${(await sinDisparar(x, `insert into instant_refunds (help_id, operation_id, business_id, user_id, city_id, amount_cents, state, why) values ($1, $2, $3, $4, 'hzl', 500, 'no', 'veces') returning id`, [d.h, d.o, x.biz, x.D])).id}` }]; },
  'pickup_switches.user_id': async (x) => { const d = await deComida(x); await sinDisparar(x, `insert into pickup_switches (operation_id, business_id, user_id, city_id, delivery_cents, tip_cents, before_cents, pays_cents, how) values ($1, $2, $3, 'hzl', 300, 100, 1400, 1000, 'persona') returning operation_id as id`, [d.o, x.biz, x.D]); return [{ donde: `operation_id = ${d.o}` }]; }, // 1517
  'health_reports.user_id': async (x) => { const d = await deComida(x); return [{ donde: `id = ${(await sinDisparar(x, `insert into health_reports (operation_id, business_id, city_id, user_id, kind, body) values ($1, $2, 'hzl', $3, 'malestar', 'Me cayó mal') returning id`, [d.o, x.biz, x.D])).id}` }]; },
  // C-12 (1508) · La nota de un negocio sobre su cliente: la escribe su equipo (aquí, sin sus disparadores: solo hace falta la fila).
  'cliente_notas.user_id': async (x) => {
    await x.q(`set local session_replication_role = replica`); await x.q(`insert into cliente_notas (business_id, user_id, city_id, nota) values ($1, $2, 'hzl', 'Sin cilantro')`, [x.biz, x.D]); await x.q(`set local session_replication_role = origin`);
    return [{ donde: `business_id = '${x.biz}'` }];
  },
  // P-3 (0558) · Lo apartado en un mercado de agricultores (no cobra nada) se mueve, también en el puesto que lleva la cuenta que queda.
  'puesto_apartados.user_id': async (x) => {
    const aparta = async (nombre) => { const p = (await x.q1(`insert into mercado_puestos (business_id, city_id, nombre) values ('mercado-agricultores-hzl', 'hzl', $1) returning id`, [nombre])).id;
      return { p, id: (await x.q1(`insert into puesto_apartados (puesto_id, business_id, city_id, user_id, clave, nombre, puesto_nombre, fecha, abre_at, cierra_at, corte_at, responde_antes, total_cents)
        values ($1, 'mercado-agricultores-hzl', 'hzl', $2, gen_random_uuid(), 'Rosa', $3, current_date + 3, now() + interval '3 days', now() + interval '3 days 6 hours', now() + interval '2 days', now() + interval '1 day', 500) returning id`, [p, x.D, nombre])).id }; };
    const a = await aparta('Verduras F9B'), b = await aparta('Quesos F9B'); await x.q(`update mercado_puestos set vendedor_id = $2, vendedor_at = now() where id = $1`, [b.p, x.H]);
    return [{ donde: `id = ${a.id}` }, { donde: `id = ${b.id}`, que: 'apartó en el puesto que lleva la cuenta que queda' }];
  },
  // 24 dic (S-113, 0714) · La beta de una ciudad.
  'city_beta_invites.user_id': async (x) => [{ donde: `id = ${(await x.q1(`insert into city_beta_invites (city_id, user_id, invited_by, reason) values ('hzl', $1, $2, 'Prueba F9B') returning id`, [x.D, x.X])).id}` }],
  // 24 dic (0713) · El puesto que lleva la cuenta que se va; también dos en el mismo mercado. Con las funciones de la app: fusion-puestos.cjs.
  'mercado_puestos.vendedor_id': async (x) => {
    const lleva = async (nombre) => (await x.q1(`insert into mercado_puestos (business_id, city_id, nombre, vendedor_id, vendedor_at) values ('mercado-agricultores-hzl', 'hzl', $1, $2, now()) returning id`, [nombre, x.D])).id;
    return [{ donde: `id = ${await lleva('Panes F9B')}` }, { donde: `id = ${await lleva('Flores F9B')}`, que: 'el segundo puesto en el mismo mercado' }];
  },
  'payments.user_id': async (x) => [{ donde: `id = ${(await x.q1(`insert into payments (operation_id, user_id, business_id, amount_cents, status) values ($1, $2, $3, 1200, 'captured') returning id`, [x.op, x.D, x.biz])).id}` }],
  // Una renta cerrada y un plan que paró el banco: con cobros por delante, la fusión no sigue (lo prueba fusion-dinero).
  'rentals.user_id': async (x) => [{ donde: `id = ${(await x.q1(`insert into rentals (operation_id, business_id, user_id, city_id, item_id, item_name, price_cents, deposit_cents, days, rent_cents, pick_on, due_on, expires_at, payment_method, status)
      values ($1, $2, $3, 'hzl', $4, '{"es":"Carro","en":"Car"}', 5000, 0, 2, 10000, current_date + 1, current_date + 3, now() + interval '1 day', 'pm_prueba_f9b', 'back') returning id`, [x.op, x.biz, x.D, x.item])).id}` }],
  'plan_subscriptions.user_id': async (x) => [{ donde: `id = ${(await x.q1(`insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, charge_day, first_visit_on, payment_method, status)
      values ($1, $2, $3, 'hzl', $4, 3000, 2, 1, 600, 5, current_date + 7, 'pm_prueba_f9b', 'paused') returning id`, [x.op, x.biz, x.D, x.item])).id}` }],
  'service_requests.user_id': async (x) => [{ donde: `id = ${(await x.q1(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, form, respond_by, vehicle_id)
      values ($1, 'pre', $2, 'hzl', 'NEG-AUTO', 'auto', '{}'::jsonb, now() + interval '1 day', $3) returning id`, [`P-9${crypto.randomInt(1e8, 1e9)}`, x.D, x.carro])).id}` }],
  'health_waits.user_id': async (x) => [{ donde: `id = ${(await x.q1(`insert into health_waits (user_id, business_id, item_id, day) values ($1, $2, $3, current_date + 3) returning id`, [x.D, x.biz, x.item])).id}` }],
  'wake_saves.user_id': async (x) => {
    await x.q1(`select set_config('tl.velorio', '1', true)`); // la marca de sus funciones: aquí solo interesa la fila
    const n = (await x.q1(`insert into wake_notices (business_id, city_id, first_name, last_name, closes_on) values ($1, 'hzl', 'Ramona', 'Peralta', current_date + 5) returning id`, [x.biz])).id;
    await x.q1(`insert into wake_saves (notice_id, user_id) values ($1, $2) returning notice_id`, [n, x.D]);
    await x.q1(`select set_config('tl.velorio', '', true)`);
    return [{ donde: `notice_id = '${n}'` }];
  },
  'waitlist_entries.user_id': async (x) => [{ donde: `id = ${(await x.q1(`insert into waitlist_entries (business_id, city_id, item_id, user_id) values ($1, 'hzl', $2, $3) returning id`, [x.biz, x.item, x.D])).id}` }],
  'help_requests.user_id': async (x) => [{ donde: `id = ${(await x.q1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, status) values ($1, $2, $3, 'hzl', $4, 'falta', 'resolved') returning id`,
    [`H-f9b${RUN}`, x.op, x.biz, x.D])).id}` }],
  'job_applications.user_id': async (x) => [{ donde: `id = ${(await x.q1(`insert into job_applications (number, job_id, business_id, city_id, user_id, name, phone, experience, days)
      values ($1, $2, $3, 'hzl', $4, 'Fusion Prueba', '+15705550123', 1, '{1}') returning id`, [`J-f9b${RUN}`, x.job, x.jobBiz, x.D])).id}` }],
  'reviews.user_id': async (x) => {
    const r = async (b, src) => (await x.q1(`insert into reviews (business_id, city_id, user_id, src, stars, body, lang) values ($1, 'hzl', $2, $3, 5, $4, 'es') returning id`, [b, x.D, src, `Muy buena atención y todo llegó a tiempo ${RUN}`])).id;
    const R1 = await r(x.biz, 'vis'), R2 = await r(x.bizH, 'vis'), R3 = await r(x.biz2, 'vis'), R4 = await r(x.biz3, 'vis');
    await x.q(`insert into review_helpful (review_id, user_id) values ($1, $2)`, [R3, x.H]);
    await x.q(`insert into content_reports (target_kind, target_id, business_id, city_id, reporter_user_id, reason) values ('review', $1, $2, 'hzl', $3, 'off')`, [String(R4), x.biz3, x.H]);
    return [{ donde: `id = ${R1}` }, { donde: `id = ${R2}`, queda: 'business_id', que: 'reseña del negocio de la cuenta que queda' },
      { donde: `id = ${R3}`, queda: 'review_helpful', que: 'la cuenta que queda la marcó útil' }, { donde: `id = ${R4}`, queda: 'content_reports', que: 'la cuenta que queda la reportó' }];
  },
  'post_comments.user_id': async (x) => [{ donde: `id = ${(await x.q1(`insert into post_comments (post_id, user_id, body) values ($1, $2, $3) returning id`, [x.bpost, x.D, `Qué rico ${RUN}`])).id}` }],
  'com_posts.author_user_id': async (x) => {
    const P1 = await x.post(x.D), P2 = await x.post(x.D, { kind: 'recomendacion', business: x.bizH }), P3 = await x.post(x.D), P4 = await x.post(x.D), P5 = await x.post(x.D), P6 = await x.post(x.D), P7 = await x.post(x.D);
    await x.mejor(P3, await x.coment(P3, x.H)); await x.mejor(P7, await x.coment(P7, x.X));
    await x.q(`insert into com_votes (target_kind, target_id, user_id, v) values ('post', $1, $2, 1)`, [P4, x.H]);
    await x.q(`insert into content_reports (target_kind, target_id, city_id, reporter_user_id, reason) values ('com_post', $1, 'hzl', $2, 'spam'), ('com_post', $3, 'hzl', $4, 'spam')`, [String(P5), x.H, String(P1), x.X]);
    await x.q(`insert into com_hidden_for (user_id, target_kind, target_id) values ($1, 'post', $2)`, [x.H, P6]);
    x.P1 = P1;
    return [{ donde: `id = ${P1}` }, { donde: `id = ${P7}`, que: 'con la mejor respuesta de otra persona' },
      { donde: `id = ${P2}`, queda: 'business_id', que: 'recomienda el negocio de la cuenta que queda' }, { donde: `id = ${P3}`, queda: 'best_comment_id', que: 'su mejor respuesta es de la cuenta que queda' },
      { donde: `id = ${P4}`, queda: 'com_votes', que: 'la cuenta que queda la votó' }, { donde: `id = ${P5}`, queda: 'content_reports', que: 'la cuenta que queda la reportó' },
      { donde: `id = ${P6}`, queda: 'com_hidden_for', que: 'la cuenta que queda la tiene oculta' }];
  },
  'com_comments.author_user_id': async (x) => {
    const C1 = await x.coment(x.PX, x.D), C2 = await x.coment(x.PH, x.D), C3 = await x.coment(x.PX, x.D, x.bizH), C4 = await x.coment(x.PX, x.D), C5 = await x.coment(x.PX, x.D), C6 = await x.coment(x.PX, x.D), C7 = await x.coment(x.PX, x.D);
    await x.mejor(x.PH, C2); await x.mejor(x.PX, C7);
    await x.q(`insert into com_votes (target_kind, target_id, user_id, v) values ('comment', $1, $2, 1)`, [C4, x.H]);
    await x.q(`insert into content_reports (target_kind, target_id, city_id, reporter_user_id, reason) values ('com_comment', $1, 'hzl', $2, 'spam')`, [String(C5), x.H]);
    await x.q(`insert into com_hidden_for (user_id, target_kind, target_id) values ($1, 'comment', $2)`, [x.H, C6]);
    return [{ donde: `id = ${C1}` }, { donde: `id = ${C7}`, que: 'la mejor respuesta de una publicación de otra persona' },
      { donde: `id = ${C2}`, queda: 'post_id', que: 'es la mejor respuesta de una publicación de la cuenta que queda' }, { donde: `id = ${C3}`, queda: 'business_id', que: 'recomienda el negocio de la cuenta que queda' },
      { donde: `id = ${C4}`, queda: 'com_votes', que: 'la cuenta que queda lo votó' }, { donde: `id = ${C5}`, queda: 'content_reports', que: 'la cuenta que queda lo reportó' },
      { donde: `id = ${C6}`, queda: 'com_hidden_for', que: 'la cuenta que queda lo tiene oculto' }];
  },
  'recommendations.by_user_id': async (x) => {
    const a = (await x.q1(`insert into recommendations (by_user_id, city_id, business_name) values ($1, 'hzl', 'Colmado Uno') returning id`, [x.D])).id;
    const b = (await x.q1(`insert into recommendations (by_user_id, city_id, business_name, business_id, status) values ($1, 'hzl', 'Prueba fusion9b', $2, 'joined') returning id`, [x.D, x.bizH])).id;
    return [{ donde: `id = ${a}` }, { donde: `id = ${b}`, queda: 'business_id', que: 'recomendó el negocio de la cuenta que queda' }];
  },
  'sponsorship_waits.user_id': async (x) => [{ donde: `id = ${(await x.q1(`insert into sponsorship_waits (kind, business_id, city_id, user_id) values ('negocio', $1, 'hzl', $2) returning id`, [x.bizH, x.D])).id}` }],
  'early_access.user_id': async (x) => [{ donde: `id = ${(await x.q1(`insert into early_access (user_id, zip, asked_city, lang, is_test) values ($1, '19020', 'CP 19020', 'es', true) returning id`, [x.D])).id}` }],
};

// Las cifras de la Comunidad según las filas (lo que mantienen follows_comunidad, com_posts_despues y, al cambiar el autor, com_autor_cifras). 30 nov
// (0264) · Un seguimiento terminado por la fusión (ended_at) queda en la tabla y no cuenta.
const CIFRAS = `select coalesce(cp.followers_n, 0) as followers_n, coalesce(cp.following_n, 0) as following_n, coalesce(cp.posts_n, 0) as posts_n, coalesce(cp.answers_best_n, 0) as answers_best_n,
    (select count(*)::int from follows f where f.target_kind = 'user' and f.target_id = u.id::text and f.ended_at is null) as followers_real,
    (select count(*)::int from follows f where f.follower_user_id = u.id and f.target_kind = 'user' and f.ended_at is null) as following_real,
    (select count(*)::int from com_posts p where p.author_user_id = u.id and p.status = 'visible') as posts_real,
    (select count(*)::int from com_posts p join com_comments k on k.id = p.best_comment_id where k.author_user_id = u.id) as answers_best_real
  from users u left join community_profiles cp on cp.user_id = u.id where u.id = $1`;

(async () => {
  const c = await db.connect();
  try {
    if (HASTA < 0) throw PARAR; // solo la 5: nada de la transacción
    await c.query('begin');
    const q = (s, v = []) => c.query(s, v), q1 = async (s, v = []) => (await c.query(s, v)).rows[0];

    // ── 0 · La lista sale del mapa; cada columna de relación tiene su decisión ──
    console.log('0 · Lo que la fusión mueve sale del mapa (data_map), y cada relación tiene su decisión (CON_LA_OTRA)');
    const mover = (await q(`select tabla, columna from data_map where fusion = 'mover' and rol = 'persona' order by orden`)).rows.map((r) => `${r.tabla}.${r.columna}`);
    ok(mover.length >= 25, `el mapa dice ${mover.length} filas «mover» (al menos 25)`);
    const sinCaso = mover.filter((k) => !CASOS[k]), sobran = Object.keys(CASOS).filter((k) => !mover.includes(k));
    ok(!sinCaso.length, `cada fila «mover» del mapa tiene su caso en esta prueba${sinCaso.length ? `; faltan: ${sinCaso.join(', ')}` : ''}`);
    ok(!sobran.length, `ningún caso de esta prueba sobra (todos están en el mapa)${sobran.length ? `; sobran: ${sobran.join(', ')}` : ''}`);
    const COL = F.CON_LA_OTRA;
    const faltan = [], viejas = [];
    for (const k of mover) {
      const [t, col] = k.split('.');
      const rel = new Set((await q(`select a.attname as c from pg_constraint k join pg_attribute a on a.attrelid = k.conrelid and a.attnum = any (k.conkey)
          where k.conrelid = $1::regclass and k.contype = 'f' and k.confrelid <> 'cities'::regclass
        union select column_name from information_schema.columns where table_schema = 'public' and table_name = $2 and column_name = 'target_id'
        union select columna from data_map where tabla = $2`, [t, t])).rows.map((r) => r.c).filter((x) => x !== col));
      const dec = COL[k]?.columnas ?? {};
      for (const r of rel) if (!dec[r]) faltan.push(`${k} → ${r}`);
      const cols = new Set((await q(`select column_name as c from information_schema.columns where table_schema = 'public' and table_name = $1`, [t])).rows.map((r) => r.c));
      for (const r of Object.keys(dec)) if (!cols.has(r)) viejas.push(`${k} → ${r} (no existe)`);
      for (const r of Object.keys(COL[k]?.encima ?? {})) if (!(await q1(`select to_regclass($1) is not null as si`, [`public.${r}`])).si) viejas.push(`${k} → encima ${r} (no existe)`);
    }
    for (const k of Object.keys(COL)) if (!mover.includes(k)) viejas.push(`${k} (no es una fila «mover» del mapa)`);
    ok(!faltan.length, `cada columna de relación de una tabla «mover» dice qué pasa cuando apunta a la cuenta que queda${faltan.length ? `; sin decidir: ${faltan.join(', ')}` : ''}`);
    ok(!viejas.length, `CON_LA_OTRA no nombra columnas ni tablas que no existen${viejas.length ? `: ${viejas.join(', ')}` : ''}`);
    if (parar('0')) throw PARAR;

    // ── 1 · Las cuentas y lo de cada tabla ──
    console.log('1 · Dos cuentas (D se va, H queda) y lo de D en cada tabla del mapa');
    const cuenta = async (n) => { for (let i = 0; i < 60; i++) { const f = await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), 'Fusion', $2, 'hzl', true) on conflict (phone) do nothing returning id::text`, [tel(), `${n} ${RUN}`]); if (f) return f.id; } throw new Error('sin teléfonos libres'); }; // el número lo pudo tomar otra prueba que corre a la vez
    const x = { q, q1, D: await cuenta('D'), H: await cuenta('H'), X: await cuenta('X'), B: await cuenta('B'), W: await cuenta('W'), E: await cuenta('E') };
    // 29 nov · En cadena: E (otra cuenta de la misma persona) ya se había fusionado en D. E seguía a D (se queda en E: era con la cuenta que quedó) y
    // tiene una advertencia en su historial (no impide fusionar); D, una sanción ya vencida.
    await q(`insert into follows (follower_user_id, target_kind, target_id) values ($1, 'user', $2)`, [x.E, x.D]);
    await q(`insert into sanctions (target_kind, target_id, kind, reason, by_staff) values ('user', $1, 'adv', 'Prueba fusion9b E', $2)`, [x.E, x.X]);
    await q(`insert into sanctions (target_kind, target_id, kind, reason, by_staff, starts_at, ends_at) values ('user', $1, 'mute7', 'Prueba fusion9b D', $2, now() - interval '9 days', now() - interval '2 days')`, [x.D, x.X]);
    const rE = await F.fusionar(c, { desde: x.E, hacia: x.D, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b E ${RUN}`, cambio: null });
    ok(rE.ok && (await q1(`select status || '|' || merged_into as v from users where id = $1`, [x.E])).v === `merged|${x.D}`, `en cadena: E se fusiona primero en D (${rE.ok ? 'fusionada' : rE.msg})`);
    const otros = (await q(`select id from businesses where status = 'active' and id <> 'sabor-dominicano' order by id limit 3`)).rows.map((r) => r.id);
    Object.assign(x, { biz: 'sabor-dominicano', biz2: otros[0], biz3: otros[1], biz4: otros[2], bizH: `f9b-${RUN}` });
    await q(`insert into businesses (id, city_id, category_id, name, owner_user_id) values ($1, 'hzl', 'NEG-FOOD', $2, $3)`, [x.bizH, `Prueba fusion9b ${RUN}`, x.H]);
    x.item = (await q1(`select id from items where business_id = $1 order by id limit 1`, [x.biz])).id;
    const job = await q1(`select id, business_id from job_postings order by id limit 1`); x.job = job.id; x.jobBiz = job.business_id;
    x.bpost = (await q1(`select id from business_posts order by id limit 1`)).id;
    x.dir = (await q1(`insert into user_addresses (user_id, label, street, zip, city_id) values ($1, 'casa', '12 E Diamond Ave', '18201', 'hzl') returning id`, [x.D])).id;
    x.carro = (await q1(`insert into user_vehicles (user_id, year, make, model) values ($1, 2015, 'Toyota', 'Corolla') returning id`, [x.D])).id;
    const pedido = async (b) => (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, pay_mode, client_key, subtotal_cents, total_cents, is_test, sent_at)
      values ($1, 'order', 'hzl', $2, $3, 'done', 'pickup', 'none', gen_random_uuid(), 1200, 1200, true, now()) returning id`, [String(900000000 + crypto.randomInt(0, 99999999)), b, x.D])).id;
    x.op = await pedido(x.biz); x.opH = await pedido(x.bizH);
    x.post = async (autor, o = {}) => (await q1(`insert into com_posts (city_id, author_kind, author_user_id, kind, topic, body, lang, business_id) values ('hzl', 'user', $1, $2, 'comida', $3, 'es', $4) returning id`,
      [autor, o.kind ?? 'pregunta', `Dónde venden un buen mangú cerca ${crypto.randomBytes(3).toString('hex')}`, o.business ?? null])).id;
    x.coment = async (post, autor, negocio = null) => (await q1(`insert into com_comments (post_id, city_id, author_user_id, body, lang, business_id) values ($1, 'hzl', $2, $3, 'es', $4) returning id`,
      [post, autor, `En la Broad hay uno bueno ${crypto.randomBytes(3).toString('hex')}`, negocio])).id;
    x.mejor = (post, comentario) => q(`update com_posts set best_comment_id = $2 where id = $1`, [post, comentario]);
    x.PX = await x.post(x.X); x.PH = await x.post(x.H); x.CH = await x.coment(x.PX, x.H);
    // Los bloqueos de D (seguridad): Y bloqueó a D; D bloqueó a Z, a quien H sigue; D silenció a H (entre las dos: no se copia).
    x.Y = await cuenta('Y'); x.Z = await cuenta('Z');
    await q(`insert into user_blocks (user_id, target_user_id, kind) values ($1, $2, 'block'), ($2, $3, 'block'), ($2, $4, 'mute')`, [x.Y, x.D, x.Z, x.H]);
    await q(`insert into follows (follower_user_id, target_kind, target_id) values ($1, 'user', $2)`, [x.H, x.Z]);
    const filas = [];
    for (const k of mover) {
      if (!CASOS[k]) continue;
      await q('savepoint caso');
      try { for (const f of await CASOS[k](x)) filas.push({ k, ...f }); await q('release savepoint caso'); }
      catch (e) { await q('rollback to savepoint caso'); ok(false, `${k}: no se pudo escribir su caso (${String(e.message).slice(0, 160)})`); }
    }
    const quedaDe = (k) => { const z = COL[k]; return z ? [...Object.entries(z.columnas), ...Object.entries(z.encima ?? {})].filter(([, v]) => 'queda' in v).map(([n]) => n) : []; };
    const sinFila = mover.flatMap((k) => quedaDe(k).filter((n) => !filas.some((f) => f.k === k && f.queda === n)).map((n) => `${k} → ${n}`));
    ok(!sinFila.length, `cada «queda» de CON_LA_OTRA tiene aquí una fila que lo prueba${sinFila.length ? `; sin fila: ${sinFila.join(', ')}` : ''}`);
    // 29 nov (0244) · Quienes siguen a D: X (pasa a H), H misma (se queda), W (ya sigue a H: se queda), B (H lo bloqueó: se queda) y E (fusionada: se queda).
    await q(`insert into follows (follower_user_id, target_kind, target_id) values ($1, 'user', $5), ($2, 'user', $5), ($3, 'user', $5), ($3, 'user', $6), ($4, 'user', $5)`, [x.X, x.H, x.W, x.B, x.D, x.H]);
    // Lo que D le dio a lo de H: un voto + a una publicación de H (con sus puntos, como puntosDelVoto) y otro a un comentario de H; un voto de D a lo
    // de X sigue contando. El «útil» de D y de X a una reseña de H (helpful_count = 2, como lo deja marcarUtil).
    x.PV = await x.post(x.H); x.CV = await x.coment(x.PX, x.H);
    await q(`insert into com_votes (target_kind, target_id, user_id, v) values ('post', $1, $3, 1), ('comment', $2, $3, 1), ('post', $4, $3, 1)`, [x.PV, x.CV, x.D, x.PX]);
    const ptsAntes = (await q1(`select pts_sumar($1::uuid, 'voto_post', 'com_vote', $2, 'com_post', $3, null) as n`, [x.H, `post:${x.PV}:${x.D}`, String(x.PV)])).n;
    x.RH = (await q1(`insert into reviews (business_id, city_id, user_id, src, stars, body, lang) values ($1, 'hzl', $2, 'vis', 4, $3, 'es') returning id`, [x.biz4, x.H, `Buena comida y buen trato siempre ${RUN}`])).id;
    await q(`insert into review_helpful (review_id, user_id) values ($1, $2), ($1, $3)`, [x.RH, x.D, x.X]);
    await q(`update reviews set helpful_count = (select count(*) from review_helpful where review_id = $1) where id = $1`, [x.RH]);
    const vAntes = await q1(`select (select up_n || '|' || score from com_posts where id = $1) as pv, (select up_n || '|' || score from com_comments where id = $2) as cv, (select up_n from com_posts where id = $3) as px, (select helpful_count from reviews where id = $4) as util`, [x.PV, x.CV, x.PX, x.RH]);
    ok(vAntes.pv === '1|1' && vAntes.cv === '1|1' && vAntes.util === 2 && ptsAntes > 0, `antes: la publicación y el comentario de H con el voto de D (${vAntes.pv}, ${vAntes.cv}), +${ptsAntes} puntos para H por ese voto, la reseña de H con 2 «útil»`);
    const antes = {};
    for (const u of ['D', 'H', 'X', 'B', 'W']) antes[u] = await q1(CIFRAS, [x[u]]);
    ok(['D', 'H', 'X', 'B', 'W'].every((u) => antes[u].followers_n === antes[u].followers_real && antes[u].following_n === antes[u].following_real && antes[u].posts_n === antes[u].posts_real && antes[u].answers_best_n === antes[u].answers_best_real),
      `antes de fusionar, las cifras de la Comunidad de cada persona son las de sus filas (D sigue a ${antes.D.following_n}, publicó ${antes.D.posts_n}, ${antes.D.answers_best_n} mejores respuestas)`);
    if (parar('1')) throw PARAR;

    // ── 2 · Fusionar D → H, en esta transacción ──
    console.log('2 · fusionar(D → H) y tabla por tabla');
    // La dueña o el equipo de un negocio no se fusiona: primero se transfiere (si no, el negocio quedaría con una cuenta que ya no entra).
    {
      const E1 = await cuenta('E1'), E2 = await cuenta('E2');
      await q(`insert into businesses (id, city_id, category_id, name, owner_user_id) values ($1, 'hzl', 'NEG-FOOD', $2, $3)`, [`f9b-e-${RUN}`, `Negocio de E1 ${RUN}`, E1]);
      await q(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2, 'staff', 'E2', 'active')`, [x.biz, E2]);
      for (const [e, que] of [[E1, 'la dueña de un negocio'], [E2, 'alguien del equipo activo de un negocio']]) {
        await q('savepoint e');
        const r = await F.fusionar(c, { desde: e, hacia: x.H, pidio: x.X, aprobo: x.B, motivo: 'Prueba fusion9b', cambio: null });
        const sigue = (await q1(`select status from users where id = $1`, [e])).status;
        await q('rollback to savepoint e');
        ok(!r.ok && /transfiere el negocio/.test(r.msg) && sigue === 'active', `${que} no se fusiona: «${r.ok ? 'se fusionó' : r.msg}»`);
      }
    }
    // Seguridad: una sanción activa en cualquiera de las dos (el estado de la cuenta, o una sanción viva de la Comunidad) no deja fusionar, y nada se
    // mueve; una sanción vencida ya no cuenta (la fusión se aplica, y se deshace aquí mismo).
    {
      const S1 = await cuenta('S1'), S2 = await cuenta('S2'), S3 = await cuenta('S3'), S4 = await cuenta('S4');
      await q(`update users set status = 'muted', status_until = now() + interval '7 days', status_reason = 'Prueba fusion9b' where id = $1`, [S1]);
      await q(`insert into sanctions (target_kind, target_id, kind, reason, by_staff, ends_at) values ('user', $1, 'nopub', 'Prueba fusion9b', $2, now() + interval '7 days')`, [S2, x.X]);
      await q(`update users set status = 'muted', status_until = now() - interval '1 day', status_reason = 'Prueba fusion9b' where id = $1`, [S3]);
      await q(`insert into favorites (user_id, kind, target_id) values ($1, 'business', $3), ($2, 'business', $3)`, [S1, S3, x.biz]);
      for (const [de, a, que, msg] of [[S1, S4, 'la cuenta que se va silenciada', 'La cuenta que se va tiene una sanción activa'], [S4, S2, 'la cuenta que queda con una sanción viva de la Comunidad', 'La cuenta que queda tiene una sanción activa']]) {
        await q('savepoint s');
        const r = await F.fusionar(c, { desde: de, hacia: a, pidio: x.X, aprobo: x.B, motivo: 'Prueba fusion9b', cambio: null });
        const nada = (await q1(`select (select status from users where id = $1) as st, (select count(*)::int from account_merges where from_user_id = $1) as am, (select count(*)::int from favorites where user_id = $2) as fav`, [de, S4]));
        await q('rollback to savepoint s');
        ok(!r.ok && r.msg.startsWith(msg) && /resuélvela \(o espera a que venza\) antes de fusionar/.test(r.msg) && nada.st !== 'merged' && nada.am === 0 && nada.fav === 0, `${que} no se fusiona y nada se movió: «${r.ok ? 'se fusionó' : r.msg}»`);
      }
      await q('savepoint s');
      const r3 = await F.fusionar(c, { desde: S3, hacia: S4, pidio: x.X, aprobo: x.B, motivo: 'Prueba fusion9b', cambio: null });
      const paso = (await q1(`select count(*)::int as n from favorites where user_id = $1`, [S4])).n;
      await q('rollback to savepoint s');
      ok(r3.ok && paso === 1, `una sanción ya vencida no cuenta: la fusión se aplica (${r3.ok ? 'movió su guardado' : r3.msg})`);
    }
    // 29 nov · Una cuenta que se está borrando no se fusiona (la que queda: lo fusionado se borraría con ella; la que se va: escaparía de su borrado):
    // la del equipo (deleted_pending) y la que pidió la persona (delete_at), en las dos puntas; nada se mueve.
    {
      const P1 = await cuenta('P1'), P2 = await cuenta('P2'), P3 = await cuenta('P3');
      await q(`update users set status = 'deleted_pending', delete_at = now() + interval '30 days' where id = $1`, [P1]);
      await q(`update users set delete_at = now() + interval '20 days', delete_reason = 'priv' where id = $1`, [P2]);
      await q(`insert into favorites (user_id, kind, target_id) values ($1, 'business', $3), ($2, 'business', $3)`, [P1, P3, x.biz]);
      for (const [de, a, que, msg] of [[P1, P3, 'la cuenta que se va se está borrando (equipo)', 'La cuenta que se va se está borrando'], [P3, P1, 'la cuenta que queda se está borrando (equipo)', 'La cuenta que queda se está borrando'],
        [P2, P3, 'la cuenta que se va pidió su borrado', 'La cuenta que se va tiene pedido su borrado'], [P3, P2, 'la cuenta que queda pidió su borrado', 'La cuenta que queda tiene pedido su borrado']]) {
        await q('savepoint b');
        const r = await F.fusionar(c, { desde: de, hacia: a, pidio: x.X, aprobo: x.B, motivo: 'Prueba fusion9b', cambio: null });
        const nada = await q1(`select (select status from users where id = $1) as st, (select count(*)::int from account_merges where from_user_id = $1) as am, (select count(*)::int from favorites where user_id = $2) as fav`, [de, a]);
        await q('rollback to savepoint b');
        ok(!r.ok && r.msg.startsWith(msg) && nada.st !== 'merged' && nada.am === 0 && nada.fav <= 1, `${que}: no se fusiona y nada se movió («${r.ok ? 'se fusionó' : r.msg}»)`);
      }
    }
    // Quién la pide y quién la aprueba: dos personas distintas (account_merges lo exige); aquí, dos cuentas de la prueba.
    const res = await F.fusionar(c, { desde: x.D, hacia: x.H, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b ${RUN}`, cambio: null });
    ok(res.ok, `la fusión se aplica (${res.ok ? `${Object.keys(res.tablas).length} tablas movidas, ${Object.keys(res.quedan).length} con filas que se quedaron` : res.msg})`);
    for (const k of mover) {
      const [t, col] = k.split('.'), mias = filas.filter((f) => f.k === k);
      if (!mias.length) continue;
      for (const f of mias) {
        const rs = (await q(`select ${col}::text as p from ${t} where ${f.donde}`)).rows;
        const espera = f.queda || f.choque ? x.D : x.H;
        const que = f.queda ? `se queda en la fusionada: ${f.que} (${f.queda})` : f.choque ? 'se queda en la fusionada: H ya tenía la misma' : `pasa a la cuenta que queda${f.que ? ` (${f.que})` : ''}`;
        ok(rs.length === 1 && rs[0].p === espera, `${k}: ${que}`);
      }
    }
    const am = await q1(`select tables, stayed from account_merges where from_user_id = $1`, [x.D]);
    const quedanEsp = {};
    for (const f of filas) if (f.queda || f.choque) quedanEsp[f.k] = (quedanEsp[f.k] ?? 0) + 1;
    quedanEsp['follows.target_id'] = 4; // H misma, W (ya seguía a H), B (bloqueo con H) y E (fusionada) siguen a D
    ok(am && JSON.stringify(Object.keys(am.stayed).sort()) === JSON.stringify(Object.keys(quedanEsp).sort()) && Object.entries(quedanEsp).every(([k, n]) => am.stayed[k] === n),
      `account_merges.stayed anota lo que se quedó en la fusionada (por apuntar a la otra cuenta o por chocar), por tabla (${JSON.stringify(am?.stayed)})`);
    // Los bloqueos (seguridad).
    const bq = async (a, b, k = 'block') => (await q1(`select count(*)::int as n from user_blocks where user_id = $1 and target_user_id = $2 and kind = $3 and removed_at is null`, [a, b, k])).n;
    ok(res.ok && res.bloqueos === 2, `fusionar copia 2 bloqueos de D a H (${res.ok ? res.bloqueos : '-'})`);
    ok(await bq(x.Y, x.H) === 1 && await bq(x.Y, x.D) === 1, 'Y bloqueó a la cuenta que se va: ahora bloquea también a la que queda (el de la fusionada sigue)');
    ok(await bq(x.H, x.Z) === 1 && await bq(x.D, x.Z) === 1, 'la cuenta que se va bloqueó a Z: la que queda también lo bloquea');
    ok(!(await q1(`select 1 as x from follows where follower_user_id = $1 and target_kind = 'user' and target_id = $2`, [x.H, x.Z]))
      && (await q1(`select unfollowed->>'ida' as ida from user_blocks where user_id = $1 and target_user_id = $2 and removed_at is null`, [x.H, x.Z])).ida === 'true',
      'el seguimiento de la que queda a Z se cae con el bloqueo copiado, como al bloquear (queda anotado para volver si se desbloquea)');
    ok(await bq(x.D, x.H, 'mute') === 1 && !(await q1(`select 1 as x from user_blocks where user_id = $1 and target_user_id = $1`, [x.H])), 'el silencio entre las dos cuentas no se copia (nadie se silencia a sí mismo)');
    ok(am && mover.every((k) => !filas.some((f) => f.k === k && !f.queda && !f.choque) || am.tables[k] >= 1), 'account_merges.tables anota cada tabla que se movió');
    if (parar('2')) throw PARAR;

    // ── 2b · Lo que sigue a la persona (0244) ──
    console.log('2b · Lo que otras personas tienen con D, lo que D le dio a H, la reseña de conflicto de interés, la cadena, la sanción y el archivo');
    const sigue = async (a, b) => !!(await q1(`select 1 as x from follows where follower_user_id = $1 and target_kind = 'user' and target_id = $2`, [a, b]));
    ok(await sigue(x.X, x.H) && !(await sigue(x.X, x.D)), 'X seguía a la cuenta que se va: ahora sigue a la que queda (la misma fila, cambió a quién sigue)');
    const asiMismo = (await q1(`select count(*)::int as n from follows where target_kind = 'user' and target_id = follower_user_id::text and follower_user_id = any ($1::uuid[])`, [[x.H, x.D, x.E]])).n;
    ok(asiMismo === 0, `después de las dos fusiones nadie de la persona se sigue a sí mismo (ni H, ni D, ni E): ${asiMismo}`);
    ok(await sigue(x.H, x.D) && await sigue(x.W, x.D) && await sigue(x.W, x.H) && await sigue(x.B, x.D) && !(await sigue(x.B, x.H)) && await sigue(x.E, x.D) && !(await sigue(x.E, x.H)),
      'quien no pasa sigue a la fusionada, tal cual: la que queda misma (nadie se sigue a sí mismo), W (ya seguía a la que queda), B (hay un bloqueo con la que queda) y E (fusionada)');
    ok(am?.tables['follows.target_id'] === 1 && am?.stayed['follows.target_id'] === 4, `account_merges: 1 seguidor pasó y 4 se quedaron siguiendo a la fusionada (${am?.tables['follows.target_id']} / ${am?.stayed['follows.target_id']})`);
    // 30 nov (0264) · Lo que contaba a la persona dos veces deja de contar, con su estado (la fila queda: nada se borra): el seguimiento entre las dos
    // cuentas (D a H y H a D), el de E a D (en cadena: E se fusionó antes en D) y el de W a D (W ya sigue a H: la sigue una vez). El de B a D sigue vivo (B
    // no sigue a H: es su único seguimiento de esa persona), y el de W y el de X a H también.
    const estado = async (a, b) => (await q1(`select coalesce(ended_reason, 'vivo') as r from follows where follower_user_id = $1 and target_kind = 'user' and target_id = $2`, [a, b]))?.r ?? 'no está';
    const est = [await estado(x.D, x.H), await estado(x.H, x.D), await estado(x.E, x.D), await estado(x.W, x.D), await estado(x.B, x.D), await estado(x.W, x.H), await estado(x.X, x.H)];
    ok(est.join(',') === 'fusion,fusion,fusion,fusion,vivo,vivo,vivo',
      `el seguimiento entre las cuentas de la persona (D a H, H a D, E a D) y el doble de W (sigue a D y a H) quedan terminados por la fusión; los de B a D, W a H y X a H, vivos (${est.join(',')})`);
    const vDesp = await q1(`select (select up_n || '|' || score from com_posts where id = $1) as pv, (select up_n || '|' || score from com_comments where id = $2) as cv, (select up_n from com_posts where id = $3) as px, (select helpful_count from reviews where id = $4) as util,
        (select string_agg(case when target_kind = 'post' and target_id = $3 then 'X' else 'H' end || ':' || target_kind || ':' || counted, ',' order by target_kind = 'post' and target_id = $3, target_kind) from com_votes where user_id = $5) as votos,
        (select coalesce(sum(delta), 0)::int from points_entries where user_id = $6 and ref_kind = 'com_vote' and ref_id = $7) as pts`, [x.PV, x.CV, x.PX, x.RH, x.D, x.H, `post:${x.PV}:${x.D}`]);
    ok(vDesp.pv === '0|0' && vDesp.cv === '0|0' && vDesp.px === vAntes.px, `los votos de D a lo de H dejan de contar en sus cifras (publicación ${vDesp.pv}, comentario ${vDesp.cv}); el de D a lo de X sigue contando (${vDesp.px})`);
    ok(vDesp.votos === 'H:comment:false,H:post:false,X:post:true' && res.ok && res.votos === 2, `los votos quedan (un estado, nada se borra): counted = false los dos de lo de H, true el de lo de X (${vDesp.votos})`);
    ok(vDesp.pts === 0 && res.ok && res.puntos === -ptsAntes, `los puntos que el voto de D le dio a H se revierten con su asiento inverso (neto ${vDesp.pts}; fusionar dice ${res.ok ? res.puntos : '-'})`);
    ok(vDesp.util === 1 && res.ok && res.utiles === 1 && (await q1(`select reviews_utiles($1) as n`, [x.RH])).n === 1 && !!(await q1(`select 1 as x from review_helpful where review_id = $1 and user_id = $2`, [x.RH, x.D])),
      `el «útil» de D a la reseña de H deja de contar (helpful_count ${vDesp.util}, el de X sí; la marca queda)`);
    const R2 = filas.find((f) => f.k === 'reviews.user_id' && f.queda === 'business_id').donde.replace(/\D/g, '');
    const coi = await q1(`select (select reason || '|' || status || '|' || reporter_user_id from content_reports where target_kind = 'review' and target_id = $1 and reason = 'coi') as rep,
        (select count(*)::int from queue_items where queue = 'rep' and subject_kind = 'review' and subject_id = $1 and status = 'open') as caso`, [R2]);
    // 29 nov (0254) · A nombre de la cuenta fusionada (la autora; ya no entra), no de quien aplicó la fusión: no ocupa su lugar (content_reports_uno_idx).
    ok(coi.rep === `coi|open|${x.D}` && coi.caso === 1 && res.ok && res.coi === 1, `la reseña de conflicto de interés que se quedó abre un reporte «coi» a nombre de la cuenta fusionada (no de quien aplicó la fusión) y un caso en Reportes de contenido (${coi.rep}, ${coi.caso} caso)`);
    ok(!(await q1(`select 1 as x from content_reports where target_kind = 'review' and target_id = $1 and reporter_user_id = $2`, [R2, x.B])),
      'quien aplicó la fusión no tiene la reseña como «reportada»: su lugar para reportarla está libre');
    const fus = (await q(`select id::text, nivel from fusionadas_en($1::uuid) order by nivel, fusionadas_en.id`, [x.H])).rows.map((r) => `${r.id === x.D ? 'D' : r.id === x.E ? 'E' : r.id}:${r.nivel}`).join(',');
    ok(fus === 'D:1,E:2', `fusionadas_en(H), en cadena: D en el nivel 1 y E en el 2 (${fus})`);
    const hist = (await q(`select target_id from sanctions where target_kind = 'user' and target_id = any (sus_cuentas($1::uuid)) order by starts_at`, [x.H])).rows.map((r) => r.target_id === x.D ? 'D' : r.target_id === x.E ? 'E' : 'H');
    ok(hist.join(',') === 'D,E', `el historial de sanciones de la que queda trae las de sus fusionadas, en cadena (la escalera no se reinicia): ${hist.join(',') || 'ninguna'}`);
    {
      await q('savepoint s');
      let msg = 'no lanzó';
      try { await AP.aplicarSancion(c, { userId: x.D, ciudad: 'hzl', kind: 'mute7', motivo: 'Prueba fusion9b', staffId: x.X }); }
      catch (e) { msg = e instanceof AP.SancionNoAplica ? e.message : `otro error: ${e.message}`; }
      const n = (await q1(`select count(*)::int as n from sanctions where target_kind = 'user' and target_id = $1`, [x.D])).n;
      await q('rollback to savepoint s');
      ok(/^Esa cuenta se fusionó con la de Fusion H: sanciona la que quedó/.test(msg) && n === 1, `aplicarSancion a la fusionada falla claro con la cuenta que quedó y no deja una sanción muda («${msg.slice(0, 90)}»; sanciones de D: ${n})`);
      await q('savepoint s');
      let msgE = 'no lanzó';
      try { await AP.aplicarSancion(c, { userId: x.E, ciudad: 'hzl', kind: 'adv', motivo: 'Prueba fusion9b', staffId: x.X }); } catch (e) { msgE = e.message; }
      await q('rollback to savepoint s');
      ok(/^Esa cuenta se fusionó con la de Fusion H: /.test(msgE), `en cadena, la cuenta que quedó al final (E → D → H): «${msgE.slice(0, 60)}»`);
      await q('savepoint s');
      const sid = await AP.aplicarSancion(c, { userId: x.H, ciudad: 'hzl', kind: 'adv', motivo: 'Prueba fusion9b', staffId: x.X }).catch((e) => `error: ${e.message}`);
      await q('rollback to savepoint s');
      ok(/^\d+$/.test(String(sid)), `a la que quedó sí se le aplica (${sid})`);
    }
    {
      const consultas = await X9.datosDeCuenta(x.H, c);
      const { zip } = await X9.armarZip(consultas, false, c);
      const z = leerZip(zip), J = (k) => (z[`${k}.json`] ? JSON.parse(z[`${k}.json`].toString("utf8")) : []);
      const nombres = Object.keys(z);
      ok(J('cuenta-fusionada-1/perfil')[0]?.id === x.D && J('cuenta-fusionada-2/perfil')[0]?.id === x.E && !('merged_into' in (J('cuenta-fusionada-1/perfil')[0] ?? {})),
        'el archivo de la que queda trae lo de sus fusionadas, cada una en su carpeta (cuenta-fusionada-1/ es D, cuenta-fusionada-2/ es E), sin merged_into');
      ok(J('cuenta-fusionada-1/resenas').some((r) => String(r.id) === R2) && J('cuenta-fusionada-1/sigues').length === 2 && J('cuenta-fusionada-2/sigues').length === 1,
        'lo que se quedó en la fusionada sale en el archivo: la reseña de conflicto de interés, lo que D seguía (la que queda y alguien bloqueado) y lo que E seguía');
      ok(nombres.filter((k) => k.startsWith('cuenta-fusionada-')).every((k) => z[k].length > 2) && !nombres.includes('cuenta-fusionada-1/pedidos_citas_y_reservas.json') && nombres.includes('sanciones.json'),
        'de las fusionadas solo salen las partes que traen algo (sus pedidos pasaron a la que queda: no sale el archivo vacío); las de la persona salen siempre');
      ok(J('cuenta-fusionada-1/sanciones').length === 1 && J('cuenta-fusionada-2/sanciones').length === 1 && /cuenta-fusionada-1\/, cuenta-fusionada-2\/…: lo que quedó en tus otras cuentas/.test(z['LEEME.txt'].toString('utf8')),
        'sus sanciones van en su carpeta y el LEEME explica las carpetas de las cuentas fusionadas (ES/EN)');
    }
    // 29 nov (0246 · LAUNCH 9b «Fusión 0244: lo que dejó la tercera revisión de Fable») · (M1) El reporte «coi» que abrió la fusión es de To'Latino
    // (by_system): reporter_user_id sigue siendo quien la aplicó (B), pero no sale en su archivo (datosDeCuenta + armarZip reales; lo suyo sí) ni cuenta
    // en su cupo del día (reportarContenido real, con esta transacción por base).
    {
      ok((await q1(`select by_system::text as s, reporter_user_id::text as r from content_reports where target_kind = 'review' and target_id = $1 and reason = 'coi'`, [R2])).s === 'true',
        "el reporte «coi» que abrió la fusión es de To'Latino (by_system), aunque lleve a una cuenta");
      // 29 nov (0254) · El «coi» va a nombre de la cuenta fusionada: no sale en el archivo de la persona (la carpeta de su fusionada tampoco lo trae).
      {
        const zh = leerZip((await X9.armarZip(await X9.datosDeCuenta(x.H, c), false, c)).zip), rd = zh['cuenta-fusionada-1/reportaste.json'];
        ok(!rd || !JSON.parse(rd.toString('utf8')).some((r) => r.target_id === R2), "el archivo de la persona no trae el reporte «coi» de To'Latino en la carpeta de su fusionada (va a su nombre, pero no es suyo)");
      }
      await q('savepoint m1');
      // El de la app anterior (o de antes de la 0254) va a nombre de quien aplicó la fusión: se monta uno así sobre otra reseña para ver que no es suyo.
      const RV = filas.find((f) => f.k === 'reviews.user_id' && f.queda === 'content_reports').donde.replace(/\D/g, '');
      await q(`insert into content_reports (target_kind, target_id, business_id, city_id, reporter_user_id, reason, note, by_system) values ('review', $1, $2, 'hzl', $3, 'coi', 'Fusión de cuentas (app anterior)', true)`, [RV, x.biz3, x.B]);
      await q(`insert into content_reports (target_kind, target_id, business_id, city_id, reporter_user_id, reason) values ('review', $1, $2, 'hzl', $3, 'off')`, [String(x.RH), x.biz4, x.B]);
      const zb = leerZip((await X9.armarZip(await X9.datosDeCuenta(x.B, c), false, c)).zip), suyos = JSON.parse(zb['reportaste.json'].toString('utf8'));
      ok(suyos.length === 1 && suyos[0].target_id === String(x.RH) && !suyos.some((r) => r.target_id === RV),
        `el archivo de quien aplicó la fusión no trae el reporte «coi» de To'Latino (el de la app anterior, a su nombre); el suyo sí (${suyos.map((r) => r.target_id).join(', ') || 'ninguno'})`);
      const RC = cargar('apps/web/lib/reportar-contenido.ts', { './db': { db: () => c }, './compa/tapar': cargar('apps/web/lib/compa/tapar.ts') }), CUPO = /Ya reportaste mucho hoy/;
      for (let i = 0; i < 8; i++) await q(`insert into content_reports (target_kind, target_id, city_id, reporter_user_id, reason) values ('job', $1, 'hzl', $2, 'spam')`, [`f9b-${RUN}-${i}`, x.B]);
      const r9 = await RC.reportarContenido(x.B, 'job', String(x.job), 'spam', '');
      await q(`insert into content_reports (target_kind, target_id, city_id, reporter_user_id, reason) values ('job', $1, 'hzl', $2, 'spam')`, [`f9b-${RUN}-9`, x.B]);
      const r10 = await RC.reportarContenido(x.B, 'job', String(x.job), 'spam', '');
      await q('rollback to savepoint m1');
      ok(!(r9.ok === false && CUPO.test(r9.msg.es)) && r10.ok === false && CUPO.test(r10.msg.es),
        `el reporte «coi» de To'Latino no cuenta en el cupo de 10 reportes al día de quien aplicó la fusión: con 9 suyos todavía reporta (${r9.ok ? 'reportó' : r9.msg.es}); con 10 suyos, no`);
    }
    // (M3) Al revés: lo que la cuenta que queda le dio a lo de la que se va que se quedó en la fusionada (por ese voto o esa marca no se movió) deja de
    // contar, con sus puntos revertidos una sola vez. Aparte (D2 se va, H2 queda; E2, otra cuenta de la misma persona, ya se había fusionado en H2), en un
    // punto de guardado que se deshace.
    {
      await q('savepoint m3');
      const [D2, H2, X2, E2] = [await cuenta('D2'), await cuenta('H2'), await cuenta('X2'), await cuenta('E2')];
      const PD = await x.post(D2), CD = await x.coment(x.PX, D2);
      await q(`insert into com_votes (target_kind, target_id, user_id, v) values ('post', $1, $3, 1), ('comment', $2, $3, 1), ('post', $1, $4, 1)`, [PD, CD, H2, X2]);
      const ptsD = (await q1(`select pts_sumar($1::uuid, 'voto_post', 'com_vote', $2, 'com_post', $3, null) as n`, [D2, `post:${PD}:${H2}`, String(PD)])).n;
      const RD = (await q1(`insert into reviews (business_id, city_id, user_id, src, stars, body, lang) values ($1, 'hzl', $2, 'vis', 4, $3, 'es') returning id`, [x.biz4, D2, `Buen servicio y buen precio siempre ${RUN}`])).id;
      await q(`insert into review_helpful (review_id, user_id) values ($1, $2), ($1, $3), ($1, $4)`, [RD, H2, E2, X2]);
      await q(`update reviews set helpful_count = 3 where id = $1`, [RD]);
      const rE2 = await F.fusionar(c, { desde: E2, hacia: H2, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b E2 ${RUN}`, cambio: null });
      const r2 = await F.fusionar(c, { desde: D2, hacia: H2, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b D2 ${RUN}`, cambio: null });
      const v2 = await q1(`select (select author_user_id::text from com_posts where id = $1) as autor, (select up_n from com_posts where id = $1) as pd, (select up_n from com_comments where id = $2) as cd,
          (select string_agg(case when user_id = $3 then 'H2' else 'X2' end || ':' || counted, ',' order by user_id = $3 desc) from com_votes where target_kind = 'post' and target_id = $1) as votos,
          (select counted from com_votes where target_kind = 'comment' and target_id = $2 and user_id = $3) as vc,
          (select coalesce(sum(delta), 0)::int from points_entries where user_id = $4 and ref_kind = 'com_vote' and ref_id = $5) as pts,
          (select helpful_count from reviews where id = $6) as util, (select user_id::text from reviews where id = $6) as autora,
          (select count(*)::int from review_helpful where review_id = $6) as marcas`, [PD, CD, H2, D2, `post:${PD}:${H2}`, RD]);
      ok(rE2.ok && r2.ok && v2.autor === D2 && v2.autora === D2, `la publicación y la reseña de la que se va que la que queda votó y marcó se quedan en la fusionada (${r2.ok ? 'fusionada' : r2.msg})`);
      ok(v2.pd === 1 && v2.cd === 0 && v2.votos === 'H2:false,X2:true' && v2.vc === false && r2.ok && r2.votosVuelta === 2,
        `los votos de la que queda a lo de la que se va que se quedó en la fusionada dejan de contar (publicación ${v2.pd}, comentario ${v2.cd}: ${v2.votos}); el de otra persona sigue contando`);
      const otra = (await q1(`select pts_revertir($1::uuid, 'com_vote', $2, 'voto') as n`, [D2, `post:${PD}:${H2}`])).n;
      const neto = (await q1(`select coalesce(sum(delta), 0)::int as n from points_entries where user_id = $1 and ref_kind = 'com_vote' and ref_id = $2`, [D2, `post:${PD}:${H2}`])).n;
      ok(ptsD > 0 && v2.pts === 0 && r2.ok && r2.puntosVuelta === -ptsD && otra === 0 && neto === 0,
        `los puntos que el voto de la que queda le dio a la que se va se revierten una sola vez (+${ptsD}, fusionar ${r2.ok ? r2.puntosVuelta : '-'}, otra vez ${otra}, neto ${neto})`);
      ok(v2.util === 1 && r2.ok && r2.utilesVuelta === 1 && (await q1(`select reviews_utiles($1) as n`, [RD])).n === 1 && v2.marcas === 3,
        `el «útil» de la que queda (y de su otra fusionada) a la reseña de la que se va deja de contar; el de otra persona sí (helpful_count ${v2.util}; las marcas quedan)`);
      await q('savepoint m3b');
      let msgV = 'no lanzó';
      try { await q(`select com_votos_fusion_vuelta($1::uuid, $2::uuid)`, [D2, H2]); } catch (e) { msgV = e.message; }
      await q('rollback to savepoint m3b');
      await q(`update com_votes set counted = false where target_kind = 'post' and target_id = $1 and user_id = $2`, [PD, X2]);
      ok(msgV === 'com_votos_fusion_vuelta: solo dentro de la fusión de esa cuenta a esa otra' && (await q1(`select counted from com_votes where target_kind = 'post' and target_id = $1 and user_id = $2`, [PD, X2])).counted === true,
        `com_votos_fusion_vuelta fuera de la fusión lanza («${msgV.slice(0, 80)}») y fuera de ella un voto no deja de contar`);
      await q('rollback to savepoint m3');
    }
    // (M2) La purga saca las fotos del almacén DESPUÉS de su commit: lib/datos/purgar.ts real (su base: esta transacción, cada tx un punto de guardado) y
    // un almacén de mentira. Si la persona restaura su cuenta justo antes del candado, la purga no hace nada y ninguna foto sale (ni la suya ni la de su
    // fusionada); vencida otra vez, sale completa y sus fotos salen después del commit, la maestra primero; la que el almacén no deja borrar queda
    // anotada con su error (media_deletions) y el reintento del barrido la saca.
    {
      await q('savepoint m2');
      const G = new Map(), borradas = [], ROTA = new Set();
      const medios = {
        mediosListos: () => true, guardarObjeto: async (k, b) => { G.set(k, b); }, existeObjeto: async (k) => G.has(k),
        leerObjeto: async (k) => { if (!G.has(k)) throw new Error('almacenamiento 404'); return G.get(k); },
        borrarObjeto: async (k) => { if (ROTA.has(k)) { ROTA.delete(k); throw new Error('almacenamiento 503: prueba fusion9b'); } borradas.push(k); G.delete(k); },
      };
      let restaurar = null, sp = 0;
      const cli = { query: async (t, p) => {
        if (restaurar && /pg_advisory_xact_lock/.test(String(t)) && String(p?.[0] ?? '').startsWith('purga:')) { await c.query(`update users set delete_at = null, delete_reason = null where id = $1`, [restaurar]); restaurar = null; }
        return c.query(t, p);
      } };
      const baseP = { db: () => cli, tx: async (fn) => { const s = `pz${++sp}`; await c.query(`savepoint ${s}`); try { const r = await fn(cli); await c.query(`release savepoint ${s}`); return r; } catch (e) { await c.query(`rollback to savepoint ${s}`); throw e; } } };
      const V = cargar('apps/web/lib/fotos-variantes.ts', { './db': baseP, './medios': medios });
      const PG = cargar('apps/web/lib/datos/purgar.ts', { '../db': baseP, './mapa': mapaTs, '../mensajes-vecinos': { MENSAJES_DE: `select x.id from dm_messages x where x.sender_user_id = $1::uuid` },
        '../medios': medios, '../fotos-variantes': V, '../fotos-privadas': cargar('apps/web/lib/fotos-privadas.ts', { './db': baseP, './medios': medios, './fotos-variantes': V }) });
      const [D3, H3] = [await cuenta('D3'), await cuenta('H3')];
      const variantes = (k) => V.clavesVariantes(k, 900, null);
      const foto = async (u) => {
        const id = crypto.randomUUID(), llave = `n/${id}.jpg`;
        await q(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, w) values ($1, 'user', $2::text, $3, $2::uuid, 'visible', 900)`, [id, u, `/medios/${llave}`]);
        G.set(llave, Buffer.from('jpg')); for (const k of variantes(llave)) G.set(k, Buffer.from('webp'));
        return { id, llave };
      };
      const fH = await foto(H3), fD = await foto(D3), total = G.size;
      const r3 = await F.fusionar(c, { desde: D3, hacia: H3, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b D3 ${RUN}`, cambio: null });
      await q(`update users set delete_at = now() - interval '1 minute', delete_reason = 'priv' where id = $1`, [H3]);
      restaurar = H3;
      const p1 = await PG.purgarCuenta(H3);
      const nada = await q1(`select (select count(*)::int from purge_runs where user_id = any ($1::uuid[])) as runs,
          (select count(*)::int from media_deletions d where d.media_id = any ($2::uuid[])) as cola,
          (select count(*)::int from media where id = any ($2::uuid[]) and purged_at is null and url like '/medios/n/%') as vivas, (select delete_at is null from users where id = $3) as restaurada`, [[H3, D3], [fH.id, fD.id], H3]);
      ok(r3.ok && !p1.ok && nada.restaurada && nada.runs === 0 && nada.cola === 0 && nada.vivas === 2 && G.size === total && !borradas.length,
        `la purga con una restauración a mitad no pierde fotos: no hace nada y las dos fotos (la suya y la de su fusionada) siguen en el almacén con sus variantes (${G.size}/${total}; borradas: ${borradas.length})`);
      await q(`update users set delete_at = now() - interval '1 minute', delete_reason = 'priv' where id = $1`, [H3]);
      ROTA.add(fD.llave);
      const p2 = await PG.purgarCuenta(H3);
      const cola = (await q(`select media_id::text as m, done_at is not null as hecha, attempts, last_error from media_deletions where media_id = any ($1::uuid[]) order by id`, [[fH.id, fD.id]])).rows;
      const cH = cola.find((r) => r.m === fH.id), cD = cola.find((r) => r.m === fD.id);
      ok(p2.ok && p2.fusionadas === 1 && p2.fotos === 1 && cola.length === 2 && cH?.hecha === true && !G.has(fH.llave) && variantes(fH.llave).every((k) => !G.has(k))
        && borradas.indexOf(fH.llave) >= 0 && borradas.indexOf(fH.llave) < Math.min(...variantes(fH.llave).map((k) => borradas.indexOf(k))),
        `vencida otra vez: la purga sale completa (con su fusionada) y sus fotos salen del almacén después del commit, la maestra antes que sus variantes (${p2.ok ? 'completa' : `faltan ${p2.pendientes}`}, ${cola.length} anotadas)`);
      ok(cD?.hecha === false && cD.attempts === 1 && /almacenamiento 503/.test(cD.last_error ?? '') && G.has(fD.llave),
        `la foto que el almacén no dejó borrar queda anotada con su error para reintentar (no se pierde en silencio): ${cD ? `${cD.attempts} intento, «${cD.last_error}»` : 'sin anotar'}`);
      await q(`update media_deletions set next_at = now() where media_id = $1`, [fD.id]);
      const re = await PG.sacarAnotadas(null);
      ok(re.hechas >= 1 && re.fallidas === 0 && !G.has(fD.llave) && variantes(fD.llave).every((k) => !G.has(k)) && (await q1(`select done_at is not null as h from media_deletions where media_id = $1`, [fD.id])).h,
        `el reintento del barrido saca la foto que había quedado y la deja hecha (${re.hechas} hecha(s), ${re.fallidas} fallida(s))`);
      await q('rollback to savepoint m2');
    }
    // 29 nov (0248 · LAUNCH 9b «Fusión 0246: lo que dejó la cuarta revisión de Fable») · (M1) El reintento con el ancho nulo: la fila de la foto no sabe
    // su ancho (w nulo; la maestra mide 900 y tiene su variante de 900) y el almacén no deja borrar una variante después de la maestra: el ancho leído
    // queda en su fila ANTES de borrar la maestra y el reintento, que ya no la encuentra, saca también la de 900 (la fila queda hecha sin nada de la
    // persona en el almacén). Un almacén que no contesta al leer la maestra no borra nada en ese intento. (M2) Las fotos que pasan de los intentos de
    // Configuración (purga_foto_alerta_intentos) van en UNA alerta de su corrida (un aviso por Admin con «2 fotos», no uno por foto, y solo el código del
    // último error); sin ningún Admin activo, o con un aviso que no quedó, la alerta no se marca y la vuelta siguiente no repite a quien ya lo tiene;
    // Privacidad (purgaDe) las cuenta aparte, de TODAS las corridas de la cuenta; la alerta se cierra sola cuando sale la última (un aviso, una vez).
    // purgar.ts y fotos-variantes.ts reales (con sharp), un almacén de mentira que falla a mitad y avisos de mentira con su «unaVez» (como avisos.ts).
    {
      await q('savepoint m4');
      const sharp = require(path.join(ENT.RAIZ, 'apps/web/node_modules/sharp'));
      const JPG = await sharp({ create: { width: 900, height: 600, channels: 3, background: { r: 30, g: 110, b: 150 } } }).jpeg({ quality: 80 }).toBuffer();
      const G = new Map(), ROTA = new Set(), SIEMPRE = new Set(), LEER_ROTA = new Set(), avisos = [], tiene = new Set(), FALLA = new Set();
      const medios = {
        mediosListos: () => true, guardarObjeto: async (k, b) => { G.set(k, b); }, existeObjeto: async (k) => G.has(k),
        leerObjeto: async (k) => { if (LEER_ROTA.has(k)) throw new Error('almacenamiento 503: prueba fusion9b (leer)'); if (!G.has(k)) throw new Error('almacenamiento 404'); return G.get(k); },
        borrarObjeto: async (k) => { if (SIEMPRE.has(k)) throw new Error(`almacenamiento 503: <Error><Code>SlowDown</Code><Key>${k}</Key></Error>`); if (ROTA.has(k)) { ROTA.delete(k); throw new Error('almacenamiento 503: prueba fusion9b'); } G.delete(k); },
      };
      let sp4 = 0;
      const baseP = { db: () => c, tx: async (fn) => { const s = `pw${++sp4}`; await c.query(`savepoint ${s}`); try { const r = await fn(c); await c.query(`release savepoint ${s}`); return r; } catch (e) { await c.query(`rollback to savepoint ${s}`); throw e; } } };
      const V = cargar('apps/web/lib/fotos-variantes.ts', { './db': baseP, './medios': medios });
      const PG = cargar('apps/web/lib/datos/purgar.ts', { '../db': baseP, './mapa': mapaTs, '../mensajes-vecinos': { MENSAJES_DE: `select x.id from dm_messages x where x.sender_user_id = $1::uuid` },
        '../medios': medios, '../fotos-variantes': V, '../fotos-privadas': cargar('apps/web/lib/fotos-privadas.ts', { './db': baseP, './medios': medios, './fotos-variantes': V }),
        '../barrido-uno': cargar('apps/web/lib/barrido-uno.ts'), '../avisos': { avisar: async (u, tpl, v, o) => {
          // Como avisos.ts: el de un Admin en FALLA no queda (false, una vez); con unaVez, a quien ya lo tiene no se le repite (true sin otro aviso).
          if (FALLA.has(u)) { FALLA.delete(u); return false; }
          const k = o?.unaVez ? `${o.unaVez}:${u}` : null;
          if (k && tiene.has(k)) return true;
          if (k) tiene.add(k);
          avisos.push({ u, tpl, v, o }); return true;
        } } });
      const D4 = await cuenta('D4'), anchos = V.anchosDe(900);
      const foto = async () => {
        const id = crypto.randomUUID(), llave = `n/${id}.jpg`;
        await q(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status) values ($1, 'user', $2::text, $3, $2::uuid, 'visible')`, [id, D4, `/medios/${llave}`]);
        G.set(llave, JPG); for (const w of anchos) G.set(V.claveVariante(id, w), Buffer.from('webp'));
        return { id, llave, suyas: () => [...G.keys()].filter((k) => k.includes(id)) };
      };
      const fA = await foto(), fB = await foto(), fC = await foto(), fD = await foto();
      ROTA.add(V.claveVariante(fA.id, 320)); LEER_ROTA.add(fB.llave); SIEMPRE.add(fC.llave); SIEMPRE.add(fD.llave);
      await q(`update users set delete_at = now() - interval '1 minute', delete_reason = 'priv' where id = $1`, [D4]);
      const p4 = await PG.purgarCuenta(D4);
      const fila = async (m) => q1(`select id::text, run_id::text as run, w, attempts, last_error, done_at is not null as hecha from media_deletions where media_id = $1`, [m]);
      const [a1, b1] = [await fila(fA.id), await fila(fB.id)];
      ok(p4.ok && anchos.includes(900) && a1?.w === 900 && a1.attempts === 1 && !a1.hecha && !G.has(fA.llave) && G.has(V.claveVariante(fA.id, 900)),
        `el primer intento guarda el ancho de la maestra (900) en su fila antes de borrarla, aunque falle después con una variante (w ${a1?.w ?? 'nulo'}, ${a1?.attempts} intento; quedan ${fA.suyas().length} variantes)`);
      ok(b1?.attempts === 1 && b1.w === null && !b1.hecha && /almacenamiento 503/.test(b1.last_error ?? '') && fB.suyas().length === 1 + anchos.length,
        `un almacén que no contesta al leer la maestra no borra nada en ese intento: la foto y sus variantes siguen y el barrido la reintenta (${fB.suyas().length}/${1 + anchos.length}, «${b1?.last_error ?? ''}»)`);
      LEER_ROTA.clear();
      const re4 = await PG.sacarAnotadas([a1.id, b1.id]);
      const [a2, b2] = [await fila(fA.id), await fila(fB.id)];
      ok(re4.hechas === 2 && re4.fallidas === 0 && a2.hecha && b2.hecha && b2.w === 900 && !fA.suyas().length && !fB.suyas().length,
        `el reintento con el ancho nulo saca también la variante del ancho de la maestra: la fila queda hecha sin nada de la persona en el almacén (quedan: ${[...fA.suyas(), ...fB.suyas()].join(', ') || 'nada'})`);
      // (M2) Las que no salen (C y D, el almacén no las deja borrar). Un segundo Admin (en esta transacción) para ver lo de «a cada uno».
      const N = (await q1(`select cfg_int('purga_foto_alerta_intentos') as n`)).n, ADM2 = await cuenta('ADM2');
      await q(`insert into staff_members (user_id, role, status) values ($1, 'admin', 'active')`, [ADM2]);
      const adm = (await q1(`select count(*)::int as n from staff_members where role = 'admin' and status = 'active'`)).n;
      const [c1, d1] = [await fila(fC.id), await fila(fD.id)];
      const alertaDe = async () => q1(`select a.id::text, a.notified_at is not null as avisada, a.closed_at is not null as cerrada, a.close_notified_at is not null as cierre, a.media_n as n,
          (select count(*)::int from media_deletions d where d.alert_id = a.id) as fotos from media_deletion_alerts a where a.run_id = $1::bigint order by a.id desc limit 1`, [c1.run]);
      // Una vuelta de alertarFotosAtascadas con lo que deja en el registro (console.error) y su error, si lanza.
      const vuelta = async () => { const log = [], ce = console.error; console.error = (...a) => log.push(a.join(' '));
        try { return { ...(await PG.alertarFotosAtascadas()), log }; } catch (e) { return { error: String(e.message), log }; } finally { console.error = ce; } };
      const deA = (tpl, id) => avisos.filter((x) => x.tpl === tpl && x.o?.ref?.[1] === id);
      await q(`update media_deletions set attempts = $2 - 1 where id = any ($1::bigint[])`, [[c1.id, d1.id], N]);
      await vuelta();
      const a0 = await alertaDe();
      await q(`update media_deletions set attempts = $2 where id = any ($1::bigint[])`, [[c1.id, d1.id], N]);
      await q('savepoint m4z');
      await q(`update staff_members set status = 'paused' where role = 'admin' and status = 'active'`);
      const vz = await vuelta(), az = await alertaDe();
      await q('rollback to savepoint m4z');
      ok(c1.run === d1.run && !a0 && az?.fotos === 2 && !az.avisada && !!vz.error && vz.log.some((l) => /no hay ningún Admin activo a quien avisar/.test(l)) && !deA('purga_fotos_atascadas', az.id).length,
        `sin ningún Admin activo, la alerta no se marca como avisada y el registro lo dice (por debajo de ${N} intentos, ninguna alerta; «${(vz.log.find((l) => /Admin activo/.test(l)) ?? vz.error ?? 'no lanzó').slice(0, 90)}»)`);
      FALLA.add(ADM2);
      const v1 = await vuelta(), a1x = await alertaDe(), tras1 = deA('purga_fotos_atascadas', a1x?.id).length;
      const v2 = await vuelta(), a2x = await alertaDe(), tras2 = deA('purga_fotos_atascadas', a1x?.id);
      ok(adm >= 2 && !!v1.error && v1.log.some((l) => /1 de \d+ avisos al equipo no quedaron/.test(l)) && !a1x.avisada && tras1 === adm - 1 && !v2.error && a2x.id === a1x.id && a2x.avisada
        && tras2.length === adm && new Set(tras2.map((x) => x.u)).size === adm && tras2.filter((x) => x.u === ADM2).length === 1,
        `un Admin cuyo aviso no quedó: la alerta no se marca; la vuelta siguiente se lo manda solo a él, sin repetirlo a quien ya lo tenía (${tras1} y luego ${tras2.length} aviso(s) a ${adm} Admin(s))`);
      ok(a2x.fotos === 2 && a2x.n === 2 && tras2.every((x) => x.v.fotos?.es === '2 fotos' && x.v.fotos?.en === '2 photos' && x.v.error === 'almacenamiento 503' && !JSON.stringify(x.v).includes(fC.id) && !JSON.stringify(x.v).includes(fD.id)
          && x.v.intentos === String(N) && x.o.href === `/admin/usuarios/${D4}?tab=privacidad` && x.o.unaVez === `purga_fotos:${a2x.id}`),
        `las dos fotos que no salen van en UNA alerta de su purga (un aviso por Admin con «${tras2[0]?.v.fotos?.es}», no uno por foto), con el enlace a su Privacidad y solo el código del último error («${tras2[0]?.v.error}», sin el texto del almacén)`);
      await vuelta();
      const pr = await PG.purgaDe(D4);
      ok(deA('purga_fotos_atascadas', a2x.id).length === adm && pr?.fotosEsperan === 2 && pr.fotosAlerta === 2 && pr.fotosSinAviso === 0 && pr.fotosIntentos === N && /<Key>n\//.test(pr.fotosError ?? ''),
        `Privacidad cuenta aparte las fotos de la alerta, con el texto completo del último error (solo ahí); otra vuelta no repite el aviso (esperan ${pr?.fotosEsperan}, en la alerta ${pr?.fotosAlerta})`);
      SIEMPRE.delete(fC.llave);
      await PG.sacarAnotadas([c1.id]); await vuelta();
      const am = await alertaDe(), cierreAntes = deA('purga_fotos_salieron', am.id).length;
      SIEMPRE.clear();
      await PG.sacarAnotadas([d1.id]);
      const vc = await vuelta(); await vuelta();
      const ac = await alertaDe(), ce = deA('purga_fotos_salieron', ac.id), pr2 = await PG.purgaDe(D4);
      ok(!am.cerrada && cierreAntes === 0 && ac.id === am.id && ac.cerrada && ac.cierre && vc.cerradas === 1 && ce.length === adm && new Set(ce.map((x) => x.u)).size === adm && ce.every((x) => x.v.fotos?.es === '2 fotos')
        && deA('purga_fotos_atascadas', ac.id).length === adm && pr2?.fotosEsperan === 0 && pr2.fotosAlerta === 0 && !fC.suyas().length && !fD.suyas().length,
        `la alerta sigue abierta mientras quede una foto y se cierra sola cuando sale la última: un solo aviso por Admin, y Privacidad ya no las cuenta (${ce.length} aviso(s) de cierre a ${adm} Admin(s))`);
      // Dos corridas: una anterior, incompleta, con una foto que todavía espera (ok = false; la purga se repitió y la siguiente salió limpia).
      const R0 = (await q1(`insert into purge_runs (user_id, city_id, delete_at, started_at, finished_at, tables_n, rows_n, pending_n, businesses_n, media_n, ok, is_test)
          values ($1, 'hzl', now() - interval '2 hours', now() - interval '1 hour', now() - interval '1 hour', 1, 1, 1, 0, 1, false, true) returning id::text`, [D4])).id;
      await q(`insert into media_deletions (run_id, url, w, attempts, last_error, next_at) values ($1, $2, 900, 2, 'almacenamiento 503: prueba fusion9b (la primera corrida)', now() + interval '1 day')`, [R0, `/medios/n/${crypto.randomUUID()}.jpg`]);
      const pr3 = await PG.purgaDe(D4);
      ok(pr3?.ok === true && pr3.fotosEsperan === 1 && pr3.fotosAlerta === 0 && pr3.fotos === p4.fotos + 1,
        `Privacidad cuenta las fotos de TODAS las corridas de la cuenta: la que espera en la primera (incompleta) sale aunque la última esté limpia (esperan ${pr3?.fotosEsperan}, fotos ${pr3?.fotos})`);
      await q('rollback to savepoint m4');
    }
    // 29 nov (0256 · LAUNCH 9b «Fusión 0254: lo que queda», (1)) · CON_LA_OTRA con la persona entera, en cadena: E8 se fusionó en D8 y G8 en H8; después D8
    // en H8. Lo que G8 (de la persona de H8) hizo con lo de D8 se queda en D8, como si lo hubiera hecho H8: D8 seguía a G8 y ocultó una publicación de G8;
    // G8 votó una publicación y un comentario de D8, reportó otros dos y una reseña, y marcó «útil» otra; la mejor respuesta de una pregunta de D8 es de G8,
    // y un comentario de D8 es la mejor respuesta de una pregunta de G8. Lo de D8 con E8 (su fusionada de antes) tampoco pasa a H8: D8 seguía a E8 y ocultó
    // una publicación de E8, la mejor respuesta de una pregunta de D8 es de E8, y E8 ocultó una publicación y un comentario de D8. Sin la persona, esa
    // fusión fallaría entera (follows_antes y com_autor_antes, 0256) o dejaría a H8 siguiendo a su otra cuenta y con lo suyo «reportado» por ella misma.
    // Lo de otra persona (X8) pasa como siempre. (Va antes de la de 0254, M5: con la fusión en su punto de guardado, un defecto aquí sale con su mensaje.) Lo de G8 que se queda en G8 al fusionarse en H8 (por lo que H8 le hizo: H8 votó una pregunta, una
    // publicación y un comentario de G8) y lo de E8 que se queda en E8 al fusionarse en D8 (D8 ocultó su publicación; su comentario es la mejor
    // respuesta de una pregunta de D8; lo que E8 ocultó de D8) es lo que hace la cadena.
    {
      await q('savepoint m8');
      const [E8, D8, G8, H8, X8] = [await cuenta('E8'), await cuenta('D8'), await cuenta('G8'), await cuenta('H8'), await cuenta('X8')];
      const PDb = await x.post(D8), PDe = await x.post(D8), PDv = await x.post(D8), PDr = await x.post(D8), PDh = await x.post(D8), PDn = await x.post(D8);
      const PGq = await x.post(G8), PGx = await x.post(G8), PEx = await x.post(E8), PX8 = await x.post(X8);
      const CGb = await x.coment(PDb, G8), CEe = await x.coment(PDe, E8), CDm = await x.coment(PGq, D8);
      const CDv = await x.coment(PX8, D8), CDr = await x.coment(PX8, D8), CDh = await x.coment(PX8, D8), CDn = await x.coment(PX8, D8);
      await x.mejor(PDb, CGb); await x.mejor(PDe, CEe); await x.mejor(PGq, CDm);
      // D8 sigue a G8 y también a H8 (si no, al fusionarse G8 en H8 ese seguimiento pasa a seguir a H8), a E8 y a X8.
      await q(`insert into follows (follower_user_id, target_kind, target_id) values ($1, 'user', $2), ($1, 'user', $3), ($1, 'user', $4), ($1, 'user', $5)`, [D8, G8, E8, X8, H8]);
      await q(`insert into com_votes (target_kind, target_id, user_id, v) values ('post', $1, $2, 1), ('comment', $3, $2, 1), ('post', $4, $5, 1), ('post', $6, $5, 1), ('comment', $7, $5, 1), ('post', $8, $9, 1)`,
        [PDv, G8, CDv, PGq, H8, PGx, CGb, PDn, X8]);
      await q(`insert into content_reports (target_kind, target_id, city_id, reporter_user_id, reason) values ('com_post', $1, 'hzl', $3, 'spam'), ('com_comment', $2, 'hzl', $3, 'spam')`, [String(PDr), String(CDr), G8]);
      await q(`insert into com_hidden_for (user_id, target_kind, target_id) values ($1, 'post', $2), ($1, 'post', $3), ($4, 'post', $5), ($4, 'comment', $6)`, [D8, PGx, PEx, E8, PDh, CDh]);
      const resena8 = async (b) => (await q1(`insert into reviews (business_id, city_id, user_id, src, stars, body, lang) values ($1, 'hzl', $2, 'vis', 4, $3, 'es') returning id`, [b, D8, `Buena atención y buen precio siempre ${RUN}`])).id;
      const RDu = await resena8(x.biz2), RDr = await resena8(x.biz3);
      await q(`insert into review_helpful (review_id, user_id) values ($1, $2)`, [RDu, G8]);
      await q(`insert into content_reports (target_kind, target_id, business_id, city_id, reporter_user_id, reason) values ('review', $1, $2, 'hzl', $3, 'off')`, [String(RDr), x.biz3, G8]);
      const rE8 = await F.fusionar(c, { desde: E8, hacia: D8, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b E8 ${RUN}`, cambio: null });
      const rG8 = await F.fusionar(c, { desde: G8, hacia: H8, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b G8 ${RUN}`, cambio: null });
      const autor = async (t, id) => (await q1(`select ${t === 'reviews' ? 'user_id' : 'author_user_id'}::text as a from ${t} where id = $1`, [id])).a;
      const quien = (u) => ({ [E8]: 'E8', [D8]: 'D8', [G8]: 'G8', [H8]: 'H8', [X8]: 'X8' })[u] ?? u;
      const antes8 = [await autor('com_posts', PGq), await autor('com_posts', PGx), await autor('com_comments', CGb), await autor('com_posts', PEx), await autor('com_comments', CEe)].map(quien).join(',');
      ok(rE8.ok && rG8.ok && antes8 === 'G8,G8,G8,E8,E8', `en cadena (0256), antes de juntar las dos personas: lo de G8 que H8 votó se quedó en G8 y lo de E8 que D8 ocultó o marcó como mejor respuesta, en E8 (${antes8})`);
      // La fusión de D8 en H8, en su punto de guardado: si la base la rechaza (sin la persona en CON_LA_OTRA), sale aquí con su error y la prueba sigue.
      let r8;
      await q('savepoint m8f');
      try { r8 = await F.fusionar(c, { desde: D8, hacia: H8, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b D8 ${RUN}`, cambio: null }); await q('release savepoint m8f'); }
      catch (e) { await q('rollback to savepoint m8f'); r8 = { ok: false, msg: `lanzó: ${e.message}` }; }
      const sigueA = async (a, b) => !!(await q1(`select 1 as x from follows where follower_user_id = $1 and target_kind = 'user' and target_id = $2`, [a, b]));
      const oculta = async (u, id) => !!(await q1(`select 1 as x from com_hidden_for where user_id = $1 and target_kind = 'post' and target_id = $2`, [u, id]));
      const enD = async (t, ids) => { const r = []; for (const id of ids) r.push(quien(await autor(t, id))); return r.join(','); };
      const h8 = { posts: await enD('com_posts', [PDb, PDv, PDr]), coms: await enD('com_comments', [CDm, CDv, CDr]), resenas: await enD('reviews', [RDu, RDr]),
        sigue: await sigueA(D8, G8) && !(await sigueA(H8, G8)), oculta: await oculta(D8, PGx) && !(await oculta(H8, PGx)),
        votos: (await q1(`select string_agg(counted::text, ',' order by target_kind, target_id) as v from com_votes where user_id = $1`, [G8])).v };
      ok(r8.ok && h8.posts === 'D8,D8,D8' && h8.coms === 'D8,D8,D8' && h8.resenas === 'D8,D8' && h8.sigue && h8.oculta && h8.votos === 'false,false',
        `en cadena (0256), lo que alguien de la persona de la que queda (G8, fusionada en H8) hizo con lo de la que se va se queda en la fusionada, como si lo hubiera hecho la que queda: la mejor respuesta, lo votado y lo reportado (publicaciones ${h8.posts}, comentarios ${h8.coms}), las reseñas marcadas y reportadas (${h8.resenas}), seguir a G8 y ocultar lo de G8 (${h8.sigue}/${h8.oculta}); sus votos ya no cuentan (${h8.votos}) (${r8.ok ? 'fusionada' : r8.msg})`);
      const d8 = { posts: await enD('com_posts', [PDe, PDh]), coms: await enD('com_comments', [CDh]), sigue: await sigueA(D8, E8) && !(await sigueA(H8, E8)), oculta: await oculta(D8, PEx) && !(await oculta(H8, PEx)) };
      ok(r8.ok && d8.posts === 'D8,D8' && d8.coms === 'D8' && d8.sigue && d8.oculta,
        `en cadena (0256), lo de la que se va con su fusionada de antes (E8) tampoco pasa a la que queda: la mejor respuesta de E8, lo que E8 ocultó (publicación ${d8.posts}, comentario ${d8.coms}), seguir a E8 y ocultar lo de E8 (${d8.sigue}/${d8.oculta})`);
      const n8 = { posts: await enD('com_posts', [PDn]), coms: await enD('com_comments', [CDn]), sigue: await sigueA(H8, X8),
        suya: (await q1(`select count(*)::int as n from follows where follower_user_id = $1 and target_kind = 'user' and target_id = any (sus_cuentas($1::uuid))`, [H8])).n };
      ok(r8.ok && n8.posts === 'H8' && n8.coms === 'H8' && n8.sigue && n8.suya === 0,
        `en cadena (0256), lo de otra persona pasa como siempre (publicación ${n8.posts}, comentario ${n8.coms}, seguir a X8 ${n8.sigue}) y la que queda no termina siguiendo a ninguna cuenta de su persona (${n8.suya})`);
      await q('rollback to savepoint m8');
    }
    // 29 nov (0256, revisión) · La copia de los bloqueos con la persona entera, en cadena: cuando eran cuatro personas, D11 silenció a E11 y bloqueó a G11
    // y a Y11, y G11 bloqueó a D11. E11 se fusiona en D11, G11 en H11 y después D11 en H11. Ni el silencio a E11 ni el bloqueo a G11 pasan a H11 (sería
    // silenciar o bloquear a su propia persona, con com_bloqueados(H11, G11) verdadero), ni el de G11 a D11 pasa a G11 → H11 (su fusionada bloqueándola);
    // el de otra persona (Y11) sí.
    {
      await q('savepoint m9');
      const [E11, D11, G11, H11, Y11] = [await cuenta('E11'), await cuenta('D11'), await cuenta('G11'), await cuenta('H11'), await cuenta('Y11')];
      await q(`insert into user_blocks (user_id, target_user_id, kind) values ($1, $2, 'mute'), ($1, $3, 'block'), ($1, $4, 'block'), ($3, $1, 'block')`, [D11, E11, G11, Y11]);
      const rE11 = await F.fusionar(c, { desde: E11, hacia: D11, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b E11 ${RUN}`, cambio: null });
      const rG11 = await F.fusionar(c, { desde: G11, hacia: H11, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b G11 ${RUN}`, cambio: null });
      const rD11 = await F.fusionar(c, { desde: D11, hacia: H11, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b D11 ${RUN}`, cambio: null });
      const b11 = await q1(`select (select count(*)::int from user_blocks where removed_at is null and ((user_id = $1 and target_user_id = any ($2::uuid[])) or (user_id = any ($2::uuid[]) and target_user_id = $1))) as suya,
          (select count(*)::int from user_blocks where removed_at is null and user_id = $1 and target_user_id = $3 and kind = 'block') as otra,
          (select bool_or(com_bloqueados($1, z)) from unnest($2::uuid[]) z) as bloq`, [H11, [E11, G11], Y11]);
      ok(rE11.ok && rG11.ok && rD11.ok && rD11.bloqueos === 1 && b11.suya === 0 && b11.otra === 1 && b11.bloq === false,
        `en cadena (0256), la copia de los bloqueos no deja a la que queda bloqueando ni silenciando a su persona (E11, G11), ni a su fusionada bloqueándola: ${b11.suya}; el de otra persona sí pasa (${b11.otra}; fusionar copió ${rD11.ok ? rD11.bloqueos : rD11.msg})`);
      await q('rollback to savepoint m9');
    }
    // 29 nov (0254 · LAUNCH 9b «Fusión 0246: lo que queda de la tercera revisión de Fable») · En cadena: E5 se fusionó en D5 y G5 en H5; después D5 en H5.
    // Lo que una cuenta de la persona le dio a lo de otra deja de contar con sus puntos revertidos UNA vez, en los dos sentidos: lo de E5 a lo de H5, lo de
    // H5 a lo de E5 (que se quedó en E5), lo de G5 a la publicación de D5 (0256: se queda en D5, como lo que votó H5 misma) y lo de E5 a lo de G5; el voto de otra persona
    // sigue contando. El «útil» se recalcula en las reseñas de toda la cadena (una de H5 que E5 marcó; una de E5 que H5 marcó). Y la que queda no puede
    // volver a contar su voto: quitarlo y volver a ponerlo, la base lo rechaza (lo propio no se vota, con toda la persona).
    {
      await q('savepoint m5');
      const [E5, D5, G5, H5, X5] = [await cuenta('E5'), await cuenta('D5'), await cuenta('G5'), await cuenta('H5'), await cuenta('X5')];
      const PE = await x.post(E5), PG = await x.post(G5), PD = await x.post(D5), PH = await x.post(H5);
      // Lo que hace que se queden: D5 reportó la de E5 (se queda en E5) y H5 la de G5 (se queda en G5). La de D5 la votó G5: 0256 · se queda en D5 (alguien de la persona de H5 la votó; antes pasaba a H5 con ese voto).
      await q(`insert into content_reports (target_kind, target_id, city_id, reporter_user_id, reason) values ('com_post', $1, 'hzl', $2, 'spam'), ('com_post', $3, 'hzl', $4, 'spam')`, [String(PE), D5, String(PG), H5]);
      const votos = [[PH, E5, H5], [PE, H5, E5], [PD, G5, D5], [PG, E5, G5], [PH, X5, H5]];
      const pts = {};
      for (const [p, u, autor] of votos) {
        await q(`insert into com_votes (target_kind, target_id, user_id, v) values ('post', $1, $2, 1)`, [p, u]);
        pts[`${p}:${u}`] = (await q1(`select pts_sumar($1::uuid, 'voto_post', 'com_vote', $2, 'com_post', $3, null) as n`, [autor, `post:${p}:${u}`, String(p)])).n;
      }
      const RE = (await q1(`insert into reviews (business_id, city_id, user_id, src, stars, body, lang) values ($1, 'hzl', $2, 'vis', 4, $3, 'es') returning id`, [x.biz4, E5, `Buen trato y buen precio siempre ${RUN}`])).id;
      const RH5 = (await q1(`insert into reviews (business_id, city_id, user_id, src, stars, body, lang) values ($1, 'hzl', $2, 'vis', 5, $3, 'es') returning id`, [x.biz4, H5, `Todo muy rico y a tiempo siempre ${RUN}`])).id;
      // D5 marca la de E5 (por esa marca se queda en E5), H5 y X5 también; E5 y X5 marcan la de H5.
      await q(`insert into review_helpful (review_id, user_id) values ($1, $3), ($1, $4), ($1, $5), ($2, $6), ($2, $5)`, [RE, RH5, D5, H5, X5, E5]);
      await q(`update reviews set helpful_count = reviews_utiles(id) where id = any ($1::bigint[])`, [[RE, RH5]]);
      const rE = await F.fusionar(c, { desde: E5, hacia: D5, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b E5 ${RUN}`, cambio: null });
      const rG = await F.fusionar(c, { desde: G5, hacia: H5, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b G5 ${RUN}`, cambio: null });
      const antes5 = await q1(`select (select string_agg(p.id || ':' || p.author_user_id, ',' order by p.id) from com_posts p where p.id = any ($1::bigint[])) as autores,
          (select string_agg(counted::text, ',' order by target_id, user_id) from com_votes where target_kind = 'post' and target_id = any ($1::bigint[])) as contados,
          (select helpful_count from reviews where id = $2) as ue, (select helpful_count from reviews where id = $3) as uh`, [[PE, PG, PD, PH], RE, RH5]);
      ok(rE.ok && rG.ok && antes5.autores === `${PE}:${E5},${PG}:${G5},${PD}:${D5},${PH}:${H5}` && !/false/.test(antes5.contados) && antes5.ue === 2 && antes5.uh === 2,
        `en cadena, antes de juntar las dos personas: E5 ya está en D5 y G5 en H5 (lo de cada una se quedó en ella), los cinco votos cuentan y las dos reseñas tienen 2 «útil» (${antes5.contados}; ${antes5.ue}/${antes5.uh})`);
      const r5 = await F.fusionar(c, { desde: D5, hacia: H5, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b D5 ${RUN}`, cambio: null });
      const de5 = async () => q1(`select (select author_user_id::text from com_posts where id = $1) as pd_autor,
          (select json_object_agg(target_id || ':' || user_id, counted) from com_votes where target_kind = 'post' and target_id = any ($2::bigint[])) as contados,
          (select json_object_agg(id, up_n) from com_posts where id = any ($2::bigint[])) as up,
          (select helpful_count from reviews where id = $3) as ue, (select helpful_count from reviews where id = $4) as uh`, [PD, [PE, PG, PD, PH], RE, RH5]);
      const d5 = await de5();
      const cuenta5 = (p, u) => d5.contados[`${p}:${u}`];
      ok(r5.ok && d5.pd_autor === D5 && cuenta5(PH, E5) === false && cuenta5(PE, H5) === false && cuenta5(PD, G5) === false && cuenta5(PG, E5) === false && cuenta5(PH, X5) === true,
        `en cadena, lo de E a lo de H y lo de H a lo de E dejan de contar (también lo de G5 a la publicación de D5, que se quedó en D5, y lo de E5 a lo de G5); el de otra persona sigue (${JSON.stringify(d5.contados)})`);
      ok(d5.up[PH] === 1 && d5.up[PE] === 0 && d5.up[PD] === 0 && d5.up[PG] === 0 && r5.ok && r5.votos === 2 && r5.votosVuelta === 2,
        `las cifras de cada publicación dejan de contar los votos de la persona (${JSON.stringify(d5.up)}); fusionar dice ${r5.ok ? `${r5.votos} a lo de la que queda y ${r5.votosVuelta} a lo de la que se va` : r5.msg}`);
      const netos = [];
      for (const [p, u, autor] of votos) netos.push((await q1(`select coalesce(sum(delta), 0)::int as n from points_entries where user_id = $1 and ref_kind = 'com_vote' and ref_id = $2`, [autor, `post:${p}:${u}`])).n);
      const otra5 = [];
      for (const [p, u] of votos.slice(0, 4)) otra5.push((await q1(`select coalesce(sum(pts_revertir(t.z, 'com_vote', $1, 'voto')), 0)::int as n from unnest($2::uuid[]) as t (z)`, [`post:${p}:${u}`, [E5, D5, G5, H5]])).n);
      const sumados = votos.slice(0, 4).reduce((a, [p, u]) => a + pts[`${p}:${u}`], 0);
      ok(Object.values(pts).every((n) => n > 0) && netos.slice(0, 4).every((n) => n === 0) && netos[4] === pts[`${PH}:${X5}`] && r5.ok && r5.puntos + r5.puntosVuelta === -sumados && otra5.every((n) => n === 0),
        `en cadena, los puntos de cada voto de la persona se revierten una sola vez, en la cuenta que los recibió (neto ${netos.join('/')}; fusionar ${r5.ok ? r5.puntos + r5.puntosVuelta : '-'} de ${sumados}; otra vez ${otra5.join('/')}); los del voto de otra persona quedan`);
      ok(d5.ue === 1 && d5.uh === 1 && r5.ok && r5.utiles === 1 && r5.utilesVuelta === 1,
        `en cadena, el «útil» se recalcula en las reseñas de toda la cadena: la de H5 que E5 marcó y la de E5 que H5 marcó quedan con 1, el de otra persona (${d5.ue}/${d5.uh}; fusionar ${r5.ok ? `${r5.utiles} + ${r5.utilesVuelta}` : '-'})`);
      // La que queda quita su voto a lo de su fusionada (se puede) y lo vuelve a poner: la base lo rechaza (antes contaba otra vez).
      const quita = (await q1(`select com_votar('post', $1::bigint, $2::uuid, 1::smallint, null) as v`, [PE, H5])).v;
      await q('savepoint m5v');
      let msg5 = 'no lanzó';
      try { await q(`select com_votar('post', $1::bigint, $2::uuid, 1::smallint, null)`, [PE, H5]); } catch (e) { msg5 = e.message; }
      await q('rollback to savepoint m5v');
      await q('savepoint m5w');
      let msgG = 'no lanzó';
      try { await q(`insert into com_votes (target_kind, target_id, user_id, v) values ('post', $1, $2, 1)`, [PE, G5]); } catch (e) { msgG = e.message; }
      await q('rollback to savepoint m5w');
      const upE = (await q1(`select up_n from com_posts where id = $1`, [PE])).up_n;
      ok(quita === 0 && msg5 === 'lo propio no se vota' && msgG === 'lo propio no se vota' && upE === 0,
        `el voto quitado y vuelto a poner no cuenta: la que queda quita su voto a lo de su fusionada y la base no la deja votarlo otra vez («${msg5}»; tampoco otra cuenta de la persona: «${msgG}»; votos ${upE})`);
      await q('rollback to savepoint m5');
    }
    // 30 nov (0264 · LAUNCH 9b «Lo que la fusión todavía no deja de contar», (1)–(4)) · Una persona, una vez. En cadena: E12 se fusionó en D12 y G12 en
    // H12; después D12 en H12. Lo que cuenta a la persona dos veces deja de contar (un estado: la fila y el voto quedan) y las cifras lo dicen:
    //   (1) los seguimientos: entre cuentas suyas (D12 y H12 se seguían; G12 seguía a D12), de un tercero a dos cuentas suyas (F12 sigue a D12 y a H12: la
    //       sigue una vez; F13 seguía a E12 y a D12: terminó en la primera fusión y pasa a H12) y de dos cuentas suyas a lo mismo (D12 y H12 siguen a Y12 y a
    //       un negocio: lo siguen una vez). La purga sigue cuadrando: borrar una fila terminada no mueve ninguna cifra.
    //   (2) los votos dobles a lo de un tercero: D12 y H12 votaron la publicación de T12 (cuenta el de la que queda); E12 (antes) y G12 (después, con el
    //       otro signo) su comentario (cuenta el más viejo); los puntos del que deja de contar se devuelven. El voto de D12 a otra publicación de T12, que H12
    //       no votó, sigue contando. El «útil» de D12 y H12 a una reseña de T12 cuenta uno.
    //   (4) la primera recomendación (+50): la de H12 que abrió el voto de D12 se devuelve («fusion»), la de T13 que abrió el voto doble de D12 también, y la
    //       de T14, que junta 3 votos sin el doble, se queda.
    //   Y la base: un seguimiento terminado no vuelve; uno que no es doble ni de la persona no termina; uno nuevo no nace terminado; correrlo otra vez no
    //   cambia nada.
    {
      await q('savepoint m12');
      const C12 = {};
      for (const n of ['E12', 'D12', 'G12', 'H12', 'F12', 'F13', 'Y12', 'T12', 'T13', 'T14', 'X12', 'X13']) C12[n] = await cuenta(n);
      const { E12, D12, G12, H12, F12, F13, Y12, T12, T13, T14, X12, X13 } = C12;
      const NB = x.biz2, NR = [1, 2, 3].map((i) => `f9b-r${i}-${RUN}`);
      for (const [i, id] of NR.entries()) await q(`insert into businesses (id, city_id, category_id, name) values ($1, 'hzl', 'NEG-FOOD', $2)`, [id, `Recomendado ${i + 1} fusion9b ${RUN}`]);
      const seguir = (a, k, t) => q(`insert into follows (follower_user_id, target_kind, target_id) values ($1, $2, $3)`, [a, k, t]);
      // (1) Antes de las dos primeras fusiones: H12 sigue a D12 (G12 también: se queda en G12 al fusionarla), F13 a E12 y a D12.
      for (const [a, t] of [[H12, D12], [G12, D12], [F13, E12], [F13, D12]]) await seguir(a, 'user', t);
      const NB0 = (await q1(`select count(*)::int as n from follows where target_kind = 'business' and target_id = $1 and ended_at is null`, [NB])).n;
      // (2) Lo de T12, votado por cuentas de las dos personas antes de juntarlas (las horas, a mano: en una transacción now() es la misma).
      const PT12 = await x.post(T12), PT13 = await x.post(T12), CT12 = await x.coment(x.PX, T12);
      const votar12 = async (k, t, u, v, hace) => {
        await q(`insert into com_votes (target_kind, target_id, user_id, v, created_at) values ($1, $2, $3, $4, now() - make_interval(mins => $5))`, [k, t, u, v, hace]);
        if (v === 1) await q(`select pts_sumar($1::uuid, $2, 'com_vote', $3, $4, $5, null)`, [T12, k === 'post' ? 'voto_post' : 'voto_comentario', `${k}:${t}:${u}`, k === 'post' ? 'com_post' : 'com_comment', String(t)]);
      };
      await votar12('post', PT12, D12, 1, 30); await votar12('post', PT12, H12, 1, 20); await votar12('comment', CT12, E12, 1, 30); await votar12('comment', CT12, G12, 1, 20);
      await votar12('post', PT13, D12, 1, 30);
      const RT12 = (await q1(`insert into reviews (business_id, city_id, user_id, src, stars, body, lang) values ($1, 'hzl', $2, 'vis', 4, $3, 'es') returning id`, [x.biz4, T12, `Muy buena atención y buen precio ${RUN}`])).id;
      await q(`insert into review_helpful (review_id, user_id) values ($1, $2), ($1, $3), ($1, $4)`, [RT12, D12, H12, X12]);
      await q(`update reviews set helpful_count = reviews_utiles(id) where id = $1`, [RT12]);
      // (4) Tres primeras recomendaciones, cada una con sus votos y su +50 (como primeraRecomendacion).
      const rec = async (autor, negocio, votantes) => {
        const p = await x.post(autor, { kind: 'recomendacion', business: negocio });
        for (const u of votantes) await q(`insert into com_votes (target_kind, target_id, user_id, v) values ('post', $1, $2, 1)`, [p, u]);
        const n = (await q1(`select pts_sumar($1::uuid, 'primera_rec', 'primera_rec', $2, 'com_post', $3, 'rec') as n`, [autor, `hzl:${negocio}`, String(p)])).n;
        return { p, n };
      };
      const RA = await rec(H12, NR[0], [D12, X12, X13]), RB = await rec(T13, NR[1], [D12, H12, X12]), RC = await rec(T14, NR[2], [D12, H12, X12, X13]);
      const rE12 = await F.fusionar(c, { desde: E12, hacia: D12, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b E12 ${RUN}`, cambio: null });
      const rG12 = await F.fusionar(c, { desde: G12, hacia: H12, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b G12 ${RUN}`, cambio: null });
      // Después de las dos primeras y antes de juntar las dos personas: D12 y H12 se siguen; F12 sigue a las dos; D12 y H12 siguen a Y12 y al negocio.
      for (const [a, k, t] of [[D12, 'user', H12], [F12, 'user', D12], [F12, 'user', H12], [D12, 'user', Y12], [H12, 'user', Y12], [D12, 'business', NB], [H12, 'business', NB]]) await seguir(a, k, t);
      const est12 = async () => Object.fromEntries((await q(`select follower_user_id::text || '>' || target_id as k, coalesce(ended_reason, 'vivo') as r from follows
          where follower_user_id = any ($1::uuid[]) or (target_kind = 'user' and target_id = any ($1::text[]))`, [[E12, D12, G12, H12]])).rows.map((r) => [r.k, r.r]));
      const e0 = await est12();
      ok(rE12.ok && rG12.ok && e0[`${F13}>${E12}`] === 'fusion' && e0[`${F13}>${D12}`] === 'vivo' && e0[`${G12}>${D12}`] === 'fusion' && e0[`${H12}>${D12}`] === 'vivo',
        `en cadena (0264), cada fusión ya deja de contar lo doble: F13 seguía a E12 y a D12 y sigue a una (${e0[`${F13}>${E12}`]} / ${e0[`${F13}>${D12}`]}); G12 y H12 seguían a D12 (otra persona todavía) y la siguen una vez, desde H12 (${e0[`${G12}>${D12}`]} / ${e0[`${H12}>${D12}`]})`);
      const filas0 = (await q1(`select count(*)::int as n from follows where follower_user_id = any ($1::uuid[]) or (target_kind = 'user' and target_id = any ($1::text[]))`, [[E12, D12, G12, H12]])).n;
      const antes12 = {};
      for (const [n, u] of Object.entries({ F12, Y12, F13 })) antes12[n] = await q1(CIFRAS, [u]);
      const r12 = await F.fusionar(c, { desde: D12, hacia: H12, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b D12 ${RUN}`, cambio: null });
      const e1 = await est12();
      const filas1 = (await q1(`select count(*)::int as n from follows where follower_user_id = any ($1::uuid[]) or (target_kind = 'user' and target_id = any ($1::text[]))`, [[E12, D12, G12, H12]])).n;
      const es = (a, t) => e1[`${a}>${t}`] ?? 'no está';
      const dentro12 = [es(D12, H12), es(H12, D12), es(G12, D12), es(F13, E12)], terc12 = [es(F12, D12), es(F12, H12), es(F13, H12)], desde12 = [es(D12, Y12), es(H12, Y12), es(D12, NB), es(H12, NB)];
      ok(r12.ok && dentro12.every((r) => r === 'fusion') && filas1 === filas0,
        `(1) el seguimiento entre cuentas de la persona deja de contar: D12 a H12, H12 a D12, G12 a D12 (en cadena) y F13 a E12; ninguna fila se borra (${dentro12.join(',')}; filas ${filas0} → ${filas1})`);
      ok(terc12.join(',') === 'fusion,vivo,vivo' && desde12.join(',') === 'fusion,vivo,fusion,vivo',
        `(1) un tercero que seguía a dos cuentas de la persona la sigue una vez (F12: a H12, la que queda), y lo que la persona seguía desde dos cuentas lo sigue una vez desde la que queda (Y12 y el negocio): ${terc12.join(',')} / ${desde12.join(',')}`);
      const c12 = {};
      for (const [n, u] of Object.entries({ H12, D12, E12, G12, F12, F13, Y12 })) c12[n] = await q1(CIFRAS, [u]);
      const NB1 = (await q1(`select count(*)::int as n from follows where target_kind = 'business' and target_id = $1 and ended_at is null`, [NB])).n;
      ok(Object.values(c12).every((z) => z.followers_n === z.followers_real && z.following_n === z.following_real)
        && c12.F12.following_n === antes12.F12.following_n - 1 && c12.Y12.followers_n === antes12.Y12.followers_n - 1 && c12.H12.followers_n === 2 && c12.H12.following_n === 1 && c12.D12.following_n === 0
        && c12.F13.following_n === 1 && NB1 === NB0 + 1,
        `(1) las cifras cuentan a la persona una vez: F12 sigue a ${antes12.F12.following_n} → ${c12.F12.following_n}, Y12 tiene ${antes12.Y12.followers_n} → ${c12.Y12.followers_n} seguidores, H12 ${c12.H12.followers_n} seguidores (F12 y F13) y sigue a ${c12.H12.following_n} (Y12), el negocio ${NB0} → ${NB1} (uno más, no dos); cada cifra es la de sus filas vivas`);
      // La purga borra las filas de la persona: una terminada no mueve ninguna cifra.
      await q(`delete from follows where follower_user_id = $1 and target_kind = 'user' and target_id = $2`, [F12, D12]);
      const p12 = [await q1(CIFRAS, [F12]), await q1(CIFRAS, [D12])];
      ok(p12[0].following_n === c12.F12.following_n && p12[1].followers_n === c12.D12.followers_n && p12.every((z) => z.following_n === z.following_real && z.followers_n === z.followers_real),
        `(1) la purga sigue cuadrando: borrar un seguimiento terminado no resta (F12 sigue a ${p12[0].following_n}, D12 con ${p12[1].followers_n} seguidores)`);
      // (2) Los votos.
      const v12 = await q1(`select (select json_object_agg(target_kind || ':' || user_id, counted) from com_votes where (target_kind, target_id) in (('post', $1), ('comment', $2))) as c,
          (select up_n || '/' || down_n from com_posts where id = $1) as pt, (select up_n || '/' || down_n from com_comments where id = $2) as ct, (select up_n from com_posts where id = $3) as pt13,
          (select helpful_count from reviews where id = $4) as util, (select count(*)::int from review_helpful where review_id = $4) as marcas`, [PT12, CT12, PT13, RT12]);
      const vc = (k, u) => v12.c[`${k}:${u}`];
      ok(vc('post', H12) === true && vc('post', D12) === false && vc('comment', E12) === true && vc('comment', G12) === false && v12.pt === '1/0' && v12.ct === '1/0',
        `(2) la misma persona votó dos veces lo de un tercero: cuenta uno, el de la que queda (publicación ${v12.pt}) o, si no votó, el más viejo (comentario ${v12.ct}; el de G12 deja de contar); los votos quedan (${JSON.stringify(v12.c)})`);
      const neto12 = async (u, ref) => (await q1(`select coalesce(sum(delta), 0)::int as n from points_entries where user_id = $1 and ref_kind = 'com_vote' and ref_id = $2`, [u, ref])).n;
      const pts12 = [await neto12(T12, `post:${PT12}:${D12}`), await neto12(T12, `post:${PT12}:${H12}`), await neto12(T12, `comment:${CT12}:${E12}`), await neto12(T12, `post:${PT13}:${D12}`)];
      ok(pts12[0] === 0 && pts12[1] > 0 && pts12[2] > 0 && pts12[3] > 0 && v12.pt13 === 1,
        `(2) los puntos que dio el voto que deja de contar se devuelven; los del que cuenta quedan, y el voto de D12 a lo que H12 no votó sigue contando (netos ${pts12.join('/')}; ${v12.pt13} voto)`);
      ok(v12.util === 2 && v12.marcas === 3, `(2) el «útil» de D12 y H12 a la reseña de un tercero cuenta uno (${v12.util}, con el de X12; las ${v12.marcas} marcas quedan)`);
      // (4) La primera recomendación.
      const pr12 = async (u, negocio) => q1(`select coalesce(sum(delta), 0)::int as n, (array_agg(motive || ':' || coalesce(reason, '') order by id desc))[1] as ult from points_entries where user_id = $1 and rule_key = 'primera_rec' and ref_id = $2`, [u, `hzl:${negocio}`]);
      const [qa, qb, qcc] = [await pr12(H12, NR[0]), await pr12(T13, NR[1]), await pr12(T14, NR[2])];
      ok(RA.n === 50 && RB.n === 50 && RC.n === 50 && qa.n === 0 && qa.ult === 'reverso:fusion' && qb.n === 0 && qb.ult === 'reverso:fusion' && qcc.n === 50 && r12.ok && r12.puntos <= -50,
        `(4) la primera recomendación que abrió un voto de la misma persona se devuelve con su asiento inverso: la de H12 con el voto de D12 (${qa.n}, ${qa.ult}) y la de T13 con el voto doble (${qb.n}, ${qb.ult}); la de T14 junta 3 sin el doble y se queda (${qcc.n}); fusionar lo cuenta en sus puntos (${r12.ok ? r12.puntos : '-'})`);
      // Otra vez: no cambia nada (lo que ya no contaba no se vuelve a tocar).
      const firma12 = async () => JSON.stringify(await q1(`select (select count(*) from follows where ended_at is not null) as f, (select count(*) from com_votes where not counted) as v, (select count(*) from points_entries) as p,
          (select sum(helpful_count) from reviews where id = $1) as u`, [RT12]));
      const f0 = await firma12();
      await q(`select persona_una_vez($1::uuid)`, [H12]);
      const f1 = await firma12();
      ok(f0 === f1, `persona_una_vez es idempotente: otra vez no cambia nada (${f1})`);
      // La base: un seguimiento terminado no vuelve; uno que no es doble ni de la persona no termina; uno nuevo no nace terminado; el único voto de la
      // persona no deja de contar por un update.
      const rech12 = async (sql, v) => { await q('savepoint r12'); try { await q(sql, v); await q('rollback to savepoint r12'); return 'pasó'; } catch (e) { await q('rollback to savepoint r12'); return e.message; } };
      const b12 = [await rech12(`update follows set ended_at = null, ended_reason = null where follower_user_id = $1 and target_kind = 'user' and target_id = $2`, [D12, H12]),
        await rech12(`update follows set ended_at = now(), ended_reason = 'fusion' where follower_user_id = $1 and target_kind = 'user' and target_id = $2`, [F12, H12]),
        await rech12(`insert into follows (follower_user_id, target_kind, target_id, ended_at, ended_reason) values ($1, 'user', $2, now(), 'fusion')`, [X12, T12])];
      await q(`update com_votes set counted = false where target_kind = 'post' and target_id = $1 and user_id = $2`, [PT13, D12]);
      const sigueVoto = (await q1(`select counted from com_votes where target_kind = 'post' and target_id = $1 and user_id = $2`, [PT13, D12])).counted;
      ok(b12[0] === 'un seguimiento terminado no vuelve ni cambia' && b12[1] === 'un seguimiento solo termina si es de la misma persona o si la persona lo cuenta dos veces (fusión de cuentas)'
        && b12[2] === 'un seguimiento nace vivo' && sigueVoto === true,
        `la base: un seguimiento terminado no vuelve («${b12[0]}»), el único de una persona no termina («${b12[1]}»), uno nuevo no nace terminado («${b12[2]}»), y el único voto de la persona no deja de contar (${sigueVoto})`);
      await q('rollback to savepoint m12');
    }
    // 30 nov (0264, revisión de Fable M1) · Oculto, fusionado y vuelto a ver: lo que dejó de valer mientras no se veía no vuelve. T20 recomienda un negocio con
    // los votos de D20, H20 y X20 (+3 cada uno, y su +50); se oculta por las reglas (todo se resta); D20 se fusiona en H20 (su voto es doble: deja de contar, y su
    // reverso no se hace porque ya estaba restado) y se levanta: vuelven los +3 de H20 y de X20; los de D20 no (su voto ya no cuenta) ni el +50 (2 votos).
    {
      await q('savepoint m20');
      const C20 = {};
      for (const n of ['D20', 'H20', 'T20', 'X20']) C20[n] = await cuenta(n);
      const { D20, H20, T20, X20 } = C20, N20 = `f9b-r20-${RUN}`;
      await q(`insert into businesses (id, city_id, category_id, name) values ($1, 'hzl', 'NEG-FOOD', $2)`, [N20, `Recomendado 20 fusion9b ${RUN}`]);
      const P20 = await x.post(T20, { kind: 'recomendacion', business: N20 });
      for (const u of [D20, H20, X20]) {
        await q(`insert into com_votes (target_kind, target_id, user_id, v) values ('post', $1, $2, 1)`, [P20, u]);
        await q(`select pts_sumar($1::uuid, 'yo_tambien', 'com_vote', $2, 'com_post', $3, 'rec')`, [T20, `post:${P20}:${u}`, String(P20)]);
      }
      const dado20 = (await q1(`select pts_sumar($1::uuid, 'primera_rec', 'primera_rec', $2, 'com_post', $3, 'rec') as n`, [T20, `hzl:${N20}`, String(P20)])).n;
      await q(`update com_posts set status = 'hidden', hidden_by = 'auto', hidden_reason = 'Prueba fusion9b M1', hidden_at = now() where id = $1`, [P20]);
      const neto20 = async (rk, rid) => (await q1(`select coalesce(sum(delta), 0)::int as n from points_entries where user_id = $1 and ref_kind = $2 and ref_id = $3`, [T20, rk, rid])).n;
      const oculto20 = [await neto20('com_vote', `post:${P20}:${H20}`), await neto20('primera_rec', `hzl:${N20}`)];
      const r20 = await F.fusionar(c, { desde: D20, hacia: H20, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b D20 ${RUN}`, cambio: null });
      await q(`update com_posts set status = 'visible' where id = $1`, [P20]);
      const n20 = [await neto20('com_vote', `post:${P20}:${D20}`), await neto20('com_vote', `post:${P20}:${H20}`), await neto20('com_vote', `post:${P20}:${X20}`), await neto20('primera_rec', `hzl:${N20}`)];
      ok(dado20 === 50 && oculto20.join('/') === '0/0' && r20.ok && n20.join('/') === '0/3/3/0',
        `(M1) al volver a verse, lo que dejó de valer mientras no se veía no vuelve: los +3 de H20 y de X20 sí; los del voto doble de D20, que la fusión dejó sin contar, no; ni el +50, que ya no junta 3 votos (${n20.join('/')})`);
      await q('rollback to savepoint m20');
    }
    // 30 nov (0264, revisión de Fable R1) · La +50 ganada limpia vuelve: T25 la gana con los votos de A25, B25 y C25; Z25 votó desde el teléfono de A25 (callado:
    // otra persona); C25 quita su voto; se oculta y se levanta: con 2 que cuentan, vuelve (lo que falta no es un voto de la misma persona), como hacía la 0102.
    {
      await q('savepoint m25');
      const C25 = {};
      for (const n of ['A25', 'B25', 'C25', 'Z25', 'T25']) C25[n] = await cuenta(n);
      const { A25, B25, C25: C25c, Z25, T25 } = C25, N25 = `f9b-r25-${RUN}`, DEV25 = crypto.randomUUID();
      await q(`insert into businesses (id, city_id, category_id, name) values ($1, 'hzl', 'NEG-FOOD', $2)`, [N25, `Recomendado 25 fusion9b ${RUN}`]);
      const P25 = await x.post(T25, { kind: 'recomendacion', business: N25 });
      await q(`insert into com_votes (target_kind, target_id, user_id, v, device) values ('post', $1, $2, 1, $3)`, [P25, A25, DEV25]);
      await q(`insert into com_votes (target_kind, target_id, user_id, v) values ('post', $1, $2, 1), ('post', $1, $3, 1)`, [P25, B25, C25c]);
      await q(`insert into com_votes (target_kind, target_id, user_id, v, device) values ('post', $1, $2, 1, $3)`, [P25, Z25, DEV25]);
      const dado25 = (await q1(`select pts_sumar($1::uuid, 'primera_rec', 'primera_rec', $2, 'com_post', $3, 'rec') as n`, [T25, `hzl:${N25}`, String(P25)])).n;
      await q(`delete from com_votes where target_kind = 'post' and target_id = $1 and user_id = $2`, [P25, C25c]);
      await q(`update com_posts set status = 'hidden', hidden_by = 'auto', hidden_reason = 'Prueba fusion9b R1', hidden_at = now() where id = $1`, [P25]);
      const oc25 = (await q1(`select coalesce(sum(delta), 0)::int as n from points_entries where user_id = $1 and rule_key = 'primera_rec' and ref_id = $2`, [T25, `hzl:${N25}`])).n;
      await q(`update com_posts set status = 'visible' where id = $1`, [P25]);
      const v25 = await q1(`select (select coalesce(sum(delta), 0)::int from points_entries where user_id = $1 and rule_key = 'primera_rec' and ref_id = $2) as n,
          (select count(*)::int from com_votes where target_kind = 'post' and target_id = $3 and counted) as cuentan, (select counted from com_votes where target_kind = 'post' and target_id = $3 and user_id = $4) as z`, [T25, `hzl:${N25}`, P25, Z25]);
      ok(dado25 === 50 && oc25 === 0 && v25.cuentan === 2 && v25.z === false && v25.n === 50,
        `(R1) la +50 ganada limpia vuelve al levantarse aunque le falte un voto que alguien quitó (cuentan ${v25.cuentan}; el callado por otra persona de su teléfono no es «de la misma persona»): ${oc25} → ${v25.n}`);
      await q('rollback to savepoint m25');
    }
    // 29 nov (0254, M5 · la ventana del despliegue) · La app anterior purga una cuenta sin purgar sus fusionadas y le pone su marca: la base las señala en
    // la misma transacción (users_purgada_fusionadas → root_purged_at) y el barrido de la purga (purgarVencidas real, con purgarFusionadasSueltas) las
    // encuentra por su índice y las purga como la purga normal (cada una con su corrida completa y su marca; sus fotos fuera del almacén después del
    // commit). Con la app nueva no queda ninguna señalada (purga primero las fusionadas). Y la de antes de la 0238 (corrida completa sin marca): la tanda que
    // marca del barrido la señala igual.
    {
      await q('savepoint m6');
      const G6 = new Map(), medios6 = {
        mediosListos: () => true, guardarObjeto: async (k, b) => { G6.set(k, b); }, existeObjeto: async (k) => G6.has(k),
        leerObjeto: async (k) => { if (!G6.has(k)) throw new Error('almacenamiento 404'); return G6.get(k); }, borrarObjeto: async (k) => { G6.delete(k); },
      };
      let sp6 = 0;
      const baseP = { db: () => c, tx: async (fn) => { const s = `pf${++sp6}`; await c.query(`savepoint ${s}`); try { const r = await fn(c); await c.query(`release savepoint ${s}`); return r; } catch (e) { await c.query(`rollback to savepoint ${s}`); throw e; } } };
      const V = cargar('apps/web/lib/fotos-variantes.ts', { './db': baseP, './medios': medios6 });
      const PG = cargar('apps/web/lib/datos/purgar.ts', { '../db': baseP, './mapa': mapaTs, '../mensajes-vecinos': { MENSAJES_DE: `select x.id from dm_messages x where x.sender_user_id = $1::uuid` },
        '../medios': medios6, '../fotos-variantes': V, '../fotos-privadas': cargar('apps/web/lib/fotos-privadas.ts', { './db': baseP, './medios': medios6, './fotos-variantes': V }),
        '../barrido-uno': cargar('apps/web/lib/barrido-uno.ts'), '../avisos': { avisar: async () => true, avisarTelefono: async () => true } });
      const [E6, D6, H6, D7, H7] = [await cuenta('E6'), await cuenta('D6'), await cuenta('H6'), await cuenta('D7'), await cuenta('H7')];
      const foto6 = async (u) => { const id = crypto.randomUUID(), llave = `n/${id}.jpg`; await q(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, w) values ($1, 'user', $2::text, $3, $2::uuid, 'visible', 300)`, [id, u, `/medios/${llave}`]); G6.set(llave, Buffer.from('jpg')); return llave; };
      // Lo que se queda en cada fusionada: H6 ocultó una publicación de D6 (se queda en D6) y D6 una de H6 (la marca se queda en D6); E6 ocultó la de D6 (su
      // marca se queda en E6); y una foto de perfil de cada una (las fotos no se mueven).
      const PD6 = await x.post(D6), PH6 = await x.post(H6);
      await q(`insert into com_hidden_for (user_id, target_kind, target_id) values ($1, 'post', $2), ($3, 'post', $4), ($5, 'post', $4)`, [D6, PH6, H6, PD6, E6]);
      const llE6 = await foto6(E6), llD6 = await foto6(D6);
      const rE6 = await F.fusionar(c, { desde: E6, hacia: D6, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b E6 ${RUN}`, cambio: null });
      const rD6 = await F.fusionar(c, { desde: D6, hacia: H6, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b D6 ${RUN}`, cambio: null });
      // La app anterior purga H6: su corrida completa y su marca, sin tocar sus fusionadas (como hacía antes de la 0244).
      await q(`update users set delete_at = now() - interval '1 day', status = 'deleted', phone = null where id = $1`, [H6]);
      await q(`insert into purge_runs (user_id, city_id, delete_at, started_at, finished_at, tables_n, rows_n, pending_n, businesses_n, media_n, ok, is_test) values ($1, 'hzl', now() - interval '1 day', now(), now(), 1, 1, 0, 0, 0, true, true)`, [H6]);
      await q(`update users set purged_at = now() where id = $1`, [H6]);
      const marca6 = (await q(`select id::text, root_purged_at is not null as m from users where id = any ($1::uuid[]) order by users.id`, [[E6, D6]])).rows;
      const plan6 = (await q(`explain select u.id from users u where u.root_purged_at is not null and u.purged_at is null order by u.root_purged_at, u.id limit 5`)).rows.map((r) => r['QUERY PLAN']).join(' ');
      ok(rE6.ok && rD6.ok && marca6.length === 2 && marca6.every((r) => r.m) && /users_fusionada_sin_purgar_idx/.test(plan6),
        `la purga de una cuenta cuya fusionada quedó sin purgar (la app anterior): la base señala sus dos fusionadas (en cadena) al ponerle su marca, y el barrido las lee por su índice (${/Index Scan using users_fusionada_sin_purgar_idx/.test(plan6) ? 'users_fusionada_sin_purgar_idx' : plan6.slice(0, 80)})`);
      // El barrido de la purga (sin purgar vencidas: max = 0; la tanda de la marca, las fusionadas, el reintento de fotos y su alerta corren igual).
      // Lo que se mira es lo de sus pasos (la tanda de la marca y las fusionadas); si otro paso falla por algo de la base que no es de esta prueba (una foto
      // de otra corrida), sale en el texto, pero no tumba esta comprobación.
      let fin6 = 'terminó';
      try { await PG.purgarVencidas(0); } catch (e) { fin6 = e.message; }
      const des6 = await q1(`select (select string_agg(u.id::text || ':' || (u.purged_at is not null) || ':' || u.status, ',' order by u.id) from users u where u.id = any ($1::uuid[])) as cuentas,
          (select count(*)::int from purge_runs p where p.user_id = any ($1::uuid[]) and p.ok) as corridas,
          (select count(*)::int from com_posts p where p.id = $2 and p.body = '') as vacia,
          (select count(*)::int from users u where u.root_purged_at is not null and u.purged_at is null) as quedan,
          (select count(*)::int from media_deletions d join purge_runs p on p.id = d.run_id where p.user_id = any ($1::uuid[]) and d.done_at is not null) as fotos`, [[E6, D6], PD6]);
      ok(!/\b(marca|fusionadas)\b/.test(fin6) && des6.corridas === 2 && des6.cuentas.split(',').every((s) => s.endsWith(':true:deleted')) && des6.quedan === 0 && des6.fotos === 2 && !G6.has(llE6) && !G6.has(llD6),
        `el barrido termina la purga de las fusionadas que quedaron: cada una con su corrida completa y su marca, y sus fotos fuera del almacén después del commit (${fin6}; ${des6.corridas} corridas, ${des6.fotos} fotos, quedan ${des6.quedan} señaladas)`);
      const pd6 = await q1(`select body, author_user_id::text as a from com_posts where id = $1`, [PD6]);
      ok(pd6.a === D6 && des6.vacia === 1, `lo que se quedó en la fusionada sale con la purga del barrido como con la purga normal (la publicación de D6 vacía: «${pd6.body}»)`);
      // Otra vuelta no repite nada.
      const otra6 = await PG.purgarFusionadasSueltas();
      // Con la app nueva: purgarCuenta purga primero la fusionada y después pone la marca de la que quedó: nada queda señalado.
      await q(`insert into favorites (user_id, kind, target_id) values ($1, 'business', $2)`, [D7, x.biz]);
      await q(`insert into com_hidden_for (user_id, target_kind, target_id) values ($1, 'post', $2)`, [D7, await x.post(H7)]);
      const rD7 = await F.fusionar(c, { desde: D7, hacia: H7, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b D7 ${RUN}`, cambio: null });
      await q(`update users set delete_at = now() - interval '1 minute', delete_reason = 'priv' where id = $1`, [H7]);
      const p7 = await PG.purgarCuenta(H7);
      const m7 = await q1(`select (select root_purged_at is null and purged_at is not null from users where id = $1) as d7, (select purged_at is not null from users where id = $2) as h7`, [D7, H7]);
      ok(otra6 === 0 && rD7.ok && p7.ok && p7.fusionadas === 1 && m7.d7 && m7.h7, `con la app nueva no queda ninguna fusionada señalada (purga primero las fusionadas y después la marca de la que quedó); otra vuelta del barrido no repite nada (${otra6})`);
      // La de antes de la 0238: la corrida completa sin la marca; la tanda que marca del barrido (marcarPurgadas) la marca y la base señala su fusionada.
      const [D8, H8] = [await cuenta('D8'), await cuenta('H8')];
      await q(`insert into com_hidden_for (user_id, target_kind, target_id) values ($1, 'post', $2)`, [D8, await x.post(H8)]);
      const rD8 = await F.fusionar(c, { desde: D8, hacia: H8, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b D8 ${RUN}`, cambio: null });
      await q(`update users set delete_at = now() - interval '2 days', status = 'deleted', phone = null where id = $1`, [H8]);
      await q(`insert into purge_runs (user_id, city_id, delete_at, started_at, finished_at, tables_n, rows_n, pending_n, businesses_n, media_n, ok, is_test) values ($1, 'hzl', now() - interval '2 days', now(), now(), 1, 1, 0, 0, 0, true, true)`, [H8]);
      const sin8 = (await q1(`select root_purged_at is null as s from users where id = $1`, [D8])).s;
      let fin8 = 'terminó';
      try { await PG.purgarVencidas(0); } catch (e) { fin8 = e.message; }
      const m8 = await q1(`select (select purged_at is not null from users where id = $1) as h8, (select purged_at is not null and root_purged_at is not null from users where id = $2) as d8`, [H8, D8]);
      ok(rD8.ok && sin8 && !/\b(marca|fusionadas)\b/.test(fin8) && m8.h8 && m8.d8, `la purgada por la app de antes de la marca: la tanda del barrido le pone la marca, la base señala su fusionada y el mismo barrido la purga (${fin8})`);
      await q('rollback to savepoint m6');
    }
    if (parar('2b')) throw PARAR;

    // ── 3 · Las cifras ──
    console.log('3 · Las cifras de cada persona después');
    for (const u of ['D', 'H', 'X', 'B', 'W']) {
      const z = await q1(CIFRAS, [x[u]]);
      ok(z.followers_n === z.followers_real && z.following_n === z.following_real && z.posts_n === z.posts_real && z.answers_best_n === z.answers_best_real,
        `${u}: seguidores ${z.followers_n}/${z.followers_real}, sigue ${z.following_n}/${z.following_real}, publicaciones ${z.posts_n}/${z.posts_real}, mejores respuestas ${z.answers_best_n}/${z.answers_best_real} (cifra/filas)`);
    }
    const dH = await q1(CIFRAS, [x.H]), dD = await q1(CIFRAS, [x.D]);
    // 30 nov (0264) · Los seguimientos entre cuentas de la persona ya no cuentan (antes: «el de la fusionada sigue contando»), ni el doble de W.
    const dW = await q1(CIFRAS, [x.W]);
    ok(antes.D.following_n === 3 && antes.H.following_n === 2 && dD.following_n === 1 && dH.following_n === 1 && dH.followers_n === antes.H.followers_n && antes.D.followers_n === 4 && dD.followers_n === 1
      && antes.W.following_n === 2 && dW.following_n === 1,
      `a quien D seguía (una persona) pasa a H y el seguimiento de H a Z se cae con el bloqueo copiado: H sigue a 1 (a esa persona; el de H a D terminó); D sigue a 1 (a alguien con un bloqueo con H; el de D a H terminó); H gana el seguidor de D que pasó y deja de contar el de D (${antes.H.followers_n} → ${dH.followers_n}); D pasa de 4 seguidores (el de E ya terminó en la primera fusión) a 1 (B); W, que seguía a las dos, sigue a 1 (${antes.W.following_n} → ${dW.following_n})`);
    ok(dH.posts_n === antes.H.posts_n + 2 && dD.posts_n === antes.D.posts_n - 2 && dH.answers_best_n === antes.H.answers_best_n + 1, 'las publicaciones visibles y la mejor respuesta que pasaron cuentan para H y dejan de contar para D');
    const st = {};
    for (const u of ['D', 'H']) st[u] = await q1(`select pedidos, citas, reportes from user_stats_cache where user_id = $1`, [x[u]]);
    await q(`select user_stats_refresh($1::uuid), user_stats_refresh($2::uuid)`, [x.D, x.H]);
    const st2 = {};
    for (const u of ['D', 'H']) st2[u] = await q1(`select pedidos, citas, reportes from user_stats_cache where user_id = $1`, [x[u]]);
    ok(JSON.stringify(st) === JSON.stringify(st2) && st.H.pedidos === 8 && st.H.reportes === 1 && st.D.pedidos === 0,
      `user_stats_cache de D y H ya es lo que calcula user_stats_refresh: H con sus 8 pedidos (el de la petición de alergia, el que era para otra persona y los cuatro de la ayuda de Comida entre ellos) y el reporte de lo que pasó; D sin pedidos (${JSON.stringify(st)})`);
    if (parar('3')) throw PARAR;

    // ── 4 · La base tampoco lo deja ──
    console.log('4 · La base tampoco lo deja (0240), ni dentro de la fusión');
    const rechaza = async (sql, v) => { await q('savepoint r'); try { await q(sql, v); await q('rollback to savepoint r'); return 'pasó'; } catch (e) { await q('rollback to savepoint r'); return e.message; } };
    await q(`select set_config('tl.fusion', $1::text, true)`, [`${x.D}>${x.H}`]);
    const debe = async (sql, v, msg, que) => { const r = await rechaza(sql, v); ok(r === msg, `${que}: «${msg}»${r === msg ? '' : ` (dijo: ${r})`}`); };
    const fila = (k, n) => filas.find((f) => f.k === k && f.queda === n).donde;
    await debe(`update follows set follower_user_id = $2 where follower_user_id = $1 and target_kind = 'user' and target_id = $3`, [x.D, x.H, x.H], 'nadie se sigue a sí mismo', 'un seguimiento no se vuelve a sí mismo cambiando la persona');
    await debe(`update follows set follower_user_id = $2 where follower_user_id = $1 and target_kind = 'user' and target_id = $3`, [x.D, x.H, x.B], 'hay un bloqueo entre las dos personas', 'ni hacia alguien con quien hay un bloqueo');
    await debe(`update com_posts set author_user_id = $1 where ${fila('com_posts.author_user_id', 'best_comment_id')}`, [x.H], 'la mejor respuesta es de otra persona', 'la publicación no pasa a quien escribió su mejor respuesta');
    await debe(`update com_posts set author_user_id = $1 where ${fila('com_posts.author_user_id', 'com_votes')}`, [x.H], 'lo propio no se vota', 'ni a quien la votó');
    await debe(`update com_comments set author_user_id = $1 where ${fila('com_comments.author_user_id', 'post_id')}`, [x.H], 'la mejor respuesta es de otra persona', 'el comentario no pasa a quien publicó lo que él responde mejor');
    await debe(`update com_comments set author_user_id = $1 where ${fila('com_comments.author_user_id', 'com_votes')}`, [x.H], 'lo propio no se vota', 'ni a quien lo votó');
    await q(`select set_config('tl.fusion', '', true)`);
    // 29 nov (0256) · Con toda la persona (en cadena: E se fusionó en D y D en H). La base no deja a H seguir a su otra cuenta ni volver a marcar como mejor
    // respuesta la de su otra cuenta (la de D en su pregunta, que se quedó en D); y al cambiar el autor (dentro de la fusión de W en H), la publicación no
    // pasa a H si su otra cuenta la votó, ni el comentario si es la mejor respuesta de una pregunta de su otra cuenta.
    await debe(`insert into follows (follower_user_id, target_kind, target_id) values ($1, 'user', $2)`, [x.H, x.E], 'nadie se sigue a sí mismo', 'la base no deja seguir a su otra cuenta (E, fusionada en D y D en H)');
    await q(`update com_posts set best_comment_id = null where id = $1`, [x.PH]);
    await debe(`update com_posts set best_comment_id = (select id from com_comments where ${fila('com_comments.author_user_id', 'post_id')}) where id = $1`, [x.PH], 'la mejor respuesta es de otra persona',
      'la base no deja marcar como mejor respuesta la de su otra cuenta (la de D en la pregunta de H)');
    {
      const PW = await x.post(x.W), CW = await x.coment(x.PX, x.W), P4 = (await q1(`select id from com_posts where ${fila('com_posts.author_user_id', 'com_votes')}`)).id;
      await q(`insert into com_votes (target_kind, target_id, user_id, v) values ('post', $1, $2, 1)`, [PW, x.D]);
      const CW4 = await x.coment(P4, x.W);
      await x.mejor(P4, CW4);
      await q(`select set_config('tl.fusion', $1::text, true)`, [`${x.W}>${x.H}`]);
      await debe(`update com_posts set author_user_id = $1 where id = $2`, [x.H, PW], 'lo propio no se vota', 'el autor nuevo no se lleva lo que votó su otra cuenta (D)');
      await debe(`update com_comments set author_user_id = $1 where id = $2`, [x.H, CW4], 'la mejor respuesta es de otra persona', 'el comentario no pasa a la cuenta de la persona que preguntó (la pregunta de D)');
      const mueve = await rechaza(`update com_comments set author_user_id = $1 where id = $2`, [x.H, CW]);
      await q(`select set_config('tl.fusion', '', true)`);
      ok(mueve === 'pasó', `con nada de la persona encima, el comentario sí pasa (${mueve})`);
    }
    // 29 nov (0244) · Fuera de la fusión, un voto no deja de contar por un update (com_votes_antes): cambiar de signo no cambia si cuenta.
    await q(`update com_votes set counted = false where target_kind = 'post' and target_id = $1 and user_id = $2`, [x.PX, x.D]);
    ok((await q1(`select counted from com_votes where target_kind = 'post' and target_id = $1 and user_id = $2`, [x.PX, x.D])).counted === true, 'fuera de la fusión un voto no deja de contar por un update (com_votes_antes lo devuelve como estaba)');
    await debe(`select com_votos_fusion($1::uuid, $2::uuid)`, [x.D, x.H], 'com_votos_fusion: solo dentro de la fusión de esa cuenta a esa otra', 'com_votos_fusion fuera de la fusión lanza (no deja votos a medias)');
    // Dentro de la fusión los disparadores no suman por fila ni tocan el perfil de a quien se sigue (sin candado sobre él); fuera de una fusión, sí
    // suman (y tampoco tocan a quien se sigue si no cambió). Después, com_perfil_recalcular deja las cifras de las dos cuentas como sus filas.
    {
      const [P, Q, T, R, S] = [await cuenta('P'), await cuenta('Q'), await cuenta('T'), await cuenta('R'), await cuenta('S')];
      await q(`insert into follows (follower_user_id, target_kind, target_id) values ($1, 'user', $3), ($2, 'user', $3)`, [P, R, T]);
      await x.post(P);
      const cifra = async (u) => q1(`select following_n, followers_n, posts_n, ctid::text as fila from community_profiles where user_id = $1`, [u]);
      const t0 = await cifra(T);
      await q(`select set_config('tl.fusion', $1::text, true)`, [`${P}>${Q}`]);
      await q(`update follows set follower_user_id = $2 where follower_user_id = $1`, [P, Q]);
      await q(`update com_posts set author_user_id = $2 where author_user_id = $1`, [P, Q]);
      await q(`select set_config('tl.fusion', '', true)`);
      const [p1, q1x, t1] = [await cifra(P), await cifra(Q), await cifra(T)];
      ok(p1.following_n === 1 && p1.posts_n === 1 && (q1x?.following_n ?? 0) === 0 && (q1x?.posts_n ?? 0) === 0, `dentro de la fusión no se suma por fila: las cifras de las dos cuentas no se mueven hasta recalcular (P sigue ${p1.following_n}, publicó ${p1.posts_n})`);
      ok(t1.fila === t0.fila && t1.followers_n === t0.followers_n && t0.followers_n === 2, 'dentro de la fusión el perfil de a quien se sigue no se toca (ni candado ni versión nueva)');
      await q(`update follows set follower_user_id = $2 where follower_user_id = $1`, [R, S]);
      const [r2, s2, t2] = [await cifra(R), await cifra(S), await cifra(T)];
      ok(r2.following_n === 0 && s2.following_n === 1 && t2.fila === t0.fila && t2.followers_n === 2, 'fuera de una fusión el seguimiento que cambia de persona sí mueve su cifra, y a quien se sigue tampoco se toca');
      await q(`select com_perfil_recalcular($1::uuid), com_perfil_recalcular($2::uuid)`, [P, Q]);
      const [p3, q3] = [await cifra(P), await cifra(Q)];
      ok(p3.following_n === 0 && p3.posts_n === 0 && q3.following_n === 1 && q3.posts_n === 1, 'com_perfil_recalcular deja las cifras de las dos cuentas como sus filas');
    }
    if (parar('4')) throw PARAR;

    // ── 4b · Después de la fusión, con las funciones de la app (0254) ──
    // 29 nov (0254 · LAUNCH 9b «Fusión 0246: lo que queda de la tercera revisión de Fable») · lib/comunidad-hilo.ts, lib/resenas.ts y lib/moderacion.ts
    // REALES (cargarApp; la base es esta transacción, cada tx un punto de guardado; los avisos, de mentira). La cuenta que queda quita su voto a lo de su
    // fusionada (se puede) y no puede volver a ponerlo (su mensaje ES/EN; antes contaba otra vez); no reporta la reseña ni la publicación de su
    // fusionada (su mensaje ES/EN). Quien aplicó la fusión reporta aparte la reseña de conflicto de interés (el «coi» del sistema ya no ocupa su lugar).
    console.log('4b · Después de la fusión: la que queda no vota, no reporta, no sigue, no bloquea ni marca lo de su fusionada; los puntos del tercero; quien aplicó la fusión reporta la reseña aparte (las funciones de la app)');
    {
      await q('savepoint m7');
      let sp7 = 0;
      const baseA = { db: () => c, tx: async (fn) => { const s = `pa${++sp7}`; await c.query(`savepoint ${s}`); try { const r = await fn(c); await c.query(`release savepoint ${s}`); return r; } catch (e) { await c.query(`rollback to savepoint ${s}`); throw e; } } };
      const stubsA = { '../../mobile/apps.json': require(path.join(ENT.RAIZ, 'apps/mobile/apps.json')), 'apps/web/lib/db.ts': baseA,
        'apps/web/lib/avisos.ts': { avisar: async () => true, avisarMuchos: async () => undefined } };
      const HI = cargarApp('apps/web/lib/comunidad-hilo.ts', stubsA), RS = cargarApp('apps/web/lib/resenas.ts', stubsA), MO = cargarApp('apps/web/lib/moderacion.ts', stubsA);
      const [D9, H9] = [await cuenta('D9'), await cuenta('H9')];
      // Lo de D9 que se queda en D9 por H9: su publicación (H9 la votó) y su reseña (H9 la marcó «útil»).
      const P9 = await x.post(D9), C9 = await x.coment(x.PX, D9);
      await q(`insert into com_votes (target_kind, target_id, user_id, v) values ('post', $1, $2, 1), ('comment', $3, $2, 1)`, [P9, H9, C9]);
      // Y su perfil de la Comunidad (para reportarla como persona).
      await q(`insert into community_profiles (user_id) values ($1) on conflict do nothing`, [D9]);
      const R9 = (await q1(`insert into reviews (business_id, city_id, user_id, src, stars, body, lang) values ($1, 'hzl', $2, 'vis', 4, $3, 'es') returning id`, [x.biz4, D9, `Me atendieron bien y rápido siempre ${RUN}`])).id;
      await q(`insert into review_helpful (review_id, user_id) values ($1, $2)`, [R9, H9]);
      // 29 nov (0256) · Y lo demás de la persona: una pregunta de H9 con un comentario de D9 que H9 votó (se queda en D9) y una reseña de D9 al negocio de H9
      // (conflicto de interés: se queda en D9, publicada). H9 entró a la Comunidad (para seguir).
      const PQ9 = await x.post(H9), CQ9 = await x.coment(PQ9, D9), N9 = `f9b9-${RUN}`;
      await q(`insert into com_votes (target_kind, target_id, user_id, v) values ('comment', $1, $2, 1)`, [CQ9, H9]);
      await q(`insert into businesses (id, city_id, category_id, name, owner_user_id) values ($1, 'hzl', 'NEG-FOOD', $2, $3)`, [N9, `Negocio de H9 ${RUN}`, H9]);
      const R9c = (await q1(`insert into reviews (business_id, city_id, user_id, src, stars, body, lang) values ($1, 'hzl', $2, 'vis', 5, $3, 'es') returning id`, [N9, D9, `Todo muy bien y a buen precio siempre ${RUN}`])).id;
      await q(`insert into community_profiles (user_id, adult, adult_ok_at, welcome_at, rules_version, rules_ok_at) values ($1, true, now(), now(), 1, now())
                 on conflict (user_id) do update set adult = true, adult_ok_at = now(), welcome_at = now(), rules_version = 1, rules_ok_at = now()`, [H9]);
      const r9 = await F.fusionar(c, { desde: D9, hacia: H9, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b D9 ${RUN}`, cambio: null });
      const quedan9 = await q1(`select (select author_user_id::text from com_posts where id = $1) as p, (select user_id::text from reviews where id = $2) as r, (select up_n from com_posts where id = $1) as up`, [P9, R9]);
      // Si una función lanza (la base rechaza lo que la app dejó pasar), su comprobación falla con lo que dijo, no la prueba entera.
      const lanzo = (e) => ({ ok: false, msg: { es: `lanzó: ${e.message}`, en: `threw: ${e.message}` } });
      const quita9 = await HI.votar(H9, 'post', String(P9), 1, null).catch(lanzo);
      const vuelve9 = await HI.votar(H9, 'post', String(P9), 1, null).catch(lanzo);
      const up9 = (await q1(`select up_n, (select count(*)::int from com_votes where target_kind = 'post' and target_id = $1) as n from com_posts where id = $1`, [P9]));
      ok(r9.ok && quedan9.p === D9 && quedan9.r === D9 && quedan9.up === 0 && quita9.ok && quita9.miVoto === 0 && !vuelve9.ok
        && vuelve9.msg?.es === "Eso es de tu otra cuenta, la que To'Latino juntó con esta: lo votan los demás." && vuelve9.msg?.en === "That's from your other account, the one To'Latino merged into this one: others vote on it."
        && up9.up_n === 0 && up9.n === 0,
        `el voto quitado y vuelto a poner no cuenta: la que queda quita su voto a lo de su fusionada y no puede volver a ponerlo («${vuelve9.ok ? 'votó' : vuelve9.msg?.es}»; votos ${up9.up_n})`);
      const rep9 = await RS.reportarResena(H9, String(R9), 'fake', '').catch(lanzo);
      const repP9 = await MO.reportar(H9, 'post', String(P9), 'spam', '', null).catch(lanzo);
      const repC9 = await MO.reportar(H9, 'comment', String(C9), 'spam', '', null).catch(lanzo), repU9 = await MO.reportar(H9, 'user', D9, 'acoso', '', null).catch(lanzo);
      const n9 = (await q1(`select (select count(*)::int from content_reports where reporter_user_id = $1) + (select count(*)::int from user_blocks where user_id = $1) as n`, [H9])).n;
      const COM9 = "Eso es de tu otra cuenta, la que To'Latino juntó con esta: no se reporta.", COM9EN = "That's from your other account, the one To'Latino merged into this one: you can't report it.";
      ok(!rep9.ok && rep9.msg?.es === "Esa reseña es de tu otra cuenta, la que To'Latino juntó con esta: no puedes reportarla." && rep9.msg?.en === "That review is from your other account, the one To'Latino merged into this one: you cannot report it."
        && [repP9, repC9, repU9].every((r) => !r.ok && r.msg?.es === COM9 && r.msg?.en === COM9EN) && n9 === 0,
        `el reporte a la propia fusionada se rechaza: la reseña («${rep9.ok ? 'reportó' : rep9.msg?.es}»), la publicación, el comentario y la persona de su fusionada («${[repP9, repC9, repU9].map((r) => (r.ok ? 'reportó' : r.msg?.es)).join(' / ')}»); nada se guarda`);
      // Quien aplicó la fusión (B) reporta aparte la reseña de conflicto de interés (R2): su reporte y el «coi» del sistema, los dos.
      const repB = await RS.reportarResena(x.B, R2, 'fake', '').catch(lanzo);
      const deR2 = (await q(`select reporter_user_id::text as r, by_system from content_reports where target_kind = 'review' and target_id = $1 order by by_system desc`, [R2])).rows.map((r) => `${r.r === x.D ? 'D' : r.r === x.B ? 'B' : r.r}:${r.by_system}`).join(',');
      ok(repB.ok && deR2 === 'D:true,B:false', `quien aplicó la fusión reporta aparte la reseña de conflicto de interés: su reporte y el «coi» del sistema, los dos (${repB.ok ? deR2 : repB.msg?.es})`);
      // 29 nov (0256 · LAUNCH 9b «Fusión 0254: lo que queda», (1)) · Los demás sitios, con las funciones de la app (lib/vecinos.ts real también): la que queda
      // no sigue, no bloquea ni silencia a su fusionada; no marca como mejor respuesta la de su fusionada; no marca «útil» una reseña de su fusionada
      // (quitar la marca que ya tenía, sí, y no la vuelve a poner). Cada uno con su mensaje ES/EN y sin guardar nada.
      const VE = cargarApp('apps/web/lib/vecinos.ts', stubsA);
      const mismo = (r, es, en) => !r.ok && r.msg?.es === es && r.msg?.en === en, dice = (r) => (r.ok ? 'pasó' : r.msg?.es);
      const seg9 = await VE.seguir(H9, D9).catch(lanzo), blq9 = await VE.bloquear(H9, D9).catch(lanzo), sil9 = await VE.silenciar(H9, D9).catch(lanzo);
      const nada9 = (await q1(`select (select count(*)::int from follows where follower_user_id = $1 and target_kind = 'user' and target_id = $2::text)
          + (select count(*)::int from user_blocks where user_id = $1 and target_user_id = $2::uuid) as n`, [H9, D9])).n;
      ok(mismo(seg9, "Esa es tu otra cuenta, la que To'Latino juntó con esta: no se sigue.", "That's your other account, the one To'Latino merged into this one: you can't follow it.")
        && mismo(blq9, "Esa es tu otra cuenta, la que To'Latino juntó con esta: no se bloquea.", "That's your other account, the one To'Latino merged into this one: you can't block it.")
        && mismo(sil9, "Esa es tu otra cuenta, la que To'Latino juntó con esta: no se silencia.", "That's your other account, the one To'Latino merged into this one: you can't mute it.") && nada9 === 0,
        `la que queda no sigue, no bloquea ni silencia a su fusionada («${dice(seg9)}» / «${dice(blq9)}» / «${dice(sil9)}»; nada se guarda: ${nada9})`);
      const ms9 = await HI.meSirvio(H9, String(PQ9), String(CQ9)).catch(lanzo);
      const best9 = (await q1(`select best_comment_id::text as b from com_posts where id = $1`, [PQ9])).b;
      ok(mismo(ms9, "Esa respuesta es de tu otra cuenta, la que To'Latino juntó con esta: marca la de un vecino.", "That answer is from your other account, the one To'Latino merged into this one: mark a neighbor's answer.") && best9 === null,
        `no marca como mejor respuesta la de su fusionada («${dice(ms9)}»; mejor respuesta: ${best9 ?? 'ninguna'})`);
      const UT = ["Esa reseña es de tu otra cuenta, la que To'Latino juntó con esta: la marcan los demás.", "That review is from your other account, the one To'Latino merged into this one: others mark it."];
      const ut9c = await RS.marcarUtil(H9, String(R9c)).catch(lanzo), ut9q = await RS.marcarUtil(H9, String(R9)).catch(lanzo), ut9v = await RS.marcarUtil(H9, String(R9)).catch(lanzo);
      const marcas9 = (await q1(`select count(*)::int as n from review_helpful where user_id = $1 and review_id = any ($2::bigint[])`, [H9, [R9, R9c]])).n;
      ok(mismo(ut9c, ...UT) && ut9q.ok && ut9q.on === false && mismo(ut9v, ...UT) && marcas9 === 0,
        `no marca «útil» una reseña de su fusionada («${dice(ut9c)}»); la marca que ya tenía sí se quita (${ut9q.ok ? 'quitada' : dice(ut9q)}) y no se vuelve a poner («${dice(ut9v)}»); marcas: ${marcas9}`);
      // 29 nov (0256 · M3 de la revisión de Fable de la 0254) · Los puntos del tercero. X10 vota (votar real: puntosDelVoto) una publicación de E10 y otra de
      // D10, y marca como mejor respuesta («Me sirvió» real) un comentario de D10 en su pregunta; E10 se fusiona en D10 y D10 en H10 (las dos publicaciones y
      // el comentario pasan a H10). X10 quita sus votos y cambia de respuesta: cada asiento se revierte en la cuenta que lo recibió (E10 y D10, en cadena),
      // no en H10, donde no estaba. Y una sola vez: X10 vuelve a votar (recibe H10) y lo quita (se revierte en H10; lo de D10 no se toca otra vez).
      const [E10, D10, H10, X10, W10] = [await cuenta('E10'), await cuenta('D10'), await cuenta('H10'), await cuenta('X10'), await cuenta('W10')];
      const PE10 = await x.post(E10), PD10 = await x.post(D10), PQ10 = await x.post(X10), CD10 = await x.coment(PQ10, D10), CW10 = await x.coment(PQ10, W10);
      const pts10 = async (u, [k, r]) => { const z = await q1(`select coalesce(sum(delta), 0)::int as n, count(*)::int as k from points_entries where user_id = $1 and ref_kind = $2 and ref_id = $3`, [u, k, r]); return `${z.n}/${z.k}`; };
      const RFE = ['com_vote', `post:${PE10}:${X10}`], RFD = ['com_vote', `post:${PD10}:${X10}`], RFB = ['com_best', `${PQ10}:${CD10}`];
      const va10 = [await HI.votar(X10, 'post', String(PE10), 1, null).catch(lanzo), await HI.votar(X10, 'post', String(PD10), 1, null).catch(lanzo), await HI.meSirvio(X10, String(PQ10), String(CD10)).catch(lanzo)];
      const antes10 = [await pts10(E10, RFE), await pts10(D10, RFD), await pts10(D10, RFB)];
      const rE10 = await F.fusionar(c, { desde: E10, hacia: D10, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b E10 ${RUN}`, cambio: null });
      const rD10 = await F.fusionar(c, { desde: D10, hacia: H10, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b D10 ${RUN}`, cambio: null });
      const de10 = (await q1(`select (select author_user_id from com_posts where id = $1) = $4::uuid and (select author_user_id from com_posts where id = $2) = $4::uuid and (select author_user_id from com_comments where id = $3) = $4::uuid as h`, [PE10, PD10, CD10, H10])).h;
      const vq10 = [await HI.votar(X10, 'post', String(PE10), 1, null).catch(lanzo), await HI.votar(X10, 'post', String(PD10), 1, null).catch(lanzo), await HI.meSirvio(X10, String(PQ10), String(CW10)).catch(lanzo)];
      const desp10 = [await pts10(E10, RFE), await pts10(D10, RFD), await pts10(D10, RFB)], enH10 = [await pts10(H10, RFE), await pts10(H10, RFD), await pts10(H10, RFB)];
      ok(va10.every((r) => r.ok) && antes10.every((p) => !p.startsWith('0/') && !p.startsWith('-')) && rE10.ok && rD10.ok && de10 && vq10.every((r) => r.ok) && vq10[0].miVoto === 0 && vq10[1].miVoto === 0
        && desp10.every((p) => p === '0/2') && enH10.every((p) => p === '0/0'),
        `los puntos del tercero se revierten en la cuenta que los recibió aunque lo votado pasó a otra cuenta de la persona: el voto quitado a lo de E10 y a lo de D10 y la respuesta cambiada (antes ${antes10.join(', ')}; después ${desp10.join(', ')}; en H10 ${enH10.join(', ')})`);
      const otra10 = [await HI.votar(X10, 'post', String(PD10), 1, null).catch(lanzo), await HI.votar(X10, 'post', String(PD10), 1, null).catch(lanzo)];
      const fin10 = [await pts10(H10, RFD), await pts10(D10, RFD)];
      ok(otra10[0].ok && otra10[0].miVoto === 1 && otra10[1].ok && otra10[1].miVoto === 0 && fin10[0] === '0/2' && fin10[1] === '0/2',
        `los puntos del tercero se revierten una sola vez: X10 vuelve a votar (recibe H10) y lo quita (se revierte en H10; lo de D10 no se toca otra vez): H10 ${fin10[0]}, D10 ${fin10[1]}`);
      // 30 nov (0264 · LAUNCH 9b «Lo que la fusión todavía no deja de contar», (2) y (4)) · Después de fusionar, con votar real (com_votar y puntosDelVoto).
      // D16 votó la publicación de T16 (cuenta: H16 no la votó) y fue uno de los 3 votos de la primera recomendación de H16 (+50); D16 se fusiona en H16 (la
      // primera recomendación se devuelve: «fusion»). (2) H16 vota la publicación de T16: cuenta el suyo y el de D16 deja de contar, con sus puntos devueltos
      // (uno por persona, el que ella puede cambiar o quitar); lo quita y la persona ya no tiene voto ahí. (4) X18 vota la recomendación de H16: vuelve a juntar
      // 3 votos que cuentan y la primera recomendación vuelve a darse (encadenada a su reverso). La de T17, devuelta por otra cosa (un voto quitado), no.
      {
        const C16 = {};
        for (const n of ['D16', 'H16', 'T16', 'T17', 'X16', 'X17', 'X18']) C16[n] = await cuenta(n);
        const { D16, H16, T16, T17, X16, X17, X18 } = C16;
        const NR16 = `f9b-r16-${RUN}`, NR17 = `f9b-r17-${RUN}`;
        for (const id of [NR16, NR17]) await q(`insert into businesses (id, city_id, category_id, name) values ($1, 'hzl', 'NEG-FOOD', $2)`, [id, `Recomendado fusion9b ${id}`]);
        const PT16 = await x.post(T16), PR16 = await x.post(H16, { kind: 'recomendacion', business: NR16 }), PR17 = await x.post(T17, { kind: 'recomendacion', business: NR17 });
        await q(`insert into com_votes (target_kind, target_id, user_id, v) values ('post', $1, $2, 1), ('post', $3, $2, 1), ('post', $3, $4, 1), ('post', $3, $5, 1)`, [PT16, D16, PR16, X16, X17]);
        await q(`select pts_sumar($1::uuid, 'voto_post', 'com_vote', $2, 'com_post', $3, null)`, [T16, `post:${PT16}:${D16}`, String(PT16)]);
        await q(`select pts_sumar($1::uuid, 'primera_rec', 'primera_rec', $2, 'com_post', $3, 'rec')`, [H16, `hzl:${NR16}`, String(PR16)]);
        // La de T17: dada y devuelta por otra cosa (no la fusión).
        await q(`select pts_sumar($1::uuid, 'primera_rec', 'primera_rec', $2, 'com_post', $3, 'rec'), pts_revertir($1::uuid, 'primera_rec', $2, 'voto')`, [T17, `hzl:${NR17}`, String(PR17)]);
        const r16 = await F.fusionar(c, { desde: D16, hacia: H16, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b D16 ${RUN}`, cambio: null });
        const pv16 = async () => q1(`select (select up_n from com_posts where id = $1) as up, (select json_object_agg(case user_id when $2::uuid then 'D16' when $3::uuid then 'H16' else 'otra' end, counted) from com_votes where target_kind = 'post' and target_id = $1) as c,
            (select coalesce(sum(delta), 0)::int from points_entries where user_id = $4 and ref_kind = 'com_vote' and ref_id = 'post:' || $1 || ':' || $2) as pd,
            (select coalesce(sum(delta), 0)::int from points_entries where user_id = $4 and ref_kind = 'com_vote' and ref_id = 'post:' || $1 || ':' || $3) as ph`, [PT16, D16, H16, T16]);
        const a16 = await pv16();
        const vo16 = await HI.votar(H16, 'post', String(PT16), 1, null).catch(lanzo);
        const b16 = await pv16();
        const qu16 = await HI.votar(H16, 'post', String(PT16), 1, null).catch(lanzo);
        const c16 = await pv16();
        ok(r16.ok && a16.up === 1 && a16.c.D16 === true && a16.pd > 0 && vo16.ok && vo16.miVoto === 1 && b16.up === 1 && b16.c.D16 === false && b16.c.H16 === true && b16.pd === 0 && b16.ph > 0
          && qu16.ok && qu16.miVoto === 0 && c16.up === 0 && c16.c.D16 === false && c16.ph === 0,
          `(2) después de fusionar, la que queda vota lo que su fusionada ya votó: cuenta el suyo y el de la fusionada deja de contar con sus puntos devueltos (votos ${a16.up} → ${b16.up}; puntos de D16 ${a16.pd} → ${b16.pd}, de H16 ${b16.ph}); lo quita y la persona ya no tiene voto ahí (${c16.up})`);
        const pr16 = async (u, negocio) => q1(`select coalesce(sum(delta), 0)::int as n, (array_agg(motive || ':' || coalesce(reason, '') || ':' || (reverses_id is not null) order by id desc))[1] as ult from points_entries where user_id = $1 and rule_key = 'primera_rec' and ref_id = $2`, [u, `hzl:${negocio}`]);
        const d16 = await pr16(H16, NR16);
        const vx16 = await HI.votar(X18, 'post', String(PR16), 1, null).catch(lanzo);
        const e16 = await pr16(H16, NR16);
        const vx17 = [await HI.votar(X16, 'post', String(PR17), 1, null).catch(lanzo), await HI.votar(X17, 'post', String(PR17), 1, null).catch(lanzo), await HI.votar(X18, 'post', String(PR17), 1, null).catch(lanzo)];
        const f17 = await pr16(T17, NR17);
        ok(d16.n === 0 && d16.ult === 'reverso:fusion:true' && vx16.ok && e16.n > 0 && e16.ult === 'regla::true' && vx17.every((r) => r.ok) && f17.n === 0 && f17.ult === 'reverso:voto:true',
          `(4) la primera recomendación devuelta por la fusión vuelve a darse cuando junta 3 votos que sí cuentan, encadenada a su reverso (${d16.n}, ${d16.ult} → ${e16.n}, ${e16.ult}); la devuelta por otra cosa no (${f17.n}, ${f17.ult})`);
      }
      // 30 nov (0264, revisión de Fable M2) · El mismo teléfono. D21 votó dos publicaciones de T21 (cuentan) y H21 las votó desde ese teléfono (no cuentan: la regla
      // del dispositivo); al juntarlas sigue contando el de D21. Si H21 cambia su voto, cuenta el suyo y el de D21 deja de contar con sus puntos devueltos; si lo
      // quita (la otra), la persona ya no tiene voto ahí.
      {
        const C21 = {};
        for (const n of ['D21', 'H21', 'T21']) C21[n] = await cuenta(n);
        const { D21, H21, T21 } = C21, DEV = crypto.randomUUID();
        const PA = await x.post(T21), PB = await x.post(T21);
        const va21 = [await HI.votar(D21, 'post', String(PA), 1, DEV).catch(lanzo), await HI.votar(H21, 'post', String(PA), 1, DEV).catch(lanzo),
          await HI.votar(D21, 'post', String(PB), 1, DEV).catch(lanzo), await HI.votar(H21, 'post', String(PB), 1, DEV).catch(lanzo)];
        const de21 = async (p) => q1(`select (select up_n || '/' || down_n from com_posts where id = $1) as cifra,
            (select json_object_agg(case user_id when $2::uuid then 'D' else 'H' end, counted) from com_votes where target_kind = 'post' and target_id = $1) as c,
            (select coalesce(sum(delta), 0)::int from points_entries where user_id = $4 and ref_kind = 'com_vote' and ref_id = 'post:' || $1 || ':' || $2) as pd,
            (select coalesce(sum(delta), 0)::int from points_entries where user_id = $4 and ref_kind = 'com_vote' and ref_id = 'post:' || $1 || ':' || $3) as ph`, [PA, D21, H21, T21]);
        const deB = async () => q1(`select (select up_n || '/' || down_n from com_posts where id = $1) as cifra,
            (select json_object_agg(case user_id when $2::uuid then 'D' else 'H' end, counted) from com_votes where target_kind = 'post' and target_id = $1) as c,
            (select coalesce(sum(delta), 0)::int from points_entries where user_id = $3 and ref_kind = 'com_vote' and ref_id = 'post:' || $1 || ':' || $2) as pd`, [PB, D21, T21]);
        const r21 = await F.fusionar(c, { desde: D21, hacia: H21, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b D21 ${RUN}`, cambio: null });
        const a21 = await de21(PA);
        const cambia = await HI.votar(H21, 'post', String(PA), -1, DEV).catch(lanzo);
        const b21 = await de21(PA);
        const quita = await HI.votar(H21, 'post', String(PB), 1, DEV).catch(lanzo);
        const c21 = await deB();
        ok(va21.every((r) => r.ok) && r21.ok && a21.cifra === '1/0' && a21.c.D === true && a21.c.H === false && a21.pd > 0
          && cambia.ok && cambia.miVoto === -1 && b21.cifra === '0/1' && b21.c.D === false && b21.c.H === true && b21.pd === 0 && b21.ph === 0
          && quita.ok && quita.miVoto === 0 && c21.cifra === '0/0' && c21.c.D === false && !('H' in c21.c) && c21.pd === 0,
          `(M2) el mismo teléfono: tras juntarlas cuenta el voto de D21 (${a21.cifra}); H21 cambia el suyo y pasa a contar el suyo (${b21.cifra}; el de D21 sin contar y sus puntos devueltos: ${b21.pd}); H21 quita el otro y la persona ya no tiene voto ahí (${c21.cifra})`);
        // Y un voto callado por OTRA persona del mismo teléfono sigue callado: ni cambiándolo ni con un update (la base solo lo deja contar si hoy contaría al votar).
        const [W21, Z21] = [await cuenta('W21'), await cuenta('Z21')], PC = await x.post(T21);
        await HI.votar(W21, 'post', String(PC), 1, DEV).catch(lanzo);
        const zc = await HI.votar(Z21, 'post', String(PC), 1, DEV).catch(lanzo), zv = await HI.votar(Z21, 'post', String(PC), -1, DEV).catch(lanzo);
        await q(`update com_votes set counted = true where target_kind = 'post' and target_id = $1 and user_id = $2`, [PC, Z21]);
        const z21 = await q1(`select (select counted from com_votes where target_kind = 'post' and target_id = $1 and user_id = $2) as z, (select up_n || '/' || down_n from com_posts where id = $1) as cifra`, [PC, Z21]);
        ok(zc.ok && zv.ok && z21.z === false && z21.cifra === '1/0',
          `(M2) un voto callado por otra persona del mismo teléfono sigue callado al cambiarlo y con un update (${z21.z}; ${z21.cifra})`);
        // Revisión de Fable (R2) · D22 votó desde su teléfono (cuenta); Z22, otra persona, votó desde el teléfono de H22, y H22 después (callado por Z22). Juntas
        // D22 y H22, H22 cambia el signo: el suyo no puede contar (lo calla Z22), así que el de D22 sigue contando: la persona no se queda sin voto contado.
        const C22 = {};
        for (const n of ['D22', 'H22', 'Z22']) C22[n] = await cuenta(n);
        const { D22, H22, Z22 } = C22, DEVD = crypto.randomUUID(), DEVH = crypto.randomUUID(), P22 = await x.post(T21);
        const va22 = [await HI.votar(D22, 'post', String(P22), 1, DEVD).catch(lanzo), await HI.votar(Z22, 'post', String(P22), 1, DEVH).catch(lanzo), await HI.votar(H22, 'post', String(P22), 1, DEVH).catch(lanzo)];
        const r22 = await F.fusionar(c, { desde: D22, hacia: H22, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b D22 ${RUN}`, cambio: null });
        const ca22 = await HI.votar(H22, 'post', String(P22), -1, DEVH).catch(lanzo);
        const e22 = await q1(`select (select up_n || '/' || down_n from com_posts where id = $1) as cifra,
            (select json_object_agg(case user_id when $2::uuid then 'D' when $3::uuid then 'H' else 'Z' end, counted) from com_votes where target_kind = 'post' and target_id = $1) as c,
            (select coalesce(sum(delta), 0)::int from points_entries where user_id = $4 and ref_kind = 'com_vote' and ref_id = 'post:' || $1 || ':' || $2) as pd`, [P22, D22, H22, T21]);
        ok(va22.every((r) => r.ok) && r22.ok && ca22.ok && ca22.miVoto === -1 && e22.cifra === '2/0' && e22.c.D === true && e22.c.H === false && e22.c.Z === true && e22.pd > 0,
          `(R2) al cambiar de signo, si su voto no puede contar (lo calla otra persona de su teléfono), el de su otra cuenta sigue contando con sus puntos: la persona no se queda sin voto (${e22.cifra}; ${JSON.stringify(e22.c)})`);
      }
      // 30 nov (0264, revisión de Fable M3) · La cadena de la primera recomendación en la fusionada. D24 recomienda (N24) con los votos de F24, F24b y X24a (+50 en
      // D24); D24 se fusiona en H24 (la recomendación pasa a H24; el asiento se queda en D24); F24b se fusiona en F24 (su voto doble deja de contar: el +50 se
      // devuelve en D24). X24b vota: vuelve a juntar 3 votos que cuentan y el +50 vuelve a darse en D24, la cuenta que tiene la cadena (no en H24).
      {
        const C24 = {};
        for (const n of ['D24', 'H24', 'F24', 'F24b', 'X24a', 'X24b']) C24[n] = await cuenta(n);
        const { D24, H24, F24, F24b, X24a, X24b } = C24, N24 = `f9b-r24-${RUN}`;
        await q(`insert into businesses (id, city_id, category_id, name) values ($1, 'hzl', 'NEG-FOOD', $2)`, [N24, `Recomendado 24 fusion9b ${RUN}`]);
        const PR24 = await x.post(D24, { kind: 'recomendacion', business: N24 });
        for (const u of [F24, F24b, X24a]) await q(`insert into com_votes (target_kind, target_id, user_id, v) values ('post', $1, $2, 1)`, [PR24, u]);
        const dado24 = (await q1(`select pts_sumar($1::uuid, 'primera_rec', 'primera_rec', $2, 'com_post', $3, 'rec') as n`, [D24, `hzl:${N24}`, String(PR24)])).n;
        const rD24 = await F.fusionar(c, { desde: D24, hacia: H24, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b D24 ${RUN}`, cambio: null });
        const rF24 = await F.fusionar(c, { desde: F24b, hacia: F24, pidio: x.X, aprobo: x.B, motivo: `Prueba fusion9b F24b ${RUN}`, cambio: null });
        const pr24 = async (u) => q1(`select coalesce(sum(delta), 0)::int as n, (array_agg(motive || ':' || coalesce(reason, '') || ':' || (reverses_id is not null) order by id desc))[1] as ult from points_entries where user_id = $1 and rule_key = 'primera_rec' and ref_id = $2`, [u, `hzl:${N24}`]);
        const a24 = await pr24(D24), autor24 = (await q1(`select author_user_id::text as a from com_posts where id = $1`, [PR24])).a;
        const vx24 = await HI.votar(X24b, 'post', String(PR24), 1, null).catch(lanzo);
        const [b24, h24] = [await pr24(D24), await pr24(H24)];
        // Revisión de Fable (R3) · Vuelve en la cuenta de AHORA de quien recomendó (H24: sus puntos, su rango y la Tabla son de esa cuenta), encadenada al reverso
        // de D24; y una sola vez: X24c vota también y no se da otra.
        const X24c = await cuenta('X24c'), vx24c = await HI.votar(X24c, 'post', String(PR24), 1, null).catch(lanzo);
        const [c24, cadena24] = [await pr24(H24), (await q1(`select (select r.user_id::text from points_entries r where r.id = e.reverses_id) as de from points_entries e where e.user_id = $1 and e.rule_key = 'primera_rec' and e.ref_id = $2 order by e.id desc limit 1`, [H24, `hzl:${N24}`]))?.de];
        ok(dado24 === 50 && rD24.ok && rF24.ok && autor24 === H24 && a24.n === 0 && a24.ult === 'reverso:fusion:true' && vx24.ok && b24.n === 0 && b24.ult === 'reverso:fusion:true'
          && h24.n === 50 && h24.ult === 'regla::true' && cadena24 === D24 && vx24c.ok && c24.n === 50,
          `(M3) la primera recomendación devuelta en la fusionada vuelve a darse, y en la cuenta de ahora de quien recomendó (R3): la recomendación es de H24 y el asiento devuelto de D24 (${a24.n}, ${a24.ult}); vuelve en H24 (${h24.n}, ${h24.ult}, encadenada al reverso de ${cadena24 === D24 ? 'D24' : cadena24}); D24 sigue en ${b24.n}; otro voto no la da otra vez (${c24.n})`);
      }
      await q('rollback to savepoint m7');
    }
    if (parar('4b')) throw PARAR;
  } catch (e) { if (e !== PARAR) ok(false, `excepción: ${e && e.stack || e}`); }
  finally { await c.query('rollback').catch(() => undefined); c.release(); }

  // ── 5 · Fuera de una transacción: lanza antes de nada ──
  if (!SOLO || SOLO.includes('5')) {
    console.log('5 · Fuera de una transacción');
    const s = await db.connect();
    try {
      let msg = 'no lanzó';
      try { const r = await F.fusionar(s, { desde: crypto.randomUUID(), hacia: crypto.randomUUID(), pidio: crypto.randomUUID(), aprobo: crypto.randomUUID(), motivo: 'Prueba fusion9b', cambio: null }); msg = `devolvió ${JSON.stringify(r)}`; }
      catch (e) { msg = e.message; }
      ok(/va dentro de una transacción/.test(msg) && /No se movió nada/.test(msg), `fusionar sin transacción lanza un error claro antes de nada (${msg.slice(0, 90)})`);
    } finally { s.release(); }
  }
  await db.end().catch(() => undefined);
  console.log(`\n${fallas ? '✗' : '✓'} fusion9b${SOLO ? ` --solo ${SOLO.join(',')} (solo esas secciones y lo que necesitan; la prueba entera es sin --solo)` : ''}: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
