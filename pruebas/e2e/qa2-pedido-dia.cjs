// QA2 · Panel › Clientes › Pedidos: un pedido entregado hace días decía solo «Entregado 8:19 PM» (sin el día): parecía de hoy, y si la hora era más
// tarde que la de ahora, parecía del futuro. Ahora dice «hace N días · hora» (o «ayer hora»); el de hoy sigue con solo la hora.
// Precondición propia (CI 48742983118, parte 7/12): antes tomaba «el entregado más reciente con 2 o más días» de la base, y en una base recién
// sembrada no hay ninguno (los de la semilla se entregan el día que se siembra): «el pedido # se entregó hace 0 días». Ahora siembra el suyo: un
// pedido de una persona nueva de esta corrida, entregado hace 3 días a las 7:15 PM de Hazleton (es el más nuevo: sale primero en la lista).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B, BIZ = 'sabor-dominicano';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
(async () => {
  const TEL = telefonoLibre('5705552'), ID = String(Date.now()).slice(-6), KEY = require('crypto').randomUUID();
  const U = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${TEL}', now(), 'Dora', 'Dias${ID}', 'hzl', 'es', true) returning id`).split('\n')[0];
  const HACE3 = `((now() at time zone 'America/New_York')::date - 3 + time '19:15') at time zone 'America/New_York'`;
  const NUM = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, subtotal_cents, tax_cents, total_cents, sent_at, done_at, client_key, is_test)
    values (nextval('operations_order_seq')::text, 'order', 'hzl', '${BIZ}', '${U}', 'done', 'picked_up', 'pickup', 'local', 650, 39, 689, ${HACE3} - interval '40 minutes', ${HACE3}, '${KEY}', true) returning number`).split('\n')[0];
  sql(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct) select o.id, x.id, x.name, 1, x.price_cents, x.price_cents, 6 from operations o, items x where o.client_key = '${KEY}' and x.business_id = '${BIZ}' and x.removed_at is null order by x.id limit 1`);
  const dias = Number(sql(`select ((now() at time zone c.timezone)::date - (o.done_at at time zone c.timezone)::date) from operations o join cities c on c.id = o.city_id where o.number = '${NUM}' and o.business_id = '${BIZ}'`));
  ok(/^\d+$/.test(NUM) && dias === 3, `precondición: el pedido #${NUM} (sembrado por la prueba) se entregó hace ${dias} días`);
  const b = await chromium.launch();
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'm'], [{ width: 1280, height: 800 }, 'd']]) {
    const c = await b.newContext({ viewport: vp, isMobile: tag === 'm' }); const p = await c.newPage();
    await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+15705550133'`);
    const a = await api(p, '/api/cuenta/codigo', { telefono: '5705550133' }); await api(p, '/api/cuenta/verificar', { telefono: '5705550133', codigo: a.codigoPrueba });
    await p.goto(B + `/panel/${BIZ}/clientes`); await p.getByText(`Pedido #${NUM}`).first().waitFor();
    const t = (await p.getByText(`Pedido #${NUM}`).first().locator('xpath=..').innerText()).replace(/\n/g, ' ');
    ok(new RegExp(`Entregado hace ${dias} días · \\d{1,2}:\\d{2} [AP]M`).test(t), `${tag} · #${NUM} dice el día: «${t}»`);
    await c.close();
  }
  await b.close();
  console.log(`\n${n} comprobaciones`);
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
