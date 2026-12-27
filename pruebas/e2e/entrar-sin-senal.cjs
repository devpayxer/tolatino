// CTA-4 (revisión del 23 dic) · Entra y «Publica tu negocio»: si se cae la señal al pedir el código, verificarlo o poner el nombre, el botón vuelve
// a encenderse y se dice. También con una respuesta que no es JSON (un 502 del proxy). Teléfono y computadora.
// Uso: PRUEBAS_URL=… PRUEBAS_DB_CONT=… node pruebas/e2e/entrar-sin-senal.cjs [carpeta de capturas]
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const ENT = require('../lib/entorno.cjs');
const B = ENT.B, CAP = process.argv[2];
const sql = (q) => execFileSync('docker', ['exec', '-i', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: q }).toString().trim();
let n = 0, mal = 0;
const ok = (c, t) => { n++; if (!c) mal++; console.log(`${c ? '✓' : '✗'} ${t}`); };
const TEL = '5705559407', ES = 'No se pudo. Revisa tu conexión.', EN = 'Could not do it. Check your connection.';
(async () => {
  const b = await chromium.launch();
  try {
    for (const [nom, vp, ruta0] of [['teléfono', { width: 390, height: 844 }, '/entrar'], ['computadora', { width: 1280, height: 900 }, '/entrar'], ['publica-teléfono', { width: 390, height: 844 }, '/publica'], ['publica-computadora', { width: 1280, height: 900 }, '/publica']]) {
      sql(`delete from otp_codes where phone = '+1${TEL}'`);
      const c = await b.newContext({ viewport: vp }), p = await c.newPage();
      await p.goto(B + ruta0, { waitUntil: 'networkidle' });
      const boton = (t) => p.getByRole('button', { name: t }).first();
      const aviso = (t) => p.getByText(t).first().waitFor({ timeout: 8000 }).then(() => true, () => false);
      const caso = async (ruta, texto, accion, que) => {
        await p.route('**' + ruta, accion);
        await boton(texto).click();
        ok(await aviso(ES), `${nom} · ${que}: lo dice`);
        ok(await boton(texto).isEnabled(), `${nom} · ${que}: el botón sigue encendido`);
        await p.unroute('**' + ruta);
      };
      const corta = (r) => r.abort('internetdisconnected');
      await p.getByLabel(/^(Tu teléfono|Your phone)$/).first().fill(TEL);
      await caso('/api/cuenta/codigo', /^Enviarme el código$/, corta, 'pedir el código sin señal');
      if (CAP) await p.screenshot({ path: `${CAP}/entrar-sin-senal-${nom}.png` });
      await caso('/api/cuenta/codigo', /^Enviarme el código$/, (r) => r.fulfill({ status: 502, contentType: 'text/html', body: '<h1>502</h1>' }), 'el servidor contesta un 502');
      const resp = p.waitForResponse('**/api/cuenta/codigo'); await boton(/^Enviarme el código$/).click(); const j = await (await resp).json();
      ok(j.ok === true, `${nom} · con señal otra vez, el código sale sin recargar`);
      await p.getByLabel('Código', { exact: true }).first().fill(j.codigoPrueba);
      await caso('/api/cuenta/verificar', /^Verificar$/, corta, 'verificar sin señal');
      await c.close();
    }
    const c = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await c.newPage();
    await p.goto(B + '/entrar', { waitUntil: 'networkidle' }); await p.getByRole('button', { name: 'English' }).click();
    await p.getByLabel(/^(Tu teléfono|Your phone)$/).first().fill(TEL); await p.route('**/api/cuenta/codigo', (r) => r.abort());
    await p.getByRole('button', { name: /^Text me the code$/ }).first().click();
    ok(await p.getByText(EN).first().waitFor({ timeout: 8000 }).then(() => true, () => false), 'en inglés, el aviso sale en inglés');
  } finally { await b.close(); }
  console.log(mal ? `✗ ${mal} de ${n}` : `✓ ${n} de ${n}`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
