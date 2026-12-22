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

    parte('1 · catalog_on apagado: como hoy');
    ok(!(await v1(`select catalog_on from categories where id = $1`, [CAT])).catalog_on, 'la categoría de prueba nace con catalog_on apagado');
    ok(await sale(VP.SERVICIO_VIVO, s1) === true, 'un servicio de subcategoría a $0 sale (SERVICIO_VIVO), como hoy fuera de Auto');
    ok(await sale(VP.SERVICIO_VIVO, s2) === true, 'uno solo por plantilla a $0, también');
    ok(await contados(N) === 0, `SERVICIOS_CONTADOS va por el JSON (category_attrs.items): ${await contados(N)}`);
    ok(await sale(VP.PLATO_VIVO, m1) === false && await sale(VP.PRODUCTO_MERCADO_VIVO, p1) === false, 'un plato y un producto de plantilla a $0 no salen en ninguna categoría (regla de la 0519)');
    ok(await sale(VP.PLATO_VIVO, m0) === true, 'un plato propio a $0 (sin plantilla) sale, como antes');
    await q(`update items set sell = false where id = $1::bigint`, [s1]);
    let r = await SV.servicioVisible(N, s1, true);
    ok(r && r.ok === true, `«Mostrar» un servicio a $0 lo deja (${msg(r)})`);
    const f0 = await fuerza(N);

    parte('2 · catalog_on encendido: el servicio sin precio no sale ni cuenta');
    await q(`update categories set catalog_on = true where id = $1`, [CAT]);
    ok(await sale(VP.SERVICIO_VIVO, s1) === false, 'el servicio de subcategoría a $0 (y a la venta) no sale');
    ok(await sale(VP.SERVICIO_VIVO, s2) === false, 'el que solo tiene plantilla a $0 tampoco (catalogo_encendido por la subcategoría de la plantilla)');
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
    ok(r && r.ok === true, `apagado: guarda visible una visita a $0 ligada a su subcategoría, como hoy (${msg(r)})`);
    await q(`update categories set catalog_on = true where id = 'NEG-HOGAR'`);
    r = await OFI.oficioGuardar(H, 'new', of({}));
    ok(r && r.ok === false && msg(r) === PONLE, `encendido: la rechaza visible a $0 (${msg(r)})`);
    r = await OFI.oficioGuardar(H, 'new', of({ visible: false }));
    ok(r && r.ok === true, `oculta sí la guarda (${msg(r)})`);
    r = await OFI.oficioGuardar(H, 'new', of({ cents: 4500 }));
    ok(r && r.ok === true, `con precio, visible (${msg(r)})`);
    r = await OFI.oficioGuardar(H, 'new', of({ subcategory_id: null }));
    ok(r && r.ok === true, `sin subcategoría (servicio propio) a $0, visible, como hoy (${msg(r)})`);

    parte('5 · La tabla, no la vista');
    await q(`update items set price_cents = 0 where id = $1::bigint`, [s1]);
    await q(`update subcategories set status = 'off' where id = $1`, [SUB]);
    ok(await sale(VP.SERVICIO_VIVO, s1) === false, 'con la subcategoría apagada, el servicio a $0 sigue sin salir');
    ok((await v1(`select catalogo_encendido(null, null) as v`)).v === null, 'catalogo_encendido sin subcategoría ni plantilla: nulo (quien la usa la envuelve en coalesce)');
  } catch (e) {
    fallas++; console.log(`  ✗ ${e.stack || e.message}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
  console.log(`\n${checks} comprobaciones. ${fallas ? `${fallas} FALLAN` : 'Todo bien.'}`);
  process.exit(fallas ? 1 : 0);
})();
