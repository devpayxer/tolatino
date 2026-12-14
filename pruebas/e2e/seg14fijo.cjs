// 14 dic · Seguridad · S-07 · El repartidor fijo de un negocio sin alta de independiente, en la pantalla REAL (navegador contra el servidor): con la
// dirección de Documentos o de Cobros ve su Cuenta («TU CUENTA»), no esas pantallas (el servidor decide, no el menú); control: la de «Dónde trabajo» sí
// abre. Teléfono (390) y escritorio (1280), con captura. Lo de las acciones y el 360° del Super Admin lo prueba pruebas/e2e/seg14quitado.cjs.
// Juan (+1 570 555 0144) es el fijo de la semilla (0049). Uso: node pruebas/e2e/seg14fijo.cjs (con las variables de tu base y tu servidor).
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
const { chromium, devices } = require('playwright');
const B = ENT.B, OUT = path.join(ENT.S, 'cap', 'seg14'); fs.mkdirSync(OUT, { recursive: true });
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
(async () => {
  let br = null;
  try {
    const juan = sql(`select u.id from users u where u.phone = '+15705550144'`);
    ok(sql(`select exists (select 1 from delivery_drivers d where d.user_id = '${juan}' and d.kind = 'fixed' and d.status = 'active') and not exists (select 1 from driver_profiles p where p.user_id = '${juan}' and p.indep_status <> 'none')`) === 't', 'Juan es fijo de un negocio y no tiene alta de independiente');
    br = await chromium.launch();
    for (const [nombre, dev] of [['telefono', { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }], ['escritorio', { viewport: { width: 1280, height: 860 } }]]) {
      console.log(`\n${nombre}`);
      const c = await br.newContext({ ...dev, locale: 'es-US' }), p = await c.newPage();
      await entrar(p, '5705550144');
      const ve = async (t) => { for (let i = 0; i < 40; i++) { if (await p.getByText(t, { exact: true }).first().isVisible().catch(() => false)) return true; await p.waitForTimeout(250); } return false; };
      for (const sub of ['docs', 'cobros']) {
        await p.goto(`${B}/repartidor?t=perfil&c=${sub}`);
        ok(await ve('TU CUENTA'), `con ?c=${sub} ve su Cuenta, no esa pantalla`);
        ok(!(await p.getByText('Cobros', { exact: true }).first().isVisible().catch(() => false)) && !(await p.getByText('Documentos', { exact: true }).first().isVisible().catch(() => false)), `y su Cuenta no le ofrece Documentos ni Cobros (?c=${sub})`);
        await p.screenshot({ path: path.join(OUT, `fijo-${sub}-${nombre}.png`) });
      }
      await p.goto(`${B}/repartidor?t=perfil&c=trabajo`);
      ok(!(await ve('TU CUENTA')) || await p.getByText('Dónde trabajo').first().isVisible(), 'control: «Dónde trabajo» sí abre por su dirección');
      await c.close();
    }
  } catch (x) { fallas++; console.error('✗', x.message); }
  finally { if (br) await br.close(); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones${fallas ? ' · FALLA' : ''}`);
  process.exit(fallas ? 1 : 0);
})();
