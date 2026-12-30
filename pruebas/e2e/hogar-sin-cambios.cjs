// 22 dic (CA-7a, porción H; plan docs/diseno/plan/ca7a.md, comprobaciones 6 y 9) · Cargar el catálogo de Hogar no cambia NADA para sus negocios ni sus clientes;
// encenderlo cambia solo lo de H4. SQL directo y el SERVIDOR real (pruebas/lib/hogar-foto.cjs), para TODOS los negocios de Hogar de la semilla, en una
// transacción que se deshace al final:
//   1. Antes: sin familias, perfiles ni sugeridos de Hogar. Se toma la foto: ficha, panel (con su cuenta de servicios y la fuerza del perfil), servicios, reglas,
//      citas y cotizaciones, lo que se pregunta al reservar, la lista de la categoría, sus filtros en ES y EN, Buscar y el alta.
//   2. Se carga con el SQL del generador (el de la 0530): la foto es idéntica. Cargar otra vez no duplica, y lo que editó el Super Admin se queda.
//   3. Encendida: cambian el botón de la tarjeta, los chips de familia, los sugeridos del panel, las especialidades de la ficha y el alta; nada más.
//   4. Apagada otra vez: la foto del principio.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/hogar-sin-cambios.cjs
const path = require('path'), { execFileSync } = require('child_process');
const ENT = require('../lib/entorno.cjs');
const { lectores, foto, difiere } = require('../lib/hogar-foto.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const CAT = 'NEG-HOGAR';
// Palabras de negocio, de servicio y de alias (las de alias solo encuentran algo cuando un negocio agrega ese sugerido).
const BUSCAR = ['plomero', 'fuga de agua', 'pintura', 'piscina verde', 'abonar cesped', 'cctv', 'quitar aislamiento', 'limpieza', 'mudanza', 'techo', 'cerrajero', 'electricista'];
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  const v1 = async (t, p) => (await C.query(t, p)).rows[0];
  const cuenta = () => v1(`select (select count(*)::int from catalog_families where category_id = $1) as f, (select count(*)::int from subcategory_profiles where subcategory_id like $1 || '-%') as p,
      (select count(*)::int from service_templates where subcategory_id like $1 || '-%') as t, (select count(*)::int from service_templates where subcategory_id like $1 || '-%' and status = 'off' and control = 'permiso') as off,
      (select catalog_on from categories where id = $1) as on`, [CAT]);
  const X = lectores(C), F = () => foto(X, CAT, BUSCAR);
  try {
    await C.query('begin');
    parte('1 · Antes de cargar');
    const c0 = await cuenta();
    ok(c0.on === false, 'Hogar está cargada y apagada en la base (ninguna migración la enciende)');
    ok(c0.f === 10 && c0.p === 58 && c0.t === 586 && c0.off === 7, `10 familias, 58 perfiles y 586 sugeridos, 7 apagados por permiso (${JSON.stringify(c0)})`);
    // Volver a la base sin el catálogo de Hogar: las familias «no se borran» en la app; aquí, con los disparadores en pausa y dentro de la transacción.
    const ligados = (await v1(`select count(*)::int as n from items i join service_templates t on t.id = i.template_id where t.subcategory_id like $1 || '-%' and i.removed_at is null`, [CAT])).n; // los que otra prueba creó y quitó no son de nadie
    ok(ligados === 0, `ningún negocio tiene servicios de los sugeridos de Hogar (${ligados})`);
    await C.query(`set local session_replication_role = replica`);
    for (const t of [`delete from service_templates where subcategory_id like 'NEG-HOGAR-%'`, `delete from subcategory_profiles where subcategory_id like 'NEG-HOGAR-%'`, `delete from catalog_families where category_id = 'NEG-HOGAR'`]) await C.query(t);
    await C.query(`set local session_replication_role = origin`);
    const vacia = await cuenta(), antes = await F();
    ok(vacia.f + vacia.p + vacia.t === 0, 'sin familias, perfiles ni sugeridos');
    const total = (await v1(`select count(*)::int as n from businesses where category_id = $1`, [CAT])).n, fichas = Object.values(antes.out.ficha).filter(Boolean);
    ok(antes.n === total && total >= 30 && fichas.length >= 30, `la foto trae los ${antes.n} negocios de Hogar (${fichas.length} con servicios en su ficha)`);
    ok(antes.out.lista.rel[0].total > 0 && BUSCAR.filter((t) => antes.out.buscar[t].platos.total > 0).length >= 5, 'y la lista y Buscar traen resultados (la foto no está vacía)');
    ok(antes.out.alta === null, 'el alta de Hogar usa su lista de siempre');

    parte('2 · Cargada y apagada: nada cambia');
    const sql = execFileSync(process.execPath, [path.join(ENT.RAIZ, 'scripts/catalogo/generar.mjs'), '--fuente', 'packages/db/catalogo/hogar.json', '--sql'], { cwd: ENT.RAIZ, encoding: 'utf8', maxBuffer: 16 << 20 }).replace(/^(begin|commit);$/gm, '');
    ok(!/catalog_on\s*=/.test(sql.replace(/--.*$/gm, '')), 'el SQL de la carga no toca catalog_on');
    await C.query(sql);
    const c1 = await cuenta();
    ok(c1.f === 10 && c1.p === 58 && c1.t === 586 && c1.off === 7 && c1.on === false, `cargada (${JSON.stringify(c1)})`);
    const cargada = await F(), d1 = difiere(antes.out, cargada.out);
    ok(!d1.length, `ficha, lista, Buscar, panel y alta de los ${cargada.n} negocios: idénticos${d1.length ? ` (cambian ${d1.length}: ${d1.slice(0, 6).join(', ')})` : ''}`);
    // Comprobación 9 · Cargar dos veces no duplica, y lo que corrigió el Super Admin no lo pisa la recarga.
    const u = (await v1(`select id from users order by created_at, id limit 1`)).id;
    await C.query(`update service_templates set name = '{"es":"Reparar una fuga","en":"Fix a leak"}', status = 'off', updated_by = $1 where subcategory_id = 'NEG-HOGAR-02' and key = 'reparacion_de_fuga'`, [u]);
    await C.query(`update subcategory_profiles set cta = 'llamar', updated_by = $1 where subcategory_id = 'NEG-HOGAR-02'`, [u]);
    await C.query(sql);
    const c2 = await cuenta(), ed = await v1(`select t.name->>'es' as es, t.status, p.cta from service_templates t join subcategory_profiles p using (subcategory_id) where t.subcategory_id = 'NEG-HOGAR-02' and t.key = 'reparacion_de_fuga'`);
    ok(c2.f === 10 && c2.p === 58 && c2.t === 586, 'cargar dos veces no duplica nada');
    ok(ed.es === 'Reparar una fuga' && ed.status === 'off' && ed.cta === 'llamar', 'lo que corrigió el Super Admin (nombre, apagado, botón) no lo pisa la recarga');

    parte('3 · Encendida: solo cambia lo de H4');
    await C.query(`update categories set catalog_on = true where id = $1`, [CAT]);
    const on = await F(), d2 = difiere(antes.out, on.out);
    const PUEDE = [/^panel\.[^.]+\.(espec|perfiles|sug)(\.|$)/, /^ficha\.[^.]+\.(espec|equipo)(\.|$)/, /^lista\.(rel|near)\.\d+\.items\.\d+\.perfilSub(\.|$)/, /^vista\.(es|en)\.(ctx\.(familias|famLista)|grupos\.need)(\.|$)/, /^alta(\.|$)/];
    // Un servicio al que su negocio ya le puso especialidad sí pregunta lo de ella al encender (askServicio); los de otras pruebas de Hogar quedan así. Todos los demás, igual.
    const conEsp = new Set((await C.query(`select i.id::text from items i join businesses b on b.id = i.business_id where b.category_id = $1 and i.subcategory_id is not null`, [CAT])).rows.map((x) => x.id));
    ok(Object.keys(antes.out.ask).filter((x) => !conEsp.has(x)).length >= 30, 'y se comparan las preguntas de los servicios sin especialidad (30 o más)');
    const deMas = d2.filter((x) => !PUEDE.some((re) => re.test(x)) && !(x.startsWith('ask.') && conEsp.has(x.split('.')[1])));
    ok(!deMas.length, `encendida no cambia servicios, precios, citas, reglas, cotizaciones, lo que se pregunta ni Buscar${deMas.length ? ` (de más: ${deMas.slice(0, 6).join(', ')})` : ''}`);
    PUEDE.forEach((re, i) => ok(d2.some((x) => re.test(x)), ['cambian los sugeridos del panel', 'cambian las especialidades de la ficha', 'cambia el botón de la tarjeta', 'salen los chips de familia', 'el alta sale del catálogo'][i]));
    // Hogar ya traía su fila «Qué necesitas» (12 íconos): las familias la reemplazan, no se suman (salía dos veces).
    for (const l of ['es', 'en']) { const v = on.out.vista[l]; ok(v.pestanas.length === 1 && v.nGrupos === antes.out.vista[l].nGrupos && v.grupos.need.opciones.length === 10 && v.grupos.need.opciones.every((x) => /^hc-/.test(x.icono)), `una sola fila «${v.pestanas[0].titulo}», con las 10 familias y su ícono (${l})`); }
    const permiso = new Set((await C.query(`select id::text from service_templates where subcategory_id like 'NEG-HOGAR-%' and status = 'off'`)).rows.map((x) => x.id));
    ok(!on.out.alta.tpl.some((t) => permiso.has(t.id)) && !Object.values(on.out.panel).some((p) => p.sug.some((t) => permiso.has(t.id))), 'ni el alta ni el panel sugieren lo apagado por permiso');
    // H-2 (pieza 5) · Las marcas informativas sí llegan, solo en los servicios que el negocio ya tiene (su panel dice lo mismo que su página).
    const sinMarcas = JSON.stringify([on.out.panel, on.out.alta], (k, v) => (k === 'servicios' && Array.isArray(v) ? v.map((x) => (x && typeof x === 'object' ? { ...x, marcas: undefined } : x)) : v));
    ok(!/"(control|motivo|license_need|marcas|control_reason)"/.test(sinMarcas), 'el control y su motivo no viajan al negocio');

    parte('4 · Apagada otra vez');
    await C.query(`update categories set catalog_on = false where id = $1`, [CAT]);
    const d3 = difiere(antes.out, (await F()).out);
    ok(!d3.length, `vuelve a ser la de antes${d3.length ? ` (${d3.slice(0, 6).join(', ')})` : ''}`);
  } catch (e) {
    fallas++; console.log(`  ✗ error: ${e.stack || e.message}`);
  } finally { await C.query('rollback').catch(() => {}); await C.end(); }
  console.log(`\n${checks - fallas}/${checks} · ${fallas ? `${fallas} FALLAS` : 'todo en verde'}`);
  process.exit(fallas ? 1 : 0);
})();
