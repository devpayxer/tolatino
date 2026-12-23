// 23 dic (CAT-2 y CAT-5) · El negocio cancela la cita mientras el cliente tiene abierta su confirmación de cancelar: al aceptar, la pantalla del cliente se pone al día
// sola (deja de decir «confirmada») y el aviso queda a la vista, sin recargar. Y «Pediste cambiarla a…» dice el día con su mes, en español e inglés.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/cita-ya-cambio.cjs (con el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { entrarComo, telLibre, sql } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, BIZ = 'barberia-el-primo';
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch { /* sigue */ } await new Promise((r) => setTimeout(r, 200)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');

(async () => {
  const br = await chromium.launch(), err = []; const ops = [];
  try {
    for (const lang of ['es', 'en']) {
      const tel = telLibre(), c = await br.newContext({ viewport: { width: 1280, height: 700 } }); await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]);
      const p = await c.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', (e) => err.push(e.message)); await entrarComo(p, tel, { nombre: 'Yari', apellido: 'Prueba' });
      // Una cita confirmada, sin depósito, dentro de 5 días.
      const num = 'C-' + (900000 + Math.floor(Math.random() * 90000)); ops.push(num);
      sql(`insert into operations (number, kind, business_id, user_id, city_id, status, scheduled_at, duration_min, member_id, subtotal_cents, total_cents, deposit_cents, service_fee_cents, small_order_fee_cents, pay_mode, client_key, details, sent_at, answered_at)
        select '${num}', 'appointment', b.id, u.id, b.city_id, 'confirmed', date_trunc('day', now()) + interval '5 days 17 hours', 30, (select id from business_members where business_id = b.id and kind = 'owner'), 2200, 2200, 0, 0, 0, 'local', gen_random_uuid(),
          jsonb_build_object('svc', i.name, 'svcId', i.id::text, 'para', 'me'), now(), now() from businesses b join users u on u.phone = '+1${tel}' join items i on i.business_id = b.id and i.module = 'svc' and i.name->>'es' = 'Fade' where b.id = '${BIZ}'`);
      const dia = sql(`select to_char((scheduled_at + interval '1 day') at time zone c.timezone, 'FMDD') || '|' || extract(month from (scheduled_at + interval '1 day') at time zone c.timezone)::int from operations o join cities c on c.id = o.city_id where number = '${num}'`).split('|');
      sql(`insert into change_proposals (operation_id, kind, proposed, side, respond_by) select o.id, 'time', jsonb_build_object('ymd', to_char((o.scheduled_at + interval '1 day') at time zone c.timezone, 'YYYY-MM-DD'), 'm', 900, 'member', o.member_id::text), 'customer', now() + interval '1 day'
        from operations o join cities c on c.id = o.city_id where o.number = '${num}'`);
      await p.goto(`${B}/cita/${num}`); const mes = (lang === 'es' ? 'ene feb mar abr may jun jul ago sep oct nov dic' : 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec').split(' ')[Number(dia[1]) - 1];
      ok(await espera(async () => new RegExp(lang === 'es' ? `cambiarla a \\S+ ${dia[0]} ${mes}` : `move it to [A-Z]\\w+, ${mes} ${dia[0]}\\b`).test(await texto(p))), `${lang}: el cambio pedido dice su día y su mes`);
      const X = lang === 'es' ? { ok: 'Cita confirmada', cx: 'Cancelar cita', si: 'Sí, cancelar' } : { ok: 'Booking confirmed', cx: 'Cancel booking', si: 'Yes, cancel' };
      ok((await texto(p)).includes(X.ok), `${lang}: la cita está confirmada`);
      await p.getByText(X.cx, { exact: true }).last().click(); await p.getByText(X.si, { exact: true }).last().waitFor();
      sql(`update change_proposals set status = 'expired' where operation_id = (select id from operations where number = '${num}'); update operations set status = 'cancelled', cancelled_by = 'business', cancelled_at = now() where number = '${num}'`); // el negocio gana
      await p.getByText(X.si, { exact: true }).last().click(); const A = p.getByRole('alert').first(); await A.waitFor();
      ok(await espera(async () => !(await texto(p)).includes(X.ok)), `${lang}: sin recargar, deja de decir «${X.ok}»`);
      ok(await espera(async () => { const b = await A.boundingBox(); return b && b.y >= 0 && b.y + b.height <= 700; }), `${lang}: el aviso queda a la vista`);
      await c.close();
    }
    ok(!err.length, `sin errores en la pantalla${err.length ? `: ${err[0].slice(0, 200)}` : ''}`);
  } finally { for (const x of ops) sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = coalesce(cancelled_at, now()) where number = '${x}' and status <> 'cancelled'`); await br.close(); }
  console.log(`\n${n} comprobaciones: la cita que ya cambió`);
})().catch((e) => { console.error(e); process.exit(1); });
