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
  } catch (x) { A.fallo(x); }
  await A.cerrar('nota-vista-equipo');
})();
