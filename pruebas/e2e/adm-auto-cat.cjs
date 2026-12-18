// A2 · Super Admin › Catálogo › «Experiencia y servicios» de una subcategoría (Auto). El equipo edita un servicio sugerido de NEG-AUTO-03 y lo apaga:
// queda en la auditoría con su motivo y antes → después; un rol de solo lectura no ve cómo editar; un nombre fuera de límites lo rechaza el servidor (y la base).
// Teléfono 390 y escritorio 1360. Deja la base como estaba (la plantilla vuelve a su nombre y a encendida; sus renglones de auditoría de prueba no se tocan: solo inserción).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const sqlFalla = (q) => { try { sql(q); return null; } catch (e) { return String(e.stderr || e.message); } };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const espera = async (f, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
const ADM = '5705550199', LECTURA = '5705550693', SUB = 'NEG-AUTO-03', MOT = 'Prueba A2 [adm-auto-cat]';

(async () => {
  const T = sql(`select id::text || '|' || (name->>'es') || '|' || (name->>'en') || '|' || status from service_templates where subcategory_id = '${SUB}' order by sort, id limit 1`).split('|');
  const [ID, ES0, EN0, ST0] = T; const SORT0 = sql(`select string_agg(id::text, ',' order by sort, id) from service_templates where subcategory_id = '${SUB}'`);
  const N0 = sql(`select count(*) from audit_entries where reason = '${MOT}'`);
  const KEY0 = sql(`select key from service_templates where id = ${ID}`);
  const b = await chromium.launch(); const err = [];
  const nueva = async (w, h) => { const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 500 ? 2 : 1 }); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const confirmar = async (p, motivo) => { await p.getByRole('textbox').last().fill(motivo); await p.getByRole('button', { name: /^(Guardar|Apagar|Encender|Cambiar el orden)$/ }).last().click(); };
  try {
    for (const [w, h] of [[1360, 900], [390, 844]]) {
      const ad = await nueva(w, h); await entrar(ad, ADM);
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
      }
      await ad.context().close();
    }
    // Sin permiso: un rol de solo lectura ve la ficha pero no tiene cómo editar ni apagar.
    const le = await nueva(1360, 900); await entrar(le, LECTURA); await le.goto(B + `/admin/catalogo?s=${SUB}`);
    ok(await contiene(le, 'SERVICIOS SUGERIDOS'), 'lectura: ve la ficha');
    ok((await le.getByRole('button', { name: /^(Editar|Agregar servicio|Subir|Bajar)/ }).count()) === 0, 'lectura: sin botones de editar ni agregar');
    if (err.length) throw new Error('errores de página: ' + err.join(' | '));
    console.log('adm-auto-cat OK');
  } finally {
    sql(`update service_templates set name = jsonb_build_object('es', '${ES0.replace(/'/g, "''")}', 'en', '${EN0.replace(/'/g, "''")}'), status = '${ST0}', updated_at = now() where id = ${ID}`);
    await b.close();
  }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
