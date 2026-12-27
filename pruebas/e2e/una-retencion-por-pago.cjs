// 24 dic (ADM-50 con S-65) · Un pago con el banco verificando que cambia de precio, de versión o de tarjeta deja UNA sola retención viva: con los motores reales (la visita del taller o de la casa,
// el precio de una mudanza, la propuesta de un evento privado, el peso de más del mercado y el estimado del taller), el simulador de pagos y el rol de la app (RLS).
// Cuenta retenciones, no textos. Precondiciones propias (corre dos veces seguidas). Guardián: intentoConTarjeta y reintentoNoRepite. Uso: node pruebas/e2e/una-retencion-por-pago.cjs
const ENT = require('../lib/entorno.cjs'), crypto = require('crypto');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs'), { telLibre } = require('../lib/negocio-nuevo.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 500)}`); } };
const D = cargar('apps/web/lib/db.ts'), db = D.db(), q1 = async (s, v = []) => (await db.query(s, v)).rows[0], RUN = crypto.randomBytes(4).toString('hex'), id = () => crypto.randomUUID();
const DA = cargar('apps/web/lib/db.ts'); DA.db().on('connect', (c) => { c.query('set session authorization tolatino_app').catch(() => process.exit(1)); });
const nada = new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : k === '__esModule' ? true : async () => undefined) });
const STUBS = { 'apps/web/lib/db.ts': DA, 'apps/web/lib/avisos.ts': nada, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined } };
const lib = (f) => cargarApp(`apps/web/lib/${f}.ts`, STUBS), negocios = [];
// Quien paga, con dos tarjetas: la 3184 pide la verificación del banco; la 4242 no.
async function persona() {
  const u = (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), 'Una', 'Retencion', 'hzl', 'es', true) returning id::text`, [`+1${telLibre()}`])).id;
  const x = { id: u, banco: `pm_sim_visa_3184_${id().slice(0, 8)}`, buena: `pm_sim_visa_4242_${id().slice(0, 8)}` };
  for (const [pm, l4] of [[x.banco, '3184'], [x.buena, '4242']]) await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ($1, $2, 'visa', $3, '12/30', $4, true)`, [u, pm, l4, l4 === '4242']);
  // Sus retenciones vivas, o que el banco todavía puede dejar vivas.
  x.vivas = async () => (await db.query(`select s.status || ':' || s.amount_cents as v from sim_intents s where s.status in ('requires_capture', 'requires_action')
    and (s.id in (select payment_intent from card_attempts where user_id = $1) or s.id in (select pi from payment_actions where user_id = $1)) order by s.created_at`, [u])).rows.map((r) => r.v).join(',');
  return x;
}
async function negocio(cat, nom, mods) {
  const b = `una-${nom}-${RUN}`, du = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Dora', 'Prueba') returning id::text`, [`+1${telLibre()}`])).id; negocios.push(b);
  await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, 'hzl', $2, $3, 'active', $4::text[])`, [b, cat, `Una ${nom} ${RUN}`, mods]);
  await db.query(`insert into business_members (business_id, user_id, kind, status, display_name, takes_bookings, show_on_page) values ($1, $2, 'owner', 'active', 'Dora', true, true)`, [b, du]);
  await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [b]);
  await db.query(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
  for (let d = 0; d < 7; d++) await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["08:00","20:00"]]') on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [b, d]);
  return { b, du };
}
(async () => {
  try {
    const K = lib('llave-servidor'), P = lib('pagos/pasarela').pasarela;
    const banco = (r) => !r.ok && !!r.verificar;

    console.log('1 · La visita a la casa');
    { const { b } = await negocio('NEG-HOGAR', 'casa', ['svc', 'citas']), V = lib('visitas'), C = await persona();
      const svc = (await q1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Visita","en":"Visit"}', 8900, 'visita', 60, '{}', true, 'live') returning id::text`, [b])).id;
      await db.query(`insert into booking_policies (business_id, auto_approve, deposit_cents) values ($1, false, 2000) on conflict (business_id) do update set auto_approve = false, deposit_cents = 2000`, [b]);
      const dir = (await q1(`insert into user_addresses (user_id, street, zip, city_id) values ($1, '100 W Broad St', '18201', 'hzl') returning id`, [C.id])).id; await db.query(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true)`, [C.id, dir]);
      const abre = async (como) => K.darLlave(C.id, 'cita', b, como), dep = (n) => db.query(`update booking_policies set deposit_cents = $2 where business_id = $1`, [b, n]);
      const H = (await V.horasVisita(b, { svc, opts: {}, adds: [], z: null, w: null }, 3, null)), m = (H.L ?? H.horas ?? H.horas_ ?? []).find((z) => z.free)?.m ?? 600;
      const manda = (clave, pm, d) => V.enviarVisita(C.id, b, { svc, opts: {}, adds: [], z: null, w: null, i: 3, m, clave, pm, acceso: 'casa', vistoGratis: false, visto: { total: 8900, dep: d } }, 'pruebas');
      const k = (await abre()).clave, a = await manda(k, C.banco, 2000), otra = (await abre({ no: k })).clave;
      ok(banco(a) && otra === k && await C.vivas() === 'requires_action:2000', 'el banco verifica el depósito: al recargar va la misma llave', { a, v: await C.vivas() });
      await dep(3000); const r = await manda(otra, C.buena, 3000);
      ok(r.ok && await C.vivas() === 'requires_capture:3000', 'con otra tarjeta y otro depósito queda uno', { r, v: await C.vivas() });
      const h = await abre(); ok(h.clave === null && h.hecho?.numero === r.numero, 'y al volver se enseña la visita ya pedida, no otra llave', h);
      const n1 = (await abre({ otro: true })).clave, n2 = (await abre({ no: n1 })).clave, viejo = await manda(n1, C.buena, 3000);
      ok(!!n2 && n2 !== n1 && !viejo.ok && await C.vivas() === 'requires_capture:3000', 'una llave que se cambió ya no reserva ni retiene', viejo); }

    console.log('2 · El precio de una mudanza');
    { const { b } = await negocio('NEG-TRANS', 'mud', ['envios', 'viajes']), EN = lib('envios'), C = await persona(), num = `V-${crypto.randomInt(1e8, 1e9)}`;
      const svcId = (await q1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Mudanza","en":"Move"}', 0, 'cotiza', 60, '{}', true, 'live') returning id::text`, [b])).id; // S-62 · la mudanza dice de qué servicio es, y ese servicio sigue a la vista y con sus permisos
      await db.query(`insert into licenses (business_id, kind, title, number, status, checked_at, city_id, expires_on) select $1, k.kind, '{"es":"Prueba","en":"Test"}', 'X-1', 'valid', now(), 'hzl', current_date + 90
        from viaje_clases($2::bigint) c(clase) cross join lateral (select r.kind from license_rules r where r.license_class = c.clase and r.status = 'on' order by (r.scope = 'US') desc, r.kind limit 1) k`, [b, svcId]);
      const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, details, total_cents, pay_mode, respond_by, client_key, is_test) values ($1, 'trip', 'hzl', $2, $3, 'pending', 'precio', now() + interval '9 days', '{"k":"cotiza","svc":{"es":"Mudanza","en":"Move"}}'::jsonb || jsonb_build_object('svcId', $4::text), 0, 'app', now() + interval '1 day', gen_random_uuid(), true) returning id::text`, [num, b, C.id, svcId])).id;
      const precio = async (v, n) => { await db.query(`update written_totals set status = 'superseded' where operation_id = $1::bigint and status = 'sent'`, [op]); await db.query(`insert into written_totals (operation_id, business_id, city_id, version, fee_cents, total_cents, valid_until, status) values ($1::bigint, $2, 'hzl', $3, $4, $4, now() + interval '1 day', 'sent')`, [op, b, v, n]); };
      const abre = (como) => K.darLlave(C.id, 'viaje_precio', num, como), acepta = (v, k, pm) => EN.aceptarPrecio(C.id, num, v, pm, null, k);
      await precio(1, 50000); const k = (await abre()).clave, a = await acepta(1, k, C.banco), v1 = await C.vivas(); await precio(2, 42000);
      const r = await acepta(2, (await abre({ no: k })).clave, C.buena);
      ok(banco(a) && v1 === 'requires_action:50000' && r.ok && await C.vivas() === '' && (await q1(`select count(*)::int as n from sim_intents s join payment_actions p on p.pi = s.id where p.user_id = $1 and s.status = 'requires_action'`, [C.id])).n === 0, 'precio nuevo con el banco verificando el de antes: se suelta y se cobra solo el nuevo', { a, r, v: await C.vivas() }); }

    console.log('3 · La propuesta de un evento privado');
    { const { b, du } = await negocio('NEG-FOOD', 'evp', ['citas']), EP = lib('evento-privado'), C = await persona(), comun = cargar('apps/web/lib/evento-privado-comun.ts');
      await EP.guardarAjustesEvp(b, du, { on: true }); const aj = await EP.ajustesEvp(b), f = (await q1(`select ((now() at time zone 'America/New_York')::date + 30)::text as d`)).d;
      const s = await EP.pedirEvp(C.id, b, { fecha: f, m: comun.HORAS_EVP[12], horas: 3, personas: 20, occ: comun.OCASIONES(true)[0][0], area: 'salon', menu: aj.menus[0].k, bud: comun.PRESUPUESTOS(true)[1][0], ext: [], clave: id() }, 'pruebas'); if (!s.ok) throw new Error('pedirEvp ' + JSON.stringify(s));
      const propone = (unit) => EP.proponerEvp(b, s.numero, du, { tipo: 'quote', horas: 3, personas: 20, lineas: [{ k: 'menu', l: 'Menú por persona', lEn: 'Menu per guest', q: 20, unit }], incluye: 'Comida, refrescos y el salón' });
      const abre = (como) => K.darLlave(C.id, 'evento_privado_ok', s.numero, como), p1 = await propone(2000), k = (await abre()).clave, a = await EP.aceptarEvp(C.id, s.numero, p1.v, C.banco, null, k), v1 = await C.vivas(), p2 = await propone(1500);
      const r = await EP.aceptarEvp(C.id, s.numero, p2.v, C.buena, null, (await abre({ no: k })).clave);
      ok(banco(a) && v1.startsWith('requires_action:') && r.ok && await C.vivas() === '', 'propuesta nueva con el banco verificando la de antes: se suelta y se cobra solo la nueva', { a, p1, p2, r, v: await C.vivas() }); }

    console.log('4 · El peso de más del mercado');
    { const { b } = await negocio('NEG-MERC', 'merc', ['pedidos']), M = lib('mercado'), C = await persona(), num = `M-8${crypto.randomInt(1e7, 1e8)}`, f = `pi_sim_una_${RUN}_f`, fo = (await q1(`insert into media (owner_kind, owner_id, url, w, h, status, uploaded_by) values ('user', $1::text, '/medios/n/peso.jpg', 100, 100, 'visible', $1::uuid) returning id::text`, [C.id])).id;
      await db.query(`insert into delivery_settings (business_id, pay_card) values ($1, true) on conflict (business_id) do update set pay_card = true`, [b]);
      await db.query(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, refunded_cents, card, capture_method) values ($1, 2000, 0, $2, 'requires_capture', 0, 0, $3, 'manual')`, [f, `acct_sim_${b}`, C.banco]);
      const pide = async (uni) => { await db.query(`update operation_lines set weight_final = $2::numeric, weigh_photo_id = $3::uuid where operation_id = (select id from operations where number = $1)`, [num, uni / 2000, fo]); await db.query(`update operations set details = jsonb_build_object('est_cents', 2000, 'weighed_at', now(), 'ok_mas', $2::int - 2000) where number = $1`, [num, uni]); };
      const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, stage, mode, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, pay_status) values ($1, 'market_order', 'hzl', $2, $3, 'confirmed', 'pesado', 'accepted', 'pickup', now(), '{}', 2000, 2000, 'app', gen_random_uuid(), true, 'held') returning id::text`, [num, b, C.id])).id;
      await db.query(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options, weight_est) values ($1::bigint, '{"es":"Carne","en":"Meat"}', 1, 2000, 2000, 0, '[]', 1)`, [op]);
      await db.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated, payment_method) values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, 2000, 2000, 0, 'held', 'visa', '3184', now(), true, $5)`, [op, C.id, b, f, C.banco]);
      const ve = (uni) => ({ total: uni, deposito: uni - 2000 }); // lo que manda la pantalla: el total real y lo que se retiene de más
      await pide(3000); { const z = [await M.aprobarPeso(C.id, num), await M.aprobarPeso(C.id, num, ve(2700))]; ok(z.every((x) => !x.ok && /ahora el total es \$30\.00/.test(x.msg?.es ?? '')) && await C.vivas() === '', 'sin lo que vio, o con un total de antes: no se retiene nada', z); }
      const a = await M.aprobarPeso(C.id, num, ve(3000)), v1 = await C.vivas(); await pide(2700); const c = await M.aprobarPeso(C.id, num, ve(2700));
      ok(banco(a) && v1 === 'requires_action:1000' && banco(c) && await C.vivas() === 'requires_action:700', 'otro peso con el banco verificando el de antes: queda solo el nuevo', { a, v1, c, v: await C.vivas() });
      if (c.verificar) await P.simBanco(c.verificar.pi, true); const r = await M.aprobarPeso(C.id, num, ve(2700));
      ok(r.ok && r.cobrado === 2700 && await C.vivas() === '', 'y al confirmarlo se cobra lo real, sin nada suelto', { r, v: await C.vivas() }); }

    console.log('5 · El estimado del taller');
    { const { b, du } = await negocio('NEG-AUTO', 'taller', ['svc', 'citas']), E = lib('estimados'), C = await persona(), num = `C-${crypto.randomInt(1e8, 1e9)}`;
      const svc = (await q1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Diagnóstico","en":"Diagnostic"}', 5000, 'diag', 60, '{}', true, 'live') returning id::text`, [b])).id;
      await db.query(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, confirmed_at) values ($1, 'appointment', 'hzl', $2, $3, 'confirmed', 'in', now(), 60, $4::jsonb, 5000, 5000, 0, 'local', gen_random_uuid(), true, now())`, [num, b, C.id, JSON.stringify({ rubro: 'auto', svcId: svc, k: 'diag', svc: { es: 'Diagnóstico', en: 'Diagnostic' } })]);
      const manda = (cents) => E.mandarEstimado(b, num, du, [{ urg: 'soon', t: 'Frenos', why: 'Están gastados', piezas: [{ n: 'Pastillas', cents }], horas: 0, foto: null }]), lin = async () => (await db.query(`select l.id::text from estimate_lines l join estimates e on e.id = l.estimate_id join operations o on o.id = e.operation_id where o.number = $1 and e.status = 'sent'`, [num])).rows.map((x) => x.id);
      const e1 = await manda(20000), a = await E.decidirEstimado(C.id, num, await lin(), C.banco), v1 = await C.vivas(), e2 = await manda(12000), r = await E.decidirEstimado(C.id, num, await lin(), C.buena), v2 = await C.vivas();
      ok(e1.ok && banco(a) && v1.startsWith('requires_action:') && e2.ok && r.ok && /^requires_capture:\d+$/.test(v2), 'versión nueva con el banco verificando la de antes: queda solo la nueva', { e1, a, v1, e2, r, v2 }); }
  } catch (e) { fallas++; console.log('✗', String(e.stack ?? e).slice(0, 900)); }
  finally { await db.query(`update businesses set status = 'hidden' where id = any($1::text[])`, [negocios]).catch(() => undefined); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${fallas ? 'FALLA' : 'OK'}`); process.exit(fallas ? 1 : 0);
})();
