// 6 dic (9w-12l2) · Super Admin del reparto, el triángulo de lo que faltaba (auditoría 9w-12, A-1, A-2, A-3, C-1). Dos partes:
//   A. LA LIBRERÍA REAL en UNA transacción que se deshace (admin-reparto-9w.ts, cada-semana-admin.ts, repartidor-admin.ts y las acciones de acciones-reparto-vivo.ts y
//      acciones-reparto.ts): la lista de «Cada semana» (ciudad, estado, cursor, permiso), pausar y terminar (permiso, motivo, ciudad, su persona, ya terminado, auditoría),
//      la calificación del Mandao en el detalle y en el 360° (estrellas y promedio; la nota escrita nunca), los mensajes del viaje en el detalle (sin teléfonos) y
//      «Quitar y reasignar» de un tramo de otra ciudad (la misma respuesta que uno sin repartidor: no deja saber que existe).
//   B. LAS PANTALLAS SERVIDAS, a 390 y a 1440, con datos guardados de verdad: la lista «Cada semana» con Pausar y Terminar (motivo, la base cambia), el detalle del Mandao
//      con su calificación, sus mensajes y su «Cada semana», y el 360° con la calificación.
// Uso: PRUEBAS_URL=… DATABASE_URL=… node pruebas/e2e/adm9w12l2.cjs  (con correr.mjs --servir). Capturas en $ADM9W12L2_CAPTURAS (por defecto, la salida de las pruebas).
const ENT = require('../lib/entorno.cjs');
const ENV = require('../lib/envios-prueba.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { hidratado } = require('../lib/hidratado.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind ?? null, a.targetId ?? null, a.city ?? null, JSON.stringify(a.before ?? null), JSON.stringify(a.after ?? null), a.reason ?? null]);

function montar(X, SES) {
  const { B, E, D, RD } = X;
  const stubs = { 'next/cache': { revalidatePath() {} }, 'apps/web/lib/db.ts': B, 'apps/web/lib/admin.ts': { auditar, staff: async () => SES.staff }, 'apps/web/lib/idioma.ts': { idioma: async () => SES.lang ?? 'es' },
    'apps/web/lib/reparto-envios.ts': E, 'apps/web/lib/repartidor-ofertas.ts': D, 'apps/web/lib/repartidor-dinero.ts': { ...RD, costoConnect: async () => ({ cuentas: 0, pagos: 0, instante: 0, costo: 0, tope: 0 }) },
    'apps/web/lib/llamada.ts': { llamadasDeTramos: async () => new Map(), costoLlamadas: async () => ({ llamadas: 0, costo: 0, tope: 0, numero: 100 }) } };
  return { VIVO: cargarApp('apps/web/app/admin/acciones-reparto-vivo.ts', stubs), ACC: cargarApp('apps/web/app/admin/acciones-reparto.ts', stubs), LIB: cargarApp('apps/web/lib/admin-reparto-9w.ts', stubs),
    RA: cargarApp('apps/web/lib/repartidor-admin.ts', { ...stubs, 'apps/web/lib/repartidor-dinero.ts': { ...RD } }) };
}

// Lo que se siembra igual en las dos partes: un Mandao aceptado y en la puerta con dos mensajes del viaje, su «Cada semana» y una calificación de 2 estrellas con nota.
async function sembrar(X) {
  const { atrasar, v1, nuevo, tramos, abrir, asignar, pide, indep, uIndep, P, lugar } = X;
  const x = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
  if (!x.ok) throw new Error(`mandao: ${x.msg.es}`);
  const [l1] = await tramos(x.id);
  await abrir(x.id, l1.id); await asignar(l1.id, indep);
  await X.enElLugar(uIndep, l1.id, 'pickup');
  await X.E.moverTramo({ userId: uIndep, papel: 'driver' }, l1.id, 'at_pickup');
  await X.intento(uIndep, l1.id, 'afuera'); await X.intento(uIndep, l1.id, 'puerta');
  const rec = (await atrasar(`insert into mandao_recurrences (city_id, user_id, source_operation_id, weekday, window_start, window_end, status, next_on)
    values ('hzl', $1::uuid, $2::bigint, 2, '10:00', '11:00', 'active', current_date + 3) returning id::text`, [pide, x.id])).rows[0].id;
  const drv = (await v1(`select user_id::text as u from delivery_drivers where id = $1::bigint`, [(await v1(`select driver_id::text as d from delivery_legs where id = $1::bigint`, [l1.id])).d])).u;
  await atrasar(`insert into mandao_orders (operation_id, city_id, user_id, pm, seen_cents, stars, note, rated_leg_id, rated_driver, rated_at)
    values ($1::bigint, 'hzl', $2::uuid, 'pm_sim_visa_0001_12l2', 0, 2, 'Llegó tarde y no avisó, mi dirección es Calle Falsa 123', $3::bigint, $4::uuid, now())`, [x.id, pide, l1.id, drv]);
  return { x, l1, rec, drv };
}

async function parteA() {
  console.log('A. La librería real');
  const X = await ENV.preparar();
  try {
    const { B, suelta, v1, atrasar, admin, pide, uIndep, otroUsuario } = X;
    const SES = { staff: null };
    const { VIVO, ACC, LIB, RA } = montar(X, SES);
    const S = { id: admin, role: 'admin', cities: [], ciudadesRol: [], puede: () => true };
    const SOLO_VER = { ...S, puede: (a, b) => a === 'tx' && b === 'ver' };
    const como = (s) => { SES.staff = s; };
    const nota = async (accion, id) => (await suelta(`select reason, before, after from audit_entries where action = $1 and target_id = $2 order by audit_entries.id desc limit 1`, [accion, id])).rows[0] ?? null;
    const { x, l1, rec, drv } = await sembrar(X);

    console.log('\n1. La lista de «Cada semana»');
    const l = await LIB.listaCadaSemana(S, null, null);
    const f = l.filas.find((r) => r.id === rec);
    ok(!!f && f.estado === 'active' && f.dia === 2 && f.desde === '10:00' && f.hasta === '11:00' && f.numero === x.numero && f.ciudad === 'hzl' && f.suya === false, 'la lista trae el «Cada semana» (martes 10:00 a 11:00, activo, con el Mandao plantilla)');
    ok(!/\+?1?\d{10}|\b570\d{7}\b/.test(JSON.stringify(l)) && !/calle|street/i.test(JSON.stringify(l)), 'la lista nunca lleva un teléfono ni una dirección; de quien lo pidió, solo nombre e inicial');
    ok((await LIB.listaCadaSemana({ ...S, cities: ['alw'] }, null, null)).filas.length === 0 && (await LIB.listaCadaSemana({ ...S, puede: () => false }, null, null)).filas.length === 0, 'de otra ciudad o sin «Transacciones › ver»: vacía');
    ok((await LIB.listaCadaSemana(S, 'paused', null)).filas.every((r) => r.estado === 'paused') && !(await LIB.listaCadaSemana(S, 'paused', null)).filas.some((r) => r.id === rec), 'el filtro por estado');
    ok((await LIB.listaCadaSemana({ ...S, id: pide }, null, null)).filas.find((r) => r.id === rec)?.suya === true, 'si el «Cada semana» es de la propia persona de quien mira, la lista lo dice (suya)');
    // El cursor: otros 26 «Cada semana» (para pasar de una página).
    for (let i = 0; i < 26; i++) {
      const y = await X.nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: X.lugar(X.P.sur, `${300 + i} S Church St`) });
      await atrasar(`insert into mandao_recurrences (city_id, user_id, source_operation_id, weekday, window_start, window_end, status, next_on) values ('hzl', $1::uuid, $2::bigint, 3, '09:00', '10:00', 'active', current_date + 4)`, [pide, y.id]);
    }
    const p1 = await LIB.listaCadaSemana(S, null, null), p2 = await LIB.listaCadaSemana(S, null, p1.mas);
    ok(p1.filas.length === 25 && !!p1.mas && p2.filas.length === 2 && p2.mas === null && !p2.filas.some((r) => p1.filas.some((q) => q.id === r.id)), 'con cursor: 25 y luego 2, sin repetir ni saltar (27 en total)');

    console.log('\n2. Pausar y terminar');
    const no = async (r, rx, que, est = 'active') => ok(!r.ok && rx.test(r.mensaje ?? '') && (await v1(`select status from mandao_recurrences where id = $1::bigint`, [rec])).status === est, `${que} («${r.ok ? 'lo hizo' : r.mensaje}»)`);
    como(SOLO_VER); await no(await VIVO.cadaSemanaCambiar(rec, 'paused', 'Quien lo pidió nos pidió pausarlo'), /no cambia/, 'con solo «ver» no se pausa');
    como(null); await no(await VIVO.cadaSemanaCambiar(rec, 'paused', 'Quien lo pidió nos pidió pausarlo'), /no cambia/, 'sin sesión no se pausa');
    como(S);
    await no(await VIVO.cadaSemanaCambiar(rec, 'paused', '  '), /por qué/, 'sin motivo no se pausa');
    await no(await VIVO.cadaSemanaCambiar(rec, 'paused', 'x'.repeat(201)), /por qué/, 'con un motivo de más de 200 letras tampoco');
    await no(await VIVO.cadaSemanaCambiar(rec, 'active', 'Quiero reanudarlo'), /no existe/, 'reanudar no es del equipo: la acción no existe');
    await no(await VIVO.cadaSemanaCambiar('9; drop', 'paused', 'Un motivo'), /ya no está/, 'un id raro');
    como({ ...S, cities: ['alw'], ciudadesRol: ['alw'] }); await no(await VIVO.cadaSemanaCambiar(rec, 'paused', 'Un motivo claro'), /ya no está/, 'un rol de otra ciudad no lo ve ni lo pausa');
    como({ ...S, id: pide }); await no(await VIVO.cadaSemanaCambiar(rec, 'paused', 'Un motivo claro'), /tuyo|otra persona/, 'el equipo no pausa el de su propia persona');
    como(S);
    const r1 = await VIVO.cadaSemanaCambiar(rec, 'paused', 'Quien lo pidió nos pidió pausarlo');
    const a1 = await nota('reparto.cadasemana.pausar', rec);
    ok(r1.ok && (await v1(`select status, ended_reason from mandao_recurrences where id = $1::bigint`, [rec])).status === 'paused' && a1?.reason === 'Quien lo pidió nos pidió pausarlo' && a1.before.estado === 'Activo' && a1.after.estado === 'Pausado', 'pausar: queda pausado, con su motivo y su antes/después en palabras en la auditoría');
    await no(await VIVO.cadaSemanaCambiar(rec, 'paused', 'Otra vez pausarlo'), /ya estaba/i, 'pausar uno ya pausado: no', 'paused');
    const r2 = await VIVO.cadaSemanaCambiar(rec, 'ended', 'Se usaba mal el servicio');
    const fila = await v1(`select status, ended_reason, ended_at is not null as fin from mandao_recurrences where id = $1::bigint`, [rec]);
    ok(r2.ok && fila.status === 'ended' && fila.fin && fila.ended_reason === 'Terminado por el equipo' && (await nota('reparto.cadasemana.terminar', rec))?.reason === 'Se usaba mal el servicio', 'terminar: queda terminado; en la fila un texto fijo y el motivo del equipo solo en la auditoría');
    await no(await VIVO.cadaSemanaCambiar(rec, 'ended', 'Otra vez terminarlo'), /ya terminó/, 'uno terminado no se pausa ni se termina otra vez', 'ended');
    ok((await LIB.listaCadaSemana(S, 'ended', null)).filas.find((r) => r.id === rec)?.motivo === 'Terminado por el equipo', 'la lista lo muestra terminado, con el texto fijo (nunca el motivo interno)');

    console.log('\n3. El detalle: «Cada semana», calificación y mensajes del viaje');
    const e = await LIB.envioDe(S, x.numero);
    ok(e.cadaSemana?.id === rec && e.cadaSemana.plantilla === true && e.cadaSemana.estado === 'ended' && e.puede.cadaSemana === false, 'el detalle trae su «Cada semana» (plantilla, terminado) y ya sin acciones');
    ok(e.calificacion?.estrellas === 2 && e.calificacion.conNota === true && e.calificacion.repartidor === 'Inés P' && !JSON.stringify(e).includes('Calle Falsa') && !JSON.stringify(e).includes('Llegó tarde'), 'la calificación: 2 estrellas, el repartidor por nombre e inicial, «con nota»; el texto de la nota nunca sale');
    const c = e.tramos[0].contactos;
    ok(c.length === 2 && c[0].frase === 'afuera' && c[1].frase === 'puerta' && c.every((q) => q.para === 'requester' && q.paso === 'at_pickup' && q.repartidor === 'Inés Prueba'), 'los dos mensajes del viaje: la frase, a quien lo pidió, en la recogida, quién lo mandó');
    ok(!/\+?1?\d{10}|\b570\d{7}\b|caller|hash/.test(JSON.stringify(e)), 'el detalle sigue sin un teléfono ni una huella');
    ok((await LIB.envioDe(SOLO_VER, x.numero)).puede.cadaSemana === false && (await LIB.envioDe({ ...S, id: pide }, x.numero)).suyo === true, 'con solo «ver», sin acciones; y es «suyo» para la propia persona');
    const eo = await LIB.envioDe(S, (await X.nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: X.lugar(X.P.sur, '9 S Church St') })).numero);
    ok(eo.calificacion === null && eo.cadaSemana === null && eo.tramos[0].contactos.length === 0, 'un Mandao sin nada de eso: sin calificación, sin «Cada semana» y sin mensajes');

    console.log('\n4. El 360° del repartidor: su calificación');
    const r360 = await RA.rep360(S, drv);
    ok(r360?.calif.n === 1 && r360.calif.promedio === 2 && r360.calif.ultimas[0].numero === x.numero && r360.calif.ultimas[0].estrellas === 2 && r360.calif.ultimas[0].conNota === true && !JSON.stringify(r360.calif).includes('Calle Falsa'), 'el 360° trae el promedio (2.0 de 1), la última con su número y «con nota»; la nota no sale');
    ok((await RA.rep360({ ...S, cities: ['alw'] }, drv)) === null, 'de otra ciudad, el 360° no se abre (y con él, su calificación)');

    console.log('\n5. «Quitar y reasignar» de un tramo de otra ciudad (C-1)');
    como({ ...S, cities: ['alw'], ciudadesRol: ['alw'] });
    const q1 = await ACC.tramoQuitar(l1.id, 'El repartidor no avanza hacia la recogida');
    como({ ...S, cities: ['alw'], ciudadesRol: ['alw'] });
    const q2 = await ACC.tramoQuitar('999999999', 'El repartidor no avanza hacia la recogida');
    ok(!q1.ok && !q2.ok && q1.mensaje === q2.mensaje && (await v1(`select status from delivery_legs where id = $1::bigint`, [l1.id])).status === 'at_pickup', 'el tramo de otra ciudad contesta lo mismo que uno que no existe, y no se mueve');
    void uIndep; void otroUsuario; void B;
  } finally { await X.cerrar(); }
}

async function parteB() {
  console.log('\nB. Las pantallas servidas (390 y 1440, a doble resolución)');
  const { chromium } = require('playwright');
  const { execSync } = require('child_process');
  const OUT = process.env.ADM9W12L2_CAPTURAS ? `${process.env.ADM9W12L2_CAPTURAS.replace(/\/$/, '')}/` : ENT.OUT;
  require('fs').mkdirSync(OUT, { recursive: true });
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) process.env.AUTH_SECRET = `prueba-9w12l2-${require('crypto').randomBytes(24).toString('hex')}`;
  const X = await ENV.prepararGuardado();
  let br = null;
  try {
    const { x, rec, drv } = await sembrar(X);
    await X.publicar();
    const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
    const api = (pg, u, b) => pg.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    const espera = async (f, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f().catch(() => false)) return true; await dormir(250); } return false; };
    br = await chromium.launch();
    for (const [nom, corto, o] of [['teléfono', 'tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }], ['computadora', 'esc', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'es-US' }]]) {
      console.log(`\n  ${nom}`);
      const ctx = await br.newContext(o), pg = await ctx.newPage();
      sql(`delete from otp_codes`);
      await pg.goto(ENT.B + '/entrar');
      const ac = await api(pg, '/api/cuenta/codigo', { telefono: '5705550199' });
      await api(pg, '/api/cuenta/verificar', { telefono: '5705550199', codigo: ac.codigoPrueba });
      const txt = async () => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
      const ver = async (ruta, cond, nombre) => { await pg.goto(ENT.B + ruta); const r = await espera(async () => cond(await txt())); await pg.screenshot({ path: `${OUT}${nombre}-${corto}.png`, fullPage: true }); return r; };
      const sinScroll = async () => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      const sinTelefonos = async () => !/\+1\s?\d{3}|\b570555\d{4}\b|\(\d{3}\)\s?\d{3}-\d{4}/.test(await txt());
      sql(`update mandao_recurrences set status = 'active', ended_reason = null where id = ${rec} and status = 'paused'`);

      // ── La lista «Cada semana» ──
      ok(await ver('/admin/transacciones/cada-semana', (t) => /Mandaos «Cada semana»/.test(t) && /martes/.test(t) && /ACTIVO/.test(t), 'cada-semana'), 'la lista «Cada semana»: el martes 10:00–11:00, ACTIVO, con su plantilla');
      const t0 = await txt();
      ok(/Pausar/.test(t0) && /Terminar/.test(t0) && /Todos/.test(t0) && /Pausados/.test(t0) && await sinScroll() && await sinTelefonos() && !/Calle Falsa|Llegó tarde/.test(t0), 'con Pausar y Terminar, los filtros, sin scroll horizontal ni teléfonos ni la nota');
      if (corto === 'esc') {
        await (await hidratado(pg.getByRole('button', { name: 'Pausar' }).first())).click();
        ok(await espera(async () => /Quien lo pidió nos pidió pausarlo/.test(await txt())), 'esperaba ver «Quien lo pidió nos pidió pausarlo»');
        await pg.screenshot({ path: `${OUT}cada-semana-motivo-${corto}.png`, fullPage: true });
        const bt = pg.getByRole('button', { name: /^Pausar$/ }).last();
        ok(await bt.isDisabled(), 'pausar: sin motivo, el botón está apagado');
        await pg.getByRole('button', { name: 'Quien lo pidió nos pidió pausarlo' }).click();
        await bt.click();
        ok(await espera(async () => sql(`select status from mandao_recurrences where id = ${rec}`) === 'paused', 25000), 'pausar con motivo: queda pausado en la base');
        ok(sql(`select count(*) from audit_entries where action = 'reparto.cadasemana.pausar' and target_id = '${rec}' and reason = 'Quien lo pidió nos pidió pausarlo'`) === '1', 'y en la auditoría con su motivo');
        ok(await espera(async () => /PAUSADO/.test(await txt())), 'la lista lo muestra PAUSADO');
        await pg.screenshot({ path: `${OUT}cada-semana-pausado-${corto}.png`, fullPage: true });
        sql(`update mandao_recurrences set status = 'active' where id = ${rec}`);
      }

      // ── El detalle del Mandao ──
      const num = x.numero.replace(/^#/, '');
      ok(await ver(`/admin/transacciones/envio/${num}`, (t) => /CALIFICACIÓN DEL MANDAO/.test(t) && /MENSAJES DEL VIAJE/.test(t) && /CADA SEMANA/.test(t), 'envio-detalle'), 'el detalle trae «Calificación del Mandao», «Mensajes del viaje» y «Cada semana»');
      const td = await txt();
      ok(/2 de 5/.test(td) && /BAJA/.test(td) && /con comentario/.test(td) && /Llegué, estoy afuera/.test(td) && /Estoy en la puerta/.test(td) && /a quien lo pidió/.test(td) && /Cada martes · 10:00 a 11:00/.test(td), '2 de 5 (BAJA, con comentario), las dos frases del viaje y «Cada martes · 10:00 a 11:00»');
      ok(!/Calle Falsa|Llegó tarde/.test(td) && await sinScroll() && await sinTelefonos(), 'la nota escrita no sale; sin scroll horizontal ni teléfonos');

      // ── El 360° ──
      ok(await ver(`/admin/repartidores/${drv}`, (t) => /CALIFICACIÓN DE MANDAOS · 2\.0 DE 5 · 1/.test(t), 'repartidor-calificacion'), 'el 360°: «Calificación de Mandaos · 2.0 de 5 · 1»');
      ok(/2 de 5/.test(await txt()) && !/Calle Falsa|Llegó tarde/.test(await txt()) && await sinScroll(), 'con la última (2 de 5) y sin la nota; sin scroll horizontal');
      await ctx.close();
    }
  } finally { if (br) await br.close(); await X.cerrar(); }
}

(async () => {
  if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
  const t0 = Date.now();
  try { await parteA(); if (!process.env.ADM9W12L2_SIN_PANTALLAS) await parteB(); }
  catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e?.stack ?? e}`); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
