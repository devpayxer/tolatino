// 9t · Mensajes (2p): fotos en el chat y «Ver traducción» ES↔EN (sigue a msg2p y a vec9m §1). Marisol (vecina) ↔ Sabor Dominicano (Pedro, dueño).
// 1) La vecina elige una foto (con metadatos de la cámara) → miniatura con «Quitar foto» → la quita y la vuelve a elegir → la manda con texto.
//    Sin el servicio de imágenes (servir.sh no lo enciende) la foto queda EN REVISIÓN: ella la ve con «EN REVISIÓN»; el negocio ve «Foto en
//    revisión» y la dirección privada le da 404; la foto se guardó sin metadatos, privada (no-store) y nadie más la ve; hay caso en «medios».
// 2) El Super Admin la ve por el caso (queda en la auditoría) y «Está bien» → el panel abierto la muestra en vivo y al negocio ya se la deja ver.
// 3) Topes del servidor: un archivo que no es foto (415) y uno de más de 12 MB (413).
// 4) El negocio manda SOLO una foto desde el panel → en revisión → el equipo la quita con motivo → la vecina ve «Foto quitada por To’Latino» y
//    Pedro recibe el motivo (mod_hide). La foto quitada ya no se sirve a nadie.
// 5) Con la regla de fotos apagada (Auto-moderación) la foto se ve al instante (y se vuelve a encender como estaba).
// 5b) Una foto subida y nunca mandada: pasadas 24 h el barrido la saca del almacén (purged_at, «sin_enviar»); una ya enviada no se toca.
// F3b (22 nov) · 2b) La miniatura baja la variante de su ancho (?w=640) por la misma ruta, con el mismo permiso (otra persona y sin sesión: 404) y
//    cabeceras privadas; 5b) la purga se lleva también sus variantes del almacén.
// 6) «Ver traducción» con un traductor DE MENTIRA solo para esta prueba (stub-traductor.cjs; dice «[stub→es]»): el negocio escribe en inglés → la
//    vecina (app en español) ve «Ver traducción» → la traducción con «Ver original»; el original no cambia en la base; la segunda vez sale de la
//    caché; lo suyo no trae botón. Al revés: la vecina escribe en inglés → el panel (español) lo ofrece. El Super Admin ve el original.
// Preparación propia: El Compa apagado en el negocio mientras dura, conversación sin bloqueo, horario abierto. Todo se devuelve como estaba.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const { configLista } = require('../lib/config-lista.cjs'); // 22 nov · la Configuración llegó al servidor (mira que la escucha viva), en vez de dormir 16 s
const { subirCrudoNode } = require('../lib/subida-cruda.cjs');
const { elegirFoto } = require('../lib/elegir-foto.cjs'); // como una persona: tocar «Agregar una foto» y elegir (no el input escondido)
const { chromium } = require('playwright'); const { execSync, spawn } = require('child_process');
const fs = require('fs');
const NN = require('../lib/negocio-nuevo.cjs');
const { quitarDelAlmacen } = require('../lib/almacen-quitar.cjs'); // 22 nov · el caso «la fila vive y el archivo no está»
const S = ENT.S, OUT = S + '/cap/', B = ENT.B, BIZ = 'sabor-dominicano', PORT = ENT.P.traductor, STUB = `http://127.0.0.1:${PORT}`, TAG = '[m9t]';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 24; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
const sh = (c) => execSync(c, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
// Pedir una dirección con la sesión de esa página: estado, tipo, caché y los bytes (para ver que no lleva metadatos).
const traerFoto = (p, u) => p.evaluate(async (u) => { const r = await fetch(u, { cache: 'no-store' }); const b = new Uint8Array(await r.arrayBuffer()); let s = ''; for (const x of b.slice(0, 4096)) s += String.fromCharCode(x); return { st: r.status, ct: r.headers.get('content-type'), cc: r.headers.get('cache-control'), cab: s }; }, u);
// F3b · Pedir una dirección con la sesión de esa página y un Accept dado: estado, tipo, caché, Vary y el peso.
const traerVar = (p, u, accept) => p.evaluate(async ([u, a]) => { const r = await fetch(u, { cache: 'no-store', headers: { accept: a } }); const b = await r.arrayBuffer(); return { st: r.status, ct: r.headers.get('content-type'), cc: r.headers.get('cache-control'), vary: r.headers.get('vary'), n: b.byteLength }; }, [u, accept]);
const WEBP = 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8';
const subirCrudo = (p, tipo, n) => p.evaluate(async ([tipo, n]) => { const fd = new FormData(); fd.append('foto', new Blob([new Uint8Array(n)], { type: tipo }), 'x.bin'); return (await fetch('/api/mensajes/foto', { method: 'POST', body: fd })).status; }, [tipo, n]);
const MARI = "(select id from users where phone='+15705550122')", PEDRO = "(select id from users where phone='+15705550133')";
const TH = `(select id from chat_threads where user_id = ${MARI} and business_id = '${BIZ}')`;
const stubN = async () => (await fetch(`${STUB}/__n`)).json();
let T0 = null, stub = null, COMPA0 = null, IMG0 = null, horario = null, trad = false, SVC0 = false;
// El servicio propio de imágenes (services/moderacion-img, :8790): com5d lo enciende y lo deja encendido. Esta prueba necesita «sin servicio»
// (la foto queda en revisión, nunca abierta): lo apaga mientras dura y, si estaba encendido, lo vuelve a encender igual que com5d.
const saludImg = () => { try { return JSON.parse(execSync(`curl -s -m 3 localhost:${ENT.P.moderacion}/salud`).toString()).ok === true; } catch { return false; } };
const servicioImg = (on) => {
  if (!on) { try { execSync(`pkill -f '${ENT.RAIZ}/services/moderacion-img/app.py'`); } catch { /* ya estaba */ } return; }
  if (!fs.existsSync(ENT.rec('imgvenv/bin/python'))) return;
  spawn(ENT.rec('imgvenv/bin/python'), ['-I', ENT.RAIZ + '/services/moderacion-img/app.py'], { env: { ...process.env, PUERTO: String(ENT.P.moderacion) }, detached: true, stdio: 'ignore' }).unref();
};
const stubArriba = async () => { stub = spawn('node', [ENT.RAIZ + '/pruebas/lib/stub-traductor.cjs', String(PORT)], { stdio: 'ignore' }); ok(await espera(async () => { try { await stubN(); return true; } catch { return false; } }, 5000), 'esperaba: el servidor de prueba (stub) contesta'); };
const stubAbajo = async () => { if (stub) { stub.kill(); stub = null; } };
const servidor = (url) => console.log('  ·', sh(`SOLO=servir TRADUCTOR_URL=${url ?? ''} bash ${ENT.RAIZ}/pruebas/servir/servir.sh`));
const limpiar = () => {
  try {
    sql(`update chat_threads set blocked_at = null, blocked_by = null where business_id = '${BIZ}'`);
    if (COMPA0 === 'true') sql(`update compa_business_settings set enabled = true where business_id = '${BIZ}'`);
    if (IMG0 !== null) sql(`update mod_rules set enabled = ${IMG0 === 'true'} where key = 'img'`);
    // Los casos de esta prueba que queden abiertos (si falló a medias) se cierran; ugc_translations es derivado (una caché): lo de la prueba se tira.
    sql(`update queue_items set status = 'decided', decision = 'prueba', decided_at = now() where status = 'open' and queue = 'medios' and subject_kind = 'media' and subject_id in (select media_id::text from chat_messages where thread_id = ${TH} and media_id is not null)`);
    sql(`delete from ugc_translations where target_kind = 'chat_message' and target_id in (select id from chat_messages where thread_id = ${TH})`);
    sql(`delete from ugc_translation_uses where who in ('u:' || ${MARI}::text, 'u:' || ${PEDRO}::text)`);
    // 13 dic · El tope de fotos (30 por hora por persona, rutas/mensajes/foto) cuenta las filas de media de la hora: repetir la prueba (o repasarla tras una
    // roja) las acumulaba hasta dar 429 en «Agregar una foto». Las fotos que subió ESTA corrida se envejecen 3 h al terminar (la fila queda; es solo el
    // arreglo de la prueba en la base local, como lo de arriba).
    if (T0) sql(`update media set created_at = created_at - interval '3 hours' where owner_kind = 'chat' and uploaded_by in (${MARI}, ${PEDRO}) and created_at >= '${T0}'`);
    if (horario) { horario(); horario = null; }
    if (SVC0 && !saludImg()) servicioImg(true);
  } catch { /* lo que se pudo */ }
};
(async () => {
  T0 = sql(`select clock_timestamp()`);
  COMPA0 = sql(`select coalesce((select enabled::text from compa_business_settings where business_id = '${BIZ}'), '')`);
  IMG0 = sql(`select coalesce((select enabled::text from mod_rules where key = 'img'), 'true')`);
  if (COMPA0 === 'true') sql(`update compa_business_settings set enabled = false where business_id = '${BIZ}'`);
  sql(`update mod_rules set enabled = true where key = 'img'`);
  SVC0 = saludImg();
  if (SVC0) { servicioImg(false); if (!(await espera(async () => !saludImg(), 8000))) throw new Error('PRECONDICIÓN el servicio de imágenes no se apagó'); }
  // La app guarda las reglas 15 s (reglasMod) pero se olvidan por aviso de la base: si la prueba anterior las había apagado, hay que esperar a que llegue el cambio o la foto saldría «visible».
  await configLista({ que: 'las reglas de moderación' });
  sql(`update chat_threads set blocked_at = null, blocked_by = null where business_id = '${BIZ}'`);
  sql(`update businesses set chat_auto_reply = false where id = '${BIZ}'`);
  horario = NN.abiertoTodoElDia(BIZ);
  // Base local de pruebas: la conversación de prueba empieza vacía, como en msg2p (la app nunca borra; esto es solo el arreglo de la prueba).
  sql(`delete from ugc_translations where target_kind = 'chat_message' and target_id in (select id from chat_messages where thread_id = ${TH})`);
  sql(`delete from chat_messages where thread_id = ${TH}`); sql(`delete from chat_threads where user_id = ${MARI} and business_id = '${BIZ}'`);
  // Una foto JPEG con metadatos de cámara (un texto que se busca después en lo que sirve el servidor: no tiene que estar).
  const sharp = require(ENT.RAIZ + '/apps/web/node_modules/sharp'), FOTO = S + '/m9t-foto.jpg', FOTO2 = S + '/m9t-foto2.jpg';
  fs.writeFileSync(FOTO, await sharp({ create: { width: 640, height: 480, channels: 3, background: { r: 200, g: 120, b: 60 } } }).withMetadata({ exif: { IFD0: { Copyright: 'm9tGPSsecreto' } } }).jpeg().toBuffer());
  fs.writeFileSync(FOTO2, await sharp({ create: { width: 480, height: 640, channels: 3, background: { r: 40, g: 90, b: 160 } } }).jpeg().toBuffer());
  ok(fs.readFileSync(FOTO).includes('m9tGPSsecreto'), 'la foto de prueba lleva metadatos (para ver que el servidor los quita)');
  const b = await chromium.launch(); const err = [];
  const nueva = async (w, h, movil) => { const c = await b.newContext(movil ? { viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true } : { viewport: { width: w, height: h } }); NN.medios(c); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); p.on('console', (z) => { if (z.type() === 'error' && !/Failed to load|404|pexels|ERR_/.test(z.text())) err.push('console ' + z.text()); }); (globalThis.__p ??= []).push(p); return p; };
  try {
    const m = await nueva(390, 844, true), p = await nueva(1440, 900, false), ad = await nueva(1440, 900, false), otro = await nueva(1440, 900, false), anon = await nueva(390, 844, true);
    await entrar(m, '5705550122'); await entrar(p, '5705550133'); await entrar(ad, '5705550199'); await entrar(otro, '5705550433');
    await anon.goto(B + '/');

    // ── 1 · La vecina manda una foto (sin servicio de imágenes: queda en revisión) ──
    await m.goto(B + `/cuenta/mensajes/${BIZ}`); await m.getByPlaceholder(/Escribe a Sabor Dominicano/).waitFor();
    ok(!!(await vis(m.getByRole('button', { name: 'Agregar una foto' }))), 'el composer ofrece «Agregar una foto»');
    await elegirFoto(m, FOTO); ok(true, 'la miniatura de la foto elegida');
    await clic(m.getByRole('button', { name: 'Quitar foto' })); ok(await espera(async () => (await m.locator('[data-chat-adjunto]').count()) === 0), '«Quitar foto» la quita antes de enviar');
    await elegirFoto(m, FOTO);
    await m.screenshot({ path: OUT + 'm9t-1-adjunto-m.png', fullPage: true });
    await m.getByPlaceholder(/Escribe a/).fill(`Así quedó la mesa ${TAG}`); await m.getByRole('button', { name: 'Enviar' }).click();
    ok(await espera(() => sql(`select count(*) from chat_messages where thread_id = ${TH} and media_id is not null and body like '%${TAG}%'`) === '1'), 'el mensaje se guarda con su foto');
    const M1 = sql(`select id from chat_messages where thread_id = ${TH} and media_id is not null order by id desc limit 1`), F1 = sql(`select media_id from chat_messages where id = ${M1}`);
    ok(sql(`select owner_kind || '|' || owner_id || '|' || private::text || '|' || (url like 'privado/m/%')::text from media where id = '${F1}'`) === `chat|${M1}|true|true`, 'la foto quedó privada, bajo privado/m/ y atada al mensaje');
    ok(sql(`select status from media where id = '${F1}'`) === 'review', 'sin el servicio de imágenes, en revisión (nunca abierto)');
    const Q1 = sql(`select id from queue_items where queue = 'medios' and subject_kind = 'media' and subject_id = '${F1}' and status = 'open'`);
    ok(!!Q1 && sql(`select detail from mod_flags where target_kind = 'media' and target_id = '${F1}' order by id desc limit 1`).includes('Foto de Mensajes'), 'caso abierto en «medios» con la nota «Foto de Mensajes»');
    ok(await contiene(m, 'EN REVISIÓN'), 'la vecina la ve con «EN REVISIÓN»');
    ok(await m.locator('[data-msg-foto="si"]').count() >= 1, 'y ve su propia foto');
    const U1 = `/api/mensajes/foto/${F1}`, r1 = await traerFoto(m, U1);
    ok(r1.st === 200 && r1.ct === 'image/jpeg' && /no-store/.test(r1.cc || ''), 'la dirección privada se la sirve a quien la mandó, sin caché');
    ok(!r1.cab.includes('m9tGPSsecreto'), 'sin los metadatos de la cámara');
    await p.goto(B + `/panel/${BIZ}/mensajes?det=msg:` + sql(`select id from chat_threads where user_id = ${MARI} and business_id = '${BIZ}'`));
    ok(await contiene(p, 'Foto en revisión'), 'el negocio ve «Foto en revisión» (sin la foto)');
    ok((await traerFoto(p, U1)).st === 404, 'y la dirección privada le da 404 mientras está en revisión');
    ok((await traerFoto(otro, U1)).st === 404 && (await traerFoto(anon, U1)).st === 404, 'otra persona o sin sesión: 404');
    await p.screenshot({ path: OUT + 'm9t-2-panel-revision-d.png', fullPage: true });

    // ── 2 · El Super Admin la revisa (auditado) y «Está bien» → el panel abierto la muestra en vivo ──
    const a0 = Number(sql(`select count(*) from audit_entries where action = 'mensajes.foto.ver'`));
    await ad.goto(B + '/admin/colas?caso=' + Q1); ok(await contiene(ad, 'Foto de Mensajes'), 'Super Admin › Colas: «Foto de Mensajes»');
    ok(await espera(async () => Number(sql(`select count(*) from audit_entries where action = 'mensajes.foto.ver'`)) > a0), 'el equipo la ve y queda en la auditoría');
    await ad.screenshot({ path: OUT + 'm9t-3-admin-foto-d.png', fullPage: true });
    const avP = () => Number(sql(`select count(*) from notifications where user_id = ${PEDRO} and tpl = 'biz_msg' and ref_kind = 'chat' and ref_id = ${TH}::text`));
    const nP0 = avP();
    await clic(ad.getByRole('button', { name: 'Está bien' }));
    ok(await espera(() => sql(`select status from media where id = '${F1}'`) === 'visible'), 'aprobada: la foto queda visible');
    ok(sql(`select status from queue_items where id = ${Q1}`) === 'decided' && sql(`select count(*) from audit_entries where action = 'mensajes.foto.aprobar' and target_id = '${F1}'`) === '1', 'el caso se cierra y la decisión queda en la auditoría');
    ok(await espera(async () => (await p.locator('[data-msg-foto="si"]').count()) >= 1, 15000), 'el panel abierto la muestra en vivo, sin recargar');
    ok((await traerFoto(p, U1)).st === 200, 'ahora el negocio la puede ver');
    ok(await espera(() => avP() === nP0 + 1) && /Foto/.test(sql(`select body from notifications where user_id = ${PEDRO} and tpl = 'biz_msg' order by id desc limit 1`)), 'aprobada: el negocio recibe el aviso de la foto (una vez)');
    ok((await traerFoto(otro, U1)).st === 404, 'y nadie más');

    // ── 2b · F3b · La miniatura del chat baja la variante de su ancho (?w=640, caja de 180), con el MISMO permiso y las mismas cabeceras que la entera ──
    ok(sql(`select array_to_string(var_widths, ',') from media where id = '${F1}'`) === '320,640', 'F3b: la foto del chat tiene sus variantes anotadas (320 y 640: mide 640)');
    const ent = await traerVar(m, U1, WEBP), mini = await traerVar(m, `${U1}?w=640`, WEBP);
    ok(ent.st === 200 && mini.st === 200 && mini.ct === 'image/webp' && mini.n > 0 && mini.n < ent.n && mini.cc === 'private, no-store' && /Accept/.test(mini.vary || ''),
      `F3b: la miniatura baja la variante WebP (${mini.n} B < ${ent.n} B de la entera), «private, no-store», Vary: Accept`);
    ok((await traerVar(m, `${U1}?w=640`, 'image/png,*/*;q=0.5')).ct === 'image/jpeg', 'F3b: un navegador sin WebP recibe la maestra JPEG');
    for (const [x, quien] of [[otro, 'otra persona'], [anon, 'sin sesión']]) {
      const a = await traerVar(x, U1, WEBP), v = await traerVar(x, `${U1}?w=640`, WEBP);
      ok(a.st === 404 && v.st === 404 && v.n === 0, `F3b: ${quien}: la variante da lo mismo que la entera (404)`);
    }
    { // En el navegador: la burbuja del chat pide ?w=640 (fotoFondo de 180 px) y la recibe.
      const r = m.waitForResponse((x) => x.url().endsWith(`/api/mensajes/foto/${F1}?w=640`), { timeout: 20000 });
      await m.reload(); const x = await r;
      ok(x.status() === 200 && /^image\/(webp|jpeg)$/.test(x.headers()['content-type'] || ''), `F3b: la burbuja del chat pide la de 640 (${x.headers()['content-type']})`);
    }

    // ── 3 · Topes del servidor ──
    ok(await subirCrudo(m, 'text/plain', 64) === 415, 'un archivo que no es foto: 415');
    // Más de 12 MB, desde Node con la sesión (por partes y avisando el tamaño): pruebas/lib/subida-cruda.cjs (el fetch de 13 MB dentro del WebKit
    // del CI no llega entero: 400 en el iPad, confirmación 44685003383).
    { const st = await subirCrudoNode(m, B, '/api/mensajes/foto', Buffer.alloc(13 * 1024 * 1024, 7), 'image/jpeg'); ok(st[0] === 413 && st[1] === 413, 'más de 12 MB: 413, por partes y avisando el tamaño (' + st.join(' / ') + ')'); }
    ok(await subirCrudo(m, 'image/jpeg', 256) === 415, 'una «foto» que no se abre: 415');

    // ── 4 · El negocio manda solo una foto; el equipo la quita con motivo ──
    const n0 = Number(sql(`select count(*) from notifications where tpl = 'mod_hide' and user_id = ${PEDRO}`));
    // Como una persona (pruebas/lib/elegir-foto.cjs): si no se sube, dice el status del servidor (CI dirigido 44722172301, iPad).
    await elegirFoto(p, FOTO2, { toque: (x) => x.getByText('Agregar una foto', { exact: true }), listo: async () => undefined });
    ok(await contiene(p, 'To’Latino la revisa antes de que el cliente la vea.', 20000), 'panel: la foto elegida, con la nota de que la revisa To’Latino');
    await clic(p.getByRole('button', { name: 'Enviar' }));
    ok(await espera(() => sql(`select count(*) from chat_messages where thread_id = ${TH} and sender = 'business' and body = '' and media_id is not null`) === '1'), 'el negocio manda solo la foto (sin texto)');
    const F2 = sql(`select media_id from chat_messages where thread_id = ${TH} and sender = 'business' and media_id is not null order by id desc limit 1`);
    ok(sql(`select last_text from chat_threads where id = ${TH}`) === 'Foto · Photo', 'la lista dice «Foto» (en el idioma de cada quien)');
    ok(await contiene(m, 'Foto en revisión', 15000), 'la vecina ve «Foto en revisión» en vivo');
    const Q2 = sql(`select id from queue_items where queue = 'medios' and subject_kind = 'media' and subject_id = '${F2}' and status = 'open'`); ok(!!Q2, 'caso en «medios»');
    await ad.goto(B + '/admin/colas?caso=' + Q2); await clic(ad.getByRole('button', { name: 'Quitar foto' }));
    await (await vis(ad.getByRole('textbox').last())).fill('Es publicidad'); await clic(ad.getByRole('button', { name: /Confirmar|Quitar/ }).last());
    ok(await espera(() => sql(`select status from media where id = '${F2}'`) === 'removed'), 'quitada con motivo');
    ok(sql(`select count(*) from audit_entries where action = 'mensajes.foto.quitar' and target_id = '${F2}'`) === '1', 'en la auditoría');
    ok(await espera(() => Number(sql(`select count(*) from notifications where tpl = 'mod_hide' and user_id = ${PEDRO}`)) > n0), 'quien la mandó recibe el motivo');
    ok(await contiene(m, 'Foto quitada por To’Latino.', 15000), 'la vecina ve «Foto quitada por To’Latino.»');
    ok((await traerFoto(p, `/api/mensajes/foto/${F2}`)).st === 404, 'la foto quitada ya no se sirve (ni a quien la mandó)');
    await m.screenshot({ path: OUT + 'm9t-4-chat-m.png', fullPage: true });

    // ── 5 · Con la regla de fotos apagada, se ve al instante ──
    sql(`update mod_rules set enabled = false where key = 'img'`); await configLista(); // la Configuración llegó al servidor (config-lista.cjs mira que la escucha viva)
    await m.goto(B + `/cuenta/mensajes/${BIZ}`); await elegirFoto(m, FOTO2);
    await m.getByRole('button', { name: 'Enviar' }).click();
    ok(await espera(() => sql(`select x.status from chat_messages c join media x on x.id = c.media_id where c.thread_id = ${TH} and c.sender = 'user' order by c.id desc limit 1`) === 'visible'), 'regla apagada: visible al instante');
    const F3 = sql(`select media_id from chat_messages where thread_id = ${TH} and sender = 'user' and media_id is not null order by id desc limit 1`);
    ok((await traerFoto(p, `/api/mensajes/foto/${F3}`)).st === 200, 'y el negocio la ve');
    // 22 nov · Un archivo que falta en el almacén con la fila viva: 404 (antes 500), el MISMO que «no tienes permiso», entera y variante, para quien la
    // mandó y para el negocio; el equipo (abajo, con la conversación reportada) tampoco deja renglón de «vio la foto».
    const U3 = `/api/mensajes/foto/${F3}`, MSG3 = sql(`select id from chat_messages where media_id = '${F3}'`);
    const claves3 = await quitarDelAlmacen(sql, F3);
    const sin3 = await traerFoto(otro, U3), fal3 = [await traerFoto(m, U3), await traerFoto(m, U3 + '?w=320'), await traerFoto(p, U3), await traerFoto(p, U3 + '?w=320')];
    ok(claves3.length >= 1 && sin3.st === 404 && fal3.every((x) => x.st === 404 && x.cc === sin3.cc && x.ct === sin3.ct),
      `archivo ausente (${claves3.length} sacados, la fila sigue viva): quien la mandó y el negocio, entera y variante, 404 (${fal3.map((x) => x.st).join('/')}) con las cabeceras de «no tienes permiso»`);
    // 23 nov · Ese 404 (el de «no tienes permiso» y el del archivo ausente, que son el mismo) nunca se guarda: «private, no-store».
    ok([sin3, ...fal3].every((x) => x.cc === 'private, no-store'), `archivo ausente: el 404 es privado y sin caché (${[sin3, ...fal3].map((x) => x.cc).join(' / ')})`);
    sql(`update mod_rules set enabled = ${IMG0 === 'true'} where key = 'img'`);

    // ── 5b · La foto que se sube y nunca se manda: a las 24 h el barrido la saca del almacén (la fila queda con purged_at) ──
    const subida = await m.evaluate(async (b) => { const fd = new FormData(); fd.append('foto', new Blob([new Uint8Array(b)], { type: 'image/jpeg' }), 'f.jpg'); const r = await fetch('/api/mensajes/foto', { method: 'POST', body: fd }); return r.json(); }, [...fs.readFileSync(FOTO2)]);
    ok(subida.ok && /^[0-9a-f-]{36}$/.test(subida.id), 'una foto subida y no mandada');
    ok((await traerFoto(m, `/api/mensajes/foto/${subida.id}`)).st === 200, 'antes de las 24 h quien la subió la ve');
    ok((await NN.delAlmacen(`/privado/m/${subida.id}.w320.webp`)).s === 200 && (await NN.delAlmacen(`/privado/m/${subida.id}.w480.webp`)).s === 200, 'F3b: sus variantes (320 y 480) están en el almacén, al lado de la maestra');
    const enviada = sql(`select media_id from chat_messages where thread_id = ${TH} and media_id is not null order by id limit 1`);
    const enviada0 = sql(`select created_at from media where id = '${enviada}'`);
    sql(`update media set created_at = now() - interval '25 hours' where id in ('${subida.id}', '${enviada}')`);
    execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`);
    ok(sql(`select (purged_at is not null) || '|' || status || '|' || removed_reason || '|' || owner_id from media where id = '${subida.id}'`) === 'true|removed|sin_enviar|pendiente', 'el barrido la purga (purged_at, «sin_enviar»; la fila queda)');
    ok((await traerFoto(m, `/api/mensajes/foto/${subida.id}`)).st === 404, 'purgada: la dirección privada ya no la sirve');
    ok((await NN.delAlmacen(`/privado/m/${subida.id}.jpg`)).s === 404 && (await NN.delAlmacen(`/privado/m/${subida.id}.w320.webp`)).s === 404 && (await NN.delAlmacen(`/privado/m/${subida.id}.w480.webp`)).s === 404, 'F3b: la purga se llevó la maestra y sus variantes del almacén');
    ok(sql(`select purged_at is null from media where id = '${enviada}'`) === 't', 'una foto ya enviada (aunque sea vieja) no se toca');
    sql(`update media set created_at = '${enviada0}' where id = '${enviada}'`);

    // ── 6 · «Ver traducción» (traductor de mentira) ──
    await stubArriba(); trad = true; servidor(STUB);
    await p.goto(B + `/panel/${BIZ}/mensajes?det=msg:` + sql(`select id from chat_threads where user_id = ${MARI} and business_id = '${BIZ}'`));
    const EN = `Thanks for the photo, we will fix the table for you tonight ${TAG}`;
    await (await vis(p.getByRole('textbox').last())).fill(EN); await clic(p.getByRole('button', { name: 'Enviar' }));
    ok(await espera(() => sql(`select lang from chat_messages where thread_id = ${TH} and body = '${EN}'`) === 'en'), 'el idioma lo detecta el traductor propio al enviar (en)');
    const MEN = sql(`select id from chat_messages where thread_id = ${TH} and body = '${EN}'`);
    await m.goto(B + `/cuenta/mensajes/${BIZ}`); await m.getByText(EN).first().waitFor();
    const t0 = (await stubN()).translate;
    await clic(m.locator('[data-tr="ver"]').last());
    ok(await contiene(m, `[stub→es] ${EN}`), 'la vecina ve la traducción');
    ok(await contiene(m, 'Ver original'), 'con «Ver original»');
    ok(sql(`select body from chat_messages where id = ${MEN}`) === EN, 'el original no cambia en la base');
    ok(sql(`select count(*) from ugc_translations where target_kind = 'chat_message' and target_id = ${MEN} and dst_lang = 'es'`) === '1', 'la traducción queda en la caché (derivada)');
    await m.screenshot({ path: OUT + 'm9t-5-traduccion-m.png', fullPage: true });
    await m.reload(); await m.getByText(EN).first().waitFor(); await clic(m.locator('[data-tr="ver"]').last());
    ok(await contiene(m, `[stub→es] ${EN}`) && (await stubN()).translate === t0 + 1, 'la segunda vez sale de la caché (el traductor no recibe otra llamada)');
    const ES = `Gracias, paso a las seis por mi pedido ${TAG}`;
    await m.getByPlaceholder(/Escribe a/).fill(ES); await m.getByRole('button', { name: 'Enviar' }).click(); await m.getByText(ES).first().waitFor();
    // Lo único con [data-tr] es el mensaje en inglés ya traducido («Ver original»): lo suyo (en español) no trae ni botón ni línea.
    const trs = await espera(async () => (await m.getByText(ES).count()) > 0 && (await m.locator('[data-tr]').count()) === 1);
    ok(trs && await m.locator('[data-tr="ver"]').count() === 0 && await m.locator('[data-tr="traducido"]').count() === 1,
      'lo suyo y lo de su idioma no traen el botón (' + JSON.stringify(await m.locator('[data-tr]').evaluateAll((xs) => xs.map((x) => x.getAttribute('data-tr')))) + ')');
    const EN2 = `Hello, is the kitchen open for pickup tonight? ${TAG}`;
    await m.getByPlaceholder(/Escribe a/).fill(EN2); await m.getByRole('button', { name: 'Enviar' }).click();
    ok(await espera(() => sql(`select lang from chat_messages where thread_id = ${TH} and body = '${EN2}'`) === 'en'), 'lo de la vecina en inglés también se detecta');
    await p.reload(); await p.getByText(EN2).first().waitFor();
    await clic(p.locator('[data-tr="ver"]').last()); ok(await contiene(p, `[stub→es] ${EN2}`), 'el panel (en español) le ofrece «Ver traducción» al negocio');
    await p.screenshot({ path: OUT + 'm9t-6-panel-traduccion-d.png', fullPage: true });
    // El Super Admin ve el original: la vecina reporta y el equipo abre la conversación (con la foto, auditada).
    await m.getByText('Reportar', { exact: true }).first().click(); await clic(m.getByRole('button', { name: 'Otra cosa' }));
    // 13 dic (CI 49098891895, INESTABLE) · Esperar lo que el clic GUARDA, los dos renglones del mismo reporte (el reporte abierto y su caso en la cola), y
    // afirmarlo: antes el resultado de espera() se tiraba y bastaba el caso; la ruta de la foto pide además el reporte abierto (si el clic aún no
    // había confirmado, o el caso era uno viejo, el equipo recibía 404 en «control»).
    const QC = await (async () => { let q = ''; ok(await espera(() => (q = sql(`select id from queue_items where queue = 'chat' and status = 'open' and subject_id = (${TH})::text`)) !== '' && sql(`select count(*) from content_reports where target_kind = 'chat' and target_id = (${TH})::text and status = 'open'`) !== '0'), 'el reporte de la conversación queda abierto con su caso en la cola'); return q; })();
    await ad.goto(B + '/admin/colas?caso=' + QC); await ad.getByText(EN).first().waitFor();
    ok(!(await texto(ad)).includes('[stub→') && await ad.locator('[data-tr]').count() === 0, 'Super Admin: el original, sin traducción ni botón');
    { // 22 nov · El equipo con la conversación reportada: la foto sin archivo da 404 y NO deja renglón; la que sí está, 200 y su renglón (control).
      const au = (msg) => Number(sql(`select count(*) from audit_entries where action = 'mensajes.foto.ver' and target_id = '${msg}'`)), MSG1 = sql(`select id from chat_messages where media_id = '${F1}'`);
      const c0 = au(MSG1), ver1 = await traerFoto(ad, `/api/mensajes/foto/${F1}`);
      if (ver1.st !== 200) console.log('  DIAG', sql(`select 'reporte=' || coalesce((select string_agg(status, ',') from content_reports where target_kind = 'chat' and target_id = (${TH})::text), '-') || ' caso=' || coalesce((select string_agg(id || ':' || status, ',') from queue_items where queue = 'chat' and subject_id = (${TH})::text), '-') || ' foto=' || coalesce((select status || '/' || (purged_at is not null)::text || '/' || url from media where id = '${F1}'), '-')`));
      ok(ver1.st === 200 && au(MSG1) > c0, `control: con el archivo, el equipo la ve (${ver1.st}) y queda su renglón en la auditoría`);
      const equipo3 = [await traerFoto(ad, U3), await traerFoto(ad, U3 + '?w=320')];
      ok(equipo3.every((x) => x.st === 404 && x.cc === sin3.cc && x.ct === sin3.ct) && au(MSG3) === 0, `archivo ausente: el equipo con el caso abierto da 404 (${equipo3.map((x) => x.st).join('/')}) y no deja renglón de «vio la foto»`);
    }
    await clic(ad.getByRole('button', { name: 'Todo bien' })); await (await vis(ad.getByRole('textbox').last())).fill('Revisado en la prueba'); await clic(ad.getByRole('button', { name: 'Confirmar' }).last());
    ok(await espera(() => sql(`select status from queue_items where id = ${QC}`) === 'decided'), 'el caso de la conversación se cierra');
    for (const x of [m]) { const w = await x.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); ok(w <= 0, 'teléfono sin scroll horizontal (' + w + ')'); }
    ok(err.length === 0, 'sin errores: ' + err.join(' | '));
    console.log('OK');
  } catch (e) {
    console.error(e);
    try { for (const x of globalThis.__p || []) { await x.screenshot({ path: OUT + 'fail-m9t-' + Math.random().toString(36).slice(2, 6) + '.png' }); console.log('url', x.url()); } } catch { /* nada */ }
    process.exitCode = 1;
  } finally {
    await b.close(); await stubAbajo(); limpiar();
    if (trad) servidor(); // la configuración normal (sin traductor), como servir.sh
  }
})();
