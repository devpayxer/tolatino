// 27 dic · La barra de arriba del Super Admin en computadora con más ciudades que ancho: antes se comía el buscador y la pantalla se salía de lado (8 ciudades a 1024, nocturna
// 52028636488). Las ciudades se deslizan dentro de su tira y el buscador se sigue viendo. Escribe ✓ o ✗ por comprobación (lib/sq2-comun.cjs). Uso: node pruebas/e2e/admin-barra-ciudades.cjs
const ENT = require('../lib/entorno.cjs'), { anchoPropio } = ENT, { chromium } = require('playwright'), { arnes } = require('../lib/sq2-comun.cjs');
(async () => {
  const H = arnes(), { P, db, ok } = H, b = await chromium.launch(), ids = ['zz-b1', 'zz-b2', 'zz-b3', 'zz-b4', 'zz-b5'];
  try {
    for (const [i, id] of ids.entries()) await db.query(`insert into cities select (jsonb_populate_record(null::cities, to_jsonb(c) || jsonb_build_object('id', $1::text, 'name', $2::text, 'status', 'off', 'zips', '{}'::text[]))).* from cities c where c.id = 'hzl' on conflict (id) do nothing`, [id, `Ciudad larga ${i + 1}`]);
    const ana = (await P.q1(`select id::text from users where phone = '+15705550199'`)).id, n = Number((await P.q1(`select count(*) as n from cities`)).n);
    for (const w of [1024, 1280, 1440]) {
      const c = await b.newContext({ viewport: anchoPropio(w, 800) }); await c.addCookies([{ name: 'tl_s', value: await P.sesion(ana), url: ENT.B }]); const p = await c.newPage();
      await p.goto(ENT.B + '/admin/negocios'); const busca = p.getByText('Buscar negocio, usuario, # de operación…', { exact: true }).first(); await busca.waitFor(); await p.waitForTimeout(900);
      const m = await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]), caja = await busca.locator('xpath=..').boundingBox(), ult = p.getByText('Ciudad larga 5', { exact: true }).first();
      ok(m[0] <= m[1], `${w}, con ${n} ciudades: la pantalla no se sale (${m})`);
      ok(caja.width >= 110, `${w}: el buscador se ve (${Math.round(caja.width)} px)`);
      await ult.scrollIntoViewIfNeeded(); await ult.click(); await p.waitForFunction(() => [...document.querySelectorAll('[role=button]')].some((e) => e.innerText.trim() === 'Ciudad larga 5' && getComputedStyle(e).color === 'rgb(255, 255, 255)'), undefined, { timeout: 15000 }).then(() => ok(true, `${w}: la última ciudad se alcanza y se elige`), () => ok(false, `${w}: la última ciudad se alcanza y se elige`));
      await c.close();
    }
  } catch (e) { H.cae(e); }
  finally { await db.query(`delete from cities where id = any($1::text[])`, [ids]).catch((e) => H.cae(e)); await b.close(); await H.fin(); }
})();
