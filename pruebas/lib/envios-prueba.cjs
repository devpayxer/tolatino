// 9w-3 · Lo común de las pruebas de Envíos y Mandao (pruebas/e2e/env9w3.cjs y pruebas/alreves/alrevesTramos.cjs): UNA conexión a la base de pruebas en
// UNA transacción que se deshace al final (la base queda como estaba), los archivos REALES (apps/web/lib/reparto-envios.ts, reparto-tarifas.ts y
// cifrado.ts, transpilados con ts-servidor.cjs) y la ruta medida por un OSRM de mentira (rutaServidor devuelve 2 mi y 5 min). Con los interruptores
// reparto.envios y reparto.mandao encendidos SOLO dentro de la transacción, un negocio de Hazleton (sabor-dominicano), quien pide, un fijo del negocio y
// un independiente (los dos en línea con su punto), y lo que hace falta para recorrer un tramo: abrirlo (cotizar y buscar), aceptarlo, la foto privada,
// el código que dice quien recibe y «Entregado».
// 9w-4 · Un tramo se acepta SOLO desde su oferta (0271, delivery_legs_dueno): «asignar» es el camino real (una oferta dirigida del equipo, con motivo, por
// lib/repartidor-ofertas.ts › reasignarTramo, y quien la recibe la acepta con aceptarTramo). Los independientes de prueba quedan «con papeles»: los
// requisitos de 9w-5 (driver_indep_requisitos, que hoy dice que no a todos) se sustituyen DENTRO de la transacción por «todos menos los que la prueba
// ponga en tl.prueba_sin_papeles» (así se simula un seguro vencido), su cuenta de cobro activa y «recibir independiente» encendido. D = el despacho real
// (repartidor-ofertas.ts) con los avisos y el dinero de 9w-2 anotados en AVISOS y SUELTOS (no salen).
const path = require('path');
const { randomUUID } = require('crypto');
const ENT = require('./entorno.cjs');
const { cargar } = require('./ts-servidor.cjs');
const tel = require('./telefono-libre.cjs');
const RAIZ = ENT.RAIZ;

// Puntos de Hazleton (a menos de 8 mi entre sí).
const P = { centro: { lat: 40.958, lng: -75.975 }, norte: { lat: 40.975, lng: -75.985 }, sur: { lat: 40.945, lng: -75.990 }, oeste: { lat: 40.955, lng: -76.000 } };
const lugar = (p, calle = '120 N Wyoming St') => ({ calle, apto: '2B', zip: '18201', notas: 'Tocar el timbre', punto: p });
// Un teléfono de la otra persona: 570-555 (el repo es público); nunca es de una cuenta y nunca sale.
const telOtra = (n) => `(570) 555-${String(1000 + (n % 9000)).padStart(4, '0')}`;
const normalizar = (x) => { const d = String(x ?? '').replace(/\D/g, ''); const t = d.length === 11 && d[0] === '1' ? d.slice(1) : d; return /^[2-9]\d{9}$/.test(t) ? `+1${t}` : null; };

// Los archivos REALES de Envíos (reparto-envios.ts, reparto-tarifas.ts, cifrado.ts) sobre la base que se les dé (B: { db, tx }). El OSRM de mentira: 2 mi y
// 5 min, siempre (las millas las mide el servidor; aquí solo importa que haya ruta). También lo usa la parte «a la vez» de alrevesDespacho (datos guardados).
function montar(B) {
  const T = cargar('apps/web/lib/reparto-tarifas.ts', { './db': B, './admin': { auditar: async () => {} },
    './ruta-servidor': { rutaServidor: async () => ({ metros: 3219, viajeMetros: 3219, viajeSegundos: 300 }), puntoValido: () => true }, './ruta': { puntoDelRepartidor: async () => null } });
  const CIF = cargar('apps/web/lib/cifrado.ts');
  const E = cargar('apps/web/lib/reparto-envios.ts', { './db': B, './cifrado': CIF, './cuenta': { normalizarTelefono: normalizar }, './reparto-tarifas': T, './admin': {}, './ruta-servidor': {} });
  return { T, CIF, E };
}

async function preparar() {
  if (!process.env.DATABASE_URL) throw new Error('falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)');
  const { Client } = require(path.join(RAIZ, 'apps/web/node_modules/pg'));
  const C = new Client({ connectionString: process.env.DATABASE_URL });
  await C.connect();
  await C.query('begin');
  let sp = 0;
  const conSp = async (f) => { const n = `s${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  let cola = Promise.resolve();
  const enFila = (f) => { const p = cola.then(f); cola = p.catch(() => {}); return p; };
  const suelta = (...a) => enFila(() => conSp(() => C.query(...a)));
  // tx(): como lib/db.ts, pero dentro de un savepoint. Los triggers diferidos (shipments_completo) corren al soltar el savepoint? No: corren al final de la
  // transacción de afuera. Por eso «tx» los fuerza con «set constraints all immediate» antes de soltar, como haría el commit de verdad.
  const B = { db: () => ({ query: suelta }), tx: (f) => enFila(() => conSp(async () => { const r = await f(C); await C.query('set constraints all immediate'); await C.query('set constraints all deferred'); return r; })) };
  const falla = async (q, p = []) => { try { await suelta(q, p); return null; } catch (e) { return String(e.message); } };
  const v1 = async (q, p = []) => (await suelta(q, p)).rows[0];
  const { T, CIF, E } = montar(B);

  // reparto.independientes lo crea 0272 (9w-5); si la base aún no lo tiene, nace aquí (dentro de la transacción que se deshace).
  await suelta(`insert into feature_flags (key, enabled) values ('reparto.independientes', false) on conflict (key) do nothing`);
  await suelta(`update feature_flags set enabled = true, scope = 'all' where key in ('reparto.envios', 'reparto.mandao', 'reparto.independientes')`);
  await suelta(`create or replace function driver_indep_requisitos(u uuid) returns boolean language sql stable as $f$
    select u is not null and position(u::text in coalesce(current_setting('tl.prueba_sin_papeles', true), '')) = 0 $f$`);
  if (!(await v1(`select id from delivery_rates where city_id = 'hzl' limit 1`))) throw new Error('Hazleton no tiene tarifa: falta la semilla de pruebas (infra/pruebas/semilla/0066_tarifas.sql)');
  const NEG = (await v1(`select id from businesses where id = 'sabor-dominicano' and geo is not null`))?.id ?? (await v1(`select id from businesses where city_id = 'hzl' and geo is not null order by id limit 1`)).id;
  const OTRO_NEG = (await v1(`select id from businesses where city_id = 'hzl' and geo is not null and id <> $1 order by id limit 1`, [NEG])).id;
  // Quién está en línea lo pone la prueba (repartidoresEnLineaDeLaPrueba): las rondas eligen entre los conectados, y otra prueba puede dejar a uno de
  // verdad en línea y libre (CI 47337047441, parte 1/8: app8e deja a Juan activo, en línea y sin pedidos en Sabor Dominicano, y dsp9w4 vio su ronda
  // del equipo ir a Juan, Fito y Dora). Dentro de esta transacción (se deshace): fuera de línea los demás del negocio, del otro negocio y de Hazleton.
  await suelta(`update delivery_drivers set online = false where online and (business_id in ($1, $2) or city_id = 'hzl')`, [NEG, OTRO_NEG]);
  await suelta(`update driver_profiles set online = false where online and city_id = 'hzl'`);
  const usuario = async (n) => (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id::text`, [await tel.telNuevo((q, p) => v1(q, p)), n])).id;
  const pide = await usuario('Marta'), otroUsuario = await usuario('Nora');
  const conPerfil = async (u, n, p) => suelta(`insert into driver_profiles (user_id, city_id, display_name, vehicle_make, vehicle_model, vehicle_color, online, last_geom)
    values ($1, 'hzl', $2, 'Toyota', 'Corolla', 'Gris', true, st_setsrid(st_makepoint($3, $4), 4326)::geography)`, [u, n, p.lng, p.lat]);
  const uFijo = await usuario('Fito'), uIndep = await usuario('Inés'), uOtroRep = await usuario('Omar');
  await conPerfil(uFijo, 'Fito Prueba', P.centro); await conPerfil(uIndep, 'Inés Prueba', P.sur); await conPerfil(uOtroRep, 'Omar Prueba', P.norte);
  const fijo = (await v1(`insert into delivery_drivers (business_id, user_id, display_name, phone, status, accepted_at, online) values ($1, $2, 'Fito Prueba', null, 'active', now(), true) returning id::text`, [NEG, uFijo])).id;
  const indep = (await v1(`insert into delivery_drivers (kind, user_id, display_name, status) values ('independent', $1, 'Inés Prueba', 'active') returning id::text`, [uIndep])).id;
  const otroRep = (await v1(`insert into delivery_drivers (kind, user_id, display_name, status) values ('independent', $1, 'Omar Prueba', 'active') returning id::text`, [uOtroRep])).id;
  const lista = (await v1(`select id::text from shipment_prohibited_lists order by shipment_prohibited_lists.id desc limit 1`)).id;
  // Los independientes, con papeles (arriba), su cuenta de cobro y «recibir» encendido; su punto, fresco.
  const conPapeles = async (u) => {
    await suelta(`insert into driver_stripe_accounts (user_id, stripe_account_id, status, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true)`, [u, `acct_sim_prueba_${u.slice(0, 8)}`]);
    await suelta(`update driver_profiles set indep_status = 'active', indep_receiving = true where user_id = $1`, [u]);
  };
  await conPapeles(uIndep); await conPapeles(uOtroRep);
  const punto = (u, p) => suelta(`select repartidor_punto($1::uuid, $2, $3)`, [u, p.lat, p.lng]);
  await punto(uIndep, P.sur); await punto(uOtroRep, P.norte); await punto(uFijo, P.centro);
  const admin = await usuario('Ada');
  // El despacho real, con lo que sale (avisos) y el dinero (9w-2) anotados.
  const AVISOS = [], SUELTOS = [];
  // «Nadie lo tomó» suelta el dinero con el sinRepartidorDetalle REAL de 9w-2 (cuenta lo que quedó y anota cada vuelta en failure_code); lo único de
  // mentira es Stripe (soltarSuelta): SUELTA.fallan[pi] = n hace que las n siguientes de ESA retención vuelvan «retenida» (Stripe no la soltó),
  // SUELTA.cobrada.add(pi) que vuelva «cobrada»; SUELTA.pis anota cada llamada. SUELTOS anota cada tramo que se intentó soltar.
  const SUELTA = { fallan: {}, cobrada: new Set(), pis: [] };
  const RD = cargar('apps/web/lib/repartidor-dinero.ts', { './db': B, './admin': { auditar: async () => {} }, './cobro-fuera': { SIN_RESPUESTA: new Set() }, './pagos/pasarela': { pasarela: {} },
    './pagos/verificacion': {}, './cobros': { soltarSuelta: async (pi, o) => { SUELTA.pis.push({ pi, luego: o.luego, ultimo: o.ultimo });
      if (SUELTA.cobrada.has(pi)) return { e: 'cobrada', cobrado: o.monto };
      if ((SUELTA.fallan[pi] ?? 0) > 0) { SUELTA.fallan[pi]--; return { e: 'retenida', alertada: !!o.ultimo }; }
      return { e: 'liberada' }; } } });
  const D = cargar('apps/web/lib/repartidor-ofertas.ts', { './db': B, './admin': { auditar: async () => {} }, './reparto-comun': {},
    './ruta': { puntosDeRepartidores: async (ids) => new Map((await suelta(`select user_id::text as u, st_y(last_geom::geometry) as lat, st_x(last_geom::geometry) as lng from driver_profiles where user_id = any($1::uuid[]) and online and last_geom is not null`, [ids])).rows.map((x) => [x.u, { lat: x.lat, lng: x.lng }])) },
    './config': { valor: async (k) => Number((await v1(`select cfg_int($1) as v`, [k])).v) },
    './ruta-servidor': { puntoValido: (p) => !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180, llegadas: async (o) => o.map((_, i) => 300 + 60 * i) },
    './avisos': { avisar: async (u, tpl, v) => { AVISOS.push({ u, tpl, v }); return true; }, avisarNegocio: async (n, tpl, v) => { AVISOS.push({ n, tpl, v }); return true; } },
    './repartidor-dinero': { tramosPorSoltar: RD.tramosPorSoltar, sinRepartidorDetalle: async (t) => { SUELTOS.push(String(t)); return RD.sinRepartidorDetalle(t); } } });
  const STAFF = { userId: admin, staff: { puede: () => true, cities: [] } };
  // El dinero del tramo RETENIDO (9w-2), sin Stripe: lo que exige el despacho para ofrecer a un independiente. Otra vez (lo anterior ya suelto), con
  // su propia llave y su propio pi.
  const retener = async (leg) => {
    if ((await v1(`select count(*)::int as n from leg_charges where leg_id = $1::bigint and kind = 'leg' and status = 'held'`, [leg])).n) return;
    await atrasar(`insert into leg_charges (leg_id, kind, city_id, operation_id, payer_user, quote_id, amount_cents, driver_cents, platform_cents, transfer_group, status, idem_key, pi, held_at, simulated)
      select l.id, 'leg', l.city_id, l.operation_id, s.requested_by, l.quote_id, 1000, 800, 200, 'leg-' || l.id, 'held', 'prueba-leg-' || l.id || x.suf, 'pi_sim_prueba_' || l.id || x.suf, now(), true
        from delivery_legs l join shipments s on s.operation_id = l.operation_id
        cross join lateral (select case when count(*) = 0 then '' else '_' || count(*) end as suf from leg_charges c where c.leg_id = l.id) x
       where l.id = $1::bigint`, [leg]);
  };
  // Asignar = el camino real: una oferta dirigida del equipo (con motivo) y quien la recibe la acepta. Devuelve lo que devolvería moverTramo.
  const asignar = async (leg, rep) => {
    const d = await v1(`select user_id::text as u, kind from delivery_drivers where id = $1::bigint`, [rep]);
    if (d.kind === 'independent') await retener(leg);
    const o = await D.reasignarTramo(STAFF, leg, 'Prueba: asignar', rep);
    if (!o.ok) return o;
    const a = await D.aceptarTramo(d.u, o.oferta);
    return a.ok ? { ok: true, estado: 'accepted' } : a;
  };

  // Una foto privada (privado/e/, owner_kind delivery), como la sube app/api/repartidor/foto. Con `leg`, es de ESE envío (owner_id = su operación, 0271);
  // `o` cambia lo que haga falta para el caso al revés (`op`: de otra operación; `antes`: tomada hace ese rato, p. ej. '1 hour').
  const foto = async (quien, o = {}) => (await v1(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private, created_at)
    values ($1, $2, coalesce($6::text, (select operation_id::text from delivery_legs where id = $7::bigint), 'prueba'), $3, $4, 'visible', $5, now() - $8::interval) returning id::text`,
    [randomUUID(), o.kind ?? 'delivery', o.url ?? `privado/e/${randomUUID()}.jpg`, quien, o.privada ?? true, o.op ?? null, o.leg ?? null, o.antes ?? '0 seconds'])).id;
  let nTel = Math.floor(Math.random() * 9000);
  // Un envío nuevo (lo de base + lo que cambie el caso).
  const nuevo = (quien, a) => E.crearEnvio(quien, { que: 'Llaves de la casa', categoria: 'llaves', tamano: 'envelope', valorCents: 0, cuando: 'asap', direccionLaPone: 'requester',
    acepto: true, lista, otra: { nombre: 'Rosa Gómez', telefono: telOtra(nTel++), lugar: lugar(P.norte) }, clave: randomUUID(), ...a });
  const tramos = async (op) => (await suelta(`select id::text, seq, status, quote_id::text as q from delivery_legs where operation_id = $1::bigint order by seq`, [op])).rows;
  const estado = async (leg) => (await v1(`select status from delivery_legs where id = $1::bigint`, [leg])).status;
  // Abrir: la cotización (si falta) y «buscando» (en la app, buscarRepartidor de 9w-4 con el dinero retenido, 9w-2).
  const abrir = async (op, leg) => { const c = await E.cotizarTramos(op); if (!c.ok) throw new Error(`cotizar: ${c.msg.es}`); return E.moverTramo({ userId: null, papel: 'system' }, leg, 'searching'); };
  // Recorrer un tramo con un repartidor: aceptar → llegué → foto → recogí → llegué → código (o foto en la puerta) → entregado.
  const recorrer = async (leg, rep, uRep, modo = 'hand') => {
    const pasos = [];
    const paso = async (r) => { pasos.push(r.ok ? r.estado : `✗ ${r.msg.es}`); if (!r.ok) throw new Error(`${pasos.join(' → ')}`); };
    // La forma de entrega la elige quien pide (el negocio en un Envío, la persona en un Mandao); nunca el sistema ni el repartidor.
    if (modo !== 'hand') {
      const w = await v1(`select s.requested_by::text as pide, s.business_id as neg from delivery_legs l join shipments s on s.operation_id = l.operation_id where l.id = $1::bigint`, [leg]);
      const m = await E.modoTramo(w.neg ? { userId: w.pide, papel: 'business', negocio: w.neg } : { userId: w.pide, papel: 'requester' }, leg, modo);
      if (!m.ok) throw new Error(`forma de entrega: ${m.msg.es}`);
    }
    await paso(await asignar(leg, rep));
    await paso(await E.moverTramo({ userId: uRep, papel: 'driver' }, leg, 'at_pickup'));
    const f1 = await E.pruebaTramo(uRep, leg, 'recogida', await foto(uRep, { leg })); if (!f1.ok) throw new Error(`foto al recoger: ${f1.msg.es}`);
    await paso(await E.moverTramo({ userId: uRep, papel: 'driver' }, leg, 'picked_up', { bolsa: { revisados: 3, total: 3 } }));
    await paso(await E.moverTramo({ userId: uRep, papel: 'driver' }, leg, 'at_dropoff'));
    if (modo === 'hand') {
      const k = (await v1(`select code from delivery_leg_codes where leg_id = $1::bigint`, [leg])).code;
      const r = await E.codigoTramo(uRep, leg, k); if (!r.ok) throw new Error(`código: ${r.msg.es}`);
    } else {
      const f2 = await E.pruebaTramo(uRep, leg, 'puerta', await foto(uRep, { leg })); if (!f2.ok) throw new Error(`foto en la puerta: ${f2.msg.es}`);
    }
    await paso(await E.moverTramo({ userId: uRep, papel: 'driver' }, leg, 'delivered'));
    return pasos;
  };
  // El tiempo dentro de UNA transacción no corre (now() es fijo): para «5 minutos en la puerta» o «un link vencido» se mueven las horas guardadas con
  // los triggers apagados (session_replication_role = replica, solo en este savepoint). Solo en pruebas.
  const atrasar = (q, p = []) => enFila(() => conSp(async () => { await C.query('set local session_replication_role = replica'); try { return await C.query(q, p); } finally { await C.query('set local session_replication_role = origin'); } }));
  const cerrar = async () => { await C.query('rollback').catch(() => {}); await C.end().catch(() => {}); };
  return { C, B, E, T, CIF, D, RD, AVISOS, SUELTOS, SUELTA, asignar, retener, punto, admin, STAFF, conPapeles, suelta, falla, v1, atrasar, cerrar, NEG, OTRO_NEG, pide, otroUsuario, fijo, uFijo, indep, uIndep, otroRep, uOtroRep, lista, foto, nuevo, tramos, estado, abrir, recorrer, P, lugar, telOtra, randomUUID, usuario };
}

module.exports = { preparar, montar, P, lugar, telOtra };
