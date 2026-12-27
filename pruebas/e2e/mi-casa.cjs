// 23 dic (Hogar H-7 · docs/diseno/plan/hogar-7.md) · Mi casa: la base y el SERVIDOR real, en una transacción que se deshace.
//   1. Cada quien lo suyo: con el id de otra persona no se lee, no se escribe y no se quita nada; la base tampoco deja colgar un equipo de la casa de otro.
//   2. Topes y entradas malas: fechas imposibles, textos, costos; 40 equipos, 300 apuntes.
//   3. Recordatorios: uno por equipo, un aviso por ciclo, a su hora, sin salir con el interruptor o la preferencia apagados; «Ya lo hice» y «En 2 semanas» dos veces = una.
//   4. Historial y garantías: solo las citas de ESA casa y de ESA persona; la garantía es la copia de la cita, desde el día en que se terminó.
//   5. Quitar: el equipo y la casa apagan sus recordatorios; una casa con plan vivo no se quita; siempre queda una principal.
// Uso: node pruebas/e2e/mi-casa.cjs (con la base de pruebas/servir/base.sh)
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { cargar } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };

const cargarOP = (DB) => cargar('apps/web/lib/oficios-publico.ts', new Proxy({ './db': DB }, { has: (t, k) => k in t || String(k).startsWith('.'), get: (t, k) => t[k] ?? {} }));

// 6 · Dos a la vez, con dos conexiones de verdad y una persona propia de la prueba (se quita al terminar).
async function carreras() {
  const { Pool } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg')), P = new Pool({ connectionString: ENT.DBURL, max: 4 });
  const DB = { db: () => P, tx: async (f) => { const c = await P.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } } };
  const MC = cargar('apps/web/lib/mi-casa.ts', { './db': DB, './garantia-reclamo': cargar('apps/web/lib/garantia-reclamo.ts', { './db': DB, './plazo-negocio': {} }) }), OP = cargarOP(DB), U = (await P.query(`insert into users (phone, first_name) values ($1, 'Carrera') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(async (t, p) => (await P.query(t, p)).rows[0])])).rows[0].id;
  try {
    const D = (await P.query(`insert into user_addresses (user_id, street, zip) select $1, g || ' Race St', '18201' from generate_series(1, 2) g returning id::text`, [U])).rows.map((x) => x.id), b = { kind: 'casa', tenure: 'dueno' };
    const vivas = async () => (await P.query(`select id::text, is_default as def from user_homes where user_id = $1 and removed_at is null`, [U])).rows;
    const r = await Promise.all([1, 2, 3].map(() => OP.guardarCasa(U, { ...b, address: D[0] }))), L = await vivas();
    ok(r.every((x) => x.ok) && L.length === 1 && L[0].def, 'tres guardados a la vez de la misma dirección dejan una sola casa');
    const dos = await OP.guardarCasa(U, { ...b, address: D[1] });
    const [g, x] = await Promise.all([OP.guardarCasa(U, { ...b, address: D[0], beds: 4, mantener: true }), MC.quitarCasa(U, L[0].id)]), V = await vivas();
    ok(dos.ok && g.ok && x.ok && V.filter((y) => y.def).length === 1 && V.length <= 2, 'guardar mientras se quita: queda siempre una principal y nada revienta');
  } finally { for (const t of ['user_homes', 'user_addresses']) await P.query(`delete from ${t} where user_id = $1`, [U]); await P.query(`delete from users where id = $1`, [U]); await P.end(); }
}

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0;
  const conSp = async (f) => { const s = `mc_${++n}`; await C.query(`savepoint ${s}`); try { const r = await f(); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p)), v1 = async (t, p) => (await q(t, p)).rows[0], cod = async (t, p) => { try { await q(t, p); return 'pasó'; } catch (e) { return e.constraint || e.code; } };
  const DB = { db: () => ({ query: q }), tx: (f) => conSp(() => f(C)) };
  let prendido = 1, falla = false; const avisos = [];
  try {
    await C.query('begin');
    const MC = cargar('apps/web/lib/mi-casa.ts', { './db': DB, './garantia-reclamo': cargar('apps/web/lib/garantia-reclamo.ts', { './db': DB, './plazo-negocio': {} }) });
    const RC = cargar('apps/web/lib/recordatorios-casa.ts', { './db': DB, './mi-casa': MC, './config': { valor: async () => prendido, cfgSql: () => '10' }, './avisos': { avisar: async (u, tpl, vars, o) => { if (falla) return false; avisos.push({ u, tpl, vars, ...o }); } } });
    const [A, B] = (await q(`select id::text from users where not exists (select 1 from user_homes h where h.user_id = users.id) and status = 'active' and purged_at is null order by users.created_at, users.id limit 2`)).rows.map((x) => x.id);
    // El mediodía donde vive Ana (y la fecha de allá), a cualquier hora que corra la prueba.
    const pon = async (hora) => { const h = new Date().getUTCHours(), d = ((hora - h + 36) % 24) - 12; await q(`update cities set timezone = $1 where id = 'hzl'`, [d === 0 ? 'Etc/GMT' : `Etc/GMT${d > 0 ? '-' : '+'}${Math.abs(d)}`]); };
    await pon(13); await q(`update users set home_city_id = 'hzl', notif_prefs = '{}' where id = any($1::uuid[])`, [[A, B]]);
    const casa = async (u, def = true) => { const a = (await v1(`insert into user_addresses (user_id, street, zip) values ($1, '12 W Broad St', '18201') returning id::text`, [u])).id; return (await v1(`insert into user_homes (user_id, address_id, kind, tenure, is_default) values ($1, $2, 'casa', 'dueno', $3) returning id::text`, [u, a, def])).id; };
    const cA = await casa(A), cA2 = await casa(A, false), cB = await casa(B);
    const hoy = (await v1(`select hoy_de_persona($1)::text as h`, [A])).h, mas = async (d) => (await v1(`select ($1::date + $2::int)::text as h`, [hoy, d])).h;

    // 1 · Cada quien lo suyo.
    const e1 = await MC.guardarEquipo(A, cA, null, { kind: 'calefaccion', marca: 'Rheem', anio: 2019, garantia: '2030-05-01' });
    ok(e1.ok && (await MC.equiposDe(A, cA))[0].marca === 'Rheem', 'Ana guarda un equipo de su casa');
    ok(!(await MC.guardarEquipo(B, cA, null, { kind: 'aire' })).ok && !(await MC.guardarEquipo(B, cB, e1.id, { kind: 'aire' })).ok && !(await MC.guardarEquipo(A, cA2, e1.id, { kind: 'aire' })).ok, 'nadie agrega en casa ajena, ni edita el equipo de otra persona o de otra casa');
    ok(!(await MC.equiposDe(B, cA)).length && !(await MC.miCasa(B, cA)) && !(await MC.historialCasa(B, cA)) && !(await MC.apuntes(B, cA)) && !(await MC.garantiasVivas(B, cA)).length && !(await RC.recordatoriosCasa(B, cA)).length, 'con el id de Ana, Beto no lee nada');
    ok(!(await MC.quitarEquipo(B, e1.id)) && !(await MC.quitarCasa(B, cA)).ok && !(await MC.anotar(B, cA, { fecha: hoy, que: 'Algo' })).ok, 'ni quita ni anota');
    await C.query('savepoint llave'); const col = await (async () => { try { await C.query(`insert into home_equipment (user_id, home_id, kind) values ($1, $2, 'aire')`, [B, cA]); await C.query('set constraints all immediate'); return 'pasó'; } catch (e) { return e.constraint; } })(); await C.query('rollback to savepoint llave');
    ok(col === 'home_equipment_su_casa', 'la base tampoco deja un equipo de Beto en la casa de Ana');
    ok((await MC.misCasas(A)).length === 2 && (await MC.misCasas(A))[0].id === cA && (await MC.misCasas(A))[0].equipos === 1, 'sus casas, la principal primero');
    ok(!(await MC.misCasas("x' or 1=1")).length && !(await MC.miCasa(A, 'nada')), 'un id con otra forma no llega a la base');

    // 1b · Guardar y elegir la casa (lib/oficios-publico.ts, la misma función de «Tu casa» al pedir).
    const OP = cargarOP(DB), dirDe = async (h) => (await v1(`select address_id::text as a from user_homes where id = $1`, [h])).a, prin = async (u = A) => (await q(`select id::text from user_homes where user_id = $1 and is_default and removed_at is null`, [u])).rows.map((x) => x.id).join();
    const basica = { kind: 'casa', tenure: 'inq' }, d2 = await dirDe(cA2);
    await conSp(async () => {
      ok((await OP.guardarCasa(A, { ...basica, address: d2, beds: 3, mantener: true })).ok && (await prin()) === cA && (await MC.miCasa(A, cA2)).beds === 3, 'editar la que no es principal no cambia la principal');
      ok((await OP.guardarCasa(A, { ...basica, address: d2 })).ok && (await prin()) === cA2, 'desde la hoja «Tu casa», la que se guarda queda de principal, como siempre');
      ok((await OP.elegirCasa(A, cA)) && (await prin()) === cA && !(await OP.elegirCasa(B, cA)) && !(await OP.guardarCasa(B, { ...basica, address: d2 })).ok, 'elegir deja una sola principal; con lo de otra persona, nada');
      await q(`update user_homes set is_default = false where user_id = $1`, [A]);
      ok((await OP.guardarCasa(A, { ...basica, address: d2, mantener: true })).ok && (await prin()) === cA2, 'si no había principal, la guardada lo es');
      await q(`with a as (insert into user_addresses (user_id, street, zip) select $1, g || ' Vine St', '18201' from generate_series(1, 8) g returning id) insert into user_homes (user_id, address_id, kind, tenure) select $1, id, 'casa', 'dueno' from a`, [A]);
      const otra = (await v1(`insert into user_addresses (user_id, street, zip) values ($1, '99 Vine St', '18201') returning id::text`, [A])).id;
      ok((await OP.guardarCasa(A, { ...basica, address: d2, beds: 2, mantener: true })).ok && !(await OP.guardarCasa(A, { ...basica, address: otra })).ok && (await prin()) === cA2, 'con 10 casas se edita, no se agrega otra, y la principal sigue');
      await q(`update user_addresses set removed_at = now() where id = $1`, [d2]);
      ok(!(await OP.guardarCasa(A, { ...basica, address: d2 })).ok && !(await OP.elegirCasa(A, cA2)) && (await prin()) === cA2, 'con la dirección borrada no se guarda ni se elige, y no se toca nada');
      throw new Error('deshacer');
    }).catch((e) => { if (e.message !== 'deshacer') throw e; });

    // 2 · Entradas malas y topes.
    for (const [p, m] of [[{ kind: 'nave' }, 'un tipo que no existe'], [{ kind: 'otro' }, '«Otro» sin nombre'], [{ kind: 'aire', anio: 1800 }, 'un año imposible'], [{ kind: 'aire', garantia: '2026-02-31' }, 'una fecha que no existe'], [{ kind: "x'--" }, 'un tipo con otra forma'], [{}, 'nada']]) if ((await MC.guardarEquipo(A, cA, null, p)).ok) throw new Error('ASSERT entra ' + m);
    for (const [p, m] of [[{ fecha: await mas(1), que: 'Futuro' }, 'mañana'], [{ fecha: hoy, que: ' ' }, 'sin texto'], [{ fecha: hoy, que: 'Caro', costo: '9999999.99' }, 'un costo imposible'], [{ fecha: hoy, que: 'Raro', costo: '1.2.3' }, 'un costo que no es número'], [{ fecha: hoy, que: 'Ajeno', equipo: cB }, 'un equipo que no es de la casa']]) if ((await MC.anotar(A, cA, p)).ok) throw new Error('ASSERT entra ' + m);
    ok(true, 'lo que no vale se rechaza con su mensaje (11 casos)');
    const s1 = await MC.anotar(A, cA, { fecha: hoy, que: 'Cambié\u202e el filtro', costo: '24,99', equipo: e1.id });
    const ap = await MC.apuntes(A, cA);
    ok(s1.ok && ap.filas[0].que === 'Cambié el filtro' && ap.filas[0].costo === 2499 && ap.filas[0].equipo === e1.id, '«Lo hice yo» queda con su costo y su equipo (sin caracteres raros)');
    await q(`insert into home_services (user_id, home_id, done_on, what) select $1, $2, $3::date - g / 3, 'Relleno' from generate_series(1, 299) g`, [A, cA, hoy]);
    ok(!(await MC.anotar(A, cA, { fecha: hoy, que: 'Uno más' })).ok, 'el tope de apuntes se respeta');
    let cur = null, vistos = new Set(), pag = 0; do { const p = await MC.apuntes(A, cA, cur); p.filas.forEach((x) => vistos.add(x.id)); cur = p.sigue; pag++; } while (cur && pag < 60);
    ok(vistos.size === 300 && pag === 30, 'el cursor enseña los 300 sin repetir ni saltar (varios del mismo día)');
    ok(!(await MC.quitarApunte(B, s1.id)) && (await MC.quitarApunte(A, s1.id)) && !(await MC.apuntes(A, cA)).filas.some((x) => x.id === s1.id), 'solo Ana quita lo suyo');
    await q(`insert into home_equipment (user_id, home_id, kind) select $1, $2, 'estufa' from generate_series(1, 40)`, [A, cA2]);
    ok(!(await MC.guardarEquipo(A, cA2, null, { kind: 'aire' })).ok, 'el tope de equipos se respeta');

    // 3 · Recordatorios.
    ok(!(await RC.crearRecordatorio(A, cA, { que: 'Tarde', fecha: await mas(-1) })).ok && !(await RC.crearRecordatorio(B, cA, { que: 'Ajeno', fecha: hoy })).ok && !(await RC.crearRecordatorio(B, cB, { que: '', fecha: hoy, equipo: e1.id })).ok, 'ni con fecha pasada, ni en casa ajena, ni con el equipo de otra persona');
    const r1 = await RC.crearRecordatorio(A, cA, { que: '', fecha: hoy, equipo: e1.id }), r1b = await RC.crearRecordatorio(A, cA, { que: '', fecha: hoy, equipo: e1.id, cada: 6 });
    let R = await RC.recordatoriosCasa(A, cA);
    ok(r1.ok && r1b.id === r1.id && R.length === 1 && R[0].cada === 6 && R[0].titulo.es === 'Revisar la calefacción' && R[0].toca, 'dos toques = un recordatorio por equipo; la tarea sale de la tabla');
    const nA = async () => (await v1(`select count(*)::int as n from home_reminders where user_id = $1`, [A])).n, antesA = await nA();
    ok(!(await RC.recordatoriosCasa(B, cA)).length && !(await RC.crearRecordatorio(B, cA, { que: '', fecha: hoy, equipo: e1.id })).ok && (await nA()) === antesA, 'con la casa y el equipo de Ana, Beto no lee sus recordatorios ni le crea uno');
    ok(!(await MC.guardarEquipo(A, cA2, e1.id, { kind: 'aire' })).ok && (await RC.recordatoriosCasa(A, cA)).length === 1, 'un cambio que no entra no apaga su recordatorio');
    falla = true; await RC.barrerRecordatoriosCasa(); falla = false; ok(!avisos.length && (await v1(`select notified_cycle as n from home_reminders where id = $1`, [r1.id])).n === null, 'si el aviso no quedó, la marca vuelve (y no da vueltas sin fin)');
    prendido = 0; ok((await RC.barrerRecordatoriosCasa()) === 0 && !avisos.length, 'con el interruptor apagado no sale (ni gasta la marca)'); prendido = 1;
    await pon(4); ok(!(await RC.barrerRecordatoriosCasa()) && !avisos.length, 'a las 4 AM de su ciudad espera'); await pon(13);
    await RC.barrerRecordatoriosCasa(); await RC.barrerRecordatoriosCasa();
    const mios = avisos.filter((x) => x.u === A);
    ok(mios.length === 1 && mios[0].tpl === 'casa_recordatorio' && mios[0].href === `/cuenta/casas/${cA}?rec=${r1.id}&c=${R[0].ciclo}`, 'el barrido dos veces = un aviso, con su enlace');
    const ci = R[0].ciclo;
    ok(!(await RC.aplazar(B, r1.id, ci)) && !(await RC.yaLoHice(B, r1.id, ci)) && !(await RC.apagar(B, r1.id)) && !(await RC.buscarQuien(B, r1.id)), 'Beto no lo toca');
    ok((await RC.aplazar(A, r1.id, ci)) && !(await RC.aplazar(A, r1.id, ci)), '«En 2 semanas» dos veces = una'); R = await RC.recordatoriosCasa(A, cA);
    ok(R[0].aplazado === (await mas(14)) && !R[0].toca, 'queda aplazado 14 días');
    await q(`update home_reminders set snooze_until = $2::date where id = $1`, [r1.id, hoy]); await RC.barrerRecordatoriosCasa();
    ok(avisos.filter((x) => x.u === A).length === 2, 'al cumplirse el aplazamiento avisa otra vez');
    ok((await RC.yaLoHice(A, r1.id, ci)) && !(await RC.yaLoHice(A, r1.id, ci)), '«Ya lo hice» dos veces = una'); R = await RC.recordatoriosCasa(A, cA);
    ok(R[0].ciclo === ci + 1 && R[0].fecha === (await v1(`select ($1::date + interval '6 months')::date::text as f`, [hoy])).f, 'empieza de nuevo desde hoy');
    const p1 = await RC.crearRecordatorio(A, cA, { que: 'Sellar la entrada', fecha: hoy }); await q(`update users set notif_prefs = '{"casa": false}' where id = $1`, [A]);
    const antes = avisos.length; await RC.barrerRecordatoriosCasa(); ok(p1.ok && avisos.length === antes, 'con «Recordatorios de tu casa» apagado no le llega');
    ok((await RC.buscarQuien(A, r1.id)) === `/buscar?q=${encodeURIComponent('calefacción')}` && (await RC.buscarQuien(A, p1.id)).includes('Sellar'), '«Buscar quien lo haga» lleva al buscador con su palabra');
    ok((await RC.yaLoHice(A, p1.id, 0)) && (await v1(`select status from home_reminders where id = $1`, [p1.id])).status === 'hecho', 'el que no se repite queda hecho');
    ok((await MC.guardarEquipo(A, cA, e1.id, { kind: 'aire' })).ok && !(await RC.recordatoriosCasa(A, cA)).length, 'cambiar qué equipo es apaga la tarea del anterior');

    // 4 · Historial y garantías.
    const NEG = 'plomeria-rodriguez';
    let nc = 0; const cita = async (u, k, dias, st) => (await v1(`insert into operations (number, client_key, is_test, duration_min, pay_mode, business_id, user_id, city_id, kind, status, scheduled_at, done_at, details, total_cents) values ('C-MC' || $6, gen_random_uuid(), true, 60, 'local', $1, $2, 'hzl', 'appointment', $5, now() - make_interval(days => $4), case when $5 = 'done' then now() - make_interval(days => $4) end,
        jsonb_build_object('rubro', 'hogar', 'casa', jsonb_build_object('id', $3::text), 'svc', '{"es":"Destape","en":"Drain"}'::jsonb), 12000) returning id::text, number`, [NEG, u, k, dias, st, ++nc]));
    const o1 = await cita(A, cA, 10, 'done'), o2 = await cita(A, cA2, 11, 'done'), o3 = await cita(B, cA, 12, 'done'), o4 = await cita(A, cA, 400, 'done'), o5 = await cita(A, cA, 1, 'cancelled');
    for (const [o, m] of [[o1, 6], [o4, 12]]) await q(`insert into operation_warranties (operation_id, business_id, city_id, months, covers) values ($1, 'plomeria-rodriguez', 'hzl', $2, '{mano}')`, [o.id, m]);
    const H = await MC.historialCasa(A, cA), nums = H.filas.map((x) => x.numero);
    ok(nums.includes(o1.number) && nums.includes(o4.number) && ![o2, o3, o5].some((x) => x && nums.includes(x.number)), 'solo las citas de esa casa, de Ana y que no se cancelaron (ni una de Beto con el id de su casa)');
    const G = await MC.garantiasVivas(A, cA), g1 = G.find((x) => x.numero === o1.number);
    ok(g1 && g1.garantia.meses === 6 && !G.some((x) => x.numero === o4.number), 'la garantía viva sale y la vencida no');
    const debe = (await v1(`select ((o.done_at at time zone ci.timezone)::date + interval '6 months')::date::text as h from operations o join cities ci on ci.id = o.city_id where o.id = $1`, [o1.id])).h;
    ok(g1.garantia.hasta === debe && !('k' in H.filas[0]) && !('iso' in H.filas[0]), 'cuenta desde el día en que se terminó; al cliente no le llegan los campos internos');
    await q(`insert into operations (number, client_key, is_test, duration_min, pay_mode, business_id, user_id, city_id, kind, status, scheduled_at, done_at, details, total_cents) select 'C-MR' || g, gen_random_uuid(), true, 60, 'local', $1, $2, 'hzl', 'appointment', 'done', date_trunc('day', now()) - interval '50 days', now(), jsonb_build_object('rubro', 'hogar', 'casa', jsonb_build_object('id', $3::text)), 0 from generate_series(1, 25) g`, [NEG, A, cA]);
    cur = null; vistos = new Set(); pag = 0; do { const p = await MC.historialCasa(A, cA, cur); p.filas.forEach((x) => vistos.add(x.numero)); cur = p.sigue; pag++; } while (cur && pag < 20);
    ok(vistos.size === 27, 'el cursor del historial no repite ni salta con 25 citas a la misma hora');

    // 5 · Quitar.
    const e2 = await MC.guardarEquipo(A, cA, null, { kind: 'filtro' }), r2 = await RC.crearRecordatorio(A, cA, { que: '', fecha: hoy, equipo: e2.id });
    ok(r2.ok && (await MC.quitarEquipo(A, e2.id)) && !(await RC.recordatoriosCasa(A, cA)).length && !(await RC.crearRecordatorio(A, cA, { que: '', fecha: hoy, equipo: e2.id })).ok, 'quitar el equipo apaga su recordatorio y no deja crear otro');
    await RC.crearRecordatorio(A, cA, { que: 'Propio', fecha: hoy });
    await C.query('savepoint plan');
    await q(`insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, charge_day, first_visit_on, payment_method, home_id)
      select $1::bigint, $2, $3::uuid, 'hzl', (select min(id) from items), 4900, 1, 1, 600, 5, current_date + 7, 'pm_prueba123', $4::uuid`, [o1.id, NEG, A, cA]);
    const planEn = (h) => cod(`insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, charge_day, first_visit_on, payment_method, home_id)
      select $1::bigint, $2, $3::uuid, 'hzl', (select min(id) from items), 4900, 1, 1, 600, 5, current_date + 7, 'pm_prueba123', $4::uuid`, [o4.id, NEG, A, h]);
    ok((await planEn(cB)) === 'plan_casa_viva', 'un plan no nace en una casa ajena');
    const conPlan = await MC.quitarCasa(A, cA); await C.query('rollback to savepoint plan');
    ok(!conPlan.ok && /plan activo/.test(conPlan.msg.es), 'una casa con plan activo no se quita');
    await q(`update user_addresses set removed_at = now() where id = (select address_id from user_homes where id = $1)`, [cA2]);
    ok((await MC.misCasas(A)).find((x) => x.id === cA2).viva === false, 'la casa cuya dirección se borró lo dice'); await q(`update user_addresses set removed_at = null where id = (select address_id from user_homes where id = $1)`, [cA2]);
    ok((await MC.quitarCasa(A, cA)).ok && !(await q(`select 1 from home_reminders where home_id = $1 and status = 'activo'`, [cA])).rowCount && (await MC.misCasas(A))[0].def, 'quitar la casa apaga sus recordatorios y la otra queda de principal');
    ok(!(await MC.guardarEquipo(A, cA, null, { kind: 'aire' })).ok && !(await RC.crearRecordatorio(A, cA, { que: 'Nada', fecha: hoy })).ok && !(await MC.quitarCasa(A, cA)).ok, 'en una casa quitada ya no se guarda nada');
    ok((await planEn(cA)) === 'plan_casa_viva', 'ni en una casa quitada');
    const c360 = await MC.casas360(A);
    ok(c360.length === 2 && c360.some((x) => x.quitada) && !/Broad|Rheem/.test(JSON.stringify(c360)), 'el 360 del Super Admin: sus casas, sin la calle ni los equipos uno por uno');
    ok((await cod(`set local role tolatino_app`)) !== 'pasó' || (await cod(`delete from home_equipment where user_id = $1`, [A])) === '42501', 'la app no puede borrar filas');
    await C.query('rollback'); await carreras();
    console.log('MI-CASA: TODO VERDE');
  } catch (e) { console.error(e.message, e.stack?.split('\n')[1] ?? ''); process.exitCode = 1; } finally { await C.query('rollback').catch(() => {}); await C.end(); }
})();
