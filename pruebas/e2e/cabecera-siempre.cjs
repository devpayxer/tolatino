// 1 ene (MT) · La cabecera de To'Latino (logo, idioma, campana, cuenta) se ve SIEMPRE en la app nueva del cliente, arriba y al bajar; lo que se pega arriba va debajo de ella
// (--cab, packages/ui/src/limpio/cliente.css). Recorre una pantalla de cada clase en el teléfono, sin muesca y con ella (59 px), y en la computadora. En cada una:
//   1 · la cabecera está entera y nada la tapa, arriba y al bajar.   2 · ninguna barra se pega detrás de ella, ni deja hueco: lo primero pegado a todo lo ancho empieza donde ella acaba.   3 · la página no se ensancha.
// Además: una hoja sí va encima, el visor de fotos la cubre, el campo enfocado no queda debajo; y con cliente.limpio apagado, nada de esto (Buscar sigue sin cabecera).
// Uso: node pruebas/e2e/cabecera-siempre.cjs   (MOTOR=webkit: el motor del iPhone, sin la pasada de la muesca; FOTOS=carpeta guarda capturas; SOLO=/n/,/pedido: solo las que empiezan así).
const ENT = require('../lib/entorno.cjs');
const PW = require('playwright'); const { execSync } = require('child_process');
const NN = require('../lib/negocio-nuevo.cjs'); const { hidratado } = require('../lib/hidratado.cjs');
const B = ENT.B, FL = 'cliente.limpio', MOTOR = process.env.MOTOR || 'chromium';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1 -q`, { input: q }).toString().trim();
let n = 0; const mal = [], ok = (c, m) => { if (c) { n++; } else { mal.push(m); console.log('  ✗', m); } };
const evento = sql(`select e.slug from events e join event_dates d on d.event_id = e.id where e.status = 'live' and d.starts_at > now() + interval '1 day' order by d.starts_at, e.slug limit 1`);
const vacante = sql(`select business_id || '/empleo/' || id from job_postings where status = 'live' order by id limit 1`), post = sql(`select min(id) from com_posts where status = 'live'`);
const licencia = sql(`select min(business_id) from licenses where status = 'valid'`);
const renta = sql(`select min(id) from items where business_id = 'renta-camionetas-hzl' and module = 'renta' and sell and status = 'live' and removed_at is null`);
// Quien más cosas tiene a la vez: un pedido, una cita y una reserva.
const uid = sql(`select user_id from operations where user_id is not null and number ~ '^(1[0-9]{3}|C-|R-)' group by 1 order by count(distinct left(number, 1)) desc, count(*) desc, user_id limit 1`);
const suyo = (re) => sql(`select number from operations where user_id = '${uid}' and number ~ '${re}' order by number limit 1`), tel = sql(`select phone from users where id = '${uid}'`).replace('+1', '');
// Comunidad pide la zona y los pasos de bienvenida antes de abrir: se le ponen mientras dura la prueba.
const zona = sql(`select coalesce(zone_id::text, 'null') from users where id = '${uid}'`);
const ped = suyo('^1[0-9]{3}$'), cita = suyo('^C-'), res = suyo('^R-');
const RUTAS = ['/', '/negocios', '/comunidad', '/eventos', '/cuenta', '/buscar', '/buscar?q=comida', '/c/comida', '/c/autos', '/mapa', '/camiones', '/avisos', '/recomendar', '/publica', '/soporte', '/soporte/compa', '/soporte/reportar', '/ayuda', '/votos', '/semana', '/terminos',
  '/emergencia?r=auto&b=gruas-el-primo', '/comunidad/hoy', '/comunidad/mensajes', '/comunidad/nuevo', '/comunidad/rango', '/comunidad/monedas', post && `/comunidad/p/${post}`, `/eventos/${evento}`, `/eventos/${evento}/boletos`, '/eventos/esta-noche', '/eventos/publicar',
  '/cuenta/ajustes', '/cuenta/ajustes/privacidad', '/cuenta/pedidos', '/cuenta/citas', '/cuenta/boletos', '/cuenta/mensajes', '/cuenta/mensajes/sabor-dominicano', '/cuenta/guardados', '/cuenta/direcciones', '/cuenta/pagos', '/cuenta/perfil', '/cuenta/vehiculos', '/cuenta/casas', '/cuenta/cotizaciones', '/cuenta/empleos',
  '/n/sabor-dominicano', '/n/sabor-dominicano/pagar', '/n/sabor-dominicano/resena', '/n/sabor-dominicano/reservar', '/n/fade-factory/cita?s=1015', '/n/gruas-el-primo', `/n/renta-camionetas-hzl/rentar?a=${renta}`, '/n/demo-hogar/presupuestos?s=305', '/n/pisos-martinez/preestimado?s=246', '/n/centro-medico-quisqueya/consulta?s=338', licencia && `/n/${licencia}/licencia`, `/n/${vacante}`, `/n/${vacante}/aplicar`,
  ped && `/pedido/${ped}`, cita && `/cita/${cita}`, res && `/reserva/${res}`].filter(Boolean);

// Lo que se mira dentro de la página.
const mira = () => {
  const cab = [...document.querySelectorAll('[data-cabecera-nueva]')].find((e) => e.getBoundingClientRect().height > 0); if (!cab) return { sin: true };
  const r = cab.getBoundingClientRect(), W = innerWidth, pie = Math.round(r.bottom), logo = cab.querySelector('.lc-logo').getBoundingClientRect();
  const tapan = [logo.left + 12, W / 2, W - 30].map((x) => document.elementFromPoint(x, logo.top + logo.height / 2)).filter((e) => e && !cab.contains(e) && !e.contains(cab)).map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}`);
  const capa = (e) => e.closest('[role=dialog],.lc-velo,.lc-visor,.lcf-visor,.lcr-visor,[data-cabecera-nueva],[data-encabezado-app]');
  const detras = [...document.querySelectorAll('body *')].filter((e) => { const s = getComputedStyle(e); if (s.position !== 'sticky' && s.position !== 'fixed') return false; if (s.visibility === 'hidden' || s.opacity === '0' || s.pointerEvents === 'none' || capa(e)) return false;
    const b = e.getBoundingClientRect(), t = parseFloat(s.top); return b.height > 0 && b.width > 1 && !Number.isNaN(t) && (s.position === 'fixed' ? b.top < pie - 1 && b.bottom > 0 : t < pie - 1 && s.bottom !== '0px'); }).map((e) => `${e.tagName}.${String(e.className).slice(0, 50)}@${Math.round(e.getBoundingClientRect().top)}`);
  /* Lo pegado a todo lo ancho que está quieto en su sitio justo ahora: el de más arriba tiene que empezar donde la cabecera acaba (la ficha medía la cabecera una sola vez y dejaba 64 px de hueco). */
  const pegados = [...document.querySelectorAll('body *')].filter((e) => { const s = getComputedStyle(e); if ((s.position !== 'sticky' && s.position !== 'fixed') || s.visibility === 'hidden' || s.opacity === '0' || capa(e)) return false;
    const b = e.getBoundingClientRect(), t = parseFloat(s.top); return b.height > 0 && b.height < innerHeight / 2 && b.width >= W * 0.9 && !Number.isNaN(t) && t >= pie - 1 && t <= pie + 140 && Math.abs(b.top - t) <= 1; }).map((e) => Math.round(e.getBoundingClientRect().top));
  return { hueco: pegados.length ? Math.min(...pegados) - pie : 0, top: Math.round(r.top), alto: Math.round(r.height), pie, tapan, detras: [...new Set(detras)], ancho: document.documentElement.scrollWidth - W, y: Math.round(scrollY) };
};
(async () => {
  const antes = sql(`select enabled || '|' || scope || '|' || cities::text from feature_flags where key = '${FL}'`).split('|'), pon = (v) => sql(`update feature_flags set enabled = ${v}, scope = 'all', cities = '{}' where key = '${FL}'`);
  const br = await PW[MOTOR].launch(), lista = process.env.SOLO ? RUTAS.filter((r) => process.env.SOLO.split(',').some((s) => r.startsWith(s))) : RUTAS;
  let perfil = false, corrida = false;
  // «Esta noche» necesita un evento de hoy que no haya terminado. Si no hay, el próximo se adelanta a hoy mientras dura la prueba; a última hora de la noche ya habría acabado, así que termina como pronto dentro de una hora.
  const HOY = `(now() at time zone 'America/New_York')::date`, VIVO = `city_id = 'hzl' and status = 'scheduled' and listable`, hoyHay = sql(`select exists (select 1 from event_dates where ${VIVO} and local_date = ${HOY} and ends_at > now() + interval '30 minutes' and starts_at > now() - interval '12 hours')`) === 't';
  const [fId, ini, fin, puerta, dia] = hoyHay ? [] : sql(`select id::text || '|' || starts_at || '|' || ends_at || '|' || doors_at || '|' || local_date from event_dates where ${VIVO} and local_date > ${HOY} and starts_at > now() and local_date = (starts_at at time zone 'America/New_York')::date and sales_extended_until is null order by starts_at limit 1`).split('|');
  if (!hoyHay && !fId) throw new Error('precondición: no hay ningún evento próximo que adelantar a hoy');
  const adelanta = () => fId && sql(`update event_dates set starts_at = starts_at - x.d, ends_at = greatest(ends_at - x.d, now() + interval '1 hour'), doors_at = doors_at - x.d, local_date = ${HOY} from (select (local_date - ${HOY}) * interval '1 day' as d from event_dates where id = ${fId}) x where id = ${fId}`), devuelve = () => sql(`update event_dates set starts_at = '${ini}', ends_at = '${fin}', doors_at = '${puerta}', local_date = '${dia}' where id = ${fId}`);
  try {
    if (zona === 'null') sql(`update users set zone_id = 'hzl-centro' where id = '${uid}'`);
    perfil = sql(`insert into community_profiles (user_id, adult, welcome_at, rules_ok_at) values ('${uid}', true, now(), now()) on conflict (user_id) do nothing returning 1`) === '1';
    const c0 = await br.newContext({ locale: 'es-US' }), p0 = await c0.newPage(); await NN.entrarComo(p0, tel); const estado = await c0.storageState(); await c0.close();
    const carro = JSON.stringify({ 'sabor-dominicano': { at: Date.now(), lines: [{ id: sql(`select min(id) from items where business_id = 'sabor-dominicano' and module = 'menu' and status = 'live'`), ch: {}, q: 2, nt: '', k: {} }] } });
    const tab = async (modo) => { const w = modo === 'pc' ? 1440 : 390, c = await br.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, locale: 'es-US', storageState: estado, deviceScaleFactor: process.env.FOTOS ? 2 : 1, ...(w < 700 && MOTOR !== 'firefox' ? { isMobile: true, hasTouch: true } : {}) });
      await c.addInitScript((x) => { try { localStorage.setItem('tl-carrito-v1', x); } catch { /* sin almacenamiento */ } }, carro); const p = await c.newPage();
      if (modo === 'muesca') await (await c.newCDPSession(p)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34 } }); return p; };
    adelanta(); corrida = !!fId; pon(true);
    const obra = async (modo, cola) => { const p = await tab(modo); for (let r; (r = cola.shift());) { const T = `${modo} ${r}`; try {
      await p.goto(B + r, { waitUntil: 'load' }); await p.locator('[data-encabezado-app]').waitFor({ state: 'attached', timeout: 15000 }); await p.waitForTimeout(500);
      if (new URL(p.url()).pathname !== new URL(r, B).pathname) console.log(`  · ${T} → ${p.url().replace(B, '')}`);
      for (const baja of r.startsWith("/n/") ? [0, 420, 900] : [0, 420]) { await p.evaluate((y) => scrollTo(0, y), baja); await p.waitForTimeout(250); const x = await p.evaluate(mira), C = `${T}${baja ? ' (abajo)' : ''}`;
        ok(!x.sin && x.top === 0 && x.alto >= 52, `${C}: la cabecera está arriba y entera (${JSON.stringify(x.sin ? 'no está' : [x.top, x.alto])})`); if (x.sin) continue;
        ok(!x.tapan.length, `${C}: nada tapa la cabecera (${x.tapan.join(' ')})`); ok(!x.detras.length, `${C}: nada se pega detrás de la cabecera, que acaba en ${x.pie} (${x.detras.join(' ')})`); ok(x.ancho <= 0, `${C}: la página no se ensancha (${x.ancho})`); ok(x.hueco <= 1, `${C}: lo pegado empieza donde la cabecera acaba (${x.pie}), sin hueco (${x.hueco} px)`);
        if (process.env.FOTOS) await p.screenshot({ path: `${process.env.FOTOS}/${modo}-${r.replace(/[^a-z0-9]+/gi, '_')}${baja ? '-abajo' : ''}.png` }); }
    } catch (e) { ok(false, `${T}: ${e.message.split('\n')[0]}`); } } await p.context().close(); };
    const modos = MOTOR === 'chromium' ? ['tel', 'muesca', 'pc'] : ['tel', 'pc'];
    await Promise.all(modos.map((m) => obra(m, [...lista])));
    if (!process.env.SOLO || process.env.SOLO === 'extra') {
      const p = await tab('tel');
      // Una hoja va encima; el visor de fotos cubre la cabecera; un campo enfocado no queda debajo.
      await p.goto(B + '/n/sabor-dominicano/fotos'); const foto = p.locator('.lcf-mosaico button').first(); await hidratado(foto); await foto.click(); await p.locator('.lcf-visor').waitFor(); await p.waitForTimeout(500); { const x = await p.evaluate(mira); ok(x.sin || x.tapan.length > 0, 'el visor de fotos sigue a pantalla completa'); }
      await p.goto(B + '/c/comida'); const fil = p.getByRole('button', { name: /^Filtros/ }).filter({ visible: true }).first(); await hidratado(fil); await fil.click(); const hoja = p.getByRole('dialog').filter({ visible: true }).first(); await hoja.waitFor(); await p.waitForTimeout(500);
      ok(await hoja.evaluate((h) => { const b = h.getBoundingClientRect(), e = document.elementFromPoint(b.left + b.width / 2, Math.max(4, b.top + 20)); return h.contains(e) || e === h; }), 'la hoja de filtros va por encima de la cabecera');
      // Teclado abierto (queda media pantalla): la cabecera sigue arriba y el cuadro de escribir se ve, sin taparse entre ellos.
      await p.goto(B + '/cuenta/mensajes/sabor-dominicano'); const caja = p.locator('textarea, input[type=text], input:not([type])').filter({ visible: true }).last(); await hidratado(caja); await p.setViewportSize({ width: 390, height: 430 }); await caja.focus(); await p.waitForTimeout(500);
      { const x = await p.evaluate(mira), v = await caja.evaluate((e) => { const b = e.getBoundingClientRect(), q = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return { arriba: b.top, abajo: b.bottom, alto: innerHeight, suyo: q === e || e.contains(q) || !!q?.contains(e) }; });
        ok(!x.sin && x.top === 0 && !x.tapan.length, 'teclado abierto: la cabecera sigue entera'); ok(v.arriba >= x.pie && v.abajo <= v.alto && v.suyo, `teclado abierto: se ve donde escribes (${JSON.stringify(v)})`); } await p.setViewportSize({ width: 390, height: 844 });
      // Salto a una sección del menú: su título queda debajo de todo lo pegado.
      await p.goto(B + '/n/sabor-dominicano?tab=menu'); await p.locator('[data-msec] h3').nth(2).waitFor({ state: 'attached' }); await p.waitForTimeout(800); const secs = p.locator('[data-msec]'), t3 = secs.nth(2).locator('h3').first(), nombre = (await t3.evaluate((e) => e.firstChild.textContent)).trim();
      const pest = p.getByRole('button', { name: nombre, exact: true }).or(p.getByRole('tab', { name: nombre, exact: true })).or(p.getByRole('link', { name: nombre, exact: true })).filter({ visible: true }).first(); await pest.click(); await p.waitForTimeout(1500);
      { const v = await t3.evaluate((e) => { const b = e.getBoundingClientRect(), q = document.elementFromPoint(b.left + 20, b.top + b.height / 2); return { arriba: Math.round(b.top), suyo: q === e || e.contains(q), y: scrollY }; }); ok(v.suyo && v.y > 0 && v.arriba < 500, `salto a «${nombre}»: el título se ve debajo de las barras (${JSON.stringify(v)})`); }
      // «Esta noche» con un evento: la historia empieza debajo de la cabecera y su botón de cerrar se puede tocar.
      for (const m of ['muesca', 'pc']) { const q = m === 'muesca' && MOTOR !== 'chromium' ? await tab('tel') : await tab(m); await q.goto(B + '/eventos/esta-noche'); const v = q.locator('.lc-noche .lc-vic'); await v.waitFor(); await q.waitForTimeout(500); const x = await q.evaluate(mira), b = await v.boundingBox(), W = q.viewportSize();
        ok(!x.sin && !x.tapan.length && b.y >= x.pie - 1 && b.y + b.height <= W.height + 1, `${m}: «Esta noche» va debajo de la cabecera (${JSON.stringify([x.pie, x.tapan, b])})`); if (process.env.FOTOS) await q.screenshot({ path: `${process.env.FOTOS}/${m}-noche.png` });
        ok(await q.locator('.lc-noche .lc-vix').evaluate((e) => { const c = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2)); }), `${m}: «Esta noche» se puede cerrar`); await q.context().close(); }
      // Apagado: Buscar y la página del negocio, como siempre.
      pon(false); await p.goto(B + '/buscar'); await p.waitForTimeout(600); ok(await p.locator('[data-cab-fija]').count() === 0 && !(await p.locator('[data-encabezado-app]').isVisible()), 'apagado: Buscar sigue a pantalla completa, sin cabecera');
      await p.goto(B + '/n/sabor-dominicano'); await p.waitForTimeout(600); ok(await p.locator('[data-cab-fija],[data-cabecera-nueva]').count() === 0, 'apagado: la página del negocio no lleva nada de la app nueva'); await p.context().close();
    }
  } finally { if (corrida) devuelve(); if (perfil) sql(`delete from community_profiles where user_id = '${uid}'`); if (zona === 'null') sql(`update users set zone_id = null where id = '${uid}'`); sql(`update feature_flags set enabled = ${antes[0]}, scope = '${antes[1]}', cities = '${antes[2]}' where key = '${FL}'`); await br.close(); }
  console.log(mal.length ? `\n✗ ${mal.length} fallas, ${n} bien` : `\n✓ cabecera-siempre: ${n} comprobaciones en ${lista.length} pantallas`); process.exit(mal.length ? 1 : 0);
})().catch((e) => { console.error('✗', e); process.exit(1); });
