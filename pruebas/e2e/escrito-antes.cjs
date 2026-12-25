// 25 dic · Lo que se escribe antes de que la página despierte, cuenta (app/LoEscrito.tsx). Visto en «Preguntar por una pieza» de Auto (auto-fam-piezas, dos veces
// seguidas en el CI): el texto se veía en la caja y el botón seguía apagado con «Dinos qué pieza buscas». Aquí se RETIENE el código de la página, se escribe con
// ella dormida (se comprueba que lo estaba), se suelta y la pantalla tiene que saberlo sin que nadie vuelva a teclear: se mira el botón, el contador o la base,
// nunca solo la caja. Pantallas: pieza, reservar, pre-estimado, entrar y pagar. Los casos finos de la pieza sola están en escrito-antes-caja.cjs.
const H = require('../lib/auto-familia.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const { chromium } = require('playwright');
const { ok, sql } = H;
// Con el teclado, letra a letra: «fill» en Safari lo envuelve pruebas/lib/dispositivo-precarga.cjs, que espera a que la caja despierte.
const teclea = async (l, v) => { await l.click(); await l.page().keyboard.type(v); };
const dormida = (l) => l.evaluate((e) => !Object.keys(e).some((k) => k.startsWith('__reactProps')));
(async () => {
  const br = await chromium.launch(), fin = { negocios: [], clientes: [], duenos: [] };
  try {
    const t = await H.crearTaller(br, { nombre: 'Escrito Antes ' + Date.now().toString().slice(-5), subs: [H.nombreSub('NEG-AUTO-37'), H.nombreSub('NEG-AUTO-01'), H.nombreSub('NEG-AUTO-19')], ciudad: 'rdg' }); fin.negocios.push(t.id); fin.duenos.push(t.uid);
    const c = await H.nuevoCliente(br, 'rdg'); fin.clientes.push(c.uid);
    const uno = (sub, k) => { const S = H.serviciosDe(t.id, sub); return S.find((x) => x.k === k) || S[0]; };
    const pz = uno('NEG-AUTO-37', 'cotiza'), tl = uno('NEG-AUTO-01', 'fijo'), ct = uno('NEG-AUTO-19', 'desde');
    for (const s of [pz, tl, ct]) ok((await H.ponerPrecio(t.p, t.id, s.id, 5000))?.ok === true, `${s.name}: con precio`);

    // El código de la página espera hasta que la prueba lo suelta.
    let suelta = () => {}, puerta = null;
    const retener = () => { puerta = new Promise((r) => { suelta = r; }); }, soltar = () => { suelta(); puerta = null; };
    const conPuerta = (p) => p.route('**/_next/static/**/*.js', async (r) => { if (puerta) await puerta; await r.continue().catch(() => {}); });
    const p = c.p; await conPuerta(p);
    const ir = async (p, url, caja) => { retener(); await p.goto(H.B + url, H.GO); const l = caja(p); await l.waitFor({ timeout: 60000 }); ok(await dormida(l), `${url.split('?')[0].split('/').pop()}: la página está dormida al escribir`); return l; };
    const despertar = async (l) => { soltar(); await hidratado(l, 60000); };
    const espera = async (f, ms = 10000) => { for (let i = 0; i < ms / 100; i++) { if (await f().catch(() => false)) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
    const texto = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');

    // 1) Preguntar por una pieza: el botón se enciende solo y lo escrito llega al negocio.
    const boton = p.getByRole('button', { name: /^Preguntar por la pieza$/ }).last();
    let l = await ir(p, `/n/${t.id}/pieza?s=${pz.id}`, (p) => p.getByLabel('Pieza', { exact: true }).first()); await teclea(l, 'Motor usado'); await teclea(p.getByLabel('Nota', { exact: true }).first(), 'Para esta semana'); await despertar(l);
    ok(await espera(async () => !(await boton.isDisabled())), 'pieza: al despertar, el botón se enciende solo');
    ok(!(await texto(p)).includes('Dinos qué pieza buscas') && (await texto(p)).includes('16 / '), 'pieza: ya no pide lo que tiene escrito y el contador de la nota cuenta sus 16 letras');
    ok((await l.inputValue()) === 'Motor usado', 'pieza: la caja dice lo mismo');
    await boton.click(); await p.waitForURL(/\/pre\/[A-Z]-\d+/, { timeout: 120000 }); const num = p.url().match(/[A-Z]-\d+/)[0];
    ok(sql(`select (service_requests::text like '%Motor usado%' and service_requests::text like '%Para esta semana%')::text from service_requests where number = '${num}'`) === 'true', `${num}: la pieza y la nota quedaron en la solicitud`);

    // 2) Reservar: la nota de «Qué le pasa», que se borraba.
    l = await ir(p, `/n/${t.id}/visita?s=${tl.id}`, (p) => p.locator('[data-screen-label^="APP-NEG-AUTO-BOOKING"]').first().getByLabel('Qué le pasa')); await teclea(l, 'Hace ruido al frenar'); await despertar(l);
    ok(await espera(async () => /\b20 ?\/ ?400/.test(await texto(p))) && (await l.inputValue()) === 'Hace ruido al frenar', 'reservar: la nota sigue ahí y el contador cuenta sus 20 letras');
    // …y llega a la cita que ve el taller (auto-fam-taller, CI del 25 dic: la cita se guardó sin la nota y sin decir nada).
    const bk = p.locator('[data-screen-label^="APP-NEG-AUTO-BOOKING"]').first(), sigue = p.locator('[data-screen-label="Booking · barra"]');
    const libre = async () => { await p.waitForTimeout(400); await p.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 120000 }); };
    await H.clic(sigue.getByRole('button', { name: 'Continuar' })); await bk.getByText('DÍA', { exact: true }).waitFor({ timeout: 60000 }); await libre();
    await bk.getByRole('radio', { name: /^(LUN|MAR|MIÉ|JUE|VIE|SÁB|DOM) /, disabled: false }).nth(1).click(); await libre();
    await bk.locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: /\d:\d\d [AP]M|\d+ ?[AP]M/ }).first().click();
    await H.clic(sigue.getByRole('button', { name: 'Continuar' })); await bk.getByText('CÓMO SE COBRA').waitFor({ timeout: 60000 });
    await H.clic(sigue.getByRole('button', { name: /Enviar solicitud|Confirmar cita/ })); await p.waitForURL(/\/cita\/C-\d+/, { timeout: 120000 }); const cita = p.url().split('/').pop();
    ok(sql(`select (operations::text like '%Hace ruido al frenar%')::text from operations where number = '${cita}'`) === 'true', `${cita}: la nota quedó en la cita`);
    await t.p.goto(H.B + `/panel/${t.id}/hoy?det=cita:${cita}`, H.GO); await t.p.getByText('Hace ruido al frenar').first().waitFor({ timeout: 60000 }); ok(true, `${cita}: el taller lee en su panel lo que le pasa al carro`);

    // 3) Pre-estimado con fotos.
    l = await ir(p, `/n/${t.id}/preestimado?s=${ct.id}`, (p) => p.getByLabel('Qué le pasa').first()); await teclea(l, 'Se apaga en el semáforo'); await despertar(l);
    ok(await espera(async () => /\b23 ?\/ ?400/.test(await texto(p))) && (await l.inputValue()) === 'Se apaga en el semáforo', 'pre-estimado: la nota sigue ahí y el contador cuenta sus 23 letras');

    // 4) Entrar con código: el teléfono escrito dormido sirve para pedir el código y entrar.
    const tel = require('../lib/negocio-nuevo.cjs').telLibre(), cx = await br.newContext(H.TEL ?? { viewport: { width: 393, height: 852 } }), e = await cx.newPage(); await conPuerta(e);
    l = await ir(e, '/entrar', (p) => p.getByLabel('Tu teléfono').first()); await teclea(l, tel); await despertar(l);
    ok(await espera(async () => (await l.inputValue()).replace(/\D/g, '') === tel && (await l.inputValue()).startsWith('(')), 'entrar: la página tiene el teléfono (lo enseña con su formato)', await l.inputValue());
    await e.getByRole('button', { name: /código/i }).filter({ visible: true }).first().click(); const cod = e.locator('input[autocomplete="one-time-code"]').first(); await cod.waitFor({ timeout: 60000 });
    ok(sql(`select count(*) from otp_codes where phone = '+1${tel}'`) === '1', 'entrar: el código salió para ese teléfono'); await cx.close();

    // 5) Pagar: el carrito vive en el teléfono, así que no hay cajas que llenar hasta que la página despierta; despierta, cada letra avisa una vez.
    const BIZ = 'sabor-dominicano', it = sql(`select i.id from items i join item_sections s on s.id = i.section_id and s.removed_at is null and s.visible where i.business_id = '${BIZ}' and i.module = 'menu' and i.removed_at is null and i.status = 'live' and i.sell and not i.sold_out and 'pick' = any(i.channels) order by i.id limit 1`);
    await p.goto(H.B + '/n/' + BIZ, H.GO); await p.evaluate(([b, id]) => { localStorage.setItem('tl-carrito-v1', JSON.stringify({ [b]: { at: Date.now(), lines: [{ id, ch: {}, q: 1, nt: '', k: {} }] } })); localStorage.setItem('tl-modo-v1', JSON.stringify({ [b]: 'pickup' })); }, [BIZ, it]);
    retener(); await p.goto(H.B + `/n/${BIZ}/pagar`, H.GO); await p.waitForTimeout(1500);
    ok((await p.locator('input:visible, textarea:visible').count()) === 0, 'pagar: dormida no enseña ninguna caja'); soltar();
    l = await hidratado(p.getByLabel('Código de cupón').first(), 60000);
    await p.evaluate(() => { window.__suyos = 0; document.addEventListener('input', (e) => { if (!e.isTrusted) window.__suyos++; }, true); });
    await l.click(); await p.keyboard.type('hola5'); await p.waitForTimeout(500);
    ok((await l.inputValue()) === 'HOLA5' && (await p.evaluate(() => window.__suyos)) === 0, 'pagar: con la página despierta la pieza no hace nada', await l.inputValue());
    console.log('  ✓ escrito-antes: OK');
  } finally { H.cerrar(fin); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
