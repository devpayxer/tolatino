// 21 dic (catálogo abierto, CA-1b · plan del 21 dic, punto 1c y revisión 3, 4, 5, 9, 12 y 13) · El tipo de negocio en la base (0520) es el que daban
// los 9 mapas por nombre del código, congelado en pruebas/catalogo/tipos-referencia.json (scripts/catalogo/tipos.mjs). Contra la base, todo en UNA
// transacción que se deshace al final:
//   1. Cada subcategoría de la referencia (on, off y merged) tiene el mismo tipo; cada tipo de la referencia es un tipo encendido de su categoría y
//      cada categoría tiene un solo tipo por defecto, el de su mapa.
//   2. Cada combinación real de businesses.subcategory_ids: tipo_negocio(cat, subs) da lo mismo que daba el código (desempate por rango y por el
//      orden del negocio).
//   3. subcategorias_vivas trae business_type y business_type_rank (al final); el relleno no tocó updated_at.
//   4. Renombrar una subcategoría no cambia su tipo ni el de sus negocios.
//   5. El disparador: un tipo de otra categoría, uno apagado o vacío en una categoría con tipos se rechazan; una nueva sin tipo toma el por
//      defecto (rango 1000); moverla de categoría sin elegir tipo toma el de la nueva; en una categoría sin tipos queda nulo.
// Uso: PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/cat-tipos-igual.cjs
const path = require('path');
const ENT = require('../lib/entorno.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const REF = require('../catalogo/tipos-referencia.json');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);
const muestra = (xs) => xs.slice(0, 5).map((x) => JSON.stringify(x)).join(' · ');

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  let sp = 0;
  const q = async (t, p) => { const n = `ct_${++sp}`; await C.query(`savepoint ${n}`); try { const r = await C.query(t, p); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const niega = async (t, p) => { try { await q(t, p); return null; } catch (e) { return e.code || 'error'; } };
  try {
    await C.query('begin');
    const cats = Object.keys(REF.categorias);

    parte('1 · Cada subcategoría, el tipo que daba su mapa');
    ok(REF.subcategorias.length > 300 && REF.negocios.length > 100, `la referencia trae ${REF.subcategorias.length} subcategorías y ${REF.negocios.length} combinaciones`);
    const S = new Map((await q(`select id, business_type as t, business_type_rank as r from subcategories where id = any($1)`, [REF.subcategorias.map((s) => s.id)])).rows.map((r) => [r.id, r]));
    const faltan = REF.subcategorias.filter((s) => !S.has(s.id)).map((s) => s.id);
    ok(!faltan.length, `todas las de la referencia existen en la base${faltan.length ? ` (faltan ${faltan.slice(0, 5).join(', ')})` : ''}`);
    const distintas = REF.subcategorias.filter((s) => S.has(s.id) && (S.get(s.id).t !== s.tipo || S.get(s.id).r !== s.rango)).map((s) => ({ id: s.id, ref: [s.tipo, s.rango], base: [S.get(s.id).t, S.get(s.id).r] }));
    ok(!distintas.length, `tipo y rango iguales en las ${REF.subcategorias.length}${distintas.length ? `: ${distintas.length} distintas, ${muestra(distintas)}` : ''}`);
    const sinTipo = (await q(`select count(*)::int as n from subcategories where category_id = any($1) and business_type is null`, [cats])).rows[0].n;
    ok(sinTipo === 0, `ninguna subcategoría de las 9 categorías queda sin tipo (${sinTipo})`);
    const T = (await q(`select category_id as cat, key, status, is_default as d from catalog_business_types where category_id = any($1)`, [cats])).rows;
    const usados = [...new Set([...REF.subcategorias, ...REF.negocios].map((x) => `${x.cat}|${x.tipo}`))];
    const noEnc = usados.filter((k) => !T.some((t) => `${t.cat}|${t.key}` === k && t.status === 'on'));
    ok(!noEnc.length, `cada tipo de la referencia es un tipo encendido de su categoría${noEnc.length ? ` (no: ${noEnc.join(', ')})` : ''}`);
    const defMal = cats.filter((c) => { const d = T.filter((t) => t.cat === c && t.d); return d.length !== 1 || d[0].key !== REF.categorias[c].defecto; });
    ok(!defMal.length, `cada categoría tiene un solo tipo por defecto y es el de su mapa${defMal.length ? ` (no: ${defMal.join(', ')})` : ''}`);

    parte('2 · Cada combinación real de negocio, el tipo que daba el código');
    const N = (await q(`select (e->>'i')::int as i, tipo_negocio(e->>'cat', array(select jsonb_array_elements_text(e->'subs'))) as t
                          from jsonb_array_elements($1::jsonb) e`, [JSON.stringify(REF.negocios.map((x, i) => ({ i, cat: x.cat, subs: x.subs })))])).rows;
    const nDist = N.filter((r) => r.t !== REF.negocios[r.i].tipo).map((r) => ({ cat: REF.negocios[r.i].cat, subs: REF.negocios[r.i].subs, ref: REF.negocios[r.i].tipo, base: r.t }));
    ok(N.length === REF.negocios.length && !nDist.length, `tipo_negocio da lo mismo en las ${REF.negocios.length} combinaciones${nDist.length ? `: ${nDist.length} distintas, ${muestra(nDist)}` : ''}`);
    const varias = REF.negocios.filter((x) => x.subs.length > 1).length;
    ok(varias > 50, `y la mayoría son de varias subcategorías (${varias}): el desempate se prueba de verdad`);
    // El desempate «primera del negocio» frente a «primera del mapa», con dos subcategorías de tipo distinto en los dos órdenes.
    const par = async (cat) => (await q(`select array_agg(id order by business_type_rank, id) as ids from (select distinct on (business_type) id, business_type, business_type_rank
                                           from subcategories where category_id = $1 and status = 'on' and business_type_rank < 1000 order by business_type, business_type_rank, id) z`, [cat])).rows[0].ids.slice(0, 2);
    const tipoDe = async (id) => (await v1(`select business_type as t from subcategories where id = $1`, [id])).t;
    const [a1, b1] = await par('NEG-FE'), [a2, b2] = await par('NEG-DEPORTE');
    ok((await v1(`select tipo_negocio('NEG-FE', $1) as t`, [[b1, a1]])).t === await tipoDe(b1) && (await v1(`select tipo_negocio('NEG-FE', $1) as t`, [[a1, b1]])).t === await tipoDe(a1),
      'Iglesias (primera del negocio): manda la primera subcategoría del negocio');
    ok((await v1(`select tipo_negocio('NEG-DEPORTE', $1) as t`, [[b2, a2]])).t === await tipoDe(a2) && (await v1(`select tipo_negocio('NEG-DEPORTE', $1) as t`, [[a2, b2]])).t === await tipoDe(a2),
      'Deporte (primera del mapa): manda la de menor rango, en cualquier orden');
    ok((await v1(`select tipo_negocio('NEG-NOCHE', '{}') as t`)).t === 'bar' && (await v1(`select tipo_negocio('NEG-NOCHE', array['NEG-AUTO-01']) as t`)).t === 'bar',
      'sin subcategorías propias, el tipo por defecto de la categoría');

    parte('3 · La vista y updated_at');
    const cols = (await q(`select column_name as c from information_schema.columns where table_name = 'subcategorias_vivas' order by ordinal_position`)).rows.map((r) => r.c);
    ok(cols.slice(-3).join(',') === 'business_type,business_type_rank,business_type_prev', `subcategorias_vivas trae business_type y business_type_rank (0520) y business_type_prev (0524) al final (${cols.slice(-3).join(', ')})`);
    const vv = await v1(`select count(*)::int as n, count(business_type)::int as t from subcategorias_vivas where category_id = any($1)`, [cats]);
    ok(vv.n > 0 && vv.n === vv.t, `y con valor en las ${vv.n} vivas de las 9 categorías`);
    const tocadas = await v1(`select count(*)::int as n from subcategories s, (select max(applied_at) filter (where name < '0520') as a, max(applied_at) filter (where name like '0520%') as b from schema_migrations) m
                               where s.category_id = any($1) and s.updated_at > m.a and s.updated_at <= m.b`, [cats]);
    ok(tocadas.n === 0, `el relleno no tocó updated_at (${tocadas.n} con updated_at del momento de la 0520)`);

    parte('4 · Renombrar no cambia el tipo');
    const ren = REF.subcategorias.find((s) => s.cat === 'NEG-NOCHE' && s.empareja && s.tipo !== 'bar' && s.status === 'on');
    const combo = REF.negocios.find((x) => x.cat === 'NEG-NOCHE' && x.subs[0] === ren.id && x.tipo === ren.tipo) ?? { cat: 'NEG-NOCHE', subs: [ren.id], tipo: ren.tipo };
    await q(`update subcategories set name = jsonb_build_object('es', 'Zz renombrada cat-tipos', 'en', 'Zz renamed cat-tipos'), updated_at = now() where id = $1`, [ren.id]);
    ok((await tipoDe(ren.id)) === ren.tipo, `«${ren.nombre}» renombrada sigue siendo ${ren.tipo}`);
    ok((await v1(`select tipo_negocio($1, $2) as t`, [combo.cat, combo.subs])).t === combo.tipo, `y su negocio sigue siendo ${combo.tipo}`);

    parte('5 · El disparador');
    const fe = REF.subcategorias.find((s) => s.cat === 'NEG-FE' && s.status === 'on').id;
    ok(await niega(`update subcategories set business_type = 'karaoke' where id = $1`, [fe]) === '23514', 'un tipo de otra categoría (karaoke en Iglesias) se rechaza');
    ok(await niega(`update subcategories set business_type = null where id = $1`, [fe]) === '23514', 'vacío en una categoría con tipos se rechaza');
    await q(`update catalog_business_types set status = 'off' where category_id = 'NEG-FE' and key = 'tienda'`);
    ok(await niega(`update subcategories set business_type = 'tienda' where id = $1`, [fe]) === '23514', 'un tipo apagado se rechaza');
    ok(await niega(`update subcategories set business_type = 'misa' where id = $1`, [fe]) === null && (await tipoDe(fe)) === 'misa', 'uno encendido de su categoría se acepta');
    const nueva = `NEG-NOCHE-ZZ${Date.now() % 100000}`;
    await q(`insert into subcategories (id, category_id, sort, name) values ($1, 'NEG-NOCHE', 999, '{"es":"Zz nueva cat-tipos","en":"Zz new"}')`, [nueva]);
    const nv = await v1(`select business_type as t, business_type_rank as r from subcategories where id = $1`, [nueva]);
    ok(nv.t === 'bar' && nv.r === 1000, `una nueva sin tipo toma el por defecto con rango 1000 (${nv.t}, ${nv.r})`);
    await q(`update subcategories set category_id = 'NEG-TRANS' where id = $1`, [nueva]);
    ok((await tipoDe(nueva)) === 'taxi', 'movida a Transporte sin elegir tipo, toma el por defecto de Transporte');
    ok(await niega(`update subcategories set category_id = 'NEG-FE', business_type = 'karaoke' where id = $1`, [nueva]) === '23514', 'movida eligiendo un tipo que no es de la nueva categoría se rechaza');
    await q(`update subcategories set category_id = 'NEG-AUTO' where id = $1`, [nueva]);
    const sinTipos = !(await v1(`select count(*)::int as n from catalog_business_types where category_id = 'NEG-AUTO'`)).n;
    if (sinTipos) ok((await tipoDe(nueva)) === null, 'movida a una categoría sin tipos (Auto) queda sin tipo');
    ok(await niega(`update subcategories set business_type = 'bar' where id = $1`, [nueva]) === '23514', 'y ahí no se le puede poner un tipo de otra categoría');
  } catch (e) {
    fallas++; console.log(`  ✗ ${e.stack || e.message}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
  console.log(`\n${checks} comprobaciones. ${fallas ? `${fallas} FALLAN` : 'Todo bien.'}`);
  process.exit(fallas ? 1 : 0);
})();
