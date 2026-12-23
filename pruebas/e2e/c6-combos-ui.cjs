// C-6, pieza 5 (docs/diseno/plan/c6-menu-y-alergias.md, regla 10) · El editor de combos en el navegador: desde el plato, armar dos partes, guardar, verlo en el plato, duplicarlo con sus
// partes y dejar de ser combo; con menu_completo apagado no sale nada. Enciende el interruptor y lo deja como estaba; quita lo que crea.
// Capturas en <salida>/cap/c6k-*.png. Uso: node pruebas/correr.mjs c6-combos-ui
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { hidratado } = require('../lib/hidratado.cjs');
const { chromium, devices } = require('playwright');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 500)}`}`); } };
const B = ENT.B, BIZ = 'sabor-dominicano', CAP = path.join(ENT.S, 'cap', 'c6k-'), NOM = 'Combo C6 de prueba';
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);

(async () => {
  const A = new Client({ connectionString: ENT.DBURL }); await A.connect();
  const q = async (s, v = []) => (await A.query(s, v)).rows, q1 = async (s, v) => (await q(s, v))[0], err = [];
  const FLAG = async (on) => A.query(`update feature_flags set enabled = $1 where key = 'menu_completo'`, [on]);
  let br, id, antes = false;
  const partes = (i) => q(`select s.name->>'es' as n, s.required as req, s.min_pick::int as min, s.max_pick::int as max, array(select (i.name->>'es') || ':' || x.extra_cents || ':' || x.max_times from combo_slot_items x join items i on i.id = x.item_id where x.slot_id = s.id and x.removed_at is null order by x.position) as p from combo_slots s where s.item_id = $1::bigint and s.removed_at is null order by s.position`, [i]);
  try {
    antes = (await q1(`select enabled from feature_flags where key = 'menu_completo'`)).enabled;
    const sec = (await q1(`select section_id::text as s from items where business_id = $1 and module = 'menu' and removed_at is null and name->>'es' = 'Tostones'`, [BIZ])).s;
    id = (await q1(`insert into items (business_id, module, section_id, name, descr, price_cents, tax_pct, sell, channels, group_ids, sort) values ($1, 'menu', $2::bigint, $3::jsonb, '{"es":"","en":""}', 1500, 6, true, '{dlv,pick}', '{}', 999) returning id::text`, [BIZ, sec, JSON.stringify({ es: NOM, en: 'C6 test combo' })])).id;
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

    const t = await abre(true, 'es', true);
    await FLAG(false);
    await ver(t, `item:${id}`, NOM); await mas(t); await t.getByText('DISPONIBILIDAD', { exact: true }).locator('visible=true').first().waitFor();
    ok(!(await t.getByText('Volverlo un combo').count()), 'con el interruptor apagado, el plato no ofrece combo');
    await FLAG(true);
    await ver(t, `item:${id}`, NOM); await mas(t);
    await t.getByText('Volverlo un combo', { exact: true }).locator('visible=true').first().click();
    const nom = t.getByPlaceholder('Ej. Elige la carne, Acompañante, Bebida').locator('visible=true').first();
    await nom.waitFor(); ok(new URL(t.url()).searchParams.get('det') === `combo:${id}`, 'del plato se pasa a su combo');
    await nom.fill('Acompañante');
    await boton(t, 'Tostones').first().click(); await boton(t, 'Maduros').first().click();
    await t.screenshot({ path: `${CAP}tel-es-1-parte.png` });
    const caja = t.getByText('Tostones', { exact: true }).locator('visible=true').first();
    // Un plato entra incluido (+$0); con la cifra borrada no se guarda ni pasa a gratis.
    const pon = async (plato, v) => { const f = t.locator('input[inputmode="decimal"]').locator('visible=true').first(); if (!(await f.count())) await t.getByText(plato, { exact: true }).locator('visible=true').first().click(); await f.waitFor(); await f.fill(v); await boton(t, 'Listo').first().click(); };
    ok(await caja.count() > 0, 'el plato elegido queda en su parte');
    await pon('Maduros', ''); ok(/Para guardar falta: cuánto suma cada plato/.test(await t.innerText('body')) && await boton(t, 'Crear combo').first().isDisabled(), 'sin decir cuánto suma, no se guarda');
    await pon('Maduros', '0'); await pon('Tostones', '1.50');
    await t.screenshot({ path: `${CAP}tel-es-2-listo.png`, fullPage: true });
    await boton(t, 'Crear combo').first().click();
    ok(await espera(async () => (await partes(id)).length === 1), 'se guarda');
    const p1 = await partes(id);
    ok(p1[0]?.n === 'Acompañante' && p1[0].req && p1[0].min === 1 && p1[0].max === 1 && p1[0].p.join() === 'Tostones:150:1,Maduros:0:1', 'con su parte, sus platos y lo que suma cada uno', p1);

    const d = await abre(false, 'en', true);
    await ver(d, `combo:${id}`, 'Acompañante'); await d.screenshot({ path: `${CAP}esc-en-3-guardado.png` });
    const td = await d.innerText('body');
    ok(/Combo price/.test(td) && /\+\$1\.50/.test(td) && /REQUIRED/.test(td), 'en inglés y en computadora: precio, lo que suma y obligatorio');
    ok(!/Not sold today/.test(td), 'se vende hoy');
    ok(await d.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1) && await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'nada se sale de la pantalla');

    await ver(t, `item:${id}`, NOM); await mas(t);
    ok(await t.getByText('Es un combo · 1 parte', { exact: true }).locator('visible=true').first().waitFor().then(() => true, () => false), 'el plato dice que es un combo');
    await t.getByText('Duplicar', { exact: false }).locator('visible=true').first().click();
    const copia = async () => (await q1(`select id::text from items where business_id = $1 and name->>'es' = $2 and removed_at is null`, [BIZ, `${NOM} (copia)`]))?.id;
    ok(await espera(async () => !!(await copia())), 'se duplica');
    const c1 = await copia(), p2 = c1 ? await partes(c1) : [];
    ok(JSON.stringify(p2) === JSON.stringify(p1), 'y la copia trae las mismas partes', p2);

    await ver(t, `combo:${id}`, 'Dejar de ser combo'); await boton(t, 'Dejar de ser combo').first().click(); await boton(t, 'Sí, quitar').first().click();
    ok(await espera(async () => !(await partes(id)).length), 'deja de ser combo');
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
