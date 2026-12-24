// 23 dic (Niños y Deporte) · La puerta de inscripción: lo que un lugar no puede recibir por la app lo decide el servidor en CADA paso, no solo la ficha.
// Una página abierta cuando se podía y enviada cuando ya no, la lista de espera, el cupo que se ofrece, confirmar y aceptar otro grupo; la edad o el grado
// del niño contra lo que el lugar atiende; y el cuidado de niños en una casa, que nunca publica su calle. Regla: apps/web/lib/puerta-insc-comun.ts.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const { detalleOPagina } = require('../lib/detalle.cjs');
const OUT = ENT.S + '/cap/', B = ENT.B, NIN = 'guarderia-mis-angelitos', CASA = 'cuidado-dona-carmen', LIGA = 'softbol-dominicano', CLI = '5705550122';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let mal = 0; const ok = (c, m) => { if (!c) mal++; console.log(c ? '  ✓' : '  ✗ ASSERT', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { await l.first().waitFor({ state: 'attached', timeout: 15000 }); const t = Date.now(); let x; while (!(x = await vis(l)) && Date.now() - t < 8000) await new Promise((r) => setTimeout(r, 150)); if (!x) throw new Error('no visible: ' + l); await x.click(); };
const espera = async (f, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const dice = (p, re) => espera(async () => !!(await vis(p.getByText(re))));
const cuantas = () => sql(`select (select count(*) from operations where kind = 'enrollment') || '/' || (select count(*) from op_private) || '/' || (select count(*) from payments)`);
const st = (n) => sql(`select status from operations where number = '${n}'`);
const uno = (q) => sql(q + ' limit 1');
const fechaLic = (d) => sql(`update licenses set status = 'valid', checked_at = clock_timestamp(), expires_on = ${d} where business_id = '${NIN}' and kind = 'pa_dhs_childcare'`);
const lic = (v) => sql(`update licenses set status = '${v}' where business_id = '${NIN}' and kind = 'pa_dhs_childcare'`);

// Llena la solicitud hasta «Enviar solicitud» sin enviarla.
async function llenar(p, neg, svc, o) {
  await p.goto(`${B}/n/${neg}/inscribirme?svc=${svc}${o.q ?? ''}`);
  if (o.nino) {
    await p.getByLabel('Nombre de pila').first().waitFor(); await (await vis(p.getByLabel('Nombre de pila'))).fill('Mateo');
    if (o.nino.edad != null) await (await vis(p.getByLabel('Edad', { exact: true }))).selectOption(String(o.nino.edad)); else await (await vis(p.getByLabel('Grado', { exact: true }))).selectOption(o.nino.grado);
    await clic(p.getByRole('checkbox', { name: /Soy su mamá/ }));
  }
  await clic(p.getByRole('button', { name: 'Continuar' }));
  if (o.hasta === 1) return;
  if (o.elige) await clic(p.locator('button[role="radio"]').filter({ hasText: o.elige }));
  await clic(p.getByRole('button', { name: 'Continuar' })); await p.getByText('BUENO SABER').first().waitFor();
}
const enviar = (p) => clic(p.getByRole('button', { name: 'Enviar solicitud' }));
const salio = async (p) => { await p.waitForURL(/\/insc\/I-\d+/, { timeout: 15000 }); return p.url().match(/I-\d+/)[0]; };
const noSale = async (p, antes, re, m) => { const d = await dice(p, re); ok(d && !/\/insc\//.test(p.url()), `${m}: lo dice`); ok(cuantas() === antes, `${m}: no queda inscripción, dato del niño ni pago`); };

(async () => {
  const SEM = uno(`select id from items where business_id = '${NIN}' and svc_kind = 'semana' and removed_at is null order by id`);
  const JUG = uno(`select id from items where business_id = '${LIGA}' and svc_kind = 'curso' and removed_at is null order by id`);
  // La liga de la semilla no tiene dueño ni cuenta de cobros: se le ponen para esta prueba y al final se quitan.
  const M = sql(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) select '${LIGA}', id, 'owner', 'Dueño de prueba', 'active', '{all}' from users where phone = '+15705550388' and not exists (select 1 from business_members where business_id = '${LIGA}' and kind = 'owner' and status = 'active') returning id`);
  const SA = sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated) values ('${LIGA}', 'acct_sim_${LIGA}', 'enabled', true, true, '[]'::jsonb, '7788', true) on conflict (business_id) do nothing returning business_id`);
  // Lo que había, para dejarlo igual.
  const vuelta = [
    sql(`select 'update licenses set status = ''valid'', checked_at = clock_timestamp(), expires_on = ' || coalesce(quote_literal(expires_on), 'null') || ' where id = ' || id || ';' from licenses where business_id = '${NIN}' and kind = 'pa_dhs_childcare'`),
    `update licenses set status = '${sql(`select status from licenses where business_id = '${NIN}' and kind = 'pa_dhs_childcare'`)}' where business_id = '${NIN}' and kind = 'pa_dhs_childcare';`,
    ...sql(`select 'update care_openings set openings = ' || openings || ' where id = ' || id || ';' from care_openings where business_id = '${NIN}'`).split('\n'),
    ...sql(`select 'update class_groups set seats_booked = ' || seats_booked || ', starts_on = ''' || starts_on || ''' where id = ' || id || ';' from class_groups where business_id in ('${NIN}', '${LIGA}')`).split('\n'),
    sql(`select 'update insc_settings set league_until = ' || coalesce(quote_literal(league_until), 'null') || ' where business_id = ''${LIGA}'';' from insc_settings where business_id = '${LIGA}'`)];
  const limpia = () => sql(`update operations set status = 'cancelled', cancelled_by = 'system' where kind = 'enrollment' and business_id in ('${NIN}', '${LIGA}') and status in ('pending', 'change_proposed', 'confirmed');
    update waitlist_entries set status = 'left' where business_id in ('${NIN}', '${LIGA}') and status in ('waiting', 'offered'); update class_groups set seats_booked = 0 where business_id in ('${NIN}', '${LIGA}')`);
  limpia(); lic('valid'); fechaLic('current_date + 60');
  sql(`update care_openings set openings = 3 where business_id = '${NIN}' and removed_at is null; update class_groups set starts_on = current_date + 9 where business_id in ('${NIN}', '${LIGA}') and starts_on < current_date + 9;
    update insc_settings set league_until = current_date + 5 where business_id = '${LIGA}'; update users set first_name = coalesce(nullif(first_name, ''), 'Prueba') where phone in ('+1${CLI}', '+15705550388')`);
  require('../lib/negocio-nuevo.cjs').tarjeta(CLI);
  const b = await chromium.launch(), err = [];
  const ctx = async (tel, w = 390) => { const p = await (await b.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: 2 })).newPage(); p.on('pageerror', (e) => err.push(e.message)); if (tel) await entrar(p, tel); return p; };
  const cli = await ctx(CLI), nin = await ctx('5705550388'), nadie = await ctx(null, 1280);
  const LIC = /no tiene una licencia del estado vigente/, NEGL = /Tu licencia del DHS no está vigente en To’Latino/;
  try {
    // 1 · La página se abrió con la licencia vigente y se envía cuando ya no.
    await llenar(cli, NIN, SEM, { nino: { edad: 2 } }); let antes = cuantas(); lic('expired'); await enviar(cli);
    await noSale(cli, antes, LIC, 'guardería sin licencia vigente · enviar'); await cli.screenshot({ path: OUT + 'np-licencia-m.png', fullPage: true });
    // 1b · Verificada, pero con su fecha ya pasada: tampoco (nadie tiene que cambiarle el estado).
    lic('valid'); await llenar(cli, NIN, SEM, { nino: { edad: 2 } }); antes = cuantas(); fechaLic('current_date - 2'); await enviar(cli); await noSale(cli, antes, LIC, 'licencia con la fecha pasada · enviar'); fechaLic('current_date + 60'); lic('expired');
    // 1c · En computadora el porqué queda a la vista (salía debajo del borde).
    { lic('valid'); const pc = await ctx(CLI, 1280); await pc.goto(`${B}/n/${NIN}/inscribirme?svc=${SEM}`); await (await vis(pc.getByLabel('Nombre de pila'))).fill('Mateo'); await (await vis(pc.getByLabel('Edad', { exact: true }))).selectOption('2'); await clic(pc.getByRole('checkbox', { name: /Soy su mamá/ }));
      const e = pc.locator('[data-insc-error]:visible'); lic('expired'); await enviar(pc); await e.first().waitFor(); const cabe = () => e.first().evaluate((x) => { const r = x.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
      ok(await espera(cabe) && LIC.test(await e.first().innerText()), 'computadora: el porqué del rechazo queda dentro de la pantalla'); await pc.screenshot({ path: OUT + 'np-licencia-d.png' });
      await pc.goto(`${B}/n/${NIN}?tab=svc`); await pc.getByText('Guardería · tiempo completo', { exact: true }).first().waitFor(); ok(!(await vis(pc.getByRole('button', { name: 'Pedir cupo', exact: true }))), 'la ficha no ofrece «Pedir cupo» en cada renglón'); await pc.close(); }
    // 2 · Entrar directo a la dirección de la solicitud lleva a la ficha, que dice por qué.
    await cli.goto(`${B}/n/${NIN}/inscribirme?svc=${SEM}`); ok(/\/n\/guarderia-mis-angelitos\?tab=svc/.test(cli.url()), 'la solicitud de un servicio cerrado vuelve a la ficha');
    await cli.goto(`${B}/n/${NIN}?tab=svc`); await clic(cli.getByText('Guardería · tiempo completo', { exact: true })); ok(await dice(cli, LIC), 'la ficha dice por qué no se pide por la app');
    ok(!(await vis(cli.getByRole('dialog').getByRole('button', { name: 'Inscribirme' }))), 'la ficha no ofrece «Inscribirme»'); await cli.screenshot({ path: OUT + 'np-ficha-m.png' });
    // 3 · Una pedida a tiempo no se confirma sin licencia; con ella otra vez, sí.
    lic('valid'); await llenar(cli, NIN, SEM, { nino: { edad: 2 } }); await enviar(cli); const I1 = await salio(cli); ok(st(I1) === 'pending', `con licencia vigente entra (${I1})`);
    lic('expired'); await nin.goto(`${B}/panel/${NIN}/hoy?det=insc:${I1}`); { const bt = detalleOPagina(nin).getByRole('button', { name: 'Confirmar', exact: true }).first(); await bt.waitFor(); ok(await bt.isDisabled() && /Tu licencia del DHS no está vigente en To’Latino/.test(await nin.locator('body').innerText()) && /Tus licencias/.test(await nin.locator('body').innerText()), 'vencida: el lugar lee qué hacer y dónde, y «Confirmar» sale apagado'); }
    process.env.DATABASE_URL = ENT.DBURL; process.env.AUTH_SECRET = process.env.AUTH_SECRET || ENT.AUTH_SECRET || 'solo-pruebas-solo-pruebas-solo-pruebas';
    { const I = require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/inscripciones.ts', {}), r = await I.responderInsc(NIN, I1, 'confirmar', sql(`select user_id from business_members where business_id = '${NIN}' and kind = 'owner' limit 1`).split('\n')[0]).catch((e) => ({ ok: false, msg: { es: String(e) } })); ok(!r.ok && /Tu licencia del DHS/.test(r.msg.es), `y el servidor tampoco la confirma (${r.msg?.es})`); }
    ok(await dice(nin, NEGL), 'el panel dice por qué no puede confirmar'); ok(st(I1) === 'pending', 'sin licencia vigente no se confirma'); await nin.screenshot({ path: OUT + 'np-panel-m.png' });
    lic('valid'); await nin.goto(`${B}/panel/${NIN}/hoy?det=insc:${I1}`); if (st(I1) === 'pending') await clic(detalleOPagina(nin).getByRole('button', { name: 'Confirmar', exact: true })); ok(await espera(() => st(I1) === 'confirmed'), 'al día otra vez, se confirma');
    // 4 · Aceptar otro grupo tampoco (pedida con grupo, propuesta cuando la licencia estaba vigente).
    limpia(); const [G1, G2] = sql(`select id from class_groups where item_id = ${SEM} and status = 'open' order by id`).split('\n');
    await llenar(cli, NIN, SEM, { nino: { edad: 2 } }); await enviar(cli); const I2 = await salio(cli);
    sql(`update operations set status = 'change_proposed', details = details || jsonb_build_object('group_id', null, 'alt_group_id', '${G2}'), respond_by = now() + interval '40 hours' where number = '${I2}';
      insert into change_proposals (operation_id, kind, proposed, side, respond_by) select o.id, 'date', jsonb_build_object('group_id', g.id::text, 'label', g.label, 'starts_on', g.starts_on, 'ends_on', g.ends_on, 'start_min', g.start_min, 'dows', g.dows, 'from', '${G1}'), 'business', now() + interval '40 hours' from operations o, class_groups g where o.number = '${I2}' and g.id = ${G2};
      update class_groups set seats_booked = seats_booked + 1 where id = ${G2}`);
    await cli.goto(`${B}/insc/${I2}`); const acepta = cli.getByRole('button', { name: /Aceptar/ });
    if (await espera(async () => !!(await vis(acepta)), 6000)) { lic('expired'); await clic(acepta); ok(await dice(cli, LIC), 'aceptar otro grupo sin licencia vigente: lo dice'); ok(st(I2) === 'change_proposed', 'aceptar otro grupo sin licencia vigente: no se confirma'); } else ok(false, 'la propuesta de otro grupo se ve');
    // 5 · Lista de espera y ofrecer el cupo.
    limpia(); lic('valid'); sql(`update care_openings set openings = 0 where business_id = '${NIN}'`);
    await llenar(cli, NIN, SEM, { nino: { edad: 2 }, hasta: 1 }); const anota = cli.getByRole('button', { name: 'Anotarme en la lista de espera' }); await anota.first().waitFor();
    lic('expired'); await clic(anota); ok(await dice(cli, LIC), 'anotarse en la espera sin licencia vigente: lo dice'); const W = () => sql(`select coalesce(string_agg(status, ','), '') from waitlist_entries where business_id = '${NIN}' and status in ('waiting', 'offered')`);
    ok(W() === '', 'anotarse en la espera sin licencia vigente: no queda anotado');
    lic('valid'); if (W() === '') { await cli.reload(); await llenar(cli, NIN, SEM, { nino: { edad: 2 }, hasta: 1 }); await clic(anota); } ok(await espera(() => W() === 'waiting'), 'con licencia vigente queda en la espera');
    sql(`update care_openings set openings = 1 where business_id = '${NIN}'`); await nin.goto(`${B}/panel/${NIN}/vendes/inscripciones`); const of = nin.getByRole('button', { name: 'Ofrecer el cupo' }); await of.first().waitFor();
    lic('expired'); await clic(of); ok(await dice(nin, NEGL), 'ofrecer el cupo sin licencia vigente: el panel lo dice'); ok(W() === 'waiting', 'ofrecer el cupo sin licencia vigente: no se ofrece');
    limpia(); lic('valid'); sql(`update care_openings set openings = 3 where business_id = '${NIN}'`);
    // 6 · La edad y el grado: en el cupo por edad y en lo que el programa atiende.
    antes = cuantas(); await llenar(cli, NIN, SEM, { nino: { grado: '8' }, elige: /2 años/ }); await enviar(cli); await noSale(cli, antes, /Ese cupo es para/, 'grado 8 en el cupo de 2 años');
    // 7 · La liga cerró su inscripción mientras la página estaba abierta; lo pedido a tiempo sí se contesta.
    await llenar(cli, LIGA, JUG, {}); await enviar(cli); const I3 = await salio(cli); ok(st(I3) === 'pending', `antes de la fecha límite entra (${I3})`);
    sql(`update operations set user_id = (select id from users where phone = '+15705550388') where number = '${I3}'`); // otra persona: Marisol vuelve a pedir
    await llenar(cli, LIGA, JUG, {}); antes = cuantas(); sql(`update insc_settings set league_until = current_date - 2 where business_id = '${LIGA}'`); await enviar(cli);
    await noSale(cli, antes, /La inscripción de esta temporada ya cerró/, 'liga después de su fecha límite');
    if (M) { await nin.goto(`${B}/panel/${LIGA}/hoy?det=insc:${I3}`); await clic(detalleOPagina(nin).getByRole('button', { name: 'Confirmar', exact: true })); ok(await espera(() => st(I3) === 'confirmed'), 'lo pedido a tiempo se confirma después de la fecha'); }
    // 8 · Cuidado de niños en una casa: sin calle ni punto exacto en la página, en los datos para buscadores ni en el buscador.
    const [calle, exacto] = sql(`select split_part(address, ',', 1) || '|' || round(st_y(geo::geometry)::numeric, 5) || ',' || round(st_x(geo::geometry)::numeric, 5) from businesses where id = '${CASA}'`).split('|');
    ok(calle.length > 3, 'la casa tiene calle guardada (la ve su dueña)'); await nadie.goto(`${B}/n/${CASA}?tab=info`); const html = await (await fetch(`${B}/n/${CASA}`)).text() + await nadie.content();
    ok(!html.includes(calle), 'la calle no sale en la página ni en los datos para buscadores'); ok(!exacto.split(',').some((x) => html.includes(x.slice(0, -1))), 'el punto exacto tampoco');
    await nadie.screenshot({ path: OUT + 'np-casa-d.png' });
    sql(`update businesses set works_from_home = false where id = '${CASA}'`); ok(sql(`select works_from_home from businesses where id = '${CASA}'`) === 't', 'quitar «trabajo en mi casa» no la publica: sigue protegida');
    ok(err.length === 0, 'sin errores en el navegador' + (err.length ? ': ' + err.join(' | ') : ''));
  } finally { limpia(); sql(vuelta.filter(Boolean).join('\n')); if (M) sql(`delete from business_members where id = '${M}'`); if (SA) sql(`delete from stripe_accounts where business_id = '${LIGA}'`); await b.close(); }
  if (mal) { console.log(`ninos-puerta: ${mal} fallos`); process.exit(1); }
  console.log('OK ninos-puerta');
})().catch((e) => { console.error(e); process.exit(1); });
