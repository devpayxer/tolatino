// E-1 · Alta de un taller de Auto por subcategoría (docs/diseno/plan/auto-e.md, reglas 1-3 y cambios 1-5, 10, 11, 22). La pantalla del alta se recorre
// UNA vez (teléfono de prueba y su código): Mecánico a domicilio + Llantas y rines, «Voy a domicilio», preguntas del perfil, sugeridos del Catálogo,
// punto base, foto y «Publicar». Después, en la base y en el servidor: servicios reales con subcategoría y plantilla, sin precio y sin vender; sección,
// trade_settings, booking_policies y esp; punto base redondeado y sin dirección; «Mostrar» y editar sin precio rechazados; con precio → en la ficha y
// reservable; dos toques de «Publicar» = un negocio. Capturas (teléfono y escritorio) del alta y del panel con «Pon el precio».
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const fs = require('fs');
const { telLibre, medios, sql } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, FP = ENT.rec('fotos') + '/';
const OUT = (process.env.CAP_DIR || ENT.S + '/cap') + '/'; fs.mkdirSync(OUT, { recursive: true });
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const idDe = (nombre, archivo) => {
  const M = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node;
  const e = Object.entries(M).find(([, v]) => v.exportedName === nombre && (!archivo || JSON.stringify(v).includes(archivo)));
  if (!e) throw new Error('acción sin id: ' + nombre); return e[0];
};
const accion = async (p, id, args) => {
  const r = await p.evaluate(async ([id, args]) => { const x = await fetch(location.pathname + location.search, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) }); return x.text(); }, [id, args]);
  const l = r.split('\n').find((x) => /^1:/.test(x));
  try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; }
};
// Captura por tramos (no fullPage): lleva el elemento arriba de la pantalla y guarda lo que se ve.
const foto = async (p, nombre, sel) => { if (sel) await p.locator(sel).first().evaluate((e) => e.scrollIntoView({ block: 'start' })).catch(() => {}); await p.waitForTimeout(350); await p.screenshot({ path: OUT + nombre + '.png' }); };
const seguir = (p) => p.getByText('Seguir', { exact: true }).last().click();
const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, ESC = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 };

async function entrarPublica(p, tel, nombre) {
  await p.goto(B + '/publica'); await p.getByText('Publica tu negocio en 5 minutos').waitFor();
  await p.getByPlaceholder('(570) 555-0134').fill(tel); await p.getByText('Enviarme el código').click();
  const cod = await p.locator('[data-modo-pruebas] b').textContent({ timeout: 8000 });
  await p.getByPlaceholder('······').fill(cod.trim()); await p.getByText('Verificar').click();
  await p.getByText('¿Cómo te llamas?').waitFor();
  await p.getByPlaceholder('Rafael').fill('Tomás'); await p.getByPlaceholder('Núñez').fill('Prueba'); await seguir(p);
  await p.getByText('¿Qué tipo de negocio tienes?').waitFor({ timeout: 10000 });
  await p.getByText('Auto', { exact: true }).first().click(); await p.locator('text=/¿QUÉ HACES/').waitFor({ timeout: 8000 });
  const B1 = '[data-screen-label="ONB-NEG-B1 · tu negocio"]';
  for (const s of ['Mecánico a domicilio', 'Llantas y rines']) await p.locator(`${B1} span:has-text("${s}")`).first().click();
  await p.getByPlaceholder(/^Ej\.: /).first().fill(nombre); await p.waitForTimeout(700);
  return B1;
}
async function hastaD1(p, capturas, pre) {
  await seguir(p); await p.locator('[data-screen-label^="ONB-NEG-C1"]').first().waitFor({ timeout: 20000 });
  await p.getByText('Voy a domicilio', { exact: true }).first().click();
  await p.locator('[data-screen-label^="ONB-NEG-C1"]').getByText('Sala de espera', { exact: true }).first().click();
  await p.locator('[data-screen-label="ONB-NEG-C1 · datos de tu especialidad"]').waitFor({ timeout: 15000 });
  if (capturas) { await foto(p, pre + '1-subcategorias', '[data-screen-label^="ONB-NEG-C1"]'); }
  const Q = p.locator('[data-screen-label="ONB-NEG-C1 · datos de tu especialidad"]');
  await Q.getByText('Carro', { exact: true }).click(); await Q.getByText('SUV o camioneta', { exact: true }).click();
  await Q.getByText(/^Ver las \d+ marcas$/).click(); await Q.getByText('Toyota', { exact: true }).click(); await Q.getByText('Honda', { exact: true }).click();
  await Q.getByText(/^12 meses/).click();
  await Q.getByText('Atiendes las 24 horas', { exact: true }).click(); await Q.getByText('Vendes piezas', { exact: true }).click();
  if (capturas) await foto(p, pre + '2-preguntas-perfil', '[data-screen-label="ONB-NEG-C1 · datos de tu especialidad"]');
  await seguir(p); await p.locator('[data-screen-label^="ONB-NEG-D1"]').first().waitFor({ timeout: 20000 });
  await p.getByText('PRECIO DESPUÉS').first().waitFor({ timeout: 15000 });
  if (capturas) await foto(p, pre + '3-servicios-sugeridos', '[data-screen-label^="ONB-NEG-D1"]');
}

(async () => {
  const br = await chromium.launch();
  const tel = telLibre(), nombre = 'Taller Movil ' + tel.slice(-4);
  // Precondición propia (como dir9m): la dirección del punto base existe en las tablas de direcciones de la base de pruebas (vacías en una base nueva).
  sql(`delete from geo_points where source = 'prueba' and hash = 'alta-auto-412'`);
  sql(`insert into geo_points (num, num_i, street, norm, state, zip, place, source, hash, geom) values ('412', 412, 'N Wyoming St', dir_abrev('N Wyoming St'), 'PA', '18201', 'Hazleton', 'prueba', 'alta-auto-412', st_setsrid(st_point(-75.97523, 40.96210), 4326))`);
  const zipNuevo = /^\d{5}$/m.test(sql(`insert into geo_zips (zip, state, place, geom) values ('18201', 'PA', 'Hazleton', st_setsrid(st_point(-75.9746, 40.9584), 4326)) on conflict (zip) do nothing returning zip`));
  try {
    // ── 1 · El alta, UNA vez por la pantalla (teléfono) ──
    const ctx = await br.newContext(TEL); await medios(ctx); const p = await ctx.newPage();
    await entrarPublica(p, tel, nombre);
    await hastaD1(p, true, 'alta-tel-');
    const D1 = p.locator('[data-screen-label^="ONB-NEG-D1"]');
    const marcadosAntes = await D1.locator('[role=checkbox][aria-checked=true]').count();
    ok(marcadosAntes === 6, `D1: salen marcados de fábrica los 3 primeros sugeridos de cada especialidad (${marcadosAntes})`);
    await D1.locator('[role=checkbox][aria-checked=false]').first().click(); // marca uno más
    await p.locator('button, span, div').filter({ hasText: /^Seguir( · .*)?$/ }).last().click(); await p.locator('[data-screen-label^="ONB-NEG-E1"]').first().waitFor({ timeout: 20000 });
    ok(await p.getByText('TU PUNTO BASE · NO SE PUBLICA').count() > 0, 'E1: el taller a domicilio pone su punto base (no se publica)');
    await p.getByPlaceholder('312 N Wyoming St').fill('412 N Wyoming St');
    const sug = p.locator('[data-screen-label^="ONB-NEG-E1"] [role=option]').first();
    if (await sug.waitFor({ timeout: 6000 }).then(() => true, () => false)) await sug.click(); else await p.locator('[data-screen-label^="ONB-NEG-E1"]').getByPlaceholder('18201').fill('18201'); await p.waitForTimeout(800); // la sugerencia trae el código postal: el servidor la ubica
    await p.getByText('15 mi', { exact: true }).click();
    await seguir(p); await p.waitForTimeout(900);
    await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']);
    await p.waitForFunction(() => document.querySelectorAll('[aria-label="Quitar foto"]').length === 2, null, { timeout: 20000 }); await p.waitForTimeout(800);
    await p.locator('text=/^Publicar · /').last().click();
    await p.getByText('PUBLICADA').first().waitFor({ timeout: 20000 });
    await p.locator('[data-sigue-auto]').waitFor({ timeout: 10000 });
    await foto(p, 'alta-tel-4-lo-que-sigue', '[data-sigue-auto]');
    const id = sql(`select b.id from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`);
    ok(!!id, `publicado: ${id}`);

    // ── 2 · Servicios reales (regla 1) y sin precio (regla 2) ──
    const filas = sql(`select count(*) || '|' || count(*) filter (where subcategory_id is not null) || '|' || count(*) filter (where template_id is not null) || '|' || count(*) filter (where price_cents = 0 and not sell) || '|' || count(*) filter (where section_id is not null)
                         from items where business_id = '${id}' and module = 'svc'`).split('|').map(Number);
    ok(filas[0] === 7 && filas[1] === 7 && filas[2] === 7 && filas[3] === 7 && filas[4] === 7, `7 servicios reales con subcategoría, plantilla y sección, sin precio y sin vender (${filas.join('/')})`);
    ok(sql(`select count(*) from items i where i.business_id = '${id}' and i.subcategory_id not in (select unnest(subcategory_ids) from businesses where id = '${id}')`) === '0', 'cada servicio es de una de sus especialidades');
    ok(sql(`select count(*) from items where business_id = '${id}' and subcategory_id = 'NEG-AUTO-02' and svc_attrs->>'w' = 'dom'`) === sql(`select count(*) from items where business_id = '${id}' and subcategory_id = 'NEG-AUTO-02'`), 'a domicilio: sus servicios de mecánico a domicilio se hacen donde está el carro');
    ok(sql(`select (category_attrs ? 'items')::text from businesses where id = '${id}'`) === 'false', 'Auto ya no escribe category_attrs.items');
    ok(sql(`select count(*) from trade_settings where business_id = '${id}' and h24 and warranty_months = 12 and warranty_miles = 12000`) === '1', 'trade_settings: 24 horas y garantía 12 meses · 12,000 mi');
    ok(sql(`select count(*) from booking_policies where business_id = '${id}'`) === '1', 'booking_policies creada');
    ok(sql(`select category_attrs->'esp'->>'vende_piezas' || '|' || (category_attrs->'mk')::text || '|' || (category_attrs->'veh' is not null)::text from businesses where id = '${id}'`).startsWith('true|["honda", "toyota"]|true'), 'esp guardado con la regla del panel: marcas (mk) y tipos (veh) derivados');
    ok(sql(`select (filter_values @> array['h24'])::text from businesses where id = '${id}'`) === 'true', 'filtros recalculados (24 h)');
    ok(sql(`select (category_attrs->'esp'->>'espera_sala' = 'true' and not exists (select 1 from unnest(amenities) a where a ilike '%espera%'))::text from businesses where id = '${id}'`) === 'true', '«Sala de espera» va a esp (la pide Llantas y rines) y no a amenities');
    ok(sql(`select count(*) from audit_entries where action = 'alta.servicios' and target_id = '${id}'`) === '1', 'una línea de auditoría del alta');
    // Punto base (cambio 1): sin dirección, «desde casa», punto público en la celda de ~500 m.
    ok(sql(`select (address is null and works_from_home and geo is not null and service_radius_mi = 15)::text from businesses where id = '${id}'`) === 'true', 'punto base: solo punto, sin dirección, desde casa, zona 15 mi');
    ok(sql(`select (abs(st_y(geo_publico::geometry) * 200 - round(st_y(geo_publico::geometry) * 200)) < 1e-6 and abs(st_x(geo_publico::geometry) * 200 - round(st_x(geo_publico::geometry) * 200)) < 1e-6 and not st_equals(geo::geometry, geo_publico::geometry))::text from businesses where id = '${id}'`) === 'true', 'el punto público sale redondeado (nunca el exacto)');
    ok(sql(`select (s.profile_strength is not null)::text from business_stats_cache s where business_id = '${id}'`) === 'true' && sql(`select perfil_fuerza('${id}') < 100`) === 't', 'la fuerza del perfil no cuenta los servicios sin precio');

    // ── 3 · Sin precio no se vende; con precio sí (servidor) ──
    const svc = sql(`select id from items where business_id = '${id}' and module = 'svc' and svc_kind = 'fijo' order by sort limit 1`);
    ok(!!svc, `servicio fijo para probar: ${svc}`);
    await p.goto(B + `/panel/${id}/vendes/servicios`); await p.getByText('PON EL PRECIO').first().waitFor({ timeout: 20000 });
    // 25 dic (HGR-52) · En el teléfono la lista se lee: ningún nombre aplastado por lo que va a su derecha (salía a una letra por línea) y la página no se desborda.
    for (const w of [360, 393]) {
      await p.setViewportSize({ width: w, height: 852 }); await p.waitForTimeout(300);
      const L = await p.locator('[role=listitem]:has([role=switch])').evaluateAll((F) => F.map((f) => Math.round((f.querySelector('[role=button]') ?? f).getBoundingClientRect().width)));
      ok(L.length === 7 && L.every((x) => x >= 100) && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `panel a ${w}: los 7 servicios se leen (texto más angosto: ${Math.min(...L)} px) y la página no se desborda`);
    }
    await foto(p, 'alta-tel-5-panel-pon-el-precio', null);
    const VIS = idDe('servicioVisible', 'acciones-servicios'), GU = idDe('oficioGuardar', 'acciones-oficios');
    const r1 = await accion(p, VIS, [id, svc, true]);
    ok(r1 && r1.ok === false, '«Mostrar» un servicio sin precio: rechazado');
    ok(sql(`select sell::text from items where id = ${svc}`) === 'false', 'sigue sin vender');
    const fila = JSON.parse(sql(`select json_build_object('name', name->>'es', 'k', svc_kind, 'dur', duration_min, 'a', svc_attrs, 'sec', section_id::text, 'sub', subcategory_id, 'tpl', template_id::text) from items where id = ${svc}`));
    const form = (cents, visible) => ({ name: fila.name, en: '', desc: '', descEn: '', sec: fila.sec, newSec: '', k: fila.k, cents, dur: fila.dur, a: fila.a, foto: null, visible });
    const r2 = await accion(p, GU, [id, svc, form(0, true)]);
    ok(r2 && r2.ok === false, 'editarlo visible sin precio: rechazado');
    // Revisión E · El camino genérico del panel (servicioGuardar) tampoco lo deja a la venta a $0 (con «hacen» lleno, que se salta su «Ponle precio»).
    const r2b = await accion(p, idDe('servicioGuardar', 'acciones-servicios'), [id, svc, { name: fila.name, price: 0, hacen: { a: 1 }, visible: true, sec: fila.sec }]);
    ok(r2b && r2b.ok === false, 'servicioGuardar a $0 sobre un servicio del alta: rechazado');
    ok(sql(`select count(*) from items i where i.business_id = '${id}' and i.module = 'svc' and i.sell`) === '0', 'ningún servicio a la venta antes del precio');
    let html = await (await p.request.get(B + `/n/${id}`)).text();
    ok(!html.includes(fila.name), 'la ficha no lista el servicio sin precio');
    const r3 = await accion(p, GU, [id, svc, form(7500, true)]);
    ok(r3 && r3.ok === true, 'con precio ($75) se guarda visible');
    ok(sql(`select (sell and price_cents = 7500)::text from items where id = ${svc}`) === 'true', 'a la venta con su precio');
    html = await (await p.request.get(B + `/n/${id}`)).text();
    ok(html.includes(fila.name), 'la ficha ya lo lista (reservable desde su página)');
    ok(sql(`select count(*) from items i where i.id = ${svc} and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not i.is_extra`) === '1', 'cumple SERVICIO_VIVO: se puede reservar');

    // ── 3b · «Dirección y mapa» del panel (revisión E, datos personales): mover el punto base guarda solo el punto; la cita confirmada y el recibo no dan su casa ──
    await p.goto(B + `/panel/${id}/pagina/dir`); await p.locator('[data-pantalla="PANEL-DIRECCION"]').waitFor({ timeout: 20000 });
    const geoAntes = sql(`select st_astext(geo::geometry) from businesses where id = '${id}'`);
    const rd = await accion(p, idDe('direccionGuardar', 'acciones-direccion'), [id, { calle: '412 N Wyoming St', zip: '18201', pin: null }]);
    ok(rd && rd.ok === true, '«Dirección y mapa» guarda el punto base del taller a domicilio');
    ok(sql(`select (address is null and works_from_home and geo is not null)::text from businesses where id = '${id}'`) === 'true', 'sigue sin dirección y «desde casa» (solo el punto)');
    ok(sql(`select count(*) from audit_entries where action = 'negocio.direccion' and target_id = '${id}' and after->>'address' is null`) === '1', 'la auditoría anota el cambio sin dirección');
    ok(!!geoAntes, 'tenía punto antes del cambio');
    // La cita confirmada (lib/citas.ts citaVista) y el recibo (lib/correo/recibos.ts) leen b.address cuando está confirmada: con address nulo no hay casa que dar.
    const opC = 'C-' + sql(`select nextval('operations_appt_seq')`);
    sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, details, subtotal_cents, total_cents, pay_mode, client_key)
         select '${opC}', 'appointment', b.city_id, b.id, b.owner_user_id, 'confirmed', now() + interval '2 days', 60, '{}'::jsonb, 7500, 7500, 'app', gen_random_uuid() from businesses b where b.id = '${id}'`);
    await p.goto(B + `/cita/${opC}`); await p.waitForLoadState('domcontentloaded'); await p.waitForTimeout(800);
    const cita = await p.locator('body').innerText();
    ok(cita.includes(opC) || cita.includes(nombre), `la cita confirmada se abre (${opC})`);
    ok(!/412 N Wyoming|18201/.test(cita), 'cita confirmada: no da la casa del taller a domicilio');
    ok(sql(`select coalesce(case when b.works_from_home and o.status not in ('confirmed', 'done') then null else b.address end, '') from operations o join businesses b on b.id = o.business_id where o.number = '${opC}'`) === '', 'el recibo (lib/correo/recibos.ts, la misma regla) no tiene dirección que dar');
    html = await (await p.request.get(B + `/n/${id}`)).text();
    ok(!html.includes('412 N Wyoming'), 'la ficha no da la calle del punto base');
    sql(`update operations set status = 'cancelled' where number = '${opC}'`);

    // ── 3c · JS y SQL cuentan igual (revisión E): un servicio propio a $0 sin subcategoría cuenta en SERVICIOS_CONTADOS y en perfil_fuerza (0509, coalesce) ──
    {
      const { SERVICIOS_CONTADOS } = require('../lib/ts-servidor.cjs').cargar('apps/web/lib/visible-publico.ts');
      const contados = () => Number(sql(`select ${SERVICIOS_CONTADOS('b')} from businesses b where b.id = '${id}'`));
      const f0 = Number(sql(`select perfil_fuerza('${id}')`)), n0 = contados();
      const propios = sql(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell, status) values
                             ('${id}', 'svc', '{"es":"Propio sin precio","en":"Own, no price"}', 0, 'fijo', 30, true, 'live'),
                             ('${id}', 'svc', '{"es":"Propio con precio","en":"Own, priced"}', 5000, 'fijo', 30, true, 'live') returning id`).split('\n').filter((x) => /^\d+$/.test(x));
      const n1 = contados(), f1 = Number(sql(`select perfil_fuerza('${id}')`));
      ok(n0 === 1 && n1 === 3, `SERVICIOS_CONTADOS cuenta el servicio propio a $0 sin subcategoría (${n0} → ${n1})`);
      ok(f1 - f0 === 12, `perfil_fuerza cuenta lo mismo: con 3 servicios da los 12 puntos (${f0} → ${f1})`);
      sql(`update items set sell = false, removed_at = now() where id in (${propios.join(',')})`);
    }

    // ── 4 · Idempotencia (regla 3): el segundo «Publicar» devuelve el mismo negocio ──
    const PUB = idDe('publicar', 'publica/acciones');
    const dDraft = JSON.parse(sql(`select answers::text from onboarding_drafts o join users u on u.id = o.user_id where u.phone = '+1${tel}'`));
    await p.goto(B + '/publica?paso=H1');
    const [x1, x2] = await Promise.all([accion(p, PUB, [dDraft]), accion(p, PUB, [dDraft])]);
    ok(x1 && x1.ok && x2 && x2.ok && x1.negocio.id === id && x2.negocio.id === id, 'dos toques de «Publicar»: el mismo negocio, sin error');
    ok(sql(`select count(*) from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`) === '1', 'un solo negocio');
    ok(Array.isArray(x1.negocio.sigue) && x1.negocio.sigue.some((s) => s.k === 'precio') && x1.negocio.sigue.some((s) => s.k === 'medida'), '«Lo que sigue» por familia: precio y llantas por medida');
    await ctx.close();

    // ── 5 · Capturas de escritorio: otra cuenta recorre el alta hasta D1 (sin publicar) y el dueño ve «Publicada» y su panel ──
    const e = await br.newContext(ESC); await medios(e); const q = await e.newPage();
    const tel2 = telLibre(); await entrarPublica(q, tel2, 'Taller Escritorio ' + tel2.slice(-4)); await hastaD1(q, true, 'alta-esc-');
    await e.close();
    const e2 = await br.newContext(ESC); const q2 = await e2.newPage();
    await q2.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`);
    const a = await api(q2, '/api/cuenta/codigo', { telefono: tel }); await api(q2, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba });
    await q2.goto(B + '/publica?paso=H1'); await q2.locator('[data-sigue-auto]').waitFor({ timeout: 20000 }); await foto(q2, 'alta-esc-4-lo-que-sigue', '[data-sigue-auto]');
    await q2.goto(B + `/panel/${id}/vendes/servicios`); await q2.getByText('PON EL PRECIO').first().waitFor({ timeout: 20000 }); await foto(q2, 'alta-esc-5-panel-pon-el-precio', null);
    await e2.close();
    // Sin datos de la prueba en los conteos de Hazleton: el taller queda fuera de «active» (las pruebas de Auto que cuentan talleres no lo ven).
    sql(`update businesses set status = 'temp_closed' where id = '${id}'`);
    console.log('alta-auto: OK');
  } finally { await br.close(); sql(`delete from geo_points where source = 'prueba' and hash = 'alta-auto-412'`); if (zipNuevo) sql(`delete from geo_zips where zip = '18201' and place = 'Hazleton'`); }
})().catch((e) => { console.error(e); process.exit(1); });
