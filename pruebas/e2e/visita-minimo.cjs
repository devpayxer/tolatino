// 23 dic (decisión IP y D-2/D-4 de Hogar y Auto; dinero) · Se paga lo mayor entre la visita (o el diagnóstico) y lo aprobado, y lo ya aprobado se queda como se aprobó.
// Con las acciones reales del cliente y del panel, sin servidor (1 a 6), y con la app servida (7 a 9): lo que dice la pantalla es lo que se cobra.
//   1. La cuenta de la app y la de la base dan lo mismo en 600 casos, y con la regla de antes la base da lo mismo que la 0587 en todas las citas que hay.
//   2. Cada caso, Hogar y Auto: menos, igual o más que la visita, nada, varias líneas, extras de la reserva, varias visitas, visita de $0, tarifa mínima, urgencia, depósito menor y mayor, impuesto.
//   3. Qué regla lleva: mandado antes y aprobado después, la de hoy; aprobado antes, la de antes, con su extra y con lo final; una pantalla vieja que no la dijo no guarda nada.
//   4. «Algo más» con la regla de hoy.   5. «Lo final» por debajo de la visita: el evento y el aviso dicen el total.   6. Al cerrar: el total guardado, el evento, la reseña y el recibo de una disputa.
//   7. Hogar con tarjeta: dicho antes de aprobar, retenido, rebajado y cobrado.   8. Solo la visita, ES e inglés, Auto y Hogar.   9. El TOTAL del panel y la nota de «Llegué».
//  10. «Gratis si lo arreglan» (la visita con esa opción y el diagnóstico en $0 con su «si no»): reservado de verdad, con algo aprobado no se paga la visita y sin nada aprobado se paga lo dicho;
//      la cita guarda la opción de cuando se reservó; la página, la reserva, el estimado y el panel dicen lo mismo.   11. La analítica cuenta lo mínimo en lo aprobado y en lo cobrado.
// Capturas (teléfono) en CAP_DIR.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { tarjeta } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = (process.env.CAP_DIR || ENT.S + '/cap') + '/'; fs.mkdirSync(OUT, { recursive: true });
let checks = 0, fallas = 0;
const ok = (c, m) => { checks++; if (!c) fallas++; console.log(`  ${c ? '✓' : '✗'} ${m}`); return !!c; };
const igual = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a) === JSON.stringify(b) ? m : `${m} → ${JSON.stringify(a)} y se esperaba ${JSON.stringify(b)}`);
const usd = (c) => '$' + (c / 100).toFixed(2).replace(/\.00$/, '');
(async () => {
  const P = panelAcciones(), { db, q1 } = P, E = P.accion('app/panel/acciones-estimado'), C = P.accion('app/(app)/cita/[num]/acciones'), LE = P.accion('lib/estimados'), CU = cargar('apps/web/lib/cuenta-cita.ts');
  const citas = [], negocios = []; let br = null;
  const negocio = async (cat) => { const u = await P.persona('Dueña'), n = await P.negocio(cat, u, 'Oficio VM'); negocios.push(n.id); return { ...n, u }; };
  /* Una cita con su estimado mandado (línea = pieza sola: centavos, o [centavos, impuesto en puntos básicos del estimado]). */
  async function cita(n, cli, rubro, o = {}) {
    const k = o.k ?? (rubro === 'auto' ? 'diag' : 'visita'), sub = o.sub ?? 8900, base = o.base ?? sub, credit = o.credit ?? (['diag', 'visita'].includes(k) ? sub : 0);
    const x = await q1(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
      values ('C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', $1, $2, $3, 'confirmed', $4, now() + make_interval(mins => $8::int), 60, $5::jsonb, $6, $6, $7, 'local', now(), now(), gen_random_uuid(), true) returning id::text, number as num`,
      [n.id, cli, n.miembro, o.paso ?? 'est', JSON.stringify({ rubro, k, svc: { es: 'Servicio VM', en: 'Service VM' }, ...(o.svcId ? { svcId: o.svcId } : {}), ...(o.siNo != null ? { siNo: o.siNo } : {}), ...(rubro === 'auto' ? { veh: { t: '2016 honda CR-V', size: 's' }, w: 'deja' } : { casa: { dir: '112 W Oak St, 18201', tenure: 'dueno' }, win: 1200 }) }), sub, o.dep ?? 0, o.mins ?? -60]);
    citas.push(x.id); x.L = [];
    if (o.dep) await q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
      values ($1::bigint, $2, $3, 'hzl', 'deposit', 'card', 'pi_sim_vm_' || $1, $4, $4, 0, 'captured', 'visa', '4242', now(), now(), true) returning id`, [x.id, cli, n.id, o.dep]);
    if (o.lineas) {
      const e = (await q1(`insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, credit_cents) values ($1::bigint, 'hzl', 1, 'sent', 9000, $2, 0, $3, $4) returning id::text`, [x.id, o.imp ?? 0, base, credit])).id;
      x.e = e; for (const [i, c] of o.lineas.entries()) x.L.push(await linea(x, i, c, false));
    }
    return x;
  }
  const linea = async (x, i, cents, extra, dec = null) => (await q1(`insert into estimate_lines (estimate_id, operation_id, sort, urgency, title, why, parts, parts_cents, labor_hours, is_extra, decision, decided_at) values ($1::bigint, $2::bigint, $3, 'now', $4::jsonb, '{"es":"Lo pide la revisión","en":"Found in the check"}', '[]', $5, $6, $7, $8, case when $8::text is null then null else now() end) returning id::text`,
    [x.e, x.id, i, JSON.stringify({ es: `Arreglo ${i + 1}`, en: `Repair ${i + 1}` }), Array.isArray(cents) ? cents[0] : cents, Array.isArray(cents) ? cents[1] : 0, extra, dec])).id;
  const comoAntes = (x, si) => db.query(`with l as (update estimate_lines set decision = case when id = any($2::bigint[]) then 'ok' else 'no' end, decided_at = now() where estimate_id = $1::bigint and not is_extra), e as (update estimates set status = 'answered', answered_at = now() where id = $1::bigint)
    update operations set status_detail = 'work' where id = $3::bigint`, [x.e, si, x.id]); // lo que escribía la app anterior: sin la marca
  const total = async (x) => q1(`select total, tax from cita_total_final($1::bigint)`, [x.id]);
  const vista = (x) => P.D.tx((c) => LE.estadoEstimado(c, x.id));
  const cobra = async (x, esp, m) => { const t = await total(x), d = (await vista(x)).dinero; return igual([t.total, d.final], [esp, esp], `${m}: ${usd(esp)}, igual en la base y en la app`); };
  const cuentaBase = (lista) => db.query(`select cita_descuento((z->>0)::int, (z->>1)::bigint, (z->>2)::boolean, (z->>3)::boolean) as d from jsonb_array_elements($1::jsonb) with ordinality as t(z, i) order by i`, [JSON.stringify(lista)]);
  try {
    const cli = await P.persona('Ana'), beth = await P.persona('Beth'); await db.query(`update users set lang = 'en' where id = $1`, [beth]);

    console.log('1 · Las dos cuentas');
    const M = [0, 1, 8899, 8900, 8901, 17800], N = [0, 1, 3180, 5000, 8899, 8900, 8901, 10600, 250000], T = [];
    for (const v of M) for (const l of N) for (const a of [true, false]) for (const m of [true, false]) T.push([v, l, a, m]);
    for (let i = T.length; i < 600; i++) T.push([(i * 7919) % 40000, (i * 104729) % 90000, i % 3 > 0, i % 2 > 0]);
    igual((await cuentaBase(T)).rows.map((r) => r.d), T.map((z) => CU.descuentoVisita(...z)), `${T.length} casos: cita_descuento y descuentoVisita dan lo mismo`);
    ok(T.every(([v, l, a, m]) => !a || !m || CU.totalCita({ base: v, credit: v, lineas: l, aprobo: a, minimo: m }) === Math.max(v, l)), 'con la regla de hoy, el total es siempre lo mayor de los dos');
    // La función de la 0587, tal cual, en un esquema de la sesión: ninguna cita aprobada con la regla de antes cambia ni un centavo.
    const vieja = /create or replace function cita_total_final[\s\S]*?\n\$\$;/.exec(fs.readFileSync(path.join(ENT.RAIZ, 'packages/db/migrations/0587_deposito_que_sobra.sql'), 'utf8'))[0].replace('function cita_total_final', 'function pg_temp.total_0587');
    const vm = []; for (const rubro of ['hogar', 'auto']) { const n = await negocio(rubro === 'auto' ? 'NEG-AUTO' : 'NEG-HOGAR'); for (const l of [[3180], [8900], [10600, 5000], [0]]) { const x = await cita(n, cli, rubro, { lineas: l }); await comoAntes(x, x.L.slice(0, 1)); vm.push(x); } }
    const c0 = await db.connect(); let cmp;
    try { await c0.query('begin'); await c0.query(vieja); cmp = (await c0.query(`select count(*)::int as n, count(*) filter (where exists (select 1 from estimates e where e.operation_id = o.id and e.status = 'answered'))::int as con,
        count(*) filter (where a.total is distinct from b.total or a.tax is distinct from b.tax)::int as mal
      from operations o cross join lateral cita_total_final(o.id) a cross join lateral pg_temp.total_0587(o.id) b where o.kind = 'appointment' and not exists (select 1 from estimates e where e.operation_id = o.id and e.visit_min)`)).rows[0]; } finally { await c0.query('rollback'); c0.release(); }
    ok(cmp.con >= 8 && cmp.mal === 0, `las ${cmp.n} citas sin la marca (${cmp.con} con estimado contestado) dan lo mismo que antes, total e impuesto (${cmp.mal} distintas)`);
    igual([(await total(vm[0])).total, (await vista(vm[0])).dinero.final, (await vista(vm[0])).dinero.apTotal], [3180, 3180, 3180], 'aprobado antes: visita de $89 y arreglo de $31.80 sigue en $31.80');

    for (const [cat, rubro] of [['NEG-HOGAR', 'hogar'], ['NEG-AUTO', 'auto']]) {
      const n = await negocio(cat);
      const aprobar = async (x, ids, vio = true) => { await P.sesion(cli); return C.estimadoDecidir(x.num, ids, null, vio); };
      const caso = async (m, o, cuales, esp, mas = {}) => {
        const x = await cita(n, cli, rubro, o), r = await aprobar(x, cuales(x.L)); if (!r.ok) { ok(false, `${m}: ${JSON.stringify(r)}`); return x; }
        await cobra(x, esp, m); const d = (await vista(x)).dinero;
        igual([d.objetivo, d.cierre.local, d.vuelve], [Math.max(0, esp - (o.dep ?? 0)), Math.max(0, esp - (o.dep ?? 0)), Math.max(0, (o.dep ?? 0) - esp)], `${m}: lo que falta y lo que vuelve`);
        if (mas.tax != null) igual((await total(x)).tax, mas.tax, `${m}: el impuesto es el de la línea`);
        return x;
      };
      console.log(`${rubro} · 2 · Cada caso`);
      const todas = (L) => L, una = (L) => L.slice(0, 1), nada = () => [];
      const x0 = await caso('menos que la visita', { lineas: [3180] }, todas, 8900);
      igual((await q1(`select visit_min as m from estimates where id = $1::bigint`, [x0.e])).m, true, 'queda anotado con qué regla se aprobó');
      await caso('lo mismo que la visita', { lineas: [8900] }, todas, 8900);
      await caso('un centavo más', { lineas: [8901] }, todas, 8901);
      await caso('más que la visita', { lineas: [10600] }, todas, 10600);
      await caso('una de dos', { lineas: [3000, 10000] }, una, 8900);
      await caso('las dos', { lineas: [3000, 10000] }, todas, 13000);
      await caso('nada', { lineas: [3180] }, nada, 8900);
      await caso('con $20 de extras de la reserva, menos', { sub: 10900, credit: 8900, lineas: [3180] }, todas, 10900);
      await caso('con $20 de extras de la reserva, más', { sub: 10900, credit: 8900, lineas: [10600] }, todas, 12600);
      await caso('dos visitas', { sub: 17800, lineas: [10600] }, todas, 17800);
      await caso('visita o diagnóstico de $0', { sub: 0, lineas: [3180] }, todas, 3180);
      await caso('tarifa mínima o se cotiza (lo reemplaza el estimado)', { k: rubro === 'auto' ? 'cotiza' : 'hora', sub: 12000, base: 0, lineas: [3180] }, todas, 3180);
      await caso('depósito menor', { dep: 2000, lineas: [3180] }, todas, 8900);
      await caso('depósito mayor', { dep: 10000, lineas: [3180] }, todas, 8900);
      await caso('impuesto, menos que la visita', { imp: 600, lineas: [3000] }, todas, 8900, { tax: 180 });
      await caso('impuesto, más que la visita', { imp: 600, lineas: [9999] }, todas, 10599, { tax: 600 });
      if (rubro === 'hogar') { const u = await cita(n, cli, 'hogar', { k: 'emer', sub: 22250, paso: 'work' }); await cobra(u, 22250, 'la salida de urgencia'); u.e = (await q1(`insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, credit_cents, answered_at) values ($1::bigint, 'hzl', 1, 'answered', 9000, 0, 0, 22250, 0, now()) returning id::text`, [u.id])).id; await linea(u, 0, 3180, true, 'ok'); await cobra(u, 25430, 'la salida de urgencia con «algo más»'); }

      console.log(`${rubro} · 3 · Qué regla lleva`);
      const v = await cita(n, cli, rubro, { lineas: [3180] }); // mandado: la marca nace en la de antes
      igual((await q1(`select visit_min as m from estimates where id = $1::bigint`, [v.e])).m, false, 'mandado y sin contestar: todavía sin marca');
      igual((await vista(v)).estimado.minimo, true, 'y la pantalla enseña la de hoy');
      const r1 = await aprobar(v, v.L, false);
      ok(r1.ok === false && /^Cambió cómo se descuenta (la visita|el diagnóstico)\./.test(r1.msg?.es ?? '') && /credited changed/.test(r1.msg?.en ?? ''), `una pantalla que no dijo la regla no aprueba («${r1.msg?.es}»)`);
      igual(await q1(`select o.status_detail as d, (select count(*)::int from estimate_lines l where l.operation_id = o.id and l.decision is not null) as n, (select status from estimates e where e.id = $2::bigint) as e from operations o where o.id = $1::bigint`, [v.id, v.e]), { d: 'est', n: 0, e: 'sent' }, 'y no quedó nada guardado');
      ok((await aprobar(v, v.L)).ok, 'con la pantalla al día, sí'); await cobra(v, 8900, 'mandado antes y aprobado después');
      const v2 = await cita(n, cli, rubro, { lineas: [10600] }); ok((await aprobar(v2, v2.L, false)).ok, 'si el total no cambia, la pantalla vieja aprueba igual'); await cobra(v2, 10600, 'y paga lo mismo');
      const a = await cita(n, cli, rubro, { lineas: [3180] }); await comoAntes(a, a.L); await cobra(a, 3180, 'aprobado antes');
      await linea(a, 9, 5000, true); await db.query(`update operations set status_detail = 'xtra' where id = $1::bigint`, [a.id]); await P.sesion(cli);
      ok((await C.extraDecidir(a.num, true, null)).ok, 'aprobado antes y «algo más» después'); await cobra(a, 8180, 'la cuenta entera sigue con la de antes');
      await P.sesion(n.u); ok((await E.finalAjustar(n.id, a.num, { [a.L[0]]: 1000 })).ok, 'y lo final'); await cobra(a, 6000, 'también');
      igual((await q1(`select visit_min as m from estimates where id = $1::bigint`, [a.e])).m, false, 'sin marca hasta el final');

      console.log(`${rubro} · 4 y 5 · «Algo más» y lo final`);
      const g = await cita(n, cli, rubro, { lineas: [3180] }); await aprobar(g, g.L);
      for (const [cents, esp, m] of [[5000, 8900, 'la visita todavía lo cubre'], [10000, 18180, 'ya pasa de la visita']]) { await linea(g, 9, cents, true); await db.query(`update operations set status_detail = 'xtra' where id = $1::bigint`, [g.id]); await P.sesion(cli); ok((await C.extraDecidir(g.num, true, null)).ok, `sí a ${usd(cents)}`); await cobra(g, esp, m); }
      const f = await cita(n, cli, rubro, { lineas: [10600] }); await aprobar(f, f.L); await P.sesion(n.u);
      ok((await E.finalAjustar(n.id, f.num, { [f.L[0]]: 5000 })).ok, 'baja a $50'); await cobra(f, 8900, 'lo final por debajo de la visita');
      const d5 = (await vista(f)).dinero; igual([d5.apTotal, d5.apCredito, d5.credito], [10600, 8900, 5000], 'se descuenta lo que toca en lo aprobado y en lo final');
      ok((await E.finalAjustar(n.id, f.num, { [f.L[0]]: 3000 })).ok, 'y a $30'); await cobra(f, 8900, 'sigue en la visita');
      igual((await db.query(`select note->>'es' as t from operation_events where operation_id = $1::bigint and kind = 'final_adjusted' order by id`, [f.id])).rows.map((z) => z.t), ['Lo final bajó $56 · el total queda en $89', 'Lo final bajó $20 · el total queda en $89'], 'los eventos dicen en cuánto queda');
      const av = (await db.query(`select body from notifications where tpl = 'est_baja' and ref_id = $1 order by id`, [f.num])).rows;
      ok(av.length === 1 && /de \$106 a \$89\./.test(av[0].body), 'un solo aviso, el que baja el total');

      console.log(`${rubro} · 6 · Al cerrar`);
      const z = await cita(n, cli, rubro, { lineas: [3180], dep: 2000 }); await aprobar(z, z.L); await db.query(`update operations set status_detail = 'ready' where id = $1::bigint`, [z.id]); await P.sesion(cli);
      const rz = await C.citaAccion(z.num, 'recibi'); ok(rz.ok, `el cliente la cierra ${rz.ok ? '' : JSON.stringify(rz)}`);
      igual(await q1(`select total_cents as t, status as s, cita_en_persona(id) as p from operations where id = $1::bigint`, [z.id]), { t: 8900, s: 'done', p: 6900 }, 'guarda $89 y quedan $69 en persona');
      ok(new RegExp(rubro === 'hogar' ? 'Lo final: \\$89 · se paga al negocio, en persona' : 'Lo final: \\$89 · se paga en el local').test((await q1(`select note->>'es' as t from operation_events where operation_id = $1::bigint and kind = 'settled'`, [z.id])).t), 'el evento dice dónde se paga');
      igual(await P.D.tx((c) => c.query(`select total_cents as t from operations where id = $1::bigint`, [z.id])).then((q) => q.rows[0].t), 8900, 'y no se mueve después');
      const hr = JSON.stringify(await P.accion('lib/resenas').paraEscribir(n.id, cli, z.num)); ok(/"ok":8900,"cob":8900/.test(hr), `la reseña dice lo que pagó, no $31.80 (${/"ok":\d+,"cob":\d+/.exec(hr)?.[0]})`);
      const di = (await q1(`insert into disputes (stripe_dispute_id, operation_id, city_id, amount_cents, reason, status, simulated) values ('dp_sim_vm_' || $1, $1::bigint, 'hzl', 2000, 'general', 'needs_response', true) returning id::text`, [z.id])).id; let rec = null;
      await cargarApp('apps/web/lib/disputas.ts', { 'apps/web/lib/pdf-simple.ts': { pdfTexto: (_t, l) => { rec ??= l; return Buffer.from(l.join('\n')); } } }).archivosEvidencia(di); await db.query(`update disputes set status = 'won' where id = $1::bigint`, [di]);
      ok(rec.some((l) => /Se descuenta la visita o el diagnóstico .*-\$31\.80$/.test(l)) && rec.some((l) => /^Subtotal.*\$89$/.test(l)) && !/Adjustment/.test(rec.join(' ')), 'el recibo de una disputa descuenta $31.80 y suma $89, sin ajuste');
    }

    console.log('7 · Hogar con tarjeta, en la pantalla');
    br = await chromium.launch();
    const err = [], nav = async (uid, lang = 'es') => { const t = await P.sesion(uid), cx = await br.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await cx.addCookies([{ name: 'tl_s', value: t, url: B }, { name: 'tl_lang', value: lang, url: B }]); const p = await cx.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
    const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' '), visto = (l) => l.filter({ visible: true }).first();
    const ver = async (p, x, re) => { await p.goto(B + `/cita/${x.num}`); await visto(p.getByText(re)).waitFor({ timeout: 20000 }); return texto(p); };
    const espera = async (f, v) => { for (let i = 0; i < 60; i++) { if ((await f()) === v) return true; await new Promise((s) => setTimeout(s, 250)); } return false; };
    const paso = (x) => async () => (await q1(`select status || '|' || coalesce(status_detail, '') as d from operations where id = $1::bigint`, [x.id])).d;
    const H = await negocio('NEG-HOGAR'), A = await negocio('NEG-AUTO');
    await db.query(`update businesses set modules_on = array['citas', 'svc'] where id = any($1::text[])`, [[H.id, A.id]]);
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, '[]'::jsonb, '7788', true)`, [H.id]);
    await db.query(`insert into delivery_settings (business_id, pay_card) values ($1, true) on conflict (business_id) do update set pay_card = true`, [H.id]);
    tarjeta((await q1(`select phone as t from users where id = $1`, [cli])).t.replace('+1', ''));
    const c = await nav(cli), h = await nav(H.u);
    const x = await cita(H, cli, 'hogar', { lineas: [[1000, 0.5]] }); // $10 + media hora × $90 = $55
    let t = await ver(c, x, 'SE RETIENE AL APROBAR');
    ok(/Todavía no se ha retenido nada\. Al aprobar se retiene en tu tarjeta solo lo que falte\./.test(t) && !/al negocio, en persona/.test(t), 'con tarjeta no dice que se paga en persona');
    ok(/Lo mínimo es la visita de \$89\. Si lo que apruebas cuesta menos, pagas \$89 con el arreglo incluido; si cuesta más, la visita se descuenta entera\./.test(t), 'lo dice antes de aprobar');
    ok(/Trabajos aprobados \$55 Visita \$89 La visita se descuenta −\$55 SE RETIENE AL APROBAR \$89/.test(t) && /Aprobar 1 trabajo · \$89/.test(t) && /0\.5 h × \$90 = \$45/.test(t), 'las líneas suman lo que se retiene, y el botón dice lo mismo');
    await visto(c.locator('[data-screen-label="Cita · mínimo la visita"]')).evaluate((e) => e.scrollIntoView({ block: 'center' })); await c.screenshot({ path: OUT + 'visita-minimo-antes.png' });
    await visto(c.getByRole('button', { name: /Aprobar 1 trabajo/ })).click(); ok(await espera(paso(x), 'confirmed|work'), 'aprobó');
    const ret = async () => (await q1(`select coalesce(sum(held_cents) filter (where status = 'held'), 0)::int as h, coalesce(sum(amount_cents) filter (where status = 'captured'), 0)::int as c from payments where operation_id = $1::bigint`, [x.id]));
    igual(await ret(), { h: 8900, c: 0 }, 'se retuvieron los $89 que decía');
    for (const [cents, re, boton, h1] of [[1000, /ya cubre \$10 de esto: tu total sigue en \$89\./, 'Sí, hazlo · tu total sigue en $89', 8900], [10000, /ya cubre \$24 de esto: tu total pasa de \$89 a \$165\./, 'Sí, hazlo · +$76', 16500]]) {
      await linea(x, 9, cents, true); await db.query(`update operations set status_detail = 'xtra' where id = $1::bigint`, [x.id]); t = await ver(c, x, 'ALGO MÁS · TU OK'); ok(re.test(t), `«algo más» de ${usd(cents)}: dice lo que de verdad sube`);
      await visto(c.getByRole('button', { name: boton, exact: true })).click(); ok(await espera(paso(x), 'confirmed|work') && (await ret()).h === h1, `«${boton}»: quedan retenidos ${usd(h1)}`);
    }
    const y = await cita(H, cli, 'hogar', { lineas: [10600] }); t = await ver(c, y, 'SE RETIENE AL APROBAR'); ok(/SE RETIENE AL APROBAR \$106/.test(t), 'más que la visita: $106');
    await visto(c.getByRole('button', { name: /Aprobar 1 trabajo · \$106/ })).click(); ok(await espera(paso(y), 'confirmed|work'), 'aprobó');
    await P.sesion(H.u); ok((await E.finalAjustar(H.id, y.num, { [y.L[0]]: 5000 })).ok, 'el negocio lo baja a $50');
    t = await ver(c, y, /Bajó a \$50 \(aprobaste \$106\)/);
    ok(/Trabajos aprobados \$106 Bajó el precio final −\$56 Visita \$89 La visita se descuenta −\$50 Total \$89/.test(t), 'el estimado cuadra: $89');
    ok(/Visita o servicio \$89 Arreglo 1 \$50 La visita se descuenta −\$50/.test(t) && /RETENIDO AHORA \$106/.test(t) && /Al final se cobran \$89 y se sueltan \$17\./.test(t), '«Tu dinero» cuadra igual, y dice lo que se cobra y lo que se suelta');
    await visto(c.getByText(/Bajó a \$50/)).evaluate((e) => e.scrollIntoView({ block: 'center' })); await c.screenshot({ path: OUT + 'visita-minimo-bajo.png' });
    await h.goto(B + `/panel/${H.id}/hoy?det=cita:${y.num}`); await visto(h.getByText('TOTAL', { exact: true })).waitFor({ timeout: 20000 }); t = await texto(h);
    ok(/TOTAL \$89 · aprobado \$106/.test(t) && /\$89 · se descuentan \$50/.test(t), 'el panel dice el mismo total');
    await visto(h.getByText('TOTAL', { exact: true })).evaluate((e) => e.scrollIntoView({ block: 'center' })); await h.screenshot({ path: OUT + 'visita-minimo-panel.png' });
    await db.query(`update operations set status_detail = 'ready' where id = $1::bigint`, [y.id]); await ver(c, y, 'Al terminar');
    await visto(c.getByRole('button', { name: 'Todo bien · se cobran $89' })).click(); ok(await espera(paso(y), 'done|done'), 'la cerró');
    ok(await espera(async () => (await q1(`select coalesce(sum(amount_cents) filter (where status = 'captured'), 0)::int as c from payments where operation_id = $1::bigint`, [y.id])).c, 8900), 'se cobraron los $89 que decía el botón');
    igual(await q1(`select o.total_cents as t, (select sum(s.captured_cents)::int from sim_intents s join payments p on p.stripe_payment_intent = s.id where p.operation_id = o.id) as s from operations o where o.id = $1::bigint`, [y.id]), { t: 8900, s: 8900 }, 'el total guardado y la pasarela, lo mismo');

    console.log('8 · Solo la visita');
    for (const [n, rubro, uid, lang, boton, estado, fila] of [
      [H, 'hogar', cli, 'es', 'Pagar solo la visita · $89', 'La visita terminó', /LA VISITA \$89/], [A, 'auto', cli, 'es', 'Pagar solo el diagnóstico · $89', 'Listo para recoger', /EL DIAGNÓSTICO \$89/],
      [H, 'hogar', beth, 'en', 'Pay just the visit · $89', 'The visit is done', /THE VISIT \$89/], [A, 'auto', beth, 'en', 'Pay just the diagnosis · $89', 'Ready for pickup', /THE DIAGNOSIS \$89/]]) {
      const p = uid === cli ? c : await nav(beth, 'en'), v = await cita(n, uid, rubro, { lineas: [3180] });
      if (uid === beth) tarjeta((await q1(`select phone as t from users where id = $1`, [beth])).t.replace('+1', ''));
      await ver(p, v, lang === 'es' ? /Lo mínimo es/ : /The minimum is/); await visto(p.getByRole('checkbox')).click(); const bt = visto(p.getByRole('button', { name: boton, exact: true })); await bt.waitFor({ timeout: 10000 });
      const tt = await texto(p); ok(!/No hacer nada|No hacer arreglos|Do nothing|No repairs/.test(tt), `${rubro} ${lang}: el botón dice «${boton}»`);
      if (rubro === 'auto' && lang === 'es') ok(/PAGAS AL TERMINAR \$89/.test(tt), 'sin tarjeta, lo que paga al terminar');
      await bt.click(); await visto(p.getByRole('button', { name: /^(Sí, no hacer|Yes, )/ })).click(); ok(await espera(paso(v), 'confirmed|ready'), 'quedó lista'); const tr = await ver(p, v, estado);
      ok(fila.test(tr) && !/Revisa el trabajo|Check the work|GARANTÍA|WARRANTY/.test(tr), `${rubro} ${lang}: habla de la visita, no de un trabajo`);
      if (rubro === 'hogar' && lang === 'es') await p.screenshot({ path: OUT + 'visita-minimo-solo.png' });
      await cobra(v, 8900, 'y se cobra eso');
    }
    const g0 = await cita(H, cli, 'hogar', { sub: 0, lineas: [3180] }); t = await ver(c, g0, 'SE RETIENE AL APROBAR'); await visto(c.getByRole('checkbox')).click();
    ok(await visto(c.getByRole('button', { name: 'No hacer nada', exact: true })).count() === 1 && !/Lo mínimo es/.test(t), 'sin nada que cobrar: «No hacer nada», y no habla de un mínimo');

    console.log('9 · El panel');
    const tot = async (z) => { await h.goto(B + `/panel/${H.id}/hoy?det=cita:${z.num}`); await visto(h.getByText('TOTAL', { exact: true })).waitFor({ timeout: 20000 }); return texto(h); };
    ok(/TOTAL Por definir/.test(await tot(await cita(H, cli, 'hogar', { k: 'pres', sub: 0, paso: 'in' }))), 'sin precio todavía: «Por definir»');
    ok(/TOTAL Por definir/.test(await tot(await cita(H, cli, 'hogar', { k: 'hora', sub: 12000, base: 0, lineas: [3180] }))), 'mandado y sin aprobar, por hora: «Por definir»');
    // HGR-54 · La visita de un plan y la de una garantía no dicen «Por definir» ni mandan cobrar.
    for (const [marca, total] of [[{ plan: 'PL-1' }, /TOTAL Incluida en su plan/], [{ warr: 'H-1' }, /TOTAL Sin cargo · garantía/]]) {
      const z = await cita(H, cli, 'hogar', { k: 'fijo', sub: 0, paso: 'in' }); await db.query(`update operations set details = details || $2::jsonb where id = $1::bigint`, [z.id, JSON.stringify(marca)]);
      const t9 = await tot(z); ok(total.test(t9) && !/Por definir|Cobras el/.test(t9) && /no cobras nada al terminar/.test(t9), `ya cubierta (${Object.keys(marca)[0]}): no se cobra`);
    }
    const lejos = await cita(H, cli, 'hogar', { paso: null, mins: 180 }), cerca = await cita(H, cli, 'hogar', { paso: null, mins: 20 });
    await db.query(`update operations set status_detail = null where id = any($1::bigint[])`, [[lejos.id, cerca.id]]);
    ok(/odrás marcar [^.]*«Llegué» desde la/.test(await tot(lejos)), 'a tres horas: dice desde cuándo se marca «Llegué»');
    await db.query(`update operations set scheduled_at = ((now() at time zone 'America/New_York')::date + 1 + time '14:38') at time zone 'America/New_York' where id = $1::bigint`, [lejos.id]);
    ok(/«Llegué» desde la 1:38 PM\./.test(await tot(lejos)), '«desde la 1:38 PM», no «desde las»');
    ok(!/odrás marcar/.test(await tot(cerca)), 'a 20 minutos ya se puede: la nota no sale');

    console.log('10 · «Gratis si lo arreglan»');
    const rosa = await P.persona('Rosa'), cr = await nav(rosa); // la suya: el tope de solicitudes por persona cuenta las de Ana
    tarjeta((await q1(`select phone as t from users where id = $1`, [rosa])).t.replace('+1', ''));
    const V = cargarApp('apps/web/lib/visitas.ts'), { randomUUID } = require('crypto');
    const svc = async (n, k, cents, a) => (await q1(`insert into items (business_id, module, name, descr, price_cents, duration_min, svc_kind, svc_attrs, status, sell) values ($1, 'svc', $2::jsonb, '{"es":"","en":""}', $3, 60, $4, $5::jsonb, 'live', true) returning id::text`,
      [n.id, JSON.stringify({ es: `Revisión ${k} ${cents}`, en: `Check ${k} ${cents}` }), cents, k, JSON.stringify(a)])).id;
    await db.query(`insert into user_vehicles (user_id, year, make, model, size, is_default) values ($1, 2016, 'honda', 'CR-V', 's', true)`, [rosa]);
    await db.query(`with d as (insert into user_addresses (user_id, street, zip, city_id) values ($1, '112 W Oak St', '18201', 'hzl') returning id) insert into user_homes (user_id, address_id, tenure, is_default) select $1, id, 'dueno', true from d`, [rosa]);
    const HL = await negocio('NEG-HOGAR'); await db.query(`update businesses set modules_on = array['citas', 'svc'] where id = $1`, [HL.id]); // sin tarjeta en la app: las acciones se llaman sin elegir una
    for (const n of [H, HL, A]) { await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["00:00","00:00"]]'::jsonb from generate_series(0, 6) d on conflict do nothing`, [n.id]); await db.query(`update business_members set takes_bookings = true, same_as_business_hours = true where business_id = $1`, [n.id]); }
    // Reserva de verdad (enviarVisita) y la deja con el negocio ya ahí; el estimado lo manda la acción del panel.
    const reserva = async (n, item, si, mas) => {
      let r = null; for (let i = 1; i < 6 && !r?.ok; i++) for (const m of [600, 720, 840]) { r = await V.enviarVisita(rosa, n.id, { svc: item, i, m, clave: randomUUID(), vistoSiNo: si, ...mas }, 'pruebas'); if (r.ok || !r.hora) break; }
      if (!r?.ok) { ok(false, `no se pudo reservar: ${JSON.stringify(r)}`); return null; }
      const x = await q1(`update operations set status = 'confirmed', confirmed_at = now(), status_detail = 'in', scheduled_at = now() - interval '1 hour' where number = $1 returning id::text, number as num, subtotal_cents as sub, details->'siNo' as "siNo"`, [r.numero]); citas.push(x.id); return x;
    };
    const mandar = async (n, x, cents) => { await P.sesion(n.u); const r = await E.estimadoMandar(n.id, x.num, cents.map((c) => ({ urg: 'soon', t: 'Arreglo', why: 'Lo pide la revisión', piezas: [{ n: 'Pieza', cents: Math.round(c / 1.06) }] /* 6 % de impuesto en piezas y materiales */, horas: 0, foto: null }))); if (!r.ok) ok(false, `el estimado no salió: ${JSON.stringify(r)}`); x.e = (await q1(`select max(id)::text as id from estimates where operation_id = $1::bigint`, [x.id])).id; x.L = (await db.query(`select id::text from estimate_lines where estimate_id = $1::bigint order by sort`, [x.e])).rows.map((l) => l.id); };
    const FORMAS = [[HL, 'hogar', 'visita', 9900, { cred: true, free: true }, 9900], [A, 'auto', 'diag', 0, { alt: 9500 }, 9500]];
    for (const [n, rubro, k, cents, a, si] of FORMAS) {
      const it = await svc(n, k, cents, a), ex = 5300, libre = await reserva(n, it, si); if (!libre) continue;
      igual([libre.sub, libre.siNo], [cents, si], `${rubro}: la reserva guarda cuánto cuesta si no lo arreglan`);
      await mandar(n, libre, [3180]); const v1 = await vista(libre), est = v1.estimado;
      igual([est.credit, est.minimo, v1.siNo], [si, false, si], 'la pantalla del cliente sabe que con el arreglo es gratis');
      await P.sesion(rosa); const mal = await C.estimadoDecidir(libre.num, libre.L, null, true); ok(mal.ok === false && /^Cambió cómo se descuenta/.test(mal.msg?.es ?? ''), 'una pantalla que dijo otra regla no aprueba');
      // La opción cambia después: esta cita se queda con la suya.
      await db.query(`update items set svc_attrs = '{"cred": true}'::jsonb where id = $1::bigint`, [it]);
      ok((await C.estimadoDecidir(libre.num, libre.L, null, false)).ok, 'aprueba'); const x31 = await total(libre); await cobra(libre, 3180, `${rubro}: aprueba $31.80 y paga $31.80, sin la visita`); igual((await vista(libre)).dinero.objetivo, 3180, 'y eso es lo que falta pagar');
      await linea(libre, 9, 5000, true); await db.query(`update operations set status_detail = 'xtra' where id = $1::bigint`, [libre.id]); await P.sesion(rosa); ok((await C.extraDecidir(libre.num, true, null)).ok, '«algo más» de $50'); await cobra(libre, 3180 + ex, 'suma entero');
      await P.sesion(n.u); ok((await E.finalAjustar(n.id, libre.num, { [libre.L[0]]: 1000 })).ok, 'lo final baja a $10'); await cobra(libre, 1000 + ex, 'y la visita no aparece por detrás');
      await db.query(`update operations set status_detail = 'ready' where id = $1::bigint`, [libre.id]); await P.sesion(rosa); ok((await C.citaAccion(libre.num, 'recibi')).ok, 'la cierra');
      igual(await q1(`select total_cents as t, cita_en_persona(id) as p from operations where id = $1::bigint`, [libre.id]), { t: 1000 + ex, p: 1000 + ex }, 'queda guardado lo mismo');
      await db.query(`update items set svc_attrs = $2::jsonb where id = $1::bigint`, [it, JSON.stringify(a)]);
      const nada = await reserva(n, it, si); await mandar(n, nada, [3180]); await P.sesion(rosa); ok((await C.estimadoDecidir(nada.num, [], null, false)).ok, 'no aprueba nada'); await cobra(nada, si, `${rubro}: paga lo que se dijo`);
      // De antes: la cita no lo guardó. La visita usa la opción que el negocio tiene; el diagnóstico en $0 se queda en $0 (nadie le dijo otra cosa al reservar).
      const vieja = await cita(n, rosa, rubro, { k, sub: cents, lineas: [3180], svcId: it }); await P.sesion(rosa); ok((await C.estimadoDecidir(vieja.num, vieja.L, null, false)).ok, 'una cita de antes'); await cobra(vieja, 3180, 'también sin la visita');
      const otra = await cita(n, rosa, rubro, { k, sub: 8900, lineas: [3180], svcId: it, siNo: 0 }); await P.sesion(rosa); ok((await C.estimadoDecidir(otra.num, otra.L, null, true)).ok, 'una que se reservó sin la opción'); await cobra(otra, 8900, 'sigue con lo mínimo');
      ok(x31.total === 3180, 'nunca se sumó la visita');
      const cambio = await V.enviarVisita(rosa, n.id, { svc: it, i: 6, m: 600, clave: randomUUID(), vistoSiNo: si - 100 }, 'pruebas'); ok(!cambio.ok && cambio.precio === true && /^Cambió cuánto pagas/.test(cambio.msg.es), 'si cambió mientras reservaba, no se reserva: se lo enseña otra vez');
      if (rubro === 'hogar') { const pide = (accesoNota) => V.enviarVisita(rosa, n.id, { svc: it, i: 6, m: 600, clave: randomUUID(), vistoSiNo: si, acceso: 'llave', accesoNota }, 'pruebas'), sin = await pide('  '); ok(!sin.ok && /^Escribe cómo entrar/.test(sin.msg.es) && /^Write how to get in/.test(sin.msg.en), '«dejo cómo entrar» sin decir cómo: no se reserva');
        const con = await reserva(n, it, si, { acceso: 'llave', accesoNota: 'La llave con la vecina' }); igual((await q1(`select details->>'accesoNota' as x from operations where id = $1::bigint`, [con.id])).x, 'La llave con la vecina', 'diciéndolo, sí, y queda en la cita'); }
      if (k === 'diag') { const v0 = await reserva(n, it, undefined); igual(v0.siNo, 0, 'una pantalla que no dijo los $95 no los compromete'); }
    }
    const [hl, al] = [await reserva(H, await svc(H, 'visita', 9900, { cred: true, free: true }), 9900), await reserva(A, await svc(A, 'diag', 0, { alt: 9500 }), 9500)];
    for (const [n, z, re, reP, boton] of [[H, hl, /Gratis si apruebas el arreglo; si no, la visita cuesta \$99\./, /Gratis con el arreglo · si no, \$99/, 'Pagar solo la visita · $99'], [A, al, /Gratis si apruebas el arreglo; si no, el diagnóstico cuesta \$95\./, /Gratis con el arreglo · si no, \$95/, 'Pagar solo el diagnóstico · $95']]) {
      t = await ver(cr, z, re); ok(re.test(t), 'antes del estimado, la cita lo dice');
      const pn = n === H ? h : await nav(A.u); await pn.goto(B + `/panel/${n.id}/hoy?det=cita:${z.num}`); await visto(pn.getByText('TOTAL', { exact: true })).waitFor({ timeout: 20000 }); ok(reP.test(await texto(pn)), 'y el panel también');
      await mandar(n, z, [3180]); await ver(cr, z, /SE RETIENE AL APROBAR|PAGAS AL TERMINAR/); ok(await visto(cr.getByRole('button', { name: boton, exact: true })).count() === 1, `sin marcar nada: «${boton}»`);
      const caja = visto(cr.getByRole('checkbox')); await caja.click(); const ap = visto(cr.getByRole('button', { name: /Aprobar 1 (trabajo|arreglo) · \$31\.80/ })); await ap.waitFor({ timeout: 10000 }); t = await texto(cr);
      ok(re.test(t) && !/Lo mínimo es/.test(t) && /(?:SE RETIENE AL APROBAR|PAGAS AL TERMINAR) \$31\.80/.test(t), 'el estimado lo dice, no habla de un mínimo y suma $31.80') || console.log(t.slice(0, 3000));
      await visto(cr.getByText(re)).evaluate((e) => e.scrollIntoView({ block: 'center' })); await cr.screenshot({ path: OUT + `gratis-si-${n === H ? 'hogar' : 'auto'}.png` });
      await ap.click(); ok(await espera(paso(z), 'confirmed|work'), 'y al aprobar desde la pantalla'); await cobra(z, 3180, 'paga lo que decía el botón');
    }

    console.log('11 · La analítica');
    const AN = cargarApp('apps/web/lib/admin-analitica.ts'), cuenta = async () => (await AN.hogarAuto({ cities: ['hzl'] }, 7)).est, a0 = await cuenta();
    for (const [lineas, sel, o] of [[[3180], 1, {}], [[10600], 1, {}], [[3180], 0, {}], [[3180], 1, { siNo: 8900 }]]) { const z = await cita(HL, cli, 'hogar', { lineas, ...o }); await P.sesion(cli); if (!(await C.estimadoDecidir(z.num, sel ? z.L : [], null, o.siNo == null)).ok) ok(false, 'no se pudo contestar'); await db.query(`update operations set status = 'done', status_detail = 'done', done_at = now() where id = $1::bigint`, [z.id]); }
    const a1 = await cuenta(); igual([a1.con - a0.con, a1.aprobado - a0.aprobado, a1.cobrado - a0.cobrado], [4, 8900 + 10600 + 3180, 8900 + 10600 + 3180], 'aprobar $31.80 con visita de $89 cuenta $89 en los dos; más, lo aprobado; nada, nada; gratis con el arreglo, $31.80');
    ok(err.length === 0, `sin errores en la pantalla ${err.join(' | ').slice(0, 300)}`);
  } catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e && e.stack ? e.stack.split('\n').slice(0, 6).join(' | ') : e}`); }
  finally {
    if (br) await br.close();
    await db.query(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where id = any($1::bigint[]) and status = 'confirmed'`, [citas]);
    await db.query(`update businesses set status = 'closed' where id = any($1::text[])`, [negocios]); await P.cerrarSesiones();
  }
  console.log(`\n${checks} comprobaciones, ${fallas} fallas`);
  process.exit(fallas ? 1 : 0);
})();
