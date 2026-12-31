// 21 dic (mandato D de Auto, D-1 Base) · El SERVIDOR real (apps/web/lib/vehiculos.ts, oficios-publico.ts y visitas.ts; la purga y el archivo de
// lib/datos/), cargado con pruebas/lib/ts-servidor.cjs, todo en UNA transacción que se deshace al final. Reglas 1-4 y 12 de docs/diseno/plan/auto-d.md:
//   1. Agregar, editar (la MISMA validación), casa rodante y tráiler, el tope de 10, y un id de otra persona = «no existe» (mio, editar, quitar,
//      elegir, millaje).
//   2. Quitar no borra (removed_at), otro pasa a predeterminado y sus recordatorios se apagan; una cuenta con 8 + 6 vehículos y dos predeterminados
//      (lo que deja una fusión) los ve todos y queda con uno solo.
//   3. El millaje: la persona solo en lo suyo; el taller solo con SU cita confirmada, el del vehículo solo sube y una lectura por cita.
//   4. La cita guarda operations.vehicle_id del vehículo de la persona (enviarVisita); el relleno enlaza solo vehículos de la misma persona y no
//      toca updated_at.
//   5. Borrado de cuenta (purgarCuenta real) y «Descargar mis datos» (datosDeCuenta y armarZip reales) con el odómetro, «Lo hice yo» y los
//      recordatorios.
// Uso: PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/veh-base.cjs
const path = require('path');
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const tel = require('../lib/telefono-libre.cjs');
const { leerZip } = require('../lib/zip.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);
const UUID = () => require('crypto').randomUUID();

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  let sp = 0;
  const conSp = async (f) => { const n = `vb_${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p));
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const niega = async (t, p) => { try { await q(t, p); return null; } catch (e) { return e.code || 'error'; } };
  // La conexión de enviarVisita: su begin / commit / rollback son un savepoint dentro de la transacción de la prueba.
  const conexion = async () => {
    let abierto = null;
    return {
      async query(t, p) {
        if (t === 'begin') { abierto = `vbv_${++sp}`; await C.query(`savepoint ${abierto}`); return { rows: [], rowCount: 0 }; }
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
  const LUGAR = { lugarDe: async () => ({ ok: false, msg: { es: '-', en: '-' } }), lugarMio: async () => null, lugarCita: async () => null, entradaLugar: () => null };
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
    './solicitudes': { ligarCita: async () => undefined, visitaDeCot: async () => null, usarPre: async (_c, _u, num) => (num === 'P-999' ? { num, lo: 9000, hi: 11000, fotos: [], visita: null, nota: '', lugar: null } : null) },
    './db': B, './cobros': COB, './citas': CIT, './oficios-publico': OP, './pagos/pasarela': PAS, './pagos/verificacion': VER, './catalogo-sub': CS, './lugar-auto': LUGAR, './oficios-texto': OT,
  });
  const VH = cargar('apps/web/lib/vehiculos.ts', { './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './db': B, './catalogo-auto-comun': comunSub, './autos-comun': cargar('apps/web/lib/autos-comun.ts') });
  const NEG = 'llantera-el-cibao';
  try {
    await C.query('begin');
    await q(`delete from business_hours where business_id = $1 and module = ''`, [NEG]);
    await q(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["00:00","24:00"]]'::jsonb from generate_series(0, 6) d`, [NEG]);
    await q(`update businesses set status = 'active', city_id = 'hzl', temp_closed_until = null, closed_on = null, modules_off = '{}'::jsonb, modules_on = array(select distinct unnest(modules_on || array['svc', 'citas'])),
               category_attrs = coalesce(category_attrs, '{}'::jsonb) - 'veh' - 'mk' where id = $1`, [NEG]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [NEG]);
    await q(`insert into booking_policies (business_id, auto_approve, deposit_cents) values ($1, true, 0) on conflict (business_id) do update set auto_approve = true, deposit_cents = 0, deposit_big_over_cents = null, deposit_big_cents = null, deposit_kinds = '{}', deposit_min_price_cents = null`, [NEG]);
    await q(`insert into business_members (business_id, kind, display_name, status, show_on_page, takes_bookings) values ($1, 'staff', 'Prueba Vehiculos', 'active', true, true)`, [NEG]);
    const usuario = async (nombre) => {
      const t = await tel.telNuevo((x, p) => v1(x, p));
      await q(`delete from otp_codes where phone = $1`, [t]);
      return (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id::text as id`, [t, nombre])).id;
    };
    const ana = await usuario('Ana'), beto = await usuario('Beto');
    const carro = { year: 2018, make: 'toyota', model: 'Corolla', size: 'c', mileage: 40000, placa: 'abc-1234' };
    // Todo corre en una transacción (now() es el mismo): cada vehículo nuevo con su hora real, como en la app (una transacción por acción).
    const agregarYa = VH.agregar; VH.agregar = async (u, p) => { const r = await agregarYa(u, p); if (r.ok) await q(`update user_vehicles set created_at = clock_timestamp() where id = $1::uuid`, [r.id]); return r; };
    const fila = async (id) => v1(`select user_id::text as u, model, size, veh_type as vt, mileage as mi, is_default as def, removed_at is not null as quitado from user_vehicles where id = $1::uuid`, [id]);

    parte('1. Agregar, editar con la misma validación, casa rodante y tráiler, y lo de otra persona');
    const a1 = await VH.agregar(ana, carro);
    ok(a1.ok, `agregar un carro (${a1.ok ? '' : a1.msg.es})`);
    const odo0 = a1.ok ? await v1(`select count(*)::int as n, max(miles) as m, max(city_id) as c from vehicle_odometer where vehicle_id = $1::uuid and user_id = $2 and source = 'user'`, [a1.id, ana]) : null;
    ok(odo0?.n === 1 && odo0.m === 40000 && odo0.c === 'hzl', 'con millaje, su primera lectura del odómetro (con la ciudad de la persona)');
    for (const [p, msg] of [[{ ...carro, size: 'x' }, 'tipo'], [{ ...carro, year: 1800 }, 'año'], [{ ...carro, make: 'nomarca' }, 'marca'], [{ ...carro, vin: '123' }, 'VIN']]) {
      const ra = await VH.agregar(ana, p), re = a1.ok ? await VH.editar(ana, a1.id, p) : null;
      ok(!ra.ok && re && !re.ok && ra.msg.es === re.msg.es, `agregar y editar rechazan igual (${msg}: «${ra.ok ? 'ENTRÓ' : ra.msg.es}» / «${re?.ok ? 'ENTRÓ' : re?.msg.es}»)`);
    }
    const r1 = await VH.agregar(ana, { ...carro, model: 'Winnebago', size: 'r', mileage: null }), t1 = await VH.agregar(ana, { ...carro, model: 'Remolque', size: 't', mileage: null });
    const fr = r1.ok ? await fila(r1.id) : null, ft = t1.ok ? await fila(t1.id) : null;
    ok(fr?.size === 'r' && fr.vt === 'r' && ft?.size === 't' && ft.vt === 't', `casa rodante (r) y tráiler (t) se guardan (${fr?.size}/${fr?.vt}, ${ft?.size}/${ft?.vt})`);
    ok(comunSub.VEH_COMPAT.rodante.join() === 'r,t', 'la compatibilidad «rodante» del panel da r y t');
    const e1 = a1.ok ? await VH.editar(ana, a1.id, { ...carro, model: 'Camry', mileage: 41000 }) : null;
    const fe = a1.ok ? await fila(a1.id) : null;
    ok(e1?.ok && fe?.model === 'Camry' && fe.mi === 41000, `editar cambia el modelo y el millaje (${fe?.model}, ${fe?.mi})`);
    ok((await v1(`select count(*)::int as n from vehicle_odometer where vehicle_id = $1::uuid`, [a1.id])).n === 2, 'el millaje editado deja su lectura en el odómetro');
    const bV = await VH.agregar(beto, carro);
    ok(bV.ok, 'Beto agrega su carro');
    const ajenoMio = await VH.mio(ana, bV.id), ajenoEd = await VH.editar(ana, bV.id, { ...carro, model: 'Robado' }), ajenoQ = await VH.quitar(ana, bV.id), ajenoEl = await VH.elegir(ana, bV.id);
    const ajenoMi = await VH.registrarMillaje(null, { userId: ana, vehiculo: bV.id }, 99999, 'user');
    const fb = await fila(bV.id);
    ok(ajenoMio === null && !ajenoEd.ok && !ajenoQ && !ajenoEl && !ajenoMi && fb.model === 'Corolla' && !fb.quitado && fb.def && fb.mi === 40000,
      'el vehículo de otra persona «no existe»: ni se ve, ni se edita, ni se quita, ni se elige, ni recibe millaje');
    ok(!(await VH.mios(ana)).some((v) => v.id === bV.id) && (await VH.mios(beto)).length === 1, 'mios de Ana no trae el de Beto');
    ok((await VH.mio(ana, 'no-es-un-id')) === null && !(await VH.quitar(ana, "'; drop table users; --")), 'un id que no es uuid = no existe');

    parte('2. Quitar, el predeterminado y el tope');
    let L = await VH.mios(ana);
    ok(L.length === 3 && L.filter((v) => v.def).length === 1 && L[0].id === t1.id, `tres vehículos, uno predeterminado (el último agregado) primero (${L.length})`);
    const rec = await v1(`insert into vehicle_reminders (user_id, vehicle_id, city_id, kind, title, due_on, every_months) values ($1, $2::uuid, 'hzl', 'aceite', '{"es":"Cambio de aceite","en":"Oil change"}', current_date + 30, 6) returning id::text as id`, [ana, t1.id]);
    ok(await VH.quitar(ana, t1.id), 'quitar el predeterminado');
    const ft2 = await fila(t1.id), rr = await v1(`select status from vehicle_reminders where id = $1::uuid`, [rec.id]);
    L = await VH.mios(ana);
    ok(ft2.quitado && !ft2.def && ft2.u === ana, 'no se borra: queda con removed_at (y deja de ser predeterminado)');
    ok(rr.status === 'apagado', `sus recordatorios se apagan (${rr.status})`);
    ok(L.length === 2 && L.filter((v) => v.def).length === 1 && L[0].id === r1.id, 'otro pasa a ser el predeterminado (el más reciente)');
    ok(!(await VH.quitar(ana, t1.id)), 'quitarlo otra vez no hace nada');
    for (let i = 0; i < 8; i++) await VH.agregar(ana, { ...carro, model: `Carro ${i}`, mileage: null });
    const once = await VH.agregar(ana, { ...carro, model: 'Once' });
    ok(!once.ok && /10 vehículos/.test(once.msg.es) && (await VH.mios(ana)).length === 10, `el tope de 10 al agregar (${once.ok ? 'ENTRÓ' : once.msg.es})`);
    // Lo que deja una fusión: 8 + 6 vehículos, dos predeterminados (fusionar.ts mueve user_vehicles entero).
    const X = await usuario('Xavi'), Y = await usuario('Yoli');
    for (let i = 0; i < 8; i++) await VH.agregar(X, { ...carro, model: `X ${i}`, mileage: null });
    for (let i = 0; i < 6; i++) await VH.agregar(Y, { ...carro, model: `Y ${i}`, mileage: null });
    await q(`update user_vehicles set user_id = $2 where user_id = $1`, [Y, X]);
    ok((await v1(`select count(*) filter (where is_default)::int as d from user_vehicles where user_id = $1 and removed_at is null`, [X])).d === 2, 'tras la fusión: 14 vehículos y dos predeterminados en la base');
    const LX = await VH.mios(X);
    ok(LX.length === 14 && LX.filter((v) => v.def).length === 1 && LX[0].model === 'Y 5', `mios los ve todos (${LX.length}) y deja uno solo predeterminado, el más reciente (${LX[0]?.model})`);
    ok((await v1(`select count(*) filter (where is_default)::int as d from user_vehicles where user_id = $1 and removed_at is null`, [X])).d === 1, 'y la base queda con uno solo');
    ok(await VH.quitar(X, LX[0].id) && (await VH.mios(X)).filter((v) => v.def).length === 1 && (await VH.mios(X)).length === 13, 'quitar en la cuenta fusionada deja 13 y un predeterminado');

    parte('3. La cita guarda SU vehículo y el millaje del taller');
    const fijoId = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, svc_opts, sell, status) values ($1, 'svc', '{"es":"Prueba aceite","en":"Oil test"}'::jsonb, 3000, 'fijo', 45, '{}'::jsonb, '[]'::jsonb, true, 'live') returning id::text as id`, [NEG])).id;
    const def = (await VH.mios(ana)).find((v) => v.def);
    const env = await V.enviarVisita(ana, NEG, { svc: fijoId, opts: {}, adds: [], z: null, w: null, n: 1, i: 3, m: 600, clave: UUID(), pm: null }, 'pruebas');
    const op = env.ok ? await v1(`select id::text, number, status, vehicle_id::text as veh, details->'veh'->>'id' as dv, updated_at::text as up from operations where number = $1`, [env.numero]) : null;
    ok(env.ok && op?.veh === def.id && op.dv === def.id, `enviarVisita guarda operations.vehicle_id = el predeterminado de la persona (${env.ok ? op?.veh : env.msg.es})`);
    ok(op?.status === 'confirmed', `la cita queda confirmada (${op?.status})`);
    if (op) {
      await q(`update user_vehicles set mileage = 50000 where id = $1::uuid`, [def.id]);
      ok(await VH.registrarMillaje(C, { negocio: 'taller-hermanos-pena', opNum: op.number }, 90000, 'taller'), 'otro negocio con ese número: la función no dice nada');
      ok((await v1(`select count(*)::int as n from vehicle_odometer where operation_id = $1::bigint`, [op.id])).n === 0, 'y no entra ninguna lectura (no es su cita)');
      ok(await VH.registrarMillaje(C, { negocio: NEG, opNum: op.number }, 52000, 'taller'), 'el taller de la cita registra el millaje de entrada');
      const o1 = await v1(`select count(*)::int as n, max(miles) as m, max(user_id::text) as u from vehicle_odometer where operation_id = $1::bigint and source = 'taller'`, [op.id]);
      ok(o1.n === 1 && o1.m === 52000 && o1.u === ana && (await fila(def.id)).mi === 52000, 'la lectura queda en el odómetro de la persona y el millaje del vehículo sube');
      await VH.registrarMillaje(C, { negocio: NEG, opNum: op.number }, 60000, 'taller');
      ok((await v1(`select count(*)::int as n from vehicle_odometer where operation_id = $1::bigint`, [op.id])).n === 1 && (await fila(def.id)).mi === 52000, 'una lectura por cita y fuente (la segunda no entra)');
      ok(await VH.registrarMillaje(null, { userId: ana, vehiculo: def.id }, 51000, 'user') && (await fila(def.id)).mi === 52000, 'una lectura menor queda en el odómetro y no pisa el vehículo');
      await q(`update operations set status = 'cancelled' where id = $1::bigint`, [op.id]);
      await q(`delete from vehicle_odometer where operation_id = $1::bigint`, [op.id]);
      await VH.registrarMillaje(C, { negocio: NEG, opNum: op.number }, 70000, 'taller');
      ok((await v1(`select count(*)::int as n from vehicle_odometer where operation_id = $1::bigint`, [op.id])).n === 0, 'con la cita que ya no está confirmada, el taller no registra');
      // El relleno: una cita de antes (sin vehicle_id) con details.veh suyo se enlaza; una con el vehículo de otra persona o un id roto, no; updated_at no cambia.
      await q(`update relleno_progreso set desde = 0, hecho_at = null where tarea = 'operations_vehicle_id'`);
      await q(`update operations set vehicle_id = null, updated_at = now() - interval '3 days' where id = $1::bigint`, [op.id]);
      const ajena = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test)
          values ($1, 'appointment', 'hzl', $2, $3, 'done', now(), $4::jsonb, 0, 0, 'local', gen_random_uuid(), true) returning id::text as id`, [`C-9${Date.now() % 1e8}`, NEG, ana, JSON.stringify({ veh: { id: bV.id } })])).id;
      const rota = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test)
          values ($1, 'appointment', 'hzl', $2, $3, 'done', now(), '{"veh":{"id":"------------------------------------"}}'::jsonb, 0, 0, 'local', gen_random_uuid(), true) returning id::text as id`, [`C-8${Date.now() % 1e8}`, NEG, ana])).id;
      const antes = await v1(`select updated_at::text as up from operations where id = $1::bigint`, [op.id]);
      let n = 0, vueltas = 0;
      while (vueltas++ < 5000 && !(await v1(`select hecho_at is not null as h from relleno_progreso where tarea = 'operations_vehicle_id'`)).h) n += await VH.rellenarVehiculoCitas(5000);
      const d = await v1(`select (select vehicle_id::text from operations where id = $1::bigint) as mia, (select updated_at::text from operations where id = $1::bigint) as up,
          (select vehicle_id from operations where id = $2::bigint) as ajena, (select vehicle_id from operations where id = $3::bigint) as rota`, [op.id, ajena, rota]);
      ok(d.mia === def.id && d.up === antes.up, `el relleno enlaza la cita con su vehículo sin tocar updated_at (${n} enlazadas en ${vueltas} vueltas)`);
      ok(d.ajena === null && d.rota === null, 'no enlaza el vehículo de otra persona ni un id roto (y la tanda no se cae)');
      ok((await VH.rellenarVehiculoCitas()) === 0, 'terminado, se apaga solo');
    }

    parte('4. Borrado de cuenta y «Descargar mis datos»');
    const svc = await v1(`insert into vehicle_services (user_id, vehicle_id, city_id, done_on, miles, what, note) values ($1, $2::uuid, 'hzl', current_date, 52500, '{"es":"Cambio de aceite","en":"Oil change"}', 'Lo hice en casa') returning id::text as id`, [ana, def.id]);
    const rec2 = await v1(`insert into vehicle_reminders (user_id, vehicle_id, city_id, kind, title, due_on, due_miles, every_months, every_miles) values ($1, $2::uuid, 'hzl', 'propio', '{"es":"Cambiar frenos","en":"Change brakes"}', current_date + 60, 60000, 6, 5000) returning id::text as id`, [ana, def.id]);
    const cli = { query: (t, p) => q(t, p) };
    let sp2 = 0;
    const baseP = { db: () => cli, tx: async (fn) => { const s = `vp${++sp2}`; await C.query(`savepoint ${s}`); try { const r = await fn(cli); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } } };
    const mapaTs = cargar('apps/web/lib/datos/mapa.ts', { '../db': baseP, '../../../../packages/db/mapa-de-datos.json': require('../../packages/db/mapa-de-datos.json') });
    const X9 = cargar('apps/web/lib/datos/exportar.ts', { '../salud-espera': { TABLA_ESPERA: 'health_waits' }, '../salud-fila': { TABLA_FILA: 'health_queue' }, '../reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), '../fotos-decision': cargar('apps/web/lib/fotos-decision.ts'), '../solicitud-cerrada': cargar('apps/web/lib/solicitud-cerrada.ts', { './fotos-privadas': { DESTINO_VIVO: 'true' } }), '../operacion-delicada': cargar('apps/web/lib/operacion-delicada.ts'), '../db': baseP, './mapa': mapaTs, '../csv': cargar('apps/web/lib/csv.ts'), '../pases/zip': cargar('apps/web/lib/pases/zip.ts'), '../ninos-privado': { privadoDe: async () => [] } });
    const zip = leerZip((await X9.armarZip(await X9.datosDeCuenta(ana, C), false, C)).zip);
    const J = (k) => { const f = Object.keys(zip).find((x) => x.endsWith(`${k}.json`) && !x.includes('/')); return f ? JSON.parse(zip[f].toString('utf8')) : null; };
    const zo = J('vehiculos_millaje'), zs = J('vehiculos_servicios_propios'), zr = J('vehiculos_recordatorios');
    ok(Array.isArray(zo) && zo.length >= 3 && Array.isArray(zs) && zs[0]?.note === 'Lo hice en casa' && Array.isArray(zr) && zr.some((r) => r.id === rec2.id),
      `el archivo trae el odómetro (${zo?.length}), «Lo hice yo» con su nota y los recordatorios (${zr?.length}) [${Object.keys(zip).filter((k) => k.startsWith('vehiculos')).join(', ')}]`);
    const medios = { mediosListos: () => true, guardarObjeto: async () => undefined, existeObjeto: async () => false, leerObjeto: async () => { throw new Error('almacenamiento 404'); }, borrarObjeto: async () => undefined };
    const FV = cargar('apps/web/lib/fotos-variantes.ts', { './db': baseP, './medios': medios });
    const PG = cargar('apps/web/lib/datos/purgar.ts', { '../db': baseP, './mapa': mapaTs, '../mensajes-vecinos': { MENSAJES_DE: `select x.id from dm_messages x where x.sender_user_id = $1::uuid` },
      '../medios': medios, '../fotos-variantes': FV, '../fotos-privadas': cargar('apps/web/lib/fotos-privadas.ts', { './db': baseP, './medios': medios, './fotos-variantes': FV }) });
    await q(`update users set delete_at = now() - interval '1 minute', delete_reason = 'priv' where id = $1`, [ana]);
    const pr = await PG.purgarCuenta(ana);
    const des = await v1(`select (select count(*)::int from vehicle_odometer where user_id = $1 and removed_at is null) as odo, (select count(*)::int from vehicle_odometer where user_id = $1) as odo_t,
        (select what->>'es' || '|' || coalesce(note, 'null') || '|' || (removed_at is not null)::text from vehicle_services where id = $2::uuid) as s,
        (select title->>'es' || '|' || status || '|' || (removed_at is not null)::text from vehicle_reminders where id = $3::uuid) as r,
        (select count(*)::int from user_vehicles where user_id = $1 and (removed_at is null or plate is not null)) as veh`, [ana, svc.id, rec2.id]);
    ok(pr.ok, `purgarCuenta corre (${pr.ok ? 'ok' : JSON.stringify(pr).slice(0, 120)})`);
    ok(des.odo === 0 && des.odo_t >= 3, `el odómetro sale (removed_at en las ${des.odo_t} lecturas; nada se borra)`);
    ok(des.s === '—|null|true', `«Lo hice yo» se vacía (texto y nota) y sale (${des.s})`);
    ok(des.r === '—|apagado|true', `los recordatorios se vacían, se apagan y salen (${des.r})`);
    ok(des.veh === 0, 'y sus vehículos quedan vaciados (sin placa y quitados)');
  } catch (e) {
    fallas++; console.log(`  ✗ ${e.stack || e.message}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
  console.log(`\n${checks} comprobaciones. ${fallas ? `${fallas} FALLAN` : 'Todo bien.'}`);
  process.exit(fallas ? 1 : 0);
})();
