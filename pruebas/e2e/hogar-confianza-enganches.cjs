// 23 dic (Hogar H-3) · Confianza y «No me siento seguro» ya puestas en su sitio, en teléfono y computadora: la ficha (Pro y Free; otra categoría, no), la cita de quien la
// pidió, la cita en el panel y el 360 del Super Admin (retirar con motivo, y vuelve a poder declararse). A la otra parte nunca se le dice que alguien reportó.
// Uso: node pruebas/e2e/hogar-confianza-enganches.cjs (con el servidor de pruebas/servir/servir.sh). Al terminar, el negocio queda como estaba.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { sql, telLibre, equipo } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, DUENO = '5705550222', NEG = 'plomeria-rodriguez', SEG = '[data-screen-label="Cita · no me siento seguro"]', TARJ = '[data-screen-label="Resumen · confianza"]';
const CAP = process.env.CAP_DIR || path.join(ENT.S, 'cap'); fs.mkdirSync(CAP, { recursive: true });
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba ?? a.codigo }); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t) => espera(async () => (await texto(p)).includes(t));
const limpia = () => sql(`delete from business_declarations where business_id = '${NEG}'; delete from work_warranties where business_id = '${NEG}'`);
const DISP = [['tel', { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['esc', { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 }]];

(async () => {
  const nav = await chromium.launch(), ops = [], subs = sql(`select array_to_json(subcategory_ids) from businesses where id = '${NEG}'`), plan = sql(`select plan from business_stats_cache where business_id = '${NEG}'`);
  equipo('5705550693');
  try {
    sql(`update businesses set subcategory_ids = array['NEG-HOGAR-02','NEG-HOGAR-01'] where id = '${NEG}'`);
    for (const [d, o] of DISP) {
      limpia();
      const foto = async (p, k, sel) => { if (sel) await p.locator(sel).first().evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(400); await p.screenshot({ path: path.join(CAP, `h3-${d}-${k}.png`) }); };
      const visible = (p, s) => p.locator(s).filter({ visible: true });
      // ── La ficha ──
      const c1 = await nav.newContext({ ...o, locale: 'es-US' }), p = await c1.newPage(), errores = []; p.on('pageerror', (e) => errores.push(String(e.message || e)));
      await p.goto(`${B}/n/${NEG}`); await p.waitForTimeout(800); ok(await p.locator(TARJ).count() === 0, `${d}: ficha sin nada declarado, sin tarjeta (un dato que falta se omite)`);
      sql(`insert into business_declarations (business_id, city_id, class, state, status, number, declared_by) select '${NEG}', city_id, 'seguro_responsabilidad', 'PA', 'on', 'POL-SECRETA-77', (select user_id from business_members where business_id = '${NEG}' and kind = 'owner' limit 1) from businesses where id = '${NEG}'`);
      sql(`insert into work_warranties (business_id, city_id, months, covers, excludes, updated_by) select '${NEG}', city_id, 12, '{mano_obra}', '{}', (select user_id from business_members where business_id = '${NEG}' and kind = 'owner' limit 1) from businesses where id = '${NEG}'`);
      for (const pl of ['pro', 'free']) {
        sql(`update business_stats_cache set plan = '${pl}' where business_id = '${NEG}'`); await p.goto(`${B}/n/${NEG}`); await visible(p, TARJ).first().waitFor({ timeout: 15000 });
        const t = (await visible(p, TARJ).first().innerText()).replace(/\s+/g, ' ');
        ok(await visible(p, TARJ).count() === 1 && /Garantía del trabajo: 1 año/.test(t) && /Declarado por el negocio/.test(t) && !/Verificad/.test(t), `${d}: ficha ${pl}: una tarjeta, con su garantía y su seguro como declarado`);
        ok(!(await texto(p)).includes('Pagas en el local'), `${d}: ficha ${pl}: no manda a pagar a un local`); if (pl === 'free') ok(await contiene(p, 'Pagas al terminar la visita.'), `${d}: y dice cuándo se paga`);
        ok(!(await p.content()).includes('POL-SECRETA-77'), `${d}: ficha ${pl}: el número de la póliza no sale ni en los datos de la página`); await foto(p, `ficha-${pl}`, `${TARJ}:visible`);
      }
      sql(`update business_stats_cache set plan = '${plan}' where business_id = '${NEG}'`);
      // ── La cita de quien la pidió ──
      const T = telLibre(), U = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${T}', now(), 'Rosa', 'Visita', 'hzl', 'es', true) returning id`).split('\n')[0];
      const cita = (rubro, cuando, det) => { const num = `C-${String(Math.floor(Math.random() * 9e6) + 1e6)}`;
        ops.push(sql(`insert into operations (number, client_key, is_test, duration_min, pay_mode, business_id, user_id, city_id, kind, status, status_detail, scheduled_at, details, total_cents) values ('${num}', gen_random_uuid(), true, 60, 'local', '${NEG}', '${U}', 'hzl', 'appointment', 'confirmed', ${det}, ${cuando}, jsonb_build_object('rubro', '${rubro}', 'svc', '{"es":"Destape de drenaje","en":"Drain cleaning"}'::jsonb), 18500) returning id`).split('\n')[0]); return num; };
      await entrar(p, T);
      const lejos = cita('hogar', `now() + interval '5 days'`, 'null'), auto = cita('auto', `now() + interval '10 minutes'`, `'road'`), viva = cita('hogar', `now() + interval '10 minutes'`, `'road'`);
      for (const [num, q] of [[lejos, 'faltan 5 días'], [auto, 'no es de Hogar']]) { await p.goto(`${B}/cita/${num}`); await p.waitForTimeout(800); ok(await p.locator(SEG).count() === 0, `${d}: la cita que ${q} no enseña «No me siento seguro»`); }
      await p.goto(`${B}/cita/${viva}`); await visible(p, SEG).first().waitFor({ timeout: 15000 }); await foto(p, 'cita', `${SEG}:visible`);
      const dirN = sql(`select coalesce(address, '') from businesses where id = '${NEG}'`), tc = await texto(p);
      ok(dirN.length > 5 && !(await p.content()).toUpperCase().includes(dirN.toUpperCase()) && tc.includes('En tu casa') && await p.locator('[data-dir-negocio]').count() === 0, `${d}: en la visita a domicilio no sale la dirección del negocio, ni en los datos de la página`);
      await visible(p, SEG).first().click(); ok(await contiene(p, 'Llamar al 911') && await p.locator('a[href="tel:911"]').count() > 0, `${d}: primero, el 911`); await foto(p, 'cita-hoja');
      await p.getByRole('button', { name: 'Avisar a To’Latino' }).click();
      ok(await espera(() => sql(`select count(*) from safety_reports r join operations o on o.id = r.operation_id where o.number = '${viva}' and r.side = 'client'`) === '1'), `${d}: un toque abre el caso, sin escribir`); await foto(p, 'cita-avisado');
      ok(sql(`select (s.operation_id = o.id and s.city_id = o.city_id)::text from support_cases s join safety_reports r on r.support_case_id = s.id join operations o on o.id = r.operation_id where o.number = '${viva}'`) === 'true', `${d}: el caso lleva la visita y es de su ciudad`);
      ok(sql(`select count(*) from support_cases s join safety_reports r on r.support_case_id = s.id join operations o on o.id = r.operation_id where o.number = '${viva}' and s.business_id is null`) === '1', `${d}: el caso no lleva el negocio`);
      // ── El panel: quien atiende también lo tiene, y no se entera del otro ──
      const c2 = await nav.newContext({ ...o, locale: 'es-US' }), q = await c2.newPage(); await entrar(q, DUENO);
      await q.goto(`${B}/panel/${NEG}/hoy?det=cita:${viva}`); await visible(q, SEG).first().waitFor({ timeout: 15000 });
      const caso = sql(`select s.number from support_cases s join safety_reports r on r.support_case_id = s.id join operations o on o.id = r.operation_id where o.number = '${viva}'`);
      ok(!!caso && !(await q.content()).includes(caso), `${d}: el panel tiene el botón y no dice que la otra persona avisó`); await foto(q, 'panel-cita', `${SEG}:visible`);
      await q.goto(`${B}/panel/${NEG}/hoy?det=cita:${lejos}`); await q.waitForTimeout(800); ok(await q.locator(SEG).count() === 0, `${d}: en el panel, tampoco sale antes de tiempo`);
      // ── El 360 del Super Admin: Ana retira y devuelve; Solo lectura, no ──
      const c3 = await nav.newContext({ ...o, locale: 'es-US' }), a = await c3.newPage(); await entrar(a, '5705550199');
      await a.goto(`${B}/admin/negocios/${NEG}?tab=confianza`); ok(await contiene(a, 'LO QUE DECLARA') && await contiene(a, 'POL-SECRETA-77'), `${d}: 360 › Confianza: lo que declara, con su número`); await foto(a, '360');
      await a.getByRole('button', { name: 'Retirar', exact: true }).first().click(); await a.getByText('El documento no coincide con el negocio').first().click(); await a.getByRole('button', { name: 'Retirar', exact: true }).last().click();
      ok(await espera(() => sql(`select status from business_declarations where business_id = '${NEG}'`) === 'removed'), `${d}: retirada, con motivo`);
      ok(await contiene(a, 'retiró una declaración de'), `${d}: y el historial lo dice con palabras`);
      await p.goto(`${B}/n/${NEG}`); await p.waitForTimeout(800); ok(!(await texto(p)).includes('Declarado por el negocio'), `${d}: deja de salir en la ficha`);
      await a.getByRole('button', { name: 'Permitir otra vez', exact: true }).first().click(); await a.getByRole('textbox').last().fill('Mandó la póliza al día'); await a.getByRole('button', { name: 'Permitir', exact: true }).last().click();
      ok(await espera(() => sql(`select status from business_declarations where business_id = '${NEG}'`) === 'withdrawn'), `${d}: «Permitir otra vez» no la declara por el negocio`);
      const c4 = await nav.newContext({ ...o, locale: 'es-US' }), l = await c4.newPage(); sql(`update business_declarations set status = 'on' where business_id = '${NEG}'`); await entrar(l, '5705550693');
      await l.goto(`${B}/admin/negocios/${NEG}?tab=confianza`); ok(await contiene(l, 'LO QUE DECLARA') && await l.getByRole('button', { name: 'Retirar', exact: true }).count() === 0, `${d}: Solo lectura lo ve y no lo puede retirar`);
      ok(!errores.length, `${d}: sin errores en la página ${errores.join(' | ').slice(0, 200)}`);
      // ── Quien es del equipo y ES la otra parte no ve el aviso: ni en Soporte, ni por su número, ni en Colas ──
      const cola = sql(`select q.id from queue_items q join support_cases s on q.subject_id = s.id::text where q.queue = 'ticket' and s.number = '${caso}'`);
      // El registro no dice de qué caso es cada aviso (S-73): se ve el de este caso si hay más avisos de seguridad que los de otros casos entre los 40 últimos.
      const ajenos = () => Number(sql(`select count(*) from (select tpl from notifications where ref_id is distinct from '${caso}' order by id desc limit 40) x where tpl = 'sop_seguridad'`));
      const ve = async (pg) => { const r = []; await pg.goto(`${B}/admin/soporte?q=${caso}`); await pg.waitForTimeout(900); r.push(await pg.locator(`[data-tk="${caso}"]`).count() > 0 || (await texto(pg)).includes(caso)); for (const u of [`soporte?caso=${caso}`, `colas?caso=${cola}`]) { await pg.goto(`${B}/admin/${u}`); await pg.waitForTimeout(900); r.push((await pg.content()).includes('en la visita ' + viva) || (await texto(pg)).includes(caso)); } await pg.goto(`${B}/admin/notificaciones?tab=log`); await pg.waitForTimeout(900); r.push((await texto(pg)).includes(caso) || (await texto(pg)).split('Alguien no se siente seguro').length - 1 > ajenos()); return r; };
      const vA = (await ve(a)).join(); ok(vA === 'true,true,true,true', `${d}: el equipo sí ve el aviso en Soporte, por su número, en Colas y en el registro de avisos (${vA})`);
      const llamados = sql(`select cardinality(s.staff_ids) || ' ' || (select count(*) from notifications n where n.tpl = 'sop_seguridad' and n.ref_id = '${caso}') from safety_pages s join support_cases c on c.id = s.support_case_id where c.number = '${caso}' and s.round = 1`).split(' ').map(Number);
      ok(llamados[0] >= 1 && llamados[0] === llamados[1], `${d}: al tocarlo sonó en el momento a quien puede atender (${llamados[1]})`);
      // La guardia, en Soporte: entrar y salir.
      await a.goto(`${B}/admin/soporte`); await visible(a, '[role=button]:has-text("Ponerme de guardia")').first().click(); await visible(a, '[role=button]:has-text("Salir de la guardia")').first().waitFor({ timeout: 15000 });
      ok((await texto(a)).includes('De guardia para avisos de seguridad'), `${d}: se pone de guardia desde Soporte y la pantalla dice quién está`); await foto(a, 'guardia', '[role=button]:has-text("Salir de la guardia"):visible');
      await visible(a, '[role=button]:has-text("Salir de la guardia")').first().click(); await visible(a, '[role=button]:has-text("Ponerme de guardia")').first().waitFor({ timeout: 15000 });
      ok((await texto(a)).includes('Nadie está de guardia'), `${d}: y sale; sin nadie, avisa que suena a todos`);
      const du = sql(`select id from users where phone = '+1${DUENO}'`), dm = sql(`select id from business_members where business_id = '${NEG}' and kind = 'owner'`);
      const parte = (quien) => sql(`update business_members set user_id = (select id from users where phone = '+1${quien}') where id = '${dm}'`);
      try { parte('5705550199'); const v = await ve(a); ok(v.join() === 'false,false,false,false', `${d}: si esa persona del equipo es del negocio de la visita, no lo ve en ninguno de los cuatro (${v})`); }
      finally { sql(`update business_members set user_id = '${du}' where id = '${dm}'`); }
      for (const c of [c1, c2, c3, c4]) await c.close();
    }
    console.log(`HOGAR-CONFIANZA-ENGANCHES: TODO VERDE (${n})`);
  } finally {
    limpia(); sql(`update business_stats_cache set plan = '${plan}' where business_id = '${NEG}'`); sql(`update businesses set subcategory_ids = array(select jsonb_array_elements_text('${subs}'::jsonb)) where id = '${NEG}'`);
    for (const o of ops) sql(`update operations set status = 'cancelled' where id = ${o}`); await nav.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
