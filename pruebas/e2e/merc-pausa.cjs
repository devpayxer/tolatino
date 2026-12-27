// 23 dic (A-2) · Mercados respeta lo que el mercado puso en su panel: «Pausar pedidos», «Cerrar por hoy» y «Mucho trabajo» (lib/mercado.ts › paroMercado y franjas).
// Negocio y persona propios. Pantalla vieja (abierta antes de la pausa): el servidor no lo deja entrar ni retiene nada. Pantalla nueva: lo dice y no deja enviar.
const ENT = require('../lib/entorno.cjs'), N = require('../lib/negocio-nuevo.cjs');
const { chromium, devices } = require('playwright');
const sql = N.sql, B = ENT.B, M = 'mpausa-' + Date.now().toString(36);
let bien = 0, mal = 0; const ok = (c, t) => { c ? bien++ : mal++; console.log(`  ${c ? '✓' : '✗'} ${t}`); };
const vis = async (l, ms = 15000) => { try { await l.first().waitFor({ state: 'visible', timeout: ms }); return true; } catch { return false; } };
const pedidos = () => +sql(`select count(*) from operations where business_id = '${M}'`);
const quita = () => { sql(`update menu_settings set pause_until = null, pause_kind = null, busy_min = 0 where business_id = '${M}'`); sql(`update businesses set closed_on = null where id = '${M}'`); };
const pausa = () => sql(`update menu_settings set pause_until = now() + interval '2 hours', pause_kind = '60' where business_id = '${M}'`);
const cierra = () => sql(`update businesses b set closed_on = (now() at time zone c.timezone)::date from cities c where c.id = b.city_id and b.id = '${M}'`);

(async () => {
  sql(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ('${M}', 'hzl', 'NEG-MERC', 'Mercado Pausa', 'active', '{pedidos}')`);
  sql(`insert into business_stats_cache (business_id, plan) values ('${M}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
  for (let d = 0; d < 7; d++) sql(`insert into business_hours (business_id, module, weekday, open, ranges) values ('${M}', '', ${d}, true, '[["00:00","00:00"]]')`);
  sql(`insert into delivery_settings (business_id, pickup) values ('${M}', true) on conflict (business_id) do update set pickup = true`);
  sql(`insert into retail_settings (business_id) values ('${M}') on conflict do nothing`); sql(`insert into menu_settings (business_id) values ('${M}') on conflict do nothing`);
  const sec = sql(`insert into item_sections (business_id, module, name) values ('${M}', 'shop', '{"es":"Todo","en":"All"}') returning id`).split('\n')[0];
  const it = sql(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, stock_mode, shop_kind) values ('${M}', 'shop', ${sec}, '{"es":"Prueba","en":"Test"}', 1000, 6, '{pick,dlv}', 'none', 'unid') returning id`).split('\n')[0];
  const b = await chromium.launch(), err = [];
  try {
    const p = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(); p.on('pageerror', (e) => err.push(e.message));
    await N.entrarComo(p, N.telLibre(), { nombre: 'Pausa' });
    const caja = p.locator('[data-screen-label="Pedido del mercado · cuándo"]'), enviar = p.getByRole('button', { name: 'Enviar pedido' }).filter({ visible: true }).first();
    const abre = async () => { await p.goto(B + '/n/' + M); await p.evaluate(([m, i]) => localStorage.setItem('tl-mercado', JSON.stringify({ biz: m, lines: [{ item: i, q: 1 }] })), [M, it]);
      await p.goto(B + `/n/${M}/mercado`); await vis(caja); };
    const elige = async () => { if (!(await caja.getByRole('radio').count())) await caja.getByRole('button', { name: 'Mañana', exact: true }).click(); await caja.locator('[role="radio"]:not([disabled])').first().click(); };
    const horas = async () => { await caja.getByRole('button', { name: 'Mañana', exact: true }).click(); await caja.getByRole('button', { name: 'Hoy', exact: true }).click(); return caja.getByRole('radio').count(); };

    for (const [que, pon, dice] of [['en pausa', pausa, /Pedidos en línea en pausa/], ['cerrado hoy', cierra, /Cerrado hoy/]]) {
      quita(); await abre(); await elige(); pon();
      const antes = pedidos(); await enviar.click();
      ok(await vis(p.getByText(dice)) && pedidos() === antes, `${que}: con la pantalla abierta de antes, el servidor lo dice y no entra ningún pedido`);
      await abre();
      ok(await vis(caja.getByText(dice)) && (await caja.getByRole('radio').count()) === 0 && (await caja.getByRole('button').count()) === 0, `${que}: la pantalla nueva lo dice y no ofrece horas`);
      ok(await enviar.isDisabled(), `${que}: no se puede enviar`);
      if (que === 'en pausa') await p.screenshot({ path: ENT.SALIDA ? ENT.SALIDA + '/merc-pausa-m.png' : '/dev/null' }).catch(() => {});
    }
    // «Mucho trabajo»: con +30 min la primera hora de hoy se corre una franja (30 min). Tarde en la noche ya no quedan horas de hoy y no se puede comparar.
    quita(); await abre(); const a = await horas(), h0 = a ? await caja.getByRole('radio').first().innerText() : null;
    if (a > 1) { sql(`update menu_settings set busy_min = 30 where business_id = '${M}'`); await abre(); await horas();
      ok((await caja.getByRole('radio').first().innerText()) !== h0, `mucho trabajo (+30 min): la primera hora de hoy ya no es ${h0}`); }
    else ok(true, 'mucho trabajo: no quedan horas de hoy (casi medianoche); se comprueba en otra corrida');
    quita(); await abre(); await elige(); const n = pedidos(); await enviar.click(); await p.waitForURL(/\/mercado\/M-\d+/, { timeout: 20000 }).catch(() => {});
    ok(pedidos() === n + 1, 'sin pausa y sin cerrar, el pedido entra como siempre');
    ok(err.length === 0, 'sin errores en la página' + (err.length ? ': ' + err[0].slice(0, 200) : ''));
  } finally { sql(`update operations set status = 'cancelled' where business_id = '${M}' and status in ('pending','confirmed')`); sql(`update businesses set status = 'suspended', modules_on = '{}' where id = '${M}'`); await b.close(); }
  console.log(`${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(String(e.stack || e).slice(0, 1200)); process.exit(1); });
