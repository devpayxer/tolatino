// 9b (30 nov, LAUNCH «Fusión 0258: lo que queda», (1) moderar lo suyo, (3) lo de su negocio, Sistema › Equipo y «Tomar» / «Asignar a…»; 0260) · El equipo
// no actúa sobre su propio NEGOCIO ni modera lo SUYO. Un negocio es suyo si su persona (cuenta_que_queda: su cuenta, sus fusionadas en cadena y la cuenta en
// que terminó) es la dueña o es miembro activo con algo del panel (kind 'owner' o alguna parte de panel_access). Hilda (H) es del equipo (Admin) y tiene una
// cuenta fusionada (Gabi, G). Karla (K) es otra Admin; Vero (V), una vecina dueña de negocios.
//   Negocios (ocultos: no salen en ninguna parte): NH (de Hilda), NG (de Gabi, su fusionada), NM (de Vero; Hilda está en su equipo con «Pedidos» del
//   panel), NS (de Vero; Hilda sale en su página sin panel: NO es suyo) y NV (de Vero: control).
//   1. La base (una transacción que se deshace): es_su_negocio (la dueña, su fusionada, el miembro con panel, aunque To'Latino le quitara el acceso; no el
//      que solo sale en la página ni el que se fue), caso_es_de y featured_reglas (no se destaca su propio negocio; Karla sí).
//   2. La app: las acciones REALES del Super Admin (cargadas con pruebas/lib/ts-servidor.cjs; la sesión del equipo, el idioma, los avisos y la caché de Next
//      son dobles): Negocio 360° (hacer: nota, suspender, cierre temporal, categoría, fusión con el otro negocio), Planes, pagos, destacados, patrocinio,
//      liquidación, eventos, «Elegir cuál vale», Colas (decidir, «Tomar», el lote, «Asignar a…», «Tomar siguiente» y quién se ofrece), moderar lo suyo
//      (Comunidad, Contenido, reseñas) y Sistema › Equipo (su propio teléfono, los permisos de su propio rol). Revisión de Fable: El Compa (pausar, levantar
//      la pausa, retirar el número, apagarlo en una conversación), las apelaciones de su negocio (su evento, su negocio como organizador), «Resuelta» y
//      «Resolver a mano» (también cuando la alerta no dice el negocio y es el del pago), la portada de una categoría con la foto de su negocio, la invitada
//      o que pidió entrar al equipo (cuenta) y «Soltar» lo suyo asignado sin repartir. Cada sitio dice su mensaje ES/EN y no guarda nada; con lo de otra
//      persona, la misma acción sí se hace (control).
//   3. La pantalla (teléfono 390 y escritorio 1360): Negocio 360° de su negocio y del negocio donde está en el equipo, Colas › el caso de su negocio y el
//      reporte de su publicación, y Contenido, con el candado y sin acciones; el caso de su negocio que tenía asignado, con «Soltar»; la alerta del dinero
//      de su negocio sin «Resuelta» ni «Resolver a mano» (ni «Me hago cargo»). Karla sí las ve. Capturas eq9b2-*.
//   30 nov (LAUNCH 9b «Fusión 0260: lo que queda», (1); N3, N5): «Me hago cargo» y «Reabrir» sobre la alerta de su negocio, catFotoSuya, «Asignar a…» con un
//   caso que no conoce (texto de abrir(), con un doble de partesDelCaso: la base no deja insertar un tipo sin rama), y las pantallas que todavía ofrecían el
//   botón: la ficha del evento, Organizadores, Liquidaciones, Destacados, Patrocinios, Cupones, Incidencias, El Compa (pausa y número) y Catálogo (la foto
//   de su negocio), con el candado y sin la acción; Karla sí la ve.
//   Revisión de Fable de 33cd4d9: (P1) lo que tiene a su nombre («Me hago cargo» de antes) lo suelta con «Reabrir», y nada más; (P2) la diferencia de la
//   conciliación de NH (recon_diffs.business_id), igual, en el servidor y en Planes › Ingresos; (P3) el patrocinio de un evento de Vero que pagó NH.
//   30 nov (LAUNCH 9b «Fusión 0260: lo que queda», (2); la DECISIÓN TOMADA de REVISION «Soporte de lo tuyo»): Soporte sin dinero. TKN (Ulises, sobre su pedido
//   en NH) y TKP (de Gabi, su fusionada): ni tomar, responder, la nota, resolver, pasar, unir, reabrir, ligar ni ocultar; ligar el caso de Ulises en NV (TKV) a
//   su pedido en NH, tampoco; «Tomar el siguiente caso» los salta; «Soltar» lo que tenía asignado, y nada más. La pantalla (ficha y lista) con el candado y
//   sin acciones, «Soltar» si lo tenía; Karla sí las ve. Capturas eq9b2-soporte-negocio, -soporte-soltar y -soporte-lista.
//   2 dic (revisión de Fable de 326c626, S1-S3): «Resolver y devolver» con las partes enteras (KA: la ayuda ligada es de NH; KC: la clienta del pedido es
//   Hilda); el ticket de TKN en Colas es suyo (caso_partes de la 0265: ni «Tomar», ni «Asignar a…», ni se la ofrece); «Sugerir respuesta con El Compa» no
//   escribe un borrador de lo suyo (el copiloto va con un doble).
//   2 dic (revisión de Fable de b2b309d, T1): la ficha de Colas no ofrece «Sugerir respuesta con El Compa» en la ayuda de su negocio (PH en NH; PM en NM,
//   donde está en su equipo): el servidor (con un doble del copiloto) y la pantalla con el copiloto encendido; Karla sí lo ve.
// Uso: node pruebas/e2e/equipo9b2.cjs [--solo 1,2,3]   (las secciones 1 y 2 no necesitan el servidor; la 3 sí). Al revés: alrevesEquipoNegocio.
const ENT = require('../lib/entorno.cjs');
require('../lib/base-rota.cjs').devolver();
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telefonosLibres } = require('../lib/telefono-libre.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
const iSolo = process.argv.indexOf('--solo');
const SOLO = iSolo < 0 ? null : String(process.argv[iSolo + 1] ?? '').split(',').filter(Boolean);
const corre = (k) => !SOLO || SOLO.includes(k);
let fallas = 0, checks = 0;
// Si algo se queda esperando una promesa que nunca llega, Node se va con 0 a mitad de la prueba: eso es una falla, no un verde.
process.on('beforeExit', () => { console.error(`✗ equipo9b2 no terminó: se quedó esperando algo después de ${checks} comprobaciones (${fallas} en rojo)`); process.exit(1); });
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const RUN = crypto.randomBytes(3).toString('hex'), TAG = `[eq9b2 ${RUN}]`;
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
  'apps/web/lib/avisos.ts': new Proxy({}, { get: () => nada }), // cualquier aviso, sin mandar nada
  'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true },
  'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
};
const COLAS = ['rep', 'repUsr', 'apel', 'medios', 'cambio', 'sop', 'estafa', 'disputa', 'renta', 'vivienda', 'chat', 'rec'];
const equipo = (id, x = {}) => ({ id, first_name: 'Equipo', role: 'admin', roleName: 'Admin', cities: [], ciudadesRol: [], ciudadVista: null, colas: COLAS, puede: () => true, ...x });
const crudo = async (fn) => { const k = await db.connect(); try { await k.query('set session_replication_role = replica'); return await fn(k); } finally { await k.query('set session_replication_role = default').catch(() => undefined); k.release(); } };
// Los mensajes (iguales a los de la app).
const NEG = 'Este negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): desde aquí no cambias nada de él. Lo hace otra persona del equipo; lo tuyo, en tu panel.';
const NEG_H = 'Este negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo hace otra persona del equipo.';
const CASO = 'Este caso es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.';
const TOMAR = 'Este caso es tuyo, o de un negocio tuyo (tu cuenta o una que se juntó con la tuya): no lo tomas ni te lo asignas. Lo decide otra persona del equipo.';
const MIO = 'Es tuyo (lo escribió tu cuenta, o una que se juntó con la tuya): lo decide otra persona del equipo.';
const MIO_C = 'Es tuyo (lo escribió o lo subió tu cuenta, o una que se juntó con la tuya, o es una conversación tuya): lo decide otra persona del equipo.';
const DIN = 'Ese dinero es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.';
const PAT = 'Este patrocinio es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo termina otra persona del equipo.';
const LIQ = 'Esta liquidación es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): la decide otra persona del equipo.';
const EVT = 'Este evento es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo hace otra persona del equipo.';
const APEL = 'Esta apelación es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): la decide otra persona del equipo.';
const DESC = 'Este tipo de caso todavía no dice de quién es: nadie lo decide desde aquí hasta que lo tenga. Avisa al equipo técnico.';
// (Fusión 0260: lo que queda, (1)) Los candados de cada pantalla (iguales a los de la app).
const TUYO = '(eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya)';
const LOCK = {
  org: `Los organizadores que son un negocio tuyo ${TUYO} salen sin acciones: lo hace otra persona del equipo.`,
  liq: `Las liquidaciones de un negocio tuyo ${TUYO} salen sin «Retener» ni «Soltar»: las decide otra persona del equipo.`,
  dest: `Lo de un negocio tuyo ${TUYO} sale sin «Fijar», «Quitar» ni «Retirar»: lo hace otra persona del equipo.`,
  pat: `Los patrocinios de un negocio tuyo ${TUYO} salen sin «Terminar»: lo termina otra persona del equipo.`,
  cup: `Los cupones de un negocio tuyo ${TUYO} salen sin acciones: los decide otra persona del equipo.`,
  inc: `Las incidencias de un negocio tuyo ${TUYO} salen sin «Resolver»: las resuelve otra persona del equipo.`,
  cpa: `Lo de un negocio tuyo ${TUYO} sale sin «Levantar» ni «Retirar»: lo hace otra persona del equipo.`,
};
// (Fusión 0260: lo que queda, (2)) Soporte sin dinero (iguales a los de la app).
const SOP_N = 'Este caso es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo atiende otra persona del equipo.';
const SOP_P = 'Este caso es tuyo (lo abrió tu cuenta o una que se juntó con la tuya, o la operación ligada es tuya): lo atiende otra persona del equipo.';
const SOP_LIGAR = 'Esa operación (o esa ayuda) es tuya o de un negocio tuyo (tu cuenta o una que se juntó con la tuya, o eres su dueño o de su equipo): el caso lo liga otra persona del equipo.';
const SOP_LOCK = `${SOP_N} No lo tomas, ni respondes, ni lo resuelves.`;
const SOP_SOLTAR = 'Lo tienes asignado, pero no lo atiendes tú: suéltalo para que lo tome otra persona del equipo.';
const COP_P = 'Este caso es tuyo (tu cuenta o una que se juntó con la tuya): lo atiende otra persona del equipo; El Compa no te sugiere la respuesta.';
const COP_N = 'Este caso es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo atiende otra persona del equipo; El Compa no te sugiere la respuesta.';
const SOP_LISTA = 'Los casos tuyos o de un negocio tuyo (tu cuenta o una que se juntó con la tuya, o eres su dueño o de su equipo) salen con el candado: los atiende otra persona del equipo.';
const FOTO_CAT = 'Esa foto es de un negocio tuyo (la misma que tiene un negocio del que eres dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): la portada de una categoría la pone otra persona del equipo.';

(async () => {
  // ── Las cuentas y la fusión (la real, lib/datos/fusionar.ts: Gabi en Hilda; la pide Vero y la aprueba Karla, nadie del equipo todavía) ──
  const cuenta = async (n, a) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, $3, 'hzl', 'es', true) returning id::text`, [`+1${tel()}`, n, `${a} ${RUN}`])).id;
  const telDe = async (id) => (await q1(`select phone from users where id = $1`, [id])).phone;
  const H = await cuenta('Hilda', 'Equipo'), G = await cuenta('Gabi', 'Equipo'), K = await cuenta('Karla', 'Equipo'), V = await cuenta('Vero', 'Vecina'), U = await cuenta('Ulises', 'Vecino');
  const mapaTs = cargar('apps/web/lib/datos/mapa.ts', { '../db': D, '../../../../packages/db/mapa-de-datos.json': require(ENT.RAIZ + '/packages/db/mapa-de-datos.json') });
  const F = cargar('apps/web/lib/datos/fusionar.ts', { './mapa': mapaTs });
  // Antes de juntarlas: Gabi escribe una publicación (después será «suya» por la persona) y es dueña de NG.
  const post = async (autor, extra = '') => (await q1(`insert into com_posts (city_id, author_kind, author_user_id, kind, topic, body, lang) values ('hzl', 'user', $1, 'pregunta', 'comida', $2, 'es') returning id::text`,
    [autor, `Dónde venden un buen mangú cerca ${TAG} ${extra} ${crypto.randomBytes(2).toString('hex')}`])).id;
  const PG = await post(G, 'de Gabi');
  const NH = `eq9b2-h-${RUN}`, NG = `eq9b2-g-${RUN}`, NM = `eq9b2-m-${RUN}`, NS = `eq9b2-s-${RUN}`, NV = `eq9b2-v-${RUN}`;
  // Nombres al azar y distintos entre sí (un negocio oculto con nombre parecido entraría a «Posibles duplicados» de otra prueba).
  const nombre = () => Array.from({ length: 2 }, () => Array.from({ length: 7 }, (_, i) => (i % 2 ? 'aeiou' : 'bcdfgjklmnprstvz')[crypto.randomInt(0, i % 2 ? 5 : 16)]).join('')).join(' ');
  const NOM = { h: nombre(), m: nombre(), s: nombre(), v: nombre() };
  await q(`insert into businesses (id, city_id, category_id, name, owner_user_id, status) values ($1, 'hzl', 'NEG-FOOD', $2, $3, 'hidden'),
           ($4, 'hzl', 'NEG-FOOD', $5, $6, 'hidden'), ($7, 'hzl', 'NEG-FOOD', $8, $6, 'hidden'), ($9, 'hzl', 'NEG-FOOD', $10, $6, 'hidden')`,
    [NH, NOM.h, H, NM, NOM.m, V, NS, NOM.s, NV, NOM.v]);
  const r0 = await D.tx((c) => F.fusionar(c, { desde: G, hacia: H, pidio: V, aprobo: K, motivo: `Prueba equipo9b2 ${RUN}`, cambio: null }));
  if (!r0.ok) throw new Error(`la fusión de la prueba no se hizo: ${r0.msg}`);
  // NG: un negocio a nombre de la fusionada (fusionar no deja juntar una cuenta dueña: es lo que la regla cubre por si acaso; se pone a mano, sin disparadores).
  await crudo((k) => k.query(`insert into businesses (id, city_id, category_id, name, owner_user_id, status) values ($1, 'hzl', 'NEG-FOOD', $2, $3, 'hidden')`, [NG, nombre(), G]));
  ok((await q1(`select cuenta_que_queda($1::uuid)::text as r`, [G])).r === H, 'Gabi se fusionó en Hilda (la cuenta que queda es Hilda)');
  // Hilda en el equipo de NM con «Pedidos» del panel (gestión) y en NS solo en la página (sin panel). Las dos entran al equipo de To'Latino (Admin).
  await q(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ($1, $2, 'staff', 'Hilda', '{ord}', 'active'), ($3, $2, 'staff', 'Hilda', '{}', 'active')`, [NM, H, NS]);
  await q(`insert into staff_members (user_id, role, cities, status, added_by) values ($1, 'admin', '{}', 'active', $2), ($2, 'admin', '{}', 'active', $2) on conflict (user_id) do update set role = 'admin', status = 'active'`, [H, K]);
  await q(`insert into staff_mfa_pruebas (phone, note) values ($1, 'equipo9b2 · Hilda'), ($2, 'equipo9b2 · Karla') on conflict do nothing`, [await telDe(H), await telDe(K)]);
  // Lo de la app: un pedido de Ulises en NH (y en NV), con su cobro, una ayuda en «sop», una reseña de Ulises a NH reportada; la cuenta de cobro de NH,
  // un patrocinio, un evento con su liquidación retenida, y una revisión de la pasarela («Elegir cuál vale») de NH. Lo de Hilda que se modera: su
  // publicación (y la de Gabi) reportadas, y una reseña suya a NV reportada.
  const pedido = async (neg) => {
    const o = await q1(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents, details, is_test)
      values ($1, 'order', 'hzl', $2, $3, 'app', gen_random_uuid(), 'confirmed', 1200, 1200, '{}'::jsonb, true) returning id::text, number`, [String(900000000 + crypto.randomInt(0, 99999999)), neg, U]);
    const p = (await q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at)
      values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, 1200, 100, 'captured', now()) returning id::text`, [o.id, U, neg, `pi_fake_eq9b2_${RUN}_${o.number}`])).id;
    const h = (await q1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, status, escalated_by)
      values ('H-' || nextval('help_request_number_seq'), $1::bigint, $2, 'hzl', $3, 'falta', 'reponer', 'escalated', 'user') returning id::text`, [o.id, neg, U])).id;
    const sop = (await q1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('sop', 'help_request', $1, $2, 'hzl') returning id::text`, [h, neg])).id;
    return { op: o.id, num: o.number, p, h, sop };
  };
  const PH = await pedido(NH), PV = await pedido(NV), PM = await pedido(NM);
  const repCom = async (pid) => {
    await q(`insert into content_reports (target_kind, target_id, city_id, reporter_user_id, by_business, reason, note) values ('com_post', $1, 'hzl', $2, false, 'spam', $3)`, [pid, U, TAG]);
    return (await q1(`insert into queue_items (queue, subject_kind, subject_id, city_id, priority) values ('rep', 'com_post', $1, 'hzl', 'normal') returning id::text`, [pid])).id;
  };
  const PHP = await post(H, 'de Hilda'), QPH = await repCom(PHP), QPG = await repCom(PG);
  const PU = await post(U, 'de Ulises'), QPU = await repCom(PU);
  const resena = async (neg, autor) => {
    const id = (await crudo((k) => k.query(`insert into reviews (business_id, city_id, user_id, src, stars, body, lang, answers, facts, rec, status) values ($1, 'hzl', $2, 'vis', 2, $3, 'es', '{}', '{}', '{}', 'visible') returning id::text`,
      [neg, autor, `Me atendieron tarde y frío ${TAG} ${crypto.randomBytes(2).toString('hex')}`]))).rows[0].id;
    const qq = (await q1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('rep', 'review', $1, $2, 'hzl') returning id::text`, [id, neg])).id;
    return { id, q: qq };
  };
  const RNH = await resena(NH, U), RHV = await resena(NV, H);
  await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated) values ($1, $2, 'enabled', true, true, '[]'::jsonb, '4321', true)`, [NH, `acct_sim_${NH}`]);
  const PAT_ID = (await crudo((k) => k.query(`insert into sponsorships (business_id, category_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, auto_renew)
    values ($1, 'NEG-FOOD', 'hzl', now() - interval '1 day', now() + interval '6 days', 'week', 'activo', 1500, $2, false) returning id::text`, [NH, H]))).rows[0].id;
  const EV = await crudo(async (k) => {
    const e = (await k.query(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at)
      values ($1, 'hzl', $2, 'noche', '{"es":"Prueba eq9b2","en":"Test eq9b2"}'::jsonb, current_date - 10, 1200, 1320, 'tickets', 'done', now()) returning id::text`, [`eq9b2-${RUN}`, NH])).rows[0].id;
    const f = (await k.query(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date) values ($1::bigint, 'hzl', ((now() at time zone 'America/New_York')::date - 10 + time '20:00') at time zone 'America/New_York', ((now() at time zone 'America/New_York')::date - 10 + time '22:00') at time zone 'America/New_York', ((now() at time zone 'America/New_York')::date - 10 + time '20:00') at time zone 'America/New_York', (now() at time zone 'America/New_York')::date - 10) returning id::text`, [e])).rows[0].id;
    const s = (await k.query(`insert into event_settlements (event_date_id, event_id, business_id, city_id, pay_on, status, hold_kind, hold_note, held_at, idem_key, gross_cents, base_cents, net_cents)
      values ($1::bigint, $2::bigint, $3, 'hzl', current_date + 3, 'held', 'admin', 'Prueba eq9b2', now(), 'evt-liq-' || $1, 5000, 4500, 4500) returning id::text`, [f, e, NH])).rows[0].id;
    return { e, f, s };
  });
  const rf = (await q1(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key, last_error) values ($1::bigint, 500, 'boletos', 'buyer', 'failed', $2, 'stripe:expired_or_canceled_card') returning id::text`,
    [PH.p, `eq9b2-${RUN}~fallida-1`])).id;
  const REV = (await q1(`insert into money_alerts (kind, subject_id, business_id, city_id, amount_cents, detail) values ('gateway_review', $1, $2, 'hzl', 500, $3::jsonb) returning id::text`,
    [`refunds:${rf}`, NH, JSON.stringify({ es: `Revisión de la pasarela ${TAG}`, en: `Gateway review ${TAG}` })])).id;
  // «Tomar siguiente»: un caso de vivienda de NH, el más viejo de todos contra su plazo (sale primero para quien lo puede tomar).
  const QVIV = (await q1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, opened_at) values ('vivienda', 'business', $1, $1, 'hzl', now() - interval '9 years') returning id::text`, [NH])).id;
  const asignado = async (id) => (await q1(`select assigned_to::text as a from queue_items where id = $1::bigint`, [id])).a;
  // (Revisión de Fable de 0260, M1-M4 y M12b) El Compa en NH: una pausa (la puso Karla), un número conectado (lo conectó Karla) y una conversación de Ulises
  // con NH en «Mensajes reportados». Dos apelaciones de Vero: un evento de NM (Hilda está en su equipo) y NH como organizador. Una alerta de una devolución
  // fallida de un pedido de NH que no dice el negocio (es el del pago). Y una foto que Hilda subió como suya y que es la misma (sha256) que una de NH.
  const PAUSA = (await q1(`insert into compa_pauses (scope, business_id, reason, paused_by) values ('business', $1, $2, $3) returning id::text`, [NH, `Prueba ${TAG}`, K])).id;
  const NUM = (await crudo((k) => k.query(`insert into compa_channel_numbers (channel, provider, address, business_id, city_id, reason, added_by) values ('sms', 'sim', $1, $2, 'hzl', $3, $4) returning id::text`,
    [`+1${tel()}`, NH, `Prueba ${TAG}`, K]))).rows[0].id;
  const HILO = (await q1(`insert into chat_threads (user_id, business_id, city_id) values ($1::uuid, $2, 'hzl') returning id::text`, [U, NH])).id;
  const QCH = (await q1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('chat', 'chat_thread', $1, $2, 'hzl') returning id::text`, [HILO, NH])).id;
  const EVM = (await crudo((k) => k.query(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at)
    values ($1, 'hzl', $2, 'noche', '{"es":"Prueba eq9b2 m","en":"Test eq9b2 m"}'::jsonb, current_date - 10, 1200, 1320, 'tickets', 'done', now()) returning id::text`, [`eq9b2-m-${RUN}`, NM]))).rows[0].id;
  const apelacion = async (kind, target) => {
    const a = (await crudo((k) => k.query(`insert into appeals (user_id, target_kind, target_id, text) values ($1, $2, $3, 'No hicimos nada malo con esto, por favor revísenlo otra vez') returning id::text`, [V, kind, target]))).rows[0].id;
    return { a, q: (await q1(`insert into queue_items (queue, subject_kind, subject_id, city_id, priority) values ('apel', 'appeal', $1, 'hzl', 'normal') returning id::text`, [a])).id };
  };
  const APEV = await apelacion('event', EVM), AORG = await apelacion('evt_org', NH);
  const rf2 = (await q1(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key, last_error) values ($1::bigint, 300, 'boletos', 'buyer', 'failed', $2, 'stripe:expired_or_canceled_card') returning id::text`,
    [PH.p, `eq9b2-${RUN}~fallida-2`])).id;
  const ALF = (await q1(`insert into money_alerts (kind, subject_id, city_id, amount_cents, detail) values ('refund_failed', $1, 'hzl', 300, $2::jsonb) returning id::text`,
    [rf2, JSON.stringify({ es: `Devolución fallida ${TAG}`, en: `Failed refund ${TAG}` })])).id;
  const SHA = crypto.randomBytes(32).toString('hex');
  // (P3) Un evento de Vero (NV) con un patrocinio que pagó NH (event_sponsorships.business_id: a quien vuelve lo no usado).
  const PATE = await crudo(async (k) => {
    const e = (await k.query(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at)
      values ($1, 'hzl', $2, 'noche', $3::jsonb, current_date - 10, 1200, 1320, 'tickets', 'done', now()) returning id::text`, [`eq9b2-v-${RUN}`, NV, JSON.stringify({ es: `Patrocinado ${TAG}`, en: `Sponsored ${TAG}` })])).rows[0].id;
    return (await k.query(`insert into event_sponsorships (event_id, business_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id)
      values ($1::bigint, $2, 'hzl', now() - interval '1 day', now() + interval '6 days', 'week', 'activo', 1500, $3) returning id::text`, [e, NH, H])).rows[0].id;
  });
  // (P2) La conciliación de un día viejo (fuera de los 14 de la lista: no le cambia el día a otra prueba) con una diferencia de un pago de NH.
  const DIA = (await q1(`select to_char(current_date - 45, 'YYYY-MM-DD') as d`)).d, DK = `payment_intent:falta_en_libro:pi_eq9b2_${RUN}`;
  {
    const c = await db.connect();
    try {
      await c.query('begin');
      const run = (await c.query(`insert into recon_runs (day, mode, status, por, actor_id, diffs, diff_cents, started_at) values ($1::date, 'simulador', 'diferencias', 'equipo', $2, 1, 500, now()) returning id::text`, [DIA, K])).rows[0].id;
      await c.query(`insert into recon_diffs (run_id, day, kind, problem, diff_key, stripe_id, business_id, city_id, stripe_cents, diff_cents, stripe_status)
        values ($1::bigint, $2::date, 'payment_intent', 'falta_en_libro', $3, $4, $5, 'hzl', 500, 500, 'succeeded')`, [run, DIA, DK, `pi_eq9b2_${RUN}`, NH]);
      await c.query('commit');
    } catch (e) { await c.query('rollback').catch(() => undefined); throw e; } finally { c.release(); }
  }
  const FOTO = await crudo(async (k) => {
    await k.query(`insert into media (owner_kind, owner_id, url, uploaded_by, status, sha256) values ('business', $1, $2, $3::uuid, 'visible', $4)`, [NH, `/medios/n/eq9b2-${RUN}-negocio.jpg`, H, SHA]);
    return (await k.query(`insert into media (owner_kind, owner_id, url, uploaded_by, status, sha256) values ('user', $1, $2, $3::uuid, 'visible', $4) returning id::text`, [H, `/medios/n/eq9b2-${RUN}-suya.jpg`, H, SHA])).rows[0].id;
  });

  // (Fusión 0260: lo que queda, (2)) Soporte: TKN, el caso de Ulises sobre su pedido en NH (cobrado: Karla vería «Resolver y devolver»), el más urgente de todos
  // (alta y el plazo más viejo: «Tomar el siguiente caso» lo daría primero), con un mensaje suyo; TKP, uno de Gabi (su fusionada), el segundo; TKV, el de Ulises
  // sobre su pedido en NV (control).
  const casoSop = async (uid, op, prio, hace) => (await q1(`insert into support_cases (number, user_id, city_id, topic, status, priority, sla_due_at, origin, operation_id, is_test)
    values ('TK-' || (90000000 + floor(random() * 9999999))::bigint, $1::uuid, 'hzl', 'pedido', 'new', $3, now() - $4::interval, 'form', $2::bigint, true) returning id::text, number`, [uid, op, prio, hace]));
  const KN = await casoSop(U, PH.op, 'alta', '9 years'), KP = await casoSop(G, null, 'alta', '8 years'), KV = await casoSop(U, PV.op, 'normal', '0 seconds');
  const TKN = KN.number, TKP = KP.number, TKV = KV.number;
  const MSJN = (await q1(`insert into support_messages (case_id, city_id, sender, user_id, body) values ($1::bigint, 'hzl', 'user', $2::uuid, $3) returning id::text`, [KN.id, U, `Me cobraron de más ${TAG}`])).id;
  const asigSop = async (n) => (await q1(`select assigned_staff_id::text as a from support_cases where number = $1`, [n])).a;
  // (2 dic · S1-S2) KA: el caso de Ulises sobre su pedido en NV con la ayuda de su pedido en NH ligada (el negocio de la ayuda es de Hilda; el del pedido, no).
  // KC: un caso que Vero abrió desde el panel de NV sobre un pedido de NV cuya clienta es Hilda. QT: el ticket de TKN en Colas (lo abre la base).
  const OPHV = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents, details, is_test)
    values ($1, 'order', 'hzl', $2, $3, 'app', gen_random_uuid(), 'confirmed', 900, 900, '{}'::jsonb, true) returning id::text`, [String(900000000 + crypto.randomInt(0, 99999999)), NV, H])).id;
  const KA = await casoSop(U, PV.op, 'normal', '0 seconds');
  await q(`update support_cases set help_request_id = $2::bigint where id = $1::bigint`, [KA.id, PH.h]);
  const KC = await q1(`insert into support_cases (number, user_id, business_id, city_id, topic, status, priority, sla_due_at, origin, operation_id, is_test)
    values ('TK-' || (90000000 + floor(random() * 9999999))::bigint, $1::uuid, $2, 'hzl', 'pedido', 'new', 'normal', now(), 'panel', $3::bigint, true) returning id::text, number`, [V, NV, OPHV]);
  const QT = (await q1(`select id::text from queue_items where queue = 'ticket' and subject_kind = 'support_case' and subject_id = $1`, [KN.id])).id;
  let FEAT = null, CUP = null, INC = null;
  try {
    // ── 1 · La base ──
    if (corre('1')) {
      console.log('1 · La base (0260): es_su_negocio, caso_es_de y featured_reglas');
      const c = await db.connect();
      const err = async (s, p) => { await c.query('savepoint x'); try { await c.query(s, p); await c.query('release savepoint x'); return ''; } catch (e) { await c.query('rollback to savepoint x'); return String(e.message); } };
      const es = async (staff, neg) => (await c.query(`select es_su_negocio($1::uuid, array[$2]::text[]) as s`, [staff, neg])).rows[0].s;
      try {
        await c.query('begin');
        ok(await es(H, NH) && await es(H, NG) && await es(H, NM) && !(await es(H, NS)) && !(await es(H, NV)) && !(await es(K, NH)),
          'es_su_negocio: la dueña y el miembro con panel (también la de su fusionada); no el que solo sale en la página, ni el negocio de otra, ni otra persona del equipo');
        ok((await c.query(`select caso_es_de($1::bigint, $3::uuid) and caso_es_de($2::bigint, $3::uuid) and caso_es_de($5::bigint, $3::uuid)
            and not caso_es_de($1::bigint, $4::uuid) and not caso_es_de($2::bigint, $4::uuid) and not caso_es_de($5::bigint, $4::uuid) as s`, [APEV.q, AORG.q, H, K, QCH])).rows[0].s,
          'caso_es_de: la apelación de un evento de NM y la de NH como organizador, y la conversación de NH en «Mensajes reportados», son de Hilda; para Karla, no');
        // (2 dic · S2, 0265) El ticket de TKN (Ulises, sin negocio de panel, sobre su pedido en NH): su negocio es el de la operación ligada.
        const ptq = (await c.query(`select negocios, cuentas::text[] as cuentas from caso_partes($1::bigint)`, [QT])).rows[0];
        ok(ptq.negocios.includes(NH) && ptq.cuentas.includes(U) && (await c.query(`select caso_es_de($1::bigint, $2::uuid) and not caso_es_de($1::bigint, $3::uuid) as s`, [QT, H, K])).rows[0].s,
          `caso_partes: el ticket de Soporte de un pedido de su negocio es suyo (el negocio de la operación ligada; para Karla, no) (${JSON.stringify(ptq)})`);
        await c.query(`update business_members set panel_off_at = now(), panel_off_by = $2, panel_off_reason = 'prueba' where business_id = $1 and user_id = $3`, [NM, K, H]);
        ok(await es(H, NM), 'es_su_negocio: el acceso que To\'Latino le quitó no la saca (se lo vuelve a dar el mismo Super Admin)');
        // (Revisión de Fable, M12a · DECISIÓN TOMADA) Invitada, o que pidió entrar, con su cuenta y algo del panel: ya cuenta (el día que entra no cambia nada).
        await c.query(`update business_members set status = 'invited' where business_id = $1 and user_id = $2`, [NM, H]);
        const inv = await es(H, NM);
        await c.query(`update business_members set status = 'requested' where business_id = $1 and user_id = $2`, [NM, H]);
        ok(inv && await es(H, NM), 'es_su_negocio: invitada o que pidió entrar al equipo del negocio (con su cuenta y algo del panel) también cuenta');
        await c.query(`update business_members set status = 'removed', removed_reason = 'left', panel_access = '{}' where business_id = $1 and user_id = $2`, [NM, H]);
        ok(!(await es(H, NM)), 'es_su_negocio: quien se fue del equipo del negocio ya no cuenta');
        ok((await c.query(`select caso_es_de($1::bigint, $2::uuid) as a, caso_es_de($1::bigint, $3::uuid) as b, caso_es_de($4::bigint, $2::uuid) as cc, caso_es_de($5::bigint, $2::uuid) as d`, [PH.sop, H, K, QPH, QPU])).rows
          .every((x) => x.a && !x.b && x.cc && !x.d), 'caso_es_de: la ayuda de su negocio y el reporte de su publicación son de Hilda; para Karla, no; el reporte de Ulises, tampoco');
        ok(/nadie del equipo destaca ni retira su propio negocio/.test(await err(`insert into featured (city_id, business_id, mode, to_at, by_staff_id, reason) values ('hzl', $1, 'fijar', now() + interval '7 days', $2, 'prueba equipo9b2')`, [NH, H])),
          'la base no deja destacar su negocio (featured_reglas)');
        ok(/nadie del equipo destaca ni retira su propio negocio/.test(await err(`insert into featured (city_id, business_id, mode, to_at, by_staff_id, reason) values ('hzl', $1, 'quitar', now() + interval '7 days', $2, 'prueba equipo9b2')`, [NG, H])),
          'ni quitar de la lista el de su fusionada');
        ok(await err(`insert into featured (city_id, business_id, mode, to_at, by_staff_id, reason) values ('hzl', $1, 'quitar', now() + interval '7 days', $2, 'prueba equipo9b2')`, [NH, K]) === '',
          'control: Karla sí (el negocio de Hilda no es suyo)');
      } finally { await c.query('rollback').catch(() => undefined); c.release(); }
    }

    // ── 2 · La app: las acciones reales del Super Admin ──
    if (corre('2')) {
      console.log('2 · La app: cada sitio lo dice antes de tocar nada (ES/EN); con lo de otra persona, sí');
      const AN = cargarApp('apps/web/app/admin/acciones-negocios.ts', STUBS), APL = cargarApp('apps/web/app/admin/acciones-planes.ts', STUBS), ADI = cargarApp('apps/web/app/admin/acciones-dinero.ts', STUBS);
      const ACR = cargarApp('apps/web/app/admin/acciones-crecimiento.ts', STUBS), AEV = cargarApp('apps/web/app/admin/acciones-eventos.ts', STUBS), AK = cargarApp('apps/web/app/admin/acciones-conciliacion.ts', STUBS);
      const ACO = cargarApp('apps/web/app/admin/acciones-colas.ts', STUBS), ACF = cargarApp('apps/web/app/admin/acciones-confianza.ts', STUBS), ACM = cargarApp('apps/web/app/admin/acciones-comunidad.ts', STUBS);
      const ACT = cargarApp('apps/web/app/admin/acciones-contenido.ts', STUBS), ATX = cargarApp('apps/web/app/admin/acciones-tx.ts', STUBS), AS = cargarApp('apps/web/app/admin/acciones.ts', {
        ...STUBS, 'next/navigation': { redirect: () => undefined }, 'next/headers': { cookies: async () => ({ get: () => undefined, set: () => undefined, delete: () => undefined }) } });
      SESION.staff = equipo(H); SESION.lang = 'es';
      const cuantas = async () => (await q1(`select (select count(*)::int from audit_entries where actor_id = $1::text) as a, (select count(*)::int from admin_notes where by_staff = $1::uuid) as n,
        (select count(*)::int from sensitive_changes where requested_by = $1::uuid) as c, (select count(*)::int from featured where by_staff_id = $1::uuid or retired_by = $1::uuid) as f,
        (select count(*)::int from businesses where id = any($2::text[]) and (status <> 'hidden' or temp_closed_until is not null)) as b, (select payouts_paused::int from stripe_accounts where business_id = $3) as pp,
        (select status from sponsorships where id = $4::bigint) as pat, (select status from event_settlements where id = $5::bigint) as liq, (select count(*)::int from gateway_reviews where staff_id = $1::uuid) as gr,
        (select count(*)::int from queue_items where assigned_to = $1::uuid) as qa, (select count(*)::int from queue_items where id = any($6::bigint[]) and status <> 'open') as qd,
        (select count(*)::int from com_posts where id = any($7::bigint[]) and (status <> 'visible' or pinned_until is not null or comments_locked_at is not null or city_id <> 'hzl')) as cp,
        (select count(*)::int from reviews where id = any($8::bigint[]) and status <> 'visible') as rv, (select count(*)::int from refunds where payment_id = $9::bigint and status <> 'failed') as rf,
        (select role from staff_members where user_id = $1::uuid) as rol, (select count(*)::int from role_permissions where role = 'ciudad' and updated_by = $1::uuid) as rp, (select hidden_at is not null from events where id = $10::bigint) as eh,
        (select count(*)::int from compa_pauses where paused_by = $1::uuid or lifted_by = $1::uuid) as cpz, (select status from compa_channel_numbers where id = $11::bigint) as num,
        (select count(*)::int from chat_threads where compa_off_by = $1::uuid) as hilo, (select count(*)::int from appeals where id = any($12::bigint[]) and status <> 'open') as apel,
        (select count(*)::int from money_alert_notes where staff_id = $1::uuid) as notas, (select owner_kind from media where id = $13::uuid) as foto`,
        [H, [NH, NG, NM], NH, PAT_ID, EV.s, [PH.sop, QPH, QPG, RNH.q, RHV.q, QVIV, QCH, APEV.q, AORG.q], [PHP, PG], [RNH.id, RHV.id], PH.p, EV.e, NUM, [APEV.a, AORG.a], FOTO]));
      const antes = await cuantas();
      // Negocio 360° (hacer): su negocio, el de su fusionada y el negocio donde está en el equipo con panel.
      const r360 = [await AN.nota(NH, 'Prueba equipo9b2'), await AN.cambiarEstado(NG, 'suspended', 'Prueba equipo9b2'), await AN.cierreTemporal(NM, 1, 'Prueba equipo9b2'),
        await AN.pedirCategoria(NH, 'NEG-HOGAR', 'Prueba equipo9b2'), await AN.mensajeAlDueno(NM, 'push', 'Hola, revisa tu horario', 'Prueba equipo9b2')];
      ok(r360.every((x) => !x.ok && x.mensaje === NEG), `Negocio 360° no hace nada sobre su negocio (nota, suspender, cierre temporal, categoría, mensaje al dueño): «${NEG}»${r360.some((x) => x.mensaje !== NEG) ? ` (${JSON.stringify(r360.map((x) => x.mensaje))})` : ''}`);
      ok((await AN.nota(NG, 'Prueba equipo9b2')).mensaje === NEG, 'ni sobre el de su fusionada (la persona: cuenta_que_queda)');
      ok((await AN.pedirFusion(NV, NH, 'Prueba equipo9b2')).mensaje === 'El otro negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo pide otra persona del equipo.'
        && (await AN.noEsDuplicado(NV, NH, 'Prueba equipo9b2')).mensaje === 'El otro negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.',
        'Negocio 360° tampoco junta otro negocio con el suyo (fusionar ni «no es duplicado»)');
      ok([await APL.planCortesia(NH, '30', 'Prueba equipo9b2'), await APL.planExtender(NM, '7', 'Prueba equipo9b2'), await APL.planAnular(NG, 'Prueba equipo9b2')].every((x) => !x.ok && x.mensaje === NEG_H),
        'Planes no toca el plan de su negocio (cortesía, extender la prueba, anular)');
      ok((await ADI.pagosPausar(NH, false, 'Prueba equipo9b2')).mensaje === NEG_H && (await ADI.pagosPausar(NH, true, 'Prueba equipo9b2')).mensaje === NEG_H, 'pagosPausar no pausa ni reanuda los pagos de su negocio');
      ok((await ACR.destacadoFijar('hzl', NH, 'fijar', 'Prueba equipo9b2')).mensaje === NEG_H && (await ACR.destacadoFijar('hzl', NM, 'quitar', 'Prueba equipo9b2')).mensaje === NEG_H,
        'Crecimiento no fija ni quita de la lista el destacado de su negocio');
      ok((await ACR.patrocinioTerminar(PAT_ID, 'Prueba equipo9b2', true)).mensaje === PAT, 'Crecimiento no termina (ni devuelve) el patrocinio de su negocio');
      // (P3) Ni el de un evento de otra persona que pagó su negocio (lo no usado volvería a su negocio).
      const pe = await ACR.patrocinioEventoTerminar(PATE, 'Prueba equipo9b2', true);
      ok(!pe.ok && pe.mensaje === PAT && (await q1(`select status from event_sponsorships where id = $1::bigint`, [PATE])).status === 'activo', `Patrocinios: no termina el de un evento que pagó su negocio (${pe.mensaje})`);
      ok((await AEV.liqSoltar(EV.s, 'Prueba equipo9b2')).mensaje === LIQ && (await AEV.liqRetener(EV.s, 'Prueba equipo9b2')).mensaje === LIQ, 'Eventos no suelta ni retiene la liquidación de su negocio');
      ok((await AEV.evtOcultar(EV.e, true, 'Prueba equipo9b2')).mensaje === EVT && (await AEV.evtCancelarAdmin(EV.e, 'Prueba equipo9b2')).mensaje === EVT && (await AEV.evtOrganizador(NH, 'verificar', 'Prueba equipo9b2')).mensaje === NEG_H,
        'Eventos no oculta, cancela ni verifica lo de su negocio');
      ok((await AK.alertaDecidir(REV, 'ninguno', 'Prueba equipo9b2')).mensaje === DIN, '«Elegir cuál vale» no decide el dinero de su negocio (la revisión de la pasarela de un pedido de NH)');
      ok((await ATX.devolverTx(PH.num, '5', 'Prueba equipo9b2', crypto.randomUUID())).mensaje === DIN, 'Transacciones no devuelve desde un pedido de su negocio');
      // Colas: decidir, «Tomar», el lote, «Asignar a…», «Tomar siguiente».
      ok((await ACO.decidirSop(PH.sop, 'Revisamos tu pedido con el negocio', null, null)).mensaje === CASO && (await ACO.decidirRep(RNH.q, 'ocultar', 'Prueba equipo9b2')).mensaje === CASO,
        'Colas no decide un caso de su negocio (la ayuda de un pedido de NH; la reseña de un vecino a NH)');
      ok((await ACO.tomarCaso(PH.sop)).mensaje === CASO && (await ACO.tomarCaso(QPH)).mensaje === TOMAR, 'Colas › «Tomar» no toma un caso suyo (de su negocio, ni el reporte de su publicación)');
      ok((await ACO.tomarLote([PH.sop, QPH])).mensaje === TOMAR, 'Colas › «Tomar» en lote tampoco');
      SESION.staff = equipo(K);
      const asig = await ACO.asignarCaso([PH.sop], H, 'Prueba equipo9b2');
      ok(!asig.ok && asig.mensaje === 'Ese caso es de esa persona, o de un negocio suyo: asígnalo a otra persona del equipo.' && !(await asignado(PH.sop)), `«Asignar a…» no se lo asigna a quien es el caso (Karla a Hilda: ${asig.mensaje})`);
      const eq = await ACO.equipoDeCola(PH.sop);
      ok(!eq.some((x) => x.id === H) && eq.some((x) => x.id === K), '«Asignar a…» no ofrece a Hilda para el caso de su negocio (sí a Karla)');
      // Moderar lo suyo: su publicación (y la de su fusionada), su reseña, Contenido.
      SESION.staff = equipo(H);
      ok((await ACF.decidirRepCom(QPH, 'mantener', 'Prueba equipo9b2')).mensaje === MIO && (await ACF.decidirRepCom(QPG, 'ocultar', 'Prueba equipo9b2')).mensaje === MIO,
        'Moderar lo suyo: Colas no decide el reporte de su publicación ni el de su fusionada');
      ok((await ACO.decidirRep(RHV.q, 'mantener', 'Prueba equipo9b2')).mensaje === MIO_C && (await AN.resenaOcultar(NV, RHV.id, true, 'Prueba equipo9b2')).mensaje === MIO,
        'Moderar lo suyo: ni el reporte de su reseña ni ocultarla desde Negocio 360°');
      ok((await ACM.pubFijar(PHP, true, 'Prueba equipo9b2')).mensaje === MIO && (await ACM.pubOcultar(PG, true, 'Prueba equipo9b2')).mensaje === MIO && (await ACM.pubComentarios(PHP, true, 'Prueba equipo9b2')).mensaje === MIO
        && (await ACT.pubMoverCiudad(PHP, 'alw', 'Prueba equipo9b2')).mensaje === MIO && (await ACT.loteOcultarUno('pub', PHP, 'Prueba equipo9b2')).mensaje === MIO,
        'Contenido no oculta, fija ni mueve lo suyo (ni en lote, ni cierra sus comentarios)');
      // (Revisión de Fable, M1 · M4) El Compa: ni pausar ni levantar la pausa en su negocio (ni en el negocio donde está en el equipo), ni retirar su número,
      // ni apagarlo en una conversación de su negocio. (Conectar un número pide un negocio activo: lo cubre el al revés.)
      // (El índice de la ayuda de El Compa carga un .mjs que el cargador de las pruebas no lee: lo de El Compa que no se prueba aquí va con dobles.)
      const ACP = cargarApp('apps/web/app/admin/acciones-compa.ts', { ...STUBS, 'apps/web/lib/compa/admin-compa.ts': new Proxy({}, { get: () => nada }),
        'apps/web/lib/compa/conversacion.ts': new Proxy({}, { get: () => nada }) });
      const rc = [await ACP.compaPausarEn('business', NH, '', 'Prueba equipo9b2'), await ACP.compaPausarEn('business', NM, 'owner', 'Prueba equipo9b2'), await ACP.compaLevantar(PAUSA, 'Prueba equipo9b2'),
        await ACP.compaNumeroRetirar(NUM, 'Prueba equipo9b2'), await ACP.compaHilo(QCH, false, 'Prueba equipo9b2')];
      ok(rc.every((x) => !x.ok && x.mensaje === NEG_H), `El Compa no se pausa, ni se levanta su pausa, ni se retira su número, ni se apaga en una conversación de su negocio${rc.some((x) => x.mensaje !== NEG_H) ? ` (${JSON.stringify(rc.map((x) => x.mensaje))})` : ''}`);
      // (M2) La apelación de algo de su negocio: el evento de NM y NH como organizador.
      const ra = [await ACF.decidirApel(APEV.q, 'lifted', 'Prueba equipo9b2'), await ACF.decidirApel(AORG.q, 'upheld', 'Prueba equipo9b2')];
      ok(ra.every((x) => !x.ok && x.mensaje === APEL), `Apelaciones: no decide la de un evento del negocio donde está en el equipo ni la de su negocio como organizador${ra.some((x) => x.mensaje !== APEL) ? ` (${JSON.stringify(ra.map((x) => x.mensaje))})` : ''}`);
      // (M3) «Resuelta» y «Resolver a mano»: ni la alerta de NH ni la que no dice el negocio pero cuyo dinero es de NH (el pago de la devolución).
      const rn = [await AK.alertaNota(REV, 'resuelta', 'Prueba equipo9b2'), await AK.alertaNota(ALF, 'resuelta', 'Prueba equipo9b2'), await AK.alertaNota(ALF, 'resuelta_a_mano', 'Prueba equipo9b2')];
      ok(rn.every((x) => !x.ok && x.mensaje === DIN), `«Resuelta» y «Resolver a mano» no cierran la alerta del dinero de su negocio (la de la alerta o la del pago)${rn.some((x) => x.mensaje !== DIN) ? ` (${JSON.stringify(rn.map((x) => x.mensaje))})` : ''}`);
      // (N3, 30 nov) Ni «Me hago cargo» (la dejaría «con dueño» a su nombre y el resto del equipo dejaría de mirarla) ni «Reabrir».
      const rh = [await AK.alertaNota(REV, 'me_hago_cargo', 'Prueba equipo9b2'), await AK.alertaNota(ALF, 'me_hago_cargo', 'Prueba equipo9b2'), await AK.alertaNota(ALF, 'reabierta', 'Prueba equipo9b2')];
      ok(rh.every((x) => !x.ok && x.mensaje === DIN), `«Me hago cargo» y «Reabrir» no se hacen sobre la alerta del dinero de su negocio (la de la alerta o la del pago)${rh.some((x) => x.mensaje !== DIN) ? ` (${JSON.stringify(rh.map((x) => x.mensaje))})` : ''}`);
      // (M12b · DECISIÓN TOMADA) La portada de una categoría: no con la foto de su negocio (la misma que subió como suya).
      const ACAT = cargarApp('apps/web/app/admin/acciones-catalogo.ts', STUBS);
      const pc = await ACAT.catPortada('NEG-FOOD', FOTO, 'Prueba equipo9b2');
      ok(!pc.ok && pc.mensaje === FOTO_CAT, `Catálogo: la portada de una categoría no lleva la foto de su negocio (${pc.mensaje})`);
      // (Fusión 0260: lo que queda, (1)) La pantalla pregunta con catFotoSuya (la misma consulta de catPortada) antes de ofrecer «Poner de portada».
      const fs1 = await ACAT.catFotoSuya(FOTO);
      SESION.staff = equipo(K);
      const fs2 = await ACAT.catFotoSuya(FOTO);
      SESION.staff = equipo(H);
      ok(fs1 === true && fs2 === false, `Catálogo: catFotoSuya dice si la foto es de un negocio suyo (Hilda: ${fs1}; Karla: ${fs2})`);
      // (N5, 30 nov) Un caso que caso_partes no conoce: «Asignar a…» lo dice con el texto de abrir(), no con «es de esa persona». Hoy la base no deja insertar un
      // subject_kind sin rama (queue_items_subject_kind_check): partesDelCaso va con un doble que da ESE caso por desconocido; lo demás es real.
      const SPR = cargar('apps/web/lib/su-persona.ts');
      let desc = null;
      const ACOD = cargarApp('apps/web/app/admin/acciones-colas.ts', { ...STUBS, 'apps/web/lib/su-persona.ts': { ...SPR,
        partesDelCaso: async (c, id) => (String(id) === desc ? { cuentas: [], negocios: [], desconocido: true } : SPR.partesDelCaso(c, id)) } });
      desc = QPU; SESION.staff = equipo(K);
      const ad = await ACOD.asignarCaso([QPU], H, 'Prueba equipo9b2'), td = await ACOD.tomarCaso(QPU);
      desc = null; SESION.staff = equipo(H);
      ok(!ad.ok && ad.mensaje === DESC && !td.ok && td.mensaje === DESC && !(await asignado(QPU)), `«Asignar a…» con un caso que no conoce dice el texto de abrir() (${ad.mensaje} | ${td.mensaje})`);
      // Sistema › Equipo.
      const fd = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
      ok((await AS.agregarMiembro(null, fd({ telefono: await telDe(H), rol: 'lectura', motivo: 'Prueba equipo9b2' }))).mensaje === 'Ese teléfono es de tu cuenta, o de una que se juntó con la tuya: tu rol lo cambia otra persona del equipo.',
        'Sistema › Equipo: agregarMiembro con su propio teléfono no le cambia el rol');
      SESION.staff = equipo(H, { role: 'ciudad' });
      ok((await AS.cambiarPermiso(null, fd({ rol: 'ciudad', seccion: 'neg', accion: 'retirar', motivo: 'Prueba equipo9b2' }))).mensaje === 'Los permisos de tu propio rol los cambia un Admin.',
        'Sistema › Equipo: nadie (salvo el Admin) cambia los permisos de su propio rol');
      SESION.staff = equipo(H);
      // (Fusión 0260: lo que queda, (2)) Soporte sin dinero: nada sobre un caso suyo (de su negocio: TKN; de su fusionada: TKP), y ligar el de Ulises en NV (TKV)
      // a su pedido en NH, tampoco. Las acciones reales de Super Admin › Soporte; nada se escribe (ni mensajes, ni el caso).
      const ASO = cargarApp('apps/web/app/admin/acciones-soporte.ts', STUBS);
      const msjSop = async () => (await q1(`select count(*)::int as n from support_messages where case_id = any($1::bigint[])`, [[KN.id, KP.id, KV.id]])).n;
      const estSop = async () => JSON.stringify((await q(`select number, status, priority, assigned_staff_id, escalated_to, operation_id, help_request_id, merged_into_id from support_cases where id = any($1::bigint[]) order by id`, [[KN.id, KP.id, KV.id]])).rows);
      const ms0 = await msjSop(), es0 = await estSop();
      const rsn = [await ASO.sopTomar(TKN), await ASO.sopResponder(TKN, 'Hola, ya lo revisamos con el negocio', null, null), await ASO.sopNota(TKN, 'Nota de prueba equipo9b2'),
        await ASO.sopResolver(TKN, 'Lo resolvimos con el negocio', null), await ASO.sopEscalar(TKN, 'finanzas', 'Prueba equipo9b2'), await ASO.sopUnir(TKN, TKV, 'Prueba equipo9b2'),
        await ASO.sopReabrir(TKN, 'Prueba equipo9b2'), await ASO.sopLigar(TKN, PV.num, 'Prueba equipo9b2'), await ASO.sopOcultar(TKN, MSJN, 'Prueba equipo9b2')];
      const rsp = [await ASO.sopTomar(TKP), await ASO.sopResponder(TKP, 'Hola, ya lo revisamos', null, null), await ASO.sopResolver(TKP, 'Lo resolvimos, gracias', null)];
      ok(rsn.every((x) => !x.ok && x.mensaje === SOP_N) && rsp.every((x) => !x.ok && x.mensaje === SOP_P) && await msjSop() === ms0 && await estSop() === es0,
        `Soporte no atiende un caso suyo (de su negocio: tomar, responder, la nota, resolver, pasar, unir, reabrir, ligar, ocultar; de su fusionada: tomar, responder, resolver)${[...rsn, ...rsp].some((x, i) => x.mensaje !== (i < rsn.length ? SOP_N : SOP_P)) ? ` (${JSON.stringify([...rsn, ...rsp].map((x) => x.mensaje))})` : ''}`);
      const rl = await ASO.sopLigar(TKV, PH.num, 'Prueba equipo9b2');
      ok(!rl.ok && rl.mensaje === SOP_LIGAR && await estSop() === es0, `Soporte › «Ligar» no liga un caso a una operación de su negocio (el de Ulises en NV a su pedido en NH: ${rl.mensaje})`);
      // (2 dic · S1) «Resolver y devolver» con las partes enteras: KA (la ayuda ligada es de NH; el pedido, de NV) y KC (la clienta del pedido es Hilda).
      const rdA = await ASO.sopDevolver(KA.number, '5', crypto.randomUUID(), 'Te devolvemos lo de tu pedido', null), rdC = await ASO.sopDevolver(KC.number, '5', crypto.randomUUID(), 'Te devolvemos lo de tu pedido', null);
      ok(!rdA.ok && rdA.mensaje === SOP_N && !rdC.ok && rdC.mensaje === SOP_P && (await q1(`select count(*)::int as n from support_refunds where case_id = any($1::bigint[])`, [[KA.id, KC.id]])).n === 0
        && (await q1(`select count(*)::int as n from refunds where payment_id = $1::bigint`, [PV.p])).n === 0,
        `Soporte › «Resolver y devolver» no devuelve en un caso suyo por la clienta de la operación ni por la ayuda ligada (${rdA.mensaje} | ${rdC.mensaje})`);
      // (2 dic · S2, 0265) Colas › el ticket de TKN: Hilda no lo toma; Karla no se lo asigna a Hilda ni «Asignar a…» se la ofrece.
      SESION.staff = equipo(H, { colas: [...COLAS, 'ticket'] });
      const tq = await ACO.tomarCaso(QT);
      SESION.staff = equipo(K, { colas: [...COLAS, 'ticket'] });
      const aq = await ACO.asignarCaso([QT], H, 'Prueba equipo9b2'), eqT = await ACO.equipoDeCola(QT);
      SESION.staff = equipo(H);
      ok(!tq.ok && tq.mensaje === CASO && !aq.ok && aq.mensaje === 'Ese caso es de esa persona, o de un negocio suyo: asígnalo a otra persona del equipo.' && !(await asignado(QT))
        && !eqT.some((x) => x.id === H) && eqT.some((x) => x.id === K), `Colas › el ticket de Soporte de un pedido de su negocio: ni «Tomar» ni «Asignar a…» (${tq.mensaje} | ${aq.mensaje})`);
      // (2 dic · S3) «Sugerir respuesta con El Compa»: ni su caso de Soporte (de su negocio: TKN; de su fusionada: TKP) ni la ayuda de su negocio en Colas. El
      // copiloto va con un doble: si se llega a pedir el borrador, dice «doble del copiloto» (Karla en TKN; Hilda en TKV, que no es suyo).
      const ACOP = cargarApp('apps/web/app/admin/acciones-copiloto.ts', { ...STUBS, 'apps/web/lib/compa/copiloto.ts': { borrador: async () => ({ ok: false, msg: 'doble del copiloto' }) } });
      const csu = [await ACOP.copilotoSugerir({ caso: TKN }), await ACOP.copilotoSugerir({ caso: TKP }), await ACOP.copilotoSugerir({ cola: PH.sop })], chv = await ACOP.copilotoSugerir({ caso: TKV });
      SESION.staff = equipo(K);
      const ckn = await ACOP.copilotoSugerir({ caso: TKN });
      SESION.staff = equipo(H);
      ok(csu[0].msg === COP_N && csu[1].msg === COP_P && csu[2].msg === COP_N && ckn.msg === 'doble del copiloto' && chv.msg === 'doble del copiloto',
        `«Sugerir respuesta con El Compa» no escribe un borrador de lo suyo (Karla sí lo pide en TKN; Hilda, en TKV) (${[...csu, ckn, chv].map((x) => x.msg).join(' | ')})`);
      // (2 dic · T1) La ficha de Colas (lib/admin-colas.ts › caso): en la ayuda de NH (la dueña) y en la de NM (está en su equipo), «copiloto» es false; a
      // Karla, true. El copiloto va con un doble que dice que está (la pausa de El Compa en NH y los interruptores no cuentan aquí).
      const LCO = cargarApp('apps/web/lib/admin-colas.ts', { ...STUBS, 'apps/web/lib/compa/copiloto.ts': { copilotoDisponible: async () => true } });
      const fh = [await LCO.caso(equipo(H), PH.sop), await LCO.caso(equipo(H), PM.sop)], fk = [await LCO.caso(equipo(K), PH.sop), await LCO.caso(equipo(K), PM.sop)];
      ok(fh.every((x) => x && x.suyoN && x.copiloto === false) && fk.every((x) => x && !x.suyoN && x.copiloto === true),
        `Colas › la ficha de la ayuda de su negocio no ofrece «Sugerir respuesta con El Compa» (a Karla, sí) (${[...fh, ...fk].map((x) => x && x.copiloto).join(' | ')})`);
      SESION.lang = 'en';
      const rse = await ASO.sopResponder(TKN, 'Hola, ya lo revisamos con el negocio', null, null), rpe = await ASO.sopTomar(TKP);
      SESION.lang = 'es';
      ok(rse.mensaje === 'This case is about a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member handles it.'
        && rpe.mensaje === 'This case is yours (your account or one merged with yours opened it, or the linked transaction is yours): another team member handles it.', `Soporte: los mensajes en inglés (${rse.mensaje} | ${rpe.mensaje})`);
      // En inglés (cookie tl_lang=en).
      SESION.lang = 'en';
      ok((await AN.nota(NH, 'Prueba equipo9b2')).mensaje === 'This business is yours (you’re its owner or on its team, or an account merged with yours is): you can’t change anything on it from here. Another team member does it; your own, in your dashboard.'
        && (await ACO.decidirSop(PH.sop, 'Revisamos tu pedido con el negocio', null, null)).mensaje === 'This case is about a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.'
        && (await ACF.decidirRepCom(QPH, 'mantener', 'Prueba equipo9b2')).mensaje === 'It’s yours (your account, or one merged with yours, wrote it): another team member decides it.'
        && (await AK.alertaDecidir(REV, 'ninguno', 'Prueba equipo9b2')).mensaje === 'That money belongs to a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.'
        && (await ACO.tomarCaso(QPH)).mensaje === 'This case is yours, or about a business of yours (your account or one merged with yours): you don’t take it or assign it to yourself. Another team member decides it.', 'los mensajes en inglés');
      SESION.lang = 'es';
      const despues = await cuantas();
      // (P2) La conciliación: la diferencia de un pago de NH ni se toma, ni se resuelve, ni se reabre.
      const rd = [await AK.conciliacionNota(DK, 'me_hago_cargo', 'Prueba equipo9b2'), await AK.conciliacionNota(DK, 'resuelta', 'Prueba equipo9b2'), await AK.conciliacionNota(DK, 'reabierta', 'Prueba equipo9b2')];
      ok(rd.every((x) => !x.ok && x.mensaje === DIN) && (await q1(`select count(*)::int as n from recon_diff_notes where diff_key = $1`, [DK])).n === 0,
        `Conciliación: no toma, resuelve ni reabre la diferencia de su negocio${rd.some((x) => x.mensaje !== DIN) ? ` (${JSON.stringify(rd.map((x) => x.mensaje))})` : ''}`);
      // (P1) Lo que tenía a su nombre (un «Me hago cargo» de antes de la regla) lo suelta con «Reabrir», y nada más; el de Karla no lo suelta.
      const ultA = async () => (await q1(`select action || '|' || staff_id as x from money_alert_notes where alert_id = $1::bigint order by at desc, id desc limit 1`, [ALF])).x;
      await q(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'me_hago_cargo', $2::uuid, 'equipo9b2: de antes de la regla')`, [ALF, H]);
      const a1 = await AK.alertaNota(ALF, 'resuelta', 'Prueba equipo9b2'), a2 = await AK.alertaNota(ALF, 'reabierta', 'Prueba equipo9b2: la suelto'), a3 = await AK.alertaNota(ALF, 'reabierta', 'Prueba equipo9b2');
      const ua1 = await ultA();
      await q(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'me_hago_cargo', $2::uuid, 'equipo9b2: Karla')`, [ALF, K]);
      const a4 = await AK.alertaNota(ALF, 'reabierta', 'Prueba equipo9b2'), ua2 = await ultA();
      await q(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'reabierta', $2::uuid, 'equipo9b2: Karla la suelta')`, [ALF, K]);
      ok(!a1.ok && a1.mensaje === DIN && a2.ok && ua1 === `reabierta|${H}` && !a3.ok && a3.mensaje === DIN && !a4.ok && a4.mensaje === DIN && ua2 === `me_hago_cargo|${K}`,
        `«Reabrir» suelta la alerta de su negocio que tenía a su nombre, y nada más (${[a1, a2, a3, a4].map((x) => x.mensaje ?? (x.ok ? 'ok' : '')).join(' | ')} · ${ua1} · ${ua2})`);
      const ultD = async () => (await q1(`select action || '|' || staff_id as x from recon_diff_notes where diff_key = $1 order by at desc, id desc limit 1`, [DK])).x;
      await q(`insert into recon_diff_notes (diff_key, action, staff_id, note) values ($1, 'me_hago_cargo', $2::uuid, 'equipo9b2: de antes de la regla')`, [DK, H]);
      const c1 = await AK.conciliacionNota(DK, 'resuelta', 'Prueba equipo9b2'), c2 = await AK.conciliacionNota(DK, 'reabierta', 'Prueba equipo9b2: la suelto'), c3 = await AK.conciliacionNota(DK, 'reabierta', 'Prueba equipo9b2');
      const ud1 = await ultD();
      ok(!c1.ok && c1.mensaje === DIN && c2.ok && !c3.ok && c3.mensaje === DIN && ud1 === `reabierta|${H}`, `«Reabrir» suelta la diferencia de su negocio que tenía a su nombre (${[c1, c2, c3].map((x) => x.mensaje ?? '').join(' | ')} · ${ud1})`);
      SESION.staff = equipo(K);
      const dk = await AK.conciliacionNota(DK, 'me_hago_cargo', 'Prueba equipo9b2 (control)');
      SESION.staff = equipo(H);
      ok(dk.ok && (await ultD()) === `me_hago_cargo|${K}`, `control: Karla sí se hace cargo de la diferencia de NH (${dk.mensaje})`);
      ok(JSON.stringify(antes) === JSON.stringify(despues), `nada se guardó: ni auditoría, notas, cambios, destacados, estados, pagos, patrocinio, liquidación, revisiones, casos, publicaciones, reseñas, devoluciones, rol ni permisos (${JSON.stringify(despues)})`);
      // «Tomar siguiente» (después de contar: si toma otro caso, eso sí se anota): el caso de vivienda de NH es el más viejo contra su plazo; a Hilda no se lo da.
      SESION.staff = equipo(H, { colas: ['vivienda'] });
      const ts = await ACO.tomarSiguiente();
      ok((await asignado(QVIV)) !== H, `«Tomar siguiente» salta lo suyo (el caso de vivienda de NH, el más viejo, no se lo asigna a Hilda${ts.ok ? `; tomó otro: ${ts.caso}` : ''})`);
      if (ts.ok && ts.caso) await q(`update queue_items set assigned_to = null, assigned_at = null where id = $1::bigint and assigned_to = $2`, [ts.caso, H]);
      SESION.staff = equipo(K, { colas: ['vivienda'] });
      const tk = await ACO.tomarSiguiente();
      ok(tk.ok && tk.caso === QVIV && (await asignado(QVIV)) === K, `control: a Karla «Tomar siguiente» sí le da el caso de vivienda de NH (${tk.mensaje})`);
      await q(`update queue_items set assigned_to = null, assigned_at = null where id = $1::bigint`, [QVIV]);
      // (Revisión de Fable, M9) «Soltar»: lo suyo que ya tenía asignado lo suelta aunque su rol no reparta (sin colas:editar); lo de otra persona, no.
      const sinRepartir = (x) => equipo(x, { colas: ['vivienda'], puede: (a, b) => !(a === 'colas' && b === 'editar') });
      await q(`update queue_items set assigned_to = $2, assigned_at = now() where id = $1::bigint`, [QVIV, K]);
      SESION.staff = sinRepartir(H);
      const so1 = await ACO.asignarCaso([QVIV], null), deKarla = (await asignado(QVIV)) === K;
      await q(`update queue_items set assigned_to = $2, assigned_at = now() where id = $1::bigint`, [QVIV, H]);
      const so2 = await ACO.asignarCaso([QVIV], null);
      ok(!so1.ok && deKarla && so2.ok && !(await asignado(QVIV)), `«Soltar»: Hilda suelta el caso de su negocio que tenía asignado aunque no reparta casos; el de Karla, no (${so1.mensaje} | ${so2.mensaje})`);
      SESION.staff = equipo(H);
      // (Fusión 0260: lo que queda, (2)) «Tomar el siguiente caso» de Soporte (después de contar: si toma otro caso, eso sí se anota): TKN y TKP van primero y no
      // se los da a Hilda; si toma otro, se le devuelve como estaba. A Karla sí le da TKN.
      const libres = new Map((await q(`select number, status from support_cases where soporte_toca_equipo(status) and assigned_staff_id is null`)).rows.map((x) => [x.number, x.status]));
      SESION.staff = equipo(H);
      const tsh = await ASO.sopTomarSiguiente();
      ok(tsh.numero !== TKN && tsh.numero !== TKP && !(await asigSop(TKN)) && !(await asigSop(TKP)), `«Tomar el siguiente caso» de Soporte salta lo suyo (TKN, de su negocio, y TKP, de su fusionada${tsh.ok ? `; tomó otro: ${tsh.numero}` : `: ${tsh.mensaje}`})`);
      if (tsh.ok && tsh.numero) await q(`update support_cases set assigned_staff_id = null, status = $2 where number = $1 and assigned_staff_id = $3`, [tsh.numero, libres.get(tsh.numero) ?? 'in_progress', H]);
      SESION.staff = equipo(K);
      const tsk = await ASO.sopTomarSiguiente(), skk = await ASO.sopSoltar(TKN);
      ok(tsk.ok && tsk.numero === TKN && skk.ok && !(await asigSop(TKN)), `control: a Karla «Tomar el siguiente caso» sí le da TKN, y lo suelta (${tsk.mensaje} | ${skk.mensaje})`);
      // «Soltar»: lo de Karla no; lo suyo que tenía asignado, sí, y nada más (asignado a ella tampoco lo responde; ni el estado, ni la prioridad, ni el plazo cambian).
      await q(`update support_cases set assigned_staff_id = $2 where number = $1`, [TKN, K]);
      SESION.staff = equipo(H);
      const ss1 = await ASO.sopSoltar(TKN), deK = (await asigSop(TKN)) === K;
      await q(`update support_cases set assigned_staff_id = $2 where number = $1`, [TKN, H]);
      const st0 = await q1(`select status, priority, sla_due_at::text as due from support_cases where number = $1`, [TKN]);
      const sr = await ASO.sopResponder(TKN, 'Hola, ya lo revisamos con el negocio', null, null), ss2 = await ASO.sopSoltar(TKN);
      const st1 = await q1(`select status, priority, sla_due_at::text as due, assigned_staff_id from support_cases where number = $1`, [TKN]);
      ok(!ss1.ok && ss1.mensaje === 'Ese caso no lo tienes asignado tú.' && deK && !sr.ok && sr.mensaje === SOP_N && ss2.ok && !st1.assigned_staff_id && st1.status === st0.status && st1.priority === st0.priority && st1.due === st0.due,
        `Soporte › «Soltar» suelta su caso que tenía asignado, y nada más (el de Karla, no; asignado a ella tampoco lo responde) (${[ss1, sr, ss2].map((x) => x.mensaje).join(' | ')})`);
      const tv = await ASO.sopTomar(TKV), sv = await ASO.sopSoltar(TKV);
      ok(tv.ok && sv.ok && !(await asigSop(TKV)), `control: Hilda sí toma (y suelta) el caso de Ulises en NV, que no es suyo (${tv.mensaje} | ${sv.mensaje})`);
      // Control: otra persona del equipo sí (Karla), y Hilda sí con lo que no es suyo (NS: solo sale en su página; NV).
      const n1 = await AN.nota(NS, 'Prueba equipo9b2 (control)'), n2 = await AN.nota(NV, 'Prueba equipo9b2 (control)');
      SESION.staff = equipo(K);
      const n3 = await AN.nota(NH, 'Prueba equipo9b2 (control)'), t1 = await ACO.tomarCaso(PH.sop), d1 = await ACF.decidirRepCom(QPH, 'mantener', 'Prueba equipo9b2 (control)');
      SESION.staff = equipo(H);
      const t2 = await ACO.tomarCaso(PV.sop);
      ok(n1.ok && n2.ok && n3.ok && t1.ok && d1.ok && t2.ok && (await asignado(PH.sop)) === K, `control: otra persona del equipo sí (Karla: nota a NH, toma su caso, decide el reporte de su publicación); Hilda, con lo que no es suyo (${[n1, n2, n3, t1, d1, t2].map((x) => x.mensaje).join(' | ')})`);
      await q(`update queue_items set assigned_to = null, assigned_at = null where id = any($1::bigint[])`, [[PH.sop, PV.sop]]);
      // El reporte de la publicación de Hilda se cerró (control): uno nuevo, para la pantalla.
      await q(`update content_reports set status = 'open', decided_by = null, decided_at = null where target_kind = 'com_post' and target_id = $1`, [PHP]);
      await q(`update queue_items set status = 'open', decision = null, reason = null, decided_by = null, decided_at = null where id = $1::bigint`, [QPH]);
    }

    // ── 3 · La pantalla ──
    if (corre('3')) {
      console.log('3 · La pantalla: Negocio 360°, Colas y Contenido, con el candado y sin acciones (teléfono 390 y escritorio 1360)');
      const { chromium } = require('playwright');
      const B = ENT.B, OUT = ENT.OUT;
      const br = await chromium.launch(), errores = [];
      const M = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }, DK = { viewport: { width: 1360, height: 900 }, locale: 'es-US' };
      const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
      const entrar = async (p, t) => { await p.goto(B + '/entrar'); await q(`delete from otp_codes where phone = $1`, [t]); const a = await api(p, '/api/cuenta/codigo', { telefono: t.replace(/^\+1/, '') }); await api(p, '/api/cuenta/verificar', { telefono: t.replace(/^\+1/, ''), codigo: a.codigoPrueba }); };
      const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
      const contiene = (p, t) => espera(async () => (await texto(p)).includes(t));
      const boton = async (p, n) => { const l = p.getByRole('button', { name: n, exact: true }); for (let i = 0; i < await l.count(); i++) if (await l.nth(i).isVisible()) return true; return false; };
      const pulsar = async (p, n) => { const l = p.getByRole('button', { name: n, exact: true }); for (let i = 0; i < await l.count(); i++) if (await l.nth(i).isVisible()) return l.nth(i).click(); throw new Error(`no hay «${n}» a la vista`); };
      const LOCK360 = 'Este negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): desde aquí no cambias nada de él.';
      // La fila de una lista (PanelBloques «rows»): el texto está en su título o su subtítulo; la fila es el segundo div hacia arriba. Un botón en ESA fila.
      const enFila = async (p, txt, n) => { const f = p.getByText(txt, { exact: false }).first().locator('xpath=ancestor::div[2]'); return (await f.getByRole('button', { name: n, exact: true }).count()) > 0; };
      const fila = (p, txt) => p.getByText(txt, { exact: false }).first().locator('xpath=ancestor::div[2]');
      // (Fusión 0260: lo que queda, (1)) Lo de NH en cada pantalla: un destacado («quitar», lo pone Karla), un cupón por aprobar y una incidencia de entrega
      // abierta (Ulises reparte); la pausa y el número de El Compa, el patrocinio, el evento y su liquidación ya están.
      FEAT = (await q1(`insert into featured (city_id, business_id, mode, to_at, by_staff_id, reason) values ('hzl', $1, 'quitar', now() + interval '7 days', $2, $3) returning id::text`, [NH, K, `Prueba ${TAG}`])).id;
      CUP = (await crudo((k) => k.query(`insert into coupons (business_id, city_id, title, terms, monthly_stock, valid_days, status, created_by) values ($1, 'hzl', $2::jsonb, '{"es":"","en":""}'::jsonb, 10, 30, 'pending', $3) returning id::text`,
        [NH, JSON.stringify({ es: `Cupón ${TAG}`, en: `Coupon ${TAG}` }), H]))).rows[0].id;
      INC = (await crudo((k) => k.query(`insert into delivery_incidents (driver_user, business_id, city_id, kind, note, created_by) values ($1, $2, 'hzl', 'reclamo', $3::jsonb, $4) returning id::text`,
        [U, NH, JSON.stringify({ es: `Prueba ${TAG}`, en: `Test ${TAG}` }), K]))).rows[0].id;
      const { elegirFoto } = require('../lib/elegir-foto.cjs');
      const { medios } = require('../lib/negocio-nuevo.cjs');
      const FOTO_ARCH = ENT.rec('fotos') + '/portada.jpg';
      let shaFoto = null;
      const subir = (p) => elegirFoto(p, FOTO_ARCH, { ruta: /\/api\/medios$/, toque: (x) => x.getByText('Cambiar foto', { exact: true }).first(), listo: (x) => x.getByText('NUEVA', { exact: true }).first().waitFor({ timeout: 30000 }) });
      const LOCKCASO = 'Este caso es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo. No lo tomas';
      // (2 dic · T1) El copiloto encendido para ver «Sugerir respuesta con El Compa» en la ayuda de NM (como adm7i y compa7g: los interruptores del copiloto y
      // de la app, y sin pausa de Hazleton); los interruptores vuelven a como estaban al terminar. La pausa de NH (la de esta prueba) se queda: por eso, NM.
      const flags0 = (await q(`select key, enabled from feature_flags where key in ('compa.use.copilot', 'compa.channel.app')`)).rows;
      await q(`update feature_flags set enabled = true where key in ('compa.use.copilot', 'compa.channel.app')`);
      await q(`update compa_pauses set lifted_at = now(), lifted_by = $1, lift_reason = 'prueba equipo9b2' where lifted_at is null and scope = 'city' and city_id = 'hzl'`, [K]);
      try {
        for (const [cfg, w] of [[M, 390], [DK, 1360]]) {
          const ctx = await br.newContext(cfg), p = await ctx.newPage();
          await medios(ctx);
          p.on('pageerror', (e) => errores.push(e.message));
          await entrar(p, await telDe(H));
          await p.goto(B + `/admin/negocios/${NH}`);
          // (NH está oculto: lo que se le ofrecería a otra persona del equipo es «Mensaje al dueño» y «Restaurar»; «Cierre temporal» es solo de un negocio activo.)
          ok(await contiene(p, LOCK360) && !(await boton(p, 'Mensaje al dueño')) && !(await boton(p, 'Restaurar')) && !(await boton(p, 'Destacar')),
            `${w} · Negocio 360° de su negocio: el candado y ninguna acción`);
          await p.screenshot({ path: `${OUT}eq9b2-n360-propio-${w}.png`, fullPage: true });
          await p.goto(B + `/admin/negocios/${NM}?tab=din`);
          ok(await contiene(p, LOCK360) && !(await boton(p, 'Pro de cortesía')) && !(await boton(p, 'Pausar pagos')), `${w} · Negocio 360° del negocio donde está en el equipo (Dinero): el candado y sin plan ni pagos`);
          await p.screenshot({ path: `${OUT}eq9b2-n360-equipo-${w}.png`, fullPage: true });
          await p.goto(B + `/admin/colas?caso=${PH.sop}`);
          ok(await contiene(p, LOCKCASO) && !(await boton(p, 'Tomar')) && !(await boton(p, 'Resolver con un mensaje')) && !(await boton(p, 'Resolver y devolver')),
            `${w} · Colas › el caso de su negocio: el candado y sin «Tomar» ni decidir`);
          await p.screenshot({ path: `${OUT}eq9b2-caso-negocio-${w}.png`, fullPage: true });
          // (2 dic · T1) La ayuda de NM (está en su equipo; la pidió Ulises), con el copiloto encendido: el candado y sin «Sugerir respuesta con El Compa».
          await p.goto(B + `/admin/colas?caso=${PM.sop}`);
          ok(await contiene(p, LOCKCASO) && !(await boton(p, 'Sugerir respuesta con El Compa')) && !(await boton(p, 'Resolver con un mensaje')) && !(await boton(p, 'Tomar')),
            `${w} · Colas › la ayuda de su negocio: sin «Sugerir respuesta con El Compa»`);
          await p.goto(B + `/admin/colas?caso=${QPH}`);
          ok(await contiene(p, 'Es tuyo (lo escribió o lo subió tu cuenta, o una que se juntó con la tuya, o es una conversación tuya): lo decide otra persona del equipo. No lo tomas.')
            && !(await boton(p, 'Tomar')) && !(await boton(p, 'Ocultar')) && !(await boton(p, 'Se queda')), `${w} · Colas › el reporte de su publicación: el candado y sin «Tomar» ni decidir`);
          await p.screenshot({ path: `${OUT}eq9b2-caso-propio-${w}.png`, fullPage: true });
          // (Fusión 0260: lo que queda, (2)) Soporte: el caso de su negocio sin ninguna acción y con su candado; asignado a ella, «Soltar»; la lista, con el candado.
          await p.goto(B + `/admin/soporte?caso=${TKN}`);
          ok(await contiene(p, SOP_LOCK) && !(await boton(p, 'Tomar')) && !(await boton(p, 'Enviar')) && !(await boton(p, 'Resolver')) && !(await boton(p, 'Pasar a Finanzas'))
            && !(await boton(p, 'Ligar a una operación')) && !(await boton(p, 'Unir a otro caso')) && !(await boton(p, 'Ocultar un mensaje')) && !(await boton(p, 'Resolver y devolver')),
            `${w} · Soporte › el caso de su negocio: el candado y ninguna acción`);
          await p.screenshot({ path: `${OUT}eq9b2-soporte-negocio-${w}.png`, fullPage: true });
          await q(`update support_cases set assigned_staff_id = $2 where number = $1`, [TKN, H]);
          await p.goto(B + `/admin/soporte?caso=${TKN}`);
          ok(await contiene(p, SOP_SOLTAR) && await boton(p, 'Soltar') && !(await boton(p, 'Enviar')) && !(await boton(p, 'Tomar')), `${w} · Soporte › su caso asignado: lo dice y ofrece «Soltar»`);
          await p.screenshot({ path: `${OUT}eq9b2-soporte-soltar-${w}.png`, fullPage: true });
          await pulsar(p, 'Soltar');
          ok(await espera(async () => !(await asigSop(TKN))), `${w} · Soporte › «Soltar» lo suelta`);
          await p.goto(B + `/admin/soporte?q=${TKN}`);
          ok(await contiene(p, SOP_LISTA) && await contiene(p, `${TKN} ·`) && (await texto(p)).includes('TUYO'), `${w} · Soporte › la lista: lo suyo con el candado`);
          await p.screenshot({ path: `${OUT}eq9b2-soporte-lista-${w}.png`, fullPage: true });
          // (Revisión de Fable, M9) El caso de su negocio que ya tenía asignado: lo dice y lo suelta con «Soltar».
          await q(`update queue_items set assigned_to = $2, assigned_at = now() where id = $1::bigint`, [QVIV, H]);
          await p.goto(B + `/admin/colas?caso=${QVIV}`);
          ok(await contiene(p, 'Lo tienes asignado, pero no lo decides tú: suéltalo para que lo tome otra persona del equipo.') && await boton(p, 'Soltar') && !(await boton(p, 'Tomar')),
            `${w} · Colas › el caso de su negocio que tenía asignado: lo dice y ofrece «Soltar»`);
          await p.screenshot({ path: `${OUT}eq9b2-soltar-${w}.png`, fullPage: true });
          await pulsar(p, 'Soltar');
          ok(await espera(async () => !(await asignado(QVIV))), `${w} · «Soltar» lo suelta`);
          // (M3) Las alertas del dinero: la de la devolución fallida de un pedido de NH (la alerta no dice el negocio: es el del pago).
          await p.goto(B + `/admin/planes?tab=ing`);
          ok(await contiene(p, `Devolución fallida ${TAG}`) && (await fila(p, `Devolución fallida ${TAG}`).innerText()).replace(/\s+/g, ' ').includes(DIN) && !(await enFila(p, `Devolución fallida ${TAG}`, 'Me hago cargo'))
            && !(await enFila(p, `Devolución fallida ${TAG}`, 'Resuelta')) && !(await enFila(p, `Devolución fallida ${TAG}`, 'Resolver a mano')) && !(await enFila(p, `Devolución fallida ${TAG}`, 'Devolver otra vez')),
            `${w} · las alertas del dinero: la de su negocio (por el pago) sin «Resuelta» ni «Resolver a mano» (ni «Me hago cargo»), y lo dice`);
          await p.getByText(`Devolución fallida ${TAG}`).first().scrollIntoViewIfNeeded();
          await p.screenshot({ path: `${OUT}eq9b2-alertas-negocio-${w}.png`, fullPage: false });
          // (P1) La de su negocio que tiene a su nombre: solo «Reabrir», y lo dice. A 1360 la suelta desde la pantalla.
          await q(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'me_hago_cargo', $2::uuid, 'equipo9b2: de antes de la regla')`, [ALF, H]);
          await p.goto(B + `/admin/planes?tab=ing`);
          const SOLTAR = 'La tienes a tu nombre, pero no la decides tú: suéltala con «Reabrir» para que la tome otra persona del equipo.';
          ok(await contiene(p, `Devolución fallida ${TAG}`) && (await fila(p, `Devolución fallida ${TAG}`).innerText()).replace(/\s+/g, ' ').includes(SOLTAR) && await enFila(p, `Devolución fallida ${TAG}`, 'Reabrir')
            && !(await enFila(p, `Devolución fallida ${TAG}`, 'Resuelta')) && !(await enFila(p, `Devolución fallida ${TAG}`, 'Me hago cargo')) && !(await enFila(p, `Devolución fallida ${TAG}`, 'Resolver a mano')),
            `${w} · las alertas del dinero: la de su negocio a su nombre, solo «Reabrir»`);
          await p.getByText(`Devolución fallida ${TAG}`).first().scrollIntoViewIfNeeded();
          await p.screenshot({ path: `${OUT}eq9b2-alertas-soltar-${w}.png`, fullPage: false });
          if (w === 1360) {
            await fila(p, `Devolución fallida ${TAG}`).getByRole('button', { name: 'Reabrir', exact: true }).click();
            await p.locator('textarea').last().fill('equipo9b2: es de un negocio mío, la suelto');
            await pulsar(p, 'Reabrir');
            ok(await espera(async () => (await q1(`select action || '|' || staff_id as x from money_alert_notes where alert_id = $1::bigint order by at desc, id desc limit 1`, [ALF])).x === `reabierta|${H}`),
              '1360 · «Reabrir» desde la pantalla la suelta (queda sin dueño, con su nota)');
          } else await q(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'reabierta', $2::uuid, 'equipo9b2: la suelto')`, [ALF, H]);
          // (P2) La diferencia de la conciliación de NH (la tiene Karla): sin acciones, y lo dice.
          await p.goto(B + `/admin/planes?tab=ing&dia=${DIA}`);
          ok(await contiene(p, `pi_eq9b2_${RUN}`) && (await fila(p, `pi_eq9b2_${RUN}`).innerText()).replace(/\s+/g, ' ').includes(DIN)
            && !(await enFila(p, `pi_eq9b2_${RUN}`, 'Resuelta')) && !(await enFila(p, `pi_eq9b2_${RUN}`, 'Reabrir')) && !(await enFila(p, `pi_eq9b2_${RUN}`, 'Me hago cargo')),
            `${w} · Conciliación: la diferencia de su negocio sin acciones`);
          await p.getByText(`pi_eq9b2_${RUN}`).first().scrollIntoViewIfNeeded();
          await p.screenshot({ path: `${OUT}eq9b2-conciliacion-${w}.png`, fullPage: false });
          // ── (Fusión 0260: lo que queda, (1)) Las pantallas que todavía ofrecían el botón sobre lo suyo ──
          await p.goto(B + `/admin/eventos/${EV.e}`);
          ok(await contiene(p, EVT) && await contiene(p, 'ORGANIZA') && !(await boton(p, 'Ocultar del módulo')) && !(await boton(p, 'Verificar')) && !(await boton(p, 'Bloquear publicación')),
            `${w} · Eventos › la ficha de un evento de su negocio: el candado y ninguna acción`);
          await p.screenshot({ path: `${OUT}eq9b2-evento-${w}.png`, fullPage: true });
          await p.goto(B + `/admin/eventos?tab=org&q=${encodeURIComponent(NOM.h)}`);
          ok(await contiene(p, NOM.h) && await contiene(p, LOCK.org) && !(await boton(p, 'Verificar')) && !(await boton(p, 'Bloquear publicación')), `${w} · Eventos › Organizadores: su negocio sin «Verificar» ni «Bloquear publicación»`);
          await p.screenshot({ path: `${OUT}eq9b2-organizadores-${w}.png`, fullPage: true });
          await p.goto(B + `/admin/eventos/liquidaciones?q=${encodeURIComponent(NOM.h)}`);
          ok(await contiene(p, NOM.h) && await contiene(p, LOCK.liq) && await boton(p, 'Ver evento') && !(await boton(p, 'Retener')) && !(await boton(p, 'Soltar')), `${w} · Liquidaciones: la de su negocio sin «Retener» ni «Soltar»`);
          await p.screenshot({ path: `${OUT}eq9b2-liquidaciones-${w}.png`, fullPage: true });
          await p.goto(B + '/admin/crecimiento?t=feat&c=hzl');
          ok(await contiene(p, `Prueba ${TAG}`) && await contiene(p, LOCK.dest) && !(await enFila(p, `Prueba ${TAG}`, 'Retirar')), `${w} · Crecimiento › Destacados: su negocio sin «Retirar»`);
          await p.screenshot({ path: `${OUT}eq9b2-destacados-${w}.png`, fullPage: true });
          await p.goto(B + '/admin/crecimiento?t=pat&c=hzl');
          ok(await contiene(p, NOM.h) && await contiene(p, LOCK.pat) && !(await enFila(p, NOM.h, 'Terminar')), `${w} · Crecimiento › Patrocinios: el de su negocio sin «Terminar»`);
          ok(await contiene(p, `Patrocinado ${TAG}`) && !(await enFila(p, `Patrocinado ${TAG}`, 'Terminar')), `${w} · Crecimiento › Patrocinios: el de un evento que pagó su negocio sin «Terminar»`);
          await p.screenshot({ path: `${OUT}eq9b2-patrocinios-${w}.png`, fullPage: true });
          await p.goto(B + '/admin/gamificacion?tab=cup&c=hzl');
          ok(await contiene(p, `Cupón ${TAG}`) && await contiene(p, LOCK.cup) && !(await enFila(p, `Cupón ${TAG}`, 'Aprobar')) && !(await enFila(p, `Cupón ${TAG}`, 'Rechazar')), `${w} · Gamificación › Cupones: el de su negocio sin acciones`);
          await p.screenshot({ path: `${OUT}eq9b2-cupones-${w}.png`, fullPage: false });
          await p.goto(B + '/admin/repartidores?tab=incid');
          ok(await contiene(p, `Prueba ${TAG}`) && await contiene(p, LOCK.inc) && !(await enFila(p, `Prueba ${TAG}`, 'Resolver')), `${w} · Repartidores › Incidencias: la de su negocio sin «Resolver»`);
          await p.screenshot({ path: `${OUT}eq9b2-incidencias-${w}.png`, fullPage: false });
          await p.goto(B + '/admin/compa?tab=ctl');
          ok(await contiene(p, `Prueba ${TAG}`) && await contiene(p, LOCK.cpa) && !(await enFila(p, `Prueba ${TAG}`, 'Levantar')), `${w} · El Compa: la pausa de su negocio sin «Levantar»`);
          await fila(p, `Prueba ${TAG}`).scrollIntoViewIfNeeded();
          await p.screenshot({ path: `${OUT}eq9b2-compa-pausa-${w}.png`, fullPage: false });
          await p.goto(B + '/admin/compa?tab=can');
          ok(await contiene(p, `Prueba ${TAG}`) && await contiene(p, LOCK.cpa) && !(await enFila(p, `Prueba ${TAG}`, 'Retirar')), `${w} · El Compa › Canales: el número de su negocio sin «Retirar»`);
          await fila(p, `Prueba ${TAG}`).scrollIntoViewIfNeeded();
          await p.screenshot({ path: `${OUT}eq9b2-compa-numero-${w}.png`, fullPage: false });
          // Catálogo: la foto que sube es la misma (sha256) que una de NH. La primera vez (control) todavía no lo es: sí ofrece «Poner de portada»; después
          // NH tiene esa foto y la misma subida ya no lo ofrece.
          // conf3 (confirmación 48298634315, iPhone SE): la app sube la foto reducida en el teléfono y, si esa no llega (400 de WebKit), la reintenta con el
          // archivo ORIGINAL (lib/subir-foto.ts, subidaReintenta): el servidor la guarda con otro sha256. NH tiene la foto en las DOS formas en que la app
          // la puede guardar (la reducida, de la subida de control, y la original, subida aquí desde Node con la sesión de Hilda), así la prueba no depende
          // de si WebKit dejó pasar la primera subida. Guardián fotoSuyaDosFormas.
          await p.goto(B + '/admin/catalogo?c=NEG-EDU');
          await p.locator('text=PORTADA DE LA PÁGINA').first().waitFor();
          if (!shaFoto) {
            await subir(p);
            ok(await boton(p, 'Poner de portada') && !(await texto(p)).includes(FOTO_CAT), 'control: una foto que no es de su negocio sí ofrece «Poner de portada»');
            shaFoto = (await q1(`select sha256 from media where uploaded_by = $1::uuid and owner_kind = 'user' and url like '/medios/n/%' order by created_at desc limit 1`, [H])).sha256;
            const { enviar, multipart, LIMITE } = require('../lib/subida-cruda.cjs');
            const cookie = (await p.context().cookies(B)).map((c) => `${c.name}=${c.value}`).join('; ');
            const st = await enviar(B + '/api/medios', { cookie, origin: B, 'content-type': `multipart/form-data; boundary=${LIMITE}` }, multipart(require('fs').readFileSync(FOTO_ARCH), 'portada.jpg', 'image/jpeg'), true);
            const shaOriginal = (await q1(`select sha256 from media where uploaded_by = $1::uuid and owner_kind = 'user' and url like '/medios/n/%' order by created_at desc limit 1`, [H])).sha256;
            ok(st === 200 && !!shaFoto && !!shaOriginal, `la foto queda en NH en sus dos formas: la reducida en el teléfono y la original (${st}, ${shaFoto === shaOriginal ? 'el mismo sha' : 'dos sha'})`);
            for (const [k, sha] of [['cat', shaFoto], ['cat-original', shaOriginal]])
              await crudo((c) => c.query(`insert into media (owner_kind, owner_id, url, uploaded_by, status, sha256) values ('business', $1, $2, $3::uuid, 'visible', $4)`, [NH, `/medios/n/eq9b2-${RUN}-${k}.jpg`, H, sha]));
            await pulsar(p, 'Descartar');
          }
          await subir(p);
          ok(await contiene(p, FOTO_CAT) && !(await boton(p, 'Poner de portada')) && await boton(p, 'Descartar'), `${w} · Catálogo: la foto de su negocio sin «Poner de portada»`);
          await p.getByText(FOTO_CAT).first().evaluate((e) => e.scrollIntoView({ block: 'center' }));
          await p.screenshot({ path: `${OUT}eq9b2-catalogo-${w}.png`, fullPage: false });
          await pulsar(p, 'Descartar');
          await p.goto(B + `/admin/contenido?q=${encodeURIComponent(TAG)}`);
          ok(await contiene(p, 'Lo que escribió tu cuenta (o una que se juntó con la tuya) y lo de un negocio tuyo sale sin acciones: lo decide otra persona del equipo.') && await contiene(p, `${TAG} de Hilda`),
            `${w} · Contenido: lo suyo sin acciones y lo dice`);
          await p.screenshot({ path: `${OUT}eq9b2-contenido-propio-${w}.png`, fullPage: true });
          await ctx.close();
        }
        // Control: Karla ve las acciones en el negocio de Hilda y en el caso de su negocio.
        const ctx = await br.newContext(DK), p = await ctx.newPage();
        await entrar(p, await telDe(K));
        await p.goto(B + `/admin/negocios/${NH}`);
        ok(await espera(() => boton(p, 'Mensaje al dueño')) && await boton(p, 'Restaurar') && !(await texto(p)).includes(LOCK360), 'control: Karla ve las acciones del Negocio 360° de NH («Mensaje al dueño», «Restaurar»)');
        await p.goto(B + `/admin/colas?caso=${PH.sop}`);
        ok(await espera(() => boton(p, 'Resolver con un mensaje')) && !(await texto(p)).includes('Este caso es de un negocio tuyo'), 'control: Karla ve «Resolver con un mensaje» en el caso de NH');
        await p.goto(B + `/admin/colas?caso=${PM.sop}`);
        ok(await espera(() => boton(p, 'Sugerir respuesta con El Compa')) && await boton(p, 'Resolver con un mensaje'), 'control: Karla ve «Sugerir respuesta con El Compa» en la ayuda de NM (el copiloto encendido)');
        // (Fusión 0260: lo que queda, (2)) Soporte: Karla sí atiende el caso de NH (tomar, responder, pasar, «Resolver y devolver»).
        await p.goto(B + `/admin/soporte?caso=${TKN}`);
        ok(await espera(() => boton(p, 'Enviar')) && await boton(p, 'Tomar') && await boton(p, 'Pasar a Finanzas') && await boton(p, 'Resolver y devolver') && !(await texto(p)).includes(SOP_N),
          'control: Karla ve «Tomar», «Enviar», «Pasar a Finanzas» y «Resolver y devolver» en el caso de Soporte de NH');
        await p.goto(B + `/admin/planes?tab=ing`);
        ok(await contiene(p, `Devolución fallida ${TAG}`) && await enFila(p, `Devolución fallida ${TAG}`, 'Resuelta') && await enFila(p, `Devolución fallida ${TAG}`, 'Me hago cargo') && !(await fila(p, `Devolución fallida ${TAG}`).innerText()).includes('Ese dinero es de un negocio tuyo'),
          'control: en las alertas de Karla, la de NH sí ofrece «Resuelta» y «Me hago cargo» (no es de un negocio suyo)');
        // (Fusión 0260: lo que queda, (1)) Control: Karla sí ve cada acción sobre lo de NH (la misma fila que Hilda ve sin botón).
        await p.goto(B + `/admin/eventos/${EV.e}`);
        ok(await espera(() => boton(p, 'Ocultar del módulo')) && await boton(p, 'Verificar') && !(await texto(p)).includes(EVT), 'control: Karla ve «Ocultar del módulo» y «Verificar» en la ficha del evento de NH');
        await p.goto(B + `/admin/eventos/liquidaciones?q=${encodeURIComponent(NOM.h)}`);
        ok(await espera(() => boton(p, 'Soltar')) && !(await texto(p)).includes(LOCK.liq), 'control: Karla ve «Soltar» en la liquidación de NH');
        const filas = [['/admin/crecimiento?t=feat&c=hzl', `Prueba ${TAG}`, 'Retirar'], ['/admin/crecimiento?t=pat&c=hzl', NOM.h, 'Terminar'], ['/admin/crecimiento?t=pat&c=hzl', `Patrocinado ${TAG}`, 'Terminar'],
          [`/admin/planes?tab=ing&dia=${DIA}`, `pi_eq9b2_${RUN}`, 'Resuelta'], ['/admin/gamificacion?tab=cup&c=hzl', `Cupón ${TAG}`, 'Aprobar'],
          ['/admin/repartidores?tab=incid', `Prueba ${TAG}`, 'Resolver'], ['/admin/compa?tab=ctl', `Prueba ${TAG}`, 'Levantar'], ['/admin/compa?tab=can', `Prueba ${TAG}`, 'Retirar']];
        const vistas = [];
        for (const [u, txt, b] of filas) { await p.goto(B + u); vistas.push((await contiene(p, txt)) && await enFila(p, txt, b) ? '' : `${u} sin «${b}»`); }
        ok(vistas.every((x) => !x), `control: Karla ve «Retirar», «Terminar», «Aprobar», «Resolver», «Levantar» y «Retirar» en la fila de NH${vistas.some(Boolean) ? ` (${vistas.filter(Boolean).join(' | ')})` : ''}`);
        await ctx.close();
        ok(!errores.length, `sin errores en la página${errores.length ? `: ${errores.slice(0, 3).join(' | ')}` : ''}`);
      } finally {
        await br.close();
        for (const f of flags0) await q(`update feature_flags set enabled = $2 where key = $1`, [f.key, f.enabled]).catch(() => undefined);
      }
    }
  } finally {
    // Lo abierto de la prueba se cierra (nada se borra): los casos, la ayuda, los reportes, el patrocinio, la liquidación, los negocios y el rol de las dos.
    await q(`update queue_items set status = 'decided', decision = 'prueba', reason = 'equipo9b2', decided_at = now(), assigned_to = null where id = any($1::bigint[]) and status = 'open'`,
      [[PH.sop, PV.sop, PM.sop, QPH, QPG, QPU, RNH.q, RHV.q, QVIV, QCH, APEV.q, AORG.q]]).catch(() => undefined);
    await q(`update help_requests set status = 'resolved', resolution = 'equipo9b2', resolved_at = now(), resolved_by = $1, closed_by = 'admin' where id = any($2::bigint[]) and status <> 'resolved'`, [K, [PH.h, PV.h, PM.h]]).catch(() => undefined);
    await q(`update content_reports set status = 'dismissed', decided_by = $1, decided_at = now() where target_kind = 'com_post' and target_id = any($2::text[]) and status = 'open'`, [K, [PHP, PG, PU]]).catch(() => undefined);
    await q(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'resuelta', $2::uuid, 'equipo9b2: prueba'), ($3::bigint, 'resuelta', $2::uuid, 'equipo9b2: prueba')`, [REV, K, ALF]).catch(() => undefined);
    await crudo((k) => k.query(`update event_sponsorships set status = 'terminado', ended_at = now(), end_kind = 'admin', end_reason = 'equipo9b2' where id = $1::bigint and status = 'activo'`, [PATE])).catch(() => undefined);
    if (FEAT) await q(`update featured set retired_at = now(), retired_by = $2, retired_reason = 'equipo9b2' where id = $1::bigint and retired_at is null`, [FEAT, K]).catch(() => undefined);
    if (CUP) await crudo((k) => k.query(`update coupons set status = 'ended', ended_by = 'admin', ended_reason = 'equipo9b2', ended_at = now() where id = $1::bigint and status <> 'ended'`, [CUP])).catch(() => undefined);
    if (INC) await crudo((k) => k.query(`update delivery_incidents set status = 'resolved', resolution = 'equipo9b2', resolved_by = $2, resolved_at = now() where id = $1::bigint and status = 'open'`, [INC, K])).catch(() => undefined);
    await q(`update support_cases set status = 'resolved', resolved_by = 'staff', resolved_at = now(), assigned_staff_id = null where id = any($1::bigint[]) and status <> 'resolved'`, [[KN.id, KP.id, KV.id, KA.id, KC.id]]).catch(() => undefined);
    await q(`update compa_pauses set lifted_at = now(), lifted_by = $2, lift_reason = 'equipo9b2' where id = $1::bigint and lifted_at is null`, [PAUSA, K]).catch(() => undefined);
    await q(`update compa_channel_numbers set status = 'retired', retired_at = now(), retired_by = $2, retire_reason = 'equipo9b2' where id = $1::bigint and status = 'active'`, [NUM, K]).catch(() => undefined);
    await crudo((k) => k.query(`update appeals set status = 'upheld', decided_by = $2, decided_at = now(), decision_reason = 'equipo9b2' where id = any($1::bigint[]) and status = 'open'`, [[APEV.a, AORG.a], K])).catch(() => undefined);
    await crudo((k) => k.query(`update sponsorships set status = 'terminado', ended_at = now(), end_kind = 'admin', end_reason = 'equipo9b2' where id = $1::bigint and status = 'activo'`, [PAT_ID])).catch(() => undefined);
    await crudo((k) => k.query(`update event_settlements set status = 'pending', hold_kind = null where id = $1::bigint and status = 'held'`, [EV.s])).catch(() => undefined);
    await q(`update stripe_accounts set payouts_paused = false where business_id = $1`, [NH]).catch(() => undefined);
    await q(`update business_members set status = 'removed', removed_reason = 'left', panel_access = '{}' where user_id = $1 and status = 'active'`, [H]).catch(() => undefined);
    await q(`update businesses set status = 'closed' where id = any($1::text[]) and status <> 'closed'`, [[NH, NG, NM, NS, NV]]).catch(() => undefined);
    await q(`update staff_members set status = 'removed' where user_id = any($1::uuid[])`, [[H, K]]).catch(() => undefined);
    await q(`update sessions set signed_out_at = now() where user_id = any($1::uuid[]) and signed_out_at is null`, [[H, K]]).catch(() => undefined);
    await db.end().catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} equipo9b2: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error('✗', e.stack || e); process.exit(1); });
