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
const { candadoCon } = require('./candado-tramo.cjs');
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
  const E = cargar('apps/web/lib/reparto-envios.ts', { './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './db': B, './cifrado': CIF, './cuenta': { normalizarTelefono: normalizar }, './reparto-tarifas': T, './admin': {}, './ruta-servidor': {},
    // 9w-11s · Tras la dirección por el link, un Mandao se retiene con su tarjeta (mandao-cliente.ts › trasLaDireccion): aquí no hay pago del Mandao (lo
    // prueban mdo9w11s y alrevesMandaoCliente con pruebas/lib/mandao-prueba.cjs).
    './mandao-cliente': { __esModule: true, trasLaDireccion: async () => {} },
    // 9w-12h2 · La dirección del link pasa por el ubicador (direcciones.ts › puntoFinal): aquí, el pin que vino (el de verdad lo prueba mdo9w12h2).
    './direcciones': { puntoFinal: async (_d, _calle, _zip, pin) => (pin ? { error: false, lat: pin.lat, lng: pin.lng } : { error: true }) } });
  return { T, CIF, E };
}

// La conexión a la base de ESTA corrida: la URL sale de ENT.DBURL (pruebas/lib/base-explicita.cjs › urlDeLaBase: en un worktree, solo la de su base).
async function conectarBase() {
  const url = ENT.DBURL;
  if (!url) throw new Error('falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)');
  const { Client } = require(path.join(RAIZ, 'apps/web/node_modules/pg'));
  const C = new Client({ connectionString: url });
  await C.connect();
  return C;
}

// La prueba que SE DESHACE (la de casi todas): una transacción que cerrar() revierte. Solo aquí, dentro de ella, los requisitos de 9w-5
// (driver_indep_requisitos) se sustituyen por «todos menos los de tl.prueba_sin_papeles»: el cambio de la función nunca se confirma. 10 dic (W1): quien
// aparece en tl.prueba_papeles_reales se juzga con la función de verdad (driver_papeles_vigentes y su cuenta de cobro): alrevesDespacho A5b.
async function preparar() {
  const C = await conectarBase();
  await C.query('begin');
  await C.query(`create or replace function driver_indep_requisitos(u uuid) returns boolean language sql stable as $f$
    select case when position(u::text in coalesce(current_setting('tl.prueba_papeles_reales', true), '')) > 0
                then driver_papeles_vigentes(u) and exists (select 1 from driver_stripe_accounts a where a.user_id = u and a.status = 'enabled' and a.payouts_enabled and not a.payouts_paused)
                else u is not null and position(u::text in coalesce(current_setting('tl.prueba_sin_papeles', true), '')) = 0 end $f$`);
  return armar(C, { papeles: 'prueba' });
}

// 4 dic (9w-7b) · La prueba que SE GUARDA (dlv9w7: el servidor tiene que ver lo preparado): publicar() confirma lo que va, y cerrar() —siempre, en el
// «finally», y también si la cortan (SIGINT/SIGTERM)— revierte lo que quedó abierto y DESHACE lo confirmado (revisión de Fable): con la foto de la base de
// antes (pruebas/lib/deshacer-base.cjs) borra las filas que escribieron la prueba y el servidor, devuelve las que cambiaron (los interruptores) y repone
// las que se quitaron; después compara cada tabla con la foto y, si alguna difiere, falla. driver_indep_requisitos (el esquema) vuelve a la de antes si
// cambió. NADA de DDL: los independientes cumplen los requisitos de verdad (tres documentos aprobados, antecedentes «clear» y su cuenta de cobro).
// Guardián pruebaConfirmaSoloEnSuBase.
async function prepararGuardado() {
  const DES = require('./deshacer-base.cjs');
  const F = await DES.foto(ENT.DBURL);
  const C = await conectarBase();
  const fn = (await C.query(`select pg_get_functiondef('driver_indep_requisitos(uuid)'::regprocedure) as d`)).rows[0].d;
  await C.query('begin');
  const X = await armar(C, { papeles: 'reales' });
  const publicar = async () => { await C.query('commit'); await C.query('begin'); };
  let cerrado = null;
  const cerrar = () => (cerrado ??= (async () => {
    const fallas = [];
    await C.query('rollback').catch(() => {});
    let r = null;
    try { r = await DES.deshacer(C, F); } catch (e) { fallas.push(`deshacer lo confirmado: ${String(e.message).slice(0, 200)}`); await C.query('rollback').catch(() => {}); }
    if (r?.distintas.length) fallas.push(`la base no quedó como en la foto: ${r.distintas.slice(0, 8).join(', ')}`);
    if (r?.ajenas.length) fallas.push(`la base no era solo de esta prueba: otra conexión escribía al deshacer (${r.ajenas.slice(0, 3).join(' · ')})`);
    const hoy = (await C.query(`select pg_get_functiondef('driver_indep_requisitos(uuid)'::regprocedure) as d`).catch(() => ({ rows: [{ d: null }] }))).rows[0].d;
    if (hoy !== fn) { fallas.push('driver_indep_requisitos cambió durante la prueba: se devuelve a la de antes'); await C.query(fn).catch((e) => fallas.push(`devolver driver_indep_requisitos: ${e.message}`)); }
    await DES.soltar(F);
    await C.end().catch(() => {});
    if (fallas.length) throw new Error(`no se pudo dejar la base como estaba: ${fallas.join(' · ')}`);
    return r;
  })());
  // Cortada a mano (Ctrl-C, el tope del corredor): también deja la base como estaba.
  const corte = (sig) => { cerrar().catch((e) => console.error(`✗ ${e.message}`)).finally(() => process.exit(sig === 'SIGINT' ? 130 : 143)); };
  process.once('SIGINT', corte); process.once('SIGTERM', corte);
  return { ...X, publicar, cerrar };
}

// Lo común de las dos (sin DDL y sin confirmar nada): la conexión C ya está en su transacción.
async function armar(C, o) {
  let sp = 0;
  const conSp = async (f) => { const n = `s${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`).catch((e2) => { e.message += ` (y al deshacer el savepoint: ${e2.message})`; }); throw e; } };
  let cola = Promise.resolve();
  const enFila = (f) => { const p = cola.then(f); cola = p.catch(() => {}); return p; };
  const suelta = (...a) => enFila(() => conSp(() => C.query(...a)));
  // tx(): como lib/db.ts, pero dentro de un savepoint. Los triggers diferidos (shipments_completo) corren al soltar el savepoint? No: corren al final de la
  // transacción de afuera. Por eso «tx» los fuerza con «set constraints all immediate» antes de soltar, como haría el commit de verdad.
  // 9w-12j4 · connect(): la conexión de la prueba es UNA; el candado de sesión de soltarTramoConCandado (repartidor-ofertas.ts) se toma y se suelta en ella (re-entrante).
  const B = { db: () => ({ query: suelta, connect: async () => ({ query: suelta, release() {} }) }), tx: (f) => enFila(() => conSp(async () => { const r = await f(C); await C.query('set constraints all immediate'); await C.query('set constraints all deferred'); return r; })) };
  const falla = async (q, p = []) => { try { await suelta(q, p); return null; } catch (e) { return String(e.message); } };
  const v1 = async (q, p = []) => (await suelta(q, p)).rows[0];
  // El tiempo dentro de UNA transacción no corre (now() es fijo): para «5 minutos en la puerta» o «un link vencido» se mueven las horas guardadas con
  // los triggers apagados (session_replication_role = replica, solo en este savepoint). Solo en pruebas.
  // rep12i1 · Sin «finally» que consulte: si la consulta falla, la transacción queda abortada y una consulta en el finally taparía el error de verdad
  // con «current transaction is aborted» (CI 48274217972). El «rollback to savepoint» de conSp deshace también el «set local».
  const atrasar = (q, p = []) => enFila(() => conSp(async () => { await C.query('set local session_replication_role = replica'); const r = await C.query(q, p); await C.query('set local session_replication_role = origin'); return r; }));
  const { T, CIF, E } = montar(B);

  // reparto.independientes lo crea 0272 (9w-5); si la base aún no lo tiene, nace aquí (en la transacción; la que se guarda lo devuelve al cerrar).
  await suelta(`insert into feature_flags (key, enabled) values ('reparto.independientes', false) on conflict (key) do nothing`);
  await suelta(`update feature_flags set enabled = true, scope = 'all' where key in ('reparto.envios', 'reparto.mandao', 'reparto.independientes')`);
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
  const admin = await usuario('Ada');
  // En la prueba que se guarda, los papeles de verdad (solo de esta persona): los tres documentos aprobados y vigentes, y los antecedentes «clear».
  const papelesReales = async (u) => {
    for (const k of ['license', 'insurance', 'registration']) {
      await atrasar(`insert into driver_documents (user_id, city_id, kind, object_key, content_type, bytes, expires_on, status, reviewed_by, reviewed_at)
        values ($1, 'hzl', $2, $3, 'image/jpeg', 2048, current_date + 200, 'approved', $4, now())`, [u, k, `privado/docs/${randomUUID()}.jpg`, admin]);
    }
    const ok = (await atrasar(`insert into driver_background_consents (user_id, city_id, disclosure_version)
      select $1, 'hzl', version from driver_background_disclosures order by created_at desc limit 1 returning id::text`, [u])).rows[0];
    if (!ok) throw new Error('la base no tiene el aviso de antecedentes (0272)');
    await atrasar(`insert into driver_background_checks (user_id, city_id, consent_id, provider, package, status, result, completed_at, renew_due)
      values ($1, 'hzl', $2::bigint, 'simulador', 'basico', 'clear', 'clear', now(), current_date + 300)`, [u, ok.id]);
  };
  const conPapeles = async (u) => {
    if (o.papeles === 'reales') await papelesReales(u);
    await suelta(`insert into driver_stripe_accounts (user_id, stripe_account_id, status, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true)`, [u, `acct_sim_prueba_${u.slice(0, 8)}`]);
    await suelta(`update driver_profiles set indep_status = 'active', indep_receiving = true where user_id = $1`, [u]);
  };
  await conPapeles(uIndep); await conPapeles(uOtroRep);
  const punto = (u, p) => suelta(`select repartidor_punto($1::uuid, $2, $3)`, [u, p.lat, p.lng]);
  await punto(uIndep, P.sur); await punto(uOtroRep, P.norte); await punto(uFijo, P.centro);
  // 9w-12i1 · La geocerca (0290, tramo_mover): «Llegué al lugar», «Llegué», «Nadie recibe» y «Devuelto» exigen al independiente su punto fresco cerca del
  // lugar del paso. enElLugar lo pone donde está el lugar del tramo (como lo manda su teléfono cada 30 s); al fijo no le aplica (no tiene de dónde salir
  // el punto) y no se toca. Nunca se salta la regla: el punto es el de verdad, por repartidor_punto.
  const enElLugar = async (u, leg, cual) => {
    const x = await v1(`select st_y(${cual === 'pickup' ? 'l.pickup' : 'l.dropoff'}::geometry) as lat, st_x(${cual === 'pickup' ? 'l.pickup' : 'l.dropoff'}::geometry) as lng, d.kind
      from delivery_legs l left join delivery_drivers d on d.id = l.driver_id where l.id = $1::bigint`, [leg]);
    if (!x || x.lat == null || (x.kind && x.kind !== 'independent')) return false;
    return (await v1(`select repartidor_punto($1::uuid, $2, $3) as ok`, [u, x.lat, x.lng])).ok;
  };
  // 9w-12i1 · El intento de contacto antes de «Nadie recibe» (y de «Nadie en el origen»): un mensaje de frase fija desde el viaje (tramo_escribir).
  const intento = (u, leg, kind = 'nadie') => suelta(`select * from tramo_escribir($1::bigint, $2::uuid, $3)`, [leg, u, kind]);
  // El despacho real, con lo que sale (avisos) y el dinero (9w-2) anotados.
  const AVISOS = [], SUELTOS = [];
  // «Nadie lo tomó» suelta el dinero con el sinRepartidorDetalle REAL de 9w-2 (cuenta lo que quedó y anota cada vuelta en failure_code); lo único de
  // mentira es Stripe (soltarSuelta): SUELTA.fallan[pi] = n hace que las n siguientes de ESA retención vuelvan «retenida» (Stripe no la soltó),
  // SUELTA.cobrada.add(pi) que vuelva «cobrada»; SUELTA.pis anota cada llamada. SUELTOS anota cada tramo que se intentó soltar.
  const SUELTA = { fallan: {}, cobrada: new Set(), pis: [] };
  const RD = cargar('apps/web/lib/repartidor-dinero.ts', { './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': B, './admin': { auditar: async () => {} }, './cobro-fuera': { SIN_RESPUESTA: new Set() }, './pagos/pasarela': { pasarela: {} },
    './pagos/verificacion': {}, './cobros': { soltarSuelta: async (pi, o) => { SUELTA.pis.push({ pi, luego: o.luego, ultimo: o.ultimo });
      if (SUELTA.cobrada.has(pi)) return { e: 'cobrada', cobrado: o.monto };
      if ((SUELTA.fallan[pi] ?? 0) > 0) { SUELTA.fallan[pi]--; return { e: 'retenida', alertada: !!o.ultimo }; }
      return { e: 'liberada' }; } },
    // 9w-12k1 · Lo que este repartidor-dinero.ts suelta va por soltarTramoConCandado (pruebas/lib/candado-tramo.cjs), con ESTE módulo.
    './repartidor-ofertas': candadoCon(B, () => RD) });
  // OSRM de mentira (9w-12b): OSRM.caido = true hace que no conteste; OSRM.llamadas cuenta cada llamada (osrmUnaVezPorCorrida).
  const OSRM = { caido: false, llamadas: 0 };
  // 9w-12l1 · «Nadie lo tomó» de un Mandao avisa también a la otra persona (mandao-cliente.ts › avisarNadieALaOtra): el despacho la importa al vuelo;
  // NADIE.f la pone pruebas/lib/mandao-prueba.cjs con SU mandao-cliente (sin ella, el despacho de estas pruebas no avisa a nadie más).
  // 9w-12o1 · NADIE.idas: el aviso de las idas corridas (mandao-cliente.ts › avisarIdasCorridas), también con SU mandao-cliente.
  const NADIE = { f: null, idas: null };
  const D = cargar('apps/web/lib/repartidor-ofertas.ts', { './repartidor-pase': require('./pase-real.cjs')(B), './db': B, './admin': { auditar: async () => {} }, './reparto-comun': {},
    './mandao-cliente': { avisarNadieALaOtra: async (leg) => (NADIE.f ? NADIE.f(leg) : 0), avisarIdasCorridas: async () => (NADIE.idas ? NADIE.idas() : 0) },
    './ruta': { puntosDeRepartidores: async (ids) => new Map((await suelta(`select user_id::text as u, st_y(last_geom::geometry) as lat, st_x(last_geom::geometry) as lng from driver_profiles where user_id = any($1::uuid[]) and online and last_geom is not null`, [ids])).rows.map((x) => [x.u, { lat: x.lat, lng: x.lng }])) },
    './config': { valor: async (k) => Number((await v1(`select cfg_int($1) as v`, [k])).v) },
    './ruta-servidor': { puntoValido: (p) => !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180, llegadas: async (o) => { OSRM.llamadas++; return OSRM.caido ? null : o.map((_, i) => 300 + 60 * i); } },
    './avisos': { avisar: async (u, tpl, v) => { AVISOS.push({ u, tpl, v }); return true; }, avisarNegocio: async (n, tpl, v) => { AVISOS.push({ n, tpl, v }); return true; } },
    './repartidor-dinero': { tramosPorSoltar: RD.tramosPorSoltar, sinRepartidorDetalle: async (t) => { SUELTOS.push(String(t)); return RD.sinRepartidorDetalle(t); } } });
  const STAFF = { userId: admin, staff: { puede: () => true, cities: [] } };
  // El dinero del tramo RETENIDO (9w-2): lo que exige el despacho para ofrecer a un independiente. Otra vez (lo anterior ya suelto), con su propia llave
  // y su propio pi. Los montos, los de SU cotización (como los pone leg_charges_antes: lo que paga quien pide y lo del repartidor).
  // 5 dic (9w-12c) · Retenido DE VERDAD en el simulador de la pasarela: su intento (sim_intents, como lo deja pasarela.retenerPlataforma en modo simulado:
  // requires_capture, con su tarjeta y su tl_intencion). Antes el pi no existía en el simulador: el «Recogí» de un Mandao (capturarAlRecoger) lo cobra y la
  // captura volvía «no_existe» (un «no» de verdad): la retención quedaba soltada y la prueba ya no seguía el camino real.
  // o.tarjeta: los 4 últimos de la tarjeta del simulador ('4242' por defecto; '0408': la captura sale y Stripe no contesta, el cobro sigue retenido con
  // «cobrar:red» para el barrido). o.pagoCents: lo retenido para el repartidor, distinto de la cotización (para ver que «Ganaste» es lo que asentó el libro).
  const retener = async (leg, o = {}) => {
    if ((await v1(`select count(*)::int as n from leg_charges where leg_id = $1::bigint and kind = 'leg' and status = 'held'`, [leg])).n) return;
    const l4 = o.tarjeta ?? '4242';
    if (!/^\d{4}$/.test(l4) || (o.pagoCents != null && !(Number.isInteger(o.pagoCents) && o.pagoCents > 0))) throw new Error('retener: tarjeta o pagoCents no válidos');
    const c = (await atrasar(`insert into leg_charges (leg_id, kind, city_id, operation_id, payer_user, quote_id, amount_cents, driver_cents, platform_cents, transfer_group, status, idem_key, pi, held_at, simulated)
      select l.id, 'leg', l.city_id, l.operation_id, s.requested_by, l.quote_id, q.customer_price_cents, coalesce($2::int, q.driver_pay_cents), q.customer_price_cents - coalesce($2::int, q.driver_pay_cents),
             'leg-' || l.id, 'held', 'prueba-leg-' || l.id || x.suf, 'pi_sim_prueba_' || l.id || x.suf, now(), true
        from delivery_legs l join shipments s on s.operation_id = l.operation_id join delivery_quotes q on q.id = l.quote_id
        cross join lateral (select case when count(*) = 0 then '' else '_' || count(*) end as suf from leg_charges c where c.leg_id = l.id) x
       where l.id = $1::bigint returning id::text, pi, amount_cents as monto`, [leg, o.pagoCents ?? null])).rows[0];
    if (!c) throw new Error(`retener: el tramo ${leg} no tiene cotización`);
    if (o.pagoCents != null && o.pagoCents > c.monto) throw new Error(`retener: lo del repartidor (${o.pagoCents}) pasa de lo cobrado (${c.monto})`);
    await suelta(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, card, metadata) values ($1, $2, 0, 'tolatino', 'requires_capture', $3, $4::jsonb)`,
      [c.pi, c.monto, `pm_sim_visa_${l4}`, JSON.stringify({ leg_charge: c.id, leg: String(leg), kind: 'leg', tl_intencion: `leg_charges:${c.id}` })]);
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
    await enElLugar(uRep, leg, 'pickup');
    await paso(await E.moverTramo({ userId: uRep, papel: 'driver' }, leg, 'at_pickup'));
    const f1 = await E.pruebaTramo(uRep, leg, 'recogida', await foto(uRep, { leg })); if (!f1.ok) throw new Error(`foto al recoger: ${f1.msg.es}`);
    await paso(await E.moverTramo({ userId: uRep, papel: 'driver' }, leg, 'picked_up', { bolsa: { revisados: 3, total: 3 } }));
    await enElLugar(uRep, leg, 'dropoff');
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
  const cerrar = async () => { await C.query('rollback').catch(() => {}); await C.end().catch(() => {}); };
  return { C, B, E, T, CIF, D, NADIE, RD, OSRM, AVISOS, SUELTOS, SUELTA, asignar, retener, punto, enElLugar, intento, admin, STAFF, conPapeles, suelta, falla, v1, atrasar, cerrar, NEG, OTRO_NEG, pide, otroUsuario, fijo, uFijo, indep, uIndep, otroRep, uOtroRep, lista, foto, nuevo, tramos, estado, abrir, recorrer, P, lugar, telOtra, randomUUID, usuario };
}

module.exports = { preparar, prepararGuardado, montar, P, lugar, telOtra };
