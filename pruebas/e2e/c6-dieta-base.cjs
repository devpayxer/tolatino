// C-6, pieza 1 (docs/diseno/plan/c6-menu-y-alergias.md, reglas 1 a 5) · Lo que un plato lleva, en tres estados: la base (0850) y lib/dieta.ts, sin servidor.
// Todo dentro de una transacción que se deshace. Uso: node pruebas/e2e/c6-dieta-base.cjs
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d)}`}`); } };
const igual = (a, b, m) => { const n = (x) => JSON.stringify(Array.isArray(x) ? [...x].sort() : Object.fromEntries(Object.entries(x).sort())); ok(n(a) === n(b), m, a); };
const L = cargar('apps/web/lib/dieta.ts');

(async () => {
  const c = await cargar('apps/web/lib/db.ts').db().connect();
  try {
    await c.query('begin');
    const neg = (await c.query(`select b.id, s.id as sec from businesses b join item_sections s on s.business_id = b.id and s.module = 'menu' where b.category_id = 'NEG-FOOD' limit 1`)).rows[0];
    const nuevo = async (cols) => (await c.query(`insert into items (business_id, module, section_id, name, price_cents, tags, dietary) values ($1, 'menu', $2, '{"es":"Prueba C6"}', 500, $3, $4::jsonb) returning id, tags, dietary`,
      [neg.id, neg.sec, cols.tags ?? [], JSON.stringify(cols.dietary ?? {})])).rows[0];
    const cambia = async (id, set, v) => (await c.query(`update items set ${set} = $2 where id = $1 returning tags, dietary`, [id, set === 'dietary' ? JSON.stringify(v) : v])).rows[0];
    const rechaza = async (f) => { await c.query('savepoint s'); try { await f(); await c.query('release savepoint s'); return false; } catch (e) { await c.query('rollback to savepoint s'); return e.constraint === 'items_dietary_ok'; } };

    // La app de antes: solo escribe marcas.
    const a = await nuevo({ tags: ['lac', 'mar', 'nuez', 'sg'] });
    igual(a.dietary, { leche: 'si', gluten: 'no' }, 'lo que dice una sola cosa pasa; «pescado o mariscos» y «maní o nueces» quedan sin decir');
    igual(a.tags, ['lac', 'mar', 'nuez', 'sg'], 'sus marcas se quedan');
    igual((await cambia(a.id, 'tags', ['mar', 'nuez', 'sg'])).dietary, { gluten: 'no' }, 'quitar «Lácteos» deja la leche SIN DECIR, no en «no lleva»');
    igual((await nuevo({})).dietary, {}, 'un plato sin marcas no dice nada');
    igual((await nuevo({ tags: ['veg', 'mar'] })).dietary, {}, 'vegetariano con pescado o mariscos: gana lo que lleva, y vegetariano queda sin decir');

    // El dueño separa.
    let r = await cambia(a.id, 'dietary', { mani: 'si', nueces: 'no', pescado: 'no' });
    igual(r.tags, ['mar', 'nuez'], 'maní dicho; pescado «no» sin decir mariscos: la marca vieja sigue');
    r = await cambia(a.id, 'dietary', { mani: 'si', nueces: 'no', pescado: 'no', mariscos: 'no' });
    igual(r.tags, ['nuez'], 'dichos los dos «no», la marca vieja se va');
    r = await cambia(a.id, 'tags', ['nuez', 'hue']);
    igual(r.dietary, { mani: 'si', nueces: 'no', pescado: 'no', mariscos: 'no', huevo: 'si' }, 'la app de antes suma huevo y no borra lo ya dicho');
    const v = await nuevo({ dietary: { vegano: 'si', leche: 'no' } });
    igual((await cambia(v.id, 'tags', ['veg', 'lac'])).dietary, { leche: 'si' }, 'si la app de antes marca lácteos en algo vegano, deja de decir vegano (y no se rechaza)');
    igual((await cambia((await nuevo({ dietary: { vegano: 'si' } })).id, 'tags', [])).dietary, {}, 'quitar «vegetariano» quita también «vegano»');

    // La base no guarda lo que se contradice ni claves de fuera, y dice lo mismo que la app.
    const V = [undefined, 'si', 'no'], K = ['vegano', 'vegetariano', 'leche', 'huevo', 'pescado', 'mariscos', 'trigo', 'gluten'], casos = [];
    for (let n = 0; n < 3 ** K.length; n++) { let m = n; const d = {}; for (const k of K) { const x = V[m % 3]; m = Math.floor(m / 3); if (x) d[k] = x; } casos.push(d); }
    const B = (await c.query(`select dietary_ok(x) as ok from jsonb_array_elements($1::jsonb) with ordinality e(x, n) order by n`, [JSON.stringify(casos)])).rows;
    const mal = casos.filter((d, i) => B[i].ok !== (L.contradice(d) === null));
    ok(B.length === casos.length && mal.length === 0, `la app y la base dicen lo mismo en ${casos.length} combinaciones`, mal.slice(0, 3));
    ok(await rechaza(() => nuevo({ dietary: { vegano: 'si', huevo: 'si' } })), 'vegano con huevo no se guarda');
    ok(await rechaza(() => nuevo({ dietary: { mani: 'quizas' } })), 'solo «si» o «no»');
    // «Pescado o mariscos» sin separar es que lleva uno: no puede decir vegano ni vegetariano hasta aclararlo. La base y la app, igual.
    const mar = async (d) => { const z = await nuevo({ tags: ['mar'] }); return [await rechaza(() => cambia(z.id, 'dietary', d)), !!L.marSinDecir(d, ['mar'])]; };
    igual([await mar({ vegano: 'si' }), await mar({ vegetariano: 'si' }), await mar({ vegano: 'si', pescado: 'no' }), await mar({ vegano: 'si', pescado: 'no', mariscos: 'no' }), await mar({ halal: 'si' })], [[true, true], [true, true], [true, true], [false, false], [false, false]], 'vegano con «pescado o mariscos» sin aclarar no se guarda');
    ok(await rechaza(() => nuevo({ dietary: { cacahuate: 'no' } })), 'solo las catorce claves');
    ok(L.contradiceTexto({ trigo: 'si', gluten: 'no' }).es.includes('Sin gluten'), 'y a la persona se le dice qué choca');
    igual(L.leerDietary({ mani: 'no', leche: null, huevo: true, x: 'si' }), { mani: 'no' }, 'lo que llega mal queda sin decir');

    // El filtro solo enseña lo declarado.
    const sin = await nuevo({ dietary: { mani: 'no' } }), nada = await nuevo({ tags: ['nuez'] }), callado = await nuevo({});
    const F = new Set((await c.query(`select id::text from items where dietary @> '{"mani":"no"}' and removed_at is null`)).rows.map((x) => x.id));
    ok(F.has(sin.id) && !F.has(nada.id) && !F.has(callado.id), '«sin maní» trae lo declarado, no lo callado ni «maní o nueces»');
    ok(L.cumple({ mani: 'no' }, 'sin-mani') && !L.cumple({}, 'sin-mani') && !L.cumple({ mani: 'si' }, 'sin-mani') && !L.cumple({}, 'inventado'), 'la misma regla en la app');

    // Con opciones.
    igual(L.conOpciones({ leche: 'no', mani: 'no', vegano: 'si' }, [{ leche: 'si', mani: 'no' }]).lleva, ['leche'], 'el queso añade leche');
    igual(L.conOpciones({ leche: 'no', mani: 'no', vegano: 'si' }, [{}]).duda, ['leche', 'mani', 'vegano'], 'una opción callada quita la certeza de cada «no lleva» y de «vegano»');
    igual(L.conOpciones({ leche: 'no' }, []).duda, [], 'sin opciones, vale lo del plato');
    igual(L.sinSeparar({ mani: 'si' }, ['nuez', 'mar']), ['mar'], 'lo viejo sin separar se sigue enseñando hasta saber cuál es');
  } finally { await c.query('rollback'); c.release(); }
  console.log(`\n${checks - fallas}/${checks} bien`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error('✗', e); process.exit(1); });
