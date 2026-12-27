// 24 dic (Autos, lo que se nota) · (1) AUT-13/15: la cotización elegida cuya cita no se dio vuelve a estar abierta; si falló el taller, ese queda en «no» y los otros valen; si la canceló
// la persona, valen todos; con la vigencia pasada no se reabre. (2) AUT-16: la reserva enseña el carro que se cotizó, no el principal de hoy. (3) AUT-75: una grúa sin marcar no se
// adivina con la más barata: un cambio de goma no llega como remolque. (4) AUT-26: cancelar la solicitud pregunta antes. Cliente nuevo; restaura lo del negocio de ejemplo.
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B, SAL = ENT.S + '/cap/';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) })).json().catch(() => ({})), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const accion = (archivo, nombre) => { const M = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node; const e = Object.entries(M).find(([, v]) => v.exportedName === nombre && (!v.filename || v.filename.endsWith(archivo))); if (!e) throw new Error('sin acción ' + nombre); return e[0]; };
const llamar = async (p, ruta, archivo, nombre, arg) => { const t = await p.evaluate(async ([r, id, a]) => (await fetch(r, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify([a]) })).text(), [ruta, accion(archivo, nombre), arg]); for (const l of t.split('\n').reverse()) { const m = /^[0-9a-f]+:(\{.*\})$/.exec(l); if (m) { try { const o = JSON.parse(m[1]); if ('ok' in o) return o; } catch {} } } return { ok: null, raw: t.slice(0, 300) }; };

(async () => {
  const T = telefonoLibre('5705557');
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${T}', now(), 'Rosa', 'Segunda', 'hzl', 'es', true)`);
  const U = sql(`select id from users where phone = '+1${T}'`);
  const veh = (mk, md, def) => sql(`insert into user_vehicles (user_id, year, make, model, mileage, veh_type, size, is_default) values ('${U}', 2018, '${mk}', '${md}', 60000, 's', 's', ${def}) returning id`).split('\n')[0];
  const COTIZADO = veh('honda', 'Civic', false); veh('toyota', 'Sienna', true);
  const [A, OTRO] = sql(`select distinct b.id from businesses b where b.category_id = 'NEG-AUTO' and b.status = 'active' and b.city_id = 'hzl' and b.id <> 'taller-hermanos-pena' and exists (select 1 from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and i.svc_kind in ('diag', 'fijo', 'desde')) order by b.id limit 1`).split('\n').concat('taller-hermanos-pena'); // el segundo recibe citas en la semilla: ahí se reserva
  const svc = (b) => sql(`select id from items where business_id = '${b}' and module = 'svc' and removed_at is null and sell and status = 'live' and svc_kind in ('diag', 'fijo', 'desde') order by (svc_kind = 'diag') desc, id limit 1`);
  const SA = svc(A), SO = svc(OTRO); ok(SA && SO, `dos talleres con servicio: ${A} y ${OTRO}`);
  // Una cotización usada cuya cita terminó como diga `cita` (columnas de operations).
  let k = 0;
  const usada = (cita, vence) => {
    const Q = 'Q-' + (Date.now() % 1e9) + k++;
    const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, subtotal_cents, total_cents, pay_mode, client_key, details) values ('C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', '${A}', '${U}', 'declined', now() + interval '2 days', 60, 0, 0, 'local', gen_random_uuid(), '{"rubro":"auto"}') returning id`).split('\n')[0];
    sql(`update operations set ${cita} where id = ${op}`);
    const id = sql(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, vehicle_id, form, status, respond_by, valid_until, operation_id) values ('${Q}', 'pq', '${U}', 'hzl', 'NEG-AUTO', 'auto', '${COTIZADO}', '{"svc":{"es":"Frenos","en":"Brakes"},"nota":"Suena al frenar.","origen":"${SA}"}', 'used', now() - interval '1 day', now() + interval '${vence}', ${op}) returning id`).split('\n')[0];
    sql(`insert into request_targets (request_id, business_id, item_id, sort, status, closed_from, reply, answered_at) values (${id}, '${A}', ${SA}, 0, 'used', 'rng', '{"lo":20000,"hi":30000}', now()), (${id}, '${OTRO}', ${SO}, 1, 'closed', 'rng', '{"lo":22000,"hi":28000}', now())`);
    return { Q, id };
  };
  const est = (x) => sql(`select r.status || ' ' || string_agg(t.status || coalesce(':' || t.closed_from, ''), ',' order by t.sort) || ' ' || (r.operation_id is null)::text from service_requests r join request_targets t on t.request_id = r.id where r.id = ${x.id} group by r.id`);
  const br = await chromium.launch(), p = await (await br.newContext({ ...devices['iPhone 13'], locale: 'es-US' })).newPage();
  const sucio = sql(`select id::text || '~' || coalesce(svc_attrs::text, '{}') from items where business_id = 'demo-auto' and svc_kind = 'grua' and removed_at is null`).split('\n').filter(Boolean);
  const propios = [], vende = sql(`select id from items where business_id = 'demo-auto' and svc_kind = 'grua' and removed_at is null and sell`).split('\n').filter(Boolean);
  try {
    await entrar(p, T);
    const fallo = usada(`status = 'declined'`, '3 days'), suya = usada(`status = 'cancelled', cancelled_by = 'user', cancelled_at = now()`, '3 days'), vieja = usada(`status = 'declined'`, '-1 hour'), viva = usada(`status = 'confirmed', confirmed_at = now()`, '3 days');
    await p.goto(B + '/pre/' + fallo.Q);
    ok(est(fallo) === 'answered closed:used,rng true', 'el taller no la aceptó: ese queda como el que no pudo, el otro vale y la solicitud vuelve a estar abierta · ' + est(fallo));
    ok(est(suya) === 'answered rng,rng true', 'la canceló la persona: los dos valen otra vez · ' + est(suya));
    ok(/^used used:rng,closed:rng false$/.test(est(vieja)), 'con la vigencia pasada no se reabre · ' + est(vieja));
    ok(/^used used:rng,closed:rng false$/.test(est(viva)), 'con la cita en pie no se reabre · ' + est(viva));
    await p.getByText(/\$220/).first().waitFor({ timeout: 30000 }); ok(true, 'la pantalla enseña el precio que sigue valiendo');
    // (4) Cancelar pregunta antes.
    await p.getByRole('button', { name: /Ya no las? necesito/ }).first().click();
    const c = p.locator('[data-pieza="cancelar-solicitud"]'); await c.waitFor(); ok(est(fallo).startsWith('answered'), 'cancelar pregunta antes: todavía sigue abierta');
    await p.screenshot({ path: SAL + 'aut-cancelar-m.png' });
    await c.getByRole('button', { name: 'No, dejarla abierta' }).click(); await c.waitFor({ state: 'detached' }); ok(est(fallo).startsWith('answered'), '«No, dejarla abierta» no la cancela');
    // (2) El carro que se cotizó.
    await p.goto(`${B}/n/${OTRO}/visita?s=${SO}&pre=${fallo.Q}`);
    await p.getByText(/Civic/).first().waitFor({ timeout: 30000 }).catch(() => {});
    const t = await p.locator('body').innerText(); ok(/Civic/.test(t), 'la reserva enseña el carro que se cotizó (Civic) · ' + p.url() + ' ' + t.replace(/\s+/g, ' ').slice(0, 200));
    await p.screenshot({ path: SAL + 'aut-carro-cotizado-m.png', fullPage: true });
    ok(/El precio es de este carro\. Para otro, pide otra cotización\./.test(t) && await p.getByRole('button', { name: /TU VEHÍCULO/ }).count() === 0, 'y no deja cambiarlo por otro: su precio es de ese');
    // (3) La grúa no se adivina con la más barata.
    const dir = sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) values ('${U}', 'otra', '200 N Wyoming St', '18201', st_setsrid(st_point(-75.97987, 40.95613), 4326)::geography, 'numero', 'hzl', false) returning id`).split('\n')[0];
    const pedir = async () => { const r = await llamar(p, '/emergencia', 'emergencia/acciones.ts', 'pedirEmergencia', { ek: 'u:grua', clave: require('crypto').randomUUID(), cuando: 'now', nota: 'No prende.', lugar: { dir, ref: 'Frente a la farmacia' }, dest: 'Taller de la calle 9' }); const it = sql(`select coalesce(string_agg(i.name->>'es', ',' order by i.id), '') from service_requests r join request_targets t on t.request_id = r.id join items i on i.id = t.item_id where r.user_id = '${U}' and r.mode = 'em' and r.status = 'sent' and t.business_id = 'demo-auto'`); sql(`update service_requests set status = 'cancelled', created_at = created_at - interval '2 days' where user_id = '${U}' and mode = 'em'`); return { r, it }; };
    ok(sucio.length >= 2, `el negocio de ejemplo vende ${sucio.length} servicios de grúa`);
    sql(`update items set svc_attrs = coalesce(svc_attrs, '{}'::jsonb) - 'sym' where business_id = 'demo-auto' and svc_kind = 'grua' and removed_at is null`);
    const sin = await pedir(); ok(sin.it === '', 'dos servicios de grúa sin marcar: no se manda el más barato como remolque · ' + JSON.stringify(sin).slice(0, 200));
    sql(`update items set svc_attrs = coalesce(svc_attrs, '{}'::jsonb) || (case when name->>'es' ilike '%goma%' then '{"sym":["u:ponch"]}' when name->>'es' ilike 'remolque%' then '{"sym":["u:grua"]}' else '{}' end)::jsonb where business_id = 'demo-auto' and svc_kind = 'grua' and removed_at is null`);
    const con = await pedir(); ok(/Remolque/.test(con.it) && !/goma/i.test(con.it), 'marcados: llega con el remolque, no con el cambio de goma · ' + JSON.stringify(con).slice(0, 200));
    // AUT-75 · El taller como queda al agregar los sugeridos de grúa: la recuperación, el más barato y sin marca, nunca sale como remolque.
    const marcas = sql(`select string_agg(key || '=' || coalesce(attrs->>'sym', '-'), ' ' order by subcategory_id, key) from service_templates where svc_kind = 'grua'`);
    ok(/remolque_local=\["u:grua"\]/.test(marcas) && /entrega_de_gasolina=\["u:gas"\]/.test(marcas) && /cambio_de_llanta_en_carretera=\["u:ponch"\]/.test(marcas) && /recuperacion_tras_un_accidente=-/.test(marcas) && /inflado_de_llanta=-/.test(marcas) && (marcas.match(/"u:corr"/g) || []).length === 3 && (marcas.match(/"u:llave"/g) || []).length === 2, 'cada sugerido de grúa dice para qué urgencia es · ' + marcas);
    sql(`update items set sell = false where id in (${vende.join(',')})`);
    const nuevo = (sel) => sql(`insert into items (business_id, module, section_id, name, descr, price_cents, svc_kind, svc_attrs, subcategory_id, template_id, sell, status) select 'demo-auto', 'svc', (select id from item_sections where business_id = 'demo-auto' and module = 'svc' and removed_at is null order by id limit 1), ${sel} returning id`).split('\n').filter((l) => /^\d+$/.test(l));
    const quitar = (L) => { if (L.length) sql(`update items set removed_at = now(), sell = false where id in (${L.join(',')})`); };
    const sug = nuevo(`t.name, t.descr, case when t.key = 'recuperacion_tras_un_accidente' then 7500 else 9000 + t.sort end, 'grua', t.attrs, t.subcategory_id, t.id, true, 'live' from service_templates t where t.subcategory_id = 'NEG-AUTO-34' and t.svc_kind = 'grua'`); propios.push(...sug);
    ok(sug.length === 5, 'el taller agrega los cinco sugeridos de su especialidad');
    const s1 = await pedir(); ok(/^Remolque (local|en plataforma)$/.test(s1.it), 'con los sugeridos llega un remolque, no la recuperación de $75 · ' + JSON.stringify(s1).slice(0, 200));
    sql(`update items set sell = false where id in (${sug.join(',')}) and svc_attrs ? 'sym'`);
    const s2 = await pedir(); ok(s2.it === '', 'si solo le quedan los que no son un remolque, no sale ninguno · ' + JSON.stringify(s2).slice(0, 200));
    quitar(sug);
    // Los que escribió el negocio, sin marcar: uno solo en su especialidad vale por ella; dos ya no se adivinan.
    const mio = (nom, c) => nuevo(`jsonb_build_object('es', '${nom}', 'en', '${nom}'), '{"es":"","en":""}'::jsonb, ${c}, 'grua', '{"w":"call"}'::jsonb, 'NEG-AUTO-34', null, true, 'live'`);
    const m1 = mio('Mi remolque', 8800); propios.push(...m1); const s3 = await pedir(); ok(s3.it === 'Mi remolque', 'el único suyo de esa especialidad, sin marcar, sale · ' + JSON.stringify(s3).slice(0, 200));
    const m2 = mio('Sacar de zanja', 6000); propios.push(...m2); const s4 = await pedir(); ok(s4.it === '', 'con dos suyos sin marcar, no sale el más barato · ' + JSON.stringify(s4).slice(0, 200));
    quitar([...m1, ...m2]);
    // La especialidad de auxilio en carretera es de tres urgencias: ni siendo el único se manda un servicio sin marcar por otro.
    const subs0 = sql(`select subcategory_ids::text from businesses where id = 'demo-auto'`), pedirDe = async (ek) => { const r = await llamar(p, '/emergencia', 'emergencia/acciones.ts', 'pedirEmergencia', { ek, clave: require('crypto').randomUUID(), cuando: 'now', nota: 'No prende.', lugar: { dir, ref: 'Frente a la farmacia' } }); const it = sql(`select coalesce(string_agg(i.name->>'es', ','), '') from service_requests r join request_targets t on t.request_id = r.id join items i on i.id = t.item_id where r.user_id = '${U}' and r.mode = 'em' and r.status = 'sent' and t.business_id = 'demo-auto'`); sql(`update service_requests set status = 'cancelled', created_at = created_at - interval '2 days' where user_id = '${U}' and mode = 'em'`); return { r, it }; };
    try {
      sql(`update businesses set subcategory_ids = array_append(subcategory_ids, 'NEG-AUTO-35') where id = 'demo-auto' and not 'NEG-AUTO-35' = any(subcategory_ids)`);
      const m3 = nuevo(`'{"es":"Corriente","en":"Jump"}'::jsonb, '{"es":"","en":""}'::jsonb, 4500, 'grua', '{"w":"call"}'::jsonb, 'NEG-AUTO-35', null, true, 'live'`); propios.push(...m3);
      const s5 = await pedirDe('u:gas'); ok(s5.it === '', 'un paso de corriente sin marcar no sale como entrega de gasolina · ' + JSON.stringify(s5).slice(0, 200));
      sql(`update items set svc_attrs = svc_attrs || '{"sym":["u:corr"]}'::jsonb where id = ${m3[0]}`);
      const s6 = await pedirDe('u:corr'); ok(s6.it === 'Corriente', 'y marcado, sale para lo suyo · ' + JSON.stringify(s6).slice(0, 200)); quitar(m3);
    } finally { sql(`update businesses set subcategory_ids = '${subs0}'::text[] where id = 'demo-auto'`); }
    console.log(`  ✓ autos-segunda: OK (${n})`);
  } finally {
    if (propios.length) sql(`update items set removed_at = coalesce(removed_at, now()), sell = false where id in (${propios.join(',')})`);
    if (vende.length) sql(`update items set sell = true where id in (${vende.join(',')})`);
    for (const l of sucio) { const i = l.indexOf('~'); sql(`update items set svc_attrs = $x$${l.slice(i + 1)}$x$::jsonb where id = ${l.slice(0, i)}`); }
    sql(`update service_requests set status = 'cancelled' where user_id = '${U}' and status in ('sent', 'answered'); update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${U}' and status = 'confirmed'; update user_addresses set removed_at = now() where user_id = '${U}' and removed_at is null`);
    await br.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
