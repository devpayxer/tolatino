// 24 dic · Seguridad · S-130 · Un cobro que la pasarela ya no deja hacer no se reintenta sin fin ni tapa a los demás del negocio: el equipo lo sabe una vez, y lo que sí se puede cobrar se cobra.
//   En cada barrido que reintenta (lo aprobado de una cita, el mercado, el layaway y el depósito de una renta): 21 retenciones muertas, más viejas que una buena. También: un «no» que sí puede
//   cambiar se sigue intentando; la que vence sin cobrarse deja la alerta abierta; lo que hay que soltar se suelta. Servidor real contra la base, con la pasarela contestando lo que se le pide.
const { negocioSinDueno, sql, telLibre } = require('../lib/negocio-nuevo.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
let n = 0, fallas = 0; const ok = (x, m) => { n++; if (!x) fallas++; console.log(`  ${x ? '✓' : '✗'} ${m}`); };
const RUN = String(Date.now()).slice(-7);
(async () => {
  const GP = cargarApp('apps/web/lib/pagos/pasarela.ts'), G = GP.pasarela, PAS = { 'apps/web/lib/pagos/pasarela.ts': GP }, toques = new Map(), dice = new Map();
  G.cobrar = async (pi) => { toques.set(pi, (toques.get(pi) ?? 0) + 1); const c = dice.get(pi); return c ? { ok: false, codigo: c } : { ok: true }; };
  G.liberar = async (pi) => { toques.set('suelta ' + pi, 1); return { ok: true }; };
  const EST = cargarApp('apps/web/lib/estimados.ts', PAS), MER = cargarApp('apps/web/lib/mercado.ts', PAS), LAY = cargarApp('apps/web/lib/layaway.ts', PAS), REN = cargarApp('apps/web/lib/rentas.ts', PAS), DIN = cargarApp('apps/web/lib/dinero-alertas.ts');
  const uno = (q) => sql(q).split('\n')[0], U = uno(`insert into users (phone, first_name, phone_verified_at) values ('+1${telLibre()}', 'Ana', now()) returning id`);
  const negocio = (nom) => { const id = negocioSinDueno('hermanos-diaz-multiservicios', nom).id; sql(`insert into stripe_accounts (business_id, stripe_account_id, charges_enabled) values ('${id}', 'acct_sim_${id}', true) on conflict (business_id) do nothing`); return id; };
  let k = 0;
  const oper = (B, kind, letra, extra = {}) => { const num = `${letra}-7${RUN}${String(++k).padStart(3, '0')}`, c = { status: "'done'", details: "'{}'::jsonb", ...extra };
    return { num, op: uno(`insert into operations (number, kind, city_id, business_id, user_id, subtotal_cents, total_cents, pay_mode, client_key, is_test, ${Object.keys(c).join(', ')}) values ('${num}', '${kind}', 'hzl', '${B}', '${U}', 3000, 3000, 'app', gen_random_uuid(), true, ${Object.values(c).join(', ')}) returning id`) }; };
  // horas: hace cuánto se retuvo (las muertas, antes que la buena).
  const cobro = (B, x, kind, horas, codigo, col = {}) => { const pi = `pi_fake_s130_${RUN}_${x.op}_${kind}`, c = { capture_target_cents: 'null', seq: '1', ...col }; if (codigo) dice.set(pi, codigo);
    return { ...x, pi, id: uno(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, ${Object.keys(c).join(', ')}) values (${x.op}, '${U}', '${B}', 'hzl', '${kind}', 'card', '${pi}', 3000, 3000, 0, 'held', 'visa', '4242', now() - interval '${horas} hours', ${Object.values(c).join(', ')}) returning id`) }; };
  const estado = (p) => sql(`select status || '|' || coalesce(failure_code, '') from payments where id = ${p.id}`), alertas = (L) => sql(`select count(*) from money_alerts where kind = 'hold_stuck' and subject_id in (${L.map((p) => `'cobrar:${p.id}'`).join(', ')})`), cerradas = (p) => sql(`select count(*) from money_alert_notes n join money_alerts a on a.id = n.alert_id where a.kind = 'hold_stuck' and a.subject_id = 'cobrar:${p.id}'`);

  const CASOS = [
    ['lo aprobado de una cita', (B) => EST.repararEstimados(B), (B, h, c) => cobro(B, oper(B, 'appointment', 'C', { scheduled_at: "now() - interval '3 days'", details: `'{"rubro":"hogar","k":"visita"}'::jsonb`, status_detail: "'done'" }), 'estimate', h, c, { capture_target_cents: '3000' })],
    ['un pedido del mercado', (B) => MER.repararMercado(B), (B, h, c) => { const x = oper(B, 'market_order', 'M', { mode: "'pickup'", scheduled_at: 'now()', details: `'{"est_cents":3000}'::jsonb` }); sql(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values (${x.op}, '{"es":"Artículo","en":"Item"}', 1, 3000, 3000, 0, '[]')`); return cobro(B, x, 'full', h, c); }],
    ['un pago del layaway', (B) => LAY.repararPlanes(B), (B, h, c) => { const x = oper(B, 'hold', 'A', { status: "'confirmed'" }), pl = uno(`insert into layaway_plans (operation_id, city_id, total_cents, down_pct, down_cents, n_payments, every_days, cancel_pct, terms, accepted_version, status) values (${x.op}, 'hzl', 9000, 20, 3000, 2, 14, 10, '{}', 'v1', 'active') returning id`);
      sql(`insert into layaway_payments (plan_id, seq, amount_cents, due_at, status) values (${pl}, 1, 3000, now(), 'due'), (${pl}, 2, 3000, now() + interval '14 days', 'due')`); return cobro(B, x, 'balance', h, c); }],
    ['el depósito de una renta', (B) => REN.barrerRentas({ negocio: B }), (B, h, c, it) => { const x = oper(B, 'rental', 'T'); sql(`insert into rentals (operation_id, business_id, user_id, city_id, item_id, item_name, price_cents, deposit_cents, days, rent_cents, pick_on, due_on, expires_at, payment_method, status, out_at, back_at, late_days, late_cents) values (${x.op}, '${B}', '${U}', 'hzl', ${it}, '{"es":"Taladro","en":"Drill"}', 2500, 3000, 1, 2500, current_date - 3, current_date - 2, now(), 'pm_sim_visa_4242', 'back', now() - interval '3 days', now(), 1, 3000)`); return cobro(B, x, 'security', h, c); }],
  ];
  const negocios = [];
  try {
    for (const [que, barre, crea] of CASOS) {
      console.log(que);
      const B = negocio('Freno ' + que.slice(0, 14)); negocios.push(B);
      const it = uno(`insert into items (business_id, module, name, price_cents, deposit_cents, stock_mode, stock_left, sell, status) values ('${B}', 'renta', '{"es":"Taladro","en":"Drill"}', 2500, 3000, 'qty', 50, true, 'live') returning id`);
      const muertas = [...Array(21)].map((_, i) => crea(B, 100 - i, i % 2 ? 'canceled' : 'charge_expired_for_capture', it)), buena = crea(B, 2, null, it), quiza = crea(B, 1, 'api_error', it);
      for (let i = 0; i < 6; i++) await barre(B);
      const t = muertas.map((p) => toques.get(p.pi) ?? 0);
      // La renta cancelada no se queda retenida: se suelta, se avisa a los dos y su caso le llega al equipo por la cola de rentas, en vez de por una alerta de dinero.
      const renta = que === CASOS.at(-1)[0], sueltas = renta ? muertas.filter((_, i) => i % 2) : [], conAlerta = muertas.filter((p) => !sueltas.includes(p));
      ok(t.every((x) => x === 1) && alertas(conAlerta) === String(conAlerta.length) && alertas(sueltas.concat({ id: 0 })) === '0', `21 que ya no se dejan cobrar: un intento cada una en seis barridos (${Math.min(...t)} a ${Math.max(...t)}) y una alerta (${alertas(muertas)}${renta ? ', las demás con su caso' : ''})`);
      if (renta) { const casos = sql(`select count(*) from rentals r join queue_items q on q.queue = 'renta' and q.subject_kind = 'rental' and q.subject_id = r.id::text and q.status = 'open' where r.hold_lost_at is not null and r.settle_cents is null and r.operation_id in (${sueltas.map((p) => p.op).join(', ')})`);
        ok(sueltas.length === 10 && sueltas.every((p) => estado(p).startsWith('released|')) && casos === '10', `las canceladas, sueltas y cada una con su caso abierto para el equipo (${casos})`); }
      ok(estado(buena) === 'captured|' && toques.get(buena.pi) === 1, `la buena, más nueva que las 21, se cobra una vez (${estado(buena)})`);
      ok(toques.get(quiza.pi) >= 2 && estado(quiza) === 'held|api_error' && alertas([quiza]) === '0', 'un «no» que puede cambiar se sigue intentando, sin alerta');
      dice.delete(quiza.pi); await barre(B); ok(estado(quiza) === 'captured|', 'y cuando la pasarela contesta que sí, queda cobrada');
      // Sin su alerta anotada, se vuelve a intentar: nunca queda retenida en silencio.
      // Lo de una cita ya hecha se suelta solo con su alerta anotada: sin ella sigue retenido, como aquí.
      if (que === CASOS[0][0]) sql(`update payments set status = 'held' where id = ${muertas[0].id}`);
      sql(`set session_replication_role = replica; delete from money_alerts where kind = 'hold_stuck' and subject_id = 'cobrar:${muertas[0].id}'`); await barre(B); await barre(B);
      // La cuota del layaway ya está suelta (se puede pagar de otra forma): se repone su alerta sin volver a llamar a la pasarela.
      const cuota = que === CASOS[2][0];
      ok(toques.get(muertas[0].pi) === (cuota ? 1 : 2) && alertas([muertas[0]]) === '1', cuota ? 'si la alerta no quedó anotada, el barrido la repone sin volver a cobrar' : 'si la alerta no quedó anotada, se intenta otra vez y se anota');
      if (cuota) ok(muertas.every((p) => estado(p) === `released|${dice.get(p.pi)}` && toques.get('suelta ' + p.pi) === 1), 'cada cuota que no se dejó cobrar queda suelta, para pagarla con otra tarjeta o en la tienda');
      // La alerta no se cierra sola porque la cuota quedó suelta: sigue abierta mientras se deba, y se cierra cuando se paga o el plan ya no va.
      if (cuota) { const [a, b, c] = muertas, pasa = async () => { await DIN.cerrarAlertasResueltas(); await DIN.cerrarAlertasResueltas(); }; await pasa(); const antes = [a, b, c].map(cerradas).join();
        sql(`update layaway_payments set status = 'paid', paid_at = now(), paid_where = 'store' where seq = 1 and plan_id = (select id from layaway_plans where operation_id = ${a.op})`); sql(`update layaway_plans set status = 'cancelled' where operation_id = ${b.op}`); await pasa();
        ok(antes === '0,0,0' && [a, b, c].map(cerradas).join() === '1,1,0', `la alerta sigue abierta mientras la cuota se deba, y se cierra al pagarla o al cancelar el plan (${antes} → ${[a, b, c].map(cerradas).join()})`); }
      if (que === CASOS[0][0]) {
        const [a, b] = muertas; sql(`update payments set status = 'released' where id = ${a.id}`); sql(`update payments set status = 'captured' where id = ${b.id}`); await DIN.cerrarAlertasResueltas(); await DIN.cerrarAlertasResueltas();
        ok(cerradas(a) === '0' && cerradas(b) === '1', 'la que vence sin cobrarse deja su alerta abierta para el equipo; la que se cobró se cierra sola');
        const c = crea(B, 200, null, it); sql(`update payments set capture_target_cents = 0, failure_code = 'canceled' where id = ${c.id}`); sql(`insert into money_alerts (kind, subject_id, business_id, amount_cents, detail) values ('hold_stuck', 'cobrar:${c.id}', '${B}', 0, '{"es":"x","en":"x"}')`); await barre(B);
        ok(estado(c).startsWith('released|') && !toques.get(c.pi), 'la que no tiene nada que cobrar se suelta igual');
        // Dos retenciones de la misma cita: la muerta no se vuelve a tocar cuando se reintenta la otra.
        const d = crea(B, 50, 'canceled', it), e = cobro(B, { num: d.num, op: d.op }, 'extra', 49, 'api_error', { capture_target_cents: '1000' }); await barre(B); await barre(B); await barre(B);
        ok(toques.get(d.pi) === 1 && toques.get(e.pi) === 3, `la otra retención de la cita se reintenta sola (${toques.get(d.pi)} y ${toques.get(e.pi)})`);
      }
    }
  } catch (e) { fallas++; console.log('  ✗ ' + (e?.stack ?? e)); }
  finally { for (const B of negocios) { sql(`update payments set status = 'released' where business_id = '${B}' and status = 'held'`); sql(`update businesses set status = 'closed' where id = '${B}'`); } }
  console.log(`${n} comprobaciones, ${fallas} fallas`); process.exit(fallas ? 1 : 0);
})();
