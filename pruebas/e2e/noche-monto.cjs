// 23 dic · Noche (No-1): S-48, S-62 y el depósito de una mesa en revisión, en el navegador y por las acciones reales. Dos pestañas abiertas y algo que cambia en medio.
// Precondiciones propias (corre dos veces seguidas): su local, sus clientes y su gente del equipo.
// Uso: node pruebas/e2e/noche-monto.cjs   (base de pruebas + app servida)
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const crypto = require('crypto'); const fs = require('fs');
const { entrarComo, sql, tarjeta, telLibre } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = ENT.S + '/cap/', RUN = crypto.randomBytes(4).toString('hex');
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const primero = (s) => s.split('\n').find((l) => /^\d+$/.test(l));
const texto = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
const espera = async (f, ms = 15000) => { const t0 = Date.now(); for (;;) { const v = await f(); if (v || Date.now() - t0 > ms) return v; await new Promise((r) => setTimeout(r, 250)); } };
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { const x = await espera(() => vis(l)); if (!x) throw new Error('no visible: ' + l); await x.click(); };
const MAN = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node;
const ACT = Object.fromEntries(Object.entries(MAN).map(([id, v]) => [v.exportedName, id]));
const accion = async (p, nombre, args) => {
  if (!ACT[nombre]) throw new Error('acción sin id en el build: ' + nombre);
  const t = await p.evaluate(async ([id, args]) => (await fetch(location.pathname + location.search, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) })).text(), [ACT[nombre], args]);
  const l = t.split('\n').find((x) => /^1:/.test(x)); try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; }
};

(async () => {
  const persona = (nombre) => { const t = telLibre(); sql(`insert into users (phone, phone_verified_at, first_name, last_name) values ('+1${t}', now(), '${nombre}', 'Monto')`); return { tel: t, id: sql(`select id from users where phone = '+1${t}'`) }; };
  const DUENA = persona('Duena'), CLI = persona('Clienta'); tarjeta(CLI.tel);
  const N = `nmt-${RUN}`;
  sql(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ('${N}', 'hzl', 'NEG-NOCHE', 'Noche monto ${RUN}', 'active', '{svc,rsv}')`);
  sql(`insert into business_members (business_id, user_id, kind, display_name) values ('${N}', '${DUENA.id}', 'owner', 'Duena')`);
  sql(`insert into business_stats_cache (business_id, plan) values ('${N}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
  sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ('${N}', 'acct_sim_${N}', 'enabled', true, true, true)`);
  sql(`insert into business_hours (business_id, weekday, open, ranges) select '${N}', d, true, '[["18:00","04:00"]]'::jsonb from generate_series(0, 6) d`);
  sql(`insert into noche_settings (business_id, city_id, cover_cents) values ('${N}', 'hzl', 1000) on conflict (business_id) do update set cover_cents = 1000`);
  const IT = primero(sql(`insert into items (business_id, module, name, price_cents, svc_kind, sell, status, svc_attrs, deposit_cents) values ('${N}', 'svc', '{"es":"Mesa monto","en":"Amount table"}', 20000, 'mesa', true, 'live', '{"pax":10,"tables":40,"cov":false}'::jsonb, 5000) returning id`));
  const LI = primero(sql(`insert into items (business_id, module, name, price_cents, svc_kind, sell, status, svc_attrs) values ('${N}', 'svc', '{"es":"Mesa por hora","en":"Hourly table"}', 4000, 'mesa', true, 'live', '{"pax":10,"tables":40,"hr":true}'::jsonb) returning id`));
  const br = await chromium.launch(), err = [];
  const pestana = async (tel) => { const p = await (await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage(); p.on('pageerror', (e) => err.push(e.message)); await entrarComo(p, tel); return p; };
  const pon = (it, cents, dep) => sql(`update items set price_cents = ${cents}, deposit_cents = ${dep ?? 0} where id = ${it}`);
  const cuantas = () => Number(sql(`select count(*) from operations where business_id = '${N}' and kind = 'night'`)), retenidos = () => Number(sql(`select count(*) from payments where business_id = '${N}'`));
  // Hasta «Revisa y envía», con la segunda noche (hoy puede no tener horas).
  const llegar = async (p, it) => {
    await p.goto(`${B}/n/${N}/noche?s=${it}&p=4`); await p.getByText('¿CUÁNTOS VAN?').first().waitFor(); await clic(p.getByRole('button', { name: 'Continuar' }));
    const dias = (await p.locator('[role="radio"][aria-label]').evaluateAll((L) => L.map((e) => e.getAttribute('aria-label')))).filter((l) => /^[A-ZÁÉÍÓÚ]{3} \d+$/.test(l));
    await clic(p.getByRole('radio', { name: dias[1], exact: true })); await clic(p.getByRole('radio', { name: '10 PM', exact: true }));
    await clic(p.getByRole('button', { name: 'Continuar' })); await p.getByText('BUENO SABER').first().waitFor();
  };
  const enviar = (p) => clic(p.getByRole('button', { name: 'Enviar solicitud', exact: true }));
  const laMia = async (p) => { await p.waitForURL(/\/noche\/N-\d+/, { timeout: 15000 }); return p.url().match(/N-\d+/)[0]; };
  const st = (num) => sql(`select status || ':' || coalesce(cancel_reason, '') from operations where number = '${num}'`), pago = (num) => sql(`select p.status || ':' || p.amount_cents || ':' || p.refunded_cents from payments p join operations o on o.id = p.operation_id where o.number = '${num}'`);
  try {
    console.log('S-48 · Pedir la mesa');
    const a = await pestana(CLI.tel), b = await a.context().newPage();
    await llegar(a, IT); await llegar(b, IT);
    pon(IT, 25000, 8000); await enviar(a);
    ok(await espera(async () => /El precio cambió: ahora el total es \$290\.00, lo que se paga ahora es \$80\.00/.test(await texto(a))), 'subió: lo dice con el total y el depósito de ahora');
    ok(await espera(() => a.evaluate(() => [...document.querySelectorAll('[data-pieza="error-envio"]')].some((e) => { const r = e.getBoundingClientRect(); return e.offsetParent && r.top >= 0 && r.bottom <= innerHeight && e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }))), 'y el mensaje queda a la vista, sin que lo tape la barra');
    ok(cuantas() === 0 && retenidos() === 0, 'y no se guardó ni se retuvo nada');
    ok(await espera(async () => /HOY SE RETIENE \$80/.test(await texto(a))), 'la pantalla ya enseña el depósito nuevo'); await a.screenshot({ path: OUT + 'noche-monto-subio.png', fullPage: true });
    await enviar(a); const n1 = await laMia(a);
    ok(pago(n1) === 'held:8000:0' && !/quedó lo menor/.test(await texto(a)), 'visto lo nuevo, se envía con eso');
    await enviar(b); await clic(b.getByRole('button', { name: 'Hacer otro', exact: true })); // S-65 · primero le dice que ya lo pidió; otro a propósito es otro envío
    await enviar(b); ok(await espera(async () => /El precio cambió/.test(await texto(b))) && cuantas() === 1, 'la otra pestaña seguía con lo de antes: también para');
    pon(IT, 20000, 5000); await enviar(b); const n2 = await laMia(b);
    ok(pago(n2) === 'held:5000:0' && await espera(async () => /El precio bajó antes de que enviaras: quedó lo menor/.test(await texto(b))), 'bajó: se retiene lo menor y se dice'); await b.screenshot({ path: OUT + 'noche-monto-bajo.png', fullPage: true });
    await llegar(a, IT); sql(`update noche_settings set cover_cents = 2000 where business_id = '${N}'`); let c0 = cuantas(); await enviar(a);
    ok(await espera(async () => /el total es \$280\.00/.test(await texto(a))) && cuantas() === c0, 'subió el cover que va aparte: para con el total nuevo');
    await llegar(a, IT); sql(`update items set svc_attrs = svc_attrs - 'cov' where id = ${IT}`); await enviar(a); const nCov = await laMia(a);
    ok(pago(nCov) === 'held:5000:0' && sql(`select details ? 'bajo' from operations where number = '${nCov}'`) === 'f' && !/quedó lo menor/.test(await texto(a)), 'el local dejó de decir lo del cover: el precio no bajó, y no se dice que bajó');
    sql(`update items set svc_attrs = svc_attrs || '{"cov":false}' where id = ${IT}`);
    { const r = await accion(a, 'nocheAccion', [nCov, 'cancelar', 0]); ok(r?.ok === true && st(nCov).startsWith('cancelled'), 'esa se cancela gratis (con tres esperando respuesta no se pide otra)'); }
    await llegar(a, LI); pon(LI, 6000, null); c0 = cuantas(); await enviar(a);
    ok(await espera(async () => /Ahora es: \$60\/hora/.test(await texto(a))) && cuantas() === c0, 'por hora: dice el precio de la hora, no un total');
    const sin = await accion(a, 'reservarNocheAccion', [N, { svc: IT, noche: sql(`select (night_date)::text from operations where number = '${n1}'`), llega: 600, pax: 4, pm: 'pm_sim_visa_4242', clave: crypto.randomUUID() }]);
    ok(sin && sin.ok === false && sin.precio && cuantas() === c0, 'una app que no manda lo que enseñó no reserva');

    // La tarjeta pide verificar con el banco y, antes de volver, el depósito sube: se retiene lo de ahora, no lo que el banco verificó antes.
    const nb = sql(`select (night_date)::text from operations where number = '${n1}'`), clv = crypto.randomUUID(); pon(IT, 20000, 5000);
    const toca = (dep) => accion(a, 'reservarNocheAccion', [N, { svc: IT, noche: nb, llega: 600, pax: 4, pm: 'pm_sim_visa_3184', clave: clv, visto: { total: 28000, deposito: dep, cover: 2000, hr: false } }]);
    const banco = (pi) => sql(`update sim_intents set status = 'requires_capture' where id = '${pi}'`);
    const b1 = await toca(5000); ok(b1?.ok === false && !!b1.verificar, 'la tarjeta pide verificar $50'); banco(b1.verificar.pi); pon(IT, 20000, 9000);
    const b2 = await toca(5000); ok(b2?.ok === false && b2.precio === true, 'al volver, el depósito subió: se dice y no se reserva');
    const b3 = await toca(9000); ok(b3?.ok === false && !!b3.verificar && b3.verificar.pi !== b1.verificar.pi && b3.verificar.monto === 9000, 'confirma lo nuevo: el banco verifica los $90, no se reusa lo de $50'); banco(b3.verificar.pi);
    const b4 = await toca(9000); ok(b4?.ok === true && sql(`select p.amount_cents || ':' || s.amount_cents from payments p join operations o on o.id = p.operation_id join sim_intents s on s.id = p.stripe_payment_intent where o.number = '${b4?.numero}'`) === '9000:9000', 'lo anotado es lo que de verdad quedó retenido');
    ok(sql(`select status from sim_intents where id = '${b1.verificar.pi}'`) === 'canceled' || sql(`select status from payment_actions where pi = '${b1.verificar.pi}'`) === 'soltada', 'y la retención de $50 se soltó'); pon(IT, 20000, 5000);

    console.log('S-62 · Cancelar');
    const lista = (num, cut) => { sql(`update operations set status = 'confirmed', confirmed_at = now(), pay_status = 'captured', details = details || '{"cut":${cut}}'::jsonb where number = '${num}'`); sql(`update payments set status = 'captured', captured_at = now() where operation_id = (select id from operations where number = '${num}')`); sql(`update sim_intents set status = 'succeeded', captured_cents = amount_cents where id = (select stripe_payment_intent from payments where operation_id = (select id from operations where number = '${num}'))`); };
    const corte = (num, cut) => sql(`update operations set details = details || '{"cut":${cut}}'::jsonb where number = '${num}'`);
    const hoja = async (p, num) => { await p.goto(`${B}/noche/${num}`); await clic(p.getByRole('button', { name: 'Cancelar la reserva' })); await p.getByText('¿Cancelar la reserva?').first().waitFor(); };
    lista(n1, 100000); await hoja(a, n1); await hoja(b, n1); ok(/es gratis/.test(await texto(a)), 'la hoja dice que es gratis');
    corte(n1, -100000); await clic(a.getByRole('button', { name: 'Sí, cancelar' }));
    ok(await espera(async () => /cancelar ahora cuesta \$80/.test(await texto(a))) && st(n1) === 'confirmed:' && pago(n1) === 'captured:8000:0', 'pasó el corte en medio: no se cancela y se dice el costo de ahora'); await a.screenshot({ path: OUT + 'noche-monto-cancelar.png' });
    await clic(a.getByRole('button', { name: 'Sí, cancelar' })); ok(await espera(() => st(n1) === 'cancelled:tarde') && pago(n1) === 'captured:8000:0', 'lo acepta: se cancela con lo que dijo la hoja');
    await clic(b.getByRole('button', { name: 'Sí, cancelar' })); ok(await espera(async () => /ya cambió/.test(await texto(b))), 'la otra pestaña: ya estaba cancelada');
    lista(n2, -100000); await hoja(a, n2); ok(/el depósito de \$50 se queda con el local/.test(await texto(a)), 'tarde: la hoja dice lo que se pierde');
    corte(n2, 100000); await clic(a.getByRole('button', { name: 'Sí, cancelar' })); ok(await espera(() => st(n2) === 'cancelled:a_tiempo' && pago(n2) === 'refunded:5000:5000'), 'si ahora cuesta menos, vale lo menor: se devuelve');

    console.log('La otra hora');
    sql(`update noche_settings set cover_cents = 1000, after_min = 660, after_cents = 3000 where business_id = '${N}'`);
    await llegar(a, IT); await enviar(a); const n3 = await laMia(a), op3 = sql(`select id from operations where number = '${n3}'`);
    const propone = (m) => { sql(`update change_proposals set status = 'expired' where operation_id = ${op3} and status = 'open'`); sql(`insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by) values (${op3}, 'time', '{"m":${m}}'::jsonb, '${DUENA.id}', 'business', now() + interval '25 minutes')`); sql(`update operations set status = 'change_proposed', respond_by = now() + interval '25 minutes' where id = ${op3}`); };
    propone(630); await a.goto(`${B}/noche/${n3}`); ok(/cover aparte: \$10 por persona/.test(await texto(a)), 'enseña lo de la puerta a esa hora');
    propone(690); await clic(a.getByRole('button', { name: 'Aceptar esta hora' }));
    ok(await espera(async () => /cover aparte: \$30 por persona/.test(await texto(a))) && st(n3) === 'change_proposed:', 'la propuesta cambió en medio: no confirma y enseña la de ahora');
    await clic(a.getByRole('button', { name: 'Aceptar esta hora' })); ok(await espera(() => st(n3) === 'confirmed:'), 'vista, se acepta');

    console.log('El equipo · el depósito retenido de una mesa en revisión');
    const ADM = persona('Admin'), FLO = persona('Soporte');
    sql(`insert into staff_mfa_pruebas (phone, note) values ('+1${ADM.tel}', 'noche-monto · Admin propio de la corrida'), ('+1${FLO.tel}', 'noche-monto · Soporte propio de la corrida') on conflict do nothing`);
    sql(`insert into staff_members (user_id, role, cities) values ('${ADM.id}', 'admin', '{}'), ('${FLO.id}', 'soporte', '{}')`);
    const caso = async () => {
      pon(IT, 20000, 5000); await llegar(a, IT); await enviar(a); const num = await laMia(a), op = sql(`select id from operations where number = '${num}'`);
      sql(`update operations set status = 'done', done_at = now(), respond_by = null, status_detail = 'en_ayuda', night_date = night_date - 5 where id = ${op}`);
      const h = primero(sql(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status, escalated_at, escalated_by) values ('H-' || nextval('help_request_number_seq'), ${op}, '${N}', 'hzl', '${CLI.id}', 'otro', 'avisar', 'Prueba', 'escalated', now(), 'system') returning id`));
      return { num, op, q: primero(sql(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('sop', 'help_request', '${h}', '${N}', 'hzl', 'normal') returning id`)) };
    };
    const adm = await pestana(ADM.tel), flo = await pestana(FLO.tel), quieto = (k) => sql(`select o.status_detail || ':' || p.status || ':' || q.status from operations o join payments p on p.operation_id = o.id join queue_items q on q.id = ${k.q} where o.id = ${k.op}`) === 'en_ayuda:held:open';
    const vio = (k) => sql(`select extract(epoch from h.updated_at)::text from help_requests h join queue_items q on h.id::text = q.subject_id where q.id = ${k.q}`); // S-141 · la versión que enseñó la pantalla
    const k1 = await caso(), k2 = await caso(), CTA = 'Resolver y decidir el depósito';
    await flo.goto(`${B}/admin/colas?cola=sop&caso=${k1.q}`); await flo.getByText(/está solo retenido/).first().waitFor();
    ok(!(await vis(flo.getByRole('button', { name: CTA }))) && !(await vis(flo.getByRole('button', { name: 'Resolver con un mensaje' }))), 'sin el permiso de dinero no hay botón de resolver');
    for (const d of [null, 'local', 'cliente']) { const r = await accion(flo, 'decidirSop', [k1.q, 'Lo revisamos con el local.', null, null, null, d, vio(k1)]); ok(r?.ok === false && quieto(k1), `ni por la acción (${d ?? 'sin elegir'}): ${r?.mensaje}`); }
    await adm.goto(`${B}/admin/colas?cola=sop&caso=${k1.q}`); let r = await accion(adm, 'decidirSop', [k1.q, 'Lo revisamos con el local.', null, null, null, null, vio(k1)]);
    ok(r?.ok === false && /\$50\.00/.test(r.mensaje) && quieto(k1), 'con permiso y sin elegir: no se resuelve, y dice el monto');
    await clic(adm.getByRole('button', { name: CTA })); await adm.getByText('¿A quién va el depósito de $50.00?').first().waitFor();
    await clic(adm.getByText('Revisamos tu noche: el depósito es del local.', { exact: true }));
    ok(await (await vis(adm.getByRole('button', { name: 'Resolver', exact: true }))).isDisabled(), 'con el mensaje y sin elegir, el botón sigue apagado: nada viene marcado'); await adm.screenshot({ path: OUT + 'noche-monto-equipo.png', fullPage: true });
    await clic(adm.getByText('$50.00 se cobran para el local', { exact: true })); await clic(adm.getByRole('button', { name: 'Resolver', exact: true }));
    ok(await espera(async () => /Se cobró el depósito de \$50\.00 para el local/.test(await texto(adm))), 'el mensaje dice cuánto y a quién');
    const auditada = (k, act) => sql(`select count(*) from audit_entries where action = '${act}' and target_id = '${k.op}' and actor_id = '${ADM.id}' and after->>'monto' = '$50.00'`);
    ok(pago(k1.num) === 'captured:5000:0' && auditada(k1, 'transacciones.cobrar') === '1', 'se cobró, y queda en la auditoría como dinero');
    // Se cortó a la mitad: la decisión quedó escrita y el caso abierto. Lo contrario no pasa; repetirla la termina, sin otra auditoría de dinero.
    sql(`update operations set status_detail = 'resuelta', details = details || '{"a_favor":"cliente","a_favor_caso":"${k2.q}"}'::jsonb where id = ${k2.op}`);
    await adm.goto(`${B}/admin/colas?cola=sop&caso=${k2.q}`); r = await accion(adm, 'decidirSop', [k2.q, 'Lo revisamos con el local.', null, null, null, 'local', vio(k2)]); ok(r?.ok === false && pago(k2.num).startsWith('held:'), 'lo ya decidido no se cambia a mitad');
    const dos = await Promise.all([1, 2].map(() => accion(adm, 'decidirSop', [k2.q, 'Lo revisamos con el local.', null, null, null, 'cliente', vio(k2)])));
    ok(dos.filter((x) => x?.ok).length === 1 && /volvió al cliente/.test(dos.find((x) => x?.ok).mensaje) && pago(k2.num).startsWith('released:') && sql(`select status from queue_items where id = ${k2.q}`) === 'decided', 'reintentar la termina, una sola vez aunque sean dos toques');
    ok(!err.length, `sin errores de página (${err.join(' | ').slice(0, 200)})`);
    console.log(`\n✓ noche-monto: ${n}`);
  } catch (e) { console.error('\n✗ noche-monto:', e.message); process.exitCode = 1; }
  finally { sql(`update operations set status = 'cancelled', cancelled_by = 'system', door_code = null where business_id = '${N}' and status in ('pending', 'change_proposed', 'confirmed')`); sql(`update staff_members set status = 'removed' where user_id in (select id from users where last_name = 'Monto' and first_name in ('Admin', 'Soporte'))`); await br.close(); }
})();
