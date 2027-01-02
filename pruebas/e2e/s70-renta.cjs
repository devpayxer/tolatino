// Seguridad · S-70 · La entrega de una renta y su día: con las acciones REALES (panel, cliente y Transacciones), su sesión y sus permisos, contra la base y el simulador de pagos.
// 1) antes de su día · 2) propuesta y respuesta · 3) la fecha cambia · 4) recoger y cancelar a la vez · 5) deshacer · 6) vehículos · 7) otra zona horaria · 8) vencer · 9) las pantallas.
// Precondiciones propias (corre dos veces seguidas y sobre una base recién sembrada). El reloj no se mueve: se mueven las fechas de los datos y la zona de una ciudad de la prueba.
const ENT = require('../lib/entorno.cjs');
const crypto = require('crypto'), fs = require('fs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const db = cargar('apps/web/lib/db.ts').db(), q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
process.env.DATABASE_URL = ENT.sec('DATABASE_URL_APP');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const { chromium, devices } = require('playwright');
const CAP = process.env.S70_CAP || `${ENT.S}/cap`; fs.mkdirSync(CAP, { recursive: true });

let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)?.slice(0, 500)}`); } };
const hex = (n) => crypto.randomBytes(n).toString('hex'), uid = () => crypto.randomUUID();
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const dice = (r, re) => !r.ok && re.test((r.mensaje ?? r.msg).es);
const ZONA = 's70z';

(async () => {
  const P = panelAcciones(), REN = cargarApp('apps/web/lib/rentas.ts', { 'apps/web/lib/db.ts': P.D });
  const { apartarLaRenta } = P.accion('app/(app)/n/[id]/rentar/acciones'), { rentaAccion } = P.accion('app/(app)/renta/[num]/acciones');
  const { rentaAccionPanel } = P.accion('app/panel/acciones-rentas'), { deshacerRentaTx } = P.accion('app/admin/acciones-tx');
  let nav = null;
  try {
    ok((await P.q1(`select current_user as u`)).u === 'tolatino_app', 'las acciones corren con el rol de la app');
    const duena = await P.persona('Dueña'), otraDuena = await P.persona('Otra'), equipo = (await q1(`select id::text from users where phone = '+15705550199'`)).id;
    const negocio = async (cat, quien = duena) => {
      const id = (await P.negocio(cat, quien, 'Rentas S70')).id;
      await db.query(`update businesses set modules_on = '{svc,renta,cot}' where id = $1`, [id]);
      await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["00:00","24:00"]]'::jsonb from generate_series(0, 6) d on conflict do nothing`, [id]);
      await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [id, `acct_sim_${id}`]);
      return id;
    };
    const H = await negocio('NEG-HOGAR'), V = await negocio('NEG-TRANS'), AJENO = await negocio('NEG-HOGAR', otraDuena);
    const art = async (biz, es, en, attrs = null, dep = 5000) => (await q1(`insert into items (business_id, module, name, descr, price_cents, deposit_cents, stock_mode, stock_left, sell, status, svc_attrs) values ($1, 'renta', $2::jsonb, '{"es":"","en":""}', 2500, $4, 'qty', 99, true, 'live', coalesce($3::jsonb, '{}')) returning id::text`, [biz, JSON.stringify({ es, en }), attrs && JSON.stringify(attrs), dep])).id;
    const TALADRO = await art(H, 'Taladro S70', 'Drill S70'), VAN = await art(V, 'Van S70', 'Van S70', { mpd: 100, mi: 30 }), ESCALERA = await art(H, 'Escalera S70', 'Ladder S70', null, 0);
    const cliente = async (n) => { const id = await P.persona(n), pm = `pm_sim_visa_4242_${hex(4)}`; await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1, $2, 'visa', '4242', '12/30', true, true, 'active')`, [id, pm]); return { id, pm }; };
    // Una renta apartada de verdad, llevada a «empieza en n días» (hoy = 0) moviendo sus fechas.
    const dia = (num, n) => db.query(`with r as (select r.id, r.operation_id as op, ((now() at time zone ci.timezone)::date + $2::int) as d, ci.timezone as tz from rentals r join operations o on o.id = r.operation_id join cities ci on ci.id = o.city_id where o.number = $1),
      u as (update rentals t set pick_on = r.d, due_on = r.d + t.days, expires_at = (r.d + 2)::timestamp at time zone r.tz from r where t.id = r.id) update operations o set scheduled_at = r.d::timestamp at time zone r.tz from r where o.id = r.op`, [num, n]);
    const nueva = async (nombre, n = 3, biz = H, item = TALADRO) => {
      const p = await cliente(nombre), o = await REN.opcionesRenta(biz, item); await P.sesion(p.id);
      const r = await apartarLaRenta({ negocio: biz, item, dias: 2, recoger: o.dias.at(-1).f, pm: p.pm, clave: uid(), visto: { total: 5000, deposito: o.art.dep, ...(o.art.veh ?? {}) } });
      if (!r.ok) throw new Error('no se apartó: ' + JSON.stringify(r)); await dia(r.numero, n); return { ...p, num: r.numero };
    };
    const como = async (id, f) => { await P.sesion(id); return f(); };
    const panel = (x, a, quien = duena, biz = H) => como(quien, () => rentaAccionPanel(biz, x.num, a));
    const suyo = async (x, que, clave, quien = x.id) => { const f = que === 'dia' ? (await REN.rentaVista(x.id, x.num)).due : undefined; return como(quien, () => rentaAccion(x.num, que, undefined, clave, undefined, f)); }; // «Un día más» manda la fecha que la pantalla enseña (S-65)
    const est = (x) => q1(`select r.status as st, r.pick_on::text as pick, r.due_on::text as due, r.rent_cents as renta, r.days as dias, o.stage, o.pay_status as pago, coalesce((o.details->>'deshechas')::int, 0) as des,
        (select count(*)::int from payments p where p.operation_id = o.id and p.kind = 'rental') as cobros, (select coalesce(sum(p.amount_cents - p.refunded_cents), 0)::int from payments p where p.operation_id = o.id and p.kind = 'rental') as queda,
        (select count(*)::int from payments p where p.operation_id = o.id and p.kind = 'security' and p.status = 'held') as ret, (select count(*)::int from payments p where p.operation_id = o.id and p.kind = 'security') as deps,
        (select coalesce(sum(f.amount_cents), 0)::int from refunds f join payments p on p.id = f.payment_id where p.operation_id = o.id and f.status = 'done') as vuelto,
        (select count(*)::int from offsession_charges q where q.kind = 'renta' and q.ref_id = r.id::text) as intentos, (select count(*)::int from sim_intents i where i.destination = 'acct_sim_' || r.business_id and i.metadata->>'rental' = o.number) as sim
      from rentals r join operations o on o.id = r.operation_id where o.number = $1`, [x.num]);
    const intacta = (e) => e.st === 'held' && e.cobros === 0 && e.deps === 0 && e.intentos === 0;
    const pedido = async (x) => (await q1(`select e.id::text, e.status as st, e.detail as d from early_requests e join operations o on o.id = e.operation_id where o.number = $1 order by e.id desc limit 1`, [x.num])) ?? null;
    const avisos = async (quien, tpl) => (await q1(`select count(*)::int as n from notifications where user_id = $1 and tpl = $2`, [quien, tpl])).n;
    let x, r, e;

    console.log('1 · Antes de su día');
    x = await nueva('Ana'); r = await panel(x, { que: 'recogio' }); e = await est(x);
    ok(dice(r, /^Todavía es temprano: se puede marcar desde el \d+ (?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic) a las 12/) && intacta(e), 'faltan 3 días: no cobra ni retiene, y dice desde cuándo', [r, e]);
    await dia(x.num, 1); r = await panel(x, { que: 'recogio' }); ok(dice(r, /desde mañana/) && intacta(await est(x)), 'la víspera tampoco', r);
    r = await suyo(x, 'cancelar'); ok(r.ok && (await est(x)).st === 'cancelled', 'y se sigue cancelando gratis', r);
    x = await nueva('Beto', 0); { const R = await Promise.all([1, 2, 3].map(() => panel(x, { que: 'recogio' }))); e = await est(x);
      ok(R.some((y) => y.ok) && e.st === 'out' && e.cobros === 1 && e.queda === 5000 && e.ret === 1, 'en su día, con tres toques a la vez: una renta cobrada y un depósito', [R, e]); }

    console.log('2 · Proponer y contestar');
    x = await nueva('Carla'); { const antes = await avisos(x.id, 'adelanto_pide'); r = await panel(x, { que: 'proponer' }); const p = await pedido(x);
      ok(r.ok && p?.st === 'open' && /\$50/.test(p.d.es) && /ya no se cancela gratis/.test(p.d.es) && /no cambian/.test(p.d.es) && /no longer be canceled for free/.test(p.d.en), 'el negocio lo propone y dice qué se cobra y qué cambia', [r, p]);
      ok(await avisos(x.id, 'adelanto_pide') === antes + 1, 'a la persona le llega el aviso');
      r = await panel(x, { que: 'proponer' }); ok(dice(r, /Ya se lo pediste/), 'no se pide dos veces', r);
      r = await panel(x, { que: 'recogio' }); ok(dice(r, /esperas el sí/) && intacta(await est(x)), 'sin respuesta: no cobra', r);
      const y = await cliente('Intruso'); r = await suyo(x, 'adelanto_si', p.id, y.id); ok(!r.ok && (await pedido(x)).st === 'open', 'el sí de otra persona no vale', r);
      const z = await nueva('Vecina'); await panel(z, { que: 'proponer' }); r = await suyo(z, 'adelanto_si', p.id); ok(!r.ok && (await pedido(x)).st === 'open' && (await pedido(z)).st === 'open', 'ni el de otra renta con este pedido', r);
      const e0 = await est(x); r = await suyo(x, 'adelanto_si', p.id); ok(r.ok && intacta(await est(x)) && await avisos(duena, 'biz_adelanto_si') >= 1, 'la persona dice que sí: no se cobra nada todavía y el negocio lo sabe', r);
      ok((await REN.rentaVista(x.id, x.num)).adelanto?.st === 'accepted', 'y su pantalla lo sabe');
      const R = await Promise.all([1, 2].map(() => panel(x, { que: 'recogio' }))); e = await est(x);
      ok(R.some((q) => q.ok) && e.st === 'out' && e.cobros === 1 && e.queda === 5000 && e.ret === 1, 'con el sí se entrega: cobra una vez', [R, e]); ok(e.due === e0.due && e.dias === e0.dias && e.renta === e0.renta, 'el precio y el día de devolver quedan iguales', [e0, e]); }
    x = await nueva('Delia'); await panel(x, { que: 'proponer' }); r = await suyo(x, 'adelanto_no', (await pedido(x)).id); { const q = await panel(x, { que: 'recogio' }), k = await panel(x, { que: 'proponer' });
      ok(r.ok && dice(q, /todavía es temprano/i) && dice(k, /Prefiere esperar/) && intacta(await est(x)), 'dice que no: no cobra, y no se insiste', [r, q, k]); }
    r = await suyo(x, 'adelanto_si', (await pedido(x)).id); ok(!r.ok && (await pedido(x)).st === 'declined', 'lo contestado no se cambia', r);
    x = await nueva('Eva'); r = await panel(x, { que: 'recogio' }, otraDuena, AJENO); ok(!r.ok && intacta(await est(x)), 'otro negocio no la toca', r);
    r = await panel(x, { que: 'proponer' }, otraDuena); ok(!r.ok && !(await pedido(x)), 'ni propone por ella', r);

    console.log('3 · La fecha cambia');
    x = await nueva('Fabi'); await panel(x, { que: 'proponer' }); await suyo(x, 'adelanto_si', (await pedido(x)).id); await dia(x.num, 5); r = await panel(x, { que: 'recogio' });
    ok(!r.ok && intacta(await est(x)) && (await REN.rentaVista(x.id, x.num)).adelanto === null, 'el sí de antes no sirve para la fecha nueva', r);
    x = await nueva('Gina'); await panel(x, { que: 'proponer' }); await dia(x.num, 5); r = await suyo(x, 'adelanto_si', (await pedido(x)).id); ok(dice(r, /ya cambió/) && (await pedido(x)).st === 'open', 'ni se puede contestar el pedido viejo', r);

    console.log('4 · Recoger y cancelar a la vez');
    { const cont = { out: 0, cancelled: 0 }; let bien = true, det = [];
      for (let i = 0; i < 8; i++) { x = await nueva('Carrera', 0); const tx = x, A = i % 2 ? [() => REN.rentaCliente(tx.id, tx.num, 'cancelar'), () => REN.rentaNegocio(H, tx.num, { que: 'recogio' }, duena)] : [() => REN.rentaNegocio(H, tx.num, { que: 'recogio' }, duena), () => REN.rentaCliente(tx.id, tx.num, 'cancelar')];
        const R = await Promise.all(A.map((f) => f())); e = await est(x); cont[e.st]++;
        const uno = (e.st === 'out' && e.cobros === 1 && e.queda === 5000 && e.ret === 1) || (e.st === 'cancelled' && e.cobros === 0 && e.ret === 0); if (!uno) { bien = false; det.push([R, e]); } }
      ok(bien, `ocho carreras: o se entrega y se cobra, o se cancela y no se cobra (${cont.out} entregadas, ${cont.cancelled} canceladas)`, det); }

    console.log('5 · Deshacer');
    const entregada = async (n, d = 3) => { const y = await nueva(n, 0); const k = await panel(y, { que: 'recogio' }); if (!k.ok) throw new Error(JSON.stringify(k)); await dia(y.num, d); return y; }; // un caso viejo: marcada antes de su día
    x = await entregada('Hilda'); { const a0 = await avisos(x.id, 'renta_devuelta'), R = await Promise.all([1, 2].map(() => panel(x, { que: 'deshacer' }))); e = await est(x);
      ok(R.filter((y) => y.ok).length === 1 && e.st === 'held' && e.queda === 0 && e.vuelto === 5000 && e.ret === 0 && e.stage === null, 'dos toques a la vez: vuelve todo una vez, se suelta el depósito y queda apartada', [R, e]);
      ok(await avisos(x.id, 'renta_devuelta') === a0 + 1, 'la persona recibe un aviso'); }
    r = await panel(x, { que: 'recogio' }); ok(!r.ok && (await est(x)).cobros === 1, 'deshecha y antes de su día: no se cobra', r);
    await dia(x.num, 0); { const R = await Promise.all([1, 2].map(() => panel(x, { que: 'recogio' }))); e = await est(x); ok(R.some((y) => y.ok) && e.st === 'out' && e.cobros === 2 && e.queda === 5000 && e.ret === 1, 'en su día se entrega otra vez y se cobra una vez', [R, e]); }
    r = await panel(x, { que: 'deshacer' }); ok(dice(r, /Ya llegó su día/) && (await est(x)).queda === 5000, 'llegado su día ya no se deshace', r);
    x = await nueva('Inés'); await panel(x, { que: 'proponer' }); await suyo(x, 'adelanto_si', (await pedido(x)).id); await panel(x, { que: 'recogio' }); r = await panel(x, { que: 'deshacer' });
    { const q = await panel(x, { que: 'recogio' }); e = await est(x); ok(r.ok && !q.ok && e.queda === 0 && e.cobros === 1, 'un sí dado por error se deshace, y ese sí ya no vale para la siguiente entrega', [r, q, e]); }
    x = await entregada('Juana'); r = await suyo(x, 'dia', uid()); e = await est(x); { const q = await panel(x, { que: 'deshacer' }), f = await est(x); ok(r.ok && e.queda > 5000 && q.ok && f.queda === 0 && f.vuelto === e.queda && f.ret === 0, 'con «un día más» también vuelve entero', [r, e, q, f]); }
    r = await panel(x, { que: 'deshacer' }, otraDuena); ok(!r.ok, 'otra persona no deshace', r);
    x = await entregada('Quique'); { const soloOrd = await P.persona('Solo'), conPay = await P.persona('Cobra'); await P.equipoCon(H, soloOrd, ['ord']); await P.equipoCon(H, conPay, ['ord', 'pay']);
      const a = await panel(x, { que: 'deshacer' }, soloOrd), e1 = await est(x), b = await panel(x, { que: 'deshacer' }, conPay); e = await est(x);
      ok(dice(a, /Cobros y plan/) && e1.st === 'out' && e1.queda === 5000 && b.ok && e.st === 'held' && e.queda === 0, 'devolver pide «Cobros y plan»: quien solo atiende pedidos no deshace', [a, e1, b, e]); }
    { const yo = await cliente('Suya'); await P.equipoCon(H, yo.id, ['ord', 'pay']); x = await entregada('Rita'); await db.query(`update rentals set user_id = $2 where operation_id = (select id from operations where number = $1)`, [x.num, yo.id]); await db.query(`update operations set user_id = $2 where number = $1`, [x.num, yo.id]);
      r = await panel(x, { que: 'deshacer' }, yo.id); ok(dice(r, /tu cuenta/) && (await est(x)).st === 'out', 'nadie del negocio se devuelve a sí mismo', r); }
    x = await entregada('Karen'); r = await como(x.id, () => deshacerRentaTx(x.num, 'Se marcó antes de su día.')); ok(!r.ok && (await est(x)).st === 'out', 'quien no es del equipo no entra por Transacciones', r);
    r = await como(equipo, () => deshacerRentaTx(x.num, '')); ok(!r.ok && (await est(x)).st === 'out', 'el equipo, sin motivo, no', r);
    r = await como(equipo, () => deshacerRentaTx(x.num, 'Se marcó antes de su día.')); e = await est(x);
    ok(r.ok && e.st === 'held' && e.queda === 0 && e.ret === 0 && !!(await q1(`select 1 as x from audit_entries where action = 'renta.deshacer_entrega' and after->>'renta' = $1`, [x.num])), 'el equipo la deshace, con su auditoría', [r, e]);
    x = await nueva('Lara', 0); await panel(x, { que: 'recogio' }); await db.query(`update rentals set pick_on = pick_on + 3 where operation_id = (select id from operations where number = $1)`, [x.num]);
    { const [a, b] = await Promise.all([REN.rentaNegocio(H, x.num, { que: 'deshacer' }, duena), REN.rentaNegocio(H, x.num, { que: 'devolvio' }, duena)]); e = await est(x); ok((a.ok !== b.ok) && (e.st === 'held' ? e.queda === 0 : e.queda === 5000), 'deshacer y «La devolvió» a la vez: gana una', [a, b, e]); }
    x = await entregada('Leo'); { let b; const a = await REN.rentaNegocio(H, x.num, { que: 'deshacer' }, duena, async () => { b = REN.rentaNegocio(H, x.num, { que: 'devolvio' }, duena); await dormir(600); }); b = await b; ok(a.ok && dice(b, /se deshizo en este momento/), '«La devolvió» que pierde contra deshacer dice que se deshizo, no que ya volvió', [a, b]); }

    console.log('5b · Lo devuelto que todavía no vuelve');
    const COB = cargarApp('apps/web/lib/cobros.ts', { 'apps/web/lib/db.ts': P.D }), { devolverTx } = P.accion('app/admin/acciones-tx');
    const sinContestar = async (f) => { process.env.TOLATINO_SIM_DEVOLVER = 'caida'; try { return await f(); } finally { delete process.env.TOLATINO_SIM_DEVOLVER; } };
    const enTexto = async (y) => (await q1(`select title::text || body::text as t from notifications where user_id = $1 and tpl = 'renta_devuelta' order by id desc limit 1`, [y.id])).t;
    for (const [dep, item] of [[5000, TALADRO], [0, ESCALERA]]) { const que = dep ? 'con depósito' : 'sin depósito';
      x = await nueva('Sara', 0, H, item); await panel(x, { que: 'recogio' }); await dia(x.num, 3);
      r = await sinContestar(() => panel(x, { que: 'deshacer' })); e = await est(x); const v = (await REN.rentaVista(x.id, x.num)).vuelta?.st, t1 = await enTexto(x);
      ok(r.ok && /en camino/.test(r.aviso?.es) && e.st === 'held' && e.vuelto === 0 && v === 'camino' && /va en camino/.test(t1), `${que} · la devolución sin respuesta: lo dice en camino`, [r, e, v, t1]);
      await dia(x.num, 0); r = await panel(x, { que: 'recogio' }); e = await est(x); ok(!r.ok && e.cobros === 1 && e.st === 'held', `${que} · con la devolución en camino no se cobra otra vez`, [r, e]);
      await COB.ejecutarDevolucionPago((await q1(`select f.id::text from refunds f join payments p on p.id = f.payment_id join operations o on o.id = p.operation_id where o.number = $1 and f.status = 'pending'`, [x.num])).id);
      r = await panel(x, { que: 'recogio' }); e = await est(x); ok(r.ok && e.cobros === 2 && e.queda === 5000 && e.ret === (dep ? 1 : 0), `${que} · cuando de verdad volvió, se entrega y se cobra una vez`, [r, e]);
      x = await nueva('Tere', 0, H, item); await panel(x, { que: 'recogio' }); await dia(x.num, 3); const sim = (n) => db.query(`update sim_intents set refunded_cents = $2 where metadata->>'rental' = $1 and status = 'succeeded'`, [x.num, n]);
      await sim(5000); r = await panel(x, { que: 'deshacer' }); await sim(0); e = await est(x); const w = (await REN.rentaVista(x.id, x.num)).vuelta?.st, t2 = await enTexto(x);
      ok(r.ok && /lo revisa To'Latino/.test(r.aviso?.es) && !/se termina solo/.test(r.aviso?.es) && w === 'revisa' && /To'Latino/.test(t2) && !/Se te devuelven/.test(t2) && e.pago === 'captured', `${que} · la devolución rechazada: lo revisa To'Latino, y no dice que se termina sola`, [r, w, t2, e]);
      await dia(x.num, 0); r = await panel(x, { que: 'recogio' }); ok(!r.ok && (await est(x)).cobros === 1, `${que} · rechazada tampoco se cobra otra vez`, r);
      // Transacciones manda lo ya devuelto que enseña (S-65): sin eso, o con otro monto, no sale nada.
      const visto = (await q1(`select coalesce(sum(p.refunded_cents), 0)::int as n from payments p join operations o on o.id = p.operation_id where o.number = $1`, [x.num])).n, dev = (v) => como(equipo, () => devolverTx(x.num, '50.00', 'La devolución de la entrega deshecha.', uid(), v));
      // Al rehusar por el monto viejo la acción refresca la página: fuera de Next eso no existe, y solo aquí se le quita.
      const NC = require(require.resolve('next/cache', { paths: [`${process.cwd()}/apps/web`] })), refresca = NC.revalidatePath; let refrescos = 0; NC.revalidatePath = () => { refrescos++; };
      let m; try { m = [await dev(undefined), await dev(visto + 100)]; } finally { NC.revalidatePath = refresca; }
      { const z = await est(x); ok(m.every((y) => !y.ok && /Actualiza la pantalla antes de devolver/.test(y.mensaje)) && refrescos === 1 && z.queda === 5000 && z.vuelto === 0, `${que} · sin lo ya devuelto que se veía, o con otro: no se devuelve`, [m, z]); }
      r = await dev(visto); const f = await est(x), q = await panel(x, { que: 'recogio' }); e = await est(x);
      ok(r.ok && f.queda === 0 && f.pago === 'refunded' && q.ok && e.cobros === 2 && e.queda === 5000, `${que} · el equipo la devuelve y entonces sí se entrega`, [r, f, q, e]); }
    x = await entregada('Uma'); await sinContestar(() => panel(x, { que: 'deshacer' })); { const a = (await REN.rentaVista(x.id, x.num)).vuelta?.t.es; r = await suyo(x, 'cancelar'); const v = await REN.rentaVista(x.id, x.num);
      ok(r.ok && /en camino/.test(a) && v.st === 'cancelled' && /en camino/.test(v.vuelta?.t.es), 'cancelada después de deshacer: no dice que no se cobró nada', [r, a, v.vuelta]); }
    x = await entregada('Vera'); await panel(x, { que: 'deshacer' }); await panel(x, { que: 'cancelar' }); { const t = await enTexto(x); ok(!/No se cobró nada/.test(t) && /ya se devolvió/.test(t) && (await est(x)).pago === 'refunded', 'el negocio la cancela: el aviso dice que lo cobrado ya se devolvió', t); }
    x = await entregada('Wanda'); await panel(x, { que: 'deshacer' }); await db.query(`update payments set status = 'held', released_at = null where kind = 'security' and operation_id = (select id from operations where number = $1)`, [x.num]);
    { const n = (await REN.rentasNegocio(H)).length, v = (await P.q1(`select 1 as uno`)).uno && await est(x); await db.query(`update payments set status = 'held', released_at = null where kind = 'security' and operation_id = (select id from operations where number = $1)`, [x.num]); await REN.barrerRentas({ numero: x.num }); ok(n > 0 && (await est(x)).ret === 0 && (await est(x)).pago === 'refunded', 'un depósito que no se soltó, el barrido lo suelta y el estado del pago queda bien', [v, await est(x)]); }

    x = await entregada('Yago'); await panel(x, { que: 'deshacer' }); await dia(x.num, -3); await REN.barrerRentas({ numero: x.num }); { const t = await enTexto(x); ok((await est(x)).st === 'expired' && /48 horas/.test(t) && /ya se devolvió/.test(t), 'vencida después de deshacer: tampoco dice que no se cobró nada', t); }
    x = await entregada('Zulma'); await db.query(`update sim_intents set refunded_cents = 5000 where metadata->>'rental' = $1 and status = 'succeeded'`, [x.num]); r = await como(equipo, () => deshacerRentaTx(x.num, 'Se marcó antes de su día.')); ok(r.ok && /lo revisa To'Latino/.test(r.mensaje?.es ?? r.mensaje) && !/se termina solo/.test(JSON.stringify(r)), 'Transacciones también dice que la devolución no salió', r);

    console.log('5c · A la vez');
    // Mientras el negocio deshace la entrega (ya leyó la renta y no ha terminado), la persona toca «Un día más».
    x = await entregada('Xime'); { let a; const b = REN.rentaNegocio(H, x.num, { que: 'deshacer' }, duena, async () => { a = REN.rentaCliente(x.id, x.num, 'dia', undefined, uid()); await Promise.race([a, dormir(1500)]); });
      const R = [await b, await a]; e = await est(x); ok(R[0].ok && !R[1].ok && e.st === 'held' && e.queda === 0 && e.cobros === 1 && e.dias === 2, '«Un día más» a la vez que deshacer: no se cobra un día de una renta deshecha', [R, e]); }
    { let bien = true; const det = [], cont = { held: 0, out: 0 }; for (let i = 0; i < 6; i++) { x = await entregada('Yola'); const y = x, A = [() => REN.rentaCliente(y.id, y.num, 'dia', undefined, uid()), () => REN.rentaNegocio(H, y.num, { que: 'deshacer' }, duena)]; if (i % 2) A.reverse();
        const R = await Promise.all(A.map((f) => f())); e = await est(x); cont[e.st]++; if (e.st === 'held' ? e.queda !== 0 : e.queda !== 7500) { bien = false; det.push([R, e]); } } ok(bien, `seis carreras más (${cont.held} deshechas, ${cont.out} con su día)`, det); }
    { let bien = true; const det = [], cont = { expired: 0, out: 0 }; for (let i = 0; i < 6; i++) { x = await nueva('Zoe', 0); await dia(x.num, -3); const y = x, A = [() => REN.barrerRentas({ numero: y.num }), () => REN.rentaNegocio(H, y.num, { que: 'recogio' }, duena)]; if (i % 2) A.reverse();
        const R = await Promise.all(A.map((f) => f())); e = await est(x); cont[e.st]++; if (!((e.st === 'expired' && e.cobros === 0 && e.ret === 0) || (e.st === 'out' && e.cobros === 1 && e.ret === 1))) { bien = false; det.push([R, e]); } } ok(bien, `vencer y «La recogió» a la vez: o vence sin cobrar o se entrega y se cobra (${cont.expired} vencidas, ${cont.out} entregadas)`, det); }

    console.log('6 · Vehículos');
    x = await nueva('Mina', 2, V, VAN); r = await panel(x, { que: 'recogio', lic: true, odo: 1000 }, duena, V); ok(dice(r, /temprano/) && intacta(await est(x)), 'con licencia y millas, tampoco antes de su día', r);
    await dia(x.num, 0); r = await panel(x, { que: 'recogio', lic: true, odo: 1000 }, duena, V); e = await est(x); await dia(x.num, 2); const dv = await panel(x, { que: 'deshacer' }, duena, V), f0 = await est(x), li = await q1(`select license_checked_at as l, odometer_out as o from rentals where operation_id = (select id from operations where number = $1)`, [x.num]);
    ok(r.ok && e.st === 'out' && dv.ok && f0.queda === 0 && li.l === null && li.o === null, 'en su día sí; al deshacer se borran la licencia vista y las millas', [r, dv, f0, li]);

    // Las millas que la persona vio, como el precio: si ahora son peores no se aparta; si son mejores, sí.
    { const p = await cliente('Millas'), o = await REN.opcionesRenta(V, VAN), pide = (veh) => como(p.id, () => apartarLaRenta({ negocio: V, item: VAN, dias: 2, recoger: o.dias.at(-1).f, pm: p.pm, clave: uid(), visto: { total: 5000, deposito: 5000, ...veh } }));
      const a = await pide({ mpd: 150, mi: 30 }), b = await pide({ mpd: 100, mi: 20 }), c = await pide({}), n = (await q1(`select count(*)::int as n from rentals where user_id = $1`, [p.id])).n, d = await pide({ mpd: 80, mi: 50 });
      ok([a, b].every((z) => dice(z, /millas cambiaron.*100 millas/) && z.cambio) && !c.ok && c.cambio && n === 0 && d.ok, 'con menos millas o la de más más cara que las que vio (o sin mandarlas) no se aparta y las enseña; si mejoraron, sí', [a, b, c, n, d]); }
    // Las millas y lo que cuesta la de más: las que aceptó al apartar, aunque el negocio las cambie después.
    { const millas = (a) => db.query(`update items set svc_attrs = svc_attrs || $2::jsonb where id = $1::bigint`, [VAN, JSON.stringify(a)]), ve = async (y) => { const v = await REN.rentaVista(y.id, y.num); return [v.mpd, v.mi]; };
      x = await nueva('Olga', 0, V, VAN); await millas({ mpd: 10, mi: 900 }); const a = await ve(x); await panel(x, { que: 'recogio', lic: true, odo: 1000 }, duena, V); const b = await ve(x);
      ok(String(a) === '100,30' && String(b) === '100,30', 'el negocio cambia las millas después de apartada: valen las que aceptó', [a, b]);
      await db.query(`update operations set details = details - 'veh' where number = $1`, [x.num]); await db.query(`update items set svc_attrs = svc_attrs || '{"mpd":100,"mi":30}' where id = $1::bigint`, [VAN]);
      x = await nueva('Petra', 0, V, VAN); await db.query(`update operations set details = details - 'veh' where number = $1`, [x.num]); await panel(x, { que: 'recogio', lic: true, odo: 1000 }, duena, V); await millas({ mpd: 10, mi: 900 }); const d = await ve(x);
      ok(String(d) === '100,30' && (await est(x)).st === 'out', 'una apartada de antes: quedan fijas al recogerla', d); await millas({ mpd: 100, mi: 30 }); }

    console.log('7 · Otra zona horaria, alrededor de la medianoche');
    ok((await q1(`select extract(epoch from inicio_de('2027-01-15'::date, 0, 'America/Chicago') - inicio_de('2027-01-15'::date, 0, 'America/New_York'))::int as s`)).s === 3600, 'el día empieza en Texas una hora después que en Pennsylvania');
    await db.query(`insert into cities select (jsonb_populate_record(null::cities, to_jsonb(c) || '{"id":"${ZONA}","name":"Zona S70","state":"TX","timezone":"America/Chicago","status":"off"}')).* from cities c where c.id = 'hzl' on conflict (id) do nothing`);
    // Allá la renta con depósito viene cerrada (formas_por_lugar): se abre solo en esta ciudad de prueba.
    await db.query(`insert into formas_por_lugar (forma, state, city_id, abierta, reason) values ('renta_deposito', 'TX', $1, true, 'Prueba S-70')`, [ZONA]);
    // Dos zonas vecinas (una hora, como Pennsylvania y Texas): en una faltan minutos para las 12 y en la otra ya pasaron.
    { const h = (await q1(`select extract(hour from now() at time zone 'UTC')::int as h`)).h, sig = (n) => (n > 12 ? n - 24 : n), zona = (n) => `Etc/GMT${n > 0 ? '-' : '+'}${Math.abs(n)}`, ya = sig((24 - h) % 24), falta = sig((23 - h + 24) % 24), Z = await negocio('NEG-HOGAR');
      await db.query(`update businesses set city_id = '${ZONA}' where id = $1`, [Z]); const T2 = await art(Z, 'Taladro Texas S70', 'Texas drill S70');
      const en = async (n, d) => { await db.query(`update cities set timezone = $1 where id = '${ZONA}'`, [zona(n)]); x = await nueva('Texas', d, Z, T2); return panel(x, { que: 'recogio' }, duena, Z); };
      r = await en(falta, 1); ok(dice(r, /desde (mañana|las 12)/) && intacta(await est(x)), 'son las 11 y pico de la noche allá: todavía no es su día', r);
      r = await en(ya, 0); ok(r.ok && (await est(x)).cobros === 1, 'son las 12 y pico allá: ya se entrega', r);
    }

    // La ciudad de la prueba no se queda (se vería en el Super Admin): lo suyo pasa a la de siempre y se quita. Sin disparadores: son datos de prueba ya cerrados.
    { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica');
      for (const t of ['businesses', 'operations', 'payments', 'rentals', 'offsession_charges']) await c.query(`update ${t} set city_id = 'hzl' where city_id = $1`, [ZONA]);
      for (const t of ['metricas_dinero_dia', 'business_dup_pairs', 'formas_por_lugar']) await c.query(`delete from ${t} where city_id = $1`, [ZONA]);
      await c.query('set local session_replication_role = origin'); await c.query(`delete from cities where id = $1`, [ZONA]); await c.query('commit'); } catch (z) { await c.query('rollback'); throw z; } finally { c.release(); } }

    console.log('8 · «No la recogió»');
    x = await nueva('Nely', 0); await db.query(`update rentals set expires_at = now() - interval '1 minute' where operation_id = (select id from operations where number = $1)`, [x.num]); await REN.barrerRentas({ numero: x.num }); ok((await est(x)).st === 'held', 'en su día todavía no vence');
    await dia(x.num, -3); await REN.barrerRentas({ numero: x.num }); ok((await est(x)).st === 'expired' && (await est(x)).cobros === 0, 'pasado su día y las 48 horas, vence sin cobrar');

    if (process.env.S70_SOLO_MOTOR !== '1') {
      console.log('9 · Las pantallas');
      nav = await chromium.launch(); const B = ENT.B, errores = [];
      for (const [tam, ctx] of [['390', { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }], ['escritorio', { viewport: { width: 1360, height: 900 } }]]) {
        const abrir = async (id, ruta) => { const c = await nav.newContext(ctx); await c.addCookies([{ name: 'tl_s', value: await P.sesion(id), url: B }]); const g = await c.newPage(); g.on('pageerror', (z) => errores.push(z.message)); await g.goto(B + ruta); return g; };
        const visible = async (l, seg = 12) => { for (let i = 0; i < seg * 5; i++) { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); await dormir(200); } return null; };
        const toca = async (g, re) => { const b = await visible(g.getByRole('button', { name: re })); if (!b) throw new Error(`no está ${re} en ${g.url()}: ${(await g.locator('body').innerText()).slice(0, 600)}`); for (let i = 0; i < 40 && await b.isDisabled(); i++) await dormir(200); await b.click(); };
        const foto = async (g, n, re) => { let b = await visible(re);
          // Si la pantalla rehace ese trozo mientras tanto, se busca otra vez el que quedó; cualquier otro error sale igual.
          for (let k = 0; b; k++) { try { await b.scrollIntoViewIfNeeded(); break; } catch (e) { if (k === 2 || !/not attached/.test(e.message)) throw e; b = await visible(re); } }
          await g.screenshot({ path: `${CAP}/${n}-${tam}.png` }); return !!b; };
        x = await nueva('Paola'); const g = await abrir(duena, `/panel/${H}/hoy?det=renta:${x.num}`);
        ok(await foto(g, 'panel-antes', g.getByRole('button', { name: 'Proponer entregarla hoy' })) && !(await visible(g.getByRole('button', { name: 'La recogió' }), 1)), `${tam} · panel: antes de su día ofrece proponerlo, sin «La recogió»`);
        await toca(g, 'Proponer entregarla hoy'); ok(await foto(g, 'panel-propuesta', g.getByText(/Le pediste a Paola entregarla antes/)), `${tam} · panel: espera su respuesta`);
        const k = await abrir(x.id, `/renta/${x.num}`); ok(await foto(k, 'cliente-propuesta', k.getByRole('button', { name: 'Sí, antes' })) && !!(await visible(k.getByText(/ya no se cancela gratis/))), `${tam} · cliente: ve qué cambia, con Sí y No`);
        await toca(k, 'Sí, antes'); ok(await foto(k, 'cliente-acepto', k.getByText(/Aceptaste que te la entreguen antes/)) && intacta(await est(x)), `${tam} · cliente: su sí queda y no se cobra nada`);
        await g.reload(); ok(await foto(g, 'panel-acepto', g.getByText(/aceptó que se la entregues antes/)), `${tam} · panel: ya la puede entregar`); await toca(g, 'La recogió');
        ok(await foto(g, 'panel-deshacer', g.getByRole('button', { name: 'Deshacer la entrega' })) && (await est(x)).queda === 5000, `${tam} · panel: entregada y cobrada, y se puede deshacer`);
        const m = await abrir(equipo, `/admin/transacciones?q=${x.num}`); ok(await foto(m, 'admin', m.getByRole('button', { name: 'Deshacer la entrega' })), `${tam} · Transacciones: el equipo también puede`); await m.context().close();
        { const o = await P.persona('Ayuda'); await P.equipoCon(H, o, ['ord']); const s = await abrir(o, `/panel/${H}/hoy?det=renta:${x.num}`);
          ok(await foto(s, 'panel-sin-permiso', s.getByText(/pídele al dueño/)) && !(await visible(s.getByRole('button', { name: 'Deshacer la entrega' }), 1)), `${tam} · panel: quien solo atiende pedidos ve a quién pedírselo, sin el botón`); await s.context().close(); }
        await toca(g, 'Deshacer la entrega'); await toca(g, 'Sí, deshacer y devolver todo'); ok(await foto(g, 'panel-deshecha', g.getByRole('button', { name: 'Proponer entregarla hoy' })), `${tam} · panel: queda apartada otra vez`);
        e = await est(x); await k.reload(); ok(await foto(k, 'cliente-deshecha', k.getByText(/Se deshizo la entrega/)) && e.queda === 0 && e.ret === 0, `${tam} · cliente: lee que se deshizo y que su dinero vuelve`, e);
        await panel(x, { que: 'cancelar' }); await k.reload(); ok(await foto(k, 'cliente-cancelada', k.getByText(/ya se devolvió/)) && !(await visible(k.getByText('No se cobró nada.'), 1)), `${tam} · cliente: cancelada después de deshacer, dice que lo cobrado ya se devolvió`);
        x = await entregada('Pilar'); await db.query(`update sim_intents set refunded_cents = 5000 where metadata->>'rental' = $1 and status = 'succeeded'`, [x.num]); await panel(x, { que: 'deshacer' }); await dia(x.num, 0);
        await g.goto(`${B}/panel/${H}/hoy?det=renta:${x.num}`); { const v = await foto(g, 'panel-no-volvio', g.getByText(/lo revisa To'Latino/)), b = await visible(g.getByRole('button', { name: 'La recogió' })); ok(v && !!b && await b.isDisabled(), `${tam} · panel: la devolución no salió, lo dice y «La recogió» espera`); }
        const w = await abrir(x.id, `/renta/${x.num}`); ok(await foto(w, 'cliente-no-volvio', w.getByText(/lo revisa To'Latino/)), `${tam} · cliente: lee que lo revisa To'Latino`); await w.context().close();
        await g.context().close(); await k.context().close();
      }
      ok(!errores.length, 'sin errores en el navegador', errores);
    }
  } finally {
    if (nav) await nav.close();
    await P.cerrarSesiones();
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones`);
  if (fallas) process.exit(1);
  console.log('OK s70-renta'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
