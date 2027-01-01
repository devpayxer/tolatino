// 24 dic · La tarjeta «Hoy» de una página Pro sin nada que pedir ni reservar y sin datos del día no sale (quedaba «Pagas en el local.», una línea y un hueco). Con servicios y equipo, sale con sus datos.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/hoy-sin-datos.cjs
const { chromium } = require('playwright'), { B, OUT } = require('../lib/entorno.cjs'), { negocioSinDueno, sql } = require('../lib/negocio-nuevo.cjs');
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const TARJETA = '[data-screen-label="Resumen · hoy"]'; // la tarjeta «Hoy» del diseño nuevo (el viejo la encabeza «HOY · fecha»)
(async () => {
  const br = await chromium.launch(), { id } = negocioSinDueno('barberia-el-primo', 'Hoy'); sql(`update businesses set modules_on = array['staff'], svc_model = 'emp' where id = '${id}'`);
  sql(`insert into business_stats_cache (business_id, plan) values ('${id}', 'pro') on conflict (business_id) do update set plan = 'pro'`); // la ficha Pro (en Free la tarjeta dice si está abierto y sí sale)
  try {
    for (const [lang, vp, pago] of [['es', { width: 390, height: 844 }, 'Pagas en el local.'], ['en', { width: 1280, height: 900 }, 'You pay in store.']]) {
      const c = await br.newContext({ viewport: vp, deviceScaleFactor: 2 }); await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await c.newPage(); const ver = async () => { await p.goto(`${B}/n/${id}`); await p.getByText(/Hoy \d{4}/).filter({ visible: true }).first().waitFor(); await p.waitForTimeout(800); return p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ')); };
      const t = await ver(), nuevo = await p.locator('[data-lc]').count() > 0; ok(!t.includes(pago) && (!nuevo || !(await p.locator(TARJETA).count())), `${lang}: sin nada que pedir ni reservar, la tarjeta no sale`); await p.screenshot({ path: `${OUT}/hoy-vacia-${lang}.png` }); await c.close();
    }
    sql(`update businesses set modules_on = array['svc','citas','staff'] where id = '${id}'`); sql(`insert into business_members (business_id, kind, display_name, status, show_on_page, takes_bookings) values ('${id}', 'staff', 'Ana Hoy', 'active', true, true)`);
    sql(`insert into items (business_id, module, name, price_cents, duration_min) values ('${id}', 'svc', '{"es":"Corte","en":"Cut"}', 2000, 30)`);
    const p = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage(); await p.goto(`${B}/n/${id}`); const nuevo = await p.locator('[data-lc]').count() > 0; await (nuevo ? p.locator(TARJETA) : p.getByText('HOY ·').first()).waitFor(); const t = await p.evaluate(() => document.body.innerText);
    ok(/Servicios/.test(t) && /PAGO/i.test(nuevo ? await p.locator(TARJETA).innerText() : t), 'con servicios y equipo: salen la pestaña y la tarjeta con sus datos');
  } finally { await br.close(); }
  console.log(`\n${n} comprobaciones: la tarjeta de hoy sin datos`);
})().catch((e) => { console.error(e); process.exit(1); });
