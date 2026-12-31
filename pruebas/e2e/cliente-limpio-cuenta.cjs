// 31 dic · La app nueva del cliente (cliente.limpio): Mi cuenta con todas sus páginas y /avisos.
//   1 · Apagado: ninguna pantalla nueva (sin .lf-raiz). 2 · Encendido, en 390 (ES y EN), 820 y 1440: cada página es la nueva, no se sale de ancho, tiene un solo título y ningún botón ni enlace sin nombre.
//   3 · Lo que se hace queda en la base: el nombre en Perfil, un vehículo (poner y quitar), un seguro (poner y quitar con su confirmación), un aviso (apagar y encender), «Marcar todo leído», un mensaje
//   en el chat y la dirección por defecto; y «?v=» y «?c=» abren el vehículo o la casa que se pide, nunca los de otra persona. Crea su persona, su negocio y sus datos, y los retira en finally; el interruptor vuelve a como estaba.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { entrarComo, telLibre } = require('../lib/negocio-nuevo.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const { execSync } = require('child_process');
const B = ENT.B, sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const hasta = async (q, quiere, m) => { let v; for (let i = 0; i < 150; i++) { v = sql(q); if (v === quiere) break; await new Promise((r) => setTimeout(r, 100)); } ok(v === quiere, `${m} (en la base: ${v})`); };
const RUN = Date.now().toString(36);

(async () => {
  const antes = sql(`select enabled from feature_flags where key = 'cliente.limpio'`);
  if (!antes) throw new Error('precondición: falta el interruptor cliente.limpio (migración 1471)');
  const br = await chromium.launch(), err = [];
  let estado = null, uid = null, du = null; const neg = `cl-cta-${RUN}`;
  const pagina = async (w, lang = 'es') => {
    const c = await br.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, locale: lang + '-US', ...(estado ? { storageState: estado } : {}), ...(w < 700 ? { isMobile: true, hasTouch: true } : {}) });
    await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]);
    const p = await c.newPage(); p.on('pageerror', (e) => err.push(`${w} ${p.url()} ${e.message}`)); return p;
  };
  const pone = (v) => sql(`update feature_flags set enabled = ${v} where key = 'cliente.limpio'`);
  const toca = async (l) => { const x = l.locator('visible=true').first(); await hidratado(x); await x.click(); };
  try {
    // Lo suyo: una persona, un negocio con dueño para escribirle, dos direcciones y dos avisos sin leer.
    const tel = telLibre(), e = await pagina(390); await entrarComo(e, tel, { nombre: 'Persona', apellido: 'Prueba' });
    estado = await e.context().storageState(); await e.context().close();
    uid = sql(`select id from users where phone = '+1${tel}'`);
    du = sql(`insert into users (phone, first_name, last_name, home_city_id, is_test) values ('+1${telLibre()}', 'Duena', 'Prueba', 'hzl', true) returning id`);
    sql(`insert into businesses (id, city_id, category_id, name, status, modules_on, owner_user_id) values ('${neg}', 'hzl', 'NEG-FOOD', 'Negocio Cuenta ${RUN}', 'active', '{menu}', '${du}');
      insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ('${neg}', '${du}', 'owner', 'Dora', '{all}', 'active')`);
    sql(`update compa_business_settings set enabled = false where business_id = '${neg}'`); // aquí escribe solo la persona: la respuesta de El Compa no puede pasar por la suya
    const dir = (calle, def) => sql(`insert into user_addresses (user_id, street, zip, city_id, is_default) values ('${uid}', '${calle}', '18201', 'hzl', ${def}) returning id`);
    const d1 = dir('12 W Broad St', true), d2 = dir('40 N Laurel St', false);
    const avisos = () => sql(`insert into notifications (user_id, city_id, tpl, title, body) values ('${uid}', 'hzl', 'ord_ok', 'Aviso de prueba uno', 'Cuerpo uno'), ('${uid}', 'hzl', 'ord_ok', 'Aviso de prueba dos', 'Cuerpo dos')`);
    avisos();

    const RUTAS = ['/cuenta', ...['pedidos', 'citas', 'pagos', 'guardados', 'resenas', 'empleos', 'cotizaciones', 'mensajes', `mensajes/${neg}`, 'seguros', 'vehiculos', 'casas', 'direcciones', 'direcciones/nueva', `direcciones/${d1}`,
      'turnos', 'vecinos', 'invitar', 'avisos', 'ajustes', 'ajustes/borrar', 'ajustes/ciudad', 'ajustes/privacidad', 'perfil', 'moderacion'].map((x) => '/cuenta/' + x), '/avisos'];
    const abre = async (p, ruta, nueva) => {
      const r = await p.goto(B + ruta, { waitUntil: 'load' });
      if (!r || r.status() >= 400 || !new URL(p.url()).pathname.startsWith(ruta.split('?')[0])) throw new Error(`ASSERT ${ruta}: no abrió (${r && r.status()}, quedó en ${p.url()})`);
      await p.locator(nueva ? '.lf-raiz[data-lc] h1 >> visible=true' : '[data-screen-label] >> visible=true').first().waitFor({ timeout: 20000 });
    };

    // 1 · Apagado
    pone(false);
    { const p = await pagina(390); for (const r of RUTAS) { await abre(p, r, false); ok(await p.locator('.lf-raiz').count() === 0, `apagado: ${r} es la de siempre`); } await p.context().close(); }

    // 2 · Encendido: lo que se hace, en el teléfono
    pone(true);
    const m = await pagina(390);
    await abre(m, '/cuenta/perfil', true);
    const nombre = m.getByLabel('Nombre', { exact: true }); await nombre.waitFor(); await hidratado(nombre); await nombre.fill('Renombrada');
    await toca(m.getByRole('button', { name: 'Guardar cambios', exact: true }));
    await hasta(`select first_name from users where id = '${uid}'`, 'Renombrada', 'Perfil: guardar el nombre');

    await abre(m, '/cuenta/vehiculos', true);
    await toca(m.getByRole('button', { name: 'Agregar vehículo', exact: true }));
    const hoja = m.getByRole('dialog', { name: 'Agregar vehículo' }); await hoja.waitFor();
    for (const t of ['Toyota', 'Corolla', '2016']) await toca(hoja.getByText(t, { exact: true }));
    await toca(hoja.getByRole('button', { name: 'Guardar vehículo', exact: true }));
    await hasta(`select count(*) from user_vehicles where user_id = '${uid}' and removed_at is null and make ilike 'toyota' and year = 2016`, '1', 'Vehículos: agregar');
    await hoja.waitFor({ state: 'detached' });
    await toca(m.locator('.lf-raiz').getByRole('button', { name: 'Más', exact: true }));
    const mas = m.getByRole('dialog', { name: 'Opciones' }); await mas.waitFor(); await toca(mas.getByRole('button', { name: 'Quitar vehículo', exact: true }));
    const conf = m.getByRole('dialog').filter({ hasText: '¿Quitar el' }); await conf.waitFor();
    await toca(conf.getByRole('button', { name: 'Quitar', exact: true }));
    await hasta(`select count(*) from user_vehicles where user_id = '${uid}' and removed_at is null`, '0', 'Vehículos: quitar');

    await abre(m, '/cuenta/seguros', true);
    await toca(m.locator('.lf-raiz').getByRole('button', { name: 'Agregar seguro', exact: true }));
    const hs = m.getByRole('dialog', { name: 'Agregar seguro' }); await hs.waitFor();
    await toca(hs.getByRole('button', { name: 'No tengo seguro', exact: true }));
    await toca(hs.getByRole('button', { name: 'Guardar seguro', exact: true }));
    await hasta(`select count(*) from user_insurances where user_id = '${uid}' and removed_at is null and kind = 'none'`, '1', 'Seguros: agregar');
    await toca(m.locator('.lf-raiz').getByRole('button', { name: 'Quitar', exact: true }));
    const cs = m.getByRole('dialog').filter({ hasText: '¿Quitar este seguro?' }); await cs.waitFor();
    ok(sql(`select count(*) from user_insurances where user_id = '${uid}' and removed_at is null`) === '1', 'Seguros: antes de confirmar sigue puesto');
    await toca(cs.getByRole('button', { name: 'Quitar', exact: true }));
    await hasta(`select count(*) from user_insurances where user_id = '${uid}' and removed_at is null`, '0', 'Seguros: quitar con su confirmación');

    await abre(m, '/cuenta/avisos', true);
    const sw = m.getByRole('switch', { name: 'Cómo va tu pedido', exact: true }); await sw.waitFor(); await hidratado(sw);
    const estaba = await sw.getAttribute('aria-checked') === 'true';
    await sw.click(); await hasta(`select notif_prefs->>'ord' from users where id = '${uid}'`, String(!estaba), `Avisos: ${estaba ? 'apagar' : 'encender'} uno`);
    await sw.click(); await hasta(`select notif_prefs->>'ord' from users where id = '${uid}'`, String(estaba), 'Avisos: y volverlo a como estaba');

    await abre(m, '/avisos', true);
    ok(sql(`select count(*) from notifications where user_id = '${uid}' and read_at is null`) !== '0', 'Notificaciones: hay sin leer antes de tocar');
    await toca(m.getByRole('button', { name: 'Marcar todo leído', exact: true }));
    await hasta(`select count(*) from notifications where user_id = '${uid}' and read_at is null`, '0', 'Notificaciones: marcar todo como leído');

    await abre(m, `/cuenta/mensajes/${neg}`, true);
    const caja = m.getByRole('textbox', { name: /^Escribe a / }); await caja.waitFor(); await hidratado(caja); await caja.fill(`Hola, prueba ${RUN}`);
    await toca(m.getByRole('button', { name: 'Enviar', exact: true }));
    await hasta(`select count(*) from chat_messages c join chat_threads t on t.id = c.thread_id where t.user_id = '${uid}' and t.business_id = '${neg}' and c.sender = 'user' and c.body = 'Hola, prueba ${RUN}'`, '1', 'Chat: el mensaje queda una vez');
    await m.locator('.cl-msj[data-yo]').filter({ hasText: `Hola, prueba ${RUN}` }).waitFor(); ok(true, 'Chat: y sale en la conversación');

    await abre(m, '/cuenta/direcciones', true);
    await toca(m.getByRole('button', { name: 'Usar primero', exact: true }));
    await hasta(`select string_agg(id::text, ',') from user_addresses where user_id = '${uid}' and is_default and removed_at is null`, d2, 'Direcciones: la otra queda por defecto');

    // 2b · «?v=» y «?c=» abren el vehículo o la casa que se pide; uno de otra persona, uno inventado o uno quitado no se ve: sale lo suyo.
    const carro = (de, modelo, def) => sql(`insert into user_vehicles (user_id, year, make, model, is_default) values ('${de}', 2015, 'honda', '${modelo}', ${def}) returning id`);
    const casa = (de, dir, def) => sql(`insert into user_homes (user_id, address_id, kind, tenure, is_default) values ('${de}', '${dir}', 'casa', 'dueno', ${def}) returning id`);
    const v1 = carro(uid, 'Civic', true), v2 = carro(uid, 'Odyssey', false), vA = carro(du, 'Ajeno', true);
    const dA = sql(`insert into user_addresses (user_id, street, zip, city_id, is_default) values ('${du}', '99 Calle Ajena', '18201', 'hzl', true) returning id`), c1 = casa(uid, d1, true), c2 = casa(uid, d2, false), cA = casa(du, dA, true);
    const elegido = async (id) => { await abre(m, `/cuenta/vehiculos${id ? `?v=${id}` : ''}`, true); return (await m.locator('.cl-autg [aria-pressed=true]').innerText()).replace(/\s+/g, ' '); };
    ok(/Odyssey/.test(await elegido(v2)), 'Vehículos: ?v= abre el que se pide'); ok(/Civic/.test(await elegido(v1)) && /Civic/.test(await elegido('')), 'Vehículos: ?v= el otro, y sin nada, el principal');
    for (const [id, q] of [[vA, 'de otra persona'], ['00000000-0000-4000-8000-000000000000', 'que no existe'], ["x'y", 'mal escrito']]) {
      ok(/Civic/.test(await elegido(encodeURIComponent(id))) && !/Ajeno/.test(await m.content()), `Vehículos: ?v= ${q} no se ve; sale el suyo`);
    }
    // Lo que se ve de una casa es su equipo: cada una tiene el suyo.
    const eq = (de, h, n) => sql(`insert into home_equipment (user_id, home_id, kind, name) values ('${de}', '${h}', 'otro', '${n}')`); eq(uid, c1, 'Equipo de la uno'); eq(uid, c2, 'Equipo de la dos'); eq(du, cA, 'Equipo ajeno');
    const veCasa = async (id) => { await abre(m, `/cuenta/casas${id ? `?c=${id}` : ''}`, true); await m.getByText(/^Equipo (de la|ajeno)/).first().waitFor(); return m.locator('.lf-raiz').innerText(); };
    { const a = await veCasa(c2); ok(/Equipo de la dos/.test(a) && !/Equipo de la uno/.test(a), 'Mi casa: ?c= abre la que se pide'); const b = await veCasa(''); ok(/Equipo de la uno/.test(b) && !/Equipo de la dos/.test(b), 'Mi casa: sin nada, la principal'); }
    for (const [id, q] of [[cA, 'de otra persona'], ['00000000-0000-4000-8000-000000000000', 'que no existe'], ["x'y", 'mal escrito']]) {
      const x = await veCasa(encodeURIComponent(id)); ok(/Equipo de la uno/.test(x) && !/Equipo ajeno|Calle Ajena/.test(await m.content()), `Mi casa: ?c= ${q} no se ve; sale la suya`);
    }
    sql(`update user_vehicles set removed_at = now(), is_default = false where id in ('${v1}', '${v2}')`); // el paso 3 pone el suyo
    await m.context().close();

    // 3 · Encendido: cada página en cada ancho, con algo guardado para que no salgan todas vacías.
    sql(`insert into user_vehicles (user_id, year, make, model, is_default) values ('${uid}', 2016, 'toyota', 'Corolla', true); insert into user_insurances (user_id, kind, is_default) values ('${uid}', 'none', true)`);
    avisos();
    await Promise.all([[390, 'es'], [390, 'en'], [820, 'es'], [1440, 'es']].map(async ([w, l]) => {
      const p = await pagina(w, l);
      for (const r of RUTAS) {
        await abre(p, r, true);
        const x = await p.evaluate(() => { const v = (e) => { const c = e.getBoundingClientRect(); return c.width > 0 && c.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }, L = [...document.querySelectorAll('[data-lc] :is(button, a, [role=button], [role=link], [role=switch])')].filter(v);
          return { d: document.documentElement.scrollWidth - innerWidth, h1: [...document.querySelectorAll('h1')].filter(v).length, mudos: L.filter((e) => !(e.getAttribute('aria-label') || e.textContent.trim() || e.getAttribute('title') || e.querySelector('img[alt]:not([alt=""])'))).map((e) => e.outerHTML.slice(0, 90)), ll: /\{\w+\}|\bundefined\b|\bNaN\b/.test(document.body.innerText) }; });
        ok(x.d <= 0 && x.h1 === 1 && !x.mudos.length && !x.ll, `${w} ${l} ${r.replace(RUN, '…')}: nueva, sin salirse de ancho, un título y todo con nombre (${JSON.stringify(x)})`);
      }
      await p.context().close();
    }));
    ok(!err.length, `sin errores en las páginas (${err.slice(0, 3).join(' | ') || 'ninguno'})`);
  } finally {
    pone(antes === 't');
    if (uid) sql(`update user_vehicles set removed_at = now(), is_default = false where user_id = '${uid}' and removed_at is null; update home_equipment set removed_at = now() where user_id = '${uid}' and removed_at is null; update user_homes set removed_at = now(), is_default = false where user_id = '${uid}' and removed_at is null; update user_insurances set removed_at = now(), is_default = false where user_id = '${uid}' and removed_at is null;
      update user_addresses set removed_at = now(), is_default = false where user_id = '${uid}' and removed_at is null; update notifications set read_at = now() where user_id = '${uid}' and read_at is null`);
    if (du) sql(`update user_vehicles set removed_at = now(), is_default = false where user_id = '${du}' and removed_at is null; update home_equipment set removed_at = now() where user_id = '${du}' and removed_at is null;
      update user_homes set removed_at = now(), is_default = false where user_id = '${du}' and removed_at is null; update user_addresses set removed_at = now(), is_default = false where user_id = '${du}' and removed_at is null`);
    sql(`update businesses set status = 'suspended' where id = '${neg}'`);
    await br.close();
  }
  console.log(`${n} comprobaciones`);
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
