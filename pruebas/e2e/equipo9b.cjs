// 9b (30 nov, LAUNCH «Fusión 0256: lo que queda», (1) y (6); 0258) · El equipo no actúa sobre su propia persona, y dos «Me sirvió» cruzados no se
// interbloquean. La persona de una cuenta es toda su cadena de fusiones (cuenta_que_queda de las dos es la misma). Hilda (H) entró al equipo DESPUÉS de
// que To'Latino le juntara dos cuentas en cadena: Elsa (E) se fusionó en Gabi (G) y Gabi en Hilda. Karla (K) es otra Admin; Vero (V), una vecina.
//   1. La base (una transacción que se deshace): H no decide la apelación de su fusionada ni la suya, ni la de algo que ocultó su fusionada cuando era del
//      equipo; no ajusta puntos, monedas ni rango de su fusionada (ni de la fusionada de su fusionada) ni la excluye de la Tabla. K sí (controles).
//   2. La app: las acciones REALES del Super Admin (app/admin/acciones-*.ts y lib/apelaciones.ts, cargadas con pruebas/lib/ts-servidor.cjs; la sesión del
//      equipo, el idioma, los avisos y la caché de Next son dobles): cada sitio dice su mensaje ES/EN y no guarda nada, con la cuenta misma y con su
//      fusionada; con V, la misma acción sí se hace (control). 30 nov (revisión de Fable, I1/I2): también un cambio sensible (borrar o fusionar su
//      cuenta, transferir un negocio suyo o hacia ella), un reclamo (suyo o de su negocio), pedir la transferencia, la sanción de repartidor (sancionar y
//      levantar) y devolver dinero (Transacciones y Soporte).
//   3. «Me sirvió» con dos conexiones (lib/puntos.ts › puntosMejorRespuesta, el real): en una publicación la mejor respuesta pasa de A a B y en otra de B a
//      A, a la vez. Cada una se detiene antes de sumar hasta que la otra llegó a lo mismo o espera un candado: con los candados de las dos personas en
//      orden (pts_candados_personas) una espera a la otra y las dos terminan; sin orden (la de antes) se interbloqueaban. `--puntos-de <commit>` carga el
//      puntos.ts de ese commit (para ver la de antes caer).
//   4. La pantalla (teléfono 390 y escritorio 1360): Usuarios 360° de su fusionada y de su cuenta, Colas › la apelación y el reporte de su fusionada, el
//      cambio sensible y el reclamo de su persona, y el 360° de su cuenta de repartidor, con el candado y sin botones. Capturas eq9b-*.
// Uso: node pruebas/e2e/equipo9b.cjs [--solo 1,2,3,4]   (las secciones 1 a 3 no necesitan el servidor; la 4 sí). Al revés: alrevesEquipoPersona.
const ENT = require('../lib/entorno.cjs');
require('../lib/base-rota.cjs').devolver();
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telefonosLibres } = require('../lib/telefono-libre.cjs');
const crypto = require('crypto');
const { Client } = require(require.resolve('pg', { paths: [ENT.RAIZ + '/apps/web'] }));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
const iSolo = process.argv.indexOf('--solo');
const SOLO = iSolo < 0 ? null : String(process.argv[iSolo + 1] ?? '').split(',').filter(Boolean);
const corre = (k) => !SOLO || SOLO.includes(k);
const iRef = process.argv.indexOf('--puntos-de'), REF = iRef < 0 ? null : process.argv[iRef + 1];
let fallas = 0, checks = 0;
// 30 nov (tercera revisión) · Si algo se queda esperando una promesa que nunca llega (p. ej. un camino que no debía correr llama a un módulo sin su doble),
// Node se va con 0 a mitad de la prueba: eso es una falla, no un verde (el final siempre sale con process.exit, que no pasa por aquí).
process.on('beforeExit', () => { console.error(`✗ equipo9b no terminó: se quedó esperando algo después de ${checks} comprobaciones (${fallas} en rojo)`); process.exit(1); });
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const RUN = crypto.randomBytes(3).toString('hex'), TAG = `[eq9b ${RUN}]`;
let pila = [];
const tel = () => { if (!pila.length) pila = telefonosLibres('570555', 20); return pila.shift(); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await dormir(100); } return false; };

// ── Los módulos reales, con sus dobles: una sola base (la db.ts real), el equipo de la sesión, el idioma, los avisos y la caché de Next ──
const D = cargar('apps/web/lib/db.ts');
const db = D.db();
const q = (s, p) => db.query(s, p);
const q1 = async (s, p) => (await db.query(s, p)).rows[0];
const SESION = { staff: null, lang: 'es' };
const AUDITAR = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.before === undefined ? null : JSON.stringify(a.before), a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null]);
const nada = async () => undefined;
const STUBS = {
  'apps/web/lib/db.ts': D,
  'apps/web/lib/admin.ts': { staff: async () => SESION.staff, auditar: AUDITAR, requerir: async () => SESION.staff },
  'apps/web/lib/idioma.ts': { idioma: async () => SESION.lang },
  'apps/web/lib/avisos.ts': new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : nada) }), // cualquier aviso, sin mandar nada
  'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true },
  'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
};
const equipo = (id) => ({ id, role: 'admin', roleName: 'Admin', cities: [], ciudadesRol: [], ciudadVista: null, colas: ['rep', 'repUsr', 'apel', 'medios', 'cambio', 'sop', 'estafa', 'disputa', 'renta'], puede: () => true });

(async () => {
  // ── Las cuentas (se guardan: la pantalla de la sección 4 las necesita) ──
  const cuenta = async (n, a) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, $3, 'hzl', 'es', true) returning id::text`, [`+1${tel()}`, n, `${a} ${RUN}`])).id;
  const telDe = async (id) => (await q1(`select phone from users where id = $1`, [id])).phone.replace(/^\+1/, '');
  const H = await cuenta('Hilda', 'Equipo'), G = await cuenta('Gabi', 'Equipo'), E = await cuenta('Elsa', 'Equipo'), K = await cuenta('Karla', 'Equipo'), V = await cuenta('Vero', 'Vecina');
  const post = async (autor) => (await q1(`insert into com_posts (city_id, author_kind, author_user_id, kind, topic, body, lang) values ('hzl', 'user', $1, 'pregunta', 'comida', $2, 'es') returning id::text`,
    [autor, `Dónde venden un buen mangú cerca ${crypto.randomBytes(3).toString('hex')}`])).id;
  const coment = async (p, autor) => (await q1(`insert into com_comments (post_id, city_id, author_user_id, body, lang) values ($1, 'hzl', $2, $3, 'es') returning id::text`, [p, autor, `En la Broad hay uno bueno ${crypto.randomBytes(3).toString('hex')}`])).id;
  // Antes de juntarlas: Karla (aún sin rol) oculta una publicación de Gabi y Gabi la apela; hay un reporte sobre Gabi en Reportes de usuario.
  const PG = await post(G);
  await q(`update com_posts set status = 'hidden', hidden_by = 'admin', hidden_staff_id = $2, hidden_reason = 'Venta o spam ${TAG}', hidden_at = now() where id = $1::bigint`, [PG, K]);
  const APG = (await q1(`insert into appeals (user_id, target_kind, target_id, text) values ($1, 'com_post', $2, 'No es venta: es una pregunta de comida del barrio') returning id::text`, [G, PG])).id;
  const QAG = (await q1(`insert into queue_items (queue, subject_kind, subject_id, city_id, priority) values ('apel', 'appeal', $1, 'hzl', 'normal') returning id::text`, [APG])).id;
  await q(`insert into content_reports (target_kind, target_id, city_id, reporter_user_id, by_business, reason, note) values ('user', $1, 'hzl', $2, false, 'acoso', $3)`, [G, V, TAG]);
  const QRG = (await q1(`insert into queue_items (queue, subject_kind, subject_id, city_id, priority) values ('repUsr', 'user', $1, 'hzl', 'normal') returning id::text`, [G])).id;
  // Las dos fusiones (la real, lib/datos/fusionar.ts): E → G y después G → H. Las pide V y las aprueba K (nadie del equipo todavía).
  const mapaTs = cargar('apps/web/lib/datos/mapa.ts', { '../db': D, '../../../../packages/db/mapa-de-datos.json': require(ENT.RAIZ + '/packages/db/mapa-de-datos.json') });
  const F = cargarApp('apps/web/lib/datos/fusionar.ts', { 'apps/web/lib/db.ts': D, 'apps/web/lib/datos/mapa.ts': mapaTs });
  for (const [de, a] of [[E, G], [G, H]]) {
    const r = await D.tx((c) => F.fusionar(c, { desde: de, hacia: a, pidio: V, aprobo: K, motivo: `Prueba equipo9b ${RUN}`, cambio: null }));
    if (!r.ok) throw new Error(`la fusión de la prueba no se hizo: ${r.msg}`);
  }
  const est = await q1(`select (select status from users where id = $1) as g, (select status from users where id = $2) as e, cuenta_que_queda($2::uuid)::text as raiz`, [G, E]);
  ok(est.g === 'merged' && est.e === 'merged' && est.raiz === H, 'en cadena: Elsa se fusionó en Gabi y Gabi en Hilda (la cuenta que queda de las dos es Hilda)');
  // Después: Karla advierte a Hilda y Hilda apela; luego Hilda y Karla entran al equipo (Admin), con el segundo factor de las pruebas.
  const SH = (await q1(`insert into sanctions (target_kind, target_id, city_id, kind, reason, by_staff) values ('user', $1, 'hzl', 'adv', $2, $3) returning id::text`, [H, `Advertencia ${TAG}`, K])).id;
  const APH = (await q1(`insert into appeals (user_id, target_kind, target_id, text) values ($1, 'sanction', $2, 'Fue un malentendido con un vecino, ya lo hablamos') returning id::text`, [H, SH])).id;
  const QAH = (await q1(`insert into queue_items (queue, subject_kind, subject_id, city_id, priority) values ('apel', 'appeal', $1, 'hzl', 'normal') returning id::text`, [APH])).id;
  await q(`insert into staff_members (user_id, role, cities, status, added_by) values ($1, 'admin', '{}', 'active', $2), ($2, 'admin', '{}', 'active', $2)
           on conflict (user_id) do update set role = 'admin', status = 'active'`, [H, K]);
  await q(`insert into staff_mfa_pruebas (phone, note) values ($1, 'equipo9b · Hilda'), ($2, 'equipo9b · Karla') on conflict do nothing`, [`+1${await telDe(H)}`, `+1${await telDe(K)}`]);
  const MES = (await q1(`select to_char(date_trunc('month', now() at time zone 'America/New_York'), 'YYYY-MM-DD') as m`)).m;
  // 30 nov (revisión de Fable, I1/I2) · Negocios (ocultos: no salen en ninguna parte) de Hilda, de Gabi y de Vero; cambios sensibles y reclamos que pidió
  // Karla o Vero sobre la persona de Hilda; Hilda reparte para el negocio de Vero (con una suspensión que le puso Karla); un pedido y un caso de Soporte suyos.
  const NH = `eq9b-h-${RUN}`, NG = `eq9b-g-${RUN}`, NV = `eq9b-v-${RUN}`;
  // Nombres al azar y distintos entre sí: un negocio oculto entra a «Posibles duplicados» (biz_dup_probe) si su nombre se parece al de otro de la ciudad, y
  // «Negocio de Hilda [eq9b …]» y los de otras corridas llenaban esa lista (neg9n8 no encontraba su par). Al final se cierran.
  const nombre = () => Array.from({ length: 2 }, () => Array.from({ length: 7 }, (_, i) => (i % 2 ? 'aeiou' : 'bcdfgjklmnprstvz')[crypto.randomInt(0, i % 2 ? 5 : 16)]).join('')).join(' ');
  await q(`insert into businesses (id, city_id, category_id, name, owner_user_id, status) values ($1, 'hzl', 'NEG-FOOD', $2, $3, 'hidden'), ($4, 'hzl', 'NEG-FOOD', $5, null, 'hidden'), ($6, 'hzl', 'NEG-FOOD', $7, $8, 'hidden')`,
    [NH, nombre(), H, NG, nombre(), NV, nombre(), V]);
  // 24 dic (S-113) · Hoy una cuenta unida no recibe un negocio: el de Gabi es una fila de antes, puesta sin los disparadores.
  await D.tx(async (c) => { await c.query(`set local session_replication_role = 'replica'`); await c.query(`update businesses set owner_user_id = $1::uuid where id = $2`, [G, NG]); });
  const cambio = async (type, kind, target, payload, quien = K) => {
    const id = (await q1(`insert into sensitive_changes (type, target_kind, target_id, city_id, payload, reason, requested_by) values ($1, $2, $3, 'hzl', $4::jsonb, $5, $6) returning id::text`, [type, kind, target, JSON.stringify(payload), `Prueba ${TAG}`, quien])).id;
    return (await q1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('cambio', 'sensitive_change', $1, $2, 'hzl') returning id::text`, [id, kind === 'business' ? target : null])).id;
  };
  const QC = { borrar: await cambio('deleteUser', 'user', H, {}), fusionar: await cambio('mergeUser', 'user', V, { into: H }), hacia: await cambio('transferOwner', 'business', NV, { to: H }),
    suyo: await cambio('transferOwner', 'business', NH, { to: V }), control: await cambio('deleteUser', 'user', V, {}) };
  const reclamo = async (neg, quien) => {
    const id = (await q1(`insert into claims (business_id, user_id, role, method, call_phone, call_verified_at, city_id) values ($1, $2, 'dueno', 'call_code', $3, now(), 'hzl') returning id`, [neg, quien, `+1${await telDe(quien)}`])).id;
    return (await q1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('cambio', 'claim', $1, $2, 'hzl') returning id::text`, [id, neg])).id;
  };
  const QR = { suyo: await reclamo(NV, H), deSuNegocio: await reclamo(NH, V) };
  await q(`insert into delivery_drivers (business_id, user_id, display_name, phone, vehicle, status, accepted_at) values ($1, $2, 'Hilda', $3, 'moto', 'active', now())`, [NV, H, `+1${await telDe(H)}`]);
  const DSH = (await q1(`insert into driver_sanctions (user_id, city_id, kind, until, reason, by_user) values ($1, 'hzl', 'suspension', now() + interval '3 days', $2, $3) returning id::text`, [H, `Prueba ${TAG}`, K])).id;
  const OPH = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, pay_mode, client_key, subtotal_cents, total_cents, is_test, sent_at)
    values ($1, 'order', 'hzl', $2, $3, 'done', 'pickup', 'none', gen_random_uuid(), 1200, 1200, true, now()) returning number`, [String(900000000 + crypto.randomInt(0, 99999999)), NV, H])).number;
  // 30 nov (tercera revisión de Fable, I1/I2) · Colas › Ayuda y «Devolver otra vez»: un pedido de Hilda y uno de Gabi (su fusionada: la fila queda a su
  // nombre), cada uno con su cobro (como din9t7), una ayuda escalada en «sop» y en «Posible estafa», y una devolución de boletos que falló con su alerta.
  const ayudaYDinero = async (quien) => {
    const o = await q1(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents, details, is_test)
      values ($1, 'order', 'hzl', $2, $3, 'app', gen_random_uuid(), 'confirmed', 1200, 1200, '{}'::jsonb, true) returning id::text, number`, [String(900000000 + crypto.randomInt(0, 99999999)), NV, quien]);
    const p = (await q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at)
      values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, 1200, 100, 'captured', now()) returning id::text`, [o.id, quien, NV, `pi_fake_eq9b_${RUN}_${o.number}`])).id;
    const h = (await q1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, status, escalated_by)
      values ('H-' || nextval('help_request_number_seq'), $1::bigint, $2, 'hzl', $3, 'falta', 'reponer', 'escalated', 'user') returning id::text`, [o.id, NV, quien])).id;
    const cola = async (k) => (await q1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ($1, 'help_request', $2, $3, 'hzl') returning id::text`, [k, h, NV])).id;
    const rf = (await q1(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key, last_error) values ($1::bigint, 500, 'boletos', 'buyer', 'failed', $2, 'stripe:expired_or_canceled_card') returning id::text`,
      [p, `eq9b-${RUN}-${o.number}~fallida-1`])).id;
    const al = (await q1(`insert into money_alerts (kind, subject_id, business_id, city_id, amount_cents, detail) values ('refund_failed', $1, $2, 'hzl', 500, $3::jsonb) returning id::text`,
      [rf, NV, JSON.stringify({ es: `Devolución de boletos fallida ${TAG}`, en: `Failed ticket refund ${TAG}` })])).id;
    // 24 dic (S-98) · La disputa es de OTRO cobro suyo, con su propio pedido: mientras el banco decide, de ese cobro no se devuelve nada y «Resolver y devolver»
    // no sale para nadie; con la disputa en el mismo cobro, lo de abajo ya no probaría quién puede devolver. Lo de ese cobro se comprueba aparte (OPD).
    const od = await q1(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents, details, is_test)
      values ($1, 'order', 'hzl', $2, $3, 'app', gen_random_uuid(), 'confirmed', 1200, 1200, '{}'::jsonb, true) returning id::text, number`, [String(900000000 + crypto.randomInt(0, 99999999)), NV, quien]);
    const pd = (await q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at)
      values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, 1200, 100, 'captured', now()) returning id::text`, [od.id, quien, NV, `pi_fake_eq9b_${RUN}_${od.number}`])).id;
    // 30 nov (cuarta revisión de Fable, I1/I2/M2) · Su disputa con el banco de ese otro cobro (Colas › Disputas), una renta suya con un daño en desacuerdo (Daños
    // de rentas; sin cobros: nada que liberar) y una revisión de la pasarela de su devolución («Elegir cuál vale» en las alertas del dinero).
    const dp = (await q1(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, reason, status, evidence_due_by, simulated)
      values ($1, $2::bigint, $3::bigint, $4, 'hzl', 1200, 'general', 'needs_response', now() + interval '7 days', true) returning id::text`, [`dp_eq9b_${RUN}_${o.number}`, pd, od.id, NV])).id;
    const disp = (await q1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('disputa', 'dispute', $1, $2, 'hzl', 'alta') returning id::text`, [dp, NV])).id;
    const orx = await q1(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents, details, is_test)
      values ($1, 'rental', 'hzl', $2, $3, 'app', gen_random_uuid(), 'confirmed', 1000, 1000, '{}'::jsonb, true) returning id::text, number`, [`T-${900000000 + crypto.randomInt(0, 99999999)}`, NV, quien]);
    const rid = (await q1(`insert into rentals (operation_id, business_id, user_id, city_id, item_id, item_name, price_cents, deposit_cents, days, rent_cents, pick_on, due_on, expires_at, payment_method, status, damage_cents, damage_status, damage_note)
      values ($1::bigint, $2, $3, 'hzl', (select id from items order by id limit 1), '{"es":"Taladro","en":"Drill"}'::jsonb, 1000, 5000, 1, 1000, current_date - 2, current_date - 1, now() + interval '1 day', 'pm_eq9b_prueba', 'back', 2000, 'disputed', $4)
      returning id::text`, [orx.id, NV, H, `Prueba ${TAG}`])).id;
    // 25 dic · Hoy una cuenta unida no recibe una renta: la de Gabi es una fila de antes, puesta sin los disparadores (como su negocio).
    if (quien !== H) await D.tx(async (c) => { await c.query(`set local session_replication_role = 'replica'`); await c.query(`update rentals set user_id = $1::uuid where id = $2::bigint`, [quien, rid]); });
    const renta = (await q1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('renta', 'rental', $1, $2, 'hzl') returning id::text`, [rid, NV])).id;
    const rev = (await q1(`insert into money_alerts (kind, subject_id, business_id, city_id, amount_cents, detail) values ('gateway_review', $1, $2, 'hzl', 500, $3::jsonb) returning id::text`,
      [`refunds:${rf}`, NV, JSON.stringify({ es: `Revisión de la pasarela ${TAG}`, en: `Gateway review ${TAG}` })])).id;
    return { op: o.id, od: od.id, pd, num: o.number, p, h, sop: await cola('sop'), estafa: await cola('estafa'), al, dp, disp, rid, renta, rnum: orx.number, rev };
  };
  const AY = { H: await ayudaYDinero(H), G: await ayudaYDinero(G) };
  // El caso de Soporte de Hilda, ligado a su pedido (lo cobrado: la pantalla ofrecería «Resolver y devolver»).
  const TKH = (await q1(`insert into support_cases (number, user_id, city_id, topic, status, priority, sla_due_at, origin, operation_id)
    values ('TK-' || (90000000 + floor(random() * 9999999))::bigint, $1::uuid, 'hzl', 'cuenta', 'new', 'normal', now() + interval '1 hour', 'form', $2::bigint) returning number`, [H, AY.H.op])).number;
  // S-98 · Y otro, ligado al cobro en disputa: ahí no hay botón, y dice por qué.
  const TKD = (await q1(`insert into support_cases (number, user_id, city_id, topic, status, priority, sla_due_at, origin, operation_id)
    values ('TK-' || (90000000 + floor(random() * 9999999))::bigint, $1::uuid, 'hzl', 'cuenta', 'new', 'normal', now() + interval '1 hour', 'form', $2::bigint) returning number`, [H, AY.H.od])).number;

  try {
    // ── 1 · La base ──
    if (corre('1')) {
      console.log('1 · La base (0258): con toda la persona; nada se guarda');
      const c = await db.connect();
      const err = async (s, p) => { await c.query('savepoint x'); try { await c.query(s, p); await c.query('release savepoint x'); return ''; } catch (e) { await c.query('rollback to savepoint x'); return String(e.message); } };
      try {
        await c.query('begin');
        const decidir = (ap, quien) => err(`update appeals set status = 'lifted', decided_by = $2, decision_reason = 'prueba equipo9b' where id = $1::bigint`, [ap, quien]);
        ok(/nadie decide su propia apelación/.test(await decidir(APG, H)), 'la base no deja decidir la apelación de su fusionada (la de Gabi, por Hilda)');
        ok(/nadie decide su propia apelación/.test(await decidir(APH, H)), 'la base no deja decidir su propia apelación (la cuenta misma)');
        // (Karla ocultó la publicación de Gabi: la decide una tercera persona; aquí, la cuenta de Vero.)
        ok(await decidir(APG, V) === '', 'control: otra persona sí la decide');
        // Quien sancionó, con su persona: Gabi (antes de juntarla) ocultó una publicación de Vero; Hilda no decide la apelación de Vero.
        const PV = (await c.query(`insert into com_posts (city_id, author_kind, author_user_id, kind, topic, body, lang) values ('hzl', 'user', $1, 'pregunta', 'comida', 'Alguien sabe de un buen taller cerca', 'es') returning id::text`, [V])).rows[0].id;
        await c.query(`update com_posts set status = 'hidden', hidden_by = 'admin', hidden_staff_id = $2, hidden_reason = 'prueba', hidden_at = now() where id = $1::bigint`, [PV, G]);
        const APV = (await c.query(`insert into appeals (user_id, target_kind, target_id, text) values ($1, 'com_post', $2, 'Es una pregunta del barrio, no rompe nada') returning id::text, sanctioned_by::text as por`, [V, PV])).rows[0];
        ok(APV.por === G, 'la apelación de Vero anota quién ocultó (Gabi, hoy fusionada en Hilda)');
        ok(/otra persona, no quien sancionó/.test(await decidir(APV.id, H)), 'la base no deja decidir a la persona de quien sancionó (Hilda, por lo que ocultó su fusionada)');
        ok(await decidir(APV.id, K) === '', 'control: Karla sí decide la de Vero');
        const aj = (fn, uid, staff) => err(fn === 'pts_piso' ? `select pts_piso($1::uuid, 3::smallint, $2::uuid, 'prueba equipo9b')` : `select ${fn}($1::uuid, 10, $2::uuid, 'prueba equipo9b')`, [uid, staff]);
        ok(/nadie ajusta sus propios puntos/.test(await aj('pts_ajustar', G, H)), 'la base no deja ajustar los puntos de su fusionada');
        ok(/nadie ajusta sus propios puntos/.test(await aj('pts_ajustar', E, H)), 'ni los de la fusionada de su fusionada (en cadena)');
        ok(/nadie ajusta sus propios puntos/.test(await aj('pts_ajustar', H, H)), 'ni los suyos (la cuenta misma)');
        ok(/nadie ajusta sus propias monedas/.test(await aj('mon_ajustar', G, H)), 'la base no deja ajustar las monedas de su fusionada');
        ok(/nadie cambia su propio rango/.test(await aj('pts_piso', G, H)), 'la base no deja cambiar el rango de su fusionada');
        ok(/nadie se excluye ni se incluye a sí mismo/.test(await err(`select tabla_excluir('hzl', $1::date, $2::uuid, true, $3::uuid, 'prueba equipo9b')`, [MES, G, H])), 'la base no deja excluir a su fusionada de la Tabla');
        ok(/nadie se excluye ni se incluye a sí mismo/.test(await err(`select tabla_excluir('hzl', $1::date, $2::uuid, false, $2::uuid, 'prueba equipo9b')`, [MES, H])), 'ni a sí misma (la cuenta misma)');
        // (revisión de Fable, M3) «no está en la tabla» con las filas del update (contadas en su sentencia), no con FOUND: Vero no tiene fila este mes.
        ok(/esa persona no está en la tabla de ese mes/.test(await err(`select tabla_excluir('hzl', $1::date, $2::uuid, true, $3::uuid, 'prueba equipo9b')`, [MES, V, K])), 'tabla_excluir dice que no está en la tabla de ese mes (antes callaba)');
        ok(await aj('pts_ajustar', V, H) === '' && await aj('mon_ajustar', V, H) === '' && await aj('pts_ajustar', G, K) === '', 'control: Hilda ajusta a Vero y Karla a Gabi');
      } finally { await c.query('rollback').catch(() => undefined); c.release(); }
    }

    // ── 2 · La app: las acciones reales del Super Admin ──
    if (corre('2')) {
      console.log('2 · La app: cada sitio lo dice antes de tocar nada (ES/EN), con la cuenta misma y con su fusionada');
      const AU = cargarApp('apps/web/app/admin/acciones-usuarios.ts', STUBS), AG = cargarApp('apps/web/app/admin/acciones-gam.ts', STUBS);
      const AC = cargarApp('apps/web/app/admin/acciones-confianza.ts', STUBS), AN = cargarApp('apps/web/app/admin/acciones-negocios.ts', STUBS);
      const AP = cargarApp('apps/web/lib/apelaciones.ts', STUBS);
      const ACO = cargarApp('apps/web/app/admin/acciones-colas.ts', STUBS), ARP = cargarApp('apps/web/app/admin/acciones-repartidores.ts', STUBS);
      const ATX = cargarApp('apps/web/app/admin/acciones-tx.ts', STUBS), ASO = cargarApp('apps/web/app/admin/acciones-soporte.ts', STUBS);
      const AK = cargarApp('apps/web/app/admin/acciones-conciliacion.ts', STUBS), RN = cargarApp('apps/web/lib/rentas.ts', STUBS);
      const ACR = cargarApp('apps/web/app/admin/acciones-crecimiento.ts', STUBS);
      SESION.staff = equipo(H); SESION.lang = 'es';
      const cuantas = async () => (await q1(`select (select count(*)::int from sanctions where by_staff = $1) as s, (select count(*)::int from audit_entries where actor_id = $1::text and action <> 'usuario.fusion.negada') as a,
        (select count(*)::int from points_entries where by_staff = $1) as p, (select count(*)::int from coin_entries where by_staff = $1) as m, (select count(*)::int from admin_notes where by_staff = $1) as n,
        (select count(*)::int from sensitive_changes where requested_by = $1 or decided_by = $1) as c, (select count(*)::int from admin_messages where by_staff = $1) as x,
        (select count(*)::int from claims where decided_by = $1) as r, (select count(*)::int from driver_sanctions where by_user = $1 or lifted_by = $1) as d,
        (select count(*)::int from support_refunds where staff_id = $1) as dv, (select count(*)::int from refunds where payment_id = any($2::bigint[])) as rf,
        (select count(*)::int from money_alert_notes where staff_id = $1) as an, (select count(*)::int from help_requests where id = any($3::bigint[]) and status <> 'escalated') as hr,
        (select count(*)::int from help_requests where id = any($3::bigint[]) and paused_at is not null) as hp, (select count(*)::int from operations where user_id = any($4::uuid[])) as op,
        (select count(*)::int from disputes where id = any($5::bigint[]) and status <> 'needs_response') as dpz, (select count(*)::int from rentals where id = any($6::bigint[]) and damage_status <> 'disputed') as rz,
        (select count(*)::int from gateway_reviews where staff_id = $1) as gr, (select count(*)::int from gateway_checks where staff_id = $1) as gc,
        (select count(*)::int from promo_codes where created_by = $1 or promoter_user_id = $1) as pc`,
        [H, [AY.H.p, AY.G.p, AY.H.pd, AY.G.pd], [AY.H.h, AY.G.h], [H, G], [AY.H.dp, AY.G.dp], [AY.H.rid, AY.G.rid]]));
      const antes = await cuantas();
      const SUYA = 'Es tu cuenta, o una que se juntó con la tuya: lo hace otra persona del equipo.';
      for (const [quien, id] of [['su fusionada', G], ['su propia cuenta', H], ['la fusionada de su fusionada', E]]) {
        const r = [await AU.sancionar(id, 'adv', 'Prueba equipo9b'), await AU.levantar(id, 'Prueba equipo9b'), await AU.notaUsuario(id, 'Prueba equipo9b'),
          await AU.cerrarSesiones(id, 'Prueba equipo9b'), await AU.pedirBorrado(id, 'Prueba equipo9b'), await AU.usrCasoRed(id, 'Prueba equipo9b')];
        ok(r.every((x) => !x.ok && x.mensaje === SUYA), `Usuarios 360° no hace nada sobre ${quien} (sancionar, levantar, nota, sesiones, borrado, caso de red): «${SUYA}»`);
      }
      ok((await AU.pedirFusion(V, await telDe(H), 'Prueba equipo9b')).mensaje === 'Ese teléfono es de tu cuenta, o de una que se juntó con la tuya: lo pide otra persona del equipo.', 'Usuarios 360° no junta otra cuenta con la suya (pedir la fusión hacia Hilda)');
      ok((await q1(`select count(*)::int as n from audit_entries where actor_id = $1::text and action = 'usuario.fusion.negada' and target_id = $2::text`, [H, V])).n === 1, 'y la negativa, sola, queda en la auditoría (S-113)');
      ok((await AG.usrAjustarPuntos(G, 'c', '10', 'Prueba equipo9b')).mensaje === 'Nadie ajusta sus propios puntos (ni los de una cuenta que se juntó con la suya).', 'no ajusta los puntos de su fusionada');
      ok((await AG.usrAjustarPuntos(H, 'c', '10', 'Prueba equipo9b')).mensaje === 'Nadie ajusta sus propios puntos (ni los de una cuenta que se juntó con la suya).', 'no ajusta sus propios puntos (la cuenta misma)');
      ok((await AG.usrAjustarMonedas(G, 'c', '10', 'Prueba equipo9b')).mensaje === 'Nadie ajusta sus propias monedas (ni las de una cuenta que se juntó con la suya).', 'no ajusta las monedas de su fusionada');
      ok((await AG.usrPisoRango(G, '3', 'Prueba equipo9b')).mensaje === 'Nadie cambia su propio rango (ni el de una cuenta que se juntó con la suya).', 'no cambia el rango de su fusionada');
      ok((await AG.gamExcluir('hzl', MES, G, true, 'Prueba equipo9b')).mensaje === 'Nadie se excluye ni se vuelve a incluir en la Tabla (ni a una cuenta que se juntó con la suya).', 'no excluye a su fusionada de la Tabla');
      const APEL = 'Es tu apelación (de tu cuenta o de una que se juntó con la tuya): la decide otra persona del equipo.';
      ok((await AC.decidirApel(QAG, 'lifted', 'Prueba equipo9b')).mensaje === APEL, 'decidirApelacion no decide la de su fusionada (Colas › Apelaciones)');
      ok((await AC.decidirApel(QAH, 'upheld', 'Prueba equipo9b')).mensaje === APEL, 'ni la suya (la cuenta misma)');
      const REP = 'Es un reporte sobre ti (tu cuenta o una que se juntó con la tuya): lo decide otra persona del equipo.';
      ok((await AC.decidirRepUsr(QRG, 'sin_accion', 'Prueba equipo9b')).mensaje === REP && (await AC.decidirRepUsr(QRG, 'sancionar', 'Prueba equipo9b', 'adv')).mensaje === REP,
        'no decide un reporte sobre su fusionada (ni «Sin acción» ni «Sancionar»)');
      // El dueño de un negocio (borrador, no se ve en ninguna parte): Hilda no se manda el mensaje del equipo a sí misma, ni a su fusionada.
      // 30 nov (0260) · Su negocio (y el de su fusionada) lo cierra antes Negocio 360° entero (hacer(): «Este negocio es tuyo…»; equipo9b2): el mensaje del dueño
      // («El dueño eres tú…», la persona del dueño) se queda en el código por si acaso, pero ya no se alcanza desde el Super Admin.
      const NEG360 = 'Este negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): desde aquí no cambias nada de él. Lo hace otra persona del equipo; lo tuyo, en tu panel.';
      ok((await AN.mensajeAlDueno(NH, 'push', 'Hola, revisa tu horario', 'Prueba equipo9b')).mensaje === NEG360 && (await AN.mensajeAlDueno(NG, 'push', 'Hola, revisa tu horario', 'Prueba equipo9b')).mensaje === NEG360,
        'el mensaje al dueño no se manda a su propia persona (su negocio y el de su fusionada; desde 0260 lo dice Negocio 360°: «Este negocio es tuyo…»)');
      // aplicarSancion (el camino que sanciona a una persona en la Comunidad): ni a su fusionada ni a sí misma, aunque la llame otro sitio.
      for (const [quien, id] of [['su fusionada', G], ['su propia cuenta', H]]) {
        const m = await D.tx(async (c) => { try { await AP.aplicarSancion(c, { userId: id, ciudad: 'hzl', kind: 'adv', motivo: 'Prueba equipo9b', staffId: H }); return 'se aplicó'; } catch (e) { return String(e.message); } });
        ok(m === 'No te sancionas a ti: esa cuenta es tuya o se juntó con la tuya. Lo decide otra persona del equipo.', `aplicarSancion no sanciona a ${quien}`);
      }
      // 30 nov (revisión de Fable, I1) · Colas › Cambios sensibles y reclamos: ni aplicar ni rechazar lo de su persona.
      const CAMBIO = 'Este cambio es sobre tu persona (tu cuenta o una que se juntó con la tuya): lo decide otra persona del equipo.';
      // 30 nov (0260) · El caso de un negocio suyo (transferir NH) lo rechaza antes abrir(): «Este caso es de un negocio tuyo…» (equipo9b2).
      const CASO = 'Este caso es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.';
      ok((await ACO.decidirCambio(QC.borrar, false, 'Prueba equipo9b')).mensaje === CAMBIO && (await ACO.decidirCambio(QC.fusionar, false, 'Prueba equipo9b')).mensaje === CAMBIO
        && (await ACO.decidirCambio(QC.hacia, true, 'Prueba equipo9b')).mensaje === CAMBIO && (await ACO.decidirCambio(QC.suyo, false, 'Prueba equipo9b')).mensaje === CASO,
        'Colas no decide un cambio sensible sobre su persona (borrar su cuenta, fusionar otra hacia la suya, transferir hacia ella o un negocio suyo; aplicar ni rechazar)');
      const RECL = 'Este reclamo es tuyo, o el negocio es tuyo (tu cuenta o una que se juntó con la tuya): lo decide otra persona del equipo.';
      ok((await ACO.decidirReclamo(QR.suyo, true, 'Prueba equipo9b')).mensaje === RECL && (await ACO.decidirReclamo(QR.deSuNegocio, false, 'Prueba equipo9b')).mensaje === CASO,
        'Colas no decide un reclamo de su persona (el suyo, ni el de un negocio suyo)');
      const TRF = 'El negocio es tuyo o el nuevo dueño eres tú (tu cuenta o una que se juntó con la tuya): la transferencia la pide otra persona del equipo.';
      ok((await AN.pedirTransferencia(NV, `+1${await telDe(H)}`, 'Prueba equipo9b')).mensaje === TRF && (await AN.pedirTransferencia(NH, `+1${await telDe(V)}`, 'Prueba equipo9b')).mensaje === NEG360,
        'Negocios 360° no pide transferir hacia ella ni un negocio suyo');
      // (revisión de Fable, I2) · La sanción de repartidor y el dinero.
      const REPA = 'Esa cuenta de repartidor es tuya, o se juntó con la tuya: lo decide otra persona del equipo.';
      ok((await ARP.dlvSancionar(H, 'aviso', '0', 'Prueba equipo9b', null)).mensaje === REPA && (await ARP.dlvLevantar(DSH, 'Prueba equipo9b')).mensaje === REPA,
        'la sanción de repartidor de su persona: ni sancionarse ni levantarse la suspensión');
      const DEV = 'Ese dinero es para tu cuenta, o para una que se juntó con la tuya: la devolución la hace otra persona del equipo.';
      ok((await ATX.devolverTx(OPH, '5', 'Prueba equipo9b', crypto.randomUUID(), 0)).mensaje === DEV && (await ASO.sopDevolver(TKH, '5', crypto.randomUUID(), 'Te devolvemos lo de tu pedido', null)).mensaje === DEV,
        'no se devuelve dinero a sí misma (Transacciones › Devolver y Soporte › Resolver y devolver)');
      // 30 nov (tercera revisión de Fable, I1/I2) · Colas › Ayuda (resolver, con o sin dinero, reponer, la posible estafa) y «Devolver otra vez», sin excepción.
      const AYUDA = 'Esta ayuda es tuya (de tu cuenta o de una que se juntó con la tuya): la resuelve otra persona del equipo.';
      for (const [quien, x] of [['su fusionada', AY.G], ['su propia cuenta', AY.H]]) {
        ok((await ACO.decidirSop(x.sop, 'Revisamos tu pedido con el negocio', null, null)).mensaje === AYUDA, `Colas › Ayuda no resuelve la ayuda de ${quien} («Resolver con un mensaje»)`);
        ok((await ACO.decidirSop(x.sop, 'Revisamos tu pedido: te devolvemos lo de esos platos', '5', crypto.randomUUID())).mensaje === AYUDA, `Colas › Ayuda no le devuelve dinero a ${quien} («Resolver y devolver»)`);
        ok((await ACO.reponerSop(x.sop, 'Hablamos con el negocio: te reponen lo que faltó')).mensaje === AYUDA, `Colas › Ayuda no repone el pedido de ${quien} («Resolver y reponer»)`);
        ok((await ACO.decidirEstafa(x.estafa, 'sin_accion', 'Revisamos las fotos y lo publicado')).mensaje === AYUDA && (await ACO.decidirEstafa(x.estafa, 'sancion', 'Revisamos las fotos y lo publicado')).mensaje === AYUDA
          && (await ACO.pausaEstafa(x.estafa, true, 'Mientras lo revisamos')).mensaje === AYUDA, `Posible estafa: ni decide ni pausa la ayuda de ${quien} («Sanción», «Sin acción», «Pausar»)`);
        ok((await ATX.devolverOtraVezTx(x.al, 'Prueba equipo9b')).mensaje === DEV, `«Devolver otra vez» no le devuelve a ${quien} (unos boletos cuya devolución falló)`);
      }
      // 30 nov (cuarta revisión de Fable, I1/I2/M2) · Disputas, daños de rentas y «Elegir cuál vale»: tampoco lo suyo.
      const DISP = 'Esa disputa es de un cobro tuyo (de tu cuenta o de una que se juntó con la tuya): la decide otra persona del equipo.';
      const RENTA = 'Esa renta es tuya (de tu cuenta o de una que se juntó con la tuya): el daño lo decide otra persona del equipo.';
      const VALE = 'Ese dinero es de tu cuenta, o de una que se juntó con la tuya: cuál vale lo decide otra persona del equipo.';
      for (const [quien, x] of [['su fusionada', AY.G], ['su propia cuenta', AY.H]]) {
        ok((await ACO.decidirDisputa(x.disp, 'aceptar', 'Prueba equipo9b: el pedido no llegó')).mensaje === DISP && (await ACO.decidirDisputa(x.disp, 'responder', 'The customer received the order as shown in the timeline.')).mensaje === DISP,
          `Disputas: ni «Responder» ni «Aceptar» la de un cobro de ${quien}`);
        ok((await ACO.decidirRenta(x.renta, { asunto: 'dano', monto: '0' }, 'Prueba equipo9b')).mensaje === RENTA && (await ACO.decidirRenta(x.renta, { asunto: 'dano', monto: '20' }, 'Prueba equipo9b')).mensaje === RENTA,
          `Daño de renta: ni «Descontar» ni «No descontar» la renta de ${quien}`);
        ok((await AK.alertaDecidir(x.rev, 'ninguno', 'Prueba equipo9b')).mensaje === VALE, `«Elegir cuál vale» no decide el dinero de ${quien} (la revisión de la pasarela de su devolución)`);
      }
      const rd = await RN.resolverDano(AY.H.rnum, { asunto: 'dano', cents: 0 }, H);
      ok(!rd.ok && rd.msg?.es === RENTA && rd.msg?.en === 'That rental is yours (from your account or one merged with yours): another team member decides the damage.',
        `rentas.ts › resolverDano tampoco libera el depósito de su propia renta (la segunda capa, antes del update)${rd.ok || rd.msg?.es !== RENTA ? ` (${JSON.stringify(rd)})` : ''}`);
      // 30 nov (revisión final de Fable, I1) · Crecimiento › Promotores: nadie del equipo se nombra promotor (el código le daría las recompensas).
      const PROM = 'Ese teléfono es de tu cuenta, o de una que se juntó con la tuya: como promotor te nombra otra persona del equipo.';
      ok((await ACR.promotorNombrar(`+1${await telDe(H)}`, 'hzl', 'Prueba equipo9b')).mensaje === PROM, 'Crecimiento › Promotores no la nombra promotora a sí misma (su propio teléfono)');
      // En inglés (cookie tl_lang=en).
      SESION.lang = 'en';
      ok((await AU.sancionar(G, 'adv', 'Prueba equipo9b')).mensaje === 'It’s your account, or one merged with yours: another team member does it.'
        && (await AG.usrAjustarPuntos(G, 'c', '10', 'Prueba equipo9b')).mensaje === 'Nobody adjusts their own points (or those of an account merged with theirs).'
        && (await AC.decidirApel(QAG, 'lifted', 'Prueba equipo9b')).mensaje === 'It’s your appeal (from your account or one merged with yours): another team member decides it.'
        && (await AC.decidirRepUsr(QRG, 'sin_accion', 'Prueba equipo9b')).mensaje === 'It’s a report about you (your account or one merged with yours): another team member decides it.'
        && (await ACO.decidirSop(AY.H.sop, 'Revisamos tu pedido con el negocio', null, null)).mensaje === 'This help request is yours (from your account or one merged with yours): another team member resolves it.'
        && (await ATX.devolverOtraVezTx(AY.G.al, 'Prueba equipo9b')).mensaje === 'That money goes to your account, or one merged with yours: another team member makes the refund.'
        && (await ACO.decidirDisputa(AY.H.disp, 'aceptar', 'Prueba equipo9b: el pedido no llegó')).mensaje === 'That dispute is about a charge of yours (from your account or one merged with yours): another team member decides it.'
        && (await ACO.decidirRenta(AY.G.renta, { asunto: 'dano', monto: '0' }, 'Prueba equipo9b')).mensaje === 'That rental is yours (from your account or one merged with yours): another team member decides the damage.'
        && (await AK.alertaDecidir(AY.H.rev, 'ninguno', 'Prueba equipo9b')).mensaje === 'That money belongs to your account, or one merged with yours: another team member decides which one counts.'
        && (await ACR.promotorNombrar(`+1${await telDe(H)}`, 'hzl', 'Prueba equipo9b')).mensaje === 'That phone belongs to your account, or one merged with yours: another team member names you as a promoter.', 'los mensajes en inglés');
      SESION.lang = 'es';
      const despues = await cuantas();
      ok(JSON.stringify(antes) === JSON.stringify(despues), `nada se guardó: ni sanciones, auditoría, puntos, monedas, notas, pedidos, mensajes, devoluciones, notas de alertas, ayudas ni pedidos repuestos de Hilda (${JSON.stringify(despues)})`);
      ok((await q1(`select status from appeals where id = $1::bigint`, [APG])).status === 'open' && (await q1(`select count(*)::int as n from queue_items where id = any($1::bigint[]) and status = 'open'`, [[QRG, QC.borrar, QC.fusionar, QC.hacia, QC.suyo, QR.suyo, QR.deSuNegocio, AY.H.sop, AY.H.estafa, AY.G.sop, AY.G.estafa, AY.H.disp, AY.G.disp, AY.H.renta, AY.G.renta]])).n === 15
        && (await q1(`select lifted_at is null as v from driver_sanctions where id = $1::bigint`, [DSH])).v, 'la apelación, el reporte, los cambios, los reclamos, las ayudas, las disputas, los daños y su suspensión de repartidor siguen como estaban, para otra persona del equipo');
      // Control: un cambio sobre otra persona sí lo decide (lo rechaza; nada se aplica).
      const rc = await ACO.decidirCambio(QC.control, false, 'Prueba equipo9b (control)');
      ok(rc.ok, `control: Hilda rechaza el pedido de borrar la cuenta de Vero (${rc.mensaje})`);
      // Control: con otra persona sí se hace (y Karla sí decide el reporte sobre Gabi; se vuelve a abrir para la pantalla).
      const rv = await AG.usrAjustarPuntos(V, 'c', '1', 'Prueba equipo9b (control)');
      ok(rv.ok, `control: Hilda ajusta los puntos de Vero (${rv.mensaje})`);
      const rp = await ACR.promotorNombrar(`+1${await telDe(V)}`, 'hzl', 'Prueba equipo9b (control)');
      ok(rp.ok && /^Listo: su código es [A-Z]+\d{2}\.$/.test(rp.mensaje), `control: Hilda sí nombra promotora a Vero (${rp.mensaje})`);
    }

    // ── 3 · «Me sirvió» cruzado con dos conexiones ──
    if (corre('3')) {
      console.log(`3 · Dos «Me sirvió» cruzados a la vez (lib/puntos.ts${REF ? ` de ${REF}` : ''})`);
      const P = REF ? cargarApp('apps/web/lib/puntos.ts', { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': STUBS['apps/web/lib/avisos.ts'] }, { ref: REF })
        : cargarApp('apps/web/lib/puntos.ts', { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': STUBS['apps/web/lib/avisos.ts'] });
      const A = await cuenta('Ana', 'Responde'), B = await cuenta('Beto', 'Responde'), X = await cuenta('Ximena', 'Pregunta'), Y = await cuenta('Yoel', 'Pregunta');
      const P1 = await post(X), P2 = await post(Y);
      const cA1 = await coment(P1, A), cB1 = await coment(P1, B), cA2 = await coment(P2, A), cB2 = await coment(P2, B);
      // Lo de antes: la mejor respuesta de P1 es la de Ana; la de P2, la de Beto (con sus puntos).
      await D.tx((c) => P.puntosMejorRespuesta(c, { post: P1, asker: X, antes: null, ahora: cA1, autor: A }));
      await D.tx((c) => P.puntosMejorRespuesta(c, { post: P2, asker: Y, antes: null, ahora: cB2, autor: B }));
      const pts = async (u, ref) => Number((await q1(`select coalesce(sum(delta), 0)::int as n from points_entries where user_id = $1 and ref_kind = 'com_best' and ref_id = $2`, [u, ref])).n);
      ok(await pts(A, `${P1}:${cA1}`) === 10 && await pts(B, `${P2}:${cB2}`) === 10, 'antes: Ana tiene los 10 de P1 y Beto los 10 de P2');
      // Dos conexiones: T1 cambia P1 de Ana a Beto; T2 cambia P2 de Beto a Ana. Cada una se detiene antes de sumar (pts_sumar).
      const ca = new Client({ connectionString: ENT.DBURL }), cb = new Client({ connectionString: ENT.DBURL });
      await ca.connect(); await cb.connect();
      const llego = [false, false], suelta = [], puerta = [new Promise((r) => { suelta[0] = r; }), new Promise((r) => { suelta[1] = r; })];
      const conPuerta = (cl, i) => ({ query: async (s, p) => { if (/pts_sumar/.test(s)) { llego[i] = true; await puerta[i]; } return cl.query(s, p); } });
      const correr = async (cl, i, o) => {
        try { await cl.query('begin'); await P.puntosMejorRespuesta(conPuerta(cl, i), o); await cl.query('commit'); return ''; }
        catch (e) { await cl.query('rollback').catch(() => undefined); return `${e.code ?? ''} ${e.message}`; }
      };
      // Lo que espera cada una (pg_stat_activity: «Lock» y su tipo, p. ej. «advisory» = un candado pts:<cuenta>), para decirlo en la salida.
      const vistos = new Set();
      // (Con el puntos.ts de antes, la segunda espera «transactionid»: una fila que la primera ya escribió al revertir, con pts:<su persona> tomado.)
      const esperaCandado = async (pid) => { const r = await q1(`select wait_event_type as t, wait_event as e from pg_stat_activity where pid = $1`, [pid]); if (r?.t === 'Lock') vistos.add(r.e); return r?.t === 'Lock'; };
      const t1 = correr(ca, 0, { post: P1, asker: X, antes: cA1, ahora: cB1, autor: B }), t2 = correr(cb, 1, { post: P2, asker: Y, antes: cB2, ahora: cA2, autor: A });
      const listos = await (async () => { const t = Date.now(); while (Date.now() - t < 15000) { if ((llego[0] || await esperaCandado(ca.processID)) && (llego[1] || await esperaCandado(cb.processID))) return true; await dormir(50); } return false; })();
      const ambas = llego[0] && llego[1];
      suelta[0](); suelta[1]();
      const [e1, e2] = await Promise.all([t1, t2]);
      await ca.end(); await cb.end();
      ok(listos, `las dos llegaron a sumar o una espera el candado de la otra (${ambas ? 'las dos llegaron a sumar: cada una con el candado de su primera persona' : `una esperó a la otra (${[...vistos].join(', ') || '?'})`})`);
      ok(!e1 && !e2, `dos «Me sirvió» cruzados a la vez no se interbloquean${e1 || e2 ? ` (${(e1 || e2).trim()})` : ''}`);
      ok(await pts(A, `${P1}:${cA1}`) === 0 && await pts(B, `${P1}:${cB1}`) === 10 && await pts(B, `${P2}:${cB2}`) === 0 && await pts(A, `${P2}:${cA2}`) === 10,
        'después: lo de P1 pasó de Ana a Beto y lo de P2 de Beto a Ana, una vez cada uno');
    }

    // ── 4 · La pantalla ──
    if (corre('4')) {
      console.log('4 · La pantalla: Usuarios 360° y Colas, con el candado y sin botones (teléfono 390 y escritorio 1360)');
      const { chromium } = require('playwright');
      const B = ENT.B, OUT = ENT.OUT;
      const br = await chromium.launch(), errores = [];
      const M = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }, DK = { viewport: { width: 1360, height: 900 }, locale: 'es-US' };
      const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
      const entrar = async (p, t) => { await p.goto(B + '/entrar'); await q(`delete from otp_codes where phone = $1`, [`+1${t}`]); const a = await api(p, '/api/cuenta/codigo', { telefono: t }); await api(p, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); };
      const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
      const contiene = (p, t) => espera(async () => (await texto(p)).includes(t));
      const boton = async (p, n) => { const l = p.getByRole('button', { name: n, exact: true }); for (let i = 0; i < await l.count(); i++) if (await l.nth(i).isVisible()) return true; return false; };
      try {
        for (const [cfg, w] of [[M, 390], [DK, 1360]]) {
          const ctx = await br.newContext(cfg), p = await ctx.newPage();
          p.on('pageerror', (e) => errores.push(e.message));
          await entrar(p, await telDe(H));
          await p.goto(B + `/admin/usuarios/${G}`);
          ok(await contiene(p, 'Es tu cuenta, o una que se juntó con la tuya: desde aquí no cambias nada de ella.') && !(await boton(p, 'Sancionar')) && !(await boton(p, 'Agregar nota')),
            `${w} · Usuarios 360° de su fusionada: el candado arriba y ninguna acción`);
          await p.screenshot({ path: `${OUT}eq9b-u360-fusionada-${w}.png`, fullPage: true });
          await p.goto(B + `/admin/usuarios/${H}`);
          ok(await contiene(p, 'Es tu cuenta, o una que se juntó con la tuya: desde aquí no cambias nada de ella.') && !(await boton(p, 'Sancionar')) && !(await boton(p, 'Borrar datos')),
            `${w} · Usuarios 360° de su propia cuenta: el mismo candado y ninguna acción`);
          await p.screenshot({ path: `${OUT}eq9b-u360-propia-${w}.png`, fullPage: true });
          await p.goto(B + `/admin/usuarios/${H}?tab=comunidad&sub=pym`);
          ok(await contiene(p, 'PUNTOS Y RANGO') && !(await boton(p, 'Ajustar puntos')) && !(await boton(p, 'Ajustar monedas')), `${w} · Comunidad › Puntos y monedas de su cuenta: sin ajustar`);
          await p.goto(B + `/admin/colas?caso=${QAG}`); await p.getByText('LO QUE ESCRIBIÓ').first().waitFor();
          ok(await contiene(p, 'Es tu apelación (de tu cuenta o de una que se juntó con la tuya): la decide otra persona del equipo.') && !(await boton(p, 'Levantar')) && !(await boton(p, 'Mantener')),
            `${w} · Colas › la apelación de su fusionada: el candado y sin «Levantar» ni «Mantener»`);
          await p.screenshot({ path: `${OUT}eq9b-apel-fusionada-${w}.png`, fullPage: true });
          await p.goto(B + `/admin/colas?caso=${QRG}`);
          ok(await contiene(p, 'Es un reporte sobre ti (tu cuenta o una que se juntó con la tuya): lo decide otra persona del equipo.') && !(await boton(p, 'Sancionar')) && !(await boton(p, 'Sin acción')),
            `${w} · Colas › el reporte sobre su fusionada: el candado y sin «Sin acción» ni «Sancionar»`);
          await p.screenshot({ path: `${OUT}eq9b-repusr-fusionada-${w}.png`, fullPage: true });
          await p.goto(B + `/admin/colas?caso=${QC.borrar}`);
          ok(await contiene(p, 'Este cambio es sobre tu persona (tu cuenta o una que se juntó con la tuya): lo decide otra persona del equipo.') && !(await boton(p, 'Aplicar cambio')) && !(await boton(p, 'Rechazar')),
            `${w} · Colas › el pedido de borrar su cuenta: el candado y sin «Aplicar cambio» ni «Rechazar»`);
          await p.screenshot({ path: `${OUT}eq9b-cambio-propio-${w}.png`, fullPage: true });
          await p.goto(B + `/admin/colas?caso=${QR.deSuNegocio}`);
          ok(await contiene(p, 'Este reclamo es tuyo, o el negocio es tuyo (tu cuenta o una que se juntó con la tuya): lo decide otra persona del equipo.') && !(await boton(p, 'Aplicar cambio')) && !(await boton(p, 'Rechazar')),
            `${w} · Colas › el reclamo de su negocio: el candado y sin botones`);
          await p.screenshot({ path: `${OUT}eq9b-reclamo-propio-${w}.png`, fullPage: true });
          await p.goto(B + `/admin/repartidores/${H}`);
          ok(await contiene(p, 'Esa cuenta de repartidor es tuya, o se juntó con la tuya: lo decide otra persona del equipo.') && !(await boton(p, 'Sancionar')) && !(await boton(p, 'Levantar')),
            `${w} · el 360° de su cuenta de repartidor: el candado y sin «Sancionar» ni «Levantar»`);
          await p.screenshot({ path: `${OUT}eq9b-repartidor-propio-${w}.png`, fullPage: true });
          // 30 nov (tercera revisión de Fable) · Colas › Ayuda, Transacciones y Soporte: lo suyo, con el candado y sin resolver ni devolver.
          await p.goto(B + `/admin/colas?caso=${AY.H.sop}`);
          ok(await contiene(p, 'Esta ayuda es tuya (de tu cuenta o de una que se juntó con la tuya): la resuelve otra persona del equipo.') && !(await boton(p, 'Resolver con un mensaje'))
            && !(await boton(p, 'Resolver y reponer')) && !(await boton(p, 'Resolver y devolver')), `${w} · Colas › la ayuda de su persona: el candado y sin botones`);
          await p.screenshot({ path: `${OUT}eq9b-ayuda-propia-${w}.png`, fullPage: true });
          await p.goto(B + `/admin/transacciones?q=${AY.H.num}`);
          ok(await contiene(p, 'Las operaciones tuyas (o de una cuenta que se juntó con la tuya) salen sin «Devolver»: la devolución la hace otra persona del equipo.') && !(await boton(p, 'Devolver')),
            `${w} · Transacciones › su pedido: el candado y sin «Devolver»`);
          await p.screenshot({ path: `${OUT}eq9b-tx-propia-${w}.png`, fullPage: true });
          await p.goto(B + `/admin/soporte?caso=${TKH}`);
          ok(await contiene(p, 'Ese dinero es para tu cuenta, o para una que se juntó con la tuya: la devolución la hace otra persona del equipo.') && !(await boton(p, 'Resolver y devolver')),
            `${w} · Soporte › su caso: el candado y sin «Resolver y devolver»`);
          await p.screenshot({ path: `${OUT}eq9b-soporte-propio-${w}.png`, fullPage: true });
          // 30 nov (cuarta revisión de Fable) · Colas › Disputas y Daños de rentas, y las alertas del dinero: lo suyo, con el candado y sin decidir.
          await p.goto(B + `/admin/colas?caso=${AY.H.disp}`);
          ok(await contiene(p, 'Esa disputa es de un cobro tuyo (de tu cuenta o de una que se juntó con la tuya): la decide otra persona del equipo.') && !(await boton(p, 'Responder con evidencia'))
            && !(await boton(p, 'Aceptar devolución')), `${w} · Colas › la disputa de un cobro suyo: el candado y sin botones`);
          await p.screenshot({ path: `${OUT}eq9b-disputa-propia-${w}.png`, fullPage: true });
          await p.goto(B + `/admin/colas?caso=${AY.H.renta}`);
          ok(await contiene(p, 'Esa renta es tuya (de tu cuenta o de una que se juntó con la tuya): el daño lo decide otra persona del equipo.') && !(await boton(p, 'Decidir el daño')), `${w} · Colas › el daño de su renta: el candado y sin botones`);
          await p.screenshot({ path: `${OUT}eq9b-renta-propia-${w}.png`, fullPage: true });
          await p.goto(B + `/admin/planes?tab=ing`);
          // La fila de SU alerta (otras pruebas dejan alertas que sí se deciden: los botones se miran en su fila, no en la página). Estas alertas de prueba no
          // tienen con qué ofrecer los botones a nadie (sin consulta viva ni boletos); que no salen sobre lo suyo lo fija el guardián.
          const fila = p.locator('div', { hasText: `Revisión de la pasarela ${TAG}` }).filter({ has: p.getByRole('button') }).last();
          ok(await contiene(p, `Revisión de la pasarela ${TAG}`) && (await fila.innerText()).includes('Ese dinero es de tu cuenta, o de una que se juntó con la tuya: lo decide otra persona del equipo.')
            && !(await fila.getByRole('button', { name: 'Elegir cuál vale' }).count()) && !(await fila.getByRole('button', { name: 'Devolver otra vez' }).count()),
            `${w} · las alertas del dinero: lo suyo sin «Elegir cuál vale» ni «Devolver otra vez» (y lo dice en su alerta)`);
          await p.getByText(`Revisión de la pasarela ${TAG}`).first().scrollIntoViewIfNeeded();
          await p.screenshot({ path: `${OUT}eq9b-alertas-propias-${w}.png`, fullPage: false });
          await ctx.close();
        }
        // Control: Karla ve los botones en el reporte sobre Gabi (no es de su persona).
        const ctx = await br.newContext(DK), p = await ctx.newPage();
        await entrar(p, await telDe(K));
        await p.goto(B + `/admin/colas?caso=${QRG}`);
        ok(await espera(() => boton(p, 'Sancionar')) && await boton(p, 'Sin acción') && !(await texto(p)).includes('Es un reporte sobre ti'), 'control: Karla ve «Sin acción» y «Sancionar» en el reporte sobre Gabi');
        await p.goto(B + `/admin/colas?caso=${QR.suyo}`);
        ok(await espera(() => boton(p, 'Rechazar')) && !(await texto(p)).includes('Este reclamo es tuyo'), 'control: Karla ve «Aplicar cambio» y «Rechazar» en el reclamo de Hilda (no es de su persona)');
        await p.goto(B + `/admin/colas?caso=${AY.H.sop}`);
        ok(await espera(() => boton(p, 'Resolver con un mensaje')) && await boton(p, 'Resolver y devolver') && !(await texto(p)).includes('Esta ayuda es tuya'), 'control: Karla ve «Resolver con un mensaje» y «Resolver y devolver» en la ayuda de Hilda');
        await p.goto(B + `/admin/transacciones?q=${AY.H.num}`);
        ok(await espera(() => boton(p, 'Devolver')) && !(await texto(p)).includes('Las operaciones tuyas'), 'control: Karla ve «Devolver» en el pedido de Hilda');
        await p.goto(B + `/admin/soporte?caso=${TKH}`);
        ok(await espera(() => boton(p, 'Resolver y devolver')) && !(await texto(p)).includes('Ese dinero es para tu cuenta'), 'control: Karla ve «Resolver y devolver» en el caso de Soporte de Hilda');
        await p.goto(B + `/admin/soporte?caso=${TKD}`);
        ok(await contiene(p, 'El banco tiene una disputa de este cobro: no se devuelve nada hasta que la cierre.') && !(await boton(p, 'Resolver y devolver')), 'S-98: con el cobro en disputa, Karla no ve «Resolver y devolver» y la pantalla dice por qué');
        await p.goto(B + `/admin/colas?caso=${AY.H.disp}`);
        ok(await espera(() => boton(p, 'Aceptar devolución')) && await boton(p, 'Responder con evidencia') && !(await texto(p)).includes('Esa disputa es de un cobro tuyo'), 'control: Karla ve «Responder» y «Aceptar» en la disputa de Hilda');
        await p.goto(B + `/admin/colas?caso=${AY.H.renta}`);
        ok(await espera(() => boton(p, 'Decidir el daño')) && !(await texto(p)).includes('Esa renta es tuya'), 'control: Karla ve «Decidir el daño» en la renta de Hilda');
        await p.goto(B + `/admin/planes?tab=ing`);
        ok(await contiene(p, `Revisión de la pasarela ${TAG}`) && !(await texto(p)).includes('Ese dinero es de tu cuenta, o de una que se juntó con la tuya: lo decide otra persona del equipo.'), 'control: en las alertas de Karla, lo de Hilda no sale como suyo');
        await ctx.close();
        ok(!errores.length, `sin errores en la página${errores.length ? `: ${errores.slice(0, 3).join(' | ')}` : ''}`);
      } finally { await br.close(); }
    }
  } finally {
    // Lo abierto de la prueba se cierra (nada se borra): la apelación, el reporte y el rol de las dos.
    await q(`update queue_items set status = 'decided', decision = 'prueba', reason = 'equipo9b', decided_at = now() where id = any($1::bigint[]) and status = 'open'`,
      [[QAG, QRG, QAH, ...Object.values(QC), ...Object.values(QR), AY.H.sop, AY.H.estafa, AY.G.sop, AY.G.estafa, AY.H.disp, AY.G.disp, AY.H.renta, AY.G.renta]]).catch(() => undefined);
    await q(`update disputes set status = 'won', closed_at = now(), updated_at = now() where id = any($1::bigint[]) and status = 'needs_response'`, [[AY.H.dp, AY.G.dp]]).catch(() => undefined);
    await q(`update rentals set damage_status = 'waived', updated_at = now() where id = any($1::bigint[]) and damage_status = 'disputed'`, [[AY.H.rid, AY.G.rid]]).catch(() => undefined);
    await q(`update help_requests set status = 'resolved', resolution = 'equipo9b', resolved_at = now(), resolved_by = $1, closed_by = 'admin' where id = any($2::bigint[]) and status <> 'resolved'`, [K, [AY.H.h, AY.G.h]]).catch(() => undefined);
    await q(`insert into money_alert_notes (alert_id, action, staff_id, note) select x::bigint, 'resuelta', $1::uuid, 'equipo9b: prueba' from unnest($2::text[]) x`, [K, [AY.H.al, AY.G.al, AY.H.rev, AY.G.rev]]).catch(() => undefined);
    await q(`update sensitive_changes set status = 'rejected', decided_by = $1, decided_at = now(), decision_reason = 'equipo9b' where reason = $2 and status = 'pending'`, [K, `Prueba ${TAG}`]).catch(() => undefined);
    await q(`update claims set status = 'rejected', decided_by = $1, decided_at = now(), reason = 'equipo9b' where business_id = any($2::text[]) and status = 'pending'`, [K, [NH, NV]]).catch(() => undefined);
    await q(`update driver_sanctions set lifted_at = now(), lifted_by = $1, lift_reason = 'equipo9b' where id = $2::bigint and lifted_at is null`, [K, DSH]).catch(() => undefined);
    await q(`update delivery_drivers set status = 'removed', removed_at = now(), removed_reason = 'equipo9b' where user_id = $1 and status <> 'removed'`, [H]).catch(() => undefined);
    await q(`update support_cases set status = 'resolved', resolved_by = 'staff', resolved_at = now() where number = $1 and status <> 'resolved'`, [TKH]).catch(() => undefined);
    await q(`update businesses set status = 'closed' where id = any($1::text[]) and status <> 'closed'`, [[NH, NG, NV]]).catch(() => undefined);
    await q(`update promo_codes set retired_at = now(), retired_by = $1, retired_reason = 'equipo9b' where promoter_user_id = $2 and retired_at is null`, [K, V]).catch(() => undefined);
    await q(`update users set is_promoter = false where id = $1`, [V]).catch(() => undefined);
    await q(`update staff_members set status = 'removed' where user_id = any($1::uuid[])`, [[H, K]]).catch(() => undefined);
    await q(`update sessions set signed_out_at = now() where user_id = any($1::uuid[]) and signed_out_at is null`, [[H, K]]).catch(() => undefined);
    await db.end().catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} equipo9b: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error('✗', e.stack || e); process.exit(1); });
