// Auto C1 (19 dic) · El PRE-ESTIMADO de un servicio de Auto A DOMICILIO, el SERVIDOR (lib/solicitudes.ts pedirPre y solicitudPanel con
// lib/lugar-auto.ts lugarDe y lugarCita; lib/visitas.ts al reservar con él). Por petición directa a las acciones del servidor (como vi-auto-dom):
//   1. Fuera de la zona del taller: se rechaza y no queda nada.
//   2. Dentro: la solicitud guarda la dirección, la referencia y el punto en sus columnas (address_*) y form no lleva la dirección.
//   3. El negocio ve la zona aproximada y las millas, nunca la dirección.
//   4. El negocio responde con un rango y el cliente reserva con él: la cita nace con el lugar en sus columnas; pendiente, el negocio sigue sin la
//      dirección; confirmada, la ve (en la cita y en el pre-estimado) y la vista de solo lectura del equipo no.
// Pensada para una base recién sembrada: crea su cliente (teléfono 555 libre), su vehículo, sus direcciones y su foto; el servicio «Pastillas de freno»
// del taller de la semilla pasa a domicilio solo durante la prueba y vuelve a como estaba; lo de la corrida queda cancelado (nada se borra).
// Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=… node pruebas/e2e/pre-auto-dom.cjs (con un servidor de desarrollo o el construido).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const crypto = require('crypto'); const fs = require('fs'); const { execSync } = require('child_process');
const B = ENT.B, T = 'taller-hermanos-pena', DUENO = '5705550211', LECTURA = '5705550693';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
let n = 0, fallas = 0; const ok = (x, m) => { n++; if (x) console.log('  ✓', m); else { fallas++; console.log('  ✗', m); } };
const telPropio = () => { for (let i = 0; i < 300; i++) { const t = '570555' + String(crypto.randomInt(10000)).padStart(4, '0'); if (!require('../lib/telefonos-fijos.cjs').esFijo(t) && sql(`select count(*) from users where phone = '+1${t}'`) === '0') return t; } throw new Error('no hay un teléfono 555 libre'); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar', { waitUntil: 'domcontentloaded', timeout: 180000 }); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const MANI = ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json';
const idDe = (nombre, archivo) => {
  const M = JSON.parse(fs.readFileSync(MANI, 'utf8')).node;
  const e = Object.entries(M).find(([, v]) => v.exportedName === nombre && (!archivo || JSON.stringify(v).includes(archivo)));
  if (!e) throw new Error('acción sin id: ' + nombre); return e[0];
};
const accion = async (p, id, args) => {
  const r = await p.evaluate(async ([id, args]) => { const x = await fetch(location.pathname + location.search, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) }); return { st: x.status, t: await x.text() }; }, [id, args]);
  const l = r.t.split('\n').find((x) => /^1:/.test(x));
  try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; }
};
const servido = async (p, url) => p.evaluate(async (u) => (await fetch(u)).text(), url);
const dir = (u, street, lat, lng) => sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality) values ('${u}', 'otra', '${street}', '18201', st_setsrid(st_point(${lng}, ${lat}), 4326)::geography, 'punto') returning id`).split('\n')[0];

(async () => {
  const item = sql(`select id from items where business_id = '${T}' and name->>'es' = 'Pastillas de freno' and svc_kind = 'desde' and removed_at is null limit 1`);
  const attrs0 = sql(`select coalesce(svc_attrs::text, 'null') from items where id = ${item}`);
  const dep0 = sql(`select deposit_cents from booking_policies where business_id = '${T}'`);
  const [bLat, bLng] = sql(`select st_y(geo::geometry) || '|' || st_x(geo::geometry) from businesses where id = '${T}'`).split('|').map(Number);
  const tel = telPropio();
  const yo = sql(`insert into users (phone, first_name, last_name, is_test) values ('+1${tel}', 'Prueba', 'PreDom', true) returning id`).split('\n')[0];
  sql(`insert into user_vehicles (user_id, year, make, model, veh_type, size, is_default) values ('${yo}', 2017, 'toyota', 'Corolla', 's', 's', true)`);
  const marca = crypto.randomBytes(3).toString('hex'), calle = `${100 + crypto.randomInt(800)} Pre ${marca} St`, REF = `Junto al buzón ${marca}`;
  const dentro = dir(yo, calle, bLat + 0.01, bLng), lejos = dir(yo, `9 Lejos ${marca} St`, bLat + 0.6, bLng);
  const foto = () => sql(`insert into media (owner_kind, owner_id, url, uploaded_by, status) values ('user', '${yo}', '/pre-auto-dom-' || gen_random_uuid() || '.jpg', '${yo}', 'visible') returning id`).split('\n')[0];
  sql(`insert into staff_mfa_pruebas (phone, note) values ('+1${LECTURA}', 'pre-auto-dom · equipo en solo lectura') on conflict do nothing`);
  require('../lib/negocio-nuevo.cjs').equipo(LECTURA);
  let restaurado = false;
  const restaurar = () => {
    if (restaurado) return; restaurado = true;
    sql(`update items set svc_attrs = '${attrs0.replace(/'/g, "''")}'::jsonb where id = ${item}`);
    sql(`update booking_policies set deposit_cents = ${dep0} where business_id = '${T}'`);
    sql(`update service_requests set status = 'cancelled', updated_at = now() where user_id = '${yo}' and status in ('sent', 'answered')`);
    sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${yo}' and status in ('pending', 'confirmed')`);
    sql(`update user_vehicles set removed_at = now() where user_id = '${yo}' and removed_at is null`);
    sql(`update user_addresses set removed_at = now() where user_id = '${yo}' and removed_at is null`);
    sql(`update sessions set signed_out_at = now() where user_id = '${yo}' and signed_out_at is null`);
  };
  process.on('exit', restaurar);
  for (const sg of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sg, () => process.exit(130));
  const br = await chromium.launch(); const p = await (await br.newContext()).newPage();
  try {
    console.log('Auto · pre-estimado de un servicio a domicilio (servidor)');
    sql(`update items set svc_attrs = coalesce(svc_attrs, '{}'::jsonb) || '{"w":"dom"}'::jsonb where id = ${item}`);
    await entrar(p, tel);
    await p.goto(B + `/n/${T}/preestimado?s=${item}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    const PEDIR = idDe('pedirPreEstimado', 'preestimado/acciones');
    const base = (extra) => ({ negocio: T, svc: item, nota: 'Chillan los frenos al parar y vibra el volante.', cuando: 'sem', luces: [], fotos: [foto()], clave: crypto.randomUUID(), ...extra });
    const cuenta = () => sql(`select count(*) from service_requests where user_id = '${yo}'`);

    // 1. Fuera de la zona.
    const r1 = await accion(p, PEDIR, [base({ lugar: { dir: lejos } })]);
    ok(r1 && r1.ok === false && /fuera de la zona/.test(r1.msg.es), `fuera de la zona se rechaza (${r1 && r1.msg && r1.msg.es})`);
    ok(cuenta() === '0', 'y no queda nada guardado');

    // 2. Dentro de la zona.
    const r2 = await accion(p, PEDIR, [base({ lugar: { dir: dentro, ref: REF } })]);
    ok(r2 && r2.ok === true && /^P-\d+$/.test(r2.numero), `dentro de la zona se pide (${r2 && (r2.numero || r2.msg && r2.msg.es)})`);
    const P = r2 && r2.numero;
    const s = JSON.parse(sql(`select json_build_object('txt', address_text, 'ref', address_ref, 'geo', address_geom is not null, 'form', form::text) from service_requests where number = '${P}'`) || '{}');
    ok(s.txt && s.txt.includes(calle) && s.ref === REF && s.geo === true, 'la dirección, la referencia y el punto van en las columnas de la solicitud');
    ok(s.form && !s.form.includes(marca) && !/street|"lat"|"lng"|lugar|addr/i.test(s.form), 'form no lleva la dirección, la referencia ni el punto');

    // 3. El negocio: zona y millas, no la dirección.
    const d = await (await br.newContext()).newPage(); await entrar(d, DUENO);
    await d.goto(B + `/panel/${T}/hoy`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    const h1 = await servido(d, `/panel/${T}/hoy?det=sol:${P}`);
    ok(h1.includes(P) && /DÓNDE ESTÁ EL CARRO/.test(h1) && /Zona aproximada/.test(h1) && /\d+(\.\d)? mi/.test(h1), 'el negocio ve la zona aproximada y las millas');
    ok(!h1.includes(calle) && !h1.includes(marca), 'y no la dirección ni la referencia');

    // 4. Responde con un rango; el cliente reserva con él.
    const RESP = idDe('solicitudResponder', 'acciones-solicitudes');
    const rr = await accion(d, RESP, [T, P, { que: 'rng', lo: 18000, hi: 26000, inc: ['Pastillas delanteras'], chg: [], nota: '', visita: null, dias: null }]);
    ok(rr && rr.ok === true, `el negocio responde con un rango (${JSON.stringify(rr)})`);
    sql(`update booking_policies set deposit_cents = 0 where business_id = '${T}'`);
    await p.goto(B + `/n/${T}/visita?s=${item}&pre=${P}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    const HORAS = idDe('horasDeVisita', 'visita/acciones'), VISITA = idDe('pedirVisita', 'visita/acciones');
    const opts = Object.fromEntries(Array.from({ length: Number(sql(`select jsonb_array_length(coalesce(svc_opts, '[]'::jsonb)) from items where id = ${item}`)) }, (_, k) => [String(k), 0]));
    const q = { svc: item, opts, adds: [], z: null, w: null };
    let hueco = null; for (let i = 1; i < 14 && !hueco; i++) { const h = await accion(p, HORAS, [T, q, i, null]); const x = h && h.sl && h.sl.find((y) => y.free); if (x) hueco = { i, m: x.m }; }
    if (!hueco) throw new Error('el taller no tiene franjas libres');
    // S-107 · Con cotización, la petición dice lo que la persona vio. Una pantalla vieja (sin decirlo) o con otro tope no reserva.
    const pide = (visto) => accion(p, VISITA, [T, { ...q, i: hueco.i, m: hueco.m, clave: crypto.randomUUID(), sms: false, pre: P, ...(visto ? { visto } : {}) }]);
    const citas = () => sql(`select count(*) from operations where user_id = '${yo}'`);
    const sinVer = await pide(null), otro = await pide({ total: 18000, dep: 0, hasta: 25000 });
    ok([sinVer, otro].every((r) => r && r.ok === false && /El precio cambió: ahora es \$180–\$260/.test(r.msg.es)) && citas() === '0', 'sin decir lo que vio, o con otro tope, no se reserva y se le dice el rango');
    const rv = await pide({ total: 18000, dep: 0, hasta: 26000 });
    ok(rv && rv.ok === true && /^C-/.test(rv.numero), `reserva con el pre-estimado (${rv && (rv.numero || rv.msg && rv.msg.es)})`);
    const C = rv && rv.numero;
    const g = JSON.parse(sql(`select json_build_object('txt', address_text, 'ref', address_ref, 'geo', address_geom is not null, 'det', details::text, 'st', status) from operations where number = '${C}'`) || '{}');
    ok(g.txt && g.txt.includes(calle) && g.ref === REF && g.geo === true && g.det && !g.det.includes(marca), 'la cita nace con el lugar en sus columnas y nada en details');
    const h2 = await servido(d, `/panel/${T}/hoy?det=sol:${P}`);
    ok(g.st === 'confirmed' || !h2.includes(calle), 'sin cita confirmada, el pre-estimado sigue sin la dirección');
    sql(`update operations set status = 'confirmed', confirmed_at = now(), answered_at = now() where number = '${C}'`);
    const h3 = await servido(d, `/panel/${T}/hoy?det=cita:${C}`), h4 = await servido(d, `/panel/${T}/hoy?det=sol:${P}`);
    ok(h3.includes(calle) && h3.includes(REF) && h4.includes(calle), 'confirmada, el negocio ve la dirección exacta (en la cita y en el pre-estimado)');
    const e = await (await br.newContext()).newPage(); await entrar(e, LECTURA);
    const he = await servido(e, `/panel/${T}/hoy?det=cita:${C}&equipo=1`), hs = await servido(e, `/panel/${T}/hoy?det=sol:${P}&equipo=1`);
    ok(he.includes(C) && he.includes('VISTA DEL EQUIPO'), 'el equipo abre la cita en solo lectura');
    ok(!he.includes(calle) && !he.includes(marca) && !hs.includes(calle) && !hs.includes(marca), 'el equipo en solo lectura no ve la dirección ni la referencia');
  } catch (e) { fallas++; console.log('  ✗ excepción:', (e && e.stack) || e); }
  restaurar();
  await br.close();
  console.log(`\n${fallas ? '✗' : '✓'} pre-auto-dom: ${n - fallas}/${n}`);
  process.exit(fallas ? 1 : 0);
})();
