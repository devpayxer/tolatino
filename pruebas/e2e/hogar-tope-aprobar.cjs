// 25 dic (Hogar) · Aprobar un presupuesto o «Algo más» con el tope del estado, por las funciones REALES del servidor (estimados, deposito-tope, renovar-retencion, citas-flujo), con el simulador de
// pagos, el rol de la app y confirmando de verdad (se cruzan transacciones):
//   1. Lo que se retiene, lo que se suelta, lo que vuelve y lo que queda en persona, hasta terminar la cita. A los dos lados del monto de la regla.
//   2. La pantalla que enseñó otras cifras no aprueba.   3. Lo ya recibido en persona cuenta.   4. Tarjeta rechazada, dos toques, respuesta del «commit» perdida, y corte antes de soltar.
//   5. La renovación de los 7 días cruzada con «Algo más», en los dos órdenes.   6. Bajar lo final.   7. Sin cobros, estado sin regla y Auto.
// Uso: node pruebas/e2e/hogar-tope-aprobar.cjs
const { q, q1, id, J, dormir, lib, PAS, P, plan, cortaUna, persona, negocio, seguro, cuenta } = require('../lib/motores-dinero.cjs');
const { ok, corre } = cuenta(), crypto = require('crypto');
const E = lib('estimados'), T = lib('deposito-tope'), FL = lib('citas-flujo'), RR = lib('renovar-retencion'), { txAcceso } = lib('acceso-db');
const linea = (t, cents) => ({ t, why: 'Hace falta', urg: 'soon', horas: 0, piezas: [{ n: 'Pieza', cents }] });
const S = {};
async function cita({ dep = 0, rubro = 'hogar', estado = 'PA' } = {}) {
  const hogar = rubro === 'hogar', { b, du } = await negocio(hogar ? 'NEG-HOGAR' : 'NEG-AUTO', hogar ? 'tope' : 'topeauto', ['svc', 'citas']), C = await persona(), num = `C-${crypto.randomInt(1e8, 1e9)}`;
  await q(`insert into tax_settings (business_id) values ($1) on conflict do nothing`, [b]).catch(() => undefined);
  S[b] ??= (await q1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Visita","en":"Visit"}', 0, $2, 60, '{}', true, 'live') returning id::text`, [b, hogar ? 'visita' : 'diag'])).id;
  const casa = hogar ? (await q1(`with a as (insert into user_addresses (user_id, street, zip, city_id) values ($1::uuid, '12 Prueba St', '18201', 'hzl') returning id) insert into user_homes (user_id, address_id) select $1::uuid, id from a returning id::text`, [C.id])).id : null;
  const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, confirmed_at)
    select $1, 'appointment', 'hzl', $2, $3, (select m.id from business_members m where m.business_id = $2 and m.kind = 'owner' limit 1), 'confirmed', 'in', now() - interval '1 hour', 60, $4::jsonb, 0, 0, $5::int, 'app', gen_random_uuid(), true, now() returning id::text`,
  [num, b, C.id, J({ rubro, svcId: S[b], k: hogar ? 'visita' : 'diag', svc: { es: 'Visita', en: 'Visit' }, sel: {}, opts: [], adds: [], ...(hogar ? { casa: { id: casa, dir: '12 Prueba St', tenure: 'dueno' }, estados: { neg: estado, casa: estado } } : {}) }), dep])).id;
  if (dep) { const pi = `pi_sim_${id()}`;
    await q(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ($1, $2::int, 0, $3, 'succeeded', $2::int, 'pm_sim_visa_4242')`, [pi, dep, `acct_sim_${b}`]);
    await q(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated) values ($1::bigint, $2, $3, 'hzl', 'deposit', 'card', $4, $5::int, $5::int, 0, 'captured', 'visa', '4242', now(), now(), true)`, [op, C.id, b, pi, dep]); }
  return { C, b, du, num, op, pm: await C.tarjeta() };
}
const est = (x) => txAcceso({ usuario: x.C.id }, (c) => E.estadoEstimado(c, x.op));
const ids = async (x) => (await est(x)).estimado.lineas.map((l) => l.id);
const manda = async (x, ...cs) => { const r = await E.mandarEstimado(x.b, x.num, x.du, cs.map((c, i) => linea(`Trabajo ${i + 1}`, c))); if (!r.ok) throw new Error('mandarEstimado ' + J(r)); };
const pide = async (x, cents) => { const fo = (await q1(`insert into media (owner_kind, owner_id, url, w, h, status, uploaded_by) values ('user', $1::text, '/medios/n/x.jpg', 100, 100, 'visible', $1::uuid) returning id::text`, [x.du])).id;
  const r = await E.pedirExtra(x.b, x.num, x.du, { ...linea('Algo más', cents), urg: 'now', foto: fo }); if (!r.ok) throw new Error('pedirExtra ' + J(r)); };
const TC = require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/deposito-tope-comun.ts', {});
/* Lo que la pantalla del cliente calcula y manda al aprobar todo (EstimadoCliente.tsx). */
const verEst = async (x) => { const e = await est(x), d = e.dinero, tot = e.estimado.lineas.reduce((s, l) => s + l.tot, 0) + e.estimado.base, a = TC.alAprobar({ total: tot - d.rebaja, hoy: Math.max(0, tot - d.rebaja - d.dep - d.mostrador - d.retenido - d.cobrado), tarjeta: d.tarjeta, tope: e.tope });
  return { v: e.estimado.v, ...(d.tarjeta ? { retiene: a.retener } : {}), ...(a.toca ? { vuelve: a.vuelve, suelta: a.suelta, persona: a.persona } : {}), a }; };
const verMas = async (x) => { const e = await est(x), a = e.mas.tope; return { linea: e.extras.find((l) => l.dec == null).id, ...(e.dinero.tarjeta ? { retiene: e.mas.retiene } : {}), ...(a ? { vuelve: a.vuelve, suelta: a.suelta, persona: a.persona } : {}), a }; };
const aprueba = async (x, mas = {}) => { const v = await verEst(x), { a, ...vio } = v; return { a, r: await seguro(E.decidirEstimado(x.C.id, x.num, await ids(x), x.pm, true, { ...vio, ...mas })) }; };
const diSi = async (x, mas = {}, pm = x.pm) => { const v = await verMas(x), { a, ...vio } = v; return { a, r: await seguro(E.decidirExtra(x.C.id, x.num, true, pm, { ...vio, ...mas })) }; };
/* Lo que hay antes de terminar: depósito que tiene el negocio, retenido vivo en el libro y en la pasarela. */
const hay = async (x) => q1(`select (select coalesce(sum(p.amount_cents - p.refunded_cents), 0)::int from payments p where p.operation_id = $1::bigint and p.kind = 'deposit' and p.status in ('captured', 'partially_refunded')) as dep,
  (select coalesce(sum(p.held_cents), 0)::int from payments p where p.operation_id = $1::bigint and p.kind in ('estimate', 'extra') and p.status = 'held') as libro,
  (select coalesce(sum(s.amount_cents), 0)::int from sim_intents s join payments p on p.stripe_payment_intent = s.id where p.operation_id = $1::bigint and p.kind in ('estimate', 'extra') and s.status = 'requires_capture') as pasarela,
  (select count(*)::int from payments p where p.operation_id = $1::bigint and p.status = 'released' and p.failure_code = 'soltar') as pend`, [x.op]);
/* Todas las retenciones vivas de la persona en la pasarela, estén o no en el libro. */
const sueltas = async (x) => (await x.C.sims()).filter((s) => s.st === 'requires_capture').reduce((s, z) => s + z.monto, 0);
const termina = async (x, pago = 'cash') => { let r = await FL.citaPaso(x.b, x.num, 'listo', x.du); if (r.ok) r = await FL.citaPaso(x.b, x.num, 'entregado', x.du, undefined, 0, { pago }); if (!r.ok) return r;
  await E.repararEstimados(x.b); return q1(`select o.total_cents as total, cita_en_persona(o.id) as persona, (select coalesce(sum(p.amount_cents - p.refunded_cents), 0)::int from payments p where p.operation_id = o.id and p.status in ('captured', 'partially_refunded')) as app, o.status as st from operations o where o.id = $1::bigint`, [x.op]); };
const es = (r, e) => Object.keys(e).every((k) => r?.[k] === e[k]);

corre(async () => {
  await q(`update deposit_rules set status = 'on' where scope = 'PA' and category_id = 'NEG-HOGAR'`);
  const imp = await (async () => { const x = await cita(); await manda(x, 10000); const e = await est(x); return e.estimado.lineas[0].tot / 10000; })();
  const neto = (c) => Math.round(c / imp); // la línea que con impuesto da c
  console.log(`  (impuesto de la prueba: ${((imp - 1) * 100).toFixed(2)} %)`);

  console.log('1 · lo que se retiene, y hasta terminar');
  let x = await cita({ dep: 50000 }); await manda(x, 300000); let z = await aprueba(x), h = await hay(x); let tot = Math.round(300000 * imp), top = Math.floor(tot / 3);
  ok(z.r.ok && h.dep + h.libro === top && h.pasarela === h.libro, `depósito $500 y $3,000: puesto antes de terminar, justo un tercio`, { z, h, top });
  ok(z.a.persona === tot - top && z.a.regla.estado === 'PA', 'la pantalla dijo cuánto queda en persona', z.a);
  let f = await termina(x); ok(es(f, { total: tot, app: top, persona: tot - top, st: 'done' }), 'al terminar: el tercio por la app y el resto en persona suman el total', f);

  x = await cita({ dep: 60000 }); await manda(x, 120000); z = await aprueba(x); h = await hay(x); tot = Math.round(120000 * imp); top = Math.floor(tot / 3);
  ok(z.r.ok && h.dep === top && h.libro === 0 && z.a.vuelve === 60000 - top, 'depósito $600 y $1,200: vuelve lo que pasa del tercio y no se retiene nada', { z, h });
  f = await termina(x); ok(es(f, { total: tot, app: top, persona: tot - top }), 'al terminar suma el total', f);

  x = await cita(); await manda(x, neto(90000)); z = await aprueba(x); h = await hay(x); const v0 = h.libro;
  ok(z.r.ok && !z.a.toca && v0 >= 89990 && v0 <= 90010, '$900: la regla no toca y se retiene todo', { z, h });
  await pide(x, neto(20000)); z = await diSi(x); h = await hay(x); tot = z.a.persona + z.a.retener; top = Math.floor(tot / 3);
  ok(z.r.ok && h.libro === top && h.pasarela === top && h.pend === 0 && z.a.suelta === v0, '$900 y $200 más: se sueltan los $900 y queda retenido un tercio de $1,100', { z, h, top });
  ok((await sueltas(x)) === top, 'en la pasarela no queda otra retención viva');
  f = await termina(x); ok(es(f, { total: tot, app: top, persona: tot - top }), 'al terminar suma el total', f);

  x = await cita(); await manda(x, neto(100000)); let e0 = await est(x);
  if (e0.estimado.lineas[0].tot === 100000) { z = await aprueba(x); ok(z.r.ok && !z.a.toca && (await hay(x)).libro === 100000, '$1,000 justo: la regla no toca'); } else ok(false, 'no salió una línea de $1,000 justo', e0.estimado.lineas[0].tot);
  let c1 = neto(100000); for (; ;) { x = await cita(); await manda(x, ++c1); if ((await est(x)).estimado.lineas[0].tot > 100000) break; }
  z = await aprueba(x); h = await hay(x); ok(z.r.ok && z.a.toca && h.libro === 33333, 'un centavo más: ya toca, y el tercio va hacia abajo', { z, h });

  console.log('2 · la pantalla tiene que haber dicho lo mismo');
  x = await cita({ dep: 60000 }); await manda(x, 120000); const v = await verEst(x);
  for (const [m, vio] of [['sin las cifras del tope', { v: v.v, retiene: v.retiene }], ['con otro monto en persona', { v: v.v, retiene: v.retiene, vuelve: v.vuelve, suelta: v.suelta, persona: v.persona - 1 }], ['con otra devolución', { v: v.v, retiene: v.retiene, vuelve: 0, suelta: v.suelta, persona: v.persona }]]) {
    const r = await E.decidirEstimado(x.C.id, x.num, await ids(x), x.pm, true, vio); h = await hay(x); ok(!r.ok && r.cambio === true && h.dep === 60000 && h.libro === 0 && (await est(x)).estimado.st === 'sent', `${m}: no aprueba y nada cambia`, { r, h }); }

  console.log('3 · lo ya recibido en persona cuenta');
  x = await cita(); await manda(x, neto(90000)); await aprueba(x); await q(`update operations set counter_cents = 30000, counter_how = 'cash' where id = $1::bigint`, [x.op]);
  await pide(x, neto(20000)); z = await diSi(x); h = await hay(x); tot = z.a.persona + z.a.retener + 30000; top = Math.floor(tot / 3);
  ok(z.r.ok && h.libro === top - 30000 && h.pasarela === h.libro && Math.abs(tot - 110000) <= 2, 'recibió $300 en persona: se retiene solo lo que falta para el tercio', { z, h, top });
  f = await termina(x); ok(es(f, { total: tot, app: top - 30000, persona: tot - top + 30000 }), 'al terminar suma el total y lo recibido no se cobra otra vez', f);
  x = await cita({ dep: 20000 }); await manda(x, neto(90000)); await aprueba(x); await q(`update operations set counter_cents = 70000, counter_how = 'cash' where id = $1::bigint`, [x.op]);
  await pide(x, neto(20000)); z = await diSi(x); h = await hay(x); ok(z.r.ok && h.libro === 0 && h.dep === 20000 && z.a.vuelve === 0, 'recibió más de un tercio en persona: no se retiene nada, y el depósito que ya se cobró no se mueve por eso', { z, h });

  // Lo que cabe es menos de lo que el banco acepta: va en persona, no se le pide.
  x = await cita(); await manda(x, neto(90000)); await aprueba(x); await pide(x, neto(20000)); { const s = await verMas(x), T0 = s.persona + s.retiene, t3 = Math.floor(T0 / 3);
    await q(`update operations set counter_cents = $2::int, counter_how = 'cash' where id = $1::bigint`, [x.op, t3 - 49]); z = await diSi(x); h = await hay(x); ok(z.r.ok && h.libro === 0 && h.pasarela === 0 && z.a.retener === 0 && z.a.persona === T0 - (t3 - 49), 'caben 49 centavos: no se piden al banco y quedan en persona', { z, h, T0 }); }
  x = await cita(); await manda(x, neto(90000)); await aprueba(x); await pide(x, neto(20000)); { const s = await verMas(x), t3 = Math.floor((s.persona + s.retiene) / 3); await q(`update operations set counter_cents = $2::int, counter_how = 'cash' where id = $1::bigint`, [x.op, t3 - 50]); z = await diSi(x); ok(z.r.ok && (await hay(x)).libro === 50, 'caben 50 justos: se retienen', z); }

  console.log('4 · lo que se corta');
  const listoMas = async () => { const y = await cita(); await manda(y, neto(90000)); await aprueba(y); await pide(y, neto(20000)); return y; };
  x = await listoMas(); const mala = await x.C.tarjeta('0002'), antes = (await hay(x)).libro; z = await diSi(x, {}, mala); h = await hay(x);
  ok(!z.r.ok && h.libro === antes && h.pasarela === antes && h.pend === 0 && (await est(x)).extras[0].dec == null, 'tarjeta rechazada: nada se guarda y lo de antes sigue retenido', { z, h });
  x = await listoMas(); const vi = await verMas(x); { const { a, ...vio } = vi; const R = await Promise.all([1, 2].map(() => seguro(E.decidirExtra(x.C.id, x.num, true, x.pm, vio)))); h = await hay(x);
    ok(R.filter((r) => r.ok).length === 1 && h.libro === vi.retiene && (await sueltas(x)) === vi.retiene, 'dos toques: uno solo, con una retención viva', { R, h }); }
  x = await listoMas(); { const fin = cortaUna(), y = await diSi(x), n = fin(); h = await hay(x); ok(n >= 1 && !y.r.ok && h.libro === h.pasarela && h.libro === antes && (await sueltas(x)) === antes, 'la base corta al guardar la nueva: se suelta la nueva y la vieja sigue', { y, h, n }); }
  x = await listoMas(); plan.liberar = async () => { throw new Error('sin respuesta'); }; z = await diSi(x); h = await hay(x);
  ok(z.r.ok && h.libro === z.a.retener && h.pend === 1, 'la pasarela no contesta al soltar: queda aprobado y marcado para soltar', { z, h });
  ok((await est(x)).dinero.liberado === 0, 'mientras tanto nadie dice que ya se soltó');
  await q(`update operations set status = 'cancelled', cancelled_at = now() where id = $1::bigint`, [x.op]); await T.barrerTopes(); h = await hay(x);
  ok(h.pend === 0 && h.pasarela === h.libro, 'y si se cancela antes, el barrido la suelta igual', h);
  await E.repararEstimados(x.b); ok((await sueltas(x)) === 0, 'cancelada: no queda nada retenido');

  for (const cerrada of [false, true]) {
    x = await listoMas(); const vieja = (await q1(`select stripe_payment_intent as pi from payments where operation_id = $1::bigint and status = 'held'`, [x.op])).pi;
    plan.liberar = async () => { throw new Error('sin respuesta'); }; z = await diSi(x);
    if (cerrada) { f = await termina(x); if (f.st !== 'done') throw new Error(J(f)); }
    await q(`update sim_intents set status = 'succeeded', captured_cents = amount_cents where id = $1`, [vieja]); await T.barrerTopes(); await T.barrerTopes();
    const l = await q1(`select p.status as st, (p.amount_cents - p.refunded_cents)::int as queda from payments p where p.stripe_payment_intent = $1`, [vieja]);
    if (cerrada) ok(l.st === 'refunded' && l.queda === 0, 'la vieja aparece cobrada con la cita ya terminada: ese dinero vuelve', l);
    else { ok(l.st === 'captured', 'la vieja aparece cobrada con la cita abierta: el libro lo dice', l);
      await pide(x, neto(20000)); const y = await diSi(x); h = await hay(x); ok(y.r.ok && h.libro === 0 && (await sueltas(x)) === 0, 'y otro «Algo más» la cuenta: ya pasa del tercio, no se retiene nada', { y, h }); f = await termina(x); ok(f.app + f.persona === f.total, 'y al terminar cuenta como pagado: suma el total', f); }
  }
  // La cuenta que ya cobró en esta cita (la de quien la tenía antes) deja de poder cobrar, y la de hoy sí puede: la pantalla y el servidor miran la misma.
  x = await listoMas(); { const otra = `acct_sim_${x.b}_n`, nueva = await persona(); await q(`update businesses set owner_user_id = $2 where id = $1`, [x.b, nueva.id]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, simulated) values ($1, $2, 'enabled', true, true, '[]'::jsonb, true) on conflict (business_id) do update set stripe_account_id = excluded.stripe_account_id, charges_enabled = true`, [x.b, otra]);
    await q(`update stripe_accounts_past set charges_enabled = false where business_id = $1`, [x.b]);
    const cu = await q1(`select operacion_cuenta_cobro($1::bigint) as a, cuenta_cobra(operacion_cuenta_cobro($1::bigint)) as on, (select stripe_account_id from stripe_accounts where business_id = $2) as hoy`, [x.op, x.b]); z = await diSi(x); h = await hay(x);
    ok(cu.a && cu.hoy === otra && cu.a !== otra && cu.on !== true && z.r.ok && z.a.retener === 0 && z.a.persona >= 109990 && h.libro === 0 && h.pasarela === 0, 'la cuenta de antes ya no cobra: lo dice y todo queda en persona, no «se retiene» algo que no se retiene', { cu, z, h }); }

  console.log('5 · con la renovación de los 7 días');
  for (const primero of ['renovación', 'algo más']) {
    x = await listoMas(); const pg = (await q1(`update payments set held_at = now() - interval '7 days' where operation_id = $1::bigint and status = 'held' returning id::text`, [x.op])).id, w = await E.renovacionRetencion(pg);
    const { a: _a, ...vio } = await verMas(x), si = () => seguro(E.decidirExtra(x.C.id, x.num, true, x.pm, vio)), re = () => seguro(RR.renovarRetencion(w));
    const R = primero === 'renovación' ? await Promise.all([re(), dormir(40).then(si)]) : await Promise.all([si(), dormir(40).then(re)]);
    await T.barrerTopes(); await seguro(RR.barrerRenovaciones ? RR.barrerRenovaciones() : Promise.resolve()); h = await hay(x); const e = await est(x), dijo = primero === 'renovación' ? R[1] : R[0];
    const viva = (await q1(`select coalesce(sum(p.held_cents), 0)::int as n from payments p where p.operation_id = $1::bigint and p.status = 'held' and not exists (select 1 from hold_renewals r where r.payment_id = p.id and r.status in ('done', 'failed'))`, [x.op])).n;
    ok(!R.some((r) => /deadlock/i.test(String(r?.tiro ?? ''))) && (dijo.ok ? viva === vio.retiene && (await sueltas(x)) === vio.retiene : viva === antes) && e.dinero.retenido >= viva, `primero ${primero}: una sola retención viva y sin bloqueo`, { R, h, viva, s: await sueltas(x) });
  }
  x = await listoMas(); { const pg = (await q1(`update payments set held_at = now() - interval '7 days' where operation_id = $1::bigint and status = 'held' returning id::text`, [x.op])).id; const r = await RR.renovarRetencion(await E.renovacionRetencion(pg)); z = await diSi(x); h = await hay(x);
    ok(r === 'hecha' && z.r.ok && h.libro === z.a.retener && (await sueltas(x)) === z.a.retener, 'ya renovada: se cambia la nueva', { r, z, h }); }

  console.log('6 · lo final baja');
  x = await cita(); await manda(x, neto(90000)); await aprueba(x); { const l = (await ids(x))[0]; const r = await E.ajustarFinal(x.b, x.num, x.du, { [l]: 70000 }); if (!r.ok) throw new Error(J(r)); } await pide(x, neto(20000)); z = await diSi(x); h = await hay(x);
  ok(z.r.ok && !z.a && h.pasarela === h.libro, 'bajó a $700 y luego $200 más: son $900, la regla no toca', { z, h }); f = await termina(x); ok(f.app + f.persona === f.total && Math.abs(f.total - 90000) <= 2, 'al terminar suma el total', f);
  x = await cita({ dep: 50000 }); await manda(x, 300000); await aprueba(x); { const l = (await ids(x))[0]; const r = await E.ajustarFinal(x.b, x.num, x.du, { [l]: 200000 }); if (!r.ok) throw new Error(J(r)); }
  f = await termina(x); ok(f.total === 200000 && f.app + f.persona === 200000, 'aprobado con tope y luego baja a $2,000: suma el total', f);

  console.log('7 · sin cobros, sin regla y Auto');
  x = await cita({ estado: 'ZZ' }); await manda(x, 50000); z = await aprueba(x); h = await hay(x); ok(z.r.ok && h.libro === 0 && z.a.regla === null && z.a.persona === Math.round(50000 * imp), 'estado sin regla: no se retiene nada y todo queda en persona', { z, h });
  f = await termina(x); ok(f.persona === f.total && f.app === 0, 'al terminar, en persona', f);
  x = await cita({ rubro: 'auto' }); await manda(x, 300000); z = await aprueba(x); h = await hay(x); ok(z.r.ok && !z.a.toca && (await est(x)).tope === null && h.libro === z.a.retener && h.libro >= 300000, 'Auto: se retiene todo, como siempre', { z, h });
  await pide(x, 20000); z = await diSi(x); h = await hay(x); ok(z.r.ok && !z.a && h.libro === h.pasarela && h.libro >= 320000, 'Auto con «Algo más»: se suma, no se suelta nada', { z, h });
  x = await cita(); await manda(x, neto(90000)); await aprueba(x); await pide(x, neto(20000)); await q(`update stripe_accounts set charges_enabled = false where business_id = $1`, [x.b]);
  z = await diSi(x); h = await hay(x); await q(`update stripe_accounts set charges_enabled = true where business_id = $1`, [x.b]); ok(z.r.ok && !(await est(x)).dinero.retenido && h.pasarela === 0 && h.libro === 0 && z.a.persona >= 109990, 'cobros apagados: se suelta lo de antes y todo queda en persona', { z, h });
});
