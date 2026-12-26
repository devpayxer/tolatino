// 23 dic (Hogar H-1a, P1) · Reservar por medida (pie², cuartos, salidas de aire) y por hora en el SERVIDOR real (apps/web/lib/visitas.ts), en UNA transacción que se deshace al final:
//   1. La regla: unidad, topes, mínimo de horas y cobro mínimo. 2. Por medida: el mayor entre cantidad × (precio + opciones) y el mínimo; los extras, una vez; la línea es una sola
//   con ese total. 3. «No sé la medida» = el mínimo, y esa cita no llega a «Listo» sin un estimado contestado (lib/citas-flujo.ts lo lee con sinMedida). 4. Por hora: horas × precio, la
//   agenda guarda esas horas. 5. Lo que no vale (0, decimal en texto, tope, $20,000) no se envía. 6. Se reserva lo que se vio: otro total o más depósito, no. 7. Garantía y
//   pre-estimado: la cantidad no la pone la persona.
// Uso: PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/hogar-medida.cjs   (lee la base de pruebas como las demás: pruebas/lib/entorno.cjs)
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
  const conSp = async (f) => { const n = `hm_${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p));
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  // La conexión de enviarVisita: su begin / commit / rollback son un savepoint dentro de la transacción de la prueba.
  const conexion = async () => {
    let abierto = null;
    return {
      async query(t, p) {
        if (t === 'begin') { abierto = `hv_${++sp}`; await C.query(`savepoint ${abierto}`); return { rows: [], rowCount: 0 }; }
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
    './solicitudes': { ligarCita: async () => undefined, visitaDeCot: async () => null, usarPre: async (_c, _u, num) => ({ num, lo: 10000, hi: 20000, fotos: [], visita: null, lugar: null, tr: false }) }, './db': B, './cobros': COB, './citas': CIT, './oficios-publico': OP,
    './pagos/pasarela': PAS, './pagos/verificacion': VER, './catalogo-sub': cargar('apps/web/lib/catalogo-sub.ts', { './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './attrs-plantilla': cargar('apps/web/lib/attrs-plantilla.ts'), './db': B, './catalogo-auto-comun': comunSub }),
    './lugar-auto': LUGAR, './oficios-texto': OT,
  });
  const NEG = 'plomeria-rodriguez';
  try {
    await C.query('begin');
    parte('1. La regla (lib/oficios-texto.ts)');
    const U = (k, a = {}) => OT.unidadDe({ k, a });
    ok(U('area', { u: 'pie2' }) === 'pie2' && U('area', { u: 'cuarto' }) === 'cuarto' && U('area', { u: 'salida' }) === 'salida' && U('area') === null && U('hora') === 'hora', 'por medida (la que dice el servicio; sin decirla, ninguna) y por hora tienen unidad');
    ok(U('visita') === null && U('fijo', { u: 'pie2' }) === null && U('pres') === null, 'los demás, no');
    const vale = (k, a, n) => OT.cantidadValida({ k, a }, n);
    ok(vale('area', { u: 'pie2' }, 20000) && !vale('area', { u: 'pie2' }, 20001) && !vale('area', {}, 1) && vale('area', { u: 'cuarto' }, 20) && !vale('area', { u: 'cuarto' }, 21) && vale('area', { u: 'salida' }, 60) && !vale('area', { u: 'salida' }, 61), 'topes: 20,000 pie², 20 cuartos, 60 salidas');
    ok(!vale('hora', { mh: 2 }, 1) && vale('hora', { mh: 2 }, 2) && vale('hora', {}, 10) && !vale('hora', {}, 11), 'horas: de su mínimo a 10');

    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["06:00", "22:00"]]'::jsonb)
                                           on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [NEG, d]);
    await q(`update businesses set status = 'active', temp_closed_until = null, closed_on = null, service_radius_mi = 25, modules_off = '{}'::jsonb, modules_on = array(select distinct unnest(modules_on || array['svc', 'citas'])) where id = $1`, [NEG]);
    await q(`update special_hours set status = 'removed' where business_id = $1 and status = 'active'`, [NEG]).catch(() => undefined);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [NEG]);
    await q(`insert into booking_policies (business_id, auto_approve, deposit_cents, deposit_big_over_cents, deposit_big_cents, deposit_kinds, deposit_min_price_cents) values ($1, true, 1000, 50000, 5000, '{}', null)
               on conflict (business_id) do update set auto_approve = true, deposit_cents = 1000, deposit_big_over_cents = 50000, deposit_big_cents = 5000, deposit_kinds = '{}', deposit_min_price_cents = null`, [NEG]);
    await q(`update business_members set takes_bookings = false where business_id = $1`, [NEG]);
    await q(`insert into business_members (business_id, kind, display_name, status, show_on_page, takes_bookings) values ($1, 'staff', 'Prueba Medida', 'active', true, true)`, [NEG]);
    const t = await tel.telNuevo((x, p) => v1(x, p));
    await q(`delete from otp_codes where phone = $1`, [t]);
    const ana = (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), 'Ana', 'Prueba', 'hzl', true) returning id::text as id`, [t])).id;
    const dir = (await v1(`insert into user_addresses (user_id, label, street, zip, city_id, geo) select $1::uuid, 'casa', '112 W Oak St', '18201', 'hzl', geo_publico from businesses where id = $2 returning id::text as id`, [ana, NEG])).id;
    await q(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1::uuid, $2::uuid, 'dueno', true)`, [ana, dir]);
    const bi = (es, en) => JSON.stringify({ es, en });
    const svc = async (nombre, k, cents, a, opts) => (await v1(
      `insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, svc_opts, sell, status) values ($1, 'svc', $2::jsonb, $3, $4, 60, $5::jsonb, $6::jsonb, true, 'live') returning id::text as id`,
      [NEG, bi(nombre, nombre), cents, k, JSON.stringify(a), JSON.stringify(opts ?? [])])).id;
    const OPC = [{ t: { es: 'Material', en: 'Material' }, o: [{ n: { es: 'Básico', en: 'Basic' }, p: 0, m: 0 }, { n: { es: 'Fino', en: 'Fine' }, p: 100, m: 0 }] }];
    const pisoId = await svc('Prueba piso', 'area', 900, { u: 'pie2', min: 60000, x: [{ n: { es: 'Quitar el piso viejo', en: 'Remove old floor' }, p: 15000, m: 60 }] }, OPC);
    const cuartoId = await svc('Prueba pintar', 'area', 6000, { u: 'cuarto' });
    const horaId = await svc('Prueba handyman', 'hora', 8500, { mh: 2 });
    const visitaId = await svc('Prueba visita', 'visita', 8900, {});

    // Cada cita va en su día: la de 10 horas llena el suyo.
    let i = 1;
    const pedir = (id, n, extra = {}) => ({ svc: id, opts: id === pisoId ? { 0: 0 } : {}, adds: [], z: null, w: null, n, ...extra });
    // H-2 (pieza 4) · La pantalla manda también los nombres de lo elegido (visto.o): sin ellos, en Hogar no se reserva (prueba hogar-opciones).
    const enviar = async (id, n, visto, extra = {}) => { const clave = UUID(); const r = await V.enviarVisita(ana, NEG, { ...pedir(id, n, extra), visto: visto && id === pisoId ? { ...visto, o: ['Material|Material|Básico|Basic'] } : visto, i, m: 480, clave, pm: 'pm_prueba_123' }, 'pruebas'); if (r.ok) i++; return { r, clave }; };
    const cita = async (numero) => v1(`select o.id::text, o.total_cents as total, o.deposit_cents as dep, o.details as det, o.duration_min as dur from operations o where o.number = $1`, [numero]);
    const lineas = async (op) => (await q(`select qty, unit_price_cents as unit, line_total_cents as tot from operation_lines where operation_id = $1::bigint order by id`, [op])).rows;
    const horas = (id, n, extra) => V.horasVisita(NEG, pedir(id, n, extra), i, null);

    parte('2. Por medida');
    ok((await horas(pisoId, 500))?.cents === 450000, '500 pie² × $9 = $4,500');
    ok((await horas(pisoId, 20))?.cents === 60000, '20 pie² × $9 = $180: se cobra el mínimo, $600');
    ok((await horas(pisoId, 500, { opts: { 0: 1 }, adds: [0] }))?.cents === 515000, 'con opción de $1 por pie² y un extra de $150, una vez: $5,150');
    ok((await horas(cuartoId, 3))?.cents === 18000 && (await horas(cuartoId, 1))?.cents === 6000, 'cuartos sin mínimo: 3 × $60 = $180');
    const eA = await enviar(pisoId, 500, { total: 450000, dep: 5000 }), cA = eA.r.ok ? await cita(eA.r.numero) : null, LA = cA ? await lineas(cA.id) : [];
    ok(cA?.total === 450000 && cA?.dep === 5000 && retenciones.at(-1)?.centavos === 5000, `se envía con $4,500 y su depósito (${eA.r.ok ? `${cA?.total}, ${cA?.dep}` : eA.r.msg.es})`);
    ok(LA.length === 1 && LA[0].qty === 1 && LA[0].tot === 450000, `una sola línea, 1 × total (${JSON.stringify(LA)})`);
    ok(cA?.det?.n === 500 && cA?.det?.u === 'pie2' && !cA?.det?.nose && !cA?.det?.min && cA?.dur === 120, 'la cita guarda 500 pie²');
    const eM = await enviar(pisoId, 20, { total: 60000, dep: 5000 }), cM = eM.r.ok ? await cita(eM.r.numero) : null;
    ok(cM?.total === 60000 && cM?.det?.min === true && cM?.det?.n === 20, 'bajo el mínimo: $600 y queda dicho');

    parte('3. «No sé la medida»');
    ok((await horas(pisoId, null))?.cents === 60000 && (await horas(pisoId, undefined))?.cents === 60000 && (await horas(cuartoId, null))?.cents === 6000, 'el mínimo del servicio, o una unidad si no tiene');
    const eN = await enviar(pisoId, null, { total: 60000, dep: 5000 }), cN = eN.r.ok ? await cita(eN.r.numero) : null;
    ok(cN?.det?.nose === true && OT.sinMedida(cN?.det) && OT.cantidadTexto(OT.cantidadMedidaDe(cN?.det), true) === 'Medida por confirmar', 'la cita lo guarda y todos leen «Medida por confirmar»');
    ok(!OT.sinMedida(cA?.det) && OT.cantidadTexto(OT.cantidadMedidaDe(cA?.det), true) === '500 pie²' && OT.cantidadTexto({ n: 1200, u: 'pie2' }, false) === '1,200 sq ft', 'con medida: «500 pie²»');

    parte('4. Por hora');
    ok((await horas(horaId, 3))?.cents === 25500 && (await horas(horaId, null))?.cents === 17000 && (await horas(horaId, 1)) === null, '3 h × $85 = $255; sin decir, su mínimo de 2 h; 1 h no vale');
    const eH = await enviar(horaId, 10, { total: 85000, dep: 5000 }), cH = eH.r.ok ? await cita(eH.r.numero) : null, LH = cH ? await lineas(cH.id) : [];
    ok(cH?.total === 85000 && cH?.dur === 600 && LH[0]?.qty === 10 && LH[0]?.unit === 8500, `10 h: $850, 600 minutos de agenda y la línea 10 × $85 (${eH.r.ok ? cH?.dur : eH.r.msg.es})`);
    const mismo = await V.horasVisita(NEG, pedir(horaId, 2), i - 1, null);
    ok(mismo && !mismo.sl.some((x) => x.free && x.m < 480 + 600 && x.m + 120 > 480), 'ese día no queda nada libre dentro de esas 10 horas');

    parte('5. Lo que no vale');
    for (const [id, n, que] of [[pisoId, 0, '0'], [pisoId, -5, '-5'], [pisoId, 20001, 'más del tope'], [pisoId, 'mucho', 'un texto'], [horaId, 11, '11 horas'], [visitaId, 2, '2 en una visita']]) {
      const e = await enviar(id, n, { total: 1, dep: 0 }), g = await v1(`select count(*)::int as n from operations where client_key = $1`, [e.clave]);
      ok((await horas(id, n)) === null && !e.r.ok && g.n === 0, `${que}: no calcula ni se envía${e.r.ok ? '' : ` («${e.r.msg.es}»)`}`);
    }
    const eG = await enviar(pisoId, 3000, { total: 2700000, dep: 5000 });
    ok(!eG.r.ok && /presupuesto/.test(eG.r.msg.es), 'sobre $20,000: se pide como presupuesto');

    parte('6. Se reserva lo que se vio');
    for (const [visto, que] of [[{ total: 900, dep: 900 }, 'otro total'], [{ total: 60000, dep: 1000 }, 'más depósito del que se vio'], [undefined, 'una pantalla vieja que no lo manda']]) {
      const ret = retenciones.length, e = await enviar(pisoId, 20, visto);
      ok(!e.r.ok && e.r.precio === true && /\$600/.test(e.r.msg.es) && retenciones.length === ret, `${que}: no se reserva, dice el precio de ahora y no retiene nada`);
    }
    await q(`update items set svc_attrs = jsonb_set(svc_attrs, '{min}', '70000') where id = $1::bigint`, [pisoId]);
    const eC = await enviar(pisoId, 20, { total: 60000, dep: 5000 });
    ok(!eC.r.ok && eC.r.precio === true && /\$700/.test(eC.r.msg.es), 'el negocio subió el mínimo mientras tanto: no se reserva');
    await q(`update items set svc_attrs = jsonb_set(svc_attrs, '{min}', '60000') where id = $1::bigint`, [pisoId]);
    const eV = await enviar(visitaId, undefined, undefined);
    ok(eV.r.ok, `un servicio sin medida se reserva como siempre (${eV.r.ok ? eV.r.numero : eV.r.msg.es})`);

    parte('7. Garantía y pre-estimado');
    const eP = await enviar(pisoId, 1, { total: 60000, dep: 5000 }, { pre: 'P-1' }), cP = eP.r.ok ? await cita(eP.r.numero) : null;
    ok(cP?.det?.nose === true && cP?.total === 60000, `con pre-estimado, la medida la pone el negocio (${eP.r.ok ? cP?.total : eP.r.msg.es})`);
    await q(`update operations set status = 'done' where id = $1::bigint`, [cH.id]);
    const w = (await v1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status, decision)
                          values ('H-' || nextval('help_request_number_seq'), $1::bigint, $2, 'hzl', $3::uuid, 'otro', 'reponer', 'Prueba de garantía', 'answered', 'ok') returning number`, [cH.id, NEG, ana])).number;
    const eW = await enviar(horaId, 1, { total: 0, dep: 0 }, { warr: w }), cW = eW.r.ok ? await cita(eW.r.numero) : null;
    ok(cW?.total === 0 && cW?.dep === 0 && !cW?.det?.nose, `garantía de un servicio por hora: $0, y no espera un estimado (${eW.r.ok ? eW.r.numero : eW.r.msg.es})`);
  } catch (e) {
    fallas++; console.log(`  ✗ ${e.stack || e.message}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
  console.log(`\n${checks} comprobaciones. ${fallas ? `${fallas} FALLAN` : 'Todo bien.'}`);
  process.exit(fallas ? 1 : 0);
})();
