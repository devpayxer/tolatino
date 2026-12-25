// BEL-8 · Lo que vende un negocio Free, en su página: los primeros que dice el control (Super Admin › Catálogo · free_items, lo mismo que promete el alta)
// y «Ver todos» abre el resto ahí mismo (decisión KL). En Pro, 4 y la pestaña, como siempre. Un negocio por motor de lista: Servicios, Oficios, Salud y Mercado.
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B, OUT = ENT.S + '/cap/';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const N0 = sql(`select value from platform_config where key = 'free_items'`), CATS = ['NEG-BELL', 'NEG-HOGAR', 'NEG-SALUD', 'NEG-MERC'], antes = [];
const volver = () => { for (const [id, plan] of antes) sql(`update business_stats_cache set plan = '${plan}' where business_id = '${id}'`); sql(N0 ? `update platform_config set value = '${N0}' where key = 'free_items'` : `delete from platform_config where key = 'free_items'`); };
process.on('exit', volver);
(async () => {
  const b = await chromium.launch();
  const tel = await (await b.newContext({ ...devices['iPhone 13'], locale: 'es-US' })).newPage(), pc = await (await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-US' })).newPage();
  const filas = async (p, desk) => { const z = p.locator(`[data-screen-label="${desk ? 'Resumen desktop' : 'Resumen'} · servicios"]:visible, [data-screen-label="${desk ? 'Resumen desktop' : 'Resumen'} · productos"]:visible`).first(); await z.waitFor({ timeout: 15000 }); return z.locator('> *').count(); };
  const boton = (p) => p.getByRole('button', { name: /^Ver (todos|todo|productos|el surtido)/ }).locator('visible=true');
  sql(`insert into platform_config (key, value) values ('free_items', '3') on conflict (key) do update set value = '3'`);
  let vistos = 0;
  for (const cat of CATS) {
    const [id, plan] = sql(`select b.id || '|' || s.plan from businesses b join business_stats_cache s on s.business_id = b.id
      where b.category_id = '${cat}' and b.status = 'active' and (select count(*) from items i where i.business_id = b.id and i.removed_at is null and i.status = 'live' and i.sell and i.price_cents > 0 and i.module in ('svc', 'shop')) >= 5
      order by b.id limit 1`).split('|');
    if (!id) throw new Error(`la semilla no trae un negocio de ${cat} con 5 o más a la venta`);
    antes.push([id, plan]); sql(`update business_stats_cache set plan = 'free' where business_id = '${id}'`);
    for (const [p, desk] of [[tel, false], [pc, true]]) {
      await p.goto(`${B}/n/${id}`); const n = await filas(p, desk);
      ok(n === 3, `${cat} ${desk ? 'computadora' : 'teléfono'} (${id}): enseña ${n}, los que dice el control`);
      await boton(p).first().click(); await p.waitForTimeout(300); const t = await filas(p, desk);
      ok(t >= 5 && (await boton(p).count()) === 0, `«Ver todos» abre los ${t} ahí mismo`);
      if (cat === 'NEG-BELL') await p.screenshot({ path: `${OUT}free-ver-todos-${desk ? 'd' : 'm'}.png`, fullPage: true });
    }
    vistos++;
  }
  ok(vistos === CATS.length, 'los cuatro motores');
  // Los carros: 5 y sin «Ver todos», como dice su panel (con el control en 3, para ver que no lo sigue).
  const [dl, dp] = sql(`select b.id || '|' || s.plan from businesses b join business_stats_cache s on s.business_id = b.id where b.category_id = 'NEG-DEALER' and b.status = 'active' order by (select count(*) from vehicle_listings v where v.business_id = b.id) desc, b.id limit 1`).split('|');
  antes.push([dl, dp]); sql(`update business_stats_cache set plan = 'free' where business_id = '${dl}'`);
  await tel.goto(`${B}/n/${dl}`); await tel.waitForTimeout(1200); ok((await boton(tel).count()) === 0, `${dl}: un dealer Free no tiene «Ver todos»`);
  // Lo que abre «Ver todos» también se reserva: el último servicio lleva a su hoja.
  await tel.goto(`${B}/n/${antes[0][0]}`); await boton(tel).first().click();
  const ult = tel.locator('[data-screen-label="Resumen · servicios"]:visible > *').last(); await ult.getByRole('button').last().click();
  await tel.getByText('¿Con quién?').first().waitFor({ timeout: 15000 }); ok(true, 'el último de la lista abre su reserva');
  ok(/«Ver todos» abre el resto/.test(sql(`select help->>'es' from config_keys where key = 'free_items'`)), 'el control del Super Admin dice lo mismo que la página');
  await b.close(); console.log('FREE VER TODOS OK');
})().catch((e) => { console.error('FALLO', e.message.split('\n').slice(0, 5).join(' | ')); process.exitCode = 1; }).then(() => process.exit());
