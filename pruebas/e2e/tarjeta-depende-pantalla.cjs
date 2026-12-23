// 23 dic (POR-2) · Mi cuenta › Pagos › «Quitar» una tarjeta que todavía paga algo: la hoja dice qué, con su enlace, y «Usar otra tarjeta» la cambia y la quita; lo que solo
// puede esperar lo dice y no ofrece nada que no va a pasar. Teléfono en español y computadora en inglés. Lo del servidor, fila por fila: pruebas/e2e/tarjeta-depende.cjs.
// Uso: node pruebas/e2e/tarjeta-depende-pantalla.cjs (con la app servida; CAP_TARJETA=<carpeta> guarda las capturas).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B, CAP = process.env.CAP_TARJETA;
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const uno = (q) => sql(q).split('\n')[0];
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0, mal = 0; const ok = (c, m) => { n++; if (!c) mal++; console.log(c ? '  ✓' : '  ✗', m); };
const ve = (p, t, ms = 12000) => p.getByText(t).first().waitFor({ timeout: ms }).then(() => true, () => false);
(async () => {
  const b = await chromium.launch(), run = String(Date.now()).slice(-7), NEG = `tdp-${run}`;
  const duena = uno(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${telefonoLibre('5705553')}', now(), 'Dora', 'Renta', 'hzl', 'es', true) returning id`);
  sql(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ('${NEG}', 'hzl', 'NEG-HOGAR', 'Herramientas Dora', 'active', '{svc}');
       insert into business_members (business_id, user_id, kind, status, display_name) values ('${NEG}', '${duena}', 'owner', 'active', 'Dora')`);
  const it = uno(`insert into items (business_id, module, name, price_cents, deposit_cents, stock_mode, stock_left, sell, status) values ('${NEG}', 'renta', '{"es":"Taladro","en":"Drill"}', 2500, 5000, 'qty', 9, true, 'live') returning id`);
  try {
    let k = 0;
    for (const [nom, vp, en] of [['teléfono', { width: 390, height: 844 }, false], ['computadora', { width: 1360, height: 900 }, true]]) {
      const tel = telefonoLibre('5705554'), u = uno(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${tel}', now(), 'Clara', 'Tarjeta', 'hzl', '${en ? 'en' : 'es'}', true) returning id`);
      const A = `pm_sim_visa_4242_${run}${++k}`, C2 = `pm_sim_mc_4444_${run}${++k}`, X = `pm_sim_visa_1881_${run}${++k}`;
      sql([[A, 'visa', '4242', true], [C2, 'mc', '4444', false], [X, 'visa', '1881', false]].map(([pm, m, l, d]) => `insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ('${u}', '${pm}', '${m}', '${l}', '12/30', ${d}, true, 'active')`).join(';\n'));
      const renta = (pm) => { const num = `TD-${run}${++k}`, op = uno(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test) values ('${num}', 'rental', 'hzl', '${NEG}', '${u}', 'confirmed', '{}', 5000, 5000, 5000, 'app', gen_random_uuid(), true) returning id`);
        const id = uno(`insert into rentals (operation_id, business_id, user_id, city_id, item_id, item_name, price_cents, deposit_cents, days, rent_cents, pick_on, due_on, expires_at, payment_method, status)
          values (${op}, '${NEG}', '${u}', 'hzl', ${it}, '{"es":"Taladro","en":"Drill"}', 2500, 5000, 2, 5000, current_date + 1, current_date + 3, now() + interval '3 days', '${pm}', 'held') returning id`); return { id, op, num }; };
      const r = renta(A), pi = `pi_sim_tdp_${run}${++k}`;
      sql(`insert into payment_actions (pi, base_idem, idem, user_id, kind, amount_cents, pm, expires_at) values ('${pi}', '${pi}', '${pi}', '${u}', 'en_sesion', 1500, '${X}', now() + interval '30 minutes')`);
      const st = (pm) => sql(`select status from payment_methods where stripe_pm_id = '${pm}'`);
      const c = await b.newContext({ viewport: vp, isMobile: vp.width < 500, deviceScaleFactor: 2 }), p = await c.newPage(); await entrar(p, tel);
      if (en) await c.addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
      const foto = async (x) => { if (CAP) { await p.waitForTimeout(350); await p.screenshot({ path: `${CAP}/${x}-${en ? 'pc-en' : 'tel-es'}.png` }); } };
      const quitar = (l4) => p.locator('div').filter({ has: p.getByText(new RegExp(`·· ${l4}$`)) }).filter({ has: p.getByRole('button', { name: en ? 'Remove' : 'Quitar', exact: true }) }).last().getByRole('button', { name: en ? 'Remove' : 'Quitar', exact: true }).click();
      await p.goto(`${B}/cuenta/pagos`, { waitUntil: 'networkidle' });

      await quitar('1881'); ok(await ve(p, en ? /cannot be removed yet/ : /todavía no se puede quitar/), `${nom} · lo que está en curso: dice que todavía no se puede`);
      ok(!(await p.getByRole('button', { name: en ? 'Use another card' : 'Usar otra tarjeta', exact: true }).count()), `${nom} · y no ofrece cambiarla`); await foto('espera');
      await p.getByRole('button', { name: en ? 'Got it' : 'Entendido', exact: true }).click(); ok(st(X) === 'active', `${nom} · la tarjeta sigue guardada`);

      await quitar('4242'); ok(await ve(p, en ? /still pays for this/ : /todavía paga esto/), `${nom} · la hoja dice que todavía paga algo`);
      ok(await ve(p, en ? /Rental · Drill/ : /Renta · Taladro/), `${nom} · y qué es, por su nombre`); await foto('depende'); ok(st(A) === 'active', `${nom} · no se quitó`);
      await p.getByRole('button', { name: en ? 'Use another card' : 'Usar otra tarjeta', exact: true }).click();
      const hoja = p.getByRole('dialog', { name: en ? 'Payment method' : 'Método de pago' }); await hoja.waitFor({ timeout: 9000 }).catch(() => undefined);
      ok((await hoja.getByText(/4444/).count()) > 0 && !(await hoja.getByRole('button', { name: /4242/ }).count()), `${nom} · elige entre las otras, no la que quita`); await foto('usar-otra');
      await hoja.getByText(/4444/).first().click(); await hoja.getByRole('button', { name: en ? /^Use .*4444/ : /^Usar .*4444/ }).last().click();
      ok(await ve(p, en ? /everything uses the other card/ : /todo va con la otra tarjeta/), `${nom} · dice que quedó cambiada`); await foto('listo');
      ok(sql(`select payment_method from rentals where id = ${r.id}`) === C2 && st(A) === 'removed' && st(C2) === 'active', `${nom} · la renta va con la otra y la primera se quitó`);

      const r2 = renta(C2); sql(`update payment_methods set status = 'removed' where stripe_pm_id = '${C2}'`); await p.goto(`${B}/renta/${r2.num}`, { waitUntil: 'networkidle' });
      ok(await ve(p, en ? /No card: choose one/ : /Sin tarjeta: elige una/) && !(await p.getByText(/·· 4444/).count()), `${nom} · una renta sin su tarjeta lo dice y no la nombra`); await foto('renta-sin-tarjeta');
      await c.close();
    }
  } finally { sql(`update rentals set status = 'cancelled' where business_id = '${NEG}' and status = 'held'; update operations set status = 'cancelled', cancelled_at = now() where business_id = '${NEG}' and status = 'confirmed'; update businesses set status = 'closed' where id = '${NEG}'`); await b.close(); }
  console.log(mal ? `✗ ${mal} de ${n} mal` : `✓ ${n} comprobaciones`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
