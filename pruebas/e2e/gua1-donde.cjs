// GUA-1 · Lo que el editor de un servicio de Auto y Hogar ofrece es lo que se guarda, por la pantalla, en teléfono y computadora: elegir, guardar, recargar y leer lo mismo.
//   1. Especialidad que siempre va a domicilio: sale solo «Vas donde está el carro», ya puesto y con su porqué. La que es de taller no la ofrece. La que deja elegir ofrece las cuatro.
//   2. Cambiar de especialidad en el mismo editor pone las opciones al día. 3. El servidor sigue mandando (por la acción).
//   4. Un servicio viejo guardado con otra opción se abre, dice lo que tiene y al guardar queda lo que se ve.
//   5. Lo que antes se perdía al guardar sin decirlo: un rango a medias o al revés, un extra sin nombre, los extras al pasar a grúa y el «según la medida» al dejar de ser por goma.
// Uso: node pruebas/e2e/gua1-donde.cjs (base y app arriba). Capturas en CAP_DIR (o PRUEBAS_SALIDA). PARTES=especialidad,viejo,perdia,servidor corre solo esas. Deja la base como estaba (salvo la auditoría, de solo inserción).
const { chromium } = require('playwright');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, ok, accion, idDe, malo, bien, B, ENT } = X;
const OUT = process.env.CAP_DIR ? process.env.CAP_DIR + '/' : ENT.OUT;
const ESPERA = 'Espera en el taller', DEJA = 'Lo deja', AMBOS = 'Elige: espera o lo deja', DOM = 'Vas donde está el carro', TODAS = [ESPERA, DEJA, AMBOS, DOM];
const REQ = 'NEG-AUTO-02', NO = 'NEG-AUTO-01', OPT = 'NEG-AUTO-19';
const PORQUE_REQ = 'Esta especialidad siempre va donde está el carro: no hay otra opción.', PORQUE_NO = 'Esta especialidad no se hace a domicilio.';
const PARTES = (process.env.PARTES || 'especialidad,viejo,perdia,servidor').split(','), toca = (k) => PARTES.includes(k);
const nombreDe = (s) => sql(`select name->>'es' from subcategories where id = '${s}'`);

(async () => {
  const br = await chromium.launch(), errores = [], cats = sql(`select string_agg(id, ',') from categories where id in ('NEG-AUTO','NEG-HOGAR') and not catalog_on`);
  try {
    sql(`update categories set catalog_on = true where id in ('NEG-AUTO','NEG-HOGAR')`);
    const Dora = await X.persona(br, 'Dora');
    const pc = await (await br.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage(); await X.entrar(pc, Dora.tel);
    for (const p of [Dora.p, pc]) p.on('pageerror', (e) => errores.push(e.message));
    const N = X.negocio('NEG-AUTO', 'gua1auto', Dora), H = X.negocio('NEG-HOGAR', 'gua1hogar', Dora);
    sql(`update businesses set subcategory_ids = '{${REQ},${NO},${OPT}}' where id = '${N.id}'`);
    const SEC = {}; for (const n of [N, H]) SEC[n.id] = sql(`insert into item_sections (business_id, module, name, sort) values ('${n.id}', 'svc', '{"es":"Taller","en":"Shop"}', 0) returning id`).split('\n')[0];
    const item = (n, nom, k, cents, a, sub) => sql(`insert into items (business_id, module, section_id, name, price_cents, svc_kind, duration_min, sell, svc_attrs, subcategory_id) values ('${n.id}', 'svc', ${SEC[n.id]}, '{"es":"${nom}","en":""}', ${cents}, '${k}', 60, true, '${JSON.stringify(a)}', ${sub ? `'${sub}'` : 'null'}) returning id`).split('\n')[0];
    const col = (id, que) => sql(`select ${que} from items where id = ${id}`), wDe = (id) => col(id, `svc_attrs->>'w'`);
    const porNombre = (n, nom) => sql(`select id from items where business_id = '${n.id}' and name->>'es' = '${nom}' and removed_at is null`);

    const ver = (l) => l.filter({ visible: true }).first();
    const hayTexto = async (p, t) => (await p.getByText(t).filter({ visible: true }).count()) > 0;
    const chip = (p, t) => p.getByRole('button', { name: t, exact: true }).filter({ visible: true });
    const abre = async (p, n, det) => { await p.goto(B + `/panel/${n.id}/vendes/servicios?det=${encodeURIComponent(det)}`); await ver(p.getByText('CÓMO LO COBRAS', { exact: true })).waitFor({ timeout: 20000 }); };
    // Las opciones de «EL CLIENTE» que se ofrecen y la que está puesta.
    const donde = async (p) => { const hay = [], puesto = []; for (const t of TODAS) if (await chip(p, t).count()) { hay.push(t); if (await chip(p, t).first().getAttribute('aria-pressed') === 'true') puesto.push(t); } return `${hay.join(' / ')} → ${puesto.join(' / ')}`; };
    const son = async (p, hay, puesto, m) => { const q = `${hay.join(' / ')} → ${puesto}`; let v; for (let i = 0; i < 20; i++) { v = await donde(p); if (v === q) break; await p.waitForTimeout(150); } ok(v === q, `${m} (${v})`); };
    const boton = (p, t) => p.getByRole('button', { name: t, exact: true }).filter({ visible: true }).last();
    const guarda = async (p, t = 'Guardar') => { await boton(p, t).click(); await ver(p.getByText('Guardado · el cliente ya lo ve así.', { exact: true })).waitFor({ timeout: 15000 }); await p.waitForTimeout(300); };
    const campo = async (p, rotulo) => { const c = ver(p.getByLabel(rotulo, { exact: true })); await c.waitFor({ timeout: 10000 }); return c; };
    const escribe = async (p, rotulo, v) => (await campo(p, rotulo)).fill(v);
    const foto = async (p, k) => { await chip(p, DOM).first().scrollIntoViewIfNeeded().catch(() => {}); await p.evaluate(() => window.scrollBy(0, 0)); await p.waitForTimeout(500); await p.screenshot({ path: OUT + `${k}.png` }); };

    for (const [l, p] of [['tel', Dora.p], ['pc', pc]]) {
      if (toca('especialidad')) {
      console.log(`especialidad · ${l}`);
      const nom = `Nuevo ${l}`;
      await abre(p, N, 'of:new');
      await son(p, [DOM], DOM, 'nuevo en una especialidad a domicilio: solo esa opción, ya puesta'); ok(await hayTexto(p, PORQUE_REQ), 'y dice por qué');
      await chip(p, nombreDe(NO)).first().click(); await son(p, [ESPERA, DEJA, AMBOS], ESPERA, 'al cambiar a una de taller, «a domicilio» desaparece y queda una que sí se puede');
      await chip(p, ESPERA).first().click(); await chip(p, nombreDe(OPT)).first().click(); await son(p, TODAS, ESPERA, 'una que deja elegir ofrece las cuatro');
      await chip(p, DOM).first().click(); await chip(p, nombreDe(NO)).first().click(); await son(p, [ESPERA, DEJA, AMBOS], ESPERA, 'lo elegido deja de ser imposible al cambiar de especialidad');
      await chip(p, nombreDe(REQ)).first().click(); await son(p, [DOM], DOM, 'y de vuelta a domicilio');
      await escribe(p, 'NOMBRE', `${nom} req`); await guarda(p, 'Agregar');
      const r = porNombre(N, `${nom} req`); ok(wDe(r) === 'dom', 'a domicilio: se guarda a domicilio');
      await abre(p, N, `of:${r}`); await son(p, [DOM], DOM, 'al recargar se lee lo mismo'); ok(await hayTexto(p, PORQUE_REQ) && !(await hayTexto(p, /Hoy está guardado como/)), 'con su porqué y sin aviso de cambio'); await foto(p, `${l}-req`);

      await abre(p, N, 'of:new'); await chip(p, nombreDe(NO)).first().click(); await chip(p, DEJA).first().click(); await escribe(p, 'NOMBRE', `${nom} no`); await guarda(p, 'Agregar');
      const n = porNombre(N, `${nom} no`); ok(wDe(n) === 'deja', 'de taller: «Lo deja» se guarda');
      await abre(p, N, `of:${n}`); await son(p, [ESPERA, DEJA, AMBOS], DEJA, 'al recargar se lee lo mismo');

      await abre(p, N, 'of:new'); await chip(p, nombreDe(OPT)).first().click(); await chip(p, DOM).first().click(); await escribe(p, 'NOMBRE', `${nom} opt`); await guarda(p, 'Agregar');
      const o = porNombre(N, `${nom} opt`); ok(wDe(o) === 'dom', 'a elegir: «a domicilio» se guarda');
      await abre(p, N, `of:${o}`); await son(p, TODAS, DOM, 'al recargar se lee lo mismo'); ok(!(await hayTexto(p, PORQUE_REQ)) && !(await hayTexto(p, PORQUE_NO)), 'sin nota: aquí elige el negocio'); await foto(p, `${l}-opt`);
      await chip(p, AMBOS).first().click(); await guarda(p); ok(wDe(o) === 'ambos', 'cambiarlo también se guarda');
      await abre(p, N, `of:${o}`); await son(p, TODAS, AMBOS, 'y se lee igual');
      }
      if (toca('viejo')) {
      console.log(`servicio viejo · ${l}`);
      const v1 = item(N, `Viejo req ${l}`, 'fijo', 5000, { w: 'espera' }, REQ);
      await abre(p, N, `of:${v1}`); await son(p, [DOM], DOM, 'guardado en el taller y es a domicilio: se abre y enseña lo que va a quedar');
      ok(await hayTexto(p, `Hoy está guardado como «${ESPERA}». Al guardar queda «${DOM}».`), 'dice lo que tiene y en qué queda'); ok(wDe(v1) === 'espera', 'abrirlo no lo cambia'); await foto(p, `${l}-viejo-req`);
      await guarda(p); ok(wDe(v1) === 'dom', 'al guardar (sin tocar nada) queda lo que se veía');
      await abre(p, N, `of:${v1}`); ok(!(await hayTexto(p, /Hoy está guardado como/)), 'y al recargar ya no hay aviso');
      const v2 = item(N, `Viejo no ${l}`, 'fijo', 5000, { w: 'dom' }, NO);
      await abre(p, N, `of:${v2}`); await son(p, [ESPERA, DEJA, AMBOS], ESPERA, 'guardado a domicilio en una de taller: no la ofrece'); ok(await hayTexto(p, PORQUE_NO) && await hayTexto(p, `Hoy está guardado como «${DOM}». Al guardar queda «${ESPERA}».`), 'lo explica');
      await chip(p, DEJA).first().click(); await guarda(p); ok(wDe(v2) === 'deja', 'queda lo que se eligió');
      }
      if (toca('perdia')) {
      console.log(`lo que se perdía · ${l}`);
      const x = item(N, `Con extra ${l}`, 'fijo', 5000, { w: 'dom' }, REQ);
      await abre(p, N, `of:${x}`); await ver(p.getByRole('button', { name: 'Agregar extra' })).click();
      ok(await hayTexto(p, /el nombre de cada extra/) && await boton(p, 'Guardar').isDisabled(), 'un extra sin nombre no deja guardar y lo dice');
      await escribe(p, 'EXTRA 1', 'Filtro'); await guarda(p); ok(col(x, `svc_attrs->'x'->0->'n'->>'es'`) === 'Filtro', 'con nombre, se guarda');
      await abre(p, N, `of:${x}`); ok(await (await campo(p, 'EXTRA 1')).inputValue() === 'Filtro', 'y se lee al recargar');
      await ver(p.getByText('Se llama · grúa', { exact: true })).click(); ok(await hayTexto(p, 'Los extras no van con esta forma de cobrar: al guardar se quitan.'), 'pasar a grúa avisa que los extras se quitan');

      const g = item(N, `Por medida ${l}`, 'goma', 2000, { w: 'espera', pm: true }, null);
      await abre(p, N, `of:${g}`); ok(await hayTexto(p, /El precio depende de la medida/), 'según la medida: lo dice');
      await chip(p, 'Por eje').first().click(); ok(await hayTexto(p, /el precio deja de depender de la medida/) && !(await hayTexto(p, /El precio depende de la medida/)), 'al dejar de ser por goma avisa que deja de depender');
      await guarda(p); ok(col(g, `coalesce(svc_attrs->>'pm', 'no') || '|' || (svc_attrs->>'per')`) === 'no|eje', 'y eso es lo que queda');

      const h = item(H, `Presupuesto ${l}`, 'pres', 4000, {}, null);
      await abre(p, H, `of:${h}`); await escribe(p, 'SUELE SALIR DESDE', '900');
      ok(await hayTexto(p, /el rango completo/) && await boton(p, 'Guardar').isDisabled(), 'un rango a medias no deja guardar y lo dice');
      await escribe(p, 'HASTA', '500'); ok(await hayTexto(p, /el rango completo/) && await boton(p, 'Guardar').isDisabled(), 'al revés, tampoco');
      await escribe(p, 'HASTA', '1200'); await guarda(p); ok(col(h, `svc_attrs->>'rng'`) === '[90000, 120000]', 'completo, se guarda');
      await abre(p, H, `of:${h}`); ok(await (await campo(p, 'SUELE SALIR DESDE')).inputValue() === '900' && await (await campo(p, 'HASTA')).inputValue() === '1200', 'y se lee al recargar');
      }
    }
    if (toca('servidor')) {

    console.log('el servidor sigue mandando');
    const G = idDe('oficioGuardar', 'acciones-oficios'), forma = (sub, w, o = {}) => ({ name: `Accion ${sub}`, en: '', desc: '', descEn: '', sec: SEC[N.id], newSec: '', k: 'fijo', cents: 5000, dur: 60, a: { w }, foto: null, visible: true, subcategory_id: sub, ...o });
    await abre(Dora.p, N, 'of:new');
    malo(await accion(Dora.p, G, [N.id, 'new', forma(NO, 'dom')]), /no se hace a domicilio/, 'a domicilio en una de taller se rechaza');
    bien(await accion(Dora.p, G, [N.id, 'new', forma(REQ, 'espera')]), 'en una a domicilio'); ok(wDe(porNombre(N, `Accion ${REQ}`)) === 'dom', 'en una a domicilio queda a domicilio, pida lo que pida');
    const hf = (rng) => forma(null, undefined, { name: 'Accion rango', k: 'pres', cents: 0, a: { rng }, sec: SEC[H.id] });
    malo(await accion(Dora.p, G, [H.id, 'new', hf([90000, 50000])]), /desde y hasta/, 'un rango al revés se rechaza, no se descarta');
    }
    ok(errores.length === 0, `sin errores de la página (${errores.join(' · ')})`);
  } finally {
    if (cats) sql(`update categories set catalog_on = false where id in (${cats.split(',').map((c) => `'${c}'`).join(',')})`);
    X.limpiar(); await br.close();
  }
  console.log('gua1-donde ✓'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
