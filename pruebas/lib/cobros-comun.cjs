// 23 dic · S-50 · Lo que comparten cancelar-pide-cobros (las acciones) y cancelar-cobros-pantalla (el navegador): cinco negocios con su dueña, un empleado con solo
// «Hoy y pedidos» y otro con «Cobros» además, y una operación confirmada por motor, con el dinero cobrado, en camino o sin dinero en la app.
const crypto = require('crypto');

module.exports = async function cobrosComun(H, mas = []) { // mas: partes de más para los dos empleados (los grupos se ven en «Lo que vendes»)
  const { P, q1, db } = H;
  let puerta = 1000 + crypto.randomInt(8000);
  const dueno = await H.persona('Duena'), empleado = await H.persona('SinCobros'), cobra = await H.persona('ConCobros'), cli = await H.persona('Cliente');
  const neg = {};
  for (const c of ['NEG-EDU', 'NEG-TRANS', 'NEG-FIESTA', 'NEG-NOCHE', 'NEG-FOOD']) {
    neg[c] = (await H.negocio(c, dueno, null, 'pro')).id;
    await db.query(`update businesses set modules_on = $2::text[] where id = $1`, [neg[c], c === 'NEG-FOOD' ? ['menu', 'pedidos'] : c === 'NEG-NOCHE' ? ['svc', 'rsv'] : ['svc', 'citas']]);
    await P.equipoCon(neg[c], empleado, ['ord', ...mas], 'Solo pedidos');
    await P.equipoCon(neg[c], cobra, ['ord', 'pay', ...mas], 'Con cobros');
  }
  const op = async (pre, kind, B, det, { pago, extra = {}, pk = 'deposit' }) => {
    const num = `${pre}-9${String(Date.now()).slice(-6)}${crypto.randomInt(10, 99)}`;
    const cols = { number: num, kind, city_id: 'hzl', business_id: B, user_id: cli, status: 'confirmed', party_size: 2, details: JSON.stringify(det), subtotal_cents: 5000, total_cents: 5000, deposit_cents: 5000,
      pay_mode: pago ? 'app' : 'local', pay_status: pago ?? null, client_key: crypto.randomUUID(), is_test: true, confirmed_at: new Date(), ...extra };
    const k = Object.keys(cols);
    const id = (await q1(`insert into operations (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id::text`, Object.values(cols))).id;
    if (pago) {
      await db.query(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ($1, 5000, 'acct_sim_s50', $2, $3, 'pm_sim_visa_4242')`, [`pi_sim_s50_${id}`, pago === 'captured' ? 'succeeded' : 'requires_capture', pago === 'captured' ? 5000 : 0]);
      await db.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, simulated, card_brand, card_last4, held_at, captured_at)
        values ($1::bigint, $2, $3, 'hzl', $4, 'card', $5, 5000, 5000, 0, $6::text, true, 'visa', '4242', now(), case when $6::text = 'captured' then now() end)`, [id, cli, B, pk, `pi_sim_s50_${id}`, pago]);
    }
    return { id, num };
  };
  const en = (d) => new Date(Date.now() + d * 864e5), dia = (n) => en(n).toISOString().slice(0, 10);
  const it = async (B, kind = null) => (await q1(`insert into items (business_id, module, name, price_cents, svc_kind, sell, status) values ($1, 'svc', '{"es":"Prueba cobros","en":"Payments test"}'::jsonb, 5000, $2, true, 'live') returning id::text`, [B, kind])).id;
  const E = neg['NEG-EDU'], T = neg['NEG-TRANS'], itE = await it(E, 'curso'), itT = await it(T);
  const grupo = async (n) => (await q1(`insert into class_groups (business_id, city_id, item_id, label, starts_on, ends_on, seats_total, seats_booked, status, purpose)
    values ($1, 'hzl', $2::bigint, '{"es":"Grupo","en":"Group"}'::jsonb, current_date + 10, current_date + 40, 9, $3, 'open', 'insc') returning id::text`, [E, itE, n])).id;
  const detE = (g) => ({ rubro: 'edu', k: 'curso', for: 'yo', item_id: itE, group_id: g, starts_on: dia(10), svc: { es: 'Curso', en: 'Course' } });
  const A = (f) => P.accion(`app/panel/${f}`);
  const Ac = { insc: A('acciones-insc'), via: A('acciones-viajes'), fie: A('acciones-fiesta'), noc: A('acciones-noche'), evp: A('acciones-evento-privado') };
  const M = 'Motivo de la prueba';
  const motores = {
    'una inscripción': async (pago) => {
      const g = await grupo(1), o = await op('I', 'enrollment', E, detE(g), { pago });
      return { o, B: E, ruta: `hoy?det=insc:${o.num}`, boton: ['Cancelar la inscripción', 'Cancel the enrollment'], f: () => Ac.insc.inscCancelarNeg(E, o.num, M) };
    },
    'el grupo que no abre': async (pago) => {
      const g = await grupo(1), o = await op('I', 'enrollment', E, detE(g), { pago });
      return { o, B: E, ruta: 'vendes/inscripciones', grupo: g, boton: ['El grupo no abre', 'The group'], f: () => Ac.insc.inscCancelarGrupo(E, g, M), intacto: async () => (await q1(`select status from class_groups where id = $1::bigint`, [g])).status === 'open' };
    },
    'la salida de un viaje': async (pago) => {
      const run = (await q1(`insert into trip_runs (business_id, city_id, item_id, run_at, seats_total, seats_booked) values ($1, 'hzl', $2::bigint, now() + interval '2 days', 14, 2) returning id::text`, [T, itT])).id;
      const o = await op('V', 'trip', T, { k: 'asiento', run, adults: 2, kids: 0, svcId: itT, svc: { es: 'Ruta', en: 'Route' } }, { pago, pk: 'full', extra: { scheduled_at: en(2) } });
      await db.query(`insert into run_seats (operation_id, run_id, seats, status) values ($1::bigint, $2::bigint, 2, 'held')`, [o.id, run]);
      return { o, B: T, ruta: `hoy?det=salida:${run}`, boton: ['Cancelar la salida', 'Cancel the departure'], f: () => Ac.via.viajeCancelarSalida(T, run, M), intacto: async () => (await q1(`select status from trip_runs where id = $1::bigint`, [run])).status === 'scheduled' };
    },
    'la fecha de una fiesta': async (pago) => {
      const B = neg['NEG-FIESTA'], o = await op('F', 'party', B, { k: 'pkg', svc: { es: 'Paquete', en: 'Package' }, evt: 'quince', guests: 50 }, { pago, extra: { scheduled_at: en(60), duration_min: 300 } });
      return { o, B, ruta: `hoy?det=fiesta:${o.num}`, boton: ['Cancelar la fecha', 'Cancel the date'], f: () => Ac.fie.fiestaCancelarNeg(B, o.num, M) };
    },
    'la mesa de una noche': async (pago) => {
      const B = neg['NEG-NOCHE'], o = await op('N', 'night', B, { k: 'mesa', item: '0', arrive: 600, hold: 30, svc: { es: 'Mesa', en: 'Table' } }, { pago, extra: { night_date: dia(3), door_code: String(puerta++) } });
      return { o, B, ruta: `hoy?det=noche:${o.num}`, boton: ['Cancelar la mesa', 'Cancel the table'], f: () => Ac.noc.nocheCancelarNeg(B, o.num, M) };
    },
    'un evento privado': async (pago) => {
      const B = neg['NEG-FOOD'], o = await op('EP', 'private_event', B, { ocasion: 'cumple', lineas: [] }, { pago, extra: { scheduled_at: en(30), duration_min: 180 } });
      return { o, B, ruta: `hoy?det=evp:${o.num}`, boton: ['Cancelar el evento', 'Cancel the event'], f: () => Ac.evp.evpCancelarNeg(B, o.num, M) };
    },
  };
  return { neg, motores, empleado, cobra, dueno, E, itE, grupo, op, detE, dia };
};
