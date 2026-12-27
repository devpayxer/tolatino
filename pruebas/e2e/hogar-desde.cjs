// Hogar H-2 (24 dic) · «Desde $X»: la tarjeta de la categoría (SQL, lib/categoria.ts EXTRAS), la ficha (desdeDe) y la lista (precioLista) dicen el mismo precio en un servicio con opciones:
// la combinación más barata, lo mínimo que se puede reservar. Con funciones reales del servidor, en Auto, Hogar y Belleza. Y los servicios de muestra por medida, con opciones por unidad.
// Todo en una transacción que se deshace. Uso: node pruebas/e2e/hogar-desde.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
let bien = 0, mal = 0; const ok = (c, m, d) => { if (c) { bien++; console.log(`  ✓ ${m}`); } else { mal++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 500)}`); } };
(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  const T = cargarApp('apps/web/lib/oficios-texto.ts'), O = cargarApp('apps/web/lib/opciones-svc.ts'), K = cargarApp('apps/web/lib/categoria.ts'), V = cargarApp('apps/web/lib/visible-publico.ts');
  const J = JSON.stringify, g = (...p) => ({ t: { es: 'G', en: 'G' }, o: p.map((x, i) => ({ n: { es: `o${i}`, en: `o${i}` }, p: x, m: 0 })) });
  try {
    await C.query('begin');
    const tarjeta = async (id) => (await C.query(`select ${K.EXTRAS('x')} from (select id, category_id as cat, subcategory_ids as subs, false as pro from businesses where id = $1) x`, [id])).rows[0].desdeCents;
    const nuevo = async (id, cat, L) => { await C.query(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, 'hzl', $2, $1, 'active', '{svc,citas}')`, [id, cat]);
      for (const [k, c, a, opts] of L) await C.query(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, svc_opts, sell, status) values ($1, 'svc', '{"es":"Servicio","en":"Service"}', $2, $3, 30, $4, $5, true, 'live')`, [id, c, k, J(a), J(opts)]); };
    const casos = [
      ['una opción obligatoria que siempre suma', [['fijo', 10000, {}, [g(2000, 4000)]]], 12000, 'Desde $120'], ['una que resta', [['fijo', 10000, {}, [g(0, -2500)]]], 7500, 'Desde $75'],
      ['dos grupos', [['desde', 10000, {}, [g(500, 900), g(-200, 300)]]], 10300, 'Desde $103'], ['opciones que no cambian el precio', [['fijo', 10000, {}, [g(0, 0)]]], 10000, '$100'], ['sin opciones', [['fijo', 10000, {}, []]], 10000, '$100'],
      ['el lavado, por su tamaño chico', [['lav', 9900, { sz: [2000, 3000, 4000] }, [g(500, 800)]]], 2500, 'Desde $25'], ['el más barato es otro cuando se cuentan las opciones', [['fijo', 5000, {}, [g(6000, 7000)]], ['fijo', 8000, {}, []]], 8000, 'Desde $110']];
    for (const [i, [m, L, da, lista]] of casos.entries()) {
      const id = `desde-${process.pid}-${i}`; await nuevo(id, 'NEG-AUTO', L); const S = L.map(([k, cents, a, opts]) => ({ k, cents, a, opts, dur: 30 })), ficha = Math.min(...S.map(T.desdeDe).filter((x) => x !== null)), t = await tarjeta(id);
      ok(t === da && ficha === da && O.precioLista(S[0], true) === lista, `${m}: tarjeta, ficha y lista dicen lo mismo (${lista})`, { t, ficha, lista: O.precioLista(S[0], true) });
    }
    ok(O.precioLista({ k: 'fijo', cents: 10000, a: {}, opts: [g(2000, 4000)] }, false) === 'From $120', 'en inglés, «From»');
    await nuevo(`desde-${process.pid}-b`, 'NEG-BELL', [['fijo', 3000, {}, [g(1000, 2000)]]]); ok((await tarjeta(`desde-${process.pid}-b`)) === 4000 && O.desdeOpciones(3000, [g(1000, 2000)]) === 4000, 'en Belleza, la tarjeta cuenta la opción más barata, como la lista');
    // Toda la semilla: la cuenta en SQL y la de la ficha, servicio por servicio.
    const F = (await C.query(`select i.id, i.price_cents as cents, i.svc_kind as k, i.svc_attrs as a, i.svc_opts as opts, ${T.MAS_BARATA_SQL('i')} as sql from items i where i.module = 'svc' and jsonb_array_length(coalesce(i.svc_opts, '[]'::jsonb)) > 0`)).rows;
    const otros = F.filter((x) => x.sql !== T.masBarata(x.opts)); ok(F.length > 0 && !otros.length, `los ${F.length} servicios con opciones de la semilla: SQL y pantalla hacen la misma cuenta`, otros.slice(0, 3));
    const N = (await C.query(`select b.id from businesses b where b.category_id = 'NEG-AUTO' and b.status = 'active' order by b.id`)).rows, dif = [];
    for (const { id } of N) { const S = (await C.query(`select i.price_cents as cents, coalesce(i.svc_kind, 'fijo') as k, i.svc_attrs as a, i.svc_opts as opts from items i where i.business_id = $1 and ${V.SERVICIO_VIVO('i')}`, [id])).rows, p = S.map(T.desdeDe).filter((x) => x !== null), f = p.length ? Math.min(...p) : null, t = await tarjeta(id); if (f !== t) dif.push({ id, f, t }); }
    ok(N.length > 0 && !dif.length, `los ${N.length} negocios de Auto de la semilla: la tarjeta dice lo de la ficha`, dif);
    // infra/pruebas/contenido.sql: en lo que va por medida, ninguna opción de la muestra vale más que la unidad (era un precio único que se multiplicaba).
    const bloque = fs.readFileSync(path.join(ENT.RAIZ, 'infra/pruebas/contenido.sql'), 'utf8').match(/do \$medida\$[\s\S]*?end \$medida\$;/)?.[0] ?? ''; ok(!!bloque, 'el contenido del sandbox trae la corrección de las opciones por medida');
    // La semilla de hoy ya no trae opciones en lo que va por medida (0074): aquí se le vuelve a poner la vieja a uno, que se deshace al final.
    const vieja = (await C.query(`update items i set svc_opts = '[{"t":{"es":"¿Qué tan grande?","en":"How big?"},"o":[{"n":{"es":"Chico","en":"Small"},"p":0,"m":0},{"n":{"es":"Grande","en":"Large"},"p":7000,"m":30}]}]' from businesses b where b.id = i.business_id and b.is_demo and b.category_id = 'NEG-HOGAR' and i.svc_kind = 'area' and i.removed_at is null and i.name->>'es' in ('Hueco en la pared', 'Pintar un cuarto')`)).rowCount; ok(vieja > 0, `${vieja} servicios por medida con la opción vieja, para ver que se corrige`);
    await C.query(bloque); const M = async () => (await C.query(`select i.id, i.name->>'es' as n, i.price_cents as c, i.svc_opts as o from items i join businesses b on b.id = i.business_id where b.is_demo and b.category_id = 'NEG-HOGAR' and i.svc_kind = 'area' and i.removed_at is null and jsonb_array_length(i.svc_opts) > 0 order by i.id`)).rows, uno = await M(); await C.query(bloque);
    const caros = uno.filter((x) => x.o.some((y) => /¿Qué tan grande|¿Cuánt/.test(y.t.es) || y.o.some((z) => Math.abs(z.p) >= x.c)));
    ok(uno.length > 0 && !caros.length && J(await M()) === J(uno), `los ${uno.length} servicios de muestra por medida: su opción cambia el precio de la unidad, y correrlo dos veces no cambia nada`, caros);
  } catch (e) { mal++; console.log(`  ✗ ${e.stack || e.message}`); } finally { await C.query('rollback').catch(() => {}); await C.end(); }
  console.log(`\nhogar-desde: ${bien} bien${mal ? ` · ${mal} FALLAN` : ''}`); process.exit(mal ? 1 : 0);
})();
