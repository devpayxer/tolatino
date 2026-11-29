// 29 nov (LAUNCH 9q «La renovación sola de un patrocinio sigue siendo un "no" cuando el banco pide autenticar», 0247) · En el navegador, contra el build
// servido, con el simulador de pagos (···· 3184: el banco SIEMPRE pide 3-D Secure, también en el cobro directo de la renovación, como Stripe):
// 1 · La renovación sola de un patrocinio vencido con renovar encendido: el barrido NO lo termina ni dice «no se renovó»; la verificación queda a nombre de
//     la dueña (la que pagó) y le llega UN aviso con el enlace a la hoja. El panel (390 y 1360) dice que la renovación espera al banco (cuánto, en cuántas
//     horas, hasta cuándo sale si la confirma, que mientras tanto no sale) con «Confirmar con mi banco» y «No renovar»; el Super Admin › Crecimiento ›
//     Patrocinios lo dice también. «Confirmar con mi banco» abre la hoja de ESA verificación; confirmada, el patrocinio se renueva con ESE cobro (un renglón
//     en el libro) y el panel vuelve a «Ya sales en Patrocinados».
// 2 · Otra que nadie confirma a tiempo: vencida, no se renueva, no se cobró nada; el aviso «no se renovó» dice eso y el panel lo dice en «Antes».
// 3 · «No renovar» mientras espera: se cierra en el acto (su intento cancelado) y la pantalla dice lo que pasó.
// Precondiciones propias: Deportes (NEG-DEPORTE) de Hazleton, que ninguna otra prueba patrocina (lo vivo ahí queda terminado: estados, nada se borra);
// negocios nuevos (copia de uno de la semilla) con una dueña nueva y su ···· 3184 del simulador.
// Uso: node pruebas/e2e/pat9q3ds.cjs   (contra el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const { entrarComo, medios, negocioSinDueno, sql, tarjeta, telLibre } = require('../lib/negocio-nuevo.cjs');
const usd = require('../lib/usd.cjs');
const B = ENT.B, OUT = ENT.OUT;
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const espera = async (f, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return true; } catch { /* sigue */ } await new Promise((r) => setTimeout(r, 300)); } return false; };
const barrer = async () => { for (let i = 0; i < 20; i++) { const r = JSON.parse(execSync(`curl -s -m 300 -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`).toString()); if (r.corrio) return r; await new Promise((x) => setTimeout(x, 1500)); } throw new Error('el barrido no corrió'); };
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) { const x = l.nth(i); if (await x.isVisible()) return x; } return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)); };
const UA_TEL = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const UA_PC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const CAT = 'NEG-DEPORTE', ADMIN = '5705550199';
const terminarVivos = () => sql(`update sponsorships set status = case when status = 'reservado' then 'cancelado' else 'terminado' end, end_kind = 'vencio', ended_at = now(), auto_renew = false
  where city_id = 'hzl' and category_id = '${CAT}' and status in ('activo', 'reservado')`);
// La verificación de la renovación de un patrocinio (la de su intención en camino) y su intención.
const PI = (s) => sql(`select coalesce((select pa.pi from offsession_charges q join payment_actions pa on pa.base_idem = q.idem_key || '-cobro' where q.kind = 'patrocinio_negocio' and q.ref_id = '${s}' order by pa.created_at desc limit 1), '')`);
const INT = (s) => sql(`select coalesce((select status || '|' || coalesce(last_error, '') || '|' || coalesce(stripe_pi, '') from offsession_charges where kind = 'patrocinio_negocio' and ref_id = '${s}' order by id desc limit 1), '')`);
const ST = (s) => sql(`select status || '|' || coalesce(renew_note, '') from sponsorships where id = ${s}`);

(async () => {
  terminarVivos();
  const SEMANA = Number(sql(`select cfg_int('patrocinio_semana_cents')`));
  const b = await chromium.launch(); const abiertas = [], err = [];
  const nueva = async (w, h, tel) => {
    const c = await b.newContext(w < 600 ? { viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA_TEL } : { viewport: { width: w, height: h }, userAgent: UA_PC });
    abiertas.push(c); await medios(c); const p = await c.newPage();
    p.on('pageerror', (e) => err.push(`${p.url().replace(B, '')}: ${e.message}`));
    if (tel) await entrarComo(p, tel, { nombre: 'Banco', apellido: 'Renueva' }); return p;
  };
  try {
    // La dueña (cuenta nueva) de tres negocios nuevos de Deportes; paga con su ···· 3184 (el banco pide autenticar cada cobro).
    const TEL = telLibre(), p390 = await nueva(390, 844, TEL), U = sql(`select id from users where phone = '+1${TEL}'`), PM = tarjeta(TEL, '3184');
    const p1360 = await nueva(1360, 900, TEL);
    const [N1, N2, N3] = ['Pat 3DS', 'Pat Vence', 'Pat No'].map((x) => negocioSinDueno('boxeo-el-campeon', x).id);
    for (const id of [N1, N2, N3]) {
      sql(`update businesses set owner_user_id = '${U}' where id = '${id}'`);
      sql(`insert into business_members (business_id, user_id, kind, display_name, panel_access) values ('${id}', '${U}', 'owner', 'Dueña', '{all}')`);
      sql(`insert into business_stats_cache (business_id, plan) values ('${id}', 'free') on conflict (business_id) do update set plan = 'free'`);
    }
    // Un patrocinio de 1 semana que acaba de terminar, con «renovar» encendido y la tarjeta del pago (···· 3184).
    const vencido = (biz) => sql(`with x as (insert into sponsorships (business_id, category_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew)
      values ('${biz}', '${CAT}', 'hzl', now() - interval '7 days 2 minutes', now() - interval '2 minutes', 'week', 'activo', ${SEMANA}, '${U}', '${PM}', true) returning id) select id from x`);

    console.log('1 · El banco pide autenticar la renovación: espera a la dueña, el panel lo dice, «Confirmar con mi banco» y se renueva con ese cobro');
    const S1 = vencido(N1);
    for (let i = 0; i < 6 && !PI(S1); i++) await barrer();
    const P1 = PI(S1);
    ok(!!P1 && ST(S1) === 'activo|' && INT(S1).startsWith('pending|authentication_required|'), `el barrido no lo termina: sigue vivo y la renovación en camino espera al banco (${INT(S1)})`);
    ok(sql(`select kind || '|' || status || '|' || business_id || '|' || user_id || '|' || (expires_at > now() + interval '11 hours') from payment_actions where pi = '${P1}'`) === `patrocinio|pendiente|${N1}|${U}|true`,
      'la verificación queda a nombre de la dueña que lo pagó (patrocinio, su negocio, 12 h)');
    ok(sql(`select count(*) from notifications where user_id = '${U}' and tpl = 'biz_patrocinio_verify' and href = '/pago/verificar?pi=${encodeURIComponent(P1)}'`) === '1'
      && sql(`select count(*) from notifications where user_id = '${U}' and tpl in ('biz_patrocinio_no_renovo', 'biz_patrocinio_termino')`) === '0', 'a la dueña le llega UN aviso con el enlace a la hoja; nada de «no se renovó»');
    const cuerpo = sql(`select body from notifications where user_id = '${U}' and tpl = 'biz_patrocinio_verify' order by id desc limit 1`);
    ok(cuerpo.includes(`se cobran ${usd(SEMANA)}`) && /en las próximas 1[12] horas/.test(cuerpo) && cuerpo.includes('mientras tanto no sales') && cuerpo.includes('no se cobra nada y el patrocinio no se renueva'), `el aviso: «${cuerpo.slice(0, 120)}…»`);
    await barrer();
    ok(sql(`select count(*) from notifications where user_id = '${U}' and tpl = 'biz_patrocinio_verify'`) === '1' && ST(S1) === 'activo|', 'otra vuelta del barrido: sigue esperando y no repite el aviso');
    for (const [w, p] of [[1360, p1360], [390, p390]]) {
      await p.goto(B + `/panel/${N1}/cobros/patrocinio`);
      ok(await espera(async () => (await texto(p)).includes('La renovación espera al banco')), `${w}: «La renovación espera al banco»`);
      const t = await texto(p);
      ok(t.includes('ESPERA AL BANCO') && t.includes(`Tu banco pide confirmar la renovación de ${usd(SEMANA)}`) && /Confírmala en las próximas 1[12] h y sales en Patrocinados hasta el/.test(t) && t.includes('Mientras tanto no sales'),
        `${w}: cuánto, en cuántas horas, hasta cuándo sale si la confirma y que mientras tanto no sale`);
      ok(!!(await vis(p.getByRole('button', { name: 'Confirmar con mi banco' }))) && !!(await vis(p.getByRole('button', { name: 'No renovar' }))) && !(await vis(p.getByRole('button', { name: /^Renovar otra semana/ }))) && !(await vis(p.getByRole('button', { name: 'Terminar antes' }))),
        `${w}: «Confirmar con mi banco» y «No renovar» (ni «Renovar otra semana» ni «Terminar antes»)`);
      await p.screenshot({ path: OUT + `pat9q3ds-espera-${w}.png`, fullPage: w < 600 });
    }
    // El Super Admin › Crecimiento › Patrocinios lo dice (espejo).
    const ad = await nueva(1360, 900, ADMIN);
    await ad.goto(B + '/admin/crecimiento?t=pat');
    ok(await espera(async () => (await texto(ad)).includes('renovación del patrocinio: espera que quien lo pagó la confirme con su banco')), 'Super Admin: «renovación del patrocinio: espera que quien lo pagó la confirme con su banco»');
    await ad.screenshot({ path: OUT + 'pat9q3ds-admin-1360.png', fullPage: true });
    // «Confirmar con mi banco» → la hoja de ESA verificación → el banco del simulador confirma.
    await clic(p390.getByRole('button', { name: 'Confirmar con mi banco' }));
    await p390.waitForURL(/\/pago\/verificar\?pi=/);
    ok(p390.url().endsWith(`/pago/verificar?pi=${encodeURIComponent(P1)}`), 'lleva a la hoja de ESA verificación (la del enlace del aviso)');
    const hoja = p390.locator('[data-pantalla="PAGO-3DS"]');
    ok(await espera(async () => (await texto(p390)).includes(`Para renovar tu patrocinio se cobran ${usd(SEMANA)}`)), 'la hoja dice de qué es y cuánto');
    ok((await texto(p390)).includes('Si no lo confirmas a tiempo, no se cobra nada y el patrocinio no se renueva.'), 'y lo que pasa si no lo confirma');
    await p390.screenshot({ path: OUT + 'pat9q3ds-hoja-390.png' });
    await clic(hoja.getByRole('button', { name: 'Confirmar con mi banco' }));
    ok(await espera(async () => (await texto(p390)).includes('Listo: tu banco lo confirmó') && (await texto(p390)).includes('La renovación de tu patrocinio quedó cobrada')), 'listo: la renovación quedó cobrada');
    await p390.screenshot({ path: OUT + 'pat9q3ds-listo-390.png', fullPage: true });
    ok(await espera(async () => ST(S1) === 'terminado|' && sql(`select count(*) from sponsorships where renewed_from = ${S1} and status = 'activo'`) === '1'), 'el patrocinio se renueva: el viejo termina y el nuevo sale');
    const S1b = sql(`select id from sponsorships where renewed_from = ${S1}`);
    ok(sql(`select count(*) || '|' || min(pi) || '|' || min(reason) || '|' || min(amount_cents) from sponsorship_payments where kind = 'negocio' and ref_id = ${S1b}`) === `1|${P1}|renovacion|${SEMANA}` && INT(S1) === `done||${P1}`,
      'un renglón en el libro con ESE cobro (la renovación, el precio de la semana) y la intención hecha con él');
    ok(sql(`select count(*) from notifications n join business_members m on m.user_id = n.user_id and m.business_id = '${N1}' where n.tpl = 'biz_patrocinio_renovado'`) === '1', 'el aviso «tu patrocinio se renovó», una vez');
    await p390.goto(B + `/panel/${N1}/cobros/patrocinio`);
    ok(await espera(async () => (await texto(p390)).includes('Ya sales en Patrocinados')), 'el panel vuelve a «Ya sales en Patrocinados»');
    await p390.screenshot({ path: OUT + 'pat9q3ds-renovado-390.png', fullPage: true });

    console.log('2 · Nadie la confirma a tiempo: no se renueva, no se cobró nada, y el panel lo dice');
    const S2 = vencido(N2);
    for (let i = 0; i < 6 && !PI(S2); i++) await barrer();
    const P2 = PI(S2);
    ok(!!P2 && ST(S2) === 'activo|', 'espera al banco');
    sql(`update payment_actions set expires_at = now() - interval '1 minute' where pi = '${P2}'`);
    for (let i = 0; i < 6 && ST(S2).startsWith('activo'); i++) await barrer();
    ok(ST(S2) === 'terminado|no se confirmó con tu banco a tiempo y no se cobró nada' && INT(S2).startsWith('failed|patrocinio_sin_verificar|') && sql(`select status from sim_intents where id = '${P2}'`) === 'canceled'
      && sql(`select count(*) from sponsorships where renewed_from = ${S2}`) === '0', 'vencida: no se renueva, su intento cancelado, nada nuevo');
    const nb = sql(`select body from notifications where user_id = '${U}' and tpl = 'biz_patrocinio_no_renovo' order by id desc limit 1`);
    ok(nb.includes('no se renovó: no se confirmó con tu banco a tiempo y no se cobró nada'), `el aviso «no se renovó» dice lo que pasó: «${nb.slice(0, 110)}…»`);
    for (const [w, p] of [[1360, p1360], [390, p390]]) {
      await p.goto(B + `/panel/${N2}/cobros/patrocinio`);
      ok(await espera(async () => (await texto(p)).includes('no se renovó: no se confirmó con el banco a tiempo, no se cobró nada')), `${w}: «Antes» dice que no se renovó y por qué`);
      await p.screenshot({ path: OUT + `pat9q3ds-vencida-${w}.png`, fullPage: w < 600 });
    }

    console.log('3 · «No renovar» mientras espera: se cierra en el acto');
    const S3 = vencido(N3);
    for (let i = 0; i < 6 && !PI(S3); i++) await barrer();
    const P3 = PI(S3);
    ok(!!P3 && ST(S3) === 'activo|', 'espera al banco');
    await p390.goto(B + `/panel/${N3}/cobros/patrocinio`);
    await clic(p390.getByRole('button', { name: 'No renovar' }));
    ok(await espera(async () => (await texto(p390)).includes('Si no la renuevas, no se cobra nada y el patrocinio termina.')), 'pide confirmarlo con lo que pasa');
    await p390.screenshot({ path: OUT + 'pat9q3ds-no-renovar-390.png', fullPage: true });
    await clic(p390.getByRole('button', { name: 'Sí, no renovar' }));
    ok(await espera(async () => (await texto(p390)).includes('Renovación apagada: no se cobró nada y el patrocinio no se renueva.')), 'la pantalla dice lo que pasó');
    ok(ST(S3) === 'terminado|apagaste la renovación antes de confirmarla con tu banco y no se cobró nada' && INT(S3).startsWith('failed|patrocinio_no_renueva|') && sql(`select status from sim_intents where id = '${P3}'`) === 'canceled',
      'se cerró en el acto: su intento cancelado, el patrocinio no se renueva');
    ok(!err.length, 'sin errores en las páginas: ' + (err.join(' · ') || 'ninguno'));
    console.log(`\npat9q3ds · ${n} comprobaciones en verde`);
  } finally {
    terminarVivos();
    for (const c of abiertas) await c.close().catch(() => {});
    await b.close();
  }
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
