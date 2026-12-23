// C-6, pieza 6 · «Se vende de a» en el editor de un plato por libra: apagado no sale; encendido se elige media libra y queda guardada. Teléfono en español y computadora en inglés.
// Enciende menu_completo y lo deja como estaba; quita lo que crea. Capturas en <salida>/cap/c6l-*.png. Uso: node pruebas/correr.mjs c6-libras-ui
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { hidratado } = require('../lib/hidratado.cjs');
const { chromium, devices } = require('playwright');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 500)}`}`); } };
const B = ENT.B, BIZ = 'sabor-dominicano', CAP = path.join(ENT.S, 'cap', 'c6l-'), NOM = 'Libra C6 de prueba';
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);

(async () => {
  const A = new Client({ connectionString: ENT.DBURL }); await A.connect();
  const q = async (s, v = []) => (await A.query(s, v)).rows, q1 = async (s, v) => (await q(s, v))[0], err = [];
  const FLAG = async (on) => A.query(`update feature_flags set enabled = $1 where key = 'menu_completo'`, [on]);
  let br, id, antes = false;
  try {
    antes = (await q1(`select enabled from feature_flags where key = 'menu_completo'`)).enabled;
    const sec = (await q1(`select section_id::text as s from items where business_id = $1 and module = 'menu' and removed_at is null and name->>'es' = 'Tostones'`, [BIZ])).s;
    id = (await q1(`insert into items (business_id, module, section_id, name, descr, price_cents, unit, tax_pct, sell, channels, group_ids, sort) values ($1, 'menu', $2::bigint, $3::jsonb, '{"es":"","en":""}', 1299, 'lb', 6, true, '{dlv,pick}', '{}', 999) returning id::text`, [BIZ, sec, JSON.stringify({ es: NOM, en: 'C6 test pound' })])).id;
    br = await chromium.launch();
    const abre = async (tel, lang, dueno) => {
      const c = await br.newContext({ ...(tel ? devices['iPhone 13'] : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 }) });
      await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message));
      if (dueno) { await p.goto(`${B}/entrar`); await A.query(`delete from otp_codes where phone = '+15705550133'`); const a = await api(p, '/api/cuenta/codigo', { telefono: '5705550133' }); await api(p, '/api/cuenta/verificar', { telefono: '5705550133', codigo: a.codigoPrueba }); }
      return p;
    };
    const ver = async (p, det, txt) => { await p.goto(`${B}/panel/${BIZ}/vendes/menu?det=${det}`); const l = p.getByText(txt, { exact: false }).locator('visible=true').first(); await hidratado(l); return l; };
    const boton = (p, n) => p.getByRole('button', { name: n, exact: true }).locator('visible=true');
    const espera = async (f, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
    const mas = async (p) => { const m = p.getByText('Más ajustes', { exact: true }).locator('visible=true').first(); if (await m.count()) await m.click(); };

    const paso = async () => Number((await q1(`select lb_step::float as p from items where id = $1::bigint`, [id])).p);
    const t = await abre(true, 'es', true);
    await FLAG(false); await ver(t, `item:${id}`, NOM);
    await t.getByText(/se pide en libras enteras/).locator('visible=true').first().waitFor();
    ok(!(await t.getByText('SE VENDE DE A', { exact: true }).count()), 'apagado: sigue en libras enteras y no se elige');
    await FLAG(true);
    for (const [p, n, k, val, guarda, nota] of [[t, 'tel-es', 'Media', 0.5, /^Guardar/, /se cobra lo que el cliente pide/], [await abre(false, 'en', true), 'esc-en', 'A quarter', 0.25, /^Save/, /pays for what they order/]]) {
      await ver(p, `item:${id}`, n === 'tel-es' ? NOM : 'C6 test pound'); const c = boton(p, k).first(); await c.waitFor(); await c.click(); await c.scrollIntoViewIfNeeded();
      ok(await p.getByText(nota).locator('visible=true').count() > 0, `${n}: la nota dice cómo se cobra`);
      await p.screenshot({ path: `${CAP}${n}.png` });
      await p.getByRole('button', { name: guarda }).locator('visible=true').first().click();
      ok(await espera(async () => (await paso()) === val), `${n}: queda guardado de a ${val}`, await paso());
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${n}: nada se sale de la pantalla`);
    }
    ok(!err.length, 'sin errores en las páginas', err.slice(0, 3));
  } catch (e) { fallas++; console.log(`  ✗ se cortó: ${String(e.stack ?? e).split('\n').slice(0, 5).join(' | ')}`); } finally {
    await br?.close().catch(() => {});
    await A.query(`update combo_slots set removed_at = now() where removed_at is null and item_id in (select id from items where business_id = $1 and name->>'es' like $2)`, [BIZ, `${NOM}%`]).catch((e) => console.log(`  ⚠ limpieza: ${e.message}`));
    await A.query(`update items set removed_at = now(), sell = false where business_id = $1 and name->>'es' like $2`, [BIZ, `${NOM}%`]);
    await FLAG(antes); await A.end();
  }
  console.log(`\n${checks - fallas}/${checks} bien`);
  process.exit(fallas ? 1 : 0);
})();
