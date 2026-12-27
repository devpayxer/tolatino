// A-2 · El panel se entera, pieza 2 (docs/diseno/plan/a2-el-panel-se-entera.md, reglas 1, 4, 5, 6, 7, 8 y 9) en el navegador, teléfono (390) y computadora (1360).
// Lo nuevo se ve solo · no se pierde lo escrito ni se cierra lo abierto · suena lo que espera y calla al atenderlo o vencer · lo aceptado solo, una vez · un cambio de
// estado no suena · negocio cerrado: lo de otro día no suena · una sola pestaña suena · apagado o bloqueado, se dice · pantalla encendida solo con sonido · con la
// conexión cortada, respaldo · apagado el interruptor, como hoy · la vista del equipo se refresca y nunca suena.
// Datos propios (vale dos veces seguidas); el interruptor queda como estaba. Uso: node pruebas/e2e/a2-ui-panel.cjs
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const crypto = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { hoyCiudad } = require('../lib/hoy-ciudad.cjs');
const { entrarComo, telLibre, medios } = require('../lib/negocio-nuevo.cjs');
const OUT = ENT.OUT, B = ENT.B, RUN = crypto.randomBytes(4).toString('hex'), N = `a2u-${RUN}`;
const ok = (c, m, x) => { if (!c) throw new Error('ASSERT ' + m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); console.log('  ✓', m); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const espera = async (f, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await dormir(100); } return !!(await f()); };
const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const usuario = async (tel, n) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, 'A2ui', 'hzl', 'es', true) returning id::text`, [`+1${tel}`, n])).id;
let CLI, k = 0;
/* Una operación del negocio de la prueba. o.st: pending | confirmed; o.dias: para dentro de cuántos días. */
async function op(kind, o = {}) {
  const num = `77${String(Number(String(Date.now()).slice(-7)) + ++k).padStart(8, '0')}`;
  const id = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, respond_by)
      values ($1, $2, 'hzl', $3, $4, $5, $6, $7, now() + make_interval(days => $8::int), $9::jsonb, 2500, 2500, 'local', gen_random_uuid(), true, now() + interval '1 day') returning id::text`,
    [num, kind, N, CLI, o.st ?? 'pending', kind === 'order' ? (o.st === 'confirmed' ? 'accepted' : 'sent') : null, kind === 'order' ? 'pickup' : null, o.dias ?? 0, JSON.stringify({ est_cents: 2500, dia: hoyCiudad(), hora: 840 })])).id;
  if (kind === 'order') await db.query(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1::bigint, '{"es":"Arroz con pollo","en":"Chicken and rice"}', 2, 1250, 2500, 0, '[]')`, [id]);
  return { id, num };
}
const cerrarPendientes = () => db.query(`update operations set status = 'expired' where business_id = $1 and status = 'pending'`, [N]);
const bandera = (on) => db.query(`update feature_flags set enabled = $1 where key = 'panel.en_vivo'`, [on]);

/* Lo que se espía en cada pantalla: cuántos tonos se crearon, los pedidos de pantalla encendida y las conexiones en vivo. */
const ESPIA = () => {
  window.__tonos = 0; window.__despierta = 0; window.__audio = [];
  const C = window.AudioContext; if (C) { window.AudioContext = class extends C { constructor(...a) { super(...a); window.__audio.push(this); } }; const f = C.prototype.createOscillator; C.prototype.createOscillator = function () { window.__tonos++; return f.call(this); }; }
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.__despierta++; return { release: async () => undefined }; } } });
};
/* El navegador que no deja sonar hasta que alguien toca (y aquí, ni así). */
const BLOQUEADO = () => { window.AudioContext = class { constructor() { this.state = 'suspended'; this.currentTime = 0; } resume() { return new Promise(() => {}); } }; };
/* Tapar o destapar la pantalla, como al cambiar de aplicación o apagarse el teléfono. */
const mirar = (p, ve) => p.evaluate((v) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (v ? 'visible' : 'hidden') }); document.dispatchEvent(new Event('visibilitychange')); }, ve);

(async () => {
  const antes = await q1(`select enabled from feature_flags where key = 'panel.en_vivo'`);
  if (!antes) throw new Error('falta el interruptor panel.en_vivo');
  let b; const err = [];
  try {
    await bandera(false);
    const TEL = { CLI: telLibre(), DUE: telLibre(), EQ: telLibre() };
    CLI = await usuario(TEL.CLI, 'Zoraida'); const DUE = await usuario(TEL.DUE, 'Dora'), EQ = await usuario(TEL.EQ, 'Ana');
    await db.query(`insert into staff_members (user_id, role, cities, status, added_by) values ($1, 'admin', '{}', 'active', $1)`, [EQ]);
    await db.query(`insert into staff_mfa_pruebas (phone, note) values ($1, 'a2-ui-panel') on conflict do nothing`, [`+1${TEL.EQ}`]);
    await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on, owner_user_id, geo, address, phone) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos,reservas}', $3, st_geogfromtext('POINT(-75.9746 40.9584)'), '1 W Broad St, Hazleton, PA 18201', '+15705550199')`, [N, `Comida a2 ${RUN}`, DUE]);
    await db.query(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ($1, $2, 'owner', 'Dora', '{all}', 'active')`, [N, DUE]);
    ok((await q1(`select negocio_abierto($1, (now() at time zone 'America/New_York')) as a`, [N])).a === false, 'el negocio de la prueba está cerrado (sin horario)');

    b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
    const contexto = async (movil, tel, antesDeTodo = []) => {
      const cx = await b.newContext(movil ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
      await medios(cx); for (const f of [ESPIA, ...antesDeTodo]) await cx.addInitScript(f);
      const p = await cx.newPage(); p.setDefaultTimeout(30000); await entrarComo(p, tel); return cx;
    };
    const pantalla = async (cx, ruta, nombre) => {
      const p = cx.pages().find((x) => !x.__usada) ?? await cx.newPage(); p.__usada = true; p.setDefaultTimeout(30000);
      p.__vivo = 0; p.on('request', (r) => { if (r.url().includes('/api/panel/vivo')) p.__vivo++; });
      p.on('pageerror', (e) => err.push(`${nombre}: ${e.message}`));
      await p.goto(B + ruta); await p.locator('main[data-screen-label]').waitFor(); return p;
    };
    const franja = (p) => p.locator('[data-franja]');
    const enFranja = async (p, re) => (await franja(p).count()) > 0 && re.test((await franja(p).innerText()).replace(/\s+/g, ' '));
    const seVe = async (p, texto) => (await p.locator('main[data-screen-label]').innerText()).includes(texto);
    const tonos = (p) => p.evaluate(() => window.__tonos);
    const boton = (p, n) => franja(p).getByRole('button', { name: n, exact: true });
    const foto = async (p, n) => { await dormir(500); await p.screenshot({ path: OUT + `a2-${n}.png` }); ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${n}: nada se sale a lo ancho`); };

    const tel = await contexto(true, TEL.DUE), pc = await contexto(false, TEL.DUE);

    console.log('A · Interruptor apagado: como hoy (regla 9)');
    // ESPERA-FIJA: se comprueba que algo NO pase (o cuántas veces suena) en el reloj real del navegador
    { const p = await pantalla(tel, `/panel/${N}/hoy`, 'apagado'); const x = await op('order'); await dormir(6000);
      ok(p.__vivo === 0 && await franja(p).count() === 0, 'ni franja ni conexión'); ok(!(await seVe(p, x.num)), 'lo nuevo no aparece solo'); await p.close(); await cerrarPendientes(); }

    await bandera(true);
    console.log('B · Lo nuevo se ve solo (reglas 1 y 7)');
    const m = await pantalla(tel, `/panel/${N}/hoy`, 'telefono'), d = await pantalla(pc, `/panel/${N}/hoy`, 'computadora');
    for (const [p, n] of [[m, '390'], [d, '1360']]) ok(await espera(() => enFranja(p, /Sonido de avisos apagado en este aparato/), 8000), `${n}: la franja dice que el sonido está apagado`);
    // Fuera de «Hoy», sin nada esperando, la nota del sonido no sale.
    const otra = await pantalla(tel, `/panel/${N}/pagina/about`, 'otra-seccion');
    ok(await espera(() => otra.__vivo > 0, 8000), 'la otra sección se conecta');
    // ESPERA-FIJA: se comprueba que algo NO pase (o cuántas veces suena) en el reloj real del navegador
    await dormir(2000); ok(!(await enFranja(otra, /Sonido|espera/)), 'fuera de Hoy y sin nada pendiente, ni nota del sonido ni franja');
    const p1 = await op('order');
    for (const [p, n] of [[m, '390'], [d, '1360']]) ok(await espera(async () => (await seVe(p, p1.num)) && enFranja(p, /1 pedido espera tu respuesta/), 5000), `${n}: el pedido y «1 pedido espera» salen en 5 s, sin tocar nada`);
    const p2 = await op('order');
    const dos = await espera(async () => await enFranja(m, /2 pedidos esperan tu respuesta/) && await seVe(d, p2.num), 5000);
    ok(dos, 'en plural: «2 pedidos esperan tu respuesta»', dos ? undefined : [await franja(m).innerText(), (await d.locator('main[data-screen-label]').innerText()).slice(0, 900), p2.num]);
    ok(await franja(m).getByRole('status').innerText() === '2 pedidos esperan tu respuesta', 'el lector de pantalla oye la frase');
    ok(await tonos(m) === 0 && await m.evaluate(() => window.__despierta) === 0, 'sin activar el sonido: no suena ni pide la pantalla encendida');
    { const f = await franja(m).boundingBox(), h = await m.getByRole('button', { name: 'Avisos' }).boundingBox(); ok(f.y >= h.y + h.height, '390: la franja va debajo de la cabecera del negocio', [f, h]); }
    { const f = await franja(d).boundingBox(), c = await d.locator('main[data-screen-label]').boundingBox(), menu = await d.locator('aside[data-screen-label^="Panel v2 · menú"]').boundingBox();
      ok(Math.abs(f.x - c.x) <= 1 && Math.abs(f.width - c.width) <= 1 && Math.abs(f.y - c.y) <= 1 && f.x >= menu.x + menu.width, '1360: la franja va arriba de la columna central, con su ancho', [f, c, menu]); }
    ok(await espera(() => enFranja(otra, /2 pedidos esperan tu respuesta.*Sonido de avisos apagado/), 8000), 'fuera de Hoy, con algo esperando y el sonido apagado, sí se dice');
    await foto(otra, 'franja-390-otra-seccion-apagado'); await otra.close();
    await foto(m, 'franja-390-sonido-apagado'); await foto(d, 'franja-1360-sonido-apagado');

    console.log('C · El sonido (reglas 6, 7 y 8)');
    await boton(m, 'Activar').click();
    ok(await espera(() => enFranja(m, /Sonido de avisos activado/)), 'se activa con un toque');
    ok(await espera(async () => await m.evaluate(() => window.__despierta) >= 1), 'con el sonido activado pide la pantalla encendida');
    await foto(m, 'franja-390-sonido-activado');
    await boton(d, 'Activar').click(); ok(await espera(() => enFranja(d, /Sonido de avisos activado/)), 'también en la computadora'); await foto(d, 'franja-1360-sonido-activado');
    await boton(d, 'Apagar').click(); ok(await espera(() => enFranja(d, /apagado/)), 'y se apaga con un toque');
    // ESPERA-FIJA: se comprueba que algo NO pase (o cuántas veces suena) en el reloj real del navegador
    let t = await tonos(m); await dormir(11000); ok(await tonos(m) - t >= 4, 'mientras algo espera, suena cada pocos segundos', await tonos(m) - t);
    await db.query(`update operations set status = 'confirmed', stage = 'accepted' where id = $1::bigint`, [p1.id]);
    ok(await espera(() => enFranja(m, /1 pedido espera/)), 'aceptado uno, queda uno');
    await db.query(`update operations set respond_by = now() - interval '1 second' where id = $1::bigint`, [p2.id]);
    ok(await espera(async () => !(await enFranja(m, /espera/))), 'al vencer el otro, deja de esperar');
    // ESPERA-FIJA: se comprueba que algo NO pase (o cuántas veces suena) en el reloj real del navegador
    await dormir(600); t = await tonos(m); await dormir(7000); ok(await tonos(m) === t, 'y calla');
    // ESPERA-FIJA: se comprueba que algo NO pase (o cuántas veces suena) en el reloj real del navegador
    await db.query(`update operations set stage = 'preparing' where id = $1::bigint`, [p1.id]); await dormir(6000);
    ok(await tonos(m) === t, 'un cambio de estado no suena');
    const solo = await op('order', { st: 'confirmed' });
    await db.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'accepted', 'system', '{"es":"a2","en":"a2"}')`, [solo.id]);
    await db.query(`update operations set ready_at = now() + interval '30 minutes' where id = $1::bigint`, [solo.id]);
    // ESPERA-FIJA: se comprueba que algo NO pase (o cuántas veces suena) en el reloj real del navegador
    ok(await espera(async () => await tonos(m) === t + 2), 'lo que se acepta solo, suena'); await dormir(7000); ok(await tonos(m) === t + 2, 'una sola vez');
    t = await tonos(m);
    const cita = await op('appointment', { dias: 1 });
    // ESPERA-FIJA: se comprueba que algo NO pase (o cuántas veces suena) en el reloj real del navegador
    ok(await espera(() => enFranja(m, /1 cita espera tu respuesta/)), 'la cita de mañana entra'); await dormir(6000);
    ok(await tonos(m) === t, 'con el negocio cerrado, la de otro día no suena');
    await op('order');
    ok(await espera(async () => await tonos(m) > t) && await espera(() => enFranja(m, /2 cosas esperan tu respuesta/)), 'un pedido de hoy sí suena («2 cosas esperan»)');
    await db.query(`update operations set status = 'expired' where id = $1::bigint`, [cita.id]); await cerrarPendientes();
    ok(await espera(async () => !(await enFranja(m, /espera/))), 'sin nada pendiente, la franja se limpia');

    console.log('D · Se recuerda, y con dos pestañas suena una (regla 7)');
    const m2 = await pantalla(tel, `/panel/${N}/hoy`, 'telefono-2');
    ok(await espera(() => enFranja(m2, /Sonido de avisos activado/), 8000), 'la otra pestaña lo recuerda');
    // ESPERA-FIJA: se comprueba que algo NO pase (o cuántas veces suena) en el reloj real del navegador
    await op('order'); await dormir(12000);
    const [a, c] = [await tonos(m), await tonos(m2)];
    // ESPERA-FIJA: se comprueba que algo NO pase (o cuántas veces suena) en el reloj real del navegador
    const nuevos = [a, c]; await dormir(11000); nuevos[0] = await tonos(m) - a; nuevos[1] = await tonos(m2) - c;
    ok(nuevos.filter((x) => x > 0).length === 1, 'suena una sola pestaña', nuevos);
    const mudo = nuevos[0] ? m2 : m; await (nuevos[0] ? m : m2).close(); const antesT = await tonos(mudo);
    ok(await espera(async () => await tonos(mudo) > antesT, 8000), 'si se cierra la que sonaba, suena la otra');
    let q = mudo;

    console.log('E · La pantalla tapada, y al volver');
    await cerrarPendientes(); ok(await espera(async () => !(await enFranja(q, /espera/))), 'nada pendiente');
    let desp = await q.evaluate(() => window.__despierta);
    await mirar(q, false); const oculto = await op('order'); await dormir(3000);
    ok(!(await seVe(q, oculto.num)), 'con la pantalla tapada no vuelve a leer');
    await mirar(q, true);
    ok(await espera(() => seVe(q, oculto.num)), 'al volver se pone al día');
    ok(await espera(async () => await q.evaluate(() => window.__despierta) > desp), 'y vuelve a pedir la pantalla encendida');

    console.log('F · «Ver» lleva a Hoy, y refrescar no borra nada (regla 5)');
    await q.goto(B + `/panel/${N}/pagina/about`); ok(await espera(() => enFranja(q, /espera/), 8000) && !(await enFranja(q, /Sonido/)), 'en «Quiénes somos» sale lo que espera, y con el sonido activado, sin su nota'); q.__vivo = 0;
    await foto(q, 'franja-390-otra-seccion-activado');
    const area = q.locator('main textarea').first(); await area.fill('Texto a medias que no se guarda'); await area.focus();
    await op('order');
    ok(await espera(() => enFranja(q, /2 pedidos esperan/)), 'la franja sale en cualquier sección'); await dormir(1500);
    ok(await area.inputValue() === 'Texto a medias que no se guarda' && await area.evaluate((e) => e === document.activeElement), 'lo escrito sigue, y el cursor donde estaba');
    await q.getByRole('button', { name: /Comida a2/ }).first().click(); const hoja = q.getByRole('dialog', { name: 'Tus negocios' }); await hoja.waitFor();
    await op('order'); await dormir(2500); ok(await hoja.isVisible(), 'la hoja abierta sigue abierta');
    await hoja.getByRole('button', { name: /Cerrar/ }).first().click();
    await boton(q, 'Ver').click(); ok(await espera(() => q.url().includes('/hoy')), '«Ver» lleva a Hoy');
    ok(q.__vivo === 0, 'cambiar de sección no vuelve a conectarse', q.__vivo);
    await d.setViewportSize({ width: 1100, height: 900 }); await d.goto(B + `/panel/${N}/pagina/equipo?det=stf:new`);
    const ventana = d.getByRole('dialog', { name: 'Detalle' }); await ventana.waitFor(); const campo = ventana.getByRole('textbox').first(); await campo.fill('Nombre a medias');
    await op('order'); await dormir(2500); ok(await ventana.isVisible() && await campo.inputValue() === 'Nombre a medias', 'computadora: la ventana y su texto a medias siguen');
    await d.setViewportSize({ width: 1360, height: 900 });

    console.log('G · Conexión cortada: respaldo (regla 4)');
    await cerrarPendientes();
    const tc = await contexto(true, TEL.DUE); await tc.addInitScript(() => localStorage.setItem('tl-panel-sonido', '1'));
    await tc.route('**/api/panel/vivo**', (r) => r.abort());
    const sc = await pantalla(tc, `/panel/${N}/hoy`, 'cortada');
    const perdido = await op('order'); await dormir(1000);
    // EnVivo.tsx pregunta cada 15 s más hasta 3 al azar (para que no vuelvan todos los paneles a la vez): 18 s y lo que tarde en pintarse.
    ok(await espera(() => seVe(sc, perdido.num), 22000), 'sin la conexión, pregunta cada 15 s y lo nuevo aparece');
    ok(await tonos(sc) === 0 && await enFranja(sc, /Sin conexión en vivo\. El panel se actualiza cada 15 segundos y no suena/), 'lo dice, y no suena a ciegas');
    // Safari no deja sonar hasta que la persona toca algo (cualquier cosa): aquí toca el aire de la pantalla, sin activar nada.
    await sc.locator('body').click({ position: { x: 3, y: 3 } });
    await tc.unroute('**/api/panel/vivo**');
    ok(await espera(() => enFranja(sc, /1 pedido espera tu respuesta/), 20000), 'al volver la conexión se pone al día');
    { const sono = await espera(async () => await tonos(sc) > 0, 8000); ok(sono, 'y vuelve a sonar', sono ? undefined : [await franja(sc).innerText(), await sc.evaluate(() => (window.__audio ?? []).map((x) => x.state))]); }
    // El aparato calló el audio (una llamada, otra app) y nadie toca la pantalla: con algo esperando, vuelve solo.
    if (await sc.evaluate(async () => { for (const x of window.__audio ?? []) await x.suspend(); return (window.__audio ?? []).length > 0; })) {
      const callado = await tonos(sc); ok(await espera(async () => await tonos(sc) > callado, 14000), 'si el aparato calló el audio, vuelve a sonar sin tocar nada');
    }
    await sc.close();

    console.log('H · Cortada con la franja puesta, se dice');
    // El corte se hace en el fetch de la página: en WebKit (iPhone SE) la ruta de Playwright no llegaba a esta reconexión y el servidor contestaba 200 (25 dic: 0 cortadas).
    const CORTE = () => { const f = window.fetch; window.__corte = null; window.__cortadas = 0; window.fetch = function (u, o) {
      if (!window.__corte || !String(u?.url ?? u).includes('/api/panel/vivo')) return f.apply(this, arguments);
      window.__cortadas++;
      if (window.__corte === '500') return Promise.resolve(new Response('', { status: 500 }));
      if (window.__corte > 0) return new Promise((r) => setTimeout(r, window.__corte)).then(() => f.call(window, u, o)); // un teléfono lento: contesta, pero tarde
      return new Promise((_r, no) => { o.signal.addEventListener('abort', () => no(o.signal.reason)); }); }; }; // 'cuelga': ni contesta ni falla
    for (const [corte, ms, que] of [['500', 8000, 'el servidor falla'], ['cuelga', 16000, 'la red no contesta ni falla']]) {
      await cerrarPendientes(); await op('order');
      const tq = await contexto(false, TEL.DUE, [CORTE]), sq = await pantalla(tq, `/panel/${N}/hoy`, 'se-corta'); ok(await espera(() => enFranja(sq, /espera/), 8000), 'con la franja puesta');
      await sq.evaluate((c) => { window.__corte = c; window.dispatchEvent(new Event('online')); }, corte);
      const dice = await espera(() => enFranja(sq, /Sin conexión en vivo\. El panel se actualiza cada 15 segundos y no suena/), ms), cortadas = await sq.evaluate(() => window.__cortadas);
      ok(dice && cortadas > 0, `${que}: «Sin conexión en vivo… cada 15 segundos y no suena»`, dice && cortadas ? undefined : { franja: await franja(sq).allInnerTexts(), cortadas, url: sq.url() });
      const otro = await op('order'); ok(await espera(() => seVe(sq, otro.num), 22000), 'y el respaldo trae el pedido nuevo');
      await sq.evaluate(() => { window.__corte = null; window.dispatchEvent(new Event('online')); });
      ok(await espera(() => enFranja(sq, /2 pedidos esperan tu respuesta/), 8000) && !(await enFranja(sq, /Sin conexión en vivo/)), 'al volver, deja de decirlo');
      await sq.close();
    }
    // Un teléfono lento que sí va a contestar: a los 9 s no se dice nada; a los 15 s se dice mientras tanto y se quita solo, sin abrir otra conexión.
    for (const [tarda, seDice] of [[9000, false], [15000, true]]) {
      await cerrarPendientes(); await op('order');
      const tq = await contexto(false, TEL.DUE, [CORTE]), sq = await pantalla(tq, `/panel/${N}/hoy`, 'lento'); ok(await espera(() => enFranja(sq, /espera/), 8000), 'con la franja puesta');
      await sq.evaluate((c) => { window.__corte = c; window.dispatchEvent(new Event('online')); }, tarda);
      const dijo = await espera(() => enFranja(sq, /Sin conexión en vivo/), tarda - 500);
      ok(dijo === seDice, `contesta a los ${tarda / 1000} s: ${seDice ? 'lo dice mientras tanto' : 'no dice que se cayó'}`, await franja(sq).allInnerTexts());
      await op('order');
      ok(await espera(() => enFranja(sq, /2 pedidos esperan tu respuesta/), 12000) && !(await enFranja(sq, /Sin conexión en vivo/)) && await sq.evaluate(() => window.__cortadas) === 1, 'y al llegar sigue en vivo con esa misma conexión');
      await sq.close();
    }

    console.log('I · 404 y navegador que bloquea');
    const tn = await contexto(true, TEL.DUE); await tn.route('**/api/panel/vivo**', (r) => r.fulfill({ status: 404, body: '' }));
    // ESPERA-FIJA: se comprueba que algo NO pase (o cuántas veces suena) en el reloj real del navegador
    const sn = await pantalla(tn, `/panel/${N}/hoy`, '404'); await dormir(17000);
    ok(sn.__vivo === 1 && await franja(sn).count() === 0, '404: pregunta una vez y queda como hoy', sn.__vivo); await sn.close();
    const tb = await contexto(true, TEL.DUE, [BLOQUEADO]); await tb.addInitScript(() => localStorage.setItem('tl-panel-sonido', '1'));
    const sb = await pantalla(tb, `/panel/${N}/hoy`, 'bloqueado');
    ok(await espera(() => enFranja(sb, /El navegador bloqueó el sonido/), 8000) && await boton(sb, 'Activar sonido').count() === 1, 'bloqueado por el navegador: se dice, con cómo activarlo');
    ok(await sb.evaluate(() => window.__despierta) === 0, 'y no pide la pantalla encendida'); await foto(sb, 'franja-390-bloqueado'); await sb.close();

    console.log('J · La vista del equipo se refresca y no suena (regla 3)');
    const te = await contexto(false, TEL.EQ); await te.addInitScript(() => localStorage.setItem('tl-panel-sonido', '1'));
    const se = await pantalla(te, `/panel/${N}/hoy?equipo=1`, 'equipo');
    const visto = await op('order'); await dormir(1000);
    ok(await espera(() => seVe(se, visto.num), 17000), 'se pone al día cada 15 s');
    ok(se.__vivo === 0 && await franja(se).count() === 0 && await tonos(se) === 0, 'sin conexión, sin franja y sin sonido');

    ok(!err.length, `sin errores en el navegador ${err.slice(0, 3).join(' | ')}`);
    console.log('\n✓ a2-ui-panel');
  } catch (e) { console.log('  ✗', e.message); process.exitCode = 1; }
  finally {
    if (b) await b.close();
    try {
      await db.query(`update feature_flags set enabled = $1 where key = 'panel.en_vivo'`, [antes.enabled]);
      await cerrarPendientes();
      await db.query(`update businesses set status = 'suspended' where id = $1`, [N]);
      // Las cuentas de esta prueba salen del rango 555: sus operaciones (números y negocios de mentira) no son para las pruebas que toman «una de cada familia» (compa7d).
      await db.query(`update users set phone = '+1999' || lpad(floor(random() * 10000000)::int::text, 7, '0') where last_name = 'A2ui' and is_test and phone like '+1570555%'`);
    } catch (e) { console.log(e.message); }
    await db.end().catch(() => undefined);
  }
})();
