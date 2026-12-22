// 22 dic (contrato de formas de cobro, previo a CA-7b; docs/mapas/catalogo-por-subcategoria.md §8) · SQL directo y los archivos reales de apps/web/lib; lo de la
// base, en UNA transacción que se deshace al final.
//   1. Ninguna categoría pierde ni reordena las formas que tenía antes del contrato (la foto de abajo). Un carril agrega las suyas detrás y no toca esta prueba.
//      Mientras origin/main tenga el código de antes, además se carga de verdad y tienen que ser EXACTAMENTE las mismas. Las constantes de los
//      validadores conservan su nombre y dan la lista de su categoría.
//   2. Cada rubro de Inscripciones valida contra su propia lista: una forma nueva de Niños no la aceptan Educación ni Deporte.
//   3. charge_kinds: las 38 de hoy (35 del catálogo; renta, venta y auto, no), sin los tres checks viejos, con las llaves validadas.
//   4. Una clave que no está en charge_kinds se rechaza en items, plantillas y perfiles (con el código de siempre en los dos últimos); una que no es del
//      catálogo entra en items y no en plantillas ni perfiles; un NULL dentro de kinds se rechaza; vacío entra.
//   5. Agregar una forma es un insert: después entra en los tres. Una clave no se borra, no cambia ni deja de ser del catálogo; la app no la escribe.
//   6. Las tres migraciones se aplican dos veces sin cambiar nada.
//   7. El rechazo de la base se dice en ES/EN (lib/catalogo-errores.ts) y todo nombre de lib/cobro es el de charge_kinds.
// Uso: PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/cobro-contrato.cjs
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const R = ENT.RAIZ;
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);
const INSC = 'curso mes semana clase hora';
const ANTES = { 'NEG-AUTO': 'fijo desde cotiza diag lav goma insp grua', 'NEG-HOGAR': 'visita fijo hora area pres emer plan', 'NEG-SALUD': 'cons tele walk free proc', 'NEG-PRO': 'cons fijo hora pct walk cotiza',
  'NEG-FIESTA': 'pack hora unid fijo visita cotiza', 'NEG-TRANS': 'asiento priv caja cotiza', 'NEG-NOCHE': 'cover lista mesa vip evento fecha', 'NEG-EDU': INSC, 'NEG-NINOS': INSC, 'NEG-DEPORTE': INSC, 'NEG-FE': 'clase fijo curso' };
const DB = { 'apps/web/lib/db.ts': { db: () => { throw new Error('aquí no se consulta la base'); }, tx: () => { throw new Error('aquí no se consulta la base'); } } };

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  let sp = 0;
  const q = async (t, p) => { const n = `cob_${++sp}`; await C.query(`savepoint ${n}`); try { const r = await C.query(t, p); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const cae = async (t, p) => { try { await q(t, p); return null; } catch (e) { return e; } };
  const cod = async (t, p) => (await cae(t, p))?.code ?? 'pasó';
  try {
    parte('1 · Las formas de cada categoría son las de antes');
    const KS = cargarApp('apps/web/lib/catalogo-kinds.ts', DB), cats = (k) => Object.keys(k.KINDS_CAT).filter((c) => k.kindsDe(c).length).sort();
    const foto = (k) => JSON.stringify(cats(k).map((c) => [c, k.kindsDe(c).join(' ')]));
    const falta = Object.keys(ANTES).filter((c) => !`${KS.kindsDe(c).join(' ')} `.startsWith(`${ANTES[c]} `));
    ok(!falta.length, `las 11 categorías conservan sus formas de antes, en su orden${falta.length ? ` (no: ${falta})` : ''}`);
    for (const c of ['NEG-FOOD', 'NEG-MERC', 'NEG-TIENDA']) ok(KS.kindsDe(c).length === 0, `${c} sigue sin formas`);
    let viejo = '';
    try { viejo = execFileSync('git', ['show', 'origin/main:apps/web/lib/catalogo-kinds.ts'], { cwd: R, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { /* el CI trae un solo commit */ }
    if (viejo && !/cobro\/indice/.test(viejo)) ok(foto(cargarApp('apps/web/lib/catalogo-kinds.ts', DB, { ref: 'origin/main' })) === foto(KS), 'iguales a las de origin/main, cargado de verdad');
    else console.log('  · origin/main no está o ya trae el contrato: vale la foto de esta prueba');
    const OF = cargarApp('apps/web/lib/oficios.ts', DB), SV = cargarApp('apps/web/lib/servicios.ts', DB), INS = cargarApp('apps/web/lib/inscripciones-comun.ts');
    const j = (x) => [...x].join(' ');
    const CTE = { 'NEG-AUTO': OF.KINDS.auto, 'NEG-HOGAR': OF.KINDS.hogar, 'NEG-SALUD': SV.KINDS_SP.salud, 'NEG-PRO': SV.KINDS_SP.pro, 'NEG-FIESTA': SV.KINDS_FIESTA, 'NEG-TRANS': SV.KINDS_TRANS, 'NEG-NOCHE': SV.KINDS_NOCHE, 'NEG-FE': KS.KINDS_FE,
      'NEG-EDU': INS.KINDS_INSC_RUB.edu, 'NEG-NINOS': INS.KINDS_INSC_RUB.ninos, 'NEG-DEPORTE': INS.KINDS_INSC_RUB.dep }, mala = Object.keys(CTE).filter((c) => j(CTE[c]) !== j(KS.kindsDe(c)));
    ok(!mala.length && j(INS.KINDS_INSC).startsWith(INSC), `las constantes de los validadores conservan su nombre y dan la lista de su categoría${mala.length ? ` (no: ${mala})` : ''}`);

    parte('2 · Cada rubro de Inscripciones, su lista');
    const conNueva = cargarApp('apps/web/lib/servicios.ts', { ...DB, 'apps/web/lib/cobro/ninos.ts': { NINOS: { cat: 'NEG-NINOS', kinds: [...INSC.split(' '), 'zz_dia'] } } });
    ok(conNueva.limpiarInsc('zz_dia', 5000, {}, 'ninos').ok && !conNueva.limpiarInsc('zz_dia', 5000, {}, 'edu').ok && !conNueva.limpiarInsc('zz_dia', 5000, {}, 'dep').ok, 'una forma nueva de Niños la acepta Niños, y ni Educación ni Deporte');
    ok(['edu', 'ninos', 'dep'].every((r) => INSC.split(' ').slice(1).every((k) => SV.limpiarInsc(k, 5000, {}, r).ok)), 'las de hoy siguen entrando en los tres');

    await C.query('begin');
    parte('3 · charge_kinds');
    const n = await v1(`select count(*)::int as n, count(*) filter (where en_catalogo)::int as cat, string_agg(key, ' ' order by key) filter (where not en_catalogo) as no from charge_kinds`);
    ok(n.n >= 38 && n.cat >= 35 && (n.no ?? '').split(' ').every((k) => ['', 'auto', 'renta', 'venta'].includes(k)), `están todas; fuera del catálogo, como mucho auto, renta y venta (${n.n}, ${n.cat}, ${n.no})`);
    const viejos = await v1(`select count(*)::int as n from pg_constraint where conname in ('items_svc_kind_check', 'service_templates_svc_kind_check', 'subcategory_profiles_kinds_ok', 'subcategory_profiles_kinds_check')`);
    const fk = (await q(`select conname, convalidated as v from pg_constraint where conname in ('items_svc_kind_fk', 'service_templates_svc_kind_fk') and contype = 'f' and confrelid = 'charge_kinds'::regclass`)).rows;
    ok(viejos.n === 0 && fk.length === 2 && fk.every((x) => x.v), `los checks viejos ya no están y las dos llaves quedaron validadas (${viejos.n} · ${JSON.stringify(fk)})`);
    const priv = await v1(`select has_table_privilege('tolatino_app', 'charge_kinds', 'select') as s, has_table_privilege('tolatino_app', 'charge_kinds', 'insert') or has_any_column_privilege('tolatino_app', 'charge_kinds', 'insert, update') or has_table_privilege('tolatino_app', 'charge_kinds', 'delete') as w`);
    ok(priv.s && !priv.w, 'la app la lee y no la escribe');

    parte('4 · Lo que no está en charge_kinds no entra');
    const neg = (await v1(`select id from businesses where status = 'active' order by id limit 1`)).id;
    const perfil = (await v1(`select subcategory_id as id from subcategory_profiles order by subcategory_id limit 1`)).id;
    const it = (k) => [`insert into items (business_id, module, name, price_cents, svc_kind) values ($1, 'svc', '{"es": "Servicio x"}', 1000, $2)`, [neg, k]];
    const tp = (k, key = 'cob_x') => [`insert into service_templates (subcategory_id, key, name, svc_kind) values ($1, $3, '{"es": "Sugerido x"}', $2)`, [perfil, k, key]];
    const pf = (ks) => ['update subcategory_profiles set kinds = $2::text[] where subcategory_id = $1', [perfil, ks]];
    ok(await cod(...it('zz_silla')) === '23503', 'items: una forma inventada se rechaza (llave, 23503)');
    const eT = await cae(...tp('zz_silla')), eP = await cae(...pf(['fijo', 'zz_silla']));
    ok(eT?.code === '23514' && eP?.code === '23514', `plantillas y perfiles: también, con el código de siempre (${eT?.code}, ${eP?.code})`);
    ok(await cod(`update service_templates set svc_kind = 'zz_silla' where id = (select min(id) from service_templates where module = 'svc')`) === '23514', 'y al cambiar la forma de una plantilla que ya existe');
    ok(await cod(...pf(['fijo', null])) === '23514', 'un NULL dentro de kinds se rechaza');
    ok(await cod(...pf([])) === 'pasó', 'kinds vacío (perfil solo de productos) entra');
    await q(`insert into charge_kinds (key, name, en_catalogo) values ('zz_solo', '{"es": "Solo del motor"}', false)`);
    ok(await cod(...it('zz_solo')) === 'pasó' && await cod(...tp('zz_solo')) === '23514' && await cod(...pf(['zz_solo'])) === '23514', 'una que no es del catálogo (hoy renta, venta y auto) entra en items y no en plantillas ni perfiles, como antes');
    for (const k of ['renta', 'venta', 'auto']) ok(await cod(...it(k)) === 'pasó', `«${k}» sigue entrando en items`);
    ok(await cod(`insert into items (business_id, module, name, price_cents) values ($1, 'svc', '{"es": "Sin forma"}', 1000)`, [neg]) === 'pasó', 'un servicio sin forma (Belleza) sigue entrando');

    parte('5 · Agregar una forma es un insert');
    await q(`insert into charge_kinds (key, name) values ('zz_silla', '{"es": "Por silla", "en": "Per chair"}') on conflict (key) do nothing`);
    ok(await cod(...it('zz_silla')) === 'pasó' && await cod(...tp('zz_silla', 'cob_silla')) === 'pasó' && await cod(...pf(['fijo', 'zz_silla'])) === 'pasó', 'con su insert, entra en items, plantillas y perfiles');
    ok(await cod(`delete from charge_kinds where key = 'vip'`) === '23514' && await cod(`update charge_kinds set key = 'vip2' where key = 'vip'`) === '23514' && await cod(`update charge_kinds set en_catalogo = false where key = 'vip'`) === '23514', 'una forma no se borra, no cambia de clave ni deja de ser del catálogo');
    ok(await cod(`update charge_kinds set name = '{"es": "Zona VIP", "en": "VIP area"}' where key = 'vip'`) === 'pasó' && await cod(`update charge_kinds set en_catalogo = true where key = 'zz_solo'`) === 'pasó', 'una migración sí corrige su nombre y la hace del catálogo');
    ok(await cod(`insert into charge_kinds (key, name) values ('Mala Clave', '{"es": "Mala"}')`) === '23514' && await cod(`insert into charge_kinds (key, name) values ('sin_nombre', '{"en": "X"}')`) === '23514', 'una clave o un nombre mal escritos se rechazan');
    await C.query('rollback');

    parte('6 · Las migraciones, dos veces');
    await C.query('begin');
    const estado = async () => JSON.stringify([(await q(`select conname, convalidated, pg_get_constraintdef(oid) as d from pg_constraint where conrelid in ('items'::regclass, 'service_templates'::regclass, 'subcategory_profiles'::regclass, 'charge_kinds'::regclass) order by 1`)).rows,
      (await q(`select tgrelid::regclass::text as t, tgname, pg_get_triggerdef(oid) as d from pg_trigger where not tgisinternal and tgname in ('subcategory_profiles_formas', 'service_templates_forma', 'charge_kinds_fija') order by 2`)).rows,
      (await q('select key, name, en_catalogo from charge_kinds order by key')).rows]);
    const e0 = await estado(), DM = path.join(R, 'packages/db/migrations');
    let err = null;
    try { for (let i = 0; i < 2; i++) for (const f of fs.readdirSync(DM).filter((x) => /^052[567]_/.test(x)).sort()) await C.query(fs.readFileSync(path.join(DM, f), 'utf8').replace(/^(begin|commit);$/gm, '')); } catch (e) { err = e.message; }
    ok(!err && e0 === await estado(), `0525, 0526 y 0527 otra vez, dos veces: nada cambia (${err ?? 'ok'})`);

    parte('7 · Los nombres y el rechazo en ES/EN');
    const ERR = cargar('apps/web/lib/catalogo-errores.ts');
    ok(ERR.errorDelCatalogo(eT, true) === 'La forma de cobro «zz_silla» no existe en el catálogo: elige otra.' && /^The way to charge “zz_silla”/.test(ERR.errorDelCatalogo(eP, false) ?? ''), `el rechazo se dice claro (${ERR.errorDelCatalogo(eT, true)})`);
    const COM = cargar('apps/web/lib/catalogo-sub-comun.ts', { './marcas/indice': cargarApp('apps/web/lib/marcas/indice.ts') }), nom = new Map((await q('select key, name from charge_kinds')).rows.map((x) => [x.key, x.name]));
    const todas = [...new Set(cats(KS).flatMap((c) => KS.kindsDe(c)))], mal = todas.filter((k) => COM.kindEtiqueta(k) !== nom.get(k)?.es || COM.kindEtiqueta(k, true) !== nom.get(k)?.en);
    ok(todas.length >= 35 && !mal.length, `las ${todas.length} formas tienen nombre ES/EN, el mismo de la base${mal.length ? ` (no: ${mal})` : ''}`);
    ok(COM.kindEtiqueta('fijo') === 'Precio fijo' && COM.kindEtiqueta('goma', true) === 'Per tire' && COM.kindEtiqueta('hora') === 'Por hora', 'las 14 que ya tenían nombre conservan el suyo');
  } finally { await C.query('rollback').catch(() => {}); await C.end(); }
  console.log(`\ncobro-contrato: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
