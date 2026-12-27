// 24 dic · Seguridad · S-98 · Lo que se lee con una disputa del banco: la cita y su Ayuda (la persona), Soporte y Colas › Ayuda (el equipo). Teléfono ES y computadora EN.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/devolver-con-disputa-ui.cjs (con el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs'), crypto = require('crypto');
const { chromium } = require('playwright');
const { entrarComo, telLibre, sql, negocioSinDueno } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = ENT.OUT;
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch { /* sigue */ } await new Promise((r) => setTimeout(r, 200)); } return false; };
const lee = (p, re) => espera(async () => re.test((await p.innerText('body')).replace(/\s+/g, ' ')));

(async () => {
  const br = await chromium.launch(), err = [];
  try {
    for (const lang of ['es', 'en']) {
      const es = lang === 'es', T = (a, b) => (es ? a : b), marco = es ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 };
      const abre = async (tel, nombre) => { const c = await br.newContext(marco); await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await c.newPage(); p.setDefaultTimeout(20000); p.on('pageerror', (e) => err.push(e.message));
        await entrarComo(p, tel, { nombre, apellido: 'Prueba' }); const id = sql(`select id from users where phone = '+1${tel}'`); sql(`update users set lang = '${lang}' where id = '${id}'`); return { p, id }; };
      const { p, id: U } = await abre(telLibre(), 'Rosa'), BIZ = negocioSinDueno('barberia-el-primo', 'Disputa').id;
      const nace = (estado, monto, cancelada = true) => { const num = 'C-' + sql(`select nextval('operations_appt_seq')`);
        const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, pay_status, client_key, sent_at, confirmed_at, is_test)
          values ('${num}', 'appointment', 'hzl', '${BIZ}', '${U}', 'done', 'done', now() - interval '1 hour', 30, '{"svc":{"es":"Corte","en":"Cut"},"para":"me"}'::jsonb, 3000, 3000, 3000, 'app', 'captured', gen_random_uuid(), now(), now(), true) returning id`).split('\n')[0];
        if (cancelada) sql(`set session_replication_role = replica; update operations set status = 'cancelled', status_detail = null, cancelled_at = now(), cancelled_by = 'business', cancel_reason = 'negocio' where id = ${op}`);
        const pi = `pi_sim_dsu_${op}`; sql(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ('${pi}', 3000, 0, 'acct_sim_dsp', 'succeeded', 3000, 'pm_sim_visa_4242')`);
        const pid = sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
          values (${op}, '${U}', '${BIZ}', 'hzl', 'deposit', 'card', '${pi}', 3000, 3000, 0, 'captured', 'visa', '4242', now(), now(), true) returning id`).split('\n')[0];
        sql(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, reason, status, simulated${estado === 'lost' ? ', closed_at' : ''}) values ('dp_dsu_${op}', ${pid}, ${op}, '${BIZ}', 'hzl', ${monto}, 'general', '${estado}', true${estado === 'lost' ? ', now()' : ''})`);
        const tk = 'TK-' + crypto.randomInt(1e9, 9e9); sql(`insert into support_cases (number, user_id, business_id, city_id, topic, operation_id, sla_due_at) values ('${tk}', '${U}', '${BIZ}', 'hzl', 'pago', ${op}, now() + interval '4 hours')`);
        const h = 'H-' + crypto.randomInt(1e9, 9e9); sql(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, status, respond_by, escalated_at) values ('${h}', ${op}, '${BIZ}', 'hzl', '${U}', 'cobro', 'devolver', 'escalated', now() - interval '1 hour', now())`);
        const q = sql(`insert into queue_items (queue, subject_kind, subject_id, city_id, status) select 'sop', 'help_request', id::text, 'hzl', 'open' from help_requests where number = '${h}' returning id`).split('\n')[0];
        return { num, tk, q }; };
      const foto = async (q, x, re) => { if (re) await q.getByText(re).first().evaluate((e) => e.scrollIntoView({ block: 'center' })); await new Promise((r) => setTimeout(r, 400)); await q.screenshot({ path: `${OUT}s98-${x}-${lang}.png` }); };
      const ab = nace('needs_response', 3000), pe = nace('lost', 3000), pa = nace('lost', 2000);

      console.log(`${lang} · La persona`);
      await p.goto(`${B}/cita/${ab.num}`); ok(await lee(p, new RegExp(T('Tu banco está revisando la disputa de este cobro', 'Your bank is reviewing the dispute on this charge'))), 'abierta: su cita dice que lo ve el banco'); await foto(p, 'cita-abierta');
      await p.goto(`${B}/cita/${pe.num}`); ok(await lee(p, new RegExp(T('Tu banco ya te devolvió \\$30', 'Your bank already returned \\$30'))), 'perdida: dice que el banco ya lo devolvió'); await foto(p, 'cita-perdida');
      await p.goto(`${B}/cita/${pa.num}`); ok(await lee(p, new RegExp(T('Tu banco ya te devolvió \\$20', 'Your bank already returned \\$20'))), 'perdida en parte: dice cuánto');
      // HGR-49 · En una cita TERMINADA, lo que devolvió el banco no sigue «pagado».
      const te = nace('lost', 3000, false), tp = nace('lost', 2000, false), DP = T('Depósito pagado', 'Deposit paid'), TB = T('Te lo devolvió tu banco', 'Returned by your bank');
      await p.goto(`${B}/cita/${te.num}`); ok(await lee(p, new RegExp(`${TB}[^$]*\\$30`)), 'terminada y perdida: «Te lo devolvió tu banco · $30»'); await foto(p, 'cita-terminada-perdida', new RegExp(TB));
      let x9 = (await p.innerText('body')).replace(/\s+/g, ' '); ok(!x9.includes(DP) && !/se descontó del total|came off the total/.test(x9), 'y nada dice que el depósito está pagado');
      await p.goto(`${B}/cita/${tp.num}`); ok(await lee(p, new RegExp(`${TB}[^$]*\\$20`)), 'perdida en parte: los $20 del banco'); x9 = (await p.innerText('body')).replace(/\s+/g, ' ');
      ok(new RegExp(`${DP}[^$]*\\$10(?!\\d)`).test(x9), 'y «Depósito pagado» solo por los $10 que quedan');
      // La disputa perdida ANTES de terminar (la base la anota al cerrar): lo del banco se dice una sola vez, con el trabajo en marcha y terminado.
      { const an = nace('lost', 2000, false), veces = async () => (await p.innerText('body')).split(TB).length - 1; sql(`set session_replication_role = replica; update operations set status = 'confirmed', status_detail = 'work', done_at = null where number = '${an.num}'`);
        for (const como of ['en marcha', 'terminada']) { if (como === 'terminada') sql(`update operations set status = 'done', status_detail = 'done', done_at = now() where number = '${an.num}'`);
          await p.goto(`${B}/cita/${an.num}`); const hay = await lee(p, new RegExp(`${TB}[^$]*\\$20`)), n = await veces(); ok(hay && n === 1, `${como}, con la disputa perdida antes: lo del banco una sola vez (${n})`); await foto(p, `cita-banco-${como.replace(' ', '-')}`, new RegExp(TB)); }
        ok(sql(`select details->>'depBanco' from operations where number = '${an.num}'`) === '2000', 'y la base lo anotó al cerrar'); }
      await p.goto(`${B}/cita/${ab.num}/ayuda`); await foto(p, 'ayuda-abierta'); ok(await lee(p, new RegExp(T('Tu banco está revisando este cobro', 'Your bank is reviewing this charge'))), 'su Ayuda lo dice');

      console.log(`${lang} · El equipo`);
      const tel = telLibre(); sql(`insert into staff_mfa_pruebas (phone, note) values ('+1${tel}', 'devolver-con-disputa-ui') on conflict do nothing`);
      const { p: a, id: E } = await abre(tel, 'Equipo'); sql(`insert into staff_members (user_id, role, status) values ('${E}', 'admin', 'active')`);
      const D1 = new RegExp(T('El banco tiene una disputa de este cobro', 'The bank has a dispute on this charge')), D2 = new RegExp(T('El banco ya (le )?devolvió', 'The bank already returned'));
      await a.goto(`${B}/admin/soporte?caso=${ab.tk}`); ok(await lee(a, D1), 'Soporte, abierta: lo dice antes de ofrecer devolver'); await foto(a, 'soporte-abierta', D1);
      await a.goto(`${B}/admin/soporte?caso=${pe.tk}`); ok(await lee(a, D2), 'Soporte, perdida'); await foto(a, 'soporte-perdida', D2);
      await a.goto(`${B}/admin/colas?cola=sop&caso=${ab.q}`); ok(await lee(a, D1), 'Colas › Ayuda, abierta'); await foto(a, 'colas-abierta', D1);
      await a.goto(`${B}/admin/colas?cola=sop&caso=${pe.q}`); ok(await lee(a, D2), 'Colas › Ayuda, perdida');
      sql(`update staff_members set status = 'removed' where user_id = '${E}'`);
    }
    ok(!err.length, `sin errores en la pantalla ${err[0] ?? ''}`);
    console.log(`TODO BIEN · ${n}`);
  } finally { await br.close(); }
})().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
