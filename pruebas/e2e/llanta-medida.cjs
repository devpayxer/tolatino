// 20 dic (C-2b, segunda parte: llantas por medida) · El SERVIDOR real (apps/web/lib/visitas.ts, solicitudes.ts y apartados.ts, con oficios-texto.ts y
// solicitudes-comun.ts), cargado con pruebas/lib/ts-servidor.cjs, y todo en UNA transacción que se deshace al final (la base queda como estaba). Crea sus
// cuentas, sus vehículos y sus servicios en talleres de la semilla.
//   1. La medida se normaliza (P225/65R17, 225 65 17, 225/65r17) a la regla de la base; lo que no es medida, no.
//   2. La cita: 4 llantas de $25 = $100 y el depósito sale de $100; la cantidad con Number() y Math.trunc ('4' es 4; 4.5, NaN, 0 y 7 no) por
//      horasVisita y por enviarVisita; n = 2 sin unidad se rechaza; la medida queda en la cita y en SU vehículo (no en el de otro ni en su otro carro);
//      «No la sé» vale; una medida mala se rechaza; la base niega n = 7 y una medida mala en details.
//   3. «Precio según la medida» (pm): sin pre-estimado no hay horas ni se envía («Pregunta el precio primero»); con uno, sí.
//   4. «Preguntar precio» de llantas (motor de la pieza): candidatos con un servicio pm vivo de la misma subcategoría; medida obligatoria, 1 a 6 llantas,
//      nueva / usada / cualquiera; la pieza la escribe el servidor; la respuesta es por llanta; al apartar, la línea lleva la cantidad de la solicitud y
//      el total precio × cantidad, aunque el cliente mande precio o cantidad.
// Uso: PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/llanta-medida.cjs   (lee la base de pruebas como las demás: pruebas/lib/entorno.cjs)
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
  const conSp = async (f) => { const n = `lm_${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p));
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const niega = async (t, p) => { try { await q(t, p); return null; } catch (e) { return e.code || 'error'; } };
  // La conexión de enviarVisita: su begin / commit / rollback son un savepoint dentro de la transacción de la prueba.
  const conexion = async () => {
    let abierto = null;
    return {
      async query(t, p) {
        if (t === 'begin') { abierto = `lmv_${++sp}`; await C.query(`savepoint ${abierto}`); return { rows: [], rowCount: 0 }; }
        if (t === 'commit') { if (abierto) await C.query(`release savepoint ${abierto}`); abierto = null; return { rows: [], rowCount: 0 }; }
        if (t === 'rollback') { if (abierto) { await C.query(`rollback to savepoint ${abierto}`); await C.query(`release savepoint ${abierto}`); } abierto = null; return { rows: [], rowCount: 0 }; }
        return C.query(t, p);
      },
      release() {},
    };
  };
  const tx = (f) => conSp(() => f(C));
  const B = { db: () => ({ query: q, connect: conexion }), tx, txAuditada: (al, f) => tx(async (c) => { const r = await f(c); if (r.ok && al) await al(c, r); return r; }) };
  const CFG = { cfgSql: (k) => `cfg_int('${k}')`, valor: async (k) => Number((await v1(`select cfg_int($1) as v`, [k])).v),
    valores: async (...ks) => { const o = {}; for (const k of ks) o[k] = Number((await v1(`select cfg_int($1) as v`, [k])).v); return o; } };
  const retenciones = [];
  const PAS = { pasarela: { cuentaUsable: () => 'acct_prueba', cliente: async () => null,
    retener: async (o) => { retenciones.push(o); return { ok: true, pi: `pi_prueba_${retenciones.length}`, estado: 'ok' }; } } };
  const COB = { comision: async () => 0, cobrarOperacion: async () => undefined, registrarRetencion: async () => undefined, soltarSuelta: async () => undefined, devolucionesDe: async () => ({ camino: 0, fallida: 0 }) };
  const VER = { bancoPide: () => ({ ok: false, msg: { es: '-', en: '-' } }) };
  const LUGAR = { lugarDe: async () => ({ ok: false, msg: { es: '-', en: '-' } }), lugarMio: async () => null, lugarCita: async () => null, entradaLugar: () => null, direccionCita: async () => null, millasCasa: () => 'null::float8' };
  const AV = { avisarNegocio: async () => undefined, avisar: async () => undefined };
  const OT = cargar('apps/web/lib/oficios-texto.ts');
  const SC = cargar('apps/web/lib/solicitudes-comun.ts');
  const comunSub = cargar('apps/web/lib/catalogo-auto-comun.ts');
  const CS = cargar('apps/web/lib/catalogo-sub.ts', { './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './attrs-plantilla': cargar('apps/web/lib/attrs-plantilla.ts'), './db': B, './catalogo-auto-comun': comunSub });
  const CIT = cargar('apps/web/lib/citas.ts', { './ayuda-etapa': { frenoPorReclamo: async () => null }, './modelo-precios': cargar('apps/web/lib/modelo-precios.ts'), './cita-por-asignar': cargar('apps/web/lib/cita-por-asignar.ts'), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './citas-salidas': require('../lib/dobles-salidas.cjs')(), './cambio-cita': cargar('apps/web/lib/cambio-cita.ts'), './total-servicio': cargar('apps/web/lib/total-servicio.ts'), './catalogo-sub': CS,
    './dias-especiales': cargar('apps/web/lib/dias-especiales.ts'), './visible-publico': cargar('apps/web/lib/visible-publico.ts'),
    './estimados': { estadoEstimado: async () => null }, './db': B, './acceso-db': { hayAcceso: async () => true, ponerAcceso: async () => undefined, qAcceso: (_a, t, p) => q(t, p), txAcceso: (_a, f) => f(C) },
    './config': CFG, './lugar-auto': LUGAR, './pagos/pasarela': PAS, './pagos/verificacion': VER, './cobros': COB, './oficios-texto': OT,
  });
  const OP = cargar('apps/web/lib/oficios-publico.ts', { './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './total-servicio': cargar('apps/web/lib/total-servicio.ts'), './esp-etiquetas': { etiquetasDeNegocio: async () => [] },
    './db': B, './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './modulo-pausa': cargar('apps/web/lib/modulo-pausa.ts'),
    './catalogo-auto-comun': comunSub, './autos-comun': cargar('apps/web/lib/autos-comun.ts'), './vehiculos': cargar('apps/web/lib/vehiculos.ts', { './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './db': B, './catalogo-auto-comun': comunSub, './autos-comun': cargar('apps/web/lib/autos-comun.ts') }), './solicitudes': { EMER_AUTO: {} }, './config': CFG,
  });
  // El pre-estimado de la prueba (P-999) lo «confirma» usarPre: aquí se prueba la puerta de preparar; usarPre tiene sus propias pruebas.
  const V = cargar('apps/web/lib/visitas.ts', { './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './total-servicio': cargar('apps/web/lib/total-servicio.ts'), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './estado-cliente': cargar('apps/web/lib/estado-cliente.ts'),
    './solicitudes': { ligarCita: async () => undefined, visitaDeCot: async () => null, usarPre: async (_c, _u, num) => (num === 'P-999' ? { num, lo: 9000, hi: 11000, fotos: [], nota: '', lugar: null, visita: null } : null) },
    './db': B, './cobros': COB, './citas': CIT, './oficios-publico': OP, './pagos/pasarela': PAS, './pagos/verificacion': VER, './catalogo-sub': CS, './lugar-auto': LUGAR, './oficios-texto': OT,
  });
  const S = cargar('apps/web/lib/solicitudes.ts', { './catalogo-auto-comun': cargar('apps/web/lib/catalogo-auto-comun.ts'), './urgencia-ronda': cargar('apps/web/lib/urgencia-ronda.ts', { './config': CFG }), './directorio': { slugCat: (x) => x.toLowerCase() }, './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './estado-cliente': cargar('apps/web/lib/estado-cliente.ts'),
    './config': CFG, './db': B, './modulo-pausa': cargar('apps/web/lib/modulo-pausa.ts'), './plazo-txt': cargar('apps/web/lib/plazo-txt.ts'),
    './vista-equipo': { soloLectura: () => false }, './catalogo-sub': CS, './oficios-texto': OT, './solicitudes-comun': SC,
    './fotos-privadas': cargar('apps/web/lib/fotos-privadas.ts', { './db': {}, './medios': {}, './fotos-variantes': {} }),
    './lugar-auto': LUGAR, './punto': { ZONA_GRADOS: 0.005 }, './avisos': AV,
  });
  const LAY = { planDe: async () => null, barrerPlanes: async () => {}, cerrarPlanPendiente: async () => {}, reglaPlan: async () => null, repararPlanes: async () => {} };
  const AP = cargar('apps/web/lib/apartados.ts', { './formas-lugar-comun': cargar('apps/web/lib/formas-lugar-comun.ts'), './formas-lugar': cargar('apps/web/lib/formas-lugar.ts', { './formas-lugar-comun': cargar('apps/web/lib/formas-lugar-comun.ts'), './db': B }), './monto-visto': cargar('apps/web/lib/monto-visto.ts'), './devolucion-sola': {}, './salida-tienda': { tomarCobros: async () => {}, deber: async () => false }, './menu': cargar('apps/web/lib/menu.ts', { './motivo-seguridad': cargar('apps/web/lib/motivo-seguridad.ts', { './idioma': { idioma: async () => 'es' } }), './db': B, './menu-ventas': {} }), './como-se-pago': cargar('apps/web/lib/como-se-pago.ts', { './dinero-comun': cargar('apps/web/lib/dinero-comun.ts') }), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './vista-equipo': { soloLectura: () => false },
    './config': CFG, './db': B, './dias-especiales': cargar('apps/web/lib/dias-especiales.ts'), './alcohol-comun': cargar('apps/web/lib/alcohol-comun.ts'),
    './acceso-db': { hayAcceso: async () => true, ponerAcceso: async () => undefined, qAcceso: (_a, t, p) => q(t, p), txAcceso: (_a, f) => tx(f) }, './menu-ventas': { populares: () => [], ventasSqlDe: () => 'select 1' },
    './punto': cargar('apps/web/lib/punto.ts'), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './avisos': AV, './layaway': LAY,
  });
  const NEG = 'llantera-el-cibao', P1 = 'taller-hermanos-pena', P2 = 'lube-express-hazleton', P3 = 'autopartes-yonke-el-cibaeno';
  try {
    await C.query('begin');
    for (const k of ['sol_pq_n', 'sol_pq_abiertas', 'sol_pq_dia', 'sol_pq_max_neg', 'sol_pz', 'sol_pz_h', 'sol_pz_vale_h', 'apartado_h']) await q(`delete from platform_config where key = $1`, [k]);

    parte('1. La medida se normaliza (lib/oficios-texto.ts)');
    for (const [x, y] of [['P225/65R17', '225/65R17'], ['225 65 17', '225/65R17'], ['225/65r17', '225/65R17'], [' 205/55 R16 ', '205/55R16'], ['', null], [null, null], [undefined, null], ['LT245/75R16', false], ['225/65', false], ['abc', false], [225, false], ['2255/65R17', false]])
      ok(OT.normalizarMedida(x) === y, `«${x}» → ${y}`);
    ok(OT.cantidadEntrada('4') === 4 && OT.cantidadEntrada(4.5) === 4 && Number.isNaN(OT.cantidadEntrada(NaN)) && OT.cantidadEntrada(undefined) === 1, 'la cantidad: Number() y Math.trunc; sin cantidad, 1');

    // Los negocios de la prueba: abiertos todo el día, Pro, activos en Hazleton, sin pausa de cotizaciones, para carros Toyota.
    for (const b of [NEG, P1, P2, P3]) {
      await q(`delete from business_hours where business_id = $1 and module = ''`, [b]);
      await q(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["00:00","24:00"]]'::jsonb from generate_series(0, 6) d`, [b]);
      await q(`update special_hours set status = 'removed' where business_id = $1 and status = 'active'`, [b]).catch(() => undefined);
      await q(`update businesses set status = 'active', city_id = 'hzl', temp_closed_until = null, closed_on = null, modules_off = '{}'::jsonb, modules_on = array(select distinct unnest(modules_on || array['svc', 'citas'])),
                 category_attrs = coalesce(category_attrs, '{}'::jsonb) - 'veh' - 'mk' where id = $1`, [b]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
    }
    await q(`update request_targets set notified_at = notified_at - interval '2 days' where business_id = any($1::text[]) and notified_at > now() - interval '1 day'`, [[NEG, P1, P2, P3]]);
    await q(`insert into booking_policies (business_id, auto_approve, deposit_cents, deposit_big_over_cents, deposit_big_cents, deposit_kinds, deposit_min_price_cents) values ($1, true, 1000, 9900, 5000, '{}', null)
               on conflict (business_id) do update set auto_approve = true, deposit_cents = 1000, deposit_big_over_cents = 9900, deposit_big_cents = 5000, deposit_kinds = '{}', deposit_min_price_cents = null`, [NEG]);
    await q(`insert into business_members (business_id, kind, display_name, status, show_on_page, takes_bookings) values ($1, 'staff', 'Prueba Medida', 'active', true, true)`, [NEG]);
    const usuario = async (nombre) => {
      const t = await tel.telNuevo((x, p) => v1(x, p));
      await q(`delete from otp_codes where phone = $1`, [t]);
      return (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id::text as id`, [t, nombre])).id;
    };
    const ana = await usuario('Ana'), beto = await usuario('Beto'), actor = await usuario('Taller');
    const carro = async (u, def, size) => (await v1(`insert into user_vehicles (user_id, year, make, model, size, is_default, tire_size) values ($1::uuid, 2018, 'toyota', 'Corolla', 'c', $2, $3) returning id::text as id`, [u, def, size])).id;
    const anaV = await carro(ana, true, null), anaOtro = await carro(ana, false, '195/65R15'), betoV = await carro(beto, true, '215/60R16');
    const bi = (es) => JSON.stringify({ es, en: es });
    const svc = async (b, nombre, k, cents, a, sub = null) => (await v1(
      `insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, svc_opts, subcategory_id, sell, status) values ($1, 'svc', $2::jsonb, $3, $4, 45, $5::jsonb, '[]'::jsonb, $6, true, 'live') returning id::text as id`,
      [b, bi(nombre), cents, k, JSON.stringify(a), sub])).id;
    const gomaId = await svc(NEG, 'Prueba montaje por llanta', 'goma', 2500, {});
    const sensorId = await svc(NEG, 'Prueba sensor', 'fijo', 4000, { per: 'sensor' });
    const fijoId = await svc(NEG, 'Prueba aceite', 'fijo', 3000, {});
    const pmId = await svc(NEG, 'Prueba llantas nuevas instaladas', 'goma', 2500, { pm: true }, 'NEG-AUTO-13');
    const pm1 = await svc(P1, 'Prueba llantas nuevas', 'goma', 9000, { pm: true }, 'NEG-AUTO-13');
    await svc(P2, 'Prueba montaje sin pm', 'goma', 2500, {}, 'NEG-AUTO-13');
    await svc(P3, 'Prueba pm de otra subcategoría', 'goma', 2500, { pm: true }, 'NEG-AUTO-37');

    let m = 420; const DIA = 3;
    const pedir = (id, n, extra = {}) => ({ svc: id, opts: {}, adds: [], z: null, w: null, n, ...extra });
    const enviar = async (u, id, n, extra = {}) => { const clave = UUID(); const r = await V.enviarVisita(u, NEG, { ...pedir(id, n), i: DIA, m, clave, pm: 'pm_prueba_123', ...extra }, 'pruebas'); if (r.ok) m += 90; return { r, clave }; };
    const cita = async (numero) => v1(`select o.id::text, o.total_cents as total, o.deposit_cents as dep, o.details as det from operations o where o.number = $1`, [numero]);
    const lineas = async (op) => (await q(`select qty, unit_price_cents as unit, line_total_cents as tot from operation_lines where operation_id = $1::bigint order by id`, [op])).rows;
    const llanta = async (id) => (await v1(`select tire_size as t from user_vehicles where id = $1::uuid`, [id])).t;

    parte('2. La cita: 4 × $25 = $100, la cantidad y la medida');
    const h4 = await V.horasVisita(NEG, pedir(gomaId, 4), DIA, 'c');
    ok(h4?.cents === 10000, `cuatro llantas de $25 en la pantalla: $100 (${h4?.cents})`);
    const e4 = await enviar(ana, gomaId, 4, { medida: 'P225/65R17' });
    const c4 = e4.r.ok ? await cita(e4.r.numero) : null;
    ok(c4?.total === 10000, `enviarVisita cobra $100 (${e4.r.ok ? c4?.total : e4.r.msg.es})`);
    ok(c4?.dep === 5000 && retenciones.at(-1)?.centavos === 5000, `el depósito sale de $100, no de una llanta ($50: ${c4?.dep})`);
    const L4 = c4 ? await lineas(c4.id) : [];
    ok(L4[0]?.qty === 4 && L4[0]?.unit === 2500 && L4[0]?.tot === 10000, 'la línea: qty 4, $25 cada una, $100');
    ok(c4?.det?.n === 4 && c4?.det?.u === 'goma' && c4?.det?.medida === '225/65R17', `la cita guarda 4 llantas y la medida normalizada (${c4?.det?.medida})`);
    ok(OT.cantidadTexto(OT.cantidadMedidaDe(c4?.det), true) === '4 llantas · 225/65R17' && OT.cantidadTexto(OT.cantidadMedidaDe(c4?.det), false) === '4 tires · 225/65R17', 'panel, cliente y admin leen «4 llantas · 225/65R17»');
    ok(await llanta(anaV) === '225/65R17', 'la medida queda en SU vehículo (el de la cita)');
    ok(await llanta(anaOtro) === '195/65R15' && await llanta(betoV) === '215/60R16', 'ni su otro carro ni el vehículo de otra persona cambian');
    const e1 = await enviar(ana, gomaId, 1), c1 = e1.r.ok ? await cita(e1.r.numero) : null;
    ok(c1?.total === 2500 && c1?.dep === 1000 && c1?.det && !('medida' in c1.det), `una llanta y «No la sé»: $25, depósito de $10, sin medida (${e1.r.ok ? '' : e1.r.msg.es})`);
    ok(await llanta(anaV) === '225/65R17', '«No la sé» no borra la medida guardada');
    const eMal = await enviar(ana, gomaId, 4, { medida: 'grande' });
    ok(!eMal.r.ok && /medida/.test(eMal.r.msg.es), `una medida que no es medida se rechaza (${eMal.r.ok ? 'ENTRÓ' : eMal.r.msg.es})`);
    const eS = await enviar(ana, sensorId, 2, { medida: '205/55R16' }), cS = eS.r.ok ? await cita(eS.r.numero) : null;
    ok(cS?.det && !('medida' in cS.det) && await llanta(anaV) === '225/65R17', 'en un servicio que no es por llanta la medida no se guarda');
    for (const [n, esperado, que] of [['4', 10000, "'4' (texto) → 4"]]) {
      const h = await V.horasVisita(NEG, pedir(gomaId, n), DIA, 'c'), e = await enviar(ana, gomaId, n), ce = e.r.ok ? await cita(e.r.numero) : null;
      ok(h?.cents === esperado && ce?.total === esperado && ce?.det?.n === 4, `n = ${que}: la pantalla y el envío cobran 4 llantas (${h?.cents}, ${e.r.ok ? ce?.total : e.r.msg.es})`);
    }
    for (const [n, que] of [[NaN, 'NaN'], [0, '0'], [7, '7 (tope 6)'], [4.5, '4.5 (H-1a: una cantidad que no es entera no vale)'], ['siete', "'siete'"], [{}, 'un objeto']]) {
      const h = await V.horasVisita(NEG, pedir(gomaId, n), DIA, 'c'), e = await enviar(ana, gomaId, n);
      ok(h === null && !e.r.ok && !(await v1(`select count(*)::int as n from operations where client_key = $1`, [e.clave])).n, `n = ${que}: ni horas ni cita${e.r.ok ? '' : ` («${e.r.msg.es}»)`}`);
    }
    const hF = await V.horasVisita(NEG, pedir(fijoId, 2), DIA, 'c'), eF = await enviar(ana, fijoId, 2);
    ok(hF === null && !eF.r.ok, 'n = 2 en un servicio sin unidad: no calcula ni envía');
    if (c4) {
      ok(await niega(`update operations set details = details || '{"n": 7}'::jsonb where id = $1::bigint`, [c4.id]) === '23514', 'la base niega una cita con n = 7');
      ok(await niega(`update operations set details = details || '{"n": 2.5}'::jsonb where id = $1::bigint`, [c4.id]) === '23514', 'la base niega n = 2.5');
      ok(await niega(`update operations set details = details || '{"medida": "LT245/75R16"}'::jsonb where id = $1::bigint`, [c4.id]) === '23514', 'la base niega una medida con otra forma');
    }

    parte('3. «Precio según la medida»: se pregunta el precio primero');
    ok((await V.horasVisita(NEG, pedir(pmId, 4), DIA, 'c')) === null, 'sin pre-estimado, un servicio pm no da horas');
    const ePm = await enviar(ana, pmId, 4);
    ok(!ePm.r.ok && /Pregunta el precio primero/.test(ePm.r.msg.es), `sin pre-estimado no se envía (${ePm.r.ok ? 'ENTRÓ' : ePm.r.msg.es})`);
    ok((await V.horasVisita(NEG, pedir(pmId, 4), DIA, 'c', true))?.cents === 10000, 'con pre-estimado, sí da horas');
    const ePre = await enviar(ana, pmId, 4, { pre: 'P-999' });
    ok(ePre.r.ok, `con un pre-estimado del mismo servicio, se reserva (${ePre.r.ok ? ePre.r.numero : ePre.r.msg.es})`);
    const ePreMal = await enviar(ana, pmId, 4, { pre: 'P-111' });
    ok(!ePreMal.r.ok, 'con un pre-estimado que usarPre no confirma, no');

    parte('4. «Preguntar precio» de llantas');
    const cands = (await S.candidatosPz(ana, NEG, pmId)).map((x) => x.id);
    ok(cands[0] === NEG && cands.includes(P1), `la ficha primero y el Pro con un servicio pm de la misma subcategoría (${cands.join(', ')})`);
    ok(!cands.includes(P2) && !cands.includes(P3), 'sin servicio pm, o con uno de otra subcategoría, no es candidato');
    ok((await S.candidatosPz(ana, NEG, gomaId)).length === 0, 'un servicio sin pm (ni de piezas) no pregunta precio');
    const base = { negocio: NEG, svc: pmId, negocios: [P1], pieza: 'lo que sea', medida: '225 65 17', n: 4, pref: 'nueva', nota: '' };
    const malo = async (extra, re, que) => { const r = await S.pedirPz(ana, { ...base, clave: UUID(), ...extra }); ok(!r.ok && re.test(r.msg.es), `${que} (${r.ok ? 'ENTRÓ' : r.msg.es})`); };
    await malo({ medida: '' }, /medida/, 'sin medida se niega');
    await malo({ medida: 'grande' }, /medida/, 'una medida que no es medida se niega');
    await malo({ n: 7 }, /de 1 a 6/, '7 llantas se niegan');
    await malo({ n: 0 }, /de 1 a 6/, '0 llantas se niegan');
    await malo({ pref: 'regalada' }, /nuevas, usadas/, 'una preferencia fuera de la lista se niega');
    const rZ = await S.pedirPz(ana, { ...base, n: '4', clave: UUID() });
    ok(rZ.ok, `se pregunta con la medida, 4 llantas y nuevas (${rZ.ok ? rZ.numero : rZ.msg.es})`);
    const Z = rZ.ok ? rZ.numero : '';
    const sol = await v1(`select form, mode from service_requests where number = $1`, [Z]);
    ok(sol?.mode === 'pz' && sol.form.pieza === 'Llanta 225/65R17' && sol.form.medida === '225/65R17' && sol.form.n === 4 && sol.form.pref === 'nueva' && sol.form.parte === null && sol.form.lado === null,
      `la pieza la escribe el servidor y la forma queda normalizada (${sol?.form?.pieza}, n ${sol?.form?.n})`);
    const vis = Z ? await S.solicitudVista(ana, Z) : null;
    ok(JSON.stringify(vis?.form?.llanta) === JSON.stringify({ medida: '225/65R17', n: 4, pref: 'nueva' }), 'la persona ve la medida, cuántas y la preferencia');
    ok((await S.responderSolicitud(P1, Z, actor, { que: 'ten', pz: { precio: 12000, cond: 'nueva', gar: 365 } })).ok, 'el negocio responde $120 por llanta');
    const op = await AP.opcionesPieza(ana, Z, P1);
    ok(op?.precio === 12000 && op?.n === 4 && op?.total === 48000 && op?.pieza === 'Llanta 225/65R17', `«Apartar con este»: $120 por llanta × 4 = $480 (${op?.total})`);
    const dia1 = op?.dias.find((x) => x.horas.length);
    if (!dia1) throw new Error('sin horas para pasar: revisa el horario de prueba');
    const ap = await AP.apartarPieza(ana, { numero: Z, negocio: P1, dia: dia1.f, hora: dia1.horas[0], clave: UUID(), precio: 1, n: 1, qty: 1, total: 1 }, 'pruebas');
    ok(ap.ok, `se aparta (${ap.ok ? ap.numero : ap.msg.es})`);
    const A1 = ap.ok ? await v1(`select o.total_cents as total, (select json_agg(json_build_object('q', l.qty, 'u', l.unit_price_cents, 't', l.line_total_cents)) from operation_lines l where l.operation_id = o.id) as l from operations o where o.number = $1`, [ap.numero]) : null;
    ok(A1?.total === 48000 && A1?.l?.length === 1 && A1.l[0].q === 4 && A1.l[0].u === 12000 && A1.l[0].t === 48000,
      `la línea toma la cantidad de la solicitud y el precio de la respuesta, aunque el cliente mande otros (${JSON.stringify(A1)})`);
    // Otra medida es otra pregunta (la abierta va por pieza); la misma medida devuelve la que sigue abierta.
    const rZ2 = await S.pedirPz(ana, { ...base, medida: '205/55R16', n: 2, pref: 'cualquiera', clave: UUID() });
    const rZ3 = await S.pedirPz(ana, { ...base, medida: '205/55r16', n: 2, pref: 'usada', clave: UUID() });
    ok(rZ2.ok && rZ3.ok && rZ2.numero === rZ3.numero && rZ2.numero !== Z, 'la misma medida, mientras sigue abierta, es la misma pregunta');
    // Un servicio que deja de ser pm entre mirar y mandar.
    await q(`update items set svc_attrs = svc_attrs - 'pm' where id = $1::bigint`, [pmId]);
    const rCambio = await S.pedirPz(ana, { ...base, medida: '185/60R15', clave: UUID() });
    ok(!rCambio.ok, `si el servicio ya no es de precio según la medida, no se pregunta como llanta (${rCambio.ok ? 'ENTRÓ' : rCambio.msg.es})`);
    void pm1;
  } catch (e) {
    fallas++; console.log(`  ✗ ${e.stack || e.message}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
  console.log(`\n${checks} comprobaciones. ${fallas ? `${fallas} FALLAN` : 'Todo bien.'}`);
  process.exit(fallas ? 1 : 0);
})();
