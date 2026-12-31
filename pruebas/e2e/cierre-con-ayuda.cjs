// 23 dic (fallos de Hogar y Auto, D-3 y R9) · Una visita «Lista» con una Ayuda, con el barrido y las acciones reales del cliente, sin servidor. En cada caso se mira lo cobrado y lo devuelto:
//   1. Abierta o en revisión: no se cierra.   2. Contestada (sí, no u otra propuesta): primero el aviso, una vez aunque pasen dos barridos; 48 horas después se cierra y se cobra lo aprobado.
//   3. Si el negocio vuelve a contestar, el plazo empieza otra vez.   4. La propuesta aceptada antes de cerrar, después (tarjeta, en persona, ya pagado en persona) y a la vez que el cierre: el
//   cliente termina pagando lo mismo.   5. Pedir la revisión para el cierre.   6. Lo atascado: hace un mes, con aviso; más de 60 días, al equipo y sin cobrar nada.   7. Los textos y «Desde».
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
let checks = 0, fallas = 0;
const ok = (c, m) => { checks++; if (!c) fallas++; console.log(`  ${c ? '✓' : '✗'} ${m}`); };
const igual = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a) === JSON.stringify(b) ? m : `${m} → ${JSON.stringify(a)} y se esperaba ${JSON.stringify(b)}`);
(async () => {
  const P = panelAcciones(), { db, q1 } = P, citas = [], negocios = [];
  const S = P.accion('lib/citas-salidas'), CF = P.accion('lib/citas-flujo'), C = P.accion('lib/citas'), Y = P.accion('app/(app)/cita/[num]/ayuda/acciones'), T = cargarApp('apps/web/lib/plazo-txt.ts');
  // Una visita Lista hace 3 días: $50 de depósito cobrados y $200 aprobados, con $150 retenidos en la tarjeta (o, con persona, para pagar en persona).
  async function visita(n, cli, rubro, o = {}) {
    const x = await q1(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
      values ('C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', $1, $2, $3, 'confirmed', 'ready', now() - make_interval(days => $4), 60, $5::jsonb, 8900, 8900, 5000, 'app', now() - interval '90 days', now() - interval '90 days', gen_random_uuid(), true) returning id::text, number as num`,
      [n.id, cli, n.miembro, o.dias ?? 3, JSON.stringify({ rubro, k: 'visita', svc: { es: 'Servicio CA', en: 'Service CA' }, ...(rubro === 'auto' ? { dom: true, w: 'dom', veh: { t: '2016 honda CR-V', size: 's' } } : { casa: { dir: '112 W Oak St, 18201', tenure: 'dueno' }, win: 0 }) })]);
    await db.query(`insert into operation_events (operation_id, kind, actor, at) values ($1::bigint, 'ready', 'member', now() - make_interval(days => $2))`, [x.id, o.dias ?? 3]);
    const e = (await q1(`insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, credit_cents, answered_at) values ($1::bigint, 'hzl', 1, 'answered', 9000, 0, 0, 8900, 8900, now()) returning id::text`, [x.id])).id;
    await db.query(`insert into estimate_lines (estimate_id, operation_id, sort, urgency, title, why, parts_cents, labor_hours, decision, decided_at) values ($1::bigint, $2::bigint, 0, 'soon', '{"es":"Línea CA","en":"Line CA"}', '{"es":"Lo pide la revisión","en":"Found in the check"}', 20000, 0, $3, now())`, [e, x.id, o.nada ? 'no' : 'ok']);
    for (const [kind, cents, st] of [['deposit', 5000, 'captured'], ...(o.persona ? [] : [['estimate', 15000, 'held']])]) {
      const pi = `pi_sim_ca_${kind}_${x.id}`;
      await db.query(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ($1, $2, 0, $3, $4, $5, 'pm_sim_visa_4242')`, [pi, cents, `acct_sim_${n.id}`, st === 'held' ? 'requires_capture' : 'succeeded', st === 'held' ? 0 : cents]);
      await db.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
        values ($1::bigint, $2, $3, 'hzl', $4, 'card', $5, $6, $6, 0, $7, 'visa', '4242', now(), case when $7 = 'captured' then now() end, true)`, [x.id, cli, n.id, kind, pi, cents, st]);
    }
    citas.push(x.id); return x;
  }
  // La Ayuda de esa visita: contestada hace tantas horas y, si toca, con su aviso hace tantas.
  const ayuda = async (n, cli, x, st, o = {}) => (x.h = (await q1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status, decision, offer_cents, reply, reply_at, close_notice_at)
      values ('H-' || nextval('help_request_number_seq'), $1::bigint, $2, 'hzl', $3, 'medias', 'devolver', 'Dejaron el trabajo a la mitad y se fueron.', $4, $5, $6::int, case when $5::text is null then null else 'Hicimos lo acordado.' end,
        case when $5::text is null then null else now() - make_interval(hours => $7) end, now() - make_interval(hours => $8::int)) returning id::text`, [x.id, n.id, cli, st, o.dec ?? null, o.oferta ?? null, o.hace ?? 0, o.aviso ?? null])).id);
  const est = async (x) => (await q1(`select status || '|' || status_detail as e from operations where id = $1::bigint`, [x.id])).e;
  // Lo cobrado con tarjeta, lo devuelto (en el libro y en la pasarela), lo que se debe en persona y el total.
  const plata = async (x) => { const r = await q1(`select (select coalesce(sum(captured_cents), 0) from sim_intents where id in (select stripe_payment_intent from payments where operation_id = o.id))::int as cob, (select coalesce(sum(refunded_cents), 0) from payments where operation_id = o.id)::int as dev,
      (select coalesce(sum(amount_cents), 0) from sim_refunds where payment_intent in (select stripe_payment_intent from payments where operation_id = o.id))::int as sal, cita_en_persona(o.id) as per, o.total_cents as tot from operations o where o.id = $1::bigint`, [x.id]); return [r.cob, r.dev, r.sal, r.per, r.tot]; };
  const avisos = async (x, tpl) => (await db.query(`select body from notifications where tpl = $2 and href like '%' || $1 order by id`, [x.num, tpl])).rows.map((r) => r.body);
  const sola = (x) => S.barrerSalidas(CF.AVISOS, x.num), acepta = async (cli, x, que = 'aceptar') => { await P.sesion(cli); return Y.ayudaCitaResponder(x.num, que, crypto.randomUUID()); };
  const atras = (x, h) => db.query(`update help_requests set close_notice_at = close_notice_at - make_interval(hours => $2), reply_at = reply_at - make_interval(hours => $2) where operation_id = $1::bigint`, [x.id, h]);
  const cierre = async (cli, x) => (await C.citaVista(cli, x.num)).cierre?.k ?? null;
  const SIN = [5000, 0, 0, null, 8900], TODO = [20000, 0, 0, 0, 20000];
  try {
    const cli = await P.persona('Ana'), eng = await P.persona('Beth'); await db.query(`update users set lang = 'en' where id = $1`, [eng]);
    for (const [cat, rubro] of [['NEG-HOGAR', 'hogar'], ['NEG-AUTO', 'auto']]) {
      const u = await P.persona('Dueña'), n = { ...(await P.negocio(cat, u, 'Oficio CA')), u }; negocios.push(n.id);
      await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, '[]'::jsonb, '7788', true) on conflict (business_id) do nothing`, [n.id]);
      let x, r;
      console.log(`${rubro} · 1 · Abierta o en revisión`);
      for (const st of ['open', 'escalated']) { x = await visita(n, cli, rubro); await ayuda(n, cli, x, st, st === 'open' ? {} : { dec: 'no', hace: 200, aviso: 100 }); await sola(x);
        igual([await est(x), await plata(x), (await avisos(x, 'cita_cierra_ayuda')).length, await cierre(cli, x)], ['confirmed|ready', SIN, 0, 'ayuda'], `${st}: no se cierra, no cobra ni avisa, y la página no promete que se cierra sola`); }
      x = await visita(n, cli, rubro); igual(await cierre(cli, x), 'horas', 'sin Ayuda, la página dice las horas de siempre'); await sola(x); igual([await est(x), await plata(x), (await avisos(x, 'cita_cerrada_sola')).length], ['done|done', TODO, 1], 'y se cierra como siempre');
      // S-112 · Con el cobro en disputa: ni se cierra, ni cobra lo aprobado, ni la página dice que se cierra sola. Cuando el banco contesta, sí.
      x = await visita(n, cli, rubro); await db.query(`insert into disputes (payment_id, stripe_dispute_id, amount_cents, status) select id, 'dp_ca_' || id, amount_cents, 'needs_response' from payments where operation_id = $1::bigint and kind = 'deposit'`, [x.id]); await sola(x);
      igual([await est(x), await plata(x), await cierre(cli, x)], ['confirmed|ready', SIN, null], 'con una disputa abierta: no se cierra ni cobra, y la página no promete que se cierra sola');
      await db.query(`update disputes set status = 'won' where payment_id in (select id from payments where operation_id = $1::bigint)`, [x.id]); await sola(x); igual([await est(x), await plata(x)], ['done|done', TODO], 'el banco le dio la razón al negocio: se cierra como siempre');
      // S-128 · Cerrada a mano con la disputa abierta, y el barrido que reintenta: lo aprobado no se cobra, el equipo lo sabe una vez y el resto de las citas del negocio sí sigue. Al contestar el banco, se cobra.
      x = await visita(n, cli, rubro); await db.query(`insert into disputes (payment_id, stripe_dispute_id, amount_cents, status) select id, 'dp_cb_' || id, amount_cents, 'under_review' from payments where operation_id = $1::bigint and kind = 'deposit'`, [x.id]);
      const EST = P.accion('lib/estimados'), espera = async () => (await q1(`select count(*)::int as n, count(*) filter (where (select z.action from money_alert_notes z where z.alert_id = a.id order by z.id desc limit 1) = 'resuelta_sola')::int as c from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = 'disputa:' || $1::text`, [x.id]));
      r = await CF.citaCliente(cli, x.num, 'recibi'); igual([r.ok, await est(x), (await plata(x))[0], await espera()], [true, 'done|done', 5000, { n: 1, c: 0 }], 'el cliente dice «Todo bien» con la disputa abierta: queda hecha y no se cobra lo aprobado');
      await Promise.all([EST.repararEstimados(n.id), EST.repararEstimados(n.id)]); await EST.cobrarLiquidacion(x.id); igual([(await plata(x))[0], (await q1(`select status as s from payments where operation_id = $1::bigint and kind = 'estimate'`, [x.id])).s, await espera()], [5000, 'held', { n: 1, c: 0 }], 'el reintento tampoco cobra, ni repite la alerta');
      const fecha = await q1(`select detail->>'es' as es, detail->>'en' as en, to_char((now() + interval '7 days') at time zone 'America/New_York', 'FMDD/FMMM/YYYY') as des, to_char((now() + interval '7 days') at time zone 'America/New_York', 'FMMM/FMDD/YYYY') as den from money_alerts where kind = 'hold_stuck' and subject_id = 'disputa:' || $1::text`, [x.id]);
      ok(fecha.es.includes(`La retención vence el ${fecha.des}.`) && fecha.en.includes(`The hold expires on ${fecha.den}.`), `y la alerta dice cuándo vence la retención (${fecha.des})`);
      const D = P.accion('lib/dinero-alertas'), pone = (st) => db.query(`update payments set status = $2 where operation_id = $1::bigint and kind = 'estimate'`, [x.id, st]);
      await pone('released'); await D.cerrarAlertasResueltas(); igual(await espera(), { n: 1, c: 0 }, 'si la retención vence sin cobrarse, la alerta sigue abierta para el equipo'); await pone('held');
      await db.query(`update disputes set status = 'won' where payment_id in (select id from payments where operation_id = $1::bigint)`, [x.id]); await EST.repararEstimados(n.id); await D.cerrarAlertasResueltas(); igual([await plata(x), await espera()], [TODO, { n: 1, c: 1 }], 'el banco contesta: el barrido cobra lo aprobado, una vez, y la alerta se cierra sola');

      console.log(`${rubro} · 2 y 3 · Contestada: aviso, 48 horas y cierre`);
      for (const [dec, oferta, hace] of [['no', null, 1], ['no', null, 400], ['ok', null, 60], ['alt', 8000, 60]]) {
        x = await visita(n, cli, rubro); await ayuda(n, cli, x, 'answered', { dec, oferta, hace });
        await Promise.all([sola(x), sola(x)]); let A = await avisos(x, 'cita_cierra_ayuda');
        ok(A.length === 1 && /se cierra sola\./.test(A[0]) && /antes del \d{1,2} (?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic) a las? /.test(A[0]) && /Al cerrarse se cobran \$150 a tu tarjeta/.test(A[0]) && /\$80 menos/.test(A[0]) === (dec === 'alt') && !/[{}]/.test(A[0]), `${dec}, hace ${hace} h: un aviso con dos barridos a la vez («${A[0]}»)`);
        igual([await est(x), await plata(x), await cierre(cli, x)], ['confirmed|ready', SIN, 'fecha'], 'todavía no se cierra ni se cobra; la página dice la fecha');
        await atras(x, 47); await sola(x); igual(await est(x), 'confirmed|ready', 'a las 47 horas, tampoco');
        if (dec === 'no' && hace === 1) { await db.query(`update help_requests set reply_at = now() where id = $1::bigint`, [x.h]); await atras(x, 0); await sola(x); igual([(await avisos(x, 'cita_cierra_ayuda')).length, await est(x)], [2, 'confirmed|ready'], 'contestó otra vez: otro aviso y otro plazo'); await atras(x, 47); }
        await atras(x, 2); await Promise.all([sola(x), sola(x)]);
        igual([await est(x), await plata(x), (await avisos(x, 'cita_cerrada_ayuda')).length, (await avisos(x, 'cita_cerrada_sola')).length, (await avisos(x, 'cita_cierra_ayuda')).length], ['done|done', TODO, 1, 0, dec === 'no' && hace === 1 ? 2 : 1], 'a las 49 se cierra una vez, con dos barridos a la vez: lo aprobado y nada más');
        if (dec === 'alt') { r = await acepta(cli, x); igual([r.ok, r.mensaje?.es, await plata(x)], [true, 'Te devolvemos $80 a tu tarjeta.', [20000, 8000, 8000, 0, 20000]], 'acepta tarde: vuelven $80 a la tarjeta'); r = await acepta(cli, x); igual([r.ok, (await plata(x))[2]], [false, 8000], 'otra vez, no'); }
      }

      console.log(`${rubro} · 4 · La propuesta, en cada momento`);
      const alt = async (o = {}, a = {}) => { const y = await visita(n, cli, rubro, o); await ayuda(n, cli, y, 'answered', { dec: 'alt', oferta: 8000, hace: 60, aviso: 49, ...a }); return y; };
      x = await alt({}, { aviso: 10 }); r = await acepta(cli, x); await sola(x); igual([r.ok, await est(x), await plata(x)], [true, 'done|done', [12000, 0, 0, 0, 12000]], 'antes de cerrar: se cobra $80 menos');
      x = await alt({ persona: true }); await sola(x); igual([await est(x), await plata(x)], ['done|done', [5000, 0, 0, 15000, 20000]], 'en persona: se cierra debiendo $150');
      r = await Promise.all([acepta(cli, x), acepta(cli, x)]); const si = r.find((z) => z.ok);
      igual([r.filter((z) => z.ok).length, si?.mensaje?.es, await plata(x)], [1, 'Te devolvemos $50 a tu tarjeta. En persona pagas $30 menos; si ya le pagaste, el negocio te los devuelve.', [5000, 5000, 5000, 12000, 17000]], 'dos toques a la vez: una vez, $50 a la tarjeta y $30 menos en persona');
      let B = await avisos(x, 'biz_ayuda_persona'); ok(B.length === 1 && /\$50/.test(B[0]) && /\$30 menos/.test(B[0]) && !/[{}]/.test(B[0]), `el negocio lo sabe («${B[0]}»)`);
      x = await alt({ persona: true }); await sola(x); await db.query(`update operations set local_paid = 'cash', local_paid_at = now() where id = $1::bigint`, [x.id]); r = await acepta(cli, x);
      igual([r.mensaje?.es, await plata(x)], ['Te devolvemos $50 a tu tarjeta. El negocio te devuelve $30 en persona, como le pagaste.', [5000, 5000, 5000, 15000, 20000]], 'ya le había pagado: el total no cambia y $30 los devuelve el negocio');
      B = await avisos(x, 'biz_ayuda_persona'); ok(B.length === 1 && /devuélvele \$30/.test(B[0]), `y al negocio se le pide («${B[0]}»)`);
      x = await alt(); await sola(x); await db.query(`update payments set status = 'held', capture_target_cents = 15000 where operation_id = $1::bigint and kind = 'estimate'`, [x.id]);
      r = await acepta(cli, x); igual([r.ok, r.msg?.es, (await plata(x))[2]], [false, 'Tu cita se está terminando de cobrar. Prueba en un minuto.', 0], 'mientras se cobra, que espere: no se devuelve a medias');
      for (let k = 0; k < 4; k++) { x = await alt({ persona: k > 1 }); const [, a] = await Promise.all([sola(x), acepta(cli, x)]); if (!a.ok) { await sola(x); const b = await acepta(cli, x); if (!b.ok && /answered/.test((await q1(`select status from help_requests where id = $1::bigint`, [x.h])).status)) ok(false, `no se pudo aceptar: ${JSON.stringify([a, b])}`); } await sola(x);
        const [cob, , sal, per] = await plata(x); igual([await est(x), cob - sal + per], ['done|done', 12000], `aceptar a la vez que se cierra${k > 1 ? ', en persona' : ''}: paga $120 en total`); }
      // 24 dic · Quien cierra una devolución toma el caso y después la cita (lib/cobros.ts); aceptar tarde va en el mismo orden: si coinciden, uno espera al otro y ninguno se cae.
      x = await alt({ persona: true }); await sola(x); { const c = await db.connect(); try { await c.query('begin'); await c.query(`select 1 from help_requests where id = $1::bigint for update`, [x.h]); const va = P.accion('lib/ayuda-acuerdo').aceptarTarde({ opId: x.id, ayuda: x.h, llave: 'prueba-cruce', negocio: n.id, propuesta: 8000, userId: cli }).then((z) => !!z, (e) => e.message); await new Promise((s) => setTimeout(s, 1500));
        const mal = await c.query(`update operations set pay_status = pay_status where id = $1::bigint`, [x.id]).then(() => null, (e) => e.message); await c.query(mal ? 'rollback' : 'commit'); const a = await va; igual([mal, a], [null, true], 'aceptar mientras se cierra una devolución de ese caso: los dos terminan'); } finally { c.release(); } }

      console.log(`${rubro} · 5 y 6 · En revisión y lo atascado`);
      x = await alt({}, { dec: 'no', oferta: null, aviso: 10 }); r = await acepta(cli, x, 'revisar'); await db.query(`update help_requests set close_notice_at = now() - interval '60 hours', reply_at = now() - interval '70 hours' where id = $1::bigint`, [x.h]); await sola(x);
      igual([r.ok, await est(x), await plata(x)], [true, 'confirmed|ready', SIN], 'pidió la revisión: ya no se cierra sola');
      x = await visita(n, cli, rubro, { dias: 30 }); await ayuda(n, cli, x, 'answered', { dec: 'no', hace: 650 }); await sola(x); igual([await est(x), (await avisos(x, 'cita_cierra_ayuda')).length, await plata(x)], ['confirmed|ready', 1, SIN], 'atascada hace un mes: primero el aviso');
      await atras(x, 49); await sola(x); igual([await est(x), await plata(x)], ['done|done', TODO], 'y 49 horas después, se cierra');
      x = await visita(n, cli, rubro, { dias: 70 }); await ayuda(n, cli, x, 'answered', { dec: 'no', hace: 1600, aviso: 100 }); await Promise.all([sola(x), sola(x)]);
      igual([await est(x), await plata(x), (await q1(`select status || '|' || escalated_by as s from help_requests where id = $1::bigint`, [x.h])).s, (await q1(`select count(*)::int as n from queue_items where subject_kind = 'help_request' and subject_id = $1 and status = 'open'`, [x.h])).n, await cierre(cli, x), (await avisos(x, 'cita_cierra_ayuda')).length], ['confirmed|ready', SIN, 'escalated|system', 1, null, 0], 'más de 60 días: al equipo, una vez, sin cobrar');
      x = await visita(n, cli, rubro, { dias: 70 }); await sola(x); igual([await est(x), await plata(x), await cierre(cli, x)], ['confirmed|ready', SIN, null], 'más de 60 días sin Ayuda: tampoco se cobra sola al abrirla, ni la página lo promete');
      console.log(`${rubro} · Lo retenido que se suelta, dicho como fue`);
      for (const [quien, es] of [[cli, true], [eng, false]]) for (const [tpl, st] of [['cita_no', 'pending'], ['cita_exp', 'pending'], ['cita_alt_fin', 'change_proposed']]) {
        x = await visita(n, quien, rubro, { persona: true, dias: -2 }); await db.query(`update operations set status = $2, status_detail = null, confirmed_at = null, answered_at = null, respond_by = now() + make_interval(hours => $3) where id = $1::bigint`, [x.id, st, tpl === 'cita_exp' ? -1 : 5]);
        await db.query(`update payments set status = 'held', captured_at = null where operation_id = $1::bigint`, [x.id]); await db.query(`update sim_intents set status = 'requires_capture', captured_cents = 0 where id = 'pi_sim_ca_deposit_' || $1`, [x.id]); await db.query(`update operations set pay_status = 'held' where id = $1::bigint`, [x.id]);
        if (st === 'change_proposed') await db.query(`insert into change_proposals (operation_id, kind, side, status, proposed, respond_by) values ($1::bigint, 'time', 'business', 'open', jsonb_build_object('at', now() + interval '3 days'), now() - interval '1 minute')`, [x.id]);
        if (tpl === 'cita_no') { await P.sesion(n.u); r = await P.accion('app/panel/acciones-citas').citaResponder(n.id, x.num, 'nopuedo'); if (!r.ok) ok(false, JSON.stringify(r)); } else await CF.vencerCitas({ numero: x.num });
        const A = await avisos(x, tpl), p = (await q1(`select status as s from payments where operation_id = $1::bigint`, [x.id])).s;
        ok(A.length === 1 && p === 'released' && A[0].endsWith(es ? ' No se cobró nada: la retención de $50 se suelta de tu tarjeta.' : ' Nothing was charged: the $50 hold comes off your card.'), `${tpl}: «${A[0]}»`);
      }
      x = await visita(n, cli, rubro, { persona: true, nada: true }); await db.query(`update operations set status_detail = null, pay_status = 'held' where id = $1::bigint`, [x.id]); await db.query(`update payments set status = 'held', captured_at = null where operation_id = $1::bigint`, [x.id]); await db.query(`update sim_intents set status = 'requires_capture', captured_cents = 0 where id = 'pi_sim_ca_deposit_' || $1`, [x.id]);
      // KC · Sin nada aprobado (con algo aprobado decide el equipo) se cierra sola después de las dos preguntas y pasado el plazo que se les dijo.
      await db.query(`update operations set details = details || jsonb_build_object('sm', jsonb_build_object('p1', now() - interval '2 days', 'p2', now() - interval '1 day', 'hasta', now() - interval '1 minute', 'v', 1)) where id = $1::bigint`, [x.id]);
      await sola(x); const Z = (await avisos(x, 'cita_sinmarcar'))[0]; ok(/No se cobró nada nuevo\. La retención de \$50 se suelta de tu tarjeta/.test(Z), `nadie la marcó: dice lo que se soltó («${Z}»)`);
      x = await visita(n, eng, rubro); await ayuda(n, eng, x, 'answered', { dec: 'alt', oferta: 8000, hace: 60 }); await sola(x); const E = (await avisos(x, 'cita_cierra_ayuda'))[0];
      ok(/closes on its own\. They offered \$80 off/.test(E) && /charges \$150 to your card/.test(E) && !/ se | tu /.test(E), `en inglés («${E}»)`);
    }
    console.log('7 · Los textos y «Desde»');
    ok(['es', 'en'].every((l) => T.cierraSola({ k: 'horas', h: 48 }, l === 'es').includes('48') && !/sola\.$|its own\.$/.test(T.cierraSola({ k: 'ayuda' }, l === 'es')) && T.cierraSola(null, l === 'es') === ''), 'la página: horas, Ayuda y nada');
    const O = cargarApp('apps/web/lib/oficios-texto.ts');
    igual([O.desdeDe({ k: 'area', cents: 200, a: { u: 'pie2', min: 35000 } }), O.desdeDe({ k: 'area', cents: 200, a: { u: 'pie2' } }), O.desdeDe({ k: 'fijo', cents: 200, a: { min: 35000 } }), O.desdeDe({ k: 'area', cents: 0, a: { min: 35000 } })], [35000, 200, 200, null], '«Desde» no baja del cobro mínimo de lo que va por medida');
    igual((await q1(`select count(*)::int as n from items i join businesses b on b.id = i.business_id where b.is_demo and b.category_id = 'NEG-HOGAR' and i.svc_kind = 'area' and i.svc_opts::text ~ 'grande|salidas|cuartos'`)).n, 0, 'los ejemplos por medida ya no cobran además el tamaño');
  } catch (e) { fallas++; console.log('  ✗ ' + (e?.stack ?? e)); }
  finally {
    if (citas.length) await db.query(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where id = any($1::bigint[]) and status = 'confirmed'`, [citas]);
    if (negocios.length) await db.query(`update businesses set status = 'closed' where id = any($1)`, [negocios]);
    await P.cerrarSesiones(); await db.end();
  }
  console.log(`${checks} comprobaciones, ${fallas} fallas`); process.exit(fallas ? 1 : 0);
})();
