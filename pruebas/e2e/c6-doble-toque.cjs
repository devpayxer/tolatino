// 24 dic · Panel › Hoy, los pedidos que esperan: dos toques seguidos en «Aceptar» aceptan SOLO el primero (la lista sube y el segundo caía en el de otra persona); la fila dice qué
// pidió y si dejó una nota; «Rechazar» se confirma dentro del pedido. Teléfono, y capturas en teléfono y computadora.
// Uso: node pruebas/correr.mjs c6-doble-toque · Capturas en <salida>/cap/toque-*.png
const ENT = require('../lib/entorno.cjs');
const path = require('path'), crypto = require('crypto');
const { hidratado } = require('../lib/hidratado.cjs');
const { chromium, devices } = require('playwright');
const F = require('./c6-culpas-base.cjs');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 400)}`}`); } };
const U = ENT.B, CAP = path.join(ENT.S, 'cap', 'toque-');
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
(async () => {
  let br; const err = [];
  try {
    const mk = async (n) => { const tel = await F.telNuevo(); return { tel, id: (await F.q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Toque') returning id::text`, [tel, n])).id }; };
    const duena = await mk('Rosa'), B = await F.negocio('toque', { nombre: 'La Cocina de Rosa' });
    await F.q(`update businesses set owner_user_id = $2 where id = $1`, [B.id, duena.id]);
    await F.q(`insert into business_members (business_id, user_id, display_name, kind, status, panel_access) values ($1, $2, 'Rosa', 'owner', 'active', '{all}')`, [B.id, duena.id]);
    let i = 0;
    const pedir = async (nombre, platos, nota = null) => {
      const u = await mk(nombre), num = String(1e11 + crypto.randomInt(0, 8e11)), sub = 1000 * platos.length;
      const op = (await F.q1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, total_cents, pay_mode, client_key, is_test, customer_note, sent_at, respond_by)
        values ($1, 'order', $2, $3, $4, 'pending', 'sent', 'pickup', $5, 0, $5, 'local', $6, true, $7, now() - make_interval(secs => $8::int), now() + interval '10 minutes') returning id::text`, [num, B.city, B.id, u.id, sub, crypto.randomUUID(), nota, 300 - i++ * 20])).id;
      for (const [q, n] of platos) await F.q(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents) values ($1::bigint, $2::jsonb, $3, $4, $4)`, [op, JSON.stringify({ es: n, en: n }), q, 1000]);
      return { op, num };
    };
    const st = async (x) => (await F.q1(`select status from operations where id = $1::bigint`, [x.op])).status;
    br = await chromium.launch();
    const abre = async (tel, lang) => {
      const c = await br.newContext({ ...(tel ? devices['iPhone 13'] : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 }) });
      await c.addCookies([{ name: 'tl_lang', value: lang, url: U }]);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); await p.goto(`${U}/entrar`);
      await F.q('delete from otp_codes where phone = $1', [duena.tel]); const t = duena.tel.replace(/^\+1/, '');
      const a = await api(p, '/api/cuenta/codigo', { telefono: t }); await api(p, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); return p;
    };
    const fila = (p, x) => p.locator('[role=listitem]', { hasText: `#${x.num}` }).locator('visible=true').first();
    const t = await abre(true, 'es');
    for (const espera of [135, 230, 400]) {
      const A = await pedir('Ana', [[1, 'Arepa']]), C = await pedir('Beto', [[1, 'Flan']]), D = await pedir('Carla', [[1, 'Yuca']]);
      await t.goto(`${U}/panel/${B.id}/hoy`); const b = fila(t, A).getByRole('button', { name: 'Aceptar', exact: true }); await hidratado(b); await b.scrollIntoViewIfNeeded();
      const c = await b.boundingBox(), x = c.x + c.width / 2, y = c.y + c.height / 2;
      await t.mouse.click(x, y); await t.waitForTimeout(espera); await t.mouse.click(x, y);
      await t.getByText('Ana ya lo ve en su pedido.').first().waitFor(); await t.waitForTimeout(700);
      const s = [await st(A), await st(C), await st(D)];
      ok(s.join() === 'confirmed,pending,pending', `dos toques con ${espera} ms: solo se acepta el primero`, s);
      await F.q(`update operations set status = 'done', stage = 'delivered', done_at = now() where id = $1::bigint`, [A.op]).catch(() => undefined);
      await F.q(`update operations set status = 'declined' where id = any ($1::bigint[])`, [[C.op, D.op]]);
    }
    const N = await pedir('Luis', [[2, 'Arepa de queso'], [1, 'Café con leche'], [1, 'Sopa del día'], [1, 'Flan']], 'Soy alérgica al maní'), M = await pedir('Marta', [[1, 'Bandeja paisa']]);
    await t.goto(`${U}/panel/${B.id}/hoy`); await fila(t, N).waitFor();
    const tx = await fila(t, N).innerText(), tm = await fila(t, M).innerText();
    ok(/2 × Arepa de queso, Café con leche, Sopa del día y 1 más/.test(tx) && /TRAE UNA NOTA/.test(tx), 'la fila dice los platos y que trae una nota', tx);
    ok(!/maní/.test(tx) && /Bandeja paisa/.test(tm) && !/TRAE UNA NOTA/.test(tm), 'la nota no se copia en la lista, y sin nota no se dice', tm);
    ok(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'teléfono: nada se sale de la pantalla');
    await fila(t, N).scrollIntoViewIfNeeded(); await t.screenshot({ path: `${CAP}lista-tel.png` });
    await fila(t, N).getByRole('button', { name: 'Rechazar', exact: true }).click();
    await t.getByRole('button', { name: 'Rechazar pedido', exact: true }).waitFor(); await t.waitForTimeout(300);
    ok(await st(N) === 'pending' && await t.getByText('Soy alérgica al maní').first().isVisible(), '«Rechazar» abre el pedido, con su nota, y todavía no rechaza');
    await t.getByRole('button', { name: 'Rechazar pedido', exact: true }).scrollIntoViewIfNeeded(); await t.screenshot({ path: `${CAP}rechazar-tel.png` });
    ok(await t.getByRole('button', { name: 'Rechazar pedido', exact: true }).isDisabled() && (await t.getByText('No hay quien lo entregue', { exact: true }).count()) === 0, 'pide el motivo antes de rechazar, y en uno para recoger no ofrece los de la entrega');
    await t.getByRole('button', { name: 'No, volver', exact: true }).click(); await t.getByRole('button', { name: 'Aceptar', exact: true }).locator('visible=true').first().waitFor();
    ok(await st(N) === 'pending', '«No, volver» lo deja esperando');
    const d = await abre(false, 'en');
    await d.goto(`${U}/panel/${B.id}/hoy`); await fila(d, N).waitFor(); ok(/and 1 more/.test(await fila(d, N).innerText()) && /HAS A NOTE/.test(await fila(d, N).innerText()), 'computadora, en inglés: platos y nota');
    await d.screenshot({ path: `${CAP}lista-comp.png` });
    await fila(d, N).getByRole('button', { name: 'Decline', exact: true }).click(); const si = d.getByRole('button', { name: 'Decline order', exact: true }); await si.waitFor(); await d.waitForTimeout(300); await d.getByRole('button', { name: 'Other reason', exact: true }).click(); ok(await si.isDisabled(), '«Otro» sin texto no deja rechazar');
    await d.getByPlaceholder('E.g. the kitchen lost power').fill('Se fue la luz'); await d.screenshot({ path: `${CAP}rechazar-comp.png` });
    await si.click(); for (let k = 0; k < 40 && await st(N) !== 'declined'; k++) await d.waitForTimeout(150);
    ok(await st(N) === 'declined' && await st(M) === 'pending', 'confirmado: se rechaza ese y solo ese');
    const av = async () => (await F.q1(`select n.body from notifications n join operations o on o.user_id = n.user_id where o.id = $1::bigint and n.tpl = 'ord_no'`, [N.op]))?.body ?? '';
    for (let k = 0; k < 40 && !(await av()); k++) await d.waitForTimeout(150);
    ok(/Motivo: Se fue la luz\. /.test(await av()), 'el cliente recibe el motivo en su aviso', await av());
    await d.goto(`${U}/panel/${B.id}/hoy?det=ped:${N.num}`); await d.getByText('You declined it: Se fue la luz.').first().waitFor(); ok(true, 'el panel guarda por qué lo rechazó');
    const luis = (await F.q1(`select u.phone from users u join operations o on o.user_id = u.id where o.id = $1::bigint`, [N.op])).phone.replace(/^\+1/, ''), l = await (await br.newContext({ ...devices['iPhone 13'] })).newPage();
    await l.goto(`${U}/entrar`); const a = await api(l, '/api/cuenta/codigo', { telefono: luis }); await api(l, '/api/cuenta/verificar', { telefono: luis, codigo: a.codigoPrueba });
    await l.goto(`${U}/pedido/${N.num}`); await l.getByText('La Cocina de Rosa no pudo aceptarlo: Se fue la luz.').first().waitFor(); await l.screenshot({ path: `${CAP}rechazado-cliente-tel.png` }); ok(true, 'el cliente lee el motivo en su pedido');
    ok(!err.length, 'sin errores de JavaScript', err);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e?.stack ?? e); }
  finally { await br?.close(); await F.fin(); }
  console.log(`\n${fallas ? '✗' : '✓'} c6-doble-toque: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
