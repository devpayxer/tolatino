// 23 dic (TAR-1, dinero) · La tarjeta que la persona quitó ya no paga nada, por la función REAL del servidor (la que llama la pantalla) y con la pasarela simulada.
// La pantalla de pago se quedó abierta con una tarjeta que se quitó en otra pestaña (la fila queda «removed»): «Pagar» contesta «elige otra» en los dos idiomas, sin
// orden, sin cobro, sin retención y sin que la pasarela reciba nada; el apartado sigue igual y con otra tarjeta sí paga, con la MISMA clave o el mismo apartado.
//   1 boletos · 2 pedido de comida · 3 el precio de una mudanza · 4 apartado pagado en línea · 5 el plan de cada mes (contratar, cambiar su tarjeta y su cobro solo)
//   · En boletos y comida, además: la recién escrita que nunca se guardó sigue pagando, la guardada por otra persona no, y repetir lo ya pagado contesta lo mismo.
// Precondiciones: solo la base sembrada (pruebas/servir/base.sh) y DATABASE_URL; no necesita el servidor web ni un build. Crea su persona, sus tarjetas y sus negocios;
// de la semilla usa la ciudad 'hzl' y alguien del equipo. Todo en UNA transacción que se deshace: no deja nada y corre dos veces seguidas.
// Uso: node pruebas/e2e/tarjeta-quitada.cjs
//   Para verla en rojo con el código de antes: TARJETA_REF=<commit> node pruebas/e2e/tarjeta-quitada.cjs (carga apps/web de ese commit con git show).
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 500)}`); } };
const RUN = randomBytes(4).toString('hex'), E = 'pruebas', id = () => randomUUID(), REF = process.env.TARJETA_REF ? { ref: process.env.TARJETA_REF } : {};

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0, cola = Promise.resolve();
  // Una conexión y una consulta a la vez, cada una con su punto de guardado; begin, commit y rollback del servidor son puntos de guardado (como vivo-motores).
  const q = (t, p) => { const r = cola.then(async () => { const s = `v_${++n}`; await C.query(`savepoint ${s}`); try { const x = await C.query(t, p); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } }); cola = r.catch(() => {}); return r; };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const conexion = () => { let s = null; return { release() {}, query: async (t, p) => { const w = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (w === 'begin') { s = `tx_${++n}`; await cola; return C.query(`savepoint ${s}`); }
    if (w === 'commit') { await cola; const r = await C.query(`release savepoint ${s}`); s = null; return r; }
    if (w === 'rollback') { await cola; if (!s) return { rows: [] }; return C.query(`rollback to savepoint ${s}`); }
    if (/^(savepoint|release savepoint|rollback to savepoint) /.test(w)) { await cola; return C.query(t); }
    return q(t, p); } }; };
  const tx = async (f) => { const c = conexion(); await c.query('begin'); try { const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const D = { db: () => ({ query: q, connect: async () => conexion() }), tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
  const avisados = [];
  const avisos = new Proxy({ avisar: async (u, tpl, v) => { avisados.push({ u, tpl, v }); return true; }, avisarNegocio: async (b, tpl) => { avisados.push({ b, tpl }); return true; } }, { get: (o, k) => (k === '__esModule' ? true : k === 'then' ? undefined : o[k] ?? (async () => true)) });
  const nextHeaders = { cookies: async () => ({ get: () => undefined, set() {}, delete() {} }), headers: async () => new Map([['host', 'pruebas.local']]) };
  // La pasarela real (simulada), anotando con qué tarjeta la llaman: a una tarjeta quitada no le llega ninguna llamada.
  const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D, 'next/headers': nextHeaders }, REF), P = PAS.pasarela, llamadas = [];
  for (const m of ['retener', 'retenerPlataforma', 'cobrarFuera', 'cobrarDirecto']) { const real = P[m].bind(P); P[m] = async (x) => { llamadas.push(x.pm); return real(x); }; }
  const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/pagos/pasarela.ts': PAS, 'next/headers': nextHeaders };
  const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, STUBS, REF);
  try {
    await C.query('begin');
    const tel = require('../lib/telefono-libre.cjs').telNuevo;
    const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at) values ($1, $2, 'Tarjeta', 'hzl', now()) returning id::text`, [await tel(v1), nom])).id;
    const yo = await persona('Clara'), DU = await persona('Dora'), otra = await persona('Olga');
    const tarjeta = async (u) => { const pm = `pm_sim_visa_4242_${randomBytes(4).toString('hex')}`; await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1, $2, 'visa', '4242', '12/30', false, true, 'active')`, [u, pm]); return pm; };
    // Lo mismo que «Quitar» en Mi cuenta › Pagos (pago/acciones.ts › quitarTarjeta): la fila queda «removed».
    const quitar = (pm) => q(`update payment_methods set status = 'removed', is_default = false where stripe_pm_id = $1`, [pm]);
    const cuenta = async (b) => { await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [b]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]); };
    const negocio = async (cat, mods) => { const b = `tq-${RUN}-${++n}`;
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo) values ($1, 'hzl', $2, $3, 'active', $4::text[], st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography)`, [b, cat, `Tarjeta ${b}`, mods]);
      await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dora')`, [b, DU]); await cuenta(b);
      for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","24:00"]]') on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [b, d]);
      return b; };
    const hoy = (await v1(`select (now() at time zone 'America/New_York')::date::text as d`)).d;
    const libro = async () => (await v1(`select (select count(*) from operations where user_id = $1)::int as ordenes, (select count(*) from payments where user_id = $1)::int as cobros`, [yo]));
    const enPasarela = async (pm) => (await v1(`select count(*)::int as n from sim_intents where card = $1`, [pm])).n;
    const intento = async (f) => { try { return await f(); } catch (e) { return { ok: false, error: String(e && e.message) }; } };
    const dice = (r) => !r.ok && /ya no está guardada/.test(r.msg?.es ?? '') && /no longer saved/.test(r.msg?.en ?? '');
    const pagoDe = (num) => v1(`select p.status as st, p.payment_method as pm from payments p join operations o on o.id = p.operation_id where o.number = $1 order by p.id desc limit 1`, [num]);
    // El «no» de un motor: su texto, nada nuevo en el libro y nada en la pasarela.
    const seNiega = async (m, pm, f) => { const a = await libro(), k = llamadas.length, r = await intento(f), d = await libro();
      ok(dice(r), `${m}: con la tarjeta quitada contesta «elige otra» en los dos idiomas`, r);
      ok(!r.ok && !r.tarjeta, `${m}: y no dice que el banco la rechazó`, r);
      ok(a.ordenes === d.ordenes && a.cobros === d.cobros, `${m}: sin orden ni cobro nuevos`, { a, d });
      ok(llamadas.length === k && (await enPasarela(pm)) === 0, `${m}: a la pasarela no le llegó nada (ni una retención)`, llamadas.slice(k)); };
    const paga = async (m, pm, f, numero = (r) => r.numero) => { const r = await intento(f), p = r.ok ? await pagoDe(numero(r)) : null; ok(r.ok && p?.pm === pm && ['held', 'captured'].includes(p.st), `${m}`, { r, p }); return r; };

    console.log('1 · Boletos');
    {
      const BO = L('boletos'), b = await negocio('NEG-NOCHE', '{eventos}'), jefa = (await v1(`select user_id::text as id from staff_members where status = 'active' and user_id is not null limit 1`)).id;
      const tk = [{ id: 'gen', n: { es: 'General', en: 'General' }, s: { es: '', en: '' }, p: 1500, cap: 50, off: false }];
      const ev = (await v1(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, tickets_cfg, tables_cfg, addons_cfg)
        values ('', 'hzl', $1, 'noche', $2::jsonb, (now() at time zone 'America/New_York')::date + 6, 1200, 1380, 'tickets', 'live', now(), now(), $3, 30, $3, 0, $4::jsonb, '[]', '[]') returning id::text`,
      [b, JSON.stringify({ es: `Noche ${RUN}`, en: `Night ${RUN}` }), jefa, JSON.stringify(tk)])).id;
      await q(`select evt_sincronizar_fechas($1::bigint)`, [ev]);
      const F = (await v1(`select id::text from event_dates where event_id = $1::bigint order by starts_at limit 1`, [ev])).id, T = (await v1(`select id::text from ticket_types where event_id = $1::bigint`, [ev])).id;
      const aparta = async () => { const r = await BO.apartar(yo, { fecha: F, boletos: [{ id: T, q: 1 }], mesa: null, extras: [], codigo: null }); if (!r.ok) throw new Error('no se pudo apartar: ' + r.msg.es); return r.apartado; };
      const hold = (h) => v1(`select status as st, payment_intent as pi, pay_attempts::int as n, expires_at > now() as vivo from ticket_holds where id = $1::uuid`, [h]);
      const pagar = (h, pm) => BO.pagarBoletos(yo, h, pm, ['Clara'], E);
      const A = await tarjeta(yo), B = await tarjeta(yo), H = await aparta();
      await quitar(A); await seNiega('boletos', A, () => pagar(H, A));
      let h = await hold(H); ok(h.st === 'held' && h.vivo && !h.pi && h.n === 0, 'boletos: el apartado sigue suyo, sin autorización ni intento gastado', h);
      const r = await paga('boletos: con otra tarjeta, el mismo apartado sí se paga', B, () => pagar(H, B));
      h = await hold(H); ok(h.st === 'converted', 'boletos: y queda en una orden', h);
      await quitar(B); const otraVez = await intento(() => pagar(H, B)); ok(otraVez.ok && otraVez.numero === r.numero, 'boletos: «Pagar» otra vez en algo ya pagado contesta la misma orden', otraVez);
      await paga('boletos: la recién escrita que nunca se guardó sigue pagando', 'pm_sim_visa_4242', async () => pagar(await aparta(), 'pm_sim_visa_4242'));
      const X = await tarjeta(otra), H2 = await aparta(), k = llamadas.length, no = await intento(() => pagar(H2, X));
      ok(!no.ok && !!no.msg?.es && !!no.msg?.en && llamadas.length === k && (await hold(H2)).st === 'held', 'boletos: la tarjeta guardada de otra persona no paga y el apartado sigue', no);
      await BO.soltarApartado(yo, H2);
    }

    console.log('2 · Pedido de comida');
    {
      const PED = L('pedir'), MARG = L('margenes'), MC = L('margenes-calculo'), b = await negocio('NEG-FOOD', '{menu,pedidos}');
      await q(`insert into delivery_settings (business_id, pickup, pay_card) values ($1, true, true) on conflict (business_id) do update set pickup = true, pay_card = true`, [b]); await q(`insert into menu_settings (business_id, last_min) values ($1, 0) on conflict (business_id) do update set last_min = 0`, [b]);
      const sec = (await v1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [b])).id;
      const it = (await v1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, stock_mode) values ($1, 'menu', $2::bigint, '{"es":"Arroz","en":"Rice"}', 1000, 0, '{pick,dlv}', 'none') returning id::text`, [b, sec])).id;
      const RC = await MARG.reglaCargos({ query: q }, 'hzl'), k = MC.cargosDe(RC, 1000, true), clave = id();
      const pedir = (pm, c) => PED.crearPedido(yo, { negocio: b, lineas: [{ item: it, opts: {}, q: 1 }], cuando: 'asap', clave: c, modo: 'pickup', pago: { tipo: 'tarjeta', pm }, regla: RC.regla, visto: { envio: 0, propina: 0, total: 1000 + k.servicio + k.pequeno } }, E);
      const A = await tarjeta(yo), B = await tarjeta(yo);
      await quitar(A); await seNiega('comida', A, () => pedir(A, clave));
      await paga('comida: con otra tarjeta y la misma clave sí sale el pedido', B, () => pedir(B, clave));
      await paga('comida: la recién escrita que nunca se guardó sigue pagando', 'pm_sim_visa_4242', () => pedir('pm_sim_visa_4242', id()));
    }

    console.log('3 · El precio de una mudanza');
    {
      const EN = L('envios'), b = await negocio('NEG-TRANS', '{svc}'), it = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Mudanza","en":"Move"}', 0, 'cotiza', 60, '{}', true, 'live') returning id::text`, [b])).id, num = `V-${Date.now() % 1e9}`, clave = id();
      const op = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, details, total_cents, pay_mode, respond_by, client_key, is_test) values ($1, 'trip', 'hzl', $2, $3, 'pending', 'precio', now() + interval '9 days', jsonb_build_object('k', 'cotiza', 'svcId', $4::text, 'svc', '{"es":"Mudanza","en":"Move"}'::jsonb), 0, 'app', now() + interval '1 day', gen_random_uuid(), true) returning id::text`, [num, b, yo, it])).id;
      await q(`insert into written_totals (operation_id, business_id, city_id, version, fee_cents, total_cents, valid_until, status) values ($1::bigint, $2, 'hzl', 1, 50000, 50000, now() + interval '1 day', 'sent')`, [op, b]);
      // El servicio existe y el negocio tiene su licencia al día (Seguridad · S-46): sin eso se niega por otra razón y aquí no se prueba nada.
      await q(`insert into licenses (business_id, kind, title, number, status, checked_at, city_id, expires_on) select $1, k.kind, '{"es":"Prueba","en":"Test"}', 'X-1', 'valid', now(), 'hzl', current_date + 90
        from viaje_clases($2::bigint) c(clase) cross join lateral (select r.kind from license_rules r where r.license_class = c.clase and r.status = 'on' order by (r.scope = 'US') desc, r.kind limit 1) k`, [b, it]);
      const A = await tarjeta(yo), B = await tarjeta(yo);
      await quitar(A); await seNiega('mudanza', A, () => EN.aceptarPrecio(yo, num, 1, A, null, clave));
      const s = await v1(`select o.status as st, w.status as precio from operations o join written_totals w on w.operation_id = o.id where o.id = $1::bigint`, [op]); ok(s.st === 'pending' && s.precio === 'sent', 'mudanza: el precio sigue esperando su respuesta', s);
      await paga('mudanza: con otra tarjeta sí se acepta', B, () => EN.aceptarPrecio(yo, num, 1, B, null, id()), () => num);
    }

    console.log('4 · Apartado pagado en línea');
    {
      const AP = L('apartados'), b = await negocio('NEG-TIENDA', '{shop,pedidos}');
      await q(`insert into delivery_settings (business_id, pay_card) values ($1, true) on conflict (business_id) do update set pay_card = true`, [b]);
      await q(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = 'tiendas.pago_recoger'`); await q(`insert into retail_settings (business_id, pay_pickup) values ($1, true) on conflict (business_id) do update set pay_pickup = true`, [b]);
      const it = (await v1(`insert into items (business_id, module, name, price_cents, tax_pct, sell, status, stock_mode, stock_left) values ($1, 'shop', '{"es":"Camisa","en":"Shirt"}', 2000, 0, true, 'live', 'none', 0) returning id::text`, [b])).id;
      const o = await AP.opcionesApartar(b, yo), d = [...o.dias].reverse().find((x) => x.horas.length), clave = id(), A = await tarjeta(yo), B = await tarjeta(yo);
      ok(o.pagoLinea, 'apartado: la tienda ofrece pagarlo en línea', o.pagoLinea);
      const aparta = (pm) => AP.apartar(yo, { negocio: b, lineas: [{ item: it, qty: 1, v: null }], dia: d.f, hora: d.horas[0], pago: { pm }, visto: 2000, clave }, E);
      await quitar(A); await seNiega('apartado', A, () => aparta(A));
      await paga('apartado: con otra tarjeta y la misma clave sí se aparta', B, () => aparta(B));
    }

    console.log('5 · El plan de cada mes');
    {
      const PL = L('planes'), b = await negocio('NEG-HOGAR', '{svc}');
      const dir = (await v1(`insert into user_addresses (user_id, street, zip, city_id) values ($1, '100 W Broad St', '18201', 'hzl') returning id`, [yo])).id; await q(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true)`, [yo, dir]);
      const it = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Plan","en":"Plan"}', 14900, 'plan', '{"fr":"mes"}', true, 'live') returning id::text`, [b])).id;
      const fecha = (await PL.opcionesPlan(b, it)).dias[0].fechas[0], clave = id(), A = await tarjeta(yo), B = await tarjeta(yo), Z = await tarjeta(yo);
      const empezar = (pm) => PL.empezarPlan(yo, { negocio: b, svc: it, fecha, pm, clave, visto: { total: 14900 } }, E);
      await quitar(A); await seNiega('plan', A, () => empezar(A));
      const r = await intento(() => empezar(B)); ok(r.ok, 'plan: con otra tarjeta y la misma clave sí empieza', r);
      const plan = () => v1(`select s.id::text, s.status as st, s.charges_ok::int as ok, s.fail_count::int as fallos, s.payment_method as pm from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = $1`, [r.numero]);
      const cambio = await intento(() => PL.planCliente(yo, r.numero, 'tarjeta', A)); ok(dice(cambio) && (await plan()).pm === B, 'plan: no se cambia a una tarjeta quitada', cambio);
      // Su cobro solo: la tarjeta se quitó entre un mes y otro → lo de una tarjeta que no pasa (cuenta el fallo), sin cobro; con otra, el mes se cobra.
      const toca = async (p) => { await q(`update operations set scheduled_at = ($2::date + time '10:00') at time zone 'America/New_York' where kind = 'appointment' and status = 'confirmed' and details->>'plan' = $1`, [r.numero, hoy]); return q(`update plan_subscriptions set next_charge_on = $2::date, retry_on = null, updated_at = now() where id = $1::bigint`, [p.id, hoy]); }; // KG, pieza 4: un plan nuevo se cobra el día de su visita
      let p = await plan(); await quitar(B); await toca(p); const k = llamadas.length; await PL.barrerPlanes({ numero: r.numero }); p = await plan();
      ok(p.ok === 0 && p.fallos === 1 && llamadas.length === k && (await enPasarela(B)) === 0 && !(await pagoDe(r.numero)), 'plan: el mes con la tarjeta quitada no se cobra y cuenta como una tarjeta que no pasó', { p, l: llamadas.slice(k) });
      const c = await intento(() => PL.planCliente(yo, r.numero, 'tarjeta', Z)); await toca(p); await PL.barrerPlanes({ numero: r.numero }); p = await plan(); const pg = await pagoDe(r.numero);
      ok(c.ok && p.ok === 1 && pg?.st === 'captured' && pg.pm === Z, 'plan: con la tarjeta nueva, el mes se cobra', { c, p, pg });
    }
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await cola; await C.query('rollback').catch(() => undefined); await C.end(); }
  console.log(`\n${fallas ? '✗' : '✓'} tarjeta-quitada: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
