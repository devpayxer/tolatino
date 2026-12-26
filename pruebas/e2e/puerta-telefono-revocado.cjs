// 24 dic (Seguridad · S-67 · 1369) · El teléfono revocado en la puerta de un negocio. Las acciones reales del panel, de la app Puerta y del Super Admin, con sesiones y aparatos reales:
//   1 · revocado: no abre, no lee la lista, no sube lo guardado y no se le ofrece la puerta, tampoco con otra cuenta; en otro aparato que ya usaba, la persona sigue;
//   2 · un aparato que podría ser el mismo (otro navegador del mismo teléfono, el teléfono ya borrado) espera; se pide una vez, lo decide el negocio, y lo guardado sin señal sube después;
//   3 · nadie se permite desde el teléfono revocado ni desde uno que espera, y desde ahí tampoco se mete a nadie en la puerta; sacar gente sí se puede;
//   4 · el dueño que está solo: desde otro aparato suyo de antes, con su llave de acceso de antes (la guardada después no sirve), o por el Super Admin con motivo;
//   5 · las pantallas, en teléfono y computadora.
// Datos propios (vale dos veces seguidas). Uso: node pruebas/e2e/puerta-telefono-revocado.cjs. Capturas solo con PRUEBAS_CAPTURAS=<carpeta>.
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { chromium } = require('playwright');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const P = panelAcciones(), { q1 } = P, B = ENT.B, CAP = process.env.PRUEBAS_CAPTURAS || '';
if (CAP) fs.mkdirSync(CAP, { recursive: true });
const IPH = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const AND = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';
const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
let malas = 0; const ok = (c, m, x) => { if (c) return console.log('  ✓', m); malas++; console.log('  ✗', m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); };
const crudo = async (fn) => { const k = await P.db.connect(); try { await k.query('set session_replication_role = replica'); return await fn(k); } finally { await k.query('set session_replication_role = default').catch(() => undefined); k.release(); } };
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
// Una persona en un aparato: su sesión (con la marca y cómo se presentó), desde hace `min` minutos.
const en = async (uid, ua, { dev = crypto.randomUUID(), min = 0 } = {}) => {
  const tk = await P.sesion(uid);
  await crudo((k) => k.query(`update sessions set device = $2, user_agent = $3, created_at = now() - make_interval(mins => $4) where id = (select x.id from sessions x where x.user_id = $1 order by x.created_at desc limit 1)`, [uid, dev, ua, min]));
  return { uid, tk, dev };
};
const usa = (a) => { P.jar.tl_s = a.tk; P.jar.tl_dev = a.dev; };
(async () => {
  let br, N;
  try {
    const u = {}; for (const k of ['Ana', 'Leo', 'Eva', 'Sam', 'Otra', 'Zoe']) u[k] = await P.persona(k);
    N = (await P.negocio('NEG-NOCHE', u.Ana, 'Sala Prueba Teléfonos')).id;
    await q1(`update businesses set owner_user_id = $2, modules_on = case when 'eventos' = any(modules_on) then modules_on else array_append(modules_on, 'eventos') end where id = $1 returning id`, [N, u.Ana]);
    await P.db.query(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [N]);
    const [ev, f, f2] = await crudo(async (k) => {
      const e = (await k.query(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at, kind, span_days) values ($1, 'hzl', $2, 'noche', '{"es":"Noche de prueba","en":"Test night"}', (now() at time zone 'America/New_York')::date, 1200, 1320, 'rsvp', 'live', now(), 'single', 1) returning id::text`, ['s67-' + crypto.randomBytes(5).toString('hex'), N])).rows[0].id;
      const fecha = async (d) => (await k.query(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date, day_index) values ($1::bigint, 'hzl', now() - interval '10 minutes', now() + interval '4 hours', now() - interval '20 minutes', (now() at time zone 'America/New_York')::date, $2) returning id::text`, [e, d])).rows[0].id;
      return [e, await fecha(0), await fecha(1)];
    });
    const PT = P.accion('app/panel/acciones-puerta'), PE = P.accion('lib/puerta-equipo'), AP = P.accion('app/(puerta)/puerta/acciones'), PU = P.accion('lib/puerta'), PS = P.accion('lib/puerta-sync'), PQ = P.accion('lib/puerta-paquete'), AD = P.accion('lib/puerta-aparatos');
    const tel = async (k) => (await q1('select phone from users where id = $1', [u[k]])).phone;
    const anaCasa = await en(u.Ana, WIN, { min: 3000 });
    const portero = async (k) => { usa(anaCasa); const r = await PT.evtPorteroInvitar(N, k, await tel(k), null); if (!r.ok) throw new Error(JSON.stringify(r)); await PE.aceptarPortero(u[k], await tel(k), r.codigo); return (await q1(`select id::text from door_staff where business_id = $1 and user_id = $2 and status = 'active'`, [N, u[k]])).id; };
    const leo = await portero('Leo'), eva = await portero('Eva'), sam = await portero('Sam');
    const abre = (a, st, d = f) => { usa(a); return AP.puertaAbrir(d, 'Principal', st); }, sube = (a, s, dev) => { usa(a); return PS.aplicarCola(a.uid, s, dev ?? a.dev, Date.now(), []); };
    const ve = async (a) => { usa(a); const m = await PU.misPuertas(a.uid); return { abre: m.puertas.some((x) => x.abrible), abiertas: m.abiertas.length, ap: m.aparatos[0]?.estado ?? null, pedido: m.aparatos[0]?.pedido ?? null }; };
    const avisos = async (k, t) => (await q1(`select count(*)::int as n from notifications where user_id = $1 and tpl = $2`, [u[k], t])).n;

    console.log('1 · Revocado');
    const leoIph = await en(u.Leo, IPH, { min: 30 }), leoAnd = await en(u.Leo, AND, { min: 2000 }), evaIph = await en(u.Eva, IPH, { dev: leoIph.dev, min: 5 });
    const a1 = await abre(leoIph, leo), a2 = await abre(leoAnd, leo, f2); ok(a1.ok && a2.ok, 'Leo abre en su iPhone y en su Android', [a1, a2]);
    const a1b = a1;
    usa(anaCasa); const rv = await PT.evtPuertaRevocar(N, a1b.sesion, 'Lo perdió'); ok(rv.ok, 'Ana revoca el iPhone', rv);
    ok((await q1(`select count(*)::int as n from door_sessions where user_id = $1 and device = $2 and ended_at is null`, [u.Leo, leoIph.dev])).n === 0 && (await q1(`select count(*)::int as n from door_revoked_devices where user_id = $1`, [u.Leo])).n === 1, 'no le queda ninguna puerta abierta en ese iPhone');
    let r = await abre(leoIph, leo); ok(!r.ok && /revocado/.test(r.msg.es), 'el iPhone revocado no vuelve a abrir', r);
    r = await ve(leoIph); ok(!r.abre && !r.abiertas && r.ap === 'revocado', 'ni se le ofrece la puerta', r);
    usa(leoIph); ok(!(await PU.accesoPuerta(u.Leo, a1.sesion)) && !(await PU.accesoPuerta(u.Leo, a2.sesion)), 'ni lee ni escanea, tampoco con el número de la puerta del otro teléfono');
    r = await sube(leoIph, a1.sesion); ok(!r.ok && r.cerrada && r.revocada, 'lo guardado sin señal no sube y se borra', r);
    r = await sube(leoIph, a2.sesion); ok(!r.ok && r.cerrada && r.revocada, 'ni a nombre de la puerta del otro', r);
    r = await abre(evaIph, eva); ok(!r.ok && /revocado/.test(r.msg.es), 'con otra cuenta, en ese mismo iPhone, tampoco', r);
    usa(leoAnd); ok(!!(await PU.accesoPuerta(u.Leo, a2.sesion)) && (await ve(leoAnd)).abiertas === 1 && (await sube(leoAnd, a2.sesion)).ok, 'en el Android que ya usaba, Leo sigue como si nada');
    P.jar.tl_dev = leoIph.dev; ok(!(await PU.accesoPuerta(u.Leo, a2.sesion)), 'una sesión buena con la marca del revocado: no'); usa(leoIph); P.jar.tl_dev = leoAnd.dev; ok(!(await PU.accesoPuerta(u.Leo, a2.sesion)), 'y la sesión del revocado con otra marca: tampoco');
    let seNego = ''; try { await q1(`insert into door_sessions (event_date_id, door_staff_id, user_id, door_name, device) values ($1::bigint, $2::bigint, $3, 'X', $4) returning id`, [f, leo, u.Leo, leoIph.dev]); } catch (e) { seNego = e.message; } ok(/puerta_aparato/.test(seNego), 'la base también lo niega', seNego);
    ok((await avisos('Leo', 'puerta_tel_revocado')) === 1, 'a Leo se le avisa una vez');

    console.log('2 · Espera permiso');
    const leoChrome = await en(u.Leo, IPH.replace('Version/17.5', 'CriOS/126.0'), { min: 3000 });
    r = await ve(leoChrome); ok(r.ap === 'espera' && !r.abre, 'otro navegador de iPhone que ya usaba: podría ser el mismo teléfono, espera', r);
    r = await ve(await en(u.Leo, MAC, { min: 3000 })); ok(r.ap === 'espera', 'un iPhone en «sitio de escritorio» se presenta como Mac con Safari: también espera', r);
    r = await ve(await en(u.Leo, WIN, { min: 300 })); ok(r.ap === 'espera', 'y una computadora en la que entró ese mismo día', r);
    const leoIph2 = await en(u.Leo, IPH);
    r = await abre(leoIph2, leo); ok(!r.ok && /espera permiso/.test(r.msg.es), 'el iPhone borrado y vuelto a entrar con el código: espera', r);
    usa(leoIph); r = await AP.puertaPedirPermiso(N); ok(!r.ok, 'el revocado no puede ni pedir', r);
    usa(leoIph2); const [p1, p2] = await Promise.all([AP.puertaPedirPermiso(N), AP.puertaPedirPermiso(N)]); ok(p1.ok && p2.ok && (await q1(`select count(*)::int as n from door_device_requests where user_id = $1`, [u.Leo])).n === 1, 'pide permiso; dos toques a la vez son una petición', [p1, p2]);
    ok((await ve(leoIph2)).pedido === 'waiting' && (await avisos('Ana', 'puerta_tel_pide')) === 1, 'queda pedido y al negocio le llega un aviso', await avisos('Ana', 'puerta_tel_pide'));
    usa(await en(u.Otra, WIN)); r = await AP.puertaPedirPermiso(N); ok(!r.ok, 'quien no tiene puerta ahí no pide nada', r);
    const pid = async (k) => (await q1(`select q.id::text from door_device_requests q where q.user_id = $1 and q.status = 'waiting' order by q.id desc limit 1`, [u[k]]))?.id;
    usa(leoIph2); r = await PT.evtTelefonoDecidir(N, await pid('Leo'), true); ok(!r.ok, 'Leo no se lo permite a sí mismo', r);
    usa(anaCasa); const lista = await AD.telefonosDe(N); ok(lista.length === 2 && lista.every((x) => !JSON.stringify(x).includes(leoIph.dev) && !JSON.stringify(x).includes('+1')), 'el panel ve el revocado y el que espera, sin la marca ni el teléfono', lista);
    r = await PT.evtTelefonoDecidir(N, await pid('Leo'), true); ok(r.ok && (await abre(leoIph2, leo)).ok, 'Ana lo permite y ya abre', r);
    ok(!(await abre(leoIph, leo)).ok, 'el revocado sigue fuera'); ok((await avisos('Leo', 'puerta_tel_permitido')) === 1, 'a Leo se le avisa');
    // Sin señal, en un aparato que pasa a esperar: borra la lista y guarda lo escaneado; al permitirlo, sube.
    const samA = await en(u.Sam, AND, { min: 5 }), samB = await en(u.Sam, AND, { min: 3 }), sA = await abre(samA, sam), sB = await abre(samB, sam, f2);
    usa(anaCasa); await PT.evtPuertaRevocar(N, sA.sesion, ''); r = await sube(samB, sB.sesion); ok(!r.ok && r.cerrada && r.ajena && !r.revocada, 'el segundo Android de Sam espera: borra la lista y no pierde lo escaneado', r);
    usa(samB); await AP.puertaPedirPermiso(N); usa(anaCasa); await PT.evtTelefonoDecidir(N, await pid('Sam'), true); r = await sube(samB, sB.sesion); ok(r.ok, 'permitido, sube', r);
    // Otra revocación, después: el permiso de antes ya no vale para ese aparato si es el revocado, y «No es suyo» lo deja fuera.
    usa(anaCasa); await PT.evtPuertaRevocar(N, sB.sesion, ''); ok(!(await abre(samB, sam)).ok, 'un aparato permitido que se revoca vuelve a quedar fuera');
    const samC = await en(u.Sam, AND); usa(samC); await AP.puertaPedirPermiso(N); const sc = await pid('Sam'); usa(anaCasa); r = await PT.evtTelefonoDecidir(N, sc, false); ok(r.ok && !(await abre(samC, sam)).ok && !(await PT.evtTelefonoDecidir(N, sc, true)).ok, '«No es suyo»: no abre, y lo decidido no cambia'); usa(samC); ok(!(await AP.puertaPedirPermiso(N)).ok, 'ni insiste el mismo día');
    // «Permitir otra vez» el iPhone de Leo.
    const revId = (await q1(`select id::text from door_revoked_devices where device = $1 and lifted_at is null`, [leoIph.dev])).id;
    usa(leoIph); ok(!(await PT.evtTelefonoReabrir(N, revId)).ok, 'Leo no se lo permite otra vez'); usa(anaCasa); r = await PT.evtTelefonoReabrir(N, revId); ok(r.ok && !(await PT.evtTelefonoReabrir(N, revId)).ok, 'Ana permite otra vez el iPhone, una sola vez', r);
    ok((await abre(leoIph, leo)).ok, 'y vuelve a abrir'); ok((await q1(`select count(*)::int as n from audit_entries where target_id = $1 and action like 'puerta.telefono_%'`, [N])).n === 4, 'cada decisión queda en la auditoría');
    // Dos revocados de la misma persona: permitir otra vez uno vale para ese, no para el otro.
    const l1 = await abre(leoIph, leo); usa(anaCasa); await PT.evtPuertaRevocar(N, l1.sesion, ''); const l2 = await abre(leoIph2, leo); ok(!l2.ok, 'el permiso de antes no vale tras otra revocación', l2);
    usa(leoIph2); await AP.puertaPedirPermiso(N); usa(anaCasa); await PT.evtTelefonoDecidir(N, await pid('Leo'), true); const l3 = await abre(leoIph2, leo); usa(anaCasa); await PT.evtPuertaRevocar(N, l3.sesion, '');
    await PT.evtTelefonoReabrir(N, (await q1(`select id::text from door_revoked_devices where device = $1 and lifted_at is null`, [leoIph.dev])).id); ok((await ve(leoIph)).ap === null && (await ve(leoIph2)).ap === 'revocado', 'con dos revocados, «Permitir otra vez» uno lo deja abrir de verdad y el otro sigue fuera');
    // Abrir y revocar a la vez: ninguna puerta queda abierta en el revocado.
    const c1 = await abre(leoIph, leo); usa(anaCasa); const ctxA = PT.evtPuertaRevocar(N, c1.sesion, ''); const ctxB = PU.abrirPuerta(u.Leo, f, 'Otra', leo, leoIph.dev); await Promise.all([ctxA, ctxB]).catch(() => undefined);
    ok((await q1(`select count(*)::int as n from door_sessions where user_id = $1 and device = $2 and ended_at is null`, [u.Leo, leoIph.dev])).n === 0, 'abrir y revocar a la vez no deja una puerta abierta');

    console.log('3 y 4 · El dueño que está solo');
    const anaIph = await en(u.Ana, IPH, { min: 50 }); usa(anaIph); const oa = await PT.evtPuertaAbrir(N, f2, 'Lateral'); ok(oa.ok, 'Ana abre la puerta en su iPhone', oa);
    usa(anaCasa); r = await PT.evtPuertaRevocar(N, oa.sesion, 'Me lo robaron'); ok(r.ok && (await PT.evtPuertaAbrir(N, f, 'Oficina')).ok, 'lo pierde y lo revoca desde su computadora, que sigue abriendo', r);
    const anaRev = (await q1(`select id::text from door_revoked_devices where device = $1 and lifted_at is null`, [anaIph.dev])).id;
    const anaNuevo = await en(u.Ana, IPH), EQ = P.accion('app/panel/acciones-equipo'), FL = P.accion('app/panel/acciones-puerta-flujo'), VE = P.accion('app/panel/acciones-eventos'), zoe = await P.equipoCon(N, u.Zoe, ['msg'], 'Zoe');
    for (const [a, q] of [[anaIph, 'el revocado'], [anaNuevo, 'el que espera']]) {
      usa(a); const x = [await PT.evtTelefonoReabrir(N, anaRev), await PT.evtPorteroInvitar(N, 'Zoe', '+15705550147', null), await PT.evtPorteroAsignar(N, leo, ev), await PT.evtPuertaAbrir(N, f, 'X'), await PT.evtPuertaRevocar(N, (await q1(`select max(id)::text as id from door_sessions where user_id = $1`, [u.Ana])).id, ''), await EQ.equipoInvitar(N, { kind: 'staff', name: 'Zoe', phone: await tel('Zoe'), role: 'Puerta', partes: ['evt'] }), await EQ.equipoPermisos(N, zoe, ['evt', 'msg']), await FL.evtPuertaHistorial(N, ev, f, {}, true), await FL.evtPuertaExportar(N, ev, f, 'asistencia'), await FL.evtMesaLlegada(N, f, '1', true, ''), await PT.evtPuertaReglas(N, ev, { pideId: false, reentrada: true, cap: { puerta: 'Principal', n: 999 } }), await PT.evtIncidenciaCerrar(N, '1', 'x'), await VE.evtCortesia(N, ev, { nombre: 'Colado', tel: '', q: 2, tipo: null })]; if (a === anaNuevo) { await AP.puertaPedirPermiso(N); x.push(await PT.evtTelefonoDecidir(N, await pid('Ana'), true)); }
      ok(x.every((y) => !y.ok && /revocado|espera permiso/.test((y.mensaje ?? y.msg).es)), `desde ${q} no se permite ni se revoca nada, no se mete a nadie (ni por el equipo) y no se lee la puerta`, x);
    }
    usa(anaNuevo); r = await PT.evtPorteroQuitar(N, sam, 'Ya no trabaja aquí'); ok(r.ok, 'pero sí se quita a un portero', r); r = await EQ.equipoPermisos(N, zoe, []); ok(r.ok, 'y se le quita lo suyo a alguien del equipo', r);
    usa(anaCasa); r = await PT.evtTelefonoDecidir(N, await pid('Ana'), true); usa(anaNuevo); ok(r.ok && (await PT.evtPuertaAbrir(N, f, 'Nueva')).ok, 'con su computadora de siempre se permite el teléfono nuevo', r);
    // Sin otro aparato y sin llave: el Super Admin, con motivo, y nunca lo suyo.
    const anaMac = await en(u.Ana, MAC); usa(anaMac); ok((await ve(anaMac)).ap === 'espera', 'una computadora en la que entra después de perderlo también espera'); await AP.puertaPedirPermiso(N); const anaP = await pid('Ana');
    const jefeId = (await q1(`select s.user_id::text as id from staff_members s join users x on x.id = s.user_id where x.phone = '+15705550199'`)).id, jefe = (o = {}) => ({ id: jefeId, cities: [], puede: (m, x) => m === 'evt' && (o.ver ? x === 'ver' : true), ...o });
    ok((await AD.telefonosAdmin(jefe())).some((x) => x.id === anaP && x.que === 'espera' && x.dueno) && !(await AD.telefonosAdmin(jefe({ cities: ['rdg'] }))).some((x) => x.negocio === N), 'el Super Admin lo ve en su ciudad, y en otra no');
    ok(!(await AD.decidirTelefonoAdmin(jefe({ ver: 1 }), 'permitir', anaP, 'Comprobado por teléfono')).ok && !(await AD.decidirTelefonoAdmin(jefe(), 'permitir', anaP, 'ok')).ok && !(await AD.decidirTelefonoAdmin(jefe({ cities: ['rdg'] }), 'permitir', anaP, 'Comprobado por teléfono')).ok && !(await AD.decidirTelefonoAdmin(jefe({ id: u.Ana }), 'permitir', anaP, 'Comprobado por teléfono')).ok, 'sin permiso, sin motivo, de otra ciudad o siendo suyo: no');
    r = await AD.decidirTelefonoAdmin(jefe(), 'permitir', anaP, 'Llamé al local y confirmó sus datos'); ok(r.ok && (await ve(anaMac)).ap === null, 'con motivo, se lo permite', r);
    ok((await q1(`select reason from audit_entries where target_id = $1 and action = 'puerta.telefono_permitir' and actor_kind = 'staff'`, [N]))?.reason === 'Llamé al local y confirmó sus datos', 'y queda registrado quién y por qué');

    console.log('4b y 5 · La llave de acceso y las pantallas');
    br = await chromium.launch(); const errores = [];
    const tam = [['telefono', { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true }, IPH], ['escritorio', { viewport: { width: 1440, height: 900 } }, WIN]];
    const abrir = async (a, vp, ua) => { const cx = await br.newContext({ ...vp, userAgent: ua, locale: 'es-US', deviceScaleFactor: CAP ? 2 : 1 }); await cx.addCookies([{ name: 'tl_s', value: a.tk, url: B }, { name: 'tl_dev', value: a.dev, url: B }]); const p = await cx.newPage(); p.on('pageerror', (e) => errores.push(e.message.slice(0, 160))); return p; };
    const cap = async (p, n, l) => { if (!CAP) return; if (l) await l.scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await p.screenshot({ path: path.join(CAP, `${n}.png`) }); };
    const espera = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await new Promise((z) => setTimeout(z, 200)); } return false; };
    const llave = async (p) => { const c = await p.context().newCDPSession(p); await c.send('WebAuthn.enable', { enableUI: false }); await c.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
      const g = await p.evaluate(async () => { const b = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0)), t = (x) => btoa(String.fromCharCode(...new Uint8Array(x))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); const J = (u, x) => fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(x) }).then((z) => z.json());
        const a = await J('/api/cuenta/llave/registro/reto', {}); if (!a.ok) return a; const o = a.opciones, c = await navigator.credentials.create({ publicKey: { ...o, challenge: b(o.challenge), user: { ...o.user, id: b(o.user.id) }, excludeCredentials: [] } });
        return J('/api/cuenta/llave/registro', { respuesta: { id: c.id, rawId: t(c.rawId), type: c.type, clientExtensionResults: {}, response: { clientDataJSON: t(c.response.clientDataJSON), attestationObject: t(c.response.attestationObject), transports: ['internal'] } } }); }); if (!g.ok) throw new Error('la llave no se guardó ' + JSON.stringify(g)); };
    await q1(`update users set phone_verified_at = coalesce(phone_verified_at, now()) where id = $1 returning id`, [u.Ana]);
    // El teléfono nuevo de Ana, sin ningún otro aparato que valga: la llave guardada después no se le ofrece ni sirve; la de antes, sí.
    const anaLlave = await en(u.Ana, IPH), pk = await abrir(anaLlave, tam[0][1], IPH);
    await pk.goto(B + '/puerta'); await llave(pk); await pk.reload(); await pk.getByRole('button', { name: 'Pedir permiso' }).first().waitFor({ timeout: 20000 }); await pk.waitForTimeout(800);
    ok(!(await vis(pk.getByRole('button', { name: 'Permitir con Face ID' }))), 'una llave guardada después de la pérdida no se ofrece');
    usa(anaLlave); r = await AP.puertaRetoLlave(N); ok(!r.ok, 'ni hay reto para ella', r);
    // La base decide aunque la pantalla se salte: con la llave de antes se pide el reto y, al firmar, ya es de después.
    const kid = (await q1(`select id::text from passkeys where user_id = $1 and revoked_at is null`, [u.Ana])).id, edad = (m) => crudo((k) => k.query(`update passkeys set created_at = now() - make_interval(mins => $2) where id = $1::bigint`, [kid, m]));
    await edad(3000); await pk.reload(); const bt = pk.getByRole('button', { name: 'Permitir con Face ID' }).first(); await bt.waitFor({ timeout: 20000 }); ok(true, 'con una de antes: «Permitir con Face ID»'); await cap(pk, 'puerta-dueno-llave-telefono');
    await edad(600); await bt.click(); await pk.waitForTimeout(1500); ok((await q1(`select count(*)::int as n from door_device_requests where user_id = $1 and device = $2 and status = 'allowed'`, [u.Ana, anaLlave.dev])).n === 0, 'si la llave es del mismo día que lo perdió, el servidor dice que no');
    await edad(3000); await pk.reload(); await bt.waitFor({ timeout: 20000 }); await bt.click(); ok(await espera(async () => (await q1(`select decided_kind from door_device_requests where user_id = $1 and device = $2 and status = 'allowed'`, [u.Ana, anaLlave.dev]))?.decided_kind === 'passkey'), 'con la de antes, Ana se permite el teléfono nuevo'); usa(anaLlave); ok((await PT.evtPuertaAbrir(N, f, 'Con llave')).ok, 'y abre su puerta');
    // Para Leo la llave no vale: no es el dueño.
    usa(leoChrome); r = await AP.puertaRetoLlave(N); ok(!r.ok, 'un portero no se permite con una llave', r);

    // Sin Pro, Eventos enseña los porteros para quitarlos: al teléfono que está fuera no le llega ni el nombre ni el código, tampoco en lo que la página trae sin enseñar.
    await P.db.query(`update business_stats_cache set plan = 'free' where business_id = $1`, [N]); usa(anaCasa); const inv = await PT.evtPorteroInvitar(N, 'Portero Escondido', '+15705550163', null); ok(inv.ok && inv.codigo, 'un portero invitado, con su código', inv);
    for (const [a, ua, debe, q] of [[anaCasa, MAC, true, 'la computadora de siempre lo trae'], [anaIph, IPH, false, 'el teléfono revocado no lo trae']]) {
      const pl = await abrir({ ...a }, tam[0][1], ua); await pl.goto(`${B}/panel/${N}/eventos`); await pl.getByText(debe ? 'TELÉFONOS DE LA PUERTA' : 'Pídele acceso al dueño', { exact: false }).first().waitFor({ timeout: 20000 });
      ok((await pl.getByText('TELÉFONOS DE LA PUERTA', { exact: false }).count() > 0) === debe, `los teléfonos de la puerta (S-147): ${debe ? 'la computadora de siempre los ve' : 'el teléfono revocado no'}`);
      const h = await (await pl.request.get(`${B}/panel/${N}/eventos`)).text() + await pl.content(); ok(['Portero Escondido', inv.codigo, '··0163'].every((x) => h.includes(x) === debe), `sin Pro, la lista de porteros: ${q}`, ['Portero Escondido', inv.codigo, '··0163'].map((x) => h.includes(x)));
    }
    await P.db.query(`update business_stats_cache set plan = 'pro' where business_id = $1`, [N]);
    const eI = await en(u.Eva, IPH), ea = await abre(eI, eva); usa(anaCasa); await PT.evtPuertaRevocar(N, ea.sesion, 'Lo dejó en un taxi');
    for (const [k, vp, ua] of tam) {
      const px = await abrir({ ...anaIph }, vp, IPH); await px.goto(`${B}/panel/${N}/eventos?det=evt:${ev}`); await px.getByText('Desde aquí tampoco se ve la puerta', { exact: false }).first().waitFor({ timeout: 20000 });
      ok(!(await vis(px.getByRole('button', { name: 'Permitir otra vez' }))) && !(await vis(px.getByRole('button', { name: 'Abrir modo puerta' }))), `el panel del teléfono revocado lo dice y no enseña la puerta (${k})`); await cap(px, `panel-revocado-${k}`);
      const pr = await abrir(eI, vp, IPH); await pr.goto(B + '/puerta'); await pr.getByText('revocó este teléfono', { exact: false }).first().waitFor({ timeout: 20000 }); ok(!(await vis(pr.getByRole('button', { name: 'Pedir permiso' }))), `la app del revocado lo dice y no ofrece pedir (${k})`); await cap(pr, `puerta-revocado-${k}`);
      await pr.goto(`${B}/puerta/s/${ea.sesion}`); await pr.waitForTimeout(800); ok(!/Escanear boleto/.test(await pr.innerText('body')), `y su puerta ya no abre (${k})`);
      const eN = await en(u.Eva, k === 'telefono' ? IPH : ua), pe = await abrir(eN, vp, ua); await pe.goto(B + '/puerta'); const pide = pe.getByRole('button', { name: 'Pedir permiso' }).first(); await pide.waitFor({ timeout: 20000 }); await cap(pe, `puerta-espera-${k}`);
      await pide.click(); await pe.getByText('Le pedimos permiso a', { exact: false }).first().waitFor({ timeout: 20000 }); ok(true, `en otro aparato pide permiso desde la pantalla (${k})`); await cap(pe, `puerta-pedido-${k}`);
      const pa = await abrir(anaCasa, vp, ua); await pa.goto(`${B}/panel/${N}/eventos`); const fila = pa.getByText('TELÉFONOS DE LA PUERTA', { exact: false }).first(); await fila.waitFor({ timeout: 20000 }); await cap(pa, `panel-telefonos-${k}`, fila);
      const pj = await abrir(await en(jefeId, ua), vp, ua); await pj.goto(`${B}/admin/eventos/puerta`); const fj = pj.getByText('TELÉFONOS DE LA PUERTA', { exact: false }).first(); await fj.waitFor({ timeout: 20000 }); await cap(pj, `admin-telefonos-${k}`, fj);
      await (await vis(pj.getByRole('button', { name: 'Permitir', exact: true }))).click(); await pj.getByText('¿Cómo comprobaste quién es?').first().waitFor({ timeout: 20000 }); ok(true, `el Super Admin pide el motivo (${k})`); await cap(pj, `admin-motivo-${k}`);
      await (await vis(pa.getByRole('button', { name: 'Permitir', exact: true }))).click(); ok(await espera(async () => (await q1(`select status from door_device_requests where user_id = $1 and device = $2 order by requested_at desc limit 1`, [u.Eva, eN.dev]))?.status === 'allowed'), `y el negocio lo permite desde el panel (${k})`);
    }
    ok(!errores.length, 'sin errores en la pantalla', errores);
    let nada = 0; for (const q of [`delete from door_revoked_devices where business_id = $1`, `delete from door_device_requests where business_id = $1`, `update door_revoked_devices set lifted_at = null, lifted_kind = null where business_id = $1 and lifted_at is not null`, `update door_device_requests set status = 'allowed' where business_id = $1 and status = 'refused'`]) await P.db.query(q, [N]).catch(() => { nada++; });
    ok(nada === 4, 'nada se borra ni se reescribe');
  } catch (e) { malas++; console.error(e); } finally {
    await br?.close().catch(() => undefined);
    await P.cerrarSesiones().catch(() => undefined); await P.db.end();
  }
  console.log(malas ? `\n✗ ${malas} en rojo` : '\nTodo en verde'); process.exit(malas ? 1 : 0);
})();
