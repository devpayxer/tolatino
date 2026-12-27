// 24 dic · Que nadie toque «Enviar» y no vea por qué no se envió (apps/web/lib/ver-aviso.ts). En teléfono (390 × 844) y computadora (1280 × 860), en seis pantallas de familias distintas y SIN desplazar
// a mano: reservar cita (Belleza), recomendar un negocio (formulario largo con columna pegada), tu reserva de mesa (la hoja de cancelar), mis seguros (Mi cuenta), pagar el pedido (Comida) y tu visita
// (el estado de algo ya pedido). En cada una: 1) el error sale entero dentro de la ventana y nada lo tapa (cabecera, barra fija, hoja); 2) si ya se ve, tocar otra vez no mueve la pantalla;
// 3) un segundo error distinto también se ve. Además: Booking en computadora lo dice ENCIMA del botón; con «reducir movimiento» llega sin animación; y un error que llega solo no quita de la
// vista el campo donde se está escribiendo. En el panel (390 y 1440), «Citas» de un servicio del hogar: el porqué del monto sale al parar de teclear o al salir del campo, justo debajo del que falla, sin que la barra de «Guardar» lo tape; y en
// un editor con varias faltas (servicio nuevo), en el teléfono el porqué va en esa barra.
// Y los dos casos graves de pagar, con quien ya bajó hasta el botón o lo mira desde arriba: el rechazo del SERVIDOR por la edad (junto a la casilla de la
// edad; con el alcohol de la cuenta en pausa, arriba con lo que se puede hacer) y la casilla de los avisos de DoorDash sin marcar (junto a la casilla).
// Las banderas («alcohol.venta», «reparto.drive») y la regla del alcohol se dejan como estaban.
// Uso: node pruebas/e2e/error-a-la-vista.cjs (base y app arriba). Los negocios y las personas son de esta prueba. Las capturas quedan en PRUEBAS_SALIDA (error-vista-*.png).
const { chromium } = require('playwright'); const { randomUUID } = require('crypto');
const X = require('../lib/citas-negocio-base.cjs');
const { tarjeta, direccion } = require('../lib/negocio-nuevo.cjs');
const { base } = require('../lib/alcohol-venta-base.cjs'); // un negocio con su licencia de licor verificada, como la app
const { sql, ok, cita, primero, B, TZ, ENT, RUN } = X;
const VENT = { tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, pc: { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 } };
const mesas = [], otros = []; // lo que esta prueba crea aparte de la base común
const RED = /Revisa tu conexión|Sin conexión\. No se guardó nada/;
const boton = (p, re) => p.getByRole('button', { name: re }).filter({ visible: true }).first();
const toca = (p, re) => boton(p, re).click();

/* Dónde está el mensaje que se ve y qué lo tapa: nueve puntos del recuadro, y en todos tiene que estar él. */
const mide = (p, re) => p.evaluate(([src, fl]) => {
  const n = [...document.querySelectorAll('[role="alert"]')].filter((e) => e.getClientRects().length && new RegExp(src, fl).test(e.innerText.replace(/\s+/g, ' ')));
  if (n.length !== 1) return { n: n.length };
  const e = n[0], r = e.getBoundingClientRect(), tapa = [];
  for (const y of [r.top + 2, (r.top + r.bottom) / 2, r.bottom - 2]) for (const x of [r.left + 16, (r.left + r.right) / 2, r.right - 16] /* sin las esquinas redondas */) {
    const h = document.elementFromPoint(x, y); if (!h || !(h === e || e.contains(h))) tapa.push(h ? `${h.tagName} ${(h.closest('[data-screen-label]') ?? h).getAttribute('data-screen-label') ?? ''} ${String(h.className).slice(0, 60)}` : 'fuera');
  }
  return { n: 1, top: Math.round(r.top), bottom: Math.round(r.bottom), alto: innerHeight, tapa };
}, [re.source, re.flags]);
const dentro = (m) => m.n === 1 && m.top >= 0 && m.bottom <= m.alto && !m.tapa.length;
const sitio = (p) => p.evaluate(() => [scrollY, ...[...document.querySelectorAll('*')].filter((e) => e.scrollTop).map((e) => e.scrollTop)].join());
/* Quieta: el mismo sitio en cinco lecturas seguidas (300 ms), pasada la segunda mirada de la pieza (0,9 s). */
const quieta = async (p) => { await p.waitForTimeout(1000); let a = await sitio(p), igual = 0; for (let i = 0; i < 60 && igual < 5; i++) { await p.waitForTimeout(60); const b = await sitio(p); igual = a === b ? igual + 1 : 0; a = b; } };
const seVe = async (p, re, que, foto) => {
  await p.waitForFunction(([s, f]) => [...document.querySelectorAll('[role="alert"]')].some((e) => e.getClientRects().length && new RegExp(s, f).test(e.innerText.replace(/\s+/g, ' '))), [re.source, re.flags], { timeout: 20000 });
  await quieta(p); const m = await mide(p, re); if (foto) await p.screenshot({ path: ENT.OUT + `error-vista-${foto}.png` });
  ok(dentro(m), `${que}: el error está entero a la vista y nada lo tapa (${JSON.stringify(m)})`);
};
/* Con el error ya a la vista, el mismo toque da el mismo error y la pantalla sigue donde estaba.
   El sitio se lee en el momento del toque: si el botón queda fuera de la ventana (columna pegada más alta que ella), quien lo toca baja antes hasta él. */
const noSeMueve = async (p, bt, re, que) => {
  await boton(p, bt).scrollIntoViewIfNeeded(); await p.evaluate(() => addEventListener('pointerdown', () => { window.__toque = scrollY; }, { capture: true, once: true }));
  await toca(p, bt); await seVe(p, re, `${que}, otra vez`); const [a, b] = await p.evaluate(() => [window.__toque, scrollY]); ok(Math.abs(a - b) <= 1, `${que}: con el error ya a la vista, la pantalla no se mueve (${a} → ${b})`);
};
/* Safari corta una animación si la pantalla cambia mientras baja o sube (iPhone SE, 25 dic: el error quedaba 327 px por encima). Aquí se corta a
   propósito, medio segundo desde la primera: lo que hay que ver tiene que llegar igual. */
const corta = (p) => p.evaluate(() => { window.__cortes = 0; let hasta = 0;
  const frena = (o, m) => { const de = o[m]; o[m] = function (...a) { if (a[0]?.behavior === 'smooth') { hasta ||= performance.now() + 500; if (performance.now() < hasta) { window.__cortes++; return; } } return de.apply(this, a); }; };
  frena(window, 'scrollTo'); frena(Element.prototype, 'scrollTo'); frena(Element.prototype, 'scrollIntoView'); });
const cortada = async (p, que) => ok(await p.evaluate(() => window.__cortes) > 0, `${que}: la animación se cortó de verdad`);
const sinRed = async (p, f) => { await p.context().setOffline(true); try { await f(); } finally { await p.context().setOffline(false); } };

(async () => {
  const br = await chromium.launch(), errores = [], deshacer = [];
  let A = null;
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora');
    sql(`update users set last_name = 'Reyes' where id = '${Ana.id}'`);
    const P = {}; for (const k of ['tel', 'pc']) { P[k] = await (await br.newContext(VENT[k])).newPage(); P[k].on('pageerror', (e) => errores.push(`${k} ${e.message}`)); await X.entrar(P[k], Ana.tel); }

    console.log('1 · Reservar cita');
    const bell = X.negocio('NEG-BELL', 'errvista', Dora), svc = X.servicio(bell.id, null, 3000); X.hace(svc, bell.dueno);
    for (const d of [3, 4, 5, 6]) cita(bell.id, Ana, '', { d, h: 10 }, { svc, status: 'pending' });
    const enviar = /^(Enviar solicitud|Confirmar cita)/, tope = /Puedes tener hasta 4/;
    for (const [k, p] of Object.entries(P)) {
      await p.goto(B + `/n/${bell.id}/cita?s=${svc}&con=any&i=7&h=840`);
      if (k === 'tel') await toca(p, /^Continuar$/); await boton(p, enviar).waitFor(); await p.waitForLoadState('networkidle');
      ok(await p.evaluate(() => scrollY) === 0, `${k}: la pantalla está arriba del todo y nadie la ha movido`);
      await toca(p, enviar); await seVe(p, tope, `cita ${k}`, `cita-${k}`);
      if (k === 'pc') { const [e, b] = [await p.locator('[role="alert"]').filter({ visible: true, hasText: tope }).boundingBox(), await boton(p, enviar).boundingBox()]; ok(e.y + e.height <= b.y, `computadora: el error va encima del botón (${Math.round(e.y + e.height)} ≤ ${Math.round(b.y)})`); }
      await noSeMueve(p, enviar, tope, `cita ${k}`);
      await sinRed(p, async () => { await toca(p, enviar); await seVe(p, RED, `cita ${k}, segundo error`); });
    }
    await P.pc.setViewportSize({ width: 1440, height: 900 }); await P.pc.goto(B + `/n/${bell.id}/cita?s=${svc}&con=any&i=7&h=840`); await boton(P.pc, enviar).waitFor(); await P.pc.waitForLoadState('networkidle');
    await toca(P.pc, enviar); await seVe(P.pc, tope, 'cita a 1440 × 900'); await noSeMueve(P.pc, enviar, tope, 'cita a 1440 × 900'); await P.pc.setViewportSize(VENT.pc.viewport);

    console.log('2 · Recomendar un negocio');
    const lugar = `Pupusería Errvista ${RUN}`, manda = /^Enviar recomendación$/;
    for (const [k, p] of Object.entries(P)) {
      await p.goto(B + '/recomendar'); await boton(p, manda).waitFor(); await p.waitForLoadState('networkidle');
      await toca(p, manda); await seVe(p, /TE FALTA/, `recomendar ${k}, lo que falta`, `recomendar-${k}`);
      await p.getByPlaceholder('Ej.: Pica Pollo La Vieja Fefa').click(); await p.keyboard.type('Un nombre'); await quieta(p); // corregir acorta la lista: no arrastra de vuelta
      const campo = await p.getByPlaceholder('Ej.: Pica Pollo La Vieja Fefa').boundingBox();
      ok(await p.locator('[role="alert"]').filter({ visible: true, hasText: 'Escribe el nombre del negocio' }).count() === 0 && campo.y >= 0 && campo.y + campo.height <= p.viewportSize().height, `recomendar ${k}: al corregir, la lista se acorta y no arrastra de vuelta (el campo sigue a la vista)`);
      await p.getByPlaceholder('Ej.: Pica Pollo La Vieja Fefa').fill(lugar); await p.getByText('Comida y Bebidas', { exact: true }).click(); await p.getByPlaceholder('Calle o dirección').fill('210 N Wyoming St'); await p.getByText('Soy cliente', { exact: true }).click();
      await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await sinRed(p, async () => { await toca(p, manda); await seVe(p, /Sin conexión\. No se guardó nada/, `recomendar ${k}, sin conexión`); await noSeMueve(p, manda, /Sin conexión\. No se guardó nada/, `recomendar ${k}`); });
      await toca(p, manda);
      if (k === 'tel') { await p.getByText('Recomendación enviada').first().waitFor({ timeout: 20000 }); ok(true, 'con conexión, la misma se envía'); } else await seVe(p, /Ya recomendaste este negocio/, 'recomendar pc, segundo error');
    }

    console.log('3 · Tu reserva de mesa: la hoja de cancelar');
    for (const [k, p] of Object.entries(P)) {
      const num = primero(sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, party_size, details, pay_mode, respond_by, answered_at, confirmed_at, client_key, is_test)
        values ('R-' || nextval('operations_table_seq'), 'table', 'hzl', '${bell.id}', '${Ana.id}', 'confirmed', ((now() at time zone '${TZ}')::date + 6 + time '18:00') at time zone '${TZ}', 90, 2, '{"area":"salon","sms":true}'::jsonb, 'none', now(), now(), now(), '${randomUUID()}', true) returning number`));
      mesas.push(num); await p.goto(B + `/reserva/${num}`); await p.waitForLoadState('networkidle'); await toca(p, /^Cancelar reservación$/); const si = /^Sí, cancelar$/; await boton(p, si).waitFor();
      await sinRed(p, async () => { await toca(p, si); await seVe(p, RED, `mesa ${k}`, `mesa-${k}`); await noSeMueve(p, si, RED, `mesa ${k}`); });
      sql(`update operations set status = 'done' where number = '${num}'`); await toca(p, si); await p.waitForFunction(() => ![...document.querySelectorAll('[role="alert"]')].some((e) => e.getClientRects().length && /Revisa tu conexión/.test(e.innerText)), null, { timeout: 20000 });
      await seVe(p, /^(?!.*Revisa tu conexión).{8,}/, `mesa ${k}, segundo error`);
    }

    console.log('4 · Mis seguros');
    for (const [k, p] of Object.entries(P)) {
      await p.goto(B + '/cuenta/seguros'); await p.waitForLoadState('networkidle'); if (!(await boton(p, /^Guardar seguro$/).count())) await p.getByText(/^Agregar/).filter({ visible: true }).first().click();
      const g = /^Guardar seguro$/; await toca(p, g); await seVe(p, /Elige tu seguro\./, `seguros ${k}`, `seguros-${k}`); await noSeMueve(p, g, /Elige tu seguro\./, `seguros ${k}`);
      await p.getByText('Privado', { exact: false }).filter({ visible: true }).first().click(); await toca(p, g); await seVe(p, /Elige tu plan\./, `seguros ${k}, segundo error`);
    }

    console.log('5 · Pagar el pedido');
    const rest = `cn-errcomida-${RUN}`, sub = primero(sql(`select s.id from subcategories s where s.category_id = 'NEG-FOOD' and s.status = 'on' and not exists (select 1 from subcategory_controls k where k.subcategory_id = s.id) order by s.id limit 1`));
    sql(`insert into businesses (id, city_id, category_id, name, status, modules_on, subcategory_ids, owner_user_id, address) values ('${rest}', 'hzl', 'NEG-FOOD', 'Fonda Errvista CN', 'active', '{menu,pedidos}', '{${sub}}', '${Dora.id}', '412 N Wyoming St')`); otros.push(rest);
    sql(`insert into business_hours (business_id, module, weekday, open, ranges) select '${rest}', '', d, true, '[["00:00","00:00"]]'::jsonb from generate_series(0, 6) d`);
    sql(`insert into delivery_settings (business_id, pickup, pay_card, pay_cash_pickup) values ('${rest}', true, false, true) on conflict (business_id) do update set pickup = true, pay_card = false, pay_cash_pickup = true`);
    sql(`insert into business_members (business_id, user_id, kind, status, display_name) values ('${rest}', '${Dora.id}', 'owner', 'active', 'Dora')`); sql(`insert into business_stats_cache (business_id, plan) values ('${rest}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
    const sec = primero(sql(`insert into item_sections (business_id, module, name) values ('${rest}', 'menu', '{"es":"Todo","en":"All"}') returning id`)), it = primero(sql(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, stock_mode, subcategory_id) values ('${rest}', 'menu', ${sec}, '{"es":"Plato","en":"Dish"}', 1500, 6, '{pick,dlv}', 'none', '${sub}') returning id`));
    for (const [k, p] of Object.entries(P)) {
      await p.goto(B + `/n/${rest}`); await p.evaluate(([x, i]) => { localStorage.setItem('tl-carrito-v1', JSON.stringify({ [x]: { at: Date.now(), lines: [{ id: i, ch: {}, q: 1, nt: '', k: {} }] } })); localStorage.setItem('tl-modo-v1', JSON.stringify({ [x]: 'pickup' })); }, [rest, it]);
      await p.goto(B + `/n/${rest}/pagar`); await p.waitForLoadState('networkidle'); const e = /^Enviar pedido/; await boton(p, e).waitFor();
      await p.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' })); // el error sale arriba: quien revisó hasta el final está abajo
      await sinRed(p, async () => { await toca(p, e); await seVe(p, RED, `pagar ${k}`, `pagar-${k}`); await noSeMueve(p, e, RED, `pagar ${k}`); });
      await p.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' })); await corta(p);
      await sinRed(p, async () => { await toca(p, e); await seVe(p, RED, `pagar ${k}, con la animación cortada`); }); if (k === "tel") await cortada(p, "pagar tel");
      sql(`update items set price_cents = price_cents + 100 where id = ${it}`); await p.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
      await toca(p, e); await p.waitForFunction(() => ![...document.querySelectorAll('[role="alert"]')].some((n) => n.getClientRects().length && /Revisa tu conexión/.test(n.innerText)), null, { timeout: 20000 }); await seVe(p, /^(?!.*Revisa tu conexión).{8,}/, `pagar ${k}, segundo error`);
    }

    console.log('6 · Tu visita, ya pedida');
    const inm = X.negocio('NEG-INMUEBLE', 'errinm', Dora), casa = primero(sql(`insert into items (business_id, name, price_cents, sell, status) values ('${inm.id}', '{"es":"Casa Errvista","en":"Errvista house"}'::jsonb, 0, false, 'live') returning id`));
    for (const [k, p] of Object.entries(P)) {
      const num = 'D-' + primero(sql(`select nextval('visit_seq')`)); mesas.push(num);
      sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, respond_by, confirmed_at) values ('${num}', 'visit', 'hzl', '${inm.id}', '${Ana.id}', 'confirmed', now() + interval '5 days',
        jsonb_build_object('what', 'visita', 'dia', ((now() at time zone '${TZ}')::date + 5)::text, 'min', 600, 'item_id', ${casa}, 'item', '{"es":"Casa Errvista","en":"Errvista house"}'::jsonb), 0, 0, 'none', gen_random_uuid(), true, null, now())`);
      await p.goto(B + `/vis/${num}`); await p.waitForLoadState('networkidle'); const c = /^Cancelar la visita$/;
      await sinRed(p, async () => { await toca(p, c); await seVe(p, RED, `visita ${k}`, `visita-${k}`); });
      sql(`update operations set status = 'done' where number = '${num}'`); await toca(p, c); await p.waitForFunction(() => ![...document.querySelectorAll('[role="alert"]')].some((n) => n.getClientRects().length && /Revisa tu conexión/.test(n.innerText)), null, { timeout: 20000 });
      await seVe(p, /^(?!.*Revisa tu conexión).{8,}/, `visita ${k}, segundo error`);
    }

    console.log('7 · Con «reducir movimiento» y mientras se escribe');
    const q = await (await br.newContext({ ...VENT.tel, reducedMotion: 'reduce' })).newPage(); q.on('pageerror', (e) => errores.push(e.message)); await X.entrar(q, Ana.tel);
    await q.goto(B + `/n/${bell.id}/cita?s=${svc}&con=any&i=7&h=840`); await toca(q, /^Continuar$/); await boton(q, enviar).waitFor(); await q.waitForLoadState('networkidle');
    await q.evaluate(() => { window.__suave = 0; const o = window.scrollTo; const f = Element.prototype.scrollTo; window.scrollTo = function (a, ...r) { if (a?.behavior === 'smooth') window.__suave++; return o.call(this, a, ...r); }; Element.prototype.scrollTo = function (a, ...r) { if (a?.behavior === 'smooth') window.__suave++; return f.call(this, a, ...r); }; });
    await toca(q, enviar); await seVe(q, tope, 'cita, reducir movimiento'); ok(await q.evaluate(() => window.__suave) === 0, 'llega sin animación');

    // El rechazo tarda (1,5 s) y mientras tanto la persona se fue a escribir su nota: ni pierde el foco ni se le mueve la pantalla; al volver a tocar «Enviar», sí se le enseña.
    const w = P.pc; await w.goto(B + `/n/${bell.id}/cita?s=${svc}&con=any&i=7&h=840`); await w.waitForLoadState('networkidle');
    await w.route('**/cita?*', async (r) => { if (r.request().method() === 'POST') await new Promise((s) => setTimeout(s, 1500)); await r.continue(); });
    await w.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' })); await toca(w, enviar); const nota = w.locator('textarea').filter({ visible: true }).first(); await nota.focus(); await w.keyboard.type('Llego en bus'); const y0 = await w.evaluate(() => scrollY);
    await w.locator('[role="alert"]').filter({ visible: true, hasText: tope }).waitFor({ timeout: 20000 }); await quieta(w);
    ok(await w.evaluate(() => scrollY) === y0 && await nota.evaluate((e) => document.activeElement === e) && /Llego en bus/.test(await nota.inputValue()), `escribiendo la nota: el error no mueve la pantalla (${y0}) ni quita el foco`);
    await toca(w, enviar); await seVe(w, tope, 'y al volver a tocar «Enviar»');

    console.log('8 · Panel: «Citas» y el porqué de un «Guardar» apagado');
    const casaDep = X.negocio('NEG-HOGAR', 'errdep', Dora), ANCHOS = { tel: VENT.tel, pc: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } };
    const rotulo = { dep: 'DEPÓSITO', desde: 'TRABAJO GRANDE · DESDE', grande: 'DEPÓSITO DEL TRABAJO GRANDE', min: 'SOLO SI EL TRABAJO CUESTA DESDE · OPCIONAL' };
    for (const [k, v] of Object.entries(ANCHOS)) {
      const p = await (await br.newContext(v)).newPage(); p.on('pageerror', (e) => errores.push(`panel ${k} ${e.message}`)); await X.entrar(p, Dora.tel);
      await p.goto(B + `/panel/${casaDep.id}/vendes/citas`); await p.waitForLoadState('networkidle');
      const campo = (r) => p.getByLabel(r, { exact: true }).filter({ visible: true }).first(), guardar = () => p.getByRole('button', { name: 'Guardar', exact: true }).filter({ visible: true }).last();
      await campo(rotulo.dep).waitFor({ timeout: 20000 });
      /* El campo vacío, tocado donde está (sin desplazar a mano) y escrito tecla a tecla: su porqué, debajo y entero a la vista. */
      const escribe = async (r, v2) => { await campo(r).click(); await campo(r).fill(''); await p.keyboard.type(v2); };
      const debajo = async (r, re, que, foto) => {
        await seVe(p, re, `${que} ${k}`, foto && `${foto}-${k}`);
        const [c, a] = [await campo(r).boundingBox(), await p.locator('[role="alert"]').filter({ visible: true, hasText: re }).boundingBox()];
        ok(a.y >= c.y + c.height && a.y - (c.y + c.height) < 160 && c.y >= 0, `${que} ${k}: justo debajo de su campo, que sigue a la vista (${Math.round(c.y + c.height)} → ${Math.round(a.y)})`);
        ok(await guardar().isDisabled(), `${que} ${k}: «Guardar» apagado`);
      };
      // Escribir un monto que vale no avisa a media cifra («1», «10», «100»); al salir del campo con uno que no vale, sale enseguida.
      await p.evaluate(() => { window.__avisos = []; new MutationObserver(() => { for (const e of document.querySelectorAll('[data-bajo-campo]')) window.__avisos.push(e.innerText); }).observe(document.body, { childList: true, subtree: true }); });
      const avisos = () => p.evaluate(() => window.__avisos.splice(0)), y0 = await campo(rotulo.dep).evaluate((e) => { e.focus(); e.select(); return e.getBoundingClientRect().top; });
      await p.keyboard.type('100', { delay: 250 }); await p.waitForTimeout(1300);
      ok(!(await avisos()).length && await campo(rotulo.dep).inputValue() === '100' && await campo(rotulo.dep).evaluate((e) => e.getBoundingClientRect().top) === y0, `depósito ${k}: escribir 100 no avisa a media cifra ni mueve la pantalla`);
      await campo(rotulo.dep).fill('7'); ok(await guardar().isDisabled() && !(await avisos()).length, `depósito ${k}: con «7» recién escrito, «Guardar» ya está apagado y el aviso espera`);
      await p.keyboard.press('Tab'); await p.waitForTimeout(250); ok((await avisos()).some((t) => /de 5 en 5/.test(t)), `depósito ${k}: al salir del campo, el porqué sale enseguida`);
      await escribe(rotulo.dep, '7'); await debajo(rotulo.dep, /El depósito va de 5 en 5/, 'depósito que no sirve', 'citas-deposito');
      await campo(rotulo.dep).fill('20');
      const gr = p.getByRole('switch', { name: /Más depósito en trabajos grandes/ }).filter({ visible: true }).first();
      await gr.evaluate((e) => { e.scrollIntoView({ block: 'end', behavior: 'instant' }); window.scrollBy({ top: 120, behavior: 'instant' }); }); // el interruptor, abajo del todo: lo que aparece nace fuera de la pantalla
      await gr.click(); await debajo(rotulo.desde, /Falta desde qué precio es un trabajo grande/, 'trabajo grande sin sus montos', 'citas-grande');
      await escribe(rotulo.desde, '1000'); await debajo(rotulo.grande, /Falta el depósito del trabajo grande/, 'falta su depósito');
      await escribe(rotulo.grande, '150'); await escribe(rotulo.min, '7'); await debajo(rotulo.min, /«Solo si el trabajo cuesta desde» va de 5 en 5/, 'mínimo que no sirve', 'citas-minimo');

      // Varias faltas a la vez (un servicio nuevo): en el teléfono el porqué va en la barra de «Guardar»; en computadora, justo encima del botón.
      await p.goto(B + `/panel/${casaDep.id}/vendes/servicios?det=of:new`); await p.waitForLoadState('networkidle');
      const nota = p.getByText(/Para guardar falta:/).filter({ visible: true }), agregar = p.getByRole('button', { name: 'Agregar', exact: true }).filter({ visible: true }).last();
      await nota.first().waitFor({ timeout: 20000 });
      const [n, b] = [await nota.first().boundingBox(), await agregar.boundingBox()];
      ok(await nota.count() === 1 && await agregar.isDisabled() && n.y >= 0 && n.y + n.height <= b.y + 1 && (k !== 'tel' || (b.y + b.height <= p.viewportSize().height && await p.locator('[data-falta]').getByText(/Para guardar falta:/).count() === 1)), `servicio nuevo ${k}: lo que falta se dice una sola vez y encima de «Agregar»`);
      await p.screenshot({ path: ENT.OUT + `error-vista-falta-${k}.png` }); await p.context().close();
    }

    console.log('9 · El porqué junto al botón apagado: la hoja del vehículo y «Quiénes somos» del panel');
    await P.tel.goto(B + '/cuenta/vehiculos'); await P.tel.waitForLoadState('networkidle'); await P.tel.getByRole('button', { name: /^Agregar/ }).filter({ visible: true }).first().click();
    const gv = boton(P.tel, /^Guardar vehículo$/); await gv.waitFor();
    const porque = async (p, loc, bt, que) => { await quieta(p); const [f, b] = [await loc.boundingBox(), await bt.boundingBox()];
      ok(await bt.isDisabled() && f && f.y >= 0 && f.y + f.height <= b.y + 1 && b.y + b.height <= p.viewportSize().height, `${que}: el porqué va encima del botón apagado, los dos a la vista`); };
    await porque(P.tel, P.tel.getByText('Falta: la marca · el modelo · el año · el tipo'), gv, 'vehículo sin llenar');
    await P.tel.getByRole('dialog').getByRole('button', { name: 'Toyota', exact: true }).click(); await P.tel.getByRole('dialog').getByRole('button', { name: 'Corolla', exact: true }).click();
    await porque(P.tel, P.tel.getByText('Falta: el año', { exact: true }), gv, 'vehículo sin año');
    // Un VIN que no vale: su error va bajo el campo y se quita al corregirlo, sin volver a guardar.
    const dv = P.tel.getByRole('dialog'), vin = dv.locator('#veh-vin'), malVin = dv.locator('#veh-vin-e');
    await dv.getByRole('button', { name: '2018', exact: true }).click(); await vin.fill('ABC123'); await toca(P.tel, /^Guardar vehículo$/); await malVin.waitFor({ timeout: 20000 });
    ok(await vin.getAttribute('aria-invalid') === 'true', 'vehículo: el VIN que no vale lo dice bajo su campo');
    await vin.fill('ABC1234'); ok(await malVin.count() === 0 && await vin.getAttribute('aria-invalid') === 'false', 'y al corregirlo, el error se quita solo');
    const sobre = await (await br.newContext(VENT.tel)).newPage(); sobre.on('pageerror', (e) => errores.push(`panel sobre ${e.message}`)); await X.entrar(sobre, Dora.tel);
    await sobre.goto(B + `/panel/${casaDep.id}/pagina/about`); await sobre.waitForLoadState('networkidle');
    const anio = sobre.getByLabel('AÑO EN QUE ABRISTE · OPCIONAL', { exact: true }).filter({ visible: true }).first(); await anio.waitFor({ timeout: 20000 }); await anio.fill('19');
    await porque(sobre, sobre.locator('[data-falta]').getByText('El año lleva cuatro números.'), sobre.getByRole('button', { name: 'Guardar', exact: true }).filter({ visible: true }).last(), 'año de dos cifras');
    await sobre.context().close();

    console.log('10 · Pagar: el servidor dice que no por la edad, y con el alcohol de la cuenta en pausa');
    A = base('error-a-la-vista', { ok, resumen: () => ({ checks: 0, fallas: 0 }) });
    const N = await A.negocio({ comida: true });
    otros.push(N.B);
    sql(`insert into business_hours (business_id, module, weekday, open, ranges) select '${N.B}', '', d, true, '[["00:00","00:00"]]'::jsonb from generate_series(0, 6) d on conflict do nothing`);
    sql(`update business_hours set open = true, ranges = '[["00:00","00:00"]]'::jsonb where business_id = '${N.B}'`);
    sql(`insert into delivery_settings (business_id, pickup, delivery, pay_card, pay_cash_pickup, pay_cash_delivery, who, fee_cents) values ('${N.B}', true, true, true, true, true, 'team', 300)
      on conflict (business_id) do update set pickup = true, delivery = true, pay_card = true, pay_cash_delivery = true, auto_accept = false, who = 'team', fee_cents = 300, free_over_cents = 0, min_order_cents = 0`);
    sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ('${N.B}', 'acct_sim_${N.B}', 'enabled', true, true, true)
      on conflict (business_id) do update set status = 'enabled', charges_enabled = true, payouts_enabled = true, simulated = true, payouts_paused = false`);
    sql(`insert into platform_config (key, value, note, updated_by) values ('entorno', '"pruebas"'::jsonb, 'Sandbox (error-a-la-vista)', 'semilla') on conflict (key) do update set value = excluded.value`);
    // La venta de alcohol: la bandera en la ciudad, el «vendo» del negocio y una regla de PA a cualquier hora (la versión de antes vuelve al terminar).
    const enciende = (llave) => { const [e, a, c] = sql(`select enabled::text || '|' || scope || '|' || coalesce(cities::text, '{}') from feature_flags where key = '${llave}'`).split('|');
      deshacer.push(() => sql(`update feature_flags set enabled = ${e}, scope = '${a}', cities = '${c}'::text[] where key = '${llave}'`));
      sql(`update feature_flags set enabled = true, scope = 'city', cities = array(select distinct unnest(coalesce(cities, '{}') || array['hzl']::text[])) where key = '${llave}'`); };
    enciende('alcohol.venta');
    const COLS = 'state, type_key, hours, hours_domingo, cerveza_ml_max, vino_ml_max, rtd_ml_max, licor_ml_max, entrega_clases, exige_transportista, exige_ramp, solo_tarjeta, un_pedido_activo, fabrica, created_by, reason';
    const regla0 = primero(sql(`select coalesce((select id from alcohol_rules where state = 'PA' and type_key = 'R' order by id desc limit 1), 0)`));
    sql(`insert into alcohol_rules (${COLS}) values ('PA', 'R', (select jsonb_object_agg(d::text, '[0, 1440]'::jsonb) from generate_series(1, 7) d), null, 5678, 3000, 0, 0, '{cerveza,vino}', false, false, true, false, false, '${N.ADMIN}', 'Prueba error-a-la-vista')`);
    if (regla0 !== '0') deshacer.push(() => sql(`insert into alcohol_rules (${COLS}) select ${COLS} from alcohol_rules where id = ${regla0}`));
    sql(`insert into business_alcohol_rules (business_id, city_id, vende, pickup, entrega_equipo, actor, created_by, reason) values ('${N.B}', 'hzl', true, true, true, 'negocio', '${N.DUENA}', 'Prueba error-a-la-vista')`);

    /* Alguien que puede pagar con tarjeta, con ese carrito, parado en la pantalla de pagar (tel y pc). */
    const cliente = async (nombre) => { const q = await X.persona(br, nombre); tarjeta(q.tel); direccion(q.tel); await q.p.context().close(); return q; };
    const alPagar = async (k, quien, item, modo, q = 1) => {
      const p = await (await br.newContext(VENT[k])).newPage(); p.on('pageerror', (e) => errores.push(`pagar ${k} ${e.message}`)); await X.entrar(p, quien.tel);
      await p.goto(B + `/n/${N.B}`); await p.evaluate(([x, i, m, n]) => { localStorage.setItem('tl-carrito-v1', JSON.stringify({ [x]: { at: Date.now(), lines: [{ id: i, ch: {}, q: n, nt: '', k: {} }] } })); localStorage.setItem('tl-modo-v1', JSON.stringify({ [x]: m })); }, [N.B, item, modo, q]);
      await p.goto(B + `/n/${N.B}/pagar`); await p.waitForLoadState('networkidle'); await boton(p, /^Enviar pedido/).waitFor({ timeout: 20000 });
      await p.getByText(/Retenemos|Se cobran/).filter({ visible: true }).first().waitFor({ timeout: 20000 });
      return p;
    };
    const declara = async (p) => { await p.getByLabel('FECHA DE NACIMIENTO', { exact: true }).filter({ visible: true }).first().fill('08/22/1990'); await p.locator('[data-alcohol-confirma]').filter({ visible: true }).first().click(); };
    const arriba = (p) => p.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    const abajo = (p) => p.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    const enviarP = /^Enviar pedido/;

    // Declaró menos de 21 hace un momento: ahora escribe otra fecha y el SERVIDOR la rechaza (la espera).
    const Mena = await cliente('Mena'), hace18 = `${new Date().getUTCFullYear() - 18}-01-15`;
    const decl = await A.ED.declararEdad(Mena.id, hace18, 'cuenta', { ciudad: 'hzl' }); ok(decl.ok && decl.resultado === 'menor', 'quien paga ya había declarado menos de 21');
    for (const k of Object.keys(VENT)) {
      const p = await alPagar(k, Mena, N.I.cerveza, 'pickup'), espera = /Por ahora no puedes pedir alcohol con esta cuenta/;
      await declara(p); await arriba(p);
      const caja = await p.locator('[data-alcohol-edad]').filter({ visible: true }).first().boundingBox();
      ok(caja.y + caja.height > VENT[k].viewport.height * 0.75, `edad ${k}: arriba del todo, el final de la caja de la edad queda abajo (${Math.round(caja.y + caja.height)})`);
      await toca(p, enviarP); await seVe(p, espera, `pagar, rechazo por la edad ${k}`, `pagar-edad-${k}`);
      ok(await p.locator('[data-alcohol-edad] [role="alert"]').filter({ visible: true, hasText: espera }).count() === 1, `edad ${k}: el porqué va dentro de la caja de la edad`);
      await abajo(p); await p.getByLabel('FECHA DE NACIMIENTO', { exact: true }).filter({ visible: true }).first().fill('08/22/1990'); await abajo(p); await toca(p, enviarP); await seVe(p, espera, `pagar, rechazo por la edad ${k}, otra vez desde el final`);
      await p.context().close();
    }

    // El equipo pausó el alcohol de esta cuenta: el porqué va arriba, con lo que se puede hacer.
    const Pau = await cliente('Pau'), pausa = (on) => sql(`insert into alcohol_bloqueos (subject_kind, subject_id, paused, motive, reason, by_staff) values ('user', '${Pau.id}', ${on}, 'prueba', 'Prueba error-a-la-vista', '${N.ADMIN}')`);
    pausa(true); deshacer.push(() => pausa(false));
    for (const k of Object.keys(VENT)) {
      const p = await alPagar(k, Pau, N.I.cerveza, 'pickup'), dice = /Esta cuenta no puede pedir alcohol/;
      if (await p.getByLabel('FECHA DE NACIMIENTO', { exact: true }).filter({ visible: true }).count()) await declara(p); else await p.locator('[data-alcohol-confirma]').filter({ visible: true }).first().click();
      await abajo(p); // quien revisó hasta el final está abajo
      await toca(p, enviarP); await seVe(p, dice, `pagar, cuenta en pausa ${k}`, `pagar-pausa-${k}`);
      await p.context().close();
    }

    console.log('11 · Pagar: la casilla de los avisos de DoorDash');
    enciende('reparto.drive');
    sql(`update items set sort = -1 where id = ${N.I.postre}`); // en plan gratis solo se venden los primeros platos del menú
    sql(`insert into business_drive_rules (business_id, city_id, drive_mode, customer_mode, customer_fee_cents, business_cap_cents, created_by) values ('${N.B}', 'hzl', 'fallback', 'fixed', 450, 800, '${N.ADMIN}')`);
    const Dani = await cliente('Dani');
    for (const k of Object.keys(VENT)) {
      const p = await alPagar(k, Dani, N.I.postre, 'delivery', 4), /* $18: sobre el mínimo de la regla */ falta = /Marca que aceptas los avisos de DoorDash/;
      await p.locator('[data-avisos-drive]').filter({ visible: true }).first().waitFor({ timeout: 20000 });
      const antes = sql(`select count(*) from operations where user_id = '${Dani.id}'`);
      await arriba(p); await toca(p, enviarP); await seVe(p, falta, `pagar sin la casilla ${k}`, `pagar-drive-${k}`);
      ok(await p.locator('[data-avisos-drive] [role="alert"]').filter({ visible: true, hasText: falta }).count() === 1 && sql(`select count(*) from operations where user_id = '${Dani.id}'`) === antes, `DoorDash ${k}: el porqué va junto a su casilla y no nace el pedido`);
      // Una propina mal escrita, desde el final de la página: lleva a su casilla aunque la animación se corte.
      await p.getByRole('button', { name: 'Otro', exact: true }).filter({ visible: true }).first().click(); const mal = p.locator('[data-propina-otra]').filter({ visible: true }).first(); await mal.locator('input').fill('1,2,3'); await p.keyboard.press('Tab');
      await abajo(p); await corta(p); await toca(p, enviarP); await quieta(p); const cj = await mal.boundingBox(); ok(cj.y >= 0 && cj.y + cj.height <= p.viewportSize().height, `propina ${k}: lleva a la casilla que está mal (${Math.round(cj.y)})`); if (k === 'tel') await cortada(p, 'propina tel');
      await p.screenshot({ path: ENT.OUT + `error-vista-propina-${k}.png` });
      // A efectivo y de vuelta a tarjeta: el recuadro vuelve limpio, sin un error que nadie provocó.
      const caja = p.locator('[data-avisos-drive]').filter({ visible: true }), pago = (x) => p.locator(`[data-pago="${x}"]`).filter({ visible: true }).first().click();
      await pago('cash'); await caja.waitFor({ state: 'detached', timeout: 20000 }); await pago('card'); await caja.first().waitFor({ timeout: 20000 }); await quieta(p);
      ok(await caja.locator('[role="alert"]').count() === 0, `DoorDash ${k}: al cambiar de forma de pago y volver, el error no sale solo`);
      await p.context().close();
    }

    ok(!errores.length, 'sin errores en la página: ' + (errores.join(' · ') || 'ninguno'));
  } finally {
    for (const f of deshacer.reverse()) { try { f(); } catch (e) { console.error('al dejar como estaba:', e.message); } }
    await A?.db.end?.().catch(() => undefined);
    await br.close();
    if (mesas.length) sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number in (${mesas.map((x) => `'${x}'`).join(',')})`);
    for (const x of otros) sql(`update businesses set status = 'closed' where id = '${x}'`); X.limpiar();
  }
  console.log('\n✓ error-a-la-vista: todo en orden');
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
