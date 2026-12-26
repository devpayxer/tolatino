// 13 dic (9al-2, decisión BQ; F3 del fundador) · La edad y la identificación en la mano del bloque alcohol, de punta a punta, con los archivos REALES
// (apps/web/lib/alcohol-edad.ts, alcohol-id.ts y acceso-db.ts, transpilados con ts-servidor.cjs) contra la base (0440). Las llamadas de la app corren como
// el rol de la app (tolatino_app, con RLS y sin ser el dueño: «set session authorization»); lo que se prepara y se mira, como el dueño. Todo en UNA
// transacción que se deshace al final (la base queda como estaba).
//   1. Edad: 21 hoy (día de la ciudad) sí; un día antes no; tras un «menor», la espera; 29 de febrero; fecha futura o que no existe; tope del día;
//      la declaración que vence; la operación se pone una vez y nada más cambia.
//   2. La fecha tecleada NO queda en ningún lado: se busca en TODAS las tablas de la base (cada fila como texto, en varios formatos), en lo que la prueba
//      y las librerías escribieron en la consola y en el registro del contenedor de la base. Antes se comprueba que la búsqueda la encontraría (y que no
//      estaba antes). Ninguna columna de fecha en las dos tablas.
//   3. Identificación: el repartidor asignado, en camino, con los cinco sí → «ok» (y el doble toque no duplica); cada «no» da su resultado; solo `true`
//      cuenta como sí; otro repartidor, la persona del pedido (aunque sea el dueño), alguien de fuera, un pedido sin alcohol o que no va en camino: no;
//      el mostrador del negocio en un pedido para recoger; el tope de intentos.
//   4. La base: «ok» sin los cinco sí no entra; escribir sin la función, cambiar o borrar, no; el alcohol de un pedido no se quita.
//   5. RLS: quién ve qué (la persona lo suyo, sin quién revisó; el negocio sin la ubicación; el equipo todo; sin declarar nada, nada) y el archivo de
//      «Tus datos»: el cliente recibe las revisiones de SUS pedidos (sin quién revisó ni ubicación); quien revisó no se lleva las de otros.
//   6. Segunda revisión (NO LISTO de 6efffb5b): un «no» tras un «ok» se registra y deja sin valor la «ok» (antes respondía «Puedes entregar»); tras
//      menor, tomado o no_coincide no hay «ok»; pasado el tope, el «no» que anula un «ok» entra igual; solo la MISMA persona declara o registra (ni
//      equipo: ni sistema:); la app no inserta aunque ponga la marca; el mostrador exige el pedido listo; solo AAAA-MM-DD; la ciudad, la del pedido.
// Uso: DATABASE_URL=… node pruebas/e2e/alc9al2.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs');
const { declarar } = require('../lib/acceso-firmado.cjs'); // Seguridad · S-03: quién pide, firmado como lo firma la app
const path = require('path'), { spawnSync } = require('child_process');
const { randomUUID } = require('crypto');
const { cargar } = require('../lib/ts-servidor.cjs');
const tel = require('../lib/telefono-libre.cjs');

let fallas = 0, checks = 0;
// Todo lo que se escribe a la consola durante la prueba se guarda para buscar la fecha (paso 2). La prueba nunca imprime una fecha tecleada.
const consola = [];
for (const k of ['stdout', 'stderr']) { const w = process[k].write.bind(process[k]); process[k].write = (s, ...a) => { consola.push(String(s)); return w(s, ...a); }; }
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };

// Las fechas tecleadas en esta prueba (distintas a propósito: no deben aparecer en ningún lado después).
const NAC = { y: 1987, m: 4, d: 23 }, ID_NAC = { y: 1979, m: 11, d: 7 }, ID_VENCE = { y: 2031, m: 8, d: 19 };
const p2 = (n) => String(n).padStart(2, '0');
const iso = (x) => `${x.y}-${p2(x.m)}-${p2(x.d)}`, us = (x) => `${p2(x.m)}/${p2(x.d)}/${x.y}`;
const formas = (x) => [iso(x), us(x), `${x.y}/${p2(x.m)}/${p2(x.d)}`, `${x.y}${p2(x.m)}${p2(x.d)}`, `${p2(x.m)}-${p2(x.d)}-${x.y}`, `${x.m}/${x.d}/${x.y}`];

(async () => {
  const inicio = new Date(Date.now() - 2000).toISOString();
  const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  await C.query('begin');
  let sp = 0, cola = Promise.resolve();
  const enFila = (f) => { const p = cola.then(f); cola = p.catch(() => {}); return p; };
  const conSp = async (f) => { const n = `s${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`).catch(() => {}); throw e; } };
  // Como la app: el rol tolatino_app (RLS, sin ser el dueño). Se vuelve al dueño al salir, pase lo que pase.
  const comoApp = async (f) => { await C.query('set session authorization tolatino_app'); try { return await f(); } finally { await C.query('reset session authorization').catch(() => {}); } };
  const B = { db: () => ({ query: (...a) => enFila(() => conSp(() => comoApp(() => C.query(...a)))) }), tx: (f) => enFila(() => conSp(() => comoApp(() => f(C)))) };
  const q = (t, v = []) => enFila(() => conSp(() => C.query(t, v)));
  const v1 = async (t, v = []) => (await q(t, v)).rows[0];
  const falla = async (t, v = [], app = null) => { try { await enFila(() => conSp(() => (app ? comoApp(async () => { await declarar(C, app); return C.query(t, v); }) : C.query(t, v)))); return null; } catch (e) { return String(e.message); } };
  // Con la marca de la app y como la app, una consulta suelta (para mirar lo que la RLS deja ver).
  // La marca dura lo que la transacción (y esta prueba es UNA): sin quien pide se pone vacía a propósito.
  const comoQuien = (acc, t, v = []) => enFila(() => conSp(() => comoApp(async () => { await declarar(C, acc ?? ''); return C.query(t, v); })));
  const atrasar = (t, v = []) => enFila(() => conSp(async () => { await C.query('set local session_replication_role = replica'); const r = await C.query(t, v); await C.query('set local session_replication_role = origin'); return r; }));

  try {
    const AC = cargar('apps/web/lib/acceso-db.ts', { './db': B });
    const ED = cargar('apps/web/lib/alcohol-edad.ts', { './acceso-db': AC });
    const Dx = { db: () => C, tx: (f) => f(C) };
    const mapaTs = cargar('apps/web/lib/datos/mapa.ts', { '../db': Dx, '../../../../packages/db/mapa-de-datos.json': require(path.join(ENT.RAIZ, 'packages/db/mapa-de-datos.json')) });
    const X9 = cargar('apps/web/lib/datos/exportar.ts', { '../salud-espera': { TABLA_ESPERA: 'health_waits' }, '../salud-fila': { TABLA_FILA: 'health_queue' }, '../reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), '../fotos-decision': cargar('apps/web/lib/fotos-decision.ts'), '../solicitud-cerrada': cargar('apps/web/lib/solicitud-cerrada.ts', { './fotos-privadas': { DESTINO_VIVO: 'true' } }), '../operacion-delicada': cargar('apps/web/lib/operacion-delicada.ts'), '../db': Dx, '../acceso-db': AC, './mapa': mapaTs, '../csv': cargar('apps/web/lib/csv.ts'), '../pases/zip': cargar('apps/web/lib/pases/zip.ts'), '../ninos-privado': { privadoDe: async () => [] } });
    const ID = cargar('apps/web/lib/alcohol-id.ts', { './acceso-db': AC, './alcohol-edad': ED });

    const usuario = async (n) => (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id::text`,
      [await tel.telNuevo((t, v) => v1(t, v)), n])).id;
    const [ana, bea, cora, dario, eli, fede, gina] = [await usuario('Ana'), await usuario('Bea'), await usuario('Cora'), await usuario('Dario'), await usuario('Eli'), await usuario('Fede'), await usuario('Gina')];
    const hoyTxt = (await v1(`select hoy_en_ciudad('hzl')::text as h`)).h;
    const [hy, hm, hd] = hoyTxt.split('-').map(Number);
    const menos = (anios, dias = 0) => { const d = new Date(Date.UTC(hy - anios, hm - 1, hd - dias)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };

    // ── 1. Edad ──
    console.log('\n1. La edad al pagar');
    const r21 = await ED.declararEdad(ana, iso(menos(21)), 'checkout');
    ok(r21.ok && r21.resultado === 'ok' && r21.vigente && r21.despuesDeMenor === false && await ED.edad21Vigente(ana), 'cumple 21 HOY (día de la ciudad): «ok» y vigente');
    const rMenor = await ED.declararEdad(bea, iso(menos(21, -1)), 'checkout');
    ok(rMenor.ok && rMenor.resultado === 'menor' && !rMenor.vigente && /21 años o más/.test(rMenor.msg?.es ?? '') && /21 or older/.test(rMenor.msg?.en ?? '') && !(await ED.edad21Vigente(bea)), 'le falta un día: «menor», sin vigente, con su texto ES/EN (sin sermón)');
    const rEsp = await ED.declararEdad(bea, iso(NAC), 'checkout');
    ok(!rEsp.ok && rEsp.motivo === 'espera' && !(await ED.edad21Vigente(bea)), 'tras un «menor», otra fecha no entra durante la espera (alcohol_edad_espera_horas)');
    await atrasar(`update age_attestations set declared_at = declared_at - interval '25 hours' where user_id = $1::uuid`, [bea]);
    const rDesp = await ED.declararEdad(bea, iso(NAC), 'checkout');
    const cuentaBea = await v1(`select count(*)::int as n, count(*) filter (where result = 'menor')::int as m from age_attestations where user_id = $1::uuid`, [bea]);
    ok(rDesp.ok && rDesp.resultado === 'ok' && await ED.edad21Vigente(bea) && cuentaBea.n === 2 && cuentaBea.m === 1, 'pasada la espera vuelve a declarar (el «menor» queda: la cola alc lo verá, 9al-7); la espera no dejó fila');
    ok(rDesp.ok && rDesp.despuesDeMenor === true, 'y quien llama sabe que antes declaró menos de 21 (despuesDeMenor)');
    ok(ED.cumple21({ y: 2004, m: 2, d: 29 }, { y: 2025, m: 2, d: 28 }) === false && ED.cumple21({ y: 2004, m: 2, d: 29 }, { y: 2025, m: 3, d: 1 }) === true
      && ED.cumple21({ y: 2004, m: 2, d: 29 }, { y: 2025, m: 2, d: 29 }) === false && ED.cumple21({ y: 2003, m: 2, d: 28 }, { y: 2024, m: 2, d: 28 }) === true, '29 de febrero: cumple el 1 de marzo en un año que no es bisiesto');
    const rFut = await ED.declararEdad(cora, iso({ y: hy + 1, m: 1, d: 1 }), 'checkout');
    const rNo = await ED.declararEdad(cora, '2001-02-30', 'checkout');
    const rTexto = await ED.declararEdad(cora, 'ayer', 'checkout');
    ok(!rFut.ok && rFut.motivo === 'fecha' && !rNo.ok && rNo.motivo === 'fecha' && !rTexto.ok && rTexto.motivo === 'fecha'
      && (await v1(`select count(*)::int as n from age_attestations where user_id = $1::uuid`, [cora])).n === 0, 'fecha futura, que no existe o que no es fecha: se pide otra vez y no cuenta como «menor»');
    const rUs = await ED.declararEdad(cora, us(NAC), 'cuenta');
    ok(!rUs.ok && rUs.motivo === 'fecha' && (await v1(`select count(*)::int as n from age_attestations where user_id = $1::uuid`, [cora])).n === 0, 'el servidor acepta solo AAAA-MM-DD (MM/DD/AAAA lo convierte la pantalla)');
    const rIso = await ED.declararEdad(cora, iso(NAC), 'cuenta');
    ok(rIso.ok && rIso.resultado === 'ok', 'AAAA-MM-DD sí');
    let tope = null;
    for (let i = 0; i < 6 && !tope; i++) { const r = await ED.declararEdad(cora, iso(NAC), 'checkout'); if (!r.ok) tope = { i, r }; }
    ok(tope && tope.r.motivo === 'intentos' && (await v1(`select count(*)::int as n from age_attestations where user_id = $1::uuid`, [cora])).n === 5, `tope del día (alcohol_edad_intentos_dia = 5): la sexta no entra`);
    await atrasar(`update age_attestations set declared_at = declared_at - interval '181 days' where user_id = $1::uuid`, [ana]);
    ok(!(await ED.edad21Vigente(ana)), 'la declaración vence a los 180 días (alcohol_edad_recordar_dias): se vuelve a pedir');
    const att = await v1(`select a.id::text, a.terms_version, a.min_age, a.context, a.operation_id from age_attestations a where a.user_id = $1::uuid order by a.id desc limit 1`, [bea]);
    ok(att.terms_version === ED.DECLARACION_EDAD.version && att.min_age === 21 && att.context === 'checkout' && att.operation_id === null, `queda el resultado con la versión del texto que aceptó (${att.terms_version})`);
    ok(ED.DECLARACION_EDAD.es.length > 80 && ED.DECLARACION_EDAD.en.length > 80 && !/[\u{1F300}-\u{1FAFF}]/u.test(ED.DECLARACION_EDAD.es + ED.DECLARACION_EDAD.en), 'el texto que se acepta, en ES y EN, sin emoji');

    // ── 3. Identificación (los pedidos de prueba) ──
    const NEG = 'sabor-dominicano', OTRO = 'bufete-almonte';
    const dueno = (await v1(`select owner_user_id::text as u from businesses where id = $1`, [NEG])).u;
    const drv = async (u) => (await v1(`insert into delivery_drivers (business_id, user_id, display_name, phone, status) values ($1, $2::uuid, 'Prueba Rep', $3, 'active') returning id::text`, [NEG, u, '+1570555' + String(Math.floor(Math.random() * 1e4)).padStart(4, '0')])).id;
    const dDario = await drv(dario), dEli = await drv(eli);
    // 13 dic (9al-6, 0443) · Un pedido con alcohol solo se asigna a un repartidor con su constancia RAMP aprobada y vigente (operations_alcohol_repartidor):
    // los dos la tienen (como la deja el equipo con alcohol_ramp_revisar; aquí el dueño, en la misma transacción que se deshace).
    for (const [u, d] of [[dario, dDario], [eli, dEli]]) {
      const cert = (await v1(`insert into driver_alcohol_certs (user_id, driver_id, business_id, city_id, object_key, expires_on, created_by) values ($1::uuid, $2::bigint, $3, 'hzl', 'privado/ramp/' || gen_random_uuid() || '.jpg', current_date + 365, $1::uuid) returning id::text`, [u, d, NEG])).id;
      await q(`update driver_alcohol_certs set status = 'approved', reviewed_by = $2::uuid, reviewed_at = now() where id = $1::bigint`, [cert, u]);
    }
    await q(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2::uuid, 'staff', 'Fede Prueba', 'active')`, [NEG, fede]);
    let nOp = 0;
    const pedido = async ({ cliente = ana, modo = 'delivery', etapa = 'on_the_way', alcohol = true, driver = dDario, estado = 'confirmed' } = {}) => (await v1(
      `insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, client_key, alcohol, driver_id)
       values ($1, 'order', 'hzl', $2, $3::uuid, $4, $5, $6, 'app', $7::uuid, $8, $9::bigint) returning id::text`,
      [`T9AL2-${Date.now().toString(36)}-${++nOp}`, NEG, cliente, estado, etapa, modo, randomUUID(), alcohol, modo === 'delivery' ? driver : null])).id;
    const vista = (o = {}) => ({ vista: true, tipo: 'licencia', estado: 'PA', nacimiento: iso(ID_NAC), vence: iso(ID_VENCE), fotoCoincide: true, nombreCoincide: true, sobrio: true, ...o });
    const fila = (id) => v1(`select result, id_kind, id_state, id_expiry_ok, age_ok, name_ok, photo_ok, sober_ok, by_kind, where_at, city_id, business_id, geo is not null as geo from alcohol_id_checks where id = $1::bigint`, [id]);

    console.log('\n3. La identificación en la mano');
    const op1 = await pedido();
    const a1 = await ID.revisarId(dario, 'repartidor', op1, vista(), { lat: 40.9584, lng: -75.9746 });
    const f1 = a1.ok ? await fila(a1.id) : null;
    ok(a1.ok && a1.resultado === 'ok' && a1.entregar && f1.result === 'ok' && f1.age_ok && f1.id_expiry_ok && f1.name_ok && f1.photo_ok && f1.sober_ok && f1.where_at === 'puerta' && f1.by_kind === 'repartidor' && f1.city_id === 'hzl' && f1.business_id === NEG && f1.geo,
      'el repartidor asignado, en camino, con los cinco sí: «ok», en la puerta, con su ubicación; ciudad y negocio salen del pedido');
    const a1b = await ID.revisarId(dario, 'repartidor', op1, vista());
    ok(a1b.ok && a1b.id === a1.id && (await v1(`select count(*)::int as n from alcohol_id_checks where operation_id = $1::bigint`, [op1])).n === 1, 'el doble toque devuelve la misma revisión (no duplica)');
    ok((await v1(`select alcohol_revision_ok($1::bigint, $2::uuid)::text as a, alcohol_revision_ok($1::bigint, $3::uuid) as b, alcohol_revision_ok($1::bigint, null)::text as c`, [op1, dario, eli])).a === a1.id
      && (await v1(`select alcohol_revision_ok($1::bigint, $2::uuid) as b`, [op1, eli])).b === null, 'alcohol_revision_ok: la «ok» de ESE repartidor para ESE pedido (lo que exigirá «Entregado»)');
    const casos = [
      ['menor', vista({ nacimiento: iso(menos(21, -1)) }), 'tiene 20 años y 364 días'],
      ['id_vencida', vista({ vence: iso(menos(0, 1)) }), 'la identificación venció ayer'],
      ['no_coincide', vista({ nombreCoincide: false }), 'el nombre no es el del pedido'],
      ['no_coincide', vista({ fotoCoincide: 'true' }), 'solo `true` cuenta como sí (un texto «true» no)'],
      ['tomado', vista({ sobrio: false }), 'se ve bajo los efectos del alcohol'],
    ];
    for (const [esperado, entrada, que] of casos) {
      const op = await pedido();
      const r = await ID.revisarId(dario, 'repartidor', op, entrada);
      const f = r.ok ? await fila(r.id) : null;
      ok(r.ok && r.resultado === esperado && !r.entregar && f?.result === esperado && /No entregues/.test(r.msg.es) && /Do not hand/.test(r.msg.en), `${que}: «${esperado}», no se entrega`);
    }
    {
      const op = await pedido();
      const r = await ID.revisarId(dario, 'repartidor', op, vista({ vence: hoyTxt }));
      ok(r.ok && r.resultado === 'ok', 'la identificación que vence HOY todavía vale');
    }
    for (const m of ['sin_id', 'se_nego', 'no_esta']) {
      const op = await pedido();
      const r = await ID.revisarId(dario, 'repartidor', op, { vista: false, motivo: m });
      const f = r.ok ? await fila(r.id) : null;
      ok(r.ok && r.resultado === m && !r.entregar && f && f.id_kind === null && f.age_ok === null && f.photo_ok === null, `${m}: sin identificación a la vista, sin ningún sí/no`);
    }
    const op2 = await pedido();
    const no = async (who, quien, op, que, re) => { const r = await ID.revisarId(who, quien, op, vista()); ok(!r.ok && re.test(r.msg.es) && r.msg.en.length > 5, `${que} (${r.ok ? 'entró' : r.msg.es})`); };
    await no(eli, 'repartidor', op2, 'otro repartidor del negocio no revisa un pedido que no es suyo', /ya no es tuyo/);
    await no(gina, 'equipo', op2, 'alguien de fuera no revisa', /no se revisa aquí|no eres parte/i);
    await no(ana, 'repartidor', op2, 'la persona del pedido no revisa su propio pedido', /propio pedido/);
    await no(dario, 'repartidor', await pedido({ alcohol: false }), 'un pedido sin alcohol no se revisa', /no lleva alcohol/);
    await no(dario, 'repartidor', await pedido({ etapa: 'preparing' }), 'antes de ir en camino, no', /Recogí/);
    await no(dario, 'repartidor', await pedido({ estado: 'done' }), 'un pedido que ya no está activo, no', /ya no está activo/);
    const pick = await pedido({ modo: 'pickup', etapa: 'ready' });
    const rm = await ID.revisarId(fede, 'equipo', pick, vista());
    const rmf = rm.ok ? await fila(rm.id) : null;
    ok(rm.ok && rm.resultado === 'ok' && rmf.where_at === 'mostrador' && rmf.by_kind === 'equipo' && !rmf.geo, 'un miembro del equipo, en el mostrador de un pedido para recoger: «ok»');
    await no(dario, 'repartidor', pick, 'el repartidor no revisa un pedido para recoger', /no se revisa aquí/);
    await no(fede, 'equipo', await pedido(), 'el equipo no revisa en el mostrador un pedido a domicilio', /no se revisa aquí/);
    await no(gina, 'equipo', await pedido({ modo: 'pickup', etapa: 'ready' }), 'quien no es del negocio no revisa en su mostrador', /no eres parte/i);
    if (dueno) await no(dueno, 'equipo', await pedido({ cliente: dueno, modo: 'pickup', etapa: 'ready' }), 'el dueño como cliente de su propio negocio no se revisa a sí mismo', /propio pedido/);
    const op5 = await pedido();
    let corte = null;
    for (let i = 0; i < 6 && !corte; i++) { const r = await ID.revisarId(dario, 'repartidor', op5, { vista: false, motivo: 'no_esta' }); if (!r.ok) corte = { i, r }; }
    ok(corte && corte.i === 5 && /ya no se puede revisar/i.test(corte.r.msg.es), 'tope de revisiones por pedido (alcohol_id_intentos = 5): la sexta no entra y dice que no se entregue');
    const mala = await ID.revisarId(dario, 'repartidor', await pedido(), vista({ nacimiento: '1979-13-40' }));
    ok(!mala.ok && /fechas/.test(mala.msg.es), 'una fecha que no existe en la identificación: se pide otra vez');

    console.log('\n4. La base');
    const insOk = `insert into alcohol_id_checks (operation_id, city_id, business_id, where_at, by_kind, by_user_id, result, id_kind, id_expiry_ok, age_ok, name_ok, photo_ok, sober_ok)
      values ($1::bigint, 'hzl', $2, 'puerta', 'repartidor', $3::uuid, 'ok', 'licencia', true, $4, true, true, true)`;
    ok(/alcohol_id_checks_ok/.test(await falla(insOk, [op2, NEG, dario, false]) ?? ''), '«ok» con la edad en no: la base lo rechaza (alcohol_id_checks_ok), también al dueño');
    ok(/alcohol_id_checks_sin_id/.test(await falla(`insert into alcohol_id_checks (operation_id, city_id, business_id, where_at, by_kind, by_user_id, result, age_ok) values ($1::bigint, 'hzl', $2, 'puerta', 'repartidor', $3::uuid, 'sin_id', true)`, [op2, NEG, dario]) ?? ''), '«sin identificación» con un sí/no: la base lo rechaza');
    ok(/alcohol_id_checks_motivo/.test(await falla(`insert into alcohol_id_checks (operation_id, city_id, business_id, where_at, by_kind, by_user_id, result, id_kind, age_ok) values ($1::bigint, 'hzl', $2, 'puerta', 'repartidor', $3::uuid, 'menor', 'licencia', true)`, [op2, NEG, dario]) ?? ''), '«menor» con la edad en sí: la base lo rechaza');
    ok(/permission denied/.test(await falla(insOk, [op2, NEG, dario, true], `usuario:${dario}`) ?? ''), 'la app no escribe una revisión sin la función (ni siendo quien revisa)');
    ok(/permission denied/.test(await falla(`insert into age_attestations (user_id, city_id, result, context, terms_version) values ($1::uuid, 'hzl', 'ok', 'checkout', 'alc-edad-2026-12')`, [gina], `usuario:${gina}`) ?? ''), 'la app no declara la edad sin la función (sin la espera ni el tope)');
    ok(/42501|acceso/.test(await falla(`select alcohol_edad_declarar($1::uuid, 'hzl', 'ok', 'checkout', 'alc-edad-2026-12', null)`, [gina], `usuario:${ana}`) ?? ''), 'declarar por otra persona: 42501');
    ok(/42501|acceso/.test(await falla(`select alcohol_id_registrar($1::bigint, $2::uuid, 'repartidor', 'puerta', 'ok', 'licencia', null, true, true, true, true, true, null, null)`, [op2, dario], `usuario:${ana}`) ?? ''), 'revisar en nombre de otro: 42501');
    ok(/solo inserción/.test(await falla(`update alcohol_id_checks set result = 'ok' where id = $1::bigint`, [a1.id]) ?? '') && /solo inserción/.test(await falla(`delete from alcohol_id_checks where id = $1::bigint`, [a1.id]) ?? ''), 'una revisión no se cambia ni se borra');
    ok(/solo inserción/.test(await falla(`update age_attestations set result = 'ok' where user_id = $1::uuid and result = 'menor'`, [bea]) ?? '') && /solo inserción/.test(await falla(`delete from age_attestations where user_id = $1::uuid`, [bea]) ?? ''), 'una declaración no se cambia ni se borra');
    const opAna = await pedido();
    ok((await falla(`update age_attestations set operation_id = $1::bigint where id = $2::bigint`, [opAna, (await v1(`select a.id::text from age_attestations a where a.user_id = $1::uuid order by a.id desc limit 1`, [ana])).id])) === null, 'la declaración se ata UNA vez a un pedido de la misma persona');
    ok(/solo inserción/.test(await falla(`update age_attestations set operation_id = $1::bigint where id = $2::bigint`, [op2, att.id]) ?? ''), 'pero no a un pedido de otra persona');
    ok(/no deja de tenerlo/.test(await falla(`update operations set alcohol = false where id = $1::bigint`, [op1]) ?? ''), 'el alcohol de un pedido no se quita');
    const tipos = (await q(`select table_name, column_name, data_type from information_schema.columns where table_name in ('age_attestations', 'alcohol_id_checks') and (data_type in ('date', 'bytea') or column_name ~ '(birth|nac|dob|photo_key|image|imagen|number|numero)')`)).rows;
    ok(tipos.length === 0, `ninguna columna de fecha, imagen ni número de ID en las dos tablas (${tipos.map((x) => x.column_name).join(', ') || 'ninguna'})`);

    console.log('\n5. Quién ve qué (RLS)');
    const ver = async (acc) => (await comoQuien(acc, `select user_id::text as u from age_attestations`)).rows.map((x) => x.u);
    const vB = await ver(`usuario:${bea}`);
    ok(vB.length === 2 && vB.every((u) => u === bea), 'cada persona ve solo sus declaraciones');
    ok((await ver(null)).length === 0, 'sin declarar quién pide, ninguna (falla cerrada)');
    ok((await ver(`negocio:${NEG}`)).length === 0, 'el negocio no lee declaraciones de edad');
    ok((await comoQuien(`usuario:${ana}`, `select id from alcohol_id_checks`)).rows.length === 0 && (await comoQuien(`negocio:${NEG}`, `select id from alcohol_id_checks`)).rows.length === 0, 'las revisiones no se leen directo (solo por alcohol_revision_de)');
    const rvAna = await ID.revisionDe({ usuario: ana }, op1), rvNeg = await ID.revisionDe({ negocio: NEG }, op1), rvOtro = await ID.revisionDe({ negocio: OTRO }, op1);
    const rvGina = await ID.revisionDe({ usuario: gina }, op1), rvEq = await ID.revisionDe({ sistema: 'prueba' }, op1);
    const rvDario = await ID.revisionDe({ usuario: dario }, op1);
    ok(rvAna.ok && rvAna.revisiones.length === 1 && rvAna.revisiones[0].punto === null && rvAna.revisiones[0].quienId === null, 'la persona del pedido ve su revisión, sin la ubicación ni quién la hizo');
    ok(rvNeg.ok && rvNeg.revisiones.length === 1 && rvNeg.revisiones[0].punto === null && rvNeg.revisiones[0].quienId === dario, 'el negocio ve las de sus pedidos, con quién revisó y sin la ubicación');
    ok(rvDario.ok && rvDario.revisiones.length === 1 && rvDario.revisiones[0].quienId === dario && rvDario.revisiones[0].punto === null, 'quien revisó ve la suya, sin la ubicación');
    ok(!rvOtro.ok && rvOtro.revisiones.length === 0 && rvGina.revisiones.length === 0, 'otro negocio u otra persona: nada');
    ok(rvEq.ok && rvEq.revisiones[0].punto && Math.abs(rvEq.revisiones[0].punto.lat - 40.9584) < 1e-6 && rvEq.revisiones[0].quienId === dario, 'el equipo y el sistema, con la ubicación y quién revisó');
    // El archivo de «Tus datos» (datosDeCuenta + vistaPrevia, los reales, como el sistema de exportar): el cliente recibe las revisiones de SUS pedidos
    // (por customer_user_id, que el disparador copia del pedido), sin quién revisó ni la ubicación; quien revisó no se lleva las de los pedidos de otros.
    const archivo = (u) => enFila(() => conSp(() => comoApp(async () => {
      await declarar(C, 'sistema:exportar');
      return X9.vistaPrevia(await X9.datosDeCuenta(u, C), C, 1000);
    })));
    const parte = (a) => a.find((x) => x.k === 'revisiones_de_identificacion');
    const aAna = parte(await archivo(ana)), aDario = parte(await archivo(dario));
    const cols = aAna ? Object.keys(aAna.filas[0] ?? {}) : [];
    const nAna = (await v1(`select count(*)::int as n from alcohol_id_checks c join operations o on o.id = c.operation_id where o.user_id = $1::uuid`, [ana])).n;
    ok(aAna && aAna.n === nAna && nAna > 0 && cols.includes('result') && cols.includes('customer_user_id') && !cols.some((k) => /by_user|geo|lat|lng/.test(k)) && !JSON.stringify(aAna.filas).includes(dario),
      `«Tus datos» del cliente: las ${nAna} revisiones de sus pedidos, sin quién revisó ni ubicación (${cols.join(', ')})`);
    ok(!aDario, 'quien revisó no se lleva en su archivo las revisiones de los pedidos de otros');

    // ── 6. La segunda revisión ──
    console.log('\n6. Un «no» nunca se pierde; solo la misma persona; la app sin insert; el mostrador listo; la ciudad del pedido');
    {
      // ALTA: «ok» y después «menor» de la misma persona → se registra, no se entrega, la «ok» deja de valer y ya no hay «ok».
      const op = await pedido();
      const r1 = await ID.revisarId(dario, 'repartidor', op, vista());
      const r2 = await ID.revisarId(dario, 'repartidor', op, vista({ nacimiento: iso(menos(21, -1)) }));
      const n2 = (await v1(`select count(*)::int as n from alcohol_id_checks where operation_id = $1::bigint`, [op])).n;
      ok(r1.ok && r1.entregar && r2.ok && r2.resultado === 'menor' && !r2.entregar && r2.id !== r1.id && n2 === 2 && /No entregues/.test(r2.msg.es),
        `«ok» y después «menor» (misma persona): el «no» se registra y dice que no se entregue (${r2.ok ? r2.msg.es : 'falló'})`);
      ok((await v1(`select alcohol_revision_ok($1::bigint, null) as a, alcohol_revision_ok($1::bigint, $2::uuid) as b`, [op, dario])).a === null
        && (await v1(`select alcohol_revision_ok($1::bigint, $2::uuid) as b`, [op, dario])).b === null, 'alcohol_revision_ok: la «ok» con un «no» después ya no vale (de nadie)');
      const r3 = await ID.revisarId(dario, 'repartidor', op, vista());
      ok(!r3.ok && /vuelve a la tienda/.test(r3.msg.es) && /back to the store/.test(r3.msg.en) && (await v1(`select count(*)::int as n from alcohol_id_checks where operation_id = $1::bigint`, [op])).n === 2,
        'tras «menor», el pedido ya no admite «ok»: vuelve a la tienda (no se escribe nada)');
      const rv = await ID.revisionDe({ usuario: ana }, op);
      ok(rv.revisiones.length === 2 && rv.ok === false, 'revisionDe: dos revisiones y «ok» falso (lo dice la base)');
    }
    for (const [neg, entrada, cierra] of [['tomado', vista({ sobrio: false }), true], ['no_coincide', vista({ fotoCoincide: false }), true], ['id_vencida', vista({ vence: iso(menos(0, 1)) }), false]]) {
      const op = await pedido();
      await ID.revisarId(dario, 'repartidor', op, vista());
      const rn = await ID.revisarId(dario, 'repartidor', op, entrada);
      const ro = await ID.revisarId(dario, 'repartidor', op, vista());
      const vale = (await v1(`select alcohol_revision_ok($1::bigint, null)::text as a`, [op])).a;
      ok(rn.ok && rn.resultado === neg && (cierra ? (!ro.ok && vale === null) : (ro.ok && ro.resultado === 'ok' && vale === ro.id)),
        cierra ? `«ok», «${neg}» y otra «ok»: la segunda no entra (vuelve a la tienda)` : `«ok», «${neg}» y otra «ok» (otra identificación): entra y es la que vale`);
    }
    {
      // Un «no» sin cierre (se negó) tras un «ok», y otra «ok» de la misma persona: entra nueva (no es la «repetida» de antes).
      const op = await pedido();
      const a = await ID.revisarId(dario, 'repartidor', op, vista());
      const b = await ID.revisarId(dario, 'repartidor', op, { vista: false, motivo: 'se_nego' });
      const c = await ID.revisarId(dario, 'repartidor', op, vista());
      ok(a.ok && b.ok && b.resultado === 'se_nego' && c.ok && c.id !== a.id && (await v1(`select alcohol_revision_ok($1::bigint, null)::text as a`, [op])).a === c.id,
        '«ok», «se negó» y «ok» otra vez: la última «ok» es nueva y es la que vale');
      // Pasado el tope: el «no» que anula un «ok» entra igual; después, nada.
      const opT = await pedido();
      for (let i = 0; i < 4; i++) await ID.revisarId(dario, 'repartidor', opT, { vista: false, motivo: 'no_esta' });
      const okT = await ID.revisarId(dario, 'repartidor', opT, vista());
      const noT = await ID.revisarId(dario, 'repartidor', opT, { vista: false, motivo: 'se_nego' });
      const otroT = await ID.revisarId(dario, 'repartidor', opT, { vista: false, motivo: 'no_esta' });
      const okT2 = await ID.revisarId(dario, 'repartidor', opT, vista());
      ok(okT.ok && okT.entregar && noT.ok && noT.resultado === 'se_nego' && !otroT.ok && !okT2.ok && (await v1(`select alcohol_revision_ok($1::bigint, null) as a`, [opT])).a === null
        && (await v1(`select count(*)::int as n from alcohol_id_checks where operation_id = $1::bigint`, [opT])).n === 6,
        'en el tope (5), el «no» que anula la «ok» entra (6); después ni otro «no» ni otra «ok»');
    }
    {
      // Solo la MISMA persona: el equipo o el sistema no declaran ni registran por otro (aunque acceso_exigir_persona los deje pasar).
      const opE = await pedido();
      ok(/42501|solo la persona/.test(await falla(`select alcohol_edad_declarar($1::uuid, 'hzl', 'ok', 'checkout', 'alc-edad-2026-12', null)`, [gina], `equipo:${randomUUID()}`) ?? ''), 'el equipo no declara la edad por otra persona');
      ok(/42501|solo la persona/.test(await falla(`select alcohol_edad_declarar($1::uuid, 'hzl', 'ok', 'checkout', 'alc-edad-2026-12', null)`, [gina], 'sistema:prueba') ?? ''), 'el sistema no declara la edad por otra persona');
      ok(/solo quien la hizo/.test(await falla(`select alcohol_id_registrar($1::bigint, $2::uuid, 'repartidor', 'puerta', 'ok', 'licencia', null, true, true, true, true, true, null, null)`, [opE, dario], 'sistema:prueba') ?? ''), 'el sistema no registra una revisión en nombre del repartidor');
      ok(/solo quien la hizo/.test(await falla(`select alcohol_id_registrar($1::bigint, $2::uuid, 'repartidor', 'puerta', 'ok', 'licencia', null, true, true, true, true, true, null, null)`, [opE, dario], `equipo:${randomUUID()}`) ?? ''), 'el equipo tampoco');
      // La app no inserta en las dos tablas aunque ponga la marca de la función (no tiene el permiso).
      const conMarca = (marca, t, v) => enFila(() => conSp(() => comoApp(async () => {
        await declarar(C, `usuario:${gina}`); await C.query(`select set_config($1, '1', true)`, [marca]); return C.query(t, v);
      }))).then(() => null, (e) => String(e.message));
      ok(/permission denied/.test(await conMarca('tl.alc_edad', `insert into age_attestations (user_id, city_id, result, context, terms_version) values ($1::uuid, 'hzl', 'ok', 'checkout', 'alc-edad-2026-12')`, [gina]) ?? ''),
        'la app con la marca tl.alc_edad puesta no inserta una declaración (sin permiso de insert)');
      ok(/permission denied/.test(await conMarca('tl.alc_id', `insert into alcohol_id_checks (operation_id, city_id, business_id, where_at, by_kind, by_user_id, result, id_kind, id_expiry_ok, age_ok, name_ok, photo_ok, sober_ok) values ($1::bigint, 'hzl', $2, 'puerta', 'repartidor', $3::uuid, 'ok', 'licencia', true, true, true, true, true)`, [opE, NEG, gina]) ?? ''),
        'la app con la marca tl.alc_id puesta no inserta una revisión (sin permiso de insert)');
      ok(/permission denied/.test(await falla(`update age_attestations set operation_id = null where false`, [], `usuario:${gina}`) ?? '') && /permission denied/.test(await falla(`delete from alcohol_id_checks where false`, [], `usuario:${gina}`) ?? ''),
        'ni update ni delete (ni siquiera «where false»)');
      // El mostrador: el pedido tiene que estar listo.
      await no(fede, 'equipo', await pedido({ modo: 'pickup', etapa: 'preparing' }), 'en el mostrador, un pedido que todavía no está listo: no', /listo/);
      // La ciudad del día y de la declaración: la del pedido (aunque se diga otra); un pedido de otra persona, no.
      const opC = await pedido({ cliente: gina });
      const rc = await ED.declararEdad(gina, iso(NAC), 'checkout', { ciudad: 'alw', operacion: opC });
      const fc = await v1(`select city_id, operation_id::text as op from age_attestations where user_id = $1::uuid order by id desc limit 1`, [gina]);
      ok(rc.ok && fc && fc.city_id === 'hzl' && fc.op === opC, `con pedido, la ciudad es la del pedido (dijo «alw», quedó «${fc?.city_id}»)`);
      const rx = await ED.declararEdad(gina, iso(NAC), 'checkout', { operacion: op1 });
      ok(!rx.ok && rx.motivo === 'ciudad', 'con el pedido de otra persona: no declara');
      ok((await falla(`select alcohol_edad_declarar($1::uuid, 'alw', 'ok', 'checkout', 'alc-edad-2026-12', $2::bigint)`, [gina, opC])) === null
        && (await v1(`select city_id from age_attestations where user_id = $1::uuid order by id desc limit 1`, [gina])).city_id === 'hzl', 'y la base pone la del pedido aunque la llamen con otra');
      // El orden es el del id: un «menor» escrito después anula la «ok» aunque su hora quedara antes (dos transacciones que se cruzan).
      ok(await ED.edad21Vigente(gina), 'gina, vigente antes del «menor»');
      await atrasar(`insert into age_attestations (user_id, city_id, result, context, terms_version, declared_at)
        select $1::uuid, 'hzl', 'menor', 'cuenta', 'alc-edad-2026-12', min(a.declared_at) - interval '1 second' from age_attestations a where a.user_id = $1::uuid`, [gina]);
      ok(!(await ED.edad21Vigente(gina)), 'un «menor» posterior por id (con la hora antes) anula la «ok» vigente');
    }

    // ── 2. La fecha tecleada no queda en ningún lado ──
    console.log('\n2. La fecha tecleada no queda en ningún lado');
    const PAT = [...formas(NAC), ...formas(ID_NAC), ...formas(ID_VENCE)];
    const re = PAT.map((x) => x.replace(/[/.-]/g, '\\$&')).join('|');
    const tablas = (await q(`select format('%I.%I', schemaname, tablename) as t from pg_tables where schemaname not in ('pg_catalog', 'information_schema')`)).rows.map((x) => x.t);
    const buscar = async () => { const en = []; for (const t of tablas) { const n = (await q(`select count(*)::int as n from ${t} x where x::text ~ $1`, [re])).rows[0].n; if (n) en.push(`${t}:${n}`); } return en; };
    const t0 = Date.now(), hallado = await buscar();
    ok(hallado.length === 0, `en ninguna de las ${tablas.length} tablas, en ${PAT.length} formatos (${hallado.join(', ') || 'nada'}; ${Math.round((Date.now() - t0) / 1000)} s)`);
    // La búsqueda de verdad encuentra: una fila de prueba con la fecha (en una tabla que sí la guardaría) aparece; se deshace en el acto.
    const sonda = await enFila(async () => { await C.query('savepoint sonda'); try { await C.query(`create temp table sonda_9al2 (x text)`); await C.query(`insert into sonda_9al2 values ($1)`, [`nacio el ${us(NAC)}`]); return (await C.query(`select count(*)::int as n from sonda_9al2 x where x::text ~ $1`, [re])).rows[0].n; } finally { await C.query('rollback to savepoint sonda'); } });
    ok(sonda === 1, 'y la búsqueda encuentra la fecha cuando está (la sonda, deshecha)');
    const salida = consola.join('');
    ok(!new RegExp(re).test(salida), 'ni en lo que la prueba y las librerías escribieron en la consola');
    // El registro de Postgres va a la salida de errores del contenedor: se leen las dos. Que de verdad se leyó lo de ESTA corrida lo prueba un error que
    // la prueba provocó (el «no deja de tenerlo» de arriba). 24 dic · Seguridad · S-75 · Y ese registro ya no lleva la consulta ni el detalle.
    const L = spawnSync('docker', ['logs', '--since', inicio, ENT.DB], { encoding: 'utf8', maxBuffer: 64 << 20 });
    const reg = `${L.stdout ?? ''}${L.stderr ?? ''}`;
    ok(L.status === 0 && /no deja de tenerlo/.test(reg) && !/(STATEMENT|DETAIL):/.test(reg) && !new RegExp(re).test(reg), `ni en el registro del contenedor de la base (${reg.split('\n').length - 1} líneas de esta corrida, con sus errores, sin la consulta ni el detalle)`);
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cayó: ${String(e?.stack ?? e).slice(0, 600)}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones${fallas ? ` · ${fallas} FALLAS` : ''}`);
  process.exit(fallas ? 1 : 0);
})();
