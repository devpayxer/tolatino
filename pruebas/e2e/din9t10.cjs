// 22 nov (0209) · Dinero, lo que queda después de 9t8 (LAUNCH «Dinero por clase: lo que queda después de 9t8» (a), (b) y (d)). Contra la base de pruebas y con
// una pasarela de mentira (sin servidor), con los archivos REALES de apps/web (cobros, boletos-despues, dinero-alertas, devolucion-consulta, consulta-pasarela,
// patrocinio), transpilados con pruebas/lib/ts-servidor.cjs. La misma armazón que din9t7 y din9t8.
//   1. «Devolver otra vez» unos boletos desde su refund_failed: lo ofrece el servidor (el monto de la fallida); dos personas a la vez = una sola devolución,
//      una llamada a Stripe, una auditoría; el mismo toque otra vez no devuelve más; la persona recibe su aviso; la alerta de antes se cierra; la comisión
//      cedida y lo devuelto de la cancelación del evento vuelven a contar (el libro del organizador: evt_liq_calc).
//   2. Stripe dice que no a la de otra vez: queda fallida con SU alerta (desde la que se puede devolver otra vez) y la de antes se reabre; la cadena cuenta la
//      comisión una sola vez. Sin respuesta: en camino y el barrido la termina con la misma llave. Stripe la da por fallida después (webhook): su alerta con
//      los boletos y la de antes se reabre.
//   3. Los límites (la base): nunca más de lo cobrado menos lo devuelto (devolución parcial previa), no con disputa, no de una que no falló, no por otro monto,
//      no sin persona del equipo, no de una que no es de boletos, una sola por fallida, la fallida no deja de estarlo.
//   4. La carrera de «Resolver a mano» mientras el barrido la manda, con el orden controlado: la pasarela se detiene a mitad del envío, «Resolver a mano»
//      pregunta (Stripe todavía no la muestra) e intenta marcarla; la base no lo deja (se mandó hace menos de 10 minutos); al soltar, Stripe contesta y
//      queda hecha una vez (sin el arreglo: queda marcada a mano Y devuelta en Stripe, el cliente cobra dos veces). Pasados los minutos, sí se deja.
//   5. (d) La devolución de un patrocinio que primero quedó «sin respuesta» y después Stripe dio por fallida: la fila dice lo último que dijo Stripe (cuándo y
//      con qué código) y ofrece «Resolver a mano», que la cierra.
//   6. (2 dic, 0266) El martes del organizador con la liquidación REAL (liquidar): (i) fecha cancelada y la devolución fallida antes del martes → NO se
//      paga (retenido 'devolucion', aviso y panel con el motivo ES/EN; la base tampoco deja pasar a 'paying'); devuelta otra vez → sale solo, sin ese
//      dinero; (ii) fallida después del martes → ni deuda ni reversión al devolverla otra vez.
//   7. (2 dic) Con un boleto transferido y devolución parcial: la cancelación real (anotarDevolucionTotal) del que tiene quien lo recibió; devuelta otra vez,
//      va a la tarjeta de quien pagó (el aviso a él), la comisión cedida vuelve a contar una vez, y los boletos y su línea no cambian.
//   8. (2 dic, 0266) «Devuelta por fuera»: cuenta en el libro (y su comisión cedida), una vez, cierra la alerta y suelta el martes; nunca después «otra
//      vez»; con el martes ya pagado entero, el organizador la debe y revertirDeudas se lo revierte una vez; en una cadena, solo la última.
//   9. (Revisión de Fable de 4481db6) Lo que deja el martes retenido para siempre o lo suelta mintiendo: «Resuelta» a secas en una de boletos sin resolver (no
//      se deja; sigue con sus dos caminos), «Soltar» una retención 'devolucion' (no se deja), la disputa perdida que ya le devolvió el banco (la resuelve sin
//      marca de «por fuera», con su auditoría; una menor no), la carrera de liquidar (la base frena 'paying': se retiene, la tarea no falla) y la antigüedad
//      (evt_devolucion_alerta_dias: el Inicio y la alerta).
//  10. (Revisión de Fable de d46aac2) «Devuelta por fuera» con una disputa abierta (no se ofrece, dice por qué, el servidor y la base la rechazan; perdida la
//      resuelve el banco, ganada vuelve a salir), el banco que llega mientras una marca espera su fila (la salta sin error) y el orden de los candados
//      (quien pasa a 'failed' toma el cobro antes que la devolución). (Revisión de Fable de c6b39c6) La disputa que se anota a la vez que «por fuera»
//      (espera el cobro y la rechaza) y quien cierra una devolución o da por fallida una de boletos: también el cobro primero. (Revisión de ce1ad99) Con el
//      caso de Soporte o la solicitud de Ayuda con la cita tomados, cerrar y dar por fallida esperan el caso sin tener el cobro. (Revisión de 546e024, m2)
//      También la de la cola de Soporte (sop-q): dar por fallida espera su solicitud y le resta lo devuelto.
// Uso: DATABASE_URL=… node pruebas/e2e/din9t10.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const { completarPasarela } = require('../lib/pasarela-mentira.cjs');
const { esFijo } = require('../lib/telefonos-fijos.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const hex = () => crypto.randomBytes(6).toString('hex');

// ── Los módulos reales, con lo de afuera de mentira ──
const D = cargar('apps/web/lib/db.ts');
const avisados = [];
const avisos = { avisar: async (u, t, v) => { avisados.push(['u', u, t, v]); }, avisarMuchos: async () => undefined, avisarNegocio: async (b, t, v) => { avisados.push(['b', b, t, v]); } };
const auditarStaff = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, after, reason) values ('staff', $1, $2, $3, $4, $5, $6)`,
  [a.actor, a.action, a.targetKind, a.targetId ?? null, JSON.stringify(a.after ?? null), a.reason ?? null]);
// La pasarela de mentira: una vez por llave (como Stripe con Idempotency-Key), guarda la metadata y contesta la consulta como Stripe. `freno`: una promesa que
// detiene la llamada ANTES de que Stripe la registre (la carrera de la parte 4: mientras tanto, la consulta no la ve).
// conf3 · Lo que esta mentira no modela lo contesta el simulador real (pruebas/lib/pasarela-mentira.cjs): el barrido recoge lo que otra prueba dejó.
const P = completarPasarela({
  modo: () => 'simulador', hechas: new Map(), plan: [], para: null, stripe: new Map(), caida: false, idems: [], freno: null, enFreno: null,
  paso(idem) { return this.plan.length && (!this.para || idem.startsWith(this.para)) ? this.plan.shift() : 'ok'; },
  async devolver(pi, n, idem, o = {}) {
    this.idems.push(idem);
    if (this.freno && (!this.para || idem.startsWith(this.para))) { const f = this.freno; this.freno = null; this.enFreno?.(); await f; }
    const paso = this.paso(idem);
    if (paso === 'red') return { ok: false, codigo: 'red' };
    if (paso === 'no') return { ok: false, codigo: 'expired_or_canceled_card' };
    if (!this.hechas.has(idem)) this.hechas.set(idem, { id: `re_fake_0209_${hex()}`, objeto: pi, n, meta: { ...(o.meta ?? {}) } });
    return { ok: true, id: this.hechas.get(idem).id };
  },
  async buscarDevolucion(ref, medio, objeto) {
    if (this.caida) return { ok: false };
    const H = this.stripe.get(ref) ?? [...this.hechas.values()].filter((d) => d.objeto === objeto && d.meta.tl_intencion === ref).map((d) => ({ id: d.id, estado: 'hecho', centavos: d.n }));
    return H.length > 1 ? { ok: true, varios: H } : { ok: true, hallado: H[0] ?? null };
  },
  buscarCobro: async () => ({ ok: false }), buscarTransferencia: async () => ({ ok: false }), liberar: async () => ({ ok: true }), cliente: async () => null, intento: async () => null,
  // El pago del martes al organizador (partes 6 y 8): una transferencia por llave, como Stripe (con la fecha, para contarlas).
  transferencias: new Map(),
  async transferir(x) {
    if (!this.transferencias.has(x.idem)) this.transferencias.set(x.idem, { id: `tr_fake_0266_${hex()}`, fid: String(x.meta?.event_date_id ?? ''), n: x.centavos });
    return { ok: true, id: this.transferencias.get(x.idem).id };
  },
  // Las reversiones al organizador (parte 6): una vez por llave, como Stripe; `revOk` en falso = sin respuesta (lo de siempre en las otras partes).
  revOk: false, reversiones: new Map(),
  async revertirTransferencia(tr, n, idem) {
    if (!this.revOk) return { ok: false, codigo: 'red' };
    if (!this.reversiones.has(idem)) this.reversiones.set(idem, { id: `trr_fake_0209_${hex()}`, tr, n });
    return { ok: true, id: this.reversiones.get(idem).id };
  },
  llamadasCon(k) { return this.idems.filter((x) => x === k).length; },
}, D);
const K = {}, DC = {}, RV = {}, PA = {}, PE = {}, CF = {}, BO = {}, SE = {};
const alertas = {};
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './pagos/pasarela': { pasarela: P }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': SE, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': K, './devolucion-consulta': DC });
Object.assign(alertas, cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos, './admin': { auditar: auditarStaff }, './consulta-pasarela': K, './devolucion-consulta': DC,
  './revision-pasarela': RV, './patrocinio': PA, './evt-liquidacion': {}, './cobro-fuera': CF, './suscripcion': {}, './renovar-retencion': {}, './cobros': cobros }));
Object.assign(K, cargar('apps/web/lib/consulta-pasarela.ts', { './db': D, './cobros': cobros, './pagos/pasarela': { pasarela: P }, './dinero-alertas': alertas }));
const evtComun = { bi: (x) => x?.es ?? '', diaCorto: () => '', dinero: (c) => `$${(c / 100).toFixed(2)}`, hora: () => '', cuandoBi: () => ({ es: '', en: '' }) };
Object.assign(BO, cargar('apps/web/lib/boletos-despues.ts', { './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './boletos-ventana': cargar('apps/web/lib/boletos-ventana.ts'), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './config': { cfgSql: () => '0', valores: async () => ({}) }, './cuenta': { normalizarTelefono: (x) => x }, './db': D, './evt-comun': evtComun,
  './pagos/pasarela': { pasarela: P }, './pases/pronto': { pasesPronto: () => undefined }, './cobros': cobros, './devolucion-consulta': DC, './consulta-pasarela': K, './dinero-alertas': alertas }));
Object.assign(DC, cargar('apps/web/lib/devolucion-consulta.ts', { './db': D, './cobros': cobros, './consulta-pasarela': K, './boletos-despues': BO, './evt-liquidacion': {}, './revision-pasarela': RV,
  './admin': { auditar: auditarStaff }, './patrocinio': PA }));
Object.assign(CF, cargar('apps/web/lib/cobro-fuera.ts', { './db': D, './avisos': avisos, './cobros': cobros, './pagos/pasarela': { pasarela: P }, './dinero-alertas': alertas, './planes': {}, './rentas': {}, './patrocinio': PA,
  './patrocinio-evento': PE, './consulta-pasarela': K }));
Object.assign(RV, cargar('apps/web/lib/revision-pasarela.ts', { './db': D, './cobros': cobros, './pagos/pasarela': { pasarela: P }, './cobro-fuera': CF, './dinero-alertas': alertas, './admin': { auditar: auditarStaff },
  './consulta-pasarela': K, './suscripcion': {}, './evt-liquidacion': {}, './renovar-retencion': {}, './devolucion-consulta': DC, './patrocinio': PA }));
const valoresPat = async () => ({ patrocinio_semana_cents: 1500, patrocinio_mes_cents: 4500, patrocinio_puestos: 6, patrocinio_dias_adelante: 30, patrocinio_evt_semana_cents: 2000, patrocinio_evt_mes_cents: 6000, patrocinio_evt_puestos: 6 });
Object.assign(PA, cargar('apps/web/lib/patrocinio.ts', { './monto-visto': cargar('apps/web/lib/monto-visto.ts', {}), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './config': { valores: valoresPat }, './db': D, './cobros': cobros, './cobro-fuera': CF, './pagos/pasarela': { pasarela: P }, './categoria': {},
  './dinero-alertas': alertas, './avisos': avisos, './consulta-pasarela': K, './patrocinio-evento': PE }));

// La liquidación del organizador (parte 6: «Devolver otra vez» con el martes ya pagado), real; evt_ajuste_dias = 7.
const LQ = cargar('apps/web/lib/evt-liquidacion.ts', { './config': { cfgSql: (k) => (k === 'evt_ajuste_dias' ? '7' : `cfg_int('${k}')`), valor: async () => 2 }, './db': D, './evt-comun': evtComun, './pagos/pasarela': { pasarela: P },
  './cobros': cobros, './dinero-alertas': alertas, './avisos': avisos, './consulta-pasarela': K });

const db = D.db();
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const n1 = async (s, v = []) => Number((await q1(s, v)).n);
async function crudo(fn) {
  const k = await db.connect();
  try { await k.query('set session_replication_role = replica'); return await fn(k); } finally { await k.query('set session_replication_role = default').catch(() => undefined); k.release(); }
}
const falla = async (fn) => { try { await fn(); return ''; } catch (e) { return String(e.message ?? e); } };
const pago = (id) => q1(`select refunded_cents::int as dev, status from payments where id = $1::bigint`, [id]);
const refund = (id) => q1(`select id::text, status as st, amount_cents::int as amt, retry_of::text as otra, lines_of::text as lineas, idem_key as k, manual_at is not null as mano, stripe_refund_id as re from refunds where id = $1::bigint`, [id]);
const otraDe = (id) => q1(`select id::text, status as st, amount_cents::int as amt, lines_of::text as lineas, idem_key as k, stripe_refund_id as re from refunds where retry_of = $1::bigint`, [id]);
const idAlerta = async (kind, sujeto) => (await q1(`select id::text from money_alerts where kind = $1 and subject_id = $2`, [kind, String(sujeto)]))?.id;
const ultNota = async (alerta) => (await q1(`select action from money_alert_notes where alert_id = $1::bigint order by at desc, id desc limit 1`, [alerta]))?.action ?? null;
const detalleDe = async (kind, sujeto) => (await q1(`select detail->>'es' as d from money_alerts where kind = $1 and subject_id = $2`, [kind, String(sujeto)]))?.d ?? '';
const auditadas = (accion, id) => n1(`select count(*)::int as n from audit_entries where action = $1 and target_id = $2 and target_kind = 'money_alert'`, [accion, String(id)]);
const liq = (fid) => q1(`select (evt_liq_calc($1::bigint)).*`, [fid]);
const cancelada = async (cx) => (await q1(`select refunded_cents::int as n from event_cancellations where id = $1::bigint`, [cx])).n;
async function tel() {
  for (let i = 0; i < 500; i++) {
    const t = `+1570555${String(crypto.randomInt(10000)).padStart(4, '0')}`;
    if (!esFijo(t) && !(await db.query(`select 1 from users where phone = $1`, [t])).rowCount) return t;
  }
  throw new Error('no quedó un +1570555xxxx libre');
}

(async () => {
  const u = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Prueba', 'Cerocientos') returning id::text`, [await tel()])).id;
  const b = (await q1(`insert into businesses (id, city_id, category_id, name, status) values ($1, 'hzl', 'NEG-BELL', 'Prueba 0209', 'active') returning id`, [`p0209-${hex().slice(0, 8)}`])).id;
  const staffU = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Equipo', 'Uno') returning id::text`, [await tel()])).id;
  const staffV = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Equipo', 'Dos') returning id::text`, [await tel()])).id;
  for (const s of [staffU, staffV]) await db.query(`insert into staff_members (user_id, role, status) values ($1, 'admin', 'active') on conflict (user_id) do update set role = 'admin', status = 'active'`, [s]);
  const S = { id: staffU, role: 'admin', cities: [] }, S2 = { id: staffV, role: 'admin', cities: [] };
  const filaAlerta = async (kind, sujeto) => (await alertas.alertasDinero(S, false, null, 300)).filas.find((a) => a.kind === kind && a.sujeto === String(sujeto));
  let NUM = Number(String(Date.now()).slice(-6)) * 10 + 2;
  // Un evento cancelado con una fecha, y una orden de boletos pagada en la app (cobro de la plataforma: transfer_group), con su cancelación.
  // o.biz: otro negocio (la parte 6 mira la deuda del organizador, que es por negocio); o.dias: cuándo es la fecha (negativo = ya pasó, la del martes pagado).
  async function ordenBoletos(monto = 5000, fee = 500, o = {}) {
    const biz = o.biz ?? b, dias = o.dias ?? 10;
    return crudo(async (k) => {
      const e = (await k.query(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at)
                                 values ($1, 'hzl', $2, 'noche', '{"es":"Prueba 0209","en":"Test 0209"}'::jsonb, current_date + $3::int, 1200, 1320, 'tickets', 'cancelled', now()) returning id::text`, [`p0209-${hex()}`, biz, dias])).rows[0].id;
      const fid = (await k.query(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date) values ($1::bigint, 'hzl', now() + make_interval(days => $2::int), now() + make_interval(days => $2::int, hours => 2), now() + make_interval(days => $2::int), current_date + $2::int) returning id::text`, [e, dias])).rows[0].id;
      const num = `B-${++NUM}`;
      const op = (await k.query(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents, details)
                                  values ($1, 'tickets', 'hzl', $2, $3, 'app', gen_random_uuid(), 'confirmed', $4, $4, jsonb_build_object('event_date_id', $5::bigint, 'event_id', $6::bigint)) returning id::text`, [num, biz, u, monto, fid, e])).rows[0].id;
      // 9 dic (modo por cuenta) · El cobro, del lado de la cuenta del organizador: una cuenta simulada solo recibe cobros simulados (el martes retiene una
      // liquidación con cobros del otro lado: evt-liquidacion › COBRO_DEL_OTRO_LADO).
      const sim = !!(await k.query(`select 1 from stripe_accounts where business_id = $1 and left(stripe_account_id, 9) = 'acct_sim_'`, [biz])).rowCount;
      const pi = `${sim ? 'pi_sim_fake' : 'pi_fake'}_0209_${hex()}`;
      const p = (await k.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at, transfer_group)
                                 values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, $5, $6, 'captured', now(), $7) returning id::text`, [op, u, biz, pi, monto, fee, `evt-${e}`])).rows[0].id;
      const cx = (await k.query(`insert into event_cancellations (event_id, event_date_id, business_id, city_id, scope, reason_key, by_kind, status) values ($1::bigint, $2::bigint, $3, 'hzl', 'date', 'clima', 'business', 'done') returning id::text`, [e, fid, biz])).rows[0].id;
      return { e, fid, op, p, pi, num, cx };
    });
  }
  // Una devolución de boletos por la cancelación (el organizador: la comisión se cede), hecha en Stripe y después dada por fallida (webhook): la alerta.
  // antes: lo que pasa entre que Stripe la hizo y la da por fallida (la parte 6 (ii): el martes se paga en medio).
  async function fallida(O, monto = 2000, cede = 300, antes = null, suf = '') {
    const idem = `evtcx-${O.cx}-${O.op}${suf}`;
    const rf = (await q1(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key, fee_absorbed_by) values ($1::bigint, $2, 'Evento cancelado', 'event_cancelled', 'pending', $3, 'platform') returning id::text`, [O.p, monto, idem])).id;
    const l = (await q1(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents) values ($1::bigint, '{"es":"Extra","en":"Extra"}'::jsonb, 1, $2, $2) returning id::text`, [O.op, monto])).id;
    await db.query(`insert into ticket_refund_lines (refund_id, operation_id, line_id, city_id, amount_cents, fee_kept_cents, fee_waived_cents) values ($1::bigint, $2::bigint, $3::bigint, 'hzl', $4, 0, $5)`, [rf, O.op, l, monto, cede]);
    await db.query(`update event_cancellations set refunded_cents = refunded_cents + $2 where id = $1::bigint`, [O.cx, monto]);
    const re = `re_fake_0209_orig_${hex()}`;
    await BO.cerrarDevolucionBoletos(rf, re);
    if (antes) await antes();
    await cobros.devolucionFallidaEnStripe(re, 'expired_or_canceled_card', monto);
    return { rf, re };
  }

  console.log('1 · «Devolver otra vez» unos boletos desde su alerta');
  {
    const O = await ordenBoletos();
    const L0 = await liq(O.fid);
    const F = await fallida(O);
    const L1 = await liq(O.fid), a = await idAlerta('refund_failed', F.rf), fila = await filaAlerta('refund_failed', F.rf);
    ok((await refund(F.rf)).st === 'failed' && (await pago(O.p)).dev === 0 && L1.fee === 500 && L1.refunded === 0 && await cancelada(O.cx) === 0,
      `la fallida: su saldo vuelve al cobro, la comisión cedida y lo de la cancelación dejan de contar (comisión ${L0.fee}→${L1.fee}, devuelto ${L1.refunded})`);
    ok(!!a && fila?.otraVez === 2000, `el servidor ofrece «Devolver otra vez» por lo mismo que falló (${fila?.otraVez})`);
    const llave = `bol-otra-${F.rf}`;
    const n0 = avisados.length;
    const [r1, r2] = await Promise.all([alertas.devolverOtraVez(S, a, 'Hablé con la persona.'), alertas.devolverOtraVez(S2, a, 'Lo veo yo también.')]);
    const N = await otraDe(F.rf), L2 = await liq(O.fid);
    ok(r1.ok && r2.ok && N?.st === 'done' && N.amt === 2000 && N.lineas === F.rf && N.k === llave && P.llamadasCon(llave) === 1 && await n1(`select count(*)::int as n from refunds where retry_of = $1::bigint`, [F.rf]) === 1,
      `dos personas a la vez: UNA devolución (la misma llave, una llamada a Stripe) y hecha (${r1.msg} | ${r2.msg})`);
    ok((await pago(O.p)).dev === 2000 && L2.refunded === 2000 && L2.fee === 200 && await cancelada(O.cx) === 2000,
      `el libro: lo devuelto del cobro, la comisión cedida (${L2.fee}) y lo de la cancelación (${await cancelada(O.cx)}) vuelven a contar, una vez`);
    ok(await auditadas('dinero.alerta.devolver_otra_vez', a) === 1 && /Hablé con la persona|Lo veo yo también/.test((await q1(`select reason from audit_entries where action = 'dinero.alerta.devolver_otra_vez' and target_id = $1`, [a])).reason),
      'una sola auditoría, con quién y por qué');
    ok(avisados.slice(n0).filter((x) => x[2] === 'pay_refund').length === 1 && avisados.slice(n0).find((x) => x[2] === 'pay_refund')?.[3]?.num === O.num, 'la persona recibe su aviso de devolución, una vez, con su orden');
    ok(await ultNota(a) === 'resuelta_sola' && (await filaAlerta('refund_failed', F.rf))?.estado === 'resuelta' && (await filaAlerta('refund_failed', F.rf))?.otraVez == null, `la alerta de antes se cierra sola (${await ultNota(a)})`);
    const r3 = await alertas.devolverOtraVez(S, a, 'Otra vez, por si acaso.');
    ok(r3.ok && P.llamadasCon(llave) === 1 && (await pago(O.p)).dev === 2000 && await auditadas('dinero.alerta.devolver_otra_vez', a) === 1, `el mismo toque otra vez no devuelve más (${r3.msg})`);
  }

  console.log('2 · Lo que dice Stripe de la de otra vez');
  {
    const O = await ordenBoletos();
    const F = await fallida(O);
    const a = await idAlerta('refund_failed', F.rf);
    P.para = `bol-otra-${F.rf}`; P.plan = ['no'];
    const r = await alertas.devolverOtraVez(S, a, 'Hablé con la persona.');
    P.para = null;
    const N = await otraDe(F.rf);
    const aN = await idAlerta('refund_failed', N.id), filaN = await filaAlerta('refund_failed', N.id);
    ok(!r.ok && N.st === 'failed' && !!aN && /otra vez/.test(await detalleDe('refund_failed', N.id)) && await ultNota(a) === 'reabierta' && (await pago(O.p)).dev === 0 && await cancelada(O.cx) === 0,
      `Stripe dice que no: queda fallida con SU alerta, la de antes se reabre y el libro no la cuenta (${r.msg} · ${N.st} · ${!!aN} · ${await ultNota(a)} · ${(await pago(O.p)).dev} · ${await cancelada(O.cx)})`);
    ok(filaN?.otraVez === 2000 && (await filaAlerta('refund_failed', F.rf))?.otraVez == null, 'se devuelve otra vez desde la alerta nueva (la de antes ya no lo ofrece)');
    const r2 = await alertas.devolverOtraVez(S, aN, 'La persona ya puede recibirla.');
    const N2 = await otraDe(N.id), L = await liq(O.fid);
    ok(r2.ok && N2?.st === 'done' && N2.lineas === F.rf && (await pago(O.p)).dev === 2000 && L.fee === 200 && await cancelada(O.cx) === 2000,
      `la cadena: la tercera sale, guarda los boletos de la primera y la comisión cuenta una vez (${L.fee})`);
  }
  {
    const O = await ordenBoletos();
    const F = await fallida(O);
    const a = await idAlerta('refund_failed', F.rf);
    P.para = `bol-otra-${F.rf}`; P.plan = ['red'];
    const r = await alertas.devolverOtraVez(S, a, 'Hablé con la persona.');
    const N = await otraDe(F.rf);
    ok(r.ok && /en camino/.test(r.msg) && N.st === 'pending' && await ultNota(a) === 'me_hago_cargo', `sin respuesta: en camino, la alerta con dueño (${r.msg})`);
    await crudo((k) => k.query(`update refunds set created_at = created_at - interval '3 minutes' where id = $1::bigint`, [N.id]));
    await cobros.barrerDevolucionesPago();
    P.para = null;
    ok((await otraDe(F.rf)).st === 'done' && P.llamadasCon(`bol-otra-${F.rf}`) === 2 && P.hechas.size > 0 && (await pago(O.p)).dev === 2000 && await ultNota(a) === 'resuelta_sola',
      'el barrido la termina con la MISMA llave y la alerta se cierra');
    const re = (await otraDe(F.rf)).re;
    await cobros.devolucionFallidaEnStripe(re, 'expired_or_canceled_card', 2000);
    const N2 = await otraDe(F.rf);
    ok(N2.st === 'failed' && /Boletos: solo extras/.test(await detalleDe('refund_failed', N2.id)) && await ultNota(a) === 'reabierta' && (await pago(O.p)).dev === 0 && await cancelada(O.cx) === 0,
      `Stripe la da por fallida después: su alerta dice de qué orden y qué boletos, la de antes se reabre y el libro no la cuenta (${N2.st} · ${(await detalleDe('refund_failed', N2.id)).slice(0, 80)} · ${await ultNota(a)} · ${(await pago(O.p)).dev} · ${await cancelada(O.cx)})`);
  }

  console.log('3 · Los límites los pone la base');
  {
    const O = await ordenBoletos();
    const F = await fallida(O);
    const a = await idAlerta('refund_failed', F.rf);
    // Una devolución parcial por otro camino mientras tanto: el cobro ya no alcanza para devolver lo de la fallida.
    const d = await cobros.devolverPago({ paymentId: O.p, centavos: 4000, por: 'admin', actorId: staffU, motivo: 'parcial 0209', idem: `p0209-${hex()}` });
    const r = await alertas.devolverOtraVez(S, a, 'Hablé con la persona.');
    ok(d.ok && (await filaAlerta('refund_failed', F.rf))?.otraVez == null && !r.ok && /saldo|Puedes devolver hasta \$10(?!\.\d)/.test(r.msg) && !(await otraDe(F.rf)) && (await pago(O.p)).dev === 4000,
      `con una devolución parcial previa, no se ofrece ni se deja: nunca más de lo cobrado menos lo devuelto (${d.ok ? '' : d.msg.es} · ${r.msg} · ${JSON.stringify(await pago(O.p))})`);
    const directo = await falla(() => db.query(`insert into refunds (payment_id, amount_cents, initiated_by, actor_id, status, idem_key, retry_of) values ($1::bigint, 2000, 'admin', $2, 'pending', $3, $4::bigint)`, [O.p, staffU, `x-${hex()}`, F.rf]));
    ok(/devolucion_de_mas/.test(directo), `la base tampoco: ${directo.slice(0, 90)}`);
  }
  {
    const O = await ordenBoletos();
    const F = await fallida(O);
    const ins = (o = {}) => falla(() => db.query(`insert into refunds (payment_id, amount_cents, initiated_by, actor_id, status, idem_key, retry_of) values ($1::bigint, $2, $3, $4, 'pending', $5, $6::bigint)`,
      [o.p ?? O.p, o.n ?? 2000, o.por ?? 'admin', o.actor === undefined ? staffU : o.actor, `x-${hex()}`, o.de ?? F.rf]));
    ok(/otra_vez: del mismo cobro y por el mismo monto/.test(await ins({ n: 1999 })), 'no por otro monto');
    ok(/otra_vez: la pide una persona del equipo/.test(await ins({ por: 'buyer' })) && /otra_vez: la pide una persona del equipo/.test(await ins({ actor: null })), 'no sin una persona del equipo');
    const C = await cobros.devolverPago({ paymentId: O.p, centavos: 100, por: 'admin', actorId: staffU, motivo: 'no boletos', idem: `p0209-${hex()}` });
    const nb = (await q1(`select id::text from refunds where payment_id = $1::bigint and amount_cents = 100`, [O.p])).id;
    ok(C.ok && /otra_vez: solo una devolución que Stripe dio por fallida/.test(await ins({ de: nb, n: 100 })), 'no de una que no falló');
    await db.query(`update refunds set status = 'failed', idem_key = idem_key || '~fallida-' || id where id = $1::bigint`, [nb]);
    ok(/otra_vez: solo devoluciones de boletos/.test(await ins({ de: nb, n: 100 })), 'no de una que no es de boletos (esas se devuelven desde Transacciones)');
    const dis = (await q1(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status) values ($1, $2::bigint, $3::bigint, $4, 'hzl', 5000, 'needs_response') returning id::text`, [`dp_fake_0209_${hex()}`, O.p, O.op, b])).id;
    const a = await idAlerta('refund_failed', F.rf);
    const r = await alertas.devolverOtraVez(S, a, 'Hablé con la persona.');
    ok(/otra_vez: el cobro tiene una disputa/.test(await ins()) && !r.ok && /disputa/.test(r.msg) && (await filaAlerta('refund_failed', F.rf))?.otraVez == null, `no con una disputa abierta (${r.msg})`);
    await crudo((k) => k.query(`update disputes set status = 'won' where id = $1::bigint`, [dis]));
    ok(await ins() === '', 'resuelta la disputa a favor, sí');
    ok(/refunds_otra_vez_uq|duplicate key/.test(await ins()), 'una sola por devolución fallida (índice único)');
    ok(/otra_vez: ya se devolvió otra vez/.test(await falla(() => db.query(`update refunds set status = 'done' where id = $1::bigint`, [F.rf]))), 'la fallida que ya tiene la suya sigue fallida');
    ok(/otra_vez: de cuál es no cambia/.test(await falla(() => db.query(`update refunds set retry_of = null where retry_of = $1::bigint`, [F.rf]))), 'de cuál es no cambia');
  }

  console.log('3b · «Devolver otra vez» contra «Resolver a mano» a la vez (dos conexiones, orden controlado)');
  {
    // Espera a que esa conexión esté detenida en un candado (una condición de la base, no un tiempo al azar); tope de 10 s.
    const esperando = async (pid) => { for (let i = 0; i < 200; i++) { if ((await q1(`select wait_event_type as w from pg_stat_activity where pid = $1`, [pid]))?.w === 'Lock') return true; await new Promise((r) => setTimeout(r, 50)); } return false; };
    const conexion = async () => { const k = await db.connect(); const pid = (await k.query('select pg_backend_pid() as p')).rows[0].p; return { k, pid }; };
    const aMano = (k, id) => k.query(`update refunds set manual_at = now(), manual_by = $2::uuid, manual_note = 'Se le mandó un cheque al cliente.' where id = $1::bigint`, [id, staffU]);
    const otra = (k, O, F) => cobros.anotarDevolucionPago(k, { paymentId: O.p, centavos: 2000, por: 'admin', actorId: staffU, motivo: 'otra vez', idem: `bol-otra-${F.rf}`, otraVezDe: F.rf });
    const salidas = async (O) => n1(`select count(*)::int as n from refunds where payment_id = $1::bigint and (status in ('pending', 'done') or manual_at is not null)`, [O.p]);
    // (i) «Resolver a mano» primero, sin confirmar: la fila de la fallida queda tomada; «otra vez» se lanza y ESPERA a que termine.
    {
      const O = await ordenBoletos(), F = await fallida(O);
      const A = await conexion(), B = await conexion();
      try {
        await A.k.query('begin');
        await A.k.query(`select 1 from refunds where id = $1::bigint for no key update`, [F.rf]); // el mismo candado que toma el marcado a mano (un update sin tocar la llave)
        await B.k.query('begin');
        const pB = otra(B.k, O, F).then((x) => ({ x }), (e) => ({ e: String(e.message) }));
        const espera = await esperando(B.pid);
        const m = await falla(() => aMano(A.k, F.rf));
        await A.k.query(m ? 'rollback' : 'commit');
        const rB = await pB;
        await B.k.query(rB.e ? 'rollback' : 'commit');
        ok(/dinero_a_mano: solo lo que sigue pendiente/.test(m), `(i) «a mano» sobre la fallida: la base no la deja (${m.slice(0, 70)})`);
        ok(espera, '(i) «otra vez» espera el candado de la fallida mientras «a mano» no termina');
        ok(rB.x?.ok && !(await refund(F.rf)).mano && (await otraDe(F.rf))?.st === 'pending' && await salidas(O) === 1, `(i) una sola salida de dinero: la de otra vez (${rB.e ?? rB.x?.estado})`);
      } finally { A.k.release(); B.k.release(); }
    }
    // (ii) «otra vez» primero, sin confirmar (tiene la fallida con candado); «a mano» se lanza y ESPERA; al confirmar, «a mano» se rechaza.
    {
      const O = await ordenBoletos(), F = await fallida(O);
      const A = await conexion(), B = await conexion();
      try {
        await B.k.query('begin');
        const rB = await otra(B.k, O, F);
        await A.k.query('begin');
        const pA = aMano(A.k, F.rf).then(() => '', (e) => String(e.message));
        const espera = await esperando(A.pid);
        await B.k.query('commit');
        const m = await pA;
        await A.k.query(m ? 'rollback' : 'commit');
        ok(rB.ok && espera, '(ii) «a mano» espera mientras «otra vez» no confirma');
        ok(/otra_vez_a_mano|dinero_a_mano: solo lo que sigue pendiente/.test(m) && !(await refund(F.rf)).mano && await salidas(O) === 1, `(ii) al confirmar «otra vez», «a mano» se rechaza: una sola salida de dinero (${m.slice(0, 70)})`);
      } finally { A.k.release(); B.k.release(); }
    }
    // La regla propia de 0209, aunque dinero_a_mano cambiara: con su candado apagado en esta conexión no se prueba; se prueba que la fila no ofrece «Resolver a mano».
    {
      const O = await ordenBoletos(), F = await fallida(O);
      await alertas.alertar('refund_stuck', F.rf, { monto: 2000, negocio: b, ciudad: 'hzl', detalle: { es: 'prueba 0209', en: 'test 0209' } });
      const a = await idAlerta('refund_failed', F.rf);
      P.para = `bol-otra-${F.rf}`; P.plan = ['red'];
      await alertas.devolverOtraVez(S, a, 'Hablé con la persona.');
      P.para = null;
      const fs = await filaAlerta('refund_stuck', F.rf), m = await alertas.notaAlerta(S, await idAlerta('refund_stuck', F.rf), 'resuelta_a_mano', 'Se le mandó un cheque al cliente.');
      // La regla propia de 0209, sola: con dinero_a_mano apagado SOLO dentro de una transacción que se deshace (nada queda cambiado).
      const solo = await (async () => { const k = await db.connect(); try { await k.query('begin'); await k.query('alter table refunds disable trigger refunds_a_mano');
        return await k.query(`update refunds set manual_at = now(), manual_by = $2::uuid, manual_note = 'Se le mandó un cheque.' where id = $1::bigint`, [F.rf, staffU]).then(() => '', (e) => String(e.message)); } finally { await k.query('rollback'); k.release(); } })();
      ok(/otra_vez_a_mano: ya se devolvió otra vez/.test(solo), `la regla de 0209 sola también lo impide (${solo.slice(0, 80)})`);
      ok(fs?.aMano === false && !m.ok && !(await refund(F.rf)).mano && (await otraDe(F.rf)).st === 'pending', `con la de otra vez en camino, la fila no ofrece «Resolver a mano» y el servidor no la marca (${m.msg})`);
    }
  }

  console.log('4 · La carrera de «Resolver a mano» mientras el barrido la manda (orden controlado)');
  const carrera = async () => {
    // Una devolución de un cobro que Stripe no contestó: en camino, ya intentada (la base deja resolverla a mano), con su alerta; su último envío, hace 15 min.
    const O = await crudo(async (k) => {
      const num = String(++NUM);
      const op = (await k.query(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents, details) values ($1, 'order', 'hzl', $2, $3, 'app', gen_random_uuid(), 'confirmed', 5000, 5000, '{}'::jsonb) returning id::text`, [num, b, u])).rows[0].id;
      const p = (await k.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at) values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, 5000, 500, 'captured', now()) returning id::text`, [op, u, b, `pi_fake_0209_c_${hex()}`])).rows[0].id;
      return { op, p };
    });
    const k = `c0209-${hex()}`;
    P.para = k; P.plan = ['red'];
    await cobros.devolverPago({ paymentId: O.p, centavos: 1500, por: 'admin', actorId: staffU, motivo: 'carrera', idem: k });
    const id = (await q1(`select id::text from refunds where idem_key = $1`, [k])).id;
    await crudo((x) => x.query(`update refunds set created_at = created_at - interval '20 minutes', sent_at = sent_at - interval '20 minutes', last_sent_at = last_sent_at - interval '15 minutes' where id = $1::bigint`, [id]));
    await alertas.alertar('refund_stuck', id, { monto: 1500, negocio: b, ciudad: 'hzl', detalle: { es: 'Devolución sin respuesta (prueba 0209)', en: 'Refund with no answer (test 0209)' } });
    const a = await idAlerta('refund_stuck', id);
    ok((await filaAlerta('refund_stuck', id))?.aMano === true, 'antes del envío, la fila ofrece «Resolver a mano»');
    // (1) El barrido la manda otra vez y la pasarela se detiene ANTES de que Stripe la registre.
    let soltar; const freno = new Promise((r) => { soltar = r; });
    const llego = new Promise((r) => { P.enFreno = r; });
    P.freno = freno;
    const envio = cobros.ejecutarDevolucionPago(id, { barrido: true });
    await llego;
    ok((await filaAlerta('refund_stuck', id))?.aMano === false, 'mientras va a Stripe, la fila ya no ofrece «Resolver a mano»');
    // (2) «Resolver a mano»: pregunta a Stripe (todavía no la muestra) e intenta marcarla.
    const m = await alertas.notaAlerta(S, a, 'resuelta_a_mano', 'Se le mandó un cheque al cliente.');
    // (3) Stripe contesta: la devolución salió.
    soltar();
    const e = await envio;
    const R = await refund(id);
    return { m, e, R, id, p: O.p };
  };
  {
    const C = await carrera();
    ok(!C.m.ok && /menos de 10 minutos/.test(C.m.msg), `la base no deja marcarla a mano recién mandada (${C.m.msg ?? 'sí la dejó'})`);
    ok(C.e.ok && C.R.st === 'done' && !C.R.mano && (await pago(C.p)).dev === 1500, `Stripe contesta y queda hecha una vez, sin marca a mano (no se paga dos veces) (${C.R.st}, a mano: ${C.R.mano})`);
  }
  {
    // Pasados los minutos sin envío, sí se deja (y antes pregunta: Stripe no la tiene).
    const O = await crudo(async (k) => {
      const op = (await k.query(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents, details) values ($1, 'order', 'hzl', $2, $3, 'app', gen_random_uuid(), 'confirmed', 5000, 5000, '{}'::jsonb) returning id::text`, [String(++NUM), b, u])).rows[0].id;
      return (await k.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at) values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, 5000, 500, 'captured', now()) returning id::text`, [op, u, b, `pi_fake_0209_d_${hex()}`])).rows[0].id;
    });
    const k = `d0209-${hex()}`;
    P.para = k; P.plan = ['red'];
    await cobros.devolverPago({ paymentId: O, centavos: 700, por: 'admin', actorId: staffU, motivo: 'sin carrera', idem: k });
    P.para = null;
    const id = (await q1(`select id::text from refunds where idem_key = $1`, [k])).id;
    await alertas.alertar('refund_stuck', id, { monto: 700, negocio: b, ciudad: 'hzl', detalle: { es: 'Devolución sin respuesta (prueba 0209)', en: 'Refund with no answer (test 0209)' } });
    const a = await idAlerta('refund_stuck', id);
    const m1 = await alertas.notaAlerta(S, a, 'resuelta_a_mano', 'Se le mandó un cheque al cliente.');
    ok(!m1.ok && /menos de 10 minutos/.test(m1.msg) && !(await refund(id)).mano, `recién mandada (por quien la pidió): tampoco (${m1.msg})`);
    await crudo((x) => x.query(`update refunds set last_sent_at = last_sent_at - interval '11 minutes' where id = $1::bigint`, [id]));
    const m2 = await alertas.notaAlerta(S, a, 'resuelta_a_mano', 'Se le mandó un cheque al cliente.');
    ok(m2.ok && (await refund(id)).mano, 'pasados los minutos, sí (antes le preguntó a Stripe y no la tiene)');
    ok(/dinero_envio/.test(await falla(() => db.query(`update refunds set last_sent_at = now() where id = $1::bigint`, [id]))), 'el último envío no se anota sobre una resuelta a mano');
  }

  console.log('5 · (d) La devolución de un patrocinio: primero «sin respuesta», después fallida');
  {
    const id = (await crudo((k) => k.query(`insert into sponsorships (business_id, category_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, auto_renew)
                                             values ($1, 'NEG-BELL', 'hzl', now() + interval '1 day', now() + interval '8 days', 'week', 'reservado', 1500, $2, false) returning id::text`, [b, u]))).rows[0].id;
    const pi = `pi_fake_0209_p_${hex()}`;
    await db.query(`insert into sponsorship_payments (kind, ref_id, business_id, city_id, payer_user_id, amount_cents, pi, idem_key, card_brand, card_last4, reason) values ('negocio', $1::bigint, $2, 'hzl', $3, 1500, $4, $5, 'visa', '4242', 'compra')`,
      [id, b, u, pi, `pat-negocio-${b}-${crypto.randomUUID()}`]);
    P.para = `pat-dev-negocio-${id}`; P.plan = ['red'];
    P.caida = true;
    await PA.terminarPorAdmin(staffU, [], id, 'Prueba 0209', true);
    const z = (await q1(`select id::text from sponsorship_refunds where kind = 'negocio' and ref_id = $1::bigint`, [id])).id;
    const suj = `sponsorship_refunds:${z}`;
    // Pasada la llave: la consulta no la halla todavía (antes del margen) → la alerta «sin respuesta».
    await crudo((k) => k.query(`update sponsorship_refunds set created_at = created_at - interval '1440 minutes', sent_at = sent_at - interval '1440 minutes', last_sent_at = last_sent_at - interval '1440 minutes' where id = $1::bigint`, [z]));
    await PA.resolverDevolucionPat(z, { origen: 'barrido' });
    const d0 = await detalleDe('refund_stuck', suj);
    ok(/sin respuesta/.test(d0) && (await filaAlerta('refund_stuck', suj))?.fallo == null, 'primero: la alerta dice «sin respuesta» y la fila no dice fallida');
    // Después: Stripe la tiene como fallida.
    P.caida = false;
    P.stripe.set(suj, [{ id: `re_fake_0209_pf_${hex()}`, estado: 'fallido', centavos: 1500 }]);
    await crudo((k) => k.query(`update gateway_checks set at = at - interval '60 minutes' where subject_kind = 'sponsorship_refunds' and subject_id = $1::bigint`, [z]));
    await PA.resolverDevolucionPat(z, { origen: 'barrido' });
    const f = await filaAlerta('refund_stuck', suj);
    ok((await q1(`select status from sponsorship_refunds where id = $1::bigint`, [z])).status === 'failed' && /sin respuesta/.test(await detalleDe('refund_stuck', suj)),
      'después: queda fallida y el texto de la alerta sigue siendo el primero (money_alerts es de una vez)');
    ok(!!f?.fallo?.at && f.fallo.codigo === null && f.consulta?.resultado === 'fallido' && f.aMano === true && f.estado === 'abierta',
      `la fila dice lo último que dijo Stripe (fallida, ${f?.fallo?.at}) y ofrece «Resolver a mano»`);
    ok(/pat_dev: failed_at lo pone la base/.test(await falla(() => db.query(`update sponsorship_refunds set failed_at = now() - interval '1 day' where id = $1::bigint`, [z]))), 'cuándo falló lo pone la base y no cambia');
    const a = await idAlerta('refund_stuck', suj);
    const m = await alertas.notaAlerta(S, a, 'resuelta_a_mano', 'Se le devolvió por transferencia bancaria; comprobante en el caso.');
    const f2 = await filaAlerta('refund_stuck', suj);
    ok(m.ok && (await q1(`select manual_at is not null as mano from sponsorship_refunds where id = $1::bigint`, [z])).mano && f2?.fallo == null && f2?.aMano === false && f2?.estado === 'resuelta',
      `«Resolver a mano» la cierra (después de preguntarle a Stripe) (${m.msg ?? 'ok'})`);
    // Para la prueba de navegador (din9t10b): otra igual, abierta, con su número de patrocinio en el texto.
  }

  // ── Lo del martes del organizador (partes 6 y 8): la liquidación REAL (crearLiquidaciones + liquidar + pagarUna, con la pasarela de mentira). ──
  const nuevoNeg = async () => {
    const id = (await q1(`insert into businesses (id, city_id, category_id, name, status) values ($1, 'hzl', 'NEG-BELL', 'Prueba 0266 martes', 'active') returning id`, [`p0266-${hex().slice(0, 8)}`])).id;
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated) values ($1, $2, 'enabled', true, true, '[]'::jsonb, '4321', true)`, [id, `acct_sim_${id}`]);
    return id;
  };
  const deuda = async (biz) => Number((await q1(`select evt_liq_deuda($1) as d`, [biz])).d);
  const revs = async (biz) => (await db.query(`select amount_cents::int as n, status as st from event_settlement_reversals where business_id = $1 order by id`, [biz])).rows;
  const liqDe = (fid) => q1(`select id::text, status as st, hold_kind as hk, net_cents::int as net, base_cents::int as base, transfer_id as tr from event_settlements where event_date_id = $1::bigint`, [fid]);
  // El barrido es de toda la base (con otras fechas de otras pruebas): se repite hasta que la de esta fecha llega a lo esperado (o 5 vueltas).
  const liquidarHasta = async (fid, st) => { for (let i = 0; i < 5; i++) { await LQ.liquidar(); if ((await liqDe(fid))?.st === st) return; } };
  const transferenciasA = (fid) => [...P.transferencias.values()].filter((x) => x.fid === String(fid)).length;
  const fallidasDe = async (fid) => Number((await q1(`select evt_liq_fallidas($1::bigint) as n`, [fid])).n);
  const atrasarPago = (fid) => crudo((k) => k.query(`update event_settlements set paid_at = now() - interval '10 days' where event_date_id = $1::bigint`, [fid]));

  console.log('6 · El martes del organizador espera una devolución de boletos fallida (0266)');
  {
    // (i) La fecha se canceló y Stripe dio por fallida la devolución ANTES del martes: el martes NO se paga (antes se pagaba el neto entero de un evento
    //     que no ocurrió); queda retenido con su motivo, el organizador lo ve sin culpa y la base tampoco deja pasar a 'paying'.
    const b6 = await nuevoNeg();
    const O = await ordenBoletos(5000, 500, { biz: b6, dias: -12 });
    const F = await fallida(O);
    const n0 = avisados.length;
    await liquidarHasta(O.fid, 'held');
    const L1 = await liqDe(O.fid);
    ok(L1?.st === 'held' && L1.hk === 'devolucion' && !L1.tr && transferenciasA(O.fid) === 0 && await fallidasDe(O.fid) === 1,
      `con la fallida sin resolver, el martes no se paga: retenido por «devolucion» (${L1?.st}/${L1?.hk}, transferencias ${transferenciasA(O.fid)})`);
    const av = avisados.slice(n0).find((x) => x[0] === 'b' && x[1] === b6 && x[2] === 'evt_pago_retenido');
    ok(!!av && /devolución de un comprador/.test(av[3]?.motivo?.es ?? '') && /refund didn't go through/.test(av[3]?.motivo?.en ?? ''), `el organizador recibe el aviso con el motivo, ES/EN (${av?.[3]?.motivo?.es})`);
    const panel = (await LQ.liquidacionesPanel(b6, null)).filas.find((x) => x.fecha === O.fid);
    ok(panel?.st === 'retenida' && /la estamos resolviendo/.test(panel?.motivo?.es ?? ''), `y lo ve en su panel (${panel?.st}: ${panel?.motivo?.es})`);
    const base = await (async () => {
      const k = await db.connect();
      try { await k.query('begin'); await k.query(`update event_settlements set status = 'pending', hold_kind = null where id = $1::bigint`, [L1.id]); await k.query(`update event_settlements set status = 'paying' where id = $1::bigint`, [L1.id]); return ''; }
      catch (e) { return String(e.message); } finally { await k.query('rollback').catch(() => undefined); k.release(); }
    })();
    ok(/evt_liq_fallida/.test(base), `la base tampoco deja pasarlo a 'paying' (${base.slice(0, 70)})`);
    const r = await alertas.devolverOtraVez(S, await idAlerta('refund_failed', F.rf), 'Hablé con la persona.');
    await liquidarHasta(O.fid, 'paid');
    const L2 = await liqDe(O.fid);
    ok(r.ok && L2?.st === 'paid' && L2.net === 2800 && transferenciasA(O.fid) === 1 && await deuda(b6) === 0 && (await revs(b6)).length === 0,
      `devuelta otra vez, el martes sale solo y sin ese dinero (neto ${L2?.net}), sin deuda ni reversión (${r.msg})`);
    // (ii) La devolución salió ANTES del martes (el martes pagó sin ese dinero) y Stripe la dio por fallida DESPUÉS: ese dinero lo tiene To'Latino, no el
    //      organizador. Devolverla otra vez no le cobra nada a nadie (deuda 0, sin reversión).
    const b7 = await nuevoNeg();
    const O2 = await ordenBoletos(5000, 500, { biz: b7, dias: -12 });
    const F2 = await fallida(O2, 2000, 300, () => liquidarHasta(O2.fid, 'paid'));
    const base7 = (await liqDe(O2.fid))?.net, L3 = await liq(O2.fid);
    ok(base7 === 2800 && L3.base === 4500 && await deuda(b7) === 0, `fallida después del martes: el libro sube (${base7}→${L3.base}) pero no se le paga ni se le debe al organizador (deuda ${await deuda(b7)})`);
    const r2 = await alertas.devolverOtraVez(S, await idAlerta('refund_failed', F2.rf), 'Hablé con la persona.');
    await atrasarPago(O2.fid);
    P.revOk = true;
    await LQ.revertirDeudas();
    P.revOk = false;
    ok(r2.ok && (await otraDe(F2.rf))?.st === 'done' && (await liq(O2.fid)).base === 2800 && await deuda(b7) === 0 && (await revs(b7)).length === 0 && (await liqDe(O2.fid))?.st === 'paid',
      `devuelta otra vez: el libro vuelve a lo que se pagó el martes, sin deuda ni reversión (${r2.msg})`);
  }

  console.log('7 · «Devolver otra vez» unos boletos con uno transferido (devolución parcial: la comisión cedida cuenta)');
  {
    const v = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Amiga', 'Recibe') returning id::text`, [await tel()])).id;
    const O = await ordenBoletos(4000, 400);
    const AL = 'ABCDEFGHJKMNPQRSTUVWXYZ', cod = () => `TL-${Array.from({ length: 3 }, () => AL[crypto.randomInt(AL.length)]).join('')}-${Array.from({ length: 4 }, () => 2 + crypto.randomInt(8)).join('')}`;
    // Dos boletos de quien pagó; uno se lo transfirió a otra persona (el original queda reemplazado y nace otro a su nombre, en la MISMA orden, como en
    // boletos-despues › recibir).
    const T = await crudo(async (k) => {
      const tt = (await k.query(`insert into ticket_types (event_id, city_id, cfg_key, name, price_cents, quantity) values ($1::bigint, 'hzl', 'gen', '{"es":"General","en":"General"}'::jsonb, 2000, 10) returning id::text`, [O.e])).rows[0].id;
      const ins = async (holder, st) => (await k.query(`insert into tickets (code, event_id, event_date_id, city_id, operation_id, ticket_type_id, holder_user_id, admits, kind, price_cents, fee_cents, status)
                                                       values ($1, $2::bigint, $3::bigint, 'hzl', $4::bigint, $5::bigint, $6::uuid, 1, 'paid', 2000, 200, $7) returning id::text, code`, [cod(), O.e, O.fid, O.op, tt, holder, st])).rows[0];
      const suyo = await ins(u, 'valid'), orig = await ins(u, 'replaced'), nuevo = await ins(v, 'valid');
      await k.query(`update tickets set replaced_by = $2::bigint where id = $1::bigint`, [orig.id, nuevo.id]);
      await k.query(`insert into ticket_transfers (kind, ticket_id, operation_id, event_date_id, city_id, from_user_id, to_phone_enc, to_phone_hash, to_last2, claim_hash, expires_at, status, new_ticket_id, claimed_by, claimed_at, ended_at)
                     values ('transfer', $1::bigint, $2::bigint, $3::bigint, 'hzl', $4::uuid, $9::bytea, $5, '99', $6, now() + interval '1 day', 'claimed', $7::bigint, $8::uuid, now(), now())`,
        [orig.id, O.op, O.fid, u, crypto.randomBytes(32).toString('hex'), crypto.randomBytes(32).toString('hex'), nuevo.id, v, Buffer.from([0])]);
      return { suyo, orig, nuevo };
    });
    // La devolución total (código real: anotarDevolucionTotal) SOLO del boleto que tiene quien lo recibió (parcial: el otro sigue vivo), a la tarjeta de
    // quien pagó; Stripe la hace y después la da por fallida.
    const idem = `evtcx-${O.cx}-${O.op}`;
    const DT = await D.tx((c) => BO.anotarDevolucionTotal(c, { op: O.op, por: 'event_cancelled', actor: null, byKind: 'business', idem, motivo: 'Evento cancelado: clima', usados: true, codes: [T.nuevo.code] }));
    await db.query(`update event_cancellations set refunded_cents = refunded_cents + $2 where id = $1::bigint`, [O.cx, DT.total]);
    const re = `re_fake_0209_tr_${hex()}`;
    await BO.cerrarDevolucionBoletos(DT.rf, re);
    await cobros.devolucionFallidaEnStripe(re, 'expired_or_canceled_card', DT.total);
    const st = async (id) => (await q1(`select status from tickets where id = $1::bigint`, [id])).status;
    const L0 = await liq(O.fid);
    ok(DT.total === 2000 && DT.holders.includes(v) && (await refund(DT.rf)).st === 'failed' && await st(T.nuevo.id) === 'refunded' && await st(T.suyo.id) === 'valid' && L0.fee === 400 && L0.base === 3600,
      `devuelto el transferido (2000) y Stripe la dio por fallida: la comisión cedida deja de contar (comisión ${L0.fee}, base ${L0.base})`);
    const a = await idAlerta('refund_failed', DT.rf), d = await detalleDe('refund_failed', DT.rf);
    ok(!!a && d.includes(T.nuevo.code) && !d.includes(T.suyo.code) && (await filaAlerta('refund_failed', DT.rf))?.otraVez === 2000,
      `la alerta nombra el boleto de quien lo recibió y ofrece devolver otra vez lo que falló (${(await filaAlerta('refund_failed', DT.rf))?.otraVez})`);
    const n0 = avisados.length;
    const r = await alertas.devolverOtraVez(S, a, 'Hablé con quien pagó.');
    const N = await otraDe(DT.rf), L = await liq(O.fid);
    const nuevos = avisados.slice(n0).filter((x) => x[2] === 'pay_refund');
    ok(r.ok && N?.st === 'done' && N.amt === 2000 && N.lineas === DT.rf && (await pago(O.p)).dev === 2000 && L.fee === 200 && L.base === 1800,
      `devuelta otra vez a la tarjeta de quien pagó; la comisión cedida (200) vuelve a contar una vez (comisión ${L.fee}, base ${L.base}) (${r.msg})`);
    ok(nuevos.length === 1 && nuevos[0][1] === u && !avisados.slice(n0).some((x) => x[1] === v), 'el aviso de la devolución le llega a quien pagó, no a quien recibió el boleto');
    ok(await st(T.nuevo.id) === 'refunded' && await st(T.suyo.id) === 'valid' && await st(T.orig.id) === 'replaced'
      && await n1(`select count(*)::int as n from ticket_refund_lines where refund_id = $1::bigint`, [DT.rf]) === 1 && await n1(`select count(*)::int as n from ticket_refund_lines where refund_id = $1::bigint`, [N.id]) === 0,
      'los boletos no cambian (ni el de quien lo recibió revive) y su línea se queda con la devolución de antes');
  }

  console.log('8 · «Devuelta por fuera» (0266): el equipo le pagó a la persona por otro medio');
  {
    // (i) Fallida antes del martes (retenido) → «Devuelta por fuera»: cuenta en el libro como devuelta (y su comisión cedida), la alerta se cierra, el martes
    //     sale sin ese dinero; una sola vez y nunca después «Devolver otra vez».
    const b8 = await nuevoNeg();
    const O = await ordenBoletos(5000, 500, { biz: b8, dias: -12 });
    const F = await fallida(O);
    await liquidarHasta(O.fid, 'held');
    const a = await idAlerta('refund_failed', F.rf);
    ok((await liqDe(O.fid))?.hk === 'devolucion' && (await filaAlerta('refund_failed', F.rf))?.porFuera === 2000, 'retenido, y la alerta ofrece «Devuelta por fuera» por lo que falló');
    const [r1, r2] = await Promise.all([alertas.devueltaPorFuera(S, a, 'Se le mandó un cheque; comprobante en el caso.'), alertas.devueltaPorFuera(S2, a, 'Se le devolvió por transferencia.')]);
    const R = await q1(`select status, outside_at is not null as fuera, outside_by::text as por, outside_note as nota from refunds where id = $1::bigint`, [F.rf]);
    const L = await liq(O.fid);
    ok([r1, r2].filter((x) => x.ok).length === 1 && R.status === 'failed' && R.fuera && [staffU, staffV].includes(R.por) && await auditadas('dinero.alerta.devuelta_por_fuera', a) === 1,
      `dos personas a la vez: una sola marca, con quién, nota y una auditoría; la fallida sigue fallida (${r1.msg} | ${r2.msg})`);
    ok(L.refunded === 2000 && L.fee === 200 && L.base === 2800 && await cancelada(O.cx) === 2000 && await fallidasDe(O.fid) === 0,
      `cuenta en el libro como devuelta y su comisión cedida también (devuelto ${L.refunded}, comisión ${L.fee}, base ${L.base})`);
    const fila = await filaAlerta('refund_failed', F.rf);
    ok(fila?.estado === 'resuelta' && fila?.porFuera == null && fila?.otraVez == null, 'la alerta queda resuelta y ya no ofrece ni «Devuelta por fuera» ni «Devolver otra vez»');
    const ro = await alertas.devolverOtraVez(S, a, 'Por si acaso.');
    const crudaOtra = await falla(() => D.tx((c) => cobros.anotarDevolucionPago(c, { paymentId: O.p, centavos: 2000, por: 'admin', actorId: staffU, motivo: 'otra vez', idem: `bol-otra-x-${F.rf}`, otraVezDe: F.rf })));
    ok(!ro.ok && /por_fuera: esa devolución ya se pagó por fuera/.test(crudaOtra) && !(await otraDe(F.rf)), `y ya no se devuelve otra vez: ni desde la alerta ni directo en la base (${crudaOtra.slice(0, 60)})`);
    ok(/por_fuera: lo de por fuera no cambia/.test(await falla(() => db.query(`update refunds set outside_note = 'Otra nota distinta' where id = $1::bigint`, [F.rf])))
      && /por_fuera: una devuelta por fuera se queda así/.test(await falla(() => db.query(`update refunds set status = 'done' where id = $1::bigint`, [F.rf]))), 'lo de por fuera no cambia y la fallida se queda así');
    await liquidarHasta(O.fid, 'paid');
    ok((await liqDe(O.fid))?.net === 2800 && await deuda(b8) === 0, `el martes sale solo, sin ese dinero (neto ${(await liqDe(O.fid))?.net}), y sin deuda`);
    // (ii) El martes ya pagó TODO (la devolución se pidió después) y Stripe la dio por fallida: «Devuelta por fuera» → el organizador la debe (lo devuelto
    //      menos la comisión cedida, 1700) y, sin otra liquidación, revertirDeudas se lo revierte una sola vez.
    const b9 = await nuevoNeg();
    const O3 = await ordenBoletos(5000, 500, { biz: b9, dias: -12 });
    await liquidarHasta(O3.fid, 'paid');
    const F3 = await fallida(O3);
    ok((await liqDe(O3.fid))?.net === 4500 && await deuda(b9) === 0, `martes pagado entero (${(await liqDe(O3.fid))?.net}); la fallida después no le debe nada todavía`);
    const r3 = await alertas.devueltaPorFuera(S, await idAlerta('refund_failed', F3.rf), 'Se le devolvió por transferencia bancaria.');
    ok(r3.ok && await deuda(b9) === 1700, `devuelta por fuera: el organizador debe 1700 (${await deuda(b9)})`);
    await atrasarPago(O3.fid);
    P.revOk = true;
    await LQ.revertirDeudas();
    const R9 = await revs(b9);
    ok(R9.length === 1 && R9[0].n === 1700 && R9[0].st === 'done' && await deuda(b9) === 0, `sin otra liquidación, se le revierte 1700, una vez (${JSON.stringify(R9)})`);
    await LQ.revertirDeudas();
    P.revOk = false;
    ok((await revs(b9)).length === 1, 'otra pasada del barrido no le revierte otra vez');
    // (iii) Solo la última de la cadena: si la de otra vez también falló, la de antes no se marca por fuera (la base lo impide); la nueva sí.
    const O5 = await ordenBoletos(5000, 500);
    const F5 = await fallida(O5);
    const a5 = await idAlerta('refund_failed', F5.rf);
    P.para = `bol-otra-${F5.rf}`; P.plan = ['no'];
    await alertas.devolverOtraVez(S, a5, 'Hablé con la persona.');
    P.para = null;
    const N5 = await otraDe(F5.rf);
    const rv = await alertas.devueltaPorFuera(S, a5, 'Se le mandó un cheque.');
    const rb = await falla(() => db.query(`update refunds set outside_by = $2::uuid, outside_note = 'cheque' where id = $1::bigint`, [F5.rf, staffU]));
    const rn = await alertas.devueltaPorFuera(S, await idAlerta('refund_failed', N5.id), 'Se le mandó un cheque.');
    ok(N5?.st === 'failed' && (await filaAlerta('refund_failed', F5.rf))?.porFuera == null && !rv.ok && /por_fuera: ya se devolvió otra vez/.test(rb) && rn.ok && await fallidasDe(O5.fid) === 0 && (await liq(O5.fid)).refunded === 2000 && (await liq(O5.fid)).fee === 200,
      `con la de otra vez fallida, se marca la última (no la de antes) y cuenta una vez, también la comisión cedida (${(await liq(O5.fid)).fee}) (${rv.msg} | ${rn.msg})`);
  }

  console.log('9 · Lo que dejaría el martes retenido para siempre (o lo soltaría mintiendo)');
  {
    // (a) «Resuelta» a secas en una refund_failed de boletos sin resolver: no se deja (como gateway_review); sigue con «Devolver otra vez» y «Devuelta por fuera».
    const bA = await nuevoNeg();
    const O = await ordenBoletos(5000, 500, { biz: bA, dias: -12 });
    const F = await fallida(O);
    await liquidarHasta(O.fid, 'held');
    const a = await idAlerta('refund_failed', F.rf);
    const f0 = await filaAlerta('refund_failed', F.rf);
    const rr = await alertas.notaAlerta(S, a, 'resuelta', 'Lo hablé con la persona.');
    const f1 = await filaAlerta('refund_failed', F.rf);
    ok(f0?.sinResolver === true && !rr.ok && /Devolver otra vez|Devuelta por fuera/.test(rr.msg) && await ultNota(a) !== 'resuelta' && await auditadas('dinero.alerta.resuelta', a) === 0
      && f1?.otraVez === 2000 && f1?.porFuera === 2000 && (await liqDe(O.fid))?.hk === 'devolucion',
      `«Resuelta» a secas no se deja: la alerta sigue con sus dos caminos y el martes retenido (${rr.msg})`);
    const rc = await alertas.notaAlerta(S, a, 'me_hago_cargo', 'La reviso hoy.');
    ok(rc.ok && (await filaAlerta('refund_failed', F.rf))?.estado === 'con_dueno', '«Me hago cargo» sí (no la resuelve)');
    // Una marcada «resuelta» antes del arreglo: sigue ofreciendo los dos caminos (sin eso, el martes quedaría retenido y sin botones).
    await db.query(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'resuelta', $2::uuid, 'De antes del arreglo')`, [a, staffU]);
    const f2 = await filaAlerta('refund_failed', F.rf);
    ok(f2?.estado === 'resuelta' && f2?.sinResolver === true && f2?.otraVez === 2000 && f2?.porFuera === 2000, 'una marcada «resuelta» antes del arreglo conserva «Devolver otra vez» y «Devuelta por fuera»');
    // (b) «Soltar» del Super Admin una retención 'devolucion': no se deja (diría «soltada»); sale sola.
    const L = await liqDe(O.fid);
    const rs = await LQ.soltarLiquidacion(S, L.id, 'La suelto para probar.');
    ok(!rs.ok && /sale sola al resolver la devolución/.test(rs.msg) && (await liqDe(O.fid))?.st === 'held' && (await liqDe(O.fid))?.hk === 'devolucion'
      && await n1(`select count(*)::int as n from audit_entries where action = 'evento.liquidacion.soltar' and target_id = $1`, [L.id]) === 0,
      `«Soltar» una retención por devolución no se deja: sale sola al resolverla (${rs.msg})`);
    // (e) La antigüedad: más de evt_devolucion_alerta_dias (14) retenida → el Inicio la cuenta y la alerta lo dice; 13 días, todavía no.
    const viejas0 = (await LQ.retenidasPorDevolucion(S)).n;
    await crudo((k) => k.query(`update event_settlements set held_at = now() - interval '13 days' where id = $1::bigint`, [L.id]));
    const g13 = await LQ.retenidasPorDevolucion(S), a13 = (await filaAlerta('refund_failed', F.rf))?.retiene;
    await crudo((k) => k.query(`update event_settlements set held_at = now() - interval '15 days' where id = $1::bigint`, [L.id]));
    const g15 = await LQ.retenidasPorDevolucion(S), g15z = await LQ.retenidasPorDevolucion({ cities: ['zz-otra'] }), a15 = (await filaAlerta('refund_failed', F.rf))?.retiene;
    ok(g13.dias === 14 && g13.n === viejas0 && a13?.dias === 13 && a13.vieja === false && g15.n === viejas0 + 1 && g15z.n === 0 && a15?.dias === 15 && a15.vieja === true,
      `más de 14 días retenida: sale en el Inicio de quien tiene la ciudad (${viejas0}→${g15.n}; otra ciudad: ${g15z.n}) y la alerta lo dice (${a13?.dias} días: ${a13?.vieja}; ${a15?.dias}: ${a15?.vieja})`);
    await alertas.devueltaPorFuera(S2, a, 'Se le mandó un cheque.');
    await liquidarHasta(O.fid, 'paid');
    ok((await liqDe(O.fid))?.st === 'paid' && (await LQ.retenidasPorDevolucion(S)).n === viejas0, 'resuelta, el martes sale y deja de contar en el Inicio');

    // (c) La disputa PERDIDA sobre ese cobro (el banco ya le devolvió a la persona): la resuelve, sin marca de «por fuera», con su auditoría; una disputa
    //     por menos de lo que falló, no.
    const bC = await nuevoNeg();
    const OC = await ordenBoletos(5000, 500, { biz: bC, dias: -12 });
    const FC = await fallida(OC);
    const OM = await ordenBoletos(5000, 500, { biz: bC, dias: -12 });
    const FM = await fallida(OM);
    await db.query(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status, simulated) values ($1, $2::bigint, $3::bigint, $4, 'hzl', 1000, 'needs_response', true)`, [`dp_fake_0266_${hex()}`, OM.p, OM.op, bC]);
    await db.query(`update disputes set status = 'lost', closed_at = now() where payment_id = $1::bigint`, [OM.p]);
    const dC = (await q1(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status, simulated) values ($1, $2::bigint, $3::bigint, $4, 'hzl', 5000, 'needs_response', true) returning id::text`, [`dp_fake_0266_${hex()}`, OC.p, OC.op, bC])).id;
    ok(await fallidasDe(OC.fid) === 1, 'con la disputa abierta, la fallida sigue sin resolver');
    await db.query(`update disputes set status = 'lost', closed_at = now() where id = $1::bigint`, [dC]);
    await db.query(`update disputes set status = 'lost', updated_at = now() where id = $1::bigint`, [dC]);
    const RC = await q1(`select chargeback_at is not null as banco, chargeback_dispute_id::text as disp, outside_at is null as sin_fuera, status from refunds where id = $1::bigint`, [FC.rf]);
    const audC = await q1(`select count(*)::int as n, max(actor_kind) as k, max(after->>'estado') as e from audit_entries where action = 'dinero.devolucion.devuelta_por_el_banco' and target_kind = 'refund' and target_id = $1`, [FC.rf]);
    ok(RC.banco && RC.disp === dC && RC.sin_fuera && RC.status === 'failed' && audC.n === 1 && audC.k === 'system' && /perdida/.test(audC.e) && await fallidasDe(OC.fid) === 0,
      `disputa perdida por todo el cobro: la fallida queda resuelta por el banco (sin «por fuera»), una auditoría de sistema (${audC.e})`);
    const fC = await filaAlerta('refund_failed', FC.rf);
    ok(fC?.sinResolver === false && fC?.porFuera == null && fC?.otraVez == null, 'la alerta ya no ofrece ni «Devolver otra vez» ni «Devuelta por fuera»');
    const pf = await alertas.devueltaPorFuera(S, await idAlerta('refund_failed', FC.rf), 'Se le mandó un cheque.');
    let otraB; const crudaB = await falla(async () => { otraB = await D.tx((c) => cobros.anotarDevolucionPago(c, { paymentId: OC.p, centavos: 2000, por: 'admin', actorId: staffU, motivo: 'otra vez', idem: `bol-otra-b-${FC.rf}`, otraVezDe: FC.rf })); });
    // S-98: se niega con su respuesta, antes de llegar a la base; no queda nada anotado.
    const anotadas = (await db.query(`select count(*)::int as n from refunds where idem_key = $1`, [`bol-otra-b-${FC.rf}`])).rows[0].n;
    const cambiaB = await falla(() => db.query(`update refunds set chargeback_dispute_id = null where id = $1::bigint`, [FC.rf]));
    ok(!pf.ok && /el banco ya le devolvió|ya no se puede marcar/i.test(pf.msg) && (crudaB !== '' || (otraB?.ok === false && /banco ya (le )?devolvió/i.test(otraB.msg.es))) && anotadas === 0 && /por_banco: lo del banco no cambia/.test(cambiaB),
      `después, ni «por fuera», ni otra vez, ni se cambia (${pf.msg} | ${crudaB.slice(0, 50) || otraB?.msg?.es})`);
    await alertas.cerrarAlertasResueltas();
    ok(await ultNota(await idAlerta('refund_failed', FC.rf)) === 'resuelta_sola' && /banco/.test((await q1(`select note from money_alert_notes where alert_id = $1::bigint order by id desc limit 1`, [await idAlerta('refund_failed', FC.rf)])).note),
      'la alerta se cierra sola, diciendo que lo devolvió el banco');
    ok(await fallidasDe(OM.fid) === 1 && !(await q1(`select chargeback_at is not null as b from refunds where id = $1::bigint`, [FM.rf])).b,
      'una disputa perdida por menos de lo que falló no la resuelve');
    await liquidarHasta(OC.fid, 'paid');
    ok((await liqDe(OC.fid))?.hk !== 'devolucion' && (await liqDe(OC.fid))?.st === 'paid', `el martes de esa fecha ya no espera (${(await liqDe(OC.fid))?.st}, neto ${(await liqDe(OC.fid))?.net})`);

    // (f) El orden al revés: la disputa se perdió ANTES de que Stripe diera la devolución por fallida → al pasar a 'failed' ya queda resuelta por el banco.
    const bF = await nuevoNeg();
    const OF = await ordenBoletos(5000, 500, { biz: bF, dias: -12 });
    await db.query(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status, closed_at, simulated) values ($1, $2::bigint, $3::bigint, $4, 'hzl', 2000, 'lost', now(), true)`, [`dp_fake_0266_${hex()}`, OF.p, OF.op, bF]);
    const FF = await fallida(OF);
    const RF = await q1(`select chargeback_at is not null as banco, status from refunds where id = $1::bigint`, [FF.rf]);
    ok(RF.banco && RF.status === 'failed' && await fallidasDe(OF.fid) === 0 && await n1(`select count(*)::int as n from audit_entries where action = 'dinero.devolucion.devuelta_por_el_banco' and target_id = $1`, [FF.rf]) === 1,
      'disputa perdida ANTES y la devolución fallida DESPUÉS: al pasar a fallida ya queda resuelta por el banco, con su auditoría');
    // (g) Por SUMA: un cobro de 5000 con dos fallidas de 2000 y una disputa perdida de 2000 → solo la más vieja; otra disputa de 2000 → la otra también.
    const bG = await nuevoNeg();
    const OG = await ordenBoletos(5000, 500, { biz: bG, dias: -12 });
    const G1 = await fallida(OG, 2000, 300, null, '-a'), G2 = await fallida(OG, 2000, 300, null, '-b');
    await db.query(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status, closed_at, simulated) values ($1, $2::bigint, $3::bigint, $4, 'hzl', 2000, 'lost', now(), true)`, [`dp_fake_0266_${hex()}`, OG.p, OG.op, bG]);
    const banco = async (id) => (await q1(`select chargeback_at is not null as b from refunds where id = $1::bigint`, [id])).b;
    ok(await banco(G1.rf) && !(await banco(G2.rf)) && await fallidasDe(OG.fid) === 1, 'dos fallidas de 2000 y una disputa de 2000: solo se resuelve la más vieja (no las dos)');
    const crG = await falla(() => db.query(`update refunds set chargeback_dispute_id = (select chargeback_dispute_id from refunds where id = $2::bigint) where id = $1::bigint`, [G2.rf, G1.rf]));
    ok(/por_banco: solo la última fallida sin resolver de ese cobro, y sin pasar/.test(crG), `y la base no deja marcar la otra a mano con esa disputa (${crG.slice(0, 60)})`);
    await db.query(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status, simulated) values ($1, $2::bigint, $3::bigint, $4, 'hzl', 2000, 'needs_response', true)`, [`dp_fake_0266_${hex()}`, OG.p, OG.op, bG]);
    await db.query(`update disputes set status = 'accepted', closed_at = now() where payment_id = $1::bigint and status = 'needs_response'`, [OG.p]);
    ok(await banco(G2.rf) && await fallidasDe(OG.fid) === 0, 'otra disputa aceptada de 2000: la segunda también');
    // Una disputa cerrada no cambia de estado (la base).
    const term = await falla(() => db.query(`update disputes set status = 'won' where payment_id = $1::bigint and status = 'lost'`, [OG.p]));
    ok(/disputa_terminal/.test(term) && await n1(`select count(*)::int as n from disputes where payment_id = $1::bigint and status = 'won'`, [OG.p]) === 0, `una disputa perdida no pasa a ganada (${term.slice(0, 60)})`);

    // (d) La carrera: la devolución falla entre la selección de liquidar y su paso a 'paying'. La base lo frena dentro de la transacción; liquidar retiene
    //     con su motivo y la tarea NO sale fallida. (El fallo se siembra con un trigger de la prueba que corre antes que event_settlements_fallidas.)
    const bD = await nuevoNeg();
    const OD = await ordenBoletos(5000, 500, { biz: bD, dias: -12 });
    const idem = `evtcx-${OD.cx}-${OD.op}`;
    const rfD = (await q1(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key, fee_absorbed_by) values ($1::bigint, 2000, 'Evento cancelado', 'event_cancelled', 'pending', $2, 'platform') returning id::text`, [OD.p, idem])).id;
    const lD = (await q1(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents) values ($1::bigint, '{"es":"Extra","en":"Extra"}'::jsonb, 1, 2000, 2000) returning id::text`, [OD.op])).id;
    await db.query(`insert into ticket_refund_lines (refund_id, operation_id, line_id, city_id, amount_cents, fee_kept_cents, fee_waived_cents) values ($1::bigint, $2::bigint, $3::bigint, 'hzl', 2000, 0, 300)`, [rfD, OD.op, lD]);
    await BO.cerrarDevolucionBoletos(rfD, `re_fake_0266_carrera_${hex()}`);
    await LQ.crearLiquidaciones();
    const LD = await liqDe(OD.fid);
    await db.query(`create or replace function prueba_0266_carrera() returns trigger language plpgsql as $f$ begin
                      if new.status = 'paying' and old.status <> 'paying' and new.id = ${Number(LD.id)} then update refunds set status = 'failed' where id = ${Number(rfD)}; end if; return new; end $f$`);
    await db.query(`create trigger event_settlements_aa_prueba_0266 before update on event_settlements for each row execute function prueba_0266_carrera()`);
    let tarea = '';
    try { await LQ.liquidar(); } catch (e) { tarea = String(e.message ?? e); }
    await db.query(`drop trigger if exists event_settlements_aa_prueba_0266 on event_settlements`);
    await db.query(`drop function if exists prueba_0266_carrera()`);
    const LD2 = await liqDe(OD.fid);
    ok(!/liquidacion ${LD.id}\b/.test(tarea) && LD2?.st === 'held' && LD2.hk === 'devolucion' && transferenciasA(OD.fid) === 0,
      `la carrera: la base frena el pago, liquidar lo retiene por «devolucion» y la tarea no falla por esa liquidación (${LD2?.st}/${LD2?.hk}${tarea ? ` · ${tarea.slice(0, 80)}` : ''})`);
    await liquidarHasta(OD.fid, 'paid');
    ok((await liqDe(OD.fid))?.st === 'paid' && (await liqDe(OD.fid))?.net === 2800, `sin la fallida (era una carrera), el siguiente barrido la suelta y paga (neto ${(await liqDe(OD.fid))?.net})`);
  }

  console.log('10 · (Revisión de Fable de d46aac2) Por fuera con una disputa abierta, el banco que llega mientras una marca espera, y el orden de los candados');
  {
    // Alguien de la base espera un candado (otra conexión de la prueba lo tiene): sin espera fija.
    const esperaCandado = async () => {
      for (let i = 0; i < 100; i++) {
        if (await n1(`select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`) > 0) return true;
        await new Promise((r) => setTimeout(r, 50));
      }
      return false;
    };
    const disputa = (O, biz, monto, st) => q1(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status, closed_at, simulated)
                                               values ($1, $2::bigint, $3::bigint, $4, 'hzl', $5, $6::text, case when $6::text in ('lost', 'accepted', 'won') then now() end, true) returning id::text`, [`dp_fake_0266_${hex()}`, O.p, O.op, biz, monto, st]);
    // M1 · Con una disputa ABIERTA sobre el cobro, «Devuelta por fuera» no se ofrece (la fila dice por qué), el servidor y la base la rechazan; perdida, la
    //      resuelve el banco; ganada, vuelve a salir.
    const b1 = await nuevoNeg();
    const O1 = await ordenBoletos(5000, 500, { biz: b1, dias: -12 });
    const F1 = await fallida(O1);
    const d1 = (await disputa(O1, b1, 5000, 'needs_response')).id;
    const a1 = await idAlerta('refund_failed', F1.rf), f1 = await filaAlerta('refund_failed', F1.rf);
    const r1 = await alertas.devueltaPorFuera(S, a1, 'Se le mandó un cheque.');
    const c1 = await falla(() => db.query(`update refunds set outside_by = $2::uuid, outside_note = 'cheque' where id = $1::bigint`, [F1.rf, staffU]));
    ok(f1?.sinResolver === true && f1?.porFuera == null && f1?.porFueraEspera === true && !r1.ok && /disputa abierta con el banco/.test(r1.msg) && /por_fuera: el cobro tiene una disputa abierta/.test(c1)
      && !(await q1(`select outside_at is not null as f from refunds where id = $1::bigint`, [F1.rf])).f && await fallidasDe(O1.fid) === 1,
      `M1 · con una disputa abierta: sin «Devuelta por fuera» (la fila dice por qué), el servidor y la base la rechazan (${r1.msg} | ${c1.slice(0, 60)})`);
    await db.query(`update disputes set status = 'lost', closed_at = now() where id = $1::bigint`, [d1]);
    const f1b = await filaAlerta('refund_failed', F1.rf);
    ok((await q1(`select chargeback_at is not null as b from refunds where id = $1::bigint`, [F1.rf])).b && f1b?.porFuera == null && f1b?.porFueraEspera === false && await fallidasDe(O1.fid) === 0,
      'M1 · la disputa se pierde: la resuelve el banco (ya no hay nada que marcar por fuera)');
    const b1g = await nuevoNeg();
    const O1g = await ordenBoletos(5000, 500, { biz: b1g, dias: -12 });
    const F1g = await fallida(O1g);
    const d1g = (await disputa(O1g, b1g, 5000, 'under_review')).id;
    const e1g = (await filaAlerta('refund_failed', F1g.rf))?.porFueraEspera;
    await db.query(`update disputes set status = 'won', closed_at = now() where id = $1::bigint`, [d1g]);
    const f1g = await filaAlerta('refund_failed', F1g.rf);
    const r1g = await alertas.devueltaPorFuera(S, await idAlerta('refund_failed', F1g.rf), 'Se le mandó un cheque.');
    ok(e1g === true && f1g?.porFuera === 2000 && f1g?.porFueraEspera === false && r1g.ok && await fallidasDe(O1g.fid) === 0,
      `M1 · en revisión espera; ganada, «Devuelta por fuera» vuelve a salir y se marca (${r1g.ok ? 'ok' : r1g.msg})`);

    // M2 · La disputa se pierde mientras alguien marca «Devuelta por fuera» (su transacción tiene la fila y no confirma todavía): el banco espera la fila,
    //      la ve resuelta y la salta; la disputa se anota igual, sin «devuelta por el banco» ni su auditoría.
    const b2 = await nuevoNeg();
    const O2 = await ordenBoletos(5000, 500, { biz: b2, dias: -12 });
    const F2 = await fallida(O2);
    const A = await db.connect();
    let rB = null, esperoB = false;
    try {
      await A.query('begin');
      await A.query(`update refunds set outside_by = $2::uuid, outside_note = 'cheque' where id = $1::bigint`, [F2.rf, staffU]);
      const pB = disputa(O2, b2, 5000, 'lost').then((x) => ({ x }), (e) => ({ e: String(e.message ?? e) }));
      esperoB = await esperaCandado();
      await A.query('commit');
      rB = await pB;
    } finally { await A.query('rollback').catch(() => undefined); A.release(); }
    const R2 = await q1(`select outside_at is not null as f, chargeback_at is not null as b, chargeback_dispute_id as d from refunds where id = $1::bigint`, [F2.rf]);
    ok(esperoB && rB?.x?.id && R2.f && !R2.b && R2.d == null && await n1(`select count(*)::int as n from audit_entries where action = 'dinero.devolucion.devuelta_por_el_banco' and target_id = $1`, [F2.rf]) === 0
      && await n1(`select count(*)::int as n from disputes where payment_id = $1::bigint and status = 'lost'`, [O2.p]) === 1,
      `M2 · el banco espera la fila, la ve devuelta por fuera y la salta: la disputa se anota, sin error (${rB?.e ?? 'ok'})`);

    // M3 · Quien pasa una devolución a 'failed' toma el cobro ANTES que la devolución (refunds_al_banco: cobro y después devoluciones). Con el cobro tomado
    //      por otra transacción, la devolución sigue libre mientras espera (sin el arreglo la tendría y pediría el cobro: bloqueo mutuo).
    const b3 = await nuevoNeg();
    const O3 = await ordenBoletos(5000, 500, { biz: b3, dias: -12 });
    const nueva = async (st) => {
      const rf = (await q1(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key, fee_absorbed_by) values ($1::bigint, 2000, 'Evento cancelado', 'event_cancelled', 'pending', $2, 'platform') returning id::text`, [O3.p, `evtcx-${O3.cx}-${O3.op}-${st}`])).id;
      const l = (await q1(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents) values ($1::bigint, '{"es":"Extra","en":"Extra"}'::jsonb, 1, 2000, 2000) returning id::text`, [O3.op])).id;
      await db.query(`insert into ticket_refund_lines (refund_id, operation_id, line_id, city_id, amount_cents, fee_kept_cents, fee_waived_cents) values ($1::bigint, $2::bigint, $3::bigint, 'hzl', 2000, 0, 300)`, [rf, O3.op, l]);
      return rf;
    };
    const conCobroTomado = async (rf, fn) => {
      const K = await db.connect();
      try {
        await K.query('begin');
        await K.query(`select 1 from payments where id = $1::bigint for update`, [O3.p]);
        const pT = fn().then((x) => ({ x }), (e) => ({ e: String(e.message ?? e) }));
        const espera = await esperaCandado();
        const libre = await falla(() => K.query(`select 1 from refunds where id = $1::bigint for update nowait`, [rf]));
        await K.query('commit');
        return { espera, libre, t: await pT };
      } finally { await K.query('rollback').catch(() => undefined); K.release(); }
    };
    const rS = await nueva('stripe'), reS = `re_fake_0266_m3_${hex()}`;
    await BO.cerrarDevolucionBoletos(rS, reS);
    const m3a = await conCobroTomado(rS, () => cobros.devolucionFallidaEnStripe(reS, 'expired_or_canceled_card', 2000));
    ok(m3a.espera && m3a.libre === '' && m3a.t.x === 'anotada' && (await refund(rS)).st === 'failed',
      `M3 · devolucionFallidaEnStripe espera el cobro sin tener la devolución (${m3a.libre.slice(0, 60) || 'libre'}; ${m3a.t.e ?? m3a.t.x})`);
    const rP = await nueva('consulta');
    const m3b = await conCobroTomado(rP, () => cobros.fallarDevolucionPago({ id: rP, amt: 2000, idem: `evtcx-${O3.cx}-${O3.op}-consulta`, biz: b3, city: 'hzl' }, 'expired_or_canceled_card', null));
    ok(m3b.espera && m3b.libre === '' && !m3b.t.e && (await refund(rP)).st === 'failed',
      `M3 · fallarDevolucionPago espera el cobro sin tener la devolución (${m3b.libre.slice(0, 60) || 'libre'}; ${m3b.t.e ?? m3b.t.x})`);
    // (Revisión de Fable de c6b39c6, a) La disputa que se anota a la vez que «Devuelta por fuera»: su alta (sin confirmar) tiene el cobro (FOR KEY SHARE, por la
    // FK disputes.payment_id); «por fuera» espera el cobro y, confirmada la disputa, la ve y se rechaza. Sin el candado del cobro no esperaría y se marcaría.
    const b4 = await nuevoNeg();
    const O4 = await ordenBoletos(5000, 500, { biz: b4, dias: -12 });
    const F4 = await fallida(O4);
    const a4 = await idAlerta('refund_failed', F4.rf);
    const D4 = await db.connect();
    let r4 = null, espera4 = false;
    try {
      await D4.query('begin');
      await D4.query(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status, simulated) values ($1, $2::bigint, $3::bigint, $4, 'hzl', 5000, 'needs_response', true)`, [`dp_fake_0266_${hex()}`, O4.p, O4.op, b4]);
      const p4 = alertas.devueltaPorFuera(S, a4, 'Se le mandó un cheque.').then((x) => x, (e) => ({ ok: false, msg: `lanzó: ${String(e.message ?? e)}` }));
      espera4 = await esperaCandado();
      await D4.query('commit');
      r4 = await p4;
    } finally { await D4.query('rollback').catch(() => undefined); D4.release(); }
    ok(espera4 && r4 && !r4.ok && /disputa abierta con el banco/.test(r4.msg) && !(await q1(`select outside_at is not null as f from refunds where id = $1::bigint`, [F4.rf])).f,
      `(a) una disputa que se anota a la vez: «Devuelta por fuera» espera el cobro y después la rechaza (${r4?.ok ? 'se marcó' : r4?.msg})`);

    // (Revisión de Fable de c6b39c6, b) Quien CIERRA una devolución (de pagos y de boletos) y quien da por fallida una de boletos: también el cobro primero.
    const tomado = async (pid, rf, fn) => {
      const K = await db.connect();
      try {
        await K.query('begin');
        await K.query(`select 1 from payments where id = $1::bigint for update`, [pid]);
        const pT = fn().then((x) => ({ x }), (e) => ({ e: String(e.message ?? e) }));
        const espera = await esperaCandado();
        const libre = await falla(() => K.query(`select 1 from refunds where id = $1::bigint for update nowait`, [rf]));
        await K.query('commit');
        return { espera, libre, t: await pT };
      } finally { await K.query('rollback').catch(() => undefined); K.release(); }
    };
    const pendiente = async (O, suf) => {
      const rf = (await q1(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key, fee_absorbed_by) values ($1::bigint, 2000, 'Evento cancelado', 'event_cancelled', 'pending', $2, 'platform') returning id::text`, [O.p, `evtcx-${O.cx}-${O.op}-${suf}`])).id;
      const l = (await q1(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents) values ($1::bigint, '{"es":"Extra","en":"Extra"}'::jsonb, 1, 2000, 2000) returning id::text`, [O.op])).id;
      await db.query(`insert into ticket_refund_lines (refund_id, operation_id, line_id, city_id, amount_cents, fee_kept_cents, fee_waived_cents) values ($1::bigint, $2::bigint, $3::bigint, 'hzl', 2000, 0, 300)`, [rf, O.op, l]);
      return rf;
    };
    const b5 = await nuevoNeg();
    const O5 = await ordenBoletos(5000, 500, { biz: b5, dias: -12 });
    const r5a = await pendiente(O5, 'cerrar'), r5b = await pendiente(O5, 'cerrarbol');
    const m5a = await tomado(O5.p, r5a, () => cobros.cerrarDevolucionPago(r5a, `re_fake_0266_c_${hex()}`));
    ok(m5a.espera && m5a.libre === '' && m5a.t.x?.ok === true && (await refund(r5a)).st === 'done',
      `(b) cerrarDevolucionPago espera el cobro sin tener la devolución (${m5a.libre.slice(0, 60) || 'libre'}; ${m5a.t.e ?? JSON.stringify(m5a.t.x)})`);
    const m5b = await tomado(O5.p, r5b, () => BO.cerrarDevolucionBoletos(r5b, `re_fake_0266_cb_${hex()}`));
    ok(m5b.espera && m5b.libre === '' && m5b.t.x === true && (await refund(r5b)).st === 'done',
      `(b) cerrarDevolucionBoletos espera el cobro sin tener la devolución (${m5b.libre.slice(0, 60) || 'libre'}; ${m5b.t.e ?? m5b.t.x})`);
    const b6 = await nuevoNeg();
    const O6 = await ordenBoletos(5000, 500, { biz: b6, dias: -12 });
    const r6 = await pendiente(O6, 'fallarbol');
    const m6 = await tomado(O6.p, r6, () => BO.fallarDevolucionBoletos(r6, 'consulta_fallido'));
    ok(m6.espera && m6.libre === '' && m6.t.x === true && (await refund(r6)).st === 'failed',
      `(b) fallarDevolucionBoletos espera el cobro sin tener la devolución (${m6.libre.slice(0, 60) || 'libre'}; ${m6.t.e ?? m6.t.x})`);
    // (Revisión de Fable de ce1ad99, 2) El caso ANTES del cobro, como quien la anota: con el caso de Soporte (tk-) o la solicitud de Ayuda con la cita (ayb-h)
    // tomados por otra conexión, cerrarDevolucionPago y devolucionFallidaEnStripe esperan el caso sin haber tomado el cobro (sin bloquearCaso tomarían
    // el cobro y después esperarían el caso: contra quien anota, caso → cobro, bloqueo mutuo).
    const conCasoTomado = async (sqlCaso, idCaso, pid, fn) => {
      const K = await db.connect();
      try {
        await K.query('begin');
        await K.query(sqlCaso, [idCaso]);
        const pT = fn().then((x) => ({ x }), (e) => ({ e: String(e.message ?? e) }));
        const espera = await esperaCandado();
        const libre = await falla(() => K.query(`select 1 from payments where id = $1::bigint for update nowait`, [pid]));
        await K.query('commit');
        return { espera, libre, t: await pT };
      } finally { await K.query('rollback').catch(() => undefined); K.release(); }
    };
    // Soporte: lo que hace cerrarCasoDevuelto con el caso (lib/soporte-equipo, que esta prueba no carga): la fila de la devolución y el candado del caso.
    SE.cerrarCasoDevuelto = async (c, idem) => {
      const f = (await c.query(`update support_refunds set status = 'done', done_at = now() where idem_key = $1 and status = 'pending' returning id`, [idem])).rows[0];
      if (f) await c.query(`select 1 from support_cases c join support_refunds r on r.case_id = c.id where r.id = $1::bigint for update of c`, [f.id]);
      return null;
    };
    const b7 = await nuevoNeg();
    const O7 = await ordenBoletos(5000, 500, { biz: b7, dias: -12 });
    const tk = `tk-${crypto.randomUUID()}`;
    const caso7 = await crudo(async (k) => {
      const cs = (await k.query(`insert into support_cases (number, user_id, city_id, topic, status, priority, sla_due_at, origin) values ('TK-' || (90000000 + floor(random() * 9999999))::bigint, $1::uuid, 'hzl', 'cuenta', 'new', 'normal', now() + interval '1 hour', 'form') returning id::text`, [u])).rows[0].id;
      await k.query(`insert into support_refunds (case_id, payment_id, idem_key, amount_cents, staff_id) values ($1::bigint, $2::bigint, $3, 2000, $4::uuid)`, [cs, O7.p, tk, staffU]);
      return cs;
    });
    const r7 = (await q1(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key) values ($1::bigint, 2000, 'Soporte', 'admin', 'pending', $2) returning id::text`, [O7.p, tk])).id;
    const CASO_TK = `select 1 from support_cases where id = $1::bigint for update`;
    const re7 = `re_fake_0266_tk_${hex()}`;
    const c7 = await conCasoTomado(CASO_TK, caso7, O7.p, () => cobros.cerrarDevolucionPago(r7, re7));
    ok(c7.espera && c7.libre === '' && c7.t.x?.ok === true && (await refund(r7)).st === 'done',
      `(2) Soporte (tk-): cerrarDevolucionPago espera el caso sin tener el cobro (${c7.libre.slice(0, 60) || 'libre'}; ${c7.t.e ?? JSON.stringify(c7.t.x)})`);
    const f7 = await conCasoTomado(CASO_TK, caso7, O7.p, () => cobros.devolucionFallidaEnStripe(re7, 'expired_or_canceled_card', 2000));
    ok(f7.espera && f7.libre === '' && f7.t.x === 'anotada' && (await refund(r7)).st === 'failed',
      `(2) Soporte (tk-): devolucionFallidaEnStripe espera el caso sin tener el cobro (${f7.libre.slice(0, 60) || 'libre'}; ${f7.t.e ?? f7.t.x})`);
    const b8 = await nuevoNeg();
    const O8 = await ordenBoletos(5000, 500, { biz: b8, dias: -12 });
    const h8 = await crudo(async (k) => (await k.query(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, status)
      values ('H-' || (800000 + floor(random() * 99999))::int, $1::bigint, $2, 'hzl', $3::uuid, 'otro', 'answered') returning id::text`, [O8.op, b8, u])).rows[0].id);
    const r8 = (await q1(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key) values ($1::bigint, 2000, 'Ayuda con la cita', 'business', 'pending', $2) returning id::text`, [O8.p, `ayb-h${h8}-p${O8.p}`])).id;
    const CASO_AY = `select 1 from help_requests where id = $1::bigint for update`;
    const re8 = `re_fake_0266_ay_${hex()}`;
    const c8 = await conCasoTomado(CASO_AY, h8, O8.p, () => cobros.cerrarDevolucionPago(r8, re8));
    ok(c8.espera && c8.libre === '' && c8.t.x?.ok === true && (await refund(r8)).st === 'done' && Number((await q1(`select refunded_cents from help_requests where id = $1::bigint`, [h8])).refunded_cents) === 2000,
      `(2) Ayuda con la cita (ayb-h): cerrarDevolucionPago espera la solicitud sin tener el cobro (${c8.libre.slice(0, 60) || 'libre'}; ${c8.t.e ?? JSON.stringify(c8.t.x)})`);
    const f8 = await conCasoTomado(CASO_AY, h8, O8.p, () => cobros.devolucionFallidaEnStripe(re8, 'expired_or_canceled_card', 2000));
    ok(f8.espera && f8.libre === '' && f8.t.x === 'anotada' && (await refund(r8)).st === 'failed' && Number((await q1(`select refunded_cents from help_requests where id = $1::bigint`, [h8])).refunded_cents) === 0,
      `(2) Ayuda con la cita (ayb-h): devolucionFallidaEnStripe espera la solicitud sin tener el cobro (${f8.libre.slice(0, 60) || 'libre'}; ${f8.t.e ?? f8.t.x})`);
    // (Revisión de Fable de 546e024, m2) La de la cola de Soporte (sop-q<cola>): devolucionFallidaEnStripe toma la solicitud de la cola (por su queue_items)
    // antes que el cobro, y le resta lo que el paso 3 de Colas le había sumado.
    const b9 = await nuevoNeg();
    const O9 = await ordenBoletos(5000, 500, { biz: b9, dias: -12 });
    const h9 = await crudo(async (k) => (await k.query(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, status)
      values ('H-' || (800000 + floor(random() * 99999))::int, $1::bigint, $2, 'hzl', $3::uuid, 'otro', 'answered') returning id::text`, [O9.op, b9, u])).rows[0].id);
    const q9 = (await q1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('sop', 'help_request', $1, $2, 'hzl') returning id::text`, [h9, b9])).id;
    const r9 = (await q1(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key) values ($1::bigint, 2000, 'Soporte', 'admin', 'pending', $2) returning id::text`, [O9.p, `sop-q${q9}`])).id;
    const re9 = `re_fake_0266_sq_${hex()}`;
    const c9 = await cobros.cerrarDevolucionPago(r9, re9);
    await db.query(`update help_requests set refunded_cents = 2000 where id = $1::bigint`, [h9]); // lo que suma el paso 3 de Colas
    await db.query(`insert into help_queue_refunds (refund_id, help_request_id, city_id, amount_cents) values ($1::bigint, $2::bigint, 'hzl', 2000)`, [r9, h9]); // y su marca (E2, 0380)
    ok(c9?.ok === true && (await refund(r9)).st === 'done', `(m2) una devolución de la cola de Soporte (sop-q${q9}) hecha, con lo devuelto en su solicitud`);
    const f9 = await conCasoTomado(CASO_AY, h9, O9.p, () => cobros.devolucionFallidaEnStripe(re9, 'expired_or_canceled_card', 2000));
    ok(f9.espera && f9.libre === '' && f9.t.x === 'anotada' && (await refund(r9)).st === 'failed' && Number((await q1(`select refunded_cents from help_requests where id = $1::bigint`, [h9])).refunded_cents) === 0,
      `(m2) Soporte desde la cola (sop-q): devolucionFallidaEnStripe espera la solicitud sin tener el cobro y le resta lo devuelto (${f9.libre.slice(0, 60) || 'libre'}; ${f9.t.e ?? f9.t.x})`);
  }

  console.log(`\n${checks - fallas}/${checks} comprobaciones`);
  await db.end();
  process.exit(fallas ? 1 : 0);
})().catch(async (e) => { console.error(e); try { await db.end(); } catch { /* nada */ } process.exit(1); });
