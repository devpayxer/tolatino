// 22 dic (CA-7a, porción P, P-0; migración 0535; docs/mapas/catalogo-por-subcategoria.md §8) · Un servicio sugerido lleva los datos que su motor pide.
// SQL directo y el SERVIDOR real (lib/attrs-plantilla.ts, lib/onb/alta-catalogo.ts con los validadores de lib/servicios.ts, lib/catalogo-sub.ts) y el generador;
// lo de la base, en UNA transacción que se deshace al final.
//   1. Una sola lista: las claves de service_templates_attrs_check son las de CLAVES_ATTRS; la 0535 dos veces no cambia nada, y sobre la regla de la 0498 con
//      una clave que otro carril hubiera sumado, la conserva.
//   2. Los valores: la base y malAttrs dicen lo mismo con cada muestra, buena o mala (y «u» según la forma de cobrar).
//   3. Una plantilla de cada forma (curso ×3, mesa, VIP, lista, asiento, vehículo completo, por unidad y las 4 de Iglesias) pasa el generador, la base y el alta:
//      fila real con sus datos, a $0, sin vender y sin marcar «Gratis».
//   4. La misma sin UN dato de los que su motor exige: el generador la rechaza y, metida a mano en la base, ni se sugiere ni se agrega.
//   5. Las marcas: solo las de catalog_marks, que la app no escribe ni nadie borra; la lista con 18+, 21+ o edad21 llena age_min y una regla (tabaco, alcohol…) se rechaza.
//      Mientras el motor de su categoría no exija la edad (catalog_age_ready), un sugerido encendido con edad y una categoría encendida no conviven (la base, por los dos lados, y el Super Admin lo dice).
//   6. El Super Admin no guarda un dato que no vale; Auto y Hogar siguen iguales.
// Uso: PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/plantilla-datos.cjs
const path = require('path'), fs = require('fs'), { spawnSync } = require('child_process'), { isDeepStrictEqual } = require('util');
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const R = ENT.RAIZ, M35 = 'packages/db/migrations/0535_plantilla_lleva_lo_que_pide_su_motor.sql';
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);
const NY = { es: 'Nueva York', en: 'New York' }, MANTEL = { es: 'mantel', en: 'linen' };
// [categoría, archivo de lib/cobro, subcategoría, [clave, forma de cobrar, attrs, forma de Iglesias, lo que queda guardado]]
const CASOS = [
  ['NEG-EDU', 'edu', 'NEG-EDU-01', [['curso', 'curso', { sem: 8, horas: 40, dep: 0, plan_n: 0 }, null, { sem: 8, horas: 40 }]]],
  ['NEG-NINOS', 'ninos', 'NEG-NINOS-01', [['curso', 'curso', { sem: 6, dep: 0 }, null, { sem: 6 }]]],
  ['NEG-DEPORTE', 'deporte', 'NEG-DEPORTE-01', [['equipo', 'curso', { sem: 10, dep: 0, team: true }, null, { sem: 10, team: true }], ['jugador', 'curso', { sem: 10, dep: 0, team: false }, null, { sem: 10, team: false }]]],
  ['NEG-NOCHE', 'noche', 'NEG-NOCHE-01', [['mesa', 'mesa', { pax: 4, dep: 0 }, null, { pax: 4, tables: 1 }], ['zona', 'vip', { pax: 10, dep: 0 }, null, { pax: 10, tables: 1 }], ['lista', 'lista', { until: 660 }, null, { until: 660 }]]],
  ['NEG-TRANS', 'trans', 'NEG-TRANS-01', [['salida', 'asiento', { sal: [6, 14], pax: 14, to: NY }, null, { sal: [6, 14], pax: 14, to: NY }], ['privado', 'priv', { pax: 6 }, null, { pax: 6 }]]],
  ['NEG-FIESTA', 'fiesta', 'NEG-FIESTA-01', [['mantel', 'unid', { u: MANTEL }, null, { u: MANTEL }]]],
  ['NEG-FE', 'fe', 'NEG-FE-01', [['misa', 'clase', {}, 'gratis', { fe: 'gratis' }], ['bautizo', 'clase', {}, 'don', { fe: 'don' }], ['funeral', 'fijo', {}, 'tot', { fe: 'tot' }], ['catequesis', 'curso', { sem: 20 }, 'curso', { fe: 'gratis', sem: 20 }]]],
];

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  let sp = 0;
  const conSp = async (f) => { const n = `pld_${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p)), v1 = async (t, p) => (await q(t, p)).rows[0], cx = { query: q };
  const cod = async (t, p) => { try { await q(t, p); return 'pasó'; } catch (e) { return `${e.code} ${e.constraint ?? ''}`; } };
  const B = { 'apps/web/lib/db.ts': { db: () => cx, tx: (f) => conSp(() => f(cx)) } };
  const AP = cargar('apps/web/lib/attrs-plantilla.ts'), AC = cargarApp('apps/web/lib/onb/alta-catalogo.ts', B), CS = cargarApp('apps/web/lib/catalogo-sub.ts', B), VP = cargar('apps/web/lib/visible-publico.ts'), CE = cargarApp('apps/web/lib/catalogo-errores.ts', {});
  const { cargarCobro, cargarMarcas } = await import('../../scripts/catalogo/cobro.mjs'), P = cargarCobro(R).porArchivo;
  const def = async () => (await v1(`select string_agg(conname || convalidated || pg_get_constraintdef(oid), ' ' order by conname) as d from pg_constraint where conrelid = 'service_templates'::regclass and conname like 'service_templates_attrs%'`)).d;
  const clavesBase = async () => [.../attrs - ARRAY\[([^\]]*)\]/.exec((await v1(`select pg_get_constraintdef(oid) as d from pg_constraint where conname = 'service_templates_attrs_check'`)).d)[1].matchAll(/'([a-z0-9_]+)'::text/g)].map((m) => m[1]);
  const tmp = path.join(process.env.PRUEBAS_SALIDA || require('os').tmpdir(), 'plantilladatos.json');
  const generar = (J) => { fs.mkdirSync(path.dirname(tmp), { recursive: true }); fs.writeFileSync(tmp, JSON.stringify(J)); return spawnSync(process.execPath, [path.join(R, 'scripts/catalogo/generar.mjs'), '--fuente', tmp, '--sql'], { cwd: R, encoding: 'utf8', maxBuffer: 64e6 }); };
  const lista = (cat, n, sub, ts) => ({ categoria: cat, version: 1, familias: [{ key: 'zz_datos', es: 'De prueba', en: 'Test' }],
    subcategorias: [{ id: sub, familia: 'zz_datos', cta: 'reservar', kinds: [...P[n].kinds], ask: {}, biz_fields: [],
      servicios: ts.map(([key, kind, attrs, forma]) => ({ key: `zz_${key}`, es: `Prueba ${key}`, en: `Test ${key}`, kind, dur: 60, attrs, ...(forma ? { fuera: { forma } } : {}) })) }] });
  try {
    await C.query('begin');
    parte('1 · Una sola lista de claves');
    const cb = await clavesBase();
    ok(JSON.stringify(cb) === JSON.stringify(AP.CLAVES_ATTRS), `la base admite exactamente las ${AP.CLAVES_ATTRS.length} de attrs-plantilla.ts (${cb.length})`);
    const m35 = fs.readFileSync(path.join(R, M35), 'utf8').replace(/^(begin|commit);$/gm, ''), d0 = await def();
    await q(m35); await q(m35);
    ok(d0 === await def(), 'la 0535 otra vez, dos veces: nada cambia');
    await conSp(async () => {
      await C.query(`alter table service_templates drop constraint service_templates_attrs_check, drop constraint service_templates_attrs_valores`);
      await C.query(`update service_templates set attrs = attrs - 'u' where attrs->>'u' in ('pie', 'cuadro', 'yarda', 'punto')`); // las unidades de la 0750 no existían cuando corrió la 0535
      await C.query(`update service_templates set attrs = attrs - 'sym' where attrs ? 'sym'`); // tampoco la marca de urgencia de los sugeridos de grúa (1375)
      await C.query(`alter table service_templates add constraint service_templates_attrs_check check (jsonb_typeof(attrs) = 'object' and (attrs - array['rng', 'pm', 'w', 'u', 'cred', 'zz_ajena']) = '{}'::jsonb and (not (attrs ? 'pm') or attrs->'pm' = 'true'::jsonb)) not valid`); // not valid: las listas ya cargadas (Iglesias) llevan «sem»; la 0535 las revisa al final
      await C.query(m35);
      const l = await clavesBase();
      ok(l.includes('zz_ajena') && l.includes('sem') && l.includes('team') && /'pm'::text\) = 'true'/.test(await def()), 'parte de la regla vigente: conserva lo que otra migración sumó y su regla de pm');
      throw new Error('deshacer');
    }).catch((e) => { if (e.message !== 'deshacer') throw e; });
    ok(d0 === await def(), 'y se deshizo');

    parte('2 · Los valores: la base y el código dicen lo mismo');
    const perfil = (await v1(`select subcategory_id as id from service_templates where module = 'svc' order by id limit 1`)).id;
    const MU = { dep: [[0], [100, -1, '0', null, true, [0]]], plan_n: [[0], [3, 12, '0', null]], sem: [[1, 104, 8], [0, 105, 1.5, '8', null, [8], {}]], horas: [[1, 2000], [0, 2001, 2.5, '40', [40]]],
      until: [[540, 660, 780], [480, 600.5, 610, 840, '600', null, [600]]], pax: [[1, 56], [0, 57, 2.5, '4', null, [4]]], team: [[true, false], [1, 'true', null, []]], mes: [[true, false], [1, 'true', null, []]],
      sal: [[[0], [6, 14, 23], [...Array(12).keys()]], [[], 8, ['8'], [24], [-1], [1.5], [6, '14'], [6, null], [[6]], [...Array(13).keys()], { 0: 6 }]],
      to: [[NY, { es: 'NY', en: 'NY' }], ['Nueva York', { es: 'Nueva York' }, { es: 'N', en: 'N' }, { ...NY, x: 1 }, { es: 'a'.repeat(41), en: 'ab' }, { es: ' NY', en: 'NY' }, { es: 1, en: 2 }, null, [NY]]],
      pm: [[true], [false, 1]], cualquiera: [[], [1]] };
    const prueba = async (k, a) => [await cod(`insert into service_templates (subcategory_id, key, name, svc_kind, attrs) values ($1, 'zz_valor', '{"es": "Valor"}', $2, $3::jsonb)`, [perfil, k, JSON.stringify(a)]), AP.malAttrs(k, a)];
    let n = 0; const mal = [];
    const mirar = async (k, a, va) => { n++; const [b, c] = await prueba(k, a); if ((b === 'pasó') !== va || (c === null) !== va || (b !== 'pasó' && !b.startsWith('23514'))) mal.push(`${k} ${JSON.stringify(a)}: base ${b}, código ${JSON.stringify(c)}, debía ${va ? 'pasar' : 'caer'}`); await q(`delete from catalogo_frases where template_id in (select id from service_templates where key = 'zz_valor')`); await q(`delete from service_templates where key = 'zz_valor'`); };
    for (const [clave, [si, no]] of Object.entries(MU)) for (const [l, va] of [[si, true], [no, false]]) for (const v of l) await mirar('curso', { [clave]: v }, va);
    for (const [k, v, va] of [['unid', MANTEL, true], ['unid', 'pie2', false], ['unid', { es: 'm', en: 'm' }, false], ['unid', { es: 'mantel' }, false], ['unid', { es: 'a'.repeat(21), en: 'ab' }, false], ['cotiza', MANTEL, true], ['cotiza', 'pie2', true], ['cotiza', { es: 'm', en: 'm' }, false], ['cotiza', null, false], ['area', 'pie2', true], ['area', 'cuarto', true], ['area', 'salida', true], ['area', 'pie', true], ['area', 'cuadro', true], ['area', 'yarda', true], ['area', 'punto', true], ['cotiza', 'yarda', true], ['area', 'yardas', false], ['area', MANTEL, false], ['area', 'metro', false], ['curso', MANTEL, false]]) await mirar(k, { u: v }, va);
    ok(n > 80 && !mal.length, `${n} muestras, la misma respuesta en la base y en malAttrs${mal.length ? `\n    ${mal.join('\n    ')}` : ''}`);

    parte('3 · Una plantilla de cada forma: generador, base y alta');
    const antes = (await v1(`select md5(string_agg(t::text, '|' order by id)) as h from service_templates t where key not like 'zz\\_%' and not subcategory_id = any($1)`, [CASOS.map((x) => x[2])])).h, NEG = {}, IDS = {};
    for (const [cat, arch, sub, ts] of CASOS) {
      const g = generar(lista(cat, arch, sub, ts));
      ok(g.status === 0, `${cat}: el generador las acepta (${ts.map((t) => t[3] ?? t[0]).join(', ')})${g.status ? ` · ${g.stderr.slice(0, 300)}` : ''}`);
      if (g.status) continue;
      // Fiestas e Iglesias ya vienen cargadas (0538, 0539): su perfil de verdad manda sobre el de esta prueba. Se quita dentro de la transacción, que se deshace.
      await q(`delete from catalogo_frases where subcategory_id = $1`, [sub]); await q(`delete from service_templates where subcategory_id = $1`, [sub]); await q(`delete from subcategory_profiles where subcategory_id = $1`, [sub]);
      await q(g.stdout.replace(/^(begin|commit);$/gm, ''));
      // 1100: Noche ya trae sugeridos con edad. Esa puerta se prueba más abajo con Deporte: aquí se abre solo para encenderla y se vuelve a cerrar (la lista queda como la dejó 0603).
      const abre = cat === 'NEG-NOCHE' && (await v1(`with x as (insert into catalog_age_ready (category_id) values ($1) on conflict do nothing returning 1) select count(*)::int as n from x`, [cat])).n;
      await q(`update categories set catalog_on = true where id = $1`, [cat]);
      if (abre) await q(`delete from catalog_age_ready where category_id = $1`, [cat]);
      const b = NEG[cat] = await v1(`select id, city_id as city, owner_user_id::text as yo, operation as op from businesses where category_id = $1 and status = 'active' order by id limit 1`, [cat]);
      await q(`update businesses set subcategory_ids = array[$2] where id = $1`, [b.id, sub]);
      const T = await AC.plantillasCat(cat, [sub], cx), mias = T.filter((t) => t.name.es.startsWith('Prueba '));
      ok(mias.length === ts.length, `${cat}: se sugieren las ${ts.length} (${mias.length})`);
      const creadas = await AC.altaCatalogo(cx, { cat, negocio: b.id, ciudad: b.city, actor: b.yo, op: b.op ?? 'local', tpls: mias.map((t) => t.id), cust: [] });
      const F = (await q(`select t.key, i.svc_kind as k, i.svc_attrs as a, i.price_cents as c, i.sell, i.is_free as gratis, i.deposit_cents as dep, (${VP.SERVICIO_VIVO('i')}) as vivo from items i join service_templates t on t.id = i.template_id where i.business_id = $1 and t.key like 'zz\\_%'`, [b.id])).rows;
      const malas = ts.filter(([key, k, , , a]) => { const f = F.find((x) => x.key === `zz_${key}`); return !f || f.k !== k || !isDeepStrictEqual(f.a, cat === 'NEG-TRANS' ? (({ sal: _, ...z }) => z)(a) : a) /* TR-2 · la hora de salida la marca el dueño: de una plantilla no pasa */ || f.c !== 0 || f.sell || f.gratis || Number(f.dep) !== 0 || f.vivo; });
      ok(creadas === ts.length && F.length === ts.length && !malas.length, `${cat}: el alta crea ${creadas} filas con sus datos, a $0, sin vender, sin «Gratis» y sin salir${malas.length ? ` (mal: ${malas.map((x) => x[0])}; ${JSON.stringify(F)})` : ''}`);
      const r = await AC.agregarSugerido(cx, b.id, 'svc', mias[0].id);
      ok(r.ok && r.nuevo === false, `${cat}: «Agregar» desde el panel la reconoce`);
      IDS[cat] = mias;
    }
    ok(((await v1(`select form from service_templates where key = 'zz_catequesis'`)).form === 'curso') && ((await v1(`select string_agg(form, ' ' order by id) as f from service_templates where subcategory_id = 'NEG-FE-01' and key like 'zz\\_%'`)).f === 'gratis don tot curso'), 'Iglesias: la plantilla guarda su forma (gratis, don, tot, curso)');

    parte('4 · Sin un dato que su motor exige');
    for (const [cat, arch, sub, ts] of CASOS) {
      const cojas = ts.flatMap(([key, k, a, forma]) => [...(P[arch].pide?.[k] ?? []).map((x) => { const { [x]: _, ...b } = a; return [`${key}_sin_${x}`, k, b, forma]; }), ...(P[arch].formas ? [[`${key}_sin_forma`, k, a, null]] : [])]);
      const g = generar(lista(cat, arch, sub, cojas)), rechaza = cojas.filter(([key]) => new RegExp(`\\(zz_${key}\\): `).test(g.stderr));
      const esCurso = (x) => x[1] === 'curso' && x[0].endsWith('_sin_forma'); // «curso» se guarda igual que se llama: el generador le pone su forma
      ok(g.status === 1 && rechaza.length === cojas.filter((x) => !esCurso(x)).length, `${cat}: el generador rechaza ${rechaza.length} incompletas (${cojas.map((x) => x[0]).join(', ')})`);
      const ids = [];
      for (const [key, k, a, forma] of cojas) ids.push([key, (await v1(`insert into service_templates (subcategory_id, key, name, svc_kind, duration_min, attrs, form) values ($1, $2, '{"es": "Coja"}', $3, 60, $4::jsonb, $5) returning id::text`, [sub, `zz_${key}`, k, JSON.stringify(a), forma])).id]);
      const T = new Set((await AC.plantillasCat(cat, [sub], cx)).map((t) => t.id)), cuela = [];
      for (const [key, id] of ids) if (T.has(id) || (await AC.agregarSugerido(cx, NEG[cat].id, 'svc', id)).ok) cuela.push(key);
      ok(ids.length > 0 && !cuela.length, `${cat}: metidas a mano en la base, ninguna se sugiere ni se agrega${cuela.length ? ` (se cuela: ${cuela})` : ''}`);
    }
    const cruz = generar(lista('NEG-FE', 'fe', 'NEG-FE-01', [['cruzada', 'clase', {}, 'tot']])), otra = generar(lista('NEG-TRANS', 'trans', 'NEG-TRANS-01', [['caja', 'caja', {}, 'gratis']]));
    ok(/la forma «tot» se guarda como «fijo»/.test(cruz.stderr) && /NEG-TRANS no lleva forma/.test(otra.stderr) && !AC.formaCobrable('NEG-FE', 'clase', {}, 'tot') && !AC.formaCobrable('NEG-FE', 'fijo', {}, 'gratis') && !AC.formaCobrable('NEG-FE', 'clase', {}), 'una forma que no casa con cómo se guarda, o en otra categoría, se rechaza');
    ok(/attrs\.dep: solo 0/.test(generar(lista('NEG-NOCHE', 'noche', 'NEG-NOCHE-01', [['mesa', 'mesa', { pax: 4, dep: 5000 }]])).stderr), 'un depósito con dinero en la lista se rechaza: lo pone el negocio');

    parte('5 · Las marcas y la edad');
    const { MARCA_ETIQ } = cargarMarcas(R), enB = (await q(`select key, name from catalog_marks order by key`)).rows;
    ok(isDeepStrictEqual(Object.fromEntries(enB.map((x) => [x.key, x.name])), { ...MARCA_ETIQ }), `las ${enB.length} marcas de la base son las de la app, con el mismo nombre`);
    ok((await v1(`select has_table_privilege('tolatino_app', 'catalog_marks', 'select') and not has_table_privilege('tolatino_app', 'catalog_marks', 'insert') and not has_table_privilege('tolatino_app', 'catalog_marks', 'update') and not has_table_privilege('tolatino_app', 'catalog_marks', 'delete') as b`)).b, 'la app las lee y no las escribe');
    const unaT = (await v1(`select id from service_templates where key = 'zz_mantel'`)).id, marcar = (m) => cod(`update service_templates set marks = $2 where id = $1`, [unaT, m]);
    ok((await marcar(['exterior', 'licencia'])) === 'pasó' && (await marcar(['zz_nadie'])).startsWith('23514') && (await marcar([null])).startsWith('23514') && (await marcar([])) === 'pasó', 'una marca que existe entra; una inventada o vacía, no');
    ok((await cod(`delete from catalog_marks where key = 'pica'`)).startsWith('23514') && (await cod(`update catalog_marks set key = 'zz' where key = 'pica'`)).startsWith('23514') && (await cod(`insert into catalog_marks (key, name) values ('ebt', '{"es":"EBT","en":"EBT"}')`)).startsWith('23514')
      && (await cod(`insert into catalog_marks (key, name) values ('zz_sin_en', '{"es":"Algo"}')`)).startsWith('23514'), 'no se borra, no cambia de clave, no entra una regla ni una sin inglés');
    ok((await v1(`select count(*)::int as n from pg_constraint where conname = 'service_templates_marks_ok'`)).n === 0, 'el check con la lista a mano salió');
    const conM = (cat, n, sub, key, kind, attrs, marcas) => { const J = lista(cat, n, sub, [[key, kind, attrs]]); J.subcategorias[0].servicios[0].fuera = { marcas }; return generar(J); };
    const cancha = (m) => conM('NEG-DEPORTE', 'deporte', 'NEG-DEPORTE-01', 'edad', 'curso', { sem: 4, dep: 0 }, m), g18 = cancha(['18+', 'renuncia', '21+']);
    ok(g18.status === 0 && /marks, notice, form, age_min\) values/.test(g18.stdout) && /array\['renuncia'\]::text\[\], null, null, 21\)/.test(g18.stdout), '18+ y 21+ no quedan de marca: van a age_min, la mayor');
    for (const m of ['tabaco', 'alcohol', 'alcohol:vino', 'ebt', 'tienda']) if (!/no es una marca: .*porción C/.test(cancha([m]).stderr)) ok(false, `«${m}» se rechaza y dice en qué porción entra`);
    ok(/no es una marca: .*falta decidir/.test(cancha(['solo_contacto']).stderr) && /no existe para NEG-DEPORTE/.test(cancha(['pica']).stderr) && /array\['espacio_privado'\]/.test(conM('NEG-NOCHE', 'noche', 'NEG-NOCHE-01', 'sala', 'mesa', { pax: 4, dep: 0 }, ['privado']).stdout), 'una regla sin porción, una marca de otra categoría y una palabra con dos significados');
    ok(!/age_min/.test(cancha(['renuncia']).stdout), 'sin edad, la migración generada no cambia');
    await q(`update categories set catalog_on = false where id = 'NEG-DEPORTE'`);
    await q(g18.stdout.replace(/^(begin|commit);$/gm, ''));
    const E = await v1(`select id, age_min as e, marks, status from service_templates where key = 'zz_edad'`), prende = () => cod(`update categories set catalog_on = true where id = 'NEG-DEPORTE'`);
    ok(E.e === 21 && E.status === 'on' && E.marks.join() === 'renuncia' && (await prende()).startsWith('23514'), 'con un sugerido encendido que pide edad, la categoría no se enciende');
    let ERR = null; try { await q(`update categories set catalog_on = true where id = 'NEG-DEPORTE'`); } catch (e) { ERR = e; }
    ok(/1 de sus sugeridos piden edad mínima/.test(CE.errorDelCatalogo(ERR, true)) && /minimum age/.test(CE.errorDelCatalogo(ERR, false)), 'y el Super Admin lo dice en claro, en ES y EN');
    await q(`update service_templates set status = 'off' where id = $1`, [E.id]);
    ok((await prende()) === 'pasó' && (await cod(`update service_templates set status = 'on' where id = $1`, [E.id])).startsWith('23514') && (await cod(`update service_templates set age_min = 18 where key = 'zz_equipo'`)).startsWith('23514')
      && (await cod(`update service_templates set age_min = 16 where id = $1`, [E.id])).startsWith('23514'), 'apagado, sí; y ya encendida, ni se enciende el sugerido ni se le pone edad a uno encendido');
    ok((await v1(`select (select array_agg(category_id order by category_id) from catalog_age_ready) = array['NEG-BELL','NEG-SALUD'] and not has_table_privilege('tolatino_app', 'catalog_age_ready', 'insert') and not has_table_privilege('tolatino_app', 'catalog_age_ready', 'delete') as b`)).b, 'la lista de categorías cuyo motor exige la edad trae solo Belleza (0603) y Doctores (1077) y la app no la escribe');
    await q(`insert into catalog_age_ready (category_id) values ('NEG-NOCHE')`);
    ok((await cod(`update service_templates set status = 'on' where id = $1`, [E.id])).startsWith('23514'), 'que otra categoría la exija no abre esta');
    await q(`insert into catalog_age_ready (category_id) values ('NEG-DEPORTE')`);
    ok((await cod(`update service_templates set status = 'on' where id = $1`, [E.id])) === 'pasó' && (await cod(`update categories set catalog_on = false where id = 'NEG-DEPORTE'`)) === 'pasó' && (await prende()) === 'pasó', 'con la suya en la lista, sí: el sugerido y la categoría se encienden');

    parte('6 · Super Admin, Auto y Hogar');
    const vp = (k, a) => CS.validarPlantilla({ kinds: [k], modulos: ['svc'] }, { key: 'zz_x', name: { es: 'Prueba', en: 'Test' }, k, a });
    ok(vp('curso', { sem: 8, dep: 0 }).ok && !vp('curso', { sem: '8' }).ok && !vp('curso', { dep: 5000 }).ok && !vp('area', { u: MANTEL }).ok && !vp('fijo', { zz: 1 }).ok && vp('goma', { pm: true }).ok && !vp('fijo', { pm: true }).ok, 'validarPlantilla: los datos que valen entran; los que no, no');
    const ah = await v1(`select count(*)::int as n, count(*) filter (where attrs ?| array['dep', 'plan_n', 'sem', 'horas', 'until', 'pax', 'sal', 'to', 'team', 'mes'] or (attrs ? 'u') <> (svc_kind = 'area'))::int as nuevas from service_templates where subcategory_id ~ '^NEG-(AUTO|HOGAR)-'`);
    ok(ah.n >= 1014 && ah.nuevas === 0, `las ${ah.n} plantillas de Auto y Hogar no llevan ninguna clave nueva, y la unidad la dicen todas las que se cobran por medida, y solo esas (0753)`);
    for (const cat of ['NEG-AUTO', 'NEG-HOGAR']) { const T = await AC.plantillasCat(cat, null, cx), P = (await q(`select t.id::text as id, t.svc_kind = 'plan' and coalesce(t.plan_cada, 'mes') <> 'mes' as otro from service_templates t join subcategorias_vivas v on v.id = t.subcategory_id where v.category_id = $1 and t.status = 'on' and t.module = 'svc'`, [cat])).rows, salen = new Set(T.map((t) => String(t.id)));
      // 23 dic (Hogar H-1b) · Los planes que no son de cada mes (service_templates.plan_cada) no se sugieren hasta H-5.
      const on = P.filter((x) => !x.otro), otros = P.filter((x) => x.otro); ok(on.every((x) => salen.has(x.id)) && on.length > 300, `${cat}: se sugieren todas las encendidas (${on.filter((x) => salen.has(x.id)).length} de ${on.length})`);
      ok(!otros.some((x) => salen.has(x.id)) && (cat === 'NEG-AUTO' || otros.length > 0), `${cat}: ningún plan que no es de cada mes sale sugerido (${otros.length})`); }
    ok(antes === (await v1(`select md5(string_agg(t::text, '|' order by id)) as h from service_templates t where key not like 'zz\\_%' and not subcategory_id = any($1)`, [CASOS.map((x) => x[2])])).h, 'y ninguna plantilla que ya estaba cambió');
  } finally { await C.query('rollback').catch(() => {}); await C.end(); fs.rmSync(tmp, { force: true }); }
  console.log(`\nplantilla-datos: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
