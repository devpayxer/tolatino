// 24 dic (1372) · La liquidación de un evento, un solo cuerpo: un negocio que cambia de dueño a mitad de la venta. Con el código de verdad (lib/evt-liquidacion) y la base:
//   1 · las dos partes suman la fecha entera, y en cada una bruto = comisión + devuelto + disputado + neto: con una devolución normal, una que paga To'Latino y una disputa perdida a cada lado;
//   2 · una devolución de un lado no mueve la cuenta del otro;
//   3 · la fecha cancelada: los boletos vivos frenan solo al dueño que los vendió;
//   4 · los pagos congelados: los del organizador entero (nada sale) y los de la cuenta de un solo dueño (el otro cobra lo suyo);
//   5 · el caso del organizador congelado dice lo retenido una vez, no una por dueño;
//   6 · lo pagado, lo devuelto y lo retenido cuadran con lo vendido al final.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/liquidacion-una-sola.cjs
const crypto = require('crypto'), X = require('../lib/citas-negocio-base.cjs'), { sql, primero } = X, { cargar, cargarApp } = require('../lib/ts-servidor.cjs'), { telLibre } = require('../lib/negocio-nuevo.cjs');
const D = cargar('apps/web/lib/db.ts'), db = D.db(), hex = () => crypto.randomBytes(5).toString('hex');
const letras = (k, de) => Array.from({ length: k }, () => de[crypto.randomInt(de.length)]).join('');
let mal = 0; const ok = (c, m, x) => { console.log(c ? '  ✓' : '  ✗', m, c || x === undefined ? '' : JSON.stringify(x)); if (!c) mal++; };
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const crudo = async (fn) => { const k = await db.connect(); try { await k.query('set session_replication_role = replica'); return await fn((s, v) => k.query(s, v).then((r) => r.rows[0])); } finally { await k.query('set session_replication_role = default').catch(() => undefined); k.release(); } };
const persona = (nom) => ({ id: primero(sql(`insert into users (phone, first_name, phone_verified_at, home_city_id, is_test) values ('+1${telLibre()}', '${nom}', now(), 'hzl', true) returning id`)) });

(async () => {
  try {
    const ana = persona('Ana'), beto = persona('Beto'), cli = persona('Celia'), { id } = X.negocio('NEG-BELL', 'liq', ana), a1 = `acct_sim_${id}`, a2 = `acct_sim_${id}-b`;
    await q(`update stripe_accounts set owner_user_id = $2::uuid where business_id = $1`, [id, ana.id]);
    let n = Number(String(Date.now()).slice(-7));
    const fecha = (dias, st = 'done') => crudo(async (k) => {
      const e = (await k(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at) values ($1, 'hzl', $2, 'noche', '{"es":"Dos dueños","en":"Two owners"}'::jsonb, current_date + $3::int, 1200, 1320, 'tickets', 'live', now()) returning id::text`, [`liq-${hex()}`, id, dias])).id;
      return { e, f: (await k(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date, status) values ($1::bigint, 'hzl', ((now() at time zone 'America/New_York')::date + $2::int + time '20:00') at time zone 'America/New_York', ((now() at time zone 'America/New_York')::date + $2::int + time '22:00') at time zone 'America/New_York', ((now() at time zone 'America/New_York')::date + $2::int + time '19:00') at time zone 'America/New_York', (now() at time zone 'America/New_York')::date + $2::int, $3) returning id::text`, [e, dias, st])).id };
    });
    // Una orden de un boleto de $33 con $3 de comisión adentro: al organizador le tocan $30. `vivo`: el boleto sigue valiendo.
    const vende = (x, antes, vivo = 'void') => crudo(async (k) => {
      const op = (await k(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents, details, sent_at) values ($1, 'tickets', 'hzl', $2, $3::uuid, 'app', gen_random_uuid(), 'confirmed', 3300, 3300, jsonb_build_object('event_date_id', $4::bigint, 'event_id', $5::bigint), now() - make_interval(days => $6)) returning id::text`, [`B-9${++n}`, id, cli.id, x.f, x.e, antes ? 40 : 0])).id;
      const p = (await k(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at, transfer_group) values ($1::bigint, $2::uuid, $3, 'hzl', 'full', 'card', $4, 3300, 300, 'captured', now(), $5) returning id::text`, [op, cli.id, id, `pi_sim_liq_${hex()}`, `evt-${x.e}`])).id;
      const t = (await k(`insert into tickets (code, event_id, event_date_id, city_id, operation_id, holder_user_id, ticket_type_id, kind, price_cents, fee_cents, status) values ($1, $2::bigint, $3::bigint, 'hzl', $4::bigint, $5::uuid, (select min(id) from ticket_types), 'paid', 3300, 300, $6) returning id::text`, [`TL-${letras(3, 'ABCDEFGHJKLMNPQRSTUVWXYZ')}-${letras(4, '23456789')}`, x.e, x.f, op, cli.id, vivo])).id;
      return { op, p, t };
    });
    const devuelve = (v, o = {}) => crudo(async (k) => {
      const r = (await k(`insert into refunds (payment_id, amount_cents, initiated_by, status, idem_key, done_at, keep_transfer) values ($1::bigint, 3300, $2, 'done', $3, now(), $4) returning id::text`, [v.p, o.nuestra ? 'admin' : 'business', `liq-${hex()}`, !!o.nuestra])).id;
      if (!o.nuestra) await k(`insert into ticket_refund_lines (refund_id, operation_id, ticket_id, city_id, amount_cents, fee_kept_cents, fee_waived_cents) values ($1::bigint, $2::bigint, $3::bigint, 'hzl', 3300, 0, 300)`, [r, v.op, v.t]);
      await k(`update payments set refunded_cents = 3300, status = 'refunded' where id = $1::bigint`, [v.p]);
    });
    const disputa = (v, st) => crudo((k) => k(`insert into disputes (payment_id, operation_id, business_id, city_id, stripe_dispute_id, amount_cents, reason, status) values ($1::bigint, $2::bigint, $3, 'hzl', $4, 3300, 'fraudulent', $5)`, [v.p, v.op, id, `dp_liq_${hex()}`, st]));
    const libro = (f, t) => q1(`select gross::int, fee::int, refunded::int, disputed::int, base::int, abiertas::int, pendientes::int, retenidos::int, vivos_cx::int from evt_tramo_calc($1::bigint, $2::bigint)`, [f, t]);
    const cuadra = (z) => z.gross === z.fee + z.refunded + z.disputed + z.base, suma = (a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k] + b[k]])), igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

    const fin = await fecha(-12), otra = await fecha(-11), canc = await fecha(-10, 'cancelled'), solo = await fecha(-13), abierta = await fecha(-9);
    // Lo que vendió Ana.
    const A = []; for (let i = 0; i < 4; i++) A.push(await vende(fin, true)); const oA = await vende(otra, true); await vende(canc, true, 'valid'); const dA = await vende(abierta, true); await disputa(dA, 'needs_response'); const cA = await vende(solo, true); await devuelve(cA);
    const antes = await q1(`select * from evt_liq_calc($1::bigint)`, [solo.f]);
    await q(`update businesses set owner_user_id = $2::uuid where id = $1`, [id, beto.id]);
    if (!(await q1(`select 1 as x from business_owner_changes where business_id = $1`, [id]))) await q(`insert into business_owner_changes (business_id, from_owner, to_owner) values ($1, $2::uuid, $3::uuid)`, [id, ana.id, beto.id]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated, owner_user_id) values ($1, $2, 'enabled', true, true, '[]'::jsonb, '1122', true, $3::uuid) on conflict (business_id) do update set stripe_account_id = excluded.stripe_account_id, owner_user_id = excluded.owner_user_id`, [id, a2, beto.id]);
    const tB = (await q1(`select evt_tramo($1, clock_timestamp())::text as t`, [id])).t;
    ok(Number(tB) > 0 && (await q1(`select stripe_account_id as a from evt_tramo_cuenta($1::bigint, 0)`, [fin.f]))?.a === a1 && (await q1(`select stripe_account_id as a from evt_tramo_cuenta($1::bigint, $2::bigint)`, [fin.f, tB]))?.a === a2, 'el negocio cambió de dueño: cada parte tiene su cuenta');
    // Lo que vendió Beto.
    const B = []; for (let i = 0; i < 5; i++) B.push(await vende(fin, false)); await vende(otra, false); await vende(abierta, false); const xB = await vende(canc, false);

    console.log('1 · Las dos partes suman la fecha entera');
    let a = await libro(fin.f, 0), b = await libro(fin.f, tB), t = await libro(fin.f, null);
    ok(a.gross === 13200 && a.base === 12000 && b.gross === 16500 && b.base === 15000 && igual(suma(a, b), t), 'sin devoluciones: cuatro boletos de una y cinco del otro', [a, b, t]);
    await devuelve(A[0]);
    const b1 = await libro(fin.f, tB); a = await libro(fin.f, 0);
    ok(a.refunded > 0 && a.base === 9000 && cuadra(a) && igual(b1, b), 'devolver un boleto de Ana le descuenta $30 a ella y nada a Beto', [a, b1]);
    await devuelve(B[0]); const a2b = await libro(fin.f, 0); b = await libro(fin.f, tB); ok(b.base === 12000 && cuadra(b) && igual(a2b, a), 'y al revés, igual', [a2b, b]);
    await devuelve(A[1], { nuestra: true }); await devuelve(B[1], { nuestra: true });
    a = await libro(fin.f, 0); b = await libro(fin.f, tB); ok(a.base === 9000 && b.base === 12000 && cuadra(a) && cuadra(b), "la devolución que paga To'Latino no le quita nada a ninguno", [a, b]);
    await disputa(A[2], 'lost'); await disputa(B[2], 'lost');
    a = await libro(fin.f, 0); b = await libro(fin.f, tB); t = await libro(fin.f, null);
    ok(a.base === 6000 && a.disputed === 3300 && b.base === 9000 && b.disputed === 3300 && cuadra(a) && cuadra(b) && cuadra(t) && igual(suma(a, b), t), 'una disputa perdida a cada lado: cada uno la suya, y las dos partes siguen sumando la fecha', [a, b, t]);
    const c1 = await q1(`select gross::int, fee::int, refunded::int, disputed::int, base::int, abiertas::int, pendientes::int, retenidos::int, vivos_cx::int from evt_liq_calc($1::bigint)`, [fin.f]); ok(igual(c1, t), 'evt_liq_calc dice lo mismo que las dos partes juntas', [c1, t]);
    // Una devolución sin saldo que la cubra (0818: la línea queda sin devolución) también se le descuenta solo a quien vendió.
    if ((await q1(`select is_nullable as n from information_schema.columns where table_name = 'ticket_refund_lines' and column_name = 'refund_id'`)).n === 'YES') {
      const f0 = await libro(otra.f, tB); await crudo((k) => k(`insert into ticket_refund_lines (refund_id, operation_id, ticket_id, city_id, amount_cents, fee_kept_cents, fee_waived_cents) values (null, $1::bigint, $2::bigint, 'hzl', 0, 0, 300)`, [oA.op, oA.t]));
      a = await libro(otra.f, 0); ok(a.base === 0 && a.refunded === 3300 && cuadra(a) && igual(await libro(otra.f, tB), f0), 'un boleto devuelto sin saldo que lo cubra: se le descuenta a quien lo vendió, y al otro nada', [a, f0]);
      await crudo((k) => k(`delete from ticket_refund_lines where operation_id = $1::bigint and refund_id is null`, [oA.op]));
    } else console.log('  · sin la 0818, la línea sin devolución no existe todavía');
    ok(igual(antes, await q1(`select * from evt_liq_calc($1::bigint)`, [solo.f])) && igual(await libro(solo.f, 0), await libro(solo.f, null)), 'en la fecha que vendió una sola persona, el cambio de dueño no mueve nada');

    console.log('2 · Pagar');
    const LQ = cargarApp('apps/web/lib/evt-liquidacion.ts', { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': { avisar: async () => true, avisarMuchos: async () => undefined, avisarNegocio: async () => true }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } });
    const liqs = (f) => q(`select tramo::text as t, status as st, hold_kind as hk, destination as d, gross_cents as g, fee_cents as fe, refunded_cents as r, disputed_cents as di, base_cents as b, net_cents as net from event_settlements where event_date_id = $1::bigint order by tramo`, [f]);
    const paga = async () => { for (let i = 0; i < 3; i++) await LQ.liquidar(); };
    await LQ.crearLiquidaciones(); await crudo((k) => k(`update event_settlements set pay_on = current_date - 1 where business_id = $1`, [id]));
    await q(`insert into event_organizers (business_id, city_id) values ($1, 'hzl') on conflict do nothing`, [id]);
    await q(`update event_organizers set pay_frozen_at = now(), pay_frozen_reason = 'Prueba: congelado' where business_id = $1`, [id]);
    await paga(); let L = [...(await liqs(fin.f)), ...(await liqs(otra.f))];
    ok(L.length === 4 && L.every((x) => !['paying', 'paid'].includes(x.st) && x.net === 0), 'con los pagos del organizador congelados no sale nada, de ninguno de los dos', L);
    // Lo que ve el equipo en el caso: cada fecha una vez y cada parte lo suyo.
    await crudo((k) => k(`update events set hidden_cause = 'seguridad', hidden_at = now(), hidden_reason = 'Prueba' where id = any($1::bigint[])`, [[fin.e, otra.e]]));
    const FR = cargarApp('apps/web/lib/frenar.ts', { 'apps/web/lib/db.ts': D }), ret = (await q1(`select count(distinct event_date_id)::int as f, sum((evt_tramo_calc(event_date_id, tramo)).base)::int as c from event_settlements where business_id = $1 and status = 'held' and hold_kind = 'seguridad'`, [id]));
    let K = await FR.casoCongelado(id); const emp = (x) => K.eventos.find((e) => e.eid === x.e)?.empezadas[0];
    ok(ret.c >= 21000 && K.retenido.centavos === ret.c && K.retenido.fechas === ret.f, 'el caso del congelado dice lo retenido una vez, no una por cada dueño', [K.retenido, ret]);
    ok(emp(fin)?.ordenes === 9 && emp(fin).bruto === 29700, 'y las órdenes de la fecha, con lo cobrado una vez', emp(fin));
    await crudo((k) => k(`update event_settlements set status = 'paid', hold_kind = null, held_at = null, paid_at = now(), paying_at = now(), destination = $2, transfer_id = 'tr_prueba' where event_date_id = $1::bigint and tramo = 0`, [fin.f, a1])); K = await FR.casoCongelado(id);
    ok(emp(fin)?.ordenes === 5 && emp(fin).bruto === 16500, 'si a Ana ya se le pagó, quedan a la vista las de Beto y solo esas', emp(fin));
    await crudo((k) => k(`update event_settlements set status = 'held', hold_kind = 'seguridad', held_at = now(), paid_at = null, paying_at = null, destination = null, transfer_id = null where event_date_id = $1::bigint and tramo = 0`, [fin.f]));
    await crudo((k) => k(`update events set hidden_cause = null, hidden_at = null, hidden_reason = null where id = any($1::bigint[])`, [[fin.e, otra.e]]));
    ok(igual(await libro(fin.f, null), t), 'y la cuenta sigue diciendo lo mismo');
    await q(`update event_organizers set pay_frozen_at = null, pay_frozen_by = null, pay_frozen_reason = null where business_id = $1`, [id]);
    await crudo((k) => k(`update event_settlements set status = 'pending', hold_kind = null, hold_note = null, held_at = null where business_id = $1 and status = 'held' and hold_kind = 'seguridad'`, [id]));
    await q(`update stripe_accounts set payouts_paused = true, paused_reason = 'Prueba', paused_at = now() where business_id = $1`, [id]);
    await paga(); L = await liqs(fin.f);
    ok(L[0].st === 'paid' && L[0].d === a1 && L[0].b === 6000 && !['paying', 'paid'].includes(L[1].st) && L[1].net === 0, 'con la cuenta de Beto en pausa, Ana cobra lo suyo y lo de Beto espera', L);
    const espera = (await liqs(otra.f)); ok(espera[0].st === 'paid' && espera[0].b === 3000 && espera[1].st !== 'paid', 'y en la otra fecha, igual', espera);

    L = await liqs(abierta.f); ok(L[0].st === 'held' && L[0].hk === 'disputa' && L[1].hk === 'cuenta', 'una disputa abierta de lo que vendió Ana retiene lo de ella; lo de Beto espera solo por su pausa', L);

    console.log('3 · La fecha cancelada');
    a = await libro(canc.f, 0); b = await libro(canc.f, tB); t = await libro(canc.f, null);
    ok(a.vivos_cx === 1 && b.vivos_cx === 0 && t.vivos_cx === 1, 'el boleto sin devolver es de Ana: frena lo de ella y no lo de Beto', [a, b, t]);
    // Un cobro repetido de la misma orden (se cobró dos veces): en una fecha cancelada sobra entero, y solo en la parte de quien la vendió.
    await crudo((k) => k(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at, transfer_group) values ($1::bigint, $2::uuid, $3, 'hzl', 'full', 2, 'card', $4, 3300, 300, 'captured', now(), $5)`, [xB.op, cli.id, id, `pi_sim_liq_${hex()}`, `evt-${canc.e}`]));
    const a9 = await libro(canc.f, 0), b9 = await libro(canc.f, tB), t9 = await libro(canc.f, null);
    ok(igual(a9, a) && b9.gross === b.gross + 3300 && b9.base === b.base && b9.refunded === b.refunded + 3300 && cuadra(b9) && igual(suma(a9, b9), t9), 'un cobro repetido en la fecha cancelada no le da dinero a quien lo vendió ni toca al otro', [a9, b9, t9]);
    L = await liqs(canc.f); ok(!L.some((x) => x.t === '0' && ['paying', 'paid'].includes(x.st)), 'a Ana no se le paga una fecha cancelada con boletos sin devolver', L);

    console.log('4 · Todo cuadra');
    await q(`update stripe_accounts set payouts_paused = false, paused_reason = null, paused_at = null where business_id = $1`, [id]);
    await crudo((k) => k(`update event_settlements set status = 'pending', hold_kind = null, hold_note = null, held_at = null where business_id = $1 and status = 'held' and event_date_id = any($2::bigint[])`, [id, [fin.f, otra.f]]));
    await paga(); L = await liqs(abierta.f); ok(L[0].st === 'held' && L[0].hk === 'disputa' && L[1].st === 'paid' && L[1].b === 3000, 'sin su pausa, Beto cobra la fecha aunque lo de Ana siga en disputa', L);
    for (const x of [fin, otra]) { L = await liqs(x.f); const T = await libro(x.f, null);
      ok(L.length === 2 && L.every((y) => y.st === 'paid' && y.g === y.fe + y.r + y.di + y.b && y.net === y.b) && L[0].d === a1 && L[1].d === a2, 'cada parte pagada a su dueño, y bruto = comisión + devuelto + disputado + pagado', L);
      ok(L[0].g + L[1].g === T.gross && L[0].b + L[1].b === T.base && L[0].r + L[1].r === T.refunded, 'y entre las dos, la fecha entera, ni un centavo dos veces', [L, T]); }
    const debe = async (c) => (await q1(`select evt_liq_deuda_de($1, $2) as d`, [id, c])).d;
    ok((await debe(a1)) === 0 && (await debe(a2)) === 0, 'nadie queda debiendo');
    await devuelve(A[3]); ok((await debe(a1)) === 3000 && (await debe(a2)) === 0, 'una devolución después de pagar la debe solo quien vendió ese boleto', [await debe(a1), await debe(a2)]);
  } catch (e) { mal++; console.log('  ✗ error:', e.stack ?? e); }
  finally { await crudo(async (k) => { await k(`update event_settlements set status = 'held', hold_kind = 'admin', held_at = now() where status = 'pending' and business_id like 'cn-liq-%'`).catch(() => undefined); }); }
  console.log(mal ? `✗ liquidacion-una-sola: ${mal} fallo(s)` : '✓ liquidacion-una-sola: todo en verde'); process.exit(mal ? 1 : 0);
})();
