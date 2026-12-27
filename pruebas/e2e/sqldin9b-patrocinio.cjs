// 9b (28 nov, LAUNCH «Consultas que ninguna prueba ejecuta», 2ª parte) · lib/patrocinio-evento.ts: las consultas que ninguna prueba ejecutaba (la medida de
// pruebas/lib/consultas-medir.cjs), contra la base de pruebas y con una pasarela de mentira (sin servidor), con los archivos REALES (patrocinio-evento,
// patrocinio, cobro-fuera, cobros, consulta-pasarela, devolucion-consulta, revision-pasarela, dinero-alertas) transpilados por pruebas/lib/ts-servidor.cjs
// (la armazón de din9t8):
//   1. «Renovar solo» (renovarSoloEvento) de un patrocinio de evento: encender y apagar, cada vez con su auditoría (en la misma transacción); otro negocio,
//      otro evento, uno «hasta el evento», uno sin tarjeta o uno terminado: «Ese patrocinio ya terminó» y nada cambia; un id que no es: «no existe».
//   2. La renovación sola que ya salió a Stripe sin respuesta (en camino) y, cuando se termina con la misma llave, el patrocinio nuevo no cabe (mientras
//      Stripe no contestaba, el evento tomó otro patrocinio en esas fechas): el viejo termina con su nota («no quedaba puesto»), no se crea el nuevo, la
//      intención queda hecha (un solo cobro en Stripe) y el equipo de dinero tiene UNA alerta offsession_unapplied («No se aplicó. Decide si se
//      devuelve», ES/EN); el negocio recibe biz_patevt_no_renovo con el motivo (ES/EN). Al final el equipo la marca resuelta.
// Cada patrocinio se termina por su función de un solo patrocinio (renovacionConsultadaEvt), no por el barrido de todos: nada de otras corridas se toca.
// Precondiciones propias (corre dos veces seguidas): su negocio, sus eventos y sus patrocinios (en Scranton, para no ocupar los puestos de Hazleton de las
// demás pruebas); al final lo vivo se termina y deja libre su puesto.
// Uso: DATABASE_URL=… node pruebas/e2e/sqldin9b-patrocinio.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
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
// 29 nov (0247) · Con lo que se pasó (href, unaVez) y diciendo que quedó (como avisos › avisar): el aviso de la renovación que espera al banco lo mira.
const avisos = { avisar: async (u, t, v, o) => { avisados.push(['u', u, t, v, o]); return true; }, avisarMuchos: async () => undefined, avisarNegocio: async (b, t, v, o) => { avisados.push(['b', b, t, v, o]); return true; } };
const auditarStaff = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, after, reason) values ('staff', $1, $2, $3, $4, $5, $6)`,
  [a.actor, a.action, a.targetKind, a.targetId ?? null, JSON.stringify(a.after ?? null), a.reason ?? null]);
// La pasarela de mentira (la de din9t8): una vez por llave, como Stripe con Idempotency-Key; `plan` solo para las llaves de ESTA prueba (para).
// conf3 · Lo que esta mentira no modela lo contesta el simulador real (pruebas/lib/pasarela-mentira.cjs): el barrido recoge lo que otra prueba dejó.
const P = completarPasarela({
  modo: () => 'simulador', plan: [], para: null, idems: [], cargos: new Map(),
  paso(idem) { return this.plan.length && (!this.para || idem.startsWith(this.para)) ? this.plan.shift() : 'ok'; },
  // 29 nov (0247) · El banco que pide autenticar (como ···· 3184): su intento queda esperando (abiertos) y lo que se suelta, contado (liberadas).
  abiertos: new Map(), liberadas: [], ult3ds: null,
  cobro(x) {
    this.idems.push(x.idem);
    const paso = this.paso(x.idem);
    if (paso === '3ds') { const pi = `pi_fake_s9bpa_${hex()}`; this.abiertos.set(pi, 'requires_action'); this.ult3ds = pi; return { ok: false, codigo: 'authentication_required', pi, mensaje: { es: 'Tu banco pide confirmar.', en: 'Your bank asks to confirm.' } }; }
    if (paso === 'red') return { ok: false, codigo: 'error', mensaje: { es: 'Tu banco no respondió.', en: 'No answer.' } };
    if (!this.cargos.has(x.idem)) this.cargos.set(x.idem, { id: `pi_fake_s9bp_${hex()}`, n: x.centavos });
    if (paso === 'red-pero-hizo') return { ok: false, codigo: 'error', mensaje: { es: 'Tu banco no respondió.', en: 'No answer.' } };
    return { ok: true, id: this.cargos.get(x.idem).id, marca: 'visa', ultimos4: '4242' };
  },
  async cobrarFuera(x) { return this.cobro(x); },
  // 0247 · Con quien paga y de qué es (la renovación sola de un patrocinio), la verificación queda a su nombre como la deja pasarela › cobrarDirecto.
  async cobrarDirecto(x) {
    const r = this.cobro(x);
    if (r.codigo !== 'authentication_required' || !x.usuario || !x.verif) return r;
    const vence = (await D.db().query(`insert into payment_actions (pi, base_idem, idem, user_id, business_id, city_id, kind, amount_cents, pm, expires_at)
      values ($1, $2, $3, $4::uuid, $5, $6, $7, $8, $9, now() + make_interval(mins => $10::int)) returning to_char(expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as vence`,
    [r.pi, x.verif.base, x.idem, x.usuario.id, x.usuario.negocio ?? null, x.usuario.ciudad ?? null, x.verif.kind, x.centavos, x.pm, x.verif.minutos ?? 15])).rows[0].vence;
    return { ...r, secreto: 'x', verificar: { pi: r.pi, secreto: 'x', monto: x.centavos, pm: x.pm, vence, renovacion: false, que: x.verif.que } };
  },
  async intento(pi) { const e = this.abiertos.get(pi); return e ? { estado: e, monto: 0, capturado: 0, secreto: null, marca: 'visa', ultimos4: '3184', huella: null } : null; },
  async retener() { return { ok: true, pi: `pi_fake_s9bph_${hex()}`, estado: 'retenido', marca: 'visa', ultimos4: '4242' }; },
  async liberar(pi) { this.liberadas.push(pi); if (this.abiertos.get(pi) === 'requires_action') this.abiertos.set(pi, 'canceled'); return { ok: true }; }, cliente: async () => null, buscarCobro: async () => ({ ok: false }), buscarTransferencia: async () => ({ ok: false }),
  devolver: async () => ({ ok: true, id: `re_fake_s9bp_${hex()}` }), buscarDevolucion: async () => ({ ok: true, hallado: null }),
  cobrosCon(pref) { return [...this.cargos.keys()].filter((k) => k.startsWith(pref)).length; },
}, D);
const K = {}, DC = {}, RV = {}, PA = {}, PE = {}, CF = {};
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos, './admin': { auditar: auditarStaff }, './consulta-pasarela': K, './devolucion-consulta': DC,
  './revision-pasarela': RV, './patrocinio': PA, './evt-liquidacion': {}, './cobro-fuera': CF, './suscripcion': {}, './renovar-retencion': {} });
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './pagos/pasarela': { pasarela: P }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': K, './devolucion-consulta': DC });
Object.assign(K, cargar('apps/web/lib/consulta-pasarela.ts', { './db': D, './cobros': cobros, './pagos/pasarela': { pasarela: P }, './dinero-alertas': alertas }));
Object.assign(DC, cargar('apps/web/lib/devolucion-consulta.ts', { './db': D, './cobros': cobros, './consulta-pasarela': K, './boletos-despues': {}, './evt-liquidacion': {}, './revision-pasarela': RV,
  './admin': { auditar: auditarStaff }, './patrocinio': PA }));
Object.assign(CF, cargar('apps/web/lib/cobro-fuera.ts', { './db': D, './avisos': avisos, './cobros': cobros, './pagos/pasarela': { pasarela: P }, './dinero-alertas': alertas, './planes': {}, './rentas': {}, './patrocinio': PA,
  './patrocinio-evento': PE, './consulta-pasarela': K }));
Object.assign(RV, cargar('apps/web/lib/revision-pasarela.ts', { './db': D, './cobros': cobros, './pagos/pasarela': { pasarela: P }, './cobro-fuera': CF, './dinero-alertas': alertas, './admin': { auditar: auditarStaff },
  './consulta-pasarela': K, './suscripcion': {}, './evt-liquidacion': {}, './renovar-retencion': {}, './devolucion-consulta': DC, './patrocinio': PA }));
const valoresPat = async () => ({ patrocinio_semana_cents: 1500, patrocinio_mes_cents: 4500, patrocinio_puestos: 6, patrocinio_dias_adelante: 30, patrocinio_evt_semana_cents: 2000, patrocinio_evt_mes_cents: 6000, patrocinio_evt_puestos: 6 });
Object.assign(PA, cargar('apps/web/lib/patrocinio.ts', { './monto-visto': cargar('apps/web/lib/monto-visto.ts', {}), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './config': { valores: valoresPat }, './db': D, './cobros': cobros, './cobro-fuera': CF, './pagos/pasarela': { pasarela: P }, './categoria': {},
  './dinero-alertas': alertas, './avisos': avisos, './consulta-pasarela': K, './patrocinio-evento': PE }));
Object.assign(PE, cargar('apps/web/lib/patrocinio-evento.ts', { './monto-visto': cargar('apps/web/lib/monto-visto.ts', {}), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './config': { valores: valoresPat }, './db': D, './pagos/pasarela': { pasarela: P }, './patrocinio': PA, './avisos': avisos, './cobro-fuera': CF,
  './cobros': cobros, './evt-publico': {} }));

const db = D.db();
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const n1 = async (s, v = []) => Number((await q1(s, v)).n);
async function crudo(fn) {
  const k = await db.connect();
  try { await k.query('set session_replication_role = replica'); return await fn(k); } finally { await k.query('set session_replication_role = default').catch(() => undefined); k.release(); }
}
async function tel() {
  for (let i = 0; i < 500; i++) {
    const t = `+1570555${String(crypto.randomInt(10000)).padStart(4, '0')}`;
    if (!esFijo(t) && !(await db.query(`select 1 from users where phone = $1`, [t])).rowCount) return t;
  }
  throw new Error('no quedó un +1570555xxxx libre');
}
const CI = 'scr';
const vivos = [];
// Un evento publicado del negocio (dentro de 30 días) y su patrocinio de 1 semana pagado (como lo deja la compra); `vencido`: ya llegó a su fin, con «renovar».
// 29 nov (0247) · o.ciudad: otra ciudad (la compra solo se intenta en una que ya abrió: Hazleton).
async function patEvento(b, u, pm, o = {}) {
  const ci = o.ciudad ?? CI;
  return crudo(async (k) => {
    const e = (await k.query(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at)
                               values ($1, $2, $3, 'noche', '{"es":"Prueba sql9b","en":"Test sql9b"}'::jsonb, current_date + 30, 1200, 1320, 'free', 'live', now()) returning id::text`, [`s9bp-${hex()}`, ci, b])).rows[0].id;
    await k.query(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date, listable, status) values ($1::bigint, $2, now() + interval '30 days', now() + interval '30 days 2 hours', now() + interval '30 days', current_date + 30, true, 'scheduled')`, [e, ci]);
    const id = (await k.query(`insert into event_sponsorships (event_id, business_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew)
                                values ($1::bigint, $2, $3, $4::timestamptz, $5::timestamptz, $6, 'activo', 2000, $7, $8, $9) returning id::text`,
      [e, b, ci, o.vencido ? new Date(Date.now() - 7 * 864e5 - 60e3) : new Date(Date.now() - 864e5), o.vencido ? new Date(Date.now() - 60e3) : new Date(Date.now() + 6 * 864e5), o.dur ?? 'week', u,
        o.sinTarjeta ? null : pm, !!o.vencido])).rows[0].id;
    await k.query(`insert into sponsorship_payments (kind, ref_id, business_id, city_id, payer_user_id, amount_cents, pi, idem_key, card_brand, card_last4, reason) values ('evento', $1::bigint, $2, $3, $4, 2000, $5, $6, 'visa', '4242', 'compra')`,
      [id, b, ci, u, `pi_fake_s9bpc_${hex()}`, `pat-evento-${e}-${crypto.randomUUID()}`]);
    vivos.push(id);
    return { id, e };
  });
}
const pat = (id) => q1(`select status as st, auto_renew as ar, end_kind as ek, renew_note as nota from event_sponsorships where id = $1::bigint`, [id]);
const auditadas = (accion, e) => n1(`select count(*)::int as n from audit_entries where action = $1 and target_kind = 'event' and target_id = $2`, [accion, e]);

(async () => {
  try {
    const u = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Prueba', 'Sql9b') returning id::text`, [await tel()])).id;
    const neg = async (s) => (await q1(`insert into businesses (id, city_id, category_id, name, status) values ($1, $2, 'NEG-FOOD', $3, 'active') returning id`, [`p9b-${hex()}-${s}`, CI, `Prueba sql9b pat ${s}`])).id;
    // 29 nov · Lo que dejó vivo una corrida anterior que se cortó (p. ej. la renovación que el flujo creó, renewed_from, sin llegar a anotarse para limpiar)
    // ocupa puestos de Eventos en la ciudad de la prueba en las fechas de las renovaciones de esta: se termina antes de empezar (solo negocios de esta prueba).
    await db.query(`update event_sponsorships set status = 'terminado', end_kind = 'admin', end_reason = 'Prueba sql9b (de una corrida anterior)', ended_at = now(), auto_renew = false
                     where business_id like 'p9b-%' and status in ('activo', 'reservado')`);
    const b = await neg('a'), otro = await neg('b');
    await db.query(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [b, u]);
    const pm = `pm_fake_s9bp_${hex()}`;
    await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ($1, $2, 'visa', '4242', '12/30', true, true)`, [u, pm]);

    // ── 1 · «Renovar solo» ──
    console.log('1 · «Renovar solo» de un patrocinio de evento');
    {
      const T = await patEvento(b, u, pm);
      const on = await PE.renovarSoloEvento(b, T.e, u, T.id, true);
      ok(on.ok && (await pat(T.id)).ar === true && await auditadas('patrocinio_evento.renovar_solo_on', T.e) === 1, 'encender: renueva solo, con su auditoría');
      const au = await q1(`select actor_id::text as a, city_id as c, after from audit_entries where action = 'patrocinio_evento.renovar_solo_on' and target_id = $1`, [T.e]);
      ok(au.a === u && au.c === CI && au.after.patrocinio === T.id, '… quién, la ciudad y el patrocinio en la auditoría');
      const off = await PE.renovarSoloEvento(b, T.e, u, T.id, false);
      ok(off.ok && (await pat(T.id)).ar === false && await auditadas('patrocinio_evento.renovar_solo_off', T.e) === 1, 'apagar: ya no renueva, con su auditoría');
      const ya = { es: 'Ese patrocinio ya terminó.', en: 'That sponsorship already ended.' };
      const igual = (r) => !r.ok && r.msg.es === ya.es && r.msg.en === ya.en;
      ok(igual(await PE.renovarSoloEvento(otro, T.e, u, T.id, true)) && (await pat(T.id)).ar === false, 'otro negocio: «Ese patrocinio ya terminó» (ES/EN) y nada cambia');
      const T2 = await patEvento(b, u, pm);
      ok(igual(await PE.renovarSoloEvento(b, T2.e, u, T.id, true)) && (await pat(T.id)).ar === false, 'el patrocinio con otro evento: nada cambia');
      const H = await patEvento(b, u, pm, { dur: 'until_event' }), S = await patEvento(b, u, pm, { sinTarjeta: true });
      ok(igual(await PE.renovarSoloEvento(b, H.e, u, H.id, true)) && (await pat(H.id)).ar === false, '«hasta el evento» no se renueva');
      ok(igual(await PE.renovarSoloEvento(b, S.e, u, S.id, true)) && (await pat(S.id)).ar === false, 'sin la tarjeta del pago no se renueva');
      await db.query(`update event_sponsorships set status = 'terminado', end_kind = 'admin', end_reason = 'Prueba sql9b', ended_at = now(), auto_renew = false where id = $1::bigint`, [T2.id]);
      ok(igual(await PE.renovarSoloEvento(b, T2.e, u, T2.id, true)) && (await pat(T2.id)).ar === false, 'uno terminado: nada cambia');
      ok(await auditadas('patrocinio_evento.renovar_solo_on', T2.e) === 0 && await auditadas('patrocinio_evento.renovar_solo_on', H.e) === 0, '… y sin auditoría de lo que no cambió');
      const r = await PE.renovarSoloEvento(b, T.e, u, 'abc', true);
      ok(!r.ok && r.msg.es === 'Ese patrocinio no existe.' && r.msg.en === 'That sponsorship does not exist.', 'un id que no es: «no existe» (ES/EN)');
    }

    // ── 2 · La renovación que salió y ya no cabe ──
    console.log('2 · La renovación sola mandada sin respuesta y, al terminarla, el patrocinio nuevo ya no cabe');
    {
      const T = await patEvento(b, u, pm, { vencido: true });
      const idem = `pat-evento-renov-${T.id}`;
      P.para = idem; P.plan = ['red-pero-hizo'];
      await PE.renovacionConsultadaEvt(T.id);
      const I0 = (await db.query(`select status as st, sent_at is not null as mandada, idem_key as k, amount_cents::int as amt from offsession_charges where kind = 'patrocinio_evento' and ref_id = $1`, [T.id])).rows;
      ok((await pat(T.id)).st === 'activo' && I0.length === 1 && I0[0].st === 'pending' && I0[0].mandada, 'sin respuesta: el patrocinio sigue, la intención en camino (mandada)');
      // Mientras Stripe no contestaba, el evento tomó otro patrocinio en las fechas del período nuevo.
      const R = await crudo(async (k) => (await k.query(`insert into event_sponsorships (event_id, business_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew)
          values ($1::bigint, $2, $3, now() + interval '1 hour', now() + interval '3 days', 'week', 'reservado', 2000, $4, $5, false) returning id::text`, [T.e, b, CI, u, pm])).rows[0].id);
      vivos.push(R);
      const n0 = avisados.length;
      await PE.renovacionConsultadaEvt(T.id);
      const t = await pat(T.id);
      ok(t.st === 'terminado' && t.ek === 'vencio' && t.nota === 'no quedaba puesto', `el viejo termina con su nota (${t.st}, ${t.ek}, «${t.nota}»)`);
      ok(!(await q1(`select 1 as x from event_sponsorships where renewed_from = $1::bigint`, [T.id])) && (await pat(R)).st === 'reservado', 'no se crea el nuevo y el otro patrocinio del evento no se toca');
      const I = (await db.query(`select id::text, status as st, idem_key as k, amount_cents::int as amt from offsession_charges where kind = 'patrocinio_evento' and ref_id = $1`, [T.id])).rows;
      ok(I.length === 1 && I[0].st === 'done' && P.cobrosCon(idem) === 1, 'la intención queda hecha con la MISMA llave: un solo cobro en Stripe');
      ok(await n1(`select count(*)::int as n from sponsorship_payments where idem_key like $1 || '%'`, [idem]) === 0, 'nada se anota como renovación pagada en el libro del patrocinio (no se aplicó)');
      const al = await q1(`select count(*)::int as n, min(id)::text as id, min(amount_cents)::int as amt, min(business_id) as biz, min(detail->>'es') as es, min(detail->>'en') as en from money_alerts where kind = 'offsession_unapplied' and subject_id = $1`, [I[0].k]);
      ok(al.n === 1 && al.amt === I[0].amt && al.biz === b && al.es.includes(`al renovar el patrocinio de evento ${T.id} ya no quedaba puesto.`) && al.es.includes('No se aplicó. Decide si se devuelve.')
        && al.en.includes(`when renewing event sponsorship ${T.id} there was no slot left.`) && al.en.includes('It was not applied. Decide whether to refund it.'), `UNA alerta offsession_unapplied al equipo de dinero (ES/EN): «${al.es}»`);
      const av = avisados.slice(n0).filter((a) => a[2] === 'biz_patevt_no_renovo');
      ok(av.length === 1 && av[0][1] === b && av[0][3].motivo.es === 'no quedaba puesto' && av[0][3].motivo.en === 'there was no slot left', 'el negocio: biz_patevt_no_renovo con el motivo (ES/EN)');
      await PE.renovacionConsultadaEvt(T.id);
      ok(P.cobrosCon(idem) === 1 && await n1(`select count(*)::int as n from money_alerts where kind = 'offsession_unapplied' and subject_id = $1`, [I[0].k]) === 1 && avisados.slice(n0).filter((a) => a[2] === 'biz_patevt_no_renovo').length === 1,
        'otra pasada: nada más (ni cobro, ni alerta, ni aviso)');
      const equipo = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Equipo', 'Sql9b') returning id::text`, [await tel()])).id;
      const nota = await alertas.notaAlerta({ id: equipo, cities: [] }, al.id, 'resuelta', 'Prueba sql9b: se devuelve por su camino.');
      ok(nota.ok, 'el equipo la marca resuelta');
    }

    // ── 3 · 3-D Secure en la renovación sola (29 nov, LAUNCH 9q «La renovación sola de un patrocinio», 0247) ──
    console.log('3 · La renovación sola de un patrocinio de evento que el banco pide autenticar: espera a quien la paga, con su aviso; confirmada se renueva; vencida no');
    {
      // Los de las secciones 1 y 2 que siguen vivos ya no hacen falta y ocupan puestos de Eventos en la ciudad (también en las fechas de las renovaciones).
      await db.query(`update event_sponsorships set status = 'terminado', end_kind = 'admin', end_reason = 'Prueba sql9b', ended_at = now(), auto_renew = false where id = any($1::bigint[]) and status in ('activo', 'reservado')`, [vivos]);
      const verif = (pi) => q1(`select kind, status as st, business_id as biz, user_id::text as uid, base_idem as base, operation_id as op from payment_actions where pi = $1`, [pi]);
      const intE = (id) => q1(`select status as st, last_error as err, stripe_pi as pi, detail from offsession_charges where kind = 'patrocinio_evento' and ref_id = $1 order by id desc limit 1`, [String(id)]);
      const aLaVez = (ci, id) => n1(`select patrocinio_evt_a_la_vez($1, now(), now() + interval '1 day', null) - patrocinio_evt_a_la_vez($1, now(), now() + interval '1 day', $2::bigint) as n`, [ci, id]);
      const espera = async (T) => { P.para = `pat-evento-renov-${T.id}`; P.plan = ['3ds']; await PE.renovacionConsultadaEvt(T.id); P.plan = []; return P.ult3ds; };
      const fila = async (id) => (await db.query(`select ${PA.RENOV_PANEL_SQL('patrocinio_evento', '$2::uuid')} from event_sponsorships s where s.id = $1::bigint`, [id, u])).rows[0];
      const adm = async (id) => (await PE.patrociniosEventosAdmin([], CI, 'es', null, 'todos')).filas.find((x) => x.id === id);
      {
        const T = await patEvento(b, u, pm, { vencido: true }), a0 = avisados.length, pi = await espera(T), V = await verif(pi), I = await intE(T.id);
        ok((await pat(T.id)).st === 'activo' && !(await pat(T.id)).nota && I.st === 'pending' && I.detail?.desde && I.detail?.hasta && V?.kind === 'patrocinio' && V.biz === b && V.uid === u && V.base === `pat-evento-renov-${T.id}-cobro` && V.op === null && !P.liberadas.includes(pi),
          'el banco pide autenticar: el patrocinio del evento sigue, la intención en camino con su período, la verificación a nombre de quien lo paga; nada se suelta');
        const av = avisados.filter((a) => a[2] === 'biz_patevt_verify' && a[4]?.unaVez === `pat_verify:${pi}`);
        ok(av.length === 1 && av[0][0] === 'u' && av[0][1] === u && av[0][3].evento?.es === 'Prueba sql9b' && av[0][3].evento?.en === 'Test sql9b' && av[0][3].horas === '12' && av[0][4].href === `/pago/verificar?pi=${encodeURIComponent(pi)}`
          && !avisados.slice(a0).some((a) => a[2] === 'biz_patevt_no_renovo' || a[2] === 'biz_patevt_termino'),
          'a quien lo pagó: UN aviso biz_patevt_verify (el evento ES/EN, 12 h, el enlace a la hoja); nada de «no se renovó»');
        await PE.renovacionConsultadaEvt(T.id);
        ok(avisados.filter((a) => a[2] === 'biz_patevt_verify' && a[4]?.unaVez === `pat_verify:${pi}`).length === 1 && await aLaVez(CI, T.id) === 1, 'otra pasada no repite el aviso; la renovación guarda su puesto en Eventos de la ciudad');
        const f = await fila(T.id), A = await adm(T.id);
        ok(f.banco?.pi === pi && f.banco.mio === true && f.renovNo === null && A?.banco === 'pendiente', 'el panel del evento y el Super Admin: espera al banco');
        P.abiertos.set(pi, 'succeeded');
        await db.query(`update payment_actions set status = 'verificada' where pi = $1 and status = 'pendiente'`, [pi]);
        const n0 = avisados.length;
        await Promise.all([PA.trasVerificacionPat(pi), PA.trasVerificacionPat(pi)]);
        const N = (await db.query(`select id::text, status as st from event_sponsorships where renewed_from = $1::bigint`, [T.id])).rows, J = await intE(T.id);
        ok((await pat(T.id)).st === 'terminado' && N.length === 1 && N[0].st === 'activo' && J.st === 'done' && J.pi === pi && await n1(`select count(*)::int as n from sponsorship_payments where pi = $1`, [pi]) === 1
          && avisados.slice(n0).filter((a) => a[2] === 'biz_patevt_renovado').length === 1, 'confirmada (la hoja y el webhook a la vez): se renueva con ESE cobro, una vez');
        vivos.push(...N.map((x) => x.id));
      }
      {
        const T = await patEvento(b, u, pm, { vencido: true }), pi = await espera(T);
        await db.query(`update payment_actions set expires_at = now() - interval '1 minute' where pi = $1`, [pi]);
        const n0 = avisados.length;
        await PA.trasVerificacionPat(pi); await PA.trasVerificacionPat(pi);
        const t = await pat(T.id), I = await intE(T.id), av = avisados.slice(n0).filter((a) => a[2] === 'biz_patevt_no_renovo');
        ok(t.st === 'terminado' && t.nota === PA.RENOV_VENCIDA.es && I.err === 'patrocinio_sin_verificar' && P.liberadas.filter((x) => x === pi).length === 1 && av.length === 1 && av[0][3].motivo.es === PA.RENOV_VENCIDA.es && av[0][3].motivo.en === PA.RENOV_VENCIDA.en
          && !(await q1(`select 1 as x from event_sponsorships where renewed_from = $1::bigint`, [T.id])), `vencida: no se renueva («${PA.RENOV_VENCIDA.es}», ES/EN), su intento cancelado una vez, nada nuevo`);
        const f = await fila(T.id), A = await adm(T.id);
        ok(f.banco === null && f.renovNo === 'vencida' && A?.banco === 'vencida' && await aLaVez(CI, T.id) === 0, 'el panel del evento y el Super Admin lo dicen; el puesto queda libre');
      }
      {
        // En Hazleton (ya abrió: se puede comprar): comprar otro en las fechas de la renovación que espera sería cobrar dos veces; «No renovar» la cierra en el acto.
        const T = await patEvento(b, u, pm, { vencido: true, ciudad: 'hzl' }), pi = await espera(T);
        const cp = await PE.comprarPatrocinioEvento(b, T.e, u, { dur: 'week', desde: 'hoy', pm, renovar: false, clave: crypto.randomUUID(), visto: { total: (await valoresPat()).patrocinio_evt_semana_cents } });
        ok(!cp.ok && cp.msg.es === PA.RENOV_BANCO_COMPRA.es && cp.msg.en === PA.RENOV_BANCO_COMPRA.en, `comprar otro patrocinio del evento mientras la renovación espera: «${cp.msg?.es?.slice(0, 55)}…» (no se cobra dos veces)`);
        const r = await PE.renovarSoloEvento(b, T.e, u, T.id, false), I = await intE(T.id);
        ok(r.ok && /no se cobró nada/.test(r.msg?.es ?? '') && (await pat(T.id)).st === 'terminado' && (await pat(T.id)).nota === PA.RENOV_APAGADA.es && I.err === 'patrocinio_no_renueva' && P.liberadas.includes(pi) && await aLaVez('hzl', T.id) === 0,
          `«No renovar» la cierra en el acto: no se cobró nada y el puesto de Hazleton queda libre («${r.msg?.es}»)`);
      }
      // ── Revisión de Fable de 61f4aba (29 nov) ──
      const ints = (id) => n1(`select count(*)::int as n from offsession_charges where kind = 'patrocinio_evento' and ref_id = $1`, [String(id)]);
      {
        // (1) El proceso se corta justo después de rechazar la renovación (vencida) y antes de terminar el patrocinio: la vuelta siguiente del barrido lo termina con
        // ESE motivo y su aviso; nunca anota otra intención ni cobra (antes la cobraba fuera de sesión).
        const T = await patEvento(b, u, pm, { vencido: true }), pi = await espera(T), idem = `pat-evento-renov-${T.id}`;
        await db.query(`update payment_actions set expires_at = now() - interval '1 minute' where pi = $1`, [pi]);
        const rs = CF.rechazarSinCobro;
        CF.rechazarSinCobro = async (...a) => { const r = await rs(...a); if (r) throw new Error('el proceso se cortó antes de terminar el patrocinio'); return r; };
        try { await PA.trasVerificacionPat(pi); } catch { /* se cortó */ } finally { CF.rechazarSinCobro = rs; }
        const t0 = await pat(T.id), I0 = await intE(T.id);
        ok(t0.st === 'activo' && I0.st === 'failed' && I0.err === 'patrocinio_sin_verificar' && await ints(T.id) === 1, 'evento · corte: la renovación quedó rechazada sin cobro y el patrocinio sigue vivo y vencido');
        const n0 = avisados.length, c0 = P.cobrosCon(idem);
        P.para = idem; P.plan = ['ok', 'ok'];
        await PE.barrerPatrociniosEventos(); await PE.barrerPatrociniosEventos();
        P.plan = [];
        const t = await pat(T.id), av = avisados.slice(n0).filter((a) => a[2] === 'biz_patevt_no_renovo' && a[1] === b);
        ok(t.st === 'terminado' && t.nota === PA.RENOV_VENCIDA.es && await ints(T.id) === 1 && P.cobrosCon(idem) === c0 && av.length === 1 && av[0][3].motivo.es === PA.RENOV_VENCIDA.es && av[0][3].motivo.en === PA.RENOV_VENCIDA.en,
          `… la vuelta siguiente lo termina con ese motivo y su aviso, una vez («${PA.RENOV_VENCIDA.es}»): ni otra intención ni cobro`);
      }
      {
        // (3) El evento deja de verse mientras la renovación espera al banco: antes el barrido pausaba un patrocinio ya vencido (aviso «en pausa») y la siguiente mirada
        // cerraba la renovación diciendo «apagaste la renovación». Ahora no se pausa y se cierra sin cobrar, con su motivo.
        const T = await patEvento(b, u, pm, { vencido: true }), pi = await espera(T);
        await db.query(`update event_dates set listable = false where event_id = $1::bigint`, [T.e]);
        const n0 = avisados.length;
        await PE.barrerPatrociniosEventos();
        const pz = await q1(`select paused_at is not null as p from event_sponsorships where id = $1::bigint`, [T.id]);
        ok(!pz.p && !avisados.slice(n0).some((a) => a[2] === 'biz_patevt_pausa' && a[1] === b) && (await intE(T.id)).st === 'pending', 'evento oculto con la renovación esperando al banco: el barrido no lo pausa (ni avisa «en pausa»); la renovación sigue en camino');
        await PE.renovacionConsultadaEvt(T.id);
        const t = await pat(T.id), I = await intE(T.id), av = avisados.slice(n0).filter((a) => a[2] === 'biz_patevt_no_renovo' && a[1] === b), f = await fila(T.id), A = await adm(T.id);
        ok(t.st === 'terminado' && t.nota === PA.RENOV_EVT_NO_SIGUE.es && I.err === 'patrocinio_no_sigue' && P.liberadas.includes(pi) && av.length === 1 && av[0][3].motivo.en === PA.RENOV_EVT_NO_SIGUE.en
          && f.renovNo === 'no_sigue' && A?.banco === 'no_sigue' && !(await q1(`select 1 as x from event_sponsorships where renewed_from = $1::bigint`, [T.id])),
          `… la siguiente mirada la cierra sin cobrar (su intento cancelado) y lo dice así: «${PA.RENOV_EVT_NO_SIGUE.es}» (ES/EN; el panel y el Super Admin también)`);
      }
      {
        // (3) Confirmada justo cuando el evento dejó de verse: el cobro salió y la base no deja aplicarlo (patrocinio_evt_evento): antes el error volvía en cada
        // vuelta con el cobro hecho; ahora termina con su motivo y el equipo de dinero decide (offsession_unapplied, una vez).
        const T = await patEvento(b, u, pm, { vencido: true }), pi = await espera(T);
        await db.query(`update event_dates set listable = false where event_id = $1::bigint`, [T.e]);
        P.abiertos.set(pi, 'succeeded');
        await db.query(`update payment_actions set status = 'verificada' where pi = $1 and status = 'pendiente'`, [pi]);
        const n0 = avisados.length;
        await PA.trasVerificacionPat(pi); await PA.trasVerificacionPat(pi); await PE.renovacionConsultadaEvt(T.id);
        const t = await pat(T.id), I = await intE(T.id), av = avisados.slice(n0).filter((a) => a[2] === 'biz_patevt_no_renovo' && a[1] === b);
        const al = await q1(`select count(*)::int as n, min(detail->>'es') as es from money_alerts where kind = 'offsession_unapplied' and subject_id = $1`, [`pat-evento-renov-${T.id}`]);
        ok(t.st === 'terminado' && t.nota === PA.EVT_NO_APLICA.es && I.st === 'done' && I.pi === pi && al.n === 1 && al.es.includes('el evento ya no estaba publicado') && av.length === 1 && av[0][3].motivo.en === PA.EVT_NO_APLICA.en
          && !(await q1(`select 1 as x from event_sponsorships where renewed_from = $1::bigint`, [T.id])) && await n1(`select count(*)::int as n from sponsorship_payments where pi = $1`, [pi]) === 0,
          `confirmada con el evento ya oculto: no se aplica, termina con su motivo («${PA.EVT_NO_APLICA.es}») y UNA alerta sin aplicar; otra pasada no hace nada más`);
      }
    }
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally {
    // Lo de esta corrida deja libre su puesto (la siguiente corrida cabe).
    await db.query(`update event_sponsorships set status = 'terminado', end_kind = 'admin', end_reason = 'Prueba sql9b', ended_at = coalesce(ended_at, now()), auto_renew = false where id = any($1::bigint[]) and status in ('activo', 'reservado')`, [vivos]).catch(() => undefined);
    await db.end().catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} sqldin9b-patrocinio: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
