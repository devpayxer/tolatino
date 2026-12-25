// Seguridad · S-62 y POR-8 (23 dic) · Lo que el cliente ve es lo que pasa con su depósito:
//   1. abre «Cancelar» cuando es gratis y, antes de tocar, deja de serlo: no se cancela, la hoja dice lo que cuesta ahora y se decide otra vez.
//   2. «No llegó»: aviso al cliente, su cita dice que lo marcaron así y qué pasó con el depósito, con la Ayuda; sin «terminada», sin saldo por pagar y sin reseña. En Doctores, el aviso neutro.
//   3. cierra con un precio final mayor que el «desde»: aviso con el final y lo que vio al reservar; con el mismo o menor, nada.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/cita-costo-visto.cjs (con el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { entrarComo, lejosDeMedianoche, telLibre, sql, tarjeta, negocioSinDueno } = require('../lib/negocio-nuevo.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const B = ENT.B, OUT = ENT.OUT;
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch { /* sigue */ } await new Promise((r) => setTimeout(r, 200)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');

(async () => {
  await lejosDeMedianoche();
  const br = await chromium.launch(), err = [], F = cargarApp('apps/web/lib/citas-flujo.ts');
  try {
    for (const lang of ['es', 'en']) {
      const es = lang === 'es', tel = telLibre(), c = await br.newContext(es ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 } });
      await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]);
      const p = await c.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', (e) => err.push(e.message)); await entrarComo(p, tel, { nombre: 'Yari', apellido: 'Prueba' });
      const U = sql(`select id from users where phone = '+1${tel}'`), pm = tarjeta(tel); sql(`update users set lang = '${lang}' where id = '${U}'`);
      const D = negocioSinDueno('barberia-el-primo', 'Costo Visto'), BIZ = D.id, NOM = sql(`select name from businesses where id = '${BIZ}'`);
      const M = sql(`insert into business_members (business_id, user_id, kind, display_name, panel_access) values ('${BIZ}', '${sql(`select id from users where phone = '+15705550199'`)}', 'owner', 'Dueña', '{all}') returning id`).split('\n')[0], ACT = sql(`select user_id from business_members where id = '${M}'`);
      sql(`insert into booking_policies (business_id, cancel_free_h, tolerance_min) values ('${BIZ}', 2, 0) on conflict (business_id) do update set cancel_free_h = 2, tolerance_min = 0`);
      // Una cita confirmada a `min` minutos de ahora, con el depósito cobrado si `dep`.
      const cita = (min, dep, det = {}, paso = null) => { const num = 'C-' + (9e7 + Math.floor(Math.random() * 9e6));
        const id = sql(`insert into operations (number, kind, business_id, user_id, city_id, status, status_detail, scheduled_at, duration_min, member_id, subtotal_cents, total_cents, deposit_cents, service_fee_cents, small_order_fee_cents, pay_mode, client_key, details, sent_at, answered_at, confirmed_at)
          select '${num}', 'appointment', b.id, '${U}', b.city_id, 'confirmed', ${paso ? `'${paso}'` : 'null'}, now() + interval '${min} minutes', 30, '${M}', 4000, 4000, ${dep}, 0, 0, 'local', gen_random_uuid(),
            '${JSON.stringify({ svc: { es: 'Corte', en: 'Cut' }, para: 'me', ...det })}'::jsonb, now(), now(), now() from businesses b where b.id = '${BIZ}' returning id`).split('\n')[0];
        if (dep) { const pi = `pi_sim_cv-${id}`; sql(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card, capture_method) values ('${pi}', ${dep}, 0, 'tolatino', 'succeeded', ${dep}, '${pm}', 'automatic');
          insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated) values (${id}, '${U}', '${BIZ}', 'hzl', 'deposit', 'card', '${pi}', ${dep}, ${dep}, 0, 'captured', 'visa', '4242', now(), now(), true)`); }
        return { id, num }; };
      const est = (x) => sql(`select status || '|' || coalesce(status_detail, '') || '|' || coalesce(details->>'perdio', '') from operations where id = ${x.id}`);
      const aviso = (t) => sql(`select coalesce((select title || ' · ' || body from notifications where user_id = '${U}' and tpl = '${t}' order by id desc limit 1), '')`), cuantos = (t) => Number(sql(`select count(*) from notifications where user_id = '${U}' and tpl = '${t}'`));
      const T = (a, b) => (es ? a : b);

      console.log(`${lang} · 1 · Cancelar cambia de costo con la hoja abierta`);
      const a = cita(180, 1000); await p.goto(`${B}/cita/${a.num}`);
      await p.getByText(T('Cancelar cita', 'Cancel booking'), { exact: true }).last().click();
      ok(await espera(async () => (await texto(p)).includes(T('es gratis', 'it is free'))), 'la hoja dice que es gratis');
      sql(`update operations set scheduled_at = now() + interval '60 minutes' where id = ${a.id}`); // ya faltan menos de 2 h
      const si = p.getByRole('button', { name: T('Sí, cancelar', 'Yes, cancel'), exact: true }); await si.click();
      ok(await espera(async () => new RegExp(T('Cancelar ahora cuesta \\$10\\b.*Todavía no se canceló nada', 'Canceling now costs \\$10\\b.*Nothing has been canceled yet')).test(await texto(p))), 'no se cancela: dice que ahora cuesta $10');
      ok(est(a) === 'confirmed||', 'la cita y el depósito siguen igual');
      ok(await espera(async () => (await texto(p)).includes(T('El depósito de $10 se queda con', 'The $10 deposit stays with'))) && await si.isVisible(), 'la hoja sigue abierta y explica el costo de ahora'); await p.screenshot({ path: `${OUT}s62-hoja-${lang}.png` });
      await si.click(); ok(await espera(() => est(a) === 'cancelled||true'), 'al decidir otra vez se cancela, y el depósito se queda como se dijo');
      const b = cita(60, 1000), r0 = await F.citaCliente(U, b.num, 'cancelar'); ok(!r0.ok && r0.cargo === 1000 && est(b) === 'confirmed||', 'sin decir lo que se vio, el servidor no cancela');

      console.log(`${lang} · 2 · «No llegó»`);
      const x = cita(-20, 1000), r1 = await F.citaPaso(BIZ, x.num, 'nollego', ACT); ok(r1.ok, 'el negocio marca «No llegó»');
      const t1 = aviso('cita_noshow'); ok(cuantos('cita_noshow') === 1 && t1.includes(NOM) && new RegExp(T('Si sí fuiste, dilo en tu cita.*depósito de \\$10 queda detenido', 'If you did come, say so.*\\$10 deposit is on hold')).test(t1), `le llega el aviso: «${t1.slice(0, 110)}…»`);
      await p.goto(`${B}/cita/${x.num}`); let z = '';
      ok(await espera(async () => (z = await texto(p)).includes(T('Marcaron que no llegaste', 'You were marked as a no-show'))), 'su cita dice que marcaron que no llegó');
      ok(z.includes(T('Tu depósito de $10 está detenido', 'Your $10 deposit is on hold')) && !new RegExp(T('Cita terminada|se descontó del total|se descuenta del total|¿Cómo te quedó|Calificas a|Efectivo o tarjeta', 'Appointment done|came off the total|taken off the total|How did it turn out|You rate|Cash or card')).test(z), 'el depósito, dicho como fue; sin «terminada», sin saldo por pagar y sin reseña');
      await p.screenshot({ path: `${OUT}por8-${lang}.png`, fullPage: true });
      await p.getByRole('button', { name: T('Ayuda con la cita', 'Appointment help'), exact: true }).first().click(); ok(await espera(async () => p.url().endsWith(`/cita/${x.num}/ayuda`) && !/404/.test(await texto(p))), 'la Ayuda está a la mano');
      // El depósito que todavía estaba retenido se cobra antes de marcar: al cliente nunca se le dice «nada» y se le cobra después.
      const h = cita(-20, 1000); sql(`update sim_intents set status = 'requires_capture', captured_cents = 0, capture_method = 'manual' where id = 'pi_sim_cv-${h.id}'; update payments set status = 'held', captured_at = null where operation_id = ${h.id}`);
      const rh = await F.citaPaso(BIZ, h.num, 'nollego', ACT), ph = sql(`select status from payments where operation_id = ${h.id}`); ok(rh.ok && ph === 'captured' && /\$10\b/.test(aviso('cita_noshow')), `retenido: primero se cobra y el aviso dice los $10 (${JSON.stringify(rh)} · ${ph})`);
      const y = cita(-20, 0); await F.citaPaso(BIZ, y.num, 'nollego', ACT); await p.goto(`${B}/cita/${y.num}`);
      ok(await espera(async () => { const q = await texto(p); return q.includes(T('No se cobró nada', 'Nothing was charged')) && !/Efectivo o tarjeta|Cash or card/.test(q); }) && !/\$/.test(aviso('cita_noshow')), 'sin depósito: no se cobró nada');
      const s = cita(-20, 0, { rubro: 'salud', precio: { es: '$40 · SIN SEGURO', en: '$40 · UNINSURED' }, seguro: { es: 'Sin seguro', en: 'No insurance' } }); await F.citaPaso(BIZ, s.num, 'nollego', ACT);
      ok(cuantos('sal_cita_noshow') === 1 && !aviso('sal_cita_noshow').includes(NOM), 'en Doctores, el aviso no nombra el consultorio');
      await p.goto(`${B}/cita/${s.num}`); ok(await espera(async () => { const q = await texto(p); return q.includes(T('No llegaste a tu cita', 'You missed your visit') /* el texto de Doctores, que fija saludNoLlego */) && !/Pagaste en la consulta|You paid at the visit/.test(q); }), 'y su cita no dice que pagó en la consulta');

      console.log(`${lang} · 3 · El precio final y el «desde»`);
      const d1 = cita(-20, 1000, { desde: true }, 'live'), rd = await F.citaPaso(BIZ, d1.num, 'terminada', ACT, undefined, null, { final: 6500 }), t3 = aviso('cita_precio_final');
      ok(rd.ok && cuantos('cita_precio_final') === 1 && t3.includes('$65') && t3.includes('$40') && t3.includes(T('pide ayuda', 'ask for help')), `cierra en $65 con «desde $40»: «${t3.slice(0, 130)}…»`);
      const d2 = cita(-20, 1000, { desde: true }, 'live'); ok((await F.citaPaso(BIZ, d2.num, 'terminada', ACT, undefined, null, { final: 4000 })).ok && cuantos('cita_precio_final') === 1, 'con el mismo precio no se avisa nada');
      await c.close();
    }
    ok(!err.length, `sin errores en la pantalla${err.length ? `: ${err[0].slice(0, 200)}` : ''}`);
  } finally { await br.close(); }
  console.log(`\n${n} comprobaciones: lo que se vio de la cita`); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
