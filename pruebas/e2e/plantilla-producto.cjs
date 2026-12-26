// 22 dic (CA-7a, porción C, C-0b; migración 0571; docs/diseno/plan/ca7a-c.md, reglas 2, 3, 5, 8, 9, 10, 11 y 16) · Un plato o producto sugerido lleva lo que la app hace cumplir.
// SQL directo y el generador real; lo de la base, en UNA transacción que se deshace al final.
//   1. Los checks de la plantilla: una fila buena de cada clase entra y una que rompe cada regla cae con SU restricción (edad, tabaco, alcohol, EBT, impuesto, motivo de espera).
//   2. La fila del negocio: no queda con menos edad, fuera de la tienda ni con EBT si su plantilla no lo lleva, al crearla o al editarla; un servicio y una fila sin plantilla no cambian.
//   3. El artículo: tabaco, clase de impuesto y talla de 16 letras.
//   4. Las tres listas (Comida, Mercados, Tiendas) entran: 811, 397 y 685, con 259 de EBT y 25 de tabaco; cargarlas otra vez no duplica ni cambia nada, y no encienden ninguna categoría.
//   5. Los permisos nuevos: sin regla no se encienden; con regla, sí; con motivo de espera, nunca.
//   6. El generador para ante una clave que no conoce, en cada nivel, y ante cada dato de producto que no vale.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/plantilla-producto.cjs
const path = require('path'), fs = require('fs'), { spawnSync } = require('child_process');
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const R = ENT.RAIZ;
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);
const js = JSON.stringify, MOT = { es: 'Un motivo de prueba.', en: 'A test reason.' };

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  let sp = 0, n = 0;
  const conSp = async (f) => { const s = `pp_${++sp}`; await C.query(`savepoint ${s}`); try { const r = await f(); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p)), v1 = async (t, p) => (await q(t, p)).rows[0];
  const cod = async (t, p) => { try { await q(t, p); return 'pasó'; } catch (e) { return e.constraint || `${e.code} ${e.message}`; } };
  // Una fila de service_templates o de items con lo que se le pida encima de una base válida.
  const poner = (tabla, base) => async (x = {}) => { const f = { ...base(), ...x }, k = Object.keys(f); return (await v1(`insert into ${tabla} (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning *`, k.map((c) => (f[c] && typeof f[c] === 'object' && !Array.isArray(f[c]) ? js(f[c]) : f[c])))); };
  const caso = async (f, x) => { try { await f(x); return 'pasó'; } catch (e) { return e.constraint || `${e.code} ${e.message}`; } };
  const tpl = poner('service_templates', () => ({ subcategory_id: 'NEG-MERC-01', key: `zz_pp_${++n}`, name: { es: 'Prueba', en: 'Test' }, module: 'shop', unit: 'u', shop_kind: 'unid', status: 'off' }));
  const generar = (J) => { const f = path.join(process.env.PRUEBAS_SALIDA || require('os').tmpdir(), 'plantillaproducto.json'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, js(J)); return gen(['--fuente', f, '--sql']); };
  const gen = (a) => spawnSync(process.execPath, [path.join(R, 'scripts/catalogo/generar.mjs'), ...a], { cwd: R, encoding: 'utf8', maxBuffer: 64e6 });
  try {
    await C.query('begin');
    // La tabla del control de una subcategoría la crea la 0570; donde aún no esté, una igual que vive solo en esta transacción.
    await C.query(`create table if not exists subcategory_controls (subcategory_id text primary key references subcategories (id), control text not null check (control in ('permiso', 'abogado')), license_need text, reason jsonb, control_at timestamptz, updated_at timestamptz not null default now())`);

    parte('1 · Los checks de la plantilla');
    const T21 = { age_min: 21, in_store_only: true }, VINO = { age_min: 21, restricted: 'alcohol', alcohol_class: 'vino' };
    for (const [que, x] of [['un producto', {}], ['tabaco: 21 y en la tienda', { ...T21, restricted: 'tabaco' }], ['vino con su clase', VINO], ['21 solo en la tienda', T21], ['EBT por libra', { ebt: true, unit: 'lb', shop_kind: 'peso' }], ['EBT por unidad', { ebt: true }],
      ['la clase de impuesto', { tax_class: 'comida_casa' }], ['la clase en duda, aparte', { tax_class_guess: 'general' }], ['una barra con varias clases, en espera', { ...T21, restricted: 'alcohol', hold_reason: MOT, module: 'menu', shop_kind: null, subcategory_id: 'NEG-FOOD-52' }]])
      { const r = await caso(tpl, x); ok(r === 'pasó', `entra ${que}${r === 'pasó' ? '' : ` · ${r}`}`); }
    const S = 'service_templates_', SVC = { module: 'svc', unit: null, shop_kind: null, svc_kind: 'fijo' };
    for (const [que, x, regla] of [
      ['un producto con 21 que se pide en línea', { age_min: 21 }, S + 'edad_producto'], ['un producto con 18 (items solo admite 0 o 21)', { age_min: 18, in_store_only: true }, S + 'edad_producto'],
      ['tabaco sin edad', { restricted: 'tabaco', in_store_only: true }, S + 'tabaco'], ['tabaco que se pide en línea', { restricted: 'tabaco', age_min: 21 }, S + 'edad_producto'],
      ['alcohol sin edad', { restricted: 'alcohol', alcohol_class: 'vino' }, S + 'alcohol'], ['alcohol sin clase ni motivo', { restricted: 'alcohol', ...T21 }, S + 'alcohol'], ['una clase sin decir que es alcohol', { ...T21, alcohol_class: 'vino' }, S + 'alcohol'],
      ['una clase que no existe', { ...VINO, alcohol_class: 'sake' }, S + 'alcohol'], ['EBT con edad', { ...T21, ebt: true }, S + 'ebt'], ['EBT con alcohol', { ...VINO, ebt: true }, S + 'ebt'], ['EBT en una comida lista', { ebt: true, shop_kind: 'plato' }, S + 'ebt'],
      ['EBT sin decir qué es', { ebt: true, shop_kind: null }, S + 'ebt'], ['EBT fuera de Mercados', { ebt: true, subcategory_id: 'NEG-TIENDA-01' }, S + 'ebt'], ['otra restricción', { restricted: 'armas' }, S + 'restricted_ok'],
      ['una clase de impuesto que no existe', { tax_class: 'comida' }, S + 'tax_class'], ['una propuesta que no existe', { tax_class_guess: 'comida' }, S + 'tax_guess'], ['encendido con motivo de espera', { status: 'on', hold_reason: MOT }, S + 'en_espera'],
      ['un motivo sin inglés', { hold_reason: { es: MOT.es } }, S + 'en_espera'], ['un servicio «solo en la tienda»', { ...SVC, in_store_only: true }, S + 'solo_producto'], ['un servicio con clase de impuesto', { ...SVC, tax_class: 'general' }, S + 'solo_producto']])
      { const r = await caso(tpl, x); ok(r === regla, `cae ${que}${r === regla ? '' : ` · ${r}, debía ${regla}`}`); }
    ok((await tpl({ shop_kind: 'serv' })).in_store_only === true, 'un servicio en la tienda (serv) nace «solo en la tienda» aunque nadie lo diga');

    parte('2 · La fila del negocio no queda por debajo de su plantilla');
    const neg = (await v1(`select id from businesses where category_id = 'NEG-MERC' order by id limit 1`)).id;
    const item = poner('items', () => ({ business_id: neg, name: { es: 'Fila de prueba', en: 'Test row' }, module: 'shop', unit: 'u', shop_kind: 'unid', price_cents: 100, sell: false }));
    const ve = (r) => js([r.age_min, r.in_store_only, r.restricted, r.ebt]), P = {};
    for (const [k, x] of Object.entries({ tabaco: { ...T21, restricted: 'tabaco' }, vino: VINO, ebt: { ebt: true }, normal: {}, serv: { shop_kind: 'serv' } })) P[k] = (await tpl(x)).id;
    for (const [que, x, debe] of [['tabaco sin ningún dato', { template_id: P.tabaco }, [21, true, 'tabaco', false]], ['tabaco con EBT', { template_id: P.tabaco, ebt: true }, [21, true, 'tabaco', false]], ['vino sin clasificar: en la tienda', { template_id: P.vino }, [21, true, 'alcohol', false]],
      ['vino ya clasificado: lo decide su licencia', { template_id: P.vino, age_min: 21, restricted: 'alcohol', alcohol_class: 'vino', alcohol_ml: 750 }, [21, false, 'alcohol', false]], ['EBT que la plantilla permite', { template_id: P.ebt, ebt: true }, [0, false, null, true]],
      ['el dueño no acepta EBT', { template_id: P.ebt }, [0, false, null, false]], ['EBT que la plantilla no lleva', { template_id: P.normal, ebt: true }, [0, false, null, false]], ['un servicio en la tienda', { template_id: P.serv, shop_kind: 'serv' }, [0, true, null, false]],
      ['el dueño pone más edad', { template_id: P.normal, age_min: 21, in_store_only: true }, [21, true, null, false]], ['sin plantilla: como la escriben', { ebt: true }, [0, false, null, true]]])
      { const r = ve(await item(x)); ok(r === js(debe), `${que}: ${r}${r === js(debe) ? '' : `, debía ${js(debe)}`}`); }
    const id = (await item({ template_id: P.tabaco })).id;
    ok(ve(await v1(`update items set age_min = 0, in_store_only = false, restricted = null, ebt = true where id = $1 returning *`, [id])) === js([21, true, 'tabaco', false]), 'editarla no lo baja (una pestaña antigua que manda todo a cero)');
    const suelta = (await item({ ebt: true })).id;
    ok(ve(await v1(`update items set template_id = $2 where id = $1 returning *`, [suelta, P.tabaco])) === js([21, true, 'tabaco', false]), 'ligarla después a su plantilla, tampoco');
    ok((await cod(`update items set alcohol_class = 'vino', alcohol_ml = 750, restricted = 'alcohol' where id = $1`, [id])) === 'items_alcohol_forma', 'el tabaco no se vuelve alcohol');
    const svc = (await tpl({ ...SVC, age_min: 21 })).id;
    ok(ve(await item({ template_id: svc, module: 'svc', shop_kind: null, svc_kind: 'fijo' })) === js([0, false, null, false]), 'un servicio con edad no cambia: la suya la lleva su subcategoría');

    parte('3 · El artículo');
    ok(ve(await item({ restricted: 'tabaco', ebt: true })) === js([21, true, 'tabaco', false]), 'tabaco sin 21, fuera de la tienda y con EBT (lo que manda la app anterior): queda en 21, en la tienda y sin EBT');
    ok((await caso(item, { restricted: 'tabaco', age_min: 21, in_store_only: true })) === 'pasó', 'tabaco con 21 y en la tienda: entra');
    ok((await caso(item, { tax_class: 'comida' })) === 'items_tax_class' && (await caso(item, { tax_class: 'ropa' })) === 'pasó', 'la clase de impuesto, de la lista cerrada');
    // Los negocios que otras pruebas crean (terminan en sus 8 letras al azar) sí pueden tener clase: la app se la pone al cargar una carta (c6-carta-base).
    ok((await v1(`select count(*)::int as n from items where tax_class is not null and name->>'es' <> 'Fila de prueba' and business_id !~ '-[0-9a-f]{8}$'`)).n === 0, 'a nada de lo publicado se le puso clase');
    const talla = (l) => cod(`insert into item_variants (item_id, business_id, label) values ($1, $2, $3)`, [id, neg, l]);
    ok((await talla('Recién nacido')) === 'pasó' && (await talla('x'.repeat(16))) === 'pasó' && (await talla('x'.repeat(17))) === 'item_variants_label_check', 'una talla de 16 letras entra y una de 17 no');

    parte('4 · Las tres listas');
    const LISTAS = [['comida', 'NEG-FOOD', 811, 60, 10], ['mercados', 'NEG-MERC', 397, 27, 5], ['tiendas', 'NEG-TIENDA', 685, 49, 3]];
    await q(`delete from catalogo_frases where template_id in (select id from service_templates where key like 'zz_pp_%')`); // 1146 · las frases de las plantillas de esta prueba
    await q(`delete from service_templates where key like 'zz_pp_%' and not exists (select 1 from items i where i.template_id = service_templates.id)`);
    await q(`delete from item_variants where item_id in (select id from items where name->>'es' = 'Fila de prueba')`); await q(`delete from items where name->>'es' = 'Fila de prueba'`); await q(`delete from service_templates where key like 'zz_pp_%'`);
    const huella = async (si) => (await v1(`select md5(coalesce(string_agg(t::text, '|' order by id), '')) as h from service_templates t where (subcategory_id ~ '^NEG-(FOOD|MERC|TIENDA)-') = $1`, [si])).h, antes = await huella(false);
    const enc = async () => js((await q(`select id, catalog_on from categories order by id`)).rows), enc0 = await enc();
    const SQLS = LISTAS.map(([l]) => gen(['--fuente', `packages/db/catalogo/${l}.json`, '--sql'])).map((g) => (g.status === 0 ? g.stdout.replace(/^(begin|commit);$/gm, '') : ok(false, g.stderr.slice(0, 400)) ?? 'select 1'));
    for (const s of SQLS) await q(s);
    for (const [l, cat, filas, perf, ctl] of LISTAS) {
      const r = await v1(`select (select count(*)::int from service_templates where subcategory_id like $1) as t, (select count(*)::int from subcategory_profiles where subcategory_id like $1) as p, (select count(*)::int from subcategory_controls where subcategory_id like $1) as c`, [`${cat}-%`]);
      ok(js(r) === js({ t: filas, p: perf, c: ctl }), `${l}: ${r.t} sugeridos, ${r.p} perfiles y ${r.c} subcategorías con control${js(r) === js({ t: filas, p: perf, c: ctl }) ? '' : `, debían ${filas}, ${perf} y ${ctl}`}`);
    }
    const t = await v1(`select count(*) filter (where ebt)::int as ebt, count(*) filter (where restricted = 'tabaco')::int as tabaco, count(*) filter (where restricted = 'alcohol')::int as alcohol, count(*) filter (where age_min = 21)::int as edad, count(*) filter (where tax_class_guess is not null)::int as duda,
        count(*) filter (where tax_class is null and tax_class_guess is null)::int as sin, count(*) filter (where hold_reason is not null and subcategory_id like 'NEG-FOOD-%')::int as espera, count(*) filter (where status = 'on' and (hold_reason is not null or control <> 'normal'))::int as mal,
        count(*) filter (where shop_kind = 'serv' and not in_store_only)::int as serv, count(*) filter (where shop_kind = 'talla' and not opts @> '[{"talla": true}]')::int as talla
      from service_templates where subcategory_id ~ '^NEG-(FOOD|MERC|TIENDA)-'`);
    ok(js(t) === js({ ebt: 259, tabaco: 25, alcohol: 35, edad: 60, duda: 262, sin: 0, espera: 17, mal: 0, serv: 0, talla: 0 }), `259 con EBT, 25 de tabaco, 35 de alcohol, 262 en duda y 17 de Comida en espera; nada controlado queda encendido: ${js(t)}`);
    const lb = (await q(`select name, unit, shop_kind, in_store_only from service_templates where key = 'ropa_lavada_y_doblada'`)).rows;
    ok(lb.length === 2 && lb.every((x) => x.name.es.endsWith('(por libra)') && x.name.en.endsWith('(per pound)') && x.unit === 'u' && x.shop_kind === 'serv' && x.in_store_only), 'la ropa por libra es un servicio en la tienda, con «por libra» en su nombre');
    // To'Latino es para todo Estados Unidos: nada de lo que se carga nombra un estado o una ciudad. «Agua florida» es el nombre del producto.
    const { ESTADOS } = cargar('apps/web/lib/estados.ts'), nom = [...Object.values(ESTADOS).flatMap((x) => (typeof x === 'string' ? [x] : [x.es, x.en])), 'NY', 'PLCB', ...(await q(`select name from cities`)).rows.map((x) => (typeof x.name === 'string' ? x.name : x.name.es))];
    const nombrados = (await q(`select key, x from service_templates t, lateral (select concat_ws(' · ', name::text, descr::text, control_reason::text, section::text, opts::text, notice::text, hold_reason::text, array_to_string(alias, ', ')) as x) y where subcategory_id ~ '^NEG-(FOOD|MERC|TIENDA)-'
        union all select subcategory_id, reason::text from subcategory_controls`)).rows.filter((r) => r.key !== 'agua_florida' && nom.some((s) => new RegExp(`\\b${s}\\b`).test(r.x)));
    ok(nom.length > 60 && !nombrados.length, `ningún texto nombra un estado ni una ciudad (${nom.length} nombres)${nombrados.length ? `: ${nombrados.slice(0, 4).map((r) => r.key).join(', ')}` : ''}`);
    const h1 = await huella(true); for (const s of SQLS) await q(s);
    ok(h1 === await huella(true) && antes === await huella(false) && enc0 === await enc(), 'cargarlas otra vez no cambia nada; las demás categorías tampoco, y ninguna se enciende');

    parte('5 · Los permisos nuevos');
    const { PERMISO_ETIQ } = cargarApp('apps/web/lib/catalogo-sub-comun.ts', {}), CE = cargarApp('apps/web/lib/catalogo-errores.ts', {});
    const NUEVOS = ['licencia_alimentos_casa', 'licencia_alimentos_movil', 'licencia_venta_ambulante', 'licencia_licor_eventos', 'licencia_cerveza_barril', 'licencia_comerciante_segunda_mano'];
    ok(NUEVOS.every((k) => PERMISO_ETIQ[k]?.es && PERMISO_ETIQ[k]?.en && PERMISO_ETIQ[k].es !== PERMISO_ETIQ[k].en), 'las 6 clases tienen su nombre en ES y EN: el Super Admin les puede poner regla');
    // 0690 (23 dic): los tres de Comida tienen su regla de respaldo (US) y ninguna de un estado; los otros tres siguen sin regla.
    const RG = (await q(`select license_class || ' ' || scope as r from license_rules where license_class = any($1) order by 1`, [NUEVOS])).rows.map((x) => x.r).join();
    ok(RG === 'licencia_alimentos_casa US,licencia_alimentos_movil US,licencia_venta_ambulante US', `solo los tres de Comida tienen regla, la de respaldo (${RG})`);
    const on = (key) => cod(`update service_templates set status = 'on' where key = $1`, [key]);
    ok((await on('bicicleta_usada')) === 'service_templates_control_apagado', 'sin regla, la bicicleta usada no se enciende');
    const kind = (await v1(`select key from license_kinds where not alcohol order by key limit 1`)).key;
    for (const k of ['licencia_comerciante_segunda_mano', 'licencia_licor_eventos']) await q(`insert into license_rules (license_class, scope, kind) values ($1, 'US', $2)`, [k, kind]);
    ok((await on('bicicleta_usada')) === 'pasó', 'con una regla, sí');
    ok((await on('barra_libre_por_persona')) === 'service_templates_en_espera' && (await on('pastel_de_boda')) === 'service_templates_en_espera', 'la barra con varias clases y lo que se cotiza siguen apagados aunque haya regla');
    let e = null; try { await q(`update service_templates set status = 'on' where key = 'pastel_de_boda'`); } catch (x) { e = x; }
    ok(/está en espera/.test(CE.errorDelCatalogo(e, true)) && /on hold/.test(CE.errorDelCatalogo(e, false)), 'y el Super Admin lo dice en ES y EN');

    parte('6 · El generador no pierde nada en silencio');
    const base = () => ({ categoria: 'NEG-MERC', version: 1, familias: [{ key: 'zz', es: 'De prueba', en: 'Test' }], fuera: { grupos: { tam: { es: 'Tamaño', en: 'Size', op: [{ es: 'Uno', en: 'One' }, { es: 'Dos', en: 'Two' }] } } },
      subcategorias: [{ id: 'NEG-MERC-01', familia: 'zz', cta: 'pedir', kinds: [], ask: {}, biz_fields: [], fuera: { secciones: [{ es: 'Bebidas', en: 'Drinks' }] },
        servicios: [{ key: 'agua', es: 'Agua', en: 'Water', module: 'shop', unit: 'u', shop_kind: 'unid', clase_impuesto: 'comida_casa', fuera: { seccion: 'Bebidas', grupos: [{ k: 'tam', es: 'Tamaño', en: 'Size' }] } }] }] });
    const g0 = generar(base()); ok(g0.status === 0, `la lista de muestra vale${g0.status ? ` · ${g0.stderr.slice(0, 300)}` : ''}`);
    const con = (f) => { const J = base(); f(J, J.subcategorias[0], J.subcategorias[0].servicios[0]); return generar(J); };
    for (const [que, f] of [['la lista', (J) => (J.zz_nueva = 1)], ['una familia', (J) => (J.familias[0].zz_nueva = 1)], ['una subcategoría', (J, s) => (s.zz_nueva = 1)], ['su fuera', (J, s) => (s.fuera.zz_nueva = 1)], ['un sugerido', (J, s, x) => (x.zz_nueva = 1)], ['su fuera', (J, s, x) => (x.fuera.zz_nueva = 1)],
      ['su control', (J, s, x) => (x.control = { grupo: 'normal', zz_nueva: 1 })], ['un grupo suyo', (J, s, x) => (x.fuera.grupos[0].zz_nueva = 1)], ['un grupo de opciones', (J) => (J.fuera.grupos.tam.zz_nueva = 1)], ['una opción', (J) => (J.fuera.grupos.tam.op[0].zz_nueva = 1)]])
      { const g = con(f); ok(g.status === 1 && /«zz_nueva» es una clave que el generador no conoce/.test(g.stderr), `una clave nueva en ${que}: no se genera`); }
    const X = (o, fu) => (J, s, x) => { Object.assign(x, o); Object.assign(x.fuera, fu ?? {}); };
    for (const [que, f, re] of [['sin clase de impuesto', X({ clase_impuesto: undefined }), /clase_impuesto «undefined» fuera de/], ['una clase que no existe', X({ clase_impuesto: 'comida' }), /clase_impuesto «comida» fuera de/], ['una regla que no existe', X({}, { marcas_porcion_c: ['vape'] }), /«vape» no es ebt, tienda/],
      ['tabaco con EBT', X({}, { marcas: ['21+'], marcas_porcion_c: ['tabaco', 'ebt'] }), /«ebt con edad»/], ['tabaco sin su 21+', X({}, { marcas_porcion_c: ['tabaco'] }), /llevan su marca 21\+/], ['21+ sin decir por qué', X({}, { marcas: ['21+'] }), /dice por qué en marcas_porcion_c/],
      ['EBT en comida lista', X({ shop_kind: 'plato' }, { marcas_porcion_c: ['ebt'] }), /EBT solo va en productos de Mercados/], ['una forma que no existe', X({}, { forma_lista: 'trueque' }), /forma_lista «trueque» fuera de/], ['a la medida sin ser un servicio en la tienda', X({}, { forma_lista: 'medida' }), /shop_kind serv/],
      ['EBT como marca', X({}, { marcas: ['ebt'] }), /«ebt» no es una marca/], ['una talla de más de 16 letras', (J, s, x) => { J.fuera.grupos.t_x = { op: [{ es: 'Uno', en: 'One' }, { es: 'x'.repeat(17), en: 'x' }] }; x.fuera.grupos = [{ k: 't_x', es: 'Talla', en: 'Size' }]; }, /pasa de 16 letras/],
      ['una subcategoría de abogado sin motivo', (J, s) => (s.control = { grupo: 'abogado' }), /falta el motivo/], ['una subcategoría con un permiso sin nombre', (J, s) => (s.control = { grupo: 'permiso', porque: 'x', permiso: { license_kind_propuesta: 'zz' } }), /no tiene nombre en PERMISO_ETIQ/]])
      { const g = con(f); ok(g.status === 1 && re.test(g.stderr), `${que}: no se genera${g.status === 1 && re.test(g.stderr) ? '' : ` · ${(g.stderr || 'pasó').slice(0, 260)}`}`); }
    for (const l of ['auto', 'hogar', 'fiestas', 'iglesias', 'belleza']) { const g = gen([l, '--revisar']); ok(g.status === 0 && /al día/.test(g.stdout), `${l}: la migración servida sale igual, al byte`); }
  } catch (e) { fallas++; console.log(`  ✗ ${e.stack}`); } finally { await C.query('rollback'); await C.end(); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones${fallas ? ` · ${fallas} FALLAS` : ''}`);
  process.exit(fallas ? 1 : 0);
})();
