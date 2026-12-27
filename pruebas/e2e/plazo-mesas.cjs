// C-11a (24 dic) · Una mesa pedida con el restaurante cerrado, con el código REAL (reservas › rsvEnviar, rsvDe, rsvPaso): los 30 minutos para contestar cuentan desde que abre
// (plazo_negocio, 0596), también al cambiarla; el cliente y el panel leen el día; y el tope por persona (0720). Precondiciones propias (corre dos veces seguidas).
// Uso: node pruebas/e2e/plazo-mesas.cjs (la base de pruebas arriba; sin servidor). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/alt-fin.cjs › ok).
const A = require('../lib/alt-fin.cjs');
const { db, q1, n1, ok } = A;
const R = A.modulo('apps/web/lib/reservas.ts');
const T = A.modulo('apps/web/lib/plazo-txt.ts');
let B = null;
(async () => {
  try {
    const u = await A.usuario('PlazoMesa'), jefe = await A.usuario('PlazoJefe');
    B = await A.negocio('plzm', 'NEG-FOOD', 'Prueba plazo mesa');
    await db.query(`update businesses set modules_on = array['rsv'] where id = $1`, [B]);
    await db.query(`insert into reservation_settings (business_id, areas, periods) values ($1, '{"salon":{"on":true,"t":{"2":30,"4":30,"6":0,"8":0}}}'::jsonb, '{"cena":{"on":true,"f":1020,"t":1260}}'::jsonb)`, [B]);
    // Hoy no abre; los demás días, de 11 a 11: lo que se pide ahora se contesta mañana, desde las 11:00.
    const HOY = (await q1(`select (now() at time zone 'America/New_York')::date::text as d`)).d, dow = new Date(HOY + 'T12:00:00Z').getUTCDay(); // el día, una sola vez
    for (let w = 0; w < 7; w++) await db.query(`insert into business_hours (business_id, weekday, open, ranges, module) values ($1, $2, $3, '[["11:00","23:00"]]'::jsonb, '')`, [B, w, w !== dow]);
    const manana = async (hm) => (await q1(`select (((now() at time zone 'America/New_York')::date + 1) + $1::time) at time zone 'America/New_York' as t`, [hm])).t.getTime();
    const hold = async (dias, hm, edit = null) => (await q1(`insert into reservation_holds (business_id, user_id, starts_at, party_size, area, expires_at, edit_of) values ($1, $2, (((now() at time zone 'America/New_York')::date + $3::int) + $4::time) at time zone 'America/New_York', 2, 'salon', now() + interval '5 minutes', $5::bigint) returning id::text`, [B, u, dias, hm, edit])).id;
    const pide = async (dias, hm, edit) => R.rsvEnviar(u, await hold(dias, hm, edit), { sms: false }, 'pruebas');
    const de = (num) => q1(`select id::text, status as st, respond_by as rb, answer_from as af from operations where number = $1`, [num]);

    const a = await pide(3, '19:00'); if (!a.ok) throw new Error(JSON.stringify(a));
    let o = await de(a.numero); const once = await manana('11:00'), media = await manana('11:30');
    ok(o.st === 'pending' && o.rb.getTime() === media && o.af.getTime() === once, `pedida con el local cerrado: contesta mañana entre las 11:00 y las 11:30 (${o.rb.toISOString()})`);
    const v = await R.rsvDe(u, a.numero);
    ok(v.responde?.dias === 1 && v.responde.h === '11:30 AM' && v.plazo?.abre?.h === '11:00 AM' && v.plazo.abierto === false, 'la pantalla recibe la hora con su día');
    ok(T.plazoMesaFrase(v.plazo, 'El Fogón', true) === 'El Fogón te contesta a partir de mañana a las 11:00 AM, antes de las 11:30 AM.', 'y lo dice claro: ' + T.plazoMesaFrase(v.plazo, 'El Fogón', true));
    ok(T.plazoMesaFrase({ ...v.plazo, poco: true }, 'El Fogón', false).startsWith('El Fogón may not be able to confirm before your table'), 'si abre a la hora de la mesa, avisa que puede no alcanzar');
    await R.vencerMesas({ numero: a.numero }); ok((await de(a.numero)).st === 'pending', 'el barrido no la cierra esta noche');

    const e = await pide(3, '20:00', o.id); o = await de(a.numero);
    ok(e.ok && e.numero === a.numero && o.rb.getTime() === media, 'cambiarla antes de que contesten conserva la cuenta con el local abierto');
    ok((await R.rsvPaso(B, a.numero, 'confirmar', jefe)).ok, 'el restaurante la confirma');
    const c = await pide(3, '18:00', o.id), p = await q1(`select respond_by as rb, side, status from change_proposals where operation_id = $1::bigint and side = 'customer'`, [o.id]);
    ok(c.ok && c.cambio === 'pend' && p?.status === 'open' && p.rb.getTime() === media, 'el cambio de una confirmada también cuenta con el local abierto');
    ok((await R.rsvDe(u, a.numero)).chg?.hasta?.dias === 1, 'y el panel lee el día, no solo la hora');

    await db.query(`update reservation_settings set auto_confirm = true where business_id = $1`, [B]);
    const i = await pide(4, '19:00'), oi = await de(i.numero);
    ok(oi.st === 'confirmed' && oi.af === null, 'la que se confirma al instante no espera a nadie');
    await db.query(`update reservation_settings set auto_confirm = false where business_id = $1`, [B]);
    await db.query(`update reservation_settings set periods = periods || '{"almuerzo":{"on":true,"f":660,"t":900}}'::jsonb where business_id = $1`, [B]); // CIT-3: sin servicio a esa hora, no se pide
    const k = await pide(1, '11:00'), vk = await R.rsvDe(u, k.numero);
    ok(vk.plazo?.poco === true && /^Puede que X no alcance a confirmarte antes de tu mesa/.test(T.plazoMesaFrase(vk.plazo, 'X', true)), 'mesa para la hora en que abre: no dice «a partir de las 11:00, antes de las 11:00»');
    // De noche con el local abierto también corre el reloj (regla 3b: las mesas no callan de 10 PM a 7 AM).
    await db.query(`update business_hours set open = true, ranges = '[["00:00","00:00"]]'::jsonb where business_id = $1`, [B]);
    const w = await pide(2, '19:00'), min = (await q1(`select extract(epoch from respond_by - sent_at) / 60 as m from operations where number = $1`, [w.numero])).m;
    ok(Math.abs(min - 30) < 0.2 && (await R.rsvDe(u, w.numero)).plazo === null, `abierto a cualquier hora, 30 minutos justos (${Number(min).toFixed(1)})`);
    await db.query(`update operations set status = 'cancelled' where number = any ($1)`, [[k.numero, w.numero]]);
    // El tope por persona: 8 solicitudes al mismo restaurante en 24 horas (van 4).
    let r = null, n = 4; for (; n < 12; n++) { r = await pide(5 + (n % 5), '19:00'); if (!r.ok) break; await db.query(`update operations set status = 'cancelled' where number = $1`, [r.numero]); }
    ok(n === 8 && /^Puedes enviar hasta 8 solicitudes de reserva de mesa a /.test(r.msg.es) && await n1(`select count(*)::int as n from operations where business_id = $1`, [B]) === 8, `la novena no se guarda y dice por qué: ${r?.msg?.es}`);
  } catch (e) { A.fallo(e); }
  finally {
    await db.query(`delete from reservation_settings where business_id = $1`, [B]).catch(() => undefined);
    await db.query(`delete from business_hours where business_id = $1`, [B]).catch(() => undefined);
  }
  await A.cerrar('plazo-mesas');
})();
