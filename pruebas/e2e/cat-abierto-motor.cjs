// 21 dic (catálogo abierto, CA-2b; plan «catalogo-abierto» punto 2 y cambios 7, 10, 11, 15 y 17 de su revisión) · El motor del catálogo por subcategoría
// deja de estar cerrado a Auto. SQL directo y el SERVIDOR real (lib/catalogo-sub.ts, lib/catalogo-kinds.ts con las listas reales de lib/oficios.ts y
// lib/servicios.ts, y app/admin/acciones-catalogo-sub.ts), cargado con pruebas/lib/ts-servidor.cjs; todo en UNA transacción que se deshace al final.
// La categoría de prueba (NEG-SALUD, con su motor de citas: cons, tele, walk, free, proc; admite tienda) la enciende la prueba con su archivo
// pruebas/catalogo/prueba.json, pasado por scripts/catalogo/generar.mjs --sql y aplicado SOLO aquí (nunca una migración).
//   1. El generador: auto.json sigue siendo la 0502 al byte; prueba.json da familias, 3 perfiles, servicios y productos, y se aplica.
//   2. Ningún perfil (de ninguna categoría) usa una familia apagada, inexistente o de otra categoría (lo que el guardián no puede ver sin base).
//   3. validarPerfil con las reglas de la categoría: familia ajena, svc_kind ajeno, vehículo / VIN / síntomas / seguro / forma de cotizar y datos de
//      taller fuera de Auto se rechazan; «no se pide» pasa y no se guarda; kinds vacío solo fuera de Auto.
//   4. validarPlantilla: servicio con forma de cobrar del perfil; producto 'shop' con unidad y clase; 'menu' solo donde el menú es lo principal.
//   5. Las acciones del Super Admin en la categoría de prueba: perfil y plantilla (servicio y producto) con auditoría; familia de Auto rechazada;
//      con catalog_on apagado, nada entra (apagar una plantilla, sí).
//   6. Auto sigue igual: su perfil se valida con sus reglas («No cambió nada»), una familia de Salud no entra.
// Uso: PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/cat-abierto-motor.cjs
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const R = ENT.RAIZ;

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  let sp = 0;
  const conSp = async (f) => { const n = `cam_${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p));
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const B = { db: () => ({ query: q }), tx: (f) => conSp(() => f(C)) };
  const CFG = { valor: async (k) => Number((await v1(`select cfg_int($1) as v`, [k])).v) };
  const auditados = [];
  let yo = null;
  const AUTO = cargar('apps/web/lib/catalogo-auto-comun.ts'), COMUN = cargar('apps/web/lib/catalogo-sub-comun.ts', { './marcas/indice': cargarApp('apps/web/lib/marcas/indice.ts') });
  const CS = cargar('apps/web/lib/catalogo-sub.ts', { './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './attrs-plantilla': cargar('apps/web/lib/attrs-plantilla.ts'), './db': B, './catalogo-auto-comun': AUTO });
  const OF = cargar('apps/web/lib/oficios.ts', { './motivo-seguridad': cargar('apps/web/lib/motivo-seguridad.ts', { './idioma': { idioma: async () => 'es' } }), './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './db': B, './config': CFG, './catalogo-sub': CS, './catalogo-auto-comun': AUTO, './solicitudes': {}, './esp-etiquetas': {} });
  const INS = cargar('apps/web/lib/inscripciones-comun.ts');
  const SV = cargar('apps/web/lib/servicios.ts', { './motivo-seguridad': cargar('apps/web/lib/motivo-seguridad.ts', { './idioma': { idioma: async () => 'es' } }), './modelo-precios': cargar('apps/web/lib/modelo-precios.ts'), './db': B, './config': CFG, './inscripciones-comun': INS, './salud-pro': {}, './estados': cargar('apps/web/lib/estados.ts'), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './salud-compat': cargarApp('apps/web/lib/salud-compat.ts'), './fe-comun': cargarApp('apps/web/lib/fe-comun.ts') });
  const KS = cargar('apps/web/lib/catalogo-kinds.ts', { './oficios': OF, './servicios': SV, './inscripciones-comun': INS, './catalogo-auto-comun': AUTO, './modulos-editor': cargar('apps/web/lib/modulos-editor.ts') });
  const AS = cargar('apps/web/app/admin/acciones-catalogo-sub.ts', {
    'next/cache': { revalidatePath() {} }, '@/lib/db': B, '@/lib/catalogo-kinds': KS, '@/lib/catalogo-sub': CS, '@/lib/catalogo-sub-comun': COMUN, '@/lib/catalogo-auto-comun': AUTO,
    '@/lib/admin': { staff: async () => ({ id: yo, puede: (m, a) => m === 'cat' && a === 'editar' }), auditar: async (c, e) => { auditados.push(e); } },
  });
  const reglas = async (cat) => ({ ...KS.reglasDe(cat), familias: (await CS.familiasDe(cat, true)).map((f) => f.key) });
  try {
    await C.query('begin');
    // 1071 (DO-2) · Doctores ya trae su catálogo: aquí se aparta entero (dentro de la transacción, que se deshace) para probar el motor con un archivo recién cargado.
    await C.query(`set local session_replication_role = replica; delete from service_templates where subcategory_id in (select id from subcategories where category_id = 'NEG-SALUD');
      delete from subcategory_controls where subcategory_id in (select id from subcategories where category_id = 'NEG-SALUD'); delete from subcategory_profiles where subcategory_id in (select id from subcategories where category_id = 'NEG-SALUD');
      delete from catalog_families where category_id = 'NEG-SALUD'; set local session_replication_role = origin`);
    yo = (await v1(`select u.id::text as id from users u order by u.created_at, u.id limit 1`))?.id ?? null;

    parte('1 · El generador');
    const gen = (...a) => execFileSync(process.execPath, [path.join(R, 'scripts/catalogo/generar.mjs'), ...a], { cwd: R, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    ok(/0502_catalogo_auto_v3\.sql: al día/.test(gen('auto', '--revisar')), 'auto.json sigue generando exactamente la 0502 (comparada al byte)');
    const sql = gen('--fuente', 'pruebas/catalogo/prueba.json', '--sql');
    const sqlM = gen('--fuente', 'pruebas/catalogo/pruebaproductos.json', '--sql');
    ok(/insert into catalog_families/.test(sql) && !/module, unit, shop_kind/.test(sql) && /module, unit, shop_kind/.test(sqlM), 'prueba.json (Salud) da familias y servicios; pruebaproductos.json (Mercados), productos');
    // Una lista grande por tubería sale ENTERA (22 dic: process.exit la cortaba en 64 KB sin avisar). La de Auto sin comentarios ya pasa de ese tamaño.
    const largo = require('child_process').spawnSync('bash', ['-c', `node scripts/catalogo/generar.mjs --fuente packages/db/catalogo/auto.json --sql | cat`], { cwd: R, encoding: 'utf8', maxBuffer: 64e6 }).stdout;
    ok(largo.length > 65536 && /commit;\s*$/.test(largo), `una lista grande sale entera por una tubería (${largo.length} caracteres, termina en commit)`);
    let malo = null;
    try { gen('--fuente', 'pruebas/catalogo/prueba.json'); } catch (e) { malo = e.status; }
    ok(malo === 1, 'un archivo fuera de packages/db/catalogo no hace migración (solo --sql)');
    const tmp = path.join(process.env.PRUEBAS_SALIDA || require('os').tmpdir(), 'catabiertomalo.json'), J = JSON.parse(fs.readFileSync(path.join(R, 'pruebas/catalogo/prueba.json'), 'utf8'));
    const rechaza = (cambiar) => { const x = JSON.parse(JSON.stringify(J)); cambiar(x); fs.mkdirSync(path.dirname(tmp), { recursive: true }); fs.writeFileSync(tmp, JSON.stringify(x));
      try { gen('--fuente', tmp, '--sql'); return ''; } catch (e) { return String(e.stderr); } };
    ok(/fuera de los de NEG-SALUD/.test(rechaza((x) => { x.subcategorias[0].kinds.push('goma'); })), 'el generador rechaza una forma de cobrar de Auto en Salud');
    ok(/NEG-SALUD no pide ese dato/.test(rechaza((x) => { x.subcategorias[0].ask.veh = 'req'; })), 'el generador rechaza pedir vehículo fuera de Auto');
    ok(/no es de NEG-SALUD/.test(rechaza((x) => { x.subcategorias[0].biz_fields = ['marcas']; })), 'el generador rechaza datos de taller fuera de Auto');
    ok(/fuera de las de NEG-SALUD/.test(rechaza((x) => { x.subcategorias[0].familia = 'taller'; })), 'el generador rechaza una familia de otra categoría');
    for (const m of ['menu', 'shop']) ok(new RegExp(`module «${m}» fuera`).test(rechaza((x) => { x.subcategorias[2].servicios.push({ key: 'lentes', es: 'Lentes', en: 'Lenses', module: m, unit: 'u' }); })),
      `el generador rechaza «${m}» en Salud: su panel no lo sabe editar (hallazgo G)`);
    await q(`insert into catalog_age_ready (category_id) values ('NEG-MERC') on conflict do nothing`); // 0577: Mercados ya trae sugeridos con edad; aquí no se prueba esa puerta
    await q(`update categories set catalog_on = true where id in ('NEG-SALUD', 'NEG-MERC')`);
    await q(sqlM.replace(/^(begin|commit);$/gm, ''));
    await q(sql.replace(/^(begin|commit);$/gm, ''));
    const n = await v1(`select (select count(*)::int from catalog_families where category_id = 'NEG-SALUD') as f,
        (select count(*)::int from subcategory_profiles where subcategory_id like 'NEG-SALUD-%') as p,
        (select count(*)::int from service_templates where subcategory_id like 'NEG-SALUD-%' and module = 'svc') as s,
        (select count(*)::int from service_templates where subcategory_id like 'NEG-MERC-%' and module = 'shop' and svc_kind is null) as pr`);
    ok(n.f === 3 && n.p === 3 && n.s === 4 && n.pr >= 5, `aplicado en la base de pruebas: 3 familias, 3 perfiles y 4 servicios en Salud, y los productos en Mercados (${JSON.stringify(n)})`);
    await q(sql.replace(/^(begin|commit);$/gm, ''));
    ok((await v1(`select count(*)::int as n from service_templates where subcategory_id like 'NEG-SALUD-%'`)).n === 4, 'aplicarlo dos veces no duplica nada (on conflict do nothing)');

    parte('2 · Ningún perfil con una familia apagada, inexistente o de otra categoría');
    const perfilesMal = async () => (await v1(`select count(*)::int as n from subcategory_profiles p join subcategories s on s.id = p.subcategory_id
        left join catalog_families f on f.category_id = s.category_id and f.key = p.family and f.status = 'on' where f.key is null`)).n;
    ok(await perfilesMal() === 0, 'todos los perfiles de la base usan una familia encendida de su categoría');
    const apagar = await q(`update catalog_families set status = 'off' where category_id = 'NEG-SALUD' and key = 'consulta'`).then(() => 'pasó', (e) => e.code);
    ok(apagar === '23514', `apagar una familia en uso se rechaza (${apagar})`);

    parte('3 · validarPerfil con las reglas de la categoría');
    const rs = await reglas('NEG-SALUD'), ra = await reglas('NEG-AUTO');
    ok(rs.kinds.join() === 'cons,tele,walk,free,proc,desde,cotiza,pack', `las formas de cobrar de Salud son las de limpiarSP (${rs.kinds.join(', ')})`);
    ok(KS.kindsDe('NEG-FE').join() === 'clase,fijo,curso' && KS.kindsDe('NEG-EDU').join() === INS.KINDS_INSC_RUB.edu.join() && KS.kindsDe('NEG-FOOD').length === 0, 'Iglesias, inscripciones y Comida: las de su motor (Comida, ninguna)');
    const vp = (r, p) => CS.validarPerfil(r, { cta: 'reservar', ask: {}, biz: [], ...p });
    ok(vp(rs, { familia: 'consulta', kinds: ['cons'] }).ok, 'un perfil de Salud con su familia y su forma de cobrar entra');
    ok(!vp(rs, { familia: 'taller', kinds: ['cons'] }).ok, 'una familia de Auto en Salud se rechaza');
    ok(!vp(rs, { familia: 'consulta', kinds: ['goma'] }).ok, 'un svc_kind de Auto en Salud se rechaza');
    for (const [k, v] of [['veh', 'req'], ['vin', 'opt'], ['sintomas', true], ['seguro', true], ['pq', 'flota']])
      ok(!vp(rs, { familia: 'consulta', kinds: ['cons'], ask: { [k]: v } }).ok, `fuera de Auto se rechaza ask.${k} = ${v}`);
    const noPide = vp(rs, { familia: 'consulta', kinds: ['cons'], ask: { veh: 'no', vin: 'no', sintomas: false, fotos: 'opt' } });
    ok(noPide.ok && JSON.stringify(noPide.v.ask) === '{"fotos":"opt"}', `«no se pide» pasa y no se guarda (${JSON.stringify(noPide.ok && noPide.v.ask)})`);
    ok(!vp(rs, { familia: 'consulta', kinds: ['cons'], biz: ['marcas'] }).ok, 'datos de taller (biz_fields) fuera de Auto se rechazan');
    ok(vp(rs, { familia: 'optica', kinds: [] }).ok, 'fuera de Auto, un perfil solo de productos (kinds vacío) entra');
    ok(!vp(ra, { familia: 'taller', kinds: [] }).ok, 'en Auto, kinds vacío sigue rechazado');
    ok(vp(ra, { familia: 'taller', kinds: ['fijo'], ask: { veh: 'req', vin: 'opt', sintomas: true, pq: 'flota' }, biz: ['marcas'] }).ok, 'en Auto, vehículo, VIN, síntomas, forma de cotizar y datos de taller siguen entrando');
    ok(!vp(ra, { familia: 'consulta', kinds: ['fijo'] }).ok, 'una familia de Salud en Auto se rechaza');

    parte('4 · validarPlantilla: servicios y productos según la categoría');
    const modS = KS.modulosDe('NEG-SALUD', 'svc', ['svc', 'citas', 'shop']), modF = KS.modulosDe('NEG-FOOD', 'menu', ['menu', 'shop']), modM = KS.modulosDe('NEG-MERC', 'shop', ['shop', 'pedidos']);
    ok(modS.join() === 'svc' && modF.join() === 'menu' && modM.join() === 'shop', `solo lo que el panel sabe editar: Salud, servicio; Comida, menú; Mercados, productos (${modS} · ${modF} · ${modM})`);
    const K9 = (await q(`select id, main_module as main, allowed_modules as mods from categories where id like 'NEG-%'`)).rows, conProd = K9.filter((k) => KS.modulosDe(k.id, k.main, k.mods).some((m) => m !== 'svc')).map((k) => k.id).sort();
    ok(K9.length >= 17 && conProd.join() === 'NEG-FOOD,NEG-MERC,NEG-TIENDA', `con los módulos de la base, solo esas 3 llevan platos o productos (${conProd})`);
    const vt = (m, p) => CS.validarPlantilla({ kinds: ['cons', 'tele'], modulos: m }, { key: 'x_prueba', name: { es: 'Prueba', en: 'Test' }, ...p });
    ok(vt(modS, { k: 'cons' }).ok, 'un servicio con la forma de cobrar del perfil entra');
    ok(!vt(modS, { k: 'goma' }).ok, 'un servicio con un svc_kind ajeno se rechaza');
    ok(!vt(modS, { mod: 'shop', unit: 'u', sk: 'unid' }).ok, 'un producto en Salud (sin editor en su panel) se rechaza');
    const pr = vt(modM, { mod: 'shop', unit: 'u', sk: 'unid' });
    ok(pr.ok && pr.v.mod === 'shop' && pr.v.k === '' && pr.v.unit === 'u' && pr.v.sk === 'unid', 'un producto de tienda con unidad y clase entra, sin forma de cobrar');
    ok(!vt(modS, { mod: 'menu' }).ok, 'un plato en Salud (el menú no es lo principal) se rechaza');
    ok(vt(modF, { mod: 'menu', unit: 'u' }).ok && !vt(modF, { k: 'cons' }).ok, 'en Comida, un plato entra y un servicio no');
    ok(!vt(modM, { mod: 'shop', unit: 'u', sk: 'peso' }).ok && vt(modM, { mod: 'shop', unit: 'lb', sk: 'peso' }).ok, 'lo que va por peso va por libra');
    ok(!vt(modM, { mod: 'shop', unit: 'u', k: 'cons' }).ok && !vt(modM, { mod: 'shop', unit: 'u', dur: 30 }).ok, 'un producto no lleva forma de cobrar ni duración');
    ok(!vt(modS, { k: 'cons', unit: 'u' }).ok, 'un servicio no lleva unidad de producto');

    parte('5 · Las acciones del Super Admin en la categoría de prueba');
    const perfilNuevo = { familia: 'consulta', cta: 'reservar', kinds: ['cons'], ask: { fotos: 'opt', veh: 'no' }, biz: [] };
    let r = await AS.perfilGuardar('NEG-SALUD-04', perfilNuevo, 'prueba CA-2b');
    const p4 = await v1(`select family, kinds, ask from subcategory_profiles where subcategory_id = 'NEG-SALUD-04'`);
    ok(r.ok && p4?.family === 'consulta' && JSON.stringify(p4.ask) === '{"fotos":"opt"}', `perfilGuardar crea el perfil de Pediatría (${r.mensaje})`);
    ok(auditados.some((a) => a.action === 'catalogo.sub.perfil_crear' && a.targetId === 'NEG-SALUD-04' && a.reason === 'prueba CA-2b'), 'con su renglón de auditoría y su motivo');
    r = await AS.perfilGuardar('NEG-SALUD-05', { ...perfilNuevo, familia: 'taller' }, 'prueba');
    ok(!r.ok && !(await v1(`select 1 as x from subcategory_profiles where subcategory_id = 'NEG-SALUD-05'`)), `una familia de Auto se rechaza (${r.mensaje})`);
    r = await AS.perfilGuardar('NEG-SALUD-05', { ...perfilNuevo, ask: { vin: 'req' } }, 'prueba');
    ok(!r.ok, `pedir VIN fuera de Auto se rechaza (${r.mensaje})`);
    r = await AS.perfilGuardar('NEG-SALUD-05', perfilNuevo, '');
    ok(!r.ok, 'sin motivo no entra');
    const gotas = { mod: 'shop', unit: 'u', sk: 'unid', name: { es: 'Gotas para los ojos', en: 'Eye drops' } };
    r = await AS.plantillaAgregar('NEG-SALUD-16', gotas, 'prueba CA-2b');
    ok(!r.ok, `un producto de tienda en Salud se rechaza (${r.mensaje})`);
    r = await AS.plantillaAgregar('NEG-MERC-04', gotas, 'prueba CA-2b');
    const t = await v1(`select module, unit, shop_kind, svc_kind from service_templates where subcategory_id = 'NEG-MERC-04' and key = 'gotas_para_los_ojos'`);
    ok(r.ok && t?.module === 'shop' && t.unit === 'u' && t.shop_kind === 'unid' && t.svc_kind === null, `plantillaAgregar crea un producto de tienda (${r.mensaje})`);
    r = await AS.plantillaAgregar('NEG-SALUD-16', { k: 'goma', name: { es: 'Rotación de llantas', en: 'Tire rotation' } }, 'prueba');
    ok(!r.ok, `una plantilla con una forma de cobrar ajena se rechaza (${r.mensaje})`);
    r = await AS.plantillaAgregar('NEG-SALUD-16', { mod: 'menu', unit: 'u', name: { es: 'Plato del día', en: 'Daily dish' } }, 'prueba');
    ok(!r.ok, `un plato en Salud se rechaza (${r.mensaje})`);
    const idT = (await v1(`select id::text from service_templates where subcategory_id = 'NEG-MERC-04' and key = 'gotas_para_los_ojos'`)).id;
    r = await AS.plantillaEditar(idT, { name: { es: 'Gotas lubricantes', en: 'Lubricating drops' }, unit: 'u', sk: 'unid' }, 'prueba');
    ok(r.ok && (await v1(`select name->>'es' as es, module from service_templates where id = $1`, [idT])).module === 'shop', `plantillaEditar renombra el producto y no le cambia la clase (${r.mensaje})`);
    await q(`update categories set catalog_on = false where id in ('NEG-SALUD', 'NEG-MERC')`);
    r = await AS.perfilGuardar('NEG-SALUD-05', perfilNuevo, 'prueba');
    ok(!r.ok && /experiencia/.test(r.mensaje), `con catalog_on apagado no se crea un perfil (${r.mensaje})`);
    r = await AS.plantillaAgregar('NEG-SALUD-01', { k: 'cons', name: { es: 'Chequeo anual', en: 'Annual check-up' } }, 'prueba');
    ok(!r.ok, 'con catalog_on apagado no se agrega una plantilla');
    r = await AS.plantillaEstado(idT, false, 'prueba');
    ok(r.ok, `apagar una plantilla sí se puede con la experiencia apagada (${r.mensaje})`);
    r = await AS.plantillaEstado(idT, true, 'prueba');
    ok(!r.ok, 'encenderla, no');
    await q(`update categories set catalog_on = true where id = 'NEG-SALUD'`);

    parte('6 · Auto sigue igual');
    const pa = await v1(`select family as familia, cta, kinds, ask, biz_fields as biz, staff_label as equipo from subcategory_profiles where subcategory_id = 'NEG-AUTO-01'`);
    r = await AS.perfilGuardar('NEG-AUTO-01', pa, 'prueba');
    const pa2 = await v1(`select family as familia, cta, kinds, ask, biz_fields as biz, staff_label as equipo from subcategory_profiles where subcategory_id = 'NEG-AUTO-01'`);
    const orden = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
    ok(r.ok && orden(pa2.ask) === orden(pa.ask) && JSON.stringify({ ...pa2, ask: 0 }) === JSON.stringify({ ...pa, ask: 0 }),
      `el perfil de Auto (vehículo, VIN, síntomas y datos de taller) pasa con sus reglas y queda igual (${r.mensaje})`);
    r = await AS.perfilGuardar('NEG-AUTO-01', { ...pa, familia: 'consulta' }, 'prueba');
    ok(!r.ok, `una familia de Salud en Auto se rechaza (${r.mensaje})`);
    const fa = await CS.familiasDe('NEG-AUTO');
    ok(fa.map((f) => f.key).join() === 'taller,rapido,domicilio,llantas,estetica,cotiza,cristales,urgencia,piezas,flota' && fa[7].name.es === 'Grúa y auxilio', 'familiasDe(NEG-AUTO): las 10, en el orden y con los nombres públicos de hoy');
    ok(await perfilesMal() === 0, 'al final, ningún perfil con una familia apagada o ajena');
  } catch (e) {
    fallas++; console.log(`  ✗ error: ${e.stack || e.message}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end();
  }
  console.log(`\n${checks - fallas}/${checks} · ${fallas ? `${fallas} FALLAS` : 'todo en verde'}`);
  process.exit(fallas ? 1 : 0);
})();
