// Seguridad · S-117 (24 dic) · Al cancelar un viaje, una mesa de noche o un plan de pagos, se cobra lo que la hoja dijo, o menos:
//   1. con la hoja abierta el costo sube: no se cancela, la hoja sigue abierta con lo de ahora y se decide otra vez (es · teléfono, en · computadora).
//   2. sin lo visto, o con menos, no se cancela y nada cambia; con lo visto, sí; si ahora cuesta menos, se cobra lo menor.
//   3. lo que se dijo gratis vuelve entero aunque la retención ya estuviera cobrada.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/cancelar-costo-visto.cjs (con el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { entrarComo, telLibre, sql, tarjeta, negocioSinDueno } = require('../lib/negocio-nuevo.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const B = ENT.B, OUT = ENT.OUT;
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch { /* sigue */ } await new Promise((r) => setTimeout(r, 200)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const num = (l) => `${l}-${9e7 + Math.floor(Math.random() * 9e6)}`, uno = (q) => sql(q).split('\n')[0];

(async () => {
  const br = await chromium.launch(), err = [], VJ = cargarApp('apps/web/lib/viajes.ts'), NO = cargarApp('apps/web/lib/noche-reservas.ts'), AP = cargarApp('apps/web/lib/apartados.ts'), PL = cargarApp('apps/web/lib/planes.ts'), LY = cargarApp('apps/web/lib/layaway.ts');
  const BV = negocioSinDueno('van-express-nyc', 'Costo Viaje').id, BN = negocioSinDueno('la-terraza-night', 'Costo Noche').id, BT = negocioSinDueno('la-terraza-night', 'Costo Plan').id, BH = negocioSinDueno('la-terraza-night', 'Costo Hogar').id;
  for (const b of [BV, BN, BT, BH]) sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ('${b}', 'acct_sim_${b}', 'enabled', true, true, true) on conflict do nothing`);
  const art = (b, x) => uno(`insert into items (business_id, name, price_cents) values ('${b}', '{"es":"${x}","en":"${x}"}'::jsonb, 0) returning id`), SV = art(BV, 'Asiento'), SN = art(BN, 'Mesa'), SH = uno(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status) values ('${BH}', 'svc', '{"es":"Plan casa","en":"Home plan"}', 14900, 'plan', '{"fr":"mes"}', true, 'live') returning id`);
  const RUN = uno(`insert into trip_runs (business_id, city_id, item_id, run_at, seats_total) values ('${BV}', 'hzl', ${SV}, now() + interval '30 hours', 40) returning id`);
  try {
    for (const lang of ['es', 'en']) {
      const es = lang === 'es', T = (a, b) => (es ? a : b), tel = telLibre();
      const c = await br.newContext(es ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 } });
      await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]);
      const p = await c.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', (e) => err.push(e.message)); await entrarComo(p, tel, { nombre: 'Yari', apellido: 'Prueba' });
      const U = uno(`select id from users where phone = '+1${tel}'`), pm = tarjeta(tel); sql(`update users set lang = '${lang}' where id = '${U}'`);
      // El cobro: st, el del libro; en Stripe (el simulador) puede estar ya cobrado sin que el libro lo sepa (adelantado).
      const cobro = (op, b, kind, cts, { st = 'captured', dev = 0, adelantado = false } = {}) => { const pi = `pi_sim_ccv-${op}`, cap = st !== 'held' || adelantado;
        sql(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, refunded_cents, card, capture_method) values ('${pi}', ${cts}, 0, 'acct_sim_${b}', '${cap ? 'succeeded' : 'requires_capture'}', ${cap ? cts : 0}, ${dev}, '${pm}', 'manual');
          insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, refunded_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
          values (${op}, '${U}', '${b}', 'hzl', '${kind}', 'card', '${pi}', ${cts}, ${cts}, ${dev}, 0, '${dev ? 'partially_refunded' : st}', 'visa', '4242', now(), ${st === 'held' ? 'null' : 'now()'}, true);
          update operations set pay_status = '${dev ? 'partially_refunded' : st}' where id = ${op}`); };
      const viaje = (horas, o) => { const x = { num: num('V') };
        x.id = uno(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, details, party_size, subtotal_cents, total_cents, pay_mode, client_key, confirmed_at)
          values ('${x.num}', 'trip', 'hzl', '${BV}', '${U}', 'confirmed', now() + interval '${horas} hours', 120, '${JSON.stringify({ k: 'asiento', run: RUN, svc: { es: 'Hazleton → Nueva York', en: 'Hazleton → New York' }, svcId: SV, adults: 1, kids: 0, inc: [], from: { es: 'Hazleton', en: 'Hazleton' }, to: { es: 'Nueva York', en: 'New York' }, terms: { feePct: 50, cancelH: 24 } })}'::jsonb, 1, 6000, 6000, 'app', gen_random_uuid(), now() - interval '3 hours') returning id`);
        sql(`insert into run_seats (operation_id, run_id, seats) values (${x.id}, ${RUN}, 1)`); cobro(x.id, BV, 'full', 6000, o); return x; };
      const mesa = (cut, o) => { const x = { num: num('N') };
        x.id = uno(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, details, party_size, night_date, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, confirmed_at)
          values ('${x.num}', 'night', 'hzl', '${BN}', '${U}', 'confirmed', now() + interval '2 days', 60, '${JSON.stringify({ k: 'mesa', item: SN, svc: { es: 'Mesa', en: 'Table' }, arrive: 600, occ: null, door_cents: null, list_until: null, cover_cents: 0, after: null, min_cents: 12000, hr: false, edad: 21, hold: 30, sms: true, cut, inc: [] })}'::jsonb, 4, (now() at time zone 'America/New_York')::date + 2, 0, 0, 3000, 'app', gen_random_uuid(), now()) returning id`);
        cobro(x.id, BN, 'deposit', 3000, o); return x; };
      // Un plan con $20 de abono pagados en la tienda: cancelar cuesta el 10 % ($2). `paga` marca otra cuota de $40 ($6).
      const plan = (sinEmpezar = false) => { const x = { num: num('A') };
        x.id = uno(`insert into operations (number, kind, city_id, business_id, user_id, status, subtotal_cents, total_cents, pay_mode, client_key, details, confirmed_at) values ('${x.num}', 'hold', 'hzl', '${BT}', '${U}', 'confirmed', 10000, 10000, 'local', gen_random_uuid(), '{}'::jsonb, now()) returning id`);
        x.plan = uno(`insert into layaway_plans (operation_id, city_id, total_cents, down_pct, down_cents, n_payments, every_days, cancel_pct, terms, accepted_version, status, next_due_at) values (${x.id}, 'hzl', 10000, 20, 2000, 2, 14, 10, '{"es":"x","en":"x"}', 'v', '${sinEmpezar ? 'pending' : 'active'}', now() + interval '14 days') returning id`);
        sql(`insert into layaway_payments (plan_id, seq, due_at, amount_cents, status, paid_at, paid_where) values (${x.plan}, 0, now(), 2000, ${sinEmpezar ? "'due', null, null" : "'waived', now(), 'store'"}), (${x.plan}, 1, now() + interval '14 days', 4000, 'due', null, null), (${x.plan}, 2, now() + interval '28 days', 4000, 'due', null, null)`); return x; };
      const paga = (x) => sql(`update layaway_payments set status = 'waived', paid_at = now(), paid_where = 'store' where plan_id = ${x.plan} and seq = 1`);
      // Un plan del Hogar con la próxima visita en 5 días, sin cobrar todavía; `mes` cobra el mes ($149): esa visita queda pagada.
      const hogar = (vence = 5) => { const x = { num: num('PL') };
        x.id = uno(`insert into operations (number, kind, city_id, business_id, user_id, status, subtotal_cents, total_cents, pay_mode, client_key, details, confirmed_at) values ('${x.num}', 'plan', 'hzl', '${BH}', '${U}', 'confirmed', 14900, 14900, 'app', gen_random_uuid(), '{"svc":"Plan casa","casa":{"dir":"100 W Broad St","tenure":"dueno"}}'::jsonb, now()) returning id`);
        x.sub = uno(`insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, charge_day, first_visit_on, next_visit_on, next_charge_on, payment_method, charges_ok, status)
          values (${x.id}, '${BH}', '${U}', 'hzl', ${SH}, 14900, 1, 2, 540, 1, current_date + 5, current_date + 5, current_date + ${vence}, '${pm}', 0, 'active') returning id`); return x; };
      const mes = (x) => { cobro(x.id, BH, 'plan', 14900); sql(`update plan_subscriptions set charges_ok = 1, next_charge_on = current_date + 33 where id = ${x.sub}`); };
      const est = (x) => uno(`select status from operations where id = ${x.id}`), pago = (x) => uno(`select status || '|' || refunded_cents from payments where operation_id = ${x.id}`), cargoP = (x) => uno(`select fee_kept_cents from layaway_plans where id = ${x.plan}`);

      console.log(`${lang} · 1 · El costo sube con la hoja abierta`);
      const V = viaje(30), N = mesa(100000), P = plan();
      const CASOS = [
        ['viaje', V, T('Cancelar el viaje', 'Cancel the trip'), T('es gratis', 'it is free'), () => sql(`update operations set scheduled_at = now() + interval '20 hours' where id = ${V.id}`), '\\$30', T('se cobra la mitad ($30', 'half is charged ($30'), () => pago(V) === 'partially_refunded|3000'],
        ['noche', N, T('Cancelar la reserva', 'Cancel the booking'), T('es gratis', 'it is free'), () => sql(`update operations set details = details || '{"cut":-100000}' where id = ${N.id}`), '\\$30', T('cancelar ahora cuesta $30 de tu depósito', 'cancelling now costs $30'), () => pago(N) === 'captured|0'],
        ['apartado', P, T('Cancelar el plan', 'Cancel the plan'), T('El cargo es $2', 'The fee is $2'), () => paga(P), '\\$6', T('El cargo es $6', 'The fee is $6'), () => cargoP(P) === '600'],
      ];
      for (const [ruta, x, boton, antes, sube, cuesta, despues, alFinal] of CASOS) {
        await p.goto(`${B}/${ruta}/${x.num}`); await p.getByRole('button', { name: boton, exact: true }).first().click();
        ok(await espera(async () => (await texto(p)).includes(antes)), `${ruta}: la hoja dice «${antes}»`);
        sube(); const si = p.getByRole('button', { name: T('Sí, cancelar', 'Yes, cancel'), exact: true }); await si.click();
        ok(await espera(async () => new RegExp(T(`ancelar ahora cuesta ${cuesta}.*Todavía no se canceló nada`, `ancell?ing now costs ${cuesta}.*Nothing has been cancell?ed yet`)).test(await texto(p))) && est(x) === 'confirmed', `${ruta}: no se cancela y dice lo que cuesta ahora`);
        if (ruta === 'viaje') await p.getByRole('button', { name: boton, exact: true }).first().click(); // el viaje lo dice arriba y la hoja se vuelve a abrir con lo de ahora
        ok(await espera(async () => (await texto(p)).includes(despues)) && await si.isVisible(), `${ruta}: la hoja dice lo de ahora`); await p.screenshot({ path: `${OUT}s117-${ruta}-${lang}.png` });
        await si.click(); ok(await espera(() => est(x) === 'cancelled') && await espera(alFinal), `${ruta}: al decidir otra vez se cancela y cuesta lo que dijo`);
      }

      console.log(`${lang} · 2 · En el servidor`);
      const vj = async (x, v) => { const r = await VJ.viajeCliente(U, x.num, 'cancelar', v), m = !r.ok && /cuesta \$(\d+\.\d\d)/.exec(r.msg.es); return m ? { ...r, cargo: Math.round(Number(m[1]) * 100) } : r; }, // el viaje lo dice en su mensaje
        no = (x, v) => NO.nocheCliente(U, x.num, 'cancelar', v), ap = async (x, v) => { const r = await AP.apartadoCliente(U, x.num, { que: 'cancelar', visto: v }), m = !r.ok && /\$(\d+(?:\.\d\d)?)/.exec(r.msg.es); return m ? { ...r, cargo: Math.round(Number(m[1]) * 100) } : r; };
      const V2 = viaje(20), N2 = mesa(-100000), P2 = plan(), H2 = hogar(); mes(H2);
      for (const [q, x, f, justo] of [['viaje', V2, vj, 3000], ['noche', N2, no, 3000], ['plan', P2, ap, 200]]) {
        for (const v of [undefined, 0, justo - 1, String(justo)]) { const r = await f(x, v); ok(!r.ok && r.cargo === justo && est(x) === 'confirmed', `${q}: con lo visto en ${JSON.stringify(v)} no se cancela y dice ${justo}`); }
        ok((await f(x, justo)).ok && est(x) === 'cancelled' && !(await f(x, justo)).ok, `${q}: con lo visto, sí; el segundo toque no hace nada`);
      }
      ok(pago(V2) === 'partially_refunded|3000' && pago(N2) === 'captured|0' && cargoP(P2) === '200', 'se cobró lo que se dijo');
      const H3 = hogar(0); // vence hoy: se crea justo aquí, antes de que otro barrido pueda cobrarlo
      ok((await PL.planCliente(U, H3.num, 'cancelar')).ok && uno(`select count(*) from payments where operation_id = ${H3.id}`) === '0' && est(H3) === 'cancelled', 'plan del Hogar con el mes por cobrar hoy: se cancela sin cobrarlo');
      // Una visita ya pagada sigue en pie al cancelar: no se pierde. Cae siempre en el mes que se pagó: del 27 al 31, «en 5 días» ya era el mes siguiente, sin pagar, y esa sí se quita (27 dic).
      const cita = (x, dia) => { const n4 = num('C'); sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, subtotal_cents, total_cents, pay_mode, client_key, details, confirmed_at) values ('${n4}', 'appointment', 'hzl', '${BH}', '${U}', 'confirmed', least(now() + interval '${dia} days', (date_trunc('month', now() at time zone 'America/New_York') + interval '1 month' - interval '1 minute') at time zone 'America/New_York'), 120, 0, 0, 'none', gen_random_uuid(), '${JSON.stringify({ rubro: 'hogar', dom: true, plan: x.num, svcId: SH, svc: { es: 'Plan casa', en: 'Home plan' } })}'::jsonb, now())`); return n4; };
      const C2 = cita(H2, 5);
      ok((await PL.planCliente(U, H2.num, 'cancelar')).ok && est(H2) === 'cancelled' && uno(`select status from operations where number = '${C2}'`) === 'confirmed' && pago(H2) === 'captured|0', 'plan del Hogar con su visita pagada: se cancela y la visita sigue en pie');
      // El abono se cobró y el plan no llegó a empezar: no se cancela como un apartado, y el barrido lo empieza.
      const P5 = plan(true); cobro(P5.id, BT, 'deposit', 2000);
      ok(!(await ap(P5, 0)).ok && est(P5) === 'confirmed', 'abono cobrado y plan sin empezar: no se cancela sin devolver');
      sql(`update payments set updated_at = now() - interval '5 minutes' where operation_id = ${P5.id}`); // el barrido espera 2 minutos antes de repararlo
      await LY.repararPlanes(BT); ok(uno(`select status from layaway_plans where id = ${P5.plan}`) === 'active' && (await ap(P5, 200)).ok, 'el barrido lo empieza y entonces se cancela con su regla');
      // Un plan que se terminó de pagar con la hoja abierta no se cancela como un apartado: nada se pierde ni vuelve al estante.
      const P3 = plan(); sql(`update layaway_payments set status = 'waived', paid_at = now(), paid_where = 'store' where plan_id = ${P3.plan} and seq > 0; update layaway_plans set status = 'paid' where id = ${P3.plan}`);
      for (const v of [undefined, 200, 1000]) ok(!(await ap(P3, v)).ok && est(P3) === 'confirmed', `plan pagado entero: no se cancela (${v})`);
      const otra = uno(`select id from users where phone = '+15705550199'`), V9 = viaje(30), N9 = mesa(100000), P9 = plan();
      ok(!(await VJ.viajeCliente(otra, V9.num, 'cancelar', 9e6)).ok && !(await NO.nocheCliente(otra, N9.num, 'cancelar', 9e6)).ok && !(await AP.apartadoCliente(otra, P9.num, { que: 'cancelar', visto: 9e6 })).ok && [V9, N9, P9].every((x) => est(x) === 'confirmed'), 'otra persona no cancela lo que no es suyo');
      const V3 = viaje(30), N3 = mesa(100000), V4 = viaje(20, { dev: 4000 });
      ok((await vj(V3, 3000)).ok && pago(V3) === 'refunded|6000' && (await no(N3, 3000)).ok && pago(N3) === 'refunded|3000', 'se vio un costo y ahora es gratis: vuelve todo');
      ok((await vj(V4, 1999)).cargo === 2000 && (await vj(V4, 2000)).ok && pago(V4) === 'partially_refunded|4000', 'quedaban $20 de $60: cuesta $20, no $30');
      ok((await vj(viaje(20, { st: 'held' }), 0)).cargo === 3000, 'tarde y solo retenido: también se dice antes');

      console.log(`${lang} · 3 · Gratis y ya cobrado sin que el libro lo supiera`);
      const V5 = viaje(30, { st: 'held', adelantado: true }), N5 = mesa(100000, { st: 'held', adelantado: true }), N6 = mesa(-100000, { st: 'held', adelantado: true });
      ok((await vj(V5, 0)).ok && pago(V5) === 'refunded|6000', `el viaje vuelve entero (${pago(V5)})`);
      ok((await no(N5, 0)).ok && pago(N5) === 'refunded|3000', `el depósito de la noche vuelve entero (${pago(N5)})`);
      ok((await no(N6, 0)).ok && pago(N6) === 'refunded|3000', `y también pasada la hora, si se dijo que no costaba (${pago(N6)})`);
      await c.close();
    }
    ok(!err.length, `sin errores en la pantalla${err.length ? `: ${err[0].slice(0, 200)}` : ''}`);
  } finally { await br.close(); }
  console.log(`\n${n} comprobaciones: lo que se vio al cancelar`); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
