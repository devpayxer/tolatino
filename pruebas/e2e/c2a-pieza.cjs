// 19 dic (C-2a · preguntar por una pieza a hasta 3 negocios de piezas y apartarla con la respuesta de uno; plan C-2a §3, §4 y §6) · El SERVIDOR real
// (apps/web/lib/solicitudes.ts con catalogo-sub.ts y solicitudes-comun.ts; apps/web/lib/apartados.ts), cargado con pruebas/lib/ts-servidor.cjs, y todo
// en UNA transacción que se deshace al final (la base queda como estaba). Crea sus cuentas y sus vehículos. La semilla trae un solo negocio con
// servicios de piezas (autopartes-yonke-el-cibaeno, la ficha): la prueba prepara tres más como estados suyos (taller-hermanos-pena, llantera-el-cibao
// y lube-express-hazleton, con un servicio de repuestos NEG-AUTO-37, Pro y con horario) dentro de la misma transacción.
//   1. Candidatos: la ficha primero aunque sea Free; los Pro de piezas; con el interruptor sol_pz apagado, ninguno.
//   2. Pedir: la pieza, el número de parte, el lado y la nota pasan sus topes y el filtro de teléfonos; el VIN se valida y va en su columna, nunca en
//      form; sin casa, dirección ni punto; a 4 se niega; doble toque y otra del mismo servicio devuelven la misma; topes por persona (con los de
//      cotizar), sol_pq_n e interruptor.
//   3. Responder: cada forma válida entra («ten», «con», «no») y cada inválida se niega en el servidor y, saltándolo, en la base. El precio vale
//      sol_pz_vale_h desde la respuesta.
//   4. Apartar con «la tengo»: el apartado lleva el precio de la RESPUESTA aunque el cliente mande otro, la solicitud queda usada y ligada, los demás
//      se cierran con su aviso; dos veces, una vencida, una «no», la de un destino cerrado o la de otra persona se niegan; con «la consigo en 5 días»
//      la recogida no puede ser antes. El negocio ve el apartado con el nombre de la pieza; un destino cerrado no ve nada de la persona.
// Uso: PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/c2a-pieza.cjs   (lee la base de pruebas como las demás: pruebas/lib/entorno.cjs)
const path = require('path');
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const tel = require('../lib/telefono-libre.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(m);
const UUID = () => require('crypto').randomUUID();

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  let sp = 0;
  const conSp = async (f) => { const n = `c2z_${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p));
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  // La base dice que no: el error que da (o null si entró).
  const niega = async (t, p) => { try { await q(t, p); return null; } catch (e) { return e.code || 'error'; } };
  // lib/db.ts dentro de la transacción de la prueba: cada tx() es un savepoint.
  // El doble toque que esperó el candado: lo que el segundo toque leyó antes, fuera de la transacción (grabado), y la búsqueda de su clave que hizo dentro
  // antes de tomar el candado (ocultaTx: cuántas de esas no ven el apartado del primero).
  let graba = null, repite = null, ocultaTx = 0;
  const PV = (t) => /r\.mode = 'pz' and r\.status = 'answered'/.test(t) && !/for update/.test(t);
  const qDb = async (t, p) => {
    if (repite && /client_key = \$2::uuid/.test(t)) return { rows: [], rowCount: 0 };
    if (repite && PV(t)) return repite;
    const r = await q(t, p);
    if (graba && PV(t)) graba.push(r);
    return r;
  };
  const tx = (f) => conSp(() => f(ocultaTx ? { query: (t, p) => (ocultaTx && /client_key = \$2::uuid/.test(t) ? (ocultaTx--, Promise.resolve({ rows: [], rowCount: 0 })) : C.query(t, p)) } : C));
  const B = { db: () => ({ query: qDb, connect: async () => ({ query: qDb, release() {} }) }), tx, txAuditada: (al, f) => tx(async (c) => { const r = await f(c); if (r.ok && al) await al(c, r); return r; }) };
  const avisos = [];
  const AV = { avisarNegocio: async (b, k, d, o) => { avisos.push({ b, k, d, o }); }, avisar: async (u, k, d, o) => { avisos.push({ u, k, d, o }); } };
  const CFG = { cfgSql: (k) => `cfg_int('${k}')`, valor: async (k) => Number((await v1(`select cfg_int($1) as v`, [k])).v),
    valores: async (...ks) => { const o = {}; for (const k of ks) o[k] = Number((await v1(`select cfg_int($1) as v`, [k])).v); return o; } };
  const S = cargar('apps/web/lib/solicitudes.ts', { './catalogo-auto-comun': cargar('apps/web/lib/catalogo-auto-comun.ts'), './urgencia-ronda': cargar('apps/web/lib/urgencia-ronda.ts', { './config': CFG }), './directorio': { slugCat: (x) => x.toLowerCase() }, './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './estado-cliente': cargar('apps/web/lib/estado-cliente.ts'),
    './config': CFG, './db': B, './modulo-pausa': cargar('apps/web/lib/modulo-pausa.ts'), './plazo-txt': cargar('apps/web/lib/plazo-txt.ts'),
    './vista-equipo': { soloLectura: () => false }, './catalogo-sub': cargar('apps/web/lib/catalogo-sub.ts', { './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './attrs-plantilla': cargar('apps/web/lib/attrs-plantilla.ts'), './db': B, './catalogo-auto-comun': cargar('apps/web/lib/catalogo-auto-comun.ts') }),
    './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './solicitudes-comun': cargar('apps/web/lib/solicitudes-comun.ts'),
    './fotos-privadas': cargar('apps/web/lib/fotos-privadas.ts', { './db': {}, './medios': {}, './fotos-variantes': {} }),
    './lugar-auto': { lugarCita: async () => null, lugarDe: async () => ({ ok: false, msg: { es: '-', en: '-' } }), lugarMio: async () => null, entradaLugar: () => null, direccionCita: async () => null, millasCasa: () => 'null::float8' },
    './punto': { ZONA_GRADOS: 0.005 }, './avisos': AV,
  });
  const LAY = { planDe: async () => null, barrerPlanes: async () => {}, cerrarPlanPendiente: async () => {}, reglaPlan: async () => null, repararPlanes: async () => {} };
  const AP = cargar('apps/web/lib/apartados.ts', { './formas-lugar-comun': cargar('apps/web/lib/formas-lugar-comun.ts'), './formas-lugar': cargar('apps/web/lib/formas-lugar.ts', { './formas-lugar-comun': cargar('apps/web/lib/formas-lugar-comun.ts'), './db': B }), './monto-visto': cargar('apps/web/lib/monto-visto.ts'), './devolucion-sola': {}, './salida-tienda': { tomarCobros: async () => {}, deber: async () => false }, './menu': cargar('apps/web/lib/menu.ts', { './motivo-seguridad': cargar('apps/web/lib/motivo-seguridad.ts', { './idioma': { idioma: async () => 'es' } }), './db': B, './menu-ventas': {} }), './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts'), './como-se-pago': cargar('apps/web/lib/como-se-pago.ts', { './dinero-comun': cargar('apps/web/lib/dinero-comun.ts') }), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './vista-equipo': { soloLectura: () => false },
    './config': CFG, './db': B, './dias-especiales': cargar('apps/web/lib/dias-especiales.ts'), './alcohol-comun': cargar('apps/web/lib/alcohol-comun.ts'),
    './acceso-db': { hayAcceso: async () => true, ponerAcceso: async () => undefined, qAcceso: (_a, t, p) => q(t, p), txAcceso: (_a, f) => tx(f) }, './menu-ventas': { populares: () => [], ventasSqlDe: () => 'select 1' },
    './punto': cargar('apps/web/lib/punto.ts'), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './avisos': AV, './layaway': LAY, './encargos-comun': cargar('apps/web/lib/encargos-comun.ts', { './nota-linea': cargar('apps/web/lib/nota-linea.ts', { './resenas-filtro': cargar('apps/web/lib/resenas-filtro.ts'), './texto-datos': cargar('apps/web/lib/texto-datos.ts') }) }), './apartados-encargo': { encargoDe: async () => null }, // P-2 · aquí no hay encargos
  });
  const pon = (k, v) => q(`insert into platform_config (key, value) values ($1, to_jsonb($2::int)) on conflict (key) do update set value = excluded.value`, [k, v]);
  const quita = (k) => q(`delete from platform_config where key = $1`, [k]);
  try {
    await C.query('begin');
    // Lo de fábrica, sin lo que la base local tenga guardado (la prueba no depende de la Configuración local).
    for (const k of ['sol_pq_n', 'sol_pq_abiertas', 'sol_pq_dia', 'sol_pq_max_neg', 'sol_pz', 'sol_pz_h', 'sol_pz_vale_h', 'apartado_h']) await quita(k);
    const usuario = async (nombre) => {
      const t = await tel.telNuevo((x, p) => v1(x, p));
      await q(`delete from otp_codes where phone = $1`, [t]);
      return { id: (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id::text as id`, [t, nombre])).id, tel: t };
    };
    const ana = await usuario('Ana'), beto = await usuario('Beto'), cris = await usuario('Cris'), actor = await usuario('Tienda');
    const VIN = '1HGCM82633A004352', PLACA = 'C2Z123';
    for (const u of [ana, beto, cris]) await q(`insert into user_vehicles (user_id, year, make, model, size, is_default, plate, vin) values ($1::uuid, 2016, 'honda', 'Civic', 'c', true, $2, null)`, [u.id, PLACA]);
    const foto = async (u) => (await v1(`insert into media (owner_kind, owner_id, url, uploaded_by, status) values ('user', $1::text, '/c2a-pieza-' || gen_random_uuid() || '.jpg', $1::uuid, 'visible') returning id::text as id`, [u])).id;

    // La ficha: el negocio de piezas de la semilla (Free) y dos de sus servicios de piezas.
    const F = 'autopartes-yonke-el-cibaeno';
    // Sus tres servicios de piezas (la transacción se deshace): la semilla no trae servicios con subcategoría.
    const sv = [];
    for (const L of ['A', 'B', 'C']) sv.push((await v1(`insert into items (business_id, module, name, price_cents, svc_kind, subcategory_id, sell, status) values ($1, 'svc', $2::jsonb, 5000, 'cotiza', 'NEG-AUTO-37', true, 'live') returning id::text as id`, [F, JSON.stringify({ es: `Prueba de piezas ${L}`, en: `Parts test ${L}` })])).id);
    await q(`update businesses set status = 'active', city_id = 'hzl', modules_off = coalesce(modules_off, '{}'::jsonb) - 'cot' where id = $1`, [F]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'free') on conflict (business_id) do update set plan = 'free'`, [F]);
    // Tres negocios de la semilla con un servicio de repuestos (estado de la prueba): Pro, activos, de Hazleton, para carros Honda y con horario todo el día.
    const P1 = 'taller-hermanos-pena', P2 = 'llantera-el-cibao', P3 = 'lube-express-hazleton';
    console.log('  (la semilla trae un solo negocio de piezas: la prueba prepara P1, P2 y P3 con un servicio NEG-AUTO-37)');
    for (const b of [P1, P2, P3, F]) {
      if (b !== F) await q(`insert into items (business_id, module, name, price_cents, svc_kind, subcategory_id, sell, status) values ($1, 'svc', '{"es":"Prueba de piezas","en":"Parts test"}'::jsonb, 5000, 'cotiza', 'NEG-AUTO-37', true, 'live')`, [b]);
      if (b !== F) await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
      await q(`update businesses set status = 'active', city_id = 'hzl', modules_off = coalesce(modules_off, '{}'::jsonb) - 'cot',
                 category_attrs = jsonb_set(jsonb_set(coalesce(category_attrs, '{}'::jsonb), '{veh}', '["c","s"]'::jsonb), '{mk}', '["honda","toyota"]'::jsonb) where id = $1`, [b]);
      await q(`delete from business_hours where business_id = $1 and module = ''`, [b]);
      await q(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["00:00","24:00"]]'::jsonb from generate_series(0, 6) d`, [b]);
      await q(`update special_hours set status = 'removed' where business_id = $1 and status = 'active'`, [b]).catch(() => {});
    }
    // Lo que estos negocios recibieron hoy fuera de la prueba no cuenta para su tope del día (dentro de la transacción que se deshace).
    await q(`update request_targets set notified_at = notified_at - interval '2 days' where business_id = any($1::text[]) and notified_at > now() - interval '1 day'`, [[P1, P2, P3, F]]);

    parte('1. Candidatos de una pieza');
    let L = await S.candidatosPz(ana.id, F, sv[0]), ids = L.map((x) => x.id);
    ok(ids[0] === F, `la ficha primero aunque sea Free (${ids[0]})`);
    ok([P1, P2, P3].every((b) => ids.includes(b)), `los Pro con servicio de piezas salen (${ids.join(', ')})`);
    ok((await S.candidatosPq(ana.id, F, sv[0])).length === 0, 'un servicio de piezas no se cotiza con «Pedir a hasta 3»');
    await pon('sol_pz', 0);
    ok((await S.candidatosPz(ana.id, F, sv[0])).length === 0, 'interruptor apagado: sin candidatos');
    const rOff = await S.pedirPz(ana.id, { negocio: F, svc: sv[0], negocios: [P1], pieza: 'Alternador', clave: UUID() });
    ok(!rOff.ok && /no se puede preguntar por una pieza/.test(rOff.msg.es), 'interruptor apagado: se niega');
    await quita('sol_pz');

    parte('2. Preguntar por una pieza');
    const base = { negocio: F, svc: sv[0], pieza: 'Alternador', parte: 'AL-1234', lado: 'na', nota: 'Es para el motor 1.8.' };
    const antes = Number((await v1(`select count(*)::int as n from service_requests where user_id = $1::uuid`, [ana.id])).n);
    const mal = async (extra, re, m) => { const r = await S.pedirPz(ana.id, { ...base, negocios: [P1], clave: UUID(), ...extra }); ok(!r.ok && re.test(r.msg.es), `${m} (${r.ok ? 'ENTRÓ' : r.msg.es})`); };
    await mal({ pieza: 'Alternador 570 555 0142' }, /sin teléfonos/, 'un teléfono en «qué pieza» se niega');
    await mal({ nota: 'Llámame al (570) 555-0142' }, /sin teléfonos/, 'un teléfono en la nota se niega');
    await mal({ pieza: 'ab' }, /qué pieza/, 'una pieza de menos de 3 letras se niega');
    await mal({ pieza: 'x'.repeat(81) }, /qué pieza/, 'una pieza de más de 80 letras se niega');
    await mal({ parte: 'p'.repeat(41) }, /número de parte/, 'un número de parte de más de 40 se niega');
    await mal({ nota: 'n'.repeat(301) }, /nota/, 'una nota de más de 300 se niega');
    await mal({ lado: 'arriba' }, /lado/, 'un lado fuera de la lista se niega');
    await mal({ vin: '1HGCM82633A004353' }, /VIN no es válido/, 'un VIN con el dígito verificador mal se niega');
    await mal({ fotos: [await foto(ana.id), await foto(ana.id), await foto(ana.id), await foto(ana.id), await foto(ana.id)] }, /Hasta 4 fotos/, 'más de 4 fotos se niega');
    const r4 = await S.pedirPz(ana.id, { ...base, negocios: [F, P1, P2, P3], clave: UUID() });
    ok(!r4.ok && /Hasta 3 negocios/.test(r4.msg.es) && /Up to 3/.test(r4.msg.en), `a 4 se niega (${r4.ok ? 'ENTRÓ' : r4.msg.es})`);
    ok(Number((await v1(`select count(*)::int as n from service_requests where user_id = $1::uuid`, [ana.id])).n) === antes, 'lo negado no deja nada');
    const K1 = UUID(), f1 = await foto(ana.id);
    const r3 = await S.pedirPz(ana.id, { ...base, lado: 'izq', vin: ` ${VIN.toLowerCase()} `, negocios: [P1, P2, P3], fotos: [f1], clave: K1 });
    ok(r3.ok && /^Z-\d+$/.test(r3.numero), `a 3 entra con número Z- (${r3.ok ? r3.numero : r3.msg.es})`);
    const Z1 = r3.ok ? r3.numero : '';
    const fila = await v1(`select mode, rubro, category_id as cat, home_id, address_text, address_ref, address_geom, tow_dest, customer_plate as placa, customer_vin as vin, form, extract(epoch from respond_by - created_at) / 3600 as plazo,
                                  (select count(*)::int from request_targets t where t.request_id = r.id) as n, (select count(*)::int from media m where m.owner_kind = 'request' and m.owner_id = r.id::text) as fotos
                             from service_requests r where number = $1`, [Z1]);
    ok(fila && fila.n === 3 && fila.fotos === 1, 'tres destinos y la foto');
    ok(fila && fila.mode === 'pz' && fila.rubro === 'auto' && fila.cat === 'NEG-AUTO', 'pieza de Auto (pz, NEG-AUTO)');
    ok(fila && fila.home_id == null && fila.address_text == null && fila.address_ref == null && fila.address_geom == null && fila.tow_dest == null, 'sin casa, dirección ni punto');
    ok(fila && fila.vin === VIN && !JSON.stringify(fila.form).includes(VIN) && !('vin' in fila.form), 'el VIN en su columna (limpio) y nunca en form');
    ok(fila && fila.form.pieza === 'Alternador' && fila.form.parte === 'AL-1234' && fila.form.lado === 'izq' && fila.form.veh?.t === '2016 Honda Civic', 'la pieza, la parte, el lado y el vehículo');
    ok(fila && Number(fila.plazo) === 24, `plazo de respuesta sol_pz_h (24 h): ${fila?.plazo}`);
    ok(avisos.filter((x) => x.k === 'biz_pz' && x.o?.ref?.[1] === Z1 && x.d?.horas && !JSON.stringify(x.d).includes('Alternador')).length === 3, 'aviso de pieza a los tres negocios, sin el texto que escribió la persona');
    const tpz = await v1(`select body::text as b from notif_templates where key = 'biz_pz'`);
    ok(tpz && !tpz.b.includes('{pieza}') && /una pieza/.test(tpz.b) && /a part/.test(tpz.b), 'la plantilla del aviso dice «una pieza» (ES/EN), sin el texto libre');
    const otraVez = await S.pedirPz(ana.id, { ...base, negocios: [P1, P2, P3], clave: K1 });
    ok(otraVez.ok && otraVez.numero === Z1, 'doble toque con la misma clave: la misma');
    const mismoSvc = await S.pedirPz(ana.id, { ...base, negocios: [P1], clave: UUID() });
    ok(mismoSvc.ok && mismoSvc.numero === Z1, 'otra del mismo servicio: devuelve la abierta');
    const mayus = await S.pedirPz(ana.id, { ...base, pieza: 'ALTERNADOR', negocios: [P1], clave: UUID() });
    ok(mayus.ok && mayus.numero === Z1, 'la misma pieza escrita con mayúsculas: devuelve la abierta');
    const otraPieza = await S.pedirPz(ana.id, { ...base, pieza: 'Espejo derecho', negocios: [P1], clave: UUID() });
    ok(otraPieza.ok && otraPieza.numero !== Z1, `otra pieza en el mismo servicio va aparte (${otraPieza.ok ? otraPieza.numero : otraPieza.msg.es})`);
    await pon('sol_pq_abiertas', 1);
    const rAb = await S.pedirPz(ana.id, { ...base, svc: sv[1], negocios: [P1], clave: UUID() });
    ok(!rAb.ok && /1 cotizaciones o preguntas por piezas abiertas/.test(rAb.msg.es), `tope de abiertas, contado con cotizar (${rAb.ok ? 'ENTRÓ' : rAb.msg.es})`);
    await quita('sol_pq_abiertas'); await pon('sol_pq_dia', 1);
    const rDia = await S.pedirPz(ana.id, { ...base, svc: sv[1], negocios: [P1], clave: UUID() });
    ok(!rDia.ok && /Llegaste a 1/.test(rDia.msg.es), `tope del día (${rDia.ok ? 'ENTRÓ' : rDia.msg.es})`);
    await quita('sol_pq_dia'); await pon('sol_pq_n', 2);
    const rN = await S.pedirPz(cris.id, { ...base, negocios: [P1, P2, P3], clave: UUID() });
    ok(!rN.ok && /Hasta 2 negocios/.test(rN.msg.es), 'con sol_pq_n = 2, a 3 se niega');
    await quita('sol_pq_n');

    parte('3. Responder: cada forma válida entra y cada inválida se niega');
    const resp = (b, x) => S.responderSolicitud(b, Z1, actor.id, x);
    const mR = async (x, re, m) => { const r = await resp(P1, x); ok(!r.ok && re.test(r.msg.es), `${m} (${r.ok ? 'ENTRÓ' : r.msg.es})`); };
    await mR({ que: 'rng', lo: 100, hi: 200 }, /Elige qué le respondes/, 'una pieza no se responde con rango');
    await mR({ que: 'ten', pz: { cond: 'nueva', gar: 30 } }, /precio/, '«ten» sin precio se niega');
    await mR({ que: 'ten', pz: { precio: 0, cond: 'nueva', gar: 30 } }, /precio/, 'precio 0 se niega');
    await mR({ que: 'ten', pz: { precio: 5000001, cond: 'nueva', gar: 30 } }, /precio/, 'precio sobre $50,000 se niega');
    await mR({ que: 'ten', pz: { precio: 100.5, cond: 'nueva', gar: 30 } }, /precio/, 'precio con centavos partidos se niega');
    await mR({ que: 'ten', pz: { precio: 1000, cond: 'otra', gar: 30 } }, /nueva, usada o reconstruida/, 'una condición fuera de la lista se niega');
    await mR({ que: 'ten', pz: { precio: 1000, cond: 'nueva', gar: 3651 } }, /garantía/, 'garantía de más de 3650 días se niega');
    await mR({ que: 'con', pz: { precio: 1000, cond: 'nueva', gar: 0 } }, /cuántos días/, '«con» sin días se niega');
    await mR({ que: 'con', pz: { precio: 1000, cond: 'nueva', gar: 0, dias: 61 } }, /cuántos días/, '«con» con 61 días se niega');
    await mR({ que: 'ten', pz: { precio: 1000, cond: 'nueva', gar: 0, nota: 'Llama al 570-555-0142' } }, /Sin teléfonos/, 'un teléfono en la nota se niega');
    ok((await v1(`select t.status from request_targets t join service_requests r on r.id = t.request_id where r.number = $1 and t.business_id = $2`, [Z1, P1])).status === 'sent', 'lo negado no cambió el destino');
    // Saltando el servidor: la base (request_targets_forma) niega cada forma inválida.
    const tid = (b) => v1(`select t.id::text as id from request_targets t join service_requests r on r.id = t.request_id where r.number = $1 and t.business_id = $2`, [Z1, b]).then((x) => x.id);
    const tP1 = await tid(P1);
    const base1 = (st, reply) => niega(`update request_targets set status = $2, reply = $3::jsonb, answered_at = now() where id = $1::bigint`, [tP1, st, reply]);
    for (const [st, rp, m] of [
      ['rng', '{"lo":100,"hi":200}', 'rango'], ['ten', '{"precio":0,"cond":"nueva","gar":0}', 'precio 0'], ['ten', '{"precio":"1000","cond":"nueva","gar":0}', 'precio en texto'],
      ['ten', '{"precio":1000,"cond":"otra","gar":0}', 'condición fuera de la lista'], ['ten', '{"precio":1000,"cond":"nueva","gar":0,"dias":3}', '«ten» con días'],
      ['con', '{"precio":1000,"cond":"nueva","gar":0}', '«con» sin días'], ['con', '{"precio":1000,"cond":"nueva","gar":0,"dias":0}', '«con» con 0 días'],
      ['no', '{"precio":1000}', '«no» con precio'], ['ten', '{"precio":1000,"cond":"nueva","gar":0,"nota":"' + 'n'.repeat(301) + '"}', 'nota de 301']])
      ok((await base1(st, rp)) === '23514', `la base niega ${m}`);
    const pq = await v1(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, form, respond_by) values ('Q-' || nextval('service_request_seq'), 'pq', $1::uuid, 'hzl', 'NEG-AUTO', 'auto', '{}'::jsonb, now() + interval '1 day') returning id::text as id`, [beto.id]);
    const tq = await v1(`insert into request_targets (request_id, business_id) values ($1::bigint, $2) returning id::text as id`, [pq.id, P1]);
    ok((await niega(`update request_targets set status = 'ten', reply = '{"precio":1000,"cond":"nueva","gar":0}'::jsonb where id = $1::bigint`, [tq.id])) === '23514', 'la base niega «ten» fuera de una pieza');
    ok((await S.responderSolicitud(P1, (await v1(`select number from service_requests where id = $1::bigint`, [pq.id])).number, actor.id, { que: 'ten', pz: { precio: 1000, cond: 'nueva', gar: 0 } })).ok === false, 'el servidor niega «ten» fuera de una pieza');
    // Las válidas.
    const a1 = await resp(P1, { que: 'ten', pz: { precio: 12500, cond: 'usada', gar: 30, nota: 'Probado y limpio.' } });
    const a2 = await resp(P2, { que: 'con', pz: { precio: 9900, cond: 'nueva', gar: 90, dias: 5 } });
    const a3 = await resp(P3, { que: 'no', pz: { nota: 'No trabajamos esa marca.' } });
    ok(a1.ok && a2.ok && a3.ok, `«ten», «con» y «no» entran (${[a1, a2, a3].map((x) => (x.ok ? 'ok' : x.msg.es)).join(' / ')})`);
    const T3 = (await q(`select t.business_id as b, t.status, t.reply, extract(epoch from (t.reply->>'hasta')::timestamptz - t.answered_at) / 3600 as vale, jsonb_typeof(t.reply->'precio') as tp from request_targets t join service_requests r on r.id = t.request_id where r.number = $1 order by t.sort, t.id`, [Z1])).rows;
    const t1 = T3.find((x) => x.b === P1), t2 = T3.find((x) => x.b === P2), t3 = T3.find((x) => x.b === P3);
    ok(t1.status === 'ten' && t1.reply.precio === 12500 && t1.reply.cond === 'usada' && t1.reply.gar === 30 && t1.tp === 'number', '«ten»: precio exacto (número entero), condición y garantía');
    ok(t2.status === 'con' && t2.reply.dias === 5, '«con»: sus días');
    ok(t3.status === 'no' && t3.reply.precio === undefined && t3.reply.hasta === undefined, '«no»: sin precio ni vigencia');
    ok(Number(t1.vale) === 48 && Number(t2.vale) === 48, `el precio vale sol_pz_vale_h (48 h) desde la respuesta (${t1.vale})`);
    ok(avisos.filter((x) => x.k === 'pz_resp' && x.u === ana.id && x.d?.num === Z1).length === 3, 'aviso a la persona por cada respuesta');
    const vis = await S.solicitudVista(ana.id, Z1);
    const d1 = vis?.destinos.find((x) => x.negocio.id === P1), d2 = vis?.destinos.find((x) => x.negocio.id === P2), d3 = vis?.destinos.find((x) => x.negocio.id === P3);
    ok(vis && vis.mode === 'pz' && vis.plazo === 24 && vis.form.pieza === 'Alternador' && vis.form.lado === 'izq' && vis.form.vin === VIN, 'la persona ve su pieza y su VIN');
    ok(d1?.pz?.que === 'ten' && d1.pz.precio === 12500 && d1.pz.condTxt.es === 'Usada' && d1.pz.gar === 30 && d1.pz.apartar === true && d1.pz.hasta?.es, 'la persona ve «la tiene», precio, condición, garantía y hasta cuándo vale');
    ok(d2?.pz?.que === 'con' && d2.pz.dias === 5 && d2.pz.apartar === true, 'la persona ve «la consigue en 5 días»');
    ok(d3 && d3.pz === null, '«no la tiene»: sin precio');
    const dV = await S.solicitudPanel(P1, Z1);
    ok(dV && dV.vivo && dV.quien === 'Ana P.' && dV.form.pieza === 'Alternador' && dV.form.veh?.t === '2016 Honda Civic' && dV.fotos.length === 1, 'el negocio vivo ve la pieza, el vehículo y la foto');
    const dNo = await S.solicitudPanel(P3, Z1);
    ok(dNo && !dNo.vivo && dNo.quien === '' && dNo.pieza == null && dNo.form.pieza == null && dNo.form.veh == null && dNo.fotos.length === 0 && dNo.form.vin == null && dNo.reply?.nota === 'No trabajamos esa marca.', '«no la tengo»: su respuesta, nada de la persona');
    ok(dV && dV.form.vin === VIN, 'el negocio vivo («la tengo») ve el VIN que escribió la persona');
    ok((await S.solicitudesRespondidas(P3)).filas.find((x) => x.numero === Z1)?.estado === 'no', '«Respondidas»: la que respondió «no la tengo» sale «no» (E-3), no vista');
    const otraR = await resp(P1, { que: 'no' });
    ok(!otraR.ok, 'responder dos veces se niega');

    parte('4. Apartar con este');
    const op1 = await AP.opcionesPieza(ana.id, Z1, P1), op2 = await AP.opcionesPieza(ana.id, Z1, P2);
    ok(op1 && op1.precio === 12500 && op1.pieza === 'Alternador' && op1.desde === 0 && op1.horas === 48, 'opciones: la pieza, el precio de la respuesta y las horas que se guarda (sol_pz_vale_h)');
    const hoy = (await v1(`select (now() at time zone 'America/New_York')::date::text as h`)).h;
    const masDias = (n) => { const d = new Date(`${hoy}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    ok(op2 && op2.desde === 5 && op2.dias[0].f === masDias(5), `«la consigo en 5 días»: el primer día es hoy + 5 (${op2?.dias[0]?.f})`);
    const dia1 = op1?.dias.find((x) => x.horas.length);
    if (!dia1) throw new Error('sin horas para pasar: revisa el horario de prueba');
    const ap = (u, b, extra = {}) => AP.apartarPieza(u, { numero: Z1, negocio: b, dia: dia1.f, hora: dia1.horas[0], clave: UUID(), ...extra }, 'pruebas');
    const n2 = op2.dias.find((x) => x.horas.length);
    const antesDe = await ap(ana.id, P2, { dia: hoy, hora: dia1.horas[0] });
    ok(!antesDe.ok && /desde/.test(antesDe.msg.es), `con «con» 5 días, recoger hoy se niega (${antesDe.ok ? 'ENTRÓ' : antesDe.msg.es})`);
    ok((await ap(ana.id, P3)).ok === false, 'apartar una «no» se niega');
    const telLargo = await ap(ana.id, P3, { nota: 'x'.repeat(195) + ' 570-555-0142' });
    ok(!telLargo.ok && /sin teléfonos/.test(telLargo.msg.es), `un teléfono al final de una nota larga se niega (${telLargo.ok ? 'ENTRÓ' : telLargo.msg.es})`);
    ok((await ap(beto.id, P1)).ok === false, 'apartar la de otra persona se niega');
    const K2 = UUID();
    graba = [];
    const okA = await ap(ana.id, P1, { clave: K2, precio: 1, lineas: [{ precio: 1 }] });
    const leido = graba[0]; graba = null;
    ok(okA.ok && /^A-\d+$/.test(okA.numero), `apartar con «la tengo» entra (${okA.ok ? okA.numero : okA.msg.es})`);
    const A1 = okA.ok ? okA.numero : '';
    const o = await v1(`select o.id::text as id, o.kind, o.status, o.mode, o.pay_mode, o.total_cents as tot, o.subtotal_cents as sub, o.details, extract(epoch from o.ready_at - o.scheduled_at) / 3600 as guarda, o.business_id as b,
                               (select jsonb_agg(jsonb_build_object('item', l.item_id, 'n', l.name, 'q', l.qty, 'p', l.unit_price_cents, 't', l.line_total_cents) order by l.id) from operation_lines l where l.operation_id = o.id) as "L"
                          from operations o where o.number = $1`, [A1]);
    ok(o && o.kind === 'hold' && o.status === 'pending' && o.mode === 'pickup' && o.pay_mode === 'local' && o.b === P1, 'un apartado de recoger y pagar en el negocio');
    ok(o && o.tot === 12500 && o.sub === 12500 && o.L.length === 1 && o.L[0].p === 12500 && o.L[0].t === 12500 && o.L[0].q === 1, 'el precio es el de la RESPUESTA (el cliente mandó otro)');
    ok(o && o.L[0].item === null && o.L[0].n.es === 'Pieza' && o.L[0].n.en === 'Part' && o.details.pieza === 'Alternador', 'una línea «Pieza», sin artículo de la tienda; lo que escribió la persona, en details.pieza');
    ok(o && o.details.pz === Z1 && o.details.hold_hours === 48 && Number(o.guarda) === 48, 'se guarda sol_pz_vale_h horas desde la hora elegida');
    const sr = await v1(`select r.status, r.operation_id::text as op from service_requests r where r.number = $1`, [Z1]);
    ok(sr.status === 'used' && sr.op === o?.id, 'la solicitud queda usada y ligada al apartado');
    const st2 = (await q(`select t.business_id as b, t.status from request_targets t join service_requests r on r.id = t.request_id where r.number = $1 order by t.sort, t.id`, [Z1])).rows;
    ok(st2.find((x) => x.b === P1)?.status === 'used' && st2.find((x) => x.b === P2)?.status === 'closed' && st2.find((x) => x.b === P3)?.status === 'no', 'el elegido «used», el otro «closed», el «no» sigue');
    ok(avisos.some((x) => x.k === 'pz_cerrado' && x.b === P2 && x.d?.num === Z1) && !avisos.some((x) => x.k === 'pz_cerrado' && x.b === P3) && avisos.some((x) => x.k === 'biz_apartado' && x.b === P1), 'aviso al cerrado y al elegido');
    const avA = avisos.find((x) => x.k === 'biz_apartado' && x.b === P1);
    ok(avA && avA.d?.que?.es.includes(`una pieza de la solicitud ${Z1}`) && avA.d?.que?.en.includes(`a part from request ${Z1}`) && !JSON.stringify(avA.d).includes('Alternador'), 'el aviso de apartar dice el número de la solicitud, sin el texto que escribió la persona');
    const dEl = await S.solicitudPanel(P1, Z1);
    ok(dEl && dEl.vivo && dEl.form.pieza === 'Alternador' && dEl.form.vin === VIN, 'el elegido ve la pieza y el VIN');
    const mismaK = await AP.apartarPieza(ana.id, { numero: Z1, negocio: P1, dia: dia1.f, hora: dia1.horas[0], clave: K2 }, 'pruebas');
    ok(mismaK.ok && mismaK.numero === A1, 'doble toque con la misma clave: el mismo apartado');
    // El segundo toque leyó la respuesta vigente antes de que el primero confirmara y esperó el candado: recibe el mismo apartado.
    repite = leido; ocultaTx = 1;
    const tarde = await AP.apartarPieza(ana.id, { numero: Z1, negocio: P1, dia: dia1.f, hora: dia1.horas[0], clave: K2 }, 'pruebas').catch((e) => ({ ok: false, msg: { es: e.message } }));
    repite = null; ocultaTx = 0;
    ok(leido && tarde.ok && tarde.numero === A1, `doble toque que esperó el candado: el mismo apartado (${tarde.ok ? tarde.numero : tarde.msg.es})`);
    ok((await ap(ana.id, P1)).ok === false, 'apartar dos veces se niega');
    ok(n2 && (await ap(ana.id, P2, { dia: n2.f, hora: n2.horas[0] })).ok === false, 'apartar la de un destino cerrado se niega');
    const vistaP = await AP.apartadoPanel(P1, A1);
    ok(vistaP && vistaP.lineas.length === 1 && vistaP.lineas[0].n.es === 'Alternador' && vistaP.tot === 12500, 'el negocio ve el apartado con el nombre de la pieza');
    ok((await AP.apartadosNegocio(P1)).some((x) => x.numero === A1), 'y en la lista de apartados de su panel');
    const dCerr = await S.solicitudPanel(P2, Z1);
    ok(dCerr && !dCerr.vivo && dCerr.quien === '' && dCerr.form.pieza == null && dCerr.form.veh == null && dCerr.fotos.length === 0 && dCerr.form.vin == null && dCerr.form.placa == null && dCerr.reply?.precio === 9900, 'el destino cerrado: su respuesta, nada de la persona');
    const resP = await S.solicitudesRespondidas(P1), resP2 = await S.solicitudesRespondidas(P2);
    ok(resP.filas.find((x) => x.numero === Z1)?.estado === 'elegida' && resP2.filas.find((x) => x.numero === Z1)?.estado === 'cerrada', '«Respondidas»: elegida y cerrada');
    ok((await AP.apartadosActivos(ana.id, 'es')).find((x) => x.numero === A1)?.items?.[0] === 'Alternador', 'en Mi cuenta, el apartado dice la pieza');
    // Al borrar la cuenta (la regla del mapa de datos para operations, la que aplica la purga): el texto de la pieza ya no queda en el apartado.
    const setOp = (await v1(`select set_sql from data_map where tabla = 'operations' and columna = 'user_id'`)).set_sql;
    await q(`update operations set ${setOp} where number = $1`, [A1]);
    const resto = await v1(`select o.details::text || coalesce((select string_agg(l.name::text, ' ' order by l.id) from operation_lines l where l.operation_id = o.id), '') as t from operations o where o.number = $1`, [A1]);
    const trasP = await AP.apartadoPanel(P1, A1);
    ok(resto && !resto.t.includes('Alternador') && trasP?.lineas[0]?.n.es === 'Pieza', 'al borrar la cuenta, el texto de la pieza no queda en el apartado (la línea dice «Pieza»)');

    parte('5. Una vencida y otro plazo de Configuración');
    await pon('sol_pz_vale_h', 12);
    const rb = await S.pedirPz(beto.id, { ...base, negocios: [P1, P2], clave: UUID() });
    const Z2 = rb.ok ? rb.numero : '';
    ok(rb.ok, `otra persona pregunta (${rb.ok ? Z2 : rb.msg.es})`);
    ok((await S.responderSolicitud(P1, Z2, actor.id, { que: 'ten', pz: { precio: 20000, cond: 'recon', gar: 365 } })).ok, 'responde «ten»');
    const v12 = await v1(`select extract(epoch from (t.reply->>'hasta')::timestamptz - t.answered_at) / 3600 as vale from request_targets t join service_requests r on r.id = t.request_id where r.number = $1 and t.business_id = $2`, [Z2, P1]);
    ok(Number(v12?.vale) === 12, `con sol_pz_vale_h = 12, el precio vale 12 h (${v12?.vale})`);
    await quita('sol_pz_vale_h');
    await q(`update request_targets t set reply = jsonb_set(t.reply, '{hasta}', to_jsonb(now() - interval '1 minute')) from service_requests r where r.id = t.request_id and r.number = $1 and t.business_id = $2`, [Z2, P1]);
    const vb = await S.solicitudVista(beto.id, Z2);
    ok(vb?.destinos.find((x) => x.negocio.id === P1)?.pz?.apartar === false, 'vencido el precio, la persona ya no lo puede apartar');
    ok((await AP.apartarPieza(beto.id, { numero: Z2, negocio: P1, dia: dia1.f, hora: dia1.horas[0], clave: UUID() }, 'pruebas')).ok === false, 'apartar una vencida se niega');
    const rV2 = (await S.solicitudesRespondidas(P1)).filas.find((x) => x.numero === Z2);
    ok(rV2?.estado === 'vencida' && rV2?.quien === '', '«Respondidas»: vencida y sin el nombre');
    const dV2 = await S.solicitudPanel(P1, Z2);
    ok(dV2 && !dV2.vivo && dV2.quien === '' && dV2.form.pieza == null && dV2.form.veh == null && dV2.fotos.length === 0 && dV2.form.vin == null && dV2.reply?.precio === 20000, 'vencido su precio: el negocio ve su respuesta y nada de la persona');
    // Respondida solo con «no» mientras otro destino puede contestar: sigue abierta (la misma pieza devuelve esa).
    const rc = await S.pedirPz(cris.id, { ...base, pieza: 'Bomba de agua', negocios: [P1, P2], clave: UUID() });
    const Zc = rc.ok ? rc.numero : '';
    ok(rc.ok && (await S.responderSolicitud(P2, Zc, actor.id, { que: 'no' })).ok, `una pieza con un «no» y otro destino esperando (${Zc || (rc.ok ? '' : rc.msg.es)})`);
    const sigue = await S.pedirPz(cris.id, { ...base, pieza: 'Bomba de agua', negocios: [P1], clave: UUID() });
    ok(sigue.ok && sigue.numero === Zc, `respondida solo con «no» y con plazo para los demás: sigue abierta (${sigue.ok ? sigue.numero : sigue.msg.es})`);
    // Cancelar cierra los destinos que respondieron.
    const cx = await S.solicitudCliente(beto.id, Z2, 'cancelar');
    const stc = (await q(`select t.status from request_targets t join service_requests r on r.id = t.request_id where r.number = $1 order by t.sort, t.id`, [Z2])).rows.map((x) => x.status);
    ok(cx.ok && stc.every((x) => x === 'cancelled'), `cancelar cierra los destinos, también los que respondieron (${stc.join(', ')})`);

    parte('6. Mandar otra vez una pieza vencida: lo mismo que al pedir');
    const rr = await S.pedirPz(cris.id, { ...base, pieza: 'Radiador', negocios: [P1, P2], clave: UUID() });
    const Zr = rr.ok ? rr.numero : '';
    ok(rr.ok, `pregunta (${Zr || (rr.ok ? '' : rr.msg.es)})`);
    const vence = () => q(`update service_requests set respond_by = now() - interval '1 minute' where number = $1`, [Zr]);
    const destR = async () => Object.fromEntries((await q(`select t.business_id as b, t.status from request_targets t join service_requests r on r.id = t.request_id where r.number = $1 order by t.sort, t.id`, [Zr])).rows.map((x) => [x.b, x.status]));
    await vence();
    await pon('sol_pz', 0);
    const reOff = await S.solicitudCliente(cris.id, Zr, 'reenviar');
    ok(!reOff.ok && /no se puede preguntar por una pieza/.test(reOff.msg.es), `interruptor apagado: no se manda otra vez (${reOff.ok ? 'ENTRÓ' : reOff.msg.es})`);
    await quita('sol_pz');
    await q(`update businesses set modules_off = '{"cot": {"motivo": "prueba"}}'::jsonb where id = $1`, [P2]);
    const nAv = avisos.length;
    const re1 = await S.solicitudCliente(cris.id, Zr, 'reenviar');
    const d1r = await destR();
    ok(re1.ok && d1r[P1] === 'sent' && d1r[P2] === 'expired', `otra vez: solo al que sigue siendo candidato; el que pausó, no (${JSON.stringify(d1r)})`);
    ok(avisos.slice(nAv).filter((x) => x.k === 'biz_pz').map((x) => x.b).join(',') === P1, 'y solo él recibe el aviso');
    await vence();
    await pon('sol_pq_dia', 3);
    const reDia = await S.solicitudCliente(cris.id, Zr, 'reenviar');
    ok(!reDia.ok && /Llegaste a 3/.test(reDia.msg.es), `mandarla otra vez cuenta en el tope del día (${reDia.ok ? 'ENTRÓ' : reDia.msg.es})`);
    await quita('sol_pq_dia');
    const rr2 = await S.pedirPz(cris.id, { ...base, pieza: 'Radiador', negocios: [P1], clave: UUID() });
    ok(rr2.ok && rr2.numero !== Zr, 'vencida, la misma pieza se puede pedir de nuevo');
    const reAb = await S.solicitudCliente(cris.id, Zr, 'reenviar');
    ok(!reAb.ok && /Ya tienes una abierta para lo mismo/.test(reAb.msg.es) && /already have an open one/.test(reAb.msg.en), `con otra abierta de la misma pieza, no se manda otra vez (${reAb.ok ? 'ENTRÓ' : reAb.msg.es})`);
    if (rr2.ok) await S.solicitudCliente(cris.id, rr2.numero, 'cancelar');
    await pon('sol_pq_abiertas', 1);
    const reTope = await S.solicitudCliente(cris.id, Zr, 'reenviar');
    ok(!reTope.ok && /1 cotizaciones o preguntas por piezas abiertas/.test(reTope.msg.es), `tope de abiertas al mandarla otra vez (${reTope.ok ? 'ENTRÓ' : reTope.msg.es})`);
    await quita('sol_pq_abiertas');
    await q(`update businesses set modules_off = '{"cot": {"motivo": "prueba"}}'::jsonb where id = $1`, [P1]);
    const reNadie = await S.solicitudCliente(cris.id, Zr, 'reenviar');
    ok(!reNadie.ok && /ya no recibe preguntas por piezas/.test(reNadie.msg.es), `ninguno sigue siendo candidato: lo mismo que al pedir (${reNadie.ok ? 'ENTRÓ' : reNadie.msg.es})`);
    ok(Object.values(await destR()).every((x) => x === 'expired') && (await v1(`select status from service_requests where number = $1`, [Zr])).status === 'expired', 'lo negado no la vuelve a mandar');
  } catch (e) {
    fallas++; console.log(`  ✗ ${e.stack || e.message}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
  console.log(`${checks} comprobaciones. ${fallas ? `${fallas} FALLAN` : 'Todo bien.'}`);
  process.exit(fallas ? 1 : 0);
})();
