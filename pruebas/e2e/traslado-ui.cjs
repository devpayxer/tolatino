// 21 dic (C-2b, segunda parte · pantallas del traslado de vehículos, plan auto-c2b.md piezas 6 y 7 y cambios 9 y 13) · La PANTALLA real, en teléfono (iphone-15, 390)
// y escritorio (1280), a deviceScaleFactor 2. Comparado con uShip y Montway (dos lugares, fecha, si rueda, precio cerrado o rango, dirección exacta solo al
// confirmar). El servidor (lib/solicitudes.ts, lugar-auto.ts, visitas.ts con pruebas/lib/servidor-c2b2.cjs) hace responder a los transportistas y crea la cita.
//   1. El formulario: Recoger y Entregar («dónde está tu carro» de C-1), fecha, «¿Enciende?», «¿Rueda?», el aviso de no escribir direcciones en la nota, la
//      lista de transportistas (vacía hasta elegir el origen; luego con las millas hasta él) y el botón que dice qué falta.
//   2. Se manda a dos; la solicitud dice «A 2 transportistas».
//   3. Panel (el de la ficha): zona aproximada de origen y destino, millas, recorrido, fecha, si enciende y rueda; nunca la dirección.
//   4. La persona ve la comparación con las millas del recorrido, sus dos lugares, la fecha y «¿Rueda?».
//   5. Reservar con el traslado: la pantalla muestra los dos lugares SIN editar (ni selector de lugar) y la cita sale con ellos aunque llegue otro lugar.
//   6. Panel con la cita confirmada: recoger y entregar exactos y el recorrido.
// Crea sus datos y los deja como estaban (negocios, horarios, servicios retirados, solicitudes y citas canceladas, configuración).
// Uso: PRUEBAS_URL=http://localhost:3140 PRUEBAS_DB_CONT=tlc2-db node pruebas/e2e/traslado-ui.cjs [carpeta de capturas]
const path = require('path'), fs = require('fs');
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const { detalleOPagina } = require('../lib/detalle.cjs');
const servidor = require('../lib/servidor-c2b2.cjs');

const B = ENT.B, FOTOS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || '';
const FICHA = 'taller-hermanos-pena', A = 'lube-express-hazleton', DUENO = '5705550211';
const VISTAS = [{ k: 'telefono', w: 390, h: 844, mobile: true }, { k: 'escritorio', w: 1280, h: 900, mobile: false }];
const HZ = { lat: 40.9584, lng: -75.9746 }, AL = { lat: 40.6023, lng: -75.4714 };
const pt = (p) => `st_setsrid(st_point(${p.lng}, ${p.lat}), 4326)::geography`;
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);
const UUID = () => require('crypto').randomUUID();
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return r.json().catch(() => ({})); }, [u, b]);
const entrar = async (p, t) => { await p.goto(B + '/entrar', { timeout: 180000 }); sql(`delete from otp_codes where phone = '+1${t}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: t }); await api(p, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); };
const J = (x) => JSON.stringify(x).replace(/'/g, "''");

(async () => {
  const SV = await servidor();
  const { S, V } = SV;
  const COL = (q) => JSON.parse(sql(q) || 'null');
  const NEGS = [FICHA, A];
  const snap = COL(`select coalesce(jsonb_agg(jsonb_build_object('id', id, 'status', status, 'city', city_id, 'off', modules_off, 'on', modules_on, 'attrs', category_attrs, 'geo', st_asewkt(geo::geometry), 'rad', service_radius_mi, 'tc', temp_closed_until, 'co', closed_on)), '[]') from businesses where id = any(array['${NEGS.join("','")}'])`);
  const horas = COL(`select coalesce(jsonb_agg(jsonb_build_object('b', business_id, 'd', weekday, 'o', open, 'r', ranges)), '[]') from business_hours where business_id = any(array['${NEGS.join("','")}']) and module = ''`);
  const planes = COL(`select coalesce(jsonb_agg(jsonb_build_object('id', business_id, 'plan', plan)), '[]') from business_stats_cache where business_id = any(array['${NEGS.join("','")}'])`);
  const cfg0 = COL(`select coalesce(jsonb_agg(jsonb_build_object('key', key, 'value', value)), '[]') from platform_config where key in ('sol_pq_auto', 'sol_pq_n', 'sol_pq_abiertas', 'sol_pq_dia', 'sol_pq_max_neg')`);
  const pol0 = COL(`select coalesce(jsonb_agg(to_jsonb(p)), '[]') from booking_policies p where business_id = '${FICHA}'`);
  const hechos = { users: [], items: [], miembros: [], ops: [] };
  let limpio = false;
  const limpiar = () => {
    if (limpio) return; limpio = true;
    try {
      for (const u of hechos.users) sql(`update service_requests set status = 'cancelled', created_at = created_at - interval '2 days', updated_at = updated_at - interval '2 days', form = form - 'clave' where user_id = '${u}';
        update request_targets set status = 'closed' where request_id in (select id from service_requests where user_id = '${u}') and status in ('sent', 'answered', 'rng', 'see');
        update user_vehicles set removed_at = now() where user_id = '${u}' and removed_at is null; update user_addresses set removed_at = now() where user_id = '${u}' and removed_at is null;
        update sessions set signed_out_at = now() where user_id = '${u}' and signed_out_at is null;`);
      for (const o of hechos.ops) sql(`update operations set status = 'cancelled' where id = ${o}`);
      if (hechos.items.length) sql(`update items set sell = false, removed_at = now() where id in (${hechos.items.join(',')})`);
      if (hechos.miembros.length) sql(`update business_members set status = 'removed' where id in ('${hechos.miembros.join("','")}')`);
      sql(`delete from business_hours where business_id = any(array['${NEGS.join("','")}']) and module = ''`);
      for (const h of horas) sql(`insert into business_hours (business_id, module, weekday, open, ranges) values ('${h.b}', '', ${h.d}, ${h.o}, '${J(h.r)}'::jsonb)`);
      for (const b of snap) sql(`update businesses set status = '${b.status}', city_id = '${b.city}', modules_off = ${b.off ? `'${J(b.off)}'::jsonb` : 'null'}, modules_on = '{${(b.on ?? []).join(',')}}', category_attrs = ${b.attrs ? `'${J(b.attrs)}'::jsonb` : 'null'},
        geo = ${b.geo ? `'${b.geo}'::geography` : 'null'}, service_radius_mi = ${b.rad ?? 'null'}, temp_closed_until = ${b.tc ? `'${b.tc}'` : 'null'}, closed_on = ${b.co ? `'${b.co}'` : 'null'} where id = '${b.id}'`);
      for (const id of NEGS) { const p = planes.find((x) => x.id === id); sql(p ? `update business_stats_cache set plan = '${p.plan}' where business_id = '${id}'` : `delete from business_stats_cache where business_id = '${id}'`); }
      sql(`delete from platform_config where key in ('sol_pq_auto', 'sol_pq_n', 'sol_pq_abiertas', 'sol_pq_dia', 'sol_pq_max_neg')`);
      for (const c of cfg0) sql(`insert into platform_config (key, value) values ('${c.key}', '${J(c.value)}'::jsonb)`);
      if (!pol0.length) sql(`delete from booking_policies where business_id = '${FICHA}'`);
    } catch (e) { console.log('  ! no se pudo restaurar todo:', e.message); }
  };
  process.on('exit', limpiar);

  // Lo de fábrica y los negocios listos: a donde se recoge, con horario y plan Pro.
  sql(`delete from platform_config where key in ('sol_pq_auto', 'sol_pq_n', 'sol_pq_abiertas', 'sol_pq_dia', 'sol_pq_max_neg')`);
  for (const b of NEGS) {
    sql(`delete from business_hours where business_id = '${b}' and module = ''; insert into business_hours (business_id, module, weekday, open, ranges) select '${b}', '', d, true, '[["00:00","24:00"]]'::jsonb from generate_series(0, 6) d;
      update businesses set status = 'active', city_id = 'hzl', temp_closed_until = null, closed_on = null, modules_off = '{}'::jsonb, modules_on = array(select distinct unnest(modules_on || array['svc', 'citas'])),
        geo = ${pt(HZ)}, geo_publico = ${pt(HZ)}, service_radius_mi = 15 where id = '${b}';
      insert into business_stats_cache (business_id, plan) values ('${b}', 'pro') on conflict (business_id) do update set plan = 'pro';
      update request_targets set notified_at = notified_at - interval '2 days' where business_id = '${b}' and notified_at > now() - interval '1 day';`);
  }
  sql(`insert into booking_policies (business_id, auto_approve, deposit_cents, deposit_kinds) values ('${FICHA}', false, 0, '{}') on conflict (business_id) do update set auto_approve = false, deposit_cents = 0, deposit_kinds = '{}'`);
  hechos.miembros.push(sql(`insert into business_members (business_id, kind, display_name, status, show_on_page, takes_bookings) values ('${FICHA}', 'staff', 'Prueba Traslado UI', 'active', true, true) returning id`).split('\n')[0]);
  const tpl = sql(`select id from service_templates where subcategory_id = 'NEG-AUTO-39' and key = 'traslado_local_de_un_vehiculo'`);
  const svc = (b) => { const id = sql(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, subcategory_id, template_id, sell, status) values ('${b}', 'svc', '{"es":"Traslado de prueba","en":"Transport test"}'::jsonb, 5000, 'cotiza', 60, '{"w":"dom"}'::jsonb, 'NEG-AUTO-39', ${tpl}, true, 'live') returning id`).split('\n')[0]; hechos.items.push(id); return id; };
  const sF = svc(FICHA), sA = svc(A);
  const dueno = sql(`select u.id from users u where u.phone = '+1${DUENO}'`);

  const br = await chromium.launch();
  try {
    for (const VW of VISTAS) {
      console.log(`\n=== ${VW.k} · ${VW.w} ===`);
      // Una persona nueva por vista (cada una con su vehículo y sus dos lugares guardados).
      const CL_T = telefonoLibre('5705552');
      const CL = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${CL_T}', now(), 'Lucía', 'Traslada', 'hzl', 'es', true) returning id`).split('\n')[0];
      hechos.users.push(CL);
      sql(`insert into user_vehicles (user_id, year, make, model, size, is_default) values ('${CL}', 2017, 'honda', 'Civic', 'c', true)`);
      const dHZ = sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) values ('${CL}', 'casa', '100 Calle de Origen', '18201', ${pt(HZ)}, 'numero', 'hzl', true) returning id`).split('\n')[0];
      const dAL = sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) values ('${CL}', 'otra', '5 Calle de Entrega', '18101', ${pt(AL)}, 'numero', 'hzl', false) returning id`).split('\n')[0];
      const c = await br.newContext({ viewport: { width: VW.w, height: VW.h }, deviceScaleFactor: 2, isMobile: VW.mobile, hasTouch: VW.mobile, locale: 'es-US' }); c.setDefaultNavigationTimeout(180000);
      const p = await c.newPage(); const errores = [];
      p.on('pageerror', (e) => errores.push(String(e.message || e)));
      p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|tile|maplibre|favicon/i.test(m.text())) errores.push(m.text().slice(0, 200)); });
      const cap = async (nom) => { if (FOTOS) await p.screenshot({ path: `${FOTOS}/${nom}-${VW.k}.png`, fullPage: true }); };
      await entrar(p, CL_T);

      parte('1 · El formulario');
      // 25 dic · Se entra por «Cotizar», en la hoja del servicio: abre el formulario del traslado (con su destino y su fecha), no el pre-estimado. Lo que sigue se hace desde ahí.
      await p.goto(`${B}/n/${FICHA}?tab=svc&of=${sF}`, { waitUntil: 'networkidle' });
      const hoja = p.getByRole('dialog', { name: 'Traslado de prueba' }); await hoja.waitFor({ timeout: 60000 }); await cap('tr-hoja-cotizar');
      await hoja.getByRole('button', { name: 'Cotizar', exact: true }).click(); await p.waitForURL(/\/presupuestos\?s=/, { timeout: 60000 }); await p.waitForLoadState('networkidle');
      await p.getByText('Traslado a hasta 3').first().waitFor();
      ok(await p.locator('[data-pieza="lugar-carro"]').count() === 2, '«Cotizar» abre el formulario del traslado, con Recoger y Entregar');
      { const L = p.locator('[data-pieza="lugar-carro"]'), a = await L.nth(0).innerText(), b = await L.nth(1).innerText();
        ok(/Escribe la dirección donde está el carro/.test(a) && /Escribe la dirección a donde va el carro/.test(b) && !/donde está el carro/.test(b), 'en «Entregar», «Otra dirección» pide a donde va el carro'); }
      ok(await p.getByText('Recoger', { exact: true }).first().isVisible() && await p.getByText('Entregar', { exact: true }).first().isVisible(), 'los dos selectores: Recoger y Entregar');
      ok(await p.getByLabel('Fecha deseada').isVisible() && await p.getByText('¿ENCIENDE?').first().isVisible() && await p.getByText('¿RUEDA?').first().isVisible(), 'fecha, «¿Enciende?» y «¿Rueda?»');
      ok(await p.getByText('No escribas direcciones aquí: ya van aparte y el transportista las ve al confirmar.').first().isVisible(), 'el aviso de la nota: no escribir direcciones');
      ok(await p.getByText('Honda Civic').first().isVisible(), 'el vehículo de la cuenta');
      ok(await p.getByText('Elige dónde se recoge el carro para ver quién cubre ese lugar').first().isVisible(), 'sin origen, la lista dice qué falta');
      const enviar = p.getByRole('button', { name: /^Pedir \d? ?cotizaci/ }).last();
      ok(await enviar.isDisabled(), 'el botón espera (dice qué falta)');
      await cap('tr-formulario-vacio');
      const grupo = (i) => p.locator('[data-pieza="lugar-carro"]').nth(i);
      await grupo(0).locator(`[data-lugar="${dHZ}"]`).click();
      const fich = p.getByRole('checkbox', { name: /Hermanos/ }), tA = p.getByRole('checkbox', { name: /Lube Express/ });
      await fich.waitFor({ timeout: 60000 });
      ok(await tA.count() === 1, 'con el origen elegido aparecen los transportistas que lo cubren');
      ok(/mi hasta donde recoge/.test(await fich.innerText()), `con las millas desde el origen (${(await fich.innerText()).replace(/\n/g, ' · ')})`);
      ok((await fich.getAttribute('aria-checked')) === 'true', 'el de la ficha viene elegido');
      await grupo(1).locator(`[data-lugar="${dAL}"]`).click();
      const hoy = sql(`select (now() at time zone 'America/New_York')::date + 6`);
      await p.getByLabel('Fecha deseada').fill(hoy);
      await p.locator('[aria-label="¿ENCIENDE?"]').getByText('Sí', { exact: true }).click();
      await p.locator('[aria-label="¿RUEDA?"]').getByText('Sí', { exact: true }).click();
      await p.getByLabel('Qué necesitas').fill('Es el carro de mi hermano; hay que llevarlo a su casa nueva.');
      await tA.click();
      ok(/Pedir 2 cotizaciones/.test(await enviar.innerText()) && await enviar.isEnabled(), 'con los dos lugares, la fecha y la nota, el botón pide 2');
      await cap('tr-formulario');
      await p.getByLabel('Qué necesitas').fill('Recoger en 123 Main St a las nueve.');
      ok(await enviar.isDisabled() && await p.getByText('Quita la dirección de la nota').filter({ visible: true }).count() > 0, 'una nota con calle y número no deja enviar y dice por qué');
      await p.getByLabel('Qué necesitas').fill('Es el carro de mi hermano; hay que llevarlo a su casa nueva.');

      parte('2 · Se manda a dos');
      await enviar.click(); await p.waitForURL(/\/pre\/Q-\d+/, { timeout: 60000 });
      const Q = (p.url().match(/Q-\d+/) || [''])[0];
      ok(!!Q, `llega a la solicitud (${Q})`);
      await p.getByText('ENVIADA').first().waitFor();
      ok(await p.getByText('A 2 transportistas').first().isVisible(), 'dice «A 2 transportistas»');
      ok(await p.getByText('TRASLADO #').first().isVisible(), 'el encabezado dice «Traslado»');

      parte('3 · El panel: zona, nunca la dirección');
      const c2 = await br.newContext({ viewport: { width: VW.w, height: VW.h }, deviceScaleFactor: 2, isMobile: VW.mobile, hasTouch: VW.mobile, locale: 'es-US' }); c2.setDefaultNavigationTimeout(180000);
      const cp = await c2.newPage(); await entrar(cp, DUENO);
      await cp.goto(`${B}/panel/${FICHA}/hoy?det=sol:${Q}`, { waitUntil: 'networkidle' });
      const det = detalleOPagina(cp); await det.getByText(`#${Q}`).first().waitFor({ timeout: 60000 });
      const txt = await det.first().innerText();
      ok(/TRASLADO/.test(txt) && /RECOGER/.test(txt) && /ENTREGAR/.test(txt), 'el panel dice Traslado, Recoger y Entregar');
      ok(/Zona aproximada · [\d.]+ mi hasta ahí/.test(txt), `la zona aproximada del origen con las millas (${(txt.match(/Zona aproximada · [^\n]*/) || [''])[0]})`);
      ok(/RECORRIDO\s*[\d.]+ mi en línea recta/.test(txt), 'el recorrido «en línea recta»');
      ok(/FECHA DESEADA/.test(txt) && /¿ENCIENDE\?\s*Sí/.test(txt) && /¿RUEDA\?\s*Sí/.test(txt), 'fecha, si enciende y si rueda');
      ok(!/Calle de Origen|Calle de Entrega|18201|18101/.test(txt), 'ninguna dirección antes de la cita confirmada');
      ok(/la dirección se ve al confirmar/.test(txt), 'dice que la dirección se ve al confirmar');
      if (FOTOS) await cp.screenshot({ path: `${FOTOS}/tr-panel-zona-${VW.k}.png`, fullPage: true });

      parte('4 · La comparación con las millas del recorrido');
      const r1 = await S.responderSolicitud(A, Q, dueno, { que: 'rng', lo: 20000, hi: 20000 });
      const r2 = await S.responderSolicitud(FICHA, Q, dueno, { que: 'rng', lo: 25000, hi: 35000 });
      ok(r1.ok && r2.ok, `el servidor recibe las dos respuestas (${r1.ok ? '' : r1.msg.es} ${r2.ok ? '' : r2.msg.es})`);
      await p.goto(`${B}/pre/${Q}`, { waitUntil: 'networkidle' });
      await p.getByText('YA RESPONDIERON TODOS').first().waitFor();
      const cuerpo = await p.locator('body').innerText();
      ok(/Recorrido: [\d.]+ mi en línea recta/.test(cuerpo), `la comparación muestra las millas del recorrido (${(cuerpo.match(/Recorrido: [^\n]*/) || [''])[0]})`);
      ok(/RECOGER/.test(cuerpo) && /100 Calle de Origen/.test(cuerpo) && /ENTREGAR/.test(cuerpo) && /5 Calle de Entrega/.test(cuerpo), 'la persona ve sus dos lugares');
      ok(/FECHA DESEADA/.test(cuerpo) && /¿RUEDA\?/.test(cuerpo), 'la fecha y «¿Rueda?» en lo que mandó');
      ok(await p.getByText('$200–$200').count() === 1 || await p.getByText('$200').count() >= 1, 'el precio cerrado de uno (rango igual)');
      ok(await p.getByText('EL MÁS BAJO').count() === 1 && (await p.getByRole('button', { name: 'Reservar con este' }).count()) === 2, '«el más bajo» y dos «Reservar con este»');
      await cap('tr-comparacion');

      parte('5 · Reservar con el traslado: los lugares, sin editar');
      const item = sql(`select t.item_id from request_targets t join service_requests r on r.id = t.request_id where r.number = '${Q}' and t.business_id = '${FICHA}'`);
      await p.goto(`${B}/n/${FICHA}/visita?s=${item}&pre=${Q}`, { waitUntil: 'networkidle' });
      await p.getByText('Recoger y entregar').filter({ visible: true }).first().waitFor({ timeout: 60000 });
      const rb = await p.locator('body').innerText();
      ok(/100 Calle de Origen/.test(rb) && /5 Calle de Entrega/.test(rb), 'la reserva muestra los dos lugares de la solicitud');
      ok(await p.locator('[data-pieza="lugar-carro"]').count() === 0 && await p.locator('[data-lugar]').count() === 0, 'sin selector de lugar: no se pueden cambiar');
      await cap('tr-reserva');
      // El servidor ignora cualquier otro lugar que llegue con ese traslado.
      const cita = await V.enviarVisita(CL, FICHA, { svc: item, opts: {}, adds: [], z: null, w: null, n: 1, i: 2, m: 600, clave: UUID(), visto: { total: 25000, hasta: 35000, dep: 0 }, pre: Q, lugar: { street: '9 Otra Calle', zip: '18201' } }, 'pruebas');
      ok(cita.ok, `la cita entra (${cita.ok ? cita.numero : cita.msg.es})`);
      const op = cita.ok ? sql(`select id || '|' || address_text || '|' || tow_dest from operations where number = '${cita.numero}'`).split('|') : [];
      if (op[0]) hechos.ops.push(op[0]);
      ok(op[1] === '100 Calle de Origen, 18201' && op[2] === '5 Calle de Entrega, 18101', 'la cita lleva el origen y el destino de la solicitud, no el otro lugar');

      parte('6 · El panel con la cita confirmada');
      if (op[0]) {
        sql(`update operations set status = 'confirmed', confirmed_at = now() where id = ${op[0]}`);
        await cp.goto(`${B}/panel/${FICHA}/hoy?det=cita:${cita.numero}`, { waitUntil: 'networkidle' });
        const d2 = detalleOPagina(cp); await d2.getByText(`#${cita.numero}`).first().waitFor({ timeout: 60000 });
        const t2 = await d2.first().innerText();
        ok(/RECOGER/.test(t2) && /100 Calle de Origen/.test(t2), 'la cita confirmada muestra dónde recoger, exacto');
        ok(/ENTREGAR/.test(t2) && /5 Calle de Entrega/.test(t2), 'y dónde entregar, exacto');
        ok(/RECORRIDO\s*[\d.]+ mi en línea recta/.test(t2), 'y el recorrido');
        if (FOTOS) await cp.screenshot({ path: `${FOTOS}/tr-panel-cita-confirmada-${VW.k}.png`, fullPage: true });
      }
      ok(errores.length === 0, `sin errores de consola${errores.length ? ': ' + errores.join(' | ') : ''}`);
      await c.close(); await c2.close();
    }
  } finally { await br.close(); await SV.cerrar(); }
  limpiar();
  console.log(`\n${checks - fallas}/${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
