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
// El barrido se acota a los eventos de esta prueba (barrerEventos({ solo })): no toca los pendientes de las demás.
// Uso: DATABASE_URL=… node pruebas/e2e/webhook9t.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const { esFijo } = require('../lib/telefonos-fijos.cjs');
const crypto = require('crypto');
if (!process.env.DATABASE_URL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const RUN = crypto.randomBytes(4).toString('hex');

// ── Los módulos reales, con lo de afuera de mentira ──
const D = cargar('apps/web/lib/db.ts');
// El aviso de la disputa al negocio (M4): anota la llave con que se pide y, si se pide, falla (`avisoFalla` veces).
const avisosDisputa = [];
let avisoFalla = 0;
const avisos = { avisar: async () => undefined, avisarMuchos: async () => undefined, avisarNegocio: async (biz, tpl, vars, o) => {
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
  modo: () => 'simulador', salio: new Map(),
  async devolver(pi, n, idem) {
    const ya = this.salio.get(idem);
    if (ya) return { ok: true, id: ya };
    const id = `re_fake_w9t_${crypto.randomBytes(6).toString('hex')}`;
    this.salio.set(idem, id);
    return { ok: true, id };
  },
  buscarDevolucion: async () => ({ ok: true, hallado: null }),
};
const cobros = cargar('apps/web/lib/cobros.ts', { './db': D, './pagos/pasarela': { pasarela: P }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': {}, './devolucion-consulta': {} });
Object.assign(alertas, cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos, './admin': { auditar }, './devolucion-consulta': {}, './consulta-pasarela': {}, './revision-pasarela': {},
  './patrocinio': {}, './evt-liquidacion': {}, './cobro-fuera': {}, './suscripcion': {}, './renovar-retencion': {}, './cobros': cobros }));
const DI = cargar('apps/web/lib/disputas.ts', { './db': D, './pagos/pasarela': { pasarela: P }, './avisos': avisos });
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
const EV = cargar('apps/web/lib/stripe-eventos.ts', { '@/lib/db': D, '@/lib/disputas': DI, '@/lib/cobros': COB, '@/lib/dinero-alertas': alertas, '@/lib/avisos': AV });
process.env.STRIPE_WEBHOOK_SECRET = `whsec_prueba_w9t_${RUN}`;
const stripe = cargar('apps/web/lib/pagos/stripe.ts');
class Resp { constructor(b, i) { this.body = b; this.status = i?.status ?? 200; } static json(j) { const r = new Resp(JSON.stringify(j)); r.j = j; return r; } }
const WH = cargar('apps/web/app/api/stripe/webhook/route.ts', { 'next/server': { NextResponse: Resp }, '@/lib/pagos/stripe': stripe, '@/lib/stripe-eventos': EV });
const webhook = async (ev) => {
  const cuerpo = JSON.stringify(ev), t = Math.floor(Date.now() / 1000), sig = crypto.createHmac('sha256', process.env.STRIPE_WEBHOOK_SECRET).update(`${t}.${cuerpo}`).digest('hex');
  const r = await WH.POST({ text: async () => cuerpo, headers: { get: () => `t=${t},v1=${sig}` } });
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
    ok(sts.every((s) => s === 200) && hechos === 12 && ping < 2500, `12 a la vez: todos 200 (${[...new Set(sts)].join(',')}), los 12 aplicados (${hechos}) y el pool respondió en ${ping} ms (${Date.now() - t0} ms en total)`);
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
    ok(w4.st === 200 && (await evRow(Z.id)).hecho && await alertasDe('notice_stuck', `webhook:${Z.id}`) === 1 && (await disputa(d3)).status === 'needs_response',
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
    const CI = cargar('apps/web/lib/correo/index.ts', { '../db': D, '../entorno': { ENTORNO: 'pruebas', secretoAuth: () => 'x' }, './ses': { enviarSES: async () => ({ ok: true }), sesListo: () => false },
      './plantillas': { marco: () => ({ html: '<p>recibo</p>', text: 'recibo' }) } });
    const RC = cargar('apps/web/lib/correo/recibos.ts', { '../db': D, '../pedir': {}, './index': CI, './plantillas': { marco: () => ({ html: '<p>recibo</p>', text: 'recibo' }) } });
    await db.query(`update users set email = $2, email_verified = true where id = $1`, [u, `w9t-${RUN}@example.com`]);
    const idem = `w9t-pro-${RUN}`;
    await RC.reciboPro(b, u, 3000, new Date(Date.now() + 30 * 86400000).toISOString(), 'VISA ·· 4242', idem);
    await RC.reciboPro(b, u, 3000, new Date(Date.now() + 30 * 86400000).toISOString(), 'VISA ·· 4242', idem);
    ok(await n1(`select count(*)::int as n from email_outbox where idem_key = $1`, [`rcpt-${idem}`]) === 1, 'reciboPro dos veces con la misma llave: un solo correo (email_outbox.idem_key)');
  }

  // Nada de esta prueba queda sin aplicar (el barrido de otra no lo encuentra).
  ok(await n1(`select count(*)::int as n from stripe_events where id like $1 and processed_at is null`, [`evt_fake_w9t%_${RUN}%`]) === 0, 'ningún evento de la prueba queda pendiente');

  await db.end();
  console.log(`\n${checks - fallas}/${checks} · ${fallas ? 'FALLA' : 'bien'}`);
  process.exit(fallas ? 1 : 0);
})().catch(async (e) => { console.error('✗', e); try { await D.db().end(); } catch { /* */ } process.exit(1); });

async function pagoDe(p) { return Number((await D.db().query(`select refunded_cents from payments where id = $1::bigint`, [p])).rows[0].refunded_cents); }
