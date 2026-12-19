// A6 · Super Admin › Negocio › «Cambiar especialidades». El equipo cambia las especialidades de un negocio de Auto (quita la última, agrega «Escape y mofles»):
// queda en la auditoría con motivo y antes → después, la página y Buscar la usan, el panel del dueño muestra los sugeridos de la especialidad nueva y NO toca
// los servicios que ya tenía (uno de prueba ligado a la especialidad que se quita sigue ligado); una subcategoría de otra categoría, una repetida y una lista vacía las rechaza el servidor;
// un rol de solo lectura no ve cómo cambiarlas y, si repite la petición del equipo, el servidor la rechaza.
// Patrón de adm-auto-cat.cjs. Lee el estado inicial y lo restaura (la auditoría es de solo inserción).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B, T = 'taller-hermanos-pena', ADM = '5705550199', LECTURA = '5705550693', DUENO = '5705550211', MOT = 'Prueba A6 [adm-auto-esp]';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
// Un servicio de prueba ligado a la especialidad que se quita (NEG-AUTO-05): se toma uno sin especialidad y al final vuelve a como estaba.
const LIGADO = sql(`select id::text || '|' || coalesce(subcategory_id, '') from items where business_id = '${T}' and module = 'svc' and removed_at is null and subcategory_id is null order by id limit 1`).split('|');
const subs = () => sql(`select array_to_string(subcategory_ids, ',') from businesses where id = '${T}'`);
(async () => {
  require('../lib/negocio-nuevo.cjs').equipo('5705550693'); // Lucía (Solo lectura) no es de la semilla: la prueba la crea (en el CI la base es nueva)
  ok(!!LIGADO[0], 'hay un servicio del negocio sin especialidad para ligarlo a la que se quita');
  sql(`update items set subcategory_id = 'NEG-AUTO-05' where id = ${LIGADO[0]}`);
  const S0 = subs(), E0 = sql(`select admin_edits::text from businesses where id = '${T}'`);
  const N0 = Number(sql(`select count(*) from audit_entries where target_id = '${T}' and action = 'negocio.especialidades'`));
  const SV0 = sql(`select count(*) || '|' || coalesce(string_agg(id::text || ':' || coalesce(subcategory_id, '-'), ',' order by id), '') from items where business_id = '${T}' and module = 'svc' and removed_at is null`);
  ok(S0 === 'NEG-AUTO-01,NEG-AUTO-04,NEG-AUTO-05', 'el negocio de ejemplo parte con sus tres especialidades');
  const b = await chromium.launch(); const err = [];
  const nueva = async (w, h) => { const c = await b.newContext({ viewport: { width: w, height: h } }); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
  // Cambia: quita la última, busca «Escape», agrega, continúa y confirma con motivo.
  const cambiar = async (p) => {
    await p.goto(B + `/admin/negocios/${T}?tab=ficha`);
    await p.getByRole('button', { name: 'Cambiar especialidades', exact: true }).first().click();
    ok(await contiene(p, 'PRINCIPAL') && await contiene(p, 'servicios ligados') && await contiene(p, 'experiencia propia'), 'el selector marca la principal y dice la experiencia y los servicios ligados');
    await p.getByRole('button', { name: 'Quitar', exact: true }).last().click();
    await p.getByPlaceholder('Buscar especialidad').fill('escape');
    await p.getByRole('button', { name: 'Agregar', exact: true }).first().click();
    await p.getByRole('button', { name: 'Continuar', exact: true }).click();
    await p.getByRole('textbox').last().fill(MOT);
    await p.getByRole('button', { name: 'Guardar', exact: true }).last().click();
  };
  try {
    const ad = await nueva(1360, 900); await entrar(ad, ADM);
    let cap = null; ad.on('request', (q) => { if (q.method() === 'POST' && q.headers()['next-action'] && (q.postData() || '').includes(MOT)) cap = { id: q.headers()['next-action'], body: q.postData(), url: q.url() }; });
    await ad.goto(B + `/admin/negocios/${T}?tab=ficha`);
    ok(await contiene(ad, 'Categoría y especialidades') && await contiene(ad, 'Mecánico general'), 'la ficha 360 muestra las especialidades del negocio');
    await cambiar(ad);
    ok(await espera(() => subs() === 'NEG-AUTO-01,NEG-AUTO-04,NEG-AUTO-12'), 'las especialidades quedaron en su orden: la principal sigue primera');
    ok(sql(`select search_doc @@ plainto_tsquery('simple', 'mofles') from businesses where id = '${T}'`) === 't', 'Buscar la encuentra por la especialidad nueva (documento de búsqueda al día)');
    ok(!/frenos/i.test(sql(`select search_doc::text from businesses where id = '${T}'`)), 'y ya no por la que se quitó');
    const a = sql(`select (before->>'ids') || '>' || (after->>'ids') from audit_entries where target_id = '${T}' and action = 'negocio.especialidades' and reason = '${MOT}' order by id desc limit 1`);
    ok(Number(sql(`select count(*) from audit_entries where target_id = '${T}' and action = 'negocio.especialidades'`)) === N0 + 1 && a === '["NEG-AUTO-01", "NEG-AUTO-04", "NEG-AUTO-05"]>["NEG-AUTO-01", "NEG-AUTO-04", "NEG-AUTO-12"]', 'quedó en la auditoría con motivo, antes y después');
    ok(sql(`select count(*) || '|' || coalesce(string_agg(id::text || ':' || coalesce(subcategory_id, '-'), ',' order by id), '') from items where business_id = '${T}' and module = 'svc' and removed_at is null`) === SV0, 'los servicios del negocio no se tocaron (ni los de la especialidad que se quitó)');
    ok(sql(`select subcategory_id from items where id = ${LIGADO[0]}`) === 'NEG-AUTO-05', 'el servicio ligado a la especialidad que se quitó sigue ligado a ella');
    // El panel del dueño: sugeridos de la especialidad nueva.
    const du = await nueva(1440, 900); await entrar(du, DUENO);
    await du.goto(B + `/panel/${T}/vendes/servicios`, { timeout: 150000 }); await du.getByText('SUGERIDOS PARA TU NEGOCIO').first().waitFor({ timeout: 60000 });
    ok(await contiene(du, 'Escape y mofles'), 'el panel del negocio muestra los sugeridos de la especialidad nueva');
    ok(!(await texto(du)).includes('Frenos ·'), 'y ya no los de la que se quitó');
    await du.context().close();
    // Lo que no vale lo rechaza el servidor (la pantalla no lo ofrece; se fuerza reescribiendo la petición).
    const rechazo = async (de, a, dice, que) => {
      sql(`update businesses set subcategory_ids = '{NEG-AUTO-01,NEG-AUTO-04,NEG-AUTO-05}', admin_edits = '{}' where id = '${T}'`);
      const p = await nueva(1360, 900); await entrar(p, ADM);
      await p.route('**/*', async (r) => { const q = r.request(); const pd = q.postData() || '';
        if (q.method() === 'POST' && q.headers()['next-action'] && pd.includes(MOT) && pd.includes(de)) return r.continue({ postData: pd.replace(de, a) });
        return r.continue(); });
      await cambiar(p);
      ok(await contiene(p, dice), `el servidor rechaza ${que}`);
      await new Promise((r) => setTimeout(r, 800)); ok(subs() === 'NEG-AUTO-01,NEG-AUTO-04,NEG-AUTO-05', 'y no cambió nada (' + subs() + ')');
      await p.context().close();
    };
    await rechazo('"NEG-AUTO-12"', '"NEG-BELL-01"', 'categoría del negocio', 'una subcategoría de otra categoría');
    await rechazo('"NEG-AUTO-12"', '"NEG-AUTO-04"', 'no puede repetirse', 'una repetida');
    await rechazo('["NEG-AUTO-01","NEG-AUTO-04","NEG-AUTO-12"]', '[]', 'al menos una', 'una lista vacía');
    // Solo lectura: ve la ficha, no tiene cómo cambiar.
    const le = await nueva(1360, 900); await entrar(le, LECTURA); await le.goto(B + `/admin/negocios/${T}?tab=ficha`);
    ok(await contiene(le, 'Categoría y especialidades'), 'lectura: ve las especialidades');
    ok((await le.getByRole('button', { name: 'Cambiar especialidades' }).count()) === 0, 'lectura: sin cómo cambiarlas');
    // Un rol de solo lectura que repite la petición del equipo: el servidor la rechaza y no cambia nada.
    ok(!!cap, 'se tomó la petición del equipo para repetirla con el rol de lectura');
    const N1 = sql(`select count(*) from audit_entries where target_id = '${T}' and action = 'negocio.especialidades'`);
    const dice = await le.evaluate(async (c) => (await fetch(c.url, { method: 'POST', headers: { 'next-action': c.id, 'content-type': 'text/plain;charset=UTF-8', accept: 'text/x-component' }, body: c.body })).text(), cap);
    await new Promise((r) => setTimeout(r, 800));
    ok(subs() === 'NEG-AUTO-01,NEG-AUTO-04,NEG-AUTO-05' && sql(`select count(*) from audit_entries where target_id = '${T}' and action = 'negocio.especialidades'`) === N1, 'lectura: el servidor rechaza el cambio (no cambió nada ni se audita)' + (/rol|permiso|permission/i.test(dice) ? '' : ' [sin texto de permiso en la respuesta]'));
    if (err.length) throw new Error('errores de página: ' + err.join(' | '));
    console.log('adm-auto-esp OK');
  } finally {
    sql(`update items set subcategory_id = ${LIGADO[1] ? `'${LIGADO[1]}'` : 'null'} where id = ${LIGADO[0]}`);
    sql(`update businesses set subcategory_ids = '{${S0}}', admin_edits = '${E0.replace(/'/g, "''")}'::jsonb where id = '${T}'`);
    await b.close();
  }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
