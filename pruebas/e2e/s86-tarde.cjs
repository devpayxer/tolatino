// Seguridad · S-86 · Renta: «Ya la devolví», los días tarde y el daño: con las acciones REALES (cliente, panel y colas), su sesión y sus permisos, contra la base y el simulador de pagos.
// 1) «Ya la devolví» · 2) el día que dice el negocio · 3) la cuenta y la respuesta · 4) el silencio · 5) los dos días · 6) la que no vuelve · 7) el daño · 8) el equipo · 9) sin depósito y vehículos ·
// 10) la retención · 11) a la vez · 12) las pantallas. Corre dos veces seguidas y sobre una base recién sembrada. El reloj no se mueve: se mueven las fechas de los datos.
const ENT = require('../lib/entorno.cjs');
const crypto = require('crypto'), fs = require('fs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const db = cargar('apps/web/lib/db.ts').db(), q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
process.env.DATABASE_URL = ENT.sec('DATABASE_URL_APP');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
require(require.resolve('next/cache', { paths: [`${ENT.RAIZ ?? require('path').join(__dirname, '../..')}/apps/web`] })).revalidatePath = () => undefined; // fuera del servidor no hay páginas que refrescar
const { chromium, devices } = require('playwright');
const CAP = process.env.S86_CAP || `${ENT.S}/cap`; fs.mkdirSync(CAP, { recursive: true });

let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)?.slice(0, 700)}`); } };
const hex = (n) => crypto.randomBytes(n).toString('hex'), uid = () => crypto.randomUUID();
const txt = (r) => { const m = r?.mensaje ?? r?.msg; return typeof m === 'string' ? m : m?.es ?? ''; };
const dice = (r, re) => !r.ok && re.test(txt(r));

(async () => {
  const P = panelAcciones(), D = { 'apps/web/lib/db.ts': P.D }, REN = cargarApp('apps/web/lib/rentas.ts', D), RR = cargarApp('apps/web/lib/renovar-retencion.ts', D), CF = cargarApp('apps/web/lib/cobro-fuera.ts', D);
  const { apartarLaRenta } = P.accion('app/(app)/n/[id]/rentar/acciones'), { rentaAccion, rentaDevuelta } = P.accion('app/(app)/renta/[num]/acciones');
  const { rentaAccionPanel } = P.accion('app/panel/acciones-rentas'), { decidirRenta } = P.accion('app/admin/acciones-colas');
  let nav = null;
  try {
    const duena = await P.persona('Dueña'), otraDuena = await P.persona('Otra'), equipo = (await q1(`select id::text from users where phone = '+15705550199'`)).id;
    const negocio = async (cat, quien = duena, mods = '{svc,renta,cot}') => {
      const id = (await P.negocio(cat, quien, 'Rentas S86')).id;
      await db.query(`update businesses set modules_on = $2::text[] where id = $1`, [id, mods]);
      await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["00:00","24:00"]]'::jsonb from generate_series(0, 6) d on conflict do nothing`, [id]);
      await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [id, `acct_sim_${id}`]);
      return id;
    };
    const H = await negocio('NEG-HOGAR'), V = await negocio('NEG-TRANS');
    const art = async (biz, es, en, attrs = null, dep = 5000) => (await q1(`insert into items (business_id, module, name, descr, price_cents, deposit_cents, stock_mode, stock_left, sell, status, svc_attrs) values ($1, 'renta', $2::jsonb, '{"es":"","en":""}', 2500, $4, 'qty', 99, true, 'live', coalesce($3::jsonb, '{}')) returning id::text`, [biz, JSON.stringify({ es, en }), attrs && JSON.stringify(attrs), dep])).id;
    const TAL = await art(H, 'Taladro S86', 'Drill S86', null, 10000), ESC = await art(H, 'Escalera S86', 'Ladder S86', null, 0), VAN = await art(V, 'Van S86', 'Van S86', { mpd: 100, mi: 30 }, 10000);
    const cliente = async (n) => { const id = await P.persona(n), pm = `pm_sim_visa_4242_${hex(4)}`; await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1, $2, 'visa', '4242', '12/30', true, true, 'active')`, [id, pm]); return { id, pm }; };
    const foto = async (quien) => { const id = uid(); await db.query(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private) values ($1::uuid, 'user', $2::text, $3, $2::text::uuid, 'visible', true)`, [id, quien, `/api/medios/privada/${id}`]); return id; };
    const como = async (id, f) => { await P.sesion(id); return f(); };
    const panel = (x, a, quien = duena) => como(quien, () => rentaAccionPanel(x.biz, x.num, a));
    const suyo = (x, que, clave, pm) => como(x.id, () => rentaAccion(x.num, que, pm, clave));
    const volvi = async (x, f, millas = '') => { const m = f ?? await foto(x.id); return como(x.id, () => rentaDevuelta(x.num, m, millas)); };
    const RID = `(select r.id from rentals r join operations o on o.id = r.operation_id where o.number = $1)`;
    const pon = (x, set) => db.query(`update rentals set ${set} where id = ${RID}`, [x.num]);
    // Una renta entregada de verdad (2 días, $25 al día, $50 de renta), con el día de devolver hace «tarde» días.
    const fuera = async (nombre, tarde = 0, item = TAL, biz = item === VAN ? V : H) => {
      const p = await cliente(nombre), o = await REN.opcionesRenta(biz, item); await P.sesion(p.id);
      const r = await apartarLaRenta({ negocio: biz, item, dias: 2, recoger: o.dias.at(-1).f, pm: p.pm, clave: uid(), visto: { total: 5000, deposito: o.art.dep, ...(o.art.veh ?? {}) } });
      if (!r.ok) throw new Error('no se apartó: ' + JSON.stringify(r));
      const x = { ...p, num: r.numero, biz, item };
      await pon(x, `pick_on = (now() at time zone 'America/New_York')::date, due_on = (now() at time zone 'America/New_York')::date + 2, expires_at = now() + interval '2 days'`);
      await db.query(`update operations set scheduled_at = now() - interval '1 minute' where number = $1`, [x.num]);
      const k = await panel(x, item === VAN ? { que: 'recogio', lic: true, odo: 1000 } : { que: 'recogio' }); if (!k.ok) throw new Error('no se entregó: ' + JSON.stringify(k));
      await pon(x, `pick_on = pick_on - ${2 + tarde}, due_on = due_on - ${2 + tarde}, out_at = out_at - interval '${2 + tarde} days'`);
      return x;
    };
    const est = (x) => q1(`select r.status as st, r.late_days as dias, r.late_cents as late, r.late_asked_cents as pide, r.late_status as lst, r.late_answer_by as por, r.late_asked_at is not null as salio, r.gap_cents as dif, r.gap_decided_cents as difd, r.damage_status as dano, r.damage_decided_cents as danod, r.damage_timeout_at is not null as calla,
        r.settle_cents as fijo, r.said_on::text as dicho, r.received_on::text as rec, r.review_at is not null as revisa, r.lost_at is not null as perdida, r.hold_lost_at is not null as sindep, r.due_on::text as due, (now() at time zone 'America/New_York')::date::text as hoy, i.stock_left as stock,
        (select coalesce(sum(p.amount_cents), 0)::int from payments p where p.operation_id = o.id and p.kind = 'rental' and p.status = 'captured') as cobrado, (select coalesce(sum(p.amount_cents), 0)::int from payments p where p.operation_id = o.id and p.kind = 'security' and p.status = 'captured') as deldep,
        (select string_agg(p.status, ',' order by p.seq) from payments p where p.operation_id = o.id and p.kind = 'security') as dep, (select coalesce(sum(s.captured_cents), 0)::int from sim_intents s where s.metadata->>'rental' = o.number and s.status = 'succeeded') as sim,
        (select count(*)::int from sim_intents s where s.metadata->>'rental' = o.number and s.status = 'requires_capture') as simret, (select count(*)::int from queue_items q where q.queue = 'renta' and q.subject_id = r.id::text and q.status = 'open') as cola
      from rentals r join operations o on o.id = r.operation_id join items i on i.id = r.item_id where o.number = $1`, [x.num]);
    const barre = (x, M = REN) => M.barrerRentas({ numero: x.num });
    // La hora de la ciudad: se mueve su zona (nunca el reloj) mientras corre f, y vuelve a la suya.
    const aLas = async (h, f) => { const u = new Date().getUTCHours(), d = ((h - u + 36) % 24) - 12, antes = (await q1(`select timezone as z from cities where id = 'hzl'`)).z; await db.query(`update cities set timezone = $1 where id = 'hzl'`, [d ? `Etc/GMT${d > 0 ? '-' : '+'}${Math.abs(d)}` : 'Etc/GMT']); try { return await f(); } finally { await db.query(`update cities set timezone = $1 where id = 'hzl'`, [antes]); } };
    const VENCIDA = `late_asked_at = now() - interval '25 hours', late_reminded_at = now() - interval '7 hours'`;
    const aviso = async (quien, tpl, num) => (await db.query(`select title::text || ' ' || body::text as t from notifications where user_id = $1 and tpl = $2 and ref_id = $3 order by id`, [quien, tpl, num])).rows.map((y) => y.t);
    const caso = async (x) => (await q1(`select id::text from queue_items where queue = 'renta' and subject_id = ${RID}::text and status = 'open'`, [x.num]))?.id;
    const decide = async (x, d, quien = equipo, motivo = 'Prueba S-86: revisado con los dos.') => { const id = d.caso ?? await caso(x); return como(quien, () => decidirRenta(id, d, motivo)); };
    const ymd = (h, n) => { const d = new Date(`${h}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    let x, r, e;
    ok((await P.q1(`select current_user as u`)).u === 'tolatino_app', 'las acciones corren con el rol de la app');

    console.log('1 · «Ya la devolví»');
    x = await fuera('Ana', 1); r = await como(x.id, () => rentaDevuelta(x.num, '', '')); ok(dice(r, /foto/) && !(await est(x)).dicho, 'sin foto no', r);
    r = await volvi(x, await foto(duena)); ok(dice(r, /subir la foto/) && !(await est(x)).dicho, 'con la foto de otra persona no', r);
    { const o = await cliente('Intruso'), f = await foto(o.id); r = await como(o.id, () => rentaDevuelta(x.num, f, '')); ok(!r.ok && !(await est(x)).dicho, 'otra persona no la da por devuelta', r); }
    { const f = await foto(x.id), a0 = (await aviso(duena, 'biz_renta', x.num)).length, F2 = await foto(x.id), R = await Promise.all([volvi(x, f), volvi(x, F2)]); e = await est(x);
      ok(R.filter((y) => y.ok).length === 1 && e.dicho === e.hoy && e.st === 'out', 'dos toques a la vez: queda una vez, con el día de hoy', [R, e]);
      const A = await aviso(duena, 'biz_renta', x.num); ok(A.length === a0 + 1 && /ya la devolvió/.test(A.at(-1)), 'el negocio recibe un aviso', A);
      const usada = (await q1(`select said_photo::text as f from rentals where id = ${RID}`, [x.num])).f, y = await fuera('Bea', 1); r = await volvi(y, usada); ok(!r.ok, 'esa foto no sirve para otra renta', r);
      let c = null; try { await db.query(`update media set owner_kind = 'review', owner_id = '1' where id = $1::uuid`, [usada]); } catch (z) { c = z.hint; } ok(c === 'foto_puesta', 'y no cambia de dueño', c);
      const FP = cargarApp('apps/web/lib/fotos-privadas.ts', D), ve = async (u) => (await FP.permisoFotoPrivada(P.db, usada, { userId: u })); const [v1, v2, v3] = [await ve(x.id), await ve(duena), await ve(otraDuena)]; ok(!!v1?.ok !== false && JSON.stringify(v1) !== JSON.stringify(v3) && JSON.stringify(v2) !== JSON.stringify(v3), 'la foto la ven los dos y nadie más', [v1, v2, v3]); }
    r = await suyo(x, 'dia', uid()); ok(dice(r, /no se agregan días/) && (await est(x)).cobrado === 5000, 'después no se cobra un día más', r);
    await pon(x, `said_on = said_on - 1, said_at = said_at - interval '1 day', due_on = due_on - 1, pick_on = pick_on - 1, out_at = out_at - interval '1 day'`); { const v = await REN.rentaVista(x.id, x.num), l = (await REN.rentasNegocio(H)).find((y) => y.numero === x.num); ok(v.tardeHoy === 1 && l?.tarde === 1 && l.dicho, 'desde ese día no suman días tarde, ni en su pantalla ni en el panel', [v.tardeHoy, l]); }
    ok((await aviso(x.id, 'renta_tarde', x.num)).length === 0, 'ni sale el aviso de que se pasó');
    x = await fuera('Cora', 0); await pon(x, `pick_on = pick_on + 5`); await volvi(x); r = await panel(x, { que: 'deshacer' }); ok(dice(r, /no se deshace/) && (await est(x)).cobrado === 5000, 'y el negocio ya no deshace la entrega', r);

    console.log('2 · Qué día la recibió');
    x = await fuera('Dora', 2); e = await est(x);
    for (const [n, d] of [['mañana', ymd(e.hoy, 1)], ['antes de entregarla', ymd(e.hoy, -9)], ['un día que no existe', '2026-02-31']]) { r = await panel(x, { que: 'devolvio', dia: d }); ok(!r.ok && (await est(x)).st === 'out', `${n}: no`, r); }
    { const s0 = e.stock, sim0 = e.sim; r = await panel(x, { que: 'devolvio' }); e = await est(x);
      ok(r.ok && e.st === 'back' && e.rec === e.hoy && e.dias === 2 && e.pide === 5000 && e.lst === 'asked' && e.late === 0 && e.stock === s0 + 1, 'por defecto, hoy: pide 2 días ($50) y la unidad vuelve', [r, e]);
      await barre(x); e = await est(x); ok(e.sim === sim0 && e.dep === 'held' && e.deldep === 0 && e.fijo === null, 'marcar que volvió no cobra nada, ni el barrido después', e);
      const a = await aviso(x.id, 'renta_tarde_pide', x.num); ok(a.length === 1 && /\$50/.test(a[0]) && /tienes hasta las? \d{1,2}:\d\d [AP]M del \d+/.test(a[0]) && e.salio, 'le llega la cuenta, con la hora hasta la que puede contestar', a);
      const v = await REN.rentaVista(x.id, x.num); ok(v.lateSt === 'asked' && /^las? \d{1,2}:\d\d [AP]M del /.test(v.lateHasta?.es ?? '') && (await aviso(x.id, 'renta_tarde_pide', x.num))[0].includes(v.lateHasta.es) && v.abierta && v.depSt === 'retenido', 'su pantalla dice la misma hora y el depósito sigue retenido', v); }

    console.log('3 · La respuesta');
    { const R = await Promise.all([1, 2].map(() => REN.rentaCliente(x.id, x.num, 'tarde_ok'))); e = await est(x); ok(R.filter((y) => y.ok).length === 1 && e.lst === 'charged' && e.late === 5000 && e.deldep === 5000 && e.dep === 'captured' && e.sim === 10000 && e.fijo === 5000, '«Está bien» (dos toques): $50 del depósito, una vez, y el resto se suelta', [R, e]);
      const a = await aviso(x.id, 'renta_devuelta', x.num); ok(a.some((t) => /Se descontaron \$50 del depósito por los días tarde. Se liberó el resto \(\$50\)/.test(t)), 'y se lo dice con lo que pasó', a); }
    x = await fuera('Elsa', 1); await panel(x, { que: 'devolvio' }); r = await suyo(x, 'tarde_no'); e = await est(x); ok(r.ok && e.lst === 'disputed' && e.cola === 1 && e.sim === 5000 && e.dep === 'held', '«No estoy de acuerdo»: a la cola, sin cobrar', [r, e]);
    r = await suyo(x, 'tarde_ok'); ok(!r.ok && (await est(x)).lst === 'disputed', 'quien ya dijo que no espera la decisión', r);
    r = await panel(x, { que: 'sin_tarde' }); e = await est(x); ok(r.ok && e.lst === 'waived' && e.dep === 'released' && e.sim === 5000 && e.cola === 0 && e.simret === 0, '«No cobrar los días tarde»: se suelta el depósito y el caso se cierra solo', [r, e]);
    r = await panel(x, { que: 'sin_tarde' }); ok(!r.ok, 'lo decidido no se decide otra vez', r);
    x = await fuera('Fe', 9); await panel(x, { que: 'devolvio' }); e = await est(x); ok(e.dias === 9 && e.pide === 10000, 'nueve días tarde: el tope es el depósito ($100)', e);
    { const s = await P.persona('Sinord'); await P.equipoCon(H, s, ['msg']); r = await panel(x, { que: 'sin_tarde' }, s); ok(!r.ok && (await est(x)).lst === 'asked', 'sin «Hoy y pedidos» no se decide', r); }
    x = await fuera('Gala', 0); await panel(x, { que: 'devolvio' }); e = await est(x); ok(e.lst === null && e.pide === 0 && e.dep === 'released' && e.fijo === 0 && (await aviso(x.id, 'renta_tarde_pide', x.num)).length === 0, 'a tiempo: el depósito se suelta ya, sin cuenta', e);

    console.log('4 · El silencio');
    const callada = async (n, item) => { const y = await fuera(n, 1, item); await panel(y, { que: 'devolvio' }); return y; };
    x = await callada('Hebe'); await pon(x, `late_asked_at = now() - interval '13 hours'`); await aLas(12, async () => { await barre(x); await barre(x); }); { const a = await aviso(x.id, 'renta_recuerda', x.num); ok(a.length === 1 && /Contesta hasta las? \d{1,2}:\d\d/.test(a[0]) && (await est(x)).lst === 'asked', 'a las 12 horas, un recordatorio y solo uno, con su hora', a); }
    await pon(x, VENCIDA); await Promise.all([barre(x), barre(x)]); e = await est(x); ok(e.lst === 'charged' && e.por === 'silence' && e.deldep === 2500 && e.sim === 7500, 'a las 24 horas de su aviso y 6 del recordatorio, callado queda aceptado y se cobra una vez', e);
    x = await callada('Iris'); await pon(x, `late_asked_at = now() - interval '23 hours', late_reminded_at = now() - interval '10 hours'`); await barre(x); ok((await est(x)).lst === 'asked', 'a las 23 todavía no');
    { // Marcada de madrugada, con el barrido parado: al volver no acepta de golpe; de noche ni recuerda; de día recuerda y corren 6 horas más.
      x = await callada('Inés'); await pon(x, `late_asked_at = now() - interval '30 hours'`); await aLas(3, () => barre(x)); e = await est(x); ok(e.lst === 'asked' && e.sim === 5000 && (await aviso(x.id, 'renta_recuerda', x.num)).length === 0, 'barrido parado y reanudado de madrugada: ni acepta ni recuerda', e);
      const v3 = await aLas(3, () => REN.rentaVista(x.id, x.num)); ok(/^las 1:00 PM|^la 1:00 PM/.test(v3.lateHasta?.es ?? ''), 'y la pantalla dice la hora de verdad: 6 horas desde las 7 de la mañana', v3.lateHasta);
      await aLas(9, async () => { await barre(x); await barre(x); }); e = await est(x); ok(e.lst === 'asked' && e.sim === 5000 && (await aviso(x.id, 'renta_recuerda', x.num)).length === 1, 'de día sale el recordatorio, uno, y todavía no se cobra', e);
      await pon(x, `late_reminded_at = now() - interval '5 hours'`); await aLas(14, () => barre(x)); ok((await est(x)).lst === 'asked', 'a las 5 horas del recordatorio, no'); await pon(x, `late_reminded_at = now() - interval '361 minutes'`); await aLas(15, () => barre(x)); e = await est(x); ok(e.lst === 'charged' && e.por === 'silence' && e.sim === 7500, 'a las 6, queda aceptada', e);
      const y = await callada('Ivo'), hc = await aLas(12, async () => { await pon(y, `late_asked_at = now()`); return REN.rentaVista(y.id, y.num); }); ok(/^la 1:00 PM/.test(hc.lateHasta?.es ?? ''), 'pedida al mediodía: el recordatorio cae de noche, así que hasta la 1 de la tarde siguiente', hc.lateHasta); }
    const frena = async (n, m, antes, despues) => { const y = await callada(n); await antes(y); await pon(y, VENCIDA); await barre(y); await barre(y); const z = await est(y); await despues?.(y); ok(z.lst === 'disputed' && z.por === 'silence' && z.cola === 1 && z.sim === 5000 && z.dep === 'held', `${m}: el silencio no cobra y va al equipo`, z); return y; };
    await frena('Juno', 'el negocio suspendido', () => db.query(`update businesses set status = 'suspended' where id = $1`, [H]), () => db.query(`update businesses set status = 'active' where id = $1`, [H]));
    x = await frena('Kira', 'la persona pidió borrar su cuenta', (y) => db.query(`update users set delete_at = now() + interval '20 days', status = 'deleted_pending' where id = $1`, [y.id]), (y) => db.query(`update users set delete_at = null, status = 'active' where id = $1`, [y.id]));
    r = await suyo(x, 'tarde_ok'); e = await est(x); ok(r.ok && e.lst === 'charged' && e.por === 'user' && e.deldep === 2500 && e.cola === 0, 'mientras el equipo no decide, todavía puede contestar y el caso se cierra', [r, e]);
    await frena('Lena', 'una disputa del banco abierta', (y) => db.query(`insert into disputes (stripe_dispute_id, payment_id, business_id, city_id, amount_cents, reason, status) select $2, p.id, p.business_id, p.city_id, p.amount_cents, 'general', 'needs_response' from payments p join operations o on o.id = p.operation_id where o.number = $1 and p.kind = 'rental' limit 1`, [y.num, `dp_s86_${hex(5)}`]),
      (y) => db.query(`update disputes set status = 'won' where payment_id in (select p.id from payments p join operations o on o.id = p.operation_id where o.number = $1)`, [y.num]));
    { const AV = cargarApp('apps/web/lib/avisos.ts', { ...D, 'apps/web/lib/sms.ts': { enviarSms: async () => null } }), MUDO = cargarApp('apps/web/lib/rentas.ts', { ...D, 'apps/web/lib/avisos.ts': { ...AV, avisar: async (u, t, ...z) => (t === 'renta_tarde_pide' ? false : AV.avisar(u, t, ...z)) } });
      x = await fuera('Mara', 1); r = await MUDO.rentaNegocio(H, x.num, { que: 'devolvio' }, duena); e = await est(x); ok(r.ok && !e.salio && (await MUDO.rentaVista(x.id, x.num)).lateHasta === null, 'si el aviso no salió, el plazo no empieza', e);
      await barre(x); e = await est(x); ok(e.salio && (await aviso(x.id, 'renta_tarde_pide', x.num)).length === 1, 'y el barrido lo repite', e);
      x = await fuera('Nora', 1); await MUDO.rentaNegocio(H, x.num, { que: 'devolvio' }, duena); await pon(x, `back_at = now() - interval '25 hours'`); await barre(x, MUDO); e = await est(x); ok(e.lst === 'disputed' && e.cola === 1 && e.sim === 5000, 'un día entero sin que salga: al equipo, sin cobrar', e);
      const SORDO = cargarApp('apps/web/lib/rentas.ts', { ...D, 'apps/web/lib/avisos.ts': { ...AV, avisar: async (u, t, ...z) => (t === 'renta_recuerda' ? false : AV.avisar(u, t, ...z)) } });
      x = await callada('Olaf'); await pon(x, `late_asked_at = now() - interval '40 hours'`); await aLas(12, () => barre(x, SORDO)); e = await est(x); ok(e.lst === 'asked' && e.sim === 5000, 'si el recordatorio no quedó, callar no acepta', e); await pon(x, `late_asked_at = now() - interval '73 hours'`); await aLas(12, () => barre(x, SORDO)); e = await est(x); ok(e.lst === 'disputed' && e.cola === 1 && e.sim === 5000, 'tres días sin poder recordárselo: al equipo, sin cobrar', e); }
    { // Hoy: lo aprobado y ya cerrado no se queda para siempre.
      x = await callada('Odín'); const sale = async () => (await REN.rentasNegocio(H)).some((z) => z.numero === x.num); await pon(x, `late_status = 'accepted', late_cents = late_asked_cents, settle_cents = 0, back_at = now() - interval '9 days', updated_at = now()`); const v1 = await sale(); await pon(x, `updated_at = now() - interval '3 days'`); ok(v1 && !(await sale()), 'una aceptada ya cerrada que no llegó a cobrarse sale de Hoy a los dos días', v1); }

    console.log('5 · Los dos días no coinciden');
    const dosDias = async (n, item = TAL) => { const y = await fuera(n, 3, item); await volvi(y); await pon(y, `said_on = said_on - 2, said_at = said_at - interval '30 hours'`); return y; };
    x = await dosDias('Olga'); r = await panel(x, { que: 'devolvio', dia: (await est(x)).hoy }); e = await est(x); ok(r.ok && e.dias === 1 && e.pide === 2500 && e.dif === 5000 && e.difd === null && e.cola === 1, 'el negocio pone dos días después: pide hasta el del cliente y la diferencia es del equipo', [r, e]);
    r = await suyo(x, 'tarde_ok'); e = await est(x); ok(r.ok && e.lst === 'accepted' && e.sim === 5000 && e.dep === 'held' && e.cola === 1, 'acepta lo suyo: con la diferencia abierta no se cobra todavía', [r, e]);
    r = await decide(x, { asunto: 'dif', monto: '60' }); ok(dice(r, /\$50/) && (await est(x)).difd === null, 'el equipo no pasa de lo pedido', r);
    r = await decide(x, { asunto: 'dif', monto: '20' }); e = await est(x); ok(r.ok && e.fijo === 4500 && e.late === 4500 && e.deldep === 4500 && e.sim === 9500 && e.cola === 0, 'decide $20: se cobra todo junto, $45, una vez', [r, e]);
    x = await dosDias('Pía'); await panel(x, { que: 'devolvio' }); e = await est(x); ok(e.rec === e.dicho && e.dif === 0 && e.dias === 1, 'por defecto, el día que dijo el cliente', e);
    x = await dosDias('Queta'); await panel(x, { que: 'devolvio', dia: ymd((await est(x)).dicho, -1) }); e = await est(x); ok(e.dias === 0 && e.lst === null && e.dif === 0 && e.dep === 'released', 'si el negocio dice un día antes, vale el suyo', e);

    console.log('6 · La que no vuelve');
    x = await fuera('Rosa', 0); await pon(x, `due_on = due_on + 1`); r = await panel(x, { que: 'no_volvio' }); ok(dice(r, /Todavía no pasa/), 'antes de su día no se reclama', r);
    x = await fuera('Sara', 2); await volvi(x); r = await panel(x, { que: 'no_volvio' }); e = await est(x); ok(r.ok && e.revisa && e.cola === 1 && e.st === 'out' && e.sim === 5000 && (await aviso(x.id, 'renta_revisa', x.num)).length === 1, '«No me la han devuelto»: la revisa el equipo, sin cobrar, y el cliente lo sabe', [r, e]);
    { const s0 = e.stock, dia = ymd(e.hoy, -1); r = await decide(x, { asunto: 'volvio', dia, monto: '25' }); e = await est(x); ok(r.ok && e.st === 'back' && e.rec === dia && e.deldep === 2500 && e.stock === s0 + 1 && e.cola === 0 && !e.perdida, 'el equipo dice qué día volvió y cuánto: se cierra, se cobra y la unidad vuelve una vez', [r, e]);
      r = await decide(x, { asunto: 'volvio', dia, monto: '25', caso: '1' }); ok(!r.ok && (await est(x)).stock === s0 + 1, 'y no se cierra dos veces', r); }
    x = await fuera('Tina', 2); await panel(x, { que: 'no_volvio' }); { const s0 = (await est(x)).stock; r = await decide(x, { asunto: 'volvio', dia: null, monto: '100' }); e = await est(x); ok(r.ok && e.perdida && e.st === 'back' && e.deldep === 10000 && e.stock === s0, '«no volvió»: hasta el depósito, y la unidad no se cuenta en la tienda', [r, e]); }
    x = await fuera('Ubal', 1); await volvi(x); await pon(x, `said_at = said_at - interval '25 hours'`); { const a0 = (await aviso(duena, 'biz_renta', x.num)).length; await barre(x); await barre(x); ok((await aviso(duena, 'biz_renta', x.num)).length === a0 + 1 && !(await est(x)).revisa, 'a las 24 horas se le recuerda al negocio, una vez'); }
    await pon(x, `said_at = said_at - interval '25 hours'`); await barre(x); e = await est(x); ok(e.revisa && e.cola === 1 && e.st === 'out', 'a las 48 sin contestar, al equipo', e);
    r = await panel(x, { que: 'devolvio' }); e = await est(x); ok(r.ok && e.st === 'back' && e.lst === 'asked' && e.cola === 1, 'si el negocio la marca antes de que decidan, sigue su camino: falta el cliente', [r, e]); await suyo(x, 'tarde_ok'); e = await est(x); ok(e.lst === 'charged' && e.cola === 0, 'contesta, se cobra y el caso se cierra solo', e);

    console.log('7 · El daño');
    const conDano = async (n, tarde = 0, cents = 3000) => { const y = await fuera(n, tarde), f = await foto(duena); r = await panel(y, { que: 'dano', cents, foto: f, nota: 'La broca llegó rota' }); if (!r.ok) throw new Error(JSON.stringify(r)); return y; };
    x = await conDano('Vera', 1); e = await est(x); ok(e.dano === 'asked' && e.lst === 'asked' && e.sim === 5000, 'daño y días tarde: dos respuestas', e);
    await suyo(x, 'dano_ok'); e = await est(x); ok(e.dano === 'accepted' && e.sim === 5000 && e.dep === 'held', 'acepta el daño: nada se cobra con los días tarde abiertos', e);
    await suyo(x, 'tarde_ok'); e = await est(x); ok(e.dano === 'charged' && e.lst === 'charged' && e.fijo === 5500 && e.deldep === 5500 && e.sim === 10500, 'con todo resuelto se captura una vez, junto: $55', e);
    { const y = await fuera('Wilma', 3), f = await foto(duena); r = await panel(y, { que: 'dano', cents: 3000, foto: f, nota: 'La broca llegó rota' }); ok(dice(r, /\$25/) && (await est(y)).st === 'out', 'el daño no pasa de lo que dejan los días tarde', r); }
    x = await conDano('Xenia'); await pon(x, `damage_asked_at = now() - interval '49 hours'`); await barre(x); await barre(x); ok((await aviso(x.id, 'renta_recuerda', x.num)).length === 1 && (await est(x)).dano === 'asked', 'a las 48 horas, un recordatorio');
    await pon(x, `damage_asked_at = now() - interval '73 hours'`); await barre(x); e = await est(x); { const a = await aviso(x.id, 'renta_revisa', x.num); ok(e.dano === 'disputed' && e.calla && e.cola === 1 && a.length === 1 && /No contestaste a tiempo/.test(a[0]), 'a las 72, al equipo y con aviso', [e, a]); }
    r = await suyo(x, 'dano_no'); e = await est(x); ok(r.ok && e.dano === 'disputed' && !e.calla && e.cola === 1, 'todavía puede decir que no está de acuerdo', [r, e]);
    r = await suyo(x, 'dano_ok'); ok(!r.ok, 'y ya no cambia', r);

    console.log('8 · El equipo');
    r = await decide(x, { asunto: 'dano', monto: '30.01' }); ok(!r.ok && (await est(x)).dano === 'disputed', 'no más de lo pedido', r);
    r = await decide(x, { asunto: 'dano', monto: '10' }, equipo, ''); ok(dice(r, /motivo/), 'sin motivo, no', r);
    r = await decide(x, { asunto: 'dano', monto: 'diez' }); ok(!r.ok, 'con letras, no', r);
    r = await decide(x, { asunto: 'dano', monto: '10' }, duena); ok(!r.ok, 'quien no es del equipo, no', r);
    r = await decide(x, { asunto: 'tarde', monto: '10' }); ok(!r.ok, 'un asunto que no está abierto, no', r);
    { const R = await Promise.all([REN.resolverDano(x.num, { asunto: 'dano', cents: 1000 }, equipo), REN.resolverDano(x.num, { asunto: 'dano', cents: 2000 }, equipo)]); e = await est(x); ok(R.filter((y) => y.ok).length === 1 && e.dano === 'charged' && [1000, 2000].includes(e.danod) && e.deldep === e.danod && e.cola === 0, 'dos decisiones a la vez: vale una, por parte del daño', [R, e]); }
    x = await conDano('Yara', 1); await suyo(x, 'dano_no'); await suyo(x, 'tarde_no'); ok((await est(x)).cola === 1, 'dos asuntos, un caso'); { const id = await caso(x); r = await decide(x, { asunto: 'dano', monto: '0' }); e = await est(x); ok(r.ok && e.dano === 'waived' && e.cola === 1 && e.dep === 'held' && await caso(x) === id, 'decidido uno, el caso sigue abierto y no se cobra', [r, e]);
      r = await decide(x, { asunto: 'tarde', monto: '0' }); e = await est(x); ok(r.ok && e.lst === 'waived' && e.cola === 0 && e.dep === 'released' && e.sim === 5000, '$0 en los dos: se suelta todo y se cierra', [r, e]);
      ok((await q1(`select count(*)::int as n from audit_entries where target_id = $1 and action in ('renta.dano_no', 'renta.tarde')`, [x.num])).n === 2, 'cada decisión, con su auditoría'); }
    { x = await conDano('Zita'); await suyo(x, 'dano_no'); await db.query(`update rentals set user_id = $2 where id = ${RID}`, [x.num, equipo]); await db.query(`update operations set user_id = $2 where number = $1`, [x.num, equipo]);
      r = await decide(x, { asunto: 'dano', monto: '0' }); const k = await REN.resolverDano(x.num, { asunto: 'dano', cents: 0 }, equipo); e = await est(x); await db.query(`update rentals set user_id = $2 where id = ${RID}`, [x.num, x.id]); await db.query(`update operations set user_id = $2 where number = $1`, [x.num, x.id]);
      ok(dice(r, /es tuya/) && dice(k, /es tuya/) && e.dano === 'disputed', 'nadie del equipo decide su propia renta', [r, k, e]); }

    console.log('9 · Sin depósito y vehículos');
    x = await callada('Alba', ESC); e = await est(x); ok(e.pide === 2500 && e.sim === 5000, 'sin depósito: se pide, no se cobra', e); r = await suyo(x, 'tarde_ok'); e = await est(x); ok(r.ok && e.lst === 'charged' && e.cobrado === 7500 && e.sim === 7500, 'acepta: $25 a su tarjeta, una vez', [r, e]);
    { const a = (await aviso(duena, 'biz_renta', x.num)).filter((t) => /se cobraron \$25 por los días tarde/.test(t)); ok(a.length === 1, 'y el negocio sabe que se cobraron', a); }
    x = await fuera('Berta', 9, ESC); await panel(x, { que: 'devolvio' }); ok((await est(x)).pide === 5000, 'el tope es lo que costó la renta ($50)', await est(x));
    { const otra = `pm_sim_mc_4444_${hex(4)}`; await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1, $2, 'mc', '4444', '12/30', false, true, 'active')`, [x.id, otra]); r = await suyo(x, 'tarjeta', undefined, otra);
      ok(r.ok && (await REN.rentaVista(x.id, x.num)).cambiaTarjeta, 'con algo por cobrar puede cambiar la tarjeta', r); await suyo(x, 'tarde_ok'); const c = await q1(`select pm from offsession_charges where kind = 'renta' and ref_id = ${RID}::text and purpose = 'tarde'`, [x.num]); ok((await est(x)).cobrado === 10000 && c?.pm === otra, 'y se cobra en la nueva', c);
      r = await suyo(x, 'tarjeta', undefined, x.pm); ok(!r.ok, 'cerrada, ya no se cambia', r); }
    x = await callada('Celia', ESC); await db.query(`update rentals set payment_method = 'pm_sim_visa_0002_s86tarde' where id = ${RID}`, [x.num]); await suyo(x, 'tarde_ok'); e = await est(x); ok(e.lst === 'failed' && e.late === 0 && e.cobrado === 5000 && (await aviso(x.id, 'renta_devuelta', x.num)).some((t) => /No se pudo cobrar/.test(t)), 'si el banco dice que no, no dice que se cobró', e);
    { x = await callada('Dalia', ESC); const rid = (await q1(`select ${RID}::text as id`, [x.num])).id, op = (await q1(`select id::text from operations where number = $1`, [x.num])).id;
      const otro = await P.D.tx((c) => CF.anotarCobro({ kind: 'renta', ref: rid, para: 'dia-9', op, negocio: H, ciudad: 'hzl', payer: x.id, monto: 2500, fee: 0, destino: `acct_sim_${H}`, pm: x.pm, idem: (k) => `renta-${rid}-dia9-i${k}`, detalle: { meta: { rental: x.num, business_id: H }, que: 'dia', dias: 9 } }, c));
      await suyo(x, 'tarde_ok'); e = await est(x); ok(e.lst === 'accepted' && e.fijo === null && e.cobrado === 5000, 'con otro cobro en camino queda aceptado, sin perderse', e);
      await CF.soltarSinMandar(otro.id, 'prueba_s86'); await barre(x); e = await est(x); ok(e.lst === 'charged' && e.cobrado === 7500, 'y lo cobra el barrido cuando el otro termina', e); }
    x = await fuera('Edna', 1, VAN); r = await volvi(x, null, '900'); ok(dice(r, /millas/) && !(await est(x)).dicho, 'vehículo: menos millas que al salir, no', r); r = await volvi(x, null, '1150'); ok(r.ok && (await REN.rentaPanel(V, x.num)).dichoMi === 1150, 'con sus millas, el negocio las ve', r);
    r = await panel(x, { que: 'devolvio' }); ok(dice(r, /Anota las millas/), 'el negocio anota las suyas', r); r = await panel(x, { que: 'devolvio', odo: 1150 }); await suyo(x, 'tarde_ok'); e = await est(x); ok(r.ok && e.lst === 'charged' && e.deldep === 2500 && e.sim === 7500, 'y los días tarde siguen el mismo camino', [r, e]);

    console.log('10 · La retención del depósito');
    const suelta = (y) => db.query(`update sim_intents set status = 'canceled' where metadata->>'rental' = $1 and status = 'requires_capture'`, [y.num]);
    x = await callada('Fina'); await suelta(x); await suyo(x, 'tarde_ok'); e = await est(x); { const a = await aviso(x.id, 'renta_revisa', x.num), b = await aviso(duena, 'biz_renta', x.num), t = await aviso(x.id, 'renta_devuelta', x.num), v = await REN.rentaPanel(H, x.num);
      ok(e.sindep && e.cola === 1 && e.sim === 5000 && e.lst === 'accepted' && a.some((z) => /no se descontaron \$25/.test(z)) && b.some((z) => /no se descontaron \$25/.test(z)) && !t.some((z) => /Se descontaron/.test(z)) && v.perdido, 'la tarjeta ya la soltó: no dice que se descontó, lo ven los dos y va al equipo', [e, a, b, t]);
      const pg = await q1(`select o.pay_status as v, (select string_agg(status, ',' order by id) from sim_intents where metadata->>'rental' = o.number) as sim from operations o where o.number = $1`, [x.num]); ok(pg.v === 'captured' && /canceled/.test(pg.sim), 'con el intento en «canceled», el estado del pago se recalcula: ya no dice retenido', pg); }
    await barre(x); r = await decide(x, { asunto: 'deposito' }); e = await est(x); ok(r.ok && e.lst === 'failed' && e.fijo === 0 && e.cola === 0 && e.sim === 5000, 'el equipo la cierra sin cobrar en la app', [r, e]);
    { x = await callada('Gema'); await db.query(`update rentals set payment_method = 'pm_sim_visa_0002_s86renov' where id = ${RID}`, [x.num]); await db.query(`update payments set held_at = now() - interval '165 hours' where kind = 'security' and operation_id = (select id from operations where number = $1)`, [x.num]); await barre(x); e = await est(x); const v = await REN.rentaVista(x.id, x.num);
      ok(e.sindep && v.perdido && v.depSt !== 'retenido', 'si no se pudo renovar, las dos pantallas lo saben', [e, v.perdido, v.depSt]); await suyo(x, 'tarde_ok'); e = await est(x); { const a = (await aviso(x.id, 'renta_revisa', x.num)).filter((t) => /no se descontaron \$25/.test(t)), b = (await aviso(duena, 'biz_renta', x.num)).filter((t) => /no se descontaron \$25/.test(t)); await barre(x); ok(e.cola === 1 && e.sim === 5000 && a.length === 1 && b.length === 1, 'y lo aprobado va al equipo, sin cobrar, y los dos lo saben una vez', [e, a, b]); } }

    console.log('11 · A la vez');
    const carrera = async (m, arma, A, bien, n = 6) => { const malas = [], cuenta = {}; for (let i = 0; i < n; i++) { const y = await arma(i), F = A(y).slice(); if (i % 2) F.reverse(); const R = await Promise.all(F.map((f) => f())); await barre(y); const z = await est(y); const k = `${z.st}/${z.lst ?? z.dano ?? '-'}`; cuenta[k] = (cuenta[k] ?? 0) + 1; if (!bien(z, R)) malas.push([R, z]); } ok(!malas.length, `${m} (${Object.entries(cuenta).map(([k, v]) => `${k} ${v}`).join(', ')})`, malas); };
    const FV = async (y) => { const f = await foto(y.id); return () => REN.rentaVolvi(y.id, y.num, { foto: f }); };
    await carrera('«Ya la devolví» con «La devolvió»', async () => { const y = await fuera('Carrera', 1); y.v = await FV(y); return y; }, (y) => [y.v, () => REN.rentaNegocio(H, y.num, { que: 'devolvio' }, duena)], (z) => z.st === 'back' && z.pide === 2500 && z.dif === 0 && z.sim === 5000);
    await carrera('un día más con «Ya la devolví»', async () => { const y = await fuera('Carrera', 0); y.v = await FV(y); return y; }, (y) => [y.v, () => REN.rentaCliente(y.id, y.num, 'dia', undefined, uid())], (z, R) => z.st === 'out' && z.sim === z.cobrado && [5000, 7500].includes(z.cobrado) && (z.cobrado === 7500) === (z.due > z.hoy) && (z.dicho || !R.every((q) => q.ok)));
    await carrera('deshacer con «Ya la devolví»', async () => { const y = await fuera('Carrera', 0); await pon(y, `pick_on = pick_on + 5, due_on = due_on + 5`); y.v = await FV(y); return y; }, (y) => [y.v, () => REN.rentaNegocio(H, y.num, { que: 'deshacer' }, duena)], (z, R) => R.filter((q) => q.ok).length === 1 && (z.st === 'held' ? !z.dicho : z.st === 'out' && !!z.dicho));
    await carrera('contestar con vencer', async () => { const y = await callada('Carrera'); await pon(y, VENCIDA); return y; }, (y) => [() => REN.rentaCliente(y.id, y.num, 'tarde_no'), () => barre(y)], (z) => (z.lst === 'disputed' && z.sim === 5000 && z.cola === 1) || (z.lst === 'charged' && z.sim === 7500 && z.cola === 0));
    await carrera('el equipo decide y el cliente contesta', async () => { const y = await conDano('Carrera'); await pon(y, `damage_asked_at = now() - interval '73 hours'`); await barre(y); y.k = await caso(y); await P.sesion(equipo); return y; }, (y) => [() => REN.rentaCliente(y.id, y.num, 'dano_ok'), () => decidirRenta(y.k, { asunto: 'dano', monto: '10' }, 'Prueba S-86 a la vez.')], (z, R) => R.filter((q) => q.ok).length === 1 && z.dano === 'charged' && z.sim === 5000 + z.danod && [1000, 3000].includes(z.danod) && z.cola === 0);
    await carrera('«No cobrar» del negocio y «Está bien» del cliente', () => callada('Carrera'), (y) => [() => REN.rentaNegocio(H, y.num, { que: 'sin_tarde' }, duena), () => REN.rentaCliente(y.id, y.num, 'tarde_ok')], (z, R) => R.filter((q) => q.ok).length === 1 && ((z.lst === 'waived' && z.sim === 5000) || (z.lst === 'charged' && z.sim === 7500)));
    await carrera('la renovación con la captura', async () => { const y = await callada('Carrera'); await db.query(`update payments set held_at = now() - interval '165 hours' where kind = 'security' and operation_id = (select id from operations where number = $1)`, [y.num]); y.pago = (await q1(`select p.id::text from payments p join operations o on o.id = p.operation_id where o.number = $1 and p.kind = 'security'`, [y.num])).id; return y; },
      (y) => [async () => { const w = await REN.renovacionDeposito(y.pago); if (w) await RR.renovarRetencion(w); return { ok: true }; }, () => REN.rentaCliente(y.id, y.num, 'tarde_ok')], (z) => z.lst === 'charged' && z.sim === 7500 && z.deldep === 2500 && z.simret === 0 && !/held/.test(z.dep), 8);

    if (!process.env.S86_SIN_PANTALLAS) {
      console.log('12 · Las pantallas');
      nav = await chromium.launch(); const errores = [], B = ENT.B;
      const abre = async (quien, op, lang = 'es') => { const ctx = await nav.newContext({ locale: 'es-US', ...op }); await ctx.addCookies([{ name: 'tl_s', value: await P.sesion(quien), url: B }, { name: 'tl_lang', value: lang, url: B }]); const p = await ctx.newPage(); p.on('pageerror', (z) => errores.push(z.message)); return p; };
      const TEL = devices['iPhone 13'], PC = { viewport: { width: 1360, height: 900 } }, TEL2 = { ...TEL, defaultBrowserType: undefined };
      const ve = async (p, t) => p.getByText(t).first().waitFor({ timeout: 15000 }).then(() => true, () => false), cap = async (p, n, a = null) => { if (a) await a.evaluate((z) => z.scrollIntoView({ block: 'center' })).catch(() => undefined); await p.waitForTimeout(250); await p.screenshot({ path: `${CAP}/${n}.png`, fullPage: a === null }); };
      const FOTO = `${ENT.rec('fotos')}/portada.jpg`;
      x = await fuera('Lola', 2); let m = await abre(x.id, TEL2); await m.goto(`${B}/renta/${x.num}`); await m.getByRole('button', { name: 'Ya la devolví' }).click(); await m.getByRole('dialog').waitFor();
      ok(await m.getByRole('button', { name: 'Sí, ya la devolví' }).isDisabled(), 'sin la foto, el botón no se enciende'); await cap(m, 'ya-la-devolvi-telefono', m.getByRole('dialog'));
      await m.locator('input[type=file]').setInputFiles(FOTO); const si = m.getByRole('button', { name: 'Sí, ya la devolví' }); for (let i = 0; i < 80 && await si.isDisabled(); i++) await m.waitForTimeout(250);
      { const d = await abre(x.id, PC); await d.goto(`${B}/renta/${x.num}`); await d.getByRole('button', { name: 'Ya la devolví' }).click(); await d.getByRole('dialog').waitFor(); await cap(d, 'ya-la-devolvi-computadora', d.getByRole('dialog')); await d.context().close(); }
      await si.click(); ok(await ve(m, /Dijiste que la devolviste el/) && (await est(x)).dicho !== null, 'con la foto queda dicha'); ok(await m.getByRole('button', { name: /Un día más/ }).count() === 0, 'y ya no ofrece un día más'); await cap(m, 'ya-dicha-telefono');
      await pon(x, `said_on = said_on - 1`); let d = await abre(duena, PC), dm = await abre(duena, TEL2); for (const [p, n] of [[d, 'panel-dos-dias-computadora'], [dm, 'panel-dos-dias-telefono']]) { await p.goto(`${B}/panel/${H}/hoy?det=renta:${x.num}`); ok(await ve(p, /dice que la devolvió el/) && await ve(p, 'Qué día la recibiste'), 'el panel enseña el día del cliente y pregunta el suyo'); }
      for (const [p, n] of [[d, 'panel-dos-dias-computadora'], [dm, 'panel-dos-dias-telefono']]) { await p.getByRole('button', { name: /Qué día la recibiste/ }).last().click().catch(() => undefined); await cap(p, n, p.getByText('Qué día la recibiste').last()); }
      ok(await ve(d, /La diferencia entre los dos días/), 'y dice qué pide y qué decide el equipo');
      { // Lo que se escribe es de su renta: cambiar el día (y empezar un daño) en una, abrir otra SIN recargar y ver el suyo; al volver, sigue lo escrito.
        const y = await fuera('Tamara', 0), p = await abre(duena, PC), menos = p.getByRole('button', { name: 'Qué día la recibiste −' }); await p.goto(`${B}/panel/${H}/hoy`);
        const entra = async (z) => { await p.getByText(new RegExp(z)).first().click(); await menos.waitFor(); }, dia = () => menos.locator('xpath=..').innerText();
        await entra('Tamara'); const y0 = await dia(); await menos.click(); await p.getByRole('button', { name: 'La devolvió con un daño' }).click(); await p.getByPlaceholder('Ej.: la manguera llegó cortada').fill('Se rompió el mango'); const y1 = await dia(); await cap(p, 'panel-otro-dia-computadora', p.getByText('Qué día la recibiste').last());
        await p.goBack(); await entra('Lola'); const l0 = await dia(), l1 = await p.getByPlaceholder('Ej.: la manguera llegó cortada').count(); await p.goBack(); await entra('Tamara'); const y2 = await dia();
        ok(y0 !== y1 && !/Hoy/.test(y1) && y2 === y1 && l1 === 0 && await p.getByPlaceholder('Ej.: la manguera llegó cortada').inputValue() === 'Se rompió el mango', 'cambiar el día en una renta y abrir otra: cada una con lo suyo', [y0, y1, l0, l1, y2]); await p.context().close(); }
      await d.getByRole('button', { name: 'La devolvió', exact: true }).click(); ok(await ve(d, 'Listo: devuelta.') && (await est(x)).dif === 2500, 'al marcarla queda la cuenta y la diferencia', await est(x));
      await m.goto(`${B}/renta/${x.num}`); ok(await ve(m, 'LA CUENTA DE LOS DÍAS TARDE') && await ve(m, /Tienes hasta las? \d{1,2}:\d\d [AP]M del .* queda aceptada y se cobra/), 'el cliente ve su cuenta, hasta qué hora y qué pasa si calla'); await cap(m, 'la-cuenta-telefono'); { const c = await abre(x.id, PC); await c.goto(`${B}/renta/${x.num}`); await ve(c, 'LA CUENTA DE LOS DÍAS TARDE'); await cap(c, 'la-cuenta-computadora'); await c.context().close(); const i = await abre(x.id, TEL2, 'en'); await i.goto(`${B}/renta/${x.num}`); ok(await ve(i, 'THE LATE-DAYS BILL') && await ve(i, 'I disagree'), 'también en inglés'); await i.context().close(); }
      await m.getByRole('button', { name: 'No estoy de acuerdo' }).click(); ok(await ve(m, 'EN REVISIÓN') && await ve(m, /depósito sigue retenido hasta que se cierre/), 'dice que no: lo revisa el equipo y el depósito sigue retenido');
      await m.goto(`${B}/renta/${x.num}/ayuda`); ok(/\/soporte\?/.test(m.url()) && m.url().includes(x.num), 'Ayuda lleva a Soporte con el número', m.url());
      { const y = await conDano('Mía'); await pon(y, `damage_asked_at = now() - interval '73 hours'`); await barre(y); for (const [op, n] of [[TEL2, 'dano-sin-contestar-telefono'], [PC, 'dano-sin-contestar-computadora']]) { const p = await abre(y.id, op); await p.goto(`${B}/renta/${y.num}`); ok(await ve(p, /No contestaste a tiempo el daño/) && await ve(p, /todavía puedes contestar/), 'el daño sin contestar lo dice y deja contestar'); await cap(p, n); await p.context().close(); } }
      { const k = await caso(x), f = await foto(duena); void f; for (const [op, n] of [[TEL2, 'cola-equipo-telefono'], [PC, 'cola-equipo-computadora']]) { const p = await abre(equipo, op); await p.goto(`${B}/admin/colas?cola=renta&caso=${k}`); ok(await ve(p, 'Decidir los días tarde') && await ve(p, 'Decidir la diferencia'), 'la cola enseña los dos asuntos en un caso'); await cap(p, n, p.getByText(/^DÍAS TARDE/).last());
          if (op === PC) { await p.getByRole('button', { name: 'Decidir los días tarde' }).click(); await p.getByLabel('CUÁNTO SE COBRA').fill('12.50'); ok(await ve(p, 'Se lee $12.50'), 'el monto se lee al escribirlo'); await p.getByText('El cliente avisó antes al negocio.').click(); await cap(p, 'cola-equipo-decidir-computadora', p.getByLabel('CUÁNTO SE COBRA')); await p.getByRole('button', { name: 'Decidir', exact: true }).click(); ok(await ve(p, /El caso sigue abierto/) && (await est(x)).late === 1250, 'decide $12.50 y el caso sigue abierto', await est(x)); }
          await p.context().close(); } }
      { const N = await negocio('NEG-HOGAR', duena, '{renta}'), s = await P.persona('Mostrador'); await P.equipoCon(N, s, ['ord']); const T = await art(N, 'Pulidora S86', 'Polisher S86'), y = await fuera('Nina', 0, T, N); const p = await abre(s, TEL2); await p.goto(`${B}/panel/${N}`); ok(await ve(p, /Nina/) && /\/hoy/.test(p.url()), 'en un negocio que solo renta, quien tiene «Hoy y pedidos» ve las rentas', p.url()); await cap(p, 'solo-renta-hoy-telefono');
        await p.goto(`${B}/panel/${N}/hoy?det=renta:${y.num}`); ok(await ve(p, 'La devolvió'), 'y las puede marcar');
        await p.goto(`${B}/panel/${N}/clientes`); ok(await ve(p, 'Clientes') && /\/clientes/.test(p.url()) && !(await p.content()).includes(y.id), '«Clientes» le abre', p.url()); await cap(p, 'solo-renta-clientes-telefono');
        const s2 = await P.persona('Sin pedidos'); await P.equipoCon(N, s2, ['msg']); const p2 = await abre(s2, TEL2); for (const u of ['clientes', 'hoy', `hoy?det=renta:${y.num}`]) { await p2.goto(`${B}/panel/${N}/${u}`); await p2.waitForTimeout(400); const h = await p2.content(); ok(!/Nina|Pulidora/.test(h), `sin «Hoy y pedidos», ${u.split('=')[0]} no manda datos de la renta`, p2.url()); } }
      { x = await fuera('Pola', 0); await pon(x, `pick_on = pick_on + 5`); process.env.TOLATINO_SIM_DEVOLVER = 'caida'; try { await panel(x, { que: 'deshacer' }); } finally { delete process.env.TOLATINO_SIM_DEVOLVER; } const p = await abre(x.id, TEL2); await p.goto(`${B}/renta/${x.num}`); ok(await ve(p, /No se te cobra otra vez hasta que vuelva/) && await p.getByText(/Se cobra cuando la recojas/).count() === 0, 'deshecha y sin volver su dinero: dice que no se cobra otra vez hasta que vuelva'); }
      { const p = await abre(x.id, TEL2); await p.goto(`${B}/n/${H}/rentar?a=${TAL}`); ok(await ve(p, /Cada día tarde cuesta \$25, hasta el depósito de \$100/) && await ve(p, /si no contestas, queda aceptada y se cobra/), 'antes de apartar dice los días tarde, el tope y que callar acepta'); }
      ok(!errores.length, 'sin errores en las pantallas', errores);
    }
  } catch (z) { fallas++; console.log('  ✗ se cortó: ' + (z.stack ?? z)); }
  finally {
    await nav?.close().catch(() => undefined); await P.cerrarSesiones().catch(() => undefined);
    await db.query(`update businesses set status = 'hidden' where name = 'Rentas S86'`).catch(() => undefined);
  }
  console.log(fallas ? `✗ s86-tarde: ${fallas} de ${checks} fallaron` : `✓ s86-tarde: ${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})();
