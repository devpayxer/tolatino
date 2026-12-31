// 28 dic (LU) · El panel nuevo (panel.limpio): quién ve qué entrada del menú y qué viaja al navegador. Un caso por fila de «Quién mira» de docs/diseno/plan/panel-menu-reglas.md.
//   1 · Dueño: todo lo de su negocio, con cuántos esperan. 2 · {msg}, {ord}, {cat}, {pay}: solo lo suyo, también en lo que viaja, y su aterrizaje. 3 · Sin ninguna parte: Más, sin número.
//   4 · Vista del equipo: el menú sin números, sin Agregar ni Volver; la raíz va a la página y /agregar no abre. 5 · Función apagada con algo vivo, y pausada por To'Latino.
//   6 · La cuenta de un pedido con tarjeta: cada línea resta y da lo que queda (con cargo, y con devolución en parte), y no viaja a quien no lleva Cobros.
//   7 · Con un encargo por contestar, Pedidos no dice «No hay nada pendiente». 8 · Eventos se queda en el menú mientras haya uno en pausa o en revisión, y el día siguiente.
//   9 · Lo último que escribió el cliente: solo en el Inicio nuevo, y nunca en la vista del equipo ni si está oculto.
//   10 · Apagado: el panel de siempre, y las direcciones nuevas llevan a la de hoy.
// Todo es propio (negocio, personas y pedido de esta corrida); el interruptor vuelve a como estaba en finally.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { hidratado, asentada } = require('../lib/hidratado.cjs');
const { execSync } = require('child_process');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B, ID = String(Date.now()).slice(-7), N = 'menu-limpio-' + ID, P = '/panel/' + N;
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const persona = (nombre) => { const t = telefonoLibre('5705552'); return { t, u: sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${t}', now(), '${nombre}', 'Menu${ID}', 'hzl', 'es', true) returning id`) }; };
const igual = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

(async () => {
  const antes = sql(`select enabled from feature_flags where key = 'panel.limpio'`);
  if (!antes) throw new Error('precondición: falta el interruptor panel.limpio (migración 1460)');
  const due = persona('Dora'); let adm = null; const cli = persona('Clara'), eq = {}, br = await chromium.launch(), errores = [];
  sql(`insert into businesses (id, city_id, category_id, name, status, origin, modules_on, owner_user_id) values ('${N}', 'hzl', 'NEG-FOOD', 'Menú Limpio ${ID}', 'hidden', 'self', '{menu,pedidos,jobs}', '${due.u}')`);
  sql(`insert into business_members (business_id, user_id, kind, display_name, status) values ('${N}', '${due.u}', 'owner', 'Dora', 'active')`);
  const pedido = (st, t = 77131, listo = null) => sql(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, pay_mode, subtotal_cents, total_cents, sent_at, ready_at, respond_by, client_key, is_test) values (nextval('operations_order_seq')::text, 'order', 'hzl', '${N}', '${cli.u}', '${st}', 'pickup', 'local', ${t}, ${t}, now(), now() + make_interval(mins => ${listo}), now() + interval '30 minutes', gen_random_uuid(), true) returning number`);
  const num = pedido('pending');
  for (const [k, partes] of Object.entries({ msg: '{msg}', ord: '{ord}', cat: '{cat}', pay: '{pay}', nada: '{}' })) {
    eq[k] = persona('Eq' + k); sql(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access, show_on_page) values ('${N}', '${eq[k].u}', 'staff', 'Eq ${k}', 'active', '${partes}', false)`);
  }
  // Lo que quedó pintado y lo que viajó en el HTML (con el flujo de React).
  const abrir = async (p, ruta = '') => {
    await p.goto(B + P + ruta, { waitUntil: 'load' }); await asentada(p); // un iPad acostado abre con la versión de teléfono y al medir pasa a la de computadora: se lee la que se queda
    const nav = await p.$$eval('aside[data-screen-label^="Panel v2 · menú"] [data-nav]', (L) => L.map((x) => x.getAttribute('data-nav')));
    const h = (await p.request.get(p.url())).text().then((t) => t.replace(/\\"/g, '"')); const html = await h, m = html.match(/"lim":(\{"entradas":\[.*?\],"funciones":\[.*?\],"volver":(?:true|false)[^}]*\})/);
    return { url: new URL(p.url()), nav, html, lim: m ? JSON.parse(m[1]) : null, texto: await p.innerText('body') };
  };
  const cierra = () => sql(`update operations set status = 'cancelled', cancelled_at = now() where business_id = '${N}' and status in ('pending', 'confirmed')`), aceptados = () => +sql(`select count(*) from operations where business_id = '${N}' and status = 'confirmed'`);
  // El servidor lento (3 s la acción y 3 s el refresco): los toques repetidos aceptan un solo pedido, y mientras contesta los demás botones de fila tampoco cuentan.
  const unoSolo = async (d, ruta, cual) => {
    cierra(); pedido('pending'); pedido('pending'); await abrir(d, ruta);
    const bt = d.locator('main').getByRole('button', { name: 'Aceptar', exact: true }); await hidratado(bt.first()); ok(await bt.count() === 2, `${cual} ${ruta}: cada pedido nuevo trae su «Aceptar»`);
    const punto = async (l) => { const c = await l.boundingBox(); return [c.x + c.width / 2, c.y + c.height / 2]; }, a = await punto(bt.first()), b = await punto(bt.nth(1));
    // El corte y la espera van en el fetch de la página: en WebKit (iPhone SE) la ruta de Playwright no alcanzaba este envío y el servidor contestaba (CI 52917907469: 0 cortadas; lo mismo que en a2-ui-panel).
    // Antes de cortar se espera a las acciones que el panel manda al abrir: Next las lleva una detrás de otra y se cortaría la equivocada.
    await d.waitForLoadState('networkidle');
    await d.evaluate(() => { const f = window.fetch, dormir = () => new Promise((x) => setTimeout(x, 3000)); window.__red = { corta: true, mandadas: 0, suelta: () => { window.fetch = f; } }; window.fetch = async function (u, o) {
      const h = new Headers(o?.headers ?? (u instanceof Request ? u.headers : undefined));
      if (h.has('next-action')) { window.__red.mandadas++; if (window.__red.corta) throw new TypeError('Load failed'); } else if (!h.has('rsc')) return f.apply(window, arguments);
      await dormir(); return f.apply(window, arguments); }; });
    const mandadas = () => d.evaluate(() => window.__red.mandadas);
    try {
      await d.mouse.click(...a); await d.getByText(/Se cortó la conexión/).first().waitFor({ timeout: 5000 }).catch(async (e) => { const m = await mandadas(); throw new Error(`${cual} ${ruta}: ${m ? 'el aviso no sale' : 'el corte no se aplicó'} · mandadas ${m} · aceptados ${aceptados()} · toque en ${a.map(Math.round)}, botón en ${(await punto(bt.first())).map(Math.round)}, ${await bt.first().isEnabled() ? 'encendido' : 'apagado'} · ${e.message.split('\n')[0]}`); }); await d.waitForTimeout(700);
      ok(await mandadas() === 1 && !aceptados() && await bt.first().isEnabled(), `${cual} ${ruta}: si el envío falla, lo dice y el botón se suelta`); await d.evaluate(() => { window.__red.corta = false; });
      await d.mouse.click(...a); await d.mouse.click(...b); await d.mouse.click(...a);
      for (let i = 0; i < 80 && (await bt.count()) !== 1; i++) { await d.mouse.click(...(i % 9 === 4 ? b : a)); await d.waitForTimeout(100); }
      ok(await bt.count() === 1, `${cual} ${ruta}: la lista se volvió a pintar sin el aceptado`);
      for (let i = 0; i < 6; i++) { await d.mouse.click(...a); await d.waitForTimeout(150); } // sigue tocando el mismo sitio, donde ya está la otra persona
      await d.waitForTimeout(4000); const M = await mandadas(); ok(M === 2 && aceptados() === 1, `${cual} ${ruta}: tocar sin parar acepta un solo pedido (${M - 1} enviado, ${aceptados()} aceptado)`);
      await bt.first().click(); for (let i = 0; i < 40 && aceptados() < 2; i++) await d.waitForTimeout(250); ok(aceptados() === 2, `${cual} ${ruta}: después de la pausa, el otro se acepta con un toque`);
    } finally { await d.evaluate(() => window.__red?.suelta()).catch(() => {}); }
  };
  const pagina = async (tel, vp = { width: 1440, height: 900 }) => { const p = await (await br.newContext({ viewport: vp, locale: 'es-US' })).newPage(); p.on('pageerror', (e) => errores.push(e.message)); await entrar(p, tel); return p; };
  try {
    sql(`update feature_flags set enabled = true where key = 'panel.limpio'`);
    // 1 · Dueño
    const d = await pagina(due.t), a = await abrir(d), F = ['inicio', 'pedidos', 'menu', 'delivery', 'jobs'], TODO = [...F, 'agregar', 'clientes', 'mensajes', 'cobros', 'pagina', 'equipo', 'mas', 'volver'];
    ok(a.url.pathname === P + '/hoy', 'dueño: la raíz va a Inicio');
    ok(TODO.every((k) => a.nav.includes(k)), `dueño: su menú completo (${a.nav.join(', ')})`);
    ok(!a.nav.includes('citas') && !a.nav.includes('rsv') && !a.nav.includes('nov'), 'dueño: lo apagado no sale en el menú');
    ok(a.lim?.entradas.find((e) => e.k === 'pedidos')?.n === 1, 'dueño: Pedidos dice 1 esperando');
    ok(a.lim.entradas.every((e) => Object.keys(e).every((k) => ['k', 'g', 'a', 'n'].includes(k))), 'al navegador viajan solo claves, direcciones y cuentas');
    const ag = await abrir(d, '/agregar'); ok(/Reservaciones/.test(ag.texto) && ag.lim.funciones.some((f) => f.k === 'rsv' && !f.on && f.pro), 'dueño: Agregar función ofrece Reservaciones, con su marca Pro');
    // 2 · Cada quien, lo suyo
    const caso = async (k, tras, nav, funs) => {
      const p = await pagina(eq[k].t), x = await abrir(p);
      ok(x.url.pathname === P + tras, `{${k}}: entra a ${tras}`);
      ok(igual(x.nav, [...nav, 'mas', 'volver']), `{${k}}: su menú es ${nav.join(', ') || 'solo Ayuda y ajustes'} (salió ${x.nav.join(', ')})`);
      ok(x.lim && igual(x.lim.entradas.map((e) => e.k), nav.filter((y) => y !== 'agregar')) && igual(x.lim.funciones.map((f) => f.k), funs), `{${k}}: al navegador viaja lo mismo que se pinta`);
      const viaja = [num, '77131'].flatMap((z) => { const i = x.html.search(new RegExp(`(?<![0-9a-f])${z}(?![0-9a-f])`)); /* entero: 1657 salía también dentro del nombre de un archivo */ return i < 0 ? [] : [x.html.slice(Math.max(0, i - 60), i + 60)]; }), cuantos = x.lim.entradas.filter((e) => e.n).map((e) => `${e.k}=${e.n}`);
      ok(k === 'ord' || (!cuantos.length && !viaja.length), `{${k}}: ni el pedido ni cuántos esperan viajan a quien no lo tiene${viaja.length || cuantos.length ? ` (${[...cuantos, ...viaja].join(' | ')})` : ''}`);
      if (k === 'ord') ok(viaja.length > 0, '{ord}: a quien sí lo tiene, el pedido le llega (la búsqueda lo encuentra)');
      const v = k === 'ord' ? '/cobros' : '/hoy/pedidos'; await p.goto(B + P + v); ok(!new URL(p.url()).pathname.endsWith(v) || /Sin acceso/.test(await p.innerText('body')), `{${k}}: ${v} a mano no abre`);
      if (!funs.length) { await p.goto(B + P + '/agregar'); ok(new URL(p.url()).pathname === P + '/mas', `{${k}}: /agregar lleva a Más`); }
      await p.context().close();
    };
    await caso('msg', '/mensajes', ['mensajes'], []);
    const FOG = sql(`select flag_en_ciudad('comida.fogon', 'hzl')`) === 't' ? ['fogon'] : []; // quien no puede agregar funciones llega al Fogón por el menú, si su ciudad lo tiene
    await caso('ord', '/hoy', ['inicio', 'pedidos', ...FOG, 'clientes'], []);
    const catF = (await abrir(d)).lim.funciones.filter((f) => ['pedidos', 'citas', 'rsv', 'jobs'].includes(f.k)).map((f) => f.k);
    await caso('cat', '/vendes/menu', ['menu', 'jobs', 'agregar'], catF);
    await caso('pay', '/cobros', ['cobros'], []);
    // Inicio: tocar varias veces «Aceptar» acepta uno solo; sin fecha y con el mismo día de la semana pasada. Pedidos: la lista sin botones, se acepta dentro; quién lo lleva; los cuatro pasos
    { const lleva = /El (lunes|martes|miércoles|jueves|viernes|sábado|domingo) pasado a esta hora llevabas \$12\.34\./, z0 = pedido('confirmed'), a = await abrir(d, '/hoy'); ok(!/ pasado a esta hora/.test(a.texto) && !/(Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo) \d+ de [a-z]+/i.test(a.texto), 'Inicio va sin fecha y, sin ventas ese día, sin comparar');
      sql(`begin; set local session_replication_role = replica; update operations o set status = 'done', stage = 'picked_up', pay_mode = 'local', service_fee_cents = 0, small_order_fee_cents = 0, total_cents = 1234, done_at = ((now() at time zone c.timezone - interval '7 days') at time zone c.timezone) from cities c where c.id = o.city_id and o.number = '${z0}' and o.business_id = '${N}'; commit`);
      ok(lleva.test((await abrir(d, '/hoy')).texto), 'Inicio dice lo que llevabas hace una semana a esta hora'); ok(!/"antes":1234\b/.test((await abrir(d, '/hoy/pedidos')).html), 'esa cifra no viaja fuera de Inicio'); }
    cierra(); pedido('pending'); { const x = (await abrir(d, '/hoy')).texto; ok(/\nRecoger\.(\n|$)/.test(x) && !/(^|\n)\s*\. /.test(x), 'un pedido sin artículos no deja un punto suelto en Inicio'); }
    await unoSolo(d, '/hoy', 'nuevo');
    { cierra(); const z = pedido('pending'), bot = (en = 'main') => d.locator(en).getByRole('button', { name: 'Aceptar', exact: true });
      // En computadora entra con el primer pedido nuevo abierto; solo se mira. «Atrás» del navegador sale de Pedidos, y el teléfono enseña la lista.
      const fila = () => sql(`select status || ' ' || updated_at || ' ' || (select count(*) from operation_events e where e.operation_id = o.id) from operations o where number = '${z}' and business_id = '${N}'`), f0 = fila();
      await abrir(d, '/hoy'); await d.goto(B + P + '/hoy/pedidos'); await d.waitForURL((u) => u.searchParams.get('det') === `ped:${z}`, { timeout: 15000 }); await d.locator('main .lm-de .lm-ps').waitFor();
      ok(await d.locator('main .lm-or[aria-current="true"]').count() === 1 && !/Escoge un pedido/.test(await d.innerText('main')), 'en computadora entra con el primer pedido nuevo abierto');
      ok(fila() === f0, 'abrirlo así no lo contesta ni lo marca'); await d.goBack(); await d.waitForURL((u) => u.pathname === P + '/hoy', { timeout: 15000 }); ok(true, '«atrás» del navegador sale de Pedidos');
      await abrir(d, '/hoy/pedidos'); await bot('main .lm-de').waitFor(); ok(await d.locator('main .lm-or').count() === 1 && await bot('main .lm-iz').count() === 0, 'la lista de Pedidos va sin «Aceptar», como el modelo');
      { const tf0 = await pagina(eq.ord.t, { width: 390, height: 844 }); await abrir(tf0, '/hoy/pedidos'); await tf0.waitForTimeout(1500); ok(!new URL(tf0.url()).searchParams.get('det') && await tf0.locator('main .lm-or').count() === 1, 'en el teléfono, la lista'); await tf0.context().close(); }
      sql(`update operations set mode = 'delivery' where number = '${z}' and business_id = '${N}'`); const x = await abrir(d, `/hoy/pedidos?det=ped:${z}`); ok(await bot().count() === 1, 'dentro del pedido, sí');
      ok(/Nuevos\s+Preparando\s+Listos\s+En camino/.test(await d.locator('.lm-ps').innerText()), 'un delivery enseña los cuatro pasos del modelo'); void x; }
    const rep = sql(`insert into delivery_drivers (business_id, display_name, user_id, status, accepted_at) values ('${N}', 'Juan Lleva', '${eq.nada.u}', 'active', now()) returning id`), zd = pedido('confirmed');
    sql(`update operations set mode = 'delivery', stage = 'on_the_way', driver_id = ${rep} where number = '${zd}' and business_id = '${N}'`); ok(/Lo lleva Juan Lleva/.test((await abrir(d, '/hoy/pedidos')).texto), 'Pedidos dice en la fila quién lo lleva');
    // Camión y comida por semana: con Pedidos encendido en el menú, y «Atrás» vuelve a donde toca
    const fl = sql(`select string_agg(key || '=' || enabled || '=' || scope, ',') from feature_flags where key in ('comida.semana', 'comida.camion')`);
    sql(`update feature_flags set enabled = true, scope = 'all' where key in ('comida.semana', 'comida.camion'); update businesses set status = 'active', subcategory_ids = '{NEG-FOOD-06}' where id = '${N}'`); // un camión
    try {
      for (const [de, atras] of [['/semana', '/hoy/pedidos'], ['/semana/ajustes', '/semana'], ['/paradas', '/hoy/pedidos'], ['/paradas/nueva', '/paradas'], ['/pasteles/ajustes', '/pasteles']]) {
        const x = await abrir(d, de); if (x.url.pathname !== P + de) { ok(false, `${de} abre (fue a ${x.url.pathname})`); }
        ok(await d.locator('[data-nav="pedidos"][aria-current="page"]').count() > 0, `${de}: «Pedidos» queda encendido`);
        const at = d.locator('main').getByRole('button', { name: 'Atrás' }).first(); await hidratado(at); await at.click(); await d.waitForURL((u) => u.pathname === P + atras, { timeout: 15000 }); ok(true, `${de}: «Atrás» va a ${atras}`);
      }
      // «¿Ya llegaste?» se contesta en 10 minutos: Inicio y Pedidos lo enseñan, y ninguna dice que no hay nada
      cierra(); sql(`begin; set local session_replication_role = replica; insert into camion_paradas (business_id, city_id, lugar, punto, dia, desde, hasta, pregunta_at) select '${N}', id, 'Plaza de la prueba', center, (now() at time zone timezone)::date, now() - interval '35 minutes', now() + interval '160 minutes', now() from cities where id = 'hzl'; commit`);
      for (const [ruta, nada] of [['/hoy', /Estás al día/], ['/hoy/pedidos', /No hay nada pendiente/]]) { const x = (await abrir(d, ruta)).texto; ok(/¿Ya llegaste\?/i.test(x) && /Plaza de la prueba/.test(x) && !nada.test(x) && (ruta !== '/hoy' || x.indexOf('Te espera') < x.indexOf('Plaza de la prueba')), `${ruta}: la pregunta del camión se ve, y no dice que no hay nada`); }
      await d.getByText('Plaza de la prueba').first().click(); await d.waitForURL((u) => u.pathname.startsWith(P + '/paradas'), { timeout: 15000 }); ok(true, 'desde Pedidos se vuelve a entrar a las paradas');
      sql(`begin; set local session_replication_role = replica; update camion_paradas set estado = 'cancelada' where business_id = '${N}'; commit`);
    } finally { for (const t of fl.split(',')) { const [k, en, sc] = t.split('='); sql(`update feature_flags set enabled = ${en}, scope = '${sc}' where key = '${k}'`); } sql(`update businesses set status = 'hidden', subcategory_ids = '{}' where id = '${N}'`); }
    // 6 · La cuenta de un pedido con tarjeta
    const tarjeta = (cargo, comision, devuelto) => { const z = pedido('confirmed'), op = sql(`select id from operations where number = '${z}' and business_id = '${N}'`);
      sql(`update operations set pay_mode = 'app', confirmed_at = now() where id = ${op}; insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, service_cents, fee_cents, refunded_cents, status, simulated, card_brand, card_last4, held_at, captured_at)
        values (${op}, '${cli.u}', '${N}', 'hzl', 'full', 'card', 'pi_sim_ml_${op}', 77131, 77131, ${cargo}, ${cargo + comision}, ${devuelto}, '${devuelto ? 'partially_refunded' : 'captured'}', true, 'visa', '4242', now(), now())`); return z; };
    const cents = (t) => Math.round(Number(t.replace(/[^0-9.]/g, '')) * 100), casos = [['con cargo', tarjeta(199, 2300, 0), 0], ['con devolución en parte', tarjeta(199, 2300, 10000), 10000]], pO = await pagina(eq.ord.t);
    for (const [m, z, dev] of casos) {
      const v = await abrir(d, `/hoy/pedidos?det=ped:${z}`), k = JSON.parse(v.html.match(/"queda":(\{"cobrado":[^}]*\})/)?.[1] ?? 'null');
      ok(k && k.cobrado === 77131 && k.dev === dev && k.serv > 0 && k.com > 0 && k.cobrado - k.dev - k.serv - k.com === k.neto, `pedido ${m}: cobrado - devuelto - cargo - comisión = te queda (${JSON.stringify(k)})`);
      const F = v.texto.split('\n').map((x) => x.trim()).filter(Boolean), de = (l) => { const i = F.findIndex((x) => x.startsWith(l)); return i < 0 ? null : cents(F[i].slice(l.length).trim() || F[i + 1]); };
      ok(de('Cargo de To’Latino, no es tuyo') === k.serv && de('Comisión') === k.com && de('Te queda') === k.neto && (dev ? de('Devuelto') === dev : !F.includes('Devuelto')), `pedido ${m}: las líneas pintadas son esas`);
      const sin = await abrir(pO, `/hoy/pedidos?det=ped:${z}`); ok(sin.html.includes(z) && !/"(neto|com|serv)":\d/.test(sin.html) && !/"queda":\{"/.test(sin.html) && !/Te queda|Comisión/.test(sin.texto), `pedido ${m}: sin Cobros se abre, y ni la comisión ni lo que queda viajan`);
    }
    await pO.context().close();
    // 7 · Lo que espera y no está en la lista: un encargo por contestar
    const vivos = sql(`select string_agg(id::text, ',') from operations where business_id = '${N}' and status in ('pending', 'confirmed')`);
    sql(`update operations set status = 'cancelled', cancelled_at = now() where id in (${vivos})`);
    ok(/No hay nada pendiente/.test((await abrir(d, '/hoy/pedidos')).texto), 'sin nada que espere, Pedidos lo dice');
    const ze = pedido('pending'); sql(`insert into operation_encargos (operation_id, business_id, city_id, fecha, prep_from, cancel_until, modo) select id, business_id, city_id, current_date + 5, now() + interval '4 days', now() + interval '3 days', 'pickup' from operations where number = '${ze}' and business_id = '${N}'`);
    ok(!/No hay nada pendiente|Nada pendiente/.test((await abrir(d, '/hoy/pedidos')).texto), 'con un encargo por contestar, Pedidos no dice que no hay nada');
    // 7b · Encargos: el que espera sube a «Te espera»; sin nada por contestar, la agenda está en Pedidos y no en Inicio
    ok(/Te espera/.test((await abrir(d, '/hoy')).texto) && !/Encargos con fecha/i.test((await abrir(d, '/hoy')).texto.split('Te espera')[0]), 'Inicio: el encargo por contestar está en «Te espera»');
    sql(`update operations set status = 'confirmed', stage = 'accepted', confirmed_at = now() where number = '${ze}' and business_id = '${N}'`);
    ok(!/Encargos con fecha/i.test((await abrir(d, '/hoy')).texto) && /Encargos con fecha/i.test((await abrir(d, '/hoy/pedidos')).texto), 'aceptado: los encargos con fecha se ven en Pedidos, no en Inicio');
    // Los próximos eventos privados, en Reservaciones; el que espera respuesta sí sube a «Te espera»
    const evp = (st) => { const x = 'EP-' + String(9000000000 + Math.floor(Math.random() * 99999999)); sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, party_size, details, pay_mode, respond_by, client_key, is_test) values ('${x}', 'private_event', 'hzl', '${N}', '${cli.u}', '${st}', now() + interval '20 days', 180, 12, '{}'::jsonb, 'app', now() + interval '20 hours', gen_random_uuid(), true)`); return x; };
    const e1 = evp('confirmed'), e2 = evp('pending'); { const x = (await abrir(d, '/hoy')).texto; ok(!x.includes(e1) && x.includes(e2), 'Inicio: el evento privado confirmado no; el que espera respuesta, sí'); }
    ok((await abrir(d, '/hoy/reservaciones')).texto.includes(e1), 'y el confirmado está en Reservaciones');
    cierra();
    // 7c · Como el modelo: cantidades sin «×» y con el 1, montos con centavos, la hora de quien ya puede recoger, y la barra debajo de los botones
    const zl = pedido('pending', 2900, 25) /* con su hora prometida, como los de verdad */, ol = sql(`select id from operations where number = '${zl}' and business_id = '${N}'`);
    sql(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents, tax_pct) values (${ol}, '{"es":"La bandera","en":"La bandera"}', 2, 1200, 2400, 0), (${ol}, '{"es":"Morir soñando","en":"Morir soñando"}', 1, 500, 500, 0)`);
    for (const r of ['/hoy', '/hoy/pedidos']) ok((await abrir(d, r)).texto.includes('2 La bandera, 1 Morir soñando'), `${r}: «2 La bandera, 1 Morir soñando»`);
    const tf = await pagina(eq.ord.t, { width: 390, height: 844 }), xf = await abrir(tf, `/hoy/pedidos?det=ped:${zl}`), caja = (q) => tf.locator(q).first().boundingBox();
    ok(['$29.00', '$24.00', '$5.00'].every((m) => xf.texto.includes(m)) && !/\$\d+(?![\d.,])/.test(xf.texto), 'la ficha: todos los montos con centavos');
    const [cp, cb, alto] = [await caja('.lm-pie'), await caja('.lm-bar'), await tf.evaluate(() => window.innerHeight)]; ok(cp && cb && cp.y + cp.height <= cb.y + 1 && Math.abs(cb.y + cb.height - alto) <= 4, `en el teléfono la barra se ve debajo de «No puedo / Aceptar» (${Math.round(cp?.y + cp?.height)} / ${Math.round(cb?.y)})`);
    // «¿En cuánto está listo?»: el marcado y el que se escoge; en Inicio no se pregunta
    sql(`update operations set ready_at = now() + interval '24 minutes 30 seconds' where id = ${ol}`); await abrir(tf, `/hoy/pedidos?det=ped:${zl}`);
    const ch = (m) => tf.getByRole('button', { name: `${m} min`, exact: true }), marca = async () => Promise.all([15, 25, 40].map((m) => ch(m).getAttribute('aria-pressed'))); await hidratado(ch(40));
    ok(/¿En cuánto está listo\?/.test(await tf.innerText('main')) && igual(await marca(), ['false', 'true', 'false']), 'la ficha: 15, 25 y 40 minutos, con 25 marcado');
    await ch(40).click(); ok(igual(await marca(), ['false', 'false', 'true']), 'al tocar 40, queda marcado 40');
    await tf.locator('.lm-pie').getByRole('button', { name: 'Aceptar', exact: true }).click(); for (let i = 0; i < 40 && sql(`select status from operations where id = ${ol}`) !== 'confirmed'; i++) await tf.waitForTimeout(250);
    const lista = sql(`select extra_min || ' ' || (ready_at between confirmed_at + interval '39 minutes' and confirmed_at + interval '41 minutes') from operations where id = ${ol}`); ok(/^1[56] t/.test(lista), `aceptado con 40: listo en 40 minutos (${lista})`);
    sql(`update operations set status = 'confirmed', stage = 'ready', confirmed_at = now(), ready_at = ((now() at time zone 'America/New_York')::date + interval '18 hours 50 minutes') at time zone 'America/New_York' where id = ${ol}`);
    ok((await abrir(tf, '/hoy/pedidos')).texto.includes('Recoger, 6:50 PM') && (await abrir(tf, `/hoy/pedidos?det=ped:${zl}`)).texto.includes('Recoger, 6:50 PM'), 'listo para recoger: «Recoger, 6:50 PM», en la lista y en la ficha');
    await tf.context().close();
    // 8 · Eventos apagado y uno sin terminar
    const evt = sql(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at, kind, span_days, day_cap) values ('', 'hzl', '${N}', 'noche', '{"es":"Menú ${ID}","en":"Menu ${ID}"}', (now() at time zone 'America/New_York')::date + 20, 1200, 1380, 'free', 'paused', now(), 'single', 1, 0) returning id`), hayEvt = async () => (await abrir(d)).nav.includes('eventos');
    ok(await hayEvt(), 'Eventos apagado con uno en pausa: sigue en el menú');
    sql(`update events set start_date = (now() at time zone 'America/New_York')::date - 1, status = 'live' where id = ${evt}`); ok(await hayEvt(), 'y el día siguiente a su fecha');
    sql(`update events set status = 'cancelled' where id = ${evt}`); ok(!(await hayEvt()), 'cancelado, Eventos sale del menú');
    // 3 · Sin ninguna parte
    await caso('nada', '/mas', [], []);
    // Teléfono: la barra de quien tiene poco no deja huecos
    const t = await pagina(eq.ord.t, { width: 390, height: 844 }); await t.goto(B + P); const barra = await t.$$eval('.lm-bar [data-nav]', (L) => L.map((x) => x.getAttribute('data-nav')));
    ok(igual(barra, ['inicio', 'pedidos', ...FOG, 'clientes', 'mas']), `{ord} en el teléfono: ${barra.join(', ')}`); await t.context().close();
    // 4 · Vista del equipo de To'Latino
    adm = persona('Staff'); sql(`insert into staff_members (user_id, role, cities, status, added_by) values ('${adm.u}', 'lectura', '{}', 'active', '${adm.u}'); insert into staff_mfa_pruebas (phone, note) values ('+1${adm.t}', 'panel-menu-limpio') on conflict do nothing`);
    const s = await pagina(adm.t), vq = await abrir(s, '?equipo=1');
    ok(vq.url.pathname === P + '/pagina' && vq.url.searchParams.get('equipo') === '1', 'vista del equipo: la raíz va a la página del negocio');
    ok(vq.lim && !vq.lim.entradas.some((e) => e.n) && !vq.lim.funciones.length && !vq.lim.volver && !vq.nav.includes('agregar') && !vq.nav.includes('volver'), 'vista del equipo: sin números, sin Agregar función y sin Volver');
    ok((await abrir(s, '/agregar?equipo=1')).url.pathname === P + '/mas', 'vista del equipo: /agregar no abre');
    // El último mensaje del cliente sale en Inicio, y no en la vista del equipo, ni oculto, ni con el interruptor apagado.
    const hilo = sql(`insert into chat_threads (kind, user_id, business_id, last_from, last_text, biz_unread) values ('user_business', '${cli.u}', '${N}', 'auto', 'zzcompa', 1) returning id`);
    sql(`insert into chat_messages (thread_id, sender, sender_user_id, body) values (${hilo}, 'user', '${cli.u}', 'zzpregunta${ID}'); insert into chat_messages (thread_id, sender, body) values (${hilo}, 'auto', 'zzcompa')`);
    ok((await abrir(d, '/hoy')).texto.includes(`zzpregunta${ID}`), 'Inicio: el dueño lee lo último que escribió el cliente');
    const vh = await abrir(s, '/hoy?equipo=1'); ok(vh.url.pathname === P + '/hoy' && vh.lim && !/zzpregunta|zzcompa/.test(vh.html), 'vista del equipo: en /hoy no viaja el texto del mensaje');
    sql(`update chat_messages set hidden_at = now() where thread_id = ${hilo} and sender = 'user'`); ok(!(await abrir(d, '/hoy')).html.includes('zzpregunta'), 'un mensaje oculto no sale en Inicio');
    sql(`update chat_messages set hidden_at = null where thread_id = ${hilo}`);
    // 5 · Apagada con algo vivo · pausada
    sql(`update businesses set modules_on = '{menu,jobs}', modules_off = '{"jobs": {"reason": "zzmotivo"}}' where id = '${N}'`);
    const q = await abrir(d, '/agregar'), fq = Object.fromEntries(q.lim.funciones.map((f) => [f.k, f]));
    ok(q.nav.includes('pedidos') && !fq.pedidos.on && fq.pedidos.queda, 'apagada con un pedido sin terminar: sigue en el menú');
    ok(fq.jobs.pausa && !q.html.includes('zzmotivo') && /En pausa por To/.test(q.texto), 'pausada por To’Latino: lo dice, y el motivo no viaja');
    sql(`update operations set status = 'cancelled', cancelled_at = now() where business_id = '${N}'`);
    ok(!(await abrir(d, '/mas')).nav.includes('pedidos'), 'sin nada vivo, la función apagada sale del menú');
    // 10 · Apagado
    sql(`update feature_flags set enabled = false where key = 'panel.limpio'`);
    ok(!(await abrir(d, '/hoy')).html.includes('zzpregunta'), 'apagado: lo que escribió el cliente no viaja a Hoy');
    const o = await abrir(d); ok(o.url.pathname === P && !o.lim && !(await d.$('[data-limpio]')), 'apagado: el panel de siempre en su raíz, y el menú nuevo no viaja');
    for (const [de, va] of [['/pagina', ''], ['/agregar', '/vendes'], ['/hoy/pedidos', '/hoy']]) { const x = await abrir(d, de); ok(!x.lim && (x.url.pathname === P + va || (va === '/hoy' && x.url.pathname === P)), `apagado: ${de} lleva a ${x.url.pathname.slice(P.length) || 'la raíz'}`); }
    await unoSolo(d, '/hoy', 'panel de hoy');
    ok(!errores.length, 'sin errores en las páginas: ' + (errores.join(' · ') || 'ninguno'));
    console.log(`\n${n} comprobaciones`);
  } finally {
    await br.close().catch(() => {});
    if (adm) sql(`update staff_members set status = 'removed' where user_id = '${adm.u}'`);
    sql(`update feature_flags set enabled = ${antes === 't'} where key = 'panel.limpio'`);
    sql(`update operations set status = 'cancelled', cancelled_at = now() where business_id = '${N}' and status not in ('cancelled'); update business_members set status = 'removed', removed_reason = 'owner', removed_at = now(), panel_access = '{}' where business_id = '${N}'; update businesses set status = 'closed' where id = '${N}'`);
  }
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
