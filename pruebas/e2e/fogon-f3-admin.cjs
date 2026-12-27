// F-3 (LG) · El Fogón en el Super Admin, en el navegador: se ve y se cancela una venta con pedidos (cada persona recibe todo), se pausa en un negocio con motivo y se cambia quién le paga el impuesto al estado.
// Escribe ✓ o ✗ por comprobación (pruebas/fogon/comun.cjs).
// Datos propios; el dato del impuesto vuelve a como estaba con otra regla. Uso: node pruebas/e2e/fogon-f3-admin.cjs
const ENT = require('../lib/entorno.cjs'), NN = require('../lib/negocio-nuevo.cjs'), X = require('../fogon/comun.cjs')();
const { chromium, devices } = require('playwright'); const { ok, db, q1, L } = X, B = ENT.B, OUT = ENT.S + '/cap/';
X.correr(async () => {
  const F = L('fogon'), N = await X.negocio({ nombre: `Cocina de Prueba ${X.RUN}` }), V = await X.venta(N.id, { Pan: { hay: 9 } }), U = await X.persona('Uno'), W = await X.persona('Dos'), nums = [];
  for (const u of [U, W]) { const a = await F.apartarFogon(u, { venta: V.v, hora: V.h[1], lineas: [{ p: V.p.Pan, q: 1 }] }), p = await X.pagar(F, u, a.apartado); if (!p.ok) throw new Error(p.msg.es); nums.push(p.numero); }
  const T = { adm: NN.telLibre(), sop: NN.telLibre() }; for (const [k, rol] of [['adm', 'admin'], ['sop', 'lectura']]) { const id = (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), 'Equipo', 'Fogon', 'hzl', 'es', true) returning id::text`, ['+1' + T[k]])).id;
    await db.query(`insert into staff_members (user_id, role, status) values ($1::uuid, $2, 'active')`, [id, rol]); await db.query(`insert into staff_mfa_pruebas (phone, note) values ($1, 'fogon-f3-admin') on conflict do nothing`, ['+1' + T[k]]); }
  const antes = (await q1(`select impuesto_lo_paga('PA', now()) as q`)).q, b = await chromium.launch(), err = [];
  const vis = async (l) => { for (let i = 0; i < 60; i++) { for (let k = 0; k < await l.count(); k++) if (await l.nth(k).isVisible()) return l.nth(k); await new Promise((r) => setTimeout(r, 250)); } return null; };
  const clic = async (l) => { const x = await vis(l); if (!x) throw new Error('no se ve: ' + l); await x.click(); };
  const mk = async (o, tel) => { const p = await (await b.newContext(o)).newPage(); await NN.entrarComo(p, tel); p.on('pageerror', (e) => err.push(e.message)); return p; };
  try {
    const d = await mk({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, T.adm), m = await mk({ ...devices['iPhone 13'], defaultBrowserType: undefined }, T.adm), url = `${B}/admin/negocios/${N.id}?tab=vende`;
    await d.goto(url); ok(await vis(d.getByText('FOGONES · 1')) && await vis(d.getByText(/2 de 9 vendidas/)), 'sus ventas salen con lo vendido'); await d.screenshot({ path: `${OUT}f3-admin-d.png`, fullPage: true });
    await m.goto(url); ok(await vis(m.getByText('FOGONES · 1')), 'en el teléfono también'); await (await vis(m.getByText('FOGONES · 1'))).scrollIntoViewIfNeeded(); await m.screenshot({ path: `${OUT}f3-admin-m.png` });
    const fila = (p, t) => p.locator('div').filter({ hasText: t }).filter({ has: p.getByRole('button') }).last();
    await clic(fila(d, 'Ventas con día, cantidad y cierre').getByRole('button', { name: 'Pausar', exact: true })); await (await vis(d.getByRole('textbox'))).fill('Revisamos una queja'); await clic(d.getByRole('button', { name: /^(Confirmar|Pausar)/ }).last());
    ok(await vis(d.getByText(/Pausado por To’Latino: Revisamos una queja/)) && (await F.puedeVender(db, N.id)).ok === false, 'pausado con motivo: no vende');
    await clic(fila(d, /2 de 9 vendidas/).getByRole('button', { name: 'Cancelar', exact: true })); ok(await vis(d.getByText(/devuelven 2 pedidos completos/)), 'antes de cancelar dice cuántos se devuelven'); await d.screenshot({ path: `${OUT}f3-admin-cancelar-d.png` });
    await clic(d.getByRole('button', { name: 'El negocio no puede hacerlo' })); await clic(d.getByRole('button', { name: 'Cancelar la venta', exact: true })); ok(await vis(d.getByText(/Se devolvieron 2 pedidos completos/)), 'cancela la venta');
    const r = await q1(`select count(*)::int as n from operations o join payments p on p.operation_id = o.id where o.number = any($1) and o.status = 'cancelled' and p.refunded_cents = p.amount_cents`, [nums]); ok(r.n === 2, `cada pedido, devuelto entero (${r.n} de 2)`);
    await d.goto(`${B}/admin/planes?tab=tax`); const nuevo = antes === 'plataforma' ? 'El negocio' : 'To’Latino'; ok(await vis(d.getByText('QUIÉN LE PAGA AL ESTADO')), 'Impuestos dice quién le paga al estado');
    await clic(fila(d, /Fogón · /).getByRole('button', { name: 'Cambiar', exact: true })); await clic(d.getByRole('button', { name: nuevo, exact: true })); await (await vis(d.getByRole('textbox'))).fill('Prueba automática'); await clic(d.getByRole('button', { name: 'Cambiar', exact: true }).last());
    ok(await vis(d.getByText(/Vale para lo que se venda desde ahora\./)) && (await q1(`select impuesto_lo_paga('PA', now()) as q`)).q !== antes, 'se cambia con motivo'); await d.screenshot({ path: `${OUT}f3-admin-impuesto-d.png` });
    const s = await mk({ viewport: { width: 1440, height: 900 } }, T.sop); await s.goto(url); await s.waitForTimeout(2500); ok(await s.getByRole('button', { name: 'Cancelar', exact: true }).count() === 0, 'quien solo mira no cancela ventas');
    ok(err.length === 0, `sin errores en la página ${err.slice(0, 2).join(' | ')}`);
  } finally { await b.close(); if ((await q1(`select impuesto_lo_paga('PA', now()) as q`)).q !== antes) await db.query(`insert into tax_remitters (state, quien, reason) values ('PA', $1, 'La prueba lo deja como estaba')`, [antes]); await db.query(`update businesses set status = 'suspended' where id = $1`, [N.id]); }
});
