// C-018 · Paquete Categorías, pieza 1 (los datos reales, migración 0479). De punta a punta, teléfono 390 (panel) y escritorio 1360 (Super Admin):
// 1. Comida: el negocio apaga Delivery en su panel (Entrega) → la etiqueta sale de filter_values y el negocio deja de salir en /c/comida con el filtro
//    «Delivery»; sigue en «Pickup». Lo hace el disparador de la base (filtros_derivados), no una línea del panel.
// 2. Nivel de precio de punta a punta: el dueño elige $$ y el año en que abrió en «Quiénes somos» (queda en la auditoría; «10 años o más» se deriva
//    solo) → la lista de la categoría lo trae → el Super Admin lo ve en el 360°, lo corrige a $$$ con motivo (auditoría con antes y después) → el dueño
//    ve «To’Latino ajustó tu nivel de precio» en su panel.
// 3. Al revés de lo sensible (en la base): un nivel fuera de 1–3 no entra; una etiqueta derivada escrita a mano no se queda (la base la recalcula
//    desde la configuración); quien no es del negocio no abre su «Quiénes somos».
// Datos de prueba propios: un restaurante copiado (sin pedidos), su dueño con un teléfono +1570555xxxx libre. Nada se borra: al final queda oculto.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { entrarComo, telLibre, medios, sql } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = ENT.S + '/cap/';
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const hasta = async (f, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return true; } catch { /* sigue */ } await new Promise((r) => setTimeout(r, 250)); } return false; };
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 24; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const switchDe = (p, texto) => p.getByText(texto, { exact: true }).first().locator("xpath=ancestor::*[.//*[@role='switch']][1]").getByRole('switch').first();
const fv = (id) => sql(`select array_to_string(filter_values, ',') from businesses where id = '${id}'`).split(',');
// ¿Sale el negocio en /c/comida con este filtro? Recorre las páginas (12 por página) que puede haber con ese filtro.
const enLista = async (p, f, nombre) => {
  const total = Number(sql(`select count(*) from businesses b where b.city_id = 'hzl' and b.category_id = 'NEG-FOOD' and b.status = 'active' and '${f}' = any(b.filter_values)`));
  for (let pg = 1; pg <= Math.min(12, Math.ceil(total / 8) + 1); pg++) {
    await p.goto(`${B}/c/comida?f=${f}&p=${pg}`); await p.waitForLoadState('domcontentloaded');
    if ((await p.locator('body').innerText()).includes(nombre)) return true;
  }
  return false;
};

(async () => {
  const tel = telLibre(), k = tel.slice(-4), ID = `cat018-${k}`, NOMBRE = `Fonda Cat018 ${k}`;
  const BASE = sql(`select b.id from businesses b join delivery_settings d on d.business_id = b.id join business_stats_cache s on s.business_id = b.id
                     where b.category_id = 'NEG-FOOD' and b.city_id = 'hzl' and b.status = 'active' and b.operation <> 'casa' and b.geo is not null order by b.id limit 1`);
  ok(!!BASE, `precondición: un restaurante de Hazleton con su Entrega guardada para copiar (${BASE})`);
  sql(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status, origin, operation, address, geo, phone, about, filter_values, modules_on, category_attrs, is_demo)
       select '${ID}', city_id, category_id, array['NEG-FOOD-10'], '${NOMBRE}', 'active', 'self', 'local', address, geo, '+1${tel}', about, '{}', array['menu', 'pedidos'], '{}'::jsonb, false from businesses where id = '${BASE}'`);
  sql(`insert into business_stats_cache (business_id, plan, rating_avg, review_count) values ('${ID}', 'free', 4.2, 3)`);
  sql(`insert into delivery_settings (business_id, pickup, delivery, pay_cash_pickup, pay_cash_delivery, zone_mi) values ('${ID}', true, true, true, true, 3)`);
  ok(fv(ID).includes('delivery') && fv(ID).includes('pickup'), 'la base deriva Delivery y Pickup de su Entrega (nadie las escribió)');
  const b = await chromium.launch(), err = [];
  try {
    const m = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await medios(m);
    const p = await m.newPage(); p.on('pageerror', (e) => err.push(e.message));
    const v = await entrarComo(p, tel, { nombre: 'Rosa', apellido: 'Prueba' });
    sql(`update businesses set owner_user_id = u.id from users u where u.phone = '+1${tel}' and businesses.id = '${ID}'`);
    sql(`insert into business_members (business_id, user_id, kind, display_name, status, show_on_page, panel_access, sort, same_as_business_hours)
         select '${ID}', u.id, 'owner', 'Rosa Prueba', 'active', false, '{all}', 0, true from users u where u.phone = '+1${tel}'`);
    void v;
    const lista = await m.newPage();
    ok(await enLista(lista, 'delivery', NOMBRE), '/c/comida con «Delivery»: sale');

    // 1 · Apagar Delivery en Entrega.
    await p.goto(`${B}/panel/${ID}/entrega`); await clic(p.getByText('Delivery', { exact: true }));
    await (await vis(switchDe(p, 'Delivery')) ?? switchDe(p, 'Delivery')).click();
    await clic(p.getByText('Guardar', { exact: true }));
    ok(await hasta(() => sql(`select delivery from delivery_settings where business_id = '${ID}'`) === 'f'), 'el panel guardó Delivery apagado');
    ok(!fv(ID).includes('delivery') && fv(ID).includes('pickup'), 'la etiqueta Delivery salió sola; Pickup sigue');
    ok(!(await enLista(lista, 'delivery', NOMBRE)), '/c/comida con «Delivery»: ya no sale');
    ok(await enLista(lista, 'pickup', NOMBRE), '/c/comida con «Pickup»: sigue saliendo');
    await p.screenshot({ path: OUT + 'cat018d-1-entrega-m.png', fullPage: true });

    // 2 · Nivel de precio y año en que abrió («Quiénes somos»).
    await p.goto(`${B}/panel/${ID}/pagina/about`); await p.locator('text=NIVEL DE PRECIO').first().waitFor();
    await clic(p.getByText('$$', { exact: true }));
    await (await vis(p.getByPlaceholder('2012'))).fill('2005');
    await p.screenshot({ path: OUT + 'cat018d-2-precio-m.png', fullPage: true });
    await clic(p.getByText('Guardar', { exact: true }));
    ok(await hasta(() => sql(`select price_level from businesses where id = '${ID}'`) === '2'), 'el dueño eligió $$: price_level = 2');
    ok(sql(`select founded_year from businesses where id = '${ID}'`) === '2005' && fv(ID).includes('y10'), 'abrió en 2005: «10 años o más» se derivó solo (y10)');
    ok(sql(`select count(*) from audit_entries where action = 'panel.about' and target_id = '${ID}' and after->>'precio' = '2'`) === '1', 'el cambio del dueño quedó en la auditoría');

    // Super Admin › 360°: lo ve y lo corrige con motivo.
    const ad = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage(); ad.on('pageerror', (e) => err.push(e.message));
    await entrarComo(ad, '5705550199');
    await ad.goto(`${B}/admin/negocios/${ID}?tab=ficha`); await ad.locator('text=LO QUE VE EL CLIENTE').waitFor();
    ok(await hasta(async () => (await ad.locator('body').innerText()).includes('$$ · abrió en 2005')), 'el 360° muestra «$$ · abrió en 2005»');
    await clic(ad.getByText('Nivel de precio', { exact: true }).first().locator("xpath=ancestor::*[.//*[normalize-space(text())='Corregir']][1]").getByText('Corregir', { exact: true }));
    await clic(ad.getByText('$$$', { exact: true }));
    await (await vis(ad.locator('textarea'))).fill(`cat018d ${k}: el menú cuesta más de $30 por plato`);
    await ad.screenshot({ path: OUT + 'cat018d-3-admin-d.png' });
    await clic(ad.getByRole('button', { name: 'Guardar', exact: true }));
    ok(await hasta(() => sql(`select price_level from businesses where id = '${ID}'`) === '3'), 'el Super Admin lo corrigió a $$$');
    ok(sql(`select count(*) from audit_entries where action = 'negocio.precio' and target_id = '${ID}' and before->>'precio' = '$$' and after->>'precio' = '$$$' and reason like 'cat018d ${k}:%'`) === '1', 'la corrección quedó en la auditoría con antes, después y motivo');
    await p.goto(`${B}/panel/${ID}/pagina/about`);
    ok(await hasta(async () => (await p.locator('body').innerText()).includes('To’Latino ajustó tu nivel de precio')), 'el dueño ve «To’Latino ajustó tu nivel de precio» (triángulo)');

    // 3 · Al revés.
    let fallo = ''; try { sql(`update businesses set price_level = 4 where id = '${ID}'`); } catch (e) { fallo = String(e.stderr ?? e); }
    ok(/check constraint/.test(fallo) && sql(`select price_level from businesses where id = '${ID}'`) === '3', 'la base no acepta un nivel 4');
    sql(`update businesses set filter_values = array_append(filter_values, 'delivery') where id = '${ID}'`);
    ok(!fv(ID).includes('delivery'), 'Delivery escrita a mano no se queda: la base la recalcula desde la Entrega');
    const otro = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    await entrarComo(otro, telLibre(), { nombre: 'Intruso', apellido: 'Prueba' });
    await otro.goto(`${B}/panel/${ID}/pagina/about`);
    ok(!(await otro.locator('text=NIVEL DE PRECIO').first().isVisible().catch(() => false)), 'quien no es del negocio no abre su «Quiénes somos»');
    ok(!err.length, 'sin errores en la página' + (err.length ? ': ' + err.join(' | ') : ''));
  } finally {
    await b.close();
    sql(`update businesses set status = 'hidden', status_reason = 'cat018d: prueba terminada' where id = '${ID}'`);
  }
  console.log(`cat018d: ${n} comprobaciones`);
})().catch((e) => { console.error(e); process.exit(1); });
