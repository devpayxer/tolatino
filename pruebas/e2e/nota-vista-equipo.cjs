// 23 dic · La nota que la persona escribe en su reserva (Noche y restaurante): la ven ella y el local; en la vista del equipo («Panel del dueño», solo
// lectura) no sale, como en Pedidos. Lee lo que DEVUELVEN las funciones (los archivos REALES contra la base de pruebas), no la pantalla.
// Precondiciones propias (corre dos veces seguidas): sus negocios, su cliente y sus reservas.
// Uso: node pruebas/e2e/nota-vista-equipo.cjs   (la base de pruebas arriba; sin servidor). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/alt-fin.cjs › ok).
const A = require('../lib/alt-fin.cjs');
const { db, ok } = A;
let equipo = false;
const vista = { './vista-equipo': { soloLectura: () => equipo } };
const N = A.modulo('apps/web/lib/noche-reservas.ts', { ...vista, './noche-vigilar': { vigilarNoche: async () => undefined } });
const R = A.modulo('apps/web/lib/reservas.ts', vista);
// Los plazos, de la base (config_keys), como los lee la app.
const valores = async (...ks) => Object.fromEntries((await db.query(`select k, cfg_int(k) as v from unnest($1::text[]) k`, [ks])).rows.map((z) => [z.k, z.v]));
const EP = A.modulo('apps/web/lib/evento-privado.ts', { ...vista, './config': { valores, cfgSql: (k) => `cfg_int('${k}')` } });
const NOTA = 'Nota de prueba para el local';

(async () => {
  try {
    const u = await A.usuario('NotaEquipo'), BN = await A.negocio('nve', 'NEG-NOCHE', 'Prueba nota noche'), BR = await A.negocio('nvr', 'NEG-FOOD', 'Prueba nota mesa');
    const n = A.num('N'), r = A.num('R');
    await db.query(`insert into operations (number, kind, city_id, business_id, user_id, status, night_date, party_size, details, customer_note, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, door_code, confirmed_at)
        values ($1, 'night', 'hzl', $2, $3, 'confirmed', ((now() at time zone 'America/New_York') - interval '6 hours')::date, 2, $4::jsonb, $5, 0, 0, 0, 'none', gen_random_uuid(), true, '1234', now())`,
      [n, BN, u, JSON.stringify({ k: 'mesa', item: '0', arrive: 600, hold: 30, svc: { es: 'Mesa', en: 'Table' } }), NOTA]);
    await db.query(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, party_size, details, customer_note, subtotal_cents, total_cents, pay_mode, client_key, is_test, confirmed_at)
        values ($1, 'table', 'hzl', $2, $3, 'confirmed', now() + interval '1 hour', 2, '{"area":"salon"}'::jsonb, $4, 0, 0, 'none', gen_random_uuid(), true, now())`, [r, BR, u, NOTA]);
    const leer = async () => ({
      nocheLista: (await N.nocheHoy(BN)).mesas.find((z) => z.numero === n), nocheDet: await N.nochePanel(BN, n),
      mesaLista: (await R.mesasPanel(BR, 'es')).filas.find((z) => z.numero === r), mesaDet: await R.mesaDetalle(BR, r),
    });
    for (const [quien, on] of [['el local', false], ['la vista del equipo', true]]) {
      equipo = on; const x = await leer(); equipo = false;
      for (const [k, que] of [['nocheLista', 'Noche, la lista de Hoy'], ['nocheDet', 'Noche, el detalle'], ['mesaLista', 'restaurante, la lista'], ['mesaDet', 'restaurante, el detalle']])
        ok(!!x[k] && (on ? x[k].nota === null && !JSON.stringify(x[k]).includes(NOTA) : x[k].nota === NOTA), `${quien} · ${que}: ${on ? 'la reserva sale sin la nota' : 'con la nota'}`);
    }
    ok(JSON.stringify(await N.nocheVista(u, n)).includes(NOTA), 'la persona ve su nota en su reserva de noche');
    ok(JSON.stringify(await R.rsvDe(u, r)).includes(NOTA), 'la persona ve su nota en su reservación');
    // 24 dic · Evento privado: la nota y lo que escribió al pedir un cambio, solo mientras el restaurante lo necesita; en la vista del equipo, nunca.
    const CAMBIO = 'Cambio de prueba para el local';
    const evento = async (cuando, cerrado = null) => {
      const e = 'EP-' + String(9000000000 + Math.floor(Math.random() * 99999999));
      const op = (await db.query(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, party_size, details, customer_note, pay_mode, client_key, is_test, confirmed_at, done_at)
          values ($1, 'private_event', 'hzl', $2, $3, case when $6::interval is null then 'confirmed' else 'done' end, now() + $5::interval, 180, 12, '{}'::jsonb, $4, 'app', gen_random_uuid(), true, now() - interval '9 days', now() - $6::interval) returning id::text`, [e, BR, u, NOTA, cuando, cerrado])).rows[0].id;
      await db.query(`insert into private_event_asks (operation_id, kind, note, user_id) values ($1::bigint, 'change', $2, $3)`, [op, CAMBIO, u]);
      return e;
    };
    const vivo = await evento('5 days'), recien = await evento('-10 hours', '6 hours'), viejo = await evento('-3 days', '2 days');
    const ve = async (e, on) => { equipo = on; const x = await EP.evpPanel(BR, e); equipo = false; return x; };
    const callado = (x) => !!x && x.pedido.nota === null && x.asks.length === 1 && x.asks[0].nota === '' && !JSON.stringify(x).includes(NOTA) && !JSON.stringify(x).includes(CAMBIO);
    const x1 = await ve(vivo, false);
    ok(x1?.pedido.nota === NOTA && x1.asks[0]?.nota === CAMBIO, 'el local · evento privado por venir: con la nota y lo que pidió cambiar');
    ok(callado(await ve(vivo, true)), 'la vista del equipo · evento privado: el evento sale sin la nota ni lo que pidió cambiar');
    ok((await ve(recien, false))?.pedido.nota === NOTA, 'el local · evento privado cerrado hoy: la nota sigue un día más');
    ok(callado(await ve(viejo, false)), 'el local · evento privado cerrado hace dos días: ya no ve la nota ni lo que pidió cambiar');
  } catch (x) { A.fallo(x); }
  await A.cerrar('nota-vista-equipo');
})();
