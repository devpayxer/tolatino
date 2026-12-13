// 6 dic (9w-12q2) · Super Admin: (MEDIA 2) la lista de Envíos y Mandao con filtros y «Nadie lo tomó», y (MEDIA 3) los papeles del repartidor en su 360° y las
// listas «Por vencer» y «Pausados por papeles», con los archivos REALES (admin-reparto-9w.ts, papeles-admin.ts) y la pantalla servida:
//   A. La lista: estado («Nadie lo tomó», «Buscando»), servicio, ciudad (solo las del rol), negocio, las combinaciones, el cursor sin repetir y sin permiso nada.
//   B. EXPLAIN con las consultas REALES (como adm9w12n2 §C): cada filtro sale de su índice nuevo (0309), ordenado por el cursor y sin ordenar aparte.
//   C. Papeles: lo de una persona (sin la llave del archivo), «Por vencer» (30 días), «Pausados por papeles» (sin deducir «antecedentes» sin Confianza), el
//      alcance por ciudad y por permiso, y su EXPLAIN.
//   D. (pantalla, 390 y 1440, ES y EN) la lista con sus chips y el filtro puesto, el 360° con sus documentos y las dos listas.
// Uso: PRUEBAS_URL=… DATABASE_URL=… node pruebas/e2e/adm9w12q2.cjs  (con correr.mjs --servir). Capturas en $ADM9W12Q2_CAPTURAS (por defecto, la salida de las pruebas).
const ENT = require('../lib/entorno.cjs');
const ENV = require('../lib/envios-prueba.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
void hidratado;

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };

(async () => {
  if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
  const t0 = Date.now();
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) process.env.AUTH_SECRET = `prueba-9w12q2-${require('crypto').randomBytes(24).toString('hex')}`;
  const { chromium } = require('playwright');
  const { execSync } = require('child_process');
  const OUT = process.env.ADM9W12Q2_CAPTURAS ? `${process.env.ADM9W12Q2_CAPTURAS.replace(/\/$/, '')}/` : ENT.OUT;
  require('fs').mkdirSync(OUT, { recursive: true });
  const X = await ENV.prepararGuardado();
  let br = null;
  try {
    const { B: DB, suelta, v1, atrasar, nuevo, tramos, abrir, asignar, NEG, OTRO_NEG, pide, uIndep, indep, uOtroRep, uFijo, admin, P, lugar } = X;
    const stubs = { 'apps/web/lib/db.ts': DB, 'apps/web/lib/admin.ts': { auditar: async () => {} }, 'apps/web/lib/reclamos.ts': { enmascarar: (x) => x },
      'apps/web/lib/llamada.ts': { llamadasDeTramos: async () => new Map(), costoLlamadas: async () => ({}) }, 'apps/web/lib/repartidor-dinero.ts': { costoConnect: async () => ({}) } };
    const LIB = cargarApp('apps/web/lib/admin-reparto-9w.ts', stubs), PA = cargarApp('apps/web/lib/papeles-admin.ts', stubs);
    const S = { id: admin, role: 'admin', cities: [], puede: () => true };
    const sin = (...quitar) => ({ ...S, puede: (a, b) => !quitar.includes(`${a}:${b}`) });

    console.log('A. La lista de Envíos y Mandao con filtros');
    const mandao = async () => { const x = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') }); if (!x.ok) throw new Error(`mandao: ${x.msg.es}`); const [l] = await tramos(x.id); return { ...x, leg: l.id }; };
    const envio = async (neg) => { const x = await nuevo({ userId: pide, negocio: neg }, { tipo: 'deliver', paga: 'business' }); if (!x.ok) throw new Error(`envío: ${x.msg.es}`); const [l] = await tramos(x.id); return { ...x, leg: l.id }; };
    const m1 = await mandao(), m2 = await mandao(), m3 = await mandao(), m4 = await mandao(), e1 = await envio(NEG), e2 = await envio(OTRO_NEG);
    for (const z of [m1, m3, e1, e2]) await abrir(z.id, z.leg);
    await asignar(m3.leg, indep);
    for (const z of [m2, e2]) await atrasar(`update delivery_legs set status = 'no_driver' where id = $1::bigint`, [z.leg]);
    // m4 se va a Reading (shipments y sus tramos), sin pasar por la base de pruebas del servidor: solo para el filtro de ciudad.
    await atrasar(`update shipments set city_id = 'rdg' where operation_id = $1::bigint`, [m4.id]); await atrasar(`update delivery_legs set city_id = 'rdg' where operation_id = $1::bigint`, [m4.id]);
    const mios = new Set([m1, m2, m3, m4, e1, e2].map((z) => z.numero));
    const nums = async (f, st = S, q = null) => (await LIB.listaEnvios(st, q, null, f)).filas.filter((x) => mios.has(x.numero)).map((x) => x.numero).sort();
    const igual = (a, ...z) => JSON.stringify(a) === JSON.stringify(z.map((x) => x.numero).sort());
    const nombreNeg2 = (await v1(`select name from businesses where id = $1`, [OTRO_NEG])).name;
    ok(igual(await nums({}), m1, m2, m3, m4, e1, e2), 'sin filtros salen los seis');
    const nadie = (await LIB.listaEnvios(S, null, null, { estado: 'nadie' })).filas;
    ok(nadie.length >= 2 && nadie.every((x) => x.estados.includes('no_driver')), '«Nadie lo tomó» trae solo envíos con un tramo sin repartidor');
    ok(igual(await nums({ estado: 'nadie' }), m2, e2), '«Nadie lo tomó» trae el Mandao y el Envío que nadie tomó');
    ok(igual(await nums({ estado: 'buscando' }), m1, e1), '«Buscando» trae los que buscan repartidor');
    ok(igual(await nums({ estado: 'accepted' }), m3), 'un estado suelto («accepted») trae el aceptado');
    ok(igual(await nums({ estado: 'curso' }), m3), 'el grupo «En curso» trae el aceptado');
    ok(igual(await nums({ servicio: 'envio' }), e1, e2) && igual(await nums({ servicio: 'mandao' }), m1, m2, m3, m4), 'servicio: Envío (2) y Mandao (4)');
    ok(igual(await nums({ ciudad: 'rdg' }), m4) && igual(await nums({ ciudad: 'hzl' }), m1, m2, m3, e1, e2), 'ciudad: Reading y Hazleton');
    ok(igual(await nums({ negocio: nombreNeg2.slice(1, 6).toLowerCase() }), e2), `negocio por parte del nombre («${nombreNeg2.slice(1, 6)}») trae solo el suyo`);
    ok(igual(await nums({ servicio: 'envio', estado: 'nadie' }), e2) && igual(await nums({ servicio: 'mandao', estado: 'buscando' }), m1), 'las combinaciones (servicio + estado) suman restricciones');
    ok(igual(await nums({ ciudad: 'rdg', servicio: 'envio' })), 'ciudad + servicio sin coincidencias: vacío');
    ok(igual(await nums({}, S, m2.numero), m2) && igual(await nums({ estado: 'nadie' }, S, m2.numero), m2) && igual(await nums({ estado: 'buscando' }, S, m2.numero)), 'el número se combina con el estado (m2 está en «nadie lo tomó», no en «buscando»)');
    ok(igual(await nums({ ciudad: 'rdg' }, { ...S, cities: ['hzl'] })) && igual(await nums({}, { ...S, cities: ['hzl'] }), m1, m2, m3, e1, e2), 'un rol de Hazleton no ve Reading ni pidiendo su ciudad');
    ok(igual(await nums({ ciudad: 'hzl' }, { ...S, cities: ['alw'] })), 'un rol de otra ciudad no ve nada aunque pida Hazleton');
    ok((await LIB.listaEnvios(sin('tx:ver'), null, null, { estado: 'nadie' })).filas.length === 0, 'sin «Transacciones › ver», nada');
    const cn = await LIB.conteoEnvios(S), cnH = await LIB.conteoEnvios({ ...S, cities: ['hzl'] }), cnA = await LIB.conteoEnvios({ ...S, cities: ['alw'] });
    ok(cn.nadie >= 2 && cn.buscando >= 2 && cnH.nadie >= 2 && cnH.buscando >= 1 && cnA.nadie === 0 && cnA.buscando === 0 && (await LIB.conteoEnvios(sin('tx:ver'))).nadie === 0, `la cabecera cuenta «Nadie lo tomó» (${cn.nadie}) y «Buscando» (${cn.buscando}), solo de las ciudades del rol y con Transacciones › ver`);
    ok(cn.nadie === (await v1(`select count(distinct l.operation_id)::int as n from delivery_legs l join operations o on o.id = l.operation_id where l.status = 'no_driver' and o.status in ('pending', 'change_proposed', 'confirmed')`)).n, 'el conteo de «Nadie lo tomó» es el de la base (envíos distintos con la operación abierta)');
    // «En vivo»: lo que ya se canceló (su operación) deja de contar; reabrirlo lo vuelve a contar.
    const estOp = (await v1(`select status from operations where id = $1::bigint`, [e2.id])).status;
    await atrasar(`update operations set status = 'cancelled' where id = $1::bigint`, [e2.id]);
    const cn2 = await LIB.conteoEnvios(S);
    await atrasar(`update operations set status = $2 where id = $1::bigint`, [e2.id, estOp]);
    ok(cn2.nadie === cn.nadie - 1 && (await LIB.conteoEnvios(S)).nadie === cn.nadie, 'un envío ya cancelado deja de contar en «Nadie lo tomó» (el conteo es de hoy, no del historial)');
    const sp = LIB.leerFiltroEnvios({ estado: "nadie' or 1=1", servicio: 'x', ciudad: 'a b', negocio: '%_\\Sab' });
    ok(sp.estado === '' && sp.servicio === '' && sp.ciudad === '' && sp.negocio === 'sab', 'la URL se valida: estado, servicio y ciudad raros se ignoran y el negocio pierde los comodines');
    ok((await LIB.listaEnvios(S, null, null, { negocio: "%'; drop table x; --" })).filas.length === 0 && igual(await nums({ estado: "nadie' or 1=1" }), m1, m2, m3, m4, e1, e2) && Number((await v1(`select count(*)::int as n from businesses`)).n) > 0,
      'un filtro con comillas no rompe la consulta ni borra nada: el negocio raro no trae ninguno y el estado raro se ignora (todo va por parámetros)');
    // Negocio: MÁS de 50 negocios coinciden con el texto, en dos ciudades; el envío del único que tiene uno sale igual (semi-join sin tope, ciudad por el envío).
    const muchos = (await suelta(`select id, name, city_id from businesses where city_id = 'hzl' and id not in ($1, $2) order by id limit 130`, [NEG, OTRO_NEG])).rows;
    await atrasar(`update businesses set name = 'Zzqx ' || id where id = any($1::text[])`, [muchos.map((x) => x.id)]);
    await atrasar(`update businesses set city_id = 'rdg' where id = any($1::text[])`, [muchos.slice(0, 65).map((x) => x.id)]);
    const nombreNeg1 = (await v1(`select name from businesses where id = $1`, [NEG])).name;
    await atrasar(`update businesses set name = 'Zzqx Sabor' where id = $1`, [NEG]);
    ok(muchos.length === 130 && Number((await v1(`select count(*)::int as n from businesses where name like 'Zzqx%' and city_id = 'hzl'`)).n) > 60 && Number((await v1(`select count(*)::int as n from businesses where name like 'Zzqx%' and city_id = 'rdg'`)).n) === 65, 'más de 50 negocios de Hazleton y 65 de Reading coinciden con «zzqx»');
    ok(igual(await nums({ negocio: 'zzqx' }), e1) && igual(await nums({ negocio: 'zzqx', ciudad: 'hzl' }), e1) && igual(await nums({ negocio: 'zzqx' }, { ...S, cities: ['hzl'] }), e1) && igual(await nums({ negocio: 'zzqx' }, { ...S, cities: ['rdg'] })),
      'el envío del único negocio que coincide sale aunque coincidan más de 50 (en dos ciudades), con el rol de una ciudad o sin él; y el rol de otra ciudad no lo ve');
    await atrasar(`update businesses set name = x.n, city_id = x.c from (select unnest($1::text[]) as i, unnest($2::text[]) as n, unnest($3::text[]) as c) x where businesses.id = x.i`, [muchos.map((x) => x.id), muchos.map((x) => x.name), muchos.map((x) => x.city_id)]);
    await atrasar(`update businesses set name = $2 where id = $1`, [NEG, nombreNeg1]);
    // El cursor: 26 Mandaos más (la página es de 25) y se recorre sin repetir ni saltar.
    for (let i = 0; i < 26; i++) await mandao();
    const p1 = await LIB.listaEnvios(S, null, null, {}), p2 = await LIB.listaEnvios(S, null, p1.mas, {});
    const ids1 = p1.filas.map((x) => BigInt(x.cursor)), ids2 = p2.filas.map((x) => BigInt(x.cursor));
    ok(p1.filas.length === 25 && p1.mas === p1.filas[24].cursor && ids2.length >= 1 && ids2[0] < ids1[24] && ids1.every((v, i) => !i || v < ids1[i - 1]) && ids2.every((v, i) => !i || v < ids2[i - 1]), 'por cursor: 25 por página, de lo más nuevo a lo más viejo, y la segunda sigue donde terminó la primera');
    ok(!p2.filas.some((x) => p1.filas.some((y) => y.numero === x.numero)), 'sin repetir una fila entre páginas');
    const est26 = (await v1(`select l.status from delivery_legs l where l.operation_id = (select max(operation_id) from shipments) limit 1`)).status;
    const pn = await LIB.listaEnvios(S, null, null, { estado: est26 }), pn2 = pn.mas ? await LIB.listaEnvios(S, null, pn.mas, { estado: est26 }) : { filas: [] };
    ok(pn.filas.length === 25 && pn.mas && pn2.filas.length >= 1 && BigInt(pn2.filas[0].cursor) < BigInt(pn.filas[24].cursor) && pn.filas.every((x) => x.estados.includes(est26)), `el cursor también corre con un estado puesto («${est26}»: consulta por tramos)`);

    console.log('\nB. EXPLAIN de las consultas reales (índices de 0309)');
    // Muchos envíos y papeles de OTRA ciudad (Reading) alrededor y pocos de Hazleton, con estadísticas al día: el plan que se mira es el de verdad (como adm9w12n2 §C).
    // Los envíos se clonan (operación, envío y tramo; con los disparadores apagados de `atrasar`): mitad buscando, mitad «nadie lo tomó».
    const cols = async (t, fuera) => (await suelta(`select column_name from information_schema.columns where table_schema = 'public' and table_name = $1 and is_generated = 'NEVER' and column_name <> all($2::text[]) order by ordinal_position`, [t, fuera])).rows.map((r) => `"${r.column_name}"`);
    const cO = await cols('operations', ['id', 'number', 'client_key']), cS = await cols('shipments', ['operation_id', 'city_id']), cL = await cols('delivery_legs', ['id', 'operation_id', 'quote_id', 'city_id']);
    const off = Number((await v1(`select coalesce(max(id), 0)::bigint + 1000000 as n from operations`)).n);
    for (const [src, desde, hasta] of [[m1, 1, 2000], [m2, 2001, 2030], [m1, 2031, 4000]]) {
      await atrasar(`insert into operations (id, number, client_key, ${cO.join(', ')}) overriding system value select $2::bigint + g, 'Z' || ($2::bigint + g), gen_random_uuid(), ${cO.join(', ')} from operations, generate_series($3::int, $4::int) g where id = $1::bigint`, [src.id, off, desde, hasta]);
      await atrasar(`insert into shipments (operation_id, city_id, ${cS.join(', ')}) select $2::bigint + g, 'rdg', ${cS.join(', ')} from shipments, generate_series($3::int, $4::int) g where operation_id = $1::bigint`, [src.id, off, desde, hasta]);
      await atrasar(`insert into delivery_legs (operation_id, city_id, ${cL.join(', ')}) select $2::bigint + g, 'rdg', ${cL.join(', ')} from delivery_legs, generate_series($3::int, $4::int) g where operation_id = $1::bigint`, [src.id, off, desde, hasta]);
    }
    await atrasar(`update operations set city_id = 'rdg' where id > $1::bigint`, [off]);
    // Como en la vida real: «Nadie lo tomó» es raro (30) entre miles de tramos vivos (2000 buscando) y ya cancelados (1970).
    await atrasar(`update delivery_legs set status = 'cancelled' where operation_id > $1::bigint + 2030`, [off]);
    await atrasar(`insert into driver_documents (user_id, city_id, kind, object_key, content_type, bytes, expires_on, status, reviewed_by, reviewed_at)
      select $1::uuid, 'rdg', 'registration', 'privado/docs/' || gen_random_uuid() || '.jpg', 'image/jpeg', 2048, current_date + (g % 300), 'approved', $2::uuid, now() from generate_series(1, 6000) g`, [uFijo, admin]);
    for (const t of ['operations', 'shipments', 'delivery_legs', 'driver_documents', 'driver_profiles']) await suelta(`analyze ${t}`);
    ok(Number((await v1(`select count(*)::int as n from shipments where city_id = 'rdg'`)).n) >= 4000 && Number((await v1(`select count(*)::int as n from delivery_legs where city_id = 'rdg' and status = 'no_driver'`)).n) >= 30 && Number((await v1(`select count(*)::int as n from delivery_legs where city_id = 'rdg' and status = 'cancelled'`)).n) >= 1900, 'hay miles de envíos de Reading alrededor de los de Hazleton');
    // enOrden: además de no recorrer enteras las tablas, SIN ordenar aparte ni mapa de bits: demuestra que el índice PUEDE entregar el orden del cursor (con un estado
    // común como «entregado» el planificador lo elige solo; aquí «Nadie lo tomó» es raro y a pocos les basta ordenar).
    const plan = async (q, p, enOrden = false) => { await suelta(`set local enable_seqscan = off`); if (enOrden) await suelta(`set local enable_sort = off; set local enable_bitmapscan = off`); try { return (await suelta(`explain ${q}`, p)).rows.map((x) => x['QUERY PLAN']).join('\n'); } finally { await suelta(`set local enable_seqscan = on; set local enable_sort = on; set local enable_bitmapscan = on`); } };
    const base = (o) => [o.rol ?? null, null, null, o.ciudad ?? null, o.servicio ?? null, o.neg ?? null, 26];
    const pA = await plan(LIB.SQL_ENVIOS, base({})), pC = await plan(LIB.SQL_ENVIOS, base({ ciudad: 'hzl' })), pR = await plan(LIB.SQL_ENVIOS, base({ ciudad: 'hzl' })), pN = await plan(LIB.SQL_ENVIOS, base({ neg: nombreNeg2.slice(1, 6).toLowerCase() }));
    const pE = await plan(LIB.SQL_ENVIOS_POR_ESTADO, [...base({}), 'no_driver'], true), pEr = await plan(LIB.SQL_ENVIOS_POR_ESTADO, [...base({ ciudad: 'hzl' }), 'no_driver'], true), pB = await plan(LIB.SQL_ENVIOS_POR_GRUPO, [...base({ ciudad: 'hzl', servicio: 'envio' }), ['searching', 'offered']]);
    const pCn = await plan(LIB.SQL_CONTEO_ENVIOS, [null], true), pCr = await plan(LIB.SQL_CONTEO_ENVIOS, [['hzl']]);
    console.log(`    EXPLAIN conteo (todas):\n      ${pCn.split('\n').slice(0, 8).join('\n      ')}\n    EXPLAIN conteo de la cabecera (rol de Hazleton):\n      ${pCr.split('\n').slice(0, 8).join('\n      ')}`);
    for (const [n, t] of [['sin filtros', pA], ['ciudad', pC], ['rol de una ciudad', pR], ['negocio', pN], ['«Nadie lo tomó»', pE], ['«Nadie lo tomó», rol de una ciudad', pEr], ['«Buscando» con ciudad y servicio', pB]]) console.log(`    EXPLAIN ${n}:\n      ${t.split('\n').slice(0, 16).join('\n      ')}`);
    ok(/shipments_pkey|shipments_ciudad_cursor_12q2|shipments_negocio_cursor_12q2/.test(pA) && !/Sort\b/.test(pA.split('\n').slice(0, 3).join('\n')), 'sin filtros: recorre shipments por su cursor, sin ordenar aparte');
    ok(/shipments_ciudad_cursor_12q2/.test(pC) && /shipments_ciudad_cursor_12q2/.test(pR), 'por ciudad (elegida o la del rol): shipments_ciudad_cursor_12q2');
    ok(/shipments_negocio_cursor_12q2|businesses_name_trgm/.test(pN), 'por negocio: sale del índice del nombre (trigramas) y de shipments_negocio_cursor_12q2');
    ok(!/\bSort\b/.test(pE) && !/\bSort\b/.test(pEr) && /delivery_legs_estado_cursor_12q2/.test(pE) && /delivery_legs_ciudad_estado_cursor_12q2/.test(pEr), 'un estado suelto («Nadie lo tomó») sale en el orden del cursor, SIN ordenar aparte (el historial crece)');
    ok(/delivery_legs_estado_cursor_12q2|delivery_legs_ciudad_estado_cursor_12q2/.test(pE) && /delivery_legs_ciudad_estado_cursor_12q2/.test(pB) && /delivery_legs_ciudad_estado_cursor_12q2/.test(pEr), 'por estado: delivery_legs_estado_cursor_12q2 (todas las ciudades) y delivery_legs_ciudad_estado_cursor_12q2 (una ciudad)');
    const filasMax = (t) => Math.max(...[...t.matchAll(/rows=(\d+)/g)].map((m) => Number(m[1])), 0);
    ok(!/Seq Scan on (shipments|delivery_legs|operations)\b/.test([pA, pC, pR, pE, pEr, pB].join('\n')), 'ninguna recorre entera shipments, delivery_legs ni operations');
    const enIndice = (t) => filasMax(t.split('\n').filter((l) => /Index (Only )?Scan/.test(l)).join('\n'));
    ok(enIndice(pC) < 200 && enIndice(pR) < 200 && enIndice(pEr) < 200, `un rol de una ciudad recorre solo las filas de su ciudad (${enIndice(pC)}, ${enIndice(pR)}, ${enIndice(pEr)} contra miles de Reading)`);
    ok(/delivery_legs_estado_cursor_12q2/.test(pCn) && /delivery_legs_ciudad_estado_cursor_12q2/.test(pCr) && !/Seq Scan on (delivery_legs|operations)\b/.test(pCn + pCr), 'el conteo de la cabecera sale de los índices por estado (todas las ciudades) y por ciudad y estado (rol de una ciudad), sin recorrer delivery_legs ni operations enteras');
    const idx = (await suelta(`select indexname from pg_indexes where indexname like '%\\_12q2'`)).rows.map((r) => r.indexname).sort();
    ok(idx.length === 5, `los cinco índices de 0309 existen (${idx.join(', ')})`);

    console.log('\nC. Papeles en el 360°, por vencer y pausados');
    // Inés (uIndep): licencia aprobada que vence en 10 días; seguro rechazado; registro por revisar. Omar: pausado por la licencia; Fito (ajeno): pausado por antecedentes.
    await atrasar(`update driver_documents set expires_on = current_date + 10 where user_id = $1 and kind = 'license'`, [uIndep]);
    await atrasar(`update driver_documents set status = 'rejected', reject_code = 'ilegible' where user_id = $1 and kind = 'insurance'`, [uIndep]);
    await atrasar(`update driver_documents set status = 'pending', reviewed_by = null, reviewed_at = null where user_id = $1 and kind = 'registration'`, [uIndep]);
    await atrasar(`update driver_profiles set indep_status = 'paused', indep_status_reason = 'papeles:license' where user_id = $1`, [uOtroRep]);
    await atrasar(`update driver_profiles set indep_status = 'paused', indep_status_reason = 'antecedentes' where user_id = $1`, [uFijo]);
    const pd = await PA.papelesDe(S, uIndep);
    ok(pd.length === 3 && pd.find((d) => d.tipo === 'license')?.estado === 'approved' && pd.find((d) => d.tipo === 'license')?.dias === 10 && pd.find((d) => d.tipo === 'insurance')?.rechazo === 'ilegible' && pd.find((d) => d.tipo === 'registration')?.estado === 'pending', 'el 360° trae los tres papeles con su estado, vencimiento y motivo de rechazo');
    ok(!/object_key|privado\/docs|reviewed_by|\.jpg/.test(JSON.stringify(pd)) && pd.every((d) => d.hayArchivo === true), 'sin la llave del archivo, ni quién revisó: solo si hay algo que abrir');
    ok((await PA.papelesDe({ ...S, cities: ['alw'] }, uIndep)).length === 0 && (await PA.papelesDe(sin('dlv:ver'), uIndep)).length === 0 && (await PA.papelesDe(S, 'no-es-un-id')).length === 0, 'otra ciudad, sin «Repartidores › ver» o un id raro: nada');
    const pv = await PA.papelesPorVencer({ ...S, cities: ['hzl'] }, null, 100);   // Hazleton: en Reading hay cientos de papeles sembrados para el EXPLAIN que vencen antes
    ok(pv.filas.some((d) => d.persona === uIndep && d.tipo === 'license' && d.dias === 10) && !pv.filas.some((d) => d.persona === uIndep && d.tipo !== 'license'), '«Por vencer» trae la licencia de 10 días y no lo que vence en 200 ni lo que no está aprobado');
    ok(pv.filas.every((d) => d.dias <= 30) && pv.filas.every((a, i) => !i || pv.filas[i - 1].vence <= a.vence), 'todo vence en 30 días o menos, el más cercano primero');
    ok((await PA.papelesPorVencer({ ...S, cities: ['alw'] })).filas.length === 0 && (await PA.papelesPorVencer(sin('dlv:ver'))).filas.length === 0, '«Por vencer»: otra ciudad o sin permiso, nada');
    await atrasar(`insert into driver_documents (user_id, city_id, kind, object_key, content_type, bytes, expires_on, status, reviewed_by, reviewed_at)
      select $1, 'hzl', 'insurance', 'privado/docs/' || gen_random_uuid() || '.jpg', 'image/jpeg', 2048, current_date + 3 + g, 'approved', $2, now() from generate_series(1, 31) g`, [uOtroRep, admin]).catch(() => {});
    const vp1 = await PA.papelesPorVencer(S, null, 5);
    ok(vp1.filas.length === 5 && vp1.mas && (await PA.papelesPorVencer(S, vp1.mas, 5)).filas.every((d) => { const [f, i] = d.cursor.split('|'), [f0, i0] = vp1.mas.split('|'); return f > f0 || (f === f0 && BigInt(i) > BigInt(i0)); }), '«Por vencer» pagina por cursor (vence, id)');
    const ps = await PA.papelesPausados(S), psSin = await PA.papelesPausados({ ...S, puede: (a, b) => !(a === 'conf' && b === 'ver') });
    const omar = ps.filas.find((d) => d.persona === uOtroRep), fito = ps.filas.find((d) => d.persona === uFijo);
    ok(!!omar && !!fito && omar.motivo?.codigo === 'papeles' && fito.motivo?.codigo === 'antecedentes', '«Pausados por papeles» trae a los dos, y con Confianza › ver se distingue el motivo');
    const fitoSin = psSin.filas.find((d) => d.persona === uFijo), omarSin = psSin.filas.find((d) => d.persona === uOtroRep);
    ok(!!fitoSin && !!omarSin && fitoSin.motivo.codigo === 'papeles' && fitoSin.motivo.texto.es === omarSin.motivo.texto.es && fitoSin.motivo.texto.es === 'En pausa por sus papeles', 'sin Confianza › ver, «antecedentes» sale igual que un papel («En pausa por sus papeles»)');
    ok(!/crudo|papeles:license/.test(JSON.stringify(ps)) && !/antecedentes|papeles:/.test(JSON.stringify(fitoSin)), 'el motivo crudo no sale de la lectura (solo el ya traducido)');
    ok((await PA.papelesPausados({ ...S, cities: ['alw'] })).filas.length === 0 && (await PA.papelesPausados(sin('dlv:ver'))).filas.length === 0, '«Pausados»: otra ciudad o sin permiso, nada');
    const pp1 = await PA.papelesPausados(S, null, 1);
    ok(pp1.filas.length === 1 && pp1.mas && (await PA.papelesPausados(S, pp1.mas, 1)).filas.every((d) => d.cursor > pp1.mas), '«Pausados» pagina por cursor (persona)');
    const plV = await plan(PA.SQL_POR_VENCER, [null, null, null, 31]), plP = await plan(PA.SQL_PAUSADOS, [['hzl'], null, 31]);
    const plVc = await plan(PA.SQL_POR_VENCER, [['hzl'], null, null, 31]);
    console.log(`    EXPLAIN por vencer (hzl):\n      ${plVc.split('\n').slice(0, 5).join('\n      ')}`);
    ok(/driver_documents_vencen/.test(plV) && /driver_documents_vencen_ciudad_12q2/.test(plVc), '«Por vencer» sale de driver_documents_vencen (todas) y driver_documents_vencen_ciudad_12q2 (una ciudad)');
    ok(!/Seq Scan on driver_documents/.test(plV + plVc) && /pausados_por_papeles/.test(plP), '«Por vencer» no recorre driver_documents entera; «Pausados» va por pausados_por_papeles (base)');
    const defn = (await v1(`select pg_get_functiondef('pausados_por_papeles(text[], uuid, integer)'::regprocedure) as d`)).d;
    const cuerpo = defn.split('$function$')[1];
    const plF = await plan(cuerpo.replace(/p_ciudades/g, '$1::text[]').replace(/p_despues/g, '$2::uuid').replace(/p_lim/g, '$3::int'), [['hzl'], null, 31], true);
    console.log(`    EXPLAIN pausados_por_papeles:\n      ${plF.split('\n').slice(0, 8).join('\n      ')}`);
    ok(/driver_profiles_indep_por_activar/.test(plF), 'el cuerpo de pausados_por_papeles sale de driver_profiles_indep_por_activar (0272: parcial por persona, solo quien está en el alta o en pausa)');

    // Se quitan los miles de envíos y papeles de Reading sembrados SOLO para el EXPLAIN: lo que se publica al servidor de la pantalla (D) es lo de las secciones A y C.
    await atrasar(`delete from delivery_legs where operation_id > $1::bigint`, [off]); await atrasar(`delete from shipments where operation_id > $1::bigint`, [off]); await atrasar(`delete from operations where id > $1::bigint`, [off]);
    await atrasar(`delete from driver_documents where user_id = $1::uuid and city_id = 'rdg' and kind = 'registration' and reviewed_by = $2::uuid and bytes = 2048`, [uFijo, admin]);
    ok(Number((await v1(`select count(*)::int as n from operations where id > $1::bigint`, [off])).n) === 0 && Number((await v1(`select count(*)::int as n from driver_documents where city_id = 'rdg' and bytes = 2048 and user_id = $1::uuid`, [uFijo])).n) === 0, 'lo sembrado solo para el EXPLAIN se quita antes de publicar a la pantalla');
    await X.publicar();
    console.log('\nD. Pantallas');
    const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
    const api = (pg, u, b) => pg.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    const espera = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f().catch(() => false)) return true; await dormir(250); } return false; };
    const visible = (n) => String(n).replace(/\D/g, '').slice(-4);
    br = await chromium.launch();
    for (const [nom, corto, o, en] of [
      ['teléfono', 'tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }, false],
      ['computadora', 'esc', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'es-US' }, false],
      ['teléfono en inglés', 'tel-en', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US' }, true]]) {
      console.log(`\n  ${nom}`);
      const ctx = await br.newContext(o), pg = await ctx.newPage();
      if (en) await ctx.addCookies([{ name: 'tl_lang', value: 'en', url: ENT.B }]);
      sql(`delete from otp_codes`);
      await pg.goto(ENT.B + '/entrar');
      const ac = await api(pg, '/api/cuenta/codigo', { telefono: '5705550199' });
      await api(pg, '/api/cuenta/verificar', { telefono: '5705550199', codigo: ac.codigoPrueba });
      const txt = async () => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
      const sinScroll = async (m) => ok(await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${m}: sin scroll horizontal`);
      // La lista y sus filtros
      await pg.goto(ENT.B + '/admin/transacciones/envios');
      const vista = await espera(async () => /Nadie lo tomó|No one took it/.test(await txt()));
      await pg.screenshot({ path: `${OUT}lista-${corto}.png`, fullPage: true });
      const t0t = await txt();
      ok(vista && (en ? /Delivery and errand/.test(t0t) && /Looking/.test(t0t) && /All cities/.test(t0t) : /Envío y Mandao/.test(t0t) && /Buscando/.test(t0t) && /Todas las ciudades/.test(t0t)), `la lista trae sus filtros (estado, servicio, ciudad) en ${en ? 'inglés' : 'español'}`);
      ok(en ? /No one took it · \d+/.test(t0t) && /Looking · \d+/.test(t0t) : /Nadie lo tomó · \d+/.test(t0t) && /Buscando · \d+/.test(t0t), 'los chips de estado llevan su conteo');
      ok(await pg.locator(en ? 'input[placeholder*="Business (part"]' : 'input[placeholder*="Negocio (parte"]').count() === 1, 'y el filtro de negocio (su campo de búsqueda)');
      await sinScroll('la lista');
      await pg.getByText(en ? /^No one took it · \d+$/ : /^Nadie lo tomó · \d+$/).first().click();
      ok(await espera(async () => /estado=nadie/.test(pg.url())), 'esperaba ver «estado=nadie»');
      await dormir(1200);
      const tn = await txt();
      await pg.screenshot({ path: `${OUT}lista-nadie-${corto}.png`, fullPage: true });
      ok(/estado=nadie/.test(pg.url()) && tn.includes(visible(m2.numero)) && tn.includes(visible(e2.numero)) && !tn.includes(`${en ? 'Errand' : 'Mandao'} ${visible(m3.numero)}`), 'tocar «Nadie lo tomó» deja en la URL el filtro y la lista solo trae los que nadie tomó');
      await sinScroll('la lista filtrada');
      // El 360° con sus documentos
      await pg.goto(`${ENT.B}/admin/repartidores/${uIndep}`);
      const t360v = await espera(async () => /DOCUMENT/i.test(await txt()));
      await pg.screenshot({ path: `${OUT}360-docs-${corto}.png`, fullPage: true });
      const t3 = await txt();
      ok(t360v && (en ? /Driver’s license/.test(t3) && /Vehicle insurance/.test(t3) && /REJECTED/.test(t3) && /TO REVIEW/.test(t3) && /expires in 10 days/.test(t3) : /Licencia de conducir/.test(t3) && /Seguro del vehículo/.test(t3) && /RECHAZADO/.test(t3) && /POR REVISAR/.test(t3) && /vence en 10 días/.test(t3)), 'el 360° muestra los tres documentos con su estado y «vence en 10 días»');
      ok(!/privado\/docs|\.jpg/.test(t3), 'y ninguna llave de archivo');
      await sinScroll('el 360°');
      // Por vencer y pausados
      await pg.goto(ENT.B + '/admin/colas/repartidores/vencimientos');
      const vv = await espera(async () => /Inés/.test(await txt()));
      await pg.screenshot({ path: `${OUT}por-vencer-${corto}.png`, fullPage: true });
      const tv = await txt();
      ok(vv && (en ? /Expiring/.test(tv) && /Paused for paperwork/.test(tv) && /expires in 10 days/i.test(tv) : /Por vencer/.test(tv) && /Pausados por papeles/.test(tv) && /vence en 10 días/i.test(tv)), '«Por vencer» muestra a Inés con sus 10 días');
      await sinScroll('«Por vencer»');
      await pg.goto(ENT.B + '/admin/colas/repartidores/vencimientos?vista=pausados');
      const pv2 = await espera(async () => /Omar/.test(await txt()));
      await pg.screenshot({ path: `${OUT}pausados-${corto}.png`, fullPage: true });
      const tp = await txt();
      ok(pv2 && /Omar/.test(tp) && (en ? /Paused for their paperwork/.test(tp) : /En pausa por sus papeles/.test(tp)), '«Pausados por papeles» muestra a Omar con el motivo en palabras');
      await sinScroll('«Pausados»');
      await ctx.close();
    }
  } catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e?.stack ?? e}`); }
  finally { if (br) await br.close(); await X.cerrar(); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
