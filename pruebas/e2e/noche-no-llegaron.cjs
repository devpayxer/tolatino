// Seguridad · S-83 (24 dic) · Noche, por la pantalla y hasta el dinero: nadie marcó la mesa con depósito, el local dice después «No llegaron» desde su panel y al cliente se le avisa de
// verdad (avisos.ts), con su monto y su plazo entero. Los casos finos y las carreras: pruebas/e2e/noche-cuentas.cjs. Precondiciones propias (corre dos veces seguidas): sus reservas.
// Uso: node pruebas/e2e/noche-no-llegaron.cjs   (la base y el servidor de pruebas arriba).
const ENT = require('../lib/entorno.cjs'), { detalleOPagina } = require('../lib/detalle.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, L = 'la-terraza-night', CLI = '5705550422', NEG = '5705550366';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -v ON_ERROR_STOP=1 -U tolatino -d tolatino -qAt`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const barrer = () => execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`).toString(); // en la base de prueba nadie llama al barrido cada minuto
const M = [];
const mesa = () => {
  const n = 'N-' + (Date.now() % 1e9); M.push(n);
  sql(`with o as (insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, night_date, party_size, details, subtotal_cents, total_cents, deposit_cents, pay_mode, pay_status, client_key, is_test, door_code, confirmed_at)
      select '${n}', 'night', 'hzl', '${L}', u.id, 'confirmed', now() - interval '2 days', ((now() at time zone 'America/New_York') - interval '6 hours')::date - 2, 4,
             '{"k":"mesa","arrive":600,"item":"0","hold":30,"cut":360,"cover_cents":0,"after":null,"svc":{"es":"Mesa de prueba","en":"Test table"}}'::jsonb, 0, 0, 5000, 'app', 'captured', gen_random_uuid(), true, '4321', now() - interval '3 days' from users u where u.phone = '+1${CLI}' returning id, business_id, user_id, city_id)
    insert into payments (operation_id, business_id, user_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at)
      select id, business_id, user_id, city_id, 'deposit', 'card', 'pi_sim_nl_${n}', 5000, 5000, 0, 'captured', 'visa', '4242', now() - interval '3 days', now() - interval '3 days' from o`);
  sql(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, refunded_cents, card, capture_method) values ('pi_sim_nl_${n}', 5000, 0, 'acct_sim_${L}', 'succeeded', 5000, 0, 'pm_sim_visa_4242', 'manual')`);
  barrer(); return n;
};
const uno = (n, c) => sql(`select ${c} from operations o where o.number = '${n}'`);
const cobro = (n) => sql(`select p.status || '|' || p.refunded_cents from payments p join operations o on o.id = p.operation_id where o.number = '${n}'`);
const avisos = (n) => sql(`select body || '|' || push_status || '|' || sms_status from notifications where ref_kind = 'night' and ref_id = '${n}' and tpl = 'noche_duda_no'`);
const vence = (n) => sql(`update operations set details = details || jsonb_build_object('duda_vence', now() - interval '1 minute') where number = '${n}'`);
(async () => {
  const prefs = sql(`select coalesce(notif_prefs, '{}') from users where phone = '+1${CLI}'`), lang = sql(`select lang from users where phone = '+1${CLI}'`);
  sql(`update users set notif_prefs = coalesce(notif_prefs, '{}') || '{"quiet":false,"cit":false}', lang = 'es' where phone = '+1${CLI}'`); // sin horas de silencio: la prueba corre a cualquier hora
  const b = await chromium.launch(), err = [];
  const pag = async (w, h, idioma = 'es') => { const c = await b.newContext({ viewport: { width: w, height: h }, timezoneId: 'America/New_York', locale: 'es-US' }); await c.addCookies([{ name: 'tl_lang', value: idioma, url: B }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const foto = async (p, x) => { await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}noche-no-llegaron-${x}.png`, fullPage: true }); };
  const ver = async (p, n) => { await p.goto(`${B}/noche/${n}`); await p.waitForLoadState('networkidle'); return p.locator('body').innerText(); };
  try {
    const cli = await pag(390, 844), cliD = await pag(1360, 900, 'en'), neg = await pag(390, 844), negD = await pag(1360, 900);
    await entrar(cli, CLI); await entrar(cliD, CLI); await entrar(neg, NEG); await entrar(negD, NEG);
    const dice = async (p, n, que) => { await p.goto(`${B}/panel/${L}/hoy?det=noche:${n}`); await detalleOPagina(p).getByRole('button', { name: que, exact: true }).click(); };

    console.log('1 · Nadie marcó; el local dice «No llegaron»');
    const a = mesa(); ok(uno(a, 'status_detail') === 'por_aclarar', 'queda por aclarar');
    let t = await ver(cli, a); ok(/¿Fuiste\?/.test(t) && /Si el local dice que no llegaste, te avisamos/.test(t) && !/El local dice que no llegaste/.test(t), 'antes: se pregunta, y dice qué pasa si el local contesta que no');
    await dice(neg, a, 'No llegaron'); ok(await espera(() => uno(a, `details->>'fue_neg'`) === 'false'), 'el local lo dice en su panel');
    ok(await espera(() => avisos(a) !== ''), 'el cliente recibe el aviso en ese momento');
    const av = avisos(a); ok(av.split('\n').length === 1 && /Si no contestas en 48 horas, tu depósito de \$50 se queda con el local\./.test(av) && /a las \d+(:\d\d)? [AP]M/.test(av) && /toca «Sí estuve»/.test(av) && !/[{}]/.test(av), `con hora, motivo, monto y qué hacer: «${av}»`);
    barrer(); ok(Number(uno(a, `round(extract(epoch from (details->>'duda_vence')::timestamptz - now()) / 3600)`)) === 48, 'le llegó al teléfono (con «Citas y reservas» apagado también): 48 horas completas');
    t = await ver(cli, a); ok(/El local dice que no llegaste/.test(t) && /Si no contestas a más tardar el \S+ \d+ a las \d+:\d\d [AP]M, tu depósito de \$50 se queda con el local/.test(t) && !/pedimos la devolución para ti/.test(t), 'su pantalla lo dice, con la hora límite, y ya no promete la devolución');
    ok(await cli.getByRole('button', { name: 'Sí estuve' }).isVisible(), 'y tiene «Sí estuve»'); await foto(cli, 'cliente-m');
    t = await ver(cliD, a); ok(/The venue says you did not arrive/.test(t) && /the venue keeps your \$50 deposit/.test(t) && await cliD.getByRole('button', { name: 'I was there' }).isVisible(), 'en inglés, en computadora'); await foto(cliD, 'cliente-d');
    const panel = async (p) => { await p.goto(`${B}/panel/${L}/hoy?det=noche:${a}`); await p.getByText(/Dijiste que no llegaron\./).filter({ visible: true }).first().waitFor(); }; // el panel deja abierto su canal en vivo: la red nunca queda quieta
    await panel(neg); ok(/Dijiste que no llegaron\. Se lo avisamos al cliente/.test(await neg.locator('body').innerText()), 'el local ve que se le avisó y qué pasa después'); await foto(neg, 'panel-m');
    await panel(negD); await foto(negD, 'panel-d');
    barrer(); ok(uno(a, 'status_detail') === 'por_aclarar' && avisos(a).split('\n').length === 1 && cobro(a) === 'captured|0', 'antes del plazo nada se decide ni se repite');
    vence(a); barrer(); ok(uno(a, 'status_detail') === 'nollegaron' && cobro(a) === 'captured|0', 'calla con el aviso recibido: el depósito se queda con el local');
    t = await ver(cli, a); ok(/NO LLEGASTE/i.test(t) && /\$50 se quedó con el local/.test(t) && /Ayuda con la noche/.test(t), 'su pantalla lo dice y puede pedir ayuda');

    console.log('2 · «Sí estuve»');
    const c = mesa(); await dice(negD, c, 'No llegaron'); ok(await espera(() => avisos(c) !== ''), 'avisado');
    await ver(cli, c); await cli.getByRole('button', { name: 'Sí estuve' }).click(); ok(await espera(() => uno(c, 'status_detail') === 'en_ayuda'), 'va al equipo');
    ok(cobro(c) === 'captured|0' && sql(`select count(*) from help_requests h join operations o on o.id = h.operation_id where o.number = '${c}' and h.status = 'escalated'`) === '1', 'el caso queda abierto y el depósito no se mueve');

    console.log('3 · El local contesta tarde');
    const d = mesa(); await neg.goto(`${B}/panel/${L}/hoy?det=noche:${d}`); const bt = detalleOPagina(neg).getByRole('button', { name: 'No llegaron', exact: true }); await bt.waitFor(); vence(d); await bt.click();
    ok(await espera(() => uno(d, 'status_detail') === 'nadie_dijo') && uno(d, `details ? 'fue_neg'`) === 'f' && avisos(d) === '', 'con la pantalla abierta de antes: no cuenta');
    barrer(); ok(await espera(() => { barrer(); return cobro(d) === 'refunded|5000'; }), `y el depósito vuelve al cliente (${cobro(d)})`);
    ok(!err.length, 'sin errores en la página' + (err[0] ? `: ${err[0]}` : ''));
    console.log('OK noche-no-llegaron');
  } catch (x) { console.error(x); process.exitCode = 1; } finally {
    const l = M.map((n) => `'${n}'`).join(',') || `''`;
    sql(`update users set notif_prefs = '${prefs.replace(/'/g, "''")}'::jsonb, lang = '${lang}' where phone = '+1${CLI}'; update help_requests set status = 'resolved', resolved_at = now(), closed_by = 'admin', resolution = 'Prueba' where operation_id in (select id from operations where number in (${l})) and status <> 'resolved';
      update queue_items set status = 'decided' where subject_kind = 'help_request' and status = 'open' and subject_id in (select h.id::text from help_requests h join operations o on o.id = h.operation_id where o.number in (${l}))`);
    await b.close();
  }
})();
