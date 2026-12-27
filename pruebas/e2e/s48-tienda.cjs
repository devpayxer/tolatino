// Seguridad · S-48 · Apartar (en la caja, en línea y en plan), pagar una cuota del plan y apartar una renta: lo que la persona vio y lo que queda.
// 1) Con las acciones REALES (las que llama la pantalla), su sesión y sus permisos, contra la base y el simulador de pagos: subió · confirmado otra vez ·
//    bajó · sin monto · doble toque · el precio cambia mientras el toque espera. 2) Con la app servida: las tres pantallas en teléfono y computadora.
// Precondiciones propias (corre dos veces seguidas y sobre una base recién sembrada): su tienda, su negocio de renta, sus artículos, sus personas y tarjetas.
const ENT = require('../lib/entorno.cjs');
const crypto = require('crypto'), fs = require('fs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const db = cargar('apps/web/lib/db.ts').db(), q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
process.env.DATABASE_URL = ENT.sec('DATABASE_URL_APP');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const { chromium, devices } = require('playwright');
const CAP = process.env.S48_CAP || `${ENT.S}/cap`; fs.mkdirSync(CAP, { recursive: true });

let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)?.slice(0, 500)}`); } };
const hex = (n) => crypto.randomBytes(n).toString('hex'), uid = () => crypto.randomUUID();
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
// Paró y lo enseña, en los dos idiomas.
const cambio = (r, ...montos) => !r.ok && /^El precio cambió: ahora /.test(r.msg.es) && /^The price changed: now /.test(r.msg.en) && montos.every((m) => r.msg.es.includes(m) && r.msg.en.includes(m));
const revisa = (r) => !r.ok && /^Revisa el precio antes de confirmar/.test(r.msg.es) && /^Check the price before/.test(r.msg.en);

(async () => {
  const P = panelAcciones(), APT = cargarApp('apps/web/lib/apartados.ts', { 'apps/web/lib/db.ts': P.D });
  const { mandarApartado, verCuenta } = P.accion('app/(app)/n/[id]/apartar/acciones'), { pagarPlan, apartadoAccion } = P.accion('app/(app)/apartado/[num]/acciones');
  const { apartarLaRenta } = P.accion('app/(app)/n/[id]/rentar/acciones'), { apartadoAccionPanel } = P.accion('app/panel/acciones-apartados');
  const flag = await q1(`select enabled, scope, cities from feature_flags where key = 'tiendas.pago_recoger'`);
  let nav = null;
  try {
    ok((await P.q1(`select current_user as u`)).u === 'tolatino_app', 'las acciones corren con el rol de la app');
    await db.query(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = 'tiendas.pago_recoger'`);
    // ── Material propio ──
    const duena = await P.persona('Dueña');
    const negocio = async (cat, mods) => {
      const id = (await P.negocio(cat, duena)).id;
      await db.query(`update businesses set modules_on = $2::text[] where id = $1`, [id, mods]);
      await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["00:00","24:00"]]'::jsonb from generate_series(0, 6) d on conflict do nothing`, [id]);
      await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [id, `acct_sim_${id}`]);
      await db.query(`insert into delivery_settings (business_id, pay_card) values ($1, true) on conflict (business_id) do update set pay_card = true`, [id]);
      return id;
    };
    const T = await negocio('NEG-TIENDA', ['shop', 'pedidos']), H = await negocio('NEG-HOGAR', ['renta']);
    const regla = (x = {}) => { const r = { pct: 20, n: 4, cada: 14, cargo: 10, ...x }; return db.query(`insert into retail_settings (business_id, pay_pickup, layaway, lay_down_pct, lay_payments, lay_every_days, lay_cancel_pct) values ($1, true, true, $2, $3, $4, $5)
      on conflict (business_id) do update set pay_pickup = true, layaway = true, lay_down_pct = $2, lay_payments = $3, lay_every_days = $4, lay_cancel_pct = $5`, [T, r.pct, r.n, r.cada, r.cargo]); };
    await regla();
    const art = async (es, cents, clase = null) => (await q1(`insert into items (business_id, module, name, descr, price_cents, tax_pct, sell, status, stock_mode, stock_left, shop_kind) values ($1, 'shop', $2::jsonb, '{"es":"","en":""}', $3, 0, true, 'live', 'qty', 100, $4) returning id::text`, [T, JSON.stringify({ es, en: es }), cents, clase])).id;
    const CAMISA = await art('Camisa S48', 2000), VESTIDO = await art('Vestido S48', 32000, 'plan');
    const TALADRO = (await q1(`insert into items (business_id, module, name, descr, price_cents, deposit_cents, stock_mode, stock_left, sell, status) values ($1, 'renta', '{"es":"Taladro S48","en":"Drill S48"}', '{"es":"","en":""}', 2500, 5000, 'qty', 50, true, 'live') returning id::text`, [H])).id;
    const cliente = async (n) => { const id = await P.persona(n), pm = `pm_sim_visa_4242_${hex(4)}`; await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1, $2, 'visa', '4242', '12/30', true, true, 'active')`, [id, pm]); return { id, pm }; };
    const precio = (id, c) => db.query(`update items set price_cents = $2 where id = $1::bigint`, [id, c]);
    const existencias = async (id) => (await q1(`select stock_left::int as n from items where id = $1::bigint`, [id])).n;
    // Lo que queda de una persona: operaciones, cobros y, en el simulador, retenciones de estos negocios sin su cobro. Nada = no se retuvo ni se guardó nada.
    const queda = async (p) => q1(`select (select count(*)::int from operations where user_id = $1) as ops, (select count(*)::int from payments where user_id = $1) as pagos, (select count(*)::int from sim_intents i where i.destination = any($2::text[]) and not exists (select 1 from payments x where x.stripe_payment_intent = i.id) and not exists (select 1 from payment_actions a where a.pi = i.id and a.status = 'soltada')) as sueltas`, [p.id, [`acct_sim_${T}`, `acct_sim_${H}`]]);
    const nada = (x) => x.ops === 0 && x.pagos === 0 && x.sueltas === 0;
    const op = (num) => q1(`select o.id::text, o.status as st, o.total_cents as tot, o.deposit_cents as dep, o.details from operations o where o.number = $1`, [num]);
    const o0 = await APT.opcionesApartar(T, null), d0 = [...o0.dias].reverse().find((x) => x.horas.length), cu = { dia: d0.f, hora: d0.horas[0] };
    const R0 = { pct: 20, n: 4, cada: 14, cargo: 10 };
    const pedir = async (p, x) => { await P.sesion(p.id); return mandarApartado({ negocio: T, ...cu, clave: uid(), ...x }); };
    const una = [{ item: CAMISA, qty: 1, v: null }], traje = [{ item: VESTIDO, qty: 1, v: null }];
    const plan = (p, visto) => ({ lineas: traje, plan: { pm: p.pm, acepto: true, ...(visto ? { visto: { abono: visto.abono, cuota: visto.cuota, regla: visto.regla ?? R0 } } : {}) }, ...(visto ? { visto: visto.total } : {}) });
    const V320 = { total: 32000, abono: 6400, cuota: 6400 }, V400 = { total: 40000, abono: 8000, cuota: 8000 }, V240 = { total: 24000, abono: 4800, cuota: 4800 };
    // Un toque que llega mientras otra transacción tiene la fila con el precio nuevo sin guardar: espera y compara con lo guardado.
    const mientras = async (id, sql, v, toque) => {
      const c = await db.connect();
      try {
        await c.query('begin'); await c.query(sql, [id, ...v]);
        const pid = (await c.query('select pg_backend_pid() as p')).rows[0].p, t = toque();
        let espero = false; for (let i = 0; i < 60 && !espero; i++) { await dormir(50); espero = !!(await q1(`select 1 as x from pg_stat_activity where $1::int = any(pg_blocking_pids(pid)) limit 1`, [pid])); }
        await c.query('commit'); return { espero, r: await t };
      } finally { c.release(); }
    };

    // ── 1 · Apartar para pagar en la caja: queda fijado el precio ──
    console.log('1 · Apartar y pagar en la tienda');
    let A = await cliente('Ana'), r;
    await precio(CAMISA, 2600); r = await pedir(A, { lineas: una, visto: 2000 });
    ok(cambio(r, '$26.00') && nada(await queda(A)) && await existencias(CAMISA) === 100, 'subió: no se guarda nada y enseña lo nuevo', [r, await queda(A)]);
    r = await pedir(A, { lineas: una }); ok(revisa(r) && nada(await queda(A)), 'sin monto: se para', r);
    r = await pedir(A, { lineas: una, visto: 'mucho' }); ok(revisa(r) && nada(await queda(A)), 'con algo que no es un monto: se para', r);
    { const f = { lineas: una, visto: 2600, clave: uid() }; r = await pedir(A, f); const n = r.numero;
      ok(r.ok && (await op(n)).tot === 2600 && !(await op(n)).details.bajo, 'confirmado otra vez con lo nuevo: entra', r);
      await precio(CAMISA, 3000); r = await pedir(A, f); ok(r.ok && r.numero === n && (await queda(A)).ops === 1, 'el mismo toque otra vez, con el precio ya cambiado: el mismo apartado', r); }
    A = await cliente('Berta'); await precio(CAMISA, 1500); r = await pedir(A, { lineas: una, visto: 2000 });
    ok(r.ok && (await op(r.numero)).tot === 1500, 'bajó: entra al precio menor', r);
    ok(r.ok && (await APT.apartadoVista(A.id, r.numero)).bajo === true, 'y la pantalla del apartado sabe que bajó');
    A = await cliente('Carla'); { const m = await mientras(CAMISA, `update items set price_cents = $2 where id = $1::bigint`, [2700], () => pedir(A, { lineas: una, visto: 1500 }));
      ok(m.espero && cambio(m.r, '$27.00') && nada(await queda(A)), 'el precio cambia mientras el toque espera: se para', m); }

    console.log('1b · Pagado en línea para recoger');
    A = await cliente('Delia'); await precio(CAMISA, 2000); await P.sesion(A.id); const vc = await verCuenta({ negocio: T, lineas: [{ item: CAMISA, qty: 1 }], como: 'pagado' });
    await precio(CAMISA, 2600); r = await pedir(A, { lineas: una, pago: { pm: A.pm }, visto: vc.total }); ok(vc.total === 2000 && cambio(r, '$26.00') && nada(await queda(A)), 'subió: no se retiene', r);
    r = await pedir(A, { lineas: una, pago: { pm: A.pm } }); ok(revisa(r) && nada(await queda(A)), 'sin monto: se para', r);
    await precio(CAMISA, 1500); r = await pedir(A, { lineas: una, pago: { pm: A.pm }, visto: 2000 });
    ok(r.ok && (await q1(`select held_cents as h from payments where user_id = $1`, [A.id])).h === 1500 && (await APT.apartadoVista(A.id, r.numero)).bajo, 'bajó: se retiene el menor y lo dice', r);

    // ── 2 · En plan: total, abono, cuota y la regla ──
    console.log('2 · Apartar en plan');
    A = await cliente('Elsa'); await precio(VESTIDO, 40000); r = await pedir(A, plan(A, V320));
    ok(cambio(r, '$400.00', '$80.00') && nada(await queda(A)) && await existencias(VESTIDO) === 100, 'subió el precio: no se retiene el abono y enseña total, abono y cuota', [r, await queda(A)]);
    r = await pedir(A, plan(A, null)); ok(revisa(r) && nada(await queda(A)), 'sin montos: se para', r);
    r = await pedir(A, { ...plan(A, V400), plan: { pm: A.pm, acepto: true } }); ok(revisa(r) && nada(await queda(A)), 'solo con el total: se para', r);
    await regla({ pct: 30 }); r = await pedir(A, plan(A, V400)); ok(cambio(r, '$120.00') && nada(await queda(A)), 'el mismo total con un abono mayor: se para', r);
    await regla({ n: 2 }); r = await pedir(A, plan(A, V400)); ok(cambio(r, '$160.00') && nada(await queda(A)), 'menos pagos, cada uno mayor: se para', r);
    for (const [que, x] of [['más pagos', { n: 5 }], ['otras fechas', { cada: 7 }], ['otro cargo por cancelar', { cargo: 5 }], ['un abono menor', { pct: 10 }]]) {
      await regla(x); r = await pedir(A, plan(A, V400)); ok(!r.ok && (/condiciones del plan/.test(r.msg.es) && /plan terms/.test(r.msg.en) || cambio(r)) && nada(await queda(A)), `cambió la regla (${que}): se para y lo enseña`, r); }
    await regla();
    { const f = { ...plan(A, V400), clave: uid() }, dos = await (async () => { await P.sesion(A.id); return Promise.all([1, 2, 3].map(() => mandarApartado({ negocio: T, ...cu, ...f }))); })(), q = await queda(A);
      ok(dos.every((x) => x.ok && x.numero === dos[0].numero) && q.ops === 1 && q.pagos === 1 && q.sueltas === 0, 'confirmado otra vez, con tres toques a la vez: un plan y una retención', [dos, q]); }
    A = await cliente('Fina'); await precio(VESTIDO, 24000); r = await pedir(A, plan(A, V320));
    { const p = r.ok ? await q1(`select lp.total_cents as t, lp.down_cents as d, p.held_cents as h, lp.terms->>'es' as x from layaway_plans lp join operations o on o.id = lp.operation_id join payments p on p.operation_id = o.id where o.number = $1`, [r.numero]) : null;
      ok(r.ok && p.t === 24000 && p.d === 4800 && p.h === 4800 && /Total: \$240/.test(p.x) && (await APT.apartadoVista(A.id, r.numero)).bajo, 'bajó: retiene el abono menor, el acuerdo lleva lo menor y lo dice', [r, p]); }
    A = await cliente('Gina'); { const m = await mientras(VESTIDO, `update items set price_cents = $2 where id = $1::bigint`, [40000], () => pedir(A, plan(A, V240)));
      ok(m.espero && cambio(m.r, '$400.00') && nada(await queda(A)), 'el precio cambia mientras el toque espera: se para sin retener', m); }

    // ── 3 · Pagar una cuota ──
    console.log('3 · Pagar una cuota del plan');
    await precio(VESTIDO, 32000);
    const nuevoPlan = async (p) => { const x = await pedir(p, plan(p, V320)); if (!x.ok) throw new Error('no apartó: ' + JSON.stringify(x)); await P.sesion(duena); const t = await apartadoAccionPanel(T, x.numero, { que: 'tengo' }); if (!t.ok) throw new Error('no confirmó: ' + JSON.stringify(t)); return x.numero; };
    const cuotas = async (n) => (await q1(`select string_agg(lpp.seq || ':' || lpp.status, ',' order by lpp.seq) as x from layaway_payments lpp join layaway_plans lp on lp.id = lpp.plan_id join operations o on o.id = lp.operation_id where o.number = $1`, [n])).x;
    const cobrado = async (n) => Number((await q1(`select coalesce(sum(p.amount_cents), 0)::int as n from payments p join operations o on o.id = p.operation_id where o.number = $1 and p.kind = 'balance' and p.status = 'captured'`, [n])).n);
    const pagar = async (p, n, visto) => { await P.sesion(p.id); return pagarPlan(n, p.pm, visto); };
    A = await cliente('Hilda'); const L = await nuevoPlan(A);
    r = await pagar(A, L); ok(revisa(r) && await cobrado(L) === 0, 'sin decir cuál ni cuánto: se para', r);
    r = await pagar(A, L, { seq: 1 }); ok(revisa(r) && await cobrado(L) === 0, 'sin el monto: se para', r);
    r = await pagar(A, L, { seq: 1, monto: 6000 }); ok(cambio(r, '$64.00') && await cobrado(L) === 0, 'con un monto menor que el de hoy: se para y lo enseña', r);
    r = await pagar(A, L, { seq: 3, monto: 6400 }); ok(!r.ok && await cobrado(L) === 0, 'una que no es la que sigue: no se cobra', r);
    // Dos pestañas a la vez con la misma cuota; después una tercera, vieja.
    await P.sesion(A.id); const D = await Promise.all([1, 2].map(() => pagarPlan(L, A.pm, { seq: 1, monto: 6400 })));
    ok(D.filter((x) => x.ok && !x.ya).length === 1 && D.every((x) => x.ok || x.msg) && await cobrado(L) === 6400 && await cuotas(L) === '0:paid,1:paid,2:due,3:due,4:due', 'dos pestañas a la vez: una sola cuota cobrada', [D, await cuotas(L)]);
    r = await pagar(A, L, { seq: 1, monto: 6400 }); ok(r.ok && r.ya === true && r.monto === 6400 && await cobrado(L) === 6400 && (await cuotas(L)).includes('2:due'), 'una pestaña vieja: dice que ya está pagada y no cobra otra', [r, await cuotas(L)]);
    r = await pagar(A, L, { seq: 2, monto: 7000 }); ok(r.ok && r.monto === 6400 && r.bajo === true && await cobrado(L) === 12800, 'vio más de lo que es: cobra el menor y lo dice', r);
    r = await pagar(A, L, { seq: 3, monto: 6400 }); ok(r.ok && !r.bajo, 'la que sigue, con su monto: entra', r);
    r = await pagar(A, L, { seq: 4, monto: 6400 }); ok(r.ok && r.listo === true && await cobrado(L) === 25600, 'la última: plan pagado', r);
    r = await pagar(A, L, { seq: 4, monto: 6400 }); ok(r.ok && r.ya === true && await cobrado(L) === 25600, 'la última otra vez: ya está pagada', r);
    // La tienda anota la cuota en su mostrador mientras el toque espera.
    A = await cliente('Irma'); { const N = await nuevoPlan(A), pl = (await q1(`select lp.id::text from layaway_plans lp join operations o on o.id = lp.operation_id where o.number = $1`, [N])).id;
      const c = await db.connect(); try { await c.query('begin'); await c.query(`select 1 from layaway_plans where id = $1::bigint for update`, [pl]); await c.query(`update layaway_payments set status = 'waived', paid_at = now(), paid_where = 'store' where plan_id = $1::bigint and seq = 1`, [pl]);
        const t = pagar(A, N, { seq: 1, monto: 6400 }); await dormir(600); await c.query('commit'); r = await t; } finally { c.release(); }
      ok(r.ok && r.ya === true && await cobrado(N) === 0 && (await cuotas(N)).startsWith('0:paid,1:waived,2:due'), 'pagada en la tienda mientras el toque espera: no se cobra', [r, await cuotas(N)]); }

    // ── 3b · Cancelar el plan (S-62): lo que la pantalla dijo que se pierde ──
    console.log('3b · Cancelar el plan');
    const dejar = async (p, n, visto) => { await P.sesion(p.id); return apartadoAccion(n, 'cancelar', visto); };
    const plano = async (n) => q1(`select lp.status as st, lp.fee_kept_cents as cargo, o.status as op, (select coalesce(sum(refunded_cents), 0)::int from payments where operation_id = o.id) as volvio, (select string_agg(status, ',' order by id) from payments where operation_id = o.id) as pagos from layaway_plans lp join operations o on o.id = lp.operation_id where o.number = $1`, [n]);
    const vivo = (x) => x.st === 'active' && x.op === 'confirmed' && x.cargo === 0 && x.volvio === 0;
    const cuesta = (r, m) => !r.ok && r.cambio === true && r.msg.es.includes(m) && r.msg.en.includes(m);
    const sinConfirmar = async (p) => { const x = await pedir(p, plan(p, V320)); if (!x.ok) throw new Error('no apartó: ' + JSON.stringify(x)); return x.numero; };
    const tengo = async (n) => { await P.sesion(duena); return apartadoAccionPanel(T, n, { que: 'tengo' }); };
    A = await cliente('Marta'); { const n = await sinConfirmar(A), antes = await existencias(VESTIDO); r = await dejar(A, n, 0); const x = await plano(n);
      ok(r.ok && x.st === 'cancelled' && x.op === 'cancelled' && x.pagos === 'released' && await existencias(VESTIDO) === antes + 1, 'sin confirmar: cancelar es gratis y suelta el abono', [r, x]); }
    A = await cliente('Nidia'); { const n = await sinConfirmar(A); await tengo(n); r = await dejar(A, n, 0);
      ok(cuesta(r, '$6.40') && vivo(await plano(n)), 'vio «gratis» y la tienda ya confirmó: no cancela y enseña el costo', [r, await plano(n)]);
      r = await dejar(A, n); ok(!r.ok && r.cambio === true && vivo(await plano(n)), 'sin decir lo que vio: se para', r);
      r = await pagar(A, n, { seq: 1, monto: 6400 }); r = await dejar(A, n, 640); ok(r && cuesta(r, '$12.80') && vivo(await plano(n)), 'entró un pago y el cargo subió: se para y enseña el nuevo', [r, await plano(n)]);
      r = await dejar(A, n, 1280); const x = await plano(n); ok(r.ok && x.st === 'cancelled' && x.cargo === 1280 && x.volvio === 12800 - 1280, 'confirmado con el costo nuevo: cancela con ese cargo', [r, x]);
      r = await dejar(A, n, 1280); ok(!r.ok && (await plano(n)).volvio === 11520, 'otra vez: ya estaba cancelado y no se mueve dinero', r); }
    A = await cliente('Oriana'); { const n = await sinConfirmar(A); await tengo(n); r = await dejar(A, n, 900); ok(r.ok && (await plano(n)).cargo === 640, 'vio más de lo que cuesta: vale el menor', [r, await plano(n)]); }
    // Un pago entra mientras el toque de cancelar espera.
    A = await cliente('Petra'); { const n = await sinConfirmar(A); await tengo(n); const pl = (await q1(`select lp.id::text from layaway_plans lp join operations o on o.id = lp.operation_id where o.number = $1`, [n])).id;
      const c = await db.connect(); try { await c.query('begin'); await c.query(`select 1 from layaway_plans where id = $1::bigint for update`, [pl]); await c.query(`update layaway_payments set status = 'waived', paid_at = now(), paid_where = 'store' where plan_id = $1::bigint and seq = 1`, [pl]);
        const t = dejar(A, n, 640); await dormir(600); await c.query('commit'); r = await t; } finally { c.release(); }
      ok(cuesta(r, '$12.80') && vivo(await plano(n)), 'entra un pago mientras el toque espera: se para', [r, await plano(n)]); }
    // Carrera con «Lo tengo»: gane quien gane, o queda cancelado gratis y sin cobrar, o queda vivo y cobrado. Nunca un cargo que no vio ni un plan a medias.
    { const R = [];
      for (let i = 0; i < 6; i++) { A = await cliente('Quica'); const n = await sinConfirmar(A); await P.sesion(duena); const a = apartadoAccionPanel(T, n, { que: 'tengo' }); await dormir(i * 6); const b = dejar(A, n, 0); const [t, d] = await Promise.all([a, b]); R.push([t.ok, d.ok, await plano(n)]); }
      ok(R.every(([, d, x]) => (d ? x.st === 'cancelled' && x.op === 'cancelled' && x.cargo === 0 && x.pagos === 'released' : vivo(x) && x.pagos === 'captured')), 'a la vez que «Lo tengo»: gratis de verdad o vivo, nunca a medias', R); }

    // ── 3c · La tarjeta pide verificar con el banco y el monto cambia antes de volver: lo anotado es lo que de verdad quedó retenido ──
    console.log('3c · El banco verificó otro monto');
    const banco = async (que, p, antes, despues, toca, sube, num) => {
      const lista = (pi) => db.query(`update sim_intents set status = 'requires_capture' where id = $1`, [pi]);
      const r1 = await toca('antes'); if (r1.ok || !r1.verificar) return ok(false, `${que}: la tarjeta pide verificar`, r1);
      await lista(r1.verificar.pi); await sube(); const r2 = await toca('antes'); ok(cambio(r2) && (await q1(`select status as s from sim_intents where id = $1`, [r1.verificar.pi])).s === 'canceled', `${que}: al volver del banco el monto subió: se para y lo verificado se suelta ahí mismo`, r2);
      const r3 = await toca('despues'); ok(!r3.ok && !!r3.verificar && r3.verificar.pi !== r1.verificar.pi && r3.verificar.monto === despues, `${que}: con lo nuevo, el banco verifica lo nuevo`, [r1, r3]);
      if (r3.verificar) await lista(r3.verificar.pi); const r4 = r3.verificar ? await toca('despues') : r3;
      const x = r4.ok ? await q1(`select p.amount_cents as a, p.held_cents as h, s.amount_cents as real from payments p join operations o on o.id = p.operation_id join sim_intents s on s.id = p.stripe_payment_intent where o.number = $1 order by p.id desc limit 1`, [num ?? r4.numero]) : null;
      const vieja = await q1(`select status as s from sim_intents where id = $1`, [r1.verificar.pi]);
      ok(r4.ok && x.a === despues && x.real === despues && vieja.s === 'canceled' && antes !== despues, `${que}: lo anotado es lo retenido, y lo de antes se soltó`, [r4, x, vieja]);
    };
    const con3ds = async (n) => { const p = await cliente(n); p.pm = `pm_sim_visa_3184_${hex(4)}`; await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1, $2, 'visa', '3184', '12/30', false, true, 'active')`, [p.id, p.pm]); return p; };
    { const p = await con3ds('Sara'), clave = uid(); await precio(CAMISA, 2000); await banco('pagado en línea', p, 2000, 2600, (v) => pedir(p, { lineas: una, pago: { pm: p.pm }, visto: v === 'antes' ? 2000 : 2600, clave }), () => precio(CAMISA, 2600)); }
    { const p = await con3ds('Tania'), clave = uid(); await precio(VESTIDO, 32000); await banco('abono del plan', p, 6400, 8000, (v) => pedir(p, { ...plan(p, v === 'antes' ? V320 : V400), clave }), () => precio(VESTIDO, 40000)); await precio(VESTIDO, 32000); }
    { const p = await con3ds('Uma'), buena = p.pm, clave = uid(), RAMO = await art('Ramo S48', 3000);
      await db.query(`insert into item_encargo (item_id, business_id, city_id, enabled, lead_days) values ($1::bigint, $2, 'hzl', true, 2)`, [RAMO, T]);
      await P.sesion(duena); const aj = await P.accion('app/panel/acciones-encargos').encargoGuardarAjustes(T, { cupoDia: 50, diasMax: 30, efectivo: false }); if (!aj.ok) throw new Error('encargos: ' + JSON.stringify(aj));
      const F = await cargarApp('apps/web/lib/apartados-encargo.ts', { 'apps/web/lib/db.ts': P.D }).fechasEncargoTienda(T, [{ item: RAMO, q: 1 }]); if (!F.ok) throw new Error(F.msg.es);
      const toca = async (v) => { const r = await pedir(p, { lineas: [{ item: RAMO, qty: 1, campos: {} }], dia: '', hora: 0, encargo: { fecha: F.dias[1].fecha, hora: F.dias[1].horas[0] }, pago: { pm: buena }, visto: v === 'antes' ? 3000 : 3900, clave }); return r; };
      await banco('encargo', p, 3000, 3900, toca, () => precio(RAMO, 3900));
      p.pm = buena; const q = await cliente('Urbano'); await precio(RAMO, 2500); await P.sesion(q.id); const rb = await mandarApartado({ negocio: T, lineas: [{ item: RAMO, qty: 1, campos: {} }], dia: '', hora: 0, encargo: { fecha: F.dias[1].fecha, hora: F.dias[1].horas[0] }, pago: { pm: q.pm }, visto: 3000, clave: uid() });
      ok(rb.ok && (await op(rb.numero)).tot === 2500 && (await APT.apartadoVista(q.id, rb.numero)).bajo === true, 'encargo: bajó, se retiene lo menor y lo dice', rb); }
    { const p = await con3ds('Vera'), pm = p.pm; const n = await (async () => { const b = await q1(`select stripe_pm_id as pm from payment_methods where user_id = $1 and last4 = '4242'`, [p.id]); return nuevoPlan({ id: p.id, pm: b.pm }); })();
      const monto = (c) => db.query(`do $$ begin set local session_replication_role = replica; update layaway_payments set amount_cents = ${c} where seq = 1 and plan_id = (select lp.id from layaway_plans lp join operations o on o.id = lp.operation_id where o.number = '${n}'); end $$`);
      await banco('cuota', p, 6400, 7000, (v) => pagar({ id: p.id, pm }, n, { seq: 1, monto: v === 'antes' ? 6400 : 7000 }), () => monto(7000), n); }

    // ── 3d · Lo que encontró la revisión ──
    console.log('3d · Cada pago del plan, la cuota ya pagada en la tienda y el plan cancelado a media cuota');
    { const p = await cliente('Wanda'); await precio(VESTIDO, 31999); r = await pedir(p, plan(p, V320)); await precio(VESTIDO, 32000);
      ok(!r.ok && /el pago 4 es \$64\.02/.test(r.msg.es) && nada(await queda(p)), 'el total bajó un centavo y el último pago queda mayor que el que vio: se para y lo enseña', r); }
    { const p = await con3ds('Ximena'), pm = p.pm, b = await q1(`select stripe_pm_id as pm from payment_methods where user_id = $1 and last4 = '4242'`, [p.id]), n = await nuevoPlan({ id: p.id, pm: b.pm });
      const a = await pagar({ id: p.id, pm }, n, { seq: 1, monto: 6400 }); await db.query(`update sim_intents set status = 'requires_capture' where id = $1`, [a.verificar.pi]); await P.sesion(duena); await apartadoAccionPanel(T, n, { que: 'pagoTienda', cuota: 1 });
      r = await pagar({ id: p.id, pm }, n, { seq: 1, monto: 6400 }); ok(r.ok && r.ya === true && r.monto === 6400 && (await q1(`select status as s from sim_intents where id = $1`, [a.verificar.pi])).s === 'canceled', 'el banco la verificó y se pagó en la tienda: lo dice y suelta lo retenido', r); }
    { const p = await cliente('Yola'), n = await nuevoPlan(p), LY = cargarApp('apps/web/lib/layaway.ts', { 'apps/web/lib/db.ts': P.D }), CO = cargarApp('apps/web/lib/cobros.ts', { 'apps/web/lib/db.ts': P.D }), o = await op(n), lp = await q1(`select id::text from layaway_plans where operation_id = $1::bigint`, [o.id]);
      // La cuota ya retenida y todavía sin capturar (entre los dos pasos de pagarCuota), y en ese momento cancela.
      const h = await P.D.tx((c) => CO.retenerPedido({ negocio: T, cuenta: `acct_sim_${T}`, clave: `lay-${lp.id}-1`, total: 6400, subtotal: 6400, pm: p.pm, userId: p.id, numero: n, tipo: 'apt' }, c));
      const pid = (await q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, held_at, simulated, payment_method) select id, $2, $3, city_id, 'balance', 1, 'card', $4, 6400, 6400, 0, 'held', now(), true, $5 from operations where id = $1::bigint returning id::text`, [o.id, p.id, T, h.pi, p.pm])).id;
      await P.sesion(p.id); const cx = await apartadoAccion(n, 'cancelar', 640), l = await LY.liquidarCuota(pid, { usuario: p.id }), q = await q1(`select status as st from payments where id = $1::bigint`, [pid]);
      // S-82 · La cuota a medias no se cobra para devolverla: se suelta en el acto; el abono vuelve menos su cargo cuando la deuda da su vuelta.
      await db.query(`update refund_dues set created_at = now() - interval '10 minutes', next_at = now() where operation_id = $1::bigint`, [o.id]); const SOLA = cargarApp('apps/web/lib/devolucion-sola.ts', { 'apps/web/lib/db.ts': P.D }); await SOLA.barrerDeudas(n); await SOLA.barrerDeudas(n); const z = await plano(n);
      ok(cx.ok && l.cancelado === true && !l.listo && z.st === 'cancelled' && z.volvio === 6400 - 640 && q.st === 'released', 'el plan se canceló mientras se cobraba la cuota: esa se suelta y el abono vuelve menos su cargo, una sola vez', [cx, l, z, q]);
      ok((await q1(`select count(*)::int as n from notifications where user_id = $1 and tpl = 'lay_pagado'`, [p.id])).n === 0, 'y no se le avisa que pagó'); }
    { const p = await cliente('Zoe'), n = await sinConfirmar(p), LY = cargarApp('apps/web/lib/layaway.ts', { 'apps/web/lib/db.ts': P.D }), o = await op(n); await db.query(`update operations set status = 'confirmed', confirmed_at = now() where id = $1::bigint`, [o.id]);
      const v = await LY.planDe(o.id, { usuario: p.id }), a = await LY.cancelarPlan({ numero: n, userId: p.id, visto: 0 }, 'user', p.id), b = await LY.cancelarPlan({ numero: n, userId: p.id, visto: v.cargoAlCobrar }, 'user', p.id);
      ok(v.cargoAlCobrar === 640 && !a.ok && /cuesta \$6\.40/.test(a.msg.es) && !b.ok && /se está cobrando/.test(b.msg.es), 'confirmado y con el abono cobrándose: la pantalla y el servidor dicen el mismo costo', [v.cargoAlCobrar, a, b]); }

    // ── 4 · Rentar ──
    console.log('4 · Apartar una renta');
    const REN = cargarApp('apps/web/lib/rentas.ts', { 'apps/web/lib/db.ts': P.D }), dR = (await REN.opcionesRenta(H, TALADRO)).dias.at(-1).f;
    const rentar = async (p, x) => { await P.sesion(p.id); return apartarLaRenta({ negocio: H, item: TALADRO, dias: 2, recoger: dR, pm: p.pm, clave: uid(), ...x }); };
    const dep = (c) => db.query(`update items set deposit_cents = $2 where id = $1::bigint`, [TALADRO, c]);
    A = await cliente('Julia'); await precio(TALADRO, 3000); r = await rentar(A, { visto: { total: 5000, deposito: 5000 } });
    ok(cambio(r, '$60.00') && nada(await queda(A)) && await existencias(TALADRO) === 50, 'subió la renta: no se aparta y enseña lo nuevo', [r, await queda(A)]);
    await precio(TALADRO, 2500); await dep(9000); r = await rentar(A, { visto: { total: 5000, deposito: 5000 } });
    ok(cambio(r, '$50.00', '$90.00') && !/se paga ahora|pay now/.test(r.msg.es + r.msg.en) && nada(await queda(A)), 'subió solo el depósito: se para', r);
    await precio(TALADRO, 1000); r = await rentar(A, { visto: { total: 5000, deposito: 5000 } }); ok(cambio(r, '$90.00') && nada(await queda(A)), 'bajó la renta y subió el depósito: también para', r);
    await precio(TALADRO, 2500);
    r = await rentar(A, {}); ok(revisa(r) && nada(await queda(A)), 'sin montos: se para', r);
    r = await rentar(A, { visto: { total: 5000 } }); ok(revisa(r) && nada(await queda(A)), 'sin el depósito: se para', r);
    { const f = { visto: { total: 5000, deposito: 9000 }, clave: uid() }; await P.sesion(A.id);
      const R = await Promise.all([1, 2, 3].map(() => apartarLaRenta({ negocio: H, item: TALADRO, dias: 2, recoger: dR, pm: A.pm, ...f }))), q = await queda(A), g = R[0].ok ? await q1(`select rent_cents as t, deposit_cents as d from rentals where user_id = $1`, [A.id]) : null;
      ok(R.every((x) => x.ok && x.numero === R[0].numero) && q.ops === 1 && g.t === 5000 && g.d === 9000 && await existencias(TALADRO) === 49, 'confirmado otra vez, con tres toques a la vez: una sola renta', [R, q, g]);
      await precio(TALADRO, 9900); r = await rentar(A, f); ok(r.ok && r.numero === R[0].numero, 'el mismo toque otra vez, con el precio ya cambiado: la misma renta', r); }
    A = await cliente('Karla'); await precio(TALADRO, 2000); await dep(4000); r = await rentar(A, { visto: { total: 5000, deposito: 5000 } });
    { const g = await q1(`select rent_cents as t, deposit_cents as d from rentals where user_id = $1`, [A.id]); ok(r.ok && g.t === 4000 && g.d === 4000 && (await REN.rentaVista(A.id, r.numero)).bajo === true, 'bajó: queda lo menor y la pantalla lo dice', [r, g]); }
    A = await cliente('Lola'); { const m = await mientras(TALADRO, `update items set price_cents = $2, deposit_cents = $3 where id = $1::bigint`, [2500, 8000], () => rentar(A, { visto: { total: 4000, deposito: 4000 } }));
      ok(m.espero && cambio(m.r, '$50.00', '$80.00') && nada(await queda(A)), 'el precio cambia mientras el toque espera: se para', m); }

    // ── 5 · Las pantallas, en la app servida ──
    if (process.env.S48_SOLO_MOTOR !== '1') {
      console.log('5 · Las tres pantallas');
      nav = await chromium.launch(); const B = ENT.B, errores = [];
      for (const [tam, ctx] of [['390', { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }], ['escritorio', { viewport: { width: 1360, height: 900 } }]]) {
        const abrir = async (p) => {
          const c = await nav.newContext(ctx), tok = await P.sesion(p.id); await c.addCookies([{ name: 'tl_s', value: tok, url: B }]);
          const g = await c.newPage(); g.on('pageerror', (e) => errores.push(e.message)); return g;
        };
        const visible = async (l, seg = 12) => { for (let i = 0; i < seg * 5; i++) { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); await dormir(200); } return null; };
        const toca = async (g, re) => { const b = await visible(g.getByRole('button', { name: re })); if (!b) throw new Error(`no está ${re} en ${g.url()}: ${(await g.locator('body').innerText()).slice(0, 300)}`); for (let i = 0; i < 40 && await b.isDisabled(); i++) await dormir(200); await b.click(); };
        const avisoCambio = async (g, ...ms) => { const a = await visible(g.getByRole('alert').filter({ hasText: 'El precio cambió' })); const t = a ? await a.innerText() : ''; if (!a || !ms.every((m) => t.includes(m))) { console.log(`  · el aviso dice: ${t.slice(0, 200) || '(no salió)'}`); return false; }
          // La pantalla lo trae con un desplazamiento y vuelve a mirar a los 0.9 s (lib/ver-aviso.ts): se mide cuando para, no en el camino. Tiene que quedarse a la vista.
          const donde = () => a.evaluate((x) => { const q = x.getBoundingClientRect(); return { arriba: Math.round(q.top), abajo: Math.round(q.bottom), alto: innerHeight }; });
          await dormir(1500); const d = await donde(), bien = d.arriba >= 0 && d.abajo <= d.alto; if (!bien) console.log(`  · el aviso quedó fuera: ${JSON.stringify(d)}`); return bien; };
        const dichoBajo = async (g) => { const a = await visible(g.locator('[data-bajo]').filter({ hasText: 'El precio bajó desde que lo viste' })); if (!a) return false; await dormir(500); return a.evaluate((x) => { const q = x.getBoundingClientRect(); return !!document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2)?.closest('[data-bajo]'); }); };
        const carrito = async (g, item) => { await g.goto(`${B}/n/${T}?tab=shop`); await g.evaluate(([k, v]) => localStorage.setItem(k, v), [`tl-apartado-${T}`, JSON.stringify([{ item, qty: 1 }])]); await g.goto(`${B}/n/${T}/apartar`); };
        const chico = tam === '390';

        // Apartar en la caja
        await precio(CAMISA, 2000); let p = await cliente('Mara'), g = await abrir(p); await carrito(g, CAMISA);
        if (chico) await toca(g, /^Continuar$/);
        await (await visible(g.locator('[data-screen-label^="APP-NEG-TIENDA-APARTADO"]').getByText(/^\d{1,2}(:\d\d)? (AM|PM)$/))).click();
        if (chico) await toca(g, /^Continuar$/);
        await precio(CAMISA, 2600); await toca(g, /^Apartar$/);
        ok(await avisoCambio(g, '$26.00') && nada(await queda(p)), `${tam} · apartar: dice que el precio cambió, a la vista, y no guarda nada`);
        ok(!!(await visible(g.getByText(/^\$26(\.00)?$/))) && !(await visible(g.getByText(/^\$20(\.00)?$/), 1)), `${tam} · apartar: la pantalla ya muestra lo nuevo`);
        await g.screenshot({ path: `${CAP}/apartar-${tam}.png` }); await toca(g, /^Apartar$/); await g.waitForURL(/\/apartado\/A-\d+/);
        ok((await op(g.url().split('/apartado/')[1])).tot === 2600, `${tam} · apartar: confirmado otra vez, entra`); await g.context().close();

        // Apartar en plan: el acuerdo nuevo se lee y se acepta otra vez; y si baja, lo dice
        await precio(VESTIDO, 32000); p = await cliente('Nora'); g = await abrir(p); await carrito(g, VESTIDO);
        const acepta = async () => { await (await visible(g.getByRole('checkbox', { name: 'Leí el acuerdo y lo acepto' }))).click(); if (chico) await toca(g, /^Continuar$/); };
        if (chico) await toca(g, /^Continuar$/); await acepta(); await precio(VESTIDO, 40000); await toca(g, /^Aceptar y apartar$/);
        ok(await avisoCambio(g, '$400.00', '$80.00') && nada(await queda(p)), `${tam} · en plan: dice total, abono y cuota nuevos y no retiene`);
        ok(!!(await visible(g.getByText(/Total: \$400/))) && await (await visible(g.getByRole('checkbox', { name: 'Leí el acuerdo y lo acepto' }))).getAttribute('aria-checked') === 'false', `${tam} · en plan: enseña el acuerdo nuevo y hay que aceptarlo otra vez`);
        await g.screenshot({ path: `${CAP}/apartar-plan-${tam}.png` }); await acepta(); await precio(VESTIDO, 32000); await toca(g, /^Aceptar y apartar$/); await g.waitForURL(/\/apartado\/A-\d+/);
        ok(await dichoBajo(g), `${tam} · en plan: bajó, entra y lo dice`); await g.screenshot({ path: `${CAP}/bajo-${tam}.png` }); await g.context().close();

        // El banco verificó y el precio subió: el mismo aviso, la misma clave, y nunca dos retenciones vivas
        for (const enPlan of [false, true]) {
          const item = enPlan ? VESTIDO : CAMISA, antes = enPlan ? 32000 : 2000, despues = enPlan ? 40000 : 2600, vivas = async () => (await db.query(`select a.pi, i.status as s from payment_actions a join sim_intents i on i.id = a.pi where a.user_id = $1 order by a.created_at`, [p.id])).rows;
          await precio(item, antes); p = await con3ds('Quica'); await db.query(`update payment_methods set is_default = (last4 = '3184') where user_id = $1`, [p.id]); g = await abrir(p); await carrito(g, item);
          const banco3 = async () => { await toca(g, 'Confirmar con mi banco'); };
          const manda = enPlan ? /^Aceptar y apartar$/ : /^(Pagar|Enviar|Apartar)/;
          if (chico) await toca(g, /^Continuar$/);
          if (enPlan) await acepta(); else { await (await visible(g.getByRole('radio', { name: /^Ahora, con tarjeta/ }))).click(); await (await visible(g.locator('[data-screen-label^="APP-NEG-TIENDA-APARTADO"]').getByText(/^\d{1,2}(:\d\d)? (AM|PM)$/))).click(); if (chico) await toca(g, /^Continuar$/); }
          await toca(g, manda); if (!(await visible(g.locator('[data-pantalla="PAGO-3DS"]'), 15))) throw new Error('no salió la hoja del banco'); await precio(item, despues); await banco3();
          ok(await avisoCambio(g, ...(enPlan ? ['$400.00', 'cada pago es $80.00'] : ['$26.00'])), `${tam} · ${enPlan ? 'abono' : 'pagado en línea'} con el banco: subió mientras confirmaba, se para y lo dice`);
          ok((await vivas()).every((z) => z.s === 'canceled'), `${tam} · ${enPlan ? 'abono' : 'pagado en línea'} con el banco: lo de antes ya está suelto`, await vivas());
          await g.screenshot({ path: `${CAP}/banco-${enPlan ? 'plan' : 'linea'}-${tam}.png` }); if (enPlan) await acepta(); await toca(g, manda); await banco3(); await g.waitForURL(/\/apartado\/A-\d+/, { timeout: 20000 });
          const V2 = await vivas(); ok(V2.length === 2 && V2.filter((z) => z.s === 'requires_capture').length === 1 && (await op(g.url().split('/apartado/')[1])).tot === despues, `${tam} · ${enPlan ? 'abono' : 'pagado en línea'} con el banco: una sola retención viva, la nueva`, V2); await g.context().close();
        }

        // Pagar una cuota: dos pestañas, y una pantalla con un monto que ya no es
        await precio(VESTIDO, 32000); p = await cliente('Olivia'); const N = await nuevoPlan(p); g = await abrir(p); await g.goto(`${B}/apartado/${N}`); const g2 = await g.context().newPage(); await g2.goto(`${B}/apartado/${N}`);
        await visible(g2.getByRole('button', { name: /^Pagar \$64$/ })); await toca(g, /^Pagar \$64$/); ok(!!(await visible(g.getByText(/Listo: pagaste \$64/))), `${tam} · cuota: se paga`);
        await toca(g2, /^Pagar \$64$/); ok(!!(await visible(g2.getByText(/ya estaba hecho: no se cobró otra vez/))) && await cobrado(N) === 6400, `${tam} · cuota: la otra pestaña dice que ya está pagada y no cobra otra`); await g2.screenshot({ path: `${CAP}/cuota-ya-pagada-${tam}.png` });
        await db.query(`do $$ begin set local session_replication_role = replica; update layaway_payments set amount_cents = 7000 where seq = 2 and plan_id = (select lp.id from layaway_plans lp join operations o on o.id = lp.operation_id where o.number = '${N}'); end $$`);
        await toca(g2, /^Pagar \$64$/); ok(await avisoCambio(g2, '$70.00') && await cobrado(N) === 6400, `${tam} · cuota: el monto no es el que vio, se para y lo dice`);
        ok(!!(await visible(g2.getByRole('button', { name: /^Pagar \$70$/ }))), `${tam} · cuota: el botón ya muestra lo nuevo`); await g2.screenshot({ path: `${CAP}/cuota-${tam}.png` }); await g.context().close();

        // Cancelar el plan: vio que era gratis y la tienda confirmó; la hoja dice el costo de ahora y pregunta otra vez
        p = await cliente('Rita'); const Z = await sinConfirmar(p); g = await abrir(p); await g.goto(`${B}/apartado/${Z}`); await toca(g, /^Cancelar/); await visible(g.getByRole('dialog').getByText(/No se cobra nada/));
        await tengo(Z); await toca(g, /^Sí, cancelar$/); const hoja = g.getByRole('dialog');
        ok(!!(await visible(hoja.getByRole('alert').filter({ hasText: 'Cancelar ahora cuesta $6.40' }))) && vivo(await plano(Z)), `${tam} · cancelar el plan: ahora cuesta, no cancela y lo dice en la misma hoja`);
        ok(!!(await visible(hoja.getByText(/El cargo es \$6\.40/))), `${tam} · cancelar el plan: la hoja ya explica lo que vuelve y el cargo`); await g.screenshot({ path: `${CAP}/cancelar-${tam}.png` });
        await toca(g, /^Sí, cancelar$/); ok(!!(await visible(g.getByText('PLAN CANCELADO'))) && (await plano(Z)).cargo === 640, `${tam} · cancelar el plan: confirmado con el costo nuevo, cancela`); await g.context().close();

        // Rentar
        await precio(TALADRO, 2500); await dep(5000); p = await cliente('Pilar'); g = await abrir(p); await g.goto(`${B}/n/${H}/rentar?a=${TALADRO}`); await visible(g.getByRole('button', { name: /^Apartar · \$25/ }));
        await precio(TALADRO, 3000); await dep(8000); await toca(g, /^Apartar · \$25/);
        ok(await avisoCambio(g, '$30.00', '$80.00') && nada(await queda(p)), `${tam} · rentar: dice la renta y el depósito nuevos y no aparta`); ok(!!(await visible(g.getByRole('button', { name: /^Apartar · \$30/ }))), `${tam} · rentar: la pantalla ya muestra lo nuevo`);
        await g.screenshot({ path: `${CAP}/rentar-${tam}.png` }); await precio(TALADRO, 2000); await toca(g, /^Apartar · \$30/); await g.waitForURL(/\/renta\/T-\d+/);
        ok(await dichoBajo(g), `${tam} · rentar: bajó, entra y lo dice`); await g.context().close();
      }
      ok(!errores.length, 'sin errores en el navegador', errores);
    }
  } finally {
    if (nav) await nav.close();
    await db.query(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'tiendas.pago_recoger'`, [flag.enabled, flag.scope, flag.cities]);
    await P.cerrarSesiones();
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones`);
  if (fallas) process.exit(1);
  console.log('OK s48-tienda'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
