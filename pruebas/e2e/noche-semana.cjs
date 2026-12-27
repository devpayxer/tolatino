// Vida Nocturna · la semana (1101 night_program) y S9: un día especial cerrado o con horas propias manda en «Esta noche» (ficha, panel y tarjeta),
// quién toca cada noche (fijo contra fecha), el evento enlazado solo si es del local, «Repetir la semana» sin pisar, «Después de» a la hora que
// elija el local (inválidos rechazados por el servidor) y un miembro sin permiso rechazado. Al terminar deja la semilla como estaba.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const { abiertoTodoElDia } = require('../lib/negocio-nuevo.cjs');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const OUT = ENT.S + '/cap/', B = ENT.B, NEG = 'la-terraza-night', TAG = 'nsem' + Date.now().toString(36);
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { await l.first().waitFor({ state: 'attached' }); (await vis(l)).click(); };
const espera = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const barrer = () => execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`).toString();
const eta = () => sql(`select coalesce(category_attrs->'tarjeta'->'eta'->>'es', '') from businesses where id = '${NEG}'`);
const hoy = () => sql(`select ((now() at time zone ci.timezone) - interval '6 hours')::date from businesses b join cities ci on ci.id = b.city_id where b.id = '${NEG}'`);
const mas = (f, n) => sql(`select ('${f}'::date + ${n})::text`);
const vivos = (f) => sql(`select coalesce(string_agg(coalesce(night::text, 'dow' || dow) || '=' || (artist->>'es'), ',' order by night nulls first), '') from night_program where business_id = '${NEG}' and removed_at is null${f ? ' and ' + f : ''}`);

(async () => {
  const antes = JSON.parse(sql(`select row_to_json(s)::text from (select cover_cents, after_min, after_cents, cover_by_dow from noche_settings where business_id = '${NEG}') s`));
  const volverHorario = abiertoTodoElDia(NEG);
  const eventos = [], especiales = [];
  let miembro = null;
  const P = panelAcciones();
  const limpiar = () => {
    sql(`delete from night_program where business_id = '${NEG}'`);
    for (const id of especiales) sql(`update special_hours set status = 'removed', removed_at = now() where id = ${id}`);
    for (const id of eventos) sql(`update events set hidden_at = now(), hidden_reason = 'prueba ${TAG}' where id = ${id}`);
    if (miembro) sql(`update business_members set status = 'removed', removed_reason = 'left', removed_at = now() where id = '${miembro}'`);
    volverHorario();
    sql(`update noche_settings set cover_cents = ${antes.cover_cents}, after_min = ${antes.after_min ?? 'null'}, after_cents = ${antes.after_cents ?? 'null'}, cover_by_dow = '${JSON.stringify(antes.cover_by_dow)}'::jsonb, derived_night = null where business_id = '${NEG}'`);
    barrer();
  };
  let b = null;
  try {
    sql(`delete from night_program where business_id = '${NEG}'`);
    sql(`update noche_settings set cover_cents = 1000, after_min = null, after_cents = null, cover_by_dow = '{}', derived_night = null where business_id = '${NEG}'`);
    barrer();
    const dueno = sql(`select id from users where phone = '+15705550366'`);
    const H0 = hoy(), D1 = mas(H0, 1), D2 = mas(H0, 2);
    const noche = P.accion('app/panel/acciones-noche'), lib = P.accion('lib/noche'), txt = P.accion('lib/noche-comun');
    const titulo = (f) => { const t = txt.nocheCorta(f, true); return t.charAt(0).toUpperCase() + t.slice(1); };
    await P.sesion(dueno);

    // ── S9 · Un día especial cerrado: «Esta noche» ya no dice que abre; el cambio rehace la tarjeta sin esperar a las 6 AM. ──
    ok(/^Hoy: cover \$10/.test(eta()), `antes: ${eta()}`);
    const especial = (cerrado, rangos) => sql(`insert into special_hours (business_id, kind, date_from, date_to, closed, ranges, label) values ('${NEG}', 'scheduled', '${H0}', '${H0}', ${cerrado}, '${rangos}'::jsonb, '{"es":"${TAG}","en":"${TAG}"}') returning id`).split('\n')[0];
    especiales.push(especial(true, '[]'));
    let h = await lib.herramientaNoche(NEG);
    ok(!h.abreHoy && h.noches[0].abre === false && h.prox.cuando === 'manana' && h.rangosHoy.length === 0, 'día especial cerrado: hoy no abre; la próxima es mañana');
    barrer(); ok(/^Mañana: cover \$10/.test(eta()), `la tarjeta lo dice tras el barrido: ${eta()}`);

    b = await chromium.launch(); const err = [];
    const m = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage(); m.on('pageerror', (e) => err.push(e.message));
    await entrar(m, '5705550366');
    await m.goto(`${B}/n/${NEG}`); await m.getByText('HOY NO ABRE').first().waitFor({ state: 'attached' });
    ok(!!(await vis(m.getByText(/MAÑANA · COVER/))), 'la ficha enseña el cover de mañana, no el de hoy');
    await m.goto(`${B}/panel/${NEG}/vendes/herramienta`);
    ok(!!(await m.getByText(/^Cover del /).first().waitFor({ timeout: 8000 }).then(() => true).catch(() => false)), 'el panel habla de la próxima noche que abre');

    // Horas propias: el cierre sale de ellas.
    sql(`update special_hours set status = 'removed', removed_at = now() where id = ${especiales[0]}`);
    especiales.push(especial(false, '[["20:00","23:00"]]'));
    h = await lib.herramientaNoche(NEG);
    ok(h.abreHoy && h.prox.cuando === 'hoy' && h.prox.cierra === 660 && h.rangosHoy[0][1] === '23:00', 'horas propias: abre y cierra a las 11 PM');
    sql(`update special_hours set status = 'removed', removed_at = now() where id = ${especiales[1]}`);

    // ── «Después de»: la hora y el monto los elige el local; el servidor valida. ──
    await m.goto(`${B}/panel/${NEG}/vendes/herramienta`); await m.getByText('DESPUÉS DE CIERTA HORA').waitFor();
    await clic(m.getByRole('button', { name: '10:30 PM', exact: true }));
    ok(await espera(() => sql(`select after_min || '|' || after_cents from noche_settings where business_id = '${NEG}'`) === '630|1500'), '10:30 PM con $15 (cover + $5)');
    ok(!!(await m.getByText('Cover después de las 10:30 PM').first().waitFor({ timeout: 8000 }).then(() => true).catch(() => false)), 'el monto se elige con su paso');
    for (const [after, que] of [[{ min: 555, cents: 2000 }, 'hora que no es de media en media'], [{ min: 510, cents: 2000 }, 'antes de las 9 PM'], [{ min: 870, cents: 2000 }, 'después de las 2 AM'],
      [{ min: 600, cents: 1000 }, 'igual que el cover'], [{ min: 600, cents: 15500 }, 'más de $150'], [{ min: 600, cents: 1700 }, 'no va de $5 en $5']]) {
      ok((await noche.nocheGuardar(NEG, { after })).ok === false, `«después de» rechazado: ${que}`);
    }
    ok(sql(`select after_min || '|' || after_cents from noche_settings where business_id = '${NEG}'`) === '630|1500', 'lo rechazado no cambió nada');
    ok((await noche.nocheGuardar(NEG, { after: { min: 840, cents: 15000 } })).ok, '2 AM con $150 vale');

    // ── La semana: anunciar desde el panel; fijo contra fecha. ──
    await m.reload(); await m.getByText('LA SEMANA · QUIÉN TOCA').waitFor();
    await clic(m.getByText(titulo(H0), { exact: true }));
    await m.getByLabel('QUIÉN TOCA ESA NOCHE', { exact: true }).fill('DJ Fijo');
    await m.getByLabel('EN INGLÉS · OPCIONAL', { exact: true }).fill('DJ Weekly');
    await clic(m.getByRole('button', { name: /^Se repite cada / }));
    await clic(m.getByRole('button', { name: 'Guardar la noche', exact: true }));
    ok(await espera(() => /^dow\d=DJ Fijo$/.test(vivos())), `se repite cada semana: ${vivos()}`);
    ok(sql(`select count(*) from audit_entries where target_id = '${NEG}' and action = 'noche.programa'`) !== '0', 'auditoría «noche.programa»');
    ok((await noche.nocheProgramar(NEG, { fecha: H0, fijo: false, es: 'Invitado Especial' })).ok, 'un programa solo de esa fecha');
    ok((await lib.programaSemana(NEG, H0)).get(H0).artista.es === 'Invitado Especial', 'el de la fecha gana al fijo');
    const idFecha = sql(`select id from night_program where business_id = '${NEG}' and night = '${H0}' and removed_at is null`);
    ok((await noche.nocheProgramaQuitar(NEG, idFecha)).ok && (await lib.programaSemana(NEG, H0)).get(H0).artista.es === 'DJ Fijo', 'al quitar el de la fecha vuelve el fijo');
    ok(sql(`select removed_at is not null from night_program where id = ${idFecha}`) === 't', 'nada se borra: queda marcado');
    ok((await noche.nocheProgramar(NEG, { fecha: H0, fijo: false, es: 'X' })).ok === false, 'un nombre de 1 letra se rechaza');

    // ── El evento: solo uno del local, en vivo y de esa noche. ──
    const otro = sql(`select id from businesses where id <> '${NEG}' and city_id = 'hzl' and status = 'active' order by id limit 1`);
    const evento = (neg, nombre) => {
      const id = sql(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, created_by, min_age)
        values ('', 'hzl', '${neg}', 'noche', '{"es":"${nombre} ${TAG}","en":"${nombre} EN ${TAG}"}', '${D1}', 1320, 1560, 'free', 'live', now(), now(), '${dueno}', '${dueno}', 0) returning id`).split('\n')[0];
      sql(`select evt_sincronizar_fechas(${id})`); eventos.push(id); return id;
    };
    const mio = evento(NEG, 'Fiesta mía'), ajeno = evento(otro, 'Fiesta ajena');
    const r = await noche.nocheProgramar(NEG, { fecha: D1, fijo: false, es: 'Orquesta Invitada', evento: ajeno });
    ok(r.ok === false && /no es tuyo/.test(r.mensaje.es), 'evento de otro negocio: rechazado');
    ok((await noche.nocheProgramar(NEG, { fecha: D2, fijo: false, es: 'Orquesta Invitada', evento: mio })).ok === false, 'evento que no es esa noche: rechazado');
    ok((await noche.nocheProgramar(NEG, { fecha: D1, fijo: false, es: 'Orquesta Invitada', en: 'Guest Orchestra', notaEs: 'Salsa en vivo', evento: mio })).ok, 'evento propio de esa noche: enlazado');
    ok(/^\/eventos\//.test((await lib.programaSemana(NEG, H0)).get(D1).href ?? ''), 'con su enlace');

    // ── Repetir la semana: copia lo de las fechas sin pisar lo que ya haya. ──
    ok((await noche.nocheProgramar(NEG, { fecha: D2, fijo: false, es: 'Banda del Martes' })).ok, 'otra fecha anunciada');
    sql(`insert into night_program (business_id, city_id, night, artist) values ('${NEG}', 'hzl', '${mas(D2, 7)}', '{"es":"Ya estaba","en":""}')`);
    await m.reload(); await m.getByText('LA SEMANA · QUIÉN TOCA').waitFor();
    await clic(m.getByRole('button', { name: 'Repetir la semana', exact: true }));
    ok(await espera(() => vivos(`night = '${mas(D1, 7)}'`) === `${mas(D1, 7)}=Orquesta Invitada`), 'se copió a la semana siguiente');
    ok(vivos(`night = '${mas(D2, 7)}'`) === `${mas(D2, 7)}=Ya estaba`, 'no pisó lo que ya había');
    ok(sql(`select event_id is null from night_program where business_id = '${NEG}' and night = '${mas(D1, 7)}' and removed_at is null`) === 't', 'el evento no se copia a una noche en la que no es');
    ok((await noche.nocheRepetirSemana(NEG)).copiadas === 0, 'repetir otra vez no duplica');

    // ── La ficha: «Esta semana» con cover, quién toca y boletos; y el panel. Teléfono y escritorio. ──
    for (const [w, alto, s] of [[390, 844, 'm'], [1360, 900, 'd']]) {
      const p = s === 'm' ? m : await (await b.newContext({ viewport: { width: w, height: alto } })).newPage();
      if (s === 'd') { p.on('pageerror', (e) => err.push(e.message)); await entrar(p, '5705550366'); }
      await p.goto(`${B}/n/${NEG}`); await p.waitForLoadState('networkidle');
      await (await vis(p.getByRole('tab', { name: 'Esta noche' }).or(p.getByRole('button', { name: 'Esta noche', exact: true })))).click();
      await p.getByText('ESTA SEMANA', { exact: true }).first().waitFor({ state: 'attached' });
      ok(!!(await vis(p.locator(`[data-noche="${H0}"]`).getByText('DJ Fijo'))), `${w}: hoy, el fijo`);
      const fila = await vis(p.locator(`[data-noche="${D1}"]`));
      ok(/Orquesta Invitada/.test(await fila.innerText()) && /COVER \$10/.test(await fila.innerText()) && /Ver evento/.test(await fila.innerText()), `${w}: mañana, cover, quién toca y el evento`);
      await p.screenshot({ path: OUT + `noche-semana-ficha-${s}.png`, fullPage: true });
      await p.goto(`${B}/panel/${NEG}/vendes/herramienta`); await p.getByText('LA SEMANA · QUIÉN TOCA').waitFor();
      await clic(p.getByText(titulo(D1), { exact: true }));
      await p.getByLabel('QUIÉN TOCA ESA NOCHE', { exact: true }).waitFor();
      await p.screenshot({ path: OUT + `noche-semana-panel-${s}.png`, fullPage: true });
    }

    // ── Super Admin 360: la semana anunciada, en solo lectura (la tercera punta). ──
    const ad = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage(); ad.on('pageerror', (e) => err.push(e.message));
    await entrar(ad, '5705550199');
    await ad.goto(`${B}/admin/negocios/${NEG}?tab=vende`); await ad.getByText('ESTA NOCHE · SOLO LECTURA').waitFor();
    for (const [f, quien] of [[H0, 'DJ Fijo'], [D1, 'Orquesta Invitada'], [D2, 'Banda del Martes']]) ok(!!(await vis(ad.getByText(`${txt.nocheCorta(f, true)} · ${quien}`, { exact: true }))), `el 360 ve ${quien}`);
    await ad.screenshot({ path: OUT + 'noche-semana-admin-d.png', fullPage: true });

    // ── Un miembro sin acceso a «Lo que vendes» no anuncia, no quita y no repite. ──
    // ── Fijo contra lo ya copiado: poner un fijo quita lo fechado de ese día, también la copia de la otra semana; y repetir no tapa un fijo. ──
    sql(`update night_program set removed_at = now() where business_id = '${NEG}' and removed_at is null`);
    ok((await noche.nocheProgramar(NEG, { fecha: D1, fijo: false, es: 'DJ A' })).ok && (await noche.nocheRepetirSemana(NEG)).copiadas === 1, 'una fecha copiada a la otra semana');
    ok((await noche.nocheProgramar(NEG, { fecha: D1, fijo: true, es: 'DJ B' })).ok && vivos(`night is not null`) === '', 'el fijo quita también la copia de la semana que viene');
    ok((await noche.nocheProgramar(NEG, { fecha: D1, fijo: false, es: 'Halloween' })).ok && (await noche.nocheRepetirSemana(NEG)).copiadas === 0, 'repetir no pone lo de una sola noche encima del fijo');
    const uid = await P.persona('Puerta ' + TAG);
    miembro = await P.equipoCon(NEG, uid, ['ord']);
    await P.sesion(uid);
    const vivo = vivos(), alguno = sql(`select id from night_program where business_id = '${NEG}' and removed_at is null limit 1`);
    ok((await noche.nocheProgramar(NEG, { fecha: D1, fijo: false, es: 'Sin permiso' })).ok === false, 'sin permiso: no anuncia');
    ok((await noche.nocheProgramaQuitar(NEG, alguno)).ok === false, 'sin permiso: no quita');
    ok((await noche.nocheRepetirSemana(NEG)).ok === false, 'sin permiso: no repite');
    ok(vivos() === vivo, 'nada cambió');
    ok(err.length === 0, 'sin errores en el navegador' + (err.length ? ': ' + err.join(' | ') : ''));
    console.log('OK noche-semana');
  } finally {
    await P.cerrarSesiones().catch(() => undefined);
    if (b) await b.close();
    limpiar();
    await P.db.end().catch(() => undefined);
  }
})().catch((e) => { console.error(e); process.exit(1); });
