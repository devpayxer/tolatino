// ING-4 · El título de la pestaña sale en el idioma elegido (cookie tl_lang): sin sesión y con sesión, en inglés y en español.
// Uso: PRUEBAS_URL=… PRUEBAS_DB_CONT=… node pruebas/e2e/titulo-en-ingles.cjs
const ENT = require('../lib/entorno.cjs');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = ENT.B;
let fallas = 0;
const ok = (c, m) => { if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return r.json().catch(() => ({})); }, [u, b]);
const SIN = [
  ['/entrar', 'Entra', 'Sign in'],
  ['/buscar', 'Buscar', 'Search'],
  ['/negocios', 'Negocios', 'Businesses'],
  ['/eventos', 'Eventos', 'Events'],
  ['/soporte', 'Soporte', 'Support'],
];
const CON = [
  ['/cuenta', 'Mi cuenta', 'My account'],
  ['/cuenta/ajustes', 'Ajustes', 'Settings'],
  ['/cuenta/pedidos', 'Pedidos', 'Orders'],
];
const mirar = async (p, lista, lang, quien) => {
  await p.context().addCookies([{ name: 'tl_lang', value: lang, url: B }]);
  for (const [ruta, es, en] of lista) {
    const quiere = `${lang === 'en' ? en : es} · To'Latino`;
    await p.goto(B + ruta, { timeout: 180000 });
    await p.waitForFunction((t) => document.title === t, quiere, { timeout: 20000 }).catch(() => {});
    const hay = await p.title();
    ok(hay === quiere, `${quien} · ${lang} · ${ruta}: «${hay}» (esperado «${quiere}»)`);
  }
};

(async () => {
  const tel = telefonoLibre('570555');
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${tel}', now(), 'Tito', 'Titulo', 'hzl', true)`);
  const nav = await chromium.launch();
  try {
    const p = await (await nav.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    for (const l of ['en', 'es']) await mirar(p, SIN, l, 'sin sesión');
    await p.goto(B + '/entrar', { timeout: 180000 });
    sql(`delete from otp_codes where phone = '+1${tel}'`);
    const a = await api(p, '/api/cuenta/codigo', { telefono: tel });
    await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba });
    for (const l of ['en', 'es']) await mirar(p, CON, l, 'con sesión');
  } finally { await nav.close(); }
  console.log(fallas ? `${fallas} falla(s)` : 'todo en verde');
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
