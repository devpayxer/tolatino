// 25 dic (Hogar) · El tope del estado al aprobar, por la PANTALLA real, teléfono 393 y escritorio 1440, ES y EN: antes de aprobar, el cliente y el negocio leen cuánto se retiene, cuánto queda en persona y por qué;
//   al tocar «Aprobar» pasa eso mismo. 1. Depósito de $500 y trabajo de $3,000.  2. $900 retenidos y «Algo más» de $200.  3. Cambia lo recibido en persona con la pantalla abierta: no aprueba y enseña lo nuevo.
// Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=… node pruebas/e2e/hogar-tope-ui.cjs [carpeta de capturas]
const { chromium } = require('playwright');
const fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, B, bien, idDe, accion, primero } = X, ok = (c, m, d) => { if (!c) throw new Error(`ASSERT ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 1500)}`); console.log('  ✓', m); };
const FOTOS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || '';
const VISTAS = [{ k: 'telefono', viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, { k: 'escritorio', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }];
(async () => {
  if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
  const br = await chromium.launch(), errores = [];
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), N = X.negocio('NEG-HOGAR', 'htope', Dora);
    sql(`insert into business_stats_cache (business_id) values ('${N.id}') on conflict do nothing`);
    sql(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ('${Ana.id}', 'pm_sim_visa_4242_${require('crypto').randomBytes(4).toString('hex')}', 'visa', '4242', '12/30', true, true)`);
    const item = X.servicio(N.id, 'visita', 0), tabs = new Map();
    const tab = async (quien, v, lang) => { const k = `${quien.id}|${v.k}|${lang}`;
      if (!tabs.has(k)) { const { k: _n, ...o } = v, ctx = await br.newContext({ ...o, storageState: await quien.p.context().storageState() }); await ctx.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await ctx.newPage(); p.on('pageerror', (e) => errores.push(String(e))); tabs.set(k, p); }
      return tabs.get(k); };
    const ir = async (p, u) => { await p.goto(B + u); await p.waitForLoadState('networkidle').catch(() => undefined); }, texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
    const cada = async (quien, url, nombre, frases, marca) => { for (const v of VISTAS) for (const lang of ['es', 'en']) { const p = await tab(quien, v, lang); await ir(p, url); const F = frases[lang === 'es' ? 0 : 1], t0 = Date.now(); let t = ''; do { t = await texto(p); if (F.every((f) => t.includes(f))) break; await p.waitForTimeout(300); } while (Date.now() - t0 < 15000);
      ok(F.every((f) => t.includes(f)), `${nombre} · ${v.k} ${lang}`, { falta: F.filter((f) => !t.includes(f)), t });
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${nombre} · ${v.k} ${lang}: no se sale de la pantalla`);
      if (FOTOS) { const en = p.getByText(marca[lang === 'es' ? 0 : 1]).locator('visible=true').first(); await en.scrollIntoViewIfNeeded().catch(() => undefined); await en.evaluate((n) => n.scrollIntoView({ block: 'center' })).catch(() => undefined); await p.waitForTimeout(250); await p.screenshot({ path: `${FOTOS}/${nombre}-${v.k}-${lang}.png` }); } } };
    const lin = (t, cents, o = {}) => ({ t, why: 'Lo que se vio al revisar', urg: 'soon', horas: 0, piezas: [{ n: 'Material', cents }], foto: null, ...o });
    await ir(Dora.p, `/panel/${N.id}/hoy`); await ir(Ana.p, '/cuenta');
    const MANDAR = idDe('estimadoMandar', 'acciones-estimado'), EXTRA = idDe('extraPedir', 'acciones-estimado');
    const cita = (dep) => X.cita(N.id, Ana, 'hogar', -30, { total: 0, dep, paso: 'in', svc: item, det: { k: 'visita', sel: {}, opts: [], adds: [], estados: { neg: 'PA', casa: 'PA' } } });
    const libro = (num) => sql(`select coalesce(sum(held_cents) filter (where status = 'held'), 0) || '|' || coalesce(sum(held_cents) filter (where status = 'released'), 0) from payments where kind in ('estimate', 'extra') and operation_id = ${X.deOp(num)}`);
    const marcar = async (p) => { for (const c of await p.locator('[role=checkbox][aria-checked=false]').all()) await c.click(); };
    const usd = (c) => `$${(c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 })}`;

    console.log('1 · depósito de $500 y trabajo de $3,000');
    const a = cita(50000); bien(await accion(Dora.p, MANDAR, [N.id, a, [lin('Techo nuevo del patio', 283019, { urg: 'now', foto: null })].map((l) => ({ ...l, urg: 'soon' }))]), 'manda');
    const tot = Number(sql(`select sum(line_total_cents) from estimate_lines where operation_id = ${X.deOp(a)}`)), top = Math.floor(tot / 3), ret = top - 50000, per = tot - top;
    sql(`update estimate_lines set urgency = 'now' where operation_id = ${X.deOp(a)}`); // sale marcada al abrir
    await cada(Ana, `/cita/${a}`, 'tope-cliente', [[`Se retienen ${usd(ret)} en tu tarjeta.`, `Pagas ${usd(per)} al negocio, en persona, al terminar.`, 'Regla de Pensilvania: en un trabajo de más de $1,000, antes de terminar se paga o se retiene hasta un tercio del total.'], [`${usd(ret)} is held on your card.`, `You pay ${usd(per)} to the business, in person, when it is done.`, 'Pennsylvania rule: on a job over $1,000, up to one third of the total is paid or held before it is done.']], [/Regla de Pensilvania/, /Pennsylvania rule/]);
    await cada(Dora, `/panel/${N.id}/hoy?det=cita:${a}`, 'tope-panel', [[`Si aprueba todo: se retienen ${usd(ret)} en su tarjeta.`, `Ana te paga ${usd(per)} en persona al terminar.`], [`If they approve everything: ${usd(ret)} is held on their card.`, `Ana pays you ${usd(per)} in person when it is done.`]], [/Si aprueba todo/, /If they approve everything/]);
    { const p = await tab(Ana, VISTAS[0], 'es'); await ir(p, `/cita/${a}`); await p.getByRole('button', { name: /^Aprobar/ }).last().click(); for (let i = 0; i < 60 && libro(a) === '0|0'; i++) await p.waitForTimeout(250); ok(libro(a) === `${ret}|0`, 'al tocar «Aprobar» se retiene lo que decía', libro(a)); }
    await cada(Dora, `/panel/${N.id}/hoy?det=cita:${a}`, 'tope-panel-despues', [[`Ana te paga ${usd(per)} en persona al terminar.`, 'Regla de Pensilvania'], [`Ana pays you ${usd(per)} in person when it is done.`, 'Pennsylvania rule']], [/Regla de Pensilvania/, /Pennsylvania rule/]);
    await cada(Ana, `/cita/${a}`, 'tope-cliente-despues', [[usd(per), 'Regla de Pensilvania'], [usd(per), 'Pennsylvania rule']], [/Regla de Pensilvania/, /Pennsylvania rule/]);

    console.log('2 · «Algo más» pasa el monto');
    const b = cita(0); bien(await accion(Dora.p, MANDAR, [N.id, b, [lin('Cambio de tubería', 84906)]]), 'manda');
    { const p = await tab(Ana, VISTAS[0], 'es'); await ir(p, `/cita/${b}`); ok(!/Regla de Pensilvania/.test(await texto(p)), 'con $900 no se dice nada del tope'); await marcar(p); await p.getByRole('button', { name: /^Aprobar/ }).last().click(); for (let i = 0; i < 60 && libro(b) === '0|0'; i++) await p.waitForTimeout(250); }
    const v0 = Number(libro(b).split('|')[0]), foto = primero(sql(`insert into media (owner_kind, owner_id, url, w, h, status, uploaded_by) values ('user', '${Dora.id}', '/medios/n/x.jpg', 100, 100, 'visible', '${Dora.id}') returning id`));
    bien(await accion(Dora.p, EXTRA, [N.id, b, lin('Válvula dañada', 18868, { urg: 'now', foto })]), 'pide');
    const tb = Number(sql(`select sum(line_total_cents) from estimate_lines where operation_id = ${X.deOp(b)}`)), rb = Math.floor(tb / 3);
    await cada(Ana, `/cita/${b}`, 'tope-algo-mas', [[`Se retienen ${usd(rb)} en tu tarjeta.`, `Se sueltan los ${usd(v0)} que ya estaban retenidos.`, `Pagas ${usd(tb - rb)} al negocio, en persona, al terminar.`], [`${usd(rb)} is held on your card.`, `The ${usd(v0)} already held is released.`, `You pay ${usd(tb - rb)} to the business, in person, when it is done.`]], [/Regla de Pensilvania/, /Pennsylvania rule/]);
    await cada(Dora, `/panel/${N.id}/hoy?det=cita:${b}`, 'tope-algo-mas-panel', [[`Si dice que sí: se retienen ${usd(rb)} en su tarjeta.`], [`If they say yes: ${usd(rb)} is held on their card.`]], [/Si dice que sí/, /If they say yes/]);
    console.log('3 · cambia con la pantalla abierta');
    { const p = await tab(Ana, VISTAS[0], 'es'); await ir(p, `/cita/${b}`); sql(`update operations set counter_cents = 10000, counter_how = 'cash' where number = '${b}'`); const antes = libro(b), si = () => p.getByRole('button', { name: /^S[ií]/ }).first().click();
      await si(); await p.getByRole('alert').filter({ hasText: /./ }).first().waitFor({ timeout: 15000 }); ok(libro(b) === antes, 'no aprueba con otras cifras'); const frase = 'El negocio ya recibió $100 en persona, y cuentan para ese máximo.'; for (let i = 0; i < 40 && !(await texto(p)).includes(frase); i++) await p.waitForTimeout(250); ok((await texto(p)).includes(frase), 'y enseña las nuevas');
      if (FOTOS) { await p.getByText(frase).first().scrollIntoViewIfNeeded(); await p.screenshot({ path: `${FOTOS}/tope-ya-recibio-telefono-es.png` }); }
      await si(); for (let i = 0; i < 60 && libro(b) === antes; i++) await p.waitForTimeout(250); ok(libro(b) === `${rb - 10000}|${v0}`, 'ahora sí: se suelta lo de antes y se retiene lo que cabe', libro(b)); }
    ok(!errores.length, 'ninguna pantalla dio error', errores);
    console.log('hogar-tope-ui OK');
  } catch (e) { console.error('✗', String(e.stack ?? e).slice(0, 2500)); process.exitCode = 1; } finally { X.limpiar(); await br.close(); }
})();
