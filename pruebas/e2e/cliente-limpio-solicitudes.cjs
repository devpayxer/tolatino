// 31 dic · La app nueva del cliente (cliente.limpio): urgencias, presupuestos y su seguimiento, camiones, la venta con fecha, pasteles, comida por semana y las dos piezas nuevas (la fila de Fogones con
// «Comida por semana» en la lista de Comida y «Tu pedido en marcha» en Inicio).
//   1 · La pantalla de presupuestos dice lo que falta, el botón queda apagado hasta completarlo y el doble toque deja UNA solicitud en la base.
//   2 · Apagado: ninguna pantalla nueva (sin .lf-raiz), /semana da 404 y no salen las piezas. 3 · Encendido, en 390 (ES y EN), 820 y 1440: cada pantalla es la nueva, no se sale de ancho, tiene un solo título
//   y ningún botón ni enlace sin nombre. 4 · El pedido en marcha: solo el propio y solo mientras sigue vivo.
// Crea sus negocios, personas y datos (_fogon.cjs; escribe ✓ o ✗); en finally los retira y los interruptores vuelven a como estaban.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const NN = require('../lib/negocio-nuevo.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const X = require('./_fogon.cjs')();
const { ok, db, q1, L } = X;
const B = ENT.B, LAT = 41.62, LNG = -76.62, SUB = 'NEG-HOGAR-21';
const FLAGS = ['cliente.limpio', 'comida.camion', 'comida.semana', 'comida.pastel_medida'];

X.correr(async () => {
  const antes = (await db.query(`select key, enabled, scope, cities from feature_flags where key = any($1)`, [FLAGS])).rows;
  if (!antes.some((f) => f.key === 'cliente.limpio')) throw new Error('precondición: falta el interruptor cliente.limpio (migración 1471)');
  const pone = (k, v) => db.query(`update feature_flags set enabled = $2 where key = $1`, [k, v]);
  const quieta = async (q, v) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); const r = await c.query(q, v); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
  const br = await chromium.launch(), err = [], negocios = [], personas = [];
  let camion = null, parada = null;
  const pagina = async (estado, w, lang = 'es') => {
    const c = await br.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, locale: lang + '-US', ...(estado ? { storageState: estado } : {}), ...(w < 700 ? { isMobile: true, hasTouch: true } : {}) });
    await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]);
    const p = await c.newPage(); p.on('pageerror', (e) => err.push(`${w} ${p.url()} ${e.message}`)); return p;
  };
  const sesion = async (nombre) => {
    const id = await X.persona(nombre); personas.push(id);
    const tel = (await q1(`select phone from users where id = $1::uuid`, [id])).phone.replace(/^\+1/, ''), p = await pagina(null, 390);
    await NN.entrarComo(p, tel); const estado = await p.context().storageState(); await p.context().close(); return { id, estado };
  };
  const negocio = async (nombre, o) => { const k = await X.negocio({ nombre: `${nombre} ${X.RUN}`, ...o }); negocios.push(k.id); return k; };
  try {
    for (const k of FLAGS) await db.query(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = $1`, [k]);
    const yo = await sesion('Zoraida'), otra = await sesion('Ramona');
    // La casa de quien pide, en un punto apartado: así solo su negocio de prueba le llega seguro.
    const casa = (await q1(`insert into user_addresses (user_id, street, zip, city_id, geo, geo_quality, is_default) values ($1, '100 W Broad St', '18201', 'hzl', st_setsrid(st_point($2::float8, $3::float8), 4326)::geography, 'numero', true) returning id`, [yo.id, LNG, LAT])).id;
    await db.query(`insert into user_homes (user_id, address_id, kind, tenure, is_default) values ($1, $2, 'casa', 'dueno', true)`, [yo.id, casa]);
    // Hogar: un negocio Pro con un servicio de presupuesto.
    const H = await negocio('Baños Prueba');
    await db.query(`update businesses set category_id = 'NEG-HOGAR', modules_on = '{svc,citas}', subcategory_ids = $2, service_radius_mi = 20, geo = st_setsrid(st_point($3::float8, $4::float8), 4326)::geography where id = $1`, [H.id, [SUB], LNG, LAT + 0.01]);
    const svc = (await q1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, sell, status, subcategory_id, is_free) values ($1, 'svc', '{"es":"Remodelar baño","en":"Bathroom remodel"}', 0, 'pres', 60, '{}', true, 'live', $2, true) returning id::text`, [H.id, SUB])).id;
    // Comida: una venta con fecha que cierra pronto (queda al frente de la fila), pasteles, semana y un camión de hoy.
    const F = await negocio('Fogón Prueba'), v = await X.venta(F.id, { 'Pernil de prueba': { cents: 1200 } }, { cierra: 900 });
    const enlace = (await q1(`select enlace from fogones where id = $1::bigint`, [v.v])).enlace;
    const P = await negocio('Dulce Prueba'), S = await negocio('Cocina Prueba');
    for (const k of [P, S]) await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["09:00","18:00"]]' from generate_series(0, 6) d on conflict do nothing`, [k.id]);
    { const r = await L('medida-panel').guardarPastel(P.id, P.du, null, { nombre: { es: 'Pastel de prueba', en: 'Test cake' }, desde: 4500, clase: 'comida_preparada', sabores: ['Vainilla'], rellenos: ['Fresa'], min: 10, max: 60, lead: 3, cap: 3, activo: true });
      if (!r.ok) throw new Error('pastel: ' + JSON.stringify(r)); }
    { const SP = L('semana-panel'), g = await SP.guardarPlan(S.id, S.du, { clase: 'comida_preparada', dias3: 3900, dias5: 6000, dias7: 7700, dow: 0, desde: 720, hasta: 960, corte: 1200, antes: 3, cupo: 25, noAcepta: 'sigue' });
      if (!g.ok) throw new Error('semana: ' + JSON.stringify(g));
      const sem = (await SP.semanaPanel(S.id)).semanas[0].id, plato = (n, coc) => ({ id: null, nombre: { es: n, en: n }, descr: { es: 'Con arroz', en: 'With rice' }, foto: null, alergenos: [], coc });
      for (const r of [await SP.guardarMenu(S.id, S.du, sem, [plato('Moro', 2), plato('Pollo', 2), plato('Sancocho', 1), plato('Bowl', 2)]), await SP.publicarMenu(S.id, S.du, sem)]) if (!r.ok) throw new Error('menú: ' + JSON.stringify(r)); }
    camion = await negocio('Camión Prueba');
    await db.query(`update businesses set subcategory_ids = '{NEG-FOOD-06}' where id = $1`, [camion.id]);
    await db.query(`insert into licenses (business_id, kind, title, city_id, status, checked_at, expires_on) values ($1, 'comida_movil', '{"es":"Permiso de comida móvil","en":"Mobile food permit"}', 'hzl', 'valid', now(), (now() at time zone 'America/New_York')::date + 300)`, [camion.id]);
    { const CP = L('camion-panel'), dia = (await q1(`select ((now() at time zone 'America/New_York')::date + 1)::text as d`)).d;
      const r = await CP.publicarParada(camion.id, camion.du, { lugar: 'Parque de prueba', lat: 40.9584, lng: -75.9746, dia, desde: '17:00', hasta: '20:00', cupo: 2, repite: false });
      if (!r.ok) throw new Error('parada: ' + JSON.stringify(r));
      parada = (await q1(`select max(id)::text as id from camion_paradas where business_id = $1`, [camion.id])).id;
      // Se corre a hoy, ya abierta: el reloj de la prueba no depende de la hora en que corra.
      await quieta(`update camion_paradas set desde = now() - interval '10 minutes', hasta = now() + interval '3 hours', dia = (now() at time zone 'America/New_York')::date where id = $1::bigint`, [parada]); }

    console.log('1 · Pedir presupuesto desde la pantalla nueva');
    const PRE = `/n/${H.id}/presupuestos?s=${svc}`;
    const m = await pagina(yo.estado, 390);
    await m.goto(B + PRE, { waitUntil: 'load' });
    // El botón de abajo dice lo primero que falta y, con todo puesto, «Mandar».
    const boton = m.locator('.pd-raiz button.lc-gde >> visible=true').first(); await boton.waitFor(); await hidratado(boton);
    const dice = async () => (await boton.innerText()).trim();
    ok(await boton.isDisabled() && (await dice()) === 'Cuenta qué necesitas', 'sin contar nada: dice lo que falta y el botón está apagado');
    const nota = m.getByLabel('Cuéntales qué necesitas', { exact: true }); await hidratado(nota); await nota.fill('Cambiar la bañera por una ducha y poner loza nueva.');
    await m.waitForFunction(() => ![...document.querySelectorAll('.pd-raiz button.lc-gde')].some((b) => b.textContent.trim() === 'Cuenta qué necesitas'));
    if ((await dice()) === 'Falta una foto') {
      ok(await boton.isDisabled(), 'sin la foto que pide el servicio sigue apagado');
      const foto = require('fs').readdirSync(ENT.RAIZ + '/apps/web/public/paginas').find((x) => x.startsWith('food-platos-pollo-asado'));
      await m.locator('input[type=file]').first().setInputFiles(ENT.RAIZ + '/apps/web/public/paginas/' + foto);
    }
    await m.waitForFunction(() => [...document.querySelectorAll('.pd-raiz button.lc-gde')].some((b) => /^Mandar/.test(b.textContent.trim()) && !b.disabled), null, { timeout: 30000 });
    ok(/^Mandar( a los (dos|tres))?$/.test(await dice()) && await m.locator('[data-falta]').count() === 0 && await boton.isEnabled(), 'con todo puesto no falta nada y el botón se enciende');
    await boton.dblclick(); await m.waitForURL(/\/pre\//, { timeout: 30000 }); await m.locator('.lf-raiz h1').first().waitFor();
    const num = new URL(m.url()).pathname.split('/').pop();
    const sols = (await db.query(`select number from service_requests where user_id = $1::uuid`, [yo.id])).rows;
    ok(sols.length === 1 && sols[0].number === num, `doble toque: una sola solicitud en la base (${sols.length})`);
    ok((await q1(`select count(*)::int as n from request_targets t join service_requests r on r.id = t.request_id where r.number = $1 and t.business_id = $2`, [num, H.id])).n === 1, 'y va al negocio elegido, una vez');
    await m.context().close();

    // El pedido de comida en marcha de quien mira, y el de otra persona.
    const pedido = async (u) => { const n = `T${X.RUN}${u.id.slice(0, 4)}`;
      await quieta(`insert into operations (number, kind, city_id, business_id, user_id, status, pay_mode, client_key, service_fee_cents, small_order_fee_cents, mode) values ($1, 'order', 'hzl', $2, $3::uuid, 'confirmed', 'local', gen_random_uuid(), 0, 0, 'pickup')`, [n, F.id, u.id]); return n; };
    const mio = await pedido(yo), ajeno = await pedido(otra);

    const RUTAS = [['/emergencia', null], ['/emergencia?r=auto', null], [PRE, null], [`/pre/${num}`, null], ['/camiones', `[data-camion="${camion.id}"]`], [`/venta/${enlace}`, null], ['/pastel/otras', null], ['/semana', null], [`/semana/${S.id}`, null]];
    const nombreDe = (r) => r.replace(H.id, '<negocio>').replace(S.id, '<cocina>').replace(enlace, '<enlace>').replace(num, '<num>').replace(svc, '<servicio>');
    const carga = async (p, ruta) => { const r = await p.goto(B + ruta, { waitUntil: 'load' }); return r ? r.status() : 0; };
    const lista = async (p) => { await carga(p, '/c/comida'); await p.locator('h1 >> visible=true').first().waitFor(); };
    const inicio = async (p) => { await carga(p, '/'); await p.locator('[data-pantalla="APP-HOME"], [data-screen-label]').first().waitFor(); };
    const semana = `a[href="/semana"], a[href="/semana/${S.id}"]`;

    console.log('2 · Apagado');
    await pone('cliente.limpio', false);
    { const p = await pagina(yo.estado, 390);
      for (const [r] of RUTAS) { const st = await carga(p, r);
        if (r === '/semana') { ok(st === 404, `apagado: /semana da 404 (${st})`); continue; }
        await p.waitForLoadState('networkidle'); await p.waitForFunction(() => document.body.innerText.trim().length > 40);
        ok(st === 200 && await p.locator('.lf-raiz').count() === 0, `apagado: ${nombreDe(r)} es la de siempre`); }
      await lista(p); ok(await p.locator('[data-fogones]').count() === 0 && await p.getByRole('link', { name: 'Comida por semana' }).count() === 0, 'apagado: la lista de Comida sin la fila de Fogones ni «Comida por semana»');
      await inicio(p); ok(await p.locator('[data-pedido-vivo]').count() === 0, 'apagado: Inicio sin «Tu pedido en marcha», aunque tiene uno vivo');
      await p.context().close(); }

    console.log('3 · Encendido');
    await pone('cliente.limpio', true);
    const mide = (p) => p.evaluate(() => { const v = (e) => { const c = e.getBoundingClientRect(); return c.width > 0 && c.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }, L = [...document.querySelectorAll('[data-lc] :is(button, a, [role=button], [role=link], [role=switch], [role=radio], [role=checkbox])')].filter(v);
      return { d: document.documentElement.scrollWidth - innerWidth, h1: [...document.querySelectorAll('h1')].filter(v).length, t: [...document.querySelectorAll('h1')].filter(v).length === 1 ? undefined : [...document.querySelectorAll('h1')].filter(v).map((h) => `${h.textContent} <${h.parentElement.className}> in ${h.closest('[data-screen-label]')?.dataset.screenLabel}`), mudos: L.filter((e) => !(e.getAttribute('aria-label') || e.textContent.trim() || e.getAttribute('title') || e.querySelector('img[alt]:not([alt=""])'))).map((e) => e.outerHTML.slice(0, 90)), ll: /\{\w+\}|\bundefined\b|\bNaN\b/.test(document.body.innerText) }; });
    await Promise.all([[390, 'es'], [390, 'en'], [820, 'es'], [1440, 'es']].map(async ([w, l]) => {
      const p = await pagina(yo.estado, w, l), sano = (x) => x.d <= 0 && x.h1 === 1 && !x.mudos.length && !x.ll;
      for (const [r, suyo] of RUTAS) {
        const st = await carga(p, r); await p.locator('.lf-raiz[data-lc] h1 >> visible=true').first().waitFor({ timeout: 20000 });
        if (suyo) await p.locator(suyo).first().waitFor({ state: 'attached' });
        const x = await mide(p); ok(st === 200 && sano(x), `${w} ${l} ${nombreDe(r)}: nueva, sin salirse de ancho, un título y todo con nombre (${JSON.stringify(x)})`);
      }
      await lista(p); const fila = p.locator('[data-fogones]'); await fila.waitFor();
      await fila.locator(`a[href="/venta/${enlace}"]`).waitFor({ state: 'attached' }); await p.locator(semana).first().waitFor({ state: 'attached' });
      const xl = await mide(p); ok(await p.locator(semana).count() > 0 && sano(xl), `${w} ${l} lista de Comida: la venta en la fila de Fogones y el acceso a la comida por semana (${JSON.stringify(xl)})`);
      await inicio(p); const vivo = p.locator('[data-pedido-vivo]'); await vivo.waitFor();
      const xi = await mide(p); ok(await vivo.count() === 1 && await vivo.getAttribute('data-pedido-vivo') === mio && !(await p.content()).includes(ajeno) && sano(xi), `${w} ${l} Inicio: su pedido en marcha y no el de otra persona (${JSON.stringify(xi)})`);
      await p.context().close();
    }));

    console.log('4 · El pedido en marcha se va cuando ya no está vivo');
    { const p = await pagina(otra.estado, 390); await inicio(p); const vivo = p.locator('[data-pedido-vivo]'); await vivo.waitFor();
      ok(await vivo.getAttribute('data-pedido-vivo') === ajeno && !(await p.content()).includes(mio), 'la otra persona ve el suyo y no el mío'); await p.context().close(); }
    await quieta(`update operations set stage = 'picked_up' where number = $1`, [mio]);
    { const p = await pagina(yo.estado, 390); await inicio(p); ok(await p.locator('[data-pedido-vivo]').count() === 0, 'recogido: ya no sale'); await p.context().close(); }
    { const p = await pagina(null, 390); await inicio(p); ok(await p.locator('[data-pedido-vivo]').count() === 0, 'sin sesión no sale ninguno'); await p.context().close(); }
    ok(!err.length, `sin errores en las páginas (${err.slice(0, 3).join(' | ') || 'ninguno'})`);
  } finally {
    await br.close();
    if (personas.length) await quieta(`update operations set status = 'cancelled' where kind = 'order' and user_id = any($1::uuid[])`, [personas]);
    if (parada) await quieta(`update camion_paradas set estado = 'cancelada' where id = $1::bigint`, [parada]);
    if (negocios.length) await db.query(`update businesses set status = 'suspended' where id = any($1)`, [negocios]);
    for (const f of antes) await db.query(`update feature_flags set enabled = $2, scope = $3, cities = $4 where key = $1`, [f.key, f.enabled, f.scope, f.cities]);
  }
});
