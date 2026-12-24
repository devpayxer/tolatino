// 24 dic · Seguridad · S-46 · El botón del equipo y las solicitudes de una vacante, de punta a punta y con navegador: ocultar por otra cosa no las toca; por seguridad las cierra,
// avisa a quien aplicó y el negocio deja de recibir sus datos; volver a mostrarla no las reabre; y al ocultar el negocio entero por seguridad se cierran las de todas sus vacantes.
// Uso: node pruebas/e2e/s46-vacante-boton.cjs   (con el servidor levantado)
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const { publicarBarberia } = require('../lib/negocio-nuevo.cjs');
const OUT = ENT.S + '/cap/', B = ENT.B; require('fs').mkdirSync(OUT, { recursive: true });
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let malos = 0; const ok = (c, m) => { console.log(`  ${c ? '✓' : '✗'}`, m); if (!c) malos++; };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const espera = async (f, v) => { for (let i = 0; i < 60; i++) { if (f() === v) return true; await new Promise((r) => setTimeout(r, 250)); } console.log('    quedó en', f()); return false; };
const SEG = 'Seguridad o posible estafa', OTRA = 'Otra cosa: fotos, datos, repetido';
let N = null;
const limpiar = () => { if (N) sql(`update job_postings set status = 'removed' where business_id = '${N}'; update businesses set status = 'hidden' where id = '${N}' and status = 'active'`); };
/* El botón de la fila de esa vacante. AdminList no marca sus filas (role=listitem), así que se sube desde el título hasta la primera caja con acciones
   y se exige que tenga UN solo botón de vacante: si tuviera dos, sería la lista entera y el botón podría ser el de otra. */
const suBoton = async (a, titulo, boton) => {
  const caja = a.getByText(titulo, { exact: true }).last().locator('xpath=ancestor::div[.//*[text()="Ocultar la vacante" or text()="Mostrar la vacante"]][1]');
  await caja.waitFor({ timeout: 15000 });
  const n = await caja.getByText(/^(Ocultar|Mostrar) la vacante$/).count();
  if (n !== 1) throw new Error(`«${titulo}»: ${n} botones en su caja, tenía que haber uno`);
  return caja.getByText(boton, { exact: true });
};
(async () => {
  const b = await chromium.launch(); const err = []; const P = [];
  const pag = async (o, t) => { const p = await (await b.newContext(o)).newPage(); P.push(p); p.on('pageerror', (e) => err.push(t + ' ' + e.message)); return p; };
  try {
    const n = await publicarBarberia(b); N = n.id;
    sql(`update businesses set modules_on = array(select distinct x from unnest(coalesce(modules_on, '{}') || array['jobs']) x) where id = '${N}'`); // un negocio nuevo nace con Jobs apagado
    const cli = `(select id from users where phone = '+15705550122')`;
    const vac = (t) => sql(`insert into job_postings (business_id, city_id, title, pay_from_cents, days, start_min, end_min, openings, status, published_at) select id, city_id, '{"es":"${t}","en":"${t}"}', 1500, '{1,2}', 540, 1020, 1, 'live', now() from businesses where id = '${N}' returning id`).split('\n')[0];
    const sol = (v, st) => sql(`insert into job_applications (number, job_id, business_id, city_id, user_id, name, phone, experience, days, languages, note, status) select 'J-' || nextval('job_app_number_seq'), ${v}, id, city_id, ${cli}, 'Nora Quintana', '+15705550197', 1, '{1}', '{es}', 'Puedo el lunes', '${st}' from businesses where id = '${N}' returning number`).split('\n')[0];
    const de = (num) => sql(`select status || ' ' || (cut_at is not null) from job_applications where number = '${num}'`);
    const avisos = (num) => sql(`select count(*) from notifications where ref_id = '${num}'`);
    const v1 = vac('Barbero s46 uno'), v2 = vac('Barbero s46 dos'), s1 = sol(v1, 'sent'), s2 = sol(v2, 'contact');

    const a = await pag({ viewport: { width: 1440, height: 900 } }, 'equipo'), d = await pag({ viewport: { width: 1440, height: 900 } }, 'dueño'), m = await pag({ ...devices['iPhone 13'] }, 'persona');
    await entrar(a, '5705550199'); await entrar(d, n.tel); await entrar(m, '5705550122');
    const oculta = async (t, causa) => {
      await a.goto(B + `/admin/negocios/${N}?tab=cont`); await a.getByText(/^VACANTES · /).first().waitFor();
      await (await suBoton(a, t, 'Ocultar la vacante')).click();
      await clic(a.getByText(causa, { exact: true })); await clic(a.getByText('Vacante falsa o engañosa')); await clic(a.getByText('Confirmar', { exact: true }));
    };
    const panel = async (v) => { await d.goto(B + `/panel/${N}/vendes/jobs`); await d.waitForLoadState('networkidle'); await clic(d.getByText(v === v1 ? 'Barbero s46 uno' : 'Barbero s46 dos')); await d.waitForTimeout(1500); return (await d.locator('body').innerText()) + (await d.content()); };

    console.log('1 · Por otra cosa');
    ok(/Nora Quintana/.test(await panel(v1)), 'antes, el negocio ve a quien aplicó');
    await oculta('Barbero s46 uno', OTRA);
    ok(await espera(() => sql(`select coalesce(hidden_cause, '') from job_postings where id = ${v1}`), 'otra'), 'la vacante queda oculta');
    ok(de(s1) === 'sent false' && avisos(s1) === '0', 'su solicitud sigue y nadie recibe aviso');

    console.log('2 · Por seguridad');
    await oculta('Barbero s46 dos', SEG);
    ok(await espera(() => de(s2), 'withdrawn true'), 'su solicitud se cierra');
    ok(await espera(() => avisos(s2), '1'), 'quien aplicó recibe un aviso, y uno solo');
    ok(!/estafa|seguridad|scam|safety/i.test(sql(`select row_to_json(n)::text from notifications n where ref_id = '${s2}'`)), 'el aviso no dice el motivo');
    ok(de(s1) === 'sent false', 'la de la otra vacante no se toca');
    ok(sql(`select after->>'solicitudes_cerradas' from audit_entries where target_id = '${N}' and action = 'vacante.ocultar' order by id desc limit 1`) === '1', 'queda en la auditoría cuántas se cerraron');
    await m.goto(B + `/solicitud/${s2}`); await m.getByText('Esta vacante ya no está disponible').first().waitFor({ timeout: 15000 }); ok(true, 'la persona lee que la vacante ya no está disponible');
    await m.waitForTimeout(500); await m.screenshot({ path: OUT + 's46-persona.png' });
    const x = await panel(v2); ok(!/Quintana|0197|Puedo el lunes/.test(x) && /Nora Q\./.test(x), 'el negocio ya no recibe apellido, teléfono ni nota');
    await d.screenshot({ path: OUT + 's46-panel.png' });

    console.log('3 · Volver a mostrarla');
    await a.goto(B + `/admin/negocios/${N}?tab=cont`); await a.getByText(/^VACANTES · /).first().waitFor();
    await (await suBoton(a, 'Barbero s46 dos', 'Mostrar la vacante')).click();
    await clic(a.getByText('No rompe las reglas')); await clic(a.getByText('Confirmar', { exact: true }));
    ok(await espera(() => sql(`select hidden_at is null from job_postings where id = ${v2}`), 't'), 'se ve otra vez');
    ok(de(s2) === 'withdrawn true' && avisos(s2) === '1', 'lo cerrado sigue cerrado y no avisa otra vez');
    await m.goto(B + `/n/${N}/empleo/${v2}/aplicar`); await m.getByText('TUS DATOS').first().waitFor({ timeout: 15000 }); ok(true, 'la persona puede volver a aplicar');

    console.log('4 · El negocio entero por seguridad');
    const s3 = sol(v2, 'interview');
    await a.goto(B + `/admin/negocios/${N}`); await clic(a.getByText('Ocultar', { exact: true })); await clic(a.getByText(SEG, { exact: true }));
    await a.locator('textarea').last().fill('Pide dinero para aplicar'); await clic(a.getByText('Confirmar', { exact: true }));
    ok(await espera(() => sql(`select status || ' ' || coalesce(hidden_cause, '') from businesses where id = '${N}'`), 'hidden seguridad'), 'el negocio queda oculto por seguridad');
    ok(await espera(() => de(s1) + ' · ' + de(s3), 'withdrawn true · withdrawn true'), 'se cierran las de todas sus vacantes, también la que estaba oculta por otra cosa');
    ok(await espera(() => avisos(s1) + avisos(s3), '11'), 'un aviso por solicitud');
    ok(err.length === 0, 'sin errores en las pantallas ' + err.join(' | '));
  } catch (e) { malos++; console.log('  ✗', e.message); for (const [i, p] of P.entries()) { await p.screenshot({ path: OUT + `s46-falla-${i}.png` }).catch(() => undefined); console.log('    url', p.url()); } }
  try { limpiar(); } catch (e) { console.log('  ✗ limpiar', e.message); malos++; }
  await b.close(); console.log(malos ? `${malos} mal` : 'OK'); process.exit(malos ? 1 : 0);
})();
