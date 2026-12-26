// 24 dic (Productos, S-113) · Qué impide unir dos cuentas, contra la base de pruebas, con los archivos REALES (al-unir, fusionar, sanciones) y el rol de la app: la RLS cuenta.
// 1 cada cosa que impide, en la cuenta que se va y en la que queda; 2 lo que no impide; 3 las dos cuentas bloqueadas: lo que nace a la vez no se cuela; 4 una cuenta unida no
// recibe nada nuevo; 5 la beta de una ciudad pasa; 6 lo que lee cada rol; 7 un código de promotor, una invitación, un reclamo y una solicitud de una cuenta unida; 8 dos pedidos cruzados a la vez. 1, 2 y 5 van en una transacción que se deshace. Uso: node pruebas/e2e/fusion-impide.cjs · Guardián alUnirCuentas.
const ENT = require('../lib/entorno.cjs');
const { cargarApp, cargar } = require('../lib/ts-servidor.cjs');
const { telNuevo } = require('../lib/telefono-libre.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m, x) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${x === undefined ? '' : ` · ${JSON.stringify(x)}`}`); } };
process.on('beforeExit', () => { console.error(`✗ fusion-impide no terminó: se quedó esperando algo después de ${checks} comprobaciones`); process.exit(1); }); // terminar siempre pasa por process.exit
const RUN = crypto.randomBytes(4).toString('hex'), DUENO = ENT.DBURL;
process.env.DATABASE_URL = `${DUENO}${DUENO.includes('?') ? '&' : '?'}options=${encodeURIComponent('-c role=tolatino_app')}`;
const D = cargar('apps/web/lib/db.ts'), app = D.db(), db = new app.constructor({ connectionString: DUENO, max: 6 });
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const S = { 'apps/web/lib/db.ts': D };
const F = cargarApp('apps/web/lib/datos/fusionar.ts', S), AU = cargarApp('apps/web/lib/datos/al-unir.ts', S);
const persona = async (n) => (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Apellido') returning id::text`, [await telNuevo(q1), n])).id;
const espera = async (texto) => { for (let i = 0; i < 100; i++) { if ((await q1(`select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock' and query ilike $1`, [`%${texto}%`])).n) return true; await new Promise((s) => setTimeout(s, 50)); } return false; };

(async () => {
  try {
    const [PIDE, APRUEBA] = [await persona('Pide'), await persona('Aprueba')];
    const B = (await q1(`select id from businesses where city_id = 'hzl' and status = 'active' order by id limit 1`)).id;
    const orden = (de, a) => ({ desde: de, hacia: a, pidio: PIDE, aprobo: APRUEBA, motivo: `Prueba ${RUN}`, cambio: null });
    // Una fila suelta (sin los disparadores ni las llaves foráneas de quien la crea; los «check» de la tabla sí cuentan).
    const pon = async (c, sql, v = []) => { await c.query(`set local session_replication_role = replica`); const r = (await c.query(sql, v)).rows[0]; await c.query(`set local session_replication_role = origin`); return r; };
    // Prepara con el dueño, une con el rol de la app y lo deshace todo.
    const enSeco = async (prepara, mira) => {
      const c = await db.connect();
      try {
        await c.query('begin');
        const nueva = async (n) => (await c.query(`insert into users (phone, first_name, last_name) values ($1, 'Seco', $2) returning id::text`, [await telNuevo(q1), n])).rows[0].id;
        const de = await nueva('Va'), a = await nueva('Queda');
        await prepara((s, v) => pon(c, s, v), de, a);
        await c.query(`set local role tolatino_app`);
        const r = await F.fusionar(c, orden(de, a));
        await c.query(`reset role`);
        const st = (await c.query(`select status from users where id = $1::uuid`, [de])).rows[0].status;
        return { r, st, extra: mira ? await mira((s, v) => c.query(s, v).then((x) => x.rows), de, a) : null };
      } finally { await c.query('rollback').catch(() => undefined); c.release(); }
    };
    const equipoDe = (s, u, st) => s(`insert into delivery_drivers (business_id, user_id, display_name, status, city_id) values ($1, $2, 'Prueba', $3, 'hzl') returning id::text`, [B, u, st]).then((x) => x.id);
    const op = (s, u, kind, extra = {}) => s(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, service_fee_cents, small_order_fee_cents, status, driver_id) values ($1, $2, 'hzl', $3, $4, 'local', gen_random_uuid(), 0, 0, $5, $6::bigint) returning id::text`,
      [`S113-${crypto.randomBytes(4).toString('hex')}`, kind, kind === 'mandao' ? null : B, u, extra.st ?? 'confirmed', extra.d ?? null]).then((x) => x.id);
    const fecha = (s, cuando) => s(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date) select e.id, 'hzl', now() + $1::interval, now() + $1::interval + interval '3 hours', now() + $1::interval, (now() + $1::interval)::date from events e order by e.id limit 1 returning id::text, event_id::text as ev`, [cuando]);
    const boleto = async (s, u, cuando) => { const f = await fecha(s, cuando); return s(`insert into tickets (code, event_id, event_date_id, city_id, operation_id, ticket_type_id, holder_user_id, price_cents, fee_cents, discount_cents, kind, status) values ($1, $2::bigint, $3::bigint, 'hzl', 1, 1, $4, 1000, 0, 0, 'paid', 'valid')`, [`TL-${[0, 1, 2].map(() => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[crypto.randomInt(24)]).join('')}-${[0, 1, 2, 3].map(() => crypto.randomInt(2, 10)).join('')}`, f.ev, f.id, u]); };
    const sancionRep = (s, u, k, hasta, lev = null) => s(`insert into driver_sanctions (user_id, city_id, kind, until, reason, by_user, lifted_at) values ($1, 'hzl', $2, now() + $3::interval, 'Prueba', $4, $5::timestamptz)`, [u, k, hasta, APRUEBA, lev]);
    const unida = async (s, u) => (await s(`insert into users (phone, first_name, last_name, status, merged_into) values (null, 'Vieja', 'Unida', 'merged', $1::uuid) returning id::text`, [u])).id;
    // [clave de IMPIDE, qué, cómo se pone en la cuenta u]
    const CASOS = [
      ['sancion', 'silenciada', (s, u) => s(`update users set status = 'muted', status_until = now() + interval '7 days' where id = $1::uuid`, [u])],
      ['sancion', 'una sanción viva de la Comunidad', (s, u) => s(`insert into sanctions (target_kind, target_id, kind, reason, by_staff, ends_at) values ('user', $1, 'nopub', 'Prueba', $2, now() + interval '7 days')`, [u, APRUEBA])],
      ['sancionReparto', 'suspendida como repartidora', (s, u) => sancionRep(s, u, 'suspension', '7 days')],
      ['sancionReparto', 'baneada como repartidora, ya fuera de sus equipos', async (s, u) => { await sancionRep(s, u, 'baneo', null); await equipoDe(s, u, 'removed'); }],
      ['sancionReparto', 'suspendida como independiente', (s, u) => s(`insert into driver_profiles (user_id, city_id, display_name, indep_status) values ($1, 'hzl', 'Prueba', 'suspended')`, [u])],
      ['sancionOtra', 'un dispositivo bloqueado', (s, u) => s(`insert into blocked_devices (device, user_id, reason, by_staff) values (gen_random_uuid(), $1, 'Prueba', $2)`, [u, APRUEBA])],
      ['sancionOtra', 'el alcohol en pausa', (s, u) => s(`insert into alcohol_bloqueos (subject_kind, subject_id, paused, motive, reason, by_staff) values ('user', $1, true, 'prueba', 'Prueba', $2)`, [u, APRUEBA])],
      ['sancionReparto', 'baneada como repartidora en una cuenta que ya se unió a esta', async (s, u) => sancionRep(s, await unida(s, u), 'baneo', null)],
      ['sancionOtra', 'un dispositivo bloqueado en una cuenta que ya se unió a esta', async (s, u) => s(`insert into blocked_devices (device, user_id, reason, by_staff) values (gen_random_uuid(), $1, 'Prueba', $2)`, [await unida(s, u), APRUEBA])],
      ['equipo', 'del equipo, activa', (s, u) => s(`insert into staff_members (user_id, role, status) values ($1, 'lectura', 'active')`, [u])],
      ['equipo', 'del equipo, en pausa', (s, u) => s(`insert into staff_members (user_id, role, status) values ($1, 'lectura', 'paused')`, [u])],
      ['casa', 'una cuenta de revisión de las tiendas', (s, u) => s(`insert into review_accounts (app, user_id, purpose, code_ref, active, created_by) values ('cliente', $1, 'Prueba', 'REVISION_CODIGO_CLIENTE', true, $2)`, [u, APRUEBA])],
      ['papeles', 'un papel de repartidor', (s, u) => s(`insert into driver_documents (user_id, city_id, kind, object_key, content_type, bytes, expires_on, status) values ($1::uuid, 'hzl', 'license', 'privado/docs/' || gen_random_uuid() || '.jpg', 'image/jpeg', 1000, current_date + 90, 'pending')`, [u])],
      ['papeles', 'un perfil de independiente pedido', (s, u) => s(`insert into driver_profiles (user_id, city_id, display_name, indep_status) values ($1, 'hzl', 'Prueba', 'applying')`, [u])],
      ['saldo', 'saldo de repartidor', (s, u) => s(`insert into driver_balances (user_id, city_id, balance_cents) values ($1, 'hzl', 500)`, [u])],
      ['cobro', 'una cuenta de cobro', (s, u) => s(`insert into driver_stripe_accounts (user_id, city_id, stripe_account_id) values ($1, 'hzl', $2)`, [u, `acct_prueba${RUN}`])],
      ['viaje', 'un pedido abierto que lleva', async (s, u) => op(s, PIDE, 'order', { d: await equipoDe(s, u, 'removed') })],
      ['viaje', 'un viaje abierto', async (s, u) => s(`insert into trip_runs (business_id, city_id, item_id, run_at, seats_total, status, driver_id) values ($1, 'hzl', 1, now() + interval '1 day', 4, 'scheduled', $2::bigint)`, [B, await equipoDe(s, u, 'removed')])],
      ['entrega', 'una entrega en curso', async (s, u) => s(`insert into delivery_legs (operation_id, seq, city_id, pickup_kind, dropoff_kind, dropoff_party_id, pickup, dropoff, status, driver_id) values ($1::bigint, 1, 'hzl', 'business', 'party', 1, 'SRID=4326;POINT(-75.97 40.95)', 'SRID=4326;POINT(-75.98 40.96)', 'accepted', $2::bigint)`, [await op(s, PIDE, 'order'), await equipoDe(s, u, 'removed')])],
      ['reparto', 'en el equipo de reparto de un negocio', (s, u) => equipoDe(s, u, 'active')],
      ['puerta', 'en la puerta de un negocio', (s, u) => s(`insert into door_staff (business_id, city_id, user_id, display_name, phone_enc, phone_hash, phone_last4, status, accepted_at) values ($1, 'hzl', $2, 'Prueba', '\\x00', $3, '0000', 'active', now())`, [B, u, crypto.randomBytes(32).toString('hex')])],
      ['negocio', 'en el equipo de un negocio', (s, u) => s(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2, 'staff', 'Prueba', 'active')`, [B, u])],
      ['negocio', 'con una solicitud de silla sin contestar', (s, u) => s(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2, 'renter', 'Prueba', 'requested')`, [B, u])],
      ['negocio', 'con un reclamo por decidir', (s, u) => s(`insert into claims (business_id, user_id, role, method, doc_kind, doc_media, city_id, status) values ($1, $2, 'dueno', 'document', 'otro', gen_random_uuid(), 'hzl', 'pending')`, [B, u])],
      ['beta', 'prueba una app', (s, u) => s(`insert into beta_testers (user_id, app, platform, channel, invited_by, invite_reason) values ($1, 'cliente', 'android', 'apk_propio', $2, 'Prueba')`, [u, APRUEBA])],
      ['promotor', 'con un código vivo', (s, u) => s(`insert into promo_codes (code, kind, promoter_user_id, trial_days) values ($1, 'promotor', $2, 30)`, [`P${RUN.toUpperCase()}`, u])],
      ['promotor', 'con un negocio traído en proceso', (s, u) => s(`insert into business_referrals (promoter_user_id, code, business_id, city_id, status, reward_cents) values ($1, 'PRUEBA', $2, 'hzl', 'traido', 1000)`, [u, `s113-${RUN}`])],
    ];

    console.log('1 · Lo que impide unirlas, en cada cuenta');
    for (const [k, que, pone] of CASOS) {
      const en = AU.IMPIDE[k].en, antes = ['sancion', 'equipo'].includes(k) || (k === 'negocio' && /equipo/.test(que)); // estas tres las dice fusionar con su texto de siempre
      const va = await enSeco((s, de) => pone(s, de)), qd = await enSeco((s, _d, a) => pone(s, a));
      const con = (x, lado) => !x.r.ok && x.st !== 'merged' && (antes || (x.r.motivos ?? []).some((m) => m.clave === k && m.lado === lado));
      // Lo de «la que queda» lo mira en la que se va la lista del dinero (fusion-dinero.ts): tampoco se unen, con su texto.
      ok((en === 'la que queda' ? !va.r.ok && !va.r.motivos && /falta resolver esto/.test(va.r.msg) : con(va, 'desde')) && (en === 'la que se va' ? qd.r.ok : con(qd, 'hacia')),
        `${que}: ${en === 'la que se va' ? 'la que se va no; si es la que queda, no pierde nada y se unen' : 'ni la que se va ni la que queda'}`, [va.r, qd.r.ok ? 'unidas' : qd.r]);
    }
    const sinCaso = Object.keys(AU.IMPIDE).filter((k) => !CASOS.some((x) => x[0] === k));
    ok(!sinCaso.length, 'todo lo que impide tiene aquí su caso', sinCaso);
    const limpias = await enSeco(async () => undefined);
    ok(limpias.r.ok && limpias.st === 'merged', 'dos cuentas sin nada de eso se unen', limpias.r);

    console.log('2 · Lo que terminó, o una baja normal, no lo impide');
    for (const [que, pone] of [
      ['un aviso de repartidor', (s, u) => sancionRep(s, u, 'aviso', null)],
      ['una suspensión de repartidor que venció', (s, u) => sancionRep(s, u, 'suspension', '-1 day')],
      ['un baneo de repartidor levantado', (s, u) => sancionRep(s, u, 'baneo', null, new Date().toISOString())],
      ['un boleto de un evento que ya pasó', (s, u) => boleto(s, u, '-3 days')],
      ['un boleto por usar (pasa)', (s, u) => boleto(s, u, '3 days')],
      ['un código de promotor retirado', (s, u) => s(`insert into promo_codes (code, kind, promoter_user_id, trial_days, retired_at) values ($1, 'promotor', $2, 30, now())`, [`R${RUN.toUpperCase()}`, u])],
      ['un lugar en el equipo que ya se quitó', (s, u) => s(`insert into staff_members (user_id, role, status) values ($1, 'lectura', 'removed')`, [u])],
    ]) { const [a, b] = [await enSeco((s, de) => pone(s, de)), await enSeco((s, _d, x) => pone(s, x))]; ok(a.r.ok && b.r.ok, que, [a.r, b.r]); }
    const baja = await enSeco((s, de) => equipoDe(s, de, 'removed'), (q, de, a) => q(`select user_id::text as u, status from delivery_drivers where user_id = any ($1::uuid[])`, [[de, a]]).then((r) => [r, de]));
    ok(baja.r.ok && baja.extra[0].length === 1 && baja.extra[0][0].status === 'removed' && baja.extra[0][0].u === baja.extra[1], 'si un negocio la quitó de su equipo, se unen, y lo quitado no vuelve', baja.extra);

    const plan = await enSeco(async (s, de) => {
      const o = await op(s, de, 'order'), p = (await s(`insert into layaway_plans (operation_id, city_id, total_cents, down_pct, down_cents, n_payments, every_days, cancel_pct, terms, accepted_version, status) values ($1::bigint, 'hzl', 10000, 20, 2000, 2, 14, 10, '{}', '1', 'active') returning id::text`, [o])).id;
      for (const n of [1, 2]) await s(`insert into layaway_payments (plan_id, seq, amount_cents, status, due_at) values ($1::bigint, $2, 4000, 'due', now() + interval '14 days')`, [p, n]);
    }, (q, de, a) => q(`select sum(y.amount_cents)::int as debe from layaway_payments y join layaway_plans p on p.id = y.plan_id join operations o on o.id = p.operation_id where o.user_id = $1::uuid and p.status = 'active' and y.status = 'due'`, [a]));
    ok(plan.r.ok && plan.extra[0].debe === 8000, 'un plan de pagos pasa entero: la que queda debe lo que falta y lo paga desde su cuenta', [plan.r, plan.extra]);

    console.log('3 · Lo que nace mientras se unen');
    const unir = async (de, a, antes) => { const c = await app.connect(); try { await c.query('begin'); const r = await F.fusionar(c, orden(de, a)); if (antes) await antes(); await c.query(r.ok ? 'commit' : 'rollback'); return r; } catch (e) { await c.query('rollback').catch(() => undefined); throw e; } finally { c.release(); } };
    const SANCION = `insert into driver_sanctions (user_id, city_id, kind, until, reason, by_user) values ($1, 'hzl', 'suspension', now() + interval '7 days', 'Prueba', $2)`;
    const [A1, H1, A2, H2] = [await persona('Uno'), await persona('Uno'), await persona('Dos'), await persona('Dos')];
    const k = await db.connect(); let r1, vio1;
    try { await k.query('begin'); await k.query(SANCION, [A1, APRUEBA]); const p = unir(A1, H1); vio1 = await espera('from users u where u.id = any'); await k.query('commit'); r1 = await p; } finally { k.release(); }
    ok(vio1 && !r1.ok && r1.motivos?.[0]?.clave === 'sancionReparto', 'una sanción que llegó antes: la unión la espera y se niega', [vio1, r1]);
    let tarde, vio2;
    const r2 = await unir(A2, H2, async () => { tarde = db.query(SANCION, [A2, APRUEBA]).then(() => 'entró', (e) => e.hint); vio2 = await espera('insert into driver_sanctions'); });
    ok(vio2 && r2.ok && (await tarde) === 'cuenta_unida', 'una que llega después espera y no entra en la cuenta que ya se unió', [vio2, r2, await tarde]);
    const [A3, H3] = [await persona('Tres'), await persona('Tres')], k3 = await db.connect(); let r3, vio3;
    try { await k3.query('begin'); await k3.query(`select pg_advisory_xact_lock(hashtext('persona:' || $1))`, [H3]); const p = unir(A3, H3); vio3 = await espera('pg_advisory_xact_lock'); await k3.query('commit'); r3 = await p; } finally { k3.release(); }
    ok(vio3 && r3.ok, 'espera el candado de la persona con el que se crea una cita o un pedido suyo', [vio3, r3]);

    console.log('4 · Una cuenta unida no recibe nada nuevo');
    const no = async (sql, v) => { const c = await db.connect(); try { await c.query('begin'); await c.query(sql, v); return 'entró'; } catch (e) { return e.hint ?? e.message; } finally { await c.query('rollback'); c.release(); } };
    for (const [que, sql, v] of [
      ['un lugar en el equipo de To’Latino', `insert into staff_members (user_id, role) values ($1, 'lectura')`, [A2]],
      ['un equipo de reparto', `insert into delivery_drivers (business_id, user_id, display_name, status, city_id) values ($2, $1, 'Prueba', 'active', 'hzl')`, [A2, B]],
      ['el equipo de un negocio', `insert into business_members (business_id, user_id, kind, display_name, status) values ($2, $1, 'staff', 'Prueba', 'active')`, [A2, B]],
      ['un negocio', `update businesses set owner_user_id = $1::uuid where id = $2`, [A2, B]],
      ['un código de promotor', `insert into promo_codes (code, kind, promoter_user_id, trial_days) values ('S113PRUEBA', 'promotor', $1, 30)`, [A2]],
      ['la beta de una ciudad', `insert into city_beta_invites (city_id, user_id, invited_by, reason) values ('hzl', $1, $2, 'Prueba')`, [A2, APRUEBA]],
      ['un plan de cada mes', `insert into plan_subscriptions (user_id) values ($1)`, [A2]], ['una renta', `insert into rentals (user_id) values ($1)`, [A2]],
    ]) { const x = await no(sql, v); ok(x === 'cuenta_unida', que, x); }

    console.log('5 · La beta de una ciudad pasa');
    const invita = (s, u, quitada) => s(`insert into city_beta_invites (city_id, user_id, invited_by, reason, revoked_at, revoked_by) values ('hzl', $1, $2, 'Prueba', $3::timestamptz, $4)`, [u, APRUEBA, quitada ? new Date().toISOString() : null, quitada ? APRUEBA : null]);
    const vivas = (q, de, a) => q(`select user_id::text = $2 as queda, revoked_at is null as viva from city_beta_invites where user_id = any (array[$1, $2]::uuid[]) order by 1, 2`, [de, a]);
    const b1 = await enSeco((s, de) => invita(s, de, false), vivas), b2 = await enSeco((s, de) => invita(s, de, true), vivas), b3 = await enSeco(async (s, de, a) => { await invita(s, de, false); await invita(s, a, true); }, vivas);
    ok(b1.r.ok && b1.extra.length === 1 && b1.extra[0].queda && b1.extra[0].viva, 'la que queda sigue viendo la ciudad', b1.extra);
    ok(b2.r.ok && !b2.extra.some((x) => x.viva) && b3.r.ok && !b3.extra.some((x) => x.queda && x.viva), 'si a una de las dos se la quitaron, no vuelve', [b2.extra, b3.extra]);
    const c5 = await db.connect(); let fuera;
    try { await c5.query('begin'); const i = (await c5.query(`insert into city_beta_invites (city_id, user_id, invited_by, reason) values ('hzl', $1, $2, 'Prueba') returning id`, [H1, APRUEBA])).rows[0].id; await c5.query(`update city_beta_invites set user_id = $2::uuid where id = $1`, [i, H2]); fuera = 'cambió'; }
    catch (e) { fuera = e.message; } finally { await c5.query('rollback'); c5.release(); }
    ok(/no cambia la persona/.test(fuera), 'fuera de una unión, una invitación no cambia de persona', fuera);

    console.log('6 · Lo que lee cada quien');
    const M = [{ clave: 'sancionReparto', lado: 'desde' }, { clave: 'papeles', lado: 'desde' }, { clave: 'cobro', lado: 'hacia' }], todo = AU.decirMotivos(M, () => true), poco = AU.decirMotivos(M, (x) => x === 'tx');
    ok(todo.length === 3 && /suspendida o baneada/.test(todo[0].que.es) && /suspended or banned/.test(todo[0].que.en) && todo.every((x) => x.hacer.es && x.hacer.en), 'el equipo lee qué hay, en cuál cuenta y qué hacer, ES/EN', todo);
    ok(poco.length === 2 && poco[0].que.es === 'La cuenta que se va tiene algo por resolver.' && /Repartidores/.test(poco[0].hacer.es) && !/baneada|papeles/.test(JSON.stringify(poco)) && /cuenta de cobro/.test(poco[1].que.es), 'sin acceso a Repartidores no lee ese detalle, sino a quién pedírselo', poco);
    ok(AU.A_LA_PERSONA.es === 'No se pueden unir ahora; escríbenos.' && AU.A_LA_PERSONA.en === 'They can’t be merged right now; write to us.', 'a la persona no se le dice el motivo');
    // La mirada entera, con el rol de la app: lo que lee cada rol de las dos cuentas a la vez, y de una de otra ciudad.
    const mira = async (pone, roles) => { const c = await db.connect(); try {
      await c.query('begin'); const L = []; for (const n of ['Va', 'Queda']) L.push((await c.query(`insert into users (phone, first_name, last_name, home_city_id) values ($1, 'Mira', $2, 'hzl') returning id::text`, [await telNuevo(q1), n])).rows[0].id);
      await pone((s, v) => pon(c, s, v), ...L); await c.query(`set local role tolatino_app`);
      const out = []; for (const [cities, ve] of roles) out.push(await AU.porQueNo(c, { id: APRUEBA, cities, puede: (x) => ve.includes(x) }, ...L)); return out;
    } finally { await c.query('rollback').catch(() => undefined); c.release(); } };
    const [adm, sinTx, soloTx, otraCiudad] = await mira(async (s, de, a) => { for (const u of [de, a]) await s(`insert into driver_balances (user_id, city_id, balance_cents) values ($1, 'hzl', 500)`, [u]); await s(`update users set status = 'muted', status_until = now() + interval '7 days' where id = $1::uuid`, [de]); await equipoDe(s, de, 'active'); },
      [[[], ['usr', 'tx', 'dlv', 'neg']], [[], ['usr', 'dlv']], [[], ['tx']], [['scr'], ['usr', 'tx', 'dlv', 'neg']]]);
    const dice = (L, l) => L.map((x) => `${x.que[l]} ${x.hacer[l]}`).join(' | ');
    ok(adm.length === 4 && /se va .*sanci/i.test(dice(adm, 'es')) && /se va · Saldo de repartidor sin pagar/.test(dice(adm, 'es')) && /queda .*saldo/i.test(dice(adm, 'es')) && !/La cuenta que|sanción|saldo/i.test(dice(adm, 'en')), 'lee todo a la vez, de las dos cuentas, y en inglés todo en inglés', adm);
    ok((dice(sinTx, 'es').match(/Lo ve quien tiene acceso a Transacciones/g) ?? []).length === 2 && !/saldo/i.test(dice(sinTx, 'es')), 'el dinero de cualquiera de las dos lo lee la misma sección', sinTx);
    ok(!/sanci|equipo de reparto/i.test(dice(soloTx, 'es')) && /Saldo de repartidor sin pagar/.test(dice(soloTx, 'es')), 'quien solo ve Transacciones no lee la sanción ni el equipo', soloTx);
    ok(otraCiudad.length === 2 && otraCiudad.every((x) => /tiene algo por resolver\.$/.test(x.que.es) && x.hacer.es === 'Es de otra ciudad: pídeselo a un Admin.' && x.hacer.en === 'It belongs to another city: ask an Admin.'), 'de una cuenta de otra ciudad, solo que tiene algo por resolver', otraCiudad);

    console.log('7 · Con una cuenta que ya se unió, lo demás sigue y lo dice claro');
    const PR = cargarApp('apps/web/lib/crecimiento/promotores.ts', S), EI = cargarApp('apps/web/lib/equipo-invitacion.ts', S), COD = `V${RUN.toUpperCase()}`, INV = crypto.randomBytes(6).toString('base64url'), telInv = await telNuevo(q1);
    const fila = async (s, v) => { const c = await db.connect(); try { await c.query('begin'); const r = await pon(c, s, v); await c.query('commit'); return r; } finally { c.release(); } };
    await fila(`insert into promo_codes (code, kind, promoter_user_id, trial_days) values ($1, 'promotor', $2, 30)`, [COD, H2]);
    try {
      const vivo = await PR.codigoVivo(COD); await fila(`update promo_codes set promoter_user_id = $2 where code = $1`, [COD, A2]);
      ok(vivo?.promotor === H2 && (await PR.codigoVivo(COD)) === null, 'el código de un promotor deja de valer cuando su cuenta se une con otra', vivo);
      const c = await app.connect(); let n; try { await c.query('begin'); await PR.anotarReferido(c, { ...vivo, promotor: A2 }, `s113-${RUN}`, 'hzl', H1, null); n = (await c.query(`select count(*)::int as n from business_referrals where business_id = $1`, [`s113-${RUN}`])).rows[0].n; } catch (e) { n = e.message; } finally { await c.query('rollback'); c.release(); }
      ok(n === 0, 'si se unió justo al publicar, no se anota el referido y el negocio se publica igual', n);
    } finally { await fila(`delete from promo_codes where code = $1`, [COD]); }
    const INVI = (await fila(`insert into business_members (business_id, kind, display_name, status, phone, invite_code, invited_at, invite_expires_at, role) values ($1, 'staff', 'Prueba', 'invited', $2, $3, now(), now() + interval '1 day', '{"es":"Prueba","en":"Test"}') returning id::text`, [B, telInv, INV])).id;
    try { const r = await EI.aceptarEquipo(A2, telInv, INV, {}).catch((e) => ({ revienta: e.message })); ok(r.ok === false && /ya no está en uso/.test(r.mensaje.es) && /no longer in use/.test(r.mensaje.en) && (await q1(`select status from business_members where id::text = $1`, [INVI])).status === 'invited', 'aceptar una invitación con una cuenta unida: un texto claro, ES/EN, y la invitación sigue', r); }
    finally { await fila(`delete from business_members where id::text = $1`, [INVI]); }

    // Las acciones REALES del Super Admin y del panel, con la sesión, el idioma y los avisos de mentira; la base y sus disparadores, los de verdad.
    const SESION = { staff: { id: APRUEBA, role: 'admin', roleName: 'Admin', cities: [], ciudadesRol: [], ciudadVista: null, colas: ['cambio'], puede: () => true }, lang: 'es' };
    const auditar = (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7)`, [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null]);
    const DOBLES = { ...S, 'apps/web/lib/admin.ts': { staff: async () => SESION.staff, auditar, requerir: async () => SESION.staff }, 'apps/web/lib/idioma.ts': { idioma: async () => SESION.lang }, 'apps/web/lib/avisos.ts': new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : async () => undefined) }),
      'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (x) => x, mismoOrigen: async () => true }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined } };
    const enLosDos = async (f) => { const L = []; for (const l of ['es', 'en']) { SESION.lang = l; L.push(await f()); } SESION.lang = 'es'; return L; };
    const dichoEn = (x, l) => (typeof x.mensaje === 'string' ? x.mensaje : x.mensaje?.[l]) ?? JSON.stringify(x);

    const ACO = cargarApp('apps/web/app/admin/acciones-colas.ts', DOBLES), NEG7 = `s113-${RUN}`;
    await fila(`insert into businesses (id, name, city_id, category_id, status) select $1, 'Prueba ' || $1, 'hzl', category_id, 'active' from businesses where id = $2`, [NEG7, B]);
    try {
      const CL = (await fila(`insert into claims (business_id, user_id, role, method, doc_kind, doc_media, city_id, status) values ($1, $2, 'dueno', 'document', 'otro', gen_random_uuid(), 'hzl', 'pending') returning id::text`, [NEG7, A2])).id;
      const CASO = (await fila(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('cambio', 'claim', $1, $2, 'hzl') returning id::text`, [CL, NEG7])).id;
      const rc = await enLosDos(() => ACO.decidirReclamo(CASO, true, `Prueba ${RUN}`).catch((e) => ({ revienta: e.message })));
      const queda = await q1(`select (select status from claims where id::text = $1) as cl, (select status from queue_items where id::text = $2) as q, (select owner_user_id from businesses where id = $3) as dueno`, [CL, CASO, NEG7]);
      ok(rc[0].ok === false && /se unió con otra: hazlo en la que quedó/.test(dichoEn(rc[0], 'es')) && /merged into another/.test(dichoEn(rc[1], 'en')) && queda.cl === 'pending' && queda.q === 'open' && !queda.dueno, 'aprobar el reclamo de una cuenta unida: un texto claro, ES/EN, y nada cambia', [rc, queda]);
      await fila(`update queue_items set status = 'decided' where id::text = $1`, [CASO]);
      const DUE = await persona('Dueña'), AE = cargarApp('apps/web/app/panel/acciones-equipo.ts', { ...DOBLES, 'apps/web/lib/panel.ts': { accesoPanel: async () => ({ yo: { id: DUE }, negocio: { id: NEG7, city_id: 'hzl' } }) } });
      await fila(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2, 'owner', 'Dueña', 'active', '{all}')`, [NEG7, DUE]); // quién lleva el equipo se lee en la base
      const SI = (await fila(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2, 'renter', 'Prueba', 'requested') returning id::text`, [NEG7, A2])).id;
      const re = await AE.equipoResponder(NEG7, SI, true).catch((e) => ({ revienta: e.message })), si = async () => (await q1(`select status from business_members where id::text = $1`, [SI])).status;
      ok(re.ok === false && /ya no está en uso/.test(dichoEn(re, 'es')) && /no longer in use/.test(dichoEn(re, 'en')) && (await si()) === 'requested', 'el dueño acepta la solicitud de una cuenta unida: un texto claro, ES/EN, y la solicitud sigue', re);
      ok((await AE.equipoResponder(NEG7, SI, false)).ok && (await si()) === 'removed', 'y sí puede quitarla');
    } finally { await fila(`delete from business_members where business_id = $1`, [NEG7]); await fila(`delete from claims where business_id = $1`, [NEG7]); await fila(`update businesses set status = 'closed' where id = $1`, [NEG7]).catch(() => undefined); }

    console.log('8 · Dos pedidos cruzados a la vez');
    const AUS = cargarApp('apps/web/app/admin/acciones-usuarios.ts', DOBLES), [X, Y] = [await persona('Cruce'), await persona('Cruce')].sort();
    const telDe = async (u) => (await q1(`select phone from users where id = $1::uuid`, [u])).phone.replace(/^\+1/, ''), [tX, tY] = [await telDe(X), await telDe(Y)];
    // Con la primera fila (por id) tomada por otro, los dos pedidos esperan en ella y ninguno tiene ya la otra: al soltarla pasan de uno en uno.
    const k8 = await db.connect(); let P8, enFila, libre;
    try {
      await k8.query('begin'); await k8.query(`select 1 from users where id = $1::uuid for update`, [X]);
      P8 = [AUS.pedirFusion(X, tY, `Prueba ${RUN}`), AUS.pedirFusion(Y, tX, `Prueba ${RUN}`)].map((p) => p.catch((e) => ({ revienta: e.message })));
      for (let i = 0; i < 100 && !enFila; i++) { enFila = (await q1(`select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock' and query ilike '%select id from users where id = any%order by id for update%'`)).n === 2; if (!enFila) await new Promise((s) => setTimeout(s, 50)); }
      const m = await db.connect(); try { await m.query('begin'); libre = !!(await m.query(`select 1 from users where id = $1::uuid for update skip locked`, [Y])).rowCount; } finally { await m.query('rollback'); m.release(); }
    } finally { await k8.query('rollback'); k8.release(); }
    const r8 = await Promise.all(P8);
    ok(enFila && libre && r8.every((x) => x.ok === true), 'los dos esperan en la misma cuenta, sin tener ya la otra, y contestan sin trabarse', [enFila, libre, r8]);
    await fila(`update queue_items set status = 'decided' where queue = 'cambio' and status = 'open' and subject_id in (select id::text from sensitive_changes where target_id = any ($1))`, [[X, Y]]);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await db.end().catch(() => undefined); await Promise.race([app.end(), new Promise((s) => setTimeout(s, 1000))]).catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} fusion-impide: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
