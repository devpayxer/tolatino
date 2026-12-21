// 21 dic (C-2b, segunda parte · pantallas de flotas, plan auto-c2b.md piezas 6 y 7) · La PANTALLA real, en teléfono (iphone-15, 390) y escritorio (1280), a
// deviceScaleFactor 2. Comparado con YourMechanic Fleet y Fleetio (cantidad, tipos, frecuencia). Perfil 30: sin vehículo personal.
//   1. El formulario: cuántos vehículos (1-200), tipos (chips de las clases), cada cuánto, nota; la lista de negocios sale al elegir los tipos y solo trae a
//      quien atiende TODOS (si ninguno, lo dice); el botón dice qué falta.
//   2. Se manda a dos; el panel (el de la ficha) ve cantidad, tipos y frecuencia, y su formulario para responder.
//   3. La persona ve la comparación con lo que mandó (vehículos, tipos, cada cuánto).
// Crea sus datos y los deja como estaban. Uso: PRUEBAS_URL=http://localhost:3140 PRUEBAS_DB_CONT=tlc2-db node pruebas/e2e/flota-ui.cjs [carpeta de capturas]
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
const HZ = { lat: 40.9584, lng: -75.9746 };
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
  const tpl = sql(`select id from service_templates where subcategory_id = 'NEG-AUTO-30' and key = 'plan_de_mantenimiento_de_flota'`);
  const svc = (b) => { const id = sql(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, subcategory_id, template_id, sell, status) values ('${b}', 'svc', '{"es":"Flota de prueba","en":"Fleet test"}'::jsonb, 5000, 'cotiza', 60, '{}'::jsonb, 'NEG-AUTO-30', ${tpl}, true, 'live') returning id`).split('\n')[0]; hechos.items.push(id); return id; };
  const sF = svc(FICHA), sA = svc(A);
  const dueno = sql(`select u.id from users u where u.phone = '+1${DUENO}'`);

  const br = await chromium.launch();
  try {
    for (const VW of VISTAS) {
      console.log(`\n=== ${VW.k} · ${VW.w} ===`);
      const CL_T = telefonoLibre('5705553');
      const CL = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${CL_T}', now(), 'Mario', 'Flota', 'hzl', 'es', true) returning id`).split('\n')[0];
      hechos.users.push(CL);
      const ctx = () => br.newContext({ viewport: { width: VW.w, height: VW.h }, deviceScaleFactor: 2, isMobile: VW.mobile, hasTouch: VW.mobile, locale: 'es-US' });
      const c = await ctx(); c.setDefaultNavigationTimeout(180000);
      const p = await c.newPage(); const errores = [];
      p.on('pageerror', (e) => errores.push(String(e.message || e)));
      p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|tile|maplibre|favicon/i.test(m.text())) errores.push(m.text().slice(0, 200)); });
      const cap = async (nom) => { if (FOTOS) await p.screenshot({ path: `${FOTOS}/${nom}-${VW.k}.png`, fullPage: true }); };
      await entrar(p, CL_T);

      parte('1 · El formulario');
      await p.goto(`${B}/n/${FICHA}/presupuestos?s=${sF}`, { waitUntil: 'networkidle' });
      await p.getByText('Flota a hasta 3').first().waitFor();
      ok(await p.getByText('Tu flota', { exact: true }).first().isVisible() && await p.getByLabel('Cuántos vehículos').isVisible(), 'cuántos vehículos, tipos y cada cuánto');
      ok(await p.getByText('Tu vehículo', { exact: true }).count() === 0, 'una flota no pide el vehículo personal');
      ok(await p.getByText('Elige los tipos de vehículo para ver quién los atiende todos.').filter({ visible: true }).count() > 0, 'sin tipos, la lista dice qué falta');
      const enviar = p.getByRole('button', { name: /^Pedir \d? ?cotizaci/ }).last();
      ok(await enviar.isDisabled(), 'el botón espera');
      await cap('fl-formulario-vacio');
      await p.getByLabel('Cuántos vehículos').fill('0');
      ok(await p.getByText('Dinos cuántos vehículos (1 a 200)').filter({ visible: true }).count() > 0, '0 vehículos no se acepta, y lo dice');
      await p.getByLabel('Cuántos vehículos').fill('12');
      const tipos = p.locator('[aria-label="Tipos de vehículo"]');
      await tipos.getByText('Diésel o camión', { exact: true }).click();
      await p.getByText('Ningún negocio atiende todos esos tipos.').filter({ visible: true }).first().waitFor({ timeout: 60000 });
      ok(true, 'un tipo que nadie atiende deja la lista vacía y lo dice');
      await tipos.getByText('Diésel o camión', { exact: true }).click();
      await tipos.getByText('Carros', { exact: true }).click();
      await tipos.getByText('SUV o pickup', { exact: true }).click();
      await p.locator('[aria-label="Cada cuánto"]').getByText('Cada mes', { exact: true }).click();
      const fich = p.getByRole('checkbox', { name: /Hermanos/ }), tA = p.getByRole('checkbox', { name: /Lube Express/ });
      await fich.waitFor({ timeout: 60000 });
      ok(await tA.count() === 1 && (await fich.getAttribute('aria-checked')) === 'true', 'con los tipos elegidos salen los negocios que atienden todos; el de la ficha, elegido');
      await tA.click();
      await p.getByLabel('Qué necesitas').fill('Cambio de aceite y revisión de frenos de toda la flota, entre semana.');
      ok(/Pedir 2 cotizaciones/.test(await enviar.innerText()) && await enviar.isEnabled(), 'con todo, el botón pide 2');
      await cap('fl-formulario');

      parte('2 · Se manda; el panel ve cantidad, tipos y frecuencia');
      await enviar.click(); await p.waitForURL(/\/pre\/Q-\d+/, { timeout: 60000 });
      const Q = (p.url().match(/Q-\d+/) || [''])[0];
      ok(!!Q, `llega a la solicitud (${Q})`);
      await p.getByText('A 2 negocios').first().waitFor();
      ok(await p.getByText('FLOTA #').first().isVisible(), 'el encabezado dice «Flota»');
      const c2 = await ctx(); c2.setDefaultNavigationTimeout(180000);
      const cp = await c2.newPage(); await entrar(cp, DUENO);
      await cp.goto(`${B}/panel/${FICHA}/hoy?det=sol:${Q}`, { waitUntil: 'networkidle' });
      const det = detalleOPagina(cp); await det.getByText(`#${Q}`).first().waitFor({ timeout: 60000 });
      const txt = await det.first().innerText();
      ok(/FLOTA/.test(txt) && /VEHÍCULOS\s*12/.test(txt), 'el panel dice Flota y cuántos vehículos');
      ok(/TIPOS\s*Carros, SUV o pickup/.test(txt) && /CADA CUÁNTO\s*Cada mes/.test(txt), 'los tipos y cada cuánto');
      ok(/Mandar un rango/.test(txt) && /Mandar respuesta/.test(txt), 'y el formulario para responder');
      if (FOTOS) await cp.screenshot({ path: `${FOTOS}/fl-panel-responder-${VW.k}.png`, fullPage: true });

      parte('3 · La comparación');
      const r1 = await S.responderSolicitud(A, Q, dueno, { que: 'rng', lo: 90000, hi: 120000, inc: ['Aceite y filtro de 12 vehículos'] });
      const r2 = await S.responderSolicitud(FICHA, Q, dueno, { que: 'see', lo: 80000, hi: 200000 });
      ok(r1.ok && r2.ok, `el servidor recibe las dos respuestas (${r1.ok ? '' : r1.msg.es} ${r2.ok ? '' : r2.msg.es})`);
      await p.goto(`${B}/pre/${Q}`, { waitUntil: 'networkidle' });
      await p.getByText('YA RESPONDIERON TODOS').first().waitFor();
      const cuerpo = await p.locator('body').innerText();
      ok(/VEHÍCULOS\s*12/.test(cuerpo) && /TIPOS\s*Carros, SUV o pickup/.test(cuerpo) && /CADA CUÁNTO\s*Cada mes/.test(cuerpo), 'la persona ve lo que mandó: vehículos, tipos y cada cuánto');
      ok(await p.getByText('$900–$1,200').count() >= 1 && await p.getByText('Hay que verlo').first().isVisible(), 'el rango de uno y «hay que verlo» del otro');
      await cap('fl-comparacion');
      ok(errores.length === 0, `sin errores de consola${errores.length ? ': ' + errores.join(' | ') : ''}`);
      await c.close(); await c2.close();
    }
  } finally { await br.close(); await SV.cerrar(); }
  limpiar();
  console.log(`\n${checks - fallas}/${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
