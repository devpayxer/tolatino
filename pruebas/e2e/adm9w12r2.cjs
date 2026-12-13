// 7 dic (9w-12r2) · Super Admin: (1) la hoja «Confirmar» en inglés (CONFIRM / TEMPLATES / REASON / Back, no «CONFIRMAR» / «PLANTILLAS» / «MOTIVO») y los mensajes de
// «Preguntar a Stripe ahora» y «Devolver otra vez» en el idioma de quien los pide; (2) la lista de Envíos y Mandao filtrada por repartidor (?repartidor=<persona>), con
// su EXPLAIN y el enlace «Ver sus envíos» del 360°. Con los archivos REALES (admin-reparto-9w.ts, dinero-alertas.ts) y la pantalla servida:
//   A. La lista por repartidor: uno, otro, con servicio y estado, el rol de su ciudad y el de otra, la URL validada (uuid o nada), sin permiso nada, el cursor sin repetir.
//   B. EXPLAIN de las consultas REALES con miles de tramos alrededor: lee delivery_legs_repartidor, no recorre la tabla (y, sin estado, ordena por el cursor).
//   C. Los mensajes del dinero en inglés (nota corta, alerta que no existe).
//   D. (pantalla, 390 y 1440, ES y EN) la lista con la ficha del repartidor, el 360° con «Ver sus envíos» (lleva a la lista filtrada) y la hoja «Confirmar» en los dos idiomas.
// Uso: PRUEBAS_URL=… DATABASE_URL=… node pruebas/e2e/adm9w12r2.cjs  (con correr.mjs --servir). Capturas en $ADM9W12R2_CAPTURAS (por defecto, la salida de las pruebas).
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
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) process.env.AUTH_SECRET = `prueba-9w12r2-${require('crypto').randomBytes(24).toString('hex')}`;
  const { chromium } = require('playwright');
  const { execSync } = require('child_process');
  const OUT = process.env.ADM9W12R2_CAPTURAS ? `${process.env.ADM9W12R2_CAPTURAS.replace(/\/$/, '')}/` : ENT.OUT;
  require('fs').mkdirSync(OUT, { recursive: true });
  const X = await ENV.prepararGuardado();
  let br = null;
  try {
    const { B: DB, suelta, v1, atrasar, nuevo, tramos, abrir, asignar, recorrer, indep, otroRep, fijo, uFijo, uIndep, uOtroRep, pide, admin, P, lugar, NEG } = X;
    const stubs = { 'apps/web/lib/db.ts': DB, 'apps/web/lib/admin.ts': { auditar: async () => {} }, 'apps/web/lib/reclamos.ts': { enmascarar: (x) => x },
      'apps/web/lib/llamada.ts': { llamadasDeTramos: async () => new Map(), costoLlamadas: async () => ({}) }, 'apps/web/lib/repartidor-dinero.ts': { costoConnect: async () => ({}) } };
    const LIB = cargarApp('apps/web/lib/admin-reparto-9w.ts', stubs);
    const S = { id: admin, role: 'admin', cities: [], puede: () => true };
    const sin = (...quitar) => ({ ...S, puede: (a, b) => !quitar.includes(`${a}:${b}`) });

    console.log('A. La lista de Envíos y Mandao por repartidor');
    const mandao = async () => { const x = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') }); if (!x.ok) throw new Error(`mandao: ${x.msg.es}`); const [l] = await tramos(x.id); return { ...x, leg: l.id }; };
    const envio = async () => { const x = await nuevo({ userId: pide, negocio: NEG }, { tipo: 'deliver', paga: 'business' }); if (!x.ok) throw new Error(`envío: ${x.msg.es}`); const [l] = await tramos(x.id); return { ...x, leg: l.id }; };
    const m1 = await mandao(), m2 = await mandao(), m3 = await mandao(), e1 = await envio();
    for (const z of [m1, m2, m3, e1]) await abrir(z.id, z.leg);
    // Un repartidor lleva UN tramo en curso a la vez (delivery_legs_uno_en_curso): el Envío del negocio lo entrega Fito (su fijo), el Mandao de Inés queda aceptado y Omar lleva el suyo.
    await recorrer(e1.leg, fijo, uFijo, 'door');
    for (const [z, r] of [[m1, indep], [m2, otroRep]]) { const a = await asignar(z.leg, r); if (!a.ok) throw new Error(`asignar: ${a.msg?.es ?? JSON.stringify(a)}`); }
    const mios = new Set([m1, m2, m3, e1].map((z) => z.numero));
    const nums = async (f, st = S) => (await LIB.listaEnvios(st, null, null, f)).filas.filter((x) => mios.has(x.numero)).map((x) => x.numero).sort();
    const igual = (a, ...z) => JSON.stringify(a) === JSON.stringify(z.map((x) => x.numero).sort());
    ok(igual(await nums({}), m1, m2, m3, e1), 'sin filtro salen los cuatro');
    ok(igual(await nums({ repartidor: uIndep }), m1), 'el repartidor de Inés trae solo lo que ella lleva (su Mandao)');
    ok(igual(await nums({ repartidor: uFijo }), e1) && igual(await nums({ repartidor: uOtroRep }), m2), 'el de Fito trae el Envío del negocio y el de Omar, el suyo');
    ok(igual(await nums({ repartidor: uFijo, servicio: 'envio' }), e1) && igual(await nums({ repartidor: uFijo, servicio: 'mandao' })) && igual(await nums({ repartidor: uIndep, servicio: 'mandao' }), m1), 'se combina con el servicio');
    ok(igual(await nums({ repartidor: uIndep, estado: 'accepted' }), m1) && igual(await nums({ repartidor: uIndep, estado: 'curso' }), m1) && igual(await nums({ repartidor: uIndep, estado: 'delivered' })) && igual(await nums({ repartidor: uFijo, estado: 'delivered' }), e1), 'se combina con el estado: «accepted» y «En curso» traen el Mandao de Inés; «delivered», el Envío de Fito; Inés no tiene entregados');
    ok(igual(await nums({ repartidor: uIndep, ciudad: 'hzl' }), m1) && igual(await nums({ repartidor: uIndep, ciudad: 'rdg' })), 'se combina con la ciudad');
    ok(igual(await nums({ repartidor: uIndep }, { ...S, cities: ['hzl'] }), m1) && igual(await nums({ repartidor: uIndep }, { ...S, cities: ['alw'] })), 'las ciudades del rol mandan: el rol de Hazleton lo ve; el de otra ciudad, nada');
    const sp = LIB.leerFiltroEnvios({ repartidor: `${uIndep.toUpperCase()}` }), sp2 = LIB.leerFiltroEnvios({ repartidor: "x' or 1=1 --" }), sp3 = LIB.leerFiltroEnvios({ repartidor: `${uIndep}; drop table users` });
    ok(sp.repartidor === uIndep && sp2.repartidor === '' && sp3.repartidor === '', 'la URL se valida: solo un uuid (en minúsculas) pasa; lo demás se ignora');
    ok(igual(await nums({ repartidor: "x' or 1=1 --" }), m1, m2, m3, e1) && Number((await v1(`select count(*)::int as n from users`)).n) > 0, 'un id con comillas no rompe la consulta ni borra nada (se ignora: sale la lista sin filtro)');
    ok(igual(await nums({ repartidor: '0a0f0000-0000-4000-8000-0000000000ff' })), 'un id que no es de ningún repartidor: lista vacía');
    ok((await LIB.listaEnvios(sin('tx:ver'), null, null, { repartidor: uIndep })).filas.length === 0, 'sin «Transacciones › ver», nada');
    ok(await LIB.nombreDelFiltro(S, uIndep) === 'Inés P' && await LIB.nombreDelFiltro({ ...S, cities: ['alw'] }, uIndep) === null && await LIB.nombreDelFiltro(S, "x'") === null && await LIB.nombreDelFiltro(sin('tx:ver'), uIndep) === null, 'el nombre de la ficha sale solo para quien puede (con su ciudad) y sin apellido completo');
    // El cursor: 40 envíos más de Inés ya entregados (clones de m1 con sus tramos, los disparadores apagados de `atrasar`), a ~25 por página.
    const cols = async (t, fuera) => (await suelta(`select column_name from information_schema.columns where table_schema = 'public' and table_name = $1 and is_generated = 'NEVER' and column_name <> all($2::text[]) order by ordinal_position`, [t, fuera])).rows.map((r) => `"${r.column_name}"`);
    const cO = await cols('operations', ['id', 'number', 'client_key']), cS = await cols('shipments', ['operation_id', 'city_id']), cL = await cols('delivery_legs', ['id', 'operation_id', 'quote_id', 'city_id', 'status', 'driver_id']);
    const off = Number((await v1(`select coalesce(max(id), 0)::bigint + 1000000 as n from operations`)).n);
    const clonar = async (src, desde, hasta, ciudad, estado, rep) => {
      await atrasar(`insert into operations (id, number, client_key, ${cO.join(', ')}) overriding system value select $2::bigint + g, 'Z' || ($2::bigint + g), gen_random_uuid(), ${cO.join(', ')} from operations, generate_series($3::int, $4::int) g where id = $1::bigint`, [src.id, off, desde, hasta]);
      await atrasar(`insert into shipments (operation_id, city_id, ${cS.join(', ')}) select $2::bigint + g, $5, ${cS.join(', ')} from shipments, generate_series($3::int, $4::int) g where operation_id = $1::bigint`, [src.id, off, desde, hasta, ciudad]);
      await atrasar(`insert into delivery_legs (operation_id, city_id, status, driver_id, ${cL.join(', ')}) select $2::bigint + g, $5, $6, $7::bigint, ${cL.join(', ')} from delivery_legs, generate_series($3::int, $4::int) g where operation_id = $1::bigint`, [src.id, off, desde, hasta, ciudad, estado, rep]);
    };
    await clonar(m1, 1, 40, 'hzl', 'delivered', indep);
    const p1 = await LIB.listaEnvios(S, null, null, { repartidor: uIndep }), p2 = await LIB.listaEnvios(S, null, p1.mas, { repartidor: uIndep });
    const i1 = p1.filas.map((x) => BigInt(x.cursor)), i2 = p2.filas.map((x) => BigInt(x.cursor));
    ok(p1.filas.length === 25 && p1.mas === p1.filas[24].cursor && i2.length === 16 && i2[0] < i1[24] && i1.every((v, i) => !i || v < i1[i - 1]) && i2.every((v, i) => !i || v < i2[i - 1]) && !p2.filas.some((x) => p1.filas.some((y) => y.numero === x.numero)),
      `por cursor: 25 en la primera página, ${i2.length} en la segunda (41 envíos de Inés), de lo más nuevo a lo más viejo y sin repetir`);
    ok(!p2.mas && (await LIB.listaEnvios(S, null, null, { repartidor: uIndep, estado: 'delivered' })).filas.length === 25, 'con el estado «delivered» el cursor también corre (consulta por tramos de ella)');

    console.log('\nB. EXPLAIN de las consultas reales (índice delivery_legs_repartidor)');
    // Miles de tramos de otros alrededor (Reading, sin repartidor), estadísticas al día: el plan que se mira es el de verdad.
    await clonar(m3, 1000, 4000, 'rdg', 'cancelled', null);
    for (const t of ['operations', 'shipments', 'delivery_legs', 'delivery_drivers']) await suelta(`analyze ${t}`);
    const plan = async (q, p, quitarSeq) => { if (quitarSeq) await suelta(`set local enable_seqscan = off`); try { return (await suelta(`explain ${q}`, p)).rows.map((x) => x['QUERY PLAN']).join('\n'); } finally { await suelta(`set local enable_seqscan = on`); } };
    const base = (rol) => [rol ?? null, null, null, null, null, null, 26];
    const pR = await plan(LIB.SQL_ENVIOS_POR_REPARTIDOR, [...base(), uIndep]), pRe = await plan(LIB.SQL_ENVIOS_POR_REPARTIDOR_Y_ESTADO, [...base(), uIndep, ['accepted', 'delivered']]), pRh = await plan(LIB.SQL_ENVIOS_POR_REPARTIDOR, [...base(['hzl']), uIndep]);
    for (const [n, t] of [['por repartidor', pR], ['por repartidor y estado', pRe], ['por repartidor, rol de una ciudad', pRh]]) console.log(`    EXPLAIN ${n}:\n      ${t.split('\n').slice(0, 14).join('\n      ')}`);
    const sinTabla = (t) => !/Seq Scan on (delivery_legs|shipments|operations)\b/.test(t);
    ok(/delivery_legs_repartidor/.test(pR) && sinTabla(pR), 'por repartidor: lee delivery_legs_repartidor y no recorre las tablas de envíos (con las estadísticas y el planificador de verdad)');
    ok(/delivery_legs_repartidor/.test(pRe) && sinTabla(pRe), 'por repartidor y estado: también por delivery_legs_repartidor');
    ok(/delivery_legs_repartidor/.test(pRh) && sinTabla(pRh), 'con un rol de una ciudad: igual');
    const pS = await plan(LIB.SQL_ENVIOS_POR_REPARTIDOR, [...base(), uIndep], true);
    ok(/delivery_legs_repartidor/.test(pS) && !/Seq Scan on delivery_legs/.test(pS), 'aun con los recorridos de tabla apagados, el plan sigue siendo el índice (nada lo obliga a recorrer la tabla)');
    // Lo sembrado solo para el EXPLAIN se quita antes de publicar a la pantalla (quedan los 40 clones del cursor: también se quitan).
    await atrasar(`delete from delivery_legs where operation_id > $1::bigint`, [off]); await atrasar(`delete from shipments where operation_id > $1::bigint`, [off]); await atrasar(`delete from operations where id > $1::bigint`, [off]);
    ok(Number((await v1(`select count(*)::int as n from operations where id > $1::bigint`, [off])).n) === 0, 'lo sembrado solo para el cursor y el EXPLAIN se quita antes de publicar a la pantalla');

    console.log('\nC. Los mensajes del dinero, en el idioma de quien los pide');
    const DA = cargarApp('apps/web/lib/dinero-alertas.ts', { 'apps/web/lib/db.ts': DB, 'apps/web/lib/avisos.ts': {}, 'apps/web/lib/admin.ts': { auditar: async () => {} } });
    const en = (a, b) => b, es = (a) => a;
    const r1 = await DA.preguntarPorAlerta(S, '1', 'x', en), r2 = await DA.preguntarPorAlerta(S, 'abc', 'Reviso la alerta.', en), r3 = await DA.devolverOtraVez(S, '1', 'x', en), r4 = await DA.devolverOtraVez(S, 'abc', 'Hablé con la persona.', en);
    ok(r1.msg === 'Write the note (at least 4 letters).' && r2.msg === 'That alert doesn’t exist.' && r3.msg === 'Write the note (at least 4 letters).' && r4.msg === 'That alert doesn’t exist.', '«Preguntar a Stripe» y «Devolver otra vez» contestan en inglés (nota corta, alerta que no existe)');
    const r5 = await DA.preguntarPorAlerta(S, '999999999', 'Reviso la alerta.', en), r6 = await DA.devolverOtraVez(S, '999999999', 'Hablé con la persona.', en), r7 = await DA.preguntarPorAlerta(S, '999999999', 'Reviso la alerta.', es);
    ok(/doesn’t exist \(or isn’t in your cities\)/.test(r5.msg) && /doesn’t exist \(or isn’t in your cities\)/.test(r6.msg) && /no existe \(o no es de tus ciudades\)/.test(r7.msg), 'una alerta que no es de sus ciudades: en inglés, y en español sin idioma (el de siempre)');

    await X.publicar();
    console.log('\nD. Pantallas');
    const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
    const api = (pg, u, b) => pg.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    const espera = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f().catch(() => false)) return true; await dormir(250); } return false; };
    const visible = (n) => String(n).replace(/\D/g, '').slice(-4);
    br = await chromium.launch();
    for (const [nom, corto, o, enIng] of [
      ['teléfono', 'tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }, false],
      ['computadora', 'esc', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'es-US' }, false],
      ['teléfono en inglés', 'tel-en', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US' }, true],
      ['computadora en inglés', 'esc-en', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'en-US' }, true]]) {
      console.log(`\n  ${nom}`);
      const ctx = await br.newContext(o), pg = await ctx.newPage();
      if (enIng) await ctx.addCookies([{ name: 'tl_lang', value: 'en', url: ENT.B }]);
      sql(`delete from otp_codes`);
      await pg.goto(ENT.B + '/entrar');
      const ac = await api(pg, '/api/cuenta/codigo', { telefono: '5705550199' });
      await api(pg, '/api/cuenta/verificar', { telefono: '5705550199', codigo: ac.codigoPrueba });
      const txt = async () => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
      const sinScroll = async (m) => ok(await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${m}: sin scroll horizontal`);
      // La lista filtrada por el repartidor
      await pg.goto(`${ENT.B}/admin/transacciones/envios?repartidor=${uIndep}`);
      const vista = await espera(async () => (await txt()).includes(visible(m1.numero)));
      await pg.screenshot({ path: `${OUT}lista-repartidor-${corto}.png`, fullPage: true });
      const tl = await txt();
      ok(vista && !tl.includes(`${enIng ? 'Delivery' : 'Envío'} ${visible(e1.numero)}`) && !tl.includes(`${enIng ? 'Errand' : 'Mandao'} ${visible(m2.numero)}`) && !tl.includes(`${enIng ? 'Errand' : 'Mandao'} ${visible(m3.numero)}`), 'la lista trae solo el envío de Inés (no el de Fito ni el de Omar ni el que nadie tomó)');
      ok(enIng ? /Driver: Inés P · clear/.test(tl) : /Repartidor: Inés P · quitar/.test(tl), `la ficha dice quién es y cómo quitar el filtro (${enIng ? 'inglés' : 'español'})`);
      await sinScroll('la lista por repartidor');
      await pg.getByText(enIng ? /Driver: Inés P/ : /Repartidor: Inés P/).first().click();
      ok(await espera(async () => !/repartidor=/.test(pg.url())) && await espera(async () => (await txt()).includes(visible(m2.numero))), 'tocar la ficha quita el filtro y vuelve la lista completa');
      // El 360° y «Ver sus envíos»
      await pg.goto(`${ENT.B}/admin/repartidores/${uIndep}`);
      const v360 = await espera(async () => new RegExp(enIng ? 'See their deliveries' : 'Ver sus envíos').test(await txt()));
      await pg.screenshot({ path: `${OUT}360-${corto}.png`, fullPage: true });
      ok(v360, `el 360° trae «${enIng ? 'See their deliveries' : 'Ver sus envíos'}»`);
      await sinScroll('el 360°');
      await pg.getByText(enIng ? /^See their deliveries$/ : /^Ver sus envíos$/).first().click();
      ok(await espera(async () => /transacciones\/envios\?repartidor=/.test(pg.url())) && pg.url().includes(uIndep) && await espera(async () => (await txt()).includes(visible(m1.numero))), '«Ver sus envíos» lleva a la lista con su filtro puesto');
      // La hoja «Confirmar»
      await pg.goto(`${ENT.B}/admin/repartidores/${uIndep}`);
      ok(await espera(async () => new RegExp(enIng ? 'Open incident' : 'Abrir incidencia').test(await txt())), 'esperaba: new RegExp(enIng ? Open incident : Abrir incidencia).test(await txt())');
      await pg.getByText(enIng ? /^Open incident$/ : /^Abrir incidencia$/).first().click();
      const hoja = await espera(async () => /CONFIRM|CONFIRMAR/.test(await txt()));
      await dormir(600);
      await pg.screenshot({ path: `${OUT}hoja-confirmar-${corto}.png`, fullPage: true });
      const th = await txt();
      if (enIng) ok(hoja && /CONFIRM\b/.test(th) && /TEMPLATES/.test(th) && /\bREASON\b/.test(th) && /\bBack\b/.test(th) && !/CONFIRMAR|PLANTILLAS|MOTIVO|Volver/.test(th), 'la hoja «Confirmar» en inglés: CONFIRM, TEMPLATES, REASON y Back (sin «CONFIRMAR», «PLANTILLAS», «MOTIVO» ni «Volver»)');
      else ok(hoja && /CONFIRMAR/.test(th) && /PLANTILLAS/.test(th) && /MOTIVO/.test(th), 'la hoja «Confirmar» en español: CONFIRMAR, PLANTILLAS y MOTIVO');
      await sinScroll('la hoja «Confirmar»');
      await ctx.close();
    }
  } catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e?.stack ?? e}`); }
  finally { if (br) await br.close(); await X.cerrar(); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
