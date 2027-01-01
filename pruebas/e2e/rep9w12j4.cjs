// 5 dic (9w-12j4) · Lo bajo que dejaron las revisiones 9w-12i1 y 9w-12i4, de punta a punta. Dos partes:
//   A. LA LIBRERÍA REAL en UNA transacción que se deshace (apps/web/lib/repartidor-ganancias.ts, reparto-admin-vivo.ts, admin-reparto-9w.ts, repartidor-ofertas.ts y la
//      base con la 0296):
//      1. «Ver todos» de «VIAJES · N»: viajesPagina por cursor (páginas de 5 sobre 13 viajes: ni se repite ni se pierde ninguno, mismo orden y mismo conteo que la lista
//         corta; solo los de quien lo pide; un cursor raro se ignora; el tope se acota; fuera de la ventana de 90 días no entra).
//      2. El equipo cancela un Envío de negocio y el negocio lo sabe (biz_env_cancelado_equipo, una vez por envío, ES/EN); un Mandao no lo manda; si el aviso falla,
//         la cancelación queda y el fallo se dice en el registro.
//      3. La nota de una incidencia abierta solo crece (delivery_incidents_antes); una resuelta no cambia; nunca se borra. (El «Nadie en el origen» que la agrega, y el
//         fallo de la cola que se dice, en rep9w12i1 sección 4.)
//      4. El candado de soltar lo retenido de UN tramo (soltarTramoConCandado): dos que llegan a la vez se turnan (nunca dos a la vez); si otra conexión lo tiene más
//         de lo que se espera, no se pisa (no suelta, dice lo que queda); el candado vuelve libre.
//      5. Pagos y costos (corridasYCobros): los índices existen y las dos consultas los usan sin recorrer la tabla (EXPLAIN con la lectura secuencial apagada).
//   B. LAS PANTALLAS SERVIDAS, a 390 y a 1440, con datos guardados de verdad (prepararGuardado: lo confirmado se deshace al final): Ganancias › «VIAJES · N» › «Ver todos»
//      › «Ver más» (los 33 viajes, cada número una vez); un «Llegué» guardado sin señal y enviado ya lejos: lo dice en palabras, no se reenvía solo, sobrevive a
//      recargar, y «Reintentar «Llegué» desde aquí» lo marca estando en el lugar.
// Uso: PRUEBAS_URL=… DATABASE_URL=… node pruebas/e2e/rep9w12j4.cjs  (con correr.mjs --servir). Capturas en $REP9W12J4_CAPTURAS (por defecto, la salida de las pruebas).
const ENT = require('../lib/entorno.cjs');
const ENV = require('../lib/envios-prueba.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { hidratado } = require('../lib/hidratado.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind ?? null, a.targetId ?? null, a.city ?? null, JSON.stringify(a.before ?? null), JSON.stringify(a.after ?? null), a.reason ?? null]);
const N_VIAJES = 33;

async function parteA() {
  console.log('A. La librería real');
  const X = await ENV.preparar();
  let pool = null;
  try {
    const { B, C, suelta, falla, v1, atrasar, E, D, RD, nuevo, tramos, abrir, asignar, estado, pide, otroUsuario, indep, uIndep, admin, P, lugar, recorrer, NEG } = X;
    const AV = [], SES = { staff: null, avisarNegocioFalla: false };
    const stubs = { 'next/cache': { revalidatePath() {} }, 'apps/web/lib/db.ts': B, 'apps/web/lib/admin.ts': { auditar, staff: async () => SES.staff }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
      'apps/web/lib/reparto-envios.ts': E, 'apps/web/lib/repartidor-ofertas.ts': D, 'apps/web/lib/repartidor-dinero.ts': { ...RD, costoConnect: async () => ({ cuentas: 0, pagos: 0, instante: 0, costo: 0, tope: 0 }) },
      'apps/web/lib/avisos.ts': { avisar: async (u, tpl, v, o) => { AV.push({ u, tpl, v, o }); return true; },
        avisarNegocio: (n, tpl, v, o) => { if (SES.avisarNegocioFalla) throw new Error('avisos caídos'); AV.push({ n, tpl, v, o }); return Promise.resolve(true); } },
      'apps/web/lib/llamada.ts': { llamadasDeTramos: async () => new Map(), costoLlamadas: async () => ({ llamadas: 0, costo: 0, tope: 0, numero: 100 }) } };
    const S = { id: admin, role: 'admin', cities: [], ciudadesRol: [], puede: () => true };
    const mandao = async () => { const x = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') }); if (!x.ok) throw new Error(`mandao: ${x.msg.es}`); const [l] = await tramos(x.id); return { ...x, leg: l.id }; };
    const envioNegocio = async () => { const x = await nuevo({ userId: pide, negocio: NEG }, { tipo: 'deliver', paga: 'business' }); if (!x.ok) throw new Error(`envío: ${x.msg.es}`); const [l] = await tramos(x.id); return { ...x, leg: l.id }; };

    console.log('\n1. «Ver todos»: los viajes por cursor');
    const G = cargar('apps/web/lib/repartidor-ganancias.ts', { './propina-despues': { propinasDelRepartidor: async () => [] }, './db': B, './reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), './repartidor-dinero': { miSaldo: RD.miSaldo, movimientos: RD.movimientos }, './repartidor-terminos': { terminosDeInvitacion: async () => null } });
    const t0 = Date.now();
    for (let i = 0; i < 13; i++) { const m = await mandao(); const c = await abrir(m.id, m.leg); if (!c.ok) throw new Error(c.msg.es); await recorrer(m.leg, indep, uIndep, 'door'); }
    const todos = await G.viajesDe(uIndep, 50), ids = todos.map((v) => v.id);
    ok(todos.length === 13 && (await G.viajesContados(uIndep)) === 13, `13 viajes entregados (${((Date.now() - t0) / 1000).toFixed(0)} s): la lista corta y el conteo dicen 13`);
    const distintas = (await v1(`select count(distinct coalesce(returned_at, delivered_at))::int as n from delivery_legs where id = any($1::bigint[])`, [ids])).n;
    const p1 = await G.viajesPagina(uIndep, null, 5);
    ok(p1.filas.length === 5 && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z\|\d+$/.test(p1.siguiente ?? ''), `la primera página trae 5 y un cursor «cuándo con microsegundos|id» (${p1.siguiente}); ${distintas} horas distintas entre 13 (los empates los desempata el id)`);
    const p2 = await G.viajesPagina(uIndep, p1.siguiente, 5), p3 = await G.viajesPagina(uIndep, p2.siguiente, 5);
    const juntos = [...p1.filas, ...p2.filas, ...p3.filas].map((v) => v.id);
    ok(p2.filas.length === 5 && p3.filas.length === 3 && p3.siguiente === null, 'la segunda trae 5; la tercera, los 3 que quedan, y ya no hay cursor');
    ok(juntos.join() === ids.join() && new Set(juntos).size === 13, 'en el mismo orden que la lista corta: ninguno se repite ni se pierde');
    ok(p1.filas[0].numero && p1.filas[0].cuando && ['delivered', 'returned'].includes(p1.filas[0].estado) && p1.filas[0].fuente === 'tolatino', 'cada fila trae su número, su hora, su estado y su fuente (la misma forma de la lista corta)');
    const raro = await G.viajesPagina(uIndep, "1'; drop table delivery_legs; --", 5);
    ok(raro.filas.map((v) => v.id).join() === p1.filas.map((v) => v.id).join(), 'un cursor raro se ignora (empieza de nuevo): no es un texto que llegue a la base');
    ok((await G.viajesPagina(uIndep, null, 0)).filas.length === 1 && (await G.viajesPagina(uIndep, null, 1000)).filas.length === 13, 'el tope se acota (0 → 1; 1000 → hasta 100)');
    const ajeno = await G.viajesPagina(otroUsuario, null, 5), mal = await G.viajesPagina('no-es-uuid', null, 5);
    ok(ajeno.filas.length === 0 && ajeno.siguiente === null && mal.filas.length === 0, 'de otra persona o con un id raro: nada (solo los de quien lo pide)');
    await atrasar(`update delivery_legs set delivered_at = now() - interval '100 days' where id = $1::bigint`, [ids[ids.length - 1]]);
    const fuera = await G.viajesPagina(uIndep, null, 50);
    ok(fuera.filas.length === 12 && !fuera.filas.some((v) => v.id === ids[ids.length - 1]) && (await G.viajesContados(uIndep)) === 12, 'uno de hace 100 días ya no entra (ventana de 90): la lista completa y el conteo siguen diciendo lo mismo (12)');
    const g = await G.misGananciasLibro(uIndep);
    ok(g.viajes.length === 10 && g.viajesTotal === 12, `Ganancias: la lista corta trae 10 y «VIAJES · N» dice 12 (${g.viajes.length} y ${g.viajesTotal})`);

    console.log('\n2. El equipo cancela un Envío de negocio y el negocio lo sabe');
    const VIVO = cargarApp('apps/web/lib/reparto-admin-vivo.ts', stubs);
    SES.staff = S;
    const e1 = await envioNegocio(); await abrir(e1.id, e1.leg);
    AV.length = 0;
    const r1 = await VIVO.cancelarEnvioEquipo(S, e1.numero, 'Quien lo pidió nos pidió cancelarlo');
    const av1 = AV.filter((a) => a.tpl === 'biz_env_cancelado_equipo');
    ok(r1.ok && await estado(e1.leg) === 'cancelled' && av1.length === 1 && av1[0].n === NEG && av1[0].v.numero === e1.numero, `cancela el Envío del negocio y se le avisa a SU negocio con el número (${AV.map((a) => a.tpl).join(', ')})`);
    ok(av1[0]?.o.href === `/panel/${NEG}/hoy` && av1[0].o.unaVez === `env-cancel-equipo:${e1.id}` && av1[0].o.ref?.[0] === 'leg' && AV.length === 1, 'con el enlace a su panel, una sola vez por envío (la llave) y su referencia; ningún aviso a una persona');
    const tpl = await v1(`select app, biz_pref, sms, push, title, body from notif_templates where key = 'biz_env_cancelado_equipo'`);
    ok(tpl && tpl.app === 'negocio' && tpl.biz_pref === 'pedidos' && tpl.sms === false && tpl.push === true && /\{numero\}/.test(tpl.body.es) && /\{numero\}/.test(tpl.body.en) && tpl.title.es && tpl.title.en, 'la plantilla: de la app del negocio, preferencia «pedidos», solo push, con su título y su cuerpo en ES y EN y el {numero}');
    const m1 = await mandao(); await abrir(m1.id, m1.leg);
    AV.length = 0;
    const rm = await VIVO.cancelarEnvioEquipo(S, m1.numero, 'Quien lo pidió nos pidió cancelarlo');
    ok(rm.ok && AV.length === 1 && AV[0].tpl === 'mandao_cancelado' && AV[0].u === pide && !AV.some((a) => a.n), 'un Mandao: el aviso de siempre a quien lo pidió; ninguno al negocio');
    const e2 = await envioNegocio(); await abrir(e2.id, e2.leg);
    SES.avisarNegocioFalla = true; AV.length = 0;
    const logs = []; const consolaError = console.error; console.error = (...a) => { logs.push(a.join(' ')); };
    let r2; try { r2 = await VIVO.cancelarEnvioEquipo(S, e2.numero, 'Quien lo pidió nos pidió cancelarlo'); } finally { console.error = consolaError; SES.avisarNegocioFalla = false; }
    ok(r2?.ok && await estado(e2.leg) === 'cancelled' && logs.some((l) => /el aviso al negocio no salió: avisos caídos/.test(l)), 'si el aviso falla, la cancelación queda hecha y el fallo se dice en el registro del servidor');

    console.log('\n3. La nota de una incidencia abierta solo crece');
    const mi = await mandao();
    const inc = (await v1(`insert into delivery_incidents (operation_id, driver_user, driver_id, business_id, city_id, kind, note)
      select $1::bigint, $2::uuid, $3::bigint, null, 'hzl', 'otro', '{"es":"Primera nota","en":"First note"}'::jsonb returning id::text as id`, [mi.id, uIndep, indep])).id;
    const nota = async () => (await v1(`select note from delivery_incidents where id = $1::bigint`, [inc])).note;
    await suelta(`update delivery_incidents set note = jsonb_build_object('es', note->>'es' || E'\\n' || 'Segunda', 'en', note->>'en' || E'\\n' || 'Second') where id = $1::bigint`, [inc]);
    ok((await nota()).es === 'Primera nota\nSegunda' && (await nota()).en === 'First note\nSecond', 'abierta: se le agrega al final (ES y EN)');
    ok(/solo se resuelve/.test((await falla(`update delivery_incidents set note = '{"es":"Otra cosa","en":"Something else"}'::jsonb where id = $1::bigint`, [inc])) ?? ''), 'lo escrito no se cambia (una nota que no empieza con la anterior se rechaza)');
    ok(/solo se resuelve/.test((await falla(`update delivery_incidents set note = jsonb_build_object('es', 'Prim', 'en', 'Fir') where id = $1::bigint`, [inc])) ?? ''), 'ni se acorta');
    ok(/solo se resuelve/.test((await falla(`update delivery_incidents set note = jsonb_build_object('es', note->>'es' || 'x', 'en', 'otro texto') where id = $1::bigint`, [inc])) ?? ''), 'crecer solo en ES no vale: las dos lenguas crecen o ninguna');
    // Revisión de Opus (9w-12j4) · Un nulo nunca deja pasar el cambio: antes '{}' o una nota sin una lengua hacían nulo el starts_with y entraban.
    ok(/solo se resuelve/.test((await falla(`update delivery_incidents set note = '{}'::jsonb where id = $1::bigint`, [inc])) ?? ''), 'vaciarla ({}) no vale (un nulo no la deja pasar)');
    ok(/solo se resuelve/.test((await falla(`update delivery_incidents set note = jsonb_build_object('es', note->>'es' || 'x') where id = $1::bigint`, [inc])) ?? ''), 'quitarle una lengua no vale');
    ok(/solo se resuelve/.test((await falla(`update delivery_incidents set note = note || '{"x":"otra llave"}'::jsonb where id = $1::bigint`, [inc])) ?? ''), 'agregarle otra llave no vale (solo crecen ES y EN)');
    ok(/solo se resuelve/.test((await falla(`update delivery_incidents set note = '"texto suelto"'::jsonb where id = $1::bigint`, [inc])) ?? ''), 'cambiarla por algo que no es un objeto no vale');
    const sinEn = (await v1(`insert into delivery_incidents (operation_id, driver_user, driver_id, business_id, city_id, kind, note)
      select $1::bigint, $2::uuid, $3::bigint, null, 'hzl', 'codigo', '{"es":"Solo en español"}'::jsonb returning id::text as id`, [mi.id, uIndep, indep])).id;
    await suelta(`update delivery_incidents set note = note || jsonb_build_object('es', coalesce(note->>'es' || E'\n', '') || 'Más', 'en', coalesce(note->>'en' || E'\n', '') || 'More') where id = $1::bigint`, [sinEn]);
    const ne = (await v1(`select note from delivery_incidents where id = $1::bigint`, [sinEn])).note;
    ok(ne.es === 'Solo en español\nMás' && ne.en === 'More', `a una nota sin «en», lo que se agrega (la forma de tramo_nadie_origen) no la vuelve nula: ${JSON.stringify(ne)}`);
    ok(/no se borra/.test((await falla(`delete from delivery_incidents where id = $1::bigint`, [inc])) ?? ''), 'nunca se borra');
    await suelta(`update delivery_incidents set status = 'resolved', resolved_at = now(), resolved_by = $2::uuid, resolution = 'Listo' where id = $1::bigint`, [inc, admin]).catch(() => null);
    const cerrada = (await v1(`select status from delivery_incidents where id = $1::bigint`, [inc])).status;
    ok(cerrada === 'resolved', 'se resuelve');
    ok(/resuelta no cambia/.test((await falla(`update delivery_incidents set note = jsonb_build_object('es', note->>'es' || 'x', 'en', note->>'en' || 'x') where id = $1::bigint`, [inc])) ?? ''), 'resuelta: su nota ya no cambia (ni creciendo)');

    console.log('\n4. Soltar lo retenido de un tramo: con el candado de ESE tramo');
    const { Pool } = require(require('path').join(ENT.RAIZ, 'apps/web/node_modules/pg'));
    pool = new Pool({ connectionString: ENT.DBURL, max: 6 });
    const dentro = { n: 0, max: 0, llamadas: [] };
    const RDfalso = { tramosPorSoltar: async () => [], sinRepartidorDetalle: async (t) => { dentro.n++; dentro.max = Math.max(dentro.max, dentro.n); dentro.llamadas.push(String(t)); await dormir(350); dentro.n--; return { soltados: 1, quedan: 0, deja: false }; } };
    const OF = cargar('apps/web/lib/repartidor-ofertas.ts', { './repartidor-pase': require('../lib/pase-real.cjs')({ db: () => pool, tx: B.tx }), './db': { db: () => pool, tx: B.tx }, './admin': { auditar: async () => {} }, './reparto-comun': {}, './ruta': {}, './config': { valor: async () => 0 }, './ruta-servidor': {}, './avisos': { avisar: async () => true, avisarNegocio: async () => true }, './repartidor-dinero': RDfalso });
    const rs = await Promise.all([OF.soltarTramoConCandado('9001'), OF.soltarTramoConCandado('9001'), OF.soltarTramoConCandado(9001)]);
    ok(rs.length === 3 && dentro.llamadas.length === 3 && dentro.max === 1, `tres a la vez sobre el mismo tramo (el barrido y quien cancela): se turnan, nunca dos a la vez (a la vez: ${dentro.max}, soltaron ${dentro.llamadas.length})`);
    dentro.n = 0; dentro.max = 0; dentro.llamadas.length = 0;
    const otros = await Promise.all([OF.soltarTramoConCandado('9002'), OF.soltarTramoConCandado('9003')]);
    ok(otros.length === 2 && dentro.max === 2, `tramos distintos no se esperan entre sí (a la vez: ${dentro.max})`);
    const libre = async () => { const c = await pool.connect(); try { return (await c.query(`select pg_try_advisory_lock(hashtextextended('soltar-tramo:9001', 0)) as ok`)).rows[0].ok; } finally { await c.query(`select pg_advisory_unlock_all()`); c.release(); } };
    ok(await libre(), 'al terminar, el candado queda libre (se soltó en la misma conexión que lo tomó)');
    // Otra conexión lo tiene: espera su turno y, cuando lo suelta, entra.
    const H = await pool.connect();
    await H.query(`select pg_advisory_lock(hashtextextended('soltar-tramo:9004', 0))`);
    dentro.llamadas.length = 0;
    const espera = OF.soltarTramoConCandado('9004');
    await dormir(1200);
    ok(dentro.llamadas.length === 0, 'con el candado en otra conexión, no suelta: espera');
    await H.query(`select pg_advisory_unlock(hashtextextended('soltar-tramo:9004', 0))`);
    const re = await espera;
    ok(dentro.llamadas.join() === '9004' && re.soltados === 1, 'cuando el otro lo suelta, entra y suelta (una vez)');
    // Y si lo tiene más de lo que se espera: no se pisa.
    await H.query(`select pg_advisory_lock(hashtextextended('soltar-tramo:9005', 0))`);
    dentro.llamadas.length = 0;
    const logs2 = []; const ce = console.error; console.error = (...a) => { logs2.push(a.join(' ')); };
    const t1 = Date.now(); let largo; try { largo = await OF.soltarTramoConCandado('9005'); } finally { console.error = ce; }
    const seg = (Date.now() - t1) / 1000;
    ok(dentro.llamadas.length === 0 && largo.soltados === 0 && largo.deja === false && seg >= 14 && seg < 30 && logs2.some((l) => /otro lo está soltando hace más de 15 s/.test(l)),
      `con el candado tomado más de 15 s: NO suelta (${seg.toFixed(0)} s), dice lo que queda y lo deja para la vuelta siguiente (${JSON.stringify(largo)})`);
    await H.query(`select pg_advisory_unlock_all()`); H.release();
    ok(await libre(), 'y sin quedar con el candado tomado');
    // Revisión de Opus (9w-12j4) · Lo que lanza adentro suelta el candado; una espera corta (la de una petición web) se respeta; y una conexión de la que no se sabe
    // si tiene el candado (su consulta falló, o el desbloqueo falló o dijo «no lo tenía») NUNCA vuelve al pool: se destruye (release con error).
    const RDlanza = { ...RDfalso, sinRepartidorDetalle: async (t) => { dentro.llamadas.push(String(t)); throw new Error('stripe caído'); } };
    const OFl = cargar('apps/web/lib/repartidor-ofertas.ts', { './repartidor-pase': require('../lib/pase-real.cjs')({ db: () => pool, tx: B.tx }), './db': { db: () => pool, tx: B.tx }, './admin': { auditar: async () => {} }, './reparto-comun': {}, './ruta': {}, './config': { valor: async () => 0 }, './ruta-servidor': {}, './avisos': { avisar: async () => true, avisarNegocio: async () => true }, './repartidor-dinero': RDlanza });
    dentro.llamadas.length = 0;
    const lanzo = await OFl.soltarTramoConCandado('9007').then(() => null, (e) => String(e.message));
    const libre7 = async () => { const c = await pool.connect(); try { return (await c.query(`select pg_try_advisory_lock(hashtextextended('soltar-tramo:9007', 0)) as ok`)).rows[0].ok; } finally { await c.query(`select pg_advisory_unlock_all()`); c.release(); } };
    ok(lanzo === 'stripe caído' && dentro.llamadas.join() === '9007' && await libre7(), `si soltar lanza, el error sigue hacia quien llama y el candado queda libre (${lanzo})`);
    const H2 = await pool.connect(); await H2.query(`select pg_advisory_lock(hashtextextended('soltar-tramo:9008', 0))`);
    const logs3 = []; console.error = (...a) => { logs3.push(a.join(' ')); };
    const t2 = Date.now(); let corto; try { corto = await OF.soltarTramoConCandado('9008', { esperaMs: OF.SOLTAR_ESPERA_WEB_MS }); } finally { console.error = ce; }
    const seg2 = (Date.now() - t2) / 1000;
    ok(OF.SOLTAR_ESPERA_WEB_MS <= 5000 && corto.soltados === 0 && seg2 >= OF.SOLTAR_ESPERA_WEB_MS / 1000 - 0.5 && seg2 < OF.SOLTAR_ESPERA_WEB_MS / 1000 + 3, `la espera de una petición web es corta (${seg2.toFixed(1)} s de ${OF.SOLTAR_ESPERA_WEB_MS / 1000} s), no los 15 s del barrido`);
    const t3 = Date.now(); console.error = () => {}; try { await OF.soltarTramoConCandado('9008', { esperaMs: 10 * 60_000 }); } finally { console.error = ce; }
    ok((Date.now() - t3) / 1000 < 20, 'una espera pedida más larga se acota a SOLTAR_ESPERA_MS (nunca minutos)');
    await H2.query(`select pg_advisory_unlock_all()`); H2.release();
    const conFalsa = (modo, rel, sqls) => ({ db: () => ({ connect: async () => ({
      query: async (q) => { sqls.push(q); if (/pg_try_advisory_lock/.test(q)) { if (modo === 'try') throw new Error('conexión cortada'); return { rows: [{ ok: true }] }; }
        if (/pg_advisory_unlock/.test(q)) { if (modo === 'unlock') throw new Error('se cayó al soltar'); return { rows: [{ ok: modo !== 'noLoTenia' }] }; }
        return { rows: [{ n: 0 }] }; },
      release: (e) => rel.push(e) }), query: async () => { throw new Error('nada por el pool'); } }), tx: B.tx });
    const conModo = async (modo, rd = RDfalso) => {
      const rel = [], sqls = [];
      const OFm = cargar('apps/web/lib/repartidor-ofertas.ts', { './repartidor-pase': require('../lib/pase-real.cjs')(conFalsa(modo, rel, sqls)), './db': conFalsa(modo, rel, sqls), './admin': { auditar: async () => {} }, './reparto-comun': {}, './ruta': {}, './config': { valor: async () => 0 }, './ruta-servidor': {}, './avisos': { avisar: async () => true, avisarNegocio: async () => true }, './repartidor-dinero': rd });
      const r = await OFm.soltarTramoConCandado('9010').then((x) => ({ x }), (e) => ({ e: String(e.message) }));
      return { r, rel, sqls };
    };
    dentro.n = 0; dentro.llamadas.length = 0;
    const mTry = await conModo('try');
    ok(mTry.r.e === 'conexión cortada' && dentro.llamadas.length === 0 && mTry.rel.length === 1 && !!mTry.rel[0] && !mTry.sqls.some((q) => /unlock/.test(q)), 'la consulta del candado falla: no suelta nada y la conexión se DESTRUYE (pudo quedar con el candado), no vuelve al pool');
    const mUn = await conModo('unlock');
    ok(mUn.r.x?.soltados === 1 && mUn.rel.length === 1 && !!mUn.rel[0], 'el desbloqueo falla: la conexión se destruye (así se suelta el candado)');
    const mNo = await conModo('noLoTenia');
    ok(mNo.r.x?.soltados === 1 && mNo.rel.length === 1 && !!mNo.rel[0], 'el desbloqueo dice «no lo tenía»: también se destruye (algo no cuadra con esa conexión)');
    const mBien = await conModo('bien');
    ok(mBien.r.x?.soltados === 1 && mBien.rel.length === 1 && !mBien.rel[0] && mBien.sqls.filter((q) => /pg_advisory_unlock/.test(q)).length === 1, 'control: todo bien, se desbloquea una vez y la conexión vuelve sana al pool');
    const mLanza = await conModo('bien', RDlanza);
    ok(mLanza.r.e === 'stripe caído' && mLanza.rel.length === 1 && !mLanza.rel[0] && mLanza.sqls.filter((q) => /pg_advisory_unlock/.test(q)).length === 1, 'soltar lanza: igual se desbloquea por la misma conexión y vuelve sana');

    console.log('\n5. Pagos y costos: el costo es el de la página, no el de la tabla');
    const ix = (await suelta(`select indexname, indexdef from pg_indexes where tablename = 'driver_payouts' and indexname in ('driver_payouts_corrida_semana', 'driver_payouts_instante_dia') order by 1`)).rows;
    ok(ix.length === 2 && /\(week DESC\) WHERE \(kind = 'weekly'/.test(ix[0].indexdef) && /America\/New_York/.test(ix[1].indexdef) && /WHERE \(kind = 'instant'/.test(ix[1].indexdef), 'los dos índices parciales existen: la semana de la corrida y el día de «Cobrar ahora» en la hora de las ciudades');
    const Q = [];
    const Bq = { db: () => ({ query: (q, p) => { Q.push([q, p]); return B.db().query(q, p); }, connect: B.db().connect }), tx: B.tx };
    const LIB = cargarApp('apps/web/lib/admin-reparto-9w.ts', { ...stubs, 'apps/web/lib/db.ts': Bq });
    await LIB.corridasYCobros(S, {}); await LIB.corridasYCobros(S, { semana: '2098-W05', dia: '2026-12-01' });
    const pagos = Q.filter(([q]) => /from driver_payouts p where p\.kind = '(weekly|instant)'/.test(q));
    ok(pagos.length === 4 && pagos.every(([q]) => !/400 days/.test(q)), 'cuatro consultas (corridas y cobros, la primera página y con cursor), ninguna con la ventana de 400 días');
    // 9w-12r2 · El plan se mira sobre una tabla DEL TAMAÑO DE LA VIDA REAL y con estadísticas al día. Con la tabla vacía o con unas decenas de filas (lo que dejan las
    // demás pruebas en una base) el planificador escoge por costo el índice parcial más barato de recorrer entero —driver_payouts_instante_ciudad_dia o
    // driver_payouts_corrida_ciudad_semana (0303), que cubren las mismas filas—, y la comprobación caía según lo que hubiera en la base. Se siembran 30000 cobros
    // de «Cobrar ahora» (cinco ciudades, ~700 días) y 3000 semanas de corrida (con los disparadores apagados, solo para el plan), se corre ANALYZE y se mira el plan de
    // la consulta REAL; al final se quitan. La comprobación es la misma: lee SU índice y no recorre la tabla.
    const MARCA = 'acct_zzplan12r2';
    await atrasar(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, fee_cents, stripe_account_id, idempotency_key, status, created_at)
      select $1::uuid, (array['rdg','alw','wbr','scr','hzl'])[1 + g % 5], 'instant', null, 1000, 50, $2, 'zz-plan-inst-' || g, 'paid', now() - (g % 700 || ' days')::interval - (g || ' seconds')::interval from generate_series(1, 30000) g`, [admin, MARCA]);
    await atrasar(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, stripe_account_id, idempotency_key, status, created_at)
      select $1::uuid, (array['rdg','alw','wbr','scr','hzl'])[1 + (g % 5)], 'weekly', w, 1000, $2, 'weekly:' || $1::text || ':' || w, 'paid', now()
        from (select g, to_char(date '2000-01-03' + g * 7, 'IYYY"-W"IW') as w from generate_series(0, 2999) g) q(g, w)`, [admin, MARCA]);
    await suelta(`analyze driver_payouts`);
    ok(Number((await v1(`select count(*)::int as n from driver_payouts where kind = 'instant'`)).n) >= 30000 && Number((await v1(`select count(*)::int as n from driver_payouts where kind = 'weekly'`)).n) >= 3000, 'la tabla tiene el tamaño de la vida real (30000 cobros y 3000 semanas) y sus estadísticas al día');
    try {
      await suelta(`set enable_seqscan = off`);
      for (const [q, p] of pagos) {
        const plan = JSON.stringify((await suelta(`explain (format json) ${q}`, p)).rows[0]['QUERY PLAN']);
        const cual = /'weekly'/.test(q) ? 'driver_payouts_corrida_semana' : 'driver_payouts_instante_dia';
        ok(plan.includes(cual) && !/Seq Scan[^}]*driver_payouts/.test(plan), `${/'weekly'/.test(q) ? 'corridas' : 'cobros'}${p[1] ? ' con cursor' : ''}: lee ${cual}, sin recorrer la tabla${plan.includes(cual) ? '' : ` (el plan leyó: ${[...new Set(plan.match(/driver_payouts_[a-z_]+/g) ?? [])].join(', ')})`}`);
      }
    } finally {
      await suelta(`reset enable_seqscan`);
      await atrasar(`delete from driver_payouts where stripe_account_id = $1`, [MARCA]);
      await suelta(`analyze driver_payouts`);
    }
    ok(Number((await v1(`select count(*)::int as n from driver_payouts where stripe_account_id = $1`, [MARCA])).n) === 0, 'lo sembrado solo para el plan se quita al terminar');
  } finally { if (pool) await pool.end().catch(() => null); await X.cerrar(); }
}

async function parteB() {
  console.log('\nB. Las pantallas servidas (390 y 1440, a doble resolución)');
  const { chromium } = require('playwright');
  const { execSync } = require('child_process');
  const OUT = process.env.REP9W12J4_CAPTURAS ? `${process.env.REP9W12J4_CAPTURAS.replace(/\/$/, '')}/` : ENT.OUT;
  require('fs').mkdirSync(OUT, { recursive: true });
  const X = await ENV.prepararGuardado();
  let br = null;
  try {
    const { suelta, v1, E, D, nuevo, tramos, abrir, asignar, pide, indep, uIndep, uFijo, uOtroRep, P, lugar, recorrer, publicar } = X;
    const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
    const mandao = async () => { const x = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') }); const [l] = await tramos(x.id); return { ...x, leg: l.id }; };
    // Fito desconectado; Inés con sus 33 viajes entregados (Omar queda en línea: lleva el viaje de la computadora).
    await D.conectar(uFijo, false);
    const t0 = Date.now();
    for (let i = 0; i < N_VIAJES; i++) { const m = await mandao(); const c = await abrir(m.id, m.leg); if (!c.ok) throw new Error(c.msg.es); await recorrer(m.leg, indep, uIndep, 'door'); }
    console.log(`  (${N_VIAJES} viajes entregados de Inés en ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    await publicar();
    const numeros = sql(`select o.number from delivery_legs l join operations o on o.id = l.operation_id join delivery_drivers d on d.id = l.driver_id where d.user_id = '${uIndep}' and l.status = 'delivered'`).split('\n').filter(Boolean);
    ok(numeros.length === N_VIAJES && new Set(numeros).size === N_VIAJES, `${N_VIAJES} viajes entregados en la base`);

    const api = (pg, u, bd) => pg.evaluate(async ([u, bd]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(bd ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, bd]);
    const espera = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f().catch(() => false)) return true; await dormir(250); } return false; };
    br = await chromium.launch();
    for (const [nom, corto, o] of [['teléfono', 'tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US', geolocation: { latitude: P.sur.lat, longitude: P.sur.lng }, permissions: ['geolocation'] }],
      ['computadora', 'esc', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'es-US', geolocation: { latitude: P.sur.lat, longitude: P.sur.lng }, permissions: ['geolocation'] }]]) {
      console.log(`\n  ${nom}`);
      let ctx = await br.newContext(o), pg = await ctx.newPage();
      const entrar = async (u) => {
        const telefono = sql(`select right(phone, 10) from users where id = '${u}'`);
        sql(`delete from otp_codes`);
        await pg.goto(ENT.B + '/entrar');
        const ac = await api(pg, '/api/cuenta/codigo', { telefono });
        await api(pg, '/api/cuenta/verificar', { telefono, codigo: ac.codigoPrueba });
      };
      await entrar(uIndep);
      const txt = async () => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
      const sinScroll = async () => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      const cuantos = async () => { const t = await txt(); return numeros.filter((n) => t.includes(n)).length; };
      const shot = async (nombre) => { await dormir(400); await pg.screenshot({ path: `${OUT}${nombre}-${corto}.png`, fullPage: true }); };

      // ── «VIAJES · N» → «Ver todos» → «Ver más» ──
      await pg.goto(ENT.B + '/repartidor?t=ganancias');
      ok(await espera(async () => new RegExp(`VIAJES · ${N_VIAJES}\\b`).test(await txt())), `Ganancias: «VIAJES · ${N_VIAJES}» (el total, no los 10 que caben)`);
      ok(await cuantos() === 10 && /Ver todos/.test(await txt()) && await sinScroll(), 'con solo 10 a la vista y «Ver todos»; sin scroll horizontal');
      await shot('ganancias-viajes');
      await (await hidratado(pg.getByText('Ver todos', { exact: true }).first())).click();
      ok(await espera(async () => /c=viajes/.test(pg.url()) && (await cuantos()) === 30), 'tocar «Ver todos»: la lista de Viajes con 30 (la primera página)');
      ok(/Ver más/.test(await txt()) && await sinScroll(), 'y «Ver más»; sin scroll horizontal');
      await shot('viajes-pagina1');
      await (await hidratado(pg.getByRole('button', { name: 'Ver más' }).first())).click();
      ok(await espera(async () => (await cuantos()) === N_VIAJES), `tocar «Ver más»: los ${N_VIAJES}, cada número una vez`);
      const t2 = await txt();
      ok(!/Ver más/.test(t2) && numeros.every((n) => t2.split(n).length === 2) && await sinScroll(), 'ya no hay más: ningún viaje repetido ni perdido; sin scroll horizontal');
      await shot('viajes-completo');
      ok(!/\+1\s?\d{3}|\b570555\d{4}\b/.test(t2), 'sin teléfonos en la lista');

      // ── Un «Llegué» guardado sin señal y enviado ya lejos del lugar ──
      // Un viaje a la vez por repartidor: en el teléfono lo lleva Inés; en la computadora, Omar (otra persona, otro viaje; nada que cancelar entre una y otra).
      const yo = corto === 'tel' ? { drv: indep, u: uIndep } : { drv: X.otroRep, u: uOtroRep };
      if (corto !== 'tel') { await ctx.close(); ctx = await br.newContext(o); pg = await ctx.newPage(); await entrar(yo.u); }
      const a = await mandao(); await abrir(a.id, a.leg); const asig = await asignar(a.leg, yo.drv); if (!asig.ok) throw new Error(`asignar: ${asig.msg.es}`); await publicar();
      const lugarDe = (cual) => sql(`select st_y(${cual}::geometry) || ',' || st_x(${cual}::geometry) from delivery_legs where id = ${a.leg}`).split(',').map(Number);
      const alLugar = async () => { const [la, ln] = lugarDe('pickup'); await ctx.setGeolocation({ latitude: la, longitude: ln }); };
      const lejos = async () => { const [la, ln] = lugarDe('pickup'); await ctx.setGeolocation({ latitude: la - 0.03, longitude: ln }); };   // ~3 km al sur
      const leg = () => sql(`select status from delivery_legs where id = ${a.leg}`);
      await pg.goto(ENT.B + '/repartidor');
      ok(await espera(async () => /Llegué al lugar/.test(await txt())), `${corto === 'tel' ? 'Inés' : 'Omar'} tiene un viaje aceptado: «Llegué al lugar»`);
      await alLugar();
      await ctx.setOffline(true);
      await (await hidratado(pg.getByRole('button', { name: 'Llegué al lugar', exact: true }).first())).click();
      ok(await espera(async () => /Sin señal: se guardó y se envía solo/.test(await txt())) && await leg() === 'accepted', 'sin señal: «Llegué» se guarda en el teléfono (la base todavía no lo sabe)');
      await lejos();   // se fue del lugar antes de que volviera la señal
      await ctx.setOffline(false);
      ok(await espera(async () => /Estás lejos del lugar\. Acércate a menos de \d+ m/.test(await txt()), 40000), 'vuelve la señal con el teléfono ya lejos: el «no» llega en palabras («Estás lejos del lugar…»)');
      ok(/Reintentar «Llegué» desde aquí/.test(await txt()) && await leg() === 'accepted' && await sinScroll(), 'y ofrece «Reintentar «Llegué» desde aquí»; el viaje sigue «aceptado»; sin scroll horizontal');
      await shot('llegue-rechazado');
      // En inglés, una captura (el mismo viaje, el mismo aviso).
      if (corto === 'tel') {
        await ctx.addCookies([{ name: 'tl_lang', value: 'en', url: ENT.B }]);
        await pg.reload();
        const ing = await espera(async () => /Retry «I'm here» from here/.test(await txt()), 25000);
        await shot('llegue-rechazado-en');
        ok(ing && /too far from the place/i.test(await txt()), 'en inglés: «You\'re too far from the place…» y «Retry «I\'m here» from here» (captura)');
        await ctx.addCookies([{ name: 'tl_lang', value: 'es', url: ENT.B }]);
        await pg.reload();
      }
      // No se reenvía solo (seguiría lejos…) aunque ya esté en el lugar: pasa más de la vuelta de 15 s de la cola y la base sigue «aceptado».
      await alLugar();
      await dormir(17000);   // ESPERA-FIJA: la cola reintenta cada 15 s; se deja pasar una vuelta entera para comprobar que NO reenvía sola lo rechazado
      ok(await leg() === 'accepted', 'aunque ya esté en el lugar, la cola no lo reenvía sola (17 s después, la base sigue «aceptado»)');
      await pg.reload();
      ok(await espera(async () => /Reintentar «Llegué» desde aquí/.test(await txt()), 25000) && /Estás lejos del lugar/.test(await txt()), 'al recargar, el aviso sigue (se guardó en el teléfono con el motivo)');
      await (await hidratado(pg.getByRole('button', { name: 'Reintentar «Llegué» desde aquí' }).first())).click();
      ok(await espera(async () => (await leg()) === 'at_pickup', 25000), 'estando en el lugar, «Reintentar» lo marca: la base queda «en la recogida»');
      ok(await espera(async () => !/Reintentar «Llegué» desde aquí/.test(await txt())), 'y el aviso desaparece (ya no queda nada guardado)');
      await shot('llegue-reintentado');
      await ctx.close();
    }
  } finally { if (br) await br.close(); await X.cerrar(); }
}

(async () => {
  if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
  const t0 = Date.now();
  try { await parteA(); if (!process.env.REP9W12J4_SIN_PANTALLAS) await parteB(); }
  catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e?.stack ?? e}`); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
