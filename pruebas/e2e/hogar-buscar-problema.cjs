// Hogar H-2, pieza 6 (docs/diseno/plan/hogar-2.md) · El buscador entiende el problema: quien lo escribe con sus palabras llega al oficio.
//   A. El servidor real sobre la base, en una transacción que se deshace: frases en español e inglés (con faltas y sin tildes) a su oficio; las que son de otra cosa, a ninguno;
//      lo peligroso, con el 911; sin oferta dice cuál falta y ofrece el que también lo hace; nada apagado ni con control sale; lo que ya encuentra otra categoría no cambia.
//   B. La consulta: por sus índices y dentro del presupuesto.  C. «Avísame» de un oficio que falta avisa cuando llega.
//   D. La app construida a 390 y a 1440: con oferta, sin oferta, peligro y sugerencias, ES y EN; y las búsquedas de otras categorías, iguales con Hogar encendido o apagado.
// Enciende el catálogo de Hogar y quita dos oficios a su negocio solo durante la prueba. Capturas en $PRUEBAS_CAPTURAS (por defecto, las de la corrida).
// Uso: node pruebas/e2e/hogar-buscar-problema.cjs   (base y app arriba).
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { execSync } = require('child_process');
const { chromium, devices } = require('playwright');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
const B = ENT.B, OUT = (process.env.PRUEBAS_CAPTURAS || ENT.S + '/cap') + '/', CAT = 'NEG-HOGAR', ID = (x) => `${CAT}-${x}`; require('fs').mkdirSync(OUT, { recursive: true });
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
let bien = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); bien++; console.log('  ✓', m); };
const lista = (t) => t.trim().split('\n').map((l) => { const [f, o] = l.split('|'); return [f.trim(), o?.trim()]; });

const ES = lista(`
  se me tapó el fregadero | 03
  gotea el techo | 23
  no prende la luz | 05
  no enfría la nevera | 08
  cortar la grama | 35
  el inodoro se desborda | 03
  el baño está tupido | 03
  no sale agua caliente | 04
  se fue la luz en la cocina | 05
  el breker brinca a cada rato | 05
  tengo cucarachas en la cocina | 40
  hay ratones en el sotano | 40
  me quede afuera | 52
  se me perdieron las llaves de la casa | 52
  la labadora no exprime | 08
  la secadora no calienta | 08
  el aire no enfria | 06
  la calefacion no prende | 07
  se inundó el sótano | 28
  la llave del baño gotea | 02
  la llave del agua no cierra | 02
  se rompio un tubo | 02
  hay un hueco en la pared | 16
  la puerta del garaje no abre | 51
  limpiar mi casa | 41
  limpieza profunda para mudarme | 42
  pintar la sala | 14
  se cayó un árbol en el patio | 36
  quitar la nieve de la entrada | 37
  armar un mueble de ikea | 49
  colgar el televisor en la pared | 54
  el fregadro esta tapado | 03
  gotera en el teccho | 23
  no enfria la nevra | 08
  las canaletas estan tapadas | 24
  el abanico de techo no funciona | 05
  tengo goteras | 23
  una ventana rota | 26
  no hay calefacción | 07
  instalar detector de monoxido | 05`);
const EN = lista(`
  my sink is clogged | 03
  the roof is leaking | 23
  lights won't turn on | 05
  fridge not cooling | 08
  mow my lawn | 35
  no hot water | 04
  AC not working | 06
  no heat in the house | 07
  locked out of my house | 52
  bed bugs | 40
  washer won’t spin | 08
  leaky faucet | 02
  basement flooded | 28
  garage door won't open | 51
  hole in the drywall | 16
  broken window | 26
  clean my apartment | 41
  breaker keeps tripping | 05
  the refridgerator is broken | 08
  low water pressure | 02
  tree fell on the house | 36`);
const PELIGRO = lista(`
  huele a gas | gas
  huele a gas en la cocina | gas
  gas smell in the kitchen | gas
  chispas | chispas
  salen chispas del enchufe | chispas
  sparks from outlet | chispas
  humo | humo
  sale humo del breaker | humo
  huele a quemado | humo
  smoke in the house | humo
  hay un incendio en la cocina | humo
  suena la alarma de monóxido | monoxido
  carbon monoxide alarm beeping | monoxido`);
const OTRAS = lista(`
  techo de carro
  luz de freno
  gotera de aceite
  no prende la luz del carro
  el aire del carro no enfria
  se me perdio la llave del carro
  brake light not working
  limpieza dental
  limpieza facial profunda
  corte de pelo
  arreglar uñas rotas
  chispas de chocolate
  smoke shop
  canela
  mofongo con delivery
  barbería sin cita abierta ahora
  La Chispa
  clase de pintura para niños en casa
  trabajo de limpieza de casas
  apartamento en renta con agua caliente
  puerto rico
  gas station
  clean title cars
  tacos de birria en la casa
  dentista que acepte Medicaid
  luces para fiesta`).map(([f]) => f);

async function servidor() {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect(); const q = (t, p) => C.query(t, p), visto = [];
  const DB = { db: () => ({ query: async (t, p) => { if (/from search_problems p/.test(t)) visto.push([t, p]); return q(t, p); } }) }, STUB = { 'apps/web/lib/db.ts': DB, 'apps/web/lib/solicitudes.ts': { LINE911: { es: 'L', en: 'L' } } };
  const nuevo = () => cargarApp('apps/web/lib/buscar-problema.ts', STUB), BU = cargarApp('apps/web/lib/buscar.ts', STUB), BP = cargarApp('apps/web/lib/buscar-platos.ts', STUB); // `nuevo`: sin lo que recuerda 60 s de cuántos hay
  const C0 = (await q(`select st_y(center::geometry) as lat, st_x(center::geometry) as lng from cities where id = 'hzl'`)).rows[0], punto = { ciudad: 'hzl', lat: Number(C0.lat), lng: Number(C0.lng), rad: 60 };
  const aparte = async (f) => { await q('savepoint a'); try { return await f(); } finally { await q('rollback to savepoint a'); } };
  try {
    await q('begin'); await q(`update categories set catalog_on = true, status = 'on', off_cities = '{}' where id = $1`, [CAT]);
    let P = nuevo(); const id = (r) => (r?.falta ?? r?.oficio)?.id ?? null;
    console.log('\nA · Del problema al oficio');
    ok(ES.length >= 25 && EN.length >= 15, `${ES.length} frases en español y ${EN.length} en inglés`);
    for (const [n, L] of [['español', ES], ['inglés', EN]]) {
      const mal = []; for (const [f, o] of L) { const r = await P.problema(f, 'hzl'); if (id(r) !== ID(o) || r.peligro) mal.push(`${f} → ${id(r)}`); }
      ok(!mal.length, `las ${L.length} en ${n} llegan a su oficio${mal.length ? ` (no: ${mal.join('; ')})` : ''}`);
    }
    const pel = []; for (const [f, k] of PELIGRO) { const r = await P.problema(f, 'hzl'); if (r?.peligro?.k !== k || !/^\/emergencia/.test(r.peligro.href ?? '') || !/911/.test(k === 'monoxido' ? r.peligro.linea.es + r.peligro.linea.en : '911')) pel.push(`${f} → ${JSON.stringify(r?.peligro)}`); }
    ok(!pel.length, `las ${PELIGRO.length} peligrosas traen el 911 y la urgencia${pel.length ? ` (no: ${pel.join('; ')})` : ''}`);
    const no = []; for (const f of OTRAS) { const r = await P.problema(f, 'hzl'); if (r) no.push(`${f} → ${r.peligro?.k ?? id(r)}`); }
    ok(!no.length, `las ${OTRAS.length} que son de otra cosa no van a Hogar${no.length ? ` (no: ${no.join('; ')})` : ''}`);
    ok((await P.problema('se me tapó el fregadero', 'hzl', 'NEG-AUTO')) === null, 'buscando dentro de otra categoría, no se mete');

    // Lo que ya encuentra entero otra categoría manda (como hoy); el oficio trae a sus negocios sin que nadie tenga el servicio ligado.
    await q(`update items set template_id = null where business_id in (select id from businesses where category_id = $1)`, [CAT]).catch(async (e) => { throw e; });
    const T = 'se me tapó el fregadero', E = await BU.entender(T), pr = await P.problema(T, 'hzl'), g = await BU.negocios(E, { punto, limite: 20, oficio: pr.oficio.id });
    ok(g.total >= 3 && !g.parcial && g.items.every((x) => x.cat === CAT && x.subs.includes(ID('03'))), `«${T}»: ${g.total} negocios de Destape de drenajes, sin ningún servicio ligado`);
    const auto = await BU.entender('cambio de aceite'), ra = await BU.negocios(auto, { punto }), pa = await BP.platos(auto, { punto });
    ok(!P.mandaProblema({ oficio: pr.oficio, falta: null, peligro: null }, ra, pa) && P.mandaProblema(pr, { parcial: true, items: ra.items }, { cats: {} }) && !P.mandaProblema(null, g, { cats: {} }), 'si lo escrito encuentra entero algo de otra categoría, manda la búsqueda de siempre');

    console.log('\nA2 · Sin oferta, y lo apagado');
    await aparte(async () => { await q(`update businesses set subcategory_ids = array_remove(subcategory_ids, $1) where subcategory_ids @> array[$1]`, [ID('03')]); const r = await nuevo().problema(T, 'hzl'); ok(r.falta?.id === ID('03') && r.oficio?.id === ID('02') && r.oficio.n > 0, 'sin Destape en la ciudad: dice que falta y ofrece Plomería, que también lo hace'); });
    await aparte(async () => { await q(`update businesses set status = 'hidden' where category_id = $1`, [CAT]).catch(async () => { throw new Error('estado'); }); const r = await nuevo().problema(T, 'hzl'); ok(r.falta?.id === ID('03') && r.oficio === null, 'sin ninguno de los dos: dice cuál falta, nada inventado'); });
    const apaga = [
      ['la subcategoría apagada', `update subcategories set status = 'off' where id in ('${ID('03')}', '${ID('02')}')`],
      ['la subcategoría bajo control de permiso', `insert into subcategory_controls (subcategory_id, control, license_need) values ('${ID('03')}', 'permiso', 'licencia'), ('${ID('02')}', 'permiso', 'licencia')`],
      ['la subcategoría bajo control de abogado', `insert into subcategory_controls (subcategory_id, control, reason) select x, 'abogado', '{"es":"Prueba","en":"Test"}' from unnest(array['${ID('03')}', '${ID('02')}']) x`],
      ['la categoría apagada', `update categories set status = 'off' where id = '${CAT}'`],
      ['la categoría apagada en la ciudad', `update categories set off_cities = '{hzl}' where id = '${CAT}'`],
      ['el catálogo de la categoría apagado', `update categories set catalog_on = false where id = '${CAT}'`],
      ['la regla apagada', `update search_problems set active = false where concepts @> '{fregadero,tapado}'`],
    ];
    for (const [que, s] of apaga) await aparte(async () => { await q(s); const N = nuevo(); ok((await N.problema(T, 'hzl')) === null, `con ${que}, no sale por su problema`); });
    await aparte(async () => { await q(`update subcategories set status = 'merged', merged_into = '${ID('02')}' where id = '${ID('03')}'`); ok((await nuevo().problema(T, 'hzl')).oficio?.id === ID('02'), 'fusionada en otra, lleva a la que quedó');
      await q(`update subcategories set status = 'merged', merged_into = '${ID('01')}' where id = '${ID('02')}'`); ok((await nuevo().problema(T, 'hzl')).oficio?.id === ID('01'), 'y si esa también se fusionó, a la última'); });
    await aparte(async () => { await q(apaga[4][1]); const r = await nuevo().problema('huele a gas', 'hzl'); ok(r?.peligro?.k === 'gas' && r.peligro.href === null && !r.oficio && !r.falta, 'el 911 sale aunque Hogar esté apagada en la ciudad; la urgencia y el oficio, no'); });

    console.log('\nB · La consulta');
    P = nuevo(); visto.length = 0; await P.problema('el fregadro de mi cosina esta tapado', 'hzl'); const [t, p] = visto[0];
    await q('set local enable_seqscan = off'); const plan = (await q(`explain ${t}`, p)).rows.map((x) => x['QUERY PLAN']).join('\n'); await q('set local enable_seqscan = on');
    ok(/search_problems_concepts_gin/.test(plan) && /search_problem_words_trgm/.test(plan) && /search_problem_words_pkey/.test(plan) && /search_vocab_word/.test(plan) && !/Seq Scan on (search_problems|search_problem_words|search_vocab)/.test(plan), 'cada tabla entra por su índice');
    const ms = []; for (const [f] of [...ES, ...EN, ...PELIGRO]) { const a = performance.now(); await P.problema(f, 'hzl'); ms.push(performance.now() - a); } ms.sort((a, b) => a - b);
    const med = ms[ms.length >> 1], p95 = ms[Math.floor(ms.length * 0.95)]; ok(med < 25 && p95 < 60, `una consulta por búsqueda: mediana ${med.toFixed(1)} ms, p95 ${p95.toFixed(1)} ms (presupuesto 25 y 60)`);

    console.log('\nC · «Avísame» de un oficio que falta');
    const ava = [], BA = cargarApp('apps/web/lib/canales/barrido.ts', { 'apps/web/lib/db.ts': { db: () => ({ query: q }) }, 'apps/web/lib/avisos.ts': { avisar: async (u, k, d, o) => { ava.push([u, k, d, o]); } } });
    const uid = (await q(`select id from users where phone = '+15705550122'`)).rows[0].id;
    const aid = (await q(`insert into search_alerts (user_id, city_id, query, filters, created_at) values ($1, 'hzl', 'Chimeneas', '{"cat":"hogar"}', now() - interval '1 day') returning id::text`, [uid])).rows[0].id;
    await q(`update businesses set created_at = now() where id = 'chimeneas-limpias'`); await BA.busquedas();
    ok(ava.some(([u, k, d, o]) => u === uid && k === 'busqueda_hay' && d.que === 'Chimeneas' && o.ref[1] === aid), 'cuando llega un negocio con ese oficio, la persona recibe su aviso');
  } finally { await q('rollback').catch(() => {}); await C.end(); }
}

const ON0 = sql(`select catalog_on from categories where id = '${CAT}'`), SUBS0 = sql(`select id || '|' || subcategory_ids::text from businesses where id in ('chimeneas-limpias', 'techos-reyes')`).split('\n').map((l) => l.split('|'));
let hecho = false; const volver = () => { if (hecho) return; hecho = true;
  sql(`update categories set catalog_on = ${ON0 === 't' || ON0 === 'true'} where id = '${CAT}'; ${SUBS0.map(([b, s]) => `update businesses set subcategory_ids = '${s}' where id = '${b}'`).join('; ')}; update search_alerts set removed_at = now() where query = 'Chimeneas' and removed_at is null`); };
process.on('exit', volver); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(130));

(async () => {
  await servidor();
  const b = await chromium.launch(), err = [];
  try {
    const TEL = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }, PC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
    const abrir = async (o, en) => { const c = await b.newContext(o); if (en) await c.addCookies([{ name: 'tl_lang', value: 'en', url: B }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); await p.goto(B + '/buscar'); return p; };
    const texto = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' '), vis = (l) => l.filter({ visible: true }).first();
    const api = (p, q) => p.evaluate(async (u) => (await fetch(u)).json(), `/api/buscar?q=${encodeURIComponent(q)}`), ir = (p, q) => p.goto(`${B}/buscar?q=${encodeURIComponent(q)}`);
    const cabe = async (p, m) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${m}: nada se sale de la pantalla`);
    const foto = async (p, n) => { await p.waitForTimeout(600); await p.screenshot({ path: `${OUT}problema-${n}.png` }); };

    console.log('\nD · Las demás categorías, iguales con el catálogo de Hogar encendido o apagado');
    const p0 = await abrir(PC, false), QS = ['mofongo', 'corte de pelo', 'cambio de aceite', 'dentista', 'techo de carro', 'luz de freno', 'gotera de aceite', 'limpieza dental', 'uñas', 'aroz'], foto0 = async () => { const o = {}; for (const x of QS) { const r = await api(p0, x); o[x] = JSON.stringify([r.filas.map((f) => [f.kind, f.parts.join(''), f.href]), r.total, r.peligro]); } return o; };
    sql(`update categories set catalog_on = false where id = '${CAT}'`); const antes = await foto0(), sin = await api(p0, 'se me tapó el fregadero');
    sql(`update categories set catalog_on = true where id = '${CAT}'`); const luego = await foto0(), dif = QS.filter((x) => antes[x] !== luego[x]);
    ok(!dif.length && QS.some((x) => JSON.parse(antes[x])[0].length), `${QS.length} búsquedas de otras categorías dan lo mismo${dif.length ? ` (no: ${dif})` : ''}`);
    ok(!sin.filas.some((f) => f.parts.join('') === 'Destape de drenajes'), 'apagado, el problema no lleva al oficio');

    sql(`update businesses set subcategory_ids = '{NEG-HOGAR-01}' where id = 'chimeneas-limpias'; update businesses set subcategory_ids = array_remove(subcategory_ids, 'NEG-HOGAR-24') where id = 'techos-reyes'`);
    let falta = false; for (let i = 0; i < 80 && !falta; i++) { const r = await api(p0, 'la chimenea esta tapada'); falta = r.filas.some((f) => f.kind === 'none' && f.parts.join('') === 'Chimeneas'); if (!falta) await p0.waitForTimeout(1000); }
    ok(falta, 'la sugerencia dice que de Chimeneas aún no hay'); await p0.context().close();

    for (const [n, o] of [['tel', TEL], ['pc', PC]]) for (const en of [false, true]) {
      const E = (a, z) => (en ? z : a), t = `${n}-${E('es', 'en')}`, p = await abrir(o, en);
      await ir(p, E('se me tapó el fregadero', 'my sink is clogged')); let x = await texto(p);
      ok(x.includes(E('Destape de drenajes', 'Drain & sewer')) && /Destapes El R[aá]pido|Destapes Express|Plomer[ií]a Rodr[ií]guez/i.test(x) && !x.includes(E('No encontramos', 'We found nothing')), `${t}: el oficio y sus negocios`); await cabe(p, t); await foto(p, `oferta-${t}`);
      await ir(p, E('las canaletas estan tapadas', 'gutters are clogged')); x = await texto(p);
      ok(x.includes(E('Canaletas en Hazleton', 'Gutters in Hazleton')) && x.includes(E('Techos', 'Roofing')) && /Techos y Canaletas Reyes/i.test(x), `${t}: sin Canaletas lo dice, y ofrece Techos`); await foto(p, `otro-oficio-${t}`);
      await ir(p, E('la chimenea esta tapada', 'my chimney is blocked')); x = await texto(p);
      ok(x.includes(E('Aún no hay Chimeneas en Hazleton', 'No Chimney service in Hazleton yet')) && !/ortograf|spelling/i.test(x), `${t}: sin ninguno, lo dice con el nombre del oficio`); await cabe(p, t); await foto(p, `sin-oferta-${t}`);
      ok((await vis(p.getByRole('button', { name: E('Recomienda un negocio', 'Recommend a business') })).count()) > 0, `${t}: y deja recomendar o pedir aviso`);
      await ir(p, E('huele a gas en la cocina', 'gas smell in the kitchen')); const nota = vis(p.locator('[data-screen-label="APP-BUSCAR · peligro"]')); await nota.waitFor();
      ok((await nota.innerText()).includes('911') && await p.evaluate(() => { const v = (e) => e && e.getClientRects().length ? e.getBoundingClientRect().top : Infinity; const N = [...document.querySelectorAll('[data-screen-label="APP-BUSCAR · peligro"]')].map(v), M = [...document.querySelectorAll('[data-negocio], [data-screen-label="APP-BUSCAR · sin resultados"]')].map(v); return Math.min(...N) < Math.min(...M); }), `${t}: el 911 va antes que cualquier negocio`); await cabe(p, t); await foto(p, `peligro-${t}`);
      if (!en) { await nota.getByRole('button', { name: 'Emergencia en casa' }).click(); await p.waitForURL(/\/emergencia/); await p.getByText(/911/).filter({ visible: true }).first().waitFor({ timeout: 15000 }).catch(() => {}); ok(/911/.test(await texto(p)), `${t}: y lleva a Emergencia en casa`); }
      // Sugerencias: en el teléfono, en la página; en la computadora, el desplegable del encabezado.
      if (n === 'tel') await p.goto(B + '/buscar');
      // En la app nueva no hay desplegable en la computadora: el buscador de arriba abre la página de Buscar y se escribe en su caja.
      const nueva = (await p.locator('[data-lc]').count()) > 0;
      if (n === 'pc') { await p.goto(B + '/negocios'); await p.waitForLoadState('networkidle').catch(() => {});
        if (nueva) { await vis(p.locator('[data-abre-buscar]')).click(); await p.waitForURL(/\/buscar/); }
        else { await vis(p.getByText(E('Buscar negocios', 'Search businesses'), { exact: false })).click(); await vis(p.locator('[data-screen-label="APP-BUSCAR · desplegable desktop"]')).waitFor(); } }
      if (n === 'tel' || nueva) await vis(p.locator('[data-foco="caja"]')).click(); await p.keyboard.type(E('chispas del enchufe', 'sparks from outlet'), { delay: 20 });
      await vis(p.locator('[data-screen-label="APP-BUSCAR · peligro"]')).waitFor({ timeout: 15000 }); ok((await texto(p)).includes(E('Electricista', 'Electrician')), `${t}: escribiendo, el 911 y el oficio`); await foto(p, `sugerencias-${t}`);
      await p.context().close();
    }

    const c = await b.newContext(TEL), p = await c.newPage(); await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+15705550122'`);
    await p.evaluate(async () => { const f = async (u, b) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(); const a = await f('/api/cuenta/codigo', { telefono: '5705550122' }); await f('/api/cuenta/verificar', { telefono: '5705550122', codigo: a.codigoPrueba }); });
    await ir(p, 'la chimenea esta tapada'); await vis(p.getByRole('button', { name: /Avísame/ })).click(); let al = ''; for (let i = 0; i < 40 && !al; i++) { al = sql(`select query || '|' || (filters->>'cat') from search_alerts where query = 'Chimeneas' and removed_at is null`); await p.waitForTimeout(250); }
    ok(al === 'Chimeneas|hogar', `«Avísame» guarda el oficio, no la frase (${al})`); await c.close();
    ok(!err.length, `sin errores en la página${err.length ? `: ${err[0]}` : ''}`);
  } finally { await b.close(); }
  console.log(`\nhogar-buscar-problema: ${bien} comprobaciones ✓`);
})().catch((e) => { console.error(e); process.exit(1); });
