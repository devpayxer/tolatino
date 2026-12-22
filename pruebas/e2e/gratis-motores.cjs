// 22 dic (CA-7a, porción P; decisión CZ, migración 0536) · «Gratis» en todos los motores de reserva y la regla única del total de un servicio.
//   1. En una transacción que se deshace, con el SERVIDOR real de cada motor (pruebas/lib/ts-servidor.cjs) y negocios que SÍ retienen: el mismo servicio, con
//      precio, pide la tarjeta (donde el motor retiene); marcado «Gratis», se reserva sin tarjeta, sin cobro y sin depósito, y la operación lo dice.
//   2. La opción que resta el precio entero: rechazada al mostrar, al reservar con una petición directa y al guardar (crear, editar y bajar el precio).
//   3. La marca: solo del dueño, en las formas de su motor, sin nada que cobre; un precio la apaga en la misma escritura; Auto y Hogar, solo por su camino.
//   4. Navegador (teléfono y escritorio): el interruptor en el editor y la página y la reserva de cada motor dicen «Gratis», nunca «$0» ni «Desde $0».
// Capturas en docs/capturas/gratis/ (PRUEBAS_CAPTURAS cambia el destino). Al terminar, los servicios quedan como estaban.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/gratis-motores.cjs (con el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { randomUUID } = require('crypto'), { execSync } = require('child_process');
const { chromium } = require('playwright');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const B = ENT.B, CLIENTA = '5705550122';
const CAP = process.env.PRUEBAS_CAPTURAS || path.join(ENT.RAIZ, 'docs', 'capturas', 'gratis'); fs.mkdirSync(CAP, { recursive: true });
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const pideTarjeta = (r) => !r.ok && r.tarjeta === true;
// La barbería renta sillas: la reserva abre con la persona ya elegida.
const silla = () => sql(`select m.id from business_members m where m.business_id = 'barberia-el-primo' and m.status = 'active' and m.takes_bookings order by (m.kind = 'owner') desc, m.id limit 1`);
/* motor · negocio · la forma con la que se prueba · ruta de la reserva · si el motor retiene · precio de la prueba */
const M = [
  { m: 'belleza', neg: 'barberia-el-primo', cat: 'NEG-BELL', k: null, retiene: true, url: (n, s) => `/n/${n}/cita?s=${s}&con=${silla()}` },
  { m: 'auto', neg: 'taller-hermanos-pena', cat: 'NEG-AUTO', k: 'diag', retiene: true, url: (n, s) => `/n/${n}/visita?s=${s}` },
  { m: 'hogar', neg: 'hermanos-diaz-multiservicios', cat: 'NEG-HOGAR', k: 'visita', retiene: true, url: (n, s) => `/n/${n}/visita?s=${s}` },
  { m: 'salud', neg: 'centro-medico-quisqueya', cat: 'NEG-SALUD', k: 'cons', retiene: false, url: (n, s) => `/n/${n}/consulta?s=${s}` },
  { m: 'profesionales', neg: 'bufete-almonte', cat: 'NEG-PRO', k: 'cons', retiene: false, url: (n, s) => `/n/${n}/tramite?s=${s}` },
  { m: 'fiestas', neg: 'salon-imperial', cat: 'NEG-FIESTA', k: 'fijo', retiene: true, url: (n, s) => `/n/${n}/fiesta?s=${s}` },
  { m: 'transporte', neg: 'van-express-nyc', cat: 'NEG-TRANS', k: 'priv', retiene: true, url: (n, s) => `/n/${n}/viaje?s=${s}` },
  { m: 'noche', neg: 'la-terraza-night', cat: 'NEG-NOCHE', k: 'mesa', a: '{"pax": 6, "tables": 4}', retiene: true, url: (n, s) => `/n/${n}/noche?s=${s}` },
  { m: 'educacion', neg: 'ingles-para-todos', cat: 'NEG-EDU', k: 'curso', retiene: true, url: (n, s) => `/n/${n}/inscribirme?svc=${s}` },
];

// El editor de oficios (Auto y Hogar), con un negocio que tiene dueño en la semilla.
const EDITOR_OFICIO = { m: 'oficio', neg: 'plomeria-rodriguez', cat: 'NEG-HOGAR', k: 'visita' };

async function enLaBase() {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0, cola = Promise.resolve();
  // Una consulta a la vez (con su punto de guardado): el servidor lanza varias juntas y aquí hay una sola conexión.
  const q = (t, p) => { const r = cola.then(async () => { const s = `g_${++n}`; await C.query(`savepoint ${s}`); try { const x = await C.query(t, p); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } }); cola = r.catch(() => {}); return r; };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  // begin / commit / rollback del servidor, como puntos de guardado dentro de la transacción de la prueba.
  const conexion = () => { let s = null; return { release() {}, query: async (t, p) => { const w = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (w === 'begin') { s = `tx_${++n}`; await cola; return C.query(`savepoint ${s}`); }
    if (w === 'commit') { await cola; const r = await C.query(`release savepoint ${s}`); s = null; return r; }
    if (w === 'rollback') { await cola; if (!s) return { rows: [] }; const r = await C.query(`rollback to savepoint ${s}`); return r; }
    return q(t, p); } }; };
  const tx = async (f) => { const c = conexion(); await c.query('begin'); try { const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const DB = { 'apps/web/lib/db.ts': { db: () => ({ query: q, connect: async () => conexion() }), tx } };
  const L = (f, x) => cargarApp(`apps/web/lib/${f}.ts`, { ...DB, ...x });
  try {
    await C.query('begin');
    const yo = (await v1(`select id::text from users where phone = '+1${CLIENTA}'`)).id;
    // Lo que cada motor pide de la clienta: su carro, su casa y que no tenga solicitudes sin contestar.
    await q(`insert into user_vehicles (user_id, year, make, model, size, is_default) values ($1, 2019, 'toyota', 'Corolla', 's', true)`, [yo]);
    const dir = (await v1(`insert into user_addresses (user_id, street, zip, city_id) select $1, '100 W Broad St', '18201', city_id from businesses where id = 'hermanos-diaz-multiservicios' returning id`, [yo])).id;
    await q(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true)`, [yo, dir]);
    // Todos retienen: cuenta de cobro (simulada) y su depósito puesto.
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, simulated) select x, 'acct_sim_' || x, 'enabled', true, true from unnest($1::text[]) x on conflict (business_id) do update set charges_enabled = true`, [M.map((x) => x.neg)]);
    await q(`insert into booking_policies (business_id, deposit_cents) select x, 2000 from unnest($1::text[]) x on conflict (business_id) do update set deposit_cents = 2000, deposit_kinds = '{}', deposit_min_price_cents = null, deposit_big_cents = null, deposit_big_over_cents = null, auto_approve = false`, [['barberia-el-primo', 'taller-hermanos-pena', 'hermanos-diaz-multiservicios']]);
await q(`update business_members set chair_deposit_cents = null where business_id = 'barberia-el-primo'`);
    await q(`insert into fiesta_settings (business_id, deposit_cents) values ('salon-imperial', 20000) on conflict (business_id) do update set deposit_cents = 20000`);
    const hoy = (await v1(`select (now() at time zone 'America/New_York')::date::text as d`)).d, mas = (d) => new Date(Date.parse(hoy + 'T12:00:00Z') + d * 864e5).toISOString().slice(0, 10);

    // La barbería renta sillas: se reserva con una persona. La de la prueba, su dueño (cobra con la cuenta del local).
    const con = (await v1(`select id::text from business_members where business_id = 'barberia-el-primo' and status = 'active' and kind = 'owner' and takes_bookings limit 1`)).id;
    const VI = L('visitas'), CI = L('citas'), SA = L('citas-salud'), PR = L('citas-pro'), FI = L('fiestas-reservas'), VJ = L('viajes'), NO = L('noche-reservas'), IN = L('inscripciones');
    const E = 'pruebas', id = () => randomUUID();
    // Prueba días y horas hasta que la respuesta ya no hable de la hora (reservado, o pide la tarjeta).
    const intenta = async (dias, ms, f) => { let r = null; for (const d of dias) for (const m of ms) { r = await f(d, m); if (r.ok || r.tarjeta || !(r.hora || r.fecha || r.salida || r.grupo)) return r; } return r; };
    const HORAS = Array.from({ length: 23 }, (_, z) => 480 + z * 30), D = Array.from({ length: 12 }, (_, z) => z + 1);
    const reserva = {
      belleza: (s, x = {}) => intenta(D, HORAS, (i, m) => CI.enviarCita(yo, 'barberia-el-primo', { svc: s, opts: {}, adds: [], con, i, m, para: 'me', clave: id(), ...x }, E)),
      auto: (s, x = {}) => intenta(D, HORAS, (i, m) => VI.enviarVisita(yo, 'taller-hermanos-pena', { svc: s, opts: {}, adds: [], z: null, w: null, n: 1, i, m, clave: id(), ...x }, E)),
      hogar: (s, x = {}) => intenta(D, HORAS, (i, m) => VI.enviarVisita(yo, 'hermanos-diaz-multiservicios', { svc: s, opts: {}, adds: [], z: null, w: null, n: 1, i, m, acceso: 'casa', clave: id(), ...x }, E)),
      salud: (s) => intenta(D, HORAS, (i, m) => SA.enviarCitaSalud(yo, 'centro-medico-quisqueya', { svc: s, con: 'any', i, m, seg: 'none', para: 'yo', clave: id() }, E)),
      profesionales: (s) => intenta(D, HORAS, (i, m) => PR.enviarCitaPro(yo, 'bufete-almonte', { svc: s, con: 'any', i, m, modo: 'oficina', clave: id() }, E)),
      fiestas: (s) => intenta(D.map((z) => z + 20), [600, 720, 840, 1080], (i, m) => FI.pedirFecha(yo, 'salon-imperial', { svc: s, day: mas(i), m, e: 'quince', g: 40, clave: id() }, E, null)),
      transporte: (s) => intenta(D.slice(0, 5), HORAS, (i, m) => VJ.reservarViaje(yo, 'van-express-nyc', { svc: s, day: mas(i), m, adults: 2, kids: 0, bagsExtra: 0, pickup: dir, clave: id() }, E)),
      noche: (s) => intenta(D.slice(0, 6), [540, 570, 600, 630] /* minutos desde el mediodía */, (i, m) => NO.reservarNoche(yo, 'la-terraza-night', { svc: s, noche: mas(i), llega: m, pax: 2, clave: id() }, E)),
      educacion: async (s) => IN.inscribirme(yo, 'ingles-para-todos', { svc: s, grupo: (await v1(`select id::text from class_groups where item_id = $1::bigint and status = 'open' limit 1`, [s]))?.id, para: 'yo', clave: id() }, E, null),
    };

    console.log('\n1 · Una reserva «Gratis» por motor, en un negocio que retiene');
    for (const x of M) {
      const it = (await v1(`select id::text from items where business_id = $1 and module = 'svc' and removed_at is null and not is_extra order by coalesce(svc_kind = $2, false) desc, items.id limit 1`, [x.neg, x.k])).id;
      await q(`update items set svc_kind = $2, svc_attrs = $3::jsonb, svc_opts = '[]', price_cents = 6000, price_from = false, deposit_cents = 3000, duration_min = 60, sell = true where id = $1`, [it, x.k, x.a ?? '{}']);
      if (x.m === 'belleza') { await q(`update staff_services set price_cents = null where item_id = $1`, [it]); await q(`insert into staff_services (member_id, item_id) values ($1, $2) on conflict do nothing`, [con, it]); }
      if (x.retiene) { const r = await reserva[x.m](it); ok(pideTarjeta(r), `${x.m}: con precio, el negocio retiene y sin tarjeta no se reserva (${r.msg?.es ?? 'se reservó'})`); }
      await q(`update items set price_cents = 0, is_free = true where id = $1`, [it]);
      const g = await v1(`select is_free, deposit_cents as dep, price_from as desde from items where id = $1`, [it]);
      ok(g.is_free && !g.dep && !g.desde, `${x.m}: la marca se queda y el servicio deja de guardar depósito y «desde»`);
      const r = await reserva[x.m](it);
      ok(r.ok, `${x.m}: gratis, se reserva sin tarjeta (${r.numero ?? r.msg?.es})`);
      const o = await v1(`select total_cents as tot, coalesce(deposit_cents, 0) as dep, details->>'gratis' as g, (select count(*)::int from payments p where p.operation_id = o.id) as pagos from operations o where number = $1`, [r.numero]);
      ok(o.tot === 0 && Number(o.dep) === 0 && o.pagos === 0 && o.g === 'true', `${x.m}: total $0, sin depósito y sin cobro, y la reserva lleva la marca (${JSON.stringify(o)})`);
      x.it = it;
      await q(`update operations set status = 'cancelled' where number = $1`, [r.numero]); // cada motor deja 3 solicitudes sin contestar por persona
    }

    console.log('\n2 · Una opción que resta el precio entero');
    const op = (p) => JSON.stringify([{ t: { es: 'Con', en: 'With' }, o: [{ n: { es: 'Cupón de la casa', en: 'House coupon' }, p, m: 0 }, { n: { es: 'Normal', en: 'Regular' }, p: 0, m: 0 }] }]);
    const neg = 'taller-hermanos-pena', it = M.find((x) => x.m === 'auto').it;
    await q(`update items set svc_kind = 'fijo', price_cents = 3000, is_free = false, svc_opts = $2::jsonb where id = $1`, [it, op(-3000)]);
    const pide = (o) => ({ svc: it, opts: { 0: o }, adds: [], z: null, w: null, n: 1 });
    ok((await VI.horasVisita(neg, pide(0), 1, null)) === null, 'al mostrar: con esa opción no hay horas ni total');
    ok((await VI.horasVisita(neg, pide(1), 1, null)) !== null, 'y con la otra opción, sí');
    let r = await reserva.auto(it, { opts: { 0: 0 } });
    ok(!r.ok && !r.tarjeta && /precio válido/.test(r.msg.es) && r.msg.en, `al reservar con la petición directa: se rechaza y se dice por qué (${r.msg.es})`);
    await q(`update items set svc_opts = $2::jsonb where id = $1`, [it, op(-20000)]);
    r = await reserva.auto(it, { opts: { 0: 0 } });
    ok(!r.ok && /precio válido/.test(r.msg.es), 'y también cuando resta más que el precio');

    const panel = (b) => ({ 'next/cache': { revalidatePath() {} }, 'apps/web/lib/panel.ts': { accesoPanel: async () => ({ negocio: { id: b.id, city_id: b.c }, yo: { id: yo }, partes: ['all'] }) }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => ({ id: yo }) }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } });
    const acc = async (f, idn) => cargarApp(`apps/web/app/panel/${f}.ts`, { ...DB, ...panel({ id: idn, c: (await v1(`select city_id as c from businesses where id = $1`, [idn])).c }) });
    const sec = async (b) => (await v1(`select id::text from item_sections where business_id = $1 and module = 'svc' and removed_at is null order by item_sections.id limit 1`, [b])).id;
    const AO = await acc('acciones-oficios', neg), sA = await sec(neg);
    const ofi = (o) => ({ name: 'Diagnóstico', en: 'Diagnostic', desc: '', descEn: '', sec: sA, newSec: '', k: 'fijo', cents: 3000, dur: 60, a: {}, foto: null, visible: true, ...o });
    r = await AO.oficioGuardar(neg, it, ofi({}));
    ok(!r.ok && /\$0 o menos/.test(r.mensaje.es) && /Cupón de la casa/.test(r.mensaje.es) && /\$0 or less/.test(r.mensaje.en), `al guardar uno que ya tiene esa opción: el mensaje nombra la opción (${r.mensaje?.es})`);
    await q(`update items set price_cents = 9000, svc_opts = $2::jsonb where id = $1`, [it, op(-4000)]);
    ok((await AO.oficioGuardar(neg, it, ofi({ cents: 9000 }))).ok, 'con el precio por encima de lo que resta, se guarda');
    ok(!(await AO.oficioGuardar(neg, it, ofi({ cents: 4000 }))).ok, 'y al bajar el precio hasta donde la opción lo deja en $0, no');

    const bel = 'barberia-el-primo', AS = await acc('acciones-servicios', bel), sB = await sec(bel);
    const svc = (o) => ({ name: 'Corte de prueba', en: 'Test cut', desc: '', descEn: '', sec: sB, newSec: '', price: 30, desde: false, dur: 60, buf: 0, foto: null, visible: true, extra: false, hacen: {}, opts: [], ...o });
    const gop = (p) => [{ t: 'Largo', tEn: 'Length', o: [{ n: 'Corto', nEn: 'Short', p, m: 0 }, { n: 'Largo', nEn: 'Long', p: 0, m: 0 }] }];
    r = await AS.servicioGuardar(bel, 'new', svc({ opts: gop(-30) }));
    ok(!r.ok && /\$0 o menos/.test(r.mensaje.es ?? r.mensaje), `Belleza: crear con esa opción, no (${r.mensaje?.es ?? r.mensaje})`);
    r = await AS.servicioGuardar(bel, 'new', svc({ opts: gop(-10) })); ok(r.ok, 'con una que deja precio, sí');
    const nuevo = r.id ?? (await v1(`select id::text from items where business_id = $1 order by items.id desc limit 1`, [bel])).id;
    ok(!(await AS.servicioGuardar(bel, nuevo, svc({ opts: gop(-10), price: 10 }))).ok, 'y bajarle el precio hasta $0, no');

    console.log('\n3 · La marca');
    r = await AS.servicioGuardar(bel, nuevo, svc({ price: 0, gratis: true })); ok(r.ok && (await v1(`select is_free as g from items where id = $1`, [nuevo])).g, 'el dueño la pone desde el editor de servicios');
    for (const [que, o] of [['con opciones que cobran', { opts: gop(5) }], ['con «desde»', { desde: true }]]) { r = await AS.servicioGuardar(bel, nuevo, svc({ price: 0, gratis: true, ...o })); ok(!r.ok, `${que}, no (${r.mensaje?.es ?? r.mensaje})`); }
    const silla = (await v1(`select s.member_id::text as m from staff_services s join items i on i.id = s.item_id where i.business_id = $1 limit 1`, [bel])).m;
    r = await AS.servicioGuardar(bel, nuevo, svc({ price: 0, gratis: true, hacen: { [silla]: 25 } })); ok(!r.ok, `con precio por persona, no (${r.mensaje?.es ?? r.mensaje})`);
    r = await AS.servicioGuardar(bel, nuevo, svc({ price: 25, gratis: true })); ok(!(await v1(`select is_free as g from items where id = $1`, [nuevo])).g, 'con un precio, la misma escritura la apaga');
    r = await AS.servicioGuardar(bel, nuevo, svc({ price: 0 })); ok(!(await v1(`select is_free as g from items where id = $1`, [nuevo])).g, 'un $0 a secas no la pone');
    await q(`update items set price_cents = 0, is_free = true where id = $1`, [nuevo]);
    await q(`insert into staff_services (member_id, item_id, price_cents) values ($1, $2, 2500) on conflict (member_id, item_id) do update set price_cents = 2500`, [silla, nuevo]);
    ok(!(await v1(`select is_free as g from items where id = $1`, [nuevo])).g, 'el precio de una persona la apaga en la base');
    for (const [b, set, que] of [[bel, `module = 'shop'`, 'un producto'], [bel, `is_extra = true`, 'un extra'], ['salon-imperial', `svc_kind = 'unid'`, 'una forma que cobra por unidad'], ['centro-medico-quisqueya', `svc_kind = 'free'`, 'la que solo es gratis sin seguro']]) {
      const z = (await v1(`insert into items (business_id, module, section_id, name, price_cents, svc_kind, duration_min, sell, is_free) values ($1, 'svc', $2, '{"es":"Prueba","en":"Test"}', 0, $3, 60, true, true) returning id::text, is_free as g`, [b, await sec(b), { [bel]: null, 'salon-imperial': 'fijo', 'centro-medico-quisqueya': 'cons' }[b]]));
      await C.query('savepoint forma'); let g; try { g = (await C.query(`update items set ${set} where id = $1 returning is_free as g`, [z.id])).rows[0].g; } catch { g = false; } await C.query('rollback to savepoint forma');
      ok(z.g && g === false, `${que} no puede ser gratis`);
    }
    for (const b of ['taller-hermanos-pena', 'hermanos-diaz-multiservicios']) {
      const A2 = await acc('acciones-servicios', b), antes = await v1(`select svc_opts::text as o, price_cents as c from items where id = $1`, [M.find((x) => x.neg === b).it]);
      r = await A2.servicioGuardar(b, M.find((x) => x.neg === b).it, svc({ sec: await sec(b), opts: gop(-10) }));
      const des = await v1(`select svc_opts::text as o, price_cents as c from items where id = $1`, [M.find((x) => x.neg === b).it]);
      ok(!r.ok && JSON.stringify(antes) === JSON.stringify(des), `${b}: el editor de otros negocios no escribe en Auto ni Hogar (${r.mensaje?.es ?? r.mensaje})`);
    }
    // Lo que lo cuenta: Buscar y El Compa.
    await q(`delete from staff_services where item_id = $1`, [nuevo]);
    await q(`update items set name = '{"es":"Zorzalino gratis","en":"Zorzalino free"}', price_cents = 0, is_free = true, sell = true, sort = -100 where id = $1`, [nuevo]);
    const ci = await v1(`select c.id, st_y(c.center::geometry) as lat, st_x(c.center::geometry) as lng from cities c join businesses b on b.city_id = c.id where b.id = $1`, [bel]), BU = L('buscar'), BP = L('buscar-platos');
    const EN = await BU.entender('zorzalino'), pl = await BP.platos(EN, { punto: { ciudad: ci.id, lat: Number(ci.lat), lng: Number(ci.lng), rad: 60 } });
    ok(pl.items.length === 1 && pl.items[0].cents === 0, 'Buscar lo trae con precio 0 (su tarjeta dice «Gratis»), no «Precio en la ficha»');
    const cn = JSON.stringify(await L('compa/contexto-negocio').contextoNegocio(bel, 'es', ['menu'], null));
    ok(cn.includes('"precio":"Gratis"') && !/"precio":"(desde )?\$0/.test(cn), 'El Compa dice «Gratis»');
  } finally { await C.query('rollback').catch(() => {}); await C.end(); }
}

const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, ESC = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };

async function enElNavegador() {
  // Se miran todos los motores y al final se dicen todos los que fallan (una captura por cada uno, también de los malos).
  const mal = [], ok = (c, m) => { if (c) console.log('  ✓', m); else { console.log('  ✗', m); mal.push(m); } };
  console.log('\n4 · En pantalla');
  const br = await chromium.launch(), cols = 'svc_kind, svc_attrs, svc_opts, price_cents, price_from, deposit_cents, duration_min, sell, is_free', guardados = [];
  try {
    for (const x of [...M, EDITOR_OFICIO]) {
      x.p = sql(`select id from items where business_id = '${x.neg}' and module = 'svc' and removed_at is null and not is_extra order by coalesce(svc_kind = '${x.k ?? ''}', false) desc, items.id limit 1`);
      guardados.push([x.p, sql(`select row_to_json(t) from (select ${cols} from items where id = ${x.p}) t`), sql(`select coalesce(json_agg(json_build_object('m', member_id, 'p', price_cents)), '[]') from staff_services where item_id = ${x.p}`)]);
      sql(`update staff_services set price_cents = null where item_id = ${x.p};${x.m === 'belleza' ? ` insert into staff_services (member_id, item_id) values ('${silla()}', ${x.p}) on conflict do nothing;` : ''} update items set svc_kind = ${x.k ? `'${x.k}'` : 'null'}, svc_attrs = '${x.a ?? '{}'}', svc_opts = '[]', price_cents = 0, is_free = true, duration_min = 60, sell = true where id = ${x.p}`);
    }
    for (const [d, op] of [['telefono', TEL], ['escritorio', ESC]]) {
      const cx = await br.newContext({ ...op, locale: 'es-US' }), p = await cx.newPage(); await entrar(p, CLIENTA);
      for (const x of M) {
        for (const [que, u] of [['pagina', `/n/${x.neg}?tab=svc`], ['reserva', x.url(x.neg, x.p)]]) {
          await p.goto(B + u, { waitUntil: 'networkidle' });
          if (que === 'reserva') ok(p.url().includes(x.url(x.neg, x.p)), `${x.m}, ${d}: la reserva abre`);
          ok(await espera(async () => /Gratis|gratis/.test(await texto(p))), `${x.m}, ${d}: su ${que} dice «Gratis»`);
          const t = await texto(p), malo = /(?:desde )?\$0(?![\d.,]*[1-9])(?!\.\d)/i.exec(t);
          if (que === 'reserva') ok(!malo, `${x.m}, ${d}: la ${que} no dice «$0»${malo ? ` (${t.slice(Math.max(0, malo.index - 60), malo.index + 30)})` : ''}`);
          if (que === 'pagina') await p.getByText('Gratis', { exact: true }).first().scrollIntoViewIfNeeded().catch(() => {});
          ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${x.m}, ${d}: nada se sale del ancho`);
          await p.waitForTimeout(300); await p.screenshot({ path: path.join(CAP, `${x.m}-${que}-${d}.png`) });
        }
      }
      await cx.close();
      for (const [x, tel] of [[M[0], '5705550166'], [M.find((z) => z.m === 'profesionales'), '5705550166'], [EDITOR_OFICIO, '5705550222']]) {
        const neg = x.neg;
        const c2 = await br.newContext({ ...op, locale: 'es-US' }), q = await c2.newPage(); await entrar(q, tel);
        await q.goto(`${B}/panel/${neg}/vendes/servicios?det=${x === EDITOR_OFICIO ? 'of' : 'svc'}:${x.p}`, { waitUntil: 'networkidle' });
        ok(await espera(async () => (await texto(q)).includes('se reserva sin depósito')), `${neg}, ${d}: el editor muestra el interruptor «Gratis» encendido`);
        await q.getByText('se reserva sin depósito').first().scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {}); await q.waitForTimeout(400);
        await q.screenshot({ path: path.join(CAP, `editor-${x.m}-${d}.png`) }); await c2.close();
      }
    }
  } finally {
    for (const [idn, j, s] of guardados) { const e = (t) => t.replace(/'/g, "''"); sql(`update items i set (${cols}) = (select ${cols} from json_populate_record(null::items, '${e(j)}')) where id = ${idn}; update staff_services s set price_cents = z.p from json_to_recordset('${e(s)}') z(m uuid, p int) where s.item_id = ${idn} and s.member_id = z.m; delete from staff_services s where s.item_id = ${idn} and not exists (select 1 from json_to_recordset('${e(s)}') z(m uuid) where z.m = s.member_id)`); }
    await br.close();
  }
  if (mal.length) throw new Error(`ASSERT ${mal.length} en pantalla: ${mal.join(' · ')}`);
  ok(guardados.every(([idn, j]) => sql(`select row_to_json(t) from (select ${cols} from items where id = ${idn}) t`) === j), 'los servicios quedaron como estaban');
}

(async () => { if (process.env.SOLO !== 'pantalla') await enLaBase(); if (process.env.SOLO !== 'base') await enElNavegador(); console.log('\nOK gratis-motores'); })().catch((e) => { console.error('✗', e.message, e.stack?.split('\n').slice(1, 6).join('\n')); process.exit(1); });
