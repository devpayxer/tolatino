// H-3 · Publica tu negocio en Hogar con «Voy a domicilio» (docs/diseno/plan/hogar-3.md): pide el punto base (casi siempre, la casa de quien trabaja), lo
// guarda SOLO como punto (sin calle, «desde casa», punto público en la celda de ~500 m) y, si el mapa no lo encuentra, lo dice y no publica nada.
// Con «Tengo local y también voy» la dirección sí es pública. Por la pantalla (teléfono y escritorio) y por la acción con el borrador real.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const fs = require('fs');
const { telLibre, medios, sql } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, FP = ENT.rec('fotos') + '/', OUT = (process.env.CAP_DIR || ENT.S + '/cap') + '/'; fs.mkdirSync(OUT, { recursive: true });
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const idDe = (nombre, archivo) => {
  const M = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node;
  const e = Object.entries(M).find(([, v]) => v.exportedName === nombre && (!archivo || JSON.stringify(v).includes(archivo)));
  if (!e) throw new Error('acción sin id: ' + nombre); return e[0];
};
const accion = async (p, id, args) => {
  const r = await p.evaluate(async ([id, args]) => { const x = await fetch(location.pathname + location.search, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) }); return x.text(); }, [id, args]);
  const l = r.split('\n').find((x) => /^1:/.test(x));
  try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; }
};
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const seguir = (p) => p.getByText('Seguir', { exact: true }).last().click();
const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, ESC = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 };

// Hasta D1 por la pantalla, como alta-catalogo.
async function hastaD1(p, tel, cat, subs, nombre) {
  await p.goto(B + '/publica'); await p.getByText('Publica tu negocio en 5 minutos').waitFor();
  await p.getByPlaceholder('(570) 555-0134').fill(tel); await p.getByText('Enviarme el código').click();
  const cod = await p.locator('[data-modo-pruebas] b').textContent({ timeout: 8000 });
  await p.getByPlaceholder('······').fill(cod.trim()); await p.getByText('Verificar').click();
  await p.getByText('¿Cómo te llamas?').waitFor();
  await p.getByPlaceholder('Rafael').fill('Ramiro'); await p.getByPlaceholder('Núñez').fill('Prueba'); await seguir(p);
  await p.getByText('¿Qué tipo de negocio tienes?').waitFor({ timeout: 10000 });
  if (!(await p.getByText(cat, { exact: true }).count())) await p.getByText('Todas', { exact: true }).first().click();
  await p.getByText(cat, { exact: true }).first().click(); await p.locator('text=/¿QUÉ HACES/').waitFor({ timeout: 8000 });
  const B1 = '[data-screen-label="ONB-NEG-B1 · tu negocio"]';
  for (const s of subs) { const x = p.locator(`${B1} span:has-text("${s}")`).first(); if (!(await x.count())) await p.getByText(/^Ver (más|todas)/).first().click().catch(() => {}); await x.click(); }
  await p.getByPlaceholder(/^Ej\.: /).first().fill(nombre); await p.waitForTimeout(700);
  await seguir(p);
  await p.locator('[data-screen-label^="ONB-NEG-C1"], [data-screen-label^="ONB-NEG-D1"]').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(300);
  for (let i = 0; i < 6; i++) {
    if (!(await p.locator('text=RESPONDE LO QUE FALTA').count())) break;
    const grupos = p.locator('[data-screen-label^="ONB-NEG-C1"]').first().locator(':scope > div'); const n = await grupos.count();
    for (let g = 0; g < n; g++) { const opc = grupos.nth(g).locator('div[role=button], span[style*="border-radius: 999px"], div[style*="cursor: pointer"]').first(); if (await opc.count()) await opc.click().catch(() => {}); await p.waitForTimeout(80); }
  }
  if (await p.locator('[data-screen-label^="ONB-NEG-C1"]').count()) await seguir(p);
  await p.locator('[data-screen-label^="ONB-NEG-D1"]').first().waitFor({ timeout: 20000 });
}

const E1 = '[data-screen-label^="ONB-NEG-E1"]';
async function aE1(p, tel, nombre) {
  await hastaD1(p, tel, 'Hogar', ['Plomería'], nombre);
  await p.locator('button, span, div').filter({ hasText: /^Seguir( · .*)?$/ }).last().click(); await p.locator(E1).first().waitFor({ timeout: 20000 });
}
const negocios = (tel) => sql(`select count(*) from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`);

(async () => {
  const br = await chromium.launch(), tel = telLibre(), creados = [];
  // Precondición propia (como alta-auto): la dirección existe en las tablas de direcciones de la base de pruebas (vacías en una base nueva).
  sql(`delete from geo_points where source = 'prueba' and hash = 'alta-hogar-418'`);
  sql(`insert into geo_points (num, num_i, street, norm, state, zip, place, source, hash, geom) values ('418', 418, 'N Wyoming St', dir_abrev('N Wyoming St'), 'PA', '18201', 'Hazleton', 'prueba', 'alta-hogar-418', st_setsrid(st_point(-75.97523, 40.96217), 4326))`);
  const zipNuevo = !!sql(`insert into geo_zips (zip, state, place, geom) values ('18201', 'PA', 'Hazleton', st_setsrid(st_point(-75.9746, 40.9584), 4326)) on conflict (zip) do nothing returning zip`);
  try {
    const ctx = await br.newContext(TEL); await medios(ctx); const p = await ctx.newPage();
    await aE1(p, tel, 'Plomeria Base ' + tel.slice(-4));
    const e1 = p.locator(E1);
    ok(await e1.getByText('TU PUNTO BASE · NO SE PUBLICA').count() === 1 && await p.locator('[data-punto-base]').getByText('nunca tu casa').count() === 1, 'E1 · «Voy a domicilio» pide el punto base y dice que no se publica');
    ok(await p.getByText('FALTA TU PUNTO BASE').count() > 0, 'sin punto base no se sigue, y dice qué falta');
    await p.locator('[data-punto-base]').scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await p.screenshot({ path: OUT + 'alta-hogar-base-tel.png' });
    const p2 = await ctx.newPage(); await p2.setViewportSize({ width: 1280, height: 900 }); await p2.goto(B + '/publica?paso=E1'); await p2.locator('[data-punto-base]').waitFor({ timeout: 15000 });
    await p2.locator('[data-punto-base]').scrollIntoViewIfNeeded(); await p2.waitForTimeout(400); await p2.screenshot({ path: OUT + 'alta-hogar-base-esc.png' }); await p2.close();
    await p.getByPlaceholder('312 N Wyoming St').fill('418 N Wyoming St');
    const sug = p.locator(`${E1} [role=option]`).first();
    if (await sug.waitFor({ timeout: 6000 }).then(() => true, () => false)) await sug.click(); else await e1.getByPlaceholder('18201').fill('18201');
    await p.waitForTimeout(800); await seguir(p); await p.waitForTimeout(900);
    await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']);
    await p.waitForFunction(() => document.querySelectorAll('[aria-label="Quitar foto"]').length === 2, null, { timeout: 20000 }); await p.waitForTimeout(1500);

    // ── Con una dirección que el mapa no encuentra: lo dice, vuelve a E1 y no publica nada ──
    const PUB = idDe('publicar', 'publica/acciones');
    const d = JSON.parse(sql(`select answers::text from onboarding_drafts o join users u on u.id = o.user_id where u.phone = '+1${tel}'`));
    const malo = await accion(p, PUB, [{ ...d, addr: '99999 Zzyzx Inexistente Blvd', zip: '00000', pin: null }]);
    ok(malo && malo.ok === false && malo.paso === 'E1' && /punto base/.test(malo.mensaje.es) && /home base/.test(malo.mensaje.en), `sin punto en el mapa: lo dice ES/EN y vuelve a E1 (${JSON.stringify(malo)})`);
    const vacia = await accion(p, PUB, [{ ...d, addr: '', zip: '', pin: null }]);
    ok(vacia && vacia.ok === false, 'sin punto base, el servidor tampoco publica (aunque la pantalla se salte)');
    ok(negocios(tel) === '0', 'y no quedó ningún negocio a medias');

    // ── Publicar por la pantalla ──
    await p.locator('text=/^Publicar · /').last().click(); await p.getByText('PUBLICADA').first().waitFor({ timeout: 25000 });
    const id = sql(`select b.id from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`); creados.push(id);
    ok(sql(`select (address is null and works_from_home and operation = 'casa' and geo is not null and service_radius_mi > 0)::text from businesses where id = '${id}'`) === 'true', 'guarda solo el punto: sin calle, «desde casa» y con su zona');
    ok(sql(`select (st_distance(geo, st_setsrid(st_point(-75.97523, 40.96217), 4326)::geography) < 60 and not st_equals(geo::geometry, geo_publico::geometry) and abs(st_y(geo_publico::geometry) * 200 - round(st_y(geo_publico::geometry) * 200)) < 1e-6)::text from businesses where id = '${id}'`) === 'true', 'el punto es el suyo y el público es el de la celda de ~500 m');
    ok(!/418 N Wyoming/.test(sql(`select row_to_json(b)::text from businesses b where id = '${id}'`)), 'la calle no quedó en ningún dato del negocio');
    const html = await (await p.request.get(B + `/n/${id}`)).text();
    ok(html.includes('Plomeria Base') && !html.includes('418 N Wyoming') && !html.includes('N Wyoming St') && !html.includes('40.96217'), 'la ficha no da ni la calle ni el punto exacto');

    // Después, en su panel › Dirección y mapa: se mueve el punto y tampoco se guarda la calle.
    const DIR = idDe('direccionGuardar', 'acciones-direccion');
    await p.goto(B + `/panel/${id}/pagina/dir`); const rd = await accion(p, DIR, [id, { calle: '418 N Wyoming St', zip: '18201', pin: null }]);
    ok(rd && rd.ok && sql(`select (address is null and address_ref is null and works_from_home)::text from businesses where id = '${id}'`) === 'true', `desde el panel tampoco se guarda su calle (${JSON.stringify(rd)})`);
    ok(sql(`select count(*) from audit_entries where target_id = '${id}' and (coalesce(before::text, '') || coalesce(after::text, '')) like '%Wyoming%'`) === '0', 'ni queda en la auditoría');

    // ── «Tengo local y también voy»: ahí sí se recibe gente, y la dirección es pública ──
    const c2 = await br.newContext(TEL); await medios(c2); const q = await c2.newPage(), tel2 = telLibre();
    await aE1(q, tel2, 'Plomeria Local ' + tel2.slice(-4));
    await q.locator(E1).getByText('Tengo local y también voy', { exact: true }).click();
    ok(await q.locator('[data-punto-base]').count() === 0 && await q.locator(E1).getByText('TU DIRECCIÓN', { exact: true }).count() === 1, 'con local, la dirección es la del local (no un punto base)');
    await q.getByPlaceholder('312 N Wyoming St').fill('418 N Wyoming St'); await q.locator(E1).getByPlaceholder('18201').fill('18201'); await q.waitForTimeout(600); await seguir(q); await q.waitForTimeout(900);
    await q.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']);
    await q.waitForFunction(() => document.querySelectorAll('[aria-label="Quitar foto"]').length === 2, null, { timeout: 20000 }); await q.waitForTimeout(1500);
    // Lo que marcó en C1 (seguro y 12 meses de garantía) queda declarado, nunca verificado; un «cx» puesto a mano no cuenta: el servidor lo deriva de las respuestas.
    const dL = JSON.parse(sql(`select answers::text from onboarding_drafts o join users u on u.id = o.user_id where u.phone = '+1${tel2}'`));
    const rL = await accion(q, PUB, [{ ...dL, own: { ...(dL.own || {}), has: ['seguro'], gar: 12 }, cx: { seguro: 1, garantia: 120 } }]);
    ok(rL && rL.ok, `publicado con seguro y garantía (${rL && rL.ok ? rL.negocio.id : JSON.stringify(rL)})`);
    const id2 = sql(`select b.id from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel2}'`); creados.push(id2);
    ok(sql(`select (address = '418 N Wyoming St' and not works_from_home and operation = 'ambos' and geo is not null)::text from businesses where id = '${id2}'`) === 'true', 'con local: dirección pública y sin «desde casa»');
    await q.goto(B + `/panel/${id2}/pagina/dir`); const rd2 = await accion(q, DIR, [id2, { calle: '418 N Wyoming St', zip: '18201', pin: null }]);
    ok(rd2 && rd2.ok && sql(`select (address = '418 N Wyoming St, 18201' and not works_from_home)::text from businesses where id = '${id2}'`) === 'true', 'con local, el panel sí guarda su dirección');
    ok(sql(`select string_agg(class || ':' || status || ':' || coalesce(expires_on::text, '-'), ',') from business_declarations where business_id = '${id2}'`) === 'seguro_responsabilidad:on:-', 'su seguro queda declarado, sin fecha');
    ok(sql(`select string_agg(months || ':' || array_to_string(covers, '+') || ':' || coalesce(subcategory_id, 'general'), ',') from work_warranties where business_id = '${id2}' and status = 'on'`) === '12:mano_obra:general', 'su garantía: 12 meses de mano de obra, general');
    ok(sql(`select string_agg(action, ',' order by action) from audit_entries where target_id = '${id2}' and action = any(array['confianza.declarar', 'confianza.garantia'])`) === 'confianza.declarar,confianza.garantia', 'y las dos cosas quedan en la auditoría');
    ok(sql(`select count(*) from licenses where business_id = '${id2}'`) === '0', 'y ninguna licencia: declarar no verifica');
    await q.goto(B + `/n/${id2}`); await q.locator('[data-screen-label="Resumen · confianza"]').first().waitFor({ timeout: 15000 });
    const tj = (await q.locator('[data-screen-label="Resumen · confianza"]').first().innerText()).replace(/\s+/g, ' ');
    ok(/Garantía del trabajo: 1 año/.test(tj) && /Declarado por el negocio/.test(tj) && !/Verificad/.test(tj), `la ficha lo dice como declarado (${tj})`);
    ok(sql(`select count(*) from business_declarations where business_id = '${id}'`) === '0', 'quien no marcó nada no declara nada');
    console.log(`\nalta-hogar-base ✓ (${n})`);
  } catch (e) { console.error(e); process.exitCode = 1; } finally {
    try { for (const id of creados.filter(Boolean)) sql(`update businesses set status = 'hidden' where id = '${id}'`);
      sql(`delete from geo_points where source = 'prueba' and hash = 'alta-hogar-418'`); if (zipNuevo) sql(`delete from geo_zips where zip = '18201'`); } catch (e) { console.error('restaurar:', e.message); process.exitCode = 1; }
    await br.close();
  }
})();
