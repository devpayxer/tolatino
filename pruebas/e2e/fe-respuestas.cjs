// Ig-1 e Ig-4 · Iglesias: la página contesta solo lo que el lugar contestó; «la ayuda de hoy» sale de su horario (S4, S5); fechas especiales, hora de fin, «Horarios
// actualizados el…» y la transmisión (nunca un enlace para dar). Plan: docs/diseno/plan/iglesias-completa.md; comparado con MassTimes y Church Center.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, NEG = 'parroquia-santa-maria', DES = 'despensa-manos-unidas', MET = 'iglesia-metodista-esperanza', FUN = 'funeraria-la-paz', ORA = 'linea-oracion-luz-del-valle';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -v ON_ERROR_STOP=1 -U tolatino -d tolatino -qAt`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
// 24 dic · Entre dos toques pasan al menos 650 ms, como con una persona: el panel no cuenta un toque en el mismo punto y sobre otra fila antes de 600 ms (toqueDeRebote,
// packages/ui › Bloques), y Playwright desplaza la página hasta dejar los botones en ese mismo punto. Con la máquina rápida, «Siguen igual» caía a 570 ms y se perdía.
let ultimoClic = 0;
const clic = async (l) => { const falta = 650 - (Date.now() - ultimoClic); if (falta > 0) await new Promise((r) => setTimeout(r, falta));
  for (let i = 0; i < 24; i++) { const x = await vis(l); if (x) { await x.click(); ultimoClic = Date.now(); return; } await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const ve = (l) => l.first().waitFor({ timeout: 6000 }).then(() => true).catch(() => false);
const espera = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const barrer = () => execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`).toString();
const eta = (n) => sql(`select category_attrs->'tarjeta'->'eta'->>'es' from businesses where id = '${n}'`);
const resp = (n, k) => sql(`select coalesce(answers->>'${k}', '-') from fe_settings where business_id = '${n}'`);
const HOY = `(now() at time zone 'America/New_York')::date`;
// Lo que se toca se guarda y se repone al final: la base es la de todas las pruebas.
const guarda = () => sql(`select jsonb_agg(jsonb_build_object('b', business_id, 'a', answers, 'o', out_today_on, 's', stream_url, 'c', sched_checked_on)) from fe_settings where business_id in ('${NEG}', '${DES}', '${MET}')`);
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
(async () => {
  const P = panelAcciones();
  const ayuda = sql(`select help from fe_settings where business_id = '${NEG}'`), antes = guarda(), marca = sql(`select now()`);
  const bh = sql(`select jsonb_agg(to_jsonb(h)) from business_hours h where business_id = '${DES}' and module = ''`), dow = Number(sql(`select extract(dow from ${HOY})`));
  const b = await chromium.launch(); const err = [];
  try {
    const mira = (pg) => { pg.on('pageerror', (e) => err.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/net::ERR_TUNNEL_CONNECTION_FAILED/.test(m.text()) && !/\/teselas\//.test(m.location()?.url ?? '')) /* sin servidor de mapas en local */ err.push('console: ' + m.text()); }); };
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage(); mira(p);
    const d = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage(); mira(d);
    const texto = async (n) => { await p.goto(`${B}/n/${n}`); await p.waitForLoadState('networkidle'); return p.content(); };

    console.log('1 · Sin contestar, la página no contesta por el lugar');
    sql(`update fe_settings set answers = '{}', stream_url = null where business_id in ('${MET}', '${DES}', '${ORA}')`);
    for (const n of [MET, DES, ORA, FUN]) { const h = await texto(n); ok(!/Nadie te pide nada|se quedan con sus papás|para cualquiera|Hay ayuda hoy|12 pagos|nada se agrega después|se queda ahí|nadie pregunta tu estatus/i.test(h), `${n}: ninguna frase que el lugar no dijo`); }
    let h = await texto(DES); ok(/Pregúntales/.test(h) && !/No piden papeles/.test(h), 'despensa sin contestar: papeles «Pregúntales»');

    console.log('2 · La ayuda de hoy sale del horario');
    sql(`update business_hours set open = true, ranges = '[["00:00","00:00"]]' where business_id = '${DES}' and module = ''`); sql(`update fe_settings set out_today_on = null, derived_on = null where business_id = '${DES}'`); barrer();
    ok(await espera(() => /^Hoy todo el día$/.test(eta(DES))), `abre hoy: «${eta(DES)}»`);
    sql(`update business_hours set open = false where business_id = '${DES}' and module = '' and weekday = ${dow}`); sql(`update fe_settings set derived_on = null where business_id = '${DES}'`); barrer();
    ok(await espera(() => eta(DES) === 'Hoy no abre'), `hoy no abre: «${eta(DES)}»`);
    h = await texto(DES); ok(/Hoy no abre/.test(h) && /Próxima: mañana 12 AM/.test(h), 'la ficha dice «Hoy no abre» y cuándo es la próxima');
    await p.screenshot({ path: OUT + 'fe-resp-despensa-m.png', fullPage: true });

    // La ropa tiene su día aparte: no tapa el horario de la comida.
    sql(`update business_hours set open = true where business_id = '${DES}' and module = ''; insert into aid_times (business_id, city_id, what, dow, start_min, end_min) values ('${DES}', 'hzl', 'ropa', ${(dow + 1) % 7}, 600, 720)`);
    sql(`update fe_settings set derived_on = null where business_id = '${DES}'`); barrer(); ok(await espera(() => eta(DES) === 'Hoy todo el día'), `con un horario de ropa, la comida sigue: «${eta(DES)}»`);
    // El equipo la cierra unos días y la reabre: la tarjeta cambia en el momento, sin esperar a mañana.
    const hdr = { cookies: async () => ({ get: (n) => (P.jar[n] ? { value: P.jar[n] } : undefined), set() {}, delete() {} }), headers: async () => P.cabeceras };
    // Fuera de Next no hay página que refrescar: revalidatePath es lo único de mentira (la sesión, el permiso y la base son de verdad).
    const adm = cargarApp('apps/web/app/admin/acciones-negocios.ts', { 'next/cache': { revalidatePath() {} }, 'next/headers': hdr, 'apps/web/lib/db.ts': P.D, 'apps/web/lib/app-nativa-comun.ts': { leerRotulo: () => null } }); await P.sesion(sql(`select id from users where phone = '+15705550199'`));
    const cz = await adm.cierreTemporal(DES, 7, 'Prueba de cierre'); ok(cz.ok && eta(DES) === 'Hoy no abre', `cerrada por el equipo: «${eta(DES)}» ${JSON.stringify(cz)}`);
    ok((await adm.reabrir(DES, 'Prueba de cierre')).ok && eta(DES) === 'Hoy todo el día', `reabierta: «${eta(DES)}»`);

    console.log('3 · El panel: contestar, días de ayuda, «se acabó» en una iglesia con despensa');
    await entrar(p, '5705550422'); await p.goto(`${B}/panel/${NEG}/vendes/herramienta`); await p.getByText('MISA EN ESPAÑOL', { exact: true }).first().waitFor();
    sql(`update fe_settings set answers = answers - 'miembro', out_today_on = null, sched_checked_on = null, stream_url = null where business_id = '${NEG}'`); await p.reload(); await p.getByText('LO QUE LA GENTE PREGUNTA').first().waitFor();
    await clic(p.getByRole('button', { name: 'No hace falta', exact: true })); ok(await espera(() => resp(NEG, 'miembro') === 'no'), 'contestar «No hace falta» se guarda');
    ok(await ve(p.getByText(/No\. Puedes venir sin ser miembro\./)), 'el panel enseña la frase exacta que saldrá');
    await clic(p.getByRole('button', { name: 'No hace falta', exact: true })); ok(await espera(() => resp(NEG, 'miembro') === '-'), 'tocarla otra vez la deja sin contestar');
    await clic(p.getByRole('switch', { name: 'Se acabó por hoy' })); ok(await espera(() => sql(`select out_today_on = ${HOY} from fe_settings where business_id = '${NEG}'`) === 't'), 'una parroquia con despensa también dice «Se acabó por hoy»');
    await clic(p.getByRole('switch', { name: 'Se acabó por hoy' })); ok(await espera(() => sql(`select out_today_on is null from fe_settings where business_id = '${NEG}'`) === 't'), 'y se apaga');
    await clic(p.getByRole('button', { name: 'Siguen igual' })); ok(await espera(() => sql(`select sched_checked_on = ${HOY} from fe_settings where business_id = '${NEG}'`) === 't'), '«Siguen igual» pone la fecha de hoy');
    await p.screenshot({ path: OUT + 'fe-resp-panel-m.png', fullPage: true });
    await clic(p.getByRole('button', { name: 'Agregar día' })); await p.getByText('Día de ayuda', { exact: true }).first().waitFor(); await clic(p.getByRole('button', { name: 'Lun', exact: true })); await clic(p.getByRole('button', { name: 'Agregar', exact: true }).last());
    ok(await espera(() => sql(`select count(*) from aid_times where business_id = '${NEG}' and dow = 1 and start_min = 540 and end_min = 720 and removed_at is null`) === '1'), 'día de ayuda: lunes 9 AM a 12 PM');

    console.log('4 · Fecha especial y transmisión');
    await p.goto(`${B}/panel/${NEG}/vendes/herramienta`); await clic(p.getByRole('button', { name: 'Agregar fecha' })); await p.getByText('Fecha especial', { exact: true }).first().waitFor();
    await clic(p.getByRole('button', { name: /^Pascua · / })); await clic(p.getByRole('button', { name: 'Ese día no hay', exact: true }));
    await p.screenshot({ path: OUT + 'fe-resp-fecha-m.png', fullPage: true });
    await clic(p.getByRole('button', { name: 'Agregar', exact: true }).last());
    ok(await espera(() => sql(`select count(*) from worship_dates where business_id = '${NEG}' and mode = 'sin' and label->>'es' = 'Pascua' and removed_at is null and extract(dow from on_date) = 0`) === '1'), 'Pascua «ese día no hay» (cae domingo)');
    // Una ayuda que el lugar apagó no se publica, aunque conserve su horario.
    sql(`update fe_settings set help = array_remove(help, 'despensa') where business_id = '${NEG}'`); h = await texto(NEG); ok(!/Despensa: (lunes|sábado)/.test(h), 'despensa apagada: su horario no sale');
    sql(`update fe_settings set help = array_prepend('despensa', help) where business_id = '${NEG}'`); h = await texto(NEG); ok(/Despensa: lunes/.test(h), 'encendida: vuelve a salir');
    // Vacaciones puestas en Horario: tampoco hay misa esos días.
    const vac = sql(`insert into special_hours (business_id, kind, date_from, date_to, closed) values ('${NEG}', 'vacation', ${HOY}, ${HOY} + 20, true) returning id`).split('\n')[0];
    try { const s = (await P.accion('lib/fe').proximosServiciosFe(NEG)).servicios; ok(s.length > 0 && s[0].dias > 20, `en vacaciones no hay misa: la próxima, en ${s[0]?.dias} días`); } finally { sql(`delete from special_hours where id = ${vac}`); }
    // La próxima misa salta un día sin servicio: los próximos siete días sin misa → la próxima es de la otra semana.
    sql(`insert into worship_dates (business_id, city_id, on_date, mode, label, kind) select '${NEG}', 'hzl', ${HOY} + i, 'sin', '{"es":"Prueba de fechas","en":"Date test"}', 'misa' from generate_series(0, 7) i on conflict do nothing`);
    h = await texto(NEG); ok(/FECHAS ESPECIALES/.test(h) && /Ese día no hay/.test(h), 'la ficha dice las fechas especiales'); ok(/Horarios actualizados el/.test(h), 'y cuándo se actualizaron los horarios');
    const prox = await p.locator('[data-screen-label="Ficha · iglesia · lo segundo"]').first().innerText(); ok(!/Hoy|Mañana/.test(prox) && /· \d+(:\d+)? [AP]M/.test(prox), `la próxima misa salta los días sin servicio: ${prox.replace(/\n/g, ' ')}`);
    await p.screenshot({ path: OUT + 'fe-resp-iglesia-m.png', fullPage: true });
    await d.goto(`${B}/n/${NEG}`); await d.waitForLoadState('networkidle'); await d.screenshot({ path: OUT + 'fe-resp-iglesia-d.png', fullPage: true });
    const video = async (u) => { await p.goto(`${B}/panel/${NEG}/vendes/herramienta`); await clic(p.getByText('Transmisión en video', { exact: true })); const f = p.getByPlaceholder('youtube.com/@tuiglesia/live'); await f.waitFor(); await f.fill(u); };
    for (const u of ['https://ejemplo.com/video', 'https://www.facebook.com/donate/123', 'https://youtube.com/redirect?q=https://x.com', 'https://www.facebook.com/flx/warn/?u=https://x.com', 'https://www.tiktok.com/link/v2?target=//x.com', 'https://vimeo.com/1?next=https://x.com']) { await video(u); ok(await ve(p.getByText(/Ese enlace no sirve/)), `no acepta ${u}`); }
    await video('youtube.com/@santamaria/live'); await clic(p.getByRole('button', { name: 'Guardar', exact: true }).last());
    ok(await espera(() => sql(`select stream_url from fe_settings where business_id = '${NEG}'`) === 'https://youtube.com/@santamaria/live'), 'el enlace del video se guarda por https');
    await texto(NEG); ok(await ve(p.getByRole('button', { name: 'Ver la transmisión' })), 'la ficha enseña «Ver la transmisión»');

    console.log('5 · Computadora y Super Admin');
    await entrar(d, '5705550422'); await d.goto(`${B}/panel/${NEG}/vendes/herramienta`); await d.getByText('LO QUE LA GENTE PREGUNTA').first().waitFor(); await d.screenshot({ path: OUT + 'fe-resp-panel-d.png', fullPage: true });
    await entrar(d, '5705550199'); await d.goto(`${B}/admin/negocios/${NEG}?tab=vende`); ok(await ve(d.getByText(/¿Hay que ser miembro\? Sin contestar/)) && await ve(d.getByText(/Pascua · .*Ese día no hay/)), 'Super Admin 360: respuestas y fechas en solo lectura');
    ok(err.length === 0, 'sin errores en el navegador' + (err.length ? ': ' + err.join(' | ') : ''));
  } finally {
    await P.cerrarSesiones().catch(() => undefined); await P.db.end().catch(() => undefined);
    await b.close();
    sql(`update businesses set temp_closed_until = null, temp_closed_reason = null, temp_closed_by = null where id = '${DES}'; update aid_times set removed_at = now() where business_id = '${DES}' and created_at >= '${marca}'`);
    sql(`update worship_dates set removed_at = now() where business_id = '${NEG}' and created_at >= '${marca}'; update aid_times set removed_at = now() where business_id = '${NEG}' and created_at >= '${marca}';
      update fe_settings s set answers = x->'a', out_today_on = (x->>'o')::date, stream_url = x->>'s', sched_checked_on = (x->>'c')::date, derived_on = null from jsonb_array_elements('${antes}'::jsonb) x where s.business_id = x->>'b';
      update fe_settings set help = '${ayuda}' where business_id = '${NEG}';
      update fe_settings set answers = '{"visitas":"si"}' where business_id = '${ORA}';
      update business_hours h set open = (x->>'open')::boolean, ranges = x->'ranges' from jsonb_array_elements('${bh}'::jsonb) x where h.business_id = '${DES}' and h.module = '' and h.weekday = (x->>'weekday')::int;`);
  }
  console.log('OK fe-respuestas');
})().catch((e) => { console.error(e); process.exit(1); });
