// 22 dic (CA-7a, porción P; plan docs/diseno/plan/ca7a.md, comprobaciones 3, 6 y 9) · Cargar el catálogo de una categoría que no usa oficios (Fiestas, Iglesias) no
// cambia NADA para sus negocios ni sus clientes; encenderlo cambia solo lo esperado. SQL directo y el SERVIDOR real (la misma foto de Hogar, hogar-foto.cjs), para
// TODOS los negocios de la semilla de esa categoría, en una transacción que se deshace al final. La usan pruebas/e2e/<categoría>-sin-cambios.cjs.
const path = require('path'), { execFileSync } = require('child_process');
const ENT = require('./entorno.cjs');
const { lectores, foto, difiere, plano } = require('./hogar-foto.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const RAIZ = ENT.RAIZ;

/* La ficha y el panel de una categoría con su propio motor: lo que devuelve su página pública, la reserva de cada servicio y «Lo que vendes › Servicios». */
function lector(publica) {
  return async (X, id) => {
    const M = X.memo ??= { FI: X.L('ficha'), SV: X.L('servicios') };
    const cuenta = (await X.q(`select ${X.VP.SERVICIOS_CONTADOS('b')} as n, perfil_fuerza(b.id) as f from businesses b where b.id = $1`, [id])).rows[0];
    return { ficha: { base: plano(await M.FI.ficha(id, 'es')), ...(await publica(X, id)) }, panel: { ...plano(await M.SV.serviciosPanel(id)), cuenta: cuenta.n, fuerza: cuenta.f } };
  };
}

async function sinCambios(cfg) {
  const { CAT, lista, buscar, publica, esperado, edita, extra, escribe } = cfg;
  const porNegocio = lector(publica);
  let fallas = 0, checks = 0;
  const ok = (c, m) => { checks++; if (!c) fallas++; escribe(c, m); };
  const parte = (m) => console.log(`\n${m}`);
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  const v1 = async (t, p) => (await C.query(t, p)).rows[0];
  const cuenta = () => v1(`select (select count(*)::int from catalog_families where category_id = $1) as f, (select count(*)::int from subcategory_profiles where subcategory_id like $1 || '-%') as p,
      (select count(*)::int from service_templates where subcategory_id like $1 || '-%') as t, (select count(*)::int from service_templates where subcategory_id like $1 || '-%' and status = 'off' and control = 'permiso') as permiso,
      (select count(*)::int from service_templates where subcategory_id like $1 || '-%' and status = 'off' and control = 'abogado') as abogado,
      (select count(*)::int from subcategory_controls where subcategory_id like $1 || '-%' and control = 'permiso') as subs, (select catalog_on from categories where id = $1) as on`, [CAT]);
  const X = lectores(C), F = () => foto(X, CAT, buscar, porNegocio, true);
  const SUMA = (x) => ['f', 'p', 't', 'permiso', 'abogado', 'subs'].every((k) => x[k] === cfg.cifras[k]);
  try {
    await C.query('begin');
    parte('1 · Antes de cargar');
    const c0 = await cuenta();
    ok(c0.on === false, `${CAT} está cargada y apagada en la base (ninguna migración la enciende)`);
    ok(SUMA(c0), `familias, perfiles, sugeridos y apagados de la lista (${JSON.stringify(c0)})`);
    const ligados = (await v1(`select count(*)::int as n from items i join service_templates t on t.id = i.template_id where t.subcategory_id like $1 || '-%' and i.removed_at is null`, [CAT])).n; // los que otra prueba creó y quitó no son de nadie
    ok(ligados === 0, `ningún negocio tiene servicios de los sugeridos (${ligados})`);
    await C.query(`set local session_replication_role = replica`);
    for (const t of [`delete from service_templates where subcategory_id like '${CAT}-%'`, `delete from subcategory_profiles where subcategory_id like '${CAT}-%'`, `delete from catalog_families where category_id = '${CAT}'`]) await C.query(t);
    await C.query(`set local session_replication_role = origin`);
    // Una foto de descarte: la primera lectura de la lista pone al día los filtros del día (refrescarFiestasCiudad), que no tiene que ver con la carga.
    await F();
    const vacia = await cuenta(), antes = await F();
    ok(vacia.f + vacia.p + vacia.t === 0, 'sin familias, perfiles ni sugeridos');
    const total = (await v1(`select count(*)::int as n from businesses where category_id = $1 and is_demo`, [CAT])).n, fichas = Object.values(antes.out.servicios).filter((s) => s.items?.length);
    ok(antes.n === total && total >= 15 && fichas.length >= 15, `la foto trae los ${antes.n} negocios (${fichas.length} con servicios)`);
    ok(antes.out.lista.rel[0].total > 0 && buscar.filter((t) => antes.out.buscar[t].platos.total > 0).length >= 3, `y la lista y Buscar traen resultados (${buscar.filter((t) => antes.out.buscar[t].platos.total > 0).join(', ')})`);
    ok(antes.out.alta === null, 'el alta usa su lista de siempre');

    parte('2 · Cargada y apagada: nada cambia');
    const carga = execFileSync(process.execPath, [path.join(RAIZ, 'scripts/catalogo/generar.mjs'), '--fuente', `packages/db/catalogo/${lista}.json`, '--sql'], { cwd: RAIZ, encoding: 'utf8', maxBuffer: 16 << 20 }).replace(/^(begin|commit);$/gm, '');
    // 0570 · El control de una subcategoría vive en subcategory_controls y esta recarga no lo toca. Una lista que todavía lo traiga en el perfil se carga como antes de la 0570.
    const sql = /insert into subcategory_profiles \([^)]*\bcontrol\b/.test(carga) ? `alter table subcategory_profiles disable trigger subcategory_profiles_control; ${carga}; alter table subcategory_profiles enable trigger subcategory_profiles_control` : carga;
    ok(!/catalog_on\s*=/.test(sql.replace(/--.*$/gm, '')), 'el SQL de la carga no toca catalog_on');
    await C.query(sql);
    const c1 = await cuenta();
    ok(SUMA(c1) && c1.on === false, `cargada (${JSON.stringify(c1)})`);
    const cargada = await F(), d1 = difiere(antes.out, cargada.out);
    ok(!d1.length, `ficha, reserva, lista, Buscar, panel y alta de los ${cargada.n} negocios: idénticos${d1.length ? ` (cambian ${d1.length}: ${d1.slice(0, 8).join(', ')})` : ''}`);
    const u = (await v1(`select id from users order by created_at, id limit 1`)).id;
    await C.query(`update service_templates set name = '{"es":"Nombre corregido","en":"Fixed name"}', status = 'off', updated_by = $1 where subcategory_id = $2 and key = $3`, [u, edita.sub, edita.key]);
    await C.query(`update subcategory_profiles set cta = 'llamar', updated_by = $1 where subcategory_id = $2`, [u, edita.sub]);
    await C.query(sql);
    const c2 = await cuenta(), ed = await v1(`select t.name->>'es' as es, t.status, p.cta from service_templates t join subcategory_profiles p using (subcategory_id) where t.subcategory_id = $1 and t.key = $2`, [edita.sub, edita.key]);
    ok(SUMA(c2), 'cargar dos veces no duplica nada');
    ok(ed.es === 'Nombre corregido' && ed.status === 'off' && ed.cta === 'llamar', 'lo que corrigió el Super Admin (nombre, apagado, botón) no lo pisa la recarga');

    parte('3 · Encendida: solo cambia lo esperado');
    await C.query(`update categories set catalog_on = true where id = $1`, [CAT]);
    const on = await F(), d2 = difiere(antes.out, on.out);
    const PUEDE = [/^panel\.[^.]+\.sug(\.|$)/, /^lista\.(rel|near)\.\d+\.items\.\d+\.perfilSub(\.|$)/, /^vista\.(es|en)\.(ctx\.(familias|famLista)|pestanas|grupos\.need|nGrupos)(\.|$)/, /^alta(\.|$)/];
    const deMas = d2.filter((x) => !PUEDE.some((re) => re.test(x)));
    ok(!deMas.length, `encendida no cambia fichas, reservas, servicios, precios, citas, reglas ni Buscar${deMas.length ? ` (de más: ${deMas.slice(0, 8).join(', ')})` : ''}`);
    esperado.forEach(([re, que]) => ok(d2.some((x) => re.test(x)), que));
    const off = new Set((await C.query(`select t.id::text from service_templates t where t.subcategory_id like $1 || '-%' and t.status = 'off'`, [CAT])).rows.map((x) => x.id));
    ok(!on.out.alta.tpl.some((t) => off.has(t.id)) && !Object.values(on.out.panel).some((p) => p.sug?.sug.some((t) => off.has(t.id))), 'ni el alta ni el panel sugieren lo apagado');
    ok(!/"(control|motivo|license_need|marcas|control_reason)"/.test(JSON.stringify([Object.values(on.out.panel).map((p) => p.sug), on.out.alta])), 'el control y su motivo no viajan al negocio');
    await extra({ C, X, ok, v1, CAT });

    parte('4 · Apagada otra vez');
    await C.query(`update categories set catalog_on = false where id = $1`, [CAT]);
    const d3 = difiere(antes.out, (await F()).out);
    ok(!d3.length, `vuelve a ser la de antes${d3.length ? ` (${d3.slice(0, 8).join(', ')})` : ''}`);
  } catch (e) {
    fallas++; console.log(`  ✗ error: ${e.stack || e.message}`);
  } finally { await C.query('rollback').catch(() => {}); await C.end(); }
  console.log(`\n${checks - fallas}/${checks} · ${fallas ? `${fallas} FALLAS` : 'todo en verde'}`);
  process.exit(fallas ? 1 : 0);
}

/* Cada sugerido encendido lo acepta su motor (filaDe, la misma puerta del alta y del panel) y la base lo guarda: todo en una savepoint que se deshace. Devuelve las
   formas que hoy no se pueden sugerir, contadas. */
async function cadaUno({ C, X, ok, CAT }, sinSugerir) {
  const AC = X.L('onb/alta-catalogo'), CS = X.CS;
  const T = (await C.query(`select t.id::text, t.subcategory_id as sub, t.name, t.descr as desc, t.module as mod, coalesce(t.svc_kind, '') as k, t.form as forma, t.duration_min as dur, coalesce(t.attrs, '{}'::jsonb) as a, t.unit, t.shop_kind as sk, t.sort
      from service_templates t join subcategories s on s.id = t.subcategory_id where s.category_id = $1 and t.status = 'on' order by s.sort, s.id, t.sort`, [CAT])).rows;
  const perfiles = await CS.perfilesDe([...new Set(T.map((t) => t.sub))], C), filas = [], no = {};
  for (const t of T) { const f = AC.filaDe(CAT, t, perfiles.get(t.sub), 'local'); if (f) filas.push(f); else no[t.k] = (no[t.k] ?? 0) + 1; }
  ok(JSON.stringify(no) === JSON.stringify(sinSugerir), `de ${T.length} encendidos, el motor acepta ${filas.length}; no acepta ${JSON.stringify(no)}`);
  const neg = (await C.query(`select id from businesses where category_id = $1 order by id limit 1`, [CAT])).rows[0].id;
  await C.query('savepoint filas');
  const n0 = (await C.query(`select count(*)::int as n from items where business_id = $1`, [neg])).rows[0].n;
  await AC.insertarFilas(C, neg, filas, new Map());
  const r = (await C.query(`select count(*)::int as n, count(*) filter (where price_cents = 0 and not sell and not is_free)::int as cero from items where business_id = $1 and template_id is not null and removed_at is null`, [neg])).rows[0];
  ok(n0 >= 0 && r.n === filas.length && r.cero === r.n, `la base guarda las ${r.n} filas, todas sin precio, sin vender y sin marcar «Gratis»`);
  await C.query('rollback to savepoint filas');
}
module.exports = { sinCambios, cadaUno };
