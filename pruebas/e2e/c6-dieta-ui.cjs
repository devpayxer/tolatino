// C-6, pieza 1 (docs/diseno/plan/c6-menu-y-alergias.md, reglas 1 a 4) · «Alergias y dieta» en el navegador: el dueño declara en su panel (teléfono y escritorio) y el cliente lo ve en la
// ficha, con lo que NO ha dicho; una opción que lo lleva, o que no lo dice, avisa. Crea su plato y sus grupos en Sabor Dominicano y los quita al final.
// Capturas en <salida>/cap/c6d-*.png. Uso: node pruebas/correr.mjs c6-dieta-ui
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { hidratado } = require('../lib/hidratado.cjs');
const { abiertoTodoElDia } = require('../lib/negocio-nuevo.cjs'); // desde 15 min antes de cerrar, un plato no se abre
const { chromium, devices } = require('playwright');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 500)}`}`); } };
const B = ENT.B, BIZ = 'sabor-dominicano', CAP = path.join(ENT.S, 'cap', 'c6d-'), NOM = 'Plato C6 de prueba', NOMEN = 'C6 test dish';
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);

(async () => {
  const A = new Client({ connectionString: ENT.DBURL }); await A.connect();
  const q1 = async (s, v = []) => (await A.query(s, v)).rows[0], err = [];
  let br, vuelve = () => {}, id, g;
  try {
    // La categoría de Tostones no tiene horario (Almuerzo deja de pedirse a las 4 PM).
    const sec = (await q1(`select section_id::text as s from items where business_id = $1 and module = 'menu' and removed_at is null and name->>'es' = 'Tostones'`, [BIZ])).s;
    g = (await q1(`insert into option_groups (business_id, name, required, max_pick, options) values ($1, '{"es":"Salsa C6","en":"C6 sauce"}', false, 3, $2::jsonb) returning id::text`,
      [BIZ, JSON.stringify([{ es: 'Salsa de maní', en: 'Peanut sauce', cents: 0, on: true, dietary: { mani: 'si' } }, { es: 'Salsa de la casa', en: 'House sauce', cents: 0, on: true }, { es: 'Limón', en: 'Lime', cents: 0, on: true, dietary: { mani: 'no', leche: 'no' } }])])).id;
    id = (await q1(`insert into items (business_id, module, section_id, name, descr, price_cents, tax_pct, sell, channels, group_ids, tags, sort) values ($1, 'menu', $2::bigint, $3::jsonb, '{"es":"","en":""}', 900, 6, true, '{pick,dlv}', array[$4::bigint], '{mar}', -999) returning id::text`,
      [BIZ, sec, JSON.stringify({ es: NOM, en: NOMEN }), g])).id;
    const fila = () => q1(`select dietary, tags from items where id = $1::bigint`, [id]);
    vuelve = abiertoTodoElDia(BIZ); br = await chromium.launch();
    const abre = async (tel, lang, dueno) => {
      const c = await br.newContext({ ...(tel ? devices['iPhone 13'] : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 }) });
      await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message));
      if (dueno) { await p.goto(`${B}/entrar`); await A.query(`delete from otp_codes where phone = '+15705550133'`); const a = await api(p, '/api/cuenta/codigo', { telefono: '5705550133' }); await api(p, '/api/cuenta/verificar', { telefono: '5705550133', codigo: a.codigoPrueba }); }
      return p;
    };
    const ficha = async (p, lang) => { await p.goto(`${B}/n/${BIZ}?tab=menu`); const l = p.getByText(lang === 'es' ? NOM : NOMEN, { exact: true }).locator('visible=true').first(); await hidratado(l); await l.click(); const h = p.locator('[role=dialog]').locator('visible=true').first(); await h.locator('[data-bloque=sin-decir]').waitFor({ timeout: 15000 }); return h; };
    const editor = async (p) => { await p.goto(`${B}/panel/${BIZ}/vendes/menu?det=item:${id}`); const t = p.getByText('ALERGIAS Y DIETA', { exact: true }).locator('visible=true').first(); await hidratado(t); return p; };
    // Una fila de chips del editor, por su rótulo: el bloque más pequeño que contiene el rótulo y sus chips.
    const chip = (p, k, l) => p.locator('div').filter({ has: p.getByText(k, { exact: true }) }).filter({ has: p.getByRole('button', { name: l, exact: true }) }).last().getByRole('button', { name: l, exact: true }).first();

    // Lo de antes: una marca que junta dos alérgenos.
    const c0 = await abre(true, 'es'); let h = await ficha(c0, 'es'), t = await h.innerText();
    ok(/PESCADO O MARISCOS/.test(t) && !/SIN /.test(t.replace(/SIN (?:DECIR|INTERNET)/g, '')) && /no ha dicho nada de: leche, huevo, pescado, mariscos/.test(t), 'la marca vieja se enseña como estaba y nada pasa a «sin»', t.slice(0, 400));

    for (const tel of [true, false]) {
      const n = tel ? 'tel' : 'esc';
      await A.query(`update items set dietary = '{}', tags = '{mar}' where id = $1::bigint`, [id]);
      const p = await editor(await abre(tel, 'es', true));
      ok(await p.getByText(/Antes marcaste «Pescado o mariscos»/).locator('visible=true').count() === 1, `${n}: el editor le pide separar pescado de mariscos`);
      await chip(p, 'LLEVA', 'Leche').click(); await chip(p, 'LLEVA', 'Mariscos').click(); await chip(p, 'NO LLEVA', 'Sin maní').click(); await chip(p, 'NO LLEVA', 'Sin pescado').click(); await chip(p, 'ES', 'Vegano').click();
      const aviso = p.getByText(/no pueden ir juntos/).locator('visible=true').first(); await aviso.waitFor({ timeout: 5000 });
      const guardar = p.getByRole('button', { name: 'Guardar', exact: true }).locator('visible=true').first();
      ok(await guardar.isDisabled(), `${n}: vegano con leche no se puede guardar, y dice qué choca`);
      await aviso.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${CAP}${n}-1-choca.png` });
      await chip(p, 'ES', 'Vegano').click(); ok(!(await p.getByText(/no pueden ir juntos/).locator('visible=true').count()), `${n}: al quitarlo, se puede`);
      await p.getByText('ALERGIAS Y DIETA', { exact: true }).locator('visible=true').first().scrollIntoViewIfNeeded(); await p.screenshot({ path: `${CAP}${n}-2-editor.png` });
      await guardar.click();
      for (let i = 0; i < 40 && !(await fila()).dietary.leche; i++) await p.waitForTimeout(250);
      const f = await fila();
      ok(JSON.stringify(Object.entries(f.dietary).sort()) === JSON.stringify([['leche', 'si'], ['mani', 'no'], ['mariscos', 'si'], ['pescado', 'no']]) && [...f.tags].sort().join() === 'lac,mar', `${n}: quedó lo que tocó y nada más`, f);
      await p.context().close();
    }

    for (const [tel, lang] of [[true, 'es'], [false, 'es'], [true, 'en'], [false, 'en']]) {
      const n = `${tel ? 'tel' : 'esc'}-${lang}`, p = await abre(tel, lang), T = lang === 'es'
        ? { si: /LLEVA O ES[^\n]*\n+LECHE\n*\s*MARISCOS/, no: /NO LLEVA · LO DICE EL NEGOCIO/, sin: /no ha dicho nada de: huevo, nueces, trigo, soya, sésamo\./, mani: 'Salsa de maní', casa: 'Salsa de la casa', lim: 'Limón', lleva: /también lleva: maní/, duda: /no dice si cumple: sin pescado, sin maní/ }
        : { si: /CONTAINS OR IS[^\n]*\n+MILK\n*\s*SHELLFISH/, no: /DOES NOT CONTAIN · SAID BY THE BUSINESS/, sin: /has said nothing about: egg, tree nuts, wheat, soy, sesame\./, mani: 'Peanut sauce', casa: 'House sauce', lim: 'Lime', lleva: /also contains: peanuts/, duda: /does not say if it still is: no fish, no peanuts/ };
      h = await ficha(p, lang); t = await h.innerText();
      ok(T.si.test(t) && T.no.test(t) && T.sin.test(t), `${n}: lleva, no lleva y lo que no ha dicho`, t.slice(0, 600));
      ok(!(await h.locator('[data-bloque=opciones]').count()), `${n}: sin elegir nada, no avisa`);
      await p.screenshot({ path: `${CAP}${n}-3-ficha.png` });
      const op = (x) => h.getByText(x, { exact: true }).first(), av = h.locator('[data-bloque=opciones]');
      await op(T.casa).click(); await av.waitFor({ timeout: 5000 }); ok(T.duda.test(await av.innerText()), `${n}: una opción que no lo dice pone en duda el «sin»`, await av.innerText());
      await op(T.casa).click(); await op(T.mani).click(); await av.waitFor({ timeout: 5000 }); ok(T.lleva.test(await av.innerText()), `${n}: la salsa de maní avisa que lleva maní`, await av.innerText());
      await av.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${CAP}${n}-4-opcion.png` });
      await p.context().close();
    }
    ok(!err.length, 'sin errores en las páginas', err.slice(0, 3));
  } catch (e) { fallas++; console.log(`  ✗ se cortó: ${String(e.stack ?? e).split('\n').slice(0, 5).join(' | ')}`); } finally { vuelve();
    await br?.close().catch(() => {});
    if (id) await A.query(`update items set removed_at = now(), sell = false where id = $1::bigint`, [id]);
    if (g) await A.query(`update option_groups set removed_at = now() where id = $1::bigint`, [g]);
    await A.end();
  }
  console.log(`\n${checks - fallas}/${checks} bien`);
  process.exit(fallas ? 1 : 0);
})();
