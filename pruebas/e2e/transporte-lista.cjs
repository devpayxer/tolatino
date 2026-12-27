// 23 dic (Transporte TR-2, pieza 1; reglas 1 a 3 de docs/diseno/plan/transporte-tr2-alta-catalogo.md) · La lista de Transporte y sus formas de cobrar, con el servidor real en una transacción que se deshace:
//   1. 30 subcategorías con familia y botón; lo de permiso o abogado, apagado con su motivo; la categoría sigue apagada.   2. Una forma nueva se pide llamando y, si lleva gente o carga, pide su permiso.
//   3. La ciudad es la del negocio y no se sugiere una ruta a la propia ciudad; la hora de salida la marca el dueño: sin ella no se muestra.
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require('../../apps/web/node_modules/pg');
const ok = (c, m, d) => { if (!c) throw new Error(`ASSERT ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)}`); console.log('  ✓', m); };
const VN = 'van-express-nyc';

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  const q = (t, p) => C.query(t, p), DB = { db: () => ({ query: q }), tx: (f) => f(C) }, A = cargarApp('apps/web/lib/onb/alta-catalogo.ts', { 'apps/web/lib/db.ts': DB, 'next/cache': { revalidatePath() {} } });
  try {
    await q('begin');
    const uno = async (t, p) => (await q(t, p)).rows[0], sub = (n) => `NEG-TRANS-${n}`;
    const L = await uno(`select (select count(*)::int from subcategory_profiles where subcategory_id like 'NEG-TRANS-%' and family is not null and cta is not null) as perfiles, (select catalog_on from categories where id = 'NEG-TRANS') as enc,
      count(*)::int as n, count(*) filter (where control <> 'normal' and (status <> 'off' or control_reason is null))::int as mal from service_templates where subcategory_id like 'NEG-TRANS-%'`);
    ok(L.perfiles === 30 && L.n >= 230 && L.mal === 0, '1 · 30 subcategorías con su perfil, y lo que pide permiso o abogado entra apagado con su motivo', L);
    ok(L.enc === false, '1 · la lista no enciende la categoría', L);

    // 2 · un negocio de prueba (el de la semilla) con otra subcategoría y sin licencias
    await q(`update licenses set status = 'withdrawn' where business_id = $1`, [VN]);
    const ver = async (n, k, st) => { await q(`update businesses set subcategory_ids = array[$2]::text[] where id = $1`, [VN, sub(n)]);
      const id = (await uno(`insert into items (business_id, module, section_id, name, price_cents, svc_kind, svc_attrs, sell, subcategory_id) select $1, 'svc', (select id from item_sections where business_id = $1 and module = 'svc' order by id limit 1), '{"es":"Prueba","en":"Test"}', 1000, $2, jsonb_build_object('st', $3::text), false, $4 returning id::text`, [VN, k, st, sub(n)])).id;
      return (await uno(`select viaje_permiso($1::bigint) as p`, [id])).p; };
    ok(await ver('23', 'grua', 'PA') === 'llama', '2 · una grúa se enseña y se pide llamando'); ok(await ver('13', 'unid', 'PA') === 'llama', '2 · una parada de un mensajero, también');
    for (const [n, k, st] of [['06', 'semana', 'PA'], ['08', 'mes', 'PA'], ['01', 'fijo', 'NY'], ['24', 'visita', 'PA'], ['17', 'unid', 'XX'], ['20', 'fijo', 'PA']]) ok(await ver(n, k, st) === 'no', `2 · «${k}» de ${n} hacia ${st} pide su permiso`);
    ok(await ver('08', 'semana', 'NY') === 'no' && await ver('01', 'visita', 'PA') === 'no', '2 · lo que no tiene regla no se vende');
    const lib = (await uno(`select array_agg(distinct p.kind || ' ' || k order by p.kind || ' ' || k) as f from (select coalesce(s.business_type, '*') as kind, x.kinds from subcategory_profiles x join subcategories s on s.id = x.subcategory_id where s.category_id = 'NEG-TRANS') p, unnest(p.kinds) k
      where not exists (select 1 from transport_permits t where t.form = k and t.kind in (p.kind, '*'))`)).f;
    ok(!lib, '2 · toda forma de la lista tiene su regla de permiso', lib);

    // 3 · con la categoría encendida (solo dentro de esta transacción)
    await q(`update categories set catalog_on = true where id = 'NEG-TRANS'`); await q(`update service_templates set status = 'on' where subcategory_id like 'NEG-TRANS-%' and control = 'permiso'`);
    await q(`update businesses set subcategory_ids = array[$2, $3]::text[] where id = $1`, [VN, sub('04'), sub('05')]);
    const city = (await uno(`select c.id, c.name as n from businesses b join cities c on c.id = b.city_id where b.id = $1`, [VN])), otra = await uno(`select id, name as n from cities where name = 'Allentown'`);
    const nom = async (c) => (await A.plantillasCat('NEG-TRANS', [sub('04'), sub('05')], C, false, c)).map((t) => t.name.es);
    const a = await nom(city.id), b = await nom(otra.id), sin = await nom(null);
    ok(a.includes(`${city.n} → Nueva York`) && b.includes('Allentown → Nueva York') && sin.includes('Tu ciudad → Nueva York') && ![...a, ...b, ...sin].some((t) => t.includes('{')), '3 · la ruta sale con la ciudad del negocio');
    ok(a.includes(`${city.n} → Allentown`) && !b.includes('Allentown → Allentown') && b.includes('Allentown → Hazleton'), '3 · no se sugiere una ruta a la propia ciudad');
    const S = await A.sugeridosPanel(VN, 'svc', C), t = S.sug.find((x) => x.name.es === `${city.n} → Nueva York`); ok(!!t, '3 · el panel lo sugiere con su ciudad');
    const r = await A.agregarSugerido(C, VN, 'svc', t.id); ok(r.ok && r.nuevo, '3 · agregarlo', r);
    const it = await uno(`select name->>'es' as n, svc_kind as k, svc_attrs as a, price_cents as c, sell from items where id = $1::bigint`, [r.id]);
    ok(it.n === `${city.n} → Nueva York` && it.k === 'asiento' && it.c === 0 && !it.sell && it.a.to.es === 'Nueva York' && it.a.sal === undefined && it.a.st === undefined, '3 · nace sin precio, sin vender, sin hora y sin estado: los pone el dueño', it);
    // Lo que escribió él en el alta: una fila real, sin datos inventados
    await q(`update businesses set subcategory_ids = array[$2]::text[] where id = $1`, [VN, sub('05')]);
    const yo = (await uno(`select id::text from users order by created_at, users.id limit 1`)).id;
    await A.altaCatalogo(C, { cat: 'NEG-TRANS', negocio: VN, ciudad: city.id, actor: yo, op: 'local', tpls: [], cust: [{ n: 'Viaje a Boston' }] });
    const cu = await uno(`select svc_kind as k, svc_attrs as a, price_cents as c, sell from items where business_id = $1 and name->>'es' = 'Viaje a Boston' order by id desc limit 1`, [VN]);
    ok(cu && cu.c === 0 && !cu.sell && Object.keys(cu.a).length === 0, '3 · lo que él escribe es un servicio de verdad, sin precio y sin nada inventado', cu);
    console.log('TRANSPORTE-LISTA en verde');
  } finally { await C.query('rollback').catch(() => undefined); await C.end(); }
})().catch((e) => { console.error(e); process.exit(1); });
