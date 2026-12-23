// admin-crecimiento-fechas · ADM-32/33/34 (23 dic), en pantalla: una fecha que no existe se dice («Esa fecha no existe.») sin tumbar el Super Admin, la landing
// no publica un día pasado y enseña cómo quedará, y el formulario sigue como estaba al volver de la confirmación o tras un «no» del servidor. De paso,
// ADM-30 (Soporte en inglés) y ADM-36 (las comisiones con nombre).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, RUN = Date.now().toString(36);
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); return api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 300)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t) => espera(async () => (await texto(p)).includes(t));
// La caja del motivo y el botón de la confirmación son los últimos de la pantalla (lo escondido va antes).
const confirmar = async (p, cta) => { await p.locator('textarea').last().fill(`prueba fechas ${RUN}`); await p.getByText(cta, { exact: true }).last().click(); };
const sale = async (p, re) => espera(async () => re.test(await texto(p))); // lo que la pantalla arma con datos
const volver = (p) => p.getByRole('button', { name: 'Volver' }).last().click();

(async () => {
  const antes = sql(`select value::text from platform_config where key = 'landing_fecha'`);
  const b = await chromium.launch(); const err = [];
  const nueva = async (w, h, lang) => { const c = await b.newContext({ viewport: { width: w, height: h } }); if (lang) await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const ad = await nueva(1360, 900); await entrar(ad, '5705550199');
  try {
    // ADM-32/34 · Campaña: la fecha que no existe se dice y el formulario queda como estaba.
    await ad.goto(B + '/admin/crecimiento?t=camp&c=scr');
    const campo = (l) => ad.getByLabel(l, { exact: true });
    const CAMPOS = [['NOMBRE (LO VE SOLO EL EQUIPO)', `Fechas ${RUN}`], ['TÍTULO EN ESPAÑOL', 'Título de prueba'], ['TÍTULO EN INGLÉS', 'Test title'], ['TEXTO EN ESPAÑOL', 'Texto de prueba'], ['TEXTO EN INGLÉS', 'Test text']];
    await campo(CAMPOS[0][0]).waitFor();
    for (const [l, v] of CAMPOS) await campo(l).fill(v);
    await ad.getByText('Dueños de negocios', { exact: true }).last().click();
    const cuando = campo('CUÁNDO (AAAA-MM-DD HH:MM, HORA DE LA CIUDAD; VACÍO = AHORA)');
    const intacto = async (q) => { for (const [l, v] of CAMPOS) ok((await campo(l).inputValue()) === v, `ADM-34: ${l} sigue`); ok((await cuando.inputValue()) === q, 'ADM-34: la hora sigue'); };
    for (const mala of ['2026-02-30 10:00', '2026-13-45 99:00']) {
      await cuando.fill(mala);
      await ad.getByText('Programar la campaña', { exact: true }).click();
      ok(await contiene(ad, 'A QUIÉN') && await contiene(ad, `${mala} (hora de la ciudad)`) && await sale(ad, /Título de prueba · Texto de prueba/), 'ADM-34: la confirmación dice a quién, cuándo y qué');
      await confirmar(ad, 'Programar');
      ok(await contiene(ad, 'Esa fecha no existe.'), `ADM-32: ${mala} no existe (sin tumbar la página)`);
      await volver(ad);
      await cuando.waitFor();
      await intacto(mala);
    }
    ok(sql(`select count(*) from campaigns where name = 'Fechas ${RUN}'`) === '0', 'ADM-32: no se creó nada');

    // ADM-32 · Destacar un evento con un día que no existe.
    const ev = sql(`select e.city_id || '|' || (e.title->>'es') from events e where e.status = 'live' and exists (select 1 from event_dates d where d.event_id = e.id and d.listable and d.ends_at > now()) and not exists (select 1 from featured f where f.event_id = e.id and f.retired_at is null and f.to_at > now()) order by e.id limit 1`);
    ok(!!ev, 'hay un evento publicado sin fijar');
    const [ciudad, titulo] = ev.split('|');
    await ad.goto(B + `/admin/crecimiento?t=feat&c=${ciudad}`);
    const desde = campo('DESDE (AAAA-MM-DD, HORA DE LA CIUDAD; HOY = AHORA)');
    await desde.fill('2026-12-32');
    await ad.getByPlaceholder('Nombre del evento').fill(titulo.slice(0, 14));
    await ad.getByText(titulo, { exact: true }).last().waitFor();
    await ad.getByText(titulo, { exact: true }).last().locator('xpath=ancestor::div[.//div[@role="button"]][1]').getByText('Fijar', { exact: true }).click();
    await confirmar(ad, 'Fijar');
    ok(await contiene(ad, 'Esa fecha no existe.'), 'ADM-32: fijar un evento desde 2026-12-32');
    await volver(ad);
    ok((await desde.inputValue()) === '2026-12-32' && (await ad.getByPlaceholder('Nombre del evento').inputValue()) === titulo.slice(0, 14), 'ADM-34: las fechas y la búsqueda siguen');

    // ADM-33 · La landing: ni un día que no existe ni uno pasado, y antes de publicar se ve cómo quedará.
    sql(`update platform_config set value = '{"visible": false, "fecha": null}' where key = 'landing_fecha'`);
    await ad.goto(B + '/admin/crecimiento?t=lista');
    const fecha = campo('FECHA (AAAA-MM-DD)');
    for (const [mala, dice] of [['2027-02-30', 'Esa fecha no existe.'], ['2020-01-01', 'Esa fecha ya pasó']]) {
      await fecha.fill(mala);
      await ad.getByText('Mostrar la fecha', { exact: true }).click();
      await confirmar(ad, 'Guardar');
      ok(await contiene(ad, dice), `ADM-33: ${mala} se rechaza`);
      await volver(ad);
      ok((await fecha.inputValue()) === mala, 'ADM-34: la fecha escrita sigue');
    }
    await fecha.fill('2027-03-01');
    await ad.getByText('Mostrar la fecha', { exact: true }).click();
    ok(await sale(ad, /ABRE EL 1 DE MARZO DE 2027/) && await sale(ad, /OPENS ON MARCH 1, 2027/), 'ADM-33: la hoja enseña cómo quedará');
    await ad.screenshot({ path: OUT + 'acf-adm33-d.png', fullPage: true });
    await volver(ad);
    ok(sql(`select value->>'visible' from platform_config where key = 'landing_fecha'`) === 'false', 'ADM-33: nada quedó publicado');

    // ADM-36 · Las comisiones con su nombre.
    await ad.goto(B + '/admin/planes?tab=fees');
    ok(await contiene(ad, 'Evento privado') && await contiene(ad, 'Inscripciones') && await contiene(ad, 'Mesas de noche'), 'ADM-36: sin claves internas');

    // ADM-30 · Soporte en inglés.
    const en = await nueva(1360, 900, 'en'); await entrar(en, '5705550199');
    await en.goto(B + '/admin/soporte');
    ok(await contiene(en, 'Deadline: team hours (') && !/lunes a|todos los días/.test(await texto(en)), 'ADM-30: el horario en inglés');

    ok(err.length === 0, 'sin errores en el navegador' + (err.length ? ': ' + err.join(' | ') : ''));
  } finally {
    if (antes) sql(`update platform_config set value = '${antes.replace(/'/g, "''")}' where key = 'landing_fecha'`);
    await b.close();
  }
  console.log('OK admin-crecimiento-fechas');
})().catch((e) => { console.error(e); process.exit(1); });
