// E-4 · Familia «urgencia» (Grúas 34 con remolque, Cerrajero 33, Auxilio en carretera 35 con paso de corriente): un taller NUEVO por el alta (servidor, lib/onb/alta-auto.ts)
// con 24 horas (Tu herramienta), plan Pro (la prueba que da publicar), punto base y la grúa con precio (las condiciones de «Lo que sigue» para urgencia; cambio 10) →
// el botón «Pedir ahora» de la ficha → /emergencia?r=auto con el lugar guardado (y el destino en el remolque) → solicitud E-… → la ve el dueño en su panel y el
// cliente en Mi cuenta. Cada servicio lo pide un cliente distinto (una sola urgencia abierta por cliente). Comparación (regla 4): Uber/Lyft (pedir ayuda con el lugar
// y el rango antes de pedir), Urgent.ly/Agero y AAA (despacho de grúa y auxilio con el punto exacto solo para quien acepta). Ayudante y aislamiento:
// pruebas/lib/auto-familia.cjs (ciudad scr, su dueño y sus clientes; el taller queda fuera de «active» al terminar; nada se borra por patrón de nombre).
const H = require('../lib/auto-familia.cjs');
const { chromium } = require('playwright');
const { ok, sql, B, GO } = H;
(async () => {
  const br = await chromium.launch(), fin = { negocios: [], clientes: [], duenos: [] };
  try {
    const t = await H.crearTaller(br, { nombre: 'Urgencias Fam ' + Date.now().toString().slice(-5), subs: ['Grúas', 'Cerrajero y llaves de auto', 'Auxilio en carretera'], ciudad: 'scr', h24: true }); fin.negocios.push(t.id); fin.duenos.push(t.uid);
    ok(sql(`select count(*) from trade_settings where business_id = '${t.id}' and h24`) === '1', 'el alta dejó las 24 horas en Tu herramienta');
    ok(sql(`select plan from business_stats_cache where business_id = '${t.id}'`) === 'pro', 'el taller nuevo está en la prueba Pro');
    ok(sql(`select (geo is not null)::text from businesses where id = '${t.id}'`) === 'true', 'tiene su punto base');
    ok(Array.isArray(t.sigue) && t.sigue.length > 0, `«Lo que sigue» lista lo que falta (${(t.sigue || []).map((s) => s.k).join(', ')})`);
    const nums = [];
    for (const [sub, pref, remolque, chip] of [['NEG-AUTO-34', 'Remolque local', true, 'Remolque'], ['NEG-AUTO-33', 'Apertura de carro', false, 'Abrir el carro'], ['NEG-AUTO-35', 'Paso de corriente', false, 'Paso de corriente']]) {
      const S = H.serviciosDe(t.id, sub); const svc = S.find((x) => x.k === 'grua' && x.name.startsWith(pref)) || S.find((x) => x.k === 'grua'); ok(!!svc, `${sub}: servicio de grúa ${svc && svc.name}`);
      ok((await H.ponerPrecio(t.p, t.id, svc.id, 9500)).ok === true, `${svc.name}: el dueño le pone precio de salida`);
      const c = await H.nuevoCliente(br, 'scr'); fin.clientes.push(c.uid);
      await H.fichaBoton(c.p, t.id, svc.id, /^Pedir ahora$/); ok(true, `${svc.name}: la hoja ofrece «Pedir ahora»`);
      const sym = sql(`select coalesce(svc_attrs->'sym'->>0, '') from items where id = ${svc.id}`);
      await c.p.goto(B + `/emergencia?r=auto&b=${t.id}${sym.startsWith('u:') ? '&ek=' + encodeURIComponent(sym) : ''}`, GO);
      const l = c.p.locator(`[data-lugar="${c.dir}"]`); await l.waitFor({ timeout: 240000 });
      for (let i = 0; i < 6 && (await l.getAttribute('aria-checked')) !== 'true'; i++) { await l.click(); await c.p.waitForTimeout(800); }
      ok((await l.getAttribute('aria-checked')) === 'true', `${svc.name}: elige su lugar guardado`);
      // AUT-75 · Con el servicio marcado, la pantalla ya llega con su urgencia elegida: tocarla otra vez la quitaría.
      ok(sym.startsWith('u:'), `${svc.name}: el sugerido llegó marcado (${sym})`);
      await c.p.waitForFunction(() => /Pueden? ir \d/.test(document.body.innerText), null, { timeout: 60000 }).catch(() => {});
      const txt = await c.p.locator('body').innerText();
      ok(txt.includes(chip) && /Pueden? ir \d/.test(txt), `${svc.name}: dice cuántos pueden ir (este taller: 24 horas, Pro, con punto y grúa con precio) · pantalla: ` + txt.replace(/\n+/g, ' | ').slice(0, 500));
      const dest = c.p.getByLabel('A dónde lo llevamos'); if (await dest.count() && !(await dest.inputValue())) await dest.fill('Taller de la calle 9');
      if (remolque) ok(await dest.count() > 0, 'el remolque pide a dónde lo llevan');
      await c.p.locator('input[maxlength="80"]').first().fill('Frente a la farmacia azul');
      await c.p.getByRole('button', { name: 'Pedir ayuda ahora' }).last().click(); await c.p.waitForURL(/\/pre\/E-\d+/, { timeout: 120000 });
      const num = (c.p.url().match(/E-\d+/) || [''])[0]; ok(!!num, `${svc.name}: solicitud ${num}`);
      ok(sql(`select count(*) from service_requests where number = '${num}' and user_id = '${c.uid}'`) === '1', `${num}: es de este cliente`);
      await t.p.goto(B + `/panel/${t.id}/hoy?det=sol:${num}`, GO); await t.p.getByText('#' + num).first().waitFor({ timeout: 120000 }); ok(true, `${num}: el dueño la ve en su panel`);
      await c.p.goto(B + '/cuenta/cotizaciones', GO); await c.p.getByText(num, { exact: false }).first().waitFor({ timeout: 120000 }); ok(true, `${num}: el cliente la ve en Mi cuenta`);
      nums.push(num);
    }
    console.log('  ✓ auto-fam-urgencia: OK');
  } finally { H.cerrar(fin); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
