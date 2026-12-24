// DO-7 · En cuántas visitas va un tratamiento de Doctores (svc_attrs.fases, lib/salud-compat.ts · fasesDe).
//   A · el consultorio lo escribe en su servicio; no se guarda si no cuadra con el precio.   B · se lee en el servicio y antes de enviar, teléfono y computadora, ES/EN.
//   C · si el precio cambia por otro lado, o es gratis, no salen dos precios que se contradicen.   D · el servidor no se fía de la pantalla.
// Uso: node pruebas/e2e/doc-visitas.cjs   (base y app arriba).
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, S = 'centro-medico-quisqueya', TEL = '5705550122';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1 -q`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const visE = async (l) => { for (let i = 0; i < 60; i++) { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · ' + l.page().url()); };
const clic = async (l) => (await visE(l)).click();
const SVC = sql(`insert into items (business_id, module, name, price_cents, duration_min, status, section_id, svc_kind, svc_attrs) select '${S}', 'svc', '{"es":"Corona de prueba","en":"Test crown"}', 90000, 30, 'live', section_id, 'cons', '{}' from items where business_id = '${S}' and module = 'svc' and sell and removed_at is null and name->>'es' = 'Consulta de medicina general' returning id`);
sql(`insert into staff_services (item_id, member_id) select ${SVC}, member_id from staff_services where item_id = (select id from items where business_id = '${S}' and name->>'es' = 'Consulta de medicina general' and removed_at is null)`);
const SIN = sql(`select uninsured from health_settings where business_id = '${S}'`) === 'f' ? 'false' : 'true';
const fases = () => sql(`select coalesce(svc_attrs->'fases', '[]')::text from items where id = ${SVC}`);

(async () => {
  const b = await chromium.launch(), err = [], M = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, D = { viewport: { width: 1440, height: 900 } };
  const abre = async (tel, o) => { const p = await (await b.newContext(o)).newPage(); await entrar(p, tel); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const m = await abre(TEL, M), con = await abre('5705550244', D), det = con.locator('[data-screen-label="Panel v2 · detalle"]');
  const caja = (p) => p.locator('[data-pieza="visitas"]'), foto = (p, n) => p.screenshot({ path: OUT + `docvi-${n}.png`, fullPage: true });
  const ficha = async () => { await m.goto(B + `/n/${S}?tab=svc`); await clic(m.getByText('Corona de prueba', { exact: true })); await visE(m.getByRole('button', { name: 'Elegir hora' })); };
  try {
    console.log('A · El consultorio lo escribe');
    await ficha(); ok(await caja(m).count() === 0, 'sin visitas dichas no hay recuadro');
    await con.goto(B + `/panel/${S}/vendes/servicios?det=svc:${SVC}`); await clic(det.getByRole('button', { name: 'Va en varias visitas' })); await clic(det.getByRole('button', { name: 'Agregar otra visita' }));
    const nom = det.getByPlaceholder(/^(Examen y molde|Poner la corona)$/), en = det.getByPlaceholder(/^(Exam and mold|Place the crown)$/), pre = det.getByPlaceholder('0', { exact: true });
    ok(await nom.count() === 3, 'tres visitas para llenar');
    const N = await pre.count(), pr = (i) => pre.nth(N - 3 + i);
    for (const [i, x, y, p] of [[0, 'Examen y molde', 'Exam and mold', '200'], [1, 'Corona provisional', 'Temporary crown', '300'], [2, 'Poner la corona', '', '300']]) { await nom.nth(i).fill(x); if (y) await en.nth(i).fill(y); await pr(i).fill(p); }
    await visE(det.getByText('Lo que cuestan las visitas no cuadra con el precio del servicio.')); await clic(det.getByRole('button', { name: 'Guardar', exact: true })); await con.waitForTimeout(2500);
    ok(fases() === '[]', '$200 + $300 + $300 no son $900: avisa y no se guarda');
    await pr(2).fill('400'); ok(await det.evaluate((x) => [...x.querySelectorAll('button')].every((y) => y.getBoundingClientRect().right <= x.getBoundingClientRect().right + 1)), 'ningún botón se sale del panel'); await foto(con, 'panel-d'); await clic(det.getByRole('button', { name: 'Guardar', exact: true })); for (let i = 0; i < 40 && fases() === '[]'; i++) await con.waitForTimeout(250);
    ok(JSON.stringify(JSON.parse(fases()).map((f) => [f.es, f.en, f.cents])) === '[["Examen y molde","Exam and mold",20000],["Corona provisional","Temporary crown",30000],["Poner la corona","Poner la corona",40000]]', 'con las tres sumando $900 se guarda: ' + fases());

    console.log('B · Se lee en el servicio y antes de enviar');
    const dice = async (p) => (await (await visE(caja(p))).innerText()).replace(/\s+/g, ' ');
    const T = /EN 3 VISITAS · SIN SEGURO 1\. Examen y molde \$200 2\. Corona provisional \$300 3\. Poner la corona \$400 .*sin seguro y puede cambiar.*Se paga allá\. .*estimado por escrito\./;
    await ficha(); ok(T.test(await dice(m)), 'en el servicio, con el precio de cada una y el estimado por escrito'); await foto(m, 'servicio-m');
    await clic(m.getByRole('button', { name: 'Elegir hora' })); await m.waitForURL(/\/consulta\?/); await clic(m.getByText('No tengo seguro', { exact: true })); await clic(m.getByText('Para mí', { exact: true })); await clic(m.getByRole('button', { name: 'Continuar' }));
    await clic(m.locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: /^\s*\d{1,2}:\d{2} (AM|PM)\s*$/ })); await clic(m.getByRole('button', { name: 'Continuar' })); ok(T.test(await dice(m)), 'antes de enviar'); await foto(m, 'enviar-m');
    const e = await abre(TEL, D); await e.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await e.goto(B + `/n/${S}/consulta?s=${SVC}`); ok(/IN 3 VISITS · UNINSURED 1\. Exam and mold \$200 .*right to ask for the estimate in writing/.test(await dice(e)), 'en inglés y en computadora'); await foto(e, 'enviar-d');

    console.log('C · Nunca dos precios que se contradicen');
    sql(`update items set price_cents = 95000 where id = ${SVC}`); await ficha(); let t = await dice(m); ok(/EN 3 VISITAS 1\. Examen y molde 2\./.test(t) && !/\$\d/.test(t), 'si el precio cambió por otro lado, las visitas salen sin precio');
    sql(`update items set price_cents = 90000 where id = ${SVC}; update health_settings set uninsured = false where business_id = '${S}'`); await ficha(); t = await dice(m); sql(`update health_settings set uninsured = true where business_id = '${S}'`); ok(!/\$|SIN SEGURO|estimado/.test(t), 'si no atienden sin seguro, no dicen precio sin seguro');
    sql(`update items set price_cents = 0, is_free = true where id = ${SVC}`); await ficha(); t = await dice(m); ok(/1\. Examen y molde 2\./.test(t) && !/\$|precio|Se paga/.test(t), 'gratis: ni precio ni «se paga allá»');
    sql(`update items set price_cents = 90000, is_free = false, svc_kind = 'pack' where id = ${SVC}`); await m.goto(B + `/n/${S}?tab=svc`); await clic(m.getByText('Corona de prueba', { exact: true })); await visE(m.getByRole('button', { name: 'Elegir hora' })); ok(await caja(m).count() === 0, 'un paquete dice sus sesiones, no estas visitas');

    console.log('D · El servidor');
    const { limpiarSP } = require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/servicios.ts'), f = (cents, n = 'Visita') => ({ es: n, en: '', cents }), g = (k, cents, a) => limpiarSP('salud', k, cents, a);
    for (const [q, r] of [['una sola', g('cons', 90000, { fases: [f(0)] })], ['siete', g('cons', 90000, { fases: Array(7).fill(f(0)) })], ['un precio negativo', g('cons', 90000, { fases: [f(-1), f(0)] })], ['un precio con letras', g('cons', 90000, { fases: [f('x'), f(0)] })], ['una sin nombre', g('cons', 90000, { fases: [f(0), f(0, '')] })], ['más que el precio', g('cons', 90000, { fases: [f(90000), f(0)] })], ['precio en las visitas de un servicio sin precio', g('cotiza', 0, { fases: [f(100), f(100)] })], ['menos que el «desde»', g('cotiza', 90000, { fases: [f(100), f(100)] })]]) ok(r.ok === false, `no acepta ${q}`);
    ok(g('cotiza', 90000, { fases: [f(50000), f(60000)] }).a?.fases?.length === 2 && g('cons', 0, { fases: [f(0), f(0)] }).a?.fases?.length === 2 && g('pack', 90000, { fases: [f(0), f(0)] }).a?.fases === undefined, 'sí lo que suma más que un «desde» y lo que va sin precio; un paquete no lo lleva');
    ok(err.length === 0, 'sin errores en la página: ' + err.join(' · '));
  } finally {
    sql(`update health_settings set uninsured = ${SIN} where business_id = '${S}'`);
    sql(`delete from staff_services where item_id = ${SVC}; delete from items where id = ${SVC}`); await b.close();
  }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
