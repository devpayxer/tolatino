// A2 · Super Admin › Catálogo › «Experiencia y servicios» de una subcategoría (Auto). El equipo edita un servicio sugerido de NEG-AUTO-03 y lo apaga:
// queda en la auditoría con su motivo y antes → después; un rol de solo lectura no ve cómo editar; un nombre fuera de límites lo rechaza el servidor (y la base).
// Encender una plantilla cuya forma de cobrar ya no está en el perfil se rechaza; una categoría que no es de Auto no deja crear experiencia; el rol de lectura abre la ficha pero el servidor le rechaza editar.
// Teléfono 390 y escritorio 1360. Lee el estado inicial y lo restaura (la plantilla vuelve a su nombre y a su estado, el perfil a sus formas de cobrar; sus renglones de auditoría de prueba no se tocan: solo inserción).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
// Una subcategoría de una categoría que todavía no tiene catálogo cargado (se busca sola: cada carga ocupa la suya; Belleza ya lo tiene, 0601).
const OTRA = sql(`select s.id from subcategories s where s.status = 'on' and not exists (select 1 from catalog_families f where f.category_id = s.category_id) and not exists (select 1 from subcategory_profiles p join subcategories x on x.id = p.subcategory_id where x.category_id = s.category_id) order by s.id desc limit 1`);
const sqlFalla = (q) => { try { sql(q); return null; } catch (e) { return String(e.stderr || e.message); } };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const espera = async (f, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
const ADM = '5705550199', LECTURA = '5705550693', SUB = 'NEG-AUTO-03', MOT = 'Prueba A2 [adm-auto-cat]';

(async () => {
  require('../lib/negocio-nuevo.cjs').equipo('5705550693'); // Lucía (Solo lectura) no es de la semilla: la prueba la crea (en el CI la base es nueva)
  const T = sql(`select id::text || '|' || (name->>'es') || '|' || (name->>'en') || '|' || status from service_templates where subcategory_id = '${SUB}' order by sort, id limit 1`).split('|');
  const [ID, ES0, EN0, ST0] = T; const SORT0 = sql(`select string_agg(id::text, ',' order by sort, id) from service_templates where subcategory_id = '${SUB}'`);
  const N0 = sql(`select count(*) from audit_entries where reason = '${MOT}'`);
  const KEY0 = sql(`select key from service_templates where id = ${ID}`);
  const KINDS0 = sql(`select array_to_string(kinds, ',') from subcategory_profiles where subcategory_id = '${SUB}'`), K1 = sql(`select svc_kind from service_templates where id = ${ID}`);
  const PERF_OTRA0 = sql(`select count(*) from subcategory_profiles where subcategory_id = '${OTRA}'`);
  let cap = null;
  const b = await chromium.launch(); const err = [];
  const nueva = async (w, h) => { const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 500 ? 2 : 1 }); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const confirmar = async (p, motivo) => { await p.getByRole('textbox').last().fill(motivo); await p.getByRole('button', { name: /^(Guardar|Apagar|Encender|Cambiar el orden)$/ }).last().click(); };
  try {
    for (const [w, h] of [[1360, 900], [390, 844]]) {
      const ad = await nueva(w, h); await entrar(ad, ADM);
      ad.on('request', (q) => { if (q.method() === 'POST' && q.headers()['next-action'] && (q.postData() || '').includes(MOT) && (q.postData() || '').includes(`"${ID}",true`)) cap = { id: q.headers()['next-action'], body: q.postData(), url: q.url() }; });
      await ad.goto(B + `/admin/catalogo?s=${SUB}`);
      ok(await contiene(ad, 'CÓMO SE COMPORTA') && await contiene(ad, 'SERVICIOS SUGERIDOS') && await contiene(ad, ES0), `${w}: la ficha muestra el perfil y los servicios sugeridos`);
      if (w === 1360) {
        // Editar el nombre en español y guardar con motivo.
        await ad.getByRole('button', { name: 'Editar', exact: true }).first().click();
        const campo = ad.locator('input[type=text], input:not([type])').first(); await campo.fill(ES0 + ' (A2)');
        await ad.getByRole('button', { name: 'Guardar', exact: true }).first().click();
        await confirmar(ad, MOT);
        ok(await espera(() => sql(`select name->>'es' from service_templates where id = ${ID}`) === ES0 + ' (A2)'), 'la plantilla quedó con el nombre nuevo');
        ok(sql(`select key from service_templates where id = ${ID}`) === KEY0, 'la clave no cambia al renombrar');
        // Apagarla.
        await ad.goto(B + `/admin/catalogo?s=${SUB}`); await contiene(ad, ES0 + ' (A2)');
        await ad.getByRole('switch').first().click().catch(async () => { await ad.locator('[role=switch],[role=checkbox]').first().click(); });
        await confirmar(ad, MOT);
        ok(await espera(() => sql(`select status from service_templates where id = ${ID}`) === 'off'), 'apagada');
        const a = sql(`select count(*) from audit_entries where reason = '${MOT}' and target_id = '${SUB}' and action like 'catalogo.sub.plantilla_%' and before is not null and after is not null`);
        ok(Number(a) - Number(N0) >= 2, 'las dos acciones quedaron en la auditoría con motivo, antes y después');
        // Nombre fuera de límites: 1 letra → el servidor lo rechaza.
        await ad.goto(B + `/admin/catalogo?s=${SUB}`);
        await ad.getByRole('button', { name: 'Editar', exact: true }).first().click();
        await ad.locator('input[type=text], input:not([type])').first().fill('A');
        await ad.getByRole('button', { name: 'Guardar', exact: true }).first().click(); await confirmar(ad, MOT);
        ok(await contiene(ad, '2 a 60 letras'), 'un nombre de 1 letra lo rechaza el servidor');
        ok(sql(`select name->>'es' from service_templates where id = ${ID}`) === ES0 + ' (A2)', 'y no cambió nada');
        ok(sqlFalla(`update service_templates set name = '{"es":"A"}'::jsonb where id = ${ID}`) !== null, 'la base también lo rechaza (check de 0484)');
        // Encender una plantilla cuya forma de cobrar ya no está en el perfil: el servidor lo rechaza y sigue apagada.
        sql(`update subcategory_profiles set kinds = array_remove(kinds, '${K1}') where subcategory_id = '${SUB}'`);
        await ad.goto(B + `/admin/catalogo?s=${SUB}`); await contiene(ad, ES0 + ' (A2)');
        await ad.getByRole('switch').first().click().catch(async () => { await ad.locator('[role=switch],[role=checkbox]').first().click(); });
        await confirmar(ad, MOT);
        ok(await contiene(ad, 'Esa forma de cobrar ya no está en la experiencia'), 'encender una plantilla cuya forma de cobrar ya no está en el perfil se rechaza y se dice por qué');
        ok(sql(`select status from service_templates where id = ${ID}`) === 'off', 'y la plantilla sigue apagada');
        sql(`update subcategory_profiles set kinds = string_to_array('${KINDS0}', ',') where subcategory_id = '${SUB}'`);
        // Una categoría que no es de Auto no deja crear experiencia: la pantalla no lo ofrece y el servidor lo rechaza si se fuerza.
        await ad.goto(B + `/admin/catalogo?s=${OTRA}`);
        ok(await contiene(ad, 'Esta categoría todavía no tiene experiencia por subcategoría.'), 'otra categoría: el estado vacío dice que todavía no tiene experiencia por subcategoría');
        ok((await ad.getByRole('button', { name: 'Crear experiencia', exact: true }).count()) === 0, 'otra categoría: no se ofrece «Crear experiencia»');
        await ad.route('**/*', async (r) => { const q = r.request(); const pd = q.postData() || '';
          if (q.method() === 'POST' && q.headers()['next-action'] && pd.includes(MOT) && pd.includes(`"${SUB}"`)) return r.continue({ postData: pd.replace(`"${SUB}"`, `"${OTRA}"`) });
          return r.continue(); });
        await ad.goto(B + `/admin/catalogo?s=${SUB}`);
        await ad.getByRole('button', { name: 'Editar cómo se comporta', exact: true }).click();
        await ad.getByRole('button', { name: 'Guardar', exact: true }).first().click(); await confirmar(ad, MOT);
        ok(await contiene(ad, 'todavía no tiene experiencia por subcategoría'), 'forzar la petición hacia otra categoría: el servidor rechaza crear la experiencia');
        ok(sql(`select count(*) from subcategory_profiles where subcategory_id = '${OTRA}'`) === PERF_OTRA0, 'y no se creó ningún perfil ahí');
        await ad.unroute('**/*');
      }
      await ad.context().close();
    }
    // Sin permiso: un rol de solo lectura ve la ficha pero no tiene cómo editar ni apagar.
    const le = await nueva(1360, 900); await entrar(le, LECTURA); await le.goto(B + `/admin/catalogo?s=${SUB}`);
    ok(await contiene(le, 'SERVICIOS SUGERIDOS'), 'lectura: ve la ficha');
    ok((await le.getByRole('button', { name: /^(Editar|Agregar servicio|Subir|Bajar)/ }).count()) === 0, 'lectura: sin botones de editar ni agregar');
    // Lectura abre la ficha desde la categoría, y el servidor le rechaza editar aunque repita la petición del equipo.
    await le.goto(B + '/admin/catalogo?c=NEG-AUTO'); await contiene(le, 'Experiencia y servicios');
    await le.getByRole('button', { name: 'Experiencia y servicios', exact: true }).first().click();
    ok(await contiene(le, 'SERVICIOS SUGERIDOS') || await contiene(le, 'CÓMO SE COMPORTA'), 'lectura: abre «Experiencia y servicios» desde la categoría');
    ok((await le.getByRole('button', { name: /^(Editar|Agregar servicio|Crear experiencia)/ }).count()) === 0, 'lectura: la ficha abierta no trae botones de editar');
    ok(!!cap, 'se tomó la petición del equipo para repetirla con el rol de lectura');
    await le.evaluate(async (c) => (await fetch(c.url, { method: 'POST', headers: { 'next-action': c.id, 'content-type': 'text/plain;charset=UTF-8', accept: 'text/x-component' }, body: c.body })).text(), cap);
    await new Promise((r) => setTimeout(r, 800));
    ok(sql(`select status from service_templates where id = ${ID}`) === 'off', 'lectura: el servidor rechaza encender la plantilla (sigue apagada)');
    if (err.length) throw new Error('errores de página: ' + err.join(' | '));
    console.log('adm-auto-cat OK');
  } finally {
    sql(`update subcategory_profiles set kinds = string_to_array('${KINDS0}', ',') where subcategory_id = '${SUB}'`);
    sql(`update service_templates set name = jsonb_build_object('es', '${ES0.replace(/'/g, "''")}', 'en', '${EN0.replace(/'/g, "''")}'), status = '${ST0}', updated_at = now() where id = ${ID}`);
    await b.close();
  }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
