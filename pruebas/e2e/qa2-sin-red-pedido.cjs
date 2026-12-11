// QA2 · Clase «router.refresh() sin red» FUERA del panel: /pedido/<n> y /reserva/<n> sondean cada 20 s con router.refresh() mientras están en curso;
// sin señal, Next no podía pedir el árbol, caía a una navegación del navegador y la pantalla quedaba EN BLANCO (sin texto, sin aviso). Ahora todo
// refresco pasa por refrescar(router) (lib/nativo/senal.ts), que sin red no hace nada: el seguimiento sigue a la vista. Dos pantallas, teléfono y
// escritorio a la vez.
// Precondición propia (CI 48742983118, parte 7/12): antes usaba el pedido 1129 y la reserva R-9330 de una base local vieja, que en una base recién
// sembrada no existen («con red hay contenido (49)»: la pantalla de «no encontrado»). Ahora siembra los suyos, EN CURSO (los únicos que sondean):
// un pedido aceptado de Sabor Dominicano y una mesa confirmada dentro de 6 días, de dos personas nuevas de esta corrida. Al terminar se cancelan
// (no quedan vivos en el Hoy de las otras pruebas).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B, BIZ = 'sabor-dominicano';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
(async () => {
  const ID = String(Date.now()).slice(-6), KP = require('crypto').randomUUID(), KR = require('crypto').randomUUID();
  const TP = telefonoLibre('5705552'), TR = telefonoLibre('5705552');
  const UP = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${TP}', now(), 'Pia', 'SinRed${ID}', 'hzl', 'es', true) returning id`);
  const UR = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${TR}', now(), 'Rosa', 'SinRed${ID}', 'hzl', 'es', true) returning id`);
  const PED = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, subtotal_cents, tax_cents, total_cents, sent_at, ready_at, client_key, is_test)
    values (nextval('operations_order_seq')::text, 'order', 'hzl', '${BIZ}', '${UP}', 'confirmed', 'preparing', 'pickup', 'local', 650, 39, 689, now() - interval '5 minutes', now() + interval '20 minutes', '${KP}', true) returning number`);
  sql(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct) select o.id, x.id, x.name, 1, x.price_cents, x.price_cents, 6 from operations o, items x where o.client_key = '${KP}' and x.business_id = '${BIZ}' and x.removed_at is null order by x.id limit 1`);
  const EN6 = `((now() at time zone 'America/New_York')::date + 6 + time '18:00') at time zone 'America/New_York'`;
  const RSV = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, party_size, details, pay_mode, respond_by, answered_at, confirmed_at, client_key, is_test)
    values ('R-' || nextval('operations_table_seq'), 'table', 'hzl', '${BIZ}', '${UR}', 'confirmed', ${EN6}, 90, 2, '{"area":"salon","sms":true}'::jsonb, 'none', now(), now(), now(), '${KR}', true) returning number`);
  const casos = [
    [`pedido ${PED} · teléfono`, TP, `/pedido/${PED}`, { width: 390, height: 844 }, `#${PED}`],
    [`reserva ${RSV} · escritorio`, TR, `/reserva/${RSV}`, { width: 1280, height: 800 }, RSV],
  ];
  const b = await chromium.launch();
  try {
    const res = await Promise.all(casos.map(async ([nom, tel, url, vp, debe]) => {
      const c = await b.newContext({ viewport: vp, isMobile: vp.width < 600 }); const p = await c.newPage();
      await p.goto(B + '/entrar'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba });
      await p.goto(B + url); await p.waitForTimeout(1500);
      const tAntes = await p.locator('body').innerText();
      await c.setOffline(true); await p.waitForTimeout(24000); // ESPERA-FIJA: el sondeo de la pantalla es cada 20 s: el reloj de verdad es lo que se prueba
      const tDespues = await p.locator('body').innerText().catch(() => '');
      await c.close();
      return [nom, tAntes, tDespues, debe];
    }));
    for (const [nom, antes, despues, debe] of res) {
      ok(antes.length > 100 && antes.includes(debe), `${nom}: con red hay contenido y es el suyo («${debe}», ${antes.length})`);
      ok(despues.length > 100 && despues.includes(debe), `${nom}: 24 s sin red y la pantalla sigue ahí (${despues.length})`);
    }
  } finally {
    await b.close();
    sql(`update operations set status = 'cancelled', cancelled_at = now(), updated_at = now() where client_key in ('${KP}', '${KR}')`);
  }
  console.log(`\n${n} comprobaciones`);
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
