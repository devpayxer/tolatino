// 23 dic (Niños y Deporte · ND-2 y ND-8) · Lo que se dice y lo que se guarda al inscribirse.
// Membresía: el contrato y la cuota de inscripción se ven antes de enviar; si subieron con la página abierta no se envía nada y se enseña lo nuevo; al volver a tocar se copian en
// la solicitud y los ven la persona y el gimnasio. Niños: la escuela solo se pide después de la escuela; en una guardería ni se pide ni se guarda, aunque alguien la mande.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, NIN = 'guarderia-mis-angelitos', AFT = 'after-school-estrellas', GYM = 'power-gym-hzl', CLI = '5705550122';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let mal = 0; const ok = (c, m) => { if (!c) mal++; console.log(c ? '  ✓' : '  ✗ ASSERT', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { await l.first().waitFor({ state: 'attached', timeout: 15000 }); const t = Date.now(); let x; while (!(x = await vis(l)) && Date.now() - t < 8000) await new Promise((r) => setTimeout(r, 150)); if (!x) throw new Error('no visible: ' + l); await x.click(); };
const espera = async (f, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const dice = (p, re) => espera(async () => !!(await vis(p.getByText(re))));
const texto = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
const enviar = (p) => clic(p.getByRole('button', { name: 'Enviar solicitud' }));
const salio = async (p) => { await p.waitForURL(/\/insc\/I-\d+/, { timeout: 15000 }); return p.url().match(/I-\d+/)[0]; };
async function hastaRevisar(p, neg, svc, o = {}) {
  const sigue = p.getByRole('button', { name: 'Continuar' });
  await p.goto(`${B}/n/${neg}/inscribirme?svc=${svc}`); await sigue.first().waitFor();
  if (o.nino) { await (await vis(p.getByLabel('Nombre de pila'))).fill('Mateo'); await (await vis(p.getByLabel('Edad', { exact: true }))).selectOption(String(o.nino)); if (o.escuela) await (await vis(p.getByLabel('Escuela'))).fill(o.escuela); await clic(p.getByRole('checkbox', { name: /Soy su mamá/ })); }
  await clic(sigue); await clic(sigue); await p.getByText('BUENO SABER').first().waitFor();
}

(async () => {
  const svc = (n, k) => sql(`select id from items where business_id = '${n}' and svc_kind = '${k}' and removed_at is null order by id limit 1`), MEMB = svc(GYM, 'mes'), GUARD = svc(NIN, 'semana'), AS = svc(AFT, 'semana'), TRES = `('${NIN}', '${AFT}', '${GYM}')`;
  // Lo que había, para dejarlo igual.
  const vuelta = [sql(`select format('update insc_settings set contract_m = %s, cancel_fee_cents = %s, signup_cents = %s where business_id = %L;', contract_m, cancel_fee_cents, signup_cents, business_id) from insc_settings where business_id = '${GYM}'`),
    sql(`select format('update care_openings set openings = %s where id = %s;', openings, id) from care_openings where business_id = '${NIN}'`),
    sql(`select format('update class_groups set seats_booked = %s, starts_on = %L where id = %s;', seats_booked, starts_on, id) from class_groups where business_id in ${TRES}`)];
  const limpia = () => sql(`update operations set status = 'cancelled', cancelled_by = 'system' where kind = 'enrollment' and business_id in ${TRES} and status in ('pending', 'change_proposed', 'confirmed'); update class_groups set seats_booked = 0 where business_id in ${TRES}`);
  const cond = (con, sal, ins) => sql(`update insc_settings set contract_m = ${con}, cancel_fee_cents = ${sal}, signup_cents = ${ins} where business_id = '${GYM}'`);
  limpia(); cond(6, 5000, 3000);
  sql(`update care_openings set openings = 3 where business_id = '${NIN}' and removed_at is null; update class_groups set starts_on = current_date + 9 where business_id in ${TRES} and status = 'open' and starts_on < current_date + 9 and coalesce(ends_on, current_date + 9) >= current_date + 9;
    update users set first_name = coalesce(nullif(first_name, ''), 'Prueba') where phone in ('+1${CLI}', '+15705550388', '+15705550411')`);
  // El programa de la semilla no tiene dueño: se le pone para esta prueba y al final se quita.
  const M = sql(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) select '${AFT}', id, 'owner', 'Dueña de prueba', 'active', '{all}' from users where phone = '+15705550388' and not exists (select 1 from business_members where business_id = '${AFT}' and kind = 'owner' and status = 'active') returning id`);
  const b = await chromium.launch(), err = [];
  const ctx = async (tel, w = 390) => { const p = await (await b.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: 2 })).newPage(); p.on('pageerror', (e) => err.push(e.message)); await entrar(p, tel); return p; };
  try {
    const cli = await ctx(CLI), nin = await ctx('5705550388'), gym = await ctx('5705550411', 1280);
    // 1 · La cuota se ve antes de enviar; subió con la página abierta: no sale y se enseña lo nuevo.
    await hastaRevisar(cli, GYM, MEMB); const t = await texto(cli);
    ok(/CUOTA DE INSCRIPCIÓN \$30 · una vez, en el lugar/.test(t), '«Revisa y envía» dice la cuota de inscripción'); ok(/Contrato de 6 meses · cancelar antes cuesta \$50/.test(t), 'y el contrato con lo que cuesta salirse');
    ok(/TOTAL \$\d+ AL MES \+ \$30/.test(t), 'la barra de abajo la suma al total'); await cli.screenshot({ path: OUT + 'ic-revisa-m.png', fullPage: true });
    const cuantas = () => sql(`select count(*) from operations where kind = 'enrollment'`), n0 = cuantas(); cond(6, 5000, 4500); await enviar(cli);
    ok(await dice(cli, /Cuota de inscripción: \$45 · una vez/), 'subió con la página abierta: lo dice'); ok(cuantas() === n0, 'y no se envió nada');
    ok(await espera(async () => /CUOTA DE INSCRIPCIÓN \$45 · una vez/.test(await texto(cli))), 'el resumen ya enseña la nueva'); await cli.screenshot({ path: OUT + 'ic-cambio-m.png', fullPage: true });
    await enviar(cli); const I1 = await salio(cli); ok(sql(`select details->>'signup_cents' from operations where number = '${I1}'`) === '4500', `se copia en la solicitud (${I1})`);
    cond(0, 0, 0); await cli.reload(); await cli.getByText('PENDIENTE').first().waitFor(); ok(/CUOTA DE INSCRIPCIÓN \$45 · una vez/.test(await texto(cli)), 'Tu inscripción guarda la que aceptó, aunque el gimnasio la cambie'); await cli.screenshot({ path: OUT + 'ic-insc-m.png', fullPage: true });
    await gym.goto(`${B}/panel/${GYM}/hoy?det=insc:${I1}`); ok(await dice(gym, /\$45 · una vez, en el lugar/), 'el gimnasio ve la misma'); await gym.screenshot({ path: OUT + 'ic-panel-d.png' });
    // 2 · Bajó con la página abierta: vale la de ahora, y «sin cuota» se dice.
    limpia(); cond(0, 0, 2000); await hastaRevisar(cli, GYM, MEMB); cond(0, 0, 0); await enviar(cli); const I2 = await salio(cli); await cli.getByText('PENDIENTE').first().waitFor();
    ok(sql(`select details->>'signup_cents' from operations where number = '${I2}'`) === '0' && /Sin cuota de inscripción/.test(await texto(cli)), 'bajó con la página abierta: vale la menor y se dice');
    // 3 · La escuela del niño: la guardería no la pide y, si alguien la manda a mano, el servidor no la guarda.
    limpia(); await cli.goto(`${B}/n/${NIN}/inscribirme?svc=${GUARD}`); await cli.getByLabel('Nombre de pila').first().waitFor(); ok(!(await vis(cli.getByLabel('Escuela'))), 'la guardería no pide la escuela');
    let mando = false; await cli.route('**/inscribirme**', (r) => { const d = r.request().method() === 'POST' ? r.request().postData() ?? '' : ''; if (!d.includes('"escuela":null')) return r.continue(); mando = true; return r.continue({ postData: d.replace('"escuela":null', '"escuela":"Escuela Central"') }); });
    await hastaRevisar(cli, NIN, GUARD, { nino: 2 }); await enviar(cli); const I3 = await salio(cli); await cli.unroute('**/inscribirme**'); ok(mando, 'una solicitud alterada manda la escuela');
    await nin.goto(`${B}/panel/${NIN}/hoy?det=insc:${I3}`); await nin.getByText('Mateo').first().waitFor(); ok(!/Escuela Central/.test(await texto(nin)), 'el servidor no la guardó');
    await hastaRevisar(cli, AFT, AS, { nino: 7, escuela: 'Escuela Central' }); await enviar(cli); const I4 = await salio(cli);
    if (M) { await nin.goto(`${B}/panel/${AFT}/hoy?det=insc:${I4}`); ok(await dice(nin, /Escuela Central/), 'después de la escuela sí se pide y el lugar la ve'); }
    ok(err.length === 0, 'sin errores en el navegador' + (err.length ? ': ' + err.join(' | ') : ''));
  } finally { limpia(); sql(vuelta.filter(Boolean).join('\n')); if (M) sql(`delete from business_members where id = '${M}'`); await b.close(); }
  if (mal) { console.log(`insc-condiciones: ${mal} fallos`); process.exit(1); }
  console.log('OK insc-condiciones');
})().catch((e) => { console.error(e); process.exit(1); });
