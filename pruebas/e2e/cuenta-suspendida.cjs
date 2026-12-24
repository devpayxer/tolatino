// 24 dic (S-92, permisos y datos personales) · Una cuenta suspendida entra solo a lo suyo: por qué, apelar, bajar sus datos, borrar la cuenta (y arrepentirse) y mirar lo que tiene
// con dinero en curso. Nada más: ni una sesión, ni otra pantalla, ni una ruta de la app. La ficha no sirve en otro dispositivo, cambiada, ni cuando la suspensión termina.
// Teléfono y computadora, ES y EN. Crea sus filas y al terminar las cierra. Guardián cuentaSuspendidaSoloLoSuyo.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const crypto = require('crypto'); const { execSync } = require('child_process');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B, OUT = ENT.S + '/cap/', S = 'sabor-dominicano', RUTA = '/entrar/suspendida', T = `susp${crypto.randomBytes(3).toString('hex')}`;
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const barrido = () => execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`);
let n = 0, mal = 0; const ok = (x, m) => { n++; if (!x) mal++; console.log(`  ${x ? '✓' : '✗'} ${m}`); };
const M = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' };

(async () => {
  const tel = telefonoLibre('5705552'), telB = telefonoLibre('5705551');
  const nueva = (t, a, l) => sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${t}', now(), '${a}', '${T}', 'hzl', '${l}', true) returning id`);
  const U = nueva(tel, 'Sara', 'es'), V = nueva(telB, 'Beto', 'en'), staff = sql(`select user_id from staff_members where status = 'active' order by added_at limit 1`);
  const sancion = (u, k, hasta) => { sql(`insert into sanctions (target_kind, target_id, city_id, kind, reason, by_staff, ends_at) values ('user', '${u}', 'hzl', '${k}', 'Motivo ${T}', '${staff}', ${hasta ? "now() + interval '14 days'" : 'null'})`); };
  const op = (num, st) => sql(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, scheduled_at, details, subtotal_cents, total_cents, tax_cents, pay_mode, client_key, is_test, sent_at, confirmed_at)
    values ('${num}', 'order', 'hzl', '${S}', '${U}', '${st}', 'pickup', now() + interval '2 hours', '{}'::jsonb, 2500, 2500, 0, 'app', gen_random_uuid(), true, now(), now()) returning id`);
  const num = () => String(700000 + crypto.randomInt(200000)), N1 = num(), N2 = num(), N3 = num(), N4 = num();
  op(N1, 'confirmed'); const O2 = op(N2, 'cancelled'); op(N3, 'done'); const O4 = op(N4, 'cancelled');
  sql(`with p as (insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, card_brand, card_last4, captured_at, simulated)
    values (${O2}, '${U}', '${S}', 'hzl', 'full', 'card', 'pi_sim_${T}', 2500, 0, 'captured', 'visa', '4242', now(), true) returning id)
    insert into refunds (payment_id, amount_cents, status, idem_key, initiated_by, reason, sent_at, last_sent_at, created_at) select id, 1200, 'pending', '${T}', 'admin', 'prueba', now() + interval '1 hour', now() + interval '1 hour', now() from p`);
  // Uno que falló y el equipo resolvió a mano: ya salió.
  sql(`with p as (insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, card_brand, card_last4, captured_at, simulated)
    values (${O4}, '${U}', '${S}', 'hzl', 'full', 'card', 'pi_sim_b${T}', 2500, 0, 'captured', 'visa', '4242', now(), true) returning id)
    insert into refunds (payment_id, amount_cents, status, idem_key, initiated_by, reason, manual_at, manual_by, manual_note) select id, 700, 'failed', '${T}-m', 'admin', 'prueba', now(), '${staff}', 'prueba' from p`);
  const br = await chromium.launch(), err = [];
  try {
    const abre = async (o = M) => { const c = await br.newContext(o), p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); await p.goto(B + '/entrar'); return p; };
    const post = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
    const verifica = async (p, t) => { sql(`delete from otp_codes where phone = '+1${t}'`); const a = await post(p, '/api/cuenta/codigo', { telefono: t }); return post(p, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); };
    const donde = async (p, u) => { await p.goto(B + u); return new URL(p.url()).pathname; };
    const galleta = async (p) => (await p.context().cookies([B + RUTA])).find((x) => x.name === 'tl_sp');

    console.log('1 · Por la pantalla: el código, el aviso y «Ver mi cuenta»');
    sancion(U, 'susp14', true); sql(`update users set status = 'suspended', status_until = now() + interval '14 days' where id = '${U}'`);
    const p = await abre();
    ok(await donde(p, RUTA) === '/entrar', 'sin probar el teléfono, no se abre');
    sql(`delete from otp_codes where phone = '+1${tel}'`);
    await p.getByPlaceholder('(570) 555-0134').fill(tel); await p.getByRole('button', { name: 'Enviarme el código' }).first().click(); await p.locator('[data-modo-pruebas] b').waitFor();
    await p.getByPlaceholder('······').fill((await p.locator('[data-modo-pruebas] b').innerText()).trim()); await p.getByRole('button', { name: 'Verificar' }).first().click();
    const ver = p.getByRole('button', { name: 'Ver mi cuenta' }).first(); await ver.waitFor(); await p.screenshot({ path: OUT + 'suspendida-entrar-390.png' });
    const g = await galleta(p);
    ok(!!g && g.httpOnly && g.sameSite === 'Strict' && g.path === RUTA && !(await p.context().cookies()).some((x) => x.name === 'tl_s'), 'una ficha solo para esa página; ninguna sesión');
    ok(sql(`select count(*) from sessions where user_id = '${U}'`) === '0', 'en la base tampoco hay sesión');
    await ver.click(); await p.getByText('Lo que tienes con dinero en curso').waitFor(); await p.screenshot({ path: OUT + 'suspendida-390.png', fullPage: true });
    const h = await p.content();
    ok(/Tu cuenta está suspendida hasta el/.test(h) && h.includes(`Motivo ${T}`), 'dice hasta cuándo y por qué');
    ok(h.includes(`Pedido ${N1}`) && h.includes(`Pedido ${N2}`) && h.includes('$12 de regreso, en camino') && !h.includes(N3), 'lo que está en curso y su reembolso; lo terminado, no');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'sin scroll de lado');

    console.log('2 · Lo demás, cerrado en el servidor');
    for (const u of ['/cuenta', '/cuenta/pedidos', '/cuenta/mensajes', '/cuenta/ajustes/privacidad/datos', '/cuenta/ajustes/borrar', '/cuenta/avisos']) ok(await donde(p, u) === '/entrar', `${u}: a entrar`);
    ok((await post(p, `/api/datos/archivo/${crypto.randomUUID()}`, {})).status === 404 && (await post(p, '/api/cuenta/perfil', { nombre: 'Otra', apellido: 'Otra' })).status >= 400, 'ni las rutas de la cuenta');
    ok(sql(`select first_name from users where id = '${U}'`) === 'Sara', 'nada cambió');

    console.log('3 · Apelar');
    await p.goto(B + RUTA); await p.locator('textarea').fill('Creo que fue un error, no escribí ese mensaje.'); await p.getByRole('button', { name: 'Enviar apelación' }).click();
    ok(await p.getByText('Tu apelación ·').waitFor({ timeout: 15000 }).then(() => true, () => false) && sql(`select count(*) from appeals where user_id = '${U}'`) === '1', 'queda enviada, una sola vez');

    console.log('4 · Bajar sus datos');
    const codigo = async () => { const t = p.getByText(/Sandbox: el código es \d{6}/); await t.waitFor(); await p.getByPlaceholder('482913').fill(/\d{6}/.exec(await t.innerText())[0]); };
    sql(`delete from otp_codes where phone = '+1${tel}'`); await p.getByRole('button', { name: 'Pedir mi archivo' }).click(); await codigo(); await p.getByRole('button', { name: 'Pedir mi archivo' }).click(); await p.getByText('Estamos armando tu archivo').waitFor();
    barrido(); await p.goto(B + RUTA); const id = sql(`select id from data_exports where user_id = '${U}'`);
    const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Bajar', exact: true }).click()]);
    ok(d.suggestedFilename() === 'tolatino-mis-datos.zip' && !(await d.failure()) && sql(`select status from data_exports where id = '${id}'`) === 'bajado', 'baja su archivo, una vez');
    const neg = sql(`insert into data_exports (user_id, business_id, is_test, status, media_key, ready_at, expires_at) values ('${U}', '${S}', true, 'listo', 'privado/exportes/${T}.zip', now(), now() + interval '1 day') returning id`);
    await p.goto(B + RUTA);
    ok((await post(p, `${RUTA}/archivo/${neg}`, {})).status === 404, 'el archivo de un negocio, no');

    console.log('5 · Borrar la cuenta y arrepentirse');
    sql(`delete from otp_codes where phone = '+1${tel}'`); await p.getByRole('button', { name: 'Borrar mi cuenta' }).click(); await codigo(); await p.screenshot({ path: OUT + 'suspendida-borrar-390.png', fullPage: true });
    await p.getByRole('button', { name: 'Borrar mi cuenta' }).click(); await p.getByText('Tu cuenta se borra el').waitFor();
    ok(sql(`select delete_at > now() + interval '29 days' from users where id = '${U}'`) === 't', 'queda para dentro de 30 días');
    await verifica(p, tel); ok(sql(`select delete_at is not null from users where id = '${U}'`) === 't', 'entrar a ver lo suyo no lo cancela solo');
    await p.goto(B + RUTA); await p.getByRole('button', { name: 'Cancelar el borrado' }).click(); await p.getByText('Tu cuenta se borra el').waitFor({ state: 'detached' });
    ok(sql(`select delete_at is null and status = 'suspended' from users where id = '${U}'`) === 't', 'se arrepiente, y sigue suspendida');

    console.log('6 · La ficha');
    const f = await galleta(p), dev = (await p.context().cookies()).find((x) => x.name === 'tl_dev');
    const con = async (valor, d2) => { const q = await abre(); await q.context().addCookies([{ ...f, value: valor }, ...(d2 ? [{ ...dev }] : [])]); const r = await donde(q, RUTA); await q.context().close(); return r; };
    ok(await con(f.value, true) === RUTA, 'en su dispositivo, sirve');
    ok(await con(f.value, false) === '/entrar', 'en otro dispositivo, no');
    ok(await con(f.value.replace(U, V), true) === '/entrar', 'con otra persona escrita, no');
    ok(await con(f.value.replace(/\.(\d{10})\./, (_, x) => `.${Number(x) + 9999}.`), true) === '/entrar', 'con la hora cambiada, no');
    sql(`insert into blocked_devices (device, user_id, reason, by_staff) values ('${dev.value}', '${U}', '${T}', '${staff}')`); ok(await donde(p, RUTA) === '/entrar', 'dispositivo bloqueado, no');
    sql(`update blocked_devices set lifted_at = now(), lifted_by = '${staff}', lift_reason = '${T}' where device = '${dev.value}'`); ok(await donde(p, RUTA) === RUTA, 'desbloqueado, otra vez');
    await p.getByRole('button', { name: 'Salir' }).click(); await p.waitForURL(B + '/**'); await p.waitForTimeout(500); ok(!(await galleta(p)) && await donde(p, RUTA) === '/entrar', '«Salir» la quita');

    console.log('7 · Cerrada del todo, en inglés y en computadora');
    sancion(V, 'ban', false); sql(`update users set status = 'banned', status_until = null where id = '${V}'`);
    const c = await abre({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2, locale: 'en-US' }); await c.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
    ok((await verifica(c, telB)).suspendida === true && await donde(c, RUTA) === RUTA, 'también puede ver lo suyo');
    await c.getByText('What you have with money in progress').waitFor(); await c.screenshot({ path: OUT + 'suspendida-1360.png', fullPage: true });
    ok(await c.getByText('To delete a closed account, write to Support.').isVisible() && !(await c.getByRole('button', { name: 'Delete my account' }).count()), 'cerrada, no se borra sola: a Soporte');
    ok(await c.getByText("Your account was closed by To'Latino").isVisible() && await c.getByText('You have no orders or refunds in progress.').isVisible(), 'en inglés, y sin nada en curso lo dice');

    console.log('8 · Termina la suspensión');
    await verifica(p, tel); ok(await donde(p, RUTA) === RUTA, 'suspendida, entra a lo suyo');
    sql(`update sanctions set ends_at = now() - interval '1 minute' where target_id = '${U}'; update users set status_until = now() - interval '1 minute', delete_at = now() + interval '20 days', delete_reason = 'otra' where id = '${U}'`);
    ok(await donde(p, RUTA) === '/entrar', 'terminada, la ficha ya no abre nada');
    const r = await verifica(p, tel); ok(r.ok && !r.suspendida && await donde(p, '/cuenta') === '/cuenta' && !(await galleta(p)), 'y entra como siempre, sin la ficha');
    ok(sql(`select status = 'active' and delete_at is null from users where id = '${U}'`) === 't', 'volver a entrar cancela el borrado que pidió estando suspendida');
    ok(!err.length, `sin errores en el navegador${err.length ? ': ' + err[0] : ''}`);
  } finally {
    sql(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'system' where user_id = '${U}' and status = 'confirmed'; update refunds set status = 'done', done_at = now() where idem_key = '${T}' and status = 'pending';
      update sanctions set lifted_at = now(), lifted_by = '${staff}' where target_id in ('${U}', '${V}') and lifted_at is null; update queue_items set status = 'decided', decided_at = now() where subject_kind = 'appeal' and status = 'open' and subject_id in (select id::text from appeals where user_id = '${U}');
      update blocked_devices set lifted_at = now(), lifted_by = '${staff}' where user_id = '${U}' and lifted_at is null; update data_exports set status = 'vencido' where user_id = '${U}' and status = 'listo'; update users set status = 'active', status_until = null where id in ('${U}', '${V}')`);
    await br.close();
  }
  console.log(`${n - mal}/${n}`); if (mal) process.exit(1); console.log('OK cuenta-suspendida');
})().catch((e) => { console.error(e); process.exit(1); });
