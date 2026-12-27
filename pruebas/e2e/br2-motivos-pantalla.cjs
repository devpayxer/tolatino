// 23 dic (Br-2) · En el navegador, teléfono y computadora, ES y EN: el negocio de Bienes Raíces rechaza y cancela con uno de los dos motivos (sin dónde escribir); «Ya se rentó» saca la propiedad;
// la persona lee lo que le toca y puede pedir otra hora. Con su negocio, su dueño y sus visitas. Uso: node pruebas/e2e/br2-motivos-pantalla.cjs (con la app servida). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/alt-fin.cjs › ok)
const A = require('../lib/alt-fin.cjs');
const ENT = require('../lib/entorno.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const { detalleOPagina } = require('../lib/detalle.cjs');
const { chromium } = require('playwright');
const { q1, db, ok } = A, B = ENT.B, OUT = ENT.S + '/cap/';
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const telDe = async (u) => (await q1(`select phone from users where id = $1`, [u])).phone;
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); if (!a.codigoPrueba) throw new Error('no llegó el código: ' + JSON.stringify(a)); const r = await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); if (r.error) throw new Error(JSON.stringify(r)); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 300)); } return false; };
const texto = async (l) => (await l.innerText()).replace(/\s+/g, ' ');
(async () => {
  const br = await chromium.launch();
  try {
    const NEG = await A.negocio('br2p', 'NEG-INMUEBLE', 'Prueba Br2 pantalla'), due = await A.usuario('Dueño Br2'), cli = await A.usuario('Cliente Br2');
    await db.query(`update users set phone_verified_at = now() where id = any($1::uuid[])`, [[due, cli]]);
    await db.query(`update businesses set owner_user_id = $2 where id = $1`, [NEG, due]);
    await db.query(`insert into business_members (business_id, user_id, kind, display_name, status) select $1, $2, 'owner', 'Dueño Br2', 'active' where not exists (select 1 from business_members where business_id = $1 and user_id = $2)`, [NEG, due]);
    const casa = async (n) => { const it = (await q1(`insert into items (business_id, name, price_cents, sell, status, module, svc_kind, svc_attrs) values ($1, jsonb_build_object('es', $2::text, 'en', $2::text), 90000, true, 'live', 'svc', 'renta', '{"visit_pattern":[{"on":true,"days":[1,3],"t":600}]}') returning id::text`, [NEG, n])).id;
      await db.query(`insert into property_listings (item_id, business_id, city_id, kind, rent_cents, addr_line, zip, status) values ($1::bigint, $2, 'hzl', 'apto', 90000, '742 Calle Prueba', '18201', 'available')`, [it, NEG]); return it; };
    const visita = async (it, n, status) => {
      const g = (await q1(`insert into class_groups (business_id, city_id, item_id, label, starts_on, seats_total, seats_booked, status, purpose) values ($1, 'hzl', $2::bigint, '{"es":"Hora","en":"Time"}'::jsonb, current_date + 5, 1, 1, 'open', 'visita') returning id::text`, [NEG, it])).id, num = A.num('D');
      await db.query(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, respond_by) values ($1, 'visit', 'hzl', $2, $3, $4, now() + interval '5 days', $5::jsonb, 0, 0, 'none', gen_random_uuid(), true, case when $4 = 'pending' then now() + interval '4 hours' end)`,
        [num, NEG, cli, status, JSON.stringify({ what: 'visita', rubro: 'inm', dia: (await q1(`select ((now() at time zone 'America/New_York')::date + 5)::text as d`)).d, min: 600, item_id: it, item: { es: n, en: n }, group_id: g, rent_cents: 90000 })]); return num; };
    const st = async (n) => { const o = await q1(`select status as s, details->>'rechazo' as r, details->>'motivoNeg' as t from operations where number = $1`, [n]); return `${o.s}:${o.r}:${o.t ?? ''}`; };
    let sDue, sCli;
    for (const [n, vp] of [['tel', { width: 390, height: 844 }], ['pc', { width: 1360, height: 900 }]]) {
      console.log(n);
      const cx = await br.newContext({ viewport: vp, locale: 'es-US', storageState: sDue }), p = await cx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(String(e)));
      if (!sDue) { await entrar(p, await telDe(due)); sDue = await cx.storageState(); }
      const c1 = await casa(`Casa ${n} uno`), c2 = await casa(`Casa ${n} dos`);
      const V1 = await visita(c1, `Casa ${n} uno`, 'pending'), V2 = await visita(c2, `Casa ${n} dos`, 'pending'), V3 = await visita(c1, `Casa ${n} uno`, 'confirmed');
      const abrir = async (v) => { await p.goto(`${B}/panel/${NEG}/hoy?det=vis:${v}`); const d = detalleOPagina(p); await d.getByRole('button', { name: /^(No se puede|Cancelar)/ }).first().waitFor(); return d; };
      let d = await abrir(V1);
      await (await hidratado(d.getByRole('button', { name: 'No se puede' }).first())).click();
      await d.getByText('¿POR QUÉ NO?').first().waitFor();
      ok(/Ya se rentó/.test(await texto(d)) && /No puedo ese día/.test(await texto(d)) && /rentada para todos/.test(await texto(d)), 'pide el motivo y dice qué pasa con cada uno');
      ok(await d.locator('textarea:visible').count() === 0, 'sin dónde escribir');
      ok(await st(V1) === 'pending:null:', 'y todavía no contestó nada');
      await p.screenshot({ path: `${OUT}br2m-porque-${n}.png`, fullPage: true });
      await d.getByText('No puedo ese día').first().click();
      ok(await espera(async () => await st(V1) === 'declined:dia:'), '«No puedo ese día»: rechazada con su motivo');
      d = await abrir(V2); await (await hidratado(d.getByRole('button', { name: 'No se puede' }).first())).click(); await d.getByText('Ya se rentó').first().click();
      ok(await espera(async () => await st(V2) === 'cancelled:rentada:') && (await q1(`select status as s from property_listings where item_id = $1::bigint`, [c2])).s === 'rented', '«Ya se rentó»: la propiedad queda rentada para todos');
      d = await abrir(V3); await (await hidratado(d.getByRole('button', { name: /^Cancelar/ }).first())).click(); await d.getByText('¿POR QUÉ NO?').first().waitFor();
      ok(await d.locator('textarea:visible').count() === 0, 'cancelar una confirmada tampoco deja escribir');
      await p.screenshot({ path: `${OUT}br2m-cancelar-${n}.png`, fullPage: true });
      await d.getByText('No puedo ese día').first().click();
      ok(await espera(async () => await st(V3) === 'cancelled:dia:'), 'y queda cancelada');
      ok(!errs.length, 'sin errores en la página: ' + errs.join(' | ')); await cx.close();
      const cy = await br.newContext({ viewport: vp, locale: 'es-US', storageState: sCli }), q = await cy.newPage();
      if (!sCli) { await entrar(q, await telDe(cli)); sCli = await cy.storageState(); }
      await q.goto(`${B}/vis/${V3}`); await q.getByText('No podía ese día').first().waitFor();
      ok(/Pedir otra hora/.test(await texto(q.locator('body'))), 'la persona lee el motivo y puede pedir otra hora'); await q.screenshot({ path: `${OUT}br2m-cliente-${n}.png`, fullPage: true });
      await q.goto(`${B}/vis/${V2}`); await q.getByText('Ya se rentó').first().waitFor(); ok(/No es culpa tuya/.test(await texto(q.locator('body'))), 'y si se rentó, que no es culpa suya');
      if (n === 'tel') { // en inglés
        const e = await br.newContext({ viewport: vp, locale: 'en-US', storageState: sDue }); await e.addCookies([{ name: 'tl_lang', value: 'en', url: B }]); const w = await e.newPage();
        const VE = await visita(c1, 'Casa EN', 'pending'); await w.goto(`${B}/panel/${NEG}/hoy?det=vis:${VE}`); const x = detalleOPagina(w);
        const bt = x.getByRole('button', { name: /^(Cannot|No se puede)$/ }).first(); await bt.waitFor(); ok(await espera(() => bt.evaluate((el) => Object.keys(el).some((k) => k.startsWith('__reactProps'))).catch(() => false)), 'en inglés, la página ya responde'); /* React puede cambiar el botón mientras conecta: se mira el que está */ await (await hidratado(bt)).click(); await w.waitForTimeout(500);
        ok(/WHY NOT\?/.test(await texto(x)) && /already rented/.test(await texto(x)) && /fair housing law/.test(await texto(x)), 'en inglés, igual'); await e.close();
      }
      await cy.close();
    }
  } catch (e) { A.fallo(e); }
  await br.close(); await A.cerrar('br2-motivos-pantalla');
})();
