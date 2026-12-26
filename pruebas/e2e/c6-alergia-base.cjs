// C-6, pieza 7 (docs/diseno/plan/c6-menu-y-alergias.md, reglas 12 y 13; base 0855) · La petición de alergia de un pedido (dato de salud), contra la base, con el rol de la app
// (tolatino_app, con RLS) y las funciones reales (lib/alergia-pedido.ts, txAcceso, retener, exportar, purgar). Cada regla es una prueba. Crea su negocio, sus personas y sus pedidos.
// Uso: node pruebas/e2e/c6-alergia-base.cjs   (sin servidor)
const path = require('path');
const ENT = require('../lib/entorno.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
const DUENO = ENT.DBURL; // el dueño de la base: prepara y mira
process.env.DATABASE_URL = ENT.sec('DATABASE_URL_APP');
process.env.DB_ACCESO_LLAVE = ENT.sec('DB_ACCESO_LLAVE');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { telNuevo } = require('../lib/telefono-libre.cjs');
const { leerZip } = require('../lib/zip.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d)}`}`); } };
const parte = (m) => console.log(`\n${m}`);
let mirando = false; // el equipo mirando el panel de un negocio (lib/vista-equipo.ts vive en la petición de React, que aquí no hay)
const B = cargarApp('apps/web/lib/db.ts'); // una sola conexión para todas las piezas, con el rol de la app
const DOBLES = { 'apps/web/lib/db.ts': B, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => mirando, marcarSoloLectura() {} } };
const A = cargarApp('apps/web/lib/alergia-pedido.ts', DOBLES), AC = cargarApp('apps/web/lib/acceso-db.ts', DOBLES);
const NOTA = 'Reacción fuerte, usen sartén limpia';

(async () => {
  const D = new Client({ connectionString: DUENO });
  await D.connect();
  const q = (t, v = []) => D.query(t, v), v1 = async (t, v) => (await q(t, v)).rows[0];
  const antes = await v1(`select enabled, scope from feature_flags where key = 'menu_completo'`);
  const falla = async (f) => { try { await f(); return null; } catch (e) { return e; } };
  try {
    const persona = async (n) => (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Alergia', 'hzl', true) returning id::text`, [await telNuevo(v1), n])).id;
    const negocio = async () => { const id = `c6al-${require('crypto').randomBytes(5).toString('hex')}`; await q(`insert into businesses (id, city_id, category_id, name, status) values ($1, 'hzl', 'NEG-FOOD', $1, 'active')`, [id]); return id; };
    const miembro = (n, u, kind, partes, st = 'active') => q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2, $3, 'Prueba', $4, $5::text[])`, [n, u, kind, st, partes]);
    const [cli, otra, dueno, conOrd, sinOrd, ido, duenoB, staff, exStaff] = [await persona('Ana'), await persona('Bea'), await persona('Dueña'), await persona('Con'), await persona('Sin'), await persona('Ido'), await persona('DueñoB'), await persona('Equipo'), await persona('ExEquipo')];
    const N = await negocio(), NB = await negocio();
    await miembro(N, dueno, 'owner', []); await miembro(N, conOrd, 'staff', ['ord']); await miembro(N, sinOrd, 'staff', ['cat', 'dlv']); await miembro(N, ido, 'staff', ['ord'], 'removed'); await miembro(NB, duenoB, 'owner', []);
    await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'admin', '{}')`, [staff]);
    await q(`insert into staff_members (user_id, role, cities, status) values ($1::uuid, 'admin', '{}', 'paused')`, [exStaff]);
    const pedido = async (u = cli, st = 'pending', n = N) => (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, details, subtotal_cents, tax_cents, total_cents, pay_mode, sent_at, respond_by, client_key, is_test)
        values (nextval('operations_order_seq')::text, 'order', 'hzl', $2, $1, $3, 'sent', 'pickup', '{}'::jsonb, 900, 54, 954, 'local', now(), now() + interval '10 minutes', gen_random_uuid(), true) returning id::text`, [u, n, st])).id;
    const flag = (on) => q(`insert into feature_flags (key, enabled, scope, note) values ('menu_completo', $1, 'all', 'prueba') on conflict (key) do update set enabled = excluded.enabled, scope = 'all'`, [on]);
    const PET = { alergenos: ['mani', 'leche'], nota: NOTA };
    const guardar = (op, u = cli, pet = PET, acc = { usuario: u }, n = N) => AC.txAcceso(acc, (c) => A.guardarPeticion(c, { opId: op, userId: u, negocio: n, peticion: pet }));
    const conPeticion = async (u = cli) => { const op = await pedido(u); const r = await guardar(op, u); if (!r.ok) throw new Error(`no se guardó: ${JSON.stringify(r)}`); return op; };
    const fila = (op) => v1(`select * from operation_allergies where operation_id = $1::bigint`, [op]);
    const responde = (op, respuesta, por, ajuste = respuesta === 'ajuste' ? 'Sin la salsa de maní' : undefined) => B.tx((c) => A.responderPeticion(c, { opId: op, respuesta, por, ajuste }));
    const NEG = { negocio: N, persona: dueno };

    parte('1. Lo que llega de la pantalla');
    ok(JSON.stringify(A.leerPeticion({ alergenos: ['leche', 'mani', 'leche'], nota: ` ${NOTA} ` })) === JSON.stringify({ ok: true, peticion: { alergenos: ['leche', 'mani'], nota: NOTA } }), 'alérgenos sin repetir y en su orden, nota sin espacios de más');
    for (const x of [null, undefined, {}, { alergenos: [], nota: '  ' }]) { const r = A.leerPeticion(x); ok(r.ok && r.peticion === null, `${JSON.stringify(x)}: no hay petición`); }
    ok(A.leerPeticion({ alergenos: [], nota: 'Kiwi' }).peticion?.nota === 'Kiwi', 'solo con nota también es una petición (una alergia que no está entre las nueve)');
    for (const [x, m] of [[{ alergenos: ['kiwi'] }, 'alérgeno desconocido'], [{ alergenos: ['leche', 'gluten'] }, 'gluten no es uno de los nueve'], [{ alergenos: 'leche' }, 'una lista que no lo es'], [{ alergenos: ['leche'], nota: 7 }, 'una nota que no es texto'], ['leche', 'un texto suelto'],
      [{ alergenos: ['leche'], nota: 'Llámame al 570-555-0188' }, 'nota con teléfono'], [{ nota: 'escribe a ana@correo.com' }, 'nota con correo'], [{ nota: 'mira www.alergia.com' }, 'nota con enlace'], [{ nota: 'x'.repeat(201) }, 'nota de 201 letras']]) {
      const r = A.leerPeticion(x); ok(!r.ok && r.msg.es && r.msg.en, `se rechaza: ${m}`);
    }

    parte('2. El interruptor y lo que eligió el negocio');
    await q(`delete from feature_flags where key = 'menu_completo'`);
    ok(JSON.stringify(await A.alergiasDe(N)) === '{"on":false,"atiende":false}' && (await guardar(await pedido())).ok === false, 'sin interruptor en la base cuenta como apagado: no se guarda');
    await flag(false); ok((await A.alergiasDe(N)).on === false, 'apagado, apagado');
    await flag(true); ok(JSON.stringify(await A.alergiasDe(N)) === '{"on":true,"atiende":true}', 'encendido, un negocio que no tocó el ajuste las atiende');
    await B.tx((c) => A.ponerAtiendeAlergias(c, N, false));
    const opNo = await pedido(), rNo = await guardar(opNo);
    ok((await A.alergiasDe(N)).atiende === false && rNo.ok === false && /no atiende/.test(rNo.msg.es) && !(await fila(opNo)), 'el negocio que dijo que no: se rechaza y se dice');
    const directo = await falla(() => AC.txAcceso({ usuario: cli }, (c) => c.query(`insert into operation_allergies (operation_id, city_id, user_id, alergenos) values ($1::bigint, 'hzl', $2::uuid, '{mani}')`, [opNo, cli])));
    ok(directo?.hint === 'alergia_no_atiende' && A.errorAlergia(directo)?.en, 'y la base también lo niega', directo?.message);
    await B.tx((c) => A.ponerAtiendeAlergias(c, N, true));

    parte('3. Guardarla');
    const op = await conPeticion(), f = await fila(op);
    ok(f.city_id === 'hzl' && f.user_id === cli && f.respuesta === 'pendiente' && f.alergenos.length === 2 && f.nota === NOTA && !f.answered_by, 'queda pendiente, con la persona y la ciudad del pedido');
    ok(!!(await falla(() => guardar(op))), 'una por pedido');
    ok((await guardar(await pedido(), otra)).ok === false, 'otra persona no la pone en un pedido ajeno');
    const malo = async (op2, v, acc = { usuario: cli }) => falla(() => AC.txAcceso(acc, (c) => c.query(`insert into operation_allergies (operation_id, city_id, user_id, alergenos, nota) values ($1::bigint, 'hzl', $2::uuid, $3::text[], $4)`, [op2, cli, ...v])));
    ok((await malo(await pedido(cli, 'confirmed'), [['mani'], null]))?.hint === 'alergia_aceptado', 'un pedido que ya nació aceptado no la admite');
    ok((await malo(await pedido(), [['mani'], null], { negocio: N }))?.hint === 'alergia_ajena' && (await malo(await pedido(), [['mani'], null], { sistema: 'prueba' }))?.hint === 'alergia_ajena', 'ni el negocio ni el sistema la escriben por la persona');
    for (const [v, m] of [[[['kiwi'], null], 'alérgeno desconocido'], [[['mani', 'mani'], null], 'repetido'], [[[null], null], 'nulo'], [[null, null], 'vacía'], [[[], null], 'lista vacía'], [[['mani'], 'Ñandú secreto '.repeat(20)], 'nota larga']]) {
      const e = await malo(await pedido(), v);
      ok(e?.hint === 'alergia_forma' && !/kiwi|secreto|mani/i.test(JSON.stringify({ m: e.message, d: e.detail, w: e.where })), `la base rechaza ${m}, y el error no repite lo escrito`, e && { m: e.message, d: e.detail });
    }

    parte('4. Quién la ve');
    const driver = await v1(`select id::text, user_id::text from delivery_drivers where user_id is not null and status = 'active' order by delivery_drivers.id limit 1`);
    await q('begin'); await q(`set local session_replication_role = replica`); await q(`update operations set driver_id = $2::bigint where id = $1::bigint`, [op, driver.id]); await q('commit');
    const lee = async (l) => (await A.peticionDe(op, l))?.nota === NOTA, cruda = async (acc) => (await AC.qAcceso(acc, `select 1 from operation_allergies where operation_id = $1::bigint`, [op])).rowCount;
    ok(await lee({ usuario: cli }), 'el cliente que la hizo');
    ok(!(await lee({ usuario: otra })) && (await cruda({ usuario: otra })) === 0, 'otro cliente, no');
    ok(await lee(NEG), 'el dueño');
    ok(await lee({ negocio: N, persona: conOrd }), 'un empleado con «Hoy y pedidos»');
    ok(!(await lee({ negocio: N, persona: sinOrd })), 'un empleado sin ese permiso, no');
    ok(!(await lee({ negocio: N, persona: ido })), 'uno que ya no está en el negocio, no');
    ok(!(await lee({ negocio: NB, persona: duenoB })) && !(await lee({ negocio: N, persona: duenoB })) && (await cruda({ negocio: NB })) === 0, 'otro negocio, no (ni diciendo que es este)');
    ok((await v1(`select driver_id::text as d from operations where id = $1::bigint`, [op])).d === driver.id && !(await lee({ usuario: driver.user_id })) && (await cruda({ usuario: driver.user_id })) === 0 && !(await lee({ negocio: N, persona: driver.user_id })), 'el repartidor asignado, no');
    ok((await B.db().query(`select 1 from operation_allergies`)).rowCount === 0, 'sin declarar quién pide, ninguna fila');
    mirando = true; ok(!(await lee(NEG)), 'el equipo mirando el panel del negocio, no'); mirando = false;
    const EQ = { equipo: staff, cities: [] };
    ok(!(await lee(EQ)) && (await cruda({ equipo: staff })) === 0, 'el equipo sin un caso, no');
    const caso = (await v1(`insert into support_cases (number, user_id, city_id, topic, operation_id, sla_due_at, is_test) values ('TK-' || nextval('support_case_seq'), $1, 'hzl', 'pedido', $2::bigint, now() + interval '8 hours', true) returning id::text`, [cli, op])).id;
    ok(await lee(EQ), 'el equipo con un caso abierto de ese pedido, sí');
    ok(!(await lee({ equipo: staff, cities: ['rdg'] })) && (await lee({ equipo: staff, cities: ['hzl'] })), 'solo en las ciudades de su rol');
    ok(!(await lee({ equipo: exStaff, cities: [] })) && !(await lee({ equipo: cli, cities: [] })), 'quien ya no es del equipo, no');
    ok((await cruda({ equipo: staff })) === 1 && (await AC.qAcceso({ equipo: staff }, `select 1 from operation_allergies where operation_id <> $1::bigint`, [op])).rowCount === 0, 'y solo la de ese pedido');

    parte('5. Una persona la contesta');
    const pide = (o) => B.tx((c) => A.exigePersona(c, o));
    ok((await pide(op)) === true, 'con petición, «aceptar solo» no acepta (aunque la transacción no declare quién pide)');
    ok((await pide(await pedido())) === false, 'un pedido sin petición sigue igual');
    ok((await pide('')) === true && (await pide('x')) === true, 'sin saber qué pedido es, decide una persona');
    ok((await responde(op, 'aceptada', { negocio: N, persona: sinOrd })).ok === false, 'un empleado sin permiso de pedidos no contesta');
    ok((await responde(op, 'aceptada', { negocio: NB, persona: duenoB })).ok === false && (await responde(op, 'aceptada', { usuario: cli })).ok === false, 'ni otro negocio ni quien la hizo');
    const saltar = await falla(() => AC.txAcceso({ negocio: N }, (c) => c.query(`update operation_allergies set respuesta = 'aceptada', answered_by = $2::uuid, answered_at = now() where operation_id = $1::bigint`, [op, sinOrd])));
    ok(saltar?.hint === 'alergia_permiso', 'la base lo niega aunque se salte la función');
    const dos = await Promise.all([responde(op, 'aceptada', NEG), responde(op, 'rechazada', { negocio: N, persona: conOrd })]);
    const fin = await fila(op), gano = dos.findIndex((r) => r.ok);
    ok(dos.filter((r) => r.ok).length === 1 && fin.respuesta === ['aceptada', 'rechazada'][gano] && fin.answered_by === [dueno, conOrd][gano] && fin.answered_at, 'dos respuestas a la vez: vale una, con quién y cuándo', dos);
    ok((await responde(op, 'aceptada', NEG)).ok === false && (await responde(op, 'ajuste', NEG)).ok === false, 'contestada, no se vuelve a contestar');
    const aud = (await q(`select action, before, after from audit_entries where target_kind = 'operation' and target_id = $1`, [op])).rows;
    ok(aud.length === 1 && !/mani|leche|sartén|aceptada|rechazada/i.test(JSON.stringify(aud)), 'la auditoría dice que hubo respuesta, no la alergia', aud);
    const op2 = await conPeticion();
    ok((await responde(op2, 'ajuste', NEG)).ok && (await pide(op2)) === true, 'con un ajuste propuesto todavía no se acepta');
    ok((await responde(op2, 'aceptada', NEG)).ok === false && (await responde(op2, 'aceptada', { usuario: otra })).ok === false, 'el ajuste no lo aprueba el negocio ni otra persona');
    const dos2 = await Promise.all([responde(op2, 'aceptada', { usuario: cli }), responde(op2, 'aceptada', { usuario: cli })]);
    ok(dos2.filter((r) => r.ok).length === 1 && (await fila(op2)).respuesta === 'aceptada' && (await pide(op2)) === false, 'lo aprueba quien pidió, una vez, y ya se puede aceptar');
    const op3 = await conPeticion();
    ok((await responde(op3, 'rechazada', NEG)).ok && (await pide(op3)) === true, 'rechazada: el pedido no se acepta');
    const op4 = await conPeticion(); await q(`update operations set respond_by = now() - interval '1 minute' where id = $1::bigint`, [op4]);
    ok((await falla(() => responde(op4, 'aceptada', NEG)))?.hint === 'alergia_tarde', 'pasado el plazo del pedido no se contesta');
    ok((await falla(() => AC.txAcceso({ usuario: cli }, (c) => c.query(`update operation_allergies set nota = 'otra cosa' where operation_id = $1::bigint`, [op4]))))?.hint === 'alergia_fija', 'la petición no se edita');
    ok((await falla(() => AC.txAcceso({ sistema: 'prueba' }, (c) => c.query(`update operation_allergies set alergenos = null, nota = null, purged_at = now() where operation_id = $1::bigint`, [op4]))))?.hint === 'alergia_fija', 'ni se vacía fuera de la retención o la purga');
    ok(/permission denied/.test((await falla(() => AC.txAcceso({ sistema: 'prueba' }, (c) => c.query(`delete from operation_allergies where operation_id = $1::bigint`, [op4]))))?.message ?? ''), 'ni se borra');

    parte('6. Retención (retener_alergia_dias, 30)');
    const cerrar = (o, dias) => q(`update operations set status = 'declined', answered_at = now() - $2 * interval '1 day', respond_by = now() - $2 * interval '1 day' where id = $1::bigint`, [o, dias]);
    const viejo = async (dias) => { const o = await conPeticion(); await cerrar(o, dias); await q('begin'); await q('set local session_replication_role = replica'); await q(`update operation_allergies set created_at = now() - $2 * interval '1 day' where operation_id = $1::bigint`, [o, dias]); await q('commit'); return o; };
    const [v31, v29, vCaso] = [await viejo(31), await viejo(29), await viejo(31)];
    const caso2 = (await v1(`insert into support_cases (number, user_id, city_id, topic, operation_id, sla_due_at, is_test) values ('TK-' || nextval('support_case_seq'), $1, 'hzl', 'pedido', $2::bigint, now() + interval '8 hours', true) returning id::text`, [cli, vCaso])).id;
    ok(/solo el sistema/.test((await falla(() => AC.qAcceso({ negocio: N }, `select alergias_retener(10)`)))?.message ?? ''), 'solo la corre el sistema');
    const RT = cargarApp('apps/web/lib/datos/retener.ts', DOBLES);
    ok((await RT.retenerAlergias()) >= 1, 'corre por la función del barrido');
    const x31 = await fila(v31), x29 = await fila(v29), xC = await fila(vCaso);
    ok(x31.alergenos === null && x31.nota === null && x31.purged_at && x31.respuesta === 'pendiente', 'a los 31 días de cerrado: sin alérgenos ni nota; queda que hubo petición');
    ok(x29.nota === NOTA && (await fila(op4)).nota === NOTA, 'a los 29 días, y con el pedido abierto, sigue');
    ok(xC.nota === NOTA, 'con un caso abierto de ese pedido, espera');
    await q(`update support_cases set status = 'resolved', resolved_at = now(), resolved_by = 'staff' where id = $1::bigint`, [caso2]); await RT.retenerAlergias();
    ok((await fila(vCaso)).nota === null, 'y al cerrarse el caso, se vacía');
    const vac = await A.peticionDe(v31, { usuario: cli }); ok(vac?.borrada === true && vac.nota === null && vac.alergenos.length === 0, 'la pantalla la recibe como borrada');
    await q(`update support_cases set status = 'resolved', resolved_at = now(), resolved_by = 'staff' where id = $1::bigint`, [caso]);
    ok(!(await lee(EQ)), 'cerrado el caso, el equipo deja de verla');

    parte('7. Descargar mis datos');
    const X = cargarApp('apps/web/lib/datos/exportar.ts', DOBLES);
    const archivo = async (u) => { const z = leerZip((await X.armarZip(await X.datosDeCuenta(u), false)).zip), k = Object.keys(z).find((n) => n.endsWith('peticiones_de_alergia.json')); return { filas: k ? JSON.parse(z[k].toString('utf8')) : null, todo: Object.values(z).map((b) => b.toString('utf8')).join('\n') }; };
    const mio = await archivo(cli), ajeno = await archivo(otra), delDueno = await archivo(dueno);
    ok(mio.filas?.some((r) => String(r.operation_id) === op && r.nota === NOTA && r.alergenos.includes('mani')), 'la persona recibe sus peticiones, con alérgenos y nota');
    ok(mio.filas?.every((r) => !('answered_by' in r)), 'sin quién del negocio contestó');
    ok(!ajeno.todo.includes(NOTA) && !delDueno.todo.includes(NOTA), 'el archivo de otra persona, y el de quien la contestó, no la traen');
    ok(!X.datosDeNegocio(N).some((c) => /operation_allergies/.test(c.sql)), 'el archivo del negocio tampoco');

    parte('8. Borrar la cuenta');
    const PG = cargarApp('apps/web/lib/datos/purgar.ts', DOBLES);
    const suya = await conPeticion(otra), viva = await conPeticion(otra), deCli = op2;
    await cerrar(suya, 1);
    await q(`update users set delete_at = now() - interval '1 minute' where id = $1::uuid`, [otra]);
    const p1 = await PG.purgarCuenta(otra), s1 = await fila(suya), w1 = await fila(viva);
    ok(s1.nota === null && s1.alergenos === null && s1.purged_at, 'su petición de un pedido cerrado se vacía sin esperar los 30 días');
    ok(w1.nota === NOTA && p1.ok === false, 'la de un pedido vivo espera a que termine y la purga queda por repetir', p1);
    await cerrar(viva, 0);
    const p2 = await PG.purgarCuenta(otra);
    ok(p2.ok && (await fila(viva)).nota === null, 'terminado el pedido, la purga la completa', p2);
    ok((await fila(deCli)).nota === NOTA, 'la de otra persona queda igual');

    parte('9. Unir dos cuentas');
    await q('begin'); await q(`select set_config('tl.fusion', $1, true)`, [`${cli}>${dueno}`]);
    const m = (await q(`update operation_allergies set user_id = $2::uuid where operation_id = $1::bigint and user_id = $3::uuid`, [op2, dueno, cli])).rowCount; await q('rollback');
    ok(m === 1 && (await falla(() => q(`update operation_allergies set user_id = $2::uuid where operation_id = $1::bigint`, [op2, dueno])))?.hint === 'alergia_fija', 'la petición sigue a la persona solo dentro de la fusión');
    ok((await q(`select 1 from notifications where user_id = any ($1::uuid[]) and notifications::text ilike '%sartén limpia%'`, [[cli, otra, dueno, conOrd]])).rowCount === 0
      && (await q(`select 1 from operations where user_id = $1::uuid and operations::text ilike '%sartén limpia%'`, [cli])).rowCount === 0, 'nada se copió al pedido ni a los avisos');

    parte('10. Con el pedido de verdad: pedir, contestar, proponer un cambio y aprobarlo');
    const PD = cargarApp('apps/web/lib/pedidos.ts', DOBLES), PI = cargarApp('apps/web/lib/pedir.ts', DOBLES), MG = cargarApp('apps/web/lib/margenes.ts', DOBLES), MC = cargarApp('apps/web/lib/margenes-calculo.ts', DOBLES);
    await q(`update businesses set modules_on = '{menu,pedidos,delivery}', geo = st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography where id = $1`, [N]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [N]);
    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","24:00"]]')`, [N, d]);
    await q(`insert into delivery_settings (business_id, pickup, pay_cash_pickup, auto_accept) values ($1, true, true, true) on conflict (business_id) do update set pickup = true, pay_cash_pickup = true, auto_accept = true`, [N]);
    await q(`insert into menu_settings (business_id, last_min) values ($1, 0) on conflict (business_id) do update set last_min = 0`, [N]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [N, `acct_sim_${N}`]);
    const SEC = (await v1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [N])).id;
    const IT = (await v1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, stock_mode) values ($1, 'menu', $2::bigint, '{"es":"Arroz","en":"Rice"}', 1000, 0, '{pick,dlv}', 'none') returning id::text`, [N, SEC])).id;
    const RC = await MG.reglaCargos(D, 'hzl'), kc = MC.cargosDe(RC, 1000, false);
    const pedir = async (alergia, u) => { const quien = u ?? await persona('Pide'); return { u: quien, ...(await PI.crearPedido(quien, { negocio: N, lineas: [{ item: IT, ch: {}, q: 1 }], cuando: 'asap', clave: require('crypto').randomUUID(), modo: 'pickup', pago: { tipo: 'efectivo' }, regla: RC.regla, visto: { envio: 0, propina: 0, total: 1000 + kc.servicio + kc.pequeno }, ...(alergia ? { alergia } : {}) }, 'pruebas')) }; };
    const op1 = (num) => v1(`select o.id::text, o.status, o.cancelled_by, o.cancel_reason, o.customer_note, o.details::text as det, o.respond_by, a.respuesta, a.ajuste, a.answered_by::text as por, (select string_agg(e.kind || ':' || e.actor, ',' order by e.id) from operation_events e where e.operation_id = o.id) as ev, (select string_agg(e.note::text, ' ') from operation_events e where e.operation_id = o.id) as notas from operations o left join operation_allergies a on a.operation_id = o.id where o.number = $1`, [num]);
    const P = { alergenos: ['mani'], nota: NOTA };
    let r = await pedir(null), o = r.ok && await op1(r.numero); ok(r.ok && o.status === 'confirmed' && o.respuesta === null, '«Aceptar solo» acepta un pedido sin petición', r);
    r = await pedir(P); o = r.ok && await op1(r.numero); ok(r.ok && o.status === 'pending' && o.respuesta === 'pendiente', 'con petición, el mismo negocio lo recibe sin aceptar', r);
    ok(!o.customer_note && !/maní|mani|sartén/i.test(o.det + o.notas), 'la alergia no se copia a la nota, los datos ni la historia del pedido');
    let n = r.numero, x = await PD.cambiarPaso(N, n, 'aceptar', dueno); ok(!x.ok && /petición de alergia/.test(x.msg.es) && (await op1(n)).status === 'pending', '«Aceptar» sin contestarla no acepta', x);
    ok((await falla(() => AC.txAcceso({ negocio: N }, (c) => c.query(`update operations set status = 'confirmed' where id = $1::bigint`, [o.id]))))?.hint === 'alergia_sin_contestar', 'y la base no deja confirmarlo por otro camino');
    x = await PD.cambiarPaso(N, n, 'aceptar', sinOrd, undefined, { peticion: true }); ok(!x.ok && (await op1(n)).status === 'pending', 'quien no atiende pedidos no la acepta');
    x = await PD.aprobarCambioCliente(r.u, n); ok(!x.ok && (await op1(n)).status === 'pending', 'el cliente no puede aceptarse su propio pedido sin un cambio propuesto', x);
    x = await PD.cambiarPaso(N, n, 'aceptar', dueno, undefined, { peticion: true }); o = await op1(n); ok(x.ok && o.status === 'confirmed' && o.respuesta === 'aceptada' && o.por === dueno, 'contestada desde la petición, quedan aceptados los dos', x);
    n = (r = await pedir(P)).numero; x = await PD.cambiarPaso(N, n, 'rechazar', dueno); o = await op1(n); ok(x.ok && o.status === 'declined' && o.respuesta === 'rechazada', 'rechazar el pedido rechaza la petición', x);
    const nada = async () => undefined;
    n = (r = await pedir(P)).numero; await q(`update operations set respond_by = now() + interval '1 minute' where number = $1`, [n]);
    x = await A.proponerAjuste(N, n, dueno, '   ', nada); ok(!x.ok && (await op1(n)).respuesta === 'pendiente', 'un cambio sin escribir no se manda');
    x = await A.proponerAjuste(N, n, dueno, 'Llámame al 570-555-0188', nada); ok(!x.ok, 'ni con un teléfono dentro');
    x = await A.proponerAjuste(NB, n, duenoB, 'Sin maní', nada); ok(!x.ok, 'ni desde otro negocio');
    x = await A.proponerAjuste(N, n, dueno, 'Lo hacemos sin la salsa de maní', nada); o = await op1(n);
    ok(x.ok && o.status === 'pending' && o.respuesta === 'ajuste' && o.ajuste === 'Lo hacemos sin la salsa de maní' && (new Date(o.respond_by) - Date.now()) > 9 * 6e4, 'propuesto: el pedido espera y el cliente tiene 10 minutos', x);
    ok(!/salsa/.test(o.notas) && (await q(`select 1 from audit_entries a where a::text ilike '%salsa de maní%'`)).rowCount === 0, 'el cambio tampoco se copia a la historia ni a la auditoría');
    x = await PD.cambiarPaso(N, n, 'aceptar', dueno, undefined, { peticion: true }); ok(!x.ok && /espera/.test(x.msg.es), 'el negocio no aprueba su propio cambio', x);
    x = await PD.aprobarCambioCliente(otra, n); ok(!x.ok, 'otra persona tampoco');
    ok((await A.peticionDePedido(n, { usuario: r.u }))?.ajuste === 'Lo hacemos sin la salsa de maní' && !(await A.peticionDePedido(n, { usuario: otra })) && !(await A.peticionDePedido(n, { negocio: N, persona: sinOrd })), 'el cambio lo lee quien pidió, no otra persona ni quien no atiende pedidos');
    x = await PD.aprobarCambioCliente(r.u, n); o = await op1(n); ok(x.ok && o.status === 'confirmed' && o.respuesta === 'aceptada' && o.por === r.u && /accepted:user/.test(o.ev), 'el cliente lo aprueba y el pedido queda aceptado', { x, o });
    { const co = async (b, p, l = [n]) => (await A.alergiasEnCocina(b, p, l)).get(n), y = await co(N, dueno); // COM-31 · lo que la cocina ve sin abrir el pedido
      ok(y?.ajuste === 'Lo hacemos sin la salsa de maní' && y.alergenos.length > 0 && !(await co(N, sinOrd)) && !(await co(N, otra)) && !(await co(NB, duenoB)) && !(await co(N, dueno, [])), 'en cocina: la alergia aceptada la ve quien atiende pedidos, no otro empleado ni otro negocio', y);
      const z = (await pedir(P)).numero; ok(!(await A.alergiasEnCocina(N, dueno, [z])).size, 'sin contestar todavía, no sale como aceptada'); }
    ok((await falla(() => q(`update operation_allergies set ajuste = 'otro' where operation_id = $1::bigint`, [o.id])))?.hint === 'alergia_fija', 'lo propuesto no se cambia después');
    n = (r = await pedir(P)).numero; await A.proponerAjuste(N, n, dueno, 'Sin la salsa', nada); await q(`update operations set respond_by = now() - interval '1 second' where number = $1`, [n]);
    x = await PD.aprobarCambioCliente(r.u, n); o = await op1(n); ok(!x.ok && o.status === 'cancelled' && o.cancelled_by === 'system' && o.cancel_reason === 'cambio_sin_aprobar' && !/expired/.test(o.ev), 'sin aprobarlo a tiempo se cancela solo y no cuenta como «nadie contestó»', { x, o });
    n = (r = await pedir(P)).numero; await A.proponerAjuste(N, n, dueno, 'Sin la salsa', nada); x = await PD.cancelarDelCliente(r.u, n, 'otro'); ok(x.ok && (await op1(n)).status === 'cancelled', 'el cliente puede no aprobarlo y cancelar', x);
    n = (r = await pedir(P)).numero; { const lleva = (a, u = r.u) => A.llevaLaPeticion(n, u, a), otro = (await pedir(P)).u; // el reintento que recibe el pedido de antes
      ok(await lleva(P) && await lleva(undefined) && await lleva({ alergenos: [], nota: '' }), 'lo que mandó es lo que lleva el pedido (o no mandó nada)');
      ok(!(await lleva({ ...P, nota: `${P.nota ?? ''} otra` })) && !(await lleva({ ...P, alergenos: [...(P.alergenos ?? []), 'soy', 'fish'].filter((x, k, l) => l.indexOf(x) === k) })) && !(await lleva({ alergenos: ['kiwi'], nota: '' })) && !(await lleva(P, otro)), 'si cambió la alergia entre un envío y otro, o el pedido no es suyo, se le dice que no llegó'); }
    r = await pedir({ alergenos: ['kiwi'], nota: '' }); ok(!r.ok && (await q(`select 1 from operations where user_id = $1::uuid`, [r.u])).rowCount === 0, 'un alérgeno que no se entiende no manda el pedido callándolo', r);
    await B.tx((c) => A.ponerAtiendeAlergias(c, N, false)); r = await pedir(P); ok(!r.ok && /no atiende/.test(r.msg.es), 'el negocio que no las atiende: no se manda', r); await B.tx((c) => A.ponerAtiendeAlergias(c, N, true));
    await flag(false); r = await pedir(P); ok(!r.ok && (await q(`select 1 from operations where user_id = $1::uuid`, [r.u])).rowCount === 0, 'con el interruptor apagado no se manda callándola', r); await flag(true);
    await q(`update businesses set status = 'suspended' where id = any ($1)`, [[N, NB]]);
  } catch (e) { fallas++; console.log(`  ✗ ${e.stack || e.message}`); } finally {
    if (antes) await q(`update feature_flags set enabled = $1, scope = $2 where key = 'menu_completo'`, [antes.enabled, antes.scope]).catch(() => {});
    else await q(`delete from feature_flags where key = 'menu_completo'`).catch(() => {});
    await D.end().catch(() => {}); await B.db().end().catch(() => {});
  }
  console.log(`\n${checks} comprobaciones, ${fallas} fallas`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
