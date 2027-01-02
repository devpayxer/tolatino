// 1 ene · Lo que vuelve a la app nueva del cliente (cliente.limpio, NX): «quedan N h» en la ficha; la etiqueta del tipo, «1/2» y las pestañas en
//   «Hoy en el barrio»; «Cómo llegar» y «Ver el negocio» en los apartados; «Solo en la app» en Ajustes. Y dos arreglos que se miden: el «99+» de la
//   campana no tapa el icono y el botón «Mapa» de Comida no deja tapado el final de la lista. Crea su persona y sus datos y los retira en finally.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { entrarComo, telLibre } = require('../lib/negocio-nuevo.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const { execSync } = require('child_process');
const B = ENT.B, sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const RUN = Date.now().toString(36);

(async () => {
  const antes = sql(`select enabled from feature_flags where key = 'cliente.limpio'`);
  if (!antes) throw new Error('precondición: falta el interruptor cliente.limpio (migración 1471)');
  const br = await chromium.launch(), err = [];
  let estado = null, uid = null, posts = [], apartados = [], op = null;
  const pagina = async (w) => {
    const c = await br.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, locale: 'es-US', ...(estado ? { storageState: estado } : {}), ...(w < 700 ? { isMobile: true, hasTouch: true } : {}) });
    await c.addCookies([{ name: 'tl_lang', value: 'es', url: B }]);
    const p = await c.newPage(); p.on('pageerror', (e) => err.push(`${w} ${p.url()} ${e.message}`)); return p;
  };
  const ancho = async (p, m) => ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, `${m}: no se sale de ancho`);
  try {
    const tel = telLibre(), e = await pagina(390); await entrarComo(e, tel, { nombre: 'Persona', apellido: 'Prueba' });
    estado = await e.context().storageState(); await e.context().close();
    uid = sql(`select id from users where phone = '+1${tel}'`);
    sql(`update feature_flags set enabled = true where key = 'cliente.limpio'`);
    sql(`insert into community_profiles (user_id) values ('${uid}') on conflict do nothing; update community_profiles set rules_version = 1, rules_ok_at = now(), adult = true, adult_ok_at = now(), welcome_at = now() where user_id = '${uid}'`);
    ok(sql(`select count(*) from com_posts where city_id = 'hzl' and pinned_until > now() and status = 'visible'`) === '1', '(precondición) la semilla trae una publicación fijada en la ciudad');
    // Un negocio Pro de la semilla con Novedades. Lo que ya tenga hoy se aparta de Hoy mientras corre, para que sus dos avisos de prueba sean «1/2».
    const neg = sql(`select b.id from businesses b join business_stats_cache s on s.business_id = b.id where b.city_id = 'hzl' and b.status = 'active' and s.plan = 'pro' and 'nov' = any(b.modules_on) and not (b.modules_off ? 'nov') and b.address is not null and not b.works_from_home order by b.id limit 1`);
    ok(!!neg, '(precondición) hay un negocio Pro con Novedades');
    apartados = sql(`update business_posts set status = 'stopped' where business_id = '${neg}' and status = 'live' and publish_at > now() - interval '24 hours' returning id`).split('\n').filter(Boolean);
    posts = [`Aviso uno ${RUN}`, `Aviso dos ${RUN}`].map((t, i) => sql(`insert into business_posts (business_id, city_id, kind, title, body, audience, publish_at, status) values ('${neg}', 'hzl', 'novedad', '${t}', '${t}', 'all', now() - interval '${i} minutes', 'live') returning id`));
    op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, subtotal_cents, total_cents, pay_mode, client_key, details, confirmed_at, ready_at)
      values ('A-${RUN.toUpperCase()}', 'hold', 'hzl', '${neg}', '${uid}', 'confirmed', 1000, 1000, 'local', gen_random_uuid(), '{}'::jsonb, now(), now() + interval '1 day') returning id`);

    for (const w of [390, 1440]) {
      const p = await pagina(w);
      await p.goto(`${B}/n/${neg}?tab=nov`); const q = p.locator('[data-en-hoy] >> visible=true').first(); await q.waitFor();
      ok(/quedan 2[34] h/.test(await q.innerText()), `${w} · Ficha, novedades: «quedan N h»`); await ancho(p, `${w} ficha`);
      await p.goto(`${B}/comunidad/hoy`); const t = p.locator('[data-lc] [data-hoy]').filter({ hasText: RUN }).locator('.lc-hoyt'); await t.waitFor();
      ok(/\s1\/2$/i.test(await t.innerText()), `${w} · Hoy en el barrio: el tipo del aviso y «1/2» (${await t.innerText()})`);
      ok(await p.locator('[data-screen-label="Comunidad · pestañas"]').isVisible() === (w < 1024), `${w} · Hoy en el barrio: la pestaña «Conversación» solo en el teléfono`);
      await ancho(p, `${w} hoy`);
      await p.goto(`${B}/comunidad`); const fij = p.locator('.lc-pfi >> visible=true').first(); await fij.waitFor();
      ok(/fijada/i.test(await fij.innerText()), `${w} · Muro: «Fijada»`); await ancho(p, `${w} muro`);
      await p.goto(`${B}/cuenta/pedidos`); await p.locator('.lf-raiz[data-lc] h1 >> visible=true').first().waitFor();
      for (const b of ['Cómo llegar', 'Ver el negocio']) ok(await p.getByRole('button', { name: b, exact: true }).filter({ visible: true }).count() >= 1, `${w} · Apartados: «${b}»`);
      await ancho(p, `${w} pedidos`);
      await p.goto(`${B}/cuenta/ajustes`); await p.getByText('Solo en la app, no en tu panel', { exact: true }).filter({ visible: true }).first().waitFor();
      ok(true, `${w} · Ajustes: «Solo en la app»`); await ancho(p, `${w} ajustes`);
      await p.context().close();
    }

    // Cambiar de pestaña no deja huella: muro → Hoy → «Conversación» → «atrás» no regresa a Hoy.
    { const p = await pagina(390), en = (r) => p.waitForURL((u) => u.pathname === r, { timeout: 15000 });
      await p.goto(`${B}/`); await p.goto(`${B}/comunidad`); const t = p.locator('.lc-cma button', { hasText: 'Hoy en el barrio' }); await hidratado(t); await t.click(); await en('/comunidad/hoy');
      const c = p.locator('.lc-cmt button', { hasText: 'Conversación' }).filter({ visible: true }); await hidratado(c); await c.click(); await en('/comunidad');
      await p.goBack(); await en('/'); ok(true, '390 · pestañas: «atrás» después de «Conversación» no regresa a Hoy'); await p.context().close(); }

    // La campana con «99+»: el número no tapa el dibujo ni se sale de la cabecera.
    sql(`insert into notifications (user_id, city_id, tpl, title, body) select '${uid}', 'hzl', 'ord_ok', 'Aviso ' || i, 'Cuerpo' from generate_series(1, 120) i`);
    for (const w of [375, 390, 834, 1440]) {
      const p = await pagina(w); await p.goto(`${B}/c/comida`); const num = p.locator('[data-sin-leer] >> visible=true').first(); await num.waitFor();
      const x = await num.evaluate((e) => { const r = (a) => a.getBoundingClientRect(), a = r(e), b = r(e.parentElement.querySelector('svg')), v = (p1) => Math.max(0, p1);
        const s = e.parentElement.nextElementSibling; return { texto: e.textContent, tapa: v(Math.min(a.right, b.right) - Math.max(a.left, b.left)) * v(Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) / (b.width * b.height), pisa: s ? a.right - r(s).left : 0 }; });
      ok(x.texto === '99+' && x.tapa <= 0.15 && x.pisa <= 0, `${w} · campana: «99+» sin tapar el icono ni pisar el botón de al lado (${JSON.stringify(x)})`);
      await ancho(p, `${w} comida`);
      // Al final de la lista, nada queda debajo del botón «Mapa».
      const flot = p.locator('button.lc-flot >> visible=true');
      if (w < 1024) {
        await flot.first().waitFor();
        await p.evaluate(async () => { for (let i = 0; i < 3; i++) { scrollTo(0, document.documentElement.scrollHeight); await new Promise((r) => setTimeout(r, 200)); } });
        const tapa = await p.evaluate(() => { const f = document.querySelector('button.lc-flot').getBoundingClientRect();
          return [...document.querySelectorAll('[data-lc] :is(a, button, p, h2, small, b)')].filter((e) => !e.closest('.lc-flot, .lc-nav, .lc-cab')).filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > f.top && r.top < f.bottom && r.right > f.left && r.left < f.right; }).map((e) => e.textContent.trim().slice(0, 40)); });
        ok(!tapa.length, `${w} · Comida: al final de la lista «Mapa» no tapa nada (${tapa.join(' | ')})`);
      }
      await p.context().close();
    }
    ok(!err.length, `sin errores en las páginas (${err.slice(0, 3).join(' | ') || 'ninguno'})`);
  } finally {
    sql(`update feature_flags set enabled = ${antes === 't'} where key = 'cliente.limpio'`);
    for (const id of posts) sql(`update business_posts set status = 'stopped' where id = ${id}`);
    for (const id of apartados) sql(`update business_posts set status = 'live' where id = ${id}`);
    if (op) sql(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'user' where id = ${op}`);
    if (uid) sql(`update notifications set read_at = now() where user_id = '${uid}' and read_at is null`);
    await br.close();
  }
  console.log(`${n} comprobaciones`);
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
