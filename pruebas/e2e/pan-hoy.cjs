// Panel › Hoy profesional (11 dic): buscador (nombre y número, en el servidor), pestañas por estado con su número, filtros combinados, «Ver más» por cursor
// sin repetir ni saltar, el refresco que conserva pestaña/búsqueda/filtros, un miembro con solo «Hoy y pedidos» ve lo mismo y otro negocio nunca aparece.
// Precondiciones propias: sembramos pedidos de tres personas nuevas con un apellido único de esta corrida (la búsqueda por ese apellido acota todo a lo
// sembrado, sin importar lo que haya en el negocio); todo se cancela/retira en finally.
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright');
const { execSync } = require('child_process');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B, BIZ = 'sabor-dominicano', OTRO = 'pollo-don-lucho', P = '/panel/' + BIZ + '/hoy', DUENO = '5705550133';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const ID = String(Date.now()).slice(-6), TAG = 'Hoyt' + ID, tag = TAG.toLowerCase();
const num = (i) => `7${ID}${String(i).padStart(2, '0')}`;
const M = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const D = { viewport: { width: 1440, height: 900 } };

// Lo sembrado (i → estado): 1-5 por aceptar · 6-52 en cocina (47) · 53-57 listos · 58-60 en camino · 61-67 hechos hoy · 68-69 cancelados · 70 hecho hace 3 días (fuera de 36 h)
const ESTADO = (i) => i === 71 ? ['confirmed', 'accepted'] : i <= 5 ? ['pending', 'sent'] : i <= 52 ? ['confirmed', 'accepted'] : i <= 57 ? ['confirmed', 'ready'] : i <= 60 ? ['confirmed', 'on_the_way'] : i <= 67 || i === 70 ? ['done', 'delivered'] : ['cancelled', 'sent'];
const MODO = (i) => (i % 3 === 0 ? 'pickup' : 'delivery');
const PROG = (i) => i % 7 === 0;
const EXT = (i) => i % 3 !== 0 && i % 5 === 0;

(async () => {
  const T = [telefonoLibre('5705552'), telefonoLibre('5705552'), telefonoLibre('5705552'), telefonoLibre('5705552'), telefonoLibre('5705552')];
  const U = T.slice(0, 3).map((t, k) => sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${t}', now(), '${['Ana', 'Beto', 'Cora'][k]}', '${TAG}', 'hzl', 'es', true) returning id`).split('\n')[0]);
  const UM = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${T[3]}', now(), 'Mario', 'Miembro${ID}', 'hzl', 'es', true) returning id`).split('\n')[0];
  const ins = (biz, i, user) => {
    const [st, sg] = ESTADO(i), delivery = MODO(i) === 'delivery';
    const det = delivery ? (EXT(i) ? '{"ext":"doordash","to":{"street":"1 Main St","zip":"18201","mi":1}}' : '{"to":{"street":"1 Main St","zip":"18201","mi":1}}') : '{}';
    return `insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, ready_at, subtotal_cents, tax_cents, total_cents, pay_mode, respond_by, sent_at, confirmed_at, answered_at, done_at, is_test, details, delivery_cents, client_key)
      values ('${num(i)}', 'order', 'hzl', '${biz}', '${user}', '${st}', '${sg}', '${MODO(i)}', ${PROG(i) ? `now() + interval '${60 + i} minutes'` : 'null'}, now() + interval '${10 + i} minutes', 1500, 100, 1700, 'local',
      now() + interval '${20 + i} minutes', ${i === 70 ? `now() - interval '3 days'` : `now() - interval '${i} minutes'`}, now(), now(), ${st === 'done' ? (i === 70 ? `now() - interval '3 days'` : 'now()') : 'null'}, true, '${det}'::jsonb, ${delivery ? 399 : 0}, gen_random_uuid());${st === 'cancelled' ? ` update operations set cancelled_at = now(), cancelled_by = 'user' where number = '${num(i)}';` : ''}`;
  };
  const DB = (q) => sql(q);
  const UC = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${T[4]}', now(), 'Cata', 'Catalogo${ID}', 'hzl', 'es', true) returning id`).split('\n')[0];
  let miembro = false, miembroCat = false;
  try {
    for (let i = 1; i <= 70; i++) DB(ins(BIZ, i, U[i % 3]));
    DB(ins(OTRO, 71, U[0])); // un pedido de OTRO negocio con la misma persona y apellido
    const nSql = (w) => +DB(`select count(*) from operations o where o.business_id='${BIZ}' and o.number like '7${ID}%' and ${w}`);

    const b = await chromium.launch();
    const d = await (await b.newContext(D)).newPage(); const err = [];
    d.on('pageerror', (e) => err.push(e.message));
    await entrar(d, DUENO);
    const tabs = async (p) => { const o = {}; for (const t of await p.locator('[role="tab"]').all()) { const x = (await t.innerText()).replace(/\s+/g, ' ').trim(); const m = /^(.*?) (\d+)$/.exec(x); if (m) o[m[1]] = +m[2]; } return o; };
    const sel = async (p) => (await p.locator('[role="tab"][aria-selected="true"]').first().innerText()).replace(/\s+\d+$/, '').trim();
    const filas = async (p) => (await p.locator('text=/Pedido #7\\d{8} ·/').allInnerTexts()).map((x) => /#(\d+)/.exec(x)[1]);
    const ir = async (p, q) => { const r = await p.goto(B + P + q); if (r.status() !== 200) throw new Error('ASSERT el servidor respondió ' + r.status() + ' en ' + P + q); await p.waitForLoadState('networkidle'); await p.locator('[role="tab"]').first().waitFor(); };

    // 1 · Sin búsqueda abre en «Por aceptar» (hay), con los números de TODO el negocio (los calcula el servidor en una consulta agrupada)
    await ir(d, '');
    ok(await sel(d) === 'Por aceptar', 'abre en «Por aceptar» cuando hay pedidos por aceptar');
    let t = await tabs(d);
    const win = `(o.status in ('pending','confirmed') or o.sent_at > now() - interval '36 hours')`;
    ok(t['Por aceptar'] === +DB(`select count(*) from operations o where business_id='${BIZ}' and kind='order' and status='pending'`), `número de «Por aceptar» = ${t['Por aceptar']} (contado aparte en SQL)`);
    ok(t['En cocina'] === +DB(`select count(*) from operations o where business_id='${BIZ}' and kind='order' and status='confirmed' and coalesce(stage,'') not in ('ready','on_the_way')`), 'número de «En cocina» igual al de SQL');
    ok(t['Listos'] === +DB(`select count(*) from operations where business_id='${BIZ}' and kind='order' and status='confirmed' and stage='ready'`), 'número de «Listos» igual al de SQL');
    ok(t['En camino'] === +DB(`select count(*) from operations where business_id='${BIZ}' and kind='order' and status='confirmed' and stage='on_the_way'`), 'número de «En camino» igual al de SQL');
    ok(t['Hechos hoy'] === +DB(`select count(*) from operations o join cities c on c.id=o.city_id where o.business_id='${BIZ}' and o.kind='order' and o.status='done' and (coalesce(o.done_at, o.sent_at) at time zone c.timezone)::date = (now() at time zone c.timezone)::date and (o.sent_at > now() - interval '36 hours')`), 'número de «Hechos hoy» igual al de SQL (el de hace 3 días no cuenta)');
    ok((await filas(d)).length === t['Por aceptar'] || t['Por aceptar'] > 5, '«Por aceptar» muestra todos (sin tope de 20)');

    // 2 · Búsqueda por apellido (acota a lo sembrado): pestaña «Todos», números = solo lo que coincide
    await ir(d, `?q=${tag}`);
    ok(await sel(d) === 'Todos', 'con búsqueda abre en «Todos»');
    t = await tabs(d);
    ok(t['Todos'] === 69 && t['Por aceptar'] === 5 && t['En cocina'] === 47 && t['Listos'] === 5 && t['En camino'] === 3 && t['Hechos hoy'] === 7, `con la búsqueda los números cuentan solo lo que coincide (${JSON.stringify(t)}): 69 / 5 / 47 / 5 / 3 / 7 (los cancelados y el de otro negocio y el de hace 3 días no están donde no deben)`);
    await ir(d, `?q=${num(68)}`); ok(JSON.stringify(await filas(d)) === JSON.stringify([num(68)]), '«Todos» encuentra un cancelado de las últimas 36 h');
    await ir(d, `?q=${num(70)}`); ok((await filas(d)).length === 0, 'el de hace 3 días (fuera de las 36 h) no sale');

    // 3 · Por número: exacto, parcial; de otro negocio, nunca
    await ir(d, `?q=${num(30)}`); ok(JSON.stringify(await filas(d)) === JSON.stringify([num(30)]), 'buscar por número exacto: solo ese pedido');
    await ir(d, `?q=%23${num(30)}`); ok((await filas(d)).includes(num(30)), 'buscar con # delante también');
    await ir(d, `?q=${num(71)}`); ok((await filas(d)).length === 0 && /Ningún pedido con ese nombre o número/.test(await d.innerText('body')), 'el pedido de OTRO negocio no sale ni buscando su número exacto; mensaje «Ningún pedido…»');
    await ir(d, `?q=${tag.slice(0, -2)}%25`); ok((await filas(d)).length === 0, 'los comodines % y _ del buscador no se vuelven comodines (se buscan como texto)');
    await ir(d, '?q=ana%20' + tag); { const fs = await filas(d); ok(fs.length === 20 && fs.every((x) => +x.slice(-2) % 3 === 0), `buscar por nombre y apellido: solo Ana (${fs.length} en la primera página)`); }

    // 4 · «Ver más»: 47 en cocina en páginas de 20 por cursor: sin repetir ni saltar y en el orden de urgencia
    await ir(d, `?h=cocina&q=${tag}`);
    let todos = await filas(d); ok(todos.length === 20, 'primera página: 20 pedidos');
    for (let k = 0; k < 2; k++) { const u = d.url(); await d.getByText('Ver más', { exact: true }).click(); await d.waitForURL((x) => x.href !== u && /antes=/.test(x.href)); await d.waitForLoadState('networkidle'); await d.waitForTimeout(400); todos = todos.concat(await filas(d)); }
    ok(todos.length === 47 && new Set(todos).size === 47, `tres páginas = 47 pedidos, sin repetir (${todos.length}/${new Set(todos).size})`);
    const esperado = DB(`select string_agg(number, ',' order by respond_by nulls last, coalesce(scheduled_at, ready_at) nulls last, id) from operations where business_id='${BIZ}' and number like '7${ID}%' and status='confirmed' and stage='accepted'`).split(',');
    ok(JSON.stringify(todos) === JSON.stringify(esperado), 'el orden es por urgencia (hora límite, luego hora prometida) y no salta ninguno');
    ok(await d.getByText('Ver más', { exact: true }).count() === 0 && await d.getByText('Volver al inicio', { exact: true }).count() === 1, 'al final ya no hay «Ver más»; hay «Volver al inicio»');
    await d.getByText('Volver al inicio', { exact: true }).click(); await d.waitForLoadState('networkidle'); await d.waitForTimeout(400);
    ok((await filas(d))[0] === esperado[0], '«Volver al inicio» regresa a la primera página');

    // 4b · El cursor va por VALORES, no por número de pedido: si el último de la página 1 cambia de hora antes de «Ver más», la página 2 sigue donde
    // quedó la 1 y no salta los que venían detrás (con el cursor por número, la página 2 empezaba después de la nueva hora y se perdían 27).
    const ult = esperado[19], iUlt = +ult.slice(-2);
    DB(`update operations set respond_by = now() + interval '5 hours' where number = '${ult}'`);
    let resto = [];
    for (let k = 0; k < 2; k++) { const u = d.url(); await d.getByText('Ver más', { exact: true }).click(); await d.waitForURL((x) => x.href !== u && /antes=/.test(x.href)); await d.waitForLoadState('networkidle'); await d.waitForTimeout(400); resto = resto.concat(await filas(d)); }
    ok(esperado.slice(20).every((x) => resto.includes(x)), `cursor por valores: tras mover el último de la página 1, las páginas 2 y 3 traen los ${esperado.length - 20} que venían detrás (${resto.length} filas)`);
    DB(`update operations set respond_by = now() + interval '${iUlt} minutes' where number = '${ult}'`);

    // 4c · «Por aceptar» no se parte ni se recorta con un cursor puesto a mano; parámetros raros o repetidos no rompen la página (vuelven a lo normal)
    await ir(d, `?h=pend&q=${tag}&antes=i.i.999999999999`); ok((await filas(d)).length === 5, '«Por aceptar» ignora el cursor: siguen los 5');
    await ir(d, `?h=cocina&h=listos&m=delivery&m=pickup&l=x&l=ext&p=2&antes=1.2.3.4&q=${tag}`); ok((await filas(d)).length > 0, 'parámetros repetidos o con otra forma: responde 200 y muestra la página 1');
    await ir(d, `?h=todos&q=${tag}&antes=${encodeURIComponent("1'); select pg_sleep(5);--")}`); ok((await filas(d)).length === 20, 'un cursor con SQL no se usa: página 1 de «Todos»');

    // 4d · Si la pestaña, la búsqueda o un filtro dejan fuera pedidos por aceptar, un aviso lo dice y lleva a «Por aceptar» limpio
    await ir(d, `?h=cocina&q=${tag}&m=delivery`);
    const nPendNeg = +DB(`select count(*) from operations where business_id='${BIZ}' and kind='order' and status='pending'`);
    const aviso = d.getByText(new RegExp(`^${nPendNeg} pedidos? esperan? tu respuesta\\.$`));
    ok(await aviso.count() === 1, `en «En cocina» el aviso dice que ${nPendNeg} esperan respuesta`);
    await aviso.locator('xpath=..').getByRole('button', { name: 'Ver', exact: true }).click(); await d.waitForURL((u) => /h=pend/.test(u.href) && !/[?&]q=/.test(u.href) && !/[?&]m=/.test(u.href)); await d.locator('[role="tab"]').first().waitFor();
    ok(await sel(d) === 'Por aceptar', '«Ver» lleva a «Por aceptar» sin búsqueda ni filtros');

    // 5 · «Hechos hoy»: el más reciente primero
    await ir(d, `?h=hechos&q=${tag}`);
    const hs = await filas(d), hsq = DB(`select string_agg(number, ',' order by done_at desc, id desc) from operations where business_id='${BIZ}' and number like '7${ID}%' and status='done' and done_at > now() - interval '1 day'`).split(',');
    ok(JSON.stringify(hs) === JSON.stringify(hsq), '«Hechos hoy»: el más reciente primero');

    // 6 · Filtros combinados (en cocina): Delivery + Lo lleva App externa + Programados, contra SQL independiente
    await ir(d, `?h=cocina&q=${tag}&m=delivery`);
    ok((await tabs(d))['En cocina'] === nSql(`o.status='confirmed' and o.stage='accepted' and o.mode='delivery'`), 'filtro Delivery: el número de la pestaña = SQL');
    await ir(d, `?h=cocina&q=${tag}&m=delivery&l=ext`);
    ok((await tabs(d))['En cocina'] === nSql(`o.status='confirmed' and o.stage='accepted' and o.mode='delivery' and o.details->>'ext' is not null`), 'Delivery + App externa: el número = SQL');
    await ir(d, `?h=cocina&q=${tag}&m=delivery&l=equipo&p=1`);
    ok((await tabs(d))['En cocina'] === nSql(`o.status='confirmed' and o.stage='accepted' and o.mode='delivery' and o.details->>'ext' is null and o.scheduled_at is not null`), 'Delivery + Mi equipo + Programados: el número = SQL');
    await ir(d, `?h=cocina&q=${tag}&m=pickup&l=equipo`);
    ok((await filas(d)).length === 0, 'Pickup + Mi equipo: nadie (Mi equipo es solo delivery)');
    await ir(d, `?h=cocina&q=${tag}&l=doordash`); ok(await d.getByText('Lo lleva: DoorDash').count() === 0, 'sin «reparto.drive» en la ciudad, el filtro DoorDash no sale');
    await ir(d, `?h=pend&q=${tag}&m=pickup&l=ext`); ok((await filas(d)).length === 5, '«Por aceptar» no se esconde con los filtros (son los urgentes)');

    // 7 · El refresco conserva pestaña, búsqueda y filtros: aceptar un pedido (la acción refresca la pantalla)
    await ir(d, `?h=pend&q=${tag}&m=delivery`);
    const antesPend = (await tabs(d))['En cocina'];
    const fila = d.getByRole('listitem').filter({ has: d.getByText(/Pedido #7\d{8} · Delivery/) }).filter({ has: d.getByRole('button', { name: 'Aceptar' }) }).first();
    await fila.getByRole('button', { name: 'Aceptar' }).click(); await d.getByText(/ya lo ve en su pedido/).waitFor();
    await d.waitForTimeout(1200);
    ok(/h=pend/.test(d.url()) && /q=hoyt/.test(d.url()) && /m=delivery/.test(d.url()), 'tras el refresco la dirección conserva pestaña, búsqueda y filtro');
    ok(await sel(d) === 'Por aceptar' && (await d.getByPlaceholder(/Buscar por nombre/).inputValue()) === tag, 'tras el refresco siguen la pestaña y lo escrito en el buscador');
    ok((await tabs(d))['En cocina'] === antesPend + 1, 'el pedido aceptado pasó a «En cocina» (+1) en el mismo refresco');

    // 8 · Un miembro con solo «Hoy y pedidos» ve lo mismo; sin esa parte, no
    DB(`insert into business_members (business_id, user_id, kind, display_name, status, phone, panel_access, show_on_page) values ('${BIZ}', '${UM}', 'staff', 'Mario Miembro${ID}', 'active', '+1${T[3]}', '{ord}', false)`); miembro = true;
    const mm = await (await b.newContext(D)).newPage(); await entrar(mm, T[3]);
    await ir(mm, `?q=${tag}`); const tm = await tabs(mm), to = await (async () => { await ir(d, `?q=${tag}`); return tabs(d); })();
    ok(JSON.stringify(tm) === JSON.stringify(to) && tm['Todos'] === 69, 'el miembro con solo Hoy y pedidos ve los mismos números que el dueño');
    ok(JSON.stringify(await filas(mm)) === JSON.stringify(await filas(d)), 'y las mismas filas, en el mismo orden');

    // 8b · Un miembro con «Lo que vendes» pero SIN «Hoy y pedidos» abre Lo que vendes › Pedidos: no le llega ningún pedido (ni números, ni nombres)
    DB(`insert into business_members (business_id, user_id, kind, display_name, status, phone, panel_access, show_on_page) values ('${BIZ}', '${UC}', 'staff', 'Cata Catalogo${ID}', 'active', '+1${T[4]}', '{cat}', false)`); miembroCat = true;
    const mc = await (await b.newContext(D)).newPage(); await entrar(mc, T[4]);
    const rc = await mc.goto(B + '/panel/' + BIZ + '/vendes/pedidos'); await mc.waitForLoadState('networkidle');
    const html = await rc.text();
    ok(rc.status() === 200 && !html.includes(num(1)) && !html.includes(num(30)) && !/Ana H\.|Beto H\.|Cora H\./.test(html), 'miembro sin «Hoy y pedidos»: Lo que vendes › Pedidos no trae pedidos ni nombres (ni en el HTML ni en los datos de la página)');

    // 9 · Teléfono: buscador arriba, pestañas, «Filtros» con su número
    const m = await (await b.newContext(M)).newPage(); await entrar(m, DUENO);
    await ir(m, '');
    ok(await m.getByPlaceholder(/Nombre o número de pedido/).count() === 1 && await m.getByText(/^Filtros$/).count() === 1, 'teléfono: buscador y botón «Filtros»');
    ok(await m.getByText('Lo lleva: Mi equipo').count() === 0, 'teléfono: los filtros están escondidos hasta tocar «Filtros»');
    await m.getByText(/^Filtros$/).click(); await m.getByText('Lo lleva: Mi equipo').waitFor(); ok(true, 'teléfono: «Filtros» abre los filtros');
    await m.getByText('Delivery', { exact: true }).click(); await m.waitForURL(/m=delivery/); await m.getByText(/^Filtros · 1$/).waitFor(); ok(true, 'teléfono: el botón dice cuántos filtros hay puestos («Filtros · 1»)');
    ok(await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'teléfono: sin desborde horizontal');

    // 10 · Lo de arriba no cambia con la búsqueda ni con los filtros
    await ir(d, ''); const k0 = (await d.innerText('body')).match(/VENDIDO HOY\s+\$\d+/)[0];
    await ir(d, `?q=${tag}&m=pickup`); ok((await d.innerText('body')).match(/VENDIDO HOY\s+\$\d+/)[0] === k0, '«Vendido hoy» no cambia con búsqueda ni filtros');
    ok(err.length === 0, 'sin errores de página: ' + err.join(' | '));
    await b.close();
    console.log(`pan-hoy: ${n} comprobaciones ✓`);
  } finally {
    try { DB(`update operations set status='cancelled', cancelled_at = coalesce(cancelled_at, now()), cancelled_by = coalesce(cancelled_by, 'user'), respond_by = null where number like '7${ID}%' and status not in ('cancelled','done')`); } catch (e) { console.log('limpieza:', String(e.message).slice(0, 200)); }
    if (miembroCat) try { DB(`update business_members set status = 'removed', removed_reason = 'owner', removed_at = now(), panel_access = '{}' where user_id = '${UC}'`); } catch {}
    if (miembro) try { DB(`update business_members set status = 'removed', removed_reason = 'owner', removed_at = now(), panel_access = '{}' where user_id = '${UM}'`); } catch {}
  }
})().catch((e) => { console.error('FALLA', e.message); process.exit(1); });
