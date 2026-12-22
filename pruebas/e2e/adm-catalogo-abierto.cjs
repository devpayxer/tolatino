// CA-4 · Super Admin › Catálogo para cualquier categoría (plan «catalogo-abierto», pieza CA-4; cambios 6, 7, 8, 9 y 15 de su revisión).
// En Mercados (NEG-MERC, módulo principal «shop», experiencia apagada): encender sin familias se rechaza; una familia nueva entra y se renombra; sin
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
const ADM = '5705550199', CIUDAD = '5705559702', CAT = 'NEG-MERC', NOCHE = 'NEG-NOCHE', MOT = 'Prueba CA-4 [adm-catalogo-abierto]';
const N = String(Date.now() % 100000), FAM = `Prueba CA4 ${N}`, KEY = `prueba_ca4_${N}`, PROD = `Arroz CA4 ${N}`;

(async () => {
  require('../lib/negocio-nuevo.cjs').equipo(CIUDAD); // Raúl (Ciudad manager): la prueba le da cat:editar un rato (no cat:encender) y se lo devuelve
  const SUBP = sql(`select id from subcategories where category_id = '${CAT}' and status = 'on' order by sort, id limit 1`);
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
    await ad.getByRole('button', { name: 'Renombrar', exact: true }).last().click();
    await ad.getByRole('textbox').first().fill(`${FAM} bis / Test CA4 ${N} bis`); await confirmar(ad, MOT, 'Guardar');
    ok(await espera(() => sql(`select name->>'es' from catalog_families where category_id = '${CAT}' and key = '${KEY}'`) === `${FAM} bis`), 'renombrada; la clave no cambia');
    ok(auditado('catalogo.familia.agregar', CAT) === 1 && auditado('catalogo.familia.nombre', CAT) === 1, 'agregar y renombrar quedaron en la auditoría con motivo, antes y después');
    // 3 · Con familia pero sin perfil: rechazado.
    await ad.goto(B + `/admin/catalogo?c=${CAT}`); await contiene(ad, `${FAM} bis`);
    await ad.getByRole('switch').first().click(); await confirmar(ad, MOT, 'Encender');
    ok(await contiene(ad, 'hace falta al menos una subcategoría con su experiencia'), 'con familia pero sin perfil tampoco enciende');
    // 4 · El perfil lo carga el archivo del catálogo (bloque 3: generar.mjs --sql); aquí, el mismo insert.
    sql(`insert into subcategory_profiles (subcategory_id, family, cta, kinds) values ('${SUBP}', '${KEY}', 'pedir', '{}')`);
    // 5 · Un miembro con cat:editar y sin cat:encender: la pantalla se lo dice y el servidor le rechaza la petición del Admin repetida.
    sql(`update role_permissions set allowed = true where role = 'ciudad' and section = 'cat' and action in ('ver', 'editar')`);
    ok(sql(`select allowed from role_permissions where role = 'ciudad' and section = 'cat' and action = 'encender'`) === 'f' && sql(`select allowed from role_permissions where role = 'admin' and section = 'cat' and action = 'encender'`) === 't', 'cat:encender (0522) solo lo tiene el Admin');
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
    ok(sql(`select after->>'negocios' from audit_entries where reason = '${MOT}' and action = 'catalogo.cat.experiencia_encender' and target_id = '${CAT}' and id > ${ID0} order by at desc limit 1`).endsWith('negocios')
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
    // 8 · Plantilla de producto en una categoría de productos: por libra → clase «por peso» (los checks de items).
    await ad.goto(B + `/admin/catalogo?s=${SUBP}`); await contiene(ad, 'PRODUCTOS SUGERIDOS');
    ok((await ad.getByRole('button', { name: 'Agregar servicio', exact: true }).count()) === 0, 'Mercados no ofrece servicios sugeridos (no tiene formas de cobrar)');
    await ad.getByRole('button', { name: 'Agregar producto', exact: true }).click();
    await ad.getByRole('textbox').first().fill(PROD);
    await ad.getByRole('button', { name: 'Por libra', exact: true }).click();
    await foto(ad, 'adm-editor-producto-escritorio.png', 'PRODUCTO SUGERIDO');
    await ad.getByRole('button', { name: 'Guardar', exact: true }).first().click(); await confirmar(ad, MOT, 'Guardar');
    ok(await espera(() => sql(`select module || '|' || unit || '|' || shop_kind || '|' || status from service_templates where subcategory_id = '${SUBP}' and name->>'es' = '${PROD}'`) === 'shop|lb|peso|on'), 'la plantilla de producto entró: tienda, por libra, por peso, sin precio');
    ok(auditado('catalogo.sub.plantilla_agregar', SUBP) === 1, 'y quedó en la auditoría');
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
    await tel.goto(B + `/admin/catalogo?s=${SUBP}`); await contiene(tel, 'PRODUCTOS SUGERIDOS');
    await tel.getByRole('button', { name: 'Agregar producto', exact: true }).click();
    await tel.getByRole('textbox').first().fill(PROD); await tel.getByRole('button', { name: 'Por libra', exact: true }).click();
    await foto(tel, 'adm-editor-producto-telefono.png', 'SE VENDE');
    if (err.length) throw new Error('errores de página: ' + err.join(' | '));
    console.log('adm-catalogo-abierto OK');
  } finally {
    // Todo vuelve a como estaba: la experiencia, el tipo, los permisos de Ciudad, y lo creado (plantilla, perfil y familia; la familia no se borra por
    // la app: aquí se quita con su disparador suspendido en la misma transacción). Los renglones de auditoría se quedan (solo inserción).
    sql(`update categories set catalog_on = ${ON0 === 't'} where id = '${CAT}'`);
    sql(`update subcategories set business_type = '${T0}', business_type_rank = ${R0} where id = '${S2}'`);
    for (const x of PERM0.split(',')) { const [a, v] = x.split('='); sql(`update role_permissions set allowed = ${v} where role = 'ciudad' and section = 'cat' and action = '${a}'`); }
    sql(`delete from service_templates where subcategory_id = '${SUBP}' and name->>'es' = '${PROD}' and not exists (select 1 from items i where i.template_id = service_templates.id)`);
    sql(`delete from subcategory_profiles where subcategory_id = '${SUBP}' and family = '${KEY}'`);
    // Las tres sentencias en un solo «-c» de psql van en una sola transacción implícita: si una falla, ninguna queda.
    sql(`alter table catalog_families disable trigger catalog_families_en_uso; delete from catalog_families where category_id = '${CAT}' and key = '${KEY}'; alter table catalog_families enable trigger catalog_families_en_uso;`);
    if (FAM_ON0) sql(`update catalog_families set status = 'on' where category_id = '${CAT}' and key = any(string_to_array('${FAM_ON0}', ','))`);
    await b.close();
  }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
