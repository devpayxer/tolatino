// 23 dic · Seguridad · S-75 · La dirección se pregunta por POST, en el cuerpo, en un navegador de verdad y contra el servidor:
//   1. escribir una calle y «Usar mi ubicación» funcionan (teléfono y escritorio), y ninguna petición propia lleva en su dirección lo escrito ni el punto;
//   2. el cuerpo se revisa y tiene tope de tamaño;   3. el GET contesta sin sugerencias;   4. el tope de 120 por minuto sigue, por persona.
// Precondiciones propias: una calle inventada (source «dir75»), que se quita al final, y dos personas nuevas con teléfono 555 libre.
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const { entrarComo, telLibre } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B;
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const espera = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
const CALLE = 'Zorzalina St', LAT = 40.97321, LNG = -75.98765;
const limpiar = () => sql(`delete from geo_streets where source = 'dir75'; delete from geo_names where source = 'prueba' and name = '${CALLE}';`);

(async () => {
  limpiar();
  sql(`insert into geo_streets (name, norm, l_from, l_to, r_from, r_to, zip_l, zip_r, county, geom, state, place, source) values ('${CALLE}', dir_abrev('${CALLE}'), 101, 199, 100, 198, '18201', '18201', 'prueba',
        st_geomfromtext('LINESTRING(${LNG} ${LAT - 0.0006}, ${LNG} ${LAT + 0.0006})', 4326), 'PA', 'Hazleton', 'dir75');
       insert into geo_names (norm, name, zip, place, state, n, source, geom) values (dir_abrev('${CALLE}'), '${CALLE}', '18201', 'Hazleton', 'PA', 1, 'prueba', st_setsrid(st_point(${LNG}, ${LAT}), 4326)) on conflict (norm, zip) do nothing;`);
  const zip = sql(`insert into geo_zips (zip, state, place, geom) values ('18201', 'PA', 'Hazleton', st_setsrid(st_point(-75.9747, 40.9585), 4326)) on conflict (zip) do nothing returning zip`);
  const b = await chromium.launch(), abiertas = [];
  try {
    for (const V of [{ k: 'teléfono (390)', c: { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } } }, { k: 'escritorio (1360)', c: { viewport: { width: 1360, height: 900 } } }]) {
      console.log(`1 · Mis direcciones · ${V.k}`);
      const c = await b.newContext({ ...V.c, geolocation: { latitude: LAT, longitude: LNG }, permissions: ['geolocation'] }); abiertas.push(c);
      const p = await c.newPage(), pide = [], todas = [];
      const cuerpo = (r) => { try { return JSON.parse(r.postData() ?? 'null'); } catch { return null; } }, plana = (u) => { try { return decodeURIComponent(u); } catch { return u; } };
      p.on('request', (r) => { todas.push(plana(r.url())); if (/\/api\/direcciones/.test(r.url())) pide.push({ m: r.method(), u: r.url(), b: cuerpo(r) }); });
      await entrarComo(p, telLibre(), { nombre: 'Dora', apellido: 'Cuerpo' });
      await p.goto(B + '/cuenta/direcciones/nueva'); await p.locator('[data-pieza="direccion"]').waitFor();
      const caja = p.getByRole('combobox'), opc = p.locator('[data-pieza="sugerencias"] [role="option"]');
      await caja.pressSequentially('123 Zorza', { delay: 40 });
      ok(await espera(async () => (await opc.count()) > 0) && /123 Zorzalina St/.test(await opc.first().innerText()), 'escribir la calle da su sugerencia');
      ok(pide.length > 0 && pide.some((x) => x.b?.q === '123 Zorza'), 'lo escrito va en el cuerpo');
      await p.goto(B + '/cuenta/direcciones/nueva'); await p.locator('[data-accion="mi-ubicacion"]').click();
      ok(await espera(async () => /^\d+ Zorzalina St$/.test(await caja.inputValue())), `«Usar mi ubicación» da la dirección (${await caja.inputValue()})`);
      ok(pide.some((x) => x.b?.inversa?.[0] === LAT && x.b.inversa[1] === LNG), 'el punto va en el cuerpo');
      ok(pide.every((x) => x.m === 'POST' && new URL(x.u).pathname === '/api/direcciones' && !new URL(x.u).search), `las ${pide.length} preguntas son POST y su dirección no lleva nada`);
      const malas = todas.filter((u) => /zorza|40\.973|75\.987/i.test(u));
      ok(!malas.length, `ninguna de las ${todas.length} peticiones de la página lleva lo escrito ni el punto en su dirección${malas.length ? ` (${malas[0]})` : ''}`);
    }
    const p = abiertas[0].pages()[0];
    const manda = (cuerpo, crudo = false) => p.evaluate(async ([c, k]) => { const r = await fetch('/api/direcciones', { method: 'POST', headers: { 'content-type': 'application/json' }, body: k ? c : JSON.stringify(c) }); return { s: r.status, j: await r.json().catch(() => null) }; }, [cuerpo, crudo]);

    console.log('2 · El cuerpo');
    for (const [x, q] of [['{', 'JSON roto'], ['[]', 'una lista'], ['null', 'nada'], ['{}', 'sin texto'], ['{"q":5}', 'el texto es un número'], ['{"inversa":["40.9","-75.9"]}', 'el punto en textos'], ['{"inversa":[91,0]}', 'el punto fuera del mapa'], ['{"inversa":null}', 'el punto vacío']]) ok((await manda(x, true)).s === 400, `${q}: 400`);
    ok((await manda({ q: 'x'.repeat(2000) })).s === 413, 'más de 1 KB: 413');
    const conPunto = await manda({ q: '123 Zorza', centro: [LAT, LNG] }), raro = await manda({ q: '123 Zorza', centro: ['a', 1] });
    ok(conPunto.s === 200 && conPunto.j.items[0]?.calle === '123 Zorzalina St' && raro.s === 200 && raro.j.items.length > 0, 'con el punto de la pantalla, y con uno raro (se usa la ciudad): contesta');

    console.log('3 · Las pantallas de antes');
    const viejo = await p.evaluate(async () => { const r = await fetch('/api/direcciones?q=123%20Zorza'); return { s: r.status, j: await r.json() }; });
    ok(viejo.s === 200 && Array.isArray(viejo.j.items) && !viejo.j.items.length && viejo.j.item === null, 'el GET contesta 200, sin sugerencias');

    console.log('4 · El tope');
    // En una ventana nueva: las preguntas de arriba son de la misma persona y también cuentan en la suya.
    await new Promise((r) => setTimeout(r, 60200 - (Date.now() % 60000))); // ESPERA-FIJA: el tope se cuenta por minuto del reloj de verdad; se espera al siguiente
    const codigos = await p.evaluate(async () => { const s = []; for (let i = 0; i < 13; i++) s.push(...await Promise.all(Array.from({ length: 10 }, async () => (await fetch('/api/direcciones', { method: 'POST', body: '{"q":"zz"}' })).status))); return s; });
    const bien = codigos.filter((x) => x === 200).length;
    ok(bien === 120 && codigos.filter((x) => x === 429).length === 10, `130 seguidas en un minuto: 120 pasan y 10 no (${bien})`);
    ok((await abiertas[1].pages()[0].evaluate(async () => (await fetch('/api/direcciones', { method: 'POST', body: '{"q":"zz"}' })).status)) === 200, 'otra persona sigue pudiendo');
  } finally {
    for (const c of abiertas) await c.close().catch(() => {});
    await b.close(); limpiar(); if (zip) sql(`delete from geo_zips where zip = '18201' and place = 'Hazleton'`);
  }
  console.log(`\nOK dir-en-el-cuerpo · ${n} ✓`);
})().catch((e) => { console.error(e); try { limpiar(); } catch { /* nada */ } process.exit(1); });
