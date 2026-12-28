// 28 dic (LU) · El panel nuevo (panel.limpio): quién ve qué entrada del menú y qué viaja al navegador. Un caso por fila de «Quién mira» de docs/diseno/plan/panel-menu-reglas.md.
//   1 · Dueño: todo lo de su negocio, con cuántos esperan. 2 · {msg}, {ord}, {cat}, {pay}: solo lo suyo, también en lo que viaja, y su aterrizaje. 3 · Sin ninguna parte: Más, sin número.
//   4 · Vista del equipo: el menú sin números, sin Agregar ni Volver; la raíz va a la página y /agregar no abre. 5 · Función apagada con algo vivo, y pausada por To'Latino.
//   6 · Apagado: el panel de siempre, y las direcciones nuevas llevan a la de hoy.
// Todo es propio (negocio, personas y pedido de esta corrida); el interruptor vuelve a como estaba en finally.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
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
  const pedido = (st) => sql(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, pay_mode, subtotal_cents, total_cents, sent_at, respond_by, client_key, is_test) values (nextval('operations_order_seq')::text, 'order', 'hzl', '${N}', '${cli.u}', '${st}', 'pickup', 'local', 77131, 77131, now(), now() + interval '30 minutes', gen_random_uuid(), true) returning number`);
  const num = pedido('pending');
  for (const [k, partes] of Object.entries({ msg: '{msg}', ord: '{ord}', cat: '{cat}', pay: '{pay}', nada: '{}' })) {
    eq[k] = persona('Eq' + k); sql(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access, show_on_page) values ('${N}', '${eq[k].u}', 'staff', 'Eq ${k}', 'active', '${partes}', false)`);
  }
  // Lo que quedó pintado y lo que viajó en el HTML (con el flujo de React).
  const abrir = async (p, ruta = '') => {
    await p.goto(B + P + ruta, { waitUntil: 'load' });
    const nav = await p.$$eval('aside[data-screen-label^="Panel v2 · menú"] [data-nav]', (L) => L.map((x) => x.getAttribute('data-nav')));
    const h = (await p.request.get(p.url())).text().then((t) => t.replace(/\\"/g, '"')); const html = await h, m = html.match(/"lim":(\{"entradas":\[.*?\],"funciones":\[.*?\],"volver":(?:true|false)[^}]*\})/);
    return { url: new URL(p.url()), nav, html, lim: m ? JSON.parse(m[1]) : null, texto: await p.innerText('body') };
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
      ok(k === 'ord' || (!x.lim.entradas.some((e) => e.n) && !x.html.includes(num) && !x.html.includes('77131')), `{${k}}: ni el pedido ni cuántos esperan viajan a quien no lo tiene`);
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
    // 5 · Apagada con algo vivo · pausada
    sql(`update businesses set modules_on = '{menu,jobs}', modules_off = '{"jobs": {"reason": "zzmotivo"}}' where id = '${N}'`);
    const q = await abrir(d, '/agregar'), fq = Object.fromEntries(q.lim.funciones.map((f) => [f.k, f]));
    ok(q.nav.includes('pedidos') && !fq.pedidos.on && fq.pedidos.queda, 'apagada con un pedido sin terminar: sigue en el menú');
    ok(fq.jobs.pausa && !q.html.includes('zzmotivo') && /En pausa por To/.test(q.texto), 'pausada por To’Latino: lo dice, y el motivo no viaja');
    sql(`update operations set status = 'cancelled', cancelled_at = now() where business_id = '${N}'`);
    ok(!(await abrir(d, '/mas')).nav.includes('pedidos'), 'sin nada vivo, la función apagada sale del menú');
    // 6 · Apagado
    sql(`update feature_flags set enabled = false where key = 'panel.limpio'`);
    const o = await abrir(d); ok(o.url.pathname === P && !o.lim && !(await d.$('[data-limpio]')), 'apagado: el panel de siempre en su raíz, y el menú nuevo no viaja');
    for (const [de, va] of [['/pagina', ''], ['/agregar', '/vendes'], ['/hoy/pedidos', '/hoy']]) { const x = await abrir(d, de); ok(!x.lim && (x.url.pathname === P + va || (va === '/hoy' && x.url.pathname === P)), `apagado: ${de} lleva a ${x.url.pathname.slice(P.length) || 'la raíz'}`); }
    ok(!errores.length, 'sin errores en las páginas: ' + (errores.join(' · ') || 'ninguno'));
    console.log(`\n${n} comprobaciones`);
  } finally {
    await br.close().catch(() => {});
    if (adm) sql(`update staff_members set status = 'removed' where user_id = '${adm.u}'`);
    sql(`update feature_flags set enabled = ${antes === 't'} where key = 'panel.limpio'`);
    sql(`update operations set status = 'cancelled', cancelled_at = now() where business_id = '${N}' and status not in ('cancelled'); update business_members set status = 'removed', removed_reason = 'owner', removed_at = now(), panel_access = '{}' where business_id = '${N}'; update businesses set status = 'closed' where id = '${N}'`);
  }
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
