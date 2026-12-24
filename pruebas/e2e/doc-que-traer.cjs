// DO-3 · «Qué traer» en Doctores (svc_attrs.trae, lib/salud-compat.ts · TRAE).
//   A · el consultorio lo marca en su servicio y se guarda; lo que no es de la lista no entra.   B · se lee en el servicio, antes de enviar y en la cita viva, ES/EN.
//   C · nunca en un aviso ni guardado en la cita.   D · en una cita cancelada ya no sale; sin nada marcado no hay recuadro.
// Uso: node pruebas/e2e/doc-que-traer.cjs   (base y app arriba).
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, S = 'centro-medico-quisqueya', TEL = '5705550122';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1 -q`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const visE = async (l) => { for (let i = 0; i < 60; i++) { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · ' + l.page().url()); };
const clic = async (l) => (await visE(l)).click();
const PAC = sql(`select id from users where phone = '+1${TEL}'`);
const [SVC, NOM] = sql(`select id || '|' || (name->>'es') from items where business_id = '${S}' and module = 'svc' and sell and removed_at is null and name->>'es' = 'Consulta de medicina general'`).split('|');
const ANTES = sql(`select coalesce(svc_attrs, '{}')::text from items where id = ${SVC}`), trae = () => sql(`select coalesce(svc_attrs->'trae', '[]')::text from items where id = ${SVC}`);
const NUEVAS = [];

(async () => {
  require('../lib/negocio-nuevo.cjs').sinTopeDeCitas(TEL);
  sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${PAC}' and business_id = '${S}' and status in ('pending', 'change_proposed', 'confirmed'); update items set svc_attrs = svc_attrs - 'trae' where id = ${SVC}`);
  const b = await chromium.launch(), err = [], M = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, D = { viewport: { width: 1440, height: 900 } };
  const abre = async (tel, o) => { const p = await (await b.newContext(o)).newPage(); await entrar(p, tel); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const m = await abre(TEL, M), con = await abre('5705550244', D), det = con.locator('[data-screen-label="Panel v2 · detalle"]');
  const caja = m.locator('[data-pieza="que-traer"]'), foto = (p, n) => p.screenshot({ path: OUT + `docqt-${n}.png`, fullPage: true });
  try {
    console.log('A · El consultorio lo marca');
    await m.goto(B + `/n/${S}?tab=svc`); await clic(m.getByText(NOM, { exact: true })); await visE(m.getByRole('button', { name: 'Elegir hora' })); ok(await caja.count() === 0, 'sin nada marcado no hay recuadro');
    await con.goto(B + `/panel/${S}/vendes/servicios?det=svc:${SVC}`); await visE(det.getByText('QUÉ TRAER · OPCIONAL')); ok(await con.getByText(/OPCIONES · EL CLIENTE ELIGE UNA|El paciente elige una/).count() === 0 && await con.getByText('Extras', { exact: true }).count() === 0, 'el editor no ofrece opciones ni extras: la reserva no los pide');
    await clic(det.getByRole('button', { name: 'La orden del doctor' })); await clic(det.getByRole('button', { name: /^Venir en ayunas/ })); await clic(det.getByRole('button', { name: 'Sin joyas ni ropa con metal' })); await foto(con, 'panel-d'); await clic(det.getByRole('button', { name: 'Guardar', exact: true }));
    for (let i = 0; i < 40 && !/ayuno/.test(trae()); i++) await con.waitForTimeout(250); ok(trae() === '["orden", "ayuno", "metal"]', 'se guarda lo marcado');

    console.log('B · Se lee en el servicio, antes de enviar y en la cita');
    const tiene = async () => { const t = await (await visE(caja)).innerText(); return /QUÉ TRAER\s+La orden del doctor\s+CÓMO PREPARARTE\s+Venir en ayunas: pregunta desde qué hora\s+Sin joyas ni ropa con metal\s+Lo pide Centro Médico Familiar Quisqueya, no To’Latino\. Si tomas medicinas, pregunta a tu doctor antes de dejarlas\.\s*$/.test(t); };
    // Lo que no es de la lista (escrito a mano en la base) tampoco se enseña.
    sql(`update items set svc_attrs = jsonb_set(svc_attrs, '{trae}', '["orden", "ayuno", "metal", "otra cosa"]') where id = ${SVC}`);
    await m.goto(B + `/n/${S}?tab=svc`); await clic(m.getByText(NOM, { exact: true })); ok(await tiene(), 'en el servicio'); ok(!/otra cosa/.test(await caja.first().innerText()), 'lo que no es de la lista no sale'); await foto(m, 'servicio-m');
    await clic(m.getByRole('button', { name: 'Elegir hora' })); await m.waitForURL(/\/consulta\?/);
    await clic(m.getByText('No tengo seguro', { exact: true })); await clic(m.getByText('Para mí', { exact: true })); await clic(m.getByRole('button', { name: 'Continuar' }));
    await clic(m.locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: /^\s*\d{1,2}:\d{2} (AM|PM)\s*$/ })); await clic(m.getByRole('button', { name: 'Continuar' }));
    ok(await tiene(), 'antes de enviar'); await foto(m, 'enviar-m');
    await clic(m.getByRole('button', { name: /^(Enviar solicitud|Confirmar cita)$/ })); await m.waitForURL(/\/cita\/C-\d+/); const N = m.url().match(/C-\d+/)[0]; NUEVAS.push(N);
    ok(await tiene(), 'dentro de la cita'); await foto(m, 'cita-m');
    const e = await abre(TEL, D); await e.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await e.goto(B + `/cita/${N}`); await visE(e.getByText('The doctor’s order')); await visE(e.getByText('WHAT TO BRING')); await visE(e.getByText('HOW TO GET READY')); await visE(e.getByText('No jewelry or clothes with metal')); ok(true, 'en inglés y en computadora'); await foto(e, 'cita-d');

    console.log('C · Nunca en un aviso ni guardado en la cita');
    const av = sql(`select count(*) || '|' || coalesce(string_agg(n::text, ' '), '') from notifications n where ref_kind = 'appointment' and ref_id = '${N}'`);
    ok(Number(av.split('|')[0]) > 0 && !/ayunas|fasting|joyas|jewelry|orden del doctor|doctor.s order/i.test(av), `los ${av.split('|')[0]} avisos de esa cita no lo dicen`);
    ok(!/ayun|metal|"trae"/.test(sql(`select details::text from operations where number = '${N}'`)), 'la cita no lo guarda');

    console.log('D · Cancelada, ya no sale');
    sql(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now() where number = '${N}'`); await m.goto(B + `/cita/${N}`); await visE(m.getByRole('button', { name: 'Buscar otra hora' })); ok(await caja.count() === 0, 'una cita cancelada no dice qué traer');
    ok(err.length === 0, 'sin errores en la página: ' + err.join(' · '));
  } finally {
    sql(`update items set svc_attrs = $j$${ANTES}$j$::jsonb where id = ${SVC}`);
    for (const n of NUEVAS) sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number = '${n}' and status <> 'cancelled'`);
    await b.close();
  }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
