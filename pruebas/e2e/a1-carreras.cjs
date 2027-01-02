// A-1 · Pedidos sin callejón, pieza 2 (docs/diseno/plan/a1-pedidos-sin-callejon.md) · Un pedido del mercado que se cancela no le cuesta nada al cliente, gane
// quien gane la carrera. Con los archivos REALES (mercado, cobros, pedir…) y el simulador real de la pasarela (sim_intents, sim_refunds), sin servidor:
//   1. Aprobar contra cancelar, con dos conexiones: la cancelación tiene los candados → aprobar espera, no cobra y lo dice; y lo de más recién retenido se suelta.
//   2. Aprobar va primero y lo cancelan mientras la pasarela cobra: cobró → vuelve todo, $0; soltaron antes → no cobra. (Y prueba que nada queda bloqueado
//      durante la llamada: la cancelación entra en medio.)
//   3. Liquidar solo cobra lo confirmado, lo terminado o lo cerrado porque nadie abrió; leído bajo candado.
//   4. saldarSalida suelta la primera y la de más; si una no se suelta, lo dice y el pedido sigue 'held'.
//   5. repararMercado: devuelve lo cobrado de un cancelado (una vez, dos barridos a la vez, tras devolución parcial, con otra en camino, la que falló no se
//      repite, con disputa no) y cobra lo de «nadie abrió». Repetir no mueve nada.
//   5b. «No me llegó» (pieza 5) contra el cierre, y la respuesta del negocio contra el cierre.
//   7. Cancelar de verdad (pieza 3, pedido-cancelar) contra «Va en camino», contra «Está bien, cobrar», dos toques, negocio y equipo a la vez, y el
//      proceso que muere justo después del commit: lo termina el barrido.
// Precondiciones propias (su mercado, sus personas y sus pedidos); al final borra lo suyo. Vale en una base recién sembrada y dos veces seguidas.
// Uso: DATABASE_URL=… node pruebas/e2e/a1-carreras.cjs
const ENT = require('../lib/entorno.cjs');
const { completarPasarela } = require('../lib/pasarela-mentira.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m, x) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${x === undefined ? '' : ` · ${JSON.stringify(x)}`}`); } };
const D = cargar('apps/web/lib/db.ts'), db = D.db();
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const avisados = [];
const avisos = { avisar: async (u, t, v, o) => { avisados.push([t, v, o]); return true; }, avisarMuchos: async () => undefined, avisarEntregado: async () => undefined, avisarNegocio: async (b, t, v, o) => { avisados.push([t, v, o]); return true; } };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos, './admin': { auditar: async () => undefined } });
// El simulador real, con un gancho antes y después de cada captura (lo que otro hace en ese momento) y las retenciones que no se dejan soltar.
const SIM = completarPasarela({}, D), antes = new Map(), despues = new Map(), atascadas = new Set(), llamadas = { cobrar: [], devolver: [] };
let noDevuelve = false, muere = false; // muere: el proceso cae al llamar a la pasarela (ya con el commit)
const vivo = () => { if (muere) throw new Error('el proceso cayó'); };
const P = completarPasarela({
  async cobrar(pi, n, fee) { llamadas.cobrar.push(pi); await antes.get(pi)?.(); const r = await SIM.cobrar(pi, n, fee); await despues.get(pi)?.(); return r; },
  async liberar(pi) { vivo(); return atascadas.has(pi) ? { ok: false, codigo: 'api_error' } : SIM.liberar(pi); },
  async devolver(pi, n, idem, o) { vivo(); llamadas.devolver.push([pi, n, idem]); return noDevuelve ? { ok: false, codigo: 'card_declined' } : SIM.devolver(pi, n, idem, o); },
}, D);
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './pagos/pasarela': { pasarela: P }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': { auditarCierre: async () => undefined }, './devolucion-consulta': { preguntarViejas: async () => undefined } });
const comunEnc = cargar('apps/web/lib/encargo-no-entregado-comun.ts');
const DE = cargar('apps/web/lib/dias-especiales.ts'), MV = cargar('apps/web/lib/menu-ventas.ts'), VP = cargar('apps/web/lib/visible-publico.ts'), PV = cargar('apps/web/lib/partes-vivas.ts', { './db': D });
const MENU = cargar('apps/web/lib/menu.ts', { './db': D, './menu-ventas': MV, './motivo-seguridad': cargar('apps/web/lib/motivo-seguridad.ts', { './idioma': { idioma: async () => 'es' } }) }), MARG = cargar('apps/web/lib/margenes.ts', { './db': D, './admin': { auditar: async () => undefined }, './pagos/pasarela': { pasarela: P } });
const NOTA = cargar('apps/web/lib/nota-linea.ts', { './resenas-filtro': cargar('apps/web/lib/resenas-filtro.ts'), './texto-datos': cargar('apps/web/lib/texto-datos.ts') });
const ALC = cargar('apps/web/lib/alcohol-venta.ts', { './db': D, './alcohol-comun': cargar('apps/web/lib/alcohol-comun.ts'), './alcohol-edad': { declararEdad: async () => ({ ok: false, error: 'sin-edad' }) } });
const PEDIR = cargar('apps/web/lib/pedir.ts', { './tope-franja': { franjasHoy: async () => null, franjaPara: async () => null, errorFranja: () => null }, './pagos/carteras': { carteraVale: async () => ({ ok: true, cartera: null }) }, './combos': { leerCombos: async () => ({}) }, './recibe-otra': { leerRecibe: () => ({ ok: true, v: null }), errorRecibe: () => null }, './guardia-retencion': cargar('apps/web/lib/guardia-retencion.ts', { './db': D, './cobros': cobros, './dinero-alertas': alertas }), './alergia-pedido': { leerPeticion: () => ({ ok: true, peticion: null }), errorAlergia: () => null }, './partes-vivas': PV, './encargos': { errorEncargo: () => null }, './apertura': { errorApertura: () => null }, './camion': { errorCamion: () => null }, './encargos-comun': {}, './encargo-no-entregado-comun': comunEnc, './nota-linea': NOTA, './punto': cargar('apps/web/lib/punto.ts'),
  './alcohol-venta': ALC, './dias-especiales': DE, './menu-ventas': MV, './visible-publico': VP, './platos-guardados': {}, './config': {}, './db': D, './menu': MENU, './pedidos': {}, './cobros': cobros, './cupon-seguidores': {},
  '@/lib/dos-idiomas': cargar('apps/web/lib/dos-idiomas.ts'), './margenes': MARG, './pedido-cancelar-comun': cargar('apps/web/lib/pedido-cancelar-comun.ts', { './apartado-soltar-comun': cargar('apps/web/lib/apartado-soltar-comun.ts'), './pedido-tarde-comun': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/pedido-tarde-comun.ts'), './encargo-no-entregado-comun': comunEnc }) });
const MER = require('../lib/merc-visto.cjs')(cargar('apps/web/lib/mercado.ts', { './partes-vivas': PV, './visible-publico': VP, './merc-opciones': cargar('apps/web/lib/merc-opciones.ts'), './nota-linea': NOTA, './alcohol-venta': ALC, './dias-especiales': DE, './cobros': cobros,
  './devolucion-cancelar': cargar('apps/web/lib/devolucion-cancelar.ts'), './db': D, './menu': MENU, './pagos/pasarela': { pasarela: P }, './pagos/verificacion': { bancoPide: () => null, pideVerificar: () => null }, './pedir': PEDIR,
  './avisos': avisos, './dinero-alertas': alertas, './margenes': MARG, './drive-despacho': { driveVivo: async () => false, driveRecogido: async () => false } }));
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, reason) values ('staff', $1, $2, $3, $4, $5, $6)`, [a.actor, a.action, a.targetKind, a.targetId, a.city, a.reason]);
const CX = cargar('apps/web/lib/pedido-cancelar.ts', { './devuelto-total': cargar('apps/web/lib/devuelto-total.ts', { './db': D }), './reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), './pedido-tarde-comun': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/pedido-tarde-comun.ts'), './entrega-tarde-comun': cargar('apps/web/lib/entrega-tarde-comun.ts', { './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts') }), './db': D, './cobros': cobros, './devolucion-cancelar': cargar('apps/web/lib/devolucion-cancelar.ts'), './pedido-cancelar-comun': cargar('apps/web/lib/pedido-cancelar-comun.ts', { './apartado-soltar-comun': cargar('apps/web/lib/apartado-soltar-comun.ts'), './pedido-tarde-comun': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/pedido-tarde-comun.ts'), './encargo-no-entregado-comun': comunEnc }),
  './drive-staff': cargar('apps/web/lib/drive-staff.ts', { './admin': { auditar }, './db': D, './drive-despacho': {}, './drive-dinero': {} }), './pedidos': { devolver: async () => undefined }, './dinero-alertas': alertas, './avisos': avisos, './mercado': MER,
  './admin': { auditar }, './su-persona': cargar('apps/web/lib/su-persona.ts') });
// Pieza 4 · «No se pudo entregar» y el repartidor, con los mismos cobros, avisos y mercado de arriba.
const { cargarApp } = require('../lib/ts-servidor.cjs');
const SA = { 'apps/web/lib/db.ts': D, 'apps/web/lib/cobros.ts': cobros, 'apps/web/lib/mercado.ts': MER, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/dinero-alertas.ts': alertas, 'apps/web/lib/pagos/pasarela.ts': { pasarela: P }, 'apps/web/lib/admin.ts': { auditar }, 'next/cache': { revalidatePath() {} } };
const SOLA = cargarApp('apps/web/lib/devolucion-sola.ts', SA), NE = cargarApp('apps/web/lib/encargo-no-entregado.ts', { ...SA, 'apps/web/lib/devolucion-sola.ts': SOLA }), REP = cargarApp('apps/web/lib/repartidor.ts', SA), APT = cargarApp('apps/web/lib/apartados.ts', { ...SA, 'apps/web/lib/encargo-no-entregado.ts': NE });
const AYU = cargarApp('apps/web/lib/ayuda.ts', SA), AYC = cargarApp('apps/web/lib/ayuda-cita.ts', { ...SA, 'apps/web/lib/ayuda.ts': AYU });

const RUN = crypto.randomBytes(4).toString('hex'), B = `a1c-${RUN}`, ops = [], personas = [];
let NUM = Number(String(Date.now()).slice(-7));
const telNuevo = () => require('../lib/telefono-libre.cjs').telNuevo(q1);
async function persona() { const id = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Carrera', 'A1') returning id::text`, [await telNuevo()])).id; personas.push(id); return id; }
/* Un pedido del mercado con su línea ($30) y sus retenciones en el simulador: la primera ($35 si no se dice otra cosa) y, si va, la del OK por más. */
async function pedido(o = {}) {
  const num = `${o.kind === 'order' ? '' : o.kind === 'hold' ? 'A-' : 'M-'}8${String(++NUM).padStart(8, '0')}`, f = `pi_sim_a1_${RUN}_${num}_f`, x = `pi_sim_a1_${RUN}_${num}_x`, full = o.full ?? 3500, extra = o.extra ?? 0;
  for (const [pi, n] of [[f, full], [x, extra]]) if (n) await db.query(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, refunded_cents, card, capture_method) values ($1, $2, 0, $3, 'requires_capture', 0, 0, 'pm_sim_visa_4242', 'manual')`, [pi, n, `acct_sim_${B}`]);
  const op = (await q1(`with o as (insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, stage, mode, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, pay_status, cancel_reason, cancelled_at, driver_id, delivery_cents)
      values ($1, $13, 'hzl', $2, $3, $4, $11, $14, $12, now(), $5::jsonb, 3000, 3000, 'app', gen_random_uuid(), true, 'held', $6, case when $4 = 'cancelled' then now() end, $15::bigint, $16::int) returning id),
    l as (insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) select o.id, '{"es":"Carne a1","en":"Meat a1"}'::jsonb, 1, 3000, 3000, 0, '[]'::jsonb from o),
    p as (insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated, payment_method)
          select o.id, $3::uuid, $2, 'hzl', k, 'card', pi, n, n, 0, 'held', 'visa', '4242', now(), true, 'pm_sim_visa_4242' from o, (values ('full', $7::text, $8::int), ('extra', $9::text, $10::int)) v(k, pi, n) where n > 0)
    select id::text from o`, [num, B, U, o.st ?? 'confirmed', JSON.stringify({ est_cents: 3000, weighed_at: new Date().toISOString(), ...(o.kind === 'hold' ? { como: 'envio' } : {}), ...(o.det ?? {}) }), o.motivo ?? null, f, full, x, extra, ['order', 'hold'].includes(o.kind) ? null : o.detalle ?? 'pesado', o.modo ?? 'pickup', o.kind ?? 'market_order', o.etapa ?? 'accepted', o.driver ?? null, o.flete ?? 0])).id;
  ops.push(op);
  return { num, op, f, x };
}
const pagos = async (op) => (await db.query(`select kind as k, status as st, amount_cents::int as amt, refunded_cents::int as ref, id::text from payments where operation_id = $1::bigint order by payments.id`, [op])).rows;
const libro = async (op) => (await pagos(op)).map((p) => `${p.k}:${p.st}:${p.amt}:${p.ref}`).join(' ');
const devs = async (op) => (await db.query(`select r.amount_cents::int as n, r.status as st, r.idem_key as k from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint order by r.id`, [op])).rows;
// Cierra lo que se debe de un pedido ya cerrado (mercado › saldarSalida) y lo cuenta como quedó en la base.
const soltar = async (m) => { const antes = (await pagos(m.op)).filter((p) => p.st === 'held').map((p) => p.id); await MER.saldarSalida(m.op); const P = (await pagos(m.op)).filter((p) => antes.includes(p.id)), suma = (...E) => P.filter((p) => E.includes(p.st)).reduce((a, p) => a + p.amt, 0);
  const x = { liberado: suma('released'), retenido: suma('held'), cobrado: suma('captured', 'partially_refunded', 'refunded') }; return { ...x, e: x.cobrado ? 'cobrada' : x.retenido ? 'retenida' : x.liberado ? 'liberada' : 'nada', monto: x.cobrado || x.retenido }; };
const vence = (m) => db.query(`update refund_dues set next_at = now() where operation_id = $1::bigint`, [m.op]); // la próxima vuelta, sin esperar 10 minutos
const est = (op) => q1(`select status as st, cancelled_by as por, pay_status as pay, details ? 'approved_at' as ap from operations where id = $1::bigint`, [op]);
// Lo que la tarjeta pagó de verdad en la pasarela (capturado − devuelto) y lo que sigue retenido.
const tarjeta = async (m) => (await q1(`select coalesce(sum(captured_cents - refunded_cents), 0)::int as paga, count(*) filter (where status = 'requires_capture')::int as viva from sim_intents where id = any($1::text[])`, [[m.f, m.x]]));
const nada = async (m) => { const t = await tarjeta(m); return t.paga === 0 && t.viva === 0; };
// La cancelación de otro proceso (la de verdad, tras aceptar, es la pieza 3): sus candados en el orden del proyecto; `antesDeCerrar` corre con ellos tomados.
async function cancela(op, antesDeCerrar, motivo = null) {
  const c = await db.connect();
  try {
    await c.query('begin'); await c.query(`select 1 from payments where operation_id = $1::bigint order by payments.id for update`, [op]);
    const u = await c.query(`update operations set status = 'cancelled', cancelled_by = 'business', cancelled_at = now(), cancel_reason = $2, updated_at = now() where id = $1::bigint and status = 'confirmed'`, [op, motivo]);
    if (antesDeCerrar) await antesDeCerrar((await c.query('select pg_backend_pid() as p')).rows[0].p);
    await c.query('commit'); return u.rowCount;
  } catch (e) { await c.query('rollback').catch(() => undefined); throw e; } finally { c.release(); }
}
/* Espera a que alguien esté de verdad bloqueado por esa conexión (sin dormir a ciegas). */
const bloqueaA = async (pid) => { for (let i = 0; i < 200; i++) { if (Number((await q1(`select count(*)::int as n from pg_stat_activity where $1::int = any(pg_blocking_pids(pid))`, [pid])).n) > 0) return true; await esperar(25); } return false; };
const foto = async (op) => JSON.stringify([await libro(op), await devs(op), await est(op), (await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint`, [op])).n]);
let U;

async function limpiar() {
  const c = await db.connect();
  try {
    await c.query('begin'); await c.query('set local session_replication_role = replica');
    const pid = `(select id from payments where operation_id = any($1::bigint[]))`;
    await c.query(`delete from money_alert_notes where alert_id in (select id from money_alerts where business_id = $1)`, [B]);
    await c.query(`delete from money_alerts where business_id = $1`, [B]);
    await c.query(`delete from disputes where payment_id in ${pid}`, [ops]); await c.query(`delete from refunds where payment_id in ${pid}`, [ops]);
    await c.query(`delete from queue_items where subject_kind = 'help_request' and subject_id in (select id::text from help_requests where operation_id = any($1::bigint[]))`, [ops]); await c.query(`delete from help_requests where operation_id = any($1::bigint[])`, [ops]);
    await c.query(`delete from masked_calls where order_id = any($1::bigint[])`, [ops]);
    for (const t of ['delivery_proofs', 'delivery_offers', 'payments', 'order_business_cancellations', 'delivery_codes', 'operation_events', 'operation_lines']) await c.query(`delete from ${t} where operation_id = any($1::bigint[])`, [ops]);
    await c.query(`delete from operations where id = any($1::bigint[])`, [ops]);
    await c.query(`delete from sim_refunds where payment_intent like $1`, [`pi_sim_a1_${RUN}_%`]); await c.query(`delete from sim_intents where id like $1`, [`pi_sim_a1_${RUN}_%`]);
    await c.query(`delete from media where owner_kind = 'delivery' and owner_id = any($1::text[])`, [ops]); await c.query(`delete from delivery_drivers where business_id = $1`, [B]);
    await c.query(`delete from delivery_settings where business_id = $1`, [B]);
    await c.query(`delete from stripe_accounts where business_id = $1`, [B]); await c.query(`delete from business_stats_cache where business_id = $1`, [B]);
    await c.query('commit');
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
  // El negocio y las personas, con sus candados puestos: si algo más los nombra, se quedan suspendidos (nunca una referencia rota).
  await db.query(`delete from businesses where id = $1`, [B]).catch(() => db.query(`update businesses set status = 'suspended' where id = $1`, [B]));
  await db.query(`delete from users where id = any($1::uuid[])`, [personas]).catch(() => undefined);
}

(async () => {
  try {
    await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, 'hzl', 'NEG-MERC', $2, 'active', '{pedidos}')`, [B, `Prueba a1 ${RUN}`]);
    await db.query(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [B]);
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    await db.query(`insert into delivery_settings (business_id, pay_card) values ($1, true) on conflict (business_id) do update set pay_card = true`, [B]);
    U = await persona();

    console.log('0 · Sin carrera');
    { const m = await pedido(), r = await MER.aprobarPeso(U, m.num), e = await est(m.op);
      ok(r.ok && r.cobrado === 3000 && r.liberado === 500 && e.ap && e.pay === 'captured' && (await tarjeta(m)).paga === 3000, 'aprobar un pedido confirmado cobra lo real ($30) y suelta el resto', [r, e]);
      const f = await foto(m.op); ok((await MER.aprobarPeso(U, m.num)).ok && await foto(m.op) === f, 'el segundo toque no mueve nada'); }

    console.log('1 · Cancelar primero, aprobar después');
    { const m = await pedido(); let r, espero = false;
      const c0 = llamadas.cobrar.length;
      await cancela(m.op, async (pid) => { r = MER.aprobarPeso(U, m.num); espero = await bloqueaA(pid); }); r = await r;
      const e = await est(m.op);
      ok(espero, 'aprobar espera los candados de la cancelación');
      ok(!r.ok && r.msg.es === 'Este pedido se canceló. No se cobró nada.' && r.msg.en === 'This order was cancelled. Nothing was charged.', 'y contesta claro, ES/EN', r);
      ok(llamadas.cobrar.length === c0 && !e.ap && e.st === 'cancelled' && await nada(m), 'no llama a cobrar, no queda aprobado y la retención se suelta', [e, await libro(m.op)]); }
    { const m = await pedido({ full: 2000, det: { ok_mas: 1000 } }); let r, espero = false;
      // Espera su candado y encuentra la cancelación ANTES de retener lo de más (MER-0a): nada nuevo que soltar. Cancelado justo después de retener: mer0-dinero.
      const c0 = llamadas.cobrar.length, k = await db.connect();
      try {
        await k.query('begin'); await k.query(`select pg_advisory_xact_lock(hashtext('merc-mas:' || $1))`, [m.op]);
        const pid = (await k.query('select pg_backend_pid() as p')).rows[0].p; r = MER.aprobarPeso(U, m.num); espero = await bloqueaA(pid);
        await k.query(`update operations set status = 'cancelled', cancelled_by = 'business', cancelled_at = now(), updated_at = now() where id = $1::bigint`, [m.op]); await k.query('commit');
      } finally { k.release(); }
      r = await r; const L = await pagos(m.op);
      ok(espero && !r.ok && L.length === 1 && L.every((p) => p.st === 'released') && llamadas.cobrar.length === c0, 'con el OK por más: no retiene nada nuevo y lo primero se suelta, sin cobrar', [r, await libro(m.op)]);
      ok(Number((await q1(`select count(*)::int as n from sim_intents i join payments p on p.stripe_payment_intent = i.id where p.operation_id = $1::bigint and i.status = 'canceled'`, [m.op])).n) === 1, 'también en la pasarela');
      await db.query(`delete from sim_intents i using payments p where p.stripe_payment_intent = i.id and p.operation_id = $1::bigint and i.id not like $2`, [m.op, `pi_sim_a1_${RUN}_%`]); }

    console.log('2 · Aprobar primero, lo cancelan mientras la pasarela cobra');
    { const m = await pedido(); let c = 0; antes.set(m.f, async () => { c = await cancela(m.op); });
      const n0 = avisados.length, r = await MER.aprobarPeso(U, m.num), D1 = await devs(m.op), e = await est(m.op); await db.query(`update refund_dues set created_at = now() - interval '10 minutes' where operation_id = $1::bigint`, [m.op]); await SOLA.barrerDeudas(m.num); // aquí se canceló a mano, sin quien avise: lo dice el barrido
      ok(c === 1, 'la cancelación entra durante la llamada: no hay candados tomados');
      ok(await nada(m) && D1.length === 1 && D1[0].st === 'done' && D1[0].n === 3000 && D1[0].k === `mcx-${m.op}-p${(await pagos(m.op))[0].id}`, 'la pasarela cobró $30 y vuelven $30: el cliente acaba en $0', [await tarjeta(m), D1]);
      ok(!r.cobrado && e.pay === 'refunded' && !avisados.slice(n0).some((a) => ['merc_cobrado', 'biz_merc_ok'].includes(a[0])) && avisados.slice(n0).filter((a) => a[0] === 'dev_sola').length === 1, 'nadie le dice «se cobró»: le llega la devolución', [r, e]);
      const f = await foto(m.op); await MER.repararMercado(B); await MER.repararMercado(B); ok(await foto(m.op) === f, 'dos barridos más no mueven nada'); }
    { const m = await pedido({ full: 2000, extra: 1500 }); let s; antes.set(m.f, async () => { await cancela(m.op); s = await soltar(m); });
      const r = await MER.aprobarPeso(U, m.num);
      ok(s.e === 'liberada' && s.liberado === 3500 && !r.cobrado && await nada(m) && (await devs(m.op)).length === 0, 'si soltaron antes, la captura no sale: $0 y nada que devolver', [s, await libro(m.op)]); }
    { const m = await pedido({ full: 2000, extra: 1500 }); let s; despues.set(m.f, async () => { if (!s) { await cancela(m.op); s = await soltar(m); } });
      await MER.aprobarPeso(U, m.num); await MER.repararMercado(B);
      ok(s.e === 'cobrada' && s.cobrado === 2000 && s.liberado === 1500 && s.retenido === 0, 'soltar en medio dice la verdad: $20 ya cobrados, $15 sueltos', s);
      ok(await nada(m) && (await devs(m.op)).reduce((a, x) => a + x.n, 0) === 2000, 'y los $20 vuelven', [await libro(m.op), await devs(m.op)]); }

    console.log('3 · Liquidar mira el estado bajo candado');
    { const m = await pedido(); let r, espero = false; const c0 = llamadas.cobrar.length;
      await cancela(m.op, async (pid) => { r = MER.liquidarMercado(m.op); espero = await bloqueaA(pid); }); r = await r;
      ok(espero && r.cobrado === 0 && llamadas.cobrar.length === c0 && (await tarjeta(m)).viva === 1, 'espera a la cancelación y no cobra', r); }
    for (const [st, motivo, cobra] of [['pending', null, false], ['declined', null, false], ['expired', null, false], ['cancelled', null, false], ['cancelled', 'enc_no_llevado', false], ['done', null, true], ['confirmed', null, true]]) {
      const m = await pedido({ st, motivo }), r = await MER.liquidarMercado(m.op), t = await tarjeta(m);
      ok(cobra ? r.cobrado === 3000 && t.paga === 3000 : r.cobrado === 0 && t.paga === 0 && t.viva === 1, `${st}${motivo ? ` (${motivo})` : ''}: ${cobra ? 'cobra lo real' : 'no cobra'}`, [r, t]);
      if (!cobra) await db.query(`update operations set status = 'cancelled' where id = $1::bigint`, [m.op]);
    }

    { const m = await pedido({ st: 'cancelled', motivo: 'enc_nadie', flete: 300 }), k = await pedido({ st: 'cancelled', motivo: 'enc_nadie' }); await MER.liquidarMercado(m.op); await MER.liquidarMercado(k.op); const t = await tarjeta(m);
      ok(t.paga === 300 && t.viva === 0 && await nada(k), 'cancelled (enc_nadie): cobra solo el envío y suelta el resto; con envío gratis, nada', [t, await tarjeta(k)]); }

    console.log('4 · saldarSalida suelta la primera y la de más');
    { const m = await pedido({ st: 'cancelled', full: 2000, extra: 1000 }), s = await soltar(m);
      ok(s.e === 'liberada' && s.liberado === 3000 && s.retenido === 0 && await nada(m) && (await est(m.op)).pay === 'released', 'las dos sueltas, en el libro y en la pasarela', [s, await libro(m.op)]);
      const f = await foto(m.op), s2 = await soltar(m); ok(s2.e === 'nada' && await foto(m.op) === f, 'otra vez: nada'); }
    for (const cual of ['x', 'f']) {
      const m = await pedido({ st: 'cancelled', full: 2000, extra: 1000 }); atascadas.add(m[cual]);
      const s = await soltar(m), n = cual === 'x' ? 1000 : 2000;
      ok(s.e === 'retenida' && s.monto === n && s.retenido === n && s.liberado === 3000 - n && (await est(m.op)).pay === 'held', `${cual === 'x' ? 'la de más' : 'la primera'} no se suelta: «retenida» con su monto y el pedido sigue 'held'`, [s, await est(m.op)]);
      atascadas.delete(m[cual]); await vence(m); await MER.repararMercado(B);
      ok(await nada(m) && (await est(m.op)).pay === 'released' && (await pagos(m.op)).every((p) => p.st === 'released'), 'el barrido la suelta después', await libro(m.op));
    }

    console.log('5 · El barrido');
    // Cobrado y cancelado, con el proceso muerto antes de devolver.
    const muerto = async (o = {}) => { const m = await pedido(o); await MER.liquidarMercado(m.op); await cancela(m.op, null, o.fin ?? null); return m; };
    { const m = await muerto({ full: 2000, extra: 1500, det: { approved_at: new Date().toISOString() } }); await Promise.all([MER.repararMercado(B), MER.repararMercado(B)]);
      const D1 = await devs(m.op), L = await pagos(m.op);
      ok(await nada(m) && D1.length === 2 && D1.every((x) => x.st === 'done') && L.every((p) => p.ref === p.amt && D1.some((x) => x.k === `mcx-${m.op}-p${p.id}`)), 'dos barridos a la vez: cada cobro vuelve entero, una sola vez', [D1, await libro(m.op)]);
      const f = await foto(m.op), n = llamadas.devolver.length; await MER.repararMercado(B); ok(await foto(m.op) === f && llamadas.devolver.length === n, 'repetir no mueve nada ni llama a la pasarela'); }
    { const m = await muerto(), p = (await pagos(m.op))[0];
      const r = await cobros.devolverPago({ paymentId: p.id, centavos: 1000, por: 'admin', actorId: null, motivo: 'parcial de prueba', idem: `a1-${RUN}-parcial` });
      await MER.repararMercado(B); const D1 = await devs(m.op);
      ok(r.ok && D1.length === 2 && D1[1].n === 2000 && (await tarjeta(m)).paga === 0, 'con $10 ya devueltos vuelven los $20 que faltan, nunca más de lo cobrado', D1); }
    { const m = await muerto(), p = (await pagos(m.op))[0];
      const a = await D.tx((c) => cobros.anotarDevolucionPago(c, { paymentId: p.id, centavos: 1000, por: 'admin', actorId: null, motivo: 'en camino de prueba', idem: `a1-${RUN}-camino` }));
      await MER.repararMercado(B); const D1 = await devs(m.op);
      ok(a.ok && D1.length === 1 && D1[0].st === 'pending', 'con otra devolución en camino no anota encima', D1);
      await cobros.ejecutarDevolucionPago(a.id); await vence(m); await MER.repararMercado(B); await SOLA.saldar(`mcx-${m.op}`); // la deuda se salda cuando le toca
      ok((await tarjeta(m)).paga === 0 && (await devs(m.op)).length === 2, 'cuando esa termina, vuelve el resto', await devs(m.op)); }
    { const m = await muerto(); noDevuelve = true; await MER.repararMercado(B); noDevuelve = false; const n = llamadas.devolver.length; await MER.repararMercado(B);
      const D1 = await devs(m.op), al = await q1(`select count(*)::int as n from money_alerts where kind = 'refund_stuck' and business_id = $1`, [B]);
      ok(D1.length === 1 && D1[0].st === 'failed' && llamadas.devolver.length === n && al.n === 1, 'la que la pasarela negó: una alerta al equipo y no se repite sola', [D1, al]); }
    { const m = await muerto(), p = (await pagos(m.op))[0];
      await db.query(`insert into disputes (payment_id, stripe_dispute_id, amount_cents, status) values ($1::bigint, $2, 3000, 'needs_response')`, [p.id, `dp_a1_${RUN}`]);
      await MER.repararMercado(B); ok((await devs(m.op)).length === 0, 'con una disputa abierta no se devuelve aparte', await devs(m.op)); }
    { const m = await pedido({ st: 'cancelled', motivo: 'enc_nadie', flete: 300 }), k = await pedido({ st: 'cancelled' }), d = await pedido({ st: 'done' });
      await MER.repararMercado(B);
      ok((await tarjeta(m)).paga === 300 && (await tarjeta(m)).viva === 0 && (await tarjeta(d)).paga === 3000 && await nada(k), 'de «nadie abrió», solo el envío; lo terminado se cobra; el cancelado se suelta', [await libro(m.op), await libro(d.op), await libro(k.op)]);
      const f = await foto(m.op); await MER.repararMercado(B); ok(await foto(m.op) === f && (await devs(m.op)).length === 0, 'y lo de «nadie abrió» no se devuelve en la siguiente pasada'); }

    console.log('7 · Cancelar de verdad');
    const neg = (m) => CX.cancelarAceptadoNegocio({ negocio: B, numero: m.num, userId: U, motivo: 'cierre', texto: null, puedeDrive: true });
    const eq = (m) => CX.cancelarAceptadoEquipo({ id: ADM, role: 'admin', cities: [], ciudadesRol: [], puede: () => true }, { numero: m.num, motivo: 'error' });
    const ADM = await persona(), cxs = async (op) => (await q1(`select count(*)::int as n from order_business_cancellations where operation_id = $1::bigint`, [op])).n;
    const alCliente = (n0) => new Set(avisados.slice(n0).filter((a) => ['merc_cx_neg', 'cx_equipo'].includes(a[0])).map((a) => a[2].unaVez)).size;
    const eventos = async (op) => (await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'cancelled'`, [op])).n;
    for (const quien of [neg, eq]) {
      const m = await pedido({ modo: 'delivery', detalle: 'listo' }), c = await db.connect(); let r, espero = false;
      try { // «Va en camino» tiene el pedido y sale primero: la cancelación espera, relee y no toca el dinero
        await c.query('begin'); await c.query(`select 1 from operations where id = $1::bigint for update`, [m.op]);
        r = quien(m); espero = await bloqueaA((await c.query('select pg_backend_pid() as p')).rows[0].p);
        await c.query(`update operations set stage = 'on_the_way', status_detail = 'camino', updated_at = now() where id = $1::bigint`, [m.op]); await c.query('commit');
      } finally { c.release(); }
      r = await r; ok(espero && !r.ok && (await est(m.op)).st === 'confirmed' && (await tarjeta(m)).viva === 1 && await cxs(m.op) === 0, `${quien === neg ? 'el negocio' : 'el equipo'} cancela cuando ya salía: espera, lo dice y no mueve dinero`, r);
    }
    for (let i = 0; i < 6; i++) {
      const m = await pedido({ modo: 'delivery', detalle: 'listo' }), [r, s] = await Promise.all(i % 2 ? [neg(m), MER.pasoMercado(B, m.num, 'camino', U)] : [MER.pasoMercado(B, m.num, 'camino', U), neg(m)].reverse()), e = await est(m.op), t = await tarjeta(m);
      const gana = e.st === 'cancelled';
      if (!(gana ? r.ok && !s.ok && await nada(m) : !r.ok && s.ok && t.viva === 1)) { ok(false, `cancelar y «Va en camino» a la vez (${i})`, [r, s, e, t]); break; }
      if (i === 5) ok(true, 'cancelar y «Va en camino» a la vez, 6 veces: gana una sola y el dinero va con ella');
    }
    for (const cuando of ['antes', 'despues']) { const m = await pedido({ full: 2000, extra: 1500 }), n0 = avisados.length; let c; (cuando === 'antes' ? antes : despues).set(m.f, async () => { c ??= await neg(m); });
      await MER.aprobarPeso(U, m.num); await MER.repararMercado(B); const V = await devs(m.op);
      ok(c.ok && await nada(m) && new Set(V.map((x) => x.k)).size === V.length && alCliente(n0) === 1 && !avisados.slice(n0).some((a) => a[0] === 'merc_cobrado'), `cancelan ${cuando === 'antes' ? 'justo antes de' : 'justo después de'} que la pasarela cobre el «Está bien»: el cliente acaba en $0`, [c, await tarjeta(m), V]); }
    for (let i = 0; i < 6; i++) {
      const m = await pedido({ full: 2000, extra: 1500 }), P2 = [() => neg(m), () => MER.aprobarPeso(U, m.num)]; const R = await Promise.all((i % 2 ? P2 : P2.reverse()).map((f) => f())); await MER.repararMercado(B);
      const e = await est(m.op), bien = e.st === 'cancelled' && await nada(m); // aprobar no saca al pedido de lo cancelable: la cancelación siempre entra
      if (!bien) { ok(false, `cancelar y aprobar a la vez (${i})`, [R, e, await tarjeta(m), await devs(m.op)]); break; }
      if (i === 5) ok(true, 'cancelar y «Está bien, cobrar» a la vez, 6 veces: siempre cancelado y en $0');
    }
    for (const [que, dos] of [['dos toques del negocio', (m) => [neg(m), neg(m)]], ['negocio y equipo a la vez', (m) => [neg(m), eq(m)]]]) for (const cobrado of [false, true]) {
      const m = await pedido({ extra: 700 }), n0 = avisados.length; if (cobrado) await MER.liquidarMercado(m.op);
      const pago0 = (await tarjeta(m)).paga, d0 = llamadas.devolver.length, R = await Promise.all(dos(m)), V = await devs(m.op), e = await est(m.op);
      ok(R.some((r) => r.ok) && await nada(m) && V.reduce((a, x) => a + x.n, 0) === pago0 && new Set(V.map((x) => x.k)).size === V.length && llamadas.devolver.length - d0 === V.length && await eventos(m.op) === 1
        && await cxs(m.op) === (e.por === 'admin' ? 0 : 1) && alCliente(n0) === 1, `${que}, ${cobrado ? 'cobrado' : 'retenido'}: un cierre, una devolución por cobro y un aviso`, [R, e, V]);
    }
    for (const quien of [neg, eq]) for (const cobrado of [false, true]) {
      const m = await pedido({ extra: 700 }); if (cobrado) await MER.liquidarMercado(m.op);
      muere = true; const r = await quien(m).catch(() => 'cayó'); muere = false;
      const e = await est(m.op), antesT = await tarjeta(m);
      await db.query(`update refunds r set created_at = now() - interval '5 minutes' from payments p where p.id = r.payment_id and p.operation_id = $1::bigint and r.status = 'pending'`, [m.op]); // el barrido espera 2 min
      await cobros.barrerDevolucionesPago(); await MER.repararMercado(B); const V = await devs(m.op);
      ok(e.st === 'cancelled' && !(antesT.paga === 0 && antesT.viva === 0) && await nada(m) && V.every((x) => x.st === 'done') && V.length <= 2, `el proceso muere tras el commit (${quien === neg ? 'negocio' : 'equipo'}, ${cobrado ? 'cobrado' : 'retenido'}): lo termina el barrido`, [r, e, antesT, await tarjeta(m), V]);
      const f = await foto(m.op); await cobros.barrerDevolucionesPago(); await MER.repararMercado(B); ok(await foto(m.op) === f, 'y otra pasada no mueve nada');
    }

    console.log('8 · «No se pudo entregar»');
    const RP = await persona(), DV = (await q1(`insert into delivery_drivers (business_id, user_id, display_name, status, accepted_at) values ($1, $2, 'Reparte', 'active', now()) returning id::text`, [B, RP])).id;
    const NADIE = 'enc_nadie', NO = 'enc_no_llevado', KINDS = [['order', 'Comida'], ['market_order', 'Mercados'], ['hold', 'Tiendas']];
    const cobra = async (m) => { if (m.kind === 'market_order') await MER.liquidarMercado(m.op); else await cobros.cobrarOperacion(m.op); };
    // En camino con RP ($30 y $3 de envío), con sus tres pruebas si va a ser «nadie».
    const sale = async (kind, o = {}) => { const m = { kind, ...(await pedido({ kind, modo: 'delivery', etapa: 'on_the_way', detalle: 'camino', driver: DV, flete: 300, full: 3300, ...o })) };
      await db.query(`insert into operation_events (operation_id, kind, actor, actor_id, note, at) values ($1::bigint, 'driver_arrived', 'member', $2, '{}', now() - interval '6 minutes')`, [m.op, RP]);
      await D.tx(async (c) => { await c.query('set local session_replication_role = replica');
        await c.query(`insert into masked_calls (city_id, order_id, caller_role, caller_user, callee_role, status, provider, expires_at, created_at, pin_salt, pin_hash, claimed_at, rang_at, call_ref, ended_at)
          select 'hzl', $1::bigint, 'driver', $2, 'customer', 'missed', 'simulador', now(), now() - interval '4 minutes', md5('a'), md5('a') || md5('a'), now() - g * interval '100 seconds', now() - g * interval '100 seconds', 'a1car-' || $1::text || '-' || g, now() - g * interval '100 seconds' + interval '25 seconds' from generate_series(2, 1, -1) g`, [m.op, RP]); });
      const f = (await q1(`insert into media (owner_kind, owner_id, url, uploaded_by, private) values ('delivery', $1, $2, $3, true) returning id::text`, [m.op, `/api/entrega/foto/a1-${crypto.randomUUID()}`, RP])).id;
      await db.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'driver_nobody', 'member', $2, $3::jsonb)`, [m.op, RP, JSON.stringify({ es: 'a1', en: 'a1', foto: f })]);
      if (o.cobrado) await cobra(m); return m; };
    const total = (m) => (m.extra ?? 0) + 3300, cierraNo = (m, motivo = NO, visto) => NE.noEntregado({ negocio: B, numero: m.num, userId: U, motivo, visto: visto ?? (motivo === NO ? total(m) : m.kind === 'order' ? 0 : total(m) - 300) });
    const nd = async (op) => (await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'not_delivered'`, [op])).n;
    const suAviso = (m) => new Set(avisados.filter((a) => a[0] === 'dlv_no_entregado' && a[2].unaVez.endsWith(`:${m.op}`)).map((a) => a[2].unaVez)).size;
    const quedaCon = (m, motivo) => (motivo === NO ? 0 : m.kind === 'order' ? 3300 : 300), red = async () => { await cobros.barrerDevolucionesPago(); await cobros.repararPagos(B).catch((e) => { if (!/ 3 de \d+ fallaron \(mercado, apartados, estimados\)/.test(e.message)) throw e; }); /* esas tres no se cargan aquí: van abajo */ await MER.repararMercado(B); await APT.repararApartados(B); await NE.barrerNoEntregados(); /* si las dos devoluciones chocaron, lo que falta queda como deuda y se reintenta más tarde: se adelanta el reloj */ await db.query(`update refund_dues d set next_at = now(), created_at = d.created_at - interval '5 minutes' from operations o where o.id = d.operation_id and o.business_id = $1 and d.status <> 'done'`, [B]); await SOLA.barrerDeudas(); };
    for (const [kind, que] of KINDS.slice(0, 2)) for (const motivo of [NO, NADIE]) { const g = { done: 0, cancelled: 0 }, mal = [];
      for (let i = 0; i < 6; i++) { const m = await sale(kind, { cobrado: i % 3 === 0 }), fs = [() => cierraNo(m, motivo), () => REP.pasoRepartidor(RP, m.num, 'entregado')], R = await Promise.all((i % 2 ? fs : fs.reverse()).map((f) => f())); if (!(i % 2)) R.reverse();
        await red(); const e = await est(m.op), t = await tarjeta(m); g[e.st]++;
        if (!(t.viva === 0 && (e.st === 'cancelled' ? R[0].ok && !R[1].ok && t.paga === quedaCon(m, motivo) : e.st === 'done' && !R[0].ok && R[1].ok && t.paga === 3300))) mal.push([i, R, e, t]); }
      ok(!mal.length, `${que}, «Entregado» y «No se entregó» (${motivo}) a la vez, 6 veces: gana una y el dinero va con ella (${g.done}/${g.cancelled})`, mal); }
    for (const [kind, que] of KINDS) for (const motivo of kind === 'hold' ? [NO] : [NO, NADIE]) for (const cobrado of [false, true]) {
      const m = await sale(kind, { cobrado }), pago0 = (await tarjeta(m)).paga, R = await Promise.all([cierraNo(m, motivo), cierraNo(m, motivo), cierraNo(m, motivo)]); const t = await tarjeta(m), V = await devs(m.op);
      ok(R.every((r) => r.ok) && R.filter((r) => !r.ya).length === 1 && t.viva === 0 && t.paga === quedaCon(m, motivo) && await nd(m.op) === 1 && suAviso(m) === 1 && new Set(V.map((x) => x.k)).size === V.length && V.reduce((a, x) => a + x.n, 0) === Math.max(0, pago0 - quedaCon(m, motivo)), `${que} (${motivo}, ${cobrado ? 'cobrado' : 'retenido'}), tres toques a la vez: un cierre, una devolución y un aviso`, [R, t, V]); }
    for (const [kind, que] of KINDS) { const mal = []; for (let i = 0; i < 6; i++) { const m = await sale(kind, { cobrado: true }), p = (await pagos(m.op))[0], motivo = kind === 'hold' || i % 2 ? NO : NADIE;
        const dev = () => cobros.devolverPago({ paymentId: p.id, centavos: 1000, por: 'admin', actorId: null, motivo: 'a la vez', idem: `a1-${RUN}-vez-${m.op}` }), fs = [() => cierraNo(m, motivo), dev], R = await Promise.all((i % 3 ? fs : fs.reverse()).map((f) => f())); if (i % 3 === 0) R.reverse();
        if (!R[0].ok) R.push(await cierraNo(m, motivo, R[0].cambio)); await red(); const V = await devs(m.op), t = await tarjeta(m), s = V.filter((x) => x.st === 'done').reduce((a, x) => a + x.n, 0);
        const bien = motivo === NO ? t.paga === 0 : kind === 'order' ? t.paga === 3300 - (R[1].ok ? 1000 : 0) : t.paga <= 300 && t.paga >= 0;
        if (!(s <= 3300 && t.paga >= 0 && (await est(m.op)).st === 'cancelled' && bien)) mal.push([i, motivo, R, V, t]); }
      ok(!mal.length, `${que}: con «Devolver dinero» a la vez, nunca más de lo cobrado`, mal); }
    for (const [kind, que] of KINDS) for (const motivo of kind === 'hold' ? [NO] : [NO, NADIE]) for (const cobrado of [false, true]) {
      const m = await sale(kind, { cobrado: cobrado || (kind === 'order' && motivo === NADIE) }); muere = true; const n0 = avisados.length; await cierraNo(m, motivo).catch(() => 'cayó'); muere = false; if (motivo !== NO) avisados.length = n0; // S-82 · con la deuda escrita, un fallo de la pasarela no corta el aviso: sale al cerrar y no se repite
      const e = await est(m.op); await db.query(`update refund_dues set next_at = now(), created_at = now() - interval '5 minutes' where operation_id = $1::bigint`, [m.op]); await db.query(`update refunds r set created_at = now() - interval '5 minutes' from payments p where p.id = r.payment_id and p.operation_id = $1::bigint and r.status = 'pending'`, [m.op]); await db.query(`update operations set cancelled_at = now() - interval '5 minutes' where id = $1::bigint`, [m.op]);
      await red(); const t = await tarjeta(m), f = await foto(m.op); await red();
      ok(e.st === 'cancelled' && t.viva === 0 && t.paga === quedaCon(m, motivo) && suAviso(m) === 1 && await foto(m.op) === f, `${que} (${motivo}, ${cobrado ? 'cobrado' : 'retenido'}): el proceso muere tras el commit y el barrido lo termina, dinero y aviso`, [e, t, await devs(m.op)]); }
    for (const [kind, que] of KINDS) for (const cuando of ['antes', 'despues']) for (const motivo of kind === 'market_order' ? [NO, NADIE] : [NO]) {
      const m = await sale(kind); let c; (cuando === 'antes' ? antes : despues).set(m.f, async () => { c ??= await cierraNo(m, motivo); });
      if (kind === 'hold') await APT.cobrarApartado(m.op, { sistema: 'apartados' }); else await cobra(m);
      await db.query(`update operations set cancelled_at = now() - interval '5 minutes' where id = $1::bigint`, [m.op]); await red(); const t = await tarjeta(m), V = await devs(m.op);
      ok(c?.ok && t.viva === 0 && t.paga === quedaCon(m, motivo) && new Set(V.map((x) => x.k)).size === V.length, `${que} (${motivo}): se cierra justo ${cuando === 'antes' ? 'antes' : 'después'} de que la pasarela cobre: queda lo que toca`, [c, t, V, await est(m.op)]); }

    // Pieza 5 · «No me llegó» contra el cierre y contra «Entregado»: la ayuda queda, y nada vuelve dos veces. Cada pedido, de otra persona (el tope de ayudas es de cada una).
    const U0 = U, tarde = async (kind, o) => { U = await persona(); const m = await sale(kind, o); m.uid = U; U = U0; await db.query(`insert into operation_events (operation_id, kind, actor, at) values ($1::bigint, 'on_the_way', 'member', now() - interval '20 days')`, [m.op]); return m; };
    const pide = (m) => (m.kind === 'order' ? AYU.pedirAyuda(m.uid, m.num, { reason: 'nollego', wants: 'devolver' }) : AYC.pedirAyudaCita(m.uid, m.num, { reason: 'nollego', wants: 'rev', body: 'No ha llegado nada a mi casa' }));
    const ayuda = (m) => q1(`select count(*)::int as n, min(status) as st from help_requests where operation_id = $1::bigint`, [m.op]), responde = (m) => AYC.responderAyudaCita(B, m.num, { decision: 'ok', texto: 'Te lo devolvemos', monto: null, clave: crypto.randomUUID() }, U0, true);
    for (const [kind, que] of KINDS) { const mal = []; for (let i = 0; i < 6; i++) { const m = await tarde(kind, { cobrado: i % 3 === 0 }), motivo = kind === 'hold' || i % 2 ? NO : NADIE, fs = [() => pide(m), () => cierraNo(m, motivo), () => pide(m)], R = await Promise.all((i % 2 ? fs : [...fs].reverse()).map((f) => f())); if (!(i % 2)) R.reverse();
        await red(); const t = await tarjeta(m), H = await ayuda(m); if (!(R[1].ok && [R[0], R[2]].filter((r) => r.ok).length === 1 && H.n === 1 && H.st === 'open' && t.viva === 0 && t.paga === quedaCon(m, motivo) && await nd(m.op) === 1)) mal.push([i, motivo, R, H, t]); }
      ok(!mal.length, `${que}: «No me llegó» (dos toques) y el cierre a la vez, 6 veces: una ayuda abierta, un cierre y el dinero del cierre`, mal); }
    for (const [kind, que] of KINDS.slice(1)) { const mal = []; for (let i = 0; i < 6; i++) { const m = await tarde(kind, { cobrado: i % 2 === 0 }); await pide(m); const fs = [() => responde(m), () => cierraNo(m, NO)], R = await Promise.all((i % 3 ? fs : [...fs].reverse()).map((f) => f())); if (!(i % 3)) R.reverse();
        if (!R[1].ok) R.push(await cierraNo(m, NO, R[1].cambio)); await red(); const t = await tarjeta(m), V = (await devs(m.op)).filter((x) => x.st === 'done').reduce((a, x) => a + x.n, 0);
        if (!((R[2] ?? R[1]).ok && t.paga === 0 && t.viva === 0 && V === (i % 2 === 0 ? 3300 : 0) && (R[0].ok || R[0].cerrar === NO || R[0].msg))) mal.push([i, R, t, V]); }
      ok(!mal.length, `${que}: el negocio acepta devolver y cierra a la vez, 6 veces: vuelve todo, una sola vez`, mal); }

    console.log('6 · Lo que trae la base');
    { const t = (await db.query(`select key from notif_templates where key in ('dlv_no_entregado', 'biz_dlv_camino', 'cx_equipo', 'biz_cx_equipo') and title->>'es' <> '' and title->>'en' <> '' and body->>'es' <> '' and body->>'en' <> ''`)).rows;
      const a = await alertas.alertar('entrega_stuck', `entrega:a1-${RUN}`, { monto: 3000, negocio: B, ciudad: 'hzl', detalle: { es: 'Prueba a1', en: 'Test a1' } });
      const ix = await q1(`select indisvalid as v from pg_index where indexrelid = to_regclass('operations_en_camino_idx')`);
      ok(t.length === 4 && a && ix?.v, 'los cuatro avisos ES/EN, la alerta entrega_stuck y el índice de «en camino»', [t, a, ix]); }
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally {
    await limpiar().catch((e) => { fallas++; console.log('  ✗ limpiar:', e.message); });
    const q = await q1(`select (select count(*) from operations where business_id = $1)::int + (select count(*) from money_alerts where business_id = $1)::int as n`, [B]).catch(() => ({ n: -1 }));
    ok(q.n === 0, 'no deja pedidos ni alertas suyas', q);
    await db.end().catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} a1-carreras: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
