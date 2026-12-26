// 24 dic · Lo que dice la PANTALLA cuando no se sabe si el negocio llega a la casa (teléfono 393 y escritorio 1440, ES y EN), hasta la cita y el dinero en la base:
//   1. Dentro de la zona, el negocio que confirma al instante: «Llega a tu casa» y «Confirmar cita».
//   2. La casa no se ubica: dice que la revises y que lo confirma el negocio. El negocio no puso su ubicación: no dice «llega»; dice que lo confirma y el botón es «Enviar solicitud». Enviada: pendiente y el depósito, retenido.
//   3. El plan dice qué falta y no se puede empezar.
//   4. La emergencia dice que falta ubicar la casa, no que nadie llega.
// Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=… node pruebas/e2e/zona-promesas-ui.cjs [carpeta de capturas]
const { chromium } = require('playwright');
const fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, primero, B } = X;
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const FOTOS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || '';
const VISTAS = [{ k: 'telefono', viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, { k: 'escritorio', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }];

(async () => {
  if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
  const br = await chromium.launch(), errores = [];
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora');
    const SINZ = sql(`select min(n.z)::text from generate_series(17701, 17799) n(z) where not exists (select 1 from geo_zips g where g.zip = n.z::text)`), CENTRO = `(select geom::geography from geo_zips where zip = '18201')`;
    const dir = primero(sql(`insert into user_addresses (user_id, street, zip, city_id, is_default) values ('${Ana.id}', '100 W Broad St', '18201', 'hzl', true) returning id::text`));
    sql(`insert into user_homes (user_id, address_id, tenure, is_default) values ('${Ana.id}', '${dir}', 'dueno', true)`);
    sql(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ('${Ana.id}', 'pm_sim_visa_4242_${require('crypto').randomBytes(4).toString('hex')}', 'visa', '4242', '12/30', true, true)`);
    const casa = (zip) => sql(`update user_addresses set zip = '${zip}', geo = null, geo_quality = null where id = '${dir}'`);
    const hogar = X.negocio('NEG-HOGAR', 'zp', Dora);
    sql(`insert into booking_policies (business_id, auto_approve, deposit_cents) values ('${hogar.id}', true, 2000) on conflict (business_id) do update set auto_approve = true, deposit_cents = 2000`);
    const visita = X.servicio(hogar.id, 'visita', 12000), plan = X.servicio(hogar.id, 'plan', 5000);
    sql(`update items set svc_attrs = '{"fr":"mes"}' where id = ${plan}`);
    const ubica = (si) => sql(`update businesses set geo = ${si ? CENTRO : 'null'} where id = '${hogar.id}'`);
    const tabs = new Map();
    const tab = async (v, lang) => {
      const k = `${v.k}|${lang}`;
      if (!tabs.has(k)) { const { k: _n, ...o } = v, ctx = await br.newContext({ ...o, storageState: await Ana.p.context().storageState() });
        await ctx.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await ctx.newPage(); p.on('pageerror', (e) => errores.push(e.message)); tabs.set(k, p); }
      return tabs.get(k);
    };
    const ir = async (p, url) => { await p.goto(B + url); await p.waitForLoadState('networkidle').catch(() => undefined); };
    const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
    const hay = async (p, re, m) => { await p.getByText(re).filter({ visible: true }).first().waitFor({ timeout: 20000 }).catch(async () => { throw new Error(`ASSERT ${m} · no sale ${re}: ${(await texto(p)).slice(0, 1200)}`); }); ok(true, m); };
    const no = async (p, re, m) => ok(!re.test(await texto(p)), m);
    const cuatro = async (url, nombre, hacer) => { for (const v of VISTAS) for (const lang of ['es', 'en']) { const p = await tab(v, lang); await ir(p, url); await hacer(p, lang === 'es', `${v.k} ${lang}`);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${v.k} ${lang}: nada se sale de la pantalla`);
      if (FOTOS) { await p.waitForTimeout(400); await p.screenshot({ path: `${FOTOS}/${nombre}-${v.k}-${lang}.png` }); } } };
    const RUTA = `/n/${hogar.id}/visita?s=${visita}`, LLEGA = /Llega a tu casa|They reach your home/;

    console.log('1 · Dentro de la zona');
    casa('18201'); ubica(true);
    await cuatro(RUTA, 'z1-dentro', (p, es, m) => hay(p, es ? /^Llega a tu casa/ : /^They reach your home/, `${m}: dice que llega`));

    console.log('2 · No se sabe si llega');
    casa(SINZ);
    await cuatro(RUTA, 'z2-casa', async (p, es, m) => { await hay(p, es ? /^No pudimos ubicar tu casa\. Revisa la dirección; si está bien, .* te confirma si llega$/ : /^We could not locate your home\. Check the address; if it is right, .* will confirm if they reach you$/, `${m}: dice que la revises y que lo confirma el negocio`); await no(p, LLEGA, `${m}: no promete que llega`); });
    casa('18201'); ubica(false);
    await cuatro(RUTA, 'z2-negocio', async (p, es, m) => { await hay(p, es ? /te confirma si llega a tu casa$/ : /will confirm if they reach your home$/, `${m}: falta la del negocio y lo confirma él`); await no(p, LLEGA, `${m}: no promete que llega`); });
    const p = await tab(VISTAS[0], 'es'); await ir(p, RUTA);
    const sigue = async (re) => { const b = p.getByRole('button', { name: re }).filter({ visible: true }).last(); await b.waitFor(); await b.click(); };
    const elige = async (l) => { await l.waitFor(); for (let i = 0; i < 25; i++) { await l.click(); if (await l.getAttribute('aria-checked') === 'true') return; await p.waitForTimeout(400); } };
    await p.getByText('Cocina', { exact: true }).filter({ visible: true }).first().click();
    await sigue(/^Continuar/); await elige(p.locator('[role=radio][aria-label]:visible:not([aria-disabled=true])', { hasText: /^\d{1,2} (AM|PM)\s*–\s*\d{1,2} (AM|PM)$/ }).first());
    await sigue(/^Continuar/); await hay(p, /^HOY SE RETIENE$/, 'el resumen dice que hoy se retiene, no «Hoy pagas»');
    if (FOTOS) await p.screenshot({ path: `${FOTOS}/z2-revisa-telefono-es.png` });
    await sigue(/^Enviar solicitud$/); await p.waitForURL(/\/cita\/C-/, { timeout: 60000 }).catch(async () => { if (FOTOS) await p.screenshot({ path: `${FOTOS}/falla.png`, fullPage: true }); throw new Error('ASSERT la solicitud no salió: ' + (await texto(p)).slice(0, 2500)); });
    const num = /C-\d+/.exec(p.url())[0];
    ok(X.op(num, 'status') === 'pending' && X.pago(num) === 'held|0', `la cita queda por confirmar y el depósito retenido (${X.op(num, 'status')} · ${X.pago(num)})`);
    if (FOTOS) { await p.waitForLoadState('networkidle').catch(() => undefined); await p.screenshot({ path: `${FOTOS}/z2-enviada-telefono-es.png` }); }

    console.log('3 · El plan');
    await cuatro(`/n/${hogar.id}/plan?s=${plan}`, 'z3-plan', async (p, es, m) => { await hay(p, es ? /todavía no puso su ubicación y no sabemos si llega a tu casa/ : /has not set its location yet and we do not know if they reach your home/, `${m}: dice qué falta`);
      ok(await p.getByRole('button', { name: es ? /^Empezar el plan/ : /^Start the plan/ }).filter({ visible: true }).last().isDisabled(), `${m}: no se puede empezar`); });

    console.log('4 · La emergencia');
    casa(SINZ);
    await cuatro('/emergencia?ek=e:fuga', 'z4-emergencia', async (p, es, m) => { await p.getByRole('button', { name: es ? /^Fuga/ : /leak/i }).filter({ visible: true }).first().click(); await hay(p, es ? /^No pudimos ubicar tu casa\. Revisa la dirección\.$/ : /^We could not locate your home\. Check the address\.$/, `${m}: dice qué falta`); await no(p, /Ningún negocio Pro 24\/7 llega|No Pro 24\/7 business can reach/, `${m}: no dice que nadie llega`); });
    ok(!errores.length, `sin errores de página ${errores.join(' | ').slice(0, 300)}`);
  } finally { X.limpiar(); await br.close(); }
  console.log('\nzona-promesas-ui ✓'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
