// 24 dic (JW) · El efectivo al entregar con el equipo del negocio: la pantalla separa lo del negocio y la propina; menos dinero sale primero de la propina; el corte, Ganancias y el
// servidor dicen lo mismo.
// Uso: node pruebas/correr.mjs c6-efectivo
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright');
const crypto = require('crypto');
const F = require('./c6-culpas-base.cjs');
const OUT = ENT.S + '/cap/', B = ENT.B, BIZ = 'sabor-dominicano';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d)}`}`); } };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const toca = (p, n) => p.getByRole('button', { name: n }).first().click();
(async () => {
  let br, drv;
  const antes = await F.q1(`select who, proof, delivery from delivery_settings where business_id = $1`, [BIZ]);
  try {
    await F.q(`update delivery_settings set who = 'team', proof = false, delivery = true where business_id = $1`, [BIZ]);
    const tel = await F.telNuevo(), cli = (await F.q1(`insert into users (phone, first_name, last_name) values ($1, 'Rosa', 'Prueba') returning id::text`, [await F.telNuevo()])).id;
    br = await chromium.launch();
    const j = await (await br.newContext({ ...devices['iPhone 13'] })).newPage(), err = []; j.on('pageerror', (e) => err.push(e.message));
    await entrar(j, tel.replace(/^\+1/, ''));
    const u = (await F.q1(`update users set first_name = 'Pedro', last_name = 'Reparte' where phone = $1 returning id::text`, [tel])).id;
    drv = (await F.q1(`insert into delivery_drivers (business_id, city_id, user_id, display_name, phone, status, kind) select b.id, b.city_id, $2::uuid, 'Pedro Efectivo', $3, 'active', 'fixed' from businesses b where b.id = $1 returning id::text`, [BIZ, u, tel])).id;
    const nuevo = async () => {
      const n = String(1e11 + crypto.randomInt(0, 8e11));
      await F.q(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, tip_cents, total_cents, pay_mode, client_key, is_test, confirmed_at, driver_id, details)
        select $1, 'order', b.city_id, b.id, $3::uuid, 'confirmed', 'on_the_way', 'delivery', 2000, 0, 300, 2300, 'entrega', $4, true, now(), $5::bigint, '{"to":{"street":"112 W Oak St","zip":"18201"}}'::jsonb from businesses b where b.id = $2`, [n, BIZ, cli, crypto.randomUUID(), drv]);
      return n;
    };
    const abrir = async (n) => {
      await j.goto(B + '/repartidor?p=' + n); await toca(j, 'Llegué'); await j.getByRole('button', { name: /^Cobrar \$23$/ }).first().waitFor();
      await toca(j, /^Cobrar \$23$/); await j.getByText('ENTREGA AL NEGOCIO', { exact: true }).first().waitFor();
    };
    const dice = async (k) => (await j.getByText(k, { exact: true }).first().locator('xpath=..').innerText()).replace(/\s+/g, ' ');
    const op = (n) => F.q1(`select status, cash_collected_cents as dado, (select note->>'es' from operation_events e where e.operation_id = o.id and e.kind = 'delivered' limit 1) as nota from operations o where number = $1`, [n]);
    const entregar = async (n, boton) => { await toca(j, boton); await j.getByText(/Entregado\. Gracias/).first().waitFor(); return op(n); };
    const caja = j.getByLabel(/CUÁNTO TE QUEDASTE/).first();

    let n = await nuevo(); await abrir(n);
    ok(/\$20$/.test(await dice('ENTREGA AL NEGOCIO')) && /\$3$/.test(await dice('TU PROPINA')), 'de $23 con $3 de propina: al negocio $20 y su propina $3', [await dice('ENTREGA AL NEGOCIO'), await dice('TU PROPINA')]);
    await j.getByText('ENTREGA AL NEGOCIO', { exact: true }).first().scrollIntoViewIfNeeded(); await j.screenshot({ path: OUT + 'efectivo-1-justo-tel.png' });
    let r = await entregar(n, /^Cobré \$23 · Entregado$/);
    ok(r.status === 'done' && r.dado === 2300 && /al negocio \$20 · propina \$3$/.test(r.nota), 'entregado con el total', r);

    n = await nuevo(); await abrir(n); await toca(j, 'Me dieron otra cantidad'); await caja.fill('21.50');
    await j.getByRole('button', { name: /^Cobré \$21\.50 · Entregado$/ }).first().waitFor();
    ok(/\$20$/.test(await dice('ENTREGA AL NEGOCIO')) && /\$1\.50$/.test(await dice('TU PROPINA')), 'dieron $21.50: el negocio recibe completo y falta de la propina');
    await caja.scrollIntoViewIfNeeded(); await j.screenshot({ path: OUT + 'efectivo-2-menos-tel.png' });
    r = await entregar(n, /^Cobré \$21\.50 · Entregado$/); ok(r.dado === 2150 && /propina \$1\.50$/.test(r.nota), 'queda lo que dieron, no el total', r);

    n = await nuevo(); await abrir(n); await toca(j, 'Me dieron otra cantidad'); await caja.fill('18'); await j.getByText(/Le faltan \$2 al negocio/).first().waitFor();
    await j.getByText('Le avisamos al cliente que llegaste.').first().waitFor({ state: 'hidden' }); await caja.scrollIntoViewIfNeeded(); await j.screenshot({ path: OUT + 'efectivo-3-falta-tel.png' });
    r = await entregar(n, /^Cobré \$18 · Entregado$/); ok(r.dado === 1800 && /al negocio \$18 \(faltaron \$2\) · propina \$0$/.test(r.nota), 'dieron $18: todo es del negocio y le faltan $2', r);
    { const falto = n, av = await F.q1(`select count(*)::int as n from notifications where tpl = 'biz_dlv_falta' and ref_id = $1 and body like '%$2%'`, [falto]).catch((e) => ({ e: e.message }));
      ok(av?.n > 0, 'al negocio le llega el aviso con el pedido y lo que faltó', av);
      await j.goto(B + '/repartidor?p=' + falto); await j.getByText('Cobrados $18 en efectivo').first().waitFor(); ok(true, 'el detalle del repartidor dice lo que le dieron, no el total');
      const d = await (await br.newContext({ ...devices['iPhone 13'] })).newPage(); await entrar(d, '5705550133'); await d.goto(B + `/panel/${BIZ}/hoy?det=ped:${falto}`);
      await d.getByText(/cobró \$18 en efectivo · al negocio \$18 \(faltaron \$2\)/).first().waitFor(); ok(true, 'el historial del pedido en el panel dice que faltaron $2'); await d.context().close(); }

    n = await nuevo(); await abrir(n); await toca(j, 'Me dieron otra cantidad'); await caja.fill('900');
    ok(await j.getByText('Escribe cuánto te dieron', { exact: true }).first().isVisible(), 'un monto imposible no deja entregar');
    await caja.fill('25'); r = await entregar(n, /^Cobré \$25 · Entregado$/);
    ok(r.dado === 2500 && /al negocio \$20 · propina \$5$/.test(r.nota), 'dieron $25, «quédate con el cambio»: $5 de propina', r);

    // El corte: 20 + 20 + 18 + 20 = 78 para el negocio; propinas 3 + 1.50 + 0 + 5 = 9.50; al negocio le faltaron 2.
    await j.goto(B + '/repartidor'); await j.getByText('para el negocio, sin tu propina').first().waitFor();
    const ini = await j.locator('body').innerText(); ok(/\$9\.50/.test(ini) && /\$78/.test(ini), 'su Inicio: $9.50 de propinas y $78 para el negocio');
    await j.goto(B + '/repartidor?t=ganancias'); await j.getByText(/propinas \$9\.50/).first().waitFor(); ok(true, 'Ganancias cuenta la misma propina');
    for (const [cual, ctx] of [['esc', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }], ['tel', { ...devices['iPhone 13'] }]]) {
      const d = await (await br.newContext(ctx)).newPage(); d.on('pageerror', (e) => err.push(e.message));
      await F.q('delete from otp_codes where phone = $1', ['+15705550133']); await entrar(d, '5705550133'); await d.goto(B + `/panel/${BIZ}/entrega`);
      const t = d.getByText(/EFECTIVO DE HOY/).first(); await t.waitFor(); await t.scrollIntoViewIfNeeded(); const txt = await d.locator('body').innerText();
      ok(/Pedro Efectivo/.test(txt) && /sus propinas, \$9\.50, ya las tiene/.test(txt) && /\$78/.test(txt) && /FALTARON \$2/.test(txt), `el corte del negocio (${cual}): $78, propinas aparte y lo que faltó`);
      await d.screenshot({ path: OUT + `efectivo-5-corte-${cual}.png` });
    }
    ok(!err.length, 'sin errores de página', err);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e?.stack ?? e); }
  finally {
    if (drv) await F.q(`update delivery_drivers set status = 'removed', removed_at = now() where id = $1::bigint`, [drv]).catch(() => undefined);
    if (antes) await F.q(`update delivery_settings set who = $2, proof = $3, delivery = $4 where business_id = $1`, [BIZ, antes.who, antes.proof, antes.delivery]).catch(() => undefined);
    if (br) await br.close();
    await F.fin();
  }
  console.log(`\n${fallas ? '✗' : '✓'} c6-efectivo: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
