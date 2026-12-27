// 23 dic (ED) · Con la lista nueva de Comida encendida, se sigue pidiendo y cobrando igual: un pedido completo por la pantalla, con su impuesto y su cobro, en un restaurante que
// ya vendía (sin permiso que pedir) y en uno que solo hace algo que pide permiso. Al segundo no se le puede pedir lo nuevo hasta que su permiso esté verificado.
// Y en uno que pide permiso y no lo tiene, lo que ya vendía antes de encender se sigue pidiendo y cobrando (regla 6). Negocios y personas propios; al final deja Comida como
// estaba (también la fecha en que empezó cada control, que la pone la base al encender).
const ENT = require('../lib/entorno.cjs'), N = require('../lib/negocio-nuevo.cjs');
const { chromium, devices } = require('playwright');
const sql = N.sql, B = ENT.B, RUN = Date.now().toString(36), A = 'cenc-a-' + RUN, P = 'cenc-p-' + RUN, V = 'cenc-v-' + RUN;
let bien = 0, mal = 0; const ok = (c, t, x) => { c ? bien++ : mal++; console.log(`  ${c ? '✓' : '✗'} ${t}${c || x === undefined ? '' : ' · ' + JSON.stringify(x).slice(0, 400)}`); };
const vis = async (l, ms = 15000) => { try { await l.first().waitFor({ state: 'visible', timeout: ms }); return true; } catch { return false; } };
const ANTES = sql(`select catalog_on from categories where id = 'NEG-FOOD'`) === 't';
const DESDE = sql(`select subcategory_id from subcategory_controls where subcategory_id like 'NEG-FOOD-%' and control_at is null`).split('\n').filter(Boolean);
const enciende = (v) => sql(`update categories set catalog_on = ${v} where id = 'NEG-FOOD'`);
const vuelve = () => { enciende(ANTES); if (ANTES) return; // la fecha del control no se mueve: si esta prueba la puso, se vuelve a poner su fila tal cual
  for (const x of DESDE) sql(`begin; create temp table f on commit drop as select subcategory_id, control, license_need, reason, control_grace_until from subcategory_controls where subcategory_id = '${x}' and control_at is not null; delete from subcategory_controls c using f where c.subcategory_id = f.subcategory_id; insert into subcategory_controls (subcategory_id, control, license_need, reason, control_grace_until) select * from f; commit`);
};
function negocio(id, sub, due) {
  sql(`insert into businesses (id, city_id, category_id, name, status, modules_on, subcategory_ids, owner_user_id) select '${id}', 'hzl', 'NEG-FOOD', 'Comida ${id}', 'active', '{menu,pedidos}', '{${sub}}', id from users where phone like '%${due}'`);
  sql(`insert into business_members (business_id, user_id, kind, status, display_name) select '${id}', id, 'owner', 'active', 'Dueño' from users where phone like '%${due}'`);
  sql(`insert into business_stats_cache (business_id, plan) values ('${id}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
  for (let d = 0; d < 7; d++) sql(`insert into business_hours (business_id, module, weekday, open, ranges) values ('${id}', '', ${d}, true, '[["00:00","00:00"]]')`);
  sql(`insert into delivery_settings (business_id, pickup, pay_card, pay_cash_pickup) values ('${id}', true, true, true) on conflict (business_id) do update set pickup = true, pay_card = true`);
  sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ('${id}', 'acct_sim_${id}', 'enabled', true, true, true)`);
}
const plato = (id, sub) => sql(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, stock_mode, subcategory_id) select '${id}', 'menu', (insert_sec.id), '{"es":"Plato de la casa","en":"House dish"}', 1500, 6, '{pick,dlv}', 'none', '${sub}' from (select id from item_sections where business_id = '${id}' limit 1) insert_sec returning id`).split('\n')[0];
const seccion = (id) => sql(`insert into item_sections (business_id, module, name) values ('${id}', 'menu', '{"es":"Todo","en":"All"}')`);

(async () => {
  const b = await chromium.launch(), err = [];
  try {
    const d = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage(), td = N.telLibre(); await N.entrarComo(d, td, { nombre: 'Dueño' });
    const p = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(), tc = N.telLibre(); await N.entrarComo(p, tc, { nombre: 'Cliente' }); N.tarjeta(tc);
    p.on('pageerror', (e) => err.push(e.message));
    const libre = sql(`select s.id from subcategories s where s.category_id = 'NEG-FOOD' and s.status = 'on' and not exists (select 1 from subcategory_controls k where k.subcategory_id = s.id) order by s.id limit 1`);
    const conP = sql(`select k.subcategory_id from subcategory_controls k join subcategories s on s.id = k.subcategory_id and s.status = 'on' where s.category_id = 'NEG-FOOD' and k.control = 'permiso' and k.license_need = 'alimentos' order by 1 limit 1`);
    for (const [id, sub] of [[A, libre], [P, conP], [V, conP]]) { negocio(id, sub, td); seccion(id); }
    const ia = plato(A, libre), iv = plato(V, conP); sql(`update items set created_at = coalesce((select control_at from subcategory_controls where subcategory_id = '${conP}'), now()) - interval '1 day' where id = ${iv}`); enciende(true); const ip = plato(P, conP);

    const abre = async (biz, it) => { await p.goto(B + '/n/' + biz); await p.evaluate(([x, i]) => { localStorage.setItem('tl-carrito-v1', JSON.stringify({ [x]: { at: Date.now(), lines: [{ id: i, ch: {}, q: 1, nt: '', k: {} }] } })); localStorage.setItem('tl-modo-v1', JSON.stringify({ [x]: 'pickup' })); }, [biz, it]);
      await p.goto(B + `/n/${biz}/pagar`); await p.waitForLoadState('networkidle'); };
    const completo = async (biz, it, que) => {
      await abre(biz, it); const env = p.getByRole('button', { name: /Enviar pedido/ }).filter({ visible: true }).first();
      ok(await vis(env) && await vis(p.getByText(/Impuesto/)), `${que}: se puede pedir y el impuesto sale en el total`);
      await env.click(); await p.waitForURL(/\/pedido\/\d+/, { timeout: 25000 }).catch(() => {});
      const o = sql(`select number || '|' || subtotal_cents || '|' || tax_cents || '|' || total_cents || '|' || id from operations where business_id = '${biz}' order by id desc limit 1`).split('|');
      ok(o.length === 5 && +o[1] === 1500 && +o[2] === 90 && +o[3] >= 1590, `${que}: $15.00 y $0.90 de impuesto (6 %)`, o); if (o.length < 5) return;
      ok(sql(`select status || '|' || amount_cents from payments where operation_id = ${o[4]} order by id desc limit 1`) === `held|${o[3]}`, `${que}: el total queda retenido en la tarjeta`);
      await d.goto(B + `/panel/${biz}/hoy?det=ped:${o[0]}`); /* hasta 1100 px el detalle es una ventana encima de la lista: se acepta en el detalle, que es lo último, y no en la fila tapada */ const hoja = d.getByRole('dialog', { name: 'Detalle' }), enVentana = await vis(hoja, 4000), ac = (enVentana ? hoja : d).getByText('Aceptar', { exact: true }).filter({ visible: true }).last(); // en tableta y computadora el detalle es una ventana sobre la lista, que tiene su propio «Aceptar»
      if (!(await vis(ac))) { ok(false, `${que}: el dueño puede aceptarlo`, (await d.locator('body').innerText()).slice(0, 300)); return; } await ac.click();
      const est = () => sql(`select status || '|' || amount_cents from payments where operation_id = ${o[4]} order by id desc limit 1`);
      for (let i = 0; i < 40 && !est().startsWith('captured'); i++) await new Promise((r) => setTimeout(r, 400));
      ok(est() === `captured|${o[3]}`, `${que}: al aceptar se cobra ese mismo total`, est());
    };
    await completo(A, ia, 'el que ya vendía');
    await completo(V, iv, 'el que pide permiso y no lo tiene, con lo que ya vendía');
    await p.goto(B + '/n/' + P); await p.waitForLoadState('networkidle');
    ok(!(await p.getByText('Plato de la casa').filter({ visible: true }).count()), 'el que pide permiso: sin él, lo nuevo no sale');
    await abre(P, ip); await p.waitForURL((u) => !u.pathname.endsWith('/pagar'), { timeout: 10000 }).catch(() => {}); ok(new URL(p.url()).pathname === `/n/${P}` && !/404|could not be found/i.test(await p.locator('body').innerText()), 'el que pide permiso: con el carrito de antes vuelve a la página del negocio, no a un «no existe»', p.url()); const e2 = p.getByRole('button', { name: /Enviar pedido/ }).filter({ visible: true }).first(); if (await e2.count() && await e2.isEnabled()) { await e2.click(); await p.waitForTimeout(2500); }
    ok(sql(`select count(*) from operations where business_id = '${P}'`) === '0', 'el que pide permiso: ni con el carrito de antes entra un pedido');
    const lic = sql(`insert into licenses (business_id, kind, title, number, issued_by, status, city_id, state, checked_at, expires_on, source) select '${P}', 'comida_preparada', '{}', 'P-${RUN}', 'Oficina de salud de prueba', 'valid', 'hzl', 'PA', clock_timestamp(), current_date + 365, 'panel' returning id`).split('\n')[0];
    sql(`update licenses set verified_at = now(), checked_at = now(), expires_on = (now() + interval '200 days')::date where id = ${lic}`);
    await completo(P, ip, 'el que pide permiso, con él verificado');
    // Lo encendido se ve desde fuera: /api/salud da las claves de las categorías con catálogo encendido, y nada más de ellas. Con Comida apagada, su clave no está.
    const catalogo = async () => { const r = await fetch(B + '/api/salud', { cache: 'no-store' }); return { st: r.status, c: (await r.json()).catalogo }; };
    const s1 = await catalogo(); ok(s1.st === 200 && Array.isArray(s1.c) && s1.c.includes('NEG-FOOD') && s1.c.every((x) => /^NEG-[A-Z]+$/.test(x)), 'la salud dice que Comida está encendida', s1);
    enciende(false); const s2 = await catalogo(); enciende(true); ok(s2.st === 200 && Array.isArray(s2.c) && !s2.c.includes('NEG-FOOD'), 'y deja de decirlo al apagarla', s2);
    ok(err.length === 0, 'sin errores en la página', err);
  } finally {
    vuelve(); for (const id of [A, P, V]) { sql(`update operations set status = 'done' where business_id = '${id}' and status in ('confirmed')`); sql(`update businesses set status = 'closed', modules_on = '{}' where id = '${id}'`); }
    await b.close();
  }
  console.log(`${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch((e) => { enciende(ANTES); console.error(String(e.stack || e).slice(0, 1500)); process.exit(1); });
