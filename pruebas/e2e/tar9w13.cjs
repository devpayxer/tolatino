// 10 dic (W4) · Super Admin del reparto y las tarifas, lo que quedó a medias: de punta a punta con los archivos REALES. Dos partes:
//   A. LA LIBRERÍA Y LA ACCIÓN contra la base de pruebas, en UNA transacción que se deshace al final:
//      1. «a partir de» y la fecha de inicio se miden con el reloj de la BASE: con Node una hora atrasado una fecha pasada se rechaza, y con Node dos días adelantado
//         una fecha buena entra; a más de 90 días no (LAUNCH «a partir de con el reloj de Node»).
//      2. La fecha que se escribe («AAAA-MM-DD HH:MM», hora de la ciudad) la convierte la base con la zona de la ciudad (invierno y verano); lo que no es fecha, nada.
//      3. Apagar el mal tiempo se puede siempre (también con la ciudad cerrada); prenderlo, no.
//      4. La acción tarifaGuardar con las ventanas de hora pico (una que cruza la medianoche se guarda partida y se lee unida) y las zonas editadas (varias, con su
//         contorno) y con la fecha programada; sin motivo, sin permiso o con un contorno malo, nada; todo con su auditoría.
//   B. LA PANTALLA SERVIDA, a 1280x800 y a 390x844: los editores de ventanas y de zonas, «Programarla», «Retirar la verificación» (en el 360° y en la lista de
//      Confianza), el mal tiempo apagable con la ciudad cerrada. Con capturas.
// Uso: PRUEBAS_URL=… PRUEBAS_DB_CONT=… DATABASE_URL=… node pruebas/e2e/tar9w13.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), http = require('http'), fs = require('fs'), { execSync } = require('child_process');
const { cargarApp, cargar } = require('../lib/ts-servidor.cjs');
const RAIZ = path.resolve(__dirname, '..', '..');
const { Client } = require(path.join(RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const CAP = process.env.W4_CAPTURAS || ENT.OUT;

const RT = 6371008.8, rad = (g) => (g * Math.PI) / 180;
const metros = (a, b) => { const dLat = rad(b[1] - a[1]), dLng = rad(b[0] - a[0]); const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2; return 2 * RT * Math.asin(Math.sqrt(h)); };
const osrm = http.createServer((req, res) => {
  const m = /^\/route\/v1\/driving\/([^?]+)\?/.exec(req.url || '');
  if (!m) { res.writeHead(503); return res.end(); }
  const pts = m[1].split(';').map((p) => p.split(',').map(Number));
  const legs = pts.slice(1).map((p, i) => { const d = metros(pts[i], p); return { distance: d, duration: d / 11 }; });
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ code: 'Ok', routes: [{ distance: legs.reduce((a, l) => a + l.distance, 0), legs }] }));
});

async function parteA() {
  console.log('A. La librería y la acción reales contra la base (una transacción que se deshace)');
  await new Promise((r) => osrm.listen(0, '127.0.0.1', r));
  process.env.OSRM_URL = `http://127.0.0.1:${osrm.address().port}`;
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  await C.query('begin');
  let sp = 0;
  const suelta = async (...a) => { const n = `q${++sp}`; await C.query(`savepoint ${n}`); try { const r = await C.query(...a); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const base = { db: () => ({ query: suelta }), tx: async (f) => { const n = `s${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(C); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } } };
  const auditados = [];
  const uid = (await C.query(`select id from users order by created_at, id limit 1`)).rows[0].id;
  const SES = { staff: { id: uid, puede: () => true, cities: [] }, lang: 'es' };
  const stubs = {
    'next/cache': { revalidatePath() {} }, 'apps/web/lib/db.ts': base, 'apps/web/lib/admin.ts': { auditar: async (_c, a) => { auditados.push(a); }, staff: async () => SES.staff },
    'apps/web/lib/idioma.ts': { idioma: async () => SES.lang },
  };
  const ACC = cargarApp('apps/web/app/admin/acciones-tarifas.ts', stubs);
  const T = cargarApp('apps/web/lib/reparto-tarifas.ts', stubs);
  const real = Date.now;
  try {
    const V0 = await T.tarifaParaEditar(SES.staff, 'hzl');
    ok(V0 && V0.puedeCambiar && V0.puedeApagarMalTiempo && V0.zonas.length === 1 && Array.isArray(V0.zonas[0].poligono) && V0.zonas[0].poligono.length >= 3, 'la pantalla lee la zona con su contorno (puntos, sin repetir el que cierra) y que se puede apagar el mal tiempo');
    for (let i = 0; i < 4; i++) { const xp = await T.tarifaParaEditar(SES.staff, 'hzl'); if (!xp.programada) break; await T.anularTarifa(SES.staff, 'hzl', xp.programada.id, 'Limpiar las programadas de prueba'); }

    console.log('\n1. La fecha de inicio con el reloj de la base');
    let X = await T.tarifaParaEditar(SES.staff, 'hzl');
    Date.now = () => real() - 3600_000; // Node va una hora atrasado: con su reloj una fecha de hace 30 minutos «era futura»
    const pasada = await T.nuevaTarifa(SES.staff, 'hzl', X.valores, 'Fecha pasada con Node atrasado', X.ultima, { desde: new Date(real() - 1800_000).toISOString() });
    Date.now = real;
    ok(!pasada.ok && /pasada/.test(pasada.msg.es) && /past/.test(pasada.msg.en), 'con Node una hora atrasado, una fecha de hace 30 minutos se rechaza (manda la base)');
    Date.now = () => real() + 2 * 86400_000; // Node va dos días adelantado: con su reloj una fecha de dentro de una hora «era pasada»
    const buena = await T.nuevaTarifa(SES.staff, 'hzl', X.valores, 'Fecha buena con Node adelantado', X.ultima, { desde: new Date(real() + 3600_000).toISOString() });
    Date.now = real;
    ok(buena.ok, 'con Node dos días adelantado, una fecha de dentro de una hora entra (manda la base)');
    X = await T.tarifaParaEditar(SES.staff, 'hzl');
    ok(!!X.programada, 'queda programada para esa fecha');
    const lejos = await T.nuevaTarifa(SES.staff, 'hzl', X.valores, 'Muy lejos', X.ultima, { desde: new Date(real() + 100 * 86400_000).toISOString(), aPartirDe: X.programada.id });
    ok(!lejos.ok && /90/.test(lejos.msg.es), 'a más de 90 días no (dicho en palabras)');
    ok((await T.anularTarifa(SES.staff, 'hzl', X.programada.id, 'Era de prueba')).ok, 'se anula la programada para seguir');

    console.log('\n2. «AAAA-MM-DD HH:MM» de la ciudad a un instante (lo convierte la base)');
    ok((await T.fechaDeLaCiudad('hzl', '2026-12-20 14:30')) === '2026-12-20T19:30:00Z', 'invierno: 14:30 de Hazleton es 19:30 UTC');
    ok((await T.fechaDeLaCiudad('hzl', '2027-07-20 14:30')) === '2027-07-20T18:30:00Z', 'verano: 14:30 de Hazleton es 18:30 UTC (hora de verano)');
    ok((await T.fechaDeLaCiudad('hzl', '2026-12-20T14:30')) === '2026-12-20T19:30:00Z', 'la «T» también vale');
    let todasNada = true;
    for (const x of [null, '', 'mañana', '2026-12-20', '20-12-2026 14:30', "2026-12-20 14:30'; drop table x", '2026-13-40 25:61']) if ((await T.fechaDeLaCiudad('hzl', x)) !== null) todasNada = false;
    ok(todasNada && (await T.fechaDeLaCiudad('xxx', '2026-12-20 14:30')) === null, 'lo que no es una fecha y hora de verdad, o una ciudad que no existe, da nada');
    ok((await T.fechaDeLaCiudad('hzl', '2027-03-14 02:30')) === null, 'una hora que no existe (salto de primavera, 02:30 del 14 de marzo) se rechaza');
    ok((await T.fechaDeLaCiudad('hzl', '2027-11-07 01:30')) === null, 'una hora que se repite (cambio de otoño, 01:30 del 7 de noviembre) se rechaza');
    ok((await T.fechaDeLaCiudad('hzl', '2027-03-14 03:30')) === '2027-03-14T07:30:00Z' && (await T.fechaDeLaCiudad('hzl', '2027-11-07 02:30')) === '2027-11-07T07:30:00Z', 'las horas vecinas, normales, sí valen');

    console.log('\n3. Apagar el mal tiempo se puede siempre');
    ok((await T.malTiempo(SES.staff, 'hzl', true, 3, 'Nieve en la tarde')).ok && (await T.tarifaParaEditar(SES.staff, 'hzl')).malTiempo.prendido, 'prenderlo con la ciudad abierta');
    await C.query(`update cities set status = 'soon' where id = 'hzl'`);
    const Xc = await T.tarifaParaEditar(SES.staff, 'hzl');
    ok(Xc.puedeCambiar === false && Xc.puedeApagarMalTiempo === true && Xc.malTiempo.prendido === true, 'con la ciudad cerrada la tarifa no se edita, pero el mal tiempo se puede apagar (la pantalla lo dice)');
    ok(!(await T.malTiempo(SES.staff, 'hzl', true, 2, 'Prender con la ciudad cerrada')).ok, 'prenderlo con la ciudad cerrada, no');
    const ap = await T.malTiempo(SES.staff, 'hzl', false, 0, 'Se cerró la ciudad con el extra puesto');
    ok(ap.ok && (await T.tarifaParaEditar(SES.staff, 'hzl')).malTiempo.prendido === false, 'apagarlo con la ciudad cerrada: queda apagado');
    ok(!(await T.malTiempo({ ...SES.staff, puede: () => false }, 'hzl', false, 0, 'Sin permiso')).ok && !(await T.malTiempo({ ...SES.staff, cities: ['rdg'] }, 'hzl', false, 0, 'Otra ciudad')).ok && !(await T.malTiempo(SES.staff, 'hzl', false, 0, 'ab')).ok, 'apagar sigue pidiendo permiso, su ciudad y el motivo');
    ok(auditados.some((a) => a.action === 'reparto.mal_tiempo.apagar' && a.reason === 'Se cerró la ciudad con el extra puesto' && a.city === 'hzl'), 'apagarlo deja su auditoría con el motivo');
    const nW = (await C.query(`select count(*)::int as n from delivery_rate_weather where city_id = 'hzl'`)).rows[0].n, nAu = auditados.length;
    const otra = await T.malTiempo(SES.staff, 'hzl', false, 0, 'Apagarlo otra vez');
    ok(otra.ok && (await C.query(`select count(*)::int as n from delivery_rate_weather where city_id = 'hzl'`)).rows[0].n === nW && auditados.length === nAu, 'apagarlo cuando ya está apagado no inserta otra fila ni otra auditoría');
    const sinCiudad = await T.malTiempo(SES.staff, 'xxx', false, 0, 'Ciudad que no existe');
    ok(!sinCiudad.ok && /no existe/.test(sinCiudad.msg.es), 'apagarlo en una ciudad que no existe: «Esa ciudad no existe»');
    await C.query(`update cities set status = 'on' where id = 'hzl'`);

    console.log('\n4. La acción con las ventanas, las zonas y la fecha programada');
    X = await T.tarifaParaEditar(SES.staff, 'hzl');
    const picos = [{ dias: [5, 6], desde: '22:00', hasta: '02:00' }, { dias: [1, 2, 3], desde: '11:00', hasta: '13:30' }];
    const zonas = [
      { nombre: 'Norte', extraCents: 150, poligono: [{ lat: 40.97, lng: -75.99 }, { lat: 40.97, lng: -75.97 }, { lat: 40.99, lng: -75.97 }] },
      { nombre: 'Sur', extraCents: 300, poligono: [{ lat: 40.90, lng: -75.99 }, { lat: 40.90, lng: -75.97 }, { lat: 40.92, lng: -75.97 }, { lat: 40.92, lng: -75.99 }] }];
    const n0 = (await C.query(`select count(*)::int as n from delivery_rates where city_id = 'hzl'`)).rows[0].n, a0 = auditados.length;
    ok(!(await ACC.tarifaGuardar('hzl', X.valores, null, 'ab', X.ultima, null, null, picos, zonas)).ok && (await C.query(`select count(*)::int as n from delivery_rates where city_id = 'hzl'`)).rows[0].n === n0, 'sin el motivo (3 letras) no se guarda');
    SES.staff = { ...SES.staff, puede: (r, a) => a === 'ver' };
    ok(!(await ACC.tarifaGuardar('hzl', X.valores, null, 'Sin permiso', X.ultima, null, null, picos, zonas)).ok, 'sin «Planes › aprobar» no se guarda');
    SES.staff = { id: uid, puede: () => true, cities: [] };
    const malo = await ACC.tarifaGuardar('hzl', X.valores, null, 'Contorno malo', X.ultima, null, null, null, [{ nombre: 'Rota', extraCents: 100, poligono: [{ lat: 40.9, lng: -75.9 }, { lat: 'x', lng: 1 }, { lat: 40.8, lng: -75.8 }] }]);
    ok(!malo.ok && /zona/i.test(malo.mensaje) && (await C.query(`select count(*)::int as n from delivery_rates where city_id = 'hzl'`)).rows[0].n === n0, 'una zona con un punto que no es un punto no se guarda (ni tarifa a medias)');
    const pisa = await ACC.tarifaGuardar('hzl', X.valores, null, 'Se pisan', X.ultima, null, null, [{ dias: [1], desde: '10:00', hasta: '14:00' }, { dias: [1], desde: '13:00', hasta: '16:00' }], null);
    ok(!pisa.ok && /pisan/.test(pisa.mensaje), 'dos ventanas que se pisan el mismo día no se guardan');
    const cruzada = await ACC.tarifaGuardar('hzl', X.valores, null, 'Zona que se cruza', X.ultima, null, null, null, [{ nombre: 'Corbata', extraCents: 100, poligono: [{ lat: 40.9, lng: -75.9 }, { lat: 40.95, lng: -75.8 }, { lat: 40.95, lng: -75.9 }, { lat: 40.9, lng: -75.8 }] }]);
    ok(!cruzada.ok && /zona/i.test(cruzada.mensaje) && (await C.query(`select count(*)::int as n from delivery_rates where city_id = 'hzl'`)).rows[0].n === n0, 'una zona que se cruza a sí misma no es válida: lo dice (no un 500) y no deja tarifa a medias');
    const muchos = await ACC.tarifaGuardar('hzl', X.valores, null, 'Demasiadas ventanas', X.ultima, null, null, Array.from({ length: 21 }, (_, k) => ({ dias: [1], desde: '10:00', hasta: '10:30' })), null);
    const muchasZ = await ACC.tarifaGuardar('hzl', X.valores, null, 'Demasiadas zonas', X.ultima, null, null, null, Array.from({ length: 9 }, () => zonas[0]));
    ok(!muchos.ok && !muchasZ.ok && /Demasiad/.test(muchos.mensaje) && /Demasiad/.test(muchasZ.mensaje), 'más de 20 ventanas o de 8 zonas se rechaza (no se recorta en silencio)');
    const fechaMala = await ACC.tarifaGuardar('hzl', X.valores, null, 'Fecha mala', X.ultima, 'mañana por la tarde', null, picos, zonas);
    ok(!fechaMala.ok && /2026-12-20 14:30/.test(fechaMala.mensaje), 'una fecha mal escrita dice cómo se escribe');
    const g = await ACC.tarifaGuardar('hzl', X.valores, null, 'Más pico de fin de semana y dos zonas', X.ultima, null, null, picos, zonas);
    ok(g.ok, `se guardan las ventanas y las zonas (${g.mensaje})`);
    const V = await T.tarifaParaEditar(SES.staff, 'hzl');
    ok(V.zonas.length === 2 && V.zonas[0].nombre === 'Norte' && V.zonas[1].poligono.length === 4, 'las dos zonas, con su contorno, se leen de vuelta');
    const cruza = V.picos.find((p) => p.cruza);
    ok(V.picos.length === 2 && cruza && cruza.desde === '22:00' && cruza.hasta === '02:00' && JSON.stringify(cruza.dias) === '[5,6]', 'la ventana de 22:00 a 02:00 se guardó partida y se lee unida');
    const filas = (await C.query(`select count(*)::int as n from delivery_rate_peaks where rate_id = $1::bigint`, [V.ultima])).rows[0].n;
    ok(filas === 3, 'por dentro son 3 filas (la de la noche con 24:00, la de la madrugada con 00:00 y la del mediodía)');
    const au = auditados.slice(a0).find((a) => a.action === 'reparto.tarifa.nueva' && a.reason === 'Más pico de fin de semana y dos zonas');
    ok(au && au.city === 'hzl' && au.after.zonas.length === 2 && au.after.picos.length === 3 && au.before && au.before.tarifa === X.ultima, 'la auditoría lleva el motivo, quién, lo de antes y lo de después');
    // La fecha programada, en la hora de la ciudad.
    const cuando = new Date(real() + 5 * 86400_000), p2 = (n) => String(n).padStart(2, '0');
    const local = (await C.query(`select to_char(($1::timestamptz) at time zone 'America/New_York', 'YYYY-MM-DD HH24:MI') as t`, [cuando.toISOString()])).rows[0].t;
    const prog = await ACC.tarifaGuardar('hzl', V.valores, null, 'Cambio programado', V.ultima, local, null, null, null);
    const Vp = await T.tarifaParaEditar(SES.staff, 'hzl');
    ok(prog.ok && Vp.programada && Vp.programada.cuando === local, `programada para ${local} (hora de la ciudad): la pantalla lee la misma hora`);
    ok(Vp.zonas.length === 2 && Vp.picos.length === 2, 'la tarifa programada copia las ventanas y las zonas de la anterior');
    await T.anularTarifa(SES.staff, 'hzl', Vp.programada.id, 'Era de prueba');
    void p2;
  } catch (e) {
    checks++; fallas++; console.log(`  ✗ CORTADA la parte A tras ${checks - 1} comprobaciones: ${e.stack || e.message}`);
  } finally {
    Date.now = real;
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
    osrm.close();
  }
}

async function parteB() {
  console.log('\nB. La pantalla servida (1280x800 y 390x844)');
  const { chromium } = require('playwright');
  const B = ENT.B;
  fs.mkdirSync(CAP, { recursive: true });
  const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
  const api = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
  const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await dormir(250); } return false; };
  const br = await chromium.launch();
  try {
    for (const [nom, o] of [['esc', { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, locale: 'es-US' }], ['tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }]]) {
      console.log(`\n  ${nom === 'esc' ? 'escritorio' : 'teléfono'}`);
      const ctx = await br.newContext(o), p = await ctx.newPage();
      sql(`delete from otp_codes`);
      await p.goto(B + '/entrar');
      const a = await api(p, '/api/cuenta/codigo', { telefono: '5705550199' });
      await api(p, '/api/cuenta/verificar', { telefono: '5705550199', codigo: a.codigoPrueba });
      const txt = async () => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
      await p.goto(B + '/admin/repartidores/tarifas?ciudad=hzl');
      ok(await espera(async () => /Lo que gana el independiente/.test(await txt())), 'la pantalla de Tarifas abre');
      // Ventanas de hora pico
      await p.getByRole('button', { name: 'Ventanas' }).click();
      ok(await espera(async () => /TARIFAS · HORAS PICO/.test(await txt()) && /VENTANA 1/.test(await txt())), 'el editor de las ventanas de hora pico abre con las de la tarifa');
      const hechas = (await txt()).match(/VENTANA \d/g) ?? [];
      await p.screenshot({ path: path.join(CAP, `w4-picos-${nom}.png`), fullPage: true });
      await p.getByRole('button', { name: 'Agregar una ventana' }).click();
      ok(await espera(async () => (((await txt()).match(/VENTANA \d/g) ?? []).length === hechas.length + 1)), 'agregar una ventana suma una');
      // La ventana nueva es la última: su «DESDE» y su «HASTA» son los últimos con ese nombre (por etiqueta, no por el lugar entre todos los campos).
      const desde = p.getByLabel('DESDE (HH:MM)', { exact: true }).last(), hasta = p.getByLabel('HASTA (HH:MM)', { exact: true }).last();
      await desde.fill('22:00'); await hasta.fill('02:00');
      ok(!(await p.getByRole('button', { name: /^Listo$/ }).isDisabled()), 'con horas válidas (22:00 a 02:00, cruza la medianoche) «Listo» sirve');
      await hasta.fill('2am');
      ok(await espera(async () => /escribe las dos horas como 17:00/i.test(await txt())) && await p.getByRole('button', { name: /^Listo$/ }).isDisabled(), 'una hora mal escrita («2am») avisa y apaga «Listo»');
      await hasta.fill('02:00');
      await p.getByRole('button', { name: /^Listo$/ }).click();
      ok(await espera(async () => /1 cambio sin guardar/.test(await txt()) && /Lo que gana el independiente/.test(await txt())), 'al terminar, la pantalla cuenta «1 cambio sin guardar»');
      // Zonas
      await p.getByRole('button', { name: 'Zonas', exact: true }).click();
      ok(await espera(async () => /TARIFAS · ZONAS/.test(await txt()) && /ZONA 1/.test(await txt())), 'el editor de zonas abre con la zona de la tarifa y su contorno');
      ok(/40\.\d+, -75\.\d+/.test(await p.locator('textarea').first().inputValue()), 'el contorno sale como puntos «latitud, longitud»');
      await p.screenshot({ path: path.join(CAP, `w4-zonas-${nom}.png`), fullPage: true });
      await p.getByRole('button', { name: 'Agregar una zona' }).click();
      ok(await espera(async () => /ZONA 2/.test(await txt())) && await p.getByRole('button', { name: /^Listo$/ }).isDisabled(), 'una zona nueva vacía no deja terminar (nombre y 3 puntos)');
      await p.getByRole('button', { name: 'Quitar esta zona' }).last().click();
      ok(await espera(async () => !/ZONA 2/.test(await txt())) && !(await p.getByRole('button', { name: /^Listo$/ }).isDisabled()), 'quitarla vuelve a dejar terminar');
      await p.getByRole('button', { name: /^Listo$/ }).click();
      ok(await espera(async () => /2 cambios sin guardar/.test(await txt())), 'ahora son «2 cambios sin guardar» (ventanas y zonas)');
      // Revisar y programar
      await p.getByRole('button', { name: 'Revisar y guardar' }).click();
      ok(await espera(async () => /LO QUE CAMBIA/.test(await txt()) && /Horas pico · \d+ ventanas/.test(await txt()) && /Zonas · 1/.test(await txt())), 'revisar enseña lo que cambia: las ventanas y las zonas');
      ok(/CUÁNDO EMPIEZA/.test(await txt()), 'y pregunta cuándo empieza');
      await p.getByRole('button', { name: 'Programarla' }).click();
      ok(await espera(async () => /FECHA Y HORA DE LA CIUDAD/.test(await txt())), '«Programarla» pide la fecha y la hora de la ciudad');
      await p.screenshot({ path: path.join(CAP, `w4-programar-${nom}.png`), fullPage: true });
      await p.getByRole('button', { name: 'Desde ahora' }).click();
      ok(await espera(async () => !/FECHA Y HORA DE LA CIUDAD/.test(await txt())), '«Desde ahora» la quita');
      // Mal tiempo apagable con la ciudad cerrada (se prende y se cierra la ciudad por la base)
      sql(`insert into delivery_rate_weather (city_id, is_on, ends_at, created_by, reason) select 'hzl', true, now() + interval '3 hours', id, 'prueba W4' from users order by created_at, id limit 1`);
      sql(`update cities set status = 'soon' where id = 'hzl'`);
      try {
        await p.goto(B + '/admin/repartidores/tarifas?ciudad=hzl');
        ok(await espera(async () => /todavía no está abierta/.test(await txt())), 'con la ciudad cerrada: «todavía no está abierta»');
        ok(/aunque no esté abierta, lo puedes apagar/.test(await txt()), 'y dice que el mal tiempo se puede apagar');
        const sw = p.getByRole('switch', { name: 'Mal tiempo' });
        ok(await sw.isEnabled() && (await sw.getAttribute('aria-checked')) === 'true', 'el interruptor «Mal tiempo» está prendido y se puede tocar');
        await p.screenshot({ path: path.join(CAP, `w4-maltiempo-cerrada-${nom}.png`), fullPage: true });
        await sw.click();
        ok(await espera(async () => /Apagar el mal tiempo/.test(await txt())), 'tocarlo pide el motivo para apagar');
      } finally {
        sql(`update cities set status = 'on' where id = 'hzl'`);
        sql(`insert into delivery_rate_weather (city_id, is_on, created_by, reason) select 'hzl', false, id, 'prueba W4: apagar' from users order by created_at, id limit 1`);
      }
      // Retirar la verificación (Confianza › Antecedentes): hay una sembrada «consider»
      await p.goto(B + '/admin/confianza/antecedentes');
      const hay = await espera(async () => /Antecedentes de repartidores/.test(await txt()));
      ok(hay, 'Confianza › Antecedentes abre');
      if (/Retirar la verificación/.test(await txt())) {
        await p.getByRole('button', { name: 'Retirar la verificación' }).first().click();
        ok(await espera(async () => /Retirar la verificación ·/.test(await txt()) && /vuelve a necesitar una/.test(await txt())), '«Retirar la verificación» pide la nota y dice lo que pasa');
        await p.screenshot({ path: path.join(CAP, `w4-retirar-${nom}.png`), fullPage: true });
      } else console.log('  · (sin verificaciones por decidir sembradas: la hoja de «Retirar» se prueba en adm9w9b)');
      if (nom === 'tel') ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'en el teléfono no hay scroll horizontal');
      await ctx.close();
    }
  } finally { await br.close(); }
}

(async () => {
  try { await parteA(); } catch (e) { checks++; fallas++; console.log(`✗ CORTADA parte A: ${e.stack || e.message}`); }
  if (!process.env.TAR9W13_SOLO_A) { try { await parteB(); } catch (e) { checks++; fallas++; console.log(`✗ CORTADA parte B: ${e.stack || e.message}`); } }
  console.log(`\n${fallas ? '✗' : '✓'} tar9w13: ${checks - fallas}/${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})();
