// 18 dic · Avisos de la Comunidad como Facebook, Instagram y Nextdoor (0483; fundador: «cómo recibe el usuario las notificaciones si alguien le responde
// un post, un like, comentarios»). Dos personas (A publica; B, Y y C comentan, responden y le dan «Me gusta»). A ve: el número de la campana subir sin
// recargar · un aviso agrupado («B y Y comentaron», «A … les gustó») · tocarlo lleva justo al comentario y lo marca leído · «Marcar todo como leído» ·
// con la preferencia apagada no le llega. Al revés: lo propio no avisa · con un bloqueo no avisa y lo de antes se esconde · lo oculto deja de verse y
// de contar · sin permiso de push no hay push (sin_app) y con «al teléfono» apagado tampoco · los Me gusta después del primero nunca dan push.
// Teléfono (iPhone 15) y escritorio. Crea sus datos (marcados [c5av]) y los deja borrados.
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ["pipe", "pipe", "pipe"] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const uid = (tel) => sql(`select id from users where phone = '+1${tel}'`);
const TAG = '[c5av]';
const A = '5705550299', BB = '5705550288', Y = '5705550433', C = '5705550466';
const SHOT = process.env.CAPTURAS_AVISOS || OUT;

(async () => {
  const b = await chromium.launch(); const err = [];
  const mira = (pg) => { pg.on('pageerror', (e) => err.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/ERR_TUNNEL_CONNECTION_FAILED|status of 404|status of 429/.test(m.text())) err.push('console: ' + m.text()); }); };
  const tel = async () => { const p = await (await b.newContext({ ...devices['iPhone 15'] })).newPage(); mira(p); return p; };
  const esc = async () => { const p = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage(); mira(p); return p; };
  // C entra una vez para tener cuenta (luego se le pone nombre y la bienvenida de la Comunidad).
  { const p = await tel(); await entrar(p, C); await p.context().close(); }
  const RA = uid(A), RB = uid(BB), RY = uid(Y), RC = uid(C), IDS = [RA, RB, RY, RC], L = IDS.map((x) => `'${x}'`).join(', ');
  sql(`update users set first_name = coalesce(first_name, 'Carmen'), last_name = coalesce(last_name, 'Vega'), status = 'active', status_until = null where id in (${L})`);
  for (const u of IDS) sql(`insert into community_profiles (user_id) values ('${u}') on conflict do nothing`);
  sql(`update community_profiles set rules_version = 1, rules_ok_at = coalesce(rules_ok_at, now()), adult = true, adult_ok_at = coalesce(adult_ok_at, now()), welcome_at = coalesce(welcome_at, now()) where user_id in (${L})`);
  sql(`update users set home_city_id = 'hzl' where id in (${L}) and home_city_id is distinct from 'hzl'`);
  sql(`update user_blocks set removed_at = now() where removed_at is null and (user_id in (${L}) and target_user_id in (${L}))`);
  // Sin horas de silencio para A (de noche el push quedaría «silencio»: la prueba corre a cualquier hora).
  sql(`update users set notif_prefs = (notif_prefs - 'comcm' - 'comrs' - 'comrx' - 'compush' - 'com' - 'dig') || '{"quiet": false}'::jsonb where id = '${RA}'`);
  sql(`update notifications set read_at = coalesce(read_at, now()), seen_at = coalesce(seen_at, now()) where user_id = '${RA}'`);
  sql(`update push_tokens set revoked_at = now() where user_id = '${RA}' and revoked_at is null`);   // A no dio permiso de push
  sql(`update com_posts set status = 'deleted', deleted_at = coalesce(deleted_at, now()) where body like '%${TAG}%' and status <> 'deleted'`);
  // Los comentarios y votos de esta prueba no chocan con el límite del día de corridas anteriores.
  sql(`update com_comments set created_at = created_at - interval '2 days' where body like '%${TAG}%' and created_at > now() - interval '2 days'`);
  // La publicación de A nace «de hace 2 días»: no cuenta en su límite de publicaciones del día (com5a y otras publican con A después).
  sql(`update com_posts set created_at = created_at - interval '2 days', publish_at = publish_at - interval '2 days' where author_user_id = '${RA}' and body like '%${TAG}%' and created_at > now() - interval '2 days'`);
  const POST = sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, body, created_at, publish_at) values ('hzl', 'user', '${RA}', 'publicacion', '¿Quién recomienda una buena panadería en el centro? ${TAG}', now() - interval '2 days', now() - interval '2 days') returning id`).split('\n')[0];
  const vivos = (tpl) => sql(`select count(*) from notifications where user_id = '${RA}' and tpl = '${tpl}' and read_at is null and merged_into is null and ref_id in (select id::text from com_comments where post_id = ${POST} union select '${POST}')`);
  const ult = (tpl) => sql(`select body || '|' || push_status || '|' || coalesce(href, '') from notifications where user_id = '${RA}' and tpl = '${tpl}' and merged_into is null order by id desc limit 1`);

  // ── A mira la Comunidad en el teléfono; su campana arranca en 0 ──
  const a = await tel(); await entrar(a, A);
  await a.goto(B + '/comunidad'); await a.locator('[data-screen-label="Comunidad · publicación"]').first().waitFor({ timeout: 60000 });
  const numero = async (p) => { const x = p.locator('[data-campana-n]'); return (await x.count()) && (await x.first().isVisible()) ? Number(await x.first().innerText()) : 0; };
  ok(await numero(a) === 0, 'la campana de A arranca sin número');
  await a.waitForTimeout(1500);   // la campana ya está escuchando (/api/avisos/vivo)

  // ── B comenta en la publicación de A (con la pantalla de A abierta, sin recargar) ──
  const bp = await esc(); await entrar(bp, BB);
  const comentar = async (p, txt) => {
    await p.goto(B + '/comunidad/p/' + POST); const t = p.getByLabel('Tu comentario'); await t.waitFor({ timeout: 60000 }); await t.fill(txt);
    await p.getByRole('button', { name: 'Comentar', exact: true }).click();
    ok(await espera(async () => sql(`select count(*) from com_comments where post_id = ${POST} and body = '${txt.replace(/'/g, "''")}'`) === '1'), `el comentario «${txt.slice(0, 30)}…» quedó guardado`);
    return sql(`select id from com_comments where post_id = ${POST} and body = '${txt.replace(/'/g, "''")}' order by id desc limit 1`);
  };
  const CB = await comentar(bp, `Panadería La Espiga, en Broad St ${TAG}`);
  ok(await espera(async () => (await numero(a)) === 1), 'B comenta → el número de la campana de A sube a 1 sin recargar');
  ok(/comentó tu publicación/.test(ult('com_comment')), 'el aviso dice quién comentó: «… comentó tu publicación: «…»»');

  // ── Y comenta: el MISMO aviso se pone al día («B y Y comentaron»); el anterior queda unido (nada se borra) ──
  const yp = await esc(); await entrar(yp, Y);
  await comentar(yp, `Yo voy a la de la 22 ${TAG}`);
  ok(await espera(async () => vivos('com_comment') === '1' && / y .* comentaron tu publicación/.test(ult('com_comment'))), 'Y comenta → un solo aviso agrupado: «X y Y comentaron tu publicación»');
  ok(Number(sql(`select count(*) from notifications where user_id = '${RA}' and tpl = 'com_comment' and merged_into is not null and read_at is not null and ref_id in (select id::text from com_comments where post_id = ${POST})`)) >= 1, 'el aviso anterior quedó unido al nuevo (merged_into), no borrado');
  ok(await espera(async () => (await numero(a)) === 1), 'la campana sigue en 1 (un aviso por publicación y tipo, no uno por comentario)');

  // ── Me gusta de B, Y y C a la publicación: uno agrupado; solo el primero pide push ──
  const cp = await esc(); await entrar(cp, C);
  for (const p of [bp, yp, cp]) {
    await p.goto(B + '/comunidad/p/' + POST); const v = p.getByRole('button', { name: 'Votar a favor' }).first(); await v.waitFor({ timeout: 60000 }); await v.click();
    await p.waitForTimeout(700);
  }
  ok(await espera(async () => vivos('com_react') === '1' && /^A .* y 2 más les gustó tu publicación/.test(ult('com_react'))), 'tres Me gusta → un solo aviso: «A X y 2 más les gustó tu publicación»');
  const RX = sql(`select string_agg(push_status, ',' order by id) from notifications where user_id = '${RA}' and tpl = 'com_react' and ref_kind = 'com_post' and ref_id = '${POST}'`);
  ok(/^sin_app,no,no$/.test(RX), `los Me gusta: el primero iría al teléfono (A no dio permiso: sin_app) y los demás nunca dan push (${RX})`);
  ok(!/pendiente/.test(sql(`select string_agg(push_status, ',') from notifications where user_id = '${RA}' and created_at > now() - interval '5 minutes'`)) && sql(`select count(*) from push_outbox o join notifications n on n.id = o.notification_id where n.user_id = '${RA}' and n.created_at > now() - interval '5 minutes'`) === '0', 'sin permiso de push no se encola ningún push para A');

  // ── B responde el comentario de A: «Te respondieron», con el enlace que abre la respuesta ──
  const CA = await comentar(a, `Gracias, la pruebo mañana ${TAG}`);   // A comenta su propia publicación (en el teléfono)
  await a.waitForTimeout(1500);
  ok(vivos('com_comment') === '1' && sql(`select count(*) from notifications where user_id = '${RA}' and actor_user_id = '${RA}' and tpl in ('com_comment', 'com_reply', 'com_mention', 'com_react')`) === '0', 'lo propio no avisa (A comenta su publicación: ningún aviso de A para A)');
  await bp.goto(B + '/comunidad/p/' + POST); await bp.locator(`#c${CA}`).waitFor({ timeout: 60000 });
  await bp.locator(`#c${CA}`).getByRole('button', { name: 'Responder' }).first().click();
  const caja = bp.getByLabel('Tu respuesta'); await caja.waitFor(); await caja.fill('Está abierta desde las seis ' + TAG); await caja.press('Control+Enter');   // Ctrl + Enter envía (escritorio)
  ok(await espera(async () => /respondió tu comentario/.test(ult('com_reply')) && new RegExp(`\\?r=${CA}#c\\d+$`).test(ult('com_reply'))), 'B responde → «… respondió tu comentario», y lleva a la respuesta (abre sus respuestas: ?r=<raíz>#c<id>)');
  ok(await espera(async () => (await numero(a)) === 3), 'la campana de A: 3 (comentarios, Me gusta, respuesta)');
  await a.screenshot({ path: SHOT + 'campana-numero-telefono.png' });

  // ── A abre la campana: «Nuevas» con los agrupados; el número se apaga; siguen «Nueva» hasta tocarlos ──
  await a.locator('[aria-label^="Notificaciones"]').first().click(); await a.waitForURL(/\/avisos$/);
  await a.getByText('Nuevas', { exact: true }).waitFor();
  const cuerpo = (await a.innerText('body')).replace(/\s+/g, ' ');
  ok(/y 2 más les gustó tu publicación/.test(cuerpo) && / y .* comentaron tu publicación/.test(cuerpo) && /respondió tu comentario/.test(cuerpo), 'la lista: «Nuevas» con los tres avisos agrupados');
  ok(sql(`select count(*) from notifications where user_id = '${RA}' and read_at is null and seen_at is null`) === '0' && sql(`select count(*) from notifications where user_id = '${RA}' and read_at is null and merged_into is null`) === '3', 'abrir la campana los deja vistos (el número se apaga) y siguen sin leer');
  await a.screenshot({ path: SHOT + 'campana-lista-telefono.png', fullPage: true });
  // Tocar el de los comentarios lleva justo al último comentario (#c<id>) y lo marca leído.
  await a.getByText(/comentaron tu publicación/).first().click();
  await a.waitForURL(new RegExp(`/comunidad/p/${POST}`));
  const CY = sql(`select id from com_comments where post_id = ${POST} and author_user_id = '${RY}' order by id desc limit 1`);
  ok(a.url().endsWith('#c' + CY), 'tocar el aviso lleva al comentario (#c<id> del último)');
  ok(await espera(async () => a.evaluate((id) => { const e = document.getElementById('c' + id); if (!e) return false; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, CY)), 'la pantalla baja hasta ese comentario');
  ok(sql(`select count(*) from notifications where user_id = '${RA}' and tpl = 'com_comment' and read_at is null and merged_into is null`) === '0', 'y ese aviso queda leído');

  // ── «Marcar todo como leído» (escritorio) ──
  const ad = await esc(); await entrar(ad, A);
  await ad.goto(B + '/avisos'); await ad.getByText('Nuevas', { exact: true }).waitFor();
  await ad.screenshot({ path: SHOT + 'campana-lista-escritorio.png', fullPage: true });
  await ad.getByText('Marcar todo como leído').first().click();
  ok(await espera(async () => sql(`select count(*) from notifications where user_id = '${RA}' and read_at is null`) === '0'), '«Marcar todo como leído» deja todo leído');
  ok(await espera(async () => !(await ad.getByText('Nuevas', { exact: true }).count())), 'y la lista ya no tiene «Nuevas»');

  // ── El número en escritorio, en vivo ──
  await ad.goto(B + '/comunidad'); await ad.waitForTimeout(1500);
  const CB2 = await comentar(bp, `También La Espiga hace tres leches ${TAG}`);
  ok(await espera(async () => (await numero(ad)) === 1), 'escritorio: el número de la campana sube sin recargar');
  ok(/^[^|]*\|sin_app\|/.test(ult('com_comment')) && !/ y /.test(ult('com_comment').split('|')[0]), 'leído el grupo, el siguiente comentario empieza un aviso nuevo (sin «y …»)');
  await ad.screenshot({ path: SHOT + 'campana-numero-escritorio.png' });

  // ── Preferencias: apagar «Comentarios en lo que publicas» (Mi cuenta › Avisos) → no llega; «al teléfono» apagado → solo campana ──
  await a.goto(B + '/cuenta/avisos'); await a.getByText('Comentarios en lo que publicas').waitFor();
  await a.screenshot({ path: SHOT + 'preferencias-telefono.png', fullPage: true });
  const fila = (t) => a.getByRole('switch', { name: t, exact: true }).first();
  await fila('Comentarios en lo que publicas').click();
  ok(await espera(async () => sql(`select notif_prefs->>'comcm' from users where id = '${RA}'`) === 'false'), 'Mi cuenta › Avisos: «Comentarios en lo que publicas» apagado se guarda');
  await fila('Avisos de la Comunidad al teléfono').click();
  ok(await espera(async () => sql(`select notif_prefs->>'compush' from users where id = '${RA}'`) === 'false'), '«Avisos de la Comunidad al teléfono» apagado se guarda');
  const ad2 = await esc(); await entrar(ad2, A); await ad2.goto(B + '/cuenta/avisos'); await ad2.getByText('Comentarios en lo que publicas').waitFor();
  await ad2.screenshot({ path: SHOT + 'preferencias-escritorio.png', fullPage: true });
  const n0 = sql(`select count(*) from notifications where user_id = '${RA}' and tpl = 'com_comment'`);
  await comentar(yp, `Y la de Wyoming St también ${TAG}`);
  await new Promise((r) => setTimeout(r, 2500));
  ok(sql(`select count(*) from notifications where user_id = '${RA}' and tpl = 'com_comment'`) === n0, 'con «Comentarios» apagado, a A no le llega el aviso del comentario');
  sql(`update users set notif_prefs = notif_prefs - 'comcm' where id = '${RA}'`);
  await comentar(bp, `Y venden pan sobao los sábados ${TAG}`);
  ok(await espera(async () => /\|apagado\|/.test(ult('com_comment'))), '«al teléfono» apagado: el aviso queda en la campana y el push «apagado»');

  // ── Al revés: bloqueo (en cualquier sentido) y lo oculto ──
  sql(`update notifications set read_at = now() where user_id = '${RA}' and read_at is null`);
  sql(`insert into user_blocks (user_id, target_user_id, kind) values ('${RY}', '${RA}', 'block')`);
  sql(`update notifications set read_at = null, seen_at = null where user_id = '${RA}' and actor_user_id = '${RY}' and tpl = 'com_comment' and merged_into is null`);
  ok(!(await (async () => { await a.goto(B + '/avisos'); return /Yesenia/.test(await a.innerText('body')); })()), 'y lo de Y que ya estaba deja de verse en la campana de A');
  sql(`update user_blocks set removed_at = now() where user_id = '${RY}' and target_user_id = '${RA}' and removed_at is null`);
  // Lo oculto: el Super Admin oculta el comentario de B → su aviso deja de verse y de contar.
  sql(`update notifications set read_at = null, seen_at = null where id = (select id from notifications where user_id = '${RA}' and tpl = 'com_comment' and merged_into is null order by id desc limit 1)`);
  const antesOc = sql(`select count(*) from notifications n where n.user_id = '${RA}' and n.read_at is null and n.seen_at is null and n.merged_into is null`);
  const CUL = sql(`select ref_id from notifications where user_id = '${RA}' and tpl = 'com_comment' and merged_into is null order by id desc limit 1`);
  sql(`update com_comments set status = 'hidden', hidden_by = 'admin', hidden_reason = 'prueba ${TAG}', hidden_at = now() where id = ${CUL}`);
  await a.goto(B + '/comunidad'); await a.waitForTimeout(1000);
  ok(antesOc === '1' && await numero(a) === 0, 'lo oculto: el aviso de un comentario oculto deja de contar en la campana');
  await a.goto(B + '/avisos'); ok(!/sábados/.test(await a.innerText('body')), 'y deja de verse en la lista');

  // ── Limpieza ──
  sql(`update com_comments set status = 'deleted', deleted_at = coalesce(deleted_at, now()) where post_id = ${POST} and status <> 'deleted'`);
  sql(`update com_posts set status = 'deleted', deleted_at = now() where id = ${POST}`);
  sql(`update users set notif_prefs = notif_prefs - 'comcm' - 'comrs' - 'comrx' - 'compush' - 'quiet' where id = '${RA}'`);
  ok(!err.filter((e) => !/Failed to load resource/.test(e)).length, 'sin errores en la consola: ' + err.slice(0, 3).join(' | '));
  void CB; void CB2;
  await b.close();
  console.log('com5avisos: OK');
})().catch((e) => { console.error(e); process.exit(1); });
