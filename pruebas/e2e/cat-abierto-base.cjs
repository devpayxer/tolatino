// 21 dic (catálogo abierto, CA-1a, migración 0519) · Las reglas de la base, con SQL directo, todo en UNA transacción que se deshace al final:
//   1. Auto sigue igual: sus 40 perfiles con una familia encendida de NEG-AUTO; catalog_on solo en NEG-AUTO.
//   2. Un perfil solo usa una familia encendida de la categoría de su subcategoría (otra categoría, apagada o inexistente: se rechaza).
//   3. Apagar una familia en uso se rechaza; una sin uso se apaga; ninguna se borra.
//   4. Una subcategoría con perfil, plantillas o servicios no se mueve de categoría; una sin nada ligado, sí.
//   5. Plantillas: svc_kind solo y siempre en 'svc'; unidad y shop_kind con los valores de items; un perfil con kinds vacío entra.
//   6. Un plato o producto de plantilla a $0 no queda a la venta; sin plantilla o un servicio, como antes.
// Uso: PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/cat-abierto-base.cjs
const path = require('path');
const ENT = require('../lib/entorno.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  let sp = 0;
  const conSp = async (f) => { const n = `cab_${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p));
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const niega = async (t, p) => { try { await q(t, p); return null; } catch (e) { return e.code || 'error'; } };
  try {
    await C.query('begin');

    parte('1 · Auto sigue igual');
    const a = await v1(`select count(*)::int as n,
        count(*) filter (where f.key is not null)::int as conf,
        (select count(*)::int from catalog_families where category_id = 'NEG-AUTO' and status = 'on') as fams,
        (select string_agg(id, ',' order by id) from categories where catalog_on) as on
      from subcategory_profiles p join subcategories s on s.id = p.subcategory_id
      left join catalog_families f on f.category_id = s.category_id and f.key = p.family and f.status = 'on' where s.category_id = 'NEG-AUTO'`);
    ok(a.n === 40 && a.conf === 40, `los 40 perfiles de Auto tienen su familia encendida de NEG-AUTO (${a.conf}/${a.n})`);
    ok(a.fams === 10, `NEG-AUTO tiene sus 10 familias encendidas (${a.fams})`);
    ok(a.on === 'NEG-AUTO', `catalog_on solo en NEG-AUTO (${a.on})`);
    const fam = await v1(`select name->>'es' as es, name->>'en' as en from catalog_families where category_id = 'NEG-AUTO' and key = 'urgencia'`);
    ok(fam?.es === 'Grúa y auxilio' && fam?.en === 'Towing and roadside', `los nombres son los públicos de hoy (urgencia = ${fam?.es} / ${fam?.en})`);
    const chk = await v1(`select count(*)::int as n from pg_constraint where conname = 'subcategory_profiles_family_check'`);
    ok(chk.n === 0, 'el check fijo de family ya no existe (lo reemplaza el disparador)');

    // Subcategorías sin nada ligado, de una categoría que todavía no tiene catálogo cargado (se busca sola: cada carga ocupa la suya), y un perfil de Auto.
    const LIBRE = (await v1(`select c.id from categories c where not exists (select 1 from subcategory_profiles p join subcategories s on s.id = p.subcategory_id where s.category_id = c.id)
        and not exists (select 1 from catalog_families f where f.category_id = c.id) order by c.id desc limit 1`))?.id;
    ok(/^NEG-[A-Z]+$/.test(LIBRE ?? ''), `hay una categoría sin catálogo para probar (${LIBRE})`);
    const hs = (await q(`select s.id from subcategories s where s.category_id = '${LIBRE}' and s.status = 'on'
        and not exists (select 1 from subcategory_profiles p where p.subcategory_id = s.id)
        and not exists (select 1 from service_templates t where t.subcategory_id = s.id)
        and not exists (select 1 from items i where i.subcategory_id = s.id) order by s.id limit 4`)).rows.map((r) => r.id);
    const auto1 = (await v1(`select subcategory_id as id, family from subcategory_profiles where subcategory_id like 'NEG-AUTO-%' order by subcategory_id limit 1`));
    ok(hs.length === 4 && !!auto1, `hay subcategorías de otra categoría libres (${hs.join(', ')}) y un perfil de Auto (${auto1?.id})`);
    const [h1, h2, h3, h4] = hs;
    const perfil = (sub, fam, kinds = `{fijo}`) => q(`insert into subcategory_profiles (subcategory_id, family, cta, kinds) values ($1, $2, 'reservar', $3::text[])`, [sub, fam, kinds]);

    parte('2 · La familia de un perfil es de su categoría y está encendida');
    await q(`insert into catalog_families (category_id, key, sort, name) values ('${LIBRE}', 'plomeria_x', 1, '{"es": "Plomería", "en": "Plumbing"}'),
        ('${LIBRE}', 'sin_uso_x', 2, '{"es": "Sin uso", "en": "Unused"}'), ('${LIBRE}', 'apagada_x', 3, '{"es": "Apagada", "en": "Off"}')`);
    await q(`update catalog_families set status = 'off' where category_id = '${LIBRE}' and key = 'apagada_x'`);
    ok(await niega(`insert into catalog_families (category_id, key, sort, name) values ('${LIBRE}', 'Mal Clave', 1, '{"es": "Mala"}')`) === '23514', 'una clave fuera de ^[a-z0-9_]{2,40}$ se rechaza');
    ok(await niega(`insert into catalog_families (category_id, key, sort, name) values ('${LIBRE}', 'nombre_x', 1, '{"es": "M"}')`) === '23514', 'un nombre de menos de 2 letras se rechaza');
    ok(await niega(`update subcategory_profiles set family = 'plomeria_x' where subcategory_id = $1`, [auto1.id]) === '23514', 'un perfil de Auto con una familia de otra categoría se rechaza');
    ok(await niega(`update subcategory_profiles set family = 'no_existe' where subcategory_id = $1`, [auto1.id]) === '23514', 'un perfil con una familia que no existe se rechaza');
    ok(await niega(`insert into subcategory_profiles (subcategory_id, family, cta, kinds) values ($1, 'taller', 'reservar', '{fijo}')`, [h1]) === '23514', 'un perfil de otra categoría con una familia de Auto se rechaza');
    ok(await niega(`insert into subcategory_profiles (subcategory_id, family, cta, kinds) values ($1, 'apagada_x', 'reservar', '{fijo}')`, [h1]) === '23514', 'un perfil con una familia apagada se rechaza');
    let e = null; try { await perfil(h1, 'plomeria_x'); } catch (x) { e = x.message; }
    ok(!e, `un perfil de otra categoría con una familia encendida de otra categoría entra (${e || 'ok'})`);
    e = null; try { await perfil(h2, 'plomeria_x', '{}'); } catch (x) { e = x.message; }
    ok(!e, `un perfil con kinds vacío (solo productos) entra (${e || 'ok'})`);
    ok(await niega(`insert into subcategory_profiles (subcategory_id, family, cta, kinds) values ($1, 'plomeria_x', 'reservar', '{inventada}')`, [h3]) === '23514', 'una forma de cobrar fuera de la lista se sigue rechazando');

    parte('3 · Apagar una familia en uso se rechaza; nada se borra');
    ok(await niega(`update catalog_families set status = 'off' where category_id = 'NEG-AUTO' and key = $1`, [auto1.family]) === '23514', `apagar la familia «${auto1.family}» de Auto (en uso) se rechaza`);
    ok(await niega(`update catalog_families set status = 'off' where category_id = '${LIBRE}' and key = 'plomeria_x'`) === '23514', 'apagar una familia nueva que ya usa un perfil se rechaza');
    ok(await niega(`update catalog_families set key = 'otra_x' where category_id = '${LIBRE}' and key = 'plomeria_x'`) === '23514', 'cambiarle la clave a una familia en uso se rechaza');
    e = null; try { await q(`update catalog_families set status = 'off', name = '{"es": "Sin uso ya", "en": "Unused now"}' where category_id = '${LIBRE}' and key = 'sin_uso_x'`); } catch (x) { e = x.message; }
    ok(!e, `apagar y renombrar una familia sin uso sí (${e || 'ok'})`);
    ok(await niega(`delete from catalog_families where category_id = '${LIBRE}' and key = 'sin_uso_x'`) === '23514', 'borrar una familia se rechaza (se apaga)');

    parte('4 · Mover una subcategoría ligada se rechaza');
    ok(await niega(`update subcategories set category_id = '${LIBRE}' where id = $1`, [auto1.id]) === '23514', `mover ${auto1.id} (con perfil) a otra categoría se rechaza`);
    ok(await niega(`update subcategories set category_id = 'NEG-AUTO' where id = $1`, [h2]) === '23514', `mover ${h2} (con perfil nuevo) a Auto se rechaza`);
    await q(`insert into service_templates (subcategory_id, key, name, svc_kind) values ($1, 'tpl_x', '{"es": "Destapar"}', 'fijo')`, [h3]);
    ok(await niega(`update subcategories set category_id = 'NEG-AUTO' where id = $1`, [h3]) === '23514', `mover ${h3} (con plantillas) se rechaza`);
    const negocio = (await v1(`select id from businesses where status = 'active' order by id limit 1`)).id;
    const it = await v1(`insert into items (business_id, module, name, price_cents, subcategory_id) values ($1, 'svc', '{"es": "Servicio x"}', 1000, $2) returning id`, [negocio, h4]);
    ok(await niega(`update subcategories set category_id = 'NEG-AUTO' where id = $1`, [h4]) === '23514', `mover ${h4} (con un servicio que la apunta) se rechaza`);
    await q(`update items set subcategory_id = null where id = $1`, [it.id]);
    e = null; try { await q(`update subcategories set category_id = 'NEG-AUTO' where id = $1`, [h4]); } catch (x) { e = x.message; }
    ok(!e, `mover ${h4} sin nada ligado sí (${e || 'ok'})`);
    e = null; try { await q(`update subcategories set name = name where id = $1`, [auto1.id]); } catch (x) { e = x.message; }
    ok(!e, `editar ${auto1.id} sin cambiarla de categoría sí (${e || 'ok'})`);

    parte('5 · Plantillas de producto');
    const tpl = (k, cols, vals) => q(`insert into service_templates (subcategory_id, key, name${cols}) values ($1, $2, '{"es": "Producto"}'${vals}) returning id`, [h1, k]);
    let tMenu = null; e = null; try { tMenu = (await tpl('menu_x', ', module', ", 'menu'")).rows[0].id; } catch (x) { e = x.message; }
    ok(!e && tMenu, `una plantilla 'menu' sin svc_kind entra (${e || 'ok'})`);
    ok(await niega(`insert into service_templates (subcategory_id, key, name) values ($1, 'svc_x', '{"es": "Servicio"}')`, [h1]) === '23514', "una plantilla 'svc' sin svc_kind se rechaza");
    ok(await niega(`insert into service_templates (subcategory_id, key, name, module, svc_kind) values ($1, 'menu_k', '{"es": "Plato"}', 'menu', 'fijo')`, [h1]) === '23514', "una plantilla 'menu' con svc_kind se rechaza");
    ok(await niega(`insert into service_templates (subcategory_id, key, name, module) values ($1, 'otro_x', '{"es": "Otro"}', 'renta')`, [h1]) === '23514', 'un módulo fuera de svc, menu, shop se rechaza');
    let tShop = null; e = null; try { tShop = (await tpl('libra_x', ', module, unit, shop_kind', ", 'shop', 'lb', 'peso'")).rows[0].id; } catch (x) { e = x.message; }
    ok(!e && tShop, `una plantilla 'shop' por libra (peso, lb) entra (${e || 'ok'})`);
    ok(await niega(`insert into service_templates (subcategory_id, key, name, module, unit, shop_kind) values ($1, 'peso_u', '{"es": "Peso"}', 'shop', 'u', 'peso')`, [h1]) === '23514', 'peso sin libra se rechaza (como items_shop_kind_unit)');
    ok(await niega(`insert into service_templates (subcategory_id, key, name, module, unit) values ($1, 'kilo_x', '{"es": "Kilo"}', 'shop', 'kg')`, [h1]) === '23514', 'una unidad que items no admite (kg) se rechaza');
    ok(await niega(`insert into service_templates (subcategory_id, key, name, module, shop_kind) values ($1, 'talla_m', '{"es": "Talla"}', 'menu', 'talla')`, [h1]) === '23514', "shop_kind en una plantilla 'menu' se rechaza");
    ok(await niega(`insert into service_templates (subcategory_id, key, name, svc_kind, unit) values ($1, 'svc_u', '{"es": "Servicio"}', 'fijo', 'hora')`, [h1]) === '23514', "unidad en una plantilla 'svc' se rechaza");
    const tvs = await v1(`select count(*)::int as n from pg_constraint where conrelid = 'service_templates'::regclass and not convalidated`);
    ok(tvs.n === 0, `los checks nuevos de service_templates quedaron validados (${tvs.n} sin validar)`);

    parte('6 · Un producto de plantilla a $0 no queda a la venta');
    const prod = (mod, tid, precio, sell) => q(`insert into items (business_id, module, name, price_cents, sell, template_id, subcategory_id) values ($1, $2, '{"es": "Producto x"}', $3, $4, $5, $6) returning id`, [negocio, mod, precio, sell, tid, h1]);
    ok(await niega(`insert into items (business_id, module, name, price_cents, sell, template_id) values ($1, 'menu', '{"es": "Plato x"}', 0, true, $2)`, [negocio, tMenu]) === '23514', 'un plato de plantilla a $0 y a la venta se rechaza');
    ok(await niega(`insert into items (business_id, module, name, price_cents, sell, template_id, unit, shop_kind) values ($1, 'shop', '{"es": "Libra x"}', 0, true, $2, 'lb', 'peso')`, [negocio, tShop]) === '23514', 'un producto de plantilla a $0 y a la venta se rechaza');
    let pid = null; e = null; try { pid = (await prod('menu', tMenu, 0, false)).rows[0].id; } catch (x) { e = x.message; }
    ok(!e && pid, `el mismo plato a $0 sin venderse entra (${e || 'ok'})`);
    ok(await niega(`update items set sell = true where id = $1`, [pid]) === '23514', 'ponerlo a la venta sin precio se rechaza');
    e = null; try { await q(`update items set price_cents = 1299, sell = true where id = $1`, [pid]); } catch (x) { e = x.message; }
    ok(!e, `con precio se pone a la venta (${e || 'ok'})`);
    ok(await niega(`update items set price_cents = 0 where id = $1`, [pid]) === '23514', 'bajarle el precio a $0 mientras se vende se rechaza');
    ok(await niega(`update items set removed_at = null, price_cents = 0 where id = $1`, [pid]) === '23514', 'y por cualquier columna que lo deje vivo a $0');
    e = null; try { await q(`update items set removed_at = now(), price_cents = 0 where id = $1`, [pid]); } catch (x) { e = x.message; }
    ok(!e, `quitado (removed_at) ya no cuenta (${e || 'ok'})`);
    ok(await niega(`update items set removed_at = null where id = $1`, [pid]) === '23514', 'devolverlo a $0 y a la venta se rechaza');
    // 0522 · Lo propio del alta (con subcategoría, sin plantilla) tampoco se vende a $0; solo el plato sin ninguna de las dos sigue como antes.
    ok(await niega(`insert into items (business_id, module, name, price_cents, sell, subcategory_id) values ($1, 'menu', '{"es": "Plato propio"}', 0, true, $2)`, [negocio, h1]) === '23514', 'un plato propio del alta (con subcategoría, sin plantilla) a $0 y a la venta se rechaza (0522)');
    e = null; try { await q(`insert into items (business_id, module, name, price_cents, sell) values ($1, 'menu', '{"es": "Plato suelto"}', 0, true)`, [negocio]); } catch (x) { e = x.message; }
    ok(!e, `un plato sin plantilla ni subcategoría a $0 sigue como antes (${e || 'ok'})`);
    const tSvc = (await v1(`select id from service_templates where svc_kind is not null and module = 'svc' order by id limit 1`)).id;
    e = null; try { await prod('svc', tSvc, 0, true); } catch (x) { e = x.message; }
    ok(!e, `un servicio de plantilla a $0 no lo toca este disparador (lo cubre CON_PRECIO_CATALOGO) (${e || 'ok'})`);
  } catch (e) {
    fallas++; console.log(`  ✗ ${e.stack || e.message}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
  console.log(`\n${checks} comprobaciones. ${fallas ? `${fallas} FALLAN` : 'Todo bien.'}`);
  process.exit(fallas ? 1 : 0);
})();
