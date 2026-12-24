// 22 dic (catálogo abierto, CA-5; plan docs/diseno/plan/catalogo-abierto.md, regla 5 de su lista y cambios 1, 2, 16 y 18) · El alta y los sugeridos
// del panel con filas REALES para cualquier categoría con catalog_on, no solo Auto. Esta prueba enciende SOLO para sí una categoría de servicios
// (NEG-SALUD, pruebas/catalogo/prueba.json) y una de productos (NEG-MERC, pruebas/catalogo/pruebaproductos.json), con sus perfiles y plantillas
// cargados por scripts/catalogo/generar.mjs --fuente … --sql (nunca una migración), y al final lo devuelve todo como estaba.
//   1. Salud por la pantalla (teléfono): D1 con los sugeridos de sus subcategorías; al publicar, filas reales (svc y shop) con subcategoría y
//      plantilla, sin precio y sin vender; ni una visible (SERVICIO_VIVO, PRODUCTO_MERCADO_VIVO) ni en la ficha; sin JSON; auditada; doble toque = un negocio.
//   2. Mercados (productos) por la acción publicar con el borrador real y una plantilla AJENA metida a mano: solo se crean las suyas (unidad y shop_kind).
//   3. Panel: «Pon el precio» y «Sugeridos para tu negocio»; «Agregar» crea la fila sin precio, dos toques = una fila, una plantilla ajena se rechaza.
//   4. Con precio sí sale (servicio en la ficha; producto cumple PRODUCTO_MERCADO_VIVO).  5. Una categoría apagada (Belleza) sigue con el JSON.
//   Arreglos de la revisión de CA-5: lo propio del alta (escrito a mano, sin plantilla) va con su subcategoría, a $0 no sale ni se puede vender
//   (0522) y pide su precio; una forma que solo puede ser gratis (Salud «free») ni se sugiere ni se agrega (nunca tendría precio).
// Capturas: docs/capturas/catalogo-abierto/alta-{tel,esc}-*.png. Uso: node pruebas/correr.mjs alta-catalogo
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const fs = require('fs'); const { execSync } = require('child_process');
const { telLibre, medios, sql, publicarBarberia } = require('../lib/negocio-nuevo.cjs');
const VP = require('../lib/ts-servidor.cjs').cargar('apps/web/lib/visible-publico.ts');
const B = ENT.B, FP = ENT.rec('fotos') + '/', R = ENT.RAIZ;
const OUT = R + '/docs/capturas/catalogo-abierto/'; fs.mkdirSync(OUT, { recursive: true });
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const idDe = (nombre, archivo) => {
  const M = JSON.parse(fs.readFileSync(R + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node;
  const e = Object.entries(M).find(([, v]) => v.exportedName === nombre && (!archivo || JSON.stringify(v).includes(archivo)));
  if (!e) throw new Error('acción sin id: ' + nombre); return e[0];
};
const accion = async (p, id, args) => {
  const r = await p.evaluate(async ([id, args]) => { const x = await fetch(location.pathname + location.search, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) }); return x.text(); }, [id, args]);
  const l = r.split('\n').find((x) => /^1:/.test(x));
  try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; }
};
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const foto = async (p, nombre, sel) => { if (sel) await p.locator(sel).first().evaluate((e) => e.scrollIntoView({ block: 'start' })).catch(() => {}); await p.waitForTimeout(400); await p.screenshot({ path: OUT + nombre + '.png' }); };
const seguir = (p) => p.getByText('Seguir', { exact: true }).last().click();
const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, ESC = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 };
const CATS = ['NEG-SALUD', 'NEG-MERC'], SUBS_J = ['NEG-SALUD-01', 'NEG-SALUD-02', 'NEG-SALUD-16', 'NEG-MERC-04', 'NEG-MERC-01'];
const lista = (q) => sql(q).split('\n').filter(Boolean);

// Hasta D1 por la pantalla: categoría (tile o «Todas»), subcategorías y las preguntas de C1 respondidas con la primera opción (como publicarBarberia).
async function hastaD1(p, tel, cat, subs, nombre) {
  await p.goto(B + '/publica'); await p.getByText('Publica tu negocio en 5 minutos').waitFor();
  await p.getByPlaceholder('(570) 555-0134').fill(tel); await p.getByText('Enviarme el código').click();
  const cod = await p.locator('[data-modo-pruebas] b').textContent({ timeout: 8000 });
  await p.getByPlaceholder('······').fill(cod.trim()); await p.getByText('Verificar').click();
  await p.getByText('¿Cómo te llamas?').waitFor();
  await p.getByPlaceholder('Rafael').fill('Lucía'); await p.getByPlaceholder('Núñez').fill('Prueba'); await seguir(p);
  await p.getByText('¿Qué tipo de negocio tienes?').waitFor({ timeout: 10000 });
  if (!(await p.getByText(cat, { exact: true }).count())) await p.getByText('Todas', { exact: true }).first().click();
  await p.getByText(cat, { exact: true }).first().click(); await p.locator('text=/¿QUÉ HACES/').waitFor({ timeout: 8000 });
  const B1 = '[data-screen-label="ONB-NEG-B1 · tu negocio"]';
  for (const s of subs) { const x = p.locator(`${B1} span:has-text("${s}")`).first(); if (!(await x.count())) await p.getByText(/^Ver (más|todas)/).first().click().catch(() => {}); await x.click(); }
  await p.getByPlaceholder(/^Ej\.: /).first().fill(nombre); await p.waitForTimeout(700);
  await seguir(p);
  await p.locator('[data-screen-label^="ONB-NEG-C1"], [data-screen-label^="ONB-NEG-D1"]').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(300);
  for (let i = 0; i < 6; i++) {
    if (!(await p.locator('text=RESPONDE LO QUE FALTA').count())) break;
    const grupos = p.locator('[data-screen-label^="ONB-NEG-C1"]').first().locator(':scope > div'); const n = await grupos.count();
    for (let g = 0; g < n; g++) { const opc = grupos.nth(g).locator('div[role=button], span[style*="border-radius: 999px"], div[style*="cursor: pointer"]').first(); if (await opc.count()) await opc.click().catch(() => {}); await p.waitForTimeout(80); }
  }
  if (await p.locator('[data-screen-label^="ONB-NEG-C1"]').count()) await seguir(p);
  await p.locator('[data-screen-label^="ONB-NEG-D1"]').first().waitFor({ timeout: 20000 });
  await p.getByText('PRECIO DESPUÉS').first().waitFor({ timeout: 15000 });
}
// De D1 a F1 con fotos (sin publicar).
async function hastaF1(p) {
  await p.locator('button, span, div').filter({ hasText: /^Seguir( · .*)?$/ }).last().click(); await p.locator('[data-screen-label^="ONB-NEG-E1"]').first().waitFor({ timeout: 20000 });
  const dir = p.getByPlaceholder('312 N Wyoming St'); if (await dir.count()) await dir.fill('412 N Wyoming St');
  await p.waitForTimeout(500); await seguir(p); await p.waitForTimeout(900);
  await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']);
  await p.waitForFunction(() => document.querySelectorAll('[aria-label="Quitar foto"]').length === 2, null, { timeout: 20000 }); await p.waitForTimeout(1500);
}
const entrarEsc = async (br, tel) => {
  const e = await br.newContext(ESC); const q = await e.newPage();
  await q.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`);
  const a = await api(q, '/api/cuenta/codigo', { telefono: tel }); await api(q, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba });
  return { e, q };
};

(async () => {
  // ── 0 · La categoría de prueba: lo que había antes, se carga y se enciende SOLO para esta prueba ──
  const antes = { edad: sql(`select count(*) from catalog_age_ready where category_id = 'NEG-MERC'`) !== '0', on: lista(`select id || '=' || catalog_on from categories where id in ('NEG-SALUD', 'NEG-MERC')`),
    tpl: lista(`select id from service_templates where subcategory_id = any(array['${SUBS_J.join("','")}'])`),
    prof: lista(`select subcategory_id from subcategory_profiles where subcategory_id = any(array['${SUBS_J.join("','")}'])`),
    fam: lista(`select category_id || '|' || key from catalog_families where category_id in ('NEG-SALUD', 'NEG-MERC')`) };
  const negocios = [];
  // 1071 (DO-2) · Doctores ya trae sus sugeridos: los de estas subcategorías se apagan mientras corre la prueba, que carga los suyos, y se encienden al final.
  const propios = lista(`select id from service_templates where status = 'on' and subcategory_id = any(array['NEG-SALUD-01','NEG-SALUD-02','NEG-SALUD-16'])`);
  const enciende = (v) => { if (propios.length) sql(`update service_templates set status = '${v ? 'on' : 'off'}' where id in (${propios.join(',')})`); };
  enciende(false); process.on('exit', () => { try { enciende(true); } catch (e) { console.log('  ! limpieza:', String(e.message).split('\n')[0]); } });
  for (const f of ['pruebas/catalogo/prueba.json', 'pruebas/catalogo/pruebaproductos.json'])
    execSync(`node scripts/catalogo/generar.mjs --fuente ${f} --sql | docker exec -i ${ENT.DB} psql -q -v ON_ERROR_STOP=1 -U tolatino -d tolatino`, { cwd: R, stdio: ['pipe', 'pipe', 'pipe'] });
  sql(`insert into catalog_age_ready (category_id) values ('NEG-MERC') on conflict do nothing`); // 0577: Mercados ya trae sugeridos con edad; aquí no se prueba esa puerta
  sql(`update categories set catalog_on = true where id in ('NEG-SALUD', 'NEG-MERC')`);
  // Hallazgo 3 · Una plantilla de forma que solo puede ser gratis (Salud «free»), que el perfil admite: primera en el orden, para que saltara a la vista.
  sql(`update subcategory_profiles set kinds = array_append(kinds, 'free') where subcategory_id = 'NEG-SALUD-01' and not 'free' = any(kinds)`);
  sql(`insert into service_templates (subcategory_id, key, sort, name, svc_kind, duration_min) values ('NEG-SALUD-01', 'consulta_gratis_ca5', -1, '{"es": "Consulta gratis CA5", "en": "Free visit CA5"}', 'free', 30)`);
  const tplId = (key) => sql(`select id from service_templates where key = '${key}' and subcategory_id = any(array['${SUBS_J.join("','")}'])`);
  const br = await chromium.launch();
  try {
    // ── 1 · Salud (servicios y productos) por la pantalla, en el teléfono ──
    const ctx = await br.newContext(TEL); await medios(ctx); const p = await ctx.newPage();
    const tel = telLibre(), nombre = 'Clinica CA5 ' + tel.slice(-4);
    await hastaD1(p, tel, 'Doctores y Medicina', ['Medicina general', 'Clínica sin cita y urgencias'], nombre);
    await foto(p, 'alta-tel-1-sugeridos', '[data-screen-label^="ONB-NEG-D1"]');
    const D1 = p.locator('[data-screen-label="ONB-NEG-D1 · lo que vendes"]');
    const marcados = await D1.locator('[role=checkbox][aria-checked=true]').count();
    ok(marcados === 3, `D1: los sugeridos de la base (hasta 3 por subcategoría) salen marcados (${marcados})`);
    ok(await D1.getByText('Atención sin cita').count() > 0 && await D1.getByText('Consulta general').count() > 0, 'D1: los servicios de las plantillas, no la lista fija de datos.ts');
    ok(await D1.getByText('Consulta gratis CA5').count() > 0, 'D1: «gratis con tu seguro» se sugiere: desde DO-2 lleva su precio sin seguro, así que puede salir'); // antes el motor solo la admitía a $0 y nunca habría salido
    await hastaF1(p);
    await p.locator('text=/^Publicar · /').last().click();
    await p.getByText('PUBLICADA').first().waitFor({ timeout: 20000 });
    const id = sql(`select b.id from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`); negocios.push(id);
    ok(!!id, `publicado: ${id}`);
    const f = sql(`select count(*) || '|' || count(*) filter (where module = 'svc') || '|' || count(*) filter (where module = 'shop') || '|' || count(*) filter (where subcategory_id is not null and template_id is not null and section_id is not null) || '|' || count(*) filter (where price_cents = 0 and not sell)
                   from items where business_id = '${id}' and removed_at is null`).split('|').map(Number);
    ok(f[0] === 3 && f[1] === 3 && f[2] === 0 && f[3] === 3 && f[4] === 3, `3 filas reales (servicios) con subcategoría, plantilla y sección, sin precio y sin vender (${f.join('/')})`);
    ok(sql(`select count(*) from items i where i.business_id = '${id}' and ((${VP.SERVICIO_VIVO('i')}) or (${VP.PRODUCTO_MERCADO_VIVO('i')}) or (${VP.PLATO_VIVO('i')}))`) === '0', 'svc: cero visibles tras el alta (SERVICIO_VIVO)');
        ok(sql(`select count(*) from items where business_id = '${id}' and module = 'svc' and svc_kind in ('cons', 'tele', 'walk', 'free')`) === '3', 'los servicios pasan por el validador de Salud (limpiarSP) con su forma de cobrar');
    ok(sql(`select (category_attrs ? 'items')::text from businesses where id = '${id}'`) === 'false', 'sin JSON category_attrs.items');
    ok(sql(`select count(*) from audit_entries where action = 'alta.catalogo' and target_id = '${id}'`) === '1', 'una línea de auditoría del alta');
    let html = await (await p.request.get(B + `/n/${id}`)).text();
    ok(!html.includes('Consulta general') && !html.includes('Atención sin cita'), 'la ficha no lista nada sin precio');
    const PUB = idDe('publicar', 'publica/acciones');
    const dDraft = JSON.parse(sql(`select answers::text from onboarding_drafts o join users u on u.id = o.user_id where u.phone = '+1${tel}'`));
    await p.goto(B + '/publica?paso=H1');
    const [x1, x2] = await Promise.all([accion(p, PUB, [dDraft]), accion(p, PUB, [dDraft])]);
    ok(x1 && x1.ok && x2 && x2.ok && x1.negocio.id === id && x2.negocio.id === id, 'dos toques de «Publicar»: el mismo negocio');
    ok(sql(`select count(*) from items where business_id = '${id}'`) === '3', 'y las mismas 3 filas (nada se duplica)');
    ok(Array.isArray(x1.negocio.sigue) && x1.negocio.sigue.some((s) => s.k === 'precio' && !s.ok && s.n === 3), '«Lo que sigue»: poner el precio a los 3');

    // ── 2 · Panel de Salud: «Pon el precio», una plantilla ajena rechazada, con precio sí sale ──
    await p.goto(B + `/panel/${id}/vendes/servicios`); await p.getByText('PON EL PRECIO').first().waitFor({ timeout: 20000 });
    const SUG = idDe('sugeridoAgregar', 'acciones-sugeridos');
    const r1 = await accion(p, SUG, [id, 'svc', tplId('examen_de_la_vista')]); // de NEG-SALUD-16, que el negocio no tiene
    const r2 = await accion(p, SUG, [id, 'shop', tplId('bistec_de_res')]); // de otra categoría
    const r3 = await accion(p, SUG, [id, 'svc', tplId('bistec_de_res')]); // un producto pedido como servicio
    ok(r1 && r1.ok === false && r2 && r2.ok === false && r3 && r3.ok === false, 'panel: plantillas ajenas (otra subcategoría, otra categoría, otro módulo) rechazadas');
    const r4 = await accion(p, SUG, [id, 'svc', tplId('consulta_gratis_ca5')]);
    ok(r4 && sql(`select count(*) || '|' || count(*) filter (where price_cents = 0 and not sell and not is_free) from items where business_id = '${id}' and template_id = ${tplId('consulta_gratis_ca5')}`) === '1|1',
      'panel: la que ya nació en el alta no se agrega dos veces, y sigue sin precio, sin vender y sin decir «gratis»');
    const svc = sql(`select id from items where business_id = '${id}' and module = 'svc' and name->>'es' = 'Consulta general'`);
    const sec = sql(`select section_id from items where id = ${svc}`);
    const g = await accion(p, idDe('servicioGuardar', 'acciones-servicios'), [id, svc, { name: 'Consulta general', en: 'General visit', desc: '', descEn: '', sec, newSec: '', price: 75, desde: false, dur: 30, buf: 0, foto: null, visible: true, extra: false, hacen: {}, k: 'cons', a: {}, opts: [] }]);
    ok(g && g.ok === true && sql(`select (price_cents = 7500 and sell)::text from items where id = ${svc}`) === 'true', 'con precio ($75) se guarda a la venta');
    html = await (await p.request.get(B + `/n/${id}`)).text();
    ok(html.includes('Consulta general'), 'con precio la ficha sí lo lista');
    await ctx.close();

    // ── 3 · Mercados (productos) por la acción publicar con el borrador real y una plantilla ajena ──
    const c2 = await br.newContext(TEL); await medios(c2); const m = await c2.newPage();
    const tel2 = telLibre();
    await hastaD1(m, tel2, 'Mercados', ['Carnicería'], 'Carniceria CA5 ' + tel2.slice(-4));
    ok(await m.locator('[data-screen-label="ONB-NEG-D1 · lo que vendes"] [role=checkbox][aria-checked=true]').count() === 3, 'Mercados D1: 3 sugeridos marcados de fábrica');
    await hastaF1(m);
    const dM = JSON.parse(sql(`select answers::text from onboarding_drafts o join users u on u.id = o.user_id where u.phone = '+1${tel2}'`));
    ok(!!dM.cover, 'el borrador real ya tiene sus fotos');
    dM.tpls = [tplId('bistec_de_res'), tplId('chorizo_casero'), tplId('consulta_general'), tplId('cafe_molido'), '999999999'];
    dM.cust = [{ n: 'Morcilla de la casa', p: 0 }]; // lo propio, escrito a mano en el alta (sin plantilla)
    await m.goto(B + '/publica?paso=F1');
    const xm = await accion(m, PUB, [dM]);
    ok(xm && xm.ok, `Mercados publicado (${xm && xm.ok ? xm.negocio.id : JSON.stringify(xm)})`);
    const idM = xm.negocio.id; negocios.push(idM);
    ok(sql(`select string_agg(t.key, ',' order by t.key) from items i join service_templates t on t.id = i.template_id where i.business_id = '${idM}'`) === 'bistec_de_res,chorizo_casero',
      'solo sus plantillas: la de Salud, la de una subcategoría que no eligió y un id inventado no se crean');
    ok(sql(`select count(*) from items where business_id = '${idM}' and module = 'shop' and price_cents = 0 and not sell and ((unit = 'lb' and shop_kind = 'peso') or (unit = 'u' and shop_kind = 'unid'))`) === '2', 'productos por libra y por unidad, sin precio y sin vender');
    ok(sql(`select count(*) from items i where i.business_id = '${idM}' and (${VP.PRODUCTO_MERCADO_VIVO('i')})`) === '0', 'shop: cero visibles tras el alta');
    // Hallazgos 1 y 2 · Lo propio del alta: fila real de su subcategoría, sin plantilla, sin precio y sin vender; no sale, la base no deja venderlo a $0.
    const cu = sql(`select id from items where business_id = '${idM}' and template_id is null and subcategory_id = 'NEG-MERC-04' and module = 'shop' and price_cents = 0 and not sell and name->>'es' = 'Morcilla de la casa'`);
    ok(/^\d+$/.test(cu), 'shop: lo propio del alta es una fila de su subcategoría, sin plantilla, sin precio y sin vender');
    ok(sql(`select count(*) from items i where i.id = ${cu} and ((${VP.PRODUCTO_MERCADO_VIVO('i')}) or (${VP.ARTICULO_TIENDA_VIVO('i')}))`) === '0', 'shop: lo propio a $0 no sale');
    let vendido = true; try { sql(`update items set sell = true where id = ${cu}`); } catch (e) { vendido = !/no tiene precio/.test(String(e.stderr)); }
    ok(!vendido && sql(`select sell::text from items where id = ${cu}`) === 'false', 'la base no deja vender a $0 lo propio del alta (0522)');
    ok(Array.isArray(xm.negocio.sigue) && xm.negocio.sigue.some((s) => s.k === 'precio' && !s.ok && s.n === 3), '«Lo que sigue»: poner el precio a los 2 sugeridos y a lo propio');
    await m.goto(B + `/panel/${idM}/vendes/productos`); await m.getByText('PON EL PRECIO').first().waitFor({ timeout: 20000 });
    await m.getByText('SUGERIDOS PARA TU NEGOCIO').first().waitFor({ timeout: 10000 });
    await foto(m, 'alta-tel-2-panel-pon-el-precio', null);
    await foto(m, 'alta-tel-3-panel-sugeridos', 'text=SUGERIDOS PARA TU NEGOCIO');
    // «Agregar» dos veces a la vez: una sola fila, sin precio.
    const pollo = tplId('pollo_entero');
    const [a1, a2] = await Promise.all([accion(m, SUG, [idM, 'shop', pollo]), accion(m, SUG, [idM, 'shop', pollo])]);
    ok(a1 && a1.ok && a2 && a2.ok, '«Agregar» un sugerido (dos toques): bien');
    ok(sql(`select count(*) || '|' || count(*) filter (where price_cents = 0 and not sell and unit = (select t.unit from service_templates t where t.id = ${pollo})) from items where business_id = '${idM}' and template_id = ${pollo}`) === '1|1', 'una sola fila, sin precio y sin vender');
    ok(sql(`select count(*) from audit_entries where action = 'sugerido.agregar' and target_id = '${idM}'`) === '1', 'una línea de auditoría');
    const pr = sql(`select id from items where business_id = '${idM}' and template_id = ${pollo}`);
    sql(`update items set price_cents = 899, sell = true where id = ${pr}`); // el dueño pone su precio (el disparador de la 0519 lo deja a $8.99)
    ok(sql(`select count(*) from items i where i.id = ${pr} and (${VP.PRODUCTO_MERCADO_VIVO('i')})`) === '1', 'con precio el producto sí sale');
    sql(`update items set price_cents = 650, sell = true where id = ${cu}`);
    ok(sql(`select count(*) from items i where i.id = ${cu} and (${VP.PRODUCTO_MERCADO_VIVO('i')})`) === '1', 'con precio lo propio también sale');
    await c2.close();

    // ── 4 · Una categoría apagada (Belleza) usa la lista de datos.ts; desde el 23 dic lo marcado son filas de su panel, no un JSON ──
    const bb = await publicarBarberia(br); negocios.push(bb.id);
    ok(sql(`select (category_attrs ? 'items')::text from businesses where id = '${bb.id}'`) === 'false' && sql(`select count(*) || '|' || count(template_id) || '|' || count(*) filter (where sell) from items where business_id = '${bb.id}'`) === '1|0|0', 'Belleza (apagada): lo marcado es una fila de su panel, sin plantilla, y sin precio no se vende; nada en el JSON');

    // ── 5 · Escritorio: el paso de sugeridos (otra cuenta, sin publicar) y el panel con «Pon el precio» ──
    const e = await br.newContext(ESC); await medios(e); const q = await e.newPage();
    const tel3 = telLibre(); await hastaD1(q, tel3, 'Doctores y Medicina', ['Medicina general', 'Clínica sin cita y urgencias'], 'Clinica Escritorio ' + tel3.slice(-4));
    await foto(q, 'alta-esc-1-sugeridos', '[data-screen-label^="ONB-NEG-D1"]'); await e.close();
    const { e: e2, q: q2 } = await entrarEsc(br, tel2);
    await q2.goto(B + `/panel/${idM}/vendes/productos`); await q2.getByText('PON EL PRECIO').first().waitFor({ timeout: 20000 }); await foto(q2, 'alta-esc-2-panel-pon-el-precio', null);
    await e2.close();
    console.log('alta-catalogo: OK');
  } finally {
    await br.close().catch(() => {});
    // Todo vuelve a como estaba: los negocios de la prueba quedan fuera de «active»; sus filas de plantilla, los perfiles, plantillas y familias que cargó
    // la prueba se quitan (no existían; las familias «no se borran, se apagan» en la app: aquí, solo en la base de pruebas, con los disparadores en pausa)
    // y catalog_on vuelve a su valor. Cada paso por separado: un fallo de la limpieza no tapa el de la prueba.
    const limpia = (q) => { try { sql(q); } catch (e) { console.log('  ! limpieza:', String(e.stderr || e.message).split('\n')[0]); } };
    if (negocios.length) { const L = negocios.map((x) => `'${x}'`).join(','); limpia(`update businesses set status = 'temp_closed' where id in (${L})`); limpia(`delete from items where business_id in (${L}) and (template_id is not null or subcategory_id is not null)`); }
    for (const x of antes.on) { const [cat, v] = x.split('='); limpia(`update categories set catalog_on = ${v === 't'} where id = '${cat}'`); }
    if (!antes.edad) limpia(`delete from catalog_age_ready where category_id = 'NEG-MERC'`);
    limpia(`delete from catalogo_frases where template_id in (select id from service_templates where subcategory_id = any(array['${SUBS_J.join("','")}'])${antes.tpl.length ? ` and id not in (${antes.tpl.join(',')})` : ''})`); // 1146
    limpia(`delete from service_templates where subcategory_id = any(array['${SUBS_J.join("','")}'])${antes.tpl.length ? ` and id not in (${antes.tpl.join(',')})` : ''}`);
    limpia(`delete from subcategory_profiles where subcategory_id = any(array['${SUBS_J.join("','")}'])${antes.prof.length ? ` and subcategory_id not in (${antes.prof.map((x) => `'${x}'`).join(',')})` : ''}`);
    limpia(`set session_replication_role = replica; delete from catalog_families where category_id in ('NEG-SALUD', 'NEG-MERC')${antes.fam.length ? ` and category_id || '|' || key not in (${antes.fam.map((x) => `'${x}'`).join(',')})` : ''}; reset session_replication_role`);
  }
})().catch((e) => { console.error(e); process.exit(1); });
