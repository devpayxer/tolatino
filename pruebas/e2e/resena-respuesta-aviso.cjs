// COM-22 (24 dic) · El negocio responde una reseña y quien la escribió recibe un aviso (campana, y al teléfono si lo tiene encendido), uno por respuesta. En la app real:
//   1. la dueña responde en su panel: un aviso con el nombre del negocio, que abre «Tu reseña»; editar la respuesta no avisa otra vez;
//   2. «Respuesta a tus reseñas» apagado (Mi cuenta › Avisos): queda solo en la campana;
//   3. Doctores, y una reseña de algo delicado: el neutro, sin negocio y sin decir que es una reseña; una cuenta que se borra, nada;
//   4. en inglés.
// Uso: node pruebas/e2e/resena-respuesta-aviso.cjs [carpeta de capturas]. Con personas propias, que se quitan al final.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'), { execSync } = require('child_process');
const { telLibre } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, FOTOS = process.argv[2] || '';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const espera = async (f, ms = 15000) => { const t = Date.now(); for (;;) { const x = await f(); if (x || Date.now() - t > ms) return x; await new Promise((r) => setTimeout(r, 250)); } };
const visE = async (l) => (await espera(async () => { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); return null; })) ?? (() => { throw new Error('no visible: ' + l); })();
let n = 0, fallas = 0; const ok = (c, m) => { n++; if (c) console.log('  ✓', m); else { fallas++; console.log('  ✗', m); } };
const M = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, D = { viewport: { width: 1360, height: 900 } };

(async () => {
  const gente = [], duenos = [];
  const persona = (nombre, lang = 'es', prefs = '{"quiet": false}') => { const tel = telLibre(), id = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test, notif_prefs) values ('+1${tel}', now(), '${nombre}', 'Prueba', 'hzl', '${lang}', true, '${prefs}') returning id`); gente.push(id); return { tel, id }; };
  const DU = persona('Dueña'), COMIDA = 'sabor-dominicano';
  const SALUD = sql(`select b.id from businesses b join business_stats_cache s on s.business_id = b.id and s.plan = 'pro' where b.category_id = 'NEG-SALUD' and b.status = 'active' order by b.id limit 1`);
  for (const x of [COMIDA, SALUD]) duenos.push(sql(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ('${x}', '${DU.id}', 'staff', 'Dueña Prueba', 'active', '{all}') returning id`));
  const nombreDe = (x) => sql(`select name from businesses where id = '${x}'`);
  const resena = (neg, u, op = 'null') => sql(`insert into reviews (business_id, city_id, user_id, src, stars, body, operation_id) values ('${neg}', (select city_id from businesses where id = '${neg}'), '${u}', '${op === 'null' ? 'vis' : 'rsv'}', 4, 'Todo bien y a buen precio, regreso pronto con mi familia.', ${op}) returning id`);
  const avisos = (u) => sql(`select tpl || '|' || title || '|' || body || '|' || href || '|' || push_status || '|' || sms_status from notifications where user_id = '${u}' order by id`).split('\n').filter(Boolean);
  const b = await chromium.launch(), err = [];
  const abre = async (tel, o, lang) => { const c = await b.newContext(o); if (lang) await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); await entrar(p, tel); return p; };
  try {
    const d = await abre(DU.tel, D);
    const responder = async (neg, id, t = 'Gracias por venir, te esperamos pronto.') => { await d.goto(B + `/panel/${neg}/pagina/resenas?det=rev:${id}`); await (await visE(d.locator('textarea'))).fill(t); await (await visE(d.getByRole('button', { name: 'Publicar respuesta' }))).click(); return espera(() => sql(`select 1 from reviews where id = ${id} and reply is not null`)); };

    console.log('1 · La respuesta y su aviso');
    const A = persona('Ana'), ra = resena(COMIDA, A.id);
    ok(await responder(COMIDA, ra) === '1', 'la dueña responde en su panel');
    let a = await espera(() => (avisos(A.id).length ? avisos(A.id) : null)); console.log('   ', a);
    ok(a?.length === 1 && a[0] === `resena_resp|Respuesta a tu reseña|${nombreDe(COMIDA)} respondió tu reseña. Ábrela para leer la respuesta.|/n/${COMIDA}/resena/tuya|sin_app|no`, 'uno, con el nombre del negocio, sin SMS, y abre «Tu reseña»');
    await d.goto(B + `/panel/${COMIDA}/pagina/resenas?det=rev:${ra}`); await (await visE(d.locator('textarea'))).fill('Gracias por venir. Te esperamos el sábado.'); await (await visE(d.getByRole('button', { name: 'Guardar cambios' }))).click();
    ok(await espera(() => sql(`select reply_edits from reviews where id = ${ra}`) === '1'), 'la dueña edita la respuesta'); await new Promise((r) => setTimeout(r, 1500));
    ok(avisos(A.id).length === 1, 'editarla no avisa otra vez');
    for (const [v, o] of [['telefono', M], ['escritorio', D]]) {
      const p = await abre(A.tel, o); await p.goto(B + '/avisos'); const f = await visE(p.getByText(`${nombreDe(COMIDA)} respondió tu reseña`)); ok(!!f, `${v}: sale en la campana`);
      if (FOTOS) await p.screenshot({ path: `${FOTOS}/campana-${v}.png` });
      await f.click(); await p.waitForURL(/\/resena\/tuya/, { timeout: 30000 }).catch(() => undefined); ok(/\/resena\/tuya/.test(p.url()) && !!(await visE(p.getByText('Te esperamos el sábado.'))), `${v}: al tocarlo abre su reseña con la respuesta`);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${v}: sin scroll de lado`);
      await p.goto(B + '/cuenta/avisos'); const t = p.getByRole('switch', { name: 'Respuesta a tus reseñas' }); await (await visE(t)).scrollIntoViewIfNeeded(); if (FOTOS) await p.screenshot({ path: `${FOTOS}/interruptor-${v}.png` });
      if (v === 'telefono') { await (await visE(t)).click(); ok(await espera(() => sql(`select notif_prefs->>'res' from users where id = '${A.id}'`) === 'false'), 'el interruptor «Respuesta a tus reseñas» se apaga y se guarda'); }
      await p.context().close();
    }

    console.log('2 · Apagado');
    const Z = persona('Zoe', 'es', '{"quiet": false, "res": false}'), rz = resena(COMIDA, Z.id); await responder(COMIDA, rz); a = await espera(() => (avisos(Z.id).length ? avisos(Z.id) : null));
    ok(a?.length === 1 && a[0].endsWith('|apagado|no'), 'queda en la campana y no va al teléfono');

    console.log('3 · Lo delicado');
    const limpio = (x, neg) => /^sal_resena_resp\|/.test(x) && /To'Latino/.test(x.split('|')[2]) && !new RegExp(`${nombreDe(neg)}|reseña|review|\\{`, 'i').test(x.split('|').slice(1, 3).join(' '));
    const P = persona('Paz'), rp = resena(SALUD, P.id); await responder(SALUD, rp); a = await espera(() => (avisos(P.id).length ? avisos(P.id) : null)); console.log('   ', a);
    ok(a?.length === 1 && limpio(a[0], SALUD), 'Doctores: el neutro');
    ok(sql(`select push_private from notif_templates where key = 'sal_resena_resp'`) === 't', 'y al teléfono va como privado');
    const op = (u, det) => sql(`insert into operations (number, kind, business_id, user_id, city_id, status, pay_mode, client_key, details, scheduled_at, party_size) values ('ZR' || floor(random() * 1e8)::bigint, 'table', '${COMIDA}', '${u}', 'hzl', 'done', 'none', gen_random_uuid(), '${det}'::jsonb, now() - interval '1 day', 2) returning id`);
    const soloResena = (u) => avisos(u).filter((x) => /resena/.test(x));
    for (const [nom, det, neutro, que] of [['Olga', '{"neutro": true}', true, 'la de algo delicado en otro negocio: el neutro'], ['Nora', '{}', false, 'la de una reservación normal: el de siempre']]) {
      const u = persona(nom), r = resena(COMIDA, u.id, op(u.id, det)); await responder(COMIDA, r); a = await espera(() => (soloResena(u.id).length ? soloResena(u.id) : null));
      ok(a?.length === 1 && (neutro ? limpio(a[0], COMIDA) : a[0].startsWith('resena_resp|')), que);
    }
    const X = persona('Xiomara'), rx = resena(COMIDA, X.id); sql(`update users set delete_at = now() + interval '20 days' where id = '${X.id}'`); await responder(COMIDA, rx); await new Promise((r) => setTimeout(r, 1500)); ok(!avisos(X.id).length, 'a una cuenta que se está borrando, nada');

    console.log('4 · En inglés');
    const E = persona('Emma', 'en'), re = resena(COMIDA, E.id), E2 = persona('Eva', 'en'), rs = resena(SALUD, E2.id); await responder(COMIDA, re); await responder(SALUD, rs);
    a = await espera(() => (avisos(E.id).length && avisos(E2.id).length ? [avisos(E.id)[0], avisos(E2.id)[0]] : null)); console.log('   ', a);
    ok(a?.[0].startsWith(`resena_resp|Reply to your review|${nombreDe(COMIDA)} replied to your review.`) && limpio(a[1], SALUD) && a[1].includes('You have a reply'), 'los dos salen en su idioma');
    const pe = await abre(E.tel, M, 'en'); await pe.goto(B + '/cuenta/avisos'); ok(!!(await visE(pe.getByText('Replies to your reviews'))), 'y el interruptor también');
    ok(!err.length, `sin errores en la página ${err.join(' | ').slice(0, 200)}`);
  } catch (e) { fallas++; console.log('  ✗ se detuvo:', String(e.stack || e).slice(0, 900)); } finally {
    await b.close(); const G = gente.map((x) => `'${x}'`).join(',');
    sql(`set session_replication_role = replica; delete from business_members where id in (${duenos.map((x) => `'${x}'`).join(',')}); delete from review_reply_history where review_id in (select id from reviews where user_id in (${G})); delete from reviews where user_id in (${G}); update notifications set read_at = coalesce(read_at, now()) where user_id in (${G}); update sessions set signed_out_at = now() where user_id in (${G}) and signed_out_at is null;`);
  }
  console.log(fallas ? `\n✗ ${fallas} de ${n}` : `\nOK (${n} comprobaciones)`); process.exit(fallas ? 1 : 0);
})();
