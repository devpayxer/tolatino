// 7 dic (9w-12q1) · Super Admin del reparto: «Abrir el código» del tramo (auditoría del triángulo de 9w, hueco 1: el código bloqueado al quinto intento no
// tenía salida). Dos partes:
//   A. LA LIBRERÍA Y LA BASE REALES, en UNA transacción que se deshace:
//      1. El código se bloquea al quinto equivocado y, bloqueado, la base no deja tocarlo (ni a mano, ni con una bandera de sesión, ni con una apertura falsa).
//      2. «Abrir el código» (reparto-codigo-admin.ts + tramo_codigo_abrir, 0308): permiso, motivo, ciudad del rol, lo suyo (lo decide otra persona), solo
//         bloqueado y en la entrega; la base lo vuelve a exigir aunque la llamen directo.
//      3. Abrirlo bien: reinicia los intentos SIN cambiar el código ni borrar el historial (delivery_leg_code_opens y audit_entries, solo de inserción),
//         avisa al repartidor, y el repartidor verifica y entrega.
//      4. Una sola vez por tramo.
//      5. El detalle del envío (envioDe) trae lo que la pantalla necesita, y nunca el código.
//   B. CON DATOS GUARDADOS (prepararGuardado, que se deshacen): dos aperturas a la vez desde dos conexiones (solo una pasa) y la pantalla servida (el detalle
//      con el código bloqueado a 390 y a 1440: la nota, «Abrir el código», el diálogo con motivo, abrirlo y el detalle después; ES y una en EN).
// Uso: PRUEBAS_URL=… DATABASE_URL=… node pruebas/e2e/adm9w12q1.cjs  (con correr.mjs --servir). Capturas en $ADM9W12Q1_CAPTURAS (por defecto, la salida de las pruebas).
const ENT = require('../lib/entorno.cjs');
const ENV = require('../lib/envios-prueba.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const { hidratado } = require('../lib/hidratado.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const OUT = (process.env.ADM9W12Q1_CAPTURAS ?? `${ENT.SALIDA ?? '/tmp'}/`).replace(/\/?$/, '/');

// La librería real con la base real; los avisos, anotados.
function montarLib(X) {
  const AV = [];
  const L = cargar('apps/web/lib/reparto-codigo-admin.ts', { './db': X.B, './admin': {}, './avisos': { avisar: async (u, tpl, v, o) => { AV.push({ u, tpl, v, o }); return true; } } });
  return { L, AV };
}
const quien = (id, o = {}) => ({ id, role: 'admin', cities: [], ciudadesRol: [], puede: () => true, ...o });
// Un tramo del negocio en la puerta (at_dropoff), con el fijo del negocio o con otro repartidor (un repartidor lleva un viaje a la vez).
const montarPuerta = (X) => async (rep = X.fijo, u = X.uFijo) => {
  const { nuevo, tramos, abrir, asignar, E, foto, pide, NEG, enElLugar } = X;
  const n = await nuevo({ userId: pide, negocio: NEG }, { tipo: 'deliver', paga: 'business' });
  const [t] = await tramos(n.id);
  await abrir(n.id, t.id); const as = await asignar(t.id, rep); if (!as.ok) throw new Error(`asignar: ${as.msg?.es}`);
  const mv = async (a) => { if (a === 'at_pickup' || a === 'at_dropoff') await enElLugar(u, t.id, a === 'at_pickup' ? 'pickup' : 'dropoff'); const r = await E.moverTramo({ userId: u, papel: 'driver' }, t.id, a); if (!r.ok) throw new Error(`${a}: ${r.msg.es}`); };
  await mv('at_pickup'); await E.pruebaTramo(u, t.id, 'recogida', await foto(u, { leg: t.id })); await mv('picked_up'); await mv('at_dropoff');
  return { ...t, numero: n.numero, op: n.id };
};

async function parteA() {
  console.log('A. «Abrir el código» (la librería y la base reales)');
  const X = await ENV.preparar();
  try {
    const { v1, suelta, falla, atrasar, pide, uFijo, admin, E, B, usuario, intento } = X;
    const { L, AV } = montarLib(X);
    const enLaPuerta = montarPuerta(X);
    // Dos personas del equipo con «Transacciones › aprobar» (la base lo exige) y una sin ese permiso.
    const otraAdmin = await usuario('Elisa');
    for (const u of [admin, otraAdmin]) await suelta(`insert into staff_members (user_id, role, cities, status) values ($1::uuid, 'admin', '{}', 'active') on conflict (user_id) do update set role = 'admin', status = 'active', cities = '{}'`, [u]);
    ok((await v1(`select equipo_puede($1::uuid, 'tx', 'aprobar') as p`, [admin])).p === true, 'el rol admin tiene «Transacciones › aprobar» en la base');
    const rolSin = (await v1(`select r.key from staff_roles r where not exists (select 1 from role_permissions p where p.role = r.key and p.section = 'tx' and p.action = 'aprobar' and p.allowed) order by r.key limit 1`))?.key;
    const sinPermiso = await usuario('Sofía');
    if (rolSin) await suelta(`insert into staff_members (user_id, role, cities, status) values ($1::uuid, $2, '{}', 'active')`, [sinPermiso, rolSin]);
    ok(!!rolSin, `hay un rol del equipo sin «Transacciones › aprobar» (${rolSin ?? 'ninguno'})`);
    const otraCiudad = (await v1(`select id from cities where id <> 'hzl' order by id limit 1`)).id;
    const deOtraCiudad = await usuario('Olga');
    await suelta(`insert into staff_members (user_id, role, cities, status) values ($1::uuid, 'admin', array[$2::text], 'active')`, [deOtraCiudad, otraCiudad]);
    const codigo = async (leg) => (await v1(`select code from delivery_leg_codes where leg_id = $1::bigint`, [leg])).code;
    const malo = async (leg) => { const k = await codigo(leg); return k === '0000' ? '1111' : '0000'; };
    const estadoCodigo = (leg) => v1(`select attempts, locked_at is not null as bloqueado, verified_at is not null as verificado from delivery_leg_codes where leg_id = $1::bigint`, [leg]);
    const errar = async (leg, n) => { let r; for (let i = 0; i < n; i++) r = await E.codigoTramo(uFijo, leg, await malo(leg)); return r; };
    const baseNo = async (q, p, rx, que) => { const e = await falla(q, p); ok(!!e && rx.test(e), `${que}${e ? '' : ' (pasó)'}`); };

    const S = quien(admin);
    const no = async (res, rx, que) => ok(!res.ok && rx.test(res.msg.es) && !!res.msg.en, `${que} («${res.ok ? 'abrió' : res.msg.es}»)`);
    const abiertos = async () => (await v1(`select count(*)::int as n from delivery_leg_code_opens`)).n;
    const directo = (leg, u, m = 'Directo a la base') => [`select tramo_codigo_abrir($1::bigint, $2::uuid, $3)`, [leg, u, m]];
    const AD = cargar('apps/web/lib/admin-reparto-9w.ts', { './db': B, './reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), './llamada': { costoLlamadas: async () => null, llamadasDeTramos: async () => new Map() }, './repartidor-dinero': { costoConnect: async () => null } });
    const n0 = await abiertos();

    console.log('\n1. Sin bloquear no hay nada que abrir; al quinto se bloquea y, bloqueado, nadie lo toca a mano');
    const t1 = await enLaPuerta();
    await no(await L.abrirCodigoEquipo(S, t1.id, 'Todavía no se bloquea'), /no está bloqueado/, 'un código que no está bloqueado no se «abre»');
    await baseNo(...directo(t1.id, admin), /no está bloqueado/, 'ni directo en la base');
    const e0 = (await AD.envioDe(S, t1.numero)).tramos[0];
    ok(e0.codigoBloqueado === false && e0.puedeAbrirCodigo === false && e0.codigoAbierto === null, 'el detalle, sin bloquear: ni nota ni botón');
    let r = await errar(t1.id, 4);
    ok(!r.ok && !r.bloqueado && (await estadoCodigo(t1.id)).attempts === 4, 'cuatro equivocados todavía no bloquean');
    r = await errar(t1.id, 1);
    let ec = await estadoCodigo(t1.id);
    ok(!r.ok && r.bloqueado === true && ec.attempts === 5 && ec.bloqueado, 'el quinto bloquea');
    ok((await E.codigoTramo(uFijo, t1.id, await codigo(t1.id))).bloqueado === true, 'ya bloqueado, ni el código bueno entra');
    await baseNo(`update delivery_leg_codes set attempts = 0, locked_at = null where leg_id = $1::bigint`, [t1.id], /bloqueado \(lo abre el equipo/, 'un UPDATE a mano sobre el código bloqueado: el trigger lo rechaza');
    await suelta(`select set_config('tl.tramo_codigo_abrir', '1', true)`);
    await baseNo(`update delivery_leg_codes set attempts = 0, locked_at = null where leg_id = $1::bigint`, [t1.id], /bloqueado \(lo abre el equipo/, 'ni con una bandera de sesión (la del borrador anterior ya no abre nada)');
    await baseNo(`insert into delivery_leg_code_opens (leg_id, operation_id, city_id, opened_by, reason, attempts_before, locked_at) select leg_id, operation_id, city_id, $2::uuid, 'Apertura falsa', 3, locked_at from delivery_leg_codes where leg_id = $1::bigint`, [t1.id, admin], /solo se abre un código bloqueado/, 'una apertura escrita a mano con otros intentos: la base la rechaza');
    await baseNo(`insert into delivery_leg_code_opens (leg_id, operation_id, city_id, opened_by, reason, attempts_before, locked_at) select leg_id, operation_id, city_id, $2::uuid, 'Apertura falsa', attempts, locked_at from delivery_leg_codes where leg_id = $1::bigint`, [t1.id, uFijo], /lo abre el equipo/, 'y una a nombre de quien no es del equipo, también');
    ec = await estadoCodigo(t1.id);
    ok(ec.bloqueado && ec.attempts === 5, 'el código sigue bloqueado tras todos esos intentos');
    const e1 = (await AD.envioDe(S, t1.numero)).tramos[0];
    ok(e1.codigoBloqueado === true && e1.puedeAbrirCodigo === true && e1.codigoAbierto === null, 'el detalle, bloqueado en la entrega y sin abrir antes: nota y botón');
    ok((await AD.envioDe(quien(admin, { puede: (a, b) => b === 'ver' }), t1.numero)).tramos[0].puedeAbrirCodigo === false, 'solo con «Transacciones › ver»: se ve el bloqueo, sin botón');
    ok((await AD.envioDe(quien(pide), t1.numero)).tramos[0].puedeAbrirCodigo === false, 'quien pidió el envío (si es del equipo) no tiene el botón');
    // Cada valor del detalle: ninguno es el código (salvo un id o número que por azar coincida) y ninguna clave se llama «code»/«codigo».
    const k1 = await codigo(t1.id), hojas = [];
    const recorrer = (o, k = '') => { if (o && typeof o === 'object') for (const [a, b] of Object.entries(o)) { hojas.push(a); recorrer(b, a); } else if (String(o) === k1 && !/id$|^id|numero|seq|tramo|op$/i.test(k)) hojas.push(`!${k}`); };
    recorrer(await AD.envioDe(S, t1.numero));
    const malas = hojas.filter((h) => h.startsWith('!') || /^(code|codigo)$/i.test(h));
    ok(/^\d{4}$/.test(k1) && !malas.length, `el código nunca sale en el detalle (${malas.join(', ') || 'ni su valor ni una clave «code»'})`);

    console.log('\n2. Quién y con qué motivo (la app y la base)');
    await no(await L.abrirCodigoEquipo(S, t1.id, '  '), /motivo/, 'sin motivo no se abre');
    await no(await L.abrirCodigoEquipo(S, t1.id, 'x'.repeat(201)), /motivo/, 'con un motivo de más de 200 letras tampoco');
    await no(await L.abrirCodigoEquipo(quien(admin, { puede: (a, b) => b === 'ver' }), t1.id, 'Prueba de permiso'), /Tu rol/, 'sin «Transacciones › aprobar» no se abre');
    await no(await L.abrirCodigoEquipo(S, 'abc', 'Prueba de id'), /no existe/, 'un id que no es un número no existe');
    await no(await L.abrirCodigoEquipo(S, '999999999999', 'Prueba de tramo'), /no existe/, 'un tramo que no existe');
    await no(await L.abrirCodigoEquipo(quien(admin, { cities: [otraCiudad], ciudadesRol: [otraCiudad] }), t1.id, 'Prueba de ciudad'), /no existe/, 'un rol de otra ciudad no ve ese tramo');
    await no(await L.abrirCodigoEquipo(quien(pide), t1.id, 'Soy quien lo pidió'), /tu cuenta/, 'quien pidió el envío no abre el suyo (lo decide otra persona)');
    await no(await L.abrirCodigoEquipo(quien(uFijo), t1.id, 'Soy quien lo lleva'), /tu cuenta/, 'ni quien lo lleva');
    await baseNo(...directo(t1.id, uFijo), /lo abre el equipo/, 'en la base: quien no es del equipo no abre (aunque llame a la función)');
    await baseNo(...directo(t1.id, sinPermiso), /lo abre el equipo/, 'en la base: alguien del equipo sin «Transacciones › aprobar» tampoco');
    await baseNo(...directo(t1.id, deOtraCiudad), /ese tramo no existe/, 'en la base: alguien del equipo de otra ciudad no ve ese tramo');
    await suelta(`insert into staff_members (user_id, role, cities, status) values ($1::uuid, 'admin', '{}', 'active') on conflict (user_id) do update set role = 'admin', status = 'active'`, [pide]);
    await baseNo(...directo(t1.id, pide), /tu cuenta/, 'en la base: quien pidió el envío, aunque sea del equipo, no abre el suyo');
    await suelta(`update staff_members set status = 'removed' where user_id = $1::uuid`, [pide]);
    await suelta(`insert into staff_members (user_id, role, cities, status) values ($1::uuid, 'admin', '{}', 'active') on conflict (user_id) do update set role = 'admin', status = 'active'`, [uFijo]);
    await baseNo(...directo(t1.id, uFijo), /tu cuenta/, 'en la base: ni quien lo lleva');
    await suelta(`update staff_members set status = 'removed' where user_id = $1::uuid`, [uFijo]);
    await baseNo(...directo(t1.id, admin, 'ab'), /motivo/, 'en la base: motivo de menos de 3 letras');
    // A mano, sin la función: una apertura insertada directo + el UPDATE del código. La tabla vuelve a exigir la regla entera.
    const aMano = (leg, u, m) => [`insert into delivery_leg_code_opens (leg_id, operation_id, city_id, opened_by, reason, attempts_before, locked_at)
      select leg_id, operation_id, city_id, $2::uuid, $3, attempts, locked_at from delivery_leg_codes where leg_id = $1::bigint`, [leg, u, m]];
    const reiniciar = (leg) => [`update delivery_leg_codes set attempts = 0, locked_at = null where leg_id = $1::bigint`, [leg]];
    await baseNo(...aMano(t1.id, deOtraCiudad, 'Apertura a mano de otra ciudad'), /ese tramo no existe/, 'a mano: un Admin de otra ciudad no inserta la apertura');
    await suelta(`insert into staff_members (user_id, role, cities, status) values ($1::uuid, 'admin', '{}', 'active') on conflict (user_id) do update set role = 'admin', status = 'active'`, [uFijo]);
    await baseNo(...aMano(t1.id, uFijo, 'Apertura a mano de quien lo lleva'), /tu cuenta/, 'a mano: quien lleva el tramo (aunque sea Admin) tampoco');
    await suelta(`update staff_members set status = 'removed' where user_id = $1::uuid`, [uFijo]);
    await baseNo(...aMano(t1.id, otraAdmin, 'ab'), /motivo/, 'a mano: sin motivo (menos de 3 letras), tampoco');
    await baseNo(...aMano(t1.id, otraAdmin, '  Motivo con   espacios  '), /el motivo va limpio/, 'a mano: un motivo sin limpiar, tampoco');
    await baseNo(...reiniciar(t1.id), /bloqueado \(lo abre el equipo/, 'y sin apertura válida, el UPDATE del código sigue rechazado');
    ok((await abiertos()) === n0 && AV.length === 0, 'ninguna de esas dejó una apertura ni un aviso');

    console.log('\n3. Abrirlo bien');
    const a = await L.abrirCodigoEquipo(S, t1.id, '  El repartidor y quien recibe confirman   el error  ');
    ok(a.ok === true, `el equipo lo abre con su motivo (${a.ok ? 'listo' : a.msg.es})`);
    ec = await estadoCodigo(t1.id);
    ok(ec.attempts === 0 && !ec.bloqueado && !ec.verificado, 'los intentos vuelven a 0 y deja de estar bloqueado');
    ok((await codigo(t1.id)) === k1, 'el código es el mismo (no se cambia)');
    const op = await v1(`select opened_by::text as por, reason, attempts_before, locked_at is not null as con_bloqueo, city_id, at = now() as ahora from delivery_leg_code_opens where leg_id = $1::bigint`, [t1.id]);
    ok(op && op.por === admin && op.reason === 'El repartidor y quien recibe confirman el error' && op.attempts_before === 5 && op.con_bloqueo && op.city_id === 'hzl' && op.ahora, 'el historial guarda quién, el motivo (limpio), los intentos que llevaba (5), cuándo se bloqueó, la ciudad y la hora de la base');
    const au = await v1(`select actor_kind, actor_id, target_kind, city_id, reason, before->>'intentos' as antes, before->>'envio' as envio, after->>'bloqueado' as despues from audit_entries where action = 'reparto.codigo.abrir' and target_id = $1 order by audit_entries.id desc limit 1`, [t1.id]);
    ok(au && au.actor_kind === 'staff' && au.actor_id === admin && au.target_kind === 'delivery_leg' && au.city_id === 'hzl' && au.antes === '5' && au.despues === 'false' && au.envio === t1.numero && au.reason === 'El repartidor y quien recibe confirman el error', 'la auditoría: quién, qué tramo y envío, antes (5 intentos) y después (abierto), motivo');
    ok(AV.length === 1 && AV[0].u === uFijo && AV[0].tpl === 'drv_codigo_abierto' && AV[0].v.num === t1.numero && AV[0].o?.unaVez === `codigo_abierto:${t1.id}`, `el repartidor recibe su aviso «drv_codigo_abierto» con el número del envío (${AV.map((x) => x.tpl).join(',') || 'ninguno'})`);
    const tpl = await v1(`select title, body, push, sms, app from notif_templates where key = 'drv_codigo_abierto'`);
    ok(tpl && /\{num\}/.test(tpl.body.es) && /\{num\}/.test(tpl.body.en) && tpl.title.es && tpl.title.en && tpl.push === true && tpl.sms === false && tpl.app === 'delivery', 'el aviso existe en español y en inglés, con el número, por push a la app del repartidor y sin SMS');
    await baseNo(`update delivery_leg_code_opens set reason = 'otra cosa' where leg_id = $1::bigint`, [t1.id], /solo de inserción/, 'la apertura es solo de inserción: no se cambia');
    await baseNo(`delete from delivery_leg_code_opens where leg_id = $1::bigint`, [t1.id], /solo de inserción/, 'ni se borra');
    await baseNo(`truncate delivery_leg_code_opens`, [], /solo de inserción/, 'ni se vacía');
    const ea = (await AD.envioDe(S, t1.numero)).tramos[0];
    ok(ea.codigoBloqueado === false && ea.puedeAbrirCodigo === false && ea.codigoAbierto?.motivo === 'El repartidor y quien recibe confirman el error' && ea.codigoAbierto.intentos === 5 && ea.codigoAbierto.por !== '—', 'el detalle: abierto, con quién, el motivo y los 5 intentos que llevaba, sin botón');
    const m1 = await errar(t1.id, 1);
    ok(!m1.ok && !m1.bloqueado && (await estadoCodigo(t1.id)).attempts === 1, 'el repartidor puede intentar otra vez (un equivocado: 1 intento nuevo)');
    ok((await E.codigoTramo(uFijo, t1.id, k1)).ok === true && (await estadoCodigo(t1.id)).verificado, 'y con el código bueno lo verifica');
    ok((await E.moverTramo({ userId: uFijo, papel: 'driver' }, t1.id, 'delivered')).ok === true, 'y entrega');
    await no(await L.abrirCodigoEquipo(S, t1.id, 'Otra vez'), /no está en la entrega/, 'ya entregado, no se abre otra vez');

    console.log('\n4. Una sola vez por tramo, y de vuelta ya no');
    const t2 = await enLaPuerta();
    await errar(t2.id, 5);
    const a2 = await L.abrirCodigoEquipo(quien(otraAdmin), t2.id, 'Lo abre otra persona del equipo');
    ok(a2.ok === true && (await estadoCodigo(t2.id)).attempts === 0, `otra persona del equipo lo abre (${a2.ok ? 'listo' : a2.msg.es})`);
    const rr = await errar(t2.id, 5);
    ok(rr.bloqueado === true && (await estadoCodigo(t2.id)).bloqueado, 'el repartidor se equivoca otra vez y se bloquea de nuevo');
    await no(await L.abrirCodigoEquipo(S, t2.id, 'Una segunda vez'), /ya se abrió una vez/, 'la segunda vez no se abre');
    await baseNo(...directo(t2.id, admin, 'Una segunda vez'), /ya se abrió una vez/, 'ni directo en la base');
    const e2 = (await AD.envioDe(S, t2.numero)).tramos[0];
    ok(e2.codigoBloqueado === true && e2.puedeAbrirCodigo === false && e2.codigoAbierto?.motivo === 'Lo abre otra persona del equipo', 'el detalle: bloqueado otra vez tras abrirlo, sin botón y con la apertura de antes');
    ok((await abiertos()) === n0 + 2 && (await v1(`select count(*)::int as n from audit_entries where action = 'reparto.codigo.abrir' and target_id = any($1::text[])`, [[t1.id, t2.id]])).n === 2, 'quedan sus dos aperturas (una por tramo) y dos renglones de auditoría');
    ok(AV.length === 2 && AV[1].tpl === 'drv_codigo_abierto' && AV[1].u === uFijo, 'y dos avisos, uno por apertura');
    // La salida de siempre con el código bloqueado: «Nadie recibe» (de vuelta). Ya no hay código que abrir.
    await atrasar(`update delivery_legs set at_dropoff_at = now() - interval '6 minutes' where id = $1::bigint`, [t2.id]);
    await intento(uFijo, t2.id);
    const rv = await E.moverTramo({ userId: uFijo, papel: 'driver' }, t2.id, 'returning');
    ok(rv.ok === true, `con el código bloqueado, el repartidor marca «Nadie recibe» (${rv.ok ? 'de vuelta' : rv.msg.es})`);
    await no(await L.abrirCodigoEquipo(S, t2.id, 'Ya va de vuelta'), /no está en la entrega/, 'de vuelta, el código ya no se abre');
    const e2b = (await AD.envioDe(S, t2.numero)).tramos[0];
    ok(e2b.codigoBloqueado === false && e2b.puedeAbrirCodigo === false, 'y el detalle, de vuelta, ya no dice «bloqueado» ni ofrece abrir');
    await baseNo(...directo(t2.id, admin, 'Ya va de vuelta'), /no está en la entrega/, 'ni directo en la base');
    const t2b = await v1(`select attempts from delivery_leg_codes where leg_id = $1::bigint`, [t2.id]);
    await baseNo(`insert into delivery_leg_code_opens (leg_id, operation_id, city_id, opened_by, reason, attempts_before, locked_at)
      select leg_id, operation_id, city_id, $2::uuid, 'Apertura a mano de vuelta', attempts, locked_at from delivery_leg_codes where leg_id = $1::bigint`, [t2.id, otraAdmin], /no está en la entrega/, `ni a mano, fuera de la entrega (${t2b.attempts} intentos)`);
    await baseNo(`update delivery_leg_codes set attempts = 0, locked_at = null where leg_id = $1::bigint`, [t2.id], /bloqueado \(lo abre el equipo/, 'ni el UPDATE del código de un tramo de vuelta');
    ok((await abiertos()) === n0 + 2, 'y no dejó apertura');
  } finally { await X.cerrar(); }
}

// Dos aperturas a la vez, con dos clientes propios (lo creado ya está publicado; lo que estos confirman lo deshace el cerrar() de prepararGuardado).
async function aLaVez(leg, quien) {
  // Dos aperturas a la vez (dos conexiones): la segunda espera el candado y, al soltarse, ya se abrió una vez.
  console.log('\n  dos aperturas a la vez');
  const { Client } = require(require.resolve('pg', { paths: [ENT.RAIZ + '/apps/web'] }));
  const c1 = new Client({ connectionString: ENT.DBURL }), c2 = new Client({ connectionString: ENT.DBURL });
  await c1.connect(); await c2.connect();
  try {
    await c1.query('begin'); await c2.query('begin');
    await c1.query(`select tramo_codigo_abrir($1::bigint, $2::uuid, 'Primera a la vez')`, [leg, quien]);
    let fin2 = null;
    const p2 = c2.query(`select tramo_codigo_abrir($1::bigint, $2::uuid, 'Segunda a la vez')`, [leg, quien]).then(() => 'abrió', (e) => e.message).then((x) => { fin2 = x; return x; });
    await new Promise((r) => setTimeout(r, 600));
    ok(fin2 === null, 'la segunda espera mientras la primera tiene el candado');
    await c1.query('commit');
    const r2 = await p2;
    ok(/ese código no está bloqueado/.test(r2), `al soltarse, la segunda ve el código ya abierto y no abre otra vez («${r2}»)`);
    await c2.query('rollback');
    const cuenta = await c1.query(`select (select count(*)::int from delivery_leg_code_opens where leg_id = $1::bigint) as n, (select count(*)::int from audit_entries where action = 'reparto.codigo.abrir' and target_id = $1::text) as a`, [leg]);
    ok(cuenta.rows[0].n === 1 && cuenta.rows[0].a === 1, 'queda UNA apertura y UN renglón de auditoría');
  } finally { await c1.end().catch(() => {}); await c2.end().catch(() => {}); }
}

async function parteB() {
  console.log('\nB. La pantalla servida: el detalle del envío con el código bloqueado');
  const { chromium } = require('playwright');
  const { execSync } = require('child_process');
  const X = await ENV.prepararGuardado();
  let br = null;
  try {
    const { suelta, v1, E, uFijo, admin } = X;
    const enLaPuerta = montarPuerta(X);
    const bloquear = async (leg, u = uFijo) => { const k = (await v1(`select code from delivery_leg_codes where leg_id = $1::bigint`, [leg])).code; for (let i = 0; i < 5; i++) await E.codigoTramo(u, leg, k === '0000' ? '1111' : '0000'); return k; };
    // Primero, dos aperturas a la vez sobre un tramo bloqueado (ya publicado); después ese tramo se entrega (el fijo lleva un viaje a la vez).
    const tc = await enLaPuerta(), kc = await bloquear(tc.id);
    await suelta(`insert into staff_members (user_id, role, cities, status) values ($1::uuid, 'admin', '{}', 'active') on conflict (user_id) do update set role = 'admin', status = 'active', cities = '{}'`, [admin]);
    await X.publicar();
    await aLaVez(tc.id, admin);
    if (!(await E.codigoTramo(uFijo, tc.id, kc)).ok || !(await E.moverTramo({ userId: uFijo, papel: 'driver' }, tc.id, 'delivered')).ok) throw new Error('el tramo de las dos aperturas no se entregó');
    const t = await enLaPuerta(), k = await bloquear(t.id);
    const n = { numero: t.numero };
    await X.publicar();


    const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
    const api = (pg, u, b) => pg.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    const espera = async (f, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f().catch(() => false)) return true; await dormir(250); } return false; };
    br = await chromium.launch();
    const num = n.numero.replace(/^#/, '');
    for (const [nom, corto, o] of [['teléfono', 'tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }], ['computadora', 'esc', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'es-US' }]]) {
      console.log(`\n  ${nom}`);
      const ctx = await br.newContext(o), pg = await ctx.newPage();
      sql(`delete from otp_codes`);
      await pg.goto(ENT.B + '/entrar');
      const ac = await api(pg, '/api/cuenta/codigo', { telefono: '5705550199' });
      await api(pg, '/api/cuenta/verificar', { telefono: '5705550199', codigo: ac.codigoPrueba });
      const txt = async () => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
      const sinScroll = async () => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      const abierto = () => sql(`select count(*) from delivery_leg_code_opens where leg_id = ${t.id}`) === '1';
      await pg.goto(`${ENT.B}/admin/transacciones/envio/${num}`);
      ok(await espera(async () => /código de entrega está bloqueado/.test(await txt())), 'el detalle dice que el código de entrega está bloqueado');
      const bt = await txt();
      ok(/Abrir el código/.test(bt) && !new RegExp(`\\b${k}\\b`).test(bt) && await sinScroll(), 'ofrece «Abrir el código», no enseña el código y no hay scroll horizontal');
      await pg.screenshot({ path: `${OUT}codigo-bloqueado-${corto}.png`, fullPage: true });
      if (corto === 'esc') {
        await (await hidratado(pg.getByRole('button', { name: 'Abrir el código' }).first())).click();
        ok(await espera(async () => /Solo se abre una vez por tramo/.test(await txt())), 'el diálogo explica que solo se abre una vez por tramo');
        const bo = pg.getByRole('button', { name: /^Abrir el código$/ }).last();
        ok(await bo.isDisabled(), 'sin motivo, el botón está apagado');
        await pg.screenshot({ path: `${OUT}codigo-motivo-${corto}.png`, fullPage: true });
        await pg.getByRole('button', { name: /confirman que se equivocó/ }).click();
        await bo.click();
        ok(await espera(async () => abierto(), 25000), 'abrir con motivo: queda la apertura en la base');
        ok(sql(`select attempts || '|' || (locked_at is null) from delivery_leg_codes where leg_id = ${t.id}`) === '0|true', 'los intentos vuelven a 0 y el código ya no está bloqueado');
        ok(sql(`select count(*) from audit_entries where action = 'reparto.codigo.abrir' and target_id = '${t.id}'`) === '1', 'y en la auditoría');
        ok(await espera(async () => /Código abierto .* por .*confirman que se equivocó/.test(await txt()) && !/código de entrega está bloqueado/.test(await txt())), 'el detalle muestra «Código abierto … por …» con el motivo');
        ok((await pg.getByRole('button', { name: 'Abrir el código' }).count()) === 0, 'y ya sin el botón');
        await pg.screenshot({ path: `${OUT}codigo-abierto-${corto}.png`, fullPage: true });
      } else {
        await (await hidratado(pg.getByRole('button', { name: 'Abrir el código' }).first())).click();
        ok(await espera(async () => /Solo se abre una vez por tramo/.test(await txt())), 'el diálogo (teléfono) explica que solo se abre una vez por tramo');
        await pg.screenshot({ path: `${OUT}codigo-motivo-${corto}.png`, fullPage: true });
      }
      await ctx.close();
    }
    // En inglés: el detalle ya con el código abierto y bloqueado otra vez (la nota de «no se abre otra vez»). El servidor ya lo abrió: se bloquea otra vez
    // por la base, como lo haría el repartidor (tramo_codigo, cinco equivocados).
    for (let i = 0; i < 5; i++) sql(`select tramo_codigo(${t.id}, '${uFijo}'::uuid, '${k === '0000' ? '1111' : '0000'}')`);
    ok(sql(`select attempts || '|' || (locked_at is not null) from delivery_leg_codes where leg_id = ${t.id}`) === '5|true', 'el repartidor se equivoca cinco veces más: bloqueado otra vez');
    const ctxE = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US' }), pe = await ctxE.newPage();
    await ctxE.addCookies([{ name: 'tl_lang', value: 'en', url: ENT.B }]);
    sql(`delete from otp_codes`);
    await pe.goto(ENT.B + '/entrar');
    const ae = await api(pe, '/api/cuenta/codigo', { telefono: '5705550199' });
    await api(pe, '/api/cuenta/verificar', { telefono: '5705550199', codigo: ae.codigoPrueba });
    await pe.goto(`${ENT.B}/admin/transacciones/envio/${num}`);
    ok(await espera(async () => /locked again after being opened once/.test((await pe.locator('body').innerText()))), 'en inglés, el detalle dice que se volvió a bloquear y no se abre otra vez');
    const te = (await pe.locator('body').innerText()).replace(/\s+/g, ' ');
    ok(!/Open the code/.test(te) && /No one is there/.test(te), 'sin «Open the code» y con la salida («No one is there»)');
    await pe.screenshot({ path: `${OUT}codigo-en-tel.png`, fullPage: true });
    await ctxE.close();
  } finally { if (br) await br.close(); await X.cerrar(); }
}

(async () => {
  if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
  const t0 = Date.now();
  try { await parteA(); await parteB(); }
  catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e?.stack ?? e}`); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
