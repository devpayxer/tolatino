// KG + JP, pieza 6 · Lo que leen la persona y el negocio sobre el cobro de un plan con visita cada mes, en los cuatro sitios (antes de contratar, Mis planes y la hoja del plan, el panel del
// negocio y el recibo), ES y EN, con la fecha de la base (next_charge_on). Y HGR-17, 18, 31 y 32. Teléfono y computadora.
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process'); const fs = require('fs');
const OUT = (process.env.FOTOS || ENT.S + '/cap') + '/', B = ENT.B, D = 'hermanos-diaz-multiservicios';
fs.mkdirSync(OUT, { recursive: true });
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const texto = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
const espera = async (p, re) => { let T = ''; for (let i = 0; i < 60; i++) { T = await texto(p); if (re.test(T)) return T; await p.waitForTimeout(250); } throw new Error(`no salió ${re} · la página dice: ${T.slice(0, 900)}`); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 24; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const MARISOL = "(select id from users where phone = '+15705550122')";
const limpiar = () => { sql(`update plan_subscriptions set status = 'cancelled', cancelled_at = now() where user_id = ${MARISOL} and status <> 'cancelled'`); sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = ${MARISOL} and business_id = '${D}' and status in ('pending', 'confirmed')`); };
const fecha = (ymd, l) => { const s = new Date(`${ymd}T12:00:00Z`).toLocaleDateString(l === 'es' ? 'es-US' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }); return l === 'es' ? s.split(', ').join(' ') : s; };
const re = (s) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
const SE = { es: 'Se cobra el día de cada visita', en: 'Charged on the day of each visit' }, PROX = { es: 'Próximo cobro', en: 'Next charge' };
(async () => {
  limpiar();
  sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) select ${MARISOL}, 'casa', '112 W Oak St', '18201', ST_SetSRID(ST_MakePoint(-75.9775, 40.9584), 4326)::geography, 'numero', 'hzl', false where not exists (select 1 from user_addresses where user_id = ${MARISOL} and street = '112 W Oak St' and removed_at is null)`);
  sql(`insert into user_homes (user_id, address_id, kind, tenure, is_default) select ${MARISOL}, id, 'casa', 'dueno', false from user_addresses where user_id = ${MARISOL} and street = '112 W Oak St' and removed_at is null and not exists (select 1 from user_homes h where h.user_id = ${MARISOL} and h.address_id = user_addresses.id and h.removed_at is null) limit 1`);
  sql(`update user_homes set is_default = false where user_id = ${MARISOL} and removed_at is null`);
  sql(`update user_homes h set is_default = true, kind = 'casa' from user_addresses a where a.id = h.address_id and h.user_id = ${MARISOL} and h.removed_at is null and a.street = '112 W Oak St' and a.removed_at is null`);
  require('../lib/negocio-nuevo.cjs').tarjeta('5705550122', '4242');
  const b = await chromium.launch(), err = [];
  const pag = async (tel, escritorio) => { const c = await b.newContext(escritorio ? { viewport: { width: 1360, height: 900 } } : { ...devices['iPhone 13'] }), p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); await entrar(p, tel); return p; };
  const lang = (p, l) => p.context().addCookies([{ name: 'tl_lang', value: l, url: B }]);
  const m = await pag('5705550122'), md = await pag('5705550122', true), h = await pag('5705550233'), hd = await pag('5705550233', true);
  const foto = async (p, n) => p.screenshot({ path: OUT + n.replaceAll(':', '') + '.png', fullPage: true });

  console.log('1 · Antes de contratar');
  await m.goto(B + `/n/${D}?tab=svc`); await clic(m.getByText('Mantenimiento de la casa', { exact: true }));
  await clic(m.locator('[data-screen-label="Servicio · opciones"]').getByRole('button', { name: /Empezar el plan · \$149\/mes/ })); await m.waitForURL(/\/plan\?s=/);
  const form = m.url();
  await m.getByRole('radio').first().waitFor();
  const primera = {};
  for (const l of ['es', 'en']) {
    await lang(m, l); await lang(md, l);
    for (const [p, n] of [[m, 'm'], [md, 'd']]) {
      await p.goto(form); await p.getByRole('radio').first().waitFor();
      const T = await espera(p, re(`${SE[l]}. ${PROX[l]}: `));
      primera[l] = (T.match(new RegExp(`${PROX[l]}: ([^.]*?)(, \\$149|\\.)`)) || [])[1];
      ok(!!primera[l] && !/cada mes ese mismo día|monthly on that same day|el mes siguiente|next month is not/i.test(T), `HGR-18 · ${l} ${n}: «${SE[l]}» y la fecha (${primera[l]}), sin «ese mismo día»`);
      await foto(p, `1-contratar-${l}-${n}`);
    }
  }
  await lang(m, 'es'); await lang(md, 'es');
  await m.goto(form); await m.getByRole('radio').first().waitFor();
  await clic(m.getByRole('button', { name: /^Empezar el plan · \$149\/mes/ })); await m.waitForURL(/\/plan\/PL-\d+/);
  const P = m.url().split('/plan/')[1].split('?')[0];
  const SUB = `(select id from plan_subscriptions where operation_id = (select id from operations where number = '${P}'))`;
  const prox = () => sql(`select next_charge_on from plan_subscriptions where id = ${SUB}`);
  const f0 = prox();
  ok(primera.es === fecha(f0, 'es') && primera.en === fecha(f0, 'en'), `la fecha anunciada antes es next_charge_on (${f0})`);

  const cuatro = async (sufijo, esperado, negocio = esperado) => {
    for (const l of ['es', 'en']) {
      for (const p of [m, md, h, hd]) await lang(p, l);
      for (const [p, n] of [[m, 'm'], [md, 'd']]) {
        await p.goto(B + `/plan/${P}`); ok(await espera(p, re(esperado[l])), 'la pantalla dice lo que toca'); await foto(p, `${sufijo}-hoja-${l}-${n}`);
        await p.goto(B + '/cuenta/citas'); ok(await espera(p, re(esperado[l])), 'la pantalla dice lo que toca'); await foto(p, `${sufijo}-mis-planes-${l}-${n}`);
      }
      for (const [p, n] of [[h, 'm'], [hd, 'd']]) { await p.goto(B + `/panel/${D}/hoy`); ok(await espera(p, re(negocio[l])), 'la pantalla dice lo que toca'); await foto(p, `${sufijo}-panel-${l}-${n}`); }
      ok(true, `${l}: hoja del plan, Mis planes y panel (teléfono y computadora) dicen «${esperado[l]}»${negocio === esperado ? '' : ` / «${negocio[l]}»`}`);
    }
    for (const p of [m, md, h, hd]) await lang(p, 'es');
  };
  console.log('2 · Con el plan recién empezado');
  await cuatro('2', { es: `${SE.es}. ${PROX.es}: ${fecha(f0, 'es')}.`, en: `${SE.en}. ${PROX.en}: ${fecha(f0, 'en')}.` });
  await m.goto(B + `/plan/${P}`); await m.getByText('PLAN ACTIVO').first().waitFor();
  ok(!/con lo que se hizo/.test(await texto(m)), 'HGR-17 · no se promete «Cada visita te llega con lo que se hizo»');

  console.log('3 · Un mes en revisión: hoy no hay próximo cobro');
  sql(`update plan_months set state = 'review' where plan_id = ${SUB} and state = 'open'`);
  sql(`update plan_subscriptions set updated_at = now() where id = ${SUB}`);
  ok(prox() === '', 'sin fila abierta, la base no tiene próximo cobro');
  await cuatro('3', { es: 'Hoy no hay próximo cobro: un mes está en revisión.', en: 'There is no next charge today: one month is in review.' });
  // Un mes en revisión no vuelve solo (disparador): la prueba lo deja como estaba apagando los disparadores en esta sola sentencia, como pruebas/lib/plan-sin-meses.cjs.
  sql(`do $f$ begin perform set_config('session_replication_role', 'replica', true); update plan_months set state = 'open' where plan_id = ${SUB} and state = 'review'; perform set_config('session_replication_role', 'origin', true); end $f$`);
  sql(`update plan_subscriptions set updated_at = now() where id = ${SUB}`);

  console.log('3b · Estuvo parado y nadie marcó la visita: antes de contestar se dice qué se cobra');
  { const V = sql(`select number from operations where kind = 'appointment' and details->>'plan' = '${P}' and status = 'confirmed' order by scheduled_at limit 1`), t = "date_trunc('minute', now() - interval '3 hours')";
    // La franja se mueve con la hora, como cuando la app cambia una visita (citas-salidas › WIN_CON): con la de antes (hasta las 9 AM), de madrugada la visita todavía no ha terminado y no se pregunta.
    const win = sql(`select details->>'win' from operations where number = '${V}'`), ini = `(extract(hour from ${t} at time zone (select timezone from cities where id = 'hzl')) * 60 + extract(minute from ${t} at time zone (select timezone from cities where id = 'hzl')))::int`; ok(/^\d+$/.test(win), 'la visita del plan nace con su franja');
    sql(`update operations set scheduled_at = ${t}, details = details || jsonb_build_object('parada', extract(epoch from ${t})::bigint::text, 'win', ${ini} + 120) where number = '${V}'`);
    for (const l of ['es', 'en']) {
      const no = l === 'es' ? /Si se hizo, se cobra ese mes de tu plan \(\$149(\.00)?\)\. Si nadie contesta .{4,60}, se cierra sola y ese mes no se cobra\./ : /If it happened, that month of your plan \(\$149(\.00)?\) is charged\. If nobody answers .{4,60}, it closes on its own and that month is not charged\./;
      for (const [p, n] of [[m, 'm'], [md, 'd']]) { await lang(p, l); await p.goto(B + `/cita/${V}`); ok(await espera(p, no), `${l} ${n}: Tu cita dice cuánto se cobra si se hizo y que callar no cobra`); await foto(p, `3b-cita-${l}-${n}`); }
      const si = l === 'es' ? /Si se hizo, se cobra ese mes del plan\. Si nadie contesta/ : /If it happened, that month of the plan is charged\. If nobody answers/;
      for (const [p, n] of [[h, 'm'], [hd, 'd']]) { await lang(p, l); await p.goto(B + `/panel/${D}/hoy?det=cita:${V}`); ok(await espera(p, si), `${l} ${n}: el panel también, sin el monto`); await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}3b-panel-${l}-${n}.png` }); }
    }
    ok(sql(`select count(*) from offsession_charges where kind = 'plan' and ref_id = ${SUB}::text`) === '0', 'y no se ha cobrado nada');
    sql(`update operations set details = (details - 'parada' - 'sm') || '{"win":${win}}'::jsonb where number = '${V}'`); for (const p of [m, md, h, hd]) await lang(p, 'es'); }

  console.log('4 · El recibo (la visita es hoy)'); // al último segundo del día: a las 23:30, corriendo cerca de medianoche, la visita ya había pasado
  sql(`update operations set scheduled_at = ((now() at time zone 'America/New_York')::date + time '23:59:59') at time zone 'America/New_York' where kind = 'appointment' and details->>'plan' = '${P}' and status = 'confirmed'`);
  sql(`update plan_subscriptions set updated_at = now() where id = ${SUB}`);
  for (let i = 0; i < 20 && sql(`select count(*) from notifications where tpl = 'plan_recibo' and ref_id = '${P}'`) === '0'; i++) { await m.goto(B + `/plan/${P}`); await m.waitForTimeout(500); }
  // El próximo cobro el día del cobro: el del mes que sigue, el mismo día de la semana del mes (la cuenta de la prueba, aparte de la del servidor).
  const sigue = () => { const [dow, nth, u] = sql(`select dow || '|' || nth || '|' || (select max(month) from plan_months where plan_id = ${SUB}) from plan_subscriptions where id = ${SUB}`).split('|'), [y, m1] = u.split('-').map(Number), d = new Date(Date.UTC(y, m1, 1, 12)); while (d.getUTCDay() !== Number(dow)) d.setUTCDate(d.getUTCDate() + 1); d.setUTCDate(d.getUTCDate() + (Number(nth) - 1) * 7); return d.toISOString().slice(0, 10); };
  const recibo = sql(`select body from notifications where tpl = 'plan_recibo' and ref_id = '${P}'`);
  ok(recibo.includes(`${SE.es}. `) && (prox() ? recibo.includes(`${PROX.es}: ${fecha(prox(), 'es')}.`) : recibo.includes(`ya está pagada. ${PROX.es}: ${fecha(sigue(), 'es')}.`)) && !recibo.includes('{') && !/hoy no hay/i.test(recibo), `recibo: «${recibo}»`);
  ok(/\{sigue\}/.test(sql(`select body->>'en' from notif_templates where key = 'plan_recibo'`)), 'la plantilla del recibo lleva la frase también en inglés');
  await m.goto(B + '/avisos'); ok(await espera(m, re(SE.es)), 'la pantalla dice lo que toca'); await foto(m, '4-recibo-es-m'); await md.goto(B + '/avisos'); ok(await espera(md, re(SE.es)), 'la pantalla dice lo que toca'); await foto(md, '4-recibo-es-d');
  if (!prox()) await cuatro('4', { es: `Tu próxima visita ya está pagada. ${PROX.es}: ${fecha(sigue(), 'es')}.`, en: `Your next visit is already paid for. ${PROX.en}: ${fecha(sigue(), 'en')}.` },
    { es: `Su próxima visita ya está pagada. ${PROX.es}: ${fecha(sigue(), 'es')}.`, en: `Their next visit is already paid for. ${PROX.en}: ${fecha(sigue(), 'en')}.` });

  console.log('4a · HGR-61 y HGR-62 · Cada final de la visita del plan dice lo que pasó con el dinero');
  { const V = sql(`select number from operations where kind = 'appointment' and details->>'plan' = '${P}' and status = 'confirmed' order by scheduled_at limit 1`), mesV = sql(`select plan_mes_de_visita(details, scheduled_at, 'America/New_York') from operations where number = '${V}'`);
    const quieto = (q) => sql(`do $f$ begin perform set_config('session_replication_role', 'replica', true); ${q}; perform set_config('session_replication_role', 'origin', true); end $f$`);
    const antes = sql(`select md5(row(status, status_detail, done_at, details)::text) from operations where number = '${V}'`), F0 = sql(`select state || '|' || coalesce(payment_id::text, '') from plan_months where plan_id = ${SUB} and month = '${mesV}'`).split('|');
    ok(F0[0] === 'paid' && !!F0[1], 'su mes está cobrado');
    const mes = (st, pago = F0[1]) => quieto(`update plan_months set state = '${st}', payment_id = ${pago || 'null'} where plan_id = ${SUB} and month = '${mesV}'`);
    const mira = async (caso, si, no) => { for (const l of ['es', 'en']) for (const [p, n] of [[m, 'm'], [md, 'd']]) { await lang(p, l); await p.goto(B + `/cita/${V}`); const T = await espera(p, si[l]); ok(![].concat(no[l]).some((x) => x.test(T)), `${l} ${n}: ${caso}`); await foto(p, `4a-${caso.split(' ')[0]}-${l}-${n}`); } };
    const NADA = { es: /No se cobró nada/, en: /Nothing was charged/ };
    quieto(`update operations set status_detail = 'ready' where number = '${V}'`);
    await mira('lista: la cubre el plan', { es: /Esta visita la cubre tu plan: no le pagas nada al negocio.*La cubre tu plan\./i, en: /Your plan covers this visit: you pay the business nothing.*Your plan covers it\./i }, { es: [/antes de pagar/i, /LE PAGAS AL NEGOCIO/], en: [/before (you )?pay/i, /YOU PAY THE BUSINESS \$/] });
    quieto(`update operations set status = 'done', status_detail = 'noshow', done_at = now(), details = details || '{"cuenta":true}' where number = '${V}'`);
    await mira('cuenta como hecha, cobrada', { es: /Lo pagaste con tu plan Cuenta como hecha\. Ya pagaste \$149\. \$149/, en: /Paid with your plan It counts as done\. You already paid \$149\. \$149/ }, NADA);
    mes('review'); await mira('revision del mes', { es: /To'Latino está revisando ese mes/, en: /To'Latino is reviewing that month/ }, { es: [NADA.es, /ese mes .{0,12} se cobra/], en: [NADA.en, /that month .{0,12} is charged/] });
    mes('refunded'); await mira('devuelto', { es: /Volvió a tu tarjeta.*Te devolvimos \$149/, en: /Back on your card.*We refunded \$149/ }, { es: [NADA.es, /ese mes .{0,12} se cobra/], en: [NADA.en, /that month .{0,12} is charged/] });
    mes('open', ''); await mira('sincobrar y cuenta: se cobra', { es: /Se cobra con tu plan.*Cuenta como hecha: ese mes/, en: /Charged with your plan.*It counts as done: that month/ }, NADA);
    quieto(`update operations set details = details - 'cuenta' where number = '${V}'`); await mira('abierto y sin decidir', { es: /Todavía no se ha cobrado.*todavía no se ha cobrado\./, en: /Not charged yet.*has not been charged yet\./ }, NADA);
    mes('paid'); await mira('pagada y sin reponer', { es: /Lo pagaste con tu plan.*no se pierde/, en: /Paid with your plan.*is not lost/ }, NADA);
    const R = sql(`select number from operations where kind = 'appointment' and details->>'plan' = '${P}' and number <> '${V}' order by id desc limit 1`);
    if (R) { quieto(`update operations set details = details || '{"repuesta":"${R}"}' where number = '${V}'`); await mira('repuesta y cobrada', { es: /Lo pagaste con tu plan.*Tu plan ya la pagó; se repone el/, en: /Paid with your plan.*Your plan already paid for it; it is made up on/ }, NADA); quieto(`update operations set details = details - 'repuesta' where number = '${V}'`); }
    quieto(`update operations set details = details || '{"ausencia":{"motivo":"llave","nota":"La llave no abre"}}' where number = '${V}'`); await mira('ausente: no pudieron entrar', { es: /No pudieron entrar.*no se pierde/, en: /They could not get in.*is not lost/ }, NADA); quieto(`update operations set details = details - 'ausencia' where number = '${V}'`);
    quieto(`update operations set status = 'expired', status_detail = 'sinmarcar' where number = '${V}'`); await mira('sinmarcar', { es: /Nadie dijo cómo terminó\. Lo que pagaste/, en: /Nobody said how it ended\. What you paid/ }, NADA);
    for (const [p, n] of [[m, 'm'], [md, 'd']]) { await lang(p, 'es'); await p.goto(B + '/cuenta/citas?f=past'); ok(!/No se cobró nada nuevo/.test(await espera(p, /Ábrela para ver qué pasa con lo de tu plan/)), `${n}: Citas y reservas tampoco dice que no se cobró`); await foto(p, `4a-lista-es-${n}`); }
    // Meses fijos con toda la devolución en camino: el cobro sigue «cobrado» hasta que termina, y la visita no dice que está pagada.
    const PAGO = F0[1], VM = sql(`select coalesce(visit_months::text, '') from plan_subscriptions where id = ${SUB}`), llave = `prueba-camino-${P}`;
    quieto(`update plan_months set plan_id = -plan_id where plan_id = ${SUB}; update plan_subscriptions set visit_months = '{1,2,3,4,5,6,7,8,9,10,11,12}' where id = ${SUB}; insert into refunds (payment_id, amount_cents, initiated_by, status, idem_key, manual_at) select id, amount_cents, 'policy', 'pending', '${llave}', now() from payments where id = ${PAGO}`);
    ok(sql(`select status || '|' || cobro_queda(id) from payments where id = ${PAGO}`) === 'captured|0', 'el cobro sigue «cobrado» y no queda nada por devolver');
    const CAM = { es: /Va en camino a tu tarjeta \$149 van en camino a tu tarjeta\. \$149/, en: /On its way to your card \$149 is on its way to your card\. \$149/ }, PAGADA = { es: [NADA.es, /Lo pagaste con tu plan/, /Ya pagaste/, /ya la pagó/], en: [NADA.en, /Paid with your plan/, /already paid/] };
    await mira('caminosinmarcar', { es: /Nadie dijo cómo terminó\. \$149 van en camino a tu tarjeta/, en: /Nobody said how it ended\. \$149 is on its way to your card/ }, PAGADA);
    quieto(`update operations set status = 'done', status_detail = 'noshow', details = details || '{"cuenta":true}' where number = '${V}'`); await mira('caminocuenta: contaba como hecha', CAM, PAGADA); quieto(`update operations set details = details - 'cuenta' where number = '${V}'`);
    quieto(`delete from refunds where idem_key = '${llave}'; update plan_subscriptions set visit_months = nullif('${VM}', '')::smallint[] where id = ${SUB}; update plan_months set plan_id = -plan_id where plan_id = -${SUB}`);
    quieto(`update operations set status = 'confirmed', status_detail = null, done_at = null where number = '${V}'`); ok(sql(`select md5(row(status, status_detail, done_at, details)::text) from operations where number = '${V}'`) === antes, 'la visita vuelve a como estaba'); for (const p of [m, md]) await lang(p, 'es'); }

  console.log('4b · KG · La visita ya pagada que se cancela a tiempo');
  const V1 = sql(`select number from operations where kind = 'appointment' and details->>'plan' = '${P}' and status = 'confirmed' order by scheduled_at limit 1`), sale = sql(`select ((now() at time zone 'America/New_York')::date + 4)::text`), esteMes = sql(`select (now() at time zone 'America/New_York')::date::text`).slice(0, 7);
  if (sale.startsWith(esteMes)) {
    sql(`update operations set scheduled_at = ('${sale}'::date + time '08:00') at time zone 'America/New_York' where number = '${V1}'`);
    for (const l of ['es', 'en']) for (const [p, n] of [[m, 'm'], [md, 'd']]) {
      await lang(p, l); await p.goto(B + `/plan/${P}`); const L4 = (await espera(p, l === 'es' ? /PRÓXIMAS VISITAS/ : /UPCOMING VISITS/)).split(l === 'es' ? 'PRÓXIMAS VISITAS' : 'UPCOMING VISITS')[1].split(l === 'es' ? /TU PLAN/ : /YOUR PLAN/)[0];
      const mes = { es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'], en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] }[l][Number(esteMes.slice(5)) - 1];
      ok((L4.match(new RegExp(`\\b${mes}\\b`, 'g')) || []).length === 1, `${l} ${n}: movida de día, este mes sale una sola visita`); await foto(p, `4b-plan-${l}-${n}`);
      await p.goto(B + `/cita/${V1}`); await clic(p.getByRole('button', { name: l === 'es' ? /^Cancelar/ : /^Cancel/ }));
      const T = await espera(p, l === 'es' ? /Ya pagaste este mes/ : /You already paid for this month/); ok(l === 'es' ? /Usarla el mes que viene/.test(T) && /Cambiar (de|el) día/.test(T) && !/No se cobró nada/.test(T) : /Use it next month/.test(T) && /Change the day/.test(T) && !/Nothing was charged/.test(T), `${l} ${n}: «Ya pagaste este mes» y los dos caminos`); await p.waitForTimeout(500); await p.screenshot({ path: OUT + `4b-cancelar-${l}-${n}.png` });
    }
    await lang(m, 'es'); await m.goto(B + `/cita/${V1}`); await clic(m.getByRole('button', { name: /^Cancelar/ })); await clic(m.getByRole('button', { name: /^Usarla el mes que viene$/ })); await m.waitForTimeout(2500);
    await m.goto(B + `/cita/${V1}`); const T = await texto(m); await foto(m, '4b-cancelada-es-m'); ok(!/No se cobró nada/.test(T) && /Ayuda con la visita/.test(T), 'cancelada: no dice «No se cobró nada» y se puede pedir ayuda: ' + T.slice(0, 900));
    // 25 dic · Nunca «Buscar otra hora» (una reserva aparte, que se paga): el mes movido lleva al plan; la repuesta, a ella; sin nada que reponer, sin botón.
    const V2 = sql(`select number from operations where kind = 'appointment' and details->>'plan' = '${P}' and status = 'confirmed' order by scheduled_at limit 1`), sinDisp = (q) => sql(`do $f$ begin perform set_config('session_replication_role', 'replica', true); ${q}; perform set_config('session_replication_role', 'origin', true); end $f$`);
    const FILA = `from plan_months where plan_id = ${SUB} and month = '${esteMes}-01'`, pagoMes = sql(`select payment_id ${FILA}`);
    const boton = async (caso, es1, en1, destino) => { for (const l of ['es', 'en']) for (const [p, n] of [[m, 'm'], [md, 'd']]) { await lang(p, l); await p.goto(B + `/cita/${V1}`); const t = await espera(p, l === 'es' ? /Ayuda con la visita/ : /Visit help/), b = p.locator('[data-pieza="cx-plan"] [role="button"]');
      ok(!/Buscar otra hora|Find another time/.test(t) && (es1 ? (await b.innerText()).trim() === (l === 'es' ? es1 : en1) : !(await b.count())) && (await p.getByRole('button', { name: l === 'es' ? /^Ver tu plan$/ : /^See your plan$/ }).count()) === 1, `${l} ${n}: ${caso}`); await foto(p, `4b-boton-${caso.split(' ')[0]}-${l}-${n}`); }
      await lang(m, 'es'); await m.goto(B + `/cita/${V1}`); if (es1) { await clic(m.locator('[data-pieza="cx-plan"] [role="button"]')); await m.waitForURL(new RegExp(`${destino}$`)); await m.goto(B + `/cita/${V1}`); } };
    ok(!!V2 && V2 !== V1, 'el plan tiene otra visita puesta'); await boton('movido al mes que viene, el botón lleva a su plan', 'Ver tu plan', 'See your plan', `/plan/${P}`);
    sinDisp(`update operations set details = details || '{"repuesta":"${V2}"}' where number = '${V1}'`); await boton('repuesta por otra visita, el botón lleva a ella', 'Ver la visita que la repone', 'See the make-up visit', `/cita/${V2}`); sinDisp(`update operations set details = details - 'repuesta' where number = '${V1}'`);
    sinDisp(`update plan_months set state = 'skipped', payment_id = null where plan_id = ${SUB} and month = '${esteMes}-01'`); await boton('nada que reponer, no hay botón', null); sinDisp(`update plan_months set state = 'moved', payment_id = ${pagoMes || 'null'} where plan_id = ${SUB} and month = '${esteMes}-01'`); await m.goto(B + `/cita/${V1}`);
    await clic(m.getByRole('button', { name: /^Ayuda con la visita$/ })); await m.waitForURL(/\/soporte/); const TA = await espera(m, new RegExp(V1)); ok(!/La ayuda se pide cuando/.test(TA), 'y la ayuda lleva a una persona, con su visita puesta');
    // La que canceló el negocio se pide en la ayuda de la cita, 7 días; pasados, la pantalla de después de El Compa (o sin él) lleva al equipo.
    const FV = sql(`select coalesce(done_at::text, 'null') || '|' || updated_at from operations where number = '${V1}'`).split('|'), RZ = sql(`select cancel_reason from operations where number = '${V1}'`);
    sinDisp(`update operations set cancel_reason = 'negocio', done_at = null, updated_at = now() - interval '9 days' where number = '${V1}'`);
    for (const l of ['es', 'en']) for (const [p, n] of [[m, 'm'], [md, 'd']]) { await lang(p, l); await p.goto(B + `/cita/${V1}/ayuda?de=compa`); ok(!!(await espera(p, l === 'es' ? /hasta 7 días después/ : /up to 7 days after/)), `${l} ${n}: dice que son 7 días`); await foto(p, `4b-ayuda-tarde-${l}-${n}`); await clic(p.getByRole('button', { name: l === 'es' ? /^Escríbenos en Soporte$/ : /^Write to us in Support$/ })); await p.waitForURL(/\/soporte/); ok(!!(await espera(p, new RegExp(V1))), `${l} ${n}: pasados 7 días, la ayuda de la que canceló el negocio llega al equipo`); }
    sinDisp(`update operations set cancel_reason = '${RZ}', done_at = ${FV[0] === 'null' ? 'null' : `'${FV[0]}'`}, updated_at = '${FV[1]}' where number = '${V1}'`); await lang(m, 'es'); await m.waitForTimeout(500); await m.screenshot({ path: OUT + '4b-cancelada-ayuda-es-m.png' });
    ok(sql(`select state from plan_months where plan_id = ${SUB} and month = '${esteMes}-01'`) === 'moved' && sql(`select count(*) from plan_months where plan_id = ${SUB} and state = 'paid' and month > '${esteMes}-01'`) === '1', 'el pago pasó al mes que viene, una sola vez');
    await m.goto(B + `/plan/${P}`); await m.waitForTimeout(800); await foto(m, '4b-plan-despues-es-m');
  }

  console.log('5 · HGR-31 · La visita que ya se terminó no es la próxima');
  sql(`update operations set status = 'done' where kind = 'appointment' and details->>'plan' = '${P}' and status = 'confirmed'`);
  // La visita terminada es de SU mes, aunque se haya dado antes (a fin de mes, la de enero movida a diciembre): la «próxima» guardada tiene que ser de ese mismo mes.
  const hoy = sql(`select (now() at time zone 'America/New_York')::date`), suMes = sql(`select plan_mes_de_visita(details, scheduled_at, 'America/New_York') from operations where kind = 'appointment' and details->>'plan' = '${P}' and status = 'done' order by scheduled_at desc limit 1`);
  ok(/^\d{4}-\d\d-01$/.test(suMes), `la visita terminada es la de su mes (${suMes})`);
  sql(`update plan_subscriptions set next_visit_on = greatest('${hoy}'::date, '${suMes}'::date) where id = ${SUB}`);
  await h.goto(B + `/panel/${D}/hoy`); ok(await espera(h, /TUS PLANES/), 'la pantalla dice lo que toca');
  const fila = ((await texto(h)).match(/Próxima visita: ([^·]*)·/) || [])[1] || '';
  const corta = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][Number(suMes.slice(5, 7)) - 1];
  ok(!!fila && !new RegExp(`\\b${corta}\\b`, 'i').test(fila), `HGR-31 · con la visita de este mes terminada, el panel enseña como próxima la de otro mes («${fila.trim()}»)`);
  await foto(h, '5-panel-terminada-es-m');

  console.log('6 · HGR-32 · En pausa por la tarjeta: ni fechas anunciadas');
  sql(`update plan_subscriptions set status = 'paused', paused_until = null, fail_count = 3, retry_on = null where id = ${SUB}`);
  for (const l of ['es', 'en']) {
    await lang(m, l); await m.goto(B + `/plan/${P}`);
    const T = await espera(m, l === 'es' ? /En pausa por la tarjeta: no se cobra hasta que la cambies\./ : /Paused because of your card: nothing is charged until you change it\./);
    ok(!/PRÓXIMAS VISITAS|UPCOMING VISITS/.test(T), `HGR-32 · ${l}: sin visitas puestas no se lista ninguna`);
    await foto(m, `6-pausa-tarjeta-${l}-m`);
  }
  ok(err.length === 0, 'sin errores: ' + err.join(' | ')); limpiar(); await b.close(); console.log('OK');
})().catch(async (e) => { console.error(e.message || e); try { limpiar(); } catch {} process.exit(1); });
