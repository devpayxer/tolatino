// 6 dic (9w-12m2) · Lo que quedaba del cierre del reparto en la app del repartidor y en el Super Admin. Dos partes:
//   A. LA LIBRERÍA REAL (repartidor-tramo.ts, cada-semana-admin.ts, admin-reparto-9w.ts y las acciones del admin) en UNA transacción que se deshace:
//      1. «No puedo recogerlo» con una incidencia «otro» ya abierta: el motivo se SUMA a su nota (la anterior no se pierde, una sola incidencia, en la cola).
//      2. La vuelta sigue sin poder negarse, y el texto dice la verdad (la ida ya se entregó y se cobró); nada de la ida se toca.
//      3. Intentos fuera de la geocerca: un «lejos» y un «sin ubicación» se anotan (solo del repartidor de ESE tramo, uno por minuto, sin posición, solo inserción) y el
//         detalle del Super Admin los trae (y no los de otra ciudad).
//      4. Pausar o terminar un «Cada semana» avisa a la persona con texto fijo, sin el motivo del equipo; un aviso que falla no deshace; sin permiso o ya pausado, no avisa.
//      5. La calificación del repartidor: promedio y últimas, solo suyas, sin la nota escrita ni quién calificó.
//      6. «Soltar este viaje» desde la recogida (at_pickup): el tramo vuelve a «buscando» sin repartidor y con su motivo.
//   B. LAS PANTALLAS SERVIDAS, a 390 y a 1440: el detalle del envío con «Intentos fuera del lugar» y la Cuenta del repartidor con «Tu calificación».
// Uso: DATABASE_URL=… node pruebas/e2e/rep9w12m2.cjs  (parte B: con correr.mjs --servir). Capturas en $REP9W12M2_CAPTURAS (por defecto, la salida de las pruebas).
const ENT = require('../lib/entorno.cjs');
const ENV = require('../lib/envios-prueba.cjs');
const { montarMandao } = require('../lib/mandao-prueba.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { hidratado } = require('../lib/hidratado.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind ?? null, a.targetId ?? null, a.city ?? null, JSON.stringify(a.before ?? null), JSON.stringify(a.after ?? null), a.reason ?? null]);

// Una calificación sembrada: la nota escrita lleva un dato que NUNCA debe salir al repartidor ni a la lista.
async function calificar(X, op, leg, drv, estrellas, nota) {
  await X.atrasar(`insert into mandao_orders (operation_id, city_id, user_id, pm, seen_cents, stars, note, rated_leg_id, rated_driver, rated_at)
    values ($1::bigint, 'hzl', $2::uuid, $3, 0, $4, $5, $6::bigint, $7::uuid, now())`, [op, X.pide, `pm_sim_visa_${op}_12m2`, estrellas, nota, leg, drv]);
}
const frente = { lat: 41.30, lng: -76.50 };   // lejos de cualquier lugar de Hazleton

async function parteA() {
  console.log('A. La librería real');
  const X = await ENV.preparar();
  try {
    const { v1, suelta, atrasar, admin, pide, indep, uIndep, otroRep, uOtroRep, fijo, uFijo, asignar, enElLugar, nuevo, tramos, abrir, E, B, P, lugar } = X;
    const K = await montarMandao(X);
    await suelta(`insert into platform_config (key, value) values ('mandao_sms_persona_dia', '50'::jsonb), ('mandao_sms_destino_dia', '10'::jsonb), ('mandao_sms_destino_semana', '30'::jsonb)
      on conflict (key) do update set value = excluded.value`);
    const { pedir, legs, base, contacto } = K;
    const AV = [], COLA = [], SES = { staff: null }, F = { avisoFalla: false };
    const RD = X.RD;
    const OF = { SOLTAR_ESPERA_WEB_MS: 5000, soltarTramoConCandado: async (t) => RD.sinRepartidorDetalle(String(t)) };
    const TR = cargar('apps/web/lib/repartidor-tramo.ts', { './db': B, './config': { cfgSql: (k) => `cfg_int('${k}')` }, './reparto-envios': E, './repartidor-ofertas': OF, './llamada': { llamadaDisponible: async () => ['requester'] },
      './avisos': { avisar: async () => true, avisarNegocio: async () => true }, './repartidor-admin': { incidenciaACola: async (id, alta) => { COLA.push({ id: String(id), alta }); } } });
    const stubs = { 'next/cache': { revalidatePath() {} }, 'apps/web/lib/db.ts': B, 'apps/web/lib/admin.ts': { auditar, staff: async () => SES.staff }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
      'apps/web/lib/reparto-envios.ts': E, 'apps/web/lib/repartidor-ofertas.ts': X.D, 'apps/web/lib/repartidor-dinero.ts': { ...RD, costoConnect: async () => ({ cuentas: 0, pagos: 0, instante: 0, costo: 0, tope: 0 }) },
      'apps/web/lib/llamada.ts': { llamadasDeTramos: async () => new Map(), costoLlamadas: async () => ({ llamadas: 0, costo: 0, tope: 0, numero: 100 }) },
      'apps/web/lib/avisos.ts': { avisar: async (u, tpl, v, o) => { if (F.avisoFalla) throw new Error('aviso caído'); AV.push({ u, tpl, v, o }); return true; } } };
    const VIVO = cargarApp('apps/web/app/admin/acciones-reparto-vivo.ts', stubs), LIB = cargarApp('apps/web/lib/admin-reparto-9w.ts', stubs);
    const S = { id: admin, role: 'admin', cities: [], ciudadesRol: [], puede: () => true };
    const SOLO_VER = { ...S, puede: (a, b) => a === 'tx' && b === 'ver' };
    const rep = (u) => ({ userId: u, papel: 'driver' });
    const paso = async (u, leg, a, o) => { try { return await E.moverTramo(rep(u), leg, a, o); } catch (e) { return { ok: false, msg: TR.enPalabrasTramo(e) ?? { es: `SIN TEXTO: ${e.message}`, en: '' }, e }; } };
    const dir = await K.casa(pide), rosa = await contacto(pide, 'Rosa Gómez');
    const enRecogida = async (leg, drv, u) => {
      const a = await asignar(leg, drv); if (!a.ok) throw new Error(`asignar: ${a.msg.es}`);
      await enElLugar(u, leg, 'pickup');
      const r = await paso(u, leg, 'at_pickup'); if (!r.ok) throw new Error(`at_pickup: ${r.msg.es}`);
    };
    const drvUser = async (d) => (await v1(`select user_id::text as u from delivery_drivers where id = $1::bigint`, [d])).u;

    console.log('\n1. «No puedo recogerlo» con una incidencia «otro» ya abierta');
    const { r: m1 } = await pedir(pide, base(pide, rosa, dir));
    ok(m1.ok, `un Mandao: ${m1.ok ? m1.numero : m1.msg.es}`);
    const [l1] = await legs(m1.numero);
    await enRecogida(l1.id, indep, uIndep);
    const op1 = (await v1(`select operation_id::text as o from delivery_legs where id = $1::bigint`, [l1.id])).o;
    await atrasar(`insert into delivery_incidents (operation_id, driver_user, driver_id, business_id, city_id, kind, note) values ($1::bigint, $2::uuid, $3::bigint, null, 'hzl', 'otro', $4::jsonb)`,
      [op1, uIndep, indep, JSON.stringify({ es: 'Nota previa: el cliente avisó que cambió la hora.', en: 'Earlier note: the customer said the time changed.' })]);
    COLA.length = 0;
    const n1 = await TR.negarseARecoger(uIndep, l1.id, 'Es una botella abierta');
    const inc = (await suelta(`select id::text, note, status from delivery_incidents where operation_id = $1::bigint and kind = 'otro'`, [op1])).rows;
    ok(n1.ok && (await X.estado(l1.id)) === 'cancelled', 'se niega a recoger: el tramo queda cancelado');
    ok(inc.length === 1 && inc[0].status === 'open', `una sola incidencia «otro» abierta (hay ${inc.length})`);
    ok(/Nota previa/.test(inc[0].note.es) && /Es una botella abierta/.test(inc[0].note.es) && /Earlier note/.test(inc[0].note.en) && /Es una botella abierta/.test(inc[0].note.en), 'su nota conserva la anterior y suma el motivo (ES y EN)');
    ok(COLA.length === 1 && COLA[0].id === inc[0].id && COLA[0].alta === true, 'la incidencia (la misma) llega a la cola en alta');
    const { r: m1b } = await pedir(pide, base(pide, rosa, dir));
    const [l1b] = await legs(m1b.numero);
    await enRecogida(l1b.id, indep, uIndep);
    COLA.length = 0;
    const n1b = await TR.negarseARecoger(uIndep, l1b.id, 'Está roto por dentro');
    const inc2 = (await suelta(`select note from delivery_incidents where operation_id = (select operation_id from delivery_legs where id = $1::bigint) and kind = 'otro'`, [l1b.id])).rows;
    ok(n1b.ok && inc2.length === 1 && /Está roto por dentro/.test(inc2[0].note.es) && !/Nota previa/.test(inc2[0].note.es) && COLA.length === 1, 'sin incidencia previa: se abre una con solo su motivo (como antes)');

    console.log('\n2. La vuelta: sigue sin negarse, y dice la verdad');
    const { r: m2 } = await pedir(pide, base(pide, rosa, dir, { vuelta: true }));
    const [a2, b2] = await legs(m2.numero);
    await suelta(`set local session_replication_role = replica`);
    await suelta(`update delivery_legs set status = 'at_pickup', driver_id = $2::bigint, status_at = now() where id = $1::bigint`, [b2.id, indep]);
    await suelta(`set local session_replication_role = origin`);
    const ch = async (l) => (await suelta(`select count(*)::int as n from leg_charges where leg_id = $1::bigint and status in ('held', 'captured', 'partially_refunded', 'refunded', 'released')`, [l])).rows[0].n;
    const antes = [await ch(a2.id), await ch(b2.id)];
    const nV = await TR.negarseARecoger(uIndep, b2.id, 'No quiero la vuelta');
    ok(!nV.ok && /la ida ya se entregó y se cobró/.test(nV.msg.es) && /Problema/.test(nV.msg.es) && /already delivered and charged/.test(nV.msg.en) && /Problem/.test(nV.msg.en), `el texto dice la verdad (ES y EN): «${nV.ok ? '' : nV.msg.es.slice(0, 70)}…»`);
    ok((await X.estado(b2.id)) === 'at_pickup' && (await X.estado(a2.id)) !== 'cancelled' && antes[0] === (await ch(a2.id)) && antes[1] === (await ch(b2.id)), 'la vuelta y la ida no se tocaron (estado ni cobros)');
    await suelta(`set local session_replication_role = replica`);
    await suelta(`update delivery_legs set status = 'scheduled', driver_id = null where id = $1::bigint`, [b2.id]);
    await suelta(`set local session_replication_role = origin`);

    console.log('\n3. Intentos fuera de la geocerca');
    const { r: m3 } = await pedir(pide, base(pide, rosa, dir));
    const [l3] = await legs(m3.numero);
    const a3 = await asignar(l3.id, indep); ok(a3.ok, 'Inés acepta');
    await suelta(`select repartidor_punto($1::uuid, $2, $3)`, [uIndep, frente.lat, frente.lng]);
    const lejos = await paso(uIndep, l3.id, 'at_pickup');
    ok(!lejos.ok && /lejos del lugar/.test(lejos.msg.es) && !!lejos.e, `«Llegué al lugar» lejos: la base lo rechaza (${lejos.ok ? 'pasó' : lejos.msg.es.slice(0, 40)})`);
    const nFz = async (leg) => (await v1(`select count(*)::int as n from delivery_geo_fallos where leg_id = $1::bigint`, [leg])).n;
    ok((await nFz(l3.id)) === 0, 'por sí solo, el rechazo no escribe nada (la excepción deshace)');
    await TR.anotarFueraDeZona(uIndep, l3.id, 'at_pickup', lejos.e);
    const f1 = await v1(`select step, reason, radius_m, actor_id::text as actor, driver_id::text as driver, city_id from delivery_geo_fallos where leg_id = $1::bigint`, [l3.id]);
    ok(f1?.step === 'at_pickup' && f1.reason === 'lejos' && f1.radius_m === 200 && f1.actor === uIndep && f1.driver === indep && f1.city_id === 'hzl', 'se anota: paso, «lejos», el radio que regía (200 m), quién y la ciudad');
    await TR.anotarFueraDeZona(uIndep, l3.id, 'at_pickup', lejos.e);
    ok((await nFz(l3.id)) === 1, 'el mismo intento dentro del minuto no se vuelve a anotar (uno por minuto)');
    await TR.anotarFueraDeZona(uOtroRep, l3.id, 'at_pickup', new Error('tramo: lejos del lugar (200 m)'));
    await TR.anotarFueraDeZona(pide, l3.id, 'at_pickup', new Error('tramo: lejos del lugar (200 m)'));
    await TR.anotarFueraDeZona(uIndep, l3.id, 'picked_up', new Error('tramo: lejos del lugar (200 m)'));
    await TR.anotarFueraDeZona(uIndep, l3.id, 'at_dropoff', new Error('tramo: paso inválido (accepted → at_dropoff)'));
    await TR.anotarFueraDeZona('no-es-uuid', l3.id, 'at_dropoff', new Error('tramo: lejos del lugar (200 m)'));
    await TR.anotarFueraDeZona(uIndep, '9; drop', 'at_dropoff', new Error('tramo: lejos del lugar (200 m)'));
    ok((await nFz(l3.id)) === 1, 'de otro repartidor, de quien lo pidió, un paso sin geocerca, otro «no» o datos raros: nada se anota');
    await TR.anotarFueraDeZona(uIndep, l3.id, 'at_dropoff', new Error('tramo: sin tu ubicación'));
    const f2 = await v1(`select reason, radius_m from delivery_geo_fallos where leg_id = $1::bigint and step = 'at_dropoff'`, [l3.id]);
    ok(f2?.reason === 'sin_ubicacion' && f2.radius_m === null, '«sin ubicación» también se anota (sin radio)');
    const cols = (await suelta(`select column_name, udt_name from information_schema.columns where table_name = 'delivery_geo_fallos'`)).rows;
    ok(!cols.some((c) => /geo|lat|lng|dist|point/.test(c.column_name.replace('delivery_geo_fallos', '')) || /geometry|geography/.test(c.udt_name)), `la tabla no guarda posición ni distancia (${cols.map((c) => c.column_name).join(', ')})`);
    let edita = false; try { await suelta(`update delivery_geo_fallos set reason = 'lejos' where leg_id = $1::bigint`, [l3.id]); edita = true; } catch { /* debe fallar */ }
    let borra = false; try { await suelta(`delete from delivery_geo_fallos where leg_id = $1::bigint`, [l3.id]); borra = true; } catch { /* debe fallar */ }
    ok(!edita && !borra && (await nFz(l3.id)) === 2, 'la tabla es solo de inserción (ni editar ni borrar)');
    const e3 = await LIB.envioDe(S, m3.numero);
    const fz = e3?.tramos[0]?.fueraDeZona ?? [];
    ok(fz.length === 2 && fz.some((x) => x.paso === 'at_pickup' && x.razon === 'lejos' && x.radio === 200) && fz.some((x) => x.paso === 'at_dropoff' && x.razon === 'sin_ubicacion') && fz.every((x) => /Inés/.test(x.repartidor ?? '')), 'el detalle del Super Admin los trae (paso, clase, radio y repartidor)');
    ok(!/lat|lng|geo\b|coordenad/i.test(JSON.stringify(fz)) && !/\b570\d{7}\b|\+1\d{10}/.test(JSON.stringify(fz)), 'sin posición ni teléfono en lo que sale');
    ok((await LIB.envioDe({ ...S, cities: ['alw'], ciudadesRol: ['alw'] }, m3.numero)) === null, 'un rol de otra ciudad no ve ese envío (ni sus intentos)');
    ok(((await LIB.envioDe(S, m1.numero))?.tramos[0]?.fueraDeZona ?? [1]).length === 0, 'un tramo sin intentos fuera del lugar: lista vacía');

    // Revisión de Opus · tope total por tramo (50) y el tramo se bloquea antes de contar.
    await atrasar(`insert into delivery_geo_fallos (leg_id, operation_id, city_id, driver_id, actor_id, step, reason, radius_m, at)
      select $1::bigint, operation_id, city_id, $2::bigint, $3::uuid, 'returning', 'lejos', 200, now() - interval '10 minutes' - (g || ' minutes')::interval from delivery_legs, generate_series(1, 48) g where id = $1::bigint`, [l3.id, indep, uIndep]);
    ok((await nFz(l3.id)) === 50, 'con 50 anotados en el tramo (2 + 48 sembrados)');
    await TR.anotarFueraDeZona(uIndep, l3.id, 'returned', new Error('tramo: lejos del lugar (200 m)'));
    ok((await nFz(l3.id)) === 50, 'el 51 no se anota: tope total de 50 por tramo');

    console.log('\n4. Pausar o terminar un «Cada semana»: aviso de texto fijo');
    const y = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
    const que = (await v1(`select what from shipments where operation_id = $1::bigint`, [y.id])).what;
    const rec = (await atrasar(`insert into mandao_recurrences (city_id, user_id, source_operation_id, weekday, window_start, window_end, status, next_on)
      values ('hzl', $1::uuid, $2::bigint, 2, '10:00', '11:00', 'active', current_date + 3) returning id::text`, [pide, y.id])).rows[0].id;
    SES.staff = SOLO_VER; AV.length = 0;
    const sinPermiso = await VIVO.cadaSemanaCambiar(rec, 'paused', 'Motivo INTERNO secreto uno');
    ok(!sinPermiso.ok && AV.length === 0, 'sin permiso: no se pausa y no se avisa');
    SES.staff = S;
    const p1 = await VIVO.cadaSemanaCambiar(rec, 'paused', 'Motivo INTERNO secreto uno');
    ok(p1.ok && AV.length === 1 && AV[0].u === pide && AV[0].tpl === 'mandao_semana_pausa' && AV[0].o.href === '/mandao' && AV[0].o.unaVez === `semana-equipo:${rec}:paused:1`, 'pausar: un aviso a quien lo pidió (mandao_semana_pausa), a /mandao, una vez por cambio');
    ok(JSON.stringify(AV[0].v).includes(que) && !/secreto|INTERNO/i.test(JSON.stringify(AV[0])), 'lleva solo qué era (el nombre del Mandao); el motivo del equipo nunca');
    const p2 = await VIVO.cadaSemanaCambiar(rec, 'paused', 'Otra vez pausarlo');
    ok(!p2.ok && AV.length === 1, 'pausar uno ya pausado: no se hace y no se avisa otra vez');
    // Revisión de Opus · pausar, la persona reanuda, y el equipo pausa otra vez: los dos avisos salen (la llave es por cambio).
    await atrasar(`update mandao_recurrences set status = 'active' where id = $1::bigint`, [rec]);
    const p2b = await VIVO.cadaSemanaCambiar(rec, 'paused', 'Motivo INTERNO secreto uno bis');
    ok(p2b.ok && AV.length === 2 && AV[1].tpl === 'mandao_semana_pausa' && AV[1].o.unaVez !== AV[0].o.unaVez, 'pausa → reanuda → pausa: salen los 2 avisos (llaves distintas)');
    const t1 = await VIVO.cadaSemanaCambiar(rec, 'ended', 'Motivo INTERNO secreto dos');
    ok(t1.ok && AV.length === 3 && AV[2].tpl === 'mandao_semana_fin' && !/secreto|INTERNO/i.test(JSON.stringify(AV[2])) && !/secreto|INTERNO/i.test(JSON.stringify(AV[1])), 'terminar: otro aviso (mandao_semana_fin), también sin el motivo');
    const t2 = await VIVO.cadaSemanaCambiar(rec, 'ended', 'Otra vez terminarlo');
    ok(!t2.ok && AV.length === 3, 'uno terminado: no se vuelve a terminar ni se avisa');
    const pl = (await suelta(`select key, title, body, sms, push from notif_templates where key in ('mandao_semana_pausa', 'mandao_semana_fin') order by key`)).rows;
    ok(pl.length === 2 && pl.every((r) => r.title.es && r.title.en && r.body.es && r.body.en && /\{que\}/.test(r.body.es) && /\{que\}/.test(r.body.en) && !/\{motivo\}/.test(JSON.stringify(r.body)) && r.sms === false && r.push === true), 'las dos plantillas: ES y EN, con {que}, sin {motivo}, sin SMS');
    ok(!/no sale esta vez/i.test(JSON.stringify(pl)) && /No se te cobra nada más/.test(pl.find((r) => r.key === 'mandao_semana_fin').body.es) && /not be charged/.test(pl.find((r) => r.key === 'mandao_semana_fin').body.en), 'el texto no dice «no sale esta vez» (eso es de mandao_semana_no) y dice que no se cobra más');
    // Un aviso que falla no deshace lo hecho.
    const y2 = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '301 S Church St') });
    const rec2 = (await atrasar(`insert into mandao_recurrences (city_id, user_id, source_operation_id, weekday, window_start, window_end, status, next_on)
      values ('hzl', $1::uuid, $2::bigint, 3, '09:00', '10:00', 'active', current_date + 4) returning id::text`, [pide, y2.id])).rows[0].id;
    F.avisoFalla = true;
    const p3 = await VIVO.cadaSemanaCambiar(rec2, 'paused', 'Motivo claro tres');
    F.avisoFalla = false;
    ok(p3.ok && (await v1(`select status from mandao_recurrences where id = $1::bigint`, [rec2])).status === 'paused', 'si el aviso falla, el «Cada semana» queda pausado igual');

    console.log('\n5. La calificación del repartidor (A-2, con la privacidad de la revisión)');
    const c0 = await TR.miCalificacion(uIndep);
    ok(c0.n === 0 && c0.promedio === null && c0.porEstrella.length === 5 && c0.porEstrella.every((x) => x.n === 0), 'sin calificaciones: n = 0, sin promedio y 5 estrellas en cero');
    const nuevoMandao = async (i) => nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, `${310 + i} S Church St`) });
    const q = [];
    for (let i = 0; i < 4; i++) q.push(await nuevoMandao(i));
    await calificar(X, q[0].id, l1.id, uIndep, 5, 'Llegó tarde, vivo en Calle Falsa 123 con Rosa');
    await calificar(X, q[1].id, l1.id, uIndep, 5, 'Excelente, mi teléfono es 5705550123');
    await calificar(X, q[2].id, l1.id, uIndep, 4, null);
    await calificar(X, q[3].id, l1.id, uIndep, 1, null);
    const c1 = await TR.miCalificacion(uIndep);
    ok(c1.n === 4 && c1.promedio === null, 'con 4 calificaciones: cuenta 4 y todavía sin promedio (mínimo 5)');
    const q5 = await nuevoMandao(4); await calificar(X, q5.id, l1.id, uIndep, 3, null);
    const c2 = await TR.miCalificacion(uIndep);
    ok(c2.n === 5 && c2.promedio === 3.6 && c2.porEstrella.map((x) => `${x.estrellas}:${x.n}`).join() === '5:2,4:1,3:1,2:0,1:1', `con 5: promedio 3.6 y cuántas de cada estrella (${c2.porEstrella.map((x) => `${x.estrellas}:${x.n}`).join(' ')})`);
    ok(Object.keys(c2).sort().join() === 'n,porEstrella,promedio' && c2.porEstrella.every((x) => Object.keys(x).sort().join() === 'estrellas,n'), 'solo n, promedio y el conteo por estrella: ni número de Mandao ni fecha');
    ok(!/Calle Falsa|Rosa|5705550123|Llegó tarde|Excelente|MD-\d|\d{4}-\d\d-\d\d/.test(JSON.stringify(c2)), 'nunca la nota escrita, un número de Mandao, una fecha ni quién calificó');
    const c3 = await TR.miCalificacion(uOtroRep);
    ok(c3.n === 0 && c3.promedio === null, 'otro repartidor no ve las de Inés');
    ok((await TR.miCalificacion('no-es-uuid')).n === 0, 'un id raro: vacío');

    console.log('\n6. «Soltar este viaje» desde la recogida');
    const { r: m6 } = await pedir(pide, base(pide, rosa, dir));
    const [l6] = await legs(m6.numero);
    await enRecogida(l6.id, otroRep, uOtroRep);
    const ajeno = await paso(uIndep, l6.id, 'searching', { nota: 'No es mío' });
    ok(!ajeno.ok && (await X.estado(l6.id)) === 'at_pickup', 'otro repartidor no lo suelta');
    const s6 = await paso(uOtroRep, l6.id, 'searching', { nota: 'Se me hizo tarde para llegar' });
    const fila6 = await v1(`select status, driver_id from delivery_legs where id = $1::bigint`, [l6.id]);
    const ev6 = await v1(`select note from delivery_leg_events where leg_id = $1::bigint and to_status = 'searching' order by delivery_leg_events.id desc limit 1`, [l6.id]);
    ok(s6.ok && fila6.status === 'searching' && fila6.driver_id === null && /Se me hizo tarde/.test(ev6?.note ?? ''), 'quien está en la recogida lo suelta: vuelve a buscar, sin repartidor y con su motivo en la historia');
    const s6b = await paso(uOtroRep, l6.id, 'searching', { nota: 'Otra vez' });
    ok(!s6b.ok, 'ya no es suyo: no lo suelta otra vez');
    void fijo; void uFijo; void drvUser;
  } finally { await X.cerrar(); }
}

async function parteB() {
  console.log('\nB. Las pantallas servidas (390 y 1440, a doble resolución)');
  const { chromium } = require('playwright');
  const { execSync } = require('child_process');
  const OUT = process.env.REP9W12M2_CAPTURAS ? `${process.env.REP9W12M2_CAPTURAS.replace(/\/$/, '')}/` : ENT.OUT;
  require('fs').mkdirSync(OUT, { recursive: true });
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) process.env.AUTH_SECRET = `prueba-9w12m2-${require('crypto').randomBytes(24).toString('hex')}`;
  const X = await ENV.prepararGuardado();
  let br = null;
  try {
    const { nuevo, tramos, abrir, asignar, pide, indep, uIndep, P, lugar } = X;
    const x = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
    const [l1] = await tramos(x.id);
    await abrir(x.id, l1.id); await asignar(l1.id, indep);
    await X.enElLugar(uIndep, l1.id, 'pickup');
    await X.E.moverTramo({ userId: uIndep, papel: 'driver' }, l1.id, 'at_pickup');
    await X.atrasar(`insert into delivery_geo_fallos (leg_id, operation_id, city_id, driver_id, actor_id, step, reason, radius_m) values ($1::bigint, $2::bigint, 'hzl', $3::bigint, $4::uuid, 'at_pickup', 'lejos', 200), ($1::bigint, $2::bigint, 'hzl', $3::bigint, $4::uuid, 'at_dropoff', 'sin_ubicacion', null)`, [l1.id, x.id, indep, uIndep]);
    await calificar(X, x.id, l1.id, uIndep, 5, 'Excelente repartidor, vivo en Calle Falsa 123');
    const y = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '305 S Church St') });
    await calificar(X, y.id, l1.id, uIndep, 4, null);
    await X.publicar();
    const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
    const api = (pg, u, b) => pg.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    const espera = async (f, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f().catch(() => false)) return true; await dormir(250); } return false; };
    const telRep = sql(`select right(phone, 10) from users where id = '${uIndep}'`);
    br = await chromium.launch();
    for (const [nom, corto, o] of [['teléfono', 'tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }], ['computadora', 'esc', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'es-US' }]]) {
      console.log(`\n  ${nom}`);
      for (const quien of ['admin', 'repartidor']) {
        const ctx = await br.newContext(o), pg = await ctx.newPage();
        sql(`delete from otp_codes`);
        await pg.goto(ENT.B + '/entrar');
        const tel = quien === 'admin' ? '5705550199' : telRep;
        const ac = await api(pg, '/api/cuenta/codigo', { telefono: tel });
        await api(pg, '/api/cuenta/verificar', { telefono: tel, codigo: ac.codigoPrueba });
        const txt = async () => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
        const ver = async (ruta, cond, nombre) => { await pg.goto(ENT.B + ruta); const r = await espera(async () => cond(await txt())); await pg.screenshot({ path: `${OUT}${nombre}-${corto}.png`, fullPage: true }); return r; };
        const sinScroll = async () => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
        if (quien === 'admin') {
          ok(await ver(`/admin/transacciones/envio/${x.numero.replace(/^#/, '')}`, (t) => /INTENTOS FUERA DEL LUGAR/.test(t) && /lejos del lugar/.test(t), 'admin-intentos-fuera'), 'el detalle del envío: «Intentos fuera del lugar» con el intento «lejos del lugar»');
          const t = await txt();
          ok(/sin su ubicación/.test(t) && /rige 200 m/.test(t) && /LEJOS/.test(t) && /SIN UBICACIÓN/.test(t) && await sinScroll() && !/lat|lng/i.test(t.replace(/Calle|plataforma|latino/gi, '')), 'trae los dos intentos, el radio, sin posición y sin scroll horizontal');
        } else {
          ok(await ver('/repartidor?t=perfil', (t) => /TU CALIFICACIÓN/.test(t) && /Todavía no hay suficientes calificaciones/.test(t), 'repartidor-calificacion'), 'la Cuenta del repartidor: «Tu calificación», con 2 calificaciones, sin promedio');
          const t = await txt();
          ok(/CUÁNTAS DE CADA UNA/.test(t) && /5 estrellas/.test(t) && /1 estrella\b/.test(t) && !/Mandao #MD|ÚLTIMAS/.test(t) && !/\b\d{1,2} dic\b/.test(t.slice(t.indexOf('TU CALIFICACIÓN'))), 'con cuántas de cada estrella, sin número de Mandao ni fecha');
          ok(!/Excelente repartidor|Calle Falsa/.test(t) && await sinScroll(), 'la nota escrita no sale; sin scroll horizontal');
        }
        await ctx.close();
      }
    }
  } finally { if (br) await br.close(); await X.cerrar(); }
}

(async () => {
  if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
  const t0 = Date.now();
  try { await parteA(); if (!process.env.REP9W12M2_SIN_PANTALLAS) await parteB(); }
  catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e?.stack ?? e}`); }
  console.log(`\n${fallas ? '✗' : '✓'} rep9w12m2: ${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
