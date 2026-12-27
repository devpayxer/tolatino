// B3a (19 dic) · La reserva por servicio de Auto, el SERVIDOR (lib/visitas.ts enviarVisita, lib/catalogo-sub.ts askServicio y respuestasDe,
// lib/oficios-publico.ts guardarVehiculo, lib/citas-panel.ts). Por petición directa a las acciones del servidor (la pantalla todavía no lo pide):
//   1. Un servicio cuyo perfil pide fotos, sin fotos: se rechaza ANTES de la tarjeta (con depósito, el mensaje es el de la foto, no el de la tarjeta) y no queda
//      cita ni cobro ni retención.
//   2. Una respuesta con un teléfono se rechaza.
//   3. Un VIN inválido se rechaza; placa y VIN válidos se guardan con el vehículo.
//   4. Las respuestas se guardan con la pregunta copiada de la plantilla (no la que mande el cliente) y «va por seguro» queda en la cita.
//   5. El negocio ve las respuestas en el detalle de su cita; otro negocio no. El perfil de NEG-AUTO-16 no pide placa ni VIN (ask.vin «no»):
//      no se copian a la cita y el negocio no los ve (la copia solo se guarda con ask.vin «req» u «opt»).
//   6. Un servicio sin subcategoría reserva igual que hoy (sin fotos, sin respuestas).
// Precondiciones propias (corre dos veces seguidas): su cliente (teléfono 555 libre) y sus vehículos; el servicio «Diagnóstico con escáner» del taller de
// la semilla se cuelga de la subcategoría NEG-AUTO-16 solo durante la prueba y el depósito del taller se sube solo en el paso 1: los dos vuelven a como
// estaban, y las citas de la corrida quedan canceladas (nada se borra).
// Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=… node pruebas/e2e/vi-auto-ask.cjs (con un servidor de desarrollo o el construido).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const crypto = require('crypto'); const fs = require('fs'); const { execSync } = require('child_process');
const B = ENT.B, T = 'taller-hermanos-pena', DUENO = '5705550211';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
let n = 0, fallas = 0; const ok = (x, m) => { n++; if (x) console.log('  ✓', m); else { fallas++; console.log('  ✗', m); } };
const telPropio = () => { for (let i = 0; i < 300; i++) { const t = '570555' + String(crypto.randomInt(10000)).padStart(4, '0'); if (!require('../lib/telefonos-fijos.cjs').esFijo(t) && sql(`select count(*) from users where phone = '+1${t}'`) === '0') return t; } throw new Error('no hay un teléfono 555 libre'); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar', { waitUntil: 'domcontentloaded', timeout: 180000 }); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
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

(async () => {
  const item = sql(`select id from items where business_id = '${T}' and name->>'es' = 'Diagnóstico con escáner' and removed_at is null limit 1`);
  const antes = sql(`select coalesce(subcategory_id, '') || '|' || coalesce(template_id::text, '') from items where id = ${item}`);
  const dep0 = sql(`select deposit_cents from booking_policies where business_id = '${T}'`);
  const tpl = sql(`select id from service_templates where subcategory_id = 'NEG-AUTO-16' and jsonb_array_length(questions) > 0 order by id limit 1`);
  const preguntaEs = sql(`select questions->0->>'es' from service_templates where id = ${tpl}`);
  // Otro negocio de la semilla, con su dueño (distinto del taller y de su dueño): la prueba no da por hecho ninguna cuenta fija.
  const [otro, otroTel] = (sql(`select b.id || '|' || substr(u.phone, 3) from businesses b join business_members m on m.business_id = b.id and m.kind = 'owner' and m.status = 'active' join users u on u.id = m.user_id
    where b.status = 'active' and b.id <> '${T}' and u.phone <> '+1${DUENO}' and u.phone like '+1570555____' order by b.id limit 1`) || '|').split('|');
  const tel = telPropio();
  const yo = sql(`insert into users (phone, first_name, last_name) values ('+1${tel}', 'Prueba', 'AutoAsk') returning id`).split('\n')[0];
  sql(`insert into user_vehicles (user_id, year, make, model, veh_type, size, is_default) values ('${yo}', 2018, 'honda', 'Civic', 's', 's', true)`);
  // La base como estaba (también si el proceso se corta): el servicio y el depósito del taller; lo de la corrida, cancelado y quitado (nada se borra);
  // las fotos de la corrida (con una dirección que no existe) dejan de estar visibles.
  let restaurado = false;
  const restaurar = () => {
    if (restaurado) return; restaurado = true;
    const [sub, tp] = antes.split('|');
    sql(`update items set subcategory_id = ${sub ? `'${sub}'` : 'null'}, template_id = ${tp || 'null'} where id = ${item}`);
    sql(`update booking_policies set deposit_cents = ${dep0} where business_id = '${T}'`);
    sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${yo}' and status in ('pending', 'confirmed')`);
    sql(`update user_vehicles set removed_at = now() where user_id = '${yo}' and removed_at is null`);
    sql(`update media set status = 'removed' where uploaded_by = '${yo}' and status <> 'removed'`);
  };
  process.on('exit', restaurar);
for (const sg of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sg, () => process.exit(130));
  const br = await chromium.launch(); const ctx = await br.newContext(); const p = await ctx.newPage();
  try {
    console.log('Auto · reservar con lo que pide el servicio (servidor)');
    sql(`update items set subcategory_id = 'NEG-AUTO-16', template_id = ${tpl} where id = ${item}`);
    await entrar(p, tel);
    await p.goto(B + `/n/${T}/visita?s=${item}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    const HORAS = idDe('horasDeVisita', 'visita/acciones'), PEDIR = idDe('pedirVisita', 'visita/acciones'), VEH = idDe('vehiculoGuardar', 'acciones-oficio');
    const q = { svc: item, opts: {}, adds: [], z: null, w: 'espera' };
    let hueco = null;
    for (let i = 1; i < 14 && !hueco; i++) { const h = await accion(p, HORAS, [T, q, i, null]); const s = h && h.sl && h.sl.find((x) => x.free); if (s) hueco = { i, m: s.m }; }
    if (!hueco) throw new Error('el taller no tiene horas libres');
    const base = (extra) => ({ ...q, i: hueco.i, m: hueco.m, clave: crypto.randomUUID(), sms: false, ...extra });
    const cuenta = () => sql(`select (select count(*) from operations where user_id = '${yo}') || '|' || (select count(*) from payments where user_id = '${yo}')`);

    // 1. Fotos obligatorias, sin fotos, con depósito: la foto se pide antes que la tarjeta; no queda nada.
    sql(`update booking_policies set deposit_cents = 2000 where business_id = '${T}'`);
    const r1 = await accion(p, PEDIR, [T, base({})]);
    sql(`update booking_policies set deposit_cents = ${dep0} where business_id = '${T}'`);
    ok(r1 && r1.ok === false && /foto/.test(r1.msg.es) && !r1.tarjeta, `sin fotos se rechaza antes de la tarjeta (${r1 && r1.msg && r1.msg.es})`);
    ok(cuenta() === '0|0', 'no queda cita ni cobro ni retención');

    // 3. El vehículo: VIN inválido no; placa y VIN válidos sí.
    const v1 = await accion(p, VEH, [{ year: 2003, make: 'honda', model: 'Accord', size: 's', vin: '1HGCM82633A004353' }]);
    ok(v1 && v1.ok === false && /VIN/.test(v1.msg.es), 'un VIN inválido se rechaza');
    const v2 = await accion(p, VEH, [{ year: 2003, make: 'honda', model: 'Accord', size: 's', placa: 'abc-1234', vin: '1hgcm82633a004352' }]);
    ok(v2 && v2.ok === true && v2.lista[0].placa === 'ABC1234' && v2.lista[0].vin === '1HGCM82633A004352', 'placa y VIN válidos se guardan (en mayúsculas) y misVehiculos los devuelve');

    const foto = sql(`insert into media (owner_kind, owner_id, url, uploaded_by, status) values ('user', '${yo}', '/prueba/vi-auto-ask.jpg', '${yo}', 'visible') returning id`).split('\n')[0];
    // 2. Una respuesta con teléfono se rechaza.
    const r2 = await accion(p, PEDIR, [T, base({ fotos: [foto], resp: ['Llámame al 570 555 1234'] })]);
    ok(r2 && r2.ok === false && /teléfono/.test(r2.msg.es), 'una respuesta con teléfono se rechaza');
    ok(cuenta() === '0|0', 'y no queda nada');

    // 4. Las respuestas con la pregunta de la plantilla (la que manda el cliente no cuenta) y «va por seguro».
    const marca = `Faro izquierdo ${crypto.randomBytes(4).toString('hex')}`;
    const r4 = await accion(p, PEDIR, [T, base({ fotos: [foto], resp: [marca, 'de más'], seguro: true, preguntas: [{ es: 'FALSA', en: 'FAKE' }] })]);
    ok(r4 && r4.ok === true && /^C-/.test(r4.numero), `con foto y respuesta se reserva (${r4 && (r4.numero || r4.msg && r4.msg.es)})`);
    const C = r4 && r4.numero;
    const g = JSON.parse(sql(`select json_build_object('a', customer_answers, 'seg', details->'seguro', 'veh', details#>>'{veh,id}', 'placa', details#>>'{veh,placa}', 'copia', coalesce(customer_plate, customer_vin)) from operations where number = '${C}'`) || '{}');
    const Pq = JSON.parse(sql(`select questions::text from service_templates where id = ${tpl}`));
    ok(Array.isArray(g.a) && g.a.length === Math.min(2, Pq.length) && g.a[0].a === marca && g.a.every((x, k) => x.q.es === Pq[k].es && x.q.es !== 'FALSA'),
      `las respuestas se guardan por posición con la pregunta copiada de la plantilla («${preguntaEs}»), no la que manda el cliente`);
    ok(g.seg === true, '«va por seguro» queda en la cita');
    ok(g.veh && !g.placa && !g.copia && !sql(`select details::text from operations where number = '${C}'`).includes('ABC1234'), 'con un perfil que no pide placa ni VIN no se copian a la cita (solo el id del vehículo)');

    // 5. El negocio la ve; otro negocio no.
    const ctx2 = await br.newContext(); const d = await ctx2.newPage();
    await entrar(d, DUENO);
    await d.goto(B + `/panel/${T}/hoy?det=cita:${C}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await d.getByText(marca).first().waitFor({ timeout: 90000 }).catch(() => undefined);
    const h1 = await d.content();
    ok(h1.includes(marca) && !h1.includes('ABC1234') && !h1.includes('1HGCM82633A004352'), 'el negocio ve la respuesta y no ve placa ni VIN que el perfil no pide');
    await ctx2.close();
    if (otro && otroTel) {
      const ctx3 = await br.newContext(); const o = await ctx3.newPage();
      await entrar(o, otroTel);
      await o.goto(B + `/panel/${otro}/hoy?det=cita:${C}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      await o.waitForLoadState('load', { timeout: 90000 }).catch(() => undefined); await o.waitForTimeout(3000);
      const h2 = await o.content();
      ok(!h2.includes(marca) && !h2.includes('ABC1234'), 'otro negocio no ve nada de esa cita');
      await ctx3.close();
    } else ok(false, 'no hay otro negocio con dueño en la semilla');

    // 6. Sin subcategoría: como hoy (sin fotos ni respuestas; lo que mande de más no se guarda).
    sql(`update items set subcategory_id = null, template_id = null where id = ${item}`);
    hueco = null;
    for (let i = 1; i < 14 && !hueco; i++) { const h = await accion(p, HORAS, [T, q, i, null]); const s = h && h.sl && h.sl.find((x) => x.free); if (s) hueco = { i, m: s.m }; }
    const r6 = await accion(p, PEDIR, [T, base({ resp: ['no aplica'], seguro: true })]);
    ok(r6 && r6.ok === true, `sin subcategoría reserva igual que hoy (${r6 && (r6.numero || r6.msg && r6.msg.es)})`);
    if (r6 && r6.ok) ok(sql(`select (customer_answers is null and not details ? 'seguro')::text from operations where number = '${r6.numero}'`) === 'true', 'sin perfil no guarda respuestas ni «va por seguro»');
  } catch (e) { fallas++; console.log('  ✗ excepción:', (e && e.stack) || e); }
  restaurar();
  await br.close();
  console.log(`\n${fallas ? '✗' : '✓'} vi-auto-ask: ${n - fallas}/${n}`);
  process.exit(fallas ? 1 : 0);
})();
