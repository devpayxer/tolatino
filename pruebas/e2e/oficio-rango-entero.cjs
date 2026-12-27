// GUA-2 (24 dic) · «Presupuesto»: el rango «SUELE SALIR» se guarda entero o no se guarda. Vaciar un lado dice qué falta y no borra el otro; los dos vacíos sí valen.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, H = 'plomeria-rodriguez';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 24; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)); };
const espera = async (f, v) => { for (let i = 0; i < 40; i++) { if (f() === v) return v; await new Promise((r) => setTimeout(r, 250)); } return f(); };
const campo = async (p, label) => { for (let i = 0; i < 40; i++) { const x = await vis(p.getByLabel(label, { exact: true })); if (x) return x; await p.waitForTimeout(250); } throw new Error('sin campo ' + label); };
const { cargarApp } = require('../lib/ts-servidor.cjs');
(async () => {
  // El servidor, sin pantalla.
  const O = cargarApp('apps/web/lib/oficios.ts'), va = (rng, k = 'pres') => O.limpiarOficio('hogar', { k, cents: 0, dur: 60, a: { rng } });
  for (const [r, m] of [[[45000, 0], 'solo «desde»'], [[0, 240000], 'solo «hasta»'], [[240000, 45000], 'al revés']]) { const v = va(r); ok(!v.ok && /desde y hasta/.test(v.es) && /from and to/.test(v.en), `servidor: ${m} no se guarda y dice qué falta`); }
  { const v = va([45000, 240000]); ok(v.ok && v.v.a.rng.join() === '45000,240000', 'servidor: los dos lados se guardan'); }
  for (const r of [[0, 0], [], undefined]) { const v = va(r); ok(v.ok && !v.v.a.rng, `servidor: sin rango (${JSON.stringify(r)}) vale`); }

  const it = sql(`select id from items where business_id = '${H}' and svc_kind = 'pres' and removed_at is null and svc_attrs ? 'rng' order by id limit 1`), antes = sql(`select svc_attrs from items where id = ${it}`), rng = () => sql(`select coalesce(svc_attrs->>'rng', 'nada') from items where id = ${it}`);
  ok(!!it, 'hay un servicio con presupuesto y rango'); const r0 = rng(), b = await chromium.launch(), err = [];
  try {
    for (const [nom, ctx] of [['tel', { ...devices['iPhone 13'], locale: 'es-US' }], ['esc', { viewport: { width: 1440, height: 900 }, locale: 'es-US' }]]) {
      const p = await (await b.newContext(ctx)).newPage(); globalThis.__p = [p]; p.on('pageerror', (e) => err.push(e.message));
      await entrar(p, '5705550222'); await p.goto(B + `/panel/${H}/vendes/servicios?det=of:${it}`);
      const de = await campo(p, 'SUELE SALIR DESDE'), a = await campo(p, 'HASTA'), va0 = await a.inputValue(), guarda = p.getByRole('button', { name: 'Guardar', exact: true });
      await de.fill('');
      const dice = p.getByText(/Para guardar falta: .*el rango, desde y hasta, o los dos vacíos/); await dice.first().waitFor({ timeout: 8000 });
      ok((await a.inputValue()) === va0, `${nom}: al vaciar «desde», «hasta» sigue escrito`);
      const g = await vis(guarda); ok(!g || await g.isDisabled() || (await g.getAttribute('aria-disabled')) === 'true', `${nom}: no deja guardar medio rango`);
      await dice.first().scrollIntoViewIfNeeded(); await p.screenshot({ path: `${OUT}gua2-${nom}.png` });
      ok(rng() === r0, `${nom}: lo guardado no cambió`);
      await a.fill(''); await p.waitForTimeout(300); ok(!(await vis(dice)), `${nom}: con los dos vacíos no falta nada`);
      await p.context().close();
    }
    ok(!err.length, 'sin errores en la página ' + err.join(' | '));
    console.log('GUA2-RANGO: TODO VERDE');
  } finally { await b.close(); execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -q`, { input: `update items set svc_attrs = '${antes.replace(/'/g, "''")}'::jsonb where id = ${it};` }); }
  process.exit(0);
})().catch((e) => { console.log('✗', e.message); process.exit(1); });
