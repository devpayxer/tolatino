// 20 dic · «Fuera de la zona» se avisa al ELEGIR el lugar del carro, no al enviar (app/_dir/LugarCarro.tsx con la prop «zona»; Visita.tsx y PreEstimado.tsx;
// la acción de solo lectura zonaCarro de visita/acciones.ts y preestimado/acciones.ts, que pasa por lib/lugar-auto.ts zonaLugar = lugarDe + la misma regla
// de zona). Como DoorDash y Uber Eats (la dirección fuera del área se marca al elegirla) y YourMechanic y Spiffy (la zona se mira en el primer paso).
//   d. La acción: pide mismo origen y sesión; dentro contesta exactamente { ok: true }; fuera, el mensaje de siempre sin punto ni dirección; la dirección
//      de OTRA persona contesta «no existe».
//   e. El envío sigue rechazando fuera de la zona (la guarda de siempre, por si el radio cambia entre elegir y enviar).
//   a. Una guardada fuera de la zona sale marcada y no se elige (teléfono y escritorio); si es la única, lo dice y ofrece escribir otra.
//   b. Una nueva fuera de la zona avisa en el paso 1, bajo la dirección, y «Continuar» no avanza (escritorio: el botón de enviar tampoco).
//   c. Una nueva dentro de la zona deja seguir y la cita se envía.
//   f. Lo mismo que (b) en el pre-estimado.
// Pensada para una base recién sembrada: crea sus clientes (teléfono 555 libre), sus vehículos, sus direcciones y dos puntos de prueba en geo_points (se
// quitan al final); el servicio «Cambio de aceite» y «Pastillas de freno» del taller de la semilla pasan a domicilio solo durante la prueba; las citas de la
// corrida quedan canceladas (nada se borra).
// Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=… node pruebas/e2e/zona-al-elegir.cjs [carpeta de capturas]
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const crypto = require('crypto'); const fs = require('fs'); const { execSync } = require('child_process');
const B = ENT.B, T = 'taller-hermanos-pena', FOTOS = process.argv[2] || '';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
let n = 0, fallas = 0; const ok = (x, m) => { n++; if (x) console.log('  ✓', m); else { fallas++; console.log('  ✗', m); } };
const telPropio = () => { for (let i = 0; i < 300; i++) { const t = '570555' + String(crypto.randomInt(10000)).padStart(4, '0'); if (!require('../lib/telefonos-fijos.cjs').esFijo(t) && sql(`select count(*) from users where phone = '+1${t}'`) === '0') return t; } throw new Error('no hay un teléfono 555 libre'); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar', { waitUntil: 'domcontentloaded', timeout: 180000 }); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const dir = (u, street, lat, lng) => sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality) values ('${u}', 'otra', '${street}', '18201', st_setsrid(st_point(${lng}, ${lat}), 4326)::geography, 'punto') returning id`).split('\n')[0];
const MANI = ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json';
const idDe = (nombre, archivo) => {
  const M = JSON.parse(fs.readFileSync(MANI, 'utf8')).node;
  const e = Object.entries(M).find(([, v]) => v.exportedName === nombre && (!archivo || Object.keys(v.workers || {}).some((k) => k.includes(archivo))));
  if (!e) throw new Error('acción sin id: ' + nombre); return e[0];
};
const leer = (t) => { const l = String(t).split('\n').find((x) => /^1:/.test(x)); try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; } };
const accion = async (p, id, args) => leer((await p.evaluate(async ([id, args]) => { const x = await fetch(location.pathname + location.search, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) }); return x.text(); }, [id, args])));
const VISTAS = [{ k: 'telefono', w: 390, h: 844, mobile: true }, { k: 'escritorio', w: 1440, h: 900, mobile: false }];

(async () => {
  const item = sql(`select id from items where business_id = '${T}' and name->>'es' = 'Cambio de aceite' and removed_at is null order by id limit 1`);
  const itemPre = sql(`select id from items where business_id = '${T}' and name->>'es' = 'Pastillas de freno' and removed_at is null order by id limit 1`);
  const attrs = (id) => sql(`select coalesce(svc_attrs::text, 'null') from items where id = ${id}`);
  const attrs0 = attrs(item), attrsP0 = attrs(itemPre);
  const nombre = sql(`select name from businesses where id = '${T}'`);
  const [bLat, bLng] = sql(`select st_y(geo::geometry) || '|' || st_x(geo::geometry) from businesses where id = '${T}'`).split('|').map(Number);
  const marca = crypto.randomBytes(3).toString('hex');
  const cerca = { calle: `4343 Cerca ${marca} St`, num: '4343', lat: bLat + 0.012, lng: bLng }, lejos = { calle: `4747 Lejos ${marca} St`, num: '4747', lat: bLat + 0.6, lng: bLng };
  const optsDe = (id) => Array.from({ length: Number(sql(`select jsonb_array_length(coalesce(svc_opts, '[]'::jsonb)) from items where id = ${id}`)) }, (_, k) => `${k}-0`).join(',');
  const usuarios = [];
  let restaurado = false;
  const restaurar = () => {
    if (restaurado) return; restaurado = true;
    try {
      sql(`update items set svc_attrs = '${attrs0.replace(/'/g, "''")}'::jsonb where id = ${item}`);
      sql(`update items set svc_attrs = '${attrsP0.replace(/'/g, "''")}'::jsonb where id = ${itemPre}`);
      sql(`delete from geo_points where source = 'prueba-zona-${marca}'`);
      for (const u of usuarios) {
        sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${u}' and status in ('pending', 'confirmed')`);
        sql(`update service_requests set status = 'cancelled' where user_id = '${u}' and status in ('sent', 'answered')`);
        sql(`update user_vehicles set removed_at = now() where user_id = '${u}' and removed_at is null`);
        sql(`update user_addresses set removed_at = now() where user_id = '${u}' and removed_at is null`);
      }
    } catch (e) { console.log('  ! no se pudo restaurar todo:', e.message); }
  };
  process.on('exit', restaurar);
  for (const sg of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sg, () => process.exit(130));
  const nuevo = (apellido) => {
    const tel = telPropio();
    const u = sql(`insert into users (phone, first_name, last_name) values ('+1${tel}', 'Prueba', '${apellido}') returning id`).split('\n')[0]; usuarios.push(u);
    sql(`insert into user_vehicles (user_id, year, make, model, veh_type, size, is_default) values ('${u}', 2018, 'honda', 'Civic', 's', 's', true)`);
    return { tel, u };
  };
  const br = await chromium.launch();
  try {
    sql(`update items set svc_attrs = coalesce(svc_attrs, '{}'::jsonb) || '{"w":"dom"}'::jsonb where id in (${item}, ${itemPre})`);
    for (const x of [cerca, lejos]) {
      const norm = sql(`select calle from dir_partes('${x.calle}')`);
      sql(`insert into geo_points (num, num_i, street, norm, state, zip, place, source, geom) values ('${x.num}', ${x.num}, '${x.calle.replace(/^\d+ /, '')}', '${norm}', 'PA', '18201', 'Hazleton', 'prueba-zona-${marca}', st_setsrid(st_point(${x.lng}, ${x.lat}), 4326))`);
    }

    // d + e · El servidor.
    console.log('Zona al elegir · la acción de solo lectura y la guarda del envío');
    {
      const A = nuevo('ZonaSrv'), O = nuevo('ZonaOtra');
      const dentro = dir(A.u, `12 Dentro ${marca} St`, bLat + 0.01, bLng), fuera = dir(A.u, `9 Fuera ${marca} St`, bLat + 0.6, bLng), ajena = dir(O.u, `5 Ajena ${marca} St`, bLat + 0.01, bLng);
      const ctx = await br.newContext(); const p = await ctx.newPage();
      await p.goto(B + `/n/${T}/preestimado?s=${itemPre}`, { waitUntil: 'domcontentloaded', timeout: 180000 }); // compila su acción (servidor de desarrollo)
      await p.goto(B + `/n/${T}/visita?s=${item}&o=${optsDe(item)}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      const Z = idDe('zonaCarro', 'visita/page'), ZP = idDe('zonaCarro', 'preestimado/page'), PEDIR = idDe('pedirVisita', 'visita/page'), HORAS = idDe('horasDeVisita', 'visita/page');
      const r0 = await accion(p, Z, [T, { dir: dentro }]);
      ok(r0 && r0.ok === false && /Entra/.test(r0.msg.es), `sin sesión no contesta la zona (${r0 && r0.msg && r0.msg.es})`);
      await entrar(p, A.tel);
      await p.goto(B + `/n/${T}/visita?s=${item}&o=${optsDe(item)}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      const r1 = await accion(p, Z, [T, { dir: dentro }]);
      ok(r1 && JSON.stringify(r1) === '{"ok":true}', `una guardada dentro contesta solo { ok: true } (${JSON.stringify(r1)})`);
      const r2 = await accion(p, Z, [T, { dir: fuera }]), t2 = JSON.stringify(r2 || {});
      ok(r2 && r2.ok === false && r2.fuera === true && r2.msg.es === `Queda fuera de la zona de ${nombre}.`, `una guardada fuera contesta el mensaje de siempre (${r2 && r2.msg && r2.msg.es})`);
      ok(!/lat|lng|Fuera |18201|texto|lugar/i.test(t2.replace(r2.msg.es, '').replace(r2.msg.en, '')), `y no devuelve el punto ni la dirección (${t2})`);
      const r3 = await accion(p, ZP, [T, { street: lejos.calle, zip: '18201', pin: null }]);
      ok(r3 && r3.ok === false && r3.fuera === true && !/lat|lng/.test(JSON.stringify(r3)), `una nueva fuera (pre-estimado) contesta «fuera» sin punto (${r3 && r3.msg && r3.msg.es})`);
      const r3b = await accion(p, Z, [T, { street: cerca.calle, zip: '18201', pin: null }]);
      ok(r3b && JSON.stringify(r3b) === '{"ok":true}', `una nueva dentro contesta solo { ok: true } (${JSON.stringify(r3b)})`);
      const r4 = await accion(p, Z, [T, { dir: ajena }]);
      ok(r4 && r4.ok === false && /no existe/.test(r4.msg.es) && r4.fuera === false, `la dirección de OTRA persona contesta «no existe» (${r4 && r4.msg && r4.msg.es})`);
      const r5 = await accion(p, Z, [T, { dir: 'no-es-un-id' }]);
      ok(r5 && r5.ok === false && /no existe/.test(r5.msg.es), 'un id que no es de una dirección contesta «no existe»');
      // Solo de un negocio público: de uno que no se ve (o que no existe) no se dice nada, ni su nombre; las dos respuestas son idénticas.
      let rOculto, rNada;
      sql(`update businesses set status = 'hidden' where id = '${T}'`);
      try { rOculto = await accion(p, Z, [T, { dir: fuera }]); rNada = await accion(p, Z, ['negocio-que-no-existe-zz', { dir: fuera }]); }
      finally { sql(`update businesses set status = 'active' where id = '${T}'`); }
      ok(rOculto && rOculto.ok === false && rOculto.fuera === false && rOculto.msg.es === 'Ese negocio no existe.' && !JSON.stringify(rOculto).includes(nombre), `de un negocio que no es público no contesta la zona ni su nombre (${rOculto && rOculto.msg && rOculto.msg.es})`);
      ok(JSON.stringify(rOculto) === JSON.stringify(rNada), 'y contesta lo mismo que para un negocio que no existe');
      // Mismo origen: con la sesión de la persona pero desde otro origen, no contesta.
      const x = await ctx.request.post(B + `/n/${T}/visita?s=${item}`, { headers: { 'Next-Action': Z, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component', Origin: 'https://otro.example' }, data: JSON.stringify([T, { dir: dentro }]) });
      const r6 = leer(await x.text());
      ok(!r6 || (r6.ok === false && /Recarga/.test(r6.msg.es)), `desde otro origen no contesta la zona (${x.status()} ${r6 && r6.msg && r6.msg.es})`);
      // e · El envío sigue rechazando fuera de la zona.
      const opts = Object.fromEntries(optsDe(item).split(',').filter(Boolean).map((s) => s.split('-')).map(([a, b]) => [a, Number(b)]));
      const q = { svc: item, opts, adds: [], z: null, w: null };
      let h = null; for (let i = 1; i < 14 && !h; i++) { const H = await accion(p, HORAS, [T, q, i, null]); const s = H && H.sl && H.sl.find((y) => y.free); if (s) h = { i, m: s.m }; }
      const r7 = h && await accion(p, PEDIR, [T, { ...q, i: h.i, m: h.m, clave: crypto.randomUUID(), sms: false, lugar: { dir: fuera } }]);
      ok(r7 && r7.ok === false && /fuera de la zona/.test(r7.msg.es) && sql(`select count(*) from operations where user_id = '${A.u}'`) === '0', `el envío sigue rechazando fuera de la zona (${r7 && r7.msg && r7.msg.es})`);
      // Seguridad · S-36 · El tope por persona (30 cada 10 min) y por conexión (120), en la visita y en el pre-estimado juntos; no dice nada de la zona.
      const TOPE = /Probaste muchos lugares/, rt = []; for (let i = 0; i < 31 && !TOPE.test(rt.at(-1)?.msg?.es ?? ''); i++) rt.push(await accion(p, i % 2 ? ZP : Z, [T, { dir: fuera }]));
      const ru = rt.at(-1);
      ok(rt.length > 15 && ru && ru.ok === false && ru.fuera === false && TOPE.test(ru.msg.es), `al llegar al tope por persona contesta que espere, sin decir la zona (${rt.length} más; ${ru && ru.msg && ru.msg.es})`);
      const ctx2 = await br.newContext(); const p2 = await ctx2.newPage(); await entrar(p2, O.tel);
      await p2.goto(B + `/n/${T}/visita?s=${item}&o=${optsDe(item)}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      ok((await accion(p2, Z, [T, { dir: ajena }]))?.ok === true, 'otra persona sigue pudiendo comprobar su dirección');
      const antes = sql(`select coalesce(max(n), 0) from rate_counters where scope = 'zona_ip' and window_start > now() - interval '10 minutes'`);
      sql(`update rate_counters set n = 120 where scope = 'zona_ip' and window_start > now() - interval '10 minutes'`);
      try { const rc = await accion(p2, Z, [T, { dir: ajena }]); ok(rc && rc.ok === false && TOPE.test(rc.msg.es), `y el tope por conexión vale para cualquiera (${rc && rc.msg && rc.msg.es})`); }
      finally { sql(`update rate_counters set n = ${Number(antes) || 0} where scope = 'zona_ip' and window_start > now() - interval '10 minutes'`); }
      await ctx2.close();
      await ctx.close();
    }

    for (const V of VISTAS) {
      console.log(`\nZona al elegir · la pantalla · ${V.k} (${V.w})`);
      const A = nuevo('ZonaUi');
      const fuera = dir(A.u, `9 Fuera ${marca} St`, bLat + 0.6, bLng);
      const ctx = await br.newContext({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: 2, isMobile: V.mobile, hasTouch: V.mobile });
      const p = await ctx.newPage(); const errores = [];
      p.on('pageerror', (e) => errores.push('pageerror: ' + e.message));
      p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|tiles?\.|favicon|stripe/i.test(m.text())) errores.push(m.text()); });
      await p.route('**/api/direcciones', (r) => {
        const b = r.request().postDataJSON() ?? {}; if ('inversa' in b) return r.fallback();
        const q = String(b.q ?? '').toLowerCase(), x = q.includes('lejos') ? lejos : cerca;
        r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, ms: 1, items: [{ linea: x.calle, sub: 'Hazleton, PA 18201', calle: x.calle, numero: x.num, zip: '18201', lugar: 'Hazleton', estado: 'PA', lat: x.lat, lng: x.lng, calidad: 'punto' }] }) });
      });
      const foto = async (nombre) => {
        if (!FOTOS) return; fs.mkdirSync(FOTOS, { recursive: true });
        await p.evaluate(() => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); document.querySelectorAll('nextjs-portal').forEach((e) => e.remove()); });
        await p.waitForTimeout(300); await p.screenshot({ path: `${FOTOS}/${nombre}.png` });
      };
      const bloque = () => p.locator('[data-pieza="lugar-carro"]:visible').first();
      const enBloque = (sel) => bloque().locator(sel);
      const elige = async (l, veces = 25) => { for (let i = 0; i < veces; i++) { await l.click({ timeout: 3000 }).catch(() => undefined); if (await l.getAttribute('aria-checked') === 'true') return true; await p.waitForTimeout(400); } return false; };
      const abrir = async (ruta) => { await p.goto(B + ruta, { waitUntil: 'domcontentloaded', timeout: 180000 }); await bloque().waitFor({ timeout: 90000 }); };
      const continuar = () => p.getByRole('button', { name: 'Continuar' }).filter({ visible: true }).first();
      const mandar = () => p.getByRole('button', { name: /Confirmar cita|Enviar solicitud/ }).filter({ visible: true }).first();
      const escribir = async (x) => {
        const cb = enBloque('input[role=combobox]');
        for (let i = 0; i < 3 && !(await cb.isVisible()); i++) { await elige(enBloque('[data-lugar="otra"]')); await p.waitForTimeout(500); }
        if (!(await cb.isVisible())) await p.screenshot({ path: `${ENT.S}/cap/zona-sin-campo-${V.k}.png`, fullPage: true }); await cb.fill(x.calle.split(' ').slice(0, 2).join(' '));
        const op = p.locator('[role=option]:visible').first(); await op.waitFor({ timeout: 30000 }); await op.click();
      };
      await entrar(p, A.tel);

      // a · La guardada fuera de la zona: marcada, sin elegir; es la única: lo dice y ofrece escribir otra.
      await abrir(`/n/${T}/visita?s=${item}&o=${optsDe(item)}`);
      const fila = enBloque(`[data-lugar="${fuera}"]`);
      await enBloque(`[data-fuera-zona="${fuera}"]`).waitFor({ timeout: 30000 }).catch(() => undefined);
      ok(await enBloque(`[data-fuera-zona="${fuera}"]`).isVisible() && (await enBloque(`[data-fuera-zona="${fuera}"]`).innerText()).includes(`Fuera de la zona de ${nombre}`), 'la guardada fuera de la zona sale marcada «Fuera de la zona de …»');
      ok(await fila.isDisabled() && !(await elige(fila, 2)), 'y no se puede elegir');
      ok(await enBloque('[data-ninguna-zona]').isVisible() && await enBloque('[data-ninguna-zona] button').isVisible(), 'es la única: lo dice y ofrece escribir otra');
      await bloque().scrollIntoViewIfNeeded();
      if (V.mobile) await foto('guardada-fuera-telefono');

      // b · Una nueva fuera de la zona: avisa en el paso 1 y no deja seguir.
      await enBloque('[data-ninguna-zona] button').click();
      await escribir(lejos);
      const aviso = bloque().getByRole('alert').filter({ hasText: `fuera de la zona de ${nombre}` });
      await aviso.waitFor({ timeout: 30000 }).catch(() => undefined);
      ok(await aviso.isVisible(), 'una nueva fuera de la zona avisa en el paso 1, bajo la dirección');
      const falta = p.getByText(new RegExp(`Esa dirección queda fuera de la zona de ${nombre}`, 'i')).filter({ visible: true });
      ok(await falta.count() > 0, 'la línea de lo que falta dice por qué');
      if (V.mobile) {
        ok(await continuar().isDisabled(), '«Continuar» no avanza');
        await continuar().click({ force: true }).catch(() => undefined);
        ok(await bloque().isVisible(), 'y sigue en el paso 1');
      } else ok(await mandar().isDisabled(), 'el botón de enviar no se enciende');
      await bloque().scrollIntoViewIfNeeded();
      await foto(`nueva-fuera-${V.k}`);

      // c · Una nueva dentro de la zona: deja seguir y la cita se envía. Antes, sin señal: la comprobación no llega, lo dice y «Reintentar» la repite.
      await enBloque('input[role=combobox]').fill('');
      await escribir(cerca); await p.context().setOffline(true); // la comprobación espera 450 ms tras elegir: se corta la señal antes
      const reint = enBloque('[data-zona-reintentar]');
      await reint.waitFor({ timeout: 30000 }).catch(() => undefined);
      ok(await reint.isVisible() && await bloque().getByRole('alert').filter({ hasText: 'No se pudo comprobar la zona' }).count() === 1, 'sin señal: dice que no pudo comprobar la zona y ofrece «Reintentar»');
      await p.context().setOffline(false);
      await reint.click();
      const dentroL = enBloque('[data-zona="ok"]');
      await dentroL.waitFor({ timeout: 30000 }).catch(() => undefined);
      ok(await dentroL.isVisible() && await bloque().getByRole('alert').count() === 0, 'una nueva dentro de la zona lo dice y el aviso se va');
      await bloque().scrollIntoViewIfNeeded();
      if (V.mobile) await foto('nueva-dentro-telefono');
      if (V.mobile) { ok(!(await continuar().isDisabled()), '«Continuar» se enciende'); await continuar().click(); }
      const slot = p.locator('[role=radio][aria-label]:visible:not([aria-disabled=true])', { hasText: /^\d{1,2} (AM|PM)\s*–\s*\d{1,2} (AM|PM)$/ }).first();
      await slot.waitFor({ timeout: 60000 }); await elige(slot);
      if (V.mobile) await continuar().click();
      await mandar().click();
      await p.waitForURL(/\/cita\/C-/, { timeout: 120000 }).catch(() => undefined);
      const C = (/\/cita\/(C-\d+)/.exec(p.url()) || [])[1];
      ok(!!C && (sql(`select address_text from operations where number = '${C}'`) || '').includes(cerca.calle), `dentro de la zona, la cita se envía con esa dirección (${C || p.url()})`);

      // f · El pre-estimado: una nueva fuera de la zona avisa al elegirla y no deja enviar.
      await abrir(`/n/${T}/preestimado?s=${itemPre}`);
      await escribir(lejos);
      const avisoP = bloque().getByRole('alert').filter({ hasText: `fuera de la zona de ${nombre}` });
      await avisoP.waitFor({ timeout: 30000 }).catch(() => undefined);
      ok(await avisoP.isVisible() && await p.getByText(new RegExp(`Esa dirección queda fuera de la zona de ${nombre}`, 'i')).filter({ visible: true }).count() > 0, 'pre-estimado: una nueva fuera de la zona avisa al elegirla y dice por qué');
      ok(await p.getByRole('button', { name: /Enviar para pre-estimado/ }).filter({ visible: true }).first().isDisabled(), 'pre-estimado: no deja enviar');
      ok(errores.length === 0, `sin errores de consola propios${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`);
      await ctx.close();
    }
  } catch (e) { fallas++; console.log('  ✗ excepción:', (e && e.stack) || e); }
  restaurar();
  await br.close();
  console.log(`\n${fallas ? '✗' : '✓'} zona-al-elegir: ${n - fallas}/${n}`);
  process.exit(fallas ? 1 : 0);
})();
