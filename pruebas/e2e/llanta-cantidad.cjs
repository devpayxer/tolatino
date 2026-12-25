// 20 dic (cierre corto de Auto, decisión CT) · La cantidad en los servicios «por llanta», «por sensor» y «por eje», en el SERVIDOR real
// (apps/web/lib/visitas.ts con lib/citas.ts, lib/oficios-texto.ts, lib/oficios-publico.ts y lib/catalogo-sub.ts), cargado con pruebas/lib/ts-servidor.cjs,
// y todo en UNA transacción que se deshace al final (la base queda como estaba). Crea su cuenta, su vehículo, su persona que recibe citas y sus
// servicios en un taller de la semilla (llantera-el-cibao):
//   1. La regla: unidadDe (goma, sensor, eje o ninguna) y sus topes (1 a 6, 1 a 6, 1 a 3).
//   2. 4 llantas de $25 con una opción de $5 y un extra de $15: (25 + 5) × 4 + 15 una vez; la pantalla (horasVisita) y el envío (enviarVisita) dan el
//      mismo total; la duración no se multiplica; el depósito sale de ese total; la línea lleva qty 4, el precio por unidad y unidad × 4; la cita guarda n.
//   3. Una cantidad rara (NaN, 0, 7, enorme, un texto que no es número) o n = 2 en un servicio sin unidad no calcula ni envía.
//   4. Un sensor de 1 a 6 y un eje de 1 a 3.
//   5. Con garantía (sin cargo), n > 1 se rechaza y n = 1 va en $0.
//   6. Una cita sin details.n (de antes, o sin unidad) se lee como 1.
// Uso: PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/llanta-cantidad.cjs   (lee la base de pruebas como las demás: pruebas/lib/entorno.cjs)
const path = require('path');
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const tel = require('../lib/telefono-libre.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);
const UUID = () => require('crypto').randomUUID();

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  let sp = 0;
  const conSp = async (f) => { const n = `lc_${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p));
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  // La conexión de enviarVisita: su begin / commit / rollback son un savepoint dentro de la transacción de la prueba.
  const conexion = async () => {
    let abierto = null;
    return {
      async query(t, p) {
        if (t === 'begin') { abierto = `lv_${++sp}`; await C.query(`savepoint ${abierto}`); return { rows: [], rowCount: 0 }; }
        if (t === 'commit') { if (abierto) await C.query(`release savepoint ${abierto}`); abierto = null; return { rows: [], rowCount: 0 }; }
        if (t === 'rollback') { if (abierto) { await C.query(`rollback to savepoint ${abierto}`); await C.query(`release savepoint ${abierto}`); } abierto = null; return { rows: [], rowCount: 0 }; }
        return C.query(t, p);
      },
      release() {},
    };
  };
  const B = { db: () => ({ query: q, connect: conexion }), tx: (f) => conSp(() => f(C)) };
  const CFG = { cfgSql: (k) => `cfg_int('${k}')`, valor: async (k) => Number((await v1(`select cfg_int($1) as v`, [k])).v) };
  const retenciones = [];
  const PAS = { pasarela: { cuentaUsable: () => 'acct_prueba', cliente: async () => null,
    retener: async (o) => { retenciones.push(o); return { ok: true, pi: `pi_prueba_${retenciones.length}`, estado: 'ok' }; } } };
  const COB = { comision: async () => 0, cobrarOperacion: async () => undefined, registrarRetencion: async () => undefined, soltarSuelta: async () => undefined, devolucionesDe: async () => ({ camino: 0, fallida: 0 }) };
  const VER = { bancoPide: () => ({ ok: false, msg: { es: '-', en: '-' } }) };
  const LUGAR = { lugarDe: async () => ({ ok: false, msg: { es: '-', en: '-' } }), lugarMio: async () => null, lugarCita: async () => null, entradaLugar: () => null };
  const OT = cargar('apps/web/lib/oficios-texto.ts');
  const comunSub = cargar('apps/web/lib/catalogo-auto-comun.ts');
  const CIT = cargar('apps/web/lib/citas.ts', { './ayuda-etapa': { frenoPorReclamo: async () => null }, './modelo-precios': cargar('apps/web/lib/modelo-precios.ts'), './cita-por-asignar': cargar('apps/web/lib/cita-por-asignar.ts'), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './citas-salidas': require('../lib/dobles-salidas.cjs')(), './cambio-cita': cargar('apps/web/lib/cambio-cita.ts'), './total-servicio': cargar('apps/web/lib/total-servicio.ts'), './catalogo-sub': cargar('apps/web/lib/catalogo-sub.ts', { './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './attrs-plantilla': cargar('apps/web/lib/attrs-plantilla.ts'), './db': B, './catalogo-auto-comun': cargar('apps/web/lib/catalogo-auto-comun.ts') }),
    './dias-especiales': cargar('apps/web/lib/dias-especiales.ts'), './visible-publico': cargar('apps/web/lib/visible-publico.ts'),
    './estimados': { estadoEstimado: async () => null }, './db': B, './acceso-db': { hayAcceso: async () => true, ponerAcceso: async () => undefined, qAcceso: (_a, t, p) => q(t, p), txAcceso: (_a, f) => f(C) },
    './config': CFG, './lugar-auto': LUGAR, './pagos/pasarela': PAS, './pagos/verificacion': VER, './cobros': COB, './oficios-texto': OT,
  });
  const OP = cargar('apps/web/lib/oficios-publico.ts', { './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './total-servicio': cargar('apps/web/lib/total-servicio.ts'), './esp-etiquetas': { etiquetasDeNegocio: async () => [] },
    './db': B, './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './modulo-pausa': cargar('apps/web/lib/modulo-pausa.ts'),
    './catalogo-auto-comun': comunSub, './autos-comun': cargar('apps/web/lib/autos-comun.ts'), './vehiculos': cargar('apps/web/lib/vehiculos.ts', { './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './db': B, './catalogo-auto-comun': comunSub, './autos-comun': cargar('apps/web/lib/autos-comun.ts') }), './solicitudes': { EMER_AUTO: {} }, './config': CFG,
  });
  // La visita sin cargo sale por su propia puerta (lib/visita-garantia.ts, 24 dic): la real, con esta misma base.
  const GAR = () => cargar('apps/web/lib/visita-garantia.ts', { './acceso-db': { hayAcceso: async () => true, ponerAcceso: async () => {} }, './llave-servidor': { llaveCambiada: async () => null, cerrarLlave: async () => {} }, './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './citas': CIT, './db': B, './estado-cliente': cargar('apps/web/lib/estado-cliente.ts'), './visitas': V,
    './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './vehiculos': cargar('apps/web/lib/vehiculos.ts', { './oficios-texto': OT, './db': B, './catalogo-auto-comun': comunSub, './autos-comun': cargar('apps/web/lib/autos-comun.ts') }),
    './lugar-auto': cargar('apps/web/lib/lugar-auto.ts', { './direcciones': {}, './punto': cargar('apps/web/lib/punto.ts'), './vista-equipo': { soloLectura: () => false }, './visible-publico': cargar('apps/web/lib/visible-publico.ts') }) });
  const V = cargar('apps/web/lib/visitas.ts', { get './visita-garantia'() { return GAR(); }, './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './total-servicio': cargar('apps/web/lib/total-servicio.ts'), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './estado-cliente': cargar('apps/web/lib/estado-cliente.ts'),
    './solicitudes': { ligarCita: async () => undefined, visitaDeCot: async () => null, usarPre: async () => null }, './db': B, './cobros': COB, './citas': CIT, './oficios-publico': OP,
    './pagos/pasarela': PAS, './pagos/verificacion': VER, './catalogo-sub': cargar('apps/web/lib/catalogo-sub.ts', { './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './attrs-plantilla': cargar('apps/web/lib/attrs-plantilla.ts'), './db': B, './catalogo-auto-comun': comunSub }),
    './lugar-auto': LUGAR, './oficios-texto': OT,
  });
  const NEG = 'llantera-el-cibao';
  try {
    await C.query('begin');
    parte('1. La regla de la unidad (lib/oficios-texto.ts)');
    ok(OT.unidadDe({ k: 'goma', a: {} }) === 'goma' && OT.unidadDe({ k: 'fijo', a: { per: 'goma' } }) === 'goma', 'por goma: svc_kind goma o per goma');
    ok(OT.unidadDe({ k: 'fijo', a: { per: 'sensor' } }) === 'sensor' && OT.unidadDe({ k: 'desde', a: { per: 'eje' } }) === 'eje' && OT.unidadDe({ k: 'goma', a: { per: 'eje' } }) === 'eje', 'por sensor y por eje: lo dice per');
    ok(OT.unidadDe({ k: 'fijo', a: {} }) === null && OT.unidadDe({ k: 'cotiza', a: { per: 'goma' } }) === null && OT.unidadDe({ k: 'diag', a: {} }) === null, 'sin unidad: los demás (y per fuera de fijo, desde y goma)');
    ok(OT.TOPE_UNIDAD.goma === 6 && OT.TOPE_UNIDAD.sensor === 6 && OT.TOPE_UNIDAD.eje === 3, 'topes: goma 6, sensor 6, eje 3');

    // El taller de la semilla, listo para recibir citas EN ESTA transacción: abierto todos los días, una persona que recibe citas, Pro, sin
    // restricciones de vehículo, confirma al instante y con depósito de $10 (o $50 desde $100: así se ve que sale del total).
    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["06:00", "22:00"]]'::jsonb)
                                           on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [NEG, d]);
    await q(`update businesses set status = 'active', temp_closed_until = null, closed_on = null, modules_off = '{}'::jsonb, modules_on = array(select distinct unnest(modules_on || array['svc', 'citas'])),
               category_attrs = coalesce(category_attrs, '{}'::jsonb) - 'veh' - 'mk' where id = $1`, [NEG]);
    await q(`update special_hours set status = 'removed' where business_id = $1 and status = 'active'`, [NEG]).catch(() => undefined);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [NEG]);
    await q(`insert into booking_policies (business_id, auto_approve, deposit_cents, deposit_big_over_cents, deposit_big_cents, deposit_kinds, deposit_min_price_cents) values ($1, true, 1000, 10000, 5000, '{}', null)
               on conflict (business_id) do update set auto_approve = true, deposit_cents = 1000, deposit_big_over_cents = 10000, deposit_big_cents = 5000, deposit_kinds = '{}', deposit_min_price_cents = null`, [NEG]);
    await q(`insert into business_members (business_id, kind, display_name, status, show_on_page, takes_bookings) values ($1, 'staff', 'Prueba Cantidad', 'active', true, true)`, [NEG]);
    const t = await tel.telNuevo((x, p) => v1(x, p));
    await q(`delete from otp_codes where phone = $1`, [t]);
    const ana = (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), 'Ana', 'Prueba', 'hzl', true) returning id::text as id`, [t])).id;
    await q(`insert into user_vehicles (user_id, year, make, model, size, is_default) values ($1::uuid, 2018, 'toyota', 'Corolla', 'c', true)`, [ana]);
    const bi = (es, en) => JSON.stringify({ es, en });
    const svc = async (nombre, k, cents, a, opts) => (await v1(
      `insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, svc_opts, sell, status) values ($1, 'svc', $2::jsonb, $3, $4, 45, $5::jsonb, $6::jsonb, true, 'live') returning id::text as id`,
      [NEG, bi(nombre, nombre), cents, k, JSON.stringify(a), JSON.stringify(opts ?? [])])).id;
    const OPC = [{ t: { es: 'Válvula', en: 'Valve' }, o: [{ n: { es: 'Nueva', en: 'New' }, p: 500, m: 5 }] }];
    const gomaId = await svc('Prueba montaje por goma', 'goma', 2500, { x: [{ n: { es: 'Disposición', en: 'Disposal' }, p: 1500, m: 10 }] }, OPC);
    const sensorId = await svc('Prueba sensor TPMS', 'fijo', 4000, { per: 'sensor' });
    const ejeId = await svc('Prueba alineación por eje', 'fijo', 6000, { per: 'eje' });
    const fijoId = await svc('Prueba cambio de aceite', 'fijo', 3000, {});

    // Cada cita enviada ocupa su hora (una sola persona recibe): la siguiente va hora y media después; una rechazada no gasta hora.
    let m = 420; const DIA = 3;
    const pedir = (id, n, extra = {}) => ({ svc: id, opts: id === gomaId ? { 0: 0 } : {}, adds: id === gomaId ? [0] : [], z: null, w: null, n, ...extra });
    const enviar = async (id, n, extra = {}) => { const clave = UUID(); const r = await V.enviarVisita(ana, NEG, { ...pedir(id, n, extra), i: DIA, m, clave, pm: 'pm_prueba_123' }, 'pruebas'); if (r.ok) m += 90; return { r, clave }; };
    const cita = async (numero) => v1(`select o.id::text, o.total_cents as total, o.deposit_cents as dep, o.details as det, o.duration_min as dur from operations o where o.number = $1`, [numero]);
    const lineas = async (op) => (await q(`select qty, unit_price_cents as unit, line_total_cents as tot, item_id::text as item, options from operation_lines where operation_id = $1::bigint order by id`, [op])).rows;

    parte('2. Cuatro llantas: (precio + opción) × 4 + extra una vez');
    const h1 = await V.horasVisita(NEG, pedir(gomaId, 1), DIA, 'c'), h4 = await V.horasVisita(NEG, pedir(gomaId, 4), DIA, 'c');
    ok(h1?.cents === 4500, `una llanta en la pantalla: (25 + 5) + 15 = $45 (${h1?.cents})`);
    ok(h4?.cents === 13500, `cuatro llantas en la pantalla: (25 + 5) × 4 + 15 = $135 (${h4?.cents})`);
    ok(h4?.dur === h1?.dur && h1?.dur === 60, `la duración no se multiplica (${h1?.dur} y ${h4?.dur} min)`);
    const e4 = await enviar(gomaId, 4);
    ok(e4.r.ok, `se envía con 4 (${e4.r.ok ? e4.r.numero : e4.r.msg.es})`);
    const c4 = e4.r.ok ? await cita(e4.r.numero) : null;
    ok(c4?.total === h4?.cents, `el total que cobra enviarVisita es el mismo que muestra horasVisita (${c4?.total})`);
    ok(c4?.dep === 5000 && retenciones.at(-1)?.centavos === 5000, `el depósito sale de depositoDe sobre ese total ($135 ≥ $100 → $50: ${c4?.dep})`);
    ok(c4?.det?.n === 4 && c4?.det?.u === 'goma', 'la cita guarda la cantidad y su unidad en details');
    const L4 = c4 ? await lineas(c4.id) : [];
    ok(L4[0]?.qty === 4 && L4[0]?.unit === 3000 && L4[0]?.tot === 12000 && L4[0]?.item === gomaId, `la línea del servicio: qty 4, $30 por unidad, $120 (${JSON.stringify(L4[0] && { q: L4[0].qty, u: L4[0].unit, t: L4[0].tot })})`);
    ok(L4[0]?.options?.[0]?.cents === 500, 'la opción va por unidad en la línea');
    ok(L4.length === 2 && L4[1]?.qty === 1 && L4[1]?.tot === 1500, 'el extra, una sola vez');
    ok(L4.reduce((s, l) => s + l.tot, 0) === c4?.total, 'las líneas suman el total de la cita');
    const e1 = await enviar(gomaId, 1);
    const c1 = e1.r.ok ? await cita(e1.r.numero) : null;
    ok(c1?.total === 4500 && c1?.dep === 1000, `una llanta: $45 y depósito de $10 (${c1?.total}, ${c1?.dep})`);

    parte('3. Una cantidad rara no calcula ni envía');
    // C-2b (cambio 3): '4' se lee como 4 y 4.5 no vale (H-1a) (pruebas/e2e/llanta-medida.cjs lo comprueba).
    for (const [n, que] of [[NaN, 'NaN'], [0, '0'], [7, '7 (tope 6)'], [1e12, 'enorme'], [-2, '-2'], [null, 'null'], ['cuatro', "'cuatro'"]]) {
      const h = await V.horasVisita(NEG, pedir(gomaId, n), DIA, 'c');
      const e = await enviar(gomaId, n);
      const guardada = await v1(`select count(*)::int as n from operations where client_key = $1`, [e.clave]);
      ok(h === null && !e.r.ok && guardada.n === 0, `n = ${que}: la pantalla no da horas ni total y no se envía${e.r.ok ? '' : ` («${e.r.msg.es}»)`}`);
    }
    const hF = await V.horasVisita(NEG, pedir(fijoId, 2), DIA, 'c'), eF = await enviar(fijoId, 2);
    ok(hF === null && !eF.r.ok, 'n = 2 en un servicio sin unidad: no calcula ni envía');
    const eF1 = await enviar(fijoId, 1);
    const cF1 = eF1.r.ok ? await cita(eF1.r.numero) : null;
    ok(cF1?.total === 3000 && cF1?.det && !('n' in cF1.det) && !('u' in cF1.det), 'sin unidad, n = 1: $30 y la cita no guarda cantidad');
    const LF = cF1 ? await lineas(cF1.id) : [];
    ok(LF[0]?.qty === 1 && LF[0]?.unit === 3000 && LF[0]?.tot === 3000, 'su línea con qty 1');

    parte('4. Sensor de 1 a 6 y eje de 1 a 3');
    ok((await V.horasVisita(NEG, pedir(sensorId, 6), DIA, 'c'))?.cents === 24000, 'seis sensores: $240');
    ok((await V.horasVisita(NEG, pedir(sensorId, 7), DIA, 'c')) === null, 'siete sensores: no');
    ok((await V.horasVisita(NEG, pedir(ejeId, 3), DIA, 'c'))?.cents === 18000, 'tres ejes: $180');
    const eE4 = await enviar(ejeId, 4);
    ok((await V.horasVisita(NEG, pedir(ejeId, 4), DIA, 'c')) === null && !eE4.r.ok, 'cuatro ejes: no calcula ni envía');
    const eS2 = await enviar(sensorId, 2), cS2 = eS2.r.ok ? await cita(eS2.r.numero) : null;
    ok(cS2?.total === 8000 && cS2?.det?.n === 2 && cS2?.det?.u === 'sensor', `dos sensores enviados: $80 y la cita dice 2 sensores (${cS2?.total})`);

    parte('5. Garantía (sin cargo): la cantidad es 1');
    if (c1) {
      await q(`update operations set status = 'done' where id = $1::bigint`, [c1.id]);
      const h = (await v1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status, decision)
                            values ('H-' || nextval('help_request_number_seq'), $1::bigint, $2, 'hzl', $3::uuid, 'otro', 'reponer', 'Prueba de garantía', 'answered', 'ok') returning number`, [c1.id, NEG, ana])).number;
      const eW2 = await enviar(gomaId, 2, { warr: h });
      ok(!eW2.r.ok && /una sola unidad/.test(eW2.r.msg.es), `con garantía y n = 2 se rechaza${eW2.r.ok ? '' : ` («${eW2.r.msg.es}»)`}`);
      const eW1 = await enviar(gomaId, 1, { warr: h }), cW = eW1.r.ok ? await cita(eW1.r.numero) : null;
      const LW = cW ? await lineas(cW.id) : [];
      ok(cW?.total === 0 && cW?.dep === 0 && LW[0]?.qty === 1 && LW[0]?.tot === 0, `con garantía y n = 1: $0, sin depósito, qty 1 (${eW1.r.ok ? eW1.r.numero : eW1.r.msg.es})`);
    } else ok(false, 'falta la cita de una llanta para la garantía');

    parte('6. Lo que leen la cita, el panel y el Super Admin');
    ok(JSON.stringify(OT.cantidadDe(c4?.det)) === JSON.stringify({ n: 4, u: 'goma' }), 'la cita de 4 llantas se lee como 4 llantas');
    ok(JSON.stringify(OT.cantidadDe({ svc: { es: 'x', en: 'x' }, k: 'goma' })) === JSON.stringify({ n: 1, u: null }), 'una cita de antes, sin details.n, se lee como 1');
    ok(JSON.stringify(OT.cantidadDe(cF1?.det)) === JSON.stringify({ n: 1, u: null }), 'una cita sin unidad se lee como 1');
    ok(OT.cantidadDe({ n: 9, u: 'eje' }).n === 1 && OT.cantidadDe({ n: '4', u: 'goma' }).n === 1, 'una cantidad fuera de regla guardada se lee como 1');
  } catch (e) {
    fallas++; console.log(`  ✗ ${e.stack || e.message}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
  console.log(`\n${checks} comprobaciones. ${fallas ? `${fallas} FALLAN` : 'Todo bien.'}`);
  process.exit(fallas ? 1 : 0);
})();
