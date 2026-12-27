// 24 dic (Seguridad · S-100) · Un solo número: lo que dice el botón, lo que se retiene y lo que se cobra al final. Lo que se paga en el local sigue en el local, y se puede anotar antes de cerrar.
//   1 · «Algo más» con precio fijo, depósito, diagnóstico y Hogar.   2 · Una retención que no se renovó.   3 · Lo final que baja y la rebaja acordada.   4 · «Ya me pagó en persona».
//   5 · La versión que se vio (HGR-9) y el monto que se vio.   6 · El tope por pieza (HGR-23).   Con las acciones reales del cliente y del panel, y el simulador.
//   7 · En la pantalla, ES e inglés: el cliente lee y toca «Algo más», y el negocio anota lo que ya le pagaron. Capturas (teléfono y computadora) en CAP_DIR.
// Uso: node pruebas/e2e/un-solo-numero.cjs
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), { chromium } = require('playwright');
const B = ENT.B, OUT = (process.env.CAP_DIR || ENT.S + '/cap') + '/'; fs.mkdirSync(OUT, { recursive: true });
const { panelAcciones } = require('../lib/panel-acciones.cjs'), { tarjeta } = require('../lib/negocio-nuevo.cjs');
let checks = 0, fallas = 0;
const ok = (c, m) => { checks++; if (!c) fallas++; console.log(`  ${c ? '✓' : '✗'} ${m}`); return !!c; };
const igual = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a) === JSON.stringify(b) ? m : `${m} → ${JSON.stringify(a)} y se esperaba ${JSON.stringify(b)}`);
(async () => {
  const P = panelAcciones(), { db, q1 } = P, C = P.accion('app/(app)/cita/[num]/acciones'), E = P.accion('app/panel/acciones-estimado'), LE = P.accion('lib/estimados');
  const negocios = []; let br = null;
  try {
    const cli = await P.persona('Ana'), tel = (await q1(`select phone as t from users where id = $1`, [cli])).t.replace('+1', ''), PM = tarjeta(tel, '4242');
    const negocio = async (cat, conTarjeta = true) => {
      const u = await P.persona('Dueña'), n = await P.negocio(cat, u, 'Oficio USN'); negocios.push(n.id);
      await db.query(`update businesses set modules_on = array['citas', 'svc'] where id = $1`, [n.id]);
      if (conTarjeta) {
        await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, '[]'::jsonb, '7788', true)`, [n.id]);
        await db.query(`insert into delivery_settings (business_id, pay_card) values ($1, true) on conflict (business_id) do update set pay_card = true`, [n.id]);
      }
      return { ...n, u, rubro: cat === 'NEG-AUTO' ? 'auto' : 'hogar' };
    };
    const linea = async (x, cents, extra, dec = null) => (await q1(`insert into estimate_lines (estimate_id, operation_id, sort, urgency, title, why, parts, parts_cents, labor_hours, is_extra, decision, decided_at) values ($1::bigint, $2::bigint, 1, 'now', '{"es":"Arreglo","en":"Repair"}', '{"es":"Lo pide la revisión","en":"Found in the check"}', '[]', $3, 0, $4, $5, case when $5::text is null then null else now() end) returning id::text`, [x.e, x.id, cents, extra, dec])).id;
    const version = async (x, v, st, base, credit = 0) => { x.e = (await q1(`insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, credit_cents, answered_at) values ($1::bigint, 'hzl', $2, $3, 9000, 0, 0, $4, $5, case when $3 = 'answered' then now() end) returning id::text`, [x.id, v, st, base, credit])).id; };
    const cita = async (n, k, sub, o = {}) => {
      const x = await q1(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
        values ('C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', $1, $2, $3, 'confirmed', $4, now() - interval '1 hour', 60, $5::jsonb, $6, $6, $7, 'local', now(), now(), gen_random_uuid(), true) returning id::text, number as num`,
        [n.id, cli, n.miembro, o.paso ?? 'work', JSON.stringify({ rubro: n.rubro, k, svc: { es: 'USN', en: 'USN' }, ...(n.rubro === 'auto' ? { veh: { t: '2016 honda CR-V', size: 's' }, w: 'deja' } : { casa: { dir: '112 W Oak St, 18201', tenure: 'dueno' }, win: 1200 }) }), sub, o.dep ?? 0]);
      if (o.dep) await db.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated) values ($1::bigint, $2, $3, 'hzl', 'deposit', 'card', 'pi_sim_usn_' || $1, $4, $4, 0, 'captured', 'visa', '4242', now(), now(), true)`, [x.id, cli, n.id, o.dep]);
      return { ...x, n };
    };
    const extra = async (x, cents) => { if (!x.e) await version(x, 1, 'answered', (await q1(`select subtotal_cents as s from operations where id = $1::bigint`, [x.id])).s); x.X = await linea(x, cents, true); await db.query(`update operations set status_detail = 'xtra' where id = $1::bigint`, [x.id]); };
    const vista = (x) => P.D.tx((c) => LE.estadoEstimado(c, x.id));
    const si = async (x, vio) => { await P.sesion(cli); return C.extraDecidir(x.num, true, x.n.sin ? null : PM, vio); };
    const dinero = async (x) => q1(`select coalesce(sum(p.held_cents) filter (where p.status = 'held'), 0)::int as h, coalesce(sum(p.amount_cents) filter (where p.status in ('captured', 'partially_refunded') and p.kind <> 'deposit'), 0)::int as c from payments p where p.operation_id = $1::bigint`, [x.id]);
    const banco = async (x) => (await q1(`select coalesce(sum(s.captured_cents), 0)::int as n from sim_intents s join payments p on p.stripe_payment_intent = s.id where p.operation_id = $1::bigint and p.kind <> 'deposit'`, [x.id])).n;
    const cerrar = async (x) => { await db.query(`update operations set status_detail = 'ready' where id = $1::bigint`, [x.id]); await P.sesion(cli); const r = await C.citaAccion(x.num, 'recibi'); if (!r.ok) ok(false, `no cerró: ${JSON.stringify(r)}`);
      for (let i = 0; i < 20 && (await dinero(x)).h; i++) await new Promise((s) => setTimeout(s, 150)); };
    const fin = async (x) => { const o = await q1(`select total_cents as t, cita_en_persona(id) as p, cita_por_pagar(id) as f, coalesce(local_paid, '-') as l from operations where id = $1::bigint`, [x.id]); return [o.t, await banco(x), o.p, ['cash', 'card', 'other'].includes(o.l) ? 0 : o.f]; }; // con «cómo le pagaron» ya no falta nada
    // Un caso entero: lo que se anuncia, lo que se retiene, lo que se cobra, y lo que queda en persona.
    const caso = async (m, x, cents, { retiene, total, persona }) => {
      await extra(x, cents); const v = await vista(x); igual([v.mas.retiene, v.mas.sube], [retiene, cents], `${m}: anuncia que retiene ${retiene / 100} de una subida de ${cents / 100}`);
      const r = await si(x, { linea: x.X, retiene }); ok(r.ok, `${m}: «Sí» ${r.ok ? '' : JSON.stringify(r)}`);
      const d = (await vista(x)).dinero; igual([(await dinero(x)).h, d.cierre], [retiene, { tarjeta: retiene, local: persona }], `${m}: retiene eso, y en persona quedan ${persona / 100}`);
      await cerrar(x); igual(await fin(x), [total, retiene, persona, persona], `${m}: al cerrar se cobra lo mismo que se retuvo`);
    };
    const A = await negocio('NEG-AUTO'), H = await negocio('NEG-HOGAR'), S = { ...(await negocio('NEG-AUTO', false)), sin: true };

    console.log('1 · «Algo más»');
    await caso('Auto, precio fijo de $45', await cita(A, 'fijo', 4500), 10600, { retiene: 10600, total: 15100, persona: 4500 });
    await caso('Auto, $45 con $20 de depósito', await cita(A, 'fijo', 4500, { dep: 2000 }), 10600, { retiene: 10600, total: 15100, persona: 2500 });
    await caso('Auto, inspección de $55', await cita(A, 'fijo', 5500), 10600, { retiene: 10600, total: 16100, persona: 5500 });
    await caso('Hogar, precio fijo de $45', await cita(H, 'fijo', 4500), 10600, { retiene: 10600, total: 15100, persona: 4500 });
    await caso('depósito mayor que la cuenta: cubre primero', await cita(H, 'fijo', 4500, { dep: 6000 }), 10600, { retiene: 9100, total: 15100, persona: 0 });
    let x = await cita(S, 'fijo', 4500); await extra(x, 10600); let r = await si(x, { linea: x.X });
    igual([r.ok, await dinero(x), (await vista(x)).dinero.cierre], [true, { h: 0, c: 0 }, { tarjeta: 0, local: 15100 }], 'sin tarjeta en la app: nada se retiene y todo queda en persona');
    x = await cita(A, 'fijo', 4500); for (const c of [10600, 3000]) { await extra(x, c); r = await si(x, { linea: x.X, retiene: c }); ok(r.ok, `dos preguntas seguidas: $${c / 100}`); }
    await cerrar(x); igual(await fin(x), [18100, 13600, 4500, 4500], 'dos «Algo más»: cada uno retiene lo suyo y el servicio sigue en el local');

    console.log('2 · Una retención que no se renovó');
    x = await cita(H, 'pres', 0, { paso: 'est' }); await version(x, 1, 'sent', 0); x.L = [await linea(x, 30000, false)]; await P.sesion(cli);
    r = await C.estimadoDecidir(x.num, x.L, PM, true, { v: 1, retiene: 30000 }); igual([r.ok, (await dinero(x)).h], [true, 30000], 'el estimado de $300, retenido');
    const pg = await q1(`select id::text from payments where operation_id = $1::bigint`, [x.id]);
    await db.query(`insert into hold_renewals (payment_id, kind, operation_id, business_id, city_id, amount_cents, fee_cents, idem_key, old_held_at, status, last_error) select id, 'estimado', operation_id, business_id, city_id, 30000, 0, 'renov-usn-' || id, held_at, 'failed', 'prueba_usn' from payments where id = $1::bigint`, [pg.id]);
    await db.query(`update payments set status = 'released', released_at = now() where id = $1::bigint`, [pg.id]).catch(async () => db.query(`update payments set status = 'released' where id = $1::bigint`, [pg.id]));
    igual((await vista(x)).dinero.cierre, { tarjeta: 0, local: 30000 }, 'lo que ya no está retenido se paga en persona');
    await caso('después de perder la retención', x, 5000, { retiene: 5000, total: 35000, persona: 30000 });

    console.log('3 · Lo final y la rebaja');
    x = await cita(A, 'fijo', 4500); await extra(x, 10600); await si(x, { retiene: 10600 }); await P.sesion(A.u); r = await E.finalAjustar(A.id, x.num, { [x.X]: 8000 }); ok(r.ok, `lo extra baja a $80 ${r.ok ? '' : JSON.stringify(r)}`);
    igual((await vista(x)).dinero.cierre, { tarjeta: 8000, local: 4500 }, 'baja lo de la tarjeta, no lo del local'); await cerrar(x); igual(await fin(x), [12500, 8000, 4500, 4500], 'y así se cobra');
    x = await cita(H, 'pres', 0, { paso: 'est' }); await version(x, 1, 'sent', 0); x.L = [await linea(x, 20000, false), await linea(x, 30000, false)]; await P.sesion(cli); await C.estimadoDecidir(x.num, x.L, PM, true, { v: 1, retiene: 50000 });
    await P.sesion(H.u); r = await E.finalAjustar(H.id, x.num, { [x.L[0]]: 15000 }); ok(r.ok, 'baja una sola línea de dos (HGR-43)'); igual((await vista(x)).dinero.final, 45000, 'y la otra se queda como estaba');

    console.log('4 · «Ya me pagó en persona»');
    const marca = async (x, como = 'cash') => P.accion('lib/cita-cierre').citaPagoLocal(x.n.id, x.num, como, x.n.u);
    const recibo = async (x) => { const z = (await vista(x)).dinero.recibo; return [z.pagado, z.persona, z.porPagar]; };
    const anota = async (x, como, vio) => { await P.sesion(x.n.u); return E.mostradorAnotar(x.n.id, x.num, como, vio); };
    x = await cita(A, 'fijo', 4500); r = await anota(x, 'cash', 4400); ok(!r.ok && /cambió: ahora son \$45/.test(r.mensaje.es), 'con otro monto del que hay, no anota y dice el de ahora');
    r = await anota(x, 'cash', 4500); ok(r.ok, `antes de cerrar: pagó $45 en efectivo ${r.ok ? '' : JSON.stringify(r)}`); igual((await vista(x)).dinero.cierre, { tarjeta: 0, local: 0 }, 'ya no falta nada');
    ok(!(await anota(x, 'cash', 4500)).ok, 'dos toques no lo anotan dos veces');
    await extra(x, 10600); igual((await vista(x)).mas.retiene, 10600, '«Algo más» retiene solo lo nuevo'); await si(x, { retiene: 10600 });
    await cerrar(x); igual(await fin(x), [15100, 10600, 4500, 0], 'al cerrar: $106 a la tarjeta, $45 ya pagados, no falta nada');
    igual((await recibo(x)), [15100, 4500, 0], 'el recibo: pagó $151, $45 en persona, nada pendiente'); igual((await marca(x)).ok, false, 'y ya no se pregunta cómo pagó');
    // La tarjeta no dejó cobrar después de cerrar: eso no pasa por pagado en persona.
    await db.query(`update payments set status = 'released' where operation_id = $1::bigint and kind = 'extra'`, [x.id]); igual([(await fin(x)).slice(2), (await recibo(x))], [[15100, 10600], [4500, 4500, 10600]], 'si la retención muere, faltan $106: el negocio solo anotó $45');
    ok((await marca(x)).ok, 'y entonces sí se dice cómo los pagó');
    x = await cita(A, 'fijo', 4500); await anota(x, 'cash', 4500); await cerrar(x); igual([await fin(x), await recibo(x), (await marca(x)).ok], [[4500, 0, 4500, 0], [4500, 4500, 0], false], 'sin estimado, igual: pagó $45, no falta nada y no se pregunta otra vez');
    igual((await marca(x, 'unpaid')).ok, false, 'ni se puede anotar «todavía no me pagó»');
    x = await cita(H, 'fijo', 4500, { paso: 'in' }); await anota(x, 'cash', 4500); await db.query(`update operations set status = 'confirmed' where id = $1::bigint`, [x.id]); await P.sesion(H.u);
    r = await P.accion('lib/citas-negocio').cancelarCitaNegocio(H.id, x.num, 'No tengo la pieza', H.u, true).catch((e) => ({ ok: null, e: String(e.message) })); ok(r.ok === false && /ya te pagó \$45 en persona/.test(r.msg?.es ?? ''), `con algo anotado, el negocio no cancela sin quitarlo (${r.msg?.es ?? JSON.stringify(r)})`);
    x = await cita(A, 'fijo', 4500); await anota(x, 'card', 4500); r = await anota(x, null, 4500); ok(r.ok, 'lo quita'); igual((await vista(x)).dinero.cierre, { tarjeta: 0, local: 4500 }, 'y vuelve a faltar');
    igual((await db.query(`select kind from operation_events where operation_id = $1::bigint and kind like 'counter%' order by id`, [x.id])).rows.map((z) => z.kind), ['counter_paid', 'counter_undone'], 'las dos cosas quedan en la historia');
    x = await cita(A, 'diag', 8900, { paso: 'in' }); await anota(x, 'cash', 8900); await version(x, 1, 'sent', 8900, 8900); x.L = [await linea(x, 20000, false)]; await db.query(`update operations set status_detail = 'est' where id = $1::bigint`, [x.id]);
    await P.sesion(cli); r = await C.estimadoDecidir(x.num, x.L, PM, true, { v: 1, retiene: 11100 }); igual([r.ok, (await dinero(x)).h], [true, 11100], 'pagó el diagnóstico y aprueba $200: se retienen $111');
    await cerrar(x); igual(await fin(x), [20000, 11100, 8900, 0], 'y se cobran $111');
    const O = await negocio('NEG-AUTO'); await P.sesion(O.u); x = await cita(A, 'fijo', 4500); ok(!(await E.mostradorAnotar(O.id, x.num, 'cash', 4500)).ok && !(await E.mostradorAnotar(A.id, x.num, 'cash', 4500)).ok, 'otro negocio no puede anotarlo');
    igual((await q1(`select counter_cents as n from operations where id = $1::bigint`, [x.id])).n, 0, 'y no queda nada');

    console.log('5 · Lo que se vio');
    x = await cita(H, 'visita', 8900, { paso: 'est' }); await version(x, 1, 'superseded', 8900, 8900); await version(x, 2, 'sent', 8900, 8900); x.L = [await linea(x, 20000, false)]; await P.sesion(cli);
    for (const [m, v] of [['«Solo la visita» sobre la versión 1', { v: 1 }], ['sin decir la versión (pantalla vieja)', undefined]]) { r = await C.estimadoDecidir(x.num, [], PM, true, v); ok(!r.ok && r.cambio === true, `${m}: no se responde la 2 sin verla`); }
    igual((await q1(`select (select status from estimates where id = $2::bigint) as e, (select count(*)::int from estimate_lines where operation_id = $1::bigint and decision is not null) as n`, [x.id, x.e])), { e: 'sent', n: 0 }, 'y no quedó nada guardado');
    r = await C.estimadoDecidir(x.num, x.L, PM, true, { v: 2, retiene: 19900 }); ok(!r.ok && r.cambio === true && !(await dinero(x)).h, 'el botón decía otro monto: no se retiene');
    r = await C.estimadoDecidir(x.num, [], PM, true, { v: 2, retiene: 8900 }); igual([r.ok, (await dinero(x)).h], [true, 8900], 'con la 2 delante, sí');
    x = await cita(A, 'fijo', 4500); await extra(x, 10600);
    for (const v of [{ retiene: 15100 }, { linea: '1', retiene: 10600 }]) { r = await si(x, v); ok(!r.ok && r.cambio === true && !(await dinero(x)).h, `«Algo más» con ${JSON.stringify(v)}: no se retiene`); }
    igual((await q1(`select decision as d from estimate_lines where id = $1::bigint`, [x.X])).d, null, 'y la pregunta sigue abierta');

    console.log('6 · El tope por pieza');
    x = await cita(H, 'pres', 0, { paso: 'in' }); await P.sesion(H.u);
    r = await E.estimadoMandar(H.id, x.num, [{ urg: 'soon', t: 'Techo', why: 'Lo pide la revisión', piezas: [{ n: 'Tejas', cents: 2000001 }], horas: 0, foto: null }]); ok(!r.ok && /«Tejas».*hasta \$20,000/.test(r.mensaje.es) && /up to \$20,000/.test(r.mensaje.en), `dice el tope («${r.mensaje?.es}»)`);

    console.log('7 · En la pantalla');
    br = await chromium.launch(); const err = [];
    const nav = async (uid, lang, pc) => { const t = await P.sesion(uid), cx = await br.newContext(pc ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 } : { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await cx.addCookies([{ name: 'tl_s', value: t, url: B }, { name: 'tl_lang', value: lang, url: B }]); const p = await cx.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
    const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' '), visto = (l) => l.filter({ visible: true }).first();
    const foto = async (p, l, f) => { await l.evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.screenshot({ path: OUT + f }); };
    const espera = async (f) => { for (let i = 0; i < 60; i++) { if (await f()) return true; await new Promise((s) => setTimeout(s, 250)); } return false; };
    x = await cita(A, 'fijo', 4500); await extra(x, 10600);
    for (const [lang, pc, re, boton] of [['en', false, /\$106 is held/, 'Yes, do it · +$106'], ['es', true, /Se retienen \$106/, 'Sí, hazlo · +$106'], ['es', false, /Se retienen \$106/, 'Sí, hazlo · +$106']]) {
      const c = await nav(cli, lang, pc); await c.goto(B + `/cita/${x.num}`); const b = visto(c.getByRole('button', { name: boton, exact: true })); await b.waitFor({ timeout: 20000 }).catch(() => undefined);
      const t = await texto(c); ok(re.test(t) && await b.count() === 1 && !/\$151(?![^.]*total)/.test(boton), `${lang}${pc ? ' en computadora' : ''}: el botón dice $106 (${/.{0,60}(Se retienen|is held).{0,120}/.exec(t)?.[0] ?? t.slice(0, 200)})`);
      await foto(c, b, `un-numero-${lang}${pc ? '-pc' : ''}.png`);
      if (lang === 'es' && !pc) { await b.click(); ok(await espera(async () => (await dinero(x)).h === 10600), 'al tocarlo se retienen $106'); }
    }
    for (const pc of [true, false]) {
      const h = await nav(A.u, 'es', pc); await h.goto(B + `/panel/${A.id}/hoy?det=cita:${x.num}`); const b = visto(h.getByRole('button', { name: 'Ya me pagó en persona' })); await b.waitFor({ timeout: 20000 });
      await b.click(); await visto(h.getByRole('button', { name: 'Efectivo', exact: true })).click(); const g = visto(h.getByRole('button', { name: 'Anotar que me pagó $45' })); await g.waitFor({ timeout: 10000 }); await foto(h, g, `un-numero-panel${pc ? '-pc' : ''}.png`);
      if (!pc) { await g.click(); ok(await espera(async () => (await vista(x)).dinero.mostrador === 4500), 'el negocio anota los $45 en efectivo'); await visto(h.getByRole('button', { name: 'Quitar los $45 en persona' })).waitFor({ timeout: 10000 }); ok(true, 'y puede quitarlo'); }
    }
    { const c = await nav(cli, 'es', false); await c.goto(B + `/cita/${x.num}`); await c.waitForLoadState('networkidle').catch(() => undefined); const l = visto(c.getByText(/Pagaste en persona|en persona/i)); await l.waitFor({ timeout: 20000 }); await foto(c, l, 'un-numero-pagado.png'); const t = await texto(c); ok(/\$45/.test(t) && !/por pagar \$45/i.test(t), 'el cliente lo ve en su cita'); }
    // Se canceló con los $45 anotados: el cliente y el negocio leen que se devuelven en persona.
    await db.query(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), cancel_reason = 'negocio' where id = $1::bigint`, [x.id]);
    { const c = await nav(cli, 'es', false); await c.goto(B + `/cita/${x.num}`); const l = visto(c.getByText(/le pagaste \$45 en persona: si el trabajo no se hizo, te los devuelve en persona/)); await l.waitFor({ timeout: 20000 }); await foto(c, l, 'un-numero-cancelada.png');
      const h = await nav(A.u, 'es', false); await h.goto(B + `/panel/${A.id}/hoy?det=cita:${x.num}`); await visto(h.getByText(/ya te pagó \$45 en persona\. Si no se hizo el trabajo, devuélveselo/)).waitFor({ timeout: 20000 }); ok(true, 'cancelada con dinero anotado: lo leen los dos'); }
    ok(!err.length, `sin errores en la pantalla ${err.slice(0, 2).join(' | ')}`);
  } catch (e) { fallas++; console.log('✗', String(e.stack ?? e).slice(0, 900)); }
  finally { await br?.close().catch(() => undefined); await P.cerrarSesiones().catch(() => undefined); await db.query(`update businesses set status = 'closed' where id = any($1::text[])`, [negocios]).catch(() => undefined); }
  console.log(`\nun-solo-numero: ${checks} comprobaciones, ${fallas} fallas`); process.exit(fallas ? 1 : 0);
})();
