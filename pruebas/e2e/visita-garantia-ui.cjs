// 24 dic (dinero y reservas) · Por la PANTALLA real (teléfono 393 y escritorio 1440, ES y EN), con negocios propios (pruebas/lib/citas-negocio-base.cjs, que los cierra al terminar):
//   1. Hogar, tras una emergencia: Ayuda → «Reservar la visita sin cargo» → franja → la cita, a $0 y sin depósito.
//   2. Auto, con el servicio retirado de la lista: lo mismo, con las opciones, el extra y el carro de la cita original; y nada vuelve a la venta.
//   3. El negocio cerró: la ayuda y el enlace dicen por qué y qué hacer, y «Pedir revisión» llega a la cola de To'Latino.
//   4. El depósito de una cita confirmada: cobrándose todavía y ya sin poder cobrarse, en «Tu cita» y en el panel (nunca «pagado» si no se cobró).
// El servidor, regla por regla: visita-garantia.cjs y deposito-y-llave.cjs. Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=… node pruebas/e2e/visita-garantia-ui.cjs [carpeta de capturas]
const { chromium } = require('playwright');
const fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, cita, op, est, pago, deOp, B } = X;
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const FOTOS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || '';
const VISTAS = [{ k: 'telefono', viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, { k: 'escritorio', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }];
const FRANJA = /^\d{1,2} (AM|PM)–\d{1,2} (AM|PM)$/, HORA = /^\d{1,2}:\d{2} (AM|PM)$/;

(async () => {
  if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
  const br = await chromium.launch(), errores = [];
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora');
    const hogar = X.negocio('NEG-HOGAR', 'hogar', Dora), auto = X.negocio('NEG-AUTO', 'auto', Dora), cerrado = X.negocio('NEG-HOGAR', 'cerro', Dora);
    const tabs = new Map();
    const tab = async (quien, v, lang) => {
      const k = `${quien.id}|${v.k}|${lang}`;
      if (!tabs.has(k)) {
        const { k: _n, ...o } = v, ctx = await br.newContext({ ...o, storageState: await quien.p.context().storageState() });
        await ctx.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await ctx.newPage(); p.on('pageerror', (e) => errores.push(e.message)); tabs.set(k, p);
      }
      return tabs.get(k);
    };
    const ir = async (p, url) => { await p.goto(B + url); await p.waitForLoadState('networkidle').catch(() => undefined); };
    const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
    const hay = async (p, re, m) => { await p.locator('body').getByText(re).locator('visible=true').first().waitFor({ timeout: 20000 }).catch(async () => { throw new Error(`ASSERT ${m} · no sale ${re}: ${(await texto(p)).slice(0, 1400)}`); }); ok(true, m); };
    const boton = (p, re) => p.getByRole('button', { name: re }).locator('visible=true').last();
    const foto = async (p, nombre, en) => { if (!FOTOS) return; if (en) await en.scrollIntoViewIfNeeded(); await p.waitForTimeout(350); await p.screenshot({ path: `${FOTOS}/${nombre}.png` }); };
    const cuatro = async (quien, url, nombre, hacer) => { for (const v of VISTAS) for (const lang of ['es', 'en']) { const p = await tab(quien, v, lang); await ir(p, url); const en = await hacer(p, lang === 'es', `${v.k} ${lang}`); await foto(p, `${nombre}-${v.k}-${lang}`, en); } };
    /* La ayuda de una cita ya cerrada, con «que vuelva sin cargo» aceptado por el negocio. */
    const aceptada = (num) => { const h = 'H-' + sql(`select nextval('help_request_number_seq')`);
      sql(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status, decision, reply, reply_at) select '${h}', id, business_id, city_id, user_id, 'igual', 'reponer', 'Quedó igual que antes.', 'answered', 'ok', 'Tienes razón: volvemos sin cargo.', now() from operations where number = '${num}'`); return h; };
    /* El primer día con algo libre, y lo primero libre de ese día. */
    const elegir = async (p, re) => {
      for (let k = 0; k < 10; k++) {
        await p.waitForFunction(() => !document.querySelector('[aria-busy="true"], .animate-pulse')); const libre = p.locator('[role="radio"]:not([disabled]):not([aria-disabled="true"]):visible').filter({ hasText: re }).first();
        if (await libre.count()) { await libre.click(); return true; }
        const sig = p.getByRole('button', { name: /siguiente día libre|next open day/i }).locator('visible=true').first(); if (!(await sig.count())) return false; const era = await sig.elementHandle(); await sig.click();
        await era?.waitForElementState('hidden', { timeout: 8000 }).catch(() => undefined); // el día cambia un instante después: sin esperar, la vuelta siguiente tocaba un botón que ya se iba (25 dic)
      }
      return false;
    };
    /* De la ayuda a la cita: el botón, lo que cubre, cuándo, y la cita a $0. */
    const reservar = async (num, h, re, cubre, nombre) => {
      const tel = await tab(Ana, VISTAS[0], 'es'); await ir(tel, `/cita/${num}/ayuda`); await foto(tel, `${nombre}-ayuda-telefono-es`, boton(tel, /^Reservar la visita sin cargo$/));
      await boton(tel, /^Reservar la visita sin cargo$/).click(); await tel.waitForURL(new RegExp(`/visita\\?warr=${h}`), { timeout: 20000 });
      for (const v of VISTAS) for (const lang of ['es', 'en']) {
        const p = await tab(Ana, v, lang), es = lang === 'es', m = `${v.k} ${lang}`; await ir(p, tel.url().replace(B, ''));
        const caja = p.locator('[data-pieza="garantia-cubre"]:visible').first(); await caja.waitFor({ timeout: 20000 }); const t = (await caja.innerText()).replace(/\s+/g, ' ');
        ok(cubre[lang].every((x) => t.includes(x)) && /\$0/.test(t) && !/\$[1-9]/.test(t), `${m}: dice lo que cubre, a $0 (${t.slice(0, 160)})`);
        ok((await boton(p, es ? /^Reservar sin cargo$/ : /^Book at no charge$/).isDisabled()), `${m}: sin hora no se reserva`);
        ok(await elegir(p, re), `${m}: hay una hora libre y se elige`); await foto(p, `${nombre}-reservar-${v.k}-${lang}`);
      }
      await boton(tel, /^Reservar sin cargo$/).click(); await tel.waitForURL(/\/cita\/C-\d+$/, { timeout: 30000 }); const nueva = tel.url().split('/').pop();
      ok(op(nueva, `total_cents || '|' || deposit_cents || '|' || pay_mode || '|' || (details->>'warr') || '|' || (details->>'garantiaDe')`) === `0|0|none|${h}|${num}` && X.cobros(nueva) === '0|0', `${nueva}: a $0, sin depósito ni cobro, ligada a ${h}`);
      await tel.waitForLoadState('networkidle').catch(() => undefined); await foto(tel, `${nombre}-cita-telefono-es`);
      await ir(tel, `/cita/${num}/ayuda`); await hay(tel, new RegExp(`Ver tu visita sin cargo · ${nueva}`), 'la ayuda ya no ofrece otra: lleva a esa cita');
      return nueva;
    };

    console.log('1 · Hogar, tras una emergencia');
    const e1 = cita(hogar.id, Ana, 'hogar', { d: -1, h: 10 }, { status: 'done', paso: 'done', det: { k: 'emer', emer: { num: 'E-1' }, svc: { es: 'Fuga de agua', en: 'Water leak' } } }), h1 = aceptada(e1);
    const n1 = await reservar(e1, h1, FRANJA, { es: ['Fuga de agua', '112 W Oak St'], en: ['Water leak', '112 W Oak St'] }, 'emergencia');
    ok(op(n1, `coalesce(details->>'emer', '-') || '|' || (details->>'k')`) === '-|fijo', 'es una visita normal, no otra emergencia');

    console.log('2 · Auto, el servicio retirado');
    const it = X.servicio(auto.id, 'fijo', 12000), e2 = cita(auto.id, Ana, 'auto', { d: -1, h: 10 }, { status: 'done', paso: 'done', svc: it, det: { svc: { es: 'Frenos delanteros', en: 'Front brakes' }, opts: [{ g: { es: 'Material', en: 'Material' }, o: { es: 'Cerámica', en: 'Ceramic' }, p: 0 }], adds: [{ name: { es: 'Rectificar discos', en: 'Resurface rotors' }, cents: 4000 }] } }), h2 = aceptada(e2);
    sql(`update items set removed_at = now(), sell = false, status = 'hidden' where id = ${it}`);
    const n2 = await reservar(e2, h2, HORA, { es: ['Frenos delanteros', 'Cerámica', 'Rectificar discos', 'CR-V'], en: ['Front brakes', 'Ceramic', 'Resurface rotors', 'CR-V'] }, 'retirado');
    ok(op(n2, `(details->'svc'->>'es') || '|' || (details->'adds'->0->'name'->>'es') || '|' || (details->'opts'->0->'o'->>'es')`) === 'Frenos delanteros|Rectificar discos|Cerámica', 'con el servicio, el extra y la opción de la cita original');
    ok(sql(`select sell::text || '|' || status || '|' || (removed_at is not null)::text from items where id = ${it}`) === 'false|hidden|true', 'el servicio sigue fuera de la venta');

    console.log('3 · El negocio cerró');
    const e3 = cita(cerrado.id, Ana, 'hogar', { d: -1, h: 10 }, { status: 'done', paso: 'done' }), h3 = aceptada(e3); sql(`update businesses set status = 'closed' where id = '${cerrado.id}'`);
    await cuatro(Ana, `/cita/${e3}/ayuda`, 'cerro-ayuda', async (p, es, m) => {
      await hay(p, es ? /cerró, así que esta visita ya no se puede reservar aquí/ : /closed, so this visit can no longer be booked here/, `${m}: la ayuda dice por qué`);
      ok((await boton(p, es ? /^Reservar la visita sin cargo$/ : /^Book the free visit$/).count()) === 0, `${m}: sin un botón que no lleva a nada`); return p.locator('[data-pieza="garantia-no"]:visible').first();
    });
    await cuatro(Ana, `/n/${cerrado.id}/visita?warr=${h3}`, 'cerro-enlace', async (p, es, m) => { await hay(p, es ? /cerró, así que esta visita/ : /closed, so this visit/, `${m}: el enlace también lo dice`); });
    // El enlace de un negocio donde no tiene ninguna solicitud no da su nombre ni su teléfono.
    const aj = await tab(Ana, VISTAS[0], 'es'); sql(`update businesses set phone = '+15705550123' where id = '${auto.id}'`);
    for (const w of ['H-1', h3]) { const r = await aj.goto(`${B}/n/${auto.id}/visita?warr=${w}`), h = await aj.content(); ok(!/5705550123|570\) 555-0123/.test(h) && (r.status() === 404 || /No encontramos/.test(await texto(aj))), `con ${w === h3 ? 'su solicitud de otro negocio' : 'una solicitud que no es suya'}: ni el nombre ni el teléfono`); }
    const t3 = await tab(Ana, VISTAS[0], 'es'); await ir(t3, `/cita/${e3}/ayuda`); await boton(t3, /^Pedir revisión a To’Latino$/).click();
    await hay(t3, /To’Latino la revisa en 48 h|LA REVISA TO’LATINO|To’Latino está revisando/i, 'pedir revisión lo confirma'); ok(sql(`select status from help_requests where number = '${h3}'`) === 'escalated', 'y llega a la cola de To’Latino'); await foto(t3, 'cerro-revision-telefono-es');

    console.log('4 · El depósito, como fue');
    const panel = (n, num) => `/panel/${n.id}/hoy?det=cita:${num}`;
    const d1 = cita(hogar.id, Ana, 'hogar', { d: 3, h: 10 }, { dep: 2000, pago: 'held' }), d2 = cita(hogar.id, Ana, 'hogar', { d: 4, h: 10 }, { dep: 2000, pago: 'held', sim: 'canceled' });
    sql(`update payments set failure_code = 'canceled' where operation_id = ${deOp(d2)}`);
    await cuatro(Dora, panel(hogar, d1), 'panel-deposito-pendiente', async (p, es, m) => { await hay(p, es ? /todavía no se cobró: se sigue intentando/ : /not charged yet: we keep trying/, `${m}: el panel dice que se sigue intentando`); return p.getByText(es ? /todavía no se cobró/ : /not charged yet/).locator('visible=true').first(); });
    await cuatro(Dora, panel(hogar, d2), 'panel-deposito-no', async (p, es, m) => {
      await hay(p, es ? /no se cobró: la cita quedó sin depósito/ : /not charged: this booking has no deposit/, `${m}: el panel dice que la cita quedó sin depósito`); ok(!/ya está pagado|already paid/.test(await texto(p)) && (es ? /Cobras el total al terminar/ : /Collect the full amount when done/).test(await texto(p)), `${m}: y no lo da por pagado: se cobra el total`);
      return p.getByText(es ? /la cita quedó sin depósito/ : /this booking has no deposit/).locator('visible=true').first();
    });
    await cuatro(Ana, `/cita/${d2}`, 'cliente-deposito-no', async (p, es, m) => {
      await hay(p, es ? /no se te cobró nada: pagas el total con el negocio/ : /you were not charged: you pay the full amount to the business/, `${m}: tu cita dice que no se cobró y cómo pagas`);
      ok(/\$89/.test(await texto(p)), `${m}: el total completo`); return p.getByText(es ? /no se te cobró nada/ : /you were not charged/).locator('visible=true').first();
    });
    await cuatro(Ana, `/cita/${d1}`, 'cliente-deposito-pendiente', async (p, es, m) => { ok(!/Depósito cobrado|Deposit charged/.test(await texto(p)), `${m}: retenido no se dice cobrado`); });
    ok(est(d2).startsWith('confirmed') && pago(d2).startsWith('held'), 'la cita sigue confirmada y el libro no cambió');

    ok(!errores.length, `sin errores de página (${errores.join(' | ').slice(0, 300)})`);
    console.log('\nOK');
  } finally { X.limpiar(); await br.close(); }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
