// TIE-1 (docs/diseno/plan/tiendas-completa.md, decisión FL) · Tiendas con la experiencia por subcategoría encendida SOLO para esta prueba (al final queda como estaba):
//   1. cada una de las 52 subcategorías tiene su perfil en una familia encendida, o la revisa un abogado con su motivo (consignación, empeño, renta de herramienta);
//   2. el alta no ofrece las tres de abogado ni sus sugeridos, ni el usado que pide una licencia sin regla;
//   3. la ficha lleva el botón de su subcategoría: «Llamar» en la tintorería, «Ver la tienda» en la zapatería; apagada, ninguno; teléfono y computadora, ES y EN;
//   4. los servicios de la tienda salen en su grupo, con su precio, sin apartar;
//   5. patrocinada, la tarjeta de la lista lleva el mismo botón; 6. con la categoría apagada nada cambia.
const ENT = require('../lib/entorno.cjs'), { asentada } = require('../lib/hidratado.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const { cargarApp } = require('../lib/ts-servidor.cjs'); const crypto = require('crypto');
const OUT = ENT.S + '/cap/', B = ENT.B, RUN = crypto.randomBytes(3).toString('hex'), Z = `tie1z-${RUN}`, S = `tie1s-${RUN}`;
const todo = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -v ON_ERROR_STOP=1 -qAt`, { input: q }).toString().trim().split('\n').filter(Boolean), sql = (q) => todo(q)[0] ?? '';
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const espera = async (l) => { for (let i = 0; i < 48; i++) { const x = await vis(l); if (x) return x; await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const ABOGADO = ['NEG-TIENDA-18', 'NEG-TIENDA-19', 'NEG-TIENDA-44'];
(async () => {
  const antes = sql(`select catalog_on from categories where id = 'NEG-TIENDA'`), D = cargarApp('apps/web/lib/db.ts'), AL = cargarApp('apps/web/lib/onb/alta-catalogo.ts', { 'apps/web/lib/db.ts': D });
  let b;
  try {
    console.log('1 · Las 52');
    ok(sql(`select count(*) from subcategories where category_id = 'NEG-TIENDA' and status = 'on'`) === '52' && !todo(`select s.id from subcategories s left join subcategory_profiles p on p.subcategory_id = s.id left join catalog_families f on f.category_id = s.category_id and f.key = p.family and f.status = 'on'
      where s.category_id = 'NEG-TIENDA' and f.key is null and not exists (select 1 from subcategory_controls c where c.subcategory_id = s.id and c.control = 'abogado')`).length, 'cada una con su perfil en una familia encendida, o en manos del abogado');
    ok(todo(`select subcategory_id from subcategory_controls where subcategory_id like 'NEG-TIENDA-%' and control = 'abogado' and length(reason->>'es') > 20 and length(reason->>'en') > 20 order by 1`).join() === ABOGADO.join(), 'las tres de abogado, con su motivo en los dos idiomas');
    ok(sql(`select count(*) from service_templates where subcategory_id like 'NEG-TIENDA-%' and shop_kind = 'serv' and not in_store_only`) === '0', 'todo servicio sugerido se hace en la tienda: ninguno se aparta');

    // Los que están en duda de impuesto, por familia: 116 que se ofrecen (el dueño elige qué es antes de vender) y 15 en manos del abogado. Si el contador confirma alguno, este número baja y se cambia aquí.
    const duda = todo(`select coalesce(p.family, 'abogado') || ' ' || count(*) from service_templates t left join subcategory_profiles p using (subcategory_id) where t.subcategory_id like 'NEG-TIENDA-%' and t.tax_class is null group by p.family order by 1`);
    ok(duda.join() === 'abogado 15,general 20,hogar 3,medida 5,mostrador 63,obra 7,ropa 6,tecnologia 11,unico 1', `131 sugeridos en duda de impuesto: ${duda.join(' · ')}`);
    ok(sql(`select count(*) from service_templates where subcategory_id like 'NEG-TIENDA-%' and tax_class is null and tax_class_guess is null`) === '0', 'cada uno con su propuesta para el contador');

    console.log('2 · El alta');
    sql(`update categories set catalog_on = true where id = 'NEG-TIENDA'`);
    const A = await AL.datosAltaCat('NEG-TIENDA'), ids = A.subs.map((x) => x.id), tpl = new Set(A.tpl.map((x) => String(x.id)));
    ok(ids.length === 49 && !ABOGADO.some((x) => ids.includes(x)), 'ofrece 49: las tres de abogado no');
    ok(!todo(`select id from service_templates where subcategory_id in ('${ABOGADO.join("','")}') or (subcategory_id like 'NEG-TIENDA-%' and (status <> 'on' or license_need = 'licencia_comerciante_segunda_mano'))`).some((x) => tpl.has(x)), 'ni sus sugeridos, ni la bicicleta usada que pide licencia');
    ok(sql(`select count(*) from license_rules where license_class = 'licencia_comerciante_segunda_mano' and status = 'on'`) === '0' && sql(`select status || control from service_templates where license_need = 'licencia_comerciante_segunda_mano'`) === 'offpermiso', 'la licencia de segunda mano no tiene regla en ningún estado y lo suyo sigue apagado');

    console.log('3 y 4 · La ficha');
    for (const [id, nom, subs] of [[Z, 'Zapatería', 'NEG-TIENDA-07'], [S, 'Tintorería', 'NEG-TIENDA-12']]) {
      sql(`insert into businesses (id, city_id, category_id, name, status, modules_on, address, phone, subcategory_ids) values ('${id}', 'hzl', 'NEG-TIENDA', '${nom} Prueba ${RUN}', 'active', '{shop,pedidos}', '12 W Broad St', '+15705550999', '{${subs}}')`);
      sql(`insert into business_stats_cache (business_id, plan) values ('${id}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
      for (let d = 0; d < 7; d++) sql(`insert into business_hours (business_id, module, weekday, open, ranges) values ('${id}', '', ${d}, true, '[["09:00","18:00"]]')`);
    }
    const item = (n, es, en, c, k, tienda) => sql(`insert into items (business_id, module, name, descr, price_cents, tax_pct, sell, status, shop_kind, in_store_only) values ('${n}', 'shop', '{"es":"${es}","en":"${en}"}', '{"es":"","en":""}', ${c}, 6, true, 'live', '${k}', ${tienda})`);
    item(Z, 'Botas de trabajo', 'Work boots', 8900, 'unid', false); item(Z, 'Cambio de suela', 'Resoling', 4000, 'serv', true); item(S, 'Traje de dos piezas', 'Two-piece suit', 1800, 'serv', true); item(S, 'Camisa planchada', 'Pressed shirt', 350, 'serv', true);
    b = await chromium.launch(); const err = [];
    const abre = async (cual, lang = 'es') => { const c = await b.newContext(cual === 'm' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 });
      await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
    const pieza = (p, cual) => p.locator(`[data-screen-label="${cual === 'm' ? 'Ficha · barra de la tienda' : 'Ficha · Tienda · columna'}"]`);
    for (const cual of ['m', 'd']) {
      const p = await abre(cual);
      await p.goto(`${B}/n/${S}`); let x = await espera(pieza(p, cual)), t = await x.innerText();
      ok(/Llamar/.test(t) && /\(570\) 555-0999/.test(t) && /Desde \$3\.50/.test(t) && !/Ver la tienda/.test(t), `tintorería: «Llamar», con su teléfono y desde cuánto (${cual})`); await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}tie1-llamar-${cual}.png` });
      await p.goto(`${B}/n/${Z}`); x = await espera(pieza(p, cual)); t = await x.innerText(); ok(/Ver la tienda/.test(t) && !/Llamar/.test(t), `zapatería: «Ver la tienda» (${cual})`); await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}tie1-ver-${cual}.png` });
      await x.getByRole('button', { name: 'Ver la tienda' }).click(); ok(!!(await espera(p.locator('[data-menu="c"]').getByText('Botas de trabajo'))), `y lleva a lo que se aparta (${cual})`);
      const G = await espera(p.locator('[data-screen-label="Tienda · servicios"]')); t = await G.innerText();
      ok(/Cambio de suela/.test(t) && /\$40/.test(t) && /Se hacen en la tienda/.test(t) && !/Botas/.test(t) && (await G.getByRole('button').count()) === 0, `los servicios, aparte, con su precio y sin nada que apartar (${cual})`);
      if (cual === 'm') ok(!(await vis(pieza(p, cual))), 'ya en la tienda, la barra no estorba');
      await G.scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}tie1-servicios-${cual}.png` });
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `sin desborde (${cual})`); await p.context().close();
    }
    const en = await abre('m', 'en'); await en.goto(`${B}/n/${S}`); ok(/From \$3\.50[\s\S]*Call/.test(await (await espera(pieza(en, 'm'))).innerText()), 'en inglés, lo mismo');
    const { ctaTienda } = cargarApp('apps/web/lib/catalogo-sub-comun.ts');
    ok(ctaTienda('llamar', true) === 'llamar' && ctaTienda('llamar', false) === 'ver' && ['pedir', 'reservar', 'cotizar'].every((x) => ctaTienda(x, true) === 'ver') && ctaTienda(null, true) === null, 'sin teléfono no se ofrece llamar; reservar y cotizar no se prometen todavía');
    console.log('5 · La lista');
    for (const id of [Z, S]) sql(`insert into sponsorships (business_id, category_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id) values ('${id}', 'NEG-TIENDA', 'hzl', now() - interval '1 hour', now() + interval '7 days', 'week', 'activo', 1500, (select id from users order by created_at, id limit 1))`);
    const l = await abre('d'); await l.goto(`${B}/c/tiendas`); await asentada(l);
    const tj = async (nom) => (await espera(l.locator('[data-patrocinada]').filter({ hasText: `${nom} Prueba ${RUN}` }))).innerText();
    ok(/Llamar/.test(await tj('Tintorería')), 'patrocinada, la tintorería dice «Llamar»'); { const t = await tj('Zapatería'); ok(/Ver/.test(t) && !/Llamar|Reservar|Cotizar/.test(t), 'y la zapatería, «Ver»'); }
    await l.locator('[data-patrocinados]').first().scrollIntoViewIfNeeded(); await l.waitForTimeout(400); await l.screenshot({ path: `${OUT}tie1-lista-d.png` });

    console.log('6 · Apagada');
    sql(`update categories set catalog_on = false where id = 'NEG-TIENDA'`);
    await en.goto(`${B}/n/${S}`); ok(!!(await espera(en.getByText(/Tintorería Prueba/))), 'la ficha abre con Tiendas apagada'); await en.waitForTimeout(800); ok(!(await vis(pieza(en, 'm'))), 'apagada, sin botón nuevo: queda como estaba');
    ok(!err.length, 'sin errores en la página' + (err.length ? ': ' + err[0] : ''));
    console.log('\nTODO BIEN');
  } catch (e) { console.log('  ✗ ' + (e.stack || e)); process.exitCode = 1; }
  finally { if (b) await b.close(); try { sql(`update categories set catalog_on = ${antes === 't'} where id = 'NEG-TIENDA'; update sponsorships set status = 'terminado', end_kind = 'vencio', ended_at = now() where business_id in ('${Z}', '${S}') and status = 'activo'; update businesses set status = 'suspended' where id in ('${Z}', '${S}')`); } catch (e) { console.log('  ✗ no se pudo dejar como estaba: ' + e.message); process.exitCode = 1; } await D.db().end().catch(() => {}); }
})();
