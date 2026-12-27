// 24 dic · «El precio cambió» en pantalla (0770): al pedir una urgencia (Hogar y Auto) y al mandarla otra vez, si la salida subió no se manda nada, se enseña el precio de ahora y se pregunta. Dos
// negocios que aceptan a la vez: gana uno, con su precio. Y lo que dice /pre cuando ya no va nadie (quién canceló, pedir otra) y cuando se cancela sin que nadie conteste (HGR-10 y HGR-22).
// CAPTURAS=<carpeta> deja las imágenes.
const { B, sql, ok, TXT, RUBROS, montar, cuantas } = require('../lib/urgencia-base.cjs');
const CAP = process.env.CAPTURAS || '';
(async () => {
  const X = await montar(), H = RUBROS.hogar, precios = [], sesion = await X.cl.context().storageState();
  const pagina = async (movil) => { const c = await X.br.newContext({ viewport: movil ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: 2, isMobile: movil, hasTouch: movil, locale: 'es-US', storageState: sesion }); return c.newPage(); };
  const V = [['tel', await pagina(true)], ['pc', await pagina(false)]], errores = []; for (const [, p] of V) p.on('pageerror', (e) => errores.push(e.message));
  const texto = (p) => p.evaluate(() => document.body.innerText);
  const cap = async (p, nom) => { const a = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); if (a > 1) throw new Error(`${nom} se sale a lo ancho ${a}px`); if (CAP) { await p.screenshot({ path: `${CAP}/${nom}.png` }); await p.screenshot({ path: `${CAP}/${nom}-entera.png`, fullPage: true }); } };
  // El servicio con el que le salió a ese negocio, y su precio de antes para dejarlo como estaba.
  // Un negocio puede tener dos servicios que sirven para lo mismo: para que suba su salida, suben los dos.
  const suben = (b, k, c) => { for (const i of sql(`select id from items where business_id = '${b}' and svc_kind = '${k}' and module = 'svc'`).split('\n').filter(Boolean)) pon(i, c); };
  const vuelven = () => { for (const [k, c] of precios) sql(`update items set price_cents = ${c} where id = ${k}`); };
  const item = (e, b) => sql(`select t.item_id from request_targets t join service_requests r on r.id = t.request_id where r.number = '${e}' and t.business_id = '${b}'`);
  const pon = (i, c) => { if (!precios.some((x) => x[0] === i)) precios.push([i, sql(`select price_cents from items where id = ${i}`)]); sql(`update items set price_cents = ${c} where id = ${i}`); };
  const n = () => +sql(`select count(*) from service_requests where user_id = '${X.CL}'`), ultima = () => sql(`select number from service_requests where user_id = '${X.CL}' order by id desc limit 1`);
  const visto = (e, b) => +sql(`select precio_visto_cents from request_targets t join service_requests r on r.id = t.request_id where r.number = '${e}' and t.business_id = '${b}'`);
  const dice = async (nom, url, si, no = []) => { for (const [d, p] of V) { await p.goto(B + url, { waitUntil: 'load' }); await p.waitForTimeout(600); const t = (await texto(p)).toLowerCase(), f = si.filter((x) => !t.includes(x.toLowerCase())), s = no.filter((x) => t.includes(x.toLowerCase()));
    ok(!f.length && !s.length, `${nom} (${d})${f.length ? ` · falta: ${f.join(' | ')}` : ''}${s.length ? ` · sobra: ${s.join(' | ')}` : ''}`); await cap(p, `${nom}-${d}`); } };
  try {
    for (const rubro of ['hogar', 'auto']) {
      const R = RUBROS[rubro], K = rubro === 'auto' ? 'grua' : 'emer';
      for (const [d, p] of V) {
        console.log(`${rubro} · sube entre ver y pedir (${d})`);
        await p.goto(B + (rubro === 'auto' ? '/emergencia?r=auto' : '/emergencia'), { waitUntil: 'networkidle' });
        if (rubro === 'auto') { const l = p.locator(`[data-lugar="${X.carro}"]`); for (let k = 0; k < 6; k++) { await l.click(); if ((await l.getAttribute('aria-checked')) === 'true') break; await p.waitForTimeout(700); } }
        await p.getByText(rubro === 'auto' ? 'Remolque' : 'Fuga que no para', { exact: true }).first().click();
        await p.waitForFunction(() => /Pueden? ir \d/.test(document.body.innerText), null, { timeout: 30000 });
        const antes = n(), sube = d === 'tel' ? 98050 : 99900; suben(R.b, K, sube);
        await p.getByRole('button', { name: 'Pedir ayuda ahora' }).filter({ visible: true }).click();
        const caja = p.locator('[data-pieza="precio-cambio"]').filter({ visible: true }); await caja.waitFor({ timeout: 15000 });
        const t = await caja.innerText(); ok(new RegExp(d === 'tel' ? '\\$980\\.50' : '\\$999').test(t) && /Lo más que habías visto era \$/.test(t) && n() === antes, `no se mandó nada y se ve el precio de ahora: ${t.replace(/\n+/g, ' · ').slice(0, 160)}`);
        const fin = await caja.getByRole('button', { name: 'Ahora no' }).boundingBox(); ok(fin.y > 0 && fin.y + fin.height <= p.viewportSize().height, 'con sus dos botones a la vista');
        await cap(p, `${rubro}-precio-cambio-${d}`);
        if (d === 'tel') { await caja.getByRole('button', { name: 'Ahora no' }).click(); await p.waitForTimeout(1500); ok(n() === antes && (await caja.count()) === 0 && (await p.getByRole('button', { name: 'Pedir ayuda ahora' }).filter({ visible: true }).count()) === 1, '«Ahora no»: no sale nada y la pantalla sigue'); }
        else { await caja.getByRole('button', { name: 'Mandarla con este precio' }).click(); await p.waitForURL(/\/pre\/E-/, { timeout: 20000 }); const e = ultima(); ok(n() === antes + 1 && visto(e, R.b) === sube, `con el sí, sale ${e} y queda guardado ese precio`); }
        vuelven(); if (d === 'pc') X.limpiar();
      }
      console.log(`${rubro} · dos aceptan a la vez`);
      const e = await X.pedir(rubro), v = { [R.a]: visto(e, R.a), [R.b]: visto(e, R.b) }; for (const b of [R.a, R.b]) pon(item(e, b), 77700);
      const [x, y] = await Promise.all([X.tomar(R.a, e), X.tomar(R.b, e)]), g = x.ok ? [R.a, x.cita] : [R.b, y.cita];
      ok(x.ok !== y.ok && X.citasDe(e) === 1 && +sql(`select total_cents from operations where number = '${g[1]}'`) === v[g[0]], `gana uno (${g[0]}) y su visita nace con el precio que se vio: ${v[g[0]]} (${TXT(x.ok ? y : x).slice(0, 90)})`);
      await dice(`${rubro}-tomada`, `/pre/${e}`, ['Llega cerca de las', `Salida $${Number(v[g[0]]) / 100}`.replace(/\.\d$/, (z) => z + '0')], ['777']);
      vuelven();

      console.log(`${rubro} · ya no va nadie: quién canceló y pedir otra`);
      sql(`update operations set status = 'cancelled', cancelled_by = 'business', cancelled_at = now() where number = '${g[1]}'`);
      await dice(`${rubro}-cancelo-el-negocio`, `/pre/${e}`, ['la canceló', 'Pedir otra urgencia'], ['va en camino', 'Llega en unos', 'Ver en camino']);
      X.limpiar(); const e2 = await X.pedir(rubro), c2 = await X.tomada(R.a, e2); ok((await X.cita(c2, 'cancelar')).ok === true, 'la persona cancela');
      await dice(`${rubro}-cancelo-la-persona`, `/pre/${e2}`, ['La cancelaste', 'Pedir otra urgencia'], ['va en camino', 'Llega en unos', 'Ver en camino']);
      await V[0][1].getByRole('button', { name: 'Pedir otra urgencia' }).click(); await V[0][1].waitForURL(/\/emergencia\?/, { timeout: 15000 }); await V[0][1].waitForTimeout(800); ok((await texto(V[0][1])).includes(rubro === 'auto' ? 'Auxilio en carretera' : 'Emergencia en casa'), '«Pedir otra urgencia» abre la de su tipo');
      X.limpiar();
    }
    console.log('mandarla otra vez, más cara');
    const e = await X.pedir('hogar'); sql(`update service_requests set respond_by = now() - interval '1 minute' where number = '${e}'`); suben(H.b, 'emer', 98000);
    await dice('hogar-nadie', `/pre/${e}`, ['Nadie disponible', 'Mandarla otra vez'], ['va en camino', 'Llega en unos']);
    for (const [d, p] of V) { await p.getByRole('button', { name: 'Mandarla otra vez' }).click(); const caja = p.locator('[data-pieza="precio-cambio"]'); await caja.waitFor({ timeout: 15000 }); await caja.scrollIntoViewIfNeeded(); ok(/\$980/.test(await caja.innerText()) && X.st(e) === 'nobody', `primero pregunta (${d})`); await cap(p, `pre-precio-cambio-${d}`); }
    await V[0][1].getByRole('button', { name: 'Mandarla con este precio' }).click(); for (let k = 0; k < 40 && X.st(e) !== 'sent'; k++) await V[0][1].waitForTimeout(250); ok(X.st(e) === 'sent' && visto(e, H.b) === 98000, 'con el sí, sale con ese precio'); await V[0][1].getByText('BUSCANDO QUIEN VAYA').first().waitFor({ timeout: 15000 }); ok(true, 'y la pantalla lo dice'); X.limpiar();

    console.log('presupuesto y pre-estimado cancelados sin respuesta');
    for (const mode of ['pq', 'pre']) { const num = `${mode === 'pq' ? 'Q' : 'P'}-${sql(`select nextval('service_request_seq')`)}`;
      sql(`with r as (insert into service_requests (number, mode, user_id, city_id, category_id, rubro, home_id, form, respond_by, status) values ('${num}', '${mode}', '${X.CL}', 'hzl', 'NEG-HOGAR', 'hogar', (select id from user_homes where user_id = '${X.CL}' and removed_at is null limit 1), '{"svc":{"es":"Cambiar una llave","en":"Replace a faucet"},"cuando":"sem"}', now() + interval '1 day', 'cancelled') returning id) insert into request_targets (request_id, business_id, item_id, status) select r.id, '${H.a}', (select min(id) from items where business_id = '${H.a}' and module = 'svc' and removed_at is null), 'cancelled' from r`);
      await dice(`cancelado-${mode}`, `/pre/${num}`, mode === 'pq' ? ['CANCELADO SIN RESPUESTA', '0/1'] : ['CANCELADO', 'Respuesta de'], ['VISITA GRATIS', '· VISITA', '1/1']); }
    ok(!errores.length, `sin errores en la página ${errores.join(' | ')}`);
    console.log(`\n✓ urgencia-precio-ui: ${cuantas()} comprobaciones`);
  } finally { vuelven(); await X.fin(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
