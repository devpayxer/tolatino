// 3 dic (0267) · El webhook de Stripe que falla se vuelve a procesar (LAUNCH 9t «el webhook de Stripe que falla no se vuelve a procesar»; revisión de Fable
// de 546e024). Contra la base de pruebas, con la ruta REAL (firma incluida) y los archivos REALES de apps/web (stripe-eventos, cobros, dinero-alertas,
// disputas), transpilados con pruebas/lib/ts-servidor.cjs; la pasarela es de mentira (sin servidor). El evento de las pruebas es el de una devolución
// que Stripe da por fallida días después (charge.refund.updated): el que más cuesta perder (el dinero no llegó a la tarjeta y nadie se entera).
//   1. aplicar falla la primera vez (500, el reclamo se suelta, el error queda): la segunda entrega LO APLICA (antes: 200 «repetido» y nunca); la tercera,
//      «repetido».
//   2. Dos entregas a la vez: una lo aplica y la otra recibe 409 (aplicar corre una vez); y con las dos lanzadas juntas, lo mismo.
//   3. El barrido: aplica el que lleva más de ESPERA_MIN minutos sin aplicarse (falló y Stripe no reintentó) y el de un proceso que murió con el reclamo
//      (más de RECLAMO_MIN minutos); no toca el reclamo vivo de otro ni el recién llegado (eso es de Stripe).
//   4. Antes del tope, la tarea del barrido sale fallida diciendo cuál; pasado TOPE_INTENTOS, la alerta webhook_stuck (una sola) y ese evento ya no deja
//      la tarea roja (un fallo nuevo sí, M5); entre intentos, la espera crece (M5); cuando se aplica, se cierra sola. Y si ese cierre se corta, el barrido
//      de las alertas la cierra.
//   5. La alerta de la devolución fallida que no se pudo anotar: la entrega falla (500) y la repetida la encuentra ya fallida y la abre (una sola).
//   6. (M3) El primero sigue vivo con su reclamo vencido y otro lo toma: al terminar (falle o aplique), el primero no suelta ni marca el reclamo del otro.
//   7. La disputa (M4): el aviso al negocio que no quedó hace fallar la entrega y el reintento lo manda, con su llave. (M1) Un evento viejo (reintentado o
//      que llega tarde) no pisa el estado más nuevo de la disputa; ni lanzados a la vez.
//   8. (M2) Un evento apartado (de antes del corte de la 0267) no entra en el barrido; (m6) si Stripe lo entrega y se aplica, su alerta se cierra en el acto.
//   9. (B1, tercera revisión de Fable) 12 eventos de estado a la vez: todos 200 y el pool sigue respondiendo (antes, el candado de sesión en una conexión
//      aparte lo vaciaba). (m1) El cierre de una disputa antes que la disputa: falla y se aplica después. (m3) Dos del mismo objeto con el mismo `created`:
//      se aplican los dos, en orden. (m5) El aviso que no quedó porque falta su plantilla: alerta y el evento queda aplicado. (m2) Un evento con miles de
//      intentos no tumba el barrido. Y el recibo de Pro con la misma llave no sale dos veces.
//  11. Menores de la tercera revisión: (n1) un evento de estado que no escribe nada (el cierre con un estado desconocido, la cuenta sin fila) queda
//      procesado «sin aplicar» y NO supera a los más viejos; el cierre desconocido de una disputa que no está, 500. (n2) El aviso del resultado de la
//      disputa que no quedó (el proceso muere entre el commit y el aviso): la entrega falla y el reintento lo pide con su llave; también si el cierre
//      quedó «superado». (n3) aplicar() con un evento de estado lanza. (n4) 8 eventos del MISMO objeto a la vez: todos 200 y queda el del más nuevo.
//  12. Revisión de Fable de c4a281c: (m1) un updated que ya trae «ganada» antes que el closed deja los efectos del cierre (closed_at, el cobro, el caso
//      cerrado y su auditoría, una vez), y el closed después no los duplica; un closed «perdida» sobre una ganada o devuelta no la vuelve atrás. (m2) Sin
//      la plantilla del resultado, UNA alerta notice_stuck por disputa (no una por evento). (m3) El evento con su webhook_stuck que termina «sin aplicar»
//      cierra la alerta diciéndolo (no «se aplicó») y el barrido no lo cuenta como aplicado. (m4) El aviso del resultado con el aviso REAL: una sola fila.
//  13. Quinta revisión de Fable: (m1) Colas › Disputas › «Aceptar» con un evento de Stripe que llega justo después de la aceptación: el caso queda con la
//      decisión y el motivo del equipo (no cerrado como «sistema»), con la acción REAL (acciones-colas › decidirDisputa). (m2) El barrido de las alertas
//      con la misma regla que el acto: un evento aplicado y después «superado» al reintentarse se cierra como aplicado.
// El barrido se acota a los eventos de esta prueba (barrerEventos({ solo })): no toca los pendientes de las demás.
// Uso: DATABASE_URL=… node pruebas/e2e/webhook9t.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs');
const { modosDelSandbox } = require('../lib/pasarela-mentira.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const REALES = require('../lib/ayuda-reales.cjs');
const { esFijo } = require('../lib/telefonos-fijos.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const RUN = crypto.randomBytes(4).toString('hex');

// ── Los módulos reales, con lo de afuera de mentira ──
const D = cargar('apps/web/lib/db.ts');
// El aviso de la disputa al negocio (M4): anota la llave con que se pide y, si se pide, falla (`avisoFalla` veces).
const avisosDisputa = [];
let avisoFalla = 0;
// n2 · El del resultado (biz_dispute_end): su llave, y va al aviso REAL (lib/avisos contra la base: notif_once y la fila en notifications; sin push ni
// SMS de verdad). m4 · Si se pide (`cierreFalla` veces), el aviso real SE ESCRIBE y después «el proceso muere» (dice false): el reintento lo pide otra vez
// y la llave deja UNA fila.
const avisosCierre = [];
let cierreFalla = 0;
const avisosReal = cargar('apps/web/lib/avisos.ts', { './silencio': cargar('apps/web/lib/silencio.ts'), './solicitud-cerrada': cargar('apps/web/lib/solicitud-cerrada.ts', { './fotos-privadas': { DESTINO_VIVO: 'true' } }), './delicado': cargar('apps/web/lib/delicado.ts', { './db': D }), './aviso-neutro': { neutroDe: async () => null }, './db': D, './entorno': { MODO_SMS: 'pruebas' }, './sms': { enviarSms: async () => null },
  './push/cola': { canales: async () => [], destino: (u, app, can) => `t.user_id = ${u} and t.app = ${app} and t.provider = any(${can})`, encolar: async () => 0, estadoPushSql: (_u, _tp, _tz, can) => `(case when ${can} is null then 'no' else 'no' end)` },
  './cifrado': { huella: (t) => crypto.createHash('sha256').update(String(t)).digest('hex'), cifrar: (t) => t }, './devolucion-cancelar': {} });
const avisos = { avisar: async () => undefined, avisarMuchos: async () => undefined, avisarNegocio: async (biz, tpl, vars, o) => {
  if (tpl === 'biz_dispute_end') {
    avisosCierre.push(o?.unaVez ?? null);
    const r = await avisosReal.avisarNegocio(biz, tpl, vars, o);
    if (cierreFalla > 0) { cierreFalla--; return false; }
    return r;
  }
  if (tpl !== 'biz_dispute') return undefined;
  avisosDisputa.push(o?.unaVez ?? null);
  if (avisoFalla > 0) { avisoFalla--; return false; }
  return true;
} };
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, after) values ('staff', $1, $2, $3, $4, $5)`,
  [a.actor, a.action, a.targetKind, a.targetId ?? null, JSON.stringify(a.after ?? null)]);
const alertas = {};
// La pasarela de mentira: devuelve una vez por llave.
const P = {
  modo: () => 'simulador', ...modosDelSandbox(), salio: new Map(),
  async devolver(pi, n, idem) {
    const ya = this.salio.get(idem);
    if (ya) return { ok: true, id: ya };
    const id = `re_fake_w9t_${crypto.randomBytes(6).toString('hex')}`;
    this.salio.set(idem, id);
    return { ok: true, id };
  },
  buscarDevolucion: async () => ({ ok: true, hallado: null }),
  disputaAceptar: async () => true,
};
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './pagos/pasarela': { pasarela: P }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': {}, './devolucion-consulta': {} });
Object.assign(alertas, cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos, './admin': { auditar }, './devolucion-consulta': {}, './consulta-pasarela': {}, './revision-pasarela': {},
  './patrocinio': {}, './evt-liquidacion': {}, './cobro-fuera': {}, './suscripcion': {}, './renovar-retencion': {}, './cobros': cobros }));
const DI = cargar('apps/web/lib/disputas.ts', { './cuenta-cita': cargar('apps/web/lib/cuenta-cita.ts'), './hora-admin': cargar('apps/web/lib/hora-admin.ts', { './zona': cargar('apps/web/lib/zona.ts', { './periodo-pro': cargar('apps/web/lib/periodo-pro.ts') }) }), './db': D, './pagos/pasarela': { pasarela: P }, './avisos': avisos });
// cobros con un gancho ANTES de devolucionFallidaEnStripe (la real): para hacerla fallar o detenerla a mitad. Solo para las devoluciones de esta prueba.
let gancho = null;
const llamadas = new Map();
const COB = { ...cobros, devolucionFallidaEnStripe: async (re, motivo, monto) => {
  llamadas.set(re, (llamadas.get(re) ?? 0) + 1);
  if (gancho) await gancho(re);
  return cobros.devolucionFallidaEnStripe(re, motivo, monto);
} };
// m5 · plantillaFalta (lib/avisos), la real contra la base; `faltan` hace como si una plantilla no estuviera.
const faltan = new Set();
const AV = { plantillaFalta: async (tpl) => faltan.has(tpl) || !(await D.db().query(`select 1 from notif_templates where key = $1`, [tpl])).rowCount };
const EV = cargar('apps/web/lib/stripe-eventos.ts', { '@/lib/correo/recibos': { reciboPedido: async () => undefined }, '@/lib/pedido-sin-cobro': { decirSinCobro: async () => true }, '@/lib/db': D, '@/lib/disputas': DI, '@/lib/cobros': COB, '@/lib/dinero-alertas': alertas, '@/lib/avisos': AV });
process.env.STRIPE_WEBHOOK_SECRET = `whsec_prueba_w9t_${RUN}`;
// whconn (revisión) · Cada secreto solo aplica los tipos de SU endpoint: los de las cuentas conectadas (account.updated, payout.*) van firmados con el
// secreto de Connect y con su cuenta (account), como los manda Stripe.
process.env.STRIPE_WEBHOOK_SECRET_CONNECT = `whsec_prueba_w9tc_${RUN}`;
const DE_CONNECT_9T = /^(account\.updated|payout\.)/;
const stripe = cargar('apps/web/lib/pagos/stripe.ts');
class Resp { constructor(b, i) { this.body = b; this.status = i?.status ?? 200; } static json(j) { const r = new Resp(JSON.stringify(j)); r.j = j; return r; } }
const WH = cargar('apps/web/app/api/stripe/webhook/route.ts', { 'next/server': { NextResponse: Resp }, '@/lib/pagos/stripe': stripe, '@/lib/stripe-eventos': EV });
const webhook = async (ev) => {
  const deConnect = DE_CONNECT_9T.test(ev.type);
  if (deConnect && ev.account === undefined) ev = { ...ev, account: `acct_fakeW9tPlat${RUN}` };
  const cuerpo = JSON.stringify(ev), t = Math.floor(Date.now() / 1000), sig = crypto.createHmac('sha256', deConnect ? process.env.STRIPE_WEBHOOK_SECRET_CONNECT : process.env.STRIPE_WEBHOOK_SECRET).update(`${t}.${cuerpo}`).digest('hex');
  // 9w-12h1 · Una petición de verdad: la ruta lee el cuerpo con tope, por partes (leerTexto).
  const r = await WH.POST(new Request('http://localhost/api/stripe/webhook', { method: 'POST', body: cuerpo, headers: { 'stripe-signature': `t=${t},v1=${sig}` } }));
  return { st: r.status, j: r.j ?? {} };
};

const db = D.db();
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const n1 = async (s, v = []) => Number((await q1(s, v)).n);
const fila = (id) => q1(`select processed_at is not null as hecho, claimed_at is not null as reclamado, attempts::int as intentos, error from stripe_events where id = $1`, [id]);
const refund = (re) => q1(`select r.status as st, r.idem_key as k, p.refunded_cents::int as dev from refunds r join payments p on p.id = r.payment_id where r.stripe_refund_id = $1`, [re]);
const alertasDe = (kind, sujeto) => n1(`select count(*)::int as n from money_alerts where kind = $1 and subject_id = $2`, [kind, String(sujeto)]);
const ultNota = async (kind, sujeto) => (await q1(`select n.action from money_alert_notes n join money_alerts a on a.id = n.alert_id where a.kind = $1 and a.subject_id = $2 order by n.at desc, n.id desc limit 1`, [kind, String(sujeto)]))?.action ?? null;
const evFallida = (id, re, monto) => ({ id, type: 'charge.refund.updated', data: { object: { id: re, object: 'refund', status: 'failed', failure_reason: 'expired_or_canceled_card', amount: monto } } });
// El barrido de los eventos (la tarea del barrido central): devuelve los aplicados, o el error de la tarea (barrido-uno: los demás siguen).
// Solo los eventos de esta prueba (M7): los pendientes de las demás no se tocan con estos módulos de mentira.
const barrer = async () => {
  const solo = (await db.query(`select id from stripe_events where id like $1`, [`evt_fake_w9t%_${RUN}%`])).rows.map((x) => x.id);
  try { return { n: await EV.barrerEventos({ solo }), err: '' }; } catch (e) { return { n: null, err: String(e.message ?? e) }; }
};
// Un evento que el barrido ya puede tomar: recibido hace mucho, sin esperar su próximo intento y, si se pide, con un reclamo de hace `min`.
const envejecer = (id, o = {}) => db.query(`update stripe_events set received_at = timestamptz '2001-01-01' + make_interval(secs => $2::int), tried_at = null,
  claimed_at = case when $3::int is null then claimed_at else now() - make_interval(mins => $3::int) end where id = $1`, [id, o.orden ?? 0, o.reclamoMin ?? null]);
// M5 · El último intento, hace `min` minutos; y lo que tiene que esperar un evento con `a` intentos.
const intentoHace = (id, min) => db.query(`update stripe_events set tried_at = now() - make_interval(mins => $2::int) where id = $1`, [id, min]);
const espera = (a) => Math.min(EV.ESPERA_MAX_MIN, EV.ESPERA_MIN * 2 ** Math.max(a - 1, 0));
async function tel() {
  for (let i = 0; i < 500; i++) {
    const t = `+1570555${String(crypto.randomInt(10000)).padStart(4, '0')}`;
    if (!esFijo(t) && !(await db.query(`select 1 from users where phone = $1`, [t])).rowCount) return t;
  }
  throw new Error('no quedó un +1570555xxxx libre');
}

(async () => {
  const u = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Prueba', 'Webhook') returning id::text`, [await tel()])).id;
  const b = (await q1(`insert into businesses (id, city_id, category_id, name, status) values ($1, 'hzl', 'NEG-BELL', 'Prueba webhook', 'active') returning id`, [`pw9t-${RUN}`])).id;
  // La dueña: el aviso real del resultado de la disputa le llega a ella.
  await db.query(`insert into business_members (business_id, user_id, kind, display_name) values ($1, $2::uuid, 'owner', 'Dueña w9t')`, [b, u]);
  let NUM = Number(String(Date.now()).slice(-6)) * 10 + 7;
  // Un cobro capturado y una devolución hecha de $20 (la real: devolverPago con la pasarela de mentira): su id de Stripe.
  async function devolucionHecha(monto = 2000) {
    const num = `W-${++NUM}`;
    const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents) values ($1, 'order', 'hzl', $2, $3, 'app', gen_random_uuid(), 'confirmed', 5000, 5000) returning id::text`, [num, b, u])).id;
    const pi = `pi_fake_w9t_${RUN}_${NUM}`;
    const p = (await q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at)
                         values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, 5000, 500, 'captured', now()) returning id::text`, [op, u, b, pi])).id;
    const d = await cobros.devolverPago({ paymentId: p, centavos: monto, por: 'admin', actorId: null, motivo: 'prueba webhook', idem: `w9t-${crypto.randomUUID()}` });
    const r = await q1(`select stripe_refund_id as re, status as st from refunds where payment_id = $1::bigint`, [p]);
    if (!d.ok || r?.st !== 'done' || !r.re) throw new Error(`la devolución de la prueba no quedó hecha: ${JSON.stringify(d)}`);
    return { p, re: r.re, pi };
  }

  console.log('1 · aplicar falla la primera vez: la segunda entrega lo aplica');
  {
    const f = await devolucionHecha(), id = `evt_fake_w9t1_${RUN}`, ev = evFallida(id, f.re, 2000);
    gancho = async (re) => { if (re === f.re && llamadas.get(re) === 1) throw new Error('la base se cayó a mitad (de mentira)'); };
    const w1 = await webhook(ev), e1 = await fila(id), r1 = await refund(f.re);
    ok(w1.st === 500 && !e1.hecho && !e1.reclamado && e1.intentos === 1 && /se cayó a mitad/.test(e1.error ?? '') && r1.st === 'done',
      `la primera entrega falla: 500, sin aplicar, el reclamo suelto y el error anotado (${w1.st}, ${JSON.stringify(e1)}, ${r1.st})`);
    const w2 = await webhook(ev), e2 = await fila(id), r2 = await refund(f.re);
    ok(w2.st === 200 && !w2.j.repetido && e2.hecho && e2.intentos === 2 && e2.error === null && !e2.reclamado,
      `el reintento de Stripe LO APLICA (antes: 200 «repetido» y nunca) (${w2.st}, ${JSON.stringify(w2.j)}, ${JSON.stringify(e2)})`);
    ok(r2.st === 'failed' && r2.dev === 0 && r2.k.split('~fallida-').length === 2 && await alertasDe('refund_failed', (await q1(`select id::text from refunds where stripe_refund_id = $1`, [f.re])).id) === 1,
      `la devolución queda fallida una vez, el saldo vuelve al cobro y UNA alerta (${r2.st}, ${r2.dev})`);
    const w3 = await webhook(ev);
    ok(w3.st === 200 && w3.j.repetido === true && llamadas.get(f.re) === 2 && (await fila(id)).intentos === 2, `la tercera entrega: 200 «repetido» sin aplicar otra vez (${llamadas.get(f.re)} llamadas)`);
    gancho = null;
  }

  console.log('2 · Dos entregas a la vez: una lo aplica');
  {
    const f = await devolucionHecha(), id = `evt_fake_w9t2_${RUN}`, ev = evFallida(id, f.re, 2000);
    let soltar; const freno = new Promise((r) => { soltar = r; });
    gancho = async (re) => { if (re === f.re) await freno; };
    const p1 = webhook(ev);
    for (let i = 0; i < 100 && !llamadas.get(f.re); i++) await dormir(20);
    const w2 = await webhook(ev), e = await fila(id);
    ok(llamadas.get(f.re) === 1 && w2.st === 409 && e.reclamado && !e.hecho, `la segunda, mientras la primera aplica: 409 (Stripe la reintenta), aplicar no corre otra vez (${w2.st}, ${llamadas.get(f.re)})`);
    const br = await barrer();
    ok((await fila(id)).intentos === 1 && llamadas.get(f.re) === 1, `el barrido tampoco toma el reclamo vivo (${br.err || br.n})`);
    soltar();
    const w1 = await p1, r = await refund(f.re);
    ok(w1.st === 200 && !w1.j.repetido && r.st === 'failed' && r.k.split('~fallida-').length === 2 && (await fila(id)).hecho, `la primera lo aplica, una vez (${w1.st}, ${r.st})`);
    ok((await webhook(ev)).j.repetido === true && llamadas.get(f.re) === 1, 'el reintento de la segunda: «repetido»');
    // Las dos lanzadas juntas (sin freno, con aplicar lento): una 200, la otra 409; aplicar una vez.
    const g = await devolucionHecha(), id2 = `evt_fake_w9t2b_${RUN}`, ev2 = evFallida(id2, g.re, 2000);
    gancho = async (re) => { if (re === g.re) await dormir(400); };
    const [a, c] = await Promise.all([webhook(ev2), webhook(ev2)]);
    const sts = [a.st, c.st].sort().join(',');
    ok(sts === '200,409' && llamadas.get(g.re) === 1 && (await refund(g.re)).k.split('~fallida-').length === 2, `lanzadas juntas: ${sts}, aplicar ${llamadas.get(g.re)} vez`);
    gancho = null;
  }

  console.log('3 · El barrido aplica lo que quedó sin aplicar');
  {
    // (a) Falló y Stripe todavía no reintenta (o ya no): a los ESPERA_MIN minutos lo aplica el barrido.
    const f = await devolucionHecha(), id = `evt_fake_w9t3a_${RUN}`;
    gancho = async (re) => { if (re === f.re && llamadas.get(re) === 1) throw new Error('falló una vez'); };
    ok((await webhook(evFallida(id, f.re, 2000))).st === 500, 'una entrega que falla (500)');
    const b0 = await barrer();
    ok(!(await fila(id)).hecho && llamadas.get(f.re) === 1, `recién llegado: el barrido no lo toma (es de Stripe) (${b0.err || b0.n})`);
    await envejecer(id, { orden: 1 });
    const b1 = await barrer();
    ok((await fila(id)).hecho && (await refund(f.re)).st === 'failed' && llamadas.get(f.re) === 2, `a los ${EV.ESPERA_MIN} minutos, el barrido lo aplica (${b1.err || `${b1.n} aplicados`})`);
    // (b) El proceso murió entre anotarlo y aplicarlo (o en medio): sin error, con su reclamo de hace más de RECLAMO_MIN minutos.
    const g = await devolucionHecha(), id2 = `evt_fake_w9t3b_${RUN}`, ev2 = evFallida(id2, g.re, 2000);
    await db.query(`insert into stripe_events (id, type, account, payload, claimed_at, attempts) values ($1, $2, null, $3::jsonb, now(), 1)`, [id2, ev2.type, JSON.stringify(ev2)]);
    await envejecer(id2, { orden: 2, reclamoMin: 1 });
    await barrer();
    ok(!(await fila(id2)).hecho && !llamadas.get(g.re), 'un reclamo de hace 1 minuto (otro lo está aplicando): el barrido no lo toca');
    ok((await webhook(ev2)).st === 409, 'y la entrega de Stripe mientras tanto: 409, no 200');
    await envejecer(id2, { orden: 2, reclamoMin: EV.RECLAMO_MIN + 1 });
    await barrer();
    const e2 = await fila(id2);
    ok(e2.hecho && e2.intentos === 2 && (await refund(g.re)).st === 'failed' && llamadas.get(g.re) === 1, `el de un proceso que murió (reclamo de ${EV.RECLAMO_MIN + 1} minutos): el barrido lo aplica (${JSON.stringify(e2)})`);
    gancho = null;
  }

  console.log('4 · El tope de intentos: la alerta al equipo de dinero, una; ya no deja la tarea roja; la espera crece; se cierra sola al aplicarse');
  {
    const f = await devolucionHecha(), id = `evt_fake_w9t4_${RUN}`, h = await devolucionHecha(), idN = `evt_fake_w9t4n_${RUN}`;
    gancho = async (re) => { if (re === f.re || re === h.re) throw new Error('falla siempre (de mentira)'); };
    ok((await webhook(evFallida(id, f.re, 2000))).st === 500, 'la entrega falla');
    await db.query(`update stripe_events set attempts = $2 where id = $1`, [id, EV.TOPE_INTENTOS - 2]);
    await envejecer(id, { orden: 3 });
    const b1 = await barrer();
    ok((await fila(id)).intentos === EV.TOPE_INTENTOS - 1 && await alertasDe('webhook_stuck', id) === 0 && b1.err.includes(`evento ${id}`),
      `antes del tope: sin alerta; la tarea sale fallida diciendo cuál («${b1.err.slice(0, 90)}»)`);
    // Al tope, junto con un fallo nuevo (otro evento): la alerta del primero; la tarea dice solo el nuevo.
    ok((await webhook(evFallida(idN, h.re, 2000))).st === 500, 'otro evento que falla (nuevo)');
    await envejecer(id, { orden: 3 }); await envejecer(idN, { orden: 4 });
    const b2 = await barrer();
    ok(await alertasDe('webhook_stuck', id) === 1 && (await fila(id)).intentos === EV.TOPE_INTENTOS && !b2.err.includes(`evento ${id}`) && b2.err.includes(`evento ${idN}`),
      `al llegar a ${EV.TOPE_INTENTOS} intentos, UNA alerta webhook_stuck y ese evento ya no deja la tarea roja; el fallo nuevo sí («${b2.err.slice(0, 120)}»)`);
    // M5 · La espera crece: recién intentados, el barrido no los vuelve a tomar; un minuto antes de su espera, tampoco; pasada, sí.
    const b3 = await barrer();
    ok(!b3.err && (await fila(id)).intentos === EV.TOPE_INTENTOS && (await fila(idN)).intentos === 2, `recién intentados: el barrido espera (${b3.err || b3.n})`);
    await intentoHace(id, espera(EV.TOPE_INTENTOS) - 1); await intentoHace(idN, espera(2) - 1);
    await barrer();
    ok((await fila(id)).intentos === EV.TOPE_INTENTOS && (await fila(idN)).intentos === 2, `un minuto antes de su espera (${espera(2)} y ${espera(EV.TOPE_INTENTOS)} min), tampoco`);
    await intentoHace(id, espera(EV.TOPE_INTENTOS) + 1); await intentoHace(idN, espera(2) + 1);
    const b3b = await barrer();
    ok((await fila(id)).intentos === EV.TOPE_INTENTOS + 1 && (await fila(idN)).intentos === 3 && await alertasDe('webhook_stuck', id) === 1 && !b3b.err.includes(`evento ${id}`),
      `pasada su espera, los vuelve a intentar (la alerta sigue siendo una; la tarea no se pone roja por el ya alertado)`);
    const det = (await q1(`select detail->>'es' as es, detail->>'en' as en from money_alerts where kind = 'webhook_stuck' and subject_id = $1`, [id])) ?? {};
    ok((det.es ?? '').includes(id) && /falla siempre/.test(det.es ?? '') && (det.en ?? '').includes('could not be applied'), `dice qué evento y el último error, ES/EN («${(det.es ?? '').slice(0, 80)}…»)`);
    gancho = null;
    await envejecer(id, { orden: 3 }); await envejecer(idN, { orden: 4 });
    const b4 = await barrer();
    ok((await fila(id)).hecho && (await fila(idN)).hecho && !b4.err && (await refund(f.re)).st === 'failed' && await ultNota('webhook_stuck', id) === 'resuelta_sola', `cuando por fin se aplica, la alerta se cierra sola (${await ultNota('webhook_stuck', id)})`);
    // Si ese cierre se corta (el evento ya aplicado y la alerta abierta), el barrido de las alertas la cierra.
    const id2 = `evt_fake_w9t4b_${RUN}`;
    await db.query(`insert into stripe_events (id, type, payload, processed_at, attempts) values ($1, 'charge.refund.updated', '{}'::jsonb, now(), 9)`, [id2]);
    await alertas.alertar('webhook_stuck', id2, { monto: 0, detalle: { es: 'prueba', en: 'test' } });
    let cerro = '';
    try { await alertas.cerrarAlertasResueltas(); } catch (e) { cerro = String(e.message ?? e); }
    ok(await ultNota('webhook_stuck', id2) === 'resuelta_sola', `el barrido de las alertas cierra la de un evento ya aplicado (${await ultNota('webhook_stuck', id2)}${cerro ? `; ${cerro.slice(0, 80)}` : ''})`);
  }

  console.log('5 · La alerta de la devolución fallida que no se pudo anotar: el reintento la abre');
  {
    const f = await devolucionHecha(), id = `evt_fake_w9t5_${RUN}`, ev = evFallida(id, f.re, 2000);
    const rid = (await q1(`select id::text from refunds where stripe_refund_id = $1`, [f.re])).id;
    const real = alertas.alertar;
    let veces = 0;
    alertas.alertar = async (kind, sujeto, x) => { if (kind === 'refund_failed' && sujeto === rid && ++veces === 1) throw new Error('la alerta no se anotó (de mentira)'); return real(kind, sujeto, x); };
    const w1 = await webhook(ev);
    ok(w1.st === 500 && (await refund(f.re)).st === 'failed' && await alertasDe('refund_failed', rid) === 0 && !(await fila(id)).hecho,
      `la devolución quedó fallida pero su alerta no se anotó: la entrega falla (500), no queda «aplicada» (antes: 200 y nadie se enteraba)`);
    const w2 = await webhook(ev);
    ok(w2.st === 200 && !w2.j.repetido && await alertasDe('refund_failed', rid) === 1 && (await refund(f.re)).k.split('~fallida-').length === 2 && (await pagoDe(f.p)) === 0,
      'el reintento la encuentra ya fallida («ya»): abre la alerta, sin volver a restar');
    ok((await webhook({ ...ev, id: `${id}_otro` })).st === 200 && await alertasDe('refund_failed', rid) === 1, 'otro evento de la misma devolución: sigue siendo UNA alerta');
    alertas.alertar = real;
  }

  console.log('6 · (M3) Soltar y marcar, solo con el reclamo propio');
  {
    const reclamo = async (id) => q1(`select claimed_at::text as t, error, processed_at is not null as hecho from stripe_events where id = $1`, [id]);
    const esperarLlamadas = async (re, n) => { for (let i = 0; i < 150 && (llamadas.get(re) ?? 0) < n; i++) await dormir(20); };
    for (const tarde of ['falla', 'aplica']) {
      const f = await devolucionHecha(), id = `evt_fake_w9t6${tarde[0]}_${RUN}`, ev = evFallida(id, f.re, 2000);
      let s1, s2; const f1 = new Promise((r) => { s1 = r; }), f2 = new Promise((r) => { s2 = r; });
      gancho = async (re) => {
        if (re !== f.re) return;
        const n = llamadas.get(re);
        if (n === 1) { await f1; if (tarde === 'falla') throw new Error('el primero falla tarde (de mentira)'); }
        if (n === 2) await f2;
      };
      const p1 = webhook(ev);
      await esperarLlamadas(f.re, 1);
      // El primero sigue vivo, pero su reclamo ya pasó de RECLAMO_MIN: la entrega de Stripe lo toma.
      await db.query(`update stripe_events set claimed_at = now() - make_interval(mins => $2::int) where id = $1`, [id, EV.RECLAMO_MIN + 1]);
      const p2 = webhook(ev);
      await esperarLlamadas(f.re, 2);
      const t2 = (await reclamo(id)).t;
      s1();
      const w1 = await p1, e1 = await reclamo(id);
      ok(llamadas.get(f.re) === 2 && e1.t === t2 && e1.error === null && !e1.hecho && (tarde === 'falla' ? w1.st === 500 : w1.st === 200),
        `el primero (con el reclamo vencido) ${tarde} tarde: no suelta ni marca el reclamo del segundo (${w1.st}, ${JSON.stringify(e1)})`);
      s2();
      const w2 = await p2, r = await refund(f.re);
      ok(w2.st === 200 && (await fila(id)).hecho && !(await fila(id)).reclamado && r.st === 'failed' && r.k.split('~fallida-').length === 2,
        `el segundo lo aplica y lo marca; la devolución, fallida una vez (${w2.st}, ${r.st})`);
      gancho = null;
    }
  }

  console.log('7 · La disputa: su aviso se reintenta (M4); un evento viejo no pisa el estado más nuevo (M1)');
  {
    const T = Math.floor(Date.now() / 1000);
    const disp = (d, pi, st, creado, id, type = 'charge.dispute.updated') => ({ id, type, created: creado, data: { object: { id: d, object: 'dispute', payment_intent: pi, amount: 2000,
      reason: 'fraudulent', status: st, evidence_details: { due_by: T + 7 * 86400 } } } });
    const disputa = async (d) => q1(`select status, id::text from disputes where stripe_dispute_id = $1`, [d]);
    const evRow = async (id) => q1(`select processed_at is not null as hecho, error from stripe_events where id = $1`, [id]);
    // (a) M4 · El aviso al negocio no quedó: la entrega falla; el reintento lo manda con su llave (una por disputa: el aviso de verdad no se repite).
    const f = await devolucionHecha(), d1 = `dp_fake_w9t_${RUN}_1`, ea = disp(d1, f.pi, 'needs_response', T, `evt_fake_w9t7a_${RUN}`, 'charge.dispute.created');
    avisosDisputa.length = 0; avisoFalla = 1;
    const w1 = await webhook(ea);
    ok(w1.st === 500 && (await disputa(d1))?.status === 'needs_response' && !(await evRow(ea.id)).hecho && /aviso de la disputa/.test((await evRow(ea.id)).error ?? ''),
      `el aviso al negocio no quedó: la entrega falla (500) y no queda aplicada; la disputa ya está en el libro (${w1.st})`);
    const w2 = await webhook(ea), da = await disputa(d1);
    ok(w2.st === 200 && (await evRow(ea.id)).hecho && avisosDisputa.length === 2 && avisosDisputa.every((k) => k === `disputa-${da.id}`),
      `el reintento manda el aviso, con su llave (${JSON.stringify(avisosDisputa)})`);
    // (b) M1 · E1 (necesita respuesta) falla; E2 (en revisión, creado después) se aplica; el reintento de E1 no la vuelve atrás.
    const g = await devolucionHecha(), d2 = `dp_fake_w9t_${RUN}_2`;
    const E1 = disp(d2, g.pi, 'needs_response', T, `evt_fake_w9t7b1_${RUN}`, 'charge.dispute.created'), E2 = disp(d2, g.pi, 'under_review', T + 60, `evt_fake_w9t7b2_${RUN}`);
    avisoFalla = 1;
    ok((await webhook(E1)).st === 500, 'E1 (necesita respuesta) falla');
    ok((await webhook(E2)).st === 200 && (await disputa(d2)).status === 'under_review', 'E2 (en revisión, creado después) se aplica');
    const w3 = await webhook(E1), e1 = await evRow(E1.id);
    ok(w3.st === 200 && (await disputa(d2)).status === 'under_review' && e1.hecho && /^superado/.test(e1.error ?? ''),
      `el reintento de E1: procesado como «superado», la disputa sigue en revisión (antes: volvía a «necesita respuesta») (${(await disputa(d2)).status}, ${e1.error})`);
    const E0 = disp(d2, g.pi, 'needs_response', T - 60, `evt_fake_w9t7b0_${RUN}`);
    ok((await webhook(E0)).st === 200 && (await disputa(d2)).status === 'under_review' && /^superado/.test((await evRow(E0.id)).error ?? ''), 'uno más viejo que llega por primera vez (fuera de orden): tampoco la pisa');
    // (c) Lanzados a la vez (el nuevo y el viejo): queda el estado del nuevo.
    const h = await devolucionHecha(), d3 = `dp_fake_w9t_${RUN}_3`;
    const V = disp(d3, h.pi, 'needs_response', T, `evt_fake_w9t7c1_${RUN}`, 'charge.dispute.created'), N = disp(d3, h.pi, 'under_review', T + 60, `evt_fake_w9t7c2_${RUN}`);
    const [a, c] = await Promise.all([webhook(N), webhook(V)]);
    ok(a.st === 200 && c.st === 200 && (await disputa(d3)).status === 'under_review' && (await evRow(V.id)).hecho && (await evRow(N.id)).hecho,
      `a la vez: los dos procesados y queda el del nuevo (${a.st}, ${c.st}, ${(await disputa(d3)).status})`);
  }

  console.log('8 · (M2) Un evento apartado (de antes del corte) no entra en el barrido');
  {
    const id = `evt_fake_w9t8_${RUN}`;
    await db.query(`insert into stripe_events (id, type, payload, parked_at) values ($1, 'charge.refund.updated', '{"data":{"object":{}}}'::jsonb, now())`, [id]);
    await envejecer(id, { orden: 5 });
    const b = await barrer(), e = await fila(id);
    ok(!e.hecho && e.intentos === 0 && !b.err, `el barrido no lo toma: queda para revisarlo a mano con su alerta (${JSON.stringify(e)})`);
    await db.query(`update stripe_events set processed_at = now(), error = 'prueba: revisado a mano' where id = $1`, [id]);
    // m6 · Uno apartado con su alerta que Stripe vuelve a entregar y se aplica (0 intentos: queda en 1): la alerta se cierra en el acto.
    const id2 = `evt_fake_w9t8b_${RUN}`, ev2 = { id: id2, type: 'charge.refund.updated', data: { object: { id: `re_fake_w9t8b_${RUN}`, object: 'refund', status: 'succeeded' } } };
    await db.query(`insert into stripe_events (id, type, payload, parked_at) values ($1, $2, $3::jsonb, now())`, [id2, ev2.type, JSON.stringify(ev2)]);
    await alertas.alertar('webhook_stuck', id2, { monto: 0, detalle: { es: 'prueba (apartado)', en: 'test (parked)' } });
    const w = await webhook(ev2);
    ok(w.st === 200 && (await fila(id2)).hecho && await ultNota('webhook_stuck', id2) === 'resuelta_sola', `el apartado que Stripe entrega se aplica y su alerta se cierra en el acto (${await ultNota('webhook_stuck', id2)})`);
  }

  console.log('9 · Tercera revisión: el pool con muchos a la vez (B1), el cierre antes que la disputa (m1), el mismo created (m3), la plantilla que falta (m5)');
  {
    const T = Math.floor(Date.now() / 1000);
    const disp = (d, pi, st, creado, id, type = 'charge.dispute.updated') => ({ id, type, created: creado, data: { object: { id: d, object: 'dispute', payment_intent: pi, amount: 2000,
      reason: 'fraudulent', status: st, evidence_details: { due_by: T + 7 * 86400 } } } });
    const disputa = async (d) => q1(`select status, id::text from disputes where stripe_dispute_id = $1`, [d]);
    const evRow = async (id) => q1(`select processed_at is not null as hecho, error from stripe_events where id = $1`, [id]);
    // B1 · 12 eventos de estado a la vez (cada uno con su objeto: la tanda de account.updated, los payout.* del martes) y, mientras, el pool responde.
    const cuentas = Array.from({ length: 12 }, (_, i) => ({ id: `evt_fake_w9t9p${i}_${RUN}`, type: 'account.updated', created: T, data: { object: { id: `acct_fake_w9t_${RUN}_${i}`, object: 'account',
      charges_enabled: true, payouts_enabled: true, requirements: { currently_due: [] } } } }));
    const t0 = Date.now();
    const [res, ping] = await Promise.all([Promise.all(cuentas.map((e) => webhook(e))), (async () => { await dormir(30); const s = Date.now(); await db.query('select 1'); return Date.now() - s; })()]);
    const sts = res.map((r) => r.st), hechos = await n1(`select count(*)::int as n from stripe_events where id like $1 and processed_at is not null`, [`evt_fake_w9t9p%_${RUN}`]);
    ok(sts.every((s) => s === 200) && hechos === 12 && ping < 2500, `12 a la vez: todos 200 (${[...new Set(sts)].join(',')}), los 12 procesados (${hechos}; sin fila: «sin aplicar», n1) y el pool respondió en ${ping} ms (${Date.now() - t0} ms en total)`);
    // m1 · El cierre llega antes que la disputa: falla (no queda procesado sin hacer nada) y, después del created, se aplica.
    const f = await devolucionHecha(), d1 = `dp_fake_w9t_${RUN}_9a`;
    const C = disp(d1, f.pi, 'won', T + 60, `evt_fake_w9t9c_${RUN}`, 'charge.dispute.closed'), A = disp(d1, f.pi, 'needs_response', T, `evt_fake_w9t9a_${RUN}`, 'charge.dispute.created');
    const w1 = await webhook(C);
    ok(w1.st === 500 && !(await evRow(C.id)).hecho && /todavía no está en el libro/.test((await evRow(C.id)).error ?? '') && !(await disputa(d1)),
      `el cierre antes que la disputa: 500, sin procesar (antes: procesado sin hacer nada y «superaba» al created) (${w1.st})`);
    const w2 = await webhook(A), w3 = await webhook(C);
    ok(w2.st === 200 && w3.st === 200 && (await disputa(d1)).status === 'won' && (await evRow(A.id)).error === null && (await evRow(C.id)).hecho,
      `después del created, el reintento del cierre la cierra (${(await disputa(d1))?.status})`);
    // m3 · Dos eventos del mismo objeto con el mismo created: se aplican los dos, en el orden en que llegan.
    const g = await devolucionHecha(), d2 = `dp_fake_w9t_${RUN}_9b`;
    const X = disp(d2, g.pi, 'needs_response', T, `evt_fake_w9t9x_${RUN}`, 'charge.dispute.created'), Y = disp(d2, g.pi, 'under_review', T, `evt_fake_w9t9y_${RUN}`);
    const s1 = (await webhook(X)).st, e1 = (await disputa(d2)).status, s2 = (await webhook(Y)).st;
    ok(s1 === 200 && s2 === 200 && e1 === 'needs_response' && (await disputa(d2)).status === 'under_review' && (await evRow(X.id)).error === null && (await evRow(Y.id)).error === null,
      `el mismo created: los dos se aplican, en orden (${e1} → ${(await disputa(d2)).status}; ninguno «superado»)`);
    // m5 · El aviso de la disputa no quedó porque falta su plantilla (reintentar no lo arregla): UNA alerta notice_stuck y el evento queda aplicado.
    const h = await devolucionHecha(), d3 = `dp_fake_w9t_${RUN}_9c`, Z = disp(d3, h.pi, 'needs_response', T, `evt_fake_w9t9z_${RUN}`, 'charge.dispute.created');
    faltan.add('biz_dispute'); avisoFalla = 1;
    const w4 = await webhook(Z);
    faltan.delete('biz_dispute'); avisoFalla = 0;
    ok(w4.st === 200 && (await evRow(Z.id)).hecho && await alertasDe('notice_stuck', `disputa:${(await disputa(d3)).id}`) === 1 && await alertasDe('notice_stuck', `webhook:${Z.id}`) === 0 && (await disputa(d3)).status === 'needs_response',
      `falta la plantilla: el evento queda aplicado (${w4.st}) con UNA alerta notice_stuck (antes: fallaba para siempre)`);
    // m2 · Un evento con miles de intentos: el barrido no desborda (power acotado) y lo intenta.
    const idm = `evt_fake_w9t9m_${RUN}`, evm = { id: idm, type: 'charge.refund.updated', data: { object: { id: `re_fake_w9t9m_${RUN}`, object: 'refund', status: 'succeeded' } } };
    await db.query(`insert into stripe_events (id, type, payload, attempts, tried_at) values ($1, $2, $3::jsonb, 2000, now() - interval '7 hours')`, [idm, evm.type, JSON.stringify(evm)]);
    await db.query(`update stripe_events set received_at = timestamptz '2001-01-01' where id = $1`, [idm]);
    const bm = await barrer();
    ok(!/out of range|overflow/i.test(bm.err) && (await fila(idm)).hecho, `2000 intentos: el barrido no desborda y lo aplica (${bm.err || `${bm.n} aplicados`})`);
  }

  console.log('10 · El recibo de Pro con la misma llave no sale dos veces');
  {
    const CI = cargar('apps/web/lib/correo/index.ts', { '../cifrado': { cifrar: () => null, descifrar: () => null }, '../db': D, '../entorno': { ENTORNO: 'pruebas', secretoAuth: () => 'x' }, './ses': { enviarSES: async () => ({ ok: true }), sesListo: () => false },
      './plantillas': { marco: () => ({ html: '<p>recibo</p>', text: 'recibo' }) } });
    const RC = cargar('apps/web/lib/correo/recibos.ts', { '../db': D, '../pedir': {}, './index': CI, './plantillas': { marco: () => ({ html: '<p>recibo</p>', text: 'recibo' }) }, '@/lib/zona': cargar('apps/web/lib/zona.ts', { './periodo-pro': cargar('apps/web/lib/periodo-pro.ts') }) });
    await db.query(`update users set email = $2, email_verified = true where id = $1`, [u, `w9t-${RUN}@example.com`]);
    const idem = `w9t-pro-${RUN}`;
    await RC.reciboPro(b, u, 3000, new Date(Date.now() + 30 * 86400000).toISOString(), 'VISA ·· 4242', idem);
    await RC.reciboPro(b, u, 3000, new Date(Date.now() + 30 * 86400000).toISOString(), 'VISA ·· 4242', idem);
    ok(await n1(`select count(*)::int as n from email_outbox where idem_key = $1`, [`rcpt-${idem}`]) === 1, 'reciboPro dos veces con la misma llave: un solo correo (email_outbox.idem_key)');
  }

  console.log('11 · Menores de la tercera revisión: lo que no escribe no supera (n1), el aviso del resultado se reintenta (n2), aplicar sin candado (n3), muchos del mismo objeto (n4)');
  {
    const T = Math.floor(Date.now() / 1000);
    const disp = (d, pi, st, creado, id, type = 'charge.dispute.updated') => ({ id, type, created: creado, data: { object: { id: d, object: 'dispute', payment_intent: pi, amount: 2000,
      reason: 'fraudulent', status: st, evidence_details: { due_by: T + 7 * 86400 } } } });
    const disputa = async (d) => q1(`select status, id::text from disputes where stripe_dispute_id = $1`, [d]);
    const evRow = async (id) => q1(`select processed_at is not null as hecho, applied_at is not null as aplicado, error from stripe_events where id = $1`, [id]);
    // (n1a) El cierre con un estado desconocido de una disputa que SÍ está: procesado «sin aplicar», sin applied_at; un updated más viejo que llega después
    // se aplica (antes: el cierre marcaba applied_at y lo dejaba «superado»).
    const f = await devolucionHecha(), d1 = `dp_fake_w9t_${RUN}_11a`;
    const s0 = (await webhook(disp(d1, f.pi, 'needs_response', T, `evt_fake_w9t11a0_${RUN}`, 'charge.dispute.created'))).st;
    const C = disp(d1, f.pi, 'algo_que_no_conocemos', T + 120, `evt_fake_w9t11a1_${RUN}`, 'charge.dispute.closed'), wc = await webhook(C), rc = await evRow(C.id);
    ok(s0 === 200 && wc.st === 200 && rc.hecho && !rc.aplicado && /^sin aplicar: estado desconocido/.test(rc.error ?? '') && (await disputa(d1)).status === 'needs_response',
      `(n1) el cierre con un estado desconocido: procesado «sin aplicar», sin applied_at (${wc.st}, ${rc.error})`);
    const U = disp(d1, f.pi, 'under_review', T + 60, `evt_fake_w9t11a2_${RUN}`), wu = await webhook(U), ru = await evRow(U.id);
    ok(wu.st === 200 && ru.aplicado && ru.error === null && (await disputa(d1)).status === 'under_review',
      `(n1) un updated más viejo que ese cierre se aplica: el que no escribió no lo supera (${(await disputa(d1)).status}, ${ru.error})`);
    // (n1b) El cierre con un estado desconocido de una disputa que NO está: 500 (la existencia se mira antes que el estado) y, con la disputa, se procesa.
    const f2 = await devolucionHecha(), d2 = `dp_fake_w9t_${RUN}_11b`, C2 = disp(d2, f2.pi, 'algo_que_no_conocemos', T + 60, `evt_fake_w9t11b1_${RUN}`, 'charge.dispute.closed');
    const wb = await webhook(C2), rb = await evRow(C2.id);
    ok(wb.st === 500 && !rb.hecho && /todavía no está en el libro/.test(rb.error ?? ''), `(n1) el cierre desconocido de una disputa que no está: 500, sin procesar (antes: null y «aplicado») (${wb.st})`);
    const wb2 = await webhook(disp(d2, f2.pi, 'needs_response', T, `evt_fake_w9t11b0_${RUN}`, 'charge.dispute.created')), wb3 = await webhook(C2), rb3 = await evRow(C2.id);
    ok(wb2.st === 200 && wb3.st === 200 && rb3.hecho && !rb3.aplicado && (await disputa(d2)).status === 'needs_response', `(n1) con la disputa en el libro, el reintento queda «sin aplicar» (${wb3.st}, ${rb3.error})`);
    // (n1c) account.updated de una cuenta sin fila (la cuenta se crea en Stripe antes que su fila): procesado «sin aplicar», sin reintentar; con la fila,
    // uno más viejo se aplica (no quedó «superado» por el que no escribió nada).
    const acct = `acct_fake_w9t11_${RUN}`, cuenta = (id, creado, cargos, pagos, due) => ({ id, type: 'account.updated', created: creado, data: { object: { id: acct, object: 'account',
      charges_enabled: cargos, payouts_enabled: pagos, requirements: { currently_due: due } } } });
    const A1 = cuenta(`evt_fake_w9t11c1_${RUN}`, T + 60, true, true, []), wa1 = await webhook(A1), ra1 = await evRow(A1.id);
    ok(wa1.st === 200 && ra1.hecho && !ra1.aplicado && /^sin aplicar: la cuenta no está en el libro/.test(ra1.error ?? ''), `(n1) la cuenta sin fila: 200, procesado «sin aplicar» y sin reintentar (${wa1.st}, ${ra1.error})`);
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, simulated) values ($1, $2, false)`, [b, acct]);
    const A0 = cuenta(`evt_fake_w9t11c0_${RUN}`, T, true, false, ['external_account']), wa0 = await webhook(A0), ra0 = await evRow(A0.id);
    const sa = await q1(`select status, charges_enabled as c from stripe_accounts where stripe_account_id = $1`, [acct]);
    ok(wa0.st === 200 && ra0.aplicado && ra0.error === null && sa.status === 'restricted' && sa.c === true, `(n1) con la fila, uno más viejo se aplica (${sa.status}; ${ra0.error})`);
    // (n2a) El aviso del resultado no quedó (como si el proceso muriera entre el commit y el aviso): la entrega falla con la disputa ya ganada; el reintento
    // (que la encuentra ya cerrada) lo vuelve a pedir con su llave.
    const g = await devolucionHecha(), d3 = `dp_fake_w9t_${RUN}_11d`;
    await webhook(disp(d3, g.pi, 'under_review', T, `evt_fake_w9t11d0_${RUN}`, 'charge.dispute.created'));
    avisosCierre.length = 0; cierreFalla = 1;
    const W = disp(d3, g.pi, 'won', T + 60, `evt_fake_w9t11d1_${RUN}`, 'charge.dispute.closed'), ww1 = await webhook(W), rw1 = await evRow(W.id);
    ok(ww1.st === 500 && !rw1.hecho && (await disputa(d3)).status === 'won' && /aviso del resultado de la disputa/.test(rw1.error ?? ''),
      `(n2) el aviso del resultado no quedó: la entrega falla (500) con la disputa ya ganada (antes: .catch y 200, el dueño no se enteraba) (${ww1.st})`);
    const ww2 = await webhook(W), id3 = (await disputa(d3)).id;
    const filasFin = await avisosFin(g.p);
    ok(ww2.st === 200 && (await evRow(W.id)).hecho && avisosCierre.length === 2 && avisosCierre.every((k) => k === `disputa-fin-${id3}`) && filasFin === 1,
      `(n2, m4) el reintento (la disputa ya cerrada) vuelve a pedir el aviso REAL con su llave: una sola fila para la dueña (${JSON.stringify(avisosCierre)}, ${filasFin} fila)`);
    // (n2b) El cierre falla su aviso y, antes del reintento, llega un evento más nuevo de la disputa: el reintento queda «superado» y pide el aviso igual.
    const h = await devolucionHecha(), d4 = `dp_fake_w9t_${RUN}_11e`;
    await webhook(disp(d4, h.pi, 'under_review', T, `evt_fake_w9t11e0_${RUN}`, 'charge.dispute.created'));
    avisosCierre.length = 0; cierreFalla = 1;
    const W2 = disp(d4, h.pi, 'lost', T + 60, `evt_fake_w9t11e1_${RUN}`, 'charge.dispute.closed');
    const we1 = (await webhook(W2)).st, we2 = (await webhook(disp(d4, h.pi, 'lost', T + 120, `evt_fake_w9t11e2_${RUN}`))).st, we3 = (await webhook(W2)).st, re3 = await evRow(W2.id), id4 = (await disputa(d4)).id;
    ok(we1 === 500 && we2 === 200 && we3 === 200 && re3.hecho && /^superado/.test(re3.error ?? '') && (await disputa(d4)).status === 'lost' && avisosCierre.length === 2 && avisosCierre.every((k) => k === `disputa-fin-${id4}`),
      `(n2) el cierre «superado» también vuelve a pedir su aviso, con su llave (${we1}, ${we2}, ${we3}; ${JSON.stringify(avisosCierre)})`);
    // (n3) aplicar() con un evento de estado: lanza y no escribe (iba sin candado ni «superado»).
    let lanzo = '';
    try { await EV.aplicar(disp(d3, g.pi, 'needs_response', T - 600, `evt_fake_w9t11f_${RUN}`)); } catch (e) { lanzo = String(e.message ?? e); }
    ok(/aplicar no corre charge\.dispute\.updated/.test(lanzo) && (await disputa(d3)).status === 'won', `(n3) aplicar() con un evento de estado lanza y no escribe (${lanzo.slice(0, 70)})`);
    // (n4) 8 eventos del MISMO objeto a la vez, con created crecientes y lanzados en desorden: todos 200, procesados, el más nuevo aplicado y el estado
    // final es el suyo (en revisión; los demás dicen «necesita respuesta»: si uno viejo se aplicara después, la vuelve atrás).
    const k = await devolucionHecha(), d5 = `dp_fake_w9t_${RUN}_11g`;
    const s5 = (await webhook(disp(d5, k.pi, 'needs_response', T, `evt_fake_w9t11g0_${RUN}`, 'charge.dispute.created'))).st;
    const M = Array.from({ length: 8 }, (_, i) => disp(d5, k.pi, i === 7 ? 'under_review' : 'needs_response', T + 1 + i, `evt_fake_w9t11g${i + 1}_${RUN}`));
    const orden = [3, 7, 0, 5, 1, 6, 2, 4].map((i) => M[i]);
    const r5 = await Promise.all(orden.map((e) => webhook(e))), st5 = r5.map((x) => x.st), filas = await Promise.all(M.map((e) => evRow(e.id)));
    const sup = filas.filter((x) => /^superado/.test(x.error ?? '')).length, apl = filas.filter((x) => x.aplicado && x.error === null).length;
    // m4 · Y ninguno más viejo se aplicó DESPUÉS que el más nuevo (applied_at es clock_timestamp con el objeto tomado: el orden real): la propiedad, no la suerte.
    const tarde = await n1(`select count(*)::int as n from stripe_events e, stripe_events z where z.id = $1 and e.id = any($2::text[]) and e.id <> z.id and e.applied_at > z.applied_at`,
      [M[7].id, M.map((e) => e.id)]);
    const enOrden = await n1(`select count(*)::int as n from (select stripe_created, lag(stripe_created) over (order by applied_at) as prev from stripe_events where id = any($1::text[]) and applied_at is not null) x where prev >= stripe_created`, [M.map((e) => e.id)]);
    ok(s5 === 200 && st5.every((x) => x === 200) && filas.every((x) => x.hecho) && filas[7].aplicado && filas[7].error === null && sup + apl === 8 && tarde === 0 && enOrden === 0 && (await disputa(d5)).status === 'under_review',
      `(n4) 8 del mismo objeto a la vez: todos 200 (${[...new Set(st5)].join(',')}), ${apl} aplicados (en el orden de su created: ${enOrden} fuera) y ${sup} «superados», ninguno aplicado después del más nuevo (${tarde}), queda su estado (${(await disputa(d5)).status})`);
  }

  console.log('12 · Revisión de c4a281c: el updated final antes del closed (m1), una alerta por disputa (m2), el «sin aplicar» con su alerta (m3)');
  {
    const T = Math.floor(Date.now() / 1000);
    const disp = (d, pi, st, creado, id, type = 'charge.dispute.updated') => ({ id, type, created: creado, data: { object: { id: d, object: 'dispute', payment_intent: pi, amount: 2000,
      reason: 'fraudulent', status: st, evidence_details: { due_by: T + 7 * 86400 } } } });
    const evRow = async (id) => q1(`select processed_at is not null as hecho, applied_at is not null as aplicado, error from stripe_events where id = $1`, [id]);
    // El libro de una disputa: su estado, closed_at, el failure_code del cobro, su caso abierto y las auditorías del cierre.
    const libro = async (d) => q1(`select d.status as st, d.closed_at is not null as cerrada, d.closed_at::text as cuando, p.failure_code as fc,
        (select count(*)::int from queue_items q where q.queue = 'disputa' and q.subject_id = d.id::text and q.status = 'open') as abierto,
        (select count(*)::int from audit_entries a where a.action = 'disputa.cerrada_banco' and a.target_id = d.id::text) as audit, d.id::text as id
      from disputes d left join payments p on p.id = d.payment_id where d.stripe_dispute_id = $1`, [d]);
    // (m1a) created → updated «ganada» (antes que el closed): los efectos del cierre quedan con el updated.
    const f = await devolucionHecha(), d1 = `dp_fake_w9t_${RUN}_12a`;
    const a0 = (await webhook(disp(d1, f.pi, 'needs_response', T, `evt_fake_w9t12a0_${RUN}`, 'charge.dispute.created'))).st;
    const a1 = (await webhook(disp(d1, f.pi, 'won', T + 120, `evt_fake_w9t12a1_${RUN}`))).st, L1 = await libro(d1);
    ok(a0 === 200 && a1 === 200 && L1.st === 'won' && L1.cerrada && L1.fc === 'dispute_won' && L1.abierto === 0 && L1.audit === 1,
      `(m1) un updated «ganada» antes que el closed: cerrada, el cobro dispute_won, el caso cerrado y su auditoría (antes: ganada sin nada de eso) (${JSON.stringify(L1)})`);
    // El closed más viejo (queda «superado») y otro más nuevo («ya en ese estado»): nada se duplica ni cambia.
    const C1 = disp(d1, f.pi, 'won', T + 60, `evt_fake_w9t12a2_${RUN}`, 'charge.dispute.closed'), C2 = disp(d1, f.pi, 'won', T + 180, `evt_fake_w9t12a3_${RUN}`, 'charge.dispute.closed');
    const c1 = (await webhook(C1)).st, c2 = (await webhook(C2)).st, L2 = await libro(d1);
    ok(c1 === 200 && c2 === 200 && /^superado/.test((await evRow(C1.id)).error ?? '') && L2.st === 'won' && L2.cuando === L1.cuando && L2.fc === 'dispute_won' && L2.abierto === 0 && L2.audit === 1,
      `(m1) el closed después (superado y «ya ganada»): una sola auditoría, closed_at igual (${L2.audit}, ${L2.cuando === L1.cuando})`);
    // (m1b) Un closed «perdida» sobre la ganada: no la vuelve atrás ni duplica.
    const c3 = (await webhook(disp(d1, f.pi, 'lost', T + 240, `evt_fake_w9t12a4_${RUN}`, 'charge.dispute.closed'))).st, L3 = await libro(d1);
    ok(c3 === 200 && L3.st === 'won' && L3.fc === 'dispute_won' && L3.audit === 1 && L3.cuando === L1.cuando, `(m1) un closed «perdida» sobre una ganada: sigue ganada, sin otra auditoría (${JSON.stringify(L3)})`);
    // (m1c) Y sobre una devuelta (accepted): sigue devuelta.
    const g = await devolucionHecha(), d2 = `dp_fake_w9t_${RUN}_12b`;
    await webhook(disp(d2, g.pi, 'needs_response', T, `evt_fake_w9t12b0_${RUN}`, 'charge.dispute.created'));
    const b1 = (await webhook(disp(d2, g.pi, 'charge_refunded', T + 60, `evt_fake_w9t12b1_${RUN}`, 'charge.dispute.closed'))).st;
    const b2 = (await webhook(disp(d2, g.pi, 'lost', T + 120, `evt_fake_w9t12b2_${RUN}`, 'charge.dispute.closed'))).st, L4 = await libro(d2);
    ok(b1 === 200 && b2 === 200 && L4.st === 'accepted' && L4.cerrada && L4.fc === 'dispute' && L4.abierto === 0 && L4.audit === 1, `(m1) un closed «perdida» sobre una devuelta: sigue devuelta, una auditoría (${JSON.stringify(L4)})`);
    // (m2) Sin la plantilla del resultado: dos closed de la misma disputa cuyo aviso no queda → UNA alerta notice_stuck por disputa (no una por evento).
    const h = await devolucionHecha(), d3 = `dp_fake_w9t_${RUN}_12c`;
    await webhook(disp(d3, h.pi, 'under_review', T, `evt_fake_w9t12c0_${RUN}`, 'charge.dispute.created'));
    faltan.add('biz_dispute_end'); cierreFalla = 2;
    const X1 = disp(d3, h.pi, 'lost', T + 60, `evt_fake_w9t12c1_${RUN}`, 'charge.dispute.closed'), X2 = disp(d3, h.pi, 'lost', T + 60, `evt_fake_w9t12c2_${RUN}`, 'charge.dispute.closed');
    const x1 = (await webhook(X1)).st, x2 = (await webhook(X2)).st;
    faltan.delete('biz_dispute_end'); cierreFalla = 0;
    const id3 = (await libro(d3)).id;
    ok(x1 === 200 && x2 === 200 && await alertasDe('notice_stuck', `disputa-fin:${id3}`) === 1 && await alertasDe('notice_stuck', `webhook:${X1.id}`) === 0 && await alertasDe('notice_stuck', `webhook:${X2.id}`) === 0,
      `(m2) sin la plantilla del resultado: una alerta por disputa (${await alertasDe('notice_stuck', `disputa-fin:${id3}`)}), ninguna por evento`);
    // (m3) Un cierre que falló (la disputa no estaba) con su webhook_stuck abierta; cuando por fin se procesa trae un estado desconocido: «sin aplicar».
    // La alerta se cierra diciendo que NO se aplicó y el barrido no lo cuenta.
    const k = await devolucionHecha(), d4 = `dp_fake_w9t_${RUN}_12d`, Y = disp(d4, k.pi, 'algo_que_no_conocemos', T + 60, `evt_fake_w9t12d1_${RUN}`, 'charge.dispute.closed');
    const y1 = (await webhook(Y)).st;
    await alertas.alertar('webhook_stuck', Y.id, { monto: 0, detalle: { es: 'prueba m3', en: 'test m3' } });
    await webhook(disp(d4, k.pi, 'needs_response', T, `evt_fake_w9t12d0_${RUN}`, 'charge.dispute.created'));
    await envejecer(Y.id, { orden: 7 });
    const by = await barrer(), ry = await evRow(Y.id);
    const nota = (await q1(`select n.action, n.note from money_alert_notes n join money_alerts a on a.id = n.alert_id where a.kind = 'webhook_stuck' and a.subject_id = $1 order by n.at desc, n.id desc limit 1`, [Y.id])) ?? {};
    ok(y1 === 500 && ry.hecho && !ry.aplicado && by.n === 0 && !by.err && nota.action === 'resuelta_sola' && /SIN aplicarse/.test(nota.note ?? '') && !/se aplicó en un reintento/.test(nota.note ?? ''),
      `(m3) procesado «sin aplicar» en el barrido: 0 aplicados (${by.n}) y su alerta se cierra diciendo que no se aplicó (${(nota.note ?? '').slice(0, 70)})`);
    // Y el barrido de las alertas, si el cierre en el acto se cortó: tampoco dice «se aplicó».
    const Z = { id: `evt_fake_w9t12e_${RUN}`, type: 'account.updated' };
    await db.query(`insert into stripe_events (id, type, payload, processed_at, error, attempts) values ($1, $2, '{}'::jsonb, now(), 'sin aplicar: la cuenta no está en el libro (todavía sin fila)', 9)`, [Z.id, Z.type]);
    await alertas.alertar('webhook_stuck', Z.id, { monto: 0, detalle: { es: 'prueba m3b', en: 'test m3b' } });
    await alertas.cerrarAlertasResueltas().catch(() => 0);
    const nz = (await q1(`select n.note from money_alert_notes n join money_alerts a on a.id = n.alert_id where a.kind = 'webhook_stuck' and a.subject_id = $1 and n.action = 'resuelta_sola'`, [Z.id]))?.note ?? '';
    ok(/SIN aplicarse/.test(nz), `(m3) el barrido de las alertas cierra la de un evento procesado sin aplicar diciéndolo (${nz.slice(0, 70)})`);
  }

  console.log('13 · Quinta revisión: el caso de Colas con la decisión del equipo (m1), el barrido de las alertas como el acto (m2)');
  {
    const T = Math.floor(Date.now() / 1000);
    const disp = (d, pi, st, creado, id, type = 'charge.dispute.updated') => ({ id, type, created: creado, data: { object: { id: d, object: 'dispute', payment_intent: pi, amount: 2000,
      reason: 'fraudulent', status: st, evidence_details: { due_by: T + 7 * 86400 } } } });
    // (m1) La acción real de Colas, con la disputa real; entre la aceptación (ya en la base) y lo que sigue, llega el closed de Stripe («devuelta»).
    const staffU = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Equipo', 'W9t') returning id::text`, [await tel()])).id;
    const S = { id: staffU, role: 'admin', cities: [], puede: () => true };
    const auditarS = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
      [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.before === undefined ? null : JSON.stringify(a.before), a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null]);
    let enMedio = null;
    const DIH = { ...DI, aceptarDisputa: async (...a) => { const r = await DI.aceptarDisputa(...a); if (enMedio) await enMedio(); return r; } };
    const AC = cargar('apps/web/app/admin/acciones-colas.ts', { '@/lib/ayuda-plan-txt': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/ayuda-plan-txt.ts', {}), '@/lib/ayuda-plan': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/ayuda-plan.ts', { 'apps/web/lib/db.ts': D }), '@/lib/devolver-equipo': cargar('apps/web/lib/devolver-equipo.ts'), '@/lib/cierre-citas': { avisarPorDecidir: async () => 0 }, '@/lib/fuera-de-horario': { mirandoEn: async (_c, _n, f) => ({ r: await f(), dentro: [] }) }, '@/lib/cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), '@/lib/fiestas-dia': REALES.fiestaDia(), '@/lib/causa-oculto': cargar('apps/web/lib/causa-oculto.ts', {}), '@/lib/nombre-equipo': cargar('apps/web/lib/nombre-equipo.ts'), '@/lib/ayuda-acuerdo': REALES.acuerdo(D, cobros), '@/lib/ayuda-etapa': REALES.etapa(), '@/lib/boletos-devolucion-equipo': REALES.equipoBoletos(D, cobros), '@/lib/citas-no-atendida': REALES.noAtendida(D, cobros), '@/lib/admin-alcohol-comun': cargar('apps/web/lib/admin-alcohol-comun.ts', {}), '@/lib/licencias-comun': cargar('apps/web/lib/licencias-comun.ts', {}),
      'next/cache': { revalidatePath: () => undefined }, '@/lib/salud-pro': { recalcularFiltrosSP: async () => undefined }, '@/lib/admin': { auditar: auditarS, staff: async () => S },
      '@/lib/admin-colas': { colasVisibles: () => ['disputa'], casoSoloAdmin: () => false, exigirCola: async () => null }, '@/lib/db': D, '@/lib/avisos': avisos, '@/lib/cobros': cobros, '@/lib/disputas': DIH,
      '@/lib/ayuda': { avisarAyuda: async () => undefined }, '@/lib/ayuda-cita': { avisarAyudaCita: async () => undefined },
    });
    const f = await devolucionHecha(), d1 = `dp_fake_w9t_${RUN}_13a`;
    await webhook(disp(d1, f.pi, 'needs_response', T, `evt_fake_w9t13a0_${RUN}`, 'charge.dispute.created'));
    const dis = await q1(`select id::text from disputes where stripe_dispute_id = $1`, [d1]);
    const caso = (await q1(`select id::text from queue_items where queue = 'disputa' and subject_id = $1 and status = 'open'`, [dis.id])).id;
    let wm = null;
    enMedio = async () => { enMedio = null; wm = (await webhook(disp(d1, f.pi, 'charge_refunded', T + 60, `evt_fake_w9t13a1_${RUN}`, 'charge.dispute.closed'))).st; };
    const MOT = `Aceptada por el equipo w9t ${RUN}`;
    const ra = await AC.decidirDisputa(caso, 'aceptar', MOT);
    const qc = await q1(`select status, decision, reason, decided_by::text as por from queue_items where id = $1`, [caso]);
    const sis = await n1(`select count(*)::int as n from audit_entries where action = 'disputa.cerrada_banco' and target_id = $1`, [dis.id]);
    ok(ra.ok && wm === 200 && qc.status === 'decided' && qc.decision === 'aceptar' && qc.reason === MOT && qc.por === staffU && sis === 0 && (await q1(`select status from disputes where id = $1::bigint`, [dis.id])).status === 'accepted',
      `(m1) «Aceptar» con el closed de Stripe en medio: el caso queda con la decisión y el motivo del equipo, no «sistema» (${ra.ok ? 'ok' : ra.msg}; ${JSON.stringify(qc)}; ${sis} cierre del sistema)`);
    // (m2) Un evento aplicado en una entrega que falló después (su aviso) y «superado» al reintentarse, con su webhook_stuck: el barrido de las alertas lo
    // cierra como aplicado, igual que el cierre en el acto (antes miraba solo la nota: «sin aplicarse»).
    const Z = `evt_fake_w9t13b_${RUN}`;
    await db.query(`insert into stripe_events (id, type, payload, processed_at, applied_at, error, attempts) values ($1, 'charge.dispute.updated', '{}'::jsonb, now(), now(), 'superado: ya se aplicó un evento más nuevo del mismo objeto', 9)`, [Z]);
    await alertas.alertar('webhook_stuck', Z, { monto: 0, detalle: { es: 'prueba m2', en: 'test m2' } });
    await alertas.cerrarAlertasResueltas().catch(() => 0);
    const nz = (await q1(`select n.note from money_alert_notes n join money_alerts a on a.id = n.alert_id where a.kind = 'webhook_stuck' and a.subject_id = $1 and n.action = 'resuelta_sola'`, [Z]))?.note ?? '';
    ok(/se aplicó en un reintento/.test(nz) && !/SIN aplicarse/.test(nz), `(m2) aplicado y después «superado»: el barrido de las alertas lo cierra como aplicado, como el acto (${nz.slice(0, 70)})`);
  }

  // Nada de esta prueba queda sin aplicar (el barrido de otra no lo encuentra).
  ok(await n1(`select count(*)::int as n from stripe_events where id like $1 and processed_at is null`, [`evt_fake_w9t%_${RUN}%`]) === 0, 'ningún evento de la prueba queda pendiente');

  await db.end();
  console.log(`\n${checks - fallas}/${checks} · ${fallas ? 'FALLA' : 'bien'}`);
  process.exit(fallas ? 1 : 0);
})().catch(async (e) => { console.error('✗', e); try { await D.db().end(); } catch { /* */ } process.exit(1); });

// m4 · Las filas del aviso del resultado (biz_dispute_end) del pedido de ese cobro, en la campana de la dueña.
async function avisosFin(p) {
  return Number((await D.db().query(`select count(*)::int as n from notifications n join payments x on x.id = $1::bigint join operations o on o.id = x.operation_id
    where n.tpl = 'biz_dispute_end' and n.body like '%#' || o.number || '%'`, [p])).rows[0].n);
}
async function pagoDe(p) { return Number((await D.db().query(`select refunded_cents from payments where id = $1::bigint`, [p])).rows[0].refunded_cents); }
