// E-4 (docs/diseno/plan/auto-e.md, cambios 10, 15, 16, 17) · Ayudante de las pruebas «auto-fam-*»: una por familia de Auto. Cada una crea SU taller por la acción
// `publicar` del servidor (la misma que llama la pantalla del alta; la pantalla se recorre UNA sola vez, en alta-auto), le pone precio por la acción del panel
// (oficioGuardar, como lo hace el dueño), recorre el botón de su familia como el cliente y mira el panel del dueño y Mi cuenta.
// Aislamiento (cambio 15): el taller se publica en una ciudad que las pruebas de Auto existentes no usan, con su propio dueño y su propio cliente, y al terminar
// queda fuera de «active» (estados: nada se borra). Sus datos se limpian por id (nunca por patrón de nombre).
const ENT = require('./entorno.cjs');
const fs = require('fs');
const { telLibre, medios, sql } = require('./negocio-nuevo.cjs');
const B = ENT.B;
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) })).json().catch(() => ({})), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar', { timeout: 180000 }); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const idDe = (nombre, archivo) => {
  const M = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node;
  const e = Object.entries(M).find(([, v]) => v.exportedName === nombre && (!archivo || JSON.stringify(v).includes(archivo)));
  if (!e) throw new Error('acción sin id: ' + nombre); return e[0];
};
const accion = async (p, id, args) => {
  const r = await p.evaluate(async ([id, args]) => { const x = await fetch(location.pathname + location.search, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) }); return x.text(); }, [id, args]);
  const l = r.split('\n').find((x) => /^1:/.test(x));
  try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; }
};
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l, ms = 30000) => { for (let i = 0; i < ms / 250; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const GO = { waitUntil: 'domcontentloaded', timeout: 240000 };
const centro = (ciudad) => sql(`select st_x(center::geometry) || ',' || st_y(center::geometry) from cities where id = '${ciudad}'`).split(',');

/* Crea el taller por la acción `publicar` del servidor y devuelve { id, tel, uid, ctx, p } (el dueño, con sesión). El punto base se pone aparte (la base de
   pruebas no trae las tablas de direcciones): el centro de su ciudad. subs: nombres de subcategorías del Catálogo («Mecánico general»). */
async function crearTaller(br, { nombre, subs, op = 'local', ciudad = 'rdg', h24 = false, esp = undefined }) {
  const tel = telLibre();
  const uid = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, viewing_city_id, lang, is_test) values ('+1${tel}', now(), 'Tomás', 'Prueba', '${ciudad}', '${ciudad}', 'es', true) returning id`).split('\n')[0];
  const ctx = await br.newContext(TEL); await medios(ctx); const p = await ctx.newPage(); p.setDefaultNavigationTimeout(240000);
  await entrar(p, tel);
  const foto = sql(`insert into media (owner_kind, owner_id, url, uploaded_by, status) values ('user', '${uid}', '/auto-fam-' || gen_random_uuid() || '.jpg', '${uid}', 'visible') returning id`).split('\n')[0];
  const d = { v: 2, last: 'H1', reach: 6, started: true, t0: Date.now() - 180000, name: nombre, cat: 'NEG-AUTO', subs, own: { work: { local: 'taller', casa: 'casa', ambos: 'ambos', rento: 'rento' }[op], ...(op === 'local' || op === 'ambos' ? { bays: 2 } : {}) }, sel: {}, cust: [], via: 'list', op,
    addr: '412 N Wyoming St', ref: '', zone: 15, join: null, joinName: '', days: null, tpl: null, cita: false, cover: foto, gallery: [], promo: '', promoOk: false, zip: '18201',
    ...(esp ? { esp } : {}), ...(h24 ? { tool: { h24: true, zone: 20 } } : {}) };
  await p.goto(B + '/publica', GO);
  const r = await accion(p, idDe('publicar', 'publica/acciones'), [d]);
  if (!r || !r.ok) throw new Error('publicar no dejó el taller: ' + JSON.stringify(r));
  const id = r.negocio.id, c = centro(ciudad);
  sql(`update businesses set geo = st_setsrid(st_point(${c[0]}, ${c[1]}), 4326)::geography where id = '${id}'`);
  return { id, tel, uid, ctx, p, sigue: r.negocio.sigue };
}

/* Le pone precio a un servicio como el dueño (oficioGuardar del panel): un precio por forma de cobrar. Devuelve la respuesta de la acción. */
async function ponerPrecio(p, id, svc, cents = 7500) {
  const f = JSON.parse(sql(`select json_build_object('name', name->>'es', 'k', svc_kind, 'dur', duration_min, 'a', svc_attrs, 'sec', section_id::text) from items where id = ${svc} and business_id = '${id}'`));
  const a = { ...(f.a || {}) };
  if (f.k === 'cotiza') a.rng = [cents, cents * 3]; else if (f.k === 'lav') a.sz = [cents, cents + 1000, cents + 2000];
  const dur = f.k === 'grua' ? null : f.dur || 60;
  await p.goto(B + `/panel/${id}/vendes/servicios`, GO);
  return accion(p, idDe('oficioGuardar', 'acciones-oficios'), [id, svc, { name: f.name, en: '', desc: '', descEn: '', sec: f.sec, newSec: '', k: f.k, cents: f.k === 'cotiza' || f.k === 'lav' ? 0 : cents, dur, a, foto: null, visible: true }]);
}
/* Los servicios del taller de una subcategoría, en su orden. */
const serviciosDe = (id, sub) => sql(`select id || '|' || svc_kind || '|' || (name->>'es') from items where business_id = '${id}' and module = 'svc' and subcategory_id = '${sub}' and removed_at is null order by sort, id`).split('\n').filter(Boolean).map((x) => { const [i, k, ...n] = x.split('|'); return { id: i, k, name: n.join('|') }; });
const verEnPanel = async (p, id, texto) => { await p.goto(B + `/panel/${id}/vendes/servicios`, GO); await p.getByText(texto, { exact: false }).first().waitFor({ timeout: 60000 }); };


/* El botón «Reservar» de la ficha → «Tu carro» → día y hora → «Revisa y envía» → cita. Devuelve el número (C-…). opts: { nota, vin, fotos (bool), lugar (bool) }. */
async function reservar(p, id, svc, { nota = null, dir = null, fotos = false, vin = null } = {}) {
  const bk = p.locator('[data-screen-label="APP-NEG-AUTO-BOOKING · móvil"], [data-screen-label^="APP-NEG-AUTO-BOOKING"]').first(), barra = p.locator('[data-screen-label="Booking · barra"]');
  await p.goto(B + `/n/${id}/visita?s=${svc}`, GO); await bk.getByText(/^TU VEHÍCULO/).first().waitFor({ timeout: 60000 }).catch(async (e) => { throw new Error('«Tu carro» no salió en ' + p.url() + ': ' + (await p.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 700)); });
  // 25 dic · Se llega con «domcontentloaded»: «Continuar» se tocaba antes de que React conectara la página, el toque no hacía nada y «DÍA» no salía nunca (auto-fam-estetica en el CI).
  await require('./hidratado.cjs').hidratado(barra.getByRole('button', { name: 'Continuar' }).locator('visible=true').first(), 60000);
  if (nota) await bk.getByLabel('Qué le pasa').fill(nota);
  if (vin) { await bk.getByLabel(/^VIN/).fill(vin).catch(() => {}); }
  if (fotos) { await p.locator('input[type=file]').first().setInputFiles(foto()); await p.waitForTimeout(2500); }
  if (dir && await p.locator('[data-pieza="lugar-carro"]:visible').count()) { await p.locator(`[data-pieza="lugar-carro"]:visible [data-lugar="${dir}"]`).first().click(); await p.waitForTimeout(1500); }
  const sinOcupado = async () => { await p.waitForTimeout(400); await p.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 120000 }); };
  await clic(barra.getByRole('button', { name: 'Continuar' })); await bk.getByText('DÍA', { exact: true }).waitFor({ timeout: 60000 }); await sinOcupado();
  await bk.getByRole('radio', { name: /^(LUN|MAR|MIÉ|JUE|VIE|SÁB|DOM) /, disabled: false }).nth(1).click(); await sinOcupado();
  await bk.locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: /\d:\d\d [AP]M|\d+ ?[AP]M/ }).first().click();
  await clic(barra.getByRole('button', { name: 'Continuar' })); await bk.getByText('CÓMO SE COBRA').waitFor({ timeout: 60000 });
  await clic(barra.getByRole('button', { name: /Enviar solicitud|Confirmar cita/ })); await p.waitForURL(/\/cita\/C-\d+/, { timeout: 120000 });
  return p.url().split('/').pop();
}


/* La ficha: la hoja del servicio ofrece el botón de su familia (nombre exacto o patrón). */
async function fichaBoton(p, id, svc, nombre) {
  await p.goto(B + `/n/${id}?tab=svc&of=${svc}`, GO);
  const b = p.getByRole('button', { name: nombre });
  for (let i = 0; i < 160; i++) { if (await vis(b)) return true; await p.waitForTimeout(500); }
  throw new Error('la ficha no ofrece el botón ' + nombre + ' en el servicio ' + svc);
}
const foto = () => { // una imagen propia (la de los recursos no existe en una base nueva): se genera una vez por proceso
  const f = require('path').join(require('os').tmpdir(), `auto-fam-${process.pid}.png`);
  if (!fs.existsSync(f)) require('child_process').execFileSync(process.execPath, ['-e', `require(${JSON.stringify(require('path').join(ENT.RAIZ, 'apps/web/node_modules/sharp'))})({ create: { width: 320, height: 240, channels: 3, background: { r: 90, g: 120, b: 160 } } }).png().toFile(${JSON.stringify(f)})`]);
  return f;
};
/* Pre-estimado con fotos (/preestimado): nota, fotos si se pide, enviar. Devuelve el número (Q-/P-…) al llegar a /pre/. */
async function preEstimar(p, id, svc, { nota = 'Prueba de familia', fotos = true, seguro = false } = {}) {
  await p.goto(B + `/n/${id}/preestimado?s=${svc}`, GO); await p.getByText('Pre-estimado con fotos').first().waitFor({ timeout: 240000 });
  await require('./hidratado.cjs').hidratado(p.getByRole('button', { name: 'Enviar para pre-estimado' }).locator('visible=true').first(), 60000);
  const n = p.getByLabel('Qué le pasa'); if (await n.count()) await n.first().fill(nota);
  if (seguro) await clic(p.getByRole('button', { name: 'Sí, va por seguro' }));
  if (fotos) { await p.locator('input[type=file]').first().setInputFiles(foto()); await p.getByText(/1 \/ 6/).first().waitFor({ timeout: 60000 }).catch(() => {}); }
  await clic(p.getByRole('button', { name: 'Enviar para pre-estimado' })); await p.waitForURL(/\/pre\/[A-Z]-\d+/, { timeout: 120000 });
  return (p.url().match(/[A-Z]-\d+/) || [''])[0];
}
/* Una solicitud en el panel del dueño (detalle) y en Mi cuenta › Cotizaciones. */
async function verSolicitud(dueno, cliente, id, num, textoCuenta) {
  await dueno.goto(B + `/panel/${id}/hoy?det=sol:${num}`, GO); await dueno.getByText('#' + num).first().waitFor({ timeout: 120000 });
  await cliente.goto(B + '/cuenta/cotizaciones', GO); await cliente.getByText(textoCuenta || num, { exact: false }).first().waitFor({ timeout: 120000 });
}


/* El ciclo de las familias que se RESERVAN (taller, rápido, domicilio, estética, llantas): taller nuevo por el alta → precio de cada servicio elegido → el botón
   «Reservar» de la ficha → «Tu carro» → cita → el dueño la ve en su panel y el cliente en Mi cuenta › Citas. picks: [{ sub, k: [formas preferidas], cents, nota, fotos, vin }]. */
async function cicloReservar(br, fin, { nombre, subs, op = 'local', ciudad = 'rdg', picks, esp }) {
  const t = await crearTaller(br, { nombre: nombre + ' ' + Date.now().toString().slice(-5), subs, op, ciudad, esp });
  fin.negocios.push(t.id); fin.duenos.push(t.uid);
  ok(sql(`select count(*) from items where business_id = '${t.id}' and module = 'svc' and price_cents = 0 and not sell and subcategory_id is not null`) !== '0', 'el alta dejó servicios reales con subcategoría, sin precio y sin vender');
  const c = await nuevoCliente(br, ciudad); fin.clientes.push(c.uid);
  const citas = [];
  for (const pk of picks) {
    const S = serviciosDe(t.id, pk.sub); ok(S.length > 0, `${pk.sub}: ${S.length} servicios del alta`);
    const svc = (pk.k || []).map((k) => S.find((x) => x.k === k)).find(Boolean) || S[0]; ok(!!svc, `${pk.sub}: servicio ${svc.name} (${svc.k})`);
    ok(sql(`select (not sell and price_cents = 0)::text from items where id = ${svc.id}`) === 'true', `${svc.name}: antes del precio no está a la venta`);
    const r = await ponerPrecio(t.p, t.id, svc.id, pk.cents || 6500); ok(r && r.ok === true, `${svc.name}: el dueño le pone precio`);
    await fichaBoton(c.p, t.id, svc.id, /^Reservar$/); ok(true, `${svc.name}: la hoja ofrece «Reservar»`);
    const nota = pk.nota ? pk.nota + ' ' + Math.random().toString(36).slice(2, 6) : null;
    const C = await reservar(c.p, t.id, svc.id, { nota, dir: c.dir, fotos: pk.fotos, vin: pk.vin }); ok(/^C-\d+$/.test(C), `${svc.name}: cita ${C}`);
    ok(sql(`select count(*) from operations where number = '${C}' and user_id = '${c.uid}' and business_id = '${t.id}'`) === '1', `${C}: es de este cliente y de este taller`);
    if (nota) ok(sql(`select (operations::text like '%${nota}%')::text from operations where number = '${C}'`) === 'true', `${C}: lo que le pasa al carro queda en la cita`);
    await t.p.goto(B + `/panel/${t.id}/hoy?det=cita:${C}`, GO); await t.p.getByText(nota || svc.name, { exact: false }).first().waitFor({ timeout: 120000 }); ok(true, `${C}: el dueño la ve en su panel`);
    citas.push({ C, svc });
  }
  await c.p.goto(B + '/cuenta/citas', GO);
  for (const { C, svc } of citas) { await c.p.getByText(svc.name, { exact: false }).first().waitFor({ timeout: 120000 }); ok(true, `Mi cuenta › Citas muestra ${svc.name}`); }
  return { t, c, citas };
}


/* «Pedir a hasta 3» (/presupuestos): lo que necesitas, fotos si se piden, y los datos de flota si es de flota. Devuelve el número (Q-…). */
async function presupuestar(p, id, svc, { nota = 'Prueba de familia', fotos = false, flota = false, seguro = false, traslado = null } = {}) {
  await p.goto(B + `/n/${id}/presupuestos?s=${svc}`, GO); await p.getByLabel('Qué necesitas').waitFor({ timeout: 90000 }).catch(async () => { throw new Error('«Pedir a hasta 3» no salió en ' + p.url() + ': ' + (await p.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 600)); });
  // 24 dic · Se llega con «domcontentloaded»: lo escrito antes de que React conecte el campo se pinta pero no cuenta («0 / 500») y el botón sigue apagado.
  await (await require('./hidratado.cjs').hidratado(p.getByLabel('Qué necesitas'), 60000)).fill(nota); // (hidratado.cjs)
  if (await p.getByLabel('Qué necesitas').inputValue() !== nota) throw new Error('la nota no quedó escrita');
  if (seguro) await clic(p.getByRole('button', { name: 'Sí, va por seguro' }));
  if (flota) {
    await p.getByLabel('Cuántos vehículos').fill('12');
    await clic(p.getByText('Vans', { exact: true }));
    await clic(p.getByText('Cada mes', { exact: true }));
  }
  if (traslado) { // recoger y entregar (dos lugares guardados), la fecha y las preguntas de sí/no
    const bl = p.locator('[data-pieza="lugar-carro"]:visible');
    await bl.nth(0).locator(`[data-lugar="${traslado.origen}"]`).click(); await p.waitForTimeout(1500);
    await bl.nth(1).locator(`[data-lugar="${traslado.destino}"]`).click(); await p.waitForTimeout(1500);
    const f = require('./hoy-ciudad.cjs').hoyCiudad('America/New_York', new Date(Date.now() + 7 * 864e5)); await p.getByLabel('Fecha deseada').fill(f);
    for (const q of [/enciende/i, /rueda/i]) await p.getByRole('group', { name: q }).getByText('Sí', { exact: true }).first().click();
  }
  if (fotos) { await p.locator('input[type=file]').first().setInputFiles(foto()); await p.getByText(/1 \/ 6/).first().waitFor({ timeout: 60000 }).catch(() => {}); }
  const enviar = p.getByRole('button', { name: /^Pedir \d? ?cotizaci/ }).last();
  for (let i = 0; i < 60 && await enviar.isDisabled(); i++) await p.waitForTimeout(500);
  if (await enviar.isDisabled()) throw new Error('el botón de pedir cotizaciones sigue apagado: ' + ((await p.locator('body').innerText()).replace(/\n+/g, ' | ').match(/(?:TE FALTA|STILL NEEDED).{0,400}/) || ['sin «te falta»'])[0] + ' · ' + (await p.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 1400));
  await enviar.click(); await p.waitForURL(/\/pre\/[A-Z]-\d+/, { timeout: 120000 });
  return (p.url().match(/[A-Z]-\d+/) || [''])[0];
}
/* «Preguntar por una pieza» (/pieza). Devuelve el número (Z-…). */
async function preguntarPieza(p, id, svc, { pieza = 'Alternador', nota = 'Prueba de familia', llanta = false } = {}) {
  await p.goto(B + `/n/${id}/pieza?s=${svc}`, GO);
  await require('./hidratado.cjs').hidratado(p.getByRole('button', { name: /^Preguntar por la pieza$|^Preguntar precio/ }).locator('visible=true').last(), 60000);
  if (llanta) { await p.locator('#ll-medida').waitFor({ timeout: 240000 }); await p.locator('#ll-medida').fill('225/65R17'); await clic(p.getByRole('group', { name: 'Nuevas o usadas' }).getByText('Me da igual', { exact: true })); }
  else { await p.getByLabel('Pieza', { exact: true }).first().waitFor({ timeout: 240000 }); await p.getByLabel('Pieza', { exact: true }).first().fill(pieza); } const n = p.getByLabel('Nota', { exact: true }); if (await n.count()) await n.first().fill(nota);
  const enviar = p.getByRole('button', { name: /^Preguntar por la pieza$|^Preguntar precio/ }).last();
  for (let i = 0; i < 60 && await enviar.isDisabled(); i++) await p.waitForTimeout(500);
  if (await enviar.isDisabled()) throw new Error('el botón de preguntar sigue apagado: ' + (await p.locator('body').innerText()).slice(-600));
  await enviar.click(); await p.waitForURL(/\/pre\/[A-Z]-\d+/, { timeout: 120000 });
  return (p.url().match(/[A-Z]-\d+/) || [''])[0];
}
/* Un taller y un cliente, un servicio de la subcategoría con precio, y el botón de su familia en la hoja de la ficha. */
async function tallerConServicio(br, fin, { nombre, subs, ciudad = 'rdg', op = 'local', h24 = false, sub, k, cents = 7500, boton }) {
  const t = await crearTaller(br, { nombre: nombre + ' ' + Date.now().toString().slice(-5), subs, op, ciudad, h24 }); fin.negocios.push(t.id); fin.duenos.push(t.uid);
  const S = serviciosDe(t.id, sub); ok(S.length > 0, `${sub}: ${S.length} servicios del alta`);
  const svc = (k || []).map((x) => S.find((y) => y.k === x)).find(Boolean) || S[0]; ok(!!svc, `${sub}: servicio ${svc.name} (${svc.k})`);
  const r = await ponerPrecio(t.p, t.id, svc.id, cents); ok(r && r.ok === true, `${svc.name}: el dueño le pone precio`);
  const c = await nuevoCliente(br, ciudad); fin.clientes.push(c.uid);
  if (boton) { await fichaBoton(c.p, t.id, svc.id, boton); ok(true, `${svc.name}: la hoja ofrece ${boton}`); }
  return { t, c, svc };
}

const nombreSub = (id) => sql(`select name->>'es' from subcategorias_vivas where id = '${id}'`);
/* Un cliente nuevo (su propia cuenta, su vehículo y su lugar guardados), con sesión. */
async function nuevoCliente(br, ciudad = 'rdg', viewport = TEL) {
  const tel = telLibre(), uid = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, viewing_city_id, lang, is_test) values ('+1${tel}', now(), 'Lucía', 'Cliente', '${ciudad}', '${ciudad}', 'es', true) returning id`).split('\n')[0];
  sql(`insert into user_vehicles (user_id, year, make, model, size, is_default) values ('${uid}', 2016, 'honda', 'Civic', 'c', true)`);
  const c = centro(ciudad);
  const dir2 = sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) values ('${uid}', 'trabajo', '200 Calle de Entrega', '18201', st_setsrid(st_point(${Number(c[0]) + 0.01}, ${c[1]}), 4326)::geography, 'numero', '${ciudad}', false) returning id`).split('\n')[0];
  const dir = sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) values ('${uid}', 'casa', '100 Calle de Prueba', '18201', st_setsrid(st_point(${c[0]}, ${c[1]}), 4326)::geography, 'numero', '${ciudad}', true) returning id`).split('\n')[0];
  const ctx = await br.newContext(viewport); await medios(ctx); const p = await ctx.newPage(); p.setDefaultNavigationTimeout(240000);
  // Las fotos: el almacén no corre en el servidor de la prueba; la subida responde la fila de la foto y todo lo demás es real.
  await p.route('**/api/medios', async (r) => { const id = sql(`insert into media (owner_kind, owner_id, url, uploaded_by, status) values ('user', '${uid}', '/auto-fam-' || gen_random_uuid() || '.jpg', '${uid}', 'visible') returning id`).split('\n')[0]; await r.fulfill({ json: { ok: true, id, url: '/auto-fam.jpg' } }); });
  await entrar(p, tel);
  return { tel, uid, ctx, p, dir, dir2 };
}
/* Lo que la prueba deja: su taller fuera de «active» (nada se borra), lo del cliente cancelado o retirado, las sesiones cerradas. Todo por id. */
function cerrar({ negocios = [], clientes = [], duenos = [] }) {
  for (const id of negocios) { try { sql(`update businesses set status = 'temp_closed' where id = '${id}'`); sql(`update items set sell = false where business_id = '${id}' and module = 'svc'`); } catch (e) { console.log('  ! cierre de', id, e.message); } }
  for (const u of clientes) { try {
    sql(`update service_requests set status = 'cancelled' where user_id = '${u}' and status not in ('cancelled', 'closed')`);
    sql(`update request_targets set status = 'closed' where request_id in (select id from service_requests where user_id = '${u}') and status in ('sent', 'answered')`);
    sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${u}' and status in ('pending', 'confirmed')`);
    sql(`update user_vehicles set removed_at = now() where user_id = '${u}' and removed_at is null`);
    sql(`update user_addresses set removed_at = now() where user_id = '${u}' and removed_at is null`);
  } catch (e) { console.log('  ! limpieza del cliente', u, e.message); } }
  for (const u of [...clientes, ...duenos]) { try { sql(`update sessions set signed_out_at = now() where user_id = '${u}' and signed_out_at is null`); } catch {} }
}
module.exports = { B, ENT, ok, api, entrar, idDe, accion, vis, clic, TEL, GO, sql, telLibre, medios, crearTaller, ponerPrecio, serviciosDe, nombreSub, verEnPanel, presupuestar, preguntarPieza, tallerConServicio, cicloReservar, reservar, fichaBoton, preEstimar, verSolicitud, foto, nuevoCliente, cerrar };
