// QA2 · Panel del negocio sin red: guardar «Quiénes somos» con el teléfono sin conexión dejaba la página EN BLANCO (Next recargaba la página entera al
// fallar la acción del servidor: se perdía lo escrito y no salía ningún aviso). Ahora el panel avisa «Sin conexión», no llama al servidor y lo escrito
// sigue ahí; al volver la red, Guardar funciona y queda en la base. Negocio propio de la corrida (publicado por /publica).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const { publicarBarberia, medios } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B;
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
(async () => {
  const b = await chromium.launch();
  const N = await publicarBarberia(b); console.log('negocio nuevo:', N.id);
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await medios(c);
  const p = await c.newPage();
  await p.goto(B + '/entrar'); const a = await api(p, '/api/cuenta/codigo', { telefono: N.tel }); await api(p, '/api/cuenta/verificar', { telefono: N.tel, codigo: a.codigoPrueba });
  await p.goto(B + `/panel/${N.id}/pagina/about`); await p.locator('text=MARCA LO QUE HAY').waitFor();
  const texto = 'Escrito sin red ' + (Date.now() % 997);
  await p.locator('textarea').first().fill(texto);
  await c.setOffline(true);
  await p.getByText('Guardar', { exact: true }).last().click(); await p.waitForTimeout(2500);
  ok((await p.locator('textarea').count()) >= 1, 'sin red: la pantalla sigue ahí (no se puso en blanco)');
  ok((await p.locator('textarea').first().inputValue()) === texto, 'sin red: lo escrito sigue en el campo');
  ok(/Sin conexión/.test(await p.locator('body').innerText()), 'sin red: dice «Sin conexión»');
  ok(sql(`select coalesce(about->>'es', '') from businesses where id = '${N.id}'`) !== texto, 'sin red: no se guardó nada');
  await c.setOffline(false); await p.waitForTimeout(500);
  await p.getByText('Guardar', { exact: true }).last().click(); await p.locator('text=Guardado · ya se ve en tu página').waitFor({ timeout: 15000 });
  ok(sql(`select about->>'es' from businesses where id = '${N.id}'`) === texto, 'con red otra vez: Guardar funciona y queda en la base');
  await b.close();
  console.log(`\n${n} comprobaciones`);
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
