// GUA-1 · Lo que el editor de un servicio de Auto y Hogar ofrece es lo que se guarda, por la pantalla, en teléfono y computadora: elegir, guardar, recargar y leer lo mismo.
//   1. Especialidad que siempre va a domicilio: sale solo «Vas donde está el carro», ya puesto y con su porqué. La que es de taller no la ofrece. La que deja elegir ofrece las cuatro.
//   2. Cambiar de especialidad en el mismo editor pone las opciones al día. 3. El servidor sigue mandando (por la acción).
//   4. Un servicio viejo guardado con otra opción se abre, dice lo que tiene y al guardar queda lo que se ve.
//   5. Lo que antes se perdía al guardar sin decirlo: un rango a medias o al revés, un extra sin nombre, los extras al pasar a grúa y el «según la medida» al dejar de ser por goma.
//   6. «Solo sin cita» no se ofrece ni se guarda donde el que va es el negocio. 7. El inglés que el editor no enseña: intacto si no se tocó el español, fuera si cambió.
//   8. Lo mismo en los demás editores que no lo enseñan: opciones, «no incluye» y listas de Servicios, la comida de Evento privado y los boletos, vestimenta y «antes de ir» de un evento.
// Uso: node pruebas/e2e/gua1-donde.cjs (base y app arriba). Capturas en CAP_DIR (o PRUEBAS_SALIDA). PARTES=especialidad,viejo,perdia,servidor corre solo esas. Deja la base como estaba (salvo la auditoría, de solo inserción).
const { chromium } = require('playwright');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, ok, accion, idDe, malo, bien, B, ENT } = X;
const OUT = process.env.CAP_DIR ? process.env.CAP_DIR + '/' : ENT.OUT;
const ESPERA = 'Espera en el taller', DEJA = 'Lo deja', AMBOS = 'Elige: espera o lo deja', DOM = 'Vas donde está el carro', TODAS = [ESPERA, DEJA, AMBOS, DOM];
const REQ = 'NEG-AUTO-02', NO = 'NEG-AUTO-01', OPT = 'NEG-AUTO-19';
const PORQUE_REQ = 'Esta especialidad siempre va donde está el carro: no hay otra opción.', PORQUE_NO = 'Esta especialidad no se hace a domicilio.';
const PARTES = (process.env.PARTES || 'especialidad,viejo,perdia,sincita,ingles,clase,servidor').split(','), toca = (k) => PARTES.includes(k);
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
      ok(await hayTexto(p, /el rango, desde y hasta/) && await boton(p, 'Guardar').isDisabled(), 'un rango a medias no deja guardar y lo dice');
      await escribe(p, 'HASTA', '500'); ok(await hayTexto(p, /el rango, desde y hasta/) && await boton(p, 'Guardar').isDisabled(), 'al revés, tampoco');
      await escribe(p, 'HASTA', '1200'); await guarda(p); ok(col(h, `svc_attrs->>'rng'`) === '[90000, 120000]', 'completo, se guarda');
      await abre(p, H, `of:${h}`); ok(await (await campo(p, 'SUELE SALIR DESDE')).inputValue() === '900' && await (await campo(p, 'HASTA')).inputValue() === '1200', 'y se lee al recargar');
      }
      if (toca('sincita')) {
      console.log(`solo sin cita · ${l}`);
      const sw = () => p.getByRole('switch', { name: 'Solo sin cita' }).filter({ visible: true }), YA = /Estaba en «Solo sin cita»/, walk = (id) => col(id, `coalesce(svc_attrs->>'walk', 'no')`);
      const tocaSw = async () => { await p.waitForTimeout(700); await sw().first().click(); };
      const s1 = item(N, `Sin cita viejo ${l}`, 'fijo', 5000, { w: 'dom', walk: true }, REQ);
      await abre(p, N, `of:${s1}`); ok((await sw().count()) === 0 && await hayTexto(p, YA), 'a domicilio no se ofrece, y el que lo tenía lo dice'); await foto(p, `${l}-sincita-viejo`);
      await guarda(p); ok(walk(s1) === 'no', 'deja guardar sin tocar nada y se quita');
      await abre(p, N, `of:${s1}`); ok(!(await hayTexto(p, YA)) && (await sw().count()) === 0, 'al recargar ya no lo dice');
      const s2 = item(N, `Sin cita opt ${l}`, 'fijo', 5000, { w: 'espera' }, OPT);
      await abre(p, N, `of:${s2}`); await tocaSw(); await chip(p, DOM).first().click();
      ok((await sw().count()) === 0 && !(await hayTexto(p, YA)) && !(await hayTexto(p, /SIN BOOKING/)), 'al pasar a domicilio desaparece, sin aviso de algo que no estaba guardado');
      await boton(p, 'Descartar').click(); await abre(p, N, `of:${s2}`); await son(p, TODAS, ESPERA, '«Descartar» deja lo guardado'); ok(await sw().first().getAttribute('aria-checked') === 'false', 'con el interruptor apagado');
      await tocaSw(); await guarda(p); ok(walk(s2) === 'true', 'en el taller se sigue guardando');
      await abre(p, N, `of:${s2}`); await chip(p, DOM).first().click(); await guarda(p); ok(wDe(s2) === 'dom' && walk(s2) === 'no', 'y al cambiar a domicilio se quita');
      }
      if (toca('ingles')) {
      console.log(`el inglés que no se enseña · ${l}`);
      const par = (es, en) => ({ es, en }), pares = (id, k) => col(id, `(select string_agg((z->>'es') || '=' || (z->>'en'), ';' order by o) from jsonb_array_elements(svc_attrs->'${k}') with ordinality t(z, o))`);
      const ex = (id) => col(id, `(svc_attrs->'x'->0->'n'->>'es') || '=' || (svc_attrs->'x'->0->'n'->>'en')`);
      const g = item(N, `Con inglés ${l}`, 'fijo', 5000, { w: 'dom', inc: [par('Filtro nuevo', 'New filter'), par('Aceite sintético', 'Synthetic oil'), par('Revisión de frenos', 'Brake check')], no: [par('Discos', 'Rotors')], x: [{ n: par('Rotación', 'Rotation'), p: 1000, m: 10 }] }, REQ);
      const tres = 'Filtro nuevo=New filter;Aceite sintético=Synthetic oil;Revisión de frenos=Brake check';
      await abre(p, N, `of:${g}`); const b = p.getByRole('button', { name: 'Guardar', exact: true }).filter({ visible: true });
      ok((await b.count()) === 0 || await b.last().isDisabled(), 'recién abierto no hay nada que guardar');
      await escribe(p, 'LÍNEA 1', 'Otra cosa'); await boton(p, 'Descartar').click(); await abre(p, N, `of:${g}`); ok(await (await campo(p, 'LÍNEA 1')).inputValue() === 'Filtro nuevo', '«Descartar» deja lo guardado');
      await escribe(p, 'PRECIO', '60'); await guarda(p);
      ok(pares(g, 'inc') === tres && pares(g, 'no') === 'Discos=Rotors' && ex(g) === 'Rotación=Rotation', 'sin tocar el español, el inglés queda como estaba');
      await abre(p, N, `of:${g}`); await escribe(p, 'LÍNEA 2', 'Revisión de frenos'); await ver(p.getByRole('button', { name: 'Quitar la última', exact: true })).click(); await guarda(p);
      ok(pares(g, 'inc') === 'Filtro nuevo=New filter;Revisión de frenos=Brake check', `quitar una de en medio reescribiéndola: el inglés va con su texto (${pares(g, 'inc')})`);
      await abre(p, N, `of:${g}`); await escribe(p, 'LÍNEA 1', 'Filtro de aire'); await p.getByLabel('LÍNEA 1', { exact: true }).filter({ visible: true }).nth(1).fill('Pastillas'); await escribe(p, 'EXTRA 1', 'Balanceo'); await guarda(p);
      ok(pares(g, 'inc') === 'Filtro de aire=;Revisión de frenos=Brake check' && pares(g, 'no') === 'Pastillas=' && ex(g) === 'Balanceo=', 'donde cambió el español, el inglés viejo no se guarda');
      }
    }
    if (toca('clase')) {
      console.log('la misma clase en los demás editores');
      const p = Dora.p, espera = async (f, v) => { let z; for (let i = 0; i < 60; i++) { z = f(); if (z === v) break; await p.waitForTimeout(200); } return z === v ? '' : String(z); };
      const queda = async (q, f, v, m) => { await q.getByRole('button', { name: /^(Guardar|Guardar borrador|Enviar a revisión|Publicar evento)$/ }).filter({ visible: true }).last().click(); const mal = await espera(f, v); ok(!mal, `${m}${mal ? ` (${mal})` : ''}`); };
      const va = async (q, url, listo) => { await q.goto(B + url); await ver(q.getByText(listo, { exact: true })).waitFor({ timeout: 20000 }); };
      const seccion = (n) => sql(`insert into item_sections (business_id, module, name, sort) values ('${n.id}', 'svc', '{"es":"General","en":"General"}', 0) returning id`).split('\n')[0];
      const svc = (n, sec, k, a, opts) => sql(`insert into items (business_id, module, section_id, name, price_cents, svc_kind, duration_min, sell, svc_attrs, svc_opts) values ('${n.id}', 'svc', ${sec}, '{"es":"Paquete","en":"Package"}', 50000, '${k}', 60, true, '${JSON.stringify(a)}', '${JSON.stringify(opts)}') returning id`).split('\n')[0];
      const par = (es, en) => ({ es, en });

      const F = X.negocio('NEG-FIESTA', 'gua1fiesta', Dora), fi = svc(F, seccion(F), 'pack', { h: 4, inc: [par('Mesas', 'Tables'), par('Sillas', 'Chairs')] }, [{ t: par('Sabor', 'Flavor'), o: [{ n: par('Vainilla', 'Vanilla'), p: 0, m: 0 }, { n: par('Coco', 'Coconut'), p: 0, m: 0 }] }]);
      const fiesta = () => sql(`select (svc_opts->0->'t'->>'en') || '|' || (svc_opts->0->'o'->0->'n'->>'en') || '|' || (svc_opts->0->'o'->1->'n'->>'es') || '=' || (svc_opts->0->'o'->1->'n'->>'en') || '|' || (select string_agg((z->>'es') || '=' || (z->>'en'), ';' order by o) from jsonb_array_elements(svc_attrs->'inc') with ordinality t(z, o)) from items where id = ${fi}`);
      await va(p, `/panel/${F.id}/vendes/servicios?det=svc:${fi}`, 'OPCIONES · EL CLIENTE ELIGE UNA');
      await escribe(p, 'OPCIÓN 2', 'Fresa'); await escribe(p, 'LO QUE INCLUYE · UNO POR LÍNEA · OPCIONAL', 'Mesas\nManteles');
      await queda(p, fiesta, 'Flavor|Vanilla|Fresa=|Mesas=Tables;Manteles=Manteles', 'opciones y listas de un servicio: intacto lo que no cambió, fuera lo de otro texto');

      const R = X.negocio('NEG-PRO', 'gua1pro', Dora), pro = svc(R, seccion(R), 'fijo', { no: [par('Corte', 'Court')] }, []);
      const noPro = () => sql(`select (name->>'es') || '|' || (svc_attrs->'no'->0->>'es') || '=' || (svc_attrs->'no'->0->>'en') from items where id = ${pro}`), NOI = 'LO QUE NO INCLUYE · OPCIONAL';
      await va(p, `/panel/${R.id}/vendes/servicios?det=svc:${pro}`, 'EN TU PÁGINA'); await escribe(p, 'NOMBRE', 'Asesoría'); await queda(p, noPro, 'Asesoría|Corte=Court', '«no incluye» sin tocar: su inglés queda');
      await va(p, `/panel/${R.id}/vendes/servicios?det=svc:${pro}`, 'EN TU PÁGINA'); await escribe(p, NOI, 'Traducciones'); await queda(p, noPro, 'Asesoría|Traducciones=Traducciones', 'cambiado: no sale con el inglés de otra cosa');

      const V = X.negocio('NEG-FOOD', 'gua1evp', Dora); sql(`update businesses set modules_on = '{rsv}' where id = '${V.id}'`);
      sql(`insert into private_event_settings (business_id, city_id, areas, menus) select '${V.id}', 'hzl', areas, '[{"k":"m1","es":"Buffet","en":"Buffet EN","des":"Arroz","desEn":"Rice","cents":2600}]'::jsonb from private_event_settings where business_id = 'sabor-dominicano'`);
      const menu = () => sql(`select (menus->0->>'en') || '|' || (menus->0->>'des') || '=' || coalesce(menus->0->>'desEn', '') from private_event_settings where business_id = '${V.id}'`);
      try {
        const abreMenu = async () => { await va(p, `/panel/${V.id}?det=evp:aj`, 'MENÚS · PRECIO POR PERSONA'); await ver(p.getByText('Buffet', { exact: true })).click(); };
        await abreMenu(); await escribe(p, 'NOMBRE EN INGLÉS · OPCIONAL', 'Feast'); await queda(p, menu, 'Feast|Arroz=Rice', 'evento privado, sin tocar «qué trae»: su inglés queda');
        await abreMenu(); await escribe(p, 'QUÉ TRAE', 'Pasta'); await queda(p, menu, 'Feast|Pasta=', 'cambiado: el inglés viejo se va');
      } finally { sql(`delete from private_event_settings where business_id = '${V.id}'`); }

      const EV = sql(`insert into events overriding system value select (jsonb_populate_record(null::events, to_jsonb(e) || jsonb_build_object('id', (select max(id) + 1000 from events), 'slug', 'gua1-ingles-' || (select count(*) from events), 'status', 'draft', 'dress_code', '{"es":"Elegante","en":"Smart"}'::jsonb, 'before_you_go', '[{"es":"Trae tu ID","en":"Bring your ID"}]'::jsonb))).* from events e where e.business_id = 'la-terraza-night' and e.status = 'draft' order by e.id limit 1 returning id`).split('\n')[0];
      try {
        const tn = await (await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage(); tn.on('pageerror', (e) => errores.push(e.message));
        await X.entrar(tn, '5705550366'); // el dueño de La Terraza en la semilla
        await va(tn, `/panel/la-terraza-night/eventos?det=evt:edit:${EV}`, 'NOMBRE Y DESCRIPCIÓN');
        const [fc] = await Promise.all([tn.waitForEvent('filechooser'), tn.getByRole('button', { name: 'Subir cartel' }).filter({ visible: true }).first().click()]); // la copia nace sin cartel
        await fc.setFiles(ENT.rec('fotos') + '/portada.jpg'); for (let i = 0; i < 40 && (await hayTexto(tn, /falta: el cartel/)); i++) await tn.waitForTimeout(300);
        await tn.getByLabel('NOMBRE', { exact: true }).filter({ visible: true }).nth(1).fill('Preventa');
        await escribe(tn, 'VESTIMENTA · OPCIONAL', 'Casual'); await escribe(tn, 'LÍNEA 1 · VACÍA NO SALE', 'Llega temprano');
        const evt = () => sql(`select concat_ws('|', tickets_cfg->0->'n'->>'es', tickets_cfg->0->'n'->>'en', tickets_cfg->1->'n'->>'en', tickets_cfg->1->'s'->>'en', dress_code->>'en', before_you_go->0->>'en') from events where id = ${EV}`);
        await queda(tn, evt, 'Preventa||VIP · Fast lane|Skip the line and VIP area||', 'evento: boleto, vestimenta y «antes de ir» cambiados pierden su inglés viejo; el boleto que no se tocó lo conserva');
      } finally { // un evento no se borra: se cancela
        sql(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancel_reason = 'prueba', hidden_at = null, hidden_by = null, hidden_reason = null, pending = null, pending_status = null, pending_at = null, pending_note = null where id = ${EV}`);
        sql(`update queue_items set status = 'decided', decision = 'prueba', decided_at = now() where status = 'open' and queue = 'evt' and subject_id = '${EV}'`);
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
    // Lo de esta prueba no queda a la venta: otra que mire «los negocios de la categoría» (fiestas-sin-cambios) lo contaría como de verdad.
    sql(`update items set removed_at = now(), sell = false where business_id like 'cn-gua1%' and removed_at is null`);
    X.limpiar(); await br.close();
  }
  console.log('gua1-donde ✓'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
