// 21 dic (mandato D de Auto, D-2) · Mis vehículos y el historial por vehículo: el SERVIDOR real (apps/web/lib/vehiculos.ts y vehiculos-retiros.ts),
// cargado con pruebas/lib/ts-servidor.cjs, todo en UNA transacción que se deshace al final. Reglas de docs/diseno/plan/auto-d.md:
//   1. Todo con el user_id de la sesión: el vehículo, el historial, «Lo hice yo» y lo pedido de otra persona = «no existe».
//   2. Quitar no borra y se lleva el historial de la vista (y el vehículo deja de existir para la persona).
//   3. «Lo hice yo» valida con una sola función: fecha (hoy o antes), millaje, texto limpio y con tope; tope de 300 por vehículo.
//   4/5. El historial: solo las citas con vehicle_id de ESE vehículo y de ESA persona, confirmadas o entregadas, por cursor (scheduled_at, id), con
//      millaje de entrada, garantía «vigente hasta», lo aprobado y lo rechazado del estimado vigente (no de una versión reemplazada).
//   12. Borrado de cuenta y «Descargar mis datos» con lo que anota «Lo hice yo» desde agregarServicio.
//   Retiros (cambio 12): por marca (su nombre), modelo y año; «otra marca» no cruza.
// Uso: PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/veh-mios.cjs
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
  const comunSub2 = cargar('apps/web/lib/catalogo-auto-comun.ts');
  const VH = cargar('apps/web/lib/vehiculos.ts', { './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './db': B, './catalogo-auto-comun': comunSub2, './autos-comun': cargar('apps/web/lib/autos-comun.ts') });
  const RT = cargar('apps/web/lib/vehiculos-retiros.ts', { './catalogo-auto-comun': comunSub2, './retiros': cargar('apps/web/lib/retiros.ts', { './db': B }), './vehiculos': {} });
  const NEG = 'llantera-el-cibao';
  try {
    await C.query('begin');
    const usuario = async (nombre) => {
      const t = await tel.telNuevo((x, p) => v1(x, p));
      await q(`delete from otp_codes where phone = $1`, [t]);
      return (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id::text as id`, [t, nombre])).id;
    };
    const ana = await usuario('Ana'), beto = await usuario('Beto');
    const carro = { year: 2018, make: 'toyota', model: 'Corolla', size: 'c', mileage: 40000, placa: 'abc1234', vin: null };
    const a1 = await VH.agregar(ana, carro), a2 = await VH.agregar(ana, { ...carro, make: 'chevy', model: 'Equinox', size: 's' }), b1 = await VH.agregar(beto, carro);
    ok(a1.ok && a2.ok && b1.ok, 'Ana tiene dos vehículos y Beto uno');
    // AUT-44 y AUT-47 · La medida de las gomas y el año del VIN: lo que no cuadra se dice; nunca se guarda a medias ni se descarta callado.
    const AC = cargar('apps/web/lib/autos-comun.ts'), vinDe = (letra) => [...'0123456789X'].map((d) => `2T1BURHE${d}${letra}C123456`).find((v) => AC.vinValido(v));
    const vJ = vinDe('J'), caro = await usuario('Caro'), va = (x) => VH.agregar(caro, { ...carro, vin: vJ, ...x });
    const mal = await va({ year: 2016 }), bien = await va({});
    ok(!mal.ok && /VIN/.test(mal.msg.es) && /2016/.test(mal.msg.en) && bien.ok, 'un VIN de 2018 en un 2016 se dice y no se guarda; en un 2018 se guarda');
    ok((await va({ year: 1975 })).ok && (await va({ year: 2019, size: 'r' })).ok, 'antes de 1981 el VIN no dice el año, y el de una casa rodante es del chasis: no se comparan');
    await q(`update user_vehicles set year = 2016 where id = $1::uuid`, [bien.id]);
    ok((await VH.editar(caro, bien.id, { ...carro, year: 2016, vin: vJ, mileage: 41000 })).ok && !(await VH.editar(caro, bien.id, { ...carro, year: 2015, vin: vJ })).ok, 'editar otra cosa de uno que ya estaba así se puede; cambiar el año, no');
    ok(!VH.validarVehiculo({ ...carro, tire: 'LT265/70R17' }).ok, 'una medida que no se puede leer se dice, no se descarta');
    const g = VH.validarVehiculo({ ...carro, tire: '225/65 r17' }), sin = VH.validarVehiculo({ ...carro, tire: '' });
    ok(g.ok && g.v.tire === '225/65R17' && sin.ok && sin.v.tire === null, 'la medida se guarda normalizada; vacía, sin medida');
    const a27 = new Date().getFullYear() + 1; ok(VH.validarVehiculo({ ...carro, year: a27 }).ok, 'el modelo del año que viene vale');
    ok(VH.validarVehiculo({ ...carro, year: 1975, vin: vJ }).ok === true, 'antes de 1981 el VIN no dice el año: no se compara');
    await q(`insert into trade_settings (business_id, warranty_months, warranty_miles) values ($1, 12, 12000) on conflict (business_id) do update set warranty_months = 12, warranty_miles = 12000`, [NEG]);
    let n = 0;
    const cita = async (u, veh, { status = 'done', dias = 10, total = 12000, detalle = null, hecha = 5 } = {}) => (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, done_at, details, subtotal_cents, total_cents, pay_mode, client_key, vehicle_id, is_test)
        values ($1, 'appointment', 'hzl', $2, $3, $4, $5, now() - make_interval(days => $6::int), case when $4 = 'done' then now() - make_interval(days => $9::int) end, $7::jsonb, $8, $8, 'local', gen_random_uuid(), $10::uuid, true) returning id::text as id, number`,
      [`C-7${String(Date.now() % 1e7)}${++n}`, NEG, u, status, detalle, dias, JSON.stringify({ svc: { es: `Servicio ${n}`, en: `Service ${n}` }, rubro: 'auto', veh: { id: veh, mi: 41000 } }), total, hecha, veh]));
    const lineas = async (op, version, status, L) => {
      const e = await v1(`insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents) values ($1::bigint, 'hzl', $2, $3, 9500, 600, 0, 0) returning id::text as id`, [op, version, status]);
      for (const [t, urg, dec, extra] of L) await q(`insert into estimate_lines (estimate_id, operation_id, urgency, title, why, parts_cents, labor_hours, is_extra, decision, decided_at) values ($1::bigint, $2::bigint, $3, $4::jsonb, '{"es":"Porque sí","en":"Because"}'::jsonb, 1000, 1, $5, $6, case when $6::text is not null then now() end)`,
        [e.id, op, urg, JSON.stringify({ es: t, en: t }), !!extra, dec]);
    };

    parte('1. Historial: solo ESE vehículo y ESA persona, con millaje, garantía y lo del estimado');
    const c1 = await cita(ana, a1.id, { dias: 3, hecha: 30 });
    const c2 = await cita(ana, a1.id, { status: 'confirmed', dias: 1, detalle: 'work' });
    const cx = await cita(ana, a1.id, { status: 'cancelled', dias: 2 });
    const ns = await cita(ana, a1.id, { status: 'done', dias: 4, detalle: 'noshow' });
    const otroVeh = await cita(ana, a2.id, { dias: 2 });
    const ajena = await cita(beto, a1.id, { dias: 2 }); // una fila rara: la cita es de Beto aunque diga el vehículo de Ana
    const vieja = await cita(ana, a1.id, { dias: 800, hecha: 790 });
    await lineas(c1.id, 1, 'superseded', [['Línea vieja', 'soon', 'no']]);
    await lineas(c1.id, 2, 'answered', [['Frenos delanteros', 'now', 'ok'], ['Amortiguadores', 'soon', 'no'], ['Alineación', 'later', null]]);
    await q(`insert into estimate_lines (estimate_id, operation_id, urgency, title, why, parts_cents, labor_hours, is_extra, decision, decided_at) select min(id), $1::bigint, 'soon', '{"es":"Extra: limpiaparabrisas","en":"Extra: wipers"}', '{"es":"Gastados","en":"Worn"}', 500, 0, true, 'ok', now() from estimates where operation_id = $1::bigint`, [c1.id]);
    ok(await VH.registrarMillaje(C, { negocio: NEG, opNum: c2.number }, 45500, 'taller'), 'el taller anota el millaje de entrada de su cita confirmada');
    const H = await VH.historial(ana, a1.id);
    const nums = (H?.filas ?? []).map((f) => f.numero);
    ok(H && nums.join() === [c2.number, c1.number, vieja.number].join(), `solo las citas confirmadas o entregadas de ese vehículo y de Ana, lo más nuevo primero (${nums.join()})`);
    ok(!nums.includes(cx.number) && !nums.includes(ns.number) && !nums.includes(otroVeh.number) && !nums.includes(ajena.number), 'ni la cancelada, ni la que no llegó, ni la de su otro vehículo, ni la de otra persona');
    const h1 = H?.filas.find((f) => f.numero === c1.number), h2 = H?.filas.find((f) => f.numero === c2.number), hv = H?.filas.find((f) => f.numero === vieja.number);
    ok(h2?.millas === 45500 && h2.st === 'ok' && h2.paso === 'work', `millaje de entrada del taller (${h2?.millas}) y en el taller (${h2?.paso})`);
    ok(h1?.millas === 41000, `sin lectura del taller, el millaje que dio al reservar (${h1?.millas})`);
    ok(h1?.garantia?.m === 12 && h1.garantia.mi === 12000 && h1.garantia.vigente === true && /^\d{4}-\d{2}-\d{2}$/.test(h1.garantia.hasta), `garantía de 12 meses vigente hasta ${h1?.garantia?.hasta}`);
    ok(hv?.garantia?.vigente === false, 'la de hace dos años ya venció');
    ok(h2?.garantia === null, 'una cita que no se ha entregado no tiene garantía todavía');
    ok(h1?.aprobado.map((l) => l.t.es).join('|') === 'Frenos delanteros|Extra: limpiaparabrisas', `lo aprobado del estimado vigente y sus extras (${h1?.aprobado.map((l) => l.t.es).join('|')})`);
    ok(h1?.pendiente.map((l) => `${l.t.es}:${l.urg}`).join('|') === 'Amortiguadores:soon', `lo rechazado como «Recomendado pendiente», con su título (${h1?.pendiente.map((l) => l.t.es).join('|')}); ni lo sin decidir ni la versión reemplazada`);
    ok(h1?.total === 12000 && h1.negocio && h1.svc.es.startsWith('Servicio'), 'con negocio, servicio y total');

    parte('2. Cursor (scheduled_at, id) y otra persona = no existe');
    for (let i = 0; i < 11; i++) await cita(ana, a1.id, { dias: 20 + i });
    const p1 = await VH.historial(ana, a1.id), p2 = p1?.sigue ? await VH.historial(ana, a1.id, p1.sigue) : null;
    const todos = [...(p1?.filas ?? []), ...(p2?.filas ?? [])].map((f) => f.numero);
    ok(p1?.filas.length === VH.HIST_POR_PAGINA && !!p1.sigue, `primera página de ${p1?.filas.length} con cursor`);
    ok(p2 && p2.filas.length === 4 && p2.sigue === null && new Set(todos).size === 14, `la segunda trae el resto sin repetir (${p2?.filas.length}; ${new Set(todos).size} en total)`);
    const fechas = todos.map((x) => [...(p1?.filas ?? []), ...(p2?.filas ?? [])].find((f) => f.numero === x).ymd);
    ok(fechas.every((d, i) => i === 0 || d <= fechas[i - 1]), 'en orden, lo más nuevo primero');
    ok((await VH.historial(ana, a1.id, "x' or 1=1 --"))?.filas.length === VH.HIST_POR_PAGINA, 'un cursor roto empieza desde el principio');
    ok((await VH.historial(beto, a1.id)) === null && (await VH.servicios(beto, a1.id)) === null && (await VH.solicitudesDe(beto, a1.id)) === null, 'Beto no ve el historial, «Lo hice yo» ni lo pedido del vehículo de Ana');
    ok((await VH.historial(ana, b1.id)) === null && (await VH.historial(ana, 'no-es-id')) === null, 'ni Ana el de Beto; un id roto = no existe');

    parte('3. «Lo hice yo»: una validación, texto limpio, tope, y lo de otra persona');
    const s1 = await VH.agregarServicio(ana, a1.id, { fecha: '2024-09-15', millas: 44000, que: '  Cambio\u0000 de   aceite\u202e ', nota: 'Lo hice en casa' });
    ok(s1.ok, `anota un servicio propio (${s1.ok ? '' : s1.msg.es})`);
    const fs1 = s1.ok ? await v1(`select what->>'es' as es, what->>'en' as en, note, miles, city_id from vehicle_services where id = $1::uuid`, [s1.id]) : null;
    ok(fs1?.es === 'Cambio de aceite' && fs1.en === 'Cambio de aceite' && fs1.miles === 44000 && fs1.city_id === 'hzl', `texto limpio (sin caracteres de control ni invisibles): «${fs1?.es}»`);
    for (const [p, m] of [[{ fecha: '2999-01-01', que: 'Aceite' }, 'fecha futura'], [{ fecha: '2024-02-30', que: 'Aceite' }, 'fecha que no existe'], [{ fecha: '2024-01-01', que: ' x ' }, 'sin texto'], [{ fecha: '2024-01-01', que: 'Aceite', millas: -5 }, 'millaje negativo']]) {
      const r = await VH.agregarServicio(ana, a1.id, p);
      ok(!r.ok, `rechaza ${m} (${r.ok ? 'ENTRÓ' : r.msg.es})`);
    }
    const largo = await VH.agregarServicio(ana, a1.id, { fecha: '2024-05-01', que: 'a'.repeat(500), nota: 'b'.repeat(900) });
    const fl = largo.ok ? await v1(`select char_length(what->>'es') as q, char_length(note) as n from vehicle_services where id = $1::uuid`, [largo.id]) : null;
    ok(fl?.q === 80 && fl.n === 300, `con tope: qué 80 y nota 300 (${fl?.q}/${fl?.n})`);
    const ajenoS = await VH.agregarServicio(beto, a1.id, { fecha: '2024-01-01', que: 'Intruso' });
    ok(!ajenoS.ok && (await v1(`select count(*)::int as n from vehicle_services where user_id = $1`, [beto])).n === 0, 'Beto no anota en el vehículo de Ana');
    ok(s1.ok && !(await VH.quitarServicio(beto, s1.id)) && (await v1(`select removed_at is null as vivo from vehicle_services where id = $1::uuid`, [s1.id])).vivo, 'ni quita lo que anotó Ana');
    for (let i = 0; i < 10; i++) await VH.agregarServicio(ana, a1.id, { fecha: `2023-0${(i % 9) + 1}-1${i % 9}`, que: `Servicio propio ${i}` });
    const sq1 = await VH.servicios(ana, a1.id), sq2 = sq1?.sigue ? await VH.servicios(ana, a1.id, sq1.sigue) : null;
    const ids = [...(sq1?.filas ?? []), ...(sq2?.filas ?? [])].map((x) => x.id);
    ok(sq1?.filas.length === 10 && sq2?.filas.length === 2 && new Set(ids).size === 12 && sq1.filas[0].id === s1.id, `por cursor (done_on, id): ${sq1?.filas.length} + ${sq2?.filas.length}, lo más nuevo primero`);
    ok(s1.ok && (await VH.quitarServicio(ana, s1.id)) && !(await VH.servicios(ana, a1.id)).filas.some((x) => x.id === s1.id) && (await v1(`select removed_at is not null as q from vehicle_services where id = $1::uuid`, [s1.id])).q, 'quitar no borra (removed_at) y sale de la lista');
    await q(`insert into vehicle_services (user_id, vehicle_id, city_id, done_on, what) select $1, $2::uuid, 'hzl', current_date - g, '{"es":"Relleno","en":"Relleno"}' from generate_series(1, 300) g`, [ana, a2.id]);
    const tope = await VH.agregarServicio(ana, a2.id, { fecha: '2024-01-01', que: 'Uno más' });
    ok(!tope.ok && /300/.test(tope.msg.es), `tope de 300 por vehículo (${tope.ok ? 'ENTRÓ' : tope.msg.es})`);

    parte('4. Lo que pidió para ese vehículo, millaje, quitar y retiros');
    await q(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, vehicle_id, form, respond_by) values ($1, 'pre', $2, 'hzl', 'NEG-AUTO', 'auto', $3::uuid, '{"svc":{"es":"Diagnóstico de frenos","en":"Brake diagnosis"}}'::jsonb, now() + interval '1 day')`, [`P-9${Date.now() % 1e8}`, ana, a1.id]);
    await q(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, vehicle_id, form, respond_by) values ($1, 'pre', $2, 'hzl', 'NEG-AUTO', 'auto', $3::uuid, '{"svc":{"es":"De Beto","en":"Beto"}}'::jsonb, now() + interval '1 day')`, [`P-8${Date.now() % 1e8}`, beto, b1.id]);
    const S = await VH.solicitudesDe(ana, a1.id);
    ok(S?.length === 1 && S[0].que.es === 'Diagnóstico de frenos', `lo que pidió para ese vehículo (${S?.map((x) => x.que.es).join()}), no lo de otro ni lo de Beto`);
    ok(await VH.registrarMillaje(null, { userId: ana, vehiculo: a1.id }, 47000, 'user') && (await VH.mio(ana, a1.id)).mileage === 47000, 'el millaje con un toque sube el del vehículo');
    ok(!(await VH.registrarMillaje(null, { userId: beto, vehiculo: a1.id }, 99000, 'user')) && (await VH.mio(ana, a1.id)).mileage === 47000, 'Beto no le pone millaje');
    await q(`delete from vehicle_recalls where source = 'prueba' and summary like '%(veh-mios)%'`);
    await q(`insert into vehicle_recalls (campaign, make, model, year, component, summary, remedy, report_date, source) values ('24V900000', 'TOYOTA', 'COROLLA', 2018, 'FRENOS', 'Prueba de retiro (veh-mios).', 'El concesionario lo arregla gratis.', current_date, 'prueba'),
        ('24V900001', 'CHEVROLET', 'EQUINOX', 2018, 'BOLSA DE AIRE', 'Prueba de retiro (veh-mios).', 'Gratis.', current_date, 'prueba'), ('24V900002', 'TOYOTA', 'COROLLA', 2017, 'OTRO AÑO', 'Prueba de retiro (veh-mios).', null, current_date, 'prueba')`);
    const otra = await VH.agregar(ana, { ...carro, make: 'otra', model: 'Toyota Corolla' });
    const R = await RT.retirosMios(await VH.mios(ana));
    ok((R.porCarro[a1.id] ?? []).some((r) => r.campana === '24V900000') && !(R.porCarro[a1.id] ?? []).some((r) => r.campana === '24V900002'), 'retiros por marca, modelo y AÑO (el de otro año no)');
    ok((R.porCarro[a2.id] ?? []).some((r) => r.campana === '24V900001'), 'la marca va por su nombre («chevy» cruza con CHEVROLET)');
    ok(otra.ok && !R.porCarro[otra.id], '«otra marca» no cruza (y no se afirma nada)');
    ok(await VH.quitar(ana, a1.id) && (await VH.mio(ana, a1.id)) === null && (await VH.historial(ana, a1.id)) === null && (await v1(`select count(*)::int as n from operations where vehicle_id = $1::uuid`, [a1.id])).n > 0,
      'quitar el vehículo: deja de existir para la persona y sus citas no se tocan');

    parte('5. Borrado de cuenta y «Descargar mis datos» con «Lo hice yo»');
    const s9 = await VH.agregarServicio(ana, otra.id, { fecha: '2024-06-01', millas: 50000, que: 'Pastillas de freno', nota: 'Las compré en AutoZone' });
    const cli = { query: (t, p) => q(t, p) };
    let sp2 = 0;
    const baseP = { db: () => cli, tx: async (fn) => { const s = `vp${++sp2}`; await C.query(`savepoint ${s}`); try { const r = await fn(cli); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } } };
    const mapaTs = cargar('apps/web/lib/datos/mapa.ts', { '../db': baseP, '../../../../packages/db/mapa-de-datos.json': require('../../packages/db/mapa-de-datos.json') });
    const X9 = cargar('apps/web/lib/datos/exportar.ts', { '../salud-espera': { TABLA_ESPERA: 'health_waits' }, '../salud-fila': { TABLA_FILA: 'health_queue' }, '../reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), '../fotos-decision': cargar('apps/web/lib/fotos-decision.ts'), '../solicitud-cerrada': cargar('apps/web/lib/solicitud-cerrada.ts', { './fotos-privadas': { DESTINO_VIVO: 'true' } }), '../operacion-delicada': cargar('apps/web/lib/operacion-delicada.ts'), '../db': baseP, './mapa': mapaTs, '../csv': cargar('apps/web/lib/csv.ts'), '../pases/zip': cargar('apps/web/lib/pases/zip.ts'), '../ninos-privado': { privadoDe: async () => [] } });
    const zip = leerZip((await X9.armarZip(await X9.datosDeCuenta(ana, C), false, C)).zip);
    const J = (k) => { const f = Object.keys(zip).find((x) => x.endsWith(`${k}.json`) && !x.includes('/')); return f ? JSON.parse(zip[f].toString('utf8')) : null; };
    const zs = J('vehiculos_servicios_propios');
    ok(s9.ok && Array.isArray(zs) && zs.some((r) => r.id === s9.id && r.note === 'Las compré en AutoZone'), `el archivo trae lo que anotó en «Lo hice yo» (${zs?.length})`);
    const medios = { mediosListos: () => true, guardarObjeto: async () => undefined, existeObjeto: async () => false, leerObjeto: async () => { throw new Error('almacenamiento 404'); }, borrarObjeto: async () => undefined };
    const FV = cargar('apps/web/lib/fotos-variantes.ts', { './db': baseP, './medios': medios });
    const PG = cargar('apps/web/lib/datos/purgar.ts', { '../db': baseP, './mapa': mapaTs, '../mensajes-vecinos': { MENSAJES_DE: `select x.id from dm_messages x where x.sender_user_id = $1::uuid` },
      '../medios': medios, '../fotos-variantes': FV, '../fotos-privadas': cargar('apps/web/lib/fotos-privadas.ts', { './db': baseP, './medios': medios, './fotos-variantes': FV }) });
    await q(`update users set delete_at = now() - interval '1 minute', delete_reason = 'priv' where id = $1`, [ana]);
    const pr = await PG.purgarCuenta(ana);
    const des = s9.ok ? await v1(`select what->>'es' || '|' || coalesce(note, 'null') || '|' || (removed_at is not null)::text as s from vehicle_services where id = $1::uuid`, [s9.id]) : null;
    ok(pr.ok && des?.s === '—|null|true', `al borrar la cuenta, «Lo hice yo» se vacía y sale (${des?.s})`);
  } catch (e) {
    fallas++; console.log(`  ✗ ${e.stack || e.message}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
  console.log(`\n${checks} comprobaciones. ${fallas ? `${fallas} FALLAN` : 'Todo bien.'}`);
  process.exit(fallas ? 1 : 0);
})();
