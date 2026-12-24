// 21 dic (catálogo abierto, CA-2a, migración 0521; cambios 1 y 2 de la revisión de docs/diseno/plan/catalogo-abierto.md; dinero) · «Sin precio no se
// vende» en toda categoría con catalog_on, no solo en Auto. SQL directo + el SERVIDOR real (apps/web/lib/visible-publico.ts y las acciones del panel
// acciones-servicios.ts y acciones-oficios.ts, cargadas con pruebas/lib/ts-servidor.cjs con su sesión y sus permisos de verdad), todo en UNA transacción
// que se deshace al final: la categoría de prueba (NEG-PRUEBACA) la crea esta prueba y NEG-HOGAR se enciende solo dentro de la transacción.
//   1. Con catalog_on apagado, como hoy: un servicio de subcategoría a $0 sale (SERVICIO_VIVO), los conteos van por el JSON y «Mostrar» lo deja.
//      Un plato o producto de plantilla a $0 no sale en ninguna categoría (la regla del disparador de la 0519, que los predicados repiten).
//   2. Con catalog_on encendido: el servicio a $0 (por subcategoría o solo por plantilla) no sale ni cuenta (SERVICIOS_CONTADOS, perfil_fuerza);
//      el diagnóstico con su precio aparte y el servicio propio sin subcategoría sí; servicioVisible y servicioGuardar lo rechazan; con precio sale y cuenta.
//   3. Plato y producto de plantilla: a $0 no salen (PLATO_VIVO, PRODUCTO_MERCADO_VIVO); con precio, sí. Arreglo de CA-5 (0522): lo propio del alta
//      (subcategoría, sin plantilla) tampoco sale a $0, la base no deja venderlo y su copia (platoDuplicar) sigue oculta.
//   4. oficioGuardar (Hogar): con catalog_on apagado guarda visible un servicio a $0 (como hoy); encendido lo rechaza; oculto sí lo guarda.
//   5. catalogo_encendido lee la tabla, no la vista: con la subcategoría apagada, el servicio a $0 sigue sin salir.
// Uso: PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/cat-abierto-precio.cjs
const path = require('path'), crypto = require('crypto');
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telNuevo } = require('../lib/telefono-libre.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);
const PONLE = 'Ponle tu precio para que salga en tu página.';

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  let sp = 0;
  const conSp = async (f) => { const n = `cap_${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p));
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  // La base de la app (lib/db.ts) sobre ESTA transacción: tx() es un savepoint; connect() traduce begin/commit/rollback a savepoints.
  const conexion = async () => {
    let abierto = null;
    return {
      async query(t, p) {
        if (t === 'begin') { abierto = `capc_${++sp}`; await C.query(`savepoint ${abierto}`); return { rows: [], rowCount: 0 }; }
        if (t === 'commit') { if (abierto) await C.query(`release savepoint ${abierto}`); abierto = null; return { rows: [], rowCount: 0 }; }
        if (t === 'rollback') { if (abierto) { await C.query(`rollback to savepoint ${abierto}`); await C.query(`release savepoint ${abierto}`); } abierto = null; return { rows: [], rowCount: 0 }; }
        return C.query(t, p);
      },
      release() {},
    };
  };
  const tx = (f) => conSp(() => f(C));
  const B = { db: () => ({ query: q, connect: conexion }), tx, enTx: (cx, f) => (cx ? f(cx) : tx(f)), txAuditada: (al, f) => tx(async (c) => { const r = await f(c); if (r.ok && al) await al(c, r); return r; }) };
  // Las acciones REALES del panel, como pruebas/lib/panel-acciones.cjs (cookie y origen de mentira; avisos reales con solo el SMS de mentira), con esta base.
  const jar = { tl_s: null };
  const cabeceras = new Map([['origin', 'http://pruebas.local'], ['host', 'pruebas.local'], ['user-agent', 'pruebas-ca2a']]);
  const nextHeaders = { cookies: async () => ({ get: (n) => (jar[n] ? { value: jar[n] } : undefined), set: (n, v) => { jar[n] = v; }, delete: (n) => { delete jar[n]; } }), headers: async () => cabeceras };
  const av = cargarApp('apps/web/lib/avisos.ts', { 'apps/web/lib/db.ts': B, 'apps/web/lib/app-nativa-comun.ts': { leerRotulo: () => null }, 'apps/web/lib/sms.ts': { enviarSms: async () => null }, 'apps/web/lib/entorno.ts': { MODO_SMS: 'pruebas' } });
  const stubs = { 'next/headers': nextHeaders, 'apps/web/lib/db.ts': B, 'apps/web/lib/avisos.ts': av, 'apps/web/lib/app-nativa-comun.ts': { leerRotulo: () => null } };
  const SV = cargarApp('apps/web/app/panel/acciones-servicios.ts', stubs), OFI = cargarApp('apps/web/app/panel/acciones-oficios.ts', stubs), MENU = cargarApp('apps/web/app/panel/acciones-menu.ts', stubs);
  const VP = cargar('apps/web/lib/visible-publico.ts');
  const sale = async (pred, id) => (await v1(`select (${pred('i')}) as v from items i where i.id = $1::bigint`, [id])).v;
  const contados = async (b) => (await v1(`select ${VP.SERVICIOS_CONTADOS('b')} as n from businesses b where b.id = $1`, [b])).n;
  const fuerza = async (b) => (await v1(`select perfil_fuerza($1) as f`, [b])).f;
  const msg = (r) => (r && r.mensaje ? r.mensaje.es : r && r.ok ? 'ok' : JSON.stringify(r));
  try {
    await C.query('begin');
    const CAT = 'NEG-PRUEBACA', SUB = 'NEG-PRUEBACA-01';
    await q(`insert into categories (id, sort, name, short) values ($1, 99, '{"es": "Prueba CA", "en": "Test CA"}', '{"es": "Prueba", "en": "Test"}')`, [CAT]);
    await q(`insert into subcategories (id, category_id, sort, name) values ($1, $2, 1, '{"es": "Sub prueba", "en": "Test sub"}')`, [SUB, CAT]);
    const tpl = async (key, cols, vals) => (await v1(`insert into service_templates (subcategory_id, key, name${cols}) values ($1, $2, '{"es": "Plantilla"}'${vals}) returning id::text as id`, [SUB, key])).id;
    const tSvc = await tpl('svc_ca', ', svc_kind', ", 'fijo'"), tMenu = await tpl('menu_ca', ', module', ", 'menu'"), tShop = await tpl('shop_ca', ', module, unit, shop_kind', ", 'shop', 'u', 'unid'");
    const dueno = (await v1(`insert into users (phone, first_name, last_name) values ($1, 'Duena', 'Ca2a') returning id::text as id`, [await telNuevo(v1)])).id;
    const negocio = async (cat, subs) => {
      const id = `ca2a-${crypto.randomBytes(5).toString('hex')}`;
      await q(`insert into businesses (id, city_id, category_id, name, status, subcategory_ids, owner_user_id) values ($1, 'hzl', $2, 'Prueba CA-2a', 'active', $3::text[], $4)`, [id, cat, subs, dueno]);
      await q(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2, 'owner', 'Duena', 'active')`, [id, dueno]);
      await q(`insert into business_stats_cache (business_id) values ($1) on conflict do nothing`, [id]);
      return id;
    };
    const N = await negocio(CAT, [SUB]);
    const token = crypto.randomBytes(32).toString('base64url');
    await q(`insert into sessions (user_id, token_hash, expires_at) values ($1, $2, now() + interval '1 day')`, [dueno, crypto.createHash('sha256').update(token).digest('hex')]);
    jar.tl_s = token;
    const sec = (await v1(`insert into item_sections (business_id, module, name, sort) values ($1, 'svc', '{"es": "Servicios", "en": "Services"}', 0) returning id::text as id`, [N])).id;
    const item = async (mod, o) => (await v1(`insert into items (business_id, module, section_id, name, price_cents, duration_min, sell, status, subcategory_id, template_id, svc_kind, svc_attrs, unit, shop_kind)
        values ($1, $2, $3, '{"es": "Artículo CA", "en": "Item CA"}', $4, 30, $5, 'live', $6, $7::bigint, $8, $9::jsonb, coalesce($10, 'u'), $11) returning id::text as id`,
      [N, mod, mod === 'svc' ? sec : null, o.precio ?? 0, o.sell ?? true, o.sub ?? null, o.tpl ?? null, mod === 'svc' ? o.k ?? 'fijo' : null, JSON.stringify(o.a ?? {}), o.unit ?? null, o.sk ?? null])).id;
    // Un servicio a $0 por subcategoría y plantilla (a la venta: «aunque algo lo hubiera dejado»), uno solo por plantilla, un diagnóstico con su precio
    // aparte, uno propio sin subcategoría; un plato y un producto de plantilla a $0 (sin vender: el disparador de la 0519 no deja venderlos a $0).
    const s1 = await item('svc', { sub: SUB, tpl: tSvc }), s2 = await item('svc', { tpl: tSvc }), s3 = await item('svc', { sub: SUB, k: 'diag', a: { alt: 3000 } }), s4 = await item('svc', {});
    const m1 = await item('menu', { tpl: tMenu, sell: false }), p1 = await item('shop', { tpl: tShop, sell: false, unit: 'u', sk: 'unid' });
    const m0 = await item('menu', { sell: true }); // un plato propio a $0 (sin plantilla): como antes
    // Lo propio del alta (escrito a mano al publicar): con su subcategoría, sin plantilla, a $0 y sin vender (lib/onb/alta-catalogo.ts altaCatalogo).
    const m2 = await item('menu', { sub: SUB, sell: false }), p2 = await item('shop', { sub: SUB, sell: false, unit: 'u', sk: 'unid' });

    parte('1 · catalog_on apagado: la regla es la misma (22 dic, hallazgo E: apagar la categoría no deja salir ni reservar a $0)');
    ok(!(await v1(`select catalog_on from categories where id = $1`, [CAT])).catalog_on, 'la categoría de prueba nace con catalog_on apagado');
    ok(await sale(VP.SERVICIO_VIVO, s1) === false, 'un servicio de subcategoría a $0 no sale (SERVICIO_VIVO), aunque la categoría esté apagada');
    ok(await sale(VP.SERVICIO_VIVO, s2) === false, 'uno solo por plantilla a $0, tampoco');
    ok(await sale(VP.SERVICIO_VIVO, s3) === true && await sale(VP.SERVICIO_VIVO, s4) === true, 'el diagnóstico con su precio aparte y el propio sin subcategoría, sí');
    ok(await contados(N) === 2, `SERVICIOS_CONTADOS cuenta las filas que se ven, no el JSON (2): ${await contados(N)}`);
    ok(await sale(VP.PLATO_VIVO, m1) === false && await sale(VP.PRODUCTO_MERCADO_VIVO, p1) === false, 'un plato y un producto de plantilla a $0 no salen en ninguna categoría (regla de la 0519)');
    ok(await sale(VP.PLATO_VIVO, m0) === true, 'un plato propio a $0 (sin plantilla) sale, como antes');
    await q(`update items set sell = false where id = $1::bigint`, [s1]);
    let r = await SV.servicioVisible(N, s1, true);
    ok(r && r.ok === false && msg(r) === PONLE, `«Mostrar» un servicio a $0 se rechaza también con la categoría apagada (${msg(r)})`);
    await q(`update items set sell = true where id = $1::bigint`, [s1]);
    // Auto: apagar la experiencia no cambia ni lo que sale ni la cuenta ni la fuerza de ningún taller.
    const autos = async () => JSON.stringify((await q(`select b.id, ${VP.SERVICIOS_CONTADOS('b')} as n, perfil_fuerza(b.id) as f, (select count(*)::int from items i where i.business_id = b.id and ${VP.SERVICIO_VIVO('i')}) as v
        from businesses b where b.category_id = 'NEG-AUTO' order by b.id`)).rows);
    const TA = (await v1(`select b.id from businesses b where b.category_id = 'NEG-AUTO' and b.status = 'active' order by b.id limit 1`)).id;
    await q(`insert into items (business_id, module, name, price_cents, duration_min, sell, status, subcategory_id, svc_kind, svc_attrs) values ($1, 'svc', '{"es": "Frenos CA"}', 0, 30, true, 'live', 'NEG-AUTO-01', 'fijo', '{}'::jsonb)`, [TA]);
    const antesA = await autos();
    await q(`update categories set catalog_on = false where id = 'NEG-AUTO'`);
    const despA = await autos();
    ok(antesA === despA && JSON.parse(antesA).length > 0, `apagar Auto no cambia lo visible, la cuenta ni la fuerza de sus ${JSON.parse(antesA).length} negocios`);
    await q(`update categories set catalog_on = true where id = 'NEG-AUTO'`);
    const f0 = await fuerza(N);

    parte('2 · catalog_on encendido: el servicio sin precio no sale ni cuenta');
    await q(`update categories set catalog_on = true where id = $1`, [CAT]);
    ok(await sale(VP.SERVICIO_VIVO, s1) === false, 'el servicio de subcategoría a $0 (y a la venta) no sale');
    ok(await sale(VP.SERVICIO_VIVO, s2) === false, 'el que solo tiene plantilla a $0 tampoco');
    ok(await sale(VP.SERVICIO_VIVO, s3) === true, 'el diagnóstico con su precio aparte sí sale');
    ok(await sale(VP.SERVICIO_VIVO, s4) === true, 'el servicio propio sin subcategoría ni plantilla sí sale');
    ok(await contados(N) === 2, `SERVICIOS_CONTADOS cuenta solo lo que se ve (2: diagnóstico y propio): ${await contados(N)}`);
    const f1 = await fuerza(N);
    ok(f1 === f0, `perfil_fuerza: con 2 servicios a la vista no suma los 12 (${f0} → ${f1})`);
    r = await SV.servicioVisible(N, s1, true);
    ok(r && r.ok === false && msg(r) === PONLE, `servicioVisible rechaza mostrarlo sin precio (${msg(r)})`);
    await q(`update items set sell = false where id = $1::bigint`, [s2]);
    r = await SV.servicioVisible(N, s2, true);
    ok(r && r.ok === false && msg(r) === PONLE, `servicioVisible rechaza el que solo tiene plantilla (${msg(r)})`);
    ok(!(await v1(`select sell from items where id = $1::bigint`, [s2])).sell, 'y sigue sin venderse');
    const form = (o) => ({ name: 'Servicio CA', en: 'Service CA', desc: '', descEn: '', sec, newSec: '', price: 0, desde: false, dur: 30, buf: 0, foto: null, visible: true, extra: false, hacen: { x: 1 }, opts: [], ...o });
    r = await SV.servicioGuardar(N, s1, form({}));
    ok(r && r.ok === false && msg(r) === PONLE, `servicioGuardar lo rechaza visible a $0 (aunque «hacen» tenga precio) (${msg(r)})`);
    r = await SV.servicioGuardar(N, s1, form({ visible: false }));
    ok(r && r.ok === true, `oculto a $0 sí lo guarda (${msg(r)})`);
    r = await SV.servicioGuardar(N, s1, form({ price: 25 }));
    ok(r && r.ok === true, `con precio lo guarda visible (${msg(r)})`);
    ok(await sale(VP.SERVICIO_VIVO, s1) === true, 'con precio sale');
    ok(await contados(N) === 3, `y cuenta (3): ${await contados(N)}`);
    const f2 = await fuerza(N);
    ok(f2 === f1 + 12, `perfil_fuerza suma los 12 de 3 servicios a la vista (${f1} → ${f2})`);

    parte('3 · Plato y producto de plantilla');
    ok(await sale(VP.PLATO_VIVO, m1) === false, 'el plato de plantilla a $0 no sale (PLATO_VIVO)');
    ok(await sale(VP.PRODUCTO_MERCADO_VIVO, p1) === false, 'el producto de plantilla a $0 no sale (PRODUCTO_MERCADO_VIVO)');
    await q(`update items set price_cents = 1299, sell = true where id = any($1::bigint[])`, [[m1, p1]]);
    ok(await sale(VP.PLATO_VIVO, m1) === true && await sale(VP.PRODUCTO_MERCADO_VIVO, p1) === true, 'con precio, los dos salen');
    ok(await sale(VP.PLATO_VIVO, m2) === false && await sale(VP.PRODUCTO_MERCADO_VIVO, p2) === false, 'menu y shop · lo propio del alta (subcategoría, sin plantilla) a $0 no sale');
    for (const [x, m] of [[m2, 'el plato'], [p2, 'el producto']]) {
      let cod = null; try { await q(`update items set sell = true where id = $1::bigint`, [x]); } catch (e) { cod = e.code; }
      ok(cod === '23514', `la base no deja vender a $0 ${m} propio del alta (0522: ${cod})`);
    }
    let cod2 = null; try { await q(`update items set subcategory_id = $2 where id = $1::bigint`, [m0, SUB]); } catch (e) { cod2 = e.code; }
    ok(cod2 === '23514', `ponerle subcategoría a un plato a $0 y a la venta también lo rechaza (el disparador mira subcategory_id: ${cod2})`);
    const dup = await MENU.platoDuplicar(N, m2);
    ok(dup && dup.ok === true && dup.id && await sale(VP.PLATO_VIVO, dup.id) === false, `duplicar un plato propio del alta sin precio: la copia sigue oculta (${msg(dup)})`);
    await q(`update items set price_cents = 850, sell = true where id = any($1::bigint[])`, [[m2, p2]]);
    ok(await sale(VP.PLATO_VIVO, m2) === true && await sale(VP.PRODUCTO_MERCADO_VIVO, p2) === true, 'con precio, lo propio también sale');

    parte('4 · oficioGuardar (Hogar)');
    const hs = (await v1(`select id from subcategorias_vivas where category_id = 'NEG-HOGAR' order by id limit 1`)).id;
    const H = await negocio('NEG-HOGAR', [hs]);
    const of = (o) => ({ name: 'Visita CA', en: 'Visit CA', desc: '', descEn: '', sec: '', newSec: 'Visitas', k: 'visita', cents: 0, dur: 60, a: {}, foto: null, visible: true, subcategory_id: hs, ...o });
    const hogarOn = (await v1(`select catalog_on from categories where id = 'NEG-HOGAR'`)).catalog_on;
    ok(hogarOn === false, 'NEG-HOGAR tiene catalog_on apagado (hoy)');
    r = await OFI.oficioGuardar(H, 'new', of({}));
    ok(r && r.ok === false && msg(r) === PONLE, `apagado: también rechaza visible a $0 una visita ligada a su subcategoría (${msg(r)})`);
    await q(`update categories set catalog_on = true where id = 'NEG-HOGAR'`);
    r = await OFI.oficioGuardar(H, 'new', of({}));
    ok(r && r.ok === false && msg(r) === PONLE, `encendido: la rechaza visible a $0 (${msg(r)})`);
    r = await OFI.oficioGuardar(H, 'new', of({ visible: false }));
    ok(r && r.ok === true, `oculta sí la guarda (${msg(r)})`);
    r = await OFI.oficioGuardar(H, 'new', of({ cents: 4500 }));
    ok(r && r.ok === true, `con precio, visible (${msg(r)})`);
    r = await OFI.oficioGuardar(H, 'new', of({ subcategory_id: null }));
    ok(r && r.ok === true, `sin subcategoría (servicio propio) a $0, visible, como hoy (${msg(r)})`);

    parte('4b · «Gratis» lo marca el negocio (decisión CZ, 0531)');
    const of0 = of, fil = async (id) => v1(`select is_free as g, sell, price_cents as c, svc_attrs as a from items where id = $1::bigint`, [id]), et = async () => (await v1(`select filter_values as f from businesses where id = $1`, [H])).f.includes('presfree');
    await q(`delete from items where business_id = $1`, [H]);
    for (const k of ['pres', 'visita']) {
      const sk = (await v1(`select subcategory_id as id from subcategory_profiles where subcategory_id like 'NEG-HOGAR-%' and kinds @> array[$1] order by 1 limit 1`, [k])).id, of = (o) => of0({ subcategory_id: sk, ...o });
      await q(`update businesses set subcategory_ids = array[$2] where id = $1`, [H, sk]);
      r = await OFI.oficioGuardar(H, 'new', of({ k, gratis: false }));
      ok(r.ok === false && msg(r) === PONLE, `${k} a $0 sin la marca: no sale (${msg(r)})`);
      r = await OFI.oficioGuardar(H, 'new', of({ k, gratis: true, a: { cred: true, free: true } }));
      const x = r.ok ? await fil(r.id) : {};
      ok(r.ok && x.g && x.sell && x.c === 0 && !x.a.cred && !x.a.free && await sale(VP.SERVICIO_VIVO, r.id) && await et(), `${k} marcado «Gratis»: sale, sin «se descuenta», y el negocio entra al filtro «Presupuesto gratis»`);
      const id = r.id;
      r = await OFI.oficioGuardar(H, id, of({ k })); ok(r.ok && (await fil(id)).g, 'editar sin decir nada conserva la marca');
      r = await SV.servicioVisible(H, id, false); const r2 = await SV.servicioVisible(H, id, true); ok(r.ok && r2.ok && await sale(VP.SERVICIO_VIVO, id), '«Ocultar» y «Mostrar» no la pierden');
      r = await OFI.oficioGuardar(H, id, of({ k, gratis: false })); ok(r.ok === false && msg(r) === PONLE, 'quitarla sin poner precio se rechaza');
      r = await OFI.oficioGuardar(H, id, of({ k, gratis: true, cents: 5000 })); ok(r.ok && !(await fil(id)).g && await sale(VP.SERVICIO_VIVO, id), 'con precio, el precio manda y la marca se apaga');
      r = await OFI.oficioGuardar(H, id, of({ k, gratis: true })); ok(!r.ok && r.confirma?.length === 1 && r.confirma[0].antes === 5000 && r.confirma[0].ahora === 0 && (await fil(id)).c === 5000, 'pasar un precio a «Gratis» se confirma antes: sin eso no cambia'); // 24 dic (ADM-10)
      r = await OFI.oficioGuardar(H, id, of({ k, gratis: true }), r.confirma); await q(`update items set price_cents = 4500 where id = $1::bigint`, [id]); await q(`update items set price_cents = 0 where id = $1::bigint`, [id]);
      ok(r.ok && !(await fil(id)).g && !(await sale(VP.SERVICIO_VIVO, id)), 'la base: un precio la apaga y volver a $0 no la devuelve');
      await q(`delete from items where id = $1::bigint`, [id]);
    }
    await q(`update businesses set subcategory_ids = array[$2] where id = $1`, [H, hs]);
    r = await OFI.oficioGuardar(H, 'new', of({ k: 'emer', cents: 5000, gratis: true })); ok(r.ok === false && /no puede ser gratis/.test(msg(r)), `una emergencia no se marca gratis (${msg(r)})`);
    r = await OFI.oficioGuardar(H, 'new', of({ gratis: true, a: { x: [{ n: { es: 'Llave', en: '' }, p: 4500, m: 0 }] } })); ok(r.ok === false && /extras/.test(msg(r)), `ni lleva extras con precio (${msg(r)})`);
    r = await OFI.oficioGuardar(H, 'new', of({ subcategory_id: null })); ok(r.ok && !(await fil(r.id)).g, 'un servicio propio sin subcategoría sigue como antes: a $0 sale y no lleva marca');
    r = await OFI.oficioGuardar(H, 'new', of({ subcategory_id: null, gratis: true })); ok(r.ok && (await fil(r.id)).g, 'y si su dueño lo marca «Gratis», la lleva (0536)');
    { const { depositoDe } = cargarApp('apps/web/lib/total-servicio.ts', stubs), pol = { dep: 5000, kinds: [], min: null, big: null, bigOver: null };
      ok(depositoDe(pol, { k: 'pres', a: {}, gratis: true }, 0, []) === 0 && depositoDe(pol, { k: 'pres', a: {} }, 0, []) === 5000, 'lo gratis no retiene depósito; lo demás, como hoy'); }

    parte('5 · La tabla, no la vista');
    await q(`update items set price_cents = 0 where id = $1::bigint`, [s1]);
    await q(`update subcategories set status = 'off' where id = $1`, [SUB]);
    ok(await sale(VP.SERVICIO_VIVO, s1) === false, 'con la subcategoría apagada, el servicio a $0 sigue sin salir');

    parte('6 · tienePrecio es la regla de la base, en cada motor y cada forma de cobrar (hallazgo F)');
    const KS = cargarApp('apps/web/lib/catalogo-kinds.ts', stubs), OF = cargarApp('apps/web/lib/oficios.ts', stubs);
    const ATT = [{}, { alt: 3000 }, { alt: 0 }, { rng: [5000, 9000] }, { sz: [2000, 3000, 4000] }, { seg: ['medicaid'] }, { seg: [] }, { seg: [null] }], casos = [];
    for (const cat of [...Object.keys(KS.KINDS_CAT), 'NEG-BELL', 'NEG-TIENDA']) for (const k of new Set([...KS.kindsDe(cat), 'fijo', 'diag', 'cotiza', 'lav'])) for (const cents of [0, 5000]) for (const a of ATT) for (const dur of [null, 30]) for (const g of [false, true])
      casos.push({ n: casos.length, cat, k, cents, a, dur, g, ts: OF.tienePrecio(cat, k, cents, dur, a, g) });
    const base = new Map((await q(`select i.n, (${VP.CON_PRECIO_CATALOGO('i')}) as v from (select x.n, x.cents as price_cents, 'S'::text as subcategory_id, null::bigint as template_id, x.k as svc_kind, x.a as svc_attrs, x.g as is_free, (select z.id from businesses z where z.category_id = x.cat limit 1) as business_id
        from jsonb_to_recordset($1::jsonb) as x(n int, cat text, k text, cents int, a jsonb, g boolean)) i`, [JSON.stringify(casos)])).rows.map((x) => [x.n, x.v]));
    const otras = casos.filter((x) => x.cat !== 'NEG-AUTO'), autoC = casos.filter((x) => x.cat === 'NEG-AUTO');
    const dif = otras.filter((x) => x.ts !== base.get(x.n));
    // KE (24 dic) · La excepción de Doctores, y solo ella: a $0 y sin la marca «Gratis», salen «se cotiza» y «gratis con tu seguro» con algún seguro; nada más, y en ninguna otra categoría.
    const ke = otras.filter((x) => !x.g && x.cents === 0 && !(x.k === 'diag' && x.a.alt > 0) && base.get(x.n)), debe = otras.filter((x) => x.cat === 'NEG-SALUD' && !x.g && x.cents === 0 && (x.k === 'cotiza' || (x.k === 'free' && x.a.seg?.[0])));
    ok(await v1(`select 1 as v from businesses where category_id = 'NEG-SALUD' limit 1`) && debe.length > 5 && ke.length === debe.length && ke.every((x) => debe.includes(x)), `sin precio solo sale lo de Doctores que lo dice (${ke.length} de ${debe.length})`);
    ok(otras.length > 500 && !dif.length, `fuera de Auto, el código y la base dicen lo mismo en ${otras.length} combinaciones${dif.length ? ` (no: ${JSON.stringify(dif.slice(0, 3))})` : ''}`);
    const flojos = autoC.filter((x) => x.ts && !base.get(x.n));
    ok(autoC.length > 50 && !flojos.length, `en Auto, lo que el código da por bueno la base también (${autoC.length})${flojos.length ? ` (no: ${JSON.stringify(flojos.slice(0, 3))})` : ''}`);
    // Lo que el validador de Auto deja guardar con precio (limpiarOficio) tiene precio en los dos lados.
    const forma = { fijo: { cents: 4500 }, desde: { cents: 4500 }, goma: { cents: 4500 }, insp: { cents: 4500 }, diag: { cents: 0, a: { alt: 3000 } }, cotiza: { cents: 0, a: { rng: [5000, 9000] } }, lav: { cents: 0, a: { sz: [2000, 3000, 4000] } }, grua: { cents: 9000 } };
    const guard = OF.KINDS.auto.map((k) => { const v = OF.limpiarOficio('auto', { k, dur: 30, ...forma[k] }); return { k, ok: v.ok, ts: v.ok && OF.tienePrecio('NEG-AUTO', v.v.k, v.v.cents, v.v.dur, v.v.a), v: v.ok ? v.v : null }; });
    const enBase = []; for (const g of guard.filter((z) => z.v)) enBase.push((await v1(`select (${VP.CON_PRECIO_CATALOGO('i')}) as v from (select $1::int as price_cents, 'S'::text as subcategory_id, null::bigint as template_id, $2::text as svc_kind, $3::jsonb as svc_attrs, false as is_free, null::text as business_id) i`, [g.v.cents, g.v.k, JSON.stringify(g.v.a)])).v);
    ok(guard.length > 5 && guard.every((g) => g.ok && g.ts) && enBase.every(Boolean), `cada forma de Auto con su precio pasa en los dos lados (${guard.map((g) => g.k).join(', ')})`);
    for (const cat of ['NEG-TRANS', 'NEG-FIESTA']) ok(OF.tienePrecio(cat, 'cotiza', 12000, 30, {}) === true && OF.tienePrecio(cat, 'cotiza', 0, 30, {}) === false, `${cat}: «cotiza» con su «desde» tiene precio sin rango; a $0, no`);
    ok(OF.tienePrecio('NEG-AUTO', 'cotiza', 12000, 30, {}) === false && OF.tienePrecio('NEG-AUTO', 'lav', 12000, 30, {}) === false, 'Auto: «cotiza» sin rango y «lavado» sin tamaños siguen sin tener precio');

    parte('6b · Doctores, «Pregunta el precio» (decisión KE): el panel, la página y la fuerza, con cada límite');
    const KD = await negocio('NEG-SALUD', ['NEG-SALUD-01']);
    const filaD = async (neg, k, a, sell = false) => (await v1(`insert into items (business_id, module, name, price_cents, duration_min, sell, status, subcategory_id, svc_kind, svc_attrs) values ($1, 'svc', '{"es": "Servicio KE", "en": "KE service"}', 0, 30, $2, 'live', 'NEG-SALUD-01', $3, $4::jsonb) returning id::text as id`, [neg, sell, k, JSON.stringify(a)])).id;
    const fD0 = await fuerza(KD), si = [await filaD(KD, 'cotiza', {}), await filaD(KD, 'free', { seg: ['medicaid'] }), await filaD(KD, 'free', { seg: ['medicare', 'chip'] })];
    for (const id of si) { r = await SV.servicioVisible(KD, id, true); ok(r && r.ok === true && await sale(VP.SERVICIO_VIVO, id) === true, `«se cotiza» o «gratis con tu seguro» con seguros, sin precio: se muestra y sale (${msg(r)})`); }
    ok(await contados(KD) === 3 && await fuerza(KD) === fD0 + 12, 'los 3 cuentan en la página y en la fuerza del perfil');
    for (const [k, at, q1] of [['free', {}, 'gratis con tu seguro, sin ningún seguro'], ['free', { seg: [] }, 'gratis con tu seguro, con la lista vacía'], ['cons', { seg: ['medicaid'] }, 'una consulta a $0'], ['proc', {}, 'un precio fijo a $0']]) {
      const id = await filaD(KD, k, at); r = await SV.servicioVisible(KD, id, true); await q(`update items set sell = true where id = $1::bigint`, [id]);
      ok(r && r.ok === false && msg(r) === PONLE && await sale(VP.SERVICIO_VIVO, id) === false, `${q1}: ni se muestra ni sale (${msg(r)})`);
    }
    ok(await contados(KD) === 3, 'y no cuentan');
    for (const [k, at] of [['cotiza', {}], ['free', { seg: ['medicaid'] }]]) {
      const id = await filaD(N, k, at); r = await SV.servicioVisible(N, id, true); await q(`update items set sell = true where id = $1::bigint`, [id]);
      ok(r && r.ok === false && msg(r) === PONLE && await sale(VP.SERVICIO_VIVO, id) === false, `el mismo «${k}» en otra categoría: ni se muestra ni sale`);
      await q(`delete from items where id = $1::bigint`, [id]);
    }

    parte('7 · El lote del panel: ni un precio inventado ni un lote caído (hallazgos A y B)');
    await q(`update subcategories set status = 'on' where id = $1`, [SUB]);
    const secM = (await v1(`insert into item_sections (business_id, module, name, sort) values ($1, 'menu', '{"es": "Platos"}', 0) returning id::text as id`, [N])).id;
    const plato = async (precio, sub, sell = false) => (await v1(`insert into items (business_id, module, section_id, name, price_cents, sell, status, subcategory_id) values ($1, 'menu', $2, '{"es": "Plato lote"}', $3, $4, 'live', $5) returning id::text as id`, [N, secM, precio, sell, sub])).id;
    const L1 = await plato(1000, null), L2 = await plato(0, SUB), L3 = await plato(0, null), L4 = await plato(850, SUB);
    const de = async (id) => v1(`select price_cents as c, sell, channels as ch from items where id = $1::bigint`, [id]);
    for (const [v, esp] of [['p5', 1050], ['p10', 1150], ['a50', 1200], ['a100', 1300], ['m100', 1200]]) {
      const x = await MENU.platosLote(N, [L1, L2, L3], 'price', v);
      ok(x.ok && x.fuera === 2 && x.aviso.es === 'Ponle precio a 2 primero.' && x.aviso.en === 'Set a price on 2 first.' && (await de(L1)).c === esp && (await de(L2)).c === 0 && (await de(L3)).c === 0,
        `precio ${v}: el que tiene precio cambia ($${esp / 100}) y los 2 a $0 siguen a $0 (fuera: ${x.fuera})`);
    }
    let x7 = await MENU.platosLote(N, [L2, L3], 'price', 'a100');
    ok(x7.ok === false && msg(x7) === 'Ponle precio a 2 primero.' && (await de(L2)).c === 0, `todos a $0: no cambia nada y se dice (${msg(x7)})`);
    x7 = await MENU.platosLote(N, [L1, L2, L4], 'ch', 'ambos');
    ok(x7.ok && x7.fuera === 1 && (await de(L1)).sell && (await de(L4)).sell && !(await de(L2)).sell, `«Delivery y pickup»: los 2 con precio se venden y el de $0 queda fuera (${msg(x7)}, fuera ${x7.fuera})`);
    x7 = await MENU.platosLote(N, [L1, L2], 'ch', 'pick');
    ok(x7.ok && x7.fuera === 1 && (await de(L1)).ch.join() === 'pick' && !(await de(L2)).sell, `«Solo pickup», igual (${msg(x7)})`);
    x7 = await MENU.platosLote(N, [L2], 'ch', 'ambos');
    ok(x7.ok === false && msg(x7) === 'Ponle precio a 1 primero.', `solo el de $0: se dice (${msg(x7)})`);
    x7 = await MENU.platosLote(N, [L1, L2], 'ch', 'cat');
    ok(x7.ok && !x7.fuera && !(await de(L1)).sell, 'quitar de la venta («Solo catálogo») no deja a nadie fuera');
    for (const op of ['ago', 'on']) { x7 = await MENU.platosLote(N, [L1, L2], op); ok(x7.ok && !x7.fuera, `«${op}» no toca precio ni venta: entra todo`); }
    x7 = await MENU.platosLote(N, [L1, L2], 'move', secM); ok(x7.ok && !x7.fuera, 'mover, también');
    ok((await v1(`select count(*)::int as n from audit_entries where target_id = $1 and action = 'menu.lote.price' and after->>'sin_precio' = '2' and after->>'platos' = '1'`, [N])).n === 5, 'la auditoría dice cuántos cambió y cuántos quedaron sin precio');

    parte('7b · Donde no hay forma de cobrar ni editor (Belleza sin perfil: BELL-02), lo escrito a mano en el alta se queda en el JSON (hallazgo G)');
    const AC = cargarApp('apps/web/lib/onb/alta-catalogo.ts', stubs);
    await q(`insert into catalog_age_ready (category_id) values ('NEG-MERC') on conflict do nothing`); // 0577: Mercados ya trae sugeridos con edad; aquí no se prueba esa puerta
    await q(`update categories set catalog_on = true where id in ('NEG-BELL', 'NEG-MERC')`);
    const alta = async (cat, cust, sub0) => { const sb = sub0 ?? (await v1(`select id from subcategorias_vivas where category_id = $1 order by id limit 1`, [cat])).id, b = await negocio(cat, [sb]);
      const n = await AC.altaCatalogo(C, { cat, negocio: b, ciudad: 'hzl', actor: dueno, op: 'local', tpls: [], cust });
      return { b, n, filas: (await q(`select module, price_cents as c, sell from items where business_id = $1`, [b])).rows, js: (await v1(`select category_attrs->'items' as j from businesses where id = $1`, [b])).j, sigue: await AC.sigueCatalogo(b, C), cont: await contados(b) }; };
    const be = await alta('NEG-BELL', [{ n: 'Corte de puntas', p: 20 }, { n: 'Peinado', p: 0 }], 'NEG-BELL-02');
    ok(be.n === 2 && !be.filas.length && be.js?.length === 2 && be.js[0].name === 'Corte de puntas' && be.js[0].price === 20 && !be.sigue.length && be.cont === 2, `Belleza: 0 filas, 2 en category_attrs.items con su precio y «Lo que sigue» no manda a una pantalla sin editor (${JSON.stringify(be.js)})`);
    // S-1 (22 dic) · Con perfil y formas de cobro, Belleza va como las demás: un servicio sin precio, oculto, y «Lo que sigue» lleva a Servicios.
    const bs = await alta('NEG-BELL', [{ n: 'Corte de puntas', p: 20 }], 'NEG-BELL-01');
    ok(bs.n === 1 && bs.filas.length === 1 && bs.filas[0].module === 'svc' && bs.filas[0].c === 0 && !bs.filas[0].sell && !bs.js && /\/servicios$/.test(bs.sigue[0]?.href ?? '') && bs.cont === 0, `Belleza con perfil: un servicio a $0 sin vender y «Lo que sigue» va a Servicios (${bs.sigue[0]?.href})`);
    const me = await alta('NEG-MERC', [{ n: 'Morcilla de la casa', p: 5 }]);
    ok(me.n === 1 && me.filas.length === 1 && me.filas[0].module === 'shop' && me.filas[0].c === 0 && !me.filas[0].sell && !me.js && /\/productos$/.test(me.sigue[0]?.href ?? ''), `Mercados: una fila de tienda a $0 sin vender y «Lo que sigue» va a Productos (${me.sigue[0]?.href})`);

    parte('8 · Lo que quedó a $0 después de abrir la pantalla no se reserva ni se pide (hallazgo H)');
    // Las pantallas de reservar leen varias cosas a la vez (Promise.all): sin savepoints por consulta.
    const B8 = { ...B, db: () => ({ query: (t, p) => C.query(t, p), connect: conexion }) }, LB = {}, lib = (f) => (LB[f] ??= cargarApp(`apps/web/lib/${f}.ts`, { ...stubs, 'apps/web/lib/db.ts': B8 }));
    const MOT = { 'NEG-SALUD': async (b, s) => lib('citas-salud').prepararSP(C, b, s, 'cualquiera'), 'NEG-FIESTA': (b, s) => lib('fiestas-reservas').bookingFiesta(b, s, null), 'NEG-TRANS': (b, s) => lib('viajes').bookingViaje(b, s, null),
      'NEG-NOCHE': (b, s) => lib('noche-reservas').bookingNoche(b, s, null), 'NEG-EDU': (b, s) => lib('inscripciones').bookingInsc(b, s, null) };
    const KM = { 'NEG-SALUD': ['cons', 'proc'], 'NEG-FIESTA': ['fijo', 'fecha', 'hora', 'pack'], 'NEG-TRANS': ['asiento', 'priv'], 'NEG-NOCHE': ['mesa', 'vip'], 'NEG-EDU': ['curso', 'mes', 'clase'] };
    for (const [cat, f] of Object.entries(MOT)) {
      const L = (await q(`select i.id::text as id, i.business_id as b, b.subcategory_ids[1] as sub, i.price_cents as c from items i join businesses b on b.id = i.business_id
          where b.category_id = $1 and b.status = 'active' and i.module = 'svc' and i.price_cents > 0 and i.removed_at is null and i.svc_kind = any($2::text[]) and ${VP.SERVICIO_VIVO('i')} order by i.id limit 12`, [cat, KM[cat]])).rows;
      let it = null; for (const z of L) if (await f(z.b, z.id)) { it = z; break; }
      if (!it) { ok(false, `${cat}: ningún servicio de la semilla se puede reservar (${L.length} mirados)`); continue; }
      await q(`update items set subcategory_id = $2, price_cents = 0 where id = $1::bigint`, [it.id, it.sub]);
      const cero = await f(it.b, it.id);
      await q(`update items set price_cents = $2 where id = $1::bigint`, [it.id, it.c]);
      ok(cero === null && !!(await f(it.b, it.id)), `${cat}: a $0 no se reserva; con su precio, sí`);
    }
    // Pedido, mercado y apartado: lo del catálogo a $0 no puede estar a la venta (la base) y el propio no se guarda sin precio (platoGuardar).
    let cod8 = null; try { await q(`update items set price_cents = 0 where id = $1::bigint`, [m2]); } catch (e) { cod8 = e.code; }
    ok(cod8 === '23514', `bajar a $0 lo del catálogo que está a la venta lo rechaza la base (${cod8}): un carrito abierto no lo encuentra a $0`);
  } catch (e) {
    fallas++; console.log(`  ✗ ${e.stack || e.message}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
  console.log(`\n${checks} comprobaciones. ${fallas ? `${fallas} FALLAN` : 'Todo bien.'}`);
  process.exit(fallas ? 1 : 0);
})();
