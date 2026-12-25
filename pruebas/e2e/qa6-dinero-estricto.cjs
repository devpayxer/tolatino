// QA6 (11 dic) · Lo que una persona escribe al MOVER dinero se lee con la regla única del servidor (lib/dinero-comun.ts: centavosDeTexto, centavosEnteros,
// motivoDinero). El hallazgo: Super Admin › Transacciones › Devolver (devolverTx) llamada directo como finanzas devolvía con el motivo vacío, «-5» devolvía
// +$5 (el parseo quitaba el signo) y un motivo de 800 letras con HTML se guardaba entero. Aquí, las acciones REALES del servidor (app/admin/acciones-*.ts,
// app/panel/acciones-pedidos.ts y las de lib que llaman; cargadas con pruebas/lib/ts-servidor.cjs contra la base de pruebas; la sesión del equipo, el
// idioma, los avisos y la caché de Next son dobles; la pasarela es el simulador del sandbox):
//   1. devolverTx: motivo vacío, de espacios o solo de caracteres de control; monto «-5», «0», «5.001», texto, «1e1»; motivo de 800 con HTML; más de lo
//      que queda por devolver. Cada uno dice su «no» (ES y EN) y NO crea devolución ni auditoría. Control: «1.00» con un motivo con un carácter de control
//      sí devuelve $1 y guarda el motivo limpio en la devolución y en la auditoría.
//   2. Los primos de la clase: Colas › Ayuda (decidirSop) y Soporte (sopDevolver) con «-5», «0», «5.001»; el panel (pedidoDevolver) con centavos negativos,
//      cero, con decimales y un motivo de 800; «Devolver otra vez» con la nota vacía o de 800; la ayuda de una cita (responderAyudaCita) con «-5»; cancelar
//      un evento desde el Super Admin con un motivo de 800. Ninguno toca la base.
// Uso: node pruebas/e2e/qa6-dinero-estricto.cjs [--antes <commit>]   (--antes carga las acciones de ese commit: sin el arreglo, la prueba cae)
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telefonosLibres } = require('../lib/telefono-libre.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
const iRef = process.argv.indexOf('--antes'), REF = iRef < 0 ? null : process.argv[iRef + 1];
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
// Si algo se queda esperando una promesa que nunca llega, la prueba cae con su motivo en vez de colgarse.
const reloj = setTimeout(() => { console.error('✗ la prueba pasó de 120 s'); process.exit(1); }, 120000);
// Y si el proceso se queda sin nada pendiente a medias (una promesa que nunca se resuelve), sale en rojo: nunca un 0 sin terminar.
let termino = false; process.on('exit', (c) => { if (!termino && c === 0) { console.error('✗ la prueba terminó sin llegar al final'); process.exitCode = 1; } });

const D = cargar('apps/web/lib/db.ts');
const db = D.db();
const q1 = async (s, p) => (await db.query(s, p)).rows[0];
const SESION = { staff: null, lang: 'es' };
const AUDITAR = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.before === undefined ? null : JSON.stringify(a.before), a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null]);
const nada = async () => undefined;
const PANEL = { acceso: null };
const STUBS = {
  'apps/web/lib/db.ts': D,
  'apps/web/lib/admin.ts': { staff: async () => SESION.staff, auditar: AUDITAR, requerir: async () => SESION.staff },
  'apps/web/lib/idioma.ts': { idioma: async () => SESION.lang },
  // Cualquier aviso, sin mandar nada. «then» no: un módulo que se importa con await (import()) se esperaría para siempre.
  'apps/web/lib/avisos.ts': new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : nada) }),
  'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true },
  'apps/web/lib/panel.ts': { accesoPanel: async () => PANEL.acceso, telefonoBonito: (t) => t },
  'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
};
const o = REF ? { ref: REF } : {};
const equipo = (id) => ({ id, role: 'admin', roleName: 'Finanzas', cities: [], ciudadesRol: [], ciudadVista: null, colas: ['sop'], puede: () => true });
const RUN = crypto.randomBytes(3).toString('hex');
const MONTO_ES = 'Escribe el monto en dólares: mayor que cero y con dos decimales como máximo (por ejemplo 5 o 5.25).';
const MONTO_EN = 'Write the amount in dollars: more than zero and at most two decimals (for example 5 or 5.25).';
const LARGO = ('<b>Devolución</b> <script>alert(1)</script> por el pedido que llegó frío y tarde. ').repeat(10).slice(0, 800);

(async () => {
  const t0 = Date.now();
  if (REF) console.log(`(las acciones de ${REF}: sin el arreglo, esta prueba debe caer)`);
  const ATX = cargarApp('apps/web/app/admin/acciones-tx.ts', STUBS, o), ACO = cargarApp('apps/web/app/admin/acciones-colas.ts', STUBS, o);
  const ASO = cargarApp('apps/web/app/admin/acciones-soporte.ts', STUBS, o), AEV = cargarApp('apps/web/app/admin/acciones-eventos.ts', STUBS, o);
  const APE = cargarApp('apps/web/app/panel/acciones-pedidos.ts', STUBS, o), ACI = cargarApp('apps/web/lib/ayuda-cita.ts', STUBS, o);

  // ── Precondiciones propias: finanzas (F), una clienta (U), un negocio con su cuenta de cobro simulada y un pedido pagado con tarjeta ($17.49) ──
  const [tF, tU] = telefonosLibres('570555', 2);
  const cuenta = async (tel, n) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, $3, 'hzl', 'es', true) returning id::text`, [`+1${tel}`, n, `QA6 ${RUN}`])).id;
  const F = await cuenta(tF, 'Finanzas'), U = await cuenta(tU, 'Clienta');
  const BIZ = `qa6d-${RUN}`;
  await db.query(`insert into businesses (id, city_id, category_id, name, status) values ($1, 'hzl', 'NEG-FOOD', $2, 'active')`, [BIZ, `Dinero estricto ${RUN}`]);
  await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [BIZ, `acct_sim_${BIZ}`]);
  const k = crypto.randomUUID(), PI = `pi_sim_qa6d_${RUN}`;
  const NUM = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, subtotal_cents, tax_cents, total_cents, sent_at, done_at, client_key, is_test)
    values (nextval('operations_order_seq')::text, 'order', 'hzl', $1, $2, 'done', 'picked_up', 'pickup', 'app', 1650, 99, 1749, now() - interval '3 hours', now() - interval '2 hours', $3, true) returning number`, [BIZ, U, k])).number;
  await db.query(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ($1, 1749, 165, $2, 'succeeded', 1749, 'pm_sim_visa_4242')`, [PI, `acct_sim_${BIZ}`]);
  const PID = (await q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, captured_at, simulated, seq)
    select id, user_id, business_id, city_id, 'full', 'card', $1, 1749, 1749, 165, 'captured', 'visa', '4242', now() - interval '2 hours', true, 1 from operations where client_key = $2 returning id::text`, [PI, k])).id;
  const cuantas = async () => q1(`select (select count(*)::int from refunds where payment_id = $1::bigint) as rf,
    (select count(*)::int from refunds where actor_id = $2::uuid) as "rfF", (select count(*)::int from audit_entries where actor_id = $2::text) as au`, [PID, F]);
  const cero = async (m) => { const c = await cuantas(); ok(c.rf === 0 && c.rfF === 0 && c.au === 0, `${m}: ni devolución ni auditoría (refunds ${c.rf}/${c.rfF}, auditoría ${c.au})`); };
  SESION.staff = equipo(F);

  // ── 1 · devolverTx ──
  console.log('1 · Transacciones › Devolver: el servidor exige el motivo y un monto estricto (ES/EN), antes de tocar nada');
  const dev = (monto, motivo) => ATX.devolverTx(NUM, monto, motivo, crypto.randomUUID(), 0); // 0 = lo devuelto que ve la pantalla
  SESION.lang = 'es';
  for (const [nom, mot] of [['vacío', ''], ['de espacios', '    '], ['solo caracteres de control', '\u0001\u0002​‮']]) {
    const r = await dev('5.00', mot);
    ok(r.ok === false && r.mensaje === 'Escribe el motivo.', `motivo ${nom} → «${r.mensaje}»`);
    await cero(`motivo ${nom}`);
  }
  for (const monto of ['-5', '0', '0.00', '5.001', 'abc', '5 dólares', '1e1', '-0.01', '']) {
    const r = await dev(monto, 'Cobro doble');
    ok(r.ok === false && r.mensaje === MONTO_ES, `monto «${monto}» → «${r.mensaje}»`);
    await cero(`monto «${monto}»`);
  }
  {
    const r = await dev('5.00', LARGO);
    ok(r.ok === false && r.mensaje === 'El motivo va hasta 300 letras.', `motivo de ${LARGO.length} letras con HTML → «${r.mensaje}»`);
    await cero('motivo de 800');
    const r2 = await dev('999', 'Cobro doble');
    ok(r2.ok === false && r2.mensaje === 'Puedes devolver hasta $17.49.', `más de lo que queda por devolver → «${r2.mensaje}»`);
    await cero('más de lo cobrado');
  }
  SESION.lang = 'en';
  {
    const r = await dev('-5', 'Charged twice'), r2 = await dev('5', ''), r3 = await dev('5', LARGO), r4 = await dev('999', 'Charged twice');
    ok(r.mensaje === MONTO_EN && r2.mensaje === 'Write the reason.' && r3.mensaje === 'The reason can be up to 300 characters.' && r4.mensaje === 'You can refund up to $17.49.',
      `en inglés: «${r.mensaje}» · «${r2.mensaje}» · «${r3.mensaje}» · «${r4.mensaje}»`);
    await cero('en inglés');
  }
  SESION.lang = 'es';
  {
    const r = await dev('1.00', '  Cobro\u0007 doble  ');
    ok(r.ok === true && r.mensaje === 'Devueltos $1.00. El cliente ya lo sabe.', `control: «1.00» con motivo → «${r.mensaje}»`);
    const rf = await q1(`select amount_cents as n, reason from refunds where payment_id = $1::bigint`, [PID]);
    const au = await q1(`select count(*)::int as n, max(reason) as reason from audit_entries where actor_id = $1 and action = 'transacciones.devolver'`, [F]);
    ok(rf?.n === 100 && rf?.reason === 'Cobro doble' && au.n === 1 && au.reason === 'Cobro doble', `control: una devolución de $1.00 y su auditoría, con el motivo limpio («${rf?.reason}» / «${au.reason}»)`);
  }

  // ── 2 · Los primos de la clase ──
  console.log('2 · Las demás acciones que devuelven o ajustan dinero con monto o motivo');
  const base = await cuantas();
  const igual = async (m) => { const c = await cuantas(); ok(c.rf === base.rf && c.rfF === base.rfF && c.au === base.au, `${m}: nada nuevo en la base`); };
  for (const monto of ['-5', '0', '5.001']) {
    const s = await ASO.sopDevolver('TK-999999', monto, crypto.randomUUID(), 'Te devolvemos lo de tu pedido.', null);
    ok(s.ok === false && s.mensaje === MONTO_ES, `Soporte (sopDevolver) con «${monto}» → «${s.mensaje}»`);
  }
  for (const monto of ['-5', '5.001', '5.5.5', 'abc']) {
    const r = await ACO.decidirSop('999999999999', 'Te devolvemos lo de tu pedido.', monto, crypto.randomUUID(), null);
    ok(r.ok === false && r.mensaje === MONTO_ES, `Colas › Ayuda (decidirSop) con «${monto}» → «${r.mensaje}»`);
  }
  // Un cero escrito en Colas › Ayuda es «sin monto»: resolver sin devolver, como siempre (aquí el caso no existe: llega a la base y lo dice).
  for (const monto of ['0', '0.00']) {
    const r = await ACO.decidirSop('999999999999', 'Te devolvemos lo de tu pedido.', monto, null, null);
    ok(r.ok === false && r.mensaje === 'Este caso ya se decidió.', `Colas › Ayuda con «${monto}» resuelve sin devolver (no MONTO_MAL): «${r.mensaje}»`);
  }
  {
    const DC = cargar('apps/web/lib/dinero-comun.ts');
    const casos = [['5.', 500], ['$5.', 500], ['5.5', 550], ['1,250.75', 125075], ['.5', 50], ['5.5.5', null], ['.', null], ['5,5', 550], ['1.250,75', 125075], ['1.250', null], ['0,250', null], ['-5.', null]];
    const mal = casos.filter(([t, v]) => DC.centavosDeTexto(t) !== v);
    ok(!mal.length, `centavosDeTexto: «5.» es 5.00 como antes; «5,5» es 5.50; «5.5.5», «.», «1.250» no (${mal.map(([t]) => t).join(', ') || 'todos bien'})`);
  }
  {
    const r = await ACO.decidirSop('999999999999', 'Te devolvemos lo de tu pedido.', '', null, null);
    ok(r.ok === false && r.mensaje !== MONTO_ES, `Colas › Ayuda sin monto sigue (resolver sin devolver): «${r.mensaje}»`);
    const r2 = await ACO.decidirSop('999999999999', LARGO.repeat(1), '5', crypto.randomUUID(), null);
    ok(r2.ok === false && r2.mensaje === 'Máximo 500 letras.', `Colas › Ayuda con una respuesta de 800 → «${r2.mensaje}» (antes se recortaba en silencio)`);
  }
  PANEL.acceso = { negocio: { id: BIZ, city_id: 'hzl' }, yo: { id: F } };
  for (const [nom, cents, mot, msg] of [['centavos negativos', -500, 'Llegó frío', MONTO_ES], ['cero', 0, 'Llegó frío', MONTO_ES], ['centavos con decimales', 500.5, 'Llegó frío', MONTO_ES],
    ['NaN', Number.NaN, 'Llegó frío', MONTO_ES], ['motivo vacío', 500, '  ', 'Escribe el motivo (3 letras o más).'], ['motivo de 800', 500, LARGO, 'El motivo va hasta 300 letras.']]) {
    const r = await APE.pedidoDevolver(BIZ, NUM, cents, mot, crypto.randomUUID(), 100);
    ok(r.ok === false && r.mensaje?.es === msg && !!r.mensaje?.en, `panel › Devolver (pedidoDevolver) con ${nom} → «${r.mensaje?.es}» / «${r.mensaje?.en}»`);
  }
  for (const [nom, nota, msg] of [['vacía', '   ', 'Escribe la nota (mínimo 4 letras).'], ['de 800', LARGO, 'La nota va hasta 300 letras.']]) {
    const r = await ATX.devolverOtraVezTx('1', nota), r2 = await ATX.devueltaPorFueraTx('1', nota);
    ok(r.ok === false && r.mensaje === msg && r2.ok === false && r2.mensaje === msg, `«Devolver otra vez» y «Devuelta por fuera» con la nota ${nom} → «${r.mensaje}»`);
  }
  {
    const r = await ACI.responderAyudaCita(BIZ, 'C-999999', { decision: 'alt', texto: 'Te propongo devolver una parte.', monto: '-5', clave: crypto.randomUUID() }, F, true);
    ok(r.ok === false && /mayor que cero/.test(r.msg?.es ?? '') && /more than zero/.test(r.msg?.en ?? ''), `panel › la ayuda de una cita con «-5» → «${r.msg?.es}»`);
    const r2 = await AEV.evtCancelarAdmin('999999999', LARGO);
    ok(r2.ok === false && r2.mensaje === 'El motivo va hasta 500 letras.', `cancelar un evento (devuelve todo) con un motivo de 800 → «${r2.mensaje}»`);
  }
  await igual('las demás acciones');

  console.log(`\n${checks - fallas}/${checks} comprobaciones en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  termino = true;
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error('✗', e?.stack ?? e); process.exit(1); });
