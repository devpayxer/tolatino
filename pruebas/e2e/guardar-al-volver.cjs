// POR-4 (23 dic) · «Guardar» sin sesión se completa al volver de entrar: un negocio, un evento y un plato. Si ya estaba guardado, se queda. Un enlace no guarda nada por sí solo.
//   Teléfono en español y computadora en inglés. Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/guardar-al-volver.cjs
const { chromium } = require('playwright');
const { B, OUT } = require('../lib/entorno.cjs');
const { entrarComo, sql, telLibre, abiertoTodoElDia } = require('../lib/negocio-nuevo.cjs');
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const hasta = async (f) => { for (let i = 0; i < 40; i++) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
(async () => {
  const br = await chromium.launch(), BIZ = 'barberia-el-primo', vuelve2 = abiertoTodoElDia('sabor-dominicano'); // cerrado, un restaurante no abre sus platos
  const EV = sql(`select e.id || '|' || e.slug from events e join event_dates d on d.event_id = e.id and d.listable join cities c on c.id = e.city_id where c.id = 'hzl' and e.slug is not null order by d.starts_at limit 1`).split('|');
  const PL = sql(`select id || '|' || business_id from items where business_id = 'sabor-dominicano' and module = 'menu' and name->>'es' = 'Mofongo de chicharrón' and status = 'live'`).split('|');
  ok(EV[1] && PL[1], 'hay un evento y un plato de la semilla');
  // El restaurante, abierto a cualquier hora en que corra la prueba: cerrado, su menú no abre la hoja del plato.
  const horas = sql(`select coalesce(json_agg(json_build_object('d', weekday, 'o', open, 'r', ranges)), '[]') from business_hours where business_id = '${PL[1]}' and module = ''`);
  sql(`update business_hours set ranges = '[["00:00","00:00"]]'::jsonb, open = true where business_id = '${PL[1]}' and module = ''`);
  try {
    for (const [lang, vp] of [['es', { width: 390, height: 844 }], ['en', { width: 1280, height: 900 }]]) {
      const tel = telLibre(), c = await br.newContext({ viewport: vp, deviceScaleFactor: 2 }); await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]);
      const p = await c.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
      const uid = () => sql(`select id from users where phone = '+1${tel}'`), favs = (k, id) => Number(sql(`select count(*) from favorites f join users u on u.id = f.user_id where u.phone = '+1${tel}' and f.kind = '${k}' and f.target_id = '${id}'`));
      const corazon = () => p.getByRole('button', { name: lang === 'es' ? /^Guardar$/ : /^Save$/ }).filter({ visible: true }).first();
      const aEntrar = async () => { await hasta(async () => new URL(p.url()).pathname === '/entrar'); return new URL(p.url()).searchParams.get('volver'); };
      console.log(`${lang} · un negocio`);
      await p.goto(B + `/n/${BIZ}`); await corazon().click(); const v = await aEntrar(); ok(v === `/n/${BIZ}`, 'sin sesión pide entrar');
      await entrarComo(p, tel); await p.goto(B + v); ok(await hasta(() => favs('business', BIZ) === 1), 'al volver queda guardado');
      ok(await hasta(async () => (await p.getByRole('button', { name: lang === 'es' ? /^Guardado$/ : /^Saved$/ }).filter({ visible: true }).count()) > 0), 'y el corazón se ve lleno'); await p.screenshot({ path: `${OUT}/por4-${lang}.png` });
      await p.reload(); await p.waitForTimeout(800); ok(favs('business', BIZ) === 1, 'al recargar no se quita ni se repite');
      await p.evaluate((id) => sessionStorage.setItem('tl:guardar-al-volver', JSON.stringify({ clase: 'negocio', id, at: Date.now() })), BIZ); await p.reload(); await p.waitForTimeout(1200); ok(favs('business', BIZ) === 1, 'si ya lo tenía guardado, se queda');
      sql(`delete from favorites where user_id = '${uid()}'`); await p.goto(B + `/n/${BIZ}?guardar=1`); await p.waitForTimeout(800); ok(favs('business', BIZ) === 0, 'un enlace no guarda nada');
      await p.evaluate((id) => sessionStorage.setItem('tl:guardar-al-volver', JSON.stringify({ clase: 'negocio', id, at: Date.now() - 31 * 60000 })), BIZ); await p.reload(); await p.waitForTimeout(1000); ok(favs('business', BIZ) === 0, 'pasada media hora ya no');

      if (lang === 'es') process.on('exit', require('../lib/negocio-nuevo.cjs').abiertoTodoElDia(PL[1])); // de noche, cerrado, el plato no se abre
      for (const [que, url, listo, vuelve] of [['un evento', `/eventos/${EV[1]}`, () => favs('event', EV[0]) === 1, /^\/eventos\//],
        ['un plato', `/n/${PL[1]}?tab=menu&plato=${PL[0]}`, () => sql(`select count(*) from item_saves where user_id = '${uid()}' and item_id = ${PL[0]} and removed_at is null`) === '1', new RegExp(`plato=${PL[0]}`)]]) {
        console.log(`${lang} · ${que}`); await c.clearCookies(); await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]);
        await p.goto(B + url); await p.waitForTimeout(700); await (que === 'un plato' ? p.locator('[data-guardar-plato]').filter({ visible: true }).first() : corazon()).click(); const w = await aEntrar(); ok(vuelve.test(w), 'sin sesión pide entrar');
        await entrarComo(p, tel); await p.goto(B + w); ok(await hasta(listo), 'al volver queda guardado');
      }
      ok(errs.length === 0, 'sin errores en la pantalla' + errs.join(' · ')); await c.close();
    }
  } finally {
    sql(`update business_hours h set open = (x->>'o')::boolean, ranges = x->'r' from json_array_elements('${horas}'::json) j(y), lateral (select j.y::jsonb as x) z where h.business_id = '${PL[1]}' and h.module = '' and h.weekday = (x->>'d')::int`);
    vuelve2(); await br.close();
  }
  console.log(`\n${n} comprobaciones: guardar al volver`); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
