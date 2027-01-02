// CTA-2 (decisión DE) · Borrar la cuenta con un negocio y pasar el negocio a otra persona, por las PANTALLAS de verdad (390 y 1360, ES y EN).
//  1 · El dueño de la semilla (5705550133), con un pedido en curso: el paso 2 de borrar dice sus negocios, lo que tiene en curso y lo que escribió, con los números
//      de la base; también con el borrado ya programado.
//  2 · Una persona sin nada (cuenta nueva): ninguna de esas filas.
//  3 · Pasar un negocio de punta a punta (negocio y personas propios de la corrida): pedir con código, el estado, el aviso del panel, otra cuenta no ve de qué
//      negocio es, sin sesión manda a entrar, aceptar (antes, cuántos entran; después, sus nombres), cancelar, pedir otra vez, la cola del equipo (el aviso que no
//      salió, las dos cuentas), aplicarlo, «terminado» para quien lo dio y confirmar la cuenta de cobro.
//  5 · El equipo rechaza el de otro negocio: las dos personas leen el motivo elegido, nunca la nota; la historia en Negocio 360°; y quitar la pausa por cambio de dueño.
// Nada se borra: al final sus negocios quedan cerrados, sus teléfonos sueltos y lo de la semilla como estaba. Uso: node pruebas/e2e/borrar-y-pasar.cjs
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const crypto = require('crypto');
const { cargar } = require('../lib/ts-servidor.cjs');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B, OUT = ENT.OUT, DUENO = '5705550133', ID = crypto.randomBytes(3).toString('hex');
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return r.json().catch(() => ({})); }, [u, b]);
const entrar = async (p, t) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${t}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: t }); await api(p, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await dormir(250); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await texto(l.page()).catch(() => '')).slice(0, 300)); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f().catch(() => false)) return true; await dormir(300); } return false; };
const contiene = (p, t, ms) => espera(async () => (t instanceof RegExp ? t.test(await texto(p)) : (await texto(p)).includes(t)), ms);
const boton = (p, t) => p.locator('button, [role=button]').filter({ hasText: new RegExp(`^${t}$`) });
const M = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }, D = { viewport: { width: 1360, height: 900 }, locale: 'es-US' };

(async () => {
  const CIF = cargar('apps/web/lib/cifrado.ts');
  const U = sql(`select id from users where phone = '+1${DUENO}'`), ANTES = sql(`select coalesce(delete_at::text, '') || '|' || coalesce(delete_reason, '') from users where id = '${U}'`);
  if (!U) throw new Error('falta el dueño de la semilla');
  const T = { da: telefonoLibre('5705556'), re: telefonoLibre('5705557'), ot: telefonoLibre('5705558'), ad: telefonoLibre('5705559') };
  const persona = (t, nombre, apellido) => sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${t}', now(), '${nombre}', '${apellido}', 'hzl', 'es', true) returning id`);
  const P = { da: persona(T.da, 'Dalia', `Pasa${ID}`), re: persona(T.re, 'Remo', `Pasa${ID}`), ot: persona(T.ot, 'Otto', `Pasa${ID}`), ad: persona(T.ad, 'Ada', `Pasa${ID}`) };
  const NEG = `pasar-${ID}`, NEG2 = `pasar2-${ID}`, NOMBRE2 = `Tienda Traspaso ${ID}`, PANEL = `Nora Panel${ID}`, PUERTA = `Pablo Puerta${ID}`, NOTA = `Nota interna ${ID}`, NOMBRE = `Bodega Traspaso ${ID}`, NUM = String(900000000 + Math.floor(Math.random() * 99999999));
  sql(`insert into businesses (id, city_id, category_id, name, status, owner_user_id) values ('${NEG}', 'hzl', 'NEG-FOOD', '${NOMBRE}', 'active', '${P.da}');
       insert into business_members (business_id, user_id, kind, status, display_name, phone, panel_access) values ('${NEG}', '${P.da}', 'owner', 'active', 'Dalia', '+1${T.da}', '{all}');
       insert into staff_members (user_id, role, cities, status, added_by) values ('${P.ad}', 'admin', '{}', 'active', '${P.ad}');
       insert into staff_mfa_pruebas (phone, note) values ('+1${T.ad}', 'borrar-y-pasar · Admin') on conflict do nothing;`);
  // El segundo negocio (el que se rechaza) y, en el primero, alguien del panel y alguien de la puerta.
  sql(`insert into businesses (id, city_id, category_id, name, status, owner_user_id) values ('${NEG2}', 'hzl', 'NEG-FOOD', '${NOMBRE2}', 'active', '${P.da}');
       insert into business_members (business_id, user_id, kind, status, display_name, phone, panel_access) values ('${NEG2}', '${P.da}', 'owner', 'active', 'Dalia', '+1${T.da}', '{all}');
       insert into business_members (business_id, kind, status, display_name, panel_access) values ('${NEG}', 'staff', 'active', '${PANEL}', '{ord}');
       insert into door_staff (business_id, city_id, display_name, phone_enc, phone_hash, phone_last4, invite_code, invite_expires_at) values ('${NEG}', 'hzl', '${PUERTA}', decode('${CIF.cifrar('+1' + T.ot).toString('hex')}', 'hex'), '${CIF.huella('+1' + T.ot)}', '${T.ot.slice(-4)}', '${[...crypto.randomBytes(6)].map((x) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 32]).join('')}', now() + interval '1 day');
       update door_staff set status = 'active', user_id = '${P.ot}', accepted_at = now(), invite_code = null, invite_expires_at = null where business_id = '${NEG}';`);
  const fila = (campo) => sql(`select ${campo} from negocio_traspasos where business_id = '${NEG}' order by id desc limit 1`);
  const br = await chromium.launch(), err = [];
  const nueva = async (cfg, tel, lang) => {
    const c = await br.newContext(cfg), p = await c.newPage();
    p.on('pageerror', (e) => err.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load|404|pexels|ERR_/.test(m.text())) err.push('console: ' + m.text()); });
    if (tel) await entrar(p, tel);
    if (lang) await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]);
    return p;
  };
  const foto = (p, k) => p.screenshot({ path: `${OUT}/byp-${k}.png`, fullPage: true });
  const sinDesborde = async (p, m) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${m}: nada se sale de ancho`);
  const paso2 = async (p, en) => { await p.goto(B + '/cuenta/ajustes/borrar'); await clic(boton(p, en ? 'Continue' : 'Seguir')); return contiene(p, en ? 'What goes with your account' : 'Lo que se va con tu cuenta'); };
  try {
    console.log('1 · Borrar con un negocio y algo en curso');
    sql(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, confirmed_at)
         values ('${NUM}', 'order', 'hzl', '${NEG}', '${U}', 'confirmed', 'pickup', now() + interval '2 hours', '{}', 1200, 1200, 'local', gen_random_uuid(), true, now())`);
    const suyos = sql(`select b.name from business_members m join businesses b on b.id = m.business_id where m.user_id = '${U}' and m.kind = 'owner' and m.status = 'active' and b.status not in ('merged', 'closed')
      and not exists (select 1 from business_members o where o.business_id = b.id and o.kind = 'owner' and o.status = 'active' and o.user_id is distinct from m.user_id)`).split('\n').filter(Boolean);
    const monedas = Number(sql(`select coalesce((select coins from community_profiles where user_id = '${U}'), 0)`)), posts = Number(sql(`select count(*) from com_posts where author_user_id = '${U}' and status = 'visible'`));
    ok(suyos.length > 0, 'el dueño de la semilla tiene negocio');
    for (const [k, cfg] of [['390', M], ['1360', D]]) {
      const p = await nueva(cfg, DUENO);
      ok(await paso2(p) && /Borrar mi cuenta · To'Latino/.test(await p.title()), `${k}: el paso 2 y su título`);
      const t = await texto(p);
      ok(suyos.every((x) => t.includes(x)) && t.includes('se queda sin dueño') && !!(await vis(boton(p, 'Pasarlo a otra persona').or(boton(p, 'Ver el traspaso')))), `${k}: sus negocios, qué les pasa y pasarlos`);
      ok(t.includes('Lo que tienes en curso') && (t.includes(NUM) || /Ver los otros \d+/.test(t)), `${k}: lo que tiene en curso`);
      ok((monedas === 0) === !/Pierdes tus? [\d,]*\s?moneda/.test(t) && (posts === 0 || new RegExp(`${posts.toLocaleString('en-US')} publicaci`).test(t)), `${k}: publicaciones y monedas con su número`);
      await sinDesborde(p, k); await foto(p, `borrar-es-${k}`);
      await p.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
      ok(await paso2(p, true) && /Delete my account · To'Latino/.test(await p.title()) && (await texto(p)).includes('it is left without an owner'), `${k}: en inglés`);
      await foto(p, `borrar-en-${k}`);
      await p.context().addCookies([{ name: 'tl_lang', value: 'es', url: B }]);
      sql(`update users set delete_at = now() + interval '30 days', delete_reason = 'uso' where id = '${U}'`);
      await p.goto(B + '/cuenta/ajustes/borrar');
      ok(await contiene(p, 'Tu cuenta se borra el') && (await texto(p)).includes(suyos[0]) && (await texto(p)).includes('Ya no recibe clientes'), `${k}: con el borrado programado también se ve`);
      await foto(p, `borrar-programado-${k}`);
      sql(`update users set delete_at = null, delete_reason = null where id = '${U}'`);
      await p.context().close();
    }

    console.log('2 · Una persona sin nada');
    const o = await nueva(M, T.ot);
    ok(await paso2(o), 'llega al paso 2');
    const to = await texto(o);
    ok(!/Tus? negocios?\b/.test(to) && !to.includes('Lo que tienes en curso') && !to.includes('Se quita lo que escribiste') && !/Pierdes tu/.test(to), 'sin negocio, pedidos, textos ni monedas no sale ninguna de esas filas');
    await foto(o, 'borrar-sin-nada-390');

    console.log('3 · Pasar el negocio');
    const da = await nueva(M, T.da), URL_P = `${B}/cuenta/ajustes/negocio/${NEG}/pasar`;
    const pide = async (p, tel, neg = NEG) => {
      await p.goto(`${B}/cuenta/ajustes/negocio/${neg}/pasar`); await contiene(p, '¿A quién se lo pasas?'); ok((await texto(p)).includes('Qué verá el nuevo dueño') && (await texto(p)).includes('No verá lo que cobraste'), 'quien lo pasa lee antes qué verá el nuevo dueño'); await foto(p, 'pasar-antes-390');
      await (await vis(p.getByPlaceholder('(570) 555-0100'))).fill(tel); sql('delete from otp_codes'); await clic(boton(p, 'Mandarme el código'));
      await p.getByText(/Sandbox: el código es \d{6}/).first().waitFor();
      const c = (await texto(p)).match(/el código es (\d{6})/)[1];
      await (await vis(p.getByPlaceholder('482913'))).fill(c); await clic(boton(p, 'Pasar el negocio'));
      if (!(await contiene(p, 'Esperando que lo acepten'))) throw new Error('el pedido no quedó: ' + (await texto(p)).slice(0, 400));
      // El código del enlace solo sale en el SMS (en la base está su huella): la prueba pone la huella de uno que conoce.
      const k = crypto.randomBytes(12).toString('base64url');
      sql(`update negocio_traspasos set code_hash = '${CIF.huella(k)}' where business_id = '${neg}' and status = 'offered'`);
      return k;
    };
    let k = await pide(da, T.ot);
    const conCuenta = (await texto(da)).replace(T.ot.slice(-4), '####');
    ok(conCuenta.includes('Teléfono que termina en ####') && !conCuenta.includes('Otto'), 'el pedido dice solo los 4 últimos, no el nombre');
    await foto(da, 'pasar-pedido-390');
    const libre = telefonoLibre('5705554');
    await clic(boton(da, 'Cancelar el traspaso')); await clic(da.locator('[role=dialog]').locator('button, [role=button]').filter({ hasText: /^Cancelar el traspaso$/ }));
    ok(await contiene(da, 'Se canceló') && fila('status') === 'canceled', 'cancela y lo dice');
    k = await pide(da, libre);
    const sinCuenta = (await texto(da)).replace(libre.slice(-4), '####'), limpio = (t) => t.replace(/Tu último traspaso.*/, '').replace(/\d{1,2}:\d{2}/g, '').replace(/ ES (\d+ )?DP /, ' '); // la campana cuenta el aviso de la cancelación de antes
    ok(limpio(sinCuenta) === limpio(conCuenta), 'con un teléfono sin cuenta la pantalla dice lo mismo');
    await clic(boton(da, 'Cancelar el traspaso')); await clic(da.locator('[role=dialog]').locator('button, [role=button]').filter({ hasText: /^Cancelar el traspaso$/ }));
    await contiene(da, 'Se canceló');
    k = await pide(da, T.re);
    await da.goto(`${B}/panel/${NEG}/hoy`); ok(await contiene(da, 'Traspaso en curso'), 'el panel dice «Traspaso en curso»'); await foto(da, 'panel-aviso-390');
    const fuera = await nueva(M); await fuera.goto(`${B}/traspaso/${k}`);
    ok(new URL(fuera.url()).pathname === '/entrar' && new URL(fuera.url()).searchParams.get('volver') === `/traspaso/${k}`, 'sin sesión: a entrar y volver');
    await o.goto(`${B}/traspaso/${k}`);
    ok(await contiene(o, 'Este enlace no sirve') && !(await texto(o)).includes(NOMBRE), 'con otro teléfono: no sirve y no dice de qué negocio es'); await foto(o, 'recibir-otro-390');
    const html = await (await o.request.get(`${B}/traspaso/${k}`)).text();
    ok(/name="robots" content="noindex/.test(html) && /name="referrer" content="no-referrer"/.test(html), 'noindex y sin referrer');
    const re = await nueva(D, T.re, 'en'); await re.goto(`${B}/traspaso/${k}`);
    ok(await contiene(re, `wants to hand you ${NOMBRE}`), 'quien recibe lo ve, en inglés'); await foto(re, 'recibir-en-1360');
    await re.context().addCookies([{ name: 'tl_lang', value: 'es', url: B }]); await re.goto(`${B}/traspaso/${k}`);
    ok(await contiene(re, `quiere pasarte ${NOMBRE}`), 'y en español'); await foto(re, 'recibir-es-1360'); await sinDesborde(re, 'recibir');
    const antes = await texto(re);
    ok(antes.includes('Ves los pedidos y citas que siguen abiertos') && antes.includes('No ves lo que cobró ni lo que llegó a su banco'), 'quien recibe lee qué ve de antes y qué no');
    ok(/Entran al panel 1 persona/.test(antes) && /Escanean en la puerta 1 persona/.test(antes) && !antes.includes(PANEL) && !antes.includes(PUERTA), 'antes de aceptar: cuántos entran, sin sus nombres');
    const crudo = await (await re.request.get(`${B}/traspaso/${k}`)).text();
    ok(!crudo.includes(PANEL) && !crudo.includes(PUERTA), 'ni en lo que manda el servidor');
    await re.setViewportSize({ width: 390, height: 844 }); await sinDesborde(re, 'recibir 390'); await foto(re, 'recibir-es-390'); await re.setViewportSize({ width: 1360, height: 900 });
    await clic(boton(re, 'Aceptar el negocio'));
    ok(await contiene(re, `Aceptaste recibir ${NOMBRE}`) && fila('status') === 'accepted' && sql(`select owner_user_id from businesses where id = '${NEG}'`) === P.da, 'acepta y el dueño todavía es el mismo');
    ok(await contiene(re, PANEL) && await contiene(re, PUERTA), 'al aceptar ve los nombres'); await foto(re, 'recibir-aceptado-1360');
    await re.setViewportSize({ width: 390, height: 844 }); await sinDesborde(re, 'aceptado 390'); await foto(re, 'recibir-aceptado-390'); await re.setViewportSize({ width: 1360, height: 900 });
    await da.goto(URL_P); ok(await contiene(da, 'Ya lo aceptaron') && (await texto(da)).includes('SE APRUEBA'), 'el dueño ve que lo aceptaron y desde cuándo se aprueba'); await foto(da, 'pasar-aceptado-390');

    console.log('4 · El equipo y la cuenta de cobro');
    sql(`insert into stripe_accounts (business_id, stripe_account_id, simulated, status, charges_enabled, payouts_enabled, bank_last4) values ('${NEG}', 'acct_sim_${ID}', true, 'enabled', true, true, '6789')`);
    const caso = sql(`select q.id from queue_items q join sensitive_changes x on q.subject_kind = 'sensitive_change' and q.subject_id = x.id where x.target_id = '${NEG}' and x.status = 'pending' limit 1`);
    const ad = await nueva(D, T.ad); await ad.goto(`${B}/admin/colas?cola=cambio&caso=${caso}`);
    ok(await contiene(ad, 'El dueño, con su código por SMS') && await contiene(ad, 'Desde el') && await contiene(ad, `acct_sim_${ID}`), 'la cola: las dos confirmaciones, desde cuándo y la cuenta de cobro'); await foto(ad, 'cola-1360');
    ok(/CUENTA DEL DUEÑO HOY\s*Activa/i.test(await texto(ad)) && /CUENTA DEL NUEVO DUEÑO\s*Activa/i.test(await texto(ad)), 'la cola: cómo está la cuenta de cada quien');
    sql(`update negocio_traspasos set owner_notified_at = null where business_id = '${NEG}' and status = 'accepted'`);
    const ad4 = await nueva(M, T.ad);
    for (const [p, w] of [[ad, 1360], [ad4, 390]]) { await p.goto(`${B}/admin/colas?cola=cambio&caso=${caso}`); ok(await contiene(p, 'No pudimos avisar al dueño'), `la cola, ${w}: dice que el aviso no salió`); await sinDesborde(p, `cola ${w}`); await foto(p, `cola-sin-aviso-${w}`); }
    sql(`update negocio_traspasos set owner_notified_at = now() - interval '73 hours' where business_id = '${NEG}' and status = 'accepted'`);
    await ad.reload(); await contiene(ad, 'SE PUEDE APLICAR');
    await clic(boton(ad, 'Aplicar cambio')); await ad.locator('textarea').last().fill('Revisado con las dos personas'); await clic(boton(ad, 'Aplicar').last());
    ok(await contiene(ad, 'ya cobra por la app') && sql(`select owner_user_id from businesses where id = '${NEG}'`) === P.da, 'con cuenta de cobro no se aplica, y dice por qué'); await foto(ad, 'cola-cobra-1360');
    sql(`delete from stripe_accounts where business_id = '${NEG}'`);
    await ad.reload(); await contiene(ad, 'SE PUEDE APLICAR'); await clic(boton(ad, 'Aplicar cambio')); await ad.locator('textarea').last().fill('Revisado con las dos personas'); await clic(boton(ad, 'Aplicar').last());
    ok(await espera(async () => sql(`select owner_user_id from businesses where id = '${NEG}'`) === P.re), 'un Admin lo aplica y cambia el dueño');
    sql(`insert into stripe_accounts (business_id, stripe_account_id, simulated, status, charges_enabled, payouts_enabled, bank_last4) values ('${NEG}', 'acct_sim_${ID}', true, 'enabled', true, true, '6789'); insert into payout_holds (business_id, cause, reason) values ('${NEG}', 'traspaso', 'prueba')`);
    const da2 = await nueva(D, T.da);
    for (const [p, w] of [[da, 390], [da2, 1360]]) { await p.goto(URL_P); ok(await contiene(p, 'Ya no es tuyo') && (await texto(p)).includes('Remo P.') && !(await texto(p)).includes('¿A quién se lo pasas?'), `quien lo dio, ${w}: terminado, a quién y cuándo`); await sinDesborde(p, `terminado ${w}`); await foto(p, `pasar-terminado-${w}`); }
    await re.goto(`${B}/panel/${NEG}/cobros`);
    ok(await contiene(re, 'están en pausa porque cambió de dueño') && await contiene(re, 'Las ventas y las devoluciones siguen igual') && !(await texto(re)).includes('retenidos por To’Latino'), 'Cobros: la pausa, dicha una vez'); await foto(re, 'cobros-pausa-1360');
    await clic(boton(re, 'Confirmar que es mía'));
    ok(await espera(async () => sql(`select payouts_paused from stripe_accounts where business_id = '${NEG}'`) === 'f') && await espera(async () => !(await texto(re)).includes('están en pausa')), 'la confirma y los envíos siguen');

    console.log('5 · Rechazar, la historia y la pausa desde el equipo');
    sql(`insert into stripe_accounts (business_id, stripe_account_id, simulated) values ('${NEG2}', 'acct_sim_2${ID}', true)`);
    for (const [p, w] of [[da, 390], [da2, 1360]]) { await p.goto(URL_P.replace(NEG, NEG2)); ok(await contiene(p, 'Este negocio ya cobra por la app'), `Pasar mi negocio, ${w}: si ya cobra por la app, lo dice y no deja pedirlo`); await sinDesborde(p, `pasar cobra ${w}`); await foto(p, `pasar-cobra-${w}`); }
    sql(`delete from stripe_accounts where business_id = '${NEG2}'`);
    k = await pide(da, T.re, NEG2); await re.goto(`${B}/traspaso/${k}`); await clic(boton(re, 'Aceptar el negocio')); await contiene(re, `Aceptaste recibir ${NOMBRE2}`);
    const caso2 = sql(`select q.id from queue_items q join sensitive_changes x on q.subject_kind = 'sensitive_change' and q.subject_id = x.id where x.target_id = '${NEG2}' and x.status = 'pending' limit 1`);
    for (const [p, w] of [[ad4, 390], [ad, 1360]]) {
      await p.goto(`${B}/admin/colas?cola=cambio&caso=${caso2}`); await clic(boton(p, 'Rechazar'));
      ok(await contiene(p, /LO QUE VEN LAS DOS PERSONAS/i) && (await texto(p)).includes('Lo que escribas abajo solo lo ve el equipo'), `rechazar, ${w}: dice qué ve cada quien`);
      // 24 dic · Una vez, en computadora, lo escrito apareció vacío (no se pudo repetir en ~75 intentos): se comprueba que sigue y, si no, si el campo es otro.
      const campo = await p.locator('textarea').last().elementHandle(); await p.locator('textarea').last().fill(NOTA); await dormir(600);
      const quedo = await p.locator('textarea').last().inputValue();
      ok(quedo === NOTA, `rechazar, ${w}: lo que escribe el equipo no se borra${quedo === NOTA ? '' : ` (quedó «${quedo}»; el campo ${await campo.evaluate((x) => x.isConnected) ? 'es el mismo' : 'se volvió a montar'})`}`);
      await sinDesborde(p, `rechazar ${w}`); await foto(p, `rechazar-${w}`);
    }
    ok(await boton(ad, 'Confirmar').last().evaluate((x) => x.disabled || x.getAttribute('aria-disabled') === 'true'), 'sin elegir el motivo no se puede confirmar');
    await clic(ad.getByText('Los datos del negocio no coinciden', { exact: true })); await clic(boton(ad, 'Confirmar'));
    ok(await espera(async () => sql(`select status from negocio_traspasos where business_id = '${NEG2}' order by id desc limit 1`) === 'rejected'), 'queda rechazado');
    const avisos = () => sql(`select user_id || '|' || row_to_json(n)::text from notifications n where tpl = 'traspaso_rechazado' and ref_id = '${NEG2}'`).split('\n').filter(Boolean);
    ok(await espera(async () => avisos().length === 2) && [P.da, P.re].every((u) => avisos().some((x) => x.startsWith(u))) && avisos().every((x) => x.includes('los datos del negocio no coinciden') && !x.includes(NOTA)), 'las dos personas leen el motivo elegido y nunca la nota');
    ok(sql(`select count(*) from sensitive_changes where target_id = '${NEG2}' and decision_reason = '${NOTA}'`) === '1', 'la nota queda para el equipo');
    sql(`insert into payout_holds (business_id, cause, reason) values ('${NEG}', 'traspaso', 'prueba')`);
    for (const [p, w] of [[ad4, 390], [ad, 1360]]) {
      await p.goto(`${B}/admin/negocios/${NEG}?tab=equipo`);
      ok(await contiene(p, /TRASPASOS · 3\b/) && (await texto(p)).includes('APLICADO') && (await texto(p)).includes('Lo decidió Ada') && (await texto(p)).includes('Lo canceló el dueño'), `360°, ${w}: la historia de traspasos`); await sinDesborde(p, `360 ${w}`); await foto(p, `n360-traspasos-${w}`);
      await p.goto(`${B}/admin/negocios/${NEG}?tab=din`);
      ok(await contiene(p, 'por cambio de dueño. Vuelven cuando') && !!(await vis(boton(p, 'Quitar la pausa por cambio de dueño'))), `Dinero, ${w}: la causa y su botón`); await sinDesborde(p, `dinero ${w}`); await foto(p, `n360-pausa-${w}`);
    }
    await clic(boton(ad, 'Quitar la pausa por cambio de dueño')); await ad.locator('textarea').last().fill('Lo confirmó por Soporte'); await clic(boton(ad, 'Quitar la pausa'));
    ok(await espera(async () => sql(`select count(*) from payout_holds where business_id = '${NEG}' and released_at is null`) === '0') && sql(`select count(*) from audit_entries where target_id = '${NEG}' and action = 'negocio.pagos.reanudar' and reason = 'Lo confirmó por Soporte'`) === '1' && await espera(async () => !(await texto(ad)).includes('por cambio de dueño. Vuelven')), 'el equipo la quita, con su motivo en la auditoría');
    ok(!err.length, 'sin errores en la consola' + (err.length ? ': ' + err.slice(0, 3).join(' | ') : ''));
  } catch (e) { console.error(e); process.exitCode = 1; } finally {
    const limpia = (q) => { try { sql(q); } catch (e) { console.error('limpieza:', String(e.stderr || e.message).slice(0, 300)); process.exitCode = 1; } };
    const [cuando, razon] = ANTES.split('|');
    limpia(`update users set delete_at = ${cuando ? `'${cuando}'` : 'null'}, delete_reason = ${razon ? `'${razon}'` : 'null'} where id = '${U}'`);
    limpia(`update operations set status = 'cancelled', cancelled_at = now() where number = '${NUM}'`);
    limpia(`update negocio_traspasos set status = 'canceled', ended_at = now(), end_reason = 'prueba' where business_id in ('${NEG}', '${NEG2}') and status in ('offered', 'accepted')`);
    limpia(`update sensitive_changes set status = 'rejected', decided_at = now(), decision_reason = 'prueba' where target_id in ('${NEG}', '${NEG2}') and status = 'pending'`);
    limpia(`update queue_items set status = 'decided', decision = 'prueba', decided_at = now() where business_id in ('${NEG}', '${NEG2}') and status = 'open'`);
    limpia(`update businesses set status = 'closed' where id in ('${NEG}', '${NEG2}')`);
    limpia(`update payout_holds set released_at = now() where business_id = '${NEG}' and released_at is null`);
    limpia(`update door_staff set status = 'removed', removed_at = now(), invite_code = null where business_id = '${NEG}' and status <> 'removed'`);
    limpia(`update staff_members set status = 'removed' where user_id = '${P.ad}'`);
    limpia(`update sessions set signed_out_at = now() where user_id in ('${Object.values(P).join("','")}') and signed_out_at is null`);
    limpia(`update users set phone = '+1999' || lpad(floor(random() * 10000000)::int::text, 7, '0') where id in ('${Object.values(P).join("','")}')`);
    await br.close();
  }
  console.log(process.exitCode ? `\n✗ borrar-y-pasar (${n} antes de fallar)` : `\n✓ borrar-y-pasar: ${n} comprobaciones`);
  process.exit(process.exitCode || 0);
})();
