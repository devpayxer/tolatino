// 24 dic (S-113) · Colas › Cambios sensibles › Fusionar cuentas: lo que impide unir dos cuentas se lee en la hoja (en cuál, qué hay, qué hacer y qué decirle a la persona), en teléfono y en
// computadora; quien no ve una sección lee solo a quién pedírselo; al aplicarla el servidor tampoco sigue; ya resuelto, se une. Las reglas, una a una: fusion-impide.cjs.
// Precondiciones propias: dos cuentas nuevas (teléfonos 555 libres), Beto del equipo (equipo()). Nada depende de otra prueba.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const { entrarComo, telLibre, equipo } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = ENT.OUT, ADM = '5705550199', BETO = '5705550188';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -v ON_ERROR_STOP=1 -U tolatino -d tolatino -At`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const uid = (t) => sql(`select id from users where phone = '+1${t}'`);
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const espera = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 300)); } return false; };
const contiene = (p, x) => espera(async () => (await texto(p)).includes(x));
const t = (p, x) => p.getByText(x, { exact: true }).last();
const RUN = Date.now().toString(36), NOM = `Impide${RUN.slice(-5)}`;
const PUERTA = 'La cuenta que se va trabaja en la puerta de un negocio.', REPARTO = 'La cuenta que queda está suspendida o baneada como repartidora.', DILE = 'No se pueden unir ahora; escríbenos';

(async () => {
  equipo(BETO);
  const ADMID = uid(ADM), BID = uid(BETO), V = telLibre(), Q = telLibre();
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${V}', now(), '${NOM}', 'Uno', 'hzl', true), ('+1${Q}', now(), 'Rosa', 'Dos', 'hzl', true)`);
  const U = uid(V), H = uid(Q), NEG = sql(`select id from businesses where city_id = 'hzl' and status = 'active' order by id limit 1`), rol = sql(`select role from staff_members where user_id = '${BID}'`);
  const b = await chromium.launch();
  try {
    const pt = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage(); await entrarComo(pt, BETO);
    const pe = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage(); await entrarComo(pe, BETO);
    sql(`insert into door_staff (business_id, city_id, display_name, phone_enc, phone_hash, phone_last4, invite_code, invite_expires_at) values ('${NEG}', 'hzl', 'Prueba', '\\x00', md5('${RUN}') || md5('${RUN}b'), '0000', 'ABCDEF', now() + interval '1 day')`);
    sql(`update door_staff set status = 'active', user_id = '${U}', accepted_at = now(), invite_code = null where phone_hash = md5('${RUN}') || md5('${RUN}b')`);
    sql(`insert into driver_sanctions (user_id, city_id, kind, until, reason, by_user) values ('${H}', 'hzl', 'suspension', now() + interval '7 days', 'Prueba', '${ADMID}')`);

    console.log('0 · Al pedirla ya lo dice, y la negativa queda en la auditoría');
    await pe.goto(B + `/admin/usuarios/${U}?tab=privacidad`); await t(pe, 'Fusionar con otra cuenta').click(); await pe.locator('input[aria-label^="TELÉFONO DE LA OTRA CUENTA"]').fill(Q); await pe.locator('textarea').last().fill(`Prueba ${RUN}`); await t(pe, 'Enviar a la cola').click();
    ok(await contiene(pe, 'No se pueden unir todavía.') && (await texto(pe)).includes(PUERTA) && (await texto(pe)).includes(REPARTO) && sql(`select count(*) from sensitive_changes where target_id = '${U}'`) === '0', 'dice las dos cosas y no llega a la cola');
    ok(await espera(async () => sql(`select count(*) from audit_entries where action = 'usuario.fusion.negada' and target_id = '${U}' and after->>'hacia' = '${H}' and actor_id = '${BID}'`) === '1'), 'y queda quién lo pidió y hacia cuál');
    sql(`insert into sensitive_changes (type, target_kind, target_id, city_id, payload, requested_by, reason) values ('mergeUser', 'user', '${U}', 'hzl', jsonb_build_object('into', '${H}'), '${ADMID}', 'Prueba ${RUN}')`);
    sql(`insert into queue_items (queue, subject_kind, subject_id, city_id, priority) select 'cambio', 'sensitive_change', id::text, 'hzl', 'normal' from sensitive_changes where target_id = '${U}'`);

    console.log('1 · La hoja dice en cuál cuenta, qué hay y qué hacer');
    await pt.goto(B + '/admin/colas?cola=cambio'); await pt.locator(`text=/Fusionar cuentas · ${NOM}/`).first().click(); await pt.waitForURL(/caso=/); const URLC = pt.url();
    for (const [p, nom] of [[pt, '390'], [pe, '1360']]) {
      await p.goto(URLC); await contiene(p, REPARTO); const x = await texto(p);
      ok(/FALTA RESOLVER ANTES DE FUSIONAR/i.test(x) && x.includes(PUERTA) && x.includes('El negocio la quita de Puerta') && x.includes(REPARTO) && x.includes(DILE), `las dos cosas, y qué decirle a la persona (${nom})`);
      await p.getByText(DILE).first().evaluate((x) => x.scrollIntoView({ block: 'center' })); await p.screenshot({ path: OUT + `fusi-hoja-${nom}.png` });
    }
    // La misma hoja en inglés.
    for (const [ancho, alto, movil] of [[390, 844, true], [1360, 900, false]]) {
      const cx = await b.newContext({ viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil }), p = await cx.newPage(); await entrarComo(p, BETO);
      await cx.addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await p.goto(URLC);
      ok(await contiene(p, 'is suspended or banned as a courier') && /TO RESOLVE BEFORE MERGING/i.test(await texto(p)) && (await texto(p)).includes('works the door for a business') && (await texto(p)).includes('They can’t be merged right now; write to us'), `en inglés dice lo mismo (${ancho})`);
      await p.getByText(/They can’t be merged right now/).first().evaluate((x) => x.scrollIntoView({ block: 'center' })); await p.screenshot({ path: OUT + `fusi-hoja-en-${ancho}.png` }); await cx.close();
    }
    const aplicar = async (p) => { await p.goto(URLC); await t(p, 'Aplicar cambio').click(); await p.locator('textarea').last().fill(`Prueba ${RUN}`); await t(p, 'Aplicar').click(); };

    console.log('2 · Al aplicarla se vuelve a mirar');
    await aplicar(pe); ok(await contiene(pe, 'No se pueden unir todavía.'), 'lo dice con el detalle');
    ok(sql(`select status from users where id = '${U}'`) === 'active' && sql(`select count(*) from account_merges where from_user_id = '${U}'`) === '0', 'la cuenta sigue activa y no se unieron');

    console.log('3 · Quien no ve la sección no lee el detalle');
    sql(`insert into blocked_devices (device, user_id, reason, by_staff) values (gen_random_uuid(), '${H}', 'Prueba', '${ADMID}')`);
    await pe.goto(URLC); ok(await contiene(pe, 'tiene un dispositivo bloqueado o el alcohol en pausa'), 'un Admin lee el detalle');
    sql(`update staff_members set role = 'soporte' where user_id = '${BID}'`);
    try { await pe.goto(URLC); ok(await contiene(pe, ' tiene algo por resolver.') && !(await texto(pe)).includes('dispositivo bloqueado') && /Lo ve quien tiene acceso a Confianza y seguridad: pídeselo/.test(await texto(pe)) && (await texto(pe)).includes(REPARTO), 'Soporte lee a quién pedírselo, y lo de Repartidores completo'); }
    finally { sql(`update staff_members set role = '${rol}' where user_id = '${BID}'`); }

    console.log('4 · Resuelto, se unen');
    sql(`update door_staff set status = 'removed', removed_at = now() where user_id = '${U}'`); sql(`update driver_sanctions set lifted_at = now(), lifted_by = '${ADMID}' where user_id = '${H}'`); sql(`update blocked_devices set lifted_at = now(), lifted_by = '${ADMID}' where user_id = '${H}'`);
    await pe.goto(URLC); await contiene(pe, 'Nada: esta cuenta no tiene nada que mover.'); ok(!/FALTA RESOLVER/i.test(await texto(pe)), 'la hoja ya no pide nada');
    await aplicar(pe); ok(await espera(async () => sql(`select status from users where id = '${U}'`) === 'merged'), 'la cuenta queda unida');
    ok(sql(`select user_id || status from door_staff where user_id in ('${U}', '${H}')`) === `${U}removed`, 'y la puerta que se quitó no vuelve');
    console.log(`\n✓ fusion-impide-ui: ${n} comprobaciones en verde`);
  } finally {
    await b.close();
    sql(`update queue_items set status = 'decided' where queue = 'cambio' and status = 'open' and subject_id in (select id::text from sensitive_changes where target_id = '${U}')`);
  }
})().catch((e) => { console.error(e); process.exit(1); });
