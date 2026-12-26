// 24 dic · Decisión KR · Una cuenta baneada por fraude o seguridad que se borra deja solo la huella de su teléfono. De punta a punta: la purga (archivos reales), las dos puertas por donde
// entra un número (abrir cuenta y cambiar de teléfono), «Pedir que lo revisen», el caso del Admin y levantar el baneo; y que nadie la lista. Con baneo y dinero pendiente: primero se paga.
// Teléfono y computadora, ES y EN. Crea sus filas y las cierra. Guardián huellaDeBaneo.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'), crypto = require('crypto');
const { cargarApp, cargar } = require('../lib/ts-servidor.cjs'), { telefonoLibre } = require('../lib/telefono-libre.cjs');
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
const B = ENT.B, OUT = ENT.S + '/cap/', T = `huella${crypto.randomBytes(3).toString('hex')}`, ADM = '5705550199', ADM2 = '5705550188';
const D = cargar('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const PU = cargarApp('apps/web/lib/datos/purgar.ts', { 'apps/web/lib/db.ts': D, 'apps/web/lib/medios.ts': { mediosListos: () => true, borrarObjeto: async () => undefined } });
const HU = cargarApp('apps/web/lib/huella-baneo.ts', { 'apps/web/lib/db.ts': D });
let n = 0, mal = 0; const ok = (x, m) => { n++; if (!x) mal++; console.log(`  ${x ? '✓' : '✗'} ${m}`); };
const M = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' };
const post = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
const entra = async (p, t) => { await db.query(`delete from otp_codes where phone = $1`, [`+1${t}`]); const a = await post(p, '/api/cuenta/codigo', { telefono: t }); return post(p, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); };
const crudo = async (s, v = []) => { const k = await db.connect(); try { await k.query('set session_replication_role = replica'); return (await k.query(s, v)).rows[0]; } finally { await k.query('set session_replication_role = default').catch(() => undefined); k.release(); } };
const huellas = async (caso) => (await q1(`select count(*)::int as n from baneo_huellas where caso = $1::bigint`, [caso])).n;

(async () => {
  require('../lib/negocio-nuevo.cjs').equipo(ADM2);
  await db.query(`delete from otp_codes where phone like '+1570555%'`);
  const staff = async (t) => (await q1(`select id::text from users where phone = $1`, [`+1${t}`])).id, SA = await staff(ADM), SB = await staff(ADM2);
  await db.query(`update staff_members set role = 'admin' where user_id = $1`, [SB]);
  const usados = new Set(), libre = () => { for (;;) { const t = telefonoLibre('570555' + (1 + usados.size % 2)); if (!usados.has(t)) { usados.add(t); return t; } } };
  // Una cuenta baneada y ya vencida: [clase] o sin clase, como las de antes.
  const baneada = async (clase, o = {}) => { const tel = o.tel ?? libre();
    const id = (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test, status) values ($1, now(), 'Nadia', $2, 'hzl', 'es', true, $3) returning id::text`, [`+1${tel}`, T, o.kind === 'susp14' ? 'suspended' : 'banned'])).id;
    const caso = (await q1(`insert into sanctions (target_kind, target_id, city_id, kind, reason, by_staff, ban_class, ends_at) values ('user', $1, 'hzl', $2, $3, $4, $5, case when $2 = 'susp14' then now() + interval '9 days' end) returning id::text`, [id, o.kind ?? 'ban', `Motivo ${T}`, SA, clase])).id;
    await db.query(`update users set delete_at = now() - interval '1 minute' where id = $1`, [id]);
    return { id, tel, caso }; };
  const br = await chromium.launch(), err = [];
  const abre = async (o = M) => { const c = await br.newContext(o), p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); await p.goto(B + '/entrar'); return p; };
  try {
    console.log('1 · Qué deja huella');
    const F = await baneada('fraude'), G = await baneada('seguridad'), O = await baneada('otra'), V = await baneada(null), S = await baneada(null, { kind: 'susp14' });
    for (const x of [F, G, O, V, S]) x.r = await PU.purgarCuenta(x.id);
    ok([F, G, O, V, S].every((x) => x.r.ok), 'las cinco se borran enteras a su fecha');
    ok(await huellas(F.caso) === 1 && await huellas(G.caso) === 1, 'fraude y seguridad: queda la huella');
    ok(await huellas(O.caso) + await huellas(V.caso) + await huellas(S.caso) === 0, 'otra causa, un baneo de antes y una suspensión: nada');
    const fila = await q1(`select * from baneo_huellas where caso = $1::bigint`, [F.caso]);
    ok(Object.keys(fila).sort().join() === 'at,caso,clase,huella,id' && /^[0-9a-f]{64}$/.test(fila.huella) && !JSON.stringify(fila).includes(F.tel), 'solo huella, clase, caso y fecha; el número, no');
    ok([`+1${F.tel}`, F.tel].every((t) => ['sha256', 'sha512', 'md5'].every((h) => !crypto.createHash(h).update(t).digest('hex').startsWith(fila.huella.slice(0, 32)))), 'y no es un hash simple del número');
    ok((await q1(`select phone, first_name as n from users where id = $1`, [F.id])).phone === null, 'su teléfono ya no está');

    console.log('2 · Nadie la lista');
    const roles = await q(`select r.rolname as r from pg_roles r where not r.rolsuper and r.rolname not like 'pg\\_%' and r.rolname <> (select tableowner from pg_tables where tablename = 'baneo_huellas')
      and (has_table_privilege(r.rolname, 'baneo_huellas', 'select') or has_table_privilege(r.rolname, 'baneo_huellas', 'insert') or has_table_privilege(r.rolname, 'baneo_huellas', 'delete') or has_table_privilege(r.rolname, 'baneo_huellas', 'update'))`);
    ok(roles.length === 0, `ningún rol de la base puede leerla ni cambiarla${roles.length ? ': ' + roles.map((x) => x.r).join() : ''}`);
    const k = await db.connect();
    try {
      const falla = async (s, v = []) => { await k.query('begin'); try { await k.query('set local role tolatino_app'); await k.query(s, v); return ''; } catch (e) { return e.message; } finally { await k.query('rollback'); } };
      ok(/permission denied/.test(await falla('select count(*) from baneo_huellas')), 'el rol de la app no la lee');
      ok(/solo la purga|acceso/.test(await falla(`select baneo_huella_guardar($1::uuid, $2)`, [F.id, 'a'.repeat(64)])), 'ni guarda una fuera de la purga');
      ok(/permission denied/.test(await falla(`update baneo_revisiones set estado = 'allowed'`)), 'ni decide una petición sin su función');
    } finally { k.release(); }

    console.log('3 · Abrir una cuenta con ese número');
    const p = await abre();
    const e0 = await post(p, '/api/cuenta/codigo', { telefono: F.tel }), libre1 = libre(), e1 = await post(p, '/api/cuenta/codigo', { telefono: libre1 });
    ok(e0.status === e1.status && Object.keys(e0).sort().join() === Object.keys(e1).sort().join(), 'pedir el código contesta igual que con cualquier número');
    const e2 = await post(p, '/api/cuenta/verificar', { telefono: F.tel, codigo: '000000' });
    ok(!('revision' in e2) && !/revis/i.test(JSON.stringify(e2.mensaje ?? '')), 'sin el código bueno no se sabe nada');
    await db.query(`delete from otp_codes where phone = $1`, [`+1${F.tel}`]);
    await p.goto(B + '/entrar'); await p.getByPlaceholder('(570) 555-0134').fill(F.tel); await p.getByRole('button', { name: 'Enviarme el código' }).first().click(); await p.locator('[data-modo-pruebas] b').waitFor();
    await p.getByPlaceholder('······').fill((await p.locator('[data-modo-pruebas] b').innerText()).trim()); await p.getByRole('button', { name: 'Verificar' }).first().click();
    const pide = p.getByRole('button', { name: 'Pedir que lo revisen' }).first(); await pide.waitFor();
    const h = await p.locator('body').innerText();
    ok(/No pudimos usar este número/.test(h) && !/fraude|banead|suspendid|segurid|Nadia/i.test(h), 'lee un texto neutral: ni el motivo ni de quién era');
    ok(!(await q1(`select 1 as x from users where phone = $1`, [`+1${F.tel}`])) && !!(await q1(`select 1 as x from otp_codes where phone = $1 and used_at is not null`, [`+1${F.tel}`])), 'no se creó la cuenta y el código quedó gastado');
    ok(!(await p.context().cookies()).some((x) => x.name === 'tl_s'), 'ni una sesión');
    ok(await pide.isDisabled(), 'con menos de 20 letras no se envía');
    await p.screenshot({ path: OUT + 'huella-entrar-390.png', fullPage: true });

    console.log('4 · «Pedir que lo revisen»');
    const otra = await abre(), rv = (await entra(otra, G.tel)).revision;
    ok(!!rv?.ficha && (await post(p, '/api/cuenta/revisar', { ficha: rv.ficha, texto: 'Este número es mío desde enero.' })).status === 400, 'la ficha de otro aparato no sirve');
    ok((await post(otra, '/api/cuenta/revisar', { ficha: rv.ficha.slice(0, -2) + 'xx', texto: 'Este número es mío desde enero.' })).status === 400, 'ni cambiada');
    await p.locator('textarea').fill(`Compré esta línea en noviembre ${T}`); await pide.click(); await p.getByText('Recibimos tu petición').first().waitFor();
    const rev = await q1(`select id::text, texto, estado, to_jsonb(r)::text as j from baneo_revisiones r where caso = $1::bigint`, [F.caso]);
    ok(rev.estado === 'open' && !rev.j.includes(F.tel), 'queda la petición, sin el número'); await p.screenshot({ path: OUT + 'huella-pedida-390.png', fullPage: true });
    const v2 = await entra(p, F.tel); ok(v2.status === 403 && v2.revision.estado === 'open' && !v2.revision.ficha && v2.revision.numero === `RN-${rev.id}`, 'si vuelve, ve que se está revisando; una a la vez');

    console.log('5 · El caso, para un Admin que no puso el baneo');
    const caso = (await q1(`select id::text from queue_items where queue = 'apel' and subject_kind = 'baneo_revision' and subject_id = $1 and status = 'open'`, [rev.id])).id;
    const a1 = await abre({ viewport: { width: 1360, height: 900 } }); await entra(a1, ADM); await a1.goto(`${B}/admin/colas?caso=${caso}`); await a1.getByText(`Revisión de número RN-${rev.id}`).first().waitFor();
    ok(await a1.getByText('Tú pusiste el baneo').first().isVisible() && await a1.getByRole('button', { name: 'Dejar entrar' }).count() === 0, 'quien baneó lo ve, sin botones');
    let e = ''; try { await q(`select baneo_revision_decidir($1::bigint, $2::uuid, true, 'x')`, [rev.id, SA]); } catch (x) { e = x.message; } ok(/otra persona/.test(e), 'y la base tampoco lo deja');
    await db.query(`update staff_members set role = 'moderador' where user_id = $1`, [SB]);
    const a2 = await abre({ viewport: { width: 1360, height: 900 } }); await entra(a2, ADM2); await a2.goto(`${B}/admin/colas?cola=apel`); await a2.waitForLoadState('networkidle');
    ok(!(await a2.content()).includes(`RN-${rev.id}`), 'un moderador no lo ve en la lista'); await a2.goto(`${B}/admin/colas?caso=${caso}`); await a2.waitForLoadState('networkidle'); ok(!(await a2.content()).includes(T), 'ni abriéndolo');
    e = ''; try { await q(`select baneo_revision_decidir($1::bigint, $2::uuid, true, 'x')`, [rev.id, SB]); } catch (x) { e = x.message; } ok(/solo un Admin/.test(e), 'ni lo decide');
    await db.query(`update staff_members set role = 'admin' where user_id = $1`, [SB]);
    await a2.goto(`${B}/admin/colas?caso=${caso}`); await a2.getByRole('button', { name: 'Dejar entrar' }).first().waitFor(); await a2.screenshot({ path: OUT + 'huella-caso-1360.png', fullPage: true });
    ok((await a2.content()).includes(T) && !(await a2.content()).includes(F.tel), 'otro Admin ve lo que escribió; el número, no');
    const m2 = await abre(); await entra(m2, ADM2); await m2.goto(`${B}/admin/colas?caso=${caso}`); await m2.getByRole('button', { name: 'Dejar entrar' }).first().waitFor(); await m2.screenshot({ path: OUT + 'huella-caso-390.png', fullPage: true });
    ok(await m2.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'sin scroll de lado');
    const decide = async (pg, boton, plantilla) => { await pg.getByRole('button', { name: boton }).first().click(); await pg.getByText(plantilla).first().click(); await pg.getByRole('button', { name: boton }).last().click(); };
    await decide(a2, 'Mantener', 'No explica desde cuándo es suyo');
    for (let i = 0; i < 40 && (await q1(`select estado from baneo_revisiones where id = $1::bigint`, [rev.id])).estado === 'open'; i++) await new Promise((r) => setTimeout(r, 250));
    let d = await q1(`select estado, texto, motivo, decided_by::text as por from baneo_revisiones where id = $1::bigint`, [rev.id]);
    ok(d.estado === 'kept' && d.texto === null && d.motivo && d.por === SB && await huellas(F.caso) === 1, '«Mantener»: con motivo, lo escrito se borra y la huella sigue');
    ok(!!(await q1(`select 1 as x from audit_entries where action = 'numero.mantener' and target_id = $1 and actor_id = $2`, [`RN-${rev.id}`, SB])), 'queda en la auditoría');
    const v3 = await entra(p, F.tel); ok(v3.revision.estado === 'kept' && !v3.revision.ficha && !!v3.revision.otra, 'la persona lo ve al volver, y cuándo puede volver a pedirlo');
    await db.query(`update baneo_revisiones set decided_at = now() - interval '31 days' where id = $1::bigint`, [rev.id]);
    const v4 = await entra(p, F.tel); ok(!!v4.revision.ficha, 'a los 30 días puede pedirlo otra vez');
    const p5 = await post(p, '/api/cuenta/revisar', { ficha: v4.revision.ficha, texto: `Tengo el recibo de la compañía ${T}` }); ok(p5.ok, 'y la pide');
    const c2 = (await q1(`select q.id::text from queue_items q join baneo_revisiones r on r.id::text = q.subject_id where q.subject_kind = 'baneo_revision' and q.status = 'open' and r.caso = $1::bigint`, [F.caso])).id;
    await a2.goto(`${B}/admin/colas?caso=${c2}`); await a2.getByRole('button', { name: 'Dejar entrar' }).first().waitFor(); await decide(a2, 'Dejar entrar', 'El número cambió de dueño');
    for (let i = 0; i < 40 && await huellas(F.caso); i++) await new Promise((r) => setTimeout(r, 250));
    ok(await huellas(F.caso) === 0 && (await q1(`select status as s from queue_items where id = $1::bigint`, [c2])).s === 'decided', '«Dejar entrar»: la huella se borra y el caso se cierra');
    const v5 = await entra(p, F.tel); ok(v5.status === 200 && v5.nuevo !== false, 'ese número ya abre una cuenta nueva');

    console.log('6 · Cambiar de teléfono');
    const mio = libre(), w = await abre(); await entra(w, mio); await post(w, '/api/cuenta/perfil', { nombre: 'Otra', apellido: T, apodo: '' }); await db.query(`update users set home_city_id = 'hzl' where phone = $1`, [`+1${mio}`]);
    await db.query(`delete from otp_codes where phone = $1`, [`+1${G.tel}`]);
    await w.goto(B + '/cuenta/perfil/telefono'); await w.getByPlaceholder('(570) 555-0199').fill(G.tel); await w.getByRole('button', { name: 'Mandarme el código' }).first().click(); await w.getByPlaceholder('482913').waitFor();
    await w.getByPlaceholder('482913').fill((await w.locator('body').innerText()).match(/el código es (\d{6})/)[1]); await w.getByRole('button', { name: 'Confirmar cambio' }).first().click();
    const pw = w.getByRole('button', { name: 'Pedir que lo revisen' }).first(); await pw.waitFor(); await w.screenshot({ path: OUT + 'huella-telefono-390.png', fullPage: true });
    ok(/No pudimos usar este número/.test(await w.locator('body').innerText()) && !!(await q1(`select 1 as x from users where phone = $1`, [`+1${mio}`])) && !(await q1(`select 1 as x from users where phone = $1`, [`+1${G.tel}`])), 'no cambia; su cuenta sigue con el suyo');
    await w.locator('textarea').fill(`La línea nueva es de mi trabajo ${T}`); await pw.click(); await w.getByText('Recibimos tu petición').first().waitFor();
    ok(!!(await q1(`select 1 as x from baneo_revisiones where caso = $1::bigint and estado = 'open'`, [G.caso])), 'y también puede pedir que lo revisen');

    console.log('7 · Levantar el baneo borra la huella');
    await a1.goto(`${B}/admin/usuarios/${G.id}`); await a1.getByRole('button', { name: 'Levantar el baneo' }).first().waitFor(); await a1.screenshot({ path: OUT + 'huella-360-1360.png', fullPage: true });
    await decide(a1, /^Levantar el baneo$/, 'Tenía razón: no rompe las reglas').catch(async () => { await a1.getByRole('button', { name: /Confirmar|Levantar/ }).last().click(); });
    for (let i = 0; i < 40 && await huellas(G.caso); i++) await new Promise((r) => setTimeout(r, 250));
    d = await q1(`select r.estado, r.texto, q.status as cola from baneo_revisiones r join queue_items q on q.subject_kind = 'baneo_revision' and q.subject_id = r.id::text where r.caso = $1::bigint order by r.id desc limit 1`, [G.caso]);
    ok(await huellas(G.caso) === 0 && d.estado === 'lifted' && d.texto === null && d.cola === 'decided', 'levantado: sin huella, y lo que esperaba se cierra');
    ok((await q1(`select status as s from users where id = $1`, [G.id])).s === 'deleted', 'la cuenta sigue borrada');
    ok((await entra(await abre(), G.tel)).status === 200, 'y el número se puede usar');

    console.log('8 · Baneo grave con un dinero pendiente: primero se paga');
    const P = await baneada('fraude'); await crudo(`insert into driver_balances (user_id, city_id, balance_cents) values ($1, 'hzl', 900)`, [P.id]);
    let r = await PU.purgarCuenta(P.id); ok(!r.ok && (await q1(`select phone from users where id = $1`, [P.id])).phone === `+1${P.tel}` && await huellas(P.caso) === 0, 'espera: el teléfono sigue y todavía no hay huella');
    ok((await entra(await abre(), P.tel)).status >= 400, 'mientras tanto no se abre otra cuenta con él');
    await crudo(`update driver_balances set balance_cents = 0 where user_id = $1`, [P.id]); r = await PU.purgarCuenta(P.id);
    ok(r.ok && (await q1(`select phone from users where id = $1`, [P.id])).phone === null && await huellas(P.caso) === 1, 'pagado: sale el teléfono y nace la huella');

    console.log('9 · Carreras');
    const L = await baneada('fraude'), c1 = await db.connect();
    try { await c1.query('begin'); await c1.query(`update sanctions set lifted_at = now(), lifted_by = $2, lift_reason = 'prueba' where id = $1::bigint`, [L.caso, SB]); const pu = PU.purgarCuenta(L.id); await new Promise((x) => setTimeout(x, 700)); await c1.query('commit'); await pu; } finally { c1.release(); }
    ok(await huellas(L.caso) === 0 && (await q1(`select phone from users where id = $1`, [L.id])).phone === null, 'levantar a la vez que se purga: no queda huella de un baneo levantado');
    const Q = await baneada('seguridad'), pq = await abre(); await db.query(`delete from otp_codes where phone = $1`, [`+1${Q.tel}`]); const aq = await post(pq, '/api/cuenta/codigo', { telefono: Q.tel });
    const [, vq] = await Promise.all([PU.purgarCuenta(Q.id), post(pq, '/api/cuenta/verificar', { telefono: Q.tel, codigo: aq.codigoPrueba })]);
    ok(vq.status >= 400 && !(await q1(`select 1 as x from users where phone = $1 and status = 'active'`, [`+1${Q.tel}`])), 'abrir la cuenta justo cuando se purga: no se cuela');

    console.log('10 · Banear pide la clase, y en inglés');
    const Z = libre(), zid = (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), 'Zoe', $2, 'hzl', 'es', true) returning id::text`, [`+1${Z}`, T])).id;
    await a1.goto(`${B}/admin/usuarios/${zid}`); await a1.getByRole('button', { name: /^Sancionar/ }).first().click(); await a1.getByText(/Banear por fraude/).first().waitFor(); await a1.screenshot({ path: OUT + 'huella-banear-1360.png', fullPage: true });
    ok(await a1.getByText(/Banear por seguridad/).count() > 0 && await a1.getByText(/Banear por otra cosa/).count() > 0, 'el Admin elige por qué es el baneo');
    const AP = cargarApp('apps/web/lib/apelaciones.ts', { 'apps/web/lib/db.ts': D }); const cz = await db.connect(); e = '';
    try { await cz.query('begin'); await AP.aplicarSancion(cz, { userId: zid, ciudad: 'hzl', kind: 'ban', motivo: 'x', staffId: SA }); } catch (x) { e = String(x.message); } finally { await cz.query('rollback'); cz.release(); } ok(/por qué es el baneo/.test(e), 'sin decir por qué, el servidor no banea');
    const N = await baneada('fraude'); await PU.purgarCuenta(N.id);
    const en = await abre({ viewport: { width: 1360, height: 900 }, locale: 'en-US' }); await en.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await en.goto(B + '/entrar'); const ve = await entra(en, N.tel);
    ok(/We couldn’t use this number/.test(ve.mensaje.en), 'el mismo texto en inglés');
    ok(HU.leerFicha('x', null) === null && err.length === 0, `sin errores en las pantallas${err.length ? ': ' + err[0] : ''}`);
  } catch (e) { mal++; console.error('  ✗ se detuvo:', e); }
  finally {
    await db.query(`update sanctions set lifted_at = now(), lifted_by = by_staff, lift_reason = 'fin de la prueba' where reason = $1 and lifted_at is null`, [`Motivo ${T}`]).catch((e) => { mal++; console.error('  ✗ limpieza:', e.message); });
    await br.close(); await db.end().catch(() => undefined);
  }
  console.log(`\n${n - mal}/${n} comprobaciones${mal ? ` · ${mal} fallas` : ''}`); process.exit(mal ? 1 : 0);
})();
