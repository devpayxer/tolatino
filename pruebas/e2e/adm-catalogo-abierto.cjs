// CA-4 · Super Admin › Catálogo para cualquier categoría (plan «catalogo-abierto», pieza CA-4; cambios 6, 7, 8, 9 y 15 de su revisión).
// En Bienes Raíces (NEG-INMUEBLE; hasta el 24 dic era Mercados, que ahora no se puede encender mientras siga en lib/encendido-pendiente: se comprueba al final). Con la experiencia apagada: encender sin familias se rechaza; una familia nueva entra y se renombra; sin
// perfil tampoco enciende; con el perfil (cargado como lo carga el archivo del catálogo) se enciende y queda auditado con a cuántos negocios alcanza;
// un miembro con cat:editar pero sin cat:encender no tiene cómo y el servidor le rechaza la petición repetida; apagar la familia en uso se rechaza y se
// dice por qué; una plantilla de producto (por libra → «por peso») entra en la subcategoría. En Noche: el tipo de negocio de una subcategoría cambia y
// queda auditado con cuántos negocios cambian de flujo, y «Agregar subcategoría» pide el tipo. Capturas en teléfono (iPhone 15) y escritorio (1280) en
// docs/capturas/catalogo-abierto/ (PRUEBAS_CAPTURAS cambia el destino). Todo lo que la prueba enciende o crea vuelve a como estaba al terminar.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const espera = async (f, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
const CAP = process.env.PRUEBAS_CAPTURAS || path.join(__dirname, '..', '..', 'docs', 'capturas', 'catalogo-abierto'); fs.mkdirSync(CAP, { recursive: true });
const ADM = '5705550199', CIUDAD = '5705559702', CAT = 'NEG-INMUEBLE', NOCHE = 'NEG-NOCHE', MOT = 'Prueba CA-4 [adm-catalogo-abierto]';
const N = String(Date.now() % 100000), FAM = `Prueba CA4 ${N}`, KEY = `prueba_ca4_${N}`, PROD = `Arroz CA4 ${N}`;

// 12 · Revisión adversaria de CA-4: lo que la base rechaza en el Catálogo (el `hacer` de app/admin/acciones-catalogo.ts y lib/catalogo-errores.ts), con
// SQL directo y el SERVIDOR real cargado con pruebas/lib/ts-servidor.cjs (la db.ts real, contra la base de esta corrida):
//   a. Dos altas a la vez de la misma familia en una categoría SIN familias: entra una sola y la otra dice «Ya hay una familia con ese nombre» (antes:
//      23505 suelto contra la clave primaria; «for share» de la categoría no ponía en fila las dos altas y sin familias no había fila que bloquear).
//   b. Los avisos reales de los disparadores (0519 familia en uso / familia apagada, 0520 tipo apagado) salen en inglés para quien mira en inglés, sin
//      claves internas ni nombres de restricción.
//   c. `hacer` con un error de la base: 23514 conocido → su texto ES/EN; 23514 cualquiera → genérico, sin el texto de Postgres; 23505 → claro; otro
//      error sigue subiendo (no se traga).
// La familia de (a) se quita en el «finally» de arriba; (b) va en transacciones que se deshacen.
const { cargar } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const FAMD = `Doble CA4 ${N}`, MOTD = 'Prueba CA-4 [adm-catalogo-abierto · errores]';
let CATD = null;
async function erroresDeLaBase() {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  try {
    const v = async (t, p) => (await C.query(t, p)).rows[0];
    const ERR = cargar('apps/web/lib/catalogo-errores.ts');
    const auditados = [];
    const staffTodo = async () => ({ id: null, puede: (m) => m === 'cat' });
    const acciones = (db, lang) => cargar('apps/web/app/admin/acciones-catalogo.ts', {
      'next/cache': { revalidatePath() {} }, '@/lib/db': db, '@/lib/idioma': { idioma: async () => lang }, '@/lib/config': { cambiarConfig: async () => ({ ok: true }) },
      '@/lib/admin': { staff: staffTodo, auditar: async (c, e) => { auditados.push(e); } }, '@/lib/cuenta': { mismoOrigen: async () => true },
      '@/lib/admin-catalogo': { FORZADOS: 'select null::text as business_id, null::text as kind_override where false', LIMITES_PLAN: {}, MODULOS_POR_CIUDAD: [], SIN_REGLA: 'select null::text as clase, 0 as subs, 0 as sugeridos, 0 as apagados where $1::text is null' },
      '@/lib/catalogo-sub-comun': { PERMISO_ETIQ: {} }, '@/lib/salud-pro': { recalcularFiltrosSP: async () => 0 }, '@/lib/oficios': { rubroDe: () => null }, '@/lib/catalogo-errores': ERR, '@/lib/encendido-pendiente': cargar('apps/web/lib/encendido-pendiente.ts'),
      '@/lib/equipo-permisos': { quitarProfesionalTras: async (_c, _n, aplicar) => ({ r: await aplicar(), avisos: [] }) },
      // Aquí no se cambia ningún tipo de negocio (eso lo prueba cat-tipos-lectores con la función real).
      '@/lib/tipo-cambio': { cambioDeTipo: async (_c, _sub, _de, aplicar) => ({ r: await aplicar(), cambian: 0, con: 0 }) },
    });
    // Un error con su forma de pg (code + message), como el que sube por tx().
    const pgErr = (code, message) => Object.assign(new Error(message), { code });
    const conError = (e) => ({ db: () => { throw e; }, tx: async () => { throw e; } });
    console.log('  12a · Dos altas a la vez de la misma familia');
    const CAT = (await v(`select c.id from categories c where c.id ~ '^NEG-[A-Z]+$' and not exists (select 1 from catalog_families f where f.category_id = c.id) order by c.id limit 1`))?.id;
    ok(!!CAT, `hay una categoría sin familias (${CAT})`); CATD = CAT;
    const D = cargar('apps/web/lib/db.ts');
    const A = acciones(D, 'es');
    const rs = await Promise.allSettled([A.famAgregar(CAT, `${FAMD} / Double CA4 ${N}`, MOTD), A.famAgregar(CAT, `${FAMD} / Double CA4 ${N}`, MOTD)]);
    const vals = rs.map((r) => (r.status === 'fulfilled' ? r.value : { ok: false, mensaje: `ERROR SUELTO: ${r.reason?.code ?? ''} ${r.reason?.message}` }));
    ok(rs.every((r) => r.status === 'fulfilled'), `ninguna de las dos revienta (${vals.map((x) => x.mensaje).join(' | ')})`);
    ok(vals.filter((x) => x.ok).length === 1, 'entra una sola');
    ok(vals.some((x) => !x.ok && x.mensaje.startsWith('Ya hay una familia con ese nombre')), 'la otra dice «Ya hay una familia con ese nombre»');
    ok(Number((await v(`select count(*)::int as n from catalog_families where category_id = $1 and name->>'es' = $2`, [CAT, FAMD])).n) === 1, 'y en la base hay una sola familia con ese nombre');
    await D.db().end?.();

    console.log('  12b · Los avisos reales de los disparadores, en inglés');
    const real = async (pasos) => { await C.query('begin'); try { for (const p of pasos) await C.query(p[0], p[1]); return null; } catch (e) { return e; } finally { await C.query('rollback'); } };
    const enIngles = (e, que) => {
      const t = ERR.errorDelCatalogo(e, false);
      ok(e?.code === '23514' && !!t && !/[áéíóúñ«»]|subcategor[ií]a|categor[ií]a|constraint|NEG-/.test(t) && !/rule\. Open the screen again/.test(t), `${que}: «${t}» (de «${e?.message}»)`);
    };
    const enUso = await v(`select f.category_id as cat, f.key from catalog_families f join subcategory_profiles p on p.family = f.key join subcategories s on s.id = p.subcategory_id and s.category_id = f.category_id
                             where f.status = 'on' order by f.category_id, f.key limit 1`);
    ok(!!enUso, `hay una familia en uso (${enUso?.cat}/${enUso?.key})`);
    enIngles(await real([[`update catalog_families set status = 'off' where category_id = $1 and key = $2`, [enUso.cat, enUso.key]]]), '0519 · apagar una familia en uso');
    const perfil = await v(`select p.subcategory_id as sub from subcategory_profiles p order by 1 limit 1`);
    enIngles(await real([[`update subcategory_profiles set family = 'no_existe_ca4' where subcategory_id = $1`, [perfil.sub]]]), '0519 · un perfil con una familia que no existe');
    const conTipo = await v(`select s.id from subcategories s where s.business_type is not null order by s.id limit 1`);
    enIngles(await real([[`update subcategories set business_type = 'no_existe_ca4' where id = $1`, [conTipo.id]]]), '0520 · una subcategoría con un tipo que no está encendido');
    ok(ERR.errorDelCatalogo(await real([[`update subcategories set business_type = 'no_existe_ca4' where id = $1`, [conTipo.id]]]), true).startsWith('El tipo «no_existe_ca4» no está encendido'), '… y en español, en claro');

    console.log('  12c · `hacer` con un error de la base');
    const llamar = async (e, lang) => { try { return await acciones(conError(e), lang).famNombre('NEG-MERC', 'clave_ca4', 'Uno / One', MOTD); } catch (x) { return { suelto: x }; } };
    let r = await llamar(pgErr('23514', 'subcategoría NEG-NOCHE-01: «bar» no es un tipo de negocio encendido de NEG-NOCHE'), 'en');
    ok(r.ok === false && /^The type “bar” isn’t on in this category/.test(r.mensaje), `23514 conocido, en inglés: «${r.mensaje}»`);
    r = await llamar(pgErr('23514', 'La familia «taller» de NEG-AUTO la usan 3 perfiles: cámbialos de familia antes de apagarla.'), 'es');
    ok(r.ok === false && r.mensaje === 'No se puede apagar: la familia «taller» la usan 3 perfiles. Cámbialos de familia primero.', `23514 conocido, en español: «${r.mensaje}»`);
    r = await llamar(pgErr('23514', 'new row for relation "catalog_families" violates check constraint "catalog_families_name_check"'), 'en');
    ok(r.ok === false && /^The database rejected the change/.test(r.mensaje) && !/constraint|catalog_families/.test(r.mensaje), `23514 cualquiera: genérico y sin el texto de Postgres («${r.mensaje}»)`);
    r = await llamar(pgErr('23514', 'new row for relation "catalog_families" violates check constraint "catalog_families_name_check"'), 'es');
    ok(r.ok === false && /^La base rechazó el cambio/.test(r.mensaje), `… y en español («${r.mensaje}»)`);
    r = await llamar(pgErr('23505', 'duplicate key value violates unique constraint "catalog_families_pkey"'), 'en');
    ok(r.ok === false && /^Someone just saved the same thing/.test(r.mensaje) && !/pkey|constraint/.test(r.mensaje), `23505: claro («${r.mensaje}»)`);
    r = await llamar(pgErr('40P01', 'deadlock detected'), 'es');
    ok(!!r.suelto && r.suelto.code === '40P01', 'otro error de la base sigue subiendo (no se traga)');
  } finally { await C.end(); }
}

(async () => {
  require('../lib/negocio-nuevo.cjs').equipo(CIUDAD); // Raúl (Ciudad manager): la prueba le da cat:editar un rato (no cat:encender) y se lo devuelve
  // 0577 (22 dic): Mercados ya viene cargada (apagada). Aquí se prueba una categoría de productos VACÍA: sus familias y sus perfiles se apartan un rato y vuelven en el «finally»
  // (si una corrida se cortó, la siguiente los devuelve primero). Su puerta de la edad se prueba en plantilla-producto y sugerido-de-producto.
  const vuelve = () => sql(`do $x$ begin if to_regclass('zz_ca4_perfiles') is not null then
    insert into catalog_families select * from zz_ca4_familias on conflict do nothing; insert into subcategory_profiles select * from zz_ca4_perfiles on conflict do nothing;
    drop table zz_ca4_perfiles; drop table zz_ca4_familias; end if; end $x$`);
  vuelve();
  sql(`create table zz_ca4_perfiles as select * from subcategory_profiles where subcategory_id like '${CAT}-%'; create table zz_ca4_familias as select * from catalog_families where category_id = '${CAT}';
    delete from subcategory_profiles where subcategory_id like '${CAT}-%';
    alter table catalog_families disable trigger catalog_families_en_uso; delete from catalog_families where category_id = '${CAT}'; alter table catalog_families enable trigger catalog_families_en_uso`);
  const EDAD0 = sql(`insert into catalog_age_ready (category_id) values ('NEG-MERC') on conflict do nothing returning 1`);
  const SUBP = sql(`select id from subcategories where category_id = '${CAT}' and status = 'on' order by sort, id limit 1`);
  const SUBM = sql(`select id from subcategories where category_id = 'NEG-MERC' and status = 'on' and exists (select 1 from subcategory_profiles p where p.subcategory_id = subcategories.id) order by sort, id limit 1`); // los productos, en Mercados (ya cargada)
  const ONM = sql(`select catalog_on from categories where id = 'NEG-MERC'`);
  const ON0 = sql(`select catalog_on from categories where id = '${CAT}'`);
  const PERM0 = sql(`select string_agg(action || '=' || allowed, ',' order by action) from role_permissions where role = 'ciudad' and section = 'cat'`);
  const PERF0 = sql(`select count(*) from subcategory_profiles where subcategory_id = '${SUBP}'`);
  const FAM_ON0 = sql(`select coalesce(string_agg(key, ','), '') from catalog_families f where category_id = '${CAT}' and status = 'on'`);
  const [S2, T0, R0] = sql(`select id || '|' || business_type || '|' || business_type_rank from subcategories where category_id = '${NOCHE}' and status = 'on' order by sort, id limit 1`).split('|');
  const [T1, T1ES] = sql(`select key || '|' || (name->>'es') from catalog_business_types where category_id = '${NOCHE}' and status = 'on' and key <> '${T0}' order by sort limit 1`).split('|');
  ok(ON0 === 'f' && PERF0 === '0', `punto de partida: ${CAT} con la experiencia apagada y ${SUBP} sin perfil`);
  // Encender «sin familias» quiere decir sin ninguna encendida: si quedó alguna sin uso de otra corrida, se apaga mientras dura la prueba.
  if (FAM_ON0) sql(`update catalog_families set status = 'off' where category_id = '${CAT}' and key = any(string_to_array('${FAM_ON0}', ','))`);
  const b = await chromium.launch(); const err = []; let cap = null;
  const nueva = async (w, h, dsf = 1) => { const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, isMobile: w < 500, hasTouch: w < 500 }); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const confirmar = async (p, motivo, cta) => { await p.getByRole('textbox').last().fill(motivo); await p.getByRole('button', { name: cta, exact: true }).last().click(); };
  const foto = async (p, nombre, ancla) => { await p.getByText(ancla).first().evaluate((x) => { x.scrollIntoView({ block: 'start' }); window.scrollBy(0, -130); }); await new Promise((r) => setTimeout(r, 400)); await p.screenshot({ path: path.join(CAP, nombre) }); };
  const ID0 = sql(`select coalesce(max(id), 0) from audit_entries`); // solo cuentan los de esta corrida (otras en la misma base dejan los suyos: solo inserción)
  const auditado = (accion, objetivo) => Number(sql(`select count(*) from audit_entries where reason = '${MOT}' and action = '${accion}' and target_id = '${objetivo}' and before is not null and after is not null and id > ${ID0}`));
  try {
    const ad = await nueva(1280, 900); await entrar(ad, ADM);
    ad.on('request', (q) => { const pd = q.postData() || ''; if (q.method() === 'POST' && q.headers()['next-action'] && pd.includes(MOT) && pd.includes(`"${CAT}",true`)) cap = { id: q.headers()['next-action'], body: pd, url: q.url() }; });
    await ad.goto(B + `/admin/catalogo?c=${CAT}`);
    ok(await contiene(ad, 'EXPERIENCIA POR SUBCATEGORÍA') && await contiene(ad, 'Sin familias'), 'la categoría muestra el interruptor y sus familias (ninguna)');
    // 1 · Encender sin familias: rechazado, sigue apagada.
    await ad.getByRole('switch').first().click(); await confirmar(ad, MOT, 'Encender');
    ok(await contiene(ad, 'hace falta al menos una familia encendida'), 'encender sin familias se rechaza y se dice por qué');
    ok(sql(`select catalog_on from categories where id = '${CAT}'`) === 'f', 'y la experiencia sigue apagada');
    // 2 · Familia nueva y renombrada.
    await ad.goto(B + `/admin/catalogo?c=${CAT}`); await contiene(ad, 'Agregar familia');
    await ad.getByRole('button', { name: 'Agregar familia', exact: true }).click();
    await ad.getByRole('textbox').first().fill(`${FAM} / Test CA4 ${N}`); await confirmar(ad, MOT, 'Agregar');
    ok(await espera(() => sql(`select status from catalog_families where category_id = '${CAT}' and key = '${KEY}'`) === 'on'), `familia nueva con la clave sacada del nombre (${KEY})`);
    await ad.goto(B + `/admin/catalogo?c=${CAT}`); await contiene(ad, FAM);
    await ad.getByRole('button', { name: 'Renombrar', exact: true }).first().click();
    await ad.getByRole('textbox').first().fill(`${FAM} bis / Test CA4 ${N} bis`); await confirmar(ad, MOT, 'Guardar');
    ok(await espera(() => sql(`select name->>'es' from catalog_families where category_id = '${CAT}' and key = '${KEY}'`) === `${FAM} bis`), 'renombrada; la clave no cambia');
    ok(auditado('catalogo.familia.agregar', CAT) === 1 && auditado('catalogo.familia.nombre', CAT) === 1, 'agregar y renombrar quedaron en la auditoría con motivo, antes y después');
    // 3 · Con familia pero sin perfil: rechazado.
    await ad.goto(B + `/admin/catalogo?c=${CAT}`); await contiene(ad, `${FAM} bis`);
    await ad.getByRole('switch').first().click(); await confirmar(ad, MOT, 'Encender');
    ok(await contiene(ad, 'hace falta al menos una subcategoría con su experiencia'), 'con familia pero sin perfil tampoco enciende');
    // 4 · El perfil lo carga el archivo del catálogo (bloque 3: generar.mjs --sql); aquí, el mismo insert.
    sql(`insert into subcategory_profiles (subcategory_id, family, cta, kinds) values ('${SUBP}', '${KEY}', 'pedir', '{}')`);
    // 4b · Revisión de CA-4: un perfil en una subcategoría quitada no cuenta (no se ve en ningún lado). Con la única quitada un momento, no enciende.
    sql(`update subcategories set status = 'off' where id = '${SUBP}'`);
    await ad.goto(B + `/admin/catalogo?c=${CAT}`); await contiene(ad, `${FAM} bis`);
    await ad.getByRole('switch').first().click(); await confirmar(ad, MOT, 'Encender');
    ok(await contiene(ad, 'hace falta al menos una subcategoría con su experiencia'), 'con el perfil solo en una subcategoría quitada tampoco enciende');
    ok(sql(`select catalog_on from categories where id = '${CAT}'`) === 'f', 'y la experiencia sigue apagada');
    sql(`update subcategories set status = 'on' where id = '${SUBP}'`);
    // 5 · Un miembro con cat:editar y sin cat:encender: la pantalla se lo dice y el servidor le rechaza la petición del Admin repetida.
    sql(`update role_permissions set allowed = true where role = 'ciudad' and section = 'cat' and action in ('ver', 'editar')`);
    ok(sql(`select allowed from role_permissions where role = 'ciudad' and section = 'cat' and action = 'encender'`) === 'f' && sql(`select allowed from role_permissions where role = 'admin' and section = 'cat' and action = 'encender'`) === 't', 'cat:encender (0523) solo lo tiene el Admin');
    const ci = await nueva(1280, 900); await entrar(ci, CIUDAD); await ci.goto(B + `/admin/catalogo?c=${CAT}`); await contiene(ci, 'EXPERIENCIA POR SUBCATEGORÍA');
    await ci.getByRole('switch').first().click();
    ok(await contiene(ci, 'Tu rol no enciende el catálogo'), 'sin cat:encender: la pantalla dice que lo hace un Admin');
    ok(!!cap, 'se tomó la petición de encender del Admin');
    await ci.evaluate(async (c) => (await fetch(c.url, { method: 'POST', headers: { 'next-action': c.id, 'content-type': 'text/plain;charset=UTF-8', accept: 'text/x-component' }, body: c.body })).text(), cap);
    await new Promise((r) => setTimeout(r, 800));
    ok(sql(`select catalog_on from categories where id = '${CAT}'`) === 'f', 'sin cat:encender: el servidor rechaza encender (sigue apagada, aunque ya tiene familia y perfil)');
    await ci.goto(B + `/admin/catalogo?c=${NOCHE}`); await contiene(ci, 'TIPOS DE NEGOCIO');
    ok((await ci.getByRole('button', { name: 'Tipo de negocio', exact: true }).count()) === 0, 'sin cat:encender: no ve «Tipo de negocio» en las subcategorías');
    await ci.context().close();
    // 6 · Con familia y perfil, el Admin enciende: auditado con antes → después y a cuántos negocios alcanza.
    await ad.goto(B + `/admin/catalogo?c=${CAT}`); await contiene(ad, `${FAM} bis`);
    await ad.getByRole('switch').first().click(); await confirmar(ad, MOT, 'Encender');
    ok(await espera(() => sql(`select catalog_on from categories where id = '${CAT}'`) === 't'), 'con familia y perfil se enciende');
    ok(sql(`select after->>'negocios' from audit_entries where reason = '${MOT}' and action = 'catalogo.cat.experiencia_encender' and target_id = '${CAT}' and id > ${ID0} order by at desc limit 1`).match(/^\d+ negocios?$/)
      && sql(`select before->>'experiencia' from audit_entries where reason = '${MOT}' and action = 'catalogo.cat.experiencia_encender' and target_id = '${CAT}' order by at desc limit 1`) === 'apagada', 'auditado: antes «apagada», después con el conteo de negocios');
    // 7 · Apagar la familia en uso: rechazado y dicho en claro.
    await ad.goto(B + `/admin/catalogo?c=${CAT}`); await contiene(ad, 'Encendida');
    const nFam = Number(sql(`select count(*) from catalog_families where category_id = '${CAT}'`));
    await ad.getByRole('switch').nth(nFam).click(); await confirmar(ad, MOT, 'Apagar');
    ok(await contiene(ad, 'No se puede apagar: la usan'), 'apagar una familia en uso se rechaza y se dice por qué');
    ok(sql(`select status from catalog_families where category_id = '${CAT}' and key = '${KEY}'`) === 'on', 'y la familia sigue encendida');
    await ad.goto(B + `/admin/catalogo?c=${CAT}`); await contiene(ad, `${FAM} bis`);
    await foto(ad, 'adm-interruptor-escritorio.png', 'EXPERIENCIA POR SUBCATEGORÍA');
    await foto(ad, 'adm-familias-escritorio.png', 'FAMILIAS ·');
    sql(`update categories set catalog_on = true where id = 'NEG-MERC'`); // se edita solo encendida; vuelve a como estaba en el «finally»
    // 8 · Plantilla de producto en una categoría de productos: por libra → clase «por peso» (los checks de items).
    await ad.goto(B + `/admin/catalogo?s=${SUBM}`); await contiene(ad, 'PRODUCTOS SUGERIDOS');
    ok((await ad.getByRole('button', { name: 'Agregar servicio', exact: true }).count()) === 0, 'Mercados no ofrece servicios sugeridos (no tiene formas de cobrar)');
    await ad.getByRole('button', { name: 'Agregar producto', exact: true }).click();
    await ad.getByRole('textbox').first().fill(PROD);
    await ad.getByRole('button', { name: 'Por libra', exact: true }).click();
    await foto(ad, 'adm-editor-producto-escritorio.png', 'PRODUCTO SUGERIDO');
    await ad.getByRole('button', { name: 'Guardar', exact: true }).first().click(); await confirmar(ad, MOT, 'Guardar');
    ok(await espera(() => sql(`select module || '|' || unit || '|' || shop_kind || '|' || status from service_templates where subcategory_id = '${SUBM}' and name->>'es' = '${PROD}'`) === 'shop|lb|peso|on'), 'la plantilla de producto entró: tienda, por libra, por peso, sin precio');
    ok(auditado('catalogo.sub.plantilla_agregar', SUBM) === 1, 'y quedó en la auditoría');
    // 9 · El tipo de negocio de una subcategoría de Noche: cambiado y auditado con cuántos negocios cambian de flujo.
    await ad.goto(B + `/admin/catalogo?c=${NOCHE}`); await contiene(ad, 'TIPOS DE NEGOCIO');
    await foto(ad, 'adm-tipos-escritorio.png', 'TIPOS DE NEGOCIO');
    await ad.getByRole('button', { name: 'Tipo de negocio', exact: true }).first().click();
    await ad.getByRole('button', { name: T1ES, exact: true }).last().click(); await confirmar(ad, MOT, 'Cambiar el tipo');
    ok(await espera(() => sql(`select business_type from subcategories where id = '${S2}'`) === T1), `el tipo de ${S2} pasó de ${T0} a ${T1}`);
    ok(/de flujo$/.test(sql(`select after->>'negocios' from audit_entries where reason = '${MOT}' and action = 'catalogo.sub.tipo' and target_id = '${S2}' order by at desc limit 1`)), 'auditado con cuántos negocios cambian de flujo');
    // 10 · «Agregar subcategoría» pide el tipo cuando la categoría los tiene (se mira la hoja y se vuelve sin crear nada).
    await ad.goto(B + `/admin/catalogo?c=${NOCHE}`); await contiene(ad, 'Agregar subcategoría');
    await ad.getByRole('button', { name: 'Agregar subcategoría', exact: true }).click();
    ok(await contiene(ad, 'TIPO DE NEGOCIO'), '«Agregar subcategoría» pide el tipo de negocio');
    // 11 · Teléfono (iPhone 15).
    const tel = await nueva(393, 852, 3); await entrar(tel, ADM);
    await tel.goto(B + `/admin/catalogo?c=${CAT}`); await contiene(tel, `${FAM} bis`);
    await foto(tel, 'adm-interruptor-telefono.png', 'EXPERIENCIA POR SUBCATEGORÍA');
    await foto(tel, 'adm-familias-telefono.png', 'FAMILIAS ·');
    await tel.goto(B + `/admin/catalogo?c=${NOCHE}`); await contiene(tel, 'TIPOS DE NEGOCIO');
    await foto(tel, 'adm-tipos-telefono.png', 'TIPOS DE NEGOCIO');
    await tel.goto(B + `/admin/catalogo?s=${SUBM}`); await contiene(tel, 'PRODUCTOS SUGERIDOS');
    await tel.getByRole('button', { name: 'Agregar producto', exact: true }).click();
    await tel.getByRole('textbox').first().fill(PROD); await tel.getByRole('button', { name: 'Por libra', exact: true }).click();
    await foto(tel, 'adm-editor-producto-telefono.png', 'SE VENDE');
    // S-82 · Una categoría con un motor en lib/encendido-pendiente no se enciende, aunque tenga familias y perfiles.
    const PEND = sql(`select id from categories where id in ('NEG-MERC', 'NEG-NOCHE', 'NEG-FIESTA') and not catalog_on order by id limit 1`);
    await ad.goto(B + `/admin/catalogo?c=${PEND}`); await contiene(ad, 'EXPERIENCIA POR SUBCATEGORÍA');
    await ad.getByRole('switch').first().click(); await confirmar(ad, MOT, 'Encender');
    ok(await contiene(ad, 'Todavía no se enciende: falta terminar el dinero de') && sql(`select catalog_on from categories where id = '${PEND}'`) === 'f', `${PEND} no se enciende mientras le falte un motor, y se dice cuál`);
    if (err.length) throw new Error('errores de página: ' + err.join(' | '));
    await erroresDeLaBase();
    console.log('adm-catalogo-abierto OK');
  } finally {
    // Todo vuelve a como estaba: la experiencia, el tipo, los permisos de Ciudad, y lo creado (plantilla, perfil y familia; la familia no se borra por
    // la app: aquí se quita con su disparador suspendido en la misma transacción). Los renglones de auditoría se quedan (solo inserción).
    sql(`update categories set catalog_on = ${ON0 === 't'} where id = '${CAT}'`); sql(`update categories set catalog_on = ${ONM === 't'} where id = 'NEG-MERC'`);
    sql(`update subcategories set status = 'on' where id = '${SUBP}' and status <> 'on'`); // 4b (SUBP se eligió encendida)
    sql(`update subcategories set business_type = '${T0}', business_type_rank = ${R0} where id = '${S2}'`);
    for (const x of PERM0.split(',')) { const [a, v] = x.split('='); sql(`update role_permissions set allowed = ${v} where role = 'ciudad' and section = 'cat' and action = '${a}'`); }
    sql(`delete from catalogo_frases f using service_templates t where t.id = f.template_id and t.subcategory_id = '${SUBP}' and t.name->>'es' = '${PROD}' and not exists (select 1 from items i where i.template_id = t.id)`); // sus frases (1146) son derivadas de la plantilla
    sql(`delete from catalogo_frases where template_id in (select t.id from service_templates t where t.subcategory_id = '${SUBM}' and t.name->>'es' = '${PROD}' and not exists (select 1 from items i where i.template_id = t.id))`); // 1146
    sql(`delete from service_templates where subcategory_id = '${SUBM}' and name->>'es' = '${PROD}' and not exists (select 1 from items i where i.template_id = service_templates.id)`);
    sql(`delete from subcategory_profiles where subcategory_id = '${SUBP}' and family = '${KEY}'`);
    // Las tres sentencias en un solo «-c» de psql van en una sola transacción implícita: si una falla, ninguna queda.
    sql(`alter table catalog_families disable trigger catalog_families_en_uso; delete from catalog_families where category_id = '${CAT}' and key = '${KEY}'; alter table catalog_families enable trigger catalog_families_en_uso;`);
    if (CATD) sql(`alter table catalog_families disable trigger catalog_families_en_uso; delete from catalog_families where category_id = '${CATD}' and name->>'es' = '${FAMD}'; alter table catalog_families enable trigger catalog_families_en_uso;`);
    if (FAM_ON0) sql(`update catalog_families set status = 'on' where category_id = '${CAT}' and key = any(string_to_array('${FAM_ON0}', ','))`);
    vuelve(); if (EDAD0) sql(`delete from catalog_age_ready where category_id = 'NEG-MERC'`);
    await b.close();
  }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
