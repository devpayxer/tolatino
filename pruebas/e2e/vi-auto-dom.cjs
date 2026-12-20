// Auto C1 (19 dic) · El Booking de un servicio de Auto A DOMICILIO, el SERVIDOR (lib/visitas.ts enviarVisita con lib/lugar-auto.ts lugarDe, lugarCita y
// lugarMio; lib/citas-panel.ts y lib/citas.ts). Por petición directa a las acciones del servidor (la pantalla todavía no pide el lugar):
//   1. Sin lugar: se rechaza («Dinos dónde está tu carro.») y no queda nada.
//   2. Una dirección de otra cuenta: se rechaza y no queda nada.
//   3. Fuera de la zona del taller, con depósito: se rechaza por la zona ANTES de la tarjeta; no queda cita, ni cobro, ni retención.
//   4. Dentro de la zona: la cita ocupa una franja de 2 h (empieza en hora par), details lleva dom = true y NADA de la dirección, y la dirección, la
//      referencia y el punto van en sus columnas (address_text, address_ref, address_geom). Las horas que ve la pantalla son franjas (dom = true).
//   5. El negocio la ve: pendiente, solo la zona y las millas (sin la calle); confirmada, la dirección exacta. El cliente ve la suya.
//   6. El mismo servicio en el taller y un servicio de Hogar reservan igual que antes (Auto: lo que dura y sin dom; Hogar: franja de 2 h y su casa).
// Pensada para una base recién sembrada: crea su cliente (teléfono 555 libre), su vehículo, sus direcciones y su casa; el servicio «Cambio de aceite» del
// taller de la semilla pasa a domicilio solo durante la prueba y el depósito del taller se sube solo en el paso 3: los dos vuelven a como estaban, y las
// citas de la corrida quedan canceladas (nada se borra).
// Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=… node pruebas/e2e/vi-auto-dom.cjs (con un servidor de desarrollo o el construido).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const crypto = require('crypto'); const fs = require('fs'); const { execSync } = require('child_process');
const B = ENT.B, T = 'taller-hermanos-pena', DUENO = '5705550211', H = 'plomeria-rodriguez';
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
const dir = (u, street, lat, lng) => sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality) values ('${u}', 'otra', '${street}', '18201', st_setsrid(st_point(${lng}, ${lat}), 4326)::geography, 'punto') returning id`).split('\n')[0];

(async () => {
  const item = sql(`select id from items where business_id = '${T}' and name->>'es' = 'Cambio de aceite' and removed_at is null limit 1`);
  const attrs0 = sql(`select coalesce(svc_attrs::text, 'null') from items where id = ${item}`);
  const dep0 = sql(`select deposit_cents from booking_policies where business_id = '${T}'`);
  const depH = sql(`select coalesce((select deposit_cents::text from booking_policies where business_id = '${H}'), '')`);
  const hItem = sql(`select id from items where business_id = '${H}' and module = 'svc' and name->>'es' = 'Inodoro que corre o gotea' and removed_at is null limit 1`);
  const [bLat, bLng] = sql(`select st_y(geo::geometry) || '|' || st_x(geo::geometry) from businesses where id = '${T}'`).split('|').map(Number);
  const [hLat, hLng] = sql(`select st_y(geo::geometry) || '|' || st_x(geo::geometry) from businesses where id = '${H}'`).split('|').map(Number);
  const tel = telPropio(), tel2 = telPropio();
  const yo = sql(`insert into users (phone, first_name, last_name) values ('+1${tel}', 'Prueba', 'AutoDom') returning id`).split('\n')[0];
  const otraCuenta = sql(`insert into users (phone, first_name, last_name) values ('+1${tel2}', 'Prueba', 'OtraCuenta') returning id`).split('\n')[0];
  sql(`insert into user_vehicles (user_id, year, make, model, veh_type, size, is_default) values ('${yo}', 2018, 'honda', 'Civic', 's', 's', true)`);
  const marca = crypto.randomBytes(3).toString('hex');
  const calle = `${100 + crypto.randomInt(800)} Dom ${marca} St`;
  const dentro = dir(yo, calle, bLat + 0.01, bLng), lejos = dir(yo, `9 Lejos ${marca} St`, bLat + 0.6, bLng), ajena = dir(otraCuenta, `5 Ajena ${marca} St`, bLat + 0.01, bLng);
  const casaDir = dir(yo, `7 Casa ${marca} St`, hLat + 0.01, hLng);
  sql(`insert into user_homes (user_id, address_id, tenure, is_default) values ('${yo}', '${casaDir}', 'dueno', true)`);
  // La base como estaba (también si el proceso se corta): el servicio y el depósito del taller; lo de la corrida, cancelado y quitado (nada se borra).
  let restaurado = false;
  const restaurar = () => {
    if (restaurado) return; restaurado = true;
    sql(`update items set svc_attrs = '${attrs0.replace(/'/g, "''")}'::jsonb where id = ${item}`);
    sql(`update booking_policies set deposit_cents = ${dep0} where business_id = '${T}'`);
    if (depH) sql(`update booking_policies set deposit_cents = ${depH} where business_id = '${H}'`);
    sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${yo}' and status in ('pending', 'confirmed')`);
    sql(`update user_vehicles set removed_at = now() where user_id = '${yo}' and removed_at is null`);
    sql(`update user_homes set removed_at = now() where user_id = '${yo}' and removed_at is null`);
    sql(`update user_addresses set removed_at = now() where user_id in ('${yo}', '${otraCuenta}') and removed_at is null`);
  };
  process.on('exit', restaurar);
  for (const sg of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sg, () => process.exit(130));
  const br = await chromium.launch(); const ctx = await br.newContext(); const p = await ctx.newPage();
  try {
    console.log('Auto · reservar un servicio a domicilio (servidor)');
    sql(`update items set svc_attrs = coalesce(svc_attrs, '{}'::jsonb) || '{"w":"dom"}'::jsonb where id = ${item}`);
    await entrar(p, tel);
    await p.goto(B + `/n/${T}/visita?s=${item}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    const HORAS = idDe('horasDeVisita', 'visita/acciones'), PEDIR = idDe('pedirVisita', 'visita/acciones');
    // Cada grupo de opciones del servicio es obligatorio: la primera opción de cada uno.
    const opts = Object.fromEntries(Array.from({ length: Number(sql(`select jsonb_array_length(coalesce(svc_opts, '[]'::jsonb)) from items where id = ${item}`)) }, (_, k) => [String(k), 0]));
    const q = { svc: item, opts, adds: [], z: null, w: null };
    const libre = async (neg, qq) => { for (let i = 1; i < 14; i++) { const h = await accion(p, HORAS, [neg, qq, i, null]); const s = h && h.sl && h.sl.find((x) => x.free); if (s) return { i, m: s.m, h }; } return null; };
    const hueco = await libre(T, q);
    if (!hueco) throw new Error('el taller no tiene franjas libres');
    ok(hueco.h.dom === true && hueco.h.sl.every((x) => x.m % 120 === 0), 'la pantalla recibe franjas de 2 h (dom) para el servicio a domicilio');
    const base = (extra) => ({ ...q, i: hueco.i, m: hueco.m, clave: crypto.randomUUID(), sms: false, ...extra });
    const cuenta = () => sql(`select (select count(*) from operations where user_id = '${yo}') || '|' || (select count(*) from payments where user_id = '${yo}')`);

    // 1. Sin lugar.
    const r1 = await accion(p, PEDIR, [T, base({})]);
    ok(r1 && r1.ok === false && /dónde está tu carro/.test(r1.msg.es), `sin lugar se rechaza (${r1 && r1.msg && r1.msg.es})`);
    ok(cuenta() === '0|0', 'y no queda nada');
    // 2. Una dirección de otra cuenta.
    const r2 = await accion(p, PEDIR, [T, base({ lugar: { dir: ajena } })]);
    ok(r2 && r2.ok === false && /no existe/.test(r2.msg.es), `una dirección de otra cuenta se rechaza (${r2 && r2.msg && r2.msg.es})`);
    ok(cuenta() === '0|0', 'y no queda nada');
    // 3. Fuera de zona, con depósito: la zona se mira antes que la tarjeta.
    sql(`update booking_policies set deposit_cents = 2000 where business_id = '${T}'`);
    const r3 = await accion(p, PEDIR, [T, base({ lugar: { dir: lejos } })]);
    sql(`update booking_policies set deposit_cents = ${dep0} where business_id = '${T}'`);
    ok(r3 && r3.ok === false && /fuera de la zona/.test(r3.msg.es) && !r3.tarjeta, `fuera de la zona se rechaza antes de la tarjeta (${r3 && r3.msg && r3.msg.es})`);
    ok(cuenta() === '0|0', 'no queda cita ni cobro ni retención');

    // 4. Dentro de la zona.
    const r4 = await accion(p, PEDIR, [T, base({ lugar: { dir: dentro, ref: `Frente al garaje ${marca}`, extra: 'x' } })]);
    ok(r4 && r4.ok === true && /^C-/.test(r4.numero), `dentro de la zona se reserva (${r4 && (r4.numero || r4.msg && r4.msg.es)})`);
    const C = r4 && r4.numero;
    const g = JSON.parse(sql(`select json_build_object('dur', duration_min, 'm', extract(hour from scheduled_at at time zone 'America/New_York') * 60 + extract(minute from scheduled_at at time zone 'America/New_York'), 'dom', details->'dom', 'det', details::text,
      'txt', address_text, 'ref', address_ref, 'geo', address_geom is not null) from operations where number = '${C}'`) || '{}');
    ok(g.dur === 120 && g.m % 120 === 0, `la cita ocupa una franja de 2 h (${g.dur} min)`);
    ok(g.dom === true, 'details lleva dom = true');
    ok(g.det && !g.det.includes(marca) && !/street|calle|"lat"|"lng"|addr/i.test(g.det), 'details no lleva la dirección, la referencia ni el punto');
    ok(g.txt && g.txt.includes(calle) && g.ref === `Frente al garaje ${marca}` && g.geo === true, 'la dirección, la referencia y el punto van en sus columnas');

    // 5. El negocio: pendiente, solo la zona; confirmada, la dirección. El cliente ve la suya.
    const ctx2 = await br.newContext(); const d = await ctx2.newPage();
    await entrar(d, DUENO);
    const verPanel = async () => { await d.goto(B + `/panel/${T}/hoy?det=cita:${C}`, { waitUntil: 'domcontentloaded', timeout: 180000 }); await d.getByText(/DÓNDE ESTÁ EL CARRO|WHERE THE CAR IS/).first().waitFor({ timeout: 45000 }).catch(() => undefined); return d.content(); };
    const h1 = await verPanel();
    ok(/DÓNDE ESTÁ EL CARRO|WHERE THE CAR IS/.test(h1) && !h1.includes(calle) && !h1.includes(marca), 'pendiente, el negocio ve la zona y no la dirección');
    sql(`update operations set status = 'confirmed', confirmed_at = now(), answered_at = now() where number = '${C}'`);
    const h2 = await verPanel();
    ok(h2.includes(calle) && h2.includes(`Frente al garaje ${marca}`), 'confirmada, el negocio ve la dirección y la referencia');
    await ctx2.close();
    await p.goto(B + `/cita/${C}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await p.getByText(calle).first().waitFor({ timeout: 90000 }).catch(() => undefined);
    ok((await p.content()).includes(calle), 'el cliente ve dónde está su carro en su cita');

    // 6. El mismo servicio en el taller y Hogar: igual que antes.
    sql(`update items set svc_attrs = '${attrs0.replace(/'/g, "''")}'::jsonb where id = ${item}`);
    await p.goto(B + `/n/${T}/visita?s=${item}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    const qt = { ...q, w: 'espera' }, ht = await libre(T, qt);
    const r6 = ht && await accion(p, PEDIR, [T, { ...qt, i: ht.i, m: ht.m, clave: crypto.randomUUID(), sms: false, lugar: { dir: dentro } }]);
    const g6 = r6 && r6.ok ? JSON.parse(sql(`select json_build_object('dur', duration_min, 'dom', details ? 'dom', 'geo', address_geom is not null, 'w', details->>'w') from operations where number = '${r6.numero}'`)) : {};
    ok(ht && ht.h.dom === false && r6 && r6.ok === true && g6.dur !== 120 && g6.dom === false && g6.geo === false && g6.w === 'espera', `en el taller reserva igual que antes, sin lugar aunque lo mande (${r6 && (r6.numero || r6.msg && r6.msg.es)})`);
    // Sin depósito durante la prueba (sin tarjeta de prueba): se mira la franja, la casa y que no haya lugar del carro.
    if (depH) sql(`update booking_policies set deposit_cents = 0 where business_id = '${H}'`);
    await p.goto(B + `/n/${H}/visita?s=${hItem}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    const qh = { svc: hItem, opts: {}, adds: [], z: null, w: null }, hh = await libre(H, qh);
    const r7 = hh && await accion(p, PEDIR, [H, { ...qh, i: hh.i, m: hh.m, clave: crypto.randomUUID(), sms: false, acceso: 'casa' }]);
    const g7 = r7 && r7.ok ? JSON.parse(sql(`select json_build_object('dur', duration_min, 'dom', details ? 'dom', 'casa', details#>>'{casa,dir}', 'win', details->'win', 'geo', address_geom is not null) from operations where number = '${r7.numero}'`)) : {};
    ok(hh && hh.h.dom === true && r7 && r7.ok === true && g7.dur === 120 && g7.dom === false && (g7.casa || '').includes(`7 Casa ${marca} St`) && g7.win === hh.m + 120 && g7.geo === false,
      `Hogar reserva igual que antes: franja de 2 h con su casa (${r7 && (r7.numero || r7.msg && r7.msg.es)})`);
  } catch (e) { fallas++; console.log('  ✗ excepción:', (e && e.stack) || e); }
  restaurar();
  await br.close();
  console.log(`\n${fallas ? '✗' : '✓'} vi-auto-dom: ${n - fallas}/${n}`);
  process.exit(fallas ? 1 : 0);
})();
