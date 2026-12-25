// Carril PAÍS, paquete E (decisión DI, 23 dic; docs/diseno/plan/interruptores-por-estado.md; migración 0787) · Cinco formas de vender se abren o se cierran por estado y ciudad.
//   1. La regla: hoy todas abiertas; sin fila, cerrada; manda el estado del negocio; la ciudad gana solo si es de ese estado.
//   2. Cada puerta, con las funciones REALES: con el negocio en un estado sin fila no nace nada, no se retiene nada y lo dice.
//   3. Lo que ya estaba en curso termina: una renta y una mesa pedidas antes de cerrar siguen hasta su final.
//   4. Cerrar mientras alguien aparta: el cambio espera a quien ya pasó la puerta.
//   5. La ficha y el buscador dejan de enseñarlo, y el panel lo dice.
//   6. Super Admin › Sistema › Flags: cerrar con motivo; queda en la auditoría con cuántas siguen; una ciudad de Pensilvania cierra solo ahí.
// Precondiciones propias: el estado de los negocios de la semilla que usa y las filas que toca vuelven a como estaban, pase lo que pase.
// Uso: DATABASE_URL=… node pruebas/e2e/formas-por-lugar.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), crypto = require('crypto');
const { chromium } = require('playwright');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { entrarComo } = require('../lib/negocio-nuevo.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const { Pool } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const B = ENT.B, TAG = crypto.randomBytes(3).toString('hex'), CAP = process.env.CAPTURAS_DIR || null;
process.exitCode = 1; // si se queda esperando algo que no llega, Node sale solo: que no salga en verde
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` → ${JSON.stringify(d).slice(0, 900)}`}`); } };
const N = { renta: 'hermanos-diaz-multiservicios', noche: 'la-terraza-night', evp: 'sabor-dominicano', auto: 'autos-el-cibao', fin: 'primer-carro-financiamiento', pro: 'bufete-almonte', salud: 'centro-medico-quisqueya', lay: 'boutique-yaritza', fiesta: 'salon-imperial' };
const FORMA = { renta: 'renta_deposito', noche: 'mesa_deposito', evp: 'mesa_deposito', auto: 'auto_financiamiento', fin: 'auto_financiamiento', pro: 'cita_video', salud: 'cita_video', lay: 'apartado_abonos', fiesta: 'fiesta_deposito' };
const clave = () => crypto.randomUUID(), pm = `pm_sim_visa_4242_${TAG}00`;
(async () => {
  const pool = new Pool({ connectionString: ENT.DBURL, max: 8 }), q = async (t, v) => (await pool.query(t, v)).rows, q1 = async (t, v) => (await q(t, v))[0];
  const sql = (t) => require('child_process').execFileSync('docker', ['exec', '-i', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: t }).toString().trim();
  const D = cargarApp('apps/web/lib/db.ts'), av = new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : async () => true) });
  const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': av }, L = (f) => cargarApp(`apps/web/lib/${f}.ts`, S);
  const estado = (n, e) => sql(`set session_replication_role = replica; update businesses set state = ${e ? `'${e}'` : 'null'} where id = '${N[n]}'`);
  const antes = sql(`select id || '=' || coalesce(state, '') from businesses where id in (${Object.values(N).map((x) => `'${x}'`).join(',')})`).split('\n').map((x) => x.split('='));
  // La tienda del plan (la única de la semilla con cuenta de cobro, como lay4r): el plan y la tarjeta encendidos y su filtro puesto, solo mientras dura la prueba.
  const layAntes = JSON.parse(sql(`select json_build_object('l', r.layaway, 'p', d.pay_card, 'f', array_to_string(b.filter_values, ',')) from businesses b join retail_settings r on r.business_id = b.id join delivery_settings d on d.business_id = b.id where b.id = '${N.lay}'`));
  sql(`update retail_settings set layaway = true where business_id = '${N.lay}'; update delivery_settings set pay_card = true where business_id = '${N.lay}'; update businesses set filter_values = array_append(array_remove(filter_values, 'layaway'), 'layaway') where id = '${N.lay}'`);
  const cuantos = sql(`select id || '=' || coalesce(stock_left::text, 'null') from items where business_id in ('${N.lay}', '${N.renta}') and removed_at is null`).split('\n').map((x) => x.split('='));
  const TEL = telefonoLibre('5705551');
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${TEL}', now(), 'Forma', '${TAG}', 'hzl', 'es', true)`);
  const U = sql(`select id from users where phone = '+1${TEL}'`), abierta = async (f, n) => (await q1(`select forma_abierta($1, $2) as v`, [f, n])).v;
  const mias = async () => Number((await q1(`select count(*)::int as n from operations where user_id = $1`, [U])).n);
  const retenido = () => sql(`select count(*) from payments p join operations o on o.id = p.operation_id where o.user_id = '${U}'`);
  try {
    console.log('\n1 · La regla');
    const h = await q1(`select count(*)::int as n, count(*) filter (where forma_abierta(f, b.id))::int as si from businesses b join cities c on c.id = b.city_id and coalesce(b.state, c.state) = 'PA', unnest(array['renta_deposito','auto_financiamiento','mesa_deposito','cita_video','apartado_abonos']) f`);
    ok(h.n > 0 && h.n === h.si, `en Pensilvania, las seis abiertas en todos los negocios (${h.si} de ${h.n})`);
    for (const k of Object.keys(N)) estado(k, null);
    estado('renta', 'NJ');
    ok(!(await abierta(FORMA.renta, N.renta)) && (await abierta(FORMA.noche, N.noche)), 'un negocio de Hazleton con su dirección en New Jersey, sin fila: cerrada para él y no para los demás');
    const c0 = await pool.connect();
    try {
      await c0.query('begin'); await c0.query('reset role').catch(() => undefined);
      await c0.query(`insert into formas_por_lugar (forma, state, abierta, reason) values ('renta_deposito', 'NJ', true, 'prueba')`);
      const v = async (n) => (await c0.query(`select forma_abierta('renta_deposito', $1) as v`, [n])).rows[0].v;
      ok(await v(N.renta), 'con una fila de New Jersey abierta, abierta');
      await c0.query(`insert into formas_por_lugar (forma, state, city_id, abierta, reason) values ('renta_deposito', 'PA', 'hzl', false, 'prueba')`);
      ok((await v(N.renta)) && !(await v(N.noche)), 'Hazleton cerrada: alcanza a los de Hazleton en Pensilvania, no al que está en New Jersey');
      await c0.query('savepoint s'); let e1 = null, e2 = null;
      await c0.query(`insert into formas_por_lugar (forma, state, city_id, abierta, reason) values ('renta_deposito', 'NJ', 'alw', true, 'prueba')`).catch((e) => { e1 = e; }); await c0.query('rollback to savepoint s');
      await c0.query(`update formas_por_lugar set state = 'NY' where state = 'NJ'`).catch((e) => { e2 = e; });
      ok(/no es de ese estado/.test(e1?.message ?? '') && /no se cambia/.test(e2?.message ?? ''), 'una ciudad con otro estado no entra, y una fila no se muda de lugar');
    } finally { await c0.query('rollback'); c0.release(); }

    console.log('\n2 · Las puertas');
    const cerradaMsg = (r) => r?.ok === false && /no está disponible en este estado/.test(r.msg?.es ?? '');
    const RE = L('rentas'), NO = L('noche-reservas'), EV = L('evento-privado'), VI = L('visitas-inm'), CP = L('citas-pro'), SP = L('salud-publico'), AP = L('apartados'), LAY = L('layaway'), FL = L('formas-lugar');
    estado('renta', null);
    const itR = sql(`select id from items where business_id = '${N.renta}' and module = 'renta' and sell and removed_at is null and deposit_cents > 0 order by id limit 1`), itN = sql(`select id from items where business_id = '${N.noche}' and svc_kind in ('mesa', 'vip') and deposit_cents > 0 and removed_at is null order by id limit 1`);
    const oR = await RE.opcionesRenta(N.renta, itR), bN = await NO.bookingNoche(N.noche, itN, U), nN = bN?.noches.find((x) => x.abre && x.slots.length && x.cupo > 1 && x.fecha > bN.noches[0].fecha);
    ok(!!oR?.dias.length && oR.tarjeta && !!nN && bN.dep > 0, 'abierta: la renta con depósito y la mesa con depósito se ofrecen');
    const fR = () => ({ negocio: N.renta, item: itR, dias: 1, recoger: oR.dias.at(-1).f, pm, visto: { total: 1e8, deposito: 1e8 }, clave: clave() }), fN = () => ({ svc: itN, noche: nN.fecha, llega: nN.slots[0], pax: 2, visto: { total: 1e8, deposito: 1e8, cover: 1e8, hr: false }, pm, clave: clave() });
    const r1 = await RE.apartarRenta(U, fR(), 'pruebas'), n1 = await NO.reservarNoche(U, N.noche, fN(), 'pruebas');
    ok(r1.ok && n1.ok, 'abierta: las dos se piden', { r1, n1 });
    const itL = sql(`select id from items where business_id = '${N.lay}' and shop_kind = 'plan' and sell and removed_at is null order by id limit 1`), regla = await LAY.reglaPlan(N.lay), plan = () => AP.apartar(U, { negocio: N.lay, lineas: [{ item: itL, qty: 1 }], dia: '', hora: 0, clave: clave(), visto: 1e8, plan: { pm, acepto: true, visto: { abono: 1e8, cuota: 1e8, regla } } }, 'pruebas');
    ok(!!(await LAY.reglaPlan(N.lay)), 'abierta: el plan de la tienda se ofrece');
    const l1 = await plan(); ok(l1.ok && sql(`select count(*) from layaway_plans p join operations o on o.id = p.operation_id where o.number = '${l1.numero}'`) === '1', 'abierta: el apartado con abonos nace', l1);
    const base = await mias(), ret = retenido();
    for (const k of Object.keys(N)) estado(k, 'NJ');
    ok((await RE.opcionesRenta(N.renta, itR)) === null && (await RE.apartarRenta(U, fR(), 'pruebas')).ok === false, 'cerrada: la renta con depósito no se ofrece ni se aparta');
    ok((await NO.bookingNoche(N.noche, itN, U)) === null && cerradaMsg(await NO.reservarNoche(U, N.noche, fN(), 'pruebas')), 'cerrada: la mesa con depósito tampoco, y dice por qué');
    const lista = sql(`select id from items where business_id = '${N.noche}' and svc_kind = 'lista' and removed_at is null order by id limit 1`);
    ok(!!lista && !!(await NO.bookingNoche(N.noche, lista, U)), 'la lista, sin depósito, sigue');
    ok((await EV.paginaEvp(N.evp, U)) === null && cerradaMsg(await EV.pedirEvp(U, N.evp, { fecha: '2027-03-06', m: 1140, horas: 3, personas: 30, occ: 'cumple', area: 'todo', menu: 'x', bud: '30', ext: [], clave: clave() }, 'pruebas')), 'el evento privado no se ofrece ni se pide');
    const precal = sql(`select id from items where business_id = '${N.fin}' and module = 'svc' and name->>'es' like 'Precalificaci%' and sell and removed_at is null limit 1`), pre = async () => { const bV = await VI.bookingVisita(N.fin, precal, null); return VI.pedirVisita(U, N.fin, { item: precal, hora: '1', que: bV?.item.que, visto: bV ? L('visitas-inm-comun').vistoDe(bV.item.copia) : null, clave: clave() }, 'pruebas'); };
    const vc = await pre(); estado('fin', null); const va = await pre(); estado('fin', 'NJ');
    ok(/ya no se puede pedir/.test(vc.msg?.es ?? '') && /Esa hora ya no está/.test(va.msg?.es ?? ''), 'precalificarse con un dealer: cerrada, no; abierta, llega hasta la hora', { vc, va });
    const sPro = sql(`select id from items where business_id = '${N.pro}' and (svc_attrs->>'rem')::boolean and sell and status = 'live' and removed_at is null order by id limit 1`), pro = (modo) => CP.enviarCitaPro(U, N.pro, { svc: sPro, con: 'any', i: 3, m: 1, modo, clave: clave() }, 'pruebas');
    const pv = await pro('video'), pt = await pro('telefono');
    ok(cerradaMsg(pv) && pt.ok === false && !cerradaMsg(pt), 'consulta profesional: por video no; por teléfono llega hasta la hora', { pv, pt });
    const sSal = sql(`select id from items where business_id = '${N.salud}' and svc_kind = 'tele' and sell and removed_at is null order by id limit 1`), tele = async () => JSON.stringify(await SP.saludPublico(N.salud, null)).includes(`"id":"${sSal}"`), tc = await tele(); estado('salud', null); const ta = await tele(); estado('salud', 'NJ');
    ok(ta && !tc, 'la cita de salud a distancia no se ofrece (su puerta en el servidor es del carril de Doctores)', { ta, tc });
    const l2 = await plan(); ok((await LAY.reglaPlan(N.lay)) === null && l2.ok === false, 'el apartado con abonos no se ofrece ni se toma');
    ok((await mias()) === base && retenido() === ret, 'nada nació y nada se retuvo en ninguna');
    // 0789 · Fiestas: cerrada, la fecha se pide igual y sin depósito; abierta, con el suyo.
    const FR = L('fiestas-reservas'), FP = L('fiestas-publico'), sF = sql(`select id from items where business_id = '${N.fiesta}' and coalesce(svc_kind, 'fijo') = 'paquete' and sell and status = 'live' and removed_at is null order by id limit 1`) || sql(`select id from items where business_id = '${N.fiesta}' and module = 'svc' and coalesce(svc_kind, 'fijo') not in ('visita', 'cotiza') and sell and status = 'live' and removed_at is null order by id limit 1`);
    // Un paquete puede venderse solo ciertos días («Sábado · 6 horas»): la fecha es de uno de los suyos.
    const diasF = JSON.parse(sql(`select coalesce(svc_attrs->'dias', '[]'::jsonb) from items where id = ${sF}`)), suDia = (d) => !diasF.length || diasF.includes(new Date(`${d}T12:00:00Z`).getUTCDay());
    const fie = async () => { const b = await FR.bookingFiesta(N.fiesta, sF, U), dia = Array.from({ length: 60 }, (_, i) => new Date(Date.parse(`${b.hoy}T12:00:00Z`) + (40 + i) * 864e5).toISOString().slice(0, 10)).find((d) => suDia(d) && !b.ocupadas.includes(d) && !b.tomadas[d]);
      return { b, f: (await FP.fiestaPublico(N.fiesta, U)).dep, r: await FR.pedirFecha(U, N.fiesta, { svc: sF, day: dia, m: 1080, e: 'quince', g: 30, visto: { total: 9999900, deposito: 9999900 }, qty: 1, horas: 4, donde: null, pm, clave: clave() }, 'pruebas', null) }; };
    const dF = (x) => (x.r.ok ? sql(`select o.deposit_cents || '/' || (select count(*) from payments p where p.operation_id = o.id) from operations o where o.number = '${x.r.numero}'`) : JSON.stringify(x.r));
    const f1 = await fie(); ok(f1.b.aj.dep === 0 && f1.f === 0 && dF(f1) === '0/0', 'cerrada: la fecha de la fiesta se pide sin depósito y no se retiene nada', { a: f1.b.aj.dep, f: f1.f, d: dF(f1) });
    estado('fiesta', null); const f2 = await fie(); ok(f2.b.aj.dep > 0 && f2.f === f2.b.aj.dep && /^[1-9]\d*\/1$/.test(dF(f2)), 'abierta: con su depósito retenido, como siempre', { a: f2.b.aj.dep, f: f2.f, d: dF(f2) }); estado('fiesta', 'NJ');
    // Lo pedido antes de cerrar termina con su depósito; y si se cierra mientras el banco verifica, la retención de ese envío se suelta al volver.
    const dF2 = sql(`select user_id from business_members where business_id = '${N.fiesta}' and kind = 'owner' and status = 'active' limit 1`), c2 = f2.r.ok ? await FR.responderFecha(N.fiesta, f2.r.numero, 'confirmar', dF2) : f2.r;
    ok(c2.ok && sql(`select o.status || '/' || (p.status in ('captured', 'succeeded', 'paid')) from operations o join payments p on p.operation_id = o.id where o.number = '${f2.r.numero}'`) === 'confirmed/true', 'cerrada: la que ya tenía depósito se confirma y lo cobra', { c2, p: sql(`select p.status from payments p join operations o on o.id = p.operation_id where o.number = '${f2.r.numero}'`) });
    const k3 = clave(), pm3 = `pm_sim_visa_3184_${TAG}00`, dia3 = f2.b.hoy && Array.from({ length: 60 }, (_, i) => new Date(Date.parse(`${f2.b.hoy}T12:00:00Z`) + (110 + i) * 864e5).toISOString().slice(0, 10)).find((d) => suDia(d) && !f2.b.ocupadas.includes(d) && !f2.b.tomadas[d]);
    const con3 = () => FR.pedirFecha(U, N.fiesta, { svc: sF, day: dia3, m: 1080, e: 'quince', g: 30, visto: { total: 9999900, deposito: 9999900 }, qty: 1, horas: 4, donde: null, pm: pm3, clave: k3 }, 'pruebas', null), viva = () => sql(`select coalesce(string_agg(status, ','), '') from payment_actions where base_idem like 'fiesta-${k3}-%'`);
    estado('fiesta', null); const v1 = await con3(), antes3 = viva(); estado('fiesta', 'NJ'); const v2 = await con3();
    ok(!v1.ok && antes3 === 'pendiente' && v2.ok && dF({ r: v2 }) === '0/0' && viva() === 'soltada', 'si se cierra mientras el banco verifica, nace sin depósito y aquella retención se suelta', { v1, antes3, v2, d: viva() });
    ok(sql(`select array_to_string(formas_a_la_vista('${N.fiesta}', 'NEG-FIESTA', array['deposit', 'visita']), ',')`) === 'visita', 'el buscador no lo cuenta como «aparta con depósito» donde está cerrada');
    ok((await FL.formasCerradas(N.lay)).length === 6, 'el panel de ese negocio sabe cuáles están cerradas');

    console.log('\n3 · Lo que ya estaba en curso termina');
    const due = async (n) => (await q1(`select user_id::text as id from business_members where business_id = $1 and kind = 'owner' and status = 'active' limit 1`, [n])).id;
    const can = await RE.rentaCliente(U, r1.numero, 'cancelar', undefined, clave());
    ok(can.ok, 'la renta apartada antes se maneja igual (se cancela desde la app)', can);
    const conf = await NO.responderMesa(N.noche, n1.numero, 'confirmar', await due(N.noche));
    ok(conf.ok && sql(`select status from operations where number = '${n1.numero}'`) === 'confirmed', 'la mesa pedida antes se confirma y cobra su depósito', conf);

    console.log('\n4 · Cerrar mientras alguien aparta');
    estado('renta', null);
    const a = await pool.connect(), b = await pool.connect();
    try {
      await a.query('begin'); const paso = (await a.query(`select forma_exigir('renta_deposito', $1) as v`, [N.renta])).rows[0].v;
      await b.query('begin'); let hecho = false;
      const cierra = b.query(`update formas_por_lugar set abierta = false, reason = 'prueba' where forma = 'renta_deposito' and state = 'PA' and city_id is null`).then(() => { hecho = true; });
      await new Promise((r) => setTimeout(r, 700)); const esperaba = !hecho;
      await a.query('commit'); await cierra;
      ok(paso && esperaba && hecho, 'el cambio espera a quien ya pasó la puerta, y sigue cuando termina');
      await a.query('begin'); const otra = a.query(`select forma_exigir('renta_deposito', $1) as v`, [N.renta]); let leyo = false; otra.then(() => { leyo = true; });
      await new Promise((r) => setTimeout(r, 700)); const espera2 = !leyo; await b.query('rollback'); ok(espera2 && (await otra).rows[0].v === true, 'y quien llega mientras se cambia espera y lee lo que quedó');
      await a.query('rollback');
    } finally { a.release(); b.release(); }

    console.log('\n5 · Lo que se enseña');
    const br = await chromium.launch(), err = [];
    try {
      const cx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: CAP ? 2 : 1, isMobile: true, hasTouch: true }), p = await cx.newPage(); p.on('pageerror', (e) => err.push(e.message));
      const texto = async (u, tab) => { await p.goto(B + u, { waitUntil: 'networkidle' }); if (tab) { await p.getByText(tab, { exact: true }).first().click(); await p.waitForTimeout(600); } return (await p.innerText('body')).replace(/\s+/g, ' '); };
      const ver = async (u, tab) => { const r = {}; for (const e of [null, 'NJ']) { for (const k of Object.keys(N)) estado(k, e); r[e ?? 'PA'] = await texto(u, tab); } return r; };
      const rN = await ver(`/n/${N.noche}`); ok(/DEPÓSITO \$|DEP[ÓO]SITO/i.test(rN.PA) && rN.PA !== rN.NJ && !/DEPÓSITO \$/i.test(rN.NJ), 'la ficha del local de noche ya no enseña la mesa con depósito');
      const rA = await ver(`/n/${N.auto}`); ok(rA.PA.includes('tasa y meses por escrito') && rA.PA.includes('CON ITIN') && !rA.NJ.includes('tasa y meses por escrito') && rA.NJ.includes('CON ITIN No'), 'la del dealer no ofrece financiamiento', { pa: rA.PA.slice(0, 700), nj: rA.NJ.slice(0, 200) });
      const rL = await ver(`/n/${N.lay}`, 'Productos'); ok(/ABONO \d/i.test(rL.PA) && !/ABONO \d/i.test(rL.NJ), 'la de la tienda no enseña el abono');
      const enBusca = async () => (await q(`select formas_a_la_vista(id, category_id, filter_values) as f, filter_values as g from businesses where id = $1`, [N.lay]))[0];
      const fb = await enBusca(); ok(!fb.f.includes('layaway') && fb.g.includes('layaway'), 'el buscador no lo cuenta como «layaway» y el negocio no pierde su filtro');
      const cat = async () => texto('/c/tiendas?f=layaway');
      const nom = sql(`select name from businesses where id = '${N.lay}'`), con = async () => (await cat()).includes(nom);
      const cj = await con(); estado('lay', null); const cp = await con(); ok(cp && !cj, `la lista de Tiendas con el filtro: sale en Pensilvania y no donde está cerrado (${cp}, ${cj})`);

      console.log('\n6 · Super Admin › Sistema › Flags');
      for (const k of Object.keys(N)) estado(k, null);
      const ca = await br.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: CAP ? 2 : 1 }), ad = await ca.newPage(); ad.on('pageerror', (e) => err.push(e.message));
      await entrarComo(ad, '5705550199'); await ad.goto(B + '/admin/sistema/flags'); await hidratado(ad.getByText('Rentas con depósito').first());
      if (CAP) await ad.screenshot({ path: path.join(CAP, 'formas-admin.png'), fullPage: true });
      ok((await ad.innerText('body')).includes('Financiamiento de autos') && (await ad.innerText('body')).includes('Apartado con abonos') && (await ad.innerText('body')).includes('Fiestas con depósito'), 'salen las seis, por estado y ciudad');
      const m = cargarApp('apps/web/lib/formas-lugar-admin.ts', S), st = { id: sql(`select id from users where phone = '+15705550199'`), ciudadesRol: [], puede: () => true };
      const cerrar = await m.formaCambiar(st, { forma: 'renta_deposito', estado: 'PA', ciudad: 'rdg', abierta: false, previo: true }, `prueba ${TAG}`);
      ok(cerrar.ok && (await abierta('renta_deposito', N.renta)), 'cerrar Reading no toca a Hazleton', cerrar);
      const au = sql(`select (after->>'en_curso') is not null and reason = 'prueba ${TAG}' and before->>'abierta' = 'sí' from audit_entries where action = 'sistema.forma_lugar' order by id desc limit 1`);
      ok(au === 't', 'queda en la auditoría, con el motivo y cuántas siguen en curso');
      ok(!(await m.formaCambiar(st, { forma: 'renta_deposito', estado: 'PA', ciudad: 'rdg', abierta: false, previo: true }, 'prueba')).ok, 'quien veía lo de antes no pisa el cambio');
      ok(!(await m.formaCambiar({ ...st, ciudadesRol: ['rdg'] }, { forma: 'renta_deposito', estado: 'PA', ciudad: null, abierta: false, previo: true }, 'prueba')).ok, 'quien tiene una ciudad no cambia el estado entero');
      const todo = await m.formaCambiar(st, { forma: 'renta_deposito', estado: 'PA', ciudad: 'rdg', abierta: true, previo: false }, `prueba ${TAG}`), cie = await m.formaCambiar(st, { forma: 'renta_deposito', estado: 'PA', ciudad: null, abierta: false, previo: true }, `prueba ${TAG}`);
      ok(todo.ok && cie.ok && sql(`select count(*) from formas_por_lugar where forma = 'renta_deposito' and state = 'PA' and abierta`) === '0', 'cerrar el estado cierra también la ciudad que tenía su propia decisión', { todo, cie });
      ok(!(await m.formaCambiar({ ...st, ciudadesRol: ['rdg'] }, { forma: 'renta_deposito', estado: 'PA', ciudad: 'rdg', abierta: true, previo: false }, 'prueba')).ok, 'y quien solo tiene esa ciudad no la abre por encima');
      const rep = fR(); const otraVez = await RE.apartarRenta(U, { ...rep, clave: sql(`select client_key from operations where number = '${r1.numero}'`) }, 'pruebas');
      ok(otraVez.ok && otraVez.numero === r1.numero, 'repetir lo ya apartado, con la forma cerrada, contesta lo mismo', otraVez);
      sql(`update formas_por_lugar set abierta = true, reason = 'Como estaba antes de los interruptores por estado (DI)' where forma = 'renta_deposito' and state = 'PA' and city_id is null`);
      ok((await m.formasAdmin({ ...st, ciudadesRol: ['rdg'] })).every((x) => x.lugares.every((l) => !l.ciudad || l.ciudad === 'rdg')), 'y ve solo sus ciudades');
      ok(!(await m.formaCambiar({ ...st, puede: () => false }, { forma: 'renta_deposito', estado: 'PA', ciudad: 'rdg', abierta: true, previo: false }, 'prueba')).ok, 'sin permiso, no');
      ok(err.length === 0, `sin errores en la página (${err.slice(0, 2).join(' | ')})`);
    } finally { await br.close(); }
  } finally {
    for (const [id, e] of antes) sql(`update businesses set state = ${e ? `'${e}'` : 'null'} where id = '${id}'`);
    sql(`update formas_por_lugar set abierta = true, updated_by = null, reason = 'Como estaba antes de los interruptores por estado (DI)' where forma = 'renta_deposito' and state = 'PA' and city_id is null`);
    sql(`set session_replication_role = replica; delete from formas_por_lugar where city_id is not null and reason like '%${TAG}'`);
    sql(`update retail_settings set layaway = ${layAntes.l} where business_id = '${N.lay}'; update delivery_settings set pay_card = ${layAntes.p} where business_id = '${N.lay}'; update businesses set filter_values = string_to_array('${layAntes.f}', ',') where id = '${N.lay}'`);
    // Lo que apartó esta prueba se cierra y sus unidades vuelven: otra prueba cuenta con ellas.
    sql(`update layaway_plans set status = 'cancelled' where operation_id in (select id from operations where user_id = '${U}'); update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${U}' and status in ('pending', 'confirmed', 'change_proposed'); ${cuantos.map(([i, n]) => `update items set stock_left = ${n} where id = ${i};`).join(' ')}`);
    await pool.end(); await D.db().end?.().catch(() => undefined);
  }
  console.log(`\n${checks - fallas}/${checks}${fallas ? ' · CON FALLOS' : ' · LISTO'}`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error('FALLO', e); process.exit(1); });
