// 24 dic (carril Confianza, pieza 2) · Derechos de autor: el aviso de /dmca sin cuenta, su caso, la retención, la respuesta de quien lo publicó, los plazos, la reincidencia
// y la purga. Con las acciones REALES del servidor (cargarApp) y el rol de la app en la base; la sesión y la caché de Next son dobles. Sin navegador ni servidor. Cada fila de la
// tabla de docs/diseno/plan/carril-confianza.md §2 y de sus ajustes es una comprobación. Crea lo suyo y al final lo quita: la semilla queda como estaba.
// Uso: node pruebas/e2e/derechos-autor.cjs. Al revés del guardián: alrevesDerechosAutor.
require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telefonosLibres } = require('../lib/telefono-libre.cjs');
const crypto = require('crypto');
const RUN = crypto.randomBytes(3).toString('hex');
const D = cargar('apps/web/lib/db.ts'), db = D.db(), q = (s, v) => db.query(s, v), q1 = async (s, v) => (await db.query(s, v)).rows[0];
db.on('connect', (c) => { c.query('set session authorization tolatino_app').catch(() => undefined); });
let bien = 0, mal = 0; const ok = (c, m) => { if (c) bien++; else mal++; console.log(`  ${c ? '✓' : '✗'} ${m}`); };
let fin = false; process.on('beforeExit', () => { if (!fin) { console.error('✗ derechos-autor no terminó'); process.exit(1); } });
const { AsyncLocalStorage } = require('async_hooks'), QUIEN = new AsyncLocalStorage();
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, JSON.stringify(a.before ?? null), JSON.stringify(a.after ?? null), a.reason ?? null]);
const yo = async () => { const u = QUIEN.getStore(); return u ? (u.id ? u : { id: u, first_name: 'Prueba' }) : null; }, staff = async () => (QUIEN.getStore()?.role ? QUIEN.getStore() : null);
const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/admin.ts': { staff, auditar, requerir: staff }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
  'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true, yo, usuarioActual: yo }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
  'next/headers': { headers: async () => new Map([['host', 'pruebas.tolatino.com']]), cookies: async () => ({ get: () => undefined }) } };
// El almacén no hace falta: la foto pública sigue en su sitio (devolverQuitada lo comprueba antes de devolverla).
STUBS['apps/web/lib/medios.ts'] = { ...cargarApp('apps/web/lib/medios.ts', STUBS), infoObjeto: async () => ({ bytes: 10 }) };
const equipo = (id, o = {}) => ({ id, role: 'admin', roleName: 'Admin', first_name: 'Equipo', cities: [], ciudadesRol: [], ciudadVista: null, colas: ['dmca', 'apel', 'rep'], puede: () => true, ...o });
// Como el dueño de la base (mover un reloj, quitar lo creado): los disparadores no dejan ni a la app ni a nadie.
const dueno = async (L) => { const c = await db.connect(); try { await c.query('reset session authorization'); await c.query('set session_replication_role = replica'); let r; for (const [s, v] of L) r = await c.query(s, v); return r; } finally { await c.query('set session_replication_role = origin').catch(() => 0); c.release(true); } };

(async () => {
  const cargaApp = (f) => cargarApp(`apps/web/${f}`, STUBS);
  const LD = cargaApp('lib/derechos.ts'), AC = cargaApp('app/admin/acciones-colas.ts'), CO = cargaApp('lib/admin-colas.ts'), AN = cargaApp('app/admin/acciones-negocios.ts'), CM = cargaApp('app/admin/acciones-comunidad.ts'),
    AD = cargaApp('app/admin/acciones-derechos.ts'), AP = cargaApp('lib/apelaciones.ts'), CI = cargaApp('lib/cifrado.ts');
  const T = telefonosLibres('570556', 14), U = [];
  const persona = async (n) => { const id = (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test, created_at) values ($1, now(), $2, $3, 'hzl', 'es', true, now() - interval '30 days') returning id::text`, [`+1${String(T[U.length]).replace(/^\+?1(?=\d{10}$)/, '')}`, n, `Zurita${RUN}`])).id; U.push(id); return id; };
  const S1 = await persona('Staff'), S2 = await persona('Otro'), DU = await persona('Duena'), AU = await persona('Autora'), AJ = await persona('Ajena'), BIZ = [];
  const E1 = equipo(S1), como = (s, f) => QUIEN.run(s, f), msg = (r) => r?.msg?.es ?? r?.mensaje ?? '';
  const negocio = async (n, cat = 'NEG-COMIDA') => { const id = `der-${RUN}-${n}`; await q(`insert into businesses (id, city_id, category_id, name, address, geo, status, origin, owner_user_id) select $1, 'hzl', coalesce((select id from categories where id = $4), category_id), $2, address, geo, 'active', origin, $3 from businesses where city_id = 'hzl' and status = 'active' and address is not null order by id limit 1`, [id, `Derechos ${n} ${RUN}`, DU, cat]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'free') on conflict (business_id) do nothing`, [id]); await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2, 'owner', 'Duena', 'active', '{}')`, [id, DU]); BIZ.push(id); return id; };
  const foto = async (k, o, u) => { const id = crypto.randomUUID(); await q(`insert into media (id, owner_kind, owner_id, url, status, uploaded_by, private) values ($1::uuid, $2, $3, $4, 'visible', $5, $2 = 'help')`, [id, k, o, `/medios/n/${id}.jpg`, u]); return id; };
  const pub = async (t, u = AU) => (await q1(`insert into com_posts (city_id, author_kind, author_user_id, kind, topic, body, publish_at) select 'hzl', 'user', $1, 'publicacion', (select topic from com_posts where topic is not null limit 1), $2, now() - interval '1 minute' returning id::text`, [u, `${t} ${RUN}`])).id;
  const novedad = async (b, t) => (await q1(`insert into business_posts (business_id, city_id, kind, title, body, status, publish_at) values ($1, 'hzl', 'novedad', $2, $2, 'live', now() - interval '1 minute') returning id::text`, [b, t])).id;
  const uno = async (t, id) => q1(`select * from ${t} where id = $1`, [id]);
  const URL = 'https://pruebas.tolatino.com';
  let nc = 0;
  const base = (enlaces, o = {}) => ({ nombre: 'Rosa Marte Peña', direccion: `77 Calle Secreta ${RUN}, Hazleton PA`, telefono: '570 555 0199', correo: `rosa${nc++}.${RUN}@ejemplo.com`, obra: `La foto del mural que tomé en 2024 ${RUN}`, enlaces: enlaces.map((x) => (typeof x === 'string' ? { url: x, detalle: '' } : x)), buenaFe: true, exacto: true, perjurio: true, firma: 'rosa marte pena', ...o });
  const mandar = (p, cx = null) => LD.mandarAviso(p, { host: 'pruebas.tolatino.com', conexion: cx, en: false });
  const caso = async (n, k = 'dmca_notice', st = 'open') => (await q1(`select q.id::text from queue_items q where q.queue = 'dmca' and q.subject_kind = $2 and q.status = $3 and q.subject_id in (select case $2 when 'dmca_notice' then n.id::text else (select k.id::text from dmca_counters k where k.notice_id = n.id order by k.id desc limit 1) end from dmca_notices n where n.number = $1) order by q.id desc limit 1`, [n, k, st]))?.id;
  const correos = async (n) => { const L = (await q(`select o.* from email_outbox o join dmca_notices n on o.ref_kind = 'dmca_notice' and o.ref_id = n.id::text where n.number = $1 order by o.id`, [n])).rows; return L.map((x) => ({ ...x, abierto: x.private_enc ? JSON.parse(CI.descifrar(x.private_enc)) : null })); };
  const avisos = async (u, tpl) => (await q(`select title, body from notifications where user_id = $1 and tpl = $2 order by id`, [u, tpl])).rows;
  const aviso1 = async (n) => q1(`select * from dmca_notices where number = $1`, [n]);
  try {
  console.log('1 · El formulario');
  const N = await negocio('uno'), F1 = await foto('business', N, DU), F2 = await foto('business', N, DU), P1 = await pub('Mural uno'), P2 = await pub('Otra cosa'), P3 = await pub('Mural tres');
  const l1 = `${URL}/comunidad/p/${P1}`;
  for (const [o, re, m] of [[{ buenaFe: false }, /tres frases/, 'sin la frase de buena fe'], [{ exacto: false }, /tres frases/, 'sin «es exacto»'], [{ perjurio: false }, /tres frases/, 'sin «bajo pena de perjurio»'], [{ firma: '' }, /Firma/, 'sin firma'], [{ firma: 'Otra Persona' }, /Firma/, 'con la firma de otro nombre'],
    [{ enlaces: [] }, /al menos un enlace/, 'sin un enlace nuestro'], [{ direccion: '' }, /dirección/, 'sin dirección'], [{ telefono: '12' }, /teléfono/, 'sin teléfono'], [{ correo: 'nada' }, /correo/, 'sin correo'], [{ obra: 'mía' }, /obra/, 'sin decir la obra']]) ok(re.test(msg(await mandar(base([l1], o)))), `${m}: no entra`);
  ok(/Hasta 10/.test(msg(await mandar(base(Array(11).fill(l1))))), 'más de 10 enlaces: no entra');
  ok(/no es de To’Latino/.test(msg(await mandar(base(['https://ejemplo.com/foto.jpg'])))) && /no es de To’Latino/.test(msg(await mandar(base(['https://tolatino.com.malo.com/comunidad/p/1'])))), 'un enlace a otro sitio: lo dice');
  const OC = await pub('Oculta'); await q(`update com_posts set status = 'hidden', hidden_at = now(), hidden_by = 'admin', hidden_reason = 'x' where id = $1`, [OC]);
  const BOR = await negocio('borrador'); await q(`update businesses set status = 'draft' where id = $1`, [BOR]);
  const PRI = await foto('help', '1', AU);
  const iguales = await Promise.all([`${URL}/admin/colas`, `${URL}/comunidad/p/999999999`, `${URL}/comunidad/p/${OC}`, `${URL}/n/${BOR}`, `${URL}/medios/n/${PRI}.jpg`, `${URL}/n/no-existe-${RUN}`, `${URL}/medios/n/${crypto.randomUUID()}.jpg`].map((x) => mandar(base([x]))));
  ok(iguales.every((r) => !r.ok) && new Set(iguales.map(msg)).size === 1 && /no lleva a algo que se vea/.test(msg(iguales[0])), 'a /admin, a lo oculto, a lo privado o a lo que no existe: contesta exactamente lo mismo');
  ok(/di qué foto o qué texto/.test(msg(await mandar(base([`${URL}/n/${N}`])))), 'la página entera de un negocio: pide decir qué foto o qué texto');
  ok(+(await q1(`select count(*) n from dmca_notices where work like $1`, [`%${RUN}`])).n === 0, 'nada de eso quedó guardado');
  const tr = await mandar(base([l1], { web: 'http://spam' }));
  ok(tr.ok && /^DA-\d+$/.test(tr.numero) && +(await q1(`select count(*) n from dmca_notices where work like $1`, [`%${RUN}`])).n === 0, 'el campo trampa: contesta como si entrara y no guarda nada');

  const a1 = await mandar(base([l1, `${URL}/medios/n/${F1}.jpg`]));
  ok(a1.ok && /^DA-\d+$/.test(a1.numero), `sin cuenta y completo: entra con su número (${a1.numero ?? msg(a1)})`);
  const n1 = await aviso1(a1.numero), q01 = await caso(a1.numero);
  ok(!!q01 && !n1.email_confirmed_at, 'sin confirmar el correo, el caso ya está en la cola');
  const li = (await CO.listaCasos(E1, { cola: 'dmca' })).casos.find((x) => x.id === q01);
  ok(li && /Correo sin confirmar/.test(li.sub) && li.title.includes(a1.numero), 'y la lista lo marca «Correo sin confirmar»');
  const tk = a1.enlacePrueba.split('t=')[1];
  ok(!(await LD.confirmarAviso('x'.repeat(32))).ok && (await LD.confirmarAviso(tk)).ok && !!(await aviso1(a1.numero)).email_confirmed_at, 'el botón de confirmar lo confirma; un enlace inventado, no');
  ok(!/confirmarAviso\(/.test(require('fs').readFileSync(require('path').join(__dirname, '../../apps/web/app/(app)/dmca/confirmar/page.tsx'), 'utf8')), 'abrir el enlace no confirma: solo el botón');

  console.log('2 · Los datos');
  const priv = await q1(`select count(*) n from dmca_private`), co1 = await correos(a1.numero);
  ok(+priv.n === 0, 'sin declararse, la app no lee los datos (RLS)');
  const secreto = new RegExp(`Calle Secreta|555.?0199|rosa\\d*\\.${RUN}|Rosa Marte`, 'i');
  const todo = async () => { const L = []; for (const t of ['dmca_notices', 'dmca_items', 'dmca_counters', 'queue_items', 'audit_entries', 'notifications', 'email_outbox']) L.push(JSON.stringify((await q(`select to_jsonb(x) j from ${t} x order by 1 desc limit 4000`)).rows)); return L.join('\n'); };
  ok(!secreto.test(await todo()), 'ni el nombre, ni la dirección, ni el teléfono ni el correo están en claro en la base');
  ok(co1.length === 1 && co1[0].to_email === 'privado@tolatino.invalid' && co1[0].abierto.to.startsWith('rosa') && co1[0].abierto.html.includes(a1.numero) && co1[0].abierto.html.includes('/dmca/confirmar?t='), 'el acuse sale con el número y el enlace, cifrado en la bandeja');
  ok(!secreto.test(JSON.stringify((await CO.listaCasos(E1, { cola: 'dmca' })).casos)), 'ni en la lista de Colas');
  const k1 = await CO.caso(E1, q01);
  ok(k1.dmca.datos.nombre === 'Rosa Marte Peña' && /Secreta/.test(k1.dmca.datos.direccion) && k1.dmca.S.length === 2, 'quien tiene la cola los ve dentro del caso');
  ok(await CO.caso(equipo(S1, { colas: ['rep'] }), q01) === null && !(await como(equipo(S1, { colas: ['rep'] }), () => AC.decidirDmca(q01, 'no', 'x'))).ok, 'quien no tiene la cola ni lo ve ni lo decide');
  ok((await q1(`select array_agg(role order by role) r from queue_roles where queue = 'dmca' and allowed`)).r.join() === 'admin', 'de fábrica la cola es solo de Admin');

  console.log('3 · Topes');
  const cx = `prueba-${RUN}`, varios = []; for (let i = 0; i < 6; i++) varios.push(await mandar(base([`${URL}/comunidad/p/${P2}`]), cx));
  ok(varios.slice(0, 5).every((r) => r.ok) && /muchos avisos/.test(msg(varios[5])), 'la misma conexión: 5 por hora y el sexto se frena');
  await q(`delete from rate_counters where scope = 'dmca_ip_hora'`); await dueno([[`update rate_counters set n = 20 where scope = 'dmca_ip_dia'`, []]]).catch(async () => dueno([[`update rate_counters set count = 20 where scope = 'dmca_ip_dia'`, []]]));
  ok(/muchos avisos/.test(msg(await mandar(base([l1]), cx))), 'y 20 al día');
  const mc = `mismo.${RUN}@ejemplo.com`, tres = await Promise.all([1, 2, 3, 4, 5].map(() => mandar(base([`${URL}/comunidad/p/${P2}`], { correo: mc }))));
  ok(tres.filter((r) => r.ok).length === 3, 'el mismo correo: 3 al día, también a la vez');

  console.log('4 · Decidir el aviso');
  await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2, 'staff', 'Otro', 'active', '{ord}')`, [N, S2]);
  ok(/negocio tuyo/.test(msg(await como(equipo(S2), () => AC.decidirDmca(q01, 'aceptar', 'Completo')))), 'quien es de ese negocio no lo decide');
  ok(/tuyo/.test(msg(await como(equipo(AU), () => AC.decidirDmca(q01, 'aceptar', 'Completo')))), 'ni quien lo publicó');
  await q(`update users set email = (select $2::citext) where id = $1`, [S2, mc]); await q(`delete from business_members where business_id = $1 and user_id = $2`, [N, S2]);
  const qm = await caso(tres.find((r) => r.ok).numero);
  ok(/tuyo/.test(msg(await como(equipo(S2), () => AC.decidirDmca(qm, 'no', 'x')))), 'ni quien mandó el aviso (su correo es el de alguien del equipo)');
  const rf = await como(E1, () => AC.decidirDmca(qm, 'falta', 'Falta decir cuál es la original.')), cf = await correos(tres.find((r) => r.ok).numero);
  ok(rf.ok && /Falta decir cuál es la original/.test(cf.at(-1).abierto.text) && (await aviso1(tres.find((r) => r.ok).numero)).closed_at, 'falta algo: se le escribe qué, y el caso se cierra');
  const otroN = tres.filter((r) => r.ok)[1].numero, rn = await como(E1, () => AC.decidirDmca('0', 'no', 'x')), rn2 = await como(E1, async () => AC.decidirDmca(await caso(otroN), 'no', 'No usa tu obra.'));
  ok(!rn.ok && rn2.ok && /No usa tu obra/.test((await correos(otroN)).at(-1).abierto.text) && (await uno('com_posts', P2)).status === 'visible', 'no procede: con su motivo, y nada se oculta');
  const rs = await como(E1, () => AC.decidirDmca(q01, 'aceptar', 'Trae todo lo que pide la ley'));
  ok(rs.ok, `completo: se acepta (${msg(rs)})`);
  ok((await uno('com_posts', P1)).status === 'hidden' && (await uno('media', F1)).status === 'removed' && (await uno('media', F2)).status === 'visible' && (await uno('com_posts', P2)).status === 'visible' && (await uno('businesses', N)).status === 'active', 'se oculta SOLO lo señalado: la otra foto, la otra publicación y la página siguen');
  const av = await avisos(AU, 'dmca_oculto'), avn = await avisos(DU, 'biz_dmca_oculto');
  ok(av.length === 1 && avn.length === 1 && av[0].body.includes(a1.numero) && !/Rosa|mural|Secreta|0199|@/.test(JSON.stringify([av, avn])), 'a quien publicó le llega el aviso con su número, sin datos de nadie (el nombre y la obra los ve en su cuenta)');
  ok((await avisos(AU, 'com_hide')).length === 0, 'y no le llega el aviso de siempre, que manda a apelar');
  ok(/lo ocultamos/.test((await correos(a1.numero)).at(-1).abierto.subject), 'a quien avisó se le escribe el resultado');
  ok(!(await como(E1, () => AC.decidirDmca(q01, 'no', 'x'))).ok, 'decidido una vez, no se decide otra');

  console.log('5 · La retención');
  const cerrado = (r) => !r.ok && /derechos de autor/.test(msg(r));
  ok(cerrado(await AP.apelar(AU, 'com_post', P1, 'Esto es un error, la foto es mía')) && (await AP.avisoDe(AU, 'com_post', P1)).puedeApelar === false && (await AP.avisoDe(AU, 'com_post', P1)).derechos === a1.numero, '«Apelar» no: se contesta desde el aviso');
  ok(cerrado(await como(E1, () => CM.pubOcultar(P1, false, 'Restaurar'))) && cerrado(await como(E1, () => AN.foto(N, F1, false, 'Restaurar'))), '«Restaurar» de una publicación y de una foto en la 360: no');
  // Una apelación que ya estaba abierta cuando llegó el aviso.
  const PA = await pub('Con apelación'); await como(E1, () => CM.pubOcultar(PA, true, 'Otro motivo')); const ap = await AP.apelar(AU, 'com_post', PA, 'Creo que esto es un error de verdad');
  await dueno([[`insert into dmca_items (notice_id, city_id, kind, target_id, path, owner_side, user_id, status, held) values ($1, 'hzl', 'com_post', $2, '/x', 'persona', $3, 'hidden', true)`, [n1.id, PA, AU]]]);
  const apId = (await q1(`select id::text from appeals where target_kind = 'com_post' and target_id = $1`, [PA])).id;
  const dec = await D.tx((c) => AP.decidirApelacion(c, S2, apId, 'lifted', 'Tenía razón'));
  ok(ap.ok && /derechos de autor/.test(dec.err ?? '') && (await uno('com_posts', PA)).status === 'hidden', 'decidir a favor una apelación abierta tampoco lo vuelve a mostrar');
  await dueno([[`delete from dmca_items where target_id = $1`, [PA]]]);
  // Cada tipo, contra la base: ningún camino lo vuelve a mostrar.
  const NV = await novedad(N, `Novedad ${RUN}`), IT = (await q1(`insert into items (business_id, module, name, price_cents, sell, status) values ($1, 'menu', '{"es":"Plato","en":"Dish"}', 900, true, 'live') returning id::text`, [N])).id;
  const a2 = await mandar(base([`${URL}/n/${N}?plato=${IT}`, { url: `${URL}/n/${N}`, detalle: 'El texto de la novedad nueva' }])), q02 = await caso(a2.numero);
  ok(a2.ok && /señala primero/.test(msg(await como(E1, () => AC.decidirDmca(q02, 'aceptar', 'ok')))), 'un enlace a la página entera: antes de aceptar hay que señalar qué es');
  const k2 = await CO.caso(E1, q02), ip = k2.dmca.S.find((x) => x.kind === 'page');
  ok(k2.dmca.pagina[N].some((x) => x.k === `media:${F2}`) && !(await como(E1, () => AC.senalarDmca(q02, ip.id, `post:999999999`, 'x'))).ok && (await como(E1, () => AC.senalarDmca(q02, ip.id, `post:${NV}`, 'Es esta'))).ok, 'el equipo señala qué cosa de la página; algo que no es de ahí, no');
  ok((await como(E1, () => AC.decidirDmca(q02, 'aceptar', 'Completo'))).ok && (await uno('items', IT)).status === 'hidden' && (await uno('business_posts', NV)).hidden_at && (await uno('businesses', N)).status === 'active', 'un plato y una novedad: se ocultan; la página, no');
  ok(cerrado(await como(E1, () => AN.platoOcultar(N, IT, false, 'Restaurar'))) && cerrado(await como(E1, () => AN.novedadOcultar(N, NV, false, 'Restaurar'))), '«Restaurar» de un plato y de una novedad: no');
  const falla = async (s, v) => q(s, v).then(() => false, (e) => /derechos_retenido/.test(e.message));
  ok(await falla(`update com_posts set status = 'visible' where id = $1`, [P1]) && await falla(`update media set status = 'visible' where id = $1`, [F1]) && await falla(`update items set status = 'live' where id = $1`, [IT]) && await falla(`update business_posts set hidden_at = null where id = $1`, [NV]), 'y la base lo impide por cualquier otro camino');
  ok(await falla(`update media set purged_at = now() where id = $1`, [F1]) && (await q1(`select derechos_retiene_cuenta($1) r`, [AU])).r === true && await (async () => { await q(`update users set delete_at = now() - interval '1 day' where id = $1`, [AU]); const r = await cargaApp('lib/datos/purgar.ts').purgarCuenta(AU); await q(`update users set delete_at = null where id = $1`, [AU]); return !r.ok && (await uno('users', AU)).purged_at === null && (await uno('com_posts', P1)).body !== null; })(), 'la purga no lo borra mientras el caso viva');

  console.log('6 · Contestar');
  const contra = (o = {}) => ({ nombre: 'Autora Zurita', direccion: `5 Calle Autora ${RUN}`, telefono: '570 555 0144', error: true, corte: true, notificar: true, firma: 'Autora Zurita', ...o });
  ok(await LD.miAviso(AJ, a1.numero) === null && /No encontramos/.test(msg(await LD.contestar(AJ, a1.numero, contra()))), 'quien no es el dueño ni lo ve ni contesta');
  for (const k of ['error', 'corte', 'notificar']) ok(/tres frases/.test(msg(await LD.contestar(AU, a1.numero, contra({ [k]: false })))), `sin la frase «${k}»: no entra`);
  const mio = await LD.miAviso(AU, a1.numero);
  ok(mio.puede && mio.quien === 'Rosa Marte Peña' && /mural/.test(mio.obra) && mio.items.length === 1 && !/Secreta|0199|@/.test(JSON.stringify(mio)), 'quien lo publicó ve solo lo suyo, con el nombre y la obra');
  const [c1, c1b] = await Promise.all([LD.contestar(AU, a1.numero, contra()), LD.contestar(AU, a1.numero, contra())]);
  ok([c1, c1b].filter((r) => r.ok).length === 1, 'dos veces a la vez: entra una');
  const qc = await caso(a1.numero, 'dmca_counter');
  ok(/tuyo/.test(msg(await como(equipo(AU), () => AC.decidirContra(qc, 'pasar', 'x')))), 'quien contesta no decide su respuesta');
  ok((await como(E1, () => AC.decidirContra(qc, 'falta', 'Falta la dirección completa.'))).ok && (await avisos(AU, 'dmca_contra_falta')).length === 1 && (await LD.miAviso(AU, a1.numero)).puede && (await LD.contestar(AU, a1.numero, contra())).ok, 'si le falta algo, se le dice y la manda otra vez');
  const qc2 = await caso(a1.numero, 'dmca_counter'), rp = await como(E1, () => AC.decidirContra(qc2, 'pasar', 'Trae todo'));
  const cp = (await correos(a1.numero)).at(-1).abierto, kc = await q1(`select k.*, k.from_on::text d, k.until_on::text h, derechos_mas_habiles((now() at time zone 'America/New_York')::date, 10)::text d10, derechos_mas_habiles((now() at time zone 'America/New_York')::date, 14)::text d14 from dmca_counters k where notice_id = $1 and status = 'sent'`, [n1.id]);
  ok(rp.ok && /Autora Zurita/.test(cp.html) && /Calle Autora/.test(cp.html) && !/0144/.test(cp.html), 'se pasa a quien avisó con nombre y dirección, no el teléfono');
  ok(kc.d === kc.d10 && kc.h === kc.d14, `los plazos los pone la base: 10 y 14 días hábiles (${kc.d} a ${kc.h})`);
  ok(+(await q1(`select min from config_keys where key = 'dmca_volver_min_dias'`)).min === 10 && +(await q1(`select max from config_keys where key = 'dmca_volver_max_dias'`)).max === 14, 'y Configuración no los deja salir de 10 a 14');
  ok(!(await como(E1, () => AC.decidirContra(qc2, 'mostrar', 'ya'))).ok && !(await LD.volverPorContra(kc.id, null)).ok && await q(`update dmca_counters set status = 'restored' where id = $1`, [kc.id]).then(() => false, () => true), 'volver a mostrar antes del plazo: no (ni el equipo, ni el barrido, ni la base)');
  ok(await q(`update dmca_counters set from_on = current_date where id = $1`, [kc.id]).then(() => false, () => true), 'y el plazo no se mueve a mano');

  console.log('7 · Los plazos');
  const mover = (desde, hasta) => dueno([[`update dmca_counters set from_on = (now() at time zone 'America/New_York')::date + $2::int, until_on = (now() at time zone 'America/New_York')::date + $3::int where id = $1`, [kc.id, desde, hasta]]]);
  await q(`insert into staff_members (user_id, role, status) values ($1, 'admin', 'active')`, [S1]);
  await mover(0, 9); await LD.barrerDerechos(); await LD.barrerDerechos();
  ok((await avisos(S1, 'dmca_plazo')).length === 1 && /ya se puede/.test((await avisos(S1, 'dmca_plazo'))[0].body), 'el barrido avisa al equipo cuando ya se puede, una vez');
  await mover(-3, 1); await LD.barrerDerechos(); await LD.barrerDerechos();
  ok((await avisos(S1, 'dmca_plazo')).length === 2 && (await uno('com_posts', P1)).status === 'hidden', 'y otra vez antes del último día, sin mostrarlo todavía');
  // Con demanda avisada no vuelve, ni solo ni a mano.
  await dueno([[`update dmca_counters set lawsuit_at = now(), lawsuit_by = $2, status = 'lawsuit' where id = $1`, [kc.id, S1]]]); await mover(-5, 0); await LD.barrerDerechos();
  ok((await uno('com_posts', P1)).status === 'hidden' && !(await LD.volverPorContra(kc.id, S1)).ok, 'con una demanda avisada no vuelve a mostrarse');
  await dueno([[`update dmca_counters set lawsuit_at = null, lawsuit_by = null, status = 'sent' where id = $1`, [kc.id]]]);
  const antes = (await q1(`select derechos_reincidencia($1, null) n`, [AU])).n; await LD.barrerDerechos();
  ok((await uno('com_posts', P1)).status === 'visible' && (await avisos(AU, 'dmca_visible')).length === 1 && (await uno('media', F1)).status === 'removed', 'el último día, sin demanda, vuelve a mostrarse solo; lo que nadie contestó sigue oculto');
  ok(antes === 1 && (await q1(`select derechos_reincidencia($1, null) n`, [AU])).n === 0, 'y revertido no cuenta para la reincidencia');
  ok(!(await caso(a1.numero, 'dmca_counter')) && /volvimos a mostrarlo/.test((await correos(a1.numero)).at(-1).abierto.subject), 'su caso se cierra y a quien avisó se le escribe');

  console.log('8 · Reincidencia');
  const ni = [a2.numero]; let QR = null;
  for (let i = 0; i < 2; i++) { const f = await foto('business', N, DU), a = await mandar(base([`${URL}/medios/n/${f}.jpg`])); await como(E1, async () => AC.decidirDmca(await caso(a.numero), 'aceptar', 'Completo')); ni.push(a.numero);
    QR = (await q1(`select id::text from queue_items where queue = 'dmca' and subject_kind = 'business' and subject_id = $1 and status = 'open'`, [N]))?.id; if (i === 0) ok((await q1(`select derechos_reincidencia(null, $1) n`, [N])).n === 3 ? !!QR : !QR, 'el caso sale justo al llegar al número'); }
  ok(!!QR && (await uno('businesses', N)).status === 'active', 'con tres aceptados: se abre un caso y nada se cierra solo');
  ok(/solo un Admin/.test(msg(await como(equipo(S1, { role: 'moderador' }), () => AC.decidirReincide(QR, 'cerrar', 'x')))), 'cerrar es solo de un Admin');
  const kr = await CO.caso(E1, QR); ok(kr.dmca.t === 'reincide' && kr.dmca.n >= 3 && kr.dmca.tope === 3, 'el caso dice cuántos y cuáles');
  const lev = await como(E1, () => AD.levantarDerechos(ni[1], 'mostrar', 'error', 'Nos equivocamos')), lev2 = await como(E1, () => AD.levantarDerechos(ni[2], 'mostrar', 'retirado', 'Lo retiró'));
  ok(lev.ok && lev2.ok && (await q1(`select derechos_reincidencia(null, $1) n`, [N])).n < 3 && /Ya no llega/.test(msg(await como(E1, () => AC.decidirReincide(QR, 'cerrar', 'x')))), 'levantado (retirado o error) deja de contar, y ya no se puede cerrar por eso');
  for (let i = 0; i < 3; i++) { const p = await pub(`Repite ${i}`, AJ), a = await mandar(base([`${URL}/comunidad/p/${p}`])); await como(E1, async () => AC.decidirDmca(await caso(a.numero), 'aceptar', 'Completo')); }
  const QU = (await q1(`select id::text from queue_items where queue = 'dmca' and subject_kind = 'user' and subject_id = $1 and status = 'open'`, [AJ]))?.id;
  ok(!!QU && (await uno('users', AJ)).status === 'active' && (await como(E1, () => AC.decidirReincide(QU, 'cerrar', 'Tres avisos aceptados'))).ok && (await uno('users', AJ)).status === 'banned', 'una persona con tres: un Admin la cierra, con su motivo');

  const IF = (await q1(`insert into items (business_id, module, name, price_cents, sell, status) values ($1, 'menu', '{"es":"Con foto","en":"With photo"}', 900, true, 'live') returning id::text`, [N])).id, FI = await foto('item', IF, DU), uf = `/medios/n/${FI}.jpg`;
  await q(`update items set photos = array[$2] where id = $1`, [IF, uf]); const ai = await mandar(base([`${URL}${uf}`])), ri = await como(E1, async () => AC.decidirDmca(await caso(ai.numero), 'aceptar', 'Completo')), sin = (await uno('items', IF)).photos;
  const vi = await como(E1, () => AD.levantarDerechos(ai.numero, 'mostrar', 'retirado', 'Lo retiró')), con = (await uno('items', IF)).photos;
  ok(ri.ok && !(sin ?? []).includes(uf) && (await uno('items', IF)).status === 'live' && vi.ok && con.includes(uf), 'la foto de un plato: sale del plato, que sigue, y vuelve al levantar el aviso');
  console.log('9 · A mano, cierre y purga');
  const am = await como(E1, () => AD.altaDerechos(base([`${URL}/comunidad/p/${P3}`], { correo: '' }), 'carta', false));
  const nm = await q1(`select * from dmca_notices where entered_by = $1 order by id desc limit 1`, [S1]);
  ok(am.ok && nm.source === 'carta' && !!(await caso(nm.number)) && !(await como(equipo(S1, { colas: ['rep'] }), () => AD.altaDerechos(base([l1]), 'carta', false))).ok, 'uno que llegó por carta entra a la misma cola; sin la cola, no');
  await dueno([[`update dmca_notices set decided_at = now() - interval '40 days' where number = $1`, [a2.numero]]]); await LD.barrerDerechos();
  ok(!!(await aviso1(a2.numero)).closed_at && (await uno('items', IT)).status === 'hidden' && cerrado(await como(E1, () => AN.platoOcultar(N, IT, false, 'x'))), 'sin respuesta en su plazo el caso se cierra y sigue oculto');
  // retener_derechos_meses, con el reloj movido: a los 36 meses de cerrado se vacían los datos.
  await dueno([[`update dmca_notices set closed_at = now() - interval '35 months' where number = $1`, [a2.numero]]]); await LD.retenerDerechos();
  const vacio = async () => (await dueno([[`select p.data_enc is null and p.name_enc is null as v from dmca_private p join dmca_notices n on n.id = p.ref_id and p.ref_kind = 'aviso' where n.number = $1`, [a2.numero]]])).rows[0].v;
  const pronto = await vacio(); await dueno([[`update dmca_notices set closed_at = now() - interval '37 months' where number = $1`, [a2.numero]]]); await LD.retenerDerechos();
  const nf = await aviso1(a2.numero);
  ok(!pronto && await vacio() && nf.work === null && nf.email_hash === null && nf.purged_at, 'los datos se vacían pasados retener_derechos_meses, no antes');
  await dueno([[`update email_outbox set created_at = now() - interval '8 days' where tpl = 'dmca' and ref_id = $1`, [n1.id]]]); await LD.retenerDerechos();
  ok((await correos(a1.numero)).every((x) => !x.private_enc && x.private_purged_at), 'y el correo guardado, a los 7 días');
  ok(!secreto.test(await todo()) && !/Calle Autora/.test(await todo()), 'al final, nada en claro en ninguna tabla');
  } catch (e) { mal++; console.log('  ✗ se cortó:', e.stack?.split('\n').slice(0, 4).join(' | ')); }
  // Deja la semilla como estaba.
  const ids = (await dueno([[`select id::text from dmca_notices where work like '%' || $3 or id in (select notice_id from dmca_items where user_id = any ($1::uuid[]) or business_id = any ($2::text[]))`, [U, BIZ, RUN]]])).rows.map((x) => x.id);
  await dueno([
    [`delete from queue_items where queue = 'dmca' and ((subject_kind = 'dmca_notice' and subject_id = any ($1::text[])) or (subject_kind = 'dmca_counter' and subject_id in (select id::text from dmca_counters where notice_id = any ($1::bigint[]))))`, [ids]],
    [`delete from queue_items where subject_id = any ($1::text[]) or (subject_kind = 'appeal' and subject_id in (select id::text from appeals where user_id = any ($2::uuid[])))`, [[...U, ...BIZ], U]],
    [`delete from dmca_private where (ref_kind = 'aviso' and ref_id = any ($1::bigint[])) or (ref_kind = 'contra' and ref_id in (select id from dmca_counters where notice_id = any ($1::bigint[])))`, [ids]],
    [`delete from email_outbox where tpl = 'dmca' and ref_id = any ($1::text[])`, [ids]], [`delete from dmca_items where notice_id = any ($1::bigint[])`, [ids]], [`delete from dmca_counters where notice_id = any ($1::bigint[])`, [ids]], [`delete from dmca_notices where id = any ($1::bigint[])`, [ids]],
    [`delete from audit_entries where actor_id = any ($1::text[]) or (target_kind = 'dmca_notice' and target_id = any ($2::text[]))`, [U, ids]], [`delete from staff_reads where staff_id = any ($1::uuid[])`, [U]], [`delete from notifications where user_id = any ($1::uuid[]) or tpl like '%dmca%'`, [U]], [`delete from appeals where user_id = any ($1::uuid[])`, [U]],
    [`delete from sanctions where target_id = any ($1::text[])`, [U]], [`delete from staff_members where user_id = any ($1::uuid[])`, [U]], [`delete from media where uploaded_by = any ($1::uuid[])`, [U]], [`delete from com_posts where author_user_id = any ($1::uuid[])`, [U]],
    [`delete from photo_text_refs where media_id not in (select id from media) and tabla = 'items' and fila in (select id::text from items where business_id = any ($1::text[]))`, [BIZ]], [`delete from business_posts where business_id = any ($1::text[])`, [BIZ]], [`delete from items where business_id = any ($1::text[])`, [BIZ]], [`delete from business_members where business_id = any ($1::text[])`, [BIZ]], [`delete from business_stats_cache where business_id = any ($1::text[])`, [BIZ]], [`delete from businesses where id = any ($1::text[])`, [BIZ]],
    [`delete from rate_counters where scope like 'dmca_%'`, []], [`delete from users where id = any ($1::uuid[])`, [U]],
  ]);
  const quedan = await q1(`select (select count(*) from dmca_notices where id = any ($1::bigint[]))::int + (select count(*) from users where id = any ($2::uuid[]))::int + (select count(*) from businesses where id = any ($3::text[]))::int as n`, [ids, U, BIZ]);
  ok(quedan.n === 0, 'la semilla queda como estaba');
  console.log(`${bien} bien · ${mal} mal`);
  fin = true; await db.end().catch(() => 0); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
