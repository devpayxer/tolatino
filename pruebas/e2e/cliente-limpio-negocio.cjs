// 30 dic (LV, MG) · La página del negocio nueva (cliente.limpio), secciones 2 y 5.
//   1 · Apagado: ni la vista nueva ni su hoja de estilos viajan. 2 · Encendido: un negocio de cada una de las 17 categorías, en 390, 820 y 1440, ES y EN: es la nueva, no se sale de
//   ancho, tiene un solo título y ningún botón sin nombre; en el teléfono cada opción de la barra abre lo suyo.
//   3 · De verdad, en el teléfono: una cita, una mesa, un apartado y un pedido de mercado llegan a la base con el precio del servidor.
// Lo que pide queda cancelado al final; el interruptor vuelve a como estaba en finally. Los días y las horas son los primeros libres que enseña la página: no depende de la fecha.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { hidratado } = require('../lib/hidratado.cjs');
const { execSync } = require('child_process');
const B = ENT.B, TEL = '5705550122', sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const TIENDA = 'boutique-yaritza', MERCADO = 'la-economica', BARBERIA = 'barberia-el-primo', MESA = 'sabor-dominicano', CON = [BARBERIA, MESA, TIENDA, MERCADO];

(async () => {
  const antes = sql(`select enabled from feature_flags where key = 'cliente.limpio'`);
  if (!antes) throw new Error('precondición: falta el interruptor cliente.limpio (migración 1471)');
  const U = sql(`select id from users where phone = '+1${TEL}'`), desde = sql('select coalesce(max(id), 0) from operations'), pone = (v) => sql(`update feature_flags set enabled = ${v} where key = 'cliente.limpio'`);
  const negocios = sql(`select distinct on (category_id) category_id || ' ' || b.id from businesses b left join business_stats_cache s on s.business_id = b.id where b.status = 'active' and b.city_id = 'hzl' order by category_id, (s.plan = 'pro') desc nulls last, b.id`).split('\n').map((x) => x.split(' '));
  const pieza = (neg, es) => sql(`select id from items where business_id = '${neg}' and name->>'es' = '${es}' and removed_at is null`), A = pieza(TIENDA, 'Cartera'), M = pieza(MERCADO, 'Comida de perro 15 lb');
  const br = await chromium.launch(), err = [];
  const pagina = async (w, lang = 'es', ini) => {
    const c = await br.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, locale: lang + '-US', ...(w < 700 ? { isMobile: true, hasTouch: true } : {}) });
    await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); if (ini) await c.addInitScript(([k, v]) => { if (!sessionStorage.getItem('puesto')) { sessionStorage.setItem('puesto', '1'); localStorage.setItem(k, v); } }, ini);
    const p = await c.newPage(); p.on('pageerror', (e) => err.push(`${w} ${p.url()} ${e.message}`)); return p;
  };
  const entrar = async (p) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: TEL }); await api(p, '/api/cuenta/verificar', { telefono: TEL, codigo: a.codigoPrueba }); };
  const abre = async (p, r) => { await p.goto(B + r, { waitUntil: 'load' }); await p.locator('[data-ficha="limpia"]').filter({ visible: true }).waitFor(); await hidratado(p.locator('[data-ficha="limpia"] [role=tab]').filter({ visible: true }).first()); }; // solo la que se ve (dos visibles = falla): un instante puede quedar la copia oculta (S:0) con la que llega del servidor
  const revisa = (p) => p.evaluate(() => {
    const v = (e) => { const c = e.getBoundingClientRect(); return c.width > 0 && c.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
    return { ancho: document.documentElement.scrollWidth - innerWidth, h1: [...document.querySelectorAll('h1')].filter(v).length, mudos: [...document.querySelectorAll('[data-lc] button, [data-lc] a')].filter(v).filter((e) => !(e.getAttribute('aria-label') || e.textContent || '').trim()).map((e) => e.outerHTML.slice(0, 90)) };
  });
  const bien = (x) => x.ancho <= 0 && x.h1 === 1 && !x.mudos.length;
  // Camina una página de pedir: si el botón grande está apagado, elige lo primero libre (hora, o el día siguiente); si no, lo toca. Termina cuando la base tiene lo pedido.
  const pide = async (p, negocio, que) => {
    let dia = 0;
    for (let i = 0; i < 30; i++) {
      const x = sql(`select number || '|' || kind || '|' || coalesce(total_cents, 0) from operations where user_id = '${U}' and business_id = '${negocio}' and id > ${desde} limit 1`); if (x) return x.split('|');
      const g = p.locator('[data-lc] .lc-gde:visible, [data-lc] [data-rsv-barra] button:visible').last(); if (!await g.count()) { await p.waitForTimeout(500); continue; }
      await hidratado(g);
      if (await g.isEnabled()) { await g.click(); await p.waitForTimeout(700); continue; }
      const campo = (x) => p.locator(`[data-lc] input[autocomplete="${x}"]:visible`), num = campo('cc-number'); // por el tipo de campo, no por su ejemplo: el depósito: la tarjeta de prueba, en el simulador
      if (await num.isVisible().catch(() => false) && !(await num.inputValue())) { for (const [h, v] of [['cc-number', '4242424242424242'], ['cc-exp', `12${String((new Date().getFullYear() + 3) % 100)}`], ['cc-csc', '123'], ['postal-code', '18201'], ['cc-name', 'Cliente Prueba']]) await campo(h).pressSequentially(v); continue; }
      const horas = p.locator('[data-lc] :is(.lf-hrs, .lcn-hrs) button:enabled:visible'), dias = p.locator('[data-lc] :is(.lf-dias, .lcn-dias) button:enabled:visible');
      if (await horas.count()) await horas.first().click(); else if (await dias.count() > dia) await dias.nth(dia++).click();
      await p.waitForTimeout(500);
    }
    throw new Error(`${que}: no llega a la base · ${p.url()} · ${(await p.locator('[data-lc]').last().innerText()).replace(/\s+/g, ' ').slice(-700)}`);
  };
  const precio = (id) => Number(sql(`select price_cents from items where id = ${id}`));
  try {
    // 1 · Apagado
    pone(false);
    const a = await pagina(390), css = []; a.on('response', (x) => { if (/\.css/.test(x.url())) css.push(x.text().catch(() => '')); });
    for (const r of [BARBERIA, MESA, TIENDA]) { await a.goto(`${B}/n/${r}`, { waitUntil: 'load' }); ok(await a.locator('[data-lc]').count() === 0, `apagado: ${r} es la página de siempre`); }
    ok(!(await Promise.all(css)).some((t) => /\.lcn-(hoy|tabs|cab)\b/.test(t)), 'apagado: no baja la hoja nueva'); await a.context().close();
    // 2 · Encendido: las 17
    pone(true); ok(negocios.length === 17, `un negocio de cada categoría (${negocios.length})`);
    for (const [w, l] of [[390, 'es'], [390, 'en'], [820, 'es'], [1440, 'es'], [1440, 'en']]) {
      const p = await pagina(w, l), mal = [];
      for (const [, id] of negocios) {
        await abre(p, `/n/${id}`); let x = await revisa(p); if (!bien(x)) mal.push(`${id} ${JSON.stringify(x)}`);
        if (w === 390 && l === 'es') { const T = p.locator('[data-ficha="limpia"] [role=tab]'); for (let i = 1; i < await T.count(); i++) { const t = T.nth(i); await t.click(); await p.waitForFunction((k) => document.querySelectorAll('[data-ficha="limpia"] [role=tab]')[k].getAttribute('aria-selected') === 'true', i);
          const q = (await p.locator('#sec-tab').innerText()).trim(); x = await revisa(p); if (!q || !bien(x)) mal.push(`${id} › ${await t.innerText()} ${q ? '' : 'vacía'} ${JSON.stringify(x)}`); } }
      }
      ok(!mal.length, `${w} ${l}: las 17 son la nueva, sin salirse de ancho, un título y todo con nombre${w === 390 && l === 'es' ? ', y cada opción abre lo suyo' : ''} ${mal.slice(0, 4).join(' | ')}`); await p.context().close();
    }
    // 3 · Pedir de verdad, en el teléfono y con cuenta
    sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${U}' and business_id in (${CON.map((x) => `'${x}'`)}) and status in ('pending', 'change_proposed', 'confirmed')`);
    const c = await pagina(390); await entrar(c);
    await abre(c, `/n/${BARBERIA}?tab=svc`); await c.locator('button[data-servicio]').first().click(); await c.locator('.lcn-qui button').first().click(); await c.locator('.lcn-dias').waitFor();
    let o = await pide(c, BARBERIA, 'cita'); ok(o[1] === 'appointment', `cita: ${o[0]} desde la hoja de la ficha`);
    await abre(c, `/n/${MESA}?tab=rsv`); await c.locator('.lcm-cuan button').nth(1).click(); await c.locator('.lcn-dias').waitFor();
    o = await pide(c, MESA, 'mesa'); ok(o[1] === 'table', `mesa para 2: ${o[0]}`); await c.context().close();
    for (const [neg, llave, ruta, item] of [[TIENDA, `tl-apartado-${TIENDA}`, 'apartar', A], [MERCADO, 'tl-mercado', 'mercado', M]]) {
      const p = await pagina(390, 'es', [llave, JSON.stringify(ruta === 'apartar' ? [{ item, qty: 2 }] : { biz: neg, lines: [{ item, q: 2 }] })]); await entrar(p); await p.goto(`${B}/n/${neg}/${ruta}`); await p.locator('[data-lc] .lc-gde').first().waitFor();
      o = await pide(p, neg, ruta); ok(Number(o[2]) >= precio(item) * 2, `${ruta}: ${o[0]} (${o[1]}), 2 × ${precio(item)} con el precio del servidor, total ${o[2]}`); await p.context().close();
    }
    ok(!err.length, `sin errores en las páginas (${err.slice(0, 3).join(' | ') || 'ninguno'})`);
  } finally { pone(antes === 't'); sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${U}' and id > ${desde} and business_id in (${CON.map((x) => `'${x}'`)})`); await br.close(); }
  console.log(`${n} comprobaciones`);
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
