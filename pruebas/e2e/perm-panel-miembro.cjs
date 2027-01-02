// PERM · Un miembro del equipo con acceso PARCIAL al panel (business_members kind='staff', panel_access) ve solo lo suyo:
//  1 · Aterrizaje: /panel, /panel/{negocio} y /panel/{negocio}/hoy llevan a su PRIMERA parte permitida (Mensajes para {msg}; Hoy para {ord,msg}),
//      no a «Sin acceso a esta área».
//  2 · La barra (escritorio 1280: el menú de la izquierda; teléfono 390: la barra de abajo) muestra solo sus partes: sin Tu página, Horario, Fotos,
//      Hoy ni Clientes a quien no las tiene; y las cifras del negocio (VISTAS · 7 D, CONTACTOS, FUERZA) no salen.
//  3 · Lo que el servidor manda: las cifras (vistas de 7 días, contactos, fuerza), el correo del dueño, los teléfonos del equipo y los casos de Soporte
//      NO están en el HTML servido (con el flujo de React incluido) de ninguna sección a quien no tiene «Tu página».
//  4 · Las rutas de otras partes siguen negadas («Sin acceso a esta área»), también los detalles de otra parte con ?det= (la hoja de una persona
//      del equipo, un repartidor).
//  4b · Un restaurante: quien tiene solo Hoy y pedidos ({ord}) abre un pedido (?det=ped:N) con el despacho de repartidores, pero sin Entrega no
//      recibe de ellos teléfono, código de invitación, vencimiento ni el efectivo del día (solo nombre, si está en línea y cuántos lleva).
//      Control: el dueño, en el mismo pedido, sí los recibe.
//  4c · Un negocio que NO vende (solo servicios, sin pedidos, citas, reservaciones ni cotizaciones): quien tiene solo Hoy y pedidos ({ord}) y
//      escribe /hoy o /clientes a mano va a su primera sección (Más), como la barra, que no enseña Hoy ni Clientes.
//  5 · El dueño, sin cambios: aterriza en Tu página, con sus cifras, Tu página / Horario / Fotos / Hoy / Clientes en la barra.
// Precondiciones propias: el pedido es suyo (sembrado y cancelado al final); los miembros son teléfonos 555 libres de esta corrida (cuentas is_test); la cifra de vistas que se agrega a Sabor
// Dominicano (ayer) y los miembros se devuelven en finally. El dueño es el de siempre (+1 570 555 0133).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const OUT = ENT.OUT, B = ENT.B, BIZ = 'sabor-dominicano', P = '/panel/' + BIZ, DUENO = '5705550133';
const CAP = process.env.PERM_CAPTURAS || '';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const M = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const D = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 };
const foto = async (p, nombre) => { const f = OUT + 'perm-' + nombre + '.png'; await p.screenshot({ path: f, fullPage: true }); if (CAP) { fs.mkdirSync(CAP, { recursive: true }); fs.copyFileSync(f, CAP + '/perm-' + nombre + '.png'); } };
// El HTML servido de una ruta (con el flujo de React que hidrata la página), con la sesión de esa página.
const servido = async (p, ruta) => { const r = await p.request.get(B + ruta, { maxRedirects: 5 }); return { url: r.url(), html: await r.text() }; };
const barraMovil = async (p) => p.evaluate(() => { const bars = [...document.querySelectorAll('div')].filter((d) => getComputedStyle(d).position === 'sticky' && getComputedStyle(d).bottom === '0px' && d.style.gridTemplateColumns); const b = bars.at(-1); return b ? [...b.children].map((x) => x.textContent.trim()) : []; });
const menuEscritorio = async (p) => p.evaluate(() => { const a = document.querySelector('aside[data-screen-label^="Panel v2 · menú"]'); return a ? a.innerText : ''; });
const sinAcceso = async (p, ruta) => { await p.goto(B + ruta); await p.waitForLoadState('domcontentloaded'); return /Sin acceso a esta área/.test(await p.innerText('body')); };

(async () => {
  const ID = String(Date.now()).slice(-6);
  const T1 = telefonoLibre('5705552'), T2 = telefonoLibre('5705552'), T3 = telefonoLibre('5705552'), T4 = telefonoLibre('5705552'), T5 = telefonoLibre('5705552');
  const U1 = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${T1}', now(), 'Marta', 'Mensajes${ID}', 'hzl', 'es', true) returning id`);
  const U2 = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${T2}', now(), 'Oscar', 'Caja${ID}', 'hzl', 'es', true) returning id`);
  const U3 = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${T3}', now(), 'Pedro', 'Pedidos${ID}', 'hzl', 'es', true) returning id`);
  const U5 = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${T5}', now(), 'Nora', 'NoVende${ID}', 'hzl', 'es', true) returning id`);
  const NV = 'perm-no-vende-' + ID, PNV = '/panel/' + NV; // un negocio propio de esta corrida, oculto (no sale en listas), que no vende
  const CODIGO = 'QZ' + ID, EFECTIVO = 4321; // un código de invitación y un efectivo del día que no salen por casualidad en el HTML
  // Precondición propia (CI 48742983118, parte 11/12): antes tomaba «el último pedido sin repartidor» de Sabor Dominicano, y pat002 (antes en la misma
  // parte) deja uno con número «PAT…», que ?det=ped: no acepta (solo números): el detalle no abría y el despacho no salía. Ahora siembra el suyo: un
  // pedido a domicilio, aceptado y listo, de una persona nueva de esta corrida (se cancela en finally).
  const TP = telefonoLibre('5705552'), KP = require('crypto').randomUUID();
  const UP = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${TP}', now(), 'Clara', 'Cliente${ID}', 'hzl', 'es', true) returning id`);
  const PED = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, subtotal_cents, tax_cents, total_cents, sent_at, ready_at, client_key, is_test)
    values (nextval('operations_order_seq')::text, 'order', 'hzl', '${BIZ}', '${UP}', 'confirmed', 'ready', 'delivery', 'local', 650, 39, 689, now() - interval '20 minutes', now(), '${KP}', true) returning number`);
  sql(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct) select o.id, x.id, x.name, 1, x.price_cents, x.price_cents, 6 from operations o, items x where o.client_key = '${KP}' and x.business_id = '${BIZ}' and x.removed_at is null order by x.id limit 1`);
  const PED_ID = sql(`select id from operations where client_key = '${KP}'`);
  if (!/^\d{1,12}$/.test(PED)) throw new Error(`precondición: el pedido sembrado tiene un número que ?det=ped: no abre (${PED})`);
  // Precondición propia (CI 50083752591, anchos 1/8): tomaba «el primer repartidor activo» de la semilla, y etapa1 (antes en la misma parte) los quita a
  // todos: la consulta salía vacía y el SQL siguiente quedaba en «where id = » (syntax error at end of input). Ahora siembra el suyo (se quita en finally). Es de hace 3
  // semanas (created_at también): no cuenta en el tope de 15 invitaciones del día del negocio (etapa1 invita por la pantalla en la misma parte).
  const TR = telefonoLibre('5705552');
  const UR = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${TR}', now(), 'Rubén', 'Reparto${ID}', 'hzl', 'es', true) returning id`);
  const REP_ACT = sql(`insert into delivery_drivers (business_id, city_id, user_id, display_name, phone, vehicle, status, online, online_at, accepted_at, created_at) select '${BIZ}', city_id, '${UR}', 'Rubén Reparto${ID}', '+1${TR}', 'moto', 'active', true, now(), now() - interval '20 days', now() - interval '21 days' from businesses where id = '${BIZ}' returning id`);
  if (!/^\d+$/.test(REP_ACT)) throw new Error(`precondición: no se pudo sembrar el repartidor activo (${REP_ACT})`);
  const REP_TEL = TR;
  let REP_INV = '';
  const ayer = sql(`select ((now() at time zone 'America/New_York')::date - 1)::text`);
  const EXTRA = 48213; // una cifra de vistas que no sale por casualidad en ninguna otra parte del HTML
  const antes = sql(`select coalesce((select n || ',' || unicos from business_views_daily where business_id = '${BIZ}' and day = '${ayer}'), '')`);
  const b = await chromium.launch();
  const errores = [];
  const watch = (p, tag) => p.on('pageerror', (e) => errores.push(tag + ' ' + e.message));
  try {
    sql(`insert into business_members (business_id, user_id, kind, display_name, status, phone, panel_access, show_on_page) values ('${BIZ}', '${U1}', 'staff', 'Marta Mensajes${ID}', 'active', '+1${T1}', '{msg}', false)`);
    sql(`insert into business_members (business_id, user_id, kind, display_name, status, phone, panel_access, show_on_page) values ('${BIZ}', '${U2}', 'staff', 'Oscar Caja${ID}', 'active', '+1${T2}', '{ord,msg}', false)`);
    sql(`insert into business_views_daily (business_id, day, n, unicos) values ('${BIZ}', '${ayer}', ${EXTRA}, ${EXTRA}) on conflict (business_id, day) do update set n = business_views_daily.n + ${EXTRA}, unicos = business_views_daily.unicos + ${EXTRA}`);
    sql(`insert into business_members (business_id, user_id, kind, display_name, status, phone, panel_access, show_on_page) values ('${BIZ}', '${U3}', 'staff', 'Pedro Pedidos${ID}', 'active', '+1${T3}', '{ord}', false)`);
    sql(`insert into businesses (id, city_id, category_id, name, status, origin, modules_on) values ('${NV}', 'hzl', 'NEG-PRO', 'Perm No Vende ${ID}', 'hidden', 'self', '{svc}')`);
    sql(`insert into business_members (business_id, user_id, kind, display_name, status, phone, panel_access, show_on_page) values ('${NV}', '${U5}', 'staff', 'Nora NoVende${ID}', 'active', '+1${T5}', '{ord}', false)`);
    REP_INV = sql(`insert into delivery_drivers (business_id, city_id, display_name, phone, invite_code, invite_expires_at, invited_by) select '${BIZ}', city_id, 'Rafa Prueba${ID}', '+1${T4}', '${CODIGO}', now() + interval '7 days', owner_user_id from businesses where id = '${BIZ}' returning id`);
    // El efectivo del día del repartidor activo: el pedido se le asigna como cobrado hoy (se devuelve en finally).
    sql(`update operations set driver_id = ${REP_ACT}, cash_collected_cents = ${EFECTIVO}, cash_collected_at = now() where id = ${PED_ID}`);
    // El efectivo del día de ese repartidor, como lo suma el panel (otras pruebas de hoy pueden haberle dejado más): al menos el de esta prueba.
    const EF_DIA = Number(sql(`select coalesce(sum(least(o.cash_collected_cents, greatest(0, o.total_cents - o.tip_cents))), 0) from operations o join cities c on c.id = o.city_id where o.driver_id = ${REP_ACT} and o.kind in ('order', 'market_order') and (o.cash_collected_at at time zone c.timezone)::date = (now() at time zone c.timezone)::date`));
    if (EF_DIA < 1) throw new Error(`el efectivo sembrado no cuenta hoy (${EF_DIA})`);
    const unicas = sql(`select coalesce((select enabled from feature_flags where key = 'panel.vistas_unicas'), false)`) === 't';
    const v7 = Number(sql(`select coalesce(sum(${unicas ? 'unicos' : 'n'}), 0) from business_views_daily where business_id = '${BIZ}' and day > (now() at time zone 'America/New_York')::date - 7`));
    const V7 = v7.toLocaleString('en-US');
    const correo = sql(`select coalesce(u.email, '') from businesses b join users u on u.id = b.owner_user_id where b.id = '${BIZ}'`);
    const DUENO_MID = sql(`select id from business_members where business_id = '${BIZ}' and kind = 'owner' and status = 'active' limit 1`);
    console.log(`vistas de 7 días del negocio: ${V7} · correo del dueño: ${correo ? 'sí' : 'no tiene'}`);
    // Lo que NO puede viajar a quien no tiene «Tu página» (en el HTML servido, con el flujo de React).
    const fugas = (html, quien, otroTel) => {
      const f = [];
      if (html.includes(String(v7)) || html.includes(V7)) f.push(`vistas de 7 días (${V7})`);
      if (/"views7":[1-9]/.test(html.replace(/\\"/g, '"'))) f.push('views7 con valor');
      if (/"contacts7":[1-9]/.test(html.replace(/\\"/g, '"'))) f.push('contacts7 con valor');
      if (/"sc":[1-9]/.test(html.replace(/\\"/g, '"'))) f.push('fuerza con valor');
      if (/"tasks":\[\{/.test(html.replace(/\\"/g, '"'))) f.push('tareas de la fuerza');
      if (correo && html.includes(correo)) f.push('correo del dueño');
      if (otroTel && (html.includes(otroTel) || html.includes(`(${otroTel.slice(0, 3)}) ${otroTel.slice(3, 6)}-${otroTel.slice(6)}`))) f.push('teléfono de otro del equipo');
      if (/VISTAS · 7|FUERZA DEL PERFIL|CONTACTOS · 7/.test(html)) f.push('etiquetas de las cifras');
      ok(!f.length, `${quien}: el HTML servido no trae ${f.length ? 'OJO: ' + f.join(', ') : 'cifras, correo del dueño ni teléfonos del equipo'}`);
    };

    // ── 1 · Solo Mensajes ({msg}) ──
    const c1 = await b.newContext(M), m1 = await c1.newPage(); watch(m1, 'msg-390');
    await entrar(m1, T1);
    await m1.goto(B + '/panel'); await m1.waitForURL('**' + P + '/mensajes');
    ok(m1.url().endsWith(P + '/mensajes'), 'solo Mensajes: /panel aterriza en Mensajes (no en «Sin acceso»)');
    await m1.goto(B + P); await m1.waitForURL('**' + P + '/mensajes');
    ok(true, 'solo Mensajes: /panel/{negocio} aterriza en Mensajes');
    await m1.goto(B + P + '/hoy'); await m1.waitForURL('**' + P + '/mensajes');
    ok(true, 'solo Mensajes: /panel/{negocio}/hoy aterriza en Mensajes');
    ok(!/Sin acceso a esta área/.test(await m1.innerText('body')), 'solo Mensajes: la sección se dibuja');
    await dormir(400);
    const bm1 = await barraMovil(m1);
    ok(bm1.join('|') === 'Mensajes|Más', `390 · la barra de abajo es solo Mensajes y Más (${bm1.join(', ')})`);
    await foto(m1, 'msg-mensajes-390');
    for (const [ruta, que] of [[P + '/pagina/hor', 'Horario'], [P + '/pagina/equipo', 'Equipo'], [P + '/clientes', 'Clientes'], [P + '/vendes', 'Lo que vendes'], [P + '/cobros', 'Cobros'], [P + '/entrega', 'Entrega'], [P + '/pagina/resenas', 'Reseñas']])
      ok(await sinAcceso(m1, ruta), `solo Mensajes: ${que} sigue negado («Sin acceso a esta área»)`);
    await foto(m1, 'msg-sin-acceso-390');
    // Más: «Lo que te avisamos» es de cada quien (E-3): solo el grupo de su parte y su turno; sin el número de casos de Soporte del negocio.
    await m1.goto(B + P + '/mas'); await m1.locator('text=Ayuda y Soporte').first().waitFor();
    const mas1 = await m1.innerText('body');
    ok(/LO QUE TE AVISAMOS/.test(mas1) && /Un cliente te escribió\./.test(mas1) && /También fuera de mi turno/.test(mas1) && !/Pedidos y entregas|Citas y apartados|Reservaciones y mesas|Una reseña nueva para contestar|Quedan pocos/.test(mas1) && !/casos? abiertos?/.test(mas1) && !/To'Latino Puerta/.test(mas1), 'solo Mensajes: Más con sus propios avisos y ninguno de otra parte, sin casos de Soporte ni la app Puerta');
    await foto(m1, 'msg-mas-390');
    for (const ruta of [P + '/mensajes', P + '/mas', P + '/compa', P + `/mensajes?det=stf:${DUENO_MID}`]) fugas((await servido(m1, ruta)).html, `solo Mensajes ${ruta.replace(P, '')}`, T2);
    // La hoja de una persona del equipo con ?det= desde Mensajes no se abre.
    await m1.goto(B + P + `/mensajes?det=stf:${DUENO_MID}`); await dormir(600);
    ok(!/TU PERFIL · LO VE EL CLIENTE|LO VE EL CLIENTE/.test(await m1.innerText('body')), 'solo Mensajes: ?det=stf: (una persona del equipo) no se abre desde Mensajes');
    // Escritorio 1280
    const c1d = await b.newContext(D); await c1d.addCookies(await c1.cookies()); const d1 = await c1d.newPage(); watch(d1, 'msg-1280');
    await d1.goto(B + P); await d1.waitForURL('**' + P + '/mensajes'); await dormir(500);
    const men1 = await menuEscritorio(d1);
    ok(/Mensajes/.test(men1), '1280 · el menú tiene Mensajes');
    ok(!/Tu página|Horario|Fotos y portada|\bHoy\b|Clientes|Lo que vendes|Cobros y plan|Entrega/.test(men1), `1280 · el menú NO tiene Tu página, Horario, Fotos, Hoy, Clientes, Lo que vendes, Cobros ni Entrega`);
    ok(!/VISTAS · 7 D|CONTACTOS|FUERZA/.test(men1) && !men1.includes(V7), '1280 · el menú NO trae las cifras del negocio (VISTAS · 7 D, CONTACTOS, FUERZA)');
    await foto(d1, 'msg-mensajes-1280');

    // ── 2 · Hoy y pedidos + Mensajes ({ord,msg}) ──
    const c2 = await b.newContext(M), m2 = await c2.newPage(); watch(m2, 'ord-390');
    await entrar(m2, T2);
    await m2.goto(B + '/panel'); await m2.waitForURL('**' + P + '/hoy');
    ok(true, 'Hoy + Mensajes: /panel aterriza en Hoy (su primera parte)');
    await m2.goto(B + P); await m2.waitForURL('**' + P + '/hoy');
    ok(true, 'Hoy + Mensajes: /panel/{negocio} aterriza en Hoy');
    await m2.locator('text=ESPERAN TU RESPUESTA').first().waitFor(); await dormir(400);
    ok((await m2.getByText(/(Buenos días|Buenas tardes|Buenas noches), Oscar$/).count()) > 0, 'HGR-51 · el panel saluda a quien entra, no al dueño');
    const bm2 = await barraMovil(m2);
    ok(bm2.join('|') === 'Hoy|Clientes|Mensajes|Más', `390 · la barra de abajo es Hoy, Clientes, Mensajes y Más (${bm2.join(', ')})`);
    await foto(m2, 'ord-hoy-390');
    for (const [ruta, que] of [[P + '/pagina/hor', 'Horario'], [P + '/pagina/fotos', 'Fotos'], [P + '/vendes', 'Lo que vendes'], [P + '/cobros', 'Cobros'], [P + '/entrega', 'Entrega']])
      ok(await sinAcceso(m2, ruta), `Hoy + Mensajes: ${que} sigue negado`);
    await m2.goto(B + P + '/mensajes'); await dormir(300);
    ok(!/Sin acceso a esta área/.test(await m2.innerText('body')), 'Hoy + Mensajes: Mensajes abre');
    for (const ruta of [P + '/hoy', P + '/clientes', P + '/mensajes', P + '/mas']) fugas((await servido(m2, ruta)).html, `Hoy + Mensajes ${ruta.replace(P, '')}`, T1);
    const c2d = await b.newContext(D); await c2d.addCookies(await c2.cookies()); const d2 = await c2d.newPage(); watch(d2, 'ord-1280');
    await d2.goto(B + P + '/hoy'); await d2.locator('text=ESPERAN TU RESPUESTA').first().waitFor(); await dormir(500);
    const men2 = await menuEscritorio(d2);
    ok(/\bHoy\b/.test(men2) && /Clientes/.test(men2) && /Mensajes/.test(men2), '1280 · el menú tiene Hoy, Clientes y Mensajes');
    ok(!/Tu página|Horario|Fotos y portada|Lo que vendes|Cobros y plan|Entrega/.test(men2), '1280 · el menú NO tiene Tu página, Horario, Fotos, Lo que vendes, Cobros ni Entrega');
    ok(!/VISTAS · 7 D|FUERZA/.test(men2) && !men2.includes(V7), '1280 · el menú NO trae las cifras del negocio');
    await foto(d2, 'ord-hoy-1280');

    // ── 2b · Restaurante, solo Hoy y pedidos ({ord}): el despacho de un pedido sin los datos de los repartidores ──
    // La lista "reps":[…] del flujo de la página (con sus corchetes en pareja; las cadenas de los repartidores no llevan corchetes).
    const repsDe = (q) => { let t = ''; for (let i = q.indexOf('"reps":['); i >= 0; i = q.indexOf('"reps":[', i + 1)) { let h = 0, k = i + 7; for (; k < q.length; k++) { if (q[k] === '[') h++; else if (q[k] === ']' && --h === 0) break; } t += q.slice(i, k + 1); } return t; };
    const repFugas = (html) => { const q = html.replace(/\\"/g, '"'), f = [];
      if (html.includes(REP_TEL)) f.push('teléfono del repartidor activo'); if (html.includes(T4)) f.push('teléfono del invitado');
      if (html.includes(CODIGO)) f.push('código de invitación'); if (/"efectivo":[1-9]/.test(q)) f.push('efectivo del día');
      // El vencimiento se busca en la lista de repartidores ("reps"), no en todo el HTML: otras piezas de Hoy traen su propio "vence" (el plazo de una
      // ayuda de un pedido, que quien tiene pedidos sí debe ver) y la prueba lo tomaba por el de la invitación (salía con una ayuda abierta en el negocio).
      if (/"vence":"\d/.test(repsDe(q))) f.push('vencimiento de la invitación'); return f; };
    const c4 = await b.newContext(M), m4 = await c4.newPage(); watch(m4, 'solo-ord-390');
    await entrar(m4, T3);
    await m4.goto(B + '/panel'); await m4.waitForURL('**' + P + '/hoy');
    ok(true, 'solo Hoy y pedidos: /panel aterriza en Hoy (el restaurante vende)');
    const s4 = await servido(m4, P + `/hoy?det=ped:${PED}`), q4 = s4.html.replace(/\\"/g, '"');
    ok(s4.url.includes(`det=ped`) && /"reps":\[\{/.test(q4) && q4.includes(`Rafa Prueba${ID}`), `solo Hoy y pedidos: el pedido ${PED} abre con el despacho (los repartidores, por nombre)`);
    const f4 = repFugas(s4.html);
    ok(!f4.length, `solo Hoy y pedidos: el HTML del pedido no trae ${f4.length ? 'OJO: ' + f4.join(', ') : 'teléfonos, código de invitación, vencimiento ni efectivo de los repartidores'}`);
    fugas(s4.html, 'solo Hoy y pedidos /hoy?det=ped', T1);
    for (const [ruta, que] of [[P + '/entrega', 'Entrega'], [P + '/mensajes', 'Mensajes'], [P + '/pagina/hor', 'Horario']]) ok(await sinAcceso(m4, ruta), `solo Hoy y pedidos: ${que} sigue negado`);
    await m4.goto(B + P + `/hoy?det=ped:${PED}`); await dormir(600); await foto(m4, 'solo-ord-pedido-390');
    const c4d = await b.newContext(D); await c4d.addCookies(await c4.cookies()); const d4 = await c4d.newPage(); watch(d4, 'solo-ord-1280');
    await d4.goto(B + P + `/hoy?det=ped:${PED}`); await dormir(800); await foto(d4, 'solo-ord-pedido-1280');
    ok(!repFugas(await d4.content()).length, '1280 · solo Hoy y pedidos: el pedido abierto no pinta datos de los repartidores');

    // ── 2c · Negocio que no vende, solo Hoy y pedidos ({ord}): /hoy y /clientes a mano van a Más ──
    const c6 = await b.newContext(M), m6 = await c6.newPage(); watch(m6, 'no-vende-390');
    await entrar(m6, T5);
    for (const ruta of [PNV, PNV + '/hoy', PNV + '/clientes']) {
      await m6.goto(B + ruta); await m6.waitForURL('**' + PNV + '/mas');
      ok(!/Sin acceso a esta área/.test(await m6.innerText('body')), `no vende, solo Hoy y pedidos: ${ruta.replace(PNV, '') || '/'} va a Más (su primera sección)`);
    }
    await dormir(300);
    const bm6 = await barraMovil(m6);
    ok(!bm6.includes('Hoy') && !bm6.includes('Clientes'), `390 · no vende: la barra no enseña Hoy ni Clientes (${bm6.join(', ')})`);
    await foto(m6, 'no-vende-mas-390');

    // ── 3 · El dueño, sin cambios ──
    const c3 = await b.newContext(M), m3 = await c3.newPage(); watch(m3, 'dueno-390');
    await entrar(m3, DUENO);
    // /panel abre el último negocio que abriste (lib/panel.ts): otra prueba puede haberle dejado otro negocio a este dueño. Aquí el último es BIZ.
    sql(`update business_members set panel_visto_at = now() where business_id = '${BIZ}' and user_id = (select id from users where phone = '+1${DUENO}')`);
    await m3.goto(B + '/panel'); await m3.waitForURL('**' + P);
    await m3.locator('text=FUERZA DEL PERFIL').first().waitFor(); await dormir(400);
    ok(true, 'dueño: /panel aterriza en Tu página con FUERZA DEL PERFIL');
    const bm3 = await barraMovil(m3);
    ok(bm3.slice(0, 4).join('|') === 'Tu página|Hoy|Clientes|Mensajes' && bm3.at(-1) === 'Más', `390 · dueño: la barra es Tu página, Hoy, Clientes, Mensajes … Más (${bm3.join(', ')})`);
    ok((await m3.innerText('body')).includes(V7), `dueño: ve sus vistas de 7 días (${V7})`);
    await foto(m3, 'dueno-pagina-390');
    const c3d = await b.newContext(D); await c3d.addCookies(await c3.cookies()); const d3 = await c3d.newPage(); watch(d3, 'dueno-1280');
    await d3.goto(B + P); await d3.locator('text=FUERZA DEL PERFIL').first().waitFor(); await dormir(500);
    const men3 = await menuEscritorio(d3);
    ok(['Tu página', 'Horario', 'Fotos y portada', 'Hoy', 'Clientes', 'Mensajes', 'Lo que vendes', 'Cobros y plan'].every((x) => men3.includes(x)), '1280 · dueño: el menú completo (Tu página, Horario, Fotos, Hoy, Clientes, Mensajes, Lo que vendes, Cobros)');
    ok(/VISTAS · 7 D/.test(men3) && /FUERZA/.test(men3) && men3.includes(V7), '1280 · dueño: las cifras arriba del menú');
    await foto(d3, 'dueno-pagina-1280');
    // Control: la búsqueda de fugas mira donde debe. En el HTML servido al DUEÑO (Mensajes, una sección que no las pinta en el teléfono) sí están
    // las cifras y los teléfonos del equipo: si aquí no las encontrara, las comprobaciones de arriba saldrían limpias sin haber mirado nada.
    const hd = (await servido(m3, P + '/mensajes')).html, hq = hd.replace(/\\"/g, '"');
    ok((hd.includes(V7) || hd.includes(String(v7))) && /"views7":[1-9]/.test(hq) && /"sc":[1-9]/.test(hq), 'control: el HTML del dueño (Mensajes) sí trae las cifras (vistas de 7 días, fuerza): la búsqueda de fugas funciona');
    ok(hd.includes(`(${T1.slice(0, 3)}) ${T1.slice(3, 6)}-${T1.slice(6)}`), 'control: el HTML del dueño sí trae los teléfonos de su equipo');
    const h5 = (await servido(m3, P + `/hoy?det=ped:${PED}`)).html, f5 = repFugas(h5);
    ok(h5.replace(/\\"/g, '"').includes(`"efectivo":${EF_DIA}`), `control: el dueño recibe el efectivo del día de su repartidor tal cual (${EF_DIA})`);
    ok(['teléfono del repartidor activo', 'teléfono del invitado', 'código de invitación', 'efectivo del día', 'vencimiento de la invitación'].every((x) => f5.includes(x)),
      `control: el HTML del dueño en el mismo pedido sí trae los datos de sus repartidores (${f5.join(', ')}): la búsqueda funciona`);
    ok(!errores.length, 'sin errores en las páginas: ' + (errores.join(' · ') || 'ninguno'));
    console.log(`\n${n} comprobaciones`);
  } finally {
    await b.close().catch(() => {});
    sql(`update business_members set status = 'removed', removed_reason = 'owner', removed_at = now(), panel_access = '{}' where business_id = '${BIZ}' and user_id in ('${U1}', '${U2}', '${U3}')`);
    sql(`update business_members set status = 'removed', removed_reason = 'owner', removed_at = now(), panel_access = '{}' where business_id = '${NV}'`);
    sql(`update businesses set status = 'closed' where id = '${NV}'`);
    if (REP_INV) sql(`update delivery_drivers set status = 'removed', removed_at = now(), removed_reason = 'prueba', invite_code = null where id = ${REP_INV}`);
    sql(`update delivery_drivers set status = 'removed', removed_at = now(), removed_reason = 'prueba', online = false where id = ${REP_ACT}`);
    if (PED_ID) sql(`update operations set driver_id = null, cash_collected_cents = null, cash_collected_at = null, status = 'cancelled', cancelled_at = now(), updated_at = now() where id = ${PED_ID}`);
    if (antes) { const [an, au] = antes.split(','); sql(`update business_views_daily set n = ${an}, unicos = ${au} where business_id = '${BIZ}' and day = '${ayer}'`); }
    else sql(`update business_views_daily set n = greatest(n - ${EXTRA}, 0), unicos = greatest(unicos - ${EXTRA}, 0) where business_id = '${BIZ}' and day = '${ayer}'`);
  }
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
