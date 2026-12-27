// 24 dic (Seguridad · S-129 · 1370) · La puerta mira la cuenta de quien la abre, con un portero de fuera y con alguien del equipo, sesiones reales y las rutas servidas:
//   1 · con la cuenta detenida no abre, no escanea, no baja la lista y no sube nada; la base lo niega también; silenciada sí sigue;
//   2 · el teléfono que recupera señal borra la lista y guarda cifrado lo escaneado; una sesión vencida normal no borra nada;
//   3 · la pantalla abierta se entera sola, sin recargar, y dice qué hacer; el organizador lo ve y puede poner a otro; otro portero no lo ve;
//   4 · al levantarla, vuelve a abrir y sube lo suyo.
// Datos propios (vale dos veces seguidas). Uso: node pruebas/e2e/puerta-cuenta-detenida.cjs. Capturas solo con PRUEBAS_CAPTURAS=<carpeta>.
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
    const u = {}; for (const k of ['Ana', 'Leo', 'Eva', 'Sam']) u[k] = await P.persona(k);
    N = (await P.negocio('NEG-NOCHE', u.Ana, 'Sala Prueba Cuenta')).id;
    await q1(`update businesses set owner_user_id = $2, modules_on = case when 'eventos' = any(modules_on) then modules_on else array_append(modules_on, 'eventos') end where id = $1 returning id`, [N, u.Ana]);
    await P.db.query(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [N]);
    const [ev, f] = await crudo(async (k) => {
      const e = (await k.query(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at, kind, span_days) values ($1, 'hzl', $2, 'noche', '{"es":"Noche de prueba","en":"Test night"}', (now() at time zone 'America/New_York')::date, 1200, 1320, 'free', 'live', now(), 'single', 1) returning id::text`, ['s129-' + crypto.randomBytes(5).toString('hex'), N])).rows[0].id;
      const fecha = async (d) => (await k.query(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date, day_index) values ($1::bigint, 'hzl', now() - interval '10 minutes', now() + interval '4 hours', now() - interval '20 minutes', (now() at time zone 'America/New_York')::date, $2) returning id::text`, [e, d])).rows[0].id;
      return [e, await fecha(0)];
    });
    const PT = P.accion('app/panel/acciones-puerta'), PE = P.accion('lib/puerta-equipo'), AP = P.accion('app/(puerta)/puerta/acciones'), PU = P.accion('lib/puerta'), PS = P.accion('lib/puerta-sync'), AL = P.accion('lib/apelaciones');
    const tel = async (k) => (await q1('select phone from users where id = $1', [u[k]])).phone, ana = await en(u.Ana, WIN, { min: 3000 });
    const portero = async (k) => { usa(ana); const r = await PT.evtPorteroInvitar(N, k, await tel(k), null); if (!r.ok) throw new Error(JSON.stringify(r)); await PE.aceptarPortero(u[k], await tel(k), r.codigo); return (await q1(`select id::text from door_staff where business_id = $1 and user_id = $2 and status = 'active'`, [N, u[k]])).id; };
    const leo = await portero('Leo'), sam = await portero('Sam'); await P.equipoCon(N, u.Eva, ['evt'], 'Eva');
    const jefe = (await q1(`select s.user_id::text as id from staff_members s join users x on x.id = s.user_id where x.phone = '+15705550199'`)).id;
    const detiene = async (k, kind = 'susp14') => { const c = await P.db.connect(); try { await c.query('begin'); await AL.aplicarSancion(c, { userId: u[k], ciudad: 'hzl', kind, motivo: 'Prueba S-129', staffId: jefe }); await c.query('commit'); } finally { c.release(); } };
    const levanta = (k) => P.db.query(`update users set status = 'active', status_until = null, status_reason = null where id = $1`, [u[k]]);
    const abre = (a, st) => { usa(a); return AP.puertaAbrir(f, 'Principal', st); };
    const pide = async (a, ruta, cuerpo) => { const r = await fetch(`${B}/api/puerta/${ruta}`, { method: cuerpo ? 'POST' : 'GET', headers: { cookie: `tl_s=${a.tk}; tl_dev=${a.dev}`, origin: B, 'content-type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined }); return { st: r.status, j: await r.json().catch(() => ({})) }; };
    const niega = async (sql, p) => { try { await P.db.query(sql, p); return ''; } catch (e) { return e.message; } };
    const espera = async (fn, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await new Promise((z) => setTimeout(z, 150)); } return false; };

    console.log('1 · La cuenta detenida');
    for (const [k, st] of [['Leo', leo], ['Eva', null]]) {
      const quien = k === 'Leo' ? 'el portero' : 'la del equipo', a = await en(u[k], IPH, { min: 30 }), s = await abre(a, st); ok(s.ok && (await PU.accesoPuerta(u[k], s.sesion)), `${quien} abre su puerta`, s);
      await detiene(k, 'mute7'); ok((await pide(a, 'paquete', { sesion: s.sesion, llave: true })).st === 200, 'silenciada no es detenida: sigue escaneando'); await levanta(k);
      // Solo el estado, sin cerrar sus sesiones: lo que decide es la cuenta, no que la hayan sacado.
      await P.db.query(`update users set status = 'suspended', status_until = now() + interval '1 day' where id = $1`, [u[k]]);
      usa(a); ok(!(await AP.puertaAbrir(f, 'Otra', st)).ok && !(await PU.accesoPuerta(u[k], s.sesion)) && !(await PU.abrirPuerta(u[k], f, 'Otra', st, a.dev)).ok, `con la cuenta detenida ${quien} no abre, ni lee, ni escanea`);
      const n1 = await niega(`insert into door_sessions (event_date_id, door_staff_id, member_user_id, user_id, door_name, device) values ($1::bigint, $2::bigint, $3::uuid, $4::uuid, 'X', $5)`, [f, st, st ? null : u[k], u[k], a.dev]), n2 = await niega(`select puerta_sesion_cola($1::bigint, $2)`, [s.sesion, u[k]]);
      ok(/puerta_sin_acceso/.test(n1) && /puerta_cuenta/.test(n2), 'y la base lo niega, también lo guardado sin señal', [n1, n2]);
      const c0 = await PS.aplicarCola(u[k], s.sesion, a.dev, Date.now(), [{ id: crypto.randomUUID(), at: Date.now(), tipo: 'qr', qr: 'x', entro: true, res: 'valid' }]); ok(!c0.ok && c0.ajena && !c0.revocada, 'si la detienen en mitad de la subida, el teléfono guarda lo que falta', c0);
      const conteo = { id: crypto.randomUUID(), at: Date.now(), tipo: 'contar', n: 3, dir: 'in', entro: true, res: 'count' }, c1 = await PS.aplicarCola(u[k], s.sesion, a.dev, Date.now(), [conteo]); ok(!c1.ok && c1.ajena && !c1.revocada, 'lo que contó tampoco se da por cerrado', c1);
      await PU.vencerSesionesPuerta(); ok((await q1('select ended_at from door_sessions where id = $1::bigint', [s.sesion])).ended_at === null, 'y el barrido no le cierra la puerta mientras pueda volver');
      await levanta(k); await detiene(k);
      const q = await pide(a, 'escanear', { tipo: 'cola', sesion: s.sesion, ahora: Date.now(), escaneos: [] }), pq = await pide(a, 'paquete', { sesion: s.sesion, llave: true }), es = await pide(a, 'escanear', { tipo: 'contar', sesion: s.sesion, id: crypto.randomUUID(), at: Date.now() });
      ok([q, pq, es].every((x) => x.st === 401 && x.j.cerrada && x.j.ajena && !x.j.revocada && !x.j.llave), 'suspendida de verdad: ni sube, ni baja la lista, ni cuenta; el teléfono borra la lista y guarda lo suyo', [q, pq, es]);
      await levanta(k); const v = await pide(a, 'escanear', { tipo: 'cola', sesion: s.sesion, ahora: Date.now(), escaneos: [] }); ok(v.st === 401 && !v.j.cerrada, 'una sesión terminada sin más no borra nada', v);
      const a2 = await en(u[k], IPH, { dev: a.dev }); usa(a2);
      const v2 = await pide(a2, 'escanear', { tipo: 'cola', sesion: s.sesion, ahora: Date.now(), escaneos: [conteo] }); ok(v2.st === 200 && v2.j.ok && v2.j.hechos[0].estado === 'ok' && v2.j.hechos[0].k === 3, 'y lo que contó sin señal en la puerta de antes sube entero', v2); const s2 = await abre(a2, st); ok(s2.ok, 'levantada, abre otra vez', s2); await AP.puertaCerrar(s2.sesion);
    }
    await P.db.query(`update users set status = 'suspended', status_until = now() - interval '1 minute' where id = $1`, [u.Leo]); const lv = await en(u.Leo, IPH), sv = await abre(lv, leo); ok(sv.ok, 'una suspensión que ya venció no frena', sv); await AP.puertaCerrar(sv.sesion); await levanta('Leo');

    console.log('2 y 3 · Las pantallas');
    br = await chromium.launch(); const errores = [], tam = [['telefono', { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true }, IPH], ['escritorio', { viewport: { width: 1440, height: 900 } }, WIN]];
    const abrir = async (a, vp, ua) => { const cx = await br.newContext({ ...vp, userAgent: ua, locale: 'es-US', deviceScaleFactor: CAP ? 2 : 1 }); await cx.addCookies([{ name: 'tl_s', value: a.tk, url: B }, { name: 'tl_dev', value: a.dev, url: B }]); const p = await cx.newPage(); p.on('pageerror', (e) => errores.push(e.message.slice(0, 160))); return p; };
    const cap = async (p, n, l) => { if (!CAP) return; if (l) await l.scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await p.screenshot({ path: path.join(CAP, `${n}.png`) }); };
    // La base la crea la app: abrirla antes la dejaría vacía.
    const guardado = (p, s) => p.evaluate(async (x) => !(await indexedDB.databases()).some((d) => d.name === 'tl-puerta') ? null : new Promise((si) => { const r = indexedDB.open('tl-puerta'); r.onerror = () => si(null); r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains('paquetes')) { d.close(); si(null); return; } const t = d.transaction(['paquetes', 'cola']), a = t.objectStore('paquetes').get(x), b = t.objectStore('cola').getAll(); t.oncomplete = () => { d.close(); si({ lista: !!a.result, cola: b.result.length }); }; }; }), s);
    const deja = (p, s) => p.evaluate((x) => new Promise((si) => { const r = indexedDB.open('tl-puerta'); r.onsuccess = () => { const d = r.result, t = d.transaction('cola', 'readwrite'); t.objectStore('cola').put({ id: crypto.randomUUID(), s: x, orden: Date.now(), iv: new Uint8Array(12), c: new ArrayBuffer(16) }); t.oncomplete = () => { d.close(); si(1); }; }; }), s);
    for (const [k, vp, ua] of tam) {
      const a = await en(u.Leo, ua, { min: 30 }), s = await abre(a, leo), p = await abrir(a, vp, ua); await p.goto(`${B}/puerta/s/${s.sesion}`);
      ok(await espera(async () => (await guardado(p, s.sesion).catch(() => null))?.lista), `la puerta abierta guarda su lista en el aparato (${k})`);
      const samD = await en(u.Sam, ua, { min: 30 }), ss = await abre(samD, sam), ps = await abrir(samD, vp, ua), pa = await abrir(ana, vp, WIN);
      await deja(p, s.sesion); const t0 = Date.now(); await detiene('Leo');
      await p.getByText('Tu cuenta no puede entrar ahora').first().waitFor({ timeout: 20000 }); ok(Date.now() - t0 < 12000, `la pantalla abierta se entera sola y dice qué pasa (${k}, ${Date.now() - t0} ms)`);
      let g = null; ok(await espera(async () => { g = await guardado(p, s.sesion); return g && !g.lista; }) && g.cola === 1, `se va la lista y queda lo escaneado sin subir (${k})`, g); await cap(p, `puerta-cuenta-${k}`);
      await p.goto(B + '/puerta'); await p.getByRole('button', { name: 'Entrar para ver por qué' }).first().waitFor({ timeout: 20000 }); ok(true, `y en sus puertas también lo dice (${k})`);
      await pa.goto(`${B}/panel/${N}/eventos?det=door:${ev}@${f}`); const aviso = pa.getByText('Su cuenta de To’Latino no puede entrar ahora', { exact: false }).first(); await aviso.waitFor({ timeout: 20000 }); ok(!/suspendid|Prueba S-129/i.test(await pa.innerText('body')), `el organizador ve que no puede entrar, sin el motivo (${k})`); await cap(pa, `panel-cuenta-${k}`, aviso);
      await ps.goto(`${B}/puerta/s/${ss.sesion}?t=equipo`); await ps.getByText('Leo', { exact: false }).first().waitFor({ timeout: 20000 }); ok(!/SIN ACCESO|no puede entrar/.test(await ps.innerText('body')) && !(await ps.content()).includes('"sinCuenta":true'), `otro portero no se entera de su cuenta (${k})`);
      const pj = await abrir(await en(jefe, ua), vp, ua); await pj.goto(`${B}/admin/eventos/puerta?fecha=${f}`); const fj = pj.getByText('CUENTA SIN ACCESO', { exact: false }).first(); await fj.waitFor({ timeout: 20000 }); ok(true, `y el Super Admin también lo ve (${k})`); await cap(pj, `admin-cuenta-${k}`, fj);
      usa(ana); const L = await PE.porterosDe(N); ok(L.find((x) => x.id === leo)?.sinCuenta === true && L.find((x) => x.id === sam)?.sinCuenta === false, `en la lista de porteros solo sale él (${k})`);
      usa(samD); await AP.puertaCerrar(ss.sesion); await levanta('Leo');
    }
    // Lo que ya pasó no cuenta de más: con la puerta cerrada, o con la fecha pasada, el Monitor no dice nada de la cuenta de nadie.
    const mon = await PU.equipo(f, 'America/New_York'); await detiene('Leo'); await detiene('Sam'); const m2 = await PU.equipo(f, 'America/New_York');
    ok(mon.length > 2 && m2.filter((x) => x.cerradaPor).length > 0 && m2.filter((x) => x.cerradaPor).every((x) => !x.sinCuenta), 'de una puerta ya cerrada no se dice nada de su cuenta'); await levanta('Leo'); await levanta('Sam');
    // Lo mismo desde el Monitor en vivo: a la del equipo se le corta en el momento.
    const ev1 = await en(u.Eva, WIN, { min: 30 }), ab = new AbortController(), sse = await fetch(`${B}/api/puerta/vivo?negocio=${N}&fecha=${f}`, { headers: { cookie: `tl_s=${ev1.tk}; tl_dev=${ev1.dev}` }, signal: ab.signal }); let txt = ''; void (async () => { const d = new TextDecoder(); try { for await (const x of sse.body) txt += d.decode(x); } catch { /* cortado */ } })();
    ok(sse.status === 200 && await espera(() => /event: resumen/.test(txt)), 'la del equipo mira el Monitor en vivo'); await abre(ev1, null); await detiene('Eva'); ok(await espera(() => /event: cerrada/.test(txt), 12000), 'y se le corta en cuanto su cuenta se detiene', txt.slice(-200)); ab.abort(); await levanta('Eva');
    ok(!errores.length, 'sin errores en la pantalla', errores);
  } catch (e) { malas++; console.error(e); } finally {
    await br?.close().catch(() => undefined);
    await P.cerrarSesiones().catch(() => undefined); await P.db.end();
  }
  console.log(malas ? `\n✗ ${malas} en rojo` : '\nTodo en verde'); process.exit(malas ? 1 : 0);
})();
