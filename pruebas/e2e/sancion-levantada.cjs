// 23 dic (ADM-4, TAR-3, TAR-4, ADM-2) · Levantar una sanción desde Usuarios 360° de punta a punta, y los otros caminos que devuelven algo apelado. A 390 y a 1360, en ES y EN:
//  1 · Suspendida que apeló: OTRA persona, la misma que sancionó, la levanta en el 360° → cuenta activa, apelación «levantada» (sin firma de quien sancionó), caso cerrado, UN aviso y auditoría.
//  2 · «Mantener» lo ya levantado: la pantalla no lo ofrece, el servidor lo rechaza en palabras y la base también. Lo mismo con una sanción que terminó sola.
//  3 · El aviso abre su pantalla en ES y en EN (el motivo de plantilla, en su idioma); otra persona no la ve y no puede apelar lo ya levantado.
//  4 · Sin apelación: «Levantamos tu sanción», una vez, y el aviso viejo «Recibiste una sanción» abre y dice que ya se levantó.
//  5 · Con otra sanción viva, aceptar la apelación de una deja la cuenta con la que queda.
//  6 · «Se queda» de una publicación que se ocultó sola y se había apelado cierra esa apelación. El aviso de auto-ocultar no lleva dos puntos ni {motivo}.
//  7 · Seguridad · S-66 (pantalla y base).  8 · Un silencio no baja una cuenta suspendida.
//  9 · Al borrarse la cuenta, su apelación abierta se cierra sin decidir y su caso sale de la cola.
//  10 · Una sanción levantada antes de hoy guarda una nota del equipo: la persona no la ve (ni en su aviso ni en sus datos). La de ahora, sí.  11 · Organizador: «Permitir publicar» cierra su
//  apelación, y el aviso del bloqueo se abre a su dueño, haya apelado o no.
// Precondiciones propias (existenciaPropia): teléfonos 555 libres de esta corrida; todo lo que crea se cierra al terminar.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const crypto = require('crypto');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B, OUT = ENT.OUT;
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const sqlErr = (q) => { try { sql(q); return ''; } catch (e) { return String(e.stderr || e.message); } };
const api = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json()) }; }, [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); return api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await dormir(250); } throw new Error('no visible: ' + l); };
const espera = async (f, v, veces = 60) => { for (let i = 0; i < veces; i++) { if (f() === v) return v; await dormir(250); } return f(); };
const cuerpo = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = async (p, t, veces = 40) => { for (let i = 0; i < veces; i++) { if ((await cuerpo(p)).includes(t)) return true; await dormir(250); } return false; };
const sinScroll = async (p, m) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'sin scroll de lado · ' + m);
const M = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, D = { viewport: { width: 1360, height: 900 } };
const ID = crypto.randomBytes(3).toString('hex'), ADM = '5705550199', ADM2 = '5705550188', LEV = 'Tenía razón: no rompe las reglas', LEV_EN = "They were right: it doesn't break the rules";

(async () => {
  require('../lib/negocio-nuevo.cjs').equipo(ADM2);
  sql(`delete from otp_codes where phone like '+1570555%' and created_at > now() - interval '3 hours'`);
  const b = await chromium.launch(), SA = sql(`select id from users where phone = '+1${ADM}'`), SB = sql(`select id from users where phone = '+1${ADM2}'`);
  const TEL = {}, U = {};
  for (const [k, nom, lang] of [['ana', 'Ana', 'es'], ['bea', 'Bea', 'es'], ['cora', 'Cora', 'en'], ['dora', 'Dora', 'es']]) {
    TEL[k] = telefonoLibre('5705553');
    U[k] = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test, notif_prefs) values ('+1${TEL[k]}', now(), '${nom}', 'Levanta${ID}', 'hzl', '${lang}', true, '{"quiet": false}'::jsonb) returning id`).split('\n')[0];
  }
  const TODAS = Object.values(U).map((x) => `'${x}'`).join(', ');
  const sancion = (uid, kind, dias, motivo = 'Reincidente') => {
    const s = sql(`insert into sanctions (target_kind, target_id, city_id, kind, reason, by_staff, ends_at) values ('user', '${uid}', 'hzl', '${kind}', '${motivo}', '${SA}', ${dias ? `now() + interval '${dias} days'` : 'null'}) returning id`).split('\n')[0];
    const est = { mute7: 'muted', susp14: 'suspended', ban: 'banned' }[kind];
    if (est) sql(`update users set status = '${est}', status_until = ${dias ? `now() + interval '${dias} days'` : 'null'}, status_reason = '${motivo}' where id = '${uid}'`);
    return s;
  };
  const apela = (uid, k, tid) => {
    const a = sql(`insert into appeals (user_id, target_kind, target_id, text) values ('${uid}', '${k}', '${tid}', 'Pido que lo revisen otra vez, fue un malentendido ${ID}') returning id`).split('\n')[0];
    return { id: a, num: sql(`select number from appeals where id = ${a}`), q: sql(`insert into queue_items (queue, subject_kind, subject_id, city_id, priority) values ('apel', 'appeal', '${a}', 'hzl', 'normal') returning id`).split('\n')[0] };
  };
  const levantar360 = async (p, uid) => {
    await p.goto(`${B}/admin/usuarios/${uid}`);
    await clic(p.getByRole('button', { name: 'Levantar' }));
    ok(await contiene(p, 'La persona recibe el motivo.'), 'la hoja dice que la persona recibe el motivo');
    await clic(p.getByText(LEV, { exact: true })); await clic(p.getByText('Confirmar', { exact: true }));
  };
  const avisos = (uid, tpl) => sql(`select count(*) from notifications where user_id = '${uid}' and tpl = '${tpl}'`);
  let post = null, post7 = null, neg11 = null;
  try {
    const adA = await (await b.newContext(D)).newPage(), adB = await (await b.newContext(D)).newPage();
    ok((await entrar(adA, ADM)).ok === true && (await entrar(adB, ADM2)).ok === true, 'entran las dos personas del equipo');

    // ── 1 · Con apelación abierta: la levanta quien sancionó ──
    const S1 = sancion(U.ana, 'susp14', 14), A1 = apela(U.ana, 'sanction', S1);
    await adB.goto(`${B}/admin/colas?caso=${A1.q}`); // la otra persona ya tiene el caso abierto en su pantalla, con «Mantener»
    ok(await contiene(adB, 'LO QUE ESCRIBIÓ') && !!(await vis(adB.getByRole('button', { name: 'Mantener' }))), 'la otra persona ve la apelación con «Mantener»');
    await clic(adB.getByRole('button', { name: 'Mantener' })); await clic(adB.getByText('La evidencia lo sostiene', { exact: true })); // y se queda a punto de confirmar
    await levantar360(adA, U.ana);
    ok(await espera(() => sql(`select status from users where id = '${U.ana}'`), 'active') === 'active' && sql(`select lifted_by = '${SA}' from sanctions where id = ${S1}`) === 't', 'la cuenta vuelve a activa y queda quién la levantó');
    ok(sql(`select status || ':' || coalesce(decided_by::text, 'nadie') || ':' || decision_reason from appeals where id = ${A1.id}`) === `lifted:nadie:${LEV}`, 'la apelación queda aceptada, sin la firma de quien sancionó');
    ok(sql(`select status || ':' || decision from queue_items where id = ${A1.q}`) === 'decided:lifted', 'su caso sale de la cola');
    ok(sql(`select count(*) from audit_entries where action = 'apelacion.levantar' and target_id = '${A1.num}' and actor_id = '${SA}'`) === '1' && sql(`select count(*) from audit_entries where action = 'usuario.levantar' and target_id = '${U.ana}'`) === '1', 'auditoría de las dos cosas');
    ok(await espera(() => avisos(U.ana, 'apel_lifted'), '1') === '1' && avisos(U.ana, 'sancion_levantada') === '0', 'UN aviso: la respuesta a su apelación');
    const N1 = sql(`select href || '|' || body from notifications where user_id = '${U.ana}' and tpl = 'apel_lifted'`);
    ok(N1.startsWith(`/cuenta/moderacion?k=sanction&id=${S1}|`) && N1.includes(A1.num) && !N1.includes('..'), 'el aviso abre su pantalla');

    // ── 2 · «Mantener» lo ya levantado ──
    await clic(adB.getByRole('button', { name: 'Mantener' }));
    ok(await contiene(adB, 'Este caso ya se decidió.'), 'con la pantalla vieja: el servidor lo rechaza en palabras');
    ok(sql(`select status from appeals where id = ${A1.id}`) === 'lifted' && avisos(U.ana, 'apel_upheld') === '0', 'no cambió nada ni avisó');
    const S2 = sancion(U.bea, 'mute7', 7), A2 = apela(U.bea, 'sanction', S2);
    await adB.goto(`${B}/admin/colas?caso=${A2.q}`); await contiene(adB, 'LO QUE ESCRIBIÓ');
    sql(`update sanctions set starts_at = now() - interval '8 days', ends_at = now() - interval '1 minute' where id = ${S2}`);
    await clic(adB.getByRole('button', { name: 'Mantener' })); await clic(adB.getByText('La evidencia lo sostiene', { exact: true })); await clic(adB.getByRole('button', { name: 'Mantener' }));
    ok(await contiene(adB, 'no se puede mantener. Ciérrala con «Levantar».'), 'una que terminó sola: el servidor tampoco la mantiene y lo dice');
    ok(sqlErr(`update appeals set status = 'upheld', decided_by = '${SB}', decision_reason = 'x' where id = ${A2.id}`).includes('ya volvió'), 'la base tampoco');
    await adB.goto(`${B}/admin/colas?caso=${A2.q}`);
    ok(await contiene(adB, 'Esta sanción ya se levantó o ya terminó') && !(await vis(adB.getByRole('button', { name: 'Mantener' }))) && !!(await vis(adB.getByRole('button', { name: 'Levantar' }))), 'la pantalla lo dice y solo deja «Levantar»');
    await adB.screenshot({ path: OUT + 'sanlev-colas-d.png', fullPage: true });
    ok(sqlErr(`update appeals set status = 'lifted', decided_by = null, decision_reason = 'x' where id = (select id from appeals where status = 'open' and id = ${apela(U.dora, 'sanction', sancion(U.dora, 'mute7', 7)).id})`).includes('dice quién la tomó'), 'sin decidor no se cierra una sanción que sigue viva');

    // ── 3 · El aviso abre, en ES y en EN; otra persona no la ve ──
    const pa = await (await b.newContext(M)).newPage(); ok((await entrar(pa, TEL.ana)).ok === true, 'Ana vuelve a entrar');
    await pa.goto(`${B}/cuenta/moderacion?k=sanction&id=${S1}`);
    ok(await contiene(pa, 'Tenías razón: lo devolvimos.') && await contiene(pa, 'Levantamos esta sanción') && await contiene(pa, LEV), 'ES: su apelación con «Tenías razón»');
    await sinScroll(pa, 'aviso levantado a 390'); await pa.screenshot({ path: OUT + 'sanlev-aviso-es-m.png', fullPage: true });
    await pa.goto(`${B}/cuenta/moderacion`); await clic(pa.getByText(`${A1.num} · sanción`)); await pa.waitForURL(/k=sanction/); ok(await contiene(pa, 'Tenías razón: lo devolvimos.'), 'también se abre desde «Apelaciones decididas»');
    await pa.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
    await pa.goto(`${B}/cuenta/moderacion?k=sanction&id=${S1}`);
    ok(await contiene(pa, 'You were right: we restored it.') && await contiene(pa, LEV_EN) && await contiene(pa, 'Repeat offender') && !(await cuerpo(pa)).includes(LEV), 'EN: el motivo y la respuesta de plantilla, en inglés');
    await pa.setViewportSize(D.viewport); await sinScroll(pa, 'aviso levantado a 1360'); await pa.screenshot({ path: OUT + 'sanlev-aviso-en-d.png', fullPage: true });
    const pc = await (await b.newContext(D)).newPage(); ok((await entrar(pc, TEL.cora)).ok === true, 'entra otra persona');
    await pc.context().addCookies([{ name: 'tl_lang', value: 'es', url: B }]);
    await pc.goto(`${B}/cuenta/moderacion?k=sanction&id=${S1}`);
    ok(await contiene(pc, 'No encontramos este aviso') && !(await cuerpo(pc)).includes(A1.num), 'otra persona no la ve');

    // ── 4 · Sin apelación (en inglés) ──
    const S4 = sancion(U.cora, 'mute7', 7, 'Primera vez');
    await levantar360(adA, U.cora);
    ok(await espera(() => avisos(U.cora, 'sancion_levantada'), '1') === '1' && avisos(U.cora, 'apel_lifted') === '0', 'UN aviso «Levantamos tu sanción»');
    ok(sql(`select title || '|' || body || '|' || href from notifications where user_id = '${U.cora}' and tpl = 'sancion_levantada'`) === `We lifted your sanction|It no longer applies (Mute 7 days). ${LEV_EN}|/cuenta/moderacion?k=sanction&id=${S4}`, 'en su idioma, con el motivo, y abre esa sanción');
    await pc.goto(`${B}/cuenta/moderacion?k=sanction&id=${S4}`);
    ok(await contiene(pc, 'Levantamos esta sanción: ya no tiene efecto.') && !(await vis(pc.getByRole('button', { name: 'Enviar apelación' }))), 'el aviso viejo abre, lo dice y no ofrece apelar');

    // ── 5 · Queda otra sanción viva ──
    const S5 = sancion(U.bea, 'mute7', 7), S6 = sancion(U.bea, 'ban', 0), A6 = apela(U.bea, 'sanction', S6);
    await adB.goto(`${B}/admin/colas?caso=${A6.q}`); await contiene(adB, 'LO QUE ESCRIBIÓ');
    await clic(adB.getByRole('button', { name: 'Levantar' })); await clic(adB.getByText(LEV, { exact: true })); await clic(adB.getByRole('button', { name: 'Levantar' }));
    ok(await espera(() => sql(`select status from appeals where id = ${A6.id}`), 'lifted') === 'lifted' && sql(`select decided_by = '${SB}' from appeals where id = ${A6.id}`) === 't', 'la otra persona acepta la apelación del baneo (con su firma)');
    ok(sql(`select status from users where id = '${U.bea}'`) === 'muted' && sql(`select lifted_at is null from sanctions where id = ${S5}`) === 't', 'la cuenta queda silenciada (la que sigue viva), no baneada');

    // ── 6 · «Se queda» con la apelación abierta ──
    post = sql(`insert into com_posts (author_kind, author_user_id, city_id, kind, body, lang, status, hidden_by, hidden_reason, hidden_at) values ('user', '${U.ana}', 'hzl', 'publicacion', 'Se perdió un perrito en el parque ${ID}', 'es', 'hidden', 'auto', 'Varios vecinos la reportaron. Queda oculta mientras una persona de To''Latino la revisa.', now()) returning id`).split('\n')[0];
    const A7 = apela(U.ana, 'com_post', post), Q7 = sql(`insert into queue_items (queue, subject_kind, subject_id, city_id, priority) values ('rep', 'com_post', '${post}', 'hzl', 'alta') returning id`).split('\n')[0];
    await adB.goto(`${B}/admin/colas?caso=${Q7}`); await contiene(adB, 'LO QUE ESCRIBIÓ');
    await clic(adB.getByRole('button', { name: 'Vuelve a verse' })); await clic(adB.getByText('Es una opinión', { exact: true })); await clic(adB.getByText('Confirmar', { exact: true }));
    ok(await espera(() => sql(`select status from com_posts where id = ${post}`), 'visible') === 'visible' && sql(`select status from appeals where id = ${A7.id}`) === 'lifted' && sql(`select status from queue_items where id = ${A7.q}`) === 'decided', 'la publicación vuelve y su apelación se cierra a favor');
    ok(await espera(() => avisos(U.ana, 'com_restore'), '1') === '1' && avisos(U.ana, 'apel_lifted') === '1', 'un solo aviso, el de siempre');
    await pa.goto(`${B}/cuenta/moderacion?k=com_post&id=${post}`);
    ok(await contiene(pa, 'You were right: we restored it.') && await contiene(pa, 'See where it was') && !(await cuerpo(pa)).includes('Es una opinión'), 'se abre, lleva a la publicación y no enseña la nota interna del equipo');
    ok(sql(`select count(*) from notif_templates where key in ('com_autohide', 'com_cm_autohide') and (body::text like '%{motivo}%' or body::text like '%..%')`) === '0', 'el aviso de auto-ocultar lo dice una vez');

    // ── 7 · Seguridad · S-66 ──
    post7 = sql(`insert into com_posts (author_kind, author_user_id, city_id, kind, body, lang, status, hidden_by, hidden_reason, hidden_at) values ('user', '${U.cora}', 'hzl', 'publicacion', 'Vendo una bicicleta casi nueva ${ID}', 'es', 'hidden', 'auto', 'Varios vecinos la reportaron. Queda oculta mientras una persona de To''Latino la revisa.', now()) returning id`).split('\n')[0];
    const A8 = apela(U.cora, 'com_post', post7), Q8 = sql(`insert into queue_items (queue, subject_kind, subject_id, city_id, priority) values ('rep', 'com_post', '${post7}', 'hzl', 'alta') returning id`).split('\n')[0];
    await adA.goto(`${B}/admin/colas?caso=${A8.q}`); ok(!!(await contiene(adA, 'LO QUE ESCRIBIÓ')) && !!(await vis(adA.getByRole('button', { name: 'Mantener' }))), 'S-66 · control');
    await adA.goto(`${B}/admin/colas?caso=${Q8}`); await contiene(adA, 'LO QUE ESCRIBIÓ');
    await clic(adA.getByRole('button', { name: 'Ocultar' })); await clic(adA.getByText('Venta, spam o cadena', { exact: true })); await clic(adA.getByText('Sin sanción', { exact: true })); await clic(adA.getByText('Confirmar', { exact: true }));
    ok(await espera(() => sql(`select hidden_staff_id = '${SA}' from com_posts where id = ${post7}`), 't') === 't' && sql(`select status || ':' || (sanctioned_by is null) from appeals where id = ${A8.id}`) === 'open:true', 'S-66 · la apelación sigue abierta');
    await adA.goto(`${B}/admin/colas?caso=${A8.q}`);
    ok(await contiene(adA, 'Tú ocultaste o sancionaste esto: la apelación la decide otra persona del equipo.') && !(await vis(adA.getByRole('button', { name: 'Levantar' }))) && !(await vis(adA.getByRole('button', { name: 'Mantener' }))), 'S-66 · en la pantalla');
    ok(['upheld', 'lifted'].every((x) => sqlErr(`update appeals set status = '${x}', decided_by = '${SA}', decision_reason = 'x' where id = ${A8.id}`).includes('S-66')), 'S-66 · en la base');
    await adB.goto(`${B}/admin/colas?caso=${A8.q}`); await contiene(adB, 'LO QUE ESCRIBIÓ');
    await clic(adB.getByRole('button', { name: 'Mantener' })); await clic(adB.getByText('La evidencia lo sostiene', { exact: true })); await clic(adB.getByRole('button', { name: 'Mantener' }));
    ok(await espera(() => sql(`select status || ':' || (decided_by = '${SB}') from appeals where id = ${A8.id}`), 'upheld:true') === 'upheld:true', 'S-66 · otra persona la decide');

    // ── 8 · Un silencio sobre una cuenta suspendida no la baja ──
    sancion(U.ana, 'susp14', 14);
    await adA.goto(`${B}/admin/usuarios/${U.ana}`); await clic(adA.getByRole('button', { name: 'Sancionar' }));
    await contiene(adA, 'Silencio 7 días'); await adA.getByText(/^Silencio 7 días/).last().click(); await clic(adA.getByText('Primera vez', { exact: true })); await clic(adA.getByText('Confirmar', { exact: true }));
    ok(await espera(() => sql(`select count(*) from sanctions where target_id = '${U.ana}' and kind = 'mute7' and lifted_at is null`), '1') === '1', 'el silencio queda guardado');
    ok(sql(`select status || ':' || (status_until > now() + interval '13 days') from users where id = '${U.ana}'`) === 'suspended:true', 'la cuenta sigue suspendida, hasta la misma fecha');

    // ── 10 · Un motivo de antes es una nota del equipo: no sale ──
    const NOTA = `Nota interna ${ID}`, S10 = sancion(U.cora, 'mute7', 7, 'Primera vez');
    sql(`update sanctions set lifted_at = now(), lifted_by = '${SA}', lift_reason = '${NOTA}' where id = ${S10}; update users set status = 'active', status_until = null, status_reason = null where id = '${U.cora}'`);
    ok(sql(`select lift_reason_visible from sanctions where id = ${S10}`) === 'f' && sql(`select lift_reason_visible from sanctions where id = ${S4}`) === 't', 'la de antes queda sin marca; la de ahora, marcada');
    const ve = async (id) => { const r = await pc.goto(`${B}/cuenta/moderacion?k=sanction&id=${id}`); await contiene(pc, 'Levantamos esta sanción'); return (await r.text()) + (await cuerpo(pc)); };
    ok(!(await ve(S10)).includes(NOTA), 'la persona ve que se levantó, sin la nota (ni en la página que recibe)');
    ok((await ve(S4)).includes(LEV), 'control: el motivo escrito para ella sí sale');
    await pc.goto(`${B}/cuenta/moderacion`); ok(!(await pc.content()).includes(NOTA) && sql(`select count(*) from notifications where user_id = '${U.cora}' and body like '%${NOTA}%'`) === '0', 'tampoco en la lista ni en sus avisos');

    // ── 11 · El organizador al que se le vuelve a permitir publicar ──
    const NEG = sql(`select b.id from businesses b where b.city_id = 'hzl' and not exists (select 1 from event_organizers o where o.business_id = b.id) and not exists (select 1 from business_members m where m.business_id = b.id and m.kind = 'owner' and m.status = 'active') order by b.id limit 1`);
    ok(!!NEG, 'hay un negocio sin organizador para la prueba'); neg11 = NEG;
    sql(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ('${NEG}', '${U.ana}', 'owner', 'Ana', '{all}', 'active')`);
    const bloquear = () => { sql(`insert into event_organizers (business_id, city_id, blocked_at, blocked_by, blocked_reason) values ('${NEG}', 'hzl', now(), '${SA}', 'Prueba ${ID}') on conflict (business_id) do update set blocked_at = now(), blocked_by = '${SA}', blocked_reason = 'Prueba ${ID}'`);
      sql(`insert into notifications (user_id, city_id, tpl, title, body, href, ref_kind, ref_id) values ('${U.ana}', 'hzl', 'evt_bloqueado', 'x', 'x', '/cuenta/moderacion?k=evt_org&id=${NEG}', 'business', '${NEG}')`); };
    const permitir = async () => { await adA.goto(`${B}/admin/negocios/${NEG}?tab=cont`); await clic(adA.getByText('Permitir publicar', { exact: true })); await clic(adA.getByText('Se resolvió con el dueño', { exact: true })); await clic(adA.getByText('Confirmar', { exact: true }));
      return espera(() => sql(`select blocked_at is null from event_organizers where business_id = '${NEG}'`), 't'); };
    bloquear(); sql(`update users set status = 'active', status_until = null where id = '${U.ana}'; update sanctions set lifted_at = now(), lift_reason = 'x' where target_id = '${U.ana}' and lifted_at is null`);
    ok((await entrar(pa, TEL.ana)).ok === true, 'la dueña entra'); await pa.context().addCookies([{ name: 'tl_lang', value: 'es', url: B }]);
    ok(await permitir() === 't', '«Permitir publicar» sin apelación');
    await pa.goto(`${B}/cuenta/moderacion?k=evt_org&id=${NEG}`); ok(await contiene(pa, 'Ya puedes publicar eventos otra vez.'), 'el aviso del bloqueo se abre y lo dice');
    await pc.goto(`${B}/cuenta/moderacion?k=evt_org&id=${NEG}`); ok(await contiene(pc, 'No encontramos este aviso'), 'solo a su dueña');
    bloquear(); const A11 = apela(U.ana, 'evt_org', NEG);
    ok(await permitir() === 't' && await espera(() => sql(`select status from appeals where id = ${A11.id}`), 'lifted') === 'lifted' && sql(`select status from queue_items where id = ${A11.q}`) === 'decided', 'con apelación: se cierra a su favor, con su caso');
    await pa.goto(`${B}/cuenta/moderacion?k=evt_org&id=${NEG}`); ok(await contiene(pa, 'Tenías razón: lo devolvimos.'), 'y su aviso se abre');

    // ── 9 · La cuenta borrada: su apelación sale de la cola sin decidirse ──
    const AD = sql(`select id from appeals where user_id = '${U.dora}' and status = 'open'`);
    ok(sqlErr(`update appeals set status = 'closed' where id = ${AD}`).includes('solo con la cuenta borrada'), 'con la cuenta viva no se cierra sin decidir');
    sql(`update users set status = 'deleted_pending', status_until = null, delete_at = now() - interval '1 minute' where id = '${U.dora}'`);
    for (let i = 0; i < 6 && sql(`select status from appeals where id = ${AD}`) === 'open'; i++) { execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`); await dormir(1000); }
    ok(sql(`select status || ':' || (decided_by is null and decided_at is null and decision_reason is null) from appeals where id = ${AD}`) === 'closed:true', 'cerrada sin decidir: ni a favor ni en contra');
    ok(sql(`select status || ':' || decision from queue_items where queue = 'apel' and subject_id = '${AD}'`) === 'decided:cuenta_borrada' && sql(`select status from users where id = '${U.dora}'`) === 'deleted', 'su caso sale de la cola con la cuenta borrada');
    console.log(`\nsancion-levantada: ${n} ✓`);
  } finally {
    try {
      sql(`update sanctions set lifted_at = coalesce(lifted_at, now()), lift_reason = coalesce(lift_reason, 'sancion-levantada') where target_id in (${TODAS}) and lifted_at is null;
           update users set status = 'active', status_until = null, status_reason = null where id in (${TODAS}) and status in ('muted', 'suspended', 'banned');
           ${post ? `update com_posts set status = 'deleted' where id = ${post}; update queue_items set status = 'decided', decision = 'prueba', reason = 'sancion-levantada', decided_at = now() where queue = 'rep' and subject_id = '${post}' and status = 'open';` : ''}
           ${neg11 ? `update business_members set status = 'removed' where business_id = '${neg11}' and user_id = '${U.ana}'; update event_organizers set blocked_at = null, blocked_by = null, blocked_reason = null where business_id = '${neg11}';` : ''}
           ${post7 ? `update com_posts set status = 'deleted' where id = ${post7}; update queue_items set status = 'decided', decision = 'prueba', reason = 'sancion-levantada', decided_at = now() where queue = 'rep' and subject_id = '${post7}' and status = 'open';` : ''}
           update queue_items set status = 'decided', decision = 'prueba', reason = 'sancion-levantada', decided_at = now() where queue = 'apel' and status = 'open' and subject_id in (select id::text from appeals where user_id in (${TODAS}));`);
    } catch (e) { console.log('  (limpieza) ' + String(e.message).slice(0, 200)); }
    await b.close();
  }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
