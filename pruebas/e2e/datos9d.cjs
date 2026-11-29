// 9d · Tus datos (fase9-apertura.md §3.7, §4 9d; D5): Descargar mis datos (pedir con el código, el barrido lo arma, el enlace NO se gasta con una
// vista previa, otra cuenta → 404, se baja UNA vez, vence), lo de otra persona no viene en el archivo, el del negocio (Panel › Más) solo con lo que
// el panel muestra, Términos que aceptaste, la purga a los 30 días por el mapa (reloj movido: datos_purga_pendiente en cero tabla por tabla, el
// pedido como «Cuenta borrada» en el panel del negocio, el mismo teléfono = cuenta nueva), las retenciones de Configuración › Retención con el reloj
// movido (retener_busquedas_dias, retener_codigos_dias, retener_sesiones_dias, retener_doc_reclamo_dias, retener_escaneos_meses) y Fusionar cuentas
// (una sola persona del equipo → no; la otra → sí). Teléfono 390 y escritorio 1360. Precondiciones propias: sus cuentas son nuevas (teléfonos 555
// libres), Beto es del equipo (equipo()), el archivo de Pedro de este negocio de hace menos de 7 días se corre 8 días atrás. Nada depende de otra prueba.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const { chromium } = require('playwright'); const { execSync } = require('child_process'); const fs = require('fs');
const { leerZip } = require('../lib/zip.cjs');
const { entrarComo, telLibre, equipo, negocioSinDueno } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = ENT.OUT;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const barrido = () => JSON.parse(execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`).toString());
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const uid = (t) => sql(`select id from users where phone = '+1${t}'`);
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const t = (p, x) => p.getByText(x, { exact: true }).last();
const confirmar = async (a, { motivo, cta }) => { await a.locator('textarea').last().fill(motivo); await t(a, cta).click(); };
const RUN = Date.now().toString(36), TAG = `[d9d ${RUN}]`;
const ADM = '5705550199', BETO = '5705550188', DUENO = '5705550133', BIZ = 'sabor-dominicano';
const ctxTel = (b) => b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true });
const ctxDesk = (b) => b.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
const shot = (p, nom) => p.screenshot({ path: OUT + `d9d-${nom}.png`, fullPage: true });
// El código del modo pruebas que la pantalla muestra («Sandbox: el código es 123456»).
const codigo = async (p) => { await p.getByText(/Sandbox: el código es \d{6}/).first().waitFor(); return /el código es (\d{6})/.exec(await texto(p))[1]; };
// POST del mismo sitio al archivo (como «Bajar»), desde la página de quien lo pide: el estado HTTP y los bytes.
const postArchivo = (p, id) => p.evaluate(async (id) => { const r = await fetch(`/api/datos/archivo/${id}`, { method: 'POST' }); return { s: r.status, b: r.ok ? Array.from(new Uint8Array(await r.arrayBuffer())) : [] }; }, id);
// Un bloque de SQL que se deshace al final (rollback) y devuelve lo que dijo (para lo que no se puede borrar después: un escaneo de la puerta).
const enRollback = (cuerpo) => { try { sql(`do $$ declare r text; begin ${cuerpo} raise exception 'RESULTADO:%', r; end $$`); return null; } catch (e) { return /RESULTADO:([^\n]*)/.exec(String(e.stderr ?? e.message))?.[1] ?? String(e.stderr ?? e.message).slice(0, 300); } };

(async () => {
  equipo(BETO);
  const A = telLibre(), X = telLibre(), F1 = telLibre(), F2 = telLibre();
  const b = await chromium.launch();
  try {
    // ── 0 · La vecina A con lo suyo (y X, otra persona, cerca de lo suyo) ──
    console.log(`0 · Cuentas nuevas: A ${A.slice(-4)}, X ${X.slice(-4)}`);
    const ca = await ctxTel(b), pa = await ca.newPage(); await entrarComo(pa, A, { nombre: 'Vecina', apellido: 'Datos' });
    const cx = await ctxTel(b), px = await cx.newPage(); await entrarComo(px, X, { nombre: 'Otra', apellido: 'Persona' });
    const UA = uid(A), UX = uid(X);
    sql(`update users set home_city_id = 'hzl', is_test = true where id in ('${UA}', '${UX}')`);
    sql(`insert into favorites (user_id, kind, target_id) values ('${UA}', 'business', '${BIZ}') on conflict do nothing`);
    sql(`insert into follows (follower_user_id, target_kind, target_id) values ('${UA}', 'business', '${BIZ}') on conflict do nothing`);
    sql(`insert into follows (follower_user_id, target_kind, target_id) values ('${UX}', 'user', '${UA}') on conflict do nothing`);
    sql(`insert into search_logs (city_id, user_id, query, results) values ('hzl', '${UA}', 'mangu ${TAG}', 3)`);
    sql(`insert into user_addresses (user_id, label, street, zip, city_id, is_default) values ('${UA}', 'casa', '${A.slice(-4)} E Diamond Ave', '18201', 'hzl', true)`);
    sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, topic, body, lang) values ('hzl', 'user', '${UA}', 'pregunta', 'comida', 'Donde venden mangu bueno cerca de la Wyoming ${TAG}', 'es')`);
    const NUM = String(900000000 + Math.floor(Math.random() * 99999999));
    const OP = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, pay_mode, client_key, customer_note, subtotal_cents, total_cents, is_test)
                    values ('${NUM}', 'order', 'hzl', '${BIZ}', '${UA}', 'done', 'pickup', 'none', gen_random_uuid(), 'Sin cebolla ${TAG}', 1200, 1200, true) returning id`).split('\n')[0];
    sql(`insert into reviews (business_id, city_id, user_id, operation_id, src, stars, body, lang) values ('${BIZ}', 'hzl', '${UA}', ${OP}, 'pk', 5, 'El mangu estuvo buenisimo y llego caliente ${TAG}', 'es')`);
    sql(`insert into notifications (user_id, actor_user_id, city_id, tpl, title, body) values ('${UA}', '${UX}', 'hzl', 'datos_export_listo', 'Aviso ${TAG}', 'Prueba ${TAG}')`);
    sql(`insert into community_profiles (user_id, rules_version, rules_ok_at) values ('${UA}', 1, now()) on conflict (user_id) do update set rules_version = 1, rules_ok_at = now()`);
    ok(sql(`select count(*) from favorites where user_id = '${UA}'`) === '1' && sql(`select count(*) from reviews where user_id = '${UA}'`) === '1', 'A tiene guardado, seguido, búsqueda, dirección, publicación, pedido, reseña y aviso');

    // ── 1 · Descargar mis datos: pedir con el código ──
    console.log('1 · Mi cuenta › Privacidad › Descargar mis datos');
    await pa.goto(B + '/cuenta/ajustes/privacidad'); await t(pa, 'Descargar mis datos').click(); await pa.waitForURL(/privacidad\/datos$/);
    ok((await texto(pa)).includes('Te armamos un archivo con lo tuyo: perfil, pedidos, citas, reseñas, publicaciones y mensajes. Tarda unos minutos y lo bajas aquí durante 24 horas.'), 'la línea fija de §1c, palabra por palabra');
    await shot(pa, 'datos-vacio-390');
    sql(`delete from otp_codes where phone = '+1${A}'`);
    await t(pa, 'Pedir mi archivo').click(); const cod = await codigo(pa);
    await pa.getByPlaceholder('482913').fill(cod); await t(pa, 'Pedir mi archivo').click();
    await pa.getByText('Estamos armando tu archivo').first().waitFor();
    const E1 = sql(`select id from data_exports where user_id = '${UA}' and business_id is null order by requested_at desc limit 1`);
    ok(sql(`select status from data_exports where id = '${E1}'`) === 'pendiente', 'pedido con el código: queda «pendiente» (lo arma el barrido)');
    ok(sql(`select count(*) from account_changes where user_id = '${UA}' and kind = 'export'`) === '1', 'el pedido queda anotado (account_changes «export»)');
    ok(sql(`select count(*) from otp_codes where phone = '+1${A}' and purpose = 'data_export' and used_at is not null`) === '1', 'el código se usó una vez (propósito data_export)');

    // ── 2 · El barrido lo arma ──
    barrido();
    ok(sql(`select status || '|' || (media_key like 'privado/exportes/%') || '|' || (expires_at between now() + interval '23 hours' and now() + interval '25 hours') from data_exports where id = '${E1}'`) === 'listo|true|true',
      'el barrido lo arma: «listo», en el almacén privado, vence en 24 h');
    ok(sql(`select count(*) from notifications where user_id = '${UA}' and tpl = 'datos_export_listo' and ref_id = '${E1}'`) === '1', 'aviso «Tu archivo está listo»');

    // ── 3 · Una vista previa (GET) no lo gasta; otra cuenta → 404 ──
    const g = execSync(`curl -s -o /dev/null -w '%{http_code} %{redirect_url}' ${B}/api/datos/archivo/${E1}`).toString();
    ok(/^303 .*\/cuenta\/ajustes\/privacidad\/datos$/.test(g), `un GET (vista previa de un enlace) lleva a la pantalla: ${g}`);
    ok(sql(`select status || '|' || coalesce(downloaded_at::text, 'no') from data_exports where id = '${E1}'`) === 'listo|no', 'el GET no lo gastó');
    const otro = await postArchivo(px, E1);
    ok(otro.s === 404, `otra cuenta pide el archivo de A → ${otro.s}`);
    ok(sql(`select status from data_exports where id = '${E1}'`) === 'listo', 'y sigue listo para A');

    // ── 4 · A lo baja (una vez) ──
    await pa.reload(); await pa.getByText('Tu archivo está listo').first().waitFor(); await shot(pa, 'datos-listo-390');
    const dl = pa.waitForEvent('download'); await t(pa, 'Bajar').click(); const d = await dl;
    const bajado = fs.readFileSync(await d.path());
    // 22 nov · En flujo (guardián exportacionEnFlujo): lo que baja la persona es EXACTAMENTE lo que el barrido guardó (sha256 y tamaño en data_exports).
    const shaG = sql(`select sha256 from data_exports where id = '${E1}'`), bytesG = Number(sql(`select bytes from data_exports where id = '${E1}'`));
    ok(require('crypto').createHash('sha256').update(bajado).digest('hex') === shaG && bajado.length === bytesG, `el archivo bajado es idéntico byte a byte al guardado (${bajado.length} bytes, sha256 ${shaG.slice(0, 12)}…)`);
    const z = leerZip(bajado), J = (k) => JSON.parse(z[`${k}.json`].toString('utf8'));
    ok(d.suggestedFilename() === 'tolatino-mis-datos.zip' && !!z['LEEME.txt'] && /ES · /.test(z['LEEME.txt']) && /EN · /.test(z['LEEME.txt']), 'el ZIP con LEEME en español e inglés');
    ok(J('perfil')[0]?.phone === `+1${A}` && J('guardados').length === 1 && J('sigues').length === 1 && J('direcciones').length === 1 && J('publicaciones').length === 1 && J('resenas').length === 1, 'su perfil, guardados, seguidos, direcciones, publicaciones y reseñas');
    ok(J('pedidos_citas_y_reservas').some((o) => o.number === NUM) && !!z['pedidos_citas_y_reservas.csv'] && z['pedidos_citas_y_reservas.csv'].toString().includes(NUM), 'su pedido en JSON y en CSV');
    const todo = Object.values(z).map((x) => x.toString('utf8')).join('\n');
    ok(!todo.includes(UX) && !todo.includes(X), 'exportaSoloLoSuyo: ni el id ni el teléfono de la otra persona (la que la sigue, el actor de su aviso)');
    ok(!/token_hash|code_hash|phone_enc|"geom"/.test(todo), 'sin huellas, cifrados ni la ubicación exacta');
    ok(sql(`select status || '|' || (downloaded_at is not null) from data_exports where id = '${E1}'`) === 'bajado|true', 'bajado: queda anotado');
    const otra = await postArchivo(pa, E1);
    ok(otra.s === 410, `un uso: bajarlo otra vez → ${otra.s}`);
    barrido(); ok(sql(`select file_gone_at is not null from data_exports where id = '${E1}'`) === 't', 'bajado, el archivo sale del almacén');
    await pa.reload(); await pa.getByText('Ya lo bajaste').first().waitFor();
    ok(/Puedes pedir otro archivo el /.test(await texto(pa)), 'uno cada 7 días: «Puedes pedir otro archivo el …»');

    // ── 5 · El enlace vence ──
    sql(`set session_replication_role = replica; update data_exports set requested_at = requested_at - interval '8 days' where id = '${E1}'`);
    sql(`insert into data_exports (user_id) values ('${UA}')`);
    barrido();
    const E2 = sql(`select id from data_exports where user_id = '${UA}' and status = 'listo' limit 1`);
    ok(!!E2, 'otro archivo, 8 días después: listo');
    sql(`set session_replication_role = replica; update data_exports set expires_at = now() - interval '1 minute' where id = '${E2}'`);
    const venc = await postArchivo(pa, E2);
    ok(venc.s === 410, `pasadas las 24 h no se baja → ${venc.s}`);
    barrido(); ok(sql(`select status || '|' || (file_gone_at is not null) from data_exports where id = '${E2}'`) === 'vencido|true', 'vencido: sale del almacén');

    // ── 6 · Términos que aceptaste ──
    await pa.goto(B + '/cuenta/ajustes/privacidad/terminos'); await pa.getByText('Reglas de la Comunidad').first().waitFor();
    ok(/VERSIÓN 1 · ACEPTADO /.test(await texto(pa)), 'Términos que aceptaste: las reglas de la Comunidad con su versión y su fecha'); await shot(pa, 'terminos-390');
    const cad = await ctxDesk(b), pad = await cad.newPage(); await entrarComo(pad, A);
    await pad.goto(B + '/cuenta/ajustes/privacidad/datos'); await pad.getByText('Descargar mis datos').first().waitFor(); await shot(pad, 'datos-1360'); await cad.close();

    // ── 7 · El archivo del negocio (Panel › Más): solo lo que el panel muestra ──
    console.log('7 · Panel › Más › Exportar los datos del negocio');
    const UD = uid(DUENO);
    sql(`set session_replication_role = replica; update data_exports set requested_at = requested_at - interval '8 days', status = case when status in ('pendiente', 'armando', 'listo') then 'vencido' else status end where user_id = '${UD}' and business_id = '${BIZ}' and requested_at > now() - interval '8 days'`);
    const cd = await ctxTel(b), pd = await cd.newPage(); await entrarComo(pd, DUENO);
    await pd.goto(B + `/panel/${BIZ}/mas`); await t(pd, 'Exportar los datos del negocio').click(); await pd.waitForURL(/\/exportar$/);
    sql(`delete from otp_codes where phone = '+1${DUENO}'`);
    await t(pd, 'Pedir el archivo').click(); const cod2 = await codigo(pd);
    await pd.locator('input[aria-label="CÓDIGO QUE TE MANDAMOS POR SMS"]').fill(cod2); await t(pd, 'Pedir el archivo').click();
    await pd.getByText('Estamos armando tu archivo').first().waitFor(); for (let i = 0; i < 8 && sql(`select status from data_exports where business_id = '${BIZ}' order by requested_at desc limit 1`) !== 'listo'; i++) barrido(); await pd.reload(); await pd.getByText('Tu archivo está listo').first().waitFor(); await shot(pd, 'negocio-listo-390');
    const dl2 = pd.waitForEvent('download'); await t(pd, 'Bajar').click(); const z2 = leerZip(fs.readFileSync(await (await dl2).path())), J2 = (k) => JSON.parse(z2[`${k}.json`].toString('utf8'));
    ok(J2('negocio')[0]?.id === BIZ && J2('operaciones').some((o) => o.numero === NUM && o.cliente === 'Vecina D.'), 'el negocio: su página y sus operaciones, el cliente con su nombre e inicial');
    const todo2 = Object.values(z2).map((x) => x.toString('utf8')).join('\n');
    ok(!todo2.includes(A) && !todo2.includes(UA) && !todo2.includes(`${A.slice(-4)} E Diamond`), 'del cliente, ni el teléfono, ni su id, ni su dirección');
    const otroNeg = await postArchivo(pa, sql(`select id from data_exports where user_id = '${UD}' and business_id = '${BIZ}' order by requested_at desc limit 1`));
    ok(otroNeg.s === 404, `una vecina pide el archivo del negocio → ${otroNeg.s}`);

    // ── 8 · Borrar a los 30 días (reloj movido) ──
    console.log('8 · Borrado definitivo: el reloj a +30 días');
    sql(`insert into media (owner_kind, owner_id, url, private, uploaded_by, status) values ('user', '${UA}', 'privado/prueba-d9d-${RUN}.jpg', true, '${UA}', 'visible')`);
    // 28 nov (0235) · Una conversación entre vecinos donde el ÚLTIMO mensaje es de A (lo derivado se vacía DESPUÉS de sus mensajes: si no, el mensaje
    // vaciado vuelve a escribir '' y la purga no queda completa), una traducción de su publicación y una foto de su publicación que no subió ella (las
    // dos se leen por su índice, con «= any (array(…))»).
    const DT = sql(`insert into dm_threads (a_user_id, b_user_id, city_id, started_by) values (least('${UA}'::uuid, '${UX}'::uuid), greatest('${UA}'::uuid, '${UX}'::uuid), 'hzl', '${UA}') returning id`).split('\n')[0];
    sql(`insert into dm_messages (thread_id, sender_user_id, city_id, body) values (${DT}, '${UA}', 'hzl', 'Hola, te escribo por el sofá ${TAG}')`);
    const PO = sql(`select id from com_posts where author_user_id = '${UA}' order by id desc limit 1`);
    sql(`insert into ugc_translations (target_kind, target_id, src_lang, dst_lang, src_hash, text, engine, ms) values ('com_post', ${PO}, 'es', 'en', repeat('a', 64), 'Where do they sell good mangu ${TAG}', 'prueba', 1) on conflict do nothing`);
    sql(`insert into media (owner_kind, owner_id, url, private, status) values ('com_post', '${PO}', 'privado/prueba-d9d-post-${RUN}.jpg', true, 'visible')`);
    ok(sql(`select last_from || '|' || (last_text is not null) from dm_threads where id = ${DT}`) === `${UA}|true` && sql(`select count(*) from ugc_translations where target_kind = 'com_post' and target_id = ${PO}`) === '1',
      'A escribió el último mensaje de una conversación con X; su publicación tiene traducción y foto');
    sql(`update users set delete_at = now() + interval '30 days', delete_reason = 'priv' where id = '${UA}'`);
    barrido(); ok(sql(`select count(*) from purge_runs where user_id = '${UA}'`) === '0' && sql(`select count(*) from favorites where user_id = '${UA}'`) === '1', 'faltan 30 días: nada se purga');
    sql(`update users set delete_at = now() - interval '1 minute' where id = '${UA}'`);   // pasaron los 30 días
    barrido();
    ok(sql(`select ok || '|' || pending_n from purge_runs where user_id = '${UA}'`) === 'true|0', 'purge_runs: completa, 0 pendientes');
    // 28 nov (0238) · La purga completa deja su marca en la cuenta (users.purged_at, en la misma transacción): el barrido de cada minuto ya no la lee.
    // Una purgada SIN marca (como las de la versión anterior de la app, que no la conoce) la marca la tanda del barrido con la fecha de su corrida.
    ok(sql(`select (purged_at is not null)::text from users where id = '${UA}'`) === 'true', 'users.purged_at: la purga completa deja su marca (el barrido ya no la lee)');
    sql(`update users set purged_at = null where id = '${UA}'`); barrido();
    ok(sql(`select (u.purged_at = p.finished_at)::text from users u join purge_runs p on p.user_id = u.id and p.ok where u.id = '${UA}'`) === 'true' && sql(`select count(*) from purge_runs where user_id = '${UA}'`) === '1',
      'una purgada sin marca: la tanda del barrido la marca con la fecha de su corrida completa y no la purga otra vez');
    ok(sql(`select count(*) from datos_purga_pendiente('${UA}', '+1${A}')`) === '0', 'datos_purga_pendiente: ninguna tabla del mapa («borrar» o «vaciar») tiene su id ni su teléfono');
    const items = Number(sql(`select count(*) from purge_items i join purge_runs r on r.id = i.run_id where r.user_id = '${UA}'`)), mapaN = Number(sql(`select count(*) from data_map where rol in ('persona', 'telefono') and accion <> 'guardar'`));
    ok(items >= mapaN, `purge_items: cada tabla del mapa anotada (${items} filas para ${mapaN} reglas)`);
    ok(sql(`select coalesce(phone, 'null') || '|' || status || '|' || first_name || '|' || coalesce(last_name, 'null') from users where id = '${UA}'`) === 'null|deleted|Cuenta borrada|null', 'la cuenta: sin teléfono, «deleted», «Cuenta borrada»');
    for (const [tb, q, esperado] of [
      ['favorites', `select count(*) from favorites where user_id = '${UA}'`, '0'], ['follows', `select count(*) from follows where follower_user_id = '${UA}'`, '0'],
      ['search_logs', `select count(*) from search_logs where user_id = '${UA}'`, '0'], ['otp_codes', `select count(*) from otp_codes where phone = '+1${A}'`, '0'],
      ['user_addresses', `select street || '|' || (removed_at is not null) from user_addresses where user_id = '${UA}'`, '—|true'],
      ['com_posts', `select body || '|' || status from com_posts where author_user_id = '${UA}'`, '|deleted'],
      ['reviews', `select body || '|' || status from reviews where user_id = '${UA}'`, '|removed'],
      ['notifications', `select title || body from notifications where user_id = '${UA}'`, ''],
      ['operations', `select number || '|' || coalesce(customer_note, 'null') from operations where id = ${OP}`, `${NUM}|null`],
      ['sessions', `select count(*) from sessions where user_id = '${UA}' and (signed_out_at is null or ip is not null or user_agent is not null)`, '0'],
      ['media', `select status || '|' || url from media where uploaded_by = '${UA}'`, 'removed|privado/borrada'],
      ['dm_threads: el último texto, vacío', `select coalesce(last_text, 'null') || '|' || last_from from dm_threads where id = ${DT}`, `null|${UA}`],
      ['dm_messages', `select body || '|' || (hidden_at is not null) from dm_messages where thread_id = ${DT}`, '|true'],
      ['ugc_translations: sin traducciones de lo suyo', `select count(*) from ugc_translations where target_kind = 'com_post' and target_id = ${PO}`, '0'],
      ['media de su publicación: removed|privado/borrada', `select status || '|' || url from media where owner_kind = 'com_post' and owner_id = '${PO}'`, 'removed|privado/borrada'],
    ]) ok(sql(q) === esperado, `${tb}: ${esperado || '(vacío)'}`);
    ok(sql(`select count(*) from follows where follower_user_id = '${UX}' and target_id = '${UA}'`) === '1', 'lo de la otra persona (X la seguía) es de X: queda');
    await pd.goto(B + `/panel/${BIZ}/hoy?det=ped:${NUM}`); await pd.getByText(`Pedido #${NUM}`).first().waitFor();
    { const T = await texto(pd); ok(/CLIENTE Cuenta borrada/.test(T) && !T.includes('Vecina D'), 'el panel del negocio: su pedido con el cliente «Cuenta borrada», sin su nombre'); }
    await shot(pd, 'panel-cuenta-borrada-390');

    // ── 9 · El mismo teléfono = una cuenta nueva ──
    const v = await entrarComo(pa, A, { nombre: 'Vecina', apellido: 'Nueva' });
    ok(v.nuevo === true && uid(A) !== UA, 'vuelve con el mismo teléfono: es una cuenta nueva (otro id)');
    ok(sql(`select status from users where id = '${UA}'`) === 'deleted', 'la vieja sigue borrada');

    // ── 10 · Retenciones con el reloj movido (Configuración › Retención) ──
    console.log('10 · Retenciones');
    sql(`insert into search_logs (city_id, user_id, query, results, at) values ('hzl', '${UX}', 'vieja ${TAG}', 1, now() - interval '91 days'), ('hzl', '${UX}', 'nueva ${TAG}', 1, now())`);
    sql(`insert into otp_codes (phone, purpose, code_hash, channel, expires_at, created_at) values ('+15555550199', 'login', repeat('a', 64), 'pruebas', now() - interval '8 days', now() - interval '8 days')`);
    sql(`insert into sessions (user_id, token_hash, platform, app, expires_at, signed_out_at, created_at, last_seen_at, via) values ('${UX}', 'd9d-${RUN}', 'web', 'cliente', now() - interval '402 days', now() - interval '402 days', now() - interval '500 days', now() - interval '402 days', 'codigo')`);
    const neg = negocioSinDueno('bufete-almonte', 'Datos');
    const doc = sql(`insert into media (owner_kind, owner_id, url, private, uploaded_by, status) values ('claim', '${neg.id}', 'privado/prueba-d9d-doc-${RUN}.jpg', true, '${UX}', 'visible') returning id`).split('\n')[0];
    sql(`insert into claims (id, business_id, user_id, role, method, doc_kind, doc_media, status, city_id, source, decided_at) values ('CL-d9d-${RUN}', '${neg.id}', '${UX}', 'dueno', 'document', 'licencia', '${doc}', 'rejected', 'hzl', 'directo', now() - interval '91 days')`);
    barrido();
    ok(sql(`select string_agg(query, ',' order by at) from search_logs where query like '%${TAG}'`) === `nueva ${TAG}`, 'retener_busquedas_dias (90): la búsqueda de hace 91 días se borró; la de hoy queda');
    ok(sql(`select count(*) from otp_codes where phone = '+15555550199' and created_at < now() - interval '7 days'`) === '0', 'retener_codigos_dias (7): el código de hace 8 días se borró');
    ok(sql(`select count(*) from sessions where token_hash = 'd9d-${RUN}'`) === '0', 'retener_sesiones_dias (400): la sesión vencida hace 402 días se borró');
    ok(sql(`select status || '|' || url || '|' || (purged_at is not null) from media where id = '${doc}'`) === 'removed|privado/borrada|true', 'retener_doc_reclamo_dias (90): la foto del documento salió del almacén; queda que hubo un documento');
    // Un escaneo de hace 14 meses (con su sesión de puerta), dentro de una transacción que se deshace: un escaneo no se borra después.
    const esc = enRollback(`set local session_replication_role = replica;
      insert into door_sessions (id, event_date_id, event_id, business_id, city_id, user_id, member_user_id, door_name, started_at) overriding system value
        select -1, d.id, d.event_id, e.business_id, d.city_id, '${uid(ADM)}', '${uid(ADM)}', 'Principal', now() - interval '14 months' from event_dates d join events e on e.id = d.event_id order by d.id limit 1;
      insert into ticket_scans (id, event_date_id, event_id, city_id, session_id, user_id, door_name, kind, direction, result, resolution, code_hash, device, at_server, created_at)
        select gen_random_uuid(), s.event_date_id, s.event_id, s.city_id, s.id, s.user_id, 'Principal', 'unknown', 'in', 'not_found', 'rejected', repeat('b', 64), gen_random_uuid(), now() - interval '14 months', now() - interval '14 months' from door_sessions s where s.id = -1;
      set local session_replication_role = origin;
      perform escaneos_retener(1000);
      select string_agg((purged_at is not null) || '/' || (code_hash is null) || '/' || (device is null), ',') into r from ticket_scans where at_server < now() - interval '13 months';`);
    ok(esc && esc.split(',').every((x) => x === 'true/true/true'), `retener_escaneos_meses (13): un escaneo de hace 14 meses queda solo en cifras (${esc})`);

    // ── 11 · Fusionar cuentas: una persona no basta ──
    console.log('11 · Fusionar cuentas con dos personas');
    sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${F1}', now(), 'Fusion', 'Uno', 'hzl', true), ('+1${F2}', now(), 'Fusion', 'Dos', 'hzl', true)`);
    const U1 = uid(F1), U2 = uid(F2);
    sql(`insert into favorites (user_id, kind, target_id) values ('${U1}', 'business', '${BIZ}')`);
    // 29 nov (0240) · Fusion Uno sigue a Fusion Dos: al fusionar, ese seguimiento se queda en la fusionada (nadie se sigue a sí mismo) y Privacidad lo dice.
    sql(`insert into follows (follower_user_id, target_kind, target_id) values ('${U1}', 'user', '${U2}')`);
    // 28 nov (0237) · Un comentario de la Comunidad (en una publicación de X) y su lugar en la lista de acceso anticipado: el mapa dice que la fusión los
    // mueve, y antes la base no dejaba cambiar el autor de un comentario ni la persona de la lista (la fusión de quien comentó fallaba ENTERA). La
    // lista, de una ciudad que todavía no está (sin número de fundador: ese número es de la ciudad y no se gasta aquí).
    const PX = sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, topic, body, lang) values ('hzl', 'user', '${UX}', 'pregunta', 'hogar', 'Donde arreglan una nevera ${TAG}', 'es') returning id`).split('\n')[0];
    const CM = sql(`insert into com_comments (post_id, city_id, author_user_id, body, lang) values (${PX}, 'hzl', '${U1}', 'En la Broad hay uno bueno ${TAG}', 'es') returning id`).split('\n')[0];
    const EA = sql(`insert into early_access (user_id, zip, asked_city, lang, is_test) values ('${U1}', '19020', 'CP 19020', 'es', true) returning id`).split('\n')[0];
    const cad2 = await ctxDesk(b), adm = await cad2.newPage(); await entrarComo(adm, ADM);
    await adm.goto(B + `/admin/usuarios/${U1}?tab=privacidad`); await adm.getByText('FUSIONAR CUENTAS').first().waitFor(); await shot(adm, 'u360-privacidad-1360');
    await t(adm, 'Fusionar con otra cuenta').click();
    await adm.locator('input[aria-label^="TELÉFONO DE LA OTRA CUENTA"]').fill(F2); await confirmar(adm, { motivo: `Cambió de número ${TAG}`, cta: 'Enviar a la cola' });
    await adm.getByText(/Pedido de fusión en Cambios sensibles/).first().waitFor();
    const CS = sql(`select id from sensitive_changes where type = 'mergeUser' and target_id = '${U1}' and status = 'pending'`);
    ok(!!CS && sql(`select payload->>'into' from sensitive_changes where id = '${CS}'`) === U2, 'Ana pide la fusión: queda en Cambios sensibles');
    await adm.goto(B + '/admin/colas?cola=cambio'); await adm.locator('text=/Fusionar cuentas · Fusion Uno/').first().click(); await adm.locator('text=/Lo pediste tú/').first().waitFor();
    ok(!(await adm.getByText('Aplicar cambio', { exact: true }).count()), 'quien la pidió no la aplica («Lo pediste tú», sin «Aplicar cambio»)');
    let dbR = ''; try { sql(`insert into account_merges (from_user_id, to_user_id, requested_by, approved_by, reason) values ('${U1}', '${U2}', '${uid(ADM)}', '${uid(ADM)}', 'una sola persona')`); } catch (e) { dbR = String(e.stderr ?? e.message); }
    ok(/account_merges_check/.test(dbR), 'la base tampoco deja fusionar con una sola persona (approved_by <> requested_by)');
    ok(sql(`select status from users where id = '${U1}'`) === 'active', 'nada cambió todavía');
    const cbt = await ctxDesk(b), bt = await cbt.newPage(); await entrarComo(bt, BETO);
    await bt.goto(B + '/admin/colas?cola=cambio'); await bt.locator('text=/Fusionar cuentas · Fusion Uno/').first().click(); await t(bt, 'Aplicar cambio').click();
    await confirmar(bt, { motivo: `Confirmado con la persona ${TAG}`, cta: 'Aplicar' }); await bt.getByText(/Las cuentas quedaron fusionadas/).first().waitFor();
    ok(sql(`select status || '|' || merged_into || '|' || coalesce(phone, 'null') from users where id = '${U1}'`) === `merged|${U2}|null`, 'Beto (otra persona) la aplica: la cuenta queda fusionada en la otra, sin teléfono');
    ok(sql(`select count(*) from favorites where user_id = '${U2}' and target_id = '${BIZ}'`) === '1' && sql(`select count(*) from favorites where user_id = '${U1}'`) === '0', 'lo suyo (el guardado) pasó a la otra cuenta');
    ok(sql(`select (requested_by <> approved_by)::text from account_merges where from_user_id = '${U1}'`) === 'true', 'account_merges: la pidió una persona y la aprobó otra');
    ok(sql(`select author_user_id from com_comments where id = ${CM}`) === U2, 'la fusión movió su comentario de la Comunidad a la otra cuenta (com_comments.author_user_id)');
    ok(sql(`select user_id from early_access where id = ${EA}`) === U2, 'la fusión movió su lugar en la lista de acceso anticipado (early_access.user_id)');
    ok(sql(`select (tables ? 'com_comments.author_user_id')::text || '|' || (tables ? 'early_access.user_id')::text from account_merges where from_user_id = '${U1}'`) === 'true|true', 'account_merges anota las dos tablas');
    ok(sql(`select string_agg(follower_user_id::text, ',') from follows where target_kind = 'user' and target_id = '${U2}'`) === U1 && sql(`select stayed->>'follows.follower_user_id' from account_merges where from_user_id = '${U1}'`) === '1',
      'el seguimiento a la cuenta que queda se queda en la fusionada (nadie se sigue a sí mismo) y account_merges.stayed lo anota');
    // Al revés, en la base (se deshace): fuera de una fusión el autor de un comentario y la persona de la lista no cambian; con la variable de OTRO par
    // tampoco; con la de la fusión, el comentario sigue sin cambiar de publicación. Y lo de la fusión de verdad sí cambia (la comprobación corrió), con
    // la insignia Fundadores para la cuenta que queda cuando la lista con su número pasa a ella.
    const rev = enRollback(`
      begin update com_comments set author_user_id = '${U1}' where id = ${CM}; r := 'sin: cambió'; exception when others then r := 'sin: ' || sqlerrm; end;
      perform set_config('tl.fusion', '${U2}>${UX}', true);
      begin update com_comments set author_user_id = '${U1}' where id = ${CM}; r := r || ' | otro par: cambió'; exception when others then r := r || ' | otro par: ' || sqlerrm; end;
      begin update early_access set user_id = '${U1}' where id = ${EA}; r := r || ' | lista: cambió'; exception when others then r := r || ' | lista: ' || sqlerrm; end;
      perform set_config('tl.fusion', '${U2}>${U1}', true);
      begin update com_comments set author_user_id = '${U1}', post_id = ${PO} where id = ${CM}; r := r || ' | publicación: cambió'; exception when others then r := r || ' | publicación: ' || sqlerrm; end;
      update com_comments set author_user_id = '${U1}' where id = ${CM};
      r := r || ' | ese par: ' || (select author_user_id::text = '${U1}' from com_comments where id = ${CM});
      declare a uuid; z uuid; e bigint; begin
        insert into users (phone, first_name, home_city_id, is_test) values ('+1998' || lpad(floor(random() * 10000000)::text, 7, '0'), 'Fundadora', 'hzl', true) returning id into a;
        insert into users (phone, first_name, home_city_id, is_test) values ('+1998' || lpad(floor(random() * 10000000)::text, 7, '0'), 'Queda', 'hzl', true) returning id into z;
        insert into early_access (user_id, zip, city_id, lang, is_test) values (a, '18201', 'hzl', 'es', true) returning id into e;
        perform set_config('tl.fusion', a::text || '>' || z::text, true);
        update early_access set user_id = z where id = e;
        r := r || ' | insignia: ' || (select coalesce(x.founder_vecino_n is not null and u.founder, false) from early_access x join users u on u.id = x.user_id where x.id = e);
      end;`);
    ok(rev === 'sin: un comentario no cambia de publicación, de hilo ni de autor | otro par: un comentario no cambia de publicación, de hilo ni de autor | lista: la lista no cambia de persona ni de fecha | publicación: un comentario no cambia de publicación, de hilo ni de autor | ese par: true | insignia: true',
      `sin la fusión (o con la de otro par) la base no deja cambiar el autor de un comentario ni la persona de la lista; la publicación nunca; la fusión sí, con la insignia (${rev})`);
    await adm.goto(B + `/admin/usuarios/${U2}?tab=privacidad`); await adm.getByText('Otra cuenta se fusionó en esta').first().waitFor(); ok(true, 'Usuarios 360° › Privacidad muestra la fusión');
    ok((await texto(adm)).includes('1 fila se quedó en la fusionada: apuntaba a la cuenta que quedó o esa cuenta ya la tenía'), 'Privacidad dice cuántas filas se quedaron en la fusionada por apuntar a la cuenta que quedó'); await shot(adm, 'u360-fusion-quedan-1360');
    { const ct = await ctxTel(b), pt = await ct.newPage(); await entrarComo(pt, ADM); await pt.goto(B + `/admin/usuarios/${U2}?tab=privacidad`); await pt.getByText('Otra cuenta se fusionó en esta').first().waitFor();
      ok((await texto(pt)).includes('1 fila se quedó en la fusionada: apuntaba a la cuenta que quedó o esa cuenta ya la tenía'), 'lo mismo en el teléfono (390)'); await shot(pt, 'u360-fusion-quedan-390'); await ct.close(); }
    // 29 nov (0244) · La purga de la cuenta que quedó (sus 30 días, reloj movido) purga también la fusionada (fusionadas_en): lo que se quedó en ella (su
    // seguimiento a la cuenta que quedó) se borra con la cuenta, y cada una deja su corrida completa y su marca; la fusionada queda borrada con su fusión anotada.
    sql(`update users set delete_at = now() - interval '1 minute', delete_reason = 'priv' where id = '${U2}'`);
    barrido();
    ok(sql(`select string_agg((r.user_id = '${U2}')::text || ':' || r.ok || ':' || r.pending_n, ',' order by r.user_id = '${U2}') from purge_runs r where r.user_id in ('${U1}', '${U2}')`) === 'false:true:0,true:true:0',
      'la purga de la cuenta que quedó purga también la fusionada: las dos con su corrida completa, sin nada pendiente');
    ok(sql(`select count(*) from follows where follower_user_id = '${U1}'`) === '0' && sql(`select status || '|' || (purged_at is not null) || '|' || merged_into || '|' || first_name from users where id = '${U1}'`) === `deleted|true|${U2}|Cuenta borrada`
      && sql(`select count(*) from datos_purga_pendiente('${U1}', null)`) === '0',
      'lo que se quedó en la fusionada se borra con la cuenta que quedó (su seguimiento); la fusionada queda «Cuenta borrada», con su marca y la fusión anotada (merged_into)');
    // 29 nov (0246 · LAUNCH 9b «Fusión 0244: lo que dejó la tercera revisión de Fable») · El reporte «coi» que abre la fusión es de To'Latino
    // (by_system): Colas lo dice «To'Latino (automático)», con su motivo en ES/EN, sin el nombre de quien aplicó la fusión ni la nota interna. La fila,
    // tal cual la escribe fusionar (a nombre de Beto, quien aplica), sobre una reseña de X; escritorio y teléfono.
    const RV = sql(`insert into reviews (business_id, city_id, user_id, src, stars, body, lang) values ('${BIZ}', 'hzl', '${UX}', 'vis', 5, 'Muy buena comida y buen trato siempre ${TAG}', 'es') returning id`).split('\n')[0];
    sql(`insert into content_reports (target_kind, target_id, business_id, city_id, reporter_user_id, reason, note, by_system) values ('review', '${RV}', '${BIZ}', 'hzl', '${uid(BETO)}', 'coi', 'Fusión de cuentas: reseña de la cuenta fusionada a un negocio de la cuenta que quedó (la misma persona).', true)`);
    const QR = sql(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('rep', 'review', '${RV}', '${BIZ}', 'hzl') returning id`).split('\n')[0];
    const BN = sql(`select coalesce(nullif(trim(coalesce(first_name, '') || ' ' || coalesce(left(last_name, 1), '')), ''), 'Beto') from users where id = '${uid(BETO)}'`);
    const coiDice = (T) => T.includes("To'Latino (automático)") && T.includes('Fusión de cuentas: la reseña de la cuenta que se fusionó a un negocio de la cuenta que quedó (la misma persona).')
      && !T.includes('reseña de la cuenta fusionada a un negocio') && !T.includes(`Lo reportó ${BN}`) && !new RegExp(`REPORTADO POR\\s+${BN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(T);
    await adm.goto(B + `/admin/colas?caso=${QR}`); await adm.getByText('REPORTADO POR').first().waitFor();
    ok(coiDice(await texto(adm)), "Colas › Reportes de contenido: el reporte «coi» de la fusión dice «To'Latino (automático)» y por qué, sin el nombre de quien la aplicó ni la nota interna (1360)");
    await shot(adm, 'cola-coi-sistema-1360');
    { const ct = await ctxTel(b), pt = await ct.newPage(); await entrarComo(pt, ADM); await pt.goto(B + `/admin/colas?caso=${QR}`); await pt.getByText('REPORTADO POR').first().waitFor();
      ok(coiDice(await texto(pt)), 'lo mismo en el teléfono (390)'); await shot(pt, 'cola-coi-sistema-390'); await ct.close(); }
    sql(`update queue_items set status = 'decided', decision = 'mantener', reason = 'Prueba ${TAG}', decided_at = now() where id = ${QR}`);
    sql(`update content_reports set status = 'dismissed', decided_at = now() where target_kind = 'review' and target_id = '${RV}' and status = 'open'`);
    // 29 nov (0246) · Las fotos de una purga salen del almacén después de su commit; la que no salió espera su reintento y Privacidad lo dice. Una corrida
    // completa con dos fotos anotadas: una salió, la otra espera (su próximo intento, mañana: el barrido no la toca en esta prueba).
    const UP = sql(`insert into users (phone, first_name, home_city_id, status, is_test) values (null, 'Cuenta borrada', 'hzl', 'deleted', true) returning id`).split('\n')[0];
    const RP = sql(`insert into purge_runs (user_id, city_id, delete_at, started_at, tables_n, rows_n, pending_n, businesses_n, media_n, ok, is_test) values ('${UP}', 'hzl', now() - interval '1 day', now(), 10, 20, 0, 0, 2, true, true) returning id`).split('\n')[0];
    sql(`insert into media_deletions (run_id, url, w, done_at) values (${RP}, '/medios/n/prueba-d9d-a-${RUN}.jpg', 900, now())`);
    sql(`insert into media_deletions (run_id, url, w, attempts, last_error, next_at) values (${RP}, '/medios/n/prueba-d9d-b-${RUN}.jpg', 900, 1, 'almacenamiento 503: prueba d9d', now() + interval '1 day')`);
    await adm.goto(B + `/admin/usuarios/${UP}?tab=privacidad`); await adm.getByText('BORRADO A LOS 30 DÍAS').first().waitFor();
    { const T = await texto(adm); ok(/FOTOS FUERA DEL ALMACÉN\s+1\b/.test(T) && T.includes('1 foto espera salir del almacén: el barrido la reintenta solo.'), 'Privacidad: de las 2 fotos de la purga, 1 salió del almacén y 1 espera su reintento (lo dice) (1360)'); }
    await shot(adm, 'u360-purga-fotos-esperan-1360');
    { const ct = await ctxTel(b), pt = await ct.newPage(); await entrarComo(pt, ADM); await pt.goto(B + `/admin/usuarios/${UP}?tab=privacidad`); await pt.getByText('BORRADO A LOS 30 DÍAS').first().waitFor();
      ok((await texto(pt)).includes('1 foto espera salir del almacén: el barrido la reintenta solo.'), 'lo mismo en el teléfono (390)'); await shot(pt, 'u360-purga-fotos-esperan-390'); await ct.close(); }
    sql(`update media_deletions set done_at = now() where run_id = ${RP} and done_at is null`);
    // 29 nov (0248 · LAUNCH 9b «Fusión 0246: lo que dejó la cuarta revisión de Fable») · Las fotos que pasaron de los intentos de Configuración › Retención
    // están en UNA alerta al equipo de su purga (media_deletion_alerts, ya avisada): Privacidad las pone aparte, en rojo, con sus intentos y el texto
    // completo del último error del almacén; la que solo espera sigue en su nota amarilla («la reintenta», con una). Una corrida con cuatro fotos: una
    // salió, una espera y dos están en la alerta (su próximo intento, mañana: el barrido no las toca). Escritorio y teléfono.
    const UAL = sql(`insert into users (phone, first_name, home_city_id, status, is_test) values (null, 'Cuenta borrada', 'hzl', 'deleted', true) returning id`).split('\n')[0];
    const RAL = sql(`insert into purge_runs (user_id, city_id, delete_at, started_at, tables_n, rows_n, pending_n, businesses_n, media_n, ok, is_test) values ('${UAL}', 'hzl', now() - interval '1 day', now(), 10, 20, 0, 0, 4, true, true) returning id`).split('\n')[0];
    const AAL = sql(`insert into media_deletion_alerts (run_id, media_n, notified_at) values (${RAL}, 2, now()) returning id`).split('\n')[0];
    sql(`insert into media_deletions (run_id, url, w, done_at) values (${RAL}, '/medios/n/prueba-d9d-c-${RUN}.jpg', 900, now())`);
    sql(`insert into media_deletions (run_id, url, w, attempts, last_error, next_at) values (${RAL}, '/medios/n/prueba-d9d-d-${RUN}.jpg', 900, 2, 'almacenamiento 503: prueba d9d', now() + interval '1 day')`);
    sql(`insert into media_deletions (run_id, url, w, attempts, last_error, next_at, alert_id) values (${RAL}, '/medios/n/prueba-d9d-e-${RUN}.jpg', 900, 12, 'almacenamiento 403: AccessDenied (prueba d9d)', now() + interval '1 day', ${AAL}),
      (${RAL}, '/medios/n/prueba-d9d-f-${RUN}.jpg', 900, 11, 'almacenamiento 503: prueba d9d', now() + interval '1 day', ${AAL})`);
    const alertaDice = (T) => /FOTOS FUERA DEL ALMACÉN\s+1\b/.test(T) && T.includes('1 foto espera salir del almacén: el barrido la reintenta solo.')
      && T.includes('2 fotos no salen del almacén después de 12 intentos: se avisó a los Admins. El barrido sigue reintentando y la alerta se cierra sola cuando no quede ninguna. Último error: almacenamiento 403: AccessDenied (prueba d9d)');
    await adm.goto(B + `/admin/usuarios/${UAL}?tab=privacidad`); await adm.getByText('BORRADO A LOS 30 DÍAS').first().waitFor();
    ok(alertaDice(await texto(adm)), 'Privacidad: las fotos de una alerta al equipo van aparte, con sus intentos y el último error; la que solo espera sigue en su nota (1360)');
    await shot(adm, 'u360-purga-foto-alerta-1360');
    { const ct = await ctxTel(b), pt = await ct.newPage(); await entrarComo(pt, ADM); await pt.goto(B + `/admin/usuarios/${UAL}?tab=privacidad`); await pt.getByText('BORRADO A LOS 30 DÍAS').first().waitFor();
      ok(alertaDice(await texto(pt)), 'lo mismo en el teléfono (390)'); await shot(pt, 'u360-purga-foto-alerta-390'); await ct.close(); }
    sql(`update media_deletions set done_at = now() where run_id = ${RAL} and done_at is null`);
    sql(`update media_deletion_alerts set closed_at = now(), close_notified_at = now() where id = ${AAL} and closed_at is null`);
    // 29 nov (0250 · revisión de Fable de 415550c) · La foto de una purga cuyo archivo usa otra foto viva (la galería del negocio copiada en una novedad)
    // no sale del almacén: su fila de la purga queda hecha con shared_at y Privacidad no la cuenta como «fuera del almacén» y lo dice. Una corrida con dos
    // fotos: una salió y la otra se quedó por compartida (lo prueba de verdad huerf9b con purgarCuenta).
    const USH = sql(`insert into users (phone, first_name, home_city_id, status, is_test) values (null, 'Cuenta borrada', 'hzl', 'deleted', true) returning id`).split('\n')[0];
    const RSH = sql(`insert into purge_runs (user_id, city_id, delete_at, started_at, tables_n, rows_n, pending_n, businesses_n, media_n, ok, is_test) values ('${USH}', 'hzl', now() - interval '1 day', now(), 10, 20, 0, 0, 2, true, true) returning id`).split('\n')[0];
    sql(`insert into media_deletions (run_id, url, w, done_at) values (${RSH}, '/medios/n/prueba-d9d-g-${RUN}.jpg', 900, now())`);
    sql(`insert into media_deletions (run_id, url, w, done_at, shared_at) values (${RSH}, '/medios/n/prueba-d9d-h-${RUN}.jpg', 900, now(), now())`);
    const compartidaDice = (T) => /FOTOS FUERA DEL ALMACÉN\s+1\b/.test(T) && T.includes('1 foto se quedó en el almacén porque otra foto viva usa el mismo archivo (una copia: la foto de la galería de un negocio en una novedad). Su fila se vació: la persona ya no aparece en ella.');
    await adm.goto(B + `/admin/usuarios/${USH}?tab=privacidad`); await adm.getByText('BORRADO A LOS 30 DÍAS').first().waitFor();
    ok(compartidaDice(await texto(adm)), 'Privacidad: la foto que se quedó porque otra foto viva usa su archivo no cuenta como «fuera del almacén» y lo dice (1360)');
    await shot(adm, 'u360-purga-foto-compartida-1360');
    { const ct = await ctxTel(b), pt = await ct.newPage(); await entrarComo(pt, ADM); await pt.goto(B + `/admin/usuarios/${USH}?tab=privacidad`); await pt.getByText('BORRADO A LOS 30 DÍAS').first().waitFor();
      ok(compartidaDice(await texto(pt)), 'lo mismo en el teléfono (390)'); await shot(pt, 'u360-purga-foto-compartida-390'); await ct.close(); }
    // Retención en Configuración (con sus límites).
    await adm.goto(B + '/admin/sistema/configuracion'); await adm.getByText('RETENCIÓN · CUÁNTO SE GUARDA').first().waitFor();
    { const T = await texto(adm); ok(['Escaneos de la puerta · meses con el detalle', 'Foto del documento de un reclamo', 'Búsquedas', 'Descargar mis datos · uno cada', 'Se guardan las conversaciones'].every((x) => T.includes(x)), 'Sistema › Configuración › Retención: las claves nuevas y las que ya corrían, con sus límites'); }
    ok((await texto(adm)).includes('Borrado a los 30 días · alerta por una foto que no sale del almacén'), 'Sistema › Configuración › Retención: los intentos tras los que una foto que no sale del almacén avisa al equipo (0248)');
    { const T = await texto(adm); ok(T.includes('Barrido del almacén · archivos que revisa en cada vuelta') && T.includes('Barrido del almacén · edad mínima para sacar un archivo'),
      'Sistema › Configuración › Retención: el tope por vuelta y la edad mínima del barrido de huérfanas del almacén (0250)'); }
    await shot(adm, 'configuracion-retencion-1360');
    // 29 nov (0250 · LAUNCH 9b «Purga 0248: la fila de una foto se da por hecha cuando su lista de llaves está completa») · Sistema › Salud: el barrido de
    // huérfanas del almacén de fotos (lib/almacen-huerfanas.ts): cuántos sacó, cuántos quedan sin explicar (con su llave y por qué) y la última vuelta. El
    // barrido real corre primero (su vuelta, contra el Garage de la corrida); después una pasada ya cerrada y ya avisada (sin aviso nuevo) con un archivo
    // sacado y uno sin explicar de esta prueba (las ramas y el almacén de verdad los prueba huerf9b). Las cifras de la pantalla, las de la base.
    barrido();
    const PH = sql(`insert into media_orphan_passes (started_at, finished_at, prefix, seen_n, live_n, removed_n, removed_bytes, unexplained_n, alert_at, alert_n)
                    values (now() - interval '1 minute', now(), 'privado/rev/', 3, 1, 1, 52000, 1, now(), 1) returning id`).split('\n')[0];
    const { randomUUID } = require('crypto'), KH = `n/${randomUUID()}.jpg`, KS = `n/${randomUUID()}.w640.webp`;
    sql(`insert into media_orphans (key, state, reason, bytes, object_at, first_pass_id, last_pass_id) values ('${KH}', 'sin_explicar', 'sin_fila', 48000, now() - interval '3 hours', ${PH}, ${PH})`);
    sql(`insert into media_orphans (key, state, reason, bytes, object_at, first_pass_id, last_pass_id, removed_at) values ('${KS}', 'sacada', 'purgada', 52000, now() - interval '3 hours', ${PH}, ${PH}, now() - interval '1 hour')`);
    const saludDice = (T) => {
      const sac = sql(`select coalesce(sum(removed_n), 0) from media_orphan_passes`), sin = sql(`select count(*) from media_orphans where state = 'sin_explicar'`);
      return T.includes('ALMACÉN DE FOTOS · ARCHIVOS SIN SU FOTO') && T.includes(`Sacados: ${sac}`) && T.includes(`Sin explicar: ${sin}`) && /Última vuelta: /.test(T)
        && T.includes('Ninguna fila los explica: no se borran (borrar lo desconocido no tiene vuelta atrás). Se avisa a los Admins una vez por pasada.')
        && T.includes('SIN EXPLICAR · LOS ÚLTIMOS (NO SE BORRAN)') && T.includes(KH) && T.includes('ninguna fila con su nombre') && !T.includes(KS);
    };
    await adm.goto(B + '/admin/sistema/salud'); await adm.getByText('ALMACÉN DE FOTOS · ARCHIVOS SIN SU FOTO').first().waitFor();
    ok(saludDice(await texto(adm)), 'Sistema › Salud: el barrido de huérfanas del almacén (cuántos sacó, cuántos quedan sin explicar con su llave y por qué, y la última vuelta) (1360)');
    await shot(adm, 'salud-huerfanas-1360');
    { const ct = await ctxTel(b), pt = await ct.newPage(); await entrarComo(pt, ADM); await pt.goto(B + '/admin/sistema/salud'); await pt.getByText('ALMACÉN DE FOTOS · ARCHIVOS SIN SU FOTO').first().waitFor();
      ok(saludDice(await texto(pt)), 'lo mismo en el teléfono (390)'); await shot(pt, 'salud-huerfanas-390');
      // Y el bloque, a la vista del teléfono (lo que el fundador mira), sin la página entera.
      await pt.getByText('ALMACÉN DE FOTOS · ARCHIVOS SIN SU FOTO').first().evaluate((e) => { e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -140); }); // la barra fija de arriba
      await pt.screenshot({ path: OUT + 'd9d-salud-huerfanas-390-bloque.png' }); await ct.close(); }
    // Nada se borra: la de la prueba queda resuelta (ya no la cuenta Salud).
    sql(`update media_orphans set state = 'ya_no_esta', resolved_at = now() where key = '${KH}' and state = 'sin_explicar'`);
    await cad2.close(); await cbt.close();
    console.log(`\n✓ datos9d: ${n} comprobaciones`);
  } finally {
    // Lo de la prueba: nada se borra (estados); lo que lleva la marca de la corrida queda apagado o sin efecto.
    sql(`update search_alerts set removed_at = now() where removed_at is null and query like '%[d9d %'`);
    await b.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
