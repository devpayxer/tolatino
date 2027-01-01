// 22 dic (S-1, carril Servicios) · Cargar el catálogo de Belleza no le cambia NADA a un salón que ya está, y ningún servicio que ya publica desaparece: ni los que
// tienen precio ni los que escribió a $0 (servicio, extra o el precio de una persona). SQL directo y el SERVIDOR real, para TODOS los negocios de Belleza de la
// semilla, en una transacción que se deshace:
//   1. Antes: sin familias, perfiles ni sugeridos. La foto: la reserva (citasPublica), sus servicios, la lista, Buscar, el panel y el alta.
//   2. Cargada y apagada (el SQL del generador, el de la 0601): la foto es idéntica.
//   3. Encendida: los servicios de cada salón, sus precios y su reserva siguen idénticos.
//   Con REF=origin/main compara además con el código de ese commit (a mano; el CI no la usa).
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/belleza-sin-cambios.cjs
const path = require('path'), { execFileSync } = require('child_process');
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { lectores, foto, difiere } = require('../lib/hogar-foto.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const CAT = 'NEG-BELL', NEG = 'barberia-el-primo', BUSCAR = ['fade', 'corte', 'barba', 'tatuaje', 'balayage', 'propio a cero'];
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  const v1 = async (t, p) => (await C.query(t, p)).rows[0];
  const cuenta = () => v1(`select (select count(*)::int from subcategory_profiles where subcategory_id like 'NEG-BELL-%') as p, (select count(*)::int from service_templates where subcategory_id like 'NEG-BELL-%') as t, (select catalog_on from categories where id = $1) as on`, [CAT]);
  const leer = (o = {}) => ({ X: lectores(C, o), CI: cargarApp('apps/web/lib/citas.ts', { 'apps/web/lib/db.ts': { db: () => ({ query: (t, p) => C.query(t, p) }), tx: (f) => f(C) } }, o) });
  const F = async (L) => { const f = (await foto(L.X, CAT, BUSCAR)).out; f.reserva = {}; for (const id of Object.keys(f.servicios)) { const r = JSON.parse(JSON.stringify(await L.CI.citasPublica(id, null))); for (const s of [...(r?.servicios ?? []), ...(r?.extras ?? [])]) delete s.cat; f.reserva[id] = r; } return f; };
  const igual = (a, b, m) => { const d = difiere(a, b); ok(!d.length, `${m}${d.length ? ` (cambian ${d.length}: ${d.slice(0, 5).join(', ')})` : ''}`); };
  try {
    await C.query('begin');
    const c0 = await cuenta(); ok(c0.on === false && c0.p === 33 && c0.t === 396, `Belleza está cargada (33 perfiles, 396 sugeridos) y apagada (${JSON.stringify(c0)})`);
    const l = await v1(`select count(*)::int as n, count(*) filter (where i.price_cents <= 0)::int as cero, count(*) filter (where i.subcategory_id is not null or i.template_id is not null)::int as lig from items i join businesses b on b.id = i.business_id where b.category_id = $1 and b.status = 'active' and b.is_demo and i.module = 'svc' and i.removed_at is null`, [CAT]);
    ok(l.n > 0 && l.lig === 0, `ninguno de los ${l.n} servicios de la semilla está ligado al catálogo (${l.cero} a $0): la regla «sin precio no sale» no los toca`);
    // El peor caso, en un salón que ya está: un servicio y un extra propios a $0, y uno con precio que una persona hace a $0.
    const propio = async (n, x, c) => (await v1(`insert into items (business_id, module, section_id, name, price_cents, duration_min, sell, status, is_extra) select $1, 'svc', (select id from item_sections where business_id = $1 and module = 'svc' and removed_at is null order by sort limit 1), jsonb_build_object('es', $2::text, 'en', $2::text), $4, 30, true, 'live', $3 returning id::text`, [NEG, n, x, c])).id;
    const P0 = await propio('Propio a cero', false, 0), X0 = await propio('Extra propio a cero', true, 0), H0 = await propio('Persona a cero', false, 2000);
    await C.query(`insert into staff_services (item_id, member_id, price_cents) select $1, id, 0 from business_members where business_id = $2 and status = 'active' and takes_bookings limit 1`, [H0, NEG]);
    await C.query('set local session_replication_role = replica');
    for (const t of ['service_templates', 'subcategory_profiles']) await C.query(`delete from ${t} where subcategory_id like 'NEG-BELL-%'`);
    await C.query(`delete from catalog_families where category_id = 'NEG-BELL'`); await C.query('set local session_replication_role = origin');
    const L = leer(), antes = await F(L), r = antes.reserva[NEG];
    ok(r.servicios.some((s) => s.id === P0) && r.servicios.some((s) => s.id === H0) && r.extras.some((s) => s.id === X0), 'los propios a $0 (servicio, extra y precio de una persona) salen en la reserva como hasta hoy');
    ok(Object.values(antes.servicios).filter((s) => s.items?.length).length > 0 && antes.lista.rel[0].total > 0 && antes.buscar.fade.platos.total > 0, `la foto trae ${Object.keys(antes.servicios).length} negocios, su lista y Buscar (no está vacía: ${Object.values(antes.servicios).filter((s) => s.items?.length).length} con servicios, ${antes.lista.rel[0].total} en la lista, ${antes.buscar.fade.platos.total} de «fade»)`);
    if (process.env.REF) igual(await F(leer({ ref: process.env.REF })), antes, `el código de ${process.env.REF} da lo mismo`);
    const sql = execFileSync(process.execPath, [path.join(ENT.RAIZ, 'scripts/catalogo/generar.mjs'), '--fuente', 'packages/db/catalogo/belleza.json', '--sql'], { cwd: ENT.RAIZ, encoding: 'utf8', maxBuffer: 16 << 20 }).replace(/^(begin|commit);$/gm, '');
    ok(!/catalog_on\s*=/.test(sql.replace(/--.*$/gm, '')), 'el SQL de la carga no enciende la categoría');
    await C.query(sql); const c1 = await cuenta(); ok(c1.t === 396 && !c1.on, 'cargada otra vez, apagada');
    igual(antes, await F(L), 'cargada y apagada: reserva, servicios, lista, Buscar, panel y alta de todos, idénticos');
    await C.query(`update categories set catalog_on = true where id = $1`, [CAT]);
    const on = await F(L);
    // S-106: encendida, una especialidad que pide permiso y nadie ha comprobado deja de contar en Buscar. Solo a esos salones les cambia el puntaje; su lugar en la lista se sigue comparando.
    const tapa = new Set((await C.query(`select b.id from businesses b where b.category_id = $1 and exists (select 1 from unnest(b.subcategory_ids) s where not exists (select 1 from subcategory_profiles p where p.subcategory_id = s and p.control = 'normal'))`, [CAT])).rows.map((x) => x.id));
    for (const f of [antes, on]) for (const b of Object.values(f.buscar)) for (const x of b.negocios?.items ?? []) if (tapa.has(x.id)) delete x.score;
    igual({ r: antes.reserva, s: antes.servicios, b: antes.buscar }, { r: on.reserva, s: on.servicios, b: on.buscar }, 'encendida: ningún servicio, precio, reserva ni resultado de Buscar de un salón que ya está cambia');
  } catch (e) { fallas++; console.log(`  ✗ error: ${e.stack || e.message}`); } finally { await C.query('rollback').catch(() => {}); await C.end(); }
  console.log(`\n${checks - fallas}/${checks} · ${fallas ? `${fallas} FALLAS` : 'todo en verde'}`);
  process.exit(fallas ? 1 : 0);
})();
