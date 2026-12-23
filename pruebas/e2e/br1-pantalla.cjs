// 23 dic (Br-1; docs/diseno/plan/bienes-raices-completa.md, D1 a D4 y D9) · En el navegador: «Buscar casa» por grupos (cada precio con su «al mes», «por hora» o «por fecha») y Super Admin ›
// Catálogo › Cuota de una casa (qué falta, qué venció, poner un dato con su fuente, los datos mal escritos no entran y queda en la auditoría). Teléfono y computadora, ES y EN.
const ENT = require('../lib/entorno.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B, OUT = ENT.S + '/cap/', NEG = 'rentas-hazleton-latino';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone like '%${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const texto = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
const tocar = async (l) => (await hidratado(l.first())).click();
const FUENTE = 'Prueba br1 pantalla';
const limpiar = () => sql(`delete from mortgage_references where source = '${FUENTE}'; delete from home_cost_references where source = '${FUENTE}';
  update items set removed_at = now(), sell = false where business_id = '${NEG}' and name->>'es' like 'Prueba br1p%' and removed_at is null;`);
(async () => {
  limpiar();
  const br = await chromium.launch();
  try {
    console.log('1 · Buscar casa');
    for (const [k, c] of [['cocina', 2500], ['salon', 50000]]) sql(`with i as (insert into items (business_id, module, name, price_cents, svc_kind, sort) values ('${NEG}', 'svc', '{"es":"Prueba br1p ${k}","en":"Test br1p ${k}"}', ${c}, 'renta', 99) returning id)
      insert into property_listings (item_id, business_id, city_id, kind, rent_cents, addr_public) select i.id, b.id, b.city_id, '${k}', ${c}, false from i, businesses b where b.id = '${NEG}'`);
    for (const [n, vp] of [['tel', { width: 390, height: 844 }], ['pc', { width: 1360, height: 900 }]]) {
      const cx = await br.newContext({ viewport: vp, locale: 'es-US' }), p = await cx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(String(e)));
      await p.goto(B + '/buscar/inventario?t=casa'); await p.locator('[data-pantalla="APP-BUSCAR-INVENTARIO"]').waitFor();
      let t = await texto(p);
      ok(!/br1p/.test(t) && /\/mes/.test(t) && !/\/hora|\/fecha/.test(t), `${n}: Vivienda solo trae lo que se paga al mes`);
      await p.screenshot({ path: `${OUT}br1-buscar-${n}.png` });
      await tocar(p.getByRole('button', { name: 'Cocinas por hora' })); await p.waitForURL(/g=cocina/); await p.getByText('Prueba br1p cocina').first().waitFor();
      t = await texto(p); ok(/\$25\/hora/.test(t) && !/\$25\/mes/.test(t), `${n}: la cocina de $25 dice por hora, nunca «$25/mes»`);
      ok(!(await p.getByRole('button', { name: '2+ rec.' }).count()), `${n}: en cocinas no se piden recámaras`);
      await p.screenshot({ path: `${OUT}br1-buscar-cocina-${n}.png` });
      await tocar(p.getByRole('button', { name: 'Venta', exact: true })); await p.waitForURL((u) => /modo=venta/.test(u.search) && !/g=/.test(u.search));
      ok(!(await p.getByRole('button', { name: 'Cocinas por hora' }).count()), `${n}: en venta no hay cocinas por hora`);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${n}: nada se sale de lado`);
      ok(!errs.length, `${n}: sin errores (${errs.join(' · ').slice(0, 200)})`); await cx.close();
    }

    console.log('2 · Super Admin › Cuota de una casa');
    for (const [n, vp] of [['tel', { width: 390, height: 844 }], ['pc', { width: 1360, height: 900 }]]) {
      const cx = await br.newContext({ viewport: vp, locale: 'es-US' }), p = await cx.newPage(); await entrar(p, '5705550199');
      await p.goto(B + '/admin/catalogo?tab=cuota'); await p.getByText('IMPUESTO Y SEGURO POR ESTADO').first().waitFor();
      ok(/Multifamiliar Sin tasa: sale sin cuota/.test(await texto(p)), `${n}: dice qué préstamo no tiene tasa`);
      await p.screenshot({ path: `${OUT}br1-admin-cuota-${n}.png`, fullPage: true });
      if (n === 'pc') {
        const filas = () => Number(sql(`select count(*) from mortgage_references where source = '${FUENTE}'`));
        const poner = async (tasa) => { await p.goto(B + '/admin/catalogo?tab=cuota'); await tocar(p.getByText('Multifamiliar', { exact: true })); await p.getByText('TASA AL AÑO (%)').first().waitFor();
          const c = p.locator('input:visible'), v = [tasa, '30', '0.6', null, FUENTE]; for (let i = 0; i < v.length; i++) if (v[i] != null) await c.nth((await c.count()) - 6 + i).fill(v[i]);
          await p.screenshot({ path: `${OUT}br1-admin-cuota-form.png`, fullPage: true });
          await tocar(p.getByRole('button', { name: 'Guardar', exact: true })); await p.locator('textarea:visible').first().fill('Prueba de pantalla'); await tocar(p.getByRole('button', { name: 'Guardar', exact: true })); };
        await poner('99'); await p.getByText('La tasa va de 0.5 a 30 %.').first().waitFor(); ok(filas() === 0, 'una tasa imposible no entra');
        await poner('7.85'); await p.getByText('Guardado. Manda desde ahora.').first().waitFor();
        ok(sql(`select rate_bp || ':' || months || ':' || mi_bp || ':' || (expires_on - as_of) from mortgage_references where source = '${FUENTE}'`) === '785:360:60:30', 'la tasa queda con su plazo, su seguro y 30 días de vida');
        ok(Number(sql(`select count(*) from audit_entries where action = 'catalogo.cuota.tasa' and reason = 'Prueba de pantalla' and at > now() - interval '5 minutes'`)) === 1, 'y queda una vez en la auditoría');
        await p.goto(B + '/admin/catalogo?tab=cuota'); await p.getByText(/7\.85 % a 30 años/).first().waitFor(); ok(true, 'la lista ya enseña la nueva');
      }
      await cx.close();
    }
    const cx = await br.newContext({ viewport: { width: 1360, height: 900 }, locale: 'en-US' }), p = await cx.newPage(); await cx.addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
    await p.goto(B + '/buscar/inventario?t=casa&g=salon'); await p.locator('[data-pantalla="APP-BUSCAR-INVENTARIO"]').waitFor(); ok(/Halls by the date/.test(await texto(p)) && !/Vivienda|Salones/.test(await texto(p)), 'en inglés, los grupos salen en inglés'); await cx.close();
    console.log('OK br1-pantalla');
  } finally { limpiar(); await br.close(); }
})().catch((e) => { console.error(e.stack ?? e); process.exit(1); });
