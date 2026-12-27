// 21 dic (mandato D de Auto, D-4) · Recordatorios del carro y retiros nuevos: el SERVIDOR real (apps/web/lib/recordatorios-veh.ts, vehiculos.ts y
// retiros.ts), cargado con pruebas/lib/ts-servidor.cjs, todo en UNA transacción que se deshace al final. Reglas de docs/diseno/plan/auto-d.md:
//   9. Una vez por ciclo; el interruptor del Super Admin, la pref «veh», el aplazamiento y la hora local; por índice y con tope por corrida; nunca
//      a una cuenta que no está activa (cambio 9).
//  10. «Ya lo hice» reinicia desde hoy (y el millaje si lo da); «No me avises» lo apaga; nada de eso lo hace otra persona; dos «Ya lo hice» con el
//      mismo ciclo = un solo reinicio.
//  11. Retiro: la línea base no avisa; un aviso por vehículo y carga, nunca dos por la misma campaña; «Mercedes-Benz» y «F-150» cruzan con NHTSA.
// Uso: PRUEBAS_DB_CONT=tld4-db PRUEBAS_DB_PUERTO=5438 node pruebas/e2e/veh-recordatorios.cjs
const path = require('path');
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const tel = require('../lib/telefono-libre.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  let sp = 0;
  const conSp = async (f) => { const n = `vr_${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p));
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const tx = (f) => conSp(() => f(C));
  const B = { db: () => ({ query: q }), tx };
  const CFG = { cfgSql: (k) => `cfg_int('${k}')`, valor: async (k) => Number((await v1(`select cfg_int($1) as v`, [k])).v),
    valores: async (...ks) => { const o = {}; for (const k of ks) o[k] = Number((await v1(`select cfg_int($1) as v`, [k])).v); return o; } };
  // avisar(): la bandeja de verdad tiene su prueba; aquí se anota cada llamada y se respeta la llave unaVez como notif_once.
  const avisos = [], once = new Set();
  const AV = { avisar: async (u, tpl, vars, o) => { const k = o?.unaVez ? `${o.unaVez}:${u}` : null; if (k && once.has(k)) return true; if (k) once.add(k); avisos.push({ u, tpl, vars, o }); return true; } };
  const comun = cargar('apps/web/lib/catalogo-auto-comun.ts'), RTS = cargar('apps/web/lib/retiros.ts', { './db': B });
  const VH = cargar('apps/web/lib/vehiculos.ts', { './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './db': B, './catalogo-auto-comun': comun, './autos-comun': cargar('apps/web/lib/autos-comun.ts') });
  const RV = cargar('apps/web/lib/recordatorios-veh.ts', { './db': B, './config': CFG, './avisos': AV, './catalogo-auto-comun': comun, './retiros': RTS, './vehiculos': VH });
  const NEG = 'llantera-el-cibao';
  try {
    await C.query('begin');
    // Una ciudad de prueba con la hora local que pide cada caso (Etc/GMT±N): así la ventana de la hora no depende de cuándo corre la prueba.
    const hUtc = Number((await v1(`select extract(hour from now() at time zone 'UTC')::int as h`)).h);
    const zona = (local) => { const off = ((local - hUtc + 36) % 24) - 12; return off === 0 ? 'Etc/GMT' : off > 0 ? `Etc/GMT-${off}` : `Etc/GMT+${-off}`; };
    await q(`insert into cities select (jsonb_populate_record(null::cities, to_jsonb(c) || jsonb_build_object('id', 'zvr', 'name', 'Zona Recordatorios', 'timezone', $1::text, 'status', 'off'))).* from cities c where c.id = 'hzl'`, [zona(12)]);
    const usuario = async (nombre) => {
      const t = await tel.telNuevo((x, p) => v1(x, p));
      await q(`delete from otp_codes where phone = $1`, [t]);
      return (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'zvr', true) returning id::text as id`, [t, nombre])).id;
    };
    const ana = await usuario('Ana'), beto = await usuario('Beto');
    const a1 = await VH.agregar(ana, { year: 2018, make: 'toyota', model: 'Corolla', size: 'c', mileage: 40000 }), b1 = await VH.agregar(beto, { year: 2019, make: 'mercedes', model: 'C-Class', size: 'c', mileage: 10000 });
    ok(a1.ok && b1.ok, 'Ana y Beto tienen su vehículo');
    const hoy = (await v1(`select (now() at time zone $1)::date::text as d`, [zona(12)])).d;
    let n = 0;
    const cita = async (u, veh, svc) => (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, done_at, details, subtotal_cents, total_cents, pay_mode, client_key, vehicle_id, is_test)
        values ($1, 'appointment', 'zvr', $2, $3, 'done', 'done', now() - interval '2 hours', now(), $4::jsonb, 5000, 5000, 'local', gen_random_uuid(), $5::uuid, true) returning id::text as id, number`,
      [`C-8${String(Date.now() % 1e7)}${++n}`, NEG, u, JSON.stringify({ svc: { es: svc, en: svc }, rubro: 'auto', veh: { id: veh, mi: 40000 } }), veh]));
    const recs = (u, veh) => q(`select id::text, kind, title->>'es' as t, due_on::text as d, due_miles as mi, every_months as m, every_miles as emi, cycle, status, next_check_on::text as nx, notified_cycle as nc from vehicle_reminders where user_id = $1 and vehicle_id = $2::uuid order by kind, title->>'es'`, [u, veh]).then((r) => r.rows);

    parte('1. Nacen al entregar: el servicio con intervalo y lo rechazado del estimado (título copiado)');
    const c1 = await cita(ana, a1.id, 'Cambio de aceite y filtro');
    await q(`insert into vehicle_odometer (user_id, vehicle_id, city_id, miles, source, operation_id) values ($1, $2::uuid, 'zvr', 41000, 'taller', $3::bigint)`, [ana, a1.id, c1.id]);
    const e = await v1(`insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents) values ($1::bigint, 'zvr', 1, 'answered', 9500, 600, 0, 0) returning id::text as id`, [c1.id]);
    for (const [t, urg, dec] of [['Frenos traseros', 'now', 'no'], ['Amortiguadores', 'soon', 'no'], ['Alineación', 'later', 'no'], ['Filtro de aire', 'soon', 'ok']])
      await q(`insert into estimate_lines (estimate_id, operation_id, urgency, title, why, parts_cents, labor_hours, is_extra, decision, decided_at) values ($1::bigint, $2::bigint, $3, $4::jsonb, '{"es":"Gastado","en":"Worn"}', 1000, 1, false, $5, now())`,
        [e.id, c1.id, urg, JSON.stringify({ es: t, en: t }), dec]);
    await tx((c) => RV.alEntregar(c, c1.id));
    let L = await recs(ana, a1.id);
    const ac = L.find((x) => x.kind === 'aceite');
    const cfg = await CFG.valores('veh_int_aceite_m', 'veh_int_aceite_mi');
    ok(ac && ac.d === RV.sumarMeses(hoy, cfg.veh_int_aceite_m) && ac.mi === 41000 + cfg.veh_int_aceite_mi && ac.m === cfg.veh_int_aceite_m, `aceite: ${ac?.d} o ${ac?.mi} mi (lo que llegue primero, desde la lectura del taller)`);
    const rc = L.filter((x) => x.kind === 'recomendado').map((x) => `${x.t}:${x.d}`).sort().join('|');
    const mas = (d) => new Date(Date.parse(`${hoy}T12:00:00Z`) + d * 864e5).toISOString().slice(0, 10);
    ok(rc === [`Alineación:${mas(90)}`, `Amortiguadores:${mas(30)}`, `Frenos traseros:${mas(14)}`].join('|'), `lo rechazado: ahora 14, pronto 30, puede esperar 90 días; lo aprobado no (${rc})`);
    ok(L.every((x) => x.nx), 'todos con su next_check_on (el índice del barrido)');
    await tx((c) => RV.alEntregar(c, c1.id));
    const c2 = await cita(ana, a1.id, 'Cambio de aceite sintético');
    await tx((c) => RV.alEntregar(c, c2.id));
    L = await recs(ana, a1.id);
    ok(L.filter((x) => x.kind === 'aceite').length === 1 && L.find((x) => x.kind === 'aceite').cycle === 2 && L.filter((x) => x.kind === 'recomendado').length === 3, 'otra entrega: un solo aceite activo (reinicia el ciclo) y las líneas no se duplican');
    const c3 = await cita(ana, a1.id, 'Reparación de fuga de aceite');
    await tx((c) => RV.alEntregar(c, c3.id));
    ok((await recs(ana, a1.id)).length === L.length, 'un servicio sin intervalo (fuga de aceite) no crea recordatorio');
    ok(RV.tipoServicio('inspeccion_estatal', 'NEG-AUTO-36', 'insp', null) === 'inspeccion' && RV.tipoServicio('rotacion_de_llantas', 'NEG-AUTO-13', 'fijo', null) === 'rotacion' && RV.tipoServicio('reparacion_de_fuga_de_aceite', 'NEG-AUTO-01', 'fijo', null) === null,
      'el tipo sale de la plantilla del catálogo (inspección de PA, rotación; la fuga no)');

    parte('2. El barrido: una vez por ciclo, por índice, interruptor, pref, hora y cuentas');
    const id = L.find((x) => x.kind === 'aceite').id;
    await q(`update vehicle_reminders set next_check_on = $2::date - 1 where id = $1::uuid`, [id, hoy]);
    const interruptor = (v) => q(`insert into platform_config (key, value) values ('veh_recordatorios', $1::jsonb) on conflict (key) do update set value = excluded.value`, [String(v)]);
    await interruptor(0);
    ok((await RV.barrerRecordatoriosVeh()) === 0 && (await v1(`select notified_cycle as n from vehicle_reminders where id = $1::uuid`, [id])).n === null, 'interruptor apagado: no reclama nada (lo lee antes)');
    await interruptor(1);
    await q(`update cities set timezone = $1 where id = 'zvr'`, [zona(3)]);
    await RV.barrerRecordatoriosVeh();
    ok((await v1(`select notified_cycle as n from vehicle_reminders where id = $1::uuid`, [id])).n === null && !avisos.length, 'a las 3 AM de su ciudad no sale (ni gasta la marca)');
    await q(`update cities set timezone = $1 where id = 'zvr'`, [zona(12)]);
    avisos.length = 0;
    await RV.barrerRecordatoriosVeh();
    const a = avisos.filter((x) => x.u === ana);
    ok(a.length === 1 && a[0].tpl === 'veh_recordatorio' && a[0].o.unaVez === `veh_rec:${id}:2:0` && a[0].o.href === `/cuenta/vehiculos/${a1.id}?rec=${id}&c=2`, `un aviso con su llave por ciclo (${a[0]?.o?.unaVez})`);
    const r1 = await v1(`select notified_cycle as n, next_check_on as nx from vehicle_reminders where id = $1::uuid`, [id]);
    ok(r1.n === 2 && r1.nx === null, 'reclamado: marca el ciclo y sale del índice');
    await VH.registrarMillaje(null, { userId: ana, vehiculo: a1.id }, 60000, 'user');
    avisos.length = 0;
    await RV.barrerRecordatoriosVeh();
    ok(!avisos.some((x) => x.u === ana) && (await v1(`select next_check_on as nx from vehicle_reminders where id = $1::uuid`, [id])).nx === null, 'una lectura nueva no lo devuelve al barrido: no sale dos veces en el ciclo');
    // pref apagada: se reclama (sale del índice) pero no se avisa
    const r2 = L.find((x) => x.t === 'Frenos traseros').id;
    await q(`update users set notif_prefs = coalesce(notif_prefs, '{}'::jsonb) || '{"veh": false}' where id = $1`, [ana]);
    await q(`update vehicle_reminders set next_check_on = $2::date where id = $1::uuid`, [r2, hoy]);
    avisos.length = 0; await RV.barrerRecordatoriosVeh();
    ok(!avisos.some((x) => x.u === ana) && (await v1(`select notified_cycle as n from vehicle_reminders where id = $1::uuid`, [r2])).n === 0, 'con «Recordatorios de tu carro» apagado no le llega');
    await q(`update users set notif_prefs = notif_prefs - 'veh' where id = $1`, [ana]);
    // cuenta fusionada: no le llega
    const r3 = L.find((x) => x.t === 'Amortiguadores').id;
    await q(`update users set status = 'merged' where id = $1`, [ana]);
    await q(`update vehicle_reminders set next_check_on = $2::date where id = $1::uuid`, [r3, hoy]);
    avisos.length = 0; await RV.barrerRecordatoriosVeh();
    ok(!avisos.some((x) => x.u === ana), 'una cuenta fusionada no recibe recordatorios');
    await q(`update users set status = 'active' where id = $1`, [ana]);
    // tope por corrida
    await q(`insert into vehicle_reminders (user_id, vehicle_id, city_id, kind, title, due_on, next_check_on) select $1, $2::uuid, 'zvr', 'propio', '{"es":"Tope","en":"Cap"}', $3::date, $3::date from generate_series(1, ${RV.POR_CORRIDA + 5})`, [beto, b1.id, hoy]);
    const nT = await RV.barrerRecordatoriosVeh();
    ok(nT === RV.POR_CORRIDA, `tope por corrida: ${nT} de ${RV.POR_CORRIDA + 5}`);
    await q(`update vehicle_reminders set status = 'apagado' where user_id = $1 and kind = 'propio'`, [beto]);

    parte('3. Las acciones: Ya lo hice (con su ciclo), En 2 semanas, No me avises, Reservar; nada lo hace otra persona');
    ok(!(await RV.yaLoHice(beto, id, 2)) && !(await RV.aplazar(beto, id, 2)) && !(await RV.apagar(beto, id)) && (await RV.reservar(beto, id)) === null && (await RV.recordatoriosDe(beto, a1.id)) === null, 'Beto no toca ni ve los recordatorios de Ana');
    const [h1, h2] = [await RV.yaLoHice(ana, id, 2, 61000), await RV.yaLoHice(ana, id, 2, 61000)];
    const rh = await v1(`select cycle, due_on::text as d, due_miles as mi, status, notified_cycle as n, next_check_on::text as nx from vehicle_reminders where id = $1::uuid`, [id]);
    ok(h1 && !h2 && rh.cycle === 3, `dos «Ya lo hice» del mismo ciclo = un solo reinicio (ciclo ${rh.cycle})`);
    ok(rh.d === RV.sumarMeses(hoy, cfg.veh_int_aceite_m) && rh.mi === 61000 + cfg.veh_int_aceite_mi && rh.n === null && rh.nx, `reinicia desde hoy y desde el millaje que dio (${rh.d}, ${rh.mi} mi)`);
    ok((await v1(`select mileage from user_vehicles where id = $1::uuid`, [a1.id])).mileage === 61000, 'el millaje del vehículo sube');
    // Revisión de D (hallazgo 2): «En 2 semanas» solo en lo que ya toca y en el ciclo que la persona vio.
    ok(!(await RV.aplazar(ana, id, 3)), 'En 2 semanas sobre uno que aún no toca (recién reiniciado): no se aplaza');
    await q(`update vehicle_reminders set next_check_on = $2::date where id = $1::uuid`, [id, hoy]);
    ok(!(await RV.aplazar(ana, id, 2)), 'En 2 semanas desde el aviso viejo (ciclo 2, ya reiniciado): no programa un «Ya toca» falso');
    ok(await RV.aplazar(ana, id, 3), 'En 2 semanas sobre el que ya toca, en su ciclo');
    ok(!(await RV.aplazar(ana, id, 3)), 'ya aplazado (todavía no vuelve a tocar): otro toque no lo mueve');
    const ra = await v1(`select snooze_until::text as s, next_check_on::text as nx from vehicle_reminders where id = $1::uuid`, [id]);
    ok(ra.s === mas(14) && ra.nx === mas(14), `aplazado al ${ra.s}`);
    await q(`update vehicle_reminders set snooze_until = $2::date, next_check_on = $2::date where id = $1::uuid`, [id, hoy]);
    avisos.length = 0; await RV.barrerRecordatoriosVeh();
    ok(avisos.filter((x) => x.u === ana).length === 1 && avisos.find((x) => x.u === ana).o.unaVez === `veh_rec:${id}:3:${hoy}`, 'tras el aplazamiento sale otra vez, con otra llave (el ciclo y la fecha)');
    const href = await RV.reservar(ana, id);
    ok(href === `/n/${NEG}`, `Reservar va al último negocio, sin la línea ni su precio (${href})`);
    ok(await RV.apagar(ana, id) && (await v1(`select status from vehicle_reminders where id = $1::uuid`, [id])).status === 'apagado' && !(await RV.yaLoHice(ana, id, 3)), 'No me avises lo apaga (y ya no se reinicia)');
    const lin = (await v1(`select id::text from estimate_lines where operation_id = $1::bigint and title->>'es' = 'Alineación'`, [c1.id])).id;
    await q(`update vehicle_reminders set status = 'apagado' where source_line_id = $1::bigint`, [lin]);
    ok((await RV.recordarmelo(ana, lin)).ok && (await v1(`select status from vehicle_reminders where source_line_id = $1::bigint`, [lin])).status === 'activo', 'Recordármelo vuelve a activar lo recomendado');
    ok(!(await RV.recordarmelo(beto, lin)).ok, 'Beto no puede Recordármelo una línea de Ana');
    const p1 = await RV.crearPropio(ana, a1.id, { que: 'Plumas del limpiaparabrisas', fecha: mas(60), cadaMeses: 12 });
    ok(p1.ok && !(await RV.crearPropio(ana, a1.id, { que: 'x' })).ok && !(await RV.crearPropio(ana, a1.id, { que: 'Sin fecha' })).ok && !(await RV.crearPropio(beto, a1.id, { que: 'Ajeno', fecha: mas(5) })).ok,
      'Nuevo recordatorio: valida (qué, fecha o millas) y solo en su vehículo');

    parte('3b. Revisión de D (hallazgo 0) · corregir el millaje hacia abajo retira las lecturas mayores (el dedazo del taller no manda para siempre)');
    const a2 = await VH.agregar(ana, { year: 2020, make: 'toyota', model: 'Camry', size: 'c', mileage: 85000 });
    const pm = await RV.crearPropio(ana, a2.id, { que: 'Cambio de aceite (propio)', fecha: mas(180), millas: 90000 });
    await VH.registrarMillaje(null, { userId: ana, vehiculo: a2.id }, 850000, 'user'); // el dedazo: 850000 por 85000
    const nxAlto = (await v1(`select next_check_on::text as nx from vehicle_reminders where id = $1::uuid`, [pm.id])).nx;
    ok(pm.ok && (await v1(`select mileage from user_vehicles where id = $1::uuid`, [a2.id])).mileage === 850000 && nxAlto && nxAlto <= mas(1), `con 850000 mi el recordatorio de 90000 «ya toca» (${nxAlto})`);
    const ed = await VH.editar(ana, a2.id, { year: 2020, make: 'toyota', model: 'Camry', size: 'c', mileage: 85000 });
    const od = await q(`select miles, removed_at is not null as fuera from vehicle_odometer where vehicle_id = $1::uuid order by id`, [a2.id]);
    ok(ed.ok && od.rows.filter((x) => x.miles === 850000).every((x) => x.fuera) && od.rows.filter((x) => !x.fuera).every((x) => x.miles <= 85000) && od.rows.length === 3,
      `Editar a 85000: la lectura de 850000 queda retirada (removed_at, no se borra) y la suya anotada (${od.rows.map((x) => `${x.miles}${x.fuera ? '·fuera' : ''}`).join(', ')})`);
    const nxBien = (await v1(`select next_check_on::text as nx from vehicle_reminders where id = $1::uuid`, [pm.id])).nx;
    ok(nxBien === mas(180) && (await v1(`select mileage from user_vehicles where id = $1::uuid`, [a2.id])).mileage === 85000, `y el recordatorio vuelve a su fecha (${nxBien}): no avisa cada ciclo`);
    ok(!(await VH.editar(beto, a2.id, { year: 2020, make: 'toyota', model: 'Camry', size: 'c', mileage: 1 })).ok && !(await q(`select 1 from vehicle_odometer where vehicle_id = $1::uuid and miles = 85000 and removed_at is not null`, [a2.id])).rowCount,
      'Beto no puede editar ni retirar lecturas del carro de Ana');
    await VH.quitar(ana, a2.id);
    await VH.quitar(ana, a1.id);
    ok((await RV.recordatoriosDe(ana, a1.id)) === null && !(await q(`select 1 from vehicle_reminders where vehicle_id = $1::uuid and status = 'activo'`, [a1.id])).rowCount, 'quitar el vehículo apaga sus recordatorios');

    parte('4. Retiros nuevos: línea base sin avisar, uno por vehículo y carga, Mercedes-Benz cruza');
    await q(`update cities set status = 'off' where id <> 'zvr'`); // la ventana mira las ciudades activas: aquí, solo la de la prueba (a las 12)
    await q(`update cities set status = 'on' where id = 'zvr'`);
    await q(`delete from veh_retiros_corrida`);
    // Una vuelta entera del barrido de retiros (la primera llamada toma la carga nueva; sigue hasta que termina).
    const vuelta = async () => { for (let i = 0; i < 400; i++) { await RV.barrerRetirosVeh(5000); if ((await v1(`select done_at from veh_retiros_corrida where id = 1`))?.done_at) break; } };
    await q(`insert into vehicle_recalls (campaign, make, model, year, component, summary, remedy) values ('24V900', 'MERCEDES-BENZ', 'C-CLASS', 2019, 'FRENOS', 'Prueba', 'Gratis')`);
    const ret = await RTS.retirosDe([{ id: 'x', make: 'Mercedes-Benz', model: 'C-Class', year: 2019 }, { id: 'y', make: 'Mercedes-Benz', model: 'c class', year: 2019 }]);
    ok(ret.porCarro.x?.some((r) => r.campana === '24V900') && ret.porCarro.y?.some((r) => r.campana === '24V900'), '«Mercedes-Benz C-Class» y «c class» cruzan con «MERCEDES-BENZ C-CLASS» de NHTSA');
    const b2 = await VH.agregar(beto, { year: 2019, make: 'mercedes', model: 'C-Class', size: 'c' });
    await RV.retirosVistos(beto, b2.id);
    // Revisión de D (hallazgo 5): la marca de línea base se escribe y se busca con la MISMA expresión (un modelo con «ß» o acentos no la descuadra).
    const b3 = await VH.agregar(beto, { year: 2021, make: 'vw', model: 'Straße Größe Édition', size: 'c' });
    await RV.retirosVistos(beto, b3.id);
    ok(!!(await v1(`select 1 as x from vehicle_recall_seen s join user_vehicles v on v.id = s.vehicle_id where v.id = $1::uuid and s.campaign = upper(left('#' || v.year || '|' || v.make || '|' || v.model, 40))`, [b3.id])),
      'la marca de línea base de un modelo con «ß» y acentos es la misma que busca el barrido (no queda en línea base para siempre)');
    await VH.quitar(beto, b3.id);
    await q(`insert into geo_loads (source, counties, rows, state, kind, status) values ('nhtsa:prueba', '{}', 1, 'US', 'retiros', 'ok')`);
    avisos.length = 0;
    await vuelta();
    ok(!avisos.some((x) => x.tpl === 'veh_retiro' && (x.u === beto)), 'primera vuelta y vehículo recién agregado: la línea base no avisa');
    ok(!!(await v1(`select 1 as x from vehicle_recall_seen where vehicle_id = $1::uuid and campaign = '24V900' and not notified`, [b1.id])), 'el retiro de siempre queda visto sin aviso');
    await q(`insert into vehicle_recalls (campaign, make, model, year, component) values ('25V100', 'MERCEDES-BENZ', 'C-CLASS', 2019, 'BOLSAS'), ('25V101', 'MERCEDES-BENZ', 'C-CLASS', 2019, 'LUCES')`);
    const g2 = await v1(`insert into geo_loads (source, counties, rows, state, kind, status) values ('nhtsa:prueba', '{}', 3, 'US', 'retiros', 'ok') returning id::text as id`);
    avisos.length = 0;
    await vuelta();
    const rb = avisos.filter((x) => x.tpl === 'veh_retiro' && x.u === beto);
    ok(rb.length === 2 && rb.every((x) => x.o.unaVez.endsWith(`:${g2.id}`)), `carga nueva: UN aviso por vehículo (dos campañas juntas) (${rb.length} avisos para 2 vehículos)`);
    ok(/modelo y año/.test('Hay retiros del fabricante para el modelo y año de tu {carro}.') && rb[0]?.vars.carro.es.includes('Mercedes-Benz'), 'el aviso habla del modelo y año, con la marca por su nombre');
    await q(`insert into geo_loads (source, counties, rows, state, kind, status) values ('nhtsa:prueba', '{}', 3, 'US', 'retiros', 'ok')`);
    avisos.length = 0;
    await vuelta();
    ok(!avisos.some((x) => x.tpl === 'veh_retiro' && x.u === beto), 'la misma campaña nunca avisa dos veces (otra carga mensual igual)');
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cayó: ${e.stack || e}`);
  } finally {
    await C.query('rollback').catch(() => undefined);
    await C.end();
  }

  // Revisión de D (hallazgo 3) · Una entrega y un «Ya lo hice» del mismo carro a la vez: el mismo orden de candados (la persona antes que sus
  // recordatorios). Dos conexiones de verdad (con datos confirmados de una persona de prueba, is_test): mientras la entrega (A) no confirma, el
  // «Ya lo hice» (B) espera en el candado de la persona (advisory), no en una fila de recordatorio ya tomada; al confirmar A, B termina bien.
  parte('5. Revisión de D · entrega y «Ya lo hice» a la vez: esperan en fila, sin interbloqueo');
  const CA = new Client({ connectionString: ENT.DBURL }), CB = new Client({ connectionString: ENT.DBURL }), CX = new Client({ connectionString: ENT.DBURL });
  await CA.connect(); await CB.connect(); await CX.connect();
  try {
    const de = (k) => ({ db: () => ({ query: (t, p) => k.query(t, p) }), tx: (f) => f(k) });
    const CFG2 = { cfgSql: (k) => `cfg_int('${k}')`, valor: async (k) => Number((await CX.query(`select cfg_int($1) as v`, [k])).rows[0].v),
      valores: async (...ks) => { const o = {}; for (const k of ks) o[k] = Number((await CX.query(`select cfg_int($1) as v`, [k])).rows[0].v); return o; } };
    const comun2 = cargar('apps/web/lib/catalogo-auto-comun.ts'), ac2 = cargar('apps/web/lib/autos-comun.ts');
    const mods = (k) => { const vh = cargar('apps/web/lib/vehiculos.ts', { './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './db': de(k), './catalogo-auto-comun': comun2, './autos-comun': ac2 });
      return { VH: vh, RV: cargar('apps/web/lib/recordatorios-veh.ts', { './db': de(k), './config': CFG2, './avisos': { avisar: async () => true }, './catalogo-auto-comun': comun2, './retiros': cargar('apps/web/lib/retiros.ts', { './db': de(k) }), './vehiculos': vh }) }; };
    const MA = mods(CA), MB = mods(CB);
    const t = await tel.telNuevo(async (x, p) => (await CX.query(x, p)).rows[0]);
    const uid = (await CX.query(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), 'Carla', 'Prueba', 'hzl', true) returning id::text as id`, [t])).rows[0].id;
    await CA.query('begin'); const veh = await MA.VH.agregar(uid, { year: 2017, make: 'honda', model: 'Civic', size: 'c', mileage: 30000 }); await CA.query('commit');
    await CA.query('begin'); const R = await MA.RV.crearPropio(uid, veh.id, { que: 'Plumas', fecha: '2030-01-01', millas: 60000 }); await CA.query('commit');
    const op = (await CX.query(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, done_at, details, subtotal_cents, total_cents, pay_mode, client_key, vehicle_id, is_test)
        values ($1, 'appointment', 'hzl', $2, $3, 'done', 'done', now() - interval '2 hours', now(), $4::jsonb, 5000, 5000, 'local', gen_random_uuid(), $5::uuid, true) returning id::text as id`,
      [`C-9${String(Date.now() % 1e7)}`, NEG, uid, JSON.stringify({ svc: { es: 'Cambio de aceite y filtro', en: 'Oil change' }, rubro: 'auto' }), veh.id])).rows[0].id;
    const pidB = (await CB.query('select pg_backend_pid() as p')).rows[0].p;
    await CA.query('begin');
    await MA.RV.alEntregar(CA, op); // la entrega: toma la persona y todos sus recordatorios activos, y no confirma todavía
    await CB.query('begin');
    const hB = MB.RV.yaLoHice(uid, R.id, 0).then(async (x) => { await CB.query('commit'); return x; }, async (e) => { await CB.query('rollback').catch(() => undefined); throw e; });
    let espera = null;
    for (let i = 0; i < 40 && !espera; i++) { await new Promise((r) => setTimeout(r, 100)); espera = (await CX.query(`select locktype from pg_locks where pid = $1 and not granted limit 1`, [pidB])).rows[0]?.locktype ?? null; }
    ok(espera === 'advisory', `«Ya lo hice» espera en el candado de la persona, antes de tocar un recordatorio (${espera})`);
    await CA.query('commit');
    let hecho = null, error = null;
    try { hecho = await hB; } catch (e) { error = e; }
    ok(hecho === true && !error, `al confirmar la entrega, «Ya lo hice» termina bien (sin interbloqueo${error ? `: ${error.message}` : ''})`);
    ok((await CX.query(`select cycle from vehicle_reminders where id = $1::uuid`, [R.id])).rows[0].cycle === 1 && (await CX.query(`select 1 from vehicle_reminders where vehicle_id = $1::uuid and kind = 'aceite' and status = 'activo'`, [veh.id])).rowCount === 1,
      'las dos quedaron: el aceite nació con la entrega y el propio se reinició');
    await CX.query(`update user_vehicles set removed_at = now(), is_default = false where id = $1::uuid and user_id = $2`, [veh.id, uid]);
    await CX.query(`update vehicle_reminders set status = 'apagado' where vehicle_id = $1::uuid and user_id = $2`, [veh.id, uid]);
  } catch (e) {
    fallas++; console.log(`  ✗ la parte 5 se cayó: ${e.stack || e}`);
  } finally {
    for (const k of [CA, CB]) await k.query('rollback').catch(() => undefined);
    await Promise.all([CA.end(), CB.end(), CX.end()]).catch(() => undefined);
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones${fallas ? ` · ${fallas} FALLAN` : ''}`);
  process.exit(fallas ? 1 : 0);
})();
