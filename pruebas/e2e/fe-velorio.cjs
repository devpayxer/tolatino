// Ig-7 · El aviso de velorio: una comprobación por cada regla del plan (1–11) y los casos límite (hora de verano, fecha movida, fecha añadida después, esconder y editar a la vez,
// licencia vencida). Comparado con Ever Loved (aviso con fecha, hora y lugar para compartir; sin su recaudación) y Legacy.com (lo escribe la funeraria; sin libro de comentarios).
// Personas inventadas. Deja la base como estaba (los avisos de la prueba se cierran y se borran).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync, spawn } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, FUN = 'funeraria-la-paz', IGL = 'parroquia-santa-maria', NOM = 'Rosa Inventada', APE = 'Prueba Velorio', TODO = `${NOM} ${APE}`;
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -v ON_ERROR_STOP=1 -U tolatino -d tolatino -qAt`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const sqlYa = (q) => new Promise((r) => { const p = spawn('docker', ['exec', '-i', ENT.DB, 'psql', '-v', 'ON_ERROR_STOP=1', '-U', 'tolatino', '-d', 'tolatino', '-qAt']); let o = ''; p.stdout.on('data', (d) => { o += d; }); p.stderr.on('data', (d) => { o += d; }); p.on('close', () => r(o.trim())); p.stdin.end(q); });
const falla = (q) => { try { sql(q); return ''; } catch (e) { return String(e.stderr); } };
const M = `select set_config('tl.velorio', '1', false);`; // la marca de las funciones de la base: solo para mover fechas en la prueba
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 32; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const espera = async (f, ms = 9000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const barrer = () => execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`).toString(); // en la base de prueba nadie llama al barrido cada minuto
const HOY = `fecha_en_ciudad('hzl', now())`;
// Un aviso por la base, con las mismas reglas que el panel (los disparadores): devuelve su id.
const crea = (neg, o = {}) => sql(`insert into wake_notices (business_id, city_id, is_minor, first_name, last_name, closes_on) values ('${neg}', 'hzl', ${!!o.menor}, '${o.menor ? 'Luz' : NOM}', ${o.menor ? 'null' : `'${APE}'`}, current_date) returning id`);
const permiso = (id, x = 'false, false') => sql(`insert into wake_consents (notice_id, business_id, relative_name, relation, given_on, noted_by, photo_ok, search_ok) select id, business_id, 'Marta Inventada', 'hijo', ${HOY}, (select id from users where phone like '%5705550422' limit 1), ${x} from wake_notices where id = '${id}'
  on conflict (notice_id) do update set photo_ok = excluded.photo_ok, search_ok = excluded.search_ok`);
const fecha = (id, d = 3, lugar = `'negocio', null, null, null`, h = '18:00') => sql(`insert into wake_services (notice_id, business_id, city_id, kind, day, at, place, public_kind, address, zone_id) select id, business_id, city_id, 'velatorio', ${HOY} + ${d}, '${h}', ${lugar} from wake_notices where id = '${id}' returning id`);
const publica = (id) => sql(`update wake_notices set status = 'published' where id = '${id}'`);
const uno = (id, c) => sql(`select ${c} from wake_notices where id = '${id}'`);
const quitar = (id, h) => sql(`select velorio_quitar('${id}', 'familia', ${h ? `'${h}'` : 'null'})`);
(async () => {
  const marca = sql('select now()'), flag = sql(`select enabled || '|' || scope from feature_flags where key = 'iglesias_velorio'`), sello = sql(`select coalesce(verified, false) from business_stats_cache where business_id = '${IGL}'`);
  const lic0 = sql(`select coalesce(jsonb_agg(jsonb_build_object('id', id, 's', status, 'e', expires_on)), '[]') from licenses where business_id = '${FUN}' and kind = 'pa_funeraria'`), cfg0 = sql(`select coalesce(jsonb_agg(p), '[]') from platform_config p where key like 'velorio_%'`);
  ok(sql(`select count(*) from feature_flags where key = 'iglesias_velorio'`) === '1', '11 · el interruptor existe');
  const b = await chromium.launch(); const err = [];
  const adm = sql(`select id from users where phone like '%5705550199' limit 1`), due = sql(`select id from users where phone like '%5705550422' limit 1`);
  try {
    sql(`update wake_removals set created_at = created_at - interval '2 hours' where created_at > now() - interval '1 hour'`); // el tope de «Quitar» es por hora: lo de una corrida anterior no cuenta en esta
    sql(`update business_stats_cache set verified = true where business_id = '${IGL}'; update licenses set status = 'withdrawn' where business_id = '${FUN}' and kind = 'pa_funeraria'`);
    const mira = (pg) => { pg.on('pageerror', (e) => err.push(e.message)); };
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage(); mira(p);
    const d = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage(); mira(d);
    const anon = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); mira(anon);

    console.log('11 · Apagado: no se crea ni se ve; quien puede publicar');
    sql(`update feature_flags set enabled = false where key = 'iglesias_velorio'`);
    ok(/vel_no_publica|no puede publicar/.test(falla(`insert into wake_notices (business_id, city_id, first_name, last_name, closes_on) values ('${IGL}', 'hzl', '${NOM}', '${APE}', current_date)`)), 'con el interruptor apagado la base no deja crear');
    sql(`update feature_flags set enabled = true, scope = 'all' where key = 'iglesias_velorio'`);
    ok(sql(`select velorio_publicador('${FUN}')`) === 'f', 'funeraria sin licencia de su estado: no publica, aunque tenga sello');
    sql(`insert into licenses (business_id, kind, title, number, status, checked_at, city_id, state, expires_on) values ('${FUN}', 'pa_funeraria', '{"es":"Prueba","en":"Test"}', 'FD-000000', 'valid', now(), 'hzl', 'PA', ${HOY} + 90)`);
    ok(sql(`select velorio_publicador('${FUN}')`) === 't', 'con su licencia válida: publica');
    sql(`update licenses set status = 'valid', checked_at = clock_timestamp(), expires_on = ${HOY} - 1 where business_id = '${FUN}' and number = 'FD-000000'`); ok(sql(`select velorio_publicador('${FUN}')`) === 'f', 'vencida ayer en su ciudad: no publica'); sql(`update licenses set status = 'valid', checked_at = clock_timestamp(), expires_on = ${HOY} where business_id = '${FUN}' and number = 'FD-000000'`);
    ok(sql(`select velorio_publicador('${FUN}')`) === 't', 'vence hoy: hoy todavía publica'); sql(`update licenses set status = 'valid', checked_at = clock_timestamp(), expires_on = ${HOY} + 90 where business_id = '${FUN}' and number = 'FD-000000'`);
    ok(sql(`select velorio_publicador('${IGL}')`) === 't' && sql(`select velorio_publicador('barberia-el-primo')`) === 'f', 'iglesia con sello sí; otra categoría no');

    console.log('1 · Sin permiso anotado no se publica (y los datos: sin causa, sin casa, sin texto libre)');
    const a = crea(FUN); ok(/permiso de la familia/.test(falla(`update wake_notices set status = 'published' where id = '${a}'`)), 'sin permiso: no');
    permiso(a); ok(/falta una fecha/.test(falla(`update wake_notices set status = 'published' where id = '${a}'`)), 'sin fecha: no');
    ok(falla(`update wake_notices set first_name = 'Rosa murió de cáncer' where id = '${a}'`) && falla(`update wake_notices set last_name = 'Zelle 5705551234' where id = '${a}'`), 'ni la causa ni un pago caben en el nombre');
    for (const x of ['1 Murió de cáncer, donaciones por Zelle', '45 Wyoming St, donde vive la familia Pérez', '45 Wyoming St gofund.me', '119 Broad St Apt 3', '123 Main St Depto 3', '123 Main St 455-1234']) ok(sql(`select velorio_direccion_ok('${x}')`) === 'f', `«${x}» no es una dirección`);
    for (const x of ['119-121 W Broad St', '300 S Poplar St, Suite 200, Hazleton, PA 18201', '700 Hospital Dr', '14 O’Neill Ave', '25 Meeting House Rd', '1201 N Church St, Apartado 12, Hazleton']) ok(sql(`select velorio_direccion_ok(velorio_limpio('${x}'))`) === 't', `«${x}» pasa`);
    ok(sql(`select velorio_nombre_ok(velorio_limpio('O’Neill'), 4) and velorio_nombre_ok(velorio_limpio('D’Angelo'), 4) and not velorio_nombre_ok('Rosa gofund.me', 4)`) === 't', 'O’Neill y D’Angelo pasan; un dominio no');
    const s1 = fecha(a); const zona = sql(`select id from zones where city_id = 'hzl' order by sort, id limit 1`);
    ok(falla(`insert into wake_services (notice_id, business_id, city_id, kind, day, at, place, address, zone_id) select id, business_id, city_id, 'rosario', ${HOY} + 1, '19:00', 'casa', '12 Oak St', '${zona}' from wake_notices where id = '${a}'`), 'en una casa no cabe la dirección');
    const s2 = fecha(a, 1, `'casa', null, null, '${zona}'`, '19:00');
    ok(/60 días/.test(falla(`update wake_services set day = ${HOY} + 61 where id = ${s1}`)) && /60 días/.test(falla(`update wake_services set day = ${HOY} - 1 where id = ${s1}`)), 'la fecha: de hoy a 60 días desde que se creó');
    publica(a); ok(uno(a, 'status') === 'published', 'con permiso y fecha: publicado');
    const men = crea(IGL, { menor: true }); ok(falla(`update wake_notices set first_name = 'Luz María Pérez' where id = '${men}'`), 'de un menor, una o dos palabras');
    const cam = crea(IGL); sql(`update wake_notices set is_minor = true where id = '${cam}'`); ok(uno(cam, `first_name || '|' || coalesce(last_name, 'nada')`) === 'Rosa|nada', 'marcarlo después como menor borra el apellido');

    console.log('2 · Sale al publicarse, y el equipo lo revisa después, por versión');
    const caso = () => sql(`select id || '|' || priority from queue_items where queue = 'velorio' and subject_id = '${a}' and status = 'open'`);
    ok(/\|normal$/.test(caso()), 'el caso entra en la cola'); const r = await anon.goto(`${B}/aviso/${a}`); await anon.waitForLoadState('networkidle'); let h = await anon.locator('body').innerText();
    ok(h.includes(TODO) && /Cómo llegar/.test(h), 'se ve al publicarse, con «Cómo llegar»'); ok(/En una casa/.test(h) && /Pregunta a la familia/.test(h) && (h.match(/Cómo llegar/g) ?? []).length === 1, 'en una casa: solo la zona, sin mapa');
    await anon.screenshot({ path: OUT + 'fe-velorio-m.png', fullPage: true }); await d.goto(`${B}/aviso/${a}`); await d.waitForLoadState('networkidle'); await d.screenshot({ path: OUT + 'fe-velorio-d.png', fullPage: true });
    const dec = (q, v, pet) => sql(`select velorio_decidir('${adm}', '${a}', '${q}', ${v}, ${pet || 'null'})`), ver = () => uno(a, 'version'), pet = () => sql(`select coalesce(max(id)::text, '') from wake_removals where notice_id = '${a}'`);
    const v0 = ver(); sql(`update wake_services set at = '18:30' where id = ${s1}`); ok(Number(ver()) > Number(v0) && dec('aprobar', v0) === 'cambio', 'aprobar una versión que ya cambió: «cambio»');
    ok(dec('aprobar', ver()) === 'ok' && uno(a, 'ok_version = version') === 't', 'aprobada la de ahora'); sql(`update wake_notices set last_name = 'Prueba Velorios' where id = '${a}'; update wake_notices set last_name = '${APE}' where id = '${a}'`); ok(uno(a, 'ok_version < version') === 't', 'editar tras aprobar la vuelve a la cola');
    const fo = sql(`insert into media (owner_kind, owner_id, url, private, uploaded_by) values ('wake', '${a}', '/api/medios/privada/' || gen_random_uuid(), true, '${due}') returning id`);
    ok(/no autorizó la foto/.test(falla(`update wake_notices set photo_id = '${fo}' where id = '${a}'`)), 'sin la casilla de la familia, no hay foto'); permiso(a, 'true, false'); sql(`update wake_notices set photo_id = '${fo}' where id = '${a}'`);
    ok(sql(`select velorio_foto_publica('${a}') is null`) === 't' && (await anon.request.get(`${B}/api/aviso/foto/${a}`)).status() === 404, 'la foto no se ve hasta que una persona la aprueba'); dec('aprobar', ver()); ok(sql(`select velorio_foto_publica('${a}') is not null`) === 't', 'aprobada, se ve');

    console.log('5 · Fuera de buscadores, sin caché y sin nombre en la ficha');
    ok(/noindex/.test(r.headers()['x-robots-tag'] ?? '') && /no-store/.test(r.headers()['cache-control'] ?? '') && /noindex/.test(await anon.locator('meta[name="robots"]').getAttribute('content')), 'noindex por meta y cabecera, y no-store');
    const con = await anon.goto(`${B}/aviso/${a}?buscar=1`); ok(/noindex/.test(await anon.locator('meta[name="robots"]').getAttribute('content')) && con.ok(), '?buscar=1 sin permiso de la familia: sigue noindex');
    const ficha = await (await anon.request.get(`${B}/n/${FUN}`)).text(); ok(ficha.includes('Avisos de velorio') && !ficha.includes(APE), 'la ficha dice «Avisos de velorio» y ningún nombre está en su HTML');
    ok(!(await (await anon.request.get(`${B}/buscar?q=${encodeURIComponent(NOM)}`)).text()).includes(APE) && !(await (await anon.request.get(`${B}/sitemap.xml`)).text()).includes('/aviso/'), 'ni en Buscar ni en el mapa del sitio');
    ok(!(await (await anon.request.get(`${B}/aviso/${a}`)).text()).includes('og:image" content="' + B + '/api/aviso'), 'la foto no va en la vista previa sin elegirlo'); await anon.goto(`${B}/aviso/negocio/${FUN}`); ok((await anon.locator('body').innerText()).includes(TODO), 'la lista del negocio, aparte');

    console.log('7 · Guardar pide cuenta; un aviso por versión, con texto neutro');
    await anon.goto(`${B}/aviso/${a}`); await clic(anon.getByRole('button', { name: 'Guardar', exact: true })); ok(await espera(async () => !!(await vis(anon.getByText('Entra para guardarlo')))), 'sin cuenta, pide entrar');
    await entrar(p, '5705550422'); await p.goto(`${B}/aviso/${a}`); await clic(p.getByRole('button', { name: 'Guardar', exact: true })); ok(await espera(() => sql(`select count(*) from wake_saves where notice_id = '${a}'`) === '1'), 'guardado');
    const avisos = () => Number(sql(`select count(*) from notifications where ref_kind = 'wake_notice' and ref_id = '${a}'`)), pend = () => sql(`begin; select count(*) from velorio_por_avisar(200) where notice_id = '${a}'; rollback;`);
    ok(pend() === '0', 'recién guardado, nada que avisar'); sql(`update wake_services set at = '17:00' where id = ${s1}`); ok(pend() === '1', 'cambió la hora: uno por avisar'); barrer(); ok(await espera(() => avisos() === 1, 20000), 'el barrido avisa una vez'); barrer(); ok(avisos() === 1, 'y otra pasada no repite');
    ok(!sql(`select title || body from notifications where ref_kind = 'wake_notice' and ref_id = '${a}'`).includes('Rosa'), 'sin el nombre'); ok(pend() === '0', 'la misma versión no se repite');

    console.log('3 y 4 · «Quitar este aviso» sin cuenta; solo el equipo lo devuelve');
    await anon.goto(`${B}/aviso/${a}`); await clic(anon.getByRole('button', { name: 'Quitar este aviso' })); await anon.screenshot({ path: OUT + 'fe-velorio-quitar-m.png', fullPage: true }); await clic(anon.getByRole('button', { name: 'Soy de la familia y no lo queremos publicado' })); await clic(anon.getByRole('button', { name: 'Quitar ahora' }));
    ok(await espera(() => uno(a, 'hidden_at is not null') === 't'), 'se esconde al momento'); ok(/\|alta$/.test(caso()), 'y entra en la cola urgente');
    const et = await (await anon.request.get(`${B}/aviso/${a}`)).text(); ok(!et.includes(APE) && /<title>Aviso · To/.test(et) && !/og:image/.test(et) && (await anon.request.get(`${B}/api/aviso/foto/${a}`)).status() === 404, 'escondido: título neutro, sin nombre, sin imagen y sin foto');
    sql(`update wake_services set at = '16:00' where id = ${s1}; update wake_notices set last_name = 'Prueba Editada' where id = '${a}'; update wake_notices set hidden_at = null where id = '${a}'`); ok(uno(a, 'hidden_at is not null') === 't', 'editar no lo vuelve a mostrar'); ok(pend() === '0', 'de uno escondido no se avisa');
    dec('aprobar', ver()); ok(uno(a, 'hidden_at is not null') === 't', 'aprobar tampoco');
    const pv = pet(); ok(quitar(a, 'otro-origen') === 'ok' && dec('devolver', ver(), pv) === 'cambio', 'devolver sobre una petición vieja: «cambio»'); ok(dec('devolver', ver(), pet()) === 'ok' && uno(a, 'hidden_at is null') === 't', 'sobre la última: vuelve a verse');
    ok(quitar(a, 'otro-origen') === 'cola' && uno(a, 'hidden_at is null') === 't' && /\|alta$/.test(caso()), 'la repetida del mismo origen no lo esconde, pero no se pierde'); ok(quitar(a, 'tercer-origen') === 'ok' && uno(a, 'hidden_at is not null') === 't', 'una petición nueva tras devolverlo lo esconde otra vez');
    const n0 = sql(`select count(*) from wake_removals where notice_id = '${a}'`); quitar(a, 'tercer-origen'); ok(sql(`select count(*) from wake_removals where notice_id = '${a}'`) === n0, 'repetida sin decidir: no suma');
    dec('devolver', ver(), pet()); sql(`insert into platform_config (key, value) values ('velorio_quitar_aviso_h', '1') on conflict (key) do update set value = excluded.value`); ok(quitar(a, 'cuarto-origen') === 'cola' && uno(a, 'hidden_at is null') === 't' && /\|alta$/.test(caso()), 'pasado el tope por hora: no esconde, y entra urgente'); ok(quitar(a, 'cuarto-origen') === 'cola' && uno(a, 'hidden_at is null') === 't', 'la misma red repite: sigue a la vista y no dice que se escondió');
    sql(`delete from platform_config where key = 'velorio_quitar_aviso_h'`); dec('quitar', ver(), pet()); ok(uno(a, 'hidden_at is not null') === 't', '«Dejarlo quitado» lo esconde'); dec('devolver', ver(), pet());
    const [x1] = await Promise.all([sqlYa(`select velorio_quitar('${a}', 'privacidad', 'quinto-origen')`), sqlYa(`update wake_services set at = '15:00' where id = ${s1}`), sqlYa(`update wake_notices set last_name = 'Prueba Doble' where id = '${a}'`)]); ok(x1 === 'ok' && uno(a, 'hidden_at is not null') === 't' && uno(a, 'last_name') === 'Prueba Doble', 'esconder y editar a la vez: queda escondido y editado');
    dec('devolver', ver(), pet());

    console.log('Licencia o sello que se pierde, suspensión y horario de verano');
    sql(`update licenses set status = 'valid', checked_at = clock_timestamp(), expires_on = ${HOY} - 1 where business_id = '${FUN}' and number = 'FD-000000'`); ok(sql(`select velorio_visible('${a}')`) === 'f' && /no puede publicar/.test(falla(`update wake_notices set last_name = 'Otra' where id = '${a}'`)), 'licencia vencida: se esconde y no se edita'); sql(`update licenses set status = 'valid', checked_at = clock_timestamp(), expires_on = ${HOY} + 90 where business_id = '${FUN}' and number = 'FD-000000'`);
    sql(`update businesses set status = 'suspended' where id = '${FUN}'`); ok(sql(`select velorio_visible('${a}')`) === 'f', 'negocio suspendido: se esconde'); sql(`update businesses set status = 'active' where id = '${FUN}'`); ok(sql(`select velorio_visible('${a}')`) === 't', 'de vuelta, se ve');
    sql(`${M} update wake_services set day = '2027-03-14', at = '02:30' where id = ${s1}`); ok(sql(`select velorio_publico('${a}')::text`).includes('"02:30"'), 'el día del cambio de hora: la hora es la que se escribió'); sql(`${M} update wake_services set day = ${HOY} + 3, at = '18:00' where id = ${s1}`);

    console.log('El equipo esconde y devuelve uno ya aprobado, sin caso abierto; cancelar y cambiar');
    dec('aprobar', ver()); sql(`update queue_items set status = 'decided', decided_at = now() where queue = 'velorio' and subject_id = '${a}' and status = 'open'`);
    ok(dec('esconder', ver(), pet()) === 'ok' && uno(a, 'hidden_at is not null') === 't' && caso() === '', 'esconder uno aprobado: deja de verse y no abre caso'); ok(dec('devolver', ver(), pet()) === 'ok' && uno(a, 'hidden_at is null') === 't', 'y se puede devolver');
    { const k3 = crea(IGL); permiso(k3); fecha(k3); publica(k3); const d3 = (q) => sql(`select velorio_decidir('${adm}', '${k3}', '${q}', ${uno(k3, 'version')}, (select max(id) from wake_removals where notice_id = '${k3}'))`); ok(d3('esconder') === 'ok' && d3('devolver') === 'sigue' && uno(k3, 'ok_version < version') === 't', 'esconder y devolver uno que nadie revisó: vuelve a la cola'); }
    const k1 = crea(IGL); permiso(k1); fecha(k1); publica(k1); const kc = () => sql(`select count(*) from queue_items where queue = 'velorio' and subject_id = '${k1}' and status = 'open'`), kd = (q) => sql(`select velorio_decidir('${adm}', '${k1}', '${q}', ${uno(k1, 'version')}, null)`);
    sql(`update wake_notices set status = 'cancelled' where id = '${k1}'`); ok(kc() === '1' && uno(k1, 'ok_version < version') === 't', 'cancelado antes de revisar: sigue en la cola'); ok(kd('aprobar') === 'ok', 'y se puede aprobar');
    const k2 = crea(IGL); permiso(k2); fecha(k2); publica(k2); sql(`select velorio_decidir('${adm}', '${k2}', 'aprobar', ${uno(k2, 'version')}, null); update queue_items set status = 'decided', decided_at = now() where queue = 'velorio' and subject_id = '${k2}' and status = 'open'`);
    sql(`update wake_notices set status = 'cancelled', first_name = 'Marina' where id = '${k2}'`); ok(sql(`select count(*) from queue_items where queue = 'velorio' and subject_id = '${k2}' and status = 'open'`) === '1' && uno(k2, 'ok_version < version') === 't', 'cancelar y cambiar el nombre a la vez: vuelve a la cola');

    console.log('8, 9 y 10 · El cierre: última fecha + 30, final, y se borra todo');
    sql(`update wake_services set day = ${HOY} + 5 where id = ${s1}`); ok(uno(a, `closes_on = ${HOY} + 35`) === 't', 'última fecha + 30, recalculada por la base'); sql(`update wake_notices set closes_on = ${HOY} where id = '${a}'`); ok(uno(a, `closes_on = ${HOY} + 35`) === 't', 'nadie la pone a mano');
    sql(`${M} update wake_services set day = ${HOY} - 31 where notice_id = '${a}'; update wake_notices set photo_ok_id = photo_ok_id where id = '${a}'`); ok(uno(a, `closes_on < ${HOY}`) === 't', 'todas sus fechas pasaron hace 31 días');
    fecha(a, 2); ok(sql(`select velorio_cerrar('${a}')`) === 'f' && uno(a, 'status') === 'published', 'una fecha añadida después gana: no se cierra'); sql(`${M} delete from wake_services where notice_id = '${a}' and day > ${HOY}; update wake_notices set photo_ok_id = photo_ok_id where id = '${a}'`);
    quitar(a, 'sexto-origen'); ok(sql(`select velorio_cerrar('${a}')`) === 't', 'se cierra aunque haya una petición sin resolver');
    ok(uno(a, `status || '|' || coalesce(first_name, '') || coalesce(last_name, '') || coalesce(photo_id::text, '')`) === 'closed|' && sql(`select (select count(*) from wake_services where notice_id = '${a}') + (select count(*) from wake_saves where notice_id = '${a}') + (select count(*) from wake_consents where notice_id = '${a}') + (select count(*) from notifications where ref_kind = 'wake_notice' and (ref_id = '${a}' or (user_id = '${due}' and created_at >= '${marca}' and href = '/aviso/${a}'))) + (select count(*) from wake_removals where notice_id = '${a}' and ip_hash is not null)`) === '0', 'nombre, foto, lugares, guardados, avisos y huellas: borrados');
    ok(sql(`select relative_name || '|' || relation from wake_consents_kept where notice_id = '${a}'`) === 'Marta Inventada|hijo', 'del permiso quedan familiar, parentesco y fecha, solo para el equipo'); ok(/cerrado es final/.test(falla(`update wake_notices set status = 'published' where id = '${a}'`)), 'cerrado es final');
    barrer(); ok(await espera(() => sql(`select url from media where id = '${fo}'`) === 'privado/borrada', 20000), 'el barrido saca la foto del almacén'); sql(`update wake_consents_kept set closed_on = ${HOY} - 400 where notice_id = '${a}'; select velorio_olvidar()`); ok(sql(`select count(*) from wake_consents_kept where notice_id = '${a}'`) === '0', 'el permiso vence con el plazo de Configuración (provisional)');
    await p.goto(B + '/avisos'); await p.waitForLoadState('networkidle'); ok(sql(`select count(*) from notifications where user_id = '${due}' and ref_kind = 'wake_notice' and title = ''`) !== '0' && p.url().endsWith('/avisos') && !/aviso de velorio/i.test(await p.locator('body').innerText()), 'el aviso vaciado no sale en la campana');
    const bo = crea(IGL); permiso(bo); sql(`${M} update wake_notices set last_name = last_name where id = '${bo}'; alter table wake_notices disable trigger wake_notices_antes; update wake_notices set closes_on = ${HOY} where id = '${bo}'; alter table wake_notices enable trigger wake_notices_antes`); ok(sql(`select velorio_cerrar('${bo}')`) === 't' && sql(`select count(*) from wake_consents_kept where notice_id = '${bo}'`) === '0', 'un borrador caduca y no guarda nada');
    ok(sql(`select count(*) from audit_entries where target_kind = 'wake_notice' and at >= '${marca}' and (coalesce(before::text, '') || coalesce(after::text, '') || coalesce(reason, '')) ~ 'Inventada|Prueba V|Marta'`) === '0' && sql(`select count(*) from queue_items where queue = 'velorio' and (coalesce(reason, '') || coalesce(decision, '')) ~ 'Inventada|Marta'`) === '0', '10 · ni la auditoría ni las colas llevan nombres');

    console.log('Cancelar, y el panel y el Super Admin de verdad');
    const c1 = crea(FUN); permiso(c1); fecha(c1); publica(c1); sql(`update licenses set status = 'valid', checked_at = clock_timestamp(), expires_on = ${HOY} - 1 where business_id = '${FUN}' and number = 'FD-000000'; update wake_notices set status = 'cancelled' where id = '${c1}'; update licenses set status = 'valid', checked_at = clock_timestamp(), expires_on = ${HOY} + 90 where business_id = '${FUN}' and number = 'FD-000000'`);
    await anon.goto(`${B}/aviso/${c1}`); h = await anon.locator('body').innerText(); ok(/Se canceló/.test(h) && !/Cómo llegar/.test(h), 'se cancela también sin licencia; la página lo dice, sin lugares');
    await p.goto(`${B}/panel/${FUN}/vendes/herramienta`); await p.getByText('AVISOS DE VELORIO').first().waitFor(); await p.waitForLoadState('networkidle'); await clic(p.getByRole('button', { name: 'Crear aviso' })); await p.getByText('Aviso nuevo').first().waitFor();
    await p.locator('input:visible').nth(0).fill(NOM); await p.locator('input:visible').nth(1).fill(APE); await p.screenshot({ path: OUT + 'fe-velorio-panel-nuevo-m.png', fullPage: true }); await clic(p.getByRole('button', { name: 'Crear borrador' })); ok(await espera(() => sql(`select count(*) from wake_notices where business_id = '${FUN}' and status = 'draft' and created_at >= '${marca}'`) === '1'), 'el panel crea el borrador');
    await clic(p.getByText(TODO, { exact: true })); await p.getByText('Permiso de la familia').first().waitFor(); await p.screenshot({ path: OUT + 'fe-velorio-panel-m.png', fullPage: true });
    const e1 = crea(IGL); permiso(e1); fecha(e1); publica(e1); quitar(e1, 'admin-origen'); const cq = sql(`select id from queue_items where queue = 'velorio' and subject_id = '${e1}' and status = 'open'`); await entrar(d, '5705550199'); await d.goto(`${B}/admin/colas?cola=velorio&caso=${cq}`); await d.getByText('PERMISO DE LA FAMILIA').first().waitFor(); await d.screenshot({ path: OUT + 'fe-velorio-cola-d.png', fullPage: true });
    ok(!!(await vis(d.getByRole('button', { name: /Devolver a la vista/ }))) && !!(await vis(d.getByRole('button', { name: /Dejarlo quitado/ }))), 'el equipo ve el caso y sus decisiones'); await d.goto(`${B}/admin/negocios/${IGL}?tab=cat`); await d.waitForLoadState('networkidle'); ok(!(await d.locator('body').innerText()).includes(APE), 'Negocios 360° no dice el nombre');
    const e2 = crea(FUN); permiso(e2); fecha(e2); publica(e2); sql(`select velorio_decidir('${adm}', '${e2}', 'aprobar', ${uno(e2, 'version')}, null); update queue_items set status = 'decided', decided_at = now() where queue = 'velorio' and subject_id = '${e2}' and status = 'open'`);
    await d.goto(`${B}/admin/negocios/${FUN}?tab=vende`); await clic(d.getByRole('button', { name: 'Esconder', exact: true })); await clic(d.getByText('Los datos no coinciden')); await d.screenshot({ path: OUT + 'fe-velorio-360-d.png', fullPage: true }); await clic(d.getByRole('button', { name: 'Esconder', exact: true }).last());
    ok(await espera(() => uno(e2, 'hidden_at is not null') === 't') && sql(`select count(*) from audit_entries where action = 'velorio.esconder' and target_id = '${e2}'`) === '1', 'Negocios 360° esconde uno aprobado y queda en la auditoría'); ok(!!(await espera(async () => !!(await vis(d.getByRole('button', { name: 'Devolver a la vista' }))))), 'y ofrece devolverlo');
    sql(`update feature_flags set enabled = false where key = 'iglesias_velorio'`); ok(sql(`select velorio_visible('${e1}')`) === 'f' && quitar(e1, 'apagado') === 'ok', '11 · apagado: nada se ve y «Quitar» sigue');
    ok(!err.length, 'sin errores en el navegador: ' + err.join(' · ').slice(0, 300));
  } finally {
    await b.close();
    sql(`${M} alter table wake_notices disable trigger wake_notices_antes; update wake_notices set closes_on = ${HOY} - 1 where created_at >= '${marca}' and status <> 'closed'; alter table wake_notices enable trigger wake_notices_antes; select velorio_cerrar(id) from wake_notices where created_at >= '${marca}';
      delete from wake_consents_kept k using wake_notices w where w.id = k.notice_id and w.created_at >= '${marca}'; delete from licenses where business_id = '${FUN}' and number = 'FD-000000'; update licenses l set status = x->>'s', expires_on = (x->>'e')::date from jsonb_array_elements('${lic0}'::jsonb) x where l.id = (x->>'id')::bigint;
      update business_stats_cache set verified = ${sello === 't' || sello === 'true'} where business_id = '${IGL}'; update businesses set status = 'active' where id = '${FUN}'; delete from platform_config where key like 'velorio_%'; insert into platform_config select r.* from jsonb_array_elements('${cfg0}'::jsonb) x, jsonb_populate_record(null::platform_config, x) r;
      update feature_flags set enabled = ${flag.split('|')[0] === 'true' || flag.startsWith('t')}, scope = '${flag.split('|')[1]}' where key = 'iglesias_velorio'`);
  }
  console.log('OK fe-velorio'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
