// 31 dic (MF) · Cliente nuevo, sección 7 (cliente.limpio encendido), en teléfono 390 y computadora 1440: Ayuda con cuenta y sin cuenta · escribirle a una persona y leer la respuesta ·
// reportar un problema · el Centro de ayuda y un artículo · El Compa, con su aviso de IA y «Con una persona» siempre · pasar y recibir un negocio (otro teléfono no ve de cuál es; no
// quererlo; aceptarlo) · recuperar · recomendar · publicar un negocio de punta a punta · en inglés · y apagado, lo de siempre.
// Cada cosa se comprueba en la base. Deja el interruptor como estaba, y sus negocios quedan cerrados. Uso: node pruebas/e2e/ayuda-negocio-limpio.cjs
const ENT = require('../lib/entorno.cjs'), { medios } = require('../lib/negocio-nuevo.cjs'); // medios: aquí no hay nginx que sirva las fotos
const { chromium } = require('playwright'); const { execSync } = require('child_process'), crypto = require('crypto');
const { hidratado } = require('../lib/hidratado.cjs'), { cargar } = require('../lib/ts-servidor.cjs'), { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B, OUT = ENT.S + '/cap/', FP = ENT.rec('fotos') + '/', FL = 'cliente.limpio', ID = crypto.randomBytes(3).toString('hex');
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, t) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${t}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: t }); await api(p, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await Promise.resolve().then(f).catch(() => false)) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (t instanceof RegExp ? t.test(await texto(p)) : (await texto(p)).includes(t)), ms);
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { let x = null; await espera(async () => (x = await vis(l)) && await x.isEnabled()); if (!x) throw new Error('no visible: ' + l + ' · la página dice: ' + (await texto(l.page())).slice(0, 500)); await x.click(); };
// 31 dic · Los datos de la página traen la hora en milisegundos (13 cifras) y a veces lleva un «4242» (pasó a las 09:49:02.42 UTC). Se quita solo ese
// número entero, a menos de un día de ahora: una tarjeta tiene 16 cifras y va igual si aparece.
const sinReloj = (t) => t.replace(/(?<!\d)\d{13}(?!\d)/g, (x) => (Math.abs(+x - Date.now()) < 864e5 ? '' : x));
const caja = (p) => hidratado(p.getByRole('textbox', { name: 'Escríbele a El Compa' })); // lo escrito antes de que React conecte la caja se pierde, y «Enviar» se queda apagado
const btn = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' });
const IA = 'El Compa es una IA y puede equivocarse. Lo que mueve dinero o cambia tu cuenta lo revisa una persona.';

(async () => {
  const CIF = cargar('apps/web/lib/cifrado.ts'), antes = sql(`select enabled from feature_flags where key = '${FL}'`), pon = (x) => sql(`update feature_flags set enabled = ${x} where key = '${FL}'`);
  const T = { da: telefonoLibre('5705556'), re: telefonoLibre('5705557'), ot: telefonoLibre('5705558'), nu: telefonoLibre('5705559') };
  const alta = (t, a, b) => sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${t}', now(), '${a}', '${b}', 'hzl', 'es', true) returning id`);
  const U = { da: alta(T.da, 'Dalia', `Siete${ID}`), re: alta(T.re, 'Remo', `Siete${ID}`), ot: alta(T.ot, 'Otto', `Siete${ID}`) }, NEG = `siete-${ID}`, NOMBRE = `Bodega Siete ${ID}`, PANEL = `Nora Panel${ID}`;
  sql(`insert into businesses (id, city_id, category_id, name, status, owner_user_id) values ('${NEG}', 'hzl', 'NEG-FOOD', '${NOMBRE}', 'active', '${U.da}');
       insert into business_members (business_id, user_id, kind, status, display_name, phone, panel_access) values ('${NEG}', '${U.da}', 'owner', 'active', 'Dalia', '+1${T.da}', '{all}');
       insert into business_members (business_id, kind, status, display_name, panel_access) values ('${NEG}', 'staff', 'active', '${PANEL}', '{ord}');`);
  pon(true);
  const br = await chromium.launch(), fallos = [];
  const persona = async (tel, w) => { const c = await br.newContext({ viewport: { width: w, height: w < 700 ? 844 : 1000 }, isMobile: w < 700, hasTouch: w < 700, deviceScaleFactor: w < 700 ? 2 : 1 }); await medios(c); const p = await c.newPage(); p.on('pageerror', (e) => fallos.push(e.message)); if (tel) await entrar(p, tel); return p; };
  const foto = (p, k) => p.screenshot({ path: `${OUT}l7-${k}-${p.viewportSize().width}.png`, fullPage: true });
  const bien = async (p, k) => { const w = p.viewportSize().width; ok(await espera(async () => await p.locator('[data-lc]').count() > 0 && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)), `${k}: pantalla nueva, sin desborde (${w})`); await foto(p, k); };
  try {
    const o = await persona(T.ot, 390), od = await persona(T.ot, 1440), x = await persona(null, 390);
    console.log('1 · Ayuda');
    await x.goto(`${B}/soporte`); ok(await contiene(x, 'Entra para ver tus casos.') && !!(await vis(x.getByText('Entrar', { exact: true }))), 'sin cuenta: la ayuda, y entrar para ver tus casos'); await bien(x, 'ayuda-sin');
    for (const p of [o, od]) { await p.goto(`${B}/soporte`); ok(await contiene(p, 'Pregúntale a El Compa') && await contiene(p, 'Centro de ayuda'), 'la ayuda: El Compa y el Centro'); await bien(p, 'ayuda'); }
    await o.goto(`${B}/soporte?nuevo=1`); ok(await btn(o, 'Escoge de qué se trata').isDisabled(), 'escribirnos: el botón dice qué falta');
    ok(await o.locator('[data-tema]').count() === 8 && !(await texto(o)).includes('llama al 911'), 'los 8 temas, sin nada marcado'); await o.locator('[data-tema="seguridad"]').click(); ok((await texto(o)).includes('Si estás en peligro ahora, llama al 911.'), '«Me siento en riesgo…» dice lo del 911'); await o.goto(`${B}/soporte?nuevo=1`);
    await clic(o.getByText('Mi cuenta', { exact: true })); ok(await espera(() => btn(o, 'Cuéntanos qué pasó').isDisabled()), 'y lo siguiente que falta'); await o.locator('textarea').fill(`No me llega el aviso ${ID}`); await foto(o, 'escribir');
    await clic(btn(o, 'Enviar')); ok(await espera(() => sql(`select count(*) from support_cases where user_id = '${U.ot}'`) === '1'), 'el caso queda en la base');
    ok(await contiene(o, /TK-\d+/), 'y dice su número'); await bien(o, 'caso'); const TK = (await texto(o)).match(/TK-\d+/)[0]; await od.goto(`${B}/soporte?caso=${TK}`); ok(await contiene(od, `No me llega el aviso ${ID}`), 'en la computadora se lee el mismo caso'); await bien(od, 'caso');
    await x.goto(`${B}/soporte?caso=${TK}`); ok(!(await texto(x)).includes(ID), 'sin su cuenta, no se lee');
    await o.goto(`${B}/soporte/reportar`); await o.locator('textarea').fill(`La pantalla se queda blanca ${ID}`); await clic(btn(o, 'Enviar')); ok(await contiene(o, 'Recibimos tu reporte') && sql(`select count(*) from support_cases where user_id = '${U.ot}'`) === '2', 'reportar un problema abre otro caso'); await bien(o, 'reportar');
    for (const p of [x, od]) { await p.goto(`${B}/ayuda`); const tema = p.locator('a[href^="/ayuda?t="]'); ok(await contiene(p, 'Temas') && await tema.count() > 0, 'el Centro: sus temas'); { const L = await p.locator('[data-screen-label="Ayuda · lo que más preguntan"] a').evaluateAll((z) => z.map((e) => e.getAttribute('href'))); ok(L.length === 6 && L.every((h) => sql(`select count(*) from help_articles where slug = '${h.split('/').pop()}' and status = 'live' and audience = 'vecino'`) === '1'), 'lo que más nos preguntan: seis, y cada una abre un artículo que existe'); } await bien(p, 'centro'); await tema.first().click(); ok(await espera(async () => p.url().includes('?t=') && await p.locator('a[href^="/ayuda/"]').count() > 0), 'y cada tema abre sus artículos'); await bien(p, 'centro-tema'); }
    await x.goto(`${B}/ayuda?q=zzzzqq`); await bien(x, 'centro-nada'); await x.goto(`${B}/ayuda/soporte`); ok(await contiene(x, 'Actualizado el'), 'un artículo dice cuándo se actualizó'); await bien(x, 'articulo');

    console.log('2 · El Compa');
    for (const p of [x, o, od]) { await p.goto(`${B}/soporte/compa`); ok(await contiene(p, IA) && !!(await vis(p.locator('a[href="/ayuda/privacidad-de-el-compa"]'))) && !!(await vis(btn(p, 'Con una persona'))), 'dice que es una IA, enlaza su privacidad y ofrece una persona'); await bien(p, p === x ? 'compa-sin' : 'compa'); }
    const claro = await o.evaluate(() => { const f = [...document.querySelectorAll('.lc-fcon')]; return f.length === 5 && f.every((e) => getComputedStyle(e).display === 'flex' && e.getBoundingClientRect().height >= 44); }); ok(claro, 'sus cinco opciones son renglones que se tocan bien');
    for (const p of [o, od]) {
      await p.goto(`${B}/soporte/compa`); await clic(p.getByText('Mi cuenta', { exact: true }).last()); ok(await contiene(p, 'Alguien entró a mi cuenta') && !(await texto(p)).includes('Un pago o cobro'), 'al escoger, las opciones se van y quedan las que siguen');
      for (const [dicho, malo] of [['mi tarjeta es 4242 4242 4242 4242', /4242/], ['mi contraseña es Sol#Luna y mi pedido es 12345678', /Sol#Luna|12345678/], ['pago 4242 4242 4242 4242 quiero hablar con una persona', /4242/]]) {
        await p.goto(`${B}/soporte/compa`); await (await caja(p)).fill(dicho); await clic(btn(p, 'Enviar'));
        ok(await contiene(p, 'No compartas eso aquí') && await contiene(p, '[tapado]') && !malo.test(sinReloj(await p.evaluate(() => document.body.textContent))), 'lo que no se comparte: avisa, y no queda en la página');
        if (/^mi tarjeta/.test(dicho)) ok(await p.locator('.lc-cp-m').innerText().then((z) => !/Según el centro de ayuda/i.test(z) && z.trim().endsWith('Nunca te lo pedimos.')), 'y solo el aviso: sin un trozo de artículo');
        if (/persona/.test(dicho)) ok(await contiene(p, 'Tu caso pasó a Soporte') && await p.locator('details').count() === 1 && /\[tapado\]/.test(await p.locator('details').textContent()), 'el resumen del caso también lo lleva tapado');
      }
      { await p.goto(`${B}/soporte/compa`); const cj = await caja(p); await cj.fill('mi contraseña es Sol#Luna'); await p.context().setOffline(true); await clic(btn(p, 'Enviar')); ok(await contiene(p, '[no se envió]') && !/Sol#Luna/.test(await p.evaluate(() => document.body.textContent)), 'si no llegó al servidor, tampoco queda en la conversación');
        await p.context().setOffline(false); await cj.fill(''); if (p === o) { /* una vez: hay tope de mensajes por hora y las dos pantallas son de la misma cuenta */ await clic(btn(p, 'Con una persona')); ok(await contiene(p, 'Tu caso pasó a Soporte') && !/Sol#Luna|no se envió/.test(await p.locator('details').textContent()), 'ni en lo que se dice que recibió el equipo'); } }
      await p.goto(`${B}/soporte/compa`); await (await caja(p)).fill('mi tarjeta es 4242 4242 4242 4242'); await clic(btn(p, 'Enviar')); ok(await contiene(p, '[tapado]'), 'y queda tapado');
      ok(await espera(() => p.evaluate(() => { const g = [...document.querySelectorAll('.lc-cp-m > *')].pop().getBoundingClientRect(), c = document.querySelector('.lc-cp-p').getBoundingClientRect(); return g.bottom <= c.top + 1; })), 'y lo último que dijo queda a la vista'); await bien(p, 'compa-tapado');
      await p.goto(`${B}/soporte/compa`); await (await caja(p)).fill('huele a gas en mi casa'); await clic(btn(p, 'Enviar'));
      ok(await contiene(p, 'llama al 911 ahora') && !!(await vis(p.locator('a[href="tel:911"]'))), 'en una emergencia, el 911 se toca'); await bien(p, 'compa-emergencia');
    }

    console.log('3 · Pasar y recibir');
    const da = await persona(T.da, 390), re = await persona(T.re, 1440), fila = (c) => sql(`select ${c} from negocio_traspasos where business_id = '${NEG}' order by id desc limit 1`);
    const pide = async () => {
      await da.goto(`${B}/cuenta/ajustes/negocio/${NEG}/pasar`); await contiene(da, /¿A quién se lo pasas\?|Empezar otra vez/); const otra = await vis(btn(da, 'Empezar otra vez')); if (otra) await otra.click();
      ok(await contiene(da, 'No ve lo que cobraste'), 'quien lo pasa lee antes qué verá el nuevo dueño'); await bien(da, 'pasar');
      const ot = await vis(da.getByRole('button', { name: /^Otra persona/ })); if (ot) await ot.click();
      await (await vis(da.getByPlaceholder('(570) 555-0147'))).fill(T.re); sql(`delete from otp_codes where phone = '+1${T.da}'`); await clic(btn(da, 'Mandarme el código'));
      ok(await contiene(da, /el código es \d{6}/), 'llega el código'); await bien(da, 'pasar-codigo'); const c = (await texto(da)).match(/el código es (\d{6})/)[1];
      await da.getByLabel(/Código que te mandamos/).fill('000000'); await clic(btn(da, /^Pasar el negocio a /)); ok(await espera(async () => !!(await vis(da.locator('[role=alert]')))) && sql(`select count(*) from negocio_traspasos where business_id = '${NEG}' and status = 'offered'`) === '0', 'con un código malo no se pasa');
      await da.getByLabel(/Código que te mandamos/).fill(c); await clic(btn(da, /^Pasar el negocio a /)); ok(await contiene(da, 'Esperando que lo acepten') && fila('status') === 'offered' && (await texto(da)).includes(T.re.slice(-4)) && !(await texto(da)).includes('Remo'), 'queda pedido, y solo dice los cuatro últimos'); await bien(da, 'pasar-espera');
      const k = crypto.randomBytes(12).toString('base64url'); sql(`update negocio_traspasos set code_hash = '${CIF.huella(k)}' where business_id = '${NEG}' and status = 'offered'`); return k; // el del enlace solo sale en el SMS
    };
    let k = await pide(); await o.goto(`${B}/traspaso/${k}`); ok(await contiene(o, 'Este enlace no sirve') && !(await texto(o)).includes(NOMBRE), 'con otro teléfono: no sirve, y no dice de qué negocio es'); await bien(o, 'recibir-malo');
    await re.goto(`${B}/traspaso/${k}`); ok(await contiene(re, NOMBRE) && /\d+ reseñas? y \d+ seguidor/.test(await texto(re)) && /1 persona entra al panel/.test(await texto(re)) && !(await texto(re)).includes(PANEL), 'quien lo recibe ve qué recibe, sin nombres'); await bien(re, 'recibir');
    await clic(btn(re, 'No lo quiero')); ok(await contiene(re, '¿No lo quieres?') && fila('status') === 'offered', 'no quererlo se pregunta antes'); await clic(re.getByRole('dialog').getByRole('button', { name: 'No lo quiero' })); ok(await espera(() => fila('status') === 'declined'), 'y queda dicho que no');
    k = await pide(); await re.goto(`${B}/traspaso/${k}`); await clic(btn(re, 'Aceptar el negocio')); ok(await contiene(re, 'Lo aceptaste') && fila('status') === 'accepted' && sql(`select owner_user_id from businesses where id = '${NEG}'`) === U.da, 'al aceptar, el dueño todavía es el mismo');
    ok(await contiene(re, PANEL), 'y ahora sí ve quién está en el equipo'); await bien(re, 'recibir-acepto'); await da.reload(); ok(await contiene(da, 'Ya lo aceptaron') && await contiene(da, "Lo aprueba To'Latino"), 'quien lo dio ve que lo aceptaron y lo que falta'); await bien(da, 'pasar-acepto');

    console.log('4 · Recuperar y recomendar');
    await o.goto(`${B}/recuperar/${NEG}`); ok(await contiene(o, 'Este negocio ya tiene una cuenta a cargo') && !(await vis(btn(o, /Un código al teléfono/))), 'con dueño: pide un documento y avisa a quien lo tiene');
    const nada = await vis(btn(o, 'Escoge qué eres')); ok(!!nada && await nada.isDisabled(), 'nada sale escogido y el botón dice qué falta'); await clic(btn(o, /Dueño o dueña/)); ok(!!(await vis(btn(o, 'Escoge cómo'))), 'después pide cómo comprobarlo');
    await clic(btn(o, /Un documento/)); ok(await contiene(o, 'Licencia del negocio'), 'y qué documento es'); await clic(btn(o, 'Licencia del negocio')); await bien(o, 'recuperar');
    const en = await vis(btn(o, 'Falta el documento')); ok(!!en && await en.isDisabled() && sql(`select count(*) from claims where business_id = '${NEG}'`) === '0', 'sin documento no se manda');
    await o.goto(`${B}/recuperar/buscar?q=&volver=publica`); await o.getByLabel('El nombre de tu negocio').fill(NOMBRE); await clic(o.getByRole('button', { name: /Es este/ }).first()); ok(await contiene(o, `¿${NOMBRE} es tuyo?`), 'se busca el negocio por su nombre y se abre el suyo');
    await o.goto(`${B}/recuperar/buscar?q=Zzyx%20Qwv`); ok(await contiene(o, 'No encontramos «Zzyx Qwv»') && !!(await vis(btn(o, 'Publicar mi negocio'))), 'si no sale, se ofrece publicarlo'); await bien(o, 'recuperar-nada');
    await od.goto(`${B}/recomendar?q=colmado`); ok(await (await vis(btn(od, 'Enviar recomendación'))).isDisabled(), 'sin lo que hace falta no se envía'); await od.getByPlaceholder(/Pica Pollo/).fill(`Colmado ${ID}`); await clic(btn(od, 'Tiendas')); await od.getByPlaceholder('Calle o dirección').fill('W Broad St'); await clic(btn(od, 'Soy cliente')); await bien(od, 'recomendar');
    await clic(btn(od, 'Enviar recomendación')); ok(await espera(() => sql(`select count(*) from recommendations where by_user_id = '${U.ot}'`) === '1'), 'la recomendación queda en la base'); await bien(od, 'recomendada');

    console.log('5 · Publicar un negocio');
    const p = await persona(null, 390); await p.goto(`${B}/publica`); await contiene(p, 'Publica tu negocio en 5 minutos'); ok(!!(await vis(p.getByRole('button', { name: /Mi negocio ya sale en To'Latino/ }))), 'quien ya sale puede recuperar el suyo'); await bien(p, 'publica'); await clic(btn(p, 'Empezar')); await p.getByPlaceholder('(570) 555-0134').fill(T.nu); await bien(p, 'publica-entrar'); await clic(btn(p, 'Enviarme el código'));
    const cod = await p.locator('[data-modo-pruebas] b').textContent({ timeout: 10000 }); await p.getByPlaceholder('······').fill(cod.trim()); await clic(btn(p, 'Verificar'));
    await p.getByPlaceholder('Rafael').fill('Mario'); await p.getByPlaceholder('Núñez').fill('Peña'); await clic(btn(p, 'Seguir')); ok(await contiene(p, 'Paso 1 de 5'), 'el paso 1'); await clic(btn(p, 'Seguir')); ok(await contiene(p, 'Escoge lo que haces') && await contiene(p, 'Paso 1 de 5'), 'si falta algo, «Seguir» lo dice y no avanza'); await clic(btn(p, 'Belleza')); await contiene(p, 'Barbería'); await clic(p.locator('[data-screen-label="ONB-NEG-B1 · tu negocio"]').getByRole('button', { name: 'Barbería', exact: true }));
    await p.getByLabel('Nombre del negocio').fill(`Barbería ${ID}`); await p.waitForTimeout(900); await bien(p, 'publica-1'); await clic(btn(p, 'Seguir')); ok(await contiene(p, 'Paso 2 de 5'), 'el paso 2');
    const dk = await br.newContext({ storageState: await p.context().storageState(), viewport: { width: 1440, height: 1000 } }); await medios(dk); const d = await dk.newPage(); // el mismo borrador, en la computadora
    const enDos = async (paso, k) => { await bien(p, k); ok(await espera(() => sql(`select step from onboarding_drafts where user_id = (select id from users where phone = '+1${T.nu}')`) === paso), `el borrador queda en ${paso}`); await d.goto(`${B}/publica?paso=${paso}`); await bien(d, k); };
    for (let i = 0; i < 12; i++) { const q = p.locator('[data-falta]').first(); if (!await q.count()) break; await q.locator('button[aria-pressed=false]').first().click().catch(() => undefined); await p.waitForTimeout(200); }
    await enDos('C1', 'publica-2'); await clic(btn(p, 'Seguir')); ok(await contiene(p, 'Paso 3 de 5'), 'el paso 3'); await p.locator('[data-screen-label^="ONB-NEG-D1"] [role=checkbox]').first().click(); await enDos('D1', 'publica-3');
    await clic(btn(p, /^Seguir(, |$)/)); ok(await contiene(p, 'Paso 4 de 5'), 'el paso 4'); await clic(btn(p, 'Rento silla en otro negocio')); const op = () => sql(`select answers->>'op' from onboarding_drafts where user_id = (select id from users where phone = '+1${T.nu}')`);
    ok(await contiene(p, '¿En qué negocio?') && await espera(() => op() === 'rento'), 'rentar silla también se escoge en el paso 4 y queda guardado');
    for (const i of [3, 2, 1]) { await clic(p.getByRole('button', { name: 'Atrás' })); ok(await contiene(p, `Paso ${i} de 5`), `atrás lleva al paso ${i}`); } await clic(p.getByRole('switch', { name: /Rento silla/ })); ok(await espera(() => op() !== 'rento'), 'y se quita en el paso 1'); for (let i = 2; i < 5; i++) { await clic(btn(p, /^Seguir(, |$)/)); ok(await contiene(p, `Paso ${i} de 5`), `de vuelta al paso ${i}`); }
    await p.getByLabel('Dirección').first().fill('412 N Wyoming St'); await p.waitForTimeout(600); await enDos('E1', 'publica-4'); await clic(btn(p, /^Seguir(, |$)/)); ok(await contiene(p, 'Paso 5 de 5'), 'el paso 5');
    await p.locator('input[type=file]').last().setInputFiles([FP + 'portada.jpg']); ok(await espera(async () => await p.locator('[aria-label="Quitar foto"]').count() === 1, 30000), 'la foto sube'); await p.waitForTimeout(1200); await enDos('F1', 'publica-5');
    await clic(btn(p, /^Publicar/)); ok(await espera(() => sql(`select count(*) from businesses where name = 'Barbería ${ID}'`) === '1', 30000), 'el negocio queda publicado en la base'); await contiene(p, 'Lo que sigue, cuando quieras'); await bien(p, 'publicada');

    console.log('6 · En inglés y apagado');
    for (const q of [o, od]) await q.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
    { const menu = (p) => p.locator('nav.cl-menu [aria-current=page]'), marca = async (p, r, x) => { await p.goto(B + r); await p.waitForLoadState('networkidle'); if (x && !(await espera(async () => !!(await vis(menu(p))), 10000))) return null; const l = await vis(menu(p)); return l ? (await l.innerText()).trim() : null; };
      const dc = await br.newContext({ storageState: await da.context().storageState(), viewport: { width: 1440, height: 1000 } }); await medios(dc); const d = await dc.newPage(), g = await persona(null, 1440), M = [];
      for (const [p, r, x] of [[d, '/soporte', 'Ayuda'], [d, '/soporte/compa', 'Ayuda'], [d, '/cuenta/boletos', 'Boletos'], [d, `/cuenta/ajustes/negocio/${NEG}/pasar`, 'Ajustes'], [d, '/soporte?nuevo=1', null], [g, '/soporte', null], [g, '/soporte/compa', null], [o, '/soporte', null]]) { const m = await marca(p, r, x); if (m !== x) M.push(`${r}: ${m}`); }
      ok(!M.length, 'el menú de Mi cuenta sale en computadora y con cuenta; ni en «Escríbenos», ni sin cuenta, ni en el teléfono' + (M.length ? ' · ' + M.join(' · ') : '')); await dc.close(); }
    for (const r of ['/soporte', '/soporte?nuevo=1', '/soporte/reportar', '/ayuda', '/soporte/compa', `/recuperar/${NEG}`, '/recomendar', '/publica']) { await od.goto(B + r); const m = (await od.locator('[data-lc]').last().innerText()).match(/\b(Escríbenos|Escoge|Entrar|Enviar|Seguir|Empezar|Con una persona|Tus casos|Temas|Cómo)\b/); ok(!m, `${r} en inglés, sin español (${m?.[0] ?? 'nada'})`); }
    ok(!fallos.length, `ninguna pantalla lanzó un error (${fallos.join(' | ')})`);
    pon(false); for (const r of ['/soporte', '/ayuda', '/soporte/compa', `/recuperar/${NEG}`, '/recomendar', '/publica', `/cuenta/ajustes/negocio/${NEG}/pasar`]) { const q = r.includes('pasar') ? da : o; await q.goto(B + r); ok(await q.locator('[data-ayn], [data-compa-n], .lc-tr, [data-publica-nueva]').count() === 0, `apagado, ${r} es la de siempre`); }
    console.log(`\n✓ ayuda-negocio-limpio: ${n} comprobaciones`);
  } finally {
    await br.close(); pon(antes === 't');
    sql(`update businesses set status = 'closed' where id = '${NEG}' or name = 'Barbería ${ID}'`);
  }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
